import * as THREE from 'three';
import { ALL_CAT_ASSETS, CHEF_CAT_ASSET } from '../data/cats';

export interface ProcessedSprite {
  id: string;
  canvas: HTMLCanvasElement;
  dataUrl: string;
  texture: THREE.CanvasTexture;
  aspect: number;
  width: number;
  height: number;
}

const spriteCache = new Map<string, ProcessedSprite>();
let loadPromise: Promise<void> | null = null;

function isNearWhite(r: number, g: number, b: number): boolean {
  if (r < 224 || g < 224 || b < 224) return false;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  return max - min <= 26;
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(new Error(`Failed to load sprite: ${url} (${String(err)})`));
    img.src = url;
  });
}

function processImageToSprite(id: string, img: HTMLImageElement): ProcessedSprite {
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;

  const workCanvas = document.createElement('canvas');
  workCanvas.width = srcW;
  workCanvas.height = srcH;
  const workCtx = workCanvas.getContext('2d', { willReadFrequently: true });
  if (!workCtx) {
    throw new Error('Could not initialize 2D context for sprite processing');
  }
  workCtx.drawImage(img, 0, 0, srcW, srcH);

  const imgData = workCtx.getImageData(0, 0, srcW, srcH);
  const data = imgData.data;

  // Check if all four corners are already transparent (alpha === 0)
  const cornerCoords: Array<[number, number]> = [
    [0, 0],
    [srcW - 1, 0],
    [0, srcH - 1],
    [srcW - 1, srcH - 1],
  ];
  const cornersTransparent = cornerCoords.every(([cx, cy]) => {
    const idx = (cy * srcW + cx) * 4;
    return data[idx + 3] === 0;
  });

  if (!cornersTransparent) {
    // 4-neighbor BFS flood fill from all four outer borders removing ONLY connected white-ish background
    const total = srcW * srcH;
    const removed = new Uint8Array(total);
    const visited = new Uint8Array(total);
    const queue = new Int32Array(total);
    let head = 0;
    let tail = 0;

    const tryEnqueue = (x: number, y: number): void => {
      const p = y * srcW + x;
      if (visited[p]) return;
      visited[p] = 1;
      const idx = p * 4;
      if (data[idx + 3] === 0 || isNearWhite(data[idx], data[idx + 1], data[idx + 2])) {
        removed[p] = 1;
        data[idx + 3] = 0;
        queue[tail++] = p;
      }
    };

    for (let x = 0; x < srcW; x++) {
      tryEnqueue(x, 0);
      tryEnqueue(x, srcH - 1);
    }
    for (let y = 1; y < srcH - 1; y++) {
      tryEnqueue(0, y);
      tryEnqueue(srcW - 1, y);
    }

    while (head < tail) {
      const p = queue[head++];
      const x = p % srcW;
      const y = (p - x) / srcW;
      if (x > 0) tryEnqueue(x - 1, y);
      if (x + 1 < srcW) tryEnqueue(x + 1, y);
      if (y > 0) tryEnqueue(x, y - 1);
      if (y + 1 < srcH) tryEnqueue(x, y + 1);
    }

    // Soften 1px JPEG boundary halo touching removed background
    for (let y = 0; y < srcH; y++) {
      for (let x = 0; x < srcW; x++) {
        const p = y * srcW + x;
        if (removed[p]) continue;
        const idx = p * 4;
        if (data[idx + 3] === 0) continue;

        const touchesBg =
          (x > 0 && removed[p - 1] === 1) ||
          (x + 1 < srcW && removed[p + 1] === 1) ||
          (y > 0 && removed[p - srcW] === 1) ||
          (y + 1 < srcH && removed[p + srcW] === 1);

        if (touchesBg) {
          const r = data[idx];
          const g = data[idx + 1];
          const b = data[idx + 2];
          const max = Math.max(r, g, b);
          const min = Math.min(r, g, b);
          if (r >= 190 && g >= 190 && b >= 190 && max - min <= 34) {
            const lum = (r + g + b) / 3;
            const factor = Math.max(0, Math.min(1, (240 - lum) / 55));
            data[idx + 3] = Math.round(data[idx + 3] * factor);
          }
        }
      }
    }

    workCtx.putImageData(imgData, 0, 0);
  }

  // Tight bounding box calculation so cat paws rest cleanly on y = 0
  let minX = srcW;
  let minY = srcH;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < srcH; y++) {
    for (let x = 0; x < srcW; x++) {
      const a = data[(y * srcW + x) * 4 + 3];
      if (a > 18) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    minX = 0;
    minY = 0;
    maxX = srcW - 1;
    maxY = srcH - 1;
  }

  const padSide = 2;
  const padTop = 2;
  const cropW = maxX - minX + 1 + padSide * 2;
  const cropH = maxY - minY + 1 + padTop;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = cropW;
  outCanvas.height = cropH;
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) {
    throw new Error('Could not create output sprite canvas');
  }
  outCtx.drawImage(
    workCanvas,
    minX,
    minY,
    maxX - minX + 1,
    maxY - minY + 1,
    padSide,
    padTop,
    maxX - minX + 1,
    maxY - minY + 1,
  );

  const texture = new THREE.CanvasTexture(outCanvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;

  let dataUrl = '';
  try {
    dataUrl = outCanvas.toDataURL('image/png');
  } catch {
    dataUrl = img.src;
  }

  return {
    id,
    canvas: outCanvas,
    dataUrl,
    texture,
    aspect: cropW / cropH,
    width: cropW,
    height: cropH,
  };
}

export function preloadAllSprites(): Promise<void> {
  if (loadPromise) return loadPromise;
  const list = [...ALL_CAT_ASSETS, CHEF_CAT_ASSET];
  loadPromise = Promise.all(
    list.map(async (cat) => {
      if (spriteCache.has(cat.id)) return;
      try {
        const img = await loadImage(cat.src);
        const processed = processImageToSprite(cat.id, img);
        spriteCache.set(cat.id, processed);
      } catch (err) {
        console.warn('[spriteLoader] Failed to load', cat.id, err);
      }
    }),
  ).then(() => undefined);
  return loadPromise;
}

export function getProcessedSprite(catId: string): ProcessedSprite | undefined {
  return spriteCache.get(catId);
}

export function getSpriteDataUrl(catId: string): string {
  const sprite = spriteCache.get(catId);
  if (sprite) return sprite.dataUrl;
  if (catId === 'chef') return CHEF_CAT_ASSET.src;
  const found = ALL_CAT_ASSETS.find((c) => c.id === catId);
  return found ? found.src : ALL_CAT_ASSETS[0].src;
}
