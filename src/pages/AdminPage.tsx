import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Award,
  BookOpen,
  CreditCard,
  Gamepad2,
  Puzzle,
  ScrollText,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { useApp } from '../lib/i18n/useTranslation';
import type { AchievementRecord, LessonLevel, LessonRecord, PuzzleDifficulty, PuzzleRecord } from '../types/chess';

type AdminTab = 'overview' | 'lessons' | 'puzzles' | 'achievements' | 'users' | 'games' | 'billing' | 'audit';

interface AdminOverviewData {
  stats: {
    registeredUsers: number;
    activeSubscriptions: number;
    gamesToday: number;
    lessonsCount: number;
    puzzlesCount: number;
  };
  users: Array<{
    id: string;
    username: string;
    displayName: string;
    role: string;
    isSuspended: boolean;
    plan: string;
    subscriptionStatus: string;
    createdAt: string;
  }>;
  lessons: LessonRecord[];
  puzzles: PuzzleRecord[];
  achievements: AchievementRecord[];
  games: Array<{
    id: string;
    whiteName: string;
    blackName: string;
    status: string;
    result: string;
    timeControlId: string;
    createdAt: string;
  }>;
  reports: Array<{
    id: string;
    targetType: string;
    targetId: string;
    category: string;
    reason: string;
    status: 'open' | 'reviewed' | 'dismissed';
    createdAt: string;
  }>;
  auditLogs: Array<{
    id: string;
    actorUserId: string | null;
    action: string;
    entityType: string;
    entityId: string;
    createdAt: string;
  }>;
}

export const AdminPage: React.FC = () => {
  const { language, user } = useApp();
  const [tab, setTab] = useState<AdminTab>('overview');
  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  // New puzzle form
  const [puzzleTitleBn, setPuzzleTitleBn] = useState('');
  const [puzzleTitleEn, setPuzzleTitleEn] = useState('');
  const [puzzleFen, setPuzzleFen] = useState('6k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1');
  const [puzzleSolution, setPuzzleSolution] = useState('Re8#');
  const [puzzleDifficulty, setPuzzleDifficulty] = useState<PuzzleDifficulty>('beginner');
  const [puzzleMsg, setPuzzleMsg] = useState('');

  // New lesson form
  const [lessonTitleBn, setLessonTitleBn] = useState('');
  const [lessonTitleEn, setLessonTitleEn] = useState('');
  const [lessonSummaryBn, setLessonSummaryBn] = useState('');
  const [lessonSummaryEn, setLessonSummaryEn] = useState('');
  const [lessonLevel, setLessonLevel] = useState<LessonLevel>('beginner');
  const [lessonMsg, setLessonMsg] = useState('');

  const loadOverview = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/admin/overview');
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Admin access required');
        setData(null);
      } else {
        setData(json);
      }
    } catch {
      setError('Failed to connect to admin endpoint');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadOverview();
  }, [user.id, user.role]);

  if (user.role !== 'admin' && !loading && !data) {
    return (
      <div className="max-w-lg mx-auto py-8">
        <div className="rounded-2xl border border-amber-500/40 bg-white dark:bg-[#0E1729] p-6 text-center space-y-3">
          <AlertTriangle className="w-8 h-8 text-amber-500 mx-auto" />
          <h2 className="text-lg font-extrabold">
            {language === 'bn' ? 'অ্যাডমিন অনুমতি প্রয়োজন' : 'Admin Authorization Required'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {error ||
              (language === 'bn'
                ? 'এই প্যানেলটি শুধুমাত্র অনুমোদিত অ্যাডমিন অ্যাকাউন্টের জন্য সংরক্ষিত।'
                : 'This panel is restricted to authorized admin accounts (first registered user or ADMIN_EMAILS).')}
          </p>
          <Link
            to="/login?next=/admin"
            className="inline-block px-5 py-2 rounded-xl bg-emerald-500 text-slate-950 font-bold text-xs"
          >
            {language === 'bn' ? 'লগইন করুন' : 'Sign In'}
          </Link>
        </div>
      </div>
    );
  }

  const handleToggleLessonPublish = async (id: string) => {
    const res = await fetch(`/api/admin/lessons/${id}/toggle-publish`, { method: 'POST' });
    if (res.ok) await loadOverview();
  };

  const handleCreateLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    setLessonMsg('');
    const res = await fetch('/api/admin/lessons', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        titleBn: lessonTitleBn,
        titleEn: lessonTitleEn,
        summaryBn: lessonSummaryBn,
        summaryEn: lessonSummaryEn,
        level: lessonLevel,
      }),
    });
    const json = await res.json();
    if (res.ok) {
      setLessonTitleBn('');
      setLessonTitleEn('');
      setLessonSummaryBn('');
      setLessonSummaryEn('');
      setLessonMsg('Lesson published.');
      await loadOverview();
    } else {
      setLessonMsg(json.error || 'Failed to create lesson');
    }
  };

  const handleCreatePuzzle = async (e: React.FormEvent) => {
    e.preventDefault();
    setPuzzleMsg('');
    const sol = puzzleSolution
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const res = await fetch('/api/admin/puzzles', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        titleBn: puzzleTitleBn,
        titleEn: puzzleTitleEn,
        fen: puzzleFen,
        solution: sol,
        theme: 'Mate in One',
        difficulty: puzzleDifficulty,
      }),
    });
    const json = await res.json();
    if (res.ok) {
      setPuzzleTitleBn('');
      setPuzzleTitleEn('');
      setPuzzleMsg('Puzzle validated with chess.js and added.');
      await loadOverview();
    } else {
      setPuzzleMsg(json.error || 'Invalid puzzle');
    }
  };

  const handleToggleSuspend = async (id: string) => {
    const res = await fetch(`/api/admin/users/${id}/toggle-suspend`, { method: 'POST' });
    if (res.ok) await loadOverview();
  };

  const handleReportStatus = async (id: string, status: 'reviewed' | 'dismissed') => {
    const res = await fetch(`/api/admin/reports/${id}/status`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    if (res.ok) await loadOverview();
  };

  const tabs: { id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'overview', label: language === 'bn' ? 'সারসংক্ষেপ' : 'Overview', icon: ShieldCheck },
    { id: 'lessons', label: language === 'bn' ? 'পাঠ' : 'Lessons', icon: BookOpen },
    { id: 'puzzles', label: language === 'bn' ? 'পাজল' : 'Puzzles', icon: Puzzle },
    { id: 'achievements', label: language === 'bn' ? 'অর্জন' : 'Achievements', icon: Award },
    { id: 'users', label: language === 'bn' ? 'ব্যবহারকারী' : 'Users', icon: Users },
    { id: 'games', label: language === 'bn' ? 'খেলা' : 'Games', icon: Gamepad2 },
    { id: 'billing', label: language === 'bn' ? 'বিলিং' : 'Billing', icon: CreditCard },
    { id: 'audit', label: language === 'bn' ? 'অডিট ও রিপোর্ট' : 'Audit & Reports', icon: ScrollText },
  ];

  return (
    <div className="space-y-6">
      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-2">
        {tabs.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors ${
                tab === item.id
                  ? 'border-emerald-500 bg-emerald-500/15 text-emerald-500'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1729] text-slate-600 dark:text-slate-300'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {loading || !data ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1729] p-6 text-sm text-slate-500">
          {language === 'bn' ? 'অ্যাডমিন তথ্য লোড হচ্ছে...' : 'Loading admin dashboard...'}
        </div>
      ) : (
        <>
          {tab === 'overview' && (
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
              {[
                { label: 'Registered Users', val: data.stats.registeredUsers },
                { label: 'Active Paid Plans', val: data.stats.activeSubscriptions },
                { label: 'Online Rooms', val: data.stats.gamesToday },
                { label: 'Lessons', val: data.stats.lessonsCount },
                { label: 'Puzzles', val: data.stats.puzzlesCount },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1729] p-4"
                >
                  <div className="text-xs text-slate-500 dark:text-slate-400">{stat.label}</div>
                  <div className="mt-1 text-2xl font-extrabold tabular-nums">{stat.val}</div>
                </div>
              ))}
            </div>
          )}

          {tab === 'lessons' && (
            <div className="space-y-5">
              <form
                onSubmit={handleCreateLesson}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1729] p-5 grid grid-cols-1 sm:grid-cols-2 gap-3"
              >
                <div className="sm:col-span-2 text-sm font-bold">Create New Lesson</div>
                <input
                  required
                  placeholder="Title (Bangla)"
                  value={lessonTitleBn}
                  onChange={(e) => setLessonTitleBn(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs"
                />
                <input
                  required
                  placeholder="Title (English)"
                  value={lessonTitleEn}
                  onChange={(e) => setLessonTitleEn(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs"
                />
                <input
                  required
                  placeholder="Summary (Bangla)"
                  value={lessonSummaryBn}
                  onChange={(e) => setLessonSummaryBn(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs"
                />
                <input
                  required
                  placeholder="Summary (English)"
                  value={lessonSummaryEn}
                  onChange={(e) => setLessonSummaryEn(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs"
                />
                <select
                  value={lessonLevel}
                  onChange={(e) => setLessonLevel(e.target.value as LessonLevel)}
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs"
                >
                  <option value="new_to_chess">New to Chess</option>
                  <option value="beginner">Beginner</option>
                  <option value="intermediate">Intermediate</option>
                  <option value="advanced">Advanced</option>
                </select>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-bold text-xs"
                >
                  Add Lesson
                </button>
                {lessonMsg && <div className="sm:col-span-2 text-xs text-emerald-500">{lessonMsg}</div>}
              </form>

              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1729] divide-y divide-slate-200 dark:divide-slate-800">
                {data.lessons.map((l) => (
                  <div key={l.id} className="p-4 flex items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-bold">{l.titleBn} · {l.titleEn}</div>
                      <div className="text-xs text-slate-500">{l.level} · {l.isPremium ? 'Premium' : 'Free'}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleLessonPublish(l.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                        l.isPublished
                          ? 'bg-emerald-500/15 text-emerald-500'
                          : 'bg-slate-200 dark:bg-slate-800 text-slate-400'
                      }`}
                    >
                      {l.isPublished ? 'Published' : 'Unpublished'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'puzzles' && (
            <div className="space-y-5">
              <form
                onSubmit={handleCreatePuzzle}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1729] p-5 grid grid-cols-1 sm:grid-cols-2 gap-3"
              >
                <div className="sm:col-span-2 text-sm font-bold">
                  Add Verified Puzzle (Validated with chess.js)
                </div>
                <input
                  required
                  placeholder="Title (Bangla)"
                  value={puzzleTitleBn}
                  onChange={(e) => setPuzzleTitleBn(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs"
                />
                <input
                  required
                  placeholder="Title (English)"
                  value={puzzleTitleEn}
                  onChange={(e) => setPuzzleTitleEn(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs"
                />
                <input
                  required
                  placeholder="FEN"
                  value={puzzleFen}
                  onChange={(e) => setPuzzleFen(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-mono"
                />
                <input
                  required
                  placeholder="Solution SANs (comma-separated)"
                  value={puzzleSolution}
                  onChange={(e) => setPuzzleSolution(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-mono"
                />
                <select
                  value={puzzleDifficulty}
                  onChange={(e) => setPuzzleDifficulty(e.target.value as PuzzleDifficulty)}
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs"
                >
                  <option value="beginner">Beginner</option>
                  <option value="intermediate">Intermediate</option>
                  <option value="advanced">Advanced</option>
                </select>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-bold text-xs"
                >
                  Validate &amp; Create Puzzle
                </button>
                {puzzleMsg && <div className="sm:col-span-2 text-xs text-emerald-500">{puzzleMsg}</div>}
              </form>

              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1729] divide-y divide-slate-200 dark:divide-slate-800">
                {data.puzzles.map((p) => (
                  <div key={p.id} className="p-4 flex items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-bold">{p.titleBn} · {p.titleEn}</div>
                      <div className="text-xs text-slate-500 font-mono">
                        {p.theme} · {p.difficulty} · {p.solution.join(' ')}
                      </div>
                    </div>
                    <span className="text-xs font-semibold text-emerald-500">
                      {p.isPublished ? 'Published' : 'Draft'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'achievements' && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1729] divide-y divide-slate-200 dark:divide-slate-800">
              {data.achievements.map((a) => (
                <div key={a.code} className="p-4 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-bold">{a.titleBn} · {a.titleEn}</div>
                    <div className="text-xs text-slate-500">{a.descriptionEn}</div>
                  </div>
                  <span className="text-xs font-bold text-amber-500 tabular-nums">+{a.xpReward} XP</span>
                </div>
              ))}
            </div>
          )}

          {tab === 'users' && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1729] divide-y divide-slate-200 dark:divide-slate-800">
              {data.users.map((u) => (
                <div key={u.id} className="p-4 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-bold">
                      {u.displayName} (@{u.username})
                    </div>
                    <div className="text-xs text-slate-500">
                      {u.role.toUpperCase()} · {u.plan.toUpperCase()} · {u.isSuspended ? 'SUSPENDED' : 'Active'}
                    </div>
                  </div>
                  {u.id !== user.id && (
                    <button
                      type="button"
                      onClick={() => handleToggleSuspend(u.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                        u.isSuspended
                          ? 'bg-emerald-500/15 text-emerald-500'
                          : 'bg-red-500/15 text-red-500'
                      }`}
                    >
                      {u.isSuspended ? 'Unsuspend' : 'Suspend'}
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {tab === 'games' && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1729] divide-y divide-slate-200 dark:divide-slate-800">
              {data.games.length === 0 ? (
                <div className="p-6 text-sm text-slate-500">No online games created in this session yet.</div>
              ) : (
                data.games.map((g) => (
                  <div key={g.id} className="p-4 flex items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-bold">
                        {g.whiteName} vs {g.blackName}
                      </div>
                      <div className="text-xs text-slate-500">
                        {g.timeControlId} · {g.status} · Result: {g.result}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'billing' && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1729] p-6 space-y-2">
              <h3 className="text-base font-bold">Billing Overview</h3>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Active Paid Plans: <strong className="text-slate-900 dark:text-white">{data.stats.activeSubscriptions}</strong>
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Subscription status changes are synchronized exclusively via verified Stripe webhooks (`/api/billing/webhook`).
              </p>
            </div>
          )}

          {tab === 'audit' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1729] p-5 space-y-3">
                <h3 className="text-sm font-bold">User &amp; Game Reports</h3>
                {data.reports.length === 0 ? (
                  <p className="text-xs text-slate-500">No open reports.</p>
                ) : (
                  <div className="space-y-2.5">
                    {data.reports.map((r) => (
                      <div key={r.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                        <div className="text-xs font-bold">
                          [{r.status.toUpperCase()}] {r.targetType} · {r.category}
                        </div>
                        <p className="text-xs text-slate-500">{r.reason}</p>
                        {r.status === 'open' && (
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => handleReportStatus(r.id, 'reviewed')}
                              className="px-2.5 py-1 rounded bg-emerald-500/15 text-emerald-500 text-[11px] font-bold"
                            >
                              Mark Reviewed
                            </button>
                            <button
                              type="button"
                              onClick={() => handleReportStatus(r.id, 'dismissed')}
                              className="px-2.5 py-1 rounded bg-slate-200 dark:bg-slate-800 text-xs font-bold"
                            >
                              Dismiss
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1729] p-5 space-y-3">
                <h3 className="text-sm font-bold">Admin &amp; Security Audit Log</h3>
                {data.auditLogs.length === 0 ? (
                  <p className="text-xs text-slate-500">No audit entries yet.</p>
                ) : (
                  <div className="space-y-2 max-h-96 overflow-y-auto">
                    {data.auditLogs.map((log) => (
                      <div key={log.id} className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/60 text-xs">
                        <span className="font-bold text-emerald-500">{log.action}</span> ·{' '}
                        <span className="text-slate-500">{log.entityType}</span> ·{' '}
                        <span className="text-slate-400">{new Date(log.createdAt).toLocaleString()}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
