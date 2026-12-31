import type { PlayerSlot } from '../types/game';

export interface CatProfile {
  id: string;
  name: string;
  src: string;
  playable: boolean;
  isCustomer: boolean;
  playLines: string[];
  greetLines: string[];
}

const base = (): string => `${import.meta.env.BASE_URL}assets/characters/`;

export const CHEF_CAT_ASSET = {
  id: 'chef',
  name: '店長ねこ',
  get src(): string {
    return `${base()}chef.jpg`;
  },
};

const CUSTOMER_SPECS: Array<{
  id: string;
  name: string;
  file: string;
  playLines: string[];
  greetLines: string[];
}> = [
  {
    id: 'yumi',
    name: 'ゆみねこ',
    file: 'yumi.png',
    playLines: ['リボンふりふり♪', 'ポテトいい匂いにゃ〜♪'],
    greetLines: ['こんにちはにゃ♪', 'お腹ペコペコにゃ！'],
  },
  {
    id: 'umioyaji',
    name: 'うみおやじ',
    file: 'umioyaji.png',
    playLines: ['潮風が心地いいのう♪', 'のんびり待つかの〜'],
    greetLines: ['今日も元気そうじゃな！', 'うまいバーガー頼むぞい'],
  },
  {
    id: 'over',
    name: 'オーバーねこ',
    file: 'over.png',
    playLines: ['オーバーオール似合う？♪', 'ワクワクするにゃ〜'],
    greetLines: ['できたて楽しみだにゃ！', 'スマイル注文にゃ♪'],
  },
  {
    id: 'turi',
    name: 'つりねこ',
    file: 'turi.png',
    playLines: ['大物が釣れそうにゃ〜♪', 'のんびりピクニック気分♪'],
    greetLines: ['釣りの帰りに寄ったにゃ！', 'セットでお願いにゃ♪'],
  },
  {
    id: 'keki',
    name: 'ケーキ屋ねこ',
    file: 'keki.png',
    playLines: ['甘〜い香りも好きにゃ♪', 'シェイクも気になるにゃ'],
    greetLines: ['おやつタイムに来たにゃ♪', '美味しそうな音だにゃ！'],
  },
  {
    id: 'kagamimoti',
    name: 'かがみもち',
    file: 'kagamimoti.png',
    playLines: ['もちもち揺れるにゃ〜♪', 'まったりタイムにゃ♪'],
    greetLines: ['ほっこりしに来たにゃ〜', 'ほかほか食べたいにゃ'],
  },
  {
    id: 'lemoneko',
    name: 'れもんねこ',
    file: 'lemoneko.png',
    playLines: ['瀬戸内レモンさわやか〜♪', 'すっぱ元気が出るにゃ♪'],
    greetLines: ['レモン香り最高にゃ！', '島ランチ楽しみだにゃ♪'],
  },
  {
    id: 'osusowake',
    name: 'おすそわけ',
    file: 'osusowake.png',
    playLines: ['みんなに分けたいにゃ♪', 'ニコニコしちゃうにゃ'],
    greetLines: ['おみやげにもいいにゃ♪', 'いつもありがとにゃ！'],
  },
  {
    id: 'kaki',
    name: 'かきねこ',
    file: 'kaki.png',
    playLines: ['ぷりっと元気だにゃ〜♪', '島の味がいちばんにゃ'],
    greetLines: ['お腹すいたにゃ〜！', '焼きたて待ってるにゃ'],
  },
  {
    id: 'shop',
    name: 'ショップねこ',
    file: 'shop.png',
    playLines: ['おしゃれな店内だにゃ♪', 'メニュー見てるだけで楽しい♪'],
    greetLines: ['おすすめくださいにゃ！', '素敵なスマイルだにゃ♪'],
  },
  {
    id: 'tokei',
    name: 'とけいねこ',
    file: 'tokei.png',
    playLines: ['チクタク♪楽しい時間にゃ', 'ちょうどお昼どきにゃ〜'],
    greetLines: ['ランチタイムぴったしにゃ！', 'ゆっくり楽しむにゃ♪'],
  },
];

export const ALL_CAT_ASSETS: CatProfile[] = [
  {
    id: 'player',
    name: 'しろねこ',
    get src(): string {
      return `${base()}player.png`;
    },
    playable: true,
    isCustomer: false,
    playLines: ['るんるん♪'],
    greetLines: ['いらっしゃいませにゃ！'],
  },
  ...CUSTOMER_SPECS.map((c) => ({
    id: c.id,
    name: c.name,
    get src(): string {
      return `${base()}customers/${c.file}`;
    },
    playable: true,
    isCustomer: true,
    playLines: c.playLines,
    greetLines: c.greetLines,
  })),
];

export const PLAYABLE_CATS: CatProfile[] = ALL_CAT_ASSETS.filter((c) => c.playable);
export const CUSTOMER_CATS: CatProfile[] = ALL_CAT_ASSETS.filter((c) => c.isCustomer);

export const PLAYER_COLORS: Record<PlayerSlot, string> = {
  0: '#ef5350', // 1P Red
  1: '#3b82f6', // 2P Blue
  2: '#facc15', // 3P Yellow
  3: '#22c55e', // 4P Green
};

export const PLAYER_SLOT_LABELS: Record<PlayerSlot, string> = {
  0: '1P',
  1: '2P',
  2: '3P',
  3: '4P',
};

const CAT_STORAGE_KEY = 'mamena_burger_selected_cat_v1';

export function loadSavedCatId(): string {
  try {
    const saved = localStorage.getItem(CAT_STORAGE_KEY);
    if (saved && PLAYABLE_CATS.some((c) => c.id === saved)) {
      return saved;
    }
  } catch {
    // ignore
  }
  return 'player';
}

export function saveSelectedCatId(catId: string): void {
  try {
    localStorage.setItem(CAT_STORAGE_KEY, catId);
  } catch {
    // ignore
  }
}

export function getCatById(catId: string): CatProfile {
  return ALL_CAT_ASSETS.find((c) => c.id === catId) ?? ALL_CAT_ASSETS[0];
}
