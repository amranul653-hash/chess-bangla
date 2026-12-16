import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Bot,
  Flag,
  FolderOpen,
  Globe,
  Lightbulb,
  Loader2,
  Menu,
  RotateCcw,
  SearchCheck,
  Sparkles,
  Trophy,
  Undo2,
  Users,
  Wifi,
} from 'lucide-react';
import { z } from 'zod';
import { ArenaChessBoard } from '../components/chess/ArenaChessBoard';
import { ChessPieceSvg } from '../components/chess/ChessPieceSvg';
import {
  FloatingBoardReactions,
  type FloatingReactionBurst,
} from '../components/chess/FloatingBoardReactions';
import { GameOptionsModal } from '../components/chess/GameOptionsModal';
import { GameReviewModal } from '../components/chess/GameReviewModal';
import { HorizontalMoveBar } from '../components/chess/HorizontalMoveBar';
import { LiveCoachTacticalPanel } from '../components/chess/LiveCoachTacticalPanel';
import { MatchChatPanel } from '../components/chess/MatchChatPanel';
import { MoveHistorySidebar } from '../components/chess/MoveHistorySidebar';
import { OfflineLanGameModal } from '../components/chess/OfflineLanGameModal';
import { OfflineLanSetup } from '../components/chess/OfflineLanSetup';
import { OfflineMatchHistory } from '../components/chess/OfflineMatchHistory';
import { OnlineArenaPanel } from '../components/chess/OnlineArenaPanel';
import { OpponentDialogueCard } from '../components/chess/OpponentDialogueCard';
import { PlayHubFlow, type PlayHubLaunchConfig } from '../components/chess/PlayHubFlow';
import { BrandMark } from '../components/ui/BrandMark';
import { Modal } from '../components/ui/Modal';
import { useChessClock } from '../hooks/useChessClock';
import { useLanGame } from '../hooks/useLanGame';
import { getLanConnectionStateMeta } from '../lib/lan/lan-setup-helpers';
import {
  buildOpponentDialogue,
  computeUndoTransition,
  getOpponentPersona,
} from '../lib/chess/activeGameDialogue';
import { formatClockMs, TIME_CONTROLS } from '../lib/chess/clock';
import {
  formatCustomClockLabel,
  mapCustomClockToNearestServerId,
  type CustomClockSpec,
} from '../lib/chess/customTimeControl';
import {
  canPlanUseInGameDialogue,
  getEntitlementSnapshot,
} from '../lib/chess/entitlements';
import { getLocalDateKey } from '../lib/chess/puzzles';
import { crazyGamesLifecycle, isCrazyGamesMode } from '../lib/platform/crazygames';
import {
  buildPgnFromMoves,
  getBoardStatus,
  getCapturedAndMaterial,
  isPromotionMove,
  tryMakeMove,
} from '../lib/chess/rules';
import { ChessEngineService } from '../lib/chess/stockfish/engineService';
import { pickSmartMoveHint } from '../lib/chess/moveHint';
import {
  appendChatMessageIdempotent,
  createSystemChatMessage,
  findNewEmojiMessages,
  resolveReactionById,
  sanitizeMatchChatText,
  type MatchChatMessage,
} from '../lib/chat/matchChat';
import {
  playChessMoveSound,
  playChessSound,
  type ChessSoundEvent,
} from '../lib/audio/chessSounds';
import { useApp } from '../lib/i18n/useTranslation';
import {
  clearActiveLocalGameSnapshot,
  loadActiveLocalGameSnapshot,
  localGameRepository,
  saveActiveLocalGameSnapshot,
  touchStreakAndPractice,
} from '../lib/repositories/localRepositories';
import { formatResultReasonLabel } from '../lib/storage/offlineMatchStorage';
import { XP_REWARDS } from '../config/xp';
import type {
  ComputerDifficulty,
  GameMode,
  GameResult,
  GameResultReason,
  GameReviewResult,
  GameSummary,
  MoveRecord,
  PlayerColor,
  TimeControlId,
} from '../types/chess';
import { INITIAL_ELO_RATING } from '../config/analysis';
import {
  canAbortOnlineGame,
  computeLiveOnlineClocks,
  normalizeGuestPlayerId,
  onlineRoomToGameSummary,
  resolveOnlinePlayerColor,
  type OnlineGameRoom,
} from '../lib/online/onlineMatchHelpers';
import {
  abortOnlineGame,
  claimOnlineTimeout,
  formatFirestoreUiError,
  getOnlineGameById,
  offerOrRespondOnlineDraw,
  requestOrAcceptOnlineRematch,
  resignOnlineGame,
  sendOnlineChatOrReaction,
  submitOnlineMove,
  subscribeOnlineGameWithChat,
} from '../lib/online/firestoreOnlineService';

type PlayTab = GameMode | 'coach' | 'saved' | 'hub';

const activeLocalSchema = z.object({
  fen: z.string(),
  moves: z.array(z.any()),
  timeControlId: z.enum(['10m', '5m', '3m', '15_10', 'unlimited']),
  clock: z.any(),
  startedAt: z.number(),
});

export const PlayPage: React.FC = () => {
  const {
    t,
    language,
    settings,
    progress,
    setProgress,
    user,
    effectivePlan,
    setImmersivePlayActive,
    setLiveBoardContext,
  } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();

  const rawModeParam = searchParams.get('mode') as PlayTab | null;
  const hasExplicitOnlineParam = Boolean(searchParams.get('game') || searchParams.get('invite'));
  const hasExplicitSavedParam = Boolean(searchParams.get('replay') || searchParams.get('review'));
  const resolvedInitialTab: PlayTab =
    rawModeParam && ['local', 'lan', 'online', 'computer', 'coach', 'saved', 'hub'].includes(rawModeParam)
      ? rawModeParam
      : hasExplicitOnlineParam
      ? 'online'
      : hasExplicitSavedParam
      ? 'saved'
      : 'hub';
  const initialTc = (searchParams.get('tc') as TimeControlId) || '10m';

  const [activeTab, setActiveTab] = useState<PlayTab>(resolvedInitialTab);
  const [orientation, setOrientation] = useState<PlayerColor>('w');

  // Local / Computer / Coach game state
  const [timeControlId, setTimeControlId] = useState<TimeControlId>(
    TIME_CONTROLS[initialTc] ? initialTc : '10m'
  );
  const [customClock, setCustomClock] = useState<CustomClockSpec | null>(null);
  const [fen, setFen] = useState(() => new Chess().fen());
  const [moves, setMoves] = useState<MoveRecord[]>([]);
  const [lastMove, setLastMove] = useState<{ from: Square; to: Square } | null>(null);
  const [gameOverResult, setGameOverResult] = useState<{
    result: GameResult;
    reason: GameResultReason;
  } | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{
    from: Square;
    to: Square;
  } | null>(null);
  const [confirmModal, setConfirmModal] = useState<'resign' | 'draw' | 'clear_saved' | null>(null);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [viewPly, setViewPly] = useState<number | null>(null);

  // Computer / Coach mode state
  const [computerSetupOpen, setComputerSetupOpen] = useState(false);
  const [lanModalOpen, setLanModalOpen] = useState(
    () => resolvedInitialTab === 'lan' && searchParams.get('autostart') === '1'
  );

  useEffect(() => {
    const modeParam = searchParams.get('mode') as PlayTab | null;
    const tcParam = searchParams.get('tc') as TimeControlId | null;
    if (tcParam && TIME_CONTROLS[tcParam]) {
      setTimeControlId(tcParam);
    }
    if (modeParam && ['local', 'lan', 'online', 'computer', 'coach', 'saved', 'hub'].includes(modeParam)) {
      setActiveTab(modeParam);
      if (modeParam === 'lan' && searchParams.get('autostart') === '1') {
        setLanModalOpen(true);
      }
    } else if (!modeParam && !searchParams.get('game') && !searchParams.get('invite') && !searchParams.get('replay') && !searchParams.get('review')) {
      setActiveTab('hub');
    }
  }, [searchParams]);
  const [computerColor, setComputerColor] = useState<PlayerColor>('w');
  const [computerDifficulty, setComputerDifficulty] = useState<ComputerDifficulty>('easy');
  const [computerThinking, setComputerThinking] = useState(false);
  const [engineUnavailable, setEngineUnavailable] = useState(false);
  const [showMoveHint, setShowMoveHint] = useState(false);
  const [hintText, setHintText] = useState<string | null>(null);
  const [hintSquares, setHintSquares] = useState<{ from: Square; to: Square } | null>(null);
  const [optionsModalOpen, setOptionsModalOpen] = useState(false);
  const [tournamentsModalOpen, setTournamentsModalOpen] = useState(false);
  const [mobileChatModalOpen, setMobileChatModalOpen] = useState(false);
  const engineRef = useRef<ChessEngineService | null>(null);

  // Saved Games & Review state
  const [savedGames, setSavedGames] = useState<GameSummary[]>([]);
  const [replayGame, setReplayGame] = useState<GameSummary | null>(null);
  const [reviewGame, setReviewGame] = useState<GameSummary | null>(null);
  const [lastCompletedSummary, setLastCompletedSummary] = useState<GameSummary | null>(null);
  const [quotaBanner, setQuotaBanner] = useState<string | null>(null);

  // Online game state
  const [onlineGame, setOnlineGame] = useState<OnlineGameRoom | null>(null);
  const [onlineNowMs, setOnlineNowMs] = useState<number>(() => Date.now());
  const [onlineActionError, setOnlineActionError] = useState<string | null>(null);
  const [dismissedOnlineResultId, setDismissedOnlineResultId] = useState<string | null>(null);
  const savedOnlineGameIdsRef = useRef<Set<string>>(new Set());
  const leftOnlineGameIdsRef = useRef<Set<string>>(new Set());
  const timeoutClaimedGameIdRef = useRef<string | null>(null);

  const guestSessionId = useMemo(() => {
    const key = 'cb_online_guest_id';
    const existing = typeof window !== 'undefined' ? window.localStorage.getItem(key) : null;
    if (existing) return existing;
    const fresh = `g-${Math.random().toString(36).slice(2, 12)}`;
    if (typeof window !== 'undefined') window.localStorage.setItem(key, fresh);
    return fresh;
  }, []);

  const playerIdentity = useMemo(
    () => ({
      id: user.isGuest ? normalizeGuestPlayerId(guestSessionId) : user.id,
      name: user.isGuest ? t.guestPlayer : user.displayName,
    }),
    [user, guestSessionId, t.guestPlayer]
  );

  const startedAtRef = useRef<number>(Date.now());
  const savedCurrentGameRef = useRef<boolean>(false);

  // In-game Chat & Floating Emoji Reactions
  const [localChatMessages, setLocalChatMessages] = useState<MatchChatMessage[]>(() => [
    createSystemChatMessage('player_joined', {
      whiteName: t.play.player1,
      blackName: t.play.player2,
    }),
  ]);
  const [floatingBursts, setFloatingBursts] = useState<FloatingReactionBurst[]>([]);
  const seenEmojiIdsRef = useRef<Set<string>>(new Set());
  const burstSlotRef = useRef<number>(0);

  const loadSavedGames = useCallback(async () => {
    const list = await localGameRepository.listGames();
    setSavedGames(list);
  }, []);

  useEffect(() => {
    void loadSavedGames();
  }, [loadSavedGames]);

  // Deep-link support for /play?mode=saved&replay=<id> or &review=<id>
  useEffect(() => {
    const replayId = searchParams.get('replay');
    const reviewId = searchParams.get('review');
    if (savedGames.length === 0) return;
    if (replayId) {
      const target = savedGames.find((g) => g.id === replayId);
      if (target) {
        setActiveTab('saved');
        setReplayGame(target);
        setViewPly(target.moves.length);
      }
    } else if (reviewId) {
      const target = savedGames.find((g) => g.id === reviewId);
      if (target) {
        setActiveTab('saved');
        handleOpenReview(target);
      }
    }
  }, [searchParams, savedGames]);

  // Restore local unfinished game once on mount
  useEffect(() => {
    if (activeTab !== 'local') return;
    const saved = loadActiveLocalGameSnapshot(activeLocalSchema);
    if (saved && saved.moves.length > 0) {
      setFen(saved.fen);
      setMoves(saved.moves as MoveRecord[]);
      setTimeControlId(saved.timeControlId);
      restoreClock(saved.clock);
      startedAtRef.current = saved.startedAt;
    }
  }, []);

  const persistFinishedGame = useCallback(
    async (summary: GameSummary, userWon: boolean, isCheckmateWin: boolean) => {
      await localGameRepository.saveGame(summary);
      setLastCompletedSummary(summary);
      void loadSavedGames();

      setProgress((prev) => {
        const xpGain = XP_REWARDS.FINISH_GAME + (userWon ? XP_REWARDS.WIN_GAME_BONUS : 0);
        const updated = touchStreakAndPractice(prev, 4, xpGain);
        const nextCodes = new Set(updated.unlockedAchievementCodes);
        nextCodes.add('first_move');
        if (userWon) nextCodes.add('first_win');
        if (isCheckmateWin) nextCodes.add('first_checkmate');
        if (updated.gamesPlayed + 1 >= 10) nextCodes.add('ten_games');

        return {
          ...updated,
          gamesPlayed: updated.gamesPlayed + 1,
          gamesWon: updated.gamesWon + (summary.result === '1-0' ? 1 : 0),
          gamesLost: updated.gamesLost + (summary.result === '0-1' ? 1 : 0),
          gamesDrawn: updated.gamesDrawn + (summary.result === '1/2-1/2' ? 1 : 0),
          unlockedAchievementCodes: Array.from(nextCodes),
        };
      });
    },
    [loadSavedGames, setProgress]
  );

  const modalOpen = Boolean(
    pendingPromotion || confirmModal || computerSetupOpen || reviewGame || optionsModalOpen
  );

  const { clock, resetClock, restoreClock, recordMove, setPaused } = useChessClock(timeControlId, {
    pauseOnHidden: activeTab === 'local',
    externalPaused: modalOpen || Boolean(gameOverResult),
    customClock,
    onTimeout: (loser) => {
      if (activeTab !== 'local' && activeTab !== 'computer' && activeTab !== 'coach') return;
      const res: Exclude<GameResult, '*'> = loser === 'w' ? '0-1' : '1-0';
      finalizeLocalOrComputerGame(res, 'timeout');
    },
  });

  // LAN game hook
  const [dismissedLanResultKey, setDismissedLanResultKey] = useState<string | null>(null);
  const [lanConnectedToastVisible, setLanConnectedToastVisible] = useState(false);
  const lanHook = useLanGame(
    (summary) => {
      void persistFinishedGame(
        summary,
        (summary.playerColor === 'w' && summary.result === '1-0') ||
          (summary.playerColor === 'b' && summary.result === '0-1'),
        summary.reason === 'checkmate'
      );
    },
    { enabled: activeTab === 'lan' }
  );

  useEffect(() => {
    if (activeTab === 'lan' && lanHook.state.status === 'playing' && lanHook.state.moves.length === 0) {
      setLanConnectedToastVisible(true);
      const tId = window.setTimeout(() => setLanConnectedToastVisible(false), 5000);
      return () => window.clearTimeout(tId);
    }
    if (lanHook.state.status !== 'playing') {
      setLanConnectedToastVisible(false);
    }
  }, [activeTab, lanHook.state.status, lanHook.state.lanMatchId, lanHook.state.moves.length]);

  const finalizeLocalOrComputerGame = useCallback(
    (result: Exclude<GameResult, '*'>, reason: GameResultReason) => {
      if (savedCurrentGameRef.current) return;
      savedCurrentGameRef.current = true;
      setPaused(true);
      setGameOverResult({ result, reason });
      clearActiveLocalGameSnapshot();
      setLocalChatMessages((prev) =>
        appendChatMessageIdempotent(
          prev,
          createSystemChatMessage('match_ended', { result, reason })
        )
      );

      const isBotOrCoach = activeTab === 'computer' || activeTab === 'coach';
      const botLabel =
        activeTab === 'coach'
          ? language === 'bn'
            ? 'চেস কোচ (AI)'
            : 'Chess Coach (AI)'
          : `Computer (${computerDifficulty})`;
      const whiteName = isBotOrCoach
        ? computerColor === 'w'
          ? t.play.player1
          : botLabel
        : t.play.player1;
      const blackName = isBotOrCoach
        ? computerColor === 'b'
          ? t.play.player1
          : botLabel
        : t.play.player2;

      const summary: GameSummary = {
        id: `game-${Date.now()}`,
        mode: isBotOrCoach ? 'computer' : 'local',
        whiteName,
        blackName,
        playerColor: isBotOrCoach ? computerColor : undefined,
        computerDifficulty: isBotOrCoach ? computerDifficulty : undefined,
        timeControlId,
        result,
        reason,
        pgn: buildPgnFromMoves(moves, whiteName, blackName, result),
        finalFen: fen,
        moves,
        moveCount: moves.length,
        durationMs: Math.max(1000, Date.now() - startedAtRef.current),
        createdAt: new Date().toISOString(),
      };
      const userWon = isBotOrCoach
        ? (computerColor === 'w' && result === '1-0') ||
          (computerColor === 'b' && result === '0-1')
        : result === '1-0';
      void persistFinishedGame(summary, userWon, reason === 'checkmate');
    },
    [
      activeTab,
      computerColor,
      computerDifficulty,
      fen,
      language,
      moves,
      persistFinishedGame,
      setPaused,
      t.play.player1,
      t.play.player2,
      timeControlId,
    ]
  );

  // Persist unfinished local game snapshot
  useEffect(() => {
    if (activeTab === 'local' && !gameOverResult && moves.length > 0) {
      saveActiveLocalGameSnapshot({
        fen,
        moves,
        timeControlId,
        clock,
        startedAt: startedAtRef.current,
      });
    }
  }, [activeTab, fen, moves, timeControlId, clock, gameOverResult]);

  // Computer / Coach move trigger
  useEffect(() => {
    if ((activeTab !== 'computer' && activeTab !== 'coach') || gameOverResult) return;
    const status = getBoardStatus(fen);
    if (status.isGameOver || status.turn === computerColor) return;

    let cancelled = false;
    setComputerThinking(true);
    setHintText(null);

    const runEngine = async () => {
      if (!engineRef.current) engineRef.current = new ChessEngineService();
      try {
        const res = await engineRef.current.getBestMove(fen, computerDifficulty);
        if (cancelled) return;
        // Brief natural delay
        window.setTimeout(() => {
          if (cancelled) return;
          const outcome = tryMakeMove(
            fen,
            res.from as Square,
            res.to as Square,
            res.promotion,
            moves.length + 1
          );
          if (outcome.valid && outcome.record) {
            recordMove(outcome.record.color, outcome.record.ply);
            setFen(outcome.nextFen);
            setMoves((m) => [...m, outcome.record!]);
            setLastMove({ from: res.from as Square, to: res.to as Square });
            if (!outcome.status.isGameOver && outcome.status.inCheck) {
              setLocalChatMessages((prev) =>
                appendChatMessageIdempotent(
                  prev,
                  createSystemChatMessage('check', { checkTurn: outcome.status.turn })
                )
              );
            }
            if (outcome.status.isGameOver && outcome.status.result !== '*' && outcome.status.reason) {
              finalizeLocalOrComputerGame(outcome.status.result, outcome.status.reason);
            }
          }
          setComputerThinking(false);
        }, 380);
      } catch {
        if (!cancelled) {
          setEngineUnavailable(true);
          setComputerThinking(false);
        }
      }
    };

    void runEngine();
    return () => {
      cancelled = true;
    };
  }, [activeTab, fen, computerColor, computerDifficulty, gameOverResult]);

  // Cleanup engine worker on unmount or mode change
  useEffect(() => {
    return () => {
      engineRef.current?.terminate();
      engineRef.current = null;
    };
  }, [activeTab]);

  const handleJoinOnlineGame = useCallback(
    (game: OnlineGameRoom) => {
      leftOnlineGameIdsRef.current.delete(game.id);
      setOnlineGame((prev) => {
        if (prev?.id && prev.id !== game.id) {
          leftOnlineGameIdsRef.current.add(prev.id);
        }
        return game;
      });
      setOnlineNowMs(Date.now());
      setOnlineActionError(null);
      setDismissedOnlineResultId(null);
      setViewPly(null);
      setHintText(null);
      setHintSquares(null);
      setActiveTab('online');
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set('mode', 'online');
          next.set('game', game.id);
          next.delete('invite');
          return next;
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );

  // Deep-link support for /play?mode=online&game=<id> (only for signed-in users when no game is active)
  useEffect(() => {
    const gameIdParam = searchParams.get('game');
    if (
      !gameIdParam ||
      user.isGuest ||
      onlineGame ||
      leftOnlineGameIdsRef.current.has(gameIdParam)
    ) {
      return;
    }
    let cancelled = false;
    void getOnlineGameById(gameIdParam)
      .then((loaded) => {
        if (!cancelled && loaded && !leftOnlineGameIdsRef.current.has(gameIdParam)) {
          handleJoinOnlineGame(loaded);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [searchParams, user.isGuest, onlineGame, handleJoinOnlineGame]);

  // Real-time Firebase Firestore onSnapshot sync for active Online 1v1 game & chat
  useEffect(() => {
    if (!onlineGame?.id || user.isGuest) return;
    const gameId = onlineGame.id;
    let disposed = false;
    let rematchFollowed = false;

    const applyUpdate = (updated: OnlineGameRoom) => {
      if (disposed || updated.id !== gameId) return;
      setOnlineGame(updated);
      setOnlineNowMs(Date.now());
      setViewPly(null);
      if (updated.nextRematchGameId && !rematchFollowed) {
        rematchFollowed = true;
        void getOnlineGameById(updated.nextRematchGameId)
          .then((rematchRoom) => {
            if (!disposed && rematchRoom) {
              handleJoinOnlineGame(rematchRoom);
            }
          })
          .catch(() => {
            rematchFollowed = false;
          });
      }
    };

    const unsubscribe = subscribeOnlineGameWithChat(
      gameId,
      playerIdentity.id,
      applyUpdate,
      (err) => {
        if (disposed) return;
        setOnlineActionError(
          formatFirestoreUiError(
            err,
            language,
            'Lost live Firestore connection for this match.',
            'এই ম্যাচের লাইভ Firestore সংযোগ বিচ্ছিন্ন হয়েছে।'
          )
        );
      }
    );

    return () => {
      disposed = true;
      unsubscribe();
    };
  }, [onlineGame?.id, playerIdentity.id, user.isGuest, language, handleJoinOnlineGame]);

  // Live clock ticker + automatic timeout finalization during active timed online matches
  useEffect(() => {
    if (
      activeTab !== 'online' ||
      !onlineGame ||
      onlineGame.status !== 'active' ||
      onlineGame.moves.length < 1
    ) {
      return;
    }
    const tick = () => {
      const now = Date.now();
      setOnlineNowMs(now);
      const clocks = computeLiveOnlineClocks(onlineGame, now);
      if (
        clocks.timedOutColor &&
        timeoutClaimedGameIdRef.current !== onlineGame.id &&
        resolveOnlinePlayerColor(onlineGame, playerIdentity.id)
      ) {
        timeoutClaimedGameIdRef.current = onlineGame.id;
        void claimOnlineTimeout(onlineGame.id).then((updated) => {
          if (updated) {
            setOnlineGame(updated);
          }
        });
      }
    };
    tick();
    const timer = window.setInterval(tick, 400);
    return () => window.clearInterval(timer);
  }, [activeTab, onlineGame, playerIdentity.id]);

  // Persist finished online match once to Saved Games & Progress
  useEffect(() => {
    if (
      !onlineGame ||
      (onlineGame.status !== 'completed' && onlineGame.status !== 'abandoned')
    ) {
      return;
    }
    if (savedOnlineGameIdsRef.current.has(onlineGame.id)) return;
    savedOnlineGameIdsRef.current.add(onlineGame.id);

    const viewerColor = resolveOnlinePlayerColor(onlineGame, playerIdentity.id);
    const summary = onlineRoomToGameSummary(onlineGame, viewerColor);
    const userWon =
      (viewerColor === 'w' && onlineGame.result === '1-0') ||
      (viewerColor === 'b' && onlineGame.result === '0-1');
    void persistFinishedGame(summary, userWon, onlineGame.reason === 'checkmate');
  }, [onlineGame, persistFinishedGame, playerIdentity.id]);

  const startFreshGame = (
    tcOverride?: TimeControlId,
    modeOverride?: PlayTab,
    customClockOverride?: CustomClockSpec | null,
    colorOverride?: PlayerColor,
    difficultyOverride?: ComputerDifficulty
  ) => {
    const tc = tcOverride ?? timeControlId;
    const targetMode = modeOverride ?? activeTab;
    const activeCustom =
      customClockOverride !== undefined ? customClockOverride : customClock;
    const nextColor = colorOverride ?? computerColor;
    const nextDifficulty = difficultyOverride ?? computerDifficulty;

    savedCurrentGameRef.current = false;
    startedAtRef.current = Date.now();
    clearActiveLocalGameSnapshot();
    setFen(new Chess().fen());
    setMoves([]);
    setLastMove(null);
    setGameOverResult(null);
    setViewPly(null);
    setLastCompletedSummary(null);
    setHintText(null);
    setHintSquares(null);
    setTimeControlId(tc);
    setCustomClock(activeCustom);
    resetClock(tc, activeCustom);
    if (targetMode === 'computer' || targetMode === 'coach') {
      setOrientation(nextColor);
    } else {
      setOrientation('w');
    }
    const opponentName =
      targetMode === 'coach'
        ? language === 'bn'
          ? 'চেস কোচ (AI)'
          : 'Chess Coach (AI)'
        : `Computer (${nextDifficulty})`;
    const whiteN =
      targetMode === 'computer' || targetMode === 'coach'
        ? nextColor === 'w'
          ? t.play.player1
          : opponentName
        : t.play.player1;
    const blackN =
      targetMode === 'computer' || targetMode === 'coach'
        ? nextColor === 'b'
          ? t.play.player1
          : opponentName
        : t.play.player2;
    setLocalChatMessages([
      createSystemChatMessage('player_joined', { whiteName: whiteN, blackName: blackN }),
    ]);
  };

  const handleLaunchFromHub = (config: PlayHubLaunchConfig) => {
    const serverTc = config.customClock
      ? mapCustomClockToNearestServerId(config.customClock)
      : config.timeControlId;
    setCustomClock(config.customClock);
    setTimeControlId(config.timeControlId);

    if (config.mode === 'tournaments') {
      setTournamentsModalOpen(true);
      return;
    }

    if (config.mode === 'online') {
      setTimeControlId(serverTc);
      setActiveTab('online');
      setSearchParams({ mode: 'online', tc: serverTc }, { replace: true });
      return;
    }

    if (config.mode === 'lan') {
      setTimeControlId(serverTc);
      setActiveTab('lan');
      setSearchParams({ mode: 'lan', tc: serverTc }, { replace: true });
      return;
    }

    if (config.mode === 'computer') {
      setComputerDifficulty(config.botDifficulty);
      setComputerColor(config.playerColor);
      setActiveTab('computer');
      setSearchParams({ mode: 'computer', tc: config.timeControlId }, { replace: true });
      startFreshGame(
        config.timeControlId,
        'computer',
        config.customClock,
        config.playerColor,
        config.botDifficulty
      );
      return;
    }

    if (config.mode === 'coach') {
      setComputerDifficulty('medium');
      setComputerColor(config.playerColor);
      setShowMoveHint(true);
      setActiveTab('coach');
      setSearchParams({ mode: 'coach', tc: config.timeControlId }, { replace: true });
      startFreshGame(
        config.timeControlId,
        'coach',
        config.customClock,
        config.playerColor,
        'medium'
      );
      return;
    }

    // Local 1v1 (Pass & Play)
    setActiveTab('local');
    setSearchParams({ mode: 'local', tc: config.timeControlId }, { replace: true });
    startFreshGame(config.timeControlId, 'local', config.customClock);
  };

  const executeLocalOrComputerMove = (
    from: Square,
    to: Square,
    promotion?: 'q' | 'r' | 'b' | 'n'
  ) => {
    const outcome = tryMakeMove(fen, from, to, promotion, moves.length + 1);
    if (!outcome.valid || !outcome.record) return;
    recordMove(outcome.record.color, outcome.record.ply);
    setFen(outcome.nextFen);
    setMoves((prev) => [...prev, outcome.record!]);
    setLastMove({ from, to });
    setViewPly(null);
    setHintText(null);
    setHintSquares(null);

    if (!outcome.status.isGameOver && outcome.status.inCheck) {
      setLocalChatMessages((prev) =>
        appendChatMessageIdempotent(
          prev,
          createSystemChatMessage('check', { checkTurn: outcome.status.turn })
        )
      );
    }

    if (outcome.status.isGameOver && outcome.status.result !== '*' && outcome.status.reason) {
      finalizeLocalOrComputerGame(outcome.status.result, outcome.status.reason);
    }
  };

  const handleBoardMoveAttempt = async (from: Square, to: Square) => {
    if (activeTab === 'saved') return;

    // LAN mode
    if (activeTab === 'lan') {
      if (isPromotionMove(lanHook.state.fen, from, to)) {
        setPendingPromotion({ from, to });
        return;
      }
      lanHook.makeLanMove(from, to);
      return;
    }

    // Online mode
    if (activeTab === 'online' && onlineGame) {
      if (viewPly !== null || onlineGame.status !== 'active') return;
      if (isPromotionMove(onlineGame.fen, from, to)) {
        setPendingPromotion({ from, to });
        return;
      }
      setOnlineActionError(null);
      try {
        const updated = await submitOnlineMove({
          gameId: onlineGame.id,
          actorId: playerIdentity.id,
          from,
          to,
        });
        setOnlineGame((prev) =>
          prev
            ? {
                ...updated,
                chatMessages: prev.chatMessages,
              }
            : updated
        );
        setOnlineNowMs(Date.now());
      } catch (err) {
        setOnlineActionError(
          formatFirestoreUiError(
            err,
            language,
            'Move could not be played',
            'চালটি গ্রহণ করা যায়নি'
          )
        );
      }
      return;
    }

    // Local / Computer / Coach mode
    if (gameOverResult || viewPly !== null) return;
    if ((activeTab === 'computer' || activeTab === 'coach') && computerThinking) return;
    if (isPromotionMove(fen, from, to)) {
      setPendingPromotion({ from, to });
      return;
    }
    executeLocalOrComputerMove(from, to);
  };

  const handlePromotionSelect = async (piece: 'q' | 'r' | 'b' | 'n') => {
    if (!pendingPromotion) return;
    const { from, to } = pendingPromotion;
    setPendingPromotion(null);

    if (activeTab === 'lan') {
      lanHook.makeLanMove(from, to, piece);
      return;
    }
    if (activeTab === 'online' && onlineGame) {
      setOnlineActionError(null);
      try {
        const updated = await submitOnlineMove({
          gameId: onlineGame.id,
          actorId: playerIdentity.id,
          from,
          to,
          promotion: piece,
        });
        setOnlineGame((prev) =>
          prev
            ? {
                ...updated,
                chatMessages: prev.chatMessages,
              }
            : updated
        );
        setOnlineNowMs(Date.now());
      } catch (err) {
        setOnlineActionError(
          formatFirestoreUiError(
            err,
            language,
            'Promotion move rejected',
            'প্রোমোশন ব্যর্থ হয়েছে'
          )
        );
      }
      return;
    }
    executeLocalOrComputerMove(from, to, piece);
  };

  const handleUndoMove = () => {
    if ((activeTab === 'computer' || activeTab === 'coach') && computerThinking) return;
    if (activeTab === 'hub') return;
    const outcome = computeUndoTransition(
      moves,
      activeTab,
      activeTab === 'computer' || activeTab === 'coach' ? computerColor : 'w',
      Boolean(gameOverResult)
    );
    if (!outcome.canUndo) return;
    setMoves(outcome.nextMoves);
    setFen(outcome.nextFen);
    const last = outcome.nextMoves[outcome.nextMoves.length - 1];
    setLastMove(last ? { from: last.from as Square, to: last.to as Square } : null);
    setViewPly(null);
    setHintText(null);
    setHintSquares(null);
  };

  const handleOpenReview = (target: GameSummary) => {
    const today = getLocalDateKey();
    const ent = getEntitlementSnapshot(effectivePlan, user.subscriptionStatus, progress, today);
    if (!target.review && !ent.canRunGameReview) {
      setQuotaBanner(
        language === 'bn'
          ? 'ফ্রি প্ল্যানে প্রতিদিন ১টি গেম রিভিউ অনুমোদিত। সীমাহীন রিভিউয়ের জন্য প্রিমিয়াম দেখুন।'
          : 'Free plan includes 1 game review daily. View Premium for unlimited reviews.'
      );
      return;
    }
    setQuotaBanner(null);
    setReviewGame(target);
  };

  const handleReviewSaved = async (gameId: string, review: GameReviewResult) => {
    const existing = savedGames.find((g) => g.id === gameId) || lastCompletedSummary;
    if (existing) {
      await localGameRepository.saveGame({ ...existing, review });
      void loadSavedGames();
    }
    const today = getLocalDateKey();
    setProgress((prev) => {
      const prevCount = prev.reviewDailyCountDate === today ? prev.reviewDailyCount : 0;
      const codes = new Set(prev.unlockedAchievementCodes);
      codes.add('first_review');
      return {
        ...touchStreakAndPractice(prev, 2, XP_REWARDS.REVIEW_GAME),
        reviewDailyCountDate: today,
        reviewDailyCount: prevCount + 1,
        unlockedAchievementCodes: Array.from(codes),
      };
    });
  };

  const requestComputerHint = async () => {
    if (!engineRef.current) engineRef.current = new ChessEngineService();
    try {
      const best = await engineRef.current.getBestMove(fen, 'medium');
      setHintSquares({ from: best.from as Square, to: best.to as Square });
      setHintText(
        language === 'bn'
          ? `ইঙ্গিত: ${best.san} (${best.from} → ${best.to})`
          : `Hint: ${best.san} (${best.from} → ${best.to})`
      );
    } catch {
      const fallback = pickSmartMoveHint(fen);
      if (fallback) {
        setHintSquares({ from: fallback.from, to: fallback.to });
        setHintText(
          language === 'bn'
            ? `ইঙ্গিত: ${fallback.san} (${fallback.from} → ${fallback.to})`
            : `Hint: ${fallback.san} (${fallback.from} → ${fallback.to})`
        );
      } else {
        setHintText(null);
        setHintSquares(null);
      }
    }
  };

  const handleTabletopHint = () => {
    if (isCurrentGameOver || !boardInteractive) return;
    if (activeTab === 'computer' || activeTab === 'coach') {
      void requestComputerHint();
      return;
    }
    const suggested = pickSmartMoveHint(activeFen);
    if (suggested) {
      setHintSquares({ from: suggested.from, to: suggested.to });
      setHintText(
        language === 'bn'
          ? `ইঙ্গিত: ${suggested.san} (${suggested.from} → ${suggested.to})`
          : `Hint: ${suggested.san} (${suggested.from} → ${suggested.to})`
      );
    }
  };

  const handleOnlineAbort = async () => {
    if (!onlineGame) return;
    setOnlineActionError(null);
    try {
      const updated = await abortOnlineGame({
        gameId: onlineGame.id,
        actorId: playerIdentity.id,
      });
      setOnlineGame((prev) =>
        prev
          ? {
              ...updated,
              chatMessages: prev.chatMessages,
            }
          : updated
      );
    } catch (err) {
      setOnlineActionError(
        formatFirestoreUiError(
          err,
          language,
          'Could not abort match',
          'ম্যাচ বাতিল করা যায়নি'
        )
      );
    }
  };

  const handleOnlineRematch = async () => {
    if (!onlineGame) return;
    setOnlineActionError(null);
    try {
      const res = await requestOrAcceptOnlineRematch({
        gameId: onlineGame.id,
        actorId: playerIdentity.id,
      });
      if (res.rematchGame) {
        handleJoinOnlineGame(res.rematchGame);
      } else {
        setOnlineGame((prev) =>
          prev
            ? {
                ...res.game,
                chatMessages: prev.chatMessages,
              }
            : res.game
        );
      }
    } catch (err) {
      setOnlineActionError(
        formatFirestoreUiError(
          err,
          language,
          'Could not request rematch',
          'রিম্যাচ অনুরোধ পাঠানো যায়নি'
        )
      );
    }
  };

  const handleBackToOnlineLobby = () => {
    if (onlineGame?.id) {
      leftOnlineGameIdsRef.current.add(onlineGame.id);
    }
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set('mode', 'online');
        next.delete('game');
        next.delete('invite');
        return next;
      },
      { replace: true }
    );
    setOnlineGame(null);
    setViewPly(null);
    setOnlineActionError(null);
    setDismissedOnlineResultId(null);
  };

  // Derive active board props depending on mode
  const activeFen =
    activeTab === 'saved' && replayGame
      ? viewPly === 0
        ? new Chess().fen()
        : replayGame.moves[(viewPly ?? replayGame.moves.length) - 1]?.fenAfter ?? replayGame.finalFen
      : activeTab === 'lan'
      ? lanHook.state.fen
      : activeTab === 'online' && onlineGame
      ? viewPly !== null
        ? viewPly === 0
          ? new Chess().fen()
          : onlineGame.moves[viewPly - 1]?.fenAfter ?? onlineGame.fen
        : onlineGame.fen
      : viewPly !== null
      ? viewPly === 0
        ? new Chess().fen()
        : moves[viewPly - 1]?.fenAfter ?? fen
      : fen;

  const activeMoves =
    activeTab === 'saved' && replayGame
      ? replayGame.moves
      : activeTab === 'lan'
      ? lanHook.state.moves
      : activeTab === 'online' && onlineGame
      ? onlineGame.moves
      : moves;

  const activeLastMove =
    activeTab === 'lan'
      ? lanHook.state.lastMove
      : activeTab === 'online' && onlineGame && onlineGame.moves.length > 0
      ? {
          from: onlineGame.moves[onlineGame.moves.length - 1].from as Square,
          to: onlineGame.moves[onlineGame.moves.length - 1].to as Square,
        }
      : lastMove;

  const boardStatus = useMemo(() => getBoardStatus(activeFen), [activeFen]);
  const material = useMemo(() => getCapturedAndMaterial(activeFen), [activeFen]);

  const activeClock = activeTab === 'lan' ? lanHook.clock : clock;

  const onlineMyColor: PlayerColor | null = useMemo(
    () => (onlineGame ? resolveOnlinePlayerColor(onlineGame, playerIdentity.id) : null),
    [onlineGame, playerIdentity.id]
  );

  const liveOnlineClocks = useMemo(
    () => (onlineGame ? computeLiveOnlineClocks(onlineGame, onlineNowMs) : null),
    [onlineGame, onlineNowMs]
  );

  const onlineGameOver: {
    result: GameResult;
    reason: GameResultReason;
  } | null =
    activeTab === 'online' &&
    onlineGame &&
    (onlineGame.status === 'completed' || onlineGame.status === 'abandoned')
      ? {
          result: onlineGame.result,
          reason: onlineGame.reason ?? 'resignation',
        }
      : null;

  const lanGameOver: {
    result: GameResult;
    reason: GameResultReason;
  } | null =
    activeTab === 'lan' && lanHook.state.status === 'ended' && lanHook.state.result !== '*'
      ? {
          result: lanHook.state.result,
          reason: lanHook.state.reason ?? 'resignation',
        }
      : null;

  const lanResultKey =
    lanGameOver && (lanHook.state.lanMatchId || `${lanHook.state.hostingCode || 'p2p'}-${lanHook.state.moves.length}`);

  const isCurrentGameOver =
    Boolean(gameOverResult) ||
    (activeTab === 'lan' && lanHook.state.status === 'ended') ||
    Boolean(onlineGameOver) ||
    boardStatus.isGameOver;

  const boardOrientation: PlayerColor =
    activeTab === 'lan'
      ? lanHook.state.localColor
      : activeTab === 'online' && onlineMyColor
      ? onlineMyColor
      : orientation;

  const boardInteractive =
    activeTab === 'local'
      ? !gameOverResult && viewPly === null
      : activeTab === 'computer' || activeTab === 'coach'
      ? !gameOverResult && !computerThinking && boardStatus.turn === computerColor && viewPly === null
      : activeTab === 'lan'
      ? lanHook.state.status === 'playing' && boardStatus.turn === lanHook.state.localColor
      : activeTab === 'online' && onlineGame
      ? onlineGame.status === 'active' &&
        viewPly === null &&
        onlineMyColor === boardStatus.turn
      : false;

  const allowedColor: PlayerColor | 'both' =
    activeTab === 'local'
      ? 'both'
      : activeTab === 'computer' || activeTab === 'coach'
      ? computerColor
      : activeTab === 'lan'
      ? lanHook.state.localColor
      : activeTab === 'online' && onlineMyColor
      ? onlineMyColor
      : 'both';

  // Status banner label
  const getStatusText = () => {
    if ((activeTab === 'computer' || activeTab === 'coach') && engineUnavailable) {
      return language === 'bn'
        ? 'এই ডিভাইসে কম্পিউটার প্রতিপক্ষ পাওয়া যাচ্ছে না। আপনি লোকাল ১ বনাম ১ খেলতে পারেন।'
        : 'Computer opponent is unavailable on this device. You can still play Local Game.';
    }
    if ((activeTab === 'computer' || activeTab === 'coach') && computerThinking) return t.play.thinking;
    if (activeTab === 'lan' && lanHook.state.opponentDisconnected) {
      return language === 'bn' ? 'প্রতিপক্ষের সংযোগ বিচ্ছিন্ন' : 'Opponent disconnected';
    }
    if (activeTab === 'online' && onlineGame) {
      if (onlineGame.status !== 'active') {
        if (onlineGame.reason === 'checkmate') return t.play.checkmate;
        if (onlineGame.reason === 'stalemate') return t.play.stalemate;
        if (onlineGame.reason === 'timeout') return t.play.timeout;
        if (onlineGame.reason === 'resignation') {
          return language === 'bn' ? 'পদত্যাগে খেলা সমাপ্ত' : 'Match ended by resignation';
        }
        if (onlineGame.reason === 'aborted') {
          return language === 'bn' ? 'ম্যাচ বাতিল হয়েছে' : 'Match aborted';
        }
        return t.play.draw;
      }
      const turnLabel = boardStatus.turn === 'w' ? t.play.turnWhite : t.play.turnBlack;
      const myTurnNote = onlineMyColor
        ? onlineMyColor === boardStatus.turn
          ? language === 'bn'
            ? 'আপনার চাল'
            : 'Your turn'
          : language === 'bn'
          ? 'প্রতিপক্ষের চাল'
          : "Opponent's turn"
        : null;
      const checkPart = boardStatus.inCheck ? ` · ${t.play.check}` : '';
      return myTurnNote ? `${turnLabel}${checkPart} · ${myTurnNote}` : `${turnLabel}${checkPart}`;
    }
    if (gameOverResult) {
      if (gameOverResult.reason === 'checkmate') return t.play.checkmate;
      if (gameOverResult.reason === 'stalemate') return t.play.stalemate;
      if (gameOverResult.reason === 'timeout') return t.play.timeout;
      return t.play.draw;
    }
    if (boardStatus.inCheck) {
      return `${boardStatus.turn === 'w' ? t.play.turnWhite : t.play.turnBlack} · ${t.play.check}`;
    }
    return boardStatus.turn === 'w' ? t.play.turnWhite : t.play.turnBlack;
  };

  // Player card info
  const coachBotName = language === 'bn' ? 'চেস কোচ (AI)' : 'Chess Coach (AI)';
  const whiteLabel =
    activeTab === 'lan'
      ? lanHook.state.localColor === 'w'
        ? lanHook.state.localName
        : lanHook.state.remoteName
      : activeTab === 'online' && onlineGame
      ? `${onlineGame.whiteName} (${onlineGame.whiteRating})`
      : activeTab === 'coach'
      ? computerColor === 'w'
        ? t.play.player1
        : coachBotName
      : activeTab === 'computer'
      ? computerColor === 'w'
        ? t.play.player1
        : `Computer (${computerDifficulty})`
      : t.play.player1;

  const blackLabel =
    activeTab === 'lan'
      ? lanHook.state.localColor === 'b'
        ? lanHook.state.localName
        : lanHook.state.remoteName
      : activeTab === 'online' && onlineGame
      ? `${onlineGame.blackName} (${onlineGame.blackRating})`
      : activeTab === 'coach'
      ? computerColor === 'b'
        ? t.play.player1
        : coachBotName
      : activeTab === 'computer'
      ? computerColor === 'b'
        ? t.play.player1
        : `Computer (${computerDifficulty})`
      : t.play.player2;

  const topColor: PlayerColor = boardOrientation === 'w' ? 'b' : 'w';
  const bottomColor: PlayerColor = boardOrientation;

  const renderCompactPlayerBar = (color: PlayerColor) => {
    const label = color === 'w' ? whiteLabel : blackLabel;
    const isTurn = !isCurrentGameOver && boardStatus.turn === color;
    const ms =
      activeTab === 'online' && onlineGame && liveOnlineClocks
        ? color === 'w'
          ? liveOnlineClocks.whiteMs
          : liveOnlineClocks.blackMs
        : color === 'w'
        ? activeClock.whiteMs
        : activeClock.blackMs;
    const captured = color === 'w' ? material.capturedByWhite : material.capturedByBlack;
    const adv = color === 'w' ? material.advantageWhite : -material.advantageWhite;

    return (
      <div
        data-testid={`player-card-${color}`}
        className={`w-full h-11 md:h-[34px] shrink-0 flex items-center justify-between gap-2.5 px-3 rounded-xl border transition-colors ${
          isTurn
            ? 'border-[#81B64C]/70 bg-[#81B64C]/10 dark:bg-[#81B64C]/12'
            : 'border-slate-200 dark:border-white/10 bg-white dark:bg-[#1B1A18]'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <div
            className={`w-7 h-7 md:w-6 md:h-6 rounded-lg flex items-center justify-center border font-extrabold text-[11px] shrink-0 ${
              color === 'w'
                ? 'bg-slate-100 text-slate-900 border-slate-300'
                : 'bg-slate-900 text-slate-100 border-slate-700'
            }`}
          >
            {color === 'w' ? 'W' : 'B'}
          </div>
          <div className="min-w-0 flex items-center gap-2">
            <span className="text-xs font-extrabold truncate text-slate-900 dark:text-white">
              {label}
            </span>
            {captured.length > 0 && (
              <div className="hidden xs:flex sm:flex items-center gap-0.5">
                {captured.slice(0, 7).map((piece, idx) => (
                  <span key={idx} className="w-3 h-3 inline-block">
                    <ChessPieceSvg
                      type={piece}
                      color={color === 'w' ? 'b' : 'w'}
                      theme={settings.pieceTheme}
                    />
                  </span>
                ))}
              </div>
            )}
            {adv > 0 && (
              <span className="text-[11px] font-mono font-bold text-[#5C8B2F] dark:text-[#9CE05A] tabular-nums">
                +{adv}
              </span>
            )}
          </div>
        </div>

        <div
          data-testid={`clock-${color}`}
          className={`px-2.5 py-1 md:py-0.5 rounded-lg font-mono font-bold text-xs tabular-nums shrink-0 border ${
            isTurn
              ? 'bg-[#81B64C]/20 border-[#81B64C]/60 text-[#3F651C] dark:text-[#9CE05A]'
              : 'bg-slate-100 dark:bg-[#2B2926] border-slate-200 dark:border-white/10 text-slate-600 dark:text-[#C5C2BC]'
          }`}
        >
          {formatClockMs(ms)}
        </div>
      </div>
    );
  };

  const [lastSoundEvent, setLastSoundEvent] = useState<ChessSoundEvent | null>(null);
  const prevSoundTrackerRef = useRef<{
    tab: PlayTab;
    moveCount: number;
    gameOver: boolean;
  }>({
    tab: activeTab,
    moveCount: activeMoves.length,
    gameOver: isCurrentGameOver,
  });

  const resolveSoundOutcome = useCallback((): 'win' | 'loss' | 'draw' | undefined => {
    const result: GameResult =
      gameOverResult?.result ??
      onlineGameOver?.result ??
      (boardStatus.isGameOver ? boardStatus.result : '*');
    if (result === '*') {
      if (activeTab === 'lan' && lanHook.state.status === 'ended') {
        const res = lanHook.state.result;
        if (res === '1/2-1/2') return 'draw';
        if (res === '1-0' || res === '0-1') {
          const won =
            (lanHook.state.localColor === 'w' && res === '1-0') ||
            (lanHook.state.localColor === 'b' && res === '0-1');
          return won ? 'win' : 'loss';
        }
      }
      return undefined;
    }
    if (result === '1/2-1/2') return 'draw';
    if (activeTab === 'computer' || activeTab === 'coach') {
      const won =
        (computerColor === 'w' && result === '1-0') ||
        (computerColor === 'b' && result === '0-1');
      return won ? 'win' : 'loss';
    }
    if (activeTab === 'online' && onlineMyColor) {
      const won =
        (onlineMyColor === 'w' && result === '1-0') ||
        (onlineMyColor === 'b' && result === '0-1');
      return won ? 'win' : 'loss';
    }
    return 'win';
  }, [
    activeTab,
    boardStatus.isGameOver,
    boardStatus.result,
    computerColor,
    gameOverResult?.result,
    lanHook.state.localColor,
    lanHook.state.result,
    lanHook.state.status,
    onlineGameOver?.result,
    onlineMyColor,
  ]);

  useEffect(() => {
    const prev = prevSoundTrackerRef.current;
    const count = activeMoves.length;

    if (prev.tab !== activeTab || activeTab === 'saved') {
      prevSoundTrackerRef.current = {
        tab: activeTab,
        moveCount: count,
        gameOver: isCurrentGameOver,
      };
      return;
    }

    const soundOutcome = isCurrentGameOver ? resolveSoundOutcome() : undefined;

    if (viewPly === null && count > prev.moveCount) {
      const latestMove = activeMoves[count - 1];
      const played = playChessMoveSound(
        {
          san: latestMove.san,
          captured: latestMove.captured,
          promotion: latestMove.promotion,
          isCheck: boardStatus.inCheck,
          isGameOver: isCurrentGameOver,
          outcome: soundOutcome,
        },
        settings.soundEnabled
      );
      if (played) setLastSoundEvent(played);
    } else if (!prev.gameOver && isCurrentGameOver) {
      const endEvent: ChessSoundEvent =
        soundOutcome === 'win' ? 'victory' : soundOutcome === 'loss' ? 'defeat' : 'game_over';
      if (playChessSound(endEvent, settings.soundEnabled)) {
        setLastSoundEvent(endEvent);
      }
      if (isCrazyGamesMode() && soundOutcome === 'win') {
        crazyGamesLifecycle.triggerHappytime();
      }
    }

    prevSoundTrackerRef.current = {
      tab: activeTab,
      moveCount: count,
      gameOver: isCurrentGameOver,
    };
  }, [
    activeTab,
    activeMoves,
    boardStatus.inCheck,
    isCurrentGameOver,
    resolveSoundOutcome,
    settings.soundEnabled,
    viewPly,
  ]);

  const activeChatMessages: MatchChatMessage[] = useMemo(() => {
    if (activeTab === 'online' && onlineGame) {
      return onlineGame.chatMessages ?? [];
    }
    if (activeTab === 'lan') {
      return lanHook.state.chatMessages;
    }
    if (activeTab === 'local' || activeTab === 'computer' || activeTab === 'coach') {
      return localChatMessages;
    }
    return [];
  }, [activeTab, onlineGame, lanHook.state.chatMessages, localChatMessages]);

  // Seed seen emoji IDs on tab/game switch so old emojis don't pop on load
  useEffect(() => {
    const seeded = new Set<string>();
    for (const msg of activeChatMessages) {
      if (msg.kind === 'emoji') seeded.add(msg.id);
    }
    seenEmojiIdsRef.current = seeded;
    setFloatingBursts([]);
  }, [activeTab, onlineGame?.id]);

  // Trigger floating emoji animation above the board whenever new emoji reactions arrive
  useEffect(() => {
    if (activeTab === 'saved') return;
    const fresh = findNewEmojiMessages(activeChatMessages, seenEmojiIdsRef.current);
    if (fresh.length === 0) return;

    const newBursts: FloatingReactionBurst[] = [];
    for (const msg of fresh) {
      seenEmojiIdsRef.current.add(msg.id);
      const reactionMeta = resolveReactionById(msg.reactionId);
      const label = reactionMeta
        ? language === 'bn'
          ? reactionMeta.labelBn
          : reactionMeta.labelEn
        : msg.text;
      burstSlotRef.current += 1;
      newBursts.push({
        id: msg.id,
        emoji: msg.emoji!,
        label,
        senderName: msg.senderName,
        senderColor: msg.senderColor,
        slot: burstSlotRef.current,
      });
    }

    setFloatingBursts((prev) => [...prev.slice(-4), ...newBursts]);

    const timers = newBursts.map((b) =>
      window.setTimeout(() => {
        setFloatingBursts((prev) => prev.filter((item) => item.id !== b.id));
      }, 2450)
    );

    return () => {
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [activeChatMessages, activeTab, language]);

  const chatSenderId =
    activeTab === 'online'
      ? playerIdentity.id
      : activeTab === 'lan'
      ? `lan-${lanHook.state.localColor}`
      : playerIdentity.id;

  const handleSendChatMessage = async (rawText: string): Promise<boolean> => {
    const clean = sanitizeMatchChatText(rawText);
    if (!clean) return false;

    if (activeTab === 'online' && onlineGame) {
      const clientMsgId = `onl-chat-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      try {
        return await sendOnlineChatOrReaction({
          game: onlineGame,
          actor: {
            id: playerIdentity.id,
            displayName: playerIdentity.name,
            rating: user.ratings?.rapid ?? INITIAL_ELO_RATING,
          },
          kind: 'chat',
          clientMsgId,
          text: clean,
        });
      } catch {
        return false;
      }
    }

    if (activeTab === 'lan') {
      lanHook.sendLanChat(clean);
      return true;
    }

    const activeColor: PlayerColor =
      activeTab === 'computer' || activeTab === 'coach' ? computerColor : boardStatus.turn;
    const senderName =
      activeTab === 'local'
        ? activeColor === 'w'
          ? t.play.player1
          : t.play.player2
        : playerIdentity.name;

    setLocalChatMessages((prev) =>
      appendChatMessageIdempotent(prev, {
        id: `loc-chat-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        kind: 'chat',
        senderId: chatSenderId,
        senderName,
        senderColor: activeColor,
        text: clean,
        createdAt: Date.now(),
      })
    );
    return true;
  };

  const handleSendReaction = async (reactionId: string): Promise<boolean> => {
    const reaction = resolveReactionById(reactionId);
    if (!reaction) return false;

    if (activeTab === 'online' && onlineGame) {
      const clientMsgId = `onl-emoji-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      try {
        return await sendOnlineChatOrReaction({
          game: onlineGame,
          actor: {
            id: playerIdentity.id,
            displayName: playerIdentity.name,
            rating: user.ratings?.rapid ?? INITIAL_ELO_RATING,
          },
          kind: 'emoji',
          clientMsgId,
          reactionId: reaction.id,
        });
      } catch {
        return false;
      }
    }

    if (activeTab === 'lan') {
      lanHook.sendLanReaction(reaction.id);
      return true;
    }

    const activeColor: PlayerColor =
      activeTab === 'computer' || activeTab === 'coach' ? computerColor : boardStatus.turn;
    const senderName =
      activeTab === 'local'
        ? activeColor === 'w'
          ? t.play.player1
          : t.play.player2
        : playerIdentity.name;

    setLocalChatMessages((prev) =>
      appendChatMessageIdempotent(prev, {
        id: `loc-emoji-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        kind: 'emoji',
        senderId: chatSenderId,
        senderName,
        senderColor: activeColor,
        text: reaction.labelEn,
        emoji: reaction.emoji,
        reactionId: reaction.id,
        createdAt: Date.now(),
      })
    );
    return true;
  };

  const showBoardWorkspace =
    activeTab === 'local' ||
    activeTab === 'computer' ||
    activeTab === 'coach' ||
    (activeTab === 'lan' && (lanHook.state.status === 'playing' || lanHook.state.status === 'ended')) ||
    (activeTab === 'online' && Boolean(onlineGame)) ||
    (activeTab === 'saved' && Boolean(replayGame));

  useEffect(() => {
    setImmersivePlayActive(showBoardWorkspace);
    return () => setImmersivePlayActive(false);
  }, [showBoardWorkspace, setImmersivePlayActive]);

  useEffect(() => {
    if (!isCrazyGamesMode()) return;
    crazyGamesLifecycle.setGameplayActive(showBoardWorkspace && !isCurrentGameOver);
  }, [showBoardWorkspace, isCurrentGameOver]);

  useEffect(() => {
    if (!showBoardWorkspace) {
      setLiveBoardContext(null);
      return;
    }
    const activePlayerColor: PlayerColor =
      activeTab === 'computer' || activeTab === 'coach'
        ? computerColor
        : activeTab === 'lan'
        ? lanHook.state.localColor
        : activeTab === 'online' && onlineMyColor
        ? onlineMyColor
        : boardStatus.turn;
    setLiveBoardContext({
      fen: activeFen,
      movesCount: activeMoves.length,
      playerColor: activePlayerColor,
      modeLabelBn: activeTab === 'coach' ? 'কোচ মোড' : 'লাইভ বোর্ড',
      modeLabelEn: activeTab === 'coach' ? 'Coach Mode' : 'Live Match',
      isLiveBoard: true,
    });
  }, [
    showBoardWorkspace,
    activeFen,
    activeMoves.length,
    activeTab,
    computerColor,
    lanHook.state.localColor,
    onlineMyColor,
    boardStatus.turn,
    setLiveBoardContext,
  ]);

  useEffect(() => {
    return () => setLiveBoardContext(null);
  }, [setLiveBoardContext]);

  const activeDialogueMode = activeTab === 'hub' ? 'local' : activeTab;

  const opponentCustomName =
    activeTab === 'lan'
      ? lanHook.state.remoteName
      : activeTab === 'online' && onlineGame
      ? topColor === 'w'
        ? onlineGame.whiteName
        : onlineGame.blackName
      : activeTab === 'saved' && replayGame
      ? replayGame.blackName
      : activeTab === 'local'
      ? topColor === 'w'
        ? t.play.player1
        : t.play.player2
      : undefined;

  const opponentCustomRating =
    activeTab === 'online' && onlineGame
      ? topColor === 'w'
        ? onlineGame.whiteRating
        : onlineGame.blackRating
      : undefined;

  const opponentPersona = useMemo(
    () =>
      getOpponentPersona(
        activeDialogueMode,
        computerDifficulty,
        opponentCustomName,
        opponentCustomRating
      ),
    [activeDialogueMode, computerDifficulty, opponentCustomName, opponentCustomRating]
  );

  const activeOutcomeResult =
    gameOverResult?.result ??
    onlineGameOver?.result ??
    lanGameOver?.result ??
    (activeTab === 'saved' && replayGame ? replayGame.result : boardStatus.result);

  const activeOutcomeReason =
    gameOverResult?.reason ??
    onlineGameOver?.reason ??
    lanGameOver?.reason ??
    (activeTab === 'saved' && replayGame ? replayGame.reason : boardStatus.reason);

  const opponentDialogueText = useMemo(
    () =>
      buildOpponentDialogue({
        mode: activeDialogueMode,
        difficulty: computerDifficulty,
        language,
        moves: activeMoves,
        turn: boardStatus.turn,
        humanColor:
          activeTab === 'computer' || activeTab === 'coach'
            ? computerColor
            : activeTab === 'lan'
            ? lanHook.state.localColor
            : activeTab === 'online' && onlineMyColor
            ? onlineMyColor
            : bottomColor,
        inCheck: boardStatus.inCheck,
        isGameOver: isCurrentGameOver,
        result: activeOutcomeResult,
        reason: activeOutcomeReason ?? undefined,
        isThinking: (activeTab === 'computer' || activeTab === 'coach') && computerThinking,
        hintMessage: hintText,
        opponentDisconnected: activeTab === 'lan' && lanHook.state.opponentDisconnected,
        personaName: language === 'bn' ? opponentPersona.nameBn : opponentPersona.nameEn,
      }),
    [
      activeDialogueMode,
      computerDifficulty,
      language,
      activeMoves,
      boardStatus.turn,
      boardStatus.inCheck,
      activeTab,
      computerColor,
      lanHook.state.localColor,
      lanHook.state.opponentDisconnected,
      onlineMyColor,
      bottomColor,
      isCurrentGameOver,
      activeOutcomeResult,
      activeOutcomeReason,
      computerThinking,
      hintText,
      opponentPersona.nameBn,
      opponentPersona.nameEn,
    ]
  );

  const undoTransition = useMemo(
    () =>
      computeUndoTransition(
        moves,
        activeDialogueMode,
        activeTab === 'computer' || activeTab === 'coach' ? computerColor : 'w',
        isCurrentGameOver
      ),
    [moves, activeDialogueMode, activeTab, computerColor, isCurrentGameOver]
  );

  const canAbortCurrentMatch =
    (activeTab === 'online' &&
      Boolean(onlineGame) &&
      canAbortOnlineGame(onlineGame!, playerIdentity.id)) ||
    (activeTab === 'lan' &&
      lanHook.state.moves.length <= 2 &&
      lanHook.state.status === 'playing');

  const currentClockSummary = customClock
    ? formatCustomClockLabel(customClock, language)
    : language === 'bn'
    ? TIME_CONTROLS[timeControlId].labelBn
    : TIME_CONTROLS[timeControlId].labelEn;

  return (
    <div
      className={
        showBoardWorkspace
          ? 'flex-1 min-h-0 h-full flex flex-col overflow-hidden gap-2'
          : 'space-y-3.5'
      }
    >
      {/* Mode Navigation Toolbar (shown in lobby / LAN setup / saved list, hidden during active board lock) */}
      {activeTab !== 'hub' && !showBoardWorkspace && (
        <div className="flex flex-nowrap sm:flex-wrap overflow-x-auto items-center justify-between gap-2 p-1.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10192B]">
          <div className="flex flex-nowrap sm:flex-wrap items-center gap-1.5">
            <button
              type="button"
              data-testid="back-to-play-hub-btn"
              onClick={() => {
                setReplayGame(null);
                setActiveTab('hub');
                setSearchParams({ tc: timeControlId }, { replace: true });
              }}
              className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 sm:py-2 rounded-xl border border-slate-300 dark:border-slate-700 hover:border-emerald-500/50 text-xs sm:text-sm font-bold whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
              <span>{language === 'bn' ? 'প্লে হাব' : 'Play Hub'}</span>
            </button>
            {[
              { id: 'online' as const, label: t.play.modes.online, icon: Globe },
              { id: 'lan' as const, label: t.play.modes.lan, icon: Wifi },
              { id: 'computer' as const, label: t.play.modes.computer, icon: Bot },
              {
                id: 'coach' as const,
                label: language === 'bn' ? 'চেস কোচ' : 'Coach',
                icon: Sparkles,
              },
              { id: 'local' as const, label: t.play.modes.local, icon: Users },
              { id: 'saved' as const, label: t.play.modes.saved, icon: FolderOpen },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(tab.id);
                    setReplayGame(null);
                    if (tab.id === 'computer' && moves.length === 0) {
                      setComputerSetupOpen(true);
                    }
                  }}
                  className={`shrink-0 inline-flex items-center gap-2 px-3 sm:px-3.5 py-1.5 sm:py-2 rounded-xl text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-emerald-500 text-slate-950 shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
          <div className="hidden md:block pr-3 text-xs font-semibold text-slate-400 tabular-nums shrink-0">
            {currentClockSummary}
          </div>
        </div>
      )}

      {/* Step-by-Step Play Hub View (Step A Time Control + Step B Game Mode) */}
      {activeTab === 'hub' && (
        <PlayHubFlow
          initialTimeControlId={timeControlId}
          initialCustomClock={customClock}
          savedGamesCount={savedGames.length}
          onLaunchMode={handleLaunchFromHub}
          onOpenSavedGames={() => {
            setActiveTab('saved');
            setSearchParams({ mode: 'saved' }, { replace: true });
          }}
        />
      )}

      {quotaBanner && (
        <div className="p-3.5 rounded-xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-between gap-3 text-xs text-amber-300">
          <span>{quotaBanner}</span>
          {!isCrazyGamesMode() && (
            <Link to="/premium" className="font-bold underline shrink-0">
              {t.dashboard.upsellBtn}
            </Link>
          )}
        </div>
      )}

      {/* Offline LAN Pairing View */}
      {activeTab === 'lan' &&
        !lanModalOpen &&
        lanHook.state.status !== 'playing' &&
        lanHook.state.status !== 'ended' && (
          <OfflineLanSetup
            lan={lanHook.state}
            defaultDisplayName={playerIdentity.name}
            initialTimeControlId={timeControlId === 'unlimited' ? 'unlimited' : timeControlId}
            initialHostCode={searchParams.get('host')}
            onOpenModal={() => setLanModalOpen(true)}
            onCreateLocalHost={(p) => void lanHook.createLocalHostGame(p)}
            onSendJoinRequest={(target, name) => void lanHook.sendJoinHostRequest(target, name)}
            onRespondJoinRequest={(accepted) => void lanHook.respondToJoinRequest(accepted)}
            onRefreshHosts={() => void lanHook.refreshDiscoveredHosts()}
            onStartBluetoothHost={(p) => void lanHook.startBluetoothHost(p)}
            onScanBluetooth={() => void lanHook.scanBluetoothDevices()}
            onConnectBluetooth={(addr, name) => void lanHook.connectBluetoothDevice(addr, name)}
            onSwitchToLocalPassAndPlay={() => {
              lanHook.leaveLanRoom();
              setLanModalOpen(false);
              setActiveTab('local');
              setSearchParams({ mode: 'local', tc: timeControlId }, { replace: true });
              startFreshGame(timeControlId, 'local', customClock);
            }}
            onLeave={lanHook.leaveLanRoom}
          />
        )}

      {/* Online Lobby View */}
      {activeTab === 'online' && !onlineGame && (
        <OnlineArenaPanel
          activeGame={onlineGame}
          playerIdentity={playerIdentity}
          initialInviteCode={searchParams.get('invite')}
          initialTimeControlId={timeControlId === 'unlimited' ? '10m' : timeControlId}
          onGameJoined={handleJoinOnlineGame}
        />
      )}

      {/* Saved Offline Match History View */}
      {activeTab === 'saved' && !replayGame && (
        <OfflineMatchHistory
          matches={savedGames}
          onReplay={(g) => {
            setReplayGame(g);
            setViewPly(g.moves.length);
          }}
          onReview={(g) => handleOpenReview(g)}
          onDelete={(id) => setDeleteTargetId(id)}
          onClearAll={() => setConfirmModal('clear_saved')}
        />
      )}

      {/* Active Board & Locked Viewport Workspace */}
      {showBoardWorkspace && (
        <div
          data-testid="active-game-workspace"
          data-last-sound-event={lastSoundEvent ?? ''}
          className="flex-1 min-h-0 h-full overflow-hidden grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch"
        >
          {/* Main Locked Game Stage (Horizontal Move Bar -> Opponent Box -> Centered Board -> Bottom 4 Actions) */}
          <div className="lg:col-span-8 h-full min-h-0 flex flex-col items-center justify-center overflow-hidden">
            <div className="cb-active-stage-column h-full min-h-0 flex flex-col justify-between gap-2 md:gap-1 max-w-[560px] md:max-w-full w-full mx-auto overflow-hidden">
            {/* 1. Top Horizontal Scrollable Move Notation Bar */}
            <HorizontalMoveBar
              moves={activeMoves}
              viewPly={viewPly}
              onSelectPly={setViewPly}
              onBackToHub={() => {
                setReplayGame(null);
                setActiveTab('hub');
                setSearchParams({ tc: timeControlId }, { replace: true });
              }}
              onOpenOptions={() => setOptionsModalOpen(true)}
              onOpenMobileChat={
                activeTab !== 'saved' ? () => setMobileChatModalOpen(true) : undefined
              }
              unreadOrNetworkLabel={
                activeTab === 'online' || activeTab === 'lan'
                  ? language === 'bn'
                    ? 'লাইভ'
                    : 'Live'
                  : undefined
              }
            />

            {/* 2. Opponent Profile & Dynamic Speech / Dialogue Box */}
            <OpponentDialogueCard
              persona={opponentPersona}
              dialogueText={opponentDialogueText}
              dialogueLocked={!canPlanUseInGameDialogue(effectivePlan) && !hintText}
              opponentColor={topColor}
              clockMs={
                activeTab === 'online' && onlineGame && liveOnlineClocks
                  ? topColor === 'w'
                    ? liveOnlineClocks.whiteMs
                    : liveOnlineClocks.blackMs
                  : topColor === 'w'
                  ? activeClock.whiteMs
                  : activeClock.blackMs
              }
              isTurn={!isCurrentGameOver && boardStatus.turn === topColor}
              isThinking={(activeTab === 'computer' || activeTab === 'coach') && computerThinking}
              capturedPieces={
                topColor === 'w' ? material.capturedByWhite : material.capturedByBlack
              }
              materialAdvantage={
                topColor === 'w' ? material.advantageWhite : -material.advantageWhite
              }
              pieceTheme={settings.pieceTheme}
            />

            {/* 3. Centered 8x8 Chessboard + Compact Player Strip */}
            <div className="cb-board-cq-box flex-1 md:flex-none min-h-0 w-full flex flex-col items-center justify-center gap-2 md:gap-1.5 relative overflow-hidden">
              <FloatingBoardReactions bursts={floatingBursts} />
              {activeTab === 'lan' && lanConnectedToastVisible && (
                <div
                  data-testid="lan-connected-banner"
                  role="status"
                  className="pointer-events-none absolute top-2 left-1/2 -translate-x-1/2 z-20 px-3.5 py-1.5 rounded-full bg-emerald-600/95 text-white text-xs font-extrabold shadow-lg border border-emerald-300/50 whitespace-nowrap"
                >
                  {language === 'bn'
                    ? `✓ রুম ${lanHook.state.hostingCode || ''}-এ সংযুক্ত হয়েছে!`
                    : `✓ Connected to Room ${lanHook.state.hostingCode || ''}!`}
                </div>
              )}
              <div
                data-testid="active-board-frame"
                className="cb-active-board-frame aspect-square shrink-0 flex items-center justify-center"
              >
                <ArenaChessBoard
                  fen={activeFen}
                  orientation={boardOrientation}
                  boardTheme={settings.boardTheme}
                  pieceTheme={settings.pieceTheme}
                  showCoordinates={settings.showCoordinates}
                  showLegalDots={settings.showLegalDots}
                  perspective3d={false}
                  containerClassName="max-w-none"
                  lastMove={activeLastMove}
                  hintSquares={hintSquares}
                  interactive={boardInteractive}
                  allowedColor={allowedColor}
                  onMoveAttempt={(f, tSq) => void handleBoardMoveAttempt(f, tSq)}
                />
              </div>

              <div className="cb-active-player-strip shrink-0">
                {renderCompactPlayerBar(bottomColor)}
              </div>
            </div>

            {/* 4. Bottom 4-Button Action Toolbar: Options, Resign/Abort, Hint, Undo */}
            <div
              data-testid="bottom-action-toolbar"
              className="shrink-0 grid grid-cols-4 gap-2 pb-0.5 md:pb-0"
            >
              <button
                type="button"
                data-testid="bottom-options-btn"
                onClick={() => setOptionsModalOpen(true)}
                className="min-h-[52px] md:min-h-[40px] md:h-10 px-2 md:px-3 py-1.5 md:py-1 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1B1A18] hover:bg-slate-100 dark:hover:bg-[#262421] text-slate-700 dark:text-[#ECEAE4] flex flex-col md:flex-row items-center justify-center gap-1 md:gap-2 text-[11px] md:text-xs font-bold transition-colors"
              >
                <Menu className="w-4 h-4 shrink-0" />
                <span className="truncate max-w-full">
                  {language === 'bn' ? 'অপশন' : 'Options'}
                </span>
              </button>

              {isCurrentGameOver ? (
                <button
                  type="button"
                  data-testid="bottom-resign-btn"
                  disabled={
                    (activeTab === 'online' && onlineGame?.rematchFrom === onlineMyColor) ||
                    (activeTab === 'lan' && lanHook.state.outgoingRematch)
                  }
                  onClick={() => {
                    if (activeTab === 'online') void handleOnlineRematch();
                    else if (activeTab === 'lan') {
                      if (lanHook.state.incomingRematch) lanHook.respondRematchLan(true);
                      else lanHook.requestRematchLan();
                    } else if (activeTab === 'saved' && replayGame) {
                      setViewPly(0);
                    } else {
                      startFreshGame();
                    }
                  }}
                  className="min-h-[52px] md:min-h-[40px] md:h-10 px-2 md:px-3 py-1.5 md:py-1 rounded-xl border border-[#81B64C]/60 bg-[#81B64C]/18 hover:bg-[#81B64C]/28 text-[#3F651C] dark:text-[#9CE05A] flex flex-col md:flex-row items-center justify-center gap-1 md:gap-2 text-[11px] md:text-xs font-extrabold transition-colors disabled:opacity-45"
                >
                  <RotateCcw className="w-4 h-4 shrink-0" />
                  <span className="truncate max-w-full">
                    {activeTab === 'saved'
                      ? language === 'bn'
                        ? 'শুরুতে'
                        : 'Restart'
                      : activeTab === 'online' || activeTab === 'lan'
                      ? language === 'bn'
                        ? 'রিম্যাচ'
                        : 'Rematch'
                      : language === 'bn'
                      ? 'নতুন খেলা'
                      : 'New Game'}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  data-testid="bottom-resign-btn"
                  disabled={activeTab === 'saved'}
                  onClick={() => {
                    if (activeTab === 'online' && canAbortCurrentMatch) {
                      void handleOnlineAbort();
                    } else if (activeTab === 'lan' && canAbortCurrentMatch) {
                      lanHook.abortLan();
                    } else {
                      setConfirmModal('resign');
                    }
                  }}
                  className="min-h-[52px] md:min-h-[40px] md:h-10 px-2 md:px-3 py-1.5 md:py-1 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1B1A18] hover:border-rose-500/50 hover:bg-rose-500/10 text-slate-700 dark:text-[#ECEAE4] hover:text-rose-400 flex flex-col md:flex-row items-center justify-center gap-1 md:gap-2 text-[11px] md:text-xs font-bold transition-colors disabled:opacity-35"
                >
                  <Flag className="w-4 h-4 shrink-0" />
                  <span className="truncate max-w-full">
                    {canAbortCurrentMatch ? t.play.abortGame : t.play.resign}
                  </span>
                </button>
              )}

              <button
                type="button"
                data-testid="bottom-hint-btn"
                onClick={handleTabletopHint}
                disabled={!boardInteractive || isCurrentGameOver}
                className="min-h-[52px] md:min-h-[40px] md:h-10 px-2 md:px-3 py-1.5 md:py-1 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1B1A18] hover:border-amber-400/50 hover:bg-amber-500/10 text-slate-700 dark:text-[#ECEAE4] hover:text-amber-300 flex flex-col md:flex-row items-center justify-center gap-1 md:gap-2 text-[11px] md:text-xs font-bold transition-colors disabled:opacity-35"
              >
                <Lightbulb className="w-4 h-4 shrink-0 text-amber-400" />
                <span className="truncate max-w-full">
                  {language === 'bn' ? 'ইঙ্গিত' : 'Hint'}
                </span>
              </button>

              <button
                type="button"
                data-testid="bottom-undo-btn"
                onClick={handleUndoMove}
                disabled={!undoTransition.canUndo || computerThinking}
                className="min-h-[52px] md:min-h-[40px] md:h-10 px-2 md:px-3 py-1.5 md:py-1 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1B1A18] hover:bg-slate-100 dark:hover:bg-[#262421] text-slate-700 dark:text-[#ECEAE4] flex flex-col md:flex-row items-center justify-center gap-1 md:gap-2 text-[11px] md:text-xs font-bold transition-colors disabled:opacity-35"
              >
                <Undo2 className="w-4 h-4 shrink-0" />
                <span className="truncate max-w-full">
                  {language === 'bn' ? 'ফেরত' : 'Undo'}
                </span>
              </button>
            </div>
            </div>
          </div>

          {/* Desktop Right Companion Column: Live Status, Alerts, Move History & Match Chat */}
          <div className="hidden lg:flex lg:col-span-4 h-full min-h-0 flex-col gap-3 overflow-hidden">
            <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1B1A18] space-y-2.5 shrink-0">
              <div className="flex items-center justify-between gap-2">
                <div
                  data-testid="game-status-text"
                  role="status"
                  className="text-sm font-bold flex items-center gap-2 min-w-0"
                >
                  {computerThinking && (
                    <Loader2 className="w-4 h-4 text-[#81B64C] animate-spin shrink-0" />
                  )}
                  <span className="truncate">{getStatusText()}</span>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-[11px] font-semibold text-slate-400 tabular-nums">
                    {currentClockSummary}
                  </span>
                  {activeTab === 'saved' && replayGame && (
                    <button
                      type="button"
                      onClick={() => {
                        setReplayGame(null);
                        setViewPly(null);
                      }}
                      className="text-xs font-bold text-[#81B64C] hover:underline whitespace-nowrap"
                    >
                      {language === 'bn' ? 'তালিকায় ফিরুন' : 'Back to List'}
                    </button>
                  )}
                </div>
              </div>

              {activeTab === 'lan' && (() => {
                const meta = getLanConnectionStateMeta(lanHook.state.connectionState);
                return (
                  <div className="text-[11px] font-semibold text-[#81B64C]">
                    {language === 'bn' ? meta.bn : meta.en}
                    {lanHook.state.hostingCode ? ` · #${lanHook.state.hostingCode}` : ''}
                  </div>
                );
              })()}

              {/* Incoming LAN / Online Draw Offer */}
              {((activeTab === 'lan' && lanHook.state.incomingDrawOffer) ||
                (activeTab === 'online' &&
                  onlineGame?.drawOfferFrom &&
                  onlineGame.drawOfferFrom !== onlineMyColor)) && (
                <div className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-between gap-2 text-xs">
                  <span>
                    {language === 'bn' ? 'প্রতিপক্ষ ড্র প্রস্তাব দিয়েছে' : 'Opponent offered a draw'}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (activeTab === 'lan') lanHook.respondDrawLan(true);
                        else if (onlineGame) {
                          void offerOrRespondOnlineDraw({
                            gameId: onlineGame.id,
                            actorId: playerIdentity.id,
                            action: 'accept',
                          })
                            .then((updated) =>
                              setOnlineGame((prev) =>
                                prev ? { ...updated, chatMessages: prev.chatMessages } : updated
                              )
                            )
                            .catch((err) =>
                              setOnlineActionError(
                                formatFirestoreUiError(
                                  err,
                                  language,
                                  'Could not accept draw offer',
                                  'ড্র প্রস্তাব গ্রহণ করা যায়নি'
                                )
                              )
                            );
                        }
                      }}
                      className="px-2.5 py-1 rounded-lg bg-[#81B64C] text-slate-950 font-bold"
                    >
                      {language === 'bn' ? 'গ্রহণ' : 'Accept'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (activeTab === 'lan') lanHook.respondDrawLan(false);
                        else if (onlineGame) {
                          void offerOrRespondOnlineDraw({
                            gameId: onlineGame.id,
                            actorId: playerIdentity.id,
                            action: 'decline',
                          })
                            .then((updated) =>
                              setOnlineGame((prev) =>
                                prev ? { ...updated, chatMessages: prev.chatMessages } : updated
                              )
                            )
                            .catch((err) =>
                              setOnlineActionError(
                                formatFirestoreUiError(
                                  err,
                                  language,
                                  'Could not decline draw offer',
                                  'ড্র প্রস্তাব প্রত্যাখ্যান করা যায়নি'
                                )
                              )
                            );
                        }
                      }}
                      className="px-2.5 py-1 rounded-lg border border-slate-600"
                    >
                      {language === 'bn' ? 'প্রত্যাখ্যান' : 'Decline'}
                    </button>
                  </div>
                </div>
              )}

              {onlineActionError && activeTab === 'online' && (
                <div
                  role="alert"
                  className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-xs text-rose-300"
                >
                  {onlineActionError}
                </div>
              )}

              {activeTab === 'online' &&
                onlineGame &&
                onlineGame.status === 'active' &&
                onlineGame.drawOfferFrom === onlineMyColor && (
                  <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-300">
                    {language === 'bn'
                      ? 'ড্র প্রস্তাব পাঠানো হয়েছে — প্রতিপক্ষের উত্তরের অপেক্ষায়।'
                      : 'Draw offer sent — waiting for opponent response.'}
                  </div>
                )}

              {activeTab === 'online' &&
                onlineGame &&
                onlineGame.status !== 'active' &&
                onlineGame.rematchFrom &&
                onlineGame.rematchFrom !== onlineMyColor && (
                  <div className="p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-emerald-300">
                      {language === 'bn'
                        ? 'প্রতিপক্ষ রিম্যাচ খেলতে চায়!'
                        : 'Opponent wants a rematch!'}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleOnlineRematch()}
                      className="px-3 py-1 rounded-lg bg-[#81B64C] text-slate-950 font-bold"
                    >
                      {language === 'bn' ? 'রিম্যাচ গ্রহণ' : 'Accept Rematch'}
                    </button>
                  </div>
                )}

              {activeTab === 'lan' && lanHook.state.opponentDisconnected && (
                <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-between gap-2 text-xs text-rose-300">
                  <span>
                    {language === 'bn'
                      ? 'প্রতিপক্ষ বিচ্ছিন্ন—খেলা সাময়িক বিরতিতে আছে।'
                      : 'Opponent disconnected — game paused.'}
                  </span>
                  <button
                    type="button"
                    onClick={lanHook.endByDisconnect}
                    className="px-2.5 py-1 rounded-lg bg-rose-500 text-white font-bold"
                  >
                    {language === 'bn' ? 'খেলা শেষ করুন' : 'End Match'}
                  </button>
                </div>
              )}

              {lastCompletedSummary && (
                <button
                  type="button"
                  onClick={() => handleOpenReview(lastCompletedSummary)}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs"
                >
                  <SearchCheck className="w-4 h-4" />
                  <span>{t.play.reviewGame}</span>
                </button>
              )}
            </div>

            {activeTab === 'coach' && (
              <div className="shrink-0">
                <LiveCoachTacticalPanel
                  fen={activeFen}
                  moves={activeMoves}
                  playerColor={computerColor}
                  isGameOver={isCurrentGameOver}
                  onRequestHint={() => void requestComputerHint()}
                  onOpenFullReview={
                    lastCompletedSummary
                      ? () => handleOpenReview(lastCompletedSummary)
                      : undefined
                  }
                />
              </div>
            )}

            <div className="flex-1 min-h-0 overflow-y-auto space-y-3 pr-0.5">
              <MoveHistorySidebar
                moves={activeMoves}
                viewPly={viewPly}
                onSelectPly={setViewPly}
                currentTurn={boardStatus.turn}
                inCheck={boardStatus.inCheck}
                isGameOver={isCurrentGameOver}
                isReplayMode={activeTab === 'saved' && Boolean(replayGame)}
                whiteName={whiteLabel}
                blackName={blackLabel}
                result={
                  gameOverResult?.result ??
                  (activeTab === 'online' && onlineGame && onlineGame.status !== 'active'
                    ? onlineGame.result
                    : activeTab === 'saved' && replayGame
                    ? replayGame.result
                    : '*')
                }
              />

              {activeTab !== 'saved' && (
                <MatchChatPanel
                  messages={activeChatMessages}
                  currentUserId={chatSenderId}
                  isLiveNetworked={activeTab === 'online' || activeTab === 'lan'}
                  networkLabel={
                    activeTab === 'online'
                      ? language === 'bn'
                        ? 'অনলাইন লাইভ'
                        : 'Online Live'
                      : activeTab === 'lan'
                      ? language === 'bn'
                        ? 'P2P লাইভ'
                        : 'P2P Live'
                      : undefined
                  }
                  defaultExpanded={false}
                  onSendMessage={handleSendChatMessage}
                  onSendReaction={handleSendReaction}
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Options Modal (Theme Switcher: Wood, Emerald, Steel + How to Play + Settings) */}
      <GameOptionsModal
        open={optionsModalOpen}
        onClose={() => setOptionsModalOpen(false)}
        canRestartOrChangeClock={
          activeTab === 'local' || activeTab === 'computer' || activeTab === 'coach'
        }
        timeControlId={timeControlId}
        onSelectTimeControl={(tc) => startFreshGame(tc, activeTab, null)}
        onNewGame={() => startFreshGame()}
        onFlipBoard={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))}
        canOfferDraw={
          !isCurrentGameOver &&
          activeTab !== 'saved' &&
          !(activeTab === 'online' && onlineGame?.drawOfferFrom === onlineMyColor)
        }
        onOfferDraw={() => setConfirmModal('draw')}
        onBackToHub={() => {
          setReplayGame(null);
          setActiveTab('hub');
          setSearchParams({ tc: timeControlId }, { replace: true });
        }}
      />

      {/* Mobile Chat & Reactions Modal */}
      <Modal
        open={mobileChatModalOpen}
        onClose={() => setMobileChatModalOpen(false)}
        title={language === 'bn' ? 'ম্যাচ চ্যাট ও রিঅ্যাকশন' : 'Match Chat & Reactions'}
        maxWidthClass="max-w-md"
      >
        <MatchChatPanel
          messages={activeChatMessages}
          currentUserId={chatSenderId}
          isLiveNetworked={activeTab === 'online' || activeTab === 'lan'}
          networkLabel={
            activeTab === 'online'
              ? language === 'bn'
                ? 'অনলাইন লাইভ'
                : 'Online Live'
              : activeTab === 'lan'
              ? language === 'bn'
                ? 'P2P লাইভ'
                : 'P2P Live'
              : undefined
          }
          defaultExpanded={true}
          onSendMessage={handleSendChatMessage}
          onSendReaction={handleSendReaction}
        />
      </Modal>

      {/* Pawn Promotion Modal */}
      <Modal
        open={Boolean(pendingPromotion)}
        onClose={() => setPendingPromotion(null)}
        title={t.play.promotionTitle}
        maxWidthClass="max-w-xs"
      >
        <div className="grid grid-cols-4 gap-2">
          {(['q', 'r', 'b', 'n'] as const).map((piece) => (
            <button
              key={piece}
              type="button"
              aria-label={`Promote to ${piece}`}
              onClick={() => void handlePromotionSelect(piece)}
              className="p-3 rounded-xl border border-slate-300 dark:border-slate-700 hover:border-emerald-500 hover:bg-emerald-500/10 flex items-center justify-center aspect-square"
            >
              <ChessPieceSvg type={piece} color={boardStatus.turn} theme={settings.pieceTheme} />
            </button>
          ))}
        </div>
      </Modal>

      {/* Confirmation Modals (Resign, Draw, Clear Saved) */}
      <Modal
        open={confirmModal === 'resign'}
        onClose={() => setConfirmModal(null)}
        title={t.play.confirmResignTitle}
      >
        <p className="text-sm text-slate-500 dark:text-slate-300 mb-5">{t.play.confirmResignDesc}</p>
        <div className="flex justify-end gap-3">
          <button
            type="button"
            onClick={() => setConfirmModal(null)}
            className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
          >
            {t.play.cancel}
          </button>
          <button
            type="button"
            onClick={async () => {
              setConfirmModal(null);
              if (activeTab === 'lan') {
                lanHook.resignLan();
              } else if (activeTab === 'online' && onlineGame) {
                try {
                  const updated = await resignOnlineGame({
                    gameId: onlineGame.id,
                    actorId: playerIdentity.id,
                  });
                  setOnlineGame((prev) =>
                    prev ? { ...updated, chatMessages: prev.chatMessages } : updated
                  );
                } catch (err) {
                  setOnlineActionError(
                    formatFirestoreUiError(
                      err,
                      language,
                      'Could not resign match',
                      'খেলা ত্যাগ করা যায়নি'
                    )
                  );
                }
              } else {
                const winner: Exclude<GameResult, '*'> =
                  boardStatus.turn === 'w' ? '0-1' : '1-0';
                finalizeLocalOrComputerGame(winner, 'resignation');
              }
            }}
            className="px-4 py-2 rounded-lg bg-rose-500 text-white text-xs font-bold"
          >
            {t.play.confirm}
          </button>
        </div>
      </Modal>

      <Modal
        open={confirmModal === 'draw'}
        onClose={() => setConfirmModal(null)}
        title={t.play.confirmDrawTitle}
      >
        <p className="text-sm text-slate-500 dark:text-slate-300 mb-5">{t.play.confirmDrawDesc}</p>
        <div className="flex justify-end gap-3">
          <button
            type="button"
            onClick={() => setConfirmModal(null)}
            className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
          >
            {t.play.cancel}
          </button>
          <button
            type="button"
            onClick={async () => {
              setConfirmModal(null);
              if (activeTab === 'lan') {
                lanHook.offerDrawLan();
              } else if (activeTab === 'online' && onlineGame) {
                try {
                  const updated = await offerOrRespondOnlineDraw({
                    gameId: onlineGame.id,
                    actorId: playerIdentity.id,
                    action: 'offer',
                  });
                  setOnlineGame((prev) =>
                    prev ? { ...updated, chatMessages: prev.chatMessages } : updated
                  );
                } catch (err) {
                  setOnlineActionError(
                    formatFirestoreUiError(
                      err,
                      language,
                      'Could not offer draw',
                      'ড্র প্রস্তাব পাঠানো যায়নি'
                    )
                  );
                }
              } else {
                finalizeLocalOrComputerGame('1/2-1/2', 'draw_agreement');
              }
            }}
            className="px-4 py-2 rounded-lg bg-emerald-500 text-slate-950 text-xs font-bold"
          >
            {t.play.confirm}
          </button>
        </div>
      </Modal>

      <Modal
        open={Boolean(deleteTargetId) || confirmModal === 'clear_saved'}
        onClose={() => {
          setDeleteTargetId(null);
          setConfirmModal(null);
        }}
        title={language === 'bn' ? 'মুছে ফেলা নিশ্চিত করুন' : 'Confirm Deletion'}
      >
        <p className="text-sm text-slate-500 dark:text-slate-300 mb-5">
          {confirmModal === 'clear_saved'
            ? language === 'bn'
              ? 'সব সংরক্ষিত খেলা স্থায়ীভাবে মুছে যাবে।'
              : 'All locally saved games will be permanently removed.'
            : language === 'bn'
            ? 'এই সংরক্ষিত খেলাটি মুছে ফেলতে চান?'
            : 'Delete this saved game?'}
        </p>
        <div className="flex justify-end gap-3">
          <button
            type="button"
            onClick={() => {
              setDeleteTargetId(null);
              setConfirmModal(null);
            }}
            className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
          >
            {t.play.cancel}
          </button>
          <button
            type="button"
            onClick={async () => {
              if (confirmModal === 'clear_saved') {
                await localGameRepository.clearGames();
              } else if (deleteTargetId) {
                await localGameRepository.deleteGame(deleteTargetId);
              }
              setDeleteTargetId(null);
              setConfirmModal(null);
              void loadSavedGames();
            }}
            className="px-4 py-2 rounded-lg bg-rose-500 text-white text-xs font-bold"
          >
            {t.play.confirm}
          </button>
        </div>
      </Modal>

      {/* Computer Setup Modal */}
      <Modal
        open={computerSetupOpen}
        onClose={() => setComputerSetupOpen(false)}
        title={language === 'bn' ? 'কম্পিউটার ম্যাচ সেটআপ' : 'Vs Computer Setup'}
      >
        <div className="space-y-4">
          <div>
            <div className="text-xs font-bold mb-1.5">
              {language === 'bn' ? 'আপনার রঙ' : 'Your Color'}
            </div>
            <div className="grid grid-cols-3 gap-2">
              {(['w', 'b', 'random'] as const).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() =>
                    setComputerColor(c === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : c)
                  }
                  className={`py-2 rounded-xl border text-xs font-semibold ${
                    (c !== 'random' && computerColor === c)
                      ? 'bg-emerald-500 text-slate-950 border-emerald-500'
                      : 'border-slate-300 dark:border-slate-700'
                  }`}
                >
                  {c === 'w' ? t.play.white : c === 'b' ? t.play.black : 'Random'}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="text-xs font-bold mb-1.5">
              {language === 'bn' ? 'দক্ষতার স্তর' : 'Difficulty'}
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: 'easy', label: language === 'bn' ? 'সহজ (Easy)' : 'Easy' },
                  { id: 'medium', label: language === 'bn' ? 'মাঝারি (Medium)' : 'Medium' },
                  { id: 'hard', label: language === 'bn' ? 'কঠিন (Hard)' : 'Hard' },
                ] as const
              ).map((lvl) => (
                <button
                  key={lvl.id}
                  type="button"
                  onClick={() => setComputerDifficulty(lvl.id)}
                  className={`py-2 rounded-xl border text-xs font-semibold ${
                    computerDifficulty === lvl.id
                      ? 'bg-emerald-500 text-slate-950 border-emerald-500'
                      : 'border-slate-300 dark:border-slate-700'
                  }`}
                >
                  {lvl.label}
                </button>
              ))}
              <button
                type="button"
                disabled
                className="py-2 rounded-xl border border-slate-700 text-xs text-slate-400 opacity-60 cursor-not-allowed"
              >
                Expert ({t.learn.comingSoon})
              </button>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={showMoveHint}
              onChange={(e) => setShowMoveHint(e.target.checked)}
              className="rounded text-emerald-500"
            />
            <span>{language === 'bn' ? 'চাল ইঙ্গিত বাটন দেখান' : 'Show move hint option'}</span>
          </label>

          <button
            type="button"
            onClick={() => {
              setComputerSetupOpen(false);
              setActiveTab('computer');
              startFreshGame(timeControlId, 'computer');
            }}
            className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm"
          >
            {language === 'bn' ? 'খেলা শুরু করুন' : 'Start Game'}
          </button>
        </div>
      </Modal>

      {/* Game Result Modal (with CB logo, Chess বাংলা, Created by Amranul Hoque Rana) */}
      <Modal
        open={
          Boolean(gameOverResult) ||
          Boolean(onlineGameOver && onlineGame && dismissedOnlineResultId !== onlineGame.id) ||
          Boolean(lanGameOver && lanResultKey && dismissedLanResultKey !== lanResultKey)
        }
        onClose={() => {
          if (gameOverResult) setGameOverResult(null);
          if (onlineGame) setDismissedOnlineResultId(onlineGame.id);
          if (lanResultKey) setDismissedLanResultKey(lanResultKey);
        }}
        title={t.play.resultTitle}
      >
        {(gameOverResult || onlineGameOver || lanGameOver) && (
          <div className="text-center space-y-4">
            <div className="flex flex-col items-center gap-1">
              <BrandMark size={42} />
              <div className="text-xs font-bold text-emerald-400">{t.brandName}</div>
            </div>

            <div>
              <div className="text-2xl font-extrabold font-mono text-white">
                {(gameOverResult ?? onlineGameOver ?? lanGameOver)!.result}
              </div>
              <div className="text-sm font-semibold text-slate-300 mt-1">
                {formatResultReasonLabel(
                  (gameOverResult ?? onlineGameOver ?? lanGameOver)!.reason,
                  language
                )}
              </div>
              <div className="text-xs text-slate-400 mt-1 tabular-nums">
                {t.play.totalMoves}:{' '}
                {activeTab === 'online' && onlineGame
                  ? onlineGame.moves.length
                  : activeTab === 'lan'
                  ? lanHook.state.moves.length
                  : moves.length}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
              {activeTab === 'online' && onlineGame ? (
                <button
                  type="button"
                  disabled={onlineGame.rematchFrom === onlineMyColor}
                  onClick={() => void handleOnlineRematch()}
                  className="py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm disabled:opacity-55"
                >
                  {onlineGame.rematchFrom === onlineMyColor
                    ? language === 'bn'
                      ? 'রিম্যাচ পাঠানো হয়েছে…'
                      : 'Rematch Sent…'
                    : onlineGame.rematchFrom
                    ? language === 'bn'
                      ? 'রিম্যাচ গ্রহণ'
                      : 'Accept Rematch'
                    : language === 'bn'
                    ? 'রিম্যাচ'
                    : 'Rematch'}
                </button>
              ) : activeTab === 'lan' ? (
                <button
                  type="button"
                  disabled={lanHook.state.outgoingRematch}
                  onClick={() => {
                    if (lanHook.state.incomingRematch) {
                      lanHook.respondRematchLan(true);
                    } else {
                      lanHook.requestRematchLan();
                    }
                  }}
                  className="py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm disabled:opacity-55"
                >
                  {lanHook.state.outgoingRematch
                    ? language === 'bn'
                      ? 'রিম্যাচ পাঠানো হয়েছে…'
                      : 'Rematch Sent…'
                    : lanHook.state.incomingRematch
                    ? language === 'bn'
                      ? 'রিম্যাচ গ্রহণ'
                      : 'Accept Rematch'
                    : language === 'bn'
                    ? 'রিম্যাচ'
                    : 'Rematch'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => startFreshGame()}
                  className="py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm"
                >
                  {t.play.newGame}
                </button>
              )}

              {lastCompletedSummary && (
                <button
                  type="button"
                  onClick={() => {
                    setGameOverResult(null);
                    if (onlineGame) setDismissedOnlineResultId(onlineGame.id);
                    if (lanResultKey) setDismissedLanResultKey(lanResultKey);
                    handleOpenReview(lastCompletedSummary);
                  }}
                  className="py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm"
                >
                  {t.play.reviewGame}
                </button>
              )}
            </div>

            {activeTab === 'online' ? (
              <button
                type="button"
                onClick={handleBackToOnlineLobby}
                className="block w-full text-xs font-semibold text-emerald-400 hover:text-emerald-300 pt-1"
              >
                {language === 'bn' ? 'অনলাইন লবিতে ফিরুন' : 'Back to Online Lobby'}
              </button>
            ) : activeTab === 'lan' ? (
              <button
                type="button"
                onClick={() => {
                  if (lanResultKey) setDismissedLanResultKey(lanResultKey);
                  lanHook.leaveLanRoom();
                }}
                className="block w-full text-xs font-semibold text-emerald-400 hover:text-emerald-300 pt-1"
              >
                {language === 'bn' ? 'LAN সেটআপে ফিরুন' : 'Back to LAN Setup'}
              </button>
            ) : (
              <Link
                to="/"
                className="block text-xs font-semibold text-slate-400 hover:text-white pt-1"
              >
                {t.play.goToDashboard}
              </Link>
            )}

            <div className="pt-3 border-t border-slate-800 text-[11px] text-slate-500">
              Created by Amranul Hoque Rana
            </div>
          </div>
        )}
      </Modal>

      {/* Offline LAN Game Setup Modal */}
      <OfflineLanGameModal
        open={lanModalOpen}
        onClose={() => setLanModalOpen(false)}
        lan={lanHook.state}
        defaultDisplayName={playerIdentity.name}
        initialTimeControlId={timeControlId === 'unlimited' ? 'unlimited' : timeControlId}
        initialHostCode={searchParams.get('host')}
        onCreateLocalHost={(p) => void lanHook.createLocalHostGame(p)}
        onSendJoinRequest={(target, name) => void lanHook.sendJoinHostRequest(target, name)}
        onRespondJoinRequest={(accepted) => void lanHook.respondToJoinRequest(accepted)}
        onRefreshHosts={() => void lanHook.refreshDiscoveredHosts()}
        onStartBluetoothHost={(p) => void lanHook.startBluetoothHost(p)}
        onScanBluetooth={() => void lanHook.scanBluetoothDevices()}
        onConnectBluetooth={(addr, name) => void lanHook.connectBluetoothDevice(addr, name)}
        onSwitchToLocalPassAndPlay={() => {
          lanHook.leaveLanRoom();
          setLanModalOpen(false);
          setActiveTab('local');
          setSearchParams({ mode: 'local', tc: timeControlId }, { replace: true });
          startFreshGame(timeControlId, 'local', customClock);
        }}
        onLeave={lanHook.leaveLanRoom}
      />

      {/* Tournaments Quick-Join Modal */}
      <Modal
        open={tournamentsModalOpen}
        onClose={() => setTournamentsModalOpen(false)}
        title={language === 'bn' ? 'দৈনিক টুর্নামেন্ট' : 'Daily Tournaments'}
        maxWidthClass="max-w-md"
      >
        <div data-testid="tournaments-modal" className="space-y-3">
          <p className="text-xs text-slate-500 dark:text-slate-300 leading-relaxed">
            {language === 'bn'
              ? 'যেকোনো লাইভ অ্যারেনা ইভেন্টে যোগ দিয়ে নির্ধারিত সময়সীমায় রাউন্ড ম্যাচ শুরু করুন।'
              : 'Join an active arena bracket to start a timed tournament pairing immediately.'}
          </p>

          {[
            {
              id: 'rapid-arena',
              titleBn: 'বাংলা র‍্যাপিড অ্যারেনা (১০+০)',
              titleEn: 'Bangla Rapid Arena (10+0)',
              metaBn: '৩ রাউন্ড · র‍্যাপিড · সহজ–মাঝারি প্রতিপক্ষ',
              metaEn: '3 Rounds · Rapid · Calibrated Pairing',
              tc: '10m' as TimeControlId,
              diff: 'medium' as ComputerDifficulty,
            },
            {
              id: 'dhaka-blitz',
              titleBn: 'ঢাকা ব্লিৎজ কাপ (৩+০)',
              titleEn: 'Dhaka Blitz Cup (3+0)',
              metaBn: '৫ রাউন্ড · দ্রুতগতির ব্লিৎজ',
              metaEn: '5 Rounds · Fast Blitz Pairing',
              tc: '3m' as TimeControlId,
              diff: 'hard' as ComputerDifficulty,
            },
            {
              id: 'club-swiss',
              titleBn: 'ক্লাব ক্লাসিক্যাল সুইস (১৫|১০)',
              titleEn: 'Club Classical Swiss (15|10)',
              metaBn: '৪ রাউন্ড · ইনক্রিমেন্ট সহ',
              metaEn: '4 Rounds · With +10s Increment',
              tc: '15_10' as TimeControlId,
              diff: 'easy' as ComputerDifficulty,
            },
          ].map((ev) => (
            <div
              key={ev.id}
              data-testid={`tournament-card-${ev.id}`}
              className="p-3.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#24221F] flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-sm font-extrabold text-slate-900 dark:text-white truncate">
                  <Trophy className="w-4 h-4 text-amber-400 shrink-0" />
                  <span className="truncate">{language === 'bn' ? ev.titleBn : ev.titleEn}</span>
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {language === 'bn' ? ev.metaBn : ev.metaEn}
                </div>
              </div>
              <button
                type="button"
                data-testid={`tournament-join-${ev.id}`}
                onClick={() => {
                  setTournamentsModalOpen(false);
                  setCustomClock(null);
                  setComputerDifficulty(ev.diff);
                  setComputerColor('w');
                  setActiveTab('computer');
                  setSearchParams({ mode: 'computer', tc: ev.tc }, { replace: true });
                  startFreshGame(ev.tc, 'computer', null, 'w', ev.diff);
                }}
                className="cb-btn-green px-3.5 py-2 min-h-[40px] rounded-xl text-xs font-extrabold whitespace-nowrap shrink-0"
              >
                {language === 'bn' ? 'যোগ দিন' : 'Join'}
              </button>
            </div>
          ))}
        </div>
      </Modal>

      {/* Post-Game Review Modal */}
      <GameReviewModal
        open={Boolean(reviewGame)}
        game={reviewGame}
        onClose={() => setReviewGame(null)}
        onReviewSaved={(id, rev) => void handleReviewSaved(id, rev)}
      />
    </div>
  );
};
