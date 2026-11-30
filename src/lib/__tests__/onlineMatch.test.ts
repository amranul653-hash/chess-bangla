import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import {
  applyOnlineAbortTransition,
  applyOnlineDrawTransition,
  applyOnlineMoveTransition,
  applyOnlineResignTransition,
  applyOnlineTimeoutTransition,
  buildOnlineInviteUrl,
  canAbortOnlineGame,
  computeLiveOnlineClocks,
  createInitialOnlineGameRoom,
  normalizeGuestPlayerId,
  onlineRoomToGameSummary,
  resolveOnlinePlayerColor,
  type OnlineGameRoom,
} from '../online/onlineMatchHelpers';

function makeMockOnlineRoom(overrides: Partial<OnlineGameRoom> = {}): OnlineGameRoom {
  return {
    id: 'room-123',
    whiteUserId: 'guest:abc123',
    blackUserId: 'guest:xyz789',
    whiteName: 'Player A',
    blackName: 'Player B',
    whiteRating: 1200,
    blackRating: 1200,
    timeControlId: '5m',
    rated: false,
    status: 'active',
    result: '*',
    reason: null,
    fen: new Chess().fen(),
    moves: [],
    whiteMs: 300_000,
    blackMs: 300_000,
    lastMoveAt: 1_000_000,
    drawOfferFrom: null,
    rematchFrom: null,
    chatMessages: [],
    createdAt: '2026-11-28T10:00:00.000Z',
    ...overrides,
  };
}

test('normalizeGuestPlayerId prevents double guest: prefixing', () => {
  assert.equal(normalizeGuestPlayerId('g-123456'), 'guest:g-123456');
  assert.equal(normalizeGuestPlayerId('guest:g-123456'), 'guest:g-123456');
  assert.equal(normalizeGuestPlayerId('   '), '');
});

test('resolveOnlinePlayerColor identifies white, black, and spectators accurately', () => {
  const room = makeMockOnlineRoom();
  assert.equal(resolveOnlinePlayerColor(room, 'guest:abc123'), 'w');
  assert.equal(resolveOnlinePlayerColor(room, 'guest:xyz789'), 'b');
  assert.equal(resolveOnlinePlayerColor(room, 'guest:other'), null);
});

test('computeLiveOnlineClocks keeps initial time before first move and ticks active side afterwards', () => {
  const preFirstMove = makeMockOnlineRoom({ lastMoveAt: 1_000_000 });
  const pre = computeLiveOnlineClocks(preFirstMove, 1_025_000);
  assert.equal(pre.whiteMs, 300_000);
  assert.equal(pre.blackMs, 300_000);
  assert.equal(pre.timedOutColor, null);

  // After White moves (1. e4), it is Black's turn
  const afterWhite = new Chess();
  afterWhite.move('e4');
  const activeBlackTurn = makeMockOnlineRoom({
    fen: afterWhite.fen(),
    moves: [
      {
        ply: 1,
        san: 'e4',
        from: 'e2',
        to: 'e4',
        color: 'w',
        piece: 'p',
        fenAfter: afterWhite.fen(),
        timestamp: 1_000_000,
      },
    ],
    lastMoveAt: 1_000_000,
  });

  const tick = computeLiveOnlineClocks(activeBlackTurn, 1_012_000);
  assert.equal(tick.whiteMs, 300_000);
  assert.equal(tick.blackMs, 288_000);
  assert.equal(tick.timedOutColor, null);

  const expired = computeLiveOnlineClocks(activeBlackTurn, 1_305_000);
  assert.equal(expired.blackMs, 0);
  assert.equal(expired.timedOutColor, 'b');
});

test('canAbortOnlineGame allows participants only within first two plies of active match', () => {
  const room = makeMockOnlineRoom({ moves: [] });
  assert.equal(canAbortOnlineGame(room, 'guest:abc123'), true);
  assert.equal(canAbortOnlineGame(room, 'guest:outsider'), false);

  const lateRoom = makeMockOnlineRoom({
    moves: [
      { ply: 1, san: 'e4', from: 'e2', to: 'e4', color: 'w', piece: 'p', fenAfter: '', timestamp: 1 },
      { ply: 2, san: 'e5', from: 'e7', to: 'e5', color: 'b', piece: 'p', fenAfter: '', timestamp: 2 },
      { ply: 3, san: 'Nf3', from: 'g1', to: 'f3', color: 'w', piece: 'n', fenAfter: '', timestamp: 3 },
    ],
  });
  assert.equal(canAbortOnlineGame(lateRoom, 'guest:abc123'), false);
});

test('buildOnlineInviteUrl creates clean shareable deep-link and onlineRoomToGameSummary converts completed match', () => {
  assert.equal(
    buildOnlineInviteUrl('https://chessbangla.example/', 'ab12cd'),
    'https://chessbangla.example/play?mode=online&invite=AB12CD'
  );

  const finished = makeMockOnlineRoom({
    status: 'completed',
    result: '1-0',
    reason: 'checkmate',
  });
  const summary = onlineRoomToGameSummary(finished, 'w');
  assert.equal(summary.id, 'online-room-123');
  assert.equal(summary.mode, 'online');
  assert.equal(summary.playerColor, 'w');
  assert.equal(summary.result, '1-0');
  assert.equal(summary.reason, 'checkmate');
});

test('createInitialOnlineGameRoom and applyOnlineMoveTransition validate turns, increment clocks, and detect checkmate', () => {
  const startMs = 1_000_000;
  let room = createInitialOnlineGameRoom({
    id: 'g-1',
    whiteUser: { id: 'uid_w', displayName: 'WhitePlayer', rating: 1200 },
    blackUser: { id: 'uid_b', displayName: 'BlackPlayer', rating: 1250 },
    timeControlId: '15_10',
    rated: true,
    nowMs: startMs,
  });
  assert.equal(room.whiteMs, 900_000);
  assert.equal(room.blackMs, 900_000);
  assert.equal(room.status, 'active');

  // Black cannot move on White's turn
  const wrongTurn = applyOnlineMoveTransition(room, {
    actorId: 'uid_b',
    from: 'e7',
    to: 'e5',
    nowMs: startMs + 1000,
  });
  assert.equal(wrongTurn.ok, false);

  // Fool's mate sequence
  const m1 = applyOnlineMoveTransition(room, {
    actorId: 'uid_w',
    from: 'f2',
    to: 'f3',
    nowMs: startMs + 2000,
  });
  assert.equal(m1.ok, true);
  if (!m1.ok) return;
  room = m1.game;

  const m2 = applyOnlineMoveTransition(room, {
    actorId: 'uid_b',
    from: 'e7',
    to: 'e5',
    nowMs: startMs + 5000,
  });
  assert.equal(m2.ok, true);
  if (!m2.ok) return;
  room = m2.game;
  // Black spent 3s and gets +10s increment (15|10) -> 900_000 - 3000 + 10_000 = 907_000
  assert.equal(room.blackMs, 907_000);

  const m3 = applyOnlineMoveTransition(room, {
    actorId: 'uid_w',
    from: 'g2',
    to: 'g4',
    nowMs: startMs + 7000,
  });
  assert.equal(m3.ok, true);
  if (!m3.ok) return;
  room = m3.game;

  const m4 = applyOnlineMoveTransition(room, {
    actorId: 'uid_b',
    from: 'd8',
    to: 'h4',
    nowMs: startMs + 9000,
  });
  assert.equal(m4.ok, true);
  if (!m4.ok) return;
  assert.equal(m4.game.status, 'completed');
  assert.equal(m4.game.result, '0-1');
  assert.equal(m4.game.reason, 'checkmate');
  assert.ok(m4.game.blackRating > 1250);
  assert.ok(m4.game.whiteRating < 1200);
});

test('applyOnlineDrawTransition, applyOnlineResignTransition, applyOnlineAbortTransition, and applyOnlineTimeoutTransition handle endgames cleanly', () => {
  const base = createInitialOnlineGameRoom({
    id: 'g-2',
    whiteUser: { id: 'uid_w', displayName: 'W', rating: 1200 },
    blackUser: { id: 'uid_b', displayName: 'B', rating: 1200 },
    timeControlId: '3m',
    rated: false,
    nowMs: 500_000,
  });

  // Abort allowed at ply 0
  const aborted = applyOnlineAbortTransition(base, 'uid_w');
  assert.equal(aborted.ok, true);
  if (aborted.ok) {
    assert.equal(aborted.game.status, 'abandoned');
    assert.equal(aborted.game.reason, 'aborted');
  }

  // Draw offer -> accept
  const offered = applyOnlineDrawTransition(base, 'uid_w', 'offer');
  assert.equal(offered.ok, true);
  if (!offered.ok) return;
  assert.equal(offered.game.drawOfferFrom, 'w');

  // Offering player cannot accept own offer
  const selfAccept = applyOnlineDrawTransition(offered.game, 'uid_w', 'accept');
  assert.equal(selfAccept.ok, false);

  const accepted = applyOnlineDrawTransition(offered.game, 'uid_b', 'accept');
  assert.equal(accepted.ok, true);
  if (accepted.ok) {
    assert.equal(accepted.game.status, 'completed');
    assert.equal(accepted.game.result, '1/2-1/2');
    assert.equal(accepted.game.reason, 'draw_agreement');
  }

  // Resignation
  const resigned = applyOnlineResignTransition(base, 'uid_w');
  assert.equal(resigned.ok, true);
  if (resigned.ok) {
    assert.equal(resigned.game.status, 'completed');
    assert.equal(resigned.game.result, '0-1');
    assert.equal(resigned.game.reason, 'resignation');
  }

  // Timeout after first move
  const m1 = applyOnlineMoveTransition(base, {
    actorId: 'uid_w',
    from: 'e2',
    to: 'e4',
    nowMs: 501_000,
  });
  assert.equal(m1.ok, true);
  if (!m1.ok) return;
  const timedOut = applyOnlineTimeoutTransition(m1.game, 501_000 + 200_000);
  assert.ok(timedOut);
  assert.equal(timedOut.status, 'completed');
  assert.equal(timedOut.result, '1-0');
  assert.equal(timedOut.reason, 'timeout');
  assert.equal(timedOut.blackMs, 0);
});
