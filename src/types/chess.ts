export type Language = 'bn' | 'en';

export type ThemeMode = 'dark' | 'light' | 'system';

export type BoardTheme = 'classic' | 'emerald' | 'midnight' | 'tournament' | 'walnut' | 'marble';

export type PieceTheme = 'standard' | 'modern' | 'wood' | 'outline';

export type SoundPack = 'default' | 'wood' | 'metal';

export type PlanTier = 'free' | 'pro' | 'master';

export type SubscriptionStatus =
  | 'free'
  | 'trialing'
  | 'active'
  | 'past_due'
  | 'canceled'
  | 'unpaid'
  | 'incomplete';

export type GameMode = 'local' | 'lan' | 'online' | 'computer';

export type PlayerColor = 'w' | 'b';

export type ComputerDifficulty = 'easy' | 'medium' | 'hard' | 'expert';

export type TimeControlId = '10m' | '5m' | '3m' | '15_10' | 'unlimited';

export interface TimeControlConfig {
  id: TimeControlId;
  labelBn: string;
  labelEn: string;
  initialMs: number | null;
  incrementMs: number;
  ratingType: 'rapid' | 'blitz' | 'bullet' | 'daily';
}

export interface MoveRecord {
  ply: number;
  san: string;
  from: string;
  to: string;
  color: PlayerColor;
  piece: string;
  captured?: string;
  promotion?: string;
  fenAfter: string;
  timestamp: number;
}

export type GameResult = '1-0' | '0-1' | '1/2-1/2' | '*';

export type GameResultReason =
  | 'checkmate'
  | 'stalemate'
  | 'resignation'
  | 'timeout'
  | 'draw_agreement'
  | 'insufficient_material'
  | 'threefold_repetition'
  | 'fifty_move_rule'
  | 'aborted'
  | 'disconnect';

export interface GameSummary {
  id: string;
  mode: GameMode;
  whiteName: string;
  blackName: string;
  playerColor?: PlayerColor;
  computerDifficulty?: ComputerDifficulty;
  timeControlId: TimeControlId;
  result: GameResult;
  reason: GameResultReason;
  pgn: string;
  finalFen: string;
  moves: MoveRecord[];
  moveCount: number;
  durationMs: number;
  createdAt: string;
  isCasual?: boolean;
  cloudSynced?: boolean;
  review?: GameReviewResult;
}

export type MoveClassification =
  | 'book'
  | 'best'
  | 'good'
  | 'inaccuracy'
  | 'mistake'
  | 'blunder'
  | 'forced';

export interface AnalyzedMove {
  ply: number;
  san: string;
  color: PlayerColor;
  evalBeforeCp: number;
  evalAfterCp: number;
  swingCp: number;
  bestMoveSan?: string;
  classification: MoveClassification;
  fenBefore: string;
  fenAfter: string;
}

export type PracticeThemeKey =
  | 'hanging_pieces'
  | 'king_safety'
  | 'opening_development'
  | 'forks'
  | 'pins'
  | 'back_rank'
  | 'endgames';

export interface KeyMoment {
  ply: number;
  san: string;
  type: 'biggest_drop' | 'tactical_moment' | 'missed_opportunity';
  labelBn: string;
  labelEn: string;
  swingCp: number;
}

export interface GameReviewResult {
  gameId: string;
  analyzedAt: string;
  engineVersion: string;
  moves: AnalyzedMove[];
  keyMoments: KeyMoment[];
  practiceThemes: PracticeThemeKey[];
  summaryBn: string;
  summaryEn: string;
  accuracyWhite: number;
  accuracyBlack: number;
}

export type PuzzleTheme =
  | 'Mate in One'
  | 'Mate in Two'
  | 'Fork'
  | 'Pin'
  | 'Skewer'
  | 'Hanging Piece'
  | 'Back-Rank Mate'
  | 'Deflection'
  | 'Discovered Attack'
  | 'Basic Endgame';

export type PuzzleDifficulty = 'beginner' | 'intermediate' | 'advanced';

export interface PuzzleRecord {
  id: string;
  slug: string;
  fen: string;
  sideToMove: PlayerColor;
  solution: string[]; // SAN sequence: [playerMove1, opponentReply1, playerMove2, ...]
  titleBn: string;
  titleEn: string;
  theme: PuzzleTheme;
  difficulty: PuzzleDifficulty;
  rating: number;
  explanationBn: string;
  explanationEn: string;
  hintBn: string;
  hintEn: string;
  isPremium: boolean;
  isDailyEligible: boolean;
  isPublished: boolean;
}

export type LessonLevel = 'new_to_chess' | 'beginner' | 'intermediate' | 'advanced';

export interface LessonQuizQuestion {
  id: string;
  questionBn: string;
  questionEn: string;
  optionsBn: string[];
  optionsEn: string[];
  correctIndex: number;
  explanationBn: string;
  explanationEn: string;
}

export interface LessonRecord {
  id: string;
  slug: string;
  order: number;
  level: LessonLevel;
  titleBn: string;
  titleEn: string;
  summaryBn: string;
  summaryEn: string;
  explanationBn: string;
  explanationEn: string;
  keyIdeaBn: string;
  keyIdeaEn: string;
  practicePromptBn: string;
  practicePromptEn: string;
  estimatedMinutes: number;
  theme: string;
  demoFen?: string;
  isPremium: boolean;
  isPublished: boolean;
  quiz: LessonQuizQuestion[];
}

export interface AchievementRecord {
  code: string;
  titleBn: string;
  titleEn: string;
  descriptionBn: string;
  descriptionEn: string;
  icon: string;
  xpReward: number;
}

export interface PlayerProgressState {
  schemaVersion: number;
  xp: number;
  currentStreak: number;
  longestStreak: number;
  lastActivityDate: string | null;
  dailyPracticeMinutes: number;
  dailyPracticeDate: string | null;
  completedLessonIds: string[];
  passedQuizLessonIds: string[];
  solvedPuzzleIds: string[];
  dailyPuzzleCompletedDates: string[];
  puzzleRating: number;
  puzzleDailyCountDate: string | null;
  puzzleDailyCount: number;
  reviewDailyCountDate: string | null;
  reviewDailyCount: number;
  unlockedAchievementCodes: string[];
  gamesPlayed: number;
  gamesWon: number;
  gamesLost: number;
  gamesDrawn: number;
  weeklyMinutes: number[]; // 7 days Mon..Sun
}

export interface AppSettings {
  language: Language;
  theme: ThemeMode;
  boardTheme: BoardTheme;
  pieceTheme: PieceTheme;
  showCoordinates: boolean;
  showLegalDots: boolean;
  soundEnabled: boolean;
  soundPack?: SoundPack;
  devPreviewPlan?: PlanTier;
}

export interface UserProfile {
  id: string;
  username: string;
  displayName: string;
  email?: string;
  role: 'user' | 'admin';
  avatarUrl?: string | null;
  bio?: string;
  isPublic: boolean;
  plan: PlanTier;
  subscriptionStatus: SubscriptionStatus;
  currentPeriodEnd?: string | null;
  ratings: {
    rapid: number;
    blitz: number;
    bullet: number;
    daily: number;
  };
  createdAt: string;
}

export interface LanSavedGameMeta {
  id: string;
  opponentName: string;
  playerName: string;
  playerColor: PlayerColor;
  result: GameResult;
  reason: GameResultReason;
  pgn: string;
  durationMs: number;
  timeControlId: TimeControlId;
  createdAt: string;
}
