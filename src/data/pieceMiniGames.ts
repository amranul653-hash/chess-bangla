import type { PieceMiniGameConfig, PieceMiniGameId } from '../lib/chess/pieceMiniGame';

export const PIECE_MINI_GAMES: PieceMiniGameConfig[] = [
  {
    id: 'pawn',
    lessonId: 'lesson-7',
    order: 1,
    pieceType: 'p',
    titleBn: 'পায়াদা (Pawn)',
    titleEn: 'The Pawn',
    subtitleBn: 'সামনে চলা ও কোণাকুণি ক্যাপচার',
    subtitleEn: 'Forward march & diagonal capture',
    introBannerBn:
      'পায়াদা (Pawn) কেবল সোজা সামনে ১ ঘর (প্রথম চালে ২ ঘর) চলতে পারে, কিন্তু প্রতিপক্ষের গুটি কাটে সামনের কোণাকুণি ১ ঘরে। নিচের লক্ষ্যবস্তুগুলো কেটে লেসনটি সম্পন্ন করুন!',
    introBannerEn:
      'The Pawn moves straight forward 1 square (or 2 on its very first move), and captures 1 square diagonally forward. Capture all targets below to complete this lesson!',
    rulesBn: [
      'সোজা সামনে ১ ঘর চলে (শুরুর সারি থেকে চাইলে ২ ঘর)।',
      'সামনের কোণাকুণি ১ ঘরে থাকা লক্ষ্যবস্তু ক্যাপচার করে।',
      'পায়াদা কখনোই পেছনে বা পাশে চলতে পারে না।',
    ],
    rulesEn: [
      'Advances straight forward 1 square (or 2 from its starting rank).',
      'Captures enemy targets 1 square diagonally forward.',
      'Pawns can never move backward or sideways.',
    ],
    startSquare: 'e2',
    targets: [
      { square: 'd5', pieceType: 'p' },
      { square: 'e6', pieceType: 'p' },
      { square: 'f7', pieceType: 'p' },
    ],
  },
  {
    id: 'rook',
    lessonId: 'lesson-4',
    order: 2,
    pieceType: 'r',
    titleBn: 'নৌকা (Rook)',
    titleEn: 'The Rook',
    subtitleBn: 'সোজা লাইনে দূরপাল্লার চাল',
    subtitleEn: 'Long-range straight-line movement',
    introBannerBn:
      'নৌকা (Rook) সোজা ওপর-নিচ এবং ডানে-বামে যতদূর খুশি যেতে পারে, তবে অন্য গুটির ওপর দিয়ে লাফ দিতে পারে না। নিচের লক্ষ্যবস্তুগুলো কেটে লেসনটি সম্পন্ন করুন!',
    introBannerEn:
      'The Rook slides straight up, down, left, or right as far as the path is clear, without jumping over pieces. Capture all targets below to complete this lesson!',
    rulesBn: [
      'সামনে, পেছনে, ডানে ও বামে সোজা লাইনে যেকোনো দূরত্ব পর্যন্ত চলে।',
      'কোণাকুণি চলতে বা অন্য গুটির ওপর দিয়ে লাফ দিতে পারে না।',
      'যে ঘরে লক্ষ্যবস্তু আছে সেখানে বসেই সেটিকে ক্যাপচার করে।',
    ],
    rulesEn: [
      'Slides any number of open squares horizontally or vertically.',
      'Cannot move diagonally or jump over blocking pieces.',
      'Captures an enemy target by landing on its square.',
    ],
    startSquare: 'd4',
    targets: [
      { square: 'd7', pieceType: 'p' },
      { square: 'h7', pieceType: 'p' },
      { square: 'h2', pieceType: 'p' },
    ],
  },
  {
    id: 'knight',
    lessonId: 'lesson-6',
    order: 3,
    pieceType: 'n',
    titleBn: 'ঘোড়া (Knight)',
    titleEn: 'The Knight',
    subtitleBn: '"L" আকৃতির বিশেষ লাফ',
    subtitleEn: 'L-shaped jumps across the board',
    introBannerBn:
      'ঘোড়া (Knight) "L" আকৃতিতে—দুই ঘর একদিকে এবং এক ঘর পাশে—লাফ দিয়ে চলে এবং অন্য গুটির ওপর দিয়ে লাফ দিতে পারে। নিচের লক্ষ্যবস্তুগুলো কেটে লেসনটি সম্পন্ন করুন!',
    introBannerEn:
      'The Knight leaps in an "L" shape—2 squares in one direction and 1 square perpendicular—and is the only piece that can jump over others. Capture all targets below!',
    rulesBn: [
      'দুই ঘর সোজা + এক ঘর পাশে ("L" আকৃতি) লাফ দিয়ে চলে।',
      'দাবায় একমাত্র ঘোড়াই অন্য গুটির ওপর দিয়ে লাফ দিতে পারে।',
      'প্রতিটি চালে ঘোড়া সাদা থেকে কালো বা কালো থেকে সাদা ঘরে যায়।',
    ],
    rulesEn: [
      'Jumps 2 squares in one cardinal direction plus 1 square perpendicular.',
      'The only chess piece able to leap over other pieces.',
      'Always lands on the opposite square color.',
    ],
    startSquare: 'd4',
    targets: [
      { square: 'e6', pieceType: 'p' },
      { square: 'g5', pieceType: 'p' },
      { square: 'f3', pieceType: 'p' },
    ],
  },
  {
    id: 'bishop',
    lessonId: 'lesson-5',
    order: 4,
    pieceType: 'b',
    titleBn: 'গজ (Bishop)',
    titleEn: 'The Bishop',
    subtitleBn: 'কোণাকুণি গতিপথ',
    subtitleEn: 'Diagonal sliding reach',
    introBannerBn:
      'গজ (Bishop) কেবল কোণাকুণি পথে যতদূর খুশি যেতে পারে এবং পুরো খেলায় নিজের রঙের ঘরেই থাকে। নিচের লক্ষ্যবস্তুগুলো কেটে লেসনটি সম্পন্ন করুন!',
    introBannerEn:
      'The Bishop glides diagonally across any number of empty squares and always stays on its starting square color. Capture all targets below to complete this lesson!',
    rulesBn: [
      'যেকোনো খোলা কোণাকুণি (diagonal) লাইনে যতদূর খুশি চলতে পারে।',
      'সোজা সামনে-পেছনে বা ডানে-বামে যেতে পারে না।',
      'শুরুর ঘরের রঙেই আজীবন চলাচল করে।',
    ],
    rulesEn: [
      'Slides any distance along open diagonals.',
      'Cannot move horizontally, vertically, or jump over pieces.',
      'Always remains on the same square color.',
    ],
    startSquare: 'd4',
    targets: [
      { square: 'g7', pieceType: 'p' },
      { square: 'h6', pieceType: 'p' },
      { square: 'c1', pieceType: 'p' },
    ],
  },
  {
    id: 'queen',
    lessonId: 'lesson-3',
    order: 5,
    pieceType: 'q',
    titleBn: 'মন্ত্রী (Queen)',
    titleEn: 'The Queen',
    subtitleBn: 'নৌকা ও গজের সম্মিলিত শক্তি',
    subtitleEn: 'Straight + diagonal powerhouse',
    introBannerBn:
      'মন্ত্রী (Queen) হলো সবচেয়ে শক্তিশালী গুটি—এটি সোজা এবং কোণাকুণি উভয় পথেই যতদূর খুশি চলতে পারে! নিচের লক্ষ্যবস্তুগুলো কেটে লেসনটি সম্পন্ন করুন!',
    introBannerEn:
      'The Queen is the most powerful piece—combining Rook and Bishop movement to slide straight or diagonally as far as the path is clear. Capture all targets below!',
    rulesBn: [
      'ওপর-নিচ, ডানে-বামে এবং কোণাকুণি ৮ দিকেই যতদূর খুশি চলতে পারে।',
      'ঘোড়ার মতো "L" আকৃতিতে লাফ দিতে পারে না।',
      'পথে অন্য গুটি থাকলে তার ওপর দিয়ে লাফ দেওয়া যায় না।',
    ],
    rulesEn: [
      'Moves any distance straight (ranks/files) or diagonally in 8 directions.',
      'Cannot jump in an L-shape like a Knight or leap over blockers.',
      'Combines the power of both Rook and Bishop.',
    ],
    startSquare: 'd4',
    targets: [
      { square: 'd8', pieceType: 'p' },
      { square: 'h4', pieceType: 'p' },
      { square: 'b4', pieceType: 'p' },
    ],
  },
  {
    id: 'king',
    lessonId: 'lesson-2',
    order: 6,
    pieceType: 'k',
    titleBn: 'রাজা (King)',
    titleEn: 'The King',
    subtitleBn: 'যেকোনো দিকে এক ঘর করে চাল',
    subtitleEn: 'One step in any direction',
    introBannerBn:
      'রাজা (King) সামনে, পেছনে, পাশে বা কোণাকুণি—যেকোনো দিকে একবারে কেবল ১ ঘর করে চলতে এবং কাটতে পারে। নিচের লক্ষ্যবস্তুগুলো কেটে লেসনটি সম্পন্ন করুন!',
    introBannerEn:
      'The King can move and capture exactly 1 square at a time in any direction—straight or diagonal. Capture all targets below to complete this lesson!',
    rulesBn: [
      'যেকোনো দিকে (সোজা বা কোণাকুণি) একবারে কেবল ১ ঘর চলে।',
      'আশেপাশের ৮টি ঘরেই ক্যাপচার করতে পারে।',
      'প্রকৃত খেলায় রাজা কখনোই আক্রান্ত (Check) ঘরে যেতে পারে না।',
    ],
    rulesEn: [
      'Moves 1 square at a time horizontally, vertically, or diagonally.',
      'Captures targets on any adjacent square.',
      'In a real game, the King may never move onto an attacked square.',
    ],
    startSquare: 'd4',
    targets: [
      { square: 'e5', pieceType: 'p' },
      { square: 'f5', pieceType: 'p' },
      { square: 'g6', pieceType: 'p' },
    ],
  },
];

export const PIECE_MINI_GAME_BY_ID: Record<PieceMiniGameId, PieceMiniGameConfig> =
  PIECE_MINI_GAMES.reduce(
    (acc, item) => {
      acc[item.id] = item;
      return acc;
    },
    {} as Record<PieceMiniGameId, PieceMiniGameConfig>
  );

export const LESSON_ID_TO_MINI_GAME_ID: Record<string, PieceMiniGameId> =
  PIECE_MINI_GAMES.reduce(
    (acc, item) => {
      acc[item.lessonId] = item.id;
      return acc;
    },
    {} as Record<string, PieceMiniGameId>
  );
