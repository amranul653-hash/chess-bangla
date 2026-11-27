import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, Gamepad2, TrendingUp } from 'lucide-react';
import { useApp } from '../../lib/i18n/useTranslation';
import {
  buildOfflineDailyWinLossSeries,
  buildOfflineMatchTimelineSeries,
  buildOfflineModeBreakdown,
  filterOfflineMatchesByMode,
} from '../../lib/analytics/offlineMatchCharts';
import {
  computeOfflineMatchStats,
  isOfflineGameMode,
  type OfflineMatchModeFilter,
} from '../../lib/storage/offlineMatchStorage';
import type { GameSummary } from '../../types/chess';

type ChartViewMode = 'daily' | 'timeline' | 'mode';

export interface OfflineWinLossChartWidgetProps {
  matches: GameSummary[];
}

interface TooltipPayloadEntry {
  name?: string;
  value?: number;
  color?: string;
  dataKey?: string;
  payload?: Record<string, unknown>;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: TooltipPayloadEntry[];
  label?: string;
  language: 'bn' | 'en';
  viewMode: ChartViewMode;
}

const ChartTooltipCard: React.FC<CustomTooltipProps> = ({
  active,
  payload,
  label,
  language,
  viewMode,
}) => {
  if (!active || !payload || payload.length === 0) return null;

  const row = payload[0]?.payload as Record<string, unknown> | undefined;
  const subtitle =
    viewMode === 'timeline' && row?.matchTitle
      ? `${String(row.matchTitle)} · ${String(row.dateLabel ?? '')}`
      : viewMode === 'daily' && row?.total !== undefined
      ? language === 'bn'
        ? `মোট ${String(row.total)} ম্যাচ (জয়ের হার ${String(row.winRatePercent)}%)`
        : `${String(row.total)} matches (${String(row.winRatePercent)}% win rate)`
      : viewMode === 'mode' && row?.total !== undefined
      ? language === 'bn'
        ? `মোট ${String(row.total)} ম্যাচ (জয়ের হার ${String(row.winRatePercent)}%)`
        : `${String(row.total)} matches (${String(row.winRatePercent)}% win rate)`
      : null;

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-[#0B1220]/95 px-3.5 py-2.5 shadow-lg text-xs">
      <div className="font-bold text-slate-900 dark:text-white">{label}</div>
      {subtitle && (
        <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
          {subtitle}
        </div>
      )}
      <div className="mt-2 space-y-1">
        {payload.map((entry, idx) => (
          <div
            key={`${String(entry.dataKey ?? idx)}`}
            className="flex items-center justify-between gap-4 tabular-nums"
          >
            <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
              <span
                className="w-2.5 h-2.5 rounded-sm shrink-0"
                style={{ backgroundColor: entry.color || '#10b981' }}
              />
              <span>{entry.name}</span>
            </span>
            <span className="font-bold text-slate-900 dark:text-white">
              {entry.dataKey === 'cumulativeWinRate'
                ? `${entry.value ?? 0}%`
                : entry.value ?? 0}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

export const OfflineWinLossChartWidget: React.FC<OfflineWinLossChartWidgetProps> = ({
  matches,
}) => {
  const { language, settings } = useApp();
  const [modeFilter, setModeFilter] = useState<OfflineMatchModeFilter>('all');
  const [viewMode, setViewMode] = useState<ChartViewMode>('daily');

  const allOfflineMatches = useMemo(
    () => matches.filter((m) => isOfflineGameMode(m.mode)),
    [matches]
  );

  const filteredMatches = useMemo(
    () => filterOfflineMatchesByMode(allOfflineMatches, modeFilter),
    [allOfflineMatches, modeFilter]
  );

  const stats = useMemo(
    () => computeOfflineMatchStats(filteredMatches),
    [filteredMatches]
  );

  const dailySeries = useMemo(
    () => buildOfflineDailyWinLossSeries(filteredMatches, language),
    [filteredMatches, language]
  );

  const timelineSeries = useMemo(
    () => buildOfflineMatchTimelineSeries(filteredMatches, language),
    [filteredMatches, language]
  );

  const modeBreakdownSeries = useMemo(
    () => buildOfflineModeBreakdown(allOfflineMatches, language),
    [allOfflineMatches, language]
  );

  const isDark = settings.theme === 'dark';
  const gridStroke = isDark ? '#1e293b' : '#e2e8f0';
  const tickColor = isDark ? '#94a3b8' : '#64748b';

  const labels = {
    title: language === 'bn' ? 'অফলাইন জয়/পরাজয়ের ইতিহাস' : 'Offline Win / Loss History',
    subtitle:
      language === 'bn'
        ? 'লোকাল স্টোরেজ থেকে প্রাপ্ত অফলাইন ম্যাচগুলোর ফলাফল ও জয়ের হার'
        : 'Win, draw, and loss breakdown retrieved from local offline match storage',
    wins: language === 'bn' ? 'জয়' : 'Wins',
    draws: language === 'bn' ? 'ড্র' : 'Draws',
    losses: language === 'bn' ? 'পরাজয়' : 'Losses',
    winRate: language === 'bn' ? 'জয়ের হার' : 'Win Rate',
  };

  const viewTabs: Array<{ id: ChartViewMode; bn: string; en: string }> = [
    { id: 'daily', bn: 'তারিখ অনুযায়ী', en: 'By Date' },
    { id: 'timeline', bn: 'ম্যাচের ধারা', en: 'Match Trend' },
    { id: 'mode', bn: 'মোড অনুযায়ী', en: 'By Mode' },
  ];

  const modePills: Array<{ id: OfflineMatchModeFilter; bn: string; en: string }> = [
    { id: 'all', bn: 'সব মোড', en: 'All' },
    { id: 'local', bn: 'লোকাল', en: 'Local' },
    { id: 'lan', bn: 'অফলাইন LAN', en: 'LAN' },
    { id: 'computer', bn: 'কম্পিউটার', en: 'AI' },
  ];

  const activeHasData =
    viewMode === 'mode' ? allOfflineMatches.length > 0 : filteredMatches.length > 0;

  return (
    <section
      data-testid="offline-win-loss-chart"
      aria-label={labels.title}
      className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1729] p-5 sm:p-6 space-y-5"
    >
      {/* Header & View Switcher */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-emerald-500/15 text-emerald-500 shrink-0">
            <TrendingUp className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
              {labels.title}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {labels.subtitle}
            </p>
          </div>
        </div>

        <div
          role="tablist"
          aria-label={language === 'bn' ? 'চার্টের ধরন' : 'Chart view'}
          className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1220] p-1 self-start lg:self-auto"
        >
          {viewTabs.map((tab) => {
            const active = viewMode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`chart-view-${tab.id}`}
                onClick={() => setViewMode(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                  active
                    ? 'bg-emerald-500 text-slate-950'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                }`}
              >
                {language === 'bn' ? tab.bn : tab.en}
              </button>
            );
          })}
        </div>
      </div>

      {/* Mode Filters + KPI Summary */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label={language === 'bn' ? 'মোড ফিল্টার' : 'Mode filter'}
        >
          {modePills.map((pill) => {
            const selected = modeFilter === pill.id;
            const disabled = viewMode === 'mode';
            return (
              <button
                key={pill.id}
                type="button"
                aria-pressed={selected}
                disabled={disabled}
                data-testid={`chart-mode-${pill.id}`}
                onClick={() => setModeFilter(pill.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                  disabled
                    ? 'opacity-45 cursor-not-allowed border-slate-200 dark:border-slate-800 text-slate-400'
                    : selected
                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/40'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {language === 'bn' ? pill.bn : pill.en}
              </button>
            );
          })}
        </div>

        <div
          data-testid="chart-kpi-summary"
          className="grid grid-cols-4 gap-2 text-center sm:text-left"
        >
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1220] px-3 py-1.5">
            <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
              {labels.wins}
            </div>
            <div className="text-sm font-extrabold tabular-nums text-emerald-500">
              {stats.wins}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1220] px-3 py-1.5">
            <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
              {labels.losses}
            </div>
            <div className="text-sm font-extrabold tabular-nums text-rose-500">
              {stats.losses}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1220] px-3 py-1.5">
            <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
              {labels.draws}
            </div>
            <div className="text-sm font-extrabold tabular-nums text-amber-500">
              {stats.draws}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1220] px-3 py-1.5">
            <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
              {labels.winRate}
            </div>
            <div className="text-sm font-extrabold tabular-nums text-cyan-500">
              {stats.winRatePercent}%
            </div>
          </div>
        </div>
      </div>

      {/* Chart Area or Empty State */}
      {allOfflineMatches.length === 0 ? (
        <div
          data-testid="chart-empty-state"
          className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B1220]/70 py-10 px-4 text-center space-y-3"
        >
          <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center mx-auto">
            <BarChart3 className="w-5 h-5" />
          </div>
          <div className="text-sm font-semibold text-slate-700 dark:text-slate-200">
            {language === 'bn'
              ? 'জয়/পরাজয়ের চার্ট দেখতে একটি অফলাইন ম্যাচ সম্পন্ন করুন'
              : 'Complete an offline match to visualize your win/loss history'}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            {language === 'bn'
              ? 'লোকাল ১ বনাম ১, অফলাইন LAN অথবা কম্পিউটার ম্যাচ শেষ হলে লোকাল স্টোরেজ থেকে স্বয়ংক্রিয়ভাবে চার্ট তৈরি হবে।'
              : 'Finished Local 1v1, Offline LAN, and Vs Computer matches are automatically charted here.'}
          </p>
          <Link
            to="/play"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition-colors"
          >
            <Gamepad2 className="w-4 h-4" />
            <span>{language === 'bn' ? 'অফলাইনে খেলুন' : 'Play Offline Match'}</span>
          </Link>
        </div>
      ) : !activeHasData ? (
        <div
          data-testid="chart-filtered-empty-state"
          className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 py-10 px-4 text-center text-xs text-slate-500 dark:text-slate-400"
        >
          {language === 'bn'
            ? 'নির্বাচিত মোডে এখনো কোনো সম্পন্ন অফলাইন ম্যাচ নেই।'
            : 'No completed offline matches recorded for this mode yet.'}
        </div>
      ) : (
        <div className="w-full h-[270px] min-w-0" data-testid="recharts-container-wrap">
          <ResponsiveContainer width="100%" height={270} minWidth={0}>
            {viewMode === 'daily' ? (
              <BarChart
                data={dailySeries}
                margin={{ top: 10, right: 12, left: -16, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: tickColor, fontSize: 11 }}
                  axisLine={{ stroke: gridStroke }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: tickColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: isDark ? 'rgba(148, 163, 184, 0.08)' : 'rgba(15, 23, 42, 0.04)' }}
                  content={<ChartTooltipCard language={language} viewMode="daily" />}
                />
                <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                <Bar
                  dataKey="wins"
                  name={labels.wins}
                  stackId="wdl"
                  fill="#10b981"
                  maxBarSize={48}
                  stroke={isDark ? '#0E1729' : '#ffffff'}
                  strokeWidth={1.5}
                  radius={[4, 4, 4, 4]}
                  animationDuration={250}
                />
                <Bar
                  dataKey="draws"
                  name={labels.draws}
                  stackId="wdl"
                  fill="#f59e0b"
                  maxBarSize={48}
                  stroke={isDark ? '#0E1729' : '#ffffff'}
                  strokeWidth={1.5}
                  radius={[4, 4, 4, 4]}
                  animationDuration={250}
                />
                <Bar
                  dataKey="losses"
                  name={labels.losses}
                  stackId="wdl"
                  fill="#f43f5e"
                  maxBarSize={48}
                  stroke={isDark ? '#0E1729' : '#ffffff'}
                  strokeWidth={1.5}
                  radius={[4, 4, 4, 4]}
                  animationDuration={250}
                />
              </BarChart>
            ) : viewMode === 'timeline' ? (
              <ComposedChart
                data={timelineSeries}
                margin={{ top: 10, right: 8, left: 8, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis
                  dataKey="indexLabel"
                  tick={{ fill: tickColor, fontSize: 11 }}
                  axisLine={{ stroke: gridStroke }}
                  tickLine={false}
                />
                <YAxis
                  yAxisId="left"
                  hide
                  domain={[0, 1]}
                />
                <YAxis
                  yAxisId="rate"
                  orientation="right"
                  domain={[0, 100]}
                  tickFormatter={(v) => `${v}%`}
                  tick={{ fill: '#06b6d4', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: isDark ? 'rgba(148, 163, 184, 0.08)' : 'rgba(15, 23, 42, 0.04)' }}
                  content={<ChartTooltipCard language={language} viewMode="timeline" />}
                />
                <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                <Bar
                  yAxisId="left"
                  dataKey="wins"
                  name={labels.wins}
                  stackId="outcome"
                  fill="#10b981"
                  barSize={22}
                  radius={[4, 4, 0, 0]}
                  animationDuration={250}
                />
                <Bar
                  yAxisId="left"
                  dataKey="draws"
                  name={labels.draws}
                  stackId="outcome"
                  fill="#f59e0b"
                  barSize={22}
                  radius={[4, 4, 0, 0]}
                  animationDuration={250}
                />
                <Bar
                  yAxisId="left"
                  dataKey="losses"
                  name={labels.losses}
                  stackId="outcome"
                  fill="#f43f5e"
                  barSize={22}
                  radius={[4, 4, 0, 0]}
                  animationDuration={250}
                />
                <Line
                  yAxisId="rate"
                  type="monotone"
                  dataKey="cumulativeWinRate"
                  name={labels.winRate}
                  stroke="#06b6d4"
                  strokeWidth={2.5}
                  dot={{ r: 3.5, fill: '#06b6d4', strokeWidth: 0 }}
                  activeDot={{ r: 5 }}
                  animationDuration={250}
                />
              </ComposedChart>
            ) : (
              <BarChart
                data={modeBreakdownSeries}
                margin={{ top: 10, right: 12, left: -16, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: tickColor, fontSize: 11 }}
                  axisLine={{ stroke: gridStroke }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: tickColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: isDark ? 'rgba(148, 163, 184, 0.08)' : 'rgba(15, 23, 42, 0.04)' }}
                  content={<ChartTooltipCard language={language} viewMode="mode" />}
                />
                <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                <Bar
                  dataKey="wins"
                  name={labels.wins}
                  fill="#10b981"
                  radius={[6, 6, 0, 0]}
                  animationDuration={250}
                />
                <Bar
                  dataKey="draws"
                  name={labels.draws}
                  fill="#f59e0b"
                  radius={[6, 6, 0, 0]}
                  animationDuration={250}
                />
                <Bar
                  dataKey="losses"
                  name={labels.losses}
                  fill="#f43f5e"
                  radius={[6, 6, 0, 0]}
                  animationDuration={250}
                />
              </BarChart>
            )}
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
};
