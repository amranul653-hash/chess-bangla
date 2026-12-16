import { z } from 'zod';
import { getDailyPuzzleIndex, getLocalDateKey } from '../chess/puzzles';
import { readStorageJson, removeStorageKey, writeStorageJson } from '../storage/safeStorage';
import {
  clearOfflineMatches,
  deleteOfflineMatch,
  isOfflineGameMode,
  readAllOfflineMatches,
  saveOfflineMatch,
} from '../storage/offlineMatchStorage';
import type {
  AppSettings,
  GameSummary,
  LessonRecord,
  PlayerProgressState,
  PuzzleRecord,
} from '../../types/chess';
import type {
  GameRepository,
  LessonRepository,
  PlayerProgressRepository,
  PuzzleRepository,
  UserRepository,
} from './interfaces';
import { LESSONS_DATA } from '../../data/lessons';
import { PUZZLES_DATA } from '../../data/puzzles';
import { isCrazyGamesMode, resolveDefaultLanguageForPlatform } from '../platform/crazygames';

const KEYS = {
  SETTINGS: 'cb_settings_v1',
  CG_SETTINGS: 'cb_cg_settings_v1',
  PROGRESS: 'cb_progress_v2',
  GAMES: 'cb_games_v1',
  ACTIVE_LOCAL_GAME: 'cb_active_local_game_v1',
} as const;

export const DEFAULT_SETTINGS: AppSettings = {
  language: 'bn',
  theme: 'dark',
  boardTheme: 'emerald',
  pieceTheme: 'standard',
  showCoordinates: true,
  showLegalDots: true,
  soundEnabled: true,
};

export const INITIAL_DEMO_PROGRESS: PlayerProgressState = {
  schemaVersion: 2,
  xp: 240,
  currentStreak: 3,
  longestStreak: 3,
  lastActivityDate: null,
  dailyPracticeMinutes: 0,
  dailyPracticeDate: null,
  completedLessonIds: ['lesson-1', 'lesson-2', 'lesson-3'],
  passedQuizLessonIds: ['lesson-1', 'lesson-2', 'lesson-3'],
  solvedPuzzleIds: [],
  dailyPuzzleCompletedDates: [],
  puzzleRating: 1000,
  puzzleDailyCountDate: null,
  puzzleDailyCount: 0,
  reviewDailyCountDate: null,
  reviewDailyCount: 0,
  unlockedAchievementCodes: ['three_day_streak', 'lesson_learner'],
  gamesPlayed: 0,
  gamesWon: 0,
  gamesLost: 0,
  gamesDrawn: 0,
  weeklyMinutes: [15, 20, 10, 25, 18, 12, 0],
};

const settingsSchema: z.ZodType<AppSettings> = z.object({
  language: z.enum(['bn', 'en']),
  theme: z.enum(['dark', 'light', 'system']),
  boardTheme: z.enum(['classic', 'emerald', 'midnight', 'tournament', 'walnut', 'marble']),
  pieceTheme: z.enum(['standard', 'modern', 'wood', 'outline']),
  showCoordinates: z.boolean(),
  showLegalDots: z.boolean(),
  soundEnabled: z.boolean(),
  soundPack: z.enum(['default', 'wood', 'metal']).optional(),
  devPreviewPlan: z.enum(['free', 'pro', 'master']).optional(),
});

const progressSchema: z.ZodType<PlayerProgressState> = z.object({
  schemaVersion: z.number(),
  xp: z.number().nonnegative(),
  currentStreak: z.number().nonnegative(),
  longestStreak: z.number().nonnegative(),
  lastActivityDate: z.string().nullable(),
  dailyPracticeMinutes: z.number().nonnegative(),
  dailyPracticeDate: z.string().nullable(),
  completedLessonIds: z.array(z.string()),
  passedQuizLessonIds: z.array(z.string()),
  solvedPuzzleIds: z.array(z.string()),
  dailyPuzzleCompletedDates: z.array(z.string()),
  puzzleRating: z.number().nonnegative(),
  puzzleDailyCountDate: z.string().nullable(),
  puzzleDailyCount: z.number().nonnegative(),
  reviewDailyCountDate: z.string().nullable(),
  reviewDailyCount: z.number().nonnegative(),
  unlockedAchievementCodes: z.array(z.string()),
  gamesPlayed: z.number().nonnegative(),
  gamesWon: z.number().nonnegative(),
  gamesLost: z.number().nonnegative(),
  gamesDrawn: z.number().nonnegative(),
  weeklyMinutes: z.array(z.number()).length(7),
});

const gamesListSchema = z.array(z.any()) as z.ZodType<GameSummary[]>;

export function getPlatformDefaultSettings(): AppSettings {
  const cg = isCrazyGamesMode();
  return {
    ...DEFAULT_SETTINGS,
    language: resolveDefaultLanguageForPlatform(cg),
  };
}

export const localUserRepository: UserRepository = {
  getSettings(): AppSettings {
    const cg = isCrazyGamesMode();
    return readStorageJson(
      cg ? KEYS.CG_SETTINGS : KEYS.SETTINGS,
      settingsSchema,
      getPlatformDefaultSettings()
    );
  },
  saveSettings(settings: AppSettings): void {
    const cg = isCrazyGamesMode();
    writeStorageJson(cg ? KEYS.CG_SETTINGS : KEYS.SETTINGS, settings);
  },
  async getProfile() {
    return null;
  },
  async updateProfile() {
    return null;
  },
};

export const localProgressRepository: PlayerProgressRepository = {
  getProgress(): PlayerProgressState {
    const raw = readStorageJson(KEYS.PROGRESS, progressSchema, INITIAL_DEMO_PROGRESS);
    const today = getLocalDateKey();
    if (raw.dailyPracticeDate !== today) {
      return {
        ...raw,
        dailyPracticeMinutes: 0,
        dailyPracticeDate: today,
      };
    }
    return raw;
  },
  saveProgress(progress: PlayerProgressState): void {
    writeStorageJson(KEYS.PROGRESS, progress);
  },
  resetProgress(): PlayerProgressState {
    const fresh: PlayerProgressState = {
      ...INITIAL_DEMO_PROGRESS,
      xp: 0,
      currentStreak: 0,
      longestStreak: 0,
      completedLessonIds: [],
      passedQuizLessonIds: [],
      solvedPuzzleIds: [],
      dailyPuzzleCompletedDates: [],
      unlockedAchievementCodes: [],
      weeklyMinutes: [0, 0, 0, 0, 0, 0, 0],
    };
    writeStorageJson(KEYS.PROGRESS, fresh);
    removeStorageKey(KEYS.GAMES);
    removeStorageKey(KEYS.ACTIVE_LOCAL_GAME);
    clearOfflineMatches();
    return fresh;
  },
};

export const localGameRepository: GameRepository = {
  async listGames(): Promise<GameSummary[]> {
    const legacy = readStorageJson(KEYS.GAMES, gamesListSchema, []);
    const offline = readAllOfflineMatches();
    const byId = new Map<string, GameSummary>();
    for (const g of offline) byId.set(g.id, g);
    if (Array.isArray(legacy)) {
      for (const g of legacy) {
        if (g && typeof g.id === 'string' && !byId.has(g.id)) {
          byId.set(g.id, g);
        }
      }
    }
    return Array.from(byId.values()).sort(
      (a, b) => (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0)
    );
  },
  async saveGame(game: GameSummary): Promise<void> {
    if (isOfflineGameMode(game.mode)) {
      saveOfflineMatch(game);
    }
    const existing = readStorageJson(KEYS.GAMES, gamesListSchema, []);
    const filtered = (Array.isArray(existing) ? existing : []).filter((g) => g.id !== game.id);
    const next = [game, ...filtered].slice(0, 100);
    writeStorageJson(KEYS.GAMES, next);
  },
  async deleteGame(gameId: string): Promise<void> {
    deleteOfflineMatch(gameId);
    const existing = readStorageJson(KEYS.GAMES, gamesListSchema, []);
    writeStorageJson(
      KEYS.GAMES,
      (Array.isArray(existing) ? existing : []).filter((g) => g.id !== gameId)
    );
  },
  async clearGames(): Promise<void> {
    clearOfflineMatches();
    writeStorageJson(KEYS.GAMES, []);
  },
};

export const localLessonRepository: LessonRepository = {
  async listLessons(): Promise<LessonRecord[]> {
    return LESSONS_DATA.filter((l) => l.isPublished).sort((a, b) => a.order - b.order);
  },
};

export const localPuzzleRepository: PuzzleRepository = {
  async listPuzzles(): Promise<PuzzleRecord[]> {
    return PUZZLES_DATA.filter((p) => p.isPublished);
  },
  async getDailyPuzzle(date = new Date()): Promise<PuzzleRecord> {
    const eligible = PUZZLES_DATA.filter((p) => p.isPublished && p.isDailyEligible);
    const idx = getDailyPuzzleIndex(eligible.length, date);
    return eligible[idx] ?? PUZZLES_DATA[0];
  },
};

export function saveActiveLocalGameSnapshot(snapshot: unknown): void {
  writeStorageJson(KEYS.ACTIVE_LOCAL_GAME, snapshot);
}

export function loadActiveLocalGameSnapshot<T>(schema: z.ZodType<T>): T | null {
  return readStorageJson<T | null>(KEYS.ACTIVE_LOCAL_GAME, schema.nullable(), null);
}

export function clearActiveLocalGameSnapshot(): void {
  removeStorageKey(KEYS.ACTIVE_LOCAL_GAME);
}

export function exportGuestDataForMigration() {
  const progress = localProgressRepository.getProgress();
  const games = readStorageJson(KEYS.GAMES, gamesListSchema, []);
  const settings = localUserRepository.getSettings();
  return {
    progress,
    games,
    settings,
    hasMeaningfulData:
      games.length > 0 ||
      progress.solvedPuzzleIds.length > 0 ||
      progress.completedLessonIds.length > 3 ||
      progress.xp !== INITIAL_DEMO_PROGRESS.xp,
  };
}

export function touchStreakAndPractice(
  progress: PlayerProgressState,
  minutesToAdd: number,
  xpDelta: number
): PlayerProgressState {
  const today = getLocalDateKey();
  const yesterdayDate = new Date();
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  const yesterday = getLocalDateKey(yesterdayDate);

  let nextStreak = progress.currentStreak;
  if (progress.lastActivityDate === today) {
    nextStreak = Math.max(1, progress.currentStreak);
  } else if (progress.lastActivityDate === yesterday) {
    nextStreak = progress.currentStreak + 1;
  } else {
    nextStreak = 1;
  }

  const dailyMinutes =
    (progress.dailyPracticeDate === today ? progress.dailyPracticeMinutes : 0) + minutesToAdd;

  const weekly = [...progress.weeklyMinutes];
  const dayIdx = (new Date().getDay() + 6) % 7; // Mon=0..Sun=6
  weekly[dayIdx] = (weekly[dayIdx] ?? 0) + minutesToAdd;

  return {
    ...progress,
    xp: progress.xp + xpDelta,
    currentStreak: nextStreak,
    longestStreak: Math.max(progress.longestStreak, nextStreak),
    lastActivityDate: today,
    dailyPracticeMinutes: dailyMinutes,
    dailyPracticeDate: today,
    weeklyMinutes: weekly,
  };
}
