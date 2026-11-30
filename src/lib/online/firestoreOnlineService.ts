import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import type { Square } from 'chess.js';
import type {
  GameResult,
  GameResultReason,
  MoveRecord,
  PlayerColor,
  TimeControlId,
} from '../../types/chess';
import { INITIAL_ELO_RATING } from '../../config/analysis';
import { TIME_CONTROLS } from '../chess/clock';
import {
  appendChatMessageIdempotent,
  createSystemChatMessage,
  resolveReactionById,
  sanitizeMatchChatText,
  type MatchChatMessage,
} from '../chat/matchChat';
import { db, handleFirestoreError, OperationType } from '../firebase/client';
import {
  applyOnlineAbortTransition,
  applyOnlineDrawTransition,
  applyOnlineMoveTransition,
  applyOnlineResignTransition,
  applyOnlineTimeoutTransition,
  createInitialOnlineGameRoom,
  resolveOnlinePlayerColor,
  type OnlineGameRoom,
  type OnlineWaitingPlayer,
} from './onlineMatchHelpers';

interface FirestoreQueueDoc {
  userId: string;
  displayName: string;
  rating: number;
  timeControlId: TimeControlId;
  rated: boolean;
  status: 'waiting' | 'matched';
  matchedGameId: string;
  joinedAt?: Timestamp;
  updatedAt?: Timestamp;
}

interface FirestoreInviteDoc {
  code: string;
  creatorUserId: string;
  creatorName: string;
  creatorRating: number;
  creatorColorPref: 'w' | 'b' | 'random';
  timeControlId: TimeControlId;
  rated: boolean;
  status: 'pending' | 'accepted' | 'cancelled';
  gameId: string;
}

interface FirestoreOnlineGameDoc {
  id: string;
  whiteUserId: string;
  blackUserId: string;
  participants: string[];
  whiteName: string;
  blackName: string;
  whiteRating: number;
  blackRating: number;
  timeControlId: TimeControlId;
  rated: boolean;
  status: 'active' | 'completed' | 'abandoned';
  result: GameResult;
  reason: string;
  fen: string;
  moves: MoveRecord[];
  whiteMs: number;
  blackMs: number;
  lastMoveAt: number;
  drawOfferFrom: '' | 'w' | 'b';
  rematchFrom: '' | 'w' | 'b';
  nextRematchGameId: string;
  createdAt: string;
}

interface FirestoreChatDoc {
  id: string;
  participants: string[];
  kind: 'chat' | 'emoji' | 'system';
  senderId: string;
  senderName: string;
  senderColor: '' | 'w' | 'b';
  text: string;
  reactionId: string;
  emoji: string;
  createdAtMs: number;
}

export interface OnlineActor {
  id: string;
  displayName: string;
  rating?: number;
}

function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function generateInviteCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i += 1) {
    out += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return out;
}

export function formatFirestoreUiError(
  error: unknown,
  language: 'bn' | 'en',
  fallbackEn: string,
  fallbackBn: string
): string {
  const raw = error instanceof Error ? error.message : String(error ?? '');
  let parsedError = raw;
  try {
    const parsed = JSON.parse(raw) as { error?: string };
    if (parsed && typeof parsed.error === 'string') {
      parsedError = parsed.error;
    }
  } catch {
    // Not a JSON-wrapped FirestoreErrorInfo
  }

  const lower = parsedError.toLowerCase();
  if (lower.includes('permission-denied') || lower.includes('missing or insufficient permissions')) {
    return language === 'bn'
      ? 'অনলাইন ম্যাচের জন্য Google দিয়ে সাইন ইন করুন অথবা Firebase Firestore রুলস যাচাই করুন।'
      : 'Please sign in with Google or verify Firestore permissions to use Online Match.';
  }
  if (lower.includes('unavailable') || lower.includes('offline') || lower.includes('network')) {
    return language === 'bn'
      ? 'ইন্টারনেট বা Firebase সার্ভারে সংযোগ করা যাচ্ছে না।'
      : 'Could not reach Firebase server. Please check your connection.';
  }
  if (
    parsedError &&
    !parsedError.startsWith('{') &&
    parsedError.length < 140 &&
    !lower.includes('firebase')
  ) {
    return parsedError;
  }
  return language === 'bn' ? fallbackBn : fallbackEn;
}

function safeReportSnapshotError(
  error: unknown,
  operationType: OperationType,
  path: string,
  onError?: (err: unknown) => void
) {
  onError?.(error);
  try {
    handleFirestoreError(error, operationType, path);
  } catch {
    // Structured FirestoreErrorInfo was already logged to console.error
  }
}

function clampName(raw: string): string {
  return (raw || '').trim().slice(0, 80) || 'Chess Player';
}

function clampRating(raw?: number): number {
  const num = Math.round(raw ?? INITIAL_ELO_RATING);
  return Math.max(100, Math.min(4000, num));
}

function sanitizeMovesForFirestore(moves: MoveRecord[]): MoveRecord[] {
  return moves.map((m) => {
    const clean: MoveRecord = {
      ply: m.ply,
      san: m.san,
      from: m.from,
      to: m.to,
      color: m.color,
      piece: m.piece,
      fenAfter: m.fenAfter,
      timestamp: m.timestamp,
    };
    if (m.captured) clean.captured = m.captured;
    if (m.promotion) clean.promotion = m.promotion;
    return clean;
  });
}

function toOnlineGameRoom(
  docData: FirestoreOnlineGameDoc,
  subcollectionChat: MatchChatMessage[] = []
): OnlineGameRoom {
  let chatMessages: MatchChatMessage[] = [
    createSystemChatMessage('player_joined', {
      whiteName: docData.whiteName,
      blackName: docData.blackName,
    }),
  ];

  for (const msg of subcollectionChat) {
    chatMessages = appendChatMessageIdempotent(chatMessages, msg);
  }

  if (docData.status !== 'active' && docData.result !== '*' && docData.reason) {
    chatMessages = appendChatMessageIdempotent(
      chatMessages,
      createSystemChatMessage('match_ended', {
        result: docData.result,
        reason: docData.reason as GameResultReason,
      })
    );
  }

  return {
    id: docData.id,
    whiteUserId: docData.whiteUserId,
    blackUserId: docData.blackUserId,
    whiteName: docData.whiteName,
    blackName: docData.blackName,
    whiteRating: docData.whiteRating,
    blackRating: docData.blackRating,
    timeControlId: docData.timeControlId,
    rated: docData.rated,
    status: docData.status,
    result: docData.result,
    reason: docData.reason ? (docData.reason as GameResultReason) : null,
    fen: docData.fen,
    moves: Array.isArray(docData.moves) ? docData.moves : [],
    whiteMs: docData.whiteMs < 0 ? null : docData.whiteMs,
    blackMs: docData.blackMs < 0 ? null : docData.blackMs,
    lastMoveAt: docData.lastMoveAt,
    drawOfferFrom: docData.drawOfferFrom || null,
    rematchFrom: docData.rematchFrom || null,
    nextRematchGameId: docData.nextRematchGameId || undefined,
    chatMessages,
    createdAt: docData.createdAt,
  };
}

function buildInitialGameDocPayload(room: OnlineGameRoom): Omit<
  FirestoreOnlineGameDoc,
  'serverCreatedAt' | 'updatedAt'
> {
  return {
    id: room.id,
    whiteUserId: room.whiteUserId,
    blackUserId: room.blackUserId,
    participants: [room.whiteUserId, room.blackUserId],
    whiteName: clampName(room.whiteName),
    blackName: clampName(room.blackName),
    whiteRating: clampRating(room.whiteRating),
    blackRating: clampRating(room.blackRating),
    timeControlId: room.timeControlId,
    rated: room.rated,
    status: 'active',
    result: '*',
    reason: '',
    fen: room.fen,
    moves: [],
    whiteMs: room.whiteMs === null ? -1 : Math.max(0, Math.round(room.whiteMs)),
    blackMs: room.blackMs === null ? -1 : Math.max(0, Math.round(room.blackMs)),
    lastMoveAt: room.lastMoveAt,
    drawOfferFrom: '',
    rematchFrom: '',
    nextRematchGameId: '',
    createdAt: room.createdAt,
  };
}

export function subscribeOnlineLobby(
  onUpdate: (snapshot: {
    activeGamesCount: number;
    waitingPlayers: OnlineWaitingPlayer[];
  }) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  let latestActiveGamesCount = 0;
  let latestWaitingPlayers: OnlineWaitingPlayer[] = [];

  const emit = () => {
    onUpdate({
      activeGamesCount: latestActiveGamesCount,
      waitingPlayers: latestWaitingPlayers,
    });
  };

  const queueQuery = query(collection(db, 'online_queue'), where('status', '==', 'waiting'));
  const gamesQuery = query(collection(db, 'online_games'), where('status', '==', 'active'));

  const unsubQueue = onSnapshot(
    queueQuery,
    (snap) => {
      const now = Date.now();
      const items: OnlineWaitingPlayer[] = [];
      snap.forEach((docSnap) => {
        const d = docSnap.data() as FirestoreQueueDoc;
        const joinedMs = d.joinedAt?.toMillis?.() ?? now;
        if (now - joinedMs <= 30 * 60 * 1000) {
          items.push({
            userId: d.userId,
            displayName: d.displayName,
            rating: d.rating,
            timeControlId: d.timeControlId,
            rated: d.rated,
            joinedAt: joinedMs,
          });
        }
      });
      items.sort((a, b) => b.joinedAt - a.joinedAt);
      latestWaitingPlayers = items;
      emit();
    },
    (error) => {
      safeReportSnapshotError(error, OperationType.LIST, 'online_queue', onError);
    }
  );

  const unsubGames = onSnapshot(
    gamesQuery,
    (snap) => {
      latestActiveGamesCount = snap.size;
      emit();
    },
    (error) => {
      safeReportSnapshotError(error, OperationType.LIST, 'online_games', onError);
    }
  );

  return () => {
    unsubQueue();
    unsubGames();
  };
}

export async function findActiveOnlineState(userId: string): Promise<{
  game: OnlineGameRoom | null;
  waitingInQueue: boolean;
}> {
  if (!userId) return { game: null, waitingInQueue: false };

  try {
    const activeGamesQ = query(
      collection(db, 'online_games'),
      where('participants', 'array-contains', userId)
    );
    const gamesSnap = await getDocs(activeGamesQ);
    let activeGame: OnlineGameRoom | null = null;
    gamesSnap.forEach((d) => {
      const data = d.data() as FirestoreOnlineGameDoc;
      if (data.status === 'active') {
        activeGame = toOnlineGameRoom(data);
      }
    });
    if (activeGame) {
      return { game: activeGame, waitingInQueue: false };
    }

    const qSnap = await getDoc(doc(db, 'online_queue', userId));
    if (qSnap.exists()) {
      const qData = qSnap.data() as FirestoreQueueDoc;
      if (qData.status === 'matched' && qData.matchedGameId) {
        const matched = await getOnlineGameById(qData.matchedGameId);
        if (matched && matched.status === 'active') {
          return { game: matched, waitingInQueue: false };
        }
      }
      if (qData.status === 'waiting') {
        return { game: null, waitingInQueue: true };
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `online_games/${userId}`);
  }

  return { game: null, waitingInQueue: false };
}

export async function joinMatchmakingQueue(params: {
  actor: OnlineActor;
  timeControlId: TimeControlId;
  rated: boolean;
}): Promise<{ matched: boolean; game?: OnlineGameRoom }> {
  const { actor, timeControlId, rated } = params;
  const tc = TIME_CONTROLS[timeControlId] ? timeControlId : '10m';
  const myRating = clampRating(actor.rating);
  const myName = clampName(actor.displayName);

  // Check if a compatible waiting opponent exists
  let candidateOpponentId: string | null = null;
  try {
    const waitingSnap = await getDocs(
      query(collection(db, 'online_queue'), where('status', '==', 'waiting'))
    );
    const candidates: Array<{ id: string; joinedAt: number }> = [];
    waitingSnap.forEach((snap) => {
      const entry = snap.data() as FirestoreQueueDoc;
      if (
        entry.userId !== actor.id &&
        entry.timeControlId === tc &&
        entry.rated === rated &&
        entry.status === 'waiting'
      ) {
        candidates.push({
          id: entry.userId,
          joinedAt: entry.joinedAt?.toMillis?.() ?? Date.now(),
        });
      }
    });
    candidates.sort((a, b) => a.joinedAt - b.joinedAt);
    if (candidates.length > 0) {
      candidateOpponentId = candidates[0].id;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'online_queue');
  }

  if (candidateOpponentId) {
    try {
      const pairedGame = await runTransaction(db, async (tx) => {
        const oppRef = doc(db, 'online_queue', candidateOpponentId!);
        const oppSnap = await tx.get(oppRef);
        if (!oppSnap.exists()) return null;
        const opp = oppSnap.data() as FirestoreQueueDoc;
        if (opp.status !== 'waiting' || opp.timeControlId !== tc || opp.rated !== rated) {
          return null;
        }

        const gameId = generateId('game');
        const gameRef = doc(db, 'online_games', gameId);
        const meWhite = Math.random() < 0.5;
        const me = { id: actor.id, displayName: myName, rating: myRating };
        const other = { id: opp.userId, displayName: opp.displayName, rating: opp.rating };

        const room = createInitialOnlineGameRoom({
          id: gameId,
          whiteUser: meWhite ? me : other,
          blackUser: meWhite ? other : me,
          timeControlId: tc,
          rated,
        });

        tx.set(gameRef, {
          ...buildInitialGameDocPayload(room),
          serverCreatedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        tx.update(oppRef, {
          status: 'matched',
          matchedGameId: gameId,
          updatedAt: serverTimestamp(),
        });
        tx.delete(doc(db, 'online_queue', actor.id));
        return room;
      });

      if (pairedGame) {
        return { matched: true, game: pairedGame };
      }
    } catch {
      // Opponent was paired concurrently; fall through to queueing ourselves
    }
  }

  // Enqueue ourselves in online_queue/{actor.id}
  const myQueueRef = doc(db, 'online_queue', actor.id);
  try {
    const existingSnap = await getDoc(myQueueRef);
    if (existingSnap.exists()) {
      await updateDoc(myQueueRef, {
        displayName: myName,
        rating: myRating,
        timeControlId: tc,
        rated,
        status: 'waiting',
        matchedGameId: '',
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(myQueueRef, {
        userId: actor.id,
        displayName: myName,
        rating: myRating,
        timeControlId: tc,
        rated,
        status: 'waiting',
        matchedGameId: '',
        joinedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `online_queue/${actor.id}`);
  }

  return { matched: false };
}

export async function cancelMatchmakingQueue(userId: string): Promise<void> {
  if (!userId) return;
  try {
    await deleteDoc(doc(db, 'online_queue', userId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `online_queue/${userId}`);
  }
}

export async function acceptLobbyChallenge(params: {
  targetUserId: string;
  acceptor: OnlineActor;
}): Promise<OnlineGameRoom> {
  const { targetUserId, acceptor } = params;
  if (targetUserId === acceptor.id) {
    throw new Error('Cannot accept your own challenge');
  }

  try {
    const room = await runTransaction(db, async (tx) => {
      const oppRef = doc(db, 'online_queue', targetUserId);
      const oppSnap = await tx.get(oppRef);
      if (!oppSnap.exists()) {
        throw new Error('Challenge is no longer available');
      }
      const opp = oppSnap.data() as FirestoreQueueDoc;
      if (opp.status !== 'waiting') {
        throw new Error('Challenge was already accepted');
      }

      const gameId = generateId('game');
      const gameRef = doc(db, 'online_games', gameId);
      const meWhite = Math.random() < 0.5;
      const me = {
        id: acceptor.id,
        displayName: clampName(acceptor.displayName),
        rating: clampRating(acceptor.rating),
      };
      const other = { id: opp.userId, displayName: opp.displayName, rating: opp.rating };

      const created = createInitialOnlineGameRoom({
        id: gameId,
        whiteUser: meWhite ? me : other,
        blackUser: meWhite ? other : me,
        timeControlId: opp.timeControlId,
        rated: opp.rated,
      });

      tx.set(gameRef, {
        ...buildInitialGameDocPayload(created),
        serverCreatedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      tx.update(oppRef, {
        status: 'matched',
        matchedGameId: gameId,
        updatedAt: serverTimestamp(),
      });
      tx.delete(doc(db, 'online_queue', acceptor.id));
      return created;
    });
    return room;
  } catch (error) {
    if (error instanceof Error && error.message.includes('Challenge')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `online_queue/${targetUserId}`);
  }
}

export function subscribeQueueMatch(
  userId: string,
  onMatched: (game: OnlineGameRoom) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'online_queue', userId),
    (snap) => {
      if (!snap.exists()) return;
      const data = snap.data() as FirestoreQueueDoc;
      if (data.status === 'matched' && data.matchedGameId) {
        void getOnlineGameById(data.matchedGameId)
          .then((game) => {
            if (game) {
              void deleteDoc(doc(db, 'online_queue', userId)).catch(() => undefined);
              onMatched(game);
            }
          })
          .catch((err) => onError?.(err));
      }
    },
    (error) => {
      safeReportSnapshotError(error, OperationType.GET, `online_queue/${userId}`, onError);
    }
  );
}

export async function createPrivateInvite(params: {
  creator: OnlineActor;
  timeControlId: TimeControlId;
  colorPref: 'w' | 'b' | 'random';
  rated: boolean;
}): Promise<string> {
  const { creator, timeControlId, colorPref, rated } = params;
  const tc = TIME_CONTROLS[timeControlId] ? timeControlId : '10m';

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const code = generateInviteCode();
    const ref = doc(db, 'online_invites', code);
    try {
      const snap = await getDoc(ref);
      if (snap.exists()) continue;

      await setDoc(ref, {
        code,
        creatorUserId: creator.id,
        creatorName: clampName(creator.displayName),
        creatorRating: clampRating(creator.rating),
        creatorColorPref: colorPref,
        timeControlId: tc,
        rated,
        status: 'pending',
        gameId: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return code;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `online_invites/${code}`);
    }
  }

  throw new Error('Could not generate unique room code');
}

export async function cancelPrivateInvite(code: string): Promise<void> {
  const clean = code.trim().toUpperCase();
  if (!clean) return;
  try {
    await updateDoc(doc(db, 'online_invites', clean), {
      status: 'cancelled',
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Ignore if already accepted or deleted
  }
}

export async function getPrivateInviteStatus(
  code: string
): Promise<{ status: 'pending' | 'accepted' | 'cancelled'; game?: OnlineGameRoom | null } | null> {
  const clean = code.trim().toUpperCase();
  if (!clean) return null;
  try {
    const snap = await getDoc(doc(db, 'online_invites', clean));
    if (!snap.exists()) return null;
    const data = snap.data() as FirestoreInviteDoc;
    if (data.status === 'accepted' && data.gameId) {
      const game = await getOnlineGameById(data.gameId);
      return { status: 'accepted', game };
    }
    return { status: data.status };
  } catch {
    return null;
  }
}

export function subscribeInviteAccepted(
  code: string,
  onAccepted: (game: OnlineGameRoom) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const clean = code.trim().toUpperCase();
  return onSnapshot(
    doc(db, 'online_invites', clean),
    (snap) => {
      if (!snap.exists()) return;
      const data = snap.data() as FirestoreInviteDoc;
      if (data.status === 'accepted' && data.gameId) {
        void getOnlineGameById(data.gameId)
          .then((game) => {
            if (game) onAccepted(game);
          })
          .catch((err) => onError?.(err));
      }
    },
    (error) => {
      safeReportSnapshotError(error, OperationType.GET, `online_invites/${clean}`, onError);
    }
  );
}

export async function acceptPrivateInvite(params: {
  code: string;
  joiner: OnlineActor;
}): Promise<OnlineGameRoom> {
  const clean = params.code.trim().toUpperCase();
  if (!clean || !/^[A-Z0-9]{4,12}$/.test(clean)) {
    throw new Error('Invalid room code');
  }

  try {
    const room = await runTransaction(db, async (tx) => {
      const invRef = doc(db, 'online_invites', clean);
      const invSnap = await tx.get(invRef);
      if (!invSnap.exists()) {
        throw new Error('Room code not found');
      }
      const inv = invSnap.data() as FirestoreInviteDoc;
      if (inv.status !== 'pending') {
        throw new Error('Room is no longer active');
      }
      if (inv.creatorUserId === params.joiner.id) {
        throw new Error('You cannot join your own room');
      }

      const gameId = generateId('game');
      const gameRef = doc(db, 'online_games', gameId);
      const creatorIsWhite =
        inv.creatorColorPref === 'w'
          ? true
          : inv.creatorColorPref === 'b'
          ? false
          : Math.random() < 0.5;

      const creator = {
        id: inv.creatorUserId,
        displayName: inv.creatorName,
        rating: inv.creatorRating,
      };
      const joiner = {
        id: params.joiner.id,
        displayName: clampName(params.joiner.displayName),
        rating: clampRating(params.joiner.rating),
      };

      const created = createInitialOnlineGameRoom({
        id: gameId,
        whiteUser: creatorIsWhite ? creator : joiner,
        blackUser: creatorIsWhite ? joiner : creator,
        timeControlId: inv.timeControlId,
        rated: inv.rated,
      });

      tx.set(gameRef, {
        ...buildInitialGameDocPayload(created),
        serverCreatedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      tx.update(invRef, {
        status: 'accepted',
        gameId,
        updatedAt: serverTimestamp(),
      });
      return created;
    });
    return room;
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('Room') || error.message.includes('own room'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `online_invites/${clean}`);
  }
}

export async function getOnlineGameById(gameId: string): Promise<OnlineGameRoom | null> {
  if (!gameId) return null;
  try {
    const snap = await getDoc(doc(db, 'online_games', gameId));
    if (!snap.exists()) return null;
    return toOnlineGameRoom(snap.data() as FirestoreOnlineGameDoc);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `online_games/${gameId}`);
  }
}

export function subscribeOnlineGameWithChat(
  gameId: string,
  viewerUid: string,
  onUpdate: (game: OnlineGameRoom) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  let latestGameDoc: FirestoreOnlineGameDoc | null = null;
  let latestChat: MatchChatMessage[] = [];
  let unsubChat: Unsubscribe | null = null;
  let chatSubscribed = false;

  const emit = () => {
    if (!latestGameDoc) return;
    onUpdate(toOnlineGameRoom(latestGameDoc, latestChat));
  };

  const ensureChatSubscribed = (docData: FirestoreOnlineGameDoc) => {
    if (chatSubscribed || !viewerUid) return;
    const isParticipant =
      docData.whiteUserId === viewerUid || docData.blackUserId === viewerUid;
    if (!isParticipant) return;

    chatSubscribed = true;
    const chatQ = query(
      collection(db, 'online_games', gameId, 'chat'),
      where('participants', 'array-contains', viewerUid)
    );
    unsubChat = onSnapshot(
      chatQ,
      (snap) => {
        const list: MatchChatMessage[] = [];
        snap.forEach((docSnap) => {
          const c = docSnap.data() as FirestoreChatDoc;
          list.push({
            id: c.id,
            kind: c.kind,
            senderId: c.senderId,
            senderName: c.senderName,
            senderColor: c.senderColor ? (c.senderColor as PlayerColor) : undefined,
            text: c.text,
            reactionId: c.reactionId || undefined,
            emoji: c.emoji || undefined,
            createdAt: c.createdAtMs,
          });
        });
        list.sort((a, b) => a.createdAt - b.createdAt);
        latestChat = list;
        emit();
      },
      (error) => {
        safeReportSnapshotError(
          error,
          OperationType.LIST,
          `online_games/${gameId}/chat`,
          onError
        );
      }
    );
  };

  const unsubGame = onSnapshot(
    doc(db, 'online_games', gameId),
    (snap) => {
      if (!snap.exists()) return;
      latestGameDoc = snap.data() as FirestoreOnlineGameDoc;
      ensureChatSubscribed(latestGameDoc);
      emit();
    },
    (error) => {
      safeReportSnapshotError(error, OperationType.GET, `online_games/${gameId}`, onError);
    }
  );

  return () => {
    unsubGame();
    unsubChat?.();
  };
}

export async function submitOnlineMove(params: {
  gameId: string;
  actorId: string;
  from: Square;
  to: Square;
  promotion?: 'q' | 'r' | 'b' | 'n';
}): Promise<OnlineGameRoom> {
  const gameRef = doc(db, 'online_games', params.gameId);
  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(gameRef);
      if (!snap.exists()) throw new Error('Match not found');
      const current = toOnlineGameRoom(snap.data() as FirestoreOnlineGameDoc);
      const res = applyOnlineMoveTransition(current, {
        actorId: params.actorId,
        from: params.from,
        to: params.to,
        promotion: params.promotion,
      });
      if (!res.ok) throw new Error(res.error);

      const next = res.game;
      if (next.reason === 'timeout' && next.moves.length === current.moves.length) {
        tx.update(gameRef, {
          status: next.status,
          result: next.result,
          reason: next.reason ?? 'timeout',
          whiteMs: next.whiteMs === null ? -1 : Math.max(0, Math.round(next.whiteMs)),
          blackMs: next.blackMs === null ? -1 : Math.max(0, Math.round(next.blackMs)),
          drawOfferFrom: '',
          whiteRating: next.whiteRating,
          blackRating: next.blackRating,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.update(gameRef, {
          fen: next.fen,
          moves: sanitizeMovesForFirestore(next.moves),
          whiteMs: next.whiteMs === null ? -1 : Math.max(0, Math.round(next.whiteMs)),
          blackMs: next.blackMs === null ? -1 : Math.max(0, Math.round(next.blackMs)),
          lastMoveAt: next.lastMoveAt,
          drawOfferFrom: next.drawOfferFrom ?? '',
          status: next.status,
          result: next.result,
          reason: next.reason ?? '',
          whiteRating: next.whiteRating,
          blackRating: next.blackRating,
          updatedAt: serverTimestamp(),
        });
      }
      return next;
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('Illegal') ||
        error.message.includes('turn') ||
        error.message.includes('ended') ||
        error.message.includes('participant') ||
        error.message.includes('Match not found'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `online_games/${params.gameId}`);
  }
}

export async function offerOrRespondOnlineDraw(params: {
  gameId: string;
  actorId: string;
  action: 'offer' | 'accept' | 'decline';
}): Promise<OnlineGameRoom> {
  const gameRef = doc(db, 'online_games', params.gameId);
  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(gameRef);
      if (!snap.exists()) throw new Error('Match not found');
      const current = toOnlineGameRoom(snap.data() as FirestoreOnlineGameDoc);
      const res = applyOnlineDrawTransition(current, params.actorId, params.action);
      if (!res.ok) throw new Error(res.error);

      const next = res.game;
      tx.update(gameRef, {
        drawOfferFrom: next.drawOfferFrom ?? '',
        status: next.status,
        result: next.result,
        reason: next.reason ?? '',
        updatedAt: serverTimestamp(),
      });
      return next;
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes('draw')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `online_games/${params.gameId}`);
  }
}

export async function resignOnlineGame(params: {
  gameId: string;
  actorId: string;
}): Promise<OnlineGameRoom> {
  const gameRef = doc(db, 'online_games', params.gameId);
  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(gameRef);
      if (!snap.exists()) throw new Error('Match not found');
      const current = toOnlineGameRoom(snap.data() as FirestoreOnlineGameDoc);
      const res = applyOnlineResignTransition(current, params.actorId);
      if (!res.ok) throw new Error(res.error);

      const next = res.game;
      tx.update(gameRef, {
        status: next.status,
        result: next.result,
        reason: next.reason ?? '',
        whiteMs: next.whiteMs === null ? -1 : Math.max(0, Math.round(next.whiteMs)),
        blackMs: next.blackMs === null ? -1 : Math.max(0, Math.round(next.blackMs)),
        drawOfferFrom: '',
        whiteRating: next.whiteRating,
        blackRating: next.blackRating,
        updatedAt: serverTimestamp(),
      });
      return next;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `online_games/${params.gameId}`);
  }
}

export async function abortOnlineGame(params: {
  gameId: string;
  actorId: string;
}): Promise<OnlineGameRoom> {
  const gameRef = doc(db, 'online_games', params.gameId);
  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(gameRef);
      if (!snap.exists()) throw new Error('Match not found');
      const current = toOnlineGameRoom(snap.data() as FirestoreOnlineGameDoc);
      const res = applyOnlineAbortTransition(current, params.actorId);
      if (!res.ok) throw new Error(res.error);

      const next = res.game;
      tx.update(gameRef, {
        status: next.status,
        result: next.result,
        reason: next.reason ?? '',
        whiteMs: next.whiteMs === null ? -1 : Math.max(0, Math.round(next.whiteMs)),
        blackMs: next.blackMs === null ? -1 : Math.max(0, Math.round(next.blackMs)),
        drawOfferFrom: '',
        updatedAt: serverTimestamp(),
      });
      return next;
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes('Abort')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `online_games/${params.gameId}`);
  }
}

export async function claimOnlineTimeout(gameId: string): Promise<OnlineGameRoom | null> {
  const gameRef = doc(db, 'online_games', gameId);
  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(gameRef);
      if (!snap.exists()) return null;
      const current = toOnlineGameRoom(snap.data() as FirestoreOnlineGameDoc);
      const next = applyOnlineTimeoutTransition(current, Date.now());
      if (!next) return null;

      tx.update(gameRef, {
        status: next.status,
        result: next.result,
        reason: next.reason ?? '',
        whiteMs: next.whiteMs === null ? -1 : Math.max(0, Math.round(next.whiteMs)),
        blackMs: next.blackMs === null ? -1 : Math.max(0, Math.round(next.blackMs)),
        drawOfferFrom: '',
        whiteRating: next.whiteRating,
        blackRating: next.blackRating,
        updatedAt: serverTimestamp(),
      });
      return next;
    });
  } catch {
    return null;
  }
}

export async function requestOrAcceptOnlineRematch(params: {
  gameId: string;
  actorId: string;
}): Promise<{ game: OnlineGameRoom; rematchGame?: OnlineGameRoom }> {
  const gameRef = doc(db, 'online_games', params.gameId);
  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(gameRef);
      if (!snap.exists()) throw new Error('Match not found');
      const current = toOnlineGameRoom(snap.data() as FirestoreOnlineGameDoc);
      if (current.status === 'active') {
        throw new Error('Match is still active');
      }
      const color = resolveOnlinePlayerColor(current, params.actorId);
      if (!color) throw new Error('Not a participant');

      if (current.nextRematchGameId) {
        const existingRematchSnap = await tx.get(
          doc(db, 'online_games', current.nextRematchGameId)
        );
        if (existingRematchSnap.exists()) {
          return {
            game: current,
            rematchGame: toOnlineGameRoom(existingRematchSnap.data() as FirestoreOnlineGameDoc),
          };
        }
      }

      if (!current.rematchFrom) {
        tx.update(gameRef, {
          rematchFrom: color,
          updatedAt: serverTimestamp(),
        });
        return { game: { ...current, rematchFrom: color } };
      }

      if (current.rematchFrom === color) {
        return { game: current };
      }

      // Opponent accepted rematch — swap colors atomically
      const newGameId = generateId('game');
      const newGameRef = doc(db, 'online_games', newGameId);
      const rematchRoom = createInitialOnlineGameRoom({
        id: newGameId,
        whiteUser: {
          id: current.blackUserId,
          displayName: current.blackName,
          rating: current.blackRating,
        },
        blackUser: {
          id: current.whiteUserId,
          displayName: current.whiteName,
          rating: current.whiteRating,
        },
        timeControlId: current.timeControlId,
        rated: current.rated,
      });

      tx.set(newGameRef, {
        ...buildInitialGameDocPayload(rematchRoom),
        serverCreatedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      tx.update(gameRef, {
        nextRematchGameId: newGameId,
        updatedAt: serverTimestamp(),
      });

      return {
        game: { ...current, nextRematchGameId: newGameId },
        rematchGame: rematchRoom,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `online_games/${params.gameId}`);
  }
}

export async function sendOnlineChatOrReaction(params: {
  game: OnlineGameRoom;
  actor: OnlineActor;
  kind: 'chat' | 'emoji';
  clientMsgId: string;
  text?: string;
  reactionId?: string;
}): Promise<boolean> {
  const { game, actor, kind, clientMsgId, text, reactionId } = params;
  const senderColor = resolveOnlinePlayerColor(game, actor.id);
  if (!senderColor) return false;

  const cleanId = clientMsgId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  const participants = [game.whiteUserId, game.blackUserId];
  const nowMs = Date.now();

  if (kind === 'chat') {
    const cleanText = sanitizeMatchChatText(text ?? '');
    if (!cleanText) return false;
    try {
      await setDoc(doc(db, 'online_games', game.id, 'chat', cleanId), {
        id: cleanId,
        participants,
        kind: 'chat',
        senderId: actor.id,
        senderName: clampName(actor.displayName),
        senderColor,
        text: cleanText,
        reactionId: '',
        emoji: '',
        createdAtMs: nowMs,
        createdAt: serverTimestamp(),
      });
      return true;
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.CREATE,
        `online_games/${game.id}/chat/${cleanId}`
      );
    }
  } else {
    const reaction = resolveReactionById(reactionId ?? '');
    if (!reaction) return false;
    try {
      await setDoc(doc(db, 'online_games', game.id, 'chat', cleanId), {
        id: cleanId,
        participants,
        kind: 'emoji',
        senderId: actor.id,
        senderName: clampName(actor.displayName),
        senderColor,
        text: reaction.emoji,
        reactionId: reaction.id,
        emoji: reaction.emoji,
        createdAtMs: nowMs,
        createdAt: serverTimestamp(),
      });
      return true;
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.CREATE,
        `online_games/${game.id}/chat/${cleanId}`
      );
    }
  }
}
