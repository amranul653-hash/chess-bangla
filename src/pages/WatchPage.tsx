import React, { useEffect, useMemo, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import {
  Binoculars,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Pause,
  Play,
  RotateCcw,
  Trophy,
} from 'lucide-react';
import { WATCH_GAMES_DATA, type WatchGameRecord } from '../data/watchGames';
import { buildWatchReplaySteps } from '../lib/chess/pathwayHelpers';
import { playChessMoveSound } from '../lib/audio/chessSounds';
import { useApp } from '../lib/i18n/useTranslation';
import { ArenaChessBoard } from '../components/chess/ArenaChessBoard';

const INITIAL_FEN = new Chess().fen();

export const WatchPage: React.FC = () => {
  const { language, settings, setLiveBoardContext } = useApp();
  const [selectedId, setSelectedId] = useState<string>(WATCH_GAMES_DATA[0].id);
  const [ply, setPly] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [flipped, setFlipped] = useState<boolean>(false);

  const activeGame: WatchGameRecord = useMemo(
    () => WATCH_GAMES_DATA.find((g) => g.id === selectedId) ?? WATCH_GAMES_DATA[0],
    [selectedId]
  );

  const steps = useMemo(() => buildWatchReplaySteps(activeGame.movesSan), [activeGame]);

  useEffect(() => {
    setPly(0);
    setIsPlaying(false);
  }, [activeGame.id]);

  useEffect(() => {
    if (!isPlaying) return;
    if (ply >= steps.length) {
      setIsPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => {
      const nextPly = Math.min(steps.length, ply + 1);
      const step = steps[nextPly - 1];
      if (step) {
        playChessMoveSound(
          {
            san: step.san,
            captured: step.san.includes('x') ? 'p' : undefined,
            isCheck: step.san.includes('+') || step.san.includes('#'),
            isGameOver: nextPly === steps.length,
          },
          settings.soundEnabled
        );
      }
      setPly(nextPly);
    }, 950);
    return () => window.clearTimeout(timer);
  }, [isPlaying, ply, steps, settings.soundEnabled]);

  const currentStep = ply > 0 ? steps[ply - 1] : null;
  const activeFen = currentStep?.fen ?? INITIAL_FEN;
  const lastMove = currentStep
    ? { from: currentStep.from as Square, to: currentStep.to as Square }
    : null;

  useEffect(() => {
    setLiveBoardContext({
      fen: activeFen,
      movesCount: ply,
      modeLabelBn: 'মাস্টার গেম',
      modeLabelEn: 'Master Game',
      isLiveBoard: true,
    });
    return () => setLiveBoardContext(null);
  }, [activeFen, ply, setLiveBoardContext]);

  const activeNote =
    (language === 'bn' ? activeGame.moveNotesBn[ply] : activeGame.moveNotesEn[ply]) ??
    (ply === 0
      ? language === 'bn'
        ? activeGame.summaryBn
        : activeGame.summaryEn
      : language === 'bn'
      ? `চাল ${Math.ceil(ply / 2)}: ${currentStep?.san ?? ''}`
      : `Move ${Math.ceil(ply / 2)}: ${currentStep?.san ?? ''}`);

  return (
    <div data-testid="watch-page" className="space-y-5">
      {/* Header Banner */}
      <section className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#24221F] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight flex items-center gap-2 text-slate-900 dark:text-white">
            <Binoculars className="w-5 h-5 text-[#81B64C]" />
            <span>{language === 'bn' ? 'মাস্টার গেমস দেখুন' : 'Watch Master Games'}</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-[#C5C2BC]">
            {language === 'bn'
              ? 'ক্লাসিক ও গ্র্যান্ডমাস্টার ম্যাচ চাল-বাই-চাল দেখুন এবং কৌশল বুঝুন।'
              : 'Step through annotated classic and Grandmaster battles with bilingual commentary.'}
          </p>
        </div>
        <div className="text-xs font-bold text-[#5C8B2F] dark:text-[#81B64C] tabular-nums">
          {language === 'bn'
            ? `${WATCH_GAMES_DATA.length}টি বিশ্লেষিত ম্যাচ`
            : `${WATCH_GAMES_DATA.length} Annotated Matches`}
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Interactive Theater Board */}
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1B1A18] p-4 sm:p-5 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="min-w-0">
              <div className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white truncate">
                {language === 'bn' ? activeGame.titleBn : activeGame.titleEn}
              </div>
              <div className="text-slate-500 dark:text-[#9E9B95] tabular-nums">
                {activeGame.whiteName} ({activeGame.whiteRating}) vs {activeGame.blackName} (
                {activeGame.blackRating}) · {activeGame.year}
              </div>
            </div>
            <span className="font-mono font-extrabold text-xs text-[#5C8B2F] dark:text-[#81B64C] shrink-0">
              {activeGame.result}
            </span>
          </div>

          <div className="max-w-[460px] md:max-w-[540px] xl:max-w-[580px] mx-auto">
            <ArenaChessBoard
              fen={activeFen}
              orientation={flipped ? 'b' : 'w'}
              boardTheme={settings.boardTheme}
              pieceTheme={settings.pieceTheme}
              showCoordinates={settings.showCoordinates}
              showLegalDots={false}
              perspective3d={false}
              containerClassName="max-w-none"
              lastMove={lastMove}
              interactive={false}
            />
          </div>

          {/* Commentary Strip */}
          <div
            data-testid="watch-commentary-box"
            className="p-3.5 rounded-xl bg-slate-100 dark:bg-[#262421] border border-slate-200 dark:border-white/10 text-xs sm:text-sm font-semibold text-slate-800 dark:text-[#F1EFEA] leading-snug"
          >
            {activeNote}
          </div>

          {/* Playback Controls */}
          <div className="grid grid-cols-6 gap-2">
            <button
              type="button"
              data-testid="watch-start-btn"
              onClick={() => {
                setIsPlaying(false);
                setPly(0);
              }}
              aria-label={language === 'bn' ? 'শুরুতে যান' : 'Go to start'}
              className="min-h-[44px] rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#262421] hover:border-[#81B64C]/60 flex items-center justify-center"
            >
              <ChevronsLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              data-testid="watch-back-btn"
              onClick={() => {
                setIsPlaying(false);
                setPly((p) => Math.max(0, p - 1));
              }}
              aria-label={language === 'bn' ? 'আগের চাল' : 'Previous move'}
              className="min-h-[44px] rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#262421] hover:border-[#81B64C]/60 flex items-center justify-center"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              data-testid="watch-play-toggle-btn"
              onClick={() => {
                if (ply >= steps.length) setPly(0);
                setIsPlaying((v) => !v);
              }}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="col-span-2 min-h-[44px] rounded-xl cb-btn-green font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5"
            >
              {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-current" />}
              <span>
                {isPlaying
                  ? language === 'bn'
                    ? 'বিরতি'
                    : 'Pause'
                  : language === 'bn'
                  ? 'স্বয়ংক্রিয় দেখুন'
                  : 'Play Replay'}
              </span>
            </button>
            <button
              type="button"
              data-testid="watch-forward-btn"
              onClick={() => {
                setIsPlaying(false);
                setPly((p) => Math.min(steps.length, p + 1));
              }}
              aria-label={language === 'bn' ? 'পরের চাল' : 'Next move'}
              className="min-h-[44px] rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#262421] hover:border-[#81B64C]/60 flex items-center justify-center"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              data-testid="watch-end-btn"
              onClick={() => {
                setIsPlaying(false);
                setPly(steps.length);
              }}
              aria-label={language === 'bn' ? 'শেষে যান' : 'Go to end'}
              className="min-h-[44px] rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#262421] hover:border-[#81B64C]/60 flex items-center justify-center"
            >
              <ChevronsRight className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-[#9E9B95]">
            <span className="tabular-nums">
              {language === 'bn'
                ? `চাল: ${ply} / ${steps.length}`
                : `Ply: ${ply} / ${steps.length}`}
            </span>
            <button
              type="button"
              onClick={() => setFlipped((f) => !f)}
              className="inline-flex items-center gap-1.5 font-bold text-[#5C8B2F] dark:text-[#81B64C] hover:underline"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{language === 'bn' ? 'বোর্ড ঘোরান' : 'Flip Board'}</span>
            </button>
          </div>
        </div>

        {/* Right: Featured Games List + Move Notation Grid */}
        <div className="lg:col-span-5 space-y-4">
          <section className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1B1A18] p-4 space-y-2.5">
            <h2 className="text-sm font-extrabold flex items-center gap-2 text-slate-900 dark:text-white">
              <Trophy className="w-4 h-4 text-amber-400" />
              <span>{language === 'bn' ? 'নির্বাচিত ম্যাচসমূহ' : 'Featured Matches'}</span>
            </h2>
            <div className="space-y-2">
              {WATCH_GAMES_DATA.map((game) => {
                const selected = game.id === activeGame.id;
                return (
                  <button
                    key={game.id}
                    type="button"
                    data-testid={`watch-game-${game.id}`}
                    onClick={() => setSelectedId(game.id)}
                    className={`w-full text-left p-3 rounded-xl border transition-colors space-y-1 ${
                      selected
                        ? 'border-[#81B64C] bg-[#81B64C]/14'
                        : 'border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#262421] hover:border-[#81B64C]/55'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs font-extrabold text-slate-900 dark:text-white">
                      <span className="truncate">
                        {language === 'bn' ? game.titleBn : game.titleEn}
                      </span>
                      <span className="font-mono text-[#5C8B2F] dark:text-[#81B64C] shrink-0">
                        {game.result}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-[#9E9B95] truncate">
                      {language === 'bn' ? game.openingBn : game.openingEn} · {game.year}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1B1A18] p-4 space-y-2.5">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
              {language === 'bn' ? 'চালের তালিকা' : 'Move List'}
            </h2>
            <div className="flex flex-wrap gap-1.5 max-h-56 overflow-y-auto pr-1 font-mono text-xs tabular-nums">
              {steps.map((s) => (
                <button
                  key={s.ply}
                  type="button"
                  onClick={() => {
                    setIsPlaying(false);
                    setPly(s.ply);
                  }}
                  className={`px-2 py-1 rounded-md font-bold transition-colors ${
                    ply === s.ply
                      ? 'bg-[#81B64C] text-[#121C08]'
                      : 'bg-slate-100 dark:bg-[#262421] text-slate-700 dark:text-[#E5E3DF] hover:bg-[#81B64C]/20'
                  }`}
                >
                  {s.ply % 2 === 1 ? `${Math.ceil(s.ply / 2)}. ` : ''}
                  {s.san}
                </button>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
