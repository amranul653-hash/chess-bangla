import React, { useMemo, useState } from 'react';
import {
  Bot,
  Check,
  Copy,
  Download,
  History,
  Play,
  Search,
  SearchCheck,
  Trash2,
  Trophy,
  Users,
  Wifi,
} from 'lucide-react';
import { useApp } from '../../lib/i18n/useTranslation';
import {
  computeOfflineMatchStats,
  exportOfflineMatchPgn,
  formatMatchDuration,
  formatOfflineModeLabel,
  formatResultReasonLabel,
  getMatchPerspectiveOutcome,
  isOfflineGameMode,
  type OfflineMatchModeFilter,
  type OfflineMatchOutcomeFilter,
} from '../../lib/storage/offlineMatchStorage';
import type { GameSummary } from '../../types/chess';

export interface OfflineMatchHistoryProps {
  matches: GameSummary[];
  compact?: boolean;
  onReplay: (match: GameSummary) => void;
  onReview: (match: GameSummary) => void;
  onDelete?: (matchId: string) => void;
  onClearAll?: () => void;
}

export const OfflineMatchHistory: React.FC<OfflineMatchHistoryProps> = ({
  matches,
  compact = false,
  onReplay,
  onReview,
  onDelete,
  onClearAll,
}) => {
  const { language, t } = useApp();
  const [modeFilter, setModeFilter] = useState<OfflineMatchModeFilter>('all');
  const [outcomeFilter, setOutcomeFilter] = useState<OfflineMatchOutcomeFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedMatchId, setCopiedMatchId] = useState<string | null>(null);

  const offlineOnly = useMemo(
    () => matches.filter((m) => isOfflineGameMode(m.mode)),
    [matches]
  );

  const stats = useMemo(() => computeOfflineMatchStats(offlineOnly), [offlineOnly]);

  const filteredMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return offlineOnly.filter((match) => {
      if (modeFilter !== 'all' && match.mode !== modeFilter) return false;
      if (outcomeFilter !== 'all' && getMatchPerspectiveOutcome(match) !== outcomeFilter) {
        return false;
      }
      if (q) {
        const hay = `${match.whiteName} ${match.blackName} ${match.reason} ${match.pgn}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [offlineOnly, modeFilter, outcomeFilter, searchQuery]);

  const visibleMatches = compact ? filteredMatches.slice(0, 6) : filteredMatches;

  const handleCopyPgn = async (match: GameSummary) => {
    try {
      await navigator.clipboard.writeText(exportOfflineMatchPgn(match));
      setCopiedMatchId(match.id);
      window.setTimeout(() => {
        setCopiedMatchId((prev) => (prev === match.id ? null : prev));
      }, 1600);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleDownloadPgn = (match: GameSummary) => {
    const pgn = exportOfflineMatchPgn(match);
    const blob = new Blob([pgn], { type: 'application/x-chess-pgn;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${match.id}.pgn`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const outcomeBadge = (match: GameSummary) => {
    const outcome = getMatchPerspectiveOutcome(match);
    if (outcome === 'win') {
      return {
        label: language === 'bn' ? 'জয়' : 'Win',
        cls: 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30',
      };
    }
    if (outcome === 'loss') {
      return {
        label: language === 'bn' ? 'পরাজয়' : 'Loss',
        cls: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
      };
    }
    return {
      label: language === 'bn' ? 'ড্র' : 'Draw',
      cls: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
    };
  };

  const modeIcon = (mode: GameSummary['mode']) => {
    if (mode === 'lan') return <Wifi className="w-3.5 h-3.5 text-cyan-400 shrink-0" />;
    if (mode === 'computer') return <Bot className="w-3.5 h-3.5 text-emerald-400 shrink-0" />;
    return <Users className="w-3.5 h-3.5 text-amber-400 shrink-0" />;
  };

  return (
    <section
      data-testid="offline-match-history"
      aria-label={language === 'bn' ? 'অফলাইন ম্যাচের ইতিহাস' : 'Offline Match History'}
      className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10192B] p-5 sm:p-6 space-y-5"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-emerald-500/15 text-emerald-500">
            <History className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              {language === 'bn' ? 'সম্পন্ন অফলাইন ম্যাচসমূহ' : 'Completed Offline Matches'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {language === 'bn'
                ? 'লোকাল, LAN ও কম্পিউটারের বিরুদ্ধে খেলা ম্যাচগুলো রিপ্লে ও পর্যালোচনা করুন।'
                : 'Replay and review your locally saved Local, LAN, and Vs Computer matches.'}
            </p>
          </div>
        </div>

        {!compact && offlineOnly.length > 0 && onClearAll && (
          <button
            type="button"
            data-testid="offline-history-clear-btn"
            onClick={onClearAll}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-500/40 text-rose-400 text-xs font-semibold hover:bg-rose-500/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{language === 'bn' ? 'সব মুছুন' : 'Clear All'}</span>
          </button>
        )}
      </div>

      {/* Stats Summary Cards */}
      <div
        data-testid="offline-history-stats"
        className="grid grid-cols-2 sm:grid-cols-4 gap-3"
      >
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1220] p-3">
          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            {language === 'bn' ? 'মোট অফলাইন ম্যাচ' : 'Total Offline'}
          </div>
          <div className="text-xl font-extrabold tabular-nums mt-0.5 text-slate-900 dark:text-white">
            {stats.total}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
            {stats.byMode.local} Local · {stats.byMode.lan} LAN · {stats.byMode.computer} AI
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1220] p-3">
          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            {language === 'bn' ? 'জয় / ড্র / পরাজয়' : 'W / D / L'}
          </div>
          <div className="text-xl font-extrabold tabular-nums mt-0.5 text-emerald-500">
            {stats.wins}W · {stats.draws}D · {stats.losses}L
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
            {language === 'bn'
              ? `জয়ের হার ${stats.winRatePercent}%`
              : `${stats.winRatePercent}% win rate`}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1220] p-3">
          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            {language === 'bn' ? 'কিস্তিমাত ও চাল' : 'Checkmates & Moves'}
          </div>
          <div className="text-xl font-extrabold tabular-nums mt-0.5 text-amber-400 flex items-center gap-1.5">
            <Trophy className="w-4 h-4 shrink-0" />
            <span>{stats.checkmates}</span>
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
            {stats.totalMoves} {language === 'bn' ? 'মোট চাল' : 'total moves'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1220] p-3">
          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            {language === 'bn' ? 'পর্যালোচিত ম্যাচ' : 'Reviewed Matches'}
          </div>
          <div className="text-xl font-extrabold tabular-nums mt-0.5 text-cyan-400">
            {stats.reviewedCount}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
            {stats.total > 0
              ? formatMatchDuration(stats.totalDurationMs, language)
              : language === 'bn'
              ? '০ সেকেন্ড'
              : '0s'}
          </div>
        </div>
      </div>

      {/* Filters */}
      {offlineOnly.length > 0 && !compact && (
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by mode">
            {(
              [
                { id: 'all', bn: 'সব মোড', en: 'All Modes' },
                { id: 'local', bn: 'লোকাল', en: 'Local 1v1' },
                { id: 'lan', bn: 'অফলাইন LAN', en: 'Offline LAN' },
                { id: 'computer', bn: 'কম্পিউটার', en: 'Vs Computer' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                data-testid={`offline-filter-mode-${item.id}`}
                onClick={() => setModeFilter(item.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                  modeFilter === item.id
                    ? 'bg-emerald-500 text-slate-950 border-emerald-500'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {language === 'bn' ? item.bn : item.en}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label={language === 'bn' ? 'ফলাফল অনুযায়ী বাছাই' : 'Filter by outcome'}
              data-testid="offline-filter-outcome"
              value={outcomeFilter}
              onChange={(e) => setOutcomeFilter(e.target.value as OfflineMatchOutcomeFilter)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] text-xs font-semibold"
            >
              <option value="all">{language === 'bn' ? 'সব ফলাফল' : 'All Results'}</option>
              <option value="win">{language === 'bn' ? 'জয়' : 'Wins'}</option>
              <option value="draw">{language === 'bn' ? 'ড্র' : 'Draws'}</option>
              <option value="loss">{language === 'bn' ? 'পরাজয়' : 'Losses'}</option>
            </select>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                data-testid="offline-filter-search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={language === 'bn' ? 'খেলোয়াড় খুঁজুন…' : 'Search player…'}
                className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] text-xs w-44 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              />
            </div>
          </div>
        </div>
      )}

      {/* Match List */}
      {offlineOnly.length === 0 ? (
        <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
          {language === 'bn'
            ? 'এখনো কোনো অফলাইন ম্যাচ সম্পন্ন হয়নি। লোকাল, LAN বা কম্পিউটার ম্যাচ শেষ করলে এখানে স্বয়ংক্রিয়ভাবে সংরক্ষিত হবে।'
            : 'No completed offline matches yet. Finish a Local, Offline LAN, or Vs Computer match to review it here.'}
        </div>
      ) : visibleMatches.length === 0 ? (
        <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
          {language === 'bn'
            ? 'এই ফিল্টারে কোনো ম্যাচ পাওয়া যায়নি।'
            : 'No offline matches match the selected filters.'}
        </div>
      ) : (
        <div className="space-y-2.5">
          {visibleMatches.map((match) => {
            const badge = outcomeBadge(match);
            const reasonText = formatResultReasonLabel(match.reason, language);
            const modeLabel = isOfflineGameMode(match.mode)
              ? formatOfflineModeLabel(match.mode, language, match.computerDifficulty)
              : match.mode;

            return (
              <div
                key={match.id}
                data-testid="offline-match-card"
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1220] flex flex-col lg:flex-row lg:items-center justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    {modeIcon(match.mode)}
                    <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                      {match.whiteName} vs {match.blackName}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400">
                      {match.result}
                    </span>
                    <span className={`px-2 py-0.5 rounded border text-[11px] font-bold ${badge.cls}`}>
                      {badge.label}
                    </span>
                    {match.review && (
                      <span className="px-2 py-0.5 rounded border border-cyan-500/30 bg-cyan-500/10 text-cyan-400 text-[11px] font-bold tabular-nums">
                        {Math.round(match.review.accuracyWhite)}% / {Math.round(match.review.accuracyBlack)}%
                      </span>
                    )}
                  </div>

                  <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
                    <span>{modeLabel}</span>
                    <span>·</span>
                    <span>{reasonText}</span>
                    <span>·</span>
                    <span>
                      {match.moveCount} {language === 'bn' ? 'চাল' : 'moves'}
                    </span>
                    <span>·</span>
                    <span>{formatMatchDuration(match.durationMs, language)}</span>
                    <span>·</span>
                    <span>{new Date(match.createdAt).toLocaleDateString()}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    data-testid={`offline-replay-btn-${match.id}`}
                    onClick={() => onReplay(match)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/15 text-emerald-500 text-xs font-bold hover:bg-emerald-500/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>{language === 'bn' ? 'রিপ্লে' : 'Replay'}</span>
                  </button>

                  <button
                    type="button"
                    data-testid={`offline-review-btn-${match.id}`}
                    onClick={() => onReview(match)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-500/40 text-amber-400 text-xs font-bold hover:bg-amber-500/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                  >
                    <SearchCheck className="w-3.5 h-3.5" />
                    <span>{t.play.reviewGame}</span>
                  </button>

                  {!compact && (
                    <>
                      <button
                        type="button"
                        aria-label="Copy PGN"
                        onClick={() => void handleCopyPgn(match)}
                        className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800"
                        title={language === 'bn' ? 'PGN কপি করুন' : 'Copy PGN'}
                      >
                        {copiedMatchId === match.id ? (
                          <Check className="w-3.5 h-3.5 text-emerald-500" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>

                      <button
                        type="button"
                        aria-label="Download PGN"
                        onClick={() => handleDownloadPgn(match)}
                        className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800"
                        title={language === 'bn' ? 'PGN ডাউনলোড' : 'Download PGN'}
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>

                      {onDelete && (
                        <button
                          type="button"
                          aria-label={`Delete match ${match.id}`}
                          onClick={() => onDelete(match.id)}
                          className="p-2 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
