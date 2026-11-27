import type { GameResult, GameResultReason, Language, PlayerColor } from '../../types/chess';

export type MatchSystemEventType = 'player_joined' | 'check' | 'match_ended';

export interface MatchSystemMeta {
  whiteName?: string;
  blackName?: string;
  playerName?: string;
  checkTurn?: PlayerColor;
  result?: GameResult;
  reason?: GameResultReason;
}

export interface MatchChatMessage {
  id: string;
  kind: 'chat' | 'emoji' | 'system';
  senderId: string;
  senderName: string;
  senderColor?: PlayerColor;
  text: string;
  emoji?: string;
  reactionId?: string;
  systemEvent?: MatchSystemEventType;
  systemMeta?: MatchSystemMeta;
  createdAt: number;
}

export interface QuickChessReaction {
  id: string;
  emoji: string;
  labelEn: string;
  labelBn: string;
}

export const MAX_CHAT_TEXT_LENGTH = 240;
export const MAX_CHAT_HISTORY = 100;

export const QUICK_REACTIONS: QuickChessReaction[] = [
  { id: 'good_game', emoji: '🤝', labelEn: 'Good game', labelBn: 'দারুণ খেলা' },
  { id: 'hurry_up', emoji: '⏱️', labelEn: 'Hurry up', labelBn: 'তাড়াতাড়ি চাল দিন' },
  { id: 'brilliant', emoji: '🔥', labelEn: 'Brilliant move', labelBn: 'অসাধারণ চাল!' },
  { id: 'thinking', emoji: '🤔', labelEn: 'Thinking', labelBn: 'ভাবছি...' },
  { id: 'gg', emoji: '👑', labelEn: 'GG', labelBn: 'GG! সেরা' },
  { id: 'well_played', emoji: '👏', labelEn: 'Well played', labelBn: 'চমৎকার খেলেছেন' },
];

export function resolveReactionById(reactionId?: string): QuickChessReaction | undefined {
  if (!reactionId) return undefined;
  return QUICK_REACTIONS.find((r) => r.id === reactionId);
}

/**
 * Normalizes and validates user chat text while preserving Bengali Unicode,
 * English characters, numbers, punctuation, and inline emojis.
 */
export function sanitizeMatchChatText(raw: string): string | null {
  if (typeof raw !== 'string') return null;
  // Strip ASCII control chars except basic space, collapse runs of whitespace
  const cleaned = raw
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return null;
  if (cleaned.length > MAX_CHAT_TEXT_LENGTH) {
    return cleaned.slice(0, MAX_CHAT_TEXT_LENGTH).trim();
  }
  return cleaned;
}

export function appendChatMessageIdempotent(
  messages: MatchChatMessage[],
  incoming: MatchChatMessage,
  maxItems = MAX_CHAT_HISTORY
): MatchChatMessage[] {
  if (messages.some((m) => m.id === incoming.id)) {
    return messages;
  }
  const next = [...messages, incoming];
  if (next.length > maxItems) {
    return next.slice(next.length - maxItems);
  }
  return next;
}

function formatReasonLabel(reason: GameResultReason | undefined, language: Language): string {
  if (!reason) return language === 'bn' ? 'সমাপ্ত' : 'Completed';
  const map: Record<GameResultReason, { bn: string; en: string }> = {
    checkmate: { bn: 'কিস্তিমাত', en: 'Checkmate' },
    stalemate: { bn: 'স্টেলমেট', en: 'Stalemate' },
    resignation: { bn: 'হার স্বীকার', en: 'Resignation' },
    timeout: { bn: 'সময় শেষ', en: 'Time out' },
    draw_agreement: { bn: 'সমঝোতা ড্র', en: 'Draw agreed' },
    insufficient_material: { bn: 'অপর্যাপ্ত গুটি', en: 'Insufficient material' },
    threefold_repetition: { bn: 'তিনবার পুনরাবৃত্তি', en: 'Threefold repetition' },
    fifty_move_rule: { bn: '৫০ চালের নিয়ম', en: 'Fifty-move rule' },
    aborted: { bn: 'খেলা বাতিল', en: 'Aborted' },
    disconnect: { bn: 'সংযোগ বিচ্ছিন্ন', en: 'Disconnected' },
  };
  return map[reason]?.[language] ?? reason;
}

export function formatSystemChatText(
  event: MatchSystemEventType,
  meta: MatchSystemMeta | undefined,
  language: Language
): string {
  if (event === 'player_joined') {
    if (meta?.whiteName && meta?.blackName) {
      return language === 'bn'
        ? `${meta.whiteName} ও ${meta.blackName} ম্যাচে যোগ দিয়েছে`
        : `${meta.whiteName} & ${meta.blackName} joined the match`;
    }
    if (meta?.playerName) {
      return language === 'bn'
        ? `${meta.playerName} ম্যাচে যোগ দিয়েছে`
        : `${meta.playerName} joined the match`;
    }
    return language === 'bn' ? 'খেলোয়াড় ম্যাচে যোগ দিয়েছে' : 'Player joined';
  }

  if (event === 'check') {
    if (meta?.checkTurn) {
      return language === 'bn'
        ? `কিস্তি! (${meta.checkTurn === 'w' ? 'সাদার রাজা' : 'কালোর রাজা'})`
        : `Check! (${meta.checkTurn === 'w' ? 'White King' : 'Black King'})`;
    }
    return language === 'bn' ? 'কিস্তি!' : 'Check!';
  }

  const resStr = meta?.result && meta.result !== '*' ? ` ${meta.result}` : '';
  const reasonStr = meta?.reason ? ` (${formatReasonLabel(meta.reason, language)})` : '';
  return language === 'bn'
    ? `ম্যাচ সমাপ্ত${resStr}${reasonStr}`
    : `Match ended${resStr}${reasonStr}`;
}

export function createSystemChatMessage(
  event: MatchSystemEventType,
  meta: MatchSystemMeta = {},
  id?: string,
  createdAt = Date.now()
): MatchChatMessage {
  return {
    id: id ?? `sys-${event}-${createdAt}-${Math.random().toString(36).slice(2, 7)}`,
    kind: 'system',
    senderId: 'system',
    senderName: 'System',
    text: formatSystemChatText(event, meta, 'en'),
    systemEvent: event,
    systemMeta: meta,
    createdAt,
  };
}

export function findNewEmojiMessages(
  messages: MatchChatMessage[],
  seenIds: Set<string>
): MatchChatMessage[] {
  const fresh: MatchChatMessage[] = [];
  for (const msg of messages) {
    if (msg.kind === 'emoji' && msg.emoji && !seenIds.has(msg.id)) {
      fresh.push(msg);
    }
  }
  return fresh;
}
