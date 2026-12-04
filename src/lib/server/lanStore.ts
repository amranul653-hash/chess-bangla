import crypto from 'crypto';
import os from 'os';
import { Chess, type Square } from 'chess.js';
import type {
  GameResult,
  GameResultReason,
  MoveRecord,
  PlayerColor,
  TimeControlId,
} from '../../types/chess';
import { TIME_CONTROLS } from '../chess/clock';
import { tryMakeMove } from '../chess/rules';
import {
  appendChatMessageIdempotent,
  createSystemChatMessage,
  resolveReactionById,
  sanitizeMatchChatText,
  type MatchChatMessage,
} from '../chat/matchChat';
import {
  generateFourDigitRoomCode,
  normalizeLanHostCode,
  resolveHostJoinColors,
  type DiscoverableLanHost,
  type LanHostStatus,
  type LanPendingJoiner,
} from '../lan/localHostHelpers';

export interface LanWebRtcSignalMessage {
  kind: 'offer' | 'answer' | 'ice';
  senderId: string;
  payload: unknown;
  ts: number;
}

export interface LanHostSession {
  code: string;
  hostPlayerId: string;
  hostName: string;
  timeControlId: TimeControlId;
  status: LanHostStatus;
  pendingJoiner: LanPendingJoiner | null;
  matchId: string | null;
  offerSignal?: LanWebRtcSignalMessage | null;
  answerSignal?: LanWebRtcSignalMessage | null;
  createdAt: number;
  updatedAt: number;
}

export interface LanMatchRoom {
  id: string;
  hostCode: string;
  whitePlayerId: string;
  blackPlayerId: string;
  whiteName: string;
  blackName: string;
  timeControlId: TimeControlId;
  status: 'playing' | 'ended';
  result: GameResult;
  reason: GameResultReason | null;
  fen: string;
  moves: MoveRecord[];
  lastMove: { from: Square; to: Square } | null;
  whiteMs: number | null;
  blackMs: number | null;
  lastMoveAt: number;
  drawOfferFrom: PlayerColor | null;
  rematchFrom: PlayerColor | null;
  nextMatchId?: string;
  chatMessages: MatchChatMessage[];
  createdAt: number;
}

export type LanSocketEvent =
  | { type: 'lan_hosts_updated'; hosts: DiscoverableLanHost[]; localIps: string[] }
  | { type: 'lan_join_request'; code: string; joiner: LanPendingJoiner }
  | { type: 'lan_join_declined'; code: string; joinerPlayerId: string }
  | { type: 'lan_host_cancelled'; code: string }
  | { type: 'lan_match_started'; code: string; match: LanMatchRoom }
  | { type: 'lan_match_state'; match: LanMatchRoom }
  | { type: 'lan_webrtc_signal'; code: string; signal: LanWebRtcSignalMessage };

export const lanHosts = new Map<string, LanHostSession>();
export const lanMatches = new Map<string, LanMatchRoom>();

const lanHostListSubscribers = new Set<(event: LanSocketEvent) => void>();
const lanHostRoomSubscribers = new Map<string, Set<(event: LanSocketEvent) => void>>();
const lanMatchSubscribers = new Map<string, Set<(event: LanSocketEvent) => void>>();

export function getLocalLanIpv4Addresses(): string[] {
  const nets = os.networkInterfaces();
  const ips: string[] = [];
  for (const ifaceList of Object.values(nets)) {
    if (!ifaceList) continue;
    for (const info of ifaceList) {
      if (
        info.family === 'IPv4' &&
        !info.internal &&
        info.address &&
        !info.address.startsWith('169.254.')
      ) {
        ips.push(info.address);
      }
    }
  }
  return Array.from(new Set(ips));
}

export function buildLocalUrlsForCode(code: string, port = 3000): string[] {
  return getLocalLanIpv4Addresses().map((ip) => `http://${ip}:${port}/play?mode=lan&host=${code}`);
}

export function toDiscoverableLanHost(session: LanHostSession, port = 3000): DiscoverableLanHost {
  return {
    code: session.code,
    hostPlayerId: session.hostPlayerId,
    hostName: session.hostName,
    timeControlId: session.timeControlId,
    status: session.status,
    createdAt: session.createdAt,
    localUrls: buildLocalUrlsForCode(session.code, port),
  };
}

export function pruneStaleLanSessions(nowMs = Date.now()): void {
  const maxAgeMs = 30 * 60 * 1000;
  let changed = false;
  for (const [code, session] of lanHosts.entries()) {
    if (session.status !== 'playing' && nowMs - session.updatedAt > maxAgeMs) {
      lanHosts.delete(code);
      changed = true;
    }
  }
  if (changed) {
    broadcastLanHostsUpdated();
  }
}

export function getDiscoverableLanHostsSnapshot(port = 3000): {
  hosts: DiscoverableLanHost[];
  localIps: string[];
} {
  pruneStaleLanSessions();
  const hosts = Array.from(lanHosts.values())
    .filter((s) => s.status === 'hosting')
    .sort((a, b) => b.createdAt - a.createdAt)
    .map((s) => toDiscoverableLanHost(s, port));
  return {
    hosts,
    localIps: getLocalLanIpv4Addresses(),
  };
}

export function subscribeLanHostList(cb: (event: LanSocketEvent) => void): () => void {
  lanHostListSubscribers.add(cb);
  return () => {
    lanHostListSubscribers.delete(cb);
  };
}

export function subscribeLanHostRoom(code: string, cb: (event: LanSocketEvent) => void): () => void {
  const norm = normalizeLanHostCode(code);
  let set = lanHostRoomSubscribers.get(norm);
  if (!set) {
    set = new Set();
    lanHostRoomSubscribers.set(norm, set);
  }
  set.add(cb);
  return () => {
    set?.delete(cb);
    if (set && set.size === 0) {
      lanHostRoomSubscribers.delete(norm);
    }
  };
}

export function subscribeLanMatch(matchId: string, cb: (event: LanSocketEvent) => void): () => void {
  let set = lanMatchSubscribers.get(matchId);
  if (!set) {
    set = new Set();
    lanMatchSubscribers.set(matchId, set);
  }
  set.add(cb);
  return () => {
    set?.delete(cb);
    if (set && set.size === 0) {
      lanMatchSubscribers.delete(matchId);
    }
  };
}

export function broadcastLanHostsUpdated(): void {
  const snapshot = getDiscoverableLanHostsSnapshot();
  const event: LanSocketEvent = {
    type: 'lan_hosts_updated',
    hosts: snapshot.hosts,
    localIps: snapshot.localIps,
  };
  for (const cb of lanHostListSubscribers) {
    try {
      cb(event);
    } catch {
      // ignore closed subscriber
    }
  }
}

export function broadcastToLanHostRoom(code: string, event: LanSocketEvent): void {
  const subs = lanHostRoomSubscribers.get(normalizeLanHostCode(code));
  if (!subs) return;
  for (const cb of subs) {
    try {
      cb(event);
    } catch {
      // ignore closed subscriber
    }
  }
}

export function broadcastLanMatchState(match: LanMatchRoom): void {
  const subs = lanMatchSubscribers.get(match.id);
  if (!subs) return;
  const event: LanSocketEvent = { type: 'lan_match_state', match };
  for (const cb of subs) {
    try {
      cb(event);
    } catch {
      // ignore closed subscriber
    }
  }
}

export function getLanHostSessionSnapshot(
  rawCode: string,
  port = 3000
): {
  host: DiscoverableLanHost;
  status: LanHostStatus;
  pendingJoiner: LanPendingJoiner | null;
  match: LanMatchRoom | null;
} | null {
  const code = normalizeLanHostCode(rawCode);
  const session = code ? lanHosts.get(code) : undefined;
  if (!session) return null;
  const match = session.matchId ? lanMatches.get(session.matchId) ?? null : null;
  return {
    host: toDiscoverableLanHost(session, port),
    status: session.status,
    pendingJoiner: session.pendingJoiner,
    match,
  };
}

function generateUniqueHostCode(requestedCode?: string): string {
  if (requestedCode && /^\d{4}$/.test(requestedCode) && !lanHosts.has(requestedCode)) {
    return requestedCode;
  }
  for (let i = 0; i < 40; i += 1) {
    const candidate = generateFourDigitRoomCode();
    if (!lanHosts.has(candidate)) return candidate;
  }
  for (let num = 1000; num <= 9999; num += 1) {
    const candidate = String(num);
    if (!lanHosts.has(candidate)) return candidate;
  }
  return generateFourDigitRoomCode();
}

export function createLanHostSession(params: {
  hostPlayerId: string;
  hostName: string;
  timeControlId: TimeControlId;
  requestedCode?: string;
}): LanHostSession {
  // Clean up any prior idle host owned by this same playerId
  for (const [existingCode, existing] of lanHosts.entries()) {
    if (existing.hostPlayerId === params.hostPlayerId && existing.status !== 'playing') {
      lanHosts.delete(existingCode);
      broadcastToLanHostRoom(existingCode, { type: 'lan_host_cancelled', code: existingCode });
    }
  }

  const code = generateUniqueHostCode(params.requestedCode);
  const now = Date.now();
  const session: LanHostSession = {
    code,
    hostPlayerId: params.hostPlayerId,
    hostName: params.hostName.trim().slice(0, 20) || 'Player 1',
    timeControlId: params.timeControlId,
    status: 'hosting',
    pendingJoiner: null,
    matchId: null,
    offerSignal: null,
    answerSignal: null,
    createdAt: now,
    updatedAt: now,
  };
  lanHosts.set(code, session);
  broadcastLanHostsUpdated();
  return session;
}

function createAndActivateLanMatch(
  session: LanHostSession,
  joiner: LanPendingJoiner
): LanMatchRoom {
  // Host is White ('w') and Joining Player is Black ('b')
  resolveHostJoinColors();
  const tc = TIME_CONTROLS[session.timeControlId] ?? TIME_CONTROLS['10m'];
  const now = Date.now();
  const match: LanMatchRoom = {
    id: `lan-${crypto.randomUUID()}`,
    hostCode: session.code,
    whitePlayerId: session.hostPlayerId,
    blackPlayerId: joiner.playerId,
    whiteName: session.hostName,
    blackName: joiner.playerName,
    timeControlId: tc.id,
    status: 'playing',
    result: '*',
    reason: null,
    fen: new Chess().fen(),
    moves: [],
    lastMove: null,
    whiteMs: tc.initialMs,
    blackMs: tc.initialMs,
    lastMoveAt: now,
    drawOfferFrom: null,
    rematchFrom: null,
    chatMessages: [
      createSystemChatMessage('player_joined', {
        whiteName: session.hostName,
        blackName: joiner.playerName,
      }),
    ],
    createdAt: now,
  };

  lanMatches.set(match.id, match);
  session.status = 'playing';
  session.matchId = match.id;
  session.pendingJoiner = null;
  session.updatedAt = now;

  broadcastToLanHostRoom(session.code, {
    type: 'lan_match_started',
    code: session.code,
    match,
  });
  broadcastLanHostsUpdated();
  return match;
}

export function requestJoinLanHost(params: {
  rawCode: string;
  joinerPlayerId: string;
  joinerName: string;
  instant?: boolean;
}):
  | { ok: true; session: LanHostSession; instant?: boolean; match?: LanMatchRoom }
  | { ok: false; statusCode: number; error: string } {
  const code = normalizeLanHostCode(params.rawCode);
  const session = code ? lanHosts.get(code) : undefined;
  if (!session) {
    return { ok: false, statusCode: 404, error: 'Host match not found' };
  }
  if (session.hostPlayerId === params.joinerPlayerId) {
    return { ok: false, statusCode: 400, error: 'Cannot join your own hosted match from the same session' };
  }
  if (session.status === 'playing' || session.status === 'ended') {
    return { ok: false, statusCode: 409, error: 'This hosted match is already in progress' };
  }
  if (
    session.status === 'pending_approval' &&
    session.pendingJoiner &&
    session.pendingJoiner.playerId !== params.joinerPlayerId
  ) {
    return { ok: false, statusCode: 409, error: 'Host is already reviewing another join request' };
  }

  const joiner: LanPendingJoiner = {
    playerId: params.joinerPlayerId,
    playerName: params.joinerName.trim().slice(0, 20) || 'Player 2',
    requestedAt: Date.now(),
  };

  if (params.instant) {
    const match = createAndActivateLanMatch(session, joiner);
    return { ok: true, session, instant: true, match };
  }

  session.status = 'pending_approval';
  session.pendingJoiner = joiner;
  session.updatedAt = Date.now();

  broadcastLanHostsUpdated();
  broadcastToLanHostRoom(code, { type: 'lan_join_request', code, joiner });
  return { ok: true, session };
}

export function relayLanWebRtcSignal(params: {
  rawCode: string;
  senderId: string;
  kind: 'offer' | 'answer' | 'ice';
  payload: unknown;
}):
  | { ok: true; session: LanHostSession; signal: LanWebRtcSignalMessage }
  | { ok: false; statusCode: number; error: string } {
  const code = normalizeLanHostCode(params.rawCode);
  const session = code ? lanHosts.get(code) : undefined;
  if (!session) {
    return { ok: false, statusCode: 404, error: 'Host match not found' };
  }
  const signal: LanWebRtcSignalMessage = {
    kind: params.kind,
    senderId: params.senderId,
    payload: params.payload,
    ts: Date.now(),
  };
  if (params.kind === 'offer') {
    session.offerSignal = signal;
  } else if (params.kind === 'answer') {
    session.answerSignal = signal;
  }
  session.updatedAt = signal.ts;
  broadcastToLanHostRoom(code, { type: 'lan_webrtc_signal', code, signal });
  return { ok: true, session, signal };
}

export function respondToLanJoinRequest(params: {
  rawCode: string;
  hostPlayerId: string;
  accepted: boolean;
}):
  | { ok: true; accepted: true; session: LanHostSession; match: LanMatchRoom }
  | { ok: true; accepted: false; session: LanHostSession }
  | { ok: false; statusCode: number; error: string } {
  const code = normalizeLanHostCode(params.rawCode);
  const session = code ? lanHosts.get(code) : undefined;
  if (!session) {
    return { ok: false, statusCode: 404, error: 'Host match not found' };
  }
  if (session.hostPlayerId !== params.hostPlayerId) {
    return { ok: false, statusCode: 403, error: 'Only the host can respond to join requests' };
  }
  if (!session.pendingJoiner) {
    return { ok: false, statusCode: 400, error: 'No pending join request to respond to' };
  }

  const joiner = session.pendingJoiner;

  if (!params.accepted) {
    session.status = 'hosting';
    session.pendingJoiner = null;
    session.updatedAt = Date.now();
    broadcastToLanHostRoom(code, {
      type: 'lan_join_declined',
      code,
      joinerPlayerId: joiner.playerId,
    });
    broadcastLanHostsUpdated();
    return { ok: true, accepted: false, session };
  }

  const match = createAndActivateLanMatch(session, joiner);
  return { ok: true, accepted: true, session, match };
}

export function cancelLanHostSession(rawCode: string, actorPlayerId: string): boolean {
  const code = normalizeLanHostCode(rawCode);
  const session = code ? lanHosts.get(code) : undefined;
  if (!session || session.hostPlayerId !== actorPlayerId) return false;
  lanHosts.delete(code);
  broadcastToLanHostRoom(code, { type: 'lan_host_cancelled', code });
  broadcastLanHostsUpdated();
  return true;
}

export function computeLiveLanMatchClocks(match: LanMatchRoom, nowMs = Date.now()) {
  if (match.timeControlId === 'unlimited' || match.whiteMs === null || match.blackMs === null) {
    return {
      whiteMs: null,
      blackMs: null,
      activeColor: new Chess(match.fen).turn() as PlayerColor,
      timedOutColor: null as PlayerColor | null,
    };
  }
  const activeColor = new Chess(match.fen).turn() as PlayerColor;
  if (match.status !== 'playing' || match.moves.length < 1) {
    return {
      whiteMs: match.whiteMs,
      blackMs: match.blackMs,
      activeColor,
      timedOutColor: null as PlayerColor | null,
    };
  }
  const elapsed = Math.max(0, nowMs - match.lastMoveAt);
  const whiteMs = activeColor === 'w' ? Math.max(0, match.whiteMs - elapsed) : match.whiteMs;
  const blackMs = activeColor === 'b' ? Math.max(0, match.blackMs - elapsed) : match.blackMs;
  const timedOutColor: PlayerColor | null =
    whiteMs === 0 ? 'w' : blackMs === 0 ? 'b' : null;
  return { whiteMs, blackMs, activeColor, timedOutColor };
}

export function finalizeLanMatch(
  match: LanMatchRoom,
  result: Exclude<GameResult, '*'>,
  reason: GameResultReason
): LanMatchRoom {
  if (match.status === 'ended') return match;
  match.status = 'ended';
  match.result = result;
  match.reason = reason;
  match.drawOfferFrom = null;
  match.chatMessages = appendChatMessageIdempotent(
    match.chatMessages,
    createSystemChatMessage('match_ended', { result, reason })
  );
  const hostSession = lanHosts.get(match.hostCode);
  if (hostSession && hostSession.matchId === match.id) {
    hostSession.status = 'ended';
    hostSession.updatedAt = Date.now();
  }
  broadcastLanMatchState(match);
  return match;
}

export function applyLanMatchMove(params: {
  matchId: string;
  playerId: string;
  from: Square;
  to: Square;
  promotion?: 'q' | 'r' | 'b' | 'n';
}):
  | { ok: true; match: LanMatchRoom }
  | { ok: false; statusCode: number; error: string } {
  const match = lanMatches.get(params.matchId);
  if (!match) return { ok: false, statusCode: 404, error: 'LAN match not found' };
  if (match.status !== 'playing') return { ok: false, statusCode: 400, error: 'Match already ended' };

  const chess = new Chess(match.fen);
  const turn = chess.turn();
  const isWhite = match.whitePlayerId === params.playerId;
  const isBlack = match.blackPlayerId === params.playerId;
  if (!isWhite && !isBlack) {
    return { ok: false, statusCode: 403, error: 'Not a participant in this LAN match' };
  }
  if ((turn === 'w' && !isWhite) || (turn === 'b' && !isBlack)) {
    return { ok: false, statusCode: 409, error: 'Not your turn' };
  }

  const now = Date.now();
  const tc = TIME_CONTROLS[match.timeControlId] ?? TIME_CONTROLS['10m'];
  if (match.moves.length >= 1 && match.timeControlId !== 'unlimited') {
    const elapsed = Math.max(0, now - match.lastMoveAt);
    if (turn === 'w' && match.whiteMs !== null) {
      match.whiteMs = Math.max(0, match.whiteMs - elapsed);
      if (match.whiteMs === 0) {
        return { ok: true, match: finalizeLanMatch(match, '0-1', 'timeout') };
      }
      match.whiteMs += tc.incrementMs;
    } else if (turn === 'b' && match.blackMs !== null) {
      match.blackMs = Math.max(0, match.blackMs - elapsed);
      if (match.blackMs === 0) {
        return { ok: true, match: finalizeLanMatch(match, '1-0', 'timeout') };
      }
      match.blackMs += tc.incrementMs;
    }
  }

  const outcome = tryMakeMove(
    match.fen,
    params.from,
    params.to,
    params.promotion,
    match.moves.length + 1
  );
  if (!outcome.valid || !outcome.record) {
    return { ok: false, statusCode: 400, error: 'Illegal move' };
  }

  match.fen = outcome.nextFen;
  match.moves.push(outcome.record);
  match.lastMove = { from: params.from, to: params.to };
  match.lastMoveAt = now;
  match.drawOfferFrom = null;

  if (!outcome.status.isGameOver && outcome.status.inCheck) {
    match.chatMessages = appendChatMessageIdempotent(
      match.chatMessages,
      createSystemChatMessage('check', { checkTurn: outcome.status.turn })
    );
  }

  if (outcome.status.isGameOver && outcome.status.result !== '*' && outcome.status.reason) {
    finalizeLanMatch(match, outcome.status.result, outcome.status.reason);
    return { ok: true, match };
  }

  broadcastLanMatchState(match);
  return { ok: true, match };
}

export function handleLanMatchAction(params: {
  matchId: string;
  playerId: string;
  action:
    | { type: 'resign' }
    | { type: 'abort' }
    | { type: 'draw_offer' }
    | { type: 'draw_response'; accepted: boolean }
    | { type: 'rematch_request' }
    | { type: 'rematch_response'; accepted: boolean }
    | { type: 'chat'; id: string; text: string }
    | { type: 'emoji'; id: string; reactionId: string };
}):
  | { ok: true; match: LanMatchRoom; rematchMatch?: LanMatchRoom }
  | { ok: false; statusCode: number; error: string } {
  const match = lanMatches.get(params.matchId);
  if (!match) return { ok: false, statusCode: 404, error: 'LAN match not found' };

  const color: PlayerColor | null =
    match.whitePlayerId === params.playerId
      ? 'w'
      : match.blackPlayerId === params.playerId
      ? 'b'
      : null;
  if (!color) return { ok: false, statusCode: 403, error: 'Not a participant' };

  const senderName = color === 'w' ? match.whiteName : match.blackName;
  const act = params.action;

  switch (act.type) {
    case 'chat': {
      const clean = sanitizeMatchChatText(act.text);
      if (!clean) return { ok: false, statusCode: 400, error: 'Empty chat message' };
      match.chatMessages = appendChatMessageIdempotent(match.chatMessages, {
        id: act.id || `lan-chat-${Date.now()}`,
        kind: 'chat',
        senderId: params.playerId,
        senderName,
        senderColor: color,
        text: clean,
        createdAt: Date.now(),
      });
      broadcastLanMatchState(match);
      return { ok: true, match };
    }
    case 'emoji': {
      const reaction = resolveReactionById(act.reactionId);
      if (!reaction) return { ok: false, statusCode: 400, error: 'Unknown reaction' };
      match.chatMessages = appendChatMessageIdempotent(match.chatMessages, {
        id: act.id || `lan-emoji-${Date.now()}`,
        kind: 'emoji',
        senderId: params.playerId,
        senderName,
        senderColor: color,
        text: reaction.labelEn,
        emoji: reaction.emoji,
        reactionId: reaction.id,
        createdAt: Date.now(),
      });
      broadcastLanMatchState(match);
      return { ok: true, match };
    }
    case 'resign': {
      if (match.status !== 'playing') return { ok: false, statusCode: 400, error: 'Match ended' };
      const winner: Exclude<GameResult, '*'> = color === 'w' ? '0-1' : '1-0';
      return { ok: true, match: finalizeLanMatch(match, winner, 'resignation') };
    }
    case 'abort': {
      if (match.status !== 'playing' || match.moves.length > 2) {
        return { ok: false, statusCode: 400, error: 'Cannot abort after 2 moves' };
      }
      return { ok: true, match: finalizeLanMatch(match, '1/2-1/2', 'aborted') };
    }
    case 'draw_offer': {
      if (match.status !== 'playing') return { ok: false, statusCode: 400, error: 'Match ended' };
      match.drawOfferFrom = color;
      broadcastLanMatchState(match);
      return { ok: true, match };
    }
    case 'draw_response': {
      if (match.status !== 'playing') return { ok: false, statusCode: 400, error: 'Match ended' };
      if (!match.drawOfferFrom || match.drawOfferFrom === color) {
        return { ok: false, statusCode: 400, error: 'No incoming draw offer' };
      }
      if (act.accepted) {
        return { ok: true, match: finalizeLanMatch(match, '1/2-1/2', 'draw_agreement') };
      }
      match.drawOfferFrom = null;
      broadcastLanMatchState(match);
      return { ok: true, match };
    }
    case 'rematch_request': {
      if (match.status !== 'ended') return { ok: false, statusCode: 400, error: 'Match still playing' };
      match.rematchFrom = color;
      broadcastLanMatchState(match);
      return { ok: true, match };
    }
    case 'rematch_response': {
      if (match.status !== 'ended') return { ok: false, statusCode: 400, error: 'Match still playing' };
      if (!match.rematchFrom || match.rematchFrom === color) {
        return { ok: false, statusCode: 400, error: 'No incoming rematch request' };
      }
      if (!act.accepted) {
        match.rematchFrom = null;
        broadcastLanMatchState(match);
        return { ok: true, match };
      }
      const tc = TIME_CONTROLS[match.timeControlId] ?? TIME_CONTROLS['10m'];
      const now = Date.now();
      const nextMatch: LanMatchRoom = {
        id: `lan-${crypto.randomUUID()}`,
        hostCode: match.hostCode,
        whitePlayerId: match.blackPlayerId,
        blackPlayerId: match.whitePlayerId,
        whiteName: match.blackName,
        blackName: match.whiteName,
        timeControlId: tc.id,
        status: 'playing',
        result: '*',
        reason: null,
        fen: new Chess().fen(),
        moves: [],
        lastMove: null,
        whiteMs: tc.initialMs,
        blackMs: tc.initialMs,
        lastMoveAt: now,
        drawOfferFrom: null,
        rematchFrom: null,
        chatMessages: [
          createSystemChatMessage('player_joined', {
            whiteName: match.blackName,
            blackName: match.whiteName,
          }),
        ],
        createdAt: now,
      };
      lanMatches.set(nextMatch.id, nextMatch);
      match.nextMatchId = nextMatch.id;
      broadcastLanMatchState(match);
      return { ok: true, match, rematchMatch: nextMatch };
    }
  }
}

export function sweepExpiredLanMatchClocks(nowMs = Date.now()): void {
  for (const match of lanMatches.values()) {
    if (match.status !== 'playing' || match.moves.length < 1) continue;
    const { timedOutColor } = computeLiveLanMatchClocks(match, nowMs);
    if (timedOutColor) {
      if (timedOutColor === 'w') {
        match.whiteMs = 0;
        finalizeLanMatch(match, '0-1', 'timeout');
      } else {
        match.blackMs = 0;
        finalizeLanMatch(match, '1-0', 'timeout');
      }
    }
  }
}
