import React, { useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import {
  BarChart3,
  BookOpen,
  Crown,
  Gamepad2,
  Home,
  Info,
  Languages,
  Loader2,
  LogOut,
  Menu,
  Moon,
  Puzzle,
  Settings,
  ShieldCheck,
  Sun,
  X,
} from 'lucide-react';
import { useApp } from '../../lib/i18n/useTranslation';
import { BrandMark } from '../ui/BrandMark';
import { GoogleGIcon, UserAvatar } from '../ui/GoogleBrandIcon';
import { OfflineIndicator, PWAInstallButton } from './PWAInstallButton';
import { ChessCoachChat } from '../chat/ChessCoachChat';

interface AppShellProps {
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({ children }) => {
  const {
    t,
    language,
    setLanguage,
    settings,
    updateSettings,
    user,
    signInWithGoogle,
    signOutUser,
    authBusy,
    authError,
    clearAuthError,
    immersivePlayActive,
  } = useApp();
  const location = useLocation();
  const isImmersiveGame = immersivePlayActive && location.pathname.startsWith('/play');
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  const navItems = [
    { to: '/', label: t.nav.home, icon: Home },
    { to: '/play', label: t.nav.play, icon: Gamepad2 },
    { to: '/learn', label: t.nav.learn, icon: BookOpen },
    { to: '/puzzles', label: t.nav.puzzles, icon: Puzzle },
    { to: '/progress', label: t.nav.progress, icon: BarChart3 },
    { to: '/premium', label: t.nav.premium, icon: Crown },
    { to: '/settings', label: t.nav.settings, icon: Settings },
  ];

  const getPageTitle = () => {
    const p = location.pathname;
    if (p === '/') return t.nav.home;
    if (p.startsWith('/play')) return t.play.title;
    if (p.startsWith('/learn')) return t.nav.learn;
    if (p.startsWith('/puzzles')) return t.puzzles.title;
    if (p.startsWith('/progress')) return t.nav.progress;
    if (p.startsWith('/premium')) return t.nav.premium;
    if (p.startsWith('/settings')) return t.nav.settings;
    if (p.startsWith('/about')) return t.nav.about;
    if (p.startsWith('/account')) return t.nav.account;
    if (p.startsWith('/admin')) return t.nav.admin;
    if (p.startsWith('/login')) return language === 'bn' ? 'লগইন' : 'Login';
    if (p.startsWith('/signup')) return language === 'bn' ? 'অ্যাকাউন্ট তৈরি' : 'Sign Up';
    return t.brandName;
  };

  const toggleTheme = () => {
    updateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' });
  };

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900 dark:bg-[#080E1A] dark:text-slate-100">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0B1220] z-30">
        <div className="flex items-center gap-3 px-5 py-5 border-b border-slate-200 dark:border-slate-800/80">
          <Link to="/" className="flex items-center gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded-lg">
            <BrandMark size={38} />
            <div>
              <div className="text-base font-extrabold tracking-tight text-slate-900 dark:text-white leading-tight">
                {t.brandName}
              </div>
              <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
                {t.brandShort} Academy
              </div>
            </div>
          </Link>
        </div>

        <nav aria-label="Main navigation" className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                    isActive
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white'
                  }`
                }
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}

          <div className="pt-3 mt-3 border-t border-slate-200 dark:border-slate-800/80 space-y-1">
            <NavLink
              to="/about"
              className={({ isActive }) =>
                `flex items-center gap-3 px-3.5 py-2 rounded-xl text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                }`
              }
            >
              <Info className="w-4 h-4 shrink-0" />
              <span>{t.nav.about}</span>
            </NavLink>
            {user.role === 'admin' && (
              <NavLink
                to="/admin"
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3.5 py-2 rounded-xl text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-amber-500/15 text-amber-500'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                  }`
                }
              >
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>{t.nav.admin}</span>
              </NavLink>
            )}
          </div>
        </nav>

        {/* Sidebar Account & Controls */}
        <div className="p-4 border-t border-slate-200 dark:border-slate-800/80 space-y-2.5">
          <div className="flex items-center gap-2 p-2.5 rounded-xl bg-slate-100 dark:bg-[#10192B] border border-slate-200 dark:border-slate-800">
            <Link
              to={user.isGuest ? '/login' : '/account'}
              className="flex items-center gap-3 min-w-0 flex-1 hover:opacity-90 transition-opacity"
            >
              <UserAvatar
                photoURL={user.photoURL}
                displayName={user.displayName}
                isGuest={user.isGuest}
                sizeClass="w-9 h-9"
                roundedClass="rounded-lg"
              />
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold truncate text-slate-900 dark:text-slate-100">
                  {user.isGuest ? t.guestPlayer : user.displayName}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {user.isGuest
                    ? language === 'bn'
                      ? 'লগইন / অ্যাকাউন্ট'
                      : 'Sign in / Account'
                    : user.email || `@${user.username}`}
                </div>
              </div>
            </Link>
            {!user.isGuest && (
              <button
                type="button"
                onClick={() => void signOutUser()}
                disabled={authBusy}
                data-testid="sidebar-signout-btn"
                title={language === 'bn' ? 'সাইন আউট' : 'Sign Out'}
                aria-label={language === 'bn' ? 'সাইন আউট' : 'Sign Out'}
                className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors shrink-0"
              >
                <LogOut className="w-4 h-4" />
              </button>
            )}
          </div>

          {user.isGuest && (
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              disabled={authBusy}
              data-testid="sidebar-google-signin-btn"
              className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-xl bg-white dark:bg-[#10192B] border border-slate-300 dark:border-slate-700 hover:border-emerald-500/60 text-xs font-bold text-slate-800 dark:text-slate-100 shadow-sm transition-colors disabled:opacity-60"
            >
              {authBusy ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-500" />
              ) : (
                <GoogleGIcon className="w-4 h-4 shrink-0" />
              )}
              <span className="truncate">
                {language === 'bn' ? 'Google দিয়ে সাইন ইন' : 'Sign in with Google'}
              </span>
            </button>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setLanguage(language === 'bn' ? 'en' : 'bn')}
              aria-label="Switch language"
              className="flex-1 flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <Languages className="w-3.5 h-3.5" />
              <span>{language === 'bn' ? 'English' : 'বাংলা'}</span>
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {settings.theme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-slate-700" />
              )}
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col lg:pl-64 min-w-0">
        {/* Top Header */}
        <header className="sticky top-0 z-20 h-16 px-4 sm:px-6 flex items-center justify-between gap-2 sm:gap-4 border-b border-slate-200 dark:border-slate-800/80 bg-white/95 dark:bg-[#080E1A]/95 backdrop-blur-sm">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <Link to="/" className="lg:hidden flex items-center gap-2 shrink-0">
              <BrandMark size={30} />
            </Link>
            <h1 className="text-base sm:text-lg font-bold tracking-tight truncate">
              {getPageTitle()}
            </h1>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <PWAInstallButton />
            <button
              type="button"
              onClick={() => setLanguage(language === 'bn' ? 'en' : 'bn')}
              data-testid="header-lang-toggle"
              aria-label={language === 'bn' ? 'Switch to English' : 'বাংলায় দেখুন'}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-[#10192B] text-xs font-semibold hover:border-emerald-500/50 transition-colors whitespace-nowrap"
            >
              <Languages className="w-3.5 h-3.5 text-emerald-500" />
              <span>{language === 'bn' ? 'EN' : 'বাংলা'}</span>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle dark or light theme"
              className="lg:hidden p-2 rounded-lg border border-slate-200 dark:border-slate-700"
            >
              {settings.theme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-slate-700" />
              )}
            </button>

            {user.isGuest ? (
              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                disabled={authBusy}
                data-testid="header-google-signin-btn"
                aria-label={language === 'bn' ? 'Google দিয়ে সাইন ইন করুন' : 'Sign in with Google'}
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 rounded-xl bg-white dark:bg-[#10192B] border border-slate-300 dark:border-slate-700 hover:border-emerald-500/60 text-xs font-bold text-slate-800 dark:text-slate-100 shadow-sm transition-colors whitespace-nowrap disabled:opacity-60"
              >
                {authBusy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-500 shrink-0" />
                ) : (
                  <GoogleGIcon className="w-3.5 h-3.5 shrink-0" />
                )}
                <span className="hidden sm:inline">
                  {language === 'bn' ? 'Google সাইন ইন' : 'Sign in with Google'}
                </span>
                <span className="sm:hidden">{language === 'bn' ? 'সাইন ইন' : 'Sign in'}</span>
              </button>
            ) : (
              <div className="flex items-center gap-1.5">
                <Link
                  to="/account"
                  data-testid="header-profile-link"
                  aria-label={user.displayName}
                  className="inline-flex items-center gap-2 pl-1 pr-2.5 py-1 rounded-full bg-slate-100 dark:bg-[#10192B] border border-emerald-500/35 hover:border-emerald-400 transition-colors max-w-[140px] sm:max-w-[200px]"
                >
                  <UserAvatar
                    photoURL={user.photoURL}
                    displayName={user.displayName}
                    isGuest={false}
                    sizeClass="w-7 h-7"
                    roundedClass="rounded-full"
                  />
                  <span className="text-xs font-bold truncate text-slate-800 dark:text-slate-100">
                    {user.displayName}
                  </span>
                </Link>
                <button
                  type="button"
                  onClick={() => void signOutUser()}
                  disabled={authBusy}
                  data-testid="header-signout-btn"
                  title={language === 'bn' ? 'সাইন আউট' : 'Sign Out'}
                  aria-label={language === 'bn' ? 'সাইন আউট' : 'Sign Out'}
                  className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-rose-400 hover:border-rose-500/40 transition-colors"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </header>

        <main
          className={
            isImmersiveGame
              ? 'flex-1 w-full max-w-[1280px] mx-auto px-2.5 sm:px-6 py-2 h-[calc(100dvh-4rem)] overflow-hidden flex flex-col'
              : 'flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-6 py-6 pb-10 lg:pb-8'
          }
        >
          {authError && (
            <div
              role="alert"
              className="mb-4 px-4 py-3 rounded-xl border border-rose-500/40 bg-rose-500/10 text-xs text-rose-400 flex items-center justify-between gap-3"
            >
              <span>{authError}</span>
              <button
                type="button"
                onClick={clearAuthError}
                aria-label="Dismiss auth error"
                className="p-1 rounded hover:bg-rose-500/20"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
          {children}
        </main>

        {/* Footer (hidden during locked active gameplay) */}
        {!isImmersiveGame && (
          <footer className="border-t border-slate-200 dark:border-slate-800/80 px-6 py-5 pb-56 lg:pb-5 text-xs text-slate-500 dark:text-slate-400">
          <div className="max-w-[1280px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="font-medium">{t.footerCredit}</div>
            <div className="flex flex-wrap items-center gap-4">
              <Link to="/about" className="hover:text-emerald-500 transition-colors">
                {t.nav.about}
              </Link>
              <Link to="/privacy" className="hover:text-emerald-500 transition-colors">
                Privacy
              </Link>
              <Link to="/terms" className="hover:text-emerald-500 transition-colors">
                Terms
              </Link>
              <Link to="/refund-policy" className="hover:text-emerald-500 transition-colors">
                Refunds
              </Link>
              <Link to="/community-guidelines" className="hover:text-emerald-500 transition-colors">
                Guidelines
              </Link>
            </div>
            </div>
          </footer>
        )}
      </div>

      {/* Mobile Prominent 3D Tactile Green Play Button above Bottom Nav */}
      {!location.pathname.startsWith('/play') && !location.pathname.startsWith('/learn') && (
        <Link
          to="/play"
          data-testid="mobile-floating-play-btn"
          className="lg:hidden fixed bottom-[7.25rem] inset-x-0 mx-3 z-30 h-[52px] rounded-xl bg-[#81B64C] hover:bg-[#8EC457] active:translate-y-[2px] border-b-[4px] border-[#4E7827] active:border-b-[2px] shadow-[0_8px_22px_rgba(0,0,0,0.48)] flex items-center justify-center text-white font-extrabold text-lg tracking-wide transition-all"
        >
          {language === 'bn' ? 'খেলুন' : 'Play'}
        </Link>
      )}

      {/* Mobile Bottom Navigation (hidden during active game so bottom action bar stays unobstructed) */}
      {!isImmersiveGame && (
        <nav
          aria-label="Mobile quick navigation"
          data-testid="mobile-bottom-nav"
          className="lg:hidden fixed bottom-10 inset-x-0 mx-3 z-30 h-16 rounded-2xl border border-slate-200/90 dark:border-slate-700/80 bg-white/90 dark:bg-[#0B1220]/90 backdrop-blur-xl shadow-[0_14px_34px_rgba(0,0,0,0.45)] grid grid-cols-4 px-1"
        >
        {navItems
          .filter((item) => item.to !== '/play')
          .slice(0, 4)
          .map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `flex flex-col items-center justify-center gap-1 rounded-xl my-1 min-h-[44px] text-[11px] font-semibold transition-colors ${
                    isActive
                      ? 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`
                }
              >
                <Icon className="w-4 h-4" />
                <span className="truncate max-w-[74px]">{item.label}</span>
              </NavLink>
            );
          })}
        </nav>
      )}

      {/* Mobile Slide-out Drawer */}
      {mobileDrawerOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden bg-slate-950/70 flex"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileDrawerOpen(false);
          }}
        >
          <div className="w-72 bg-white dark:bg-[#0B1220] h-full p-5 flex flex-col border-r border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <BrandMark size={32} />
                <span className="font-extrabold text-base">{t.brandName}</span>
              </div>
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setMobileDrawerOpen(false)}
                className="p-2 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 py-4 space-y-1 overflow-y-auto">
              {[...navItems, { to: '/about', label: t.nav.about, icon: Info }].map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === '/'}
                    onClick={() => setMobileDrawerOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold ${
                        isActive
                          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                          : 'text-slate-700 dark:text-slate-300'
                      }`
                    }
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </div>
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
              {user.isGuest ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileDrawerOpen(false);
                      void signInWithGoogle();
                    }}
                    disabled={authBusy}
                    className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-white dark:bg-[#10192B] border border-slate-300 dark:border-slate-700 font-bold text-sm text-slate-800 dark:text-slate-100"
                  >
                    <GoogleGIcon className="w-4 h-4 shrink-0" />
                    <span>{language === 'bn' ? 'Google দিয়ে সাইন ইন' : 'Sign in with Google'}</span>
                  </button>
                  <Link
                    to="/login"
                    onClick={() => setMobileDrawerOpen(false)}
                    className="block py-2.5 px-4 rounded-xl bg-emerald-500 text-slate-950 font-bold text-sm text-center"
                  >
                    {language === 'bn' ? 'লগইন / সাইনআপ' : 'Login / Sign Up'}
                  </Link>
                </>
              ) : (
                <>
                  <Link
                    to="/account"
                    onClick={() => setMobileDrawerOpen(false)}
                    className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-100 dark:bg-[#10192B] border border-slate-200 dark:border-slate-800"
                  >
                    <UserAvatar
                      photoURL={user.photoURL}
                      displayName={user.displayName}
                      isGuest={false}
                      sizeClass="w-9 h-9"
                      roundedClass="rounded-full"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold truncate">{user.displayName}</div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {user.email || `@${user.username}`}
                      </div>
                    </div>
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileDrawerOpen(false);
                      void signOutUser();
                    }}
                    className="w-full flex items-center justify-center gap-2 py-2 px-4 rounded-xl border border-rose-500/40 text-rose-500 font-bold text-xs"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>{language === 'bn' ? 'সাইন আউট' : 'Sign Out'}</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      <OfflineIndicator />
      <ChessCoachChat />
    </div>
  );
};
