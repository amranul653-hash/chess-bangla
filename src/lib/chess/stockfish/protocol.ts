import type { ComputerDifficulty } from '../../../types/chess';

export type EngineRequest =
  | {
      type: 'BEST_MOVE';
      requestId: string;
      fen: string;
      difficulty: ComputerDifficulty;
    }
  | {
      type: 'EVALUATE_POSITION';
      requestId: string;
      fen: string;
      depth: number;
    }
  | {
      type: 'CANCEL';
      requestId?: string;
    };

export type EngineResponse =
  | {
      type: 'READY';
      engineVersion: string;
    }
  | {
      type: 'BEST_MOVE_RESULT';
      requestId: string;
      from: string;
      to: string;
      promotion?: 'q' | 'r' | 'b' | 'n';
      san: string;
      evalCp: number;
    }
  | {
      type: 'EVALUATION_RESULT';
      requestId: string;
      evalCp: number; // from White's perspective
      bestMoveSan?: string;
      onlyLegalMove: boolean;
    }
  | {
      type: 'ERROR';
      requestId?: string;
      message: string;
    };
