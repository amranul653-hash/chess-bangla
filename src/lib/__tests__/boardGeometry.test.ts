import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMoveHistoryPairs, pointToSquare } from '../chess/boardGeometry';
import type { MoveRecord } from '../../types/chess';

function makeMove(ply: number, san: string, color: 'w' | 'b'): MoveRecord {
  return {
    ply,
    san,
    from: color === 'w' ? 'e2' : 'e7',
    to: color === 'w' ? 'e4' : 'e5',
    color,
    piece: 'p',
    fenAfter: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    timestamp: 1700000000000 + ply * 1000,
  };
}

test('pointToSquare resolves board coordinates for White and Black orientations', () => {
  // 400x400 board -> 50px per square
  assert.equal(pointToSquare(25, 25, 400, 400, 'w'), 'a8');
  assert.equal(pointToSquare(375, 375, 400, 400, 'w'), 'h1');
  assert.equal(pointToSquare(225, 225, 400, 400, 'w'), 'e4');

  // Flipped (Black orientation)
  assert.equal(pointToSquare(25, 25, 400, 400, 'b'), 'h1');
  assert.equal(pointToSquare(375, 375, 400, 400, 'b'), 'a8');

  // Out of bounds
  assert.equal(pointToSquare(-5, 25, 400, 400, 'w'), null);
  assert.equal(pointToSquare(405, 25, 400, 400, 'w'), null);
});

test('buildMoveHistoryPairs groups algebraic moves and appends active turn marker when live', () => {
  const initialPairs = buildMoveHistoryPairs([], 'w', false);
  assert.equal(initialPairs.length, 1);
  assert.equal(initialPairs[0].moveNumber, 1);
  assert.equal(initialPairs[0].pendingTurn, 'w');

  const afterWhite = buildMoveHistoryPairs([makeMove(1, 'e4', 'w')], 'b', false);
  assert.equal(afterWhite.length, 1);
  assert.equal(afterWhite[0].white?.san, 'e4');
  assert.equal(afterWhite[0].black, undefined);
  assert.equal(afterWhite[0].pendingTurn, 'b');

  const afterBlackOver = buildMoveHistoryPairs(
    [makeMove(1, 'e4', 'w'), makeMove(2, 'e5', 'b')],
    'w',
    true
  );
  assert.equal(afterBlackOver.length, 1);
  assert.equal(afterBlackOver[0].pendingTurn, undefined);
});
