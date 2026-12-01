import { useCallback, useEffect, useRef, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import {
  isWebRtcSupported,
  LanWebRtcPeer,
  type LanConnectionState,
} from '../lib/lan/webrtc-peer';
import {
  BluetoothChessPeer,
  getBluetoothChessPlugin,
  isNativeAndroidBluetoothSupported,
  sortAndFilterBluetoothDevices,
  type BluetoothDeviceInfo,
} from '../lib/lan/bluetooth-peer';
import type { LanMessage } from '../lib/lan/lan-message-schema';
import {
  filterDiscoverableLanHosts,
  generateFourDigitRoomCode,
  parseJoinHostTarget,
  type DiscoverableLanHost,
  type LanPendingJoiner,
} from '../lib/lan/localHostHelpers';
import {
  buildPgnFromMoves,
  getBoardStatus,
  tryMakeMove,
} from '../lib/chess/rules';
import { TIME_CONTROLS } from '../lib/chess/clock';
import {
  appendChatMessageIdempotent,
  createSystemChatMessage,
  resolveReactionById,
  sanitizeMatchChatText,
  type MatchChatMessage,
} from '../lib/chat/matchChat';
import { useChessClock } from './useChessClock';
import type { LanMatchRoom } from '../lib/server/lanStore';
import type {
  GameResult,
  GameResultReason,
  GameSummary,
  MoveRecord,
  PlayerColor,
  TimeControlId,
} from '../types/chess';

export type LanRole = 'host' | 'guest' | null;
export type LanTransportMode = 'local_ws' | 'webrtc' | 'bluetooth' | null;
export type LanJoinRequestStatus = 'idle' | 'sending' | 'waiting_approval' | 'declined' | 'error';

export interface LanGameState {
  lanPeerId: string;
  transportMode: LanTransportMode;
  role: LanRole;
  connectionState: LanConnectionState;
  errorCode: string | null;
  localName: string;
  remoteName: string;
  localColor: PlayerColor;
  timeControlId: TimeControlId;
  fen: string;
  moves: MoveRecord[];
  lastMove: { from: Square; to: Square } | null;
  status: 'setup' | 'pairing' | 'playing' | 'ended';
  result: GameResult;
  reason: GameResultReason | null;
  incomingDrawOffer: boolean;
  outgoingDrawOffer: boolean;
  incomingRematch: boolean;
  outgoingRematch: boolean;
  opponentDisconnected: boolean;
  chatMessages: MatchChatMessage[];
  // Seamless Host & Join Local Wi-Fi / Hotspot workflow fields
  discoveredHosts: DiscoverableLanHost[];
  localIps: string[];
  hostingCode: string | null;
  hostingUrls: string[];
  pendingJoinRequest: LanPendingJoiner | null;
  joinRequestStatus: LanJoinRequestStatus;
  lanMatchId: string | null;
  targetOrigin: string;
  bluetoothDevices: BluetoothDeviceInfo[];
  bluetoothScanning: boolean;
}

function resolveTabLanPeerId(): string {
  if (typeof window === 'undefined') {
    return `lan-${Math.random().toString(36).slice(2, 10)}`;
  }
  const key = 'cb_lan_tab_peer_id';
  try {
    const existing = window.sessionStorage.getItem(key);
    if (existing) return existing;
    const fresh = `lan-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    window.sessionStorage.setItem(key, fresh);
    return fresh;
  } catch {
    return `lan-${Math.random().toString(36).slice(2, 10)}`;
  }
}

export function useLanGame(
  onGameCompleted?: (summary: GameSummary) => void,
  options?: { enabled?: boolean }
) {
  const peerRef = useRef<LanWebRtcPeer | BluetoothChessPeer | null>(null);
  const broadcastChannelRef = useRef<BroadcastChannel | null>(null);
  const btScanListenersRef = useRef<Array<{ remove: () => Promise<void> }>>([]);
  const wsRef = useRef<WebSocket | null>(null);
  const startedAtRef = useRef<number>(Date.now());
  const savedResultRef = useRef<boolean>(false);
  const lastHeartbeatRef = useRef<number>(Date.now());
  const lanPeerIdRef = useRef<string>(resolveTabLanPeerId());
  const onGameCompletedRef = useRef(onGameCompleted);
  onGameCompletedRef.current = onGameCompleted;
  const enabled = options?.enabled ?? true;

  const [state, setState] = useState<LanGameState>(() => ({
    lanPeerId: lanPeerIdRef.current,
    transportMode: null,
    role: null,
    connectionState: 'idle',
    errorCode: null,
    localName: 'Player 1',
    remoteName: 'Friend',
    localColor: 'w',
    timeControlId: '10m',
    fen: new Chess().fen(),
    moves: [],
    lastMove: null,
    status: 'setup',
    result: '*',
    reason: null,
    incomingDrawOffer: false,
    outgoingDrawOffer: false,
    incomingRematch: false,
    outgoingRematch: false,
    opponentDisconnected: false,
    chatMessages: [],
    discoveredHosts: [],
    localIps: [],
    hostingCode: null,
    hostingUrls: [],
    pendingJoinRequest: null,
    joinRequestStatus: 'idle',
    lanMatchId: null,
    targetOrigin: '',
    bluetoothDevices: [],
    bluetoothScanning: false,
  }));

  const stateRef = useRef(state);
  stateRef.current = state;

  const { clock, resetClock, recordMove, setPaused, syncFromHost } = useChessClock(
    state.timeControlId,
    {
      pauseOnHidden: false,
      onTimeout: (loser) => {
        if (stateRef.current.transportMode === 'local_ws') return; // Server sweeps local_ws clocks
        if (stateRef.current.role !== 'host' || stateRef.current.status !== 'playing') return;
        const res: Exclude<GameResult, '*'> = loser === 'w' ? '0-1' : '1-0';
        endMatch('host_broadcast', res, 'timeout');
      },
    }
  );

  const persistCompletedSummary = useCallback(
    (finalState: LanGameState, res: Exclude<GameResult, '*'>, reason: GameResultReason) => {
      if (savedResultRef.current) return;
      savedResultRef.current = true;
      const whiteName = finalState.localColor === 'w' ? finalState.localName : finalState.remoteName;
      const blackName = finalState.localColor === 'b' ? finalState.localName : finalState.remoteName;
      const summary: GameSummary = {
        id: finalState.lanMatchId || `lan-${Date.now()}`,
        mode: 'lan',
        whiteName,
        blackName,
        playerColor: finalState.localColor,
        timeControlId: finalState.timeControlId,
        result: res,
        reason,
        pgn: buildPgnFromMoves(finalState.moves, whiteName, blackName, res),
        finalFen: finalState.fen,
        moves: finalState.moves,
        moveCount: finalState.moves.length,
        durationMs: Math.max(1000, Date.now() - startedAtRef.current),
        createdAt: new Date().toISOString(),
        isCasual: true,
      };
      onGameCompletedRef.current?.(summary);
    },
    []
  );

  const endMatch = useCallback(
    (source: 'host_broadcast' | 'remote', res: Exclude<GameResult, '*'>, reason: GameResultReason) => {
      setPaused(true);
      if (source === 'host_broadcast') {
        peerRef.current?.send({ type: 'game_end', result: res, reason });
      }
      setState((prev) => {
        const next: LanGameState = {
          ...prev,
          status: 'ended',
          result: res,
          reason,
          incomingDrawOffer: false,
          outgoingDrawOffer: false,
          chatMessages: appendChatMessageIdempotent(
            prev.chatMessages,
            createSystemChatMessage('match_ended', { result: res, reason })
          ),
        };
        persistCompletedSummary(next, res, reason);
        return next;
      });
    },
    [persistCompletedSummary, setPaused]
  );

  const buildLanHeaders = useCallback((name: string, includeJson = false) => {
    const h: Record<string, string> = {
      'x-cb-lan-peer-id': lanPeerIdRef.current,
      'x-cb-player-name': encodeURIComponent(name || 'Player'),
    };
    if (includeJson) h['Content-Type'] = 'application/json';
    return h;
  }, []);

  const applyServerLanMatch = useCallback(
    (match: LanMatchRoom, isInitialStart = false) => {
      const peerId = lanPeerIdRef.current;
      const isWhite = match.whitePlayerId === peerId;
      const localColor: PlayerColor = isWhite ? 'w' : 'b';
      const localName = isWhite ? match.whiteName : match.blackName;
      const remoteName = isWhite ? match.blackName : match.whiteName;
      const role: LanRole = isWhite ? 'host' : 'guest';
      const turn = new Chess(match.fen).turn() as PlayerColor;

      if (isInitialStart || stateRef.current.lanMatchId !== match.id) {
        startedAtRef.current = match.createdAt || Date.now();
        savedResultRef.current = false;
        resetClock(match.timeControlId);
        if (wsRef.current?.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: 'subscribe_lan_match', matchId: match.id }));
        }
      }

      if (match.status === 'ended') {
        syncFromHost(match.whiteMs, match.blackMs, turn, true);
        setPaused(true);
      } else if (match.moves.length >= 1) {
        syncFromHost(match.whiteMs, match.blackMs, turn, false);
      }

      setState((prev) => {
        const next: LanGameState = {
          ...prev,
          transportMode: 'local_ws',
          role,
          connectionState: match.status === 'ended' ? 'ended' : 'connected',
          errorCode: null,
          localName,
          remoteName,
          localColor,
          timeControlId: match.timeControlId,
          fen: match.fen,
          moves: match.moves,
          lastMove: match.lastMove,
          status: match.status,
          result: match.result,
          reason: match.reason,
          incomingDrawOffer: Boolean(match.drawOfferFrom && match.drawOfferFrom !== localColor),
          outgoingDrawOffer: match.drawOfferFrom === localColor,
          incomingRematch: Boolean(match.rematchFrom && match.rematchFrom !== localColor),
          outgoingRematch: match.rematchFrom === localColor,
          pendingJoinRequest: null,
          joinRequestStatus: 'idle',
          lanMatchId: match.id,
          chatMessages: match.chatMessages,
        };
        if (match.status === 'ended' && match.result !== '*' && match.reason) {
          persistCompletedSummary(next, match.result, match.reason);
        }
        return next;
      });

      if (match.nextMatchId && match.nextMatchId !== match.id) {
        const base = stateRef.current.targetOrigin;
        void fetch(`${base}/api/lan/matches/${encodeURIComponent(match.nextMatchId)}`)
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => {
            if (d?.match) {
              applyServerLanMatch(d.match as LanMatchRoom, true);
            }
          })
          .catch(() => undefined);
      }
    },
    [persistCompletedSummary, resetClock, setPaused, syncFromHost]
  );

  const applyServerLanMatchRef = useRef(applyServerLanMatch);
  applyServerLanMatchRef.current = applyServerLanMatch;

  // Real-time WebSocket connection for LAN Host Discovery, Confirmation Modal & Live Match Sync
  const shouldMaintainWs =
    enabled ||
    state.transportMode === 'local_ws' ||
    Boolean(state.hostingCode) ||
    Boolean(state.lanMatchId);

  useEffect(() => {
    if (!shouldMaintainWs || typeof window === 'undefined') return;
    let disposed = false;
    let reconnectTimer: number | null = null;
    const origin = state.targetOrigin;

    const refreshHosts = async () => {
      try {
        const res = await fetch(`${origin}/api/lan/hosts`);
        if (!res.ok || disposed) return;
        const data = (await res.json()) as {
          hosts?: DiscoverableLanHost[];
          localIps?: string[];
        };
        setState((prev) => ({
          ...prev,
          discoveredHosts: filterDiscoverableLanHosts(data.hosts ?? [], lanPeerIdRef.current),
          localIps: data.localIps ?? prev.localIps,
        }));
      } catch {
        // ignore transient network errors
      }
    };

    const connectWs = () => {
      if (disposed) return;
      let wsUrl = '';
      if (origin) {
        const parsed = new URL(origin);
        const wsProto = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
        wsUrl = `${wsProto}//${parsed.host}/ws/lan?lanPeerId=${encodeURIComponent(lanPeerIdRef.current)}`;
      } else {
        const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        wsUrl = `${wsProto}//${window.location.host}/ws/lan?lanPeerId=${encodeURIComponent(lanPeerIdRef.current)}`;
      }

      const socket = new WebSocket(wsUrl);
      wsRef.current = socket;

      socket.onopen = () => {
        if (disposed) {
          socket.close();
          return;
        }
        socket.send(JSON.stringify({ type: 'subscribe_lan_hosts' }));
        if (stateRef.current.hostingCode) {
          socket.send(
            JSON.stringify({ type: 'subscribe_lan_host', code: stateRef.current.hostingCode })
          );
        }
        if (stateRef.current.lanMatchId) {
          socket.send(
            JSON.stringify({ type: 'subscribe_lan_match', matchId: stateRef.current.lanMatchId })
          );
        }
      };

      socket.onmessage = (event) => {
        if (disposed) return;
        try {
          const msg = JSON.parse(event.data as string) as
            | { type: 'lan_hosts_updated'; hosts: DiscoverableLanHost[]; localIps: string[] }
            | { type: 'lan_join_request'; code: string; joiner: LanPendingJoiner }
            | { type: 'lan_join_declined'; code: string; joinerPlayerId: string }
            | { type: 'lan_host_cancelled'; code: string }
            | { type: 'lan_match_started'; code: string; match: LanMatchRoom }
            | { type: 'lan_match_state'; match: LanMatchRoom };

          if (msg.type === 'lan_hosts_updated') {
            setState((prev) => ({
              ...prev,
              discoveredHosts: filterDiscoverableLanHosts(msg.hosts, lanPeerIdRef.current),
              localIps: msg.localIps,
            }));
          } else if (msg.type === 'lan_join_request') {
            if (
              stateRef.current.role === 'host' &&
              stateRef.current.hostingCode === msg.code
            ) {
              setState((prev) => ({
                ...prev,
                pendingJoinRequest: msg.joiner,
                connectionState: 'connecting',
              }));
            }
          } else if (msg.type === 'lan_join_declined') {
            if (
              stateRef.current.role === 'guest' &&
              msg.joinerPlayerId === lanPeerIdRef.current
            ) {
              setState((prev) => ({
                ...prev,
                role: null,
                transportMode: null,
                status: 'setup',
                connectionState: 'idle',
                hostingCode: null,
                joinRequestStatus: 'declined',
                errorCode: 'JOIN_DECLINED',
              }));
            }
          } else if (msg.type === 'lan_host_cancelled') {
            if (
              stateRef.current.role === 'guest' &&
              stateRef.current.hostingCode === msg.code &&
              stateRef.current.status === 'pairing'
            ) {
              setState((prev) => ({
                ...prev,
                role: null,
                transportMode: null,
                status: 'setup',
                connectionState: 'idle',
                hostingCode: null,
                joinRequestStatus: 'error',
                errorCode: 'HOST_CANCELLED',
              }));
            }
          } else if (msg.type === 'lan_match_started') {
            applyServerLanMatchRef.current(msg.match, true);
          } else if (msg.type === 'lan_match_state') {
            applyServerLanMatchRef.current(msg.match, false);
          }
        } catch {
          // ignore invalid frame
        }
      };

      socket.onclose = () => {
        if (!disposed) {
          reconnectTimer = window.setTimeout(connectWs, 2000);
        }
      };
    };

    void refreshHosts();
    connectWs();

    return () => {
      disposed = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      const sock = wsRef.current;
      wsRef.current = null;
      if (sock) {
        sock.onclose = null;
        sock.onerror = null;
        sock.onmessage = null;
        if (sock.readyState === WebSocket.OPEN) {
          sock.close();
        }
      }
    };
  }, [shouldMaintainWs, state.targetOrigin]);

  const refreshDiscoveredHosts = useCallback(async (overrideOrigin?: string) => {
    const base = overrideOrigin ?? stateRef.current.targetOrigin;
    try {
      const res = await fetch(`${base}/api/lan/hosts`);
      if (!res.ok) return [];
      const data = (await res.json()) as {
        hosts?: DiscoverableLanHost[];
        localIps?: string[];
      };
      const filtered = filterDiscoverableLanHosts(data.hosts ?? [], lanPeerIdRef.current);
      setState((prev) => ({
        ...prev,
        discoveredHosts: filtered,
        localIps: data.localIps ?? prev.localIps,
      }));
      return filtered;
    } catch {
      return [];
    }
  }, []);

  const closeBroadcastChannel = useCallback(() => {
    if (broadcastChannelRef.current) {
      try {
        broadcastChannelRef.current.close();
      } catch {
        // ignore
      }
      broadcastChannelRef.current = null;
    }
  }, []);

  const wirePeerRef = useRef<
    ((peer: LanWebRtcPeer | BluetoothChessPeer, role: 'host' | 'guest', localName: string) => void) | null
  >(null);

  const startAutomatedWebRtcHostFallback = useCallback(
    (cleanName: string, timeControlId: TimeControlId) => {
      if (!isWebRtcSupported() || typeof BroadcastChannel === 'undefined') {
        setState((prev) => ({
          ...prev,
          role: null,
          transportMode: null,
          status: 'setup',
          connectionState: 'idle',
          errorCode: 'LOCAL_SERVER_UNAVAILABLE',
        }));
        return;
      }

      closeBroadcastChannel();
      peerRef.current?.close();
      const code = generateFourDigitRoomCode();
      const peer = new LanWebRtcPeer();
      wirePeerRef.current?.(peer, 'host', cleanName);

      const channel = new BroadcastChannel(`cb-lan-room-${code}`);
      broadcastChannelRef.current = channel;

      setState((prev) => ({
        ...prev,
        transportMode: 'webrtc',
        role: 'host',
        localName: cleanName,
        localColor: 'w',
        timeControlId,
        status: 'pairing',
        connectionState: 'waiting_for_player',
        errorCode: null,
        hostingCode: code,
        hostingUrls: [],
        pendingJoinRequest: null,
      }));

      channel.onmessage = async (ev) => {
        const msg = ev.data as { type?: string; guestName?: string; payload?: unknown };
        if (!msg || typeof msg !== 'object') return;
        if (msg.type === 'join_hello') {
          try {
            const offer = await peer.createOfferPayload(cleanName);
            channel.postMessage({ type: 'webrtc_offer', payload: offer });
          } catch {
            setState((p) => ({ ...p, errorCode: 'CONNECTION_FAILED' }));
          }
        } else if (msg.type === 'webrtc_answer' && msg.payload) {
          try {
            const { guestName } = await peer.completeHandshakePayload(msg.payload as any);
            setState((p) => ({ ...p, remoteName: guestName, errorCode: null }));
          } catch {
            setState((p) => ({ ...p, errorCode: 'CONNECTION_FAILED' }));
          }
        }
      };
    },
    [closeBroadcastChannel]
  );

  const createLocalHostGame = useCallback(
    async (params: { playerName: string; timeControlId: TimeControlId }) => {
      const cleanName = params.playerName.trim().slice(0, 20) || 'Player 1';
      closeBroadcastChannel();
      peerRef.current?.close();
      peerRef.current = null;

      setState((prev) => ({
        ...prev,
        transportMode: 'local_ws',
        role: 'host',
        localName: cleanName,
        localColor: 'w',
        timeControlId: params.timeControlId,
        status: 'pairing',
        connectionState: 'waiting_for_player',
        errorCode: null,
        pendingJoinRequest: null,
        hostingCode: null,
        hostingUrls: [],
        targetOrigin: '',
      }));

      try {
        const res = await fetch('/api/lan/hosts', {
          method: 'POST',
          headers: buildLanHeaders(cleanName, true),
          body: JSON.stringify({
            playerName: cleanName,
            timeControlId: params.timeControlId,
          }),
        });
        const contentType = res.headers.get('content-type') || '';
        const data = contentType.includes('application/json')
          ? await res.json().catch(() => ({}))
          : {};
        if (!res.ok || !data.host) {
          if (res.status === 404 || !contentType.includes('application/json')) {
            startAutomatedWebRtcHostFallback(cleanName, params.timeControlId);
            return;
          }
          setState((prev) => ({
            ...prev,
            role: null,
            transportMode: null,
            status: 'setup',
            connectionState: 'idle',
            errorCode: data.error || 'HOST_FAILED',
          }));
          return;
        }
        const hostInfo = data.host as DiscoverableLanHost;
        setState((prev) => ({
          ...prev,
          hostingCode: hostInfo.code,
          hostingUrls: hostInfo.localUrls ?? [],
          localIps: data.localIps ?? prev.localIps,
          discoveredHosts: filterDiscoverableLanHosts(data.hosts ?? [], lanPeerIdRef.current),
        }));
        if (wsRef.current?.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: 'subscribe_lan_host', code: hostInfo.code }));
        }
      } catch {
        startAutomatedWebRtcHostFallback(cleanName, params.timeControlId);
      }
    },
    [buildLanHeaders, closeBroadcastChannel, startAutomatedWebRtcHostFallback]
  );

  const joinAutomatedWebRtcFallback = useCallback(
    (hostCode: string, cleanName: string) => {
      if (!isWebRtcSupported() || typeof BroadcastChannel === 'undefined') {
        setState((prev) => ({
          ...prev,
          role: null,
          transportMode: null,
          status: 'setup',
          joinRequestStatus: 'error',
          errorCode: 'LOCAL_SERVER_UNAVAILABLE',
        }));
        return;
      }

      closeBroadcastChannel();
      peerRef.current?.close();
      const peer = new LanWebRtcPeer();
      wirePeerRef.current?.(peer, 'guest', cleanName);

      const channel = new BroadcastChannel(`cb-lan-room-${hostCode}`);
      broadcastChannelRef.current = channel;

      setState((prev) => ({
        ...prev,
        transportMode: 'webrtc',
        role: 'guest',
        localName: cleanName,
        localColor: 'b',
        hostingCode: hostCode,
        status: 'pairing',
        connectionState: 'connecting',
        joinRequestStatus: 'sending',
        errorCode: null,
      }));

      const timeoutId = window.setTimeout(() => {
        if (stateRef.current.status === 'pairing' && stateRef.current.transportMode === 'webrtc') {
          closeBroadcastChannel();
          peer.close();
          setState((p) => ({
            ...p,
            role: null,
            transportMode: null,
            status: 'setup',
            connectionState: 'idle',
            joinRequestStatus: 'error',
            errorCode: 'HOST_NOT_FOUND',
          }));
        }
      }, 6000);

      channel.onmessage = async (ev) => {
        const msg = ev.data as { type?: string; payload?: unknown };
        if (!msg || typeof msg !== 'object') return;
        if (msg.type === 'webrtc_offer' && msg.payload) {
          window.clearTimeout(timeoutId);
          try {
            const { answerPayload, hostName } = await peer.acceptOfferPayload(
              msg.payload as any,
              cleanName
            );
            setState((p) => ({ ...p, remoteName: hostName }));
            channel.postMessage({ type: 'webrtc_answer', payload: answerPayload });
          } catch {
            setState((p) => ({
              ...p,
              role: null,
              transportMode: null,
              status: 'setup',
              joinRequestStatus: 'error',
              errorCode: 'CONNECTION_FAILED',
            }));
          }
        }
      };

      channel.postMessage({ type: 'join_hello', guestName: cleanName, peerId: lanPeerIdRef.current });
    },
    [closeBroadcastChannel]
  );

  const sendJoinHostRequest = useCallback(
    async (rawTargetOrCode: string, playerName: string) => {
      const cleanName = playerName.trim().slice(0, 20) || 'Player 2';
      const parsed = parseJoinHostTarget(rawTargetOrCode);
      if (parsed.kind === 'empty' || parsed.kind === 'invalid') {
        setState((prev) => ({
          ...prev,
          errorCode: 'INVALID_HOST_TARGET',
          joinRequestStatus: 'error',
        }));
        return;
      }

      const targetOrigin = parsed.kind === 'ip' ? parsed.origin : '';
      let hostCode = parsed.code ?? '';

      setState((prev) => ({
        ...prev,
        errorCode: null,
        localName: cleanName,
        joinRequestStatus: 'sending',
        targetOrigin,
      }));

      try {
        // If user entered an IP without a host code, discover the active host at that IP
        if (!hostCode && parsed.kind === 'ip') {
          const hostsRes = await fetch(`${targetOrigin}/api/lan/hosts`);
          if (!hostsRes.ok) {
            setState((prev) => ({
              ...prev,
              joinRequestStatus: 'error',
              errorCode: 'HOST_UNREACHABLE',
            }));
            return;
          }
          const hostsData = (await hostsRes.json()) as {
            hosts?: DiscoverableLanHost[];
            localIps?: string[];
          };
          const available = filterDiscoverableLanHosts(
            hostsData.hosts ?? [],
            lanPeerIdRef.current
          );
          if (available.length === 0) {
            setState((prev) => ({
              ...prev,
              discoveredHosts: [],
              joinRequestStatus: 'error',
              errorCode: 'NO_ACTIVE_HOST',
            }));
            return;
          }
          if (available.length > 1) {
            setState((prev) => ({
              ...prev,
              discoveredHosts: available,
              joinRequestStatus: 'idle',
              errorCode: 'MULTIPLE_HOSTS_SELECT_ONE',
            }));
            return;
          }
          hostCode = available[0].code;
        }

        if (!hostCode) {
          setState((prev) => ({
            ...prev,
            joinRequestStatus: 'error',
            errorCode: 'HOST_NOT_FOUND',
          }));
          return;
        }

        // Subscribe to host room updates before sending request
        if (wsRef.current?.readyState === WebSocket.OPEN && !targetOrigin) {
          wsRef.current.send(JSON.stringify({ type: 'subscribe_lan_host', code: hostCode }));
        }

        const res = await fetch(
          `${targetOrigin}/api/lan/hosts/${encodeURIComponent(hostCode)}/join-request`,
          {
            method: 'POST',
            headers: buildLanHeaders(cleanName, true),
            body: JSON.stringify({ playerName: cleanName, instant: true }),
          }
        );
        const contentType = res.headers.get('content-type') || '';
        const data = contentType.includes('application/json')
          ? await res.json().catch(() => ({}))
          : {};

        if (!res.ok) {
          if ((res.status === 404 || !contentType.includes('application/json')) && !targetOrigin && parsed.kind === 'code') {
            joinAutomatedWebRtcFallback(hostCode, cleanName);
            return;
          }
          setState((prev) => ({
            ...prev,
            role: null,
            transportMode: null,
            status: 'setup',
            joinRequestStatus: 'error',
            errorCode: data.error || 'JOIN_REQUEST_FAILED',
          }));
          return;
        }

        if (data.instant && data.match) {
          applyServerLanMatch(data.match as LanMatchRoom, true);
          return;
        }

        const hostObj = data.host as DiscoverableLanHost | undefined;
        setState((prev) => ({
          ...prev,
          transportMode: 'local_ws',
          role: 'guest',
          localColor: 'b',
          remoteName: hostObj?.hostName ?? prev.remoteName,
          timeControlId: hostObj?.timeControlId ?? prev.timeControlId,
          hostingCode: hostCode,
          status: 'pairing',
          connectionState: 'connecting',
          joinRequestStatus: 'waiting_approval',
          errorCode: null,
        }));

        if (wsRef.current?.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: 'subscribe_lan_host', code: hostCode }));
        }
      } catch {
        if (!targetOrigin && hostCode && parsed.kind === 'code') {
          joinAutomatedWebRtcFallback(hostCode, cleanName);
          return;
        }
        setState((prev) => ({
          ...prev,
          role: null,
          transportMode: null,
          status: 'setup',
          joinRequestStatus: 'error',
          errorCode: 'CONNECTION_FAILED',
        }));
      }
    },
    [applyServerLanMatch, buildLanHeaders, joinAutomatedWebRtcFallback]
  );

  const respondToJoinRequest = useCallback(
    async (accepted: boolean) => {
      const code = stateRef.current.hostingCode;
      if (!code || stateRef.current.role !== 'host') return;
      try {
        const res = await fetch(`/api/lan/hosts/${encodeURIComponent(code)}/respond`, {
          method: 'POST',
          headers: buildLanHeaders(stateRef.current.localName, true),
          body: JSON.stringify({ accepted }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setState((prev) => ({
            ...prev,
            errorCode: data.error || 'RESPOND_FAILED',
          }));
          return;
        }
        if (accepted && data.match) {
          applyServerLanMatch(data.match as LanMatchRoom, true);
        } else {
          setState((prev) => ({
            ...prev,
            pendingJoinRequest: null,
            connectionState: 'waiting_for_player',
          }));
        }
      } catch {
        setState((prev) => ({ ...prev, errorCode: 'CONNECTION_FAILED' }));
      }
    },
    [applyServerLanMatch, buildLanHeaders]
  );

  // ---------------------------------------------------------------------------
  // WebRTC QR Fallback Message Handler
  // ---------------------------------------------------------------------------
  const handleIncomingMessage = useCallback(
    (msg: LanMessage) => {
      lastHeartbeatRef.current = Date.now();
      const cur = stateRef.current;

      switch (msg.type) {
        case 'heartbeat':
          setState((p) => (p.opponentDisconnected ? { ...p, opponentDisconnected: false } : p));
          return;

        case 'handshake': {
          setState((p) => ({ ...p, remoteName: msg.playerName }));
          if (cur.role === 'host') {
            const tc = TIME_CONTROLS[cur.timeControlId];
            const startFen = new Chess().fen();
            startedAtRef.current = Date.now();
            savedResultRef.current = false;
            resetClock(cur.timeControlId);
            peerRef.current?.send({
              type: 'game_start',
              hostName: cur.localName,
              guestName: msg.playerName,
              hostColor: cur.localColor,
              timeControlId: cur.timeControlId,
              initialFen: startFen,
              whiteMs: tc.initialMs,
              blackMs: tc.initialMs,
            });
            setState((p) => ({
              ...p,
              remoteName: msg.playerName,
              status: 'playing',
              fen: startFen,
              moves: [],
              lastMove: null,
              result: '*',
              reason: null,
              chatMessages: [
                createSystemChatMessage('player_joined', {
                  whiteName: cur.localColor === 'w' ? cur.localName : msg.playerName,
                  blackName: cur.localColor === 'b' ? cur.localName : msg.playerName,
                }),
              ],
            }));
          }
          return;
        }

        case 'game_start': {
          const guestColor: PlayerColor = msg.hostColor === 'w' ? 'b' : 'w';
          startedAtRef.current = Date.now();
          savedResultRef.current = false;
          resetClock(msg.timeControlId);
          setState((p) => ({
            ...p,
            remoteName: msg.hostName,
            localColor: guestColor,
            timeControlId: msg.timeControlId,
            fen: msg.initialFen,
            moves: [],
            lastMove: null,
            status: 'playing',
            result: '*',
            reason: null,
            chatMessages: [
              createSystemChatMessage('player_joined', {
                whiteName: msg.hostColor === 'w' ? msg.hostName : msg.guestName,
                blackName: msg.hostColor === 'b' ? msg.hostName : msg.guestName,
              }),
            ],
          }));
          return;
        }

        case 'move': {
          if (cur.status !== 'playing') return;
          const chess = new Chess(cur.fen);
          const expectedTurn = chess.turn();
          if (expectedTurn === cur.localColor) return;
          if (msg.ply !== cur.moves.length + 1) return;

          const outcome = tryMakeMove(cur.fen, msg.from as Square, msg.to as Square, msg.promotion);
          if (!outcome.valid || !outcome.record) {
            peerRef.current?.send({
              type: 'error',
              code: 'ILLEGAL_MOVE',
              message: 'Move rejected by chess.js',
            });
            return;
          }

          if (cur.role === 'host') {
            recordMove(expectedTurn, outcome.record.ply);
          } else {
            syncFromHost(msg.whiteMs, msg.blackMs, outcome.status.turn, false);
          }

          setState((p) => ({
            ...p,
            fen: outcome.nextFen,
            moves: [...p.moves, outcome.record!],
            lastMove: { from: msg.from as Square, to: msg.to as Square },
            incomingDrawOffer: false,
            outgoingDrawOffer: false,
            chatMessages:
              !outcome.status.isGameOver && outcome.status.inCheck
                ? appendChatMessageIdempotent(
                    p.chatMessages,
                    createSystemChatMessage('check', { checkTurn: outcome.status.turn })
                  )
                : p.chatMessages,
          }));

          if (outcome.status.isGameOver && outcome.status.result !== '*' && outcome.status.reason) {
            endMatch(
              cur.role === 'host' ? 'host_broadcast' : 'remote',
              outcome.status.result,
              outcome.status.reason
            );
          }
          return;
        }

        case 'clock_sync':
          if (cur.role === 'guest') {
            syncFromHost(msg.whiteMs, msg.blackMs, msg.activeColor, msg.paused);
          }
          return;

        case 'draw_offer':
          setState((p) => ({ ...p, incomingDrawOffer: true }));
          return;

        case 'draw_response':
          if (msg.accepted) {
            endMatch(cur.role === 'host' ? 'host_broadcast' : 'remote', '1/2-1/2', 'draw_agreement');
          } else {
            setState((p) => ({ ...p, outgoingDrawOffer: false }));
          }
          return;

        case 'resign': {
          const winner: Exclude<GameResult, '*'> = msg.fromColor === 'w' ? '0-1' : '1-0';
          endMatch(cur.role === 'host' ? 'host_broadcast' : 'remote', winner, 'resignation');
          return;
        }

        case 'rematch_request':
          setState((p) => ({ ...p, incomingRematch: true }));
          return;

        case 'rematch_response':
          if (msg.accepted && cur.role === 'host') {
            const swapped: PlayerColor = cur.localColor === 'w' ? 'b' : 'w';
            const tc = TIME_CONTROLS[cur.timeControlId];
            const startFen = new Chess().fen();
            startedAtRef.current = Date.now();
            savedResultRef.current = false;
            resetClock(cur.timeControlId);
            peerRef.current?.send({
              type: 'game_start',
              hostName: cur.localName,
              guestName: cur.remoteName,
              hostColor: swapped,
              timeControlId: cur.timeControlId,
              initialFen: startFen,
              whiteMs: tc.initialMs,
              blackMs: tc.initialMs,
            });
            setState((p) => ({
              ...p,
              localColor: swapped,
              status: 'playing',
              fen: startFen,
              moves: [],
              lastMove: null,
              result: '*',
              reason: null,
              incomingRematch: false,
              outgoingRematch: false,
            }));
          } else if (!msg.accepted) {
            setState((p) => ({ ...p, outgoingRematch: false }));
          }
          return;

        case 'game_end':
          endMatch('remote', msg.result, msg.reason);
          return;

        case 'reconnect_state': {
          const statusInfo = getBoardStatus(msg.fen);
          syncFromHost(msg.whiteMs, msg.blackMs, statusInfo.turn, false);
          setState((p) => ({
            ...p,
            fen: msg.fen,
            moves: msg.moves,
            opponentDisconnected: false,
          }));
          return;
        }

        case 'chat_message': {
          const clean = sanitizeMatchChatText(msg.text);
          if (!clean) return;
          setState((p) => ({
            ...p,
            chatMessages: appendChatMessageIdempotent(p.chatMessages, {
              id: msg.id,
              kind: 'chat',
              senderId: `lan-${msg.senderColor}`,
              senderName: msg.senderName,
              senderColor: msg.senderColor,
              text: clean,
              createdAt: msg.ts,
            }),
          }));
          return;
        }

        case 'emoji_reaction': {
          setState((p) => ({
            ...p,
            chatMessages: appendChatMessageIdempotent(p.chatMessages, {
              id: msg.id,
              kind: 'emoji',
              senderId: `lan-${msg.senderColor}`,
              senderName: msg.senderName,
              senderColor: msg.senderColor,
              text: msg.text,
              emoji: msg.emoji,
              reactionId: msg.reactionId,
              createdAt: msg.ts,
            }),
          }));
          return;
        }

        case 'error':
          setState((p) => ({ ...p, errorCode: msg.code }));
          return;
      }
    },
    [endMatch, recordMove, resetClock, syncFromHost]
  );

  const wirePeer = useCallback(
    (peer: LanWebRtcPeer | BluetoothChessPeer, role: 'host' | 'guest', localName: string) => {
      peerRef.current = peer;
      peer.onMessage = handleIncomingMessage;
      peer.onConnectionChange = (connState) => {
        setState((p) => ({
          ...p,
          connectionState: connState,
          opponentDisconnected: connState === 'reconnecting' || connState === 'disconnected',
        }));
        if (connState === 'connected' && role === 'guest') {
          peer.send({ type: 'handshake', playerName: localName, role: 'guest' });
        }
        if (connState === 'reconnecting' || connState === 'disconnected') {
          setPaused(true);
        } else if (connState === 'connected' && stateRef.current.status === 'playing') {
          setPaused(false);
        }
      };
      peer.onError = (code) => {
        setState((p) => ({ ...p, errorCode: code }));
      };
    },
    [handleIncomingMessage, setPaused]
  );
  wirePeerRef.current = wirePeer;

  // Heartbeat & host periodic clock sync (automated WebRTC & Bluetooth modes)
  useEffect(() => {
    if (
      state.status !== 'playing' ||
      (state.transportMode !== 'webrtc' && state.transportMode !== 'bluetooth')
    ) {
      return;
    }
    const id = window.setInterval(() => {
      peerRef.current?.send({
        type: 'heartbeat',
        pingId: Math.random().toString(36).slice(2, 8),
      });
      if (stateRef.current.role === 'host') {
        peerRef.current?.send({
          type: 'clock_sync',
          whiteMs: clock.whiteMs,
          blackMs: clock.blackMs,
          activeColor: clock.activeColor,
          paused: clock.paused,
        });
      }
      if (Date.now() - lastHeartbeatRef.current > 12000) {
        setState((p) => (p.opponentDisconnected ? p : { ...p, opponentDisconnected: true }));
      }
    }, 3000);
    return () => window.clearInterval(id);
  }, [state.status, state.transportMode, clock.whiteMs, clock.blackMs, clock.activeColor, clock.paused]);

  const cleanupBtScanListeners = useCallback(async () => {
    const cur = btScanListenersRef.current;
    btScanListenersRef.current = [];
    await Promise.all(cur.map((h) => h.remove().catch(() => undefined)));
  }, []);

  const startBluetoothHost = async (params: {
    playerName: string;
    colorPref: 'w' | 'b' | 'random';
    timeControlId: TimeControlId;
  }) => {
    if (!isNativeAndroidBluetoothSupported()) {
      setState((p) => ({ ...p, errorCode: 'BLUETOOTH_UNSUPPORTED' }));
      return;
    }
    const cleanName = params.playerName.trim().slice(0, 20) || 'Player 1';
    const hostColor: PlayerColor =
      params.colorPref === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : params.colorPref;

    peerRef.current?.close();
    const btPeer = new BluetoothChessPeer();
    wirePeer(btPeer, 'host', cleanName);

    setState((p) => ({
      ...p,
      transportMode: 'bluetooth',
      role: 'host',
      localName: cleanName,
      localColor: hostColor,
      timeControlId: params.timeControlId,
      status: 'pairing',
      connectionState: 'waiting_for_player',
      errorCode: null,
    }));

    try {
      await btPeer.attachListeners();
      await getBluetoothChessPlugin().startHost({
        playerName: cleanName,
        makeDiscoverable: true,
      });
    } catch (err) {
      btPeer.close();
      peerRef.current = null;
      const msg = err instanceof Error ? err.message : String(err ?? '');
      const code = msg.includes('PERMISSION')
        ? 'BLUETOOTH_PERMISSION_DENIED'
        : msg.includes('DISABLED')
        ? 'BLUETOOTH_DISABLED'
        : msg.includes('UNSUPPORTED')
        ? 'BLUETOOTH_UNSUPPORTED'
        : 'BLUETOOTH_HOST_FAILED';
      setState((p) => ({
        ...p,
        transportMode: null,
        role: null,
        status: 'setup',
        connectionState: 'idle',
        errorCode: code,
      }));
    }
  };

  const scanBluetoothDevices = useCallback(async () => {
    if (!isNativeAndroidBluetoothSupported()) {
      setState((p) => ({ ...p, errorCode: 'BLUETOOTH_UNSUPPORTED' }));
      return;
    }
    await cleanupBtScanListeners();
    setState((p) => ({ ...p, bluetoothScanning: true, errorCode: null }));
    const plugin = getBluetoothChessPlugin();

    try {
      const foundHandle = await plugin.addListener('btDeviceFound', (device) => {
        setState((p) => ({
          ...p,
          bluetoothDevices: sortAndFilterBluetoothDevices([...p.bluetoothDevices, device]),
        }));
      });
      const finishHandle = await plugin.addListener('btScanFinished', () => {
        setState((p) => ({ ...p, bluetoothScanning: false }));
      });
      btScanListenersRef.current = [foundHandle, finishHandle];

      const res = await plugin.scanDevices();
      setState((p) => ({
        ...p,
        bluetoothDevices: sortAndFilterBluetoothDevices(res.bonded ?? []),
        bluetoothScanning: Boolean(res.discovering),
      }));
    } catch (err) {
      await cleanupBtScanListeners();
      const msg = err instanceof Error ? err.message : String(err ?? '');
      const code = msg.includes('PERMISSION')
        ? 'BLUETOOTH_PERMISSION_DENIED'
        : msg.includes('DISABLED')
        ? 'BLUETOOTH_DISABLED'
        : 'BLUETOOTH_UNSUPPORTED';
      setState((p) => ({ ...p, bluetoothScanning: false, errorCode: code }));
    }
  }, [cleanupBtScanListeners]);

  const connectBluetoothDevice = async (address: string, playerName: string) => {
    if (!isNativeAndroidBluetoothSupported()) {
      setState((p) => ({ ...p, errorCode: 'BLUETOOTH_UNSUPPORTED' }));
      return;
    }
    const cleanName = playerName.trim().slice(0, 20) || 'Friend';
    await cleanupBtScanListeners();
    await getBluetoothChessPlugin().stopScan().catch(() => undefined);

    peerRef.current?.close();
    const btPeer = new BluetoothChessPeer();
    wirePeer(btPeer, 'guest', cleanName);

    setState((p) => ({
      ...p,
      transportMode: 'bluetooth',
      role: 'guest',
      localName: cleanName,
      status: 'pairing',
      connectionState: 'connecting',
      bluetoothScanning: false,
      errorCode: null,
    }));

    try {
      await btPeer.attachListeners();
      const res = await getBluetoothChessPlugin().connectToDevice({ address });
      btPeer.markConnected();
      btPeer.send({ type: 'handshake', playerName: cleanName, role: 'guest' });
      setState((p) => ({
        ...p,
        remoteName: res.deviceName || p.remoteName,
        connectionState: 'connected',
      }));
    } catch (err) {
      btPeer.close();
      peerRef.current = null;
      const msg = err instanceof Error ? err.message : String(err ?? '');
      const code = msg.includes('PERMISSION')
        ? 'BLUETOOTH_PERMISSION_DENIED'
        : msg.includes('DISABLED')
        ? 'BLUETOOTH_DISABLED'
        : 'BLUETOOTH_CONNECT_FAILED';
      setState((p) => ({
        ...p,
        transportMode: null,
        role: null,
        status: 'setup',
        connectionState: 'idle',
        errorCode: code,
      }));
    }
  };

  const postLocalWsAction = useCallback(
    async (action: Record<string, unknown>) => {
      const matchId = stateRef.current.lanMatchId;
      if (!matchId) return false;
      try {
        const res = await fetch(
          `${stateRef.current.targetOrigin}/api/lan/matches/${encodeURIComponent(matchId)}/action`,
          {
            method: 'POST',
            headers: buildLanHeaders(stateRef.current.localName, true),
            body: JSON.stringify(action),
          }
        );
        const data = await res.json().catch(() => ({}));
        if (!res.ok) return false;
        if (data.rematchMatch) {
          applyServerLanMatch(data.rematchMatch as LanMatchRoom, true);
        } else if (data.match) {
          applyServerLanMatch(data.match as LanMatchRoom, false);
        }
        return true;
      } catch {
        return false;
      }
    },
    [applyServerLanMatch, buildLanHeaders]
  );

  const makeLanMove = (from: Square, to: Square, promotion?: 'q' | 'r' | 'b' | 'n'): boolean => {
    const cur = stateRef.current;
    if (cur.status !== 'playing') return false;
    const chess = new Chess(cur.fen);
    if (chess.turn() !== cur.localColor) return false;

    const outcome = tryMakeMove(cur.fen, from, to, promotion);
    if (!outcome.valid || !outcome.record) return false;

    if (cur.transportMode === 'local_ws' && cur.lanMatchId) {
      // Optimistic local clock & move update, synced immediately with server authoritative state
      recordMove(cur.localColor, outcome.record.ply);
      setState((p) => ({
        ...p,
        fen: outcome.nextFen,
        moves: [...p.moves, outcome.record!],
        lastMove: { from, to },
        incomingDrawOffer: false,
        outgoingDrawOffer: false,
      }));
      void fetch(
        `${cur.targetOrigin}/api/lan/matches/${encodeURIComponent(cur.lanMatchId)}/move`,
        {
          method: 'POST',
          headers: buildLanHeaders(cur.localName, true),
          body: JSON.stringify({ from, to, promotion }),
        }
      )
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d?.match) applyServerLanMatch(d.match as LanMatchRoom, false);
        })
        .catch(() => undefined);
      return true;
    }

    recordMove(cur.localColor, outcome.record.ply);

    peerRef.current?.send({
      type: 'move',
      ply: outcome.record.ply,
      from,
      to,
      promotion,
      san: outcome.record.san,
      fenAfter: outcome.nextFen,
      whiteMs: clock.whiteMs,
      blackMs: clock.blackMs,
    });

    setState((p) => ({
      ...p,
      fen: outcome.nextFen,
      moves: [...p.moves, outcome.record!],
      lastMove: { from, to },
      incomingDrawOffer: false,
      outgoingDrawOffer: false,
      chatMessages:
        !outcome.status.isGameOver && outcome.status.inCheck
          ? appendChatMessageIdempotent(
              p.chatMessages,
              createSystemChatMessage('check', { checkTurn: outcome.status.turn })
            )
          : p.chatMessages,
    }));

    if (outcome.status.isGameOver && outcome.status.result !== '*' && outcome.status.reason) {
      endMatch('host_broadcast', outcome.status.result, outcome.status.reason);
    }
    return true;
  };

  const sendLanChat = (rawText: string): boolean => {
    const clean = sanitizeMatchChatText(rawText);
    if (!clean) return false;
    const id = `lan-chat-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    if (stateRef.current.transportMode === 'local_ws' && stateRef.current.lanMatchId) {
      void postLocalWsAction({ type: 'chat', id, text: clean });
      return true;
    }

    const sent = peerRef.current?.send({
      type: 'chat_message',
      id,
      senderName: state.localName,
      senderColor: state.localColor,
      text: clean,
    });
    setState((p) => ({
      ...p,
      chatMessages: appendChatMessageIdempotent(p.chatMessages, {
        id,
        kind: 'chat',
        senderId: `lan-${p.localColor}`,
        senderName: p.localName,
        senderColor: p.localColor,
        text: clean,
        createdAt: Date.now(),
      }),
    }));
    return Boolean(sent);
  };

  const sendLanReaction = (reactionId: string): boolean => {
    const reaction = resolveReactionById(reactionId);
    if (!reaction) return false;
    const id = `lan-emoji-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    if (stateRef.current.transportMode === 'local_ws' && stateRef.current.lanMatchId) {
      void postLocalWsAction({ type: 'emoji', id, reactionId: reaction.id });
      return true;
    }

    const sent = peerRef.current?.send({
      type: 'emoji_reaction',
      id,
      senderName: state.localName,
      senderColor: state.localColor,
      reactionId: reaction.id,
      emoji: reaction.emoji,
      text: reaction.labelEn,
    });
    setState((p) => ({
      ...p,
      chatMessages: appendChatMessageIdempotent(p.chatMessages, {
        id,
        kind: 'emoji',
        senderId: `lan-${p.localColor}`,
        senderName: p.localName,
        senderColor: p.localColor,
        text: reaction.labelEn,
        emoji: reaction.emoji,
        reactionId: reaction.id,
        createdAt: Date.now(),
      }),
    }));
    return Boolean(sent);
  };

  const resignLan = () => {
    if (stateRef.current.transportMode === 'local_ws' && stateRef.current.lanMatchId) {
      void postLocalWsAction({ type: 'resign' });
      return;
    }
    peerRef.current?.send({ type: 'resign', fromColor: state.localColor });
    const winner: Exclude<GameResult, '*'> = state.localColor === 'w' ? '0-1' : '1-0';
    endMatch('host_broadcast', winner, 'resignation');
  };

  const abortLan = () => {
    if (state.moves.length > 2) return;
    if (stateRef.current.transportMode === 'local_ws' && stateRef.current.lanMatchId) {
      void postLocalWsAction({ type: 'abort' });
      return;
    }
    endMatch('host_broadcast', '1/2-1/2', 'aborted');
  };

  const offerDrawLan = () => {
    if (stateRef.current.transportMode === 'local_ws' && stateRef.current.lanMatchId) {
      void postLocalWsAction({ type: 'draw_offer' });
      return;
    }
    peerRef.current?.send({ type: 'draw_offer', fromColor: state.localColor });
    setState((p) => ({ ...p, outgoingDrawOffer: true }));
  };

  const respondDrawLan = (accepted: boolean) => {
    if (stateRef.current.transportMode === 'local_ws' && stateRef.current.lanMatchId) {
      void postLocalWsAction({ type: 'draw_response', accepted });
      return;
    }
    peerRef.current?.send({ type: 'draw_response', accepted });
    if (accepted) {
      endMatch('host_broadcast', '1/2-1/2', 'draw_agreement');
    } else {
      setState((p) => ({ ...p, incomingDrawOffer: false }));
    }
  };

  const requestRematchLan = () => {
    if (stateRef.current.transportMode === 'local_ws' && stateRef.current.lanMatchId) {
      void postLocalWsAction({ type: 'rematch_request' });
      return;
    }
    peerRef.current?.send({ type: 'rematch_request', fromColor: state.localColor });
    setState((p) => ({ ...p, outgoingRematch: true }));
  };

  const respondRematchLan = (accepted: boolean) => {
    if (stateRef.current.transportMode === 'local_ws' && stateRef.current.lanMatchId) {
      void postLocalWsAction({ type: 'rematch_response', accepted });
      return;
    }
    peerRef.current?.send({ type: 'rematch_response', accepted });
    if (accepted && state.role === 'host') {
      const swapped: PlayerColor = state.localColor === 'w' ? 'b' : 'w';
      const tc = TIME_CONTROLS[state.timeControlId];
      const startFen = new Chess().fen();
      startedAtRef.current = Date.now();
      savedResultRef.current = false;
      resetClock(state.timeControlId);
      peerRef.current?.send({
        type: 'game_start',
        hostName: state.localName,
        guestName: state.remoteName,
        hostColor: swapped,
        timeControlId: state.timeControlId,
        initialFen: startFen,
        whiteMs: tc.initialMs,
        blackMs: tc.initialMs,
      });
      setState((p) => ({
        ...p,
        localColor: swapped,
        status: 'playing',
        fen: startFen,
        moves: [],
        lastMove: null,
        result: '*',
        reason: null,
        incomingRematch: false,
        outgoingRematch: false,
      }));
    } else {
      setState((p) => ({ ...p, incomingRematch: false }));
    }
  };

  const leaveLanRoom = useCallback(() => {
    const cur = stateRef.current;
    if (cur.role === 'host' && cur.hostingCode && cur.status === 'pairing' && cur.transportMode === 'local_ws') {
      void fetch(`/api/lan/hosts/${encodeURIComponent(cur.hostingCode)}`, {
        method: 'DELETE',
        headers: buildLanHeaders(cur.localName),
      }).catch(() => undefined);
    }
    closeBroadcastChannel();
    void cleanupBtScanListeners();
    if (isNativeAndroidBluetoothSupported()) {
      void getBluetoothChessPlugin().stopScan().catch(() => undefined);
    }
    peerRef.current?.close();
    peerRef.current = null;
    setPaused(true);
    setState((p) => ({
      ...p,
      transportMode: null,
      role: null,
      connectionState: 'idle',
      status: 'setup',
      hostingCode: null,
      hostingUrls: [],
      pendingJoinRequest: null,
      joinRequestStatus: 'idle',
      lanMatchId: null,
      targetOrigin: '',
      bluetoothScanning: false,
      errorCode: null,
      opponentDisconnected: false,
    }));
  }, [buildLanHeaders, cleanupBtScanListeners, closeBroadcastChannel, setPaused]);

  useEffect(() => {
    return () => {
      closeBroadcastChannel();
      void cleanupBtScanListeners();
      peerRef.current?.close();
    };
  }, [cleanupBtScanListeners, closeBroadcastChannel]);

  return {
    state,
    clock,
    refreshDiscoveredHosts,
    createLocalHostGame,
    sendJoinHostRequest,
    respondToJoinRequest,
    startBluetoothHost,
    scanBluetoothDevices,
    connectBluetoothDevice,
    makeLanMove,
    sendLanChat,
    sendLanReaction,
    resignLan,
    abortLan,
    offerDrawLan,
    respondDrawLan,
    requestRematchLan,
    respondRematchLan,
    endByDisconnect: () => endMatch('host_broadcast', '1/2-1/2', 'disconnect'),
    leaveLanRoom,
  };
}
