import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGoogleUsername,
  buildOptimisticGoogleUser,
  formatWelcomeGreeting,
  resolveGreetingName,
  sanitizeAvatarUrl,
} from '../auth/userProfileHelpers';

test('sanitizeAvatarUrl allows valid https URLs and rejects unsafe schemes', () => {
  assert.equal(
    sanitizeAvatarUrl('https://lh3.googleusercontent.com/a/ACg8ocK123=s96-c'),
    'https://lh3.googleusercontent.com/a/ACg8ocK123=s96-c'
  );
  assert.equal(sanitizeAvatarUrl('http://example.com/avatar.png'), undefined);
  assert.equal(sanitizeAvatarUrl('javascript:alert(1)'), undefined);
  assert.equal(sanitizeAvatarUrl('data:image/png;base64,AAA'), undefined);
  assert.equal(sanitizeAvatarUrl('   '), undefined);
  assert.equal(sanitizeAvatarUrl(null), undefined);
});

test('resolveGreetingName and formatWelcomeGreeting handle guest vs signed-in Google user', () => {
  assert.equal(
    resolveGreetingName({ isGuest: true, displayName: 'Guest Player' }, 'অতিথি খেলোয়াড়'),
    'অতিথি খেলোয়াড়'
  );
  assert.equal(
    resolveGreetingName({ isGuest: false, displayName: 'Rana' }, 'Guest Player'),
    'Rana'
  );
  assert.equal(
    formatWelcomeGreeting('Welcome', { isGuest: false, displayName: 'Rana' }, 'Guest Player'),
    'Welcome, Rana'
  );
  assert.equal(
    formatWelcomeGreeting('স্বাগতম', { isGuest: true, displayName: 'Guest Player' }, 'অতিথি খেলোয়াড়'),
    'স্বাগতম, অতিথি খেলোয়াড়'
  );
});

test('buildGoogleUsername creates safe handle within 3-20 alphanumeric/underscore chars', () => {
  const handle = buildGoogleUsername('Amranul.Rana+chess@gmail.com', 'Uid987654');
  assert.match(handle, /^[a-z0-9_]{3,20}$/);
});

test('buildOptimisticGoogleUser sanitizes photoURL and keeps Google displayName', () => {
  const user = buildOptimisticGoogleUser({
    uid: 'firebaseUid123',
    displayName: 'Rana',
    email: 'rana@example.com',
    photoURL: 'https://lh3.googleusercontent.com/a/photo=s96-c',
  });
  assert.equal(user.isGuest, false);
  assert.equal(user.displayName, 'Rana');
  assert.equal(user.authProvider, 'google');
  assert.equal(user.photoURL, 'https://lh3.googleusercontent.com/a/photo=s96-c');

  const unsafePhotoUser = buildOptimisticGoogleUser({
    uid: 'firebaseUid123',
    displayName: 'Rana',
    email: 'rana@example.com',
    photoURL: 'javascript:alert(1)',
  });
  assert.equal(unsafePhotoUser.photoURL, undefined);
  assert.equal(unsafePhotoUser.role, 'user');

  const adminUser = buildOptimisticGoogleUser({
    uid: 'adminUid123',
    displayName: 'Amranul',
    email: 'amranul653@gmail.com',
    emailVerified: true,
  });
  assert.equal(adminUser.role, 'admin');
});
