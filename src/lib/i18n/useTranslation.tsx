import React, { createContext, useContext, useEffect, useState } from 'react';
import type { AppSettings, Language, PlanTier, PlayerProgressState } from '../../types/chess';
import {
  DEFAULT_SETTINGS,
  localProgressRepository,
  localUserRepository,
} from '../repositories/localRepositories';
import { DICTIONARIES, type TranslationDictionary } from './dictionaries';
import type { CurrentUser } from '../repositories/interfaces';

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
  effectivePlan: PlanTier;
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

  const refreshSessionUser = async () => {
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
  };

  useEffect(() => {
    void refreshSessionUser();
  }, []);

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
  }, [settings]);

  useEffect(() => {
    localProgressRepository.saveProgress(progress);
  }, [progress]);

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

  const effectivePlan: PlanTier =
    user.isGuest && settings.devPreviewPlan
      ? settings.devPreviewPlan
      : user.plan;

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
        user,
        refreshSessionUser,
        effectivePlan,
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
