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
