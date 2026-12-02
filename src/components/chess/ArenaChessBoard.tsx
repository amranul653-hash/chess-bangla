import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type PieceSymbol, type Square } from 'chess.js';
import { AnimatePresence, motion } from 'motion/react';
import type { BoardTheme, PieceTheme, PlayerColor } from '../../types/chess';
import { unlockChessAudio } from '../../lib/audio/chessSounds';
import { pointToSquare } from '../../lib/chess/boardGeometry';
import { getBoardStatus, getLegalMovesForSquare, type LegalTarget } from '../../lib/chess/rules';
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
    casingClass: string;
    slabGradient: string;
    border: string;
    textureClass: string;
    frameCoordText: string;
  }
> = {
  classic: {
    light: '#EDD8B6',
    dark: '#6A3C1D',
    lightClass: 'cb-square-maple-classic',
    darkClass: 'cb-square-walnut-classic',
    bezel: 'cb-wood-frame-classic',
    casingClass: 'cb-wood-casing-classic',
    slabGradient:
      'linear-gradient(180deg, #6A3E1F 0%, #482711 38%, #2E1708 78%, #1C0D04 100%)',
    border: 'border-[#3E220E]',
    textureClass: 'cb-board-texture-classic',
    frameCoordText: 'text-[#281408]/95',
  },
  emerald: {
    light: '#EEEED2',
    dark: '#769656',
    lightClass: 'shadow-[inset_0_0_0_1px_rgba(62,88,36,0.12)]',
    darkClass: 'shadow-[inset_0_0_0_1px_rgba(32,52,16,0.22)]',
    bezel: 'bg-gradient-to-br from-[#3D4E2B] via-[#2C391F] to-[#1E2715]',
    casingClass: 'bg-gradient-to-b from-[#334124] to-[#161E0F]',
    slabGradient: 'linear-gradient(180deg, #3A4A29 0%, #242E19 58%, #141B0D 100%)',
    border: 'border-[#2B381E]',
    textureClass: 'cb-board-texture-emerald',
    frameCoordText: 'text-[#ECEED4]/90',
  },
  midnight: {
    light: '#E2E7EE',
    dark: '#5E6E82',
    lightClass: 'shadow-[inset_0_0_0_1px_rgba(15,23,42,0.16)]',
    darkClass: 'shadow-[inset_0_0_0_1px_rgba(15,23,42,0.34)]',
    bezel: 'bg-gradient-to-br from-[#475569] via-[#334155] to-[#1E293B]',
    casingClass: 'bg-gradient-to-b from-[#3B495E] to-[#141C29]',
    slabGradient: 'linear-gradient(180deg, #3E4C61 0%, #222B3B 58%, #0F1520 100%)',
    border: 'border-slate-700',
    textureClass: 'cb-board-texture-midnight',
    frameCoordText: 'text-slate-200/90',
  },
  tournament: {
    light: '#EEEED2',
    dark: '#769656',
    lightClass: 'shadow-[inset_0_0_0_1px_rgba(62,88,36,0.14)]',
    darkClass: 'shadow-[inset_0_0_0_1px_rgba(32,52,16,0.28)]',
    bezel: 'bg-gradient-to-br from-[#526B3A] via-[#3B4E2A] to-[#27341B]',
    casingClass: 'bg-gradient-to-b from-[#455B31] to-[#1D2814]',
    slabGradient: 'linear-gradient(180deg, #4B6235 0%, #304122 58%, #1A2412 100%)',
    border: 'border-[#253219]',
    textureClass: 'cb-board-texture-emerald',
    frameCoordText: 'text-[#ECEED4]/90',
  },
  walnut: {
    light: '#F3DCB7',
    dark: '#8C5A32',
    lightClass: 'shadow-[inset_0_0_0_1px_rgba(74,42,16,0.2)]',
    darkClass: 'shadow-[inset_0_0_0_1px_rgba(36,18,6,0.42)]',
    bezel: 'bg-gradient-to-br from-[#A67144] via-[#7C4E2B] to-[#563319]',
    casingClass: 'bg-gradient-to-b from-[#734726] to-[#341C0C]',
    slabGradient: 'linear-gradient(180deg, #754927 0%, #4E2E16 58%, #2C180A 100%)',
    border: 'border-[#3B210E]',
    textureClass: 'cb-board-texture-classic',
    frameCoordText: 'text-[#F7E6C9]/90',
  },
  marble: {
    light: '#E7E9ED',
    dark: '#6E7785',
    lightClass: 'shadow-[inset_0_0_0_1px_rgba(30,41,59,0.16)]',
    darkClass: 'shadow-[inset_0_0_0_1px_rgba(15,23,42,0.34)]',
    bezel: 'bg-gradient-to-br from-[#515966] via-[#3A404A] to-[#242830]',
    casingClass: 'bg-gradient-to-b from-[#454C58] to-[#1A1D22]',
    slabGradient: 'linear-gradient(180deg, #464D59 0%, #2D323A 58%, #181A1F 100%)',
    border: 'border-[#23272E]',
    textureClass: 'cb-board-texture-midnight',
    frameCoordText: 'text-slate-200/85',
  },
};

interface PieceOnBoard {
  id: string;
  square: Square;
  type: PieceSymbol;
  color: PlayerColor;
}

interface CapturedGhost {
  id: string;
  square: Square;
  type: PieceSymbol;
  color: PlayerColor;
}

interface ArenaChessBoardProps {
  fen: string;
  orientation?: PlayerColor;
  boardTheme?: BoardTheme;
  pieceTheme?: PieceTheme;
  showCoordinates?: boolean;
  showLegalDots?: boolean;
  perspective3d?: boolean;
  lastMove?: { from: Square; to: Square } | null;
  hintSquares?: { from: Square; to: Square } | null;
  frontPanel?: {
    leftText: string;
    rightText: string;
  };
  interactive?: boolean;
  allowInsufficientMaterialMoves?: boolean;
  allowedColor?: PlayerColor | 'both';
  onMoveAttempt?: (from: Square, to: Square) => void;
  ariaLabel?: string;
  containerClassName?: string;
}

function squareToGrid(square: Square, orientation: PlayerColor): { col: number; row: number } {
  const fileIdx = FILES.indexOf(square[0] as (typeof FILES)[number]);
  const rankIdx = RANKS.indexOf(square[1] as (typeof RANKS)[number]);
  if (orientation === 'w') {
    return { col: fileIdx, row: rankIdx };
  }
  return { col: 7 - fileIdx, row: 7 - rankIdx };
}

function resolveSquareFromPointer(
  clientX: number,
  clientY: number,
  boardEl: HTMLDivElement,
  orientation: PlayerColor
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
  return pointToSquare(
    clientX - rect.left,
    clientY - rect.top,
    rect.width,
    rect.height,
    orientation
  );
}

export const ArenaChessBoard: React.FC<ArenaChessBoardProps> = ({
  fen,
  orientation = 'w',
  boardTheme = 'classic',
  pieceTheme = 'standard',
  showCoordinates = true,
  showLegalDots = true,
  perspective3d = true,
  lastMove = null,
  hintSquares = null,
  frontPanel,
  interactive = true,
  allowInsufficientMaterialMoves = false,
  allowedColor = 'both',
  onMoveAttempt,
  ariaLabel = 'Interactive Chessboard',
  containerClassName = 'max-w-[504px]',
}) => {
  const boardRef = useRef<HTMLDivElement | null>(null);
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [movingSquares, setMovingSquares] = useState<Set<Square>>(new Set());
  const [capturedGhosts, setCapturedGhosts] = useState<CapturedGhost[]>([]);
  const [dragState, setDragState] = useState<{
    from: Square;
    type: PieceSymbol;
    color: PlayerColor;
    relX: number;
    relY: number;
    boardSize: number;
    hoveredSquare: Square | null;
  } | null>(null);

  const dragCandidateRef = useRef<{
    from: Square;
    type: PieceSymbol;
    color: PlayerColor;
    startX: number;
    startY: number;
    isDragging: boolean;
    wasAlreadySelected: boolean;
  } | null>(null);
  const suppressClickSquareRef = useRef<Square | null>(null);
  const dragDropSnapSquareRef = useRef<Square | null>(null);

  const prevMapRef = useRef<Map<Square, PieceOnBoard>>(new Map());
  const prevFenRef = useRef<string>('');
  const idCounterRef = useRef<number>(1);

  const status = useMemo(() => getBoardStatus(fen), [fen]);
  const isBoardTerminal =
    status.isGameOver &&
    (!allowInsufficientMaterialMoves || status.reason !== 'insufficient_material');
  const palette = BOARD_PALETTES[boardTheme] ?? BOARD_PALETTES.classic;

  const legalTargets = useMemo<LegalTarget[]>(() => {
    if (!interactive || !selectedSquare || isBoardTerminal) return [];
    return getLegalMovesForSquare(fen, selectedSquare);
  }, [fen, interactive, selectedSquare, isBoardTerminal]);

  const legalMap = useMemo(() => {
    const map = new Map<Square, LegalTarget>();
    for (const t of legalTargets) map.set(t.square, t);
    return map;
  }, [legalTargets]);

  useEffect(() => {
    setSelectedSquare(null);
    setDragState(null);
    dragCandidateRef.current = null;
  }, [fen, isBoardTerminal]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (boardRef.current && !boardRef.current.contains(e.target as Node)) {
        setSelectedSquare(null);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, []);

  const pieces = useMemo<PieceOnBoard[]>(() => {
    const chess = new Chess(fen);
    const board = chess.board();
    const currentBySquare = new Map<Square, { type: PieceSymbol; color: PlayerColor }>();
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const sq = board[r][c];
        if (sq) currentBySquare.set(sq.square, { type: sq.type, color: sq.color });
      }
    }

    const prevMap = prevMapRef.current;
    const isInitial = prevMap.size === 0 || prevFenRef.current === '';
    const nextMap = new Map<Square, PieceOnBoard>();

    if (isInitial) {
      for (const [sq, p] of currentBySquare.entries()) {
        nextMap.set(sq, {
          id: `p-${idCounterRef.current++}`,
          square: sq,
          type: p.type,
          color: p.color,
        });
      }
      prevMapRef.current = nextMap;
      prevFenRef.current = fen;
      return Array.from(nextMap.values());
    }

    const usedPrevIds = new Set<string>();

    for (const [sq, p] of currentBySquare.entries()) {
      const old = prevMap.get(sq);
      if (old && old.color === p.color && old.type === p.type) {
        nextMap.set(sq, old);
        usedPrevIds.add(old.id);
      }
    }

    const unmatchedPrev = Array.from(prevMap.values()).filter((p) => !usedPrevIds.has(p.id));
    for (const [sq, p] of currentBySquare.entries()) {
      if (nextMap.has(sq)) continue;

      let matchIdx = unmatchedPrev.findIndex(
        (old) => old.color === p.color && old.type === p.type
      );
      if (matchIdx === -1) {
        matchIdx = unmatchedPrev.findIndex(
          (old) => old.color === p.color && old.type === 'p'
        );
      }

      if (matchIdx !== -1) {
        const [matched] = unmatchedPrev.splice(matchIdx, 1);
        nextMap.set(sq, {
          id: matched.id,
          square: sq,
          type: p.type,
          color: p.color,
        });
      } else {
        nextMap.set(sq, {
          id: `p-${idCounterRef.current++}`,
          square: sq,
          type: p.type,
          color: p.color,
        });
      }
    }

    prevMapRef.current = nextMap;
    prevFenRef.current = fen;
    return Array.from(nextMap.values());
  }, [fen]);

  useEffect(() => {
    if (!lastMove) return;
    setMovingSquares(new Set([lastMove.to]));
    const timer = window.setTimeout(() => {
      setMovingSquares(new Set());
      dragDropSnapSquareRef.current = null;
    }, 280);
    return () => window.clearTimeout(timer);
  }, [lastMove?.from, lastMove?.to, fen]);

  const prevSnapshotRef = useRef<Map<Square, { type: PieceSymbol; color: PlayerColor }>>(new Map());
  useEffect(() => {
    const chess = new Chess(fen);
    const current = new Map<Square, { type: PieceSymbol; color: PlayerColor }>();
    for (const row of chess.board()) {
      for (const sq of row) {
        if (sq) current.set(sq.square, { type: sq.type, color: sq.color });
      }
    }

    if (lastMove && prevSnapshotRef.current.size > 0) {
      const targetBefore = prevSnapshotRef.current.get(lastMove.to);
      const movedPieceNow = current.get(lastMove.to);
      if (targetBefore && movedPieceNow && targetBefore.color !== movedPieceNow.color) {
        const ghostId = `ghost-${Date.now()}-${Math.random()}`;
        setCapturedGhosts((g) => [
          ...g,
          { id: ghostId, square: lastMove.to, type: targetBefore.type, color: targetBefore.color },
        ]);
        window.setTimeout(() => {
          setCapturedGhosts((g) => g.filter((item) => item.id !== ghostId));
        }, 240);
      }
    }
    prevSnapshotRef.current = current;
  }, [fen, lastMove]);

  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      const candidate = dragCandidateRef.current;
      const boardEl = boardRef.current;
      if (!candidate || !boardEl) return;

      const dx = e.clientX - candidate.startX;
      const dy = e.clientY - candidate.startY;
      if (!candidate.isDragging && Math.hypot(dx, dy) < 4) {
        return;
      }
      candidate.isDragging = true;

      const rect = boardEl.getBoundingClientRect();
      const layoutW = boardEl.offsetWidth || rect.width;
      const layoutH = boardEl.offsetHeight || rect.height;
      const relX = ((e.clientX - rect.left) / Math.max(1, rect.width)) * layoutW;
      const relY = ((e.clientY - rect.top) / Math.max(1, rect.height)) * layoutH;
      const hovered = resolveSquareFromPointer(e.clientX, e.clientY, boardEl, orientation);

      setDragState({
        from: candidate.from,
        type: candidate.type,
        color: candidate.color,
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
        const targetSq = resolveSquareFromPointer(e.clientX, e.clientY, boardEl, orientation);
        const currentLegals = getLegalMovesForSquare(fen, candidate.from);
        const isLegalTarget =
          targetSq !== null && currentLegals.some((item) => item.square === targetSq);

        suppressClickSquareRef.current = candidate.from;
        setDragState(null);

        if (isLegalTarget && targetSq) {
          dragDropSnapSquareRef.current = targetSq;
          setSelectedSquare(null);
          onMoveAttempt?.(candidate.from, targetSq);
        } else if (targetSq !== candidate.from) {
          setSelectedSquare(null);
        }
        return;
      }

      setDragState(null);
      if (!candidate.wasAlreadySelected) {
        suppressClickSquareRef.current = candidate.from;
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
  }, [fen, orientation, onMoveAttempt]);

  const handleSquarePointerDown = (e: React.PointerEvent, square: Square) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    unlockChessAudio();
    if (!interactive || isBoardTerminal) return;

    if (selectedSquare && legalMap.has(square)) {
      return;
    }

    const chess = new Chess(fen);
    const piece = chess.get(square);
    if (
      piece &&
      piece.color === status.turn &&
      (allowedColor === 'both' || piece.color === allowedColor)
    ) {
      const wasAlreadySelected = selectedSquare === square;
      dragCandidateRef.current = {
        from: square,
        type: piece.type,
        color: piece.color,
        startX: e.clientX,
        startY: e.clientY,
        isDragging: false,
        wasAlreadySelected,
      };
      setSelectedSquare(square);
    }
  };

  const handleSquareClick = (square: Square) => {
    unlockChessAudio();
    if (!interactive || isBoardTerminal) return;

    if (suppressClickSquareRef.current === square) {
      suppressClickSquareRef.current = null;
      return;
    }
    suppressClickSquareRef.current = null;

    if (selectedSquare && legalMap.has(square)) {
      const from = selectedSquare;
      dragDropSnapSquareRef.current = null;
      setSelectedSquare(null);
      onMoveAttempt?.(from, square);
      return;
    }

    if (selectedSquare === square) {
      setSelectedSquare(null);
      return;
    }

    const chess = new Chess(fen);
    const piece = chess.get(square);
    if (
      piece &&
      piece.color === status.turn &&
      (allowedColor === 'both' || piece.color === allowedColor)
    ) {
      setSelectedSquare(square);
    } else {
      setSelectedSquare(null);
    }
  };

  const orderedRanks = orientation === 'w' ? RANKS : [...RANKS].reverse();
  const orderedFiles = orientation === 'w' ? FILES : [...FILES].reverse();

  return (
    <div className={`w-full ${containerClassName} relative ${perspective3d ? 'cb-board-3d-stage' : ''}`}>
      {/* Elevated Tabletop Ambient & Directional Cast Shadow Underneath 3D Board */}
      {perspective3d && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-3 top-6 -bottom-4 rounded-2xl bg-black/75 blur-xl translate-x-2 translate-y-2"
        />
      )}

      <div className={perspective3d ? 'cb-board-3d-plane relative' : 'relative'}>
        {/* Outer Physical Wood Thickness Casing (Visible Side & Top Bevels) */}
        <div
          data-testid="board-3d-casing"
          className={`relative ${
            perspective3d
              ? `p-[6px] sm:p-[8px] pb-0 rounded-t-[6px] border-t border-x ${palette.border} ${palette.casingClass} shadow-[inset_0_1px_0_rgba(255,232,198,0.34),0_8px_22px_rgba(0,0,0,0.68)]`
              : ''
          }`}
        >
          {/* Left & Right Beveled Wood Thickness Strips (Visibly angled walls) */}
          {perspective3d && (
            <>
              <div
                aria-hidden="true"
                data-testid="board-side-thickness-left"
                className={`pointer-events-none absolute top-0 bottom-0 left-0 w-[6px] sm:w-[8px] rounded-tl-[6px] border-r border-black/45 ${
                  boardTheme === 'classic' ? 'cb-wood-side-left' : 'bg-black/30'
                }`}
              />
              <div
                aria-hidden="true"
                data-testid="board-side-thickness-right"
                className={`pointer-events-none absolute top-0 bottom-0 right-0 w-[6px] sm:w-[8px] rounded-tr-[6px] border-l border-black/55 ${
                  boardTheme === 'classic' ? 'cb-wood-side-right' : 'bg-black/45'
                }`}
              />
            </>
          )}

          {/* Inner Natural Wood Frame with Coordinates */}
          <div
            className={`relative border ${palette.border} ${palette.bezel} ${
              perspective3d
                ? 'rounded-t-[3px] shadow-[inset_0_1px_0_rgba(255,244,224,0.48),inset_0_-1px_0_rgba(40,18,6,0.45)]'
                : 'rounded-lg shadow-[0_18px_40px_rgba(0,0,0,0.48),inset_0_1px_0_rgba(255,255,255,0.16)]'
            } ${showCoordinates ? 'pt-2 sm:pt-2.5 px-0.5 pb-0' : 'p-2 sm:p-2.5'}`}
          >
            <div className="flex items-stretch">
              {/* Left Frame Ranks (8-1) */}
              {showCoordinates && (
                <div
                  aria-hidden="true"
                  data-testid="board-coords-ranks"
                  className="w-3.5 sm:w-4.5 grid grid-rows-8 shrink-0 select-none"
                >
                  {orderedRanks.map((rank) => (
                    <span
                      key={rank}
                      className={`flex items-center justify-center text-[8px] sm:text-[9px] font-bold leading-none ${palette.frameCoordText}`}
                    >
                      {rank}
                    </span>
                  ))}
                </div>
              )}

              {/* Inner Pinstriped 8x8 Playable Board (overflow-visible so rank-8 crowns never clip) */}
              <div
                ref={boardRef}
                data-testid="arena-chessboard"
                data-board-theme={boardTheme}
                data-perspective-3d={perspective3d ? 'true' : 'false'}
                role="grid"
                aria-label={ariaLabel}
                className={`relative flex-1 aspect-square select-none overflow-visible ring-2 ring-[#241206] shadow-[0_0_0_1px_rgba(255,232,196,0.28),inset_0_1px_4px_rgba(0,0,0,0.65)] ${
                  interactive ? 'touch-none' : ''
                }`}
              >
                {/* Clipped 8x8 Square Grid & Wood-Grain Surface */}
                <div className="relative w-full h-full overflow-hidden">
                  <div className="grid grid-cols-8 grid-rows-8 w-full h-full">
                    {orderedRanks.map((rank) =>
                      orderedFiles.map((file) => {
                        const square = `${file}${rank}` as Square;
                        const fileNum = FILES.indexOf(file);
                        const rankNum = RANKS.indexOf(rank);
                        const isLight = (fileNum + rankNum) % 2 === 0;
                        const isSelected = selectedSquare === square;
                        const isLastFrom = lastMove?.from === square;
                        const isLastTo = lastMove?.to === square;
                        const isHint =
                          hintSquares?.from === square || hintSquares?.to === square;
                        const isCheckedKing = status.checkedKingSquare === square;
                        const legal = legalMap.get(square);

                        const isDragTarget = Boolean(
                          dragState && legal && dragState.hoveredSquare === square
                        );

                        const bg = isLight ? palette.light : palette.dark;
                        const squareClass = isLight ? palette.lightClass : palette.darkClass;

                        return (
                          <button
                            key={square}
                            type="button"
                            data-square={square}
                            aria-label={`Square ${square}${
                              legal ? (legal.isCapture ? ' capturable' : ' legal move') : ''
                            }`}
                            onPointerDown={(e) => handleSquarePointerDown(e, square)}
                            onClick={() => handleSquareClick(square)}
                            style={{ backgroundColor: bg }}
                            className={`relative w-full h-full flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-300 transition-colors duration-150 ${squareClass} ${
                              isCheckedKing ? 'cb-check-square' : ''
                            }`}
                          >
                            {(isLastFrom || isLastTo) && (
                              <span
                                aria-hidden="true"
                                className="absolute inset-0 bg-amber-400/34 pointer-events-none"
                              />
                            )}

                            {isHint && (
                              <span
                                aria-hidden="true"
                                data-testid={`hint-square-${square}`}
                                className="absolute inset-0 bg-sky-400/28 ring-2 ring-inset ring-sky-300/90 pointer-events-none z-10"
                              />
                            )}

                            {isDragTarget && (
                              <span
                                aria-hidden="true"
                                className="absolute inset-0 bg-emerald-400/30 ring-2 ring-inset ring-emerald-300 pointer-events-none z-10"
                              />
                            )}

                            {isSelected && (
                              <span
                                aria-hidden="true"
                                className="absolute inset-0 bg-amber-300/36 ring-2 ring-inset ring-amber-200/95 shadow-[inset_0_0_14px_rgba(251,191,36,0.48)] pointer-events-none"
                              />
                            )}

                            {showLegalDots && legal && !legal.isCapture && (
                              <span
                                aria-hidden="true"
                                data-testid={`legal-dot-${square}`}
                                className={`relative z-20 w-[28%] h-[28%] rounded-full cb-legal-dot pointer-events-none transition-transform duration-150 ${
                                  isDragTarget ? 'scale-125' : 'scale-100'
                                }`}
                              />
                            )}

                            {showLegalDots && legal && legal.isCapture && (
                              <span
                                aria-hidden="true"
                                data-testid={`capture-ring-${square}`}
                                className={`absolute inset-[6%] z-20 rounded-full border-[3.5px] border-rose-500/90 ring-2 ring-amber-300/70 cb-capture-ring pointer-events-none transition-transform duration-150 ${
                                  isDragTarget ? 'scale-105' : 'scale-100'
                                }`}
                              />
                            )}
                          </button>
                        );
                      })
                    )}
                  </div>

                  {/* Overhead-Left Directional Studio Lighting Sheen */}
                  <div
                    aria-hidden="true"
                    className={`absolute inset-0 pointer-events-none z-[5] ${palette.textureClass}`}
                  />
                </div>

                {/* Captured Piece Ghosts */}
                <AnimatePresence>
                  {capturedGhosts.map((ghost) => {
                    const { col, row } = squareToGrid(ghost.square, orientation);
                    return (
                      <motion.div
                        key={ghost.id}
                        initial={{ opacity: 0.9, scale: 1 }}
                        animate={{ opacity: 0, scale: 0.45 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.22, ease: 'easeOut' }}
                        style={{
                          left: `${col * 12.5}%`,
                          top: `${row * 12.5}%`,
                          width: '12.5%',
                          height: '12.5%',
                        }}
                        className="absolute z-10 flex items-center justify-center pointer-events-none"
                      >
                        <ChessPieceSvg
                          type={ghost.type}
                          color={ghost.color}
                          theme={pieceTheme}
                          className={`w-[92%] h-[92%] ${perspective3d ? 'cb-piece-3d-upright' : ''}`}
                        />
                      </motion.div>
                    );
                  })}
                </AnimatePresence>

                {/* Animated 3D Pieces (Unclipped Vertical Relief) */}
                <div className="absolute inset-0 pointer-events-none z-10">
                  {pieces.map((p) => {
                    const { col, row } = squareToGrid(p.square, orientation);
                    const isMoving = movingSquares.has(p.square);
                    const isBeingDragged = dragState?.from === p.square;
                    const isDragSnapped = dragDropSnapSquareRef.current === p.square;
                    const isSelectedPiece = selectedSquare === p.square && !isBeingDragged;

                    return (
                      <motion.div
                        key={p.id}
                        initial={false}
                        animate={{
                          left: `${col * 12.5}%`,
                          top: `${row * 12.5}%`,
                          opacity: isBeingDragged ? 0.2 : 1,
                        }}
                        transition={{
                          duration: isDragSnapped ? 0.045 : 0.21,
                          ease: [0.16, 1, 0.3, 1],
                        }}
                        style={{
                          width: '12.5%',
                          height: '12.5%',
                        }}
                        className={`absolute flex items-center justify-center ${
                          isMoving || isSelectedPiece ? 'z-30' : 'z-10'
                        }`}
                      >
                        <motion.div
                          key={isMoving ? `bounce-${p.id}-${p.square}-${fen}` : `rest-${p.id}`}
                          initial={false}
                          animate={
                            isMoving
                              ? {
                                  scale: isDragSnapped
                                    ? [1.14, 0.95, 1.02, 1]
                                    : [1, 1.14, 0.95, 1.02, 1],
                                  y: isDragSnapped ? [-5, 1.5, 0] : [0, -9, 1.5, 0],
                                }
                              : isSelectedPiece
                              ? { scale: 1.09, y: -5 }
                              : { scale: 1, y: 0 }
                          }
                          transition={{
                            duration: isMoving ? (isDragSnapped ? 0.22 : 0.28) : 0.16,
                            ease: 'easeOut',
                          }}
                          className={`w-[92%] h-[92%] flex items-center justify-center ${
                            perspective3d ? 'cb-piece-3d-upright' : ''
                          } ${
                            isMoving || isSelectedPiece
                              ? 'drop-shadow-[6px_14px_10px_rgba(0,0,0,0.62)]'
                              : ''
                          }`}
                        >
                          <ChessPieceSvg
                            type={p.type}
                            color={p.color}
                            theme={pieceTheme}
                            className="w-full h-full"
                          />
                        </motion.div>
                      </motion.div>
                    );
                  })}
                </div>

                {/* Floating Dragged Piece */}
                {dragState && dragState.boardSize > 0 && (
                  <div
                    data-testid="dragged-piece-overlay"
                    aria-hidden="true"
                    style={{
                      width: dragState.boardSize / 8,
                      height: dragState.boardSize / 8,
                      transform: `translate3d(${dragState.relX - dragState.boardSize / 16}px, ${
                        dragState.relY - dragState.boardSize / 16
                      }px, 0) scale(1.18)`,
                    }}
                    className="absolute top-0 left-0 z-40 flex items-center justify-center pointer-events-none drop-shadow-[10px_18px_16px_rgba(0,0,0,0.65)]"
                  >
                    <ChessPieceSvg
                      type={dragState.type}
                      color={dragState.color}
                      theme={pieceTheme}
                      className={`w-[94%] h-[94%] ${perspective3d ? 'cb-piece-3d-upright' : ''}`}
                    />
                  </div>
                )}
              </div>

              {/* Right Frame Ranks (8-1) mirroring Left Rim */}
              {showCoordinates && (
                <div
                  aria-hidden="true"
                  className="w-3.5 sm:w-4.5 grid grid-rows-8 shrink-0 select-none"
                >
                  {orderedRanks.map((rank) => (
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

            {/* Bottom Frame Files (A-H) */}
            {showCoordinates && (
              <div className="flex items-center">
                <div className="w-3.5 sm:w-4.5 shrink-0" />
                <div
                  aria-hidden="true"
                  data-testid="board-coords-files"
                  className="flex-1 h-4 sm:h-4.5 grid grid-cols-8 select-none"
                >
                  {orderedFiles.map((file) => (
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

        {/* Extruded 3D Front Wood Slab Edge + Integrated Sub-Panel Text */}
        {perspective3d && (
          <div
            data-testid="board-3d-thickness"
            style={{ backgroundImage: palette.slabGradient }}
            className="mx-auto w-full h-7 sm:h-8 rounded-b-[5px] border-x border-b border-black/90 shadow-[0_24px_42px_rgba(0,0,0,0.88)] relative overflow-hidden flex items-center justify-between px-4 sm:px-6"
          >
            {/* Beveled Front Chamfer Catchlight & Side Corner Shadows */}
            <div className="absolute inset-x-0 top-0 h-[1.5px] bg-[#E8C597]/45" />
            <div className="absolute inset-y-0 left-0 w-2.5 bg-gradient-to-r from-black/45 to-transparent" />
            <div className="absolute inset-y-0 right-0 w-2.5 bg-gradient-to-l from-black/55 to-transparent" />
            {frontPanel && (
              <div
                data-testid="board-bottom-subpanel"
                className="relative z-10 w-full flex items-center justify-between gap-2 text-[10px] sm:text-xs font-medium tracking-wide text-[#D4CCC3]"
              >
                <span data-testid="board-level-label" className="uppercase truncate">
                  {frontPanel.leftText}
                </span>
                <span data-testid="board-turn-label" className="italic tabular-nums shrink-0">
                  {frontPanel.rightText}
                </span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
