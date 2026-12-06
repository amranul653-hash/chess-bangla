import type { CurrentUser } from '../repositories/interfaces';
import { INITIAL_ELO_RATING } from '../../config/analysis';

/**
 * Accepts only valid HTTPS URLs up to 500 characters (blocks javascript:, data:, http:, etc.).
 */
export function sanitizeAvatarUrl(rawUrl?: string | null): string | undefined {
  if (!rawUrl || typeof rawUrl !== 'string') return undefined;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 500 || /\s/.test(trimmed)) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return undefined;
    return parsed.toString();
  } catch {
    return undefined;
  }
}

/**
 * Generates a deterministic handle conforming to [a-z0-9_]{3,20}.
 */
export function buildGoogleUsername(email?: string | null, uid?: string): string {
  const emailBase = (email ?? '').split('@')[0] ?? '';
  const cleanedEmail = emailBase.toLowerCase().replace(/[^a-z0-9_]/g, '');
  const cleanedUid = (uid ?? 'player').toLowerCase().replace(/[^a-z0-9]/g, '');
  const prefix = (cleanedEmail || 'player').slice(0, 13);
  const suffix = cleanedUid.slice(0, 5) || 'bd';
  const combined = `${prefix}_${suffix}`.slice(0, 20);
  return combined.length >= 3 ? combined : `player_${suffix}`.slice(0, 20);
}

/**
 * Returns the player's personalized display name when signed in, or the localized Guest fallback.
 */
export function resolveGreetingName(
  user: Pick<CurrentUser, 'isGuest' | 'displayName'>,
  guestFallback: string
): string {
  if (user.isGuest) return guestFallback;
  const trimmed = (user.displayName ?? '').trim();
  return trimmed || guestFallback;
}

/**
 * Formats the dashboard welcome headline cleanly in Bengali or English.
 */
export function formatWelcomeGreeting(
  prefix: string,
  user: Pick<CurrentUser, 'isGuest' | 'displayName'>,
  guestFallback: string
): string {
  return `${prefix}, ${resolveGreetingName(user, guestFallback)}`;
}

export interface FirebaseUserLike {
  uid: string;
  displayName?: string | null;
  email?: string | null;
  photoURL?: string | null;
  emailVerified?: boolean;
}

const BOOTSTRAP_ADMIN_EMAIL = 'amranul653@gmail.com';

/**
 * Builds an immediate client-side CurrentUser snapshot from a Firebase Auth user
 * before/while backend session sync finishes.
 */
export function buildOptimisticGoogleUser(fbUser: FirebaseUserLike): CurrentUser {
  const displayName =
    (fbUser.displayName ?? '').trim() ||
    (fbUser.email ? fbUser.email.split('@')[0] : '') ||
    'Chess Player';
  const normalizedEmail = (fbUser.email ?? '').trim().toLowerCase();
  const isAdmin =
    normalizedEmail === BOOTSTRAP_ADMIN_EMAIL && fbUser.emailVerified !== false;

  return {
    id: fbUser.uid,
    isGuest: false,
    displayName: displayName.slice(0, 80),
    username: buildGoogleUsername(fbUser.email, fbUser.uid),
    email: fbUser.email ?? undefined,
    photoURL: sanitizeAvatarUrl(fbUser.photoURL),
    authProvider: 'google',
    role: isAdmin ? 'admin' : 'user',
    plan: 'free',
    subscriptionStatus: 'free',
    isPublic: true,
    ratings: {
      rapid: INITIAL_ELO_RATING,
      blitz: INITIAL_ELO_RATING,
      bullet: INITIAL_ELO_RATING,
      daily: INITIAL_ELO_RATING,
    },
  };
}

export interface GoogleSignInErrorClassification {
  cancelled: boolean;
  message: string | null;
}

export function isGoogleSignInCancellation(err: unknown): boolean {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code ?? '')
      : '';
  const rawMessage =
    err instanceof Error
      ? err.message
      : typeof err === 'object' && err !== null && 'message' in err
      ? String((err as { message?: unknown }).message ?? '')
      : String(err ?? '');

  const combined = `${code} ${rawMessage}`.toLowerCase();

  return (
    code === 'auth/popup-closed-by-user' ||
    code === 'auth/cancelled-popup-request' ||
    code === '16' ||
    code === '12501' ||
    code === 'CANCELED' ||
    combined.includes('getcredentialcancellationexception') ||
    combined.includes('sign in was canceled') ||
    combined.includes('sign in was cancelled') ||
    combined.includes('user canceled') ||
    combined.includes('user cancelled')
  );
}

/**
 * Determines whether native Android Credential Manager failure should fall back
 * to the classic Google Sign-In account picker (useCredentialManager: false).
 */
export function shouldFallbackToLegacyGoogleSignIn(err: unknown): boolean {
  return !isGoogleSignInCancellation(err);
}

/**
 * Classifies Firebase web popup and Capacitor native Android Google Sign-In errors
 * into user-friendly Bengali/English feedback.
 */
export function classifyGoogleSignInError(
  err: unknown,
  language: 'bn' | 'en'
): GoogleSignInErrorClassification {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code ?? '')
      : '';
  const rawMessage =
    err instanceof Error
      ? err.message
      : typeof err === 'object' && err !== null && 'message' in err
      ? String((err as { message?: unknown }).message ?? '')
      : String(err ?? '');

  const combined = `${code} ${rawMessage}`.toLowerCase();

  if (isGoogleSignInCancellation(err)) {
    return { cancelled: true, message: null };
  }

  if (code === 'auth/popup-blocked') {
    return {
      cancelled: false,
      message:
        language === 'bn'
          ? 'ব্রাউজার পপআপ ব্লক করেছে। অনুগ্রহ করে পপআপ অনুমতি দিয়ে আবার চেষ্টা করুন।'
          : 'Browser blocked the sign-in popup. Please allow popups and try again.',
    };
  }

  if (code === 'auth/operation-not-supported-in-this-environment') {
    return {
      cancelled: false,
      message:
        language === 'bn'
          ? 'এই ব্রাউজারে Google সাইন ইন সমর্থিত নয়। অনুগ্রহ করে Chrome/Safari বা Android অ্যাপে খুলুন।'
          : 'Google Sign-In is not supported in this in-app browser. Please open in Chrome/Safari or the Android app.',
    };
  }

  if (code === 'auth/unauthorized-domain') {
    return {
      cancelled: false,
      message:
        language === 'bn'
          ? 'এই ডোমেইনটি Firebase Authorized Domains-এ যুক্ত নেই।'
          : 'This domain is not authorized in Firebase Authentication settings.',
    };
  }

  const detail = code || rawMessage.trim().slice(0, 80);

  if (
    combined.includes('will_be_overridden') ||
    combined.includes('default_web_client_id') ||
    combined.includes('not enabled') ||
    combined.includes('developererror') ||
    combined.includes('10:') ||
    code === '10' ||
    combined.includes('no credentials available') ||
    combined.includes('nocredentialexception') ||
    combined.includes('missing_id_token')
  ) {
    return {
      cancelled: false,
      message:
        language === 'bn'
          ? `অ্যাপের নেটিভ Google Sign-In সেটআপ (google-services.json ও SHA-1) সম্পন্ন নেই বা ফোনে Google অ্যাকাউন্ট পাওয়া যায়নি${detail ? ` (${detail})` : ''}।`
          : `Native Android Google Sign-In setup (google-services.json & SHA-1) is incomplete or no Google account was found${detail ? ` (${detail})` : ''}.`,
    };
  }

  return {
    cancelled: false,
    message:
      language === 'bn'
        ? `Google সাইন ইন সম্পন্ন করা যায়নি${detail ? ` (${detail})` : ''}। অনুগ্রহ করে আবার চেষ্টা করুন।`
        : `Could not complete Google Sign-In${detail ? ` (${detail})` : ''}. Please try again.`,
  };
}
