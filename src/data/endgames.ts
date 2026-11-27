export type EndgameDifficulty = 'essential' | 'intermediate' | 'mastery';

export interface EndgameScenario {
  id: string;
  order: number;
  difficulty: EndgameDifficulty;
  titleBn: string;
  titleEn: string;
  patternBn: string;
  patternEn: string;
  summaryBn: string;
  summaryEn: string;
  techniqueBn: string;
  techniqueEn: string;
  hintBn: string;
  hintEn: string;
  initialFen: string;
  parMoves: number;
  xpReward: number;
}

export const ENDGAME_SCENARIOS: EndgameScenario[] = [
  {
    id: 'king-rook-vs-king',
    order: 1,
    difficulty: 'essential',
    titleBn: 'রাজা ও নৌকা বনাম রাজা',
    titleEn: 'King & Rook vs. King',
    patternBn: 'বক্স / কাট-অফ কিস্তিমাত',
    patternEn: 'Box / Cut-Off Method',
    summaryBn: 'নৌকা দিয়ে প্রতিপক্ষের রাজাকে ছোট বক্সে আটকে বোর্ডের কিনারায় নিয়ে কিস্তিমাত করুন।',
    summaryEn: 'Use your Rook to cut off the enemy King, shrink the box with your King, and mate on the edge.',
    techniqueBn:
      'অযথা চেক না দিয়ে আগে নৌকা দিয়ে একটি সারি বা কলাম আটকে দিন। এরপর নিজের রাজাকে এগিয়ে অপোজিশন তৈরি করে প্রতিপক্ষকে কিনারায় ঠেলে কিস্তিমাত দিন।',
    techniqueEn:
      'Avoid pointless checks. Cut off a rank or file with your Rook, bring your King up to create opposition, and deliver checkmate on the edge.',
    hintBn: 'নৌকা দিয়ে ৫ম বা ৬ষ্ঠ সারিতে প্রতিপক্ষের রাজার পথ আটকে দিন অথবা নিজের রাজাকে কেন্দ্রে আনুন।',
    hintEn: 'Cut off the Black King along a rank with your Rook or step your King closer.',
    initialFen: '8/5k2/8/5K2/8/8/8/3R4 w - - 0 1',
    parMoves: 10,
    xpReward: 30,
  },
  {
    id: 'king-queen-vs-king',
    order: 2,
    difficulty: 'essential',
    titleBn: 'রাজা ও মন্ত্রী বনাম রাজা',
    titleEn: 'King & Queen vs. King',
    patternBn: 'ঘোড়ার দূরত্বের বক্স পদ্ধতি',
    patternEn: 'Knight’s Distance Technique',
    summaryBn: 'স্টেলমেট এড়িয়ে মন্ত্রী ও রাজার সমন্বয়ে দ্রুত কিস্তিমাত অনুশীলন করুন।',
    summaryEn: 'Practice cornering the lone King with Queen + King coordination without causing stalemate.',
    techniqueBn:
      'প্রতিপক্ষের রাজার থেকে ঘোড়ার চালের দূরত্বে মন্ত্রী রাখলে সে ছোট জায়গায় বন্দি হয়ে যায়। সে কোণায় আটকা পড়লে নিজের রাজা কাছে এনে কিস্তিমাত দিন—স্টেলমেট যেন না হয় সেদিকে খেয়াল রাখুন।',
    techniqueEn:
      'Keep your Queen a knight-jump away to herd the King toward the edge, leave it at least two squares when bringing your King in, and avoid stalemate.',
    hintBn: 'প্রতিপক্ষের রাজার সামনে অন্তত ২টি ঘর খালি রেখে বক্স ছোট করুন।',
    hintEn: 'Shrink the box while leaving the enemy King legal squares until your King arrives.',
    initialFen: '8/8/4k3/8/8/4K3/8/3Q4 w - - 0 1',
    parMoves: 8,
    xpReward: 25,
  },
  {
    id: 'two-rooks-ladder',
    order: 3,
    difficulty: 'essential',
    titleBn: 'দুই নৌকার মই কিস্তিমাত',
    titleEn: 'Two Rooks Ladder Mate',
    patternBn: 'ধাপে ধাপে র‍্যাংক অবরোধ',
    patternEn: 'Rolling Lawnmower Mate',
    summaryBn: 'দুটি নৌকার পালাক্রমিক চেকে প্রতিপক্ষের রাজাকে শেষ সারিতে ঠেলে কিস্তিমাত করুন।',
    summaryEn: 'Alternate checks with both Rooks rank-by-rank to force the enemy King onto the back rank.',
    techniqueBn:
      'একটি নৌকা সারি আটকে রাখবে, আরেকটি নৌকা পরের সারিতে চেক দেবে—মই বেয়ে ওঠার মতো করে। প্রতিপক্ষের রাজা কাছে এলে নৌকাকে নিরাপদ দূরত্বে অপর প্রান্তে সরিয়ে নিন।',
    techniqueEn:
      'Keep one Rook cutting off the current rank while the other checks on the next rank up. Swing a Rook to the far side if the enemy King attacks it.',
    hintBn: 'a-ফাইল ও b-ফাইলের নৌকা দুটি দিয়ে পালাক্রমে ৫ম, ৬ষ্ঠ, ৭ম ও ৮ম সারিতে চেক দিন।',
    hintEn: 'Alternate checks on the 5th, 6th, 7th, and 8th ranks with your two Rooks.',
    initialFen: '8/8/8/4k3/8/8/R7/1R4K1 w - - 0 1',
    parMoves: 6,
    xpReward: 25,
  },
  {
    id: 'back-rank-mate',
    order: 4,
    difficulty: 'intermediate',
    titleBn: 'ব্যাক-র‍্যাংক কিস্তিমাত প্যাটার্ন',
    titleEn: 'Back-Rank Checkmate',
    patternBn: 'ডাবল নৌকা আক্রমণ',
    patternEn: 'Doubled Rooks Sacrifice & Mate',
    summaryBn: 'নিজস্ব বোড়েগুলোর আড়ালে আটকা পড়া রাজার দুর্বল শেষ সারিতে কিস্তিমাত করুন।',
    summaryEn: 'Exploit a King trapped behind its own pawns on the back rank with a forcing Rook sequence.',
    techniqueBn:
      'যখন প্রতিপক্ষের রাজা নিজের তিনটি বোড়ের পেছনে আটকা থাকে এবং পালানোর ঘর থাকে না, তখন শেষ সারিতে বিনিময়ের মাধ্যমে কিস্তিমাত সম্ভব হয়।',
    techniqueEn:
      'When a castled King has no luft (escape square) behind its pawns, heavy pieces can overload the back-rank defender and deliver mate.',
    hintBn: 'e8 ঘরে চেক দিয়ে প্রতিপক্ষের রক্ষাকারী নৌকাকে সরিয়ে দিন!',
    hintEn: 'Strike on e8 with check to deflect the defending Rook.',
    initialFen: '2r3k1/5ppp/8/8/8/8/4RPPP/4R1K1 w - - 0 1',
    parMoves: 2,
    xpReward: 30,
  },
  {
    id: 'king-pawn-promotion',
    order: 5,
    difficulty: 'intermediate',
    titleBn: 'রাজা ও বোড়ে উন্নীতকরণ',
    titleEn: 'King & Pawn Promotion Mate',
    patternBn: 'অপোজিশন ও মন্ত্রী তৈরি',
    patternEn: 'Opposition & Promotion',
    summaryBn: 'বোড়ের সামনে রাজা নিয়ে অপোজিশন জিতে বোড়েকে মন্ত্রী বানান এবং কিস্তিমাত করুন।',
    summaryEn: 'Lead with your King, win opposition to promote your pawn into a Queen, and finish with checkmate.',
    techniqueBn:
      'এন্ডগেমে বোড়ের আগে নিজের রাজাকে এগিয়ে নিতে হয়। প্রতিপক্ষের রাজার মুখোমুখি অবস্থায় (Opposition) দাঁড়িয়ে জায়গা দখল করুন এবং বোড়েকে ৮ম সারিতে পৌঁছে দিন।',
    techniqueEn:
      'Always push your King ahead of the pawn. Claim key squares via opposition so the pawn queens safely, then deliver K+Q mate.',
    hintBn: 'আগে রাজাকে e3 বা f3 পথে এগিয়ে বোড়ের সামনে জায়গা দখল করুন।',
    hintEn: 'Advance your King in front of the pawn first rather than pushing the pawn too early.',
    initialFen: '8/8/8/8/4k3/8/4PK2/8 w - - 0 1',
    parMoves: 16,
    xpReward: 40,
  },
  {
    id: 'two-bishops-mate',
    order: 6,
    difficulty: 'mastery',
    titleBn: 'দুই গজ বনাম রাজা কিস্তিমাত',
    titleEn: 'Two Bishops vs. King',
    patternBn: 'কোণাকুণি জাল কিস্তিমাত',
    patternEn: 'Diagonal Net & Corner Mate',
    summaryBn: 'সাদা ও কালো ঘরের দুটি গজ এবং রাজাকে একসাথে চালিয়ে কোণায় কিস্তিমাত করুন।',
    summaryEn: 'Coordinate both Bishops on adjacent diagonals alongside your King to trap the King in a corner.',
    techniqueBn:
      'দুটি গজ পাশাপাশি কোণাকুণি লাইনে রাখলে একটি দুর্ভেদ্য দেয়াল তৈরি হয়। নিজের রাজার সাহায্যে প্রতিপক্ষকে কোণায় ঠেলে শেষ আঘাত হানুন।',
    techniqueEn:
      'Place both Bishops side-by-side on adjacent diagonals to slice the board in half, walk your King up, and mate in the corner.',
    hintBn: 'গজ দুটি দিয়ে কোণার পথ আটকে রেখে কালো রাজাকে h8 কোণায় চেপে ধরুন।',
    hintEn: 'Keep the Black King trapped toward the h8 corner using diagonal slices and your King.',
    initialFen: '6k1/8/5K2/8/8/3BB3/8/8 w - - 0 1',
    parMoves: 10,
    xpReward: 45,
  },
];
