import type { PieceSymbol, Square } from 'chess.js';

export type PieceMiniGameId = 'pawn' | 'rook' | 'knight' | 'bishop' | 'queen' | 'king';

export interface MiniGameTargetConfig {
  square: Square;
  pieceType: PieceSymbol;
}

export interface PieceMiniGameConfig {
  id: PieceMiniGameId;
  lessonId: string;
  order: number;
  pieceType: PieceSymbol;
  titleBn: string;
  titleEn: string;
  subtitleBn: string;
  subtitleEn: string;
  introBannerBn: string;
  introBannerEn: string;
  rulesBn: string[];
  rulesEn: string[];
  startSquare: Square;
  targets: MiniGameTargetConfig[];
}

export interface MiniGameTargetState {
  square: Square;
  pieceType: PieceSymbol;
  captured: boolean;
}

export interface MiniGameState {
  configId: PieceMiniGameId;
  pieceType: PieceSymbol;
  pieceSquare: Square;
  targets: MiniGameTargetState[];
  movesCount: number;
  completed: boolean;
}

export interface MiniGameLegalMove {
  square: Square;
  isCapture: boolean;
}

export interface MiniGameMoveResult {
  valid: boolean;
  capturedTarget: boolean;
  completed: boolean;
  nextState: MiniGameState;
  feedbackBn: string;
  feedbackEn: string;
  softLocked: boolean;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;

export function parseSquareCoords(sq: Square): { file: number; rank: number } {
  const file = FILES.indexOf(sq[0] as (typeof FILES)[number]);
  const rank = Number(sq[1]) - 1;
  return { file, rank };
}

export function coordsToSquare(file: number, rank: number): Square | null {
  if (file < 0 || file > 7 || rank < 0 || rank > 7) return null;
  return `${FILES[file]}${rank + 1}` as Square;
}

export function createInitialMiniGameState(config: PieceMiniGameConfig): MiniGameState {
  return {
    configId: config.id,
    pieceType: config.pieceType,
    pieceSquare: config.startSquare,
    targets: config.targets.map((t) => ({
      square: t.square,
      pieceType: t.pieceType,
      captured: false,
    })),
    movesCount: 0,
    completed: false,
  };
}

export function getActiveTargetSquares(state: MiniGameState): Set<Square> {
  const set = new Set<Square>();
  for (const t of state.targets) {
    if (!t.captured) set.add(t.square);
  }
  return set;
}

function addSlidingMoves(
  from: Square,
  directions: ReadonlyArray<readonly [number, number]>,
  activeTargets: Set<Square>
): MiniGameLegalMove[] {
  const { file, rank } = parseSquareCoords(from);
  const moves: MiniGameLegalMove[] = [];

  for (const [df, dr] of directions) {
    let f = file + df;
    let r = rank + dr;
    while (f >= 0 && f <= 7 && r >= 0 && r <= 7) {
      const sq = coordsToSquare(f, r);
      if (!sq) break;
      if (activeTargets.has(sq)) {
        moves.push({ square: sq, isCapture: true });
        break;
      }
      moves.push({ square: sq, isCapture: false });
      f += df;
      r += dr;
    }
  }

  return moves;
}

export function getMiniGameLegalMoves(state: MiniGameState): MiniGameLegalMove[] {
  if (state.completed) return [];
  const activeTargets = getActiveTargetSquares(state);
  const { file, rank } = parseSquareCoords(state.pieceSquare);

  switch (state.pieceType) {
    case 'p': {
      const moves: MiniGameLegalMove[] = [];
      const oneStep = coordsToSquare(file, rank + 1);
      if (oneStep && !activeTargets.has(oneStep)) {
        moves.push({ square: oneStep, isCapture: false });
        if (rank === 1) {
          const twoStep = coordsToSquare(file, rank + 2);
          if (twoStep && !activeTargets.has(twoStep)) {
            moves.push({ square: twoStep, isCapture: false });
          }
        }
      }
      for (const df of [-1, 1]) {
        const capSq = coordsToSquare(file + df, rank + 1);
        if (capSq && activeTargets.has(capSq)) {
          moves.push({ square: capSq, isCapture: true });
        }
      }
      return moves;
    }

    case 'r':
      return addSlidingMoves(
        state.pieceSquare,
        [
          [0, 1],
          [0, -1],
          [1, 0],
          [-1, 0],
        ],
        activeTargets
      );

    case 'b':
      return addSlidingMoves(
        state.pieceSquare,
        [
          [1, 1],
          [1, -1],
          [-1, 1],
          [-1, -1],
        ],
        activeTargets
      );

    case 'q':
      return addSlidingMoves(
        state.pieceSquare,
        [
          [0, 1],
          [0, -1],
          [1, 0],
          [-1, 0],
          [1, 1],
          [1, -1],
          [-1, 1],
          [-1, -1],
        ],
        activeTargets
      );

    case 'n': {
      const offsets: ReadonlyArray<readonly [number, number]> = [
        [1, 2],
        [2, 1],
        [2, -1],
        [1, -2],
        [-1, -2],
        [-2, -1],
        [-2, 1],
        [-1, 2],
      ];
      const moves: MiniGameLegalMove[] = [];
      for (const [df, dr] of offsets) {
        const sq = coordsToSquare(file + df, rank + dr);
        if (sq) {
          moves.push({ square: sq, isCapture: activeTargets.has(sq) });
        }
      }
      return moves;
    }

    case 'k': {
      const moves: MiniGameLegalMove[] = [];
      for (let df = -1; df <= 1; df++) {
        for (let dr = -1; dr <= 1; dr++) {
          if (df === 0 && dr === 0) continue;
          const sq = coordsToSquare(file + df, rank + dr);
          if (sq) {
            moves.push({ square: sq, isCapture: activeTargets.has(sq) });
          }
        }
      }
      return moves;
    }

    default:
      return [];
  }
}

export function isPawnSoftLocked(state: MiniGameState): boolean {
  if (state.pieceType !== 'p' || state.completed) return false;
  const { file: pf, rank: pr } = parseSquareCoords(state.pieceSquare);
  const remaining = state.targets.filter((t) => !t.captured);
  if (remaining.length === 0) return false;

  for (const t of remaining) {
    const { file: tf, rank: tr } = parseSquareCoords(t.square);
    const rankDiff = tr - pr;
    const fileDiff = Math.abs(tf - pf);
    if (rankDiff <= 0 || fileDiff > rankDiff) {
      return true;
    }
  }
  return getMiniGameLegalMoves(state).length === 0;
}

function hasBlockerBetween(
  from: Square,
  to: Square,
  activeTargets: Set<Square>
): boolean {
  const { file: f1, rank: r1 } = parseSquareCoords(from);
  const { file: f2, rank: r2 } = parseSquareCoords(to);
  const df = Math.sign(f2 - f1);
  const dr = Math.sign(r2 - r1);
  let f = f1 + df;
  let r = r1 + dr;

  while (f !== f2 || r !== r2) {
    const sq = coordsToSquare(f, r);
    if (!sq) break;
    if (activeTargets.has(sq)) return true;
    f += df;
    r += dr;
  }
  return false;
}

export function getInvalidMoveReason(
  pieceType: PieceSymbol,
  from: Square,
  to: Square,
  activeTargets: Set<Square>
): { bn: string; en: string } {
  const { file: f1, rank: r1 } = parseSquareCoords(from);
  const { file: f2, rank: r2 } = parseSquareCoords(to);
  const df = f2 - f1;
  const dr = r2 - r1;
  const absDf = Math.abs(df);
  const absDr = Math.abs(dr);

  switch (pieceType) {
    case 'p': {
      if (dr < 0) {
        return {
          bn: 'পায়াদা (Pawn) কখনো পেছনে ফিরতে পারে না! কেবল সামনের দিকে এগোতে পারে।',
          en: 'Pawns can never move backward — they only advance forward.',
        };
      }
      if (dr === 0) {
        return {
          bn: 'পায়াদা ডানে বা বামে পাশে চলতে পারে না, কেবল সোজা সামনে চলে।',
          en: 'Pawns cannot move sideways — only straight forward.',
        };
      }
      if (absDf === 1 && dr === 1 && !activeTargets.has(to)) {
        return {
          bn: 'পায়াদা কেবল প্রতিপক্ষের গুটি বা লক্ষ্যবস্তু কাটার সময়ই সামনের কোণাকুণি ঘরে যেতে পারে!',
          en: 'Pawns only move diagonally forward when capturing a target.',
        };
      }
      if (df === 0 && dr > 0 && activeTargets.has(to)) {
        return {
          bn: 'পায়াদা সোজা সামনে থাকা গুটি কাটতে পারে না! সামনের কোণাকুণি ঘরে গিয়ে কাটুন।',
          en: 'Pawns cannot capture straight ahead — capture one square diagonally forward instead!',
        };
      }
      return {
        bn: 'পায়াদা কেবল ১ ঘর সামনে (প্রথম চালে ২ ঘর) চলে এবং সামনের কোণাকুণি ১ ঘরে কাটে।',
        en: 'Pawns move 1 square forward (or 2 from their starting rank) and capture 1 square diagonally forward.',
      };
    }

    case 'r': {
      if (df !== 0 && dr !== 0) {
        return {
          bn: 'নৌকা (Rook) কোণাকুণি চলতে পারে না! কেবল সোজা ওপর-নিচ বা ডানে-বামে যেতে পারে।',
          en: 'Rooks cannot move diagonally — move straight along ranks or files.',
        };
      }
      if (hasBlockerBetween(from, to, activeTargets)) {
        return {
          bn: 'নৌকা অন্য গুটির ওপর দিয়ে লাফ দিতে পারে না! আগে পথের লক্ষ্যবস্তুটি কাটুন।',
          en: 'Rooks cannot jump over pieces — capture the blocking target first.',
        };
      }
      return {
        bn: 'নৌকা সোজা লাইনে সামনে, পেছনে বা পাশে চলে।',
        en: 'Rooks slide straight horizontally or vertically.',
      };
    }

    case 'n':
      return {
        bn: 'ঘোড়া (Knight) কেবল "L" আকৃতিতে চলে—দুই ঘর একদিকে এবং এক ঘর পাশে।',
        en: 'Knights must move in an L-shape: 2 squares in one direction and 1 square perpendicular.',
      };

    case 'b': {
      if (absDf !== absDr) {
        return {
          bn: 'গজ (Bishop) সোজা চলতে পারে না! কেবল নিজ রঙের কোণাকুণি লাইনে যেতে পারে।',
          en: 'Bishops cannot move straight — they only slide diagonally on their own color.',
        };
      }
      if (hasBlockerBetween(from, to, activeTargets)) {
        return {
          bn: 'গজ অন্য গুটির ওপর দিয়ে লাফ দিতে পারে না! আগে পথের লক্ষ্যবস্তুটি কাটুন।',
          en: 'Bishops cannot jump over pieces along a diagonal.',
        };
      }
      return {
        bn: 'গজ কেবল কোণাকুণি পথে চলে।',
        en: 'Bishops slide diagonally.',
      };
    }

    case 'q': {
      const isLine = df === 0 || dr === 0 || absDf === absDr;
      if (!isLine) {
        return {
          bn: 'মন্ত্রী (Queen) সোজা অথবা কোণাকুণি পথে চলে—ঘোড়ার মতো "L" আকৃতিতে লাফ দিতে পারে না।',
          en: 'The Queen moves straight or diagonally — she cannot jump in an L-shape like a Knight.',
        };
      }
      if (hasBlockerBetween(from, to, activeTargets)) {
        return {
          bn: 'মন্ত্রী অন্য গুটির ওপর দিয়ে লাফ দিতে পারে না! আগে পথের লক্ষ্যবস্তুটি কাটুন।',
          en: 'The Queen cannot jump over pieces in her path.',
        };
      }
      return {
        bn: 'মন্ত্রী সোজা ও কোণাকুণি যেকোনো খোলা লাইনে চলে।',
        en: 'The Queen slides along open straight or diagonal lines.',
      };
    }

    case 'k':
      return {
        bn: 'রাজা (King) এক চালে কেবল ১ ঘর করে যেকোনো দিকে যেতে পারে, এর বেশি দূর নয়!',
        en: 'The King can only move 1 square at a time in any direction.',
      };

    default:
      return {
        bn: 'এই গুটিটি ঐ ঘরে যেতে পারে না। সবুজ বিন্দু বা লাল রিং দেখানো ঘরে চাল দিন।',
        en: 'This piece cannot move there. Choose one of the highlighted valid squares.',
      };
  }
}

export function attemptMiniGameMove(
  state: MiniGameState,
  to: Square
): MiniGameMoveResult {
  if (state.completed) {
    return {
      valid: false,
      capturedTarget: false,
      completed: true,
      nextState: state,
      feedbackBn: 'লেসন ইতিমধ্যেই সম্পন্ন হয়েছে!',
      feedbackEn: 'Lesson already completed!',
      softLocked: false,
    };
  }

  const legalMoves = getMiniGameLegalMoves(state);
  const matched = legalMoves.find((m) => m.square === to);
  const activeTargets = getActiveTargetSquares(state);

  if (!matched) {
    const reason = getInvalidMoveReason(
      state.pieceType,
      state.pieceSquare,
      to,
      activeTargets
    );
    return {
      valid: false,
      capturedTarget: false,
      completed: false,
      nextState: state,
      feedbackBn: reason.bn,
      feedbackEn: reason.en,
      softLocked: isPawnSoftLocked(state),
    };
  }

  const nextTargets = state.targets.map((t) =>
    t.square === to && !t.captured ? { ...t, captured: true } : t
  );
  const capturedTarget = matched.isCapture;
  const remainingCount = nextTargets.filter((t) => !t.captured).length;
  const completed = remainingCount === 0;

  const nextState: MiniGameState = {
    ...state,
    pieceSquare: to,
    targets: nextTargets,
    movesCount: state.movesCount + 1,
    completed,
  };

  const softLocked = !completed && isPawnSoftLocked(nextState);

  if (completed) {
    return {
      valid: true,
      capturedTarget,
      completed: true,
      nextState,
      feedbackBn: 'অভিনন্দন! লেসন সম্পন্ন হয়েছে',
      feedbackEn: 'Congratulations! Lesson completed!',
      softLocked: false,
    };
  }

  if (softLocked) {
    return {
      valid: true,
      capturedTarget,
      completed: false,
      nextState,
      feedbackBn:
        'পায়াদা পেছনে ফিরতে পারে না! পেছনের লক্ষ্যবস্তু কাটতে "পুনরায় শুরু" চাপুন।',
      feedbackEn:
        'Pawns cannot move backward! Tap Reset to capture the missed target.',
      softLocked: true,
    };
  }

  if (capturedTarget) {
    return {
      valid: true,
      capturedTarget: true,
      completed: false,
      nextState,
      feedbackBn: `দারুণ ক্যাপচার! আর ${remainingCount}টি লক্ষ্যবস্তু বাকি আছে।`,
      feedbackEn: `Nice capture! ${remainingCount} target${remainingCount === 1 ? '' : 's'} remaining.`,
      softLocked: false,
    };
  }

  return {
    valid: true,
    capturedTarget: false,
    completed: false,
    nextState,
    feedbackBn: 'ভালো চাল! এবার লক্ষ্যবস্তুগুলোর দিকে এগিয়ে যান।',
    feedbackEn: 'Good move! Keep heading toward the remaining targets.',
    softLocked: false,
  };
}
