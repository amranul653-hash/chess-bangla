import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MessageSquare, Send, Trash2, User, X } from 'lucide-react';
import { useApp } from '../../lib/i18n/useTranslation';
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
    immersivePlayActive,
    liveBoardContext,
    coachOpen: open,
    setCoachOpen: setOpen,
  } = useApp();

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

  return (
    <div
      className={`fixed z-50 transition-all ${
        open
          ? 'bottom-3 right-3 sm:bottom-5 sm:right-5'
          : `bottom-[70px] lg:bottom-5 right-3 sm:right-5 ${
              immersivePlayActive ? 'hidden lg:block' : 'block'
            }`
      }`}
    >
      {!open ? (
        <button
          type="button"
          data-testid="coach-chat-toggle"
          onClick={() => setOpen(true)}
          aria-label={language === 'bn' ? 'দাবার কোচ আরিফ খুলুন' : 'Open Coach Arif'}
          className="inline-flex items-center gap-2 px-4 py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs sm:text-sm shadow-xl border border-emerald-300/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
        >
          <MessageSquare className="w-4 h-4 shrink-0" />
          <span>{language === 'bn' ? 'দাবার কোচ' : 'Chess Coach'}</span>
        </button>
      ) : (
        <section
          role="dialog"
          aria-modal="false"
          aria-label={language === 'bn' ? 'কোচ আরিফ' : 'Coach Arif'}
          data-testid="coach-chat-panel"
          className="w-[calc(100vw-1.5rem)] sm:w-[410px] h-[min(560px,calc(100dvh-5rem))] lg:h-[min(610px,calc(100dvh-3.5rem))] rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#10192B] text-slate-900 dark:text-slate-100 shadow-2xl flex flex-col overflow-hidden"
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
                    ? 'অফলাইন বোর্ড বিশ্লেষক · সম্পূর্ণ ফ্রি'
                    : 'Offline Board Analyzer · 100% Free'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {messages.length > 0 && (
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
                      ? `স্বাগতম, ${user.displayName}! আমি কোচ আরিফ।`
                      : `Welcome, ${user.displayName}! I'm Coach Arif.`
                    : language === 'bn'
                    ? 'আসসালামু আলাইকুম! আমি কোচ আরিফ।'
                    : "Hello! I'm Coach Arif."}
                </div>
                <p>
                  {language === 'bn'
                    ? 'আমি সরাসরি আপনার বোর্ডের অবস্থা (FEN), বিপদগ্রস্ত গুটি, ম্যাটেরিয়াল ও সেরা চাল বিশ্লেষণ করে দিচ্ছি—কোনো ইন্টারনেট বা API কী ছাড়াই! নিচের যেকোনো বাটনে ট্যাপ করুন অথবা প্রশ্ন লিখুন।'
                    : 'I analyze your live board state, hanging pieces, material balance, and best moves completely offline—no API keys needed! Tap any quick question below or type your own.'}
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

          {/* 4 Quick-Tap Question Chips */}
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
                  ? 'প্রশ্ন লিখুন (যেমন: চাল, বিপদ, ক্যাসলিং)…'
                  : 'Ask Coach Arif (e.g., hint, threat, castle)…'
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
        </section>
      )}
    </div>
  );
};
