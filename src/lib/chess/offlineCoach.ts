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
  id: 'best_move' | 'threats' | 'position' | 'tip' | 'greeting' | 'openings_named';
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
  {
    id: 'greeting',
    labelBn: 'হাই কোচ! কেমন আছেন?',
    labelEn: 'Hi Coach! How are you?',
  },
  {
    id: 'openings_named',
    labelBn: 'সেরা ওপেনিং ও ট্যাকটিকস বলুন',
    labelEn: 'Tell me top chess openings',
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
  | 'greeting'
  | 'thanks_farewell'
  | 'who_are_you'
  | 'piece_values'
  | 'rules_special'
  | 'openings_named'
  | 'grandmasters_history'
  | 'rating_study'
  | 'check'
  | 'castling'
  | 'opening'
  | 'endgame'
  | 'tactics'
  | 'general';

function pickVariantIndex(rawText: string, movesCount: number, mod: number): number {
  let sum = movesCount;
  for (let i = 0; i < rawText.length; i++) {
    sum += rawText.charCodeAt(i);
  }
  return Math.abs(sum) % Math.max(1, mod);
}

export function detectCoachIntent(rawText: string): CoachQuestionIntent {
  const q = rawText.trim().toLowerCase();

  // Exact quick-tap & live-move queries first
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

  // Conversational greetings (e.g. "hi", "hello", "salam", "হাই কোচ! কেমন আছেন?")
  if (
    /\b(hi+|hey+|hello+|hlw|helo|yo|salam|assalamu\s*alaikum|salam\s*alaikum|namaskar|adab|kemon\s*ach[eo]|kmn\s*ach[eo]|ki\s*khobor|ki\s*obostha|good\s*(morning|afternoon|evening|day)|how\s*are\s*you)\b/i.test(
      q
    ) ||
    q.includes('হাই') ||
    q.includes('হ্যালো') ||
    q.includes('হেলো') ||
    q.includes('সালাম') ||
    q.includes('আসসালামু') ||
    q.includes('কেমন আছ') ||
    q.includes('কী খবর') ||
    q.includes('কি খবর') ||
    q.includes('কি অবস্থা') ||
    q.includes('শুভ সকাল') ||
    q.includes('শুভ সন্ধ্যা')
  ) {
    return 'greeting';
  }

  if (
    /\b(thanks?|thank\s*you|thx|tnx|dhonnobad|bye|goodbye|see\s*you|nice|awesome|great\s*help|shabash)\b/i.test(
      q
    ) ||
    q.includes('ধন্যবাদ') ||
    q.includes('থ্যাংকস') ||
    q.includes('আল্লাহ হাফেজ') ||
    q.includes('বিদায়') ||
    q.includes('দারুণ') ||
    q.includes('অসাধারণ') ||
    q.includes('সাবাশ')
  ) {
    return 'thanks_farewell';
  }

  if (
    /\b(who\s*are\s*you|your\s*name|about\s*you|tumi\s*ke|apni\s*ke|k\s*tumi|tomar\s*nam)\b/i.test(
      q
    ) ||
    q.includes('তুমি কে') ||
    q.includes('আপনি কে') ||
    q.includes('তোমার নাম') ||
    q.includes('আপনার নাম') ||
    q.includes('পরিচয়')
  ) {
    return 'who_are_you';
  }

  if (
    q.includes('পজিশন') ||
    q.includes('অবস্থান') ||
    q.includes('ম্যাটেরিয়াল') ||
    (q.includes('কেমন') && !q.includes('আছ')) ||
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

  if (q.includes('ক্যাসল') || q.includes('castle') || q.includes('castling')) {
    return 'castling';
  }

  if (
    q.includes('sicilian') ||
    q.includes('সিসিলিয়ান') ||
    q.includes('italian') ||
    q.includes('ইতালিয়ান') ||
    q.includes('ruy lopez') ||
    q.includes('spanish') ||
    q.includes('রুই লোপেজ') ||
    q.includes('french') ||
    q.includes('ফ্রেঞ্চ') ||
    q.includes('caro-kann') ||
    q.includes('caro kann') ||
    q.includes('ক্যারো') ||
    q.includes('queen\'s gambit') ||
    q.includes('queens gambit') ||
    q.includes('কুইনস গ্যাম্বিট') ||
    q.includes('london') ||
    q.includes('লন্ডন') ||
    q.includes('king\'s indian') ||
    q.includes('kings indian') ||
    q.includes('gambit') ||
    q.includes('গ্যাম্বিট') ||
    q.includes('সেরা ওপেনিং') ||
    q.includes('top chess openings')
  ) {
    return 'openings_named';
  }

  if (
    q.includes('en passant') ||
    q.includes('অঁ পাসাঁ') ||
    q.includes('এন পাস') ||
    q.includes('stalemate') ||
    q.includes('স্টেলমেট') ||
    q.includes('অচল') ||
    q.includes('threefold') ||
    q.includes('50 move') ||
    q.includes('50-move') ||
    q.includes('দাবার নিয়ম') ||
    q.includes('নিয়ম') ||
    /\brules?\b/i.test(q) ||
    q.includes('ড্র হয়') ||
    q.includes('how to draw')
  ) {
    return 'rules_special';
  }

  if (
    q.includes('grandmaster') ||
    q.includes('গ্র্যান্ডমাস্টার') ||
    /\bgm\b/i.test(q) ||
    q.includes('magnus') ||
    q.includes('carlsen') ||
    q.includes('ম্যাগনাস') ||
    q.includes('কার্লসেন') ||
    q.includes('kasparov') ||
    q.includes('কাসপারভ') ||
    q.includes('fischer') ||
    q.includes('ফিশার') ||
    q.includes('anand') ||
    q.includes('আনন্দ') ||
    q.includes('gukesh') ||
    q.includes('গুকেশ') ||
    q.includes('niaz') ||
    q.includes('নিয়াজ') ||
    q.includes('ziaur') ||
    q.includes('জিয়াউর') ||
    q.includes('bangladesh') ||
    q.includes('বাংলাদেশ') ||
    q.includes('history') ||
    q.includes('ইতিহাস') ||
    q.includes('চতুরঙ্গ')
  ) {
    return 'grandmasters_history';
  }

  if (
    q.includes('পয়েন্ট') ||
    q.includes('মান') ||
    /\b(point|points|value|worth)\b/i.test(q) ||
    q.includes('গুটির') ||
    q.includes('বোড়ে') ||
    q.includes('পায়াদা') ||
    q.includes('ঘোড়া') ||
    q.includes('হাতি') ||
    q.includes('গজ') ||
    q.includes('নৌকা') ||
    q.includes('মন্ত্রী') ||
    q.includes('রানী') ||
    /\b(pawn|knight|bishop|rook|queen|pieces)\b/i.test(q)
  ) {
    return 'piece_values';
  }

  if (
    q.includes('rating') ||
    q.includes('elo') ||
    q.includes('রেটিং') ||
    q.includes('improve') ||
    q.includes('উন্নতি') ||
    q.includes('শিখব') ||
    q.includes('ভালো খেলব') ||
    q.includes('কীভাবে জিতব') ||
    q.includes('blunder') ||
    q.includes('ব্লান্ডার') ||
    q.includes('how to win')
  ) {
    return 'rating_study';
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
    q.includes('স্কিউয়ার') ||
    q.includes('ট্যাকটিক') ||
    q.includes('fork') ||
    q.includes('pin') ||
    q.includes('skewer') ||
    q.includes('discovered') ||
    q.includes('sacrifice') ||
    q.includes('back rank') ||
    q.includes('tactic')
  ) {
    return 'tactics';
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

function formatGreetingReply(
  rawText: string,
  analysis: OfflinePositionAnalysis,
  context: OfflineCoachContext,
  language: Language
): string {
  const q = rawText.toLowerCase();
  const isSalam = q.includes('salam') || q.includes('সালাম') || q.includes('আসসালামু');
  const v = pickVariantIndex(rawText, analysis.movesCount, 3);

  if (language === 'bn') {
    const opener = isSalam
      ? 'ওয়ালাইকুমুস সালাম! হ্যালো!'
      : v === 0
      ? 'হ্যালো! আমি দারুণ আছি—আশা করি আপনিও ভালো আছেন!'
      : v === 1
      ? 'হ্যালো বন্ধু! দাবার আড্ডায় স্বাগতম!'
      : 'হ্যালো! আপনার দাবার কোচ আরিফ কথা বলছি।';
    const boardNote = context.isLiveBoard
      ? `আপনার লাইভ বোর্ডে এখন **${analysis.movesCount}তম** চাল চলছে (${
          analysis.turn === 'w' ? 'সাদার' : 'কালোর'
        } পালা)।`
      : 'আজকের অনুশীলন শুরু করতে আমি একদম প্রস্তুত!';
    return `${opener}\n* ${boardNote}\n* আমাকে যেকোনো বিষয়ে জিজ্ঞেস করতে পারেন—যেমন: **সেরা চাল**, **সিসিলিয়ান/ইতালিয়ান ওপেনিং**, **গুটির পয়েন্ট**, **ফর্ক ও পিন ট্যাকটিকস**, অথবা **বাংলাদেশের গ্র্যান্ডমাস্টারদের গল্প**!`;
  }

  const openerEn =
    v === 0
      ? "Hello! Great to see you at the board—how's your chess session going?"
      : v === 1
      ? "Hello there! Coach Arif here, ready to talk chess anytime."
      : 'Hello! Welcome back to the board—ready to sharpen your game today?';
  const boardNoteEn = context.isLiveBoard
    ? `Your live match is at **ply ${analysis.movesCount}** (${analysis.turn === 'w' ? 'White' : 'Black'} to move).`
    : 'Ask me anything about chess—zero internet or API limits needed!';
  return `${openerEn}\n* ${boardNoteEn}\n* Try asking about **best move**, **piece values**, **Sicilian or Italian opening**, **En Passant**, **tactics**, or **famous Grandmasters**!`;
}

function formatNamedOpeningReply(
  rawText: string,
  analysis: OfflinePositionAnalysis,
  language: Language
): string {
  const q = rawText.toLowerCase();

  if (q.includes('sicilian') || q.includes('সিসিলিয়ান')) {
    return language === 'bn'
      ? `⚔️ **সিসিলিয়ান ডিফেন্স (` + '`1. e4 c5`' + `):**\n* কালোর সবচেয়ে আক্রমণাত্মক ও জনপ্রিয় জবাব! c5 চালে অপ্রতিসম লড়াই তৈরি হয়।\n* মূল আইডিয়া: d4 ঘর নিয়ন্ত্রণ, c-ফাইলে নৌকার চাপ এবং ড্রাগন বা নাজডর্ফ (Najdorf) সেটআপ।\n* সতর্কতা: রাজার নিরাপত্তা ঠিক রাখতে দ্রুত ডেভেলপমেন্ট জরুরি।`
      : `⚔️ **Sicilian Defense (` + '`1. e4 c5`' + `):**\n* Black's sharpest reply to 1.e4, creating an asymmetrical battle for winning chances.\n* Core plan: Fight for d4, pressure the half-open c-file, and counterattack on the queenside.\n* Famous lines: Najdorf, Dragon, and Classical variations.`;
  }

  if (q.includes('italian') || q.includes('ইতালিয়ান')) {
    return language === 'bn'
      ? `🏛️ **ইতালিয়ান গেম (` + '`1. e4 e5 2. Nf3 Nc6 3. Bc4`' + `):**\n* নতুন ও ক্লাব খেলোয়াড়দের জন্য সেরা ওপেনিং!\n* সাদার গজ সরাসরি দুর্বল **f7** ঘরের দিকে লক্ষ্য রাখে।\n* পরবর্তী লক্ষ্য: ` + '`c3 + d4`' + ` দিয়ে কেন্দ্র দখল বা ` + '`d3`' + ` খেলে নিরাপদ ক্যাসলিং (Giuoco Piano)।`
      : `🏛️ **Italian Game (` + '`1. e4 e5 2. Nf3 Nc6 3. Bc4`' + `):**\n* One of the cleanest openings for learning classical chess.\n* The Bishop targets Black's weak **f7** square while preparing quick kingside castling.\n* Key ideas: ` + '`c3 + d4`' + ` center break or steady Giuoco Pianissimo (` + '`d3`' + `).`;
  }

  if (q.includes('queen') || q.includes('কুইনস গ্যাম্বিট') || q.includes('gambit') || q.includes('গ্যাম্বিট')) {
    return language === 'bn'
      ? `👑 **কুইনস গ্যাম্বিট (` + '`1. d4 d5 2. c4`' + `):**\n* গ্র্যান্ডমাস্টার পর্যায়ে সবচেয়ে নির্ভরযোগ্য ওপেনিংয়ের একটি।\n* সাদা c4-এ একটি পায়াদা অফার করে যাতে কালোর d5 কেন্দ্র সরে যায়—এটি আসলে প্রকৃত ত্যাগ নয়, কারণ পায়াদা সহজেই ফেরত পাওয়া যায়!\n* এরপর ` + '`Nc3, Nf3, Bg5`' + ` দিয়ে দাপুটে কেন্দ্র গড়ুন।`
      : `👑 **Queen's Gambit (` + '`1. d4 d5 2. c4`' + `):**\n* White challenges Black's d5 center pawn immediately.\n* It's not a true sacrifice—if Black takes ` + '`2...dxc4`' + `, White easily recovers the pawn with strong center control (` + '`e3/e4`' + `).\n* World Champions from Capablanca to Magnus Carlsen swear by it.`;
  }

  if (q.includes('london') || q.includes('লন্ডন')) {
    return language === 'bn'
      ? `🛡️ **লন্ডন সিস্টেম (` + '`1. d4 ... 2. Bf4`' + `):**\n* অত্যন্ত মজবুত ও সহজে শেখার মতো একটি সিস্টেম ওপেনিং।\n* সাদা ` + '`d4, Bf4, e3, Nf3, c3`' + ` দিয়ে একটি পাথরের মতো পিরামিড স্ট্রাকচার তৈরি করে।`
      : `🛡️ **London System (` + '`1. d4 ... 2. Bf4`' + `):**\n* A rock-solid, low-theory system where White develops ` + '`Bf4, e3, Nf3, c3, Bd3`' + `.\n* Great for avoiding early opening traps while keeping a safe King.`;
  }

  if (q.includes('french') || q.includes('ফ্রেঞ্চ') || q.includes('caro') || q.includes('ক্যারো')) {
    return language === 'bn'
      ? `🧱 **ফ্রেঞ্চ (` + '`1. e4 e6`' + `) ও ক্যারো-কান (` + '`1. e4 c6`' + `) ডিফেন্স:**\n* উভয়েরই মূল লক্ষ্য ` + '`2...d5`' + ` দিয়ে সাদার ` + '`e4`' + ` কেন্দ্রকে পাল্টা চ্যালেঞ্জ করা।\n* ক্যারো-কান-এ কালোর হালকা রঙের গজ (c8) বাইরে বের হওয়ার জায়গা পায়, যা এটিকে দারুণ নির্ভরযোগ্য করে তোলে।`
      : `🧱 **French (` + '`1. e4 e6`' + `) & Caro-Kann (` + '`1. e4 c6`' + `) Defenses:**\n* Both prepare a solid ` + '`...d5`' + ` counterstrike in the center against ` + '`1.e4`' + `.\n* In the Caro-Kann, Black keeps the light-squared Bishop active outside the pawn chain.`;
  }

  return language === 'bn'
    ? `📖 **দাবার জনপ্রিয় ওপেনিংসমূহ:**\n* **সাদার জন্য:** ইতালিয়ান গেম (` + '`1. e4 e5 2. Nf3 Nc6 3. Bc4`' + `), কুইনস গ্যাম্বিট (` + '`1. d4 d5 2. c4`' + `), লন্ডন সিস্টেম (` + '`1. d4 + Bf4`' + `)।\n* **কালোর জন্য:** সিসিলিয়ান ডিফেন্স (` + '`1. e4 c5`' + `) আক্রমণাত্মক খেলার জন্য, এবং ক্যারো-কান (` + '`1. e4 c6`' + `) মজবুত রক্ষণ গড়তে।\n* ${analysis.bestMove ? `আপনার বর্তমান বোর্ডে ভালো চাল: **${analysis.bestMove.san}**।` : 'কোন ওপেনিংটি বিস্তারিত জানতে চান? নাম বলুন!'}`
    : `📖 **Top Chess Openings to Know:**\n* **For White:** Italian Game (` + '`1. e4 e5 2. Nf3 Nc6 3. Bc4`' + `), Queen's Gambit (` + '`1. d4 d5 2. c4`' + `), London System (` + '`1. d4 + Bf4`' + `).\n* **For Black:** Sicilian Defense (` + '`1. e4 c5`' + `) for sharp counterplay, or Caro-Kann (` + '`1. e4 c6`' + `) for rock-solid structure.\n* Ask me by name (e.g., "Tell me about Sicilian") to dive deeper!`;
}

function formatPieceValuesReply(rawText: string, language: Language): string {
  const q = rawText.toLowerCase();
  if (language === 'bn') {
    const focusNote = q.includes('ঘোড়া') || q.includes('knight')
      ? '\n* **বিশেষ টিপস (ঘোড়া):** একমাত্র গুটি যেটি অন্য গুটির ওপর দিয়ে লাফিয়ে চলতে পারে—কেন্দ্রের আউটপোস্টে এটি ভয়ংকর!'
      : q.includes('হাতি') || q.includes('গজ') || q.includes('bishop')
      ? '\n* **বিশেষ টিপস (গজ/হাতি):** একজোড়া গজ (Bishop Pair) খোলা বোর্ডে ভীষণ শক্তিশালী!'
      : '';
    return `♟️ **দাবার গুটির মান (পয়েন্ট) ও ভূমিকা:**\n* **পায়াদা/বোড়ে (Pawn):** ১ পয়েন্ট — ছোট মনে হলেও শেষ সারিতে গেলে **মন্ত্রী** হতে পারে!\n* **ঘোড়া (Knight):** ৩ পয়েন্ট — 'L' আকারে চলে এবং গুটির ওপর দিয়ে লাফায়; ফর্কের ওস্তাদ।\n* **গজ/হাতি (Bishop):** ৩ পয়েন্ট — কোনাকুনি লম্বা রেখায় চলে; খোলা বোর্ডে খুব কার্যকর।\n* **নৌকা (Rook):** ৫ পয়েন্ট — সোজা সারি ও ফাইলে চলে; খোলা ফাইলে রাখলে শক্তি বাড়ে।\n* **মন্ত্রী (Queen):** ৯ পয়েন্ট — সবচেয়ে শক্তিশালী আক্রমণাত্মক গুটি; তবে শুরুতে একা বের করবেন না!\n* **রাজা (King):** অমূল্য — রাজা আটকা পড়লে খেলাই শেষ (Checkmate)।${focusNote}`;
  }

  return `♟️ **Chess Piece Values & Roles:**\n* **Pawn:** 1 point — forms your structure and can promote to a Queen!\n* **Knight:** 3 points — moves in an L-shape and jumps over pieces; great at forks.\n* **Bishop:** 3 points — controls long diagonals; a Bishop pair shines in open positions.\n* **Rook:** 5 points — dominates open files and the 7th rank.\n* **Queen:** 9 points — your strongest attacker, though keep her safe in the opening.\n* **King:** Priceless — keep him castled early, then activate him in the endgame!`;
}

function formatSpecialRulesReply(language: Language): string {
  if (language === 'bn') {
    return `⚖️ **দাবার বিশেষ ও গুরুত্বপূর্ণ নিয়মাবলি:**\n* **অঁ পাসাঁ (En Passant):** প্রতিপক্ষের পায়াদা ২ ঘর সামনে এসে আপনার পায়াদার ঠিক পাশে বসলে, ঠিক পরের চালেই কোনাকুনি কেটে পেছনের ঘরে যেতে পারেন।\n* **স্টেলমেট (Stalemate):** কোনো খেলোয়াড়ের রাজা কিস্তিতে না থাকলেও যদি তার আর কোনো বৈধ চাল না থাকে, তবে খেলা **ড্র** হয়!\n* **প্রোমোশন (Promotion):** পায়াদা শেষ সারিতে পৌঁছালে মন্ত্রী, নৌকা, গজ বা ঘোড়ায় রূপান্তরিত হয়।\n* **অন্যান্য ড্র নিয়ম:** একই পজিশন ৩ বার পুনরাবৃত্তি (Threefold Repetition) বা ৫০ চাল পর্যন্ত কোনো পায়াদা/গুটি না কাটলে খেলা ড্র হতে পারে।`;
  }
  return `⚖️ **Essential Special Chess Rules:**\n* **En Passant:** When an enemy pawn advances two squares beside your pawn on the 5th/4th rank, you may capture it diagonally *on the very next move only*.\n* **Stalemate (Draw):** If a player is NOT in check yet has zero legal moves, the game immediately ends in a draw!\n* **Pawn Promotion:** Reaching the 8th/1st rank transforms a pawn into a Queen, Rook, Bishop, or Knight.\n* **Draw Rules:** Threefold repetition, 50-move rule without pawn moves/captures, or insufficient mating material.`;
}

function formatGrandmastersReply(language: Language): string {
  if (language === 'bn') {
    return `🏆 **দাবার ইতিহাস ও কিংবদন্তি গ্র্যান্ডমাস্টারগণ:**\n* **বাংলাদেশের গর্ব:** ১৯৮৭ সালে **নিয়াজ মোর্শেদ** দক্ষিণ এশিয়ার প্রথম গ্র্যান্ডমাস্টার হন! এছাড়া প্রয়াত জিএম **জিয়াউর রহমান**, **রিফাত বিন সাত্তার**, **আব্দুল্লাহ আল রাকিব** ও **এনামুল হোসেন রাজীব** দেশের দাবার পথপ্রদর্শক।\n* **বিশ্বচ্যাম্পিয়ন:** আধুনিক যুগে **ম্যাগনাস কার্লসেন**, **গ্যারি কাসপারভ**, **ববি ফিশার**, **বিশ্বনাথন আনন্দ** এবং বর্তমান সর্বকনিষ্ঠ বিশ্বচ্যাম্পিয়ন **ডি. গুকেশ** সবার অনুপ্রেরণা।\n* **আদি ইতিহাস:** প্রাচীন ভারতবর্ষের **চতুরঙ্গ** থেকেই আজকের আধুনিক দাবার জন্ম।`;
  }
  return `🏆 **Chess Legends & Bangladesh History:**\n* **Pride of Bangladesh:** In 1987, **GM Niaz Murshed** became South Asia's very first Grandmaster! Legends like **GM Ziaur Rahman**, **Reefat Bin-Sattar**, **Abdullah Al Rakib**, and **Enamul Hossain Razib** built Bangladesh's proud chess legacy.\n* **World Icons:** **Magnus Carlsen**, **Garry Kasparov**, **Bobby Fischer**, **Viswanathan Anand**, and youngest World Champion **D. Gukesh** shaped modern chess.\n* **Roots:** Chess evolved from ancient South Asian **Chaturanga** over 1,400 years ago.`;
}

function formatRatingStudyReply(language: Language): string {
  if (language === 'bn') {
    return `📈 **দাবায় দ্রুত উন্নতি ও রেটিং বাড়ানোর রুটিন:**\n* **১. ব্লান্ডার-চেক অভ্যাস:** প্রতি চাল দেওয়ার আগে ২ সেকেন্ড ভাবুন—*"আমি কি কোনো অরক্ষিত গুটি দিচ্ছি?"* এবং *"প্রতিপক্ষ কি কিস্তি বা ফর্ক দিতে পারে?"*\n* **২. প্রতিদিন ৫-১০টি পাজল:** ফর্ক, পিন ও ব্যাক-র‍্যাংক মেট চোখে বসিয়ে নিতে পাজল দারুণ কার্যকর।\n* **৩. হারা ম্যাচ রিভিউ:** ১০ মিনিটের র‍্যাপিড ম্যাচ খেলে গেম রিভিউতে নিজের বড় ভুলগুলো দেখুন।\n* প্রো ও মাস্টারের সীমাহীন পাজল এবং পূর্ণ পাঠ্যক্রম নিয়মিত অনুশীলনে দারুণ সাহায্য করবে!`;
  }
  return `📈 **How to Improve & Gain Chess Rating Faster:**\n* **1. 2-Second Blunder Check:** Before every move ask: *"Does this leave a piece undefended?"* and *"What checks/captures does my opponent have?"*\n* **2. Daily Tactics:** Solving 5–10 puzzles daily trains pattern recognition for forks, pins, and mates.\n* **3. Play Longer Time Controls:** Play 10+0 or 15+10 games instead of rushing blitz, and always review your losses afterwards.`;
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

    case 'greeting':
      return formatGreetingReply(question, analysis, context, language);

    case 'thanks_farewell':
      return language === 'bn'
        ? `অসংখ্য ধন্যবাদ! দারুণ খেলেছেন। মনে রাখবেন—প্রতিটি ম্যাচ, এমনকি পরাজয়ও আপনাকে আরও ভালো দাবাড়ু করে তোলে। যখনই সাহায্য লাগবে কোচ আরিফকে ডাকবেন!`
        : `You're very welcome! Keep enjoying every game—every match sharpens your intuition. Call Coach Arif anytime you want to talk chess!`;

    case 'who_are_you':
      return language === 'bn'
        ? `আমি **কোচ আরিফ**—আপনার অফলাইন বাংলা দাবার মেন্টর! আমি আপনার লাইভ বোর্ড বিশ্লেষণ করতে পারি, সেরা চাল ও বিপদের সংকেত দিতে পারি, এবং ওপেনিং, এন্ডগেম, ট্যাকটিকস ও গ্র্যান্ডমাস্টারদের গল্প নিয়েও আড্ডা দিতে পারি।`
        : `I'm **Coach Arif**, your offline chess mentor! I can analyze your live board, spot hanging pieces, suggest strong moves, and chat about openings, tactics, special rules, and Grandmaster history.`;

    case 'position':
      return formatPositionReply(analysis, language);

    case 'tip':
      return formatContextualTipReply(analysis, context, language);

    case 'openings_named':
      return formatNamedOpeningReply(question, analysis, language);

    case 'piece_values':
      return formatPieceValuesReply(question, language);

    case 'rules_special':
      return formatSpecialRulesReply(language);

    case 'grandmasters_history':
      return formatGrandmastersReply(language);

    case 'rating_study':
      return formatRatingStudyReply(language);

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
        ? `🏁 **এন্ডগেম গাইড:** খেলার শেষ ধাপে রাজাকে বোর্ডের কেন্দ্রের দিকে আনুন, প্রতিপক্ষের বিচ্ছিন্ন বোড়ে ধরুন এবং আপনার বোড়েকে শেষ সারিতে পৌঁছে মন্ত্রী বানান। (অপোজিশন ও মুক্ত পায়াদা এখানে ম্যাচ জেতায়!)`
        : `🏁 **Endgame Guide:** Bring your King toward the center as an active piece, target weak pawns, and escort your passed pawn to promotion.`;

    case 'tactics':
      return language === 'bn'
        ? `⚡ **দাবার ৪টি সেরা ট্যাকটিক:**\n* **ফর্ক (Fork):** একটি গুটি (বিশেষ করে ঘোড়া বা বোড়ে) দিয়ে একসাথে ২টি দামি গুটিকে আক্রমণ।\n* **পিন (Pin):** সামনে থাকা গুটিকে আটকে দেওয়া যাতে সরালে পেছনের রাজা বা মন্ত্রী কাটা যায়।\n* **স্কিউয়ার (Skewer):** দামি গুটিতে আক্রমণ করে সরালে পেছনের গুটি কেটে নেওয়া।\n* **ব্যাক-র‍্যাংক মেট:** শেষ সারিতে পায়াদার দেয়ালে আটকে থাকা রাজাকে নৌকা/মন্ত্রী দিয়ে কিস্তিমাত!`
        : `⚡ **Four Essential Chess Tactics:**\n* **Fork:** Attacking two enemy pieces simultaneously with one piece.\n* **Pin:** Trapping a piece in front of a higher-value piece or the King.\n* **Skewer:** Attacking a high-value piece that must move, exposing a piece behind it.\n* **Discovered Attack & Back-Rank Mate:** Moving one piece to unleash an attacker behind it!`;

    case 'general':
    default: {
      const topMoveLineBn = analysis.bestMove
        ? `বর্তমান বোর্ডে ভালো চাল: **${analysis.bestMove.san}** (${analysis.bestMove.from} → ${analysis.bestMove.to})।`
        : '';
      const topMoveLineEn = analysis.bestMove
        ? `Top board idea: **${analysis.bestMove.san}** (${analysis.bestMove.from} → ${analysis.bestMove.to}).`
        : '';
      if (language === 'bn') {
        return `হ্যালো! আমি **কোচ আরিফ**—আপনার ব্যক্তিগত বাংলা দাবার কোচ। ${
          context.isLiveBoard
            ? 'আমি সরাসরি আপনার লাইভ বোর্ডটি বিশ্লেষণ করছি।'
            : 'দাবার যেকোনো বিষয় নিয়ে আমার সাথে কথা বলতে পারেন।'
        }\n* ${formatPositionReply(analysis, 'bn').split('\n')[1]}\n* ${topMoveLineBn}\nচাইলে আমাকে **ওপেনিং (যেমন সিসিলিয়ান)**, **গুটির পয়েন্ট**, **ট্যাকটিকস**, বা **বাংলাদেশের দাবা** সম্পর্কেও প্রশ্ন করতে পারেন!`;
      }
      return `Hello! I'm **Coach Arif**, your chess mentor. ${
        context.isLiveBoard
          ? 'I am watching your live board right now.'
          : 'You can chat with me about any aspect of chess.'
      }\n* ${formatPositionReply(analysis, 'en').split('\n')[1]}\n* ${topMoveLineEn}\nAsk me about **openings (like Sicilian or Italian)**, **piece values**, **special rules**, **tactics**, or **Grandmaster history**!`;
    }
  }
}
