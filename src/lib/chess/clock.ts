import type { PlayerColor, TimeControlConfig, TimeControlId } from '../../types/chess';
import { normalizeCustomClock, type CustomClockSpec } from './customTimeControl';

export const TIME_CONTROLS: Record<TimeControlId, TimeControlConfig> = {
  '10m': {
    id: '10m',
    labelBn: '১০ মিনিট',
    labelEn: '10 min',
    initialMs: 10 * 60 * 1000,
    incrementMs: 0,
    ratingType: 'rapid',
  },
  '5m': {
    id: '5m',
    labelBn: '৫ মিনিট',
    labelEn: '5 min',
    initialMs: 5 * 60 * 1000,
    incrementMs: 0,
    ratingType: 'blitz',
  },
  '3m': {
    id: '3m',
    labelBn: '৩ মিনিট',
    labelEn: '3 min',
    initialMs: 3 * 60 * 1000,
    incrementMs: 0,
    ratingType: 'blitz',
  },
  '15_10': {
    id: '15_10',
    labelBn: '১৫ | ১০',
    labelEn: '15 | 10',
    initialMs: 15 * 60 * 1000,
    incrementMs: 10 * 1000,
    ratingType: 'rapid',
  },
  unlimited: {
    id: 'unlimited',
    labelBn: 'সীমাহীন',
    labelEn: 'Unlimited',
    initialMs: null,
    incrementMs: 0,
    ratingType: 'daily',
  },
};

export interface ChessClockState {
  timeControlId: TimeControlId;
  whiteMs: number | null;
  blackMs: number | null;
  incrementMsOverride?: number;
  activeColor: PlayerColor;
  running: boolean;
  paused: boolean;
  hasStarted: boolean;
  timedOutColor: PlayerColor | null;
  lastTickAt: number | null;
}

export function createInitialClockState(
  timeControlId: TimeControlId,
  customClock?: CustomClockSpec | null
): ChessClockState {
  const tc = TIME_CONTROLS[timeControlId] ?? TIME_CONTROLS['10m'];
  if (customClock) {
    const normalized = normalizeCustomClock(customClock.minutes, customClock.incrementSec);
    const initialMs = normalized.minutes * 60 * 1000;
    return {
      timeControlId: tc.id,
      whiteMs: initialMs,
      blackMs: initialMs,
      incrementMsOverride: normalized.incrementSec * 1000,
      activeColor: 'w',
      running: false,
      paused: false,
      hasStarted: false,
      timedOutColor: null,
      lastTickAt: null,
    };
  }
  return {
    timeControlId: tc.id,
    whiteMs: tc.initialMs,
    blackMs: tc.initialMs,
    activeColor: 'w',
    running: false,
    paused: false,
    hasStarted: false,
    timedOutColor: null,
    lastTickAt: null,
  };
}

export function tickClock(state: ChessClockState, nowMs: number): ChessClockState {
  if (
    !state.running ||
    state.paused ||
    state.timedOutColor ||
    (state.timeControlId === 'unlimited' && state.whiteMs === null)
  ) {
    return state;
  }
  if (state.lastTickAt === null) {
    return { ...state, lastTickAt: nowMs };
  }
  const elapsed = Math.max(0, nowMs - state.lastTickAt);
  if (elapsed === 0) return state;

  if (state.activeColor === 'w' && state.whiteMs !== null) {
    const nextWhite = Math.max(0, state.whiteMs - elapsed);
    if (nextWhite === 0) {
      return {
        ...state,
        whiteMs: 0,
        running: false,
        timedOutColor: 'w',
        lastTickAt: nowMs,
      };
    }
    return { ...state, whiteMs: nextWhite, lastTickAt: nowMs };
  }

  if (state.activeColor === 'b' && state.blackMs !== null) {
    const nextBlack = Math.max(0, state.blackMs - elapsed);
    if (nextBlack === 0) {
      return {
        ...state,
        blackMs: 0,
        running: false,
        timedOutColor: 'b',
        lastTickAt: nowMs,
      };
    }
    return { ...state, blackMs: nextBlack, lastTickAt: nowMs };
  }

  return { ...state, lastTickAt: nowMs };
}

export function applyMoveToClock(
  state: ChessClockState,
  moverColor: PlayerColor,
  plyCount: number,
  nowMs: number
): ChessClockState {
  // First settle elapsed time up to move moment if running
  const settled = tickClock(state, nowMs);
  if (settled.timedOutColor) return settled;

  const tc = TIME_CONTROLS[settled.timeControlId];
  const nextTurn: PlayerColor = moverColor === 'w' ? 'b' : 'w';

  if (settled.timeControlId === 'unlimited' && settled.whiteMs === null) {
    return {
      ...settled,
      activeColor: nextTurn,
      hasStarted: true,
      running: false,
      lastTickAt: nowMs,
    };
  }

  // Clock begins running after White's first move (plyCount >= 1)
  const shouldRun = plyCount >= 1;
  const incrementMs = settled.incrementMsOverride ?? tc.incrementMs;
  const inc = settled.hasStarted ? incrementMs : 0;

  let whiteMs = settled.whiteMs;
  let blackMs = settled.blackMs;
  if (moverColor === 'w' && whiteMs !== null) {
    whiteMs += inc;
  } else if (moverColor === 'b' && blackMs !== null) {
    blackMs += inc;
  }

  return {
    ...settled,
    whiteMs,
    blackMs,
    activeColor: nextTurn,
    hasStarted: true,
    running: shouldRun && !settled.paused,
    lastTickAt: nowMs,
  };
}

export function setClockPaused(state: ChessClockState, paused: boolean, nowMs: number): ChessClockState {
  if (state.paused === paused) return state;
  const settled = paused ? tickClock(state, nowMs) : state;
  return {
    ...settled,
    paused,
    lastTickAt: nowMs,
  };
}

export function formatClockMs(ms: number | null): string {
  if (ms === null) return '∞';
  const clamped = Math.max(0, Math.ceil(ms / 1000));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
