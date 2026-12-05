import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPublicApkReleaseInfo,
  compareSemver,
  dismissUpdateVersion,
  evaluateUpdateRelease,
  extractReleaseNotes,
  fetchLatestAppUpdate,
  fetchLatestPublicApkRelease,
  getDirectLatestApkUrl,
  getReleasesPageUrl,
  getRepositoryUrl,
  isUpdateDismissed,
  parseReleaseMetadata,
  selectApkAsset,
  shouldAutoCheckUpdate,
  AUTO_CHECK_COOLDOWN_MS,
  type GitHubReleasePayload,
} from '../appUpdate';

test('compareSemver compares multi-part version strings accurately', () => {
  assert.equal(compareSemver('v1.0.10', '1.0.2'), 1);
  assert.equal(compareSemver('1.0.2', '1.0.2'), 0);
  assert.equal(compareSemver('1.0.1', '1.0.2'), -1);
  assert.equal(compareSemver('1.1.0', '1.0.99'), 1);
});

test('parseReleaseMetadata extracts explicit JSON metadata comment, sha256, and falls back cleanly', () => {
  const sampleSha = 'a'.repeat(64);
  const fromMeta = parseReleaseMetadata(
    `নতুন ফিচার যোগ হয়েছে\n\n<!-- chessbangla-meta: {"versionCode": 114, "versionName": "1.0.14", "sha256": "${sampleSha.toUpperCase()}", "signedRelease": true} -->`,
    'v1.0.14'
  );
  assert.equal(fromMeta.versionCode, 114);
  assert.equal(fromMeta.versionName, '1.0.14');
  assert.equal(fromMeta.sha256, sampleSha);
  assert.equal(fromMeta.signedRelease, true);

  const badSha = parseReleaseMetadata(
    '<!-- chessbangla-meta: {"versionCode": 115, "versionName": "1.0.15", "sha256": "not-valid-hex"} -->',
    'v1.0.15'
  );
  assert.equal(badSha.sha256, null);
  assert.equal(badSha.signedRelease, null);

  const fallback = parseReleaseMetadata('Simple notes', 'v1.0.7');
  assert.equal(fallback.versionCode, 107);
  assert.equal(fallback.versionName, '1.0.7');
  assert.equal(fallback.sha256, null);
});

test('extractReleaseNotes strips embedded metadata HTML comment cleanly', () => {
  const clean = extractReleaseNotes(
    'Bluetooth 1v1 ঠিক করা হয়েছে\n<!-- chessbangla-meta: {"versionCode": 105, "versionName": "1.0.5"} -->'
  );
  assert.equal(clean, 'Bluetooth 1v1 ঠিক করা হয়েছে');
});

test('selectApkAsset prefers signed release APK and rejects non-https URLs', () => {
  const chosen = selectApkAsset([
    {
      name: 'ChessBangla-debug.apk',
      browser_download_url: 'https://github.com/user/repo/releases/download/v1.0.2/ChessBangla-debug.apk',
      size: 12_000_000,
    },
    {
      name: 'ChessBangla-release.apk',
      browser_download_url: 'https://github.com/user/repo/releases/download/v1.0.2/ChessBangla-release.apk',
      size: 10_500_000,
    },
  ]);
  assert.equal(chosen?.name, 'ChessBangla-release.apk');

  const insecure = selectApkAsset([
    {
      name: 'ChessBangla-release.apk',
      browser_download_url: 'http://example.com/app.apk',
    },
  ]);
  assert.equal(insecure, null);
});

test('evaluateUpdateRelease detects newer release and ignores equal/older/draft releases', () => {
  const release: GitHubReleasePayload = {
    tag_name: 'v1.0.5',
    html_url: 'https://github.com/amranul/chessbangla/releases/tag/v1.0.5',
    body: 'দ্রুততর বোর্ড অ্যানিমেশন\n<!-- chessbangla-meta: {"versionCode": 105, "versionName": "1.0.5"} -->',
    published_at: '2026-12-04T10:00:00Z',
    assets: [
      {
        name: 'ChessBangla-release.apk',
        browser_download_url: 'https://github.com/amranul/chessbangla/releases/download/v1.0.5/ChessBangla-release.apk',
        size: 15_728_640,
      },
    ],
  };

  const newer = evaluateUpdateRelease(release, { versionName: '1.0.0', versionCode: 1 });
  assert.ok(newer);
  assert.equal(newer.versionName, '1.0.5');
  assert.equal(newer.versionCode, 105);
  assert.equal(newer.notes, 'দ্রুততর বোর্ড অ্যানিমেশন');

  const same = evaluateUpdateRelease(release, { versionName: '1.0.5', versionCode: 105 });
  assert.equal(same, null);

  const draft = evaluateUpdateRelease({ ...release, draft: true }, { versionName: '1.0.0', versionCode: 1 });
  assert.equal(draft, null);
});

test('dismissUpdateVersion and cooldown helpers track state accurately', () => {
  const mem = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => {
      mem.set(k, v);
    },
  };

  assert.equal(isUpdateDismissed({ versionName: '1.0.5', versionCode: 105 }, mockStorage), false);
  dismissUpdateVersion({ versionName: '1.0.5', versionCode: 105 }, mockStorage);
  assert.equal(isUpdateDismissed({ versionName: '1.0.5', versionCode: 105 }, mockStorage), true);
  assert.equal(isUpdateDismissed({ versionName: '1.0.6', versionCode: 106 }, mockStorage), false);

  mockStorage.setItem('cb_last_update_check_v1', '1000000');
  assert.equal(shouldAutoCheckUpdate(1000000 + 5_000, mockStorage), false);
  assert.equal(shouldAutoCheckUpdate(1000000 + AUTO_CHECK_COOLDOWN_MS + 1, mockStorage), true);
});

test('fetchLatestAppUpdate handles unconfigured repo, 404, and valid update response', async () => {
  const unconfigured = await fetchLatestAppUpdate({ repo: '' });
  assert.equal(unconfigured.status, 'not_configured');

  const notFound = await fetchLatestAppUpdate({
    repo: 'amranul/chessbangla',
    fetchImpl: async () => new Response(null, { status: 404 }),
  });
  assert.equal(notFound.status, 'up_to_date');

  const available = await fetchLatestAppUpdate({
    repo: 'amranul/chessbangla',
    currentVersionName: '1.0.0',
    currentVersionCode: 1,
    fetchImpl: async () =>
      new Response(
        JSON.stringify({
          tag_name: 'v1.0.8',
          body: 'নতুন আপডেট\n<!-- chessbangla-meta: {"versionCode": 108, "versionName": "1.0.8"} -->',
          assets: [
            {
              name: 'ChessBangla-release.apk',
              browser_download_url:
                'https://github.com/amranul/chessbangla/releases/download/v1.0.8/ChessBangla-release.apk',
              size: 12_582_912,
            },
          ],
        }),
        { status: 200 }
      ),
  });
  assert.equal(available.status, 'update_available');
  assert.equal(available.update?.versionCode, 108);
});

test('public APK URL helpers validate repo and asset filename', () => {
  assert.equal(
    getDirectLatestApkUrl('amranul653-hash/chess-bangla'),
    'https://github.com/amranul653-hash/chess-bangla/releases/latest/download/ChessBangla-release.apk'
  );
  assert.equal(
    getReleasesPageUrl('amranul653-hash/chess-bangla'),
    'https://github.com/amranul653-hash/chess-bangla/releases/latest'
  );
  assert.equal(
    getRepositoryUrl('amranul653-hash/chess-bangla'),
    'https://github.com/amranul653-hash/chess-bangla'
  );
  assert.equal(getDirectLatestApkUrl('bad repo/name!'), null);
  assert.equal(getRepositoryUrl('bad repo/name!'), null);
  assert.equal(getDirectLatestApkUrl('amranul653-hash/chess-bangla', '../evil.exe'), null);
});

test('buildPublicApkReleaseInfo and fetchLatestPublicApkRelease return release metadata, cache hits, and direct fallback', async () => {
  const releaseInfo = buildPublicApkReleaseInfo(
    {
      tag_name: 'v1.0.3',
      html_url: 'https://github.com/amranul653-hash/chess-bangla/releases/tag/v1.0.3',
      body: 'bKash ও Nagad যোগ\n<!-- chessbangla-meta: {"versionCode": 103, "versionName": "1.0.3"} -->',
      assets: [
        {
          name: 'ChessBangla-release.apk',
          browser_download_url:
            'https://github.com/amranul653-hash/chess-bangla/releases/download/v1.0.3/ChessBangla-release.apk',
          size: 14_680_064,
        },
      ],
    },
    'amranul653-hash/chess-bangla'
  );
  assert.ok(releaseInfo);
  assert.equal(releaseInfo.versionName, '1.0.3');
  assert.equal(releaseInfo.assetSizeBytes, 14_680_064);

  const mem = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => {
      mem.set(k, v);
    },
  };
  let fetchCount = 0;

  const first = await fetchLatestPublicApkRelease({
    repo: 'amranul653-hash/chess-bangla',
    storage: mockStorage,
    nowMs: 1_000_000,
    fetchImpl: async () => {
      fetchCount += 1;
      return new Response(
        JSON.stringify({
          tag_name: 'v1.0.4',
          assets: [
            {
              name: 'ChessBangla-release.apk',
              browser_download_url:
                'https://github.com/amranul653-hash/chess-bangla/releases/download/v1.0.4/ChessBangla-release.apk',
              size: 15_000_000,
            },
          ],
        }),
        { status: 200 }
      );
    },
  });
  assert.equal(first.source, 'api');
  assert.equal(first.release?.versionName, '1.0.4');
  assert.equal(fetchCount, 1);

  const cached = await fetchLatestPublicApkRelease({
    repo: 'amranul653-hash/chess-bangla',
    storage: mockStorage,
    nowMs: 1_005_000,
    fetchImpl: async () => {
      fetchCount += 1;
      return new Response(null, { status: 500 });
    },
  });
  assert.equal(cached.source, 'cache');
  assert.equal(cached.release?.versionName, '1.0.4');
  assert.equal(fetchCount, 1);

  const fallback = await fetchLatestPublicApkRelease({
    repo: 'amranul653-hash/chess-bangla',
    storage: null,
    fetchImpl: async () => new Response(null, { status: 403 }),
  });
  assert.equal(fallback.source, 'fallback');
  assert.equal(fallback.release, null);
  assert.equal(
    fallback.fallbackDownloadUrl,
    'https://github.com/amranul653-hash/chess-bangla/releases/latest/download/ChessBangla-release.apk'
  );
});
