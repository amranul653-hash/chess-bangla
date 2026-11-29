import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Globe,
  KeyRound,
  Link2,
  Loader2,
  Radio,
  Search,
  Swords,
  Users,
  X,
} from 'lucide-react';
import type { TimeControlId } from '../../types/chess';
import { TIME_CONTROLS } from '../../lib/chess/clock';
import { buildOnlineInviteUrl } from '../../lib/online/onlineMatchHelpers';
import { useApp } from '../../lib/i18n/useTranslation';
import type { OnlineGameRoom } from '../../lib/server/onlineStore';

interface WaitingPlayerItem {
  userId: string;
  displayName: string;
  rating: number;
  timeControlId: TimeControlId;
  rated: boolean;
  joinedAt: number;
}

interface OnlineArenaPanelProps {
  activeGame: OnlineGameRoom | null;
  playerIdentity: { id: string; name: string };
  initialInviteCode?: string | null;
  initialTimeControlId?: TimeControlId;
  onGameJoined: (game: OnlineGameRoom) => void;
}

export const OnlineArenaPanel: React.FC<OnlineArenaPanelProps> = ({
  activeGame,
  playerIdentity,
  initialInviteCode = null,
  initialTimeControlId = '10m',
  onGameJoined,
}) => {
  const { language, user } = useApp();
  const [timeControlId, setTimeControlId] = useState<TimeControlId>(initialTimeControlId);
  const [rated, setRated] = useState(false);
  const [inviteColor, setInviteColor] = useState<'w' | 'b' | 'random'>('random');
  const [joinCode, setJoinCode] = useState(() =>
    initialInviteCode ? initialInviteCode.trim().toUpperCase() : ''
  );
  const [searching, setSearching] = useState(false);
  const [createdInviteCode, setCreatedInviteCode] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [waitingPlayers, setWaitingPlayers] = useState<WaitingPlayerItem[]>([]);
  const [activeGamesCount, setActiveGamesCount] = useState(0);
  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null);
  const [acceptingId, setAcceptingId] = useState<string | null>(null);
  const pollRef = useRef<number | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const searchingRef = useRef(false);

  useEffect(() => {
    searchingRef.current = searching;
  }, [searching]);

  useEffect(() => {
    setTimeControlId(initialTimeControlId);
  }, [initialTimeControlId]);

  useEffect(() => {
    if (initialInviteCode) {
      setJoinCode(initialInviteCode.trim().toUpperCase());
    }
  }, [initialInviteCode]);

  const headers = useMemo(
    () => ({
      'Content-Type': 'application/json',
      'x-cb-player-id': playerIdentity.id,
      'x-cb-player-name': encodeURIComponent(playerIdentity.name),
    }),
    [playerIdentity.id, playerIdentity.name]
  );

  const refreshLobbySnapshot = useCallback(async () => {
    try {
      const res = await fetch('/api/online/lobby', { headers });
      if (!res.ok) return;
      const data = (await res.json()) as {
        activeGamesCount?: number;
        waitingPlayers?: WaitingPlayerItem[];
      };
      setActiveGamesCount(data.activeGamesCount ?? 0);
      setWaitingPlayers(data.waitingPlayers ?? []);
    } catch {
      // ignore transient offline error
    }
  }, [headers]);

  // Restore any active online game, pending invite, or queue state on mount
  useEffect(() => {
    if (activeGame) return;
    let cancelled = false;
    const syncActive = async () => {
      try {
        const res = await fetch('/api/online/active', { headers });
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as {
          game?: OnlineGameRoom | null;
          pendingInvite?: { code: string; timeControlId: TimeControlId } | null;
          inQueue?: boolean;
        };
        if (cancelled) return;
        if (data.game) {
          onGameJoined(data.game);
          return;
        }
        if (data.pendingInvite?.code) {
          setCreatedInviteCode(data.pendingInvite.code);
        }
        if (data.inQueue) {
          setSearching(true);
          setStatusMessage(
            language === 'bn' ? 'প্রতিপক্ষ খোঁজা হচ্ছে…' : 'Searching for opponent…'
          );
        }
      } catch {
        // ignore
      }
    };
    void syncActive();
    void refreshLobbySnapshot();
    return () => {
      cancelled = true;
    };
  }, [activeGame, headers, language, onGameJoined, refreshLobbySnapshot]);

  // Real-time WebSocket connection for Lobby updates & Instant Invite Acceptance
  useEffect(() => {
    if (activeGame) return;
    let disposed = false;
    let reconnectTimer: number | null = null;

    const connect = () => {
      if (disposed || typeof window === 'undefined') return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const qs = new URLSearchParams({
        playerId: playerIdentity.id,
        playerName: playerIdentity.name,
      });
      const ws = new WebSocket(`${proto}//${window.location.host}/ws/online?${qs.toString()}`);
      wsRef.current = ws;

      ws.onopen = () => {
        if (disposed) {
          ws.close();
          return;
        }
        setWsConnected(true);
        ws.send(JSON.stringify({ type: 'subscribe_lobby' }));
        if (createdInviteCode) {
          ws.send(JSON.stringify({ type: 'subscribe_invite', code: createdInviteCode }));
        }
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data as string) as {
            type?: string;
            activeGamesCount?: number;
            waitingPlayers?: WaitingPlayerItem[];
            game?: OnlineGameRoom;
          };
          if (msg.type === 'lobby_state') {
            setActiveGamesCount(msg.activeGamesCount ?? 0);
            setWaitingPlayers(msg.waitingPlayers ?? []);
            if (searchingRef.current) {
              void fetch('/api/online/queue/status', { headers })
                .then((r) => (r.ok ? r.json() : null))
                .then((d) => {
                  if (d?.matched && d?.game) {
                    setSearching(false);
                    onGameJoined(d.game);
                  }
                })
                .catch(() => undefined);
            }
          } else if (msg.type === 'invite_accepted' && msg.game) {
            setCreatedInviteCode(null);
            onGameJoined(msg.game);
          }
        } catch {
          // ignore invalid frame
        }
      };

      ws.onclose = () => {
        setWsConnected(false);
        if (!disposed) {
          reconnectTimer = window.setTimeout(connect, 2200);
        }
      };

      ws.onerror = () => {
        setWsConnected(false);
      };
    };

    connect();
    return () => {
      disposed = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [activeGame, createdInviteCode, onGameJoined, playerIdentity.id, playerIdentity.name]);

  // Fallback poll while waiting in queue or invite (plus when WS disconnected)
  useEffect(() => {
    if (activeGame || (!searching && !createdInviteCode)) {
      if (pollRef.current) {
        window.clearInterval(pollRef.current);
        pollRef.current = null;
      }
      return;
    }

    pollRef.current = window.setInterval(async () => {
      try {
        if (searching) {
          const res = await fetch('/api/online/queue/status', { headers });
          if (res.ok) {
            const data = await res.json();
            if (data.matched && data.game) {
              setSearching(false);
              setStatusMessage(
                language === 'bn' ? 'প্রতিপক্ষ পাওয়া গেছে!' : 'Match found! Starting game.'
              );
              onGameJoined(data.game);
            }
          }
        } else if (createdInviteCode) {
          const res = await fetch(`/api/online/invites/${createdInviteCode}`, { headers });
          if (res.ok) {
            const data = await res.json();
            if (data.game) {
              setCreatedInviteCode(null);
              onGameJoined(data.game);
            }
          }
        }
      } catch {
        // ignore transient poll error
      }
    }, 1500);

    return () => {
      if (pollRef.current) {
        window.clearInterval(pollRef.current);
        pollRef.current = null;
      }
    };
  }, [activeGame, searching, createdInviteCode, headers, language, onGameJoined]);

  const handleQuickMatch = async () => {
    setErrorMsg(null);
    setStatusMessage(language === 'bn' ? 'প্রতিপক্ষ খোঁজা হচ্ছে…' : 'Searching for opponent…');
    try {
      const res = await fetch('/api/online/queue/join', {
        method: 'POST',
        headers,
        body: JSON.stringify({ timeControlId, rated: !user.isGuest && rated }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Matchmaking failed');
        setStatusMessage(null);
        return;
      }
      if (data.matched && data.game) {
        setSearching(false);
        onGameJoined(data.game);
      } else {
        setSearching(true);
        void refreshLobbySnapshot();
      }
    } catch {
      setErrorMsg(
        language === 'bn'
          ? 'অনলাইন সার্ভারের সাথে সংযোগ করা যাচ্ছে না।'
          : 'Could not reach the online game server.'
      );
      setStatusMessage(null);
    }
  };

  const handleCancelQueue = async () => {
    setSearching(false);
    setStatusMessage(null);
    try {
      await fetch('/api/online/queue/cancel', { method: 'POST', headers });
      void refreshLobbySnapshot();
    } catch {
      // ignore
    }
  };

  const handleAcceptChallenge = async (targetUserId: string) => {
    setErrorMsg(null);
    setAcceptingId(targetUserId);
    try {
      const res = await fetch(
        `/api/online/queue/accept/${encodeURIComponent(targetUserId)}`,
        {
          method: 'POST',
          headers,
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Challenge could not be accepted');
        void refreshLobbySnapshot();
        return;
      }
      if (data.game) {
        setSearching(false);
        onGameJoined(data.game);
      }
    } catch {
      setErrorMsg(
        language === 'bn' ? 'চ্যালেঞ্জ গ্রহণ করা যায়নি।' : 'Could not accept challenge.'
      );
    } finally {
      setAcceptingId(null);
    }
  };

  const handleCreateInvite = async () => {
    setErrorMsg(null);
    try {
      const res = await fetch('/api/online/invites', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          timeControlId,
          color: inviteColor,
          rated: !user.isGuest && rated,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Failed to create room');
        return;
      }
      setCreatedInviteCode(data.invite.code);
    } catch {
      setErrorMsg(
        language === 'bn' ? 'সার্ভারের সাথে সংযোগ ব্যর্থ হয়েছে' : 'Failed to reach server'
      );
    }
  };

  const handleCancelInvite = async () => {
    if (!createdInviteCode) return;
    const code = createdInviteCode;
    setCreatedInviteCode(null);
    try {
      await fetch(`/api/online/invites/${code}/cancel`, { method: 'POST', headers });
    } catch {
      // ignore
    }
  };

  const handleJoinRoom = async () => {
    const clean = joinCode.trim().toUpperCase();
    if (!clean) return;
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/online/invites/${encodeURIComponent(clean)}/accept`, {
        method: 'POST',
        headers,
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Unable to join room');
        return;
      }
      onGameJoined(data.game);
    } catch {
      setErrorMsg(language === 'bn' ? 'রুমে প্রবেশ করা যায়নি' : 'Unable to join room');
    }
  };

  const handleCopy = async (kind: 'code' | 'link') => {
    if (!createdInviteCode || typeof window === 'undefined') return;
    const text =
      kind === 'code'
        ? createdInviteCode
        : buildOnlineInviteUrl(window.location.origin, createdInviteCode);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(kind);
      window.setTimeout(() => setCopiedType(null), 1800);
    } catch {
      // clipboard fallback ignored
    }
  };

  if (activeGame) return null;

  const otherWaitingPlayers = waitingPlayers.filter((p) => p.userId !== playerIdentity.id);

  return (
    <div
      data-testid="online-arena-panel"
      className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10192B] p-5 sm:p-6 space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
            <span className="inline-flex items-center gap-1.5 text-cyan-500">
              <Globe className="w-4 h-4" />
              <span>
                {language === 'bn'
                  ? 'সার্ভার-যাচাইকৃত অনলাইন ১ বনাম ১'
                  : 'Server-Validated Online 1v1'}
              </span>
            </span>
            <span
              data-testid="online-server-status"
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold ${
                wsConnected
                  ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                  : 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
              }`}
            >
              <Radio className="w-3 h-3" />
              <span>
                {wsConnected
                  ? language === 'bn'
                    ? 'লাইভ সংযুক্ত'
                    : 'Live Connected'
                  : language === 'bn'
                  ? 'সংযোগ হচ্ছে…'
                  : 'Connecting…'}
              </span>
            </span>
            <span className="text-[11px] text-slate-400 tabular-nums">
              {language === 'bn'
                ? `${activeGamesCount}টি সক্রিয় ম্যাচ`
                : `${activeGamesCount} active matches`}
            </span>
          </div>
          <h2 className="text-lg font-bold mt-1">
            {language === 'bn'
              ? 'অনলাইন ম্যাচমেকিং ও প্রাইভেট রুম'
              : 'Online Matchmaking & Private Rooms'}
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <select
            aria-label="Online time control"
            value={timeControlId}
            onChange={(e) => setTimeControlId(e.target.value as TimeControlId)}
            className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] text-xs font-semibold"
          >
            {Object.values(TIME_CONTROLS).map((tc) => (
              <option key={tc.id} value={tc.id}>
                {language === 'bn' ? tc.labelBn : tc.labelEn}
              </option>
            ))}
          </select>

          {!user.isGuest && (
            <label className="inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={rated}
                onChange={(e) => setRated(e.target.checked)}
                className="rounded border-slate-600 text-emerald-500"
              />
              <span>{language === 'bn' ? 'রেটেড (Beta)' : 'Rated (Beta)'}</span>
            </label>
          )}
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-xs text-rose-400"
        >
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Quick Match */}
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1220] space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold">
            <Search className="w-4 h-4 text-emerald-500" />
            <span>{language === 'bn' ? 'কুইক ম্যাচ' : 'Quick Match'}</span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {language === 'bn'
              ? 'সক্রিয় প্রতিপক্ষের সাথে স্বয়ংক্রিয়ভাবে ম্যাচ শুরু করুন।'
              : 'Pair automatically with an available waiting player.'}
          </p>
          {searching ? (
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-xs text-emerald-400 font-semibold">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{statusMessage}</span>
              </div>
              <button
                type="button"
                data-testid="online-cancel-queue-btn"
                onClick={() => void handleCancelQueue()}
                className="w-full py-2 rounded-lg border border-slate-600 text-xs font-semibold hover:bg-slate-800/50"
              >
                {language === 'bn' ? 'অপেক্ষা বাতিল' : 'Cancel Search'}
              </button>
            </div>
          ) : (
            <button
              type="button"
              data-testid="online-quick-match-btn"
              onClick={() => void handleQuickMatch()}
              className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm transition-colors"
            >
              {language === 'bn' ? 'ম্যাচ খুঁজুন' : 'Find Match'}
            </button>
          )}
        </div>

        {/* Create Private Room */}
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1220] space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold">
            <Swords className="w-4 h-4 text-amber-400" />
            <span>{language === 'bn' ? 'প্রাইভেট রুম তৈরি' : 'Create Private Room'}</span>
          </div>
          <div className="grid grid-cols-3 gap-1">
            {(['w', 'b', 'random'] as const).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setInviteColor(c)}
                disabled={Boolean(createdInviteCode)}
                className={`py-1 rounded-md text-xs font-semibold border transition-colors ${
                  inviteColor === c
                    ? 'bg-amber-500 text-slate-950 border-amber-500'
                    : 'border-slate-300 dark:border-slate-700'
                }`}
              >
                {c === 'w' ? 'White' : c === 'b' ? 'Black' : 'Random'}
              </button>
            ))}
          </div>
          {createdInviteCode ? (
            <div className="p-3 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-center space-y-2">
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>
                  {language === 'bn' ? 'বন্ধুকে এই কোড বা লিংক দিন:' : 'Share Code or Link:'}
                </span>
                <button
                  type="button"
                  onClick={() => void handleCancelInvite()}
                  aria-label={language === 'bn' ? 'রুম বাতিল' : 'Cancel room'}
                  className="text-slate-400 hover:text-rose-400 p-0.5"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div
                data-testid="online-invite-code"
                className="text-xl font-mono font-extrabold tracking-widest text-emerald-400 select-all"
              >
                {createdInviteCode}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleCopy('code')}
                  className="inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg bg-slate-900/80 border border-slate-700 text-[11px] font-semibold hover:border-emerald-500/60"
                >
                  {copiedType === 'code' ? (
                    <Check className="w-3 h-3 text-emerald-400" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                  <span>{language === 'bn' ? 'কোড কপি' : 'Copy Code'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopy('link')}
                  className="inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg bg-slate-900/80 border border-slate-700 text-[11px] font-semibold hover:border-cyan-500/60"
                >
                  {copiedType === 'link' ? (
                    <Check className="w-3 h-3 text-emerald-400" />
                  ) : (
                    <Link2 className="w-3 h-3 text-cyan-400" />
                  )}
                  <span>{language === 'bn' ? 'লিংক কপি' : 'Copy Link'}</span>
                </button>
              </div>
              <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
                <Loader2 className="w-3 h-3 animate-spin text-emerald-400" />
                <span>
                  {language === 'bn'
                    ? 'বন্ধু যোগ দিলে খেলা শুরু হবে…'
                    : 'Waiting for opponent to join…'}
                </span>
              </div>
            </div>
          ) : (
            <button
              type="button"
              data-testid="online-create-room-btn"
              onClick={() => void handleCreateInvite()}
              className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm transition-colors"
            >
              {language === 'bn' ? 'রুম কোড তৈরি করুন' : 'Create Room'}
            </button>
          )}
        </div>

        {/* Join Room by Code */}
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1220] space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold">
            <KeyRound className="w-4 h-4 text-cyan-400" />
            <span>{language === 'bn' ? 'কোড দিয়ে যোগ দিন' : 'Join with Room Code'}</span>
          </div>
          <input
            type="text"
            aria-label={language === 'bn' ? 'রুম কোড' : 'Room Code'}
            data-testid="online-join-code-input"
            maxLength={10}
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void handleJoinRoom();
            }}
            placeholder="A1B2C3"
            className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#10192B] text-sm font-mono uppercase"
          />
          <button
            type="button"
            data-testid="online-join-room-btn"
            disabled={!joinCode.trim()}
            onClick={() => void handleJoinRoom()}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl border border-cyan-500/40 text-cyan-500 font-bold text-sm hover:bg-cyan-500/10 disabled:opacity-40 transition-colors"
          >
            <Users className="w-4 h-4" />
            <span>{language === 'bn' ? 'রুমে প্রবেশ করুন' : 'Join Room'}</span>
          </button>
        </div>
      </div>

      {/* Live Open Challenges Lobby */}
      <div
        data-testid="online-live-lobby"
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1220] p-4 space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
            {language === 'bn'
              ? 'লাইভ ওপেন চ্যালেঞ্জ লবি'
              : 'Live Open Challenges Lobby'}
          </h3>
          <span className="text-[11px] font-semibold text-slate-400 tabular-nums">
            {language === 'bn'
              ? `${otherWaitingPlayers.length} জন অপেক্ষমাণ`
              : `${otherWaitingPlayers.length} waiting`}
          </span>
        </div>

        {otherWaitingPlayers.length === 0 ? (
          <div className="text-xs text-slate-500 dark:text-slate-400 py-2">
            {language === 'bn'
              ? 'এখন কেউ অপেক্ষায় নেই। "ম্যাচ খুঁজুন" চাপুন অথবা প্রাইভেট রুম কোড তৈরি করে বন্ধুকে আমন্ত্রণ জানান।'
              : 'No open challenges right now. Click "Find Match" to post one or create a private room link.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {otherWaitingPlayers.map((wp) => {
              const tc = TIME_CONTROLS[wp.timeControlId] ?? TIME_CONTROLS['10m'];
              const needsAuth = wp.rated && user.isGuest;
              return (
                <div
                  key={wp.userId}
                  data-testid={`lobby-challenge-${wp.userId}`}
                  className="flex items-center justify-between gap-3 p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10192B]"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-bold truncate">
                      {wp.displayName}{' '}
                      <span className="text-xs font-mono text-slate-400">({wp.rating})</span>
                    </div>
                    <div className="text-[11px] text-slate-400 flex items-center gap-2">
                      <span>{language === 'bn' ? tc.labelBn : tc.labelEn}</span>
                      <span>•</span>
                      <span>
                        {wp.rated
                          ? language === 'bn'
                            ? 'রেটেড'
                            : 'Rated'
                          : language === 'bn'
                          ? 'বন্ধুত্বপূর্ণ'
                          : 'Casual'}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={needsAuth || acceptingId === wp.userId}
                    onClick={() => void handleAcceptChallenge(wp.userId)}
                    className="shrink-0 px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs disabled:opacity-45"
                  >
                    {acceptingId === wp.userId
                      ? language === 'bn'
                        ? 'শুরু হচ্ছে…'
                        : 'Joining…'
                      : language === 'bn'
                      ? 'খেলুন'
                      : 'Play'}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

