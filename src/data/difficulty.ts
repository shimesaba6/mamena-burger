import type { DifficultyId } from '../types/game';

export interface DifficultyConfig {
  id: DifficultyId;
  label: string;
  badge: string;
  description: string;
  maxConcurrent: number;
  spawnMinSec: number;
  spawnMaxSec: number;
  firstArrivalSec: number;
  napGraceSec: number;
  scoreMultiplier: number;
  rankThresholds: {
    S: number;
    A: number;
    B: number;
  };
}

export const GAME_DURATION_SEC = 300; // 5 minutes (11:00 - 15:00 lunch time)
export const LAST_ORDER_SEC = 25;

// Single source of truth for 3+ player multiplayer rules (Smile Register + Drive-Thru!)
export const MULTI_SPECIAL_MIN_PLAYERS = 3;
export const DRIVE_THRU_MIN_PLAYERS = MULTI_SPECIAL_MIN_PLAYERS;

export const DIFFICULTY_CONFIGS: Record<DifficultyId, DifficultyConfig> = {
  easy: {
    id: 'easy',
    label: '簡単',
    badge: '🌱 のんびり',
    description: '最大2組・ゆったりペース',
    maxConcurrent: 2,
    spawnMinSec: 36,
    spawnMaxSec: 48,
    firstArrivalSec: 3.5,
    napGraceSec: 56,
    scoreMultiplier: 1.0,
    rankThresholds: { S: 5200, A: 3500, B: 2000 },
  },
  normal: {
    id: 'normal',
    label: '普通',
    badge: '🍔 おすすめ',
    description: '最大3組・ほどよい賑わい',
    maxConcurrent: 3,
    spawnMinSec: 25,
    spawnMaxSec: 35,
    firstArrivalSec: 3.2,
    napGraceSec: 42,
    scoreMultiplier: 1.18,
    rankThresholds: { S: 7200, A: 4800, B: 2800 },
  },
  hard: {
    id: 'hard',
    label: '難しい',
    badge: '🔥 満席ラッシュ',
    description: '最大4組・にぎやかランチ',
    maxConcurrent: 4,
    spawnMinSec: 17,
    spawnMaxSec: 25,
    firstArrivalSec: 2.8,
    napGraceSec: 32,
    scoreMultiplier: 1.38,
    rankThresholds: { S: 9800, A: 6600, B: 3800 },
  },
};

export function getScaledPacing(
  difficulty: DifficultyId,
  playerCount: number,
): {
  maxConcurrent: number;
  spawnMinSec: number;
  spawnMaxSec: number;
  firstArrivalSec: number;
  napGraceSec: number;
} {
  const base = DIFFICULTY_CONFIGS[difficulty];
  const clampedPlayers = Math.max(1, Math.min(4, playerCount));
  let extraMax = 0;
  let intervalScale = 1.0;
  if (clampedPlayers === 2) {
    extraMax = 1;
    intervalScale = 0.86;
  } else if (clampedPlayers === 3) {
    extraMax = 1;
    intervalScale = 0.76;
  } else if (clampedPlayers >= 4) {
    extraMax = 2;
    intervalScale = 0.66;
  }

  return {
    maxConcurrent: Math.min(6, base.maxConcurrent + extraMax),
    spawnMinSec: base.spawnMinSec * intervalScale,
    spawnMaxSec: base.spawnMaxSec * intervalScale,
    firstArrivalSec: base.firstArrivalSec,
    napGraceSec: base.napGraceSec,
  };
}
