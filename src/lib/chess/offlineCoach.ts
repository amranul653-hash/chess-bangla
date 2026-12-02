import { Chess, type Move, type PieceSymbol, type Square } from 'chess.js';
import type { Language, PlayerColor } from '../../types/chess';

export type GamePhase = 'opening' | 'middlegame' | 'endgame';

export interface ThreatenedPieceInfo {
  square: Square;
  piece: PieceSymbol;
  color: PlayerColor;
  attackers: Square[];
  defenders: Square[];
  lowestAttackerPiece: PieceSymbol;
  isUndefended: boolean;
  isUnfavorableTrade: boolean;
}

export interface MoveCandidateInfo {
  san: string;
  from: Square;
  to: Square;
  piece: PieceSymbol;
  captured?: PieceSymbol;
  promotion?: PieceSymbol;
  isCheck: boolean;
  isCheckmate: boolean;
  isCastle: boolean;
  controlsCenter: boolean;
  reasonBn: string;
  reasonEn: string;
}

export interface OfflinePositionAnalysis {
  fen: string;
  validFen: boolean;
  turn: PlayerColor;
  legalMovesCount: number;
  inCheck: boolean;
  isCheckmate: boolean;
  isStalemate: boolean;
  isDraw: boolean;
  isGameOver: boolean;
  movesCount: number;
  phase: GamePhase;
  material: {
    white: number;
    black: number;
    diffWhite: number;
  };
  centerControl: {
    whiteOccupiedOrAttacked: number;
    blackOccupiedOrAttacked: number;
  };
  playerThreats: ThreatenedPieceInfo[];
  opponentHangingTargets: ThreatenedPieceInfo[];
  bestMove: MoveCandidateInfo | null;
}

export interface OfflineCoachContext {
  fen?: string | null;
  movesCount?: number;
  playerColor?: PlayerColor;
  isLiveBoard?: boolean;
}

export interface QuickCoachPrompt {
  id: 'best_move' | 'threats' | 'position' | 'tip';
  labelBn: string;
  labelEn: string;
}

export const QUICK_COACH_PROMPTS: QuickCoachPrompt[] = [
  {
    id: 'best_move',
    labelBn: 'এখন কোন চাল দেওয়া ভালো?',
    labelEn: 'What is the best move now?',
  },
  {
    id: 'threats',
    labelBn: 'আমার কোন গুটি বিপদে আছে?',
    labelEn: 'Which piece is in danger?',
  },
  {
    id: 'position',
    labelBn: 'বর্তমান পজিশন কেমন?',
    labelEn: 'How is the current position?',
  },
  {
    id: 'tip',
    labelBn: 'আমাকে একটি টিপস দিন',
    labelEn: 'Give me a chess tip',
  },
];

const PIECE_POINTS: Record<PieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

const PIECE_SCORE_CP: Record<PieceSymbol, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 0,
};

const PIECE_NAME_BN: Record<PieceSymbol, string> = {
  p: 'বোড়ে',
  n: 'ঘোড়া',
  b: 'হাতি',
  r: 'নৌকা',
  q: 'মন্ত্রী',
  k: 'রাজা',
};

const PIECE_NAME_EN: Record<PieceSymbol, string> = {
  p: 'Pawn',
  n: 'Knight',
  b: 'Bishop',
  r: 'Rook',
  q: 'Queen',
  k: 'King',
};

const CENTER_SQUARES: Square[] = ['d4', 'e4', 'd5', 'e5'];
const CENTER_SET = new Set<string>(CENTER_SQUARES);
const EXTENDED_CENTER_SET = new Set<string>([
  'c3', 'd3', 'e3', 'f3',
  'c4', 'f4',
  'c5', 'f5',
  'c6', 'd6', 'e6', 'f6',
]);

function safeCreateChess(fen?: string | null): { chess: Chess; validFen: boolean } {
  if (fen && fen.trim()) {
    try {
      return { chess: new Chess(fen), validFen: true };
    } catch {
      return { chess: new Chess(), validFen: false };
    }
  }
  return { chess: new Chess(), validFen: true };
}

function findThreatenedPieces(chess: Chess, defenderColor: PlayerColor): ThreatenedPieceInfo[] {
  const attackerColor: PlayerColor = defenderColor === 'w' ? 'b' : 'w';
  const list: ThreatenedPieceInfo[] = [];

  for (const row of chess.board()) {
    for (const cell of row) {
      if (!cell || cell.color !== defenderColor || cell.type === 'k') continue;
      const attackers = chess.attackers(cell.square, attackerColor);
      if (attackers.length === 0) continue;

      const defenders = chess.attackers(cell.square, defenderColor);
      let lowestAttackerPiece: PieceSymbol = 'q';
      let lowestVal = Infinity;

      for (const attSq of attackers) {
        const attPiece = chess.get(attSq);
        if (!attPiece) continue;
        const val = PIECE_SCORE_CP[attPiece.type] || 1000;
        if (val < lowestVal) {
          lowestVal = val;
          lowestAttackerPiece = attPiece.type;
        }
      }

      const myVal = PIECE_SCORE_CP[cell.type] || 100;
      const isUndefended = defenders.length === 0;
      const isUnfavorableTrade = lowestVal < myVal;

      if (isUndefended || isUnfavorableTrade) {
        list.push({
          square: cell.square,
          piece: cell.type,
          color: defenderColor,
          attackers,
          defenders,
          lowestAttackerPiece,
          isUndefended,
          isUnfavorableTrade,
        });
      }
    }
  }

  return list.sort((a, b) => PIECE_POINTS[b.piece] - PIECE_POINTS[a.piece]);
}

function classifyPhase(chess: Chess, movesCount: number): GamePhase {
  let totalNonKingPoints = 0;
  let queensCount = 0;
  let totalPieces = 0;

  for (const row of chess.board()) {
    for (const cell of row) {
      if (!cell) continue;
      totalPieces++;
      if (cell.type !== 'k') {
        totalNonKingPoints += PIECE_POINTS[cell.type];
      }
      if (cell.type === 'q') queensCount++;
    }
  }

  if (totalPieces <= 12 || (queensCount === 0 && totalNonKingPoints <= 26) || totalNonKingPoints <= 20) {
    return 'endgame';
  }
  if (movesCount <= 12 && totalNonKingPoints >= 64) {
    return 'opening';
  }
  return 'middlegame';
}

function scoreMoveDetailed(chess: Chess, move: Move, phase: GamePhase): number {
  let score = 0;
  if (move.san.includes('#')) return 100000;
  if (move.san.includes('+')) score += 170;
  if (move.promotion) score += 780;

  if (move.captured) {
    const capVal = PIECE_SCORE_CP[move.captured] ?? 100;
    const moverVal = PIECE_SCORE_CP[move.piece] ?? 100;
    // Check whether destination is defended by opponent after moving
    chess.move(move);
    const opponentColor = chess.turn();
    const recapturers = chess.attackers(move.to, opponentColor);
    chess.undo();
    if (recapturers.length === 0) {
      score += 320 + capVal;
    } else {
      score += 180 + (capVal - moverVal * 0.85);
    }
  }

  const isCastle = move.san === 'O-O' || move.san === 'O-O-O';
  if (isCastle) score += 155;

  if (CENTER_SET.has(move.to)) score += 95;
  else if (EXTENDED_CENTER_SET.has(move.to)) score += 50;

  // Opening development bonus
  if (phase === 'opening') {
    if ((move.piece === 'n' || move.piece === 'b') && (move.from[1] === '1' || move.from[1] === '8')) {
      score += 80;
      if (move.to[0] === 'a' || move.to[0] === 'h') score -= 45;
    }
    if (move.piece === 'q' && (move.from === 'd1' || move.from === 'd8')) {
      score -= 35; // avoid premature queen sorties unless winning material
    }
    if (move.piece === 'p' && (move.from[0] === 'a' || move.from[0] === 'h')) {
      score -= 40;
    }
  }

  // Endgame king activation and pawn push bonus
  if (phase === 'endgame') {
    if (move.piece === 'k' && EXTENDED_CENTER_SET.has(move.to)) {
      score += 70;
    }
    if (move.piece === 'p') {
      const rankNum = Number(move.to[1]);
      const advancement = move.color === 'w' ? rankNum : 9 - rankNum;
      score += advancement * 14;
    }
  }

  // Save a threatened piece if we are moving it out of danger!
  const myColor = move.color;
  const oppColor: PlayerColor = myColor === 'w' ? 'b' : 'w';
  if (move.piece !== 'k' && chess.isAttacked(move.from, oppColor)) {
    const defendersBefore = chess.attackers(move.from, myColor).length;
    if (defendersBefore === 0) {
      score += (PIECE_SCORE_CP[move.piece] ?? 100) * 0.45;
    }
  }

  // 1-ply safety check on destination square
  chess.move(move);
  const opponentAfter = chess.turn();
  const oppAttackers = chess.attackers(move.to, opponentAfter);
  const myDefenders = chess.attackers(move.to, myColor);
  if (oppAttackers.length > 0 && move.piece !== 'k') {
    let minAttVal = Infinity;
    for (const sq of oppAttackers) {
      const p = chess.get(sq);
      if (p) minAttVal = Math.min(minAttVal, PIECE_SCORE_CP[p.type] || 1000);
    }
    const myVal = PIECE_SCORE_CP[move.piece] ?? 100;
    if (myDefenders.length === 0) {
      score -= myVal * 0.85;
    } else if (minAttVal < myVal) {
      score -= (myVal - minAttVal) * 0.75;
    }
  }
  chess.undo();

  return score;
}

function buildMoveReason(
  move: Move,
  phase: GamePhase
): { reasonBn: string; reasonEn: string } {
  const pieceBn = PIECE_NAME_BN[move.piece];
  const pieceEn = PIECE_NAME_EN[move.piece];
  const isCastle = move.san === 'O-O' || move.san === 'O-O-O';
  const controlsCenter = CENTER_SET.has(move.to);

  if (move.san.includes('#')) {
    return {
      reasonBn: `এই চালে সরাসরি চেকম্যাট হয়ে খেলা জিতে যাবেন!`,
      reasonEn: `This move delivers an immediate checkmate to win the game!`,
    };
  }
  if (move.promotion) {
    return {
      reasonBn: `বোড়েটি ${move.to} ঘরে পৌঁছে শক্তিশালী গুটিতে প্রোমোট হবে।`,
      reasonEn: `Promotes your pawn on ${move.to} into a major attacking piece.`,
    };
  }
  if (move.captured && move.san.includes('+')) {
    const capBn = PIECE_NAME_BN[move.captured];
    const capEn = PIECE_NAME_EN[move.captured];
    return {
      reasonBn: `${move.to} ঘরে প্রতিপক্ষের ${capBn} কেটে সরাসরি কিস্তি (Check) দেওয়া যায়!`,
      reasonEn: `Captures the opponent's ${capEn} on ${move.to} with Check!`,
    };
  }
  if (move.captured) {
    const capBn = PIECE_NAME_BN[move.captured];
    const capEn = PIECE_NAME_EN[move.captured];
    return {
      reasonBn: `${move.to} ঘরে প্রতিপক্ষের ${capBn} কেটে ম্যাটেরিয়াল সুবিধা নেওয়া যাবে।`,
      reasonEn: `Captures the opponent's ${capEn} on ${move.to} to win material.`,
    };
  }
  if (move.san.includes('+')) {
    return {
      reasonBn: `${pieceBn} দিয়ে ${move.to} ঘরে কিস্তি (Check) দিয়ে প্রতিপক্ষকে চাপে রাখুন।`,
      reasonEn: `Checks the opponent's King with your ${pieceEn} on ${move.to} to seize initiative.`,
    };
  }
  if (isCastle) {
    return {
      reasonBn: `ক্যাসলিং করে রাজাকে নিরাপদ ঘরে নিন এবং নৌকাকে খেলায় সক্রিয় করুন।`,
      reasonEn: `Castles your King to safety while connecting and activating the Rook.`,
    };
  }
  if (controlsCenter) {
    return {
      reasonBn: `${pieceBn} দিয়ে বোর্ডের গুরুত্বপূর্ণ কেন্দ্র (${move.to}) দখল ও নিয়ন্ত্রণ করা যাবে।`,
      reasonEn: `Claims key central control on ${move.to} with your ${pieceEn}.`,
    };
  }
  if (phase === 'opening' && (move.piece === 'n' || move.piece === 'b')) {
    return {
      reasonBn: `ওপেনিংয়ে ${pieceBn} দ্রুত ${move.to} ঘরে ডেভেলপ করলে মধ্যমাঠ শক্তিশালী হয়।`,
      reasonEn: `Develops your ${pieceEn} actively to ${move.to} in the opening.`,
    };
  }
  return {
    reasonBn: `${pieceBn}টি ${move.from} থেকে ${move.to} ঘরে নিলে অবস্থান আরও সুরক্ষিত ও সক্রিয় হবে।`,
    reasonEn: `Improves your ${pieceEn} placement from ${move.from} to ${move.to}.`,
  };
}

export function analyzeBoardWithCoach(
  fen?: string | null,
  options: { movesCount?: number; playerColor?: PlayerColor } = {}
): OfflinePositionAnalysis {
  const { chess, validFen } = safeCreateChess(fen);
  const turn = chess.turn();
  const legalMoves = chess.moves({ verbose: true }) as Move[];
  const inCheck = chess.inCheck();
  const isCheckmate = chess.isCheckmate();
  const isStalemate = chess.isStalemate();
  const isDraw = chess.isDraw();
  const isGameOver = chess.isGameOver();

  const estimatedFullMove = chess.moveNumber();
  const movesCount =
    typeof options.movesCount === 'number'
      ? options.movesCount
      : Math.max(0, (estimatedFullMove - 1) * 2 + (turn === 'b' ? 1 : 0));

  let whitePoints = 0;
  let blackPoints = 0;
  for (const row of chess.board()) {
    for (const sq of row) {
      if (!sq) continue;
      const pts = PIECE_POINTS[sq.type];
      if (sq.color === 'w') whitePoints += pts;
      else blackPoints += pts;
    }
  }

  let whiteCenter = 0;
  let blackCenter = 0;
  for (const sq of CENTER_SQUARES) {
    const piece = chess.get(sq);
    if (piece?.color === 'w' || chess.isAttacked(sq, 'w')) whiteCenter++;
    if (piece?.color === 'b' || chess.isAttacked(sq, 'b')) blackCenter++;
  }

  const phase = classifyPhase(chess, movesCount);
  const targetPlayerColor: PlayerColor = options.playerColor ?? turn;
  const opponentColor: PlayerColor = targetPlayerColor === 'w' ? 'b' : 'w';

  const playerThreats = findThreatenedPieces(chess, targetPlayerColor);
  const opponentHangingTargets = findThreatenedPieces(chess, opponentColor).filter(
    (item) => item.isUndefended
  );

  let bestMove: MoveCandidateInfo | null = null;
  if (legalMoves.length > 0) {
    let topMove = legalMoves[0];
    let topScore = -Infinity;
    for (const m of legalMoves) {
      const s = scoreMoveDetailed(chess, m, phase);
      if (s > topScore) {
        topScore = s;
        topMove = m;
      }
    }
    const reasons = buildMoveReason(topMove, phase);
    bestMove = {
      san: topMove.san,
      from: topMove.from,
      to: topMove.to,
      piece: topMove.piece,
      captured: topMove.captured,
      promotion: topMove.promotion,
      isCheck: topMove.san.includes('+') || topMove.san.includes('#'),
      isCheckmate: topMove.san.includes('#'),
      isCastle: topMove.san === 'O-O' || topMove.san === 'O-O-O',
      controlsCenter: CENTER_SET.has(topMove.to),
      reasonBn: reasons.reasonBn,
      reasonEn: reasons.reasonEn,
    };
  }

  return {
    fen: chess.fen(),
    validFen,
    turn,
    legalMovesCount: legalMoves.length,
    inCheck,
    isCheckmate,
    isStalemate,
    isDraw,
    isGameOver,
    movesCount,
    phase,
    material: {
      white: whitePoints,
      black: blackPoints,
      diffWhite: whitePoints - blackPoints,
    },
    centerControl: {
      whiteOccupiedOrAttacked: whiteCenter,
      blackOccupiedOrAttacked: blackCenter,
    },
    playerThreats,
    opponentHangingTargets,
    bestMove,
  };
}

export type CoachQuestionIntent =
  | 'best_move'
  | 'threats'
  | 'position'
  | 'tip'
  | 'check'
  | 'castling'
  | 'opening'
  | 'endgame'
  | 'tactics'
  | 'general';

export function detectCoachIntent(rawText: string): CoachQuestionIntent {
  const q = rawText.trim().toLowerCase();

  // Exact quick-tap matches first
  if (
    q.includes('কোন চাল') ||
    q.includes('সেরা চাল') ||
    q.includes('ভালো চাল') ||
    q.includes('best move') ||
    q.includes('what move') ||
    q.includes('which move') ||
    q.includes('suggest') ||
    q.includes('hint') ||
    q.includes('ইঙ্গিত') ||
    q.includes('kon chal') ||
    q.includes('ki chal')
  ) {
    return 'best_move';
  }

  if (
    q.includes('বিপদ') ||
    q.includes('হুমকি') ||
    q.includes('অরক্ষিত') ||
    q.includes('threat') ||
    q.includes('danger') ||
    q.includes('hanging') ||
    q.includes('attacked') ||
    q.includes('in danger') ||
    q.includes('safe')
  ) {
    return 'threats';
  }

  if (
    q.includes('পজিশন') ||
    q.includes('অবস্থান') ||
    q.includes('ম্যাটেরিয়াল') ||
    q.includes('কেমন') ||
    q.includes('position') ||
    q.includes('eval') ||
    q.includes('material') ||
    q.includes('score') ||
    q.includes('ahead') ||
    q.includes('winning') ||
    q.includes('center') ||
    q.includes('কেন্দ্র')
  ) {
    return 'position';
  }

  if (
    q.includes('টিপস') ||
    q.includes('পরামর্শ') ||
    q.includes('কৌশল') ||
    q.includes('tip') ||
    q.includes('advice') ||
    q.includes('plan') ||
    q.includes('strategy')
  ) {
    return 'tip';
  }

  if (q.includes('ক্যাসল') || q.includes('castle') || q.includes('castling')) {
    return 'castling';
  }

  if (q.includes('কিস্তি') || q.includes('মাত') || q.includes('চেক') || q.includes('check')) {
    return 'check';
  }

  if (q.includes('ওপেনিং') || q.includes('opening') || q.includes('open')) {
    return 'opening';
  }

  if (q.includes('এন্ডগেম') || q.includes('endgame') || q.includes('promote') || q.includes('প্রোমোশন')) {
    return 'endgame';
  }

  if (
    q.includes('ফর্ক') ||
    q.includes('পিন') ||
    q.includes('ট্যাকটিক') ||
    q.includes('fork') ||
    q.includes('pin') ||
    q.includes('skewer') ||
    q.includes('tactic')
  ) {
    return 'tactics';
  }

  // Single word "move" or "চাল"
  if (/\bmove\b/.test(q) || q.includes('চাল')) {
    return 'best_move';
  }

  return 'general';
}

function formatBestMoveReply(
  analysis: OfflinePositionAnalysis,
  language: Language
): string {
  const turnBn = analysis.turn === 'w' ? 'সাদা' : 'কালো';
  const turnEn = analysis.turn === 'w' ? 'White' : 'Black';

  if (analysis.isCheckmate) {
    return language === 'bn'
      ? `বোর্ডে ইতিমধ্যেই চেকম্যাট হয়ে গেছে! নতুন খেলা শুরু করে আবার অনুশীলন করতে পারেন।`
      : `The game is already over by checkmate! Start a new match to keep practicing.`;
  }
  if (analysis.isStalemate || analysis.isDraw) {
    return language === 'bn'
      ? `এই অবস্থানটি ড্র (স্টেলমেট/অপর্যাপ্ত গুটি) অবস্থায় আছে।`
      : `This position is already a draw (stalemate or insufficient material).`;
  }
  if (!analysis.bestMove) {
    return language === 'bn'
      ? `বর্তমান বোর্ডে আর কোনো বৈধ চাল বাকি নেই।`
      : `There are no legal moves left on the board.`;
  }

  const m = analysis.bestMove;
  const checkAlertBn = analysis.inCheck
    ? `সতর্কতা: ${turnBn} রাজা এখন কিস্তিতে (Check) আছেন — তাই কিস্তি কাটানো জরুরি।\n`
    : '';
  const checkAlertEn = analysis.inCheck
    ? `Alert: The ${turnEn} King is currently in Check, so resolving the check comes first.\n`
    : '';

  if (language === 'bn') {
    return `${checkAlertBn}সেরা চাল প্রস্তাব: **${m.san}** (\`${m.from} → ${m.to}\`)\n* কারণ: ${m.reasonBn}\n* বর্তমান চালে মোট ${analysis.legalMovesCount}টি বৈধ চাল রয়েছে।`;
  }
  return `${checkAlertEn}Recommended move for ${turnEn}: **${m.san}** (\`${m.from} → ${m.to}\`)\n* Why: ${m.reasonEn}\n* ${analysis.legalMovesCount} legal moves are available right now.`;
}

function formatThreatsReply(
  analysis: OfflinePositionAnalysis,
  context: OfflineCoachContext,
  language: Language
): string {
  const checkedColor = context.playerColor ?? analysis.turn;
  const sideBn = checkedColor === 'w' ? 'সাদা' : 'কালো';
  const sideEn = checkedColor === 'w' ? 'White' : 'Black';

  const lines: string[] = [];

  if (analysis.inCheck && analysis.turn === checkedColor) {
    lines.push(
      language === 'bn'
        ? `🚨 **রাজা কিস্তিতে!** আপনার ${sideBn} রাজা এখন সরাসরি আক্রমণের মুখে।`
        : `🚨 **King in Check!** Your ${sideEn} King is directly under attack.`
    );
  }

  if (analysis.playerThreats.length > 0) {
    if (language === 'bn') {
      lines.push(`⚠️ **বিপদে থাকা আপনার (${sideBn}) গুটি:**`);
      for (const t of analysis.playerThreats.slice(0, 3)) {
        const pName = PIECE_NAME_BN[t.piece];
        const attName = PIECE_NAME_BN[t.lowestAttackerPiece];
        const statusDesc = t.isUndefended
          ? 'একদম অরক্ষিত (কোনো ডিফেন্ডার নেই)'
          : `কম মানের ${attName} (${t.attackers[0]}) দিয়ে আক্রমণের মুখে`;
        lines.push(`* **${t.square}** ঘরের ${pName} — ${statusDesc}।`);
      }
      lines.push(`* পরামর্শ: গুটিটি নিরাপদ ঘরে সরান অথবা অন্য গুটি দিয়ে সাপোর্ট দিন।`);
    } else {
      lines.push(`⚠️ **Your (${sideEn}) pieces under threat:**`);
      for (const t of analysis.playerThreats.slice(0, 3)) {
        const pName = PIECE_NAME_EN[t.piece];
        const attName = PIECE_NAME_EN[t.lowestAttackerPiece];
        const statusDesc = t.isUndefended
          ? `completely undefended (attacked from ${t.attackers[0]})`
          : `attacked by a lower-value ${attName} on ${t.attackers[0]}`;
        lines.push(`* ${pName} on **${t.square}** — ${statusDesc}.`);
      }
      lines.push(`* Tip: Move the threatened piece to safety or defend it right away.`);
    }
  } else if (!(analysis.inCheck && analysis.turn === checkedColor)) {
    lines.push(
      language === 'bn'
        ? `✅ দারুণ খবর! আপনার (${sideBn}) কোনো অরক্ষিত গুটি এই মুহূর্তে সরাসরি বিপদে নেই।`
        : `✅ Good news! None of your (${sideEn}) pieces are hanging or unfavorably attacked right now.`
    );
  }

  if (analysis.opponentHangingTargets.length > 0) {
    const target = analysis.opponentHangingTargets[0];
    if (language === 'bn') {
      lines.push(
        `🎯 সুযোগ: প্রতিপক্ষের **${target.square}** ঘরের ${PIECE_NAME_BN[target.piece]}টি অরক্ষিত অবস্থায় আছে—সুযোগ পেলে কাটতে পারেন!`
      );
    } else {
      lines.push(
        `🎯 Opportunity: Opponent's ${PIECE_NAME_EN[target.piece]} on **${target.square}** is undefended—look for a clean capture!`
      );
    }
  }

  return lines.join('\n');
}

function formatPositionReply(
  analysis: OfflinePositionAnalysis,
  language: Language
): string {
  const phaseLabelBn: Record<GamePhase, string> = {
    opening: 'ওপেনিং (Opening)',
    middlegame: 'মিডলগেম (Middlegame)',
    endgame: 'এন্ডগেম (Endgame)',
  };
  const phaseLabelEn: Record<GamePhase, string> = {
    opening: 'Opening',
    middlegame: 'Middlegame',
    endgame: 'Endgame',
  };

  const diff = analysis.material.diffWhite;
  let matSummaryBn = `সমান ম্যাটেরিয়াল (${analysis.material.white} - ${analysis.material.black})`;
  let matSummaryEn = `Equal material (${analysis.material.white} vs ${analysis.material.black})`;
  if (diff > 0) {
    matSummaryBn = `সাদা **+${diff} পয়েন্টে** এগিয়ে (${analysis.material.white} বনাম ${analysis.material.black})`;
    matSummaryEn = `White leads by **+${diff} points** (${analysis.material.white} vs ${analysis.material.black})`;
  } else if (diff < 0) {
    matSummaryBn = `কালো **+${Math.abs(diff)} পয়েন্টে** এগিয়ে (${analysis.material.black} বনাম ${analysis.material.white})`;
    matSummaryEn = `Black leads by **+${Math.abs(diff)} points** (${analysis.material.black} vs ${analysis.material.white})`;
  }

  const wC = analysis.centerControl.whiteOccupiedOrAttacked;
  const bC = analysis.centerControl.blackOccupiedOrAttacked;
  const centerBn =
    wC > bC
      ? `কেন্দ্র (d4/d5/e4/e5) নিয়ন্ত্রণে সাদা এগিয়ে (${wC}/4 বনাম ${bC}/4)`
      : bC > wC
      ? `কেন্দ্র (d4/d5/e4/e5) নিয়ন্ত্রণে কালো এগিয়ে (${bC}/4 বনাম ${wC}/4)`
      : `কেন্দ্রের নিয়ন্ত্রণে দু'পক্ষ সমান (${wC}/4)`;
  const centerEn =
    wC > bC
      ? `White holds stronger center control (${wC}/4 vs ${bC}/4)`
      : bC > wC
      ? `Black holds stronger center control (${bC}/4 vs ${wC}/4)`
      : `Center control (d4/d5/e4/e5) is balanced (${wC}/4 each)`;

  const statusBn = analysis.isCheckmate
    ? 'ফলাফল: **চেকম্যাট**'
    : analysis.inCheck
    ? `সতর্কতা: **${analysis.turn === 'w' ? 'সাদা' : 'কালো'} কিস্তিতে (Check)**`
    : `পরবর্তী চাল: **${analysis.turn === 'w' ? 'সাদা' : 'কালো'}** (${analysis.legalMovesCount}টি বৈধ চাল)`;

  const statusEn = analysis.isCheckmate
    ? 'Status: **Checkmate**'
    : analysis.inCheck
    ? `Status: **${analysis.turn === 'w' ? 'White' : 'Black'} is in Check**`
    : `Turn: **${analysis.turn === 'w' ? 'White' : 'Black'}** (${analysis.legalMovesCount} legal moves)`;

  if (language === 'bn') {
    return [
      `📊 **বোর্ড বিশ্লেষণ (${phaseLabelBn[analysis.phase]})**`,
      `* ${statusBn}`,
      `* ম্যাটেরিয়াল: ${matSummaryBn}`,
      `* কেন্দ্র নিয়ন্ত্রণ: ${centerBn}`,
    ].join('\n');
  }

  return [
    `📊 **Position Evaluation (${phaseLabelEn[analysis.phase]})**`,
    `* ${statusEn}`,
    `* Material: ${matSummaryEn}`,
    `* Center: ${centerEn}`,
  ].join('\n');
}

function formatContextualTipReply(
  analysis: OfflinePositionAnalysis,
  context: OfflineCoachContext,
  language: Language
): string {
  const checkedColor = context.playerColor ?? analysis.turn;

  if (analysis.inCheck && analysis.turn === checkedColor) {
    return language === 'bn'
      ? `💡 **জরুরি টিপস:** আপনার রাজা কিস্তিতে আছেন। ৩টি উপায় দেখুন: আক্রমণকারী গুটি কাটা, মাঝখানে গুটি দেওয়া, অথবা রাজাকে নিরাপদ ঘরে সরানো।`
      : `💡 **Urgent Tip:** Your King is in check. Look at all 3 ways out: capture the checker, block the check, or step the King to safety.`;
  }

  if (analysis.playerThreats.length > 0) {
    const topThreat = analysis.playerThreats[0];
    return language === 'bn'
      ? `💡 **সুরক্ষা টিপস:** আপনার ${topThreat.square} ঘরের ${PIECE_NAME_BN[topThreat.piece]}টি ঝুঁকিতে আছে। আক্রমণে যাওয়ার আগে অরক্ষিত গুটি বাঁচান!`
      : `💡 **Safety Tip:** Your ${PIECE_NAME_EN[topThreat.piece]} on ${topThreat.square} is under pressure. Protect or relocate threatened pieces before attacking.`;
  }

  if (analysis.phase === 'opening') {
    return language === 'bn'
      ? `💡 **ওপেনিং টিপস (চাল #${analysis.movesCount}):** ৩টি গোল্ডেন নিয়ম মেনে চলুন—\n* ১. কেন্দ্রের ঘর (` +
          '`e4, d4, e5, d5`' +
          `) নিয়ন্ত্রণ করুন।\n* ২. ঘোড়া ও হাতি দ্রুত বের করুন (একই গুটি বারবার না চেলে)।\n* ৩. রাজাকে নিরাপদ করতে দ্রুত ক্যাসলিং করুন।`
      : `💡 **Opening Tip (Move ${analysis.movesCount}):** Follow the 3 golden opening habits:\n* 1. Fight for center squares (` +
          '`e4, d4, e5, d5`' +
          `).\n* 2. Develop Knights and Bishops before moving the Queen.\n* 3. Castle early to keep your King safe.`;
  }

  if (analysis.phase === 'endgame') {
    return language === 'bn'
      ? `💡 **এন্ডগেম টিপস:** বোর্ডে গুটি কম থাকায় এখন রাজা নিজেই শক্তিশালী যোদ্ধা! রাজাকে কেন্দ্রের দিকে এগিয়ে আনুন এবং মুক্ত বোড়েকে (Passed Pawn) প্রোমোশনের দিকে ঠেলে দিন।`
      : `💡 **Endgame Tip:** With fewer pieces left, your King becomes an active attacker! Centralize your King and push passed pawns toward promotion.`;
  }

  return language === 'bn'
    ? `💡 **মিডলগেম টিপস:** প্রতিপক্ষের প্রতিটি চালের পর ভাবুন—"ওরা এই চালে কী আক্রমণ করতে চায়?" আপনার নৌকাগুলো খোলা ফাইলে বসান এবং ডাবল-অ্যাটাক (Fork) বা পিনের সুযোগ খুঁজুন।`
    : `💡 **Middlegame Tip:** After every opponent move ask, "What does this threaten?" Place Rooks on open files and scan for forks and pins.`;
}

export function answerCoachQuestion(
  question: string,
  context: OfflineCoachContext = {},
  language: Language = 'bn'
): string {
  const analysis = analyzeBoardWithCoach(context.fen, {
    movesCount: context.movesCount,
    playerColor: context.playerColor,
  });
  const intent = detectCoachIntent(question);

  switch (intent) {
    case 'best_move':
      return formatBestMoveReply(analysis, language);

    case 'threats':
      return formatThreatsReply(analysis, context, language);

    case 'position':
      return formatPositionReply(analysis, language);

    case 'tip':
      return formatContextualTipReply(analysis, context, language);

    case 'castling':
      return language === 'bn'
        ? `🏰 **ক্যাসলিং (Castling) নিয়ম:**\n* রাজা ও নৌকার মধ্যে কোনো গুটি থাকা যাবে না এবং আগে এদের কোনোটি চাল দেওয়া যাবে না।\n* রাজা কিস্তিতে (Check) থাকলে বা যে ঘর দিয়ে যাবে সেটি আক্রান্ত থাকলে ক্যাসলিং অবৈধ।\n* বর্তমানে ${analysis.bestMove?.isCastle ? `আপনার জন্য **${analysis.bestMove.san}** চালটি বেশ ভালো!` : 'রাজা ও নৌকা প্রস্তুত থাকলে দ্রুত ক্যাসলিং করে ফেলুন।'}`
        : `🏰 **Castling Rules:**\n* Neither the King nor the chosen Rook may have moved earlier, and squares between them must be empty.\n* You cannot castle out of, through, or into Check.\n* ${analysis.bestMove?.isCastle ? `Right now **${analysis.bestMove.san}** looks strong on your board!` : 'Castle early to tuck your King away safely.'}`;

    case 'check':
      return analysis.inCheck
        ? language === 'bn'
          ? `👑 বোর্ডে এখন **কিস্তি (Check)** চলছে! ${analysis.turn === 'w' ? 'সাদা' : 'কালো'} রাজাকে রক্ষা করতে আক্রমণকারী গুটি কাটুন, পথ আটকে দিন অথবা রাজাকে নিরাপদ ঘরে নিন।${analysis.bestMove ? ` প্রস্তাবিত চাল: **${analysis.bestMove.san}**` : ''}`
          : `👑 **Check on the board!** ${analysis.turn === 'w' ? 'White' : 'Black'} must capture the attacker, block, or move the King.${analysis.bestMove ? ` Suggested reply: **${analysis.bestMove.san}**` : ''}`
        : language === 'bn'
        ? `👑 বর্তমানে কোনো রাজা কিস্তিতে নেই। চেকম্যাট করতে হলে প্রতিপক্ষের রাজাকে এমনভাবে ঘিরতে হবে যেন কোনো নিরাপদ ঘর বা রক্ষার উপায় না থাকে।`
        : `👑 Neither King is in check right now. Checkmate happens when a King is attacked and has no legal escape, block, or capture.`;

    case 'opening':
      return language === 'bn'
        ? `📖 **ওপেনিং গাইড:** শুরুতে ` + '`e4`' + ` বা ` + '`d4`' + ` দিয়ে কেন্দ্র দখল করুন, এরপর ঘোড়া ও হাতি বের করে দ্রুত ক্যাসলিং করুন।${analysis.bestMove ? `\n* বর্তমান বোর্ডে ভালো চাল: **${analysis.bestMove.san}** (${analysis.bestMove.reasonBn})` : ''}`
        : `📖 **Opening Guide:** Control the center with ` + '`e4`' + ` or ` + '`d4`' + `, develop Knights and Bishops quickly, and castle early.${analysis.bestMove ? `\n* Good move here: **${analysis.bestMove.san}** (${analysis.bestMove.reasonEn})` : ''}`;

    case 'endgame':
      return language === 'bn'
        ? `🏁 **এন্ডগেম গাইড:** খেলার শেষ ধাপে রাজাকে বোর্ডের কেন্দ্রের দিকে আনুন, প্রতিপক্ষের বিচ্ছিন্ন বোড়ে ধরুন এবং আপনার বোড়েকে শেষ সারিতে পৌঁছে মন্ত্রী বানান।`
        : `🏁 **Endgame Guide:** Bring your King toward the center as an active piece, target weak pawns, and escort your passed pawn to promotion.`;

    case 'tactics':
      return language === 'bn'
        ? `⚡ **দাবার ২টি সেরা ট্যাকটিক:**\n* **ফর্ক (Fork):** একটি গুটি (বিশেষ করে ঘোড়া বা বোড়ে) দিয়ে একসাথে প্রতিপক্ষের ২টি দামি গুটিকে আক্রমণ করা।\n* **পিন (Pin):** কোনো গুটিকে আক্রমণ করে আটকে দেওয়া, যাতে সেটি সরালে পেছনের রাজা বা মন্ত্রী বিপদে পড়ে।`
        : `⚡ **Two Essential Chess Tactics:**\n* **Fork:** Attacking two enemy pieces at the exact same time with one piece (Knights are famous for this!).\n* **Pin:** Attacking an enemy piece that cannot safely move because a higher-value piece (or King) sits behind it.`;

    case 'general':
    default: {
      const topMoveLineBn = analysis.bestMove
        ? `সেরা প্রস্তাবিত চাল: **${analysis.bestMove.san}** (${analysis.bestMove.from} → ${analysis.bestMove.to})।`
        : '';
      const topMoveLineEn = analysis.bestMove
        ? `Suggested move: **${analysis.bestMove.san}** (${analysis.bestMove.from} → ${analysis.bestMove.to}).`
        : '';
      if (language === 'bn') {
        return `আমি **কোচ আরিফ**—আপনার অফলাইন দাবার কোচ! ${
          context.isLiveBoard
            ? 'আমি সরাসরি আপনার বর্তমান বোর্ডটি দেখছি।'
            : 'স্ট্যান্ডার্ড বোর্ডের ওপর ভিত্তি করে পরামর্শ দিচ্ছি।'
        }\n* ${formatPositionReply(analysis, 'bn').split('\n')[1]}\n* ${topMoveLineBn}\nউপরের বাটনে ট্যাপ করে চাল, বিপদ বা টিপস জানতে পারেন!`;
      }
      return `I'm **Coach Arif**—your free offline chess coach! ${
        context.isLiveBoard
          ? 'I am analyzing your live board right now.'
          : 'Analyzing the standard board position.'
      }\n* ${formatPositionReply(analysis, 'en').split('\n')[1]}\n* ${topMoveLineEn}\nTap any quick prompt above for instant moves, threat alerts, or tips!`;
    }
  }
}
