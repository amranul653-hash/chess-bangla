import { Chess } from 'chess.js';
import type { LessonRecord, PuzzleRecord } from '../../types/chess';
import { canAccessLesson } from './entitlements';

export interface PuzzleMilestoneTile {
  tileNumber: number;
  state: 'done' | 'current' | 'locked';
  puzzle: PuzzleRecord;
  levelNumber: number;
}

export interface PuzzleMilestonePathResult {
  tiles: PuzzleMilestoneTile[];
  currentTileNumber: number;
  milestoneTarget: number;
  solvedCount: number;
  progressPercent: number;
}

export function buildPuzzleMilestonePath(
  puzzles: PuzzleRecord[],
  solvedPuzzleIds: string[],
  activeTileNumber?: number
): PuzzleMilestonePathResult {
  const published = puzzles.filter((p) => p.isPublished);
  const solvedSet = new Set(solvedPuzzleIds);

  // Order puzzles from easiest rating upward so the 1..10 trail scales cleanly
  const ordered = [...published].sort((a, b) => a.rating - b.rating);
  const pool = ordered.length > 0 ? ordered : puzzles;

  const totalTiles = 10;
  const sliced: PuzzleRecord[] = [];
  for (let i = 0; i < totalTiles; i++) {
    sliced.push(pool[i % pool.length]);
  }

  let firstUnsolvedTile = sliced.findIndex((p) => !solvedSet.has(p.id)) + 1;
  if (firstUnsolvedTile <= 0) {
    firstUnsolvedTile = totalTiles;
  }

  const currentTileNumber =
    activeTileNumber && activeTileNumber >= 1 && activeTileNumber <= totalTiles
      ? activeTileNumber
      : firstUnsolvedTile;

  const tiles: PuzzleMilestoneTile[] = sliced.map((puzzle, idx) => {
    const tileNumber = idx + 1;
    const isSolved = solvedSet.has(puzzle.id);
    const state: 'done' | 'current' | 'locked' =
      tileNumber === currentTileNumber
        ? 'current'
        : isSolved
        ? 'done'
        : tileNumber < firstUnsolvedTile
        ? 'done'
        : 'locked';
    return {
      tileNumber,
      state,
      puzzle,
      levelNumber: Math.min(6, Math.floor(idx / 2) + 1),
    };
  });

  const solvedCount = tiles.filter((t) => solvedSet.has(t.puzzle.id)).length;
  const milestoneTarget = solvedCount < 5 ? 5 : 10;
  const progressPercent = Math.min(100, Math.round((solvedCount / milestoneTarget) * 100));

  return {
    tiles,
    currentTileNumber,
    milestoneTarget,
    solvedCount,
    progressPercent,
  };
}

export interface PuzzleTimelineState {
  fens: string[];
  cursor: number;
}

export function createPuzzleTimeline(initialFen: string): PuzzleTimelineState {
  return { fens: [initialFen], cursor: 0 };
}

export function pushPuzzleTimelineFen(
  state: PuzzleTimelineState,
  nextFen: string
): PuzzleTimelineState {
  const trimmed = state.fens.slice(0, state.cursor + 1);
  const nextFens = [...trimmed, nextFen];
  return { fens: nextFens, cursor: nextFens.length - 1 };
}

export function stepPuzzleTimelineBack(state: PuzzleTimelineState): PuzzleTimelineState {
  if (state.cursor <= 0) return state;
  return { ...state, cursor: state.cursor - 1 };
}

export function stepPuzzleTimelineForward(state: PuzzleTimelineState): PuzzleTimelineState {
  if (state.cursor >= state.fens.length - 1) return state;
  return { ...state, cursor: state.cursor + 1 };
}

export interface LearnRoadmapSummary {
  nextLesson: LessonRecord | null;
  completedCount: number;
  totalCount: number;
  nextSectionLabelBn: string;
  nextSectionLabelEn: string;
}

export function buildLearnRoadmapSummary(
  lessons: LessonRecord[],
  completedLessonIds: string[],
  effectivePlan: 'free' | 'pro' | 'master'
): LearnRoadmapSummary {
  const published = [...lessons]
    .filter((l) => l.isPublished)
    .sort((a, b) => a.order - b.order);
  const completedSet = new Set(completedLessonIds);
  const completedCount = published.filter((l) => completedSet.has(l.id)).length;

  const nextLesson =
    published.find((l) => {
      const access = canAccessLesson(l, effectivePlan, completedLessonIds);
      return !completedSet.has(l.id) && access.unlocked;
    }) ??
    published[0] ??
    null;

  const level = nextLesson?.level ?? 'beginner';
  const nextSectionLabelEn =
    level === 'new_to_chess'
      ? 'NEXT SECTION: Basics · Playing The Game'
      : level === 'beginner'
      ? 'NEXT SECTION: Beginner · Core Tactics'
      : level === 'intermediate'
      ? 'NEXT SECTION: Intermediate · Strategy'
      : 'NEXT SECTION: Advanced · Mastery';

  const nextSectionLabelBn =
    level === 'new_to_chess'
      ? 'পরবর্তী ধাপ: মৌলিক নিয়ম · খেলা শুরু'
      : level === 'beginner'
      ? 'পরবর্তী ধাপ: বিগিনার · মূল কৌশল'
      : level === 'intermediate'
      ? 'পরবর্তী ধাপ: ইন্টারমিডিয়েট · পরিকল্পনা'
      : 'পরবর্তী ধাপ: অ্যাডভান্সড · মাস্টারি';

  return {
    nextLesson,
    completedCount,
    totalCount: published.length,
    nextSectionLabelBn,
    nextSectionLabelEn,
  };
}

export interface WatchReplayStep {
  ply: number;
  san: string;
  from: string;
  to: string;
  fen: string;
}

export function buildWatchReplaySteps(movesSan: string[]): WatchReplayStep[] {
  const chess = new Chess();
  const steps: WatchReplayStep[] = [];
  for (let i = 0; i < movesSan.length; i++) {
    const move = chess.move(movesSan[i]);
    if (!move) {
      throw new Error(`Invalid SAN move "${movesSan[i]}" at ply ${i + 1}`);
    }
    steps.push({
      ply: i + 1,
      san: move.san,
      from: move.from,
      to: move.to,
      fen: chess.fen(),
    });
  }
  return steps;
}
