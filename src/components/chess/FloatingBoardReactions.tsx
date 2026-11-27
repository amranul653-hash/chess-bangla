import React from 'react';
import type { PlayerColor } from '../../types/chess';

export interface FloatingReactionBurst {
  id: string;
  emoji: string;
  label: string;
  senderName: string;
  senderColor?: PlayerColor;
  slot: number;
}

interface FloatingBoardReactionsProps {
  bursts: FloatingReactionBurst[];
}

export const FloatingBoardReactions: React.FC<FloatingBoardReactionsProps> = ({ bursts }) => {
  if (bursts.length === 0) return null;

  return (
    <div
      data-testid="floating-board-reactions"
      aria-live="polite"
      className="pointer-events-none absolute inset-0 z-30 overflow-hidden"
    >
      {bursts.map((burst) => {
        const isBlackSender = burst.senderColor === 'b';
        const horizontalClass = isBlackSender
          ? 'left-4 sm:left-14 top-14 sm:top-16'
          : 'right-4 sm:right-14 bottom-12 sm:bottom-16';
        const offsetPx = (burst.slot % 3) * 14;

        return (
          <div
            key={burst.id}
            data-testid={`floating-emoji-burst-${burst.id}`}
            style={{
              transform: `translateX(${isBlackSender ? offsetPx : -offsetPx}px)`,
            }}
            className={`absolute ${horizontalClass}`}
          >
            <div className="cb-emoji-float-bubble flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-slate-950/88 backdrop-blur-md border border-amber-400/45 shadow-[0_14px_34px_rgba(0,0,0,0.65)]">
              <span className="text-2xl sm:text-3xl leading-none drop-shadow-[0_2px_6px_rgba(0,0,0,0.6)]">
                {burst.emoji}
              </span>
              <div className="leading-tight">
                <div className="text-[11px] font-extrabold text-amber-300 max-w-[110px] truncate">
                  {burst.senderName}
                </div>
                <div className="text-[11px] font-semibold text-slate-100 whitespace-nowrap">
                  {burst.label}
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};
