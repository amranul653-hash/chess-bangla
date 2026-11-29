import React, { useState } from 'react';
import { Lightbulb, Loader2, SearchCheck, Sparkles } from 'lucide-react';
import { useApp } from '../../lib/i18n/useTranslation';
import { pickSmartMoveHint } from '../../lib/chess/moveHint';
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
  const { language, user } = useApp();
  const [loading, setLoading] = useState(false);
  const [advice, setAdvice] = useState<string | null>(null);
  const [adviceMoveCount, setAdviceMoveCount] = useState<number>(-1);

  const handleAnalyzePosition = async () => {
    if (loading) return;
    setLoading(true);
    const recentSan = moves
      .slice(-10)
      .map((m) => `${Math.ceil(m.ply / 2)}${m.color === 'w' ? '.' : '...'} ${m.san}`)
      .join(' ');
    const sideLabel = playerColor === 'w' ? 'White' : 'Black';
    const prompt =
      language === 'bn'
        ? `আমি ${sideLabel} হিসেবে খেলছি। বর্তমান অবস্থান (FEN: ${fen}) এবং সাম্প্রতিক চাল (${recentSan || 'শুরু'}) বিশ্লেষণ করে ৩টি ছোট পয়েন্টে কৌশলগত পরামর্শ ও হুমকি কী তা বলুন।`
        : `I am playing as ${sideLabel}. Analyze this chess position (FEN: ${fen}, recent moves: ${recentSan || 'Opening'}) in 3 concise tactical bullets covering threats and best plan.`;

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roleId: 'analysis',
          language,
          history: [],
          message: prompt,
          playerName: user.isGuest ? undefined : user.displayName,
        }),
      });
      const data = (await res.json()) as { reply?: string };
      if (res.ok && data.reply) {
        setAdvice(data.reply);
        setAdviceMoveCount(moves.length);
        setLoading(false);
        return;
      }
    } catch {
      // Fallback below
    }

    const hint = pickSmartMoveHint(fen);
    if (hint) {
      setAdvice(
        language === 'bn'
          ? `প্রস্তাবিত চাল: ${hint.san} (${hint.from} → ${hint.to})। কেন্দ্র নিয়ন্ত্রণ ও রাজার নিরাপত্তার দিকে খেয়াল রাখুন।`
          : `Suggested candidate: ${hint.san} (${hint.from} → ${hint.to}). Focus on piece activity, undefended targets, and King safety.`
      );
    } else {
      setAdvice(
        language === 'bn'
          ? 'প্রতিপক্ষের শেষ চালটি কেন দেওয়া হলো তা পরীক্ষা করুন এবং সব অরক্ষিত গুটি সুরক্ষিত রাখুন।'
          : 'Check why your opponent played their last move and verify all pieces are defended.'
      );
    }
    setAdviceMoveCount(moves.length);
    setLoading(false);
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
            {language === 'bn' ? 'লাইভ চেস কোচ (AI ট্যাকটিক্যাল রিভিউ)' : 'Live Chess Coach · AI Tactical Review'}
          </h3>
        </div>
        <span className="text-[11px] font-semibold text-amber-400 tabular-nums">
          {language === 'bn' ? `চাল: ${moves.length}` : `Moves: ${moves.length}`}
        </span>
      </div>

      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
        {advice
          ? advice
          : language === 'bn'
          ? 'যেকোনো চালে বোর্ডের হুমকি, সেরা পরিকল্পনা ও ভুল সংশোধনের জন্য কোচকে জিজ্ঞাসা করুন।'
          : 'Ask the AI Coach at any point for live tactical threats, candidate plans, or best move hints.'}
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
          disabled={loading}
          onClick={() => void handleAnalyzePosition()}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition-colors disabled:opacity-60 whitespace-nowrap"
        >
          {loading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
          ) : (
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
          )}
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
    </div>
  );
};
