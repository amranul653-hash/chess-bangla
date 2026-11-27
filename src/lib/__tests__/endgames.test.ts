import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { ENDGAME_SCENARIOS } from '../../data/endgames';
import {
  evaluateEndgameOutcome,
  markEndgameCompleted,
  pickEndgameBestMove,
  readCompletedEndgameIds,
  type StorageLike,
} from '../chess/endgamePractice';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

test('all curated endgame scenarios have valid starting FENs and legal White moves', () => {
  assert.ok(ENDGAME_SCENARIOS.length >= 6);
  for (const scenario of ENDGAME_SCENARIOS) {
    const chess = new Chess(scenario.initialFen);
    assert.equal(chess.turn(), 'w', `${scenario.id} should start with White to move`);
    assert.equal(chess.isGameOver(), false, `${scenario.id} should not already be game over`);
    assert.ok(chess.moves().length > 0, `${scenario.id} must have legal moves`);
  }
});

test('pickEndgameBestMove finds forced back-rank checkmate sequence and defensive replies', () => {
  const backRank = ENDGAME_SCENARIOS.find((s) => s.id === 'back-rank-mate');
  assert.ok(backRank);

  const hint1 = pickEndgameBestMove(backRank.initialFen, 3);
  assert.ok(hint1);
  assert.equal(hint1.san, 'Re8+');

  const chess = new Chess(backRank.initialFen);
  chess.move(hint1);
  const reply = pickEndgameBestMove(chess.fen(), 2);
  assert.ok(reply);
  assert.equal(reply.san, 'Rxe8');
  chess.move(reply);

  const mate = pickEndgameBestMove(chess.fen(), 2);
  assert.ok(mate);
  assert.equal(mate.san, 'Rxe8#');
  chess.move(mate);

  const outcome = evaluateEndgameOutcome(chess.fen());
  assert.equal(outcome.status, 'won');
  assert.equal(outcome.reason, 'checkmate');
});

test('markEndgameCompleted persists unique scenario IDs cleanly', () => {
  const mem = createMemoryStorage();
  assert.deepEqual(readCompletedEndgameIds(mem), []);

  const first = markEndgameCompleted('king-rook-vs-king', mem);
  assert.equal(first.newlyCompleted, true);
  assert.deepEqual(first.ids, ['king-rook-vs-king']);

  const duplicate = markEndgameCompleted('king-rook-vs-king', mem);
  assert.equal(duplicate.newlyCompleted, false);
  assert.deepEqual(duplicate.ids, ['king-rook-vs-king']);
});
