import { Chess, type Move, type PieceSymbol } from 'chess.js';
import type { ComputerDifficulty } from '../../../types/chess';
import type { EngineRequest, EngineResponse } from './protocol';

const ENGINE_VERSION = 'ChessBangla-AlphaBeta-1.0';

const PIECE_VALUE: Record<PieceSymbol, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000,
};

// Piece-square tables (from White's rank 8 -> rank 1 perspective)
const PAWN_PST = [
  0, 0, 0, 0, 0, 0, 0, 0,
  50, 50, 50, 50, 50, 50, 50, 50,
  10, 10, 20, 30, 30, 20, 10, 10,
  5, 5, 10, 25, 25, 10, 5, 5,
  0, 0, 0, 20, 20, 0, 0, 0,
  5, -5, -10, 0, 0, -10, -5, 5,
  5, 10, 10, -20, -20, 10, 10, 5,
  0, 0, 0, 0, 0, 0, 0, 0,
];

const KNIGHT_PST = [
  -50, -40, -30, -30, -30, -30, -40, -50,
  -40, -20, 0, 0, 0, 0, -20, -40,
  -30, 0, 10, 15, 15, 10, 0, -30,
  -30, 5, 15, 20, 20, 15, 5, -30,
  -30, 0, 15, 20, 20, 15, 0, -30,
  -30, 5, 10, 15, 15, 10, 5, -30,
  -40, -20, 0, 5, 5, 0, -20, -40,
  -50, -40, -30, -30, -30, -30, -40, -50,
];

const BISHOP_PST = [
  -20, -10, -10, -10, -10, -10, -10, -20,
  -10, 0, 0, 0, 0, 0, 0, -10,
  -10, 0, 5, 10, 10, 5, 0, -10,
  -10, 5, 5, 10, 10, 5, 5, -10,
  -10, 0, 10, 10, 10, 10, 0, -10,
  -10, 10, 10, 10, 10, 10, 10, -10,
  -10, 5, 0, 0, 0, 0, 5, -10,
  -20, -10, -10, -10, -10, -10, -10, -20,
];

const ROOK_PST = [
  0, 0, 0, 0, 0, 0, 0, 0,
  5, 10, 10, 10, 10, 10, 10, 5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  0, 0, 0, 5, 5, 0, 0, 0,
];

const QUEEN_PST = [
  -20, -10, -10, -5, -5, -10, -10, -20,
  -10, 0, 0, 0, 0, 0, 0, -10,
  -10, 0, 5, 5, 5, 5, 0, -10,
  -5, 0, 5, 5, 5, 5, 0, -5,
  0, 0, 5, 5, 5, 5, 0, -5,
  -10, 5, 5, 5, 5, 5, 0, -10,
  -10, 0, 5, 0, 0, 0, 0, -10,
  -20, -10, -10, -5, -5, -10, -10, -20,
];

const KING_MID_PST = [
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -20, -30, -30, -40, -40, -30, -30, -20,
  -10, -20, -20, -20, -20, -20, -20, -10,
  20, 20, 0, 0, 0, 0, 20, 20,
  20, 30, 10, 0, 0, 10, 30, 20,
];

function getPst(piece: PieceSymbol, row: number, col: number, color: 'w' | 'b'): number {
  const r = color === 'w' ? row : 7 - row;
  const idx = r * 8 + col;
  switch (piece) {
    case 'p':
      return PAWN_PST[idx];
    case 'n':
      return KNIGHT_PST[idx];
    case 'b':
      return BISHOP_PST[idx];
    case 'r':
      return ROOK_PST[idx];
    case 'q':
      return QUEEN_PST[idx];
    case 'k':
      return KING_MID_PST[idx];
  }
}

function evaluateBoardWhite(chess: Chess): number {
  if (chess.isCheckmate()) {
    return chess.turn() === 'w' ? -99999 : 99999;
  }
  if (chess.isDraw() || chess.isStalemate() || chess.isThreefoldRepetition() || chess.isInsufficientMaterial()) {
    return 0;
  }

  let score = 0;
  const board = chess.board();
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const sq = board[r][c];
      if (!sq) continue;
      const val = PIECE_VALUE[sq.type] + getPst(sq.type, r, c, sq.color);
      score += sq.color === 'w' ? val : -val;
    }
  }
  return score;
}

function scoreMoveOrder(move: Move): number {
  let score = 0;
  if (move.captured) {
    score += 10 * PIECE_VALUE[move.captured] - PIECE_VALUE[move.piece];
  }
  if (move.promotion) {
    score += PIECE_VALUE[move.promotion];
  }
  if (move.san.includes('+')) {
    score += 45;
  }
  return score;
}

function orderMoves(moves: Move[]): Move[] {
  return moves.sort((a, b) => scoreMoveOrder(b) - scoreMoveOrder(a));
}

function quiescence(chess: Chess, alpha: number, beta: number, maximizing: boolean, depthLeft: number): number {
  const standPat = evaluateBoardWhite(chess);
  if (depthLeft <= 0) return standPat;

  if (maximizing) {
    if (standPat >= beta) return beta;
    if (alpha < standPat) alpha = standPat;
    const captures = orderMoves((chess.moves({ verbose: true }) as Move[]).filter((m) => m.captured));
    for (const m of captures) {
      chess.move(m);
      const score = quiescence(chess, alpha, beta, false, depthLeft - 1);
      chess.undo();
      if (score >= beta) return beta;
      if (score > alpha) alpha = score;
    }
    return alpha;
  } else {
    if (standPat <= alpha) return alpha;
    if (beta > standPat) beta = standPat;
    const captures = orderMoves((chess.moves({ verbose: true }) as Move[]).filter((m) => m.captured));
    for (const m of captures) {
      chess.move(m);
      const score = quiescence(chess, alpha, beta, true, depthLeft - 1);
      chess.undo();
      if (score <= alpha) return alpha;
      if (score < beta) beta = score;
    }
    return beta;
  }
}

function minimax(
  chess: Chess,
  depth: number,
  alpha: number,
  beta: number,
  maximizing: boolean,
  deadlineMs: number,
  qDepth = 2
): number {
  if (chess.isGameOver()) {
    const evalVal = evaluateBoardWhite(chess);
    if (evalVal > 90000) return evalVal + depth;
    if (evalVal < -90000) return evalVal - depth;
    return 0;
  }
  if (depth <= 0 || Date.now() >= deadlineMs) {
    return quiescence(chess, alpha, beta, maximizing, qDepth);
  }

  const moves = orderMoves(chess.moves({ verbose: true }) as Move[]);

  if (maximizing) {
    let maxEval = -Infinity;
    for (const m of moves) {
      chess.move(m);
      const ev = minimax(chess, depth - 1, alpha, beta, false, deadlineMs, qDepth);
      chess.undo();
      if (ev > maxEval) maxEval = ev;
      if (ev > alpha) alpha = ev;
      if (beta <= alpha) break;
    }
    return maxEval;
  } else {
    let minEval = Infinity;
    for (const m of moves) {
      chess.move(m);
      const ev = minimax(chess, depth - 1, alpha, beta, true, deadlineMs, qDepth);
      chess.undo();
      if (ev < minEval) minEval = ev;
      if (ev < beta) beta = ev;
      if (beta <= alpha) break;
    }
    return minEval;
  }
}

function searchBestMove(
  fen: string,
  depth: number,
  difficulty?: ComputerDifficulty
): { move: Move; evalCp: number; onlyLegal: boolean } | null {
  const chess = new Chess(fen);
  const legal = orderMoves(chess.moves({ verbose: true }) as Move[]);
  if (legal.length === 0) return null;
  if (legal.length === 1) {
    chess.move(legal[0]);
    const evalCp = evaluateBoardWhite(chess);
    return { move: legal[0], evalCp, onlyLegal: true };
  }

  const maximizing = chess.turn() === 'w';
  const scored: Array<{ move: Move; score: number }> = [];
  const deadlineMs = Date.now() + (depth >= 4 ? 1300 : 800);
  const qDepth = depth >= 4 ? 1 : 2;

  for (const m of legal) {
    chess.move(m);
    const score = minimax(
      chess,
      Math.max(0, depth - 1),
      -Infinity,
      Infinity,
      !maximizing,
      deadlineMs,
      qDepth
    );
    chess.undo();
    scored.push({ move: m, score });
  }

  scored.sort((a, b) => (maximizing ? b.score - a.score : a.score - b.score));

  // Easy mode introduces gentle human-like variety among top candidates
  let chosen = scored[0];
  if (difficulty === 'easy' && scored.length > 1) {
    const poolSize = Math.min(3, scored.length);
    const pick = Math.floor(Math.random() * poolSize);
    chosen = scored[pick];
  }

  return {
    move: chosen.move,
    evalCp: chosen.score,
    onlyLegal: false,
  };
}

let cancelledIds = new Set<string>();

self.onmessage = (event: MessageEvent<EngineRequest>) => {
  const msg = event.data;
  if (msg.type === 'CANCEL') {
    if (msg.requestId) cancelledIds.add(msg.requestId);
    return;
  }

  if (cancelledIds.has(msg.requestId)) {
    cancelledIds.delete(msg.requestId);
    return;
  }

  try {
    if (msg.type === 'BEST_MOVE') {
      const depth =
        msg.difficulty === 'easy'
          ? 1
          : msg.difficulty === 'medium'
          ? 2
          : msg.difficulty === 'expert'
          ? 4
          : 3;
      const result = searchBestMove(msg.fen, depth, msg.difficulty);
      if (!result) {
        const err: EngineResponse = {
          type: 'ERROR',
          requestId: msg.requestId,
          message: 'No legal moves available',
        };
        self.postMessage(err);
        return;
      }
      const res: EngineResponse = {
        type: 'BEST_MOVE_RESULT',
        requestId: msg.requestId,
        from: result.move.from,
        to: result.move.to,
        promotion: result.move.promotion as 'q' | 'r' | 'b' | 'n' | undefined,
        san: result.move.san,
        evalCp: result.evalCp,
      };
      self.postMessage(res);
    } else if (msg.type === 'EVALUATE_POSITION') {
      const result = searchBestMove(msg.fen, Math.min(3, Math.max(1, msg.depth)));
      const res: EngineResponse = {
        type: 'EVALUATION_RESULT',
        requestId: msg.requestId,
        evalCp: result ? result.evalCp : 0,
        bestMoveSan: result?.move.san,
        onlyLegalMove: result?.onlyLegal ?? false,
      };
      self.postMessage(res);
    }
  } catch (err) {
    const res: EngineResponse = {
      type: 'ERROR',
      requestId: msg.requestId,
      message: err instanceof Error ? err.message : 'Engine failure',
    };
    self.postMessage(res);
  }
};

const readyMsg: EngineResponse = { type: 'READY', engineVersion: ENGINE_VERSION };
self.postMessage(readyMsg);
