import { Chess } from 'chess.js';
import type { GameSummary, Language, PlayerColor, PlayerProgressState } from '../../types/chess';

export interface OpeningRepertoireEntry {
  id: string;
  side: PlayerColor;
  eco: string;
  nameBn: string;
  nameEn: string;
  sans: string[];
  fen: string;
  keyIdeaBn: string;
  keyIdeaEn: string;
  targetDifficulty: 'medium' | 'hard' | 'expert';
}

export interface StudyPlanStep {
  id: string;
  titleBn: string;
  titleEn: string;
  detailBn: string;
  detailEn: string;
  actionRoute: string;
  actionLabelBn: string;
  actionLabelEn: string;
  priorityLabelBn: string;
  priorityLabelEn: string;
}

function buildFenFromSans(sans: string[]): string {
  const chess = new Chess();
  for (const san of sans) {
    chess.move(san);
  }
  return chess.fen();
}

export const MASTER_OPENING_REPERTOIRE: OpeningRepertoireEntry[] = [
  {
    id: 'italian-game',
    side: 'w',
    eco: 'C50',
    nameBn: 'ইতালিয়ান গেম (Giuoco Piano)',
    nameEn: 'Italian Game (Giuoco Piano)',
    sans: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3'],
    fen: buildFenFromSans(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3']),
    keyIdeaBn: 'f7 দুর্বলতায় চাপ রেখে c3 ও d4 দিয়ে শক্তিশালী কেন্দ্র গড়া।',
    keyIdeaEn: 'Pressure f7 and prepare c3-d4 to seize full central control.',
    targetDifficulty: 'hard',
  },
  {
    id: 'ruy-lopez',
    side: 'w',
    eco: 'C65',
    nameBn: 'রুই লোপেজ (স্প্যানিশ ওপেনিং)',
    nameEn: 'Ruy Lopez (Spanish Opening)',
    sans: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'Nf6', 'O-O'],
    fen: buildFenFromSans(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'Nf6', 'O-O']),
    keyIdeaBn: 'c6 ঘোড়ায় চাপ সৃষ্টি করে দীর্ঘমেয়াদি পজিশনাল সুবিধা নেওয়া।',
    keyIdeaEn: 'Challenge the e5 defender on c6 while castling safely early.',
    targetDifficulty: 'expert',
  },
  {
    id: 'queens-gambit',
    side: 'w',
    eco: 'D30',
    nameBn: 'কুইনস গ্যাম্বিট (Queen’s Gambit)',
    nameEn: "Queen's Gambit",
    sans: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6'],
    fen: buildFenFromSans(['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6']),
    keyIdeaBn: 'c4 সৈন্য দিয়ে d5 কেন্দ্রে আক্রমণ করে কৌশলগত জায়গা নেওয়া।',
    keyIdeaEn: 'Undermine Black’s d5 stronghold with c4 and open lines for the pieces.',
    targetDifficulty: 'expert',
  },
  {
    id: 'sicilian-najdorf-setup',
    side: 'b',
    eco: 'B54',
    nameBn: 'সিসিলিয়ান ডিফেন্স (আক্রমণাত্মক)',
    nameEn: 'Sicilian Defense (Counterplay)',
    sans: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6'],
    fen: buildFenFromSans(['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6']),
    keyIdeaBn: 'সেমি-ওপেন c-ফাইল ব্যবহার করে কুইনসাইডে পাল্টা আক্রমণ গড়ে তোলা।',
    keyIdeaEn: 'Create asymmetric play along the half-open c-file on the queenside.',
    targetDifficulty: 'expert',
  },
  {
    id: 'caro-kann-classical',
    side: 'b',
    eco: 'B12',
    nameBn: 'ক্যারো-কান ডিফেন্স (মজবুত)',
    nameEn: 'Caro-Kann Defense (Solid)',
    sans: ['e4', 'c6', 'd4', 'd5', 'Nc3', 'dxe4', 'Nxe4'],
    fen: buildFenFromSans(['e4', 'c6', 'd4', 'd5', 'Nc3', 'dxe4', 'Nxe4']),
    keyIdeaBn: 'হালকা-ঘরের বিশপ বের করে কোনো দুর্বলতা ছাড়াই এন্ডগেমে সুবিধা রাখা।',
    keyIdeaEn: 'Avoid light-squared bishop entrapment and reach a structurally sound endgame.',
    targetDifficulty: 'hard',
  },
  {
    id: 'french-classical',
    side: 'b',
    eco: 'C02',
    nameBn: 'ফ্রেঞ্চ ডিফেন্স (ক্লাসিক্যাল)',
    nameEn: 'French Defense (Counter-Strike)',
    sans: ['e4', 'e6', 'd4', 'd5', 'e5', 'c5'],
    fen: buildFenFromSans(['e4', 'e6', 'd4', 'd5', 'e5', 'c5']),
    keyIdeaBn: 'e5 চেইনের গোড়া d4-এ ...c5 ও ...Nc6 দিয়ে ধারাবাহিক চাপ দেওয়া।',
    keyIdeaEn: 'Strike at the base of White’s pawn chain on d4 with ...c5.',
    targetDifficulty: 'hard',
  },
];

export function buildMasterStudyPlan(
  progress: PlayerProgressState,
  completedEndgameCount: number,
  matches: GameSummary[],
  _language: Language
): StudyPlanStep[] {
  const completedLessons = progress.completedLessonIds.length;
  const solvedPuzzles = progress.solvedPuzzleIds.length;
  const recentLosses = matches.filter((m) => {
    if (m.result === '1/2-1/2' || m.result === '*') return false;
    const isBlackComputer = m.mode === 'computer' && m.blackName.toLowerCase().includes('vikram');
    return isBlackComputer ? m.result === '0-1' : m.result === '0-1';
  }).length;

  const steps: StudyPlanStep[] = [];

  if (completedLessons < 16) {
    steps.push({
      id: 'study-curriculum',
      titleBn: 'কৌশলগত ভিত্তি ও ওপেনিং পাঠ সম্পন্ন করুন',
      titleEn: 'Complete Core Tactics & Opening Course',
      detailBn: `এখন পর্যন্ত ${completedLessons}/২৬ পাঠ শেষ হয়েছে। পাঠ ১৩–১৯ শেষ করলে মিডলগেমের ভুল দ্রুত কমবে।`,
      detailEn: `You have completed ${completedLessons}/26 lessons. Finish Lessons 13–19 to sharpen opening and tactical patterns.`,
      actionRoute: '/learn?tab=lessons',
      actionLabelBn: 'পাঠ্যক্রমে যান',
      actionLabelEn: 'Open Course',
      priorityLabelBn: 'অগ্রাধিকার ১',
      priorityLabelEn: 'Priority 1',
    });
  } else {
    steps.push({
      id: 'study-mastery',
      titleBn: 'জিএম বিক্রম (২০০০ রেটিং)-এর বিরুদ্ধে গভীর অনুশীলন',
      titleEn: 'Test Preparation vs GM Vikram (2000 ELO)',
      detailBn: 'লাইভ ইভ্যাল বার অন রেখে ২০০ পজিশনাল ও ট্যাকটিক্যাল ম্যাচ খেলুন।',
      detailEn: 'Play deep 4-ply training matches with your Master Live Eval Bar enabled.',
      actionRoute: '/play?mode=computer',
      actionLabelBn: 'ম্যাচে যান',
      actionLabelEn: 'Challenge GM Bot',
      priorityLabelBn: 'অগ্রাধিকার ১',
      priorityLabelEn: 'Priority 1',
    });
  }

  steps.push({
    id: 'study-tactics',
    titleBn:
      solvedPuzzles < 15
        ? 'প্রতিদিন ১০টি পিন, ফর্ক ও ডিসকভার্ড অ্যাটাক পাজল সমাধান করুন'
        : 'উচ্চ রেটিং ট্যাকটিক্যাল পাজল স্ট্রিক ধরে রাখুন',
    titleEn:
      solvedPuzzles < 15
        ? 'Solve 10 Daily Pin, Fork & Back-Rank Puzzles'
        : 'Maintain High-Rating Tactical Streaks',
    detailBn: `বর্তমান পাজল রেটিং ${progress.puzzleRating} (${solvedPuzzles}টি সমাধান)। দৈনিক ১৫ মিনিট ভিশন তীক্ষ্ণ রাখবে।`,
    detailEn: `Current puzzle rating: ${progress.puzzleRating} (${solvedPuzzles} solved). 15 min daily builds calculation speed.`,
    actionRoute: '/puzzles',
    actionLabelBn: 'পাজল শুরু করুন',
    actionLabelEn: 'Solve Puzzles',
    priorityLabelBn: 'দৈনিক রুটিন',
    priorityLabelEn: 'Daily Drill',
  });

  if (completedEndgameCount < 4) {
    steps.push({
      id: 'study-endgames',
      titleBn: 'রুক ও কুইন কিস্তিমাত এন্ডগেম অনুশীলন',
      titleEn: 'Master Fundamental Rook & Queen Checkmates',
      detailBn: `এন্ডগেম সম্পন্ন: ${completedEndgameCount}/৪। জেতা অবস্থান কখনো ড্র হতে দেবেন না।`,
      detailEn: `Endgames mastered: ${completedEndgameCount}/4. Convert winning advantages cleanly without stalemate.`,
      actionRoute: '/learn?tab=endgames',
      actionLabelBn: 'এন্ডগেমে যান',
      actionLabelEn: 'Practice Endgames',
      priorityLabelBn: 'এন্ডগেম লক্ষ্য',
      priorityLabelEn: 'Endgame Goal',
    });
  } else {
    steps.push({
      id: 'study-review',
      titleBn: 'পোস্ট-গেম ইঞ্জিন বিশ্লেষণ ও ভুল সংশোধন',
      titleEn: 'Review Saved Games & Eliminate Blunders',
      detailBn:
        recentLosses > 0
          ? 'সাম্প্রতিক পরাজিত ম্যাচগুলোর ক্রিটিক্যাল মুহূর্ত ইঞ্জিন রিভিউতে দেখুন।'
          : 'আপনার সংরক্ষিত ম্যাচগুলো রিভিউ করে অ্যাকুরেসি ৯০%+ এ তুলুন।',
      detailEn:
        recentLosses > 0
          ? 'Inspect critical turning points from recent losses in Full Game Review.'
          : 'Audit your saved games in Full Game Review to push accuracy above 90%.',
      actionRoute: '/play?mode=saved',
      actionLabelBn: 'সংরক্ষিত খেলা দেখুন',
      actionLabelEn: 'Open Saved Games',
      priorityLabelBn: 'বিশ্লেষণ',
      priorityLabelEn: 'Review',
    });
  }

  return steps;
}
