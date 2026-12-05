import type { ComputerDifficulty, GameResult, PlayerColor } from '../../types/chess';

const BENGALI_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'] as const;

export function toBengaliDigits(value: number | string): string {
  return String(value).replace(/\d/g, (digit) => BENGALI_DIGITS[Number(digit)] ?? digit);
}

export function formatBoardLevelLabel(
  mode: 'hub' | 'local' | 'lan' | 'online' | 'computer' | 'coach' | 'saved',
  difficulty: ComputerDifficulty,
  language: 'bn' | 'en'
): string {
  if (mode === 'coach') {
    return language === 'bn' ? 'চেস কোচ · কৌশলগত পর্যালোচনা' : 'CHESS COACH · TACTICAL';
  }
  if (mode === 'computer') {
    if (difficulty === 'medium') {
      return language === 'bn' ? 'মাধ্যমিক স্তর' : 'INTERMEDIATE LEVEL';
    }
    if (difficulty === 'hard') {
      return language === 'bn' ? 'উন্নত স্তর' : 'ADVANCED LEVEL';
    }
    if (difficulty === 'expert') {
      return language === 'bn' ? 'গ্র্যান্ডমাস্টার স্তর' : 'GRANDMASTER LEVEL';
    }
  }
  return language === 'bn' ? 'শিক্ষানবিস স্তর' : 'BEGINNER LEVEL';
}

export function formatBoardTurnLabel(options: {
  moveCount: number;
  turn: PlayerColor;
  isGameOver: boolean;
  result?: GameResult;
  language: 'bn' | 'en';
}): string {
  const { moveCount, turn, isGameOver, result, language } = options;
  if (isGameOver) {
    const resText = result && result !== '*' ? ` · ${result}` : '';
    return language === 'bn' ? `খেলা সমাপ্ত${resText}` : `Game Over${resText}`;
  }
  const fullMoveNumber = Math.floor(Math.max(0, moveCount) / 2) + 1;
  if (language === 'bn') {
    const turnText = turn === 'w' ? 'সাদার চাল' : 'কালোর চাল';
    return `${toBengaliDigits(fullMoveNumber)}. ${turnText}`;
  }
  const turnText = turn === 'w' ? "White's move" : "Black's move";
  return `${fullMoveNumber}. ${turnText}`;
}
