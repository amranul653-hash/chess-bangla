import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { LESSONS_DATA } from '../../data/lessons';
import { PUZZLES_DATA } from '../../data/puzzles';
import { WATCH_GAMES_DATA } from '../../data/watchGames';
import {
  buildLearnRoadmapSummary,
  buildPuzzleMilestonePath,
  buildWatchReplaySteps,
  createPuzzleTimeline,
  pushPuzzleTimelineFen,
  stepPuzzleTimelineBack,
  stepPuzzleTimelineForward,
} from '../chess/pathwayHelpers';

describe('pathwayHelpers', () => {
  it('builds a 10-tile puzzle milestone path tracking solved and current tiles', () => {
    const published = PUZZLES_DATA.filter((p) => p.isPublished);
    const firstId = [...published].sort((a, b) => a.rating - b.rating)[0].id;
    const path = buildPuzzleMilestonePath(published, [firstId]);

    assert.equal(path.tiles.length, 10);
    assert.equal(path.tiles[0].tileNumber, 1);
    assert.equal(path.tiles[0].state, 'done');
    assert.equal(path.currentTileNumber, 2);
    assert.equal(path.tiles[1].state, 'current');
    assert.equal(path.milestoneTarget, 5);
  });

  it('navigates puzzle timeline back and forward safely without losing future states', () => {
    const fen0 = 'start-fen';
    const fen1 = 'move-1-fen';
    const fen2 = 'move-2-fen';

    let timeline = createPuzzleTimeline(fen0);
    timeline = pushPuzzleTimelineFen(timeline, fen1);
    timeline = pushPuzzleTimelineFen(timeline, fen2);
    assert.equal(timeline.cursor, 2);

    timeline = stepPuzzleTimelineBack(timeline);
    assert.equal(timeline.cursor, 1);
    assert.equal(timeline.fens[timeline.cursor], fen1);

    timeline = stepPuzzleTimelineBack(timeline);
    assert.equal(timeline.cursor, 0);
    timeline = stepPuzzleTimelineBack(timeline);
    assert.equal(timeline.cursor, 0);

    timeline = stepPuzzleTimelineForward(timeline);
    assert.equal(timeline.cursor, 1);
    timeline = stepPuzzleTimelineForward(timeline);
    assert.equal(timeline.cursor, 2);
    timeline = stepPuzzleTimelineForward(timeline);
    assert.equal(timeline.cursor, 2);
  });

  it('computes learn roadmap summary pointing to first incomplete unlocked lesson', () => {
    const summary = buildLearnRoadmapSummary(LESSONS_DATA, ['lesson-1'], 'free');
    assert.equal(summary.completedCount, 1);
    assert.ok(summary.totalCount >= 20);
    assert.equal(summary.nextLesson?.id, 'lesson-2');
    assert.ok(summary.nextSectionLabelEn.includes('NEXT SECTION'));
  });

  it('replays 100% of curated Watch master games legally with chess.js', () => {
    assert.ok(WATCH_GAMES_DATA.length >= 4);
    for (const game of WATCH_GAMES_DATA) {
      const steps = buildWatchReplaySteps(game.movesSan);
      assert.equal(steps.length, game.movesSan.length);
      assert.ok(steps[steps.length - 1].fen.length > 10);
    }
  });
});
