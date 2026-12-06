import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  Bot,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Crown,
  Diamond,
  GraduationCap,
  Info,
  Loader2,
  Puzzle,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Star,
  Tag,
  X,
  XCircle,
} from 'lucide-react';
import { PLANS } from '../config/plans';
import { useApp } from '../lib/i18n/useTranslation';
import type { PlanTier } from '../types/chess';
import { Modal } from '../components/ui/Modal';
import { auth } from '../lib/firebase/client';
import {
  BD_MERCHANT_WALLET,
  BD_METHOD_META,
  COUPON_FRIENDCHESS,
  evaluateCouponOffer,
  formatBdtDigits,
  getEffectivePlanPricing,
  normalizeCouponCode,
  validateBdPaymentSubmission,
  type BdPaymentMethod,
  type PaidPlanTier,
  type PaymentRequestDoc,
} from '../lib/billing/bdPaymentHelpers';
import {
  submitBdPaymentRequest,
  subscribeMyPaymentRequests,
} from '../lib/billing/bdPaymentFirestore';

export const PremiumPage: React.FC = () => {
  const { language, t, user, effectivePlan, subscription } = useApp();
  const navigate = useNavigate();
  const [interval, setInterval] = useState<'monthly' | 'yearly'>('yearly');
  const [stripeLoading, setStripeLoading] = useState(false);
  const [billingModal, setBillingModal] = useState<{ title: string; body: string } | null>(null);

  // Coupon state
  const [couponInput, setCouponInput] = useState('');
  const [submittedCoupon, setSubmittedCoupon] = useState('');

  // Bangladeshi bKash & Nagad checkout modal state
  const [checkoutPlan, setCheckoutPlan] = useState<PaidPlanTier | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<BdPaymentMethod>('bkash');
  const [senderNumber, setSenderNumber] = useState('');
  const [trxId, setTrxId] = useState('');
  const [copiedWallet, setCopiedWallet] = useState(false);
  const [submittingPayment, setSubmittingPayment] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [paymentSuccess, setPaymentSuccess] = useState<string | null>(null);

  // User's live Firestore payment verification requests
  const [myRequests, setMyRequests] = useState<PaymentRequestDoc[]>([]);

  useEffect(() => {
    const fbUser = auth.currentUser;
    if (user.isGuest || !fbUser || !fbUser.emailVerified || fbUser.uid !== user.id) {
      setMyRequests([]);
      return;
    }
    const unsub = subscribeMyPaymentRequests(fbUser.uid, (items) => {
      setMyRequests(items);
    });
    return () => unsub();
  }, [user.isGuest, user.id]);

  // Combine redeemed coupons stored on subscription doc + active/pending payment requests
  const effectiveRedeemedCoupons = useMemo(() => {
    const list = new Set<string>();
    if (Array.isArray(subscription?.redeemedCoupons)) {
      for (const c of subscription.redeemedCoupons) {
        const norm = normalizeCouponCode(c);
        if (norm) list.add(norm);
      }
    }
    if (subscription?.couponUsed) {
      const norm = normalizeCouponCode(subscription.couponUsed);
      if (norm) list.add(norm);
    }
    for (const req of myRequests) {
      if (req.status !== 'rejected' && req.couponUsed) {
        const norm = normalizeCouponCode(req.couponUsed);
        if (norm) list.add(norm);
      }
    }
    return Array.from(list);
  }, [subscription, myRequests]);

  const couponEvaluation = useMemo(() => {
    if (!submittedCoupon) return null;
    return evaluateCouponOffer({
      couponInput: submittedCoupon,
      interval,
      tier: checkoutPlan ?? 'pro',
      redeemedCoupons: effectiveRedeemedCoupons,
    });
  }, [submittedCoupon, interval, checkoutPlan, effectiveRedeemedCoupons]);

  const appliedValidCoupon = couponEvaluation?.valid ? couponEvaluation.code : '';
  const alreadyUsedFriendChess = effectiveRedeemedCoupons.includes(COUPON_FRIENDCHESS);

  const handleApplyCoupon = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleaned = normalizeCouponCode(couponInput);
    if (!cleaned) {
      setSubmittedCoupon('__EMPTY__');
      return;
    }
    setCouponInput(cleaned);
    setSubmittedCoupon(cleaned);
  };

  const handleClearCoupon = () => {
    setCouponInput('');
    setSubmittedCoupon('');
  };

  const handleOpenBdCheckout = (tier: PaidPlanTier, preferredMethod: BdPaymentMethod = 'bkash') => {
    if (user.isGuest) {
      navigate(`/login?next=${encodeURIComponent('/premium')}`);
      return;
    }
    setPaymentMethod(preferredMethod);
    setPaymentError(null);
    setPaymentSuccess(null);
    setCheckoutPlan(tier);
  };

  const handleCopyWallet = async () => {
    try {
      await navigator.clipboard.writeText(BD_MERCHANT_WALLET.number);
      setCopiedWallet(true);
      window.setTimeout(() => setCopiedWallet(false), 2200);
    } catch {
      setCopiedWallet(false);
    }
  };

  const handleSubmitBdPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkoutPlan) return;
    setPaymentError(null);
    setPaymentSuccess(null);

    const fbUser = auth.currentUser;
    if (!fbUser || !fbUser.emailVerified) {
      setPaymentError(
        language === 'bn'
          ? 'পেমেন্ট সাবমিট করতে আগে Google দিয়ে সাইন ইন করুন।'
          : 'Please sign in with Google before submitting payment verification.'
      );
      return;
    }

    const validation = validateBdPaymentSubmission({
      method: paymentMethod,
      planTier: checkoutPlan,
      interval,
      senderNumber,
      trxId,
      couponCode: appliedValidCoupon,
      redeemedCoupons: effectiveRedeemedCoupons,
    });

    if (!validation.valid) {
      setPaymentError(language === 'bn' ? validation.errorBn || '' : validation.errorEn || '');
      return;
    }

    setSubmittingPayment(true);
    try {
      await submitBdPaymentRequest({
        method: paymentMethod,
        planTier: checkoutPlan,
        interval,
        senderNumber,
        trxId,
        couponCode: appliedValidCoupon,
        redeemedCoupons: effectiveRedeemedCoupons,
      });
      setSenderNumber('');
      setTrxId('');
      setPaymentSuccess(
        language === 'bn'
          ? 'আপনার বিকাশ/নগদ পেমেন্ট তথ্য জমা হয়েছে! অ্যাডমিন যাচাই করলে সাথে সাথেই আপনার প্ল্যান অ্যাক্টিভ হয়ে যাবে।'
          : 'Payment details submitted! Your premium plan activates automatically as soon as the admin verifies your TrxID.'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      setPaymentError(
        language === 'bn'
          ? `জমা দেওয়া যায়নি${msg && msg !== 'auth_required' ? ` (${msg.slice(0, 60)})` : ''}। আবার চেষ্টা করুন।`
          : `Submission failed${msg && msg !== 'auth_required' ? ` (${msg.slice(0, 60)})` : ''}. Please try again.`
      );
    } finally {
      setSubmittingPayment(false);
    }
  };

  const handleStripeCheckout = async (tier: PaidPlanTier) => {
    if (user.isGuest) {
      navigate(`/login?next=${encodeURIComponent('/premium')}`);
      return;
    }
    setStripeLoading(true);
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
      setStripeLoading(false);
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
      labelBn: 'কথোপকথনশীল দাবার কোচ আরিফ',
      labelEn: 'Interactive Chess Coach Arif',
      free: false,
      pro: true,
      master: true,
    },
    {
      labelBn: 'ম্যাচ চলাকালীন লাইভ কথোপকথন',
      labelEn: 'Live In-Game Opponent Dialogue',
      free: false,
      pro: false,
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

  const selectedCheckoutPricing = checkoutPlan
    ? getEffectivePlanPricing({
        tier: checkoutPlan,
        interval,
        couponCode: appliedValidCoupon,
        redeemedCoupons: effectiveRedeemedCoupons,
      })
    : {
        originalPriceBdt: 0,
        finalPriceBdt: 0,
        discountApplied: false,
        couponUsed: '' as const,
      };
  const selectedCheckoutAmount = selectedCheckoutPricing.finalPriceBdt;

  const couponFeedbackText =
    submittedCoupon === '__EMPTY__'
      ? language === 'bn'
        ? 'অনুগ্রহ করে একটি কুপন কোড লিখুন।'
        : 'Please enter a coupon code.'
      : couponEvaluation && !couponEvaluation.valid
      ? language === 'bn'
        ? couponEvaluation.messageBn
        : couponEvaluation.messageEn
      : '';

  return (
    <div className="space-y-8">
      {/* Centered Upgrade Header + Billing Cycle Toggle Switch + Coupon Box */}
      <div className="text-center max-w-2xl mx-auto space-y-4">
        <div className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#5C8B2F] dark:text-[#81B64C]">
          <Crown className="w-4 h-4" />
          <span>{t.brandName} Membership</span>
        </div>
        <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
          {t.premium.title}
        </h2>
        <p className="text-sm text-slate-500 dark:text-[#A9A6A0]">{t.premium.subtitle}</p>

        {/* Clean Billing Cycle Toggle Switch: মাসিক (Monthly) vs বাৎসরিক (Yearly) */}
        <div className="pt-1 flex justify-center">
          <div
            role="group"
            aria-label={language === 'bn' ? 'বিলিং সাইকেল নির্বাচন করুন' : 'Select billing cycle'}
            className="inline-flex items-center gap-1 rounded-2xl border border-[#E2DFD9] dark:border-[#3D3A36] bg-white dark:bg-[#262421] p-1.5 shadow-sm"
          >
            <button
              type="button"
              data-testid="billing-interval-monthly"
              aria-pressed={interval === 'monthly'}
              onClick={() => setInterval('monthly')}
              className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-extrabold transition-all whitespace-nowrap ${
                interval === 'monthly'
                  ? 'bg-[#81B64C] text-slate-950 shadow-sm'
                  : 'text-slate-600 dark:text-[#A9A6A0] hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {language === 'bn' ? 'মাসিক (Monthly)' : 'Monthly'}
            </button>
            <button
              type="button"
              data-testid="billing-interval-yearly"
              aria-pressed={interval === 'yearly'}
              onClick={() => setInterval('yearly')}
              className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-extrabold transition-all whitespace-nowrap inline-flex items-center gap-1.5 ${
                interval === 'yearly'
                  ? 'bg-[#302E2B] text-white dark:bg-[#3D3A36] shadow-sm'
                  : 'text-slate-600 dark:text-[#A9A6A0] hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <span>{language === 'bn' ? 'বাৎসরিক (Yearly)' : 'Yearly'}</span>
            </button>
          </div>
        </div>

        {/* Coupon Code Card on Pricing Screen */}
        <div
          data-testid="coupon-section"
          className="mx-auto max-w-xl rounded-2xl border border-[#E2DFD9] dark:border-[#3D3A36] bg-white dark:bg-[#262421] p-4 text-left space-y-2.5 shadow-sm"
        >
          <form onSubmit={handleApplyCoupon} className="space-y-2">
            <label
              htmlFor="pricing-coupon-input"
              className="flex items-center justify-between gap-2 text-xs font-extrabold text-slate-800 dark:text-[#EAE8E3]"
            >
              <span className="inline-flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5 text-[#81B64C]" />
                <span>
                  {language === 'bn'
                    ? 'কুপন কোড ব্যবহার করুন (Apply Coupon)'
                    : 'Apply Coupon Code'}
                </span>
              </span>
              {alreadyUsedFriendChess && (
                <span className="text-[11px] font-semibold text-slate-500 dark:text-[#A9A6A0]">
                  {language === 'bn' ? 'FRIENDCHESS পূর্বে ব্যবহৃত' : 'FRIENDCHESS used'}
                </span>
              )}
            </label>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="pricing-coupon-input"
                type="text"
                data-testid="coupon-code-input"
                value={couponInput}
                onChange={(e) => setCouponInput(e.target.value)}
                placeholder={
                  language === 'bn'
                    ? 'কুপন কোড লিখুন (যেমন: FRIENDCHESS)'
                    : 'Enter coupon code (e.g. FRIENDCHESS)'
                }
                className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E2DFD9] dark:border-[#3D3A36] bg-slate-50 dark:bg-[#1E1C1A] text-sm font-mono uppercase text-slate-900 dark:text-white placeholder:normal-case placeholder:font-sans focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#81B64C]"
              />
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="submit"
                  data-testid="apply-coupon-btn"
                  className="min-h-[44px] px-5 py-2 rounded-xl cb-btn-green text-xs font-extrabold whitespace-nowrap"
                >
                  {language === 'bn' ? 'প্রয়োগ করুন (Apply)' : 'Apply'}
                </button>
                {(submittedCoupon || couponInput) && (
                  <button
                    type="button"
                    data-testid="clear-coupon-btn"
                    onClick={handleClearCoupon}
                    className="min-h-[44px] px-3 py-2 rounded-xl border border-[#E2DFD9] dark:border-[#3D3A36] text-xs font-bold text-slate-600 dark:text-[#C5C2BC] hover:bg-slate-100 dark:hover:bg-[#302E2B]"
                  >
                    {language === 'bn' ? 'মুছুন' : 'Clear'}
                  </button>
                )}
              </div>
            </div>
          </form>

          {couponEvaluation?.valid && (
            <div
              data-testid="coupon-applied-banner"
              role="status"
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#81B64C]/15 border border-[#81B64C]/40 px-3.5 py-2.5 text-xs"
            >
              <div className="inline-flex items-center gap-2 font-extrabold text-[#4E7A25] dark:text-[#9FD366]">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span data-testid="special-offer-badge">
                  {language === 'bn' ? couponEvaluation.badgeBn : couponEvaluation.badgeEn}
                </span>
              </div>
              <span className="font-mono font-bold text-[#4E7A25] dark:text-[#9FD366]">
                {couponEvaluation.code}
              </span>
            </div>
          )}

          {couponFeedbackText && (
            <div
              data-testid="coupon-error-message"
              role="alert"
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-amber-500/10 border border-amber-500/35 px-3.5 py-2.5 text-xs font-semibold text-amber-700 dark:text-amber-300"
            >
              <span>{couponFeedbackText}</span>
              {couponEvaluation?.reason === 'yearly_not_allowed' && (
                <button
                  type="button"
                  data-testid="switch-to-monthly-from-coupon-btn"
                  onClick={() => setInterval('monthly')}
                  className="inline-flex items-center gap-1 font-extrabold text-[#5C8B2F] dark:text-[#9FD366] underline underline-offset-2"
                >
                  <span>{language === 'bn' ? 'মাসিক প্ল্যানে যান' : 'Switch to Monthly'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Plan Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-stretch pt-2">
        {tiers.map((tier) => {
          const plan = PLANS[tier];
          const isCurrent = effectivePlan === tier;
          const isPro = tier === 'pro';
          const isMaster = tier === 'master';
          const features = language === 'bn' ? plan.featuresBn : plan.featuresEn;

          const paidPricing =
            tier === 'pro' || tier === 'master'
              ? getEffectivePlanPricing({
                  tier,
                  interval,
                  couponCode: appliedValidCoupon,
                  redeemedCoupons: effectiveRedeemedCoupons,
                })
              : null;

          const freePriceLabel =
            interval === 'yearly'
              ? language === 'bn'
                ? plan.yearlyPriceLabelBn
                : plan.yearlyPriceLabelEn
              : language === 'bn'
              ? plan.monthlyPriceLabelBn
              : plan.monthlyPriceLabelEn;

          const periodSuffix =
            interval === 'yearly'
              ? language === 'bn'
                ? '/ বছর'
                : '/ year'
              : language === 'bn'
              ? '/ মাস'
              : '/ month';

          return (
            <div
              key={tier}
              data-testid={`plan-card-${tier}`}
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

              <div className="mt-6 pt-5 border-t border-[#E2DFD9] dark:border-[#3D3A36] text-center space-y-3">
                {paidPricing ? (
                  paidPricing.discountApplied ? (
                    <div className="space-y-1.5" data-testid={`plan-price-${tier}`}>
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#81B64C]/15 border border-[#81B64C]/40 text-[11px] font-extrabold text-[#4E7A25] dark:text-[#9FD366]">
                        <Sparkles className="w-3 h-3 shrink-0" />
                        <span>
                          {language === 'bn'
                            ? '১ মাসের বিশেষ অফার প্রযোজ্য হয়েছে'
                            : '1-Month Special Offer Applied'}
                        </span>
                      </div>
                      <div className="flex items-baseline justify-center gap-2 tabular-nums">
                        <span
                          data-testid={`plan-original-price-${tier}`}
                          className="text-lg font-bold line-through text-slate-400 dark:text-[#8E8A84]"
                        >
                          {formatBdtDigits(paidPricing.originalPriceBdt, language)}
                        </span>
                        <span className="text-slate-400 font-bold" aria-hidden="true">
                          →
                        </span>
                        <span
                          data-testid={`plan-discounted-price-${tier}`}
                          className="text-3xl font-extrabold text-[#5C8B2F] dark:text-[#9FD366]"
                        >
                          {formatBdtDigits(paidPricing.finalPriceBdt, language)}
                        </span>
                        <span className="text-xs font-bold text-slate-500 dark:text-[#A9A6A0]">
                          {language === 'bn' ? '/ ১ম মাস' : '/ 1st month'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-[#A9A6A0]">
                        {language === 'bn'
                          ? `৩০ দিন পর নিয়মিত মূল্য ${formatBdtDigits(paidPricing.originalPriceBdt, language)}/মাসে রিনিউ অথবা ফ্রি প্ল্যান`
                          : `Reverts to Free after 30 days unless renewed at ${formatBdtDigits(paidPricing.originalPriceBdt, language)}/mo`}
                      </p>
                    </div>
                  ) : (
                    <div
                      data-testid={`plan-price-${tier}`}
                      className="text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white"
                    >
                      {formatBdtDigits(paidPricing.finalPriceBdt, language)}{' '}
                      <span className="text-sm font-bold text-slate-500 dark:text-[#A9A6A0]">
                        {periodSuffix}
                      </span>
                    </div>
                  )
                ) : (
                  <div
                    data-testid="plan-price-free"
                    className="text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white"
                  >
                    {freePriceLabel}
                  </div>
                )}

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
                    data-testid={`upgrade-${tier}-btn`}
                    onClick={() => handleOpenBdCheckout(tier, 'bkash')}
                    disabled={isCurrent}
                    className={`w-full py-2.5 px-4 min-h-[44px] rounded-xl font-extrabold text-sm transition-all disabled:opacity-60 ${
                      isPro
                        ? 'bg-sky-500 hover:bg-sky-400 text-slate-950 border-b-[3px] border-sky-700'
                        : 'cb-btn-green'
                    }`}
                  >
                    {isCurrent
                      ? t.premium.currentPlan
                      : user.isGuest
                      ? language === 'bn'
                        ? 'সাইন ইন করে আপগ্রেড করুন'
                        : 'Sign in to Upgrade'
                      : language === 'bn'
                      ? 'বিকাশ / নগদে আপগ্রেড'
                      : 'Pay via bKash / Nagad'}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Bangladeshi Mobile Banking (bKash & Nagad) Direct Guide Banner */}
      <div
        data-testid="bd-payment-guide-card"
        className="rounded-2xl border border-[#E2DFD9] dark:border-[#3D3A36] bg-white dark:bg-[#302E2B] p-6 space-y-4"
      >
        <div className="space-y-2 max-w-3xl">
          <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
            <Smartphone className="w-4 h-4 text-[#E2136E]" />
            <span>
              {language === 'bn'
                ? 'বাংলাদেশি ব্যবহারকারীদের জন্য বিকাশ (bKash) ও নগদ (Nagad) পেমেন্ট'
                : 'Direct bKash & Nagad Payment for Bangladesh'}
            </span>
          </div>
          <p className="text-sm text-slate-600 dark:text-[#C5C2BC] leading-relaxed">
            {language === 'bn'
              ? 'সহজেই আপনার বিকাশ বা নগদ অ্যাপ থেকে নিচের Personal নম্বরে Send Money করে Transaction ID (TrxID) জমা দিন। যাচাই সম্পন্ন হলেই আপনার প্রিমিয়াম প্ল্যান চালু হয়ে যাবে।'
              : 'Send Money from your bKash or Nagad app to the Personal wallet below and submit your Transaction ID (TrxID) for verification.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center gap-2.5 px-3.5 py-2 min-h-[44px] rounded-xl bg-slate-100 dark:bg-[#262421] border border-[#E2DFD9] dark:border-[#3D3A36]">
            <span className="text-xs font-semibold text-slate-500 dark:text-[#A9A6A0]">
              {language === 'bn' ? 'বিকাশ / নগদ (Personal):' : 'bKash / Nagad (Personal):'}
            </span>
            <span
              data-testid="merchant-wallet-number"
              className="font-mono font-extrabold text-sm tabular-nums text-slate-900 dark:text-white"
            >
              {BD_MERCHANT_WALLET.number}
            </span>
          </div>
          <button
            type="button"
            onClick={() => void handleCopyWallet()}
            data-testid="copy-merchant-number-banner-btn"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] rounded-xl border border-[#E2DFD9] dark:border-[#3D3A36] text-xs font-bold hover:bg-slate-100 dark:hover:bg-[#262421] transition-colors whitespace-nowrap"
          >
            {copiedWallet ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#81B64C]" />
                <span className="text-[#81B64C]">
                  {language === 'bn' ? 'কপি হয়েছে!' : 'Copied!'}
                </span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>{language === 'bn' ? 'নম্বর কপি করুন' : 'Copy Number'}</span>
              </>
            )}
          </button>
          <button
            type="button"
            data-testid="quick-bkash-btn"
            onClick={() => handleOpenBdCheckout('pro', 'bkash')}
            className="min-h-[44px] px-4 py-2.5 rounded-xl font-extrabold text-xs text-white bg-[#E2136E] hover:opacity-90 transition-opacity whitespace-nowrap"
          >
            {language === 'bn' ? 'bKash দিয়ে পেমেন্ট' : 'Pay with bKash'}
          </button>
          <button
            type="button"
            data-testid="quick-nagad-btn"
            onClick={() => handleOpenBdCheckout('pro', 'nagad')}
            className="min-h-[44px] px-4 py-2.5 rounded-xl font-extrabold text-xs text-slate-950 bg-[#F7941D] hover:brightness-105 transition-all whitespace-nowrap"
          >
            {language === 'bn' ? 'Nagad দিয়ে পেমেন্ট' : 'Pay with Nagad'}
          </button>
        </div>
      </div>

      {/* Live Payment Request Status History for Signed-In User */}
      {!user.isGuest && myRequests.length > 0 && (
        <div
          data-testid="my-payment-requests-card"
          className="rounded-2xl border border-[#E2DFD9] dark:border-[#3D3A36] bg-white dark:bg-[#302E2B] overflow-hidden"
        >
          <div className="px-6 py-4 border-b border-[#E2DFD9] dark:border-[#3D3A36]">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {language === 'bn' ? 'আপনার পেমেন্ট যাচাই তালিকা' : 'Your Payment Verification Requests'}
            </h3>
          </div>
          <div className="divide-y divide-[#E2DFD9] dark:divide-[#3D3A36]">
            {myRequests.map((item) => {
              const isApproved = item.status === 'approved';
              const isRejected = item.status === 'rejected';
              return (
                <div
                  key={item.id}
                  className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-0.5">
                    <div className="text-sm font-bold text-slate-900 dark:text-white">
                      {item.planTier.toUpperCase()} (
                      {item.interval === 'yearly'
                        ? language === 'bn'
                          ? 'বাৎসরিক'
                          : 'Yearly'
                        : language === 'bn'
                        ? 'মাসিক'
                        : 'Monthly'}
                      ) · <span className="tabular-nums">{formatBdtDigits(item.amountBdt, language)}</span>
                      {item.couponUsed ? (
                        <span className="ml-2 inline-block px-2 py-0.5 rounded bg-[#81B64C]/15 text-[#5C8B2F] dark:text-[#9FD366] text-[11px] font-bold">
                          {item.couponUsed}
                        </span>
                      ) : null}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-[#A9A6A0] font-mono tabular-nums">
                      {item.method === 'bkash' ? 'bKash' : 'Nagad'} · From {item.senderNumber} · TrxID: {item.trxId}
                    </div>
                    {item.adminNote && (
                      <div className="text-xs text-slate-600 dark:text-[#C5C2BC] pt-0.5">
                        {language === 'bn' ? 'নোট:' : 'Note:'} {item.adminNote}
                      </div>
                    )}
                  </div>
                  <div
                    className={`inline-flex items-center gap-1.5 text-xs font-extrabold shrink-0 ${
                      isApproved
                        ? 'text-[#81B64C]'
                        : isRejected
                        ? 'text-rose-500'
                        : 'text-amber-500'
                    }`}
                  >
                    {isApproved ? (
                      <CheckCircle2 className="w-4 h-4" />
                    ) : isRejected ? (
                      <XCircle className="w-4 h-4" />
                    ) : (
                      <Clock className="w-4 h-4" />
                    )}
                    <span>
                      {isApproved
                        ? language === 'bn'
                          ? 'অনুমোদিত'
                          : 'Approved'
                        : isRejected
                        ? language === 'bn'
                          ? 'বাতিল'
                          : 'Rejected'
                        : language === 'bn'
                        ? 'অপেক্ষমান'
                        : 'Pending'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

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

      {/* Why Upgrade + BD Payment Info */}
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

      {/* Bangladeshi bKash / Nagad Checkout Modal */}
      <Modal
        open={Boolean(checkoutPlan)}
        onClose={() => {
          if (!submittingPayment) setCheckoutPlan(null);
        }}
        title={
          language === 'bn'
            ? 'বিকাশ / নগদ পেমেন্ট'
            : 'bKash / Nagad Checkout'
        }
      >
        {checkoutPlan && (
          <div className="space-y-4">
            {/* Selected plan & exact BDT total (with crossed-out original price if coupon applied) */}
            <div className="p-3.5 rounded-xl bg-slate-100 dark:bg-[#262421] border border-[#E2DFD9] dark:border-[#3D3A36] space-y-2">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs text-slate-500 dark:text-[#A9A6A0]">
                    {language === 'bn' ? 'নির্বাচিত প্ল্যান' : 'Selected Plan'}
                  </div>
                  <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                    {language === 'bn' ? PLANS[checkoutPlan].nameBn : PLANS[checkoutPlan].nameEn} ·{' '}
                    {interval === 'yearly'
                      ? language === 'bn'
                        ? 'বাৎসরিক'
                        : 'Yearly'
                      : language === 'bn'
                      ? 'মাসিক'
                      : 'Monthly'}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xs text-slate-500 dark:text-[#A9A6A0]">
                    {language === 'bn' ? 'মোট পরিমাণ' : 'Total Amount'}
                  </div>
                  <div
                    data-testid="checkout-amount-bdt"
                    className="flex items-baseline justify-end gap-1.5 tabular-nums"
                  >
                    {selectedCheckoutPricing.discountApplied && (
                      <span className="text-xs font-bold line-through text-slate-400">
                        {formatBdtDigits(selectedCheckoutPricing.originalPriceBdt, language)}
                      </span>
                    )}
                    <span className="text-lg font-extrabold text-[#5C8B2F] dark:text-[#81B64C]">
                      {formatBdtDigits(selectedCheckoutAmount, language)}
                    </span>
                  </div>
                </div>
              </div>

              {selectedCheckoutPricing.discountApplied && (
                <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[#E2DFD9] dark:border-[#3D3A36] text-[11px] font-extrabold text-[#4E7A25] dark:text-[#9FD366]">
                  <span>
                    {language === 'bn'
                      ? '১ মাসের বিশেষ অফার প্রযোজ্য হয়েছে'
                      : '1-Month Special Offer Applied'}
                  </span>
                  <span className="font-mono">{selectedCheckoutPricing.couponUsed}</span>
                </div>
              )}
            </div>

            {/* Inline coupon control inside checkout modal */}
            <div className="rounded-xl border border-[#E2DFD9] dark:border-[#3D3A36] bg-slate-50 dark:bg-[#22201D] p-3 space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs font-bold text-slate-700 dark:text-[#EAE8E3]">
                <span>
                  {language === 'bn'
                    ? 'কুপন কোড ব্যবহার করুন (Apply Coupon)'
                    : 'Apply Coupon Code'}
                </span>
                {appliedValidCoupon && (
                  <button
                    type="button"
                    onClick={handleClearCoupon}
                    className="text-[11px] font-bold text-rose-500 hover:underline"
                  >
                    {language === 'bn' ? 'বাতিল' : 'Remove'}
                  </button>
                )}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  data-testid="modal-coupon-code-input"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value)}
                  placeholder="FRIENDCHESS"
                  className="flex-1 min-h-[40px] px-3 py-1.5 rounded-lg border border-[#E2DFD9] dark:border-[#3D3A36] bg-white dark:bg-[#1B1917] text-xs font-mono uppercase text-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  data-testid="modal-apply-coupon-btn"
                  onClick={() => handleApplyCoupon()}
                  className="min-h-[40px] px-3.5 py-1.5 rounded-lg cb-btn-green text-xs font-extrabold whitespace-nowrap"
                >
                  {language === 'bn' ? 'প্রয়োগ করুন' : 'Apply'}
                </button>
              </div>
              {couponFeedbackText && (
                <p className="text-[11px] font-semibold text-amber-600 dark:text-amber-300">
                  {couponFeedbackText}
                </p>
              )}
            </div>

            {/* Method Selector: bKash | Nagad */}
            <div className="grid grid-cols-2 gap-2.5">
              {(['bkash', 'nagad'] as const).map((methodKey) => {
                const meta = BD_METHOD_META[methodKey];
                const isSelected = paymentMethod === methodKey;
                return (
                  <button
                    key={methodKey}
                    type="button"
                    data-testid={`payment-method-${methodKey}`}
                    onClick={() => setPaymentMethod(methodKey)}
                    className={`min-h-[44px] py-2.5 px-3 rounded-xl border text-xs font-extrabold transition-all flex items-center justify-center gap-2 ${
                      isSelected
                        ? methodKey === 'bkash'
                          ? 'border-[#E2136E] bg-[#E2136E]/12 text-[#E2136E]'
                          : 'border-[#F7941D] bg-[#F7941D]/12 text-[#F7941D]'
                        : 'border-[#E2DFD9] dark:border-[#3D3A36] text-slate-600 dark:text-[#C5C2BC]'
                    }`}
                  >
                    <Smartphone className="w-4 h-4 shrink-0" />
                    <span>{language === 'bn' ? meta.nameBn : meta.nameEn}</span>
                  </button>
                );
              })}
            </div>

            {/* Wallet Number & Step-by-Step Send Money Instructions */}
            <div className="p-4 rounded-xl border border-[#E2DFD9] dark:border-[#3D3A36] bg-slate-50 dark:bg-[#22201D] space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-slate-500 dark:text-[#A9A6A0]">
                    {language === 'bn'
                      ? `${paymentMethod === 'bkash' ? 'বিকাশ' : 'নগদ'} পার্সোনাল নম্বর:`
                      : `${BD_METHOD_META[paymentMethod].nameEn} Personal Number:`}
                  </span>
                  <div className="font-mono text-base font-extrabold tabular-nums text-slate-900 dark:text-white mt-0.5">
                    {BD_MERCHANT_WALLET.number}
                  </div>
                </div>
                <button
                  type="button"
                  data-testid="copy-merchant-number-btn"
                  onClick={() => void handleCopyWallet()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg border border-[#E2DFD9] dark:border-[#3D3A36] bg-white dark:bg-[#302E2B] font-bold hover:border-[#81B64C]"
                >
                  {copiedWallet ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#81B64C]" />
                      <span className="text-[#81B64C]">
                        {language === 'bn' ? 'কপি হয়েছে' : 'Copied'}
                      </span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>{language === 'bn' ? 'কপি' : 'Copy'}</span>
                    </>
                  )}
                </button>
              </div>
              <ol className="list-decimal list-inside space-y-1 text-slate-600 dark:text-[#C5C2BC] leading-relaxed">
                <li>
                  {language === 'bn'
                    ? `আপনার ${paymentMethod === 'bkash' ? 'bKash' : 'Nagad'} অ্যাপ (অথবা ${BD_METHOD_META[paymentMethod].shortCode}) থেকে "Send Money" সিলেক্ট করুন।`
                    : `Open your ${BD_METHOD_META[paymentMethod].nameEn} app (or dial ${BD_METHOD_META[paymentMethod].shortCode}) and choose Send Money.`}
                </li>
                <li>
                  {language === 'bn'
                    ? `প্রাপক নম্বর ${BD_MERCHANT_WALLET.number}-এ ঠিক ${formatBdtDigits(selectedCheckoutAmount, language)} পাঠান।`
                    : `Send exactly ${formatBdtDigits(selectedCheckoutAmount, language)} to ${BD_MERCHANT_WALLET.number}.`}
                </li>
                <li>
                  {language === 'bn'
                    ? 'নিচে আপনার নম্বর ও Transaction ID (TrxID) লিখে জমা দিন।'
                    : 'Enter your sender number and Transaction ID (TrxID) below.'}
                </li>
              </ol>
            </div>

            {/* TrxID Submission Form */}
            <form onSubmit={handleSubmitBdPayment} className="space-y-3">
              <div>
                <label className="block text-xs font-bold mb-1 text-slate-700 dark:text-[#EAE8E3]">
                  {language === 'bn'
                    ? `আপনার ${paymentMethod === 'bkash' ? 'বিকাশ' : 'নগদ'} নম্বর`
                    : `Your ${BD_METHOD_META[paymentMethod].nameEn} Number`}
                </label>
                <input
                  type="tel"
                  required
                  data-testid="bd-sender-number-input"
                  value={senderNumber}
                  onChange={(e) => setSenderNumber(e.target.value)}
                  placeholder="01XXXXXXXXX"
                  className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-[#E2DFD9] dark:border-[#3D3A36] bg-white dark:bg-[#22201D] text-sm font-mono focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#81B64C]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold mb-1 text-slate-700 dark:text-[#EAE8E3]">
                  {language === 'bn' ? 'Transaction ID (TrxID)' : 'Transaction ID (TrxID)'}
                </label>
                <input
                  type="text"
                  required
                  data-testid="bd-trxid-input"
                  value={trxId}
                  onChange={(e) => setTrxId(e.target.value)}
                  placeholder={paymentMethod === 'bkash' ? 'BKA8X92LM1' : 'NGD72K94PQ'}
                  className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-[#E2DFD9] dark:border-[#3D3A36] bg-white dark:bg-[#22201D] text-sm font-mono uppercase focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#81B64C]"
                />
              </div>

              {paymentError && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-500 font-medium"
                >
                  {paymentError}
                </div>
              )}

              {paymentSuccess && (
                <div
                  role="status"
                  className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-500 font-semibold"
                >
                  {paymentSuccess}
                </div>
              )}

              <button
                type="submit"
                disabled={submittingPayment}
                data-testid="bd-payment-submit-btn"
                className="w-full min-h-[44px] py-2.5 px-4 rounded-xl cb-btn-green text-sm font-extrabold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {submittingPayment && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>
                  {submittingPayment
                    ? language === 'bn'
                      ? 'জমা হচ্ছে...'
                      : 'Submitting...'
                    : language === 'bn'
                    ? 'পেমেন্ট তথ্য জমা দিন'
                    : 'Submit Payment Verification'}
                </span>
              </button>
            </form>

            {/* Secondary international Stripe option */}
            <div className="pt-2 border-t border-[#E2DFD9] dark:border-[#3D3A36] flex items-center justify-between text-xs">
              <span className="text-slate-500 dark:text-[#A9A6A0]">
                {language === 'bn' ? 'আন্তর্জাতিক কার্ড ব্যবহার করবেন?' : 'Using an international card?'}
              </span>
              <button
                type="button"
                disabled={stripeLoading}
                onClick={() => void handleStripeCheckout(checkoutPlan)}
                className="inline-flex items-center gap-1 font-bold text-sky-500 hover:underline disabled:opacity-50"
              >
                <CreditCard className="w-3.5 h-3.5" />
                <span>
                  {stripeLoading
                    ? language === 'bn'
                      ? 'খুলছে...'
                      : 'Opening...'
                    : language === 'bn'
                    ? 'Stripe কার্ড'
                    : 'Stripe Checkout'}
                </span>
              </button>
            </div>
          </div>
        )}
      </Modal>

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
