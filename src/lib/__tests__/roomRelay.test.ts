import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyLocalStorageLanAction,
  applyLocalStorageLanMove,
  getLocalStorageLanRoom,
  joinLocalStorageLanRoom,
  listLocalStorageLanHosts,
  removeLocalStorageLanRoom,
  saveLocalStorageLanHost,
  shouldAcceptIncomingMatchState,
  type StorageLike,
} from '../lan/roomRelay';
import {
  cancelLanHostSession,
  createLanHostSession,
  getLanHostSessionSnapshot,
  requestJoinLanHost,
} from '../server/lanStore';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
  };
}

test('lanStore requestedCode and getLanHostSessionSnapshot expose host & active match for polling fallback', () => {
  const hostId = 'lan-snap-host';
  const joinerId = 'lan-snap-joiner';

  const session = createLanHostSession({
    hostPlayerId: hostId,
    hostName: 'HostSnap',
    timeControlId: '10m',
    requestedCode: '7391',
  });
  assert.equal(session.code, '7391');

  const snap1 = getLanHostSessionSnapshot('7391');
  assert.ok(snap1);
  assert.equal(snap1.status, 'hosting');
  assert.equal(snap1.match, null);

  const joinRes = requestJoinLanHost({
    rawCode: '7391',
    joinerPlayerId: joinerId,
    joinerName: 'GuestSnap',
    instant: true,
  });
  assert.equal(joinRes.ok, true);

  const snap2 = getLanHostSessionSnapshot('7391');
  assert.ok(snap2);
  assert.equal(snap2.status, 'playing');
  assert.ok(snap2.match);
  assert.equal(snap2.match.whitePlayerId, hostId);
  assert.equal(snap2.match.blackPlayerId, joinerId);

  assert.equal(getLanHostSessionSnapshot('0000'), null);
  cancelLanHostSession('7391', hostId);
});

test('roomRelay handles localStorage room creation, joining validation, move sync, and game actions', () => {
  const storage = createMemoryStorage();
  const hostId = 'local-host-1';
  const guestId = 'local-guest-2';

  const saved = saveLocalStorageLanHost(
    {
      code: '4829',
      hostPeerId: hostId,
      hostName: 'Arif',
      timeControlId: '5m',
      nowMs: 1000,
    },
    storage
  );
  assert.equal(saved.code, '4829');
  assert.equal(saved.status, 'hosting');

  const listed = listLocalStorageLanHosts(guestId, storage, 1500);
  assert.deepEqual(
    listed.map((r) => r.code),
    ['4829']
  );
  assert.deepEqual(listLocalStorageLanHosts(hostId, storage, 1500), []);

  // Not found
  assert.deepEqual(
    joinLocalStorageLanRoom(
      { rawCode: '9999', joinerPeerId: guestId, joinerName: 'Nadia', nowMs: 1500 },
      storage
    ),
    { ok: false, code: 'NOT_FOUND' }
  );

  // Same session rejected
  assert.deepEqual(
    joinLocalStorageLanRoom(
      { rawCode: '4829', joinerPeerId: hostId, joinerName: 'Arif', nowMs: 1500 },
      storage
    ),
    { ok: false, code: 'SAME_SESSION' }
  );

  // Join succeeds
  const joined = joinLocalStorageLanRoom(
    { rawCode: '4829', joinerPeerId: guestId, joinerName: 'Nadia', nowMs: 2000 },
    storage
  );
  assert.equal(joined.ok, true);
  if (!joined.ok) return;

  assert.equal(joined.match.whitePlayerId, hostId);
  assert.equal(joined.match.blackPlayerId, guestId);
  assert.equal(joined.match.status, 'playing');

  // Second join rejected once started
  assert.deepEqual(
    joinLocalStorageLanRoom(
      { rawCode: '4829', joinerPeerId: 'other-peer', joinerName: 'Third', nowMs: 2100 },
      storage
    ),
    { ok: false, code: 'ALREADY_STARTED' }
  );

  // Fool's mate moves over localStorage relay
  const m1 = applyLocalStorageLanMove(
    { rawCode: '4829', playerId: hostId, from: 'f2', to: 'f3', nowMs: 3000 },
    storage
  );
  assert.equal(m1.ok, true);

  // Wrong turn fails
  const badTurn = applyLocalStorageLanMove(
    { rawCode: '4829', playerId: hostId, from: 'g2', to: 'g4', nowMs: 3500 },
    storage
  );
  assert.equal(badTurn.ok, false);

  const m2 = applyLocalStorageLanMove(
    { rawCode: '4829', playerId: guestId, from: 'e7', to: 'e5', nowMs: 4000 },
    storage
  );
  assert.equal(m2.ok, true);

  const m3 = applyLocalStorageLanMove(
    { rawCode: '4829', playerId: hostId, from: 'g2', to: 'g4', nowMs: 5000 },
    storage
  );
  assert.equal(m3.ok, true);

  const m4 = applyLocalStorageLanMove(
    { rawCode: '4829', playerId: guestId, from: 'd8', to: 'h4', nowMs: 6000 },
    storage
  );
  assert.equal(m4.ok, true);
  if (m4.ok) {
    assert.equal(m4.match.status, 'ended');
    assert.equal(m4.match.result, '0-1');
    assert.equal(m4.match.reason, 'checkmate');
    assert.equal(m4.match.moves.length, 4);
  }

  // Rematch request + accept swaps colors
  const req = applyLocalStorageLanAction(
    { rawCode: '4829', playerId: hostId, action: { type: 'rematch_request' }, nowMs: 7000 },
    storage
  );
  assert.equal(req.ok, true);

  const acc = applyLocalStorageLanAction(
    {
      rawCode: '4829',
      playerId: guestId,
      action: { type: 'rematch_response', accepted: true },
      nowMs: 8000,
    },
    storage
  );
  assert.equal(acc.ok, true);
  if (acc.ok) {
    assert.ok(acc.rematchMatch);
    assert.equal(acc.rematchMatch.whitePlayerId, guestId);
    assert.equal(acc.rematchMatch.blackPlayerId, hostId);
    assert.equal(getLocalStorageLanRoom('4829', storage, 8500)?.match?.id, acc.rematchMatch.id);
  }

  // Draw offer and resign flow on new room
  saveLocalStorageLanHost(
    { code: '5511', hostPeerId: hostId, hostName: 'Arif', timeControlId: '10m', nowMs: 9000 },
    storage
  );
  joinLocalStorageLanRoom(
    { rawCode: '5511', joinerPeerId: guestId, joinerName: 'Nadia', nowMs: 9100 },
    storage
  );
  const drawOffer = applyLocalStorageLanAction(
    { rawCode: '5511', playerId: hostId, action: { type: 'draw_offer' }, nowMs: 9200 },
    storage
  );
  assert.equal(drawOffer.ok, true);
  const drawAccept = applyLocalStorageLanAction(
    {
      rawCode: '5511',
      playerId: guestId,
      action: { type: 'draw_response', accepted: true },
      nowMs: 9300,
    },
    storage
  );
  assert.equal(drawAccept.ok, true);
  if (drawAccept.ok) {
    assert.equal(drawAccept.match.status, 'ended');
    assert.equal(drawAccept.match.result, '1/2-1/2');
    assert.equal(drawAccept.match.reason, 'draw_agreement');
  }

  removeLocalStorageLanRoom('5511', hostId, storage, 9350);
  assert.equal(getLocalStorageLanRoom('5511', storage, 9400), null);
});

test('shouldAcceptIncomingMatchState rejects stale polling snapshots while allowing newer state and ends', () => {
  const baseMatch = {
    id: 'm1',
    moves: [{} as never, {} as never],
    status: 'playing' as const,
    chatMessages: [],
    drawOfferFrom: null,
    rematchFrom: null,
    nextMatchId: undefined,
  };

  // Reject stale snapshot behind optimistic move
  assert.equal(
    shouldAcceptIncomingMatchState({
      currentMatchId: 'm1',
      currentMovesCount: 2,
      currentStatus: 'playing',
      currentChatCount: 0,
      currentHasDrawOffer: false,
      currentHasRematch: false,
      incomingMatch: { ...baseMatch, moves: [{} as never] },
      localColor: 'w',
      pendingOptimisticPly: 2,
      pendingOptimisticAgeMs: 500,
    }),
    false
  );

  // Reject identical snapshot with no chat/draw/rematch change (preserves smooth local clock)
  assert.equal(
    shouldAcceptIncomingMatchState({
      currentMatchId: 'm1',
      currentMovesCount: 2,
      currentStatus: 'playing',
      currentChatCount: 0,
      currentHasDrawOffer: false,
      currentHasRematch: false,
      incomingMatch: baseMatch,
      localColor: 'w',
    }),
    false
  );

  // Accept incoming move
  assert.equal(
    shouldAcceptIncomingMatchState({
      currentMatchId: 'm1',
      currentMovesCount: 2,
      currentStatus: 'playing',
      currentChatCount: 0,
      currentHasDrawOffer: false,
      currentHasRematch: false,
      incomingMatch: { ...baseMatch, moves: [{} as never, {} as never, {} as never] },
      localColor: 'w',
    }),
    true
  );

  // Accept end-of-game even if moves count equals current
  assert.equal(
    shouldAcceptIncomingMatchState({
      currentMatchId: 'm1',
      currentMovesCount: 2,
      currentStatus: 'playing',
      currentChatCount: 0,
      currentHasDrawOffer: false,
      currentHasRematch: false,
      incomingMatch: { ...baseMatch, status: 'ended' },
      localColor: 'w',
    }),
    true
  );

  // Accept incoming draw offer or chat
  assert.equal(
    shouldAcceptIncomingMatchState({
      currentMatchId: 'm1',
      currentMovesCount: 2,
      currentStatus: 'playing',
      currentChatCount: 0,
      currentHasDrawOffer: false,
      currentHasRematch: false,
      incomingMatch: { ...baseMatch, drawOfferFrom: 'b' },
      localColor: 'w',
    }),
    true
  );
});
