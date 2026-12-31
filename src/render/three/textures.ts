import * as THREE from 'three';
import { DAILY_SPECIALS } from '../../data/menus';
import type { DailySpecialId } from '../../types/game';

function configureTexture(tex: THREE.CanvasTexture, repeatX = 1, repeatY = 1): THREE.CanvasTexture {
  tex.colorSpace = THREE.SRGBColorSpace;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Dining Hall: Large square warm-greige café porcelain tiles with rich subtle shade variation & crisp grout
 */
export function createHallFloorTexture(repeatX = 11, repeatY = 7.5): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  const step = 128;
  const shades = ['#b4aa9d', '#aaa093', '#b8ae9f', '#ada396'];
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 2; col++) {
      const x = col * step;
      const y = row * step;
      const grad = ctx.createLinearGradient(x, y, x + step, y + step);
      grad.addColorStop(0, shades[row * 2 + col]);
      grad.addColorStop(1, row === col ? '#a59b8e' : '#b2a79a');
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, step, step);

      // Subtle inner bevel highlight for miniature tile tactility
      ctx.strokeStyle = 'rgba(255, 248, 236, 0.14)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 3, y + 3, step - 6, step - 6);
    }
  }

  // Soft ceramic grain flecks
  for (let i = 0; i < 180; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 249, 238, 0.055)' : 'rgba(65, 55, 45, 0.04)';
    ctx.fillRect((i * 59) % 256, (i * 97) % 256, 3, 2);
  }

  // Crisp grout lines
  ctx.strokeStyle = 'rgba(66, 56, 48, 0.44)';
  ctx.lineWidth = 2.6;
  ctx.strokeRect(1, 1, step - 2, step - 2);
  ctx.strokeRect(step + 1, 1, step - 2, step - 2);
  ctx.strokeRect(1, step + 1, step - 2, step - 2);
  ctx.strokeRect(step + 1, step + 1, step - 2, step - 2);

  return configureTexture(new THREE.CanvasTexture(c), repeatX, repeatY);
}

/**
 * Kitchen: Clean warm-tinted light-gray commercial non-slip flooring
 */
export function createKitchenFloorTexture(repeatX = 8, repeatY = 5): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#e5e7ea';
  ctx.fillRect(0, 0, 256, 256);

  const step = 64;
  ctx.strokeStyle = '#c8cfd6';
  ctx.lineWidth = 2;
  for (let y = 0; y < 256; y += step) {
    for (let x = 0; x < 256; x += step) {
      ctx.fillStyle = (x / step + y / step) % 2 === 0 ? '#e7eaed' : '#dfe3e8';
      ctx.fillRect(x, y, step, step);
      ctx.strokeRect(x + 1, y + 1, step - 2, step - 2);
      ctx.fillStyle = 'rgba(128, 140, 152, 0.16)';
      ctx.fillRect(x + 16, y + 16, 3, 3);
      ctx.fillRect(x + 44, y + 44, 3, 3);
    }
  }
  return configureTexture(new THREE.CanvasTexture(c), repeatX, repeatY);
}

/**
 * Brushed Stainless Steel Hairline Texture (for countertops & kitchen equipment tops)
 */
export function createStainlessHairlineTexture(repeatX = 1, repeatY = 1): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 256, 128);
  grad.addColorStop(0, '#dde4ec');
  grad.addColorStop(0.45, '#cfd8e2');
  grad.addColorStop(0.75, '#e2e8f0');
  grad.addColorStop(1, '#c8d2dd');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 128);

  // Fine horizontal brushed hairline streaks
  for (let y = 0; y < 128; y += 2) {
    const bright = (y * 17) % 5 === 0;
    ctx.fillStyle = bright ? 'rgba(255, 255, 255, 0.18)' : 'rgba(90, 106, 125, 0.08)';
    ctx.fillRect(0, y, 256, 1);
  }

  // Subtle metallic edge highlight
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
  ctx.lineWidth = 3;
  ctx.strokeRect(2, 2, 252, 124);

  return configureTexture(new THREE.CanvasTexture(c), repeatX, repeatY);
}

/**
 * Kitchen Cabinet Front Texture (subtle door panels & drawer division seams)
 */
export function createCabinetFrontTexture(baseHex = '#cbd4df'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 128);

  // Soft vertical shading
  const shade = ctx.createLinearGradient(0, 0, 0, 128);
  shade.addColorStop(0, 'rgba(255,255,255,0.16)');
  shade.addColorStop(1, 'rgba(40,52,66,0.12)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, 256, 128);

  // Top utility drawer + twin lower cabinet doors
  ctx.strokeStyle = 'rgba(58, 70, 86, 0.48)';
  ctx.lineWidth = 3;
  ctx.strokeRect(8, 8, 240, 32);
  ctx.strokeRect(8, 48, 116, 72);
  ctx.strokeRect(132, 48, 116, 72);

  // Toy-like bright inner lip highlight
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(10, 10, 236, 28);
  ctx.strokeRect(10, 50, 112, 68);
  ctx.strokeRect(134, 50, 112, 68);

  return configureTexture(new THREE.CanvasTexture(c), 1, 1);
}

/**
 * Warm Honey-Oak Cutting Board Texture (with subtle groove & woodgrain)
 */
export function createCuttingBoardTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#e5be8a';
  ctx.fillRect(0, 0, 128, 256);

  // Warm plank bands
  const planks = ['#e6c08c', '#dfb47c', '#e9c695', '#dcb076'];
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = planks[i];
    ctx.fillRect(i * 32, 0, 32, 256);
    ctx.strokeStyle = 'rgba(138, 92, 45, 0.22)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(i * 32, 0);
    ctx.lineTo(i * 32, 256);
    ctx.stroke();
  }

  // Subtle wood grain waves
  ctx.strokeStyle = 'rgba(160, 108, 52, 0.22)';
  for (let i = 0; i < 14; i++) {
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    const x = 6 + i * 9;
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(x + 4, 85, x - 4, 170, x, 256);
    ctx.stroke();
  }

  // Juice groove border
  ctx.strokeStyle = 'rgba(140, 88, 38, 0.34)';
  ctx.lineWidth = 3;
  ctx.strokeRect(9, 9, 110, 238);

  return configureTexture(new THREE.CanvasTexture(c), 1, 1);
}

/**
 * Tomato Slice Cross-Section Texture (juicy red rim + radial seed pockets!)
 */
export function createTomatoSliceTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#e63936';
  ctx.fillRect(0, 0, 128, 128);

  // Inner juicy flesh ring
  ctx.fillStyle = '#f25c54';
  ctx.beginPath();
  ctx.arc(64, 64, 54, 0, Math.PI * 2);
  ctx.fill();

  // Radial darker seed gel chambers
  ctx.fillStyle = '#c82320';
  for (let i = 0; i < 5; i++) {
    const a = (Math.PI * 2 * i) / 5;
    ctx.save();
    ctx.translate(64 + Math.cos(a) * 26, 64 + Math.sin(a) * 26);
    ctx.rotate(a);
    ctx.beginPath();
    ctx.ellipse(0, 0, 13, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    // Little pale yellow seeds
    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.arc(-3, -2, 2.2, 0, Math.PI * 2);
    ctx.arc(3, 2, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c82320';
    ctx.restore();
  }

  // Pale pinkish center core
  ctx.fillStyle = '#fca5a5';
  ctx.beginPath();
  ctx.arc(64, 64, 12, 0, Math.PI * 2);
  ctx.fill();

  return configureTexture(new THREE.CanvasTexture(c), 1, 1);
}

/**
 * Cast-Iron Grill Flat-Top Texture (subtle sear grate lines + warm center heat sheen)
 */
export function createGrillPlateTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#333840';
  ctx.fillRect(0, 0, 128, 128);

  // Warm subtle center sear patina
  const rad = ctx.createRadialGradient(64, 64, 10, 64, 64, 62);
  rad.addColorStop(0, 'rgba(130, 82, 54, 0.28)');
  rad.addColorStop(1, 'rgba(30, 34, 40, 0.0)');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, 128, 128);

  // Subtle sear grate lines
  for (let x = 10; x < 120; x += 12) {
    ctx.fillStyle = 'rgba(20, 22, 26, 0.55)';
    ctx.fillRect(x, 8, 4, 112);
    ctx.fillStyle = 'rgba(170, 180, 195, 0.14)';
    ctx.fillRect(x + 4, 8, 1.5, 112);
  }

  return configureTexture(new THREE.CanvasTexture(c), 1, 1);
}

/**
 * Fryer Front Control Panel Texture (digital temp/timer + pop switches)
 */
export function createFryerPanelTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#2d333d';
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 248, 88);

  // Glowing digital temperature readout
  ctx.fillStyle = '#111827';
  ctx.fillRect(18, 18, 96, 40);
  ctx.fillStyle = '#fb923c';
  ctx.font = 'bold 24px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('180°C', 66, 47);

  // Timer readout
  ctx.fillStyle = '#111827';
  ctx.fillRect(124, 18, 72, 40);
  ctx.fillStyle = '#4ade80';
  ctx.font = 'bold 20px monospace';
  ctx.fillText('3:30', 160, 45);

  // Pop color buttons
  const cols = ['#ef4444', '#facc15', '#22c55e'];
  cols.forEach((col, i) => {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(38 + i * 34, 74, 8, 0, Math.PI * 2);
    ctx.fill();
  });

  // Power switch right
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(210, 26, 26, 44);
  ctx.fillStyle = '#fef2f2';
  ctx.fillRect(214, 30, 18, 16);

  return configureTexture(new THREE.CanvasTexture(c), 1, 1);
}

/**
 * Drink Dispenser Pop Brand Header Texture (Cola / Mikan / Special)
 */
export function createDrinkHeaderTexture(kind: 'cola' | 'mikan' | 'special'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 192;
  c.height = 96;
  const ctx = c.getContext('2d')!;

  const spec =
    kind === 'cola'
      ? { bg1: '#e11d48', bg2: '#b91c1c', wave: '#fecdd3', label: 'COLA', sub: 'FIZZ!' }
      : kind === 'mikan'
        ? { bg1: '#fb923c', bg2: '#ea580c', wave: '#fef08a', label: 'MIKAN', sub: '100%' }
        : { bg1: '#38bdf8', bg2: '#0284c7', wave: '#fef9c3', label: 'CREAM', sub: 'SPECIAL' };

  const g = ctx.createLinearGradient(0, 0, 192, 96);
  g.addColorStop(0, spec.bg1);
  g.addColorStop(1, spec.bg2);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 192, 96);

  // Pop wave ribbon
  ctx.strokeStyle = spec.wave;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(0, 74);
  ctx.quadraticCurveTo(48, 56, 96, 74);
  ctx.quadraticCurveTo(144, 90, 192, 68);
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 italic 30px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(spec.label, 96, 44);

  ctx.fillStyle = spec.wave;
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText(spec.sub, 96, 65);

  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 4;
  ctx.strokeRect(3, 3, 186, 90);

  return configureTexture(new THREE.CanvasTexture(c), 1, 1);
}

/**
 * Silver Perforated Drip Tray Grid Texture (for drink machines)
 */
export function createDripTrayTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#d4dce6';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 122, 122);

  // Perforated slots
  ctx.fillStyle = '#3b424d';
  for (let y = 18; y < 114; y += 16) {
    for (let x = 16; x < 114; x += 18) {
      ctx.fillRect(x, y, 10, 6);
    }
  }

  return configureTexture(new THREE.CanvasTexture(c), 1, 1);
}

/**
 * POS Register Touchscreen UI Texture (cute colorful mini buttons + order readout)
 */
export function createPosScreenTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 192;
  c.height = 144;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, 192, 144);

  // Top bar
  ctx.fillStyle = '#d9483b';
  ctx.fillRect(6, 6, 180, 18);
  ctx.fillStyle = '#fff9ec';
  ctx.font = 'bold 11px sans-serif';
  ctx.fillText('MAMENA POS', 12, 19);

  // Left order receipt panel
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(8, 28, 62, 108);
  ctx.fillStyle = '#334155';
  ctx.fillRect(14, 38, 44, 6);
  ctx.fillRect(14, 50, 38, 6);
  ctx.fillRect(14, 62, 48, 6);
  ctx.fillStyle = '#d9483b';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText('¥700', 18, 124);

  // Right colorful touch item keys (3x3 grid)
  const keyCols = [
    '#fbbf24', '#4ade80', '#fde047',
    '#f87171', '#fb923c', '#38bdf8',
    '#a78bfa', '#34d399', '#f472b6',
  ];
  keyCols.forEach((col, i) => {
    const gx = i % 3;
    const gy = Math.floor(i / 3);
    ctx.fillStyle = col;
    ctx.fillRect(78 + gx * 36, 28 + gy * 30, 31, 24);
  });

  // Big Checkout green button bottom right
  ctx.fillStyle = '#22c55e';
  ctx.fillRect(78, 118, 104, 18);

  return configureTexture(new THREE.CanvasTexture(c), 1, 1);
}

/**
 * Lightweight Translucent Fake-AO Ground Shadow Texture (rounded soft dark warm gradient, 0 shadow-map cost!)
 */
export function createFakeAoTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;

  ctx.clearRect(0, 0, 128, 128);
  const grad = ctx.createRadialGradient(64, 64, 18, 64, 64, 62);
  grad.addColorStop(0, 'rgba(38, 24, 14, 0.42)');
  grad.addColorStop(0.58, 'rgba(38, 24, 14, 0.24)');
  grad.addColorStop(0.84, 'rgba(38, 24, 14, 0.08)');
  grad.addColorStop(1, 'rgba(38, 24, 14, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Restroom decorative tile floor (soft mint/pale aqua tint matching floor plan)
 */
export function createRestroomFloorTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#d8ece8';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = 'rgba(120, 155, 150, 0.35)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 128; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 128);
    ctx.moveTo(0, i);
    ctx.lineTo(128, i);
    ctx.stroke();
  }
  return configureTexture(new THREE.CanvasTexture(c), 3, 3);
}

/**
 * Register Back Wall: Dark charcoal-black horizontal tiles with thin light-gray grout (Photos 1 & 2)
 */
export function createCharcoalTileTexture(repeatX = 4, repeatY = 2): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#25282d';
  ctx.fillRect(0, 0, 256, 128);

  const w = 64;
  const h = 32;
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      ctx.fillStyle = (row + col) % 2 === 0 ? '#282c32' : '#23262b';
      ctx.fillRect(col * w + 1.5, row * h + 1.5, w - 3, h - 3);
    }
  }
  ctx.strokeStyle = '#525864';
  ctx.lineWidth = 2;
  for (let y = 0; y <= 128; y += h) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  for (let x = 0; x <= 256; x += w) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 128);
    ctx.stroke();
  }

  return configureTexture(new THREE.CanvasTexture(c), repeatX, repeatY);
}

/**
 * Neko Café Pickup Counter Base: Warm muted reddish-brown terracotta square tiles (Photos 3 & 4)
 */
export function createTerracottaTileTexture(repeatX = 4, repeatY = 1): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#84564b';
  ctx.fillRect(0, 0, 256, 128);

  const s = 32;
  const palette = ['#8d5e52', '#825549', '#926356', '#86584c'];
  for (let r = 0; r < 4; r++) {
    for (let col = 0; col < 8; col++) {
      ctx.fillStyle = palette[(r * 5 + col * 3) % palette.length];
      ctx.fillRect(col * s + 1.5, r * s + 1.5, s - 3, s - 3);
    }
  }

  ctx.strokeStyle = 'rgba(54, 34, 29, 0.52)';
  ctx.lineWidth = 2;
  for (let x = 0; x <= 256; x += s) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 128);
    ctx.stroke();
  }
  for (let y = 0; y <= 128; y += s) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }

  return configureTexture(new THREE.CanvasTexture(c), repeatX, repeatY);
}

/**
 * Light Scandinavian warm oak wood grain (columns, counters, rounded tables — Photos 3–6)
 */
export function createLightWoodTexture(
  base = '#ddb88b',
  grain = '#c29664',
  repeatX = 2,
  repeatY = 1,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle plank warmth variation
  for (let p = 0; p < 4; p++) {
    ctx.fillStyle = p % 2 === 0 ? 'rgba(255, 245, 228, 0.08)' : 'rgba(130, 88, 42, 0.05)';
    ctx.fillRect(0, p * 64, 256, 64);
  }

  ctx.strokeStyle = grain;
  ctx.globalAlpha = 0.3;
  for (let i = 0; i < 30; i++) {
    ctx.lineWidth = 1.6 + (i % 3);
    ctx.beginPath();
    const y = i * 8.8;
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(85, y + ((i % 2) * 5 - 2.5), 170, y - ((i % 2) * 5 - 2.5), 256, y);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  return configureTexture(new THREE.CanvasTexture(c), repeatX, repeatY);
}

/**
 * Yellow × White Pop Typography Pillar Graphic (Photos 1 & 2)
 */
export function createYellowPopGraphicTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#f4c524';
  ctx.fillRect(0, 0, 256, 512);

  ctx.fillStyle = 'rgba(255, 252, 240, 0.92)';
  ctx.font = '900 italic 54px sans-serif';
  ctx.textAlign = 'center';
  const words = ['SMILE', 'FRESH', 'YUMMY', 'HAPPY', 'NEKO!', 'ENJOY', 'TASTY'];
  words.forEach((w, i) => {
    ctx.save();
    ctx.translate(128 + ((i % 2) * 18 - 9), 58 + i * 68);
    ctx.rotate((i % 2 === 0 ? -1 : 1) * 0.08);
    ctx.fillText(w, 0, 0);
    ctx.restore();
  });

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.lineWidth = 4;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.arc(44 + (i % 2) * 168, 95 + i * 112, 22, 0, Math.PI * 2);
    ctx.stroke();
  }

  return configureTexture(new THREE.CanvasTexture(c), 1, 1);
}

/**
 * 6-Panel Glowing Colorful Digital Menu Board (Photos 1 & 2, 100% original cat-burger menu)
 */
export function createDigitalMenuBoardTexture(specialId: DailySpecialId): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1200;
  c.height = 220;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#15171a';
  ctx.fillRect(0, 0, 1200, 220);

  const sp = DAILY_SPECIALS[specialId];
  const panels = [
    { bg: '#e63946', top: '#ff8fa3', title: 'スマイル単品', item: '🍔 ¥450', sub: 'ポテト ¥350', fg: '#fff' },
    { bg: '#e9c46a', top: '#f4a261', title: 'A チーズセット', item: '🍔+🍟+🥤', sub: '¥700 / 割¥500', fg: '#2b1808' },
    { bg: '#dbeafe', top: '#60a5fa', title: 'B てりやきセット', item: '🥬+🍟+🥤', sub: '¥700 / 割¥500', fg: '#1e293b' },
    { bg: '#fef08a', top: '#eab308', title: 'C 島レモンセット', item: '🍋+🍟+🥤', sub: '¥700 / 割¥500', fg: '#3b240c' },
    { bg: '#bae6fd', top: '#0284c7', title: 'ドリンク＆アイス', item: '🥤 🍊 🍦', sub: 'ひんやり爽やか', fg: '#0c4a6e' },
    { bg: '#3f2e26', top: '#fb923c', title: '★本日のおすすめ', item: `${sp.icon} ${sp.shortName}`, sub: 'Neko Café 特製', fg: '#fff7ed' },
  ];

  const pw = 190;
  panels.forEach((p, idx) => {
    const x = 10 + idx * 198;
    ctx.fillStyle = p.bg;
    ctx.fillRect(x, 10, pw, 200);
    ctx.fillStyle = p.top;
    ctx.fillRect(x, 10, pw, 42);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 19px "Hiragino Maru Gothic ProN", "Yu Gothic UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(p.title, x + pw / 2, 37);

    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.beginPath();
    ctx.arc(x + pw / 2, 106, 38, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = p.fg;
    ctx.font = 'bold 28px "Hiragino Maru Gothic ProN", "Yu Gothic UI", sans-serif';
    ctx.fillText(p.item, x + pw / 2, 118);

    ctx.font = 'bold 19px "Hiragino Maru Gothic ProN", "Yu Gothic UI", sans-serif';
    ctx.fillText(p.sub, x + pw / 2, 184);

    ctx.strokeStyle = '#111317';
    ctx.lineWidth = 4;
    ctx.strokeRect(x, 10, pw, 200);
  });

  return configureTexture(new THREE.CanvasTexture(c), 1, 1);
}

/**
 * Original "Neko Café by Shima Barista" Riser Panel / Quilted Brown Canopy Texture
 */
export function createNekoCafeLogoTexture(style: 'panel' | 'canopy'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 192;
  const ctx = c.getContext('2d')!;

  if (style === 'canopy') {
    ctx.fillStyle = '#4e3f38';
    ctx.fillRect(0, 0, 512, 192);
    ctx.strokeStyle = 'rgba(255, 240, 225, 0.09)';
    ctx.lineWidth = 2;
    for (let x = -192; x < 704; x += 36) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 192, 192);
      ctx.moveTo(x + 192, 0);
      ctx.lineTo(x, 192);
      ctx.stroke();
    }
  } else {
    ctx.fillStyle = '#2d3138';
    ctx.fillRect(0, 0, 512, 192);
  }

  ctx.strokeStyle = '#f8f2e9';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(222, 48);
  ctx.lineTo(234, 28);
  ctx.lineTo(246, 46);
  ctx.moveTo(266, 46);
  ctx.lineTo(278, 28);
  ctx.lineTo(290, 48);
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = 'italic bold 60px Georgia, "Times New Roman", serif';
  ctx.textAlign = 'center';
  ctx.fillText('Neko Café', 256, 110);

  ctx.strokeStyle = '#e7b980';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(148, 126);
  ctx.quadraticCurveTo(256, 115, 364, 126);
  ctx.stroke();

  ctx.fillStyle = '#e2d7cc';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('by Shima Barista', 256, 158);

  return configureTexture(new THREE.CanvasTexture(c), 1, 1);
}

/**
 * Black-and-white speckled terrazzo cylinder pattern for stools
 */
export function createTerrazzoTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#ecebe7';
  ctx.fillRect(0, 0, 256, 128);

  for (let i = 0; i < 680; i++) {
    const x = (i * 97 + (i % 7) * 19) % 256;
    const y = (i * 53 + (i % 11) * 13) % 128;
    const r = 1.6 + (i % 4) * 1.1;
    ctx.fillStyle = i % 5 === 0 ? '#5b5e63' : '#1f2226';
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * 0.72, (i % 6) * 0.5, 0, Math.PI * 2);
    ctx.fill();
  }

  return configureTexture(new THREE.CanvasTexture(c), 2, 1);
}

/**
 * Dark gray-to-black fine speckled granite tabletop for Long High Counter
 */
export function createSpeckledStoneTopTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#53575d';
  ctx.fillRect(0, 0, 256, 128);

  for (let i = 0; i < 950; i++) {
    const x = (i * 67 + (i % 13) * 11) % 256;
    const y = (i * 43 + (i % 9) * 17) % 128;
    const sz = 1.4 + (i % 3) * 0.8;
    ctx.fillStyle = i % 3 === 0 ? '#e5e7eb' : i % 3 === 1 ? '#1e2024' : '#9ca3af';
    ctx.fillRect(x, y, sz, sz);
  }

  return configureTexture(new THREE.CanvasTexture(c), 4, 1);
}

/**
 * Orange & Brown Circular Pop Wall Art (Photo 4 inspired, cat-themed)
 */
export function createOrangePopWallArtTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 192;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#f8f2e6';
  ctx.fillRect(0, 0, 512, 192);

  ctx.fillStyle = '#f28c28';
  ctx.beginPath();
  ctx.arc(86, 96, 46, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#a0522d';
  ctx.beginPath();
  ctx.arc(210, 102, 46, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(172, 74);
  ctx.lineTo(182, 42);
  ctx.lineTo(202, 62);
  ctx.moveTo(248, 74);
  ctx.lineTo(238, 42);
  ctx.lineTo(218, 62);
  ctx.fill();
  ctx.strokeStyle = '#3b2012';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(210, 102, 46, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#f6a623';
  ctx.fillRect(298, 54, 84, 84);

  ctx.fillStyle = '#ef7d1a';
  ctx.beginPath();
  ctx.arc(442, 96, 40, 0, Math.PI * 2);
  ctx.fill();

  return configureTexture(new THREE.CanvasTexture(c), 1, 1);
}

/**
 * Exterior Asphalt Parking Lot with painted white stall lines
 */
export function createParkingLotTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#5c626b';
  ctx.fillRect(0, 0, 512, 256);

  ctx.fillStyle = 'rgba(255,255,255,0.04)';
  for (let i = 0; i < 360; i++) {
    ctx.fillRect((i * 83) % 512, (i * 127) % 256, 3, 3);
  }

  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  for (let x = 64; x < 512; x += 128) {
    ctx.fillRect(x, 22, 8, 130);
  }
  ctx.fillRect(0, 210, 512, 8);

  return configureTexture(new THREE.CanvasTexture(c), 3, 1);
}

/**
 * West-Side Exterior Drive-Thru Lane with yellow borders & arrows
 */
export function createDriveThruLaneTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#545b65';
  ctx.fillRect(0, 0, 256, 512);

  ctx.fillStyle = '#facc15';
  ctx.fillRect(14, 0, 10, 512);
  ctx.fillRect(232, 0, 10, 512);

  ctx.fillStyle = '#fef3c7';
  ctx.font = 'bold 28px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('DRIVE', 128, 175);
  ctx.fillText('THRU', 128, 210);

  ctx.beginPath();
  ctx.moveTo(128, 250);
  ctx.lineTo(166, 305);
  ctx.lineTo(143, 305);
  ctx.lineTo(143, 368);
  ctx.lineTo(113, 368);
  ctx.lineTo(113, 305);
  ctx.lineTo(90, 305);
  ctx.closePath();
  ctx.fill();

  return configureTexture(new THREE.CanvasTexture(c), 1, 1);
}

export function createSignTexture(
  text: string,
  bgColor: string,
  textColor: string,
  borderColor = '#fff7e6',
  width = 512,
  height = 128,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, width - 12, height - 12);

  ctx.fillStyle = textColor;
  ctx.font = `bold ${Math.round(height * 0.42)}px "Hiragino Maru Gothic ProN", "Yu Gothic UI", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, width / 2, height / 2 + 2);

  return configureTexture(new THREE.CanvasTexture(c), 1, 1);
}
