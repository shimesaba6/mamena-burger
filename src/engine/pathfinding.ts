import { MAP_OBSTACLES, STORE_HEIGHT, STORE_WIDTH } from '../data/mapLayout';
import type { Vec2 } from '../types/game';

const CELL = 0.5;
// Covers x: 0..23.5 (including East vestibule exterior) and z: -1.5..15.0 (including NW vestibule exterior)
const ORIGIN_X = 0;
const ORIGIN_Z = -1.5;
const GRID_W = Math.ceil((STORE_WIDTH + 1.5) / CELL); // 47
const GRID_H = Math.ceil((STORE_HEIGHT + 1.5) / CELL); // 33
const MARGIN = 0.3;

let blockedGrid: Uint8Array | null = null;

function isPointBlocked(x: number, z: number): boolean {
  // North exterior approach allowed ONLY into NW vestibule doorway (x: 0.75..2.85, z < 0.45)
  if (z < 0.45) {
    if (x >= 0.75 && x <= 2.85 && z >= -1.35) return false;
    return true;
  }
  // East exterior approach allowed ONLY into East vestibule doorway (x > STORE_WIDTH - 0.5, z: 6.1..8.1)
  if (x > STORE_WIDTH - 0.5) {
    if (z >= 6.1 && z <= 8.1 && x <= STORE_WIDTH + 1.35) return false;
    return true;
  }
  // West & South outer bounds
  if (x < 0.5 || z > STORE_HEIGHT - 0.5) return true;

  for (const obs of MAP_OBSTACLES) {
    if (obs.blocksCustomer === false) continue;
    if (
      x >= obs.minX - MARGIN &&
      x <= obs.maxX + MARGIN &&
      z >= obs.minZ - MARGIN &&
      z <= obs.maxZ + MARGIN
    ) {
      return true;
    }
  }
  return false;
}

function getGrid(): Uint8Array {
  if (blockedGrid) return blockedGrid;
  const g = new Uint8Array(GRID_W * GRID_H);
  for (let gy = 0; gy < GRID_H; gy++) {
    const wz = ORIGIN_Z + (gy + 0.5) * CELL;
    for (let gx = 0; gx < GRID_W; gx++) {
      const wx = ORIGIN_X + (gx + 0.5) * CELL;
      g[gy * GRID_W + gx] = isPointBlocked(wx, wz) ? 1 : 0;
    }
  }
  blockedGrid = g;
  return g;
}

function clampCell(gx: number, gy: number): [number, number] {
  return [
    Math.max(0, Math.min(GRID_W - 1, gx)),
    Math.max(0, Math.min(GRID_H - 1, gy)),
  ];
}

function findNearestOpen(grid: Uint8Array, gx: number, gy: number): [number, number] {
  const [sx, sy] = clampCell(gx, gy);
  if (grid[sy * GRID_W + sx] === 0) return [sx, sy];

  for (let r = 1; r <= 7; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
        const nx = sx + dx;
        const ny = sy + dy;
        if (nx < 0 || nx >= GRID_W || ny < 0 || ny >= GRID_H) continue;
        if (grid[ny * GRID_W + nx] === 0) return [nx, ny];
      }
    }
  }
  return [sx, sy];
}

function hasLineOfSight(grid: Uint8Array, a: Vec2, b: Vec2): boolean {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const dist = Math.hypot(dx, dz);
  const steps = Math.max(2, Math.ceil(dist / 0.22));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const px = a.x + dx * t;
    const pz = a.z + dz * t;
    const gx = Math.floor((px - ORIGIN_X) / CELL);
    const gy = Math.floor((pz - ORIGIN_Z) / CELL);
    if (gx < 0 || gx >= GRID_W || gy < 0 || gy >= GRID_H) return false;
    if (grid[gy * GRID_W + gx] === 1) return false;
  }
  return true;
}

const DIRS: Array<[number, number, number]> = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, 1.414],
  [-1, 1, 1.414],
  [1, -1, 1.414],
  [-1, -1, 1.414],
];

export function findPath(start: Vec2, goal: Vec2): Vec2[] {
  const grid = getGrid();
  const [sx, sy] = findNearestOpen(
    grid,
    Math.floor((start.x - ORIGIN_X) / CELL),
    Math.floor((start.z - ORIGIN_Z) / CELL),
  );
  const [tx, ty] = findNearestOpen(
    grid,
    Math.floor((goal.x - ORIGIN_X) / CELL),
    Math.floor((goal.z - ORIGIN_Z) / CELL),
  );

  if (sx === tx && sy === ty) {
    return [{ x: goal.x, z: goal.z }];
  }

  const total = GRID_W * GRID_H;
  const gScore = new Float32Array(total);
  gScore.fill(Infinity);
  const fScore = new Float32Array(total);
  fScore.fill(Infinity);
  const cameFrom = new Int32Array(total);
  cameFrom.fill(-1);
  const closed = new Uint8Array(total);
  const inOpen = new Uint8Array(total);

  const startIdx = sy * GRID_W + sx;
  const goalIdx = ty * GRID_W + tx;

  const heuristic = (x: number, y: number): number => {
    const dx = Math.abs(x - tx);
    const dy = Math.abs(y - ty);
    return dx + dy + (1.414 - 2) * Math.min(dx, dy);
  };

  gScore[startIdx] = 0;
  fScore[startIdx] = heuristic(sx, sy);

  const openList: number[] = [startIdx];
  inOpen[startIdx] = 1;

  let found = false;
  while (openList.length > 0) {
    let bestPos = 0;
    let bestIdx = openList[0];
    let bestF = fScore[bestIdx];
    for (let i = 1; i < openList.length; i++) {
      const idx = openList[i];
      if (fScore[idx] < bestF) {
        bestF = fScore[idx];
        bestIdx = idx;
        bestPos = i;
      }
    }

    if (bestIdx === goalIdx) {
      found = true;
      break;
    }

    openList.splice(bestPos, 1);
    inOpen[bestIdx] = 0;
    closed[bestIdx] = 1;

    const cx = bestIdx % GRID_W;
    const cy = (bestIdx - cx) / GRID_W;

    for (const [dx, dy, cost] of DIRS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || nx >= GRID_W || ny < 0 || ny >= GRID_H) continue;
      const nIdx = ny * GRID_W + nx;
      if (closed[nIdx] || grid[nIdx] === 1) continue;

      if (dx !== 0 && dy !== 0) {
        if (grid[cy * GRID_W + nx] === 1 || grid[ny * GRID_W + cx] === 1) {
          continue;
        }
      }

      const tentativeG = gScore[bestIdx] + cost;
      if (tentativeG < gScore[nIdx]) {
        cameFrom[nIdx] = bestIdx;
        gScore[nIdx] = tentativeG;
        fScore[nIdx] = tentativeG + heuristic(nx, ny);
        if (!inOpen[nIdx]) {
          openList.push(nIdx);
          inOpen[nIdx] = 1;
        }
      }
    }
  }

  if (!found) {
    return [{ x: goal.x, z: goal.z }];
  }

  const rawPoints: Vec2[] = [];
  let cur = goalIdx;
  while (cur !== -1 && cur !== startIdx) {
    const cx = cur % GRID_W;
    const cy = (cur - cx) / GRID_W;
    rawPoints.push({
      x: ORIGIN_X + (cx + 0.5) * CELL,
      z: ORIGIN_Z + (cy + 0.5) * CELL,
    });
    cur = cameFrom[cur];
  }
  rawPoints.reverse();
  if (rawPoints.length > 0) {
    rawPoints[rawPoints.length - 1] = { x: goal.x, z: goal.z };
  } else {
    rawPoints.push({ x: goal.x, z: goal.z });
  }

  const smoothed: Vec2[] = [];
  let anchor: Vec2 = { x: start.x, z: start.z };
  let i = 0;
  while (i < rawPoints.length) {
    let furthest = i;
    for (let j = rawPoints.length - 1; j > i; j--) {
      if (hasLineOfSight(grid, anchor, rawPoints[j])) {
        furthest = j;
        break;
      }
    }
    smoothed.push(rawPoints[furthest]);
    anchor = rawPoints[furthest];
    i = furthest + 1;
  }

  return smoothed;
}
