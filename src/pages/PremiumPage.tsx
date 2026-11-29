import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bot,
  Check,
  Crown,
  Diamond,
  GraduationCap,
  Info,
  Puzzle,
  ShieldCheck,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import { PLANS } from '../config/plans';
import { useApp } from '../lib/i18n/useTranslation';
import type { PlanTier } from '../types/chess';
import { Modal } from '../components/ui/Modal';

export const PremiumPage: React.FC = () => {
  const { language, t, user, effectivePlan } = useApp();
  const navigate = useNavigate();
  const [interval, setInterval] = useState<'monthly' | 'yearly'>('yearly');
  const [loadingTier, setLoadingTier] = useState<PlanTier | null>(null);
  const [billingModal, setBillingModal] = useState<{ title: string; body: string } | null>(null);

  const handleCheckout = async (tier: 'pro' | 'master') => {
    if (user.isGuest) {
      navigate(`/login?next=${encodeURIComponent('/premium')}`);
      return;
    }
    setLoadingTier(tier);
    try {
      const res = await fetch('/api/billing/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tier, interval }),
      });
      const data = await res.json();
      if (res.ok && data.url) {
        window.location.href = data.url;
        return;
      }
      setBillingModal({
        title: t.premium.futureNoticeTitle,
        body: data.error || t.premium.futureNoticeBody,
      });
    } catch {
      setBillingModal({
        title: t.premium.futureNoticeTitle,
        body: t.premium.futureNoticeBody,
      });
    } finally {
      setLoadingTier(null);
    }
  };

  const tiers: PlanTier[] = ['free', 'pro', 'master'];

  const comparisonRows = [
    {
      labelBn: 'দৈনিক পাজল',
      labelEn: 'Daily Tactical Puzzles',
      free: language === 'bn' ? '৩টি + আজকের পাজল' : '3 + Daily Puzzle',
      pro: language === 'bn' ? 'সীমাহীন' : 'Unlimited',
      master: language === 'bn' ? 'সীমাহীন' : 'Unlimited',
    },
    {
      labelBn: 'পাঠ্যক্রম',
      labelEn: 'Lesson Library',
      free: language === 'bn' ? 'প্রাথমিক পাঠ' : 'Beginner Lessons',
      pro: language === 'bn' ? 'সম্পূর্ণ পাঠ্যক্রম' : 'Full Library',
      master: language === 'bn' ? 'সম্পূর্ণ পাঠ্যক্রম' : 'Full Library',
    },
    {
      labelBn: 'গেম পর্যালোচনা',
      labelEn: 'Post-Game Review',
      free: language === 'bn' ? '১টি / দিন' : '1 / day',
      pro: language === 'bn' ? 'সীমাহীন' : 'Unlimited',
      master: language === 'bn' ? 'সীমাহীন + গভীর বিশ্লেষণ' : 'Unlimited + Deep Stats',
    },
    {
      labelBn: 'লোকাল, ল্যান ও অনলাইন খেলা',
      labelEn: 'Local, LAN & Online Play',
      free: true,
      pro: true,
      master: true,
    },
    {
      labelBn: 'ক্লাউড গেম সংরক্ষণ',
      labelEn: 'Cloud Game History Sync',
      free: false,
      pro: true,
      master: true,
    },
    {
      labelBn: 'ব্যক্তিগত স্টাডি প্ল্যান ও ওপেনিং টুলস',
      labelEn: 'Study Plan & Repertoire Tools',
      free: false,
      pro: false,
      master: true,
    },
  ];

  const getFeatureIcon = (idx: number) => {
    const icons = [Star, Sparkles, BarChart3, Puzzle, GraduationCap, Bot];
    return icons[idx % icons.length];
  };

  return (
    <div className="space-y-8">
      {/* Centered Upgrade Header + Segmented Yearly / Monthly Pill Toggle */}
      <div className="text-center max-w-2xl mx-auto space-y-3">
        <div className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#5C8B2F] dark:text-[#81B64C]">
          <Crown className="w-4 h-4" />
          <span>{t.brandName} Membership</span>
        </div>
        <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
          {t.premium.title}
        </h2>
        <p className="text-sm text-slate-500 dark:text-[#A9A6A0]">{t.premium.subtitle}</p>

        <div className="pt-2 flex justify-center">
          <div className="inline-flex rounded-xl border border-[#E2DFD9] dark:border-[#3D3A36] bg-white dark:bg-[#262421] p-1">
            <button
              type="button"
              data-testid="billing-interval-yearly"
              onClick={() => setInterval('yearly')}
              className={`px-4 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                interval === 'yearly'
                  ? 'bg-[#302E2B] text-white dark:bg-[#3D3A36] shadow-sm'
                  : 'text-slate-600 dark:text-[#A9A6A0]'
              }`}
            >
              {language === 'bn' ? 'বার্ষিক (সাশ্রয়ী)' : 'Yearly (Save)'}
            </button>
            <button
              type="button"
              data-testid="billing-interval-monthly"
              onClick={() => setInterval('monthly')}
              className={`px-4 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                interval === 'monthly'
                  ? 'bg-[#302E2B] text-white dark:bg-[#3D3A36] shadow-sm'
                  : 'text-slate-600 dark:text-[#A9A6A0]'
              }`}
            >
              {language === 'bn' ? 'মাসিক' : 'Monthly'}
            </button>
          </div>
        </div>
      </div>

      {/* Plan Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-stretch pt-2">
        {tiers.map((tier) => {
          const plan = PLANS[tier];
          const isCurrent = effectivePlan === tier;
          const isPro = tier === 'pro';
          const isMaster = tier === 'master';
          const priceLabel =
            interval === 'yearly'
              ? language === 'bn'
                ? plan.yearlyPriceLabelBn
                : plan.yearlyPriceLabelEn
              : language === 'bn'
              ? plan.monthlyPriceLabelBn
              : plan.monthlyPriceLabelEn;
          const features = language === 'bn' ? plan.featuresBn : plan.featuresEn;

          return (
            <div
              key={tier}
              className={`relative rounded-2xl border p-6 flex flex-col transition-all ${
                isPro
                  ? 'border-sky-400/80 bg-white dark:bg-[#302E2B] shadow-xl shadow-sky-950/20'
                  : isMaster
                  ? 'border-amber-400/60 bg-white dark:bg-[#302E2B]'
                  : 'border-[#E2DFD9] dark:border-[#3D3A36] bg-white dark:bg-[#302E2B]'
              }`}
            >
              {isPro && (
                <div className="flex justify-center -mt-10 mb-2">
                  <div className="w-12 h-12 rounded-2xl bg-[#262421] border-2 border-sky-400/80 flex items-center justify-center shadow-lg">
                    <Diamond className="w-6 h-6 text-sky-400" />
                  </div>
                </div>
              )}

              <div className="text-center space-y-1">
                <div className="flex items-center justify-center gap-2">
                  <h3 className="text-xl font-extrabold text-slate-900 dark:text-white">
                    {language === 'bn' ? plan.nameBn : plan.nameEn}
                  </h3>
                  {isCurrent && (
                    <span className="text-[11px] font-bold text-[#81B64C]">
                      · {t.premium.currentPlan}
                    </span>
                  )}
                </div>

                {isPro && (
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-sky-400">
                    {language === 'bn' ? 'সর্বাধিক জনপ্রিয়' : 'MOST POPULAR'}
                  </div>
                )}
                {isMaster && (
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-400">
                    {language === 'bn' ? 'সম্পূর্ণ একাডেমি' : 'COMPLETE ACADEMY'}
                  </div>
                )}

                <p className="text-xs text-slate-500 dark:text-[#A9A6A0] pt-0.5">
                  {language === 'bn' ? plan.taglineBn : plan.taglineEn}
                </p>
              </div>

              <ul className="mt-6 space-y-3 flex-1">
                {features.map((feat, idx) => {
                  const FeatureIcon = getFeatureIcon(idx);
                  const iconColor = isPro
                    ? 'text-sky-400'
                    : isMaster
                    ? 'text-amber-400'
                    : 'text-[#81B64C]';
                  return (
                    <li
                      key={feat}
                      className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-[#EAE8E3]"
                    >
                      <FeatureIcon className={`w-4 h-4 ${iconColor} shrink-0 mt-0.5`} />
                      <span>{feat}</span>
                    </li>
                  );
                })}
              </ul>

              <div className="mt-6 pt-5 border-t border-[#E2DFD9] dark:border-[#3D3A36] text-center space-y-4">
                <div className="text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white">
                  {priceLabel}
                </div>

                {tier === 'free' ? (
                  <button
                    type="button"
                    disabled
                    className="w-full py-2.5 min-h-[44px] rounded-xl border border-[#E2DFD9] dark:border-[#3D3A36] text-xs font-bold text-slate-500 dark:text-[#9E9B95] cursor-default"
                  >
                    {isCurrent
                      ? t.premium.currentPlan
                      : language === 'bn'
                      ? 'বিনামূল্যে অন্তর্ভুক্ত'
                      : 'Included Free'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleCheckout(tier)}
                    disabled={loadingTier === tier || isCurrent}
                    className={`w-full py-2.5 px-4 min-h-[44px] rounded-xl font-extrabold text-sm transition-all disabled:opacity-60 ${
                      isPro
                        ? 'bg-sky-500 hover:bg-sky-400 text-slate-950 border-b-[3px] border-sky-700'
                        : 'cb-btn-green'
                    }`}
                  >
                    {isCurrent
                      ? t.premium.currentPlan
                      : loadingTier === tier
                      ? language === 'bn'
                        ? 'লোড হচ্ছে...'
                        : 'Opening Checkout...'
                      : user.isGuest
                      ? language === 'bn'
                        ? 'সাইন ইন করে আপগ্রেড করুন'
                        : 'Sign in to Upgrade'
                      : t.premium.upgradeBtn}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Comparison Table */}
      <div className="rounded-2xl border border-[#E2DFD9] dark:border-[#3D3A36] bg-white dark:bg-[#302E2B] overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2DFD9] dark:border-[#3D3A36]">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            {t.premium.comparisonTitle}
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="border-b border-[#E2DFD9] dark:border-[#3D3A36] text-xs text-slate-500 dark:text-[#9E9B95]">
                <th className="py-3 px-6 font-semibold">{language === 'bn' ? 'সুবিধা' : 'Feature'}</th>
                <th className="py-3 px-4 font-semibold">{language === 'bn' ? 'ফ্রি' : 'Free'}</th>
                <th className="py-3 px-4 font-semibold text-sky-400">{language === 'bn' ? 'প্রো' : 'Pro'}</th>
                <th className="py-3 px-4 font-semibold text-amber-400">{language === 'bn' ? 'মাস্টার' : 'Master'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2DFD9] dark:divide-[#3D3A36]">
              {comparisonRows.map((row) => {
                const renderCell = (val: string | boolean) => {
                  if (typeof val === 'boolean') {
                    return val ? (
                      <Check className="w-4 h-4 text-[#81B64C]" />
                    ) : (
                      <X className="w-4 h-4 text-slate-400" />
                    );
                  }
                  return <span>{val}</span>;
                };
                return (
                  <tr key={row.labelEn}>
                    <td className="py-3 px-6 font-medium text-slate-800 dark:text-[#EAE8E3]">
                      {language === 'bn' ? row.labelBn : row.labelEn}
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-[#A9A6A0]">{renderCell(row.free)}</td>
                    <td className="py-3 px-4 text-slate-800 dark:text-[#EAE8E3] font-medium">{renderCell(row.pro)}</td>
                    <td className="py-3 px-4 text-slate-800 dark:text-[#EAE8E3] font-medium">{renderCell(row.master)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Why Upgrade + Transparent Notice */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="rounded-2xl border border-[#E2DFD9] dark:border-[#3D3A36] bg-white dark:bg-[#302E2B] p-6">
          <div className="flex items-center gap-2 text-[#5C8B2F] dark:text-[#81B64C] font-bold text-sm">
            <Sparkles className="w-4 h-4" />
            <span>{t.premium.whyUpgradeTitle}</span>
          </div>
          <p className="mt-2 text-sm text-slate-600 dark:text-[#C5C2BC] leading-relaxed">
            {t.premium.whyUpgradeBody}
          </p>
        </div>
        <div className="rounded-2xl border border-[#E2DFD9] dark:border-[#3D3A36] bg-white dark:bg-[#302E2B] p-6">
          <div className="flex items-center gap-2 text-amber-500 font-bold text-sm">
            <ShieldCheck className="w-4 h-4" />
            <span>{t.premium.futureNoticeTitle}</span>
          </div>
          <p className="mt-2 text-sm text-slate-600 dark:text-[#C5C2BC] leading-relaxed">
            {t.premium.futureNoticeBody}
          </p>
        </div>
      </div>

      <Modal
        open={Boolean(billingModal)}
        onClose={() => setBillingModal(null)}
        title={billingModal?.title || ''}
      >
        <div className="space-y-4">
          <div className="flex items-start gap-3 text-sm text-slate-600 dark:text-[#C5C2BC]">
            <Info className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
            <p>{billingModal?.body}</p>
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setBillingModal(null)}
              className="px-4 py-2 rounded-xl cb-btn-green text-sm"
            >
              {language === 'bn' ? 'ঠিক আছে' : 'Got it'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
