import { DIFFICULTY_CONFIGS } from '../data/difficulty';
import type {
  AwardEntry,
  DailySpecialId,
  DifficultyId,
  PlayerState,
  ResultData,
} from '../types/game';

interface EvaluateInput {
  difficulty: DifficultyId;
  dailySpecialId: DailySpecialId;
  salesYen: number;
  servedCount: number;
  checkoutCount: number;
  players: PlayerState[];
  isMultiplayer: boolean;
  usedRegisterRule: boolean;
}

export function evaluateShift(input: EvaluateInput): ResultData {
  const {
    difficulty,
    dailySpecialId,
    salesYen,
    servedCount,
    checkoutCount,
    players,
    isMultiplayer,
    usedRegisterRule,
  } = input;

  const cfg = DIFFICULTY_CONFIGS[difficulty];
  const totals = {
    fries: 0,
    burger: 0,
    drink: 0,
    serve: 0,
    clean: 0,
    register: 0,
    wake: 0,
    driveThru: 0,
  };

  for (const p of players) {
    totals.fries += p.stats.friesCount;
    totals.burger += p.stats.burgerCount;
    totals.drink += p.stats.drinkCount;
    totals.serve += p.stats.serveCount;
    totals.clean += p.stats.cleanCount;
    totals.register += p.stats.registerCount;
    totals.wake += p.stats.wakeCount;
    totals.driveThru += p.stats.driveThruCount;
  }

  const rawScore =
    salesYen +
    servedCount * 240 +
    totals.clean * 140 +
    totals.register * 160 +
    totals.driveThru * 180 +
    totals.wake * 80;
  const score = Math.round(rawScore * cfg.scoreMultiplier);

  const playerCount = Math.max(1, players.length);
  const scale = 1 + (playerCount - 1) * 0.25;
  const sTh = Math.round(cfg.rankThresholds.S * scale);
  const aTh = Math.round(cfg.rankThresholds.A * scale);
  const bTh = Math.round(cfg.rankThresholds.B * scale);

  let rank: 'S' | 'A' | 'B' | 'C' = 'C';
  if (score >= sTh) rank = 'S';
  else if (score >= aTh) rank = 'A';
  else if (score >= bTh) rank = 'B';

  // Determine badge title, 1-line reason, and warm Chef Cat comment
  const { titleBadge, titleReason, chefComment } = pickTitleAndComment({
    rank,
    servedCount,
    totals,
    usedRegisterRule,
    isMultiplayer,
  });

  // Compute Multiplayer Staff Awards
  const awards: AwardEntry[] = isMultiplayer
    ? computeAwards(players, usedRegisterRule)
    : [];

  return {
    difficulty,
    rank,
    titleBadge,
    titleReason,
    chefComment,
    servedCount,
    checkoutCount,
    salesYen,
    score,
    playerCount,
    isMultiplayer,
    usedRegisterRule,
    awards,
    dailySpecialId,
    dateIso: new Date().toISOString(),
  };
}

function pickTitleAndComment(ctx: {
  rank: 'S' | 'A' | 'B' | 'C';
  servedCount: number;
  totals: {
    fries: number;
    burger: number;
    drink: number;
    serve: number;
    clean: number;
    register: number;
    wake: number;
  };
  usedRegisterRule: boolean;
  isMultiplayer: boolean;
}): { titleBadge: string; titleReason: string; chefComment: string } {
  const { rank, servedCount, totals, usedRegisterRule, isMultiplayer } = ctx;

  if (rank === 'S') {
    if (isMultiplayer) {
      return {
        titleBadge: '伝説のスマイルクルー',
        titleReason: '息ぴったりのチームワークで島じゅうを笑顔にしたにゃ！',
        chefComment: 'みんな最高だにゃ！お店がポカポカ笑顔でいっぱいになったよ〜！',
      };
    }
    return {
      titleBadge: 'まめなバーガーのエース',
      titleReason: 'できたてバーガーと爽やかスマイルで完璧なランチタイム！',
      chefComment: 'すごいにゃ〜！店長もびっくりな神さばきだったよ！おつかれさま♪',
    };
  }

  if (rank === 'A') {
    if (usedRegisterRule && totals.register >= 4) {
      return {
        titleBadge: 'スマイル会計マスター',
        titleReason: 'クーポンも見逃さず、気持ちよくレジを回してくれたにゃ！',
        chefComment: 'てきぱきスマイル接客ありがとにゃ！お客さん猫もうれしそうだったよ♪',
      };
    }
    if (totals.fries >= totals.burger + 2 && totals.fries >= 4) {
      return {
        titleBadge: '黄金ポテトの魔術師',
        titleReason: 'アツアツほくほくのポテトを次々お届けしたにゃ！',
        chefComment: 'カリッと黄金色のポテト、とってもいい香りだったにゃ〜！',
      };
    }
    if (totals.burger >= totals.drink + 2 && totals.burger >= 4) {
      return {
        titleBadge: '神速バーガー職人',
        titleReason: '焼きたてパティをどんどん包んで大活躍だったにゃ！',
        chefComment: 'ジューシーなバーガー作りお疲れさまにゃ！また明日も頼むよ〜♪',
      };
    }
    if (totals.drink >= 4 && totals.drink >= totals.burger) {
      return {
        titleBadge: 'しゅわしゅわドリンク名人',
        titleReason: 'ひんやり美味しいドリンクでみんなを潤したにゃ！',
        chefComment: '島みかんもシェイクも大好評だったにゃ♪ 頼もしいクルーだにゃ！',
      };
    }
    if (totals.clean >= 3) {
      return {
        titleBadge: 'ピカピカホールの守護神',
        titleReason: '客席をいつでも気持ちよく整えてくれたにゃ！',
        chefComment: 'ピカピカのテーブルでお客さんも大満足だにゃ〜！ありがとにゃ♪',
      };
    }
    return {
      titleBadge: '島の人気ナンバーワン店員',
      titleReason: 'ホールもキッチンもバランスよく大活躍したにゃ！',
      chefComment: 'とっても楽しいランチ営業だったにゃ！お客さんもニコニコだったよ♪',
    };
  }

  if (rank === 'B') {
    if (totals.wake >= 3) {
      return {
        titleBadge: 'お昼寝見守りクルー',
        titleReason: 'うたた寝猫たちに優しく声をかけて笑顔を守ったにゃ！',
        chefComment: 'のんびり優しい接客、うちの島らしくて大好きだにゃ〜♪',
      };
    }
    if (totals.clean >= 2) {
      return {
        titleBadge: 'ピカピカホールの守護神',
        titleReason: 'ていねいな片付けでお店の居心地を守ってくれたにゃ！',
        chefComment: 'テーブルをきれいにしてくれて助かったにゃ！次はもっと賑わうよ♪',
      };
    }
    return {
      titleBadge: 'のんびりスマイル係',
      titleReason: 'あわてず楽しく、島の猫たちをおもてなしできたにゃ！',
      chefComment: 'いい調子だにゃ〜！少しずつコツがつかめてきたね、また一緒に働こう♪',
    };
  }

  if (servedCount === 0) {
    return {
      titleBadge: 'マイペースな見習いねこ',
      titleReason: 'まずはお店の空気とキッチン探検を楽しんだにゃ♪',
      chefComment: 'はじめの一歩おつかれさまにゃ！次はポテトとバーガーを一緒に作ろうね♪',
    };
  }

  return {
    titleBadge: 'マイペースな見習いねこ',
    titleReason: 'ほのぼのペースでお客さんをお迎えできたにゃ♪',
    chefComment: 'ゆっくりで大丈夫だにゃ！お客さん猫もくつろいでたよ〜、また挑戦してね♪',
  };
}

function computeAwards(players: PlayerState[], usedRegisterRule: boolean): AwardEntry[] {
  if (players.length === 0) return [];

  const specs: Array<{
    id: string;
    icon: string;
    title: string;
    unit: string;
    getVal: (p: PlayerState) => number;
  }> = [
    { id: 'fries', icon: '🍟', title: 'ポテト揚げマスター', unit: '回', getVal: (p) => p.stats.friesCount },
    { id: 'burger', icon: '🍔', title: 'バーガー組み立て名人', unit: '個', getVal: (p) => p.stats.burgerCount },
    { id: 'drink', icon: '🥤', title: 'ドリンク注ぎの達人', unit: '杯', getVal: (p) => p.stats.drinkCount },
    { id: 'serve', icon: '🛍️', title: 'お渡しスピード王', unit: '件', getVal: (p) => p.stats.serveCount },
    { id: 'clean', icon: '🧹', title: 'ピカピカ清掃キャプテン', unit: '回', getVal: (p) => p.stats.cleanCount },
  ];

  if (usedRegisterRule) {
    specs.push({
      id: 'register',
      icon: '💰',
      title: 'スマイルレジねこ',
      unit: '件',
      getVal: (p) => p.stats.registerCount,
    });
    specs.push({
      id: 'drive_thru',
      icon: '🚗',
      title: 'ドライブスルー名手',
      unit: '台',
      getVal: (p) => p.stats.driveThruCount,
    });
  }

  specs.push({
    id: 'wake',
    icon: '💤',
    title: 'のんびりお声かけ隊長',
    unit: '回',
    getVal: (p) => p.stats.wakeCount,
  });

  const wonCounts = new Map<string, number>();
  const awards: AwardEntry[] = [];

  for (const spec of specs) {
    let bestVal = 0;
    for (const p of players) {
      const v = spec.getVal(p);
      if (v > bestVal) bestVal = v;
    }
    if (bestVal <= 0) continue;

    const tied = players.filter((p) => spec.getVal(p) === bestVal);
    tied.sort((a, b) => (wonCounts.get(a.id) ?? 0) - (wonCounts.get(b.id) ?? 0) || a.slot - b.slot);
    const winner = tied[0];
    wonCounts.set(winner.id, (wonCounts.get(winner.id) ?? 0) + 1);

    awards.push({
      id: spec.id,
      icon: spec.icon,
      title: spec.title,
      winnerSlot: winner.slot,
      winnerName: winner.name,
      winnerCatId: winner.catId,
      winnerColor: winner.color,
      count: bestVal,
      unit: spec.unit,
    });
  }

  if (awards.length === 0) {
    const p = players[0];
    awards.push({
      id: 'smile',
      icon: '🐾',
      title: 'なかよしスマイル賞',
      winnerSlot: p.slot,
      winnerName: p.name,
      winnerCatId: p.catId,
      winnerColor: p.color,
      count: 1,
      unit: '回',
    });
  }

  return awards;
}
