import type { BoardTile, PlayerColorTheme, TileType } from '../types/game';

export const BOARD_WIDTH = 1600;
export const BOARD_HEIGHT = 900;
export const LAST_TILE_INDEX = 35;

export const PLAYER_THEMES: PlayerColorTheme[] = [
  { id: 'compass', label: 'Rubin Iránytű', hex: '#DC2626', darkHex: '#991B1B', lightHex: '#FEE2E2' },
  { id: 'telescope', label: 'Zafír Távcső', hex: '#2563EB', darkHex: '#1E40AF', lightHex: '#DBEAFE' },
  { id: 'leaf', label: 'Smaragd Levél', hex: '#16A34A', darkHex: '#166534', lightHex: '#DCFCE7' },
  { id: 'lantern', label: 'Borostyán Lámpás', hex: '#D97706', darkHex: '#92400E', lightHex: '#FEF3C7' },
  { id: 'peak', label: 'Szilva Hegycsúcs', hex: '#9333EA', darkHex: '#6B21A8', lightHex: '#F3E8FF' },
  { id: 'boat', label: 'Türkiz Hajó', hex: '#0D9488', darkHex: '#115E59', lightHex: '#CCFBF1' },
];

export const TILE_META: Record<
  TileType,
  {
    label: string;
    fill: string;
    stroke: string;
    ring: string;
    text: string;
  }
> = {
  start: {
    label: 'Rajt',
    fill: '#FEF3C7',
    stroke: '#92400E',
    ring: '#F59E0B',
    text: '#78350F',
  },
  quiz: {
    label: 'Kvíz',
    fill: '#2563EB',
    stroke: '#1E3A8A',
    ring: '#93C5FD',
    text: '#FFFFFF',
  },
  activity: {
    label: 'Activity',
    fill: '#EA580C',
    stroke: '#9A3412',
    ring: '#FDBA74',
    text: '#FFFFFF',
  },
  minigame: {
    label: 'Minijáték',
    fill: '#0D9488',
    stroke: '#115E59',
    ring: '#5EEAD4',
    text: '#FFFFFF',
  },
  event: {
    label: 'Esemény',
    fill: '#7E22CE',
    stroke: '#581C87',
    ring: '#D8B4FE',
    text: '#FFFFFF',
  },
  goal: {
    label: 'Cél',
    fill: '#F59E0B',
    stroke: '#78350F',
    ring: '#FEF08A',
    text: '#451A03',
  },
};

export const BIOME_LABELS = {
  meadow: 'Napfényes Rét',
  forest: 'Mély Erdő',
  river: 'Folyóhíd',
  mountain: 'Hegyvidék',
  summit: 'Kilátó-csúcs',
} as const;

export const BOARD_TILES: BoardTile[] = [
  // 1. Rét (Meadow: 0–8)
  { index: 0, x: 115, y: 720, type: 'start', biome: 'meadow', label: 'RAJT' },
  { index: 1, x: 230, y: 755, type: 'quiz', biome: 'meadow' },
  { index: 2, x: 355, y: 745, type: 'activity', biome: 'meadow' },
  { index: 3, x: 475, y: 705, type: 'event', biome: 'meadow' },
  { index: 4, x: 595, y: 675, type: 'quiz', biome: 'meadow' },
  { index: 5, x: 720, y: 685, type: 'minigame', biome: 'meadow' },
  { index: 6, x: 835, y: 735, type: 'activity', biome: 'meadow' },
  { index: 7, x: 960, y: 745, type: 'quiz', biome: 'meadow' },
  { index: 8, x: 1070, y: 690, type: 'event', biome: 'meadow' },

  // 2. Erdő (Forest: 9–17)
  { index: 9, x: 1150, y: 585, type: 'minigame', biome: 'forest' },
  { index: 10, x: 1270, y: 540, type: 'quiz', biome: 'forest' },
  { index: 11, x: 1390, y: 510, type: 'activity', biome: 'forest' },
  { index: 12, x: 1475, y: 425, type: 'event', biome: 'forest' },
  { index: 13, x: 1418, y: 326, type: 'quiz', biome: 'forest' },
  { index: 14, x: 1296, y: 338, type: 'minigame', biome: 'forest' },
  { index: 15, x: 1180, y: 388, type: 'activity', biome: 'forest' },
  { index: 16, x: 1062, y: 438, type: 'quiz', biome: 'forest' },
  { index: 17, x: 944, y: 462, type: 'event', biome: 'forest' },

  // 3. Folyóhíd (River Bridge: 18–24)
  { index: 18, x: 825, y: 452, type: 'minigame', biome: 'river' },
  { index: 19, x: 705, y: 432, type: 'quiz', biome: 'river' },
  { index: 20, x: 585, y: 452, type: 'activity', biome: 'river' },
  { index: 21, x: 465, y: 495, type: 'event', biome: 'river' },
  { index: 22, x: 345, y: 520, type: 'quiz', biome: 'river' },
  { index: 23, x: 225, y: 495, type: 'minigame', biome: 'river' },
  { index: 24, x: 142, y: 412, type: 'activity', biome: 'river' },

  // 4. Hegyvidék (Mountain: 25–30)
  { index: 25, x: 168, y: 304, type: 'quiz', biome: 'mountain' },
  { index: 26, x: 268, y: 224, type: 'event', biome: 'mountain' },
  { index: 27, x: 388, y: 196, type: 'minigame', biome: 'mountain' },
  { index: 28, x: 508, y: 220, type: 'activity', biome: 'mountain' },
  { index: 29, x: 632, y: 222, type: 'quiz', biome: 'mountain' },
  { index: 30, x: 756, y: 188, type: 'event', biome: 'mountain' },

  // 5. Célhelyszín (Summit: 31–35)
  { index: 31, x: 882, y: 160, type: 'minigame', biome: 'summit' },
  { index: 32, x: 1010, y: 155, type: 'quiz', biome: 'summit' },
  { index: 33, x: 1138, y: 175, type: 'activity', biome: 'summit' },
  { index: 34, x: 1265, y: 164, type: 'event', biome: 'summit' },
  { index: 35, x: 1408, y: 150, type: 'goal', biome: 'summit', label: 'CÉL' },
];

/** Generate a smooth Catmull-Rom spline SVG path string passing through all 36 tiles */
export function buildTrailSvgPath(tiles: BoardTile[]): string {
  if (tiles.length === 0) return '';
  if (tiles.length === 1) return `M ${tiles[0].x} ${tiles[0].y}`;

  const d: string[] = [`M ${tiles[0].x} ${tiles[0].y}`];
  for (let i = 0; i < tiles.length - 1; i++) {
    const p0 = tiles[Math.max(0, i - 1)];
    const p1 = tiles[i];
    const p2 = tiles[i + 1];
    const p3 = tiles[Math.min(tiles.length - 1, i + 2)];

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;

    d.push(`C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x} ${p2.y}`);
  }
  return d.join(' ');
}

/** Deterministic offsets for up to 6 pawns standing on the same tile */
export function getPawnOffsetOnTile(slotIndex: number, totalOnTile: number): { dx: number; dy: number } {
  if (totalOnTile <= 1) return { dx: 0, dy: -6 };
  const radius = totalOnTile === 2 ? 15 : totalOnTile <= 4 ? 20 : 24;
  const angle = -Math.PI / 2 + (slotIndex * Math.PI * 2) / totalOnTile;
  return {
    dx: Math.cos(angle) * radius,
    dy: Math.sin(angle) * radius - 5,
  };
}
