import React, { useEffect, useState } from 'react';
import type { Square } from 'chess.js';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  HelpCircle,
  Lightbulb,
  Lock,
  Play,
  RotateCcw,
  Settings,
} from 'lucide-react';
import { LESSON_EXERCISES } from '../../data/lessonExercises';
import { LESSON_ID_TO_MINI_GAME_ID } from '../../data/pieceMiniGames';
import { evaluateLessonExerciseMove } from '../../lib/chess/lessonRunner';
import { playChessMoveSound } from '../../lib/audio/chessSounds';
import { useApp } from '../../lib/i18n/useTranslation';
import type { LessonRecord } from '../../types/chess';
import { ArenaChessBoard } from './ArenaChessBoard';
import { CoachSpeechHeader } from './CoachSpeechHeader';
import { GameOptionsModal } from './GameOptionsModal';
import { PieceMiniGameWorkspace } from './PieceMiniGameWorkspace';

interface InteractiveLessonWorkspaceProps {
  lesson: LessonRecord;
  isCompleted: boolean;
  isLockedByPlan: boolean;
  hasNextLesson: boolean;
  onBackToList: () => void;
  onQuizPassed: (lessonId: string) => void;
  onCompleteLesson: (lesson: LessonRecord, goToNext: boolean) => void;
  onMarkMiniGameComplete?: (lessonId: string) => void;
}

type LessonPhase = 'intro' | 'challenge';

export const InteractiveLessonWorkspace: React.FC<InteractiveLessonWorkspaceProps> = ({
  lesson,
  isCompleted,
  isLockedByPlan,
  hasNextLesson,
  onBackToList,
  onQuizPassed,
  onCompleteLesson,
  onMarkMiniGameComplete,
}) => {
  const { t, language, progress, settings, setImmersivePlayActive, setLiveBoardContext } = useApp();
  const plan = LESSON_EXERCISES[lesson.id];
  const pieceMiniGameId = LESSON_ID_TO_MINI_GAME_ID[lesson.id];

  const [phase, setPhase] = useState<LessonPhase>('intro');
  const [fen, setFen] = useState<string>(() => plan?.initialFen ?? lesson.demoFen ?? '');
  const [stepIndex, setStepIndex] = useState<number>(0);
  const [drillCompleted, setDrillCompleted] = useState<boolean>(false);
  const [moveFeedback, setMoveFeedback] = useState<{
    kind: 'success' | 'error';
    text: string;
  } | null>(null);
  const [showHint, setShowHint] = useState<boolean>(false);
  const [optionsOpen, setOptionsOpen] = useState<boolean>(false);
  const [flipped, setFlipped] = useState<boolean>(false);
  const [quizModalOpen, setQuizModalOpen] = useState<boolean>(false);
  const [selectedQuizChoice, setSelectedQuizChoice] = useState<Record<string, number>>({});
  const [quizFeedback, setQuizFeedback] = useState<{
    correct: boolean;
    text: string;
  } | null>(null);

  // Lock layout viewport while inside active lesson screen (intro & challenge)
  useEffect(() => {
    setImmersivePlayActive(true);
    return () => setImmersivePlayActive(false);
  }, [setImmersivePlayActive]);

  useEffect(() => {
    const activeBoardFen = plan?.initialFen && phase === 'intro' ? plan.initialFen : fen;
    if (!activeBoardFen || (phase === 'challenge' && Boolean(pieceMiniGameId))) {
      setLiveBoardContext(null);
      return;
    }
    setLiveBoardContext({
      fen: activeBoardFen,
      movesCount: stepIndex,
      playerColor: plan?.playerColor ?? 'w',
      modeLabelBn: 'লেসন বোর্ড',
      modeLabelEn: 'Lesson Board',
      isLiveBoard: true,
    });
  }, [fen, phase, pieceMiniGameId, plan, stepIndex, setLiveBoardContext]);

  useEffect(() => {
    return () => setLiveBoardContext(null);
  }, [setLiveBoardContext]);

  useEffect(() => {
    const p = LESSON_EXERCISES[lesson.id];
    setPhase('intro');
    setFen(p?.initialFen ?? lesson.demoFen ?? '');
    setStepIndex(0);
    setDrillCompleted(false);
    setMoveFeedback(null);
    setShowHint(false);
    setFlipped(false);
    setQuizModalOpen(false);
    setSelectedQuizChoice({});
    setQuizFeedback(null);
  }, [lesson.id, lesson.demoFen]);

  const currentStep = plan?.steps[stepIndex];
  const playerColor = plan?.playerColor ?? 'w';
  const boardOrientation = flipped ? (playerColor === 'w' ? 'b' : 'w') : playerColor;

  const handleResetDrill = () => {
    if (!plan) return;
    setFen(plan.initialFen);
    setStepIndex(0);
    setDrillCompleted(false);
    setMoveFeedback(null);
    setShowHint(false);
  };

  const handleBoardMoveAttempt = (from: Square, to: Square) => {
    if (!plan || drillCompleted || isLockedByPlan) return;
    const outcome = evaluateLessonExerciseMove(plan, fen, stepIndex, from, to, 'q');
    if (!outcome.legal) return;

    if (!outcome.correct) {
      setMoveFeedback({
        kind: 'error',
        text:
          language === 'bn'
            ? `এই চালটি এই ধাপের লক্ষ্য নয়। ${currentStep?.hintBn ?? ''}`
            : `Not the guided move for this step. ${currentStep?.hintEn ?? ''}`,
      });
      return;
    }

    const san = outcome.playerMoveSan ?? '';
    playChessMoveSound(
      {
        san,
        captured: san.includes('x') ? 'p' : undefined,
        promotion: san.includes('=') ? 'q' : undefined,
        isCheck: san.includes('+') || san.includes('#'),
        isGameOver: outcome.completed,
        outcome: outcome.completed ? 'win' : undefined,
      },
      settings.soundEnabled
    );

    setFen(outcome.nextFen);
    setStepIndex(outcome.nextStepIndex);
    setShowHint(false);

    if (currentStep) {
      setMoveFeedback({
        kind: 'success',
        text: language === 'bn' ? currentStep.successFeedbackBn : currentStep.successFeedbackEn,
      });
    }

    if (outcome.completed) {
      setDrillCompleted(true);
    }
  };

  const handleCheckQuiz = () => {
    if (lesson.quiz.length === 0) return;
    const q = lesson.quiz[0];
    const picked = selectedQuizChoice[q.id];
    if (picked === undefined) return;
    if (picked === q.correctIndex) {
      setQuizFeedback({
        correct: true,
        text: language === 'bn' ? q.explanationBn : q.explanationEn,
      });
      onQuizPassed(lesson.id);
    } else {
      setQuizFeedback({
        correct: false,
        text:
          language === 'bn'
            ? 'আবার চেষ্টা করুন—মূল ধারণাটি দেখে নিন।'
            : 'Try again—review the Key Idea hint.',
      });
    }
  };

  const totalSteps = plan?.steps.length ?? 1;
  const completedSteps = drillCompleted ? totalSteps : stepIndex;
  const challengePercent = Math.min(100, Math.round((completedSteps / totalSteps) * 100));

  const activeCoachPrompt = drillCompleted
    ? language === 'bn'
      ? 'দারুণ! এই পাঠের সব বোর্ড অনুশীলন সম্পন্ন হয়েছে।'
      : 'Well done! You completed all interactive moves in this lesson.'
    : moveFeedback
    ? moveFeedback.text
    : showHint && currentStep
    ? language === 'bn'
      ? currentStep.hintBn
      : currentStep.hintEn
    : currentStep
    ? language === 'bn'
      ? currentStep.instructionBn
      : currentStep.instructionEn
    : language === 'bn'
    ? lesson.explanationBn
    : lesson.explanationEn;

  const isMiniGameActive = phase === 'challenge' && Boolean(pieceMiniGameId);

  return (
    <section
      data-testid="interactive-lesson-workspace"
      className={`h-full min-h-0 flex flex-col justify-between gap-2 md:gap-1.5 max-w-[560px] w-full mx-auto overflow-hidden ${
        isMiniGameActive ? 'md:max-w-[1120px]' : 'cb-lesson-stage-column md:max-w-full'
      }`}
    >
      {/* Top Locked Header Bar: Back Arrow | Lesson Title | Options Gear */}
      <div className="h-11 md:h-9 shrink-0 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1B1A18] px-2 flex items-center justify-between gap-2">
        <button
          type="button"
          data-testid="lesson-back-to-list-btn"
          onClick={onBackToList}
          aria-label={language === 'bn' ? 'রোডম্যাপে ফিরুন' : 'Back to Roadmap'}
          className="w-9 h-9 md:w-7 md:h-7 rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 shrink-0 transition-colors"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>

        <div className="min-w-0 flex-1 text-center">
          <div className="text-[11px] font-bold text-[#5C8B2F] dark:text-[#81B64C] leading-none tabular-nums">
            {language === 'bn' ? `পাঠ ${lesson.order}` : `Lesson ${lesson.order}`}
            {isCompleted ? ` · ✓` : ''}
          </div>
          <h2 className="text-sm font-extrabold truncate text-slate-900 dark:text-white leading-tight mt-0.5">
            {language === 'bn' ? lesson.titleBn : lesson.titleEn}
          </h2>
        </div>

        <button
          type="button"
          data-testid="lesson-options-btn"
          onClick={() => setOptionsOpen(true)}
          aria-label={language === 'bn' ? 'বোর্ড অপশন' : 'Board Options'}
          className="w-9 h-9 md:w-7 md:h-7 rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 shrink-0 transition-colors"
        >
          <Settings className="w-4 h-4" />
        </button>
      </div>

      {/* Plan Lock Gate */}
      {isLockedByPlan ? (
        <div className="flex-1 flex items-center justify-center p-4">
          <div className="p-6 rounded-2xl bg-amber-500/15 border border-amber-500/40 space-y-3 text-sm max-w-md w-full">
            <div className="flex items-center gap-2 font-extrabold text-amber-400">
              <Lock className="w-4 h-4 shrink-0" />
              <span>
                {language === 'bn' ? 'প্রো / মাস্টার সদস্যতার পাঠ' : 'Pro / Master Curriculum Lesson'}
              </span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {language === 'bn'
                ? 'এই উন্নত পাঠ ও ইন্টারেক্টিভ বোর্ড অনুশীলন প্রো/মাস্টার প্ল্যানে অন্তর্ভুক্ত। প্রিমিয়াম পেজ থেকে প্ল্যান প্রিভিউ আনলক করে অনুশীলন করতে পারেন।'
                : 'This lesson and its interactive board drills are part of Pro & Master plans.'}
            </p>
          </div>
        </div>
      ) : phase === 'intro' ? (
        /* PHASE 1: Chess.com-style Lesson Intro Screen */
        <>
          <CoachSpeechHeader
            message={language === 'bn' ? lesson.summaryBn : lesson.summaryEn}
            turnColor={playerColor}
            turnLabel={language === 'bn' ? lesson.keyIdeaBn : lesson.keyIdeaEn}
            testId="lesson-intro-speech"
          />

          <div className="cb-board-cq-box flex-1 md:flex-none min-h-0 w-full flex items-center justify-center overflow-hidden">
            <div
              className="cb-compact-board-frame aspect-square shrink-0 flex items-center justify-center"
            >
              <ArenaChessBoard
                fen={plan?.initialFen ?? lesson.demoFen ?? ''}
                orientation={boardOrientation}
                boardTheme={settings.boardTheme}
                pieceTheme={settings.pieceTheme}
                showCoordinates={settings.showCoordinates}
                showLegalDots={false}
                perspective3d={false}
                containerClassName="max-w-none"
                interactive={false}
                ariaLabel={`Preview board for Lesson ${lesson.order}`}
              />
            </div>
          </div>

          <div className="shrink-0 space-y-2 pb-1">
            <p className="text-xs text-center text-slate-600 dark:text-[#C5C2BC] line-clamp-2 px-2">
              {language === 'bn' ? lesson.explanationBn : lesson.explanationEn}
            </p>
            <button
              type="button"
              data-testid="lesson-start-btn"
              onClick={() => setPhase('challenge')}
              className="w-full min-h-[52px] px-6 py-3 rounded-xl bg-[#81B64C] hover:bg-[#8EC457] active:translate-y-[2px] border-b-[4px] border-[#4E7827] text-white font-extrabold text-base flex items-center justify-center gap-2 shadow-lg transition-all"
            >
              <Play className="w-4 h-4 fill-current shrink-0" />
              <span>{language === 'bn' ? 'শুরু করুন' : 'Start'}</span>
            </button>
          </div>
        </>
      ) : pieceMiniGameId ? (
        /* PHASE 2A: Hands-On Piece Capture Mini-Game (Lessons 2-7) */
        <div className="flex-1 min-h-0 overflow-y-auto pr-0.5 pb-1">
          <PieceMiniGameWorkspace
            activePieceId={pieceMiniGameId}
            onSelectPieceId={() => {}}
            completedLessonIds={progress.completedLessonIds}
            onCompleteMiniGame={(lessonId) => {
              onMarkMiniGameComplete?.(lessonId);
            }}
            hasNextLesson={hasNextLesson}
            onNextLesson={() => onCompleteLesson(lesson, true)}
            showPieceSelector={false}
          />
        </div>
      ) : (
        /* PHASE 2B: Locked Active Challenge View */
        <>
          <CoachSpeechHeader
            message={activeCoachPrompt}
            turnColor={playerColor}
            turnLabel={
              playerColor === 'w'
                ? language === 'bn'
                  ? 'সাদা চালবে'
                  : 'White to Move'
                : language === 'bn'
                ? 'কালো চালবে'
                : 'Black to Move'
            }
            testId="lesson-step-instruction"
          />

          <div className="cb-board-cq-box flex-1 md:flex-none min-h-0 w-full flex items-center justify-center overflow-hidden">
            <div
              data-testid="lesson-active-board-frame"
              className="cb-compact-board-frame aspect-square shrink-0 flex items-center justify-center"
            >
              <ArenaChessBoard
                fen={fen}
                orientation={boardOrientation}
                boardTheme={settings.boardTheme}
                pieceTheme={settings.pieceTheme}
                showCoordinates={settings.showCoordinates}
                showLegalDots={settings.showLegalDots}
                perspective3d={false}
                containerClassName="max-w-none"
                interactive={Boolean(plan) && !drillCompleted}
                allowInsufficientMaterialMoves={true}
                allowedColor={playerColor}
                onMoveAttempt={handleBoardMoveAttempt}
                ariaLabel={`Interactive board for Lesson ${lesson.order}`}
              />
            </div>
          </div>

          {/* Challenge X/Y Progress Bar + Compact Bottom Action Toolbar */}
          <div className="shrink-0 space-y-2 pb-1">
            {plan && (
              <div className="px-2 space-y-1">
                <div className="flex items-center justify-between text-xs font-bold text-slate-600 dark:text-[#C5C2BC] tabular-nums">
                  <span data-testid="lesson-challenge-counter">
                    {language === 'bn'
                      ? `চ্যালেঞ্জ ${Math.min(completedSteps + (drillCompleted ? 0 : 1), totalSteps)}/${totalSteps}`
                      : `Challenge ${Math.min(completedSteps + (drillCompleted ? 0 : 1), totalSteps)}/${totalSteps}`}
                  </span>
                  {drillCompleted && (
                    <span
                      data-testid="lesson-drill-complete-banner"
                      className="text-[#5C8B2F] dark:text-[#9CE05A] inline-flex items-center gap-1"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{language === 'bn' ? 'সম্পন্ন!' : 'Cleared!'}</span>
                    </span>
                  )}
                </div>
                <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-[#2B2926] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#81B64C] transition-all duration-300"
                    style={{ width: `${challengePercent}%` }}
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-4 gap-1.5 h-[52px] md:h-11 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1B1A18] p-1">
              <button
                type="button"
                data-testid="lesson-hint-btn"
                disabled={!plan || drillCompleted}
                onClick={() => setShowHint((v) => !v)}
                className="rounded-lg flex flex-col md:flex-row items-center justify-center gap-0.5 md:gap-1.5 text-[11px] md:text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-40 transition-colors"
              >
                <Lightbulb className="w-4 h-4 text-amber-400" />
                <span>{language === 'bn' ? 'ইঙ্গিত' : 'Hint'}</span>
              </button>

              <button
                type="button"
                data-testid="lesson-reset-board-btn"
                disabled={!plan}
                onClick={handleResetDrill}
                className="rounded-lg flex flex-col md:flex-row items-center justify-center gap-0.5 md:gap-1.5 text-[11px] md:text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-40 transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
                <span>{language === 'bn' ? 'রিসেট' : 'Reset'}</span>
              </button>

              {lesson.quiz.length > 0 ? (
                <button
                  type="button"
                  data-testid="lesson-quiz-open-btn"
                  onClick={() => setQuizModalOpen(true)}
                  className="rounded-lg flex flex-col md:flex-row items-center justify-center gap-0.5 md:gap-1.5 text-[11px] md:text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
                >
                  <HelpCircle className="w-4 h-4 text-sky-400" />
                  <span>{language === 'bn' ? 'কুইজ' : 'Quiz'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  data-testid="lesson-complete-btn"
                  onClick={() => onCompleteLesson(lesson, false)}
                  className="rounded-lg flex flex-col md:flex-row items-center justify-center gap-0.5 md:gap-1.5 text-[11px] md:text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
                >
                  <CheckCircle2 className="w-4 h-4 text-[#81B64C]" />
                  <span>{language === 'bn' ? 'সম্পন্ন' : 'Done'}</span>
                </button>
              )}

              <button
                type="button"
                data-testid={hasNextLesson ? 'lesson-complete-next-btn' : 'lesson-complete-btn'}
                onClick={() => onCompleteLesson(lesson, hasNextLesson)}
                className="rounded-lg bg-[#81B64C] hover:bg-[#8EC457] text-[#121C08] flex flex-col md:flex-row items-center justify-center gap-0.5 md:gap-1.5 text-[11px] md:text-xs font-extrabold transition-colors"
              >
                <ArrowRight className="w-4 h-4" />
                <span>
                  {hasNextLesson
                    ? language === 'bn'
                      ? 'পরবর্তী'
                      : 'Next'
                    : t.learn.markComplete}
                </span>
              </button>
            </div>
          </div>
        </>
      )}

      {/* Board Themes & Options Modal */}
      <GameOptionsModal
        open={optionsOpen}
        onClose={() => setOptionsOpen(false)}
        canRestartOrChangeClock={false}
        timeControlId="10m"
        onSelectTimeControl={() => {}}
        onNewGame={handleResetDrill}
        onFlipBoard={() => setFlipped((f) => !f)}
        canOfferDraw={false}
        onOfferDraw={() => {}}
        onBackToHub={onBackToList}
      />

      {/* Compact Quiz Modal when opened */}
      {quizModalOpen && lesson.quiz.length > 0 && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center px-4 pt-[calc(1rem+var(--cb-safe-top))] pb-[calc(1rem+var(--cb-safe-bottom))]"
          onClick={(e) => {
            if (e.target === e.currentTarget) setQuizModalOpen(false);
          }}
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#1B1A18] p-5 space-y-3 shadow-2xl max-h-[calc(100dvh-2rem-var(--cb-safe-top)-var(--cb-safe-bottom))] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold uppercase tracking-wider text-[#5C8B2F] dark:text-[#81B64C]">
                {t.learn.quizTitle}
              </h3>
              <button
                type="button"
                onClick={() => setQuizModalOpen(false)}
                className="text-xs font-bold text-slate-400 hover:text-white px-2 py-1"
              >
                {t.play.cancel}
              </button>
            </div>
            {lesson.quiz.map((q) => {
              const opts = language === 'bn' ? q.optionsBn : q.optionsEn;
              return (
                <div key={q.id} className="space-y-3">
                  <p className="text-sm font-bold text-slate-900 dark:text-white">
                    {language === 'bn' ? q.questionBn : q.questionEn}
                  </p>
                  <div className="grid grid-cols-1 gap-2">
                    {opts.map((opt, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setSelectedQuizChoice((s) => ({ ...s, [q.id]: idx }))}
                        className={`text-left px-3 py-2.5 min-h-[42px] rounded-xl border text-xs font-semibold ${
                          selectedQuizChoice[q.id] === idx
                            ? 'border-[#81B64C] bg-[#81B64C]/18 text-[#4E7925] dark:text-[#9CE05A]'
                            : 'border-slate-200 dark:border-white/10'
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={handleCheckQuiz}
                    className="cb-btn-green w-full py-2.5 rounded-xl font-extrabold text-xs"
                  >
                    {language === 'bn' ? 'উত্তর যাচাই করুন' : 'Check Answer'}
                  </button>
                  {quizFeedback && (
                    <p
                      className={`text-xs font-semibold ${
                        quizFeedback.correct ? 'text-emerald-400' : 'text-amber-400'
                      }`}
                    >
                      {quizFeedback.text}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
};
