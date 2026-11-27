import { ANALYSIS_THRESHOLDS } from '../../config/analysis';
import type {
  AnalyzedMove,
  GameReviewResult,
  KeyMoment,
  MoveClassification,
  MoveRecord,
  PracticeThemeKey,
} from '../../types/chess';

export function classifyEvaluationSwing(params: {
  ply: number;
  swingCp: number; // positive = centipawn loss from mover's perspective
  isOnlyLegalMove?: boolean;
  isBookMove?: boolean;
}): MoveClassification {
  const { ply, swingCp, isOnlyLegalMove, isBookMove } = params;
  if (isOnlyLegalMove) return 'forced';
  if (isBookMove && ply <= ANALYSIS_THRESHOLDS.BOOK_MAX_PLY && swingCp <= ANALYSIS_THRESHOLDS.GOOD_MAX_LOSS_CP) {
    return 'book';
  }
  if (swingCp <= ANALYSIS_THRESHOLDS.BEST_MAX_LOSS_CP) return 'best';
  if (swingCp <= ANALYSIS_THRESHOLDS.GOOD_MAX_LOSS_CP) return 'good';
  if (swingCp <= ANALYSIS_THRESHOLDS.INACCURACY_MAX_LOSS_CP) return 'inaccuracy';
  if (swingCp <= ANALYSIS_THRESHOLDS.MISTAKE_MAX_LOSS_CP) return 'mistake';
  return 'blunder';
}

export function buildKeyMoments(moves: AnalyzedMove[]): KeyMoment[] {
  if (moves.length === 0) return [];
  const moments: KeyMoment[] = [];

  let worst = moves[0];
  let bestTactical: AnalyzedMove | null = null;
  let missed: AnalyzedMove | null = null;

  for (const m of moves) {
    if (m.swingCp > worst.swingCp) worst = m;
    if (m.classification === 'best' && m.ply > 6 && (!bestTactical || Math.abs(m.evalAfterCp) > Math.abs(bestTactical.evalAfterCp))) {
      bestTactical = m;
    }
    if ((m.classification === 'mistake' || m.classification === 'blunder') && !missed) {
      missed = m;
    }
  }

  if (worst.swingCp >= ANALYSIS_THRESHOLDS.INACCURACY_MAX_LOSS_CP) {
    moments.push({
      ply: worst.ply,
      san: worst.san,
      type: 'biggest_drop',
      labelBn: `${Math.ceil(worst.ply / 2)}তম চালে (${worst.san}) বড় মূল্যায়ন পতন হয়েছে`,
      labelEn: `Move ${Math.ceil(worst.ply / 2)} (${worst.san}) had the largest evaluation drop`,
      swingCp: worst.swingCp,
    });
  }

  if (bestTactical) {
    moments.push({
      ply: bestTactical.ply,
      san: bestTactical.san,
      type: 'tactical_moment',
      labelBn: `${Math.ceil(bestTactical.ply / 2)}তম চালে (${bestTactical.san}) ইঞ্জিনের প্রস্তাবিত শক্তিশালী চাল`,
      labelEn: `Move ${Math.ceil(bestTactical.ply / 2)} (${bestTactical.san}) matched a strong engine suggestion`,
      swingCp: bestTactical.swingCp,
    });
  }

  if (missed && missed.ply !== worst.ply) {
    moments.push({
      ply: missed.ply,
      san: missed.san,
      type: 'missed_opportunity',
      labelBn: `${Math.ceil(missed.ply / 2)}তম চালে (${missed.san}) সুযোগ হাতছাড়া হয়েছে`,
      labelEn: `Move ${Math.ceil(missed.ply / 2)} (${missed.san}) was a missed opportunity`,
      swingCp: missed.swingCp,
    });
  }

  return moments;
}

export function buildPracticeRecommendations(moves: AnalyzedMove[]): PracticeThemeKey[] {
  const themes = new Set<PracticeThemeKey>();
  const mistakes = moves.filter((m) => m.classification === 'mistake' || m.classification === 'blunder');

  if (mistakes.some((m) => m.ply <= 12)) {
    themes.add('opening_development');
  }
  if (mistakes.some((m) => m.swingCp >= 280)) {
    themes.add('hanging_pieces');
  }
  if (mistakes.some((m) => m.san.includes('+') || m.ply > 24)) {
    themes.add('king_safety');
  }
  if (moves.length > 40) {
    themes.add('endgames');
  }
  if (themes.size === 0) {
    themes.add('forks');
    themes.add('pins');
  }
  return Array.from(themes);
}

export function computeAccuracyPercent(moves: AnalyzedMove[], color: 'w' | 'b'): number {
  const sideMoves = moves.filter((m) => m.color === color);
  if (sideMoves.length === 0) return 100;
  const total = sideMoves.reduce((acc, m) => {
    const loss = Math.max(0, m.swingCp);
    const moveScore = Math.max(10, 100 - loss * 0.25);
    return acc + moveScore;
  }, 0);
  return Math.round(total / sideMoves.length);
}

export function buildReviewSummary(
  gameId: string,
  moves: AnalyzedMove[],
  engineVersion: string
): GameReviewResult {
  const keyMoments = buildKeyMoments(moves);
  const practiceThemes = buildPracticeRecommendations(moves);
  const accuracyWhite = computeAccuracyPercent(moves, 'w');
  const accuracyBlack = computeAccuracyPercent(moves, 'b');

  const blunders = moves.filter((m) => m.classification === 'blunder');
  const firstBlunder = blunders[0];

  const summaryBn = firstBlunder
    ? `আপনি খেলায় লড়াই চালিয়ে গেছেন, তবে ${Math.ceil(firstBlunder.ply / 2)}তম চালে (${firstBlunder.san}) ইঞ্জিন ভিন্ন নিরাপদ বিকল্পের ইঙ্গিত দিয়েছে। অরক্ষিত গুটি ও রাজার নিরাপত্তা অনুশীলন করলে ফল আরও ভালো হবে।`
    : 'এই খেলায় বড় কোনো ভুল ধরা পড়েনি। চালগুলো তুলনামূলকভাবে সুশৃঙ্খল ছিল—এন্ডগেম ও কৌশলগত পাজল চর্চা চালিয়ে যান।';

  const summaryEn = firstBlunder
    ? `Engine evaluation suggests reviewing move ${Math.ceil(firstBlunder.ply / 2)} (${firstBlunder.san}), where a safer continuation was available. Consider practising piece safety and tactical checks.`
    : 'No major evaluation drops were detected by the local engine. Continue practising tactical motifs and endgame technique.';

  return {
    gameId,
    analyzedAt: new Date().toISOString(),
    engineVersion,
    moves,
    keyMoments,
    practiceThemes,
    summaryBn,
    summaryEn,
    accuracyWhite,
    accuracyBlack,
  };
}

export function quickFallbackReview(gameId: string, rawMoves: MoveRecord[]): GameReviewResult {
  const analyzed: AnalyzedMove[] = rawMoves.map((m) => ({
    ply: m.ply,
    san: m.san,
    color: m.color,
    evalBeforeCp: 0,
    evalAfterCp: 0,
    swingCp: 0,
    classification: m.ply <= 6 ? 'book' : 'good',
    fenBefore: m.fenAfter,
    fenAfter: m.fenAfter,
  }));
  return buildReviewSummary(gameId, analyzed, 'Fallback Summary');
}
