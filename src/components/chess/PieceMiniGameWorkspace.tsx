import React, { useEffect, useRef, useState } from 'react';
import type { Square } from 'chess.js';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Eye,
  RotateCcw,
  Star,
  Trophy,
  X,
} from 'lucide-react';
import { PIECE_MINI_GAMES, PIECE_MINI_GAME_BY_ID } from '../../data/pieceMiniGames';
import { playChessMoveSound } from '../../lib/audio/chessSounds';
import {
  attemptMiniGameMove,
  createInitialMiniGameState,
  getMiniGameLegalMoves,
  type MiniGameState,
  type PieceMiniGameId,
} from '../../lib/chess/pieceMiniGame';
import { useApp } from '../../lib/i18n/useTranslation';
import { ChessPieceSvg } from './ChessPieceSvg';
import { PieceMiniGameBoard } from './PieceMiniGameBoard';

interface PieceMiniGameWorkspaceProps {
  activePieceId: PieceMiniGameId;
  onSelectPieceId: (id: PieceMiniGameId) => void;
  completedLessonIds: string[];
  onCompleteMiniGame: (lessonId: string) => void;
  onNextLesson?: () => void;
  hasNextLesson?: boolean;
  showPieceSelector?: boolean;
}

export const PieceMiniGameWorkspace: React.FC<PieceMiniGameWorkspaceProps> = ({
  activePieceId,
  onSelectPieceId,
  completedLessonIds,
  onCompleteMiniGame,
  onNextLesson,
  hasNextLesson = true,
  showPieceSelector = true,
}) => {
  const { language, settings } = useApp();
  const config = PIECE_MINI_GAME_BY_ID[activePieceId] ?? PIECE_MINI_GAMES[0];

  const [state, setState] = useState<MiniGameState>(() =>
    createInitialMiniGameState(config)
  );
  const [selected, setSelected] = useState<boolean>(false);
  const [showIntroBanner, setShowIntroBanner] = useState<boolean>(true);
  const [lastMove, setLastMove] = useState<{ from: Square; to: Square } | null>(null);
  const [invalidFlashSquare, setInvalidFlashSquare] = useState<Square | null>(null);
  const [feedback, setFeedback] = useState<{
    kind: 'info' | 'success' | 'error' | 'warning';
    text: string;
  } | null>(null);

  const flashTimerRef = useRef<number | null>(null);
  const completionReportedRef = useRef<boolean>(false);

  // Reset workspace cleanly whenever the active piece lesson changes
  useEffect(() => {
    const nextConfig = PIECE_MINI_GAME_BY_ID[activePieceId] ?? PIECE_MINI_GAMES[0];
    setState(createInitialMiniGameState(nextConfig));
    setSelected(false);
    setShowIntroBanner(true);
    setLastMove(null);
    setInvalidFlashSquare(null);
    setFeedback(null);
    completionReportedRef.current = false;
  }, [activePieceId]);

  useEffect(() => {
    return () => {
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
      }
    };
  }, []);

  const triggerInvalidFlash = (sq: Square) => {
    setInvalidFlashSquare(sq);
    if (flashTimerRef.current !== null) {
      window.clearTimeout(flashTimerRef.current);
    }
    flashTimerRef.current = window.setTimeout(() => {
      setInvalidFlashSquare(null);
    }, 550);
  };

  const handleReset = () => {
    setState(createInitialMiniGameState(config));
    setSelected(false);
    setLastMove(null);
    setInvalidFlashSquare(null);
    setFeedback(null);
    completionReportedRef.current = false;
  };

  const handlePromptSelectPiece = () => {
    setFeedback({
      kind: 'info',
      text:
        language === 'bn'
          ? 'প্রথমে বোর্ডে আপনার সাদা গুটিটিতে ট্যাপ করুন, তাহলে সব বৈধ ঘর দেখতে পাবেন।'
          : 'Tap your white piece first to see all valid moves and range.',
    });
  };

  const handleMoveAttempt = (to: Square) => {
    if (state.completed) return;
    const fromSquare = state.pieceSquare;
    const result = attemptMiniGameMove(state, to);

    if (!result.valid) {
      triggerInvalidFlash(to);
      setFeedback({
        kind: 'error',
        text: language === 'bn' ? result.feedbackBn : result.feedbackEn,
      });
      return;
    }

    playChessMoveSound(
      {
        san: `${to}`,
        captured: result.capturedTarget ? 'p' : undefined,
        isGameOver: result.completed,
        outcome: result.completed ? 'win' : undefined,
      },
      settings.soundEnabled
    );

    setState(result.nextState);
    setLastMove({ from: fromSquare, to });
    setInvalidFlashSquare(null);

    if (result.completed) {
      setSelected(false);
      setFeedback({
        kind: 'success',
        text: language === 'bn' ? result.feedbackBn : result.feedbackEn,
      });
      if (!completionReportedRef.current) {
        completionReportedRef.current = true;
        onCompleteMiniGame(config.lessonId);
      }
      return;
    }

    // Keep the moved piece selected so learners immediately see their updated range from the new square
    setSelected(true);
    setFeedback({
      kind: result.softLocked ? 'warning' : result.capturedTarget ? 'success' : 'info',
      text: language === 'bn' ? result.feedbackBn : result.feedbackEn,
    });
  };

  const capturedCount = state.targets.filter((t) => t.captured).length;
  const totalTargets = state.targets.length;
  const remainingTargets = totalTargets - capturedCount;
  const currentLegalCount = selected ? getMiniGameLegalMoves(state).length : 0;

  const activeIndex = PIECE_MINI_GAMES.findIndex((item) => item.id === config.id);
  const nextConfig =
    activeIndex >= 0 && activeIndex < PIECE_MINI_GAMES.length - 1
      ? PIECE_MINI_GAMES[activeIndex + 1]
      : null;

  const handleAdvanceNext = () => {
    if (onNextLesson) {
      onNextLesson();
    } else if (nextConfig) {
      onSelectPieceId(nextConfig.id);
    }
  };

  return (
    <section
      data-testid="piece-minigame-workspace"
      className="space-y-3.5"
      aria-label={language === 'bn' ? 'গুটি চালনা মিনি-গেম' : 'Piece Movement Mini-Game'}
    >
      {/* 6-Piece Quick Selector Strip */}
      {showPieceSelector && (
        <div
          role="tablist"
          aria-label={language === 'bn' ? 'গুটি নির্বাচন' : 'Select chess piece'}
          className="flex items-center gap-2 overflow-x-auto pb-1"
        >
          {PIECE_MINI_GAMES.map((item) => {
            const isActive = item.id === config.id;
            const isDone = completedLessonIds.includes(item.lessonId);
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                data-testid={`minigame-piece-tab-${item.id}`}
                onClick={() => onSelectPieceId(item.id)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 min-h-[44px] rounded-xl border text-xs sm:text-sm font-bold transition-colors whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'border-[#81B64C] bg-[#81B64C]/18 text-[#4E7925] dark:text-[#9CE05A]'
                    : 'border-[#E2DFD9] dark:border-[#3D3A36] bg-white dark:bg-[#302E2B] text-slate-700 dark:text-[#C5C2BC] hover:border-[#81B64C]/60'
                }`}
              >
                <ChessPieceSvg
                  type={item.pieceType}
                  color="w"
                  theme={settings.pieceTheme}
                  className="w-5 h-5 shrink-0"
                />
                <span>{language === 'bn' ? item.titleBn : item.titleEn}</span>
                {isDone && (
                  <CheckCircle2
                    aria-label={language === 'bn' ? 'সম্পন্ন' : 'Completed'}
                    className="w-4 h-4 text-[#5C8B2F] dark:text-[#81B64C] shrink-0"
                  />
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Intro Instruction Popup / Banner */}
      {showIntroBanner ? (
        <div
          data-testid="minigame-intro-banner"
          role="region"
          aria-label={language === 'bn' ? 'লেসন নির্দেশনা' : 'Lesson instructions'}
          className="rounded-2xl border border-[#81B64C]/45 bg-[#81B64C]/12 dark:bg-[#2B3322] p-3.5 sm:p-4 flex items-start gap-3"
        >
          <div className="w-11 h-11 rounded-xl bg-white dark:bg-[#22201D] border border-[#81B64C]/40 flex items-center justify-center shrink-0">
            <ChessPieceSvg
              type={config.pieceType}
              color="w"
              theme={settings.pieceTheme}
              className="w-8 h-8"
            />
          </div>
          <div className="flex-1 min-w-0 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                {language === 'bn' ? config.titleBn : config.titleEn} ·{' '}
                <span className="font-semibold text-[#4E7925] dark:text-[#9CE05A]">
                  {language === 'bn' ? config.subtitleBn : config.subtitleEn}
                </span>
              </h2>
              <button
                type="button"
                aria-label={language === 'bn' ? 'নির্দেশনা লুকান' : 'Hide instruction banner'}
                onClick={() => setShowIntroBanner(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs sm:text-sm text-slate-700 dark:text-[#E5E3DF] leading-relaxed">
              {language === 'bn' ? config.introBannerBn : config.introBannerEn}
            </p>
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-3 px-1">
          <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
            {language === 'bn' ? config.titleBn : config.titleEn}
          </h2>
          <button
            type="button"
            onClick={() => setShowIntroBanner(true)}
            className="text-xs font-bold text-[#5C8B2F] dark:text-[#81B64C] hover:underline whitespace-nowrap"
          >
            {language === 'bn' ? 'নির্দেশনা দেখুন' : 'Show Instructions'}
          </button>
        </div>
      )}

      {/* Main 2-Zone Interactive Stage */}
      <div className="rounded-2xl border border-[#E2DFD9] dark:border-[#3D3A36] bg-white dark:bg-[#302E2B] p-4 sm:p-5">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Zone: Board + Controls + Instant Feedback / Completion */}
          <div className="lg:col-span-7 space-y-3">
            {/* Compact Status Header Above Board */}
            <div className="flex flex-wrap items-center justify-between gap-2 max-w-[420px] md:max-w-[540px] xl:max-w-[560px] mx-auto lg:mx-0">
              <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-slate-800 dark:text-white tabular-nums">
                <Star className="w-4 h-4 text-amber-400 fill-amber-400 shrink-0" />
                <span data-testid="minigame-target-counter">
                  {language === 'bn'
                    ? `লক্ষ্যবস্তু: ${capturedCount} / ${totalTargets} কাটা হয়েছে`
                    : `Targets captured: ${capturedCount} / ${totalTargets}`}
                </span>
              </div>

              <div className="flex items-center gap-2">
                {!state.completed && (
                  <button
                    type="button"
                    data-testid="minigame-show-moves-btn"
                    onClick={() => setSelected((v) => !v)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-xl border text-xs font-bold transition-colors whitespace-nowrap ${
                      selected
                        ? 'border-[#81B64C] bg-[#81B64C]/18 text-[#4E7925] dark:text-[#9CE05A]'
                        : 'border-[#E2DFD9] dark:border-[#3D3A36] text-slate-600 dark:text-[#C5C2BC] hover:border-[#81B64C]/60'
                    }`}
                  >
                    <Eye className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {selected
                        ? language === 'bn'
                          ? `বৈধ ঘর (${currentLegalCount})`
                          : `Valid (${currentLegalCount})`
                        : language === 'bn'
                        ? 'বৈধ ঘর দেখুন'
                        : 'Show Range'}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  data-testid="minigame-reset-btn"
                  onClick={handleReset}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-xl border border-[#E2DFD9] dark:border-[#3D3A36] text-xs font-bold text-slate-600 dark:text-[#C5C2BC] hover:border-slate-500 whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                  <span>{language === 'bn' ? 'পুনরায় শুরু' : 'Reset'}</span>
                </button>
              </div>
            </div>

            {/* Interactive Board */}
            <PieceMiniGameBoard
              state={state}
              selected={selected}
              onSelectChange={setSelected}
              onMoveAttempt={handleMoveAttempt}
              onPromptSelectPiece={handlePromptSelectPiece}
              invalidFlashSquare={invalidFlashSquare}
              lastMove={lastMove}
              boardTheme={settings.boardTheme}
              pieceTheme={settings.pieceTheme}
              showCoordinates={settings.showCoordinates}
              language={language}
            />

            {/* Completion Celebration Banner (directly below board so visible immediately on mobile & desktop) */}
            {state.completed && (
              <div
                data-testid="minigame-completion-banner"
                role="status"
                className="max-w-[420px] md:max-w-[540px] xl:max-w-[560px] mx-auto lg:mx-0 rounded-2xl border border-[#81B64C] bg-[#81B64C]/18 dark:bg-[#233118] p-4 space-y-3"
              >
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#81B64C] text-[#121C08] flex items-center justify-center shrink-0">
                    <Trophy className="w-5 h-5" />
                  </div>
                  <div className="space-y-0.5">
                    <div className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                      {language === 'bn'
                        ? 'অভিনন্দন! লেসন সম্পন্ন হয়েছে'
                        : 'Congratulations! Lesson Completed'}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-[#C5C2BC] tabular-nums">
                      {language === 'bn'
                        ? `আপনি মাত্র ${state.movesCount} চালে সব লক্ষ্যবস্তু কেটে ফেলেছেন।`
                        : `You captured every target in ${state.movesCount} move${
                            state.movesCount === 1 ? '' : 's'
                          }.`}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  {(hasNextLesson || nextConfig) && (
                    <button
                      type="button"
                      data-testid="minigame-next-lesson-btn"
                      onClick={handleAdvanceNext}
                      className="cb-btn-green flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl text-xs sm:text-sm font-extrabold whitespace-nowrap"
                    >
                      <span>{language === 'bn' ? 'পরবর্তী লেসন' : 'Next Lesson'}</span>
                      <ArrowRight className="w-4 h-4 shrink-0" />
                    </button>
                  )}
                  <button
                    type="button"
                    data-testid="minigame-replay-btn"
                    onClick={handleReset}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-xl border border-[#E2DFD9] dark:border-[#3D3A36] bg-white dark:bg-[#262421] text-xs font-bold text-slate-700 dark:text-[#C5C2BC] whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                    <span>{language === 'bn' ? 'আবার খেলুন' : 'Play Again'}</span>
                  </button>
                </div>
              </div>
            )}

            {/* Instant Feedback Hint / Capture Alert */}
            {!state.completed && feedback && (
              <div
                data-testid="minigame-feedback-banner"
                role="status"
                className={`max-w-[420px] md:max-w-[540px] xl:max-w-[560px] mx-auto lg:mx-0 rounded-xl border p-3.5 flex items-start gap-2.5 text-xs sm:text-sm font-semibold ${
                  feedback.kind === 'error'
                    ? 'border-rose-500/45 bg-rose-500/12 text-rose-700 dark:text-rose-300'
                    : feedback.kind === 'warning'
                    ? 'border-amber-500/45 bg-amber-500/12 text-amber-800 dark:text-amber-300'
                    : feedback.kind === 'success'
                    ? 'border-[#81B64C]/55 bg-[#81B64C]/15 text-[#3F651C] dark:text-[#9CE05A]'
                    : 'border-sky-500/40 bg-sky-500/10 text-sky-800 dark:text-sky-300'
                }`}
              >
                {feedback.kind === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <div className="flex-1 space-y-2">
                  <p>{feedback.text}</p>
                  {feedback.kind === 'warning' && (
                    <button
                      type="button"
                      onClick={handleReset}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-extrabold"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>{language === 'bn' ? 'পুনরায় শুরু করুন' : 'Reset Puzzle'}</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Quiet guidance prompt before first tap */}
            {!state.completed && !feedback && (
              <div
                data-testid="minigame-tap-prompt"
                className="max-w-[420px] md:max-w-[540px] xl:max-w-[560px] mx-auto lg:mx-0 rounded-xl border border-[#E2DFD9] dark:border-[#3D3A36] bg-[#F7F6F2] dark:bg-[#262421] px-3.5 py-2.5 text-xs font-medium text-slate-600 dark:text-[#C5C2BC]"
              >
                {selected
                  ? language === 'bn'
                    ? `সবুজ বিন্দু বা লাল রিং দেখানো ${currentLegalCount}টি ঘরে চাল দিতে পারেন।`
                    : `Showing ${currentLegalCount} valid squares. Move toward a starred target!`
                  : language === 'bn'
                  ? 'বোর্ডে আপনার সাদা গুটিতে ট্যাপ করুন—বৈধ চাল ও সর্বোচ্চ দূরত্ব দেখা যাবে।'
                  : 'Tap your white piece on the board to highlight all legal moves and range.'}
              </div>
            )}
          </div>

          {/* Right Zone: Mission Targets, Rules & Legend */}
          <div className="lg:col-span-5 space-y-4">
            {/* Target Checklist */}
            <div className="rounded-xl border border-[#E2DFD9] dark:border-[#3D3A36] bg-[#F7F6F2] dark:bg-[#262421] p-4 space-y-3">
              <div className="flex items-center justify-between text-xs font-bold text-slate-500 dark:text-[#9E9B95] tabular-nums">
                <span>{language === 'bn' ? 'মিশন অগ্রগতি' : 'Mission Progress'}</span>
                <span>
                  {language === 'bn'
                    ? `বাকি: ${remainingTargets}`
                    : `Remaining: ${remainingTargets}`}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {state.targets.map((target, idx) => (
                  <div
                    key={target.square}
                    className={`rounded-xl border p-2.5 flex items-center gap-2 text-xs font-bold tabular-nums transition-colors ${
                      target.captured
                        ? 'border-[#81B64C]/55 bg-[#81B64C]/15 text-[#4E7925] dark:text-[#9CE05A]'
                        : 'border-[#E2DFD9] dark:border-[#3D3A36] bg-white dark:bg-[#302E2B] text-slate-700 dark:text-[#C5C2BC]'
                    }`}
                  >
                    {target.captured ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0 text-[#5C8B2F] dark:text-[#81B64C]" />
                    ) : (
                      <Star className="w-4 h-4 shrink-0 text-amber-400 fill-amber-400" />
                    )}
                    <span className="uppercase">
                      {language === 'bn' ? `#${idx + 1} · ${target.square}` : target.square}
                    </span>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-[#9E9B95] pt-2 border-t border-[#E2DFD9] dark:border-[#3D3A36] tabular-nums">
                <span>{language === 'bn' ? 'মোট চাল' : 'Moves Taken'}</span>
                <span className="font-bold text-slate-900 dark:text-white">
                  {state.movesCount}
                </span>
              </div>
            </div>

            {/* Piece Movement Rules */}
            <div className="rounded-xl border border-[#E2DFD9] dark:border-[#3D3A36] bg-[#F7F6F2] dark:bg-[#262421] p-4 space-y-2.5">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-[#9E9B95]">
                {language === 'bn' ? 'চলাচলের নিয়ম' : 'Movement Rules'}
              </h3>
              <ul className="space-y-2 text-xs sm:text-sm text-slate-700 dark:text-[#E5E3DF]">
                {(language === 'bn' ? config.rulesBn : config.rulesEn).map((rule, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span
                      aria-hidden="true"
                      className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[#81B64C] shrink-0"
                    />
                    <span>{rule}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Visual Legend */}
            <div className="rounded-xl border border-[#E2DFD9] dark:border-[#3D3A36] bg-[#F7F6F2] dark:bg-[#262421] p-3.5 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-600 dark:text-[#C5C2BC]">
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-full cb-legal-dot inline-block shrink-0" />
                <span>{language === 'bn' ? 'বৈধ ঘর ও রেঞ্জ' : 'Valid square & range'}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-3.5 h-3.5 rounded-full border-2 border-rose-500 inline-block shrink-0" />
                <span>{language === 'bn' ? 'লক্ষ্যবস্তু ক্যাপচার' : 'Capture target'}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
