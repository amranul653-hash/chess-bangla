import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appendChatMessageIdempotent,
  createSystemChatMessage,
  findNewEmojiMessages,
  formatSystemChatText,
  MAX_CHAT_TEXT_LENGTH,
  QUICK_REACTIONS,
  resolveReactionById,
  sanitizeMatchChatText,
  type MatchChatMessage,
} from '../chat/matchChat';
import { LAN_PROTOCOL_VERSION, parseLanMessage } from '../lan/lan-message-schema';
import { createOnlineGameRoom, finalizeOnlineGame } from '../server/onlineStore';

test('sanitizeMatchChatText preserves Bengali and English text while enforcing length and whitespace bounds', () => {
  assert.equal(sanitizeMatchChatText('   '), null);
  assert.equal(sanitizeMatchChatText('  Good luck!\n\nHave fun  '), 'Good luck! Have fun');
  assert.equal(
    sanitizeMatchChatText('  অসাধারণ চাল দিয়েছেন! শুভকামনা 👍  '),
    'অসাধারণ চাল দিয়েছেন! শুভকামনা 👍'
  );
  const longText = 'ক'.repeat(MAX_CHAT_TEXT_LENGTH + 35);
  assert.equal(sanitizeMatchChatText(longText)?.length, MAX_CHAT_TEXT_LENGTH);
});

test('appendChatMessageIdempotent deduplicates by message ID and caps history size', () => {
  const m1: MatchChatMessage = {
    id: 'msg-1',
    kind: 'chat',
    senderId: 'u1',
    senderName: 'Rana',
    text: 'Hello',
    createdAt: 1000,
  };
  let list = appendChatMessageIdempotent([], m1, 3);
  list = appendChatMessageIdempotent(list, m1, 3);
  assert.equal(list.length, 1);

  list = appendChatMessageIdempotent(list, { ...m1, id: 'msg-2' }, 3);
  list = appendChatMessageIdempotent(list, { ...m1, id: 'msg-3' }, 3);
  list = appendChatMessageIdempotent(list, { ...m1, id: 'msg-4' }, 3);
  assert.equal(list.length, 3);
  assert.deepEqual(
    list.map((m) => m.id),
    ['msg-2', 'msg-3', 'msg-4']
  );
});

test('formatSystemChatText formats player_joined, check, and match_ended in Bangla and English', () => {
  const joinedEn = formatSystemChatText('player_joined', { whiteName: 'Rana', blackName: 'Karim' }, 'en');
  const joinedBn = formatSystemChatText('player_joined', { whiteName: 'রানা', blackName: 'করিম' }, 'bn');
  assert.match(joinedEn, /joined the match/i);
  assert.match(joinedBn, /যোগ দিয়েছে/);

  const checkEn = formatSystemChatText('check', { checkTurn: 'b' }, 'en');
  const checkBn = formatSystemChatText('check', { checkTurn: 'b' }, 'bn');
  assert.equal(checkEn, 'Check! (Black King)');
  assert.equal(checkBn, 'কিস্তি! (কালোর রাজা)');

  const endEn = formatSystemChatText('match_ended', { result: '1-0', reason: 'checkmate' }, 'en');
  const endBn = formatSystemChatText('match_ended', { result: '1-0', reason: 'checkmate' }, 'bn');
  assert.match(endEn, /Match ended.*1-0.*Checkmate/);
  assert.match(endBn, /ম্যাচ সমাপ্ত.*1-0.*কিস্তিমাত/);
});

test('QUICK_REACTIONS and findNewEmojiMessages track unseen board reactions accurately', () => {
  assert.ok(QUICK_REACTIONS.length >= 5);
  const gg = resolveReactionById('good_game');
  assert.equal(gg?.emoji, '🤝');
  assert.equal(resolveReactionById('hurry_up')?.emoji, '⏱️');
  assert.equal(resolveReactionById('brilliant')?.emoji, '🔥');

  const seen = new Set<string>(['e1']);
  const msgs: MatchChatMessage[] = [
    createSystemChatMessage('player_joined', {}, 's1'),
    {
      id: 'e1',
      kind: 'emoji',
      senderId: 'u1',
      senderName: 'Player 1',
      text: 'Good game',
      emoji: '🤝',
      reactionId: 'good_game',
      createdAt: 100,
    },
    {
      id: 'e2',
      kind: 'emoji',
      senderId: 'u2',
      senderName: 'Player 2',
      text: 'Brilliant move',
      emoji: '🔥',
      reactionId: 'brilliant',
      createdAt: 200,
    },
  ];
  const fresh = findNewEmojiMessages(msgs, seen);
  assert.equal(fresh.length, 1);
  assert.equal(fresh[0].id, 'e2');
});

test('LAN message schema validates chat_message (Bengali/English) and emoji_reaction payloads', () => {
  const chatRes = parseLanMessage(
    JSON.stringify({
      v: LAN_PROTOCOL_VERSION,
      seq: 5,
      ts: Date.now(),
      type: 'chat_message',
      id: 'c-1',
      senderName: 'রানা',
      senderColor: 'w',
      text: 'দারুণ খেলছেন! Good move!',
    })
  );
  assert.equal(chatRes.ok, true);

  const emojiRes = parseLanMessage(
    JSON.stringify({
      v: LAN_PROTOCOL_VERSION,
      seq: 6,
      ts: Date.now(),
      type: 'emoji_reaction',
      id: 'e-1',
      senderName: 'Rana',
      senderColor: 'b',
      reactionId: 'brilliant',
      emoji: '🔥',
      text: 'Brilliant move',
    })
  );
  assert.equal(emojiRes.ok, true);
});

test('OnlineGameRoom initializes player_joined and appends match_ended system chat events', () => {
  const room = createOnlineGameRoom({
    whiteUser: { id: 'w1', displayName: 'রানা', rating: 1200 },
    blackUser: { id: 'b1', displayName: 'Friend', rating: 1200 },
    timeControlId: '10m',
    rated: false,
  });
  assert.equal(room.chatMessages.length, 1);
  assert.equal(room.chatMessages[0].kind, 'system');
  assert.equal(room.chatMessages[0].systemEvent, 'player_joined');

  finalizeOnlineGame(room, '1-0', 'resignation');
  assert.equal(room.chatMessages.length, 2);
  assert.equal(room.chatMessages[1].kind, 'system');
  assert.equal(room.chatMessages[1].systemEvent, 'match_ended');
});
