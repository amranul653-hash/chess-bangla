import React, { useId } from 'react';
import type { PieceSymbol } from 'chess.js';
import type { PieceTheme, PlayerColor } from '../../types/chess';

interface ChessPieceSvgProps {
  type: PieceSymbol;
  color: PlayerColor;
  theme?: PieceTheme;
  className?: string;
}

export const ChessPieceSvg: React.FC<ChessPieceSvgProps> = ({
  type,
  color,
  theme = 'standard',
  className = 'w-full h-full',
}) => {
  const uid = useId().replace(/:/g, '');
  const isWhite = color === 'w';
  const isModern = theme === 'modern';

  const sphereId = `cb-sph-${uid}`;
  const bodyId = `cb-bdy-${uid}`;
  const baseId = `cb-bas-${uid}`;
  const darkWellId = `cb-wel-${uid}`;
  const shadowId = `cb-shd-${uid}`;

  const rimStroke = isWhite ? '#6D5438' : '#08090C';
  const ringSheen = isWhite ? 'rgba(255,255,255,0.78)' : 'rgba(182,190,204,0.42)';
  const ringDark = isWhite ? 'rgba(120,90,56,0.55)' : 'rgba(0,0,0,0.75)';
  const strokeW = isModern ? 1.4 : 1.1;

  return (
    <svg
      viewBox="0 0 100 100"
      className={`${className} select-none`}
      aria-hidden="true"
    >
      <defs>
        {/* 3D Spherical / Domed Highlight */}
        <radialGradient id={sphereId} cx="36%" cy="28%" r="68%">
          {isWhite ? (
            <>
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="32%" stopColor="#F5EDE0" />
              <stop offset="68%" stopColor="#D7BF9E" />
              <stop offset="100%" stopColor="#9C7F5B" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#6D7380" />
              <stop offset="28%" stopColor="#353840" />
              <stop offset="68%" stopColor="#1B1D22" />
              <stop offset="100%" stopColor="#090A0D" />
            </>
          )}
        </radialGradient>

        {/* Turned Cylindrical Lathe Shading */}
        <linearGradient id={bodyId} x1="12%" y1="10%" x2="88%" y2="85%">
          {isWhite ? (
            <>
              <stop offset="0%" stopColor="#FCF7EE" />
              <stop offset="35%" stopColor="#EBDBC2" />
              <stop offset="72%" stopColor="#C8AD87" />
              <stop offset="100%" stopColor="#9A7C57" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#4F545E" />
              <stop offset="32%" stopColor="#2A2D34" />
              <stop offset="75%" stopColor="#17191E" />
              <stop offset="100%" stopColor="#0A0B0E" />
            </>
          )}
        </linearGradient>

        {/* Circular Plinth Base Shading */}
        <linearGradient id={baseId} x1="0%" y1="0%" x2="100%" y2="12%">
          {isWhite ? (
            <>
              <stop offset="0%" stopColor="#B89B74" />
              <stop offset="28%" stopColor="#F8F1E5" />
              <stop offset="62%" stopColor="#DFCAA9" />
              <stop offset="100%" stopColor="#8E704D" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#0F1115" />
              <stop offset="30%" stopColor="#434750" />
              <stop offset="66%" stopColor="#1E2026" />
              <stop offset="100%" stopColor="#07080A" />
            </>
          )}
        </linearGradient>

        {/* Recessed Turret / Crown Interior */}
        <radialGradient id={darkWellId} cx="45%" cy="45%" r="60%">
          {isWhite ? (
            <>
              <stop offset="0%" stopColor="#7C6143" />
              <stop offset="100%" stopColor="#BA9D77" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#050608" />
              <stop offset="100%" stopColor="#262930" />
            </>
          )}
        </radialGradient>

        {/* Directional Cast Contact Shadow */}
        <radialGradient id={shadowId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="rgba(0,0,0,0.58)" />
          <stop offset="68%" stopColor="rgba(0,0,0,0.28)" />
          <stop offset="100%" stopColor="rgba(0,0,0,0)" />
        </radialGradient>
      </defs>

      {/* Soft Cast Drop Shadow on Board Square */}
      <ellipse cx="53.5" cy="80.5" rx="35" ry="15" fill={`url(#${shadowId})`} />

      {/* Shared Circular 3D Staunton Pedestal Base */}
      <g>
        {/* Lower Plinth Skirt */}
        <path
          d="M20 75 C20 84, 80 84, 80 75 L78 70 C78 78, 22 78, 22 70 Z"
          fill={`url(#${baseId})`}
          stroke={rimStroke}
          strokeWidth={strokeW}
        />
        <ellipse
          cx="50"
          cy="71"
          rx="29"
          ry="12.5"
          fill={`url(#${baseId})`}
          stroke={rimStroke}
          strokeWidth={strokeW}
        />
        {/* Upper Stepped Base Ring */}
        <ellipse
          cx="50"
          cy="66.5"
          rx="25"
          ry="10.2"
          fill={`url(#${baseId})`}
          stroke={ringDark}
          strokeWidth="1.2"
        />
        <path
          d="M27 66 C34 73, 66 73, 73 66"
          fill="none"
          stroke={ringSheen}
          strokeWidth="1.3"
        />
      </g>

      {type === 'p' && (
        <g>
          {/* Concave Tapered Stem */}
          <path
            d="M32 65 C35 58, 39 51, 39.5 45 L60.5 45 C61 51, 65 58, 68 65 C68 71, 32 71, 32 65 Z"
            fill={`url(#${bodyId})`}
            stroke={rimStroke}
            strokeWidth={strokeW}
          />
          {/* Collar Ring */}
          <ellipse
            cx="50"
            cy="46"
            rx="17"
            ry="6.8"
            fill={`url(#${baseId})`}
            stroke={rimStroke}
            strokeWidth={strokeW}
          />
          {/* Glossy 3D Spherical Head */}
          <circle
            cx="50"
            cy="33.5"
            r="16.5"
            fill={`url(#${sphereId})`}
            stroke={rimStroke}
            strokeWidth={strokeW}
          />
          <ellipse
            cx="43.5"
            cy="26.5"
            rx="5.2"
            ry="3.1"
            transform="rotate(-24 43.5 26.5)"
            fill={ringSheen}
          />
        </g>
      )}

      {type === 'r' && (
        <g>
          {/* Fluted Cylindrical Tower Column */}
          <path
            d="M31 65 L35.5 34 L64.5 34 L69 65 C69 71, 31 71, 31 65 Z"
            fill={`url(#${bodyId})`}
            stroke={rimStroke}
            strokeWidth={strokeW}
          />
          {/* Turret Rim */}
          <ellipse
            cx="50"
            cy="31"
            rx="22"
            ry="9.5"
            fill={`url(#${baseId})`}
            stroke={rimStroke}
            strokeWidth={strokeW}
          />
          {/* Recessed Parapet Well */}
          <ellipse cx="50" cy="30" rx="15" ry="6" fill={`url(#${darkWellId})`} />
          {/* 5 Sculpted 3D Battlements Around Rim */}
          <path
            d="M28 29 L28 21 C28 19, 34 18, 35 20 L35 26 L40 25 L40 19 C40 17.5, 45 17, 46 18.5 L46 24.5 L54 24.5 L54 18.5 C55 17, 60 17.5, 60 19 L60 25 L65 26 L65 20 C66 18, 72 19, 72 21 L72 29 C72 34, 64 38, 50 38 C36 38, 28 34, 28 29 Z"
            fill={`url(#${sphereId})`}
            stroke={rimStroke}
            strokeWidth={strokeW}
          />
          <ellipse cx="50" cy="27.5" rx="14.5" ry="4.8" fill={`url(#${darkWellId})`} />
        </g>
      )}

      {type === 'n' && (
        <g>
          {/* Knight Neck Collar */}
          <ellipse
            cx="50"
            cy="63"
            rx="21.5"
            ry="8.5"
            fill={`url(#${baseId})`}
            stroke={rimStroke}
            strokeWidth={strokeW}
          />
          {/* Sculpted 3/4 Horse Head & Arched Neck */}
          <path
            d="M33 63 C35 55, 40 49, 43 44 L31 46.5 C26.5 47.5, 24.5 43, 27 38 C30.5 31, 37.5 23, 45 20 L48 13.5 L53 19 C57 18, 60 14, 62 15.5 C64 17, 63 22, 62 24 C69.5 31, 72 45, 67 63 C66 68, 34 68, 33 63 Z"
            fill={`url(#${sphereId})`}
            stroke={rimStroke}
            strokeWidth={strokeW}
            strokeLinejoin="round"
          />
          {/* Mane Ridge Shading */}
          <path
            d="M58 24 C64 31, 66 44, 62 60"
            fill="none"
            stroke={ringDark}
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          {/* Brow & Cheek Specular Highlight */}
          <path
            d="M36 37 C40 30, 46 25, 53 23"
            fill="none"
            stroke={ringSheen}
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          {/* Eye & Nostril Contour */}
          <circle cx="40.5" cy="30.5" r="1.7" fill={ringDark} />
          <circle cx="29.8" cy="41.5" r="1.3" fill={ringDark} />
        </g>
      )}

      {type === 'b' && (
        <g>
          {/* Tapered Stem */}
          <path
            d="M32 65 C35 57, 38 52, 39 46 L61 46 C62 52, 65 57, 68 65 C68 70, 32 70, 32 65 Z"
            fill={`url(#${bodyId})`}
            stroke={rimStroke}
            strokeWidth={strokeW}
          />
          {/* Collar Ring */}
          <ellipse
            cx="50"
            cy="47.5"
            rx="18.5"
            ry="7.5"
            fill={`url(#${baseId})`}
            stroke={rimStroke}
            strokeWidth={strokeW}
          />
          {/* Sculpted 3D Mitre Dome */}
          <path
            d="M50 18.5 C38 24, 33 35, 36.5 46 C39 51, 61 51, 63.5 46 C67 35, 62 24, 50 18.5 Z"
            fill={`url(#${sphereId})`}
            stroke={rimStroke}
            strokeWidth={strokeW}
          />
          {/* Diagonal Mitre Cleft Notch */}
          <path
            d="M52 28 L59.5 35.5"
            stroke={ringDark}
            strokeWidth="2.8"
            strokeLinecap="round"
          />
          <ellipse
            cx="43.5"
            cy="30"
            rx="4.5"
            ry="7.5"
            transform="rotate(14 43.5 30)"
            fill={ringSheen}
          />
          {/* Apex Finial Ball */}
          <circle
            cx="50"
            cy="15.5"
            r="4.6"
            fill={`url(#${sphereId})`}
            stroke={rimStroke}
            strokeWidth={strokeW}
          />
        </g>
      )}

      {type === 'q' && (
        <g>
          {/* Fluted Royal Body */}
          <path
            d="M31.5 65 L37.5 36 L62.5 36 L68.5 65 C68.5 70, 31.5 70, 31.5 65 Z"
            fill={`url(#${bodyId})`}
            stroke={rimStroke}
            strokeWidth={strokeW}
          />
          <ellipse
            cx="50"
            cy="39.5"
            rx="17"
            ry="6.6"
            fill={`url(#${baseId})`}
            stroke={ringDark}
            strokeWidth="1.2"
          />
          {/* Elliptical Scalloped Coronet */}
          <path
            d="M27.5 28 L33 37 C37 42, 63 42, 67 37 L72.5 28 L64.5 31.5 L61 21 L55.5 28.5 L50 19 L44.5 28.5 L39 21 L35.5 31.5 Z"
            fill={`url(#${sphereId})`}
            stroke={rimStroke}
            strokeWidth={strokeW}
            strokeLinejoin="round"
          />
          {/* Inner Crown Cap & Central Orb */}
          <ellipse cx="50" cy="27.5" rx="13" ry="5.5" fill={`url(#${darkWellId})`} />
          <ellipse
            cx="50"
            cy="26"
            rx="8.5"
            ry="5"
            fill={`url(#${sphereId})`}
            stroke={rimStroke}
            strokeWidth="1"
          />
          <circle cx="50" cy="18.2" r="2.7" fill={`url(#${sphereId})`} stroke={rimStroke} strokeWidth="0.9" />
          <circle cx="39" cy="20.5" r="2.1" fill={`url(#${sphereId})`} stroke={rimStroke} strokeWidth="0.9" />
          <circle cx="61" cy="20.5" r="2.1" fill={`url(#${sphereId})`} stroke={rimStroke} strokeWidth="0.9" />
          <circle cx="27.5" cy="27.5" r="2.0" fill={`url(#${sphereId})`} stroke={rimStroke} strokeWidth="0.9" />
          <circle cx="72.5" cy="27.5" r="2.0" fill={`url(#${sphereId})`} stroke={rimStroke} strokeWidth="0.9" />
        </g>
      )}

      {type === 'k' && (
        <g>
          {/* Royal Turned Body */}
          <path
            d="M31 65 L36.5 36 L63.5 36 L69 65 C69 70, 31 70, 31 65 Z"
            fill={`url(#${bodyId})`}
            stroke={rimStroke}
            strokeWidth={strokeW}
          />
          {/* Heavy Crown Collar */}
          <ellipse
            cx="50"
            cy="37"
            rx="19.5"
            ry="7.8"
            fill={`url(#${baseId})`}
            stroke={rimStroke}
            strokeWidth={strokeW}
          />
          {/* Flared Crown Rim */}
          <path
            d="M31.5 29 C31.5 21, 68.5 21, 68.5 29 C68.5 36, 31.5 36, 31.5 29 Z"
            fill={`url(#${sphereId})`}
            stroke={rimStroke}
            strokeWidth={strokeW}
          />
          {/* Domed Crown Top */}
          <ellipse
            cx="50"
            cy="26.5"
            rx="14"
            ry="6.8"
            fill={`url(#${baseId})`}
            stroke={ringDark}
            strokeWidth="1.2"
          />
          {/* Sculpted 3D Cross Finial */}
          <path
            d="M47 9.5 H53 V14.5 H58 V20 H53 V25.5 H47 V20 H42 V14.5 H47 Z"
            fill={`url(#${sphereId})`}
            stroke={rimStroke}
            strokeWidth={strokeW}
            strokeLinejoin="round"
          />
          <rect x="48.2" y="10.8" width="2.1" height="4.5" rx="0.8" fill={ringSheen} />
        </g>
      )}
    </svg>
  );
};
