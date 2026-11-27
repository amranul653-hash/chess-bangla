import {
  formatOfflineModeLabel,
  getMatchPerspectiveOutcome,
  isOfflineGameMode,
  type OfflineGameMode,
  type OfflineMatchModeFilter,
} from '../storage/offlineMatchStorage';
import type { GameSummary, Language } from '../../types/chess';

export interface OfflineWinLossDayPoint {
  dateKey: string;
  label: string;
  wins: number;
  losses: number;
  draws: number;
  total: number;
  netScore: number;
  cumulativeNet: number;
  winRatePercent: number;
}

export interface OfflineMatchTimelinePoint {
  matchId: string;
  indexLabel: string;
  matchTitle: string;
  dateLabel: string;
  mode: OfflineGameMode;
  outcome: 'win' | 'loss' | 'draw';
  wins: number;
  draws: number;
  losses: number;
  cumulativeScore: number;
  cumulativeWinRate: number;
}

export interface OfflineModeBreakdownPoint {
  mode: OfflineGameMode;
  label: string;
  wins: number;
  losses: number;
  draws: number;
  total: number;
  winRatePercent: number;
}

export function filterOfflineMatchesByMode(
  matches: GameSummary[],
  modeFilter: OfflineMatchModeFilter
): GameSummary[] {
  return matches.filter((match) => {
    if (!isOfflineGameMode(match.mode)) return false;
    if (modeFilter !== 'all' && match.mode !== modeFilter) return false;
    return true;
  });
}

function getLocalDateKeyFromIso(iso: string): string {
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) return '1970-01-01';
  const d = new Date(parsed);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatShortDateLabel(dateKey: string, language: Language): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return dateKey;
  const dateObj = new Date(y, m - 1, d);
  try {
    return dateObj.toLocaleDateString(language === 'bn' ? 'bn-BD' : 'en-US', {
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return `${m}/${d}`;
  }
}

export function sortOfflineMatchesOldestFirst(matches: GameSummary[]): GameSummary[] {
  return [...matches].sort((a, b) => {
    const tA = Date.parse(a.createdAt) || 0;
    const tB = Date.parse(b.createdAt) || 0;
    return tA - tB;
  });
}

export function buildOfflineDailyWinLossSeries(
  matches: GameSummary[],
  language: Language,
  maxDays = 14
): OfflineWinLossDayPoint[] {
  const ordered = sortOfflineMatchesOldestFirst(
    matches.filter((m) => isOfflineGameMode(m.mode))
  );
  if (ordered.length === 0) return [];

  const buckets = new Map<
    string,
    { wins: number; losses: number; draws: number; total: number }
  >();

  for (const match of ordered) {
    const key = getLocalDateKeyFromIso(match.createdAt);
    const current = buckets.get(key) ?? { wins: 0, losses: 0, draws: 0, total: 0 };
    const outcome = getMatchPerspectiveOutcome(match);
    if (outcome === 'win') current.wins += 1;
    else if (outcome === 'loss') current.losses += 1;
    else current.draws += 1;
    current.total += 1;
    buckets.set(key, current);
  }

  let runningNet = 0;
  const allPoints: OfflineWinLossDayPoint[] = Array.from(buckets.entries()).map(
    ([dateKey, counts]) => {
      const netScore = counts.wins - counts.losses;
      runningNet += netScore;
      const winRatePercent =
        counts.total > 0 ? Math.round((counts.wins / counts.total) * 100) : 0;
      return {
        dateKey,
        label: formatShortDateLabel(dateKey, language),
        wins: counts.wins,
        losses: counts.losses,
        draws: counts.draws,
        total: counts.total,
        netScore,
        cumulativeNet: runningNet,
        winRatePercent,
      };
    }
  );

  return maxDays > 0 ? allPoints.slice(-maxDays) : allPoints;
}

export function buildOfflineMatchTimelineSeries(
  matches: GameSummary[],
  language: Language,
  maxMatches = 20
): OfflineMatchTimelinePoint[] {
  const ordered = sortOfflineMatchesOldestFirst(
    matches.filter((m) => isOfflineGameMode(m.mode))
  );
  const sliced = maxMatches > 0 ? ordered.slice(-maxMatches) : ordered;

  let cumulativeScore = 0;
  let totalWins = 0;

  return sliced.map((match, idx) => {
    const outcome = getMatchPerspectiveOutcome(match);
    const wins = outcome === 'win' ? 1 : 0;
    const draws = outcome === 'draw' ? 1 : 0;
    const losses = outcome === 'loss' ? 1 : 0;

    cumulativeScore += wins - losses;
    totalWins += wins;
    const cumulativeWinRate = Math.round((totalWins / (idx + 1)) * 100);

    return {
      matchId: match.id,
      indexLabel: `#${idx + 1}`,
      matchTitle: `${match.whiteName} vs ${match.blackName}`,
      dateLabel: formatShortDateLabel(getLocalDateKeyFromIso(match.createdAt), language),
      mode: match.mode as OfflineGameMode,
      outcome,
      wins,
      draws,
      losses,
      cumulativeScore,
      cumulativeWinRate,
    };
  });
}

export function buildOfflineModeBreakdown(
  matches: GameSummary[],
  language: Language
): OfflineModeBreakdownPoint[] {
  const modes: OfflineGameMode[] = ['local', 'lan', 'computer'];
  const counts: Record<OfflineGameMode, { wins: number; losses: number; draws: number }> = {
    local: { wins: 0, losses: 0, draws: 0 },
    lan: { wins: 0, losses: 0, draws: 0 },
    computer: { wins: 0, losses: 0, draws: 0 },
  };

  for (const match of matches) {
    if (!isOfflineGameMode(match.mode)) continue;
    const outcome = getMatchPerspectiveOutcome(match);
    if (outcome === 'win') counts[match.mode].wins += 1;
    else if (outcome === 'loss') counts[match.mode].losses += 1;
    else counts[match.mode].draws += 1;
  }

  return modes.map((mode) => {
    const { wins, losses, draws } = counts[mode];
    const total = wins + losses + draws;
    return {
      mode,
      label: formatOfflineModeLabel(mode, language),
      wins,
      losses,
      draws,
      total,
      winRatePercent: total > 0 ? Math.round((wins / total) * 100) : 0,
    };
  });
}
