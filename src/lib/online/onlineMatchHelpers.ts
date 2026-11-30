import { Chess, type Square } from 'chess.js';
import type {
  GameResult,
  GameResultReason,
  GameSummary,
  MoveRecord,
  PlayerColor,
  TimeControlId,
} from '../../types/chess';
import { TIME_CONTROLS } from '../chess/clock';
import { calculateEloUpdate } from '../chess/rating';
import { buildPgnFromMoves, tryMakeMove } from '../chess/rules';
import {
  appendChatMessageIdempotent,
  createSystemChatMessage,
  type MatchChatMessage,
} from '../chat/matchChat';

export interface OnlineGameRoom {
  id: string;
  whiteUserId: string;
  blackUserId: string;
  whiteName: string;
  blackName: string;
  whiteRating: number;
  blackRating: number;
  timeControlId: TimeControlId;
  rated: boolean;
  status: 'active' | 'completed' | 'abandoned';
  result: GameResult;
  reason: GameResultReason | null;
  fen: string;
  moves: MoveRecord[];
  whiteMs: number | null;
  blackMs: number | null;
  lastMoveAt: number;
  drawOfferFrom: PlayerColor | null;
  rematchFrom: PlayerColor | null;
  nextRematchGameId?: string;
  chatMessages: MatchChatMessage[];
  createdAt: string;
}

export interface OnlineWaitingPlayer {
  userId: string;
  displayName: string;
  rating: number;
  timeControlId: TimeControlId;
  rated: boolean;
  joinedAt: number;
}

export function normalizeGuestPlayerId(rawId: string): string {
  const trimmed = rawId.trim();
  if (!trimmed) return '';
  return trimmed.startsWith('guest:') ? trimmed : `guest:${trimmed}`;
}

export function resolveOnlinePlayerColor(
  game: Pick<OnlineGameRoom, 'whiteUserId' | 'blackUserId'>,
  actorId: string
): PlayerColor | null {
  if (!actorId) return null;
  if (game.whiteUserId === actorId) return 'w';
  if (game.blackUserId === actorId) return 'b';
  return null;
}

export function computeLiveOnlineClocks(
  game: Pick<
    OnlineGameRoom,
    'status' | 'fen' | 'moves' | 'timeControlId' | 'whiteMs' | 'blackMs' | 'lastMoveAt'
  >,
  nowMs: number = Date.now()
): {
  whiteMs: number | null;
  blackMs: number | null;
  timedOutColor: PlayerColor | null;
} {
  if (game.timeControlId === 'unlimited' || !TIME_CONTROLS[game.timeControlId]?.initialMs) {
    return { whiteMs: null, blackMs: null, timedOutColor: null };
  }
  if (game.status !== 'active' || game.moves.length < 1) {
    return {
      whiteMs: game.whiteMs,
      blackMs: game.blackMs,
      timedOutColor: null,
    };
  }

  const activeTurn: PlayerColor = game.fen.split(' ')[1] === 'b' ? 'b' : 'w';
  const elapsed = Math.max(0, nowMs - game.lastMoveAt);

  if (activeTurn === 'w') {
    const nextWhite = game.whiteMs !== null ? Math.max(0, game.whiteMs - elapsed) : null;
    return {
      whiteMs: nextWhite,
      blackMs: game.blackMs,
      timedOutColor: nextWhite === 0 ? 'w' : null,
    };
  }

  const nextBlack = game.blackMs !== null ? Math.max(0, game.blackMs - elapsed) : null;
  return {
    whiteMs: game.whiteMs,
    blackMs: nextBlack,
    timedOutColor: nextBlack === 0 ? 'b' : null,
  };
}

export function canAbortOnlineGame(
  game: Pick<OnlineGameRoom, 'status' | 'moves' | 'whiteUserId' | 'blackUserId'>,
  actorId: string
): boolean {
  if (game.status !== 'active') return false;
  if (!resolveOnlinePlayerColor(game, actorId)) return false;
  return game.moves.length <= 2;
}

export function buildOnlineInviteUrl(origin: string, inviteCode: string): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const cleanCode = encodeURIComponent(inviteCode.trim().toUpperCase());
  return `${cleanOrigin}/play?mode=online&invite=${cleanCode}`;
}

export function onlineRoomToGameSummary(
  game: OnlineGameRoom,
  viewerColor: PlayerColor | null
): GameSummary {
  const moves: MoveRecord[] = Array.isArray(game.moves) ? game.moves : [];
  const startedAtMs = Date.parse(game.createdAt) || Date.now();
  const lastMs = moves.length > 0 ? moves[moves.length - 1].timestamp : game.lastMoveAt;
  const durationMs = Math.max(1000, (lastMs || Date.now()) - startedAtMs);

  return {
    id: `online-${game.id}`,
    mode: 'online',
    whiteName: `${game.whiteName} (${game.whiteRating})`,
    blackName: `${game.blackName} (${game.blackRating})`,
    playerColor: viewerColor ?? undefined,
    timeControlId: game.timeControlId as TimeControlId,
    result: game.result,
    reason: game.reason ?? 'resignation',
    pgn: buildPgnFromMoves(moves, game.whiteName, game.blackName, game.result),
    finalFen: game.fen,
    moves,
    moveCount: moves.length,
    durationMs,
    createdAt: game.createdAt,
  };
}

export function createInitialOnlineGameRoom(params: {
  id: string;
  whiteUser: { id: string; displayName: string; rating: number };
  blackUser: { id: string; displayName: string; rating: number };
  timeControlId: TimeControlId;
  rated: boolean;
  nowMs?: number;
}): OnlineGameRoom {
  const tc = TIME_CONTROLS[params.timeControlId] ?? TIME_CONTROLS['10m'];
  const nowMs = params.nowMs ?? Date.now();
  return {
    id: params.id,
    whiteUserId: params.whiteUser.id,
    blackUserId: params.blackUser.id,
    whiteName: params.whiteUser.displayName,
    blackName: params.blackUser.displayName,
    whiteRating: params.whiteUser.rating,
    blackRating: params.blackUser.rating,
    timeControlId: tc.id,
    rated: params.rated,
    status: 'active',
    result: '*',
    reason: null,
    fen: new Chess().fen(),
    moves: [],
    whiteMs: tc.initialMs,
    blackMs: tc.initialMs,
    lastMoveAt: nowMs,
    drawOfferFrom: null,
    rematchFrom: null,
    chatMessages: [
      createSystemChatMessage('player_joined', {
        whiteName: params.whiteUser.displayName,
        blackName: params.blackUser.displayName,
      }),
    ],
    createdAt: new Date(nowMs).toISOString(),
  };
}

function finalizeTransitionRatings(
  game: OnlineGameRoom,
  result: Exclude<GameResult, '*'>,
  reason: GameResultReason
): { whiteRating: number; blackRating: number } {
  if (!game.rated || reason === 'aborted') {
    return { whiteRating: game.whiteRating, blackRating: game.blackRating };
  }
  const elo = calculateEloUpdate({
    whiteRating: game.whiteRating,
    blackRating: game.blackRating,
    whiteGamesPlayed: 5,
    blackGamesPlayed: 5,
    result,
    rated: true,
  });
  return { whiteRating: elo.whiteAfter, blackRating: elo.blackAfter };
}

export function applyOnlineMoveTransition(
  game: OnlineGameRoom,
  params: {
    actorId: string;
    from: Square;
    to: Square;
    promotion?: 'q' | 'r' | 'b' | 'n';
    nowMs?: number;
  }
): { ok: true; game: OnlineGameRoom } | { ok: false; error: string } {
  if (game.status !== 'active') {
    return { ok: false, error: 'Game has already ended' };
  }
  const actorColor = resolveOnlinePlayerColor(game, params.actorId);
  if (!actorColor) {
    return { ok: false, error: 'You are not a participant in this match' };
  }

  const nowMs = params.nowMs ?? Date.now();
  const activeTurn: PlayerColor = game.fen.split(' ')[1] === 'b' ? 'b' : 'w';
  if (activeTurn !== actorColor) {
    return { ok: false, error: 'It is not your turn' };
  }

  const clocks = computeLiveOnlineClocks(game, nowMs);
  if (clocks.timedOutColor) {
    const result: Exclude<GameResult, '*'> = clocks.timedOutColor === 'w' ? '0-1' : '1-0';
    const ratings = finalizeTransitionRatings(game, result, 'timeout');
    return {
      ok: true,
      game: {
        ...game,
        ...ratings,
        whiteMs: clocks.timedOutColor === 'w' ? 0 : clocks.whiteMs,
        blackMs: clocks.timedOutColor === 'b' ? 0 : clocks.blackMs,
        status: 'completed',
        result,
        reason: 'timeout',
        drawOfferFrom: null,
        chatMessages: appendChatMessageIdempotent(
          game.chatMessages,
          createSystemChatMessage('match_ended', { result, reason: 'timeout' })
        ),
      },
    };
  }

  const outcome = tryMakeMove(
    game.fen,
    params.from,
    params.to,
    params.promotion ?? 'q'
  );
  if (!outcome.valid || !outcome.record) {
    return { ok: false, error: 'Illegal move' };
  }

  const tc = TIME_CONTROLS[game.timeControlId];
  let nextWhiteMs = clocks.whiteMs;
  let nextBlackMs = clocks.blackMs;
  if (tc?.initialMs && game.moves.length >= 1) {
    if (actorColor === 'w' && nextWhiteMs !== null) {
      nextWhiteMs = nextWhiteMs + tc.incrementMs;
    } else if (actorColor === 'b' && nextBlackMs !== null) {
      nextBlackMs = nextBlackMs + tc.incrementMs;
    }
  }

  const nextMoves = [
    ...game.moves,
    { ...outcome.record, ply: game.moves.length + 1, timestamp: nowMs },
  ];
  let nextStatus: OnlineGameRoom['status'] = 'active';
  let nextResult: GameResult = '*';
  let nextReason: GameResultReason | null = null;
  let ratings = { whiteRating: game.whiteRating, blackRating: game.blackRating };
  let nextChat = game.chatMessages;

  if (outcome.status.isGameOver && outcome.status.result !== '*' && outcome.status.reason) {
    nextStatus = outcome.status.reason === 'aborted' ? 'abandoned' : 'completed';
    nextResult = outcome.status.result;
    nextReason = outcome.status.reason;
    ratings = finalizeTransitionRatings(game, outcome.status.result, outcome.status.reason);
    nextChat = appendChatMessageIdempotent(
      nextChat,
      createSystemChatMessage('match_ended', {
        result: outcome.status.result,
        reason: outcome.status.reason,
      })
    );
  }

  return {
    ok: true,
    game: {
      ...game,
      ...ratings,
      fen: outcome.nextFen,
      moves: nextMoves,
      whiteMs: nextWhiteMs,
      blackMs: nextBlackMs,
      lastMoveAt: nowMs,
      drawOfferFrom: null,
      status: nextStatus,
      result: nextResult,
      reason: nextReason,
      chatMessages: nextChat,
    },
  };
}

export function applyOnlineResignTransition(
  game: OnlineGameRoom,
  actorId: string
): { ok: true; game: OnlineGameRoom } | { ok: false; error: string } {
  if (game.status !== 'active') {
    return { ok: false, error: 'Game has already ended' };
  }
  const color = resolveOnlinePlayerColor(game, actorId);
  if (!color) {
    return { ok: false, error: 'You are not a participant in this match' };
  }
  const result: Exclude<GameResult, '*'> = color === 'w' ? '0-1' : '1-0';
  const ratings = finalizeTransitionRatings(game, result, 'resignation');
  return {
    ok: true,
    game: {
      ...game,
      ...ratings,
      status: 'completed',
      result,
      reason: 'resignation',
      drawOfferFrom: null,
      chatMessages: appendChatMessageIdempotent(
        game.chatMessages,
        createSystemChatMessage('match_ended', { result, reason: 'resignation' })
      ),
    },
  };
}

export function applyOnlineAbortTransition(
  game: OnlineGameRoom,
  actorId: string
): { ok: true; game: OnlineGameRoom } | { ok: false; error: string } {
  if (!canAbortOnlineGame(game, actorId)) {
    return { ok: false, error: 'Abort is only allowed within the first two moves' };
  }
  return {
    ok: true,
    game: {
      ...game,
      status: 'abandoned',
      result: '1/2-1/2',
      reason: 'aborted',
      drawOfferFrom: null,
      chatMessages: appendChatMessageIdempotent(
        game.chatMessages,
        createSystemChatMessage('match_ended', { result: '1/2-1/2', reason: 'aborted' })
      ),
    },
  };
}

export function applyOnlineDrawTransition(
  game: OnlineGameRoom,
  actorId: string,
  action: 'offer' | 'accept' | 'decline'
): { ok: true; game: OnlineGameRoom } | { ok: false; error: string } {
  if (game.status !== 'active') {
    return { ok: false, error: 'Game has already ended' };
  }
  const color = resolveOnlinePlayerColor(game, actorId);
  if (!color) {
    return { ok: false, error: 'You are not a participant in this match' };
  }

  if (action === 'offer') {
    return {
      ok: true,
      game: {
        ...game,
        drawOfferFrom: color,
      },
    };
  }
  if (action === 'decline') {
    return {
      ok: true,
      game: {
        ...game,
        drawOfferFrom: null,
      },
    };
  }
  if (!game.drawOfferFrom || game.drawOfferFrom === color) {
    return { ok: false, error: 'No opponent draw offer to accept' };
  }
  const ratings = finalizeTransitionRatings(game, '1/2-1/2', 'draw_agreement');
  return {
    ok: true,
    game: {
      ...game,
      ...ratings,
      status: 'completed',
      result: '1/2-1/2',
      reason: 'draw_agreement',
      drawOfferFrom: null,
      chatMessages: appendChatMessageIdempotent(
        game.chatMessages,
        createSystemChatMessage('match_ended', {
          result: '1/2-1/2',
          reason: 'draw_agreement',
        })
      ),
    },
  };
}

export function applyOnlineTimeoutTransition(
  game: OnlineGameRoom,
  nowMs: number = Date.now()
): OnlineGameRoom | null {
  if (game.status !== 'active' || game.moves.length < 1) return null;
  const clocks = computeLiveOnlineClocks(game, nowMs);
  if (!clocks.timedOutColor) return null;

  const result: Exclude<GameResult, '*'> = clocks.timedOutColor === 'w' ? '0-1' : '1-0';
  const ratings = finalizeTransitionRatings(game, result, 'timeout');
  return {
    ...game,
    ...ratings,
    whiteMs: clocks.timedOutColor === 'w' ? 0 : clocks.whiteMs,
    blackMs: clocks.timedOutColor === 'b' ? 0 : clocks.blackMs,
    status: 'completed',
    result,
    reason: 'timeout',
    drawOfferFrom: null,
    chatMessages: appendChatMessageIdempotent(
      game.chatMessages,
      createSystemChatMessage('match_ended', { result, reason: 'timeout' })
    ),
  };
}
