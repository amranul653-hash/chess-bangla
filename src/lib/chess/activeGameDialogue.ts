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
  id: 'zach' | 'maya' | 'arjun' | 'vikram' | 'coach' | 'local' | 'online' | 'lan' | 'replay';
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
    if (difficulty === 'expert') {
      return {
        id: 'vikram',
        nameBn: 'জিএম বিক্রম (GM Vikram)',
        nameEn: 'GM Vikram',
        subtitleBn: 'গ্র্যান্ডমাস্টার বট',
        subtitleEn: 'Grandmaster Bot',
        ratingLabel: '2000',
        accentHex: '#F59E0B',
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

function detectOpeningRemark(
  moves: MoveRecord[],
  language: Language
): string | null {
  const sans = moves.map((m) => m.san);
  if (sans.length === 2 && sans[0] === 'e4' && sans[1] === 'c5') {
    return language === 'bn'
      ? 'সিসিলিয়ান ডিফেন্স (1.e4 c5)! আক্রমণাত্মক লড়াই জমবে!'
      : 'Sicilian Defense (1.e4 c5)! Ready for a sharp tactical battle!';
  }
  if (sans.length === 2 && sans[0] === 'e4' && sans[1] === 'e6') {
    return language === 'bn'
      ? 'ফ্রেঞ্চ ডিফেন্স! কেন্দ্র ধরে রেখে d5-এ লড়াইয়ের প্রস্তুতি।'
      : 'French Defense! Solid structure aiming for ...d5 counterplay.';
  }
  if (sans.length === 2 && sans[0] === 'e4' && sans[1] === 'c6') {
    return language === 'bn'
      ? 'ক্যারো-কান ডিফেন্স! বেশ মজবুত ও ধৈর্যশীল শুরু।'
      : 'Caro-Kann Defense! Rock-solid setup for Black.';
  }
  if (sans.length === 2 && sans[0] === 'e4' && sans[1] === 'e5') {
    return language === 'bn'
      ? 'কিংস পন ওপেনিং (1.e4 e5)! ক্লাসিক্যাল ওপেন গেম শুরু হলো।'
      : "King's Pawn Game (1.e4 e5)! Classic open chess ahead.";
  }
  if (sans.length === 2 && sans[0] === 'd4' && sans[1] === 'Nf6') {
    return language === 'bn'
      ? 'ইন্ডিয়ান ডিফেন্স! নমনীয়ভাবে কেন্দ্র নিয়ন্ত্রণের চমৎকার চাল।'
      : 'Indian Defense! Flexible control over e4 and the center.';
  }
  if (sans.length === 3 && sans[0] === 'd4' && sans[1] === 'd5' && sans[2] === 'c4') {
    return language === 'bn'
      ? 'কুইনস গ্যাম্বিট (2.c4)! কেন্দ্রের দখল নিতে দারুণ চাপ!'
      : "Queen's Gambit (2.c4)! Putting immediate pressure on d5.";
  }
  if (
    sans.length === 5 &&
    sans[0] === 'e4' &&
    sans[1] === 'e5' &&
    sans[2] === 'Nf3' &&
    sans[3] === 'Nc6' &&
    sans[4] === 'Bc4'
  ) {
    return language === 'bn'
      ? 'ইতালিয়ান গেম (Bc4)! সরাসরি f7 ঘরের দিকে তীক্ষ্ণ নজর!'
      : 'Italian Game (Bc4)! Eyeing that classic weak f7 square.';
  }
  if (
    sans.length === 5 &&
    sans[0] === 'e4' &&
    sans[1] === 'e5' &&
    sans[2] === 'Nf3' &&
    sans[3] === 'Nc6' &&
    sans[4] === 'Bb5'
  ) {
    return language === 'bn'
      ? 'রুই লোপেজ (Bb5)! গ্র্যান্ডমাস্টারদের চিরসবুজ পছন্দ।'
      : 'Ruy Lopez (Bb5)! A timeless Grandmaster test.';
  }
  return null;
}

export function buildOpponentDialogue(ctx: DialogueContext): string {
  const {
    mode,
    difficulty,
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
            ? 'দারুণ খেলেছেন! নিখুঁত কিস্তিমাত করে ম্যাচ জিতে নিলেন!'
            : 'Brilliantly played! That was a crisp, clinical checkmate!'
          : language === 'bn'
          ? 'কিস্তিমাত! চমৎকার লড়াই হয়েছে—রিম্যাচে আবার দেখা যাক?'
          : 'Checkmate! Tough battle—ready for a rematch?';
      }
      return language === 'bn'
        ? `কিস্তিমাত! চূড়ান্ত ফলাফল ${result ?? '*'}`
        : `Checkmate! Final score ${result ?? '*'}`;
    }
    if (reason === 'resignation') {
      return language === 'bn'
        ? 'ভালো ম্যাচ ছিল! ভুলগুলো রিভিউ করে নতুন খেলা শুরু করুন।'
        : 'Good game! Review the key moments whenever you are ready.';
    }
    if (reason === 'timeout') {
      return language === 'bn'
        ? 'সময় শেষ! পরের ম্যাচে ঘড়ির দিকে আরেকটু নজর রাখুন।'
        : 'Flag fell! Watch the clock closely in the next round.';
    }
    if (reason === 'stalemate' || reason === 'draw_agreement' || result === '1/2-1/2') {
      return language === 'bn'
        ? 'হাড্ডাহাড্ডি লড়াই শেষে খেলা ড্র হলো!'
        : 'Hard-fought battle—the match ended in an even draw!';
    }
    return language === 'bn' ? 'ম্যাচ সম্পন্ন হয়েছে।' : 'Match finished.';
  }

  const last = moves[moves.length - 1];
  const variant = (moves.length + (last ? last.san.charCodeAt(0) : 0)) % 3;

  if (isThinking) {
    if (mode === 'coach') {
      return language === 'bn'
        ? 'একটু দেখছি—আপনার জন্য শেখার মতো সেরা জবাবটা বাছছি…'
        : 'Checking the position for an instructive reply…';
    }
    if (difficulty === 'hard' || difficulty === 'expert') {
      const linesBn = [
        'হুম, হিসাব কষে দেখি—আপনার পরিকল্পনাটা ধরতে হবে…',
        'জটিল অবস্থান! কয়েক চাল পরের সম্ভাবনা দেখছি…',
        'বেশ কৌশলী চাল—সবচেয়ে নিখুঁত জবাব খুঁজছি…',
      ];
      const linesEn = [
        'Calculating the sharpest continuation…',
        'Interesting imbalance—checking deeper variations…',
        'Good move—let me test the cleanest reply…',
      ];
      return language === 'bn' ? linesBn[variant] : linesEn[variant];
    }
    const thinkBn = [
      'হুম, পরের চালটা একটু ভেবে দেখি…',
      'বাহ! এটা ভেবেছিলাম না—জবাবটা সাজিয়ে নিই…',
      'বোর্ডের দিকগুলো দেখে নিচ্ছি, এক সেকেন্ড…',
    ];
    const thinkEn = [
      'Hmm, let me think about my next move…',
      'Ooh, interesting choice—scanning the board…',
      'Give me a second to find a good reply…',
    ];
    return language === 'bn' ? thinkBn[variant] : thinkEn[variant];
  }

  if (inCheck) {
    if (mode === 'computer' || mode === 'coach') {
      if (turn === humanColor) {
        return difficulty === 'hard' || difficulty === 'expert'
          ? language === 'bn'
            ? 'কিস্তি! আপনার রাজার নিরাপত্তা এখন কঠিন পরীক্ষায়!'
            : 'Check! Your King safety is under real pressure now.'
          : language === 'bn'
          ? 'কিস্তি দিয়েছি! আপনার রাজাকে নিরাপদ ঘরে সরান বা পথ আটকে দিন।'
          : 'Check! Better protect your King right away!';
      }
      return language === 'bn'
        ? 'ওহ! চমৎকার কিস্তি দিয়েছেন—রাজার ঘর খুঁজে নিতে হচ্ছে!'
        : 'Whoa! Sharp check right there—forced me to defend!';
    }
    return language === 'bn'
      ? `${turn === 'w' ? 'সাদা' : 'কালো'} রাজা কিস্তির মুখে!`
      : `${turn === 'w' ? 'White' : 'Black'} King is in check!`;
  }

  if (moves.length === 0) {
    if (mode === 'computer') {
      if (difficulty === 'medium') {
        return language === 'bn'
          ? `হ্যালো! আমি ${personaName}—দেখা যাক আপনার ওপেনিং প্রস্তুতি কেমন!`
          : `Hey! I'm ${personaName}—let's see your opening prep!`;
      }
      if (difficulty === 'hard') {
        return language === 'bn'
          ? `আমি ${personaName}। প্রতিটি ঘরে সতর্ক থাকুন—জমজমাট লড়াই হবে!`
          : `I'm ${personaName}. Every square counts—give me your best game!`;
      }
      if (difficulty === 'expert') {
        return language === 'bn'
          ? `আমি ${personaName}—গ্র্যান্ডমাস্টার স্তরের চ্যালেঞ্জে স্বাগতম!`
          : `I'm ${personaName}. Show me your deepest preparation!`;
      }
      return language === 'bn'
        ? `হাই, আমি ${personaName}! চলো মজার একটা ম্যাচ খেলি!`
        : `Hi, I'm ${personaName}! Let's play!`;
    }
    if (mode === 'coach') {
      return language === 'bn'
        ? 'হ্যালো! আমি কোচ আরিফ—প্রতিটি চালে লাইভ পরামর্শ ও কৌশল জানাব!'
        : "Hello! I'm Coach Arif—I'll share live commentary and tips every move.";
    }
    if (mode === 'local') {
      return language === 'bn'
        ? '১ বনাম ১ ম্যাচ শুরু! সাদা গুটি প্রথম চাল দিয়ে কেন্দ্র দখল করুক।'
        : 'Pass & Play ready! White opens the battle for the center.';
    }
    if (mode === 'saved') {
      return language === 'bn'
        ? 'সংরক্ষিত ম্যাচের চালগুলো ওপরে ট্যাপ করে ধাপে ধাপে দেখুন।'
        : 'Tap any move above to step through this saved match.';
    }
    if (mode === 'lan') {
      return language === 'bn'
        ? `রুমে সংযুক্ত! ${personaName}-এর সাথে লাইভ ১ বনাম ১ শুরু!`
        : `Room connected! Live 1v1 match vs ${personaName}.`;
    }
    return language === 'bn'
      ? `${personaName}-এর সাথে লাইভ ম্যাচ চলছে। শুভকামনা!`
      : `Live match against ${personaName}. Good luck!`;
  }

  if (last.promotion) {
    return language === 'bn'
      ? `বড় পরিবর্তন! পায়াদা ${last.to} ঘরে পৌঁছে শক্তিশালী প্রোমোশন পেল!`
      : `Huge promotion on ${last.to}! That completely transforms the board!`;
  }

  if (last.san === 'O-O-O') {
    return language === 'bn'
      ? 'কুইনসাইড ক্যাসলিং! এবার বিপরীত দিকে দুর্দান্ত আক্রমণের ইঙ্গিত!'
      : 'Queenside castling! Looks like an aggressive attacking race is coming!';
  }

  if (last.san === 'O-O') {
    return language === 'bn'
      ? 'কিংসাইড ক্যাসলিং! রাজা নিরাপদ দুর্গে, নৌকাও খেলায় নামল।'
      : 'Clean kingside castling! King tucked away safely and Rook activated.';
  }

  if (last.captured) {
    const bigPiece = last.captured === 'q' || last.captured === 'r';
    if (mode === 'computer' || mode === 'coach') {
      const playerCaptured = last.color === humanColor;
      if (playerCaptured) {
        return bigPiece
          ? language === 'bn'
            ? `বাঁচাও! (${last.san}) বড় গুটি কেটে বিশাল চাপ তৈরি করলেন!`
            : `Ouch! (${last.san}) Taking a major piece flips the momentum!`
          : language === 'bn'
          ? `দারুণ ক্যাপচার (${last.san})! গুটিগুলোর সাপোর্ট ঠিক রাখুন।`
          : `Nice capture (${last.san})! Keep watching piece defense.`;
      }
      return bigPiece
        ? language === 'bn'
          ? `${last.san} দিয়ে বড় গুটি তুলে নিলাম—এখন পাল্টা কৌশল কী?`
          : `I won a major piece with ${last.san}—what's your counterplay?`
        : language === 'bn'
        ? `${last.san} দিয়ে গুটি কাটলাম—আপনার পরের চাল কী হবে?`
        : `I captured with ${last.san}—what's your reply?`;
    }
    return language === 'bn'
      ? `বোর্ডে বিনিময় (${last.san})! উত্তেজনা আরও বাড়ছে।`
      : `Sharp exchange (${last.san})! Tension is rising on the board.`;
  }

  const openingLine = detectOpeningRemark(moves, language);
  if (openingLine) {
    return openingLine;
  }

  if (moves.length === 1 && (last.san === 'e4' || last.san === 'd4')) {
    return language === 'bn'
      ? `${last.san} দারুণ কেন্দ্রীয় শুরু! কেন্দ্র দখল করাই মূল লক্ষ্য।`
      : `Classic central opening with ${last.san}! Fighting for the center.`;
  }

  if (moves.length <= 6) {
    const openingTipsBn = [
      'ঘোড়া ও গজ দ্রুত কেন্দ্রের দিকে বের করুন।',
      'একই গুটি বারবার না চেলে সব মাইনর গুটি সক্রিয় করুন!',
      'রাজাকে নিরাপদ করতে ক্যাসলিংয়ের পথ তৈরি রাখুন।',
    ];
    const openingTipsEn = [
      'Develop your Knights and Bishops toward the center!',
      'Bring every minor piece into play before launching an attack.',
      'Clear the back rank so you can castle to safety soon.',
    ];
    return language === 'bn' ? openingTipsBn[variant] : openingTipsEn[variant];
  }

  if (moves.length >= 26) {
    const endgameLinesBn = [
      `${last.san} — শেষ ধাপে রাজাকেও সক্রিয় করুন, মুক্ত পায়াদা ম্যাচ জেতায়!`,
      `এন্ডগেম লড়াই জমে উঠেছে (${last.san})! প্রতিটি টেম্পো গুরুত্বপূর্ণ।`,
      `${last.san} চাল হলো—নিখুঁত গণনায় এখন জয়-পরাজয় ঠিক হবে!`,
    ];
    const endgameLinesEn = [
      `${last.san} — activate your King and watch passed pawns in this endgame!`,
      `Tight endgame fight after ${last.san}—every single tempo matters!`,
      `${last.san} played — precision calculation decides the final outcome.`,
    ];
    return language === 'bn' ? endgameLinesBn[variant] : endgameLinesEn[variant];
  }

  const midLinesBn = [
    `${last.san} — খোলা ফাইল ও ডাবল-অ্যাটাকের সুযোগ খুঁজে দেখুন!`,
    `লড়াই জমে উঠেছে (${last.san})—প্রতিপক্ষের হুমকি আগে যাচাই করুন।`,
    `${last.san} চালের পর কেন্দ্র ও দুর্বল ঘরের দিকে নজর রাখুন।`,
  ];
  const midLinesEn = [
    `${last.san} — scan for open files, outposts, and tactical forks!`,
    `Tense middlegame after ${last.san}—check opponent threats first.`,
    `After ${last.san}, look for your worst-placed piece and improve it!`,
  ];
  return language === 'bn' ? midLinesBn[variant] : midLinesEn[variant];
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
