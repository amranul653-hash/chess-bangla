import { Chess } from 'chess.js';
import type {
  ComputerDifficulty,
  GameMode,
  GameResult,
  GameResultReason,
  Language,
  MoveRecord,
  PlayerColor,
} from '../../types/chess';

export type ActivePlayMode = GameMode | 'coach' | 'saved';

export interface OpponentPersona {
  id: 'zach' | 'maya' | 'arjun' | 'coach' | 'local' | 'online' | 'lan' | 'replay';
  nameBn: string;
  nameEn: string;
  subtitleBn: string;
  subtitleEn: string;
  ratingLabel?: string;
  accentHex: string;
}

export function getOpponentPersona(
  mode: ActivePlayMode,
  difficulty: ComputerDifficulty,
  customName?: string,
  customRating?: number
): OpponentPersona {
  if (mode === 'coach') {
    return {
      id: 'coach',
      nameBn: 'কোচ আরিফ (AI)',
      nameEn: 'Coach Arif (AI)',
      subtitleBn: 'দাবা প্রশিক্ষক',
      subtitleEn: 'Tactical Coach',
      ratingLabel: '1450',
      accentHex: '#F59E0B',
    };
  }

  if (mode === 'computer') {
    if (difficulty === 'easy') {
      return {
        id: 'zach',
        nameBn: 'জ্যাক (Zach)',
        nameEn: 'Zach',
        subtitleBn: 'সহজ বট',
        subtitleEn: 'Beginner Bot',
        ratingLabel: '400',
        accentHex: '#81B64C',
      };
    }
    if (difficulty === 'medium') {
      return {
        id: 'maya',
        nameBn: 'মায়া (Maya)',
        nameEn: 'Maya',
        subtitleBn: 'মাঝারি বট',
        subtitleEn: 'Club Bot',
        ratingLabel: '950',
        accentHex: '#38BDF8',
      };
    }
    return {
      id: 'arjun',
      nameBn: 'অর্জুন (Arjun)',
      nameEn: 'Arjun',
      subtitleBn: 'কঠিন বট',
      subtitleEn: 'Master Bot',
      ratingLabel: '1500',
      accentHex: '#F97316',
    };
  }

  if (mode === 'online') {
    return {
      id: 'online',
      nameBn: customName || 'অনলাইন প্রতিপক্ষ',
      nameEn: customName || 'Online Opponent',
      subtitleBn: 'অনলাইন ১ বনাম ১',
      subtitleEn: 'Online Match',
      ratingLabel: customRating ? String(customRating) : undefined,
      accentHex: '#06B6D4',
    };
  }

  if (mode === 'lan') {
    return {
      id: 'lan',
      nameBn: customName || 'লোকাল প্রতিপক্ষ',
      nameEn: customName || 'LAN Opponent',
      subtitleBn: 'হটস্পট ১ বনাম ১',
      subtitleEn: 'Local Wi-Fi 1v1',
      accentHex: '#10B981',
    };
  }

  if (mode === 'saved') {
    return {
      id: 'replay',
      nameBn: customName || 'সংরক্ষিত ম্যাচ',
      nameEn: customName || 'Saved Replay',
      subtitleBn: 'রিপ্লে বিশ্লেষণ',
      subtitleEn: 'Match Replay',
      accentHex: '#A78BFA',
    };
  }

  return {
    id: 'local',
    nameBn: customName || 'Player 2',
    nameEn: customName || 'Player 2',
    subtitleBn: 'একই ডিভাইসে ১ বনাম ১',
    subtitleEn: 'Pass & Play',
    accentHex: '#81B64C',
  };
}

export interface DialogueContext {
  mode: ActivePlayMode;
  difficulty: ComputerDifficulty;
  language: Language;
  moves: MoveRecord[];
  turn: PlayerColor;
  humanColor: PlayerColor;
  inCheck: boolean;
  isGameOver: boolean;
  result?: GameResult;
  reason?: GameResultReason;
  isThinking: boolean;
  hintMessage?: string | null;
  opponentDisconnected?: boolean;
  personaName: string;
}

export function buildOpponentDialogue(ctx: DialogueContext): string {
  const {
    mode,
    language,
    moves,
    turn,
    humanColor,
    inCheck,
    isGameOver,
    result,
    reason,
    isThinking,
    hintMessage,
    opponentDisconnected,
    personaName,
  } = ctx;

  if (hintMessage && hintMessage.trim().length > 0) {
    return hintMessage;
  }

  if (opponentDisconnected) {
    return language === 'bn'
      ? 'সংযোগ সাময়িকভাবে বিচ্ছিন্ন হয়েছে—পুনঃসংযোগের অপেক্ষায়।'
      : 'Connection interrupted—waiting for opponent to reconnect.';
  }

  if (isGameOver) {
    if (reason === 'checkmate') {
      if (mode === 'computer' || mode === 'coach') {
        const playerWon =
          (humanColor === 'w' && result === '1-0') ||
          (humanColor === 'b' && result === '0-1');
        return playerWon
          ? language === 'bn'
            ? 'দারুণ খেলেছেন! কিস্তিমাত করে জিতে গেলেন!'
            : 'Well played! That was a crisp checkmate!'
          : language === 'bn'
          ? 'কিস্তিমাত! চমৎকার লড়াই হয়েছে, আবার খেলবেন নাকি?'
          : 'Checkmate! Good fight—want a rematch?';
      }
      return language === 'bn'
        ? `কিস্তিমাত! ফলাফল ${result ?? '*'}`
        : `Checkmate! Final score ${result ?? '*'}`;
    }
    if (reason === 'resignation') {
      return language === 'bn'
        ? 'ভালো ম্যাচ ছিল! নতুন খেলায় আবার দেখা হবে।'
        : 'Good game! Ready whenever you want another match.';
    }
    if (reason === 'timeout') {
      return language === 'bn'
        ? 'সময় শেষ হয়েছে! পরের ম্যাচে ঘড়ির দিকে খেয়াল রাখুন।'
        : 'Time ran out! Watch the clock closely next round.';
    }
    if (reason === 'stalemate' || reason === 'draw_agreement' || result === '1/2-1/2') {
      return language === 'bn'
        ? 'সমান লড়াইয়ে খেলা ড্র হয়েছে!'
        : 'Hard-fought match—the game ended in a draw!';
    }
    return language === 'bn'
      ? 'ম্যাচ সম্পন্ন হয়েছে।'
      : 'Match finished.';
  }

  if (isThinking) {
    return language === 'bn'
      ? 'হুম, পরের চালটা একটু ভেবে দেখি…'
      : 'Hmm, let me think about my next move…';
  }

  if (inCheck) {
    if (mode === 'computer' || mode === 'coach') {
      return turn === humanColor
        ? language === 'bn'
          ? 'কিস্তি! আপনার রাজাকে নিরাপদ ঘরে সরান।'
          : 'Check! Make sure your King is safe!'
        : language === 'bn'
        ? 'ওহ! চমৎকার কিস্তি দিয়েছেন!'
        : 'Whoa! Nice check right there!';
    }
    return language === 'bn'
      ? `${turn === 'w' ? 'সাদা' : 'কালো'} রাজা কিস্তির মুখে!`
      : `${turn === 'w' ? 'White' : 'Black'} King is in check!`;
  }

  if (moves.length === 0) {
    if (mode === 'computer') {
      return language === 'bn'
        ? `হাই, আমি ${personaName}! চলো খেলি!`
        : `Hi, I'm ${personaName}! Let's play!`;
    }
    if (mode === 'coach') {
      return language === 'bn'
        ? 'হাই! আমি আপনার কোচ—প্রতিটি চালে সাহায্য ও ইঙ্গিত দিতে প্রস্তুত।'
        : "Hi! I'm your Coach—tap Hint anytime for a tactical idea.";
    }
    if (mode === 'local') {
      return language === 'bn'
        ? '১ বনাম ১ ম্যাচ শুরু! সাদা গুটি প্রথম চাল দেবে।'
        : 'Pass & Play ready! White makes the opening move.';
    }
    if (mode === 'saved') {
      return language === 'bn'
        ? 'সংরক্ষিত ম্যাচের চালগুলো ওপরে ট্যাপ করে দেখুন।'
        : 'Tap any move above to step through this saved match.';
    }
    if (mode === 'lan') {
      return language === 'bn'
        ? `রুমে সংযুক্ত হয়েছে! ${personaName}-এর সাথে ১ বনাম ১ ম্যাচ শুরু!`
        : `Connected to Room! Live 1v1 match vs ${personaName}.`;
    }
    return language === 'bn'
      ? `${personaName}-এর সাথে লাইভ ম্যাচ চলছে। শুভকামনা!`
      : `Live match against ${personaName}. Good luck!`;
  }

  const last = moves[moves.length - 1];
  if (last.san === 'O-O' || last.san === 'O-O-O') {
    return language === 'bn'
      ? 'নিরাপদ ক্যাসলিং! রাজা সুরক্ষিত ও নৌকা সক্রিয় হলো।'
      : 'Smart castling! King safety and rook activity in one move.';
  }

  if (last.captured) {
    if (mode === 'computer' || mode === 'coach') {
      const playerCaptured = last.color === humanColor;
      return playerCaptured
        ? language === 'bn'
          ? `ভালো ক্যাপচার (${last.san})! বোর্ডে চাপ তৈরি হয়েছে।`
          : `Nice capture (${last.san})! Keep watching piece defense.`
        : language === 'bn'
        ? `${last.san} দিয়ে গুটি কাটলাম—আপনার পাল্টা চাল কী হবে?`
        : `I captured with ${last.san}—what's your counterplay?`;
    }
    return language === 'bn'
      ? `ক্যাপচার: ${last.san}! বোর্ডে উত্তেজনা বাড়ছে।`
      : `Capture played: ${last.san}!`;
  }

  if (moves.length === 1 && (last.san === 'e4' || last.san === 'd4')) {
    return language === 'bn'
      ? `${last.san} দারুণ কেন্দ্রীয় শুরু! কেন্দ্র দখল করাই মূল লক্ষ্য।`
      : `Classic central opening with ${last.san}! Fighting for the center.`;
  }

  if (moves.length <= 6) {
    return language === 'bn'
      ? 'ঘোড়া ও গজ দ্রুত বের করে কেন্দ্র নিয়ন্ত্রণে রাখুন।'
      : 'Develop your Knights and Bishops toward the center!';
  }

  return language === 'bn'
    ? `সর্বশেষ চাল: ${last.san} — পরের কৌশলগত চাল বেছে নিন।`
    : `Last move: ${last.san} — choose your next tactical plan.`;
}

export interface UndoResult {
  canUndo: boolean;
  nextMoves: MoveRecord[];
  nextFen: string;
}

const STARTING_FEN = new Chess().fen();

export function computeUndoTransition(
  moves: MoveRecord[],
  mode: ActivePlayMode,
  humanColor: PlayerColor,
  isGameOver: boolean
): UndoResult {
  if (isGameOver || moves.length === 0) {
    return { canUndo: false, nextMoves: moves, nextFen: moves[moves.length - 1]?.fenAfter ?? STARTING_FEN };
  }

  if (mode === 'online' || mode === 'lan' || mode === 'saved') {
    return { canUndo: false, nextMoves: moves, nextFen: moves[moves.length - 1]?.fenAfter ?? STARTING_FEN };
  }

  if (mode === 'local') {
    const nextMoves = moves.slice(0, -1);
    const nextFen = nextMoves.length > 0 ? nextMoves[nextMoves.length - 1].fenAfter : STARTING_FEN;
    return { canUndo: true, nextMoves, nextFen };
  }

  // Computer / Coach mode: revert back to the human's previous decision point
  const last = moves[moves.length - 1];
  let cutCount = 1;
  if (last.color !== humanColor && moves.length >= 2) {
    cutCount = 2;
  } else if (last.color !== humanColor && moves.length === 1) {
    // Bot made move 1 as White and human hasn't moved yet: cannot undo bot's opening move alone
    return { canUndo: false, nextMoves: moves, nextFen: last.fenAfter };
  }

  const nextMoves = moves.slice(0, moves.length - cutCount);
  const nextFen = nextMoves.length > 0 ? nextMoves[nextMoves.length - 1].fenAfter : STARTING_FEN;
  return { canUndo: true, nextMoves, nextFen };
}

export interface HorizontalMoveGroup {
  moveNumber: number;
  white?: MoveRecord;
  black?: MoveRecord;
}

export function groupMovesForHorizontalBar(moves: MoveRecord[]): HorizontalMoveGroup[] {
  const groups: HorizontalMoveGroup[] = [];
  for (let i = 0; i < moves.length; i += 2) {
    groups.push({
      moveNumber: Math.floor(i / 2) + 1,
      white: moves[i],
      black: moves[i + 1],
    });
  }
  return groups;
}
