import React, { useEffect, useRef, useState } from 'react';
import { Globe, KeyRound, Loader2, Search, Swords, Users } from 'lucide-react';
import type { PlayerColor, TimeControlId } from '../../types/chess';
import { TIME_CONTROLS } from '../../lib/chess/clock';
import { useApp } from '../../lib/i18n/useTranslation';
import type { OnlineGameRoom } from '../../lib/server/onlineStore';

interface OnlineArenaPanelProps {
  activeGame: OnlineGameRoom | null;
  playerIdentity: { id: string; name: string };
  onGameJoined: (game: OnlineGameRoom) => void;
}

export const OnlineArenaPanel: React.FC<OnlineArenaPanelProps> = ({
  activeGame,
  playerIdentity,
  onGameJoined,
}) => {
  const { language, user } = useApp();
  const [timeControlId, setTimeControlId] = useState<TimeControlId>('10m');
  const [rated, setRated] = useState(false);
  const [inviteColor, setInviteColor] = useState<'w' | 'b' | 'random'>('random');
  const [joinCode, setJoinCode] = useState('');
  const [searching, setSearching] = useState(false);
  const [createdInviteCode, setCreatedInviteCode] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const pollRef = useRef<number | null>(null);

  const headers = {
    'Content-Type': 'application/json',
    'x-cb-player-id': playerIdentity.id,
    'x-cb-player-name': encodeURIComponent(playerIdentity.name),
  };

  useEffect(() => {
    return () => {
      if (pollRef.current) window.clearInterval(pollRef.current);
    };
  }, []);

  // Poll queue or invite acceptance while waiting
  useEffect(() => {
    if (!searching && !createdInviteCode) {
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
  }, [searching, createdInviteCode]);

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
    } catch {
      // ignore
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
      setErrorMsg('Failed to reach server');
    }
  };

  const handleJoinRoom = async () => {
    if (!joinCode.trim()) return;
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/online/invites/${joinCode.trim().toUpperCase()}/accept`, {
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
      setErrorMsg('Unable to join room');
    }
  };

  if (activeGame) return null;

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10192B] p-5 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-cyan-500">
            <Globe className="w-4 h-4" />
            <span>
              {language === 'bn'
                ? 'সার্ভার-যাচাইকৃত অনলাইন ১ বনাম ১'
                : 'Server-Validated Online 1v1'}
            </span>
          </div>
          <h2 className="text-lg font-bold mt-1">
            {language === 'bn' ? 'অনলাইন ম্যাচমেকিং ও প্রাইভেট রুম' : 'Online Matchmaking & Private Rooms'}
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
        <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-xs text-rose-400">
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
                onClick={() => void handleCancelQueue()}
                className="w-full py-2 rounded-lg border border-slate-600 text-xs font-semibold"
              >
                {language === 'bn' ? 'অপেক্ষা বাতিল' : 'Cancel Search'}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => void handleQuickMatch()}
              className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm"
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
                className={`py-1 rounded-md text-xs font-semibold border ${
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
            <div className="p-3 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-center space-y-1">
              <div className="text-[11px] text-slate-400">
                {language === 'bn' ? 'বন্ধুকে এই কোড দিন:' : 'Share Room Code:'}
              </div>
              <div className="text-xl font-mono font-extrabold tracking-widest text-emerald-400 select-all">
                {createdInviteCode}
              </div>
              <div className="text-[11px] text-slate-400">
                {language === 'bn' ? 'বন্ধু যোগ দিলে খেলা শুরু হবে…' : 'Waiting for opponent to join…'}
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => void handleCreateInvite()}
              className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm"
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
            maxLength={10}
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
            placeholder="A1B2C3"
            className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#10192B] text-sm font-mono uppercase"
          />
          <button
            type="button"
            disabled={!joinCode.trim()}
            onClick={() => void handleJoinRoom()}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl border border-cyan-500/40 text-cyan-500 font-bold text-sm hover:bg-cyan-500/10 disabled:opacity-40"
          >
            <Users className="w-4 h-4" />
            <span>{language === 'bn' ? 'রুমে প্রবেশ করুন' : 'Join Room'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
