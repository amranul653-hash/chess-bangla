import { LAN_PROTOCOL_VERSION, lanPlayerNameSchema } from './lan-message-schema';
import type { LanConnectionState } from './webrtc-peer';

export type LanSetupMode = 'host' | 'join';

export const MAX_LAN_DISPLAY_NAME_LENGTH = 20;
export { LAN_PROTOCOL_VERSION };

export function sanitizeDisplayName(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, MAX_LAN_DISPLAY_NAME_LENGTH);
}

export function validateDisplayName(raw: string): {
  valid: boolean;
  cleaned: string;
  errorKey: 'NAME_REQUIRED' | 'NAME_INVALID' | null;
} {
  const cleaned = sanitizeDisplayName(raw);
  if (!cleaned) {
    return { valid: false, cleaned: '', errorKey: 'NAME_REQUIRED' };
  }
  const parsed = lanPlayerNameSchema.safeParse(cleaned);
  if (!parsed.success) {
    return { valid: false, cleaned, errorKey: 'NAME_INVALID' };
  }
  return { valid: true, cleaned: parsed.data, errorKey: null };
}

export function validateFourDigitRoomCode(raw: string): {
  valid: boolean;
  code: string;
  errorKey: 'INVALID_ROOM_CODE' | null;
} {
  const digits = raw.replace(/\D/g, '').slice(0, 4);
  if (!/^\d{4}$/.test(digits)) {
    return { valid: false, code: digits, errorKey: 'INVALID_ROOM_CODE' };
  }
  return { valid: true, code: digits, errorKey: null };
}

export interface LanConnectionStateMeta {
  key: LanConnectionState;
  bn: string;
  en: string;
  detailBn: string;
  detailEn: string;
  tone: 'neutral' | 'amber' | 'emerald' | 'rose';
}

export function getLanConnectionStateMeta(state: LanConnectionState): LanConnectionStateMeta {
  switch (state) {
    case 'idle':
      return {
        key: 'idle',
        bn: 'নিষ্ক্রিয় (প্রস্তুত)',
        en: 'Idle (Ready)',
        detailBn: 'হোস্ট বা জয়েন নির্বাচন করে ৪ সংখ্যার কোডে লোকাল সংযোগ শুরু করুন।',
        detailEn: 'Choose Host or Join to connect with a 4-digit room code.',
        tone: 'neutral',
      };
    case 'waiting_for_player':
      return {
        key: 'waiting_for_player',
        bn: 'অতিথির জন্য অপেক্ষমাণ',
        en: 'Waiting for Player',
        detailBn: '৪ সংখ্যার রুম কোড তৈরি হয়েছে—বন্ধুকে কোডটি দিয়ে যোগ দিতে বলুন।',
        detailEn: '4-digit room code ready—share it with your friend to connect instantly.',
        tone: 'amber',
      };
    case 'connecting':
      return {
        key: 'connecting',
        bn: 'সংযুক্ত হচ্ছে…',
        en: 'Connecting…',
        detailBn: 'লোকাল Wi-Fi / হটস্পটে স্বয়ংক্রিয়ভাবে সংযোগ স্থাপন হচ্ছে।',
        detailEn: 'Automatically connecting over your local Wi-Fi or hotspot.',
        tone: 'amber',
      };
    case 'connected':
      return {
        key: 'connected',
        bn: 'সংযুক্ত',
        en: 'Connected',
        detailBn: 'সরাসরি লোকাল WebRTC পিয়ার-টু-পিয়ার চ্যানেল সক্রিয়।',
        detailEn: 'Direct local WebRTC peer-to-peer data channel active.',
        tone: 'emerald',
      };
    case 'reconnecting':
      return {
        key: 'reconnecting',
        bn: 'পুনঃসংযোগ হচ্ছে…',
        en: 'Reconnecting…',
        detailBn: 'সংযোগ সাময়িকভাবে বিচ্ছিন্ন—পুনরায় যুক্ত হওয়ার চেষ্টা চলছে।',
        detailEn: 'Connection interrupted—attempting to restore local link.',
        tone: 'amber',
      };
    case 'disconnected':
      return {
        key: 'disconnected',
        bn: 'সংযোগ বিচ্ছিন্ন',
        en: 'Disconnected',
        detailBn: 'পিয়ার সংযোগ বিচ্ছিন্ন হয়েছে। একই Wi-Fi বা হটস্পটে আবার চেষ্টা করুন।',
        detailEn: 'Peer connection closed. Verify both devices share the same Wi-Fi or hotspot.',
        tone: 'rose',
      };
    case 'ended':
      return {
        key: 'ended',
        bn: 'সেশন সমাপ্ত',
        en: 'Ended',
        detailBn: 'এই লোকাল সেশন শেষ হয়েছে।',
        detailEn: 'This local LAN session has ended.',
        tone: 'neutral',
      };
  }
}
