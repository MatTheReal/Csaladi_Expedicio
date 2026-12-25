import * as THREE from 'three';
import { TILE_META } from '../data/board';
import type { BoardTile } from '../types/game';

/** Create a warm walnut wood grain albedo texture for the board frame and bridges */
export function createWoodTexture(maxAnisotropy: number, baseHex = '#6D4830', grainHex = '#4B2E1B'): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = grainHex;
  for (let i = 0; i < 64; i++) {
    const y = (i / 64) * size + (Math.sin(i * 1.7) * 3);
    ctx.globalAlpha = 0.12 + (i % 5) * 0.03;
    ctx.lineWidth = 1.2 + (i % 3) * 0.8;
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= size; x += 32) {
      ctx.lineTo(x, y + Math.sin(x * 0.04 + i) * 3.2);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/** Create crisp high-contrast procedural top face texture for a board tile medallion */
export function createTileFaceTexture(tile: BoardTile, maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const meta = TILE_META[tile.type];

  // Outer warm cream rim
  ctx.fillStyle = '#FFFBF2';
  ctx.fillRect(0, 0, size, size);

  // Inner saturated medallion disc
  ctx.beginPath();
  ctx.arc(128, 128, 114, 0, Math.PI * 2);
  ctx.fillStyle = meta.fill;
  ctx.fill();

  // Subtle top glossy highlight arc
  const grad = ctx.createRadialGradient(96, 80, 12, 128, 128, 116);
  grad.addColorStop(0, 'rgba(255,255,255,0.28)');
  grad.addColorStop(0.55, 'rgba(255,255,255,0)');
  grad.addColorStop(1, 'rgba(0,0,0,0.22)');
  ctx.fillStyle = grad;
  ctx.fill();

  // Crisp inner ring
  ctx.beginPath();
  ctx.arc(128, 128, 108, 0, Math.PI * 2);
  ctx.strokeStyle = meta.stroke;
  ctx.lineWidth = 8;
  ctx.stroke();

  // Draw bold high-contrast glyph shifted slightly upward so number sits cleanly below
  ctx.save();
  ctx.translate(128, tile.type === 'start' || tile.type === 'goal' ? 106 : 108);
  ctx.strokeStyle = '#FFFFFF';
  ctx.fillStyle = '#FFFFFF';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (tile.type === 'quiz') {
    ctx.font = '900 104px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('?', 0, 4);
  } else if (tile.type === 'activity') {
    // Expressive smiling mask glyph
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(-40, -28);
    ctx.lineTo(40, -28);
    ctx.lineTo(40, 2);
    ctx.quadraticCurveTo(40, 38, 0, 46);
    ctx.quadraticCurveTo(-40, 38, -40, 2);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-16, -6, 6, 0, Math.PI * 2);
    ctx.arc(16, -6, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 10, 18, 0.2 * Math.PI, 0.8 * Math.PI);
    ctx.stroke();
  } else if (tile.type === 'minigame') {
    // Classic gamepad silhouette
    ctx.beginPath();
    ctx.roundRect(-48, -24, 96, 50, 24);
    ctx.fill();
    ctx.strokeStyle = '#0D9488';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(-30, 1);
    ctx.lineTo(-10, 1);
    ctx.moveTo(-20, -9);
    ctx.lineTo(-20, 11);
    ctx.stroke();
    ctx.fillStyle = '#0D9488';
    ctx.beginPath();
    ctx.arc(18, -6, 6.5, 0, Math.PI * 2);
    ctx.arc(31, 6, 6.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (tile.type === 'event') {
    // Compass 4-point star
    ctx.fillStyle = '#FEF08A';
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(0, -48);
    ctx.lineTo(14, -14);
    ctx.lineTo(48, 0);
    ctx.lineTo(14, 14);
    ctx.lineTo(0, 48);
    ctx.lineTo(-14, 14);
    ctx.lineTo(-48, 0);
    ctx.lineTo(-14, -14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (tile.type === 'start') {
    // Expedition tent
    ctx.fillStyle = '#B45309';
    ctx.strokeStyle = '#78350F';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(-48, 30);
    ctx.lineTo(0, -42);
    ctx.lineTo(48, 30);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#451A03';
    ctx.beginPath();
    ctx.moveTo(-16, 30);
    ctx.lineTo(0, -2);
    ctx.lineTo(16, 30);
    ctx.closePath();
    ctx.fill();
  } else if (tile.type === 'goal') {
    // Golden crown
    ctx.fillStyle = '#78350F';
    ctx.strokeStyle = '#FFFBEB';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(-42, 28);
    ctx.lineTo(-50, -20);
    ctx.lineTo(-18, 2);
    ctx.lineTo(0, -38);
    ctx.lineTo(18, 2);
    ctx.lineTo(50, -20);
    ctx.lineTo(42, 28);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();

  // Tile index / RAJT / CÉL label plaque
  if (tile.type === 'start' || tile.type === 'goal') {
    ctx.fillStyle = meta.text;
    ctx.font = '900 40px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(tile.label ?? '', 128, 188);
  } else {
    ctx.fillStyle = '#FFFBF2';
    ctx.strokeStyle = meta.stroke;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.roundRect(84, 162, 88, 52, 22);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1E241E';
    ctx.font = '900 34px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(tile.index), 128, 190);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/** Create crisp recessed ivory dice face texture (1–6) with classic crimson pip on 1 */
export function createDiceFaceTexture(value: number, maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Warm lacquered ivory base with subtle rounded inner shading
  const bgGrad = ctx.createRadialGradient(110, 96, 18, 128, 128, 180);
  bgGrad.addColorStop(0, '#FFFEF9');
  bgGrad.addColorStop(0.72, '#F7EFE0');
  bgGrad.addColorStop(1, '#E2D4B7');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, size, size);

  // Subtle gold/warm inlay border
  ctx.strokeStyle = 'rgba(180, 140, 82, 0.35)';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.roundRect(14, 14, size - 28, size - 28, 36);
  ctx.stroke();

  const pips: Record<number, Array<[number, number]>> = {
    1: [[128, 128]],
    2: [
      [70, 70],
      [186, 186],
    ],
    3: [
      [70, 70],
      [128, 128],
      [186, 186],
    ],
    4: [
      [70, 70],
      [186, 70],
      [70, 186],
      [186, 186],
    ],
    5: [
      [70, 70],
      [186, 70],
      [128, 128],
      [70, 186],
      [186, 186],
    ],
    6: [
      [72, 62],
      [184, 62],
      [72, 128],
      [184, 128],
      [72, 194],
      [184, 194],
    ],
  };

  const radius = value === 1 ? 30 : 22;
  const isOne = value === 1;
  (pips[value] ?? pips[1]).forEach(([px, py]) => {
    // Soft rim shadow inside recessed dimple
    ctx.beginPath();
    ctx.arc(px, py, radius + 3, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(120, 95, 65, 0.25)';
    ctx.fill();

    // Pip body gradient
    const pg = ctx.createRadialGradient(px - radius * 0.25, py - radius * 0.25, 2, px, py, radius);
    if (isOne) {
      pg.addColorStop(0, '#EF4444');
      pg.addColorStop(0.7, '#B91C1C');
      pg.addColorStop(1, '#7F1D1D');
    } else {
      pg.addColorStop(0, '#3F3A36');
      pg.addColorStop(0.75, '#1B1815');
      pg.addColorStop(1, '#090807');
    }
    ctx.beginPath();
    ctx.arc(px, py, radius, 0, Math.PI * 2);
    ctx.fillStyle = pg;
    ctx.fill();

    // Specular dimple highlight
    ctx.beginPath();
    ctx.arc(px - radius * 0.3, py - radius * 0.3, radius * 0.22, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fill();
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/** Create gleaming royal brushed-gold dice face texture for Santa's Golden Die (4–6) */
export function createGoldenDiceFaceTexture(value: number, maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Rich brushed gold gradient base
  const bgGrad = ctx.createRadialGradient(96, 80, 14, 128, 128, 195);
  bgGrad.addColorStop(0, '#FFFBEB');
  bgGrad.addColorStop(0.28, '#FDE047');
  bgGrad.addColorStop(0.68, '#D97706');
  bgGrad.addColorStop(1, '#92400E');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, size, size);

  // Subtle metallic sheen streaks
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  for (let i = 0; i < 16; i++) {
    ctx.lineWidth = 4 + (i % 3) * 3;
    ctx.beginPath();
    ctx.moveTo(-20, i * 22);
    ctx.lineTo(size + 20, i * 22 - 48);
    ctx.stroke();
  }

  // Ornate double filigree frame
  ctx.strokeStyle = 'rgba(120, 53, 15, 0.65)';
  ctx.lineWidth = 12;
  ctx.beginPath();
  ctx.roundRect(12, 12, size - 24, size - 24, 38);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(254, 249, 195, 0.85)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(22, 22, size - 44, size - 44, 30);
  ctx.stroke();

  // Golden pips mapping (only 4, 5, 6 appear on the Golden Die — plus 1..3 fallback)
  const pips: Record<number, Array<[number, number]>> = {
    1: [[128, 128]],
    2: [[72, 72], [184, 184]],
    3: [[72, 72], [128, 128], [184, 184]],
    4: [[74, 74], [182, 74], [74, 182], [182, 182]],
    5: [[72, 72], [184, 72], [128, 128], [72, 184], [184, 184]],
    6: [[74, 64], [182, 64], [74, 128], [182, 128], [74, 192], [182, 192]],
  };

  const radius = 24;
  (pips[value] ?? pips[6]).forEach(([px, py]) => {
    // Deep recessed ruby-crimson jewel pip setting
    ctx.beginPath();
    ctx.arc(px, py, radius + 5, 0, Math.PI * 2);
    ctx.fillStyle = '#78350F';
    ctx.fill();

    const pg = ctx.createRadialGradient(px - 6, py - 6, 3, px, py, radius);
    pg.addColorStop(0, '#FFF1F2');
    pg.addColorStop(0.28, '#DC2626');
    pg.addColorStop(0.8, '#991B1B');
    pg.addColorStop(1, '#450A0A');
    ctx.beginPath();
    ctx.arc(px, py, radius, 0, Math.PI * 2);
    ctx.fillStyle = pg;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(px - 7, py - 7, 5.5, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.fill();
  });

  // Corner sparkles on 6
  if (value === 6) {
    ctx.fillStyle = '#FFFBEB';
    [[128, 38], [128, 218]].forEach(([sx, sy]) => {
      ctx.beginPath();
      ctx.moveTo(sx, sy - 9);
      ctx.lineTo(sx + 3, sy - 3);
      ctx.lineTo(sx + 9, sy);
      ctx.lineTo(sx + 3, sy + 3);
      ctx.lineTo(sx, sy + 9);
      ctx.lineTo(sx - 3, sy + 3);
      ctx.lineTo(sx - 9, sy);
      ctx.lineTo(sx - 3, sy - 3);
      ctx.closePath();
      ctx.fill();
    });
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/** Create crisp circular monogram disc texture mounted atop each 3D pawn */
export function createPawnBadgeTexture(initials: string, bgHex: string, darkHex: string, maxAnisotropy: number): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#FFFBF2';
  ctx.fillRect(0, 0, size, size);

  ctx.beginPath();
  ctx.arc(64, 64, 56, 0, Math.PI * 2);
  ctx.fillStyle = bgHex;
  ctx.fill();

  ctx.lineWidth = 6;
  ctx.strokeStyle = darkHex;
  ctx.stroke();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 50px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(initials, 64, 68);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/** Soft radial contact shadow decal texture */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(18, 22, 14, 0.55)');
  grad.addColorStop(0.55, 'rgba(18, 22, 14, 0.22)');
  grad.addColorStop(1, 'rgba(18, 22, 14, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Procedural shimmering frosty winter water texture */
export function createWaterTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const g = ctx.createLinearGradient(0, 0, size, size);
  g.addColorStop(0, '#0E7490');
  g.addColorStop(0.5, '#0284C7');
  g.addColorStop(1, '#7DD3FC');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(240, 249, 255, 0.58)';
  ctx.lineCap = 'round';
  for (let i = 0; i < 28; i++) {
    const x = (i * 57) % size;
    const y = (i * 83) % size;
    ctx.lineWidth = 3 + (i % 3) * 1.5;
    ctx.beginPath();
    ctx.moveTo(x - 16, y);
    ctx.quadraticCurveTo(x, y - 7, x + 22, y + 4);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 14);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/** Create warm festive snowy cobblestone road texture with subtle golden trim */
export function createTrailTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#EFE6D2';
  ctx.fillRect(0, 0, size, size);

  // Subtle warm cobblestone flecks & frost sparkles
  for (let i = 0; i < 95; i++) {
    ctx.fillStyle =
      i % 3 === 0
        ? 'rgba(255, 255, 255, 0.58)'
        : i % 2 === 0
          ? 'rgba(155, 118, 76, 0.16)'
          : 'rgba(180, 145, 95, 0.12)';
    const x = (i * 73) % size;
    const y = (i * 127) % size;
    ctx.beginPath();
    ctx.arc(x, y, 2.5 + (i % 4), 0, Math.PI * 2);
    ctx.fill();
  }

  // Warm pine/gold border kerbs
  ctx.fillStyle = '#6E4C31';
  ctx.fillRect(0, 0, size, 22);
  ctx.fillRect(0, size - 22, size, 22);
  ctx.fillStyle = 'rgba(254, 240, 138, 0.48)';
  ctx.fillRect(0, 22, size, 6);
  ctx.fillRect(0, size - 28, size, 6);

  // Center trail stitches
  ctx.fillStyle = 'rgba(168, 120, 62, 0.42)';
  ctx.fillRect(42, size / 2 - 5, 110, 10);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/** Soft glowing circular snowflake sprite texture for 3D falling snow */
export function createSnowflakeTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 28);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.55, 'rgba(240, 249, 255, 0.85)');
  grad.addColorStop(1, 'rgba(240, 249, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
