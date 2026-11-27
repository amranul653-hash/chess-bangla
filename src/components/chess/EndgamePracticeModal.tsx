import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { Square } from 'chess.js';
import {
  ArrowRight,
  CheckCircle2,
  Lightbulb,
  RotateCcw,
  Sparkles,
  Trophy,
  Undo2,
} from 'lucide-react';
import { ArenaChessBoard } from './ArenaChessBoard';
import { ChessPieceSvg } from './ChessPieceSvg';
import { Modal } from '../ui/Modal';
import type { EndgameScenario } from '../../data/endgames';
import { playChessMoveSound } from '../../lib/audio/chessSounds';
import {
  evaluateEndgameOutcome,
  pickEndgameBestMove,
} from '../../lib/chess/endgamePractice';
import { getBoardStatus, isPromotionMove, tryMakeMove } from '../../lib/chess/rules';
import { useApp } from '../../lib/i18n/useTranslation';

export interface EndgamePracticeModalProps {
  scenario: EndgameScenario | null;
  completedIds: string[];
  hasNext: boolean;
  onClose: () => void;
  onCompleted: (scenario: EndgameScenario) => void;
  onNextScenario: () => void;
}

interface PracticeSnapshot {
  fen: string;
  lastMove: { from: Square; to: Square } | null;
  sanList: string[];
}

export const EndgamePracticeModal: React.FC<EndgamePracticeModalProps> = ({
  scenario,
  completedIds,
  hasNext,
  onClose,
  onCompleted,
  onNextScenario,
}) => {
  const { language, settings } = useApp();
  const [boardScenarioId, setBoardScenarioId] = useState<string>('');
  const [fen, setFen] = useState('');
  const [lastMove, setLastMove] = useState<{ from: Square; to: Square } | null>(null);
  const [sanList, setSanList] = useState<string[]>([]);
  const [history, setHistory] = useState<PracticeSnapshot[]>([]);
  const [defenderThinking, setDefenderThinking] = useState(false);
  const [hintText, setHintText] = useState<string | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{
    from: Square;
    to: Square;
  } | null>(null);

  const completedNotifiedRef = useRef(false);
  const defenderTimerRef = useRef<number | null>(null);

  const resetScenario = (target: EndgameScenario) => {
    if (defenderTimerRef.current !== null) {
      window.clearTimeout(defenderTimerRef.current);
      defenderTimerRef.current = null;
    }
    setBoardScenarioId(target.id);
    setFen(target.initialFen);
    setLastMove(null);
    setSanList([]);
    setHistory([]);
    setDefenderThinking(false);
    setHintText(null);
    setPendingPromotion(null);
    completedNotifiedRef.current = false;
  };

  useEffect(() => {
    if (scenario) {
      resetScenario(scenario);
    }
    return () => {
      if (defenderTimerRef.current !== null) {
        window.clearTimeout(defenderTimerRef.current);
      }
    };
  }, [scenario?.id]);

  const isSyncedScenario = Boolean(scenario && boardScenarioId === scenario.id);
  const activeFen = isSyncedScenario ? fen : scenario?.initialFen || '';
  const activeLastMove = isSyncedScenario ? lastMove : null;
  const activeSanList = isSyncedScenario ? sanList : [];
  const activeHistory = isSyncedScenario ? history : [];

  const outcome = useMemo(
    () => (activeFen ? evaluateEndgameOutcome(activeFen) : { status: 'playing' as const, reason: null }),
    [activeFen]
  );
  const boardStatus = useMemo(
    () => (activeFen ? getBoardStatus(activeFen) : null),
    [activeFen]
  );

  const playerMovesCount = useMemo(
    () => Math.ceil(activeSanList.length / 2),
    [activeSanList.length]
  );

  // Notify completion once when checkmate is delivered on the active synced scenario
  useEffect(() => {
    if (
      scenario &&
      isSyncedScenario &&
      outcome.status === 'won' &&
      !completedNotifiedRef.current
    ) {
      completedNotifiedRef.current = true;
      onCompleted(scenario);
    }
  }, [isSyncedScenario, outcome.status, scenario, onCompleted]);

  // Trigger automated Black defender move when it's Black's turn
  useEffect(() => {
    if (!scenario || !isSyncedScenario || !activeFen || outcome.status !== 'playing') return;
    if (!boardStatus || boardStatus.turn !== 'b') return;

    setDefenderThinking(true);
    defenderTimerRef.current = window.setTimeout(() => {
      const reply = pickEndgameBestMove(activeFen, 2);
      if (reply) {
        const res = tryMakeMove(
          activeFen,
          reply.from as Square,
          reply.to as Square,
          reply.promotion as 'q' | 'r' | 'b' | 'n' | undefined
        );
        if (res.valid && res.record) {
          setFen(res.nextFen);
          setLastMove({ from: reply.from as Square, to: reply.to as Square });
          setSanList((prev) => [...prev, res.record!.san]);
          playChessMoveSound(
            {
              san: res.record.san,
              captured: res.record.captured,
              promotion: res.record.promotion,
              isCheck: res.status.inCheck,
              isGameOver: res.status.isGameOver,
              reason: res.status.reason ?? undefined,
              outcome: res.status.isGameOver
                ? res.status.reason === 'checkmate'
                  ? res.status.turn === 'b'
                    ? 'win'
                    : 'loss'
                  : 'draw'
                : undefined,
            },
            settings.soundEnabled
          );
        }
      }
      setDefenderThinking(false);
    }, 260);

    return () => {
      if (defenderTimerRef.current !== null) {
        window.clearTimeout(defenderTimerRef.current);
        defenderTimerRef.current = null;
      }
    };
  }, [activeFen, boardStatus?.turn, isSyncedScenario, outcome.status, scenario?.id, settings.soundEnabled]);

  if (!scenario) return null;

  const executeWhiteMove = (
    from: Square,
    to: Square,
    promotion?: 'q' | 'r' | 'b' | 'n'
  ) => {
    const res = tryMakeMove(activeFen, from, to, promotion);
    if (!res.valid || !res.record) return;

    setHistory((prev) => [...prev, { fen: activeFen, lastMove, sanList }]);
    setFen(res.nextFen);
    setLastMove({ from, to });
    setSanList((prev) => [...prev, res.record!.san]);
    setHintText(null);

    playChessMoveSound(
      {
        san: res.record.san,
        captured: res.record.captured,
        promotion: res.record.promotion,
        isCheck: res.status.inCheck,
        isGameOver: res.status.isGameOver,
        reason: res.status.reason ?? undefined,
        outcome: res.status.isGameOver
          ? res.status.reason === 'checkmate'
            ? res.status.turn === 'b'
              ? 'win'
              : 'loss'
            : 'draw'
          : undefined,
      },
      settings.soundEnabled
    );
  };

  const handleMoveAttempt = (from: Square, to: Square) => {
    if (outcome.status !== 'playing' || defenderThinking || boardStatus?.turn !== 'w') {
      return;
    }
    if (isPromotionMove(activeFen, from, to)) {
      setPendingPromotion({ from, to });
      return;
    }
    executeWhiteMove(from, to);
  };

  const handleUndo = () => {
    if (history.length === 0 || defenderThinking) return;
    const prevSnapshot = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setFen(prevSnapshot.fen);
    setLastMove(prevSnapshot.lastMove);
    setSanList(prevSnapshot.sanList);
    setHintText(null);
    setPendingPromotion(null);
  };

  const handleShowHint = () => {
    if (outcome.status !== 'playing' || boardStatus?.turn !== 'w') return;
    const best = pickEndgameBestMove(activeFen, 3);
    const stratHint = language === 'bn' ? scenario.hintBn : scenario.hintEn;
    if (best) {
      setHintText(
        language === 'bn'
          ? `${stratHint} — প্রস্তাবিত চাল: ${best.san} (${best.from} → ${best.to})`
          : `${stratHint} — Suggested move: ${best.san} (${best.from} → ${best.to})`
      );
    } else {
      setHintText(stratHint);
    }
  };

  const isAlreadyMastered = completedIds.includes(scenario.id);
  const boardInteractive =
    outcome.status === 'playing' && !defenderThinking && boardStatus?.turn === 'w';

  return (
    <Modal
      open={Boolean(scenario)}
      onClose={onClose}
      title={`${language === 'bn' ? scenario.titleBn : scenario.titleEn} · ${
        language === 'bn' ? scenario.patternBn : scenario.patternEn
      }`}
      maxWidthClass="max-w-4xl"
    >
      <div data-testid="endgame-practice-modal" className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Board Column */}
        <div className="lg:col-span-7 space-y-3">
          <div className="flex justify-center">
            <ArenaChessBoard
              fen={activeFen}
              orientation="w"
              boardTheme={settings.boardTheme}
              pieceTheme={settings.pieceTheme}
              showCoordinates={settings.showCoordinates}
              showLegalDots={settings.showLegalDots}
              lastMove={activeLastMove}
              interactive={boardInteractive}
              allowedColor="w"
              onMoveAttempt={handleMoveAttempt}
              ariaLabel={language === 'bn' ? scenario.titleBn : scenario.titleEn}
            />
          </div>

          {/* Inline Pawn Promotion Choice */}
          {pendingPromotion && (
            <div className="p-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 flex items-center justify-between gap-3">
              <span className="text-xs font-bold text-emerald-400">
                {language === 'bn' ? 'বোড়ে উন্নীত করুন:' : 'Promote pawn to:'}
              </span>
              <div className="flex items-center gap-2">
                {(['q', 'r', 'b', 'n'] as const).map((piece) => (
                  <button
                    key={piece}
                    type="button"
                    aria-label={`Promote to ${piece}`}
                    onClick={() => {
                      const target = pendingPromotion;
                      setPendingPromotion(null);
                      executeWhiteMove(target.from, target.to, piece);
                    }}
                    className="w-10 h-10 p-1.5 rounded-lg border border-slate-600 hover:border-emerald-400 bg-slate-900/70"
                  >
                    <ChessPieceSvg type={piece} color="w" theme={settings.pieceTheme} />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Coaching, Status & Controls Column */}
        <div className="lg:col-span-5 space-y-4">
          {/* Status Banner */}
          <div
            data-testid="endgame-practice-status"
            className={`p-3.5 rounded-xl border text-xs font-bold flex items-center justify-between gap-2 ${
              outcome.status === 'won'
                ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-400'
                : outcome.status === 'draw'
                ? 'border-amber-500/50 bg-amber-500/15 text-amber-400'
                : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1220] text-slate-700 dark:text-slate-200'
            }`}
          >
            <div className="flex items-center gap-2">
              {outcome.status === 'won' ? (
                <Trophy className="w-4 h-4 shrink-0" />
              ) : isAlreadyMastered ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
              ) : (
                <Sparkles className="w-4 h-4 text-emerald-500 shrink-0" />
              )}
              <span>
                {outcome.status === 'won'
                  ? language === 'bn'
                    ? `কিস্তিমাত সম্পন্ন! (+${scenario.xpReward} XP)`
                    : `Checkmate Delivered! (+${scenario.xpReward} XP)`
                  : outcome.status === 'draw'
                  ? language === 'bn'
                    ? 'ড্র (স্টেলমেট বা অপর্যাপ্ত ঘুঁটি) — আবার চেষ্টা করুন!'
                    : 'Draw (Stalemate or Insufficient Material) — Reset & try again!'
                  : defenderThinking
                  ? language === 'bn'
                    ? 'প্রতিপক্ষ চাল দিচ্ছে…'
                    : 'Defender responding…'
                  : boardStatus?.inCheck
                  ? language === 'bn'
                    ? 'চমৎকার! কিস্তি — চাল চালিয়ে যান'
                    : 'Check! Keep pressing forward'
                  : language === 'bn'
                  ? 'আপনার চাল (সাদা) — কিস্তিমাত খুঁজুন'
                  : 'Your move (White) — deliver checkmate'}
              </span>
            </div>
            <span className="tabular-nums text-[11px] opacity-80 shrink-0">
              {language === 'bn'
                ? `চাল: ${playerMovesCount}/${scenario.parMoves}`
                : `Moves: ${playerMovesCount}/${scenario.parMoves}`}
            </span>
          </div>

          {/* Technique Card */}
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1220] space-y-2">
            <div className="text-xs font-bold text-emerald-500">
              {language === 'bn' ? 'কৌশলগত পদ্ধতি' : 'Winning Technique'}
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {language === 'bn' ? scenario.techniqueBn : scenario.techniqueEn}
            </p>
          </div>

          {/* Action Buttons */}
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              data-testid="endgame-hint-btn"
              disabled={outcome.status !== 'playing' || defenderThinking}
              onClick={handleShowHint}
              className="inline-flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl border border-amber-500/40 text-amber-400 text-xs font-bold hover:bg-amber-500/10 disabled:opacity-40"
            >
              <Lightbulb className="w-3.5 h-3.5" />
              <span>{language === 'bn' ? 'ইঙ্গিত' : 'Hint'}</span>
            </button>
            <button
              type="button"
              data-testid="endgame-undo-btn"
              disabled={activeHistory.length === 0 || defenderThinking}
              onClick={handleUndo}
              className="inline-flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span>{language === 'bn' ? 'ফেরত নিন' : 'Undo'}</span>
            </button>
            <button
              type="button"
              data-testid="endgame-reset-btn"
              onClick={() => resetScenario(scenario)}
              className="inline-flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{language === 'bn' ? 'রিসেট' : 'Reset'}</span>
            </button>
          </div>

          {hintText && (
            <div
              data-testid="endgame-hint-banner"
              className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-300 leading-relaxed"
            >
              {hintText}
            </div>
          )}

          {/* Moves Trail */}
          {activeSanList.length > 0 && (
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1220] text-xs font-mono text-slate-600 dark:text-slate-300 max-h-24 overflow-y-auto">
              {activeSanList
                .map((san, idx) => (idx % 2 === 0 ? `${Math.floor(idx / 2) + 1}. ${san}` : san))
                .join(' ')}
            </div>
          )}

          {/* Next Scenario CTA */}
          {outcome.status === 'won' && hasNext && (
            <button
              type="button"
              data-testid="endgame-next-btn"
              onClick={onNextScenario}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm"
            >
              <span>{language === 'bn' ? 'পরবর্তী এন্ডগেম অনুশীলন' : 'Next Endgame Scenario'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
};
