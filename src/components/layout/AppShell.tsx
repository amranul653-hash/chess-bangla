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
  Menu,
  Moon,
  Puzzle,
  Settings,
  ShieldCheck,
  Sun,
  User,
  X,
} from 'lucide-react';
import { useApp } from '../../lib/i18n/useTranslation';
import { BrandMark } from '../ui/BrandMark';
import { OfflineIndicator, PWAInstallButton } from './PWAInstallButton';
import { ChessCoachChat } from '../chat/ChessCoachChat';

interface AppShellProps {
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({ children }) => {
  const { t, language, setLanguage, settings, updateSettings, user } = useApp();
  const location = useLocation();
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
        <div className="p-4 border-t border-slate-200 dark:border-slate-800/80 space-y-3">
          <Link
            to={user.isGuest ? '/login' : '/account'}
            className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-100 dark:bg-[#10192B] border border-slate-200 dark:border-slate-800 hover:border-emerald-500/40 transition-colors"
          >
            <div className="w-9 h-9 rounded-lg bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <User className="w-4 h-4" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold truncate text-slate-900 dark:text-slate-100">
                {user.isGuest ? t.guestPlayer : user.displayName}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {user.isGuest
                  ? language === 'bn'
                    ? 'লগইন / অ্যাকাউন্ট'
                    : 'Sign in / Account'
                  : `@${user.username}`}
              </div>
            </div>
          </Link>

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
        <header className="sticky top-0 z-20 h-16 px-4 sm:px-6 flex items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800/80 bg-white/95 dark:bg-[#080E1A]/95 backdrop-blur-sm">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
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

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <PWAInstallButton />
            <button
              type="button"
              onClick={() => setLanguage(language === 'bn' ? 'en' : 'bn')}
              data-testid="header-lang-toggle"
              aria-label={language === 'bn' ? 'Switch to English' : 'বাংলায় দেখুন'}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-[#10192B] text-xs font-semibold hover:border-emerald-500/50 transition-colors whitespace-nowrap"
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

            <Link
              to={user.isGuest ? '/login' : '/account'}
              aria-label={user.isGuest ? t.guestPlayer : user.displayName}
              className="w-9 h-9 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 flex items-center justify-center hover:bg-emerald-500/25 transition-colors"
            >
              <User className="w-4 h-4" />
            </Link>
          </div>
        </header>

        <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-6 py-6 pb-24 lg:pb-8">
          {children}
        </main>

        {/* Footer */}
        <footer className="border-t border-slate-200 dark:border-slate-800/80 px-6 py-5 pb-24 lg:pb-5 text-xs text-slate-500 dark:text-slate-400">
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
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile quick navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-16 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#0B1220]/95 backdrop-blur-md grid grid-cols-5"
      >
        {navItems.slice(0, 5).map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-1 text-[11px] font-semibold ${
                  isActive
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`
              }
            >
              <Icon className="w-4 h-4" />
              <span className="truncate max-w-[68px]">{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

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
            <Link
              to={user.isGuest ? '/login' : '/account'}
              onClick={() => setMobileDrawerOpen(false)}
              className="mt-2 py-2.5 px-4 rounded-xl bg-emerald-500 text-slate-950 font-bold text-sm text-center"
            >
              {user.isGuest ? (language === 'bn' ? 'লগইন / সাইনআপ' : 'Login / Sign Up') : user.displayName}
            </Link>
          </div>
        </div>
      )}

      <OfflineIndicator />
      <ChessCoachChat />
    </div>
  );
};
