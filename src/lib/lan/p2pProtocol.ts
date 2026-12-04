import { Chess, type Square } from 'chess.js';
import { tryMakeMove, type BoardStatusInfo } from '../chess/rules';
import type { LanMessage } from './lan-message-schema';
import type { MoveRecord, PlayerColor } from '../../types/chess';

export interface P2pSessionSnapshot {
  status: 'setup' | 'pairing' | 'playing' | 'ended';
  role: 'host' | 'guest' | null;
  localColor: PlayerColor;
  fen: string;
  moves: MoveRecord[];
}

export type LocalP2pMoveOutcome =
  | { ok: false; reason: 'not_playing' | 'not_your_turn' | 'illegal_move' }
  | {
      ok: true;
      nextFen: string;
      record: MoveRecord;
      status: BoardStatusInfo;
      outgoingPayload: {
        type: 'move';
        ply: number;
        from: Square;
        to: Square;
        promotion?: 'q' | 'r' | 'b' | 'n';
        san: string;
        fenAfter: string;
        whiteMs: number | null;
        blackMs: number | null;
      };
    };

export type IncomingP2pMoveOutcome =
  | {
      ok: false;
      reason: 'not_playing' | 'not_opponent_turn' | 'ply_mismatch' | 'illegal_move';
    }
  | {
      ok: true;
      expectedTurn: PlayerColor;
      nextFen: string;
      record: MoveRecord;
      status: BoardStatusInfo;
    };

/**
 * Pure local move execution for direct P2P transports (Bluetooth RFCOMM / WebRTC),
 * guaranteeing strictly sequential 1-based ply numbers across full multi-move games.
 */
export function executeLocalP2pMove(
  snapshot: P2pSessionSnapshot,
  params: {
    from: Square;
    to: Square;
    promotion?: 'q' | 'r' | 'b' | 'n';
    whiteMs: number | null;
    blackMs: number | null;
  }
): LocalP2pMoveOutcome {
  if (snapshot.status !== 'playing') {
    return { ok: false, reason: 'not_playing' };
  }
  const chess = new Chess(snapshot.fen);
  if (chess.turn() !== snapshot.localColor) {
    return { ok: false, reason: 'not_your_turn' };
  }

  const nextPly = snapshot.moves.length + 1;
  const outcome = tryMakeMove(
    snapshot.fen,
    params.from,
    params.to,
    params.promotion,
    nextPly
  );
  if (!outcome.valid || !outcome.record) {
    return { ok: false, reason: 'illegal_move' };
  }

  return {
    ok: true,
    nextFen: outcome.nextFen,
    record: outcome.record,
    status: outcome.status,
    outgoingPayload: {
      type: 'move',
      ply: outcome.record.ply,
      from: params.from,
      to: params.to,
      promotion: params.promotion,
      san: outcome.record.san,
      fenAfter: outcome.nextFen,
      whiteMs: params.whiteMs,
      blackMs: params.blackMs,
    },
  };
}

/**
 * Pure incoming move validation/application for direct P2P transports (Bluetooth / WebRTC).
 */
export function applyIncomingP2pMove(
  snapshot: P2pSessionSnapshot,
  msg: Extract<LanMessage, { type: 'move' }>
): IncomingP2pMoveOutcome {
  if (snapshot.status !== 'playing') {
    return { ok: false, reason: 'not_playing' };
  }
  const chess = new Chess(snapshot.fen);
  const expectedTurn = chess.turn();
  if (expectedTurn === snapshot.localColor) {
    return { ok: false, reason: 'not_opponent_turn' };
  }
  const expectedPly = snapshot.moves.length + 1;
  if (msg.ply !== expectedPly) {
    return { ok: false, reason: 'ply_mismatch' };
  }

  const outcome = tryMakeMove(
    snapshot.fen,
    msg.from as Square,
    msg.to as Square,
    msg.promotion,
    expectedPly
  );
  if (!outcome.valid || !outcome.record) {
    return { ok: false, reason: 'illegal_move' };
  }

  return {
    ok: true,
    expectedTurn,
    nextFen: outcome.nextFen,
    record: outcome.record,
    status: outcome.status,
  };
}
