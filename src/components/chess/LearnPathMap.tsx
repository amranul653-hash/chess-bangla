import React from 'react';
import { Check, Lock, Play, Sparkles } from 'lucide-react';
import type { PieceSymbol } from 'chess.js';
import type { LessonRecord, PieceTheme } from '../../types/chess';
import { canAccessLesson } from '../../lib/chess/entitlements';
import { ChessPieceSvg } from './ChessPieceSvg';

interface LearnPathMapProps {
  lessons: LessonRecord[];
  completedLessonIds: string[];
  effectivePlan: 'free' | 'pro' | 'master';
  language: 'bn' | 'en';
  pieceTheme: PieceTheme;
  onSelectLesson: (lesson: LessonRecord) => void;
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

// Horizontal alignment offset in a winding 4-step S-curve (left -> center -> right -> center)
function getWindingColumnOffset(index: number): string {
  const phase = index % 4;
  if (phase === 0) return 'mr-auto ml-2 sm:ml-10';
  if (phase === 1) return 'mx-auto';
  if (phase === 2) return 'ml-auto mr-2 sm:mr-10';
  return 'mx-auto';
}

export const LearnPathMap: React.FC<LearnPathMapProps> = ({
  lessons,
  completedLessonIds,
  effectivePlan,
  language,
  pieceTheme,
  onSelectLesson,
}) => {
  const nextLesson =
    lessons.find((l) => {
      const done = completedLessonIds.includes(l.id);
      const access = canAccessLesson(l, effectivePlan, completedLessonIds);
      return !done && access.unlocked;
    }) ?? lessons[0];

  return (
    <div data-testid="learn-path-map" className="space-y-5">
      {/* Coach Speech Banner */}
      <div className="rounded-2xl border border-slate-200 dark:border-[#3D3A36] bg-white dark:bg-[#302E2B] p-4 sm:p-5 flex items-center gap-4">
        <div className="w-12 h-12 rounded-xl bg-[#81B64C]/18 border border-[#81B64C]/40 flex items-center justify-center shrink-0">
          <ChessPieceSvg type="n" color="w" theme={pieceTheme} className="w-9 h-9" />
        </div>
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center gap-2 text-xs font-bold text-[#5C8B2F] dark:text-[#81B64C]">
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span>{language === 'bn' ? 'একাডেমি গাইড' : 'Academy Guide'}</span>
          </div>
          <p className="text-xs sm:text-sm font-semibold text-slate-700 dark:text-[#E5E3DF] leading-snug">
            {nextLesson
              ? language === 'bn'
                ? `পরবর্তী ধাপ: পাঠ ${nextLesson.order} — ${nextLesson.titleBn}। প্রতিটি টাইল খুলে বোর্ডে অনুশীলন করুন।`
                : `Up next: Lesson ${nextLesson.order} — ${nextLesson.titleEn}. Tap any tile to practice move by move.`
              : language === 'bn'
              ? 'সব পাঠ সম্পন্ন! যেকোনো পাঠ পুনরায় অনুশীলন করতে পারেন।'
              : 'All lessons completed! Tap any tile to replay and sharpen your skills.'}
          </p>
        </div>
      </div>

      {/* Winding Isometric Stepping-Stone Trail */}
      <div className="rounded-2xl border border-slate-200 dark:border-[#3D3A36] bg-[#F7F6F2] dark:bg-[#21201D] px-4 py-6 sm:px-8 sm:py-8">
        <div className="max-w-lg mx-auto relative space-y-4">
          {lessons.map((lesson, idx) => {
            const isDone = completedLessonIds.includes(lesson.id);
            const access = canAccessLesson(lesson, effectivePlan, completedLessonIds);
            const isNext = nextLesson?.id === lesson.id;
            const pieceSymbol = getPieceIconForLesson(lesson);
            const offsetClass = getWindingColumnOffset(idx);

            return (
              <div key={lesson.id} className="relative flex flex-col">
                {idx > 0 && (
                  <div
                    aria-hidden="true"
                    className="h-3 w-0.5 mx-auto bg-slate-300 dark:bg-[#3D3A36] -mt-2 mb-2"
                  />
                )}
                <button
                  type="button"
                  data-testid={`lesson-path-node-${lesson.order}`}
                  onClick={() => onSelectLesson(lesson)}
                  className={`${offsetClass} w-full max-w-[280px] sm:max-w-[300px] min-h-[68px] text-left rounded-2xl border px-4 py-3 flex items-center gap-3.5 transition-transform active:translate-y-0.5 ${
                    isNext
                      ? 'border-[#81B64C] bg-[#81B64C]/14 dark:bg-[#302E2B] shadow-[0_6px_0_rgba(89,134,45,0.42)] ring-2 ring-[#81B64C]/40'
                      : isDone
                      ? 'border-[#81B64C]/55 bg-white dark:bg-[#302E2B] hover:border-[#81B64C]'
                      : !access.unlocked
                      ? 'border-slate-200 dark:border-[#3A3733] bg-slate-100/70 dark:bg-[#262421] opacity-80'
                      : 'border-slate-200 dark:border-[#3D3A36] bg-white dark:bg-[#302E2B] hover:border-[#81B64C]/60'
                  }`}
                >
                  {/* Stepping Stone Icon Square */}
                  <div
                    className={`relative w-12 h-12 rounded-xl flex items-center justify-center shrink-0 border-b-[3px] ${
                      isDone || isNext
                        ? 'bg-[#81B64C] border-[#59862D] text-[#141D0A]'
                        : !access.unlocked
                        ? 'bg-slate-200 dark:bg-[#383531] border-slate-300 dark:border-[#262421] text-slate-500'
                        : 'bg-slate-100 dark:bg-[#262421] border-slate-300 dark:border-[#1B1A17] text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <ChessPieceSvg
                      type={pieceSymbol}
                      color={isDone || isNext ? 'w' : 'b'}
                      theme={pieceTheme}
                      className="w-9 h-9"
                    />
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
                        className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-[#302E2B] border border-amber-400/60 text-amber-400 flex items-center justify-center"
                      >
                        <Lock className="w-3 h-3" />
                      </span>
                    )}
                  </div>

                  {/* Lesson Label */}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2 text-[11px] font-bold tabular-nums">
                      <span
                        className={
                          isNext || isDone
                            ? 'text-[#5C8B2F] dark:text-[#81B64C]'
                            : 'text-slate-500 dark:text-[#9E9B95]'
                        }
                      >
                        {language === 'bn' ? `পাঠ ${lesson.order}` : `Lesson ${lesson.order}`} ·{' '}
                        {lesson.estimatedMinutes}m
                      </span>
                      {isNext && (
                        <span className="text-[10px] uppercase tracking-wider font-extrabold text-[#5C8B2F] dark:text-[#81B64C]">
                          {language === 'bn' ? 'পরবর্তী' : 'Next'}
                        </span>
                      )}
                    </div>
                    <div className="text-sm font-extrabold text-slate-900 dark:text-white truncate mt-0.5">
                      {language === 'bn' ? lesson.titleBn : lesson.titleEn}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-[#9E9B95] truncate">
                      {lesson.theme}
                    </div>
                  </div>
                </button>
              </div>
            );
          })}
        </div>

        {/* Bottom Primary Green Action Button */}
        {nextLesson && (
          <div className="mt-7 max-w-sm mx-auto">
            <button
              type="button"
              data-testid="learn-next-lesson-cta"
              onClick={() => onSelectLesson(nextLesson)}
              className="cb-btn-green w-full py-3.5 px-5 min-h-[48px] rounded-xl font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg whitespace-nowrap"
            >
              <Play className="w-4 h-4 fill-current shrink-0" />
              <span>
                {language === 'bn'
                  ? `পরবর্তী পাঠ শুরু করুন (${nextLesson.order})`
                  : `Next Lesson · #${nextLesson.order}`}
              </span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
