import React from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../lib/i18n/useTranslation';

interface LegalDocProps {
  type: 'privacy' | 'terms' | 'refund' | 'guidelines';
}

export const LegalPage: React.FC<LegalDocProps> = ({ type }) => {
  const { language } = useApp();

  const docs = {
    privacy: {
      titleBn: 'গোপনীয়তা নীতি (Privacy Policy)',
      titleEn: 'Privacy Policy',
      sectionsBn: [
        'অতিথি মোডে আপনার খেলা, সেটিংস ও পাঠের অগ্রগতি কেবল আপনার ব্রাউজারের localStorage-এ সংরক্ষিত থাকে।',
        'অ্যাকাউন্ট তৈরি করলে নাম, ইউজারনেম, ইমেইল ও খেলার রেটিং নিরাপদ সার্ভার ও ডেটাবেসে সংরক্ষিত হয়; প্রাইভেট প্রোফাইল বেছে নিলে অন্য কেউ আপনার প্রোফাইল দেখতে পারবে না।',
        'অফলাইন ল্যান ১ বনাম ১ মোডে কোনো কেন্দ্রীয় সার্ভারে খেলার চাল পাঠানো হয় না—সংযোগটি সরাসরি দুটি ডিভাইসের মধ্যে সীমাবদ্ধ থাকে।',
      ],
      sectionsEn: [
        'In guest mode, your local games, settings, and lesson progress stay strictly in your browser localStorage.',
        'When you create an account, your display name, username, email, and ratings are protected; sensitive fields such as email and billing status are never exposed on public profile pages.',
        'Offline LAN 1v1 matches communicate directly over local peer-to-peer WebRTC DataChannels without routing game moves through external telemetry.',
      ],
    },
    terms: {
      titleBn: 'ব্যবহারের শর্তাবলি (Terms of Service)',
      titleEn: 'Terms of Service',
      sectionsBn: [
        'Chess বাংলা একটি মূল শিক্ষামূলক দাবা প্ল্যাটফর্ম। অনলাইন বা ল্যান খেলায় ন্যায্য খেলার নীতি (Fair Play) মেনে চলুন।',
        'অনলাইন রেটেড ম্যাচে বহিরাগত ইঞ্জিন সহায়তা গ্রহণ করা নিষিদ্ধ এবং তা অ্যাকাউন্ট স্থগিতের কারণ হতে পারে।',
        'প্ল্যাটফর্মের সমস্ত বাংলা ও ইংরেজি পাঠ এবং পাজল শিক্ষামূলক ব্যবহারের জন্য উন্মুক্ত।',
      ],
      sectionsEn: [
        'Chess বাংলা is an original bilingual chess learning platform. Players agree to uphold fair play across all online matches.',
        'Using external chess engines during live online rated or unrated matches against other players is prohibited.',
        'All lessons, puzzles, and interactive tools are provided for personal learning and practice.',
      ],
    },
    refund: {
      titleBn: 'মূল্যফেরত নীতি (Refund Policy)',
      titleEn: 'Refund Policy',
      sectionsBn: [
        'পেমেন্ট সক্রিয় থাকলে যেকোনো সময় Billing Portal থেকে পরবর্তী বিলিং চক্রের আগে সাবস্ক্রিপশন বাতিল করা যাবে।',
        'দ্বৈত বা ভুল চার্জ হলে ৭ দিনের মধ্যে সহায়তা অনুরোধ করলে যাচাই সাপেক্ষে পূর্ণ অর্থ ফেরত দেওয়া হবে।',
      ],
      sectionsEn: [
        'Active subscriptions can be canceled anytime via the Stripe Customer Billing Portal before the next renewal date.',
        'Duplicate charges or accidental renewals reported within 7 days are eligible for review and refund.',
      ],
    },
    guidelines: {
      titleBn: 'কমিউনিটি নির্দেশিকা (Community Guidelines)',
      titleEn: 'Community Guidelines',
      sectionsBn: [
        'সকল খেলোয়াড়ের প্রতি সম্মানজনক আচরণ বজায় রাখুন।',
        'ইচ্ছাকৃতভাবে সময় নষ্ট করা বা অশালীন প্রোফাইল তথ্য ব্যবহার করা যাবে না।',
        'যেকোনো অনিয়ম দেখলে প্রোফাইল থেকে নিরাপদ রিপোর্ট টুল ব্যবহার করুন।',
      ],
      sectionsEn: [
        'Treat every opponent respectfully in usernames, bios, and matches.',
        'Intentional stalling, harassment, or automated engine abuse in multiplayer rooms is not permitted.',
        'Use the built-in Report tool on public profiles if you encounter fair-play or safety concerns.',
      ],
    },
  };

  const doc = docs[type];
  const sections = language === 'bn' ? doc.sectionsBn : doc.sectionsEn;

  return (
    <div className="max-w-3xl">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1729] p-6 sm:p-8 space-y-5">
        <h2 className="text-2xl font-extrabold text-slate-900 dark:text-white">
          {language === 'bn' ? doc.titleBn : doc.titleEn}
        </h2>
        <div className="space-y-4">
          {sections.map((para, i) => (
            <p key={i} className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {para}
            </p>
          ))}
        </div>
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500">
          Chess বাংলা • Created by Amranul Hoque Rana
        </div>
      </div>
    </div>
  );
};

export const NotFoundPage: React.FC = () => {
  const { language } = useApp();
  return (
    <div className="max-w-md mx-auto py-12 text-center space-y-4">
      <div className="text-5xl font-extrabold text-emerald-500">404</div>
      <h2 className="text-xl font-bold">
        {language === 'bn' ? 'পৃষ্ঠাটি খুঁজে পাওয়া যায়নি' : 'Page Not Found'}
      </h2>
      <p className="text-sm text-slate-500 dark:text-slate-400">
        {language === 'bn'
          ? 'আপনি যে লিংকটি খুঁজছেন তা এই মুহূর্তে পাওয়া যাচ্ছে না।'
          : 'The page you requested could not be found.'}
      </p>
      <Link
        to="/"
        className="inline-block px-5 py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-bold text-sm"
      >
        {language === 'bn' ? 'ড্যাশবোর্ডে ফিরুন' : 'Back to Dashboard'}
      </Link>
    </div>
  );
};
