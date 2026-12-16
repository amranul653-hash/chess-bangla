import React, { useState } from 'react';
import { Download, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../../hooks/usePWAInstall';
import { useApp } from '../../lib/i18n/useTranslation';
import { Modal } from '../ui/Modal';
import { isCrazyGamesMode } from '../../lib/platform/crazygames';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const { language } = useApp();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isCrazyGamesMode() || isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/25 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
      >
        <Download className="w-3.5 h-3.5" />
        {language === 'bn' ? 'অ্যাপ ইনস্টল' : 'Install App'}
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          {language === 'bn' ? 'iOS-এ ইনস্টল' : 'Install on iOS'}
        </button>
        <Modal
          open={showIOSGuide}
          onClose={() => setShowIOSGuide(false)}
          title={language === 'bn' ? 'iPhone / iPad-এ ইনস্টল করুন' : 'Install on iPhone / iPad'}
        >
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {language === 'bn'
              ? '১. Safari টুলবারে Share বাটনে ট্যাপ করুন।\n২. নিচে স্ক্রল করে "Add to Home Screen" বেছে নিন।'
              : '1. Tap the Share button in Safari.\n2. Scroll down and tap "Add to Home Screen".'}
          </p>
        </Modal>
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  const { language } = useApp();
  const [dismissed, setDismissed] = useState(false);

  if (isOnline || dismissed) return null;

  return (
    <div
      role="status"
      data-testid="offline-status-banner"
      className="mb-3 flex items-center justify-between gap-2.5 rounded-xl bg-amber-600/95 px-3.5 py-2 text-xs font-semibold text-white shadow-sm"
    >
      <div className="flex items-center gap-2 min-w-0">
        <WifiOff className="w-4 h-4 shrink-0" />
        <span className="truncate">
          {language === 'bn'
            ? 'অফলাইন মোড — লোকাল ও LAN খেলা সচল আছে'
            : 'Offline Mode — Local & LAN modes active'}
        </span>
      </div>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        aria-label={language === 'bn' ? 'অফলাইন বার্তা বন্ধ করুন' : 'Dismiss offline notice'}
        className="p-1 rounded-lg hover:bg-white/15 shrink-0"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};
