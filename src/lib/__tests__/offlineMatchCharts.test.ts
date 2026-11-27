import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildOfflineDailyWinLossSeries,
  buildOfflineMatchTimelineSeries,
  buildOfflineModeBreakdown,
  filterOfflineMatchesByMode,
} from '../analytics/offlineMatchCharts';
import type { GameSummary } from '../../types/chess';

function makeOfflineGame(overrides: Partial<GameSummary>): GameSummary {
  return {
    id: overrides.id ?? 'm-1',
    mode: overrides.mode ?? 'local',
    whiteName: overrides.whiteName ?? 'Player 1',
    blackName: overrides.blackName ?? 'Player 2',
    playerColor: overrides.playerColor ?? 'w',
    timeControlId: overrides.timeControlId ?? '10m',
    result: overrides.result ?? '1-0',
    reason: overrides.reason ?? 'checkmate',
    pgn: overrides.pgn ?? '1. e4 e5',
    finalFen: overrides.finalFen ?? 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2',
    moves: overrides.moves ?? [],
    moveCount: overrides.moveCount ?? 2,
    durationMs: overrides.durationMs ?? 60000,
    createdAt: overrides.createdAt ?? '2026-11-25T10:00:00.000Z',
    ...overrides,
  };
}

test('buildOfflineDailyWinLossSeries groups chronologically by date and tracks cumulative net', () => {
  const games: GameSummary[] = [
    makeOfflineGame({ id: 'g3', mode: 'lan', playerColor: 'b', result: '0-1', createdAt: '2026-11-26T12:00:00.000Z' }), // win for b
    makeOfflineGame({ id: 'g1', mode: 'local', result: '1-0', createdAt: '2026-11-24T12:00:00.000Z' }), // win
    makeOfflineGame({ id: 'g2', mode: 'computer', playerColor: 'w', result: '0-1', createdAt: '2026-11-24T15:00:00.000Z' }), // loss
    makeOfflineGame({ id: 'g4', mode: 'online', result: '1-0', createdAt: '2026-11-26T14:00:00.000Z' }), // ignored
  ];

  const series = buildOfflineDailyWinLossSeries(games, 'en');
  assert.equal(series.length, 2);

  assert.equal(series[0].dateKey, '2026-11-24');
  assert.equal(series[0].wins, 1);
  assert.equal(series[0].losses, 1);
  assert.equal(series[0].draws, 0);
  assert.equal(series[0].cumulativeNet, 0);
  assert.equal(series[0].winRatePercent, 50);

  assert.equal(series[1].dateKey, '2026-11-26');
  assert.equal(series[1].wins, 1);
  assert.equal(series[1].losses, 0);
  assert.equal(series[1].cumulativeNet, 1);
  assert.equal(series[1].winRatePercent, 100);
});

test('buildOfflineMatchTimelineSeries computes running win rate and respects match order', () => {
  const games: GameSummary[] = [
    makeOfflineGame({ id: 'm1', mode: 'local', result: '1-0', createdAt: '2026-11-25T09:00:00.000Z' }),
    makeOfflineGame({ id: 'm2', mode: 'computer', playerColor: 'w', result: '0-1', createdAt: '2026-11-25T10:00:00.000Z' }),
    makeOfflineGame({ id: 'm3', mode: 'lan', playerColor: 'w', result: '1/2-1/2', createdAt: '2026-11-25T11:00:00.000Z' }),
    makeOfflineGame({ id: 'm4', mode: 'lan', playerColor: 'w', result: '1-0', createdAt: '2026-11-25T12:00:00.000Z' }),
  ];

  const timeline = buildOfflineMatchTimelineSeries(games, 'en');
  assert.equal(timeline.length, 4);
  assert.deepEqual(
    timeline.map((p) => p.outcome),
    ['win', 'loss', 'draw', 'win']
  );
  assert.deepEqual(
    timeline.map((p) => p.cumulativeWinRate),
    [100, 50, 33, 50]
  );
  assert.deepEqual(
    timeline.map((p) => p.cumulativeScore),
    [1, 0, 0, 1]
  );
});

test('buildOfflineModeBreakdown and filterOfflineMatchesByMode accurately partition offline modes', () => {
  const games: GameSummary[] = [
    makeOfflineGame({ id: '1', mode: 'local', result: '1-0' }),
    makeOfflineGame({ id: '2', mode: 'lan', playerColor: 'b', result: '0-1' }),
    makeOfflineGame({ id: '3', mode: 'lan', playerColor: 'b', result: '1-0' }),
    makeOfflineGame({ id: '4', mode: 'computer', playerColor: 'w', result: '1/2-1/2' }),
    makeOfflineGame({ id: '5', mode: 'online', result: '1-0' }),
  ];

  assert.equal(filterOfflineMatchesByMode(games, 'all').length, 4);
  assert.equal(filterOfflineMatchesByMode(games, 'lan').length, 2);

  const breakdown = buildOfflineModeBreakdown(games, 'en');
  assert.equal(breakdown.length, 3);
  assert.deepEqual(
    breakdown.map((b) => ({ mode: b.mode, wins: b.wins, losses: b.losses, draws: b.draws })),
    [
      { mode: 'local', wins: 1, losses: 0, draws: 0 },
      { mode: 'lan', wins: 1, losses: 1, draws: 0 },
      { mode: 'computer', wins: 0, losses: 0, draws: 1 },
    ]
  );
});
