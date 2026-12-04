import React, { useState } from 'react';
import {
  CheckCircle2,
  Download,
  Globe,
  Loader2,
  Monitor,
  Moon,
  Palette,
  RefreshCw,
  RotateCcw,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useApp } from '../lib/i18n/useTranslation';
import type { BoardTheme, PieceTheme, PlanTier, ThemeMode } from '../types/chess';
import { ChessPieceSvg } from '../components/chess/ChessPieceSvg';
import { Modal } from '../components/ui/Modal';
import {
  fetchLatestAppUpdate,
  formatApkSizeMb,
  getAppVersionSnapshot,
  type UpdateCheckResult,
} from '../lib/appUpdate';

export const SettingsPage: React.FC = () => {
  const { language, setLanguage, settings, updateSettings, t, resetLocalData, user } = useApp();
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetSuccess, setResetSuccess] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateCheckResult, setUpdateCheckResult] = useState<UpdateCheckResult | null>(null);
  const versionSnapshot = getAppVersionSnapshot();

  const handleCheckUpdate = async () => {
    setCheckingUpdate(true);
    const result = await fetchLatestAppUpdate();
    setUpdateCheckResult(result);
    setCheckingUpdate(false);
  };

  const boardThemes: { id: BoardTheme; labelBn: string; labelEn: string; light: string; dark: string }[] = [
    { id: 'emerald', labelBn: 'এমারেল্ড (সবুজ)', labelEn: 'Emerald', light: '#EEEED2', dark: '#769656' },
    { id: 'classic', labelBn: 'কাঠ (Wood)', labelEn: 'Wood', light: '#EDD8B6', dark: '#6A3C1D' },
    { id: 'midnight', labelBn: 'স্টিল (Steel)', labelEn: 'Steel', light: '#E2E7EE', dark: '#5E6E82' },
  ];

  const pieceThemes: { id: PieceTheme; labelBn: string; labelEn: string }[] = [
    { id: 'standard', labelBn: 'স্ট্যান্ডার্ড স্টনটন', labelEn: 'Standard Staunton' },
    { id: 'modern', labelBn: 'মডার্ন মিনিমাল', labelEn: 'Modern Minimal' },
  ];

  const themeModes: { id: ThemeMode; labelBn: string; labelEn: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'dark', labelBn: 'ডার্ক', labelEn: 'Dark', icon: Moon },
    { id: 'light', labelBn: 'লাইট', labelEn: 'Light', icon: Sun },
    { id: 'system', labelBn: 'সিস্টেম', labelEn: 'System', icon: Monitor },
  ];

  const handleConfirmReset = () => {
    resetLocalData();
    setConfirmReset(false);
    setResetSuccess(true);
    window.setTimeout(() => setResetSuccess(false), 3000);
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1729] p-6 space-y-6">
        <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">
          {t.settings.title}
        </h2>

        {/* Language */}
        <div className="space-y-2.5">
          <label className="flex items-center gap-2 text-sm font-bold text-slate-800 dark:text-slate-200">
            <Globe className="w-4 h-4 text-emerald-500" />
            <span>{t.settings.languageLabel}</span>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setLanguage('bn')}
              className={`py-3 px-4 rounded-xl border text-sm font-bold transition-colors ${
                language === 'bn'
                  ? 'border-emerald-500 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                  : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              বাংলা (ডিফল্ট)
            </button>
            <button
              type="button"
              onClick={() => setLanguage('en')}
              className={`py-3 px-4 rounded-xl border text-sm font-bold transition-colors ${
                language === 'en'
                  ? 'border-emerald-500 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                  : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              English
            </button>
          </div>
        </div>

        {/* Theme Mode */}
        <div className="space-y-2.5">
          <label className="text-sm font-bold text-slate-800 dark:text-slate-200 block">
            {t.settings.themeLabel}
          </label>
          <div className="grid grid-cols-3 gap-3">
            {themeModes.map((m) => {
              const Icon = m.icon;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => updateSettings({ theme: m.id })}
                  className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border text-sm font-semibold transition-colors ${
                    settings.theme === m.id
                      ? 'border-emerald-500 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                      : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{language === 'bn' ? m.labelBn : m.labelEn}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Board Style */}
        <div className="space-y-2.5">
          <label className="flex items-center gap-2 text-sm font-bold text-slate-800 dark:text-slate-200">
            <Palette className="w-4 h-4 text-amber-500" />
            <span>{t.settings.boardStyleLabel}</span>
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {boardThemes.map((bt) => (
              <button
                key={bt.id}
                type="button"
                onClick={() => updateSettings({ boardTheme: bt.id })}
                className={`flex items-center gap-3 p-3 rounded-xl border text-left transition-colors ${
                  settings.boardTheme === bt.id
                    ? 'border-emerald-500 bg-emerald-500/10'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="grid grid-cols-2 w-8 h-8 rounded overflow-hidden shrink-0 border border-slate-700/40">
                  <span style={{ backgroundColor: bt.light }} />
                  <span style={{ backgroundColor: bt.dark }} />
                  <span style={{ backgroundColor: bt.dark }} />
                  <span style={{ backgroundColor: bt.light }} />
                </div>
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  {language === 'bn' ? bt.labelBn : bt.labelEn}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Piece Style */}
        <div className="space-y-2.5">
          <label className="text-sm font-bold text-slate-800 dark:text-slate-200 block">
            {t.settings.pieceStyleLabel}
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {pieceThemes.map((pt) => (
              <button
                key={pt.id}
                type="button"
                onClick={() => updateSettings({ pieceTheme: pt.id })}
                className={`flex items-center gap-3 p-3 rounded-xl border text-left transition-colors ${
                  settings.pieceTheme === pt.id
                    ? 'border-emerald-500 bg-emerald-500/10'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="w-10 h-10 rounded-lg bg-slate-800 flex items-center justify-center p-1 shrink-0">
                  <ChessPieceSvg type="n" color="w" theme={pt.id} />
                </div>
                <span className="text-sm font-bold text-slate-800 dark:text-slate-200">
                  {language === 'bn' ? pt.labelBn : pt.labelEn}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Board Assistance & Audio Toggles */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
          <label className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer">
            <span className="text-sm font-semibold">{t.play.coordinates}</span>
            <input
              type="checkbox"
              checked={settings.showCoordinates}
              onChange={(e) => updateSettings({ showCoordinates: e.target.checked })}
              className="w-4 h-4 accent-emerald-500"
            />
          </label>
          <label className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer">
            <span className="text-sm font-semibold">{t.play.legalDots}</span>
            <input
              type="checkbox"
              checked={settings.showLegalDots}
              onChange={(e) => updateSettings({ showLegalDots: e.target.checked })}
              className="w-4 h-4 accent-emerald-500"
            />
          </label>
          <label className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer">
            <span className="inline-flex items-center gap-2 text-sm font-semibold">
              {settings.soundEnabled ? (
                <Volume2 className="w-4 h-4 text-emerald-500" />
              ) : (
                <VolumeX className="w-4 h-4 text-slate-400" />
              )}
              <span>{language === 'bn' ? 'শব্দ প্রভাব' : 'Sound Effects'}</span>
            </span>
            <input
              type="checkbox"
              data-testid="settings-sound-toggle"
              checked={settings.soundEnabled}
              onChange={(e) => updateSettings({ soundEnabled: e.target.checked })}
              className="w-4 h-4 accent-emerald-500"
            />
          </label>
        </div>

        {/* Guest Preview Plan Switcher (Helpful for previewing Free/Pro/Master entitlements locally) */}
        {user.isGuest && (
          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
            <label className="text-sm font-bold text-slate-800 dark:text-slate-200 block">
              {t.settings.previewPlanLabel}
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(['free', 'pro', 'master'] as PlanTier[]).map((tier) => (
                <button
                  key={tier}
                  type="button"
                  onClick={() => updateSettings({ devPreviewPlan: tier })}
                  className={`py-2 px-3 rounded-xl border text-xs font-bold uppercase ${
                    (settings.devPreviewPlan ?? 'free') === tier
                      ? 'border-amber-400 bg-amber-400/15 text-amber-500'
                      : 'border-slate-200 dark:border-slate-800 text-slate-500'
                  }`}
                >
                  {tier}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* App Version & Updates */}
        <div
          data-testid="settings-app-update-section"
          className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-sm font-bold text-slate-800 dark:text-slate-200">
                {language === 'bn' ? 'অ্যাপ ভার্সন ও আপডেট' : 'App Version & Updates'}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {language === 'bn'
                  ? `বর্তমান ভার্সন: v${versionSnapshot.versionName} (বিল্ড #${versionSnapshot.versionCode})`
                  : `Current version: v${versionSnapshot.versionName} (Build #${versionSnapshot.versionCode})`}
              </div>
            </div>
            <button
              type="button"
              onClick={() => void handleCheckUpdate()}
              disabled={checkingUpdate}
              data-testid="check-app-update-btn"
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/20 text-xs font-bold transition-colors disabled:opacity-60"
            >
              {checkingUpdate ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" />
              )}
              <span>
                {checkingUpdate
                  ? language === 'bn'
                    ? 'চেক করা হচ্ছে...'
                    : 'Checking...'
                  : language === 'bn'
                  ? 'আপডেট চেক করুন'
                  : 'Check for Updates'}
              </span>
            </button>
          </div>

          {updateCheckResult?.status === 'update_available' && updateCheckResult.update && (
            <div
              data-testid="settings-update-available-card"
              className="p-3.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="space-y-0.5 min-w-0">
                <div className="text-xs font-extrabold text-emerald-700 dark:text-emerald-300">
                  {language === 'bn'
                    ? `নতুন আপডেট পাওয়া গেছে: v${updateCheckResult.update.versionName}`
                    : `New version available: v${updateCheckResult.update.versionName}`}
                  {formatApkSizeMb(updateCheckResult.update.assetSizeBytes)
                    ? ` (${formatApkSizeMb(updateCheckResult.update.assetSizeBytes)})`
                    : ''}
                </div>
                {updateCheckResult.update.notes && (
                  <div className="text-xs text-slate-600 dark:text-slate-300 truncate">
                    {updateCheckResult.update.notes}
                  </div>
                )}
              </div>
              <a
                href={updateCheckResult.update.downloadUrl}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="settings-update-download-link"
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{language === 'bn' ? 'এখনই আপডেট করুন' : 'Update Now'}</span>
              </a>
            </div>
          )}

          {updateCheckResult?.status === 'up_to_date' && (
            <div
              data-testid="settings-update-uptodate"
              className="flex items-center gap-2 text-xs font-semibold text-emerald-600 dark:text-emerald-400"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                {language === 'bn'
                  ? 'আপনি সর্বশেষ ভার্সন ব্যবহার করছেন।'
                  : 'You are using the latest version.'}
              </span>
            </div>
          )}

          {updateCheckResult?.status === 'not_configured' && (
            <div
              data-testid="settings-update-not-configured"
              className="text-xs text-slate-500 dark:text-slate-400"
            >
              {language === 'bn'
                ? 'অটো-আপডেট চালু রাখতে GitHub Actions দিয়ে APK বিল্ড করুন (বিল্ডের সময় অটো রিপোজিটরি যুক্ত হয়ে যাবে)।'
                : 'Build the Android APK via GitHub Actions to link your repository for automatic updates.'}
            </div>
          )}

          {updateCheckResult?.status === 'error' && (
            <div
              data-testid="settings-update-error"
              className="text-xs text-rose-500"
            >
              {language === 'bn'
                ? `আপডেট চেক করা যায়নি (${updateCheckResult.error})। ইন্টারনেট সংযোগ পরীক্ষা করুন।`
                : `Could not check for updates (${updateCheckResult.error}). Please check your connection.`}
            </div>
          )}
        </div>

        {/* Reset Local Data */}
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-sm font-bold text-red-500">{t.settings.resetDataBtn}</div>
            {resetSuccess && (
              <div className="text-xs text-emerald-500 mt-0.5">
                {language === 'bn' ? 'সব লোকাল ডেটা রিসেট হয়েছে।' : 'Local demo data cleared.'}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-red-500/40 text-red-500 hover:bg-red-500/10 text-xs font-bold"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{t.settings.resetDataBtn}</span>
          </button>
        </div>
      </div>

      <Modal
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        title={t.settings.resetConfirmTitle}
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {t.settings.resetConfirmDesc}
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setConfirmReset(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold"
            >
              {t.play.cancel}
            </button>
            <button
              type="button"
              onClick={handleConfirmReset}
              className="px-4 py-2 rounded-xl bg-red-500 text-white text-sm font-bold"
            >
              {t.play.confirm}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
