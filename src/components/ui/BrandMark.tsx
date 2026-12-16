import React from 'react';

interface BrandMarkProps {
  size?: number;
  className?: string;
}

export const BrandMark: React.FC<BrandMarkProps> = ({ size = 36, className = '' }) => {
  return (
    <img
      src={`${import.meta.env.BASE_URL}app-icon.png`}
      alt=""
      aria-hidden="true"
      width={size}
      height={size}
      draggable={false}
      className={`block object-contain rounded-[22%] shrink-0 ring-1 ring-amber-400/25 shadow-[0_4px_14px_rgba(0,0,0,0.45)] select-none ${className}`}
    />
  );
};
