import type { DifficultyId, RankingRecord, ResultData } from '../types/game';

const STORAGE_KEY = 'mamena_burger_rankings_v1';
const MAX_ENTRIES = 5;

type RankingStore = Record<DifficultyId, RankingRecord[]>;

function createEmptyStore(): RankingStore {
  return { easy: [], normal: [], hard: [] };
}

export function loadAllRankings(): RankingStore {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createEmptyStore();
    const parsed = JSON.parse(raw) as Partial<RankingStore>;
    return {
      easy: Array.isArray(parsed.easy) ? parsed.easy.slice(0, MAX_ENTRIES) : [],
      normal: Array.isArray(parsed.normal) ? parsed.normal.slice(0, MAX_ENTRIES) : [],
      hard: Array.isArray(parsed.hard) ? parsed.hard.slice(0, MAX_ENTRIES) : [],
    };
  } catch {
    return createEmptyStore();
  }
}

export function getRankings(difficulty: DifficultyId): RankingRecord[] {
  return loadAllRankings()[difficulty];
}

export function recordResultToRanking(result: ResultData): {
  isNewRecord: boolean;
  records: RankingRecord[];
} {
  const store = loadAllRankings();
  const list = [...store[result.difficulty]];
  const prevTopSales = list.length > 0 ? list[0].salesYen : -1;

  const d = new Date(result.dateIso || Date.now());
  const dateLabel = `${d.getMonth() + 1}/${d.getDate()}`;

  const entry: RankingRecord = {
    salesYen: result.salesYen,
    score: result.score,
    rank: result.rank,
    titleBadge: result.titleBadge,
    playerCount: result.playerCount,
    dateLabel,
  };

  list.push(entry);
  list.sort((a, b) => {
    if (b.salesYen !== a.salesYen) return b.salesYen - a.salesYen;
    return b.score - a.score;
  });

  const trimmed = list.slice(0, MAX_ENTRIES);
  store[result.difficulty] = trimmed;

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // ignore storage errors
  }

  const isNewRecord = result.salesYen > 0 && result.salesYen > prevTopSales;
  return { isNewRecord, records: trimmed };
}

export function clearRankings(difficulty?: DifficultyId): void {
  try {
    if (!difficulty) {
      localStorage.removeItem(STORAGE_KEY);
      return;
    }
    const store = loadAllRankings();
    store[difficulty] = [];
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // ignore
  }
}
