import { BOARD_HEIGHT, BOARD_TILES, BOARD_WIDTH } from '../data/board';
import type { BoardTile } from '../types/game';

/** Expanded playable trail footprint for an even grander, more spacious 3D expedition board */
export const WORLD_W = 48;
export const WORLD_D = 28;

/** Massive frameless terrain extending seamlessly to the far horizon in every direction (360°) */
export const TERRAIN_SIZE_X = 320;
export const TERRAIN_SIZE_Z = 280;

export interface WorldTile {
  index: number;
  x: number;
  y: number;
  z: number;
  tile: BoardTile;
}

/** Convert 2D board coords (0..1600, 0..900) to centered 3D world (X, Z) */
export function boardToWorldXZ(bx: number, by: number): { x: number; z: number } {
  const x = (bx / BOARD_WIDTH - 0.5) * WORLD_W;
  const z = (by / BOARD_HEIGHT - 0.5) * WORLD_D;
  return { x, z };
}

/** Deterministic smooth value noise for natural terrain relief */
function hash2(x: number, z: number): number {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function smoothNoise(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

export function fbm(x: number, z: number): number {
  return (
    smoothNoise(x * 0.09, z * 0.09) * 0.58 +
    smoothNoise(x * 0.21 + 7.1, z * 0.21 - 3.4) * 0.28 +
    smoothNoise(x * 0.45 - 2.3, z * 0.45 + 5.7) * 0.14
  );
}

/** Center X of the winding icy winter brook extending endlessly south & north */
export function riverCenterXAtZ(z: number): number {
  return -2.2 + Math.sin(z * 0.14 + 0.35) * 2.1 - (z / WORLD_D) * 2.9;
}

/** Signed distance to the river centerline */
export function riverDistanceAt(x: number, z: number): number {
  return Math.abs(x - riverCenterXAtZ(z));
}

export const WATER_LEVEL = -0.34;

/**
 * Single source of truth for endless 360° snowy alpine terrain elevation.
 * The enlarged playable valley nestles cleanly inside gentle hills rising into surrounding mountains.
 */
export function groundHeightAt(x: number, z: number): number {
  const n = fbm(x, z);
  const broad = fbm(x * 0.28 - 5.2, z * 0.28 + 8.4);

  // Base rolling snowy valley rising gently northward for natural amphitheater sightlines
  const northSlope = Math.max(0, (-z + 4.5) / 18.0);
  let h = 0.06 + northSlope * 0.68 + (n - 0.5) * 0.3;

  // Gentle forest hills on east/middle-right
  const forestDist = Math.hypot((x - 14.0) / 10.5, (z - 0.6) / 7.8);
  if (forestDist < 1.25) {
    h += Math.max(0, 1 - forestDist / 1.25) * 0.56;
  }

  // Alpine mountain uplift in upper-left
  const mtnDist = Math.hypot((x + 13.0) / 13.0, (z + 8.6) / 7.2);
  if (mtnDist < 1.25) {
    const t = 1 - mtnDist / 1.25;
    h += t * t * 2.1;
  }

  // Golden sunlit Christmas summit terrace around goal tile (35)
  const goalXZ = boardToWorldXZ(BOARD_TILES[35].x, BOARD_TILES[35].y);
  const summitDist = Math.hypot((x - goalXZ.x) / 9.2, (z - goalXZ.z) / 6.0);
  if (summitDist < 1.25) {
    const t = Math.max(0, Math.min(1, 1 - summitDist / 1.25));
    h = h * (1 - t) + 1.62 * t;
  }

  // Beyond the playable trail, smoothly roll outward into endless 360° hills & mountain foothills
  const outX = Math.max(0, Math.abs(x) - (WORLD_W * 0.5 + 3.0)) / 36;
  const outZ = Math.max(0, Math.abs(z) - (WORLD_D * 0.5 + 3.0)) / 30;
  const outDist = Math.hypot(outX, outZ);
  if (outDist > 0) {
    const w = Math.min(1.8, outDist);
    // Keep southern foreground valley gently low near the camera, rising smoothly farther out
    const southGentle =
      z > WORLD_D * 0.5 && z < 46
        ? 0.16 + ((z - WORLD_D * 0.5) / (46 - WORLD_D * 0.5)) * 0.55
        : 1.0;
    h += w * w * (2.6 + broad * 10.5) * southGentle;
  }

  // Carve the continuous winding winter brook running way past the board in both directions
  if (z > -46) {
    const northFade = Math.min(1, (z + 46) / 6.0);
    const rd = riverDistanceAt(x, z);
    const halfWidth = 2.35;
    if (rd < halfWidth + 1.8) {
      const bank = Math.max(0, Math.min(1, 1 - (rd - 0.65) / (halfWidth + 1.15)));
      const carve = bank * bank * (3 - 2 * bank) * 1.3 * northFade;
      h = Math.min(h, h - carve * 0.9);
      if (rd < halfWidth * 0.72) {
        h = Math.min(h, WATER_LEVEL - 0.38 * northFade);
      }
    }
  }

  return h;
}

/**
 * Tile resting height — raised clearly above surrounding terrain so no hill ever clips a tile.
 */
export function tileHeightAt(tile: BoardTile): number {
  const { x, z } = boardToWorldXZ(tile.x, tile.y);
  if (tile.index === 18) return 0.76;
  if (tile.index === 19) return 1.12;
  if (tile.index === 20) return 0.8;
  // Sample slight neighborhood max so pedestal top clears nearby slopes cleanly
  const sampleMax = Math.max(
    groundHeightAt(x, z),
    groundHeightAt(x + 0.9, z),
    groundHeightAt(x - 0.9, z),
    groundHeightAt(x, z + 0.9),
    groundHeightAt(x, z - 0.9),
    WATER_LEVEL + 0.58
  );
  return sampleMax + 0.16;
}

export const WORLD_TILES: WorldTile[] = BOARD_TILES.map((tile) => {
  const { x, z } = boardToWorldXZ(tile.x, tile.y);
  return {
    index: tile.index,
    x,
    y: tileHeightAt(tile),
    z,
    tile,
  };
});

/** Determine crisp winter-Christmas biome tint RGB for vertex coloring the endless terrain */
export function terrainColorAt(x: number, z: number, h: number): [number, number, number] {
  const n = (fbm(x * 1.1 + 4, z * 1.1 - 2) - 0.5) * 0.06;

  // Frosty riverbanks / pebbles
  if (z > -46 && riverDistanceAt(x, z) < 3.15 && h < WATER_LEVEL + 0.24) {
    return [0.76 + n, 0.83 + n, 0.89 + n];
  }

  // Steep distant rocky cliff faces peek through deep snow
  if (h > 4.6 && h < 8.4) {
    return [0.68 + n, 0.74 + n, 0.82 + n];
  }

  // High snowcaps gleaming crisp white-blue
  if (h >= 8.4 || (x < -3.0 && z < -4.0 && h > 1.85)) {
    return [0.94 + n * 0.3, 0.97 + n * 0.2, 0.99];
  }

  // Warm sunlit golden-cream snow terrace around Christmas Summit (Goal 35)
  if (x > 3.6 && z < -5.5 && Math.abs(x) < 28 && Math.abs(z) < 22) {
    return [0.95 + n * 0.4, 0.92 + n * 0.4, 0.82 + n * 0.3];
  }

  // Frosted pine-forest floor (soft cool snowy moss peeking under snow)
  if (x > 2.8 && z >= -5.5 && z < 5.2 && Math.abs(x) < 42) {
    return [0.73 + n, 0.82 + n, 0.78 + n];
  }

  // Sunlit snowy winter meadow across the foreground and endless 360° horizon
  const warmSun = Math.max(0, Math.min(1, (z + 6) / 48));
  return [
    0.87 + warmSun * 0.05 + n,
    0.92 + warmSun * 0.03 + n,
    0.96 - warmSun * 0.02 + n,
  ];
}
