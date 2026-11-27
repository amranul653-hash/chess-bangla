import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, MessageSquare, Send, Sparkles } from 'lucide-react';
import {
  formatSystemChatText,
  MAX_CHAT_TEXT_LENGTH,
  QUICK_REACTIONS,
  resolveReactionById,
  type MatchChatMessage,
} from '../../lib/chat/matchChat';
import { useApp } from '../../lib/i18n/useTranslation';

export interface MatchChatPanelProps {
  messages: MatchChatMessage[];
  currentUserId: string;
  isLiveNetworked: boolean;
  networkLabel?: string;
  disabled?: boolean;
  defaultExpanded?: boolean;
  onSendMessage: (text: string) => Promise<boolean> | boolean;
  onSendReaction: (reactionId: string) => Promise<boolean> | boolean;
}

export const MatchChatPanel: React.FC<MatchChatPanelProps> = ({
  messages,
  currentUserId,
  isLiveNetworked,
  networkLabel,
  disabled = false,
  defaultExpanded = true,
  onSendMessage,
  onSendReaction,
}) => {
  const { language } = useApp();
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  const listRef = useRef<HTMLDivElement | null>(null);
  const lastSeenCountRef = useRef<number>(messages.length);

  useEffect(() => {
    if (expanded) {
      setUnreadCount(0);
      lastSeenCountRef.current = messages.length;
      if (listRef.current) {
        listRef.current.scrollTop = listRef.current.scrollHeight;
      }
      return;
    }

    if (messages.length > lastSeenCountRef.current) {
      setUnreadCount((prev) => prev + (messages.length - lastSeenCountRef.current));
    }
    lastSeenCountRef.current = messages.length;
  }, [messages.length, expanded]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (disabled || sending) return;
    const trimmed = draft.trim();
    if (!trimmed) return;
    setSending(true);
    try {
      const ok = await onSendMessage(trimmed);
      if (ok !== false) {
        setDraft('');
      }
    } finally {
      setSending(false);
    }
  };

  const handleQuickReaction = async (reactionId: string) => {
    if (disabled) return;
    await onSendReaction(reactionId);
  };

  const formatTime = (ts: number) => {
    try {
      return new Date(ts).toLocaleTimeString(language === 'bn' ? 'bn-BD' : 'en-US', {
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return '';
    }
  };

  return (
    <section
      data-testid="match-chat-panel"
      aria-label={language === 'bn' ? 'ম্যাচ চ্যাট ও রিঅ্যাকশন' : 'Match Chat & Reactions'}
      className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10192B] overflow-hidden"
    >
      {/* Collapsible Header */}
      <button
        type="button"
        data-testid="match-chat-toggle"
        aria-expanded={expanded}
        onClick={() => setExpanded((v) => !v)}
        className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
      >
        <div className="flex items-center gap-2 min-w-0">
          <MessageSquare className="w-4 h-4 text-emerald-500 shrink-0" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
            {language === 'bn' ? 'ম্যাচ চ্যাট ও ইমোজি' : 'Match Chat & Emojis'}
          </h3>
          {isLiveNetworked && (
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-500 text-[10px] font-bold">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              <span>{networkLabel ?? (language === 'bn' ? 'লাইভ' : 'LIVE')}</span>
            </span>
          )}
          {!expanded && unreadCount > 0 && (
            <span
              data-testid="match-chat-unread"
              className="px-1.5 py-0.5 rounded-full bg-amber-500 text-slate-950 text-[10px] font-extrabold tabular-nums"
            >
              {unreadCount}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 text-slate-400 shrink-0">
          <span className="text-[11px] font-semibold tabular-nums">{messages.length}</span>
          {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </div>
      </button>

      {/* Always-accessible Quick Emoji Reaction Bar */}
      <div
        data-testid="quick-emoji-bar"
        className="px-3 py-2 border-t border-slate-100 dark:border-slate-800/80 bg-slate-50/70 dark:bg-[#0B1220] flex flex-wrap items-center gap-1.5"
      >
        <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0 mr-0.5" aria-hidden="true" />
        {QUICK_REACTIONS.map((reaction) => {
          const label = language === 'bn' ? reaction.labelBn : reaction.labelEn;
          return (
            <button
              key={reaction.id}
              type="button"
              data-testid={`quick-emoji-${reaction.id}`}
              disabled={disabled}
              title={label}
              aria-label={`${reaction.emoji} ${label}`}
              onClick={() => void handleQuickReaction(reaction.id)}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#131D33] hover:border-amber-400/60 hover:bg-amber-500/10 active:scale-95 transition-all text-xs disabled:opacity-40"
            >
              <span className="text-sm leading-none">{reaction.emoji}</span>
              <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                {label}
              </span>
            </button>
          );
        })}
      </div>

      {/* Expanded Chat Feed + Message Composer */}
      {expanded && (
        <div className="border-t border-slate-200 dark:border-slate-800 flex flex-col">
          <div
            ref={listRef}
            data-testid="match-chat-messages"
            className="h-44 overflow-y-auto px-3 py-2.5 space-y-2 bg-slate-50/50 dark:bg-[#0B1220]/75 text-xs"
          >
            {messages.length === 0 ? (
              <div className="h-full flex items-center justify-center text-slate-400 text-center px-4">
                {language === 'bn'
                  ? 'বাংলা বা ইংরেজিতে বার্তা পাঠান অথবা উপরের ইমোজি ট্যাপ করুন।'
                  : 'Send a message in English or Bengali, or tap a quick reaction above.'}
              </div>
            ) : (
              messages.map((msg) => {
                if (msg.kind === 'system') {
                  const sysText = msg.systemEvent
                    ? formatSystemChatText(msg.systemEvent, msg.systemMeta, language)
                    : msg.text;
                  return (
                    <div
                      key={msg.id}
                      data-testid={`chat-system-${msg.systemEvent ?? 'event'}`}
                      className="flex justify-center"
                    >
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                          msg.systemEvent === 'check'
                            ? 'bg-rose-500/15 border-rose-500/35 text-rose-400'
                            : msg.systemEvent === 'match_ended'
                            ? 'bg-amber-500/15 border-amber-500/35 text-amber-400'
                            : 'bg-slate-200/70 dark:bg-slate-800/80 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        <span>{sysText}</span>
                      </span>
                    </div>
                  );
                }

                const isSelf = msg.senderId === currentUserId;
                const reactionMeta =
                  msg.kind === 'emoji' ? resolveReactionById(msg.reactionId) : undefined;
                const displayText =
                  msg.kind === 'emoji'
                    ? reactionMeta
                      ? language === 'bn'
                        ? reactionMeta.labelBn
                        : reactionMeta.labelEn
                      : msg.text
                    : msg.text;

                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isSelf ? 'items-end' : 'items-start'}`}
                  >
                    <div className="flex items-center gap-1.5 text-[10px] text-slate-400 mb-0.5 px-1">
                      <span className="font-semibold text-slate-500 dark:text-slate-300">
                        {msg.senderName}
                      </span>
                      <span className="tabular-nums">{formatTime(msg.createdAt)}</span>
                    </div>

                    {msg.kind === 'emoji' ? (
                      <div
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-semibold ${
                          isSelf
                            ? 'bg-amber-500/15 border-amber-400/40 text-amber-200'
                            : 'bg-slate-200/80 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100'
                        }`}
                      >
                        <span className="text-base leading-none">{msg.emoji}</span>
                        <span>{displayText}</span>
                      </div>
                    ) : (
                      <div
                        className={`max-w-[85%] px-3 py-1.5 rounded-2xl break-words leading-relaxed ${
                          isSelf
                            ? 'bg-emerald-500 text-slate-950 font-medium rounded-br-sm'
                            : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-bl-sm'
                        }`}
                      >
                        {displayText}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          <form
            onSubmit={handleSubmit}
            className="p-2.5 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10192B] flex items-center gap-2"
          >
            <input
              type="text"
              data-testid="match-chat-input"
              value={draft}
              disabled={disabled || sending}
              maxLength={MAX_CHAT_TEXT_LENGTH}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={
                language === 'bn'
                  ? 'বাংলা বা ইংরেজিতে লিখুন…'
                  : 'Type in English or বাংলা…'
              }
              aria-label={language === 'bn' ? 'ম্যাচ চ্যাট বার্তা' : 'Match chat message'}
              className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
            />
            <button
              type="submit"
              data-testid="match-chat-send"
              disabled={disabled || sending || !draft.trim()}
              aria-label={language === 'bn' ? 'বার্তা পাঠান' : 'Send message'}
              className="shrink-0 inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs disabled:opacity-40 transition-colors"
            >
              <Send className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">
                {language === 'bn' ? 'পাঠান' : 'Send'}
              </span>
            </button>
          </form>
        </div>
      )}
    </section>
  );
};
