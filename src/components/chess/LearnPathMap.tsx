import React from 'react';
import { Check, LayoutList, Lock, Play } from 'lucide-react';
import type { PieceSymbol } from 'chess.js';
import type { LessonRecord, PieceTheme } from '../../types/chess';
import { canAccessLesson } from '../../lib/chess/entitlements';
import { buildLearnRoadmapSummary } from '../../lib/chess/pathwayHelpers';
import { ChessPieceSvg } from './ChessPieceSvg';
import { CoachSpeechHeader } from './CoachSpeechHeader';

interface LearnPathMapProps {
  lessons: LessonRecord[];
  completedLessonIds: string[];
  effectivePlan: 'free' | 'pro' | 'master';
  language: 'bn' | 'en';
  pieceTheme: PieceTheme;
  onSelectLesson: (lesson: LessonRecord) => void;
  onToggleListView?: () => void;
}

function getPieceIconForLesson(lesson: LessonRecord): PieceSymbol {
  const slug = lesson.slug.toLowerCase();
  if (slug.includes('king') || slug.includes('castling') || slug.includes('check')) return 'k';
  if (slug.includes('queen')) return 'q';
  if (slug.includes('rook')) return 'r';
  if (slug.includes('bishop')) return 'b';
  if (slug.includes('knight')) return 'n';
  return 'p';
}

// Horizontal alignment offset in a winding 4-step S-curve
function getWindingAlignment(index: number): string {
  const phase = index % 4;
  if (phase === 0) return 'mr-auto ml-4 sm:ml-14';
  if (phase === 1) return 'mx-auto';
  if (phase === 2) return 'ml-auto mr-4 sm:mr-14';
  return 'mx-auto';
}

const TrainingAcademyHouseSvg: React.FC = () => (
  <svg viewBox="0 0 120 92" className="w-28 h-22 drop-shadow-lg" aria-hidden="true">
    {/* Shadow */}
    <ellipse cx="60" cy="84" rx="46" ry="7" fill="rgba(0,0,0,0.34)" />
    {/* Walls */}
    <rect x="24" y="40" width="72" height="42" rx="4" fill="#D6A972" stroke="#5B381B" strokeWidth="2.5" />
    <rect x="30" y="45" width="60" height="34" fill="#E8C496" />
    {/* Roof */}
    <polygon points="14,43 60,12 106,43" fill="#8C4B28" stroke="#4D2612" strokeWidth="2.5" />
    <polygon points="22,42 60,17 98,42" fill="#A85D34" />
    {/* Door */}
    <rect x="51" y="54" width="18" height="28" rx="2" fill="#63381B" stroke="#3D210E" strokeWidth="2" />
    <circle cx="65" cy="68" r="1.8" fill="#FDE68A" />
    {/* Windows */}
    <rect x="31" y="53" width="13" height="13" rx="2" fill="#FEF08A" stroke="#5B381B" strokeWidth="2" />
    <rect x="76" y="53" width="13" height="13" rx="2" fill="#FEF08A" stroke="#5B381B" strokeWidth="2" />
    {/* Chess Flag on Roof */}
    <line x1="60" y1="12" x2="60" y2="2" stroke="#F8FAFC" strokeWidth="2" />
    <rect x="61" y="2" width="12" height="7" rx="1" fill="#81B64C" />
  </svg>
);

export const LearnPathMap: React.FC<LearnPathMapProps> = ({
  lessons,
  completedLessonIds,
  effectivePlan,
  language,
  pieceTheme,
  onSelectLesson,
  onToggleListView,
}) => {
  const summary = buildLearnRoadmapSummary(lessons, completedLessonIds, effectivePlan);
  const nextLesson = summary.nextLesson;
  const trailContainerRef = React.useRef<HTMLDivElement | null>(null);
  const nextTileRef = React.useRef<HTMLButtonElement | null>(null);

  React.useEffect(() => {
    const container = trailContainerRef.current;
    const target = nextTileRef.current;
    if (!container || !target) return;
    const offset =
      target.offsetTop - container.offsetTop - Math.max(0, (container.clientHeight - target.clientHeight) / 2);
    container.scrollTop = Math.max(0, offset);
  }, [nextLesson?.id]);

  const coachMessage = nextLesson
    ? language === 'bn'
      ? `পরবর্তী পাঠ ${nextLesson.order}: ${nextLesson.titleBn} — ${nextLesson.summaryBn}`
      : `Lesson ${nextLesson.order}: ${nextLesson.titleEn} — ${nextLesson.summaryEn}`
    : language === 'bn'
    ? 'দারুণ! কোর্সের সব পাঠ সম্পন্ন হয়েছে। যেকোনো পাঠে ট্যাপ করে পুনরায় অনুশীলন করুন।'
    : 'Awesome work! You completed every lesson in the academy. Tap any tile to replay.';

  return (
    <div
      data-testid="learn-path-map"
      className="rounded-2xl overflow-hidden border border-[#59862D]/50 cb-learn-diamond-grid shadow-xl flex flex-col"
    >
      {/* Top Coach Speech Header */}
      <div className="p-3.5 sm:p-4 bg-gradient-to-b from-black/50 to-transparent shrink-0">
        <div className="max-w-lg mx-auto">
          <CoachSpeechHeader
            message={coachMessage}
            turnColor="w"
            turnLabel={
              nextLesson
                ? language === 'bn'
                  ? `কোচ আরিফ · পাঠ ${nextLesson.order}`
                  : `Coach Arif · Lesson ${nextLesson.order}`
                : language === 'bn'
                ? 'কোচ আরিফ'
                : 'Coach Arif'
            }
            testId="learn-coach-banner"
          />
        </div>
      </div>

      {/* Isometric Stepping-Stone Pathway (bounded height so CTA stays above fold) */}
      <div
        ref={trailContainerRef}
        className="relative px-4 py-3 sm:px-8 sm:py-4 max-h-[385px] sm:max-h-[440px] overflow-y-auto"
      >
        <div className="max-w-md mx-auto flex flex-col items-center">
          {/* Destination Academy Training House */}
          <div className="flex flex-col items-center mb-3">
            <TrainingAcademyHouseSvg />
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-100/90 bg-black/35 px-3 py-1 rounded-lg border border-white/15 tabular-nums">
              {language === 'bn'
                ? `সম্পন্ন: ${summary.completedCount} / ${summary.totalCount}`
                : `Academy Progress: ${summary.completedCount} / ${summary.totalCount}`}
            </span>
          </div>

          {/* Winding Tile Trail (rendered bottom-to-top or top-to-bottom cleanly) */}
          <div className="w-full space-y-5 py-2">
            {lessons.map((lesson, idx) => {
              const isDone = completedLessonIds.includes(lesson.id);
              const access = canAccessLesson(lesson, effectivePlan, completedLessonIds);
              const isNext = nextLesson?.id === lesson.id;
              const pieceSymbol = getPieceIconForLesson(lesson);
              const alignClass = getWindingAlignment(idx);

              return (
                <div key={lesson.id} className="relative flex flex-col">
                  {idx > 0 && (
                    <div
                      aria-hidden="true"
                      className="h-3.5 w-1 mx-auto bg-white/20 rounded-full -mt-3 mb-1.5"
                    />
                  )}
                  <button
                    ref={isNext ? nextTileRef : undefined}
                    type="button"
                    data-testid={`lesson-path-node-${lesson.order}`}
                    onClick={() => onSelectLesson(lesson)}
                    className={`${alignClass} group relative w-full max-w-[270px] sm:max-w-[290px] min-h-[68px] text-left rounded-2xl px-3.5 py-2.5 flex items-center gap-3 transition-transform active:translate-y-0.5 border-b-[5px] ${
                      isNext
                        ? 'bg-[#81B64C] border-[#4A7421] text-[#111C06] shadow-[0_0_24px_rgba(129,182,76,0.45)] ring-2 ring-white/80'
                        : isDone
                        ? 'bg-[#E9DFCA] border-[#9E8861] text-[#281C0E] hover:brightness-105'
                        : !access.unlocked
                        ? 'bg-[#2C3128]/90 border-[#1A1D17] text-slate-300 opacity-85 hover:opacity-100'
                        : 'bg-[#36342F]/95 border-[#1E1D1A] text-[#F4F2EC] hover:border-[#81B64C]'
                    }`}
                  >
                    {/* Glowing "Next" Badge above active tile */}
                    {isNext && (
                      <span
                        data-testid="learn-next-badge"
                        className="absolute -top-3 left-4 px-2.5 py-0.5 rounded-md bg-white text-[#3F651C] text-[10px] font-extrabold uppercase tracking-wider shadow-md whitespace-nowrap"
                      >
                        {language === 'bn' ? 'পরবর্তী' : 'Next'}
                      </span>
                    )}

                    {/* Stepping Stone Numbered Tile */}
                    <div
                      className={`relative w-12 h-12 rounded-xl flex items-center justify-center shrink-0 border-b-[3px] ${
                        isNext
                          ? 'bg-[#9ED06A] border-[#59862D]'
                          : isDone
                          ? 'bg-[#81B64C] border-[#4E7925]'
                          : !access.unlocked
                          ? 'bg-[#232520] border-[#151713]'
                          : 'bg-[#262522] border-[#141311]'
                      }`}
                    >
                      <ChessPieceSvg
                        type={pieceSymbol}
                        color={isNext || isDone ? 'w' : 'b'}
                        theme={pieceTheme}
                        className="w-8 h-8"
                      />
                      <span
                        className={`absolute -bottom-1 -left-1 px-1.5 py-0.5 rounded text-[10px] font-extrabold tabular-nums leading-none shadow ${
                          isNext || isDone
                            ? 'bg-[#1D2B10] text-white'
                            : 'bg-[#181715] text-slate-200'
                        }`}
                      >
                        {lesson.order}
                      </span>

                      {isDone && (
                        <span
                          aria-hidden="true"
                          className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-[#1B1A17] border-2 border-[#81B64C] text-[#81B64C] flex items-center justify-center"
                        >
                          <Check className="w-3 h-3 stroke-[3]" />
                        </span>
                      )}
                      {!access.unlocked && (
                        <span
                          aria-hidden="true"
                          className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-[#1B1A17] border border-amber-400/70 text-amber-400 flex items-center justify-center"
                        >
                          <Lock className="w-3 h-3" />
                        </span>
                      )}
                    </div>

                    {/* Lesson Title & Theme */}
                    <div className="min-w-0 flex-1">
                      <div
                        className={`text-[11px] font-bold tabular-nums ${
                          isNext
                            ? 'text-[#1E330B]'
                            : isDone
                            ? 'text-[#5A4426]'
                            : 'text-[#A6D377]'
                        }`}
                      >
                        {language === 'bn' ? `পাঠ ${lesson.order}` : `Lesson ${lesson.order}`} ·{' '}
                        {lesson.estimatedMinutes}m
                      </div>
                      <div className="text-sm font-extrabold truncate leading-tight mt-0.5">
                        {language === 'bn' ? lesson.titleBn : lesson.titleEn}
                      </div>
                      <div
                        className={`text-[11px] truncate ${
                          isNext
                            ? 'text-[#1F350B]/85'
                            : isDone
                            ? 'text-[#5D4A31]'
                            : 'text-slate-400'
                        }`}
                      >
                        {lesson.theme}
                      </div>
                    </div>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom Sticky-Style Section Dock inside Roadmap Card */}
      <div className="bg-[#1B1A18]/95 border-t border-white/10 p-4 space-y-3 backdrop-blur-sm">
        <div className="max-w-md mx-auto space-y-2.5">
          <div className="text-center text-[11px] font-extrabold uppercase tracking-wider text-[#B6B2AA]">
            {language === 'bn' ? summary.nextSectionLabelBn : summary.nextSectionLabelEn}
          </div>

          <div className="flex items-center gap-2.5">
            {onToggleListView && (
              <button
                type="button"
                data-testid="learn-roadmap-list-btn"
                onClick={onToggleListView}
                aria-label={language === 'bn' ? 'তালিকা দেখুন' : 'List View'}
                title={language === 'bn' ? 'তালিকা দেখুন' : 'List View'}
                className="w-12 h-12 rounded-xl bg-[#2B2926] hover:bg-[#36332F] border border-white/10 text-slate-200 flex items-center justify-center shrink-0 transition-colors"
              >
                <LayoutList className="w-5 h-5" />
              </button>
            )}

            {nextLesson && (
              <button
                type="button"
                data-testid="learn-next-lesson-cta"
                onClick={() => onSelectLesson(nextLesson)}
                className="flex-1 min-h-[48px] px-5 py-3 rounded-xl bg-[#81B64C] hover:bg-[#8EC457] active:translate-y-[2px] border-b-[4px] border-[#4E7827] text-white font-extrabold text-base flex items-center justify-center gap-2 shadow-lg transition-all whitespace-nowrap"
              >
                <Play className="w-4 h-4 fill-current shrink-0" />
                <span>
                  {language === 'bn'
                    ? `পরবর্তী লেসন (${nextLesson.order})`
                    : 'Next Lesson'}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
