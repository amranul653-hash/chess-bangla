export interface GitHubReleaseAsset {
  name: string;
  browser_download_url: string;
  size?: number;
  content_type?: string;
}

export interface GitHubReleasePayload {
  tag_name?: string;
  name?: string;
  body?: string | null;
  html_url?: string;
  draft?: boolean;
  prerelease?: boolean;
  published_at?: string;
  assets?: GitHubReleaseAsset[];
}

export interface AppUpdateInfo {
  versionName: string;
  versionCode: number | null;
  downloadUrl: string;
  releaseUrl: string;
  assetName: string;
  assetSizeBytes: number | null;
  notes: string;
  publishedAt: string | null;
  sha256?: string | null;
  signedRelease?: boolean | null;
}

export interface AppVersionSnapshot {
  versionName: string;
  versionCode: number;
  githubRepo: string;
}

export const DEFAULT_GITHUB_REPO = 'amranul653-hash/chess-bangla';

const META_REGEX = /<!--\s*chessbangla-meta:\s*(\{[\s\S]*?\})\s*-->/i;
const GITHUB_REPO_REGEX = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const DISMISSED_KEY = 'cb_dismissed_update_v1';
const LAST_CHECK_KEY = 'cb_last_update_check_v1';
const PUBLIC_RELEASE_CACHE_KEY = 'cb_public_apk_release_v1';
export const AUTO_CHECK_COOLDOWN_MS = 30 * 60 * 1000;
export const PUBLIC_RELEASE_CACHE_TTL_MS = 10 * 60 * 1000;

function readViteEnv(): Record<string, string | undefined> {
  try {
    const meta = import.meta as unknown as { env?: Record<string, string | undefined> };
    return meta?.env ?? {};
  } catch {
    return {};
  }
}

export function getAppVersionSnapshot(): AppVersionSnapshot {
  const env = readViteEnv();
  const rawName = (env.VITE_APP_VERSION ?? '').trim();
  const rawCode = Number.parseInt((env.VITE_APP_VERSION_CODE ?? '').trim(), 10);
  const rawRepo = (env.VITE_GITHUB_REPO ?? '').trim();
  const resolvedRepo = isValidGithubRepo(rawRepo) ? rawRepo : DEFAULT_GITHUB_REPO;

  return {
    versionName: rawName || '1.0.0',
    versionCode: Number.isFinite(rawCode) && rawCode > 0 ? rawCode : 1,
    githubRepo: resolvedRepo,
  };
}

export function isValidGithubRepo(repo: string): boolean {
  return GITHUB_REPO_REGEX.test(repo.trim());
}

export function getDirectLatestApkUrl(
  repo: string = getAppVersionSnapshot().githubRepo,
  assetFileName: string = 'ChessBangla-release.apk'
): string | null {
  const cleanRepo = repo.trim();
  if (!isValidGithubRepo(cleanRepo)) return null;
  const cleanAsset = assetFileName.trim();
  if (!cleanAsset || !/^[A-Za-z0-9_.-]+\.apk$/i.test(cleanAsset)) return null;
  return sanitizeHttpsUrl(`https://github.com/${cleanRepo}/releases/latest/download/${cleanAsset}`);
}

export function getReleasesPageUrl(repo: string = getAppVersionSnapshot().githubRepo): string | null {
  const cleanRepo = repo.trim();
  if (!isValidGithubRepo(cleanRepo)) return null;
  return sanitizeHttpsUrl(`https://github.com/${cleanRepo}/releases/latest`);
}

export function getRepositoryUrl(repo: string = getAppVersionSnapshot().githubRepo): string | null {
  const cleanRepo = repo.trim();
  if (!isValidGithubRepo(cleanRepo)) return null;
  return sanitizeHttpsUrl(`https://github.com/${cleanRepo}`);
}

export function normalizeVersionParts(version: string): number[] {
  const cleaned = version.trim().replace(/^v/i, '').split('-')[0] ?? '';
  if (!cleaned) return [0];
  return cleaned.split('.').map((part) => {
    const n = Number.parseInt(part.replace(/[^0-9]/g, ''), 10);
    return Number.isFinite(n) ? n : 0;
  });
}

export function compareSemver(a: string, b: string): number {
  const partsA = normalizeVersionParts(a);
  const partsB = normalizeVersionParts(b);
  const len = Math.max(partsA.length, partsB.length);
  for (let i = 0; i < len; i++) {
    const va = partsA[i] ?? 0;
    const vb = partsB[i] ?? 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
}

const SHA256_REGEX = /^[a-f0-9]{64}$/i;

export function parseReleaseMetadata(
  body?: string | null,
  tagName?: string | null
): {
  versionCode: number | null;
  versionName: string | null;
  sha256: string | null;
  signedRelease: boolean | null;
} {
  if (typeof body === 'string') {
    const match = body.match(META_REGEX);
    if (match?.[1]) {
      try {
        const parsed = JSON.parse(match[1]) as {
          versionCode?: unknown;
          versionName?: unknown;
          sha256?: unknown;
          signedRelease?: unknown;
        };
        const code =
          typeof parsed.versionCode === 'number' && Number.isFinite(parsed.versionCode)
            ? Math.trunc(parsed.versionCode)
            : typeof parsed.versionCode === 'string'
            ? Number.parseInt(parsed.versionCode, 10)
            : NaN;
        const name =
          typeof parsed.versionName === 'string' && parsed.versionName.trim()
            ? parsed.versionName.trim().replace(/^v/i, '')
            : null;
        const sha256 =
          typeof parsed.sha256 === 'string' && SHA256_REGEX.test(parsed.sha256.trim())
            ? parsed.sha256.trim().toLowerCase()
            : null;
        const signedRelease =
          typeof parsed.signedRelease === 'boolean' ? parsed.signedRelease : null;
        return {
          versionCode: Number.isFinite(code) && code > 0 ? code : null,
          versionName: name,
          sha256,
          signedRelease,
        };
      } catch {
        // fallback to tag parsing below
      }
    }
  }

  const cleanTag = (tagName ?? '').trim().replace(/^v/i, '');
  const parts = normalizeVersionParts(cleanTag);
  if (parts.length >= 3 && parts[0] === 1 && parts[1] === 0 && parts[2] > 0) {
    return {
      versionCode: 100 + parts[2],
      versionName: cleanTag || null,
      sha256: null,
      signedRelease: null,
    };
  }

  return {
    versionCode: null,
    versionName: cleanTag || null,
    sha256: null,
    signedRelease: null,
  };
}

export function extractReleaseNotes(body?: string | null): string {
  if (!body || typeof body !== 'string') return '';
  return body.replace(META_REGEX, '').trim();
}

export function sanitizeHttpsUrl(rawUrl?: string | null): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 1000) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function selectApkAsset(assets?: GitHubReleaseAsset[] | null): GitHubReleaseAsset | null {
  if (!Array.isArray(assets) || assets.length === 0) return null;
  const validApkAssets = assets.filter((asset) => {
    if (!asset || typeof asset.name !== 'string') return false;
    if (!asset.name.toLowerCase().endsWith('.apk')) return false;
    return sanitizeHttpsUrl(asset.browser_download_url) !== null;
  });

  if (validApkAssets.length === 0) return null;

  const preferredRelease = validApkAssets.find((asset) =>
    asset.name.toLowerCase().includes('release')
  );
  if (preferredRelease) return preferredRelease;

  return validApkAssets[0];
}

export function evaluateUpdateRelease(
  release: GitHubReleasePayload | null | undefined,
  current: Pick<AppVersionSnapshot, 'versionName' | 'versionCode'>
): AppUpdateInfo | null {
  if (!release || release.draft || release.prerelease) return null;

  const asset = selectApkAsset(release.assets);
  if (!asset) return null;

  const downloadUrl = sanitizeHttpsUrl(asset.browser_download_url);
  if (!downloadUrl) return null;

  const meta = parseReleaseMetadata(release.body, release.tag_name);
  const remoteVersionName =
    meta.versionName || (release.tag_name ?? '').trim().replace(/^v/i, '') || '1.0.0';
  const remoteVersionCode = meta.versionCode;

  const isNewerByCode =
    remoteVersionCode !== null && remoteVersionCode > current.versionCode;
  const isSameOrEqualCode =
    remoteVersionCode !== null && remoteVersionCode <= current.versionCode;
  const isNewerBySemver = compareSemver(remoteVersionName, current.versionName) > 0;

  // When both builds provide an explicit versionCode, trust versionCode as authoritative
  // unless semver strictly bumped while versionCode wasn't present on the remote release.
  const hasNewerVersion =
    remoteVersionCode !== null ? isNewerByCode : isNewerBySemver;

  if (!hasNewerVersion || (remoteVersionCode !== null && isSameOrEqualCode)) {
    return null;
  }

  const releaseUrl = sanitizeHttpsUrl(release.html_url) ?? downloadUrl;
  return {
    versionName: remoteVersionName,
    versionCode: remoteVersionCode,
    downloadUrl,
    releaseUrl,
    assetName: asset.name,
    assetSizeBytes: typeof asset.size === 'number' && asset.size > 0 ? asset.size : null,
    notes: extractReleaseNotes(release.body),
    publishedAt: typeof release.published_at === 'string' ? release.published_at : null,
    sha256: meta.sha256,
    signedRelease: meta.signedRelease,
  };
}

export function buildReleaseUpdateKey(info: Pick<AppUpdateInfo, 'versionName' | 'versionCode'>): string {
  return `${info.versionName}#${info.versionCode ?? 0}`;
}

export function isUpdateDismissed(
  info: Pick<AppUpdateInfo, 'versionName' | 'versionCode'>,
  storage: Pick<Storage, 'getItem'> | null = typeof window !== 'undefined' ? window.localStorage : null
): boolean {
  if (!storage) return false;
  try {
    return storage.getItem(DISMISSED_KEY) === buildReleaseUpdateKey(info);
  } catch {
    return false;
  }
}

export function dismissUpdateVersion(
  info: Pick<AppUpdateInfo, 'versionName' | 'versionCode'>,
  storage: Pick<Storage, 'setItem'> | null = typeof window !== 'undefined' ? window.localStorage : null
): void {
  if (!storage) return;
  try {
    storage.setItem(DISMISSED_KEY, buildReleaseUpdateKey(info));
  } catch {
    // ignore storage errors
  }
}

export function shouldAutoCheckUpdate(
  nowMs: number = Date.now(),
  storage: Pick<Storage, 'getItem'> | null = typeof window !== 'undefined' ? window.localStorage : null
): boolean {
  if (!storage) return true;
  try {
    const raw = storage.getItem(LAST_CHECK_KEY);
    if (!raw) return true;
    const prev = Number.parseInt(raw, 10);
    if (!Number.isFinite(prev)) return true;
    return nowMs - prev >= AUTO_CHECK_COOLDOWN_MS;
  } catch {
    return true;
  }
}

export function markAutoCheckAttempt(
  nowMs: number = Date.now(),
  storage: Pick<Storage, 'setItem'> | null = typeof window !== 'undefined' ? window.localStorage : null
): void {
  if (!storage) return;
  try {
    storage.setItem(LAST_CHECK_KEY, String(nowMs));
  } catch {
    // ignore storage errors
  }
}

export function formatApkSizeMb(bytes: number | null | undefined): string | null {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return null;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export type UpdateCheckResult =
  | { status: 'not_configured'; update: null }
  | { status: 'up_to_date'; update: null }
  | { status: 'update_available'; update: AppUpdateInfo }
  | { status: 'error'; update: null; error: string };

export async function fetchLatestAppUpdate(options?: {
  repo?: string;
  currentVersionName?: string;
  currentVersionCode?: number;
  fetchImpl?: typeof fetch;
}): Promise<UpdateCheckResult> {
  const snap = getAppVersionSnapshot();
  const repo = (options?.repo ?? snap.githubRepo).trim();
  if (!isValidGithubRepo(repo)) {
    return { status: 'not_configured', update: null };
  }

  const fetchFn = options?.fetchImpl ?? (typeof fetch !== 'undefined' ? fetch : null);
  if (!fetchFn) {
    return { status: 'error', update: null, error: 'Fetch unavailable' };
  }

  const apiUrl = `https://api.github.com/repos/${repo}/releases/latest`;
  try {
    const res = await fetchFn(apiUrl, {
      headers: {
        Accept: 'application/vnd.github+json',
      },
    });
    if (res.status === 404) {
      return { status: 'up_to_date', update: null };
    }
    if (!res.ok) {
      return { status: 'error', update: null, error: `HTTP ${res.status}` };
    }
    const payload = (await res.json()) as GitHubReleasePayload;
    const update = evaluateUpdateRelease(payload, {
      versionName: options?.currentVersionName ?? snap.versionName,
      versionCode: options?.currentVersionCode ?? snap.versionCode,
    });
    if (!update) {
      return { status: 'up_to_date', update: null };
    }
    return { status: 'update_available', update };
  } catch (err) {
    return {
      status: 'error',
      update: null,
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}

export function buildPublicApkReleaseInfo(
  release: GitHubReleasePayload | null | undefined,
  repo: string = getAppVersionSnapshot().githubRepo
): AppUpdateInfo | null {
  if (!release || release.draft || release.prerelease) return null;

  const asset = selectApkAsset(release.assets);
  const downloadUrl =
    (asset ? sanitizeHttpsUrl(asset.browser_download_url) : null) ?? getDirectLatestApkUrl(repo);
  if (!downloadUrl) return null;

  const meta = parseReleaseMetadata(release.body, release.tag_name);
  const versionName =
    meta.versionName || (release.tag_name ?? '').trim().replace(/^v/i, '') || '1.0.0';
  const releaseUrl = sanitizeHttpsUrl(release.html_url) ?? getReleasesPageUrl(repo) ?? downloadUrl;

  return {
    versionName,
    versionCode: meta.versionCode,
    downloadUrl,
    releaseUrl,
    assetName: asset?.name || 'ChessBangla-release.apk',
    assetSizeBytes:
      asset && typeof asset.size === 'number' && asset.size > 0 ? asset.size : null,
    notes: extractReleaseNotes(release.body),
    publishedAt: typeof release.published_at === 'string' ? release.published_at : null,
    sha256: meta.sha256,
    signedRelease: meta.signedRelease,
  };
}

export interface PublicApkReleaseResult {
  release: AppUpdateInfo | null;
  fallbackDownloadUrl: string | null;
  releasesPageUrl: string | null;
  source: 'api' | 'cache' | 'fallback';
}

export async function fetchLatestPublicApkRelease(options?: {
  repo?: string;
  fetchImpl?: typeof fetch;
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null;
  nowMs?: number;
}): Promise<PublicApkReleaseResult> {
  const snap = getAppVersionSnapshot();
  const repo = (options?.repo ?? snap.githubRepo).trim();
  const fallbackDownloadUrl = getDirectLatestApkUrl(repo);
  const releasesPageUrl = getReleasesPageUrl(repo);

  if (!isValidGithubRepo(repo)) {
    return {
      release: null,
      fallbackDownloadUrl: null,
      releasesPageUrl: null,
      source: 'fallback',
    };
  }

  const storage =
    options?.storage !== undefined
      ? options.storage
      : typeof window !== 'undefined'
      ? window.sessionStorage
      : null;
  const nowMs = options?.nowMs ?? Date.now();
  const cacheKey = `${PUBLIC_RELEASE_CACHE_KEY}:${repo}`;

  if (storage) {
    try {
      const cachedRaw = storage.getItem(cacheKey);
      if (cachedRaw) {
        const cached = JSON.parse(cachedRaw) as {
          fetchedAt?: number;
          release?: AppUpdateInfo | null;
        };
        if (
          cached &&
          typeof cached.fetchedAt === 'number' &&
          nowMs - cached.fetchedAt < PUBLIC_RELEASE_CACHE_TTL_MS &&
          cached.release &&
          sanitizeHttpsUrl(cached.release.downloadUrl)
        ) {
          return {
            release: cached.release,
            fallbackDownloadUrl,
            releasesPageUrl,
            source: 'cache',
          };
        }
      }
    } catch {
      // ignore corrupted cache
    }
  }

  const fetchFn = options?.fetchImpl ?? (typeof fetch !== 'undefined' ? fetch : null);
  if (!fetchFn) {
    return {
      release: null,
      fallbackDownloadUrl,
      releasesPageUrl,
      source: 'fallback',
    };
  }

  const apiUrl = `https://api.github.com/repos/${repo}/releases/latest`;
  try {
    const res = await fetchFn(apiUrl, {
      headers: {
        Accept: 'application/vnd.github+json',
      },
    });
    if (!res.ok) {
      return {
        release: null,
        fallbackDownloadUrl,
        releasesPageUrl,
        source: 'fallback',
      };
    }
    const payload = (await res.json()) as GitHubReleasePayload;
    const release = buildPublicApkReleaseInfo(payload, repo);
    if (release && storage) {
      try {
        storage.setItem(cacheKey, JSON.stringify({ fetchedAt: nowMs, release }));
      } catch {
        // ignore storage quota failure
      }
    }
    return {
      release,
      fallbackDownloadUrl,
      releasesPageUrl,
      source: release ? 'api' : 'fallback',
    };
  } catch {
    return {
      release: null,
      fallbackDownloadUrl,
      releasesPageUrl,
      source: 'fallback',
    };
  }
}
