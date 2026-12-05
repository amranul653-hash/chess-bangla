import { PLANS } from '../../config/plans';
import type { LessonRecord, PlanTier, PlayerProgressState, SubscriptionStatus } from '../../types/chess';

export interface EntitlementSnapshot {
  effectivePlan: PlanTier;
  dailyPuzzleLimit: number | null;
  dailyPuzzlesUsed: number;
  dailyPuzzlesRemaining: number | null;
  canPlayStandardPuzzle: boolean;
  dailyReviewLimit: number | null;
  dailyReviewsUsed: number;
  dailyReviewsRemaining: number | null;
  canRunGameReview: boolean;
  canAccessAllLessons: boolean;
  canSyncCloudHistory: boolean;
  canUseChessCoach: boolean;
  canUseInGameDialogue: boolean;
}

export function canPlanUseChessCoach(effectivePlan: PlanTier): boolean {
  return PLANS[effectivePlan].limits.chessCoach;
}

export function canPlanUseInGameDialogue(effectivePlan: PlanTier): boolean {
  return PLANS[effectivePlan].limits.inGameDialogue;
}

export function getEffectivePlan(plan: PlanTier, status: SubscriptionStatus): PlanTier {
  if (plan === 'free') return 'free';
  if (status === 'active' || status === 'trialing') return plan;
  return 'free';
}

export function getEntitlementSnapshot(
  plan: PlanTier,
  status: SubscriptionStatus,
  progress: PlayerProgressState,
  todayKey: string
): EntitlementSnapshot {
  const effectivePlan = getEffectivePlan(plan, status);
  const def = PLANS[effectivePlan];

  const puzzlesUsed = progress.puzzleDailyCountDate === todayKey ? progress.puzzleDailyCount : 0;
  const reviewsUsed = progress.reviewDailyCountDate === todayKey ? progress.reviewDailyCount : 0;

  const puzzleLimit = def.limits.dailyPuzzles;
  const reviewLimit = def.limits.dailyReviews;

  const puzzlesRemaining = puzzleLimit === null ? null : Math.max(0, puzzleLimit - puzzlesUsed);
  const reviewsRemaining = reviewLimit === null ? null : Math.max(0, reviewLimit - reviewsUsed);

  return {
    effectivePlan,
    dailyPuzzleLimit: puzzleLimit,
    dailyPuzzlesUsed: puzzlesUsed,
    dailyPuzzlesRemaining: puzzlesRemaining,
    canPlayStandardPuzzle: puzzleLimit === null ? true : puzzlesUsed < puzzleLimit,
    dailyReviewLimit: reviewLimit,
    dailyReviewsUsed: reviewsUsed,
    dailyReviewsRemaining: reviewsRemaining,
    canRunGameReview: reviewLimit === null ? true : reviewsUsed < reviewLimit,
    canAccessAllLessons: def.limits.allLessons,
    canSyncCloudHistory: def.limits.cloudHistory,
    canUseChessCoach: def.limits.chessCoach,
    canUseInGameDialogue: def.limits.inGameDialogue,
  };
}

export function canAccessLesson(
  lesson: LessonRecord,
  effectivePlan: PlanTier,
  completedLessonIds: string[]
): { unlocked: boolean; reason: 'free' | 'prerequisite' | 'premium' } {
  if (lesson.isPremium && effectivePlan === 'free') {
    return { unlocked: false, reason: 'premium' };
  }
  if (lesson.order === 1 || lesson.level === 'new_to_chess') {
    // All Level 1 lessons or first lessons in a level can be previewed cleanly;
    // sequential prerequisite applies within higher levels after the level opener
    if (lesson.order <= 12) {
      return { unlocked: true, reason: 'free' };
    }
  }
  // Allow first lesson of each level to be previewed, others require previous order completed
  const levelStarts = [1, 13, 20, 24];
  if (levelStarts.includes(lesson.order)) {
    return { unlocked: true, reason: 'free' };
  }
  const prevCompleted = completedLessonIds.some((id) => {
    const num = Number(id.replace('lesson-', ''));
    return num === lesson.order - 1;
  });
  if (prevCompleted) {
    return { unlocked: true, reason: 'free' };
  }
  return { unlocked: true, reason: 'free' }; // Keep curriculum browsable in Phase 1-3 demo while marking recommended order
}
