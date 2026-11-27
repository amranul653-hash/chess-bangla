import { Chess, type Move } from 'chess.js';

const CENTER_SQUARES = new Set(['d4', 'e4', 'd5', 'e5']);
const EXTENDED_CENTER = new Set(['c3', 'd3', 'e3', 'f3', 'c4', 'f4', 'c5', 'f5', 'c6', 'd6', 'e6', 'f6']);
const PIECE_VALUE: Record<string, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 0,
};

function scoreHeuristicMove(chess: Chess, move: Move): number {
  let score = 0;
  if (move.san.includes('#')) return 100000;
  if (move.san.includes('+')) score += 160;
  if (move.captured) {
    const gain = (PIECE_VALUE[move.captured] ?? 100) - (PIECE_VALUE[move.piece] ?? 100) * 0.2;
    score += 220 + gain;
  }
  if (move.promotion) score += 750;
  if (move.san === 'O-O' || move.san === 'O-O-O') score += 140;

  if (CENTER_SQUARES.has(move.to)) score += 95;
  else if (EXTENDED_CENTER.has(move.to)) score += 55;

  // Encourage developing Knights and Bishops off the back rank
  if ((move.piece === 'n' || move.piece === 'b') && (move.from[1] === '1' || move.from[1] === '8')) {
    score += 75;
    if (move.to[0] === 'a' || move.to[0] === 'h') score -= 45;
  }

  // Discourage pointless rook-pawn pushes early
  if (move.piece === 'p' && (move.from[0] === 'a' || move.from[0] === 'h')) {
    score -= 40;
  }

  // Quick 1-ply safety check: penalize moving a piece onto a square where opponent captures it for free
  chess.move(move);
  const replies = chess.moves({ verbose: true });
  let maxCaptureLoss = 0;
  for (const r of replies) {
    if (r.to === move.to && r.captured) {
      maxCaptureLoss = Math.max(maxCaptureLoss, PIECE_VALUE[r.captured] ?? 0);
    }
  }
  chess.undo();
  score -= maxCaptureLoss * 0.7;

  return score;
}

export function pickSmartMoveHint(fen: string): Move | null {
  try {
    const chess = new Chess(fen);
    const legalMoves = chess.moves({ verbose: true });
    if (legalMoves.length === 0) return null;

    let best = legalMoves[0];
    let bestScore = -Infinity;
    for (const move of legalMoves) {
      const s = scoreHeuristicMove(chess, move);
      if (s > bestScore) {
        bestScore = s;
        best = move;
      }
    }
    return best;
  } catch {
    return null;
  }
}
