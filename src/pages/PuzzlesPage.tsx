import React, { useEffect, useMemo, useState } from 'react';
import { type Square } from 'chess.js';
import { useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  Flame,
  Lightbulb,
  Lock,
  Puzzle,
  RotateCcw,
  Settings,
  SkipForward,
  Trophy,
  Unlock,
} from 'lucide-react';
import { PUZZLES_DATA } from '../data/puzzles';
import { XP_REWARDS } from '../config/xp';
import { getEntitlementSnapshot } from '../lib/chess/entitlements';
import { crazyGamesLifecycle, isCrazyGamesMode } from '../lib/platform/crazygames';
import {
  buildPuzzleMilestonePath,
  createPuzzleTimeline,
  pushPuzzleTimelineFen,
  stepPuzzleTimelineBack,
  stepPuzzleTimelineForward,
  type PuzzleMilestoneTile,
  type PuzzleTimelineState,
} from '../lib/chess/pathwayHelpers';
import { buildPuzzleLevels } from '../lib/chess/puzzleLevels';
import {
  getDailyPuzzleIndex,
  getLocalDateKey,
  validatePuzzleMove,
} from '../lib/chess/puzzles';
import { playChessMoveSound, type ChessSoundEvent } from '../lib/audio/chessSounds';
import { useApp } from '../lib/i18n/useTranslation';
import { touchStreakAndPractice } from '../lib/repositories/localRepositories';
import { ArenaChessBoard } from '../components/chess/ArenaChessBoard';
import { CoachSpeechHeader } from '../components/chess/CoachSpeechHeader';
import { GameOptionsModal } from '../components/chess/GameOptionsModal';
import { PuzzleTrailMap } from '../components/chess/PuzzleTrailMap';
import { Modal } from '../components/ui/Modal';

type PuzzleViewMode = 'trail' | 'solve';

function formatElapsedTimer(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export const PuzzlesPage: React.FC = () => {
  const {
    t,
    language,
    progress,
    setProgress,
    settings,
    user,
    effectivePlan,
    setImmersivePlayActive,
    setLiveBoardContext,
  } = useApp();
  const [searchParams] = useSearchParams();
  const published = useMemo(() => PUZZLES_DATA.filter((p) => p.isPublished), []);

  const levels = useMemo(
    () => buildPuzzleLevels(published, progress.solvedPuzzleIds),
    [published, progress.solvedPuzzleIds]
  );

  const [viewMode, setViewMode] = useState<PuzzleViewMode>(() =>
    searchParams.get('autostart') === '1' ? 'solve' : 'trail'
  );
  const [activeTileNumber, setActiveTileNumber] = useState<number | undefined>(undefined);
  const [selectedLevelNumber, setSelectedLevelNumber] = useState<number>(() => {
    const unlockedIncomplete = levels.find((lvl) => lvl.isUnlocked && !lvl.isCompleted);
    return unlockedIncomplete?.levelNumber ?? 1;
  });
  const [puzzleIdxInLevel, setPuzzleIdxInLevel] = useState<number>(0);
  const [isDailyMode, setIsDailyMode] = useState(false);
  const [levelsModalOpen, setLevelsModalOpen] = useState(false);
  const [optionsModalOpen, setOptionsModalOpen] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const [lockedNotice, setLockedNotice] = useState<string | null>(null);

  // Lock viewport chrome when in Active Puzzle Solver mode
  useEffect(() => {
    setImmersivePlayActive(viewMode === 'solve');
    return () => setImmersivePlayActive(false);
  }, [viewMode, setImmersivePlayActive]);

  const milestonePath = useMemo(
    () => buildPuzzleMilestonePath(published, progress.solvedPuzzleIds, activeTileNumber),
    [published, progress.solvedPuzzleIds, activeTileNumber]
  );

  const dailyPuzzle = useMemo(() => {
    const eligible = published.filter((p) => p.isDailyEligible);
    return eligible[getDailyPuzzleIndex(eligible.length)] ?? published[0];
  }, [published]);

  const activeLevel =
    levels.find((l) => l.levelNumber === selectedLevelNumber) ?? levels[0];
  const levelPuzzles = activeLevel?.puzzles ?? published;
  const activeTile =
    milestonePath.tiles.find((tile) => tile.tileNumber === milestonePath.currentTileNumber) ??
    milestonePath.tiles[0];

  const [explicitPuzzleId, setExplicitPuzzleId] = useState<string | null>(null);

  const activePuzzle = useMemo(() => {
    if (isDailyMode) return dailyPuzzle;
    if (explicitPuzzleId) {
      const found = published.find((p) => p.id === explicitPuzzleId);
      if (found) return found;
    }
    return activeTile?.puzzle ?? levelPuzzles[puzzleIdxInLevel % levelPuzzles.length] ?? published[0];
  }, [isDailyMode, dailyPuzzle, explicitPuzzleId, published, activeTile, levelPuzzles, puzzleIdxInLevel]);

  const [timeline, setTimeline] = useState<PuzzleTimelineState>(() =>
    createPuzzleTimeline(activePuzzle.fen)
  );
  const [stepIndex, setStepIndex] = useState(0);
  const [status, setStatus] = useState<'playing' | 'wrong' | 'solved'>('playing');
  const [showHint, setShowHint] = useState(false);
  const [showSolution, setShowSolution] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [lastSoundEvent, setLastSoundEvent] = useState<ChessSoundEvent | null>(null);

  const syncBoardToPuzzle = (nextPuzzle = activePuzzle) => {
    setTimeline(createPuzzleTimeline(nextPuzzle.fen));
    setStepIndex(0);
    setStatus('playing');
    setShowHint(false);
    setShowSolution(false);
    setElapsedSec(0);
    setFlipped(false);
  };

  useEffect(() => {
    if (viewMode !== 'solve' || status === 'solved') return;
    const id = window.setInterval(() => {
      setElapsedSec((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [viewMode, status]);

  const today = getLocalDateKey();
  const ent = getEntitlementSnapshot(effectivePlan, user.subscriptionStatus, progress, today);

  const dailyRemainingText =
    ent.dailyPuzzlesRemaining === null
      ? language === 'bn'
        ? 'সীমাহীন পাজল'
        : 'Unlimited Puzzles'
      : `${t.puzzles.dailyQuota}: ${ent.dailyPuzzlesRemaining}`;

  const handleSelectTile = (tile: PuzzleMilestoneTile) => {
    setIsDailyMode(false);
    setLockedNotice(null);
    setActiveTileNumber(tile.tileNumber);
    setExplicitPuzzleId(tile.puzzle.id);
    setSelectedLevelNumber(tile.levelNumber);
    syncBoardToPuzzle(tile.puzzle);
    setViewMode('solve');
  };

  const handleStartCurrentTrail = () => {
    setIsDailyMode(false);
    setLockedNotice(null);
    const tile = activeTile ?? milestonePath.tiles[0];
    setActiveTileNumber(tile.tileNumber);
    setExplicitPuzzleId(tile.puzzle.id);
    syncBoardToPuzzle(tile.puzzle);
    setViewMode('solve');
  };

  const handleSelectLevel = (levelNumber: number) => {
    const target = levels.find((l) => l.levelNumber === levelNumber);
    if (!target) return;
    if (!target.isUnlocked) {
      setLockedNotice(
        language === 'bn'
          ? `ধাপ ${levelNumber} আনলক করতে আগে ধাপ ${levelNumber - 1}-এর সব পাজল সমাধান করুন।`
          : `Complete all puzzles in Level ${levelNumber - 1} to unlock Level ${levelNumber}.`
      );
      return;
    }
    setLockedNotice(null);
    setIsDailyMode(false);
    setSelectedLevelNumber(levelNumber);
    const nextIdx = target.nextUnsolvedIndex;
    setPuzzleIdxInLevel(nextIdx);
    const targetPuzzle = target.puzzles[nextIdx] ?? target.puzzles[0];
    setExplicitPuzzleId(targetPuzzle.id);
    syncBoardToPuzzle(targetPuzzle);
    setLevelsModalOpen(false);
    setViewMode('solve');
  };

  const handleSelectDaily = () => {
    setIsDailyMode(true);
    setLockedNotice(null);
    setExplicitPuzzleId(null);
    syncBoardToPuzzle(dailyPuzzle);
    setViewMode('solve');
  };

  const currentFen = timeline.fens[timeline.cursor] ?? activePuzzle.fen;
  const isAtLatestCursor = timeline.cursor === timeline.fens.length - 1;

  useEffect(() => {
    if (viewMode !== 'solve') {
      setLiveBoardContext(null);
      return;
    }
    setLiveBoardContext({
      fen: currentFen,
      movesCount: stepIndex,
      playerColor: activePuzzle.sideToMove,
      modeLabelBn: 'পাজল বোর্ড',
      modeLabelEn: 'Puzzle Board',
      isLiveBoard: true,
    });
  }, [viewMode, currentFen, stepIndex, activePuzzle.sideToMove, setLiveBoardContext]);

  useEffect(() => {
    return () => setLiveBoardContext(null);
  }, [setLiveBoardContext]);

  const handleMoveAttempt = (from: Square, to: Square) => {
    if (status === 'solved' || !isAtLatestCursor) return;
    const promo = activePuzzle.solution[stepIndex]?.includes('=') ? 'q' : undefined;
    const outcome = validatePuzzleMove(activePuzzle, currentFen, stepIndex, from, to, promo);
    if (!outcome.legal) return;

    if (!outcome.correct) {
      setStatus('wrong');
      return;
    }

    setTimeline((prev) => pushPuzzleTimelineFen(prev, outcome.nextFen));
    setStepIndex(outcome.nextStepIndex);

    const soundSan = outcome.playerMoveSan ?? '';
    const playedSound = playChessMoveSound(
      {
        san: soundSan,
        captured: soundSan.includes('x') ? 'p' : undefined,
        promotion: soundSan.includes('=') ? 'q' : undefined,
        isCheck: soundSan.includes('+') || soundSan.includes('#'),
        isGameOver: outcome.completed,
        outcome: outcome.completed ? 'win' : undefined,
      },
      settings.soundEnabled
    );
    if (playedSound) setLastSoundEvent(playedSound);

    if (outcome.completed) {
      setStatus('solved');
      setLockedNotice(null);
      if (isCrazyGamesMode()) {
        crazyGamesLifecycle.triggerHappytime();
      }
      setProgress((prev) => {
        const solvedAlready = prev.solvedPuzzleIds.includes(activePuzzle.id);
        const xpGain = isDailyMode
          ? XP_REWARDS.SOLVE_DAILY_PUZZLE
          : solvedAlready
          ? 5
          : XP_REWARDS.SOLVE_PUZZLE;
        const updated = touchStreakAndPractice(prev, 2, xpGain);
        const prevDailyCount = prev.puzzleDailyCountDate === today ? prev.puzzleDailyCount : 0;
        const nextSolved = solvedAlready
          ? prev.solvedPuzzleIds
          : [...prev.solvedPuzzleIds, activePuzzle.id];
        const nextDailyDates =
          isDailyMode && !prev.dailyPuzzleCompletedDates.includes(today)
            ? [...prev.dailyPuzzleCompletedDates, today]
            : prev.dailyPuzzleCompletedDates;

        const codes = new Set(updated.unlockedAchievementCodes);
        codes.add('puzzle_starter');
        if (nextSolved.length >= 3) codes.add('puzzle_streak_3');

        return {
          ...updated,
          solvedPuzzleIds: nextSolved,
          dailyPuzzleCompletedDates: nextDailyDates,
          puzzleRating: solvedAlready ? prev.puzzleRating : prev.puzzleRating + 12,
          puzzleDailyCountDate: today,
          puzzleDailyCount: isDailyMode ? prevDailyCount : prevDailyCount + 1,
          unlockedAchievementCodes: Array.from(codes),
        };
      });
    } else {
      setStatus('playing');
    }
  };

  const handleNextPuzzle = () => {
    setIsDailyMode(false);
    setLockedNotice(null);
    const nextTileNum = (milestonePath.currentTileNumber % 10) + 1;
    const nextTile = milestonePath.tiles.find((t) => t.tileNumber === nextTileNum) ?? milestonePath.tiles[0];
    setActiveTileNumber(nextTile.tileNumber);
    setExplicitPuzzleId(nextTile.puzzle.id);
    setSelectedLevelNumber(nextTile.levelNumber);
    syncBoardToPuzzle(nextTile.puzzle);
  };

  const boardOrientation = flipped
    ? activePuzzle.sideToMove === 'w'
      ? 'b'
      : 'w'
    : activePuzzle.sideToMove;

  const coachTurnLabel =
    activePuzzle.sideToMove === 'w'
      ? language === 'bn'
        ? 'সাদা চালবে'
        : 'White to Move'
      : language === 'bn'
      ? 'কালো চালবে'
      : 'Black to Move';

  const coachMessage =
    status === 'solved'
      ? `${t.puzzles.solvedSuccess} ${
          language === 'bn' ? activePuzzle.explanationBn : activePuzzle.explanationEn
        }`
      : status === 'wrong'
      ? `${t.puzzles.wrongMove} ${
          language === 'bn' ? activePuzzle.hintBn : activePuzzle.hintEn
        }`
      : showSolution
      ? `${language === 'bn' ? 'সমাধান:' : 'Solution:'} ${activePuzzle.solution.join(' → ')}`
      : showHint
      ? language === 'bn'
        ? activePuzzle.hintBn
        : activePuzzle.hintEn
      : language === 'bn'
      ? `${activePuzzle.titleBn} — সেরা কৌশলগত চালটি খুঁজুন।`
      : `${activePuzzle.titleEn} — Find the strongest tactical move.`;

  return (
    <div
      data-last-sound-event={lastSoundEvent ?? ''}
      className={viewMode === 'solve' ? 'h-full min-h-0 flex flex-col' : 'space-y-5'}
    >
      {viewMode === 'trail' ? (
        <PuzzleTrailMap
          tiles={milestonePath.tiles}
          currentTileNumber={milestonePath.currentTileNumber}
          milestoneTarget={milestonePath.milestoneTarget}
          solvedCount={milestonePath.solvedCount}
          progressPercent={milestonePath.progressPercent}
          puzzleRating={progress.puzzleRating}
          streak={progress.currentStreak}
          dailyRemainingText={dailyRemainingText}
          isDailyMode={isDailyMode}
          language={language}
          pieceTheme={settings.pieceTheme}
          onSelectTile={handleSelectTile}
          onSolvePuzzles={handleStartCurrentTrail}
          onOpenLevelsModal={() => setLevelsModalOpen(true)}
          onSelectDaily={handleSelectDaily}
        />
      ) : (
        /* LOCKED ACTIVE PUZZLE SOLVER (Chess.com Image 5 flow) */
        <section
          data-testid="puzzle-active-workspace"
          className="cb-puzzle-stage-column h-full min-h-0 flex flex-col justify-between gap-2 md:gap-1.5 max-w-[560px] md:max-w-full w-full mx-auto overflow-hidden"
        >
          {/* 1. Compact Top Bar */}
          <div className="h-11 md:h-9 shrink-0 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1B1A18] px-2 flex items-center justify-between gap-2">
            <button
              type="button"
              data-testid="puzzle-back-to-trail-btn"
              onClick={() => setViewMode('trail')}
              aria-label={language === 'bn' ? 'ট্রেইলে ফিরুন' : 'Back to Trail'}
              className="w-9 h-9 md:w-7 md:h-7 rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 shrink-0 transition-colors"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2 min-w-0">
              <span className="w-7 h-7 rounded-lg bg-[#C98C4B] border-b-[2px] border-[#7C4E22] flex items-center justify-center text-[#2B1707] shrink-0">
                <Puzzle className="w-4 h-4" />
              </span>
              <span className="text-sm font-extrabold text-slate-900 dark:text-white truncate tabular-nums">
                {isDailyMode
                  ? t.puzzles.dailyPuzzleTag
                  : language === 'bn'
                  ? `পাজল · ধাপ ${milestonePath.currentTileNumber}`
                  : `Puzzles · #${milestonePath.currentTileNumber}`}
              </span>
            </div>

            <button
              type="button"
              data-testid="puzzle-options-btn"
              onClick={() => setOptionsModalOpen(true)}
              aria-label={language === 'bn' ? 'অপশন ও থিম' : 'Options & Themes'}
              className="w-9 h-9 md:w-7 md:h-7 rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 shrink-0 transition-colors"
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>

          {/* 2. Coach Arif Prompt / Status Bubble */}
          <div className="shrink-0">
            <CoachSpeechHeader
              message={coachMessage}
              turnColor={activePuzzle.sideToMove}
              turnLabel={coachTurnLabel}
              testId={status === 'solved' ? 'puzzle-solved-banner' : 'puzzle-coach-prompt'}
            />
          </div>

          {/* 3. Centered 8x8 Board (container-sized so never overflows 390x844) */}
          <div className="cb-board-cq-box flex-1 md:flex-none min-h-0 w-full flex items-center justify-center overflow-hidden">
            <div
              data-testid="puzzle-board-frame"
              className="cb-compact-board-frame aspect-square shrink-0 flex items-center justify-center"
            >
              <ArenaChessBoard
                fen={currentFen}
                orientation={boardOrientation}
                boardTheme={settings.boardTheme}
                pieceTheme={settings.pieceTheme}
                showCoordinates={settings.showCoordinates}
                showLegalDots={settings.showLegalDots}
                perspective3d={false}
                containerClassName="max-w-none"
                interactive={status !== 'solved' && isAtLatestCursor}
                allowedColor={activePuzzle.sideToMove}
                onMoveAttempt={handleMoveAttempt}
              />
            </div>
          </div>

          {/* 4. Live Timer + Rating + Streak + Milestone Bar */}
          <div className="shrink-0 px-2 flex items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-3 tabular-nums">
              <span
                data-testid="puzzle-timer"
                className="font-mono font-bold px-2 py-0.5 rounded bg-slate-200 dark:bg-[#2B2926] text-slate-800 dark:text-slate-100"
              >
                {formatElapsedTimer(elapsedSec)}
              </span>
              <span className="inline-flex items-center gap-1 font-extrabold text-slate-800 dark:text-white">
                <Trophy className="w-3.5 h-3.5 text-amber-400" />
                <span>{progress.puzzleRating}</span>
              </span>
              <span className="inline-flex items-center gap-1 font-extrabold text-orange-400">
                <Flame className="w-3.5 h-3.5 fill-orange-400" />
                <span>{progress.currentStreak}</span>
              </span>
            </div>

            <div className="flex-1 max-w-[160px] flex items-center gap-2">
              <div className="flex-1 h-2 rounded-full bg-slate-200 dark:bg-[#2B2926] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#81B64C] transition-all duration-300"
                  style={{ width: `${milestonePath.progressPercent}%` }}
                />
              </div>
              <span className="text-[11px] font-extrabold text-[#5C8B2F] dark:text-[#9CE05A] tabular-nums">
                {milestonePath.solvedCount}/{milestonePath.milestoneTarget}
              </span>
            </div>
          </div>

          {/* 5. Bottom Toolbar: Hint | < Back | > Forward | Next / Solution */}
          <div
            data-testid="puzzle-bottom-bar"
            className={`shrink-0 grid gap-1.5 h-[54px] md:h-11 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1B1A18] p-1 ${
              status === 'solved' ? 'grid-cols-5' : 'grid-cols-4'
            }`}
          >
            {status === 'solved' ? (
              <button
                type="button"
                data-testid="puzzle-next-btn"
                onClick={handleNextPuzzle}
                className="col-span-2 rounded-lg bg-[#81B64C] hover:bg-[#8EC457] text-[#121C08] flex items-center justify-center gap-1.5 text-xs font-extrabold transition-colors"
              >
                <SkipForward className="w-4 h-4 shrink-0" />
                <span>{t.puzzles.nextPuzzle}</span>
              </button>
            ) : (
              <button
                type="button"
                data-testid="puzzle-hint-btn"
                onClick={() => setShowHint((v) => !v)}
                className="rounded-lg flex flex-col md:flex-row items-center justify-center gap-0.5 md:gap-1.5 text-[11px] md:text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
              >
                <Lightbulb className="w-4 h-4 text-amber-400" />
                <span>{t.puzzles.hint}</span>
              </button>
            )}

            <button
              type="button"
              data-testid="puzzle-back-btn"
              disabled={timeline.cursor === 0}
              onClick={() => setTimeline((prev) => stepPuzzleTimelineBack(prev))}
              className="rounded-lg flex flex-col md:flex-row items-center justify-center gap-0.5 md:gap-1.5 text-[11px] md:text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-40 transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>{language === 'bn' ? 'পেছনে' : 'Back'}</span>
            </button>

            <button
              type="button"
              data-testid="puzzle-forward-btn"
              disabled={timeline.cursor >= timeline.fens.length - 1}
              onClick={() => setTimeline((prev) => stepPuzzleTimelineForward(prev))}
              className="rounded-lg flex flex-col md:flex-row items-center justify-center gap-0.5 md:gap-1.5 text-[11px] md:text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-40 transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
              <span>{language === 'bn' ? 'সামনে' : 'Forward'}</span>
            </button>

            {status === 'solved' ? (
              <button
                type="button"
                onClick={() => syncBoardToPuzzle(activePuzzle)}
                className="rounded-lg flex flex-col md:flex-row items-center justify-center gap-0.5 md:gap-1.5 text-[11px] md:text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
                <span>{t.puzzles.retry}</span>
              </button>
            ) : (
              <button
                type="button"
                data-testid="puzzle-solution-btn"
                onClick={() => setShowSolution((v) => !v)}
                className="rounded-lg flex flex-col md:flex-row items-center justify-center gap-0.5 md:gap-1.5 text-[11px] md:text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
              >
                <Eye className="w-4 h-4 text-sky-400" />
                <span>{language === 'bn' ? 'সমাধান' : 'Solution'}</span>
              </button>
            )}
          </div>
        </section>
      )}

      {/* Levels Progression Drawer/Modal accessible from Trail List button */}
      <Modal
        open={levelsModalOpen}
        onClose={() => setLevelsModalOpen(false)}
        title={language === 'bn' ? 'পাজল লেভেলসমূহ' : 'Puzzle Levels'}
        maxWidthClass="max-w-lg"
      >
        <div data-testid="puzzle-levels-progression" className="space-y-3">
          {lockedNotice && (
            <div
              role="status"
              data-testid="puzzle-locked-notice"
              className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/35 text-xs text-amber-300 flex items-center gap-2"
            >
              <Lock className="w-4 h-4 shrink-0" />
              <span>{lockedNotice}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {levels.map((lvl) => {
              const isSelected = !isDailyMode && selectedLevelNumber === lvl.levelNumber;
              return (
                <button
                  key={lvl.levelNumber}
                  type="button"
                  data-testid={`puzzle-level-card-${lvl.levelNumber}`}
                  data-locked={!lvl.isUnlocked ? 'true' : 'false'}
                  onClick={() => handleSelectLevel(lvl.levelNumber)}
                  className={`text-left p-3.5 rounded-xl border transition-colors flex flex-col justify-between gap-2 ${
                    !lvl.isUnlocked
                      ? 'border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-[#24221F]/60 text-slate-400'
                      : isSelected
                      ? 'border-[#81B64C] bg-[#81B64C]/16'
                      : 'border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#24221F] hover:border-[#81B64C]/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-extrabold text-[#5C8B2F] dark:text-[#81B64C] tabular-nums">
                      {language === 'bn' ? `লেভেল ${lvl.levelNumber}` : `Level ${lvl.levelNumber}`}
                    </span>
                    {lvl.isCompleted ? (
                      <span className="inline-flex items-center gap-1 text-[#5C8B2F] dark:text-[#81B64C] font-bold">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{language === 'bn' ? 'সম্পন্ন' : 'Completed'}</span>
                      </span>
                    ) : lvl.isUnlocked ? (
                      <span className="inline-flex items-center gap-1 text-cyan-400 font-bold">
                        <Unlock className="w-3.5 h-3.5" />
                        <span>{language === 'bn' ? 'উন্মুক্ত' : 'Unlocked'}</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-slate-400 font-semibold">
                        <Lock className="w-3.5 h-3.5" />
                        <span>{language === 'bn' ? 'তালাবদ্ধ' : 'Locked'}</span>
                      </span>
                    )}
                  </div>
                  <div>
                    <div className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                      {language === 'bn' ? lvl.titleBn : lvl.titleEn}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between gap-2 mt-0.5 tabular-nums">
                      <span className="truncate">
                        {language === 'bn' ? lvl.subtitleBn : lvl.subtitleEn}
                      </span>
                      <span className="font-bold shrink-0">
                        {lvl.solvedCount}/{lvl.totalCount}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </Modal>

      {/* Board Theme & Options Modal inside Active Puzzle */}
      <GameOptionsModal
        open={optionsModalOpen}
        onClose={() => setOptionsModalOpen(false)}
        canRestartOrChangeClock={false}
        timeControlId="10m"
        onSelectTimeControl={() => {}}
        onNewGame={() => syncBoardToPuzzle(activePuzzle)}
        onFlipBoard={() => setFlipped((f) => !f)}
        canOfferDraw={false}
        onOfferDraw={() => {}}
        onBackToHub={() => setViewMode('trail')}
      />
    </div>
  );
};
