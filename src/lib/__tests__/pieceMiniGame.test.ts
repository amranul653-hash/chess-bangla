import test from 'node:test';
import assert from 'node:assert/strict';
import type { Square } from 'chess.js';
import { PIECE_MINI_GAMES, PIECE_MINI_GAME_BY_ID } from '../../data/pieceMiniGames';
import {
  attemptMiniGameMove,
  createInitialMiniGameState,
  getMiniGameLegalMoves,
  type PieceMiniGameId,
} from '../chess/pieceMiniGame';

const EXPECTED_SOLUTIONS: Record<PieceMiniGameId, Square[]> = {
  pawn: ['e4', 'd5', 'e6', 'f7'],
  rook: ['d7', 'h7', 'h2'],
  knight: ['e6', 'g5', 'f3'],
  bishop: ['g7', 'h6', 'c1'],
  queen: ['d8', 'h4', 'b4'],
  king: ['e5', 'f5', 'g6'],
};

test('all 6 piece mini-games are defined and solvable end-to-end', () => {
  assert.equal(PIECE_MINI_GAMES.length, 6);
  const ids = PIECE_MINI_GAMES.map((g) => g.id);
  assert.deepEqual(ids, ['pawn', 'rook', 'knight', 'bishop', 'queen', 'king']);

  for (const config of PIECE_MINI_GAMES) {
    assert.ok(config.targets.length >= 1 && config.targets.length <= 3);
    assert.ok(config.introBannerBn.length > 20);
    assert.ok(config.introBannerEn.length > 20);

    let state = createInitialMiniGameState(config);
    const solution = EXPECTED_SOLUTIONS[config.id];
    assert.ok(solution && solution.length > 0);

    for (let i = 0; i < solution.length; i++) {
      const moveSq = solution[i];
      const res = attemptMiniGameMove(state, moveSq);
      assert.equal(
        res.valid,
        true,
        `${config.id} step ${i + 1} (${state.pieceSquare} -> ${moveSq}) should be valid: ${res.feedbackEn}`
      );
      state = res.nextState;
      if (i === solution.length - 1) {
        assert.equal(res.completed, true, `${config.id} should complete on final capture`);
        assert.equal(res.feedbackBn, 'অভিনন্দন! লেসন সম্পন্ন হয়েছে');
      } else {
        assert.equal(res.completed, false);
      }
    }

    assert.equal(state.completed, true);
    assert.equal(state.targets.every((t) => t.captured), true);
  }
});

test('sliding pieces respect target blockers and stop at target squares', () => {
  const rookState = createInitialMiniGameState(PIECE_MINI_GAME_BY_ID.rook);
  const rookMoves = getMiniGameLegalMoves(rookState).map((m) => m.square);
  assert.ok(rookMoves.includes('d7'), 'Rook can capture d7');
  assert.ok(!rookMoves.includes('d8'), 'Rook cannot jump past d7 to d8');
  assert.ok(rookMoves.includes('a4'));
  assert.ok(rookMoves.includes('h4'));
  assert.ok(rookMoves.includes('d1'));

  const bishopState = createInitialMiniGameState(PIECE_MINI_GAME_BY_ID.bishop);
  const bishopMoves = getMiniGameLegalMoves(bishopState).map((m) => m.square);
  assert.ok(bishopMoves.includes('g7'), 'Bishop can capture g7');
  assert.ok(!bishopMoves.includes('h8'), 'Bishop cannot jump past g7 to h8');
});

test('invalid move attempts return piece-specific Bangla and English hints', () => {
  // Pawn diagonal empty square, backward, sideways, and straight capture
  const pawnStart = createInitialMiniGameState(PIECE_MINI_GAME_BY_ID.pawn);
  const pawnDiagEmpty = attemptMiniGameMove(pawnStart, 'd3');
  assert.equal(pawnDiagEmpty.valid, false);
  assert.ok(pawnDiagEmpty.feedbackBn.includes('কোণাকুণি'));

  const pawnSide = attemptMiniGameMove(pawnStart, 'f2');
  assert.equal(pawnSide.valid, false);
  assert.ok(pawnSide.feedbackBn.includes('পাশে'));

  const pawnBackward = attemptMiniGameMove(pawnStart, 'e1');
  assert.equal(pawnBackward.valid, false);
  assert.ok(pawnBackward.feedbackBn.includes('পেছনে'));

  // Rook diagonal & jump
  const rookStart = createInitialMiniGameState(PIECE_MINI_GAME_BY_ID.rook);
  const rookDiag = attemptMiniGameMove(rookStart, 'e5');
  assert.equal(rookDiag.valid, false);
  assert.ok(rookDiag.feedbackBn.includes('কোণাকুণি'));

  const rookJump = attemptMiniGameMove(rookStart, 'd8');
  assert.equal(rookJump.valid, false);
  assert.ok(rookJump.feedbackBn.includes('লাফ'));

  // Knight non-L
  const knightStart = createInitialMiniGameState(PIECE_MINI_GAME_BY_ID.knight);
  const knightStraight = attemptMiniGameMove(knightStart, 'd5');
  assert.equal(knightStraight.valid, false);
  assert.ok(knightStraight.feedbackBn.includes('L'));

  // Bishop straight
  const bishopStart = createInitialMiniGameState(PIECE_MINI_GAME_BY_ID.bishop);
  const bishopStraight = attemptMiniGameMove(bishopStart, 'd5');
  assert.equal(bishopStraight.valid, false);
  assert.ok(bishopStraight.feedbackBn.includes('সোজা'));

  // Queen L-shape
  const queenStart = createInitialMiniGameState(PIECE_MINI_GAME_BY_ID.queen);
  const queenKnightMove = attemptMiniGameMove(queenStart, 'e6');
  assert.equal(queenKnightMove.valid, false);
  assert.ok(queenKnightMove.feedbackBn.includes('L'));

  // King 2 squares
  const kingStart = createInitialMiniGameState(PIECE_MINI_GAME_BY_ID.king);
  const kingTooFar = attemptMiniGameMove(kingStart, 'd6');
  assert.equal(kingTooFar.valid, false);
  assert.ok(kingTooFar.feedbackBn.includes('১ ঘর'));
});

test('pawn soft-lock is detected if player walks past a remaining target', () => {
  let state = createInitialMiniGameState(PIECE_MINI_GAME_BY_ID.pawn);
  state = attemptMiniGameMove(state, 'e4').nextState;
  const overshoot = attemptMiniGameMove(state, 'e5');
  assert.equal(overshoot.valid, true);
  assert.equal(overshoot.softLocked, true);
  assert.ok(overshoot.feedbackBn.includes('পেছনে'));
});
