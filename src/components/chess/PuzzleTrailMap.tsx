import React from 'react';
import { Check, Flame, LayoutList, Play, Puzzle, Sparkles, Trophy } from 'lucide-react';
import type { PuzzleMilestoneTile } from '../../lib/chess/pathwayHelpers';
import type { PieceTheme } from '../../types/chess';
import { ChessPieceSvg } from './ChessPieceSvg';
import { CoachSpeechHeader } from './CoachSpeechHeader';

interface PuzzleTrailMapProps {
  tiles: PuzzleMilestoneTile[];
  currentTileNumber: number;
  milestoneTarget: number;
  solvedCount: number;
  progressPercent: number;
  puzzleRating: number;
  streak: number;
  dailyRemainingText: string;
  isDailyMode: boolean;
  language: 'bn' | 'en';
  pieceTheme: PieceTheme;
  onSelectTile: (tile: PuzzleMilestoneTile) => void;
  onSolvePuzzles: () => void;
  onOpenLevelsModal: () => void;
  onSelectDaily: () => void;
}

const MeadowCabinAndBenchSvg: React.FC = () => (
  <svg viewBox="0 0 220 90" className="w-48 sm:w-56 h-20 drop-shadow-md" aria-hidden="true">
    {/* Wooden Cabin */}
    <ellipse cx="64" cy="80" rx="46" ry="6" fill="rgba(0,0,0,0.28)" />
    <rect x="26" y="38" width="76" height="40" rx="4" fill="#BA7B45" stroke="#533015" strokeWidth="2.4" />
    <line x1="26" y1="50" x2="102" y2="50" stroke="#8E582B" strokeWidth="1.5" />
    <line x1="26" y1="62" x2="102" y2="62" stroke="#8E582B" strokeWidth="1.5" />
    <polygon points="16,40 64,10 112,40" fill="#7D411E" stroke="#46220D" strokeWidth="2.4" />
    <rect x="55" y="52" width="18" height="26" rx="2" fill="#5D3317" stroke="#3B1E0B" strokeWidth="1.8" />
    <rect x="34" y="49" width="13" height="13" rx="2" fill="#FEF08A" stroke="#533015" strokeWidth="1.8" />
    <rect x="81" y="49" width="13" height="13" rx="2" fill="#FEF08A" stroke="#533015" strokeWidth="1.8" />

    {/* Park Bench + Mini Chessboard */}
    <ellipse cx="166" cy="80" rx="34" ry="5" fill="rgba(0,0,0,0.24)" />
    <rect x="138" y="61" width="56" height="6" rx="2" fill="#C98C4B" stroke="#533015" strokeWidth="1.8" />
    <rect x="142" y="48" width="48" height="9" rx="2" fill="#B57539" stroke="#533015" strokeWidth="1.8" />
    <rect x="144" y="67" width="4" height="12" fill="#533015" />
    <rect x="184" y="67" width="4" height="12" fill="#533015" />
    {/* Mini Chessboard on Bench */}
    <rect x="155" y="53" width="22" height="10" rx="1.5" fill="#F1E4C8" stroke="#3F2410" strokeWidth="1.4" />
    <rect x="156.5" y="54.5" width="4.5" height="3.5" fill="#5F8C35" />
    <rect x="165.5" y="54.5" width="4.5" height="3.5" fill="#5F8C35" />
    <rect x="161" y="58" width="4.5" height="3.5" fill="#5F8C35" />
    <rect x="170" y="58" width="4.5" height="3.5" fill="#5F8C35" />
  </svg>
);

function getTileOffsetClass(idx: number): string {
  const phase = idx % 4;
  if (phase === 0) return 'mr-auto ml-6 sm:ml-14';
  if (phase === 1) return 'mx-auto';
  if (phase === 2) return 'ml-auto mr-6 sm:mr-14';
  return 'mx-auto';
}

export const PuzzleTrailMap: React.FC<PuzzleTrailMapProps> = ({
  tiles,
  currentTileNumber,
  milestoneTarget,
  solvedCount,
  progressPercent,
  puzzleRating,
  streak,
  dailyRemainingText,
  isDailyMode,
  language,
  pieceTheme,
  onSelectTile,
  onSolvePuzzles,
  onOpenLevelsModal,
  onSelectDaily,
}) => {
  const coachMsg =
    language === 'bn'
      ? `ধাপ ${currentTileNumber} সমাধান করুন — প্রতিটি কাঠের টাইল পেরিয়ে টার্গেট ব্যাজ ${milestoneTarget} অর্জন করুন!`
      : `Solve Tile #${currentTileNumber} — advance along the meadow trail to unlock Milestone ${milestoneTarget}!`;

  return (
    <section
      data-testid="puzzle-trail-map"
      aria-label={language === 'bn' ? 'পাজল অগ্রগতির পথ' : 'Puzzle progression pathway'}
      className="rounded-2xl overflow-hidden border border-[#59862D]/55 cb-meadow-grid shadow-xl flex flex-col"
    >
      {/* Top Header Strip inside Trail */}
      <div className="p-4 sm:p-5 bg-gradient-to-b from-black/50 to-transparent space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2 max-w-lg mx-auto">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#C98C4B] border-b-[3px] border-[#7C4E22] flex items-center justify-center text-[#2B1707] shadow">
              <Puzzle className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-extrabold text-white leading-tight">
                {language === 'bn' ? 'পাজল ট্রেইল' : 'Puzzles'}
              </h1>
              <div className="text-[11px] font-semibold text-emerald-100/80 tabular-nums">
                {dailyRemainingText}
              </div>
            </div>
          </div>

          <button
            type="button"
            data-testid="daily-puzzle-toggle-btn"
            onClick={onSelectDaily}
            className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl text-xs font-extrabold border transition-colors whitespace-nowrap ${
              isDailyMode
                ? 'bg-amber-400 text-slate-950 border-amber-300'
                : 'bg-[#1B1A18]/85 border-amber-400/50 text-amber-300 hover:bg-[#1B1A18]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span>{language === 'bn' ? 'দৈনিক পাজল' : 'Daily Puzzle'}</span>
          </button>
        </div>

        <div className="max-w-lg mx-auto">
          <CoachSpeechHeader
            message={coachMsg}
            turnColor="w"
            turnLabel={
              language === 'bn'
                ? `কোচ আরিফ · ধাপ ${currentTileNumber}/১০`
                : `Coach Arif · Tile ${currentTileNumber}/10`
            }
            testId="puzzle-coach-banner"
          />
        </div>
      </div>

      {/* Meadow Cabin + 1..10 Wooden Stepping-Stone Trail */}
      <div className="px-4 py-2 sm:px-8 sm:py-3 max-h-[365px] sm:max-h-[435px] overflow-y-auto">
        <div className="max-w-md mx-auto flex flex-col items-center">
          <MeadowCabinAndBenchSvg />

          <div className="w-full grid grid-cols-1 gap-3.5 pt-2 pb-4">
            {tiles.map((tile, idx) => {
              const offsetClass = getTileOffsetClass(idx);
              const isCurrent = tile.state === 'current';
              const isDone = tile.state === 'done';

              return (
                <div key={tile.tileNumber} className="relative flex flex-col">
                  {idx > 0 && (
                    <div
                      aria-hidden="true"
                      className="h-3 w-1 mx-auto bg-white/25 rounded-full -mt-2.5 mb-1"
                    />
                  )}
                  <button
                    type="button"
                    data-testid={`puzzle-trail-tile-${tile.tileNumber}`}
                    onClick={() => onSelectTile(tile)}
                    className={`${offsetClass} relative w-full max-w-[230px] sm:max-w-[250px] min-h-[60px] rounded-2xl px-4 py-2.5 flex items-center justify-between gap-3 transition-transform active:translate-y-0.5 border-b-[5px] ${
                      isCurrent
                        ? 'bg-[#81B64C] border-[#4A7421] text-[#111C06] ring-2 ring-white/85 shadow-[0_0_24px_rgba(129,182,76,0.45)]'
                        : isDone
                        ? 'bg-[#E9DFCA] border-[#9E8861] text-[#281C0E] hover:brightness-105'
                        : 'bg-[#C98C4B] border-[#7A4B1E] text-[#261405] hover:brightness-105'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-10 h-10 rounded-xl flex items-center justify-center text-base font-extrabold tabular-nums shrink-0 border-b-[3px] ${
                          isCurrent
                            ? 'bg-[#A1D170] border-[#59862D] text-[#152408]'
                            : isDone
                            ? 'bg-[#81B64C] border-[#4E7925] text-white'
                            : 'bg-[#DFAA70] border-[#935F2B] text-[#2B1707]'
                        }`}
                      >
                        {isDone ? (
                          <Check className="w-5 h-5 stroke-[3]" />
                        ) : (
                          tile.tileNumber
                        )}
                      </span>
                      <div className="min-w-0 text-left">
                        <div className="text-xs font-extrabold leading-tight truncate">
                          {language === 'bn' ? tile.puzzle.titleBn : tile.puzzle.titleEn}
                        </div>
                        <div className="text-[11px] font-bold opacity-80 tabular-nums mt-0.5">
                          #{tile.puzzle.rating} · {tile.puzzle.theme}
                        </div>
                      </div>
                    </div>

                    {isCurrent && (
                      <div className="w-9 h-9 rounded-xl bg-white/90 flex items-center justify-center shrink-0 shadow">
                        <ChessPieceSvg
                          type="p"
                          color="w"
                          theme={pieceTheme}
                          className="w-7 h-7"
                        />
                      </div>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom Dock: Rating, Streak, Progress Bar + List/Levels & Solve Puzzles CTA */}
      <div className="bg-[#1B1A18]/95 border-t border-white/10 p-4 space-y-3 backdrop-blur-sm">
        <div className="max-w-md mx-auto space-y-3">
          {/* Rating + Streak + Progress Bar toward Milestone */}
          <div className="flex items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-3">
              <div className="inline-flex items-center gap-1.5 font-extrabold text-white tabular-nums">
                <Trophy className="w-4 h-4 text-amber-400 shrink-0" />
                <span data-testid="puzzle-trail-rating">{puzzleRating}</span>
              </div>
              <div className="inline-flex items-center gap-1 font-extrabold text-orange-400 tabular-nums">
                <Flame className="w-4 h-4 fill-orange-400 shrink-0" />
                <span>{streak}</span>
              </div>
            </div>

            <div className="flex-1 max-w-[190px] flex items-center gap-2">
              <div className="flex-1 h-2.5 rounded-full bg-[#2B2926] overflow-hidden border border-white/10">
                <div
                  className="h-full rounded-full bg-[#81B64C] transition-all duration-300"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
              <span className="px-1.5 py-0.5 rounded bg-[#C98C4B] text-[#221104] text-[11px] font-extrabold tabular-nums">
                {solvedCount}/{milestoneTarget}
              </span>
            </div>
          </div>

          {/* Action Row: Levels Picker + Big Green Solve Puzzles Button */}
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              data-testid="puzzle-levels-toggle-btn"
              onClick={onOpenLevelsModal}
              aria-label={language === 'bn' ? 'সব লেভেল দেখুন' : 'All Puzzle Levels'}
              title={language === 'bn' ? 'সব লেভেল দেখুন' : 'All Puzzle Levels'}
              className="w-12 h-12 rounded-xl bg-[#2B2926] hover:bg-[#36332F] border border-white/10 text-slate-200 flex items-center justify-center shrink-0 transition-colors"
            >
              <LayoutList className="w-5 h-5" />
            </button>

            <button
              type="button"
              data-testid="solve-puzzles-cta"
              onClick={onSolvePuzzles}
              className="flex-1 min-h-[48px] px-5 py-3 rounded-xl bg-[#81B64C] hover:bg-[#8EC457] active:translate-y-[2px] border-b-[4px] border-[#4E7827] text-white font-extrabold text-base flex items-center justify-center gap-2 shadow-lg transition-all whitespace-nowrap"
            >
              <Play className="w-4 h-4 fill-current shrink-0" />
              <span>{language === 'bn' ? 'পাজল সমাধান করুন' : 'Solve Puzzles'}</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
