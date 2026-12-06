import type { PlanTier } from '../types/chess';

export interface PlanDefinition {
  tier: PlanTier;
  nameBn: string;
  nameEn: string;
  taglineBn: string;
  taglineEn: string;
  monthlyPriceLabelBn: string;
  monthlyPriceLabelEn: string;
  yearlyPriceLabelBn: string;
  yearlyPriceLabelEn: string;
  limits: {
    dailyPuzzles: number | null; // null = unlimited
    dailyReviews: number | null;
    allLessons: boolean;
    cloudHistory: boolean;
    chessCoach: boolean;
    inGameDialogue: boolean;
    studyPlan: boolean;
    repertoireTools: boolean;
  };
  featuresBn: string[];
  featuresEn: string[];
}

export const PLANS: Record<PlanTier, PlanDefinition> = {
  free: {
    tier: 'free',
    nameBn: 'ফ্রি',
    nameEn: 'Free',
    taglineBn: 'নতুন শুরু ও দৈনিক অনুশীলনের জন্য',
    taglineEn: 'For getting started and daily practice',
    monthlyPriceLabelBn: '০ টাকা / মাস',
    monthlyPriceLabelEn: '$0 / month',
    yearlyPriceLabelBn: '০ টাকা / বছর',
    yearlyPriceLabelEn: '$0 / year',
    limits: {
      dailyPuzzles: 3,
      dailyReviews: 1,
      allLessons: false,
      cloudHistory: false,
      chessCoach: false,
      inGameDialogue: false,
      studyPlan: false,
      repertoireTools: false,
    },
    featuresBn: [
      'প্রতিদিন ৩টি স্ট্যান্ডার্ড পাজল + আজকের পাজল',
      'প্রাথমিক স্তরের সব পাঠ',
      'প্রতিদিন ১টি খেলার পর্যালোচনা',
      'লোকাল ১ বনাম ১, অফলাইন ল্যান ও অনলাইন ক্যাজুয়াল খেলা',
      'বেসিক অগ্রগতি ট্র্যাকিং',
    ],
    featuresEn: [
      '3 standard puzzles daily + Daily Puzzle',
      'Beginner lessons',
      '1 complete game review daily',
      'Local 1v1, Offline LAN 1v1, and Online Casual games',
      'Basic progress tracking',
    ],
  },
  pro: {
    tier: 'pro',
    nameBn: 'প্রো',
    nameEn: 'Pro',
    taglineBn: 'নিয়মিত উন্নতি ও দাবার কোচ সহায়তার জন্য',
    taglineEn: 'For tactical improvement with Chess Coach Arif',
    monthlyPriceLabelBn: '৳১৪৯ / মাস',
    monthlyPriceLabelEn: '৳149 / month',
    yearlyPriceLabelBn: '৳১,৪৯০ / বছর',
    yearlyPriceLabelEn: '৳1,490 / year',
    limits: {
      dailyPuzzles: null,
      dailyReviews: null,
      allLessons: true,
      cloudHistory: true,
      chessCoach: true,
      inGameDialogue: false,
      studyPlan: false,
      repertoireTools: false,
    },
    featuresBn: [
      'দাবার কোচ আরিফ (চ্যাট, বোর্ড বিশ্লেষণ ও কৌশল)',
      'সীমাহীন পাজল অনুশীলন',
      'সম্পূর্ণ পাঠ লাইব্রেরি ও লার্নিং পাথ',
      'সীমাহীন স্ট্যান্ডার্ড গেম রিভিউ',
      'ক্লাউড গেম হিস্ট্রি সংরক্ষণ',
      'বিজ্ঞাপনমুক্ত মনোযোগী পরিবেশ',
    ],
    featuresEn: [
      'Interactive Chess Coach Arif (chat & live board insights)',
      'Unlimited tactical puzzles',
      'Full lesson library & learning paths',
      'Unlimited standard game reviews',
      'Cloud game history sync',
      'Distraction-free experience',
    ],
  },
  master: {
    tier: 'master',
    nameBn: 'মাস্টার',
    nameEn: 'Master',
    taglineBn: 'লাইভ গেম কথোপকথন, দাবার কোচ ও গভীর বিশ্লেষণ',
    taglineEn: 'Live match dialogue, Chess Coach & deep analytics',
    monthlyPriceLabelBn: '৳২৯৯ / মাস',
    monthlyPriceLabelEn: '৳299 / month',
    yearlyPriceLabelBn: '৳২,৯৯০ / বছর',
    yearlyPriceLabelEn: '৳2,990 / year',
    limits: {
      dailyPuzzles: null,
      dailyReviews: null,
      allLessons: true,
      cloudHistory: true,
      chessCoach: true,
      inGameDialogue: true,
      studyPlan: true,
      repertoireTools: true,
    },
    featuresBn: [
      'প্রো প্ল্যানের সব সুবিধা ও দাবার কোচ আরিফ',
      'ম্যাচ চলাকালীন লাইভ কথোপকথন ও ধারাভাষ্য',
      'উন্নত খেলার পরিসংখ্যান ও ওপেনিং টুলস',
      'ব্যক্তিগত অনুশীলন পরিকল্পনা',
      'ভবিষ্যতের নতুন ফিচারে অগ্রাধিকার',
    ],
    featuresEn: [
      'Everything in Pro including Chess Coach Arif',
      'Live in-game opponent dialogue & move commentary',
      'Advanced game statistics & opening repertoire tools',
      'Personalised study plan',
      'Priority access to upcoming tools',
    ],
  },
};
