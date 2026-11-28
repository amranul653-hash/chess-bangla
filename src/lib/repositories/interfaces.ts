import type {
  AppSettings,
  GameSummary,
  LessonRecord,
  PlanTier,
  PlayerProgressState,
  PuzzleRecord,
  SubscriptionStatus,
  UserProfile,
} from '../../types/chess';

export interface CurrentUser {
  id: string;
  isGuest: boolean;
  displayName: string;
  username: string;
  email?: string;
  photoURL?: string;
  authProvider?: 'local' | 'google';
  role: 'user' | 'admin';
  plan: PlanTier;
  subscriptionStatus: SubscriptionStatus;
  bio?: string;
  isPublic?: boolean;
  ratings?: {
    rapid: number;
    blitz: number;
    bullet: number;
    daily: number;
  };
}

export interface AuthRepository {
  getCurrentUser(): Promise<CurrentUser>;
  signOut(): Promise<void>;
}

export interface UserRepository {
  getSettings(): AppSettings;
  saveSettings(settings: AppSettings): void;
  getProfile(userId: string): Promise<UserProfile | null>;
  updateProfile(userId: string, patch: Partial<UserProfile>): Promise<UserProfile | null>;
}

export interface GameRepository {
  listGames(): Promise<GameSummary[]>;
  saveGame(game: GameSummary): Promise<void>;
  deleteGame(gameId: string): Promise<void>;
  clearGames(): Promise<void>;
}

export interface PuzzleRepository {
  listPuzzles(): Promise<PuzzleRecord[]>;
  getDailyPuzzle(date?: Date): Promise<PuzzleRecord>;
}

export interface LessonRepository {
  listLessons(): Promise<LessonRecord[]>;
}

export interface PlayerProgressRepository {
  getProgress(): PlayerProgressState;
  saveProgress(progress: PlayerProgressState): void;
  resetProgress(): PlayerProgressState;
}

export interface SubscriptionRepository {
  getEffectivePlan(): Promise<{ plan: PlanTier; status: SubscriptionStatus }>;
}

export interface MatchmakingRepository {
  joinQueue(params: { timeControlId: string; rated: boolean }): Promise<{ matchedGameId?: string; queued: boolean }>;
  cancelQueue(): Promise<void>;
}

export interface AdminRepository {
  getOverviewStats(): Promise<{
    totalUsers: number;
    activeSubscriptions: number;
    gamesToday: number;
    puzzleAttempts: number;
  }>;
}
