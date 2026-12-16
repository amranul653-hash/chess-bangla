import React, { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Download, RefreshCw, X } from 'lucide-react';
import { useApp } from '../../lib/i18n/useTranslation';
import { isCrazyGamesMode } from '../../lib/platform/crazygames';
import {
  dismissUpdateVersion,
  fetchLatestAppUpdate,
  formatApkSizeMb,
  getAppVersionSnapshot,
  isUpdateDismissed,
  markAutoCheckAttempt,
  shouldAutoCheckUpdate,
  type AppUpdateInfo,
} from '../../lib/appUpdate';

export const AppUpdateBanner: React.FC = () => {
  const { language } = useApp();
  const [updateInfo, setUpdateInfo] = useState<AppUpdateInfo | null>(null);

  useEffect(() => {
    let active = true;
    const isAndroidNative =
      Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
    const snap = getAppVersionSnapshot();

    if (isCrazyGamesMode() || !isAndroidNative || !snap.githubRepo) {
      return;
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return;
    }
    if (!shouldAutoCheckUpdate()) {
      return;
    }

    markAutoCheckAttempt();
    void fetchLatestAppUpdate().then((res) => {
      if (!active) return;
      if (res.status === 'update_available' && res.update && !isUpdateDismissed(res.update)) {
        setUpdateInfo(res.update);
      }
    });

    return () => {
      active = false;
    };
  }, []);

  if (!updateInfo) return null;

  const sizeLabel = formatApkSizeMb(updateInfo.assetSizeBytes);

  const handleDismiss = () => {
    dismissUpdateVersion(updateInfo);
    setUpdateInfo(null);
  };

  return (
    <section
      aria-label={language === 'bn' ? 'অ্যাপ আপডেট বিজ্ঞপ্তি' : 'App update notification'}
      data-testid="app-update-banner"
      className="mb-4 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 dark:bg-emerald-950/35 px-4 py-3.5 text-slate-900 dark:text-slate-100 shadow-sm"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0 mt-0.5">
            <RefreshCw className="w-4 h-4" />
          </div>
          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-extrabold">
                {language === 'bn'
                  ? `নতুন আপডেট পাওয়া গেছে (v${updateInfo.versionName})`
                  : `New Update Available (v${updateInfo.versionName})`}
              </h2>
              {sizeLabel && (
                <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                  • {sizeLabel}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
              {updateInfo.notes ||
                (language === 'bn'
                  ? 'আপনার অ্যাকাউন্ট ও ডেটা না হারিয়েই সরাসরি নতুন সংস্করণে আপডেট করুন।'
                  : 'Update directly to the latest version while keeping your account and progress intact.')}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
          <a
            href={updateInfo.downloadUrl}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="app-update-download-link"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold shadow-sm transition-colors"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span>{language === 'bn' ? 'এখনই আপডেট করুন' : 'Update Now'}</span>
          </a>
          <button
            type="button"
            onClick={handleDismiss}
            data-testid="app-update-dismiss-btn"
            aria-label={language === 'bn' ? 'পরে আপডেট করুন' : 'Remind me later'}
            className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/50 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-3.5 h-3.5" />
            <span>{language === 'bn' ? 'পরে' : 'Later'}</span>
          </button>
        </div>
      </div>
    </section>
  );
};
