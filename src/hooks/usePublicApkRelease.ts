import { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import {
  fetchLatestPublicApkRelease,
  formatApkSizeMb,
  getAppVersionSnapshot,
  getDirectLatestApkUrl,
  getReleasesPageUrl,
  getRepositoryUrl,
  type AppUpdateInfo,
} from '../lib/appUpdate';

export interface PublicApkState {
  isNativeAndroid: boolean;
  loading: boolean;
  release: AppUpdateInfo | null;
  downloadUrl: string;
  releasesPageUrl: string;
  repoUrl: string;
  versionLabel: string | null;
  sizeLabel: string | null;
  assetName: string;
  notes: string;
  sha256: string | null;
  signedRelease: boolean | null;
}

export function usePublicApkRelease(): PublicApkState {
  const isNativeAndroid =
    Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  const snap = getAppVersionSnapshot();
  const fallbackUrl =
    getDirectLatestApkUrl(snap.githubRepo) ??
    'https://github.com/amranul653-hash/chess-bangla/releases/latest/download/ChessBangla-release.apk';
  const fallbackReleasesUrl =
    getReleasesPageUrl(snap.githubRepo) ??
    'https://github.com/amranul653-hash/chess-bangla/releases/latest';
  const repoUrl =
    getRepositoryUrl(snap.githubRepo) ??
    'https://github.com/amranul653-hash/chess-bangla';

  const [loading, setLoading] = useState(true);
  const [release, setRelease] = useState<AppUpdateInfo | null>(null);

  useEffect(() => {
    let active = true;
    void fetchLatestPublicApkRelease({ repo: snap.githubRepo }).then((res) => {
      if (!active) return;
      if (res.release) {
        setRelease(res.release);
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [snap.githubRepo]);

  return {
    isNativeAndroid,
    loading,
    release,
    downloadUrl: release?.downloadUrl ?? fallbackUrl,
    releasesPageUrl: release?.releaseUrl ?? fallbackReleasesUrl,
    repoUrl,
    versionLabel: release?.versionName ? `v${release.versionName}` : null,
    sizeLabel: formatApkSizeMb(release?.assetSizeBytes),
    assetName: release?.assetName ?? 'ChessBangla-release.apk',
    notes: release?.notes ?? '',
    sha256: release?.sha256 ?? null,
    signedRelease: release?.signedRelease ?? null,
  };
}
