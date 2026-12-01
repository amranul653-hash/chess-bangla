import React, { useState } from 'react';
import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Handshake,
  Palette,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { TIME_CONTROLS } from '../../lib/chess/clock';
import { useApp } from '../../lib/i18n/useTranslation';
import type { BoardTheme, TimeControlId } from '../../types/chess';
import { Modal } from '../ui/Modal';

interface GameOptionsModalProps {
  open: boolean;
  onClose: () => void;
  canRestartOrChangeClock: boolean;
  timeControlId: TimeControlId;
  onSelectTimeControl: (tc: TimeControlId) => void;
  onNewGame: () => void;
  onFlipBoard: () => void;
  canOfferDraw: boolean;
  onOfferDraw: () => void;
  onBackToHub: () => void;
}

const BOARD_THEME_OPTIONS: {
  id: BoardTheme;
  labelBn: string;
  labelEn: string;
  descBn: string;
  descEn: string;
  light: string;
  dark: string;
}[] = [
  {
    id: 'classic',
    labelBn: 'কাঠ (Wood)',
    labelEn: 'Wood',
    descBn: 'ঐতিহ্যবাহী কাঠের বোর্ড',
    descEn: 'Classic maple & walnut',
    light: '#EDD8B6',
    dark: '#6A3C1D',
  },
  {
    id: 'emerald',
    labelBn: 'এমেরাল্ড (Emerald)',
    labelEn: 'Emerald',
    descBn: 'টুর্নামেন্ট সবুজ স্টাইল',
    descEn: 'Tournament green squares',
    light: '#EEEED2',
    dark: '#769656',
  },
  {
    id: 'midnight',
    labelBn: 'স্টিল (Steel)',
    labelEn: 'Steel',
    descBn: 'আধুনিক মেটালিক লুক',
    descEn: 'Modern metallic slate',
    light: '#E2E7EE',
    dark: '#5E6E82',
  },
];

export const GameOptionsModal: React.FC<GameOptionsModalProps> = ({
  open,
  onClose,
  canRestartOrChangeClock,
  timeControlId,
  onSelectTimeControl,
  onNewGame,
  onFlipBoard,
  canOfferDraw,
  onOfferDraw,
  onBackToHub,
}) => {
  const { t, language, settings, updateSettings } = useApp();
  const [howToExpanded, setHowToExpanded] = useState(false);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={language === 'bn' ? 'খেলার অপশন ও সেটিংস' : 'Game Options'}
      maxWidthClass="max-w-md"
    >
      <div data-testid="game-options-modal" className="space-y-4">
        {/* Theme Selector: Wood, Emerald, Steel */}
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs font-extrabold text-slate-700 dark:text-slate-200">
            <Palette className="w-4 h-4 text-[#81B64C]" />
            <span>{language === 'bn' ? 'বোর্ড থিম বেছে নিন' : 'Board Theme'}</span>
          </div>
          <div className="grid grid-cols-3 gap-2.5">
            {BOARD_THEME_OPTIONS.map((item) => {
              const active = settings.boardTheme === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-testid={`options-theme-${item.id}`}
                  onClick={() => updateSettings({ boardTheme: item.id })}
                  className={`p-2.5 rounded-xl border text-left transition-colors flex flex-col gap-2 ${
                    active
                      ? 'border-[#81B64C] bg-[#81B64C]/15 text-slate-900 dark:text-white'
                      : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] text-slate-700 dark:text-slate-300 hover:border-[#81B64C]/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <div className="grid grid-cols-2 w-8 h-8 rounded-md overflow-hidden border border-black/25 shrink-0">
                      <span style={{ backgroundColor: item.light }} />
                      <span style={{ backgroundColor: item.dark }} />
                      <span style={{ backgroundColor: item.dark }} />
                      <span style={{ backgroundColor: item.light }} />
                    </div>
                    {active && <Check className="w-4 h-4 text-[#81B64C] shrink-0" />}
                  </div>
                  <div>
                    <div className="text-xs font-extrabold leading-tight">
                      {language === 'bn' ? item.labelBn : item.labelEn}
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400 leading-tight mt-0.5">
                      {language === 'bn' ? item.descBn : item.descEn}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Board Quick Toggles */}
        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            data-testid="options-flip-board-btn"
            onClick={() => {
              onFlipBoard();
              onClose();
            }}
            className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold hover:border-[#81B64C]/60"
          >
            <RotateCcw className="w-3.5 h-3.5 shrink-0" />
            <span>{t.play.flipBoard}</span>
          </button>

          <button
            type="button"
            data-testid="options-sound-toggle-btn"
            onClick={() => updateSettings({ soundEnabled: !settings.soundEnabled })}
            className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border text-xs font-bold transition-colors ${
              settings.soundEnabled
                ? 'border-[#81B64C]/60 bg-[#81B64C]/12 text-[#4E7925] dark:text-[#9CE05A]'
                : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'
            }`}
          >
            {settings.soundEnabled ? (
              <Volume2 className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <VolumeX className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>
              {settings.soundEnabled
                ? language === 'bn'
                  ? 'শব্দ চালু'
                  : 'Sound On'
                : language === 'bn'
                ? 'শব্দ বন্ধ'
                : 'Muted'}
            </span>
          </button>

          <label className="flex items-center justify-between px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer">
            <span>{t.play.coordinates}</span>
            <input
              type="checkbox"
              checked={settings.showCoordinates}
              onChange={(e) => updateSettings({ showCoordinates: e.target.checked })}
              className="w-4 h-4 accent-[#81B64C]"
            />
          </label>

          <label className="flex items-center justify-between px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer">
            <span>{t.play.legalDots}</span>
            <input
              type="checkbox"
              checked={settings.showLegalDots}
              onChange={(e) => updateSettings({ showLegalDots: e.target.checked })}
              className="w-4 h-4 accent-[#81B64C]"
            />
          </label>
        </div>

        {/* Time Control & Restart (Local / Bot / Coach) */}
        {canRestartOrChangeClock && (
          <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                {language === 'bn' ? 'সময়সীমা ও নতুন ম্যাচ' : 'Time Control & Restart'}
              </span>
              <button
                type="button"
                data-testid="options-new-game-btn"
                onClick={() => {
                  onNewGame();
                  onClose();
                }}
                className="text-xs font-extrabold text-[#5C8B2F] dark:text-[#9CE05A] hover:underline"
              >
                {t.play.newGame}
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {Object.values(TIME_CONTROLS).map((tc) => (
                <button
                  key={tc.id}
                  type="button"
                  onClick={() => {
                    onSelectTimeControl(tc.id);
                    onClose();
                  }}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border whitespace-nowrap ${
                    timeControlId === tc.id
                      ? 'bg-[#81B64C]/20 border-[#81B64C]/60 text-[#4E7925] dark:text-[#9CE05A]'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {language === 'bn' ? tc.labelBn : tc.labelEn}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* How to Play Guide inside Options Menu */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
          <button
            type="button"
            data-testid="options-how-to-play-btn"
            aria-expanded={howToExpanded}
            onClick={() => setHowToExpanded((v) => !v)}
            className="w-full flex items-center justify-between px-3.5 py-2.5 bg-slate-50 dark:bg-[#0B1220] text-xs font-extrabold text-slate-800 dark:text-slate-100"
          >
            <span className="inline-flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-[#81B64C]" />
              <span>{t.play.howToPlayTitle}</span>
            </span>
            {howToExpanded ? (
              <ChevronUp className="w-4 h-4 text-slate-400" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-400" />
            )}
          </button>
          {howToExpanded && (
            <ul
              data-testid="options-how-to-play-guide"
              className="px-4 py-3 space-y-1.5 text-xs text-slate-600 dark:text-slate-300 list-disc pl-8 bg-white dark:bg-[#10192B]"
            >
              {t.play.howToPlayItems.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          )}
        </div>

        {/* Footer quick actions (Offer Draw / Play Hub) */}
        <div className="flex items-center gap-2 pt-1">
          {canOfferDraw && (
            <button
              type="button"
              data-testid="options-offer-draw-btn"
              onClick={() => {
                onClose();
                onOfferDraw();
              }}
              className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold hover:border-[#81B64C]/60"
            >
              <Handshake className="w-3.5 h-3.5 shrink-0" />
              <span>{t.play.offerDraw}</span>
            </button>
          )}
          <button
            type="button"
            data-testid="options-play-hub-btn"
            onClick={() => {
              onClose();
              onBackToHub();
            }}
            className="flex-1 py-2.5 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700"
          >
            {language === 'bn' ? 'মোড পরিবর্তন করুন' : 'Change Mode'}
          </button>
        </div>
      </div>
    </Modal>
  );
};
