import crypto from 'crypto';
import { Chess } from 'chess.js';
import type {
  GameResult,
  GameResultReason,
  MoveRecord,
  PlanTier,
  PlayerColor,
  SubscriptionStatus,
  TimeControlId,
} from '../../types/chess';
import { TIME_CONTROLS } from '../chess/clock';
import { calculateEloUpdate } from '../chess/rating';
import { INITIAL_ELO_RATING } from '../../config/analysis';
import {
  appendChatMessageIdempotent,
  createSystemChatMessage,
  type MatchChatMessage,
} from '../chat/matchChat';
import { computeLiveOnlineClocks } from '../online/onlineMatchHelpers';

export interface ServerUser {
  id: string;
  email: string;
  username: string;
  displayName: string;
  photoURL?: string;
  authProvider?: 'local' | 'google';
  passwordHash: string;
  role: 'user' | 'admin';
  isSuspended: boolean;
  isPublic: boolean;
  bio: string;
  plan: PlanTier;
  subscriptionStatus: SubscriptionStatus;
  stripeCustomerId?: string;
  ratings: {
    rapid: number;
    blitz: number;
    bullet: number;
    daily: number;
  };
  gamesPlayedByType: {
    rapid: number;
    blitz: number;
    bullet: number;
    daily: number;
  };
  createdAt: string;
}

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

export interface PrivateInvite {
  code: string;
  creatorUserId: string;
  creatorName: string;
  creatorColorPref: 'w' | 'b' | 'random';
  timeControlId: TimeControlId;
  rated: boolean;
  status: 'pending' | 'accepted' | 'expired';
  gameId?: string;
  expiresAt: number;
}

export interface QueueEntry {
  userId: string;
  displayName: string;
  rating: number;
  timeControlId: TimeControlId;
  rated: boolean;
  joinedAt: number;
}

export interface AuditLogEntry {
  id: string;
  actorUserId: string | null;
  action: string;
  entityType: string;
  entityId: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface ReportEntry {
  id: string;
  reporterUserId: string;
  targetType: 'user' | 'game';
  targetId: string;
  category: string;
  reason: string;
  status: 'open' | 'reviewed' | 'dismissed';
  createdAt: string;
}

export const usersById = new Map<string, ServerUser>();
export const usersByEmail = new Map<string, ServerUser>();
export const usersByUsername = new Map<string, ServerUser>();
export const onlineGames = new Map<string, OnlineGameRoom>();
export const privateInvites = new Map<string, PrivateInvite>();
export const matchmakingQueue = new Map<string, QueueEntry>();
export const processedStripeEvents = new Set<string>();
export const auditLogs: AuditLogEntry[] = [];
export const reportsList: ReportEntry[] = [];
export const gameSubscribers = new Map<string, Set<(game: OnlineGameRoom) => void>>();
export const lobbySubscribers = new Set<() => void>();
export const inviteSubscribers = new Map<string, Set<(game: OnlineGameRoom) => void>>();

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, keyHex] = stored.split(':');
  if (!salt || !keyHex) return false;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derived = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derived.length) return false;
  return crypto.timingSafeEqual(keyBuf, derived);
}

export function appendAudit(
  actorUserId: string | null,
  action: string,
  entityType: string,
  entityId: string,
  metadata: Record<string, unknown> = {}
): void {
  auditLogs.unshift({
    id: crypto.randomUUID(),
    actorUserId,
    action,
    entityType,
    entityId,
    metadata,
    createdAt: new Date().toISOString(),
  });
  if (auditLogs.length > 200) auditLogs.length = 200;
}

export function broadcastGameUpdate(game: OnlineGameRoom): void {
  const subs = gameSubscribers.get(game.id);
  if (!subs) return;
  for (const cb of subs) {
    try {
      cb(game);
    } catch {
      // ignore closed stream
    }
  }
}

export function broadcastLobbyUpdate(): void {
  for (const cb of lobbySubscribers) {
    try {
      cb();
    } catch {
      // ignore closed stream
    }
  }
}

export function broadcastInviteAccepted(code: string, game: OnlineGameRoom): void {
  const subs = inviteSubscribers.get(code.toUpperCase());
  if (!subs) return;
  for (const cb of subs) {
    try {
      cb(game);
    } catch {
      // ignore closed socket
    }
  }
}

export function getPublicLobbySnapshot() {
  const now = Date.now();
  // Expire stale queue entries (> 15 min) and expired invites
  for (const [uid, entry] of matchmakingQueue.entries()) {
    if (now - entry.joinedAt > 15 * 60 * 1000) {
      matchmakingQueue.delete(uid);
    }
  }
  for (const inv of privateInvites.values()) {
    if (inv.status === 'pending' && now > inv.expiresAt) {
      inv.status = 'expired';
    }
  }

  let activeGamesCount = 0;
  for (const g of onlineGames.values()) {
    if (g.status === 'active') activeGamesCount += 1;
  }

  return {
    activeGamesCount,
    waitingPlayers: Array.from(matchmakingQueue.values())
      .sort((a, b) => b.joinedAt - a.joinedAt)
      .map((entry) => ({
        userId: entry.userId,
        displayName: entry.displayName,
        rating: entry.rating,
        timeControlId: entry.timeControlId,
        rated: entry.rated,
        joinedAt: entry.joinedAt,
      })),
  };
}

export function sweepExpiredOnlineClocks(nowMs: number = Date.now()): void {
  for (const game of onlineGames.values()) {
    if (game.status !== 'active' || game.moves.length < 1) continue;
    const { timedOutColor } = computeLiveOnlineClocks(game, nowMs);
    if (timedOutColor) {
      if (timedOutColor === 'w') {
        game.whiteMs = 0;
        finalizeOnlineGame(game, '0-1', 'timeout');
      } else {
        game.blackMs = 0;
        finalizeOnlineGame(game, '1-0', 'timeout');
      }
      broadcastLobbyUpdate();
    }
  }
}

export function createOnlineGameRoom(params: {
  whiteUser: { id: string; displayName: string; rating: number };
  blackUser: { id: string; displayName: string; rating: number };
  timeControlId: TimeControlId;
  rated: boolean;
}): OnlineGameRoom {
  const tc = TIME_CONTROLS[params.timeControlId] ?? TIME_CONTROLS['10m'];
  const game: OnlineGameRoom = {
    id: crypto.randomUUID(),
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
    lastMoveAt: Date.now(),
    drawOfferFrom: null,
    rematchFrom: null,
    chatMessages: [
      createSystemChatMessage('player_joined', {
        whiteName: params.whiteUser.displayName,
        blackName: params.blackUser.displayName,
      }),
    ],
    createdAt: new Date().toISOString(),
  };
  onlineGames.set(game.id, game);
  return game;
}

export function finalizeOnlineGame(
  game: OnlineGameRoom,
  result: Exclude<GameResult, '*'>,
  reason: GameResultReason
): OnlineGameRoom {
  game.status = reason === 'aborted' ? 'abandoned' : 'completed';
  game.result = result;
  game.reason = reason;
  game.drawOfferFrom = null;

  if (game.rated && reason !== 'aborted') {
    const tc = TIME_CONTROLS[game.timeControlId];
    const rType = tc.ratingType;
    const white = usersById.get(game.whiteUserId);
    const black = usersById.get(game.blackUserId);
    if (white && black) {
      const elo = calculateEloUpdate({
        whiteRating: white.ratings[rType],
        blackRating: black.ratings[rType],
        whiteGamesPlayed: white.gamesPlayedByType[rType],
        blackGamesPlayed: black.gamesPlayedByType[rType],
        result,
        rated: true,
      });
      white.ratings[rType] = elo.whiteAfter;
      black.ratings[rType] = elo.blackAfter;
      white.gamesPlayedByType[rType] += 1;
      black.gamesPlayedByType[rType] += 1;
      game.whiteRating = elo.whiteAfter;
      game.blackRating = elo.blackAfter;
    }
  }

  game.chatMessages = appendChatMessageIdempotent(
    game.chatMessages,
    createSystemChatMessage('match_ended', { result, reason })
  );

  broadcastGameUpdate(game);
  return game;
}

export function sanitizeUserForClient(u: ServerUser) {
  return {
    id: u.id,
    isGuest: false,
    username: u.username,
    displayName: u.displayName,
    email: u.email,
    photoURL: u.photoURL,
    authProvider: u.authProvider ?? 'local',
    role: u.role,
    isSuspended: u.isSuspended,
    isPublic: u.isPublic,
    bio: u.bio,
    plan: u.plan,
    subscriptionStatus: u.subscriptionStatus,
    ratings: u.ratings,
    createdAt: u.createdAt,
  };
}

export function createGuestActor(guestId: string, name: string) {
  return {
    id: guestId,
    displayName: name || 'Guest Player',
    rating: INITIAL_ELO_RATING,
  };
}
