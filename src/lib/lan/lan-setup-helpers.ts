import { LAN_PROTOCOL_VERSION, lanPlayerNameSchema } from './lan-message-schema';
import { decodeSignalCode, type LanConnectionState, type LanSignalPayload } from './webrtc-peer';

export type LanSetupMode = 'host' | 'join';

export const MAX_LAN_DISPLAY_NAME_LENGTH = 20;
export { LAN_PROTOCOL_VERSION };

export const DEFAULT_LAN_QR_OPTIONS = {
  width: 320,
  margin: 2,
  errorCorrectionLevel: 'L' as const,
};

export function sanitizeDisplayName(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, MAX_LAN_DISPLAY_NAME_LENGTH);
}

export function validateDisplayName(raw: string): {
  valid: boolean;
  cleaned: string;
  errorKey: 'NAME_REQUIRED' | 'NAME_INVALID' | null;
} {
  const cleaned = sanitizeDisplayName(raw);
  if (!cleaned) {
    return { valid: false, cleaned: '', errorKey: 'NAME_REQUIRED' };
  }
  const parsed = lanPlayerNameSchema.safeParse(cleaned);
  if (!parsed.success) {
    return { valid: false, cleaned, errorKey: 'NAME_INVALID' };
  }
  return { valid: true, cleaned: parsed.data, errorKey: null };
}

export function validateSignalCodeForMode(
  rawCode: string,
  expectedType: 'offer' | 'answer'
):
  | { valid: true; cleaned: string; payload: LanSignalPayload }
  | { valid: false; errorKey: 'INVALID_CODE' | 'WRONG_SIGNAL_TYPE' } {
  const cleaned = rawCode.trim();
  if (!cleaned) {
    return { valid: false, errorKey: 'INVALID_CODE' };
  }
  const decoded = decodeSignalCode(cleaned);
  if (!decoded) {
    return { valid: false, errorKey: 'INVALID_CODE' };
  }
  if (decoded.type !== expectedType) {
    return { valid: false, errorKey: 'WRONG_SIGNAL_TYPE' };
  }
  return { valid: true, cleaned, payload: decoded };
}

export interface LanConnectionStateMeta {
  key: LanConnectionState;
  bn: string;
  en: string;
  detailBn: string;
  detailEn: string;
  tone: 'neutral' | 'amber' | 'emerald' | 'rose';
}

export function getLanConnectionStateMeta(state: LanConnectionState): LanConnectionStateMeta {
  switch (state) {
    case 'idle':
      return {
        key: 'idle',
        bn: 'নিষ্ক্রিয় (প্রস্তুত)',
        en: 'Idle (Ready)',
        detailBn: 'হোস্ট বা জয়েন নির্বাচন করে সরাসরি লোকাল সংযোগ শুরু করুন।',
        detailEn: 'Choose Host or Join to start a direct local peer connection.',
        tone: 'neutral',
      };
    case 'waiting_for_player':
      return {
        key: 'waiting_for_player',
        bn: 'অতিথির জন্য অপেক্ষমাণ',
        en: 'Waiting for Player',
        detailBn: 'অফার QR তৈরি হয়েছে—গেস্টকে স্ক্যান করতে দিন এবং তারপর উত্তর QR স্ক্যান করুন।',
        detailEn: 'Offer QR ready—have the guest scan it, then scan their Answer QR.',
        tone: 'amber',
      };
    case 'connecting':
      return {
        key: 'connecting',
        bn: 'সংযুক্ত হচ্ছে…',
        en: 'Connecting…',
        detailBn: 'WebRTC ডেটা চ্যানেল ও লোকাল ICE হ্যান্ডশেক সম্পন্ন হচ্ছে।',
        detailEn: 'Negotiating local WebRTC ICE candidates and data channel.',
        tone: 'amber',
      };
    case 'connected':
      return {
        key: 'connected',
        bn: 'সংযুক্ত',
        en: 'Connected',
        detailBn: 'সরাসরি লোকাল WebRTC পিয়ার-টু-পিয়ার চ্যানেল সক্রিয়।',
        detailEn: 'Direct local WebRTC peer-to-peer data channel active.',
        tone: 'emerald',
      };
    case 'reconnecting':
      return {
        key: 'reconnecting',
        bn: 'পুনঃসংযোগ হচ্ছে…',
        en: 'Reconnecting…',
        detailBn: 'সংযোগ সাময়িকভাবে বিচ্ছিন্ন—পুনরায় যুক্ত হওয়ার চেষ্টা চলছে।',
        detailEn: 'Connection interrupted—attempting to restore local link.',
        tone: 'amber',
      };
    case 'disconnected':
      return {
        key: 'disconnected',
        bn: 'সংযোগ বিচ্ছিন্ন',
        en: 'Disconnected',
        detailBn: 'পিয়ার সংযোগ বিচ্ছিন্ন হয়েছে। একই Wi-Fi বা হটস্পটে আবার চেষ্টা করুন।',
        detailEn: 'Peer connection closed. Verify both devices share the same Wi-Fi or hotspot.',
        tone: 'rose',
      };
    case 'ended':
      return {
        key: 'ended',
        bn: 'সেশন সমাপ্ত',
        en: 'Ended',
        detailBn: 'এই লোকাল সেশন শেষ হয়েছে।',
        detailEn: 'This local LAN session has ended.',
        tone: 'neutral',
      };
  }
}
