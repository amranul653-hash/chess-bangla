import { Chess, type Square } from 'chess.js';
import type { PlayerColor } from '../../types/chess';

export interface LessonExerciseStep {
  id: string;
  instructionBn: string;
  instructionEn: string;
  hintBn: string;
  hintEn: string;
  expectedSans?: string[];
  expectedToSquares?: Square[];
  requireCapture?: boolean;
  requireCheck?: boolean;
  opponentReplySan?: string;
  successFeedbackBn: string;
  successFeedbackEn: string;
}

export interface LessonExercisePlan {
  lessonId: string;
  initialFen: string;
  playerColor: PlayerColor;
  steps: LessonExerciseStep[];
}

export interface LessonStepEvaluation {
  legal: boolean;
  correct: boolean;
  completed: boolean;
  nextFen: string;
  nextStepIndex: number;
  playerMoveSan?: string;
  opponentReplySan?: string;
}

function normalizeSan(san: string): string {
  return san.replace(/[+#!?]+$/g, '').trim();
}

export function evaluateLessonExerciseMove(
  plan: LessonExercisePlan,
  currentFen: string,
  stepIndex: number,
  from: Square,
  to: Square,
  promotion: 'q' | 'r' | 'b' | 'n' = 'q'
): LessonStepEvaluation {
  const step = plan.steps[stepIndex];
  if (!step) {
    return {
      legal: false,
      correct: false,
      completed: true,
      nextFen: currentFen,
      nextStepIndex: stepIndex,
    };
  }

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

  const playedNorm = normalizeSan(played.san);
  let matches = true;

  if (step.expectedSans && step.expectedSans.length > 0) {
    matches = step.expectedSans.some(
      (exp) => played.san === exp || playedNorm === normalizeSan(exp)
    );
  }
  if (matches && step.expectedToSquares && step.expectedToSquares.length > 0) {
    matches = step.expectedToSquares.includes(played.to as Square);
  }
  if (matches && step.requireCapture) {
    matches = Boolean(played.captured);
  }
  if (matches && step.requireCheck) {
    matches = chess.inCheck() || chess.isCheckmate();
  }

  if (!matches) {
    return {
      legal: true,
      correct: false,
      completed: false,
      nextFen: currentFen,
      nextStepIndex: stepIndex,
      playerMoveSan: played.san,
    };
  }

  let nextFen = chess.fen();
  let opponentReplySan: string | undefined;

  const isTerminal = chess.isCheckmate() || chess.isStalemate();

  if (step.opponentReplySan && !isTerminal) {
    try {
      const reply = chess.move(step.opponentReplySan);
      if (reply) {
        opponentReplySan = reply.san;
        nextFen = chess.fen();
      }
    } catch {
      // Keep student move state if opponent reply is not needed
    }
  } else if (!isTerminal && stepIndex + 1 < plan.steps.length) {
    // If another student step follows in the same color, switch turn back cleanly when needed
    const nextStep = plan.steps[stepIndex + 1];
    if (nextStep) {
      const parts = nextFen.split(' ');
      if (parts[1] !== plan.playerColor) {
        parts[1] = plan.playerColor;
        parts[3] = '-';
        nextFen = parts.join(' ');
      }
    }
  }

  const nextStepIndex = stepIndex + 1;
  return {
    legal: true,
    correct: true,
    completed: nextStepIndex >= plan.steps.length,
    nextFen,
    nextStepIndex,
    playerMoveSan: played.san,
    opponentReplySan,
  };
}
