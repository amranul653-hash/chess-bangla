import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { getLevelForXp } from '../../config/xp';
import { buildReviewSummary, quickFallbackReview } from '../chess/review';
import type { MoveRecord } from '../../types/chess';

test('XP rank progression computes levels accurately', () => {
  const lvl1 = getLevelForXp(0);
  assert.equal(lvl1.current.level, 1);
  assert.equal(lvl1.xpToNext, 100);

  const lvl3 = getLevelForXp(250);
  assert.equal(lvl3.current.level, 3);

  const maxLvl = getLevelForXp(3500);
  assert.equal(maxLvl.current.level, 10);
  assert.equal(maxLvl.next, null);
  assert.equal(maxLvl.progressPercent, 100);
});

test('Post-game review summarizes moves and computes accuracy percentages', () => {
  const chess = new Chess();
  const sans = ['e4', 'e5', 'Qh5', 'Nc6', 'Bc4', 'Nf6', 'Qxf7#'];
  const moves: MoveRecord[] = [];
  for (let i = 0; i < sans.length; i++) {
    const m = chess.move(sans[i]);
    moves.push({
      ply: i + 1,
      san: m.san,
      from: m.from,
      to: m.to,
      color: m.color,
      piece: m.piece,
      captured: m.captured,
      fenAfter: chess.fen(),
      timestamp: Date.now() + i * 1000,
    });
  }

  const fallback = quickFallbackReview('test-game-1', moves);
  assert.equal(fallback.moves.length, sans.length);
  assert.ok(fallback.accuracyWhite >= 0 && fallback.accuracyWhite <= 100);
  assert.ok(fallback.accuracyBlack >= 0 && fallback.accuracyBlack <= 100);
  assert.ok(fallback.summaryBn.length > 10);
  assert.ok(fallback.summaryEn.length > 10);

  const summary = buildReviewSummary(
    'test-game-2',
    fallback.moves.map((m, idx) =>
      idx === 5 ? { ...m, swingCp: 400, classification: 'blunder' } : m
    ),
    'Chess বাংলা Engine'
  );
  assert.ok(summary.keyMoments.length >= 1);
  assert.ok(summary.practiceThemes.length >= 1);
});
