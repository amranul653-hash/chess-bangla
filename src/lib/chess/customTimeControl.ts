import type { Language, TimeControlId } from '../../types/chess';

export interface CustomClockSpec {
  minutes: number;
  incrementSec: number;
}

export const MIN_CUSTOM_MINUTES = 1;
export const MAX_CUSTOM_MINUTES = 90;
export const MIN_CUSTOM_INCREMENT_SEC = 0;
export const MAX_CUSTOM_INCREMENT_SEC = 60;

export function normalizeCustomClock(
  minutes: number,
  incrementSec: number
): CustomClockSpec {
  const safeMin = Number.isFinite(minutes)
    ? Math.min(MAX_CUSTOM_MINUTES, Math.max(MIN_CUSTOM_MINUTES, Math.round(minutes)))
    : 10;
  const safeInc = Number.isFinite(incrementSec)
    ? Math.min(
        MAX_CUSTOM_INCREMENT_SEC,
        Math.max(MIN_CUSTOM_INCREMENT_SEC, Math.round(incrementSec))
      )
    : 0;
  return { minutes: safeMin, incrementSec: safeInc };
}

export function formatCustomClockLabel(
  custom: CustomClockSpec,
  language: Language
): string {
  const normalized = normalizeCustomClock(custom.minutes, custom.incrementSec);
  if (normalized.incrementSec > 0) {
    return `${normalized.minutes} | ${normalized.incrementSec}`;
  }
  return language === 'bn'
    ? `${normalized.minutes} মিনিট`
    : `${normalized.minutes} min`;
}

export function mapCustomClockToNearestServerId(
  custom: CustomClockSpec
): Exclude<TimeControlId, 'unlimited'> {
  const normalized = normalizeCustomClock(custom.minutes, custom.incrementSec);
  const totalEstimatedSec = normalized.minutes * 60 + normalized.incrementSec * 30;
  if (totalEstimatedSec <= 210) return '3m';
  if (totalEstimatedSec <= 390) return '5m';
  if (totalEstimatedSec <= 750) return '10m';
  return '15_10';
}
