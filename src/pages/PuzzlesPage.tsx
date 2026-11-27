import React, { useMemo, useState } from 'react';
import { type Square } from 'chess.js';
import { CheckCircle2, Eye, HelpCircle, Puzzle, RotateCcw, SkipForward, XCircle } from 'lucide-react';
import { PUZZLES_DATA } from '../data/puzzles';
import { XP_REWARDS } from '../config/xp';
import { getEntitlementSnapshot } from '../lib/chess/entitlements';
import { getDailyPuzzleIndex, getLocalDateKey, validatePuzzleMove } from '../lib/chess/puzzles';
import { playChessMoveSound, type ChessSoundEvent } from '../lib/audio/chessSounds';
import { useApp } from '../lib/i18n/useTranslation';
import { touchStreakAndPractice } from '../lib/repositories/localRepositories';
import { ArenaChessBoard } from '../components/chess/ArenaChessBoard';
import type { PuzzleDifficulty } from '../types/chess';

export const PuzzlesPage: React.FC = () => {
  const { t, language, progress, setProgress, settings, user, effectivePlan } = useApp();
  const published = useMemo(() => PUZZLES_DATA.filter((p) => p.isPublished), []);

  const [difficultyFilter, setDifficultyFilter] = useState<'all' | PuzzleDifficulty>('all');
  const [themeFilter, setThemeFilter] = useState<string>('all');
  const [puzzleIdx, setPuzzleIdx] = useState(0);
  const [isDailyMode, setIsDailyMode] = useState(false);

  const filteredPuzzles = useMemo(() => {
    const list = published.filter((p) => {
      if (difficultyFilter !== 'all' && p.difficulty !== difficultyFilter) return false;
      if (themeFilter !== 'all' && p.theme !== themeFilter) return false;
      return true;
    });
    return list.length > 0 ? list : published;
  }, [published, difficultyFilter, themeFilter]);

  const dailyPuzzle = useMemo(() => {
    const eligible = published.filter((p) => p.isDailyEligible);
    return eligible[getDailyPuzzleIndex(eligible.length)] ?? published[0];
  }, [published]);

  const activePuzzle = isDailyMode ? dailyPuzzle : filteredPuzzles[puzzleIdx % filteredPuzzles.length];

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
    const nextIdx = (puzzleIdx + 1) % filteredPuzzles.length;
    setPuzzleIdx(nextIdx);
    const nextP = filteredPuzzles[nextIdx];
    setFen(nextP.fen);
    setStepIndex(0);
    setStatus('playing');
    setShowHint(false);
    setShowSolution(false);
  };

  const handleSelectDaily = () => {
    setIsDailyMode(true);
    syncBoardToPuzzle(dailyPuzzle);
  };

  const themes = ['all', 'Mate in One', 'Mate in Two', 'Fork', 'Pin', 'Back-Rank Mate', 'Hanging Piece', 'Discovered Attack', 'Basic Endgame'];

  return (
    <div data-last-sound-event={lastSoundEvent ?? ''} className="space-y-6">
      {/* Header & Quota Strip */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10192B] p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-extrabold flex items-center gap-2">
            <Puzzle className="w-5 h-5 text-emerald-500" />
            <span>{t.puzzles.title}</span>
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{t.puzzles.subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs font-semibold">
          <div className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-[#0B1220] border border-slate-200 dark:border-slate-800 tabular-nums">
            {language === 'bn' ? 'পাজল রেটিং:' : 'Puzzle Rating:'}{' '}
            <span className="text-amber-400 font-bold">{progress.puzzleRating}</span>
          </div>
          <div className="px-3 py-1.5 rounded-lg bg-emerald-500/15 text-emerald-500 tabular-nums">
            {ent.dailyPuzzlesRemaining === null
              ? language === 'bn'
                ? 'সীমাহীন পাজল (Pro/Master)'
                : 'Unlimited Puzzles'
              : language === 'bn'
              ? `${t.puzzles.dailyQuota}: ${ent.dailyPuzzlesRemaining}টি পাজল`
              : `${t.puzzles.dailyQuota}: ${ent.dailyPuzzlesRemaining} puzzles`}
          </div>
        </div>
      </div>

      {/* Filters & Daily Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleSelectDaily}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold border ${
              isDailyMode
                ? 'bg-amber-500 text-slate-950 border-amber-500'
                : 'border-amber-500/40 text-amber-400'
            }`}
          >
            {t.puzzles.dailyPuzzleTag}
          </button>
          {(['all', 'beginner', 'intermediate', 'advanced'] as const).map((diff) => (
            <button
              key={diff}
              type="button"
              onClick={() => {
                setIsDailyMode(false);
                setDifficultyFilter(diff);
                setPuzzleIdx(0);
                const first = published.find((p) => diff === 'all' || p.difficulty === diff) ?? published[0];
                syncBoardToPuzzle(first);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                !isDailyMode && difficultyFilter === diff
                  ? 'bg-emerald-500 text-slate-950 border-emerald-500'
                  : 'border-slate-300 dark:border-slate-700'
              }`}
            >
              {diff === 'all'
                ? language === 'bn'
                  ? 'সব স্তর'
                  : 'All Levels'
                : diff === 'beginner'
                ? language === 'bn'
                  ? 'প্রাথমিক'
                  : 'Beginner'
                : diff === 'intermediate'
                ? language === 'bn'
                  ? 'মধ্যম'
                  : 'Intermediate'
                : language === 'bn'
                ? 'উন্নত'
                : 'Advanced'}
            </button>
          ))}
        </div>

        <select
          aria-label="Filter puzzle theme"
          value={themeFilter}
          onChange={(e) => {
            const val = e.target.value;
            setIsDailyMode(false);
            setThemeFilter(val);
            setPuzzleIdx(0);
            const first = published.find((p) => val === 'all' || p.theme === val) ?? published[0];
            syncBoardToPuzzle(first);
          }}
          className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#10192B] text-xs font-semibold"
        >
          {themes.map((th) => (
            <option key={th} value={th}>
              {th === 'all' ? (language === 'bn' ? 'সব থিম' : 'All Themes') : th}
            </option>
          ))}
        </select>
      </div>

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

        <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10192B] p-5 space-y-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>
              {activePuzzle.theme} ·{' '}
              {activePuzzle.difficulty === 'beginner'
                ? language === 'bn'
                  ? 'প্রাথমিক'
                  : 'Beginner'
                : activePuzzle.difficulty === 'intermediate'
                ? language === 'bn'
                  ? 'মধ্যম'
                  : 'Intermediate'
                : language === 'bn'
                ? 'উন্নত'
                : 'Advanced'}
            </span>
            <span className="font-mono tabular-nums">#{activePuzzle.rating}</span>
          </div>

          <h2 className="text-lg font-bold">
            {language === 'bn' ? activePuzzle.titleBn : activePuzzle.titleEn}
          </h2>

          <div className="text-xs font-semibold text-emerald-500">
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
            <div className="p-4 rounded-xl bg-emerald-500/15 border border-emerald-500/30 space-y-2 text-xs">
              <div className="font-bold text-emerald-400 flex items-center gap-1.5 text-sm">
                <CheckCircle2 className="w-4 h-4" />
                <span>{t.puzzles.solvedSuccess}</span>
              </div>
              <p className="text-slate-600 dark:text-slate-200 leading-relaxed">
                {language === 'bn' ? activePuzzle.explanationBn : activePuzzle.explanationEn}
              </p>
            </div>
          )}

          {showHint && status !== 'solved' && (
            <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/30 text-xs text-amber-300">
              {language === 'bn' ? activePuzzle.hintBn : activePuzzle.hintEn}
            </div>
          )}

          {showSolution && (
            <div className="p-3 rounded-xl bg-slate-100 dark:bg-[#0B1220] border border-slate-700 text-xs font-mono">
              {activePuzzle.solution.join(' → ')}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setShowHint((v) => !v)}
              className="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl border border-amber-500/40 text-amber-400 text-xs font-bold"
            >
              <HelpCircle className="w-4 h-4" />
              <span>{t.puzzles.hint}</span>
            </button>
            <button
              type="button"
              onClick={() => syncBoardToPuzzle(activePuzzle)}
              className="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold"
            >
              <RotateCcw className="w-4 h-4" />
              <span>{t.puzzles.retry}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowSolution((v) => !v)}
              className="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold"
            >
              <Eye className="w-4 h-4" />
              <span>{t.puzzles.showSolution}</span>
            </button>
            <button
              type="button"
              onClick={handleNextPuzzle}
              className="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold"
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
