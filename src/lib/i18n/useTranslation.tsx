import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core';
import type { AppSettings, Language, PlanTier, PlayerColor, PlayerProgressState } from '../../types/chess';
import {
  DEFAULT_SETTINGS,
  localProgressRepository,
  localUserRepository,
} from '../repositories/localRepositories';
import { DICTIONARIES, type TranslationDictionary } from './dictionaries';
import type { CurrentUser } from '../repositories/interfaces';
import {
  auth,
  onAuthStateChanged,
  signInWithGooglePopup,
  signOutFromFirebase,
  syncGoogleProfileToFirestore,
  type FirebaseUser,
} from '../firebase/client';
import {
  buildOptimisticGoogleUser,
  classifyGoogleSignInError,
} from '../auth/userProfileHelpers';
import { isSubscriptionCurrentlyActive, type UserSubscriptionDoc } from '../billing/bdPaymentHelpers';
import { subscribeUserSubscription } from '../billing/bdPaymentFirestore';
import { crazyGamesLifecycle, isCrazyGamesMode } from '../platform/crazygames';
import { setChessSoundExternalMute } from '../audio/chessSounds';

export interface LiveBoardCoachContext {
  fen: string;
  movesCount: number;
  playerColor?: PlayerColor;
  modeLabelBn?: string;
  modeLabelEn?: string;
  isLiveBoard: boolean;
}

interface AppContextValue {
  settings: AppSettings;
  updateSettings: (patch: Partial<AppSettings>) => void;
  language: Language;
  setLanguage: (lang: Language) => void;
  t: TranslationDictionary;
  progress: PlayerProgressState;
  setProgress: React.Dispatch<React.SetStateAction<PlayerProgressState>>;
  resetLocalData: () => void;
  user: CurrentUser;
  refreshSessionUser: () => Promise<void>;
  signInWithGoogle: () => Promise<boolean>;
  signOutUser: () => Promise<void>;
  authBusy: boolean;
  authError: string | null;
  clearAuthError: () => void;
  effectivePlan: PlanTier;
  subscription: UserSubscriptionDoc | null;
  immersivePlayActive: boolean;
  setImmersivePlayActive: (active: boolean) => void;
  liveBoardContext: LiveBoardCoachContext | null;
  setLiveBoardContext: (ctx: LiveBoardCoachContext | null) => void;
  coachOpen: boolean;
  setCoachOpen: React.Dispatch<React.SetStateAction<boolean>>;
}

const GUEST_USER: CurrentUser = {
  id: 'guest',
  isGuest: true,
  displayName: 'Guest Player',
  username: 'guest',
  role: 'user',
  plan: 'free',
  subscriptionStatus: 'free',
};

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [settings, setSettings] = useState<AppSettings>(() => localUserRepository.getSettings());
  const [progress, setProgress] = useState<PlayerProgressState>(() =>
    localProgressRepository.getProgress()
  );
  const [user, setUser] = useState<CurrentUser>(GUEST_USER);
  const [verifiedFirebaseUid, setVerifiedFirebaseUid] = useState<string | null>(null);
  const [cloudSubscription, setCloudSubscription] = useState<UserSubscriptionDoc | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [immersivePlayActive, setImmersivePlayActive] = useState(false);
  const [liveBoardContext, setLiveBoardContext] = useState<LiveBoardCoachContext | null>(null);
  const [coachOpen, setCoachOpen] = useState(false);

  const exchangeFirebaseTokenWithServer = useCallback(async (fbUser: FirebaseUser) => {
    const optimistic = buildOptimisticGoogleUser(fbUser);
    setUser((prev) =>
      !prev.isGuest && prev.id === fbUser.uid
        ? {
            ...prev,
            displayName: optimistic.displayName,
            photoURL: optimistic.photoURL ?? prev.photoURL,
            email: optimistic.email ?? prev.email,
            authProvider: 'google',
          }
        : optimistic
    );

    if (isCrazyGamesMode()) {
      return;
    }

    try {
      const idToken = await fbUser.getIdToken();
      const res = await fetch('/api/auth/firebase', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      });
      if (res.ok) {
        const data = (await res.json()) as { user?: CurrentUser };
        if (data.user) {
          setUser(data.user);
        }
      }
    } catch {
      // Keep optimistic Firebase profile if backend sync temporarily fails
    }

    // Sync non-PII public profile and owner-isolated PII to Firestore
    syncGoogleProfileToFirestore(fbUser).catch(() => {
      // Structured FirestoreErrorInfo is logged inside handleFirestoreError
    });
  }, []);

  const refreshSessionUser = useCallback(async () => {
    const fbUser = auth.currentUser;
    if (fbUser) {
      await exchangeFirebaseTokenWithServer(fbUser);
      return;
    }

    if (isCrazyGamesMode()) {
      setUser(GUEST_USER);
      return;
    }

    try {
      const res = await fetch('/api/auth/me');
      if (res.ok) {
        const data = await res.json();
        if (data.user) {
          setUser(data.user);
          return;
        }
      }
    } catch {
      // Offline or unconfigured: continue smoothly as Guest Player
    }
    setUser(GUEST_USER);
  }, [exchangeFirebaseTokenWithServer]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (fbUser) => {
      if (fbUser) {
        setVerifiedFirebaseUid(fbUser.emailVerified ? fbUser.uid : null);
        void exchangeFirebaseTokenWithServer(fbUser);
      } else {
        setVerifiedFirebaseUid(null);
        setCloudSubscription(null);
        void refreshSessionUser();
      }
    });
    return () => unsubscribe();
  }, [exchangeFirebaseTokenWithServer, refreshSessionUser]);

  useEffect(() => {
    if (!verifiedFirebaseUid) {
      setCloudSubscription(null);
      return;
    }
    const unsub = subscribeUserSubscription(verifiedFirebaseUid, (sub) => {
      setCloudSubscription(sub);
    });
    return () => unsub();
  }, [verifiedFirebaseUid]);

  const signInWithGoogle = async (): Promise<boolean> => {
    setAuthError(null);
    setAuthBusy(true);
    try {
      const fbUser = await signInWithGooglePopup();
      await exchangeFirebaseTokenWithServer(fbUser);
      return true;
    } catch (err: unknown) {
      const classified = classifyGoogleSignInError(err, settings.language);
      if (!classified.cancelled && classified.message) {
        setAuthError(classified.message);
      }
      return false;
    } finally {
      setAuthBusy(false);
    }
  };

  const signOutUser = async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signOutFromFirebase().catch(() => {});
      if (!isCrazyGamesMode()) {
        await fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
      }
      setUser(GUEST_USER);
    } finally {
      setAuthBusy(false);
    }
  };

  useEffect(() => {
    localUserRepository.saveSettings(settings);
    const root = document.documentElement;
    const prefersDark =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-color-scheme: dark)').matches;
    const isDark =
      settings.theme === 'dark' || (settings.theme === 'system' && prefersDark);
    root.classList.toggle('dark', isDark);
    root.lang = settings.language;

    if (Capacitor.isNativePlatform()) {
      void SystemBars.setStyle({
        style: isDark ? SystemBarsStyle.Dark : SystemBarsStyle.Light,
      }).catch(() => {});
    }
  }, [settings]);

  useEffect(() => {
    localProgressRepository.saveProgress(progress);
  }, [progress]);

  useEffect(() => {
    if (!isCrazyGamesMode()) return;
    crazyGamesLifecycle.markLoadingStopped();
    const sdkGame = window.CrazyGames?.SDK?.game;
    if (sdkGame?.settings?.muteAudio !== undefined) {
      setChessSoundExternalMute(Boolean(sdkGame.settings.muteAudio));
    }
    const listener = (nextSettings: { muteAudio?: boolean }) => {
      if (typeof nextSettings?.muteAudio === 'boolean') {
        setChessSoundExternalMute(nextSettings.muteAudio);
      }
    };
    try {
      sdkGame?.addSettingsChangeListener?.(listener);
    } catch {
      // ignore outside CrazyGames iframe
    }
    return () => {
      try {
        sdkGame?.removeSettingsChangeListener?.(listener);
      } catch {
        // ignore
      }
    };
  }, []);

  useEffect(() => {
    if (!isCrazyGamesMode()) return;
    crazyGamesLifecycle.setGameplayActive(immersivePlayActive);
  }, [immersivePlayActive]);

  const updateSettings = (patch: Partial<AppSettings>) => {
    setSettings((prev) => ({
      ...DEFAULT_SETTINGS,
      ...prev,
      ...patch,
    }));
  };

  const setLanguage = (language: Language) => updateSettings({ language });

  const resetLocalData = () => {
    const fresh = localProgressRepository.resetProgress();
    setProgress(fresh);
  };

  const cloudActive = isSubscriptionCurrentlyActive(cloudSubscription);
  const cloudPlan = cloudSubscription ? (cloudSubscription.plan ?? cloudSubscription.planType) : undefined;
  const effectiveUserPlan: PlanTier =
    cloudActive && (cloudPlan === 'pro' || cloudPlan === 'master')
      ? cloudPlan
      : cloudSubscription
      ? 'free'
      : user.plan;
  const isGuestPreviewActive =
    user.isGuest && Boolean(settings.devPreviewPlan) && settings.devPreviewPlan !== 'free';

  const resolvedUser: CurrentUser =
    !user.isGuest && (effectiveUserPlan !== user.plan || (cloudActive && user.subscriptionStatus !== 'active'))
      ? {
          ...user,
          plan: effectiveUserPlan,
          subscriptionStatus: cloudActive ? 'active' : 'free',
        }
      : isGuestPreviewActive
      ? {
          ...user,
          plan: settings.devPreviewPlan!,
          subscriptionStatus: 'active',
        }
      : user;

  const effectivePlan: PlanTier = isCrazyGamesMode()
    ? 'master'
    : resolvedUser.isGuest && settings.devPreviewPlan
    ? settings.devPreviewPlan
    : resolvedUser.plan;

  return (
    <AppContext.Provider
      value={{
        settings,
        updateSettings,
        language: settings.language,
        setLanguage,
        t: DICTIONARIES[settings.language],
        progress,
        setProgress,
        resetLocalData,
        user: resolvedUser,
        refreshSessionUser,
        signInWithGoogle,
        signOutUser,
        authBusy,
        authError,
        clearAuthError: () => setAuthError(null),
        effectivePlan,
        subscription: cloudSubscription,
        immersivePlayActive,
        setImmersivePlayActive,
        liveBoardContext,
        setLiveBoardContext,
        coachOpen,
        setCoachOpen,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
