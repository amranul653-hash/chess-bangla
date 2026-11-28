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
}

/**
 * Builds an immediate client-side CurrentUser snapshot from a Firebase Auth user
 * before/while backend session sync finishes.
 */
export function buildOptimisticGoogleUser(fbUser: FirebaseUserLike): CurrentUser {
  const displayName =
    (fbUser.displayName ?? '').trim() ||
    (fbUser.email ? fbUser.email.split('@')[0] : '') ||
    'Chess Player';

  return {
    id: fbUser.uid,
    isGuest: false,
    displayName: displayName.slice(0, 80),
    username: buildGoogleUsername(fbUser.email, fbUser.uid),
    email: fbUser.email ?? undefined,
    photoURL: sanitizeAvatarUrl(fbUser.photoURL),
    authProvider: 'google',
    role: 'user',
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
