import type { Square } from 'chess.js';
import type { MoveRecord, PlayerColor } from '../../types/chess';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'] as const;

export function pointToSquare(
  relX: number,
  relY: number,
  boardWidth: number,
  boardHeight: number,
  orientation: PlayerColor
): Square | null {
  if (boardWidth <= 0 || boardHeight <= 0) return null;
  if (relX < 0 || relY < 0 || relX >= boardWidth || relY >= boardHeight) return null;

  const col = Math.min(7, Math.max(0, Math.floor((relX / boardWidth) * 8)));
  const row = Math.min(7, Math.max(0, Math.floor((relY / boardHeight) * 8)));

  const fileIdx = orientation === 'w' ? col : 7 - col;
  const rankIdx = orientation === 'w' ? row : 7 - row;

  const file = FILES[fileIdx];
  const rank = RANKS[rankIdx];
  if (!file || !rank) return null;
  return `${file}${rank}` as Square;
}

export interface MoveHistoryPair {
  moveNumber: number;
  white?: MoveRecord;
  black?: MoveRecord;
  pendingTurn?: PlayerColor;
}

export function buildMoveHistoryPairs(
  moves: MoveRecord[],
  currentTurn: PlayerColor,
  isGameOver: boolean
): MoveHistoryPair[] {
  const pairs: MoveHistoryPair[] = [];
  for (let i = 0; i < moves.length; i += 2) {
    pairs.push({
      moveNumber: Math.floor(i / 2) + 1,
      white: moves[i],
      black: moves[i + 1],
    });
  }

  if (!isGameOver) {
    if (moves.length % 2 === 0 && currentTurn === 'w') {
      pairs.push({
        moveNumber: pairs.length + 1,
        pendingTurn: 'w',
      });
    } else if (moves.length % 2 === 1 && currentTurn === 'b' && pairs.length > 0) {
      pairs[pairs.length - 1] = {
        ...pairs[pairs.length - 1],
        pendingTurn: 'b',
      };
    }
  }

  return pairs;
}
