import React from 'react';
import { Check, Lock, Sparkles } from 'lucide-react';
import type { PuzzleLevelGroup } from '../../lib/chess/puzzleLevels';
import type { PieceTheme } from '../../types/chess';
import { ChessPieceSvg } from './ChessPieceSvg';

interface PuzzleTrailMapProps {
  levels: PuzzleLevelGroup[];
  selectedLevelNumber: number;
  isDailyMode: boolean;
  language: 'bn' | 'en';
  pieceTheme: PieceTheme;
  onSelectLevel: (levelNumber: number) => void;
}

export const PuzzleTrailMap: React.FC<PuzzleTrailMapProps> = ({
  levels,
  selectedLevelNumber,
  isDailyMode,
  language,
  pieceTheme,
  onSelectLevel,
}) => {
  return (
    <section
      data-testid="puzzle-trail-map"
      aria-label={language === 'bn' ? 'ট্যাকটিক্যাল ট্রেইল ম্যাপ' : 'Tactical trail map'}
      className="rounded-2xl overflow-hidden border border-[#59862D]/60 cb-meadow-grid p-4 sm:p-5 space-y-4"
    >
      {/* Coach Prompt Header on Meadow */}
      <div className="rounded-xl bg-[#21201D]/90 border border-[#3D3A36] px-4 py-3 flex items-center gap-3 backdrop-blur-sm">
        <div className="w-9 h-9 rounded-lg bg-[#81B64C]/20 border border-[#81B64C]/45 flex items-center justify-center shrink-0">
          <Sparkles className="w-4 h-4 text-[#81B64C]" />
        </div>
        <p className="text-xs sm:text-sm font-semibold text-[#F1EFEA] leading-snug">
          {language === 'bn'
            ? 'ট্যাকটিক্যাল ট্রেইল অনুসরণ করুন — প্রতিটি ধাপ জয় করে পরবর্তী পাজল আনলক করুন!'
            : 'Follow the tactical trail — clear each stage to unlock the next puzzle tier!'}
        </p>
      </div>

      {/* Horizontal / Winding Wooden-Tile Stepping-Stone Trail */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3">
        {levels.map((lvl, idx) => {
          const active = !isDailyMode && selectedLevelNumber === lvl.levelNumber;
          const staggerClass = idx % 2 === 1 ? 'sm:translate-y-1.5' : 'sm:-translate-y-0.5';

          return (
            <button
              key={lvl.levelNumber}
              type="button"
              data-testid={`puzzle-trail-node-${lvl.levelNumber}`}
              onClick={() => onSelectLevel(lvl.levelNumber)}
              className={`${staggerClass} relative rounded-xl p-3 min-h-[82px] text-left transition-all flex flex-col justify-between border-b-[4px] ${
                active
                  ? 'bg-[#81B64C] border-[#4E7925] text-[#121C08] ring-2 ring-white/80 shadow-lg'
                  : lvl.isCompleted
                  ? 'bg-[#EDD8B6] border-[#A78252] text-[#2B1A0D] hover:brightness-105'
                  : lvl.isUnlocked
                  ? 'bg-[#302E2B]/95 border-[#1A1917] text-[#F1EFEA] hover:border-[#81B64C]'
                  : 'bg-[#21201D]/85 border-[#141311] text-[#9E9B95] opacity-85 hover:opacity-100'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-xs font-extrabold tabular-nums">
                  {language === 'bn' ? `লেভেল ${lvl.levelNumber}` : `Level ${lvl.levelNumber}`}
                </span>
                {lvl.isCompleted ? (
                  <span className="w-5 h-5 rounded-full bg-[#59862D] text-white flex items-center justify-center shrink-0">
                    <Check className="w-3 h-3 stroke-[3]" />
                  </span>
                ) : active ? (
                  <span className="w-6 h-6 flex items-center justify-center shrink-0">
                    <ChessPieceSvg type="p" color="w" theme={pieceTheme} className="w-5 h-5" />
                  </span>
                ) : !lvl.isUnlocked ? (
                  <Lock className="w-3.5 h-3.5 shrink-0 opacity-80" />
                ) : null}
              </div>

              <div className="mt-1.5 flex items-center justify-between gap-1 text-[11px] font-bold">
                <span className="truncate">
                  {language === 'bn' ? lvl.titleBn : lvl.titleEn}
                </span>
                <span className="tabular-nums opacity-85 shrink-0">
                  {lvl.solvedCount}/{lvl.totalCount}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
};
