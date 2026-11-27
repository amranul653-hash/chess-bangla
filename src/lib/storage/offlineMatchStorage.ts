import { z } from 'zod';
import type {
  GameMode,
  GameResult,
  GameResultReason,
  GameReviewResult,
  GameSummary,
  Language,
  MoveRecord,
  PlayerColor,
  TimeControlId,
} from '../../types/chess';

export const OFFLINE_MATCHES_STORAGE_KEY = 'cb_offline_matches_v1';
export const LEGACY_GAMES_STORAGE_KEY = 'cb_games_v1';
export const MAX_OFFLINE_MATCHES = 100;

export type OfflineGameMode = 'local' | 'lan' | 'computer';
export type MatchOutcome = 'win' | 'loss' | 'draw';
export type OfflineMatchModeFilter = 'all' | OfflineGameMode;
export type OfflineMatchOutcomeFilter = 'all' | MatchOutcome;

export interface OfflineMatchFilter {
  mode?: OfflineMatchModeFilter;
  outcome?: OfflineMatchOutcomeFilter;
  query?: string;
}

export interface OfflineMatchStats {
  total: number;
  wins: number;
  losses: number;
  draws: number;
  checkmates: number;
  reviewedCount: number;
  totalMoves: number;
  totalDurationMs: number;
  winRatePercent: number;
  byMode: Record<OfflineGameMode, number>;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const moveRecordSchema: z.ZodType<MoveRecord> = z.object({
  ply: z.number().int().nonnegative(),
  san: z.string(),
  from: z.string(),
  to: z.string(),
  color: z.enum(['w', 'b']),
  piece: z.string(),
  captured: z.string().optional(),
  promotion: z.string().optional(),
  fenAfter: z.string(),
  timestamp: z.number(),
});

export const offlineMatchSummarySchema = z.object({
  id: z.string().min(1),
  mode: z.enum(['local', 'lan', 'computer']),
  whiteName: z.string().min(1),
  blackName: z.string().min(1),
  playerColor: z.enum(['w', 'b']).optional(),
  computerDifficulty: z.enum(['easy', 'medium', 'hard', 'expert']).optional(),
  timeControlId: z.enum(['10m', '5m', '3m', '15_10', 'unlimited']),
  result: z.enum(['1-0', '0-1', '1/2-1/2', '*']),
  reason: z.enum([
    'checkmate',
    'stalemate',
    'resignation',
    'timeout',
    'draw_agreement',
    'insufficient_material',
    'threefold_repetition',
    'fifty_move_rule',
    'aborted',
    'disconnect',
  ]),
  pgn: z.string(),
  finalFen: z.string(),
  moves: z.array(moveRecordSchema),
  moveCount: z.number().int().nonnegative(),
  durationMs: z.number().nonnegative(),
  createdAt: z.string(),
  isCasual: z.boolean().optional(),
  cloudSynced: z.boolean().optional(),
  review: z.any().optional() as z.ZodType<GameReviewResult | undefined>,
});

export const offlineMatchesListSchema = z.array(offlineMatchSummarySchema);

export function isOfflineGameMode(mode: GameMode): mode is OfflineGameMode {
  return mode === 'local' || mode === 'lan' || mode === 'computer';
}

function getStorage(override?: StorageLike | null): StorageLike | null {
  if (override !== undefined) return override;
  if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
    return window.localStorage;
  }
  return null;
}

function parseValidatedOfflineMatches(rawJson: string | null): GameSummary[] {
  if (!rawJson) return [];
  try {
    const parsed: unknown = JSON.parse(rawJson);
    if (!Array.isArray(parsed)) return [];
    const valid: GameSummary[] = [];
    for (const item of parsed) {
      const check = offlineMatchSummarySchema.safeParse(item);
      if (check.success) {
        valid.push(check.data as GameSummary);
      }
    }
    return valid;
  } catch {
    return [];
  }
}

function sortNewestFirst(matches: GameSummary[]): GameSummary[] {
  return [...matches].sort((a, b) => {
    const tA = Date.parse(a.createdAt) || 0;
    const tB = Date.parse(b.createdAt) || 0;
    return tB - tA;
  });
}

function writeMatches(storage: StorageLike, matches: GameSummary[]): boolean {
  try {
    const trimmed = sortNewestFirst(matches).slice(0, MAX_OFFLINE_MATCHES);
    storage.setItem(OFFLINE_MATCHES_STORAGE_KEY, JSON.stringify(trimmed));
    return true;
  } catch {
    return false;
  }
}

/**
 * Reads all completed offline matches from `cb_offline_matches_v1`,
 * seamlessly backfilling any valid offline matches from legacy `cb_games_v1`.
 */
export function readAllOfflineMatches(storageOverride?: StorageLike | null): GameSummary[] {
  const storage = getStorage(storageOverride);
  if (!storage) return [];

  const primary = parseValidatedOfflineMatches(storage.getItem(OFFLINE_MATCHES_STORAGE_KEY));
  const legacyRaw = storage.getItem(LEGACY_GAMES_STORAGE_KEY);
  const legacyOffline = parseValidatedOfflineMatches(legacyRaw);

  if (legacyOffline.length === 0) {
    return sortNewestFirst(primary);
  }

  const byId = new Map<string, GameSummary>();
  for (const m of legacyOffline) byId.set(m.id, m);
  for (const m of primary) byId.set(m.id, m);

  const merged = sortNewestFirst(Array.from(byId.values())).slice(0, MAX_OFFLINE_MATCHES);
  if (primary.length !== merged.length) {
    writeMatches(storage, merged);
  }
  return merged;
}

export function getMatchPerspectiveOutcome(match: Pick<GameSummary, 'mode' | 'result' | 'playerColor'>): MatchOutcome {
  if (match.result === '1/2-1/2' || match.result === '*') {
    return 'draw';
  }
  const color: PlayerColor =
    match.mode === 'computer' || match.mode === 'lan'
      ? match.playerColor ?? 'w'
      : 'w';
  if (match.result === '1-0') {
    return color === 'w' ? 'win' : 'loss';
  }
  return color === 'b' ? 'win' : 'loss';
}

export function listOfflineMatches(
  filter: OfflineMatchFilter = {},
  storageOverride?: StorageLike | null
): GameSummary[] {
  const all = readAllOfflineMatches(storageOverride);
  const query = filter.query?.trim().toLowerCase() ?? '';

  return all.filter((match) => {
    if (filter.mode && filter.mode !== 'all' && match.mode !== filter.mode) {
      return false;
    }
    if (filter.outcome && filter.outcome !== 'all') {
      if (getMatchPerspectiveOutcome(match) !== filter.outcome) {
        return false;
      }
    }
    if (query) {
      const haystack = `${match.whiteName} ${match.blackName} ${match.reason} ${match.pgn}`.toLowerCase();
      if (!haystack.includes(query)) {
        return false;
      }
    }
    return true;
  });
}

export function getOfflineMatchById(
  id: string,
  storageOverride?: StorageLike | null
): GameSummary | null {
  const all = readAllOfflineMatches(storageOverride);
  return all.find((m) => m.id === id) ?? null;
}

export function saveOfflineMatch(
  summary: GameSummary,
  storageOverride?: StorageLike | null
): boolean {
  if (!isOfflineGameMode(summary.mode)) {
    return false;
  }
  const check = offlineMatchSummarySchema.safeParse(summary);
  if (!check.success) {
    return false;
  }
  const storage = getStorage(storageOverride);
  if (!storage) return false;

  const existing = readAllOfflineMatches(storage).filter((m) => m.id !== summary.id);
  return writeMatches(storage, [check.data as GameSummary, ...existing]);
}

export function updateOfflineMatchReview(
  matchId: string,
  review: GameReviewResult,
  storageOverride?: StorageLike | null
): GameSummary | null {
  const storage = getStorage(storageOverride);
  if (!storage) return null;
  const all = readAllOfflineMatches(storage);
  const idx = all.findIndex((m) => m.id === matchId);
  if (idx === -1) return null;

  const updated: GameSummary = { ...all[idx], review };
  const next = [...all];
  next[idx] = updated;
  writeMatches(storage, next);
  return updated;
}

export function deleteOfflineMatch(
  matchId: string,
  storageOverride?: StorageLike | null
): boolean {
  const storage = getStorage(storageOverride);
  if (!storage) return false;
  const all = readAllOfflineMatches(storage);
  const filtered = all.filter((m) => m.id !== matchId);
  if (filtered.length === all.length) return false;
  return writeMatches(storage, filtered);
}

export function clearOfflineMatches(storageOverride?: StorageLike | null): void {
  const storage = getStorage(storageOverride);
  if (!storage) return;
  try {
    storage.removeItem(OFFLINE_MATCHES_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function computeOfflineMatchStats(matches: GameSummary[]): OfflineMatchStats {
  const byMode: Record<OfflineGameMode, number> = {
    local: 0,
    lan: 0,
    computer: 0,
  };
  let wins = 0;
  let losses = 0;
  let draws = 0;
  let checkmates = 0;
  let reviewedCount = 0;
  let totalMoves = 0;
  let totalDurationMs = 0;

  for (const match of matches) {
    if (isOfflineGameMode(match.mode)) {
      byMode[match.mode] += 1;
    }
    const outcome = getMatchPerspectiveOutcome(match);
    if (outcome === 'win') wins += 1;
    else if (outcome === 'loss') losses += 1;
    else draws += 1;

    if (match.reason === 'checkmate') checkmates += 1;
    if (match.review) reviewedCount += 1;
    totalMoves += match.moveCount;
    totalDurationMs += match.durationMs;
  }

  const total = matches.length;
  const winRatePercent = total > 0 ? Math.round((wins / total) * 100) : 0;

  return {
    total,
    wins,
    losses,
    draws,
    checkmates,
    reviewedCount,
    totalMoves,
    totalDurationMs,
    winRatePercent,
    byMode,
  };
}

export function formatMatchDuration(durationMs: number, language: Language): string {
  const totalSeconds = Math.max(1, Math.round(durationMs / 1000));
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  if (mins === 0) {
    return language === 'bn' ? `${secs} সেকেন্ড` : `${secs}s`;
  }
  return language === 'bn' ? `${mins}মি ${secs}সে` : `${mins}m ${secs}s`;
}

export function formatResultReasonLabel(reason: GameResultReason, language: Language): string {
  const labels: Record<GameResultReason, { bn: string; en: string }> = {
    checkmate: { bn: 'কিস্তিমাত', en: 'Checkmate' },
    stalemate: { bn: 'স্টেলমেট ড্র', en: 'Stalemate' },
    resignation: { bn: 'পদত্যাগ', en: 'Resignation' },
    timeout: { bn: 'সময় শেষ', en: 'Timeout' },
    draw_agreement: { bn: 'সমঝোতায় ড্র', en: 'Draw Agreed' },
    insufficient_material: { bn: 'অপর্যাপ্ত ঘুঁটি', en: 'Insufficient Material' },
    threefold_repetition: { bn: 'ত্রিগুণ পুনরাবৃত্তি', en: 'Threefold Repetition' },
    fifty_move_rule: { bn: '৫০-চাল নিয়ম', en: '50-Move Rule' },
    aborted: { bn: 'বাতিল', en: 'Aborted' },
    disconnect: { bn: 'সংযোগ বিচ্ছিন্ন', en: 'Disconnect' },
  };
  return language === 'bn' ? labels[reason].bn : labels[reason].en;
}

export function formatOfflineModeLabel(
  mode: OfflineGameMode,
  language: Language,
  difficulty?: string
): string {
  if (mode === 'lan') {
    return language === 'bn' ? 'অফলাইন LAN ১ বনাম ১' : 'Offline LAN 1v1';
  }
  if (mode === 'computer') {
    const bnDiffMap: Record<string, string> = {
      easy: 'সহজ',
      medium: 'মাঝারি',
      hard: 'কঠিন',
      expert: 'বিশেষজ্ঞ',
    };
    const localizedDiff = difficulty
      ? language === 'bn'
        ? bnDiffMap[difficulty] ?? difficulty
        : difficulty
      : '';
    const diff = localizedDiff ? ` (${localizedDiff})` : '';
    return language === 'bn' ? `কম্পিউটার${diff}` : `Vs Computer${diff}`;
  }
  return language === 'bn' ? 'লোকাল ১ বনাম ১' : 'Local 1v1';
}

export function exportOfflineMatchPgn(match: GameSummary): string {
  if (match.pgn && match.pgn.trim().length > 0) {
    return match.pgn;
  }
  const dateStr = match.createdAt.slice(0, 10) || '2026-01-01';
  const result: GameResult = match.result;
  const moveTokens = match.moves
    .map((m, idx) => (idx % 2 === 0 ? `${Math.floor(idx / 2) + 1}. ${m.san}` : m.san))
    .join(' ');
  return `[Event "Chess বাংলা Offline Match"]\n[Date "${dateStr}"]\n[White "${match.whiteName}"]\n[Black "${match.blackName}"]\n[Result "${result}"]\n\n${moveTokens} ${result}`.trim();
}
