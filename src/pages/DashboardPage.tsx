import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Bot,
  Clock,
  Crown,
  Flame,
  Gamepad2,
  Globe,
  Puzzle,
  Sparkles,
  Trophy,
  Wifi,
} from 'lucide-react';
import { useApp } from '../lib/i18n/useTranslation';
import { ArenaChessBoard } from '../components/chess/ArenaChessBoard';
import { PUZZLES_DATA } from '../data/puzzles';
import { getDailyPuzzleIndex } from '../lib/chess/puzzles';
import { getLevelForXp } from '../config/xp';
import { formatResultReasonLabel, listOfflineMatches } from '../lib/storage/offlineMatchStorage';
import { resolveGreetingName } from '../lib/auth/userProfileHelpers';
import { UserAvatar } from '../components/ui/GoogleBrandIcon';

export const DashboardPage: React.FC = () => {
  const { t, language, progress, settings, user } = useApp();
  const recentOfflineMatches = listOfflineMatches().slice(0, 2);

  const dailyGoalTarget = 15;
  const dailyDone = Math.min(dailyGoalTarget, progress.dailyPracticeMinutes);
  const ringRadius = 32;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - dailyDone / dailyGoalTarget);

  const level1Completed = progress.completedLessonIds.filter((id) => {
    const n = Number(id.replace('lesson-', ''));
    return n >= 1 && n <= 12;
  }).length;

  const dailyEligible = PUZZLES_DATA.filter((p) => p.isPublished && p.isDailyEligible);
  const dailyPuzzle = dailyEligible[getDailyPuzzleIndex(dailyEligible.length)] ?? PUZZLES_DATA[0];
  const levelInfo = getLevelForXp(progress.xp);

  const playerName = resolveGreetingName(user, t.guestPlayer);

  return (
    <div className="space-y-6">
      {/* Top Row: Welcome + Daily Goal Ring & Continue Learning */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <section className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10192B] p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="space-y-2 max-w-lg">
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
            <div className="pt-2 flex flex-wrap items-center gap-3">
              <Link
                to="/play"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm transition-colors"
              >
                <Gamepad2 className="w-4 h-4" />
                <span>{t.dashboard.localGame}</span>
              </Link>
              <Link
                to="/play?mode=online"
                data-testid="dashboard-online-play-btn"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-cyan-500/45 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-400 text-sm font-bold transition-colors"
              >
                <Globe className="w-4 h-4" />
                <span>{language === 'bn' ? 'অনলাইন ১ বনাম ১' : 'Online 1v1'}</span>
              </Link>
              <Link
                to="/play?mode=lan"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 hover:border-emerald-500/50 text-sm font-semibold transition-colors"
              >
                <Wifi className="w-4 h-4 text-emerald-500" />
                <span>{t.dashboard.offlineLan}</span>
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
        <section className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10192B] p-6 flex flex-col justify-between gap-4">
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
            className="inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 text-white text-sm font-semibold transition-colors"
          >
            <span>{t.dashboard.resumeBtn}</span>
            <ArrowRight className="w-4 h-4" />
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

      {/* Bottom Row: Quick Play, Daily Puzzle, Recent Activity & Upsell */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Quick Play */}
        <section className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10192B] p-6 space-y-4">
          <h2 className="text-lg font-bold">{t.dashboard.quickPlayTitle}</h2>
          <div className="grid grid-cols-2 gap-3">
            <Link
              to="/play?mode=online"
              className="p-3.5 rounded-xl border border-cyan-500/30 bg-cyan-500/5 hover:border-cyan-400 transition-colors flex flex-col gap-1 col-span-2"
            >
              <div className="flex items-center justify-between">
                <Globe className="w-4 h-4 text-cyan-400" />
                <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-400">
                  {language === 'bn' ? 'লাইভ' : 'Live'}
                </span>
              </div>
              <span className="text-sm font-bold">
                {language === 'bn' ? 'অনলাইন ১ বনাম ১' : 'Online 1v1'}
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                {language === 'bn'
                  ? 'কুইক ম্যাচ, ওপেন চ্যালেঞ্জ ও প্রাইভেট রুম লিংক'
                  : 'Quick Match, Open Challenges & Private Room Link'}
              </span>
            </Link>
            <Link
              to="/play?mode=local&tc=10m"
              className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1220] hover:border-emerald-500/50 transition-colors flex flex-col gap-1"
            >
              <Clock className="w-4 h-4 text-emerald-500" />
              <span className="text-sm font-bold">10 min</span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">{t.dashboard.localGame}</span>
            </Link>
            <Link
              to="/play?mode=local&tc=5m"
              className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1220] hover:border-emerald-500/50 transition-colors flex flex-col gap-1"
            >
              <Clock className="w-4 h-4 text-amber-400" />
              <span className="text-sm font-bold">5 min</span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">{t.dashboard.localGame}</span>
            </Link>
            <Link
              to="/play?mode=lan"
              className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1220] hover:border-emerald-500/50 transition-colors flex flex-col gap-1"
            >
              <Wifi className="w-4 h-4 text-cyan-400" />
              <span className="text-sm font-bold">{t.dashboard.offlineLan}</span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">Wi‑Fi / Hotspot</span>
            </Link>
            <Link
              to="/play?mode=computer"
              className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1220] hover:border-emerald-500/50 transition-colors flex flex-col gap-1"
            >
              <Bot className="w-4 h-4 text-emerald-400" />
              <span className="text-sm font-bold">{t.dashboard.vsComputer}</span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">Easy · Med · Hard</span>
            </Link>
          </div>

          {/* Recent Activity */}
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                {t.dashboard.recentActivityTitle}
              </h3>
              <Link
                to="/play?mode=saved"
                className="text-[11px] font-semibold text-emerald-500 hover:underline"
              >
                {language === 'bn' ? 'ম্যাচ ইতিহাস' : 'Match History'}
              </Link>
            </div>
            <div className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
              {recentOfflineMatches.map((match) => (
                <Link
                  key={match.id}
                  to={`/play?mode=saved&replay=${encodeURIComponent(match.id)}`}
                  className="flex items-center justify-between gap-2 hover:text-emerald-400 transition-colors"
                >
                  <span className="truncate">
                    {match.whiteName} vs {match.blackName} ({formatResultReasonLabel(match.reason, language)})
                  </span>
                  <span className="text-emerald-500 font-mono font-bold shrink-0">{match.result}</span>
                </Link>
              ))}
              <div className="flex items-center justify-between">
                <span>
                  {language === 'bn'
                    ? 'পাঠ ৩: মন্ত্রী (Queen) সম্পন্ন হয়েছে'
                    : 'Completed Lesson 3: The Queen'}
                </span>
                <span className="text-emerald-500 font-semibold tabular-nums">+30 XP</span>
              </div>
              <div className="flex items-center justify-between">
                <span>
                  {language === 'bn'
                    ? 'দৈনিক অনুশীলন ধারা সক্রিয়'
                    : 'Practice streak active'}
                </span>
                <span className="text-amber-400 font-semibold tabular-nums">
                  {progress.currentStreak} {t.dashboard.daysUnit}
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Daily Puzzle Preview */}
        <section className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10192B] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold">{t.dashboard.dailyPuzzleTitle}</h2>
            <span className="text-xs font-semibold text-emerald-500">
              {t.dashboard.difficultyBeginner}
            </span>
          </div>
          <div className="max-w-[230px] mx-auto">
            <ArenaChessBoard
              fen={dailyPuzzle.fen}
              boardTheme={settings.boardTheme}
              pieceTheme={settings.pieceTheme}
              showCoordinates={false}
              interactive={false}
              ariaLabel="Daily puzzle preview board"
            />
          </div>
          <div className="text-center">
            <div className="text-sm font-semibold">
              {language === 'bn' ? dailyPuzzle.titleBn : dailyPuzzle.titleEn}
            </div>
            <Link
              to="/puzzles"
              className="mt-3 inline-flex items-center justify-center gap-2 w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm transition-colors"
            >
              <Puzzle className="w-4 h-4" />
              <span>{t.dashboard.solvePuzzleBtn}</span>
            </Link>
          </div>
        </section>

        {/* Subtle Premium Upsell */}
        <section className="lg:col-span-3 rounded-2xl border border-amber-500/30 bg-gradient-to-b from-amber-500/10 to-transparent p-6 space-y-4">
          <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center">
            <Trophy className="w-5 h-5" />
          </div>
          <h2 className="text-base font-bold leading-snug">{t.dashboard.upsellTitle}</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            {language === 'bn'
              ? 'প্রো ও মাস্টার প্ল্যানে থাকছে পূর্ণাঙ্গ পাঠ্যক্রম, সীমাহীন পাজল ও ক্লাউড গেম হিস্ট্রি।'
              : 'Pro and Master plans unlock all lessons, unlimited puzzles, and cloud history.'}
          </p>
          <Link
            to="/premium"
            className="inline-flex items-center justify-center gap-2 w-full py-2.5 rounded-xl border border-amber-500/50 text-amber-400 hover:bg-amber-500/10 font-bold text-sm transition-colors"
          >
            <Crown className="w-4 h-4" />
            <span>{t.dashboard.upsellBtn}</span>
          </Link>
        </section>
      </div>
    </div>
  );
};
