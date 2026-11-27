import { Chess, type Square } from 'chess.js';
import type { PuzzleRecord } from '../../types/chess';

export function getDailyPuzzleIndex(totalPuzzles: number, date = new Date()): number {
  if (totalPuzzles <= 0) return 0;
  const year = date.getFullYear();
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const seed = year * 10000 + month * 100 + day;
  return seed % totalPuzzles;
}

export function getLocalDateKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export interface PuzzleStepOutcome {
  legal: boolean;
  correct: boolean;
  completed: boolean;
  nextFen: string;
  playerMoveSan?: string;
  opponentReplySan?: string;
  nextStepIndex: number;
}

export function validatePuzzleMove(
  puzzle: PuzzleRecord,
  currentFen: string,
  stepIndex: number,
  from: Square,
  to: Square,
  promotion?: 'q' | 'r' | 'b' | 'n'
): PuzzleStepOutcome {
  const chess = new Chess(currentFen);
  let played;
  try {
    played = chess.move({ from, to, promotion });
  } catch {
    return {
      legal: false,
      correct: false,
      completed: false,
      nextFen: currentFen,
      nextStepIndex: stepIndex,
    };
  }

  if (!played) {
    return {
      legal: false,
      correct: false,
      completed: false,
      nextFen: currentFen,
      nextStepIndex: stepIndex,
    };
  }

  const expectedSan = puzzle.solution[stepIndex];
  const normalizeSan = (s: string) => s.replace(/[+#!?]+$/g, '');
  const isCheckmateMove = chess.isCheckmate();
  const matchesExpected =
    Boolean(expectedSan) &&
    (played.san === expectedSan || normalizeSan(played.san) === normalizeSan(expectedSan));

  if (!matchesExpected && !isCheckmateMove) {
    return {
      legal: true,
      correct: false,
      completed: false,
      nextFen: currentFen,
      playerMoveSan: played.san,
      nextStepIndex: stepIndex,
    };
  }

  const afterPlayerFen = chess.fen();
  const nextIndexAfterPlayer = stepIndex + 1;

  if (isCheckmateMove || nextIndexAfterPlayer >= puzzle.solution.length) {
    return {
      legal: true,
      correct: true,
      completed: true,
      nextFen: afterPlayerFen,
      playerMoveSan: played.san,
      nextStepIndex: nextIndexAfterPlayer,
    };
  }

  // Play opponent reply automatically
  const replySan = puzzle.solution[nextIndexAfterPlayer];
  try {
    const reply = chess.move(replySan);
    if (!reply) {
      return {
        legal: true,
        correct: true,
        completed: true,
        nextFen: afterPlayerFen,
        playerMoveSan: played.san,
        nextStepIndex: nextIndexAfterPlayer,
      };
    }
    const finalIndex = nextIndexAfterPlayer + 1;
    return {
      legal: true,
      correct: true,
      completed: finalIndex >= puzzle.solution.length,
      nextFen: chess.fen(),
      playerMoveSan: played.san,
      opponentReplySan: reply.san,
      nextStepIndex: finalIndex,
    };
  } catch {
    return {
      legal: true,
      correct: true,
      completed: true,
      nextFen: afterPlayerFen,
      playerMoveSan: played.san,
      nextStepIndex: nextIndexAfterPlayer,
    };
  }
}
