import type { PawnShapeId, PlayerColorTheme } from '../types/game';

interface PawnIconProps {
  theme: PlayerColorTheme;
  size?: number;
  className?: string;
}

function EmblemPaths({ id }: { id: PawnShapeId }) {
  switch (id) {
    case 'compass':
      return (
        <g stroke="#FFFBF2" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" fill="none">
          <circle cx="16" cy="15" r="5.5" />
          <path d="M16 11 L17.6 15 L16 19 L14.4 15 Z" fill="#FFFBF2" />
        </g>
      );
    case 'telescope':
      return (
        <g stroke="#FFFBF2" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" fill="none">
          <path d="M10 18 L20 12 L22 14.5 L12 20 Z" fill="#FFFBF2" />
          <path d="M16 17 L16 21" />
        </g>
      );
    case 'leaf':
      return (
        <path
          d="M11 20 C11 13, 17 10, 21.5 10.5 C21 15.5, 18 20.5, 11 20 Z"
          fill="#FFFBF2"
        />
      );
    case 'peak':
      return (
        <path d="M9.5 19.5 L15.5 10.5 L19 15.5 L20.8 13 L23 19.5 Z" fill="#FFFBF2" />
      );
    case 'lantern':
      return (
        <g fill="#FFFBF2">
          <rect x="12.5" y="12.5" width="7" height="7.5" rx="2" />
          <path d="M14 10.5 H18" stroke="#FFFBF2" strokeWidth="1.8" strokeLinecap="round" />
        </g>
      );
    case 'boat':
      return (
        <g fill="#FFFBF2">
          <path d="M10 17.5 H22 L20 20.5 H12 Z" />
          <path d="M15.5 10.5 V16.5 H20 Z" />
        </g>
      );
  }
}

export function PawnIcon({ theme, size = 32, className }: PawnIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <ellipse cx="16" cy="28" rx="9" ry="2.6" fill="rgba(25,20,10,0.28)" />
      <circle cx="16" cy="15" r="11" fill={theme.hex} stroke="#FFFBF2" strokeWidth="2.6" />
      <circle cx="16" cy="15" r="10.8" fill="none" stroke={theme.darkHex} strokeWidth="1" />
      <EmblemPaths id={theme.id} />
    </svg>
  );
}

/** Board SVG pawn marker centered at (0, 0) standing vertically above the tile */
export function BoardPawnSvg({
  theme,
  initials,
  isActive,
}: {
  theme: PlayerColorTheme;
  initials: string;
  isActive: boolean;
}) {
  return (
    <g className={isActive ? 'animate-pawn-breathe' : undefined}>
      {/* Ground shadow */}
      <ellipse cx="0" cy="4" rx={isActive ? 13 : 10} ry={isActive ? 4.8 : 3.8} fill="rgba(18, 22, 16, 0.38)" />

      {/* Active glowing halo under active pawn */}
      {isActive && (
        <ellipse
          cx="0"
          cy="3.5"
          rx="18"
          ry="7.5"
          fill="none"
          stroke="#FEF08A"
          strokeWidth="3.2"
          opacity="0.92"
        />
      )}

      {/* Tapered wooden pawn base & body */}
      <path
        d="M -10 2 C -10 -7, -6.5 -14, -4 -19 L 4 -19 C 6.5 -14, 10 -7, 10 2 Z"
        fill={theme.hex}
        stroke="#FFFBF2"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <path
        d="M -9.5 1.5 L 9.5 1.5"
        stroke={theme.darkHex}
        strokeWidth="2.2"
        strokeLinecap="round"
      />

      {/* Pawn head medallion */}
      <circle
        cx="0"
        cy="-24"
        r="11.5"
        fill={theme.hex}
        stroke="#FFFBF2"
        strokeWidth="2.6"
      />
      <circle
        cx="0"
        cy="-24"
        r="11.5"
        fill="none"
        stroke={theme.darkHex}
        strokeWidth="1"
      />
      <text
        x="0"
        y="-20"
        textAnchor="middle"
        fontSize="11.5"
        fontWeight="800"
        fill="#FFFFFF"
        style={{ letterSpacing: '0.02em', pointerEvents: 'none' }}
      >
        {initials}
      </text>
    </g>
  );
}
