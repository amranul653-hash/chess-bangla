import { useCallback, useEffect, useRef, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import {
  isWebRtcSupported,
  LanWebRtcPeer,
  type LanConnectionState,
} from '../lib/lan/webrtc-peer';
import type { LanMessage } from '../lib/lan/lan-message-schema';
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
import type {
  GameResult,
  GameResultReason,
  GameSummary,
  MoveRecord,
  PlayerColor,
  TimeControlId,
} from '../types/chess';

export type LanRole = 'host' | 'guest' | null;

export interface LanGameState {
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
  offerCode: string;
  answerCode: string;
  opponentDisconnected: boolean;
  chatMessages: MatchChatMessage[];
}

export function useLanGame(onGameCompleted?: (summary: GameSummary) => void) {
  const peerRef = useRef<LanWebRtcPeer | null>(null);
  const startedAtRef = useRef<number>(Date.now());
  const savedResultRef = useRef<boolean>(false);
  const lastHeartbeatRef = useRef<number>(Date.now());

  const [state, setState] = useState<LanGameState>({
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
    offerCode: '',
    answerCode: '',
    opponentDisconnected: false,
    chatMessages: [],
  });

  const stateRef = useRef(state);
  stateRef.current = state;

  const { clock, resetClock, recordMove, setPaused, syncFromHost } = useChessClock(
    state.timeControlId,
    {
      pauseOnHidden: false,
      onTimeout: (loser) => {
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
        id: `lan-${Date.now()}`,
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
      onGameCompleted?.(summary);
    },
    [onGameCompleted]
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
          // Reject out-of-turn remote moves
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
    (peer: LanWebRtcPeer, role: 'host' | 'guest', localName: string) => {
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

  // Heartbeat & host periodic clock sync
  useEffect(() => {
    if (state.status !== 'playing') return;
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
  }, [state.status, clock.whiteMs, clock.blackMs, clock.activeColor, clock.paused]);

  const startHosting = async (params: {
    playerName: string;
    colorPref: 'w' | 'b' | 'random';
    timeControlId: TimeControlId;
  }) => {
    if (!isWebRtcSupported()) {
      setState((p) => ({ ...p, errorCode: 'WEBRTC_UNSUPPORTED' }));
      return;
    }
    const cleanName = params.playerName.trim().slice(0, 20) || 'Player 1';
    const hostColor: PlayerColor =
      params.colorPref === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : params.colorPref;

    const peer = new LanWebRtcPeer();
    wirePeer(peer, 'host', cleanName);

    setState((p) => ({
      ...p,
      role: 'host',
      localName: cleanName,
      localColor: hostColor,
      timeControlId: params.timeControlId,
      status: 'pairing',
      errorCode: null,
      offerCode: '',
      answerCode: '',
    }));

    try {
      const offer = await peer.createHostOffer(cleanName);
      setState((p) => ({ ...p, offerCode: offer }));
    } catch {
      setState((p) => ({ ...p, errorCode: 'CONNECTION_FAILED' }));
    }
  };

  const joinWithOffer = async (offerCode: string, playerName: string) => {
    if (!isWebRtcSupported()) {
      setState((p) => ({ ...p, errorCode: 'WEBRTC_UNSUPPORTED' }));
      return;
    }
    const cleanName = playerName.trim().slice(0, 20) || 'Friend';
    const peer = new LanWebRtcPeer();
    wirePeer(peer, 'guest', cleanName);

    setState((p) => ({
      ...p,
      role: 'guest',
      localName: cleanName,
      status: 'pairing',
      errorCode: null,
    }));

    try {
      const { answerCode, hostName } = await peer.acceptOfferAndCreateAnswer(offerCode, cleanName);
      setState((p) => ({ ...p, answerCode, remoteName: hostName }));
    } catch (err) {
      const code = err instanceof Error ? err.message : 'INVALID_CODE';
      setState((p) => ({ ...p, errorCode: code }));
    }
  };

  const completeHostPairing = async (answerCode: string) => {
    if (!peerRef.current) return;
    try {
      const { guestName } = await peerRef.current.completeHostHandshake(answerCode);
      setState((p) => ({ ...p, remoteName: guestName, errorCode: null }));
    } catch (err) {
      const code = err instanceof Error ? err.message : 'INVALID_CODE';
      setState((p) => ({ ...p, errorCode: code }));
    }
  };

  const makeLanMove = (from: Square, to: Square, promotion?: 'q' | 'r' | 'b' | 'n'): boolean => {
    if (state.status !== 'playing') return false;
    const chess = new Chess(state.fen);
    if (chess.turn() !== state.localColor) return false;

    const outcome = tryMakeMove(state.fen, from, to, promotion);
    if (!outcome.valid || !outcome.record) return false;

    recordMove(state.localColor, outcome.record.ply);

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
    peerRef.current?.send({ type: 'resign', fromColor: state.localColor });
    const winner: Exclude<GameResult, '*'> = state.localColor === 'w' ? '0-1' : '1-0';
    endMatch('host_broadcast', winner, 'resignation');
  };

  const abortLan = () => {
    if (state.moves.length > 2) return;
    endMatch('host_broadcast', '1/2-1/2', 'aborted');
  };

  const offerDrawLan = () => {
    peerRef.current?.send({ type: 'draw_offer', fromColor: state.localColor });
    setState((p) => ({ ...p, outgoingDrawOffer: true }));
  };

  const respondDrawLan = (accepted: boolean) => {
    peerRef.current?.send({ type: 'draw_response', accepted });
    if (accepted) {
      endMatch('host_broadcast', '1/2-1/2', 'draw_agreement');
    } else {
      setState((p) => ({ ...p, incomingDrawOffer: false }));
    }
  };

  const requestRematchLan = () => {
    peerRef.current?.send({ type: 'rematch_request', fromColor: state.localColor });
    setState((p) => ({ ...p, outgoingRematch: true }));
  };

  const respondRematchLan = (accepted: boolean) => {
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
    peerRef.current?.close();
    peerRef.current = null;
    setPaused(true);
    setState((p) => ({
      ...p,
      role: null,
      connectionState: 'idle',
      status: 'setup',
      offerCode: '',
      answerCode: '',
      errorCode: null,
      opponentDisconnected: false,
    }));
  }, [setPaused]);

  useEffect(() => {
    return () => {
      peerRef.current?.close();
    };
  }, []);

  return {
    state,
    clock,
    startHosting,
    joinWithOffer,
    completeHostPairing,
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
