import React, { useEffect } from 'react';
import { motion } from 'motion/react';
import { BrandMark } from '../ui/BrandMark';
import { useApp } from '../../lib/i18n/useTranslation';

interface SplashScreenProps {
  onComplete: () => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({ onComplete }) => {
  const { t } = useApp();

  useEffect(() => {
    const timer = window.setTimeout(onComplete, 1800);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') {
        e.preventDefault();
        onComplete();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKey);
    };
  }, [onComplete]);

  return (
    <div
      data-testid="brand-splash"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#070C17] text-slate-100 px-6 pt-[var(--cb-safe-top)] pb-[var(--cb-safe-bottom)] overflow-hidden"
    >
      {/* Subtle arena ambient glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-24 rounded-full bg-radial from-emerald-500/15 via-cyan-500/5 to-transparent blur-3xl cb-arena-glow"
      />

      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: 'easeOut' }}
        className="relative z-10 flex flex-col items-center text-center max-w-md"
      >
        <div className="mb-6">
          <BrandMark size={88} className="shadow-2xl ring-amber-400/35" />
        </div>

        <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
          {t.brandName}
        </h1>
        <p className="mt-2 text-base sm:text-lg font-medium text-emerald-400">
          {t.tagline}
        </p>
        <p className="mt-3 text-xs text-slate-400">
          Created by Amranul Hoque Rana
        </p>

        <div className="mt-8 flex items-center gap-3">
          <button
            type="button"
            data-start="true"
            onClick={onComplete}
            className="px-6 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
          >
            {t.splash.startBtn}
          </button>
          <button
            type="button"
            onClick={onComplete}
            className="px-4 py-2.5 rounded-xl border border-slate-700 hover:border-slate-500 text-slate-300 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
          >
            {t.splash.skipBtn}
          </button>
        </div>
      </motion.div>
    </div>
  );
};
