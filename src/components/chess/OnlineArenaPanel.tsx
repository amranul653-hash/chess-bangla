import React, { useEffect, useMemo, useState } from 'react';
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
import { INITIAL_ELO_RATING } from '../../config/analysis';
import { TIME_CONTROLS } from '../../lib/chess/clock';
import {
  buildOnlineInviteUrl,
  type OnlineGameRoom,
  type OnlineWaitingPlayer,
} from '../../lib/online/onlineMatchHelpers';
import {
  acceptLobbyChallenge,
  acceptPrivateInvite,
  cancelMatchmakingQueue,
  cancelPrivateInvite,
  createPrivateInvite,
  findActiveOnlineState,
  formatFirestoreUiError,
  getPrivateInviteStatus,
  joinMatchmakingQueue,
  subscribeInviteAccepted,
  subscribeOnlineLobby,
  subscribeQueueMatch,
  type OnlineActor,
} from '../../lib/online/firestoreOnlineService';
import { useApp } from '../../lib/i18n/useTranslation';
import { GoogleGIcon } from '../ui/GoogleBrandIcon';

interface OnlineArenaPanelProps {
  activeGame: OnlineGameRoom | null;
  playerIdentity: { id: string; name: string };
  initialInviteCode?: string | null;
  initialTimeControlId?: TimeControlId;
  onGameJoined: (game: OnlineGameRoom) => void;
}

const PENDING_INVITE_STORAGE_PREFIX = 'cb_online_pending_invite_';

export const OnlineArenaPanel: React.FC<OnlineArenaPanelProps> = ({
  activeGame,
  playerIdentity,
  initialInviteCode = null,
  initialTimeControlId = '10m',
  onGameJoined,
}) => {
  const { language, user, signInWithGoogle, authBusy, authError } = useApp();
  const [timeControlId, setTimeControlId] = useState<TimeControlId>(initialTimeControlId);
  const [rated, setRated] = useState(false);
  const [inviteColor, setInviteColor] = useState<'w' | 'b' | 'random'>('random');
  const [joinCode, setJoinCode] = useState(() =>
    initialInviteCode ? initialInviteCode.trim().toUpperCase() : ''
  );
  const [searching, setSearching] = useState(false);
  const [busyAction, setBusyAction] = useState<'queue' | 'create' | 'join' | null>(null);
  const [createdInviteCode, setCreatedInviteCode] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [liveConnected, setLiveConnected] = useState(false);
  const [waitingPlayers, setWaitingPlayers] = useState<OnlineWaitingPlayer[]>([]);
  const [activeGamesCount, setActiveGamesCount] = useState(0);
  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null);
  const [acceptingId, setAcceptingId] = useState<string | null>(null);

  const isVerifiedAccount = !user.isGuest;
  const inviteStorageKey = `${PENDING_INVITE_STORAGE_PREFIX}${playerIdentity.id}`;

  const actor = useMemo<OnlineActor>(
    () => ({
      id: playerIdentity.id,
      displayName: playerIdentity.name,
      rating: user.ratings?.rapid ?? INITIAL_ELO_RATING,
    }),
    [playerIdentity.id, playerIdentity.name, user.ratings?.rapid]
  );

  useEffect(() => {
    setTimeControlId(initialTimeControlId);
  }, [initialTimeControlId]);

  useEffect(() => {
    if (initialInviteCode) {
      setJoinCode(initialInviteCode.trim().toUpperCase());
    }
  }, [initialInviteCode]);

  // Reset transient lobby state when user signs out
  useEffect(() => {
    if (!isVerifiedAccount) {
      setLiveConnected(false);
      setSearching(false);
      setCreatedInviteCode(null);
      setWaitingPlayers([]);
      setActiveGamesCount(0);
    }
  }, [isVerifiedAccount]);

  // Restore any active online game, pending invite, or queue state from Firestore on mount
  useEffect(() => {
    if (activeGame || !isVerifiedAccount) return;
    let cancelled = false;

    const syncActive = async () => {
      try {
        const state = await findActiveOnlineState(playerIdentity.id);
        if (cancelled) return;
        if (state.game) {
          onGameJoined(state.game);
          return;
        }
        if (state.waitingInQueue) {
          setSearching(true);
          setStatusMessage(
            language === 'bn' ? 'প্রতিপক্ষ খোঁজা হচ্ছে…' : 'Searching for opponent…'
          );
        }

        const storedInvite =
          typeof window !== 'undefined' ? window.localStorage.getItem(inviteStorageKey) : null;
        if (storedInvite) {
          const inviteState = await getPrivateInviteStatus(storedInvite);
          if (cancelled) return;
          if (inviteState?.status === 'accepted' && inviteState.game) {
            window.localStorage.removeItem(inviteStorageKey);
            onGameJoined(inviteState.game);
          } else if (inviteState?.status === 'pending') {
            setCreatedInviteCode(storedInvite);
          } else {
            window.localStorage.removeItem(inviteStorageKey);
          }
        }
      } catch {
        // Lobby snapshot listener will report any connection/permission issue
      }
    };

    void syncActive();
    return () => {
      cancelled = true;
    };
  }, [activeGame, inviteStorageKey, isVerifiedAccount, language, onGameJoined, playerIdentity.id]);

  // Real-time Firestore onSnapshot subscription for Live Lobby & Active Match Count
  useEffect(() => {
    if (activeGame || !isVerifiedAccount) return;

    const unsubscribe = subscribeOnlineLobby(
      (snapshot) => {
        setLiveConnected(true);
        setActiveGamesCount(snapshot.activeGamesCount);
        setWaitingPlayers(snapshot.waitingPlayers);
      },
      (err) => {
        setLiveConnected(false);
        setErrorMsg(
          formatFirestoreUiError(
            err,
            language,
            'Could not connect to live Firestore lobby.',
            'Firebase Firestore লাইভ লবিতে সংযোগ করা যাচ্ছে না।'
          )
        );
      }
    );

    return () => {
      unsubscribe();
    };
  }, [activeGame, isVerifiedAccount, language]);

  // Real-time Firestore listener when waiting in Quick Match queue
  useEffect(() => {
    if (activeGame || !isVerifiedAccount || !searching) return;

    const unsubscribe = subscribeQueueMatch(
      playerIdentity.id,
      (game) => {
        setSearching(false);
        setStatusMessage(
          language === 'bn' ? 'প্রতিপক্ষ পাওয়া গেছে!' : 'Match found! Starting game.'
        );
        onGameJoined(game);
      },
      (err) => {
        setErrorMsg(
          formatFirestoreUiError(
            err,
            language,
            'Lost queue connection.',
            'ম্যাচমেকিং সংযোগ বিচ্ছিন্ন হয়েছে।'
          )
        );
      }
    );

    return () => {
      unsubscribe();
    };
  }, [activeGame, isVerifiedAccount, language, onGameJoined, playerIdentity.id, searching]);

  // Real-time Firestore listener for private room invite acceptance
  useEffect(() => {
    if (activeGame || !isVerifiedAccount || !createdInviteCode) return;

    const unsubscribe = subscribeInviteAccepted(
      createdInviteCode,
      (game) => {
        if (typeof window !== 'undefined') {
          window.localStorage.removeItem(inviteStorageKey);
        }
        setCreatedInviteCode(null);
        onGameJoined(game);
      },
      (err) => {
        setErrorMsg(
          formatFirestoreUiError(
            err,
            language,
            'Could not monitor room invite status.',
            'রুম কোডের অবস্থা পর্যবেক্ষণ করা যায়নি।'
          )
        );
      }
    );

    return () => {
      unsubscribe();
    };
  }, [activeGame, createdInviteCode, inviteStorageKey, isVerifiedAccount, language, onGameJoined]);

  const handleQuickMatch = async () => {
    if (!isVerifiedAccount) return;
    setErrorMsg(null);
    setBusyAction('queue');
    setStatusMessage(language === 'bn' ? 'প্রতিপক্ষ খোঁজা হচ্ছে…' : 'Searching for opponent…');
    try {
      const res = await joinMatchmakingQueue({
        actor,
        timeControlId,
        rated,
      });
      if (res.matched && res.game) {
        setSearching(false);
        onGameJoined(res.game);
      } else {
        setSearching(true);
      }
    } catch (err) {
      setErrorMsg(
        formatFirestoreUiError(
          err,
          language,
          'Matchmaking failed. Please try again.',
          'ম্যাচমেকিং ব্যর্থ হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।'
        )
      );
      setStatusMessage(null);
    } finally {
      setBusyAction(null);
    }
  };

  const handleCancelQueue = async () => {
    setSearching(false);
    setStatusMessage(null);
    try {
      await cancelMatchmakingQueue(playerIdentity.id);
    } catch {
      // Ignore cancel error
    }
  };

  const handleAcceptChallenge = async (targetUserId: string) => {
    if (!isVerifiedAccount) return;
    setErrorMsg(null);
    setAcceptingId(targetUserId);
    try {
      const game = await acceptLobbyChallenge({
        targetUserId,
        acceptor: actor,
      });
      setSearching(false);
      onGameJoined(game);
    } catch (err) {
      setErrorMsg(
        formatFirestoreUiError(
          err,
          language,
          'Could not accept challenge.',
          'চ্যালেঞ্জ গ্রহণ করা যায়নি।'
        )
      );
    } finally {
      setAcceptingId(null);
    }
  };

  const handleCreateInvite = async () => {
    if (!isVerifiedAccount) return;
    setErrorMsg(null);
    setBusyAction('create');
    try {
      const code = await createPrivateInvite({
        creator: actor,
        timeControlId,
        colorPref: inviteColor,
        rated,
      });
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(inviteStorageKey, code);
      }
      setCreatedInviteCode(code);
    } catch (err) {
      setErrorMsg(
        formatFirestoreUiError(
          err,
          language,
          'Failed to create private room.',
          'প্রাইভেট রুম তৈরি করা যায়নি।'
        )
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleCancelInvite = async () => {
    if (!createdInviteCode) return;
    const code = createdInviteCode;
    setCreatedInviteCode(null);
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(inviteStorageKey);
    }
    try {
      await cancelPrivateInvite(code);
    } catch {
      // ignore
    }
  };

  const handleJoinRoom = async () => {
    if (!isVerifiedAccount) return;
    const clean = joinCode.trim().toUpperCase();
    if (!clean) return;
    setErrorMsg(null);
    setBusyAction('join');
    try {
      const game = await acceptPrivateInvite({
        code: clean,
        joiner: actor,
      });
      onGameJoined(game);
    } catch (err) {
      setErrorMsg(
        formatFirestoreUiError(
          err,
          language,
          'Unable to join room.',
          'রুমে প্রবেশ করা যায়নি।'
        )
      );
    } finally {
      setBusyAction(null);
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
                  ? 'Firebase রিয়েল-টাইম অনলাইন ১ বনাম ১'
                  : 'Firebase Real-Time Online 1v1'}
              </span>
            </span>
            <span
              data-testid="online-server-status"
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold ${
                !isVerifiedAccount
                  ? 'bg-slate-500/15 text-slate-400 border border-slate-500/30'
                  : liveConnected
                  ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                  : 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
              }`}
            >
              <Radio className="w-3 h-3" />
              <span>
                {!isVerifiedAccount
                  ? language === 'bn'
                    ? 'সাইন ইন প্রয়োজন'
                    : 'Sign-In Required'
                  : liveConnected
                  ? language === 'bn'
                    ? 'লাইভ সংযুক্ত'
                    : 'Live Connected'
                  : language === 'bn'
                  ? 'সংযোগ হচ্ছে…'
                  : 'Connecting…'}
              </span>
            </span>
            {isVerifiedAccount && (
              <span className="text-[11px] text-slate-400 tabular-nums">
                {language === 'bn'
                  ? `${activeGamesCount}টি সক্রিয় ম্যাচ`
                  : `${activeGamesCount} active matches`}
              </span>
            )}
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
            disabled={!isVerifiedAccount || searching || Boolean(createdInviteCode)}
            onChange={(e) => setTimeControlId(e.target.value as TimeControlId)}
            className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1220] text-xs font-semibold disabled:opacity-50"
          >
            {Object.values(TIME_CONTROLS).map((tc) => (
              <option key={tc.id} value={tc.id}>
                {language === 'bn' ? tc.labelBn : tc.labelEn}
              </option>
            ))}
          </select>

          {isVerifiedAccount && (
            <label className="inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={rated}
                disabled={searching || Boolean(createdInviteCode)}
                onChange={(e) => setRated(e.target.checked)}
                className="rounded border-slate-600 text-emerald-500"
              />
              <span>{language === 'bn' ? 'রেটেড (Beta)' : 'Rated (Beta)'}</span>
            </label>
          )}
        </div>
      </div>

      {/* Google Sign-In Gate for Verified Online Matchmaking */}
      {!isVerifiedAccount && (
        <div
          data-testid="online-signin-gate"
          className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="space-y-1">
            <div className="text-sm font-bold text-slate-900 dark:text-white">
              {language === 'bn'
                ? 'অনলাইন ম্যাচ খেলতে Google দিয়ে সাইন ইন করুন'
                : 'Sign in with Google to play Online Matches'}
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {joinCode.trim()
                ? language === 'bn'
                  ? `রুম কোড ${joinCode.trim()}-এ যোগ দিতে এবং লাইভ ম্যাচমেকিং ও চ্যাট ব্যবহার করতে Google অ্যাকাউন্ট দিয়ে সাইন ইন করুন।`
                  : `Sign in with your Google account to join room ${joinCode.trim()} and play live via Firebase Firestore.`
                : language === 'bn'
                ? 'লাইভ কুইক ম্যাচ, প্রাইভেট রুম কোড তৈরি এবং প্রতিপক্ষের সাথে রিয়েল-টাইম চ্যাটের জন্য Google সাইন ইন প্রয়োজন।'
                : 'Quick matchmaking, private room invites, and live opponent chat require a signed-in Google account.'}
            </p>
            {authError && <p className="text-xs text-rose-400 font-semibold pt-1">{authError}</p>}
          </div>
          <button
            type="button"
            data-testid="online-google-signin-btn"
            disabled={authBusy}
            onClick={() => void signInWithGoogle()}
            className="shrink-0 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white text-slate-900 hover:bg-slate-100 border border-slate-200 font-bold text-xs shadow-sm disabled:opacity-60 transition-colors"
          >
            {authBusy ? (
              <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
            ) : (
              <GoogleGIcon className="w-4 h-4 shrink-0" />
            )}
            <span>
              {language === 'bn' ? 'Google দিয়ে সাইন ইন করুন' : 'Sign in with Google'}
            </span>
          </button>
        </div>
      )}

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
              disabled={!isVerifiedAccount || busyAction !== null}
              onClick={() => void handleQuickMatch()}
              className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm transition-colors disabled:opacity-45"
            >
              {busyAction === 'queue'
                ? language === 'bn'
                  ? 'খোঁজা হচ্ছে…'
                  : 'Searching…'
                : language === 'bn'
                ? 'ম্যাচ খুঁজুন'
                : 'Find Match'}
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
                disabled={!isVerifiedAccount || Boolean(createdInviteCode)}
                className={`py-1 rounded-md text-xs font-semibold border transition-colors disabled:opacity-50 ${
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
              disabled={!isVerifiedAccount || busyAction !== null}
              onClick={() => void handleCreateInvite()}
              className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm transition-colors disabled:opacity-45"
            >
              {busyAction === 'create'
                ? language === 'bn'
                  ? 'তৈরি হচ্ছে…'
                  : 'Creating…'
                : language === 'bn'
                ? 'রুম কোড তৈরি করুন'
                : 'Create Room'}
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
              if (e.key === 'Enter' && isVerifiedAccount) void handleJoinRoom();
            }}
            placeholder="A1B2C3"
            className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#10192B] text-sm font-mono uppercase"
          />
          <button
            type="button"
            data-testid="online-join-room-btn"
            disabled={!isVerifiedAccount || !joinCode.trim() || busyAction !== null}
            onClick={() => void handleJoinRoom()}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl border border-cyan-500/40 text-cyan-500 font-bold text-sm hover:bg-cyan-500/10 disabled:opacity-40 transition-colors"
          >
            <Users className="w-4 h-4" />
            <span>
              {busyAction === 'join'
                ? language === 'bn'
                  ? 'যোগ দিচ্ছে…'
                  : 'Joining…'
                : language === 'bn'
                ? 'রুমে প্রবেশ করুন'
                : 'Join Room'}
            </span>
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

        {!isVerifiedAccount ? (
          <div className="text-xs text-slate-500 dark:text-slate-400 py-2">
            {language === 'bn'
              ? 'অপেক্ষমাণ খেলোয়াড়দের তালিকা দেখতে Google দিয়ে সাইন ইন করুন।'
              : 'Sign in with Google to view and accept live open challenges.'}
          </div>
        ) : otherWaitingPlayers.length === 0 ? (
          <div className="text-xs text-slate-500 dark:text-slate-400 py-2">
            {language === 'bn'
              ? 'এখন কেউ অপেক্ষায় নেই। "ম্যাচ খুঁজুন" চাপুন অথবা প্রাইভেট রুম কোড তৈরি করে বন্ধুকে আমন্ত্রণ জানান।'
              : 'No open challenges right now. Click "Find Match" to post one or create a private room link.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {otherWaitingPlayers.map((wp) => {
              const tc = TIME_CONTROLS[wp.timeControlId] ?? TIME_CONTROLS['10m'];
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
                    disabled={acceptingId === wp.userId}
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
