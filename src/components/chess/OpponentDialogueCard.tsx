import React from 'react';
import type { PieceSymbol } from 'chess.js';
import { Lock } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { OpponentPersona } from '../../lib/chess/activeGameDialogue';
import { formatClockMs } from '../../lib/chess/clock';
import { useApp } from '../../lib/i18n/useTranslation';
import type { PieceTheme, PlayerColor } from '../../types/chess';
import { ChessPieceSvg } from './ChessPieceSvg';

interface OpponentDialogueCardProps {
  persona: OpponentPersona;
  dialogueText: string;
  dialogueLocked?: boolean;
  opponentColor: PlayerColor;
  clockMs: number | null;
  isTurn: boolean;
  isThinking: boolean;
  capturedPieces: PieceSymbol[];
  materialAdvantage: number;
  pieceTheme: PieceTheme;
}

const OpponentAvatarIllustration: React.FC<{ persona: OpponentPersona }> = ({ persona }) => {
  if (persona.id === 'zach') {
    return (
      <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
        <defs>
          <linearGradient id="zachBg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#81B64C" />
            <stop offset="100%" stopColor="#4F7927" />
          </linearGradient>
        </defs>
        <rect width="64" height="64" rx="14" fill="url(#zachBg)" />
        {/* Shoulders / Hoodie */}
        <path d="M12 64 C14 48 22 44 32 44 C42 44 50 48 52 64 Z" fill="#2A3441" />
        <path d="M24 44 L32 52 L40 44" fill="#E2E8F0" />
        {/* Neck & Face */}
        <rect x="27" y="38" width="10" height="9" rx="4" fill="#F1C29B" />
        <circle cx="32" cy="29" r="13" fill="#F8D2B0" />
        {/* Cap / Hair */}
        <path d="M19 25 C20 14 44 14 45 25 L49 26 C49 28 45 28 42 26 C35 23 26 23 19 26 Z" fill="#1E293B" />
        {/* Friendly Eyes & Smile */}
        <circle cx="27" cy="29" r="1.8" fill="#1E293B" />
        <circle cx="37" cy="29" r="1.8" fill="#1E293B" />
        <path d="M27 35 Q32 39 37 35" stroke="#9A4E33" strokeWidth="2.2" fill="none" strokeLinecap="round" />
      </svg>
    );
  }

  if (persona.id === 'maya') {
    return (
      <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
        <rect width="64" height="64" rx="14" fill="#0284C7" />
        <path d="M13 64 C15 49 23 45 32 45 C41 45 49 49 51 64 Z" fill="#1E293B" />
        <circle cx="32" cy="28" r="14" fill="#1F1612" />
        <circle cx="32" cy="30" r="11.5" fill="#EAC096" />
        <path d="M21 26 C24 19 40 19 43 26" fill="#1F1612" />
        <circle cx="27.5" cy="30" r="1.7" fill="#1E293B" />
        <circle cx="36.5" cy="30" r="1.7" fill="#1E293B" />
        <path d="M28 36 Q32 39 36 36" stroke="#8E412E" strokeWidth="2" fill="none" strokeLinecap="round" />
      </svg>
    );
  }

  if (persona.id === 'vikram') {
    return (
      <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
        <defs>
          <linearGradient id="vikramBg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#F59E0B" />
            <stop offset="100%" stopColor="#78350F" />
          </linearGradient>
        </defs>
        <rect width="64" height="64" rx="14" fill="url(#vikramBg)" />
        {/* Blazer & Tie */}
        <path d="M11 64 C13 47 22 43 32 43 C42 43 51 47 53 64 Z" fill="#0F172A" />
        <path d="M26 43 L32 54 L38 43 Z" fill="#F8FAFC" />
        <path d="M30 45 L32 58 L34 45 Z" fill="#D97706" />
        {/* Neck & Face */}
        <rect x="27" y="37" width="10" height="8" rx="4" fill="#D9A378" />
        <circle cx="32" cy="28" r="12.5" fill="#E6B68C" />
        {/* Silver-streaked GM hair & subtle crown emblem */}
        <path d="M19 25 C20 13 44 13 45 25 C40 19 24 19 19 25 Z" fill="#1E293B" />
        <path d="M25 13 L28 9 L32 12 L36 9 L39 13 Z" fill="#FDE047" />
        {/* Confident GM expression */}
        <circle cx="27" cy="28" r="1.7" fill="#0F172A" />
        <circle cx="37" cy="28" r="1.7" fill="#0F172A" />
        <path d="M28 34.5 Q32 37.5 36 34.5" stroke="#6B2F1B" strokeWidth="2" fill="none" strokeLinecap="round" />
      </svg>
    );
  }

  if (persona.id === 'arjun' || persona.id === 'coach') {
    const bg = persona.id === 'coach' ? '#D97706' : '#EA580C';
    return (
      <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
        <rect width="64" height="64" rx="14" fill={bg} />
        <path d="M12 64 C14 48 22 44 32 44 C42 44 50 48 52 64 Z" fill="#0F172A" />
        <circle cx="32" cy="29" r="12.5" fill="#E4B387" />
        <path d="M20 26 C20 15 44 15 44 26 C40 21 24 21 20 26 Z" fill="#0F172A" />
        {/* Glasses for Coach / Master */}
        <rect x="23" y="26.5" width="7.5" height="5" rx="1.5" fill="none" stroke="#1E293B" strokeWidth="1.6" />
        <rect x="33.5" y="26.5" width="7.5" height="5" rx="1.5" fill="none" stroke="#1E293B" strokeWidth="1.6" />
        <line x1="30.5" y1="29" x2="33.5" y2="29" stroke="#1E293B" strokeWidth="1.6" />
        <circle cx="26.8" cy="29" r="1.3" fill="#1E293B" />
        <circle cx="37.2" cy="29" r="1.3" fill="#1E293B" />
        <path d="M28 36 Q32 38.5 36 36" stroke="#7C3A24" strokeWidth="2" fill="none" strokeLinecap="round" />
      </svg>
    );
  }

  // Human / Online / LAN / Replay opponent portrait
  return (
    <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
      <rect width="64" height="64" rx="14" fill="#334155" />
      <path d="M13 64 C15 49 23 45 32 45 C41 45 49 49 51 64 Z" fill="#475569" />
      <circle cx="32" cy="27" r="11" fill="#CBD5E1" />
      <path d="M26 29 L38 29 L35 23 L29 23 Z" fill="#1E293B" opacity="0.25" />
    </svg>
  );
};

export const OpponentDialogueCard: React.FC<OpponentDialogueCardProps> = ({
  persona,
  dialogueText,
  dialogueLocked = false,
  opponentColor,
  clockMs,
  isTurn,
  isThinking,
  capturedPieces,
  materialAdvantage,
  pieceTheme,
}) => {
  const { language } = useApp();
  const displayName = language === 'bn' ? persona.nameBn : persona.nameEn;
  const capturedPieceColor: PlayerColor = opponentColor === 'w' ? 'b' : 'w';

  return (
    <div
      data-testid="opponent-dialogue-card"
      className="h-[78px] md:h-[54px] shrink-0 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1B1A18] px-2.5 py-2 md:py-1 flex items-center gap-2.5"
    >
      {/* Left: Opponent Avatar Illustration */}
      <div className="relative w-12 h-12 sm:w-14 sm:h-14 md:w-11 md:h-11 rounded-xl overflow-hidden border border-slate-200 dark:border-white/15 shrink-0">
        <OpponentAvatarIllustration persona={persona} />
      </div>

      {/* Right: Name/Clock row + Speech Bubble Box */}
      <div className="flex-1 min-w-0 h-full flex flex-col justify-between gap-1 md:gap-0.5">
        <div className="flex items-center justify-between gap-2 min-w-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <span
              data-testid="opponent-persona-name"
              className="text-xs font-extrabold text-slate-900 dark:text-white truncate"
            >
              {displayName}
            </span>
            {persona.ratingLabel && (
              <span className="text-[11px] font-semibold text-slate-500 dark:text-[#9E9B95] tabular-nums shrink-0">
                ({persona.ratingLabel})
              </span>
            )}
            <div className="hidden sm:flex items-center gap-0.5 ml-1">
              {capturedPieces.slice(0, 6).map((piece, i) => (
                <span key={i} className="w-3 h-3 inline-block">
                  <ChessPieceSvg type={piece} color={capturedPieceColor} theme={pieceTheme} />
                </span>
              ))}
              {materialAdvantage > 0 && (
                <span className="text-[10px] font-mono font-bold text-[#5C8B2F] dark:text-[#9CE05A] ml-0.5 tabular-nums">
                  +{materialAdvantage}
                </span>
              )}
            </div>
          </div>

          {clockMs !== null && (
            <div
              data-testid={`clock-${opponentColor}`}
              className={`px-2 py-0.5 rounded-md font-mono font-bold text-xs tabular-nums shrink-0 border ${
                isTurn
                  ? 'bg-[#81B64C]/20 border-[#81B64C]/60 text-[#3F651C] dark:text-[#9CE05A]'
                  : 'bg-slate-100 dark:bg-[#2B2926] border-slate-200 dark:border-white/10 text-slate-600 dark:text-[#C5C2BC]'
              }`}
            >
              {formatClockMs(clockMs)}
            </div>
          )}
        </div>

        {/* Speech Bubble Message Box (fixed container height, clean line clamp) */}
        <div
          data-testid="opponent-speech-bubble"
          role="status"
          aria-live="polite"
          className="relative flex-1 min-h-[34px] md:min-h-[22px] rounded-lg bg-slate-100 dark:bg-[#2B2926] border border-slate-200 dark:border-white/10 px-2.5 py-1 md:py-0.5 flex items-center"
        >
          <span
            aria-hidden="true"
            className="absolute -left-1.5 top-2.5 md:top-1.5 w-2.5 h-2.5 rotate-45 bg-slate-100 dark:bg-[#2B2926] border-l border-b border-slate-200 dark:border-white/10"
          />
          {dialogueLocked ? (
            <div
              data-testid="dialogue-master-gate"
              className="relative z-10 w-full flex items-center justify-between gap-2 min-w-0"
            >
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300 truncate min-w-0">
                <Lock className="w-3 h-3 shrink-0" />
                <span className="truncate">
                  {language === 'bn'
                    ? 'লাইভ কথোপকথন মাস্টার প্ল্যানে আনলক হবে'
                    : 'Live dialogue unlocks on Master plan'}
                </span>
              </span>
              <Link
                to="/premium"
                data-testid="dialogue-upgrade-master-link"
                className="shrink-0 px-2 py-0.5 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-[10px] leading-tight whitespace-nowrap transition-colors"
              >
                {language === 'bn' ? 'Master নিন' : 'Master'}
              </Link>
            </div>
          ) : (
            <p className="relative z-10 text-xs font-semibold text-slate-800 dark:text-[#F1EFEA] leading-snug line-clamp-2 md:line-clamp-1">
              {isThinking ? (
                <span className="text-[#5C8B2F] dark:text-[#9CE05A]">{dialogueText}</span>
              ) : (
                dialogueText
              )}
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
