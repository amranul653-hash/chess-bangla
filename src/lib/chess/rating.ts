import {
  INITIAL_ELO_RATING,
  K_FACTOR_ESTABLISHED,
  K_FACTOR_PROVISIONAL,
  PROVISIONAL_GAME_THRESHOLD,
} from '../../config/analysis';
import type { GameResult } from '../../types/chess';

export interface EloInput {
  whiteRating: number;
  blackRating: number;
  whiteGamesPlayed: number;
  blackGamesPlayed: number;
  result: Exclude<GameResult, '*'>;
  rated: boolean;
}

export interface EloOutput {
  whiteBefore: number;
  blackBefore: number;
  whiteAfter: number;
  blackAfter: number;
  whiteDelta: number;
  blackDelta: number;
}

export function getKFactor(gamesPlayed: number): number {
  return gamesPlayed < PROVISIONAL_GAME_THRESHOLD ? K_FACTOR_PROVISIONAL : K_FACTOR_ESTABLISHED;
}

export function expectedScore(ratingA: number, ratingB: number): number {
  return 1 / (1 + Math.pow(10, (ratingB - ratingA) / 400));
}

export function calculateEloUpdate(input: EloInput): EloOutput {
  const whiteBefore = input.whiteRating || INITIAL_ELO_RATING;
  const blackBefore = input.blackRating || INITIAL_ELO_RATING;

  if (!input.rated) {
    return {
      whiteBefore,
      blackBefore,
      whiteAfter: whiteBefore,
      blackAfter: blackBefore,
      whiteDelta: 0,
      blackDelta: 0,
    };
  }

  const scoreWhite = input.result === '1-0' ? 1 : input.result === '0-1' ? 0 : 0.5;
  const scoreBlack = 1 - scoreWhite;

  const expWhite = expectedScore(whiteBefore, blackBefore);
  const expBlack = 1 - expWhite;

  const kWhite = getKFactor(input.whiteGamesPlayed);
  const kBlack = getKFactor(input.blackGamesPlayed);

  const whiteDelta = Math.round(kWhite * (scoreWhite - expWhite));
  const blackDelta = Math.round(kBlack * (scoreBlack - expBlack));

  return {
    whiteBefore,
    blackBefore,
    whiteAfter: Math.max(100, whiteBefore + whiteDelta),
    blackAfter: Math.max(100, blackBefore + blackDelta),
    whiteDelta,
    blackDelta,
  };
}
