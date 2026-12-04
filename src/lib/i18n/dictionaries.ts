import type { Language } from '../../types/chess';

export interface TranslationDictionary {
  brandName: string;
  brandShort: string;
  tagline: string;
  footerCredit: string;
  guestPlayer: string;
  nav: {
    home: string;
    play: string;
    learn: string;
    puzzles: string;
    watch: string;
    more: string;
    progress: string;
    premium: string;
    settings: string;
    about: string;
    account: string;
    admin: string;
    downloadApk: string;
  };
  splash: {
    startBtn: string;
    skipBtn: string;
  };
  dashboard: {
    welcomePrefix: string;
    welcomeSubtext: string;
    dailyGoalTitle: string;
    minutesUnit: string;
    continueLearning: string;
    courseName: string;
    lessonsProgress: string;
    resumeBtn: string;
    dailyPuzzleTitle: string;
    difficultyBeginner: string;
    solvePuzzleBtn: string;
    quickPlayTitle: string;
    localGame: string;
    offlineLan: string;
    onlineMatch: string;
    vsComputer: string;
    yourProgressTitle: string;
    xpLabel: string;
    streakLabel: string;
    daysUnit: string;
    lessonsLabel: string;
    puzzlesLabel: string;
    recentActivityTitle: string;
    upsellTitle: string;
    upsellBtn: string;
  };
  play: {
    title: string;
    modes: {
      local: string;
      lan: string;
      online: string;
      computer: string;
      saved: string;
    };
    player1: string;
    player2: string;
    white: string;
    black: string;
    turnWhite: string;
    turnBlack: string;
    check: string;
    checkmate: string;
    stalemate: string;
    draw: string;
    timeout: string;
    thinking: string;
    clockRunning: string;
    newGame: string;
    undoMove: string;
    flipBoard: string;
    resign: string;
    offerDraw: string;
    abortGame: string;
    reviewGame: string;
    moveHistory: string;
    howToPlayTitle: string;
    howToPlayItems: string[];
    confirmResignTitle: string;
    confirmResignDesc: string;
    confirmDrawTitle: string;
    confirmDrawDesc: string;
    cancel: string;
    confirm: string;
    promotionTitle: string;
    resultTitle: string;
    totalMoves: string;
    goToDashboard: string;
    coordinates: string;
    legalDots: string;
    lanBadge: string;
    lanDesc: string;
    hostOfflineGame: string;
    joinOfflineGame: string;
  };
  learn: {
    heroTitle: string;
    heroSubtitle: string;
    levels: {
      new_to_chess: string;
      beginner: string;
      intermediate: string;
      advanced: string;
    };
    completed: string;
    open: string;
    locked: string;
    comingSoon: string;
    markComplete: string;
    keyIdea: string;
    practicePrompt: string;
    quizTitle: string;
  };
  puzzles: {
    title: string;
    subtitle: string;
    dailyQuota: string;
    dailyPuzzleTag: string;
    hint: string;
    retry: string;
    nextPuzzle: string;
    showSolution: string;
    wrongMove: string;
    solvedSuccess: string;
    yourMove: string;
  };
  progress: {
    title: string;
    demoNote: string;
    xpAndLevel: string;
    streak: string;
    lessonsCompleted: string;
    puzzlesSolved: string;
    gamesPlayed: string;
    winLossDraw: string;
    weeklyPractice: string;
    achievements: string;
  };
  premium: {
    title: string;
    subtitle: string;
    comparisonTitle: string;
    whyUpgradeTitle: string;
    whyUpgradeBody: string;
    upgradeBtn: string;
    currentPlan: string;
    futureNoticeTitle: string;
    futureNoticeBody: string;
  };
  settings: {
    title: string;
    languageLabel: string;
    themeLabel: string;
    boardStyleLabel: string;
    pieceStyleLabel: string;
    resetDataBtn: string;
    resetConfirmTitle: string;
    resetConfirmDesc: string;
    previewPlanLabel: string;
  };
  about: {
    title: string;
    statement: string;
    whatIsTitle: string;
    whatIsBody: string;
    whyBuiltTitle: string;
    whyBuiltBody: string;
    goalTitle: string;
    goalBody: string;
    missionQuote: string;
  };
}

export const DICTIONARIES: Record<Language, TranslationDictionary> = {
  bn: {
    brandName: 'Chess বাংলা',
    brandShort: 'CB',
    tagline: 'বাংলায় দাবা শিখুন, খেলুন, জিতুন',
    footerCredit: 'Chess বাংলা • Created by Amranul Hoque Rana',
    guestPlayer: 'অতিথি খেলোয়াড়',
    nav: {
      home: 'হোম',
      play: 'খেলুন',
      learn: 'শিখুন',
      puzzles: 'পাজল',
      watch: 'দেখুন',
      more: 'আরও',
      progress: 'অগ্রগতি',
      premium: 'প্রিমিয়াম',
      settings: 'সেটিংস',
      about: 'সম্পর্কে',
      account: 'অ্যাকাউন্ট',
      admin: 'অ্যাডমিন',
      downloadApk: 'Android অ্যাপ',
    },
    splash: {
      startBtn: 'শুরু করুন',
      skipBtn: 'এড়িয়ে যান',
    },
    dashboard: {
      welcomePrefix: 'স্বাগতম',
      welcomeSubtext: 'আজ ১৫ মিনিট অনুশীলন করলে আপনার ধারাবাহিকতা বজায় থাকবে।',
      dailyGoalTitle: 'দৈনিক অনুশীলন লক্ষ্য',
      minutesUnit: 'মিনিট',
      continueLearning: 'শেখা চালিয়ে যান',
      courseName: 'দাবার ভিত্তি',
      lessonsProgress: '১২টি পাঠের মধ্যে সম্পন্ন',
      resumeBtn: 'পাঠে যান',
      dailyPuzzleTitle: 'আজকের পাজল',
      difficultyBeginner: 'প্রাথমিক',
      solvePuzzleBtn: 'পাজল সমাধান করুন',
      quickPlayTitle: 'দ্রুত খেলা',
      localGame: 'লোকাল ১ বনাম ১',
      offlineLan: 'ইন্টারনেট ছাড়া ১ বনাম ১',
      onlineMatch: 'অনলাইন ১ বনাম ১',
      vsComputer: 'কম্পিউটারের সাথে',
      yourProgressTitle: 'আপনার অগ্রগতি',
      xpLabel: 'অভিজ্ঞতা (XP)',
      streakLabel: 'ধারাবাহিকতা',
      daysUnit: 'দিন',
      lessonsLabel: 'পাঠ সম্পন্ন',
      puzzlesLabel: 'পাজল সমাধান',
      recentActivityTitle: 'সাম্প্রতিক কার্যক্রম',
      upsellTitle: 'সীমাহীন পাজল ও বিস্তারিত গেম পর্যালোচনা পান',
      upsellBtn: 'প্ল্যান দেখুন',
    },
    play: {
      title: 'দাবার বোর্ড',
      modes: {
        local: 'লোকাল ১ বনাম ১',
        lan: 'ইন্টারনেট ছাড়া ১ বনাম ১',
        online: 'অনলাইন ১ বনাম ১',
        computer: 'কম্পিউটার',
        saved: 'সংরক্ষিত খেলা',
      },
      player1: 'Player 1',
      player2: 'Player 2',
      white: 'সাদা',
      black: 'কালো',
      turnWhite: 'সাদার চাল',
      turnBlack: 'কালোর চাল',
      check: 'কিস্তি!',
      checkmate: 'কিস্তিমাত!',
      stalemate: 'অচল অবস্থা (Stalemate)',
      draw: 'ড্র হয়েছে',
      timeout: 'সময় শেষ',
      thinking: 'কম্পিউটার ভাবছে…',
      clockRunning: 'আপনার ঘড়ি চলছে',
      newGame: 'নতুন খেলা',
      undoMove: 'চাল ফেরত নিন',
      flipBoard: 'বোর্ড ঘোরান',
      resign: 'হার মানুন',
      offerDraw: 'ড্র প্রস্তাব',
      abortGame: 'খেলা বাতিল',
      reviewGame: 'খেলা পর্যালোচনা করুন',
      moveHistory: 'চালের তালিকা',
      howToPlayTitle: 'কীভাবে খেলবেন',
      howToPlayItems: [
        'সাদা গুটি প্রথম চাল দেয়।',
        'রাজা কিস্তির (Check) মধ্যে থাকতে পারে না।',
        'কিস্তিমাত (Checkmate) হলে খেলা শেষ হয়।',
        'ক্যাসলিং (Castling), অঁ পাসাঁ (En Passant) এবং প্রোমোশন সমর্থিত।',
      ],
      confirmResignTitle: 'আপনি কি সত্যিই হার মানতে চান?',
      confirmResignDesc: 'হার মানলে প্রতিপক্ষকে জয়ী ঘোষণা করে খেলাটি শেষ হবে।',
      confirmDrawTitle: 'ড্র প্রস্তাব নিশ্চিত করুন',
      confirmDrawDesc: 'উভয় খেলোয়াড় সম্মত হলে খেলাটি ড্র হিসেবে শেষ হবে।',
      cancel: 'বাতিল',
      confirm: 'নিশ্চিত করুন',
      promotionTitle: 'পায়াদা রূপান্তর বেছে নিন',
      resultTitle: 'খেলার ফলাফল',
      totalMoves: 'মোট চাল',
      goToDashboard: 'ড্যাশবোর্ডে ফিরুন',
      coordinates: 'ঘরের নাম',
      legalDots: 'বৈধ চালের চিহ্ন',
      lanBadge: 'Casual LAN Game',
      lanDesc: 'একই Wi‑Fi বা hotspot-এ ৪ সংখ্যার রুম কোড দিয়ে সাথে সাথেই ১ বনাম ১ খেলুন।',
      hostOfflineGame: 'Offline Game তৈরি করুন',
      joinOfflineGame: 'Offline Game-এ যোগ দিন',
    },
    learn: {
      heroTitle: 'দাবা শিখুন, এক ধাপ করে',
      heroSubtitle: 'নিয়ম মুখস্থ নয়—চাল দিয়ে শিখুন।',
      levels: {
        new_to_chess: 'একদম শুরু',
        beginner: 'প্রাথমিক',
        intermediate: 'মধ্যম',
        advanced: 'উন্নত',
      },
      completed: 'সম্পন্ন',
      open: 'উন্মুক্ত',
      locked: 'প্রিমিয়াম / তালাবদ্ধ',
      comingSoon: 'শীঘ্রই আসছে',
      markComplete: 'পাঠ সম্পন্ন হিসেবে চিহ্নিত করুন',
      keyIdea: 'মূল ধারণা',
      practicePrompt: 'অনুশীলনের কাজ',
      quizTitle: 'সংক্ষিপ্ত যাচাই',
    },
    puzzles: {
      title: 'কৌশলগত পাজল',
      subtitle: 'বৈধ চালে সঠিক উত্তর খুঁজে বের করুন',
      dailyQuota: 'আজ বাকি আছে',
      dailyPuzzleTag: 'আজকের পাজল',
      hint: 'ইঙ্গিত',
      retry: 'আবার চেষ্টা',
      nextPuzzle: 'পরবর্তী পাজল',
      showSolution: 'সমাধান দেখুন',
      wrongMove: 'এই চালটি সেরা নয়। বোর্ডের হুমকি আবার দেখুন।',
      solvedSuccess: 'চমৎকার! সঠিক চাল খুঁজে পেয়েছেন।',
      yourMove: 'আপনার চাল',
    },
    progress: {
      title: 'আপনার অগ্রগতি ও পরিসংখ্যান',
      demoNote: 'নতুন ব্যবহারকারীর জন্য নিচে প্রাথমিক ডেমো তথ্য ও আপনার সংরক্ষিত অগ্রগতি একত্রে দেখানো হয়েছে।',
      xpAndLevel: 'XP ও ধাপ',
      streak: 'দৈনিক ধারাবাহিকতা',
      lessonsCompleted: 'সম্পন্ন পাঠ',
      puzzlesSolved: 'সমাধান করা পাজল',
      gamesPlayed: 'মোট খেলা',
      winLossDraw: 'জয় / পরাজয় / ড্র',
      weeklyPractice: 'সাপ্তাহিক অনুশীলন (মিনিট)',
      achievements: 'অর্জনসমূহ',
    },
    premium: {
      title: 'Chess বাংলা সদস্যতা প্ল্যান',
      subtitle: 'নিজস্ব গতিতে দাবা চর্চার উপযোগী প্ল্যান বেছে নিন',
      comparisonTitle: 'প্ল্যান তুলনা',
      whyUpgradeTitle: 'কেন আপগ্রেড করবেন?',
      whyUpgradeBody:
        'সীমাহীন পাজল, সম্পূর্ণ পাঠ্যক্রম এবং বিশদ গেম পর্যালোচনার মাধ্যমে নিজের ভুলগুলো দ্রুত শনাক্ত ও সংশোধন করা সহজ হয়।',
      upgradeBtn: 'আপগ্রেড করুন',
      currentPlan: 'বর্তমান প্ল্যান',
      futureNoticeTitle: 'বিকাশ ও নগদ পেমেন্ট (বাংলাদেশ)',
      futureNoticeBody:
        'বাংলাদেশি ব্যবহারকারীরা সরাসরি বিকাশ (bKash) বা নগদ (Nagad) থেকে 01880951223 নম্বরে Send Money করে Transaction ID জমা দিলে যাচাই শেষে প্রিমিয়াম প্ল্যান চালু হবে।',
    },
    settings: {
      title: 'সেটিংস ও পছন্দসমূহ',
      languageLabel: 'ভাষা (Language)',
      themeLabel: 'অ্যাপ থিম',
      boardStyleLabel: 'বোর্ডের রঙ',
      pieceStyleLabel: 'গুটির ধরন',
      resetDataBtn: 'লোকাল ডেমো ডেটা রিসেট করুন',
      resetConfirmTitle: 'সব লোকাল ডেটা মুছে ফেলবেন?',
      resetConfirmDesc: 'আপনার সংরক্ষিত খেলা, পাজল ও পাঠের অগ্রগতি মুছে যাবে।',
      previewPlanLabel: 'ডেভেলপমেন্ট প্ল্যান প্রিভিউ',
    },
    about: {
      title: 'Chess বাংলা সম্পর্কে',
      statement: 'Chess বাংলা হলো Amranul Hoque Rana-এর তৈরি একটি বাংলা-ভিত্তিক modern chess learning platform।',
      whatIsTitle: 'Chess বাংলা কী?',
      whatIsBody:
        'Chess বাংলা হলো বাংলা ভাষায় সহজ, আধুনিক ও বিজ্ঞানসম্মত উপায়ে দাবা শেখা, পাজল সমাধান এবং খেলার একটি পূর্ণাঙ্গ ওয়েব প্ল্যাটফর্ম।',
      whyBuiltTitle: 'কেন তৈরি করা হয়েছে?',
      whyBuiltBody:
        'বাংলাভাষী নতুন ও মাঝারি স্তরের খেলোয়াড়রা যেন মাতৃভাষায় পরিষ্কারভাবে দাবার কৌশল ও নিয়ম বুঝতে পারেন—সে লক্ষ্যেই এই প্ল্যাটফর্মের যাত্রা।',
      goalTitle: 'বাংলা ভাষায় দাবা শেখার লক্ষ্য',
      goalBody:
        'অফলাইন ল্যান ম্যাচ, লোকাল অনুশীলন, কম্পিউটার খেলা ও গঠনমূলক পাঠের মাধ্যমে প্রতিটি খেলোয়াড়কে ধাপে ধাপে আত্মবিশ্বাসী করে তোলা।',
      missionQuote: 'দাবাকে আরও সহজ, আধুনিক এবং সবার জন্য সহজলভ্য করে তোলাই Chess বাংলা-এর লক্ষ্য।',
    },
  },
  en: {
    brandName: 'Chess বাংলা',
    brandShort: 'CB',
    tagline: 'Play, Learn, and Improve in Chess',
    footerCredit: 'Chess বাংলা • Created by Amranul Hoque Rana',
    guestPlayer: 'Guest Player',
    nav: {
      home: 'Home',
      play: 'Play',
      learn: 'Learn',
      puzzles: 'Puzzles',
      watch: 'Watch',
      more: 'More',
      progress: 'Progress',
      premium: 'Premium',
      settings: 'Settings',
      about: 'About',
      account: 'Account',
      admin: 'Admin',
      downloadApk: 'Android App',
    },
    splash: {
      startBtn: 'Enter Arena',
      skipBtn: 'Skip',
    },
    dashboard: {
      welcomePrefix: 'Welcome',
      welcomeSubtext: 'Practising 15 minutes today keeps your daily streak active.',
      dailyGoalTitle: 'Daily Practice Goal',
      minutesUnit: 'min',
      continueLearning: 'Continue Learning',
      courseName: 'Foundations of Chess',
      lessonsProgress: 'completed out of 12 lessons',
      resumeBtn: 'Open Lessons',
      dailyPuzzleTitle: 'Daily Puzzle',
      difficultyBeginner: 'Beginner',
      solvePuzzleBtn: 'Solve Puzzle',
      quickPlayTitle: 'Quick Play',
      localGame: 'Local 1v1',
      offlineLan: 'Offline LAN 1v1',
      onlineMatch: 'Online 1v1',
      vsComputer: 'Vs Computer',
      yourProgressTitle: 'Your Progress',
      xpLabel: 'Total XP',
      streakLabel: 'Current Streak',
      daysUnit: 'days',
      lessonsLabel: 'Lessons Done',
      puzzlesLabel: 'Puzzles Solved',
      recentActivityTitle: 'Recent Activity',
      upsellTitle: 'Unlock unlimited puzzles and detailed game reviews',
      upsellBtn: 'View Plans',
    },
    play: {
      title: 'Chess Arena',
      modes: {
        local: 'Local 1v1',
        lan: 'Offline LAN 1v1',
        online: 'Online 1v1',
        computer: 'Vs Computer',
        saved: 'Saved Games',
      },
      player1: 'Player 1',
      player2: 'Player 2',
      white: 'White',
      black: 'Black',
      turnWhite: 'White to move',
      turnBlack: 'Black to move',
      check: 'Check!',
      checkmate: 'Checkmate!',
      stalemate: 'Stalemate',
      draw: 'Draw',
      timeout: 'Time Out',
      thinking: 'Computer is thinking…',
      clockRunning: 'Your clock is running',
      newGame: 'New Game',
      undoMove: 'Undo Move',
      flipBoard: 'Flip Board',
      resign: 'Resign',
      offerDraw: 'Offer Draw',
      abortGame: 'Abort Game',
      reviewGame: 'Review Game',
      moveHistory: 'Move History',
      howToPlayTitle: 'How to Play',
      howToPlayItems: [
        'White makes the first move.',
        'A King cannot remain in check.',
        'Checkmate ends the game immediately.',
        'Castling, en passant, and promotion are supported.',
      ],
      confirmResignTitle: 'Resign this game?',
      confirmResignDesc: 'Resigning awards the win to your opponent and closes the match.',
      confirmDrawTitle: 'Confirm Draw Agreement',
      confirmDrawDesc: 'Both players agree to end the game in a draw.',
      cancel: 'Cancel',
      confirm: 'Confirm',
      promotionTitle: 'Choose Pawn Promotion',
      resultTitle: 'Game Complete',
      totalMoves: 'Total Moves',
      goToDashboard: 'Go to Dashboard',
      coordinates: 'Coordinates',
      legalDots: 'Legal Move Dots',
      lanBadge: 'Casual LAN Game',
      lanDesc: 'Connect two devices on the same Wi‑Fi or hotspot instantly using a 4-digit room code.',
      hostOfflineGame: 'Host Offline Game',
      joinOfflineGame: 'Join Offline Game',
    },
    learn: {
      heroTitle: 'Learn Chess, One Step at a Time',
      heroSubtitle: 'Master ideas on the board—not by rote memorization.',
      levels: {
        new_to_chess: 'New to Chess',
        beginner: 'Beginner',
        intermediate: 'Intermediate',
        advanced: 'Advanced',
      },
      completed: 'Completed',
      open: 'Available',
      locked: 'Premium / Locked',
      comingSoon: 'Coming Soon',
      markComplete: 'Mark as Complete',
      keyIdea: 'Key Idea',
      practicePrompt: 'Practice Task',
      quizTitle: 'Quick Check',
    },
    puzzles: {
      title: 'Tactical Puzzles',
      subtitle: 'Find the strongest legal continuation',
      dailyQuota: 'Remaining today',
      dailyPuzzleTag: 'Daily Puzzle',
      hint: 'Hint',
      retry: 'Retry',
      nextPuzzle: 'Next Puzzle',
      showSolution: 'View Solution',
      wrongMove: 'Not the best move here. Re-check checks, captures, and threats.',
      solvedSuccess: 'Well played! You found the winning sequence.',
      yourMove: 'Your move',
    },
    progress: {
      title: 'Progress & Statistics',
      demoNote: 'Shows your locally persisted progress alongside starter demo baseline values.',
      xpAndLevel: 'XP & Rank Level',
      streak: 'Daily Streak',
      lessonsCompleted: 'Lessons Completed',
      puzzlesSolved: 'Puzzles Solved',
      gamesPlayed: 'Games Played',
      winLossDraw: 'Wins / Losses / Draws',
      weeklyPractice: 'Weekly Practice (Minutes)',
      achievements: 'Achievements',
    },
    premium: {
      title: 'Chess বাংলা Membership Plans',
      subtitle: 'Choose a structured study tier that fits your practice routine',
      comparisonTitle: 'Feature Comparison',
      whyUpgradeTitle: 'Why Upgrade?',
      whyUpgradeBody:
        'Unlimited puzzles, full tactical lessons, and detailed post-game reviews help you spot recurring mistakes faster.',
      upgradeBtn: 'Upgrade',
      currentPlan: 'Current Plan',
      futureNoticeTitle: 'bKash & Nagad Payment (Bangladesh)',
      futureNoticeBody:
        'Users in Bangladesh can upgrade anytime by sending payment via bKash or Nagad to 01880951223 and submitting their Transaction ID for verification.',
    },
    settings: {
      title: 'Settings & Preferences',
      languageLabel: 'Language',
      themeLabel: 'Appearance Theme',
      boardStyleLabel: 'Board Style',
      pieceStyleLabel: 'Piece Style',
      resetDataBtn: 'Reset Local Demo Data',
      resetConfirmTitle: 'Reset all local data?',
      resetConfirmDesc: 'This clears your local game history, puzzle progress, and completed lessons.',
      previewPlanLabel: 'Dev Preview Plan',
    },
    about: {
      title: 'About Chess বাংলা',
      statement: 'Chess বাংলা is a Bangla-first modern chess learning platform created by Amranul Hoque Rana.',
      whatIsTitle: 'What is Chess বাংলা?',
      whatIsBody:
        'Chess বাংলা is an original bilingual chess academy built to make structured lessons, tactical puzzles, and local/online matches intuitive for Bangla-speaking players.',
      whyBuiltTitle: 'Why Was It Built?',
      whyBuiltBody:
        'Players learn faster when tactical explanations, game reviews, and core rules are clear in their native language without clutter.',
      goalTitle: 'Our Learning Goal',
      goalBody:
        'Combine clean board craft, offline peer-to-peer hotspot play, computer training, and honest post-game insights.',
      missionQuote: 'Making chess clearer, modern, and accessible for everyone is the mission of Chess বাংলা.',
    },
  },
};
