import type { Language } from '../../types/chess';

export interface CrazyGamesSdkApi {
  getEnvironment?: (cb: (err: unknown, env: 'local' | 'crazygames' | 'disabled') => void) => void;
  game?: {
    loadingStart?: () => void;
    loadingStop?: () => void;
    gameplayStart?: () => void;
    gameplayStop?: () => void;
    happytime?: () => void;
    settings?: {
      muteAudio?: boolean;
    };
    addSettingsChangeListener?: (cb: (settings: { muteAudio?: boolean }) => void) => void;
    removeSettingsChangeListener?: (cb: (settings: { muteAudio?: boolean }) => void) => void;
  };
  ad?: {
    requestAd?: (
      type: 'midgame' | 'rewarded',
      callbacks: {
        adStarted?: () => void;
        adFinished?: () => void;
        adError?: (error: unknown) => void;
      }
    ) => void;
  };
}

declare global {
  interface Window {
    CrazyGames?: {
      SDK?: CrazyGamesSdkApi;
    };
  }
}

export interface CrazyGamesDetectionInput {
  vitePlatform?: string;
  mode?: string;
  search?: string;
  hostname?: string;
}

export function detectCrazyGamesMode(input: CrazyGamesDetectionInput = {}): boolean {
  if (input.vitePlatform === 'crazygames' || input.mode === 'crazygames') {
    return true;
  }

  if (input.search) {
    try {
      const params = new URLSearchParams(input.search);
      if (params.get('crazygames') === '1' || params.get('platform') === 'crazygames') {
        return true;
      }
    } catch {
      // ignore invalid query string
    }
  }

  if (input.hostname) {
    const host = input.hostname.toLowerCase();
    if (
      host === 'crazygames.com' ||
      host.endsWith('.crazygames.com') ||
      host.endsWith('.crazygames.io') ||
      host === 'game-files.crazygames.com'
    ) {
      return true;
    }
  }

  return false;
}

export function isCrazyGamesMode(): boolean {
  const vitePlatform =
    typeof import.meta !== 'undefined' && import.meta.env
      ? (import.meta.env.VITE_PLATFORM as string | undefined)
      : undefined;
  const mode =
    typeof import.meta !== 'undefined' && import.meta.env
      ? (import.meta.env.MODE as string | undefined)
      : undefined;

  if (typeof window === 'undefined') {
    return detectCrazyGamesMode({ vitePlatform, mode });
  }

  return detectCrazyGamesMode({
    vitePlatform,
    mode,
    search: window.location.search,
    hostname: window.location.hostname,
  });
}

export function resolveDefaultLanguageForPlatform(crazyGamesActive: boolean): Language {
  return crazyGamesActive ? 'en' : 'bn';
}

export interface CrazyGamesLifecycleController {
  markLoadingStarted: () => void;
  markLoadingStopped: () => void;
  setGameplayActive: (active: boolean) => void;
  triggerHappytime: () => void;
  requestMidgameAd: (opts?: {
    onMuteChange?: (muted: boolean) => void;
    onDone?: () => void;
  }) => void;
  isGameplayActive: () => boolean;
}

export function createCrazyGamesLifecycleController(
  getSdk: () => CrazyGamesSdkApi | undefined
): CrazyGamesLifecycleController {
  let loadingStarted = false;
  let loadingStopped = false;
  let gameplayActive = false;

  const markLoadingStarted = () => {
    if (loadingStarted) return;
    loadingStarted = true;
    try {
      getSdk()?.game?.loadingStart?.();
    } catch {
      // ignore SDK failures outside CrazyGames host
    }
  };

  const markLoadingStopped = () => {
    if (loadingStopped) return;
    loadingStopped = true;
    try {
      getSdk()?.game?.loadingStop?.();
    } catch {
      // ignore SDK failures
    }
  };

  const setGameplayActive = (active: boolean) => {
    if (active === gameplayActive) return;
    gameplayActive = active;
    try {
      if (active) {
        getSdk()?.game?.gameplayStart?.();
      } else {
        getSdk()?.game?.gameplayStop?.();
      }
    } catch {
      // ignore SDK failures
    }
  };

  const triggerHappytime = () => {
    try {
      getSdk()?.game?.happytime?.();
    } catch {
      // ignore SDK failures
    }
  };

  const requestMidgameAd = (opts?: {
    onMuteChange?: (muted: boolean) => void;
    onDone?: () => void;
  }) => {
    const sdk = getSdk();
    if (!sdk?.ad?.requestAd) {
      opts?.onDone?.();
      return;
    }

    const wasPlaying = gameplayActive;
    try {
      sdk.ad.requestAd('midgame', {
        adStarted: () => {
          setGameplayActive(false);
          opts?.onMuteChange?.(true);
        },
        adFinished: () => {
          opts?.onMuteChange?.(false);
          if (wasPlaying) setGameplayActive(true);
          opts?.onDone?.();
        },
        adError: () => {
          opts?.onMuteChange?.(false);
          if (wasPlaying) setGameplayActive(true);
          opts?.onDone?.();
        },
      });
    } catch {
      opts?.onMuteChange?.(false);
      if (wasPlaying) setGameplayActive(true);
      opts?.onDone?.();
    }
  };

  return {
    markLoadingStarted,
    markLoadingStopped,
    setGameplayActive,
    triggerHappytime,
    requestMidgameAd,
    isGameplayActive: () => gameplayActive,
  };
}

export const crazyGamesLifecycle = createCrazyGamesLifecycleController(() =>
  typeof window !== 'undefined' && isCrazyGamesMode() ? window.CrazyGames?.SDK : undefined
);
