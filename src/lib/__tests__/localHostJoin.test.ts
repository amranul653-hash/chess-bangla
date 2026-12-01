import test from 'node:test';
import assert from 'node:assert/strict';
import {
  filterDiscoverableLanHosts,
  formatHostJoinConfirmationText,
  normalizeLanHostCode,
  parseJoinHostTarget,
  resolveHostJoinColors,
  type DiscoverableLanHost,
} from '../lan/localHostHelpers';

test('normalizeLanHostCode strips CB- prefix and normalizes uppercase alphanumeric codes', () => {
  assert.equal(normalizeLanHostCode('cb-4821'), '4821');
  assert.equal(normalizeLanHostCode('  CB 9a2b '), '9A2B');
  assert.equal(normalizeLanHostCode('4821'), '4821');
  assert.equal(normalizeLanHostCode('ab'), '');
});

test('parseJoinHostTarget handles host codes, local IPs, host:port, and full share URLs', () => {
  assert.deepEqual(parseJoinHostTarget(''), { kind: 'empty' });
  assert.deepEqual(parseJoinHostTarget('4821'), { kind: 'code', code: '4821' });
  assert.deepEqual(parseJoinHostTarget('CB-7F3A'), { kind: 'code', code: '7F3A' });

  assert.deepEqual(parseJoinHostTarget('192.168.43.1'), {
    kind: 'ip',
    origin: 'http://192.168.43.1:3000',
    code: null,
  });

  assert.deepEqual(parseJoinHostTarget('192.168.1.42:3000/4821'), {
    kind: 'ip',
    origin: 'http://192.168.1.42:3000',
    code: '4821',
  });

  assert.deepEqual(
    parseJoinHostTarget('http://192.168.43.1:3000/play?mode=lan&host=CB-8812'),
    {
      kind: 'ip',
      origin: 'http://192.168.43.1:3000',
      code: '8812',
    }
  );

  assert.deepEqual(parseJoinHostTarget('999.999.1.1'), { kind: 'invalid' });
});

test('filterDiscoverableLanHosts excludes own host room and non-hosting rooms and sorts newest first', () => {
  const hosts: DiscoverableLanHost[] = [
    {
      code: '1111',
      hostPlayerId: 'peer-self',
      hostName: 'Self Host',
      timeControlId: '10m',
      status: 'hosting',
      createdAt: 500,
      localUrls: [],
    },
    {
      code: '2222',
      hostPlayerId: 'peer-old',
      hostName: 'Friend A',
      timeControlId: '5m',
      status: 'hosting',
      createdAt: 200,
      localUrls: [],
    },
    {
      code: '3333',
      hostPlayerId: 'peer-busy',
      hostName: 'Friend B',
      timeControlId: '10m',
      status: 'playing',
      createdAt: 900,
      localUrls: [],
    },
    {
      code: '4444',
      hostPlayerId: 'peer-new',
      hostName: 'Friend C',
      timeControlId: '3m',
      status: 'hosting',
      createdAt: 800,
      localUrls: [],
    },
  ];

  const visible = filterDiscoverableLanHosts(hosts, 'peer-self');
  assert.deepEqual(
    visible.map((h) => h.code),
    ['4444', '2222']
  );
});

test('formatHostJoinConfirmationText and resolveHostJoinColors match Host=White, Joiner=Black spec', () => {
  assert.equal(
    formatHostJoinConfirmationText('Tanvir', 'en'),
    'Tanvir wants to join your match. Accept?'
  );
  assert.equal(
    formatHostJoinConfirmationText('তানভীর', 'bn'),
    'তানভীর আপনার ম্যাচে যোগ দিতে চাচ্ছে। গ্রহণ করবেন?'
  );

  const colors = resolveHostJoinColors();
  assert.equal(colors.hostColor, 'w');
  assert.equal(colors.joinerColor, 'b');
});

import {
  applyLanMatchMove,
  cancelLanHostSession,
  createLanHostSession,
  getDiscoverableLanHostsSnapshot,
  relayLanWebRtcSignal,
  requestJoinLanHost,
  respondToLanJoinRequest,
} from '../server/lanStore';

test('lanStore full Host & Join workflow enforces approval modal, Host=White, Joiner=Black, and legal moves', () => {
  const hostId = 'lan-peer-host-test';
  const joinerId = 'lan-peer-joiner-test';

  const session = createLanHostSession({
    hostPlayerId: hostId,
    hostName: 'Amranul',
    timeControlId: '10m',
  });
  assert.equal(session.status, 'hosting');

  const snapshotBefore = getDiscoverableLanHostsSnapshot();
  assert.ok(snapshotBefore.hosts.some((h) => h.code === session.code));

  // Joiner sends request
  const req1 = requestJoinLanHost({
    rawCode: session.code,
    joinerPlayerId: joinerId,
    joinerName: 'Tanvir',
  });
  assert.equal(req1.ok, true);
  if (req1.ok) {
    assert.equal(req1.session.status, 'pending_approval');
    assert.equal(req1.session.pendingJoiner?.playerName, 'Tanvir');
  }

  // Host declines first request -> room returns to hosting
  const declined = respondToLanJoinRequest({
    rawCode: session.code,
    hostPlayerId: hostId,
    accepted: false,
  });
  assert.equal(declined.ok, true);
  if (declined.ok) {
    assert.equal(declined.accepted, false);
    assert.equal(declined.session.status, 'hosting');
    assert.equal(declined.session.pendingJoiner, null);
  }

  // Joiner requests again and Host accepts -> Host is White, Joiner is Black
  const req2 = requestJoinLanHost({
    rawCode: session.code,
    joinerPlayerId: joinerId,
    joinerName: 'Tanvir',
  });
  assert.equal(req2.ok, true);

  const accepted = respondToLanJoinRequest({
    rawCode: session.code,
    hostPlayerId: hostId,
    accepted: true,
  });
  assert.equal(accepted.ok, true);
  assert.ok(accepted.ok && accepted.accepted);
  if (accepted.ok && accepted.accepted) {
    const match = accepted.match;
    assert.equal(match.whitePlayerId, hostId);
    assert.equal(match.whiteName, 'Amranul');
    assert.equal(match.blackPlayerId, joinerId);
    assert.equal(match.blackName, 'Tanvir');
    assert.equal(match.status, 'playing');

    // Joiner (Black) cannot move first
    const outOfTurn = applyLanMatchMove({
      matchId: match.id,
      playerId: joinerId,
      from: 'e7',
      to: 'e5',
    });
    assert.equal(outOfTurn.ok, false);

    // Host (White) plays e2 -> e4, then Joiner (Black) plays e7 -> e5
    const move1 = applyLanMatchMove({
      matchId: match.id,
      playerId: hostId,
      from: 'e2',
      to: 'e4',
    });
    assert.equal(move1.ok, true);

    const move2 = applyLanMatchMove({
      matchId: match.id,
      playerId: joinerId,
      from: 'e7',
      to: 'e5',
    });
    assert.equal(move2.ok, true);
    if (move2.ok) {
      assert.equal(move2.match.moves.length, 2);
      assert.equal(move2.match.moves[0].san, 'e4');
      assert.equal(move2.match.moves[1].san, 'e5');
    }
  }

  // Clean up test session
  cancelLanHostSession(session.code, hostId);
});

test('lanStore generates 4-digit room codes, relays WebRTC signals, and connects instantly on join', () => {
  const hostId = 'lan-peer-instant-host';
  const joinerId = 'lan-peer-instant-joiner';

  const session = createLanHostSession({
    hostPlayerId: hostId,
    hostName: 'HostOne',
    timeControlId: '5m',
  });
  assert.match(session.code, /^\d{4}$/);

  const sigRes = relayLanWebRtcSignal({
    rawCode: session.code,
    senderId: hostId,
    kind: 'offer',
    payload: { sdp: 'v=0' },
  });
  assert.equal(sigRes.ok, true);
  if (sigRes.ok) {
    assert.equal(sigRes.session.offerSignal?.kind, 'offer');
  }

  const instantJoin = requestJoinLanHost({
    rawCode: session.code,
    joinerPlayerId: joinerId,
    joinerName: 'PlayerTwo',
    instant: true,
  });
  assert.equal(instantJoin.ok, true);
  if (instantJoin.ok) {
    assert.equal(instantJoin.instant, true);
    assert.ok(instantJoin.match);
    assert.equal(instantJoin.match?.status, 'playing');
    assert.equal(instantJoin.match?.whitePlayerId, hostId);
    assert.equal(instantJoin.match?.blackPlayerId, joinerId);
  }

  cancelLanHostSession(session.code, hostId);
});
