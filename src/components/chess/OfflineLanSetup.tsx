import React, { useEffect, useId, useRef, useState } from 'react';
import QRCode from 'qrcode';
import jsQR from 'jsqr';
import {
  Camera,
  CameraOff,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  ImageUp,
  Loader2,
  Maximize2,
  QrCode,
  Radio,
  RefreshCw,
  ScanLine,
  Smartphone,
  User,
  UserPlus,
  Users,
  Wifi,
} from 'lucide-react';
import type { TimeControlId } from '../../types/chess';
import { useApp } from '../../lib/i18n/useTranslation';
import type { LanGameState } from '../../hooks/useLanGame';
import { isWebRtcSupported } from '../../lib/lan/webrtc-peer';
import { TIME_CONTROLS } from '../../lib/chess/clock';
import {
  DEFAULT_LAN_QR_OPTIONS,
  getLanConnectionStateMeta,
  MAX_LAN_DISPLAY_NAME_LENGTH,
  validateDisplayName,
  validateSignalCodeForMode,
  type LanSetupMode,
} from '../../lib/lan/lan-setup-helpers';
import { formatHostJoinConfirmationText } from '../../lib/lan/localHostHelpers';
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
  onStartHost: (params: {
    playerName: string;
    colorPref: 'w' | 'b' | 'random';
    timeControlId: TimeControlId;
  }) => void;
  onJoinOffer: (offerCode: string, playerName: string) => void;
  onCompleteHost: (answerCode: string) => void;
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
  CAMERA_DENIED: {
    bn: 'ক্যামেরার অনুমতি বা ডিভাইস পাওয়া যায়নি। নিচে কোড পেস্ট করে সংযোগ করুন।',
    en: 'Camera permission or hardware unavailable. Paste the connection code below.',
  },
  QR_SCAN_FAILED: {
    bn: 'QR কোড পড়া যায়নি। আলো ঠিক রেখে আবার চেষ্টা করুন অথবা কোড পেস্ট করুন।',
    en: 'Could not read QR code. Adjust lighting or paste the connection code.',
  },
  INVALID_CODE: {
    bn: 'অকার্যকর সংযোগ কোড। সঠিক হোস্ট বা গেস্ট কোড দিন।',
    en: 'Invalid connection code. Please verify and try again.',
  },
  WRONG_SIGNAL_TYPE: {
    bn: 'ভুল ধরনের কোড দেওয়া হয়েছে। অনুগ্রহ করে সঠিক অফার বা উত্তর কোড দিন।',
    en: 'Wrong connection code type. Make sure you scanned or pasted the matching Offer or Answer code.',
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
    bn: 'সঠিক হোস্ট কোড বা লোকাল IP লিখুন (যেমন: 4821 অথবা 192.168.43.1)।',
    en: 'Enter a valid Host Code or local IP address (e.g. 4821 or 192.168.43.1).',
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
    bn: 'একাধিক সক্রিয় হোস্ট পাওয়া গেছে। তালিকা থেকে একটি বেছে নিন।',
    en: 'Multiple active hosts found. Pick one from the Nearby Hosts list.',
  },
  JOIN_DECLINED: {
    bn: 'হোস্ট আপনার যোগ দেওয়ার অনুরোধ প্রত্যাখ্যান করেছে।',
    en: 'Host declined your join request.',
  },
  HOST_CANCELLED: {
    bn: 'হোস্ট ম্যাচটি বাতিল করেছে।',
    en: 'The host cancelled the match.',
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
  onStartHost,
  onJoinOffer,
  onCompleteHost,
  onLeave,
}) => {
  const { language, t } = useApp();
  const baseId = useId();
  const displayNameId = `${baseId}-display-name`;
  const timeControlInputId = `${baseId}-time-control`;
  const joinTargetInputId = `${baseId}-join-target`;
  const copyCodeId = `${baseId}-copy-code`;
  const pasteCodeId = `${baseId}-paste-code`;
  const hostTabId = `${baseId}-tab-host`;
  const joinTabId = `${baseId}-tab-join`;
  const modePanelId = `${baseId}-mode-panel`;
  const errorAlertId = `${baseId}-error-alert`;
  const qrFileInputId = `${baseId}-qr-file`;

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
  const [qrFallbackOpen, setQrFallbackOpen] = useState<boolean>(
    () => lan.transportMode === 'webrtc_qr'
  );
  const [pasteInput, setPasteInput] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraTarget, setCameraTarget] = useState<'join_offer' | 'host_answer' | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const hostTabRef = useRef<HTMLButtonElement | null>(null);
  const joinTabRef = useRef<HTMLButtonElement | null>(null);
  const playerNameRef = useRef(playerName);
  playerNameRef.current = playerName;

  useEffect(() => {
    setTimeControlId(initialTimeControlId);
  }, [initialTimeControlId]);

  useEffect(() => {
    if (initialHostCode && !lan.role) {
      setSelectedMode('join');
      setJoinTargetInput(initialHostCode);
    }
  }, [initialHostCode, lan.role]);

  useEffect(() => {
    if (lan.transportMode === 'webrtc_qr') {
      setQrFallbackOpen(true);
    }
  }, [lan.transportMode]);

  const activeMode: LanSetupMode =
    lan.role === 'host' ? 'host' : lan.role === 'guest' ? 'join' : selectedMode;

  const codeToDisplay =
    lan.transportMode === 'webrtc_qr'
      ? lan.role === 'host'
        ? lan.offerCode
        : lan.role === 'guest'
        ? lan.answerCode
        : ''
      : '';

  const connMeta = getLanConnectionStateMeta(lan.connectionState);

  useEffect(() => {
    if (!codeToDisplay) {
      setQrDataUrl('');
      return;
    }
    let cancelled = false;
    QRCode.toDataURL(codeToDisplay, DEFAULT_LAN_QR_OPTIONS)
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [codeToDisplay]);

  const stopCamera = () => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraOpen(false);
    setCameraTarget(null);
  };

  useEffect(() => {
    return () => stopCamera();
  }, []);

  const handleModeSwitch = (mode: LanSetupMode) => {
    if (lan.role) return;
    stopCamera();
    setLocalError(null);
    setPasteInput('');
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
    stopCamera();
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
    setLocalError(null);
    onSendJoinRequest(joinTargetInput, cleaned);
  };

  const handleDetectedQrCode = (rawCode: string, target: 'join_offer' | 'host_answer') => {
    const expectedType = target === 'host_answer' ? 'answer' : 'offer';
    const check = validateSignalCodeForMode(rawCode, expectedType);
    if (!check.valid) {
      setLocalError(check.errorKey);
      return;
    }
    setLocalError(null);
    if (target === 'host_answer') {
      onCompleteHost(check.cleaned);
    } else {
      const cleanedName = validateDisplayName(playerNameRef.current).cleaned || 'Friend';
      onJoinOffer(check.cleaned, cleanedName);
    }
  };

  const handleDetectedRef = useRef(handleDetectedQrCode);
  handleDetectedRef.current = handleDetectedQrCode;

  useEffect(() => {
    if (!cameraOpen || !cameraTarget || !streamRef.current) return;
    const video = videoRef.current;
    const stream = streamRef.current;
    if (!video) return;

    let cancelled = false;
    let lastScanAt = 0;

    video.srcObject = stream;
    void video.play().catch(() => {
      if (!cancelled) {
        setLocalError('CAMERA_DENIED');
        stopCamera();
      }
    });

    const tick = (now: number) => {
      if (cancelled) return;
      if (now - lastScanAt >= 200) {
        lastScanAt = now;
        const canvas = canvasRef.current;
        if (canvas && video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (ctx) {
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const qr = jsQR(img.data, img.width, img.height);
            if (qr?.data) {
              const target = cameraTarget;
              stopCamera();
              handleDetectedRef.current(qr.data, target);
              return;
            }
          }
        }
      }
      rafRef.current = window.requestAnimationFrame(tick);
    };

    rafRef.current = window.requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [cameraOpen, cameraTarget]);

  const startQrScanner = async (target: 'join_offer' | 'host_answer') => {
    if (target === 'join_offer') {
      const cleaned = requireValidName();
      if (!cleaned) return;
    }

    setLocalError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setLocalError('CAMERA_DENIED');
      return;
    }
    try {
      stopCamera();
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setCameraTarget(target);
      setCameraOpen(true);
    } catch {
      setLocalError('CAMERA_DENIED');
      stopCamera();
    }
  };

  const handleQrImageUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    const target: 'join_offer' | 'host_answer' =
      lan.role === 'host' ? 'host_answer' : 'join_offer';

    if (target === 'join_offer') {
      const cleaned = requireValidName();
      if (!cleaned) return;
    }

    setLocalError(null);
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = canvasRef.current ?? document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          setLocalError('QR_SCAN_FAILED');
          return;
        }
        ctx.drawImage(img, 0, 0);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const qr = jsQR(imageData.data, imageData.width, imageData.height);
        if (!qr?.data) {
          setLocalError('QR_SCAN_FAILED');
          return;
        }
        handleDetectedQrCode(qr.data, target);
      };
      img.onerror = () => setLocalError('QR_SCAN_FAILED');
      img.src = typeof reader.result === 'string' ? reader.result : '';
    };
    reader.onerror = () => setLocalError('QR_SCAN_FAILED');
    reader.readAsDataURL(file);
  };

  const handleDownloadQr = () => {
    if (!qrDataUrl) return;
    const link = document.createElement('a');
    link.href = qrDataUrl;
    link.download = `chess-bangla-lan-${lan.role === 'host' ? 'offer' : 'answer'}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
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

  const handleStartQrHostClick = () => {
    const cleaned = requireValidName();
    if (!cleaned) return;
    stopCamera();
    onStartHost({ playerName: cleaned, colorPref, timeControlId });
  };

  const handleSubmitPastedCode = () => {
    const expectedType = lan.role === 'host' ? 'answer' : 'offer';
    if (expectedType === 'offer') {
      const cleaned = requireValidName();
      if (!cleaned) return;
    }
    const check = validateSignalCodeForMode(pasteInput, expectedType);
    if (!check.valid) {
      setLocalError(check.errorKey);
      return;
    }
    setLocalError(null);
    if (lan.role === 'host') {
      onCompleteHost(check.cleaned);
    } else {
      const cleanedName = validateDisplayName(playerName).cleaned || 'Friend';
      onJoinOffer(check.cleaned, cleanedName);
    }
  };

  const activeErrorKey = localError || lan.errorCode;
  const activeErrorText =
    activeErrorKey && LAN_ERRORS[activeErrorKey]
      ? language === 'bn'
        ? LAN_ERRORS[activeErrorKey].bn
        : LAN_ERRORS[activeErrorKey].en
      : activeErrorKey;

  const isLocalWsHosting =
    lan.transportMode === 'local_ws' && lan.role === 'host' && lan.status === 'pairing';
  const isLocalWsWaitingApproval =
    lan.transportMode === 'local_ws' &&
    lan.role === 'guest' &&
    lan.joinRequestStatus === 'waiting_approval';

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
              <span>{language === 'bn' ? 'লোকাল Wi-Fi / হটস্পট মাল্টিপ্লেয়ার' : 'Local Wi-Fi / Hotspot Multiplayer'}</span>
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold mt-1">
              {language === 'bn' ? 'হোস্ট তৈরি ও যোগ দিন (Host & Join)' : 'Host & Join Local Match'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {language === 'bn'
                ? 'একই হটস্পট বা Wi-Fi নেটওয়ার্কে এক ট্যাপেই বন্ধুর সাথে ৩ডি দাবার বোর্ডে খেলুন।'
                : 'Connect two devices on the same hotspot or Wi-Fi network and launch straight onto the 3D board.'}
            </p>
          </div>
        ) : (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {language === 'bn'
              ? 'একই হটস্পট বা Wi-Fi নেটওয়ার্কে হোস্ট তৈরি করে বন্ধুকে যোগ দিন।'
              : 'Create a host match on your hotspot/Wi-Fi and accept incoming friends in one tap.'}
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
              onClick={() => {
                stopCamera();
                setPasteInput('');
                onLeave();
              }}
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
                  : 'Joiner (Black)'}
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
              <span>{language === 'bn' ? 'হোস্ট তৈরি করুন' : 'Create Host Game'}</span>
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
              <span>{language === 'bn' ? 'হোস্টে যোগ দিন' : 'Join Host'}</span>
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
            {!lan.role && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-extrabold">
                      {language === 'bn' ? 'হটস্পট / Wi-Fi হোস্ট ম্যাচ তৈরি করুন' : 'Host a Local Hotspot / Wi-Fi Match'}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {language === 'bn'
                        ? 'হোস্ট সাদা গুটি এবং যোগদানকারী বন্ধু কালো গুটি নিয়ে খেলবেন।'
                        : 'You play White as Host, and your joining friend plays Black.'}
                    </p>
                  </div>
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
                    <span>
                      {language === 'bn' ? 'হোস্ট গেম তৈরি করুন' : 'Create Host Game'}
                    </span>
                  </button>
                </div>
              </div>
            )}

            {isLocalWsHosting && (
              <div data-testid="lan-hosting-status" className="space-y-4">
                <div className="p-4 rounded-xl border border-emerald-500/40 bg-emerald-500/10 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-emerald-500/20 flex items-center justify-center text-emerald-400 shrink-0">
                      <Loader2 className="w-5 h-5 animate-spin" />
                    </div>
                    <div>
                      <div className="text-base font-extrabold text-emerald-600 dark:text-emerald-300">
                        {language === 'bn' ? 'হোস্ট ম্যাচ চলছে...' : 'Hosting Match...'}
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                        {language === 'bn'
                          ? 'একই Wi-Fi বা হটস্পটে বন্ধুর যোগ দেওয়ার অনুরোধের অপেক্ষায়।'
                          : 'Waiting for incoming local connections on your Wi-Fi or hotspot.'}
                      </p>
                    </div>
                  </div>

                  {lan.hostingCode && (
                    <div className="flex items-center gap-2">
                      <div className="px-3.5 py-2 rounded-xl bg-white dark:bg-[#10192B] border border-emerald-500/40 text-center">
                        <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                          {language === 'bn' ? 'হোস্ট কোড' : 'Host Code'}
                        </div>
                        <div
                          data-testid="lan-host-code-value"
                          className="text-lg font-mono font-extrabold tracking-widest text-slate-900 dark:text-white tabular-nums"
                        >
                          {lan.hostingCode}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleCopy(lan.hostingCode!, 'host-code')}
                        className="min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#10192B] text-xs font-bold inline-flex items-center gap-1.5 hover:border-emerald-500"
                      >
                        {copiedKey === 'host-code' ? (
                          <Check className="w-4 h-4 text-emerald-500" />
                        ) : (
                          <Copy className="w-4 h-4" />
                        )}
                        <span>{copiedKey === 'host-code' ? (language === 'bn' ? 'কপি' : 'Copied') : (language === 'bn' ? 'কপি' : 'Copy')}</span>
                      </button>
                    </div>
                  )}
                </div>

                {(lan.localIps.length > 0 || primaryHostUrl) && (
                  <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10192B] flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
                        {language === 'bn' ? 'লোকাল Wi-Fi / হটস্পট ঠিকানা' : 'Local Wi-Fi / Hotspot Address'}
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
            {isLocalWsWaitingApproval ? (
              <div
                data-testid="lan-waiting-approval"
                className="p-5 rounded-xl border border-amber-500/40 bg-amber-500/10 flex flex-wrap items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3">
                  <Loader2 className="w-6 h-6 text-amber-400 animate-spin shrink-0" />
                  <div>
                    <div className="text-base font-extrabold text-amber-600 dark:text-amber-300">
                      {language === 'bn'
                        ? 'হোস্টের অনুমতির অপেক্ষা করা হচ্ছে…'
                        : 'Waiting for Host approval…'}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                      {language === 'bn'
                        ? `${lan.remoteName || 'হোস্ট'} Accept চাপলেই বোর্ড চালু হয়ে যাবে।`
                        : `The 3D chessboard starts automatically as soon as ${lan.remoteName || 'the Host'} clicks Accept.`}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onLeave}
                  className="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold"
                >
                  {language === 'bn' ? 'অনুরোধ বাতিল' : 'Cancel Request'}
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Auto-Discovered Nearby Hosts */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-extrabold flex items-center gap-2">
                      <Wifi className="w-4 h-4 text-emerald-500" />
                      <span>
                        {language === 'bn'
                          ? 'নিকটবর্তী সক্রিয় হোস্ট (অটো-ডিসকভার)'
                          : 'Nearby Active Hosts (Auto-Discovered)'}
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
                      <div className="p-4 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white/60 dark:bg-[#10192B] text-xs text-slate-500 dark:text-slate-400">
                        {language === 'bn'
                          ? 'এখনো কোনো হোস্ট পাওয়া যায়নি। বন্ধুকে "হোস্ট গেম তৈরি করুন" চাপতে বলুন অথবা নিচে হোস্ট কোড / IP লিখুন।'
                          : 'No nearby hosts discovered yet. Have your friend tap "Create Host Game", or enter their Host Code / local IP below.'}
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
                                {language === 'bn' ? 'কোড:' : 'Code:'}{' '}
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
                              <span>{language === 'bn' ? 'যোগ দিন' : 'Join Host'}</span>
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* Manual Host Code or Local IP Entry */}
                <form
                  onSubmit={handleManualJoinSubmit}
                  data-testid="lan-join-manual-form"
                  className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2"
                >
                  <label
                    htmlFor={joinTargetInputId}
                    className="block text-xs font-semibold text-slate-600 dark:text-slate-300"
                  >
                    {language === 'bn'
                      ? 'হোস্ট কোড বা লোকাল IP দিয়ে যোগ দিন'
                      : 'Or join by Host Code or Local IP'}
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      id={joinTargetInputId}
                      data-testid="lan-join-input"
                      type="text"
                      value={joinTargetInput}
                      onChange={(e) => {
                        setJoinTargetInput(e.target.value);
                        if (localError) setLocalError(null);
                      }}
                      placeholder={
                        language === 'bn'
                          ? 'হোস্ট কোড (4821) বা IP (192.168.43.1)'
                          : 'Host Code (4821) or IP (192.168.43.1)'
                      }
                      className="flex-1 min-h-[46px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#10192B] text-sm font-mono focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                    />
                    <button
                      type="submit"
                      data-testid="lan-join-submit-btn"
                      disabled={!joinTargetInput.trim() || lan.joinRequestStatus === 'sending'}
                      className="min-h-[46px] px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-sm disabled:opacity-45 transition-colors whitespace-nowrap"
                    >
                      {lan.joinRequestStatus === 'sending'
                        ? language === 'bn'
                          ? 'পাঠানো হচ্ছে…'
                          : 'Sending…'
                        : language === 'bn'
                        ? 'যোগ দিন'
                        : 'Join Host'}
                    </button>
                  </div>
                </form>
              </div>
            )}
          </>
        )}
      </div>

      {/* Collapsible Peer-to-Peer WebRTC QR Fallback (for air-gapped offline without server) */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10192B] overflow-hidden">
        <button
          type="button"
          aria-expanded={qrFallbackOpen}
          data-testid="lan-qr-fallback-toggle"
          onClick={() => setQrFallbackOpen((v) => !v)}
          className="w-full min-h-[46px] px-4 py-3 flex items-center justify-between gap-2 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60"
        >
          <span className="inline-flex items-center gap-2">
            <QrCode className="w-4 h-4 text-emerald-500 shrink-0" />
            <span>
              {language === 'bn'
                ? 'অফলাইন পিয়ার-টু-পিয়ার QR কোড পদ্ধতি (সার্ভার ছাড়া)'
                : 'Peer-to-Peer QR Code Mode (Air-gapped Fallback)'}
            </span>
          </span>
          {qrFallbackOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>

        {qrFallbackOpen && (
          <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-4">
            <div
              role="status"
              data-testid="lan-connection-state"
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1220] px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2"
            >
              <span className="font-semibold">
                {language === 'bn' ? connMeta.bn : connMeta.en} ({lan.connectionState})
              </span>
              {!isWebRtcSupported() && (
                <span className="text-rose-400">
                  {language === 'bn'
                    ? LAN_ERRORS.WEBRTC_UNSUPPORTED.bn
                    : LAN_ERRORS.WEBRTC_UNSUPPORTED.en}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
              {/* Left: Host Offer / Guest Answer QR */}
              <div
                data-testid="lan-qr-display"
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1220] space-y-3"
              >
                {!lan.role && (
                  <>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(['w', 'b', 'random'] as const).map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setColorPref(c)}
                          className={`py-2 rounded-lg text-xs font-semibold border ${
                            colorPref === c
                              ? 'bg-emerald-500 text-slate-950 border-emerald-500'
                              : 'border-slate-300 dark:border-slate-700'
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
                      onClick={handleStartQrHostClick}
                      className="w-full min-h-[44px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs sm:text-sm"
                    >
                      {language === 'bn' ? 'QR হোস্ট রুম তৈরি করুন' : 'Generate Offer QR Code'}
                    </button>
                  </>
                )}

                {lan.transportMode === 'webrtc_qr' && lan.role && (
                  <div className="flex flex-col items-center text-center gap-3">
                    {qrDataUrl ? (
                      <img
                        src={qrDataUrl}
                        alt="LAN Pairing QR Code"
                        className="w-48 h-48 rounded-xl bg-white p-2 border border-slate-200"
                      />
                    ) : (
                      <div className="w-48 h-48 rounded-xl bg-slate-200 dark:bg-slate-800 flex items-center justify-center text-xs text-slate-500">
                        {language === 'bn' ? 'QR কোড তৈরি হচ্ছে…' : 'Generating QR…'}
                      </div>
                    )}

                    {codeToDisplay && (
                      <div className="w-full space-y-2 text-left">
                        <textarea
                          id={copyCodeId}
                          data-testid="lan-connection-code-text"
                          readOnly
                          rows={2}
                          value={codeToDisplay}
                          onFocus={(e) => e.currentTarget.select()}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#10192B] text-[11px] font-mono"
                        />
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            data-testid="lan-copy-code-btn"
                            onClick={() => void handleCopy(codeToDisplay, 'qr-code')}
                            className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                          >
                            {copiedKey === 'qr-code' ? (
                              <Check className="w-3.5 h-3.5 text-emerald-500" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                            <span>{language === 'bn' ? 'কপি' : 'Copy'}</span>
                          </button>
                          <button
                            type="button"
                            data-testid="lan-download-qr-btn"
                            disabled={!qrDataUrl}
                            onClick={handleDownloadQr}
                            className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold disabled:opacity-40"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>{language === 'bn' ? 'সংরক্ষণ' : 'Save PNG'}</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Right: Camera Scanner & Paste Code */}
              <div
                data-testid="lan-camera-scanner"
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1220] space-y-3"
              >
                <div className="flex items-center gap-2 text-xs font-bold">
                  <ScanLine className="w-4 h-4 text-amber-500" />
                  <span>{language === 'bn' ? 'QR স্ক্যান / কোড পেস্ট' : 'QR Scanner / Paste Code'}</span>
                </div>

                {cameraOpen && (
                  <div className="relative rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-950 overflow-hidden">
                    <video ref={videoRef} className="w-full max-h-48 object-cover" muted playsInline />
                  </div>
                )}
                <canvas ref={canvasRef} className="hidden" />

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    data-testid="lan-toggle-camera-btn"
                    onClick={() => {
                      if (cameraOpen) stopCamera();
                      else if (lan.role === 'host') void startQrScanner('host_answer');
                      else void startQrScanner('join_offer');
                    }}
                    className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs"
                  >
                    {cameraOpen ? <CameraOff className="w-4 h-4" /> : <Camera className="w-4 h-4" />}
                    <span>
                      {cameraOpen
                        ? language === 'bn'
                          ? 'বন্ধ করুন'
                          : 'Stop'
                        : language === 'bn'
                        ? 'ক্যামেরা'
                        : 'Camera'}
                    </span>
                  </button>
                  <button
                    type="button"
                    data-testid="lan-upload-qr-btn"
                    onClick={() => fileInputRef.current?.click()}
                    className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                  >
                    <ImageUp className="w-4 h-4 text-emerald-500" />
                    <span>{language === 'bn' ? 'ছবি আপলোড' : 'QR Image'}</span>
                  </button>
                  <input
                    id={qrFileInputId}
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleQrImageUpload}
                    className="hidden"
                  />
                </div>

                <textarea
                  id={pasteCodeId}
                  data-testid="lan-paste-code-input"
                  rows={2}
                  value={pasteInput}
                  onChange={(e) => setPasteInput(e.target.value)}
                  placeholder={
                    lan.role === 'host'
                      ? language === 'bn'
                        ? 'গেস্টের উত্তর কোড পেস্ট করুন…'
                        : 'Paste guest answer code…'
                      : language === 'bn'
                      ? 'হোস্টের অফার কোড পেস্ট করুন…'
                      : 'Paste host offer code…'
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#10192B] text-xs font-mono"
                />
                <button
                  type="button"
                  data-testid="lan-submit-code-btn"
                  disabled={!pasteInput.trim()}
                  onClick={handleSubmitPastedCode}
                  className="w-full min-h-[42px] rounded-xl bg-emerald-500 text-slate-950 font-bold text-xs disabled:opacity-40"
                >
                  {lan.role === 'host'
                    ? language === 'bn'
                      ? 'সংযুক্ত করুন'
                      : 'Connect & Start'
                    : language === 'bn'
                    ? 'কোড দিয়ে যোগ দিন'
                    : 'Join with QR Code'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Compatibility Footnote */}
      <div className="pt-2 text-[11px] text-slate-500 dark:text-slate-400 flex items-start gap-2">
        <Smartphone className="w-4 h-4 shrink-0 mt-0.5 text-emerald-500" />
        <p>
          {language === 'bn'
            ? 'দুই বন্ধু একই Wi-Fi বা মোবাইল হটস্পটে সংযুক্ত হয়ে একজন "হোস্ট তৈরি করুন" এবং অন্যজন "হোস্টে যোগ দিন" চাপুন। হোস্ট Accept চাপলেই সাথে সাথে ৩ডি বোর্ডে খেলা শুরু হবে।'
            : 'Connect both devices to the same Wi-Fi or mobile hotspot. One player creates a host match and the friend taps Join Host—the 3D board starts immediately on Accept.'}
        </p>
      </div>

      {/* Host Confirmation Modal when a Joining Player Requests to Join */}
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
