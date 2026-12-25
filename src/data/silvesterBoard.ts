import type { SilvesterMinigameId, SilvesterStage, TileType } from '../types/game';

export interface SilvesterWorldTile {
  index: number;
  x: number;
  /** Exact deck/road surface height where the tile pedestal base sits cleanly flush. */
  y: number;
  z: number;
  type: TileType;
  stage: SilvesterStage;
  label?: string;
}

/** Shared exact heights so bridges, tiles, pedestals, rings & pawns NEVER clip or Z-fight. */
export const SILVESTER_SURFACE = {
  STREET_DECK_Y: 0.08,
  ROOF_MIN_Y: 5.2,
  PLAZA_DECK_Y: 9.4,
  STAGE_STEP_Y: 9.9,
  STAGE_TOP_Y: 10.4,
  PEDESTAL_HEIGHT: 0.28,
  DISC_OFFSET_Y: 0.295,
  PAWN_OFFSET_Y: 0.3,
} as const;

export const SILVESTER_STAGE_META: Record<
  SilvesterStage,
  { label: string; startTile: number; accent: string }
> = {
  streets: { label: 'Utcák (1. szakasz)', startTile: 0, accent: '#38BDF8' },
  rooftops: { label: 'Háztetők (2. szakasz)', startTile: 12, accent: '#C084FC' },
  plaza: { label: 'Ünnepi tér (3. szakasz)', startTile: 24, accent: '#FACC15' },
};

/** Exact stage start index for Silvester rocket knockback rule: 0, 12, or 24 */
export function getSilvesterStageStart(tileIndex: number): number {
  if (tileIndex >= 24) return 24;
  if (tileIndex >= 12) return 12;
  return 0;
}

export const SILVESTER_MINIGAME_ORDER: SilvesterMinigameId[] = [
  'countdown_stop',
  'confetti_sweep',
  'champagne_pop',
  'neon_dodge',
  'disco_beat',
  'balloon_pop',
  'dj_turntable',
  'sparkler_codes',
  'midnight_sprint',
  'rooftop_compass',
  'firework_match',
  'odd_symbol',
];

const S = SILVESTER_SURFACE.STREET_DECK_Y;
const P = SILVESTER_SURFACE.PLAZA_DECK_Y;

/**
 * Completely rebuilt 36-tile 3-District New Year's Eve City (Mirrored layout):
 * - Stage 1 (0–11): Utcák — Starts on the East Market Square and walks West BETWEEN tightly flanking
 *   glowing city houses along a bustling street canyon, through a 4-way crossroads plaza and neon
 *   shopping alley, up to the West Glass Sky-Lift Tower!
 * - Stage 2 (12–23): Háztetők — Ascend via an illuminated glass escalator to soaring skyscraper rooftops
 *   connected by truss skybridges zigzagging West → Center → East over the lit city canyon below!
 * - Stage 3 (24–35): Ünnepi tér — Cross a golden suspension bridge onto the grand elevated festival square,
 *   loop past stalls and the musical fountain, and climb the red-carpet stairs to the 00:00 Main Stage!
 */
export const SILVESTER_TILES: SilvesterWorldTile[] = [
  // Stage 1: Utcák (0–11) — Ground-level street canyon strictly inside flanking buildings (East → West)!
  { index: 0, x: 24.0, y: S, z: 16.0, type: 'start', stage: 'streets', label: 'RAJT' }, // East Market Square
  { index: 1, x: 19.2, y: S, z: 16.0, type: 'quiz', stage: 'streets' }, // Main Street Canyon
  { index: 2, x: 14.4, y: S, z: 16.0, type: 'activity', stage: 'streets' }, // Between European houses
  { index: 3, x: 9.6, y: S, z: 16.0, type: 'event', stage: 'streets' }, // Entering Crossroads
  { index: 4, x: 4.8, y: S, z: 16.0, type: 'quiz', stage: 'streets' }, // 4-Way Crossroads Center!
  { index: 5, x: 4.8, y: S, z: 11.2, type: 'minigame', stage: 'streets' }, // Turns North up Neon Alley
  { index: 6, x: 0.0, y: S, z: 11.2, type: 'activity', stage: 'streets' }, // Mid-City Café Street
  { index: 7, x: -4.8, y: S, z: 11.2, type: 'quiz', stage: 'streets' }, // Flanking shops & arches
  { index: 8, x: -9.6, y: S, z: 11.2, type: 'event', stage: 'streets' }, // West Crossroads
  { index: 9, x: -14.4, y: S, z: 11.2, type: 'minigame', stage: 'streets' }, // West Party Strip
  { index: 10, x: -19.2, y: S, z: 11.2, type: 'quiz', stage: 'streets' }, // West Avenue corner
  { index: 11, x: -19.2, y: S, z: 6.4, type: 'activity', stage: 'streets' }, // Base of Glass Sky-Lift Tower!

  // Stage 2: Háztetők (12–23) — Distinct skyscraper towers soaring high above the city streets (West → East)!
  { index: 12, x: -19.2, y: 5.2, z: -0.4, type: 'event', stage: 'rooftops', label: 'TETŐK' }, // Tower 1: Ascent landing
  { index: 13, x: -14.0, y: 6.0, z: -1.6, type: 'quiz', stage: 'rooftops' }, // Tower 2: Art-Deco terrace
  { index: 14, x: -8.8, y: 6.8, z: 0.6, type: 'minigame', stage: 'rooftops' }, // Tower 3: Diagonal hop south
  { index: 15, x: -3.6, y: 7.4, z: -0.8, type: 'activity', stage: 'rooftops' }, // Tower 4: Helipad tower
  { index: 16, x: 1.6, y: 6.4, z: -2.4, type: 'quiz', stage: 'rooftops' }, // Tower 5: Rooftop Garden dip
  { index: 17, x: 6.8, y: 7.4, z: -0.6, type: 'event', stage: 'rooftops' }, // Tower 6: Glass Atrium
  { index: 18, x: 12.0, y: 8.2, z: 1.4, type: 'minigame', stage: 'rooftops' }, // Tower 7: DJ Sky Lounge
  { index: 19, x: 17.2, y: 7.1, z: 0.0, type: 'quiz', stage: 'rooftops' }, // Tower 8: Brick Loft & Water Tower
  { index: 20, x: 20.8, y: 7.9, z: -4.4, type: 'activity', stage: 'rooftops' }, // Tower 9: East Penthouse
  { index: 21, x: 20.8, y: 8.5, z: -9.6, type: 'event', stage: 'rooftops' }, // Tower 10: BUÉK Billboard tower
  { index: 22, x: 16.8, y: 8.9, z: -13.6, type: 'quiz', stage: 'rooftops' }, // Tower 11: Corner Spire
  { index: 23, x: 11.6, y: 9.2, z: -14.0, type: 'minigame', stage: 'rooftops' }, // Tower 12: Plaza Bridge Gate

  // Stage 3: Ünnepi tér (24–35) — Grand Elevated Festive Plaza & Red-Carpet 00:00 Main Stage!
  { index: 24, x: 6.0, y: P, z: -14.0, type: 'activity', stage: 'plaza', label: 'TÉR' }, // Plaza East Gate
  { index: 25, x: 1.2, y: P, z: -16.0, type: 'quiz', stage: 'plaza' }, // North Market Walk
  { index: 26, x: -3.6, y: P, z: -16.8, type: 'event', stage: 'plaza' }, // Behind Fountain
  { index: 27, x: -8.4, y: P, z: -16.0, type: 'minigame', stage: 'plaza' }, // NW Fireworks Terrace
  { index: 28, x: -12.8, y: P, z: -13.6, type: 'activity', stage: 'plaza' }, // West Rack Promenade
  { index: 29, x: -14.4, y: P, z: -9.2, type: 'quiz', stage: 'plaza' }, // West Overlook Corner
  { index: 30, x: -12.4, y: P, z: -5.2, type: 'event', stage: 'plaza' }, // South Overlook West
  { index: 31, x: -7.6, y: P, z: -4.8, type: 'minigame', stage: 'plaza' }, // South City-View Balcony
  { index: 32, x: -2.8, y: P, z: -5.2, type: 'quiz', stage: 'plaza' }, // South Overlook East
  { index: 33, x: 1.2, y: P, z: -6.8, type: 'activity', stage: 'plaza' }, // Red-Carpet Foot
  { index: 34, x: 2.6, y: SILVESTER_SURFACE.STAGE_STEP_Y, z: -9.6, type: 'event', stage: 'plaza' }, // Step Landing
  { index: 35, x: 2.6, y: SILVESTER_SURFACE.STAGE_TOP_Y, z: -12.2, type: 'goal', stage: 'plaza', label: '00:00' }, // Grand Main Stage!
];
