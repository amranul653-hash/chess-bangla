import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  BookOpen,
  CheckCircle2,
  Crown,
  Gamepad2,
  LayoutGrid,
  Lock,
  Map,
  Play,
  Trophy,
} from 'lucide-react';
import { ENDGAME_SCENARIOS, type EndgameScenario } from '../data/endgames';
import { LESSONS_DATA } from '../data/lessons';
import { LESSON_EXERCISES } from '../data/lessonExercises';
import { PIECE_MINI_GAMES } from '../data/pieceMiniGames';
import { XP_REWARDS } from '../config/xp';
import {
  markEndgameCompleted,
  readCompletedEndgameIds,
} from '../lib/chess/endgamePractice';
import { canAccessLesson } from '../lib/chess/entitlements';
import type { PieceMiniGameId } from '../lib/chess/pieceMiniGame';
import { useApp } from '../lib/i18n/useTranslation';
import { touchStreakAndPractice } from '../lib/repositories/localRepositories';
import { ArenaChessBoard } from '../components/chess/ArenaChessBoard';
import { EndgamePracticeModal } from '../components/chess/EndgamePracticeModal';
import { InteractiveLessonWorkspace } from '../components/chess/InteractiveLessonWorkspace';
import { LearnPathMap } from '../components/chess/LearnPathMap';
import { PieceMiniGameWorkspace } from '../components/chess/PieceMiniGameWorkspace';
import type { LessonLevel, LessonRecord } from '../types/chess';

type CourseTrackFilter = 'all' | LessonLevel;
type CourseDisplayMode = 'path' | 'list';
type LearnSectionTab = 'pieces' | 'lessons' | 'endgames';

export const LearnPage: React.FC = () => {
  const { t, language, progress, setProgress, effectivePlan, settings } = useApp();
  const [searchParams] = useSearchParams();
  const [activeSection, setActiveSection] = useState<LearnSectionTab>(() => {
    const tab = searchParams.get('tab');
    if (tab === 'endgames') return 'endgames';
    if (tab === 'pieces') return 'pieces';
    return 'lessons';
  });
  const [activePieceId, setActivePieceId] = useState<PieceMiniGameId>('pawn');
  const [displayMode, setDisplayMode] = useState<CourseDisplayMode>('path');
  const [trackFilter, setTrackFilter] = useState<CourseTrackFilter>('all');
  const [activeLesson, setActiveLesson] = useState<LessonRecord | null>(null);

  const [completedEndgameIds, setCompletedEndgameIds] = useState<string[]>(() =>
    readCompletedEndgameIds()
  );
  const [activeEndgame, setActiveEndgame] = useState<EndgameScenario | null>(null);

  useEffect(() => {
    const tab = searchParams.get('tab');
    if (tab === 'endgames') {
      setActiveSection('endgames');
    } else if (tab === 'pieces') {
      setActiveSection('pieces');
    } else if (tab === 'lessons' || tab === 'course') {
      setActiveSection('lessons');
    }
  }, [searchParams]);

  const allPublishedLessons = useMemo(
    () => LESSONS_DATA.filter((l) => l.isPublished).sort((a, b) => a.order - b.order),
    []
  );

  const visibleLessons = useMemo(
    () =>
      trackFilter === 'all'
        ? allPublishedLessons
        : allPublishedLessons.filter((l) => l.level === trackFilter),
    [allPublishedLessons, trackFilter]
  );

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

  const handleQuizPassed = (lessonId: string) => {
    setProgress((prev) => {
      if (prev.passedQuizLessonIds.includes(lessonId)) return prev;
      return {
        ...touchStreakAndPractice(prev, 2, XP_REWARDS.PASS_LESSON_QUIZ),
        passedQuizLessonIds: [...prev.passedQuizLessonIds, lessonId],
      };
    });
  };

  const handleCompleteMiniGame = (lessonId: string) => {
    setProgress((prev) => {
      const alreadyDone = prev.completedLessonIds.includes(lessonId);
      const nextLessons = alreadyDone
        ? prev.completedLessonIds
        : [...prev.completedLessonIds, lessonId];
      const xpGain = alreadyDone ? 0 : XP_REWARDS.COMPLETE_LESSON;
      const updated = touchStreakAndPractice(prev, 3, xpGain);
      const codes = new Set(updated.unlockedAchievementCodes);
      codes.add('lesson_learner');
      return {
        ...updated,
        completedLessonIds: nextLessons,
        unlockedAchievementCodes: Array.from(codes),
      };
    });
  };

  const handleCompleteLesson = (lesson: LessonRecord, goToNext: boolean) => {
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

    if (goToNext) {
      const idx = allPublishedLessons.findIndex((l) => l.id === lesson.id);
      const next = allPublishedLessons[idx + 1] ?? null;
      setActiveLesson(next);
    } else {
      setActiveLesson(null);
    }
  };

  const isLessonLockedView = activeSection === 'lessons' && Boolean(activeLesson);
  const isCompactRoadmapHeader =
    activeSection === 'lessons' && displayMode === 'path' && !activeLesson;

  return (
    <div className={isLessonLockedView ? 'h-full min-h-0 flex flex-col' : 'space-y-3'}>
      {/* Hero Banner (compact in Roadmap mode, hidden during locked active lesson workspace) */}
      {!isLessonLockedView && (
      <section className={`rounded-2xl border border-[#E2DFD9] dark:border-[#3D3A36] bg-white dark:bg-[#302E2B] ${isCompactRoadmapHeader ? 'p-2.5 sm:p-3.5' : 'p-4 sm:p-5'}`}>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {!isCompactRoadmapHeader && (
          <div className="max-w-2xl space-y-2">
            <div className="inline-flex items-center gap-2 text-xs font-bold text-[#5C8B2F] dark:text-[#81B64C]">
              <BookOpen className="w-4 h-4" />
              <span>
                {t.brandName} Academy ·{' '}
                <span className="tabular-nums">
                  {progress.completedLessonIds.length}/{allPublishedLessons.length}{' '}
                  {t.learn.completed}
                </span>
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              {t.learn.heroTitle}
            </h1>
            <p className="text-sm text-slate-600 dark:text-[#C5C2BC]">
              {language === 'bn'
                ? 'পাঠ ১, ২, ৩… প্রতিটি ধাপে সরাসরি বোর্ডে চাল দিয়ে গুটির গতিবিধি, নিয়ম ও কৌশল শিখুন।'
                : 'Step through Lessons 1, 2, 3… with interactive move-by-move board drills for pieces, rules, and tactics.'}
            </p>
          </div>
          )}

          {/* Section Switcher: Piece Mini-Game vs Course (1-26) vs Endgame Scenarios */}
          <div
            role="tablist"
            aria-label={language === 'bn' ? 'শিক্ষা বিভাগ' : 'Learn sections'}
            className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-xl border border-[#E2DFD9] dark:border-[#3D3A36] bg-[#F4F3EF] dark:bg-[#262421] self-start lg:self-auto"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeSection === 'pieces'}
              data-testid="learn-tab-pieces"
              onClick={() => {
                setActiveLesson(null);
                setActiveSection('pieces');
              }}
              className={`inline-flex items-center gap-2 px-3.5 py-2 min-h-[40px] rounded-lg text-xs sm:text-sm font-bold transition-colors whitespace-nowrap ${
                activeSection === 'pieces'
                  ? 'bg-[#81B64C] text-[#121C08]'
                  : 'text-slate-600 dark:text-[#C5C2BC] hover:bg-slate-200/70 dark:hover:bg-[#383531]'
              }`}
            >
              <Gamepad2 className="w-4 h-4 shrink-0" />
              <span>{language === 'bn' ? 'গুটি চালনা গেম' : 'Piece Mini-Game'}</span>
              <span className="px-1.5 py-0.5 rounded bg-black/15 text-[10px] font-extrabold tabular-nums">
                {
                  PIECE_MINI_GAMES.filter((g) =>
                    progress.completedLessonIds.includes(g.lessonId)
                  ).length
                }
                /{PIECE_MINI_GAMES.length}
              </span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeSection === 'lessons'}
              data-testid="learn-tab-lessons"
              onClick={() => setActiveSection('lessons')}
              className={`inline-flex items-center gap-2 px-3.5 py-2 min-h-[40px] rounded-lg text-xs sm:text-sm font-bold transition-colors whitespace-nowrap ${
                activeSection === 'lessons'
                  ? 'bg-[#81B64C] text-[#121C08]'
                  : 'text-slate-600 dark:text-[#C5C2BC] hover:bg-slate-200/70 dark:hover:bg-[#383531]'
              }`}
            >
              <BookOpen className="w-4 h-4 shrink-0" />
              <span>{language === 'bn' ? 'পাঠ্যক্রম (১–২৬)' : 'Course (1–26)'}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeSection === 'endgames'}
              data-testid="learn-tab-endgames"
              onClick={() => {
                setActiveLesson(null);
                setActiveSection('endgames');
              }}
              className={`inline-flex items-center gap-2 px-3.5 py-2 min-h-[40px] rounded-lg text-xs sm:text-sm font-bold transition-colors whitespace-nowrap ${
                activeSection === 'endgames'
                  ? 'bg-[#81B64C] text-[#121C08]'
                  : 'text-slate-600 dark:text-[#C5C2BC] hover:bg-slate-200/70 dark:hover:bg-[#383531]'
              }`}
            >
              <Crown className="w-4 h-4 shrink-0" />
              <span>{language === 'bn' ? 'এন্ডগেম অনুশীলন' : 'Endgames'}</span>
              <span className="px-1.5 py-0.5 rounded bg-black/15 text-[10px] font-extrabold tabular-nums">
                {completedEndgameIds.length}/{ENDGAME_SCENARIOS.length}
              </span>
            </button>
          </div>
        </div>

        {/* Track Filter + Path/List Display Mode Toggle (hidden in compact roadmap mode; list button lives inside roadmap dock) */}
        {activeSection === 'lessons' && !activeLesson && !isCompactRoadmapHeader && (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: 'all', bn: 'সব পাঠ (১–২৬)', en: 'All Lessons (1–26)' },
                  { id: 'new_to_chess', bn: '১–১২ · মূল নিয়ম ও গুটি', en: '1–12 · Pieces & Rules' },
                  { id: 'beginner', bn: '১৩–১৯ · ওপেনিং ও কৌশল', en: '13–19 · Openings & Tactics' },
                  { id: 'intermediate', bn: '২০–২৩ · স্ট্র্যাটেজি', en: '20–23 · Strategy' },
                  { id: 'advanced', bn: '২৪–২৬ · মাস্টারি', en: '24–26 · Mastery' },
                ] as const
              ).map((tab) => {
                const active = trackFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setTrackFilter(tab.id)}
                    className={`px-3.5 py-2 min-h-[38px] rounded-xl text-xs font-bold border transition-colors whitespace-nowrap ${
                      active
                        ? 'border-[#81B64C] bg-[#81B64C]/18 text-[#4E7925] dark:text-[#9CE05A]'
                        : 'border-[#E2DFD9] dark:border-[#3D3A36] bg-[#F4F3EF] dark:bg-[#262421] text-slate-600 dark:text-[#C5C2BC] hover:border-slate-500'
                    }`}
                  >
                    {language === 'bn' ? tab.bn : tab.en}
                  </button>
                );
              })}
            </div>

            <div
              role="group"
              aria-label={language === 'bn' ? 'দেখার ধরন' : 'Course view mode'}
              className="inline-flex items-center gap-1 p-1 rounded-xl border border-[#E2DFD9] dark:border-[#3D3A36] bg-[#F4F3EF] dark:bg-[#262421]"
            >
              <button
                type="button"
                data-testid="learn-view-path-btn"
                onClick={() => setDisplayMode('path')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                  displayMode === 'path'
                    ? 'bg-[#81B64C] text-[#121C08]'
                    : 'text-slate-600 dark:text-[#C5C2BC]'
                }`}
              >
                <Map className="w-3.5 h-3.5 shrink-0" />
                <span>{language === 'bn' ? 'পাথ ম্যাপ' : 'Path View'}</span>
              </button>
              <button
                type="button"
                data-testid="learn-view-list-btn"
                onClick={() => setDisplayMode('list')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                  displayMode === 'list'
                    ? 'bg-[#81B64C] text-[#121C08]'
                    : 'text-slate-600 dark:text-[#C5C2BC]'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
                <span>{language === 'bn' ? 'তালিকা' : 'List View'}</span>
              </button>
            </div>
          </div>
        )}
      </section>
      )}

      {/* Piece Mini-Game OR Active Lesson OR Winding Path Map OR Card Grid OR Endgame Scenarios */}
      {activeSection === 'pieces' ? (
        <PieceMiniGameWorkspace
          activePieceId={activePieceId}
          onSelectPieceId={setActivePieceId}
          completedLessonIds={progress.completedLessonIds}
          onCompleteMiniGame={handleCompleteMiniGame}
        />
      ) : activeSection === 'lessons' ? (
        activeLesson ? (
          <InteractiveLessonWorkspace
            lesson={activeLesson}
            isCompleted={progress.completedLessonIds.includes(activeLesson.id)}
            isLockedByPlan={activeLesson.isPremium && effectivePlan === 'free'}
            hasNextLesson={
              allPublishedLessons.findIndex((l) => l.id === activeLesson.id) <
              allPublishedLessons.length - 1
            }
            onBackToList={() => setActiveLesson(null)}
            onQuizPassed={handleQuizPassed}
            onCompleteLesson={handleCompleteLesson}
            onMarkMiniGameComplete={handleCompleteMiniGame}
          />
        ) : displayMode === 'path' ? (
          <LearnPathMap
            lessons={visibleLessons}
            completedLessonIds={progress.completedLessonIds}
            effectivePlan={effectivePlan}
            language={language}
            pieceTheme={settings.pieceTheme}
            onSelectLesson={(lesson) => setActiveLesson(lesson)}
            onToggleListView={() => setDisplayMode('list')}
          />
        ) : (
          <section
            data-testid="lessons-progression-list"
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"
          >
            {visibleLessons.map((lesson) => {
              const isCompleted = progress.completedLessonIds.includes(lesson.id);
              const access = canAccessLesson(lesson, effectivePlan, progress.completedLessonIds);
              const exercise = LESSON_EXERCISES[lesson.id];
              const stepCount = exercise?.steps.length ?? 1;

              return (
                <button
                  key={lesson.id}
                  type="button"
                  data-testid={`lesson-card-${lesson.order}`}
                  onClick={() => setActiveLesson(lesson)}
                  className="text-left rounded-2xl border border-[#E2DFD9] dark:border-[#3D3A36] bg-white dark:bg-[#302E2B] p-5 hover:border-[#81B64C]/70 transition-colors flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-400 tabular-nums">
                      <span className="font-bold text-[#5C8B2F] dark:text-[#81B64C]">
                        {language === 'bn' ? `পাঠ ${lesson.order}` : `Lesson ${lesson.order}`}
                        <span className="text-slate-400 font-medium">
                          {' '}
                          · {lesson.estimatedMinutes} min ·{' '}
                          {language === 'bn'
                            ? `${stepCount} ধাপ`
                            : `${stepCount} ${stepCount === 1 ? 'drill' : 'drills'}`}
                        </span>
                      </span>
                      {isCompleted ? (
                        <span className="inline-flex items-center gap-1 text-[#5C8B2F] dark:text-[#81B64C] font-semibold shrink-0">
                          <CheckCircle2 className="w-4 h-4" />
                          <span>{t.learn.completed}</span>
                        </span>
                      ) : !access.unlocked ? (
                        <span className="inline-flex items-center gap-1 text-amber-400 font-semibold shrink-0">
                          <Lock className="w-3.5 h-3.5" />
                          <span>Pro</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-cyan-400 font-semibold shrink-0">
                          <Play className="w-3.5 h-3.5" />
                          <span>{language === 'bn' ? 'অনুশীলন' : 'Practice'}</span>
                        </span>
                      )}
                    </div>

                    <h2 className="text-base font-bold text-slate-900 dark:text-white">
                      {language === 'bn' ? lesson.titleBn : lesson.titleEn}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-[#C5C2BC] leading-relaxed">
                      {language === 'bn' ? lesson.summaryBn : lesson.summaryEn}
                    </p>
                  </div>

                  <div className="flex items-center justify-between text-xs font-semibold text-slate-400 pt-2.5 border-t border-[#E2DFD9] dark:border-[#3D3A36]">
                    <span>{lesson.theme}</span>
                    <span className="text-[#5C8B2F] dark:text-[#81B64C]">
                      {language === 'bn' ? 'বোর্ডে শিখুন →' : 'Interactive →'}
                    </span>
                  </div>
                </button>
              );
            })}
          </section>
        )
      ) : (
        <section
          data-testid="endgame-scenarios-library"
          aria-label={language === 'bn' ? 'এন্ডগেম অনুশীলন লাইব্রেরি' : 'Endgame Scenarios Library'}
          className="space-y-4"
        >
          <div className="rounded-2xl border border-[#E2DFD9] dark:border-[#3D3A36] bg-white dark:bg-[#302E2B] p-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                {language === 'bn'
                  ? 'মৌলিক এন্ডগেম কিস্তিমাত লাইব্রেরি'
                  : 'Fundamental Endgame Checkmate Library'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#9E9B95] mt-0.5">
                {language === 'bn'
                  ? 'রাজা ও নৌকা, মন্ত্রী, দুই নৌকা এবং ব্যাক-র‍্যাংক কিস্তিমাত সরাসরি বোর্ডে অনুশীলন করুন।'
                  : 'Practice King & Rook, King & Queen, Two Rooks Ladder, and Back-Rank mates interactively against a defending King.'}
              </p>
            </div>
            <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#81B64C]/15 border border-[#81B64C]/40 text-xs font-bold text-[#5C8B2F] dark:text-[#81B64C] tabular-nums">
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
              const diffLabel =
                scenario.difficulty === 'essential'
                  ? language === 'bn'
                    ? 'মৌলিক'
                    : 'Essential'
                  : scenario.difficulty === 'intermediate'
                  ? language === 'bn'
                    ? 'মধ্যম'
                    : 'Intermediate'
                  : language === 'bn'
                  ? 'দক্ষতা'
                  : 'Mastery';

              return (
                <div
                  key={scenario.id}
                  data-testid={`endgame-card-${scenario.id}`}
                  className="rounded-2xl border border-[#E2DFD9] dark:border-[#3D3A36] bg-white dark:bg-[#302E2B] p-5 flex flex-col justify-between gap-4 hover:border-[#81B64C]/60 transition-colors"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-slate-500 dark:text-[#9E9B95]">
                        {diffLabel}
                      </span>
                      {isCompleted ? (
                        <span className="inline-flex items-center gap-1 text-[#5C8B2F] dark:text-[#81B64C] font-bold">
                          <CheckCircle2 className="w-4 h-4" />
                          <span>{language === 'bn' ? 'সম্পন্ন' : 'Completed'}</span>
                        </span>
                      ) : (
                        <span className="text-amber-400 font-bold tabular-nums">
                          +{scenario.xpReward} XP
                        </span>
                      )}
                    </div>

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
                      <div className="text-[11px] font-semibold text-[#5C8B2F] dark:text-[#81B64C]">
                        {language === 'bn' ? scenario.patternBn : scenario.patternEn}
                      </div>
                      <p className="text-xs text-slate-500 dark:text-[#C5C2BC] leading-relaxed">
                        {language === 'bn' ? scenario.summaryBn : scenario.summaryEn}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    data-testid={`endgame-practice-btn-${scenario.id}`}
                    onClick={() => setActiveEndgame(scenario)}
                    className="cb-btn-green w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 min-h-[44px] rounded-xl font-extrabold text-xs"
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
