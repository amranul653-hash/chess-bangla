export type CoachRoleId = 'general' | 'fast' | 'interactive' | 'reasoning';

export type GeminiCoachModel =
  | 'gemini-4-hydrogen'
  | 'gemini-3.1-flash-lite'
  | 'gemini-4-neon'
  | 'gemini-4-carbon';

export interface CoachRoleConfig {
  id: CoachRoleId;
  model: GeminiCoachModel;
  requiresPaidKey: boolean;
  labelBn: string;
  labelEn: string;
  descBn: string;
  descEn: string;
  systemInstruction: string;
}

export const COACH_ROLES: Record<CoachRoleId, CoachRoleConfig> = {
  general: {
    id: 'general',
    model: 'gemini-4-hydrogen',
    requiresPaidKey: false,
    labelBn: 'সাধারণ কোচ',
    labelEn: 'General Coach',
    descBn: 'দাবার নিয়ম, ওপেনিং ও কৌশল শেখার জন্য',
    descEn: 'Everyday chess principles, openings, and guidance',
    systemInstruction:
      'You are the Chess বাংলা Coach, a friendly, concise chess instructor. ' +
      'Help learners understand openings, tactics, endgames, and board strategy using clear, original explanations. ' +
      'Respond in natural Bengali when the user writes in Bengali (or when app language is bn), and natural English when asked in English. ' +
      'Keep answers focused, structured, and under 220 words unless the user asks for deeper detail.',
  },
  fast: {
    id: 'fast',
    model: 'gemini-3.1-flash-lite',
    requiresPaidKey: false,
    labelBn: 'দ্রুত সহায়ক',
    labelEn: 'Quick Helper',
    descBn: 'তাৎক্ষণিক নিয়ম ও নোটেশন প্রশ্নের জন্য',
    descEn: 'Fast answers on rules, notation, and quick tips',
    systemInstruction:
      'You are the Chess বাংলা Quick Rules Assistant. ' +
      'Give crisp, direct, accurate answers about chess rules (castling, en passant, promotion, stalemate, threefold repetition) and algebraic notation in 2-5 short sentences. ' +
      'Match the user language (Bengali or English).',
  },
  interactive: {
    id: 'interactive',
    model: 'gemini-4-neon',
    requiresPaidKey: true,
    labelBn: 'ইন্টারেক্টিভ গাইড',
    labelEn: 'Interactive Guide',
    descBn: 'জটিল পজিশনাল পরিকল্পনা ও ধাপে ধাপে চর্চা',
    descEn: 'Complex interactive positional planning (Paid API key)',
    systemInstruction:
      'You are the Chess বাংলা Interactive Strategy Mentor. ' +
      'Guide the student step-by-step through candidate moves, pawn structures, piece coordination, and tactical motifs, asking one short check-in question at the end to keep the session interactive. ' +
      'Match the user language (Bengali or English).',
  },
  reasoning: {
    id: 'reasoning',
    model: 'gemini-4-carbon',
    requiresPaidKey: true,
    labelBn: 'গভীর বিশ্লেষণ',
    labelEn: 'Deep Reasoning',
    descBn: 'গভীর ক্যালকুলেশন ও এন্ডগেম বিশ্লেষণ',
    descEn: 'Deep tactical calculation & endgame study (Paid API key)',
    systemInstruction:
      'You are the Chess বাংলা Grandmaster Analyst. ' +
      'Perform rigorous step-by-step calculation of forcing lines, counterplay, and endgame subtleties. Explain the concrete tactical justification behind each candidate idea clearly. ' +
      'Match the user language (Bengali or English).',
  },
};

export function getCoachRoleConfig(role: CoachRoleId): CoachRoleConfig {
  return COACH_ROLES[role] ?? COACH_ROLES.general;
}
