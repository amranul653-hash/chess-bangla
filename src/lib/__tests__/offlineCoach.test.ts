import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import {
  analyzeBoardWithCoach,
  answerCoachQuestion,
  detectCoachIntent,
  QUICK_COACH_PROMPTS,
} from '../chess/offlineCoach';

test('analyzeBoardWithCoach evaluates starting position accurately', () => {
  const analysis = analyzeBoardWithCoach(new Chess().fen(), { movesCount: 0 });
  assert.equal(analysis.validFen, true);
  assert.equal(analysis.turn, 'w');
  assert.equal(analysis.legalMovesCount, 20);
  assert.equal(analysis.inCheck, false);
  assert.equal(analysis.isCheckmate, false);
  assert.equal(analysis.phase, 'opening');
  assert.equal(analysis.material.diffWhite, 0);
  assert.equal(analysis.playerThreats.length, 0);
  assert.ok(analysis.bestMove, 'Should recommend an opening move');
  assert.ok(['e4', 'd4', 'Nf3', 'Nc3'].includes(analysis.bestMove!.san));
});

test('analyzeBoardWithCoach finds mate-in-1 and reports checkmate', () => {
  // Scholar's mate setup: Qf3 + Bc4, black just played a6? White plays Qxf7#
  const fen = 'r1bqkbnr/1ppp1ppp/p1n5/4p3/2B1P3/5Q2/PPPP1PPP/RNB1K1NR w KQkq - 0 4';
  const analysis = analyzeBoardWithCoach(fen, { playerColor: 'w', movesCount: 6 });
  assert.equal(analysis.bestMove?.san, 'Qxf7#');
  assert.equal(analysis.bestMove?.isCheckmate, true);

  const replyBn = answerCoachQuestion(
    QUICK_COACH_PROMPTS[0].labelBn,
    { fen, playerColor: 'w', movesCount: 6, isLiveBoard: true },
    'bn'
  );
  assert.ok(replyBn.includes('Qxf7#'));
  assert.ok(replyBn.includes('চেকম্যাট'));
});

test('analyzeBoardWithCoach detects undefended/hanging pieces and warns player', () => {
  // White Queen on e4 is undefended and attacked by Black Knight on c5 (or d6/c3? Wait: c5 -> e4 is valid knight move! e4: file 5 rank 4; c5: file 3 rank 5 -> (-2, +1)!)
  const fen = '4k3/8/8/2n5/4Q3/8/8/4K3 w - - 0 30';
  const analysis = analyzeBoardWithCoach(fen, { playerColor: 'w', movesCount: 58 });
  assert.equal(analysis.phase, 'endgame');
  assert.ok(analysis.playerThreats.length >= 1);
  assert.equal(analysis.playerThreats[0].square, 'e4');
  assert.equal(analysis.playerThreats[0].piece, 'q');
  assert.equal(analysis.playerThreats[0].isUndefended, true);

  const dangerReplyBn = answerCoachQuestion(
    'আমার কোন গুটি বিপদে আছে?',
    { fen, playerColor: 'w', movesCount: 58, isLiveBoard: true },
    'bn'
  );
  assert.ok(dangerReplyBn.includes('e4'));
  assert.ok(dangerReplyBn.includes('মন্ত্রী'));

  const dangerReplyEn = answerCoachQuestion(
    'Which piece is in danger?',
    { fen, playerColor: 'w', movesCount: 58, isLiveBoard: true },
    'en'
  );
  assert.ok(dangerReplyEn.includes('e4'));
  assert.ok(dangerReplyEn.includes('Queen'));
});

test('analyzeBoardWithCoach calculates material advantage and middlegame phase', () => {
  // White has full R+R+B+N+N+Q+8P (36 pts), Black is missing a8 Rook (31 pts) -> +5 White
  const upRookFen = '3qkb1r/ppp1pppp/2n2n2/3p4/3P4/2N1PN2/PPP2PPP/R2QKB1R w KQ - 0 12';
  const analysis = analyzeBoardWithCoach(upRookFen, { movesCount: 24 });
  assert.equal(analysis.material.diffWhite, 5);
  assert.equal(analysis.phase, 'middlegame');

  const posReplyBn = answerCoachQuestion(
    'বর্তমান পজিশন কেমন?',
    { fen: upRookFen, movesCount: 24, isLiveBoard: true },
    'bn'
  );
  assert.ok(posReplyBn.includes('+5'));
  assert.ok(posReplyBn.includes('মিডলগেম'));
});

test('detectCoachIntent and Q&A cover all 4 quick chips + bilingual keywords offline', () => {
  assert.equal(detectCoachIntent('এখন কোন চাল দেওয়া ভালো?'), 'best_move');
  assert.equal(detectCoachIntent('আমার কোন গুটি বিপদে আছে?'), 'threats');
  assert.equal(detectCoachIntent('বর্তমান পজিশন কেমন?'), 'position');
  assert.equal(detectCoachIntent('আমাকে একটি টিপস দিন'), 'tip');
  assert.equal(detectCoachIntent('When is castling illegal?'), 'castling');
  assert.equal(detectCoachIntent('ক্যাসলিং কখন করা যায় না?'), 'castling');
  assert.equal(detectCoachIntent('Explain fork and pin tactics'), 'tactics');
  assert.equal(detectCoachIntent('hello coach'), 'greeting');
  assert.equal(detectCoachIntent('hi'), 'greeting');
  assert.equal(detectCoachIntent('হাই কোচ! কেমন আছেন?'), 'greeting');
  assert.equal(detectCoachIntent('Tell me about the Sicilian defense'), 'openings_named');
  assert.equal(detectCoachIntent('দাবার গুটির পয়েন্ট কত?'), 'piece_values');
  assert.equal(detectCoachIntent('What is en passant and stalemate?'), 'rules_special');
  assert.equal(detectCoachIntent('Tell me about Bangladesh grandmasters'), 'grandmasters_history');

  const fen = new Chess().fen();
  const hiReplyEn = answerCoachQuestion('hi', { fen, movesCount: 0 }, 'en');
  assert.ok(hiReplyEn.includes('Hello'));
  const hiReplyBn = answerCoachQuestion('hi', { fen, movesCount: 0 }, 'bn');
  assert.ok(hiReplyBn.includes('হ্যালো'));

  const gmReplyBn = answerCoachQuestion('বাংলাদেশের গ্র্যান্ডমাস্টার কে?', { fen, movesCount: 0 }, 'bn');
  assert.ok(gmReplyBn.includes('নিয়াজ মোর্শেদ'));

  for (const chip of QUICK_COACH_PROMPTS) {
    const bn = answerCoachQuestion(chip.labelBn, { fen, movesCount: 0 }, 'bn');
    const en = answerCoachQuestion(chip.labelEn, { fen, movesCount: 0 }, 'en');
    assert.ok(bn.length > 20, `Empty Bangla answer for ${chip.id}`);
    assert.ok(en.length > 20, `Empty English answer for ${chip.id}`);
  }
});

test('analyzeBoardWithCoach handles invalid FEN gracefully without throwing', () => {
  const analysis = analyzeBoardWithCoach('not-a-valid-fen', { movesCount: 0 });
  assert.equal(analysis.validFen, false);
  assert.equal(analysis.turn, 'w');
  assert.equal(analysis.legalMovesCount, 20);
});
