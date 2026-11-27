import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Award,
  BookOpen,
  CalendarCheck,
  CheckCircle2,
  Compass,
  Crown,
  Flag,
  Flame,
  Gamepad2,
  Lightbulb,
  Lock,
  Puzzle,
  SearchCheck,
  Swords,
  Trophy,
} from 'lucide-react';
import { ACHIEVEMENTS_DATA } from '../data/achievements';
import { getLevelForXp } from '../config/xp';
import { OfflineMatchHistory } from '../components/chess/OfflineMatchHistory';
import { OfflineWinLossChartWidget } from '../components/chess/OfflineWinLossChartWidget';
import { useApp } from '../lib/i18n/useTranslation';
import { listOfflineMatches } from '../lib/storage/offlineMatchStorage';
import type { GameSummary } from '../types/chess';

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  Flag,
  Trophy,
  Crown,
  Lightbulb,
  Flame,
  BookOpen,
  Compass,
  Swords,
  SearchCheck,
  CalendarCheck,
  Award,
};

export const ProgressPage: React.FC = () => {
  const { language, t, progress } = useApp();
  const navigate = useNavigate();
  const [offlineMatches, setOfflineMatches] = useState<GameSummary[]>([]);

  useEffect(() => {
    const syncMatches = () => {
      setOfflineMatches(listOfflineMatches());
    };
    syncMatches();
    window.addEventListener('storage', syncMatches);
    return () => window.removeEventListener('storage', syncMatches);
  }, []);

  const savedCount = offlineMatches.length;

  const levelInfo = getLevelForXp(progress.xp);
  const weekLabels =
    language === 'bn'
      ? ['সোম', 'মঙ্গল', 'বুধ', 'বৃহ', 'শুক্র', 'শনি', 'রবি']
      : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  const maxWeekly = Math.max(20, ...progress.weeklyMinutes);

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1729] p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">
              {t.progress.title}
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              {t.progress.demoNote}
            </p>
          </div>
          <div className="text-left sm:text-right shrink-0">
            <div className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
              {language === 'bn' ? `ধাপ ${levelInfo.current.level}` : `Level ${levelInfo.current.level}`}
            </div>
            <div className="text-lg font-extrabold text-slate-900 dark:text-white">
              {language === 'bn' ? levelInfo.current.titleBn : levelInfo.current.titleEn}
            </div>
          </div>
        </div>

        {/* XP Level Progress Bar */}
        <div className="mt-5">
          <div className="flex items-center justify-between text-xs font-semibold mb-2">
            <span className="text-slate-600 dark:text-slate-300 tabular-nums">
              {progress.xp} XP
            </span>
            <span className="text-slate-500 dark:text-slate-400 tabular-nums">
              {levelInfo.next
                ? language === 'bn'
                  ? `পরবর্তী ধাপ (${levelInfo.next.titleBn}): আরও ${levelInfo.xpToNext} XP`
                  : `Next (${levelInfo.next.titleEn}): ${levelInfo.xpToNext} XP left`
                : language === 'bn'
                ? 'সর্বোচ্চ ধাপ অর্জিত'
                : 'Max level reached'}
            </span>
          </div>
          <div className="h-3 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all duration-300"
              style={{ width: `${levelInfo.progressPercent}%` }}
            />
          </div>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1729] p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
            <Flame className="w-4 h-4 text-amber-500" />
            <span>{t.progress.streak}</span>
          </div>
          <div className="mt-2 text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white">
            {progress.currentStreak} {t.dashboard.daysUnit}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {language === 'bn'
              ? `সর্বোচ্চ: ${progress.longestStreak} দিন`
              : `Best: ${progress.longestStreak} days`}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1729] p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
            <BookOpen className="w-4 h-4 text-emerald-500" />
            <span>{t.progress.lessonsCompleted}</span>
          </div>
          <div className="mt-2 text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white">
            {progress.completedLessonIds.length}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {language === 'bn'
              ? `কুইজ উত্তীর্ণ: ${progress.passedQuizLessonIds.length}`
              : `Quizzes passed: ${progress.passedQuizLessonIds.length}`}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1729] p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
            <Puzzle className="w-4 h-4 text-cyan-500" />
            <span>{t.progress.puzzlesSolved}</span>
          </div>
          <div className="mt-2 text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white">
            {progress.solvedPuzzleIds.length}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {language === 'bn'
              ? `পাজল রেটিং: ${progress.puzzleRating}`
              : `Puzzle rating: ${progress.puzzleRating}`}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1729] p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
            <Gamepad2 className="w-4 h-4 text-indigo-400" />
            <span>{t.progress.gamesPlayed}</span>
          </div>
          <div className="mt-2 text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white">
            {progress.gamesPlayed}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {progress.gamesWon}W · {progress.gamesLost}L · {progress.gamesDrawn}D ·{' '}
            {language === 'bn' ? `সংরক্ষিত ${savedCount}` : `${savedCount} saved`}
          </div>
        </div>
      </div>

      {/* Offline Win/Loss History Recharts Widget */}
      <OfflineWinLossChartWidget matches={offlineMatches} />

      {/* Weekly Practice SVG Bar Chart */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1729] p-5 sm:p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            {t.progress.weeklyPractice}
          </h3>
          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {language === 'bn'
              ? `আজ: ${progress.dailyPracticeMinutes} / ১৫ মিনিট`
              : `Today: ${progress.dailyPracticeMinutes} / 15 min`}
          </span>
        </div>
        <div className="w-full overflow-x-auto">
          <svg
            viewBox="0 0 560 170"
            className="w-full min-w-[360px] h-44"
            role="img"
            aria-label={t.progress.weeklyPractice}
          >
            {progress.weeklyMinutes.map((mins, idx) => {
              const barH = Math.max(6, Math.round((mins / maxWeekly) * 110));
              const x = 22 + idx * 76;
              const y = 132 - barH;
              return (
                <g key={weekLabels[idx]}>
                  <rect
                    x={x}
                    y={22}
                    width={42}
                    height={110}
                    rx={8}
                    className="fill-slate-100 dark:fill-slate-800/70"
                  />
                  <rect
                    x={x}
                    y={y}
                    width={42}
                    height={barH}
                    rx={8}
                    className="fill-emerald-500"
                  />
                  <text
                    x={x + 21}
                    y={y - 6}
                    textAnchor="middle"
                    className="fill-slate-500 dark:fill-slate-400 text-[11px] font-semibold"
                  >
                    {mins}
                  </text>
                  <text
                    x={x + 21}
                    y={154}
                    textAnchor="middle"
                    className="fill-slate-600 dark:fill-slate-300 text-[11px] font-semibold"
                  >
                    {weekLabels[idx]}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      {/* Achievements */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1729] p-5 sm:p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            {t.progress.achievements}
          </h3>
          <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
            {progress.unlockedAchievementCodes.length} / {ACHIEVEMENTS_DATA.length}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {ACHIEVEMENTS_DATA.map((ach) => {
            const unlocked = progress.unlockedAchievementCodes.includes(ach.code);
            const Icon = ICON_MAP[ach.icon] ?? Trophy;
            return (
              <div
                key={ach.code}
                className={`rounded-xl border p-4 transition-colors ${
                  unlocked
                    ? 'border-emerald-500/40 bg-emerald-500/5'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 opacity-75'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      unlocked
                        ? 'bg-emerald-500/20 text-emerald-500'
                        : 'bg-slate-200 dark:bg-slate-800 text-slate-400'
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                        {language === 'bn' ? ach.titleBn : ach.titleEn}
                      </h4>
                      {unlocked ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                      ) : (
                        <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      )}
                    </div>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                      {language === 'bn' ? ach.descriptionBn : ach.descriptionEn}
                    </p>
                    <div className="mt-2 text-[11px] font-bold text-amber-500 tabular-nums">
                      +{ach.xpReward} XP
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
      {/* Completed Offline Matches Tracker */}
      <OfflineMatchHistory
        matches={offlineMatches}
        compact
        onReplay={(match) => navigate(`/play?mode=saved&replay=${encodeURIComponent(match.id)}`)}
        onReview={(match) => navigate(`/play?mode=saved&review=${encodeURIComponent(match.id)}`)}
      />
    </div>
  );
};
