import React, { useEffect, useState } from 'react';
import type { Square } from 'chess.js';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  HelpCircle,
  Lock,
  RotateCcw,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { LESSON_EXERCISES } from '../../data/lessonExercises';
import { LESSON_ID_TO_MINI_GAME_ID } from '../../data/pieceMiniGames';
import { evaluateLessonExerciseMove } from '../../lib/chess/lessonRunner';
import { playChessMoveSound } from '../../lib/audio/chessSounds';
import { useApp } from '../../lib/i18n/useTranslation';
import type { LessonRecord } from '../../types/chess';
import { ArenaChessBoard } from './ArenaChessBoard';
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
  const { t, language, progress, settings } = useApp();
  const plan = LESSON_EXERCISES[lesson.id];
  const pieceMiniGameId = LESSON_ID_TO_MINI_GAME_ID[lesson.id];

  const [fen, setFen] = useState<string>(() => plan?.initialFen ?? lesson.demoFen ?? '');
  const [stepIndex, setStepIndex] = useState<number>(0);
  const [drillCompleted, setDrillCompleted] = useState<boolean>(false);
  const [moveFeedback, setMoveFeedback] = useState<{
    kind: 'success' | 'error';
    text: string;
  } | null>(null);
  const [showHint, setShowHint] = useState<boolean>(false);
  const [selectedQuizChoice, setSelectedQuizChoice] = useState<Record<string, number>>({});
  const [quizFeedback, setQuizFeedback] = useState<{
    correct: boolean;
    text: string;
  } | null>(null);

  useEffect(() => {
    const p = LESSON_EXERCISES[lesson.id];
    setFen(p?.initialFen ?? lesson.demoFen ?? '');
    setStepIndex(0);
    setDrillCompleted(false);
    setMoveFeedback(null);
    setShowHint(false);
    setSelectedQuizChoice({});
    setQuizFeedback(null);
  }, [lesson.id, lesson.demoFen]);

  const currentStep = plan?.steps[stepIndex];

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
            ? 'আবার চেষ্টা করুন—পাশের মূল ধারণাটি দেখে নিন।'
            : 'Try again—review the Key Idea card.',
      });
    }
  };

  return (
    <section
      data-testid="interactive-lesson-workspace"
      className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10192B] p-5 sm:p-6 space-y-5"
    >
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            data-testid="lesson-back-to-list-btn"
            onClick={onBackToList}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 hover:border-emerald-500/50 text-xs font-bold whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span>{language === 'bn' ? 'সব পাঠ' : 'All Lessons'}</span>
          </button>
          <div className="min-w-0">
            <div className="text-xs font-semibold text-emerald-500 tabular-nums">
              {language === 'bn' ? `পাঠ ${lesson.order}` : `Lesson ${lesson.order}`} · {lesson.theme} ·{' '}
              {lesson.estimatedMinutes} min
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold truncate text-slate-900 dark:text-white">
              {language === 'bn' ? lesson.titleBn : lesson.titleEn}
            </h2>
          </div>
        </div>

        {isCompleted && (
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-500 shrink-0">
            <CheckCircle2 className="w-4 h-4" />
            <span>{t.learn.completed}</span>
          </span>
        )}
      </div>

      {isLockedByPlan ? (
        <div className="p-6 rounded-2xl bg-amber-500/15 border border-amber-500/40 space-y-2 text-sm">
          <div className="flex items-center gap-2 font-bold text-amber-400">
            <Lock className="w-4 h-4" />
            <span>
              {language === 'bn' ? 'প্রো / মাস্টার সদস্যতার পাঠ' : 'Pro / Master Curriculum Lesson'}
            </span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            {language === 'bn'
              ? 'এই উন্নত পাঠ ও ইন্টারেক্টিভ বোর্ড অনুশীলন প্রো/মাস্টার প্ল্যানে অন্তর্ভুক্ত। সেটিংস থেকে ডেভেলপমেন্ট প্ল্যান প্রিভিউ পরিবর্তন করে দেখে নিতে পারেন।'
              : 'This lesson and its interactive board drills are part of Pro & Master plans.'}
          </p>
        </div>
      ) : pieceMiniGameId ? (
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
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Zone: Interactive Practice Board */}
          <div className="lg:col-span-6 space-y-3">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-emerald-500 tabular-nums">
                {plan
                  ? language === 'bn'
                    ? `ইন্টারেক্টিভ বোর্ড অনুশীলন · ধাপ ${Math.min(stepIndex + 1, plan.steps.length)} / ${plan.steps.length}`
                    : `Interactive Board Drill · Step ${Math.min(stepIndex + 1, plan.steps.length)} / ${plan.steps.length}`
                  : language === 'bn'
                  ? 'বোর্ড প্রদর্শনী'
                  : 'Board Demo'}
              </span>
              {plan && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowHint((v) => !v)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-amber-500/40 text-amber-400 text-[11px] font-bold"
                  >
                    <HelpCircle className="w-3.5 h-3.5" />
                    <span>{language === 'bn' ? 'ইঙ্গিত' : 'Hint'}</span>
                  </button>
                  <button
                    type="button"
                    data-testid="lesson-reset-board-btn"
                    onClick={handleResetDrill}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 text-[11px] font-bold"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{language === 'bn' ? 'রিসেট' : 'Reset'}</span>
                  </button>
                </div>
              )}
            </div>

            <div className="max-w-[440px] mx-auto lg:mx-0">
              <ArenaChessBoard
                fen={fen}
                orientation={plan?.playerColor ?? 'w'}
                boardTheme={settings.boardTheme}
                pieceTheme={settings.pieceTheme}
                showCoordinates={settings.showCoordinates}
                showLegalDots={settings.showLegalDots}
                perspective3d={false}
                interactive={Boolean(plan) && !drillCompleted}
                allowInsufficientMaterialMoves={true}
                allowedColor={plan?.playerColor ?? 'w'}
                onMoveAttempt={handleBoardMoveAttempt}
                ariaLabel={`Interactive board for Lesson ${lesson.order}`}
              />
            </div>

            {/* Active Move Instruction & Feedback */}
            {plan && (
              <div className="space-y-2">
                {!drillCompleted && currentStep && (
                  <div
                    data-testid="lesson-step-instruction"
                    className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#0B1220] border border-emerald-500/35 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100"
                  >
                    {language === 'bn' ? currentStep.instructionBn : currentStep.instructionEn}
                  </div>
                )}

                {showHint && currentStep && !drillCompleted && (
                  <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/35 text-xs text-amber-300">
                    {language === 'bn' ? currentStep.hintBn : currentStep.hintEn}
                  </div>
                )}

                {moveFeedback && (
                  <div
                    data-testid="lesson-move-feedback"
                    className={`p-3.5 rounded-xl border flex items-start gap-2 text-xs ${
                      moveFeedback.kind === 'success'
                        ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-400'
                        : 'bg-rose-500/15 border-rose-500/35 text-rose-300'
                    }`}
                  >
                    {moveFeedback.kind === 'success' ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    ) : (
                      <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    )}
                    <span>{moveFeedback.text}</span>
                  </div>
                )}

                {drillCompleted && (
                  <div
                    data-testid="lesson-drill-complete-banner"
                    className="p-3.5 rounded-xl bg-emerald-500/20 border border-emerald-500/50 text-xs font-bold text-emerald-400 flex items-center gap-2"
                  >
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>
                      {language === 'bn'
                        ? 'দারুণ! এই পাঠের সব বোর্ড অনুশীলন সম্পন্ন হয়েছে।'
                        : 'Well done! You completed all interactive moves in this lesson.'}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right Zone: Step Checklist, Explanation, Key Idea & Mini Quiz */}
          <div className="lg:col-span-6 space-y-4">
            <p className="text-sm text-slate-600 dark:text-slate-200 leading-relaxed whitespace-pre-line">
              {language === 'bn' ? lesson.explanationBn : lesson.explanationEn}
            </p>

            <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30">
              <div className="text-xs font-bold text-emerald-500 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                <span>{t.learn.keyIdea}</span>
              </div>
              <p className="text-xs mt-1 text-slate-700 dark:text-slate-200">
                {language === 'bn' ? lesson.keyIdeaBn : lesson.keyIdeaEn}
              </p>
            </div>

            {/* Step-by-Step Progress Checklist */}
            {plan && (
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#0B1220] border border-slate-200 dark:border-slate-800 space-y-2.5">
                <div className="text-xs font-bold text-slate-400">
                  {language === 'bn' ? 'ধাপে ধাপে অনুশীলন' : 'Move-by-Move Steps'}
                </div>
                <div className="space-y-2">
                  {plan.steps.map((s, idx) => {
                    const done = drillCompleted || idx < stepIndex;
                    const active = !drillCompleted && idx === stepIndex;
                    return (
                      <div
                        key={s.id}
                        className={`flex items-start gap-2.5 text-xs p-2.5 rounded-lg border ${
                          done
                            ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-400'
                            : active
                            ? 'border-amber-500/40 bg-amber-500/10 text-slate-900 dark:text-white'
                            : 'border-slate-200 dark:border-slate-800 text-slate-500'
                        }`}
                      >
                        <CheckCircle2
                          className={`w-4 h-4 shrink-0 mt-0.5 ${
                            done ? 'text-emerald-500' : 'text-slate-400 opacity-50'
                          }`}
                        />
                        <span>{language === 'bn' ? s.instructionBn : s.instructionEn}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Mini Quiz */}
            {lesson.quiz.length > 0 && (
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1220] space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  {t.learn.quizTitle}
                </h3>
                {lesson.quiz.map((q) => {
                  const opts = language === 'bn' ? q.optionsBn : q.optionsEn;
                  return (
                    <div key={q.id} className="space-y-2">
                      <p className="text-sm font-semibold">
                        {language === 'bn' ? q.questionBn : q.questionEn}
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {opts.map((opt, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() =>
                              setSelectedQuizChoice((s) => ({ ...s, [q.id]: idx }))
                            }
                            className={`text-left px-3 py-2 min-h-[40px] rounded-lg border text-xs font-medium ${
                              selectedQuizChoice[q.id] === idx
                                ? 'border-emerald-500 bg-emerald-500/15 text-emerald-400'
                                : 'border-slate-300 dark:border-slate-700'
                            }`}
                          >
                            {opt}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={handleCheckQuiz}
                        className="px-3.5 py-2 min-h-[38px] rounded-lg bg-slate-900 dark:bg-slate-700 text-white text-xs font-semibold"
                      >
                        {language === 'bn' ? 'উত্তর যাচাই করুন' : 'Check Answer'}
                      </button>
                      {quizFeedback && (
                        <p
                          className={`text-xs font-medium ${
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
            )}

            {/* Complete & Next Lesson Buttons */}
            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                data-testid="lesson-complete-btn"
                onClick={() => onCompleteLesson(lesson, false)}
                className="px-4 py-2.5 min-h-[44px] rounded-xl border border-emerald-500/50 text-emerald-500 hover:bg-emerald-500/10 font-bold text-xs sm:text-sm whitespace-nowrap"
              >
                {t.learn.markComplete}
              </button>
              {hasNextLesson && (
                <button
                  type="button"
                  data-testid="lesson-complete-next-btn"
                  onClick={() => onCompleteLesson(lesson, true)}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 min-h-[44px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs sm:text-sm whitespace-nowrap"
                >
                  <span>
                    {language === 'bn' ? 'সম্পন্ন ও পরবর্তী পাঠ' : 'Complete & Next Lesson'}
                  </span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
