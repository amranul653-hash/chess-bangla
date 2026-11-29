import crypto from 'crypto';
import { sanitizeAvatarUrl } from '../auth/userProfileHelpers';

const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let cachedCerts: Record<string, string> = {};
let certsExpiresAt = 0;

async function getGooglePublicCerts(): Promise<Record<string, string>> {
  if (Date.now() < certsExpiresAt && Object.keys(cachedCerts).length > 0) {
    return cachedCerts;
  }

  const res = await fetch(GOOGLE_CERTS_URL);
  if (!res.ok) {
    throw new Error(`Failed to fetch Firebase public keys (${res.status})`);
  }

  const certs = (await res.json()) as Record<string, string>;
  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Math.min(Number(maxAgeMatch[1]), 86_400) : 3600;

  cachedCerts = certs;
  certsExpiresAt = Date.now() + maxAgeSec * 1000;
  return cachedCerts;
}

export interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  displayName: string;
  photoURL?: string;
}

function decodeBase64UrlJson<T>(segment: string): T {
  const json = Buffer.from(segment, 'base64url').toString('utf8');
  return JSON.parse(json) as T;
}

/**
 * Cryptographically verifies a Firebase ID token (RS256) against Google's x509 certs,
 * audience, issuer, subject, and expiration timestamps.
 */
export async function verifyFirebaseIdToken(
  idToken: string,
  expectedProjectId: string | string[]
): Promise<VerifiedFirebaseUser> {
  const parts = idToken.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed Firebase ID token');
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  const header = decodeBase64UrlJson<{ alg?: string; kid?: string }>(headerB64);
  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Invalid Firebase token algorithm or key ID');
  }

  const certs = await getGooglePublicCerts();
  const certPem = certs[header.kid];
  if (!certPem) {
    // Force refresh once in case of key rotation
    certsExpiresAt = 0;
    const refreshed = await getGooglePublicCerts();
    if (!refreshed[header.kid]) {
      throw new Error('Unknown Firebase signing key');
    }
    return verifyWithCert(idToken, headerB64, payloadB64, signatureB64, refreshed[header.kid], expectedProjectId);
  }

  return verifyWithCert(idToken, headerB64, payloadB64, signatureB64, certPem, expectedProjectId);
}

function verifyWithCert(
  _idToken: string,
  headerB64: string,
  payloadB64: string,
  signatureB64: string,
  certPem: string,
  expectedProjectId: string | string[]
): VerifiedFirebaseUser {
  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();

  const signatureBuf = Buffer.from(signatureB64, 'base64url');
  const validSig = verifier.verify(certPem, signatureBuf);
  if (!validSig) {
    throw new Error('Invalid Firebase ID token signature');
  }

  const payload = decodeBase64UrlJson<{
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    auth_time?: number;
    email?: string;
    email_verified?: boolean;
    name?: string;
    picture?: string;
  }>(payloadB64);

  const allowedProjectIds = Array.isArray(expectedProjectId)
    ? expectedProjectId.filter(Boolean)
    : [expectedProjectId];
  const nowSec = Math.floor(Date.now() / 1000);
  if (!payload.aud || !allowedProjectIds.includes(payload.aud)) {
    throw new Error('Invalid Firebase token audience');
  }
  if (payload.iss !== `https://securetoken.google.com/${payload.aud}`) {
    throw new Error('Invalid Firebase token issuer');
  }
  if (!payload.sub || typeof payload.sub !== 'string' || payload.sub.length > 128) {
    throw new Error('Invalid Firebase token subject');
  }
  if (!payload.exp || payload.exp <= nowSec) {
    throw new Error('Firebase ID token expired');
  }
  if (!payload.iat || payload.iat > nowSec + 300) {
    throw new Error('Invalid Firebase token issued-at time');
  }
  if (!payload.email || !payload.email_verified) {
    throw new Error('Verified Google email is required');
  }

  const fallbackName = payload.email.split('@')[0] || 'Chess Player';
  return {
    uid: payload.sub,
    email: payload.email.toLowerCase(),
    emailVerified: true,
    displayName: (payload.name || fallbackName).trim().slice(0, 80),
    photoURL: sanitizeAvatarUrl(payload.picture),
  };
}
