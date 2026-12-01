import type { PlayerColor, TimeControlId } from '../../types/chess';

export type LanHostStatus = 'hosting' | 'pending_approval' | 'playing' | 'ended';

export interface LanPendingJoiner {
  playerId: string;
  playerName: string;
  requestedAt: number;
}

export interface DiscoverableLanHost {
  code: string;
  hostPlayerId: string;
  hostName: string;
  timeControlId: TimeControlId;
  status: LanHostStatus;
  createdAt: number;
  localUrls: string[];
}

export type ParsedJoinTarget =
  | { kind: 'empty' }
  | { kind: 'code'; code: string }
  | { kind: 'ip'; origin: string; code: string | null }
  | { kind: 'invalid' };

/**
 * Generates a random 4-digit numeric room code (1000-9999).
 */
export function generateFourDigitRoomCode(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
}

/**
 * Returns true if the normalized string is strictly a 4-digit room code.
 */
export function isValidFourDigitRoomCode(raw: string): boolean {
  return /^\d{4}$/.test(raw.trim());
}

/**
 * Normalizes a user-typed host code (e.g. "cb-4821", "4821", " 4892 ").
 */
export function normalizeLanHostCode(raw: string): string {
  const trimmed = raw.trim().toUpperCase().replace(/^CB[-_:\s]*/i, '');
  const cleaned = trimmed.replace(/[^A-Z0-9]/g, '');
  if (cleaned.length < 4 || cleaned.length > 8) return '';
  return cleaned;
}

/**
 * Parses a Join Host input which may be:
 * - A short Host Code (e.g. "4821", "CB-4821")
 * - A local IP or host:port (e.g. "192.168.43.1", "192.168.1.12:3000")
 * - A local IP/host combined with a code (e.g. "192.168.43.1:3000/4821" or "192.168.43.1 #4821")
 * - A full URL (e.g. "http://192.168.43.1:3000/play?mode=lan&host=4821")
 */
export function parseJoinHostTarget(rawInput: string): ParsedJoinTarget {
  const raw = rawInput.trim();
  if (!raw) return { kind: 'empty' };

  // Full URL with scheme
  if (/^https?:\/\//i.test(raw)) {
    try {
      const url = new URL(raw);
      const queryCode = normalizeLanHostCode(
        url.searchParams.get('host') ?? url.searchParams.get('code') ?? ''
      );
      const pathSegments = url.pathname.split('/').filter(Boolean);
      const lastSeg = pathSegments[pathSegments.length - 1] ?? '';
      const pathCode =
        lastSeg.toLowerCase() !== 'play' ? normalizeLanHostCode(lastSeg) : '';
      return {
        kind: 'ip',
        origin: `${url.protocol}//${url.host}`,
        code: queryCode || pathCode || null,
      };
    } catch {
      return { kind: 'invalid' };
    }
  }

  // IPv4 address (with optional :port and optional /code or space-separated code)
  const ipMatch = raw.match(
    /^(\d{1,3}(?:\.\d{1,3}){3})(?::(\d{2,5}))?(?:[\s/#?]+(?:host=)?([A-Za-z0-9-]+))?$/i
  );
  if (ipMatch) {
    const octets = ipMatch[1].split('.').map(Number);
    if (octets.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
      return { kind: 'invalid' };
    }
    const port = ipMatch[2] || '3000';
    const maybeCode = ipMatch[3] ? normalizeLanHostCode(ipMatch[3]) : null;
    return {
      kind: 'ip',
      origin: `http://${ipMatch[1]}:${port}`,
      code: maybeCode || null,
    };
  }

  // Hostname:port like "localhost:3000" or "android.local:3000"
  const hostPortMatch = raw.match(
    /^([a-z0-9.-]+):(\d{2,5})(?:[\s/#?]+(?:host=)?([A-Za-z0-9-]+))?$/i
  );
  if (hostPortMatch) {
    const maybeCode = hostPortMatch[3] ? normalizeLanHostCode(hostPortMatch[3]) : null;
    return {
      kind: 'ip',
      origin: `http://${hostPortMatch[1]}:${hostPortMatch[2]}`,
      code: maybeCode || null,
    };
  }

  // Otherwise treat as short Host Code
  const code = normalizeLanHostCode(raw);
  if (code) {
    return { kind: 'code', code };
  }

  return { kind: 'invalid' };
}

/**
 * Filters active discoverable hosts for the Join list, excluding the caller's own host session
 * and any sessions no longer accepting joiners.
 */
export function filterDiscoverableLanHosts(
  hosts: DiscoverableLanHost[],
  ownPlayerId?: string
): DiscoverableLanHost[] {
  return hosts
    .filter((h) => h.status === 'hosting' && (!ownPlayerId || h.hostPlayerId !== ownPlayerId))
    .sort((a, b) => b.createdAt - a.createdAt);
}

/**
 * Formats the Host Confirmation Modal prompt asking whether to accept the incoming player.
 */
export function formatHostJoinConfirmationText(
  joinerName: string,
  language: 'bn' | 'en'
): string {
  const safeName = joinerName.trim() || (language === 'bn' ? 'খেলোয়াড়' : 'Player');
  return language === 'bn'
    ? `${safeName} আপনার ম্যাচে যোগ দিতে চাচ্ছে। গ্রহণ করবেন?`
    : `${safeName} wants to join your match. Accept?`;
}

/**
 * Color assignment rule for Host & Join workflow:
 * Host is assigned White ('w') and the joining player is assigned Black ('b').
 */
export function resolveHostJoinColors(): { hostColor: PlayerColor; joinerColor: PlayerColor } {
  return { hostColor: 'w', joinerColor: 'b' };
}
