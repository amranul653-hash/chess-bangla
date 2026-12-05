import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Download, ExternalLink, ShieldCheck, Smartphone } from 'lucide-react';
import { useApp } from '../../lib/i18n/useTranslation';
import { usePublicApkRelease } from '../../hooks/usePublicApkRelease';

interface PublicApkDownloadSectionProps {
  variant?: 'dashboard' | 'about';
  className?: string;
}

export const PublicApkDownloadSection: React.FC<PublicApkDownloadSectionProps> = ({
  variant = 'dashboard',
  className = '',
}) => {
  const { language } = useApp();
  const apk = usePublicApkRelease();

  if (apk.isNativeAndroid) {
    return null;
  }

  const buttonLabel = language === 'bn' ? 'এখনই ডাউনলোড করুন' : 'Download Now';

  return (
    <section
      data-testid={variant === 'about' ? 'about-apk-download-section' : 'home-apk-download-section'}
      aria-label={language === 'bn' ? 'Android অ্যাপ ডাউনলোড' : 'Android App Download'}
      className={`rounded-2xl border border-emerald-500/30 bg-white dark:bg-[#10192B] p-6 flex flex-col justify-between gap-5 ${className}`}
    >
      <div className="space-y-2.5">
        <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
          <Smartphone className="w-4 h-4 shrink-0" />
          <span>
            {language === 'bn'
              ? 'Android অ্যাপ · প্রোডাকশন রিলিজ'
              : 'Android App · Production Release'}
          </span>
        </div>

        <h2 className="text-xl font-extrabold tracking-tight text-slate-900 dark:text-white text-balance">
          {language === 'bn'
            ? 'ফোনে খেলুন Chess বাংলা Android অ্যাপ'
            : 'Get Chess বাংলা on Your Android Phone'}
        </h2>

        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
          {language === 'bn'
            ? 'GitHub রিলিজ থেকে সর্বশেষ প্রোডাকশন APK ফাইল সরাসরি ডাউনলোড করে অফলাইন AI ম্যাচ, ব্লুটুথ ১ বনাম ১ ও দ্রুত টাচ বোর্ডে খেলুন।'
            : 'Download the latest production APK directly from our GitHub releases for offline AI matches, nearby Bluetooth 1v1 games, and native touch controls.'}
        </p>

        <div
          data-testid={variant === 'about' ? 'about-apk-meta' : 'home-apk-meta'}
          className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums pt-0.5"
        >
          <span>
            {apk.loading
              ? language === 'bn'
                ? 'রিলিজ যাচাই হচ্ছে...'
                : 'Checking release...'
              : apk.versionLabel
              ? `${language === 'bn' ? 'সংস্করণ' : 'Version'} ${apk.versionLabel}`
              : language === 'bn'
              ? 'সর্বশেষ প্রোডাকশন রিলিজ'
              : 'Latest Production Release'}
          </span>
          {apk.sizeLabel && (
            <>
              <span aria-hidden="true">·</span>
              <span>{apk.sizeLabel}</span>
            </>
          )}
          <span aria-hidden="true">·</span>
          <span>{apk.assetName}</span>
          <span aria-hidden="true">·</span>
          <span>Android 7.0+</span>
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <a
            href={apk.downloadUrl}
            target="_blank"
            rel="noopener noreferrer"
            download={apk.assetName}
            data-testid={variant === 'about' ? 'about-download-apk-btn' : 'home-download-apk-btn'}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm shadow-sm transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4 shrink-0" />
            <span>{buttonLabel}</span>
          </a>

          <Link
            to="/download"
            data-testid={variant === 'about' ? 'about-apk-guide-link' : 'home-apk-guide-link'}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 hover:border-emerald-500/50 text-xs font-bold text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
          >
            <span>{language === 'bn' ? 'নিরাপত্তা ও ইনস্টল গাইড' : 'Safety & Install Guide'}</span>
            <ArrowRight className="w-3.5 h-3.5 shrink-0" />
          </Link>

          <a
            href={apk.releasesPageUrl}
            target="_blank"
            rel="noopener noreferrer"
            data-testid={variant === 'about' ? 'about-apk-releases-link' : 'home-apk-releases-link'}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 min-h-[44px] text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors whitespace-nowrap shrink-0"
          >
            <span>{language === 'bn' ? 'GitHub রিলিজ' : 'GitHub Releases'}</span>
            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
          </a>
        </div>

        <p
          data-testid={variant === 'about' ? 'about-apk-safety-note' : 'home-apk-safety-note'}
          className="flex items-start gap-2 text-xs text-slate-500 dark:text-slate-400 leading-relaxed"
        >
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
          <span>
            {language === 'bn'
              ? 'Play Store-এর বাইরের সব APK-তেই Chrome সাধারণ "File might be harmful" বার্তা দেখায়। এটি নিরাপদ ওপেন-সোর্স GitHub বিল্ড—Contacts, SMS বা ক্যামেরার কোনো অনুমতি নেয় না।'
              : 'Chrome shows a routine "File might be harmful" notice for all APKs outside Google Play. This is an open-source GitHub build requesting zero access to Contacts, SMS, or Camera.'}
          </span>
        </p>
      </div>
    </section>
  );
};
