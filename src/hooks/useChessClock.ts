import { useCallback, useEffect, useRef, useState } from 'react';
import {
  applyMoveToClock,
  createInitialClockState,
  setClockPaused,
  tickClock,
  type ChessClockState,
} from '../lib/chess/clock';
import type { PlayerColor, TimeControlId } from '../types/chess';

export function useChessClock(
  initialTimeControl: TimeControlId,
  options?: {
    pauseOnHidden?: boolean;
    externalPaused?: boolean;
    onTimeout?: (loser: PlayerColor) => void;
  }
) {
  const [clock, setClock] = useState<ChessClockState>(() =>
    createInitialClockState(initialTimeControl)
  );
  const onTimeoutRef = useRef(options?.onTimeout);
  onTimeoutRef.current = options?.onTimeout;
  const firedTimeoutRef = useRef(false);

  const resetClock = useCallback((tc: TimeControlId) => {
    firedTimeoutRef.current = false;
    setClock(createInitialClockState(tc));
  }, []);

  const restoreClock = useCallback((saved: ChessClockState) => {
    firedTimeoutRef.current = Boolean(saved.timedOutColor);
    setClock({ ...saved, lastTickAt: Date.now() });
  }, []);

  const recordMove = useCallback((moverColor: PlayerColor, plyCount: number) => {
    setClock((prev) => applyMoveToClock(prev, moverColor, plyCount, Date.now()));
  }, []);

  const setPaused = useCallback((paused: boolean) => {
    setClock((prev) => setClockPaused(prev, paused, Date.now()));
  }, []);

  const syncFromHost = useCallback(
    (whiteMs: number | null, blackMs: number | null, activeColor: PlayerColor, paused: boolean) => {
      setClock((prev) => ({
        ...prev,
        whiteMs,
        blackMs,
        activeColor,
        paused,
        hasStarted: true,
        running: !paused && prev.timeControlId !== 'unlimited',
        lastTickAt: Date.now(),
      }));
    },
    []
  );

  // Respect external modal pause (e.g. promotion or confirmation modal)
  useEffect(() => {
    if (options?.externalPaused !== undefined) {
      setClock((prev) => setClockPaused(prev, Boolean(options.externalPaused), Date.now()));
    }
  }, [options?.externalPaused]);

  // Visibility pause for local games
  useEffect(() => {
    if (!options?.pauseOnHidden) return;
    const handleVis = () => {
      if (document.hidden) {
        setClock((prev) => setClockPaused(prev, true, Date.now()));
      } else {
        setClock((prev) =>
          options?.externalPaused ? prev : setClockPaused(prev, false, Date.now())
        );
      }
    };
    document.addEventListener('visibilitychange', handleVis);
    return () => document.removeEventListener('visibilitychange', handleVis);
  }, [options?.pauseOnHidden, options?.externalPaused]);

  // Single 150ms interval while running
  useEffect(() => {
    if (!clock.running || clock.paused || clock.timedOutColor || clock.timeControlId === 'unlimited') {
      return;
    }
    const id = window.setInterval(() => {
      setClock((prev) => tickClock(prev, Date.now()));
    }, 150);
    return () => window.clearInterval(id);
  }, [clock.running, clock.paused, clock.timedOutColor, clock.timeControlId]);

  useEffect(() => {
    if (clock.timedOutColor && !firedTimeoutRef.current) {
      firedTimeoutRef.current = true;
      onTimeoutRef.current?.(clock.timedOutColor);
    }
  }, [clock.timedOutColor]);

  return {
    clock,
    resetClock,
    restoreClock,
    recordMove,
    setPaused,
    syncFromHost,
  };
}
