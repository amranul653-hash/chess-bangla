import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  Bluetooth,
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Lock,
  MessageSquare,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  WifiOff,
} from 'lucide-react';
import { useApp } from '../lib/i18n/useTranslation';
import { usePublicApkRelease } from '../hooks/usePublicApkRelease';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { BrandMark } from '../components/ui/BrandMark';

export const DownloadApkPage: React.FC = () => {
  const { language, t } = useApp();
  const apk = usePublicApkRelease();
  const pwa = usePWAInstall();
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedSha, setCopiedSha] = useState(false);

  const shareUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/download` : '/download';

  const handleCopyShareLink = async () => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
      }
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2500);
    }
  };

  const handleCopySha256 = async () => {
    if (!apk.sha256) return;
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(apk.sha256);
      }
      setCopiedSha(true);
      window.setTimeout(() => setCopiedSha(false), 2500);
    } catch {
      setCopiedSha(true);
      window.setTimeout(() => setCopiedSha(false), 2500);
    }
  };

  const installSteps =
    language === 'bn'
      ? [
          {
            num: '01.',
            title: 'APK ফাইলটি ডাউনলোড করুন',
            body: 'উপরের "এখনই ডাউনলোড করুন" বাটনে ট্যাপ করুন। Chrome ব্রাউজার সাধারণ সতর্কতা দেখালে নিশ্চিন্তে "Download anyway" (তবুও ডাউনলোড করুন) চাপুন।',
          },
          {
            num: '02.',
            title: 'ইনস্টলেশন অনুমতি দিন',
            body: 'ফাইলে ট্যাপ করার পর ব্রাউজার অনুমতি চাইলে Settings → Allow from this source (এই উৎস থেকে অনুমোদন) চালু করুন।',
          },
          {
            num: '03.',
            title: 'ইনস্টল করে খেলতে থাকুন',
            body: 'Install চাপুন এবং অ্যাপ খুলে আপনার Google অ্যাকাউন্টে সাইন ইন করলে ওয়েব ও মোবাইল উভয় জায়গায় একই প্রোগ্রেস পাবেন।',
          },
        ]
      : [
          {
            num: '01.',
            title: 'Download the APK file',
            body: 'Tap "Download Now" above. If Chrome shows a standard browser prompt for non-Play-Store APKs, tap "Download anyway".',
          },
          {
            num: '02.',
            title: 'Allow browser installation',
            body: 'When prompted after opening the APK file, enable "Allow from this source" in Android Settings.',
          },
          {
            num: '03.',
            title: 'Install and sign in',
            body: 'Tap Install, open Chess বাংলা, and sign in with Google so your rating, lessons, and Premium status stay synced.',
          },
        ];

  const safetyGuarantees =
    language === 'bn'
      ? [
          {
            icon: Code2,
            title: 'ওপেন-সোর্স GitHub বিল্ড',
            body: 'কোনো থার্ড-পার্টি সাইট নয়—সর্বজনীন GitHub রিপোজিটরি থেকে স্বয়ংক্রিয়ভাবে বিল্ড ও প্রকাশিত অফিশিয়াল APK। সোর্স কোড সবার জন্য উন্মুক্ত।',
          },
          {
            icon: Lock,
            title: 'শুধু প্রয়োজনীয় অনুমতি (Minimal Permissions)',
            body: 'শুধুমাত্র Internet (সাইন-ইন ও আপডেট) ও Bluetooth (কাছাকাছি ১ বনাম ১ ম্যাচ) ব্যবহার হয়। Contacts, SMS, Call Log, Camera বা Photos-এর কোনো অ্যাক্সেস নেই।',
          },
          {
            icon: ShieldCheck,
            title: 'কোনো গোপন ট্র্যাকার বা ম্যালওয়্যার নেই',
            body: 'কোনো অ্যাডওয়্যার, অযাচিত ব্যাকগ্রাউন্ড সার্ভিস বা লুকানো পারমিশন নেই—Play Store-এর বাইরের সব APK-তেই Android স্বয়ংক্রিয়ভাবে সতর্কতা দেখায়।',
          },
        ]
      : [
          {
            icon: Code2,
            title: 'Open-Source GitHub Build',
            body: 'Built and published automatically from our public GitHub repository—never hosted on third-party APK mirrors.',
          },
          {
            icon: Lock,
            title: 'Minimal Permissions Only',
            body: 'Uses only Internet (sign-in & updates) and Bluetooth (local 1v1 matches). Zero access to Contacts, SMS, Call Logs, Camera, or Photos.',
          },
          {
            icon: ShieldCheck,
            title: 'No Hidden Trackers or Adware',
            body: 'No adware or silent background services—Android displays a standard warning for every APK downloaded outside Google Play.',
          },
        ];

  const highlights =
    language === 'bn'
      ? [
          {
            icon: WifiOff,
            title: 'ইন্টারনেট ছাড়াই খেলা',
            desc: 'AI কম্পিউটার, সব বেসিক পাঠ ও লোকাল ১ বনাম ১ অফলাইনে চলে।',
          },
          {
            icon: Bluetooth,
            title: 'ব্লুটুথ ১ বনাম ১',
            desc: 'দুই ফোনে কাছাকাছি বসে ইন্টারনেট ছাড়াই সরাসরি Bluetooth ম্যাচ খেলুন।',
          },
          {
            icon: MessageSquare,
            title: 'বাংলা দাবার কোচ',
            desc: 'খেলা অবস্থাতেই চাল বিশ্লেষণ ও কৌশলগত পরামর্শ পান বাংলায়।',
          },
          {
            icon: RefreshCw,
            title: 'ইন-অ্যাপ আপডেট',
            desc: 'নতুন সংস্করণ এলে অ্যাপের ভেতর থেকেই এক ট্যাপে আপডেট নোটিশ পাবেন।',
          },
        ]
      : [
          {
            icon: WifiOff,
            title: 'Play Offline Anytime',
            desc: 'Run AI matches, local 1v1, and core chess lessons without mobile data.',
          },
          {
            icon: Bluetooth,
            title: 'Bluetooth 1v1 Matches',
            desc: 'Pair two nearby Android phones to play over-the-board without Wi-Fi.',
          },
          {
            icon: MessageSquare,
            title: 'Bilingual Chess Coach',
            desc: 'Review moves and tactics in Bengali or English directly inside the app.',
          },
          {
            icon: RefreshCw,
            title: 'Built-In App Updates',
            desc: 'Receive automatic release alerts in-app whenever a newer APK ships.',
          },
        ];

  return (
    <div className="max-w-5xl space-y-6">
      {/* Primary Download Hero */}
      <section
        data-testid="download-apk-hero"
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1729] p-6 sm:p-8"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <div className="flex items-center gap-3">
              <BrandMark size={44} />
              <div className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                {t.brandName} · {language === 'bn' ? 'অফিসিয়াল অ্যান্ড্রয়েড অ্যাপ' : 'Official Android App'}
              </div>
            </div>

            <h2
              data-testid="download-apk-heading"
              className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white text-balance"
            >
              {language === 'bn'
                ? 'আপনার ফোনে ডাউনলোড করুন Chess বাংলা APK'
                : 'Download Chess বাংলা for Android'}
            </h2>

            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
              {language === 'bn'
                ? 'ব্রাউজার ছাড়াও সরাসরি অ্যান্ড্রয়েড ফোনে ইনস্টল করে খেলুন—অফলাইন AI ম্যাচ, ব্লুটুথ ১ বনাম ১ এবং দ্রুত টাচ বোর্ড অভিজ্ঞতা পাবেন বিনামূল্যে।'
                : 'Install directly on any Android phone for offline AI matches, nearby Bluetooth 1v1 games, and native touch board responsiveness.'}
            </p>

            {/* Unboxed Metadata Line (Zero-Pill Discipline) */}
            <div
              data-testid="download-apk-meta"
              className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums pt-0.5"
            >
              <span>
                {apk.loading
                  ? language === 'bn'
                    ? 'সর্বশেষ রিলিজ যাচাই হচ্ছে...'
                    : 'Checking latest release...'
                  : apk.versionLabel
                  ? `${language === 'bn' ? 'সংস্করণ' : 'Version'} ${apk.versionLabel}`
                  : language === 'bn'
                  ? 'সর্বশেষ রিলিজ'
                  : 'Latest Release'}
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
              <span>com.chessbangla.app</span>
              <span aria-hidden="true">·</span>
              <span>Android 7.0+</span>
            </div>

            {apk.notes && (
              <p className="text-xs text-slate-600 dark:text-slate-300 pt-1">
                <span className="font-bold text-slate-800 dark:text-slate-200">
                  {language === 'bn' ? 'সাম্প্রতিক পরিবর্তন: ' : "What's new: "}
                </span>
                {apk.notes}
              </p>
            )}

            {apk.isNativeAndroid && (
              <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 pt-1">
                {language === 'bn'
                  ? 'আপনি ইতিমধ্যেই Android অ্যাপ ব্যবহার করছেন। নিচের লিংক কপি করে বন্ধুদের শেয়ার করতে পারেন।'
                  : 'You are currently running the Android app. Copy the link to share the APK with friends.'}
              </p>
            )}
          </div>

          {/* Primary Action Column */}
          <div className="flex flex-col sm:flex-row lg:flex-col gap-3 shrink-0 lg:min-w-[260px]">
            <a
              href={apk.downloadUrl}
              target="_blank"
              rel="noopener noreferrer"
              download={apk.assetName}
              data-testid="download-apk-primary-btn"
              className="inline-flex items-center justify-center gap-2.5 px-6 py-3.5 min-h-[48px] rounded-xl bg-emerald-500 hover:bg-emerald-400 active:translate-y-[1px] border-b-[4px] border-emerald-700 text-slate-950 font-extrabold text-sm tracking-wide shadow-md transition-all whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>{language === 'bn' ? 'এখনই ডাউনলোড করুন' : 'Download Now'}</span>
            </a>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleCopyShareLink()}
                data-testid="download-apk-copy-link-btn"
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 hover:border-emerald-500/60 text-xs font-bold text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
              >
                {copiedLink ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    <span className="text-emerald-600 dark:text-emerald-400">
                      {language === 'bn' ? 'লিংক কপি হয়েছে' : 'Link Copied'}
                    </span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 shrink-0" />
                    <span>{language === 'bn' ? 'শেয়ার লিংক কপি' : 'Copy Share Link'}</span>
                  </>
                )}
              </button>

              <a
                href={apk.releasesPageUrl}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="download-apk-releases-link"
                aria-label={language === 'bn' ? 'GitHub রিলিজ দেখুন' : 'View GitHub Releases'}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 hover:border-emerald-500/60 text-xs font-semibold text-slate-600 dark:text-slate-300 transition-colors whitespace-nowrap"
              >
                <span>{language === 'bn' ? 'সব রিলিজ' : 'Releases'}</span>
                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Safety Verification & Browser Warning Reassurance */}
      <section
        data-testid="download-apk-safety-section"
        aria-label={
          language === 'bn'
            ? 'নিরাপত্তা নিশ্চিতকরণ ও ব্রাউজার সতর্কতা'
            : 'Safety Verification & Browser Prompt'
        }
        className="rounded-2xl border border-emerald-500/30 bg-white dark:bg-[#0E1729] p-6 space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-3xl">
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-amber-500 shrink-0" />
              <span>
                {language === 'bn'
                  ? 'কেন ডাউনলোডের সময় "File might be harmful" লেখা দেখায়?'
                  : 'Why does Chrome show "File might be harmful"?'}
              </span>
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {language === 'bn'
                ? 'Google Play Store-এর বাইরে যেকোনো ওয়েবসাইট বা GitHub থেকে .apk ফাইল ডাউনলোড করলেই Android Chrome নিরাপত্তার স্বার্থে স্বয়ংক্রিয়ভাবে "File might be harmful" / "ফাইলটি ক্ষতিকর হতে পারে" সতর্কতা দেখায়। এটি কোনো ভাইরাস শনাক্ত হওয়ার বার্তা নয়—আমাদের অফিশিয়াল GitHub বিল্ড থেকে নিশ্চিন্তে "Download anyway" (তবুও ডাউনলোড করুন) চাপতে পারেন।'
                : 'Android Chrome automatically displays "File might be harmful" for every .apk downloaded outside the Google Play Store. It is a standard browser notice rather than a malware detection—our official GitHub release APK is safe to keep via "Download anyway".'}
            </p>
          </div>

          <a
            href={apk.repoUrl}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="download-apk-source-link"
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 hover:border-emerald-500/60 text-xs font-bold text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0 self-start"
          >
            <Code2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
            <span>{language === 'bn' ? 'সোর্স কোড যাচাই করুন' : 'Verify Source Code'}</span>
            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
          </a>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {safetyGuarantees.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B1220] p-4 space-y-1.5"
              >
                <div className="flex items-center gap-2 text-xs font-extrabold text-emerald-600 dark:text-emerald-400">
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{item.title}</span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {item.body}
                </p>
              </div>
            );
          })}
        </div>

        {/* Cryptographic Verification & Zero-Warning Alternative Row */}
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
              {language === 'bn'
                ? 'ফাইল ও প্যাকেজ যাচাই তথ্য (APK Verification)'
                : 'Package & Checksum Verification'}
            </div>
            {apk.sha256 ? (
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                <span className="font-mono tabular-nums break-all">
                  SHA-256: {apk.sha256}
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopySha256()}
                  data-testid="download-apk-copy-sha-btn"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 hover:border-emerald-500/60 text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap"
                >
                  {copiedSha ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-500" />
                      <span>{language === 'bn' ? 'কপি হয়েছে' : 'Copied'}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span>{language === 'bn' ? 'SHA-256 কপি' : 'Copy SHA-256'}</span>
                    </>
                  )}
                </button>
              </div>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {language === 'bn'
                  ? 'অফিশিয়াল প্যাকেজ আইডি: com.chessbangla.app · উৎস: github.com/amranul653-hash/chess-bangla (রিলিজ নোট থেকে প্রতিটি বিল্ডের তথ্য যাচাইযোগ্য)'
                  : 'Official Package ID: com.chessbangla.app · Source: github.com/amranul653-hash/chess-bangla (verifiable in GitHub Release logs)'}
              </p>
            )}
          </div>

          {/* Zero-Warning Alternative: PWA / Browser Play */}
          {!apk.isNativeAndroid && (
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {pwa.isInstallable ? (
                <button
                  type="button"
                  onClick={() => void pwa.install()}
                  data-testid="download-pwa-install-btn"
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 text-xs font-bold text-emerald-700 dark:text-emerald-300 transition-colors whitespace-nowrap"
                >
                  <Smartphone className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {language === 'bn'
                      ? 'সতর্কতা ছাড়াই Web App ইনস্টল (PWA)'
                      : 'Install Web App (Zero Warning)'}
                  </span>
                </button>
              ) : (
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {language === 'bn'
                    ? 'APK ছাড়া খেলতে চাইলে Chrome মেনু → Add to Home screen ব্যবহার করুন।'
                    : 'Prefer zero APK prompts? Use Chrome menu → Add to Home screen.'}
                </span>
              )}
            </div>
          )}
        </div>
      </section>

      {/* 3-Step Installation Guide */}
      <section
        aria-label={language === 'bn' ? 'ইনস্টল করার নিয়ম' : 'Installation Steps'}
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1729] p-6"
      >
        <div className="flex items-center justify-between gap-4 mb-5">
          <h3 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <Smartphone className="w-4 h-4 text-emerald-500 shrink-0" />
            <span>
              {language === 'bn' ? 'ফোনে ইনস্টল করার সহজ ৩ ধাপ' : 'How to Install on Android'}
            </span>
          </h3>
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400 inline-flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
            <span>
              {apk.signedRelease === false
                ? language === 'bn'
                  ? 'GitHub রিলিজ APK'
                  : 'GitHub Release APK'
                : language === 'bn'
                ? 'সাইনড রিলিজ APK'
                : 'Signed Release APK'}
            </span>
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {installSteps.map((step) => (
            <div
              key={step.num}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B1220] p-4 space-y-1.5"
            >
              <div className="text-xs font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
                {step.num} {step.title}
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {step.body}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Feature Highlights */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {highlights.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.title}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1729] p-5 space-y-2"
            >
              <div className="w-9 h-9 rounded-xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                <Icon className="w-4 h-4" />
              </div>
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">{item.title}</h4>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {item.desc}
              </p>
            </div>
          );
        })}
      </section>

      {/* Back to Web Play CTA */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs text-slate-500 dark:text-slate-400">
        <span>
          {language === 'bn'
            ? 'ডাউনলোড না করেও ব্রাউজারেই সরাসরি দাবা খেলা ও শেখা চালিয়ে যেতে পারেন।'
            : 'Prefer playing in the browser? All web modes remain available without installing.'}
        </span>
        <Link
          to="/play"
          className="font-bold text-emerald-600 dark:text-emerald-400 hover:underline whitespace-nowrap"
        >
          {language === 'bn' ? 'ব্রাউজারেই খেলুন →' : 'Play in Browser →'}
        </Link>
      </div>
    </div>
  );
};
