import React, { useState } from 'react';
import { Crown, Lightbulb, Lock, SearchCheck, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useApp } from '../../lib/i18n/useTranslation';
import { canPlanUseChessCoach } from '../../lib/chess/entitlements';
import { answerCoachQuestion } from '../../lib/chess/offlineCoach';
import type { MoveRecord, PlayerColor } from '../../types/chess';

interface LiveCoachTacticalPanelProps {
  fen: string;
  moves: MoveRecord[];
  playerColor: PlayerColor;
  isGameOver: boolean;
  onRequestHint: () => void;
  onOpenFullReview?: () => void;
}

export const LiveCoachTacticalPanel: React.FC<LiveCoachTacticalPanelProps> = ({
  fen,
  moves,
  playerColor,
  isGameOver,
  onRequestHint,
  onOpenFullReview,
}) => {
  const { language, effectivePlan, setCoachOpen } = useApp();
  const coachUnlocked = canPlanUseChessCoach(effectivePlan);
  const [advice, setAdvice] = useState<string | null>(null);
  const [adviceMoveCount, setAdviceMoveCount] = useState<number>(-1);

  const handleAnalyzePosition = () => {
    if (!coachUnlocked) {
      setCoachOpen(true);
      return;
    }
    const posSummary = answerCoachQuestion(
      language === 'bn' ? 'বর্তমান পজিশন কেমন?' : 'How is the current position?',
      { fen, movesCount: moves.length, playerColor, isLiveBoard: true },
      language
    );
    const threatSummary = answerCoachQuestion(
      language === 'bn' ? 'আমার কোন গুটি বিপদে আছে?' : 'Which piece is in danger?',
      { fen, movesCount: moves.length, playerColor, isLiveBoard: true },
      language
    );
    setAdvice(`${posSummary}\n${threatSummary}`.replace(/\*\*|\*/g, ''));
    setAdviceMoveCount(moves.length);
  };

  return (
    <div
      data-testid="live-coach-tactical-panel"
      className="p-4 rounded-2xl border border-amber-500/35 bg-white dark:bg-[#10192B] space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
          <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
            {language === 'bn' ? 'লাইভ কোচ আরিফ (প্রো ও মাস্টার)' : 'Live Coach Arif · Pro & Master'}
          </h3>
        </div>
        <span className="text-[11px] font-semibold text-amber-400 tabular-nums">
          {language === 'bn' ? `চাল: ${moves.length}` : `Moves: ${moves.length}`}
        </span>
      </div>

      {!coachUnlocked ? (
        <div className="space-y-3">
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {language === 'bn'
              ? 'কোচ আরিফের লাইভ বোর্ড বিশ্লেষণ, হুমকি সতর্কতা ও কথোপকথন প্রো বা মাস্টার প্ল্যানে আনলক হবে।'
              : 'Coach Arif live board analysis and chess chat are included in Pro and Master plans.'}
          </p>
          <Link
            to="/premium"
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-extrabold text-xs transition-colors whitespace-nowrap"
          >
            <Crown className="w-3.5 h-3.5 shrink-0" />
            <span>{language === 'bn' ? 'প্রো / মাস্টার নিন' : 'Upgrade to Pro / Master'}</span>
          </Link>
        </div>
      ) : (
        <>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
            {advice
              ? advice
              : language === 'bn'
              ? 'যেকোনো চালে বোর্ডের হুমকি, ম্যাটেরিয়াল ও সেরা পরিকল্পনা সরাসরি অফলাইনে বিশ্লেষণ করুন।'
              : 'Analyze threats, material balance, and tactical plans directly offline using chess.js.'}
          </p>

          {advice && adviceMoveCount !== moves.length && (
            <div className="text-[11px] text-slate-400">
              {language === 'bn'
                ? 'বোর্ডে নতুন চাল হয়েছে — নতুন অবস্থানের বিশ্লেষণ পেতে আবার ক্লিক করুন।'
                : 'Position updated — click below for fresh analysis.'}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="coach-analyze-position-btn"
              onClick={handleAnalyzePosition}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition-colors whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>
                {language === 'bn' ? 'অবস্থান বিশ্লেষণ করুন' : 'Analyze Position'}
              </span>
            </button>

            <button
              type="button"
              data-testid="coach-hint-btn"
              disabled={isGameOver}
              onClick={onRequestHint}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl border border-amber-500/40 text-amber-400 hover:bg-amber-500/10 font-bold text-xs transition-colors disabled:opacity-40 whitespace-nowrap"
            >
              <Lightbulb className="w-3.5 h-3.5 shrink-0" />
              <span>{language === 'bn' ? 'সেরা চাল ইঙ্গিত' : 'Move Hint'}</span>
            </button>

            <button
              type="button"
              onClick={() => setCoachOpen(true)}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl border border-emerald-500/40 text-emerald-400 hover:bg-emerald-500/10 font-bold text-xs transition-colors whitespace-nowrap"
            >
              <Lock className="w-3.5 h-3.5 shrink-0 hidden" />
              <span>{language === 'bn' ? 'কোচ আরিফের সাথে চ্যাট' : 'Ask Coach Arif'}</span>
            </button>

            {onOpenFullReview && (
              <button
                type="button"
                onClick={onOpenFullReview}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 hover:border-emerald-500/50 text-xs font-semibold transition-colors whitespace-nowrap"
              >
                <SearchCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                <span>{language === 'bn' ? 'পূর্ণ রিভিউ' : 'Full Review'}</span>
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
};
