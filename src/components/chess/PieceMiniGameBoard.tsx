import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { PieceSymbol, Square } from 'chess.js';
import { AnimatePresence, motion } from 'motion/react';
import { Star } from 'lucide-react';
import type { BoardTheme, PieceTheme } from '../../types/chess';
import { unlockChessAudio } from '../../lib/audio/chessSounds';
import { pointToSquare } from '../../lib/chess/boardGeometry';
import {
  getMiniGameLegalMoves,
  parseSquareCoords,
  type MiniGameLegalMove,
  type MiniGameState,
} from '../../lib/chess/pieceMiniGame';
import { ChessPieceSvg } from './ChessPieceSvg';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'] as const;

const BOARD_PALETTES: Record<
  BoardTheme,
  {
    light: string;
    dark: string;
    lightClass: string;
    darkClass: string;
    bezel: string;
    border: string;
    frameCoordText: string;
  }
> = {
  classic: {
    light: '#EDD8B6',
    dark: '#6A3C1D',
    lightClass: 'cb-square-maple-classic',
    darkClass: 'cb-square-walnut-classic',
    bezel: 'cb-wood-frame-classic',
    border: 'border-[#3E220E]',
    frameCoordText: 'text-[#281408]/95',
  },
  emerald: {
    light: '#EEEED2',
    dark: '#769656',
    lightClass: 'shadow-[inset_0_0_0_1px_rgba(62,88,36,0.12)]',
    darkClass: 'shadow-[inset_0_0_0_1px_rgba(32,52,16,0.22)]',
    bezel: 'bg-gradient-to-br from-[#3D4E2B] via-[#2C391F] to-[#1E2715]',
    border: 'border-[#2B381E]',
    frameCoordText: 'text-[#ECEED4]/90',
  },
  midnight: {
    light: '#E2E7EE',
    dark: '#5E6E82',
    lightClass: 'shadow-[inset_0_0_0_1px_rgba(15,23,42,0.16)]',
    darkClass: 'shadow-[inset_0_0_0_1px_rgba(15,23,42,0.34)]',
    bezel: 'bg-gradient-to-br from-[#475569] via-[#334155] to-[#1E293B]',
    border: 'border-slate-700',
    frameCoordText: 'text-slate-200/90',
  },
  tournament: {
    light: '#EEEED2',
    dark: '#769656',
    lightClass: 'shadow-[inset_0_0_0_1px_rgba(62,88,36,0.14)]',
    darkClass: 'shadow-[inset_0_0_0_1px_rgba(32,52,16,0.28)]',
    bezel: 'bg-gradient-to-br from-[#526B3A] via-[#3B4E2A] to-[#27341B]',
    border: 'border-[#253219]',
    frameCoordText: 'text-[#ECEED4]/90',
  },
  walnut: {
    light: '#F3DCB7',
    dark: '#8C5A32',
    lightClass: 'shadow-[inset_0_0_0_1px_rgba(74,42,16,0.2)]',
    darkClass: 'shadow-[inset_0_0_0_1px_rgba(36,18,6,0.42)]',
    bezel: 'bg-gradient-to-br from-[#A67144] via-[#7C4E2B] to-[#563319]',
    border: 'border-[#3B210E]',
    frameCoordText: 'text-[#F7E6C9]/90',
  },
  marble: {
    light: '#E7E9ED',
    dark: '#6E7785',
    lightClass: 'shadow-[inset_0_0_0_1px_rgba(30,41,59,0.16)]',
    darkClass: 'shadow-[inset_0_0_0_1px_rgba(15,23,42,0.34)]',
    bezel: 'bg-gradient-to-br from-[#515966] via-[#3A404A] to-[#242830]',
    border: 'border-[#23272E]',
    frameCoordText: 'text-slate-200/85',
  },
};

function squareToGrid(square: Square): { col: number; row: number } {
  const { file, rank } = parseSquareCoords(square);
  return { col: file, row: 7 - rank };
}

function resolveSquareFromPointer(
  clientX: number,
  clientY: number,
  boardEl: HTMLDivElement
): Square | null {
  if (typeof document !== 'undefined' && typeof document.elementsFromPoint === 'function') {
    const hits = document.elementsFromPoint(clientX, clientY);
    for (const el of hits) {
      const btn = (el as HTMLElement).closest?.('[data-square]') as HTMLElement | null;
      if (btn && boardEl.contains(btn)) {
        const sq = btn.getAttribute('data-square') as Square | null;
        if (sq) return sq;
      }
    }
  }
  const rect = boardEl.getBoundingClientRect();
  return pointToSquare(clientX - rect.left, clientY - rect.top, rect.width, rect.height, 'w');
}

interface CapturedGhost {
  id: string;
  square: Square;
  pieceType: PieceSymbol;
}

interface PieceMiniGameBoardProps {
  state: MiniGameState;
  selected: boolean;
  onSelectChange: (selected: boolean) => void;
  onMoveAttempt: (to: Square) => void;
  onPromptSelectPiece: () => void;
  invalidFlashSquare: Square | null;
  lastMove: { from: Square; to: Square } | null;
  boardTheme?: BoardTheme;
  pieceTheme?: PieceTheme;
  showCoordinates?: boolean;
  language: 'bn' | 'en';
}

export const PieceMiniGameBoard: React.FC<PieceMiniGameBoardProps> = ({
  state,
  selected,
  onSelectChange,
  onMoveAttempt,
  onPromptSelectPiece,
  invalidFlashSquare,
  lastMove,
  boardTheme = 'classic',
  pieceTheme = 'standard',
  showCoordinates = true,
  language,
}) => {
  const boardRef = useRef<HTMLDivElement | null>(null);
  const [capturedGhosts, setCapturedGhosts] = useState<CapturedGhost[]>([]);
  const [dragState, setDragState] = useState<{
    relX: number;
    relY: number;
    boardSize: number;
    hoveredSquare: Square | null;
  } | null>(null);

  const dragCandidateRef = useRef<{
    startX: number;
    startY: number;
    isDragging: boolean;
    wasAlreadySelected: boolean;
  } | null>(null);
  const suppressClickRef = useRef<boolean>(false);
  const prevCapturedRef = useRef<Set<Square>>(new Set());

  const palette = BOARD_PALETTES[boardTheme] ?? BOARD_PALETTES.classic;

  const legalMoves = useMemo<MiniGameLegalMove[]>(() => {
    if (!selected || state.completed) return [];
    return getMiniGameLegalMoves(state);
  }, [selected, state]);

  const legalMap = useMemo(() => {
    const map = new Map<Square, MiniGameLegalMove>();
    for (const m of legalMoves) map.set(m.square, m);
    return map;
  }, [legalMoves]);

  const activeTargetsMap = useMemo(() => {
    const map = new Map<Square, PieceSymbol>();
    for (const t of state.targets) {
      if (!t.captured) map.set(t.square, t.pieceType);
    }
    return map;
  }, [state.targets]);

  // Trigger ghost animation whenever a target becomes captured
  useEffect(() => {
    const nextCaptured = new Set(
      state.targets.filter((t) => t.captured).map((t) => t.square)
    );
    const newlyCaptured = state.targets.filter(
      (t) => t.captured && !prevCapturedRef.current.has(t.square)
    );
    prevCapturedRef.current = nextCaptured;

    if (newlyCaptured.length > 0) {
      const added = newlyCaptured.map((t) => ({
        id: `ghost-${t.square}-${Date.now()}`,
        square: t.square,
        pieceType: t.pieceType,
      }));
      setCapturedGhosts((prev) => [...prev, ...added]);
      const timer = window.setTimeout(() => {
        const ids = new Set(added.map((a) => a.id));
        setCapturedGhosts((prev) => prev.filter((item) => !ids.has(item.id)));
      }, 280);
      return () => window.clearTimeout(timer);
    }
  }, [state.targets]);

  useEffect(() => {
    if (state.movesCount === 0) {
      prevCapturedRef.current = new Set();
    }
  }, [state.configId, state.movesCount]);

  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      const candidate = dragCandidateRef.current;
      const boardEl = boardRef.current;
      if (!candidate || !boardEl) return;

      const dx = e.clientX - candidate.startX;
      const dy = e.clientY - candidate.startY;
      if (!candidate.isDragging && Math.hypot(dx, dy) < 4) return;
      candidate.isDragging = true;

      const rect = boardEl.getBoundingClientRect();
      const layoutW = boardEl.offsetWidth || rect.width;
      const layoutH = boardEl.offsetHeight || rect.height;
      const relX = ((e.clientX - rect.left) / Math.max(1, rect.width)) * layoutW;
      const relY = ((e.clientY - rect.top) / Math.max(1, rect.height)) * layoutH;
      const hovered = resolveSquareFromPointer(e.clientX, e.clientY, boardEl);

      setDragState({
        relX,
        relY,
        boardSize: layoutW,
        hoveredSquare: hovered,
      });
    };

    const handlePointerUp = (e: PointerEvent) => {
      const candidate = dragCandidateRef.current;
      const boardEl = boardRef.current;
      if (!candidate) return;
      dragCandidateRef.current = null;

      if (candidate.isDragging && boardEl) {
        const targetSq = resolveSquareFromPointer(e.clientX, e.clientY, boardEl);
        suppressClickRef.current = true;
        setDragState(null);
        if (targetSq && targetSq !== state.pieceSquare) {
          onMoveAttempt(targetSq);
        }
        return;
      }

      setDragState(null);
      if (!candidate.wasAlreadySelected) {
        suppressClickRef.current = true;
      }
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [onMoveAttempt, state.pieceSquare]);

  const handleSquarePointerDown = (e: React.PointerEvent, square: Square) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    unlockChessAudio();
    if (state.completed) return;

    if (square === state.pieceSquare) {
      const wasAlreadySelected = selected;
      dragCandidateRef.current = {
        startX: e.clientX,
        startY: e.clientY,
        isDragging: false,
        wasAlreadySelected,
      };
      onSelectChange(true);
    }
  };

  const handleSquareClick = (square: Square) => {
    unlockChessAudio();
    if (state.completed) return;

    if (suppressClickRef.current && square === state.pieceSquare) {
      suppressClickRef.current = false;
      return;
    }
    suppressClickRef.current = false;

    if (square === state.pieceSquare) {
      onSelectChange(!selected);
      return;
    }

    if (!selected) {
      onPromptSelectPiece();
      return;
    }

    onMoveAttempt(square);
  };

  const playerCoords = squareToGrid(state.pieceSquare);

  return (
    <div className="w-full max-w-[420px] md:max-w-[540px] xl:max-w-[560px] mx-auto lg:mx-0">
      <div
        className={`relative rounded-xl border ${palette.border} ${palette.bezel} shadow-[0_16px_36px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.16)] ${
          showCoordinates ? 'pt-2 sm:pt-2.5 px-0.5 pb-0' : 'p-2 sm:p-2.5'
        }`}
      >
        <div className="flex items-stretch">
          {showCoordinates && (
            <div
              aria-hidden="true"
              className="w-3.5 sm:w-4.5 grid grid-rows-8 shrink-0 select-none"
            >
              {RANKS.map((rank) => (
                <span
                  key={rank}
                  className={`flex items-center justify-center text-[8px] sm:text-[9px] font-bold leading-none ${palette.frameCoordText}`}
                >
                  {rank}
                </span>
              ))}
            </div>
          )}

          <div
            ref={boardRef}
            data-testid="minigame-chessboard"
            role="grid"
            aria-label={
              language === 'bn'
                ? 'ইন্টারেক্টিভ গুটি শেখার বোর্ড'
                : 'Interactive piece learning board'
            }
            className="relative flex-1 aspect-square select-none overflow-visible ring-2 ring-[#241206] touch-none"
          >
            <div className="relative w-full h-full overflow-hidden">
              <div className="grid grid-cols-8 grid-rows-8 w-full h-full">
                {RANKS.map((rank) =>
                  FILES.map((file) => {
                    const square = `${file}${rank}` as Square;
                    const fileNum = FILES.indexOf(file);
                    const rankNum = RANKS.indexOf(rank);
                    const isLight = (fileNum + rankNum) % 2 === 0;
                    const isPlayerSquare = state.pieceSquare === square;
                    const isTargetSquare = activeTargetsMap.has(square);
                    const legal = legalMap.get(square);
                    const isLastFrom = lastMove?.from === square;
                    const isLastTo = lastMove?.to === square;
                    const isInvalidFlash = invalidFlashSquare === square;
                    const isDragHover = Boolean(
                      dragState && legal && dragState.hoveredSquare === square
                    );

                    const bg = isLight ? palette.light : palette.dark;
                    const squareClass = isLight ? palette.lightClass : palette.darkClass;

                    return (
                      <button
                        key={square}
                        type="button"
                        data-square={square}
                        data-testid={`minigame-square-${square}`}
                        aria-label={`Square ${square}${
                          isPlayerSquare
                            ? ' your piece'
                            : isTargetSquare
                            ? legal
                              ? ' capturable target'
                              : ' target piece'
                            : legal
                            ? ' legal move'
                            : ''
                        }`}
                        onPointerDown={(e) => handleSquarePointerDown(e, square)}
                        onClick={() => handleSquareClick(square)}
                        style={{ backgroundColor: bg }}
                        className={`relative w-full h-full flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-300 transition-colors duration-150 ${squareClass}`}
                      >
                        {(isLastFrom || isLastTo) && (
                          <span
                            aria-hidden="true"
                            className="absolute inset-0 bg-amber-400/28 pointer-events-none"
                          />
                        )}

                        {/* Range Highlight Overlay for all legal squares when selected */}
                        {selected && legal && !legal.isCapture && (
                          <span
                            aria-hidden="true"
                            data-testid={`minigame-range-${square}`}
                            className="absolute inset-0 bg-emerald-400/20 ring-1 ring-inset ring-emerald-400/45 pointer-events-none"
                          />
                        )}

                        {/* Selected piece highlight */}
                        {isPlayerSquare && selected && !state.completed && (
                          <span
                            aria-hidden="true"
                            className="absolute inset-0 bg-amber-300/38 ring-2 ring-inset ring-amber-200 shadow-[inset_0_0_12px_rgba(251,191,36,0.5)] pointer-events-none"
                          />
                        )}

                        {/* Gentle invite highlight when piece is not yet selected */}
                        {isPlayerSquare && !selected && !state.completed && (
                          <span
                            aria-hidden="true"
                            className="absolute inset-[4%] rounded-md ring-2 ring-[#81B64C] bg-[#81B64C]/22 pointer-events-none animate-pulse"
                          />
                        )}

                        {/* Invalid move attempt flash */}
                        {isInvalidFlash && (
                          <span
                            aria-hidden="true"
                            data-testid={`minigame-invalid-${square}`}
                            className="absolute inset-0 bg-rose-500/45 ring-2 ring-inset ring-rose-300 pointer-events-none z-20"
                          />
                        )}

                        {isDragHover && (
                          <span
                            aria-hidden="true"
                            className="absolute inset-0 bg-emerald-400/35 ring-2 ring-inset ring-emerald-200 pointer-events-none z-10"
                          />
                        )}

                        {/* Legal quiet move dot */}
                        {selected && legal && !legal.isCapture && (
                          <span
                            aria-hidden="true"
                            data-testid={`minigame-legal-dot-${square}`}
                            className={`relative z-20 w-[28%] h-[28%] rounded-full cb-legal-dot pointer-events-none transition-transform duration-150 ${
                              isDragHover ? 'scale-125' : 'scale-100'
                            }`}
                          />
                        )}

                        {/* Legal capture ring */}
                        {selected && legal && legal.isCapture && (
                          <span
                            aria-hidden="true"
                            data-testid={`minigame-capture-ring-${square}`}
                            className={`absolute inset-[6%] z-20 rounded-full border-[3.5px] border-rose-500/95 ring-2 ring-amber-300/80 cb-capture-ring pointer-events-none transition-transform duration-150 ${
                              isDragHover ? 'scale-105' : 'scale-100'
                            }`}
                          />
                        )}
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* Captured Target Ghost Animation */}
            <AnimatePresence>
              {capturedGhosts.map((ghost) => {
                const { col, row } = squareToGrid(ghost.square);
                return (
                  <motion.div
                    key={ghost.id}
                    initial={{ opacity: 0.95, scale: 1 }}
                    animate={{ opacity: 0, scale: 0.35 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.24, ease: 'easeOut' }}
                    style={{
                      left: `${col * 12.5}%`,
                      top: `${row * 12.5}%`,
                      width: '12.5%',
                      height: '12.5%',
                    }}
                    className="absolute z-10 flex items-center justify-center pointer-events-none"
                  >
                    <ChessPieceSvg
                      type={ghost.pieceType}
                      color="b"
                      theme={pieceTheme}
                      className="w-[88%] h-[88%]"
                    />
                  </motion.div>
                );
              })}
            </AnimatePresence>

            {/* Uncaptured Target Pieces with Star Badge */}
            <div className="absolute inset-0 pointer-events-none z-10">
              {state.targets
                .filter((t) => !t.captured)
                .map((target) => {
                  const { col, row } = squareToGrid(target.square);
                  return (
                    <div
                      key={target.square}
                      data-testid={`minigame-target-${target.square}`}
                      style={{
                        left: `${col * 12.5}%`,
                        top: `${row * 12.5}%`,
                        width: '12.5%',
                        height: '12.5%',
                      }}
                      className="absolute flex items-center justify-center"
                    >
                      <ChessPieceSvg
                        type={target.pieceType}
                        color="b"
                        theme={pieceTheme}
                        className="w-[86%] h-[86%]"
                      />
                      <span
                        aria-hidden="true"
                        className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-amber-400 border border-slate-950 text-slate-950 flex items-center justify-center shadow"
                      >
                        <Star className="w-2.5 h-2.5 fill-current" />
                      </span>
                    </div>
                  );
                })}
            </div>

            {/* Player's Animated Piece */}
            <div className="absolute inset-0 pointer-events-none z-20">
              <motion.div
                animate={{
                  left: `${playerCoords.col * 12.5}%`,
                  top: `${playerCoords.row * 12.5}%`,
                  opacity: dragState ? 0.2 : 1,
                }}
                transition={{
                  duration: 0.2,
                  ease: [0.16, 1, 0.3, 1],
                }}
                style={{
                  width: '12.5%',
                  height: '12.5%',
                }}
                className="absolute flex items-center justify-center"
              >
                <motion.div
                  animate={
                    selected && !state.completed ? { scale: 1.08, y: -3 } : { scale: 1, y: 0 }
                  }
                  transition={{ duration: 0.16, ease: 'easeOut' }}
                  className="w-[90%] h-[90%] flex items-center justify-center drop-shadow-[0_6px_10px_rgba(0,0,0,0.45)]"
                >
                  <ChessPieceSvg
                    type={state.pieceType}
                    color="w"
                    theme={pieceTheme}
                    className="w-full h-full"
                  />
                </motion.div>
              </motion.div>
            </div>

            {/* Floating Dragged Piece */}
            {dragState && dragState.boardSize > 0 && (
              <div
                aria-hidden="true"
                style={{
                  width: dragState.boardSize / 8,
                  height: dragState.boardSize / 8,
                  transform: `translate3d(${dragState.relX - dragState.boardSize / 16}px, ${
                    dragState.relY - dragState.boardSize / 16
                  }px, 0) scale(1.15)`,
                }}
                className="absolute top-0 left-0 z-40 flex items-center justify-center pointer-events-none drop-shadow-[0_12px_18px_rgba(0,0,0,0.6)]"
              >
                <ChessPieceSvg
                  type={state.pieceType}
                  color="w"
                  theme={pieceTheme}
                  className="w-[92%] h-[92%]"
                />
              </div>
            )}
          </div>

          {showCoordinates && (
            <div
              aria-hidden="true"
              className="w-3.5 sm:w-4.5 grid grid-rows-8 shrink-0 select-none"
            >
              {RANKS.map((rank) => (
                <span
                  key={rank}
                  className={`flex items-center justify-center text-[8px] sm:text-[9px] font-bold leading-none ${palette.frameCoordText}`}
                >
                  {rank}
                </span>
              ))}
            </div>
          )}
        </div>

        {showCoordinates && (
          <div className="flex items-center">
            <div className="w-3.5 sm:w-4.5 shrink-0" />
            <div
              aria-hidden="true"
              className="flex-1 h-4 sm:h-4.5 grid grid-cols-8 select-none"
            >
              {FILES.map((file) => (
                <span
                  key={file}
                  className={`flex items-center justify-center text-[8px] sm:text-[10px] font-bold tracking-wider uppercase leading-none ${palette.frameCoordText}`}
                >
                  {file.toUpperCase()}
                </span>
              ))}
            </div>
            <div className="w-3.5 sm:w-4.5 shrink-0" />
          </div>
        )}
      </div>
    </div>
  );
};
