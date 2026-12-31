import type { BurgerType, DailySpecialId, DrinkType, OrderKind } from '../types/game';

export interface BurgerMeta {
  type: BurgerType;
  code: string;
  name: string;
  shortName: string;
  icon: string;
  accentColor: string;
  ingredients: string;
}

export const BURGER_METAS: Record<BurgerType, BurgerMeta> = {
  cheese: {
    type: 'cheese',
    code: 'A',
    name: 'チーズバーガー',
    shortName: 'チーズ',
    icon: '🍔',
    accentColor: '#f59e0b',
    ingredients: 'バンズ＋ビーフパティ＋とろ〜りチーズ',
  },
  teriyaki: {
    type: 'teriyaki',
    code: 'B',
    name: 'てりやきレタスバーガー',
    shortName: 'てりやき',
    icon: '🥬',
    accentColor: '#22c55e',
    ingredients: 'バンズ＋てりやきパティ＋シャキシャキレタス',
  },
  lemon_chicken: {
    type: 'lemon_chicken',
    code: 'C',
    name: '島レモンチキンバーガー',
    shortName: '島レモン',
    icon: '🍋',
    accentColor: '#eab308',
    ingredients: 'バンズ＋サクサクチキン＋トマト＆島レモン',
  },
};

export interface DailySpecialMeta {
  id: DailySpecialId;
  name: string;
  shortName: string;
  icon: string;
  color: string;
  cupColor: string;
  description: string;
}

export const DAILY_SPECIALS: Record<DailySpecialId, DailySpecialMeta> = {
  vanilla_shake: {
    id: 'vanilla_shake',
    name: 'バニラシェイク',
    shortName: 'バニラS',
    icon: '🍦',
    color: '#fef3c7',
    cupColor: '#60a5fa',
    description: 'ひんやり濃厚な島ミルクのバニラシェイク',
  },
  lemon_shake: {
    id: 'lemon_shake',
    name: '瀬戸内レモンシェイク',
    shortName: 'レモンS',
    icon: '🍋',
    color: '#fef08a',
    cupColor: '#facc15',
    description: '爽やかな瀬戸内レモン香る特製シェイク',
  },
  mikan_pie: {
    id: 'mikan_pie',
    name: '島みかんアップルパイ',
    shortName: 'みかんパイ',
    icon: '🥧',
    color: '#fdba74',
    cupColor: '#fb923c',
    description: 'サクサクあったか！島みかん香る限定パイ',
  },
};

export const DAILY_SPECIAL_LIST: DailySpecialId[] = ['vanilla_shake', 'lemon_shake', 'mikan_pie'];

export function pickRandomDailySpecial(): DailySpecialId {
  return DAILY_SPECIAL_LIST[Math.floor(Math.random() * DAILY_SPECIAL_LIST.length)];
}

export interface DrinkMeta {
  type: DrinkType;
  name: string;
  shortName: string;
  icon: string;
  color: string;
}

export function getDrinkMeta(drinkType: DrinkType, specialId: DailySpecialId): DrinkMeta {
  if (drinkType === 'cola') {
    return {
      type: 'cola',
      name: 'コーラ',
      shortName: 'コーラ',
      icon: '🥤',
      color: '#dc2626',
    };
  }
  if (drinkType === 'mikan') {
    return {
      type: 'mikan',
      name: '島みかんジュース',
      shortName: 'みかん',
      icon: '🍊',
      color: '#f97316',
    };
  }
  const sp = DAILY_SPECIALS[specialId];
  return {
    type: 'special',
    name: sp.name,
    shortName: sp.shortName,
    icon: sp.icon,
    color: sp.cupColor,
  };
}

export interface OrderRecipe {
  kind: OrderKind;
  label: string;
  shortLabel: string;
  isSet: boolean;
  burgerType?: BurgerType;
  needsFries: boolean;
  needsDrink: boolean;
  normalPriceYen: number;
  couponPriceYen: number;
}

export const ORDER_RECIPES: Record<OrderKind, OrderRecipe> = {
  set_a: {
    kind: 'set_a',
    label: 'Aセット（チーズ）',
    shortLabel: 'Aセット',
    isSet: true,
    burgerType: 'cheese',
    needsFries: true,
    needsDrink: true,
    normalPriceYen: 700,
    couponPriceYen: 500,
  },
  set_b: {
    kind: 'set_b',
    label: 'Bセット（てりやき）',
    shortLabel: 'Bセット',
    isSet: true,
    burgerType: 'teriyaki',
    needsFries: true,
    needsDrink: true,
    normalPriceYen: 700,
    couponPriceYen: 500,
  },
  set_c: {
    kind: 'set_c',
    label: 'Cセット（島レモン）',
    shortLabel: 'Cセット',
    isSet: true,
    burgerType: 'lemon_chicken',
    needsFries: true,
    needsDrink: true,
    normalPriceYen: 700,
    couponPriceYen: 500,
  },
  single_cheese: {
    kind: 'single_cheese',
    label: 'チーズバーガー単品',
    shortLabel: 'チーズ単品',
    isSet: false,
    burgerType: 'cheese',
    needsFries: false,
    needsDrink: false,
    normalPriceYen: 450,
    couponPriceYen: 450,
  },
  single_teriyaki: {
    kind: 'single_teriyaki',
    label: 'てりやき単品',
    shortLabel: 'てりやき単品',
    isSet: false,
    burgerType: 'teriyaki',
    needsFries: false,
    needsDrink: false,
    normalPriceYen: 450,
    couponPriceYen: 450,
  },
  single_lemon: {
    kind: 'single_lemon',
    label: '島レモンチキン単品',
    shortLabel: 'レモン単品',
    isSet: false,
    burgerType: 'lemon_chicken',
    needsFries: false,
    needsDrink: false,
    normalPriceYen: 450,
    couponPriceYen: 450,
  },
  single_fries: {
    kind: 'single_fries',
    label: 'ホクホクポテト単品',
    shortLabel: 'ポテト単品',
    isSet: false,
    needsFries: true,
    needsDrink: false,
    normalPriceYen: 350,
    couponPriceYen: 350,
  },
};

export function pickRandomOrder(forceSetOnly: boolean): {
  kind: OrderKind;
  drinkType?: DrinkType;
} {
  const roll = Math.random();
  let kind: OrderKind;
  if (forceSetOnly || roll < 0.78) {
    const sets: OrderKind[] = ['set_a', 'set_b', 'set_c'];
    kind = sets[Math.floor(Math.random() * sets.length)];
  } else {
    const singles: OrderKind[] = ['single_cheese', 'single_teriyaki', 'single_lemon', 'single_fries'];
    kind = singles[Math.floor(Math.random() * singles.length)];
  }

  const recipe = ORDER_RECIPES[kind];
  if (!recipe.needsDrink) {
    return { kind };
  }
  const drinks: DrinkType[] = ['cola', 'mikan', 'special'];
  const drinkType = drinks[Math.floor(Math.random() * drinks.length)];
  return { kind, drinkType };
}
