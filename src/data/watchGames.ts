export interface WatchGameRecord {
  id: string;
  titleBn: string;
  titleEn: string;
  whiteName: string;
  whiteRating: number;
  blackName: string;
  blackRating: number;
  year: number;
  result: '1-0' | '0-1' | '1/2-1/2';
  openingBn: string;
  openingEn: string;
  summaryBn: string;
  summaryEn: string;
  movesSan: string[];
  moveNotesBn: Record<number, string>;
  moveNotesEn: Record<number, string>;
}

export const WATCH_GAMES_DATA: WatchGameRecord[] = [
  {
    id: 'opera-game-1858',
    titleBn: 'পল মরফির অপেরা গেম (১৮৫৮)',
    titleEn: "Paul Morphy's Opera Game (1858)",
    whiteName: 'Paul Morphy',
    whiteRating: 2690,
    blackName: 'Duke Karl & Count Isouard',
    blackRating: 2150,
    year: 1858,
    result: '1-0',
    openingBn: 'ফিলিডোর ডিফেন্স',
    openingEn: 'Philidor Defense',
    summaryBn: 'দ্রুত ডেভেলপমেন্ট, পিনের চাপ এবং শেষে দুর্দান্ত কুইন স্যাক্রিফাইসে কিস্তিমাত।',
    summaryEn: 'A masterclass in rapid piece development, relentless pinning, and a famous Queen sacrifice checkmate.',
    movesSan: [
      'e4', 'e5',
      'Nf3', 'd6',
      'd4', 'Bg4',
      'dxe5', 'Bxf3',
      'Qxf3', 'dxe5',
      'Bc4', 'Nf6',
      'Qb3', 'Qe7',
      'Nc3', 'c6',
      'Bg5', 'b5',
      'Nxb5', 'cxb5',
      'Bxb5+', 'Nbd7',
      'O-O-O', 'Rd8',
      'Rxd7', 'Rxd7',
      'Rd1', 'Qe6',
      'Bxd7+', 'Nxd7',
      'Qb8+', 'Nxb8',
      'Rd8#',
    ],
    moveNotesBn: {
      0: 'মরফি সাদা গুটিতে দ্রুত কেন্দ্র দখল ও উন্নয়নের পথ খুলতে যাচ্ছেন।',
      11: 'Bc4 এবং পরে Qb3 দিয়ে কালোর f7 ও b7 উভয় ঘরে যুগপৎ চাপ তৈরি।',
      19: 'Nxb5! মরফির নাইট স্যাক্রিফাইস — কালো রাজাকে মাঝবোর্ডে আটকে ফেলার চাল।',
      23: 'O-O-O! ক্যাসলিং করেই রুখ সোজা d-ফাইলে আক্রমণে যোগ দিল।',
      31: 'Qb8+! রাজার পাশে থাকা শেষ রক্ষাকারী নাইট সরিয়ে দেওয়ার জন্য মন্ত্রীর ত্যাগ।',
      33: 'Rd8#! অপেরা হাউসের ইতিহাসে অবিস্মরণীয় কিস্তিমাত।',
    },
    moveNotesEn: {
      0: 'Morphy opens with 1. e4, aiming for rapid development and open attacking lines.',
      11: 'Bc4 targets the vulnerable f7 square while preparing double attacks.',
      19: 'Nxb5! Morphy sacrifices a Knight to open lines straight toward the uncastled Black King.',
      23: 'O-O-O! Castling brings the Rook directly onto the open d-file with tempo.',
      31: 'Qb8+!! The iconic Queen sacrifice deflecting the last defender.',
      33: 'Rd8#! Checkmate! The Rook and Bishop deliver a clean finish.',
    },
  },
  {
    id: 'legall-mate-classic',
    titleBn: 'লিগ্যালের কিস্তিমাত (১৭৫০)',
    titleEn: "Légal's Mate Classic (1750)",
    whiteName: 'Sire de Légal',
    whiteRating: 2420,
    blackName: 'Saint Brie',
    blackRating: 2100,
    year: 1750,
    result: '1-0',
    openingBn: 'ফিলিডোর ডিফেন্স · পিন ফাঁদ',
    openingEn: 'Philidor Defense · Pin Trap',
    summaryBn: 'গজ দিয়ে পিনের ফাঁদ ভেঙে কীভাবে ঝড়ো আক্রমণে কিস্তিমাত করা যায় তা দেখুন।',
    summaryEn: 'See how White breaks a deceptive Knight pin with a bold Queen sacrifice and mates in 7 moves.',
    movesSan: [
      'e4', 'e5',
      'Nf3', 'd6',
      'Bc4', 'Bg4',
      'Nc3', 'g6',
      'Nxe5', 'Bxd1',
      'Bxf7+', 'Ke7',
      'Nd5#',
    ],
    moveNotesBn: {
      0: 'দ্রুত দুটি মাইনর গুটি (Nf3, Bc4) বের করে f7 ঘরের ওপর নজর।',
      8: 'Nxe5! পিনে থাকা ঘোড়া নিজেই মন্ত্রী ছেড়ে কেন্দ্রের পন নিয়ে নিল!',
      10: 'Bxf7+! গজ দিয়ে f7-এ আক্রমণ — কালো রাজা একমাত্র e7 ঘরে যেতে বাধ্য।',
      12: 'Nd5#! দুটি ঘোড়া ও এক গজের নিখুঁত সমন্বয়ে কিস্তিমাত।',
    },
    moveNotesEn: {
      0: 'White develops rapidly toward the center and the weak f7 pawn.',
      8: 'Nxe5!! Breaking the pin and offering the Queen to unleash a forced mating net.',
      10: 'Bxf7+! Driving the Black King to e7, its only legal square.',
      12: 'Nd5#! Classic checkmate by two Knights and a Bishop.',
    },
  },
  {
    id: 'scholars-mate-defense',
    titleBn: 'স্কলারস মেট প্রতিরোধ ও পাল্টা আক্রমণ',
    titleEn: "Defending Scholar's Mate & Counterplay",
    whiteName: 'Club Attacker',
    whiteRating: 1350,
    blackName: 'Solid Defender',
    blackRating: 1680,
    year: 2024,
    result: '0-1',
    openingBn: 'ওয়েওয়ার্ড কুইন অ্যাটাক',
    openingEn: 'Wayward Queen Attack',
    summaryBn: 'শুরুতেই মন্ত্রী বের করে আক্রমণ করলে শান্তভাবে উন্নয়ন করে কীভাবে সুবিধা নেওয়া যায়।',
    summaryEn: 'How to calmly refute an early Queen raid by developing with tempo and seizing the initiative.',
    movesSan: [
      'e4', 'e5',
      'Qh5', 'Nc6',
      'Bc4', 'g6',
      'Qf3', 'Nf6',
      'Ne2', 'Bg7',
      'Nbc3', 'O-O',
      'd3', 'd6',
      'Bg5', 'Bg4',
      'Qxg4', 'Nxg4',
      'Bxd8', 'Raxd8',
    ],
    moveNotesBn: {
      0: 'শুরুতেই সাদা Qh5 দিয়ে e5 ও f7 একসাথে আক্রমণ করছে।',
      3: 'Nc6! প্রথমে e5 পনটি নিরাপদ রাখা জরুরি।',
      5: 'g6! মন্ত্রীকে তাড়িয়ে দিয়ে কালো রাজা ক্যাসলিংয়ের পথ তৈরি করছে।',
      15: 'Bg4! এবার কালো নিজেই সাদা মন্ত্রীকে পিন করে পাল্টা আঘাত হানল।',
      19: 'Raxd8! বিনিময়ের পর কালো একটি বাড়তি গুটিসহ জয়ের পথে এগিয়ে।',
    },
    moveNotesEn: {
      0: 'White launches an early Queen sortie targeting e5 and f7.',
      3: 'Nc6 calmly defends the e5 pawn while developing a piece.',
      5: 'g6 drives the Queen back and prepares a strong fianchetto on g7.',
      15: 'Bg4! Exploiting the overworked White Queen and winning material.',
      19: 'Raxd8! Black emerges a clear piece ahead with safe king position.',
    },
  },
  {
    id: 'dhaka-grandmaster-endgame',
    titleBn: 'কুইনস গ্যাম্বিট ক্লাসিক কাঠামো',
    titleEn: "Queen's Gambit Classic Structure",
    whiteName: 'GM Reefat Bin-Sattar Style',
    whiteRating: 2510,
    blackName: 'GM Challenger',
    blackRating: 2495,
    year: 2025,
    result: '1/2-1/2',
    openingBn: 'কুইনস গ্যাম্বিট ডিক্লাইন্ড',
    openingEn: "Queen's Gambit Declined",
    summaryBn: 'ক্লাসিক কুইনস গ্যাম্বিটে কেন্দ্র নিয়ন্ত্রণ, ক্যাসলিং ও সুশৃঙ্খল রুক ডেভেলপমেন্টের উদাহরণ।',
    summaryEn: 'Clean opening development, timely castling, and central pawn breaks in the Queen’s Gambit.',
    movesSan: [
      'd4', 'd5',
      'c4', 'e6',
      'Nc3', 'Nf6',
      'Bg5', 'Be7',
      'e3', 'O-O',
      'Nf3', 'Nbd7',
      'Rc1', 'c6',
      'Bd3', 'dxc4',
      'Bxc4', 'Nd5',
      'Bxe7', 'Qxe7',
      'O-O', 'Nxc3',
      'Rxc3', 'e5',
    ],
    moveNotesBn: {
      0: 'd4 ও c4 দিয়ে ধ্রুপদী কেন্দ্র লড়াই শুরু।',
      13: 'Rc1 — আধা-খোলা c-ফাইলে রুখ বসানো হলো।',
      20: 'O-O — দুই পক্ষই রাজা নিরাপদ রেখেছে।',
      23: 'e5! কালো কেন্দ্র ভাঙার সঠিক মুহূর্ত বেছে নিল এবং সমান খেলা তৈরি হলো।',
    },
    moveNotesEn: {
      0: 'Classical central struggle with 1. d4 d5 2. c4.',
      13: 'Rc1 places the Rook on the half-open c-file.',
      20: 'Both Kings are safely castled before central tension releases.',
      23: 'e5! The thematic central break freeing Black’s light-squared Bishop.',
    },
  },
];
