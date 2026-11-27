import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatBoardLevelLabel,
  formatBoardTurnLabel,
  toBengaliDigits,
} from '../chess/turnLabels';
import { pickSmartMoveHint } from '../chess/moveHint';

test('toBengaliDigits converts multi-digit numbers accurately', () => {
  assert.equal(toBengaliDigits(1), '১');
  assert.equal(toBengaliDigits(10), '১০');
  assert.equal(toBengaliDigits(248), '২৪৮');
});

test('formatBoardLevelLabel returns Beginner Level in local/easy and adapts in computer modes', () => {
  assert.equal(formatBoardLevelLabel('local', 'easy', 'bn'), 'শিক্ষানবিস স্তর');
  assert.equal(formatBoardLevelLabel('local', 'easy', 'en'), 'BEGINNER LEVEL');
  assert.equal(formatBoardLevelLabel('computer', 'medium', 'en'), 'INTERMEDIATE LEVEL');
  assert.equal(formatBoardLevelLabel('computer', 'hard', 'bn'), 'উন্নত স্তর');
});

test('formatBoardTurnLabel formats move number and active side in Bangla and English', () => {
  assert.equal(
    formatBoardTurnLabel({ moveCount: 0, turn: 'w', isGameOver: false, language: 'bn' }),
    '১. সাদার চাল'
  );
  assert.equal(
    formatBoardTurnLabel({ moveCount: 0, turn: 'w', isGameOver: false, language: 'en' }),
    "1. White's move"
  );
  assert.equal(
    formatBoardTurnLabel({ moveCount: 1, turn: 'b', isGameOver: false, language: 'bn' }),
    '১. কালোর চাল'
  );
  assert.equal(
    formatBoardTurnLabel({ moveCount: 2, turn: 'w', isGameOver: false, language: 'en' }),
    "2. White's move"
  );
  assert.equal(
    formatBoardTurnLabel({
      moveCount: 8,
      turn: 'w',
      isGameOver: true,
      result: '0-1',
      language: 'en',
    }),
    'Game Over · 0-1'
  );
});

test('pickSmartMoveHint recommends natural central or developing move after 1. e4 e5', () => {
  const hint = pickSmartMoveHint('rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq e6 0 2');
  assert.ok(hint);
  assert.notEqual(hint.from[0], 'a');
  assert.notEqual(hint.from[0], 'h');
});
