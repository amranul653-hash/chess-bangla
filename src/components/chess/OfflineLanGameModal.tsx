import React, { useEffect } from 'react';
import { Wifi } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { OfflineLanSetup } from './OfflineLanSetup';
import type { LanGameState } from '../../hooks/useLanGame';
import type { TimeControlId } from '../../types/chess';
import { useApp } from '../../lib/i18n/useTranslation';
import type { LanSetupMode } from '../../lib/lan/lan-setup-helpers';

export interface OfflineLanGameModalProps {
  open: boolean;
  onClose: () => void;
  lan: LanGameState;
  defaultDisplayName?: string;
  initialMode?: LanSetupMode;
  onStartHost: (params: {
    playerName: string;
    colorPref: 'w' | 'b' | 'random';
    timeControlId: TimeControlId;
  }) => void;
  onJoinOffer: (offerCode: string, playerName: string) => void;
  onCompleteHost: (answerCode: string) => void;
  onLeave: () => void;
}

export const OfflineLanGameModal: React.FC<OfflineLanGameModalProps> = ({
  open,
  onClose,
  lan,
  defaultDisplayName,
  initialMode = 'host',
  onStartHost,
  onJoinOffer,
  onCompleteHost,
  onLeave,
}) => {
  const { language, t } = useApp();

  // Automatically close the pairing modal once the live LAN match starts
  useEffect(() => {
    if (open && lan.status === 'playing') {
      onClose();
    }
  }, [open, lan.status, onClose]);

  const titleText =
    language === 'bn'
      ? `অফলাইন LAN ১ বনাম ১ — ${t.play.modes.lan}`
      : `Offline LAN 1v1 — ${t.play.modes.lan}`;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={titleText}
      maxWidthClass="max-w-3xl"
    >
      <div data-testid="offline-lan-game-modal" className="space-y-3">
        <div
          data-testid="offline-lan-modal-header"
          className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold"
        >
          <div className="flex items-center gap-2 text-emerald-500">
            <Wifi className="w-4 h-4 shrink-0" />
            <span>{t.play.lanBadge}</span>
          </div>

          {lan.role && (
            <span className="px-2 py-0.5 rounded-md border border-emerald-500/30 bg-emerald-500/10 text-emerald-400 text-[11px] font-mono uppercase">
              {lan.role === 'host'
                ? language === 'bn'
                  ? 'হোস্ট মোড'
                  : 'Host Mode'
                : language === 'bn'
                ? 'জয়েন মোড'
                : 'Join Mode'}
            </span>
          )}
        </div>

        <OfflineLanSetup
          lan={lan}
          embedded
          initialMode={initialMode}
          defaultDisplayName={defaultDisplayName}
          onStartHost={onStartHost}
          onJoinOffer={onJoinOffer}
          onCompleteHost={onCompleteHost}
          onLeave={onLeave}
        />

        {lan.status === 'pairing' && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
            <span>
              {language === 'bn'
                ? 'ম্যাচ শুরু হওয়ার সাথে সাথে এই মোডাল স্বয়ংক্রিয়ভাবে বন্ধ হয়ে বোর্ড খুলবে।'
                : 'This modal closes automatically once pairing finishes and the board opens.'}
            </span>
            <button
              type="button"
              onClick={onClose}
              className="font-semibold text-emerald-500 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded px-1"
            >
              {language === 'bn' ? 'পেজে ফিরে দেখুন' : 'Minimize to Page'}
            </button>
          </div>
        )}
      </div>
    </Modal>
  );
};

