import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Crown,
  Flame,
  Gamepad2,
  Puzzle,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { useApp } from '../lib/i18n/useTranslation';
import { getLevelForXp } from '../config/xp';
import { resolveGreetingName } from '../lib/auth/userProfileHelpers';
import { UserAvatar } from '../components/ui/GoogleBrandIcon';
import { PublicApkDownloadSection } from '../components/ui/PublicApkDownloadSection';
import { usePublicApkRelease } from '../hooks/usePublicApkRelease';
import {
  detectNativeCapacitorPlatform,
  resolveMobileBottomLayout,
} from '../lib/layout/mobileLayoutHelpers';
import { isCrazyGamesMode } from '../lib/platform/crazygames';

export const DashboardPage: React.FC = () => {
  const { t, language, progress, user } = useApp();
  const apk = usePublicApkRelease();
  const crazyGames = isCrazyGamesMode();
  const mobileLayout = resolveMobileBottomLayout({
    isNativePlatform: detectNativeCapacitorPlatform(),
    hasFloatingPlayCta: true,
  });

  const dailyGoalTarget = 15;
  const dailyDone = Math.min(dailyGoalTarget, progress.dailyPracticeMinutes);
  const ringRadius = 32;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - dailyDone / dailyGoalTarget);

  const level1Completed = progress.completedLessonIds.filter((id) => {
    const n = Number(id.replace('lesson-', ''));
    return n >= 1 && n <= 12;
  }).length;

  const levelInfo = getLevelForXp(progress.xp);

  const playerName = resolveGreetingName(user, t.guestPlayer);

  return (
    <div className="space-y-5">
      {/* Top Grid: Welcome & Continue Learning */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <section className="order-1 lg:order-1 lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10192B] p-5 sm:p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5">
          <div className="space-y-2.5 max-w-lg">
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
              {!user.isGuest && (
                <UserAvatar
                  photoURL={user.photoURL}
                  displayName={user.displayName}
                  isGuest={false}
                  sizeClass="w-6 h-6"
                  roundedClass="rounded-full"
                />
              )}
              <span>
                {t.brandName} · {language === 'bn' ? levelInfo.current.titleBn : levelInfo.current.titleEn}
              </span>
            </div>
            <h2
              data-testid="dashboard-welcome-heading"
              className="text-2xl sm:text-3xl font-extrabold tracking-tight text-balance"
            >
              {t.dashboard.welcomePrefix}, {playerName}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {language === 'bn'
                ? `${t.brandName}-তে আজকের অনুশীলন শুরু করুন। ${t.dashboard.welcomeSubtext}`
                : `Start today's chess session on ${t.brandName}. ${t.dashboard.welcomeSubtext}`}
            </p>
            <div className="pt-1">
              <Link
                to="/play"
                data-testid="home-play-btn"
                className="inline-flex items-center justify-center gap-2 px-6 py-2.5 min-h-[44px] rounded-xl bg-[#81B64C] hover:bg-[#8EC457] active:translate-y-[2px] border-b-[4px] border-[#4E7827] active:border-b-[2px] text-white font-extrabold text-sm tracking-wide shadow-[0_6px_16px_rgba(0,0,0,0.28)] transition-all whitespace-nowrap shrink-0"
              >
                <Gamepad2 className="w-4 h-4 shrink-0" />
                <span>{language === 'bn' ? 'খেলুন' : 'Play'}</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </Link>
            </div>
          </div>

          {/* Daily Practice Goal Ring */}
          <div className="flex flex-col items-center justify-center p-4 rounded-2xl bg-slate-50 dark:bg-[#0B1220] border border-slate-200 dark:border-slate-800 shrink-0 min-w-[140px]">
            <div className="relative w-20 h-20 flex items-center justify-center">
              <svg className="w-20 h-20 -rotate-90" viewBox="0 0 80 80">
                <circle
                  cx="40"
                  cy="40"
                  r={ringRadius}
                  stroke="currentColor"
                  strokeWidth="7"
                  fill="none"
                  className="text-slate-200 dark:text-slate-800"
                />
                <circle
                  cx="40"
                  cy="40"
                  r={ringRadius}
                  stroke="currentColor"
                  strokeWidth="7"
                  strokeLinecap="round"
                  fill="none"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                  className="text-emerald-500 transition-all duration-300"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-sm font-extrabold tabular-nums">
                  {progress.dailyPracticeMinutes}/{dailyGoalTarget}
                </span>
                <span className="text-[10px] text-slate-400">{t.dashboard.minutesUnit}</span>
              </div>
            </div>
            <div className="mt-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400 text-center">
              {t.dashboard.dailyGoalTitle}
            </div>
          </div>
        </section>

        {/* Continue Learning Card */}
        <section className="order-2 lg:order-2 lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10192B] p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center justify-between text-xs font-semibold text-amber-500">
              <span className="inline-flex items-center gap-1.5">
                <BookOpen className="w-4 h-4" />
                {t.dashboard.continueLearning}
              </span>
              <span className="tabular-nums">{level1Completed} / 12</span>
            </div>
            <h3 className="text-xl font-bold mt-2">{t.dashboard.courseName}</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
              {language === 'bn'
                ? `১২টি পাঠের মধ্যে ${level1Completed}টি সম্পন্ন`
                : `${level1Completed} ${t.dashboard.lessonsProgress}`}
            </p>
            <div className="mt-4 h-2.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                style={{ width: `${Math.min(100, Math.round((level1Completed / 12) * 100))}%` }}
              />
            </div>
          </div>
          <Link
            to="/learn"
            className="inline-flex items-center justify-center gap-2 py-2.5 px-4 min-h-[44px] rounded-xl bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 text-white text-sm font-semibold transition-colors whitespace-nowrap"
          >
            <span>{t.dashboard.resumeBtn}</span>
            <ArrowRight className="w-4 h-4 shrink-0" />
          </Link>
        </section>

      </div>

      {/* Progress KPI Row */}
      <section aria-label={t.dashboard.yourProgressTitle}>
        <h2 className="text-sm font-bold text-slate-500 dark:text-slate-400 mb-3">
          {t.dashboard.yourProgressTitle}
        </h2>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              label: t.dashboard.xpLabel,
              value: `${progress.xp}`,
              icon: Sparkles,
              color: 'text-amber-400',
            },
            {
              label: t.dashboard.streakLabel,
              value: `${progress.currentStreak} ${t.dashboard.daysUnit}`,
              icon: Flame,
              color: 'text-orange-400',
            },
            {
              label: t.dashboard.lessonsLabel,
              value: `${progress.completedLessonIds.length}`,
              icon: BookOpen,
              color: 'text-emerald-400',
            },
            {
              label: t.dashboard.puzzlesLabel,
              value: `${Math.max(12, progress.solvedPuzzleIds.length)}`,
              icon: Puzzle,
              color: 'text-cyan-400',
            },
          ].map((stat, idx) => {
            const Icon = stat.icon;
            return (
              <div
                key={idx}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10192B] p-4 flex items-center gap-3.5"
              >
                <div className={`p-2.5 rounded-xl bg-slate-100 dark:bg-[#0B1220] ${stat.color}`}>
                  <Icon className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">{stat.label}</div>
                  <div className="text-lg font-extrabold tabular-nums">{stat.value}</div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Bottom Row: Android APK Download + Premium Upsell (hidden in CrazyGames mode) */}
      {!crazyGames && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {!apk.isNativeAndroid && (
            <PublicApkDownloadSection variant="dashboard" className="lg:col-span-7" />
          )}

          <section
            data-testid="home-premium-section"
            className={`${
              apk.isNativeAndroid ? 'lg:col-span-12' : 'lg:col-span-5'
            } rounded-2xl border border-amber-500/30 bg-white dark:bg-[#10192B] p-6 flex flex-col justify-between gap-4`}
          >
            <div className="space-y-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center">
                <Trophy className="w-5 h-5" />
              </div>
              <h2 className="text-base font-bold leading-snug">{t.dashboard.upsellTitle}</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                {language === 'bn'
                  ? 'প্রো ও মাস্টার প্ল্যানে থাকছে পূর্ণাঙ্গ পাঠ্যক্রম, সীমাহীন পাজল ও ক্লাউড গেম হিস্ট্রি।'
                  : 'Pro and Master plans unlock all lessons, unlimited puzzles, and cloud history.'}
              </p>
            </div>
            <Link
              to="/premium"
              data-testid="home-view-plans-btn"
              className="inline-flex items-center justify-center gap-2 w-full py-2.5 min-h-[44px] rounded-xl border border-amber-500/50 text-amber-500 dark:text-amber-400 hover:bg-amber-500/10 font-bold text-sm transition-colors whitespace-nowrap"
            >
              <Crown className="w-4 h-4 shrink-0" />
              <span>{t.dashboard.upsellBtn}</span>
            </Link>
          </section>
        </div>
      )}

      {/* Fixed Mobile Primary Play CTA right above bottom navigation bar */}
      <div className={mobileLayout.playCtaContainerClass}>
        <Link
          to="/play"
          data-testid="home-mobile-play-cta"
          className="pointer-events-auto w-full min-h-[50px] px-6 py-2.5 rounded-xl bg-[#81B64C] hover:bg-[#8EC457] active:translate-y-[2px] border-b-[4px] border-[#4E7827] text-slate-950 font-extrabold text-base tracking-wide shadow-[0_8px_22px_rgba(0,0,0,0.38)] flex items-center justify-center gap-2 transition-all"
        >
          <Gamepad2 className="w-5 h-5 shrink-0" />
          <span>{language === 'bn' ? 'খেলা শুরু করুন' : 'Play'}</span>
        </Link>
      </div>
    </div>
  );
};
