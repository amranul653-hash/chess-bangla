export const XP_REWARDS = {
  COMPLETE_LESSON: 30,
  PASS_LESSON_QUIZ: 20,
  SOLVE_PUZZLE: 15,
  SOLVE_DAILY_PUZZLE: 35,
  FINISH_GAME: 25,
  WIN_GAME_BONUS: 15,
  REVIEW_GAME: 15,
} as const;

export interface RankLevel {
  level: number;
  minXp: number;
  titleBn: string;
  titleEn: string;
}

export const RANK_LEVELS: RankLevel[] = [
  { level: 1, minXp: 0, titleBn: 'বোড়ে অভিযাত্রী', titleEn: 'Pawn Starter' },
  { level: 2, minXp: 100, titleBn: 'ছক অন্বেষক', titleEn: 'Board Explorer' },
  { level: 3, minXp: 250, titleBn: 'কৌশল শিক্ষার্থী', titleEn: 'Tactical Learner' },
  { level: 4, minXp: 450, titleBn: 'ঘোড়া চালক', titleEn: 'Knight Navigator' },
  { level: 5, minXp: 700, titleBn: 'গজ নির্মাতা', titleEn: 'Bishop Builder' },
  { level: 6, minXp: 1000, titleBn: 'নৌকা ধাবক', titleEn: 'Rook Runner' },
  { level: 7, minXp: 1350, titleBn: 'মন্ত্রীর পথ', titleEn: "Queen's Path" },
  { level: 8, minXp: 1750, titleBn: 'এন্ডগেম চিন্তাবিদ', titleEn: 'Endgame Thinker' },
  { level: 9, minXp: 2200, titleBn: 'কৌশলী খেলোয়াড়', titleEn: 'Strategic Player' },
  { level: 10, minXp: 2800, titleBn: 'Chess বাংলা মাস্টার', titleEn: 'Chess বাংলা Master' },
];

export function getLevelForXp(xp: number): {
  current: RankLevel;
  next: RankLevel | null;
  progressPercent: number;
  xpToNext: number;
} {
  let current = RANK_LEVELS[0];
  for (const rank of RANK_LEVELS) {
    if (xp >= rank.minXp) {
      current = rank;
    }
  }
  const nextIndex = RANK_LEVELS.findIndex((r) => r.level === current.level) + 1;
  const next = nextIndex < RANK_LEVELS.length ? RANK_LEVELS[nextIndex] : null;
  if (!next) {
    return { current, next: null, progressPercent: 100, xpToNext: 0 };
  }
  const span = next.minXp - current.minXp;
  const gained = Math.max(0, xp - current.minXp);
  return {
    current,
    next,
    progressPercent: Math.min(100, Math.round((gained / span) * 100)),
    xpToNext: Math.max(0, next.minXp - xp),
  };
}
