import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Crown, Lock, Send, Trash2, User, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useApp } from '../../lib/i18n/useTranslation';
import { canPlanUseChessCoach } from '../../lib/chess/entitlements';
import {
  analyzeBoardWithCoach,
  answerCoachQuestion,
  QUICK_COACH_PROMPTS,
  type GamePhase,
} from '../../lib/chess/offlineCoach';
import { CoachArifAvatar } from '../chess/CoachSpeechHeader';

interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
}

const SESSION_STORAGE_KEY = 'cb_offline_coach_arif_v2';

function formatInlineTokens(text: string): React.ReactNode {
  const segments = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return segments.map((seg, segIdx) => {
    if (seg.startsWith('**') && seg.endsWith('**') && seg.length > 4) {
      return (
        <strong key={segIdx} className="font-extrabold text-slate-950 dark:text-white">
          {seg.slice(2, -2)}
        </strong>
      );
    }
    if (seg.startsWith('`') && seg.endsWith('`') && seg.length > 2) {
      return (
        <code
          key={segIdx}
          className="px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-slate-800 font-mono text-[11px] font-bold text-emerald-700 dark:text-emerald-300"
        >
          {seg.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={segIdx}>{seg}</React.Fragment>;
  });
}

function formatSafeChatLines(text: string): React.ReactNode {
  return text.split('\n').map((line, lineIdx) => {
    const headingMatch = line.match(/^#{1,4}\s+(.*)$/);
    const bulletMatch = line.match(/^\*\s+(.*)$/);

    if (headingMatch) {
      return (
        <div key={lineIdx} className="font-extrabold text-emerald-500 mt-1 first:mt-0">
          {formatInlineTokens(headingMatch[1])}
        </div>
      );
    }

    if (bulletMatch) {
      return (
        <div key={lineIdx} className="flex items-start gap-1.5 pl-0.5">
          <span aria-hidden="true" className="text-emerald-500 font-bold leading-relaxed">
            •
          </span>
          <span className="flex-1">{formatInlineTokens(bulletMatch[1])}</span>
        </div>
      );
    }

    return (
      <div key={lineIdx} className={line.trim() === '' ? 'h-1.5' : undefined}>
        {formatInlineTokens(line)}
      </div>
    );
  });
}

const PHASE_LABEL_BN: Record<GamePhase, string> = {
  opening: 'ওপেনিং',
  middlegame: 'মিডলগেম',
  endgame: 'এন্ডগেম',
};

const PHASE_LABEL_EN: Record<GamePhase, string> = {
  opening: 'Opening',
  middlegame: 'Middlegame',
  endgame: 'Endgame',
};

export const ChessCoachChat: React.FC = () => {
  const {
    language,
    user,
    effectivePlan,
    liveBoardContext,
    coachOpen: open,
    setCoachOpen: setOpen,
  } = useApp();

  const coachUnlocked = canPlanUseChessCoach(effectivePlan);

  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    try {
      const saved = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed.slice(-30);
      }
    } catch {
      // ignore storage errors
    }
    return [];
  });

  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  const analysis = useMemo(
    () =>
      analyzeBoardWithCoach(liveBoardContext?.fen, {
        movesCount: liveBoardContext?.movesCount,
        playerColor: liveBoardContext?.playerColor,
      }),
    [liveBoardContext?.fen, liveBoardContext?.movesCount, liveBoardContext?.playerColor]
  );

  useEffect(() => {
    try {
      window.sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(messages.slice(-30)));
    } catch {
      // ignore storage errors
    }
  }, [messages]);

  useEffect(() => {
    if (open) {
      scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [open, messages.length]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, setOpen]);

  const handleSend = (overrideText?: string) => {
    const trimmed = (overrideText ?? input).trim();
    if (!trimmed) return;

    const replyText = answerCoachQuestion(
      trimmed,
      {
        fen: liveBoardContext?.fen,
        movesCount: liveBoardContext?.movesCount,
        playerColor: liveBoardContext?.playerColor,
        isLiveBoard: Boolean(liveBoardContext?.isLiveBoard),
      },
      language
    );

    const now = Date.now();
    const userMsg: ChatMessage = {
      id: `u-${now}`,
      role: 'user',
      text: trimmed,
    };
    const modelMsg: ChatMessage = {
      id: `m-${now + 1}`,
      role: 'model',
      text: replyText,
    };

    setMessages((prev) => [...prev, userMsg, modelMsg]);
    if (!overrideText) setInput('');
  };

  const handleClear = () => {
    setMessages([]);
    try {
      window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
    } catch {
      // ignore
    }
  };

  const boardSourceLabel = liveBoardContext?.isLiveBoard
    ? language === 'bn'
      ? liveBoardContext.modeLabelBn || 'লাইভ বোর্ড'
      : liveBoardContext.modeLabelEn || 'Live Board'
    : language === 'bn'
    ? 'স্ট্যান্ডার্ড বোর্ড'
    : 'Standard Board';

  const turnText =
    analysis.turn === 'w'
      ? language === 'bn'
        ? 'সাদার চাল'
        : 'White to move'
      : language === 'bn'
      ? 'কালোর চাল'
      : 'Black to move';

  const matDiff = analysis.material.diffWhite;
  const materialLabel =
    matDiff === 0
      ? language === 'bn'
        ? 'সমান'
        : 'Even'
      : matDiff > 0
      ? language === 'bn'
        ? `+${matDiff} সাদা`
        : `+${matDiff} W`
      : language === 'bn'
      ? `+${Math.abs(matDiff)} কালো`
      : `+${Math.abs(matDiff)} B`;

  if (!open) {
    return null;
  }

  return (
    <div className="fixed z-50 bottom-[calc(1rem+var(--cb-safe-bottom))] right-3 sm:bottom-[calc(1.25rem+var(--cb-safe-bottom))] sm:right-5 transition-all">
      <section
          role="dialog"
          aria-modal="false"
          aria-label={language === 'bn' ? 'কোচ আরিফ' : 'Coach Arif'}
          data-testid="coach-chat-panel"
          className="w-[calc(100vw-1.5rem)] sm:w-[410px] h-[min(560px,calc(100dvh-6rem-var(--cb-safe-top)-var(--cb-safe-bottom)))] lg:h-[min(610px,calc(100dvh-3.5rem-var(--cb-safe-top)-var(--cb-safe-bottom)))] rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#10192B] text-slate-900 dark:text-slate-100 shadow-2xl flex flex-col overflow-hidden"
        >
          {/* Header */}
          <div className="px-3.5 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1220] flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl overflow-hidden border border-emerald-500/40 shrink-0 shadow-sm">
                <CoachArifAvatar className="w-full h-full" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-extrabold truncate text-slate-900 dark:text-white leading-tight">
                  {language === 'bn' ? 'কোচ আরিফ' : 'Coach Arif'}
                </h2>
                <p className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400 truncate">
                  {language === 'bn'
                    ? 'প্রো ও মাস্টার · কথোপকথনশীল দাবার কোচ'
                    : 'Pro & Master · Interactive Chess Mentor'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {coachUnlocked && messages.length > 0 && (
                <button
                  type="button"
                  data-testid="coach-clear-btn"
                  onClick={handleClear}
                  aria-label={language === 'bn' ? 'চ্যাট মুছুন' : 'Clear chat history'}
                  title={language === 'bn' ? 'চ্যাট মুছুন' : 'Clear chat history'}
                  className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-slate-200/60 dark:hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                data-testid="coach-chat-close"
                onClick={() => setOpen(false)}
                aria-label={language === 'bn' ? 'কোচ বন্ধ করুন' : 'Close Coach'}
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {!coachUnlocked ? (
            <div
              data-testid="coach-pro-gate"
              className="flex-1 min-h-0 overflow-y-auto p-5 flex flex-col items-center justify-center text-center space-y-4"
            >
              <div className="w-14 h-14 rounded-2xl bg-sky-500/15 border border-sky-400/40 flex items-center justify-center text-sky-400">
                <Lock className="w-7 h-7" />
              </div>
              <div className="space-y-1.5 max-w-xs">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-sky-500 dark:text-sky-400">
                  <Crown className="w-3.5 h-3.5" />
                  <span>{language === 'bn' ? 'প্রো ও মাস্টার ফিচার' : 'Pro & Master Feature'}</span>
                </div>
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                  {language === 'bn'
                    ? 'কোচ আরিফকে আনলক করুন'
                    : 'Unlock Interactive Coach Arif'}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {language === 'bn'
                    ? 'প্রো বা মাস্টার প্ল্যানে দাবার কোচের সাথে স্বাচ্ছন্দ্যে কথা বলুন—হাই-হ্যালো আড্ডা, লাইভ বোর্ড বিশ্লেষণ, সেরা চাল, ওপেনিং, ট্যাকটিকস ও গ্র্যান্ডমাস্টারদের গল্প জানুন।'
                    : 'Chat freely with Coach Arif about openings, tactics, piece values, rules, and live board moves—included in both Pro and Master plans.'}
                </p>
              </div>
              <div className="w-full max-w-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1220] p-3 text-left text-xs text-slate-600 dark:text-slate-300 space-y-1.5">
                <div>
                  {language === 'bn'
                    ? '• প্রো (Pro): দাবার কোচ আরিফ + সীমাহীন পাজল ও পাঠ'
                    : '• Pro: Coach Arif + unlimited puzzles & lessons'}
                </div>
                <div>
                  {language === 'bn'
                    ? '• মাস্টার (Master): দাবার কোচ + ম্যাচের লাইভ কথোপকথন'
                    : '• Master: Coach Arif + live in-game opponent dialogue'}
                </div>
              </div>
              <Link
                to="/premium"
                data-testid="coach-upgrade-btn"
                onClick={() => setOpen(false)}
                className="w-full max-w-xs inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-extrabold text-xs shadow-sm transition-colors"
              >
                <Crown className="w-4 h-4 shrink-0" />
                <span>
                  {language === 'bn' ? 'প্রো বা মাস্টার প্ল্যান নিন' : 'Upgrade to Pro or Master'}
                </span>
              </Link>
            </div>
          ) : (
            <>
              {/* Live Board Status Bar */}
              <div
                data-testid="coach-board-status-bar"
                className="px-3.5 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-[#0B1220]/70 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300 shrink-0 tabular-nums"
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      liveBoardContext?.isLiveBoard ? 'bg-emerald-500' : 'bg-sky-400'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="truncate font-bold text-slate-800 dark:text-slate-200">
                    {boardSourceLabel}
                  </span>
                  <span className="text-slate-400">·</span>
                  <span>{turnText}</span>
                  {analysis.inCheck && (
                    <span className="text-rose-500 font-extrabold">
                      {language === 'bn' ? '· কিস্তি!' : '· Check!'}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0 text-slate-500 dark:text-slate-400">
                  <span>
                    {language === 'bn' ? PHASE_LABEL_BN[analysis.phase] : PHASE_LABEL_EN[analysis.phase]}
                  </span>
                  <span>·</span>
                  <span className="font-bold text-slate-700 dark:text-slate-200">{materialLabel}</span>
                </div>
              </div>

              {/* Scrollable Conversation Thread */}
              <div
                role="log"
                aria-live="polite"
                data-testid="coach-chat-thread"
                className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-3"
              >
                {messages.length === 0 ? (
                  <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1220] text-xs text-slate-600 dark:text-slate-300 leading-relaxed space-y-1.5">
                    <div className="font-extrabold text-emerald-600 dark:text-emerald-400">
                      {!user.isGuest
                        ? language === 'bn'
                          ? `হ্যালো ${user.displayName}! আমি কোচ আরিফ।`
                          : `Hello, ${user.displayName}! I'm Coach Arif.`
                        : language === 'bn'
                        ? 'আসসালামু আলাইকুম ও হ্যালো! আমি কোচ আরিফ।'
                        : "Hello there! I'm Coach Arif."}
                    </div>
                    <p>
                      {language === 'bn'
                        ? 'হাই-হ্যালো বলুন কিংবা দাবার যেকোনো প্রশ্ন করুন—সেরা চাল, সিসিলিয়ান/ইতালিয়ান ওপেনিং, গুটির পয়েন্ট, অঁ পাসাঁ নিয়ম বা বাংলাদেশের গ্র্যান্ডমাস্টারদের কথা!'
                        : 'Say hi or ask anything about chess—best moves, openings like Sicilian or Italian, piece values, special rules, tactics, or Grandmaster history!'}
                    </p>
                  </div>
                ) : (
                  messages.map((msg) => (
                    <div
                      key={msg.id}
                      data-testid={`coach-msg-${msg.role}`}
                      className={`flex gap-2 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                    >
                      {msg.role === 'model' && (
                        <div className="w-6 h-6 rounded-lg overflow-hidden border border-emerald-500/30 shrink-0 mt-0.5">
                          <CoachArifAvatar className="w-full h-full" />
                        </div>
                      )}
                      <div
                        className={`max-w-[85%] rounded-xl px-3 py-2 text-xs leading-relaxed ${
                          msg.role === 'user'
                            ? 'bg-emerald-500 text-slate-950 font-semibold'
                            : 'bg-slate-100 dark:bg-[#0B1220] border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100'
                        }`}
                      >
                        <div className="space-y-1">{formatSafeChatLines(msg.text)}</div>
                      </div>
                      {msg.role === 'user' && (
                        <div className="w-6 h-6 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0 mt-0.5">
                          <User className="w-3.5 h-3.5" />
                        </div>
                      )}
                    </div>
                  ))
                )}
                <div ref={scrollEndRef} />
              </div>

              {/* Quick-Tap Question Chips */}
              <div
                data-testid="coach-quick-chips"
                className="px-3 py-2 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B1220]/60 grid grid-cols-2 gap-1.5 shrink-0"
              >
                {QUICK_COACH_PROMPTS.map((chip) => {
                  const label = language === 'bn' ? chip.labelBn : chip.labelEn;
                  return (
                    <button
                      key={chip.id}
                      type="button"
                      data-testid={`coach-chip-${chip.id}`}
                      onClick={() => handleSend(label)}
                      className="text-left px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#152036] hover:border-emerald-500/60 hover:bg-emerald-500/10 text-[11px] font-bold text-slate-700 dark:text-slate-200 leading-snug transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                    >
                      {label}
                    </button>
                  );
                })}
              </div>

              {/* Input Form */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSend();
                }}
                className="p-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1220] flex items-end gap-2 shrink-0"
              >
                <textarea
                  ref={inputRef}
                  rows={1}
                  maxLength={600}
                  data-testid="coach-chat-input"
                  aria-label={language === 'bn' ? 'কোচ আরিফকে প্রশ্ন লিখুন' : 'Ask Coach Arif'}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSend();
                    }
                  }}
                  placeholder={
                    language === 'bn'
                      ? 'হাই বলুন বা প্রশ্ন লিখুন (যেমন: সিসিলিয়ান, চাল, পয়েন্ট)…'
                      : 'Say hi or ask about chess (e.g., Sicilian, points, move)…'
                  }
                  className="flex-1 resize-none px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#10192B] text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 min-h-[38px] max-h-[76px]"
                />
                <button
                  type="submit"
                  data-testid="coach-chat-send"
                  disabled={!input.trim()}
                  aria-label={language === 'bn' ? 'বার্তা পাঠান' : 'Send message'}
                  className="p-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold disabled:opacity-40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 shrink-0"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </>
          )}
        </section>
    </div>
  );
};
