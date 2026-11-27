import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  Copy,
  ListOrdered,
  Radio,
} from 'lucide-react';
import { buildMoveHistoryPairs } from '../../lib/chess/boardGeometry';
import { buildPgnFromMoves } from '../../lib/chess/rules';
import { useApp } from '../../lib/i18n/useTranslation';
import type { GameResult, MoveRecord, PlayerColor } from '../../types/chess';

export interface MoveHistorySidebarProps {
  moves: MoveRecord[];
  viewPly: number | null;
  onSelectPly: (ply: number | null) => void;
  currentTurn: PlayerColor;
  inCheck: boolean;
  isGameOver: boolean;
  isReplayMode?: boolean;
  whiteName?: string;
  blackName?: string;
  result?: GameResult;
}

export const MoveHistorySidebar: React.FC<MoveHistorySidebarProps> = ({
  moves,
  viewPly,
  onSelectPly,
  currentTurn,
  inCheck,
  isGameOver,
  isReplayMode = false,
  whiteName = 'White',
  blackName = 'Black',
  result = '*',
}) => {
  const { language, t } = useApp();
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const [copiedPgn, setCopiedPgn] = useState(false);

  const pairs = useMemo(
    () => buildMoveHistoryPairs(moves, currentTurn, isGameOver || isReplayMode),
    [moves, currentTurn, isGameOver, isReplayMode]
  );

  const activePly = viewPly ?? moves.length;
  const isViewingPast = !isReplayMode && viewPly !== null && viewPly < moves.length;

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    if (viewPly === null) {
      el.scrollTop = el.scrollHeight;
      return;
    }
    const activeBtn = el.querySelector<HTMLElement>(`[data-ply="${viewPly}"]`);
    if (activeBtn) {
      const top = activeBtn.offsetTop;
      const bottom = top + activeBtn.offsetHeight;
      if (top < el.scrollTop || bottom > el.scrollTop + el.clientHeight) {
        el.scrollTop = Math.max(0, top - el.clientHeight / 2);
      }
    }
  }, [moves.length, viewPly]);

  const handleCopyPgn = async () => {
    if (moves.length === 0) return;
    try {
      const pgn = buildPgnFromMoves(moves, whiteName, blackName, result);
      await navigator.clipboard.writeText(pgn);
      setCopiedPgn(true);
      window.setTimeout(() => setCopiedPgn(false), 1600);
    } catch {
      // ignore clipboard errors
    }
  };

  const turnStatusLabel = isReplayMode
    ? language === 'bn'
      ? 'রিপ্লে মোড'
      : 'Replay'
    : isGameOver
    ? language === 'bn'
      ? 'খেলা সমাপ্ত'
      : 'Finished'
    : inCheck
    ? language === 'bn'
      ? `${currentTurn === 'w' ? 'সাদা' : 'কালো'} · কিস্তি!`
      : `${currentTurn === 'w' ? 'White' : 'Black'} · Check!`
    : language === 'bn'
    ? currentTurn === 'w'
      ? 'সাদার চাল'
      : 'কালোর চাল'
    : currentTurn === 'w'
    ? 'White to move'
    : 'Black to move';

  const formatSanTone = (san: string, isActive: boolean) => {
    if (isActive) {
      return 'bg-emerald-500/25 text-emerald-600 dark:text-emerald-300 ring-1 ring-emerald-500/60 font-bold';
    }
    if (san.includes('#') || san.includes('+')) {
      return 'text-amber-600 dark:text-amber-400 hover:bg-amber-500/10 font-semibold';
    }
    return 'text-slate-800 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800';
  };

  return (
    <section
      data-testid="move-history-sidebar"
      aria-label={t.play.moveHistory}
      className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10192B] overflow-hidden flex flex-col"
    >
      {/* Header */}
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <ListOrdered className="w-4 h-4 text-emerald-500 shrink-0" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
            {t.play.moveHistory}
          </h3>
          <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-bold tabular-nums text-slate-500 dark:text-slate-400">
            {moves.length}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span
            data-testid="move-history-turn-badge"
            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-bold border ${
              isGameOver || isReplayMode
                ? 'border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800/70'
                : inCheck
                ? 'border-rose-500/40 bg-rose-500/15 text-rose-500'
                : currentTurn === 'w'
                ? 'border-slate-300 dark:border-slate-600 bg-slate-100 dark:bg-slate-100 text-slate-900'
                : 'border-slate-700 bg-slate-900 text-slate-100'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                isGameOver || isReplayMode
                  ? 'bg-slate-400'
                  : currentTurn === 'w'
                  ? 'bg-emerald-500'
                  : 'bg-amber-400'
              }`}
            />
            <span>{turnStatusLabel}</span>
          </span>

          {moves.length > 0 && (
            <button
              type="button"
              onClick={() => void handleCopyPgn()}
              aria-label="Copy match PGN"
              title={language === 'bn' ? 'PGN কপি করুন' : 'Copy PGN'}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {copiedPgn ? (
                <Check className="w-3.5 h-3.5 text-emerald-500" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
            </button>
          )}
        </div>
      </div>

      {/* Algebraic Notation Columns Header */}
      <div className="grid grid-cols-12 px-3 py-1.5 bg-slate-50 dark:bg-[#0B1220] border-b border-slate-200 dark:border-slate-800 text-[10px] font-bold uppercase tracking-wider text-slate-400">
        <span className="col-span-2">#</span>
        <span className="col-span-5">{language === 'bn' ? 'সাদা' : 'White'}</span>
        <span className="col-span-5">{language === 'bn' ? 'কালো' : 'Black'}</span>
      </div>

      {/* Scrollable Notation List */}
      <div
        ref={scrollContainerRef}
        data-testid="move-history-list"
        className="max-h-64 min-h-[150px] overflow-y-auto bg-slate-50/70 dark:bg-[#0B1220] p-2 text-xs font-mono tabular-nums space-y-0.5"
      >
        {moves.length === 0 && isGameOver ? (
          <div className="text-slate-400 text-center py-6 font-sans">
            {language === 'bn' ? 'কোনো চাল নেই' : 'No moves recorded'}
          </div>
        ) : (
          pairs.map((pair) => {
            const isOddRow = pair.moveNumber % 2 === 1;
            const whiteActive = Boolean(pair.white && activePly === pair.white.ply);
            const blackActive = Boolean(pair.black && activePly === pair.black.ply);
            const whitePending = !pair.white && pair.pendingTurn === 'w' && !isViewingPast;
            const blackPending = Boolean(pair.white && !pair.black && pair.pendingTurn === 'b' && !isViewingPast);

            return (
              <div
                key={pair.moveNumber}
                className={`grid grid-cols-12 items-center gap-1 rounded-lg px-1.5 py-0.5 ${
                  isOddRow ? 'bg-slate-200/35 dark:bg-slate-800/30' : ''
                }`}
              >
                <span className="col-span-2 text-[11px] font-semibold text-slate-400 select-none pl-1">
                  {pair.moveNumber}.
                </span>

                {/* White Half-Move */}
                <div className="col-span-5">
                  {pair.white ? (
                    <button
                      type="button"
                      data-ply={pair.white.ply}
                      onClick={() => onSelectPly(pair.white!.ply)}
                      className={`w-full text-left px-2 py-1 rounded-md transition-colors ${formatSanTone(
                        pair.white.san,
                        whiteActive
                      )}`}
                    >
                      {pair.white.san}
                    </button>
                  ) : whitePending ? (
                    <div
                      data-testid="active-turn-slot-w"
                      className="px-2 py-1 rounded-md border border-dashed border-emerald-500/60 bg-emerald-500/12 text-emerald-500 text-[11px] font-sans font-semibold flex items-center gap-1"
                    >
                      <span>→ {language === 'bn' ? 'সাদার চাল' : 'White'}</span>
                    </div>
                  ) : null}
                </div>

                {/* Black Half-Move */}
                <div className="col-span-5">
                  {pair.black ? (
                    <button
                      type="button"
                      data-ply={pair.black.ply}
                      onClick={() => onSelectPly(pair.black!.ply)}
                      className={`w-full text-left px-2 py-1 rounded-md transition-colors ${formatSanTone(
                        pair.black.san,
                        blackActive
                      )}`}
                    >
                      {pair.black.san}
                    </button>
                  ) : blackPending ? (
                    <div
                      data-testid="active-turn-slot-b"
                      className="px-2 py-1 rounded-md border border-dashed border-amber-500/60 bg-amber-500/12 text-amber-400 text-[11px] font-sans font-semibold flex items-center gap-1"
                    >
                      <span>→ {language === 'bn' ? 'কালোর চাল' : 'Black'}</span>
                    </div>
                  ) : null}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* History Viewing Banner + Step Controls */}
      <div className="px-3 py-2 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10192B] flex items-center justify-between gap-2">
        {isViewingPast ? (
          <button
            type="button"
            onClick={() => onSelectPly(null)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-500 text-[11px] font-bold hover:bg-emerald-500/25"
          >
            <Radio className="w-3 h-3" />
            <span>{language === 'bn' ? 'লাইভে ফিরুন' : 'Back to Live'}</span>
          </button>
        ) : (
          <span className="text-[11px] text-slate-400">
            {moves.length > 0
              ? language === 'bn'
                ? `চাল ${activePly}/${moves.length}`
                : `Move ${activePly}/${moves.length}`
              : language === 'bn'
              ? 'শুরুর অবস্থান'
              : 'Start position'}
          </span>
        )}

        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label="First move"
            disabled={activePly === 0}
            onClick={() => onSelectPly(0)}
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35"
          >
            <ChevronFirst className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="Previous move"
            disabled={activePly === 0}
            onClick={() => onSelectPly(Math.max(0, activePly - 1))}
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="Next move"
            disabled={activePly >= moves.length}
            onClick={() => {
              const next = activePly + 1;
              onSelectPly(
                next >= moves.length && !isReplayMode ? null : Math.min(moves.length, next)
              );
            }}
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="Latest move"
            disabled={activePly >= moves.length}
            onClick={() => onSelectPly(isReplayMode ? moves.length : null)}
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35"
          >
            <ChevronLast className="w-4 h-4" />
          </button>
        </div>
      </div>
    </section>
  );
};
