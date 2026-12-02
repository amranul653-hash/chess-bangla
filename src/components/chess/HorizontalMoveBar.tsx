import React, { useEffect, useMemo, useRef } from 'react';
import { ArrowLeft, MessageSquare, Radio, Settings } from 'lucide-react';
import { groupMovesForHorizontalBar } from '../../lib/chess/activeGameDialogue';
import { useApp } from '../../lib/i18n/useTranslation';
import type { MoveRecord } from '../../types/chess';

interface HorizontalMoveBarProps {
  moves: MoveRecord[];
  viewPly: number | null;
  onSelectPly: (ply: number | null) => void;
  onBackToHub: () => void;
  onOpenOptions?: () => void;
  onOpenMobileChat?: () => void;
  unreadOrNetworkLabel?: string;
}

export const HorizontalMoveBar: React.FC<HorizontalMoveBarProps> = ({
  moves,
  viewPly,
  onSelectPly,
  onBackToHub,
  onOpenOptions,
  onOpenMobileChat,
  unreadOrNetworkLabel,
}) => {
  const { language } = useApp();
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const groups = useMemo(() => groupMovesForHorizontalBar(moves), [moves]);
  const activePly = viewPly ?? moves.length;
  const isViewingPast = viewPly !== null && viewPly < moves.length;

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    if (viewPly === null) {
      el.scrollLeft = el.scrollWidth;
      return;
    }
    const btn = el.querySelector<HTMLElement>(`[data-hply="${viewPly}"]`);
    if (btn) {
      btn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
  }, [moves.length, viewPly]);

  return (
    <div
      data-testid="horizontal-move-bar"
      className="h-11 md:h-9 shrink-0 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1B1A18] px-1.5 flex items-center gap-1.5"
    >
      <button
        type="button"
        data-testid="back-to-play-hub-btn"
        onClick={onBackToHub}
        aria-label={language === 'bn' ? 'প্লে হাবে ফিরুন' : 'Back to Play Hub'}
        title={language === 'bn' ? 'প্লে হাবে ফিরুন' : 'Back to Play Hub'}
        className="w-8 h-8 md:w-7 md:h-7 rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 shrink-0 transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
      </button>

      <div className="h-5 w-px bg-slate-200 dark:bg-white/10 shrink-0" aria-hidden="true" />

      <div
        ref={scrollRef}
        data-testid="horizontal-move-scroll"
        aria-label={language === 'bn' ? 'চালের ইতিহাস' : 'Move notation history'}
        className="flex-1 min-w-0 overflow-x-auto flex items-center gap-1.5 py-1 px-1 font-mono text-xs tabular-nums [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {groups.length === 0 ? (
          <span className="font-sans text-xs text-slate-400 dark:text-[#9E9B95] whitespace-nowrap">
            {language === 'bn'
              ? '১. চাল দিলে এখানে নোটেশন দেখাবে…'
              : '1. Moves appear here as you play…'}
          </span>
        ) : (
          groups.map((group) => {
            const whiteActive = Boolean(group.white && activePly === group.white.ply);
            const blackActive = Boolean(group.black && activePly === group.black.ply);
            return (
              <div
                key={group.moveNumber}
                className="inline-flex items-center gap-0.5 shrink-0 whitespace-nowrap"
              >
                <span className="text-[11px] font-semibold text-slate-400 dark:text-[#8A8780] mr-0.5 select-none">
                  {group.moveNumber}.
                </span>
                {group.white && (
                  <button
                    type="button"
                    data-hply={group.white.ply}
                    data-testid={`horizontal-move-ply-${group.white.ply}`}
                    onClick={() => onSelectPly(group.white!.ply)}
                    className={`px-1.5 py-0.5 rounded-md font-bold transition-colors whitespace-nowrap ${
                      whiteActive
                        ? 'bg-[#81B64C]/25 text-[#4E7925] dark:text-[#9CE05A] ring-1 ring-[#81B64C]/50'
                        : 'text-slate-800 dark:text-[#ECEAE4] hover:bg-slate-100 dark:hover:bg-white/10'
                    }`}
                  >
                    {group.white.san}
                  </button>
                )}
                {group.black && (
                  <button
                    type="button"
                    data-hply={group.black.ply}
                    data-testid={`horizontal-move-ply-${group.black.ply}`}
                    onClick={() => onSelectPly(group.black!.ply)}
                    className={`px-1.5 py-0.5 rounded-md font-bold transition-colors whitespace-nowrap ${
                      blackActive
                        ? 'bg-[#81B64C]/25 text-[#4E7925] dark:text-[#9CE05A] ring-1 ring-[#81B64C]/50'
                        : 'text-slate-700 dark:text-[#C5C2BC] hover:bg-slate-100 dark:hover:bg-white/10'
                    }`}
                  >
                    {group.black.san}
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>

      {isViewingPast && (
        <button
          type="button"
          data-testid="horizontal-live-btn"
          onClick={() => onSelectPly(null)}
          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#81B64C] text-[#121C08] text-[11px] font-extrabold shrink-0 whitespace-nowrap"
        >
          <Radio className="w-3 h-3" />
          <span>{language === 'bn' ? 'লাইভ' : 'Live'}</span>
        </button>
      )}

      {onOpenMobileChat && (
        <button
          type="button"
          data-testid="mobile-chat-open-btn"
          onClick={onOpenMobileChat}
          aria-label={language === 'bn' ? 'ম্যাচ চ্যাট' : 'Match Chat'}
          className="lg:hidden inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-200 text-[11px] font-bold shrink-0"
        >
          <MessageSquare className="w-3.5 h-3.5 text-[#81B64C]" />
          {unreadOrNetworkLabel && <span>{unreadOrNetworkLabel}</span>}
        </button>
      )}

      {onOpenOptions && (
        <button
          type="button"
          data-testid="top-options-btn"
          onClick={onOpenOptions}
          aria-label={language === 'bn' ? 'অপশন ও থিম' : 'Options & Themes'}
          title={language === 'bn' ? 'অপশন ও থিম' : 'Options & Themes'}
          className="w-8 h-8 md:w-7 md:h-7 rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 shrink-0 transition-colors"
        >
          <Settings className="w-4 h-4" />
        </button>
      )}
    </div>
  );
};
