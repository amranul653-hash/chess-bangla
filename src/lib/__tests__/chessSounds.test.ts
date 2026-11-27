import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyChessSoundEvent,
  getSoundSynthProfile,
  playChessSound,
} from '../audio/chessSounds';

function createMockAudioContext() {
  const createdOscillators: Array<{ type: string; freqs: number[] }> = [];
  const createdFilters: Array<{ type: string; freqs: number[]; qs: number[] }> = [];
  let compressorCount = 0;
  let bufferSourceCount = 0;

  const makeParam = (sink?: number[]) => ({
    setValueAtTime: (val: number) => {
      if (sink) sink.push(val);
    },
    linearRampToValueAtTime: () => undefined,
    exponentialRampToValueAtTime: (val: number) => {
      if (sink) sink.push(val);
    },
  });

  const ctx = {
    sampleRate: 44100,
    currentTime: 0,
    state: 'running',
    destination: { connect: () => undefined },
    resume: async () => undefined,
    createDynamicsCompressor: () => {
      compressorCount++;
      return {
        threshold: makeParam(),
        knee: makeParam(),
        ratio: makeParam(),
        attack: makeParam(),
        release: makeParam(),
        connect: () => undefined,
      };
    },
    createGain: () => ({
      gain: makeParam(),
      connect: () => undefined,
    }),
    createBuffer: (_ch: number, len: number) => ({
      getChannelData: () => new Float32Array(len),
    }),
    createBufferSource: () => {
      bufferSourceCount++;
      return {
        buffer: null,
        connect: () => undefined,
        start: () => undefined,
        stop: () => undefined,
      };
    },
    createBiquadFilter: () => {
      const rec = { type: 'lowpass', freqs: [] as number[], qs: [] as number[] };
      createdFilters.push(rec);
      return {
        get type() {
          return rec.type;
        },
        set type(v: string) {
          rec.type = v;
        },
        frequency: makeParam(rec.freqs),
        Q: makeParam(rec.qs),
        connect: () => undefined,
      };
    },
    createOscillator: () => {
      const rec = { type: 'sine', freqs: [] as number[] };
      createdOscillators.push(rec);
      return {
        get type() {
          return rec.type;
        },
        set type(v: string) {
          rec.type = v;
        },
        frequency: makeParam(rec.freqs),
        connect: () => undefined,
        start: () => undefined,
        stop: () => undefined,
      };
    },
  };

  return {
    ctx: ctx as unknown as AudioContext,
    getStats: () => ({
      compressorCount,
      bufferSourceCount,
      createdOscillators,
      createdFilters,
    }),
  };
}

test('classifyChessSoundEvent distinguishes move, capture, castle, promote, check, and game_over', () => {
  assert.equal(classifyChessSoundEvent({ san: 'e4' }), 'move');
  assert.equal(classifyChessSoundEvent({ san: 'Nxf6', captured: 'p' }), 'capture');
  assert.equal(classifyChessSoundEvent({ san: 'exd5' }), 'capture');
  assert.equal(classifyChessSoundEvent({ san: 'O-O' }), 'castle');
  assert.equal(classifyChessSoundEvent({ san: 'O-O-O' }), 'castle');
  assert.equal(classifyChessSoundEvent({ san: 'e8=Q', promotion: 'q' }), 'promote');
  assert.equal(classifyChessSoundEvent({ san: 'Bb5+', isCheck: true }), 'check');
  assert.equal(
    classifyChessSoundEvent({
      san: 'Qxf7#',
      captured: 'p',
      isCheck: true,
      isGameOver: true,
      reason: 'checkmate',
    }),
    'game_over'
  );
  assert.equal(
    classifyChessSoundEvent({ isGameOver: true, reason: 'checkmate', outcome: 'win' }),
    'victory'
  );
  assert.equal(
    classifyChessSoundEvent({ isGameOver: true, reason: 'timeout', outcome: 'loss' }),
    'defeat'
  );
  assert.equal(classifyChessSoundEvent({ isGameOver: true, reason: 'timeout' }), 'game_over');
});

test('getSoundSynthProfile defines distinct multi-layered synthesis profiles for capture and check', () => {
  const moveProfile = getSoundSynthProfile('move');
  const captureProfile = getSoundSynthProfile('capture');
  const checkProfile = getSoundSynthProfile('check');

  assert.equal(captureProfile.usesHighQStrike, true);
  assert.ok(captureProfile.noiseBurstCount >= 2);
  assert.ok(captureProfile.toneCount > moveProfile.toneCount);

  assert.equal(checkProfile.usesHarmonicAlert, true);
  assert.ok(checkProfile.toneCount >= 5);
  assert.ok(checkProfile.primaryFreqHz > 1000);
});

test('playChessSound builds Web Audio API capture and check synthesis graphs cleanly and respects mute', () => {
  const muted = createMockAudioContext();
  assert.equal(
    playChessSound('capture', false, { contextOverride: muted.ctx, bypassCooldown: true }),
    false
  );
  assert.equal(muted.getStats().bufferSourceCount, 0);

  const captureMock = createMockAudioContext();
  assert.equal(
    playChessSound('capture', true, { contextOverride: captureMock.ctx, bypassCooldown: true }),
    true
  );
  const captureStats = captureMock.getStats();
  assert.equal(captureStats.compressorCount, 1);
  assert.equal(captureStats.bufferSourceCount, 2);
  assert.equal(captureStats.createdOscillators.length, 3);
  assert.ok(captureStats.createdFilters.some((f) => f.freqs[0] >= 2500 && f.qs[0] >= 2));

  const checkMock = createMockAudioContext();
  assert.equal(
    playChessSound('check', true, {
      contextOverride: checkMock.ctx,
      bypassCooldown: true,
      withCaptureImpact: true,
    }),
    true
  );
  const checkStats = checkMock.getStats();
  assert.equal(checkStats.compressorCount, 1);
  assert.equal(checkStats.bufferSourceCount, 1);
  assert.equal(checkStats.createdOscillators.length, 6);
  assert.ok(checkStats.createdOscillators.some((o) => o.freqs[0] > 1200));
});
