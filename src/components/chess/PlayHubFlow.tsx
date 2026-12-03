import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Bot,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  FolderOpen,
  Gamepad2,
  Globe,
  Handshake,
  SlidersHorizontal,
  Sparkles,
  Trophy,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type { ComputerDifficulty, PlayerColor, TimeControlId } from '../../types/chess';
import { TIME_CONTROLS } from '../../lib/chess/clock';
import {
  formatCustomClockLabel,
  normalizeCustomClock,
  type CustomClockSpec,
} from '../../lib/chess/customTimeControl';
import { useApp } from '../../lib/i18n/useTranslation';

export type PlayHubLaunchMode = 'online' | 'lan' | 'computer' | 'coach' | 'local' | 'tournaments';

export interface PlayHubLaunchConfig {
  mode: PlayHubLaunchMode;
  timeControlId: TimeControlId;
  customClock: CustomClockSpec | null;
  botDifficulty: ComputerDifficulty;
  playerColor: PlayerColor;
}

interface PlayHubFlowProps {
  initialTimeControlId?: TimeControlId;
  initialCustomClock?: CustomClockSpec | null;
  savedGamesCount: number;
  onLaunchMode: (config: PlayHubLaunchConfig) => void;
  onOpenSavedGames: () => void;
}

const PRESET_TIME_OPTIONS: { id: TimeControlId; descBn: string; descEn: string }[] = [
  { id: '3m', descBn: 'ব্লিৎজ · দ্রুত', descEn: 'Blitz · Fast' },
  { id: '5m', descBn: 'ব্লিৎজ · জনপ্রিয়', descEn: 'Blitz · Classic' },
  { id: '10m', descBn: 'র‍্যাপিড · মানসম্মত', descEn: 'Rapid · Standard' },
  { id: '15_10', descBn: 'র‍্যাপিড · ইনক্রিমেন্ট', descEn: 'Rapid · +10s inc' },
  { id: 'unlimited', descBn: 'চিন্তাশীল অনুশীলন', descEn: 'Casual · No timer' },
];

export const PlayHubFlow: React.FC<PlayHubFlowProps> = ({
  initialTimeControlId = '10m',
  initialCustomClock = null,
  savedGamesCount,
  onLaunchMode,
  onOpenSavedGames,
}) => {
  const { language } = useApp();
  const [selectedPreset, setSelectedPreset] = useState<TimeControlId>(initialTimeControlId);
  const [useCustomTime, setUseCustomTime] = useState<boolean>(Boolean(initialCustomClock));
  const [customMinutes, setCustomMinutes] = useState<number>(initialCustomClock?.minutes ?? 7);
  const [customIncrementSec, setCustomIncrementSec] = useState<number>(
    initialCustomClock?.incrementSec ?? 5
  );
  const [timePickerOpen, setTimePickerOpen] = useState<boolean>(Boolean(initialCustomClock));
  const [botsDrawerOpen, setBotsDrawerOpen] = useState<boolean>(false);
  const [moreOptionsOpen, setMoreOptionsOpen] = useState<boolean>(true);
  const [botDifficulty, setBotDifficulty] = useState<ComputerDifficulty>('medium');
  const [playerColor, setPlayerColor] = useState<PlayerColor>('w');
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine !== false : true
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const normalizedCustom = normalizeCustomClock(customMinutes, customIncrementSec);
  const activeCustomClock = useCustomTime ? normalizedCustom : null;
  const timeSummaryLabel = useCustomTime
    ? formatCustomClockLabel(normalizedCustom, language)
    : language === 'bn'
    ? TIME_CONTROLS[selectedPreset].labelBn
    : TIME_CONTROLS[selectedPreset].labelEn;

  const launch = (mode: PlayHubLaunchMode) => {
    onLaunchMode({
      mode,
      timeControlId: selectedPreset,
      customClock: activeCustomClock,
      botDifficulty,
      playerColor,
    });
  };

  return (
    <div
      data-testid="play-hub-flow"
      className="max-w-[540px] mx-auto w-full rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1B1A18] p-4 sm:p-6 shadow-xl space-y-3"
    >
      {/* Top Header Bar matching New Game screen */}
      <div className="flex items-center justify-between gap-2 pb-1">
        <Link
          to="/"
          aria-label={language === 'bn' ? 'হোমে ফিরুন' : 'Back to Home'}
          className="inline-flex items-center justify-center w-10 h-10 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
        >
          <ArrowLeft className="w-5 h-5" />
        </Link>

        <h1 className="inline-flex items-center gap-2 text-lg sm:text-xl font-extrabold tracking-tight text-slate-900 dark:text-white">
          <Gamepad2 className="w-5 h-5 text-[#81B64C]" />
          <span>{language === 'bn' ? 'নতুন ম্যাচ' : 'New Game'}</span>
        </h1>

        <button
          type="button"
          onClick={onOpenSavedGames}
          data-testid="play-hub-saved-btn"
          title={language === 'bn' ? 'সংরক্ষিত খেলা' : 'Saved Games'}
          className="inline-flex items-center gap-1.5 px-2.5 h-10 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#262522] hover:border-[#81B64C]/60 text-xs font-bold text-slate-700 dark:text-slate-200 whitespace-nowrap tabular-nums"
        >
          <FolderOpen className="w-4 h-4 text-[#81B64C] shrink-0" />
          <span>{savedGamesCount}</span>
        </button>
      </div>

      {/* Step A: Time Control Selector Dropdown Row */}
      <section data-testid="play-step-a" className="space-y-2.5">
        <button
          type="button"
          data-testid="time-dropdown-toggle"
          aria-expanded={timePickerOpen}
          onClick={() => setTimePickerOpen((v) => !v)}
          className="w-full min-h-[54px] px-4 py-3 rounded-xl bg-slate-100 dark:bg-[#2B2926] hover:bg-slate-200/80 dark:hover:bg-[#33312D] border border-slate-200 dark:border-white/10 flex items-center justify-between gap-3 transition-colors"
        >
          <span className="w-5" aria-hidden="true" />
          <span className="inline-flex items-center gap-2.5 text-base font-extrabold text-slate-900 dark:text-white tabular-nums">
            <Clock className="w-5 h-5 text-[#81B64C] shrink-0" />
            <span>{timeSummaryLabel}</span>
          </span>
          {timePickerOpen ? (
            <ChevronUp className="w-5 h-5 text-slate-400 shrink-0" />
          ) : (
            <ChevronDown className="w-5 h-5 text-slate-400 shrink-0" />
          )}
        </button>

        {/* Expandable Time Control Picker */}
        {timePickerOpen && (
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#24221F] space-y-3">
            <div className="text-xs font-bold text-slate-500 dark:text-slate-300">
              {language === 'bn' ? 'সময়সীমা বেছে নিন (Step A)' : 'Choose Time Control (Step A)'}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {PRESET_TIME_OPTIONS.map((opt) => {
                const tc = TIME_CONTROLS[opt.id];
                const active = !useCustomTime && selectedPreset === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`time-control-${opt.id}`}
                    onClick={() => {
                      setUseCustomTime(false);
                      setSelectedPreset(opt.id);
                    }}
                    className={`p-2.5 min-h-[56px] rounded-xl border text-left transition-colors flex flex-col justify-between ${
                      active
                        ? 'border-[#81B64C] bg-[#81B64C]/15 text-slate-900 dark:text-white'
                        : 'border-slate-200 dark:border-white/10 bg-white dark:bg-[#1B1A18] hover:border-slate-400 dark:hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs sm:text-sm font-extrabold tabular-nums">
                        {language === 'bn' ? tc.labelBn : tc.labelEn}
                      </span>
                      {active && <Check className="w-3.5 h-3.5 text-[#81B64C] shrink-0" />}
                    </div>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400">
                      {language === 'bn' ? opt.descBn : opt.descEn}
                    </span>
                  </button>
                );
              })}

              <button
                type="button"
                data-testid="time-control-custom"
                onClick={() => setUseCustomTime(true)}
                className={`p-2.5 min-h-[56px] rounded-xl border text-left transition-colors flex flex-col justify-between ${
                  useCustomTime
                    ? 'border-[#81B64C] bg-[#81B64C]/15 text-slate-900 dark:text-white'
                    : 'border-slate-200 dark:border-white/10 bg-white dark:bg-[#1B1A18] hover:border-slate-400 dark:hover:border-white/25'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs sm:text-sm font-extrabold inline-flex items-center gap-1">
                    <SlidersHorizontal className="w-3.5 h-3.5 text-amber-400" />
                    <span>{language === 'bn' ? 'কাস্টম' : 'Custom'}</span>
                  </span>
                  {useCustomTime && <Check className="w-3.5 h-3.5 text-[#81B64C] shrink-0" />}
                </div>
                <span className="text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                  {useCustomTime
                    ? formatCustomClockLabel(normalizedCustom, language)
                    : language === 'bn'
                    ? 'মিনিট + ইনক্রিমেন্ট'
                    : 'Min + increment'}
                </span>
              </button>
            </div>

            {useCustomTime && (
              <div
                data-testid="custom-time-controls"
                className="p-3 rounded-xl border border-[#81B64C]/40 bg-white dark:bg-[#1B1A18] flex flex-wrap items-end gap-3"
              >
                <label className="space-y-1 text-xs font-semibold">
                  <span className="block text-slate-500 dark:text-slate-400">
                    {language === 'bn' ? 'মিনিট (১–৯০)' : 'Minutes (1–90)'}
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={90}
                    value={customMinutes}
                    data-testid="custom-minutes-input"
                    onChange={(e) => setCustomMinutes(Number(e.target.value) || 1)}
                    className="w-24 px-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#262522] font-mono font-bold text-sm tabular-nums"
                  />
                </label>
                <label className="space-y-1 text-xs font-semibold">
                  <span className="block text-slate-500 dark:text-slate-400">
                    {language === 'bn' ? 'ইনক্রিমেন্ট (সে.)' : 'Increment (sec)'}
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={60}
                    value={customIncrementSec}
                    data-testid="custom-increment-input"
                    onChange={(e) => setCustomIncrementSec(Number(e.target.value) || 0)}
                    className="w-24 px-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#262522] font-mono font-bold text-sm tabular-nums"
                  />
                </label>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Offline Quick 1v1 Banner when device has no internet */}
      {!isOnline && (
        <div
          data-testid="play-hub-offline-banner"
          className="p-3.5 rounded-xl border border-amber-500/45 bg-amber-500/10 space-y-2.5"
        >
          <div className="flex items-center gap-2 text-xs font-extrabold text-amber-600 dark:text-amber-300">
            <WifiOff className="w-4 h-4 shrink-0" />
            <span>
              {language === 'bn'
                ? 'অফলাইন মোড চালু — ইন্টারনেট ছাড়াই ১ বনাম ১ বা বটের সাথে খেলুন'
                : 'Offline Mode — Play 1v1 or vs Bot without internet'}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              data-testid="offline-quick-1v1-btn"
              onClick={() => launch('local')}
              className="w-full min-h-[46px] px-3 py-2 rounded-xl bg-[#81B64C] hover:bg-[#8EC457] border-b-[3px] border-[#4E7827] text-white font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all"
            >
              <Handshake className="w-4 h-4 shrink-0" />
              <span>
                {language === 'bn' ? 'অফলাইন ১ বনাম ১ (Pass & Play)' : 'Offline 1v1 (Pass & Play)'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => launch('computer')}
              className="w-full min-h-[46px] px-3 py-2 rounded-xl bg-slate-100 dark:bg-[#2B2926] hover:bg-slate-200/80 dark:hover:bg-[#35322E] border border-slate-300 dark:border-white/15 text-slate-900 dark:text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors"
            >
              <Bot className="w-4 h-4 text-sky-400 shrink-0" />
              <span>{language === 'bn' ? 'অফলাইন বট ম্যাচ' : 'Offline Bot Match'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Primary Signature Tactile 3D Green Start Game CTA */}
      <button
        type="button"
        data-testid="start-game-btn"
        onClick={() => launch(isOnline ? 'online' : 'local')}
        className="w-full min-h-[56px] px-6 py-3.5 rounded-xl bg-[#81B64C] hover:bg-[#8EC457] active:translate-y-[2px] border-b-[4px] border-[#4E7827] active:border-b-[2px] shadow-[0_6px_18px_rgba(0,0,0,0.3)] flex items-center justify-center text-white font-extrabold text-lg tracking-wide transition-all"
      >
        {!isOnline
          ? language === 'bn'
            ? 'অফলাইন ১ বনাম ১ শুরু করুন'
            : 'Start Offline 1v1'
          : language === 'bn'
          ? 'খেলা শুরু করুন'
          : 'Start Game'}
      </button>

      {/* Step B: Stacked Mode Options matching New Game visual layout */}
      <section data-testid="play-step-b" className="space-y-2.5 pt-1">
        {/* Tournaments */}
        <button
          type="button"
          data-testid="mode-launch-tournaments"
          onClick={() => launch('tournaments')}
          className="w-full min-h-[52px] px-4 py-3 rounded-xl bg-slate-100 dark:bg-[#2B2926] hover:bg-slate-200/80 dark:hover:bg-[#35322E] border border-slate-200 dark:border-white/10 flex items-center justify-center gap-3 text-[15px] font-bold text-slate-900 dark:text-white transition-colors"
        >
          <Trophy className="w-5 h-5 text-amber-400 shrink-0" />
          <span>{language === 'bn' ? 'টুর্নামেন্ট' : 'Tournaments'}</span>
        </button>

        {/* Online Match / Play a Friend (LIVE 1v1) */}
        <button
          type="button"
          data-testid="mode-launch-online"
          onClick={() => launch('online')}
          className="w-full min-h-[52px] px-4 py-3 rounded-xl bg-slate-100 dark:bg-[#2B2926] hover:bg-slate-200/80 dark:hover:bg-[#35322E] border border-slate-200 dark:border-white/10 flex items-center justify-center gap-3 text-[15px] font-bold text-slate-900 dark:text-white transition-colors"
        >
          <Globe className="w-5 h-5 text-cyan-400 shrink-0" />
          <span>
            {language === 'bn' ? 'বন্ধুর সাথে খেলুন (অনলাইন)' : 'Play a Friend'}
          </span>
        </button>

        {/* Play Bots (Expandable inline Easy/Med/Hard + Side) */}
        <div className="rounded-xl bg-slate-100 dark:bg-[#2B2926] border border-slate-200 dark:border-white/10 overflow-hidden">
          <button
            type="button"
            data-testid="play-bots-toggle"
            aria-expanded={botsDrawerOpen}
            onClick={() => setBotsDrawerOpen((v) => !v)}
            className="w-full min-h-[52px] px-4 py-3 hover:bg-slate-200/80 dark:hover:bg-[#35322E] flex items-center justify-center gap-3 text-[15px] font-bold text-slate-900 dark:text-white transition-colors"
          >
            <Bot className="w-5 h-5 text-sky-400 shrink-0" />
            <span>{language === 'bn' ? 'বটের সাথে খেলুন' : 'Play Bots'}</span>
          </button>

          {botsDrawerOpen && (
            <div className="px-4 pb-4 pt-2 border-t border-slate-200 dark:border-white/10 space-y-2.5 bg-slate-50 dark:bg-[#22201D]">
              <div className="grid grid-cols-3 gap-2">
                {(['easy', 'medium', 'hard'] as const).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    data-testid={`bot-diff-${lvl}`}
                    onClick={() => setBotDifficulty(lvl)}
                    className={`py-2 px-2 rounded-lg text-xs font-bold border transition-colors whitespace-nowrap ${
                      botDifficulty === lvl
                        ? 'bg-[#81B64C] text-white border-[#81B64C]'
                        : 'border-slate-300 dark:border-white/15 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {lvl === 'easy'
                      ? language === 'bn'
                        ? 'সহজ'
                        : 'Easy'
                      : lvl === 'medium'
                      ? language === 'bn'
                        ? 'মাঝারি'
                        : 'Medium'
                      : language === 'bn'
                      ? 'কঠিন'
                      : 'Hard'}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2">
                {(['w', 'b'] as const).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setPlayerColor(c)}
                    className={`py-2 px-2 rounded-lg text-xs font-bold border transition-colors whitespace-nowrap ${
                      playerColor === c
                        ? 'border-[#81B64C] bg-[#81B64C]/15 text-[#81B64C]'
                        : 'border-slate-300 dark:border-white/15 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {c === 'w'
                      ? language === 'bn'
                        ? 'সাদা গুটি'
                        : 'Play White'
                      : language === 'bn'
                      ? 'কালো গুটি'
                      : 'Play Black'}
                  </button>
                ))}
              </div>
              <button
                type="button"
                data-testid="mode-launch-computer"
                onClick={() => launch('computer')}
                className="w-full min-h-[44px] rounded-xl bg-[#81B64C] hover:bg-[#8EC457] border-b-[3px] border-[#4E7827] text-white font-extrabold text-sm transition-all"
              >
                {language === 'bn' ? 'বটের বিপক্ষে শুরু করুন' : 'Start Bot Match'}
              </button>
            </div>
          )}
        </div>

        {/* Play Coach (AI Tactical Review) */}
        <button
          type="button"
          data-testid="mode-launch-coach"
          onClick={() => launch('coach')}
          className="w-full min-h-[52px] px-4 py-3 rounded-xl bg-slate-100 dark:bg-[#2B2926] hover:bg-slate-200/80 dark:hover:bg-[#35322E] border border-slate-200 dark:border-white/10 flex items-center justify-center gap-3 text-[15px] font-bold text-slate-900 dark:text-white transition-colors"
        >
          <Sparkles className="w-5 h-5 text-amber-400 shrink-0" />
          <span>{language === 'bn' ? 'চেস কোচের সাথে খেলুন' : 'Play Coach'}</span>
        </button>

        {/* Centered Collapse/Expand Chevron Toggle (^ / v) */}
        <div className="flex justify-center py-0.5">
          <button
            type="button"
            data-testid="play-more-options-toggle"
            aria-expanded={moreOptionsOpen}
            aria-label={language === 'bn' ? 'আরও খেলার ধরন' : 'More play options'}
            onClick={() => setMoreOptionsOpen((v) => !v)}
            className="w-12 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
          >
            {moreOptionsOpen ? (
              <ChevronUp className="w-5 h-5" />
            ) : (
              <ChevronDown className="w-5 h-5" />
            )}
          </button>
        </div>

        {moreOptionsOpen && (
          <div className="space-y-2.5">
            {/* Offline LAN / Hotspot Match */}
            <button
              type="button"
              data-testid="mode-launch-lan"
              onClick={() => launch('lan')}
              className="w-full min-h-[52px] px-4 py-3 rounded-xl bg-slate-100 dark:bg-[#2B2926] hover:bg-slate-200/80 dark:hover:bg-[#35322E] border border-slate-200 dark:border-white/10 flex items-center justify-center gap-3 text-[14px] sm:text-[15px] font-bold text-slate-900 dark:text-white transition-colors"
            >
              <Wifi className="w-5 h-5 text-emerald-400 shrink-0" />
              <span>
                {language === 'bn'
                  ? 'অফলাইন ল্যান / হটস্পট (৪ সংখ্যার রুম কোড)'
                  : 'Offline LAN / Hotspot (4-Digit Room Code)'}
              </span>
            </button>

            {/* Custom Game (Opens Custom Time Picker & Options) */}
            <button
              type="button"
              data-testid="mode-launch-custom"
              onClick={() => {
                setUseCustomTime(true);
                setTimePickerOpen(true);
              }}
              className="w-full min-h-[52px] px-4 py-3 rounded-xl bg-slate-100 dark:bg-[#2B2926] hover:bg-slate-200/80 dark:hover:bg-[#35322E] border border-slate-200 dark:border-white/10 flex items-center justify-center gap-3 text-[15px] font-bold text-slate-900 dark:text-white transition-colors"
            >
              <SlidersHorizontal className="w-5 h-5 text-emerald-400 shrink-0" />
              <span>{language === 'bn' ? 'কাস্টম গেম' : 'Custom Game'}</span>
            </button>

            {/* Play in Person (Local 1v1 Pass & Play on same device) */}
            <button
              type="button"
              data-testid="mode-launch-local"
              onClick={() => launch('local')}
              className="w-full min-h-[52px] px-4 py-3 rounded-xl bg-slate-100 dark:bg-[#2B2926] hover:bg-slate-200/80 dark:hover:bg-[#35322E] border border-slate-200 dark:border-white/10 flex items-center justify-center gap-3 text-[14px] sm:text-[15px] font-bold text-slate-900 dark:text-white transition-colors"
            >
              <Handshake className="w-5 h-5 text-[#81B64C] shrink-0" />
              <span>
                {language === 'bn'
                  ? 'একই ডিভাইসে অফলাইন ১ বনাম ১ (Pass & Play)'
                  : 'Play in Person · Offline 1v1 (Pass & Play)'}
              </span>
            </button>

            {/* Quick Fallback Direct Launch vs Bot if user hasn't opened drawer */}
            {!botsDrawerOpen && (
              <button
                type="button"
                onClick={() => launch('computer')}
                className="w-full min-h-[44px] px-4 py-2 rounded-xl border border-dashed border-slate-300 dark:border-white/15 hover:border-[#81B64C] flex items-center justify-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
              >
                <Users className="w-4 h-4 text-[#81B64C] shrink-0" />
                <span>
                  {language === 'bn'
                    ? `দ্রুত ম্যাচ: মাঝারি বট (${timeSummaryLabel})`
                    : `Quick Launch vs Medium Bot (${timeSummaryLabel})`}
                </span>
              </button>
            )}
          </div>
        )}
      </section>
    </div>
  );
};
