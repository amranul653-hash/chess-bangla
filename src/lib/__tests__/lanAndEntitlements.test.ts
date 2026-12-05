import test from 'node:test';
import assert from 'node:assert/strict';
import { LAN_PROTOCOL_VERSION, MAX_LAN_MESSAGE_BYTES, parseLanMessage } from '../lan/lan-message-schema';
import { decodeSignalCode, encodeSignalCode } from '../lan/webrtc-peer';
import {
  getLanConnectionStateMeta,
  sanitizeDisplayName,
  validateDisplayName,
  validateFourDigitRoomCode,
} from '../lan/lan-setup-helpers';
import { generateFourDigitRoomCode, isValidFourDigitRoomCode } from '../lan/localHostHelpers';
import { getEntitlementSnapshot } from '../chess/entitlements';
import { INITIAL_DEMO_PROGRESS } from '../repositories/localRepositories';

test('LAN message schema accepts valid move and rejects malformed/oversized payloads', () => {
  const validMove = JSON.stringify({
    v: LAN_PROTOCOL_VERSION,
    seq: 1,
    ts: Date.now(),
    type: 'move',
    ply: 1,
    from: 'e2',
    to: 'e4',
    san: 'e4',
    fenAfter: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
    whiteMs: 600000,
    blackMs: 600000,
  });
  const parsed = parseLanMessage(validMove);
  assert.equal(parsed.ok, true);

  // Wrong version
  const badVer = parseLanMessage(JSON.stringify({ v: 99, seq: 1, ts: 1, type: 'resign', fromColor: 'w' }));
  assert.equal(badVer.ok, false);

  // Invalid square
  const badSquare = parseLanMessage(
    JSON.stringify({
      v: 1,
      seq: 2,
      ts: 1,
      type: 'move',
      ply: 1,
      from: 'z9',
      to: 'e4',
      san: 'e4',
      fenAfter: '8/8/8/8/8/8/8/8 w - - 0 1',
      whiteMs: null,
      blackMs: null,
    })
  );
  assert.equal(badSquare.ok, false);

  // Oversized payload
  const huge = 'x'.repeat(MAX_LAN_MESSAGE_BYTES + 10);
  assert.equal(parseLanMessage(huge).ok, false);
});

test('4-digit room code generator and validator produce strictly 4-digit codes and WebRTC payload round-trips', () => {
  for (let i = 0; i < 20; i += 1) {
    const code = generateFourDigitRoomCode();
    assert.equal(isValidFourDigitRoomCode(code), true);
    assert.match(code, /^[1-9]\d{3}$/);
  }

  assert.deepEqual(validateFourDigitRoomCode('4892'), {
    valid: true,
    code: '4892',
    errorKey: null,
  });
  assert.deepEqual(validateFourDigitRoomCode(' 48-92 '), {
    valid: true,
    code: '4892',
    errorKey: null,
  });
  assert.deepEqual(validateFourDigitRoomCode('12'), {
    valid: false,
    code: '12',
    errorKey: 'INVALID_ROOM_CODE',
  });

  const encoded = encodeSignalCode({
    v: 1,
    type: 'offer',
    sdp: 'v=0\r\no=- 12345 2 IN IP4 127.0.0.1\r\ns=-\r\n',
    sessionId: 'abc12345',
    name: 'Rana',
  });
  const decoded = decodeSignalCode(encoded);
  assert.ok(decoded);
  assert.equal(decoded?.name, 'Rana');
  assert.equal(decoded?.type, 'offer');
  assert.equal(decodeSignalCode('not-valid-base64!!!'), null);
});

test('LAN setup display name validation and connection state metadata work without QR references', () => {
  assert.equal(sanitizeDisplayName('   Amranul   Hoque   Rana Extra  '), 'Amranul Hoque Rana E');
  const emptyCheck = validateDisplayName('   ');
  assert.equal(emptyCheck.valid, false);
  assert.equal(emptyCheck.errorKey, 'NAME_REQUIRED');

  const invalidCharsCheck = validateDisplayName('Rana@123!');
  assert.equal(invalidCharsCheck.valid, false);
  assert.equal(invalidCharsCheck.errorKey, 'NAME_INVALID');

  const banglaCheck = validateDisplayName('  রানা ১  ');
  assert.equal(banglaCheck.valid, true);
  assert.equal(banglaCheck.cleaned, 'রানা ১');

  const okCheck = validateDisplayName('  Rana  ');
  assert.equal(okCheck.valid, true);
  assert.equal(okCheck.cleaned, 'Rana');

  const waitingMeta = getLanConnectionStateMeta('waiting_for_player');
  assert.equal(waitingMeta.tone, 'amber');
  assert.equal(waitingMeta.key, 'waiting_for_player');
  assert.ok(waitingMeta.bn.length > 0 && waitingMeta.en.length > 0);
  assert.equal(waitingMeta.en.toLowerCase().includes('qr'), false);
  assert.equal(waitingMeta.detailEn.toLowerCase().includes('qr'), false);
});

test('EntitlementService enforces Free 3/day puzzle limit and Pro unlimited', () => {
  const today = '2026-11-26';
  const freeAtLimit = getEntitlementSnapshot(
    'free',
    'free',
    { ...INITIAL_DEMO_PROGRESS, puzzleDailyCountDate: today, puzzleDailyCount: 3 },
    today
  );
  assert.equal(freeAtLimit.dailyPuzzlesRemaining, 0);
  assert.equal(freeAtLimit.canPlayStandardPuzzle, false);

  const proUnlimited = getEntitlementSnapshot(
    'pro',
    'active',
    { ...INITIAL_DEMO_PROGRESS, puzzleDailyCountDate: today, puzzleDailyCount: 25 },
    today
  );
  assert.equal(proUnlimited.dailyPuzzlesRemaining, null);
  assert.equal(proUnlimited.canPlayStandardPuzzle, true);
  assert.equal(freeAtLimit.canUseChessCoach, false);
  assert.equal(freeAtLimit.canUseInGameDialogue, false);
  assert.equal(proUnlimited.canUseChessCoach, true);
  assert.equal(proUnlimited.canUseInGameDialogue, false);

  const masterFull = getEntitlementSnapshot('master', 'active', INITIAL_DEMO_PROGRESS, today);
  assert.equal(masterFull.canUseChessCoach, true);
  assert.equal(masterFull.canUseInGameDialogue, true);
});
