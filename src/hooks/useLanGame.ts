import { useCallback, useEffect, useRef, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import {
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
import { applyIncomingP2pMove, executeLocalP2pMove } from '../lib/lan/p2pProtocol';
import {
  filterDiscoverableLanHosts,
  generateFourDigitRoomCode,
  isValidFourDigitRoomCode,
  parseJoinHostTarget,
  type DiscoverableLanHost,
  type LanPendingJoiner,
} from '../lib/lan/localHostHelpers';
import {
  applyLanMatchActionPure,
  applyLanMatchMovePure,
  applyLocalStorageLanAction,
  applyLocalStorageLanMove,
  buildLanMatchRoom,
  getLocalStorageLanRoom,
  joinLocalStorageLanRoom,
  listLocalStorageLanHosts,
  removeLocalStorageLanRoom,
  saveLocalStorageLanHost,
  shouldAcceptIncomingMatchState,
  updateLocalStorageLanRoomMatch,
  type LanRelayAction,
} from '../lib/lan/roomRelay';
import type { Unsubscribe } from 'firebase/firestore';
import {
  cancelFirestoreLanHostRoom,
  createFirestoreLanHostRoom,
  isFirestoreLanRelayAvailable,
  joinFirestoreLanRoom,
  submitFirestoreLanAction,
  submitFirestoreLanMove,
  subscribeFirestoreLanRoom,
} from '../lib/lan/firestoreLanRelay';
import {
  isSupabaseLanRelayAvailable,
  openSupabaseLanChannel,
  type SupabaseLanChannelHandle,
  type SupabaseLanEvent,
} from '../lib/lan/supabaseLanRelay';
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
export type LanTransportMode =
  | 'local_ws'
  | 'firestore_relay'
  | 'supabase_relay'
  | 'local_storage'
  | 'webrtc'
  | 'bluetooth'
  | null;
export type LanRelayReachability = 'server' | 'cloud' | 'local_only' | null;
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
  relayReachability: LanRelayReachability;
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

async function fetchWithTimeout(
  url: string,
  init?: RequestInit,
  timeoutMs = 4500
): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
  }
}

export function useLanGame(
  onGameCompleted?: (summary: GameSummary) => void,
  options?: { enabled?: boolean }
) {
  const peerRef = useRef<LanWebRtcPeer | BluetoothChessPeer | null>(null);
  const broadcastChannelRef = useRef<BroadcastChannel | null>(null);
  const supabaseChannelRef = useRef<SupabaseLanChannelHandle | null>(null);
  const firestoreUnsubRef = useRef<Unsubscribe | null>(null);
  const expressReachableRef = useRef<boolean | null>(null);
  const canonicalRelayMatchRef = useRef<LanMatchRoom | null>(null);
  const btScanListenersRef = useRef<Array<{ remove: () => Promise<void> }>>([]);
  const wsRef = useRef<WebSocket | null>(null);
  const startedAtRef = useRef<number>(Date.now());
  const savedResultRef = useRef<boolean>(false);
  const lastHeartbeatRef = useRef<number>(Date.now());
  const lanPeerIdRef = useRef<string>(resolveTabLanPeerId());
  const pendingOptimisticMoveRef = useRef<{ ply: number; at: number } | null>(null);
  const joinTimeoutRef = useRef<number | null>(null);
  const relayTimeoutDispatchRef = useRef<((loser: PlayerColor) => void) | null>(null);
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
    relayReachability: null,
  }));

  const stateRef = useRef(state);
  stateRef.current = state;
  const handshakeSentForPeerRef = useRef<object | null>(null);

  const { clock, resetClock, recordMove, setPaused, syncFromHost } = useChessClock(
    state.timeControlId,
    {
      pauseOnHidden: false,
      onTimeout: (loser) => {
        if (stateRef.current.transportMode === 'local_ws') return;
        if (stateRef.current.role !== 'host' || stateRef.current.status !== 'playing') return;
        if (
          stateRef.current.transportMode === 'firestore_relay' ||
          stateRef.current.transportMode === 'supabase_relay' ||
          stateRef.current.transportMode === 'local_storage'
        ) {
          relayTimeoutDispatchRef.current?.(loser);
          return;
        }
        const res: Exclude<GameResult, '*'> = loser === 'w' ? '0-1' : '1-0';
        endMatch('host_broadcast', res, 'timeout');
      },
    }
  );
  const clockRef = useRef(clock);
  clockRef.current = clock;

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

  const clearJoinTimeout = useCallback(() => {
    if (joinTimeoutRef.current !== null) {
      window.clearTimeout(joinTimeoutRef.current);
      joinTimeoutRef.current = null;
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

  const closeSupabaseChannel = useCallback(() => {
    if (supabaseChannelRef.current) {
      const handle = supabaseChannelRef.current;
      supabaseChannelRef.current = null;
      void handle.close();
    }
  }, []);

  const closeFirestoreSubscription = useCallback(() => {
    if (firestoreUnsubRef.current) {
      try {
        firestoreUnsubRef.current();
      } catch {
        // ignore unsubscribe errors
      }
      firestoreUnsubRef.current = null;
    }
  }, []);

  const applyMatchSnapshot = useCallback(
    (
      match: LanMatchRoom,
      isInitialStart = false,
      transportOverride?: LanTransportMode
    ) => {
      const prev = stateRef.current;
      const peerId = lanPeerIdRef.current;
      const isWhite = match.whitePlayerId === peerId;
      const localColor: PlayerColor = isWhite ? 'w' : 'b';
      const pending = pendingOptimisticMoveRef.current;

      const shouldApply =
        isInitialStart ||
        shouldAcceptIncomingMatchState({
          currentMatchId: prev.lanMatchId,
          currentMovesCount: prev.moves.length,
          currentStatus: prev.status,
          currentChatCount: prev.chatMessages.length,
          currentHasDrawOffer: prev.incomingDrawOffer || prev.outgoingDrawOffer,
          currentHasRematch: prev.incomingRematch || prev.outgoingRematch,
          incomingMatch: match,
          localColor,
          pendingOptimisticPly: pending?.ply ?? null,
          pendingOptimisticAgeMs: pending ? Date.now() - pending.at : 0,
        });

      if (!shouldApply) return;

      if (pending && match.moves.length >= pending.ply) {
        pendingOptimisticMoveRef.current = null;
      }

      clearJoinTimeout();
      canonicalRelayMatchRef.current = match;

      const localName = isWhite ? match.whiteName : match.blackName;
      const remoteName = isWhite ? match.blackName : match.whiteName;
      const role: LanRole = isWhite ? 'host' : 'guest';
      const turn = new Chess(match.fen).turn() as PlayerColor;
      const isNewMatch = isInitialStart || prev.lanMatchId !== match.id;
      const moveCountChanged = match.moves.length !== prev.moves.length;
      const activeTransport =
        transportOverride ?? prev.transportMode ?? 'local_ws';

      if (isNewMatch) {
        startedAtRef.current = match.createdAt || Date.now();
        savedResultRef.current = false;
        resetClock(match.timeControlId);
        if (
          activeTransport === 'local_ws' &&
          wsRef.current?.readyState === WebSocket.OPEN
        ) {
          wsRef.current.send(
            JSON.stringify({ type: 'subscribe_lan_match', matchId: match.id })
          );
        }
      }

      if (match.status === 'ended') {
        syncFromHost(match.whiteMs, match.blackMs, turn, true);
        setPaused(true);
      } else if (match.moves.length >= 1 && (isNewMatch || moveCountChanged)) {
        const elapsedSinceMove = isNewMatch
          ? Math.max(0, Date.now() - (match.lastMoveAt || Date.now()))
          : 0;
        const adjWhite =
          turn === 'w' && match.whiteMs !== null
            ? Math.max(0, match.whiteMs - elapsedSinceMove)
            : match.whiteMs;
        const adjBlack =
          turn === 'b' && match.blackMs !== null
            ? Math.max(0, match.blackMs - elapsedSinceMove)
            : match.blackMs;
        syncFromHost(adjWhite, adjBlack, turn, false);
      }

      setState((p) => {
        const next: LanGameState = {
          ...p,
          transportMode: activeTransport,
          role,
          connectionState: match.status === 'ended' ? 'ended' : 'connected',
          errorCode: null,
          localName,
          remoteName,
          localColor,
          timeControlId: match.timeControlId,
          hostingCode: match.hostCode || p.hostingCode,
          fen: match.fen,
          moves: match.moves,
          lastMove: match.lastMove,
          status: match.status,
          result: match.result,
          reason: match.reason,
          incomingDrawOffer: Boolean(
            match.drawOfferFrom && match.drawOfferFrom !== localColor
          ),
          outgoingDrawOffer: match.drawOfferFrom === localColor,
          incomingRematch: Boolean(
            match.rematchFrom && match.rematchFrom !== localColor
          ),
          outgoingRematch: match.rematchFrom === localColor,
          pendingJoinRequest: null,
          joinRequestStatus: 'idle',
          lanMatchId: match.id,
          chatMessages: match.chatMessages,
          opponentDisconnected: false,
        };
        if (match.status === 'ended' && match.result !== '*' && match.reason) {
          persistCompletedSummary(next, match.result, match.reason);
        }
        return next;
      });

      if (activeTransport === 'local_storage' && match.hostCode) {
        updateLocalStorageLanRoomMatch(match.hostCode, match);
      }

      if (
        activeTransport === 'local_ws' &&
        match.nextMatchId &&
        match.nextMatchId !== match.id
      ) {
        const base = stateRef.current.targetOrigin;
        void fetch(`${base}/api/lan/matches/${encodeURIComponent(match.nextMatchId)}`)
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => {
            if (d?.match) {
              applyMatchSnapshot(d.match as LanMatchRoom, true, 'local_ws');
            }
          })
          .catch(() => undefined);
      }
    },
    [clearJoinTimeout, persistCompletedSummary, resetClock, setPaused, syncFromHost]
  );

  const applyMatchSnapshotRef = useRef(applyMatchSnapshot);
  applyMatchSnapshotRef.current = applyMatchSnapshot;

  // ---------------------------------------------------------------------------
  // Relay Channel Setup (BroadcastChannel + Supabase Realtime) for any 4-digit code
  // ---------------------------------------------------------------------------
  const attachRoomRelayChannels = useCallback(
    (params: {
      code: string;
      role: 'host' | 'guest';
      localName: string;
      timeControlId: TimeControlId;
    }) => {
      closeBroadcastChannel();
      closeSupabaseChannel();

      const { code, role, localName, timeControlId } = params;

      const handleRelayEvent = (ev: SupabaseLanEvent | Record<string, unknown>) => {
        if (!ev || typeof ev !== 'object') return;
        const cur = stateRef.current;
        const type = (ev as { type?: string }).type;

        if (type === 'join_hello' && role === 'host') {
          const hello = ev as { joinerPeerId?: string; joinerName?: string };
          if (!hello.joinerPeerId || hello.joinerPeerId === lanPeerIdRef.current) return;
          // If host is already playing this same guest, re-send canonical match_sync
          if (
            canonicalRelayMatchRef.current &&
            canonicalRelayMatchRef.current.blackPlayerId === hello.joinerPeerId
          ) {
            const syncMsg: SupabaseLanEvent = {
              type: 'match_sync',
              code,
              match: canonicalRelayMatchRef.current,
              senderId: lanPeerIdRef.current,
              isInitialStart: true,
              ts: Date.now(),
            };
            broadcastChannelRef.current?.postMessage(syncMsg);
            void supabaseChannelRef.current?.send(syncMsg);
            return;
          }
          if (cur.status !== 'pairing') return;

          const match = buildLanMatchRoom({
            hostCode: code,
            whitePlayerId: lanPeerIdRef.current,
            blackPlayerId: hello.joinerPeerId,
            whiteName: cur.localName || localName,
            blackName: hello.joinerName || 'Player 2',
            timeControlId: cur.timeControlId || timeControlId,
          });
          canonicalRelayMatchRef.current = match;
          updateLocalStorageLanRoomMatch(code, match);

          const chosenTransport: LanTransportMode =
            supabaseChannelRef.current && cur.transportMode === 'supabase_relay'
              ? 'supabase_relay'
              : supabaseChannelRef.current?.isReady()
              ? 'supabase_relay'
              : 'local_storage';

          const syncMsg: SupabaseLanEvent = {
            type: 'match_sync',
            code,
            match,
            senderId: lanPeerIdRef.current,
            isInitialStart: true,
            ts: Date.now(),
          };
          broadcastChannelRef.current?.postMessage(syncMsg);
          void supabaseChannelRef.current?.send(syncMsg);
          applyMatchSnapshotRef.current(match, true, chosenTransport);
          return;
        }

        if (type === 'match_sync') {
          const syncEv = ev as {
            match?: LanMatchRoom;
            senderId?: string;
            isInitialStart?: boolean;
          };
          if (!syncEv.match) return;
          if (syncEv.senderId === lanPeerIdRef.current) return;
          const nextTransport: LanTransportMode =
            cur.transportMode === 'supabase_relay' || supabaseChannelRef.current?.isReady()
              ? 'supabase_relay'
              : cur.transportMode === 'local_ws'
              ? 'local_ws'
              : 'local_storage';
          applyMatchSnapshotRef.current(
            syncEv.match,
            Boolean(syncEv.isInitialStart) || cur.status === 'pairing',
            nextTransport
          );
          return;
        }

        if (type === 'move_intent' && role === 'host') {
          const mv = ev as {
            senderId?: string;
            from?: Square;
            to?: Square;
            promotion?: 'q' | 'r' | 'b' | 'n';
          };
          const activeMatch = canonicalRelayMatchRef.current;
          if (!activeMatch || !mv.senderId || !mv.from || !mv.to) return;
          const outcome = applyLanMatchMovePure(activeMatch, {
            playerId: mv.senderId,
            from: mv.from,
            to: mv.to,
            promotion: mv.promotion,
          });
          if (outcome.ok) {
            canonicalRelayMatchRef.current = outcome.match;
            updateLocalStorageLanRoomMatch(code, outcome.match);
            const syncMsg: SupabaseLanEvent = {
              type: 'match_sync',
              code,
              match: outcome.match,
              senderId: lanPeerIdRef.current,
              ts: Date.now(),
            };
            broadcastChannelRef.current?.postMessage(syncMsg);
            void supabaseChannelRef.current?.send(syncMsg);
            applyMatchSnapshotRef.current(outcome.match, false, cur.transportMode);
          } else {
            // Re-broadcast canonical state if guest was out of sync
            const syncMsg: SupabaseLanEvent = {
              type: 'match_sync',
              code,
              match: activeMatch,
              senderId: lanPeerIdRef.current,
              ts: Date.now(),
            };
            broadcastChannelRef.current?.postMessage(syncMsg);
            void supabaseChannelRef.current?.send(syncMsg);
          }
          return;
        }

        if (type === 'action_intent' && role === 'host') {
          const actEv = ev as { senderId?: string; action?: LanRelayAction };
          const activeMatch = canonicalRelayMatchRef.current;
          if (!activeMatch || !actEv.senderId || !actEv.action) return;
          const outcome = applyLanMatchActionPure(activeMatch, {
            playerId: actEv.senderId,
            action: actEv.action,
          });
          if (outcome.ok) {
            const nextCanonical = outcome.rematchMatch ?? outcome.match;
            canonicalRelayMatchRef.current = nextCanonical;
            updateLocalStorageLanRoomMatch(code, nextCanonical);
            const syncMsg: SupabaseLanEvent = {
              type: 'match_sync',
              code,
              match: nextCanonical,
              senderId: lanPeerIdRef.current,
              isInitialStart: Boolean(outcome.rematchMatch),
              ts: Date.now(),
            };
            broadcastChannelRef.current?.postMessage(syncMsg);
            void supabaseChannelRef.current?.send(syncMsg);
            applyMatchSnapshotRef.current(
              nextCanonical,
              Boolean(outcome.rematchMatch),
              cur.transportMode
            );
          }
          return;
        }

        if (type === 'host_cancelled' && role === 'guest' && cur.status === 'pairing') {
          clearJoinTimeout();
          closeBroadcastChannel();
          closeSupabaseChannel();
          setState((p) => ({
            ...p,
            role: null,
            transportMode: null,
            status: 'setup',
            connectionState: 'idle',
            hostingCode: null,
            joinRequestStatus: 'error',
            errorCode: 'HOST_CANCELLED',
          }));
        }
      };

      if (typeof BroadcastChannel !== 'undefined') {
        const bc = new BroadcastChannel(`cb-lan-room-${code}`);
        bc.onmessage = (event) => {
          handleRelayEvent(event.data as Record<string, unknown>);
        };
        broadcastChannelRef.current = bc;
      }

      if (isSupabaseLanRelayAvailable()) {
        supabaseChannelRef.current = openSupabaseLanChannel({
          code,
          peerId: lanPeerIdRef.current,
          role,
          hostMeta:
            role === 'host'
              ? { hostName: localName, timeControlId }
              : undefined,
          onEvent: (ev) => {
            if (ev.type === 'host_announce' && role === 'guest') {
              // Host is present on Supabase Realtime; send join_hello if still pairing
              if (stateRef.current.status === 'pairing') {
                void supabaseChannelRef.current?.send({
                  type: 'join_hello',
                  code,
                  joinerPeerId: lanPeerIdRef.current,
                  joinerName: localName,
                  ts: Date.now(),
                });
              }
              return;
            }
            handleRelayEvent(ev);
          },
        });
      }
    },
    [clearJoinTimeout, closeBroadcastChannel, closeSupabaseChannel]
  );

  const attachFirestoreRoomListener = useCallback(
    (code: string) => {
      closeFirestoreSubscription();
      firestoreUnsubRef.current = subscribeFirestoreLanRoom(code, {
        onMatchState: (match, isInitialStart) => {
          const cur = stateRef.current;
          // If Express local_ws is already hosting/playing a non-Firestore match, do not clobber it
          if (
            cur.transportMode === 'local_ws' &&
            (cur.status === 'playing' || cur.status === 'ended') &&
            cur.lanMatchId &&
            !cur.lanMatchId.startsWith('lan-fs-')
          ) {
            return;
          }
          applyMatchSnapshotRef.current(
            match,
            cur.status === 'pairing' || isInitialStart,
            'firestore_relay'
          );
        },
        onRoomDeleted: () => {
          const cur = stateRef.current;
          if (
            cur.role === 'guest' &&
            cur.status === 'pairing' &&
            cur.transportMode === 'firestore_relay'
          ) {
            clearJoinTimeout();
            closeFirestoreSubscription();
            setState((p) => ({
              ...p,
              role: null,
              transportMode: null,
              status: 'setup',
              connectionState: 'idle',
              hostingCode: null,
              joinRequestStatus: 'error',
              errorCode: 'HOST_CANCELLED',
            }));
          }
        },
      });
    },
    [clearJoinTimeout, closeFirestoreSubscription]
  );

  // ---------------------------------------------------------------------------
  // Real-time Express WebSocket + Discovery Polling
  // ---------------------------------------------------------------------------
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
        const contentType = res.headers.get('content-type') || '';
        if (!res.ok || !contentType.includes('application/json') || disposed) {
          expressReachableRef.current = false;
          const localRooms = listLocalStorageLanHosts(lanPeerIdRef.current).map((r) => ({
            code: r.code,
            hostPlayerId: r.hostPeerId,
            hostName: r.hostName,
            timeControlId: r.timeControlId,
            status: 'hosting' as const,
            createdAt: r.createdAt,
            localUrls: [],
          }));
          if (!disposed) {
            setState((prev) => ({
              ...prev,
              discoveredHosts: localRooms,
              relayReachability:
                prev.relayReachability ??
                (isFirestoreLanRelayAvailable() || isSupabaseLanRelayAvailable()
                  ? 'cloud'
                  : 'local_only'),
            }));
          }
          return;
        }
        expressReachableRef.current = true;
        const data = (await res.json()) as {
          hosts?: DiscoverableLanHost[];
          localIps?: string[];
        };
        const serverHosts = filterDiscoverableLanHosts(
          data.hosts ?? [],
          lanPeerIdRef.current
        );
        const localRooms = listLocalStorageLanHosts(lanPeerIdRef.current).map((r) => ({
          code: r.code,
          hostPlayerId: r.hostPeerId,
          hostName: r.hostName,
          timeControlId: r.timeControlId,
          status: 'hosting' as const,
          createdAt: r.createdAt,
          localUrls: [],
        }));
        const merged = [...serverHosts];
        for (const lr of localRooms) {
          if (!merged.some((h) => h.code === lr.code)) {
            merged.push(lr);
          }
        }
        setState((prev) => ({
          ...prev,
          discoveredHosts: merged,
          localIps: data.localIps ?? prev.localIps,
          relayReachability: prev.relayReachability ?? 'server',
        }));
      } catch {
        expressReachableRef.current = false;
        const localRooms = listLocalStorageLanHosts(lanPeerIdRef.current).map((r) => ({
          code: r.code,
          hostPlayerId: r.hostPeerId,
          hostName: r.hostName,
          timeControlId: r.timeControlId,
          status: 'hosting' as const,
          createdAt: r.createdAt,
          localUrls: [],
        }));
        if (!disposed) {
          setState((prev) => ({
            ...prev,
            discoveredHosts: localRooms.length > 0 ? localRooms : prev.discoveredHosts,
            relayReachability:
              prev.relayReachability ??
              (isFirestoreLanRelayAvailable() || isSupabaseLanRelayAvailable()
                ? 'cloud'
                : 'local_only'),
          }));
        }
      }
    };

    const connectWs = () => {
      if (disposed) return;
      let wsUrl = '';
      try {
        if (origin) {
          const parsed = new URL(origin);
          const wsProto = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
          wsUrl = `${wsProto}//${parsed.host}/ws/lan?lanPeerId=${encodeURIComponent(lanPeerIdRef.current)}`;
        } else {
          const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
          wsUrl = `${wsProto}//${window.location.host}/ws/lan?lanPeerId=${encodeURIComponent(lanPeerIdRef.current)}`;
        }
      } catch {
        return;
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
            JSON.stringify({
              type: 'subscribe_lan_host',
              code: stateRef.current.hostingCode,
            })
          );
        }
        if (stateRef.current.lanMatchId) {
          socket.send(
            JSON.stringify({
              type: 'subscribe_lan_match',
              matchId: stateRef.current.lanMatchId,
            })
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
            applyMatchSnapshotRef.current(msg.match, true, 'local_ws');
          } else if (msg.type === 'lan_match_state') {
            applyMatchSnapshotRef.current(msg.match, false, 'local_ws');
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

  // ---------------------------------------------------------------------------
  // Resilient Polling Fallback for local_ws (if WS drops or is blocked on hotspot)
  // ---------------------------------------------------------------------------
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (state.transportMode !== 'local_ws') return;

    if (state.status === 'pairing' && state.hostingCode) {
      const code = state.hostingCode;
      const origin = state.targetOrigin;
      const timer = window.setInterval(async () => {
        try {
          const res = await fetch(`${origin}/api/lan/hosts/${encodeURIComponent(code)}`);
          if (!res.ok) return;
          const data = (await res.json()) as {
            status?: string;
            pendingJoiner?: LanPendingJoiner | null;
            match?: LanMatchRoom | null;
          };
          if (data.match) {
            applyMatchSnapshotRef.current(data.match, true, 'local_ws');
          } else if (
            stateRef.current.role === 'host' &&
            data.pendingJoiner &&
            !stateRef.current.pendingJoinRequest
          ) {
            setState((p) => ({
              ...p,
              pendingJoinRequest: data.pendingJoiner ?? null,
              connectionState: 'connecting',
            }));
          }
        } catch {
          // ignore transient poll error
        }
      }, 950);
      return () => window.clearInterval(timer);
    }

    if (state.status === 'playing' && state.lanMatchId) {
      const matchId = state.lanMatchId;
      const origin = state.targetOrigin;
      const timer = window.setInterval(async () => {
        // Poll faster if WebSocket isn't open; lighter backup poll if WS is open
        const wsOpen = wsRef.current?.readyState === WebSocket.OPEN;
        if (wsOpen && Math.random() < 0.5) return;
        try {
          const res = await fetch(`${origin}/api/lan/matches/${encodeURIComponent(matchId)}`);
          if (!res.ok) return;
          const data = (await res.json()) as { match?: LanMatchRoom };
          if (data.match) {
            applyMatchSnapshotRef.current(data.match, false, 'local_ws');
          }
        } catch {
          // ignore transient poll error
        }
      }, 1000);
      return () => window.clearInterval(timer);
    }
  }, [state.transportMode, state.status, state.hostingCode, state.lanMatchId, state.targetOrigin]);

  // ---------------------------------------------------------------------------
  // localStorage Cross-Tab Polling + Storage Event Listener (100% Offline Fallback)
  // ---------------------------------------------------------------------------
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!state.hostingCode) return;
    if (
      state.transportMode !== 'local_storage' &&
      state.transportMode !== 'supabase_relay' &&
      !(state.transportMode === 'local_ws' && state.status === 'pairing')
    ) {
      return;
    }

    const code = state.hostingCode;

    const inspectLocalRoom = () => {
      const room = getLocalStorageLanRoom(code);
      if (!room || !room.match) return;
      const cur = stateRef.current;
      // Only hijack local_ws pairing if the match in localStorage wasn't created by server
      if (cur.transportMode === 'local_ws' && cur.status === 'pairing') {
        if (room.match.whitePlayerId === lanPeerIdRef.current || room.match.blackPlayerId === lanPeerIdRef.current) {
          applyMatchSnapshotRef.current(room.match, true, 'local_storage');
        }
        return;
      }
      if (cur.transportMode === 'local_storage' || cur.transportMode === 'supabase_relay') {
        applyMatchSnapshotRef.current(
          room.match,
          cur.status === 'pairing',
          cur.transportMode
        );
      }
    };

    const onStorage = (e: StorageEvent) => {
      if (e.key === 'cb_lan_rooms_v1') {
        inspectLocalRoom();
      }
    };

    window.addEventListener('storage', onStorage);
    const pollTimer = window.setInterval(inspectLocalRoom, 400);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.clearInterval(pollTimer);
    };
  }, [state.hostingCode, state.transportMode, state.status]);

  const refreshDiscoveredHosts = useCallback(async (overrideOrigin?: string) => {
    const base = overrideOrigin ?? stateRef.current.targetOrigin;
    const localRooms = listLocalStorageLanHosts(lanPeerIdRef.current).map((r) => ({
      code: r.code,
      hostPlayerId: r.hostPeerId,
      hostName: r.hostName,
      timeControlId: r.timeControlId,
      status: 'hosting' as const,
      createdAt: r.createdAt,
      localUrls: [],
    }));
    try {
      const res = await fetchWithTimeout(`${base}/api/lan/hosts`, undefined, 3500);
      const contentType = res.headers.get('content-type') || '';
      if (!res.ok || !contentType.includes('application/json')) {
        expressReachableRef.current = false;
        setState((prev) => ({
          ...prev,
          discoveredHosts: localRooms,
          relayReachability:
            isFirestoreLanRelayAvailable() || isSupabaseLanRelayAvailable()
              ? 'cloud'
              : 'local_only',
        }));
        return localRooms;
      }
      expressReachableRef.current = true;
      const data = (await res.json()) as {
        hosts?: DiscoverableLanHost[];
        localIps?: string[];
      };
      const filtered = filterDiscoverableLanHosts(data.hosts ?? [], lanPeerIdRef.current);
      for (const lr of localRooms) {
        if (!filtered.some((h) => h.code === lr.code)) filtered.push(lr);
      }
      setState((prev) => ({
        ...prev,
        discoveredHosts: filtered,
        localIps: data.localIps ?? prev.localIps,
        relayReachability: 'server',
      }));
      return filtered;
    } catch {
      expressReachableRef.current = false;
      setState((prev) => ({
        ...prev,
        discoveredHosts: localRooms,
        relayReachability:
          isFirestoreLanRelayAvailable() || isSupabaseLanRelayAvailable()
            ? 'cloud'
            : 'local_only',
      }));
      return localRooms;
    }
  }, []);

  // ---------------------------------------------------------------------------
  // Host Creation (Server + Firestore + Supabase + localStorage Fallback)
  // ---------------------------------------------------------------------------
  const startOfflineRelayHost = useCallback(
    async (cleanName: string, timeControlId: TimeControlId, presetCode?: string) => {
      canonicalRelayMatchRef.current = null;

      if (isFirestoreLanRelayAvailable()) {
        const fsCreated = await createFirestoreLanHostRoom({
          hostPeerId: lanPeerIdRef.current,
          hostName: cleanName,
          timeControlId,
          exactCode: presetCode,
        });
        if (fsCreated.ok) {
          saveLocalStorageLanHost({
            code: fsCreated.code,
            hostPeerId: lanPeerIdRef.current,
            hostName: cleanName,
            timeControlId,
            status: 'hosting',
            match: null,
          });
          attachRoomRelayChannels({
            code: fsCreated.code,
            role: 'host',
            localName: cleanName,
            timeControlId,
          });
          attachFirestoreRoomListener(fsCreated.code);
          setState((prev) => ({
            ...prev,
            transportMode: 'firestore_relay',
            relayReachability: 'cloud',
            role: 'host',
            localName: cleanName,
            localColor: 'w',
            timeControlId,
            status: 'pairing',
            connectionState: 'waiting_for_player',
            errorCode: null,
            hostingCode: fsCreated.code,
            hostingUrls: [],
            pendingJoinRequest: null,
          }));
          return;
        }
      }

      const code = presetCode || generateFourDigitRoomCode();
      saveLocalStorageLanHost({
        code,
        hostPeerId: lanPeerIdRef.current,
        hostName: cleanName,
        timeControlId,
        status: 'hosting',
        match: null,
      });
      attachRoomRelayChannels({
        code,
        role: 'host',
        localName: cleanName,
        timeControlId,
      });
      const hasSupa = isSupabaseLanRelayAvailable();
      const relayMode: LanTransportMode = hasSupa ? 'supabase_relay' : 'local_storage';
      setState((prev) => ({
        ...prev,
        transportMode: relayMode,
        relayReachability: hasSupa ? 'cloud' : 'local_only',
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
    },
    [attachFirestoreRoomListener, attachRoomRelayChannels]
  );

  const createLocalHostGame = useCallback(
    async (params: { playerName: string; timeControlId: TimeControlId }) => {
      const cleanName = params.playerName.trim().slice(0, 20) || 'Player 1';
      clearJoinTimeout();
      closeBroadcastChannel();
      closeSupabaseChannel();
      closeFirestoreSubscription();
      canonicalRelayMatchRef.current = null;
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
        const res = await fetchWithTimeout(
          '/api/lan/hosts',
          {
            method: 'POST',
            headers: buildLanHeaders(cleanName, true),
            body: JSON.stringify({
              playerName: cleanName,
              timeControlId: params.timeControlId,
            }),
          },
          4500
        );
        const contentType = res.headers.get('content-type') || '';
        const data = contentType.includes('application/json')
          ? await res.json().catch(() => ({}))
          : {};
        if (!res.ok || !data.host) {
          if (res.status === 404 || !contentType.includes('application/json')) {
            expressReachableRef.current = false;
            await startOfflineRelayHost(cleanName, params.timeControlId);
            return;
          }
          expressReachableRef.current = true;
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

        expressReachableRef.current = true;
        const hostInfo = data.host as DiscoverableLanHost;
        // Mirror room across localStorage + BroadcastChannel + Supabase + Firestore (if signed in)
        // so another device on static preview / different instance can still join using this exact 4-digit code!
        saveLocalStorageLanHost({
          code: hostInfo.code,
          hostPeerId: lanPeerIdRef.current,
          hostName: cleanName,
          timeControlId: params.timeControlId,
          status: 'hosting',
          match: null,
        });
        attachRoomRelayChannels({
          code: hostInfo.code,
          role: 'host',
          localName: cleanName,
          timeControlId: params.timeControlId,
        });

        if (isFirestoreLanRelayAvailable()) {
          void createFirestoreLanHostRoom({
            hostPeerId: lanPeerIdRef.current,
            hostName: cleanName,
            timeControlId: params.timeControlId,
            exactCode: hostInfo.code,
          })
            .then((fsRes) => {
              if (
                fsRes.ok &&
                stateRef.current.hostingCode === hostInfo.code &&
                stateRef.current.status === 'pairing'
              ) {
                attachFirestoreRoomListener(hostInfo.code);
              }
            })
            .catch(() => undefined);
        }

        setState((prev) => ({
          ...prev,
          relayReachability: 'server',
          hostingCode: hostInfo.code,
          hostingUrls: hostInfo.localUrls ?? [],
          localIps: data.localIps ?? prev.localIps,
          discoveredHosts: filterDiscoverableLanHosts(
            data.hosts ?? [],
            lanPeerIdRef.current
          ),
        }));
        if (wsRef.current?.readyState === WebSocket.OPEN) {
          wsRef.current.send(
            JSON.stringify({ type: 'subscribe_lan_host', code: hostInfo.code })
          );
        }
      } catch {
        expressReachableRef.current = false;
        await startOfflineRelayHost(cleanName, params.timeControlId);
      }
    },
    [
      attachFirestoreRoomListener,
      attachRoomRelayChannels,
      buildLanHeaders,
      clearJoinTimeout,
      closeBroadcastChannel,
      closeFirestoreSubscription,
      closeSupabaseChannel,
      startOfflineRelayHost,
    ]
  );

  // ---------------------------------------------------------------------------
  // Guest Join (Server -> localStorage -> Firestore -> Supabase / BroadcastChannel)
  // ---------------------------------------------------------------------------
  const joinOfflineRelayFallback = useCallback(
    async (hostCode: string, cleanName: string, expressAvailable: boolean) => {
      // Step 1: Check synchronous localStorage room store immediately
      const localAttempt = joinLocalStorageLanRoom({
        rawCode: hostCode,
        joinerPeerId: lanPeerIdRef.current,
        joinerName: cleanName,
      });

      if (localAttempt.ok) {
        attachRoomRelayChannels({
          code: hostCode,
          role: 'guest',
          localName: cleanName,
          timeControlId: localAttempt.room.timeControlId,
        });
        broadcastChannelRef.current?.postMessage({
          type: 'match_sync',
          code: hostCode,
          match: localAttempt.match,
          senderId: lanPeerIdRef.current,
          isInitialStart: true,
          ts: Date.now(),
        });
        applyMatchSnapshotRef.current(localAttempt.match, true, 'local_storage');
        return;
      }

      if (!localAttempt.ok && localAttempt.code === 'SAME_SESSION') {
        setState((prev) => ({
          ...prev,
          role: null,
          transportMode: null,
          status: 'setup',
          connectionState: 'idle',
          joinRequestStatus: 'error',
          errorCode: 'Cannot join your own hosted match from the same session',
        }));
        return;
      }

      if (!localAttempt.ok && localAttempt.code === 'ALREADY_STARTED') {
        setState((prev) => ({
          ...prev,
          role: null,
          transportMode: null,
          status: 'setup',
          connectionState: 'idle',
          joinRequestStatus: 'error',
          errorCode: 'This hosted match is already in progress',
        }));
        return;
      }

      // Step 2: Try Firestore 4-digit room relay if signed in & online
      if (isFirestoreLanRelayAvailable()) {
        try {
          const fsJoin = await joinFirestoreLanRoom({
            rawCode: hostCode,
            joinerPeerId: lanPeerIdRef.current,
            joinerName: cleanName,
          });
          if (fsJoin.ok) {
            attachFirestoreRoomListener(fsJoin.code);
            applyMatchSnapshotRef.current(fsJoin.match, true, 'firestore_relay');
            setState((prev) => ({
              ...prev,
              relayReachability: expressAvailable ? 'server' : 'cloud',
            }));
            return;
          }
          if (fsJoin.code === 'SAME_SESSION') {
            setState((prev) => ({
              ...prev,
              role: null,
              transportMode: null,
              status: 'setup',
              connectionState: 'idle',
              joinRequestStatus: 'error',
              errorCode: 'Cannot join your own hosted match from the same session',
            }));
            return;
          }
          if (fsJoin.code === 'ALREADY_STARTED') {
            setState((prev) => ({
              ...prev,
              role: null,
              transportMode: null,
              status: 'setup',
              connectionState: 'idle',
              joinRequestStatus: 'error',
              errorCode: 'This hosted match is already in progress',
            }));
            return;
          }
        } catch {
          // Fall through to BroadcastChannel / Supabase Realtime
        }
      }

      // Step 3: Check BroadcastChannel + Supabase Realtime channel
      const hasSupa = isSupabaseLanRelayAvailable();
      const hasBc = typeof BroadcastChannel !== 'undefined';

      const computeMissErrorCode = (): string => {
        if (!expressAvailable && typeof navigator !== 'undefined' && navigator.onLine === false) {
          return 'OFFLINE_NO_NETWORK';
        }
        if (!expressAvailable && !isFirestoreLanRelayAvailable() && !hasSupa) {
          return 'HOST_NOT_FOUND_SIGN_IN_HINT';
        }
        return 'HOST_NOT_FOUND';
      };

      const computedReachability: LanRelayReachability = expressAvailable
        ? 'server'
        : isFirestoreLanRelayAvailable() || hasSupa
        ? 'cloud'
        : 'local_only';

      if (!hasSupa && !hasBc) {
        setState((prev) => ({
          ...prev,
          role: null,
          transportMode: null,
          status: 'setup',
          connectionState: 'idle',
          joinRequestStatus: 'error',
          relayReachability: computedReachability,
          errorCode: computeMissErrorCode(),
        }));
        return;
      }

      attachRoomRelayChannels({
        code: hostCode,
        role: 'guest',
        localName: cleanName,
        timeControlId: '10m',
      });

      setState((prev) => ({
        ...prev,
        transportMode: hasSupa ? 'supabase_relay' : 'local_storage',
        relayReachability: computedReachability,
        role: 'guest',
        localName: cleanName,
        localColor: 'b',
        hostingCode: hostCode,
        status: 'pairing',
        connectionState: 'connecting',
        joinRequestStatus: 'sending',
        errorCode: null,
      }));

      const helloMsg: SupabaseLanEvent = {
        type: 'join_hello',
        code: hostCode,
        joinerPeerId: lanPeerIdRef.current,
        joinerName: cleanName,
        ts: Date.now(),
      };
      broadcastChannelRef.current?.postMessage(helloMsg);
      void supabaseChannelRef.current?.send(helloMsg);

      clearJoinTimeout();
      joinTimeoutRef.current = window.setTimeout(() => {
        if (stateRef.current.status === 'pairing' && stateRef.current.role === 'guest') {
          closeBroadcastChannel();
          closeSupabaseChannel();
          setState((p) => ({
            ...p,
            role: null,
            transportMode: null,
            status: 'setup',
            connectionState: 'idle',
            hostingCode: null,
            joinRequestStatus: 'error',
            relayReachability: computedReachability,
            errorCode: computeMissErrorCode(),
          }));
        }
      }, hasSupa ? 3500 : 850);
    },
    [
      attachFirestoreRoomListener,
      attachRoomRelayChannels,
      clearJoinTimeout,
      closeBroadcastChannel,
      closeSupabaseChannel,
    ]
  );

  const sendJoinHostRequest = useCallback(
    async (rawTargetOrCode: string, playerName: string) => {
      const cleanName = playerName.trim().slice(0, 20) || 'Player 2';
      const trimmed = rawTargetOrCode.trim();
      const parsed = parseJoinHostTarget(trimmed);

      if (parsed.kind === 'empty' || parsed.kind === 'invalid') {
        setState((prev) => ({
          ...prev,
          errorCode: 'INVALID_ROOM_CODE',
          joinRequestStatus: 'error',
        }));
        return;
      }

      if (parsed.kind === 'code' && !isValidFourDigitRoomCode(parsed.code)) {
        setState((prev) => ({
          ...prev,
          errorCode: 'INVALID_ROOM_CODE',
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
        hostingCode: hostCode || null,
        joinRequestStatus: 'sending',
        connectionState: 'connecting',
        targetOrigin,
      }));

      try {
        if (!hostCode && parsed.kind === 'ip') {
          const hostsRes = await fetchWithTimeout(`${targetOrigin}/api/lan/hosts`, undefined, 4000);
          if (!hostsRes.ok) {
            setState((prev) => ({
              ...prev,
              joinRequestStatus: 'error',
              connectionState: 'idle',
              errorCode: 'HOST_UNREACHABLE',
            }));
            return;
          }
          const hostsData = (await hostsRes.json()) as {
            hosts?: DiscoverableLanHost[];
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
              connectionState: 'idle',
              errorCode: 'NO_ACTIVE_HOST',
            }));
            return;
          }
          if (available.length > 1) {
            setState((prev) => ({
              ...prev,
              discoveredHosts: available,
              joinRequestStatus: 'idle',
              connectionState: 'idle',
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
            connectionState: 'idle',
            errorCode: 'HOST_NOT_FOUND',
          }));
          return;
        }

        if (wsRef.current?.readyState === WebSocket.OPEN && !targetOrigin) {
          wsRef.current.send(
            JSON.stringify({ type: 'subscribe_lan_host', code: hostCode })
          );
        }

        const res = await fetchWithTimeout(
          `${targetOrigin}/api/lan/hosts/${encodeURIComponent(hostCode)}/join-request`,
          {
            method: 'POST',
            headers: buildLanHeaders(cleanName, true),
            body: JSON.stringify({ playerName: cleanName, instant: true }),
          },
          4500
        );
        const contentType = res.headers.get('content-type') || '';
        const isJson = contentType.includes('application/json');
        const data = isJson ? await res.json().catch(() => ({})) : {};

        if (!res.ok) {
          if (res.status === 404 && !targetOrigin && parsed.kind === 'code') {
            expressReachableRef.current = isJson;
            await joinOfflineRelayFallback(hostCode, cleanName, isJson);
            return;
          }
          if (!isJson && !targetOrigin && parsed.kind === 'code') {
            expressReachableRef.current = false;
            await joinOfflineRelayFallback(hostCode, cleanName, false);
            return;
          }
          expressReachableRef.current = isJson;
          setState((prev) => ({
            ...prev,
            role: null,
            transportMode: null,
            status: 'setup',
            connectionState: 'idle',
            joinRequestStatus: 'error',
            errorCode: data.error || 'JOIN_REQUEST_FAILED',
          }));
          return;
        }

        expressReachableRef.current = true;
        if (data.instant && data.match) {
          applyMatchSnapshotRef.current(data.match as LanMatchRoom, true, 'local_ws');
          return;
        }

        const hostObj = data.host as DiscoverableLanHost | undefined;
        setState((prev) => ({
          ...prev,
          transportMode: 'local_ws',
          relayReachability: 'server',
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
          wsRef.current.send(
            JSON.stringify({ type: 'subscribe_lan_host', code: hostCode })
          );
        }
      } catch {
        if (!targetOrigin && hostCode && parsed.kind === 'code') {
          expressReachableRef.current = false;
          await joinOfflineRelayFallback(hostCode, cleanName, false);
          return;
        }
        setState((prev) => ({
          ...prev,
          role: null,
          transportMode: null,
          status: 'setup',
          connectionState: 'idle',
          joinRequestStatus: 'error',
          errorCode: 'CONNECTION_FAILED',
        }));
      }
    },
    [buildLanHeaders, joinOfflineRelayFallback]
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
          applyMatchSnapshotRef.current(data.match as LanMatchRoom, true, 'local_ws');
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
    [buildLanHeaders]
  );

  // ---------------------------------------------------------------------------
  // Native Bluetooth / WebRTC Peer Message Handler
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
          lastHeartbeatRef.current = Date.now();
          if (cur.role === 'host') {
            if (cur.status === 'playing' && cur.moves.length > 0) {
              const latestClock = clockRef.current;
              peerRef.current?.send({
                type: 'reconnect_state',
                fen: cur.fen,
                moves: cur.moves,
                whiteMs: latestClock.whiteMs,
                blackMs: latestClock.blackMs,
              });
              setState((p) => ({ ...p, remoteName: msg.playerName, opponentDisconnected: false }));
              return;
            }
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
            const nextChat = [
              createSystemChatMessage('player_joined', {
                whiteName: cur.localColor === 'w' ? cur.localName : msg.playerName,
                blackName: cur.localColor === 'b' ? cur.localName : msg.playerName,
              }),
            ];
            stateRef.current = {
              ...cur,
              remoteName: msg.playerName,
              status: 'playing',
              fen: startFen,
              moves: [],
              lastMove: null,
              result: '*',
              reason: null,
              opponentDisconnected: false,
              chatMessages: nextChat,
            };
            setState((p) => ({
              ...p,
              remoteName: msg.playerName,
              status: 'playing',
              fen: startFen,
              moves: [],
              lastMove: null,
              result: '*',
              reason: null,
              opponentDisconnected: false,
              chatMessages: nextChat,
            }));
          } else {
            setState((p) => ({ ...p, remoteName: msg.playerName }));
          }
          return;
        }

        case 'game_start': {
          lastHeartbeatRef.current = Date.now();
          if (cur.status === 'playing' && cur.moves.length > 0) {
            return;
          }
          const guestColor: PlayerColor = msg.hostColor === 'w' ? 'b' : 'w';
          startedAtRef.current = Date.now();
          savedResultRef.current = false;
          resetClock(msg.timeControlId);
          const nextChat = [
            createSystemChatMessage('player_joined', {
              whiteName: msg.hostColor === 'w' ? msg.hostName : msg.guestName,
              blackName: msg.hostColor === 'b' ? msg.hostName : msg.guestName,
            }),
          ];
          stateRef.current = {
            ...cur,
            remoteName: msg.hostName,
            localColor: guestColor,
            timeControlId: msg.timeControlId,
            fen: msg.initialFen,
            moves: [],
            lastMove: null,
            status: 'playing',
            result: '*',
            reason: null,
            opponentDisconnected: false,
            chatMessages: nextChat,
          };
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
            opponentDisconnected: false,
            chatMessages: nextChat,
          }));
          return;
        }

        case 'move': {
          const applied = applyIncomingP2pMove(cur, msg);
          if (!applied.ok) {
            if (applied.reason === 'illegal_move') {
              peerRef.current?.send({
                type: 'error',
                code: 'ILLEGAL_MOVE',
                message: 'Move rejected by chess.js',
              });
            }
            return;
          }

          if (cur.role === 'host') {
            recordMove(applied.expectedTurn, applied.record.ply);
          } else {
            syncFromHost(msg.whiteMs, msg.blackMs, applied.status.turn, false);
          }

          const nextMoves = [...cur.moves, applied.record];
          const nextLastMove = { from: msg.from as Square, to: msg.to as Square };
          stateRef.current = {
            ...cur,
            fen: applied.nextFen,
            moves: nextMoves,
            lastMove: nextLastMove,
            incomingDrawOffer: false,
            outgoingDrawOffer: false,
          };

          setState((p) => ({
            ...p,
            fen: applied.nextFen,
            moves: [...p.moves, applied.record],
            lastMove: nextLastMove,
            incomingDrawOffer: false,
            outgoingDrawOffer: false,
            chatMessages:
              !applied.status.isGameOver && applied.status.inCheck
                ? appendChatMessageIdempotent(
                    p.chatMessages,
                    createSystemChatMessage('check', { checkTurn: applied.status.turn })
                  )
                : p.chatMessages,
          }));

          if (applied.status.isGameOver && applied.status.result !== '*' && applied.status.reason) {
            endMatch(
              cur.role === 'host' ? 'host_broadcast' : 'remote',
              applied.status.result,
              applied.status.reason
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
      handshakeSentForPeerRef.current = null;
      peer.onMessage = handleIncomingMessage;
      peer.onConnectionChange = (connState) => {
        if (connState === 'connected') {
          lastHeartbeatRef.current = Date.now();
        }
        setState((p) => ({
          ...p,
          connectionState: connState,
          opponentDisconnected: connState === 'reconnecting' || connState === 'disconnected',
        }));
        if (
          connState === 'connected' &&
          role === 'guest' &&
          handshakeSentForPeerRef.current !== peer
        ) {
          handshakeSentForPeerRef.current = peer;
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

  useEffect(() => {
    if (
      state.status !== 'playing' ||
      (state.transportMode !== 'webrtc' && state.transportMode !== 'bluetooth')
    ) {
      return;
    }
    lastHeartbeatRef.current = Date.now();
    const id = window.setInterval(() => {
      peerRef.current?.send({
        type: 'heartbeat',
        pingId: Math.random().toString(36).slice(2, 8),
      });
      if (stateRef.current.role === 'host') {
        const latestClock = clockRef.current;
        peerRef.current?.send({
          type: 'clock_sync',
          whiteMs: latestClock.whiteMs,
          blackMs: latestClock.blackMs,
          activeColor: latestClock.activeColor,
          paused: latestClock.paused,
        });
      }
      if (Date.now() - lastHeartbeatRef.current > 12000) {
        setState((p) => (p.opponentDisconnected ? p : { ...p, opponentDisconnected: true }));
      }
    }, 3000);
    return () => window.clearInterval(id);
  }, [state.status, state.transportMode]);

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

  // ---------------------------------------------------------------------------
  // Server + Relay Action Dispatchers
  // ---------------------------------------------------------------------------
  const postLocalWsAction = useCallback(
    async (action: LanRelayAction) => {
      const matchId = stateRef.current.lanMatchId;
      if (!matchId) return false;
      try {
        const res = await fetchWithTimeout(
          `${stateRef.current.targetOrigin}/api/lan/matches/${encodeURIComponent(matchId)}/action`,
          {
            method: 'POST',
            headers: buildLanHeaders(stateRef.current.localName, true),
            body: JSON.stringify(action),
          },
          4500
        );
        const data = await res.json().catch(() => ({}));
        if (!res.ok) return false;
        if (data.rematchMatch) {
          applyMatchSnapshotRef.current(data.rematchMatch as LanMatchRoom, true, 'local_ws');
        } else if (data.match) {
          applyMatchSnapshotRef.current(data.match as LanMatchRoom, false, 'local_ws');
        }
        return true;
      } catch {
        return false;
      }
    },
    [buildLanHeaders]
  );

  const postRelayAction = useCallback(
    (action: LanRelayAction) => {
      const cur = stateRef.current;
      const code = cur.hostingCode;
      if (!code) return false;

      if (cur.transportMode === 'firestore_relay') {
        const baseMatch = canonicalRelayMatchRef.current;
        if (baseMatch) {
          const preview = applyLanMatchActionPure(baseMatch, {
            playerId: lanPeerIdRef.current,
            action,
          });
          if (!preview.ok) return false;
          const activePreview = preview.rematchMatch ?? preview.match;
          applyMatchSnapshotRef.current(
            activePreview,
            Boolean(preview.rematchMatch),
            'firestore_relay'
          );
        }
        void submitFirestoreLanAction({
          rawCode: code,
          playerId: lanPeerIdRef.current,
          action,
        })
          .then((res) => {
            if (res.ok) {
              const activeMatch = res.rematchMatch ?? res.match;
              applyMatchSnapshotRef.current(
                activeMatch,
                Boolean(res.rematchMatch),
                'firestore_relay'
              );
            }
          })
          .catch(() => undefined);
        return true;
      }

      if (cur.transportMode === 'local_storage') {
        const res = applyLocalStorageLanAction({
          rawCode: code,
          playerId: lanPeerIdRef.current,
          action,
        });
        if (!res.ok) return false;
        const activeMatch = res.rematchMatch ?? res.match;
        broadcastChannelRef.current?.postMessage({
          type: 'match_sync',
          code,
          match: activeMatch,
          senderId: lanPeerIdRef.current,
          isInitialStart: Boolean(res.rematchMatch),
          ts: Date.now(),
        });
        applyMatchSnapshotRef.current(activeMatch, Boolean(res.rematchMatch), 'local_storage');
        return true;
      }

      if (cur.transportMode === 'supabase_relay') {
        const baseMatch = canonicalRelayMatchRef.current;
        if (cur.role === 'host' && baseMatch) {
          const outcome = applyLanMatchActionPure(baseMatch, {
            playerId: lanPeerIdRef.current,
            action,
          });
          if (!outcome.ok) return false;
          const activeMatch = outcome.rematchMatch ?? outcome.match;
          canonicalRelayMatchRef.current = activeMatch;
          const syncMsg: SupabaseLanEvent = {
            type: 'match_sync',
            code,
            match: activeMatch,
            senderId: lanPeerIdRef.current,
            isInitialStart: Boolean(outcome.rematchMatch),
            ts: Date.now(),
          };
          broadcastChannelRef.current?.postMessage(syncMsg);
          void supabaseChannelRef.current?.send(syncMsg);
          applyMatchSnapshotRef.current(activeMatch, Boolean(outcome.rematchMatch), 'supabase_relay');
          return true;
        }
        const intentMsg: SupabaseLanEvent = {
          type: 'action_intent',
          code,
          senderId: lanPeerIdRef.current,
          action,
          ts: Date.now(),
        };
        broadcastChannelRef.current?.postMessage(intentMsg);
        void supabaseChannelRef.current?.send(intentMsg);
        return true;
      }

      return false;
    },
    []
  );

  relayTimeoutDispatchRef.current = (loser: PlayerColor) => {
    void postRelayAction({ type: 'timeout', loser });
  };

  const makeLanMove = (from: Square, to: Square, promotion?: 'q' | 'r' | 'b' | 'n'): boolean => {
    const cur = stateRef.current;
    if (cur.status !== 'playing') return false;
    const chess = new Chess(cur.fen);
    if (chess.turn() !== cur.localColor) return false;

    const outcome = tryMakeMove(cur.fen, from, to, promotion, cur.moves.length + 1);
    if (!outcome.valid || !outcome.record) return false;

    if (cur.transportMode === 'local_ws' && cur.lanMatchId) {
      pendingOptimisticMoveRef.current = { ply: outcome.record.ply, at: Date.now() };
      recordMove(cur.localColor, outcome.record.ply);
      setState((p) => ({
        ...p,
        fen: outcome.nextFen,
        moves: [...p.moves, outcome.record!],
        lastMove: { from, to },
        incomingDrawOffer: false,
        outgoingDrawOffer: false,
      }));

      const submitMove = async (attempt = 0): Promise<void> => {
        try {
          const r = await fetchWithTimeout(
            `${cur.targetOrigin}/api/lan/matches/${encodeURIComponent(cur.lanMatchId!)}/move`,
            {
              method: 'POST',
              headers: buildLanHeaders(cur.localName, true),
              body: JSON.stringify({ from, to, promotion }),
            },
            4500
          );
          if (r.ok) {
            const d = await r.json().catch(() => null);
            if (d?.match) applyMatchSnapshotRef.current(d.match as LanMatchRoom, false, 'local_ws');
            return;
          }
          if (r.status === 409 || r.status === 400) {
            // Re-sync with canonical server state
            const snapRes = await fetch(
              `${cur.targetOrigin}/api/lan/matches/${encodeURIComponent(cur.lanMatchId!)}`
            ).catch(() => null);
            const snapData = snapRes?.ok ? await snapRes.json().catch(() => null) : null;
            if (snapData?.match) {
              pendingOptimisticMoveRef.current = null;
              applyMatchSnapshotRef.current(snapData.match as LanMatchRoom, false, 'local_ws');
            }
          }
        } catch {
          if (attempt < 1) {
            window.setTimeout(() => void submitMove(attempt + 1), 400);
          }
        }
      };
      void submitMove();
      return true;
    }

    if (cur.transportMode === 'firestore_relay' && cur.hostingCode) {
      const code = cur.hostingCode;
      pendingOptimisticMoveRef.current = { ply: outcome.record.ply, at: Date.now() };
      recordMove(cur.localColor, outcome.record.ply);
      setState((p) => ({
        ...p,
        fen: outcome.nextFen,
        moves: [...p.moves, outcome.record!],
        lastMove: { from, to },
        incomingDrawOffer: false,
        outgoingDrawOffer: false,
      }));

      void submitFirestoreLanMove({
        rawCode: code,
        playerId: lanPeerIdRef.current,
        from,
        to,
        promotion,
      })
        .then((res) => {
          if (res.ok) {
            applyMatchSnapshotRef.current(res.match, false, 'firestore_relay');
          }
        })
        .catch(() => undefined);
      return true;
    }

    if (cur.transportMode === 'local_storage' && cur.hostingCode) {
      const res = applyLocalStorageLanMove({
        rawCode: cur.hostingCode,
        playerId: lanPeerIdRef.current,
        from,
        to,
        promotion,
      });
      if (!res.ok) return false;
      recordMove(cur.localColor, outcome.record.ply);
      const syncMsg: SupabaseLanEvent = {
        type: 'match_sync',
        code: cur.hostingCode,
        match: res.match,
        senderId: lanPeerIdRef.current,
        ts: Date.now(),
      };
      broadcastChannelRef.current?.postMessage(syncMsg);
      applyMatchSnapshotRef.current(res.match, false, 'local_storage');
      return true;
    }

    if (cur.transportMode === 'supabase_relay' && cur.hostingCode) {
      const code = cur.hostingCode;
      const baseMatch = canonicalRelayMatchRef.current;
      if (cur.role === 'host' && baseMatch) {
        const res = applyLanMatchMovePure(baseMatch, {
          playerId: lanPeerIdRef.current,
          from,
          to,
          promotion,
        });
        if (!res.ok) return false;
        canonicalRelayMatchRef.current = res.match;
        updateLocalStorageLanRoomMatch(code, res.match);
        recordMove(cur.localColor, outcome.record.ply);
        const syncMsg: SupabaseLanEvent = {
          type: 'match_sync',
          code,
          match: res.match,
          senderId: lanPeerIdRef.current,
          ts: Date.now(),
        };
        broadcastChannelRef.current?.postMessage(syncMsg);
        void supabaseChannelRef.current?.send(syncMsg);
        applyMatchSnapshotRef.current(res.match, false, 'supabase_relay');
        return true;
      }

      // Guest optimistic move + intent to Host
      pendingOptimisticMoveRef.current = { ply: outcome.record.ply, at: Date.now() };
      recordMove(cur.localColor, outcome.record.ply);
      setState((p) => ({
        ...p,
        fen: outcome.nextFen,
        moves: [...p.moves, outcome.record!],
        lastMove: { from, to },
        incomingDrawOffer: false,
        outgoingDrawOffer: false,
      }));
      const intentMsg: SupabaseLanEvent = {
        type: 'move_intent',
        code,
        senderId: lanPeerIdRef.current,
        from,
        to,
        promotion,
        ts: Date.now(),
      };
      broadcastChannelRef.current?.postMessage(intentMsg);
      void supabaseChannelRef.current?.send(intentMsg);
      return true;
    }

    const p2pOutcome = executeLocalP2pMove(cur, {
      from,
      to,
      promotion,
      whiteMs: clockRef.current.whiteMs,
      blackMs: clockRef.current.blackMs,
    });
    if (!p2pOutcome.ok) return false;

    recordMove(cur.localColor, p2pOutcome.record.ply);
    peerRef.current?.send(p2pOutcome.outgoingPayload);

    const nextMoves = [...cur.moves, p2pOutcome.record];
    const nextLastMove = { from, to };
    stateRef.current = {
      ...cur,
      fen: p2pOutcome.nextFen,
      moves: nextMoves,
      lastMove: nextLastMove,
      incomingDrawOffer: false,
      outgoingDrawOffer: false,
    };

    setState((p) => ({
      ...p,
      fen: p2pOutcome.nextFen,
      moves: [...p.moves, p2pOutcome.record],
      lastMove: nextLastMove,
      incomingDrawOffer: false,
      outgoingDrawOffer: false,
      chatMessages:
        !p2pOutcome.status.isGameOver && p2pOutcome.status.inCheck
          ? appendChatMessageIdempotent(
              p.chatMessages,
              createSystemChatMessage('check', { checkTurn: p2pOutcome.status.turn })
            )
          : p.chatMessages,
    }));

    if (
      p2pOutcome.status.isGameOver &&
      p2pOutcome.status.result !== '*' &&
      p2pOutcome.status.reason
    ) {
      endMatch('host_broadcast', p2pOutcome.status.result, p2pOutcome.status.reason);
    }
    return true;
  };

  const sendLanChat = (rawText: string): boolean => {
    const clean = sanitizeMatchChatText(rawText);
    if (!clean) return false;
    const id = `lan-chat-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const mode = stateRef.current.transportMode;

    if (mode === 'local_ws' && stateRef.current.lanMatchId) {
      void postLocalWsAction({ type: 'chat', id, text: clean });
      return true;
    }
    if (mode === 'firestore_relay' || mode === 'local_storage' || mode === 'supabase_relay') {
      return postRelayAction({ type: 'chat', id, text: clean });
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
    const mode = stateRef.current.transportMode;

    if (mode === 'local_ws' && stateRef.current.lanMatchId) {
      void postLocalWsAction({ type: 'emoji', id, reactionId: reaction.id });
      return true;
    }
    if (mode === 'firestore_relay' || mode === 'local_storage' || mode === 'supabase_relay') {
      return postRelayAction({ type: 'emoji', id, reactionId: reaction.id });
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
    const mode = stateRef.current.transportMode;
    if (mode === 'local_ws' && stateRef.current.lanMatchId) {
      void postLocalWsAction({ type: 'resign' });
      return;
    }
    if (mode === 'firestore_relay' || mode === 'local_storage' || mode === 'supabase_relay') {
      postRelayAction({ type: 'resign' });
      return;
    }
    peerRef.current?.send({ type: 'resign', fromColor: state.localColor });
    const winner: Exclude<GameResult, '*'> = state.localColor === 'w' ? '0-1' : '1-0';
    endMatch('host_broadcast', winner, 'resignation');
  };

  const abortLan = () => {
    if (state.moves.length > 2) return;
    const mode = stateRef.current.transportMode;
    if (mode === 'local_ws' && stateRef.current.lanMatchId) {
      void postLocalWsAction({ type: 'abort' });
      return;
    }
    if (mode === 'firestore_relay' || mode === 'local_storage' || mode === 'supabase_relay') {
      postRelayAction({ type: 'abort' });
      return;
    }
    endMatch('host_broadcast', '1/2-1/2', 'aborted');
  };

  const offerDrawLan = () => {
    const mode = stateRef.current.transportMode;
    if (mode === 'local_ws' && stateRef.current.lanMatchId) {
      void postLocalWsAction({ type: 'draw_offer' });
      return;
    }
    if (mode === 'firestore_relay' || mode === 'local_storage' || mode === 'supabase_relay') {
      postRelayAction({ type: 'draw_offer' });
      return;
    }
    peerRef.current?.send({ type: 'draw_offer', fromColor: state.localColor });
    setState((p) => ({ ...p, outgoingDrawOffer: true }));
  };

  const respondDrawLan = (accepted: boolean) => {
    const mode = stateRef.current.transportMode;
    if (mode === 'local_ws' && stateRef.current.lanMatchId) {
      void postLocalWsAction({ type: 'draw_response', accepted });
      return;
    }
    if (mode === 'firestore_relay' || mode === 'local_storage' || mode === 'supabase_relay') {
      postRelayAction({ type: 'draw_response', accepted });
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
    const mode = stateRef.current.transportMode;
    if (mode === 'local_ws' && stateRef.current.lanMatchId) {
      void postLocalWsAction({ type: 'rematch_request' });
      return;
    }
    if (mode === 'firestore_relay' || mode === 'local_storage' || mode === 'supabase_relay') {
      postRelayAction({ type: 'rematch_request' });
      return;
    }
    peerRef.current?.send({ type: 'rematch_request', fromColor: state.localColor });
    setState((p) => ({ ...p, outgoingRematch: true }));
  };

  const respondRematchLan = (accepted: boolean) => {
    const mode = stateRef.current.transportMode;
    if (mode === 'local_ws' && stateRef.current.lanMatchId) {
      void postLocalWsAction({ type: 'rematch_response', accepted });
      return;
    }
    if (mode === 'firestore_relay' || mode === 'local_storage' || mode === 'supabase_relay') {
      postRelayAction({ type: 'rematch_response', accepted });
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
    clearJoinTimeout();
    if (cur.role === 'host' && cur.hostingCode && cur.status === 'pairing') {
      if (cur.transportMode === 'local_ws') {
        void fetch(`/api/lan/hosts/${encodeURIComponent(cur.hostingCode)}`, {
          method: 'DELETE',
          headers: buildLanHeaders(cur.localName),
        }).catch(() => undefined);
      }
      void cancelFirestoreLanHostRoom(cur.hostingCode);
      removeLocalStorageLanRoom(cur.hostingCode, lanPeerIdRef.current);
      const cancelMsg: SupabaseLanEvent = {
        type: 'host_cancelled',
        code: cur.hostingCode,
        senderId: lanPeerIdRef.current,
        ts: Date.now(),
      };
      broadcastChannelRef.current?.postMessage(cancelMsg);
      void supabaseChannelRef.current?.send(cancelMsg);
    }
    canonicalRelayMatchRef.current = null;
    pendingOptimisticMoveRef.current = null;
    closeBroadcastChannel();
    closeSupabaseChannel();
    closeFirestoreSubscription();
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
  }, [
    buildLanHeaders,
    cleanupBtScanListeners,
    clearJoinTimeout,
    closeBroadcastChannel,
    closeFirestoreSubscription,
    closeSupabaseChannel,
    setPaused,
  ]);

  useEffect(() => {
    return () => {
      clearJoinTimeout();
      closeBroadcastChannel();
      closeSupabaseChannel();
      closeFirestoreSubscription();
      void cleanupBtScanListeners();
      peerRef.current?.close();
    };
  }, [
    cleanupBtScanListeners,
    clearJoinTimeout,
    closeBroadcastChannel,
    closeFirestoreSubscription,
    closeSupabaseChannel,
  ]);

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
