import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyGoogleSignInError } from '../auth/userProfileHelpers';

test('classifyGoogleSignInError treats web popup close and native cancellation as cancelled', () => {
  assert.deepEqual(
    classifyGoogleSignInError({ code: 'auth/popup-closed-by-user' }, 'bn'),
    { cancelled: true, message: null }
  );
  assert.deepEqual(
    classifyGoogleSignInError(new Error('GetCredentialCancellationException: user canceled'), 'en'),
    { cancelled: true, message: null }
  );
  assert.deepEqual(
    classifyGoogleSignInError({ code: '12501', message: 'Sign in was canceled' }, 'bn'),
    { cancelled: true, message: null }
  );
});

test('classifyGoogleSignInError surfaces actionable native setup guidance', () => {
  const res = classifyGoogleSignInError(new Error('ApiException: 10: DeveloperError'), 'bn');
  assert.equal(res.cancelled, false);
  assert.ok(res.message && res.message.includes('google-services.json'));
});

test('classifyGoogleSignInError handles popup-blocked and unknown errors with details', () => {
  const blocked = classifyGoogleSignInError({ code: 'auth/popup-blocked' }, 'en');
  assert.equal(blocked.cancelled, false);
  assert.ok(blocked.message && blocked.message.toLowerCase().includes('popup'));

  const unknown = classifyGoogleSignInError({ code: 'auth/network-request-failed' }, 'bn');
  assert.equal(unknown.cancelled, false);
  assert.ok(unknown.message && unknown.message.includes('auth/network-request-failed'));
});
