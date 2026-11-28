import type {
  GameSummary,
  MoveRecord,
  PlayerColor,
  TimeControlId,
} from '../../types/chess';
import { TIME_CONTROLS } from '../chess/clock';
import { buildPgnFromMoves } from '../chess/rules';
import type { OnlineGameRoom } from '../server/onlineStore';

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
