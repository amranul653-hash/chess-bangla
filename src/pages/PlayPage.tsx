import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Bot,
  ChevronDown,
  ChevronUp,
  Cpu,
  Flag,
  FolderOpen,
  Globe,
  Handshake,
  HelpCircle,
  Lightbulb,
  Loader2,
  Menu,
  RotateCcw,
  SearchCheck,
  Sparkles,
  Trash2,
  Undo2,
  User,
  Users,
  Volume2,
  VolumeX,
  Wifi,
} from 'lucide-react';
import { z } from 'zod';
import { ArenaChessBoard } from '../components/chess/ArenaChessBoard';
import { ChessPieceSvg } from '../components/chess/ChessPieceSvg';
import {
  FloatingBoardReactions,
  type FloatingReactionBurst,
} from '../components/chess/FloatingBoardReactions';
import { GameReviewModal } from '../components/chess/GameReviewModal';
import { LiveCoachTacticalPanel } from '../components/chess/LiveCoachTacticalPanel';
import { MatchChatPanel } from '../components/chess/MatchChatPanel';
import { MoveHistorySidebar } from '../components/chess/MoveHistorySidebar';
import { OfflineLanGameModal } from '../components/chess/OfflineLanGameModal';
import { OfflineLanSetup } from '../components/chess/OfflineLanSetup';
import { OfflineMatchHistory } from '../components/chess/OfflineMatchHistory';
import { OnlineArenaPanel } from '../components/chess/OnlineArenaPanel';
import { PlayHubFlow, type PlayHubLaunchConfig } from '../components/chess/PlayHubFlow';
import { BrandMark } from '../components/ui/BrandMark';
import { Modal } from '../components/ui/Modal';
import { useChessClock } from '../hooks/useChessClock';
import { useLanGame } from '../hooks/useLanGame';
import { getLanConnectionStateMeta } from '../lib/lan/lan-setup-helpers';
import { formatClockMs, TIME_CONTROLS } from '../lib/chess/clock';
import {
  formatCustomClockLabel,
  mapCustomClockToNearestServerId,
  type CustomClockSpec,
} from '../lib/chess/customTimeControl';
import { getEntitlementSnapshot } from '../lib/chess/entitlements';
import { getLocalDateKey } from '../lib/chess/puzzles';
import {
  buildPgnFromMoves,
  getBoardStatus,
  getCapturedAndMaterial,
  isPromotionMove,
  tryMakeMove,
} from '../lib/chess/rules';
import { ChessEngineService } from '../lib/chess/stockfish/engineService';
import { pickSmartMoveHint } from '../lib/chess/moveHint';
import { formatBoardLevelLabel, formatBoardTurnLabel } from '../lib/chess/turnLabels';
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
import woodenTabletopBg from '../assets/images/wooden_tabletop_bg_1795782630717.jpg';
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
import {
  canAbortOnlineGame,
  computeLiveOnlineClocks,
  normalizeGuestPlayerId,
  onlineRoomToGameSummary,
  resolveOnlinePlayerColor,
} from '../lib/online/onlineMatchHelpers';
import type { OnlineGameRoom } from '../lib/server/onlineStore';

type PlayTab = GameMode | 'coach' | 'saved' | 'hub';

const activeLocalSchema = z.object({
  fen: z.string(),
  moves: z.array(z.any()),
  timeControlId: z.enum(['10m', '5m', '3m', '15_10', 'unlimited']),
  clock: z.any(),
  startedAt: z.number(),
});

export const PlayPage: React.FC = () => {
  const { t, language, settings, updateSettings, progress, setProgress, user, effectivePlan } = useApp();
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
  const [howToOpen, setHowToOpen] = useState(false);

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
  const [tabletopMenuOpen, setTabletopMenuOpen] = useState(false);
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

  const modalOpen = Boolean(pendingPromotion || confirmModal || computerSetupOpen || reviewGame);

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
            res.promotion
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

  // Deep-link support for /play?mode=online&game=<id> (only when no online game is active)
  useEffect(() => {
    const gameIdParam = searchParams.get('game');
    if (
      !gameIdParam ||
      onlineGame ||
      leftOnlineGameIdsRef.current.has(gameIdParam)
    ) {
      return;
    }
    let cancelled = false;
    fetch(`/api/online/games/${encodeURIComponent(gameIdParam)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!cancelled && d?.game && !leftOnlineGameIdsRef.current.has(gameIdParam)) {
          handleJoinOnlineGame(d.game as OnlineGameRoom);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [searchParams, onlineGame, handleJoinOnlineGame]);

  // Real-time WebSocket + SSE dual sync for active Online 1v1 game
  useEffect(() => {
    if (!onlineGame?.id) return;
    const gameId = onlineGame.id;
    let disposed = false;
    let rematchFollowed = false;
    let wsReconnectTimer: number | null = null;
    let ws: WebSocket | null = null;

    const applyUpdate = (updated: OnlineGameRoom) => {
      if (disposed || updated.id !== gameId) return;
      setOnlineGame(updated);
      setOnlineNowMs(Date.now());
      setViewPly(null);
      if (updated.nextRematchGameId && !rematchFollowed) {
        rematchFollowed = true;
        fetch(`/api/online/games/${encodeURIComponent(updated.nextRematchGameId)}`)
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => {
            if (!disposed && d?.game) {
              handleJoinOnlineGame(d.game as OnlineGameRoom);
            }
          })
          .catch(() => {
            rematchFollowed = false;
          });
      }
    };

    const connectWs = () => {
      if (disposed || typeof window === 'undefined') return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const qs = new URLSearchParams({
        playerId: playerIdentity.id,
        playerName: playerIdentity.name,
      });
      const socket = new WebSocket(`${proto}//${window.location.host}/ws/online?${qs.toString()}`);
      ws = socket;
      socket.onopen = () => {
        if (disposed) {
          socket.close();
          return;
        }
        socket.send(JSON.stringify({ type: 'subscribe_game', gameId }));
      };
      socket.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data as string) as {
            type?: string;
            game?: OnlineGameRoom;
          };
          if (payload.type === 'game_state' && payload.game) {
            applyUpdate(payload.game);
          }
        } catch {
          // ignore invalid frame
        }
      };
      socket.onclose = () => {
        if (!disposed) {
          wsReconnectTimer = window.setTimeout(connectWs, 2500);
        }
      };
    };

    connectWs();

    const es = new EventSource(`/api/online/games/${encodeURIComponent(gameId)}/stream`);
    es.onmessage = (e) => {
      try {
        const updated = JSON.parse(e.data) as OnlineGameRoom;
        applyUpdate(updated);
      } catch {
        // ignore parse issue
      }
    };

    return () => {
      disposed = true;
      if (wsReconnectTimer) window.clearTimeout(wsReconnectTimer);
      ws?.close();
      es.close();
    };
  }, [onlineGame?.id, playerIdentity.id, playerIdentity.name, handleJoinOnlineGame]);

  // Live clock ticker during active timed online matches
  useEffect(() => {
    if (
      activeTab !== 'online' ||
      !onlineGame ||
      onlineGame.status !== 'active' ||
      onlineGame.moves.length < 1
    ) {
      return;
    }
    setOnlineNowMs(Date.now());
    const timer = window.setInterval(() => {
      setOnlineNowMs(Date.now());
    }, 400);
    return () => window.clearInterval(timer);
  }, [activeTab, onlineGame?.id, onlineGame?.status, onlineGame?.moves.length, onlineGame?.lastMoveAt]);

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
    const outcome = tryMakeMove(fen, from, to, promotion);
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
        const res = await fetch(`/api/online/games/${onlineGame.id}/move`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-cb-player-id': playerIdentity.id,
            'x-cb-player-name': encodeURIComponent(playerIdentity.name),
          },
          body: JSON.stringify({ from, to }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.game) {
          setOnlineGame(data.game);
          setOnlineNowMs(Date.now());
        } else if (!res.ok) {
          setOnlineActionError(
            data.error || (language === 'bn' ? 'চালটি গ্রহণ করা যায়নি' : 'Move could not be played')
          );
        }
      } catch {
        setOnlineActionError(
          language === 'bn' ? 'সার্ভারের সাথে সংযোগ বিচ্ছিন্ন' : 'Network error sending move'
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
        const res = await fetch(`/api/online/games/${onlineGame.id}/move`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-cb-player-id': playerIdentity.id,
            'x-cb-player-name': encodeURIComponent(playerIdentity.name),
          },
          body: JSON.stringify({ from, to, promotion: piece }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.game) {
          setOnlineGame(data.game);
          setOnlineNowMs(Date.now());
        } else if (!res.ok) {
          setOnlineActionError(
            data.error || (language === 'bn' ? 'প্রোমোশন ব্যর্থ হয়েছে' : 'Promotion move rejected')
          );
        }
      } catch {
        setOnlineActionError(
          language === 'bn' ? 'সার্ভারের সাথে সংযোগ বিচ্ছিন্ন' : 'Network error sending move'
        );
      }
      return;
    }
    executeLocalOrComputerMove(from, to, piece);
  };

  const handleUndoLocal = () => {
    if (activeTab !== 'local' || moves.length === 0 || gameOverResult) return;
    const nextMoves = moves.slice(0, -1);
    const prevFen = nextMoves.length > 0 ? nextMoves[nextMoves.length - 1].fenAfter : new Chess().fen();
    setMoves(nextMoves);
    setFen(prevFen);
    const last = nextMoves[nextMoves.length - 1];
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
      const res = await fetch(`/api/online/games/${onlineGame.id}/abort`, {
        method: 'POST',
        headers: {
          'x-cb-player-id': playerIdentity.id,
          'x-cb-player-name': encodeURIComponent(playerIdentity.name),
        },
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.game) {
        setOnlineGame(data.game);
      } else {
        setOnlineActionError(data.error || 'Could not abort match');
      }
    } catch {
      setOnlineActionError('Network error');
    }
  };

  const handleOnlineRematch = async () => {
    if (!onlineGame) return;
    setOnlineActionError(null);
    try {
      const res = await fetch(`/api/online/games/${onlineGame.id}/rematch`, {
        method: 'POST',
        headers: {
          'x-cb-player-id': playerIdentity.id,
          'x-cb-player-name': encodeURIComponent(playerIdentity.name),
        },
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        if (data.rematchGame) {
          handleJoinOnlineGame(data.rematchGame as OnlineGameRoom);
        } else if (data.game) {
          setOnlineGame(data.game as OnlineGameRoom);
        }
      } else {
        setOnlineActionError(data.error || 'Could not request rematch');
      }
    } catch {
      setOnlineActionError('Network error');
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

  const renderPlayerCard = (color: PlayerColor) => {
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
    const clockTicking =
      activeTab === 'online'
        ? Boolean(onlineGame && onlineGame.status === 'active' && onlineGame.moves.length >= 1)
        : activeClock.running;
    const captured = color === 'w' ? material.capturedByWhite : material.capturedByBlack;
    const adv = color === 'w' ? material.advantageWhite : -material.advantageWhite;

    return (
      <div
        data-testid={`player-card-${color}`}
        className={`flex items-center justify-between gap-3 px-3.5 py-2 rounded-xl border transition-colors ${
          isTurn
            ? 'border-emerald-500/60 bg-emerald-500/10'
            : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10192B]'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`w-8 h-8 rounded-lg flex items-center justify-center border font-bold text-xs shrink-0 ${
              color === 'w'
                ? 'bg-slate-100 text-slate-900 border-slate-300'
                : 'bg-slate-900 text-slate-100 border-slate-700'
            }`}
          >
            {color === 'w' ? 'W' : 'B'}
          </div>
          <div className="min-w-0">
            <div className="text-sm font-bold truncate flex items-center gap-2">
              <span>{label}</span>
              {isTurn && (
                <span className="text-[11px] font-semibold text-emerald-500">
                  {clockTicking ? t.play.clockRunning : ''}
                </span>
              )}
            </div>
            <div className="flex items-center gap-1 h-4">
              {captured.slice(0, 10).map((piece, idx) => (
                <span key={idx} className="w-3.5 h-3.5 inline-block">
                  <ChessPieceSvg type={piece} color={color === 'w' ? 'b' : 'w'} />
                </span>
              ))}
              {adv > 0 && (
                <span className="text-[11px] font-mono font-bold text-amber-400 ml-1">+{adv}</span>
              )}
            </div>
          </div>
        </div>

        <div
          data-testid={`clock-${color}`}
          className={`px-3 py-1.5 rounded-lg font-mono font-bold text-sm tabular-nums ${
            isTurn
              ? 'bg-slate-900 text-emerald-400 border border-emerald-500/40'
              : 'bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300'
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
        const res = await fetch(`/api/online/games/${onlineGame.id}/chat`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-cb-player-id': playerIdentity.id,
            'x-cb-player-name': encodeURIComponent(playerIdentity.name),
          },
          body: JSON.stringify({ kind: 'chat', clientMsgId, text: clean }),
        });
        if (!res.ok) return false;
        const data = await res.json();
        if (data.game) setOnlineGame(data.game);
        return true;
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
        const res = await fetch(`/api/online/games/${onlineGame.id}/chat`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-cb-player-id': playerIdentity.id,
            'x-cb-player-name': encodeURIComponent(playerIdentity.name),
          },
          body: JSON.stringify({ kind: 'emoji', clientMsgId, reactionId: reaction.id }),
        });
        if (!res.ok) return false;
        const data = await res.json();
        if (data.game) setOnlineGame(data.game);
        return true;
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

  const currentClockSummary = customClock
    ? formatCustomClockLabel(customClock, language)
    : language === 'bn'
    ? TIME_CONTROLS[timeControlId].labelBn
    : TIME_CONTROLS[timeControlId].labelEn;

  return (
    <div className="space-y-3.5">
      {/* Mode Navigation Toolbar (when inside a game view) */}
      {activeTab !== 'hub' && (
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
          <Link to="/premium" className="font-bold underline shrink-0">
            {t.dashboard.upsellBtn}
          </Link>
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
            onStartHost={(p) => void lanHook.startHosting(p)}
            onJoinOffer={(code, name) => void lanHook.joinWithOffer(code, name)}
            onCompleteHost={(code) => void lanHook.completeHostPairing(code)}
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

      {/* Active Board & Control Panel Workspace */}
      {showBoardWorkspace && (
        <div
          data-last-sound-event={lastSoundEvent ?? ''}
          className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start"
        >
          {/* 3D Wooden Tabletop Arena Column */}
          <div className="xl:col-span-7 flex flex-col items-center gap-2">
            <div className="w-full max-w-[620px] space-y-2">
              {renderPlayerCard(topColor)}

              {/* Rustic Plank Wooden Tabletop Stage */}
              <div
                data-testid="tabletop-arena"
                className="relative w-full rounded-xl overflow-hidden border border-[#5C3A21]/75 shadow-[0_24px_56px_rgba(0,0,0,0.72)] cb-tabletop-fallback"
              >
                <img
                  src={woodenTabletopBg}
                  alt=""
                  aria-hidden="true"
                  className="absolute inset-0 w-full h-full object-cover pointer-events-none select-none"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-[radial-gradient(circle_at_50%_46%,rgba(24,12,5,0.04)_20%,rgba(6,3,1,0.76)_100%)] pointer-events-none"
                />

                {/* Top-Left Vertical Icon Stack: Menu, Reset, Sound */}
                <div className="absolute top-2.5 left-2.5 sm:top-3.5 sm:left-3.5 z-20 flex flex-col gap-1.5 sm:gap-2">
                  <button
                    type="button"
                    data-testid="overlay-menu-btn"
                    aria-expanded={tabletopMenuOpen}
                    aria-label={language === 'bn' ? 'মেনু' : 'Board Menu'}
                    title={language === 'bn' ? 'মেনু' : 'Board Menu'}
                    onClick={() => setTabletopMenuOpen((v) => !v)}
                    className={`w-8 h-8 sm:w-10 sm:h-10 rounded-md backdrop-blur-sm border flex items-center justify-center transition-colors shadow-lg ${
                      tabletopMenuOpen
                        ? 'bg-amber-500/30 border-amber-400/60 text-amber-200'
                        : 'bg-black/58 hover:bg-black/78 border-white/10 text-white'
                    }`}
                  >
                    <Menu className="w-4 h-4 sm:w-5 sm:h-5" />
                  </button>

                  <button
                    type="button"
                    data-testid="overlay-reset-btn"
                    aria-label={language === 'bn' ? 'পুনরায় শুরু করুন' : 'Reset Game'}
                    title={language === 'bn' ? 'পুনরায় শুরু করুন' : 'Reset Game'}
                    onClick={() => {
                      if (activeTab === 'saved' && replayGame) {
                        setViewPly(0);
                      } else if (
                        activeTab === 'local' ||
                        activeTab === 'computer' ||
                        activeTab === 'coach'
                      ) {
                        startFreshGame();
                      }
                    }}
                    disabled={activeTab === 'lan' || activeTab === 'online'}
                    className="w-8 h-8 sm:w-10 sm:h-10 rounded-md bg-black/58 hover:bg-black/78 backdrop-blur-sm border border-white/10 text-white flex items-center justify-center transition-colors shadow-lg disabled:opacity-40"
                  >
                    <RotateCcw className="w-4 h-4 sm:w-5 sm:h-5" />
                  </button>

                  <button
                    type="button"
                    data-testid="sound-toggle-btn"
                    aria-pressed={settings.soundEnabled}
                    aria-label={
                      settings.soundEnabled
                        ? language === 'bn'
                          ? 'শব্দ বন্ধ করুন'
                          : 'Mute chess sounds'
                        : language === 'bn'
                        ? 'শব্দ চালু করুন'
                        : 'Unmute chess sounds'
                    }
                    title={
                      settings.soundEnabled
                        ? language === 'bn'
                          ? 'শব্দ চালু'
                          : 'Sound On'
                        : language === 'bn'
                        ? 'মিউট'
                        : 'Muted'
                    }
                    onClick={() => updateSettings({ soundEnabled: !settings.soundEnabled })}
                    className={`w-8 h-8 sm:w-10 sm:h-10 rounded-md backdrop-blur-sm border flex items-center justify-center transition-colors shadow-lg ${
                      settings.soundEnabled
                        ? 'bg-black/58 hover:bg-black/78 border-emerald-400/40 text-emerald-300'
                        : 'bg-black/58 hover:bg-black/78 border-white/10 text-slate-400'
                    }`}
                  >
                    {settings.soundEnabled ? (
                      <Volume2 className="w-4 h-4 sm:w-5 sm:h-5" />
                    ) : (
                      <VolumeX className="w-4 h-4 sm:w-5 sm:h-5" />
                    )}
                  </button>
                </div>

                {/* Top-Right Vertical Icon Stack: Undo, Profile, Hint */}
                <div className="absolute top-2.5 right-2.5 sm:top-3.5 sm:right-3.5 z-20 flex flex-col gap-1.5 sm:gap-2">
                  <button
                    type="button"
                    data-testid="overlay-undo-btn"
                    aria-label={t.play.undoMove}
                    title={t.play.undoMove}
                    onClick={handleUndoLocal}
                    disabled={activeTab !== 'local' || moves.length === 0 || Boolean(gameOverResult)}
                    className="w-8 h-8 sm:w-10 sm:h-10 rounded-md bg-black/58 hover:bg-black/78 backdrop-blur-sm border border-white/10 text-white flex items-center justify-center transition-colors shadow-lg disabled:opacity-35"
                  >
                    <Undo2 className="w-4 h-4 sm:w-5 sm:h-5" />
                  </button>

                  <Link
                    to="/account"
                    data-testid="overlay-profile-btn"
                    aria-label={language === 'bn' ? 'প্রোফাইল ও আপগ্রেড' : 'Profile & Upgrade'}
                    title={language === 'bn' ? 'প্রোফাইল ও আপগ্রেড' : 'Profile & Upgrade'}
                    className="w-8 h-8 sm:w-10 sm:h-10 rounded-md bg-black/58 hover:bg-black/78 backdrop-blur-sm border border-white/10 text-white flex items-center justify-center transition-colors shadow-lg"
                  >
                    <User className="w-4 h-4 sm:w-5 sm:h-5" />
                  </Link>

                  <button
                    type="button"
                    data-testid="overlay-hint-btn"
                    aria-label={language === 'bn' ? 'চাল ইঙ্গিত' : 'Move Hint'}
                    title={language === 'bn' ? 'চাল ইঙ্গিত' : 'Move Hint'}
                    onClick={handleTabletopHint}
                    disabled={!boardInteractive || isCurrentGameOver}
                    className="w-8 h-8 sm:w-10 sm:h-10 rounded-md bg-black/58 hover:bg-black/78 backdrop-blur-sm border border-white/10 text-white hover:text-amber-300 flex items-center justify-center transition-colors shadow-lg disabled:opacity-35"
                  >
                    <Lightbulb className="w-4 h-4 sm:w-5 sm:h-5" />
                  </button>
                </div>

                {/* Compact Tabletop Menu Popover (floating, no layout shift) */}
                {tabletopMenuOpen && (
                  <div
                    data-testid="tabletop-menu-popover"
                    className="absolute top-3 left-13 sm:left-16 z-30 p-2.5 rounded-xl bg-black/84 backdrop-blur-md border border-white/15 shadow-2xl flex flex-wrap items-center gap-2 text-xs text-slate-200"
                  >
                    <button
                      type="button"
                      onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))}
                      className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 font-semibold whitespace-nowrap"
                    >
                      {t.play.flipBoard}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateSettings({ showCoordinates: !settings.showCoordinates })
                      }
                      className={`px-2.5 py-1 rounded-lg font-semibold whitespace-nowrap ${
                        settings.showCoordinates
                          ? 'bg-emerald-500/25 text-emerald-300 border border-emerald-400/40'
                          : 'bg-white/10 text-slate-300'
                      }`}
                    >
                      {t.play.coordinates}
                    </button>
                    <button
                      type="button"
                      onClick={() => updateSettings({ showLegalDots: !settings.showLegalDots })}
                      className={`px-2.5 py-1 rounded-lg font-semibold whitespace-nowrap ${
                        settings.showLegalDots
                          ? 'bg-emerald-500/25 text-emerald-300 border border-emerald-400/40'
                          : 'bg-white/10 text-slate-300'
                      }`}
                    >
                      {t.play.legalDots}
                    </button>
                  </div>
                )}

                {/* Compact Tabletop Hint Pill */}
                {hintText && (
                  <div className="absolute top-2.5 sm:top-3 inset-x-12 z-20 flex justify-center pointer-events-none">
                    <div
                      data-testid="tabletop-hint-banner"
                      className="pointer-events-auto inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-black/80 border border-amber-400/45 text-amber-200 text-[11px] font-semibold backdrop-blur-md shadow-lg"
                    >
                      <Lightbulb className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                      <span>{hintText}</span>
                    </div>
                  </div>
                )}

                {/* Floating Emoji Reactions Above the Board */}
                <FloatingBoardReactions bursts={floatingBursts} />

                {/* 3D Natural Wood Chessboard Centered on Plank Table */}
                <div className="relative z-10 px-10 sm:px-16 pt-3.5 sm:pt-4.5 pb-5 sm:pb-7 flex justify-center">
                  <ArenaChessBoard
                    fen={activeFen}
                    orientation={boardOrientation}
                    boardTheme={settings.boardTheme}
                    pieceTheme={settings.pieceTheme}
                    showCoordinates={settings.showCoordinates}
                    showLegalDots={settings.showLegalDots}
                    perspective3d={true}
                    lastMove={activeLastMove}
                    hintSquares={hintSquares}
                    frontPanel={{
                      leftText: formatBoardLevelLabel(activeTab, computerDifficulty, language),
                      rightText: formatBoardTurnLabel({
                        moveCount: activeMoves.length,
                        turn: boardStatus.turn,
                        isGameOver: isCurrentGameOver,
                        result:
                          gameOverResult?.result ??
                          (activeTab === 'online' && onlineGame && onlineGame.status !== 'active'
                            ? onlineGame.result
                            : activeTab === 'saved' && replayGame
                            ? replayGame.result
                            : boardStatus.result),
                        language,
                      }),
                    }}
                    interactive={boardInteractive}
                    allowedColor={allowedColor}
                    onMoveAttempt={(f, tSq) => void handleBoardMoveAttempt(f, tSq)}
                  />
                </div>
              </div>

              {renderPlayerCard(bottomColor)}

              {/* Collapsible In-Game Chat & Quick Emoji Reactions */}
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
                  defaultExpanded={true}
                  onSendMessage={handleSendChatMessage}
                  onSendReaction={handleSendReaction}
                />
              )}
            </div>
          </div>

          {/* Right Panel: Status, Move History Sidebar, Controls */}
          <div className="xl:col-span-5 space-y-4">
            {/* Status & Board Texture Switcher */}
            <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10192B] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div
                  data-testid="game-status-text"
                  role="status"
                  className="text-sm font-bold flex items-center gap-2 min-w-0"
                >
                  {computerThinking && <Loader2 className="w-4 h-4 text-emerald-500 animate-spin shrink-0" />}
                  <span className="truncate">{getStatusText()}</span>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {activeTab === 'saved' && replayGame && (
                    <button
                      type="button"
                      onClick={() => {
                        setReplayGame(null);
                        setViewPly(null);
                      }}
                      className="text-xs font-bold text-emerald-500 hover:underline whitespace-nowrap"
                    >
                      {language === 'bn' ? 'তালিকায় ফিরুন' : 'Back to List'}
                    </button>
                  )}
                </div>
              </div>

              {activeTab === 'lan' && (() => {
                const meta = getLanConnectionStateMeta(lanHook.state.connectionState);
                return (
                  <div className="text-[11px] font-semibold text-emerald-400">
                    {language === 'bn' ? meta.bn : meta.en} ({lanHook.state.connectionState})
                  </div>
                );
              })()}

              {/* Board Surface Theme Quick Selector */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-slate-800/80">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  {language === 'bn' ? 'বোর্ড স্টাইল:' : 'Board:'}
                </span>
                <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-[#0B1220] border border-slate-200 dark:border-slate-800">
                  {(
                    [
                      { id: 'classic', bn: 'কাঠ', en: 'Wood' },
                      { id: 'emerald', bn: 'এমেরাল্ড', en: 'Emerald' },
                      { id: 'midnight', bn: 'মেটাল', en: 'Steel' },
                    ] as const
                  ).map((bt) => (
                    <button
                      key={bt.id}
                      type="button"
                      data-testid={`board-theme-${bt.id}`}
                      onClick={() => updateSettings({ boardTheme: bt.id })}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap ${
                        settings.boardTheme === bt.id
                          ? 'bg-emerald-500 text-slate-950 shadow-sm'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {language === 'bn' ? bt.bn : bt.en}
                    </button>
                  ))}
                </div>
              </div>

              {/* Time control selector for new Local / Computer / Coach matches */}
              {(activeTab === 'local' || activeTab === 'computer' || activeTab === 'coach') && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  {Object.values(TIME_CONTROLS).map((tc) => (
                    <button
                      key={tc.id}
                      type="button"
                      onClick={() => startFreshGame(tc.id, activeTab, null)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold border whitespace-nowrap ${
                        !customClock && timeControlId === tc.id
                          ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-500'
                          : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {language === 'bn' ? tc.labelBn : tc.labelEn}
                    </button>
                  ))}
                  {customClock && (
                    <span className="px-2.5 py-1 rounded-lg text-xs font-bold border border-emerald-500/50 bg-emerald-500/20 text-emerald-500 tabular-nums">
                      {formatCustomClockLabel(customClock, language)}
                    </span>
                  )}
                </div>
              )}

              {/* Incoming LAN / Online Draw Offer */}
              {((activeTab === 'lan' && lanHook.state.incomingDrawOffer) ||
                (activeTab === 'online' &&
                  onlineGame?.drawOfferFrom &&
                  onlineGame.drawOfferFrom !== onlineMyColor)) && (
                <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-between gap-2 text-xs">
                  <span>
                    {language === 'bn' ? 'প্রতিপক্ষ ড্র প্রস্তাব দিয়েছে' : 'Opponent offered a draw'}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (activeTab === 'lan') lanHook.respondDrawLan(true);
                        else if (onlineGame) {
                          void fetch(`/api/online/games/${onlineGame.id}/draw`, {
                            method: 'POST',
                            headers: {
                              'Content-Type': 'application/json',
                              'x-cb-player-id': playerIdentity.id,
                              'x-cb-player-name': encodeURIComponent(playerIdentity.name),
                            },
                            body: JSON.stringify({ action: 'accept' }),
                          });
                        }
                      }}
                      className="px-2.5 py-1 rounded-lg bg-emerald-500 text-slate-950 font-bold"
                    >
                      {language === 'bn' ? 'গ্রহণ' : 'Accept'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (activeTab === 'lan') lanHook.respondDrawLan(false);
                        else if (onlineGame) {
                          void fetch(`/api/online/games/${onlineGame.id}/draw`, {
                            method: 'POST',
                            headers: {
                              'Content-Type': 'application/json',
                              'x-cb-player-id': playerIdentity.id,
                              'x-cb-player-name': encodeURIComponent(playerIdentity.name),
                            },
                            body: JSON.stringify({ action: 'decline' }),
                          });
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
                  <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-emerald-300">
                      {language === 'bn'
                        ? 'প্রতিপক্ষ রিম্যাচ খেলতে চায়!'
                        : 'Opponent wants a rematch!'}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleOnlineRematch()}
                      className="px-3 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold"
                    >
                      {language === 'bn' ? 'রিম্যাচ গ্রহণ' : 'Accept Rematch'}
                    </button>
                  </div>
                )}

              {activeTab === 'lan' && lanHook.state.opponentDisconnected && (
                <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-between gap-2 text-xs text-rose-300">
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
            </div>

            {/* Live AI Tactical Coach Panel in Coach Mode */}
            {activeTab === 'coach' && (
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
            )}

            {/* Professional Algebraic Move History Sidebar */}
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

            {/* Action Toolbar */}
            <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10192B] space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {activeTab === 'local' && (
                  <>
                    <button
                      type="button"
                      onClick={() => startFreshGame()}
                      className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs whitespace-nowrap"
                    >
                      <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                      <span>{t.play.newGame}</span>
                    </button>
                    <button
                      type="button"
                      disabled={moves.length === 0 || Boolean(gameOverResult)}
                      onClick={handleUndoLocal}
                      className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold disabled:opacity-40 whitespace-nowrap"
                    >
                      <Undo2 className="w-3.5 h-3.5 shrink-0" />
                      <span>{t.play.undoMove}</span>
                    </button>
                  </>
                )}

                {(activeTab === 'computer' || activeTab === 'coach') && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        if (activeTab === 'coach') startFreshGame(timeControlId, 'coach');
                        else setComputerSetupOpen(true);
                      }}
                      className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs whitespace-nowrap"
                    >
                      <Cpu className="w-3.5 h-3.5 shrink-0" />
                      <span>{t.play.newGame}</span>
                    </button>
                    {(showMoveHint || activeTab === 'coach') && (
                      <button
                        type="button"
                        onClick={() => void requestComputerHint()}
                        className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border border-amber-500/40 text-amber-400 text-xs font-semibold whitespace-nowrap"
                      >
                        <HelpCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>{language === 'bn' ? 'ইঙ্গিত' : 'Hint'}</span>
                      </button>
                    )}
                  </>
                )}

                <button
                  type="button"
                  onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))}
                  className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                  <span>{t.play.flipBoard}</span>
                </button>

                {!isCurrentGameOver && activeTab !== 'saved' && (
                  <>
                    <button
                      type="button"
                      onClick={() => setConfirmModal('resign')}
                      className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border border-rose-500/40 text-rose-400 text-xs font-semibold whitespace-nowrap"
                    >
                      <Flag className="w-3.5 h-3.5 shrink-0" />
                      <span>{t.play.resign}</span>
                    </button>
                    <button
                      type="button"
                      disabled={activeTab === 'online' && onlineGame?.drawOfferFrom === onlineMyColor}
                      onClick={() => setConfirmModal('draw')}
                      className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold disabled:opacity-45 whitespace-nowrap"
                    >
                      <Handshake className="w-3.5 h-3.5 shrink-0" />
                      <span>{t.play.offerDraw}</span>
                    </button>
                  </>
                )}

                {activeTab === 'lan' && lanHook.state.moves.length <= 2 && lanHook.state.status === 'playing' && (
                  <button
                    type="button"
                    onClick={lanHook.abortLan}
                    className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border border-slate-600 text-xs font-semibold whitespace-nowrap"
                  >
                    {t.play.abortGame}
                  </button>
                )}

                {activeTab === 'online' &&
                  onlineGame &&
                  canAbortOnlineGame(onlineGame, playerIdentity.id) && (
                    <button
                      type="button"
                      data-testid="online-abort-btn"
                      onClick={() => void handleOnlineAbort()}
                      className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border border-slate-600 text-xs font-semibold whitespace-nowrap"
                    >
                      {t.play.abortGame}
                    </button>
                  )}

                {activeTab === 'online' && onlineGame && isCurrentGameOver && (
                  <>
                    <button
                      type="button"
                      data-testid="online-rematch-btn"
                      disabled={onlineGame.rematchFrom === onlineMyColor}
                      onClick={() => void handleOnlineRematch()}
                      className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs disabled:opacity-55 whitespace-nowrap"
                    >
                      <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                      <span>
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
                      </span>
                    </button>
                    <button
                      type="button"
                      data-testid="online-back-lobby-btn"
                      onClick={handleBackToOnlineLobby}
                      className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold whitespace-nowrap"
                    >
                      <Globe className="w-3.5 h-3.5 shrink-0" />
                      <span>{language === 'bn' ? 'অনলাইন লবি' : 'Online Lobby'}</span>
                    </button>
                  </>
                )}
                {activeTab === 'lan' && isCurrentGameOver && (
                  <>
                    <button
                      type="button"
                      data-testid="lan-rematch-btn"
                      disabled={lanHook.state.outgoingRematch}
                      onClick={() => {
                        if (lanHook.state.incomingRematch) {
                          lanHook.respondRematchLan(true);
                        } else {
                          lanHook.requestRematchLan();
                        }
                      }}
                      className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs disabled:opacity-55 whitespace-nowrap"
                    >
                      <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                      <span>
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
                      </span>
                    </button>
                    <button
                      type="button"
                      data-testid="lan-back-setup-btn"
                      onClick={lanHook.leaveLanRoom}
                      className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold whitespace-nowrap"
                    >
                      <Wifi className="w-3.5 h-3.5 shrink-0" />
                      <span>{language === 'bn' ? 'LAN সেটআপ' : 'LAN Setup'}</span>
                    </button>
                  </>
                )}
              </div>

              {(activeTab === 'computer' || activeTab === 'coach') && (
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {activeTab === 'coach'
                    ? language === 'bn'
                      ? 'কোচ মোডে আপনি নিচে AI ট্যাকটিক্যাল বিশ্লেষণ এবং ইঙ্গিত নিতে পারবেন।'
                      : 'Coach mode provides live AI tactical review and move hints.'
                    : language === 'bn'
                    ? 'কম্পিউটার ম্যাচে চাল ফেরত নেওয়া (Undo) বন্ধ রাখা হয়েছে।'
                    : 'Undo Move is disabled during Computer training matches.'}
                  {hintText && <div className="mt-1 text-amber-400 font-semibold">{hintText}</div>}
                </div>
              )}

              {/* Board Quick Toggles */}
              <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-slate-200 dark:border-slate-800 text-xs">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.showCoordinates}
                    onChange={(e) => updateSettings({ showCoordinates: e.target.checked })}
                    className="rounded text-emerald-500"
                  />
                  <span>{t.play.coordinates}</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.showLegalDots}
                    onChange={(e) => updateSettings({ showLegalDots: e.target.checked })}
                    className="rounded text-emerald-500"
                  />
                  <span>{t.play.legalDots}</span>
                </label>
              </div>
            </div>

            {/* Game Review Button when finished */}
            {lastCompletedSummary && (
              <button
                type="button"
                onClick={() => handleOpenReview(lastCompletedSummary)}
                className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm"
              >
                <SearchCheck className="w-4 h-4" />
                <span>{t.play.reviewGame}</span>
              </button>
            )}

            {/* Collapsible How to Play in Bangla */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10192B]">
              <button
                type="button"
                aria-expanded={howToOpen}
                onClick={() => setHowToOpen((v) => !v)}
                className="w-full flex items-center justify-between px-4 py-3 text-xs font-bold"
              >
                <span>{t.play.howToPlayTitle}</span>
                {howToOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </button>
              {howToOpen && (
                <ul className="px-4 pb-4 space-y-1.5 text-xs text-slate-600 dark:text-slate-300 list-disc pl-8">
                  {t.play.howToPlayItems.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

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
                  const res = await fetch(`/api/online/games/${onlineGame.id}/resign`, {
                    method: 'POST',
                    headers: {
                      'x-cb-player-id': playerIdentity.id,
                      'x-cb-player-name': encodeURIComponent(playerIdentity.name),
                    },
                  });
                  const data = await res.json().catch(() => ({}));
                  if (res.ok && data.game) setOnlineGame(data.game);
                  else if (!res.ok) setOnlineActionError(data.error || 'Could not resign');
                } catch {
                  setOnlineActionError('Network error');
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
                  const res = await fetch(`/api/online/games/${onlineGame.id}/draw`, {
                    method: 'POST',
                    headers: {
                      'Content-Type': 'application/json',
                      'x-cb-player-id': playerIdentity.id,
                      'x-cb-player-name': encodeURIComponent(playerIdentity.name),
                    },
                    body: JSON.stringify({ action: 'offer' }),
                  });
                  const data = await res.json().catch(() => ({}));
                  if (res.ok && data.game) setOnlineGame(data.game);
                  else if (!res.ok) setOnlineActionError(data.error || 'Could not offer draw');
                } catch {
                  setOnlineActionError('Network error');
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
        onStartHost={(p) => void lanHook.startHosting(p)}
        onJoinOffer={(code, name) => void lanHook.joinWithOffer(code, name)}
        onCompleteHost={(code) => void lanHook.completeHostPairing(code)}
        onLeave={lanHook.leaveLanRoom}
      />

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
