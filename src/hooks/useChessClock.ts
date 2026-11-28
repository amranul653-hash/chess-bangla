import { useCallback, useEffect, useRef, useState } from 'react';
import {
  applyMoveToClock,
  createInitialClockState,
  setClockPaused,
  tickClock,
  type ChessClockState,
} from '../lib/chess/clock';
import type { CustomClockSpec } from '../lib/chess/customTimeControl';
import type { PlayerColor, TimeControlId } from '../types/chess';

export function useChessClock(
  initialTimeControl: TimeControlId,
  options?: {
    pauseOnHidden?: boolean;
    externalPaused?: boolean;
    onTimeout?: (loser: PlayerColor) => void;
    customClock?: CustomClockSpec | null;
  }
) {
  const [clock, setClock] = useState<ChessClockState>(() =>
    createInitialClockState(initialTimeControl, options?.customClock)
  );
  const onTimeoutRef = useRef(options?.onTimeout);
  onTimeoutRef.current = options?.onTimeout;
  const firedTimeoutRef = useRef(false);

  const resetClock = useCallback(
    (tc: TimeControlId, customClock?: CustomClockSpec | null) => {
      firedTimeoutRef.current = false;
      setClock(createInitialClockState(tc, customClock));
    },
    []
  );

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
        running: !paused && (prev.timeControlId !== 'unlimited' || whiteMs !== null),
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
    if (
      !clock.running ||
      clock.paused ||
      clock.timedOutColor ||
      (clock.timeControlId === 'unlimited' && clock.whiteMs === null)
    ) {
      return;
    }
    const id = window.setInterval(() => {
      setClock((prev) => tickClock(prev, Date.now()));
    }, 150);
    return () => window.clearInterval(id);
  }, [clock.running, clock.paused, clock.timedOutColor, clock.timeControlId, clock.whiteMs]);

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
