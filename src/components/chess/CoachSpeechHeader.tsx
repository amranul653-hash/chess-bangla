import React from 'react';
import type { PlayerColor } from '../../types/chess';

interface CoachSpeechHeaderProps {
  message: string;
  turnColor?: PlayerColor;
  turnLabel?: string;
  variant?: 'dark' | 'card';
  testId?: string;
}

export const CoachArifAvatar: React.FC<{ className?: string }> = ({
  className = 'w-14 h-14',
}) => {
  const gradId = React.useId();
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#3B82F6" />
          <stop offset="100%" stopColor="#1D4ED8" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="14" fill={`url(#${gradId})`} />
    {/* Shoulders & Collar */}
    <path d="M10 64 C13 47 22 43 32 43 C42 43 51 47 54 64 Z" fill="#334155" />
    <path d="M25 43 L32 51 L39 43 Z" fill="#F8FAFC" />
    {/* Neck & Face */}
    <rect x="27" y="38" width="10" height="8" rx="3" fill="#DDA97E" />
    <circle cx="32" cy="27.5" r="12.5" fill="#E8B991" />
    {/* Hair */}
    <path
      d="M19.5 25 C20 13 44 13 44.5 25 C40 19 24 19 19.5 25 Z"
      fill="#5B3A24"
    />
    {/* Beard */}
    <path
      d="M20.5 29 C20.5 39.5 25.5 42 32 42 C38.5 42 43.5 39.5 43.5 29 C41.5 33 38.5 34.5 32 34.5 C25.5 34.5 22.5 33 20.5 29 Z"
      fill="#5B3A24"
    />
    {/* Glasses */}
    <rect
      x="22.5"
      y="24"
      width="8"
      height="5.2"
      rx="1.5"
      fill="none"
      stroke="#1E293B"
      strokeWidth="1.6"
    />
    <rect
      x="33.5"
      y="24"
      width="8"
      height="5.2"
      rx="1.5"
      fill="none"
      stroke="#1E293B"
      strokeWidth="1.6"
    />
    <line x1="30.5" y1="26.5" x2="33.5" y2="26.5" stroke="#1E293B" strokeWidth="1.6" />
    <circle cx="26.5" cy="26.6" r="1.2" fill="#1E293B" />
    <circle cx="37.5" cy="26.6" r="1.2" fill="#1E293B" />
    {/* Smile */}
      <path
        d="M28 36.2 Q32 38.6 36 36.2"
        stroke="#F5D0B5"
        strokeWidth="1.7"
        fill="none"
        strokeLinecap="round"
      />
    </svg>
  );
};

export const CoachSpeechHeader: React.FC<CoachSpeechHeaderProps> = ({
  message,
  turnColor,
  turnLabel,
  variant = 'dark',
  testId = 'coach-speech-header',
}) => {
  return (
    <div
      data-testid={testId}
      className={`flex items-start gap-2.5 sm:gap-3 ${
        variant === 'card'
          ? 'p-3 rounded-2xl border border-slate-200 dark:border-white/10 bg-slate-100/70 dark:bg-[#24221F]'
          : ''
      }`}
    >
      <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl overflow-hidden border border-white/15 shadow-md shrink-0">
        <CoachArifAvatar className="w-full h-full" />
      </div>

      <div className="relative flex-1 min-w-0 rounded-xl bg-white text-slate-900 px-3.5 py-2.5 shadow-md border border-slate-200/80">
        {/* Speech Tail */}
        <span
          aria-hidden="true"
          className="absolute -left-1.5 top-4 w-3 h-3 rotate-45 bg-white border-l border-b border-slate-200/80"
        />
        <div className="relative z-10 space-y-1">
          {turnLabel && (
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-900">
              {turnColor && (
                <span
                  aria-hidden="true"
                  className={`inline-block w-3.5 h-3.5 rounded-[3px] border ${
                    turnColor === 'w'
                      ? 'bg-white border-slate-400'
                      : 'bg-slate-900 border-slate-700'
                  }`}
                />
              )}
              <span>{turnLabel}</span>
            </div>
          )}
          <p className="text-xs sm:text-sm font-semibold text-slate-800 leading-snug">
            {message}
          </p>
        </div>
      </div>
    </div>
  );
};
