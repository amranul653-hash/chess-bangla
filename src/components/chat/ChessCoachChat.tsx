import React, { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  Bot,
  Loader2,
  MessageSquare,
  Send,
  Sparkles,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { useApp } from '../../lib/i18n/useTranslation';
import { COACH_ROLES, type CoachRoleId } from '../../lib/chat/chatRoles';

interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  model?: string;
  roleId?: CoachRoleId;
}

const SESSION_STORAGE_KEY = 'cb_coach_chat_history_v1';

function formatInlineTokens(text: string): React.ReactNode {
  const segments = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return segments.map((seg, segIdx) => {
    if (seg.startsWith('**') && seg.endsWith('**') && seg.length > 4) {
      return (
        <strong key={segIdx} className="font-bold">
          {seg.slice(2, -2)}
        </strong>
      );
    }
    if (seg.startsWith('`') && seg.endsWith('`') && seg.length > 2) {
      return (
        <code
          key={segIdx}
          className="px-1 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 font-mono text-[11px]"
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
        <div key={lineIdx} className="font-bold text-emerald-400 mt-1 first:mt-0">
          {formatInlineTokens(headingMatch[1])}
        </div>
      );
    }

    if (bulletMatch) {
      return (
        <div key={lineIdx} className="flex items-start gap-1.5 pl-1">
          <span aria-hidden="true" className="text-emerald-500 font-bold">
            •
          </span>
          <span className="flex-1">{formatInlineTokens(bulletMatch[1])}</span>
        </div>
      );
    }

    return (
      <div key={lineIdx} className={line.trim() === '' ? 'h-2' : undefined}>
        {formatInlineTokens(line)}
      </div>
    );
  });
}

const STARTER_PROMPTS = {
  bn: [
    'দাবার ওপেনিংয়ের ৩টি মূল নিয়ম কী?',
    'ক্যাসলিং কখন করা যায় না?',
    'পিন ও ফর্ক ট্যাকটিক সহজভাবে বোঝান',
  ],
  en: [
    'What are 3 golden rules of the chess opening?',
    'When is castling illegal in chess?',
    'Explain fork and pin tactics simply',
  ],
};

export const ChessCoachChat: React.FC = () => {
  const { language, user, immersivePlayActive } = useApp();
  const location = useLocation();
  const isOnPlayRoute = location.pathname.startsWith('/play');
  const isOnLearnRoute = location.pathname.startsWith('/learn');
  const isImmersiveGame = immersivePlayActive && isOnPlayRoute;
  const [open, setOpen] = useState(false);
  const [roleId, setRoleId] = useState<CoachRoleId>('general');
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorBanner, setErrorBanner] = useState<{
    message: string;
    suggestFreeFallback?: boolean;
  } | null>(null);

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
  }, [open, messages.length, loading]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const activeRole = COACH_ROLES[roleId];

  const handleSend = async (overrideText?: string) => {
    const trimmed = (overrideText ?? input).trim();
    if (!trimmed || loading) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
    };

    const historyPayload = messages.slice(-16).map((m) => ({
      role: m.role,
      text: m.text,
    }));

    setMessages((prev) => [...prev, userMsg]);
    if (!overrideText) setInput('');
    setErrorBanner(null);
    setLoading(true);

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roleId,
          language,
          history: historyPayload,
          message: trimmed,
          playerName: user.isGuest ? undefined : user.displayName,
        }),
      });
      const data = (await res.json()) as {
        reply?: string;
        model?: string;
        roleId?: CoachRoleId;
        error?: string;
        suggestFreeFallback?: boolean;
      };

      if (!res.ok || !data.reply) {
        setErrorBanner({
          message:
            data.error ||
            (language === 'bn'
              ? 'দুঃখিত, এই মুহূর্তে কোচ উত্তর দিতে পারেননি।'
              : 'Sorry, the Chess Coach could not respond right now.'),
          suggestFreeFallback: data.suggestFreeFallback,
        });
        return;
      }

      const modelMsg: ChatMessage = {
        id: `m-${Date.now()}`,
        role: 'model',
        text: data.reply,
        model: data.model,
        roleId: data.roleId ?? roleId,
      };
      setMessages((prev) => [...prev, modelMsg]);
    } catch {
      setErrorBanner({
        message:
          language === 'bn'
            ? 'নেটওয়ার্ক সংযোগে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।'
            : 'Network error while reaching Chess Coach. Please try again.',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleClear = () => {
    setMessages([]);
    setErrorBanner(null);
    try {
      window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
    } catch {
      // ignore
    }
  };

  return (
    <div
      className={`fixed ${
        isOnPlayRoute ? 'bottom-32' : 'bottom-[11.25rem]'
      } lg:bottom-6 right-4 sm:right-6 z-40 transition-all ${
        !open && isImmersiveGame
          ? 'hidden'
          : !open && isOnLearnRoute
          ? 'hidden lg:block'
          : ''
      }`}
    >
      {!open ? (
        <button
          type="button"
          data-testid="coach-chat-toggle"
          onClick={() => setOpen(true)}
          aria-label={language === 'bn' ? 'দাবার কোচ চ্যাট খুলুন' : 'Open Chess Coach Chat'}
          className="inline-flex items-center gap-2 px-4 py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs sm:text-sm shadow-xl border border-emerald-400/40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
        >
          <MessageSquare className="w-4 h-4 shrink-0" />
          <span>{language === 'bn' ? 'দাবার কোচ' : 'Chess Coach'}</span>
        </button>
      ) : (
        <section
          role="dialog"
          aria-label={language === 'bn' ? 'দাবার কোচ চ্যাট' : 'Chess Coach Chat'}
          data-testid="coach-chat-panel"
          className="w-[calc(100vw-2rem)] sm:w-[400px] h-[min(520px,calc(100vh-10rem))] lg:h-[min(580px,calc(100vh-7rem))] rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#10192B] text-slate-900 dark:text-slate-100 shadow-2xl flex flex-col overflow-hidden"
        >
          {/* Header */}
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1220] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-500 flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-bold truncate">
                  {language === 'bn' ? 'Chess বাংলা কোচ' : 'Chess বাংলা Coach'}
                </h2>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono truncate">
                  {activeRole.model}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {messages.length > 0 && (
                <button
                  type="button"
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
                aria-label={language === 'bn' ? 'চ্যাট বন্ধ করুন' : 'Close chat'}
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Chatbot Role Selector */}
          <div className="px-3 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B1220]/60 space-y-1.5">
            <div
              role="group"
              aria-label={language === 'bn' ? 'কোচের ভূমিকা' : 'Coach Role'}
              className="grid grid-cols-2 gap-1.5"
            >
              {(Object.keys(COACH_ROLES) as CoachRoleId[]).map((key) => {
                const cfg = COACH_ROLES[key];
                const selected = roleId === key;
                return (
                  <button
                    key={key}
                    type="button"
                    data-testid={`coach-role-${key}`}
                    aria-pressed={selected}
                    onClick={() => {
                      setRoleId(key);
                      setErrorBanner(null);
                    }}
                    className={`px-2.5 py-1.5 rounded-lg border text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                      selected
                        ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 text-[11px] font-bold">
                      <span className="truncate">
                        {language === 'bn' ? cfg.labelBn : cfg.labelEn}
                      </span>
                      {cfg.requiresPaidKey && (
                        <span className="text-[9px] font-mono px-1 rounded bg-amber-500/20 text-amber-500">
                          Paid
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] font-mono opacity-75 truncate">{cfg.model}</div>
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {language === 'bn' ? activeRole.descBn : activeRole.descEn}
            </p>
          </div>

          {/* Scrollable Message Thread */}
          <div
            role="log"
            aria-live="polite"
            data-testid="coach-chat-thread"
            className="flex-1 overflow-y-auto p-3.5 space-y-3"
          >
            {messages.length === 0 ? (
              <div className="space-y-3 py-2">
                <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1220] text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {!user.isGuest ? (
                    <div className="font-bold text-emerald-600 dark:text-emerald-400 mb-1">
                      {language === 'bn'
                        ? `স্বাগতম, ${user.displayName}!`
                        : `Welcome, ${user.displayName}!`}
                    </div>
                  ) : null}
                  {language === 'bn'
                    ? 'দাবার নিয়ম, ওপেনিং, ট্যাকটিক বা এন্ডগেম নিয়ে যেকোনো প্রশ্ন করুন—আমি বাংলা ও ইংরেজি উভয় ভাষায় সাহায্য করব।'
                    : 'Ask anything about chess rules, openings, tactics, or endgames. Conversation history stays active across pages.'}
                </div>
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    {language === 'bn' ? 'দ্রুত প্রশ্ন শুরু করুন:' : 'Quick starter prompts:'}
                  </div>
                  {(language === 'bn' ? STARTER_PROMPTS.bn : STARTER_PROMPTS.en).map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => void handleSend(prompt)}
                      className="w-full text-left px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-emerald-500/50 bg-white dark:bg-[#0B1220] text-xs font-medium transition-colors"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex gap-2 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  {msg.role === 'model' && (
                    <div className="w-6 h-6 rounded-md bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0 mt-0.5">
                      <Bot className="w-3.5 h-3.5" />
                    </div>
                  )}
                  <div
                    className={`max-w-[82%] rounded-xl px-3 py-2 text-xs leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-emerald-500 text-slate-950 font-medium'
                        : 'bg-slate-100 dark:bg-[#0B1220] border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100'
                    }`}
                  >
                    <div className="space-y-0.5">{formatSafeChatLines(msg.text)}</div>
                    {msg.role === 'model' && msg.model && (
                      <div className="mt-1.5 text-[10px] font-mono opacity-60">{msg.model}</div>
                    )}
                  </div>
                  {msg.role === 'user' && (
                    <div className="w-6 h-6 rounded-md bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0 mt-0.5">
                      <User className="w-3.5 h-3.5" />
                    </div>
                  )}
                </div>
              ))
            )}

            {loading && (
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-500" />
                <span>
                  {language === 'bn' ? 'কোচ উত্তর প্রস্তুত করছেন…' : 'Coach is thinking…'}
                </span>
              </div>
            )}

            <div ref={scrollEndRef} />
          </div>

          {/* Error Banner */}
          {errorBanner && (
            <div
              role="alert"
              className="mx-3 mb-2 p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-[11px] text-rose-400 space-y-1.5"
            >
              <div>{errorBanner.message}</div>
              {errorBanner.suggestFreeFallback && (
                <button
                  type="button"
                  onClick={() => {
                    setRoleId('general');
                    setErrorBanner(null);
                  }}
                  className="px-2.5 py-1 rounded-md bg-emerald-500 text-slate-950 font-bold text-[11px]"
                >
                  {language === 'bn'
                    ? 'General কোচ (gemini-4-hydrogen) ব্যবহার করুন'
                    : 'Switch to General (gemini-4-hydrogen)'}
                </button>
              )}
            </div>
          )}

          {/* Message Input Form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSend();
            }}
            className="p-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1220] flex items-end gap-2"
          >
            <textarea
              ref={inputRef}
              rows={2}
              maxLength={2000}
              data-testid="coach-chat-input"
              aria-label={language === 'bn' ? 'দাবার কোচকে প্রশ্ন লিখুন' : 'Message Chess Coach'}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleSend();
                }
              }}
              placeholder={
                language === 'bn'
                  ? 'দাবা নিয়ে প্রশ্ন লিখুন…'
                  : 'Ask a chess question…'
              }
              className="flex-1 resize-none px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#10192B] text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            />
            <button
              type="submit"
              data-testid="coach-chat-send"
              disabled={!input.trim() || loading}
              aria-label={language === 'bn' ? 'বার্তা পাঠান' : 'Send message'}
              className="p-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold disabled:opacity-40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </section>
      )}
    </div>
  );
};
