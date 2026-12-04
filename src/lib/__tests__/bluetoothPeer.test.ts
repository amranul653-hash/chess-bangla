import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BluetoothChessPeer,
  sortAndFilterBluetoothDevices,
} from '../lan/bluetooth-peer';
import { LAN_PROTOCOL_VERSION } from '../lan/lan-message-schema';

test('sortAndFilterBluetoothDevices deduplicates MAC addresses and prioritizes bonded devices', () => {
  const result = sortAndFilterBluetoothDevices([
    { name: 'Redmi Note', address: 'aa:bb:cc:11:22:33', bonded: false },
    { name: 'Galaxy A54', address: '11:22:33:44:55:66', bonded: true },
    { name: 'Android Device', address: 'AA:BB:CC:11:22:33', bonded: true },
    { name: 'Invalid Blank', address: '   ', bonded: false },
  ]);

  assert.equal(result.length, 2);
  assert.equal(result[0].address, '11:22:33:44:55:66');
  assert.equal(result[0].bonded, true);
  assert.equal(result[1].address, 'AA:BB:CC:11:22:33');
  assert.equal(result[1].name, 'Redmi Note');
  assert.equal(result[1].bonded, true);
});

test('BluetoothChessPeer parses valid LanMessage lines and rejects duplicate sequence numbers', () => {
  const peer = new BluetoothChessPeer();
  const received: string[] = [];
  const errors: string[] = [];

  peer.onMessage = (msg) => {
    received.push(`${msg.type}:${msg.seq}`);
  };
  peer.onError = (code) => {
    errors.push(code);
  };

  peer.handleRawLine(
    JSON.stringify({
      v: LAN_PROTOCOL_VERSION,
      seq: 1,
      ts: Date.now(),
      type: 'handshake',
      playerName: 'Rana',
      role: 'guest',
    })
  );
  // Duplicate seq 1 must be ignored
  peer.handleRawLine(
    JSON.stringify({
      v: LAN_PROTOCOL_VERSION,
      seq: 1,
      ts: Date.now(),
      type: 'handshake',
      playerName: 'Rana',
      role: 'guest',
    })
  );
  // Heartbeat with seq 0 should still pass
  peer.handleRawLine(
    JSON.stringify({
      v: LAN_PROTOCOL_VERSION,
      seq: 0,
      ts: Date.now(),
      type: 'heartbeat',
      pingId: 'abc',
    })
  );
  // Malformed payload triggers error
  peer.handleRawLine('{not-json');

  assert.deepEqual(received, ['handshake:1', 'heartbeat:0']);
  assert.deepEqual(errors, ['MALFORMED_MESSAGE']);
  peer.close();
});
import { Chess, type Square } from 'chess.js';
import { tryMakeMove } from '../chess/rules';
import {
  applyIncomingP2pMove,
  executeLocalP2pMove,
  type P2pSessionSnapshot,
} from '../lan/p2pProtocol';

test('BluetoothChessPeer promotes connected on early btMessage and keeps markConnected idempotent', () => {
  const peer = new BluetoothChessPeer();
  const connStates: string[] = [];
  const types: string[] = [];

  peer.onConnectionChange = (s) => connStates.push(s);
  peer.onMessage = (m) => types.push(m.type);

  peer.handleRawLine(
    JSON.stringify({
      v: LAN_PROTOCOL_VERSION,
      seq: 1,
      ts: Date.now(),
      type: 'handshake',
      playerName: 'Friend',
      role: 'guest',
    })
  );
  peer.markConnected();
  peer.markConnected();

  assert.deepEqual(connStates, ['connected']);
  assert.deepEqual(types, ['handshake']);
  peer.close();
});

test('tryMakeMove produces sequential ply numbers across moves from FEN', () => {
  let fen = new Chess().fen();
  const moves: Array<[Square, Square]> = [
    ['e2', 'e4'],
    ['e7', 'e5'],
    ['g1', 'f3'],
    ['b8', 'c6'],
  ];
  const plies: number[] = [];
  for (const [from, to] of moves) {
    const out = tryMakeMove(fen, from, to);
    assert.equal(out.valid, true);
    plies.push(out.record!.ply);
    fen = out.nextFen;
  }
  assert.deepEqual(plies, [1, 2, 3, 4]);
});

test('Bluetooth P2P session plays full multi-move sequence (ply 1 -> ply 7 checkmate) without stalling after move 1', () => {
  const startFen = new Chess().fen();
  let host: P2pSessionSnapshot = {
    status: 'playing',
    role: 'host',
    localColor: 'w',
    fen: startFen,
    moves: [],
  };
  let guest: P2pSessionSnapshot = {
    status: 'playing',
    role: 'guest',
    localColor: 'b',
    fen: startFen,
    moves: [],
  };

  const hostPeer = new BluetoothChessPeer();
  const guestPeer = new BluetoothChessPeer();
  hostPeer.markConnected();
  guestPeer.markConnected();

  hostPeer.onMessage = (msg) => {
    if (msg.type === 'move') {
      const res = applyIncomingP2pMove(host, msg);
      assert.equal(res.ok, true, `Host rejected move ply=${msg.ply}`);
      if (res.ok) {
        host = { ...host, fen: res.nextFen, moves: [...host.moves, res.record] };
      }
    }
  };

  guestPeer.onMessage = (msg) => {
    if (msg.type === 'move') {
      const res = applyIncomingP2pMove(guest, msg);
      assert.equal(res.ok, true, `Guest rejected move ply=${msg.ply}`);
      if (res.ok) {
        guest = { ...guest, fen: res.nextFen, moves: [...guest.moves, res.record] };
      }
    }
  };

  const sequence: Array<{ actor: 'host' | 'guest'; from: Square; to: Square }> = [
    { actor: 'host', from: 'e2', to: 'e4' }, // ply 1
    { actor: 'guest', from: 'e7', to: 'e5' }, // ply 2 (previously stalled!)
    { actor: 'host', from: 'd1', to: 'h5' }, // ply 3
    { actor: 'guest', from: 'b8', to: 'c6' }, // ply 4
    { actor: 'host', from: 'f1', to: 'c4' }, // ply 5
    { actor: 'guest', from: 'g8', to: 'f6' }, // ply 6
    { actor: 'host', from: 'h5', to: 'f7' }, // ply 7 (checkmate)
  ];

  sequence.forEach((step, idx) => {
    const isHost = step.actor === 'host';
    const current = isHost ? host : guest;
    const localRes = executeLocalP2pMove(current, {
      from: step.from,
      to: step.to,
      whiteMs: 600_000,
      blackMs: 600_000,
    });
    assert.equal(localRes.ok, true, `Local move ${idx + 1} failed`);
    if (!localRes.ok) return;

    assert.equal(localRes.record.ply, idx + 1);
    const updated: P2pSessionSnapshot = {
      ...current,
      fen: localRes.nextFen,
      moves: [...current.moves, localRes.record],
    };
    if (isHost) {
      host = updated;
    } else {
      guest = updated;
    }

    const wireLine = JSON.stringify({
      ...localRes.outgoingPayload,
      v: LAN_PROTOCOL_VERSION,
      seq: idx + 1,
      ts: Date.now(),
    });
    if (isHost) {
      guestPeer.handleRawLine(wireLine);
    } else {
      hostPeer.handleRawLine(wireLine);
    }

    assert.equal(host.fen, guest.fen);
    assert.equal(host.moves.length, idx + 1);
    assert.equal(guest.moves.length, idx + 1);
  });

  hostPeer.close();
  guestPeer.close();
});

test('Bluetooth P2P session works when Host chooses Black and Guest plays White first', () => {
  const startFen = new Chess().fen();
  let host: P2pSessionSnapshot = {
    status: 'playing',
    role: 'host',
    localColor: 'b',
    fen: startFen,
    moves: [],
  };
  let guest: P2pSessionSnapshot = {
    status: 'playing',
    role: 'guest',
    localColor: 'w',
    fen: startFen,
    moves: [],
  };

  // Ply 1 by Guest (White)
  const m1 = executeLocalP2pMove(guest, {
    from: 'd2',
    to: 'd4',
    whiteMs: null,
    blackMs: null,
  });
  assert.equal(m1.ok, true);
  if (!m1.ok) return;
  guest = { ...guest, fen: m1.nextFen, moves: [m1.record] };

  const h1 = applyIncomingP2pMove(host, {
    ...m1.outgoingPayload,
    v: LAN_PROTOCOL_VERSION,
    seq: 1,
    ts: Date.now(),
  });
  assert.equal(h1.ok, true);
  if (!h1.ok) return;
  host = { ...host, fen: h1.nextFen, moves: [h1.record] };

  // Ply 2 by Host (Black)
  const m2 = executeLocalP2pMove(host, {
    from: 'd7',
    to: 'd5',
    whiteMs: null,
    blackMs: null,
  });
  assert.equal(m2.ok, true);
  if (!m2.ok) return;
  assert.equal(m2.record.ply, 2);
  host = { ...host, fen: m2.nextFen, moves: [...host.moves, m2.record] };

  const g2 = applyIncomingP2pMove(guest, {
    ...m2.outgoingPayload,
    v: LAN_PROTOCOL_VERSION,
    seq: 2,
    ts: Date.now(),
  });
  assert.equal(g2.ok, true);
  if (!g2.ok) return;
  guest = { ...guest, fen: g2.nextFen, moves: [...guest.moves, g2.record] };

  assert.equal(host.fen, guest.fen);
  assert.equal(host.moves.length, 2);
  assert.equal(guest.moves.length, 2);
});
