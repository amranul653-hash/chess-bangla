export const ANALYSIS_THRESHOLDS = {
  // Centipawn loss from the side-to-move perspective
  BEST_MAX_LOSS_CP: 15,
  GOOD_MAX_LOSS_CP: 55,
  INACCURACY_MAX_LOSS_CP: 130,
  MISTAKE_MAX_LOSS_CP: 280,
  BOOK_MAX_PLY: 6,
  DEFAULT_ENGINE_DEPTH: 3,
} as const;

export const INITIAL_ELO_RATING = 1000;
export const PROVISIONAL_GAME_THRESHOLD = 20;
export const K_FACTOR_PROVISIONAL = 40;
export const K_FACTOR_ESTABLISHED = 20;
