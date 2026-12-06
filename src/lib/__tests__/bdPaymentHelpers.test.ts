import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BD_MERCHANT_WALLET,
  COUPON_FRIENDCHESS,
  buildPaymentRequestId,
  computeSubscriptionExpiryMs,
  evaluateCouponOffer,
  formatBdtDigits,
  getEffectivePlanPricing,
  getPlanPriceBdt,
  hasRedeemedCoupon,
  isSubscriptionCurrentlyActive,
  isValidBdPhoneNumber,
  isValidTrxId,
  mergeRedeemedCoupons,
  normalizeBdPhoneNumber,
  normalizeCouponCode,
  normalizeTrxId,
  validateBdPaymentSubmission,
} from '../billing/bdPaymentHelpers';

test('BD merchant wallet number matches configured 01880951223 and updated monthly/yearly prices match tiers', () => {
  assert.equal(BD_MERCHANT_WALLET.number, '01880951223');
  assert.deepEqual(BD_MERCHANT_WALLET.methods, ['bkash', 'nagad']);
  assert.equal(getPlanPriceBdt('pro', 'monthly'), 149);
  assert.equal(getPlanPriceBdt('pro', 'yearly'), 1490);
  assert.equal(getPlanPriceBdt('master', 'monthly'), 299);
  assert.equal(getPlanPriceBdt('master', 'yearly'), 2990);
  assert.equal(formatBdtDigits(1490, 'bn'), '৳১,৪৯০');
  assert.equal(formatBdtDigits(149, 'bn'), '৳১৪৯');
  assert.equal(formatBdtDigits(299, 'en'), '৳299');
});

test('FRIENDCHESS coupon is case-insensitive, Monthly-only, discounts Pro to ৳20 and Master to ৳50, and is single-use per user', () => {
  assert.equal(normalizeCouponCode('  friendchess '), COUPON_FRIENDCHESS);

  // Rejected on Yearly with exact requested Bangla message
  const yearlyReject = evaluateCouponOffer({
    couponInput: 'friendchess',
    interval: 'yearly',
    tier: 'pro',
    redeemedCoupons: [],
  });
  assert.equal(yearlyReject.valid, false);
  assert.equal(yearlyReject.reason, 'yearly_not_allowed');
  assert.equal(yearlyReject.messageBn, 'এই কুপনটি শুধুমাত্র মাসিক প্ল্যানের জন্য প্রযোজ্য');

  // Accepted on Monthly Pro -> ৳20 and Monthly Master -> ৳50
  const proMonthly = evaluateCouponOffer({
    couponInput: 'FrIeNdChEsS',
    interval: 'monthly',
    tier: 'pro',
    redeemedCoupons: [],
  });
  assert.equal(proMonthly.valid, true);
  assert.equal(proMonthly.code, 'FRIENDCHESS');
  assert.equal(proMonthly.originalPriceBdt, 149);
  assert.equal(proMonthly.finalPriceBdt, 20);
  assert.equal(proMonthly.badgeBn, '১ মাসের বিশেষ অফার প্রযোজ্য হয়েছে');

  const masterPricing = getEffectivePlanPricing({
    tier: 'master',
    interval: 'monthly',
    couponCode: 'friendchess',
    redeemedCoupons: [],
  });
  assert.equal(masterPricing.discountApplied, true);
  assert.equal(masterPricing.originalPriceBdt, 299);
  assert.equal(masterPricing.finalPriceBdt, 50);
  assert.equal(masterPricing.couponUsed, 'FRIENDCHESS');

  // Rejected if already redeemed by user
  const alreadyUsed = evaluateCouponOffer({
    couponInput: 'FRIENDCHESS',
    interval: 'monthly',
    tier: 'pro',
    redeemedCoupons: ['FRIENDCHESS'],
  });
  assert.equal(alreadyUsed.valid, false);
  assert.equal(alreadyUsed.reason, 'already_redeemed');
  assert.equal(hasRedeemedCoupon(['friendchess'], 'FRIENDCHESS'), true);

  // Unknown code rejected
  const badCode = evaluateCouponOffer({
    couponInput: 'RANDOM50',
    interval: 'monthly',
    tier: 'pro',
  });
  assert.equal(badCode.valid, false);
  assert.equal(badCode.reason, 'invalid_code');

  assert.deepEqual(mergeRedeemedCoupons(['friendchess'], 'FRIENDCHESS'), ['FRIENDCHESS']);
});

test('Bangladeshi phone number normalization and validation accept local and +88 formats', () => {
  assert.equal(normalizeBdPhoneNumber('+88 01880-951223'), '01880951223');
  assert.equal(normalizeBdPhoneNumber('8801712345678'), '01712345678');
  assert.equal(isValidBdPhoneNumber('01880951223'), true);
  assert.equal(isValidBdPhoneNumber('+8801911223344'), true);
  assert.equal(isValidBdPhoneNumber('01112345678'), false);
  assert.equal(isValidBdPhoneNumber('0188095122'), false);
  assert.equal(isValidBdPhoneNumber('abc'), false);
});

test('TrxID normalization and validation enforce safe alphanumeric codes', () => {
  assert.equal(normalizeTrxId('  bka8 x92lm1 '), 'BKA8X92LM1');
  assert.equal(isValidTrxId('bka8x92lm1'), true);
  assert.equal(isValidTrxId('12345'), false);
  assert.equal(isValidTrxId('TRX$9988!'), false);
});

test('validateBdPaymentSubmission rejects bad fields, enforces coupon rules, and computes exact BDT totals', () => {
  const badPhone = validateBdPaymentSubmission({
    method: 'bkash',
    planTier: 'pro',
    interval: 'yearly',
    senderNumber: '01234',
    trxId: 'BKA8X92LM1',
  });
  assert.equal(badPhone.valid, false);
  assert.ok(badPhone.errorBn && badPhone.errorEn);

  const badTrx = validateBdPaymentSubmission({
    method: 'nagad',
    planTier: 'master',
    interval: 'monthly',
    senderNumber: '01880951223',
    trxId: '12',
  });
  assert.equal(badTrx.valid, false);

  const okYearly = validateBdPaymentSubmission({
    method: 'nagad',
    planTier: 'master',
    interval: 'yearly',
    senderNumber: '+8801711-223344',
    trxId: ' ngd77a90bc ',
  });
  assert.equal(okYearly.valid, true);
  assert.equal(okYearly.normalizedSenderNumber, '01711223344');
  assert.equal(okYearly.normalizedTrxId, 'NGD77A90BC');
  assert.equal(okYearly.amountBdt, 2990);
  assert.equal(okYearly.couponUsed, '');

  const okCouponMonthly = validateBdPaymentSubmission({
    method: 'bkash',
    planTier: 'pro',
    interval: 'monthly',
    senderNumber: '01711223344',
    trxId: 'BKA8X92LM1',
    couponCode: 'friendchess',
    redeemedCoupons: [],
  });
  assert.equal(okCouponMonthly.valid, true);
  assert.equal(okCouponMonthly.amountBdt, 20);
  assert.equal(okCouponMonthly.originalAmountBdt, 149);
  assert.equal(okCouponMonthly.couponUsed, 'FRIENDCHESS');

  const blockedYearlyCoupon = validateBdPaymentSubmission({
    method: 'bkash',
    planTier: 'pro',
    interval: 'yearly',
    senderNumber: '01711223344',
    trxId: 'BKA8X92LM1',
    couponCode: 'FRIENDCHESS',
    redeemedCoupons: [],
  });
  assert.equal(blockedYearlyCoupon.valid, false);
  assert.equal(blockedYearlyCoupon.errorBn, 'এই কুপনটি শুধুমাত্র মাসিক প্ল্যানের জন্য প্রযোজ্য');

  const blockedRepeatCoupon = validateBdPaymentSubmission({
    method: 'bkash',
    planTier: 'master',
    interval: 'monthly',
    senderNumber: '01711223344',
    trxId: 'BKA8X92LM1',
    couponCode: 'FRIENDCHESS',
    redeemedCoupons: ['FRIENDCHESS'],
  });
  assert.equal(blockedRepeatCoupon.valid, false);
});

test('buildPaymentRequestId creates valid Firestore document IDs and 30-day expiry automatically reverts to inactive/Free', () => {
  const reqId = buildPaymentRequestId('user@abc!123', 1733300000000, 'k9x');
  assert.match(reqId, /^[a-zA-Z0-9_-]{8,128}$/);

  const base = 1_700_000_000_000;
  const monthlyExp = computeSubscriptionExpiryMs('monthly', base);
  const yearlyExp = computeSubscriptionExpiryMs('yearly', base);
  assert.equal(monthlyExp - base, 30 * 24 * 60 * 60 * 1000);
  assert.equal(yearlyExp - base, 365 * 24 * 60 * 60 * 1000);

  assert.equal(
    isSubscriptionCurrentlyActive({ plan: 'pro', status: 'active', expiresAtMs: monthlyExp }, base + 1000),
    true
  );
  assert.equal(
    isSubscriptionCurrentlyActive({ plan: 'pro', status: 'active', expiresAtMs: monthlyExp }, monthlyExp),
    false
  );
  assert.equal(
    isSubscriptionCurrentlyActive({ plan: 'pro', status: 'active', expiresAtMs: monthlyExp }, monthlyExp + 1),
    false
  );
  assert.equal(
    isSubscriptionCurrentlyActive(
      { plan: 'free', planType: 'master', status: 'active', expiresAtMs: 0, expiresAt: monthlyExp },
      base + 1000
    ),
    false
  );
  assert.equal(
    isSubscriptionCurrentlyActive({ plan: 'master', status: 'canceled', expiresAtMs: yearlyExp }, base + 1000),
    false
  );
});
