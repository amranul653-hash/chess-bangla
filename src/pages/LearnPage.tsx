import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { BookOpen, CheckCircle2, Crown, Lock, Play, Sparkles, Trophy } from 'lucide-react';
import { ENDGAME_SCENARIOS, type EndgameScenario } from '../data/endgames';
import { LESSONS_DATA } from '../data/lessons';
import { XP_REWARDS } from '../config/xp';
import {
  markEndgameCompleted,
  readCompletedEndgameIds,
} from '../lib/chess/endgamePractice';
import { canAccessLesson } from '../lib/chess/entitlements';
import { useApp } from '../lib/i18n/useTranslation';
import { touchStreakAndPractice } from '../lib/repositories/localRepositories';
import { ArenaChessBoard } from '../components/chess/ArenaChessBoard';
import { EndgamePracticeModal } from '../components/chess/EndgamePracticeModal';
import { Modal } from '../components/ui/Modal';
import type { LessonLevel, LessonRecord } from '../types/chess';

const LEVEL_ORDER: LessonLevel[] = ['new_to_chess', 'beginner', 'intermediate', 'advanced'];

export const LearnPage: React.FC = () => {
  const { t, language, progress, setProgress, effectivePlan, settings } = useApp();
  const [searchParams] = useSearchParams();
  const [activeSection, setActiveSection] = useState<'lessons' | 'endgames'>(
    () => (searchParams.get('tab') === 'endgames' ? 'endgames' : 'lessons')
  );
  const [selectedLevel, setSelectedLevel] = useState<LessonLevel>('new_to_chess');
  const [activeLesson, setActiveLesson] = useState<LessonRecord | null>(null);
  const [selectedQuizChoice, setSelectedQuizChoice] = useState<Record<string, number>>({});
  const [quizFeedback, setQuizFeedback] = useState<string | null>(null);

  const [completedEndgameIds, setCompletedEndgameIds] = useState<string[]>(() =>
    readCompletedEndgameIds()
  );
  const [activeEndgame, setActiveEndgame] = useState<EndgameScenario | null>(null);

  useEffect(() => {
    if (searchParams.get('tab') === 'endgames') {
      setActiveSection('endgames');
    }
  }, [searchParams]);

  const visibleLessons = LESSONS_DATA.filter((l) => l.isPublished && l.level === selectedLevel);

  const handleEndgameCompleted = (scenario: EndgameScenario) => {
    const res = markEndgameCompleted(scenario.id);
    setCompletedEndgameIds(res.ids);
    if (res.newlyCompleted) {
      setProgress((prev) => {
        const updated = touchStreakAndPractice(prev, 3, scenario.xpReward);
        const codes = new Set(updated.unlockedAchievementCodes);
        codes.add('first_checkmate');
        codes.add('first_win');
        return {
          ...updated,
          unlockedAchievementCodes: Array.from(codes),
        };
      });
    }
  };

  const handleOpenLesson = (lesson: LessonRecord) => {
    setSelectedQuizChoice({});
    setQuizFeedback(null);
    setActiveLesson(lesson);
  };

  const handleMarkComplete = (lesson: LessonRecord) => {
    setProgress((prev) => {
      const alreadyDone = prev.completedLessonIds.includes(lesson.id);
      const nextLessons = alreadyDone
        ? prev.completedLessonIds
        : [...prev.completedLessonIds, lesson.id];
      const xpGain = alreadyDone ? 0 : XP_REWARDS.COMPLETE_LESSON;
      const updated = touchStreakAndPractice(prev, lesson.estimatedMinutes, xpGain);
      const codes = new Set(updated.unlockedAchievementCodes);
      codes.add('lesson_learner');
      if (lesson.slug === 'opening-principles') codes.add('opening_explorer');
      return {
        ...updated,
        completedLessonIds: nextLessons,
        unlockedAchievementCodes: Array.from(codes),
      };
    });
    setActiveLesson(null);
  };

  const handleCheckQuiz = (lesson: LessonRecord) => {
    if (lesson.quiz.length === 0) return;
    const q = lesson.quiz[0];
    const picked = selectedQuizChoice[q.id];
    if (picked === undefined) return;
    if (picked === q.correctIndex) {
      setQuizFeedback(language === 'bn' ? q.explanationBn : q.explanationEn);
      setProgress((prev) => {
        if (prev.passedQuizLessonIds.includes(lesson.id)) return prev;
        return {
          ...touchStreakAndPractice(prev, 2, XP_REWARDS.PASS_LESSON_QUIZ),
          passedQuizLessonIds: [...prev.passedQuizLessonIds, lesson.id],
        };
      });
    } else {
      setQuizFeedback(
        language === 'bn'
          ? 'আবার চেষ্টা করুন—উপরে মূল ধারণাটি দেখে নিন।'
          : 'Try again—review the Key Idea above.'
      );
    }
  };

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10192B] p-6 sm:p-8">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="max-w-2xl space-y-2">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-500">
              <BookOpen className="w-4 h-4" />
              <span>{t.brandName} Academy</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              {t.learn.heroTitle}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300">{t.learn.heroSubtitle}</p>
          </div>

          {/* Section Switcher: Structured Lessons vs Endgame Scenarios */}
          <div
            role="tablist"
            aria-label={language === 'bn' ? 'শিক্ষা বিভাগ' : 'Learn sections'}
            className="inline-flex items-center gap-1.5 p-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1220] self-start lg:self-auto"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeSection === 'lessons'}
              data-testid="learn-tab-lessons"
              onClick={() => setActiveSection('lessons')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-bold transition-colors ${
                activeSection === 'lessons'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
              }`}
            >
              <BookOpen className="w-4 h-4" />
              <span>{language === 'bn' ? 'পাঠ্যক্রম' : 'Lessons'}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeSection === 'endgames'}
              data-testid="learn-tab-endgames"
              onClick={() => setActiveSection('endgames')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-bold transition-colors ${
                activeSection === 'endgames'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
              }`}
            >
              <Crown className="w-4 h-4" />
              <span>
                {language === 'bn' ? 'এন্ডগেম অনুশীলন' : 'Endgame Scenarios'}
              </span>
              <span className="px-1.5 py-0.5 rounded bg-slate-900/20 text-[10px] font-extrabold tabular-nums">
                {completedEndgameIds.length}/{ENDGAME_SCENARIOS.length}
              </span>
            </button>
          </div>
        </div>

        {/* 4-Level Learning Path Timeline (Lessons Tab) */}
        {activeSection === 'lessons' && (
          <div className="mt-6 grid grid-cols-2 lg:grid-cols-4 gap-3">
            {LEVEL_ORDER.map((lvl, idx) => {
              const count = LESSONS_DATA.filter((l) => l.level === lvl && l.isPublished).length;
              const done = LESSONS_DATA.filter(
                (l) => l.level === lvl && progress.completedLessonIds.includes(l.id)
              ).length;
              const active = selectedLevel === lvl;
              return (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setSelectedLevel(lvl)}
                  className={`text-left p-4 rounded-xl border transition-colors ${
                    active
                      ? 'border-emerald-500 bg-emerald-500/15'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1220] hover:border-slate-600'
                  }`}
                >
                  <div className="text-[11px] font-semibold text-slate-400">
                    {language === 'bn' ? `ধাপ ${idx + 1}` : `Level ${idx + 1}`}
                  </div>
                  <div className="text-sm font-bold mt-0.5">{t.learn.levels[lvl]}</div>
                  <div className="text-xs text-emerald-500 font-semibold mt-1 tabular-nums">
                    {done} / {count} {t.learn.completed}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Lesson Grid OR Endgame Scenarios Library */}
      {activeSection === 'lessons' ? (
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {visibleLessons.map((lesson) => {
            const isCompleted = progress.completedLessonIds.includes(lesson.id);
            const access = canAccessLesson(lesson, effectivePlan, progress.completedLessonIds);

            return (
              <button
                key={lesson.id}
                type="button"
                onClick={() => handleOpenLesson(lesson)}
                className="text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10192B] p-5 hover:border-emerald-500/50 transition-colors flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs text-slate-400 tabular-nums">
                    <span>
                      {language === 'bn' ? `পাঠ ${lesson.order}` : `Lesson ${lesson.order}`} ·{' '}
                      {lesson.estimatedMinutes} min
                    </span>
                    {isCompleted ? (
                      <span className="inline-flex items-center gap-1 text-emerald-500 font-semibold">
                        <CheckCircle2 className="w-4 h-4" />
                        {t.learn.completed}
                      </span>
                    ) : !access.unlocked ? (
                      <span className="inline-flex items-center gap-1 text-amber-400 font-semibold">
                        <Lock className="w-3.5 h-3.5" />
                        Pro
                      </span>
                    ) : (
                      <span className="text-cyan-400 font-semibold">{t.learn.open}</span>
                    )}
                  </div>

                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    {language === 'bn' ? lesson.titleBn : lesson.titleEn}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    {language === 'bn' ? lesson.summaryBn : lesson.summaryEn}
                  </p>
                </div>

                <div className="text-xs font-semibold text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800/80">
                  {lesson.theme}
                </div>
              </button>
            );
          })}
        </section>
      ) : (
        <section
          data-testid="endgame-scenarios-library"
          aria-label={language === 'bn' ? 'এন্ডগেম অনুশীলন লাইব্রেরি' : 'Endgame Scenarios Library'}
          className="space-y-4"
        >
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10192B] p-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                {language === 'bn'
                  ? 'মৌলিক এন্ডগেম কিস্তিমাত লাইব্রেরি'
                  : 'Fundamental Endgame Checkmate Library'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {language === 'bn'
                  ? 'রাজা ও নৌকা, মন্ত্রী, দুই নৌকা এবং ব্যাক-র‍্যাংক কিস্তিমাত সরাসরি বোর্ডে অনুশীলন করুন।'
                  : 'Practice King & Rook, King & Queen, Two Rooks Ladder, and Back-Rank mates interactively against a defending King.'}
              </p>
            </div>
            <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs font-bold text-emerald-500 tabular-nums">
              <Trophy className="w-4 h-4" />
              <span>
                {language === 'bn'
                  ? `সম্পন্ন: ${completedEndgameIds.length} / ${ENDGAME_SCENARIOS.length}`
                  : `Mastered: ${completedEndgameIds.length} / ${ENDGAME_SCENARIOS.length}`}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {ENDGAME_SCENARIOS.map((scenario) => {
              const isCompleted = completedEndgameIds.includes(scenario.id);
              const diffBadge =
                scenario.difficulty === 'essential'
                  ? {
                      label: language === 'bn' ? 'মৌলিক' : 'Essential',
                      cls: 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30',
                    }
                  : scenario.difficulty === 'intermediate'
                  ? {
                      label: language === 'bn' ? 'মধ্যম' : 'Intermediate',
                      cls: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
                    }
                  : {
                      label: language === 'bn' ? 'দক্ষতা' : 'Mastery',
                      cls: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30',
                    };

              return (
                <div
                  key={scenario.id}
                  data-testid={`endgame-card-${scenario.id}`}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10192B] p-5 flex flex-col justify-between gap-4 hover:border-emerald-500/50 transition-colors"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className={`px-2 py-0.5 rounded border font-bold text-[11px] ${diffBadge.cls}`}>
                        {diffBadge.label}
                      </span>
                      {isCompleted ? (
                        <span className="inline-flex items-center gap-1 text-emerald-500 font-bold">
                          <CheckCircle2 className="w-4 h-4" />
                          <span>{language === 'bn' ? 'সম্পন্ন' : 'Completed'}</span>
                        </span>
                      ) : (
                        <span className="text-amber-400 font-bold tabular-nums">
                          +{scenario.xpReward} XP
                        </span>
                      )}
                    </div>

                    {/* Mini Board Preview */}
                    <div className="max-w-[180px] mx-auto pointer-events-none">
                      <ArenaChessBoard
                        fen={scenario.initialFen}
                        boardTheme={settings.boardTheme}
                        pieceTheme={settings.pieceTheme}
                        showCoordinates={false}
                        perspective3d={false}
                        interactive={false}
                      />
                    </div>

                    <div className="space-y-1">
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">
                        {language === 'bn' ? scenario.titleBn : scenario.titleEn}
                      </h3>
                      <div className="text-[11px] font-semibold text-cyan-400">
                        {language === 'bn' ? scenario.patternBn : scenario.patternEn}
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                        {language === 'bn' ? scenario.summaryBn : scenario.summaryEn}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    data-testid={`endgame-practice-btn-${scenario.id}`}
                    onClick={() => setActiveEndgame(scenario)}
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition-colors"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>
                      {isCompleted
                        ? language === 'bn'
                          ? 'পুনরায় অনুশীলন'
                          : 'Practice Again'
                        : language === 'bn'
                        ? 'বোর্ডে অনুশীলন করুন'
                        : 'Practice Pattern'}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Lesson Detail Modal */}
      <Modal
        open={Boolean(activeLesson)}
        onClose={() => setActiveLesson(null)}
        title={
          activeLesson
            ? `${language === 'bn' ? `পাঠ ${activeLesson.order}: ` : `Lesson ${activeLesson.order}: `}${
                language === 'bn' ? activeLesson.titleBn : activeLesson.titleEn
              }`
            : ''
        }
        maxWidthClass="max-w-2xl"
      >
        {activeLesson && (
          <div className="space-y-5">
            {activeLesson.isPremium && effectivePlan === 'free' ? (
              <div className="p-5 rounded-xl bg-amber-500/15 border border-amber-500/40 text-sm space-y-2">
                <div className="font-bold text-amber-400">
                  {language === 'bn'
                    ? 'প্রো / মাস্টার সদস্যতার পাঠ'
                    : 'Pro / Master Curriculum Lesson'}
                </div>
                <p className="text-xs text-slate-300">
                  {language === 'bn'
                    ? 'এই উন্নত পাঠটি প্রো এবং মাস্টার প্ল্যানে অন্তর্ভুক্ত। প্রিভিউ দেখতে সেটিংস থেকে ডেভেলপমেন্ট প্ল্যান প্রিভিউ পরিবর্তন করতে পারেন।'
                    : 'This lesson is part of Pro & Master plans.'}
                </p>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
                  {activeLesson.demoFen && (
                    <div className="md:col-span-5">
                      <ArenaChessBoard
                        fen={activeLesson.demoFen}
                        boardTheme={settings.boardTheme}
                        pieceTheme={settings.pieceTheme}
                        showCoordinates={settings.showCoordinates}
                        interactive={false}
                      />
                    </div>
                  )}
                  <div className={`${activeLesson.demoFen ? 'md:col-span-7' : 'md:col-span-12'} space-y-4`}>
                    <p className="text-sm text-slate-600 dark:text-slate-200 leading-relaxed whitespace-pre-line">
                      {language === 'bn' ? activeLesson.explanationBn : activeLesson.explanationEn}
                    </p>
                    <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30">
                      <div className="text-xs font-bold text-emerald-500 flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>{t.learn.keyIdea}</span>
                      </div>
                      <p className="text-xs mt-1 text-slate-700 dark:text-slate-200">
                        {language === 'bn' ? activeLesson.keyIdeaBn : activeLesson.keyIdeaEn}
                      </p>
                    </div>
                    <div className="p-3.5 rounded-xl bg-slate-100 dark:bg-[#0B1220] border border-slate-200 dark:border-slate-800">
                      <div className="text-xs font-bold text-amber-400">{t.learn.practicePrompt}</div>
                      <p className="text-xs mt-1 text-slate-600 dark:text-slate-300">
                        {language === 'bn'
                          ? activeLesson.practicePromptBn
                          : activeLesson.practicePromptEn}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Mini Quiz */}
                {activeLesson.quiz.length > 0 && (
                  <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1220] space-y-3">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      {t.learn.quizTitle}
                    </h3>
                    {activeLesson.quiz.map((q) => {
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
                                className={`text-left px-3 py-2 rounded-lg border text-xs font-medium ${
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
                            onClick={() => handleCheckQuiz(activeLesson)}
                            className="px-3.5 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-700 text-white text-xs font-semibold"
                          >
                            {language === 'bn' ? 'উত্তর যাচাই করুন' : 'Check Answer'}
                          </button>
                          {quizFeedback && (
                            <p className="text-xs text-emerald-400 font-medium">{quizFeedback}</p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="flex justify-end pt-2">
                  <button
                    type="button"
                    onClick={() => handleMarkComplete(activeLesson)}
                    className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm"
                  >
                    {t.learn.markComplete}
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </Modal>

      {/* Interactive Endgame Checkmate Practice Modal */}
      <EndgamePracticeModal
        key={activeEndgame?.id ?? 'closed'}
        scenario={activeEndgame}
        completedIds={completedEndgameIds}
        hasNext={
          Boolean(activeEndgame) &&
          ENDGAME_SCENARIOS.findIndex((s) => s.id === activeEndgame?.id) <
            ENDGAME_SCENARIOS.length - 1
        }
        onClose={() => setActiveEndgame(null)}
        onCompleted={handleEndgameCompleted}
        onNextScenario={() => {
          if (!activeEndgame) return;
          const idx = ENDGAME_SCENARIOS.findIndex((s) => s.id === activeEndgame.id);
          const next = ENDGAME_SCENARIOS[idx + 1];
          if (next) setActiveEndgame(next);
        }}
      />
    </div>
  );
};
