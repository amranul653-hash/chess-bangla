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
  Sparkles,
  Sun,
  Swords,
  Timer,
  Trophy,
  Zap,
} from 'lucide-react';
import { ACHIEVEMENTS_DATA } from '../data/achievements';
import { getLevelForXp } from '../config/xp';
import { OfflineMatchHistory } from '../components/chess/OfflineMatchHistory';
import { OfflineWinLossChartWidget } from '../components/chess/OfflineWinLossChartWidget';
import { UserAvatar } from '../components/ui/GoogleBrandIcon';
import { resolveGreetingName } from '../lib/auth/userProfileHelpers';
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

const BangladeshFlagBadge: React.FC = () => (
  <svg
    viewBox="0 0 24 16"
    className="w-5 h-3.5 rounded-[2px] shrink-0 shadow-sm border border-black/20"
    aria-label="Bangladesh"
  >
    <rect width="24" height="16" fill="#006A4E" />
    <circle cx="10.8" cy="8" r="4.5" fill="#F42A41" />
  </svg>
);

export const ProgressPage: React.FC = () => {
  const { language, t, progress, user } = useApp();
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
  const displayName = resolveGreetingName(user, t.guestPlayer);
  const weekLabels =
    language === 'bn'
      ? ['সোম', 'মঙ্গল', 'বুধ', 'বৃহ', 'শুক্র', 'শনি', 'রবি']
      : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  const maxWeekly = Math.max(20, ...progress.weeklyMinutes);

  const ratingCards = [
    {
      key: 'bullet',
      label: language === 'bn' ? 'বুলেট' : 'Bullet',
      rating: user.ratings?.bullet ?? 400,
      icon: Sparkles,
      colorClass: 'text-orange-400',
    },
    {
      key: 'blitz',
      label: language === 'bn' ? 'ব্লিৎজ' : 'Blitz',
      rating: user.ratings?.blitz ?? 400,
      icon: Zap,
      colorClass: 'text-amber-400',
    },
    {
      key: 'rapid',
      label: language === 'bn' ? 'র‍্যাপিড' : 'Rapid',
      rating: user.ratings?.rapid ?? 400,
      icon: Timer,
      colorClass: 'text-[#81B64C]',
    },
    {
      key: 'daily',
      label: language === 'bn' ? 'ডেইলি' : 'Daily',
      rating: user.ratings?.daily ?? 400,
      icon: Sun,
      colorClass: 'text-yellow-400',
    },
  ];

  const joinedLabel = (() => {
    try {
      const createdAt = (user as { createdAt?: string }).createdAt;
      return new Date(createdAt || Date.now()).toLocaleDateString(
        language === 'bn' ? 'bn-BD' : 'en-US',
        {
          month: 'short',
          year: 'numeric',
        }
      );
    } catch {
      return '2026';
    }
  })();

  return (
    <div className="space-y-5">
      {/* Profile Hero Header */}
      <section className="rounded-2xl border border-[#E2DFD9] dark:border-[#3D3A36] bg-white dark:bg-[#302E2B] overflow-hidden">
        {/* Subtle Checkered Chessboard Backdrop */}
        <div
          className="h-20 sm:h-24 w-full relative overflow-hidden border-b border-[#E2DFD9] dark:border-[#3D3A36]"
          style={{
            backgroundColor: '#769656',
            backgroundImage:
              'linear-gradient(45deg, #EEEED2 25%, transparent 25%), linear-gradient(-45deg, #EEEED2 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #EEEED2 75%), linear-gradient(-45deg, transparent 75%, #EEEED2 75%)',
            backgroundSize: '44px 44px',
            backgroundPosition: '0 0, 0 22px, 22px -22px, -22px 0',
          }}
        >
          <div className="absolute inset-0 bg-gradient-to-b from-black/25 via-black/35 to-[#302E2B]/85 dark:to-[#302E2B]/90" />
        </div>

        <div className="px-5 sm:px-6 pb-5 sm:pb-6 -mt-9 relative z-10">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="flex items-end gap-4 min-w-0">
              <div className="relative shrink-0">
                <div className="rounded-2xl p-1 bg-white dark:bg-[#302E2B] shadow-lg">
                  <UserAvatar
                    photoURL={user.photoURL}
                    displayName={displayName}
                    isGuest={user.isGuest}
                    sizeClass="w-16 h-16 sm:w-20 sm:h-20"
                    roundedClass="rounded-xl"
                  />
                </div>
                <span
                  aria-hidden="true"
                  className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-[#81B64C] border-[3px] border-white dark:border-[#302E2B]"
                />
              </div>

              <div className="min-w-0 pb-1">
                <div className="flex items-center gap-2">
                  <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white truncate">
                    {displayName}
                  </h2>
                  <BangladeshFlagBadge />
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-[#A9A6A0]">
                  <span className="font-semibold">@{user.username}</span>
                  <span>·</span>
                  <span>
                    {language === 'bn' ? `সদস্য: ${joinedLabel}` : `Joined ${joinedLabel}`}
                  </span>
                </div>
              </div>
            </div>

            <div className="text-left sm:text-right shrink-0">
              <div className="text-xs font-bold text-[#5C8B2F] dark:text-[#81B64C]">
                {language === 'bn' ? `ধাপ ${levelInfo.current.level}` : `Level ${levelInfo.current.level}`}
              </div>
              <div className="text-lg font-extrabold text-slate-900 dark:text-white">
                {language === 'bn' ? levelInfo.current.titleBn : levelInfo.current.titleEn}
              </div>
            </div>
          </div>

          {/* 3-Column Quick Profile Stat Tiles */}
          <div className="mt-5 grid grid-cols-3 gap-2.5">
            <div className="rounded-xl bg-[#F4F3EF] dark:bg-[#262421] border border-[#E2DFD9] dark:border-[#3D3A36] p-3 text-center">
              <div className="flex items-center justify-center gap-1.5 text-sm sm:text-base font-extrabold text-slate-900 dark:text-white tabular-nums">
                <Flame className="w-4 h-4 text-amber-400 shrink-0" />
                <span>
                  {progress.currentStreak} {t.dashboard.daysUnit}
                </span>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-[#9E9B95] mt-0.5">
                {t.progress.streak}
              </div>
            </div>
            <div className="rounded-xl bg-[#F4F3EF] dark:bg-[#262421] border border-[#E2DFD9] dark:border-[#3D3A36] p-3 text-center">
              <div className="flex items-center justify-center gap-1.5 text-sm sm:text-base font-extrabold text-slate-900 dark:text-white tabular-nums">
                <Puzzle className="w-4 h-4 text-[#81B64C] shrink-0" />
                <span>{progress.solvedPuzzleIds.length}</span>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-[#9E9B95] mt-0.5">
                {t.progress.puzzlesSolved}
              </div>
            </div>
            <div className="rounded-xl bg-[#F4F3EF] dark:bg-[#262421] border border-[#E2DFD9] dark:border-[#3D3A36] p-3 text-center">
              <div className="flex items-center justify-center gap-1.5 text-sm sm:text-base font-extrabold text-slate-900 dark:text-white tabular-nums">
                <Trophy className="w-4 h-4 text-amber-400 shrink-0" />
                <span>{progress.puzzleRating}</span>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-[#9E9B95] mt-0.5">
                {language === 'bn' ? 'পাজল রেটিং' : 'Puzzle Rating'}
              </div>
            </div>
          </div>

          {/* XP Level Progress Bar */}
          <div className="mt-5">
            <div className="flex items-center justify-between text-xs font-semibold mb-2">
              <span className="text-slate-700 dark:text-[#D9D6D0] tabular-nums">
                {progress.xp} XP
              </span>
              <span className="text-slate-500 dark:text-[#9E9B95] tabular-nums">
                {levelInfo.next
                  ? language === 'bn'
                    ? `পরবর্তী ধাপ (${levelInfo.next.titleBn}): আরও ${levelInfo.xpToNext} XP`
                    : `Next (${levelInfo.next.titleEn}): ${levelInfo.xpToNext} XP left`
                  : language === 'bn'
                  ? 'সর্বোচ্চ ধাপ অর্জিত'
                  : 'Max level reached'}
              </span>
            </div>
            <div className="h-3 w-full rounded-full bg-[#ECEAE4] dark:bg-[#21201D] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#81B64C] transition-all duration-300"
                style={{ width: `${levelInfo.progressPercent}%` }}
              />
            </div>
          </div>

          <p className="mt-3 text-xs text-slate-500 dark:text-[#9E9B95]">
            {t.progress.demoNote}
          </p>
        </div>
      </section>

      {/* Ratings Grid (Bullet / Blitz / Rapid / Daily) */}
      <section className="rounded-2xl border border-[#E2DFD9] dark:border-[#3D3A36] bg-white dark:bg-[#302E2B] p-5">
        <div className="flex items-center justify-between mb-3.5">
          <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
            {language === 'bn' ? 'রেটিংস' : 'Ratings'}
          </h3>
          <span className="text-xs text-slate-500 dark:text-[#9E9B95]">
            {language === 'bn' ? 'লাইভ ও প্রশিক্ষণ রেটিং' : 'Live & training ratings'}
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {ratingCards.map((rc) => {
            const Icon = rc.icon;
            return (
              <div
                key={rc.key}
                className="rounded-xl bg-[#F4F3EF] dark:bg-[#262421] border border-[#E2DFD9] dark:border-[#3D3A36] p-3.5 flex flex-col items-center text-center"
              >
                <Icon className={`w-6 h-6 ${rc.colorClass}`} />
                <div className="mt-2 text-xs font-semibold text-slate-500 dark:text-[#9E9B95]">
                  {rc.label}
                </div>
                <div className="mt-0.5 text-lg font-extrabold tabular-nums text-slate-900 dark:text-white">
                  {rc.rating}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-[#E2DFD9] dark:border-[#3D3A36] bg-white dark:bg-[#302E2B] p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-[#9E9B95]">
            <Flame className="w-4 h-4 text-amber-500" />
            <span>{t.progress.streak}</span>
          </div>
          <div className="mt-2 text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white">
            {progress.currentStreak} {t.dashboard.daysUnit}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-[#9E9B95] tabular-nums">
            {language === 'bn'
              ? `সর্বোচ্চ: ${progress.longestStreak} দিন`
              : `Best: ${progress.longestStreak} days`}
          </div>
        </div>

        <div className="rounded-2xl border border-[#E2DFD9] dark:border-[#3D3A36] bg-white dark:bg-[#302E2B] p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-[#9E9B95]">
            <BookOpen className="w-4 h-4 text-[#81B64C]" />
            <span>{t.progress.lessonsCompleted}</span>
          </div>
          <div className="mt-2 text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white">
            {progress.completedLessonIds.length}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-[#9E9B95] tabular-nums">
            {language === 'bn'
              ? `কুইজ উত্তীর্ণ: ${progress.passedQuizLessonIds.length}`
              : `Quizzes passed: ${progress.passedQuizLessonIds.length}`}
          </div>
        </div>

        <div className="rounded-2xl border border-[#E2DFD9] dark:border-[#3D3A36] bg-white dark:bg-[#302E2B] p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-[#9E9B95]">
            <Puzzle className="w-4 h-4 text-sky-400" />
            <span>{t.progress.puzzlesSolved}</span>
          </div>
          <div className="mt-2 text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white">
            {progress.solvedPuzzleIds.length}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-[#9E9B95] tabular-nums">
            {language === 'bn'
              ? `পাজল রেটিং: ${progress.puzzleRating}`
              : `Puzzle rating: ${progress.puzzleRating}`}
          </div>
        </div>

        <div className="rounded-2xl border border-[#E2DFD9] dark:border-[#3D3A36] bg-white dark:bg-[#302E2B] p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-[#9E9B95]">
            <Gamepad2 className="w-4 h-4 text-amber-400" />
            <span>{t.progress.gamesPlayed}</span>
          </div>
          <div className="mt-2 text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white">
            {progress.gamesPlayed}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-[#9E9B95] tabular-nums">
            {progress.gamesWon}W · {progress.gamesLost}L · {progress.gamesDrawn}D ·{' '}
            {language === 'bn' ? `সংরক্ষিত ${savedCount}` : `${savedCount} saved`}
          </div>
        </div>
      </div>

      {/* Offline Win/Loss History Recharts Widget */}
      <OfflineWinLossChartWidget matches={offlineMatches} />

      {/* Weekly Practice SVG Bar Chart */}
      <div className="rounded-2xl border border-[#E2DFD9] dark:border-[#3D3A36] bg-white dark:bg-[#302E2B] p-5 sm:p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            {t.progress.weeklyPractice}
          </h3>
          <span className="text-xs text-slate-500 dark:text-[#9E9B95] tabular-nums">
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
                    className="fill-[#ECEAE4] dark:fill-[#262421]"
                  />
                  <rect
                    x={x}
                    y={y}
                    width={42}
                    height={barH}
                    rx={8}
                    fill="#81B64C"
                  />
                  <text
                    x={x + 21}
                    y={y - 6}
                    textAnchor="middle"
                    className="fill-slate-500 dark:fill-[#A9A6A0] text-[11px] font-semibold"
                  >
                    {mins}
                  </text>
                  <text
                    x={x + 21}
                    y={154}
                    textAnchor="middle"
                    className="fill-slate-600 dark:fill-[#D9D6D0] text-[11px] font-semibold"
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
      <div className="rounded-2xl border border-[#E2DFD9] dark:border-[#3D3A36] bg-white dark:bg-[#302E2B] p-5 sm:p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            {t.progress.achievements}
          </h3>
          <span className="text-xs font-bold text-[#5C8B2F] dark:text-[#81B64C] tabular-nums">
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
                    ? 'border-[#81B64C]/50 bg-[#81B64C]/10'
                    : 'border-[#E2DFD9] dark:border-[#3D3A36] bg-[#F4F3EF] dark:bg-[#262421] opacity-80'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      unlocked
                        ? 'bg-[#81B64C]/25 text-[#5C8B2F] dark:text-[#81B64C]'
                        : 'bg-[#E6E3DC] dark:bg-[#3D3A36] text-slate-400'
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
                        <CheckCircle2 className="w-4 h-4 text-[#81B64C] shrink-0" />
                      ) : (
                        <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      )}
                    </div>
                    <p className="mt-1 text-xs text-slate-500 dark:text-[#A9A6A0] leading-relaxed">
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
