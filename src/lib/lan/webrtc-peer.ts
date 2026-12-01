import { z } from 'zod';
import { LAN_PROTOCOL_VERSION, parseLanMessage, type LanMessage } from './lan-message-schema';

export type LanConnectionState =
  | 'idle'
  | 'connecting'
  | 'waiting_for_player'
  | 'connected'
  | 'reconnecting'
  | 'disconnected'
  | 'ended';

const signalPayloadSchema = z.object({
  v: z.literal(1),
  type: z.enum(['offer', 'answer']),
  sdp: z.string().min(20).max(16000),
  sessionId: z.string().min(4).max(40),
  name: z.string().max(20),
});

export type LanSignalPayload = z.infer<typeof signalPayloadSchema>;

export function encodeSignalCode(payload: LanSignalPayload): string {
  const json = JSON.stringify(payload);
  // UTF-8 safe base64url encoding
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  bytes.forEach((b) => {
    bin += String.fromCharCode(b);
  });
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeSignalCode(code: string): LanSignalPayload | null {
  try {
    const cleaned = code.trim().replace(/-/g, '+').replace(/_/g, '/');
    const pad = cleaned.length % 4 === 0 ? '' : '='.repeat(4 - (cleaned.length % 4));
    const bin = atob(cleaned + pad);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const json = new TextDecoder().decode(bytes);
    const parsed: unknown = JSON.parse(json);
    const result = signalPayloadSchema.safeParse(parsed);
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

export function isWebRtcSupported(): boolean {
  return typeof window !== 'undefined' && typeof RTCPeerConnection !== 'undefined';
}

export class LanWebRtcPeer {
  private pc: RTCPeerConnection | null = null;
  private dc: RTCDataChannel | null = null;
  private seq = 0;
  private lastRemoteSeq = -1;
  private sessionId: string;

  public onMessage: ((msg: LanMessage) => void) | null = null;
  public onConnectionChange: ((state: LanConnectionState) => void) | null = null;
  public onError: ((code: string) => void) | null = null;

  constructor(sessionId?: string) {
    this.sessionId = sessionId ?? Math.random().toString(36).slice(2, 10);
  }

  public getSessionId(): string {
    return this.sessionId;
  }

  private createPeerConnection(): RTCPeerConnection {
    if (!isWebRtcSupported()) {
      throw new Error('WEBRTC_UNSUPPORTED');
    }
    // Zero external STUN/TURN servers — strictly local Wi-Fi / hotspot host & mDNS candidates
    const pc = new RTCPeerConnection({ iceServers: [] });
    pc.oniceconnectionstatechange = () => {
      const s = pc.iceConnectionState;
      if (s === 'connected' || s === 'completed') {
        this.onConnectionChange?.('connected');
      } else if (s === 'disconnected') {
        this.onConnectionChange?.('reconnecting');
      } else if (s === 'failed' || s === 'closed') {
        this.onConnectionChange?.('disconnected');
      }
    };
    return pc;
  }

  private attachDataChannel(dc: RTCDataChannel): void {
    this.dc = dc;
    dc.onopen = () => {
      this.onConnectionChange?.('connected');
    };
    dc.onclose = () => {
      this.onConnectionChange?.('disconnected');
    };
    dc.onerror = () => {
      this.onError?.('CHANNEL_ERROR');
    };
    dc.onmessage = (event) => {
      if (typeof event.data !== 'string') return;
      const parsed = parseLanMessage(event.data);
      if (!parsed.ok) {
        this.onError?.('MALFORMED_MESSAGE');
        return;
      }
      // Reject duplicate/stale non-heartbeat messages
      if (parsed.message.type !== 'heartbeat' && parsed.message.seq <= this.lastRemoteSeq) {
        return;
      }
      this.lastRemoteSeq = Math.max(this.lastRemoteSeq, parsed.message.seq);
      this.onMessage?.(parsed.message);
    };
  }

  private waitForIceGathering(pc: RTCPeerConnection, timeoutMs = 1200): Promise<void> {
    if (pc.iceGatheringState === 'complete') return Promise.resolve();
    return new Promise((resolve) => {
      const timer = setTimeout(resolve, timeoutMs);
      const handler = () => {
        if (pc.iceGatheringState === 'complete') {
          clearTimeout(timer);
          pc.removeEventListener('icegatheringstatechange', handler);
          resolve();
        }
      };
      pc.addEventListener('icegatheringstatechange', handler);
    });
  }

  public async createOfferPayload(hostName: string): Promise<LanSignalPayload> {
    this.close();
    this.onConnectionChange?.('waiting_for_player');
    const pc = this.createPeerConnection();
    this.pc = pc;
    const dc = pc.createDataChannel('chess-bangla-lan', { ordered: true });
    this.attachDataChannel(dc);

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await this.waitForIceGathering(pc);

    const sdp = pc.localDescription?.sdp ?? offer.sdp ?? '';
    return {
      v: 1,
      type: 'offer',
      sdp,
      sessionId: this.sessionId,
      name: hostName.slice(0, 20),
    };
  }

  public async acceptOfferPayload(
    offerPayload: LanSignalPayload,
    guestName: string
  ): Promise<{
    answerPayload: LanSignalPayload;
    hostName: string;
    sessionId: string;
  }> {
    if (offerPayload.type !== 'offer') {
      throw new Error('INVALID_CODE');
    }
    this.close();
    this.sessionId = offerPayload.sessionId;
    this.onConnectionChange?.('connecting');
    const pc = this.createPeerConnection();
    this.pc = pc;
    pc.ondatachannel = (event) => {
      this.attachDataChannel(event.channel);
    };

    await pc.setRemoteDescription({ type: 'offer', sdp: offerPayload.sdp });
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    await this.waitForIceGathering(pc);

    const sdp = pc.localDescription?.sdp ?? answer.sdp ?? '';
    return {
      answerPayload: {
        v: 1,
        type: 'answer',
        sdp,
        sessionId: this.sessionId,
        name: guestName.slice(0, 20),
      },
      hostName: offerPayload.name,
      sessionId: offerPayload.sessionId,
    };
  }

  public async completeHandshakePayload(
    answerPayload: LanSignalPayload
  ): Promise<{ guestName: string }> {
    if (answerPayload.type !== 'answer' || answerPayload.sessionId !== this.sessionId) {
      throw new Error('INVALID_CODE');
    }
    if (!this.pc) {
      throw new Error('CONNECTION_FAILED');
    }
    if (this.pc.signalingState === 'stable') {
      throw new Error('GAME_ALREADY_STARTED');
    }
    await this.pc.setRemoteDescription({ type: 'answer', sdp: answerPayload.sdp });
    return { guestName: answerPayload.name };
  }

  public async createHostOffer(hostName: string): Promise<string> {
    const payload = await this.createOfferPayload(hostName);
    return encodeSignalCode(payload);
  }

  public async acceptOfferAndCreateAnswer(offerCode: string, guestName: string): Promise<{
    answerCode: string;
    hostName: string;
    sessionId: string;
  }> {
    const decoded = decodeSignalCode(offerCode);
    if (!decoded || decoded.type !== 'offer') {
      throw new Error('INVALID_CODE');
    }
    const { answerPayload, hostName, sessionId } = await this.acceptOfferPayload(
      decoded,
      guestName
    );
    return {
      answerCode: encodeSignalCode(answerPayload),
      hostName,
      sessionId,
    };
  }

  public async completeHostHandshake(answerCode: string): Promise<{ guestName: string }> {
    const decoded = decodeSignalCode(answerCode);
    if (!decoded || decoded.type !== 'answer') {
      throw new Error('INVALID_CODE');
    }
    return this.completeHandshakePayload(decoded);
  }

  public send(
    payload: Record<string, unknown> & { type: LanMessage['type'] }
  ): boolean {
    if (!this.dc || this.dc.readyState !== 'open') return false;
    const envelope = {
      ...payload,
      v: LAN_PROTOCOL_VERSION,
      seq: this.seq++,
      ts: Date.now(),
    };
    this.dc.send(JSON.stringify(envelope));
    return true;
  }

  public close(): void {
    try {
      this.dc?.close();
    } catch {
      // ignore
    }
    try {
      this.pc?.close();
    } catch {
      // ignore
    }
    this.dc = null;
    this.pc = null;
    this.seq = 0;
    this.lastRemoteSeq = -1;
  }
}
