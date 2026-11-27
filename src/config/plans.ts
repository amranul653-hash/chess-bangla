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
    taglineBn: 'নিয়মিত উন্নতি ও কৌশল চর্চার জন্য',
    taglineEn: 'For consistent tactical improvement',
    monthlyPriceLabelBn: 'Stripe-এ নির্ধারিত',
    monthlyPriceLabelEn: 'Configured via Stripe',
    yearlyPriceLabelBn: 'Stripe-এ নির্ধারিত',
    yearlyPriceLabelEn: 'Configured via Stripe',
    limits: {
      dailyPuzzles: null,
      dailyReviews: null,
      allLessons: true,
      cloudHistory: true,
      studyPlan: false,
      repertoireTools: false,
    },
    featuresBn: [
      'সীমাহীন পাজল অনুশীলন',
      'সম্পূর্ণ পাঠ লাইব্রেরি ও লার্নিং পাথ',
      'সীমাহীন স্ট্যান্ডার্ড গেম রিভিউ',
      'ক্লাউড গেম হিস্ট্রি সংরক্ষণ',
      'বিজ্ঞাপনমুক্ত মনোযোগী পরিবেশ',
    ],
    featuresEn: [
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
    taglineBn: 'গভীর বিশ্লেষণ ও ব্যক্তিগত স্টাডি প্ল্যান',
    taglineEn: 'Deep statistics and structured study tools',
    monthlyPriceLabelBn: 'Stripe-এ নির্ধারিত',
    monthlyPriceLabelEn: 'Configured via Stripe',
    yearlyPriceLabelBn: 'Stripe-এ নির্ধারিত',
    yearlyPriceLabelEn: 'Configured via Stripe',
    limits: {
      dailyPuzzles: null,
      dailyReviews: null,
      allLessons: true,
      cloudHistory: true,
      studyPlan: true,
      repertoireTools: true,
    },
    featuresBn: [
      'প্রো প্ল্যানের সব সুবিধা',
      'উন্নত খেলার পরিসংখ্যান',
      'ব্যক্তিগত অনুশীলন পরিকল্পনা',
      'ওপেনিং রেপার্টরি সহায়ক টুলস',
      'ভবিষ্যতের নতুন ফিচারে অগ্রাধিকার',
    ],
    featuresEn: [
      'Everything in Pro',
      'Advanced game statistics',
      'Personalised study plan',
      'Opening repertoire tools',
      'Priority access to upcoming tools',
    ],
  },
};
