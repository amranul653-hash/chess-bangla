import type { GameResultReason } from '../../types/chess';

export type ChessSoundEvent =
  | 'move'
  | 'capture'
  | 'castle'
  | 'promote'
  | 'check'
  | 'victory'
  | 'defeat'
  | 'game_over';

export interface ChessSoundContext {
  san?: string;
  captured?: string;
  promotion?: string;
  isCheck?: boolean;
  isGameOver?: boolean;
  reason?: GameResultReason;
  outcome?: 'win' | 'loss' | 'draw';
}

export interface SoundSynthProfile {
  event: ChessSoundEvent;
  noiseBurstCount: number;
  toneCount: number;
  maxDurationSec: number;
  primaryFreqHz: number;
  usesHighQStrike: boolean;
  usesHarmonicAlert: boolean;
}

export const SOUND_SYNTH_PROFILES: Record<ChessSoundEvent, SoundSynthProfile> = {
  move: {
    event: 'move',
    noiseBurstCount: 1,
    toneCount: 2,
    maxDurationSec: 0.075,
    primaryFreqHz: 240,
    usesHighQStrike: false,
    usesHarmonicAlert: false,
  },
  castle: {
    event: 'castle',
    noiseBurstCount: 2,
    toneCount: 2,
    maxDurationSec: 0.155,
    primaryFreqHz: 285,
    usesHighQStrike: false,
    usesHarmonicAlert: false,
  },
  capture: {
    event: 'capture',
    noiseBurstCount: 2,
    toneCount: 3,
    maxDurationSec: 0.135,
    primaryFreqHz: 2850,
    usesHighQStrike: true,
    usesHarmonicAlert: false,
  },
  promote: {
    event: 'promote',
    noiseBurstCount: 0,
    toneCount: 4,
    maxDurationSec: 0.37,
    primaryFreqHz: 783.99,
    usesHighQStrike: false,
    usesHarmonicAlert: true,
  },
  check: {
    event: 'check',
    noiseBurstCount: 1,
    toneCount: 6,
    maxDurationSec: 0.35,
    primaryFreqHz: 1318.5,
    usesHighQStrike: false,
    usesHarmonicAlert: true,
  },
  victory: {
    event: 'victory',
    noiseBurstCount: 0,
    toneCount: 4,
    maxDurationSec: 0.65,
    primaryFreqHz: 1046.5,
    usesHighQStrike: false,
    usesHarmonicAlert: true,
  },
  defeat: {
    event: 'defeat',
    noiseBurstCount: 0,
    toneCount: 3,
    maxDurationSec: 0.61,
    primaryFreqHz: 329.63,
    usesHighQStrike: false,
    usesHarmonicAlert: false,
  },
  game_over: {
    event: 'game_over',
    noiseBurstCount: 0,
    toneCount: 3,
    maxDurationSec: 0.54,
    primaryFreqHz: 587.33,
    usesHighQStrike: false,
    usesHarmonicAlert: true,
  },
};

export function getSoundSynthProfile(event: ChessSoundEvent): SoundSynthProfile {
  return SOUND_SYNTH_PROFILES[event];
}

export function classifyChessSoundEvent(ctx: ChessSoundContext): ChessSoundEvent {
  if (ctx.isGameOver) {
    if (ctx.outcome === 'win') return 'victory';
    if (ctx.outcome === 'loss') return 'defeat';
    return 'game_over';
  }
  const san = ctx.san ?? '';
  if (ctx.isCheck || san.includes('+') || san.includes('#')) return 'check';
  if (ctx.captured || san.includes('x')) return 'capture';
  if (san === 'O-O' || san === 'O-O-O' || san.startsWith('O-O')) return 'castle';
  if (ctx.promotion || san.includes('=')) return 'promote';
  return 'move';
}

let sharedAudioCtx: AudioContext | null = null;
let sharedMasterBus: { ctx: AudioContext; input: AudioNode } | null = null;
let lastSoundPlayedAt = 0;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx) {
    try {
      sharedAudioCtx = new AudioCtx();
    } catch {
      return null;
    }
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => undefined);
  }
  return sharedAudioCtx;
}

function getMasterOutputNode(ctx: AudioContext): AudioNode {
  if (sharedMasterBus && sharedMasterBus.ctx === ctx) {
    return sharedMasterBus.input;
  }
  try {
    if (typeof ctx.createDynamicsCompressor === 'function') {
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-14, ctx.currentTime);
      compressor.knee.setValueAtTime(12, ctx.currentTime);
      compressor.ratio.setValueAtTime(4, ctx.currentTime);
      compressor.attack.setValueAtTime(0.002, ctx.currentTime);
      compressor.release.setValueAtTime(0.12, ctx.currentTime);

      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(0.92, ctx.currentTime);

      compressor.connect(masterGain);
      masterGain.connect(ctx.destination);
      sharedMasterBus = { ctx, input: compressor };
      return compressor;
    }
  } catch {
    // Fallback cleanly to destination if compressor unsupported
  }
  return ctx.destination;
}

let externalSoundMuted = false;

export function setChessSoundExternalMute(muted: boolean): void {
  externalSoundMuted = muted;
}

export function unlockChessAudio(): void {
  getAudioContext();
}

function playNoiseBurst(
  ctx: AudioContext,
  output: AudioNode,
  startTime: number,
  durationSec: number,
  filterFreq: number,
  filterType: BiquadFilterType,
  peakGain: number,
  qValue = 1.3
): void {
  const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
  const channel = buffer.getChannelData(0);
  for (let i = 0; i < sampleCount; i++) {
    const env = Math.pow(1 - i / sampleCount, 2.1);
    channel[i] = (Math.random() * 2 - 1) * env;
  }

  const source = ctx.createBufferSource();
  source.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.setValueAtTime(filterFreq, startTime);
  filter.Q.setValueAtTime(qValue, startTime);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.0025);
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

  source.connect(filter);
  filter.connect(gain);
  gain.connect(output);

  source.start(startTime);
  source.stop(startTime + durationSec + 0.01);
}

function playTone(
  ctx: AudioContext,
  output: AudioNode,
  startTime: number,
  startFreq: number,
  endFreq: number,
  durationSec: number,
  type: OscillatorType,
  peakGain: number
): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(startFreq, startTime);
  if (endFreq !== startFreq) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), startTime + durationSec);
  }

  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

  osc.connect(gain);
  gain.connect(output);

  osc.start(startTime);
  osc.stop(startTime + durationSec + 0.015);
}

export interface PlaySoundOptions {
  contextOverride?: AudioContext;
  bypassCooldown?: boolean;
  withCaptureImpact?: boolean;
  soundPack?: 'default' | 'wood' | 'metal';
}

export function playChessSound(
  event: ChessSoundEvent,
  enabled = true,
  options: PlaySoundOptions = {}
): boolean {
  if (!enabled || externalSoundMuted) return false;
  if (!options.bypassCooldown) {
    const nowMs = Date.now();
    if (nowMs - lastSoundPlayedAt < 35) return false;
    lastSoundPlayedAt = nowMs;
  }

  const ctx = options.contextOverride ?? getAudioContext();
  if (!ctx) return false;

  try {
    const t = ctx.currentTime;
    const out = getMasterOutputNode(ctx);
    const pack = options.soundPack ?? 'default';
    const pitchMult = pack === 'wood' ? 0.88 : pack === 'metal' ? 1.38 : 1;

    switch (event) {
      case 'move': {
        // Warm tournament wooden piece placement + hollow board thump
        playNoiseBurst(ctx, out, t, 0.042, 1650 * pitchMult, 'bandpass', 0.14, pack === 'metal' ? 2.4 : 1.3);
        playTone(ctx, out, t, 240 * pitchMult, 105 * pitchMult, 0.068, pack === 'metal' ? 'sine' : 'triangle', 0.21);
        playTone(ctx, out, t, 145 * pitchMult, 78 * pitchMult, 0.075, 'sine', 0.16);
        return true;
      }
      case 'castle': {
        // Double wooden slide & settle (King then Rook)
        playNoiseBurst(ctx, out, t, 0.038, 1600, 'bandpass', 0.12, 1.3);
        playTone(ctx, out, t, 240, 110, 0.06, 'triangle', 0.18);
        playNoiseBurst(ctx, out, t + 0.09, 0.045, 1850, 'bandpass', 0.14, 1.4);
        playTone(ctx, out, t + 0.09, 285, 130, 0.065, 'triangle', 0.19);
        return true;
      }
      case 'capture': {
        // 1) Sharp piece-on-piece woody strike transient
        playNoiseBurst(ctx, out, t, 0.024, 2850, 'bandpass', 0.26, 2.4);
        playTone(ctx, out, t, 640, 185, 0.038, 'triangle', 0.17);
        // 2) Displaced piece secondary knock
        playNoiseBurst(ctx, out, t + 0.02, 0.048, 1480, 'bandpass', 0.2, 1.4);
        // 3) Weighted mahogany board resonance + sub-bass thud
        playTone(ctx, out, t + 0.004, 215, 64, 0.115, 'sine', 0.3);
        playTone(ctx, out, t + 0.008, 96, 48, 0.10, 'sine', 0.19);
        return true;
      }
      case 'promote': {
        // Tactile tap + bright ascending octave shimmer
        playTone(ctx, out, t, 260, 125, 0.055, 'triangle', 0.17);
        playTone(ctx, out, t + 0.03, 523.25, 523.25, 0.12, 'sine', 0.15);
        playTone(ctx, out, t + 0.09, 659.25, 659.25, 0.14, 'sine', 0.15);
        playTone(ctx, out, t + 0.15, 783.99, 783.99, 0.22, 'sine', 0.16);
        return true;
      }
      case 'check': {
        // 1) Grounded wooden placement (or sharp capture impact if capture+check!)
        if (options.withCaptureImpact) {
          playNoiseBurst(ctx, out, t, 0.026, 2750, 'bandpass', 0.24, 2.2);
          playTone(ctx, out, t, 215, 68, 0.095, 'sine', 0.24);
        } else {
          playNoiseBurst(ctx, out, t, 0.032, 1650, 'bandpass', 0.13, 1.4);
          playTone(ctx, out, t, 250, 115, 0.055, 'triangle', 0.17);
        }
        // 2) Urgent harmonic King-in-Check warning bell (E5 + B5 + overtone)
        playTone(ctx, out, t + 0.016, 659.25, 652, 0.14, 'triangle', 0.16);
        playTone(ctx, out, t + 0.018, 987.77, 980, 0.15, 'sine', 0.14);
        // 3) Elevated shimmering check alert tail (G#5 + detuned E6 chorus)
        playTone(ctx, out, t + 0.088, 830.61, 826, 0.22, 'triangle', 0.13);
        playTone(ctx, out, t + 0.09, 1318.5, 1312, 0.26, 'sine', 0.16);
        playTone(ctx, out, t + 0.09, 1322.5, 1316, 0.25, 'sine', 0.09);
        return true;
      }
      case 'victory': {
        // Bright major triumph arpeggio (C5 - E5 - G5 - C6)
        playTone(ctx, out, t, 523.25, 523.25, 0.16, 'triangle', 0.15);
        playTone(ctx, out, t + 0.08, 659.25, 659.25, 0.18, 'triangle', 0.16);
        playTone(ctx, out, t + 0.16, 783.99, 783.99, 0.22, 'triangle', 0.16);
        playTone(ctx, out, t + 0.25, 1046.5, 1046.5, 0.4, 'sine', 0.18);
        return true;
      }
      case 'defeat': {
        // Soft descending minor cadence (E4 - D4 - B3)
        playTone(ctx, out, t, 329.63, 325, 0.18, 'triangle', 0.15);
        playTone(ctx, out, t + 0.12, 293.66, 288, 0.2, 'triangle', 0.14);
        playTone(ctx, out, t + 0.25, 246.94, 235, 0.36, 'sine', 0.15);
        return true;
      }
      case 'game_over': {
        // Balanced neutral resolving chime (draw / general end)
        playTone(ctx, out, t, 392.0, 392.0, 0.22, 'triangle', 0.15);
        playTone(ctx, out, t + 0.1, 493.88, 493.88, 0.24, 'triangle', 0.15);
        playTone(ctx, out, t + 0.2, 587.33, 587.33, 0.34, 'sine', 0.16);
        return true;
      }
    }
  } catch {
    return false;
  }
}

export function playChessMoveSound(ctx: ChessSoundContext, enabled = true): ChessSoundEvent | null {
  if (!enabled) return null;
  const event = classifyChessSoundEvent(ctx);
  const isCapture = Boolean(ctx.captured || (ctx.san ?? '').includes('x'));
  playChessSound(event, enabled, {
    withCaptureImpact: event === 'check' && isCapture,
  });
  return event;
}
