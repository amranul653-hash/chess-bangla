import { Chess, type Square } from 'chess.js';
import type {
  GameResult,
  GameResultReason,
  MoveRecord,
  PlayerColor,
  TimeControlId,
} from '../../types/chess';
import { TIME_CONTROLS } from '../chess/clock';
import { tryMakeMove } from '../chess/rules';
import {
  appendChatMessageIdempotent,
  createSystemChatMessage,
  resolveReactionById,
  sanitizeMatchChatText,
  type MatchChatMessage,
} from '../chat/matchChat';
import type { LanMatchRoom } from '../server/lanStore';
import { normalizeLanHostCode } from './localHostHelpers';

export const LOCAL_LAN_ROOMS_STORAGE_KEY = 'cb_lan_rooms_v1';
export const LOCAL_LAN_ROOM_MAX_AGE_MS = 30 * 60 * 1000;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

export interface LocalStorageLanRoom {
  code: string;
  hostPeerId: string;
  hostName: string;
  timeControlId: TimeControlId;
  status: 'hosting' | 'playing' | 'ended';
  match: LanMatchRoom | null;
  createdAt: number;
  updatedAt: number;
}

export type LanRelayAction =
  | { type: 'resign' }
  | { type: 'abort' }
  | { type: 'draw_offer' }
  | { type: 'draw_response'; accepted: boolean }
  | { type: 'rematch_request' }
  | { type: 'rematch_response'; accepted: boolean }
  | { type: 'chat'; id: string; text: string }
  | { type: 'emoji'; id: string; reactionId: string }
  | { type: 'timeout'; loser: PlayerColor };

function getDefaultStorage(): StorageLike | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function readAllRooms(storage?: StorageLike | null, nowMs = Date.now()): Record<string, LocalStorageLanRoom> {
  const store = storage ?? getDefaultStorage();
  if (!store) return {};
  try {
    const raw = store.getItem(LOCAL_LAN_ROOMS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, LocalStorageLanRoom>;
    if (!parsed || typeof parsed !== 'object') return {};
    const active: Record<string, LocalStorageLanRoom> = {};
    for (const [key, room] of Object.entries(parsed)) {
      if (!room || typeof room !== 'object' || !room.code) continue;
      if (nowMs - (room.updatedAt || room.createdAt || 0) <= LOCAL_LAN_ROOM_MAX_AGE_MS) {
        active[key] = room;
      }
    }
    return active;
  } catch {
    return {};
  }
}

function writeAllRooms(rooms: Record<string, LocalStorageLanRoom>, storage?: StorageLike | null): void {
  const store = storage ?? getDefaultStorage();
  if (!store) return;
  try {
    store.setItem(LOCAL_LAN_ROOMS_STORAGE_KEY, JSON.stringify(rooms));
  } catch {
    // ignore storage quota errors
  }
}

export function buildLanMatchRoom(params: {
  id?: string;
  hostCode: string;
  whitePlayerId: string;
  blackPlayerId: string;
  whiteName: string;
  blackName: string;
  timeControlId: TimeControlId;
  nowMs?: number;
}): LanMatchRoom {
  const now = params.nowMs ?? Date.now();
  const tc = TIME_CONTROLS[params.timeControlId] ?? TIME_CONTROLS['10m'];
  return {
    id: params.id || `lan-local-${params.hostCode}-${now}`,
    hostCode: params.hostCode,
    whitePlayerId: params.whitePlayerId,
    blackPlayerId: params.blackPlayerId,
    whiteName: params.whiteName.trim().slice(0, 20) || 'Player 1',
    blackName: params.blackName.trim().slice(0, 20) || 'Player 2',
    timeControlId: tc.id,
    status: 'playing',
    result: '*',
    reason: null,
    fen: new Chess().fen(),
    moves: [],
    lastMove: null,
    whiteMs: tc.initialMs,
    blackMs: tc.initialMs,
    lastMoveAt: now,
    drawOfferFrom: null,
    rematchFrom: null,
    chatMessages: [
      createSystemChatMessage('player_joined', {
        whiteName: params.whiteName.trim().slice(0, 20) || 'Player 1',
        blackName: params.blackName.trim().slice(0, 20) || 'Player 2',
      }),
    ],
    createdAt: now,
  };
}

export function applyLanMatchMovePure(
  match: LanMatchRoom,
  params: {
    playerId: string;
    from: Square;
    to: Square;
    promotion?: 'q' | 'r' | 'b' | 'n';
    nowMs?: number;
  }
): { ok: true; match: LanMatchRoom } | { ok: false; error: string } {
  if (match.status !== 'playing') {
    return { ok: false, error: 'Match already ended' };
  }
  const chess = new Chess(match.fen);
  const turn = chess.turn() as PlayerColor;
  const isWhite = match.whitePlayerId === params.playerId;
  const isBlack = match.blackPlayerId === params.playerId;
  if (!isWhite && !isBlack) {
    return { ok: false, error: 'Not a participant' };
  }
  if ((turn === 'w' && !isWhite) || (turn === 'b' && !isBlack)) {
    return { ok: false, error: 'Not your turn' };
  }

  const now = params.nowMs ?? Date.now();
  const tc = TIME_CONTROLS[match.timeControlId] ?? TIME_CONTROLS['10m'];
  let nextWhiteMs = match.whiteMs;
  let nextBlackMs = match.blackMs;

  if (match.moves.length >= 1 && match.timeControlId !== 'unlimited') {
    const elapsed = Math.max(0, now - match.lastMoveAt);
    if (turn === 'w' && nextWhiteMs !== null) {
      nextWhiteMs = Math.max(0, nextWhiteMs - elapsed);
      if (nextWhiteMs === 0) {
        return {
          ok: true,
          match: {
            ...match,
            status: 'ended',
            result: '0-1',
            reason: 'timeout',
            whiteMs: 0,
            drawOfferFrom: null,
            chatMessages: appendChatMessageIdempotent(
              match.chatMessages,
              createSystemChatMessage('match_ended', { result: '0-1', reason: 'timeout' })
            ),
          },
        };
      }
      nextWhiteMs += tc.incrementMs;
    } else if (turn === 'b' && nextBlackMs !== null) {
      nextBlackMs = Math.max(0, nextBlackMs - elapsed);
      if (nextBlackMs === 0) {
        return {
          ok: true,
          match: {
            ...match,
            status: 'ended',
            result: '1-0',
            reason: 'timeout',
            blackMs: 0,
            drawOfferFrom: null,
            chatMessages: appendChatMessageIdempotent(
              match.chatMessages,
              createSystemChatMessage('match_ended', { result: '1-0', reason: 'timeout' })
            ),
          },
        };
      }
      nextBlackMs += tc.incrementMs;
    }
  }

  const outcome = tryMakeMove(
    match.fen,
    params.from,
    params.to,
    params.promotion,
    match.moves.length + 1
  );
  if (!outcome.valid || !outcome.record) {
    return { ok: false, error: 'Illegal move' };
  }

  let nextChat: MatchChatMessage[] = match.chatMessages;
  if (!outcome.status.isGameOver && outcome.status.inCheck) {
    nextChat = appendChatMessageIdempotent(
      nextChat,
      createSystemChatMessage('check', { checkTurn: outcome.status.turn })
    );
  }

  if (outcome.status.isGameOver && outcome.status.result !== '*' && outcome.status.reason) {
    nextChat = appendChatMessageIdempotent(
      nextChat,
      createSystemChatMessage('match_ended', {
        result: outcome.status.result,
        reason: outcome.status.reason,
      })
    );
    return {
      ok: true,
      match: {
        ...match,
        fen: outcome.nextFen,
        moves: [...match.moves, outcome.record],
        lastMove: { from: params.from, to: params.to },
        whiteMs: nextWhiteMs,
        blackMs: nextBlackMs,
        lastMoveAt: now,
        drawOfferFrom: null,
        status: 'ended',
        result: outcome.status.result,
        reason: outcome.status.reason,
        chatMessages: nextChat,
      },
    };
  }

  return {
    ok: true,
    match: {
      ...match,
      fen: outcome.nextFen,
      moves: [...match.moves, outcome.record],
      lastMove: { from: params.from, to: params.to },
      whiteMs: nextWhiteMs,
      blackMs: nextBlackMs,
      lastMoveAt: now,
      drawOfferFrom: null,
      chatMessages: nextChat,
    },
  };
}

export function applyLanMatchActionPure(
  match: LanMatchRoom,
  params: {
    playerId: string;
    action: LanRelayAction;
    nowMs?: number;
  }
): { ok: true; match: LanMatchRoom; rematchMatch?: LanMatchRoom } | { ok: false; error: string } {
  const color: PlayerColor | null =
    match.whitePlayerId === params.playerId
      ? 'w'
      : match.blackPlayerId === params.playerId
      ? 'b'
      : null;
  if (!color) return { ok: false, error: 'Not a participant' };
  const senderName = color === 'w' ? match.whiteName : match.blackName;
  const now = params.nowMs ?? Date.now();
  const act = params.action;

  switch (act.type) {
    case 'chat': {
      const clean = sanitizeMatchChatText(act.text);
      if (!clean) return { ok: false, error: 'Empty chat message' };
      return {
        ok: true,
        match: {
          ...match,
          chatMessages: appendChatMessageIdempotent(match.chatMessages, {
            id: act.id || `lan-chat-${now}`,
            kind: 'chat',
            senderId: params.playerId,
            senderName,
            senderColor: color,
            text: clean,
            createdAt: now,
          }),
        },
      };
    }
    case 'emoji': {
      const reaction = resolveReactionById(act.reactionId);
      if (!reaction) return { ok: false, error: 'Unknown reaction' };
      return {
        ok: true,
        match: {
          ...match,
          chatMessages: appendChatMessageIdempotent(match.chatMessages, {
            id: act.id || `lan-emoji-${now}`,
            kind: 'emoji',
            senderId: params.playerId,
            senderName,
            senderColor: color,
            text: reaction.labelEn,
            emoji: reaction.emoji,
            reactionId: reaction.id,
            createdAt: now,
          }),
        },
      };
    }
    case 'resign': {
      if (match.status !== 'playing') return { ok: false, error: 'Match ended' };
      const winner: Exclude<GameResult, '*'> = color === 'w' ? '0-1' : '1-0';
      return {
        ok: true,
        match: {
          ...match,
          status: 'ended',
          result: winner,
          reason: 'resignation',
          drawOfferFrom: null,
          chatMessages: appendChatMessageIdempotent(
            match.chatMessages,
            createSystemChatMessage('match_ended', { result: winner, reason: 'resignation' })
          ),
        },
      };
    }
    case 'abort': {
      if (match.status !== 'playing' || match.moves.length > 2) {
        return { ok: false, error: 'Cannot abort after 2 moves' };
      }
      return {
        ok: true,
        match: {
          ...match,
          status: 'ended',
          result: '1/2-1/2',
          reason: 'aborted',
          drawOfferFrom: null,
          chatMessages: appendChatMessageIdempotent(
            match.chatMessages,
            createSystemChatMessage('match_ended', { result: '1/2-1/2', reason: 'aborted' })
          ),
        },
      };
    }
    case 'timeout': {
      if (match.status !== 'playing') return { ok: false, error: 'Match ended' };
      const winner: Exclude<GameResult, '*'> = act.loser === 'w' ? '0-1' : '1-0';
      return {
        ok: true,
        match: {
          ...match,
          status: 'ended',
          result: winner,
          reason: 'timeout',
          whiteMs: act.loser === 'w' ? 0 : match.whiteMs,
          blackMs: act.loser === 'b' ? 0 : match.blackMs,
          drawOfferFrom: null,
          chatMessages: appendChatMessageIdempotent(
            match.chatMessages,
            createSystemChatMessage('match_ended', { result: winner, reason: 'timeout' })
          ),
        },
      };
    }
    case 'draw_offer': {
      if (match.status !== 'playing') return { ok: false, error: 'Match ended' };
      return {
        ok: true,
        match: { ...match, drawOfferFrom: color },
      };
    }
    case 'draw_response': {
      if (match.status !== 'playing') return { ok: false, error: 'Match ended' };
      if (!match.drawOfferFrom || match.drawOfferFrom === color) {
        return { ok: false, error: 'No incoming draw offer' };
      }
      if (act.accepted) {
        return {
          ok: true,
          match: {
            ...match,
            status: 'ended',
            result: '1/2-1/2',
            reason: 'draw_agreement',
            drawOfferFrom: null,
            chatMessages: appendChatMessageIdempotent(
              match.chatMessages,
              createSystemChatMessage('match_ended', {
                result: '1/2-1/2',
                reason: 'draw_agreement',
              })
            ),
          },
        };
      }
      return {
        ok: true,
        match: { ...match, drawOfferFrom: null },
      };
    }
    case 'rematch_request': {
      if (match.status !== 'ended') return { ok: false, error: 'Match still playing' };
      return {
        ok: true,
        match: { ...match, rematchFrom: color },
      };
    }
    case 'rematch_response': {
      if (match.status !== 'ended') return { ok: false, error: 'Match still playing' };
      if (!match.rematchFrom || match.rematchFrom === color) {
        return { ok: false, error: 'No incoming rematch request' };
      }
      if (!act.accepted) {
        return {
          ok: true,
          match: { ...match, rematchFrom: null },
        };
      }
      const nextMatch = buildLanMatchRoom({
        id: `lan-local-${match.hostCode}-${now}`,
        hostCode: match.hostCode,
        whitePlayerId: match.blackPlayerId,
        blackPlayerId: match.whitePlayerId,
        whiteName: match.blackName,
        blackName: match.whiteName,
        timeControlId: match.timeControlId,
        nowMs: now,
      });
      return {
        ok: true,
        match: { ...match, nextMatchId: nextMatch.id },
        rematchMatch: nextMatch,
      };
    }
  }
}

export function saveLocalStorageLanHost(
  params: {
    code: string;
    hostPeerId: string;
    hostName: string;
    timeControlId: TimeControlId;
    match?: LanMatchRoom | null;
    status?: 'hosting' | 'playing' | 'ended';
    nowMs?: number;
  },
  storage?: StorageLike | null
): LocalStorageLanRoom {
  const now = params.nowMs ?? Date.now();
  const code = normalizeLanHostCode(params.code) || params.code;
  const rooms = readAllRooms(storage, now);
  const entry: LocalStorageLanRoom = {
    code,
    hostPeerId: params.hostPeerId,
    hostName: params.hostName.trim().slice(0, 20) || 'Player 1',
    timeControlId: params.timeControlId,
    status: params.status ?? (params.match ? params.match.status : 'hosting'),
    match: params.match ?? null,
    createdAt: rooms[code]?.createdAt ?? now,
    updatedAt: now,
  };
  rooms[code] = entry;
  writeAllRooms(rooms, storage);
  return entry;
}

export function getLocalStorageLanRoom(
  rawCode: string,
  storage?: StorageLike | null,
  nowMs = Date.now()
): LocalStorageLanRoom | null {
  const code = normalizeLanHostCode(rawCode);
  if (!code) return null;
  const rooms = readAllRooms(storage, nowMs);
  return rooms[code] ?? null;
}

export function joinLocalStorageLanRoom(
  params: {
    rawCode: string;
    joinerPeerId: string;
    joinerName: string;
    nowMs?: number;
  },
  storage?: StorageLike | null
):
  | { ok: true; room: LocalStorageLanRoom; match: LanMatchRoom }
  | { ok: false; code: 'NOT_FOUND' | 'SAME_SESSION' | 'ALREADY_STARTED' } {
  const now = params.nowMs ?? Date.now();
  const code = normalizeLanHostCode(params.rawCode);
  if (!code) return { ok: false, code: 'NOT_FOUND' };
  const rooms = readAllRooms(storage, now);
  const existing = rooms[code];
  if (!existing) return { ok: false, code: 'NOT_FOUND' };
  if (existing.hostPeerId === params.joinerPeerId) {
    return { ok: false, code: 'SAME_SESSION' };
  }
  if (existing.status !== 'hosting') {
    return { ok: false, code: 'ALREADY_STARTED' };
  }

  const match = buildLanMatchRoom({
    hostCode: code,
    whitePlayerId: existing.hostPeerId,
    blackPlayerId: params.joinerPeerId,
    whiteName: existing.hostName,
    blackName: params.joinerName,
    timeControlId: existing.timeControlId,
    nowMs: now,
  });

  const updated: LocalStorageLanRoom = {
    ...existing,
    status: 'playing',
    match,
    updatedAt: now,
  };
  rooms[code] = updated;
  writeAllRooms(rooms, storage);
  return { ok: true, room: updated, match };
}

export function updateLocalStorageLanRoomMatch(
  rawCode: string,
  match: LanMatchRoom,
  storage?: StorageLike | null,
  nowMs = Date.now()
): void {
  const code = normalizeLanHostCode(rawCode);
  if (!code) return;
  const rooms = readAllRooms(storage, nowMs);
  const existing = rooms[code];
  rooms[code] = {
    code,
    hostPeerId: existing?.hostPeerId ?? match.whitePlayerId,
    hostName: existing?.hostName ?? match.whiteName,
    timeControlId: match.timeControlId,
    status: match.status,
    match,
    createdAt: existing?.createdAt ?? match.createdAt,
    updatedAt: nowMs,
  };
  writeAllRooms(rooms, storage);
}

export function applyLocalStorageLanMove(
  params: {
    rawCode: string;
    playerId: string;
    from: Square;
    to: Square;
    promotion?: 'q' | 'r' | 'b' | 'n';
    nowMs?: number;
  },
  storage?: StorageLike | null
): { ok: true; match: LanMatchRoom } | { ok: false; error: string } {
  const now = params.nowMs ?? Date.now();
  const room = getLocalStorageLanRoom(params.rawCode, storage, now);
  if (!room?.match) return { ok: false, error: 'Room match not found' };
  const outcome = applyLanMatchMovePure(room.match, {
    playerId: params.playerId,
    from: params.from,
    to: params.to,
    promotion: params.promotion,
    nowMs: now,
  });
  if (!outcome.ok) return outcome;
  updateLocalStorageLanRoomMatch(room.code, outcome.match, storage, now);
  return { ok: true, match: outcome.match };
}

export function applyLocalStorageLanAction(
  params: {
    rawCode: string;
    playerId: string;
    action: LanRelayAction;
    nowMs?: number;
  },
  storage?: StorageLike | null
):
  | { ok: true; match: LanMatchRoom; rematchMatch?: LanMatchRoom }
  | { ok: false; error: string } {
  const now = params.nowMs ?? Date.now();
  const room = getLocalStorageLanRoom(params.rawCode, storage, now);
  if (!room?.match) return { ok: false, error: 'Room match not found' };
  const outcome = applyLanMatchActionPure(room.match, {
    playerId: params.playerId,
    action: params.action,
    nowMs: now,
  });
  if (!outcome.ok) return outcome;
  const activeToPersist = outcome.rematchMatch ?? outcome.match;
  updateLocalStorageLanRoomMatch(room.code, activeToPersist, storage, now);
  return outcome;
}

export function removeLocalStorageLanRoom(
  rawCode: string,
  actorPeerId?: string,
  storage?: StorageLike | null,
  nowMs = Date.now()
): void {
  const code = normalizeLanHostCode(rawCode);
  if (!code) return;
  const rooms = readAllRooms(storage, nowMs);
  const existing = rooms[code];
  if (!existing) return;
  if (actorPeerId && existing.hostPeerId !== actorPeerId) return;
  delete rooms[code];
  writeAllRooms(rooms, storage);
}

export function listLocalStorageLanHosts(
  ownPeerId?: string,
  storage?: StorageLike | null,
  nowMs = Date.now()
): LocalStorageLanRoom[] {
  const rooms = readAllRooms(storage, nowMs);
  return Object.values(rooms)
    .filter((r) => r.status === 'hosting' && (!ownPeerId || r.hostPeerId !== ownPeerId))
    .sort((a, b) => b.createdAt - a.createdAt);
}

/**
 * Prevents stale polling/WS frames from overwriting newer optimistic moves
 * while still accepting end-of-game, chat, draw/rematch, or rematch transitions.
 */
export function shouldAcceptIncomingMatchState(params: {
  currentMatchId: string | null;
  currentMovesCount: number;
  currentStatus: 'setup' | 'pairing' | 'playing' | 'ended';
  currentChatCount: number;
  currentHasDrawOffer: boolean;
  currentHasRematch: boolean;
  incomingMatch: Pick<
    LanMatchRoom,
    'id' | 'moves' | 'status' | 'chatMessages' | 'drawOfferFrom' | 'rematchFrom' | 'nextMatchId'
  >;
  localColor: PlayerColor;
  pendingOptimisticPly?: number | null;
  pendingOptimisticAgeMs?: number;
}): boolean {
  const { incomingMatch } = params;
  if (!params.currentMatchId || params.currentMatchId !== incomingMatch.id) {
    return true;
  }
  if (incomingMatch.nextMatchId && incomingMatch.nextMatchId !== incomingMatch.id) {
    return true;
  }
  if (incomingMatch.status === 'ended' && params.currentStatus !== 'ended') {
    return true;
  }

  const incomingMoves = incomingMatch.moves.length;
  const pendingGuardActive =
    params.pendingOptimisticPly !== null &&
    params.pendingOptimisticPly !== undefined &&
    (params.pendingOptimisticAgeMs ?? 0) < 5000;

  if (incomingMoves < params.currentMovesCount) {
    // Reject stale snapshot behind our local move
    if (pendingGuardActive || params.currentMovesCount > 0) {
      return false;
    }
  }

  if (incomingMoves > params.currentMovesCount) {
    return true;
  }

  // Same move count: accept only if chat, draw offer, rematch state, or status updated
  const incomingHasDraw = Boolean(incomingMatch.drawOfferFrom);
  const incomingHasRematch = Boolean(incomingMatch.rematchFrom);
  if (incomingMatch.chatMessages.length > params.currentChatCount) return true;
  if (incomingHasDraw !== params.currentHasDrawOffer) return true;
  if (incomingHasRematch !== params.currentHasRematch) return true;
  if (incomingMatch.status !== params.currentStatus) return true;

  return false;
}
