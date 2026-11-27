import { Chess, type Move, type Square } from 'chess.js';
import { z } from 'zod';
import { getBoardStatus } from './rules';
import type { GameResultReason } from '../../types/chess';

export const ENDGAMES_PROGRESS_STORAGE_KEY = 'cb_endgames_v1';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const completedIdsSchema = z.array(z.string().min(1));

function getStorage(override?: StorageLike | null): StorageLike | null {
  if (override !== undefined) return override;
  if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
    return window.localStorage;
  }
  return null;
}

export function readCompletedEndgameIds(storageOverride?: StorageLike | null): string[] {
  const storage = getStorage(storageOverride);
  if (!storage) return [];
  try {
    const raw = storage.getItem(ENDGAMES_PROGRESS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = completedIdsSchema.safeParse(JSON.parse(raw));
    return parsed.success ? Array.from(new Set(parsed.data)) : [];
  } catch {
    return [];
  }
}

export function markEndgameCompleted(
  scenarioId: string,
  storageOverride?: StorageLike | null
): { ids: string[]; newlyCompleted: boolean } {
  const storage = getStorage(storageOverride);
  const current = readCompletedEndgameIds(storage);
  if (current.includes(scenarioId)) {
    return { ids: current, newlyCompleted: false };
  }
  const next = [...current, scenarioId];
  if (storage) {
    try {
      storage.setItem(ENDGAMES_PROGRESS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore quota issues
    }
  }
  return { ids: next, newlyCompleted: true };
}

export interface EndgameOutcomeState {
  status: 'playing' | 'won' | 'draw' | 'lost';
  reason: GameResultReason | null;
}

export function evaluateEndgameOutcome(fen: string): EndgameOutcomeState {
  const boardStatus = getBoardStatus(fen);
  if (!boardStatus.isGameOver) {
    return { status: 'playing', reason: null };
  }
  if (boardStatus.reason === 'checkmate') {
    // Player is always White in Endgame scenarios
    return {
      status: boardStatus.turn === 'b' ? 'won' : 'lost',
      reason: 'checkmate',
    };
  }
  return {
    status: 'draw',
    reason: boardStatus.reason,
  };
}

const PIECE_VALUES: Record<string, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 0,
};

function evaluatePositionForWhite(chess: Chess): number {
  if (chess.isCheckmate()) {
    return chess.turn() === 'b' ? 50000 : -50000;
  }
  if (chess.isDraw()) {
    return 0;
  }

  let score = 0;
  let blackKingSq: Square | null = null;
  let whiteKingSq: Square | null = null;
  const board = chess.board();

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = board[r][c];
      if (!piece) continue;
      if (piece.type === 'k') {
        if (piece.color === 'b') blackKingSq = piece.square;
        else whiteKingSq = piece.square;
        continue;
      }
      const val = PIECE_VALUES[piece.type] ?? 0;
      score += piece.color === 'w' ? val : -val;
      if (piece.type === 'p' && piece.color === 'w') {
        // Reward pawn advancement
        score += (7 - r) * 18;
      }
    }
  }

  if (blackKingSq) {
    const fileDistCenter = Math.abs(blackKingSq.charCodeAt(0) - 97 - 3.5);
    const rankDistCenter = Math.abs(Number(blackKingSq[1]) - 4.5);
    // White wants Black's King pushed to the edge/corner; Black prefers center
    score += (fileDistCenter + rankDistCenter) * 14;
  }

  if (whiteKingSq && blackKingSq) {
    const dist =
      Math.abs(whiteKingSq.charCodeAt(0) - blackKingSq.charCodeAt(0)) +
      Math.abs(Number(whiteKingSq[1]) - Number(blackKingSq[1]));
    // White wants Kings closer to assist checkmate
    score += (14 - dist) * 6;
  }

  return score;
}

function orderMoves(moves: Move[]): Move[] {
  return [...moves].sort((a, b) => {
    const scoreA =
      (a.san.includes('#') ? 1000 : 0) +
      (a.san.includes('+') ? 200 : 0) +
      (a.captured ? 100 : 0) +
      (a.promotion ? 80 : 0);
    const scoreB =
      (b.san.includes('#') ? 1000 : 0) +
      (b.san.includes('+') ? 200 : 0) +
      (b.captured ? 100 : 0) +
      (b.promotion ? 80 : 0);
    return scoreB - scoreA;
  });
}

function alphaBeta(
  chess: Chess,
  depth: number,
  alpha: number,
  beta: number,
  maximizingWhite: boolean
): number {
  if (depth === 0 || chess.isGameOver()) {
    const base = evaluatePositionForWhite(chess);
    // Prefer faster checkmates
    if (base > 40000) return base + depth * 100;
    if (base < -40000) return base - depth * 100;
    return base;
  }

  const moves = orderMoves(chess.moves({ verbose: true }));
  if (maximizingWhite) {
    let value = -Infinity;
    for (const m of moves) {
      chess.move(m);
      value = Math.max(value, alphaBeta(chess, depth - 1, alpha, beta, false));
      chess.undo();
      alpha = Math.max(alpha, value);
      if (alpha >= beta) break;
    }
    return value;
  } else {
    let value = Infinity;
    for (const m of moves) {
      chess.move(m);
      value = Math.min(value, alphaBeta(chess, depth - 1, alpha, beta, true));
      chess.undo();
      beta = Math.min(beta, value);
      if (alpha >= beta) break;
    }
    return value;
  }
}

/**
 * Picks a solid defensive move for Black (or strong attacking hint for White)
 * using synchronous 2-ply search so offline endgame practice works reliably everywhere.
 */
export function pickEndgameBestMove(fen: string, depth = 2): Move | null {
  const chess = new Chess(fen);
  const moves = orderMoves(chess.moves({ verbose: true }));
  if (moves.length === 0) return null;

  const isWhiteTurn = chess.turn() === 'w';
  let bestMove = moves[0];
  let bestScore = isWhiteTurn ? -Infinity : Infinity;

  for (const m of moves) {
    chess.move(m);
    const score = alphaBeta(chess, Math.max(0, depth - 1), -Infinity, Infinity, !isWhiteTurn);
    chess.undo();

    if (isWhiteTurn) {
      if (score > bestScore) {
        bestScore = score;
        bestMove = m;
      }
    } else {
      if (score < bestScore) {
        bestScore = score;
        bestMove = m;
      }
    }
  }

  return bestMove;
}
