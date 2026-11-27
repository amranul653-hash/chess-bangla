import React, { useId } from 'react';

interface BrandMarkProps {
  size?: number;
  className?: string;
}

export const BrandMark: React.FC<BrandMarkProps> = ({ size = 36, className = '' }) => {
  const uid = useId().replace(/:/g, '');
  const shieldGradId = `cbShieldGrad-${uid}`;
  const goldGradId = `cbGoldGrad-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <linearGradient id={shieldGradId} x1="8" y1="4" x2="56" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#10B981" />
          <stop offset="100%" stopColor="#059669" />
        </linearGradient>
        <linearGradient id={goldGradId} x1="20" y1="12" x2="44" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FBBF24" />
          <stop offset="100%" stopColor="#D97706" />
        </linearGradient>
      </defs>
      <path
        d="M32 5L54 14V31C54 45 44.5 55 32 59C19.5 55 10 45 10 31V14L32 5Z"
        fill="#0F1C33"
        stroke={`url(#${shieldGradId})`}
        strokeWidth="3"
      />
      <path d="M21 24L25.5 15.5L32 20L38.5 15.5L43 24H21Z" fill={`url(#${goldGradId})`} />
      <rect x="20.5" y="25.5" width="23" height="3" rx="1.5" fill={`url(#${goldGradId})`} />
      <text
        x="32"
        y="46"
        textAnchor="middle"
        fill="#F8FAFC"
        fontFamily="Plus Jakarta Sans, system-ui, sans-serif"
        fontWeight="800"
        fontSize="16"
        letterSpacing="-0.5"
      >
        CB
      </text>
    </svg>
  );
};
