import { Chess, type Move, type PieceSymbol, type Square } from 'chess.js';
import type { GameResult, GameResultReason, MoveRecord, PlayerColor } from '../../types/chess';

export interface LegalTarget {
  square: Square;
  isCapture: boolean;
  isPromotion: boolean;
  san: string;
}

export interface BoardStatusInfo {
  turn: PlayerColor;
  inCheck: boolean;
  checkedKingSquare: Square | null;
  isGameOver: boolean;
  result: GameResult;
  reason: GameResultReason | null;
}

const PIECE_VALUES: Record<PieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

export function createChess(fen?: string): Chess {
  return fen ? new Chess(fen) : new Chess();
}

export function getLegalMovesForSquare(fen: string, square: Square): LegalTarget[] {
  const chess = new Chess(fen);
  const moves = chess.moves({ square, verbose: true }) as Move[];
  const byTarget = new Map<Square, LegalTarget>();

  for (const m of moves) {
    const existing = byTarget.get(m.to);
    const isCapture = Boolean(m.captured) || m.isEnPassant();
    const isPromotion = Boolean(m.promotion);
    if (!existing) {
      byTarget.set(m.to, {
        square: m.to,
        isCapture,
        isPromotion,
        san: m.san,
      });
    }
  }
  return Array.from(byTarget.values());
}

export function isPromotionMove(fen: string, from: Square, to: Square): boolean {
  const chess = new Chess(fen);
  const moves = chess.moves({ square: from, verbose: true }) as Move[];
  return moves.some((m) => m.to === to && Boolean(m.promotion));
}

export function tryMakeMove(
  fen: string,
  from: Square,
  to: Square,
  promotion?: 'q' | 'r' | 'b' | 'n',
  plyOverride?: number
): {
  valid: boolean;
  nextFen: string;
  move?: Move;
  record?: MoveRecord;
  status: BoardStatusInfo;
} {
  const chess = new Chess(fen);
  const moverColor = chess.turn();
  const moveNumberBefore = chess.moveNumber();
  try {
    const move = chess.move({ from, to, promotion });
    if (!move) {
      return { valid: false, nextFen: fen, status: getBoardStatus(fen) };
    }
    const nextFen = chess.fen();
    const computedPly = Math.max(
      1,
      (moveNumberBefore - 1) * 2 + (moverColor === 'w' ? 1 : 2)
    );
    const ply =
      typeof plyOverride === 'number' && Number.isInteger(plyOverride) && plyOverride > 0
        ? plyOverride
        : computedPly;
    const record: MoveRecord = {
      ply,
      san: move.san,
      from: move.from,
      to: move.to,
      color: move.color,
      piece: move.piece,
      captured: move.captured,
      promotion: move.promotion,
      fenAfter: nextFen,
      timestamp: Date.now(),
    };
    return {
      valid: true,
      nextFen,
      move,
      record,
      status: getBoardStatus(nextFen),
    };
  } catch {
    return { valid: false, nextFen: fen, status: getBoardStatus(fen) };
  }
}

export function findKingSquare(chess: Chess, color: PlayerColor): Square | null {
  const board = chess.board();
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = board[r][c];
      if (piece && piece.type === 'k' && piece.color === color) {
        return piece.square;
      }
    }
  }
  return null;
}

export function getBoardStatus(fen: string): BoardStatusInfo {
  const chess = new Chess(fen);
  const turn = chess.turn();
  const inCheck = chess.inCheck();
  const checkedKingSquare = inCheck ? findKingSquare(chess, turn) : null;

  if (!chess.isGameOver()) {
    return {
      turn,
      inCheck,
      checkedKingSquare,
      isGameOver: false,
      result: '*',
      reason: null,
    };
  }

  if (chess.isCheckmate()) {
    return {
      turn,
      inCheck: true,
      checkedKingSquare,
      isGameOver: true,
      result: turn === 'w' ? '0-1' : '1-0',
      reason: 'checkmate',
    };
  }

  if (chess.isStalemate()) {
    return {
      turn,
      inCheck: false,
      checkedKingSquare: null,
      isGameOver: true,
      result: '1/2-1/2',
      reason: 'stalemate',
    };
  }

  if (chess.isInsufficientMaterial()) {
    return {
      turn,
      inCheck: false,
      checkedKingSquare: null,
      isGameOver: true,
      result: '1/2-1/2',
      reason: 'insufficient_material',
    };
  }

  if (chess.isThreefoldRepetition()) {
    return {
      turn,
      inCheck: false,
      checkedKingSquare: null,
      isGameOver: true,
      result: '1/2-1/2',
      reason: 'threefold_repetition',
    };
  }

  return {
    turn,
    inCheck: false,
    checkedKingSquare: null,
    isGameOver: true,
    result: '1/2-1/2',
    reason: 'fifty_move_rule',
  };
}

export function getCapturedAndMaterial(fen: string): {
  capturedByWhite: PieceSymbol[];
  capturedByBlack: PieceSymbol[];
  advantageWhite: number;
} {
  const chess = new Chess(fen);
  const initialCounts: Record<PlayerColor, Record<PieceSymbol, number>> = {
    w: { p: 8, n: 2, b: 2, r: 2, q: 1, k: 1 },
    b: { p: 8, n: 2, b: 2, r: 2, q: 1, k: 1 },
  };
  const currentCounts: Record<PlayerColor, Record<PieceSymbol, number>> = {
    w: { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 },
    b: { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 },
  };

  let whiteMaterial = 0;
  let blackMaterial = 0;
  for (const row of chess.board()) {
    for (const sq of row) {
      if (!sq) continue;
      currentCounts[sq.color][sq.type]++;
      if (sq.color === 'w') whiteMaterial += PIECE_VALUES[sq.type];
      else blackMaterial += PIECE_VALUES[sq.type];
    }
  }

  const order: PieceSymbol[] = ['q', 'r', 'b', 'n', 'p'];
  const capturedByWhite: PieceSymbol[] = [];
  const capturedByBlack: PieceSymbol[] = [];

  for (const p of order) {
    const missingBlack = Math.max(0, initialCounts.b[p] - currentCounts.b[p]);
    for (let i = 0; i < missingBlack; i++) capturedByWhite.push(p);
    const missingWhite = Math.max(0, initialCounts.w[p] - currentCounts.w[p]);
    for (let i = 0; i < missingWhite; i++) capturedByBlack.push(p);
  }

  return {
    capturedByWhite,
    capturedByBlack,
    advantageWhite: whiteMaterial - blackMaterial,
  };
}

export function buildPgnFromMoves(moves: MoveRecord[], white = 'Player 1', black = 'Player 2', result = '*'): string {
  const chess = new Chess();
  chess.header('Event', 'Chess বাংলা Casual Match', 'White', white, 'Black', black, 'Result', result);
  for (const m of moves) {
    try {
      chess.move(m.san);
    } catch {
      break;
    }
  }
  return chess.pgn();
}
