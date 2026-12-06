export type BdPaymentMethod = 'bkash' | 'nagad';
export type PaidPlanTier = 'pro' | 'master';
export type BillingInterval = 'monthly' | 'yearly';
export type PaymentRequestStatus = 'pending' | 'approved' | 'rejected';
export type SupportedCouponCode = 'FRIENDCHESS';

export const COUPON_FRIENDCHESS: SupportedCouponCode = 'FRIENDCHESS';
export const SUBSCRIPTION_MONTHLY_DURATION_DAYS = 30;
export const SUBSCRIPTION_YEARLY_DURATION_DAYS = 365;

export const BD_MERCHANT_WALLET = {
  number: '01880951223',
  accountTypeBn: 'পার্সোনাল (Send Money)',
  accountTypeEn: 'Personal (Send Money)',
  methods: ['bkash', 'nagad'] as const,
} as const;

export const BD_PLAN_PRICES_BDT: Record<PaidPlanTier, Record<BillingInterval, number>> = {
  pro: {
    monthly: 149,
    yearly: 1490,
  },
  master: {
    monthly: 299,
    yearly: 2990,
  },
};

export const FRIENDCHESS_MONTHLY_PRICES_BDT: Record<PaidPlanTier, number> = {
  pro: 20,
  master: 50,
};

export const BD_METHOD_META: Record<
  BdPaymentMethod,
  {
    id: BdPaymentMethod;
    nameBn: string;
    nameEn: string;
    accentHex: string;
    shortCode: string;
  }
> = {
  bkash: {
    id: 'bkash',
    nameBn: 'বিকাশ (bKash)',
    nameEn: 'bKash',
    accentHex: '#E2136E',
    shortCode: '*247#',
  },
  nagad: {
    id: 'nagad',
    nameBn: 'নগদ (Nagad)',
    nameEn: 'Nagad',
    accentHex: '#F7941D',
    shortCode: '*167#',
  },
};

const BD_PHONE_REGEX = /^01[3-9][0-9]{8}$/;
const TRX_ID_REGEX = /^[A-Z0-9]{6,30}$/;
const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{8,128}$/;

export interface PaymentRequestDoc {
  id: string;
  uid: string;
  userName: string;
  userEmail: string;
  planTier: PaidPlanTier;
  interval: BillingInterval;
  amountBdt: number;
  originalAmountBdt?: number;
  couponUsed?: string;
  method: BdPaymentMethod;
  merchantNumber: string;
  senderNumber: string;
  trxId: string;
  status: PaymentRequestStatus;
  adminNote: string;
  reviewedBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserSubscriptionDoc {
  uid: string;
  plan: 'free' | 'pro' | 'master';
  planType?: 'free' | 'pro' | 'master';
  interval: BillingInterval;
  billingCycle?: BillingInterval;
  status: 'active' | 'canceled' | 'expired';
  method: BdPaymentMethod | 'stripe' | 'manual';
  lastTrxId: string;
  activatedBy: string;
  couponUsed?: string;
  redeemedCoupons?: string[];
  expiresAtMs: number;
  expiresAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CouponEvaluationResult {
  valid: boolean;
  code: SupportedCouponCode | '';
  reason?: 'empty' | 'invalid_code' | 'yearly_not_allowed' | 'already_redeemed';
  messageBn?: string;
  messageEn?: string;
  badgeBn?: string;
  badgeEn?: string;
  originalPriceBdt?: number;
  finalPriceBdt?: number;
}

export function normalizeCouponCode(raw: string | null | undefined): string {
  return String(raw ?? '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');
}

export function hasRedeemedCoupon(
  redeemedCoupons: readonly string[] | null | undefined,
  couponCode: string = COUPON_FRIENDCHESS
): boolean {
  const target = normalizeCouponCode(couponCode);
  if (!target || !Array.isArray(redeemedCoupons)) return false;
  return redeemedCoupons.some((item) => normalizeCouponCode(item) === target);
}

export function getPlanPriceBdt(tier: PaidPlanTier, interval: BillingInterval): number {
  return BD_PLAN_PRICES_BDT[tier][interval];
}

export function evaluateCouponOffer(input: {
  couponInput: string | null | undefined;
  interval: BillingInterval;
  tier?: PaidPlanTier;
  redeemedCoupons?: readonly string[] | null;
}): CouponEvaluationResult {
  const normalized = normalizeCouponCode(input.couponInput);
  const tier = input.tier ?? 'pro';
  const originalPriceBdt = getPlanPriceBdt(tier, input.interval);

  if (!normalized) {
    return {
      valid: false,
      code: '',
      reason: 'empty',
      messageBn: 'অনুগ্রহ করে একটি কুপন কোড লিখুন।',
      messageEn: 'Please enter a coupon code.',
      originalPriceBdt,
      finalPriceBdt: originalPriceBdt,
    };
  }

  if (normalized !== COUPON_FRIENDCHESS) {
    return {
      valid: false,
      code: '',
      reason: 'invalid_code',
      messageBn: 'অকার্যকর কুপন কোড। সঠিক কুপন কোড দিন।',
      messageEn: 'Invalid coupon code. Please check and try again.',
      originalPriceBdt,
      finalPriceBdt: originalPriceBdt,
    };
  }

  if (hasRedeemedCoupon(input.redeemedCoupons, COUPON_FRIENDCHESS)) {
    return {
      valid: false,
      code: '',
      reason: 'already_redeemed',
      messageBn: 'এই কুপন কোডটি আপনার অ্যাকাউন্টে ইতোমধ্যে ব্যবহৃত হয়েছে (প্রতি অ্যাকাউন্টে ১ বার)।',
      messageEn: 'This coupon has already been redeemed on your account (limit 1 per user).',
      originalPriceBdt,
      finalPriceBdt: originalPriceBdt,
    };
  }

  if (input.interval !== 'monthly') {
    return {
      valid: false,
      code: '',
      reason: 'yearly_not_allowed',
      messageBn: 'এই কুপনটি শুধুমাত্র মাসিক প্ল্যানের জন্য প্রযোজ্য',
      messageEn: 'This coupon is valid only for Monthly plans.',
      originalPriceBdt,
      finalPriceBdt: originalPriceBdt,
    };
  }

  return {
    valid: true,
    code: COUPON_FRIENDCHESS,
    badgeBn: '১ মাসের বিশেষ অফার প্রযোজ্য হয়েছে',
    badgeEn: '1-Month Special Offer Applied',
    originalPriceBdt,
    finalPriceBdt: FRIENDCHESS_MONTHLY_PRICES_BDT[tier],
  };
}

export function getEffectivePlanPricing(input: {
  tier: PaidPlanTier;
  interval: BillingInterval;
  couponCode?: string | null;
  redeemedCoupons?: readonly string[] | null;
}): {
  originalPriceBdt: number;
  finalPriceBdt: number;
  discountApplied: boolean;
  couponUsed: SupportedCouponCode | '';
} {
  const originalPriceBdt = getPlanPriceBdt(input.tier, input.interval);
  const normalized = normalizeCouponCode(input.couponCode);
  if (!normalized) {
    return {
      originalPriceBdt,
      finalPriceBdt: originalPriceBdt,
      discountApplied: false,
      couponUsed: '',
    };
  }
  const evaluation = evaluateCouponOffer({
    couponInput: normalized,
    interval: input.interval,
    tier: input.tier,
    redeemedCoupons: input.redeemedCoupons,
  });
  if (!evaluation.valid || !evaluation.finalPriceBdt) {
    return {
      originalPriceBdt,
      finalPriceBdt: originalPriceBdt,
      discountApplied: false,
      couponUsed: '',
    };
  }
  return {
    originalPriceBdt,
    finalPriceBdt: evaluation.finalPriceBdt,
    discountApplied: true,
    couponUsed: COUPON_FRIENDCHESS,
  };
}

export function formatBdtDigits(amount: number, language: 'bn' | 'en'): string {
  const rounded = Math.max(0, Math.round(amount));
  if (language === 'en') {
    return `৳${rounded.toLocaleString('en-US')}`;
  }
  const bnDigits = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
  const formatted = rounded.toLocaleString('en-US').replace(/\d/g, (d) => bnDigits[Number(d)] ?? d);
  return `৳${formatted}`;
}

export function normalizeBdPhoneNumber(raw: string): string {
  const digitsOnly = String(raw ?? '').replace(/[^0-9]/g, '');
  if (digitsOnly.startsWith('8801') && digitsOnly.length === 13) {
    return digitsOnly.slice(2);
  }
  return digitsOnly;
}

export function isValidBdPhoneNumber(raw: string): boolean {
  return BD_PHONE_REGEX.test(normalizeBdPhoneNumber(raw));
}

export function normalizeTrxId(raw: string): string {
  return String(raw ?? '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');
}

export function isValidTrxId(raw: string): boolean {
  return TRX_ID_REGEX.test(normalizeTrxId(raw));
}

export interface BdPaymentValidationResult {
  valid: boolean;
  errorBn?: string;
  errorEn?: string;
  normalizedSenderNumber?: string;
  normalizedTrxId?: string;
  amountBdt?: number;
  originalAmountBdt?: number;
  couponUsed?: SupportedCouponCode | '';
}

export function validateBdPaymentSubmission(input: {
  method: BdPaymentMethod;
  planTier: PaidPlanTier;
  interval: BillingInterval;
  senderNumber: string;
  trxId: string;
  couponCode?: string | null;
  redeemedCoupons?: readonly string[] | null;
}): BdPaymentValidationResult {
  const normalizedSender = normalizeBdPhoneNumber(input.senderNumber);
  if (!BD_PHONE_REGEX.test(normalizedSender)) {
    return {
      valid: false,
      errorBn: 'সঠিক ১১ সংখ্যার বাংলাদেশি মোবাইল নম্বর দিন (যেমন: 01XXXXXXXXX)।',
      errorEn: 'Enter a valid 11-digit Bangladeshi mobile number (e.g. 01XXXXXXXXX).',
    };
  }

  const normalizedTrx = normalizeTrxId(input.trxId);
  if (!TRX_ID_REGEX.test(normalizedTrx)) {
    return {
      valid: false,
      errorBn: 'সঠিক Transaction ID (TrxID) লিখুন (৬ থেকে ৩০ অক্ষর বা সংখ্যা)।',
      errorEn: 'Enter a valid Transaction ID / TrxID (6 to 30 letters or digits).',
    };
  }

  const normalizedCoupon = normalizeCouponCode(input.couponCode);
  if (normalizedCoupon) {
    const couponCheck = evaluateCouponOffer({
      couponInput: normalizedCoupon,
      interval: input.interval,
      tier: input.planTier,
      redeemedCoupons: input.redeemedCoupons,
    });
    if (!couponCheck.valid) {
      return {
        valid: false,
        errorBn: couponCheck.messageBn,
        errorEn: couponCheck.messageEn,
      };
    }
    return {
      valid: true,
      normalizedSenderNumber: normalizedSender,
      normalizedTrxId: normalizedTrx,
      amountBdt: couponCheck.finalPriceBdt,
      originalAmountBdt: couponCheck.originalPriceBdt,
      couponUsed: COUPON_FRIENDCHESS,
    };
  }

  const amountBdt = getPlanPriceBdt(input.planTier, input.interval);
  return {
    valid: true,
    normalizedSenderNumber: normalizedSender,
    normalizedTrxId: normalizedTrx,
    amountBdt,
    originalAmountBdt: amountBdt,
    couponUsed: '',
  };
}

export function buildPaymentRequestId(
  uid: string,
  nowMs: number = Date.now(),
  nonce: string = Math.random().toString(36).slice(2, 8)
): string {
  const safeUid = uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 'user';
  const safeNonce = nonce.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 12) || 'req';
  const id = `pay_${safeUid}_${Math.trunc(nowMs)}_${safeNonce}`.slice(0, 128);
  return SAFE_ID_REGEX.test(id) ? id : `pay_${Math.trunc(nowMs)}_${safeNonce}`;
}

export function computeSubscriptionExpiryMs(
  interval: BillingInterval,
  fromMs: number = Date.now()
): number {
  const days =
    interval === 'yearly'
      ? SUBSCRIPTION_YEARLY_DURATION_DAYS
      : SUBSCRIPTION_MONTHLY_DURATION_DAYS;
  return Math.trunc(fromMs + days * 24 * 60 * 60 * 1000);
}

export function extractTimestampMs(value: unknown): number {
  if (!value) return 0;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  if (typeof value === 'object' && value !== null && 'toMillis' in value) {
    try {
      const ms = (value as { toMillis: () => number }).toMillis();
      return typeof ms === 'number' && Number.isFinite(ms) ? ms : 0;
    } catch {
      return 0;
    }
  }
  return 0;
}

export function isSubscriptionCurrentlyActive(
  sub:
    | Pick<UserSubscriptionDoc, 'plan' | 'planType' | 'status' | 'expiresAtMs' | 'expiresAt'>
    | null
    | undefined,
  nowMs: number = Date.now()
): boolean {
  if (!sub) return false;
  if (sub.status !== 'active') return false;
  const resolvedPlan = sub.plan ?? sub.planType;
  if (resolvedPlan !== 'pro' && resolvedPlan !== 'master') return false;
  const expiryMs =
    typeof sub.expiresAtMs === 'number' && sub.expiresAtMs > 0
      ? sub.expiresAtMs
      : extractTimestampMs(sub.expiresAt);
  if (expiryMs > 0 && expiryMs <= nowMs) {
    return false;
  }
  return true;
}

export function mergeRedeemedCoupons(
  existingCoupons: readonly string[] | null | undefined,
  newCoupon: string | null | undefined
): string[] {
  const normalizedExisting = Array.isArray(existingCoupons)
    ? existingCoupons.map((c) => normalizeCouponCode(c)).filter(Boolean)
    : [];
  const next = normalizeCouponCode(newCoupon);
  const merged = new Set(normalizedExisting);
  if (next) merged.add(next);
  return Array.from(merged).slice(0, 20);
}
