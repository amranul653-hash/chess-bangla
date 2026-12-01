import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import {
  buildOpponentDialogue,
  computeUndoTransition,
  getOpponentPersona,
  groupMovesForHorizontalBar,
} from '../chess/activeGameDialogue';
import { tryMakeMove } from '../chess/rules';
import type { MoveRecord } from '../../types/chess';

function playSequence(sans: string[]): MoveRecord[] {
  const chess = new Chess();
  const records: MoveRecord[] = [];
  for (let i = 0; i < sans.length; i++) {
    const verbose = chess.moves({ verbose: true }).find((m) => m.san === sans[i]);
    assert.ok(verbose, `Move ${sans[i]} should be legal`);
    const out = tryMakeMove(chess.fen(), verbose.from, verbose.to, verbose.promotion as 'q' | undefined);
    assert.equal(out.valid, true);
    assert.ok(out.record);
    chess.load(out.nextFen);
    records.push({ ...out.record, ply: i + 1 });
  }
  return records;
}

test('getOpponentPersona maps Zach to Easy bot and provides bilingual metadata', () => {
  const zach = getOpponentPersona('computer', 'easy');
  assert.equal(zach.id, 'zach');
  assert.equal(zach.nameEn, 'Zach');
  assert.ok(zach.nameBn.includes('জ্যাক'));

  const coach = getOpponentPersona('coach', 'medium');
  assert.equal(coach.id, 'coach');
});

test('buildOpponentDialogue greets on move 0, prioritizes hints, and reacts to checkmate', () => {
  const zach = getOpponentPersona('computer', 'easy');
  const greetingEn = buildOpponentDialogue({
    mode: 'computer',
    difficulty: 'easy',
    language: 'en',
    moves: [],
    turn: 'w',
    humanColor: 'w',
    inCheck: false,
    isGameOver: false,
    isThinking: false,
    personaName: zach.nameEn,
  });
  assert.equal(greetingEn, "Hi, I'm Zach! Let's play!");

  const greetingBn = buildOpponentDialogue({
    mode: 'computer',
    difficulty: 'easy',
    language: 'bn',
    moves: [],
    turn: 'w',
    humanColor: 'w',
    inCheck: false,
    isGameOver: false,
    isThinking: false,
    personaName: zach.nameBn,
  });
  assert.ok(greetingBn.includes('জ্যাক'));

  const withHint = buildOpponentDialogue({
    mode: 'computer',
    difficulty: 'easy',
    language: 'en',
    moves: [],
    turn: 'w',
    humanColor: 'w',
    inCheck: false,
    isGameOver: false,
    isThinking: false,
    hintMessage: 'Hint: Nf3 (g1 → f3)',
    personaName: zach.nameEn,
  });
  assert.equal(withHint, 'Hint: Nf3 (g1 → f3)');

  const checkmateWin = buildOpponentDialogue({
    mode: 'computer',
    difficulty: 'easy',
    language: 'bn',
    moves: [],
    turn: 'b',
    humanColor: 'w',
    inCheck: true,
    isGameOver: true,
    result: '1-0',
    reason: 'checkmate',
    isThinking: false,
    personaName: zach.nameBn,
  });
  assert.ok(checkmateWin.includes('কিস্তিমাত'));
});

test('computeUndoTransition reverts 1 ply in local and human+bot pair in computer mode', () => {
  const moves = playSequence(['e4', 'e6', 'Nc3', 'd5']);

  const localUndo = computeUndoTransition(moves, 'local', 'w', false);
  assert.equal(localUndo.canUndo, true);
  assert.equal(localUndo.nextMoves.length, 3);
  assert.equal(localUndo.nextMoves[2].san, 'Nc3');

  // After White (e4->Nc3) and Black bot (d5), human White undoing goes back 2 plies to before Nc3
  const botUndo = computeUndoTransition(moves, 'computer', 'w', false);
  assert.equal(botUndo.canUndo, true);
  assert.equal(botUndo.nextMoves.length, 2);
  assert.equal(botUndo.nextMoves[1].san, 'e6');

  // Cannot undo online or when game over
  assert.equal(computeUndoTransition(moves, 'online', 'w', false).canUndo, false);
  assert.equal(computeUndoTransition(moves, 'local', 'w', true).canUndo, false);
});

test('groupMovesForHorizontalBar pairs white and black moves in sequence', () => {
  const moves = playSequence(['e4', 'e6', 'Nc3']);
  const groups = groupMovesForHorizontalBar(moves);
  assert.equal(groups.length, 2);
  assert.equal(groups[0].moveNumber, 1);
  assert.equal(groups[0].white?.san, 'e4');
  assert.equal(groups[0].black?.san, 'e6');
  assert.equal(groups[1].moveNumber, 2);
  assert.equal(groups[1].white?.san, 'Nc3');
  assert.equal(groups[1].black, undefined);
});
