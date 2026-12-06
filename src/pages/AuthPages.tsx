import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  CreditCard,
  ExternalLink,
  LogOut,
  Shield,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { useApp } from '../lib/i18n/useTranslation';
import { exportGuestDataForMigration } from '../lib/repositories/localRepositories';
import { BrandMark } from '../components/ui/BrandMark';
import { GoogleGIcon, UserAvatar } from '../components/ui/GoogleBrandIcon';

export const LoginPage: React.FC = () => {
  const { language, refreshSessionUser, signInWithGoogle, authBusy, authError, clearAuthError } =
    useApp();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const nextUrl = searchParams.get('next') || '/account';

  const handleGoogleSignIn = async () => {
    const ok = await signInWithGoogle();
    if (ok) {
      navigate(nextUrl.startsWith('/') ? nextUrl : '/account');
    }
  };

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Login failed');
        return;
      }
      await refreshSessionUser();
      navigate(nextUrl.startsWith('/') ? nextUrl : '/account');
    } catch {
      setError(language === 'bn' ? 'সার্ভারের সাথে সংযোগ ব্যর্থ হয়েছে।' : 'Unable to reach server.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto py-4">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1729] p-6 sm:p-7 space-y-5">
        <div className="flex items-center gap-3">
          <BrandMark size={38} />
          <div>
            <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">
              {language === 'bn' ? 'অ্যাকাউন্টে প্রবেশ করুন' : 'Sign in to Chess বাংলা'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {language === 'bn'
                ? 'অনলাইন রেটেড খেলা ও ক্লাউড প্রগতির জন্য সাইন ইন করুন'
                : 'Sign in for rated matches and account management'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void handleGoogleSignIn()}
          disabled={authBusy}
          data-testid="login-google-btn"
          className="w-full flex items-center justify-center gap-2.5 py-2.5 px-4 rounded-xl bg-white dark:bg-[#10192B] border border-slate-300 dark:border-slate-700 hover:border-emerald-500/60 text-sm font-bold text-slate-800 dark:text-slate-100 shadow-sm transition-colors disabled:opacity-60"
        >
          <GoogleGIcon className="w-4 h-4 shrink-0" />
          <span>{language === 'bn' ? 'Google দিয়ে সাইন ইন করুন' : 'Continue with Google'}</span>
        </button>

        {authError && (
          <div
            role="alert"
            className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-400 font-medium flex items-start justify-between gap-2"
          >
            <span>{authError}</span>
            <button
              type="button"
              onClick={clearAuthError}
              className="text-red-300 hover:text-white font-bold shrink-0"
              aria-label="Dismiss error"
            >
              ×
            </button>
          </div>
        )}

        <div className="relative flex items-center py-0.5">
          <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
          <span className="shrink mx-3 text-[11px] uppercase font-semibold text-slate-400">
            {language === 'bn' ? 'অথবা ইমেইল দিয়ে' : 'or with email'}
          </span>
          <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold mb-1.5 text-slate-700 dark:text-slate-300">
              {language === 'bn' ? 'ইমেইল' : 'Email'}
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="player@example.com"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                {language === 'bn' ? 'পাসওয়ার্ড' : 'Password'}
              </label>
              <Link to="/forgot-password" className="text-xs text-emerald-500 hover:underline">
                {language === 'bn' ? 'পাসওয়ার্ড ভুলে গেছেন?' : 'Forgot password?'}
              </Link>
            </div>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            />
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-400 font-medium">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm transition-colors disabled:opacity-60"
          >
            {loading
              ? language === 'bn'
                ? 'প্রবেশ করা হচ্ছে...'
                : 'Signing in...'
              : language === 'bn'
              ? 'লগইন করুন'
              : 'Sign In'}
          </button>
        </form>

        <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <span>{language === 'bn' ? 'নতুন ব্যবহারকারী?' : 'New to Chess বাংলা?'}</span>
          <Link to="/signup" className="font-bold text-emerald-500 hover:underline">
            {language === 'bn' ? 'অ্যাকাউন্ট তৈরি করুন' : 'Create Account'}
          </Link>
        </div>
      </div>
    </div>
  );
};

export const SignupPage: React.FC = () => {
  const { language, refreshSessionUser, signInWithGoogle, authBusy, authError, clearAuthError } =
    useApp();
  const navigate = useNavigate();

  const handleGoogleSignUp = async () => {
    const ok = await signInWithGoogle();
    if (ok) {
      navigate('/account');
    }
  };

  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, username, displayName, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Signup failed');
        return;
      }
      await refreshSessionUser();
      navigate('/account');
    } catch {
      setError(language === 'bn' ? 'সার্ভারের সাথে সংযোগ ব্যর্থ হয়েছে।' : 'Unable to reach server.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto py-4">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1729] p-6 sm:p-7 space-y-5">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">
            {language === 'bn' ? 'নতুন অ্যাকাউন্ট তৈরি করুন' : 'Create Your Account'}
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {language === 'bn'
              ? 'প্রথম নিবন্ধিত ব্যবহারকারী বা ADMIN_EMAILS-এ থাকা ইমেইল অ্যাডমিন সুবিধা পায়।'
              : 'Your ratings and profile remain private unless you enable Public Profile.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleGoogleSignUp()}
          disabled={authBusy}
          data-testid="signup-google-btn"
          className="w-full flex items-center justify-center gap-2.5 py-2.5 px-4 rounded-xl bg-white dark:bg-[#10192B] border border-slate-300 dark:border-slate-700 hover:border-emerald-500/60 text-sm font-bold text-slate-800 dark:text-slate-100 shadow-sm transition-colors disabled:opacity-60"
        >
          <GoogleGIcon className="w-4 h-4 shrink-0" />
          <span>{language === 'bn' ? 'Google দিয়ে সাইন আপ করুন' : 'Sign up with Google'}</span>
        </button>

        {authError && (
          <div
            role="alert"
            className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-400 font-medium flex items-start justify-between gap-2"
          >
            <span>{authError}</span>
            <button
              type="button"
              onClick={clearAuthError}
              className="text-red-300 hover:text-white font-bold shrink-0"
              aria-label="Dismiss error"
            >
              ×
            </button>
          </div>
        )}

        <div className="relative flex items-center py-0.5">
          <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
          <span className="shrink mx-3 text-[11px] uppercase font-semibold text-slate-400">
            {language === 'bn' ? 'অথবা ইমেইল দিয়ে' : 'or with email'}
          </span>
          <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="block text-xs font-bold mb-1">
              {language === 'bn' ? 'প্রদর্শিত নাম (Display Name)' : 'Display Name'}
            </label>
            <input
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Tanvir Hasan"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-bold mb-1">
              {language === 'bn' ? 'ইউজারনেম (৩-২০ অক্ষর)' : 'Username (3-20 chars)'}
            </label>
            <input
              type="text"
              required
              pattern="[a-zA-Z0-9_]{3,20}"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="tanvir_bd"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-bold mb-1">
              {language === 'bn' ? 'ইমেইল' : 'Email'}
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="tanvir@example.com"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-bold mb-1">
              {language === 'bn' ? 'পাসওয়ার্ড (কমপক্ষে ৮ অক্ষর)' : 'Password (min 8 characters)'}
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
            />
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-400 font-medium">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm transition-colors disabled:opacity-60"
          >
            {loading
              ? language === 'bn'
                ? 'তৈরি হচ্ছে...'
                : 'Creating Account...'
              : language === 'bn'
              ? 'নিবন্ধন সম্পন্ন করুন'
              : 'Create Account'}
          </button>
        </form>

        <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <span>{language === 'bn' ? 'ইতোমধ্যে অ্যাকাউন্ট আছে?' : 'Already registered?'}</span>
          <Link to="/login" className="font-bold text-emerald-500 hover:underline">
            {language === 'bn' ? 'লগইন করুন' : 'Sign In'}
          </Link>
        </div>
      </div>
    </div>
  );
};

export const ForgotPasswordPage: React.FC = () => {
  const { language } = useApp();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);

  return (
    <div className="max-w-md mx-auto py-4">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1729] p-6 space-y-4">
        <h2 className="text-xl font-extrabold">{language === 'bn' ? 'পাসওয়ার্ড পুনরুদ্ধার' : 'Reset Password'}</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {language === 'bn'
            ? 'Supabase Auth যুক্ত পরিবেশে এই ফর্ম থেকে ইমেইল রিসেট লিংক পাঠানো হয়।'
            : 'When Supabase Auth is connected, a password recovery email will be dispatched to your inbox.'}
        </p>
        {!sent ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setSent(true);
            }}
            className="space-y-3"
          >
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="player@example.com"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
            />
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-bold text-sm"
            >
              {language === 'bn' ? 'রিসেট লিংক অনুরোধ করুন' : 'Request Reset Link'}
            </button>
          </form>
        ) : (
          <div className="p-3.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-xs text-emerald-400">
            {language === 'bn'
              ? `${email} ঠিকানায় অ্যাকাউন্ট থাকলে পুনরুদ্ধার নির্দেশনা পাঠানো হবে।`
              : `If an account exists for ${email}, recovery instructions will be sent when email delivery is configured.`}
          </div>
        )}
        <Link to="/login" className="block text-xs font-bold text-emerald-500 hover:underline">
          {language === 'bn' ? 'লগইনে ফিরে যান' : 'Back to Login'}
        </Link>
      </div>
    </div>
  );
};

export const ResetPasswordPage: React.FC = () => {
  const { language } = useApp();
  const [password, setPassword] = useState('');
  const [done, setDone] = useState(false);

  return (
    <div className="max-w-md mx-auto py-4">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1729] p-6 space-y-4">
        <h2 className="text-xl font-extrabold">{language === 'bn' ? 'নতুন পাসওয়ার্ড সেট করুন' : 'Set New Password'}</h2>
        {!done ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setDone(true);
            }}
            className="space-y-3"
          >
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="New password (min 8 chars)"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
            />
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-bold text-sm"
            >
              {language === 'bn' ? 'পাসওয়ার্ড আপডেট করুন' : 'Update Password'}
            </button>
          </form>
        ) : (
          <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-400">
            {language === 'bn' ? 'পাসওয়ার্ড রিসেট ধাপ সম্পন্ন হয়েছে।' : 'Password update step recorded.'}
          </div>
        )}
      </div>
    </div>
  );
};

export const AccountPage: React.FC = () => {
  const {
    language,
    user,
    subscription,
    refreshSessionUser,
    signInWithGoogle,
    signOutUser,
    authBusy,
    authError,
    clearAuthError,
    t,
  } = useApp();
  const navigate = useNavigate();

  const [displayName, setDisplayName] = useState(user.displayName);
  const [bio, setBio] = useState(user.bio ?? '');
  const [isPublic, setIsPublic] = useState(user.isPublic ?? true);
  const [saveMessage, setSaveMessage] = useState('');
  const [portalMessage, setPortalMessage] = useState('');
  const [guestMigrationStatus, setGuestMigrationStatus] = useState<'idle' | 'done' | 'dismissed'>('idle');
  const [migrating, setMigrating] = useState(false);

  useEffect(() => {
    setDisplayName(user.displayName);
    setBio(user.bio ?? '');
    setIsPublic(user.isPublic ?? true);
  }, [user.displayName, user.bio, user.isPublic]);

  const guestSnapshot = exportGuestDataForMigration();

  if (user.isGuest) {
    return (
      <div className="max-w-lg mx-auto py-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1729] p-6 space-y-4 text-center">
          <h2 className="text-xl font-extrabold">{t.guestPlayer}</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {language === 'bn'
              ? 'আপনি বর্তমানে অতিথি হিসেবে খেলছেন। রেটেড ম্যাচ ও প্রোফাইল সংরক্ষণের জন্য Google বা ইমেইল দিয়ে সাইন ইন করুন।'
              : 'You are currently playing as a guest. Sign in with Google or email to manage your profile and rated matches.'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              disabled={authBusy}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white dark:bg-[#10192B] border border-slate-300 dark:border-slate-700 hover:border-emerald-500/60 font-bold text-sm"
            >
              <GoogleGIcon className="w-4 h-4 shrink-0" />
              <span>{language === 'bn' ? 'Google দিয়ে সাইন ইন' : 'Sign in with Google'}</span>
            </button>
            <Link
              to="/login"
              className="px-5 py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-bold text-sm"
            >
              {language === 'bn' ? 'লগইন' : 'Sign In'}
            </Link>
            <Link
              to="/signup"
              className="px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 font-bold text-sm"
            >
              {language === 'bn' ? 'সাইনআপ' : 'Sign Up'}
            </Link>
          </div>
          {authError && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-400 font-medium flex items-center justify-between gap-2 text-left"
            >
              <span>{authError}</span>
              <button
                type="button"
                onClick={clearAuthError}
                className="text-rose-300 hover:text-white font-bold shrink-0 px-1"
                aria-label="Dismiss error"
              >
                ×
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveMessage('');
    const res = await fetch('/api/account/profile', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ displayName, bio, isPublic }),
    });
    if (res.ok) {
      await refreshSessionUser();
      setSaveMessage(language === 'bn' ? 'প্রোফাইল সংরক্ষণ হয়েছে।' : 'Profile saved.');
    }
  };

  const handleOpenPortal = async () => {
    setPortalMessage('');
    const res = await fetch('/api/billing/portal', { method: 'POST' });
    const data = await res.json();
    if (res.ok && data.url) {
      window.location.href = data.url;
    } else {
      setPortalMessage(
        data.error ||
          (language === 'bn'
            ? 'সক্রিয় Stripe সাবস্ক্রিপশন ও চাবি যুক্ত থাকলে পোর্টাল খুলবে।'
            : 'Billing portal requires an active Stripe subscription.')
      );
    }
  };

  const handleImportGuest = async () => {
    setMigrating(true);
    try {
      const res = await fetch('/api/account/import-guest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          xp: guestSnapshot.progress.xp,
          completedLessonIds: guestSnapshot.progress.completedLessonIds,
          solvedPuzzleIds: guestSnapshot.progress.solvedPuzzleIds,
          gamesCount: guestSnapshot.games.length,
        }),
      });
      if (res.ok) {
        setGuestMigrationStatus('done');
      }
    } finally {
      setMigrating(false);
    }
  };

  const handleLogout = async () => {
    await signOutUser();
    navigate('/');
  };

  return (
    <div className="max-w-3xl space-y-6">
      {/* Guest Migration Prompt (Explicit Opt-In) */}
      {guestSnapshot.hasMeaningfulData && guestMigrationStatus === 'idle' && (
        <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Sparkles className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {language === 'bn'
                  ? 'এই ডিভাইসের লোকাল অগ্রগতি আপনার অ্যাকাউন্টে যুক্ত করবেন?'
                  : "Import this device's local progress into your account?"}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 tabular-nums">
                {language === 'bn'
                  ? `${guestSnapshot.progress.completedLessonIds.length}টি পাঠ · ${guestSnapshot.progress.solvedPuzzleIds.length}টি পাজল · ${guestSnapshot.games.length}টি খেলা পাওয়া গেছে`
                  : `Found ${guestSnapshot.progress.completedLessonIds.length} lessons · ${guestSnapshot.progress.solvedPuzzleIds.length} puzzles · ${guestSnapshot.games.length} saved games`}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleImportGuest}
              disabled={migrating}
              className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-bold text-xs"
            >
              {migrating
                ? language === 'bn'
                  ? 'যুক্ত হচ্ছে...'
                  : 'Importing...'
                : language === 'bn'
                ? 'ইমপোর্ট করুন'
                : 'Import Progress'}
            </button>
            <button
              type="button"
              onClick={() => setGuestMigrationStatus('dismissed')}
              className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
            >
              {language === 'bn' ? 'পরে' : 'Skip'}
            </button>
          </div>
        </div>
      )}

      {guestMigrationStatus === 'done' && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 flex items-center gap-2 text-xs font-semibold text-emerald-400">
          <UserCheck className="w-4 h-4" />
          <span>
            {language === 'bn'
              ? 'ডিভাইসের অগ্রগতি আপনার অ্যাকাউন্টে যুক্ত করা হয়েছে।'
              : 'Local device progress imported into your account.'}
          </span>
        </div>
      )}

      {/* Account Overview */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1729] p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-3.5 min-w-0">
            <UserAvatar
              photoURL={user.photoURL}
              displayName={user.displayName}
              isGuest={false}
              sizeClass="w-12 h-12"
              roundedClass="rounded-full"
            />
            <div className="min-w-0">
              <h2 className="text-xl font-extrabold text-slate-900 dark:text-white truncate">
                {user.displayName}
              </h2>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                {user.email ? `${user.email} · ` : ''}@{user.username} · {user.role.toUpperCase()} ·{' '}
                {user.plan.toUpperCase()}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {user.role === 'admin' && (
              <Link
                to="/admin"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-400/15 text-amber-500 text-xs font-bold"
              >
                <Shield className="w-3.5 h-3.5" />
                <span>{t.nav.admin}</span>
              </Link>
            )}
            <Link
              to={`/u/${user.username}`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold"
            >
              <span>{language === 'bn' ? 'পাবলিক প্রোফাইল' : 'Public Profile'}</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-red-500/40 text-red-500 text-xs font-bold"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>{language === 'bn' ? 'সাইন আউট' : 'Sign Out'}</span>
            </button>
          </div>
        </div>

        {/* Ratings */}
        {user.ratings && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {(['rapid', 'blitz', 'bullet', 'daily'] as const).map((key) => (
              <div
                key={key}
                className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800"
              >
                <div className="text-[11px] uppercase font-bold text-slate-500">{key}</div>
                <div className="text-lg font-extrabold tabular-nums mt-0.5">
                  {user.ratings?.[key] ?? 1200}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Edit Profile Form */}
        <form onSubmit={handleSaveProfile} className="space-y-4">
          <div>
            <label className="block text-xs font-bold mb-1">
              {language === 'bn' ? 'প্রদর্শিত নাম' : 'Display Name'}
            </label>
            <input
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">
              {language === 'bn' ? 'পরিচিতি (Bio)' : 'Bio'}
            </label>
            <textarea
              rows={2}
              maxLength={280}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
            />
          </div>
          <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer">
            <span className="text-xs font-semibold">
              {language === 'bn' ? 'পাবলিক প্রোফাইল দৃশ্যমান রাখুন' : 'Make profile publicly viewable'}
            </span>
            <input
              type="checkbox"
              checked={isPublic}
              onChange={(e) => setIsPublic(e.target.checked)}
              className="w-4 h-4 accent-emerald-500"
            />
          </label>
          <div className="flex items-center gap-3">
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-emerald-500 text-slate-950 font-bold text-sm"
            >
              {language === 'bn' ? 'পরিবর্তন সংরক্ষণ করুন' : 'Save Changes'}
            </button>
            {saveMessage && <span className="text-xs text-emerald-500 font-semibold">{saveMessage}</span>}
          </div>
        </form>
      </div>

      {/* Billing & Portal */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1729] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-sm font-bold">
            <CreditCard className="w-4 h-4 text-amber-500" />
            <span>{language === 'bn' ? 'সদস্যতা ও বিলিং' : 'Subscription & Billing'}</span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {language === 'bn'
              ? `বর্তমান প্ল্যান: ${user.plan.toUpperCase()} (${user.subscriptionStatus})`
              : `Current plan: ${user.plan.toUpperCase()} (${user.subscriptionStatus})`}
            {subscription?.expiresAtMs ? (
              <span className="ml-1.5 tabular-nums">
                ·{' '}
                {user.subscriptionStatus === 'active'
                  ? language === 'bn'
                    ? `মেয়াদ: ${new Date(subscription.expiresAtMs).toLocaleDateString('bn-BD')}`
                    : `Expires: ${new Date(subscription.expiresAtMs).toLocaleDateString('en-US')}`
                  : language === 'bn'
                  ? 'মেয়াদ শেষ — ফ্রি প্ল্যানে ফিরে এসেছে'
                  : 'Expired — reverted to Free'}
              </span>
            ) : null}
          </p>
          {portalMessage && <p className="text-xs text-amber-500 mt-1">{portalMessage}</p>}
        </div>
        <div className="flex items-center gap-2">
          <Link
            to="/premium"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 text-xs font-bold"
          >
            <span>{language === 'bn' ? 'প্ল্যান পরিবর্তন' : 'Upgrade / Plans'}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
          <button
            type="button"
            onClick={handleOpenPortal}
            className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold"
          >
            {language === 'bn' ? 'বিলিং পোর্টাল' : 'Manage Billing'}
          </button>
        </div>
      </div>
    </div>
  );
};
