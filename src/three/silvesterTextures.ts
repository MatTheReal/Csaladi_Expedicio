import * as THREE from 'three';

/**
 * Procedural 2D Canvas textures for the redesigned New Year's Eve city.
 * Zero external image dependencies; all color maps use SRGBColorSpace + max anisotropy.
 */

export function createBuildingFacadeTexture(
  style: number,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const w = 256;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  let seed = 8821 + style * 1319;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const s = style % 6;

  if (s === 0) {
    // Style 0: Modern Glass Curtain Wall (deep teal-blue steel + luminous amber/cyan offices)
    ctx.fillStyle = '#112238';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#1E3A5F';
    for (let x = 0; x < w; x += 32) ctx.fillRect(x, 0, 4, h);
    for (let y = 0; y < h; y += 28) ctx.fillRect(0, y, w, 4);

    const pal = ['#7DD3FC', '#E0F2FE', '#FDE68A', '#38BDF8', '#FEF3C7'];
    for (let row = 0; row < 18; row++) {
      const floorLit = rand() < 0.7;
      for (let col = 0; col < 8; col++) {
        const wx = 5 + col * 32;
        const wy = 5 + row * 28;
        if (floorLit && rand() < 0.68) {
          ctx.fillStyle = pal[Math.floor(rand() * pal.length)];
          ctx.globalAlpha = 0.68 + rand() * 0.32;
          ctx.fillRect(wx, wy, 25, 21);
          // Subtle blind/interior divider
          ctx.fillStyle = 'rgba(15,23,42,0.22)';
          ctx.fillRect(wx, wy + 12, 25, 2);
        } else {
          ctx.fillStyle = '#0A1424';
          ctx.globalAlpha = 0.85;
          ctx.fillRect(wx, wy, 25, 21);
        }
      }
    }
    ctx.globalAlpha = 1;
  } else if (s === 1) {
    // Style 1: Warm European Sandstone (arched Budapest-inspired windows & cornices)
    ctx.fillStyle = '#3B2F3D';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#534351';
    for (let y = 0; y < h; y += 44) {
      ctx.fillRect(0, y, w, 6);
      ctx.fillStyle = '#2B212D';
      ctx.fillRect(0, y + 6, w, 3);
      ctx.fillStyle = '#534351';
    }
    const pal = ['#FEF08A', '#FDBA74', '#FDE68A', '#FFFBEB'];
    for (let row = 0; row < 11; row++) {
      for (let col = 0; col < 5; col++) {
        const cx = 26 + col * 50;
        const cy = 22 + row * 44;
        const lit = rand() < 0.66;
        ctx.fillStyle = lit ? pal[Math.floor(rand() * pal.length)] : '#191421';
        ctx.globalAlpha = lit ? 0.78 + rand() * 0.22 : 0.9;
        // Arched window top
        ctx.beginPath();
        ctx.arc(cx, cy + 6, 12, Math.PI, 0);
        ctx.lineTo(cx + 12, cy + 28);
        ctx.lineTo(cx - 12, cy + 28);
        ctx.closePath();
        ctx.fill();
        // Window frame cross
        ctx.strokeStyle = '#2A1F2C';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(cx, cy - 6);
        ctx.lineTo(cx, cy + 28);
        ctx.moveTo(cx - 12, cy + 12);
        ctx.lineTo(cx + 12, cy + 12);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  } else if (s === 2) {
    // Style 2: Art-Deco Dark Granite & Gold vertical pinstripes
    ctx.fillStyle = '#181826';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#CA8A04';
    for (let x = 0; x < w; x += 64) {
      ctx.globalAlpha = 0.55;
      ctx.fillRect(x + 2, 0, 4, h);
      ctx.fillRect(x + 58, 0, 3, h);
    }
    ctx.globalAlpha = 1;
    const pal = ['#FDE047', '#FEF9C3', '#F59E0B', '#FCD34D', '#FFFFFF'];
    for (let row = 0; row < 16; row++) {
      for (let col = 0; col < 8; col++) {
        const wx = 10 + col * 31;
        const wy = 10 + row * 31;
        if (rand() < 0.62) {
          ctx.fillStyle = pal[Math.floor(rand() * pal.length)];
          ctx.globalAlpha = 0.72 + rand() * 0.28;
          ctx.fillRect(wx, wy, 14, 22);
        } else {
          ctx.fillStyle = '#0D0E18';
          ctx.globalAlpha = 0.9;
          ctx.fillRect(wx, wy, 14, 22);
        }
      }
    }
    ctx.globalAlpha = 1;
  } else if (s === 3) {
    // Style 3: Cozy Terracotta Brick Loft with industrial loft windows
    ctx.fillStyle = '#4A262E';
    ctx.fillRect(0, 0, w, h);
    // Subtle brick courses
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    for (let y = 0; y < h; y += 12) ctx.fillRect(0, y, w, 1.5);
    const pal = ['#FDBA74', '#FEF08A', '#FB923C', '#FEF3C7', '#A7F3D0'];
    for (let row = 0; row < 10; row++) {
      for (let col = 0; col < 4; col++) {
        const wx = 14 + col * 60;
        const wy = 14 + row * 50;
        const lit = rand() < 0.64;
        ctx.fillStyle = lit ? pal[Math.floor(rand() * pal.length)] : '#1F131A';
        ctx.globalAlpha = lit ? 0.78 + rand() * 0.22 : 0.9;
        ctx.fillRect(wx, wy, 40, 32);
        ctx.strokeStyle = '#2A141A';
        ctx.lineWidth = 3;
        ctx.strokeRect(wx, wy, 40, 32);
        ctx.beginPath();
        ctx.moveTo(wx + 20, wy);
        ctx.lineTo(wx + 20, wy + 32);
        ctx.moveTo(wx, wy + 16);
        ctx.lineTo(wx + 40, wy + 16);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  } else if (s === 4) {
    // Style 4: Vibrant Neon Party Tower (violet/navy + magenta/cyan light ribbons)
    ctx.fillStyle = '#1E1436';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 64) {
      ctx.fillStyle = y % 128 === 0 ? '#E879F9' : '#22D3EE';
      ctx.globalAlpha = 0.75;
      ctx.fillRect(0, y, w, 4);
    }
    ctx.globalAlpha = 1;
    const pal = ['#F472B6', '#C084FC', '#38BDF8', '#FEF08A', '#2DD4BF'];
    for (let row = 0; row < 16; row++) {
      for (let col = 0; col < 6; col++) {
        const wx = 10 + col * 41;
        const wy = 10 + row * 32;
        if (rand() < 0.65) {
          ctx.fillStyle = pal[Math.floor(rand() * pal.length)];
          ctx.globalAlpha = 0.72 + rand() * 0.28;
          ctx.fillRect(wx, wy, 28, 16);
        } else {
          ctx.fillStyle = '#100B22';
          ctx.globalAlpha = 0.88;
          ctx.fillRect(wx, wy, 28, 16);
        }
      }
    }
    ctx.globalAlpha = 1;
  } else {
    // Style 5: Modern Residential Concrete Tower with glowing balconies & fairy lights
    ctx.fillStyle = '#242A3E';
    ctx.fillRect(0, 0, w, h);
    const pal = ['#FEF08A', '#FDE68A', '#FFFBEB', '#BAE6FD', '#FDBA74'];
    for (let row = 0; row < 12; row++) {
      const y = 10 + row * 42;
      // Balcony slab
      ctx.fillStyle = '#3B425B';
      ctx.fillRect(0, y + 26, w, 6);
      // Warm fairy-light dots along every other balcony!
      if (row % 2 === 0) {
        for (let fx = 8; fx < w; fx += 18) {
          ctx.fillStyle = fx % 36 === 8 ? '#FEF08A' : '#38BDF8';
          ctx.fillRect(fx, y + 24, 4, 4);
        }
      }
      for (let col = 0; col < 4; col++) {
        const wx = 14 + col * 62;
        const lit = rand() < 0.6;
        ctx.fillStyle = lit ? pal[Math.floor(rand() * pal.length)] : '#111625';
        ctx.globalAlpha = lit ? 0.76 + rand() * 0.24 : 0.9;
        ctx.fillRect(wx, y, 42, 24);
      }
    }
    ctx.globalAlpha = 1;
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createAsphaltTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#1B2235';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle wet tire-track sheen streaks reflecting party lights
  const g1 = ctx.createLinearGradient(0, 0, 0, 256);
  g1.addColorStop(0.0, 'rgba(30,41,59,0.2)');
  g1.addColorStop(0.26, 'rgba(56,189,248,0.08)');
  g1.addColorStop(0.5, 'rgba(15,23,42,0.16)');
  g1.addColorStop(0.74, 'rgba(250,204,21,0.08)');
  g1.addColorStop(1.0, 'rgba(30,41,59,0.2)');
  ctx.fillStyle = g1;
  ctx.fillRect(0, 0, 256, 256);

  // Fine asphalt speckle for nighttime wet sheen readability
  for (let i = 0; i < 2400; i++) {
    const x = (i * 97) % 256;
    const y = (i * 53 + Math.floor(i / 4) * 19) % 256;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.18)';
    ctx.fillRect(x, y, 2, 2);
  }
  // Crisp curb edges
  ctx.fillStyle = 'rgba(203,213,225,0.22)';
  ctx.fillRect(0, 0, 256, 7);
  ctx.fillRect(0, 249, 256, 7);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createSidewalkTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#475569';
  ctx.fillRect(0, 0, 256, 256);

  // Interlocking stone sidewalk slabs (Gehwegplatten)
  const cols = 4;
  const rows = 4;
  const cw = 256 / cols;
  const ch = 256 / rows;
  const tones = ['#515E76', '#46526A', '#58667E', '#3F4B63'];
  for (let r = 0; r < rows; r++) {
    const offset = r % 2 === 1 ? cw * 0.5 : 0;
    for (let col = -1; col <= cols; col++) {
      ctx.fillStyle = tones[(r * 3 + col + 4) % tones.length];
      ctx.fillRect(col * cw + offset + 3, r * ch + 3, cw - 6, ch - 6);
      // Warm-cool chamfer highlight
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(col * cw + offset + 3, r * ch + 3, cw - 6, 3);
      ctx.fillStyle = 'rgba(0,0,0,0.2)';
      ctx.fillRect(col * cw + offset + 3, r * ch + ch - 6, cw - 6, 3);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createCentralPlazaTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#332C4D';
  ctx.fillRect(0, 0, 512, 512);

  // Classic European cobblestone fan-grid with golden border inlay
  const step = 32;
  const tones = ['#3D355B', '#302949', '#463C66', '#2B2442'];
  for (let r = 0; r < 16; r++) {
    const shift = r % 2 === 1 ? 16 : 0;
    for (let col = -1; col <= 16; col++) {
      ctx.fillStyle = tones[(r * 5 + col * 3 + 32) % tones.length];
      ctx.fillRect(col * step + shift + 2, r * step + 2, step - 4, step - 4);
    }
  }

  // Ornate concentric compass rings in warm gold & soft ice blue
  ctx.strokeStyle = 'rgba(250, 204, 21, 0.55)';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(256, 256, 210, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(125, 211, 252, 0.45)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(256, 256, 155, 0, Math.PI * 2);
  ctx.stroke();

  // 8-point star mosaic
  ctx.fillStyle = 'rgba(253, 224, 71, 0.25)';
  ctx.beginPath();
  for (let i = 0; i < 16; i++) {
    const ang = (i / 16) * Math.PI * 2;
    const rad = i % 2 === 0 ? 135 : 54;
    const px = 256 + Math.cos(ang) * rad;
    const py = 256 + Math.sin(ang) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createCityBlockGroundTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#192038';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle urban paving grid & glowing courtyard strips so outer ground never looks blank
  ctx.strokeStyle = 'rgba(100,116,139,0.22)';
  ctx.lineWidth = 3;
  for (let i = 0; i <= 512; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(51,65,85,0.24)';
  for (let r = 0; r < 8; r++) {
    for (let col = 0; col < 8; col++) {
      if ((r + col) % 2 === 0) {
        ctx.fillRect(col * 64 + 6, r * 64 + 6, 52, 52);
      }
    }
  }
  // Tiny ambient city sparkle flecks
  for (let i = 0; i < 420; i++) {
    const x = (i * 131) % 512;
    const y = (i * 71) % 512;
    ctx.fillStyle = i % 5 === 0 ? 'rgba(253,224,71,0.12)' : 'rgba(56,189,248,0.09)';
    ctx.fillRect(x, y, 3, 3);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(18, 18);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createNeonBladeTexture(
  word: string,
  accent: string,
  bgHex: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 384;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 128, 384);

  // Bright double neon border
  ctx.strokeStyle = accent;
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 112, 368);
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 3;
  ctx.strokeRect(14, 14, 100, 356);

  // Stacked vertical lettering
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = accent;
  const letters = word.split('');
  const stepY = 300 / Math.max(1, letters.length);
  const fontSize = letters.length >= 6 ? 42 : 52;
  ctx.font = `900 ${fontSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
  letters.forEach((ch, idx) => {
    const cy = 44 + stepY * (idx + 0.5);
    ctx.shadowColor = accent;
    ctx.shadowBlur = 12;
    ctx.fillText(ch, 64, cy);
  });
  ctx.shadowBlur = 0;

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createPlazaPavingTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#2B224A';
  ctx.fillRect(0, 0, 512, 512);

  // Warm checkerboard slate stone tiles with gold grouting
  const step = 64;
  for (let r = 0; r < 8; r++) {
    for (let col = 0; col < 8; col++) {
      ctx.fillStyle = (r + col) % 2 === 0 ? '#312654' : '#251D43';
      ctx.fillRect(col * step + 2, r * step + 2, step - 4, step - 4);
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.2)';
      ctx.lineWidth = 2;
      ctx.strokeRect(col * step + 2, r * step + 2, step - 4, step - 4);
    }
  }
  // Subtle central gold medallion ring
  ctx.strokeStyle = 'rgba(253, 224, 71, 0.38)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(256, 256, 170, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1.5);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createBillboardTexture(
  text: string,
  subtext: string,
  bgA: string,
  bgB: string,
  accent: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 192;
  const ctx = c.getContext('2d')!;

  const g = ctx.createLinearGradient(0, 0, 512, 192);
  g.addColorStop(0, bgA);
  g.addColorStop(1, bgB);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 192);

  // Glowing LED border
  ctx.strokeStyle = accent;
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, 492, 172);

  // Festive corner sparkles
  ctx.fillStyle = '#FFFFFF';
  [
    [40, 42],
    [472, 42],
    [40, 150],
    [472, 150],
  ].forEach(([sx, sy]) => {
    ctx.beginPath();
    ctx.arc(sx, sy, 6, 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 72px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(text, 256, 82);

  ctx.fillStyle = accent;
  ctx.font = '800 32px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(subtext, 256, 140);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createAwningTexture(
  colorA: string,
  colorB: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const stripes = 8;
  const sw = 256 / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? colorA : colorB;
    ctx.fillRect(i * sw, 0, sw, 128);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createHelipadTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#334155';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = '#FACC15';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(128, 128, 102, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#FEF08A';
  ctx.font = '900 132px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('H', 128, 134);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createTwilightSkyTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0.0, '#090D24');
  g.addColorStop(0.32, '#141B46');
  g.addColorStop(0.55, '#2E1A5E');
  g.addColorStop(0.72, '#58215F');
  g.addColorStop(0.84, '#2A1D45');
  g.addColorStop(1.0, '#121830');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 32, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createTileDiscTexture(
  label: string,
  fillHex: string,
  textHex: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = fillHex;
  ctx.fillRect(0, 0, 256, 256);

  // Inner subtle radial sheen
  const g = ctx.createRadialGradient(96, 86, 12, 128, 128, 128);
  g.addColorStop(0, 'rgba(255,255,255,0.28)');
  g.addColorStop(0.6, 'rgba(255,255,255,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.24)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(255,255,255,0.58)';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(128, 128, 108, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = textHex;
  ctx.font = '900 60px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 128, 132);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}
