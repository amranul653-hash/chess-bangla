import React, { useMemo, useState } from 'react';
import { type Square } from 'chess.js';
import {
  CheckCircle2,
  Eye,
  HelpCircle,
  Lock,
  Puzzle,
  RotateCcw,
  SkipForward,
  Sparkles,
  Unlock,
  XCircle,
} from 'lucide-react';
import { PUZZLES_DATA } from '../data/puzzles';
import { XP_REWARDS } from '../config/xp';
import { getEntitlementSnapshot } from '../lib/chess/entitlements';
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
import { PuzzleTrailMap } from '../components/chess/PuzzleTrailMap';

export const PuzzlesPage: React.FC = () => {
  const { t, language, progress, setProgress, settings, user, effectivePlan } = useApp();
  const published = useMemo(() => PUZZLES_DATA.filter((p) => p.isPublished), []);

  const levels = useMemo(
    () => buildPuzzleLevels(published, progress.solvedPuzzleIds),
    [published, progress.solvedPuzzleIds]
  );

  const initialLevelNumber = useMemo(() => {
    const unlockedIncomplete = levels.find((lvl) => lvl.isUnlocked && !lvl.isCompleted);
    if (unlockedIncomplete) return unlockedIncomplete.levelNumber;
    const lastUnlocked = [...levels].reverse().find((lvl) => lvl.isUnlocked);
    return lastUnlocked?.levelNumber ?? 1;
  }, []);

  const [selectedLevelNumber, setSelectedLevelNumber] = useState<number>(initialLevelNumber);
  const [puzzleIdxInLevel, setPuzzleIdxInLevel] = useState<number>(() => {
    const lvl = levels.find((l) => l.levelNumber === initialLevelNumber);
    return lvl ? lvl.nextUnsolvedIndex : 0;
  });
  const [isDailyMode, setIsDailyMode] = useState(false);
  const [lockedNotice, setLockedNotice] = useState<string | null>(null);

  const dailyPuzzle = useMemo(() => {
    const eligible = published.filter((p) => p.isDailyEligible);
    return eligible[getDailyPuzzleIndex(eligible.length)] ?? published[0];
  }, [published]);

  const activeLevel =
    levels.find((l) => l.levelNumber === selectedLevelNumber) ?? levels[0];
  const levelPuzzles = activeLevel?.puzzles ?? published;
  const activePuzzle = isDailyMode
    ? dailyPuzzle
    : levelPuzzles[puzzleIdxInLevel % levelPuzzles.length] ?? published[0];

  const [fen, setFen] = useState(activePuzzle.fen);
  const [stepIndex, setStepIndex] = useState(0);
  const [status, setStatus] = useState<'playing' | 'wrong' | 'solved'>('playing');
  const [showHint, setShowHint] = useState(false);
  const [showSolution, setShowSolution] = useState(false);
  const [lastSoundEvent, setLastSoundEvent] = useState<ChessSoundEvent | null>(null);

  const syncBoardToPuzzle = (nextPuzzle = activePuzzle) => {
    setFen(nextPuzzle.fen);
    setStepIndex(0);
    setStatus('playing');
    setShowHint(false);
    setShowSolution(false);
  };

  const today = getLocalDateKey();
  const ent = getEntitlementSnapshot(effectivePlan, user.subscriptionStatus, progress, today);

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
    syncBoardToPuzzle(target.puzzles[nextIdx] ?? target.puzzles[0]);
  };

  const handleMoveAttempt = (from: Square, to: Square) => {
    if (status === 'solved') return;
    const promo = activePuzzle.solution[stepIndex]?.includes('=') ? 'q' : undefined;
    const outcome = validatePuzzleMove(activePuzzle, fen, stepIndex, from, to, promo);
    if (!outcome.legal) return;

    if (!outcome.correct) {
      setStatus('wrong');
      return;
    }

    setFen(outcome.nextFen);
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
    if (!activeLevel) return;

    const nextIdxInLevel = puzzleIdxInLevel + 1;
    if (nextIdxInLevel < activeLevel.puzzles.length) {
      setPuzzleIdxInLevel(nextIdxInLevel);
      syncBoardToPuzzle(activeLevel.puzzles[nextIdxInLevel]);
      return;
    }

    const nextLevel = levels.find((l) => l.levelNumber === activeLevel.levelNumber + 1);
    if (nextLevel && nextLevel.isUnlocked) {
      setSelectedLevelNumber(nextLevel.levelNumber);
      setPuzzleIdxInLevel(nextLevel.nextUnsolvedIndex);
      syncBoardToPuzzle(nextLevel.puzzles[nextLevel.nextUnsolvedIndex] ?? nextLevel.puzzles[0]);
      return;
    }

    setPuzzleIdxInLevel(0);
    syncBoardToPuzzle(activeLevel.puzzles[0]);
  };

  const handleSelectDaily = () => {
    setIsDailyMode(true);
    setLockedNotice(null);
    syncBoardToPuzzle(dailyPuzzle);
  };

  const totalSolved = levels.reduce((acc, lvl) => acc + lvl.solvedCount, 0);
  const totalPuzzles = levels.reduce((acc, lvl) => acc + lvl.totalCount, 0);
  const nextLevelAfterActive = levels.find(
    (l) => activeLevel && l.levelNumber === activeLevel.levelNumber + 1
  );

  return (
    <div data-last-sound-event={lastSoundEvent ?? ''} className="space-y-6">
      {/* Header & Quota Strip */}
      <div className="rounded-2xl border border-[#E2DFD9] dark:border-[#3D3A36] bg-white dark:bg-[#302E2B] p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-extrabold flex items-center gap-2 text-slate-900 dark:text-white">
            <Puzzle className="w-5 h-5 text-[#5C8B2F] dark:text-[#81B64C]" />
            <span>{t.puzzles.title}</span>
          </h1>
          <p className="text-xs text-slate-500 dark:text-[#9E9B95] mt-1">
            {language === 'bn'
              ? 'ধাপে ধাপে পাজল সমাধান করে পরবর্তী লেভেল আনলক করুন'
              : 'Solve puzzles level by level to unlock higher tactical stages'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 text-xs font-semibold">
          <div className="px-3 py-1.5 rounded-lg bg-[#F4F3EF] dark:bg-[#262421] border border-[#E2DFD9] dark:border-[#3D3A36] tabular-nums">
            {language === 'bn' ? 'অগ্রগতি:' : 'Cleared:'}{' '}
            <span className="text-[#5C8B2F] dark:text-[#81B64C] font-bold">
              {totalSolved}/{totalPuzzles}
            </span>
          </div>
          <div className="px-3 py-1.5 rounded-lg bg-[#F4F3EF] dark:bg-[#262421] border border-[#E2DFD9] dark:border-[#3D3A36] tabular-nums">
            {language === 'bn' ? 'পাজল রেটিং:' : 'Puzzle Rating:'}{' '}
            <span className="text-amber-400 font-bold">{progress.puzzleRating}</span>
          </div>
          <div className="px-3 py-1.5 rounded-lg bg-[#81B64C]/18 text-[#4E7925] dark:text-[#81B64C] tabular-nums">
            {ent.dailyPuzzlesRemaining === null
              ? language === 'bn'
                ? 'সীমাহীন পাজল'
                : 'Unlimited Puzzles'
              : `${t.puzzles.dailyQuota}: ${ent.dailyPuzzlesRemaining}`}
          </div>
        </div>
      </div>

      {/* Emerald Meadow Trail Map */}
      <PuzzleTrailMap
        levels={levels}
        selectedLevelNumber={selectedLevelNumber}
        isDailyMode={isDailyMode}
        language={language}
        pieceTheme={settings.pieceTheme}
        onSelectLevel={handleSelectLevel}
      />

      {/* Level-by-Level Progression Cards (Level 1, Level 2, Level 3...) */}
      <section
        data-testid="puzzle-levels-progression"
        aria-label={language === 'bn' ? 'লেভেল ভিত্তিক পাজল' : 'Puzzle levels progression'}
        className="rounded-2xl border border-[#E2DFD9] dark:border-[#3D3A36] bg-white dark:bg-[#302E2B] p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
              {language === 'bn' ? 'লেভেল প্রগ্রেশন (Level 1, 2, 3…)' : 'Level Progression (Level 1, 2, 3…)'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-[#9E9B95]">
              {language === 'bn'
                ? 'প্রতিটি লেভেলের পাজল সমাধান করলেই পরের লেভেল আনলক হবে।'
                : 'Complete each level to unlock the next challenge tier.'}
            </p>
          </div>
          <button
            type="button"
            data-testid="daily-puzzle-toggle-btn"
            onClick={handleSelectDaily}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl text-xs font-bold border transition-colors whitespace-nowrap ${
              isDailyMode
                ? 'bg-amber-500 text-slate-950 border-amber-500'
                : 'border-amber-500/40 text-amber-400 hover:bg-amber-500/10'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span>{t.puzzles.dailyPuzzleTag}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {levels.map((lvl) => {
            const isSelected = !isDailyMode && selectedLevelNumber === lvl.levelNumber;
            return (
              <button
                key={lvl.levelNumber}
                type="button"
                data-testid={`puzzle-level-card-${lvl.levelNumber}`}
                data-locked={!lvl.isUnlocked ? 'true' : 'false'}
                onClick={() => handleSelectLevel(lvl.levelNumber)}
                className={`text-left p-4 min-h-[92px] w-full min-w-0 rounded-xl border transition-colors flex flex-col justify-between gap-2 ${
                  !lvl.isUnlocked
                    ? 'border-[#E2DFD9] dark:border-[#3D3A36]/70 bg-[#F4F3EF]/70 dark:bg-[#262421]/70 text-slate-400 hover:border-amber-500/40'
                    : isSelected
                    ? 'border-[#81B64C] bg-[#81B64C]/16'
                    : 'border-[#E2DFD9] dark:border-[#3D3A36] bg-[#F4F3EF] dark:bg-[#262421] hover:border-[#81B64C]/55'
                }`}
              >
                <div className="w-full min-w-0 flex items-center justify-between gap-2 text-xs">
                  <span className="font-extrabold text-[#5C8B2F] dark:text-[#81B64C] tabular-nums">
                    {language === 'bn' ? `লেভেল ${lvl.levelNumber}` : `Level ${lvl.levelNumber}`}
                  </span>
                  {lvl.isCompleted ? (
                    <span className="inline-flex items-center gap-1 text-[#5C8B2F] dark:text-[#81B64C] font-bold shrink-0">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{language === 'bn' ? 'সম্পন্ন' : 'Completed'}</span>
                    </span>
                  ) : lvl.isUnlocked ? (
                    <span className="inline-flex items-center gap-1 text-cyan-400 font-bold shrink-0">
                      <Unlock className="w-3.5 h-3.5" />
                      <span>{language === 'bn' ? 'উন্মুক্ত' : 'Unlocked'}</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-slate-400 font-semibold shrink-0">
                      <Lock className="w-3.5 h-3.5" />
                      <span>{language === 'bn' ? 'তালাবদ্ধ' : 'Locked'}</span>
                    </span>
                  )}
                </div>

                <div className="w-full min-w-0 space-y-1">
                  <div className="text-sm font-bold leading-snug text-slate-900 dark:text-white">
                    {language === 'bn' ? lvl.titleBn : lvl.titleEn}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-[#9E9B95] flex items-start justify-between gap-2 tabular-nums">
                    <span className="leading-snug">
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

        {/* Puzzles inside the Active Level */}
        {!isDailyMode && activeLevel && (
          <div className="pt-3 border-t border-[#E2DFD9] dark:border-[#3D3A36] flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-slate-500 dark:text-[#9E9B95] mr-1">
              {language === 'bn'
                ? `লেভেল ${activeLevel.levelNumber}-এর পাজল:`
                : `Level ${activeLevel.levelNumber} Puzzles:`}
            </span>
            {activeLevel.puzzles.map((p, idx) => {
              const solved = progress.solvedPuzzleIds.includes(p.id);
              const isCurrent = puzzleIdxInLevel % activeLevel.puzzles.length === idx;
              return (
                <button
                  key={p.id}
                  type="button"
                  data-testid={`level-puzzle-btn-${idx + 1}`}
                  onClick={() => {
                    setPuzzleIdxInLevel(idx);
                    syncBoardToPuzzle(p);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg border text-xs font-bold transition-colors tabular-nums ${
                    isCurrent
                      ? 'bg-[#81B64C] text-[#121C08] border-[#81B64C]'
                      : solved
                      ? 'border-[#81B64C]/50 bg-[#81B64C]/12 text-[#5C8B2F] dark:text-[#81B64C]'
                      : 'border-[#D7D3CA] dark:border-[#3D3A36] text-slate-600 dark:text-[#C5C2BC]'
                  }`}
                >
                  {solved && <CheckCircle2 className="w-3.5 h-3.5" />}
                  <span>
                    {language === 'bn' ? `পাজল ${idx + 1}` : `Puzzle ${idx + 1}`}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Main Puzzle Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 flex justify-center">
          <ArenaChessBoard
            fen={fen}
            orientation={activePuzzle.sideToMove}
            boardTheme={settings.boardTheme}
            pieceTheme={settings.pieceTheme}
            showCoordinates={settings.showCoordinates}
            showLegalDots={settings.showLegalDots}
            interactive={status !== 'solved'}
            allowedColor={activePuzzle.sideToMove}
            onMoveAttempt={handleMoveAttempt}
          />
        </div>

        <div className="lg:col-span-5 rounded-2xl border border-[#E2DFD9] dark:border-[#3D3A36] bg-white dark:bg-[#302E2B] p-5 space-y-4">
          <div className="flex items-center justify-between text-xs text-slate-400 tabular-nums">
            <span>
              {isDailyMode
                ? t.puzzles.dailyPuzzleTag
                : language === 'bn'
                ? `লেভেল ${activeLevel?.levelNumber ?? 1}`
                : `Level ${activeLevel?.levelNumber ?? 1}`}{' '}
              · {activePuzzle.theme}
            </span>
            <span className="font-mono">#{activePuzzle.rating}</span>
          </div>

          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            {language === 'bn' ? activePuzzle.titleBn : activePuzzle.titleEn}
          </h2>

          <div className="text-xs font-bold text-[#5C8B2F] dark:text-[#81B64C]">
            {activePuzzle.sideToMove === 'w' ? t.play.turnWhite : t.play.turnBlack} — {t.puzzles.yourMove}
          </div>

          {status === 'wrong' && (
            <div className="p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-start gap-2.5 text-xs text-rose-300">
              <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold">{t.puzzles.wrongMove}</div>
                <p className="mt-1 text-slate-300">
                  {language === 'bn' ? activePuzzle.hintBn : activePuzzle.hintEn}
                </p>
              </div>
            </div>
          )}

          {status === 'solved' && (
            <div
              data-testid="puzzle-solved-banner"
              className="p-4 rounded-xl bg-[#81B64C]/18 border border-[#81B64C]/45 space-y-2 text-xs"
            >
              <div className="font-bold text-[#5C8B2F] dark:text-[#9CE05A] flex items-center gap-1.5 text-sm">
                <CheckCircle2 className="w-4 h-4" />
                <span>{t.puzzles.solvedSuccess}</span>
              </div>
              <p className="text-slate-600 dark:text-[#E5E3DF] leading-relaxed">
                {language === 'bn' ? activePuzzle.explanationBn : activePuzzle.explanationEn}
              </p>
              {!isDailyMode && activeLevel?.isCompleted && nextLevelAfterActive?.isUnlocked && (
                <div className="pt-1 font-bold text-amber-400">
                  {language === 'bn'
                    ? `অভিনন্দন! লেভেল ${nextLevelAfterActive.levelNumber} এখন আনলক হয়েছে।`
                    : `Level ${activeLevel.levelNumber} cleared! Level ${nextLevelAfterActive.levelNumber} is now unlocked.`}
                </div>
              )}
            </div>
          )}

          {showHint && status !== 'solved' && (
            <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/30 text-xs text-amber-300">
              {language === 'bn' ? activePuzzle.hintBn : activePuzzle.hintEn}
            </div>
          )}

          {showSolution && (
            <div className="p-3 rounded-xl bg-[#F4F3EF] dark:bg-[#262421] border border-[#3D3A36] text-xs font-mono">
              {activePuzzle.solution.join(' → ')}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setShowHint((v) => !v)}
              className="inline-flex items-center justify-center gap-1.5 py-2.5 min-h-[44px] rounded-xl border border-amber-500/40 text-amber-400 text-xs font-bold"
            >
              <HelpCircle className="w-4 h-4" />
              <span>{t.puzzles.hint}</span>
            </button>
            <button
              type="button"
              onClick={() => syncBoardToPuzzle(activePuzzle)}
              className="inline-flex items-center justify-center gap-1.5 py-2.5 min-h-[44px] rounded-xl border border-[#D7D3CA] dark:border-[#4A4640] text-xs font-bold"
            >
              <RotateCcw className="w-4 h-4" />
              <span>{t.puzzles.retry}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowSolution((v) => !v)}
              className="inline-flex items-center justify-center gap-1.5 py-2.5 min-h-[44px] rounded-xl border border-[#D7D3CA] dark:border-[#4A4640] text-xs font-bold"
            >
              <Eye className="w-4 h-4" />
              <span>{t.puzzles.showSolution}</span>
            </button>
            <button
              type="button"
              data-testid="puzzle-next-btn"
              onClick={handleNextPuzzle}
              className="cb-btn-green inline-flex items-center justify-center gap-1.5 py-2.5 min-h-[44px] rounded-xl text-xs font-extrabold"
            >
              <SkipForward className="w-4 h-4" />
              <span>{t.puzzles.nextPuzzle}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
