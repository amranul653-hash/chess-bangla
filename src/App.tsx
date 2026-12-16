import React, { Component, useState } from 'react';
import { BrowserRouter, HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppProvider } from './lib/i18n/useTranslation';
import { isCrazyGamesMode } from './lib/platform/crazygames';
import { SplashScreen } from './components/layout/SplashScreen';
import { AppShell } from './components/layout/AppShell';
import { DashboardPage } from './pages/DashboardPage';
import { PlayPage } from './pages/PlayPage';
import { LearnPage } from './pages/LearnPage';
import { PuzzlesPage } from './pages/PuzzlesPage';
import { WatchPage } from './pages/WatchPage';
import { ProgressPage } from './pages/ProgressPage';
import { PremiumPage } from './pages/PremiumPage';
import { SettingsPage } from './pages/SettingsPage';
import { AboutPage } from './pages/AboutPage';
import { DownloadApkPage } from './pages/DownloadApkPage';
import {
  AccountPage,
  ForgotPasswordPage,
  LoginPage,
  ResetPasswordPage,
  SignupPage,
} from './pages/AuthPages';
import { AdminPage } from './pages/AdminPage';
import { PublicProfilePage } from './pages/PublicProfilePage';
import { LegalPage, NotFoundPage } from './pages/LegalPages';

interface ErrorBoundaryState {
  hasError: boolean;
}

class AppErrorBoundary extends Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex flex-col items-center justify-center bg-[#262522] text-[#F1EFEA] px-6 text-center space-y-4">
          <h1 className="text-xl font-extrabold">Chess বাংলা — সাময়িক ত্রুটি</h1>
          <p className="text-sm text-[#9E9B95] max-w-md">
            অনুগ্রহ করে পৃষ্ঠাটি পুনরায় লোড করুন। আপনার সংরক্ষিত লোকাল ডেটা নিরাপদ রয়েছে।
          </p>
          <button
            type="button"
            onClick={() => window.location.assign('/')}
            className="cb-btn-green px-5 py-2.5 rounded-xl font-bold text-sm"
          >
            হোমে ফিরুন / Reload
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

function AppContent() {
  const [showSplash, setShowSplash] = useState(() => {
    if (typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') return false;
    if (window.sessionStorage.getItem('cb_splash_seen') === '1') return false;
    return true;
  });

  const dismissSplash = () => {
    try {
      window.sessionStorage.setItem('cb_splash_seen', '1');
    } catch {
      // ignore sessionStorage failure
    }
    setShowSplash(false);
  };

  return (
    <>
      {showSplash && <SplashScreen onComplete={dismissSplash} />}
      <AppShell>
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/play" element={<PlayPage />} />
          <Route path="/learn" element={<LearnPage />} />
          <Route path="/puzzles" element={<PuzzlesPage />} />
          <Route path="/watch" element={<WatchPage />} />
          <Route path="/progress" element={<ProgressPage />} />
          <Route
            path="/premium"
            element={isCrazyGamesMode() ? <Navigate to="/" replace /> : <PremiumPage />}
          />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route
            path="/download"
            element={isCrazyGamesMode() ? <Navigate to="/" replace /> : <DownloadApkPage />}
          />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<SignupPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/account" element={<AccountPage />} />
          <Route path="/admin/*" element={<AdminPage />} />
          <Route path="/u/:username" element={<PublicProfilePage />} />
          <Route path="/privacy" element={<LegalPage type="privacy" />} />
          <Route path="/terms" element={<LegalPage type="terms" />} />
          <Route path="/refund-policy" element={<LegalPage type="refund" />} />
          <Route path="/community-guidelines" element={<LegalPage type="guidelines" />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </AppShell>
    </>
  );
}

export default function App() {
  const Router = isCrazyGamesMode() ? HashRouter : BrowserRouter;
  return (
    <AppErrorBoundary>
      <Router>
        <AppProvider>
          <AppContent />
        </AppProvider>
      </Router>
    </AppErrorBoundary>
  );
}
