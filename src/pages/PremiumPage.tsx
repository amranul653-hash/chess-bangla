import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Crown, Info, ShieldCheck, Sparkles, X } from 'lucide-react';
import { PLANS } from '../config/plans';
import { useApp } from '../lib/i18n/useTranslation';
import type { PlanTier } from '../types/chess';
import { Modal } from '../components/ui/Modal';

export const PremiumPage: React.FC = () => {
  const { language, t, user, effectivePlan } = useApp();
  const navigate = useNavigate();
  const [interval, setInterval] = useState<'monthly' | 'yearly'>('monthly');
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
        body:
          data.error ||
          t.premium.futureNoticeBody,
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

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-500">
            <Crown className="w-4 h-4" />
            <span>{t.brandName} Membership</span>
          </div>
          <h2 className="mt-1 text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
            {t.premium.title}
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {t.premium.subtitle}
          </p>
        </div>

        {/* Interval Switch */}
        <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1729] p-1 self-start">
          <button
            type="button"
            onClick={() => setInterval('monthly')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
              interval === 'monthly'
                ? 'bg-emerald-500 text-slate-950'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {language === 'bn' ? 'মাসিক' : 'Monthly'}
          </button>
          <button
            type="button"
            onClick={() => setInterval('yearly')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
              interval === 'yearly'
                ? 'bg-emerald-500 text-slate-950'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {language === 'bn' ? 'বার্ষিক' : 'Yearly'}
          </button>
        </div>
      </div>

      {/* Plan Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {tiers.map((tier) => {
          const plan = PLANS[tier];
          const isCurrent = effectivePlan === tier;
          const isHighlighted = tier === 'pro';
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
              className={`rounded-2xl border p-6 flex flex-col ${
                isHighlighted
                  ? 'border-emerald-500/60 bg-white dark:bg-[#0F1B30] shadow-lg shadow-emerald-950/20'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1729]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                  {language === 'bn' ? plan.nameBn : plan.nameEn}
                </h3>
                {isCurrent && (
                  <span className="text-xs font-bold text-emerald-500">
                    {t.premium.currentPlan}
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {language === 'bn' ? plan.taglineBn : plan.taglineEn}
              </p>

              <div className="mt-5 pb-5 border-b border-slate-200 dark:border-slate-800">
                <div className="text-2xl font-extrabold text-slate-900 dark:text-white">
                  {priceLabel}
                </div>
              </div>

              <ul className="mt-5 space-y-2.5 flex-1">
                {features.map((feat) => (
                  <li key={feat} className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-300">
                    <Check className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>

              <div className="mt-6">
                {tier === 'free' ? (
                  <button
                    type="button"
                    disabled
                    className="w-full py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-500 dark:text-slate-400 cursor-default"
                  >
                    {isCurrent ? t.premium.currentPlan : language === 'bn' ? 'বিনামূল্যে অন্তর্ভুক্ত' : 'Included Free'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleCheckout(tier)}
                    disabled={loadingTier === tier || isCurrent}
                    className={`w-full py-2.5 px-4 rounded-xl font-bold text-sm transition-colors disabled:opacity-60 ${
                      isHighlighted
                        ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                        : 'bg-amber-400 hover:bg-amber-300 text-slate-950'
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
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1729] overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            {t.premium.comparisonTitle}
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                <th className="py-3 px-6 font-semibold">{language === 'bn' ? 'সুবিধা' : 'Feature'}</th>
                <th className="py-3 px-4 font-semibold">{language === 'bn' ? 'ফ্রি' : 'Free'}</th>
                <th className="py-3 px-4 font-semibold text-emerald-500">{language === 'bn' ? 'প্রো' : 'Pro'}</th>
                <th className="py-3 px-4 font-semibold text-amber-500">{language === 'bn' ? 'মাস্টার' : 'Master'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800/80">
              {comparisonRows.map((row) => {
                const renderCell = (val: string | boolean) => {
                  if (typeof val === 'boolean') {
                    return val ? (
                      <Check className="w-4 h-4 text-emerald-500" />
                    ) : (
                      <X className="w-4 h-4 text-slate-400" />
                    );
                  }
                  return <span>{val}</span>;
                };
                return (
                  <tr key={row.labelEn}>
                    <td className="py-3 px-6 font-medium text-slate-800 dark:text-slate-200">
                      {language === 'bn' ? row.labelBn : row.labelEn}
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-400">{renderCell(row.free)}</td>
                    <td className="py-3 px-4 text-slate-800 dark:text-slate-200 font-medium">{renderCell(row.pro)}</td>
                    <td className="py-3 px-4 text-slate-800 dark:text-slate-200 font-medium">{renderCell(row.master)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Why Upgrade + Transparent Notice */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1729] p-6">
          <div className="flex items-center gap-2 text-emerald-500 font-bold text-sm">
            <Sparkles className="w-4 h-4" />
            <span>{t.premium.whyUpgradeTitle}</span>
          </div>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {t.premium.whyUpgradeBody}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1729] p-6">
          <div className="flex items-center gap-2 text-amber-500 font-bold text-sm">
            <ShieldCheck className="w-4 h-4" />
            <span>{t.premium.futureNoticeTitle}</span>
          </div>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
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
          <div className="flex items-start gap-3 text-sm text-slate-600 dark:text-slate-300">
            <Info className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
            <p>{billingModal?.body}</p>
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setBillingModal(null)}
              className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-bold text-sm"
            >
              {language === 'bn' ? 'ঠিক আছে' : 'Got it'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
