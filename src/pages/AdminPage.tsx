import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Award,
  BookOpen,
  CheckCircle2,
  CreditCard,
  Gamepad2,
  Loader2,
  Puzzle,
  ScrollText,
  ShieldCheck,
  Users,
  XCircle,
} from 'lucide-react';
import { useApp } from '../lib/i18n/useTranslation';
import type { AchievementRecord, LessonLevel, LessonRecord, PuzzleDifficulty, PuzzleRecord } from '../types/chess';
import { auth } from '../lib/firebase/client';
import { formatBdtDigits, type PaymentRequestDoc } from '../lib/billing/bdPaymentHelpers';
import {
  approveBdPaymentRequest,
  rejectBdPaymentRequest,
  subscribeAllPaymentRequestsForAdmin,
} from '../lib/billing/bdPaymentFirestore';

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

  // Bangladeshi bKash & Nagad payment approvals via Firestore (works on both Web & Android APK)
  const [bdRequests, setBdRequests] = useState<PaymentRequestDoc[]>([]);
  const [bdNotes, setBdNotes] = useState<Record<string, string>>({});
  const [bdBusyId, setBdBusyId] = useState<string | null>(null);
  const [bdActionError, setBdActionError] = useState('');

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
      setError('Server overview unavailable in offline/APK mode');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadOverview();
  }, [user.id, user.role]);

  useEffect(() => {
    const fbUser = auth.currentUser;
    if (user.role !== 'admin' || !fbUser || !fbUser.emailVerified) {
      setBdRequests([]);
      return;
    }
    const unsub = subscribeAllPaymentRequestsForAdmin(
      (items) => {
        setBdRequests(items);
      },
      () => {
        setBdActionError(
          language === 'bn'
            ? 'Firestore পেমেন্ট তালিকা পড়া যায়নি। অনুগ্রহ করে অ্যাডমিন Google অ্যাকাউন্ট দিয়ে সাইন ইন করুন।'
            : 'Unable to read Firestore payment requests. Sign in with verified admin Google account.'
        );
      }
    );
    return () => unsub();
  }, [user.role, user.id, language]);

  const isAdminSession = user.role === 'admin' || Boolean(data);
  const effectiveTab: AdminTab = !data && isAdminSession ? 'billing' : tab;
  const pendingBdCount = bdRequests.filter((r) => r.status === 'pending').length;

  const handleApproveBd = async (req: PaymentRequestDoc) => {
    setBdActionError('');
    setBdBusyId(req.id);
    try {
      await approveBdPaymentRequest(req, bdNotes[req.id] || '');
    } catch (err) {
      setBdActionError(err instanceof Error ? err.message : 'Approval failed');
    } finally {
      setBdBusyId(null);
    }
  };

  const handleRejectBd = async (req: PaymentRequestDoc) => {
    setBdActionError('');
    setBdBusyId(req.id);
    try {
      await rejectBdPaymentRequest(req.id, bdNotes[req.id] || '');
    } catch (err) {
      setBdActionError(err instanceof Error ? err.message : 'Rejection failed');
    } finally {
      setBdBusyId(null);
    }
  };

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
    {
      id: 'billing',
      label:
        (language === 'bn' ? 'বিলিং ও বিকাশ/নগদ' : 'Billing & bKash/Nagad') +
        (pendingBdCount > 0 ? ` (${pendingBdCount})` : ''),
      icon: CreditCard,
    },
    { id: 'audit', label: language === 'bn' ? 'অডিট ও রিপোর্ট' : 'Audit & Reports', icon: ScrollText },
  ];

  const renderBdBillingPanel = () => (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1729] p-6 space-y-2">
        <h3 className="text-base font-bold">
          {language === 'bn'
            ? 'বিকাশ ও নগদ পেমেন্ট যাচাই (01880951223)'
            : 'bKash & Nagad Payment Verification (01880951223)'}
        </h3>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {language === 'bn'
            ? 'বিকাশ বা নগদ অ্যাপে টাকা রিসিভ নিশ্চিত হয়ে TrxID মিলিয়ে "অনুমোদন দিন" চাপলে ব্যবহারকারীর প্রিমিয়াম সাথে সাথে চালু হবে।'
            : 'Verify the received bKash or Nagad TrxID and tap Approve to activate the user subscription across Web and Android APK.'}
        </p>
        {data && (
          <p className="text-xs text-slate-500 dark:text-slate-400 pt-1">
            Server Active Paid Plans: <strong className="text-slate-900 dark:text-white">{data.stats.activeSubscriptions}</strong> · Pending BD Requests:{' '}
            <strong className="text-amber-500 tabular-nums">{pendingBdCount}</strong>
          </p>
        )}
        {bdActionError && (
          <div className="mt-2 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-500">
            {bdActionError}
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1729] divide-y divide-slate-200 dark:divide-slate-800">
        {bdRequests.length === 0 ? (
          <div className="p-6 text-sm text-slate-500">
            {language === 'bn'
              ? 'এখনো কোনো বিকাশ বা নগদ পেমেন্ট অনুরোধ আসেনি।'
              : 'No bKash or Nagad payment requests submitted yet.'}
          </div>
        ) : (
          bdRequests.map((req) => {
            const isPending = req.status === 'pending';
            const isApproved = req.status === 'approved';
            const busy = bdBusyId === req.id;
            return (
              <div key={req.id} className="p-5 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                      {req.userName} · {req.planTier.toUpperCase()} ({req.interval}) ·{' '}
                      <span className="tabular-nums text-emerald-500">
                        {formatBdtDigits(req.amountBdt, language)}
                      </span>
                      {req.couponUsed ? (
                        <span className="ml-2 inline-block px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-500 text-[11px] font-bold">
                          Coupon: {req.couponUsed}
                        </span>
                      ) : null}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-0.5">
                      {req.method === 'bkash' ? 'bKash' : 'Nagad'} · Sender: {req.senderNumber} · TrxID: {req.trxId}
                      {req.userEmail ? ` · ${req.userEmail}` : ''}
                    </div>
                  </div>
                  <div
                    className={`inline-flex items-center gap-1.5 text-xs font-extrabold ${
                      isPending
                        ? 'text-amber-500'
                        : isApproved
                        ? 'text-emerald-500'
                        : 'text-rose-500'
                    }`}
                  >
                    {isApproved ? (
                      <CheckCircle2 className="w-4 h-4" />
                    ) : !isPending ? (
                      <XCircle className="w-4 h-4" />
                    ) : null}
                    <span>{req.status.toUpperCase()}</span>
                  </div>
                </div>

                {isPending ? (
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <input
                      type="text"
                      placeholder={language === 'bn' ? 'অ্যাডমিন নোট (ঐচ্ছিক)' : 'Optional admin note'}
                      value={bdNotes[req.id] || ''}
                      onChange={(e) =>
                        setBdNotes((prev) => ({ ...prev, [req.id]: e.target.value }))
                      }
                      className="flex-1 px-3 py-2 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs"
                    />
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleApproveBd(req)}
                        className="px-4 py-2 min-h-[40px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs inline-flex items-center gap-1.5 disabled:opacity-60"
                      >
                        {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        <span>{language === 'bn' ? 'অনুমোদন দিন' : 'Approve & Activate'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleRejectBd(req)}
                        className="px-3.5 py-2 min-h-[40px] rounded-xl border border-rose-500/40 text-rose-500 font-bold text-xs hover:bg-rose-500/10 disabled:opacity-60"
                      >
                        {language === 'bn' ? 'বাতিল' : 'Reject'}
                      </button>
                    </div>
                  </div>
                ) : (
                  req.adminNote && (
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Note: {req.adminNote}
                    </div>
                  )
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );

  const visibleTabs = data ? tabs : tabs.filter((item) => item.id === 'billing');

  return (
    <div className="space-y-6">
      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-2">
        {visibleTabs.map((item) => {
          const Icon = item.icon;
          const active = effectiveTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors ${
                active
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

      {loading ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1729] p-6 text-sm text-slate-500">
          {language === 'bn' ? 'অ্যাডমিন তথ্য লোড হচ্ছে...' : 'Loading admin dashboard...'}
        </div>
      ) : !data ? (
        isAdminSession ? (
          renderBdBillingPanel()
        ) : null
      ) : (
        <>
          {effectiveTab === 'overview' && (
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

          {effectiveTab === 'lessons' && (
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

          {effectiveTab === 'puzzles' && (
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

          {effectiveTab === 'achievements' && (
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

          {effectiveTab === 'users' && (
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

          {effectiveTab === 'games' && (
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

          {effectiveTab === 'billing' && renderBdBillingPanel()}

          {effectiveTab === 'audit' && (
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
