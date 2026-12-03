import { Chess, type Square } from 'chess.js';
import {
  deleteDoc,
  doc,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import type { TimeControlId } from '../../types/chess';
import { TIME_CONTROLS } from '../chess/clock';
import { auth, db, handleFirestoreError, OperationType } from '../firebase/client';
import type { LanMatchRoom } from '../server/lanStore';
import {
  firestoreDocToLanMatchRoom,
  sanitizeChatMessagesForFirestore,
  sanitizeMovesForFirestore,
  type FirestoreLanRoomDoc,
} from './firestoreLanCodec';
import { generateFourDigitRoomCode, normalizeLanHostCode } from './localHostHelpers';
import {
  applyLanMatchActionPure,
  applyLanMatchMovePure,
  buildLanMatchRoom,
  type LanRelayAction,
} from './roomRelay';

export type { FirestoreLanRoomDoc };
export { firestoreDocToLanMatchRoom, sanitizeChatMessagesForFirestore, sanitizeMovesForFirestore };

export function isFirestoreLanRelayAvailable(): boolean {
  if (typeof window === 'undefined') return false;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
  const current = auth.currentUser;
  return Boolean(current && current.emailVerified);
}

export async function createFirestoreLanHostRoom(params: {
  hostPeerId: string;
  hostName: string;
  timeControlId: TimeControlId;
  exactCode?: string;
}): Promise<{ ok: true; code: string } | { ok: false; error: string }> {
  const fbUser = auth.currentUser;
  if (!fbUser || !fbUser.emailVerified) {
    return { ok: false, error: 'AUTH_REQUIRED' };
  }

  const tc = TIME_CONTROLS[params.timeControlId] ?? TIME_CONTROLS['10m'];
  const cleanName = params.hostName.trim().slice(0, 20) || 'Player 1';
  const maxAttempts = params.exactCode ? 1 : 8;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const code = params.exactCode
      ? normalizeLanHostCode(params.exactCode) || params.exactCode
      : generateFourDigitRoomCode();
    if (!/^\d{4}$/.test(code)) {
      return { ok: false, error: 'INVALID_ROOM_CODE' };
    }

    const path = `lan_rooms/${code}`;
    const roomRef = doc(db, 'lan_rooms', code);

    try {
      const created = await runTransaction(db, async (tx) => {
        const snap = await tx.get(roomRef);
        if (snap.exists()) {
          return false;
        }
        const now = Date.now();
        const initialMs = tc.initialMs ?? -1;
        const payload: Omit<FirestoreLanRoomDoc, 'createdAt' | 'updatedAt'> & {
          createdAt: ReturnType<typeof serverTimestamp>;
          updatedAt: ReturnType<typeof serverTimestamp>;
        } = {
          code,
          id: `lan-fs-${code}-${now}`,
          whiteUserId: fbUser.uid,
          blackUserId: '',
          whitePeerId: params.hostPeerId,
          blackPeerId: '',
          whiteName: cleanName,
          blackName: '',
          timeControlId: tc.id,
          status: 'hosting',
          result: '*',
          reason: '',
          fen: new Chess().fen(),
          moves: [],
          lastMoveFrom: '',
          lastMoveTo: '',
          whiteMs: initialMs,
          blackMs: initialMs,
          lastMoveAt: now,
          drawOfferFrom: '',
          rematchFrom: '',
          chatMessages: [],
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        tx.set(roomRef, payload);
        return true;
      });

      if (created) {
        return { ok: true, code };
      }
    } catch (err) {
      if (params.exactCode) {
        return { ok: false, error: err instanceof Error ? err.message : 'CREATE_FAILED' };
      }
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('permission-denied') || msg.includes('PERMISSION_DENIED')) {
        // Might be an existing room code owned by another player; retry another 4-digit code if random
        if (attempt === maxAttempts - 1) {
          handleFirestoreError(err, OperationType.CREATE, path);
        }
      } else if (attempt === maxAttempts - 1) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    }
  }

  return { ok: false, error: 'CODE_UNAVAILABLE' };
}

export async function joinFirestoreLanRoom(params: {
  rawCode: string;
  joinerPeerId: string;
  joinerName: string;
}): Promise<
  | { ok: true; code: string; match: LanMatchRoom }
  | { ok: false; code: 'NOT_FOUND' | 'SAME_SESSION' | 'ALREADY_STARTED' | 'AUTH_REQUIRED' }
> {
  const fbUser = auth.currentUser;
  if (!fbUser || !fbUser.emailVerified) {
    return { ok: false, code: 'AUTH_REQUIRED' };
  }

  const code = normalizeLanHostCode(params.rawCode);
  if (!code) return { ok: false, code: 'NOT_FOUND' };

  const path = `lan_rooms/${code}`;
  const roomRef = doc(db, 'lan_rooms', code);

  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(roomRef);
      if (!snap.exists()) {
        return { ok: false, code: 'NOT_FOUND' as const };
      }
      const existing = snap.data() as FirestoreLanRoomDoc;
      if (existing.whitePeerId === params.joinerPeerId) {
        return { ok: false, code: 'SAME_SESSION' as const };
      }
      if (existing.status !== 'hosting' || existing.blackUserId !== '') {
        return { ok: false, code: 'ALREADY_STARTED' as const };
      }

      const cleanJoiner = params.joinerName.trim().slice(0, 20) || 'Player 2';
      const match = buildLanMatchRoom({
        id: existing.id || `lan-fs-${code}-${Date.now()}`,
        hostCode: code,
        whitePlayerId: existing.whitePeerId,
        blackPlayerId: params.joinerPeerId,
        whiteName: existing.whiteName,
        blackName: cleanJoiner,
        timeControlId: existing.timeControlId,
      });

      const tc = TIME_CONTROLS[existing.timeControlId] ?? TIME_CONTROLS['10m'];
      const initialMs = tc.initialMs ?? -1;

      tx.update(roomRef, {
        id: match.id,
        blackUserId: fbUser.uid,
        blackPeerId: params.joinerPeerId,
        blackName: match.blackName,
        status: 'playing',
        fen: match.fen,
        moves: [],
        lastMoveFrom: '',
        lastMoveTo: '',
        whiteMs: initialMs,
        blackMs: initialMs,
        lastMoveAt: match.lastMoveAt,
        chatMessages: sanitizeChatMessagesForFirestore(match.chatMessages),
        updatedAt: serverTimestamp(),
      });

      return { ok: true as const, code, match };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function submitFirestoreLanMove(params: {
  rawCode: string;
  playerId: string;
  from: Square;
  to: Square;
  promotion?: 'q' | 'r' | 'b' | 'n';
}): Promise<{ ok: true; match: LanMatchRoom } | { ok: false; error: string }> {
  const code = normalizeLanHostCode(params.rawCode);
  if (!code) return { ok: false, error: 'INVALID_ROOM_CODE' };
  const path = `lan_rooms/${code}`;
  const roomRef = doc(db, 'lan_rooms', code);

  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(roomRef);
      if (!snap.exists()) return { ok: false as const, error: 'Room not found' };
      const existing = snap.data() as FirestoreLanRoomDoc;
      if (existing.status !== 'playing') {
        return { ok: false as const, error: 'Match already ended' };
      }

      const currentMatch = firestoreDocToLanMatchRoom(existing);
      const outcome = applyLanMatchMovePure(currentMatch, {
        playerId: params.playerId,
        from: params.from,
        to: params.to,
        promotion: params.promotion,
      });
      if (!outcome.ok) return outcome;

      const next = outcome.match;
      tx.update(roomRef, {
        status: next.status,
        result: next.result,
        reason: next.reason ?? '',
        fen: next.fen,
        moves: sanitizeMovesForFirestore(next.moves),
        lastMoveFrom: next.lastMove?.from ?? '',
        lastMoveTo: next.lastMove?.to ?? '',
        whiteMs: next.whiteMs ?? -1,
        blackMs: next.blackMs ?? -1,
        lastMoveAt: next.lastMoveAt,
        drawOfferFrom: next.drawOfferFrom ?? '',
        chatMessages: sanitizeChatMessagesForFirestore(next.chatMessages),
        updatedAt: serverTimestamp(),
      });

      return { ok: true as const, match: next };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function submitFirestoreLanAction(params: {
  rawCode: string;
  playerId: string;
  action: LanRelayAction;
}): Promise<
  | { ok: true; match: LanMatchRoom; rematchMatch?: LanMatchRoom }
  | { ok: false; error: string }
> {
  const code = normalizeLanHostCode(params.rawCode);
  if (!code) return { ok: false, error: 'INVALID_ROOM_CODE' };
  const path = `lan_rooms/${code}`;
  const roomRef = doc(db, 'lan_rooms', code);

  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(roomRef);
      if (!snap.exists()) return { ok: false as const, error: 'Room not found' };
      const existing = snap.data() as FirestoreLanRoomDoc;
      const currentMatch = firestoreDocToLanMatchRoom(existing);
      const outcome = applyLanMatchActionPure(currentMatch, {
        playerId: params.playerId,
        action: params.action,
      });
      if (!outcome.ok) return outcome;

      if (outcome.rematchMatch) {
        const rm = outcome.rematchMatch;
        tx.update(roomRef, {
          id: rm.id,
          whiteUserId: existing.blackUserId,
          blackUserId: existing.whiteUserId,
          whitePeerId: rm.whitePlayerId,
          blackPeerId: rm.blackPlayerId,
          whiteName: rm.whiteName,
          blackName: rm.blackName,
          status: 'playing',
          result: '*',
          reason: '',
          fen: rm.fen,
          moves: [],
          lastMoveFrom: '',
          lastMoveTo: '',
          whiteMs: rm.whiteMs ?? -1,
          blackMs: rm.blackMs ?? -1,
          lastMoveAt: rm.lastMoveAt,
          drawOfferFrom: '',
          rematchFrom: '',
          chatMessages: sanitizeChatMessagesForFirestore(rm.chatMessages),
          updatedAt: serverTimestamp(),
        });
        return outcome;
      }

      const next = outcome.match;
      if (existing.status === 'playing') {
        tx.update(roomRef, {
          status: next.status,
          result: next.result,
          reason: next.reason ?? '',
          fen: next.fen,
          moves: sanitizeMovesForFirestore(next.moves),
          lastMoveFrom: next.lastMove?.from ?? '',
          lastMoveTo: next.lastMove?.to ?? '',
          whiteMs: next.whiteMs ?? -1,
          blackMs: next.blackMs ?? -1,
          lastMoveAt: next.lastMoveAt,
          drawOfferFrom: next.drawOfferFrom ?? '',
          chatMessages: sanitizeChatMessagesForFirestore(next.chatMessages),
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.update(roomRef, {
          rematchFrom: next.rematchFrom ?? '',
          chatMessages: sanitizeChatMessagesForFirestore(next.chatMessages),
          updatedAt: serverTimestamp(),
        });
      }
      return outcome;
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function cancelFirestoreLanHostRoom(rawCode: string): Promise<void> {
  const code = normalizeLanHostCode(rawCode);
  if (!code || !isFirestoreLanRelayAvailable()) return;
  try {
    await deleteDoc(doc(db, 'lan_rooms', code));
  } catch {
    // ignore cleanup failures
  }
}

export function subscribeFirestoreLanRoom(
  rawCode: string,
  callbacks: {
    onMatchState: (match: LanMatchRoom, isInitialStart: boolean) => void;
    onRoomDeleted?: () => void;
    onError?: (err: unknown) => void;
  }
): Unsubscribe {
  const code = normalizeLanHostCode(rawCode) || rawCode;
  const path = `lan_rooms/${code}`;
  const roomRef = doc(db, 'lan_rooms', code);

  return onSnapshot(
    roomRef,
    (snap) => {
      if (!snap.exists()) {
        callbacks.onRoomDeleted?.();
        return;
      }
      const data = snap.data() as FirestoreLanRoomDoc;
      if (data.status === 'hosting') {
        return;
      }
      const match = firestoreDocToLanMatchRoom(data);
      callbacks.onMatchState(match, match.moves.length === 0 && match.status === 'playing');
    },
    (err) => {
      callbacks.onError?.(err);
      try {
        handleFirestoreError(err, OperationType.GET, path);
      } catch {
        // already logged by handleFirestoreError
      }
    }
  );
}
