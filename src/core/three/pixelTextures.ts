import * as THREE from 'three';
import type { BlockColorRole } from '../../types/curriculum';

const textureCache = new Map<string, THREE.CanvasTexture>();

function makePixelCanvas(
  size: number,
  draw: (ctx: CanvasRenderingContext2D, s: number) => void
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  draw(ctx, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function seededNoise(x: number, y: number, seed: number): number {
  const n = Math.sin(x * 12.9898 + y * 78.233 + seed * 37.719) * 43758.5453;
  return n - Math.floor(n);
}

export type PixelTexName =
  | 'grassTop'
  | 'grassSide'
  | 'dirt'
  | 'oakPlank'
  | 'birchPlank'
  | 'oakBark'
  | 'leaves'
  | 'water'
  | 'stoneSlot'
  | 'goldBlock'
  | 'bedTop'
  | 'cakeTop'
  | 'cakeSide'
  | 'chestFront'
  | 'brixSkin'
  | 'sheepWool'
  | 'elephantSkin';

export function getPixelTexture(name: PixelTexName): THREE.CanvasTexture {
  const existing = textureCache.get(`px_${name}`);
  if (existing) return existing;

  const tex = makePixelCanvas(16, (ctx) => {
    const px = (x: number, y: number, color: string) => {
      ctx.fillStyle = color;
      ctx.fillRect(x, y, 1, 1);
    };

    if (name === 'grassTop') {
      const greens = ['#6BBF59', '#77CA65', '#5EB24D', '#80D46E'];
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          px(x, y, greens[Math.floor(seededNoise(x, y, 1) * greens.length)]);
        }
      }
    } else if (name === 'grassSide') {
      const dirts = ['#8C6239', '#7D5530', '#9A6E43', '#714B29'];
      const greens = ['#6BBF59', '#5EB24D', '#77CA65'];
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          const grassDepth = 3 + Math.floor(seededNoise(x, 0, 9) * 2);
          if (y < grassDepth) {
            px(x, y, greens[Math.floor(seededNoise(x, y, 2) * greens.length)]);
          } else {
            px(x, y, dirts[Math.floor(seededNoise(x, y, 3) * dirts.length)]);
          }
        }
      }
    } else if (name === 'dirt') {
      const dirts = ['#8C6239', '#7D5530', '#9A6E43', '#714B29'];
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          px(x, y, dirts[Math.floor(seededNoise(x, y, 4) * dirts.length)]);
        }
      }
    } else if (name === 'oakPlank') {
      ctx.fillStyle = '#C99A5B';
      ctx.fillRect(0, 0, 16, 16);
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          if (y % 4 === 0) px(x, y, '#A77B42');
          else if (seededNoise(x, y, 5) > 0.72) px(x, y, '#D8AC70');
          else if (seededNoise(x, y, 6) > 0.85) px(x, y, '#B6884C');
        }
      }
    } else if (name === 'birchPlank') {
      ctx.fillStyle = '#F3E5C8';
      ctx.fillRect(0, 0, 16, 16);
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          if (y % 4 === 0) px(x, y, '#D8C5A0');
          else if (seededNoise(x, y, 7) > 0.75) px(x, y, '#FFF5E1');
        }
      }
    } else if (name === 'oakBark') {
      const barks = ['#7A5230', '#694425', '#885E3B'];
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          const idx = (x + Math.floor(seededNoise(x, y, 8) * 2)) % barks.length;
          px(x, y, barks[idx]);
        }
      }
    } else if (name === 'leaves') {
      const cols = ['#58A547', '#4B943B', '#67B854', '#79CA64'];
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          px(x, y, cols[Math.floor(seededNoise(x, y, 10) * cols.length)]);
        }
      }
    } else if (name === 'water') {
      const cols = ['#5CB8E4', '#6AC4ED', '#4FAAD6', '#7BD1F5'];
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          px(x, y, cols[Math.floor(seededNoise(x, y, 11) * cols.length)]);
        }
      }
    } else if (name === 'stoneSlot') {
      ctx.fillStyle = '#B8BEC9';
      ctx.fillRect(0, 0, 16, 16);
      ctx.fillStyle = '#9EA6B3';
      ctx.fillRect(0, 0, 16, 2);
      ctx.fillRect(0, 14, 16, 2);
      ctx.fillRect(0, 0, 2, 16);
      ctx.fillRect(14, 0, 2, 16);
      ctx.fillStyle = '#E6E9F0';
      ctx.fillRect(3, 3, 10, 10);
    } else if (name === 'goldBlock') {
      ctx.fillStyle = '#FFD166';
      ctx.fillRect(0, 0, 16, 16);
      ctx.fillStyle = '#F4B41A';
      ctx.fillRect(0, 0, 16, 2);
      ctx.fillRect(0, 14, 16, 2);
      ctx.fillRect(0, 0, 2, 16);
      ctx.fillRect(14, 0, 2, 16);
      ctx.fillStyle = '#FFF3B0';
      ctx.fillRect(2, 2, 5, 2);
      ctx.fillRect(2, 2, 2, 5);
    } else if (name === 'bedTop') {
      ctx.fillStyle = '#D64545';
      ctx.fillRect(0, 0, 16, 16);
      ctx.fillStyle = '#B83434';
      ctx.fillRect(0, 12, 16, 4);
      ctx.fillStyle = '#FFF8E7';
      ctx.fillRect(1, 1, 14, 5);
    } else if (name === 'cakeTop') {
      ctx.fillStyle = '#FFFDF7';
      ctx.fillRect(0, 0, 16, 16);
      ctx.fillStyle = '#E63946';
      ctx.fillRect(3, 3, 3, 3);
      ctx.fillRect(10, 4, 3, 3);
      ctx.fillRect(6, 10, 3, 3);
    } else if (name === 'cakeSide') {
      ctx.fillStyle = '#F2C691';
      ctx.fillRect(0, 0, 16, 16);
      ctx.fillStyle = '#FFFDF7';
      ctx.fillRect(0, 0, 16, 6);
      ctx.fillRect(2, 6, 3, 3);
      ctx.fillRect(9, 6, 3, 4);
      ctx.fillStyle = '#E63946';
      ctx.fillRect(4, 10, 8, 2);
    } else if (name === 'chestFront') {
      ctx.fillStyle = '#B67B3F';
      ctx.fillRect(0, 0, 16, 16);
      ctx.fillStyle = '#6E4720';
      ctx.fillRect(0, 0, 16, 2);
      ctx.fillRect(0, 14, 16, 2);
      ctx.fillRect(0, 0, 2, 16);
      ctx.fillRect(14, 0, 2, 16);
      ctx.fillRect(0, 6, 16, 1);
      ctx.fillStyle = '#FFD166';
      ctx.fillRect(6, 5, 4, 4);
    } else if (name === 'brixSkin') {
      const cols = ['#69C987', '#78D495', '#5AB877'];
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          px(x, y, cols[Math.floor(seededNoise(x, y, 14) * cols.length)]);
        }
      }
    } else if (name === 'sheepWool') {
      const cols = ['#FFFDF7', '#F4F1EA', '#EAE5DA'];
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          px(x, y, cols[Math.floor(seededNoise(x, y, 15) * cols.length)]);
        }
      }
    } else if (name === 'elephantSkin') {
      const cols = ['#8A9FB5', '#96ABC0', '#7D92A8'];
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          px(x, y, cols[Math.floor(seededNoise(x, y, 16) * cols.length)]);
        }
      }
    }
  });

  textureCache.set(`px_${name}`, tex);
  return tex;
}

export interface RolePalette {
  bg: string;
  borderDark: string;
  borderLight: string;
  text: string;
}

export const ROLE_PALETTES: Record<BlockColorRole, RolePalette> = {
  consonant: { bg: '#4EA8DE', borderDark: '#2E7BAE', borderLight: '#88CAF0', text: '#FFFFFF' },
  vowel: { bg: '#F2994A', borderDark: '#C86E22', borderLight: '#FFC285', text: '#FFFFFF' },
  digraph: { bg: '#9B7EDE', borderDark: '#7253B8', borderLight: '#C5B3F2', text: '#FFFFFF' },
  sight: { bg: '#FFD166', borderDark: '#D49412', borderLight: '#FFF0A8', text: '#4E3415' },
  syllable_green: { bg: '#6BCB77', borderDark: '#419E4D', borderLight: '#A2E8AA', text: '#FFFFFF' },
  syllable_gold: { bg: '#FFD166', borderDark: '#D49412', borderLight: '#FFF0A8', text: '#4E3415' },
  syllable_blue: { bg: '#4D96FF', borderDark: '#2B68C4', borderLight: '#8EC0FF', text: '#FFFFFF' },
  syllable_purple: { bg: '#A678DE', borderDark: '#7A4FB5', borderLight: '#CEB0F5', text: '#FFFFFF' },
  wood: { bg: '#F5E7CE', borderDark: '#B8925A', borderLight: '#FFF8EA', text: '#4A341C' }
};

/**
 * Generates crisp 256x256 texture with pixel-stepped border and high-contrast rounded letters.
 */
export function getLetterFaceTexture(
  text: string,
  role: BlockColorRole,
  widthUnits = 1
): THREE.CanvasTexture {
  const key = `ltr_${role}_${widthUnits}_${text}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const pal = ROLE_PALETTES[role];
  const w = Math.round(256 * Math.max(1, widthUnits));
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Base fill
  ctx.fillStyle = pal.bg;
  ctx.fillRect(0, 0, w, h);

  // Pixel-stepped bevel border
  const border = 18;
  ctx.fillStyle = pal.borderLight;
  ctx.fillRect(0, 0, w, border);
  ctx.fillRect(0, 0, border, h);

  ctx.fillStyle = pal.borderDark;
  ctx.fillRect(0, h - border, w, border);
  ctx.fillRect(w - border, 0, border, h);

  // Subtle pixel corner highlights
  ctx.fillStyle = pal.bg;
  ctx.fillRect(0, 0, 8, 8);
  ctx.fillRect(w - 8, 0, 8, 8);
  ctx.fillRect(0, h - 8, 8, 8);
  ctx.fillRect(w - 8, h - 8, 8, 8);

  // Inner clear panel for ultra-legible 2nd-grade English letters
  ctx.fillStyle = pal.text;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  let fontSize = 146;
  if (text.length >= 9) fontSize = 62;
  else if (text.length >= 6) fontSize = 76;
  else if (text.length >= 5) fontSize = 84;
  else if (text.length >= 4) fontSize = 98;
  else if (text.length >= 2) fontSize = 124;

  ctx.font = `800 ${fontSize}px "Nunito", "Quicksand", "Arial Rounded MT Bold", "Helvetica Neue", sans-serif`;

  // Subtle shadow behind text for crisp readability
  ctx.save();
  ctx.fillStyle = role === 'sight' || role === 'wood' || role === 'syllable_gold'
    ? 'rgba(255,255,255,0.45)'
    : 'rgba(0,0,0,0.2)';
  ctx.fillText(text, w / 2, h / 2 + 5);
  ctx.restore();

  ctx.fillStyle = pal.text;
  ctx.fillText(text, w / 2, h / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  textureCache.set(key, tex);
  return tex;
}

export function getBlockSideTexture(role: BlockColorRole): THREE.CanvasTexture {
  const key = `side_${role}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const pal = ROLE_PALETTES[role];
  const tex = makePixelCanvas(16, (ctx) => {
    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, 16, 16);
    ctx.fillStyle = pal.borderLight;
    ctx.fillRect(0, 0, 16, 2);
    ctx.fillRect(0, 0, 2, 16);
    ctx.fillStyle = pal.borderDark;
    ctx.fillRect(0, 14, 16, 2);
    ctx.fillRect(14, 0, 2, 16);
  });

  textureCache.set(key, tex);
  return tex;
}
