import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyGoogleSignInError,
  isGoogleSignInCancellation,
  shouldFallbackToLegacyGoogleSignIn,
} from '../auth/userProfileHelpers';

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

test('shouldFallbackToLegacyGoogleSignIn skips fallback on cancel and triggers fallback on Credential Manager errors', () => {
  assert.equal(
    isGoogleSignInCancellation(new Error('GetCredentialCancellationException: user canceled')),
    true
  );
  assert.equal(
    shouldFallbackToLegacyGoogleSignIn(new Error('GetCredentialCancellationException: user canceled')),
    false
  );
  assert.equal(shouldFallbackToLegacyGoogleSignIn({ code: '12501' }), false);

  assert.equal(
    shouldFallbackToLegacyGoogleSignIn(new Error('NoCredentialException: No credentials available')),
    true
  );
  assert.equal(shouldFallbackToLegacyGoogleSignIn(new Error('missing_id_token')), true);
});

test('classifyGoogleSignInError surfaces actionable native setup guidance with error detail', () => {
  const res = classifyGoogleSignInError(new Error('ApiException: 10: DeveloperError'), 'bn');
  assert.equal(res.cancelled, false);
  assert.ok(res.message && res.message.includes('google-services.json'));
  assert.ok(res.message && res.message.includes('DeveloperError'));
});

test('classifyGoogleSignInError handles popup-blocked, in-app WebView, and unknown errors with details', () => {
  const blocked = classifyGoogleSignInError({ code: 'auth/popup-blocked' }, 'en');
  assert.equal(blocked.cancelled, false);
  assert.ok(blocked.message && blocked.message.toLowerCase().includes('popup'));

  const inAppWebView = classifyGoogleSignInError(
    { code: 'auth/operation-not-supported-in-this-environment' },
    'bn'
  );
  assert.equal(inAppWebView.cancelled, false);
  assert.ok(inAppWebView.message && inAppWebView.message.includes('Chrome/Safari'));

  const unknown = classifyGoogleSignInError({ code: 'auth/network-request-failed' }, 'bn');
  assert.equal(unknown.cancelled, false);
  assert.ok(unknown.message && unknown.message.includes('auth/network-request-failed'));
});
