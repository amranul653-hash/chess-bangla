import React, { useState } from 'react';
import { User } from 'lucide-react';
import { sanitizeAvatarUrl } from '../../lib/auth/userProfileHelpers';

export const GoogleGIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
    />
    <path
      fill="#FBBC05"
      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
    />
    <path
      fill="#EA4335"
      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
    />
  </svg>
);

interface UserAvatarProps {
  photoURL?: string;
  displayName: string;
  isGuest: boolean;
  sizeClass?: string;
  roundedClass?: string;
}

export const UserAvatar: React.FC<UserAvatarProps> = ({
  photoURL,
  displayName,
  isGuest,
  sizeClass = 'w-9 h-9',
  roundedClass = 'rounded-full',
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const safeUrl = sanitizeAvatarUrl(photoURL);

  if (!isGuest && safeUrl && !imgFailed) {
    return (
      <img
        src={safeUrl}
        alt={displayName}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${sizeClass} ${roundedClass} object-cover border border-emerald-500/40 shrink-0`}
      />
    );
  }

  if (!isGuest && displayName.trim()) {
    const initial = displayName.trim().charAt(0).toUpperCase();
    return (
      <div
        className={`${sizeClass} ${roundedClass} bg-emerald-500/20 border border-emerald-500/35 text-emerald-600 dark:text-emerald-300 flex items-center justify-center font-extrabold text-xs shrink-0`}
      >
        {initial}
      </div>
    );
  }

  return (
    <div
      className={`${sizeClass} ${roundedClass} bg-emerald-500/15 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0`}
    >
      <User className="w-4 h-4" />
    </div>
  );
};
