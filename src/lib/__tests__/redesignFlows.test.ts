import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess, type Square } from 'chess.js';
import {
  formatCustomClockLabel,
  mapCustomClockToNearestServerId,
  normalizeCustomClock,
} from '../chess/customTimeControl';
import {
  applyMoveToClock,
  createInitialClockState,
  tickClock,
} from '../chess/clock';
import { buildPuzzleLevels } from '../chess/puzzleLevels';
import { PUZZLES_DATA } from '../../data/puzzles';
import { LESSONS_DATA } from '../../data/lessons';
import { LESSON_EXERCISES } from '../../data/lessonExercises';
import { evaluateLessonExerciseMove } from '../chess/lessonRunner';

test('custom time control normalizes, formats, and drives clock increments', () => {
  assert.deepEqual(normalizeCustomClock(0, -5), { minutes: 1, incrementSec: 0 });
  assert.deepEqual(normalizeCustomClock(120, 99), { minutes: 90, incrementSec: 60 });
  assert.equal(formatCustomClockLabel({ minutes: 7, incrementSec: 5 }, 'en'), '7 | 5');
  assert.equal(formatCustomClockLabel({ minutes: 7, incrementSec: 0 }, 'en'), '7 min');
  assert.equal(mapCustomClockToNearestServerId({ minutes: 3, incrementSec: 0 }), '3m');
  assert.equal(mapCustomClockToNearestServerId({ minutes: 5, incrementSec: 2 }), '5m');
  assert.equal(mapCustomClockToNearestServerId({ minutes: 6, incrementSec: 2 }), '10m');
  assert.equal(mapCustomClockToNearestServerId({ minutes: 10, incrementSec: 0 }), '10m');
  assert.equal(mapCustomClockToNearestServerId({ minutes: 20, incrementSec: 10 }), '15_10');

  let clk = createInitialClockState('10m', { minutes: 7, incrementSec: 5 });
  assert.equal(clk.whiteMs, 7 * 60 * 1000);
  assert.equal(clk.blackMs, 7 * 60 * 1000);
  clk = applyMoveToClock(clk, 'w', 1, 1000);
  assert.equal(clk.running, true);
  clk = tickClock(clk, 4000);
  assert.equal(clk.blackMs, 7 * 60 * 1000 - 3000);
  clk = applyMoveToClock(clk, 'b', 2, 4000);
  assert.equal(clk.blackMs, 7 * 60 * 1000 + 2000);
});

test('buildPuzzleLevels locks subsequent levels until previous level puzzles are solved', () => {
  const initial = buildPuzzleLevels(PUZZLES_DATA, []);
  assert.ok(initial.length >= 6);
  assert.equal(initial[0].levelNumber, 1);
  assert.equal(initial[0].isUnlocked, true);
  assert.equal(initial[0].isCompleted, false);
  assert.equal(initial[1].isUnlocked, false);
  assert.equal(initial[2].isUnlocked, false);

  const level1Ids = initial[0].puzzles.map((p) => p.id);
  const afterL1 = buildPuzzleLevels(PUZZLES_DATA, level1Ids);
  assert.equal(afterL1[0].isCompleted, true);
  assert.equal(afterL1[1].isUnlocked, true);
  assert.equal(afterL1[2].isUnlocked, false);
});

test('all published lessons have valid, playable move-by-move interactive exercises', () => {
  const published = LESSONS_DATA.filter((l) => l.isPublished);
  assert.equal(published.length, 26);

  for (const lesson of published) {
    const plan = LESSON_EXERCISES[lesson.id];
    assert.ok(plan, `Missing exercise plan for ${lesson.id}`);
    assert.ok(plan.steps.length >= 1, `No steps in ${lesson.id}`);

    let currentFen = plan.initialFen;
    let stepIndex = 0;

    // Validate wrong move does not advance step
    const chessForWrong = new Chess(currentFen);
    const legalMoves = chessForWrong.moves({ verbose: true });
    assert.ok(legalMoves.length > 0, `No legal moves in ${lesson.id}`);

    for (const step of plan.steps) {
      const c = new Chess(currentFen);
      const expected = step.expectedSans?.[0];
      assert.ok(expected, `Missing expectedSans for ${lesson.id}/${step.id}`);
      const candidateMoves = c.moves({ verbose: true });
      const matchingMove = candidateMoves.find(
        (m) =>
          m.san === expected ||
          m.san.replace(/[+#!?]+$/g, '') === expected.replace(/[+#!?]+$/g, '')
      );
      assert.ok(
        matchingMove,
        `Expected move ${expected} not legal in ${lesson.id}/${step.id} (FEN: ${currentFen})`
      );

      // Try a different legal move if one exists and assert it stays on same step
      const wrongMove = candidateMoves.find(
        (m) =>
          !(step.expectedSans ?? []).some(
            (exp) =>
              m.san === exp ||
              m.san.replace(/[+#!?]+$/g, '') === exp.replace(/[+#!?]+$/g, '')
          )
      );
      if (wrongMove) {
        const wrongOutcome = evaluateLessonExerciseMove(
          plan,
          currentFen,
          stepIndex,
          wrongMove.from as Square,
          wrongMove.to as Square,
          (wrongMove.promotion as 'q' | 'r' | 'b' | 'n' | undefined) ?? 'q'
        );
        assert.equal(wrongOutcome.legal, true);
        assert.equal(wrongOutcome.correct, false);
        assert.equal(wrongOutcome.nextStepIndex, stepIndex);
      }

      const outcome = evaluateLessonExerciseMove(
        plan,
        currentFen,
        stepIndex,
        matchingMove.from as Square,
        matchingMove.to as Square,
        (matchingMove.promotion as 'q' | 'r' | 'b' | 'n' | undefined) ?? 'q'
      );
      assert.equal(outcome.legal, true, `${lesson.id}/${step.id} should be legal`);
      assert.equal(outcome.correct, true, `${lesson.id}/${step.id} should be marked correct`);
      if (step.opponentReplySan) {
        assert.equal(
          outcome.opponentReplySan,
          step.opponentReplySan,
          `${lesson.id}/${step.id} opponent reply mismatch`
        );
      }
      currentFen = outcome.nextFen;
      stepIndex = outcome.nextStepIndex;
    }

    assert.equal(stepIndex, plan.steps.length, `${lesson.id} did not finish all steps`);
  }
});
