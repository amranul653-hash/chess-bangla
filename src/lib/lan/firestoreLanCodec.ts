import type { Square } from 'chess.js';
import type { GameResult, GameResultReason, MoveRecord, TimeControlId } from '../../types/chess';
import type { MatchChatMessage } from '../chat/matchChat';
import type { LanMatchRoom } from '../server/lanStore';

export interface FirestoreLanRoomDoc {
  code: string;
  id: string;
  whiteUserId: string;
  blackUserId: string;
  whitePeerId: string;
  blackPeerId: string;
  whiteName: string;
  blackName: string;
  timeControlId: TimeControlId;
  status: 'hosting' | 'playing' | 'ended';
  result: GameResult;
  reason: string;
  fen: string;
  moves: MoveRecord[];
  lastMoveFrom: string;
  lastMoveTo: string;
  whiteMs: number;
  blackMs: number;
  lastMoveAt: number;
  drawOfferFrom: '' | 'w' | 'b';
  rematchFrom: '' | 'w' | 'b';
  chatMessages: MatchChatMessage[];
  createdAt?: { toMillis?: () => number };
  updatedAt?: { toMillis?: () => number };
}

export function sanitizeMovesForFirestore(moves: MoveRecord[]): MoveRecord[] {
  return moves.slice(-500).map((mv) => {
    const clean: Record<string, unknown> = {
      ply: mv.ply,
      san: mv.san,
      from: mv.from,
      to: mv.to,
      color: mv.color,
      piece: mv.piece || 'p',
      fenAfter: mv.fenAfter,
      timestamp: mv.timestamp,
    };
    if (mv.captured !== undefined) clean.captured = mv.captured;
    if (mv.promotion !== undefined) clean.promotion = mv.promotion;
    return clean as unknown as MoveRecord;
  });
}

export function sanitizeChatMessagesForFirestore(messages: MatchChatMessage[]): MatchChatMessage[] {
  return messages.slice(-100).map((m) => {
    const clean: Record<string, unknown> = {
      id: m.id,
      kind: m.kind,
      senderId: m.senderId,
      senderName: m.senderName,
      text: m.text,
      createdAt: m.createdAt,
    };
    if (m.senderColor !== undefined) clean.senderColor = m.senderColor;
    if (m.emoji !== undefined) clean.emoji = m.emoji;
    if (m.reactionId !== undefined) clean.reactionId = m.reactionId;
    if (m.systemEvent !== undefined) clean.systemEvent = m.systemEvent;
    if (m.systemMeta !== undefined) {
      const meta: Record<string, unknown> = {};
      if (m.systemMeta.whiteName !== undefined) meta.whiteName = m.systemMeta.whiteName;
      if (m.systemMeta.blackName !== undefined) meta.blackName = m.systemMeta.blackName;
      if (m.systemMeta.playerName !== undefined) meta.playerName = m.systemMeta.playerName;
      if (m.systemMeta.checkTurn !== undefined) meta.checkTurn = m.systemMeta.checkTurn;
      if (m.systemMeta.result !== undefined) meta.result = m.systemMeta.result;
      if (m.systemMeta.reason !== undefined) meta.reason = m.systemMeta.reason;
      clean.systemMeta = meta;
    }
    return clean as unknown as MatchChatMessage;
  });
}

export function firestoreDocToLanMatchRoom(data: FirestoreLanRoomDoc): LanMatchRoom {
  return {
    id: data.id,
    hostCode: data.code,
    whitePlayerId: data.whitePeerId,
    blackPlayerId: data.blackPeerId,
    whiteName: data.whiteName,
    blackName: data.blackName || 'Player 2',
    timeControlId: data.timeControlId,
    status: data.status === 'ended' ? 'ended' : 'playing',
    result: data.result,
    reason: data.reason ? (data.reason as GameResultReason) : null,
    fen: data.fen,
    moves: data.moves ?? [],
    lastMove:
      data.lastMoveFrom && data.lastMoveTo
        ? { from: data.lastMoveFrom as Square, to: data.lastMoveTo as Square }
        : null,
    whiteMs: data.whiteMs < 0 ? null : data.whiteMs,
    blackMs: data.blackMs < 0 ? null : data.blackMs,
    lastMoveAt: data.lastMoveAt,
    drawOfferFrom: data.drawOfferFrom || null,
    rematchFrom: data.rematchFrom || null,
    chatMessages: data.chatMessages ?? [],
    createdAt: data.createdAt?.toMillis?.() ?? data.lastMoveAt,
  };
}
