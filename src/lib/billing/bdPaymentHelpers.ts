export type BdPaymentMethod = 'bkash' | 'nagad';
export type PaidPlanTier = 'pro' | 'master';
export type BillingInterval = 'monthly' | 'yearly';
export type PaymentRequestStatus = 'pending' | 'approved' | 'rejected';

export const BD_MERCHANT_WALLET = {
  number: '01880951223',
  accountTypeBn: 'পার্সোনাল (Send Money)',
  accountTypeEn: 'Personal (Send Money)',
  methods: ['bkash', 'nagad'] as const,
} as const;

export const BD_PLAN_PRICES_BDT: Record<PaidPlanTier, Record<BillingInterval, number>> = {
  pro: {
    monthly: 199,
    yearly: 1490,
  },
  master: {
    monthly: 399,
    yearly: 2990,
  },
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
  interval: BillingInterval;
  status: 'active' | 'canceled' | 'expired';
  method: BdPaymentMethod | 'stripe' | 'manual';
  lastTrxId: string;
  activatedBy: string;
  expiresAtMs: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export function getPlanPriceBdt(tier: PaidPlanTier, interval: BillingInterval): number {
  return BD_PLAN_PRICES_BDT[tier][interval];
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
}

export function validateBdPaymentSubmission(input: {
  method: BdPaymentMethod;
  planTier: PaidPlanTier;
  interval: BillingInterval;
  senderNumber: string;
  trxId: string;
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

  const amountBdt = getPlanPriceBdt(input.planTier, input.interval);
  return {
    valid: true,
    normalizedSenderNumber: normalizedSender,
    normalizedTrxId: normalizedTrx,
    amountBdt,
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
  const days = interval === 'yearly' ? 365 : 30;
  return Math.trunc(fromMs + days * 24 * 60 * 60 * 1000);
}

export function isSubscriptionCurrentlyActive(
  sub: Pick<UserSubscriptionDoc, 'plan' | 'status' | 'expiresAtMs'> | null | undefined,
  nowMs: number = Date.now()
): boolean {
  if (!sub) return false;
  if (sub.status !== 'active') return false;
  if (sub.plan !== 'pro' && sub.plan !== 'master') return false;
  if (typeof sub.expiresAtMs === 'number' && sub.expiresAtMs > 0 && sub.expiresAtMs < nowMs) {
    return false;
  }
  return true;
}
