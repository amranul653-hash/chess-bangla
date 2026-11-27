import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { getBoardStatus, getLegalMovesForSquare, tryMakeMove } from '../chess/rules';
import { applyMoveToClock, createInitialClockState, tickClock } from '../chess/clock';
import { calculateEloUpdate } from '../chess/rating';
import { validatePuzzleMove } from '../chess/puzzles';
import { PUZZLES_DATA } from '../../data/puzzles';
import { classifyEvaluationSwing } from '../chess/review';

test('legal move validation rejects illegal moves and allows legal opening moves', () => {
  const startFen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  const legalE2 = getLegalMovesForSquare(startFen, 'e2');
  assert.equal(legalE2.length, 2);
  assert.ok(legalE2.some((m) => m.square === 'e3'));
  assert.ok(legalE2.some((m) => m.square === 'e4'));

  const illegal = tryMakeMove(startFen, 'e2', 'e5');
  assert.equal(illegal.valid, false);

  const valid = tryMakeMove(startFen, 'e2', 'e4');
  assert.equal(valid.valid, true);
  assert.equal(valid.record?.san, 'e4');
});

test('castling, promotion, and checkmate state detection work via chess.js', () => {
  // Kingside castling
  const castleFen = 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1';
  const castled = tryMakeMove(castleFen, 'e1', 'g1');
  assert.equal(castled.valid, true);
  assert.equal(castled.record?.san, 'O-O');

  // Pawn promotion
  const promoFen = '8/4P3/4k3/8/8/4K3/8/8 w - - 0 1';
  const promoted = tryMakeMove(promoFen, 'e7', 'e8', 'q');
  assert.equal(promoted.valid, true);
  assert.equal(promoted.record?.promotion, 'q');

  // Scholar's mate checkmate
  const preMate = 'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5Q2/PPPP1PPP/RNB1K1NR w KQkq - 4 4';
  const mate = tryMakeMove(preMate, 'f3', 'f7');
  assert.equal(mate.valid, true);
  assert.equal(mate.status.isGameOver, true);
  assert.equal(mate.status.reason, 'checkmate');
  assert.equal(mate.status.result, '1-0');

  // Stalemate
  const staleFen = '7k/5Q2/6K1/8/8/8/8/8 b - - 0 1';
  const status = getBoardStatus(staleFen);
  assert.equal(status.isGameOver, true);
  assert.equal(status.reason, 'stalemate');
  assert.equal(status.result, '1/2-1/2');
});

test('chess clock starts after White first move, adds increment, and detects timeout', () => {
  let clock = createInitialClockState('15_10');
  assert.equal(clock.running, false);
  assert.equal(clock.whiteMs, 15 * 60 * 1000);

  // White plays move 1 -> Black clock starts running
  clock = applyMoveToClock(clock, 'w', 1, 1000);
  assert.equal(clock.running, true);
  assert.equal(clock.activeColor, 'b');

  // Black thinks 5s and plays move 2 -> increment (+10s) added to Black
  clock = applyMoveToClock(clock, 'b', 2, 6000);
  assert.equal(clock.blackMs, 15 * 60 * 1000 - 5000 + 10000);
  assert.equal(clock.activeColor, 'w');

  // Timeout check
  const expired = tickClock(
    { ...createInitialClockState('3m'), running: true, activeColor: 'w', whiteMs: 200, lastTickAt: 1000 },
    1500
  );
  assert.equal(expired.whiteMs, 0);
  assert.equal(expired.timedOutColor, 'w');
  assert.equal(expired.running, false);
});

test('all published puzzles in PUZZLES_DATA have valid FEN and playable solution sequence', () => {
  const published = PUZZLES_DATA.filter((p) => p.isPublished);
  assert.ok(published.length >= 12);

  for (const puzzle of published) {
    const first = validatePuzzleMove(
      puzzle,
      puzzle.fen,
      0,
      'a1',
      'a1'
    );
    assert.equal(first.legal, false);
    // Verify solution SAN strings are valid moves in chess.js
    const c = new Chess(puzzle.fen);
    for (const san of puzzle.solution) {
      const mv = c.move(san);
      assert.ok(mv, `Puzzle ${puzzle.id} has invalid SAN move ${san}`);
    }
  }
});

test('Elo rating updates only on rated games and respects K-factor', () => {
  const casual = calculateEloUpdate({
    whiteRating: 1000,
    blackRating: 1000,
    whiteGamesPlayed: 5,
    blackGamesPlayed: 5,
    result: '1-0',
    rated: false,
  });
  assert.equal(casual.whiteDelta, 0);

  const rated = calculateEloUpdate({
    whiteRating: 1000,
    blackRating: 1000,
    whiteGamesPlayed: 5,
    blackGamesPlayed: 5,
    result: '1-0',
    rated: true,
  });
  assert.equal(rated.whiteAfter, 1020);
  assert.equal(rated.blackAfter, 980);
});

test('review classification maps centipawn swing accurately', () => {
  assert.equal(classifyEvaluationSwing({ ply: 2, swingCp: 10, isBookMove: true }), 'book');
  assert.equal(classifyEvaluationSwing({ ply: 10, swingCp: 5 }), 'best');
  assert.equal(classifyEvaluationSwing({ ply: 10, swingCp: 35 }), 'good');
  assert.equal(classifyEvaluationSwing({ ply: 10, swingCp: 100 }), 'inaccuracy');
  assert.equal(classifyEvaluationSwing({ ply: 10, swingCp: 200 }), 'mistake');
  assert.equal(classifyEvaluationSwing({ ply: 10, swingCp: 450 }), 'blunder');
  assert.equal(classifyEvaluationSwing({ ply: 10, swingCp: 500, isOnlyLegalMove: true }), 'forced');
});
