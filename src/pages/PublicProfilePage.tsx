import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Flag, Trophy, User } from 'lucide-react';
import { useApp } from '../lib/i18n/useTranslation';
import { Modal } from '../components/ui/Modal';

interface PublicProfile {
  username: string;
  displayName: string;
  bio: string;
  ratings: {
    rapid: number;
    blitz: number;
    bullet: number;
    daily: number;
  };
  createdAt: string;
}

export const PublicProfilePage: React.FC = () => {
  const { username } = useParams<{ username: string }>();
  const { language, user } = useApp();
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const [reportOpen, setReportOpen] = useState(false);
  const [category, setCategory] = useState('unsporting');
  const [reason, setReason] = useState('');
  const [reportMsg, setReportMsg] = useState('');

  useEffect(() => {
    setLoading(true);
    setNotFound(false);
    fetch(`/api/profiles/${encodeURIComponent(username || '')}`)
      .then(async (res) => {
        if (!res.ok) {
          setNotFound(true);
          return;
        }
        const data = await res.json();
        setProfile(data.profile);
      })
      .catch(() => setNotFound(true))
      .finally(() => setLoading(false));
  }, [username]);

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    setReportMsg('');
    const res = await fetch('/api/reports', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        targetType: 'user',
        targetId: username,
        category,
        reason,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setReportMsg(language === 'bn' ? 'রিপোর্ট জমা হয়েছে।' : 'Report submitted for review.');
      setReason('');
    } else {
      setReportMsg(data.error || 'Please sign in to submit a report.');
    }
  };

  if (loading) {
    return <div className="p-8 text-center text-sm text-slate-500">Loading profile...</div>;
  }

  if (notFound || !profile) {
    return (
      <div className="max-w-md mx-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1729] p-6 text-center space-y-3">
        <h2 className="text-lg font-extrabold">
          {language === 'bn' ? 'প্রোফাইল পাওয়া যায়নি' : 'Profile Not Found'}
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {language === 'bn'
            ? 'এই ব্যবহারকারীর নাম খুঁজে পাওয়া যায়নি অথবা প্রোফাইলটি প্রাইভেট।'
            : 'This username does not exist or has chosen to keep their profile private.'}
        </p>
        <Link to="/" className="inline-block px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-bold text-xs">
          {language === 'bn' ? 'হোমে ফিরুন' : 'Return Home'}
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-3xl space-y-6">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1729] p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center">
              <User className="w-7 h-7" />
            </div>
            <div>
              <h2 className="text-2xl font-extrabold">{profile.displayName}</h2>
              <div className="text-xs text-slate-500">@{profile.username}</div>
            </div>
          </div>

          {!user.isGuest && user.username !== profile.username && (
            <button
              type="button"
              onClick={() => setReportOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-500 hover:text-red-500"
            >
              <Flag className="w-3.5 h-3.5" />
              <span>{language === 'bn' ? 'রিপোর্ট করুন' : 'Report'}</span>
            </button>
          )}
        </div>

        {profile.bio && (
          <p className="text-sm text-slate-600 dark:text-slate-300">{profile.bio}</p>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
          {(['rapid', 'blitz', 'bullet', 'daily'] as const).map((mode) => (
            <div
              key={mode}
              className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50"
            >
              <div className="flex items-center gap-1.5 text-[11px] uppercase font-bold text-slate-500">
                <Trophy className="w-3.5 h-3.5 text-amber-500" />
                <span>{mode}</span>
              </div>
              <div className="mt-1 text-xl font-extrabold tabular-nums">
                {profile.ratings[mode]}
              </div>
            </div>
          ))}
        </div>
      </div>

      <Modal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        title={language === 'bn' ? 'ব্যবহারকারী রিপোর্ট করুন' : 'Report User'}
      >
        <form onSubmit={handleSubmitReport} className="space-y-3">
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs"
          >
            <option value="unsporting">Unsporting behavior</option>
            <option value="fair_play">Fair play concern</option>
            <option value="abuse">Abusive text</option>
          </select>
          <textarea
            required
            minLength={5}
            maxLength={500}
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={language === 'bn' ? 'সংক্ষেপে কারণ লিখুন...' : 'Briefly describe the issue...'}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs"
          />
          {reportMsg && <div className="text-xs text-emerald-500 font-semibold">{reportMsg}</div>}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setReportOpen(false)}
              className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold"
            >
              {language === 'bn' ? 'বন্ধ করুন' : 'Close'}
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-bold text-xs"
            >
              {language === 'bn' ? 'জমা দিন' : 'Submit Report'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
