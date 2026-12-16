import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createCrazyGamesLifecycleController,
  detectCrazyGamesMode,
  resolveDefaultLanguageForPlatform,
  type CrazyGamesSdkApi,
} from '../platform/crazygames';

test('detectCrazyGamesMode detects build mode, query override, and crazygames hostnames only', () => {
  assert.equal(detectCrazyGamesMode({ vitePlatform: 'crazygames' }), true);
  assert.equal(detectCrazyGamesMode({ mode: 'crazygames' }), true);
  assert.equal(detectCrazyGamesMode({ search: '?crazygames=1&autostart=1' }), true);
  assert.equal(detectCrazyGamesMode({ search: '?platform=crazygames' }), true);
  assert.equal(detectCrazyGamesMode({ hostname: 'game-files.crazygames.com' }), true);
  assert.equal(detectCrazyGamesMode({ hostname: 'www.crazygames.com' }), true);

  assert.equal(detectCrazyGamesMode({}), false);
  assert.equal(detectCrazyGamesMode({ hostname: 'chessbangla.netlify.app' }), false);
  assert.equal(detectCrazyGamesMode({ hostname: 'localhost', search: '?autostart=1' }), false);
});

test('resolveDefaultLanguageForPlatform defaults to en on CrazyGames and bn otherwise', () => {
  assert.equal(resolveDefaultLanguageForPlatform(true), 'en');
  assert.equal(resolveDefaultLanguageForPlatform(false), 'bn');
});

test('createCrazyGamesLifecycleController balances loading, gameplayStart/Stop, and midgame ads', () => {
  const calls: string[] = [];
  let muteEvents: boolean[] = [];

  const mockSdk: CrazyGamesSdkApi = {
    game: {
      loadingStart: () => calls.push('loadingStart'),
      loadingStop: () => calls.push('loadingStop'),
      gameplayStart: () => calls.push('gameplayStart'),
      gameplayStop: () => calls.push('gameplayStop'),
      happytime: () => calls.push('happytime'),
    },
    ad: {
      requestAd: (_type, cb) => {
        calls.push('requestAd');
        cb.adStarted?.();
        cb.adFinished?.();
      },
    },
  };

  const controller = createCrazyGamesLifecycleController(() => mockSdk);

  controller.markLoadingStarted();
  controller.markLoadingStarted(); // idempotent
  controller.markLoadingStopped();
  controller.markLoadingStopped(); // idempotent

  // Calling stop before start should be ignored
  controller.setGameplayActive(false);
  controller.setGameplayActive(true);
  controller.setGameplayActive(true); // idempotent
  assert.equal(controller.isGameplayActive(), true);

  controller.triggerHappytime();

  let doneCalled = false;
  controller.requestMidgameAd({
    onMuteChange: (muted) => muteEvents.push(muted),
    onDone: () => {
      doneCalled = true;
    },
  });

  assert.equal(doneCalled, true);
  assert.deepEqual(muteEvents, [true, false]);
  assert.equal(controller.isGameplayActive(), true);

  controller.setGameplayActive(false);
  assert.deepEqual(calls, [
    'loadingStart',
    'loadingStop',
    'gameplayStart',
    'happytime',
    'requestAd',
    'gameplayStop',
    'gameplayStart',
    'gameplayStop',
  ]);
});
