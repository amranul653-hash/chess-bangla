import React, { useEffect, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import { ChevronLeft, ChevronRight, Loader2, XCircle } from 'lucide-react';
import type { AnalyzedMove, GameReviewResult, GameSummary, MoveClassification } from '../../types/chess';
import { ChessEngineService } from '../../lib/chess/stockfish/engineService';
import { buildReviewSummary, classifyEvaluationSwing, quickFallbackReview } from '../../lib/chess/review';
import { ANALYSIS_THRESHOLDS } from '../../config/analysis';
import { Modal } from '../ui/Modal';
import { ArenaChessBoard } from './ArenaChessBoard';
import { useApp } from '../../lib/i18n/useTranslation';

interface GameReviewModalProps {
  open: boolean;
  game: GameSummary | null;
  onClose: () => void;
  onReviewSaved: (gameId: string, review: GameReviewResult) => void;
}

const CLASS_BADGE: Record<MoveClassification, { labelBn: string; labelEn: string; cls: string }> = {
  book: { labelBn: 'বইয়ের চাল', labelEn: 'Book', cls: 'text-slate-400' },
  best: { labelBn: 'সেরা চাল', labelEn: 'Best', cls: 'text-emerald-400' },
  good: { labelBn: 'ভালো চাল', labelEn: 'Good', cls: 'text-teal-400' },
  inaccuracy: { labelBn: 'সামান্য ভুল', labelEn: 'Inaccuracy', cls: 'text-amber-400' },
  mistake: { labelBn: 'ভুল', labelEn: 'Mistake', cls: 'text-orange-400' },
  blunder: { labelBn: 'বড় ভুল', labelEn: 'Blunder', cls: 'text-rose-400' },
  forced: { labelBn: 'বাধ্যতামূলক', labelEn: 'Forced', cls: 'text-cyan-400' },
};

export const GameReviewModal: React.FC<GameReviewModalProps> = ({
  open,
  game,
  onClose,
  onReviewSaved,
}) => {
  const { language, settings } = useApp();
  const [review, setReview] = useState<GameReviewResult | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [progressIdx, setProgressIdx] = useState(0);
  const [selectedPly, setSelectedPly] = useState(0);
  const [unavailableMsg, setUnavailableMsg] = useState<string | null>(null);
  const cancelledRef = useRef(false);
  const engineRef = useRef<ChessEngineService | null>(null);

  useEffect(() => {
    if (!open || !game) return;
    setSelectedPly(game.moves.length);
    setUnavailableMsg(null);

    if (game.review) {
      setReview(game.review);
      setAnalyzing(false);
      return;
    }

    cancelledRef.current = false;
    setAnalyzing(true);
    setProgressIdx(0);
    setReview(null);

    const runAnalysis = async () => {
      const service = new ChessEngineService();
      engineRef.current = service;
      try {
        const version = await service.init();
        const chess = new Chess();
        let prevEvalCp = 20;
        const analyzed: AnalyzedMove[] = [];

        for (let i = 0; i < game.moves.length; i++) {
          if (cancelledRef.current) return;
          const m = game.moves[i];
          const fenBefore = chess.fen();
          const evalBeforeRes = await service.evaluatePosition(
            fenBefore,
            ANALYSIS_THRESHOLDS.DEFAULT_ENGINE_DEPTH - 1
          );
          if (cancelledRef.current) return;

          chess.move(m.san);
          const fenAfter = chess.fen();
          const evalAfterRes = await service.evaluatePosition(
            fenAfter,
            ANALYSIS_THRESHOLDS.DEFAULT_ENGINE_DEPTH - 1
          );
          if (cancelledRef.current) return;

          const evalBefore = i === 0 ? prevEvalCp : evalBeforeRes.evalCp;
          const evalAfter = evalAfterRes.evalCp;
          // Swing from mover's perspective (positive = loss)
          const swingCp =
            m.color === 'w'
              ? Math.max(0, evalBefore - evalAfter)
              : Math.max(0, evalAfter - evalBefore);

          analyzed.push({
            ply: m.ply,
            san: m.san,
            color: m.color,
            evalBeforeCp: evalBefore,
            evalAfterCp: evalAfter,
            swingCp,
            bestMoveSan: evalBeforeRes.bestMoveSan,
            classification: classifyEvaluationSwing({
              ply: m.ply,
              swingCp,
              isOnlyLegalMove: evalBeforeRes.onlyLegalMove,
              isBookMove: m.ply <= ANALYSIS_THRESHOLDS.BOOK_MAX_PLY,
            }),
            fenBefore,
            fenAfter,
          });
          prevEvalCp = evalAfter;
          setProgressIdx(i + 1);
        }

        const built = buildReviewSummary(game.id, analyzed, version);
        setReview(built);
        setAnalyzing(false);
        onReviewSaved(game.id, built);
      } catch {
        if (!cancelledRef.current) {
          setUnavailableMsg(
            language === 'bn'
              ? 'এই ডিভাইসে ইঞ্জিন বিশ্লেষণ চালু করা যায়নি। নিচে সাধারণ খেলার সারসংক্ষেপ দেখানো হলো।'
              : 'Local engine review is unavailable on this device. Showing basic game summary.'
          );
          const fallback = quickFallbackReview(game.id, game.moves);
          setReview(fallback);
          setAnalyzing(false);
        }
      } finally {
        service.terminate();
      }
    };

    void runAnalysis();
    return () => {
      cancelledRef.current = true;
      engineRef.current?.terminate();
    };
  }, [open, game]);

  if (!game) return null;

  const currentMove = review?.moves[selectedPly - 1];
  const displayFen =
    selectedPly === 0
      ? new Chess().fen()
      : game.moves[selectedPly - 1]?.fenAfter ?? game.finalFen;

  const evalCp = currentMove?.evalAfterCp ?? 0;
  const whiteBarPct = Math.max(5, Math.min(95, 50 + evalCp / 18));

  return (
    <Modal
      open={open}
      onClose={() => {
        cancelledRef.current = true;
        engineRef.current?.terminate();
        onClose();
      }}
      title={language === 'bn' ? 'খেলা পর্যালোচনা (শিক্ষামূলক)' : 'Game Review (Educational)'}
      maxWidthClass="max-w-4xl"
    >
      {analyzing ? (
        <div className="py-10 flex flex-col items-center text-center gap-4">
          <Loader2 className="w-8 h-8 text-emerald-500 animate-spin" />
          <div className="text-sm font-semibold">
            {language === 'bn'
              ? `চাল বিশ্লেষণ চলছে (${progressIdx} / ${game.moves.length})…`
              : `Analyzing moves sequentially (${progressIdx} / ${game.moves.length})…`}
          </div>
          <p className="text-xs text-slate-400 max-w-md">
            {language === 'bn'
              ? 'ইঞ্জিন মূল্যায়ন কেবল শিক্ষামূলক দিকনির্দেশনা—এটি চূড়ান্ত সত্য নয়।'
              : 'Engine evaluation provides educational suggestions rather than absolute truth.'}
          </p>
          <button
            type="button"
            onClick={() => {
              cancelledRef.current = true;
              engineRef.current?.terminate();
              setAnalyzing(false);
              onClose();
            }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-600 text-xs font-semibold hover:bg-slate-800"
          >
            <XCircle className="w-4 h-4" />
            {language === 'bn' ? 'বিশ্লেষণ বাতিল করুন' : 'Cancel Analysis'}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6 space-y-3">
            {/* Accessible Evaluation Bar */}
            <div className="space-y-1">
              <div className="flex justify-between text-xs text-slate-400 tabular-nums">
                <span>
                  {language === 'bn' ? 'ইঞ্জিন মূল্যায়ন:' : 'Engine eval:'}{' '}
                  {(evalCp / 100).toFixed(2)}
                </span>
                <span>
                  W {review?.accuracyWhite ?? 0}% · B {review?.accuracyBlack ?? 0}%
                </span>
              </div>
              <div
                role="progressbar"
                aria-label={`Position evaluation ${(evalCp / 100).toFixed(2)} pawns`}
                aria-valuenow={Math.round(whiteBarPct)}
                aria-valuemin={0}
                aria-valuemax={100}
                className="h-2.5 w-full rounded-full bg-slate-800 overflow-hidden flex"
              >
                <div
                  className="bg-slate-100 transition-all duration-200"
                  style={{ width: `${whiteBarPct}%` }}
                />
              </div>
            </div>

            <ArenaChessBoard
              fen={displayFen}
              boardTheme={settings.boardTheme}
              pieceTheme={settings.pieceTheme}
              showCoordinates={settings.showCoordinates}
              interactive={false}
              lastMove={
                selectedPly > 0 && game.moves[selectedPly - 1]
                  ? {
                      from: game.moves[selectedPly - 1].from as any,
                      to: game.moves[selectedPly - 1].to as any,
                    }
                  : null
              }
            />

            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedPly((p) => Math.max(0, p - 1))}
                aria-label="Previous move"
                className="p-2 rounded-lg border border-slate-700 hover:bg-slate-800"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-xs font-mono tabular-nums px-3">
                {selectedPly} / {game.moves.length}
              </span>
              <button
                type="button"
                onClick={() => setSelectedPly((p) => Math.min(game.moves.length, p + 1))}
                aria-label="Next move"
                className="p-2 rounded-lg border border-slate-700 hover:bg-slate-800"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="lg:col-span-6 space-y-4">
            {unavailableMsg && (
              <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/30 text-xs text-amber-300">
                {unavailableMsg}
              </div>
            )}

            <div className="p-4 rounded-xl bg-slate-100 dark:bg-[#0B1220] border border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-bold mb-1">
                {language === 'bn' ? 'প্রশিক্ষণ সারসংক্ষেপ' : 'Coaching Summary'}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {language === 'bn' ? review?.summaryBn : review?.summaryEn}
              </p>
            </div>

            {review && review.keyMoments.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  {language === 'bn' ? 'গুরুত্বপূর্ণ মুহূর্ত' : 'Key Moments'}
                </h3>
                <div className="space-y-1.5">
                  {review.keyMoments.map((km, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setSelectedPly(km.ply)}
                      className="w-full text-left p-2.5 rounded-lg bg-slate-100 dark:bg-slate-800/70 hover:bg-slate-200 dark:hover:bg-slate-800 text-xs transition-colors"
                    >
                      {language === 'bn' ? km.labelBn : km.labelEn}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {review && (
              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  {language === 'bn' ? 'পরবর্তীতে যা অনুশীলন করবেন' : 'What to practise next'}
                </h3>
                <p className="text-xs text-slate-300">
                  {review.practiceThemes.join(' · ')}
                </p>
              </div>
            )}

            <div className="max-h-52 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 p-2 space-y-1">
              {review?.moves.map((m) => {
                const badge = CLASS_BADGE[m.classification];
                return (
                  <button
                    key={m.ply}
                    type="button"
                    onClick={() => setSelectedPly(m.ply)}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs ${
                      selectedPly === m.ply
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'hover:bg-slate-800/60'
                    }`}
                  >
                    <span className="font-mono tabular-nums">
                      {Math.ceil(m.ply / 2)}.{m.color === 'b' ? '.. ' : ' '}
                      {m.san}
                      {m.bestMoveSan && m.classification !== 'best' && m.classification !== 'book'
                        ? ` (Engine suggests: ${m.bestMoveSan})`
                        : ''}
                    </span>
                    <span className={`font-semibold ${badge.cls}`}>
                      {language === 'bn' ? badge.labelBn : badge.labelEn}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
};
