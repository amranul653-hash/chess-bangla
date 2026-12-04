import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BD_MERCHANT_WALLET,
  buildPaymentRequestId,
  computeSubscriptionExpiryMs,
  formatBdtDigits,
  getPlanPriceBdt,
  isSubscriptionCurrentlyActive,
  isValidBdPhoneNumber,
  isValidTrxId,
  normalizeBdPhoneNumber,
  normalizeTrxId,
  validateBdPaymentSubmission,
} from '../billing/bdPaymentHelpers';

test('BD merchant wallet number matches configured 01880951223 and prices match tiers', () => {
  assert.equal(BD_MERCHANT_WALLET.number, '01880951223');
  assert.deepEqual(BD_MERCHANT_WALLET.methods, ['bkash', 'nagad']);
  assert.equal(getPlanPriceBdt('pro', 'monthly'), 199);
  assert.equal(getPlanPriceBdt('pro', 'yearly'), 1490);
  assert.equal(getPlanPriceBdt('master', 'monthly'), 399);
  assert.equal(getPlanPriceBdt('master', 'yearly'), 2990);
  assert.equal(formatBdtDigits(1490, 'bn'), '৳১,৪৯০');
  assert.equal(formatBdtDigits(199, 'en'), '৳199');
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

test('validateBdPaymentSubmission rejects bad fields and outputs clean normalized data', () => {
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

  const ok = validateBdPaymentSubmission({
    method: 'nagad',
    planTier: 'master',
    interval: 'yearly',
    senderNumber: '+8801711-223344',
    trxId: ' ngd77a90bc ',
  });
  assert.equal(ok.valid, true);
  assert.equal(ok.normalizedSenderNumber, '01711223344');
  assert.equal(ok.normalizedTrxId, 'NGD77A90BC');
  assert.equal(ok.amountBdt, 2990);
});

test('buildPaymentRequestId creates valid Firestore document IDs and expiry logic evaluates active plans', () => {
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
    isSubscriptionCurrentlyActive({ plan: 'pro', status: 'active', expiresAtMs: monthlyExp }, monthlyExp + 1),
    false
  );
  assert.equal(
    isSubscriptionCurrentlyActive({ plan: 'free', status: 'active', expiresAtMs: monthlyExp }, base + 1000),
    false
  );
  assert.equal(
    isSubscriptionCurrentlyActive({ plan: 'master', status: 'canceled', expiresAtMs: yearlyExp }, base + 1000),
    false
  );
});
