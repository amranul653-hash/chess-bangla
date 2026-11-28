import type { PuzzleDifficulty, PuzzleRecord } from '../../types/chess';

export interface PuzzleLevelGroup {
  levelNumber: number;
  titleBn: string;
  titleEn: string;
  subtitleBn: string;
  subtitleEn: string;
  difficulty: PuzzleDifficulty;
  puzzles: PuzzleRecord[];
  solvedCount: number;
  totalCount: number;
  isCompleted: boolean;
  isUnlocked: boolean;
  nextUnsolvedIndex: number;
}

interface LevelBlueprint {
  levelNumber: number;
  titleBn: string;
  titleEn: string;
  subtitleBn: string;
  subtitleEn: string;
  difficulty: PuzzleDifficulty;
  puzzleIds: string[];
}

const LEVEL_BLUEPRINTS: LevelBlueprint[] = [
  {
    levelNumber: 1,
    titleBn: 'মৌলিক কিস্তিমাত ও প্রোমোশন',
    titleEn: 'First Mates & Promotion',
    subtitleBn: 'ব্যাক-র‍্যাংক কিস্তিমাত ও পায়াদা রূপান্তর',
    subtitleEn: 'Back-rank mate & pawn promotion fundamentals',
    difficulty: 'beginner',
    puzzleIds: ['puzzle-1', 'puzzle-14'],
  },
  {
    levelNumber: 2,
    titleBn: 'অরক্ষিত গুটি জয়',
    titleEn: 'Win Hanging Pieces',
    subtitleBn: 'f7 দুর্বলতা ও মুক্ত মন্ত্রী ক্যাপচার',
    subtitleEn: 'Spot undefended targets and f7 attacks',
    difficulty: 'beginner',
    puzzleIds: ['puzzle-2', 'puzzle-3'],
  },
  {
    levelNumber: 3,
    titleBn: 'তীব্র দৃষ্টি ও ডায়াগোনাল আঘাত',
    titleEn: 'Tactical Strikes',
    subtitleBn: 'ঘোড়া ও গজের অপ্রত্যাশিত আক্রমণ',
    subtitleEn: 'Sharp Knight leaps and Bishop diagonals',
    difficulty: 'beginner',
    puzzleIds: ['puzzle-4', 'puzzle-8', 'puzzle-10'],
  },
  {
    levelNumber: 4,
    titleBn: 'পিন ও দ্বিমুখী ফর্ক',
    titleEn: 'Pins & Royal Forks',
    subtitleBn: 'এক চালে দুই গুটি আক্রমণের কৌশল',
    subtitleEn: 'Double attacks and diagonal pins',
    difficulty: 'beginner',
    puzzleIds: ['puzzle-6', 'puzzle-5'],
  },
  {
    levelNumber: 5,
    titleBn: 'দুই চালের সমন্বয়',
    titleEn: 'Two-Move Combinations',
    subtitleBn: 'ল্যাডার মেট ও প্রতিরক্ষা ভেঙে দেওয়া',
    subtitleEn: 'Ladder mate and deflection tactics',
    difficulty: 'intermediate',
    puzzleIds: ['puzzle-11', 'puzzle-12'],
  },
  {
    levelNumber: 6,
    titleBn: 'মাস্টার প্যাটার্ন',
    titleEn: 'Master Combinations',
    subtitleBn: 'ডিসকভার্ড চেক ও সমন্বিত কিস্তিমাত',
    subtitleEn: 'Discovered attacks and coordinated mate in 2',
    difficulty: 'advanced',
    puzzleIds: ['puzzle-13', 'puzzle-16'],
  },
];

export function buildPuzzleLevels(
  puzzles: PuzzleRecord[],
  solvedPuzzleIds: string[]
): PuzzleLevelGroup[] {
  const solvedSet = new Set(solvedPuzzleIds);
  const byId = new Map(puzzles.filter((p) => p.isPublished).map((p) => [p.id, p]));
  const assignedIds = new Set<string>();

  const groups: PuzzleLevelGroup[] = [];
  let prevLevelCompleted = true;

  for (const bp of LEVEL_BLUEPRINTS) {
    const levelPuzzles = bp.puzzleIds
      .map((id) => byId.get(id))
      .filter((p): p is PuzzleRecord => Boolean(p));

    if (levelPuzzles.length === 0) continue;
    levelPuzzles.forEach((p) => assignedIds.add(p.id));

    const solvedCount = levelPuzzles.filter((p) => solvedSet.has(p.id)).length;
    const isCompleted = solvedCount === levelPuzzles.length;
    const isUnlocked = bp.levelNumber === 1 || prevLevelCompleted || solvedCount > 0;
    const nextUnsolvedIndex = Math.max(
      0,
      levelPuzzles.findIndex((p) => !solvedSet.has(p.id))
    );

    groups.push({
      levelNumber: bp.levelNumber,
      titleBn: bp.titleBn,
      titleEn: bp.titleEn,
      subtitleBn: bp.subtitleBn,
      subtitleEn: bp.subtitleEn,
      difficulty: bp.difficulty,
      puzzles: levelPuzzles,
      solvedCount,
      totalCount: levelPuzzles.length,
      isCompleted,
      isUnlocked,
      nextUnsolvedIndex,
    });

    prevLevelCompleted = isCompleted;
  }

  // Fallback bucket if any additional published puzzles exist outside blueprints
  const remaining = puzzles.filter((p) => p.isPublished && !assignedIds.has(p.id));
  if (remaining.length > 0) {
    const solvedCount = remaining.filter((p) => solvedSet.has(p.id)).length;
    const isCompleted = solvedCount === remaining.length;
    groups.push({
      levelNumber: groups.length + 1,
      titleBn: 'অতিরিক্ত চ্যালেঞ্জ',
      titleEn: 'Bonus Tactics',
      subtitleBn: 'বাড়তি কৌশলগত পাজল',
      subtitleEn: 'Extra tactical challenges',
      difficulty: 'advanced',
      puzzles: remaining,
      solvedCount,
      totalCount: remaining.length,
      isCompleted,
      isUnlocked: groups.length === 0 || prevLevelCompleted || solvedCount > 0,
      nextUnsolvedIndex: Math.max(0, remaining.findIndex((p) => !solvedSet.has(p.id))),
    });
  }

  return groups;
}
