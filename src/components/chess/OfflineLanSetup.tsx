import React, { useEffect, useId, useRef, useState } from 'react';
import QRCode from 'qrcode';
import jsQR from 'jsqr';
import {
  Camera,
  CameraOff,
  Check,
  Copy,
  Download,
  ImageUp,
  Maximize2,
  QrCode,
  Radio,
  ScanLine,
  Smartphone,
  User,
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
  LAN_PROTOCOL_VERSION,
  MAX_LAN_DISPLAY_NAME_LENGTH,
  validateDisplayName,
  validateSignalCodeForMode,
  type LanSetupMode,
} from '../../lib/lan/lan-setup-helpers';

export interface OfflineLanSetupProps {
  lan: LanGameState;
  defaultDisplayName?: string;
  initialMode?: LanSetupMode;
  embedded?: boolean;
  onOpenModal?: () => void;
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
    en: 'WebRTC connection failed. Ensure both devices share the same Wi-Fi or hotspot.',
  },
  GAME_ALREADY_STARTED: {
    bn: 'খেলা ইতিমধ্যে শুরু হয়ে গেছে।',
    en: 'Game has already started.',
  },
};

export const OfflineLanSetup: React.FC<OfflineLanSetupProps> = ({
  lan,
  defaultDisplayName,
  initialMode = 'host',
  embedded = false,
  onOpenModal,
  onStartHost,
  onJoinOffer,
  onCompleteHost,
  onLeave,
}) => {
  const { language, t } = useApp();
  const baseId = useId();
  const displayNameId = `${baseId}-display-name`;
  const timeControlInputId = `${baseId}-time-control`;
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

  const [selectedMode, setSelectedMode] = useState<LanSetupMode>(initialMode);
  const [playerName, setPlayerName] = useState(initialName);
  const [colorPref, setColorPref] = useState<'w' | 'b' | 'random'>('random');
  const [timeControlId, setTimeControlId] = useState<TimeControlId>('10m');
  const [pasteInput, setPasteInput] = useState('');
  const [copied, setCopied] = useState(false);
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

  const activeMode: LanSetupMode =
    lan.role === 'host' ? 'host' : lan.role === 'guest' ? 'join' : selectedMode;

  const codeToDisplay = lan.role === 'host' ? lan.offerCode : lan.role === 'guest' ? lan.answerCode : '';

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

  // Bind MediaStream to <video> and run throttled requestAnimationFrame jsQR decode once mounted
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

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleStartHostClick = () => {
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

  const toneClasses = {
    neutral: 'border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-[#0B1220] text-slate-700 dark:text-slate-200',
    amber: 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300',
    emerald: 'border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
    rose: 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300',
  }[connMeta.tone];

  const currentStep =
    lan.status === 'playing'
      ? 4
      : lan.role === 'host' && lan.offerCode
      ? 3
      : lan.role === 'guest' && lan.answerCode
      ? 3
      : 1;

  const showCameraPanel =
    (activeMode === 'join' && !lan.role) || (lan.role === 'host' && lan.status === 'pairing');

  return (
    <section
      aria-label={language === 'bn' ? 'অফলাইন LAN ১ বনাম ১ সেটআপ' : 'Offline LAN 1v1 Setup'}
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
              <span>{t.play.lanBadge}</span>
            </div>
            <h2 className="text-lg font-bold mt-1">{t.play.modes.lan}</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{t.play.lanDesc}</p>
          </div>
        ) : (
          <p className="text-xs text-slate-500 dark:text-slate-400">{t.play.lanDesc}</p>
        )}

        <div className="flex items-center gap-2">
          {!embedded && onOpenModal && (
            <button
              type="button"
              data-testid="open-lan-modal-btn"
              onClick={onOpenModal}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-500/40 text-emerald-600 dark:text-emerald-400 text-xs font-semibold hover:bg-emerald-500/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span>{language === 'bn' ? 'মোডালে খুলুন' : 'Open Modal'}</span>
            </button>
          )}

          {lan.role && (
            <button
              type="button"
              onClick={() => {
                stopCamera();
                setPasteInput('');
                onLeave();
              }}
              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            >
              {language === 'bn' ? 'বাতিল / ফিরে যান' : 'Leave Setup'}
            </button>
          )}
        </div>
      </div>

      {/* Live WebRTC Connection State Monitor */}
      <div
        role="status"
        aria-live="polite"
        data-testid="lan-connection-state"
        className={`rounded-xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 ${toneClasses}`}
      >
        <div className="flex items-start gap-2.5 min-w-0">
          <Radio className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
              <span>{language === 'bn' ? 'WebRTC সংযোগ অবস্থা:' : 'WebRTC Connection:'}</span>
              <span>{language === 'bn' ? connMeta.bn : connMeta.en}</span>
              <code className="px-1.5 py-0.5 rounded bg-slate-950/10 dark:bg-slate-950/50 font-mono text-[11px] uppercase tracking-wide">
                {lan.connectionState}
              </code>
            </div>
            <p className="text-[11px] opacity-85 mt-0.5">
              {language === 'bn' ? connMeta.detailBn : connMeta.detailEn}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 text-[11px] font-mono shrink-0">
          {lan.role && (
            <span className="px-2 py-1 rounded-md border border-current/25 font-semibold uppercase">
              {lan.role === 'host'
                ? language === 'bn'
                  ? 'হোস্ট'
                  : 'Host'
                : language === 'bn'
                ? 'গেস্ট'
                : 'Joiner'}
            </span>
          )}
          <span className="px-2 py-1 rounded-md border border-current/20 opacity-85">
            v{LAN_PROTOCOL_VERSION} · P2P · iceServers: []
          </span>
        </div>
      </div>

      {/* Step Progress Track */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-semibold">
        {[
          { step: 1, bn: '১. মোড ও নাম', en: '1. Mode & Name' },
          { step: 2, bn: '২. গেস্ট স্ক্যান', en: '2. Guest Scan' },
          { step: 3, bn: '৩. হোস্ট স্ক্যান', en: '3. Host Scan' },
          { step: 4, bn: '৪. খেলা শুরু', en: '4. Play' },
        ].map((item) => (
          <div
            key={item.step}
            className={`px-2.5 py-2 rounded-lg text-center border ${
              currentStep >= item.step
                ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                : 'border-slate-200 dark:border-slate-800 text-slate-400'
            }`}
          >
            {language === 'bn' ? item.bn : item.en}
          </div>
        ))}
      </div>

      {!isWebRtcSupported() && (
        <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-xs text-rose-400">
          {language === 'bn' ? LAN_ERRORS.WEBRTC_UNSUPPORTED.bn : LAN_ERRORS.WEBRTC_UNSUPPORTED.en}
        </div>
      )}

      {activeErrorText && (
        <div
          id={errorAlertId}
          role="alert"
          className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-xs text-rose-400 font-medium"
        >
          {activeErrorText}
        </div>
      )}

      {/* Mode Selector ('Host' vs 'Join') & Display Name */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
        {/* Display Name Input */}
        <div className="lg:col-span-5">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <label
              htmlFor={displayNameId}
              className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300"
            >
              <User className="w-3.5 h-3.5 text-emerald-500" />
              <span>
                {language === 'bn'
                  ? 'ডিসপ্লে নাম (সর্বোচ্চ ২০ অক্ষর)'
                  : 'Display Name (max 20 characters)'}
              </span>
            </label>
            {!lan.role && (
              <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                {playerName.length}/{MAX_LAN_DISPLAY_NAME_LENGTH}
              </span>
            )}
          </div>
          {lan.role ? (
            <div className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] text-sm font-semibold flex items-center justify-between gap-2">
              <span>{lan.localName}</span>
              {lan.remoteName && lan.role === 'guest' && (
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {language === 'bn' ? `হোস্ট: ${lan.remoteName}` : `Host: ${lan.remoteName}`}
                </span>
              )}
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
                if ((localError === 'NAME_REQUIRED' || localError === 'NAME_INVALID') && e.target.value.trim()) {
                  const recheck = validateDisplayName(e.target.value);
                  if (recheck.valid) setLocalError(null);
                }
              }}
              placeholder={language === 'bn' ? 'আপনার নাম লিখুন…' : 'Enter your display name…'}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            />
          )}
        </div>

        {/* Host / Join Mode Toggle */}
        <div className="lg:col-span-7">
          <span className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
            {language === 'bn' ? 'সংযোগ মোড নির্বাচন করুন' : 'Select Connection Mode'}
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
              className={`inline-flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs sm:text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 disabled:cursor-default ${
                activeMode === 'host'
                  ? 'bg-emerald-500 text-slate-950 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-800/70'
              }`}
            >
              <QrCode className="w-4 h-4 shrink-0" />
              <span>{language === 'bn' ? 'হোস্ট (Host)' : 'Host'}</span>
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
              className={`inline-flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs sm:text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 disabled:cursor-default ${
                activeMode === 'join'
                  ? 'bg-amber-500 text-slate-950 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-800/70'
              }`}
            >
              <Users className="w-4 h-4 shrink-0" />
              <span>{language === 'bn' ? 'যোগ দিন (Join)' : 'Join'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Two-Column Setup Grid: Mode Configuration / QR Display + Camera Scanner */}
      <div
        id={modePanelId}
        role="tabpanel"
        aria-labelledby={activeMode === 'host' ? hostTabId : joinTabId}
        className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start"
      >
        {/* Left Column: Host Room Setup OR QR Code Display */}
        <div
          data-testid="lan-qr-display"
          className="p-4 sm:p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1220] space-y-4"
        >
          {!lan.role && activeMode === 'host' && (
            <>
              <div>
                <h3 className="text-sm font-bold">{t.play.hostOfflineGame}</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {language === 'bn'
                    ? 'আপনার ঘুঁটির রঙ ও সময়সীমা ঠিক করে অফার QR তৈরি করুন।'
                    : 'Choose your piece color and clock to generate an Offer QR code.'}
                </p>
              </div>

              <div className="space-y-1.5">
                <span className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  {language === 'bn' ? 'ঘুঁটির রঙ' : 'Piece Color'}
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['w', 'b', 'random'] as const).map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setColorPref(c)}
                      className={`py-2 rounded-lg text-xs font-semibold border transition-colors ${
                        colorPref === c
                          ? 'bg-emerald-500 text-slate-950 border-emerald-500'
                          : 'border-slate-300 dark:border-slate-700 hover:bg-slate-200/60 dark:hover:bg-slate-800'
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
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor={timeControlInputId}
                  className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400"
                >
                  {language === 'bn' ? 'সময় নিয়ন্ত্রণ' : 'Time Control'}
                </label>
                <select
                  id={timeControlInputId}
                  aria-label="Time control"
                  value={timeControlId}
                  onChange={(e) => setTimeControlId(e.target.value as TimeControlId)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#10192B] text-xs font-semibold"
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
                onClick={handleStartHostClick}
                className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
              >
                {language === 'bn' ? 'হোস্ট রুম ও QR কোড তৈরি করুন' : 'Create Host Room & QR Code'}
              </button>
            </>
          )}

          {!lan.role && activeMode === 'join' && (
            <div className="flex flex-col items-center justify-center text-center py-4 space-y-3">
              <div className="w-48 h-48 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-white/50 dark:bg-[#10192B] flex flex-col items-center justify-center p-4 gap-2 text-slate-500 dark:text-slate-400">
                <QrCode className="w-10 h-10 text-amber-500" />
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  {language === 'bn' ? 'আপনার উত্তর QR কোড' : 'Your Answer QR Display'}
                </span>
                <span className="text-[11px]">
                  {language === 'bn'
                    ? 'ডানপাশের স্ক্যানার দিয়ে হোস্টের QR স্ক্যান করলে এখানে আপনার উত্তর QR দেখা যাবে।'
                    : 'Scan or paste the Host Offer code on the right to generate your Answer QR here.'}
                </span>
              </div>
            </div>
          )}

          {lan.role && (
            <div className="flex flex-col items-center text-center gap-3">
              <div className="flex items-center gap-2 text-xs font-bold text-emerald-500">
                <QrCode className="w-4 h-4" />
                <span>
                  {lan.role === 'host'
                    ? language === 'bn'
                      ? 'ধাপ ২: গেস্টকে এই অফার QR স্ক্যান করতে বলুন'
                      : 'Step 2: Have Guest scan this Offer QR'
                    : language === 'bn'
                    ? 'ধাপ ৩: হোস্টকে আপনার উত্তর QR স্ক্যান করতে দিন'
                    : 'Step 3: Have Host scan this Answer QR'}
                </span>
              </div>

              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt="LAN Pairing QR Code"
                  className="w-52 h-52 sm:w-56 sm:h-56 rounded-xl bg-white p-2.5 border border-slate-200 shadow-sm"
                />
              ) : (
                <div className="w-52 h-52 sm:w-56 sm:h-56 rounded-xl bg-slate-200 dark:bg-slate-800 flex items-center justify-center text-xs text-slate-500 dark:text-slate-400">
                  {language === 'bn' ? 'QR কোড তৈরি হচ্ছে…' : 'Generating QR code…'}
                </div>
              )}

              {codeToDisplay && (
                <div className="w-full space-y-2 text-left">
                  <label
                    htmlFor={copyCodeId}
                    className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400"
                  >
                    {lan.role === 'host'
                      ? language === 'bn'
                        ? 'কপিযোগ্য অফার সংযোগ কোড (Offer Text)'
                        : 'Copyable Offer Connection Text'
                      : language === 'bn'
                      ? 'কপিযোগ্য উত্তর সংযোগ কোড (Answer Text)'
                      : 'Copyable Answer Connection Text'}
                  </label>
                  <textarea
                    id={copyCodeId}
                    data-testid="lan-connection-code-text"
                    readOnly
                    rows={2}
                    value={codeToDisplay}
                    onFocus={(e) => e.currentTarget.select()}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#10192B] text-[11px] font-mono text-slate-700 dark:text-slate-200 select-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      data-testid="lan-copy-code-btn"
                      onClick={() => void handleCopy(codeToDisplay)}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#10192B] text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                    >
                      {copied ? (
                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {copied
                          ? language === 'bn'
                            ? 'কপি হয়েছে'
                            : 'Copied'
                          : language === 'bn'
                          ? 'কোড কপি করুন'
                          : 'Copy Code'}
                      </span>
                    </button>
                    <button
                      type="button"
                      data-testid="lan-download-qr-btn"
                      disabled={!qrDataUrl}
                      onClick={handleDownloadQr}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#10192B] text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>{language === 'bn' ? 'QR সংরক্ষণ' : 'Save QR PNG'}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right Column: Camera Scanning Interface & Handshake Status */}
        <div
          data-testid="lan-camera-scanner"
          className="p-4 sm:p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1220] space-y-3.5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ScanLine className="w-4 h-4 text-amber-500" />
              <h3 className="text-sm font-bold">
                {language === 'bn' ? 'ক্যামেরা QR স্ক্যানার' : 'Camera QR Scanner'}
              </h3>
            </div>
            <span className="text-[11px] font-mono px-2 py-0.5 rounded border border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400">
              {cameraOpen
                ? language === 'bn'
                  ? 'ক্যামেরা চালু'
                  : 'Camera Live'
                : language === 'bn'
                ? 'অপেক্ষায়'
                : 'Standby'}
            </span>
          </div>

          {showCameraPanel ? (
            <>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lan.role === 'host'
                  ? language === 'bn'
                    ? 'গেস্টের উত্তর QR কোড স্ক্যান করুন অথবা নিচে কোড পেস্ট করে ম্যাচ শুরু করুন।'
                    : "Scan the Guest's Answer QR code or paste their code below to connect."
                  : language === 'bn'
                  ? 'হোস্টের অফার QR কোড ক্যামেরা দিয়ে স্ক্যান করুন অথবা নিচে কোড পেস্ট করুন।'
                  : "Scan the Host's Offer QR code with your camera or paste their code below."}
              </p>

              {/* Camera Viewport Frame */}
              <div className="relative rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-950 overflow-hidden min-h-[180px] flex flex-col items-center justify-center">
                {cameraOpen ? (
                  <>
                    <video
                      ref={videoRef}
                      className="w-full max-h-60 object-cover"
                      muted
                      playsInline
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-6 border-2 border-amber-400/70 rounded-lg"
                    />
                    <div className="absolute bottom-2 inset-x-2 flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-slate-950/80 text-[11px] text-white">
                      <span>
                        {language === 'bn'
                          ? 'ক্যামেরার ফ্রেমের ভেতর QR কোড ধরুন'
                          : 'Align QR code inside frame'}
                      </span>
                      <button
                        type="button"
                        onClick={stopCamera}
                        className="text-rose-400 font-bold hover:underline"
                      >
                        {t.play.cancel}
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="p-5 text-center space-y-2.5">
                    <Camera className="w-8 h-8 mx-auto text-slate-400" />
                    <p className="text-xs text-slate-300">
                      {cameraTarget === null &&
                        (language === 'bn'
                          ? 'QR স্ক্যান করতে ক্যামেরা চালু করুন'
                          : 'Start camera to scan peer QR code')}
                    </p>
                  </div>
                )}
                <canvas ref={canvasRef} className="hidden" />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  data-testid="lan-toggle-camera-btn"
                  onClick={() => {
                    if (cameraOpen) {
                      stopCamera();
                    } else if (lan.role === 'host') {
                      void startQrScanner('host_answer');
                    } else {
                      void startQrScanner('join_offer');
                    }
                  }}
                  className={`inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl font-bold text-xs sm:text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                    cameraOpen
                      ? 'border border-rose-500/50 bg-rose-500/15 text-rose-400 hover:bg-rose-500/25'
                      : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                  }`}
                >
                  {cameraOpen ? <CameraOff className="w-4 h-4 shrink-0" /> : <Camera className="w-4 h-4 shrink-0" />}
                  <span>
                    {cameraOpen
                      ? language === 'bn'
                        ? 'ক্যামেরা বন্ধ করুন'
                        : 'Stop Camera'
                      : lan.role === 'host'
                      ? language === 'bn'
                        ? 'গেস্টের QR স্ক্যান'
                        : 'Scan Answer QR'
                      : language === 'bn'
                      ? 'হোস্টের QR স্ক্যান'
                      : 'Scan Offer QR'}
                  </span>
                </button>

                <button
                  type="button"
                  data-testid="lan-upload-qr-btn"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#10192B] text-xs sm:text-sm font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                >
                  <ImageUp className="w-4 h-4 shrink-0 text-emerald-500" />
                  <span>{language === 'bn' ? 'QR ছবি আপলোড' : 'Scan QR Image'}</span>
                </button>
                <input
                  id={qrFileInputId}
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleQrImageUpload}
                  className="hidden"
                  aria-label={language === 'bn' ? 'QR ছবি নির্বাচন করুন' : 'Choose QR code image'}
                />
              </div>

              {/* Manual Connection Code Fallback */}
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
                <label
                  htmlFor={pasteCodeId}
                  className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400"
                >
                  {lan.role === 'host'
                    ? language === 'bn'
                      ? 'অথবা গেস্টের উত্তর কোড পেস্ট করুন'
                      : 'Or paste Guest Answer Code'
                    : language === 'bn'
                    ? 'অথবা হোস্টের সংযোগ কোড পেস্ট করুন'
                    : 'Or paste Host Offer Code'}
                </label>
                <textarea
                  id={pasteCodeId}
                  data-testid="lan-paste-code-input"
                  rows={2}
                  value={pasteInput}
                  onChange={(e) => {
                    setPasteInput(e.target.value);
                    if (localError === 'INVALID_CODE' || localError === 'WRONG_SIGNAL_TYPE') {
                      setLocalError(null);
                    }
                  }}
                  placeholder={
                    lan.role === 'host'
                      ? language === 'bn'
                        ? 'গেস্টের উত্তর কোড এখানে পেস্ট করুন…'
                        : 'Paste guest answer code here…'
                      : language === 'bn'
                      ? 'হোস্টের সংযোগ কোড এখানে পেস্ট করুন…'
                      : 'Paste host connection code here…'
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#10192B] text-xs font-mono focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                />
                <button
                  type="button"
                  data-testid="lan-submit-code-btn"
                  disabled={!pasteInput.trim()}
                  onClick={handleSubmitPastedCode}
                  className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs sm:text-sm disabled:opacity-40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                >
                  {lan.role === 'host'
                    ? language === 'bn'
                      ? 'সংযুক্ত করুন ও খেলা শুরু করুন'
                      : 'Connect & Start Match'
                    : language === 'bn'
                    ? 'কোড দিয়ে যোগ দিন'
                    : 'Join with Code'}
                </button>
              </div>
            </>
          ) : lan.role === 'guest' ? (
            <div className="space-y-3 text-xs text-slate-600 dark:text-slate-300">
              <div className="p-3.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-bold text-sm">
                {language === 'bn'
                  ? 'হোস্টের নিশ্চিতকরণের জন্য অপেক্ষা করা হচ্ছে…'
                  : 'Waiting for host to scan your Answer QR…'}
              </div>
              <p>
                {language === 'bn'
                  ? 'বাম পাশের উত্তর QR কোডটি হোস্টকে স্ক্যান করতে দিন (অথবা কোড কপি করে পাঠান)। হোস্ট গ্রহণ করলে স্বয়ংক্রিয়ভাবে দাবার বোর্ড চালু হবে।'
                  : 'Have the host scan your Answer QR on the left (or share the copied code). The chessboard opens automatically once pairing completes.'}
              </p>
            </div>
          ) : (
            <div className="space-y-3 text-xs text-slate-500 dark:text-slate-400">
              <div className="p-4 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white/50 dark:bg-[#10192B] space-y-2">
                <div className="font-bold text-slate-700 dark:text-slate-200">
                  {language === 'bn'
                    ? 'হোস্ট রুম তৈরির পর ক্যামেরা স্ক্যানার চালু হবে'
                    : 'Camera scanner unlocks after creating Host room'}
                </div>
                <p>
                  {language === 'bn'
                    ? 'প্রথমে বাম পাশে "হোস্ট রুম ও QR কোড তৈরি করুন" চাপুন। গেস্ট আপনার অফার QR স্ক্যান করলে এখানে আপনি গেস্টের উত্তর QR স্ক্যান করতে পারবেন।'
                    : 'First click "Create Host Room & QR Code" on the left. Once the guest scans your Offer QR, scan their Answer QR right here.'}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Compatibility Help */}
      <div className="pt-3 border-t border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 flex items-start gap-2">
        <Smartphone className="w-4 h-4 shrink-0 mt-0.5 text-emerald-500" />
        <div className="space-y-1">
          <p>
            {language === 'bn'
              ? 'সেরা ফলাফলের জন্য উভয় খেলোয়াড় অনলাইনে থাকা অবস্থায় অন্তত একবার Chess বাংলা খুলে/ইনস্টল করে তারপর একই Wi‑Fi বা মোবাইল হটস্পটে যুক্ত হোন।'
              : 'For best results, both players should install/open Chess বাংলা once while online, then connect to the same Wi-Fi or hotspot.'}
          </p>
          <p>
            {language === 'bn'
              ? 'কিছু ব্রাউজার বা ফোনে সরাসরি লোকাল সংযোগ সীমাবদ্ধ থাকতে পারে; সেক্ষেত্রে ইন্টারনেট থাকলে Online 1v1 ব্যবহার করুন।'
              : 'Some browsers or phone models restrict direct local connections. If that happens, use Online 1v1 when internet is available.'}
          </p>
        </div>
      </div>
    </section>
  );
};
