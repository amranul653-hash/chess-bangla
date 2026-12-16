import React from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, Cpu, Gamepad2, Puzzle, WifiOff } from 'lucide-react';
import { BrandMark } from '../components/ui/BrandMark';
import { PublicApkDownloadSection } from '../components/ui/PublicApkDownloadSection';
import { useApp } from '../lib/i18n/useTranslation';
import { isCrazyGamesMode } from '../lib/platform/crazygames';

export const AboutPage: React.FC = () => {
  const { language, t } = useApp();

  return (
    <div className="max-w-4xl space-y-6">
      {/* Brand Intro */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1729] p-6 sm:p-8">
        <div className="flex flex-col sm:flex-row sm:items-center gap-5">
          <div className="self-start shrink-0">
            <BrandMark size={68} />
          </div>
          <div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
              {t.about.title}
            </h2>
            <p className="mt-1 text-sm font-semibold text-emerald-600 dark:text-emerald-400">
              {t.tagline}
            </p>
            <p className="mt-3 text-sm sm:text-base text-slate-700 dark:text-slate-200 font-medium">
              {t.about.statement}
            </p>
          </div>
        </div>

        <blockquote className="mt-6 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4 text-sm sm:text-base font-semibold text-emerald-700 dark:text-emerald-300">
          “{t.about.missionQuote}”
        </blockquote>
      </section>

      {/* Core Sections */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1729] p-5">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            {t.about.whatIsTitle}
          </h3>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {t.about.whatIsBody}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1729] p-5">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            {t.about.whyBuiltTitle}
          </h3>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {t.about.whyBuiltBody}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1729] p-5">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            {t.about.goalTitle}
          </h3>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {t.about.goalBody}
          </p>
        </div>
      </div>

      {/* Capabilities Snapshot */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1729] p-6">
        <h3 className="text-base font-bold text-slate-900 dark:text-white mb-4">
          {language === 'bn' ? 'প্ল্যাটফর্মের মূল অংশসমূহ' : 'Core Capabilities'}
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <Link
            to="/play?mode=local"
            className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-emerald-500/40 transition-colors"
          >
            <Gamepad2 className="w-5 h-5 text-emerald-500" />
            <div className="mt-2 text-sm font-bold">{t.play.modes.local}</div>
          </Link>
          <Link
            to="/play?mode=lan"
            className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-emerald-500/40 transition-colors"
          >
            <WifiOff className="w-5 h-5 text-cyan-500" />
            <div className="mt-2 text-sm font-bold">{t.play.modes.lan}</div>
          </Link>
          <Link
            to="/play?mode=computer"
            className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-emerald-500/40 transition-colors"
          >
            <Cpu className="w-5 h-5 text-amber-500" />
            <div className="mt-2 text-sm font-bold">{t.play.modes.computer}</div>
          </Link>
          <Link
            to="/learn"
            className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-emerald-500/40 transition-colors"
          >
            <BookOpen className="w-5 h-5 text-indigo-400" />
            <div className="mt-2 text-sm font-bold">{t.nav.learn} &amp; {t.nav.puzzles}</div>
          </Link>
        </div>

        <div className="mt-5 pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
          <span className="font-semibold">Created by Amranul Hoque Rana</span>
          <div className="flex items-center gap-4">
            <Link to="/puzzles" className="inline-flex items-center gap-1 hover:text-emerald-500">
              <Puzzle className="w-3.5 h-3.5" />
              <span>{t.nav.puzzles}</span>
            </Link>
            <Link to="/privacy" className="hover:text-emerald-500">
              Privacy
            </Link>
            <Link to="/terms" className="hover:text-emerald-500">
              Terms
            </Link>
          </div>
        </div>
      </section>

      {/* Direct Android APK Download Section */}
      {!isCrazyGamesMode() && <PublicApkDownloadSection variant="about" />}
    </div>
  );
};
