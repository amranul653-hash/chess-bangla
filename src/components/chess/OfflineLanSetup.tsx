import React, { useEffect, useId, useRef, useState } from 'react';
import {
  Bluetooth,
  Check,
  Copy,
  Handshake,
  Loader2,
  Maximize2,
  Radio,
  RefreshCw,
  Smartphone,
  User,
  UserPlus,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type { TimeControlId } from '../../types/chess';
import { useApp } from '../../lib/i18n/useTranslation';
import type { LanGameState } from '../../hooks/useLanGame';
import { isNativeAndroidBluetoothSupported } from '../../lib/lan/bluetooth-peer';
import { TIME_CONTROLS } from '../../lib/chess/clock';
import {
  MAX_LAN_DISPLAY_NAME_LENGTH,
  validateDisplayName,
  type LanSetupMode,
} from '../../lib/lan/lan-setup-helpers';
import { formatHostJoinConfirmationText } from '../../lib/lan/localHostHelpers';
import { GoogleGIcon } from '../ui/GoogleBrandIcon';
import { Modal } from '../ui/Modal';

export interface OfflineLanSetupProps {
  lan: LanGameState;
  defaultDisplayName?: string;
  initialMode?: LanSetupMode;
  initialTimeControlId?: TimeControlId;
  initialHostCode?: string | null;
  embedded?: boolean;
  onOpenModal?: () => void;
  onCreateLocalHost: (params: {
    playerName: string;
    timeControlId: TimeControlId;
  }) => void;
  onSendJoinRequest: (targetOrCode: string, playerName: string) => void;
  onRespondJoinRequest: (accepted: boolean) => void;
  onRefreshHosts: () => void;
  onStartBluetoothHost?: (params: {
    playerName: string;
    colorPref: 'w' | 'b' | 'random';
    timeControlId: TimeControlId;
  }) => void;
  onScanBluetooth?: () => void;
  onConnectBluetooth?: (address: string, playerName: string) => void;
  onSwitchToLocalPassAndPlay?: () => void;
  onLeave: () => void;
}

const LAN_ERRORS: Record<string, { bn: string; en: string }> = {
  NAME_REQUIRED: {
    bn: 'অনুগ্রহ করে আপনার ডিসপ্লে নাম লিখুন (সর্বোচ্চ ২০ অক্ষর)।',
    en: 'Please enter a display name (up to 20 characters).',
  },
  NAME_INVALID: {
    bn: 'নামে শুধু অক্ষর, সংখ্যা, স্পেস, ডট (.), আন্ডারস্কোর (_) বা হাইফেন (-) ব্যবহার করুন।',
    en: 'Display name may only contain letters, numbers, spaces, dots (.), underscores (_), or hyphens (-).',
  },
  INVALID_ROOM_CODE: {
    bn: 'অনুগ্রহ করে ৪ সংখ্যার সঠিক রুম কোড লিখুন (যেমন: 4892)।',
    en: 'Please enter a valid 4-digit room code (e.g. 4892).',
  },
  WEBRTC_UNSUPPORTED: {
    bn: 'এই ব্রাউজারে সরাসরি WebRTC সংযোগ সমর্থিত নয়।',
    en: 'This device or browser does not support WebRTC peer connections.',
  },
  CONNECTION_FAILED: {
    bn: 'সংযোগ স্থাপন করা যায়নি। উভয়ে একই Wi-Fi বা হটস্পটে আছেন কিনা দেখুন।',
    en: 'Connection failed. Ensure both devices share the same Wi-Fi or hotspot.',
  },
  INVALID_HOST_TARGET: {
    bn: 'সঠিক ৪ সংখ্যার রুম কোড লিখুন (যেমন: 4892)।',
    en: 'Enter a valid 4-digit room code (e.g. 4892) or local IP address.',
  },
  HOST_NOT_FOUND: {
    bn: 'এই ৪ সংখ্যার রুম কোডে কোনো সক্রিয় রুম পাওয়া যায়নি। কোডটি যাচাই করে আবার চেষ্টা করুন।',
    en: 'No active room found for that 4-digit code. Please double-check the code.',
  },
  'Host match not found': {
    bn: 'এই ৪ সংখ্যার রুম কোডে কোনো সক্রিয় রুম পাওয়া যায়নি। কোডটি যাচাই করে আবার চেষ্টা করুন।',
    en: 'No active room found for that 4-digit code. Please double-check the code.',
  },
  'Cannot join your own hosted match from the same session': {
    bn: 'একই ব্রাউজার সেশন থেকে নিজের তৈরি করা রুমে যোগ দেওয়া যাবে না। অন্য ফোন বা নতুন ট্যাবে কোডটি দিন।',
    en: 'Cannot join your own room from the same browser session. Open on another device or tab.',
  },
  'This hosted match is already in progress': {
    bn: 'এই রুমের খেলা ইতিমধ্যে শুরু হয়ে গেছে। অনুগ্রহ করে নতুন ৪ সংখ্যার কোড ব্যবহার করুন।',
    en: 'This room is already in progress. Ask the host for a new 4-digit code.',
  },
  'Host is already reviewing another join request': {
    bn: 'হোস্ট ইতিমধ্যে অন্য একটি অনুরোধ যাচাই করছে। একটু পরে চেষ্টা করুন।',
    en: 'Host is already reviewing another request. Please try again shortly.',
  },
  JOIN_REQUEST_FAILED: {
    bn: 'রুমে যোগ দেওয়া যায়নি। ৪ সংখ্যার কোড ও নেটওয়ার্ক সংযোগ যাচাই করুন।',
    en: 'Could not join the room. Check the 4-digit code and network connection.',
  },
  HOST_FAILED: {
    bn: 'রুম তৈরি করা যায়নি। আবার চেষ্টা করুন।',
    en: 'Could not create room. Please try again.',
  },
  HOST_UNREACHABLE: {
    bn: 'এই লোকাল IP-তে কোনো হোস্ট পাওয়া যায়নি। উভয়ে একই Wi-Fi/হটস্পটে আছেন কিনা দেখুন।',
    en: 'Could not reach host at that local IP. Confirm both devices share the same Wi-Fi/hotspot.',
  },
  NO_ACTIVE_HOST: {
    bn: 'এই ঠিকানায় এখনো কোনো ম্যাচ হোস্ট করা হয়নি।',
    en: 'No active hosted match found at that address yet.',
  },
  MULTIPLE_HOSTS_SELECT_ONE: {
    bn: 'একাধিক সক্রিয় রুম পাওয়া গেছে। তালিকা থেকে একটি বেছে নিন।',
    en: 'Multiple active rooms found. Pick one from the Nearby Rooms list.',
  },
  JOIN_DECLINED: {
    bn: 'হোস্ট আপনার যোগ দেওয়ার অনুরোধ প্রত্যাখ্যান করেছে।',
    en: 'Host declined your join request.',
  },
  HOST_CANCELLED: {
    bn: 'হোস্ট রুমটি বন্ধ করেছে।',
    en: 'The host closed the room.',
  },
  LOCAL_SERVER_UNAVAILABLE: {
    bn: 'লোকাল নেটওয়ার্ক সার্ভার পাওয়া যায়নি। একই ডিভাইসের ট্যাবে বা Android APK-তে Bluetooth ব্যবহার করুন।',
    en: 'Local network server is unavailable here. Use same-browser tabs or Bluetooth in the Android APK.',
  },
  OFFLINE_NO_NETWORK: {
    bn: 'কোনো ইন্টারনেট বা লোকাল হটস্পট সার্ভার পাওয়া যায়নি। ২ ফোনে ইন্টারনেট ছাড়া খেলতে Android APK-তে Bluetooth ব্যবহার করুন অথবা নিচে "একই ফোনে ১ বনাম ১" খেলুন।',
    en: 'No internet or local game server detected. Play Pass & Play on this phone below, or use Bluetooth in the Android APK.',
  },
  HOST_NOT_FOUND_SIGN_IN_HINT: {
    bn: 'এই ৪ সংখ্যার রুমটি পাওয়া যায়নি। অন্য ফোন থেকে কোডে যোগ দিতে Google দিয়ে সাইন ইন করুন অথবা কোডটি যাচাই করুন।',
    en: 'Room not found on this device. Sign in with Google on both phones to connect with a 4-digit code across devices, or verify the code.',
  },
  BLUETOOTH_UNSUPPORTED: {
    bn: 'Bluetooth ১ বনাম ১ শুধুমাত্র Android APK-তে কাজ করে (ব্রাউজারে নয়)।',
    en: 'Direct Bluetooth 1v1 works in the Android APK only.',
  },
  BLUETOOTH_DISABLED: {
    bn: 'অনুগ্রহ করে ফোনের Bluetooth চালু করে আবার চেষ্টা করুন।',
    en: 'Please turn on Bluetooth on your phone and try again.',
  },
  BLUETOOTH_PERMISSION_DENIED: {
    bn: 'Bluetooth ও Nearby Devices অনুমতি না দিলে পাশের ফোন খোঁজা যাবে না।',
    en: 'Bluetooth / Nearby Devices permission is required to find nearby phones.',
  },
  BLUETOOTH_HOST_FAILED: {
    bn: 'Bluetooth হোস্ট শুরু করা যায়নি। Bluetooth অন আছে কি না দেখুন।',
    en: 'Could not start Bluetooth host. Make sure Bluetooth is enabled.',
  },
  BLUETOOTH_CONNECT_FAILED: {
    bn: 'বন্ধুর ফোনে সংযোগ করা যায়নি। নিশ্চিত করুন বন্ধু আগে "Bluetooth হোস্ট চালু করুন" চেপেছে।',
    en: 'Could not connect to friend. Make sure they started Bluetooth Host first.',
  },
  BLUETOOTH_SEND_FAILED: {
    bn: 'Bluetooth সংযোগ বিচ্ছিন্ন হয়েছে।',
    en: 'Bluetooth connection lost.',
  },
};

export const OfflineLanSetup: React.FC<OfflineLanSetupProps> = ({
  lan,
  defaultDisplayName,
  initialMode = 'host',
  initialTimeControlId = '10m',
  initialHostCode = null,
  embedded = false,
  onOpenModal,
  onCreateLocalHost,
  onSendJoinRequest,
  onRespondJoinRequest,
  onRefreshHosts,
  onStartBluetoothHost,
  onScanBluetooth,
  onConnectBluetooth,
  onSwitchToLocalPassAndPlay,
  onLeave,
}) => {
  const { language, t, user, signInWithGoogle, authBusy, authError } = useApp();
  const btSupported = isNativeAndroidBluetoothSupported();
  const baseId = useId();
  const displayNameId = `${baseId}-display-name`;
  const timeControlInputId = `${baseId}-time-control`;
  const joinTargetInputId = `${baseId}-join-target`;
  const hostTabId = `${baseId}-tab-host`;
  const joinTabId = `${baseId}-tab-join`;
  const modePanelId = `${baseId}-mode-panel`;
  const errorAlertId = `${baseId}-error-alert`;

  const initialName =
    defaultDisplayName &&
    defaultDisplayName !== 'Guest Player' &&
    defaultDisplayName !== 'অতিথি খেলোয়াড়'
      ? defaultDisplayName.slice(0, MAX_LAN_DISPLAY_NAME_LENGTH)
      : 'Player 1';

  const [selectedMode, setSelectedMode] = useState<LanSetupMode>(
    initialHostCode ? 'join' : initialMode
  );
  const [playerName, setPlayerName] = useState(initialName);
  const [joinTargetInput, setJoinTargetInput] = useState(initialHostCode ?? '');
  const [colorPref, setColorPref] = useState<'w' | 'b' | 'random'>('w');
  const [timeControlId, setTimeControlId] = useState<TimeControlId>(initialTimeControlId);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [isBrowserOffline, setIsBrowserOffline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine === false : false
  );

  React.useEffect(() => {
    const sync = () => {
      setIsBrowserOffline(typeof navigator !== 'undefined' ? navigator.onLine === false : false);
    };
    window.addEventListener('online', sync);
    window.addEventListener('offline', sync);
    return () => {
      window.removeEventListener('online', sync);
      window.removeEventListener('offline', sync);
    };
  }, []);

  const hostTabRef = useRef<HTMLButtonElement | null>(null);
  const joinTabRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    setTimeControlId(initialTimeControlId);
  }, [initialTimeControlId]);

  useEffect(() => {
    if (initialHostCode && !lan.role) {
      setSelectedMode('join');
      setJoinTargetInput(initialHostCode);
    }
  }, [initialHostCode, lan.role]);

  const activeMode: LanSetupMode =
    lan.role === 'host' ? 'host' : lan.role === 'guest' ? 'join' : selectedMode;

  const handleModeSwitch = (mode: LanSetupMode) => {
    if (lan.role) return;
    setLocalError(null);
    setSelectedMode(mode);
    if (mode === 'join') {
      onRefreshHosts();
    }
  };

  const requireValidName = (): string | null => {
    const check = validateDisplayName(playerName);
    if (!check.valid) {
      setLocalError(check.errorKey);
      return null;
    }
    setLocalError(null);
    return check.cleaned;
  };

  const handleCreateLocalHostClick = () => {
    const cleaned = requireValidName();
    if (!cleaned) return;
    onCreateLocalHost({ playerName: cleaned, timeControlId });
  };

  const handleJoinDiscoveredHost = (hostCode: string) => {
    const cleaned = requireValidName();
    if (!cleaned) return;
    setLocalError(null);
    onSendJoinRequest(hostCode, cleaned);
  };

  const handleManualJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = requireValidName();
    if (!cleaned) return;
    const raw = joinTargetInput.trim();
    const looksLikeIpOrUrl = /^https?:\/\//i.test(raw) || raw.includes('.') || raw.includes(':');
    if (!raw || (!looksLikeIpOrUrl && !/^\d{4}$/.test(raw.replace(/^CB[-_:\s]*/i, '')))) {
      setLocalError('INVALID_ROOM_CODE');
      return;
    }
    setLocalError(null);
    onSendJoinRequest(raw, cleaned);
  };

  const handleCopy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((cur) => (cur === key ? null : cur)), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleStartBluetoothHostClick = () => {
    const cleaned = requireValidName();
    if (!cleaned || !onStartBluetoothHost) return;
    onStartBluetoothHost({ playerName: cleaned, colorPref, timeControlId });
  };

  const handleScanBluetoothClick = () => {
    const cleaned = requireValidName();
    if (!cleaned || !onScanBluetooth) return;
    onScanBluetooth();
  };

  const handleConnectBluetoothClick = (address: string) => {
    const cleaned = requireValidName();
    if (!cleaned || !onConnectBluetooth) return;
    onConnectBluetooth(address, cleaned);
  };

  const activeErrorKey = localError || lan.errorCode;
  const activeErrorText =
    activeErrorKey && LAN_ERRORS[activeErrorKey]
      ? language === 'bn'
        ? LAN_ERRORS[activeErrorKey].bn
        : LAN_ERRORS[activeErrorKey].en
      : activeErrorKey;

  const isRelayTransport =
    lan.transportMode === 'local_ws' ||
    lan.transportMode === 'firestore_relay' ||
    lan.transportMode === 'supabase_relay' ||
    lan.transportMode === 'local_storage' ||
    lan.transportMode === 'webrtc';
  const isRoomHosting = isRelayTransport && lan.role === 'host' && lan.status === 'pairing';
  const isGuestConnecting = isRelayTransport && lan.role === 'guest' && lan.status === 'pairing';
  const isRoomConnected = isRelayTransport && lan.connectionState === 'connected';
  const showLocalOnlyGuidance =
    !btSupported &&
    (isBrowserOffline ||
      lan.relayReachability === 'local_only' ||
      activeErrorKey === 'OFFLINE_NO_NETWORK' ||
      activeErrorKey === 'HOST_NOT_FOUND_SIGN_IN_HINT');

  const primaryHostUrl =
    lan.hostingUrls[0] ||
    (typeof window !== 'undefined' && lan.hostingCode
      ? `${window.location.origin}/play?mode=lan&host=${lan.hostingCode}`
      : '');

  return (
    <section
      aria-label={language === 'bn' ? 'অফলাইন LAN / হটস্পট ১ বনাম ১' : 'Local Hotspot / Wi-Fi 1v1'}
      data-testid="offline-lan-setup"
      className={
        embedded
          ? 'space-y-5'
          : 'rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10192B] p-5 sm:p-6 space-y-5'
      }
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        {!embedded ? (
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-500">
              <Wifi className="w-4 h-4" />
              <span>
                {language === 'bn'
                  ? 'লোকাল Wi-Fi / হটস্পট মাল্টিপ্লেয়ার'
                  : 'Local Wi-Fi / Hotspot Multiplayer'}
              </span>
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold mt-1">
              {language === 'bn'
                ? '৪ সংখ্যার রুম কোডে ১ বনাম ১ খেলুন'
                : '1v1 via 4-Digit Room Code'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {language === 'bn'
                ? 'একই হটস্পট বা Wi-Fi নেটওয়ার্কে শুধু ৪ সংখ্যার রুম কোড দিয়েই সাথে সাথে ৩ডি বোর্ডে যুক্ত হন।'
                : 'Connect two devices on the same Wi-Fi or hotspot using a 4-digit room code—no camera or QR needed.'}
            </p>
          </div>
        ) : (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {language === 'bn'
              ? 'একজন রুম তৈরি করুন, আরেকজন ৪ সংখ্যার কোড লিখে সাথে সাথে যোগ দিন।'
              : 'Create a room to get a 4-digit code, or enter your friend’s 4-digit code to connect instantly.'}
          </p>
        )}

        <div className="flex items-center gap-2">
          {!embedded && onOpenModal && (
            <button
              type="button"
              data-testid="open-lan-modal-btn"
              onClick={onOpenModal}
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg border border-emerald-500/40 text-emerald-600 dark:text-emerald-400 text-xs font-semibold hover:bg-emerald-500/10"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span>{language === 'bn' ? 'মোডালে খুলুন' : 'Open Modal'}</span>
            </button>
          )}

          {lan.role && (
            <button
              type="button"
              data-testid="lan-leave-setup-btn"
              onClick={onLeave}
              className="px-3.5 py-2 min-h-[40px] rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {language === 'bn' ? 'বাতিল করুন' : 'Cancel'}
            </button>
          )}
        </div>
      </div>

      {activeErrorText && (
        <div
          id={errorAlertId}
          role="alert"
          data-testid="lan-error-alert"
          className="p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/35 text-xs text-rose-500 dark:text-rose-300 font-semibold"
        >
          {activeErrorText}
        </div>
      )}

      {showLocalOnlyGuidance && (
        <div
          data-testid="lan-offline-guidance"
          className="p-3.5 sm:p-4 rounded-xl border border-amber-500/40 bg-amber-500/10 space-y-3"
        >
          <div className="flex items-start gap-2.5">
            <WifiOff className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
            <div className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
              {isBrowserOffline
                ? language === 'bn'
                  ? 'এখন ইন্টারনেট বা লোকাল সার্ভার সংযোগ নেই। ব্রাউজার থেকে শুধু একই ফোনের ট্যাবে ৪ সংখ্যার কোড কাজ করবে। তবে নিচের বাটন থেকে সরাসরি একই ফোনে অফলাইন ১ বনাম ১ (Pass & Play) খেলতে পারবেন!'
                  : 'You are currently offline without a local game server. You can play Offline 1v1 (Pass & Play) right away on this device using the button below.'
                : user.isGuest
                ? language === 'bn'
                  ? 'দুই আলাদা ফোনে ৪ সংখ্যার কোড দিয়ে খেলতে উভয় ফোনে Google দিয়ে সাইন ইন করুন—অথবা নিচে একই ফোনে অফলাইন ১ বনাম ১ খেলুন।'
                  : 'Sign in with Google on both phones to connect across devices via 4-digit code, or play Offline 1v1 on this same device.'
                : language === 'bn'
                ? 'এই ব্রাউজার থেকে অন্য ফোনে সংযোগ না পেলে একই ফোনে অফলাইন ১ বনাম ১ (Pass & Play) মোডে খেলুন।'
                : 'If another device cannot reach this session, you can immediately play Offline 1v1 (Pass & Play) on this device.'}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {onSwitchToLocalPassAndPlay && (
              <button
                type="button"
                data-testid="lan-switch-pass-play-btn"
                onClick={onSwitchToLocalPassAndPlay}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl bg-[#81B64C] hover:bg-[#8EC457] border-b-[3px] border-[#4E7827] text-white font-extrabold text-xs transition-all"
              >
                <Handshake className="w-4 h-4 shrink-0" />
                <span>
                  {language === 'bn'
                    ? 'একই ফোনে অফলাইন ১ বনাম ১ খেলুন (Pass & Play)'
                    : 'Play Offline 1v1 on This Device'}
                </span>
              </button>
            )}
            {user.isGuest && !isBrowserOffline && (
              <button
                type="button"
                data-testid="lan-google-signin-btn"
                disabled={authBusy}
                onClick={() => void signInWithGoogle()}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#10192B] hover:border-emerald-500/60 text-xs font-bold text-slate-800 dark:text-slate-100 transition-colors disabled:opacity-60"
              >
                {authBusy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-500" />
                ) : (
                  <GoogleGIcon className="w-4 h-4 shrink-0" />
                )}
                <span>
                  {language === 'bn'
                    ? 'Google সাইন ইন (অন্য ফোনে খেলতে)'
                    : 'Sign in with Google (Cross-Device)'}
                </span>
              </button>
            )}
          </div>
          {authError && (
            <p role="alert" className="text-xs text-rose-400 font-semibold">
              {authError}
            </p>
          )}
        </div>
      )}

      {/* Display Name + Host / Join Mode Selector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
        <div className="lg:col-span-5">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <label
              htmlFor={displayNameId}
              className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300"
            >
              <User className="w-3.5 h-3.5 text-emerald-500" />
              <span>
                {language === 'bn'
                  ? 'আপনার নাম (সর্বোচ্চ ২০ অক্ষর)'
                  : 'Your Name (max 20 chars)'}
              </span>
            </label>
            {!lan.role && (
              <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                {playerName.length}/{MAX_LAN_DISPLAY_NAME_LENGTH}
              </span>
            )}
          </div>
          {lan.role ? (
            <div className="px-3.5 py-2.5 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] text-sm font-bold flex items-center justify-between gap-2">
              <span>{lan.localName}</span>
              <span className="text-xs font-semibold text-emerald-500">
                {lan.role === 'host'
                  ? language === 'bn'
                    ? 'হোস্ট (সাদা)'
                    : 'Host (White)'
                  : language === 'bn'
                  ? 'অতিথি (কালো)'
                  : 'Guest (Black)'}
              </span>
            </div>
          ) : (
            <input
              id={displayNameId}
              data-testid="lan-display-name-input"
              type="text"
              maxLength={MAX_LAN_DISPLAY_NAME_LENGTH}
              aria-invalid={localError === 'NAME_REQUIRED' || localError === 'NAME_INVALID'}
              aria-describedby={activeErrorText ? errorAlertId : undefined}
              value={playerName}
              onChange={(e) => {
                setPlayerName(e.target.value);
                if (
                  (localError === 'NAME_REQUIRED' || localError === 'NAME_INVALID') &&
                  e.target.value.trim()
                ) {
                  const recheck = validateDisplayName(e.target.value);
                  if (recheck.valid) setLocalError(null);
                }
              }}
              placeholder={language === 'bn' ? 'আপনার নাম লিখুন…' : 'Enter your name…'}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            />
          )}
        </div>

        <div className="lg:col-span-7">
          <span className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
            {language === 'bn' ? 'মোড বেছে নিন' : 'Choose Action'}
          </span>
          <div
            role="tablist"
            aria-label={language === 'bn' ? 'LAN মোড নির্বাচন' : 'LAN Mode Selection'}
            data-testid="lan-mode-selector"
            onKeyDown={(e) => {
              if (lan.role) return;
              if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                e.preventDefault();
                const nextMode: LanSetupMode = activeMode === 'host' ? 'join' : 'host';
                handleModeSwitch(nextMode);
                if (nextMode === 'host') hostTabRef.current?.focus();
                else joinTabRef.current?.focus();
              }
            }}
            className="grid grid-cols-2 gap-2 p-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-[#0B1220]"
          >
            <button
              ref={hostTabRef}
              id={hostTabId}
              type="button"
              role="tab"
              tabIndex={activeMode === 'host' ? 0 : -1}
              aria-selected={activeMode === 'host'}
              aria-controls={modePanelId}
              disabled={Boolean(lan.role)}
              data-testid="lan-mode-host"
              onClick={() => handleModeSwitch('host')}
              className={`min-h-[44px] inline-flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs sm:text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 disabled:cursor-default ${
                activeMode === 'host'
                  ? 'bg-[#81B64C] text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-800/70'
              }`}
            >
              <Radio className="w-4 h-4 shrink-0" />
              <span>{language === 'bn' ? 'রুম তৈরি করুন' : 'Create Room'}</span>
            </button>
            <button
              ref={joinTabRef}
              id={joinTabId}
              type="button"
              role="tab"
              tabIndex={activeMode === 'join' ? 0 : -1}
              aria-selected={activeMode === 'join'}
              aria-controls={modePanelId}
              disabled={Boolean(lan.role)}
              data-testid="lan-mode-join"
              onClick={() => handleModeSwitch('join')}
              className={`min-h-[44px] inline-flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs sm:text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 disabled:cursor-default ${
                activeMode === 'join'
                  ? 'bg-amber-500 text-slate-950 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-800/70'
              }`}
            >
              <Users className="w-4 h-4 shrink-0" />
              <span>{language === 'bn' ? 'কোড দিয়ে যোগ দিন' : 'Join with Code'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Primary Workflow Panel */}
      <div
        id={modePanelId}
        role="tabpanel"
        aria-labelledby={activeMode === 'host' ? hostTabId : joinTabId}
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1220] p-4 sm:p-5 space-y-4"
      >
        {/* HOST FLOW */}
        {activeMode === 'host' && (
          <>
            {btSupported && !lan.role && onStartBluetoothHost && (
              <div
                data-testid="lan-bluetooth-host-card"
                className="p-4 rounded-xl border-2 border-sky-500/45 bg-sky-500/10 space-y-3"
              >
                <div className="flex items-start gap-2.5">
                  <Bluetooth className="w-5 h-5 text-sky-400 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                      {language === 'bn' ? 'Bluetooth ১ বনাম ১' : 'Bluetooth 1v1'}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                      {language === 'bn'
                        ? 'শুধু ফোনের Bluetooth অন করে রুম চালু করুন—বন্ধু লিস্ট থেকে আপনার নামে ট্যাপ করলেই খেলা শুরু হবে।'
                        : 'Turn on Bluetooth and open room—your friend taps your phone name to start playing.'}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  {(['w', 'b', 'random'] as const).map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setColorPref(c)}
                      className={`py-2 rounded-lg text-xs font-semibold border ${
                        colorPref === c
                          ? 'bg-sky-500 text-slate-950 border-sky-500'
                          : 'border-slate-300 dark:border-slate-700 bg-white/70 dark:bg-[#10192B]'
                      }`}
                    >
                      {c === 'w'
                        ? t.play.white
                        : c === 'b'
                        ? t.play.black
                        : language === 'bn'
                        ? 'দৈব'
                        : 'Random'}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  data-testid="lan-bluetooth-host-btn"
                  onClick={handleStartBluetoothHostClick}
                  className="w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-extrabold text-sm flex items-center justify-center gap-2 shadow-md transition-colors"
                >
                  <Bluetooth className="w-4 h-4 shrink-0" />
                  <span>
                    {language === 'bn' ? 'Bluetooth হোস্ট চালু করুন' : 'Start Bluetooth Host'}
                  </span>
                </button>
              </div>
            )}

            {lan.transportMode === 'bluetooth' && lan.role === 'host' && lan.status === 'pairing' && (
              <div
                data-testid="lan-bluetooth-hosting-status"
                className="p-4 rounded-xl border border-sky-500/45 bg-sky-500/10 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-sky-500/20 flex items-center justify-center text-sky-400 shrink-0">
                    <Loader2 className="w-5 h-5 animate-spin" />
                  </div>
                  <div>
                    <div className="text-base font-extrabold text-sky-600 dark:text-sky-300">
                      {language === 'bn' ? 'Bluetooth রুম চালু আছে…' : 'Bluetooth Room Active…'}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                      {language === 'bn'
                        ? 'বন্ধুকে "কোড দিয়ে যোগ দিন → পাশের ফোন খুঁজুন" চেপে আপনার ফোনের নামে ট্যাপ করতে বলুন।'
                        : 'Ask your friend to tap Join with Code → Find Nearby Phones and select your device.'}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {!lan.role && (
              <div className="space-y-4">
                <div>
                  <h3 className="text-base font-extrabold">
                    {language === 'bn'
                      ? 'হটস্পট / Wi-Fi রুম তৈরি করুন'
                      : 'Create a Local Hotspot / Wi-Fi Room'}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {language === 'bn'
                      ? 'রুম তৈরি করলে ৪ সংখ্যার একটি কোড পাবেন। হোস্ট সাদা এবং যোগদানকারী কালো গুটিতে খেলবেন।'
                      : 'Generate a random 4-digit room code. You play White as Host and your friend plays Black.'}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                  <div className="space-y-1.5">
                    <label
                      htmlFor={timeControlInputId}
                      className="block text-xs font-semibold text-slate-600 dark:text-slate-300"
                    >
                      {language === 'bn' ? 'সময় নিয়ন্ত্রণ' : 'Time Control'}
                    </label>
                    <select
                      id={timeControlInputId}
                      aria-label="Time control"
                      value={timeControlId}
                      onChange={(e) => setTimeControlId(e.target.value as TimeControlId)}
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#10192B] text-sm font-semibold"
                    >
                      {Object.values(TIME_CONTROLS).map((tc) => (
                        <option key={tc.id} value={tc.id}>
                          {language === 'bn' ? tc.labelBn : tc.labelEn}
                        </option>
                      ))}
                    </select>
                  </div>

                  <button
                    type="button"
                    data-testid="lan-create-host-btn"
                    onClick={handleCreateLocalHostClick}
                    className="w-full min-h-[50px] px-5 py-3 rounded-xl bg-[#81B64C] hover:bg-[#8EC457] active:translate-y-[1px] border-b-[3px] border-[#4E7827] text-white font-extrabold text-sm sm:text-base transition-all shadow-md flex items-center justify-center gap-2"
                  >
                    <Wifi className="w-5 h-5 shrink-0" />
                    <span>{language === 'bn' ? 'রুম তৈরি করুন' : 'Create Room'}</span>
                  </button>
                </div>
              </div>
            )}

            {isRoomConnected && (
              <div
                data-testid="lan-setup-connected-banner"
                role="status"
                className="p-4 rounded-xl border-2 border-emerald-500/60 bg-emerald-500/15 flex items-center gap-3 text-emerald-600 dark:text-emerald-300"
              >
                <Check className="w-5 h-5 shrink-0" />
                <div className="text-sm font-extrabold">
                  {language === 'bn'
                    ? `রুম ${lan.hostingCode || ''}-এ সংযুক্ত হয়েছে!`
                    : `Connected to Room ${lan.hostingCode || ''}!`}
                </div>
              </div>
            )}

            {isRoomHosting && (
              <div data-testid="lan-hosting-status" className="space-y-4">
                <div className="p-5 rounded-2xl border-2 border-emerald-500/45 bg-emerald-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <div className="w-11 h-11 rounded-xl bg-emerald-500/20 flex items-center justify-center text-emerald-400 shrink-0 mt-0.5">
                      <Loader2 className="w-5 h-5 animate-spin" />
                    </div>
                    <div>
                      <div className="text-base font-extrabold text-emerald-600 dark:text-emerald-300">
                        {!lan.hostingCode
                          ? language === 'bn'
                            ? 'রুম তৈরি হচ্ছে ও ৪ সংখ্যার কোড আনা হচ্ছে…'
                            : 'Creating Room & Generating 4-Digit Code…'
                          : language === 'bn'
                          ? 'বন্ধুর জন্য অপেক্ষা করা হচ্ছে…'
                          : 'Waiting for Friend to Join…'}
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                        {!lan.hostingCode
                          ? language === 'bn'
                            ? 'একটু অপেক্ষা করুন, রুম কোড তৈরি হচ্ছে…'
                            : 'Please wait a moment while we prepare your room…'
                          : language === 'bn'
                          ? 'বন্ধুকে তাঁর ফোনে এই ৪ সংখ্যার কোডটি লিখে "যোগ দিন" চাপতে বলুন—সাথে সাথেই খেলা শুরু হবে!'
                          : 'Share this 4-digit room code with your friend. Once they type it and click Join, the match starts immediately.'}
                      </p>
                    </div>
                  </div>

                  {lan.hostingCode && (
                    <div className="flex items-center gap-2.5 self-start sm:self-center">
                      <div className="px-5 py-3 rounded-2xl bg-white dark:bg-[#10192B] border-2 border-emerald-500/50 text-center shadow-sm">
                        <div className="text-[10px] uppercase tracking-widest text-slate-400 font-bold">
                          {language === 'bn' ? 'রুম কোড' : 'Room Code'}
                        </div>
                        <div
                          data-testid="lan-host-code-value"
                          className="text-3xl sm:text-4xl font-mono font-black tracking-[0.22em] text-slate-900 dark:text-white tabular-nums mt-0.5"
                        >
                          {lan.hostingCode}
                        </div>
                      </div>
                      <button
                        type="button"
                        data-testid="lan-copy-code-btn"
                        aria-label={language === 'bn' ? 'রুম কোড কপি করুন' : 'Copy room code'}
                        onClick={() => void handleCopy(lan.hostingCode!, 'host-code')}
                        className="min-h-[48px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#10192B] text-xs font-bold inline-flex items-center gap-1.5 hover:border-emerald-500"
                      >
                        {copiedKey === 'host-code' ? (
                          <Check className="w-4 h-4 text-emerald-500" />
                        ) : (
                          <Copy className="w-4 h-4" />
                        )}
                        <span>
                          {copiedKey === 'host-code'
                            ? language === 'bn'
                              ? 'কপিড'
                              : 'Copied'
                            : language === 'bn'
                            ? 'কপি'
                            : 'Copy'}
                        </span>
                      </button>
                    </div>
                  )}
                </div>

                {(lan.localIps.length > 0 || primaryHostUrl) && (
                  <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10192B] flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
                        {language === 'bn'
                          ? 'লোকাল Wi-Fi / হটস্পট ঠিকানা'
                          : 'Local Wi-Fi / Hotspot Address'}
                      </div>
                      <div className="text-xs font-mono text-emerald-500 truncate mt-0.5">
                        {lan.localIps.length > 0
                          ? lan.localIps.map((ip) => `${ip}:3000`).join(' · ')
                          : primaryHostUrl}
                      </div>
                    </div>
                    {primaryHostUrl && (
                      <button
                        type="button"
                        onClick={() => void handleCopy(primaryHostUrl, 'host-url')}
                        className="min-h-[40px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 hover:border-emerald-500 shrink-0"
                      >
                        {copiedKey === 'host-url' ? (
                          <Check className="w-3.5 h-3.5 text-emerald-500" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{language === 'bn' ? 'লিংক কপি' : 'Copy Link'}</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {/* JOIN FLOW */}
        {activeMode === 'join' && (
          <>
            {lan.transportMode === 'bluetooth' && lan.role === 'guest' && lan.status === 'pairing' ? (
              <div
                data-testid="lan-bluetooth-connecting"
                className="p-5 rounded-xl border border-sky-500/40 bg-sky-500/10 flex flex-wrap items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3">
                  <Loader2 className="w-6 h-6 text-sky-400 animate-spin shrink-0" />
                  <div>
                    <div className="text-base font-extrabold text-sky-600 dark:text-sky-300">
                      {language === 'bn'
                        ? 'Bluetooth সংযোগ স্থাপন হচ্ছে…'
                        : 'Connecting over Bluetooth…'}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                      {language === 'bn'
                        ? 'সংযোগ সফল হলেই ৩ডি দাবার বোর্ড স্বয়ংক্রিয়ভাবে চালু হবে।'
                        : 'The 3D chessboard opens automatically as soon as Bluetooth connects.'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onLeave}
                  className="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold"
                >
                  {language === 'bn' ? 'বাতিল করুন' : 'Cancel'}
                </button>
              </div>
            ) : isGuestConnecting ? (
              <div
                data-testid="lan-waiting-approval"
                className="p-5 rounded-xl border border-amber-500/40 bg-amber-500/10 flex flex-wrap items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3">
                  <Loader2 className="w-6 h-6 text-amber-400 animate-spin shrink-0" />
                  <div>
                    <div className="text-base font-extrabold text-amber-600 dark:text-amber-300">
                      {language === 'bn'
                        ? `রুম ${lan.hostingCode || ''} তে সংযুক্ত হচ্ছে…`
                        : `Connecting to Room ${lan.hostingCode || ''}…`}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                      {language === 'bn'
                        ? 'সংযোগ সম্পূর্ণ হলেই স্বয়ংক্রিয়ভাবে ৩ডি দাবার বোর্ড শুরু হবে।'
                        : 'The 3D chessboard launches automatically as soon as the link is ready.'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onLeave}
                  className="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold"
                >
                  {language === 'bn' ? 'বাতিল' : 'Cancel'}
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {btSupported && onScanBluetooth && onConnectBluetooth && (
                  <div
                    data-testid="lan-bluetooth-join-card"
                    className="p-4 rounded-xl border-2 border-sky-500/45 bg-sky-500/10 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-sm font-extrabold">
                        <Bluetooth className="w-4 h-4 text-sky-400 shrink-0" />
                        <span>
                          {language === 'bn'
                            ? 'Bluetooth দিয়ে পাশের ফোনে যোগ দিন'
                            : 'Join Nearby Phone via Bluetooth'}
                        </span>
                      </div>
                      <button
                        type="button"
                        data-testid="lan-bluetooth-scan-btn"
                        disabled={lan.bluetoothScanning}
                        onClick={handleScanBluetoothClick}
                        className="min-h-[40px] px-3.5 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5 disabled:opacity-60"
                      >
                        {lan.bluetoothScanning ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <RefreshCw className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {lan.bluetoothScanning
                            ? language === 'bn'
                              ? 'খোঁজা হচ্ছে…'
                              : 'Scanning…'
                            : language === 'bn'
                            ? 'পাশের ফোন খুঁজুন'
                            : 'Find Nearby Phones'}
                        </span>
                      </button>
                    </div>

                    {lan.bluetoothDevices.length === 0 ? (
                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        {language === 'bn'
                          ? 'বন্ধুকে আগে "Bluetooth হোস্ট চালু করুন" চাপতে বলুন, তারপর এখানে "পাশের ফোন খুঁজুন" চাপুন।'
                          : 'Ask your friend to start Bluetooth Host first, then tap Find Nearby Phones.'}
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {lan.bluetoothDevices.map((dev) => (
                          <div
                            key={dev.address}
                            className="p-3 rounded-xl border border-sky-500/35 bg-white dark:bg-[#10192B] flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <div className="text-sm font-bold text-slate-900 dark:text-white truncate flex items-center gap-2">
                                <span>{dev.name}</span>
                                {dev.bonded && (
                                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-500 font-semibold">
                                    Paired
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] font-mono text-slate-400 truncate">
                                {dev.address}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleConnectBluetoothClick(dev.address)}
                              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-extrabold text-xs shrink-0"
                            >
                              {language === 'bn' ? 'সংযুক্ত হন' : 'Connect'}
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Primary 4-Digit Room Code Entry */}
                <form
                  onSubmit={handleManualJoinSubmit}
                  data-testid="lan-join-manual-form"
                  className="p-4 rounded-xl border border-amber-500/40 bg-white dark:bg-[#10192B] space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <label
                        htmlFor={joinTargetInputId}
                        className="block text-sm font-extrabold text-slate-900 dark:text-white"
                      >
                        {language === 'bn'
                          ? '৪ সংখ্যার রুম কোড লিখুন'
                          : 'Enter 4-Digit Room Code'}
                      </label>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {language === 'bn'
                          ? 'বন্ধুর স্ক্রিনে দেখানো ৪ সংখ্যার কোডটি লিখুন এবং Join চাপুন।'
                          : 'Type the 4-digit code shown on the Host screen and click Join to connect instantly.'}
                      </p>
                    </div>
                    {/^\d*$/.test(joinTargetInput.trim()) && (
                      <span
                        className={`text-[11px] font-mono font-bold tabular-nums px-2 py-0.5 rounded-md ${
                          joinTargetInput.trim().length === 4
                            ? 'bg-emerald-500/15 text-emerald-500'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-400'
                        }`}
                      >
                        {joinTargetInput.trim().length}/4
                      </span>
                    )}
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <input
                      id={joinTargetInputId}
                      data-testid="lan-join-input"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      value={joinTargetInput}
                      onChange={(e) => {
                        setJoinTargetInput(e.target.value);
                        if (localError) setLocalError(null);
                      }}
                      placeholder={language === 'bn' ? 'যেমন: 4892' : 'e.g. 4892'}
                      className="flex-1 min-h-[50px] px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] text-lg font-mono font-bold tracking-[0.18em] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                    />
                    <button
                      type="submit"
                      data-testid="lan-join-submit-btn"
                      disabled={!joinTargetInput.trim() || lan.joinRequestStatus === 'sending'}
                      className="min-h-[50px] px-7 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 border-b-[3px] border-amber-700 text-slate-950 font-extrabold text-sm sm:text-base disabled:opacity-45 transition-all whitespace-nowrap inline-flex items-center justify-center gap-2"
                    >
                      {lan.joinRequestStatus === 'sending' && (
                        <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                      )}
                      <span>
                        {lan.joinRequestStatus === 'sending'
                          ? language === 'bn'
                            ? 'সংযুক্ত হচ্ছে…'
                            : 'Joining…'
                          : language === 'bn'
                          ? 'যোগ দিন (Join)'
                          : 'Join'}
                      </span>
                    </button>
                  </div>
                </form>

                {/* Auto-Discovered Nearby Rooms */}
                <div className="space-y-2.5 pt-1">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-extrabold flex items-center gap-2">
                      <Wifi className="w-4 h-4 text-emerald-500" />
                      <span>
                        {language === 'bn'
                          ? 'নিকটবর্তী সক্রিয় রুম'
                          : 'Nearby Active Rooms'}
                      </span>
                    </h3>
                    <button
                      type="button"
                      data-testid="lan-refresh-hosts-btn"
                      onClick={onRefreshHosts}
                      className="min-h-[36px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 hover:border-emerald-500"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>{language === 'bn' ? 'রিফ্রেশ' : 'Refresh'}</span>
                    </button>
                  </div>

                  <div data-testid="lan-discovered-hosts" className="space-y-2">
                    {lan.discoveredHosts.length === 0 ? (
                      <div className="p-3.5 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white/60 dark:bg-[#10192B] text-xs text-slate-500 dark:text-slate-400">
                        {language === 'bn'
                          ? 'এখনো কোনো রুম দেখা যাচ্ছে না—উপরে ৪ সংখ্যার কোড লিখে সরাসরি যোগ দিন।'
                          : 'No active rooms listed yet—type your friend’s 4-digit room code above to connect.'}
                      </div>
                    ) : (
                      lan.discoveredHosts.map((host) => {
                        const tc = TIME_CONTROLS[host.timeControlId] ?? TIME_CONTROLS['10m'];
                        return (
                          <div
                            key={host.code}
                            data-testid={`lan-host-card-${host.code}`}
                            className="p-3.5 rounded-xl border border-emerald-500/35 bg-white dark:bg-[#10192B] flex flex-wrap items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <div className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                                {host.hostName}
                              </div>
                              <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                                {language === 'bn' ? tc.labelBn : tc.labelEn} ·{' '}
                                {language === 'bn' ? 'কোড:' : 'Room:'}{' '}
                                <span className="font-mono font-bold text-emerald-500">
                                  {host.code}
                                </span>
                              </div>
                            </div>
                            <button
                              type="button"
                              data-testid={`lan-join-host-${host.code}`}
                              disabled={lan.joinRequestStatus === 'sending'}
                              onClick={() => handleJoinDiscoveredHost(host.code)}
                              className="min-h-[44px] px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs sm:text-sm inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
                            >
                              <UserPlus className="w-4 h-4 shrink-0" />
                              <span>{language === 'bn' ? 'যোগ দিন' : 'Join'}</span>
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Compatibility Footnote */}
      <div className="pt-1 text-[11px] text-slate-500 dark:text-slate-400 flex items-start gap-2">
        <Smartphone className="w-4 h-4 shrink-0 mt-0.5 text-emerald-500" />
        <p>
          {language === 'bn'
            ? 'দুই বন্ধু একই Wi-Fi বা মোবাইল হটস্পটে সংযুক্ত হয়ে একজন "রুম তৈরি করুন" চাপুন এবং অন্যজন ৪ সংখ্যার কোড লিখে "Join" চাপুন—কোনো ক্যামেরা বা QR কোডের প্রয়োজন নেই।'
            : 'Connect both devices to the same Wi-Fi or mobile hotspot. One player creates a room for a 4-digit code and the second types it and clicks Join—no camera or QR permissions required.'}
        </p>
      </div>

      {/* Host Confirmation Modal (if triggered via manual approval flow) */}
      <Modal
        open={lan.role === 'host' && Boolean(lan.pendingJoinRequest)}
        onClose={() => onRespondJoinRequest(false)}
        title={language === 'bn' ? 'ম্যাচে যোগ দেওয়ার অনুরোধ' : 'Incoming Match Request'}
        maxWidthClass="max-w-sm"
      >
        {lan.pendingJoinRequest && (
          <div data-testid="lan-host-confirm-modal" className="space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-center text-emerald-400 shrink-0">
                <UserPlus className="w-5 h-5" />
              </div>
              <div>
                <p className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                  {formatHostJoinConfirmationText(lan.pendingJoinRequest.playerName, language)}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {language === 'bn'
                    ? `হোস্ট: সাদা · ${lan.pendingJoinRequest.playerName}: কালো`
                    : `Host: White · ${lan.pendingJoinRequest.playerName}: Black`}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                data-testid="lan-decline-join-btn"
                onClick={() => onRespondJoinRequest(false)}
                className="min-h-[46px] px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-rose-500/10 hover:border-rose-500/50 hover:text-rose-400 text-sm font-bold transition-colors"
              >
                {language === 'bn' ? 'প্রত্যাখ্যান' : 'Decline'}
              </button>
              <button
                type="button"
                data-testid="lan-accept-join-btn"
                onClick={() => onRespondJoinRequest(true)}
                className="min-h-[46px] px-4 py-2.5 rounded-xl bg-[#81B64C] hover:bg-[#8EC457] border-b-[3px] border-[#4E7827] text-white text-sm font-extrabold transition-all"
              >
                {language === 'bn' ? 'গ্রহণ করুন' : 'Accept'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </section>
  );
};
