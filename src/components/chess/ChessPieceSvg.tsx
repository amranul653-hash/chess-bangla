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
  const isWood = theme === 'wood';
  const isOutline = theme === 'outline';

  const sphereId = `cb-sph-${uid}`;
  const bodyId = `cb-bdy-${uid}`;
  const baseId = `cb-bas-${uid}`;
  const darkWellId = `cb-wel-${uid}`;
  const castShadowId = `cb-csh-${uid}`;
  const contactShadowId = `cb-ao-${uid}`;

  // Crisp silhouette edge separation against both light & dark squares
  const rimStroke = isOutline
    ? isWhite
      ? '#1E1D1B'
      : '#E5E3DF'
    : isWood
    ? isWhite
      ? '#5C3718'
      : '#160B04'
    : isWhite
    ? '#4C351D'
    : '#050608';
  const outerHaloStroke = isWhite ? 'rgba(42,24,10,0.22)' : 'rgba(226,232,240,0.16)';
  const ringSheen = isOutline
    ? isWhite
      ? 'rgba(30,29,27,0.45)'
      : 'rgba(255,255,255,0.45)'
    : isWhite
    ? 'rgba(255,255,255,0.95)'
    : 'rgba(216,224,238,0.42)';
  const ringSpecular = isOutline
    ? 'rgba(255,255,255,0.22)'
    : isWhite
    ? 'rgba(255,255,255,0.98)'
    : 'rgba(235,241,252,0.52)';
  const ringDark = isOutline
    ? isWhite
      ? '#2C2A27'
      : '#CFCBC3'
    : isWhite
    ? 'rgba(94,64,32,0.72)'
    : 'rgba(0,0,0,0.9)';
  const strokeW = isOutline ? 2.15 : isModern ? 1.45 : 1.25;

  return (
    <svg
      viewBox="0 0 100 100"
      className={`${className} select-none overflow-visible`}
      aria-hidden="true"
    >
      <defs>
        {/* 3D Overhead-Left Spherical / Domed Highlight */}
        <radialGradient id={sphereId} cx="32%" cy="24%" r="72%">
          {isOutline ? (
            isWhite ? (
              <>
                <stop offset="0%" stopColor="#FAF8F4" />
                <stop offset="100%" stopColor="#ECE9E2" />
              </>
            ) : (
              <>
                <stop offset="0%" stopColor="#262522" />
                <stop offset="100%" stopColor="#1A1917" />
              </>
            )
          ) : isWood ? (
            isWhite ? (
              <>
                <stop offset="0%" stopColor="#FFF5DF" />
                <stop offset="35%" stopColor="#E9C790" />
                <stop offset="78%" stopColor="#C89B5B" />
                <stop offset="100%" stopColor="#9C6F38" />
              </>
            ) : (
              <>
                <stop offset="0%" stopColor="#85512D" />
                <stop offset="35%" stopColor="#5E351A" />
                <stop offset="78%" stopColor="#3B1E0C" />
                <stop offset="100%" stopColor="#220F05" />
              </>
            )
          ) : isWhite ? (
            <>
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="22%" stopColor="#FFFDF7" />
              <stop offset="52%" stopColor="#F6E9D2" />
              <stop offset="80%" stopColor="#DFC69F" />
              <stop offset="100%" stopColor="#B39164" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#525763" />
              <stop offset="24%" stopColor="#323640" />
              <stop offset="58%" stopColor="#1B1D23" />
              <stop offset="86%" stopColor="#0E1014" />
              <stop offset="100%" stopColor="#050608" />
            </>
          )}
        </radialGradient>

        {/* Turned Cylindrical Lathe Shading (lit from upper-left) */}
        <linearGradient id={bodyId} x1="10%" y1="8%" x2="90%" y2="88%">
          {isOutline ? (
            isWhite ? (
              <>
                <stop offset="0%" stopColor="#FAF8F4" />
                <stop offset="100%" stopColor="#E6E2DA" />
              </>
            ) : (
              <>
                <stop offset="0%" stopColor="#2A2926" />
                <stop offset="100%" stopColor="#1B1A18" />
              </>
            )
          ) : isWood ? (
            isWhite ? (
              <>
                <stop offset="0%" stopColor="#FCECD0" />
                <stop offset="45%" stopColor="#DCAC70" />
                <stop offset="100%" stopColor="#9C6D38" />
              </>
            ) : (
              <>
                <stop offset="0%" stopColor="#7C4B28" />
                <stop offset="45%" stopColor="#4F2B14" />
                <stop offset="100%" stopColor="#241005" />
              </>
            )
          ) : isWhite ? (
            <>
              <stop offset="0%" stopColor="#FFFDF9" />
              <stop offset="26%" stopColor="#F9EFE0" />
              <stop offset="58%" stopColor="#E6D0AC" />
              <stop offset="84%" stopColor="#C9AA7E" />
              <stop offset="100%" stopColor="#9E7C51" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#464B56" />
              <stop offset="24%" stopColor="#2A2D35" />
              <stop offset="58%" stopColor="#17191F" />
              <stop offset="88%" stopColor="#0D0E12" />
              <stop offset="100%" stopColor="#050608" />
            </>
          )}
        </linearGradient>

        {/* Circular Plinth Base Shading */}
        <linearGradient id={baseId} x1="0%" y1="0%" x2="100%" y2="10%">
          {isOutline ? (
            isWhite ? (
              <>
                <stop offset="0%" stopColor="#E6E2DA" />
                <stop offset="100%" stopColor="#F5F2EB" />
              </>
            ) : (
              <>
                <stop offset="0%" stopColor="#1B1A18" />
                <stop offset="100%" stopColor="#2A2926" />
              </>
            )
          ) : isWood ? (
            isWhite ? (
              <>
                <stop offset="0%" stopColor="#B8874E" />
                <stop offset="35%" stopColor="#F5D9A6" />
                <stop offset="100%" stopColor="#8E5F2D" />
              </>
            ) : (
              <>
                <stop offset="0%" stopColor="#2D1508" />
                <stop offset="35%" stopColor="#774725" />
                <stop offset="100%" stopColor="#1D0C04" />
              </>
            )
          ) : isWhite ? (
            <>
              <stop offset="0%" stopColor="#C5A67B" />
              <stop offset="26%" stopColor="#FFFDF7" />
              <stop offset="55%" stopColor="#EFE0C6" />
              <stop offset="84%" stopColor="#C4A478" />
              <stop offset="100%" stopColor="#8E6E46" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#14161B" />
              <stop offset="26%" stopColor="#454A55" />
              <stop offset="54%" stopColor="#23262E" />
              <stop offset="84%" stopColor="#111318" />
              <stop offset="100%" stopColor="#050608" />
            </>
          )}
        </linearGradient>

        {/* Recessed Turret / Crown Interior */}
        <radialGradient id={darkWellId} cx="42%" cy="42%" r="62%">
          {isWhite ? (
            <>
              <stop offset="0%" stopColor="#6B4D2F" />
              <stop offset="100%" stopColor="#B8986E" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#020304" />
              <stop offset="100%" stopColor="#1F222A" />
            </>
          )}
        </radialGradient>

        {/* Strong Overhead-Left Directional Cast Shadow (projects bottom-right) */}
        <radialGradient id={castShadowId} cx="45%" cy="48%" r="54%">
          <stop offset="0%" stopColor="rgba(0,0,0,0.72)" />
          <stop offset="55%" stopColor="rgba(0,0,0,0.42)" />
          <stop offset="82%" stopColor="rgba(0,0,0,0.16)" />
          <stop offset="100%" stopColor="rgba(0,0,0,0)" />
        </radialGradient>

        {/* Tight Ambient Occlusion Contact Shadow Directly Under Pedestal */}
        <radialGradient id={contactShadowId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="rgba(0,0,0,0.9)" />
          <stop offset="68%" stopColor="rgba(0,0,0,0.58)" />
          <stop offset="100%" stopColor="rgba(0,0,0,0)" />
        </radialGradient>
      </defs>

      {/* Directional Cast Shadow Angled Bottom-Right from Overhead-Left Light */}
      <ellipse
        cx="59.5"
        cy="82"
        rx="38"
        ry="13.5"
        transform="rotate(11 59.5 82)"
        fill={`url(#${castShadowId})`}
      />
      {/* Upper Body Directional Shadow Projection */}
      <ellipse
        cx="61"
        cy="75"
        rx="24"
        ry="9.5"
        transform="rotate(14 61 75)"
        fill={`url(#${castShadowId})`}
        opacity="0.65"
      />
      {/* Tight Contact AO Under Base */}
      <ellipse cx="50" cy="79" rx="30" ry="11" fill={`url(#${contactShadowId})`} />

      {/* Shared Circular 3D Staunton Pedestal Base */}
      <g>
        {/* Subtle Rim Separation Halo */}
        <ellipse
          cx="50"
          cy="73.5"
          rx="30.5"
          ry="13"
          fill="none"
          stroke={outerHaloStroke}
          strokeWidth="1.5"
        />
        {/* Lower Plinth Skirt */}
        <path
          d="M19.5 75 C19.5 84.5, 80.5 84.5, 80.5 75 L78.5 70 C78.5 78.5, 21.5 78.5, 21.5 70 Z"
          fill={`url(#${baseId})`}
          stroke={rimStroke}
          strokeWidth={strokeW}
        />
        <ellipse
          cx="50"
          cy="71"
          rx="29.5"
          ry="12.6"
          fill={`url(#${baseId})`}
          stroke={rimStroke}
          strokeWidth={strokeW}
        />
        {/* Upper Stepped Base Ring */}
        <ellipse
          cx="50"
          cy="66.3"
          rx="25.2"
          ry="10.2"
          fill={`url(#${baseId})`}
          stroke={ringDark}
          strokeWidth="1.3"
        />
        <path
          d="M25.5 67.5 C34 74.2, 66 74.2, 74.5 67.5"
          fill="none"
          stroke={ringSheen}
          strokeWidth="1.4"
          strokeLinecap="round"
        />
        <path
          d="M23 73.5 C32 80.2, 54 81, 66 77.5"
          fill="none"
          stroke={ringSheen}
          strokeWidth="1.15"
          strokeLinecap="round"
          opacity="0.72"
        />
      </g>

      {type === 'p' && (
        <g>
          {/* Concave Tapered Stem */}
          <path
            d="M31.5 65 C35 58, 39 51, 39.5 45 L60.5 45 C61 51, 65 58, 68.5 65 C68.5 71, 31.5 71, 31.5 65 Z"
            fill={`url(#${bodyId})`}
            stroke={rimStroke}
            strokeWidth={strokeW}
          />
          {/* Left Stem Specular Streak */}
          <path
            d="M36.5 63.5 C39 57, 41.5 51, 42 46.5"
            fill="none"
            stroke={ringSheen}
            strokeWidth="1.6"
            strokeLinecap="round"
            opacity="0.7"
          />
          {/* Collar Ring */}
          <ellipse
            cx="50"
            cy="46"
            rx="17.5"
            ry="6.8"
            fill={`url(#${baseId})`}
            stroke={rimStroke}
            strokeWidth={strokeW}
          />
          <path
            d="M34 45.5 C38 49.5, 55 50.5, 64 47"
            fill="none"
            stroke={ringSheen}
            strokeWidth="1.2"
            strokeLinecap="round"
          />
          {/* Glossy 3D Spherical Head */}
          <circle
            cx="50"
            cy="33.2"
            r="16.8"
            fill={`url(#${sphereId})`}
            stroke={rimStroke}
            strokeWidth={strokeW}
          />
          {/* Crisp Overhead Specular Glint */}
          <ellipse
            cx="42.5"
            cy="25.5"
            rx="5.6"
            ry="3.2"
            transform="rotate(-28 42.5 25.5)"
            fill={ringSpecular}
          />
          <circle cx="38.2" cy="31" r="1.5" fill={ringSpecular} opacity="0.65" />
        </g>
      )}

      {type === 'r' && (
        <g>
          {/* Fluted Cylindrical Tower Column */}
          <path
            d="M30.5 65 L35.2 34 L64.8 34 L69.5 65 C69.5 71, 30.5 71, 30.5 65 Z"
            fill={`url(#${bodyId})`}
            stroke={rimStroke}
            strokeWidth={strokeW}
          />
          <path
            d="M36 63.5 L39 36.5"
            fill="none"
            stroke={ringSheen}
            strokeWidth="1.6"
            strokeLinecap="round"
            opacity="0.65"
          />
          {/* Turret Rim */}
          <ellipse
            cx="50"
            cy="31"
            rx="22.4"
            ry="9.6"
            fill={`url(#${baseId})`}
            stroke={rimStroke}
            strokeWidth={strokeW}
          />
          {/* Recessed Parapet Well */}
          <ellipse cx="50" cy="30" rx="15" ry="6" fill={`url(#${darkWellId})`} />
          {/* 5 Sculpted 3D Battlements Around Rim */}
          <path
            d="M27.8 29 L27.8 20.5 C27.8 18.5, 34 17.5, 35.2 19.5 L35.2 25.5 L40 24.5 L40 18.5 C40 17, 45 16.5, 46 18 L46 24 L54 24 L54 18 C55 16.5, 60 17, 60 18.5 L60 24.5 L64.8 25.5 L64.8 19.5 C66 17.5, 72.2 18.5, 72.2 20.5 L72.2 29 C72.2 34.2, 64 38.2, 50 38.2 C36 38.2, 27.8 34.2, 27.8 29 Z"
            fill={`url(#${sphereId})`}
            stroke={rimStroke}
            strokeWidth={strokeW}
          />
          <ellipse cx="50" cy="27.5" rx="14.5" ry="4.8" fill={`url(#${darkWellId})`} />
          <path
            d="M30 31.5 C36 35.5, 52 36.5, 62 34.2"
            fill="none"
            stroke={ringSheen}
            strokeWidth="1.2"
            strokeLinecap="round"
          />
        </g>
      )}

      {type === 'n' && (
        <g>
          {/* Knight Neck Collar */}
          <ellipse
            cx="50"
            cy="63"
            rx="21.8"
            ry="8.6"
            fill={`url(#${baseId})`}
            stroke={rimStroke}
            strokeWidth={strokeW}
          />
          {/* Sculpted 3/4 Horse Head & Arched Neck */}
          <path
            d="M32.5 63 C34.5 55, 40 49, 43 44 L30.8 46.8 C26.2 47.8, 24.2 43, 26.8 37.8 C30.4 30.8, 37.5 22.8, 45 19.5 L48 13 L53.2 18.8 C57.2 17.8, 60.2 13.8, 62.4 15.2 C64.4 16.8, 63.2 21.8, 62.2 23.8 C69.8 30.8, 72.4 45, 67.2 63 C66 68, 33.8 68, 32.5 63 Z"
            fill={`url(#${sphereId})`}
            stroke={rimStroke}
            strokeWidth={strokeW}
            strokeLinejoin="round"
          />
          {/* Mane Ridge Shading */}
          <path
            d="M58 24 C64.2 31, 66.2 44, 62 60"
            fill="none"
            stroke={ringDark}
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          {/* Cheek & Jawline Sculpting */}
          <path
            d="M42.5 43.5 C46 40.5, 49.5 36.5, 50.5 31.5"
            fill="none"
            stroke={ringDark}
            strokeWidth="1.5"
            strokeLinecap="round"
            opacity="0.7"
          />
          {/* Brow & Bridge Specular Highlight */}
          <path
            d="M34.5 37 C38.8 29.8, 45.5 24.2, 52.8 22.2"
            fill="none"
            stroke={ringSpecular}
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <circle cx="40.2" cy="30.5" r="1.8" fill={ringDark} />
          <circle cx="29.6" cy="41.5" r="1.4" fill={ringDark} />
        </g>
      )}

      {type === 'b' && (
        <g>
          {/* Tapered Stem */}
          <path
            d="M31.5 65 C35 57, 38 52, 39 46 L61 46 C62 52, 65 57, 68.5 65 C68.5 70, 31.5 70, 31.5 65 Z"
            fill={`url(#${bodyId})`}
            stroke={rimStroke}
            strokeWidth={strokeW}
          />
          <path
            d="M36.5 63.5 C39 57, 41 52, 42 47.5"
            fill="none"
            stroke={ringSheen}
            strokeWidth="1.5"
            strokeLinecap="round"
            opacity="0.68"
          />
          {/* Collar Ring */}
          <ellipse
            cx="50"
            cy="47.5"
            rx="18.8"
            ry="7.6"
            fill={`url(#${baseId})`}
            stroke={rimStroke}
            strokeWidth={strokeW}
          />
          {/* Sculpted 3D Mitre Dome */}
          <path
            d="M50 18.2 C37.5 23.8, 32.8 35, 36.2 46 C38.8 51.2, 61.2 51.2, 63.8 46 C67.2 35, 62.5 23.8, 50 18.2 Z"
            fill={`url(#${sphereId})`}
            stroke={rimStroke}
            strokeWidth={strokeW}
          />
          {/* Diagonal Mitre Cleft Notch */}
          <path
            d="M52 27.8 L59.8 35.8"
            stroke={ringDark}
            strokeWidth="3"
            strokeLinecap="round"
          />
          <ellipse
            cx="42.8"
            cy="29.5"
            rx="4.6"
            ry="7.8"
            transform="rotate(15 42.8 29.5)"
            fill={ringSpecular}
            opacity="0.88"
          />
          {/* Apex Finial Ball */}
          <circle
            cx="50"
            cy="15.2"
            r="4.8"
            fill={`url(#${sphereId})`}
            stroke={rimStroke}
            strokeWidth={strokeW}
          />
          <circle cx="48.5" cy="13.8" r="1.6" fill={ringSpecular} />
        </g>
      )}

      {type === 'q' && (
        <g>
          {/* Fluted Royal Body */}
          <path
            d="M31 65 L37.2 36 L62.8 36 L69 65 C69 70, 31 70, 31 65 Z"
            fill={`url(#${bodyId})`}
            stroke={rimStroke}
            strokeWidth={strokeW}
          />
          <path
            d="M36 63.5 L40 38.5"
            fill="none"
            stroke={ringSheen}
            strokeWidth="1.6"
            strokeLinecap="round"
            opacity="0.68"
          />
          <ellipse
            cx="50"
            cy="39.5"
            rx="17.4"
            ry="6.8"
            fill={`url(#${baseId})`}
            stroke={ringDark}
            strokeWidth="1.3"
          />
          {/* Elliptical Scalloped Coronet */}
          <path
            d="M27 27.8 L32.8 37 C37 42.2, 63 42.2, 67.2 37 L73 27.8 L64.5 31.5 L61 20.5 L55.5 28.5 L50 18.5 L44.5 28.5 L39 20.5 L35.5 31.5 Z"
            fill={`url(#${sphereId})`}
            stroke={rimStroke}
            strokeWidth={strokeW}
            strokeLinejoin="round"
          />
          {/* Inner Crown Cap & Central Orb */}
          <ellipse cx="50" cy="27.5" rx="13.2" ry="5.6" fill={`url(#${darkWellId})`} />
          <ellipse
            cx="50"
            cy="25.8"
            rx="8.6"
            ry="5"
            fill={`url(#${sphereId})`}
            stroke={rimStroke}
            strokeWidth="1"
          />
          <ellipse cx="47.2" cy="24.2" rx="3" ry="1.6" fill={ringSpecular} />
          <circle cx="50" cy="17.8" r="2.8" fill={`url(#${sphereId})`} stroke={rimStroke} strokeWidth="0.95" />
          <circle cx="39" cy="20.2" r="2.2" fill={`url(#${sphereId})`} stroke={rimStroke} strokeWidth="0.95" />
          <circle cx="61" cy="20.2" r="2.2" fill={`url(#${sphereId})`} stroke={rimStroke} strokeWidth="0.95" />
          <circle cx="27" cy="27.2" r="2.1" fill={`url(#${sphereId})`} stroke={rimStroke} strokeWidth="0.95" />
          <circle cx="73" cy="27.2" r="2.1" fill={`url(#${sphereId})`} stroke={rimStroke} strokeWidth="0.95" />
        </g>
      )}

      {type === 'k' && (
        <g>
          {/* Royal Turned Body */}
          <path
            d="M30.5 65 L36.2 36 L63.8 36 L69.5 65 C69.5 70, 30.5 70, 30.5 65 Z"
            fill={`url(#${bodyId})`}
            stroke={rimStroke}
            strokeWidth={strokeW}
          />
          <path
            d="M36 63.5 L39.5 38.5"
            fill="none"
            stroke={ringSheen}
            strokeWidth="1.6"
            strokeLinecap="round"
            opacity="0.68"
          />
          {/* Heavy Crown Collar */}
          <ellipse
            cx="50"
            cy="37"
            rx="19.8"
            ry="7.8"
            fill={`url(#${baseId})`}
            stroke={rimStroke}
            strokeWidth={strokeW}
          />
          {/* Flared Crown Rim */}
          <path
            d="M31.2 29 C31.2 20.8, 68.8 20.8, 68.8 29 C68.8 36.2, 31.2 36.2, 31.2 29 Z"
            fill={`url(#${sphereId})`}
            stroke={rimStroke}
            strokeWidth={strokeW}
          />
          {/* Domed Crown Top */}
          <ellipse
            cx="50"
            cy="26.5"
            rx="14.2"
            ry="6.8"
            fill={`url(#${baseId})`}
            stroke={ringDark}
            strokeWidth="1.3"
          />
          <ellipse cx="44.5" cy="24.5" rx="4.5" ry="2" fill={ringSpecular} opacity="0.72" />
          {/* Sculpted 3D Cross Finial */}
          <path
            d="M47 9 H53 V14.2 H58.2 V19.8 H53 V25.5 H47 V19.8 H41.8 V14.2 H47 Z"
            fill={`url(#${sphereId})`}
            stroke={rimStroke}
            strokeWidth={strokeW}
            strokeLinejoin="round"
          />
          <rect x="48" y="10.2" width="2.2" height="4.8" rx="0.8" fill={ringSpecular} />
        </g>
      )}
    </svg>
  );
};
