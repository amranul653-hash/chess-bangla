import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import {
  buildOnlineInviteUrl,
  canAbortOnlineGame,
  computeLiveOnlineClocks,
  normalizeGuestPlayerId,
  onlineRoomToGameSummary,
  resolveOnlinePlayerColor,
} from '../online/onlineMatchHelpers';
import type { OnlineGameRoom } from '../server/onlineStore';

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
