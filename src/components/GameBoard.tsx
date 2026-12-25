import { useMemo } from 'react';
import {
  BOARD_HEIGHT,
  BOARD_TILES,
  BOARD_WIDTH,
  TILE_META,
  buildTrailSvgPath,
  getPawnOffsetOnTile,
} from '../data/board';
import type { Player, TileType } from '../types/game';
import { BoardPawnSvg } from './PawnIcon';

interface GameBoardProps {
  players: Player[];
  activePlayerId: string;
  hoppingPlayerId?: string | null;
  displayPositions: Record<string, number>;
  hopOffsetY?: number;
  highlightTileIndex?: number | null;
  isLobbyPreview?: boolean;
}

function TileGlyph({ type }: { type: TileType }) {
  switch (type) {
    case 'quiz':
      // Crisp question mark / open book feel
      return (
        <g fill="none" stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M -5.5 -6.5 C -5.5 -10.5, 5.5 -10.5, 5.5 -5.5 C 5.5 -2, 0 -1, 0 2.5" />
          <circle cx="0" cy="7.5" r="1.3" fill="#FFFFFF" stroke="none" />
        </g>
      );
    case 'activity':
      // Theater smile / expressive spark icon
      return (
        <g fill="none" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          <path d="M -9 -6 H 9 V 2 C 9 7.5, 4.5 10.5, 0 11.5 C -4.5 10.5, -9 7.5, -9 2 Z" />
          <circle cx="-3.5" cy="-1.5" r="1.2" fill="#FFFFFF" stroke="none" />
          <circle cx="3.5" cy="-1.5" r="1.2" fill="#FFFFFF" stroke="none" />
          <path d="M -4 3.5 C -2 6, 2 6, 4 3.5" />
        </g>
      );
    case 'minigame':
      // Gamepad silhouette
      return (
        <g fill="#FFFFFF">
          <rect x="-10.5" y="-5.5" width="21" height="11" rx="5.5" />
          <path d="M -6.5 -0.2 H -2.5 M -4.5 -2.2 V 1.8" stroke="#0D9488" strokeWidth="2" strokeLinecap="round" />
          <circle cx="4" cy="-1.5" r="1.5" fill="#0D9488" />
          <circle cx="7" cy="1.2" r="1.5" fill="#0D9488" />
        </g>
      );
    case 'event':
      // Compass four-point star
      return (
        <path
          d="M 0 -10.5 L 3 -3 L 10.5 0 L 3 3 L 0 10.5 L -3 3 L -10.5 0 L -3 -3 Z"
          fill="#FEF08A"
          stroke="#FFFFFF"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
      );
    case 'start':
      // Expedition tent
      return (
        <g fill="#78350F">
          <path d="M -11 7 L 0 -9 L 11 7 Z" fill="#B45309" stroke="#78350F" strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M -3.5 7 L 0 0.5 L 3.5 7 Z" fill="#451A03" />
        </g>
      );
    case 'goal':
      // Crown / summit flag
      return (
        <g>
          <path d="M -9 7 L -11 -4 L -4 1 L 0 -8 L 4 1 L 11 -4 L 9 7 Z" fill="#78350F" stroke="#FFFBEB" strokeWidth="1.4" strokeLinejoin="round" />
          <circle cx="0" cy="4" r="1.6" fill="#FEF08A" />
        </g>
      );
  }
}

function PineTree({ x, y, scale = 1, dark = false }: { x: number; y: number; scale?: number; dark?: boolean }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <ellipse cx="0" cy="14" rx="16" ry="5" fill="rgba(22,38,24,0.22)" />
      <rect x="-3.5" y="4" width="7" height="11" rx="2" fill="#6D4C3D" />
      <path d="M -18 5 L 0 -22 L 18 5 Z" fill={dark ? '#1F5134' : '#2D6A4F'} />
      <path d="M -14 -5 L 0 -30 L 14 -5 Z" fill={dark ? '#286442' : '#40916C'} />
      <path d="M -10 -15 L 0 -38 L 10 -15 Z" fill={dark ? '#387F54' : '#52B788'} />
    </g>
  );
}

function OakTree({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <ellipse cx="0" cy="15" rx="18" ry="5.5" fill="rgba(22,38,24,0.2)" />
      <rect x="-4" y="2" width="8" height="14" rx="2.5" fill="#7A523B" />
      <circle cx="-11" cy="-7" r="13" fill="#4D8B31" />
      <circle cx="11" cy="-5" r="12" fill="#3F7827" />
      <circle cx="0" cy="-14" r="15" fill="#65A34E" />
      <circle cx="-4" cy="-18" r="7" fill="#7CB961" opacity="0.55" />
    </g>
  );
}

function MountainPeak({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <path d="M -78 45 L 0 -68 L 78 45 Z" fill="#6B7E8C" />
      <path d="M 0 -68 L 78 45 L 14 45 L -6 -10 Z" fill="#526471" />
      <path d="M -27 -29 L 0 -68 L 27 -29 L 13 -18 L 3 -28 L -11 -16 Z" fill="#F8FAFC" />
    </g>
  );
}

function FlowerCluster({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle cx="0" cy="0" r="3.6" fill="#FDE047" />
      <circle cx="9" cy="4" r="3" fill="#FFFBF2" />
      <circle cx="-7" cy="6" r="3.2" fill="#FB923C" />
      <circle cx="4" cy="-6" r="2.6" fill="#F472B6" />
    </g>
  );
}

function getInitials(name: string): string {
  const clean = name.trim();
  if (!clean) return '?';
  const parts = clean.split(/\s+/);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

export function GameBoard({
  players,
  activePlayerId,
  hoppingPlayerId,
  displayPositions,
  hopOffsetY = 0,
  highlightTileIndex,
  isLobbyPreview = false,
}: GameBoardProps) {
  const trailPath = useMemo(() => buildTrailSvgPath(BOARD_TILES), []);

  // Group players sharing the same displayed tile so they fan out cleanly
  const playersByTile = useMemo(() => {
    const map = new Map<number, Player[]>();
    players.forEach((p) => {
      const pos = Math.max(0, Math.min(35, displayPositions[p.id] ?? p.position));
      const list = map.get(pos) ?? [];
      list.push(p);
      map.set(pos, list);
    });
    return map;
  }, [players, displayPositions]);

  const activePlayerTile = useMemo(() => {
    const active = players.find((p) => p.id === activePlayerId);
    if (!active) return null;
    return displayPositions[active.id] ?? active.position;
  }, [players, activePlayerId, displayPositions]);

  return (
    <div className="relative w-full h-full flex items-center justify-center p-1.5 sm:p-2.5">
      <div className="relative w-full h-full max-w-[1680px] rounded-[24px] overflow-hidden shadow-[0_24px_60px_rgba(0,0,0,0.45)] border-[6px] border-[#5C3D2E] bg-[#E8E2C8]">
        <svg
          viewBox={`0 0 ${BOARD_WIDTH} ${BOARD_HEIGHT}`}
          className="w-full h-full block select-none"
          preserveAspectRatio="xMidYMid meet"
          role="img"
          aria-label="Családi Expedíció játéktábla 36 mezővel"
        >
          <defs>
            {/* Parchment-sky backdrop */}
            <linearGradient id="map-bg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#CBE4EC" />
              <stop offset="22%" stopColor="#DFEBD5" />
              <stop offset="56%" stopColor="#D8E5BE" />
              <stop offset="100%" stopColor="#CFE09E" />
            </linearGradient>

            {/* Meadow rolling hills */}
            <linearGradient id="meadow-grad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#C4DF8E" />
              <stop offset="100%" stopColor="#9EC96B" />
            </linearGradient>

            {/* Forest deep ground */}
            <linearGradient id="forest-grad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#9BC497" />
              <stop offset="100%" stopColor="#6D9F71" />
            </linearGradient>

            {/* Alpine mountain ground */}
            <linearGradient id="mountain-grad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#D6E2E8" />
              <stop offset="100%" stopColor="#B8CCB4" />
            </linearGradient>

            {/* Golden summit glow */}
            <radialGradient id="summit-sun" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#FEF08A" stopOpacity="0.88" />
              <stop offset="52%" stopColor="#FCD34D" stopOpacity="0.32" />
              <stop offset="100%" stopColor="#FCD34D" stopOpacity="0" />
            </radialGradient>

            {/* River gradient */}
            <linearGradient id="river-grad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#38BDF8" />
              <stop offset="50%" stopColor="#0EA5E9" />
              <stop offset="100%" stopColor="#0284C7" />
            </linearGradient>

            {/* Tile subtle bevel shadow */}
            <filter id="tile-shadow" x="-30%" y="-30%" width="160%" height="180%">
              <feDropShadow dx="0" dy="4" stdDeviation="3.2" floodColor="#1E241E" floodOpacity="0.32" />
            </filter>

            <filter id="soft-shadow" x="-25%" y="-25%" width="150%" height="150%">
              <feDropShadow dx="0" dy="2" stdDeviation="2.5" floodColor="#1E241E" floodOpacity="0.22" />
            </filter>
          </defs>

          {/* Base cartographic background */}
          <rect x="0" y="0" width={BOARD_WIDTH} height={BOARD_HEIGHT} fill="url(#map-bg)" />

          {/* Subtle contour lines for handcrafted map feel */}
          <g fill="none" stroke="rgba(92, 61, 46, 0.08)" strokeWidth="2">
            <ellipse cx="320" cy="760" rx="460" ry="180" />
            <ellipse cx="1280" cy="440" rx="340" ry="210" />
            <ellipse cx="420" cy="210" rx="380" ry="140" />
            <ellipse cx="1390" cy="170" rx="220" ry="120" />
          </g>

          {/* 1. BIOME: Hegyvidék (Upper-left) */}
          <path
            d="M 0 0 L 820 0 C 800 180, 680 300, 440 325 C 240 345, 110 380, 0 360 Z"
            fill="url(#mountain-grad)"
          />

          {/* 2. BIOME: Célhelyszín / Sunlit Summit Plateau (Upper-right) */}
          <path
            d="M 760 0 L 1600 0 L 1600 280 C 1420 275, 1260 245, 1080 250 C 900 255, 800 210, 760 0 Z"
            fill="#F1E7B8"
          />
          <circle cx="1408" cy="150" r="195" fill="url(#summit-sun)" />

          {/* 3. BIOME: Mély Erdő (Middle-right) */}
          <path
            d="M 920 245 C 1100 230, 1450 240, 1600 265 L 1600 660 C 1430 675, 1260 660, 1040 600 C 900 560, 860 400, 920 245 Z"
            fill="url(#forest-grad)"
            opacity="0.92"
          />

          {/* 4. BIOME: Napfényes Rét (Bottom sweep) */}
          <path
            d="M 0 560 C 260 540, 560 580, 860 605 C 1180 630, 1420 620, 1600 610 L 1600 900 L 0 900 Z"
            fill="url(#meadow-grad)"
          />
          {/* Rolling sunlit grass patch */}
          <path
            d="M 0 680 C 300 620, 720 660, 1120 740 C 1340 785, 1490 795, 1600 790 L 1600 900 L 0 900 Z"
            fill="#B5D878"
            opacity="0.65"
          />

          {/* 5. BIOME: Shimmering Turquoise River (cuts vertically through middle under tiles 18-20) */}
          <g>
            {/* Sandy river bank */}
            <path
              d="M 790 270 C 735 350, 620 400, 650 515 C 680 630, 610 730, 575 900"
              fill="none"
              stroke="#E7D8A8"
              strokeWidth="126"
              strokeLinecap="round"
            />
            {/* River water body */}
            <path
              d="M 790 270 C 735 350, 620 400, 650 515 C 680 630, 610 730, 575 900"
              fill="none"
              stroke="url(#river-grad)"
              strokeWidth="92"
              strokeLinecap="round"
            />
            {/* Animated water ripples */}
            <path
              d="M 790 270 C 735 350, 620 400, 650 515 C 680 630, 610 730, 575 900"
              fill="none"
              stroke="#BAE6FD"
              strokeWidth="5"
              strokeDasharray="18 30"
              strokeLinecap="round"
              opacity="0.72"
              className="animate-water-flow"
            />
            <path
              d="M 808 282 C 753 360, 638 408, 668 522 C 698 634, 628 734, 593 900"
              fill="none"
              stroke="#E0F2FE"
              strokeWidth="3"
              strokeDasharray="12 36"
              strokeLinecap="round"
              opacity="0.58"
              className="animate-water-flow"
            />
          </g>

          {/* Little drifting sky clouds near top */}
          <g className="animate-cloud-drift" opacity="0.82">
            <g transform="translate(220 68)" fill="#FFFFFF">
              <circle cx="0" cy="0" r="18" />
              <circle cx="20" cy="-6" r="22" />
              <circle cx="42" cy="0" r="17" />
              <rect x="-4" y="0" width="50" height="17" rx="8" />
            </g>
            <g transform="translate(960 58) scale(0.85)" fill="#FFFFFF">
              <circle cx="0" cy="0" r="18" />
              <circle cx="20" cy="-6" r="22" />
              <circle cx="42" cy="0" r="17" />
              <rect x="-4" y="0" width="50" height="17" rx="8" />
            </g>
          </g>

          {/* Scenic illustrations per biome */}
          {/* Mountains */}
          <MountainPeak x={115} y={132} scale={1.15} />
          <MountainPeak x={245} y={118} scale={0.92} />
          <MountainPeak x={560} y={112} scale={1.08} />
          <MountainPeak x={690} y={120} scale={0.85} />
          {/* Soaring eagle */}
          <path d="M 380 96 Q 392 84, 404 94 Q 416 84, 428 96" fill="none" stroke="#334155" strokeWidth="3" strokeLinecap="round" />

          {/* Illustrated wooden summit pavilion right by goal (35) */}
          <g transform="translate(1485 112)" filter="url(#soft-shadow)">
            <rect x="-26" y="18" width="52" height="32" rx="4" fill="#A16207" stroke="#451A03" strokeWidth="2.5" />
            <rect x="-8" y="30" width="16" height="20" rx="2" fill="#451A03" />
            <polygon points="-36,18 0,-18 36,18" fill="#B91C1C" stroke="#451A03" strokeWidth="2.5" strokeLinejoin="round" />
            {/* Flag pole + waving pennant */}
            <line x1="0" y1="-18" x2="0" y2="-54" stroke="#451A03" strokeWidth="3.5" strokeLinecap="round" />
            <g className="animate-flag-wave" transform="translate(1 -52)">
              <polygon points="0,0 38,10 0,22" fill="#F59E0B" stroke="#78350F" strokeWidth="2" />
            </g>
          </g>

          {/* Forest trees */}
          <PineTree x={1515} y={295} scale={1.1} dark />
          <PineTree x={1535} y={530} scale={1.05} />
          <PineTree x={1358} y={445} scale={0.88} dark />
          <PineTree x={1235} y={462} scale={0.82} />
          <PineTree x={1010} y={322} scale={1.0} dark />
          <PineTree x={1090} y={295} scale={0.84} />
          <PineTree x={928} y={365} scale={0.9} dark />
          <PineTree x={1255} y={258} scale={0.82} />
          <PineTree x={1485} y={602} scale={0.95} dark />

          {/* Tiny campfire glade in forest */}
          <g transform="translate(1078 525)">
            <circle cx="0" cy="4" r="16" fill="#B4A27D" opacity="0.55" />
            <line x1="-10" y1="6" x2="10" y2="2" stroke="#5C3D2E" strokeWidth="4" strokeLinecap="round" />
            <line x1="-10" y1="2" x2="10" y2="6" stroke="#451A03" strokeWidth="4" strokeLinecap="round" />
            <path d="M 0 -13 C 6 -5, 8 2, 0 5 C -8 2, -6 -5, 0 -13 Z" fill="#F97316" />
            <path d="M 0 -7 C 3 -2, 4 2, 0 4 C -4 2, -3 -2, 0 -7 Z" fill="#FEF08A" />
          </g>

          {/* Tiny wooden rowboat on river */}
          <g transform="translate(652 606) rotate(-14)">
            <path d="M -20 0 C -14 11, 14 11, 20 0 C 12 -6, -12 -6, -20 0 Z" fill="#92400E" stroke="#451A03" strokeWidth="2" />
            <rect x="-5" y="-2" width="10" height="4" rx="1" fill="#D97706" />
          </g>

          {/* Start base camp cabin */}
          <g transform="translate(76 625)" filter="url(#soft-shadow)">
            <polygon points="-32,12 0,-26 32,12" fill="#D97706" stroke="#78350F" strokeWidth="2.5" strokeLinejoin="round" />
            <polygon points="-10,12 0,-4 10,12" fill="#451A03" />
          </g>

          {/* Meadow oaks & wildflowers */}
          <OakTree x={182} y={832} scale={1.0} />
          <OakTree x={428} y={834} scale={0.92} />
          <OakTree x={910} y={840} scale={0.95} />
          <OakTree x={285} y={625} scale={0.85} />
          <OakTree x={75} y={515} scale={0.82} />
          <PineTree x={96} y={322} scale={0.78} />
          <PineTree x={295} y={358} scale={0.84} dark />
          <PineTree x={415} y={345} scale={0.76} />

          <FlowerCluster x={275} y={705} />
          <FlowerCluster x={495} y={785} />
          <FlowerCluster x={720} y={795} />
          <FlowerCluster x={960} y={645} />
          <FlowerCluster x={1090} y={790} />
          <FlowerCluster x={180} y={655} />

          {/* Illustrated biome titles painted directly onto the map */}
          <g
            className="font-display"
            fill="#3D4B34"
            opacity="0.62"
            fontSize="24"
            fontStyle="italic"
            fontWeight="700"
            style={{ letterSpacing: '0.03em' }}
          >
            <text x="530" y="845" textAnchor="middle">Napfényes Rét</text>
            <text x="1295" y="618" textAnchor="middle" fill="#1F3B26">Mély Erdő</text>
            <text x="698" y="346" textAnchor="middle" fill="#0C4A6E">Folyóhíd</text>
            <text x="415" y="138" textAnchor="middle" fill="#334155">Hegyvidék</text>
            <text x="1155" y="96" textAnchor="middle" fill="#78350F">Kilátó-csúcs</text>
          </g>

          {/* Compass Rose in bottom-left calm corner */}
          <g transform="translate(88 815)" opacity="0.78">
            <circle cx="0" cy="0" r="34" fill="rgba(255,251,242,0.72)" stroke="#78350F" strokeWidth="2.5" />
            <circle cx="0" cy="0" r="27" fill="none" stroke="#92400E" strokeWidth="1" strokeDasharray="3 3" />
            <path d="M 0 -24 L 6 0 L 0 24 L -6 0 Z" fill="#B91C1C" />
            <path d="M 0 0 L 6 0 L 0 24 L -6 0 Z" fill="#FDE68A" />
            <path d="M -22 0 L 0 -5 L 22 0 L 0 5 Z" fill="#78350F" />
            <text x="0" y="-28" textAnchor="middle" fontSize="11" fontWeight="800" fill="#451A03">É</text>
          </g>

          {/* TRAIL PATH (shadow + warm sepia edge + sandy surface + stitched dashed line) */}
          <g fill="none" strokeLinecap="round" strokeLinejoin="round">
            <path d={trailPath} stroke="rgba(44, 32, 22, 0.24)" strokeWidth="60" transform="translate(0 5)" />
            <path d={trailPath} stroke="#6E4E34" strokeWidth="56" />
            <path d={trailPath} stroke="#F6E8C6" strokeWidth="44" />
            <path
              d={trailPath}
              stroke="#B58D5B"
              strokeWidth="3.5"
              strokeDasharray="10 12"
            />
          </g>

          {/* Illustrated wooden bridge planks painted right across river under tiles 18, 19, 20 */}
          <g stroke="#5C3D2E" strokeLinecap="round">
            <path
              d="M 550 456 Q 705 408, 860 456"
              fill="none"
              stroke="#7C4D2B"
              strokeWidth="68"
            />
            <path
              d="M 550 456 Q 705 408, 860 456"
              fill="none"
              stroke="#D2A26E"
              strokeWidth="54"
            />
            <path
              d="M 550 456 Q 705 408, 860 456"
              fill="none"
              stroke="#784C2B"
              strokeWidth="4"
              strokeDasharray="4 18"
            />
            {/* Bridge side rails */}
            <path d="M 548 423 Q 705 375, 862 423" fill="none" stroke="#5C3D2E" strokeWidth="6" />
            <path d="M 548 489 Q 705 441, 862 489" fill="none" stroke="#5C3D2E" strokeWidth="6" />
          </g>

          {/* TILES (0–35) */}
          <g>
            {BOARD_TILES.map((tile) => {
              const meta = TILE_META[tile.type];
              const isStart = tile.type === 'start';
              const isGoal = tile.type === 'goal';
              const r = isGoal ? 38 : isStart ? 34 : 29;
              const isActiveTile = !isLobbyPreview && activePlayerTile === tile.index;
              const isHighlighted = highlightTileIndex === tile.index;

              return (
                <g key={tile.index} transform={`translate(${tile.x} ${tile.y})`}>
                  {/* Goal pulsing golden halo */}
                  {isGoal && (
                    <circle
                      cx="0"
                      cy="0"
                      r={r + 16}
                      fill="#FDE047"
                      className="animate-goal-glow"
                    />
                  )}

                  {/* Active player tile pulsing ring */}
                  {(isActiveTile || isHighlighted) && (
                    <circle
                      cx="0"
                      cy="0"
                      r={r + 11}
                      fill="none"
                      stroke={isHighlighted ? '#FFFFFF' : '#FEF08A'}
                      strokeWidth="5"
                      className="animate-gentle-pulse-ring"
                    />
                  )}

                  {/* Tile bevel disc */}
                  <g filter="url(#tile-shadow)">
                    <circle
                      cx="0"
                      cy="0"
                      r={r}
                      fill={meta.fill}
                      stroke="#FFFBF2"
                      strokeWidth="4.2"
                    />
                    <circle
                      cx="0"
                      cy="0"
                      r={r - 1.5}
                      fill="none"
                      stroke={meta.stroke}
                      strokeWidth="2.2"
                    />
                  </g>

                  {/* Tile icon glyph */}
                  <g transform={isStart || isGoal ? 'translate(0 -4)' : 'translate(0 -2)'}>
                    <TileGlyph type={tile.type} />
                  </g>

                  {/* Tile number / label */}
                  {isStart || isGoal ? (
                    <text
                      x="0"
                      y={isGoal ? 21 : 19}
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight="900"
                      fill={meta.text}
                      style={{ letterSpacing: '0.06em' }}
                    >
                      {tile.label}
                    </text>
                  ) : (
                    <g transform="translate(0 28)">
                      <rect x="-12" y="-9" width="24" height="16" rx="8" fill="#FFFBF2" stroke={meta.stroke} strokeWidth="1.6" />
                      <text
                        x="0"
                        y="2.5"
                        textAnchor="middle"
                        fontSize="10.5"
                        fontWeight="800"
                        fill="#1E241E"
                        className="tabular-nums"
                      >
                        {tile.index}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}
          </g>

          {/* PAWNS — rendered in layer above tiles so they stand upright and hop cleanly */}
          <g>
            {players.map((player) => {
              const tileIdx = Math.max(0, Math.min(35, displayPositions[player.id] ?? player.position));
              const tile = BOARD_TILES[tileIdx];
              const sameTilePlayers = playersByTile.get(tileIdx) ?? [player];
              const slotIdx = sameTilePlayers.findIndex((p) => p.id === player.id);
              const { dx, dy } = getPawnOffsetOnTile(slotIdx, sameTilePlayers.length);
              const isActive = !isLobbyPreview && player.id === activePlayerId;
              const isHopping = hoppingPlayerId === player.id;
              const lift = isHopping ? hopOffsetY : 0;

              return (
                <g
                  key={player.id}
                  transform={`translate(${(tile.x + dx).toFixed(1)} ${(tile.y + dy - lift).toFixed(1)})`}
                  style={{
                    transition: isHopping
                      ? 'transform 160ms cubic-bezier(0.22, 1, 0.36, 1)'
                      : 'transform 220ms cubic-bezier(0.16, 1, 0.3, 1)',
                  }}
                >
                  <BoardPawnSvg
                    theme={player.colorTheme}
                    initials={getInitials(player.name)}
                    isActive={isActive}
                  />
                </g>
              );
            })}
          </g>

          {/* Subtle board legend tucked calmly along bottom-mid edge */}
          {!isLobbyPreview && (
            <g transform="translate(260 868)">
              {[
                { label: 'Kvíz', color: TILE_META.quiz.fill },
                { label: 'Activity', color: TILE_META.activity.fill },
                { label: 'Minijáték', color: TILE_META.minigame.fill },
                { label: 'Esemény', color: TILE_META.event.fill },
              ].map((item, i) => (
                <g key={item.label} transform={`translate(${i * 124} 0)`}>
                  <circle cx="0" cy="-4" r="7.5" fill={item.color} stroke="#FFFBF2" strokeWidth="2" />
                  <text
                    x="14"
                    y="1"
                    fontSize="14.5"
                    fontWeight="700"
                    fill="#263322"
                  >
                    {item.label}
                  </text>
                </g>
              ))}
            </g>
          )}
        </svg>
      </div>
    </div>
  );
}
