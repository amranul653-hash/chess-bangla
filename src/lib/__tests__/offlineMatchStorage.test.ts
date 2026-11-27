import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearOfflineMatches,
  computeOfflineMatchStats,
  deleteOfflineMatch,
  exportOfflineMatchPgn,
  getMatchPerspectiveOutcome,
  getOfflineMatchById,
  LEGACY_GAMES_STORAGE_KEY,
  listOfflineMatches,
  OFFLINE_MATCHES_STORAGE_KEY,
  saveOfflineMatch,
  updateOfflineMatchReview,
  type StorageLike,
} from '../storage/offlineMatchStorage';
import type { GameReviewResult, GameSummary } from '../../types/chess';

function createMemoryStorage(initial: Record<string, string> = {}): StorageLike {
  const store = new Map<string, string>(Object.entries(initial));
  return {
    getItem(key) {
      return store.get(key) ?? null;
    },
    setItem(key, value) {
      store.set(key, value);
    },
    removeItem(key) {
      store.delete(key);
    },
  };
}

function makeMatch(overrides: Partial<GameSummary> = {}): GameSummary {
  return {
    id: overrides.id ?? 'match-1',
    mode: overrides.mode ?? 'local',
    whiteName: overrides.whiteName ?? 'Rana',
    blackName: overrides.blackName ?? 'Friend',
    playerColor: overrides.playerColor,
    computerDifficulty: overrides.computerDifficulty,
    timeControlId: overrides.timeControlId ?? '10m',
    result: overrides.result ?? '1-0',
    reason: overrides.reason ?? 'checkmate',
    pgn: overrides.pgn ?? '1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0',
    finalFen: overrides.finalFen ?? 'r1bqkb1r/pppp1Qpp/2n2n2/4p3/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 0 4',
    moves: overrides.moves ?? [
      {
        ply: 1,
        san: 'e4',
        from: 'e2',
        to: 'e4',
        color: 'w',
        piece: 'p',
        fenAfter: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
        timestamp: 1700000000000,
      },
    ],
    moveCount: overrides.moveCount ?? 7,
    durationMs: overrides.durationMs ?? 95000,
    createdAt: overrides.createdAt ?? '2026-11-27T01:00:00.000Z',
    isCasual: overrides.isCasual,
    review: overrides.review,
  };
}

test('offlineMatchStorage saves, retrieves, filters, updates, and deletes offline matches', () => {
  const storage = createMemoryStorage();

  const localWin = makeMatch({
    id: 'm-local',
    mode: 'local',
    result: '1-0',
    createdAt: '2026-11-27T01:00:00.000Z',
  });
  const lanLoss = makeMatch({
    id: 'm-lan',
    mode: 'lan',
    playerColor: 'b',
    whiteName: 'Arif',
    blackName: 'Rana',
    result: '1-0',
    reason: 'resignation',
    createdAt: '2026-11-27T02:00:00.000Z',
  });
  const aiDraw = makeMatch({
    id: 'm-ai',
    mode: 'computer',
    playerColor: 'w',
    computerDifficulty: 'medium',
    whiteName: 'Rana',
    blackName: 'Computer (medium)',
    result: '1/2-1/2',
    reason: 'stalemate',
    createdAt: '2026-11-27T03:00:00.000Z',
  });
  const onlineIgnored = makeMatch({ id: 'm-online', mode: 'online' });

  assert.equal(saveOfflineMatch(localWin, storage), true);
  assert.equal(saveOfflineMatch(lanLoss, storage), true);
  assert.equal(saveOfflineMatch(aiDraw, storage), true);
  assert.equal(saveOfflineMatch(onlineIgnored, storage), false);

  // Sorted newest first
  const all = listOfflineMatches({}, storage);
  assert.deepEqual(
    all.map((m) => m.id),
    ['m-ai', 'm-lan', 'm-local']
  );

  // Perspective outcomes
  assert.equal(getMatchPerspectiveOutcome(localWin), 'win');
  assert.equal(getMatchPerspectiveOutcome(lanLoss), 'loss');
  assert.equal(getMatchPerspectiveOutcome(aiDraw), 'draw');

  // Filtering by mode, outcome, and query
  assert.equal(listOfflineMatches({ mode: 'lan' }, storage).length, 1);
  assert.equal(listOfflineMatches({ outcome: 'win' }, storage).length, 1);
  assert.equal(listOfflineMatches({ query: 'Arif' }, storage).length, 1);

  // Review update
  const review: GameReviewResult = {
    gameId: 'm-lan',
    analyzedAt: '2026-11-27T03:10:00.000Z',
    engineVersion: 'cb-local-1',
    moves: [],
    keyMoments: [],
    practiceThemes: ['king_safety'],
    summaryBn: 'সংক্ষিপ্ত বিশ্লেষণ',
    summaryEn: 'Summary review',
    accuracyWhite: 88,
    accuracyBlack: 76,
  };
  const updated = updateOfflineMatchReview('m-lan', review, storage);
  assert.ok(updated?.review);
  assert.equal(getOfflineMatchById('m-lan', storage)?.review?.accuracyWhite, 88);

  // Stats computation
  const stats = computeOfflineMatchStats(listOfflineMatches({}, storage));
  assert.equal(stats.total, 3);
  assert.equal(stats.wins, 1);
  assert.equal(stats.losses, 1);
  assert.equal(stats.draws, 1);
  assert.equal(stats.checkmates, 1);
  assert.equal(stats.reviewedCount, 1);
  assert.equal(stats.byMode.lan, 1);

  // Delete & clear
  assert.equal(deleteOfflineMatch('m-local', storage), true);
  assert.equal(listOfflineMatches({}, storage).length, 2);
  clearOfflineMatches(storage);
  assert.equal(listOfflineMatches({}, storage).length, 0);
});

test('offlineMatchStorage migrates legacy cb_games_v1 offline records and ignores corrupted entries', () => {
  const legacyValid = makeMatch({ id: 'legacy-lan', mode: 'lan', playerColor: 'w', result: '1-0' });
  const legacyOnline = makeMatch({ id: 'legacy-online', mode: 'online' });
  const storage = createMemoryStorage({
    [OFFLINE_MATCHES_STORAGE_KEY]: '{corrupted-json',
    [LEGACY_GAMES_STORAGE_KEY]: JSON.stringify([legacyValid, legacyOnline, { broken: true }]),
  });

  const all = listOfflineMatches({}, storage);
  assert.equal(all.length, 1);
  assert.equal(all[0].id, 'legacy-lan');

  const pgn = exportOfflineMatchPgn(makeMatch({ pgn: '' }));
  assert.ok(pgn.includes('[Event "Chess বাংলা Offline Match"]'));
  assert.ok(pgn.includes('1. e4'));
});
