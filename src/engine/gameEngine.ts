import {
  CUSTOMER_CATS,
  PLAYER_COLORS,
  PLAYER_SLOT_LABELS,
  getCatById,
} from '../data/cats';
import {
  DRIVE_THRU_MIN_PLAYERS,
  GAME_DURATION_SEC,
  LAST_ORDER_SEC,
  MULTI_SPECIAL_MIN_PLAYERS,
  getScaledPacing,
} from '../data/difficulty';
import {
  CHEF_HOME,
  DRIVE_THRU_EXIT_Z,
  DRIVE_THRU_HANDOFF_POINT,
  DRIVE_THRU_HANDOFF_RADIUS,
  DRIVE_THRU_LANE_X,
  DRIVE_THRU_SPAWN_Z,
  DRIVE_THRU_WINDOW_Z,
  ENTRANCE_EAST_INSIDE,
  ENTRANCE_EAST_OUTSIDE,
  ENTRANCE_EAST_VESTIBULE,
  ENTRANCE_NW_INSIDE,
  ENTRANCE_NW_OUTSIDE,
  ENTRANCE_NW_VESTIBULE,
  PASS_COUNTER_BOUNDS,
  PLAYER_SPAWNS,
  REGISTER_QUEUE_SPOTS,
  createInitialSeats,
  createInitialStations,
  resolvePlayerCollision,
} from '../data/mapLayout';
import {
  BURGER_METAS,
  ORDER_RECIPES,
  getDrinkMeta,
  pickRandomDailySpecial,
  pickRandomOrder,
} from '../data/menus';
import { pickRegisterLine } from '../data/registerLines';
import type {
  ActionHint,
  BurgerType,
  ChefState,
  CustomerState,
  DailySpecialId,
  DifficultyId,
  DrinkType,
  DriveThruCarState,
  EmoteType,
  FxEvent,
  FxKind,
  GamePhase,
  GameSnapshot,
  HoldableItem,
  OrderTicket,
  PlayerSlot,
  PlayerState,
  RegisterPrompt,
  ResultData,
  SeatState,
  StationState,
  Vec2,
} from '../types/game';
import { evaluateShift } from './evaluator';
import { findPath } from './pathfinding';

const PLAYER_SPEED = 4.65;
const CUSTOMER_SPEED = 2.15;
const CHEF_SPEED = 2.25;
const DRIVE_THRU_CAR_SPEED = 4.6;
const DRIVE_THRU_CAR_COLORS = ['#f4f5f7', '#e5594c', '#5b9bd5', '#f5c249', '#6bbf8a', '#f0a6ca'];
const FRY_CRISPY_SEC = 14.0;
const EAT_DURATION_SEC = 10.5;
const EMOTE_COOLDOWN_SEC = 1.5;

export interface EngineCallbacks {
  onRegisterPrompt?: (playerId: string, prompt: RegisterPrompt | null) => void;
  onShiftFinished?: (result: ResultData) => void;
}

interface PlayerInputState {
  vx: number;
  vz: number;
  moveTarget: Vec2 | null;
}

function emptyStats() {
  return {
    friesCount: 0,
    burgerCount: 0,
    drinkCount: 0,
    serveCount: 0,
    cleanCount: 0,
    registerCount: 0,
    wakeCount: 0,
    orderTakeCount: 0,
    driveThruCount: 0,
  };
}

function dist(ax: number, az: number, bx: number, bz: number): number {
  return Math.hypot(ax - bx, az - bz);
}

export class BurgerGameEngine {
  private phase: GamePhase = 'title';
  private difficulty: DifficultyId = 'normal';
  private dailySpecialId: DailySpecialId = 'vanilla_shake';
  private timeRemaining = GAME_DURATION_SEC;
  private lastOrderActive = false;
  private salesYen = 0;
  private servedCount = 0;
  private checkoutCount = 0;
  private registerRuleActive = false;
  private driveThruActive = false;
  private usedRegisterRule = false;
  private isMultiplayer = false;
  private tickerMessage = 'いらっしゃいませ！島ねこたちのランチタイムはじまるにゃ♪';
  private driveThruCar: DriveThruCarState | null = null;
  private driveThruSpawnTimer = 6.5;
  private nextDriveThruSeq = 1;

  private players: PlayerState[] = [];
  private playerInputs = new Map<string, PlayerInputState>();
  private chef: ChefState = {
    x: CHEF_HOME.x,
    z: CHEF_HOME.z,
    facingX: 1,
    walkPhase: 0,
    action: 'idle',
    speech: '',
    speechTimer: 0,
    targetGrillId: null,
  };

  private stations: StationState[] = createInitialStations();
  private seats: SeatState[] = createInitialSeats();
  private customers: CustomerState[] = [];
  private orders: OrderTicket[] = [];
  private fxEvents: FxEvent[] = [];
  private fxSeq = 0;
  private resultData: ResultData | null = null;

  private nextCustomerSeq = 1;
  private nextOrderNo = 1;
  private spawnTimer = 3.2;
  private chefGrillCooldown = 4.0;
  private cycleBurgerIdx = 0;
  private callbacks: EngineCallbacks;

  constructor(callbacks: EngineCallbacks = {}) {
    this.callbacks = callbacks;
  }

  public getPhase(): GamePhase {
    return this.phase;
  }

  public getDailySpecialId(): DailySpecialId {
    return this.dailySpecialId;
  }

  public prepareDailySpecial(): DailySpecialId {
    this.dailySpecialId = pickRandomDailySpecial();
    return this.dailySpecialId;
  }

  public setPhase(phase: GamePhase): void {
    this.phase = phase;
  }

  public startNewShift(opts: {
    difficulty: DifficultyId;
    dailySpecialId?: DailySpecialId;
    players: Array<{ id: string; slot: PlayerSlot; catId: string; isHost: boolean }>;
    isMultiplayer: boolean;
  }): void {
    this.difficulty = opts.difficulty;
    this.dailySpecialId = opts.dailySpecialId ?? this.dailySpecialId ?? pickRandomDailySpecial();
    this.isMultiplayer = opts.isMultiplayer;
    this.phase = 'playing';
    this.timeRemaining = GAME_DURATION_SEC;
    this.lastOrderActive = false;
    this.salesYen = 0;
    this.servedCount = 0;
    this.checkoutCount = 0;
    this.resultData = null;

    this.stations = createInitialStations();
    this.seats = createInitialSeats();
    this.customers = [];
    this.orders = [];
    this.fxEvents = [];
    this.driveThruCar = null;
    this.nextCustomerSeq = 1;
    this.nextDriveThruSeq = 1;
    this.nextOrderNo = 1;
    this.cycleBurgerIdx = 0;
    this.chefGrillCooldown = 3.5;

    this.players = opts.players.map((p) => {
      const spawn = PLAYER_SPAWNS[p.slot] ?? PLAYER_SPAWNS[0];
      return {
        id: p.id,
        slot: p.slot,
        name: PLAYER_SLOT_LABELS[p.slot],
        catId: p.catId,
        color: PLAYER_COLORS[p.slot],
        x: spawn.x,
        z: spawn.z,
        vx: 0,
        vz: 0,
        facingX: 1,
        walkPhase: 0,
        holding: null,
        workingStationId: null,
        workProgress: 0,
        emote: null,
        emoteTimer: 0,
        emoteCooldown: 0,
        connected: true,
        isHost: p.isHost,
        stats: emptyStats(),
      };
    });

    this.playerInputs.clear();
    for (const p of this.players) {
      this.playerInputs.set(p.id, { vx: 0, vz: 0, moveTarget: null });
    }

    const activeCount = this.players.length;
    this.registerRuleActive = activeCount >= MULTI_SPECIAL_MIN_PLAYERS;
    this.driveThruActive = activeCount >= DRIVE_THRU_MIN_PLAYERS;
    this.usedRegisterRule = this.registerRuleActive || this.driveThruActive;
    this.driveThruSpawnTimer = 6.0;

    const pacing = getScaledPacing(this.difficulty, activeCount);
    this.spawnTimer = pacing.firstArrivalSec;

    this.chef = {
      x: CHEF_HOME.x,
      z: CHEF_HOME.z,
      facingX: 1,
      walkPhase: 0,
      action: 'idle',
      speech: this.registerRuleActive
        ? '3〜4人営業！レジ＆ドライブスルーよろしくにゃ♪'
        : 'パティ焼きとレジは店長も手伝うにゃ♪',
      speechTimer: 4.5,
      targetGrillId: null,
    };

    const spName = getDrinkMeta('special', this.dailySpecialId).name;
    this.tickerMessage = this.driveThruActive
      ? `開店！3〜4人営業「スマイルレジ＆🚗ドライブスルー」開店中♪ おすすめ：${spName}`
      : `開店！まめなバーガー ランチタイム♪ 本日のおすすめ：${spName}`;
  }

  public setPlayerInput(playerId: string, vx: number, vz: number): void {
    const inp = this.playerInputs.get(playerId);
    if (!inp) return;
    const mag = Math.hypot(vx, vz);
    if (mag > 1) {
      inp.vx = vx / mag;
      inp.vz = vz / mag;
    } else {
      inp.vx = vx;
      inp.vz = vz;
    }
    if (mag > 0.08) {
      inp.moveTarget = null;
    }
  }

  public setPlayerMoveTarget(playerId: string, x: number, z: number): void {
    const inp = this.playerInputs.get(playerId);
    if (!inp) return;
    const clamped = resolvePlayerCollision(x, z, 0.36);
    inp.moveTarget = clamped;
  }

  public updatePlayerCat(playerId: string, catId: string): void {
    const p = this.players.find((pl) => pl.id === playerId);
    if (p) p.catId = catId;
  }

  public handlePlayerDisconnect(playerId: string): void {
    const p = this.players.find((pl) => pl.id === playerId);
    if (!p || !p.connected) return;
    p.connected = false;
    p.vx = 0;
    p.vz = 0;
    this.playerInputs.set(playerId, { vx: 0, vz: 0, moveTarget: null });

    // Release any active register lock held by disconnected player
    for (const c of this.customers) {
      if (c.activeRegisterPlayerId === playerId) {
        c.activeRegisterPlayerId = null;
        if (c.phase === 'waiting_payment') {
          c.phase = 'waiting_register';
        }
      }
    }

    // Drop held completed order back onto pass slot if possible so order isn't lost
    if (p.holding && p.holding.kind === 'completed_order') {
      const heldOrderId = p.holding.orderId;
      const targetOrder = this.orders.find((o) => o.id === heldOrderId);
      if (targetOrder && !targetOrder.delivered) {
        targetOrder.pickedUpByPlayerId = null;
        const slot =
          this.stations.find((s) => s.id === targetOrder.passSlotId) ??
          this.stations.find((s) => s.kind === 'pass_slot' && !s.orderId);
        if (slot) {
          slot.orderId = targetOrder.id;
          targetOrder.passSlotId = slot.id;
          slot.status = 'ready';
        }
      }
      p.holding = null;
    }

    this.checkRegisterRuleFailsafe();
  }

  private checkRegisterRuleFailsafe(): void {
    const activeCount = this.players.filter((p) => p.connected).length;
    const shouldRegBeActive = activeCount >= MULTI_SPECIAL_MIN_PLAYERS;
    const shouldDtBeActive = activeCount >= DRIVE_THRU_MIN_PLAYERS;
    const regTurnedOff = this.registerRuleActive && !shouldRegBeActive;
    const dtTurnedOff = this.driveThruActive && !shouldDtBeActive;

    if (regTurnedOff || dtTurnedOff) {
      if (regTurnedOff) this.registerRuleActive = false;
      if (dtTurnedOff) this.driveThruActive = false;
      this.tickerMessage =
        '人数が2人以下になったため、レジ会計は店長担当＆ドライブスルーは休業になったにゃ♪';
      this.chef.speech = 'レジは店長にまかせるにゃ♪';
      this.chef.speechTimer = 4.0;
      this.chef.action = 'checkout';

      // Auto-complete anyone waiting in payment modal so nobody gets stuck
      if (regTurnedOff) {
        for (const c of this.customers) {
          if (c.phase === 'waiting_payment') {
            if (c.activeRegisterPlayerId) {
              this.callbacks.onRegisterPrompt?.(c.activeRegisterPlayerId, null);
            }
            c.activeRegisterPlayerId = null;
            this.finalizeCustomerOrderAndPayment(c, null, true);
          }
        }
      }

      // Gracefully send away any waiting Drive-Thru car and clear its pending order
      if (dtTurnedOff && this.driveThruCar && this.driveThruCar.phase !== 'leaving') {
        if (this.driveThruCar.orderId) {
          this.cancelDriveThruOrder(this.driveThruCar.orderId);
          this.driveThruCar.orderId = null;
        }
        this.driveThruCar.phase = 'leaving';
        this.driveThruCar.mood = 'normal';
        this.driveThruCar.speech = 'また今度来るにゃ〜🚗♪';
        this.driveThruCar.speechTimer = 3.0;
      }
    }
  }

  private cancelDriveThruOrder(orderId: string): void {
    const ord = this.orders.find((o) => o.id === orderId);
    if (ord?.passSlotId) {
      const slot = this.stations.find((s) => s.id === ord.passSlotId);
      if (slot && slot.orderId === orderId) {
        slot.orderId = null;
        slot.status = 'idle';
      }
    }
    this.orders = this.orders.filter((o) => o.id !== orderId);
    this.assignPendingOrdersToFreePassSlots();
  }

  public triggerEmote(playerId: string, emote: EmoteType): void {
    if (this.phase !== 'playing') return;
    const p = this.players.find((pl) => pl.id === playerId && pl.connected);
    if (!p || p.emoteCooldown > 0) return;

    p.emote = emote;
    p.emoteTimer = 1.65;
    p.emoteCooldown = EMOTE_COOLDOWN_SEC;

    if (emote === 'meow') {
      this.pushFx('cat', p.x, p.z, 'にゃー♪');
    } else if (emote === 'purr') {
      this.pushFx('purr', p.x, p.z, 'ごろごろ💛');
    } else {
      this.pushFx('bow', p.x, p.z, 'ぺこり🙇');
    }
  }

  public submitRegisterAnswer(playerId: string, customerId: string, selectedCoupon: boolean): void {
    if (this.phase !== 'playing') return;
    const customer = this.customers.find((c) => c.id === customerId);
    const player = this.players.find((p) => p.id === playerId && p.connected);
    if (!customer || !player || customer.phase !== 'waiting_payment') {
      this.callbacks.onRegisterPrompt?.(playerId, null);
      return;
    }

    if (selectedCoupon === customer.hasCoupon) {
      this.callbacks.onRegisterPrompt?.(playerId, null);
      customer.activeRegisterPlayerId = null;
      player.stats.registerCount += 1;
      this.finalizeCustomerOrderAndPayment(customer, player, false);
    } else {
      this.pushFx('register_retry', customer.x, customer.z);
      customer.speech = customer.registerRetryLine;
      customer.speechTimer = 3.5;
      this.callbacks.onRegisterPrompt?.(playerId, {
        customerId: customer.id,
        customerCatId: customer.catId,
        customerName: customer.name,
        orderSummary: this.formatCustomerOrderShort(customer),
        line: customer.registerLine,
        feedback: customer.registerRetryLine,
        isRetry: true,
      });
    }
  }

  public cancelRegisterPrompt(playerId: string, customerId: string): void {
    const customer = this.customers.find((c) => c.id === customerId);
    if (customer && customer.activeRegisterPlayerId === playerId) {
      customer.activeRegisterPlayerId = null;
      if (customer.phase === 'waiting_payment') {
        customer.phase = 'waiting_register';
      }
    }
    this.callbacks.onRegisterPrompt?.(playerId, null);
  }

  public triggerAction(playerId: string): void {
    if (this.phase !== 'playing') return;
    const player = this.players.find((p) => p.id === playerId && p.connected);
    if (!player) return;

    // 1. Check nearby waiting customer OR Drive-Thru window to serve (even if sleeping/playing, wake + serve!)
    if (player.holding) {
      const dtOrder = this.findServableDriveThruOrder(player);
      if (dtOrder && this.driveThruCar) {
        if (this.driveThruCar.mood !== 'normal') {
          this.driveThruCar.mood = 'normal';
          this.driveThruCar.moodLine = '';
          player.stats.wakeCount += 1;
        }
        this.deliverOrderToDriveThru(player, this.driveThruCar, dtOrder);
        return;
      }

      const servable = this.findServableCustomer(player);
      if (servable) {
        if (servable.customer.mood !== 'normal') {
          this.wakeCustomer(servable.customer, player, true);
        }
        this.deliverOrderToCustomer(player, servable.customer, servable.order);
        return;
      }
    }

    // 2. Wake sleeping or playing customer (indoor or Drive-Thru driver) nearby
    if (
      this.driveThruCar &&
      this.driveThruCar.phase === 'waiting_food' &&
      this.driveThruCar.mood !== 'normal' &&
      dist(player.x, player.z, DRIVE_THRU_HANDOFF_POINT.x, DRIVE_THRU_HANDOFF_POINT.z) <=
        DRIVE_THRU_HANDOFF_RADIUS
    ) {
      this.driveThruCar.mood = 'normal';
      this.driveThruCar.moodLine = '';
      this.driveThruCar.waitTimer = 0;
      this.driveThruCar.speech = 'はっ！待ってたにゃ〜🚗♪';
      this.driveThruCar.speechTimer = 2.6;
      player.stats.wakeCount += 1;
      this.pushFx('wake', DRIVE_THRU_HANDOFF_POINT.x, DRIVE_THRU_HANDOFF_POINT.z, 'はっ！');
      return;
    }

    const sleepy = this.findNearbySleepyCustomer(player);
    if (sleepy) {
      this.wakeCustomer(sleepy, player, false);
      return;
    }

    // 3. Take order / Smile Register for customer waiting at register
    const regCust = this.findNearbyRegisterCustomer(player);
    if (regCust) {
      if (this.registerRuleActive) {
        regCust.phase = 'waiting_payment';
        regCust.activeRegisterPlayerId = player.id;
        regCust.waitTimer = 0;
        regCust.speech = regCust.registerLine;
        regCust.speechTimer = 4.5;
        this.callbacks.onRegisterPrompt?.(player.id, {
          customerId: regCust.id,
          customerCatId: regCust.catId,
          customerName: regCust.name,
          orderSummary: this.formatCustomerOrderShort(regCust),
          line: regCust.registerLine,
          feedback: null,
          isRetry: false,
        });
      } else {
        this.finalizeCustomerOrderAndPayment(regCust, player, true);
      }
      return;
    }

    // 4. Clean dirty dine-in table (empty hands)
    if (!player.holding) {
      const dirtySeat = this.findNearbyDirtySeat(player);
      if (dirtySeat) {
        dirtySeat.dirty = false;
        dirtySeat.servedOrderPreview = null;
        player.holding = { kind: 'dirty_tray' };
        this.pushFx('clean', dirtySeat.tableX, dirtySeat.tableZ, 'ピカピカ✨');
        return;
      }
    }

    // 5. Return dirty tray to return_bin
    if (player.holding?.kind === 'dirty_tray') {
      const bin = this.stations.find((s) => s.kind === 'return_bin');
      if (bin && dist(player.x, player.z, bin.x, bin.z) <= 2.15) {
        player.holding = null;
        player.stats.cleanCount += 1;
        this.pushFx('get', bin.x, bin.z, '返却完了✨');
        return;
      }
    }

    // 6. Pass counter set merge / pickup completed tray or bag
    const passAction = this.tryInteractPassCounter(player);
    if (passAction) return;

    // 7. Kitchen stations (freezer, fryer, grill, assembly, drinks, trash)
    const station = this.findBestKitchenStation(player);
    if (station) {
      this.interactKitchenStation(player, station);
    }
  }

  public computeActionHint(playerId: string): ActionHint {
    const player = this.players.find((p) => p.id === playerId);
    if (!player || this.phase !== 'playing') {
      return { icon: '🐾', label: 'アクション', active: false, kind: 'none' };
    }

    // 1. Serve (Drive-Thru window or indoor customer)
    if (player.holding) {
      const dtOrder = this.findServableDriveThruOrder(player);
      if (dtOrder) {
        return {
          icon: '🚗',
          label: 'DT窓口へお渡し＆会計',
          active: true,
          highlightX: DRIVE_THRU_HANDOFF_POINT.x,
          highlightZ: DRIVE_THRU_HANDOFF_POINT.z,
          kind: 'serve',
        };
      }

      const servable = this.findServableCustomer(player);
      if (servable) {
        return {
          icon: servable.customer.serviceMode === 'takeout' ? '🛍️' : '🍽️',
          label: `${servable.customer.seatLabel}へお渡し`,
          active: true,
          highlightX: servable.customer.x,
          highlightZ: servable.customer.z,
          kind: 'serve',
        };
      }
    }

    // 2. Wake sleeping/playing cat (Drive-Thru driver or indoor)
    if (
      this.driveThruCar &&
      this.driveThruCar.phase === 'waiting_food' &&
      this.driveThruCar.mood !== 'normal' &&
      dist(player.x, player.z, DRIVE_THRU_HANDOFF_POINT.x, DRIVE_THRU_HANDOFF_POINT.z) <=
        DRIVE_THRU_HANDOFF_RADIUS
    ) {
      return {
        icon: '💬',
        label: 'DTのお客さんに声かけ',
        active: true,
        highlightX: DRIVE_THRU_HANDOFF_POINT.x,
        highlightZ: DRIVE_THRU_HANDOFF_POINT.z,
        kind: 'wake',
      };
    }

    const sleepy = this.findNearbySleepyCustomer(player);
    if (sleepy) {
      return {
        icon: '💬',
        label: 'やさしく声をかける',
        active: true,
        highlightX: sleepy.x,
        highlightZ: sleepy.z,
        kind: 'wake',
      };
    }

    // 3. Register / Order
    const regCust = this.findNearbyRegisterCustomer(player);
    if (regCust) {
      return {
        icon: this.registerRuleActive ? '💰' : '📋',
        label: this.registerRuleActive ? 'スマイルレジ会計' : '注文を受ける',
        active: true,
        highlightX: regCust.x,
        highlightZ: regCust.z,
        kind: this.registerRuleActive ? 'register' : 'take_order',
      };
    }

    // 4. Clean dirty table
    if (!player.holding) {
      const dirtySeat = this.findNearbyDirtySeat(player);
      if (dirtySeat) {
        return {
          icon: '🧹',
          label: `${dirtySeat.label}を片付ける`,
          active: true,
          highlightX: dirtySeat.tableX,
          highlightZ: dirtySeat.tableZ,
          kind: 'clean',
        };
      }
    }

    // 5. Return dirty tray
    if (player.holding?.kind === 'dirty_tray') {
      const bin = this.stations.find((s) => s.kind === 'return_bin');
      if (bin && dist(player.x, player.z, bin.x, bin.z) <= 2.15) {
        return {
          icon: '♻️',
          label: 'トレイを返却する',
          active: true,
          highlightX: bin.x,
          highlightZ: bin.z,
          kind: 'return_bin',
        };
      }
    }

    // 6. Pass counter check
    const passHint = this.previewPassCounterHint(player);
    if (passHint) return passHint;

    // 7. Kitchen stations
    const station = this.findBestKitchenStation(player);
    if (station) {
      return this.previewKitchenStationHint(player, station);
    }

    return { icon: '🐾', label: 'ちかくでタップ', active: false, kind: 'none' };
  }

  public step(dtRaw: number): void {
    if (this.phase !== 'playing') return;
    const dt = Math.min(0.08, Math.max(0, dtRaw));

    // Update timer
    this.timeRemaining = Math.max(0, this.timeRemaining - dt);
    if (!this.lastOrderActive && this.timeRemaining <= LAST_ORDER_SEC) {
      this.lastOrderActive = true;
      this.tickerMessage = '🔔 ラストオーダー！今いるお客さんへあたたかくお届けしよう♪';
      this.pushFx('last_order', 8, 5);
    }

    if (this.timeRemaining <= 0) {
      this.finishShift();
      return;
    }

    this.checkRegisterRuleFailsafe();
    this.updatePlayers(dt);
    this.updateStations(dt);
    this.updateChef(dt);
    this.updateCustomerSpawning(dt);
    this.updateCustomers(dt);
    this.updateDriveThru(dt);

    // Keep only recent FX events in ring buffer (clients track fxSeq)
    if (this.fxEvents.length > 24) {
      this.fxEvents.splice(0, this.fxEvents.length - 24);
    }
  }

  private finishShift(): void {
    this.phase = 'result';
    // Close any open register prompts
    for (const p of this.players) {
      this.callbacks.onRegisterPrompt?.(p.id, null);
    }
    this.pushFx('finish', 8, 6);
    this.resultData = evaluateShift({
      difficulty: this.difficulty,
      dailySpecialId: this.dailySpecialId,
      salesYen: this.salesYen,
      servedCount: this.servedCount,
      checkoutCount: this.checkoutCount,
      players: this.players,
      isMultiplayer: this.isMultiplayer,
      usedRegisterRule: this.usedRegisterRule,
    });
    this.callbacks.onShiftFinished?.(this.resultData);
  }

  private updatePlayers(dt: number): void {
    for (const p of this.players) {
      if (!p.connected) continue;
      if (p.emoteCooldown > 0) p.emoteCooldown = Math.max(0, p.emoteCooldown - dt);
      if (p.emoteTimer > 0) {
        p.emoteTimer = Math.max(0, p.emoteTimer - dt);
        if (p.emoteTimer === 0) p.emote = null;
      }

      const inp = this.playerInputs.get(p.id);
      let mvx = inp?.vx ?? 0;
      let mvz = inp?.vz ?? 0;

      if (Math.hypot(mvx, mvz) < 0.06 && inp?.moveTarget) {
        const dx = inp.moveTarget.x - p.x;
        const dz = inp.moveTarget.z - p.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.22) {
          inp.moveTarget = null;
        } else {
          mvx = dx / d;
          mvz = dz / d;
        }
      }

      const speed = Math.hypot(mvx, mvz);
      if (speed > 0.05) {
        const nextX = p.x + mvx * PLAYER_SPEED * dt;
        const nextZ = p.z + mvz * PLAYER_SPEED * dt;
        const resolved = resolvePlayerCollision(nextX, nextZ, 0.36);
        p.vx = (resolved.x - p.x) / Math.max(dt, 0.001);
        p.vz = (resolved.z - p.z) / Math.max(dt, 0.001);
        p.x = resolved.x;
        p.z = resolved.z;
        if (Math.abs(mvx) > 0.08) {
          p.facingX = mvx >= 0 ? 1 : -1;
        }
        p.walkPhase += dt * 11.5 * Math.min(1.2, speed);

        // If player walked far away from active register modal, release gracefully
        for (const c of this.customers) {
          if (c.activeRegisterPlayerId === p.id && dist(p.x, p.z, c.x, c.z) > 3.8) {
            c.activeRegisterPlayerId = null;
            if (c.phase === 'waiting_payment') c.phase = 'waiting_register';
            this.callbacks.onRegisterPrompt?.(p.id, null);
          }
        }
      } else {
        p.vx = 0;
        p.vz = 0;
      }
    }
  }

  private updateStations(dt: number): void {
    for (const s of this.stations) {
      if (s.status === 'cooking') {
        s.cookTimer += dt;
        s.progress = Math.min(1, s.cookTimer / Math.max(0.1, s.cookDuration));
        if (s.cookTimer >= s.cookDuration) {
          s.status = 'ready';
          s.progress = 1;
          s.readyElapsed = 0;
          if (s.kind === 'fryer') {
            s.item = { kind: 'fries', crispy: false };
            this.pushFx('fry_done', s.x, s.z, 'ピピピ♪');
          } else if (s.kind === 'grill') {
            s.item = { kind: 'cooked_patty' };
            this.pushFx('grill_done', s.x, s.z, 'ジュ〜ッ！');
          } else if (s.kind === 'assembly') {
            const bt = s.burgerType ?? 'cheese';
            s.item = { kind: 'burger', burgerType: bt };
            this.pushFx('assemble_done', s.x, s.z, `${BURGER_METAS[bt].icon}完成！`);
          } else if (s.kind === 'drink_cola') {
            s.item = { kind: 'drink', drinkType: 'cola' };
            this.pushFx('pour_done', s.x, s.z, '🥤完成！');
          } else if (s.kind === 'drink_mikan') {
            s.item = { kind: 'drink', drinkType: 'mikan' };
            this.pushFx('pour_done', s.x, s.z, '🍊完成！');
          } else if (s.kind === 'drink_special') {
            s.item = { kind: 'drink', drinkType: 'special', specialId: this.dailySpecialId };
            this.pushFx('pour_done', s.x, s.z, `${getDrinkMeta('special', this.dailySpecialId).icon}完成！`);
          }
        }
      } else if (s.kind === 'fryer' && s.status === 'ready') {
        // Gentle crispy transition — NEVER burns or discards!
        s.readyElapsed += dt;
        if (s.readyElapsed >= FRY_CRISPY_SEC) {
          s.status = 'overcooked_crispy';
          s.item = { kind: 'fries', crispy: true };
          this.pushFx('crispy_note', s.x, s.z, 'カリカリ香ばしいにゃ♪');
          this.tickerMessage = '🍟 ちょっとカリカリになっちゃったにゃ♪（でも香ばしくておいしいよ！）';
        }
      }
    }
  }

  private updateChef(dt: number): void {
    if (this.chef.speechTimer > 0) {
      this.chef.speechTimer = Math.max(0, this.chef.speechTimer - dt);
      if (this.chef.speechTimer === 0) {
        this.chef.speech = '';
        if (this.chef.action === 'checkout') this.chef.action = 'idle';
      }
    }

    this.chefGrillCooldown = Math.max(0, this.chefGrillCooldown - dt);

    // Count how many unfulfilled burger orders vs patties already available
    const neededBurgers = this.orders.filter(
      (o) => !o.delivered && o.burgerType && !o.burgerDone,
    ).length;
    const readyOrCookingPatties =
      this.stations.filter((s) => s.kind === 'grill' && s.status !== 'idle').length +
      this.stations.filter((s) => s.kind === 'assembly' && s.status !== 'idle').length +
      this.players.filter(
        (p) => p.holding?.kind === 'cooked_patty' || p.holding?.kind === 'burger',
      ).length;

    if (!this.chef.targetGrillId && this.chefGrillCooldown <= 0) {
      const wantHelp = neededBurgers > readyOrCookingPatties || readyOrCookingPatties === 0;
      if (wantHelp) {
        const idleGrill = this.stations.find((s) => s.kind === 'grill' && s.status === 'idle');
        if (idleGrill) {
          this.chef.targetGrillId = idleGrill.id;
          this.chef.action = 'walking';
        }
      }
    }

    if (this.chef.targetGrillId) {
      const grill = this.stations.find((s) => s.id === this.chef.targetGrillId);
      if (!grill || grill.status !== 'idle') {
        this.chef.targetGrillId = null;
        this.chef.action = 'idle';
      } else {
        const tx = grill.interactX - 0.12;
        const tz = grill.interactZ;
        const dx = tx - this.chef.x;
        const dz = tz - this.chef.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.22) {
          grill.status = 'cooking';
          grill.cookTimer = 0;
          grill.progress = 0;
          grill.cookDuration = 3.4;
          this.chef.targetGrillId = null;
          this.chef.action = 'grilling';
          this.chef.speech = 'パティ焼いとくにゃ♪';
          this.chef.speechTimer = 2.6;
          this.chefGrillCooldown = 7.5;
        } else {
          this.chef.x += (dx / d) * CHEF_SPEED * dt;
          this.chef.z += (dz / d) * CHEF_SPEED * dt;
          this.chef.facingX = dx >= 0 ? 1 : -1;
          this.chef.walkPhase += dt * 8;
        }
      }
    } else {
      // Drift gently toward chef home spot
      const dx = CHEF_HOME.x - this.chef.x;
      const dz = CHEF_HOME.z - this.chef.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.18) {
        this.chef.x += (dx / d) * (CHEF_SPEED * 0.7) * dt;
        this.chef.z += (dz / d) * (CHEF_SPEED * 0.7) * dt;
        this.chef.facingX = dx >= 0 ? 1 : -1;
        this.chef.walkPhase += dt * 6;
      } else if (this.chef.action === 'walking') {
        this.chef.action = 'idle';
      }
    }
  }

  private updateCustomerSpawning(dt: number): void {
    if (this.lastOrderActive) return;

    const activePlayers = Math.max(1, this.players.filter((p) => p.connected).length);
    const pacing = getScaledPacing(this.difficulty, activePlayers);

    const activeCustomers = this.customers.filter((c) => c.phase !== 'leaving').length;
    const freeRegister = this.findFreeRegisterIndex();
    const freeSeat = this.findFreeSeat();

    // Pause spawning while at concurrent cap or no free register/seat
    if (activeCustomers >= pacing.maxConcurrent || freeRegister === -1 || !freeSeat) {
      // Keep a gentle breath before next customer arrives after space frees up
      this.spawnTimer = Math.min(this.spawnTimer, 3.2);
      return;
    }

    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnCustomer(freeRegister, freeSeat);
      const span = pacing.spawnMaxSec - pacing.spawnMinSec;
      this.spawnTimer = pacing.spawnMinSec + Math.random() * span;
    }
  }

  private findFreeRegisterIndex(): number {
    for (let i = 0; i < REGISTER_QUEUE_SPOTS.length; i++) {
      const taken = this.customers.some(
        (c) =>
          c.registerIndex === i &&
          (c.phase === 'entering' || c.phase === 'waiting_register' || c.phase === 'waiting_payment'),
      );
      if (!taken) return i;
    }
    return -1;
  }

  private findFreeSeat(): SeatState | null {
    const candidates = this.seats.filter((s) => !s.occupantId && !s.dirty);
    if (candidates.length === 0) return null;
    // Slight preference for dine-in (~68%) vs takeout (~32%) when both available
    const dineIns = candidates.filter((s) => s.serviceMode === 'dine_in');
    const takeouts = candidates.filter((s) => s.serviceMode === 'takeout');
    if (dineIns.length > 0 && takeouts.length > 0) {
      const pool = Math.random() < 0.68 ? dineIns : takeouts;
      return pool[Math.floor(Math.random() * pool.length)];
    }
    return candidates[Math.floor(Math.random() * candidates.length)];
  }

  private spawnCustomer(registerIndex: number, seat: SeatState): void {
    // Pick a cat not currently in store if possible
    const presentCats = new Set(this.customers.map((c) => c.catId));
    const pool = CUSTOMER_CATS.filter((c) => !presentCats.has(c.id));
    const chosenCat = (pool.length > 0 ? pool : CUSTOMER_CATS)[
      Math.floor(Math.random() * (pool.length > 0 ? pool.length : CUSTOMER_CATS.length))
    ];

    // In 3–4p register rule mode, order a set so 700/500 coupon choice is always consistent
    const picked = pickRandomOrder(this.registerRuleActive);
    const recipe = ORDER_RECIPES[picked.kind];
    const hasCoupon = recipe.isSet ? Math.random() < 0.48 : false;
    const regLine = pickRegisterLine(hasCoupon);

    const id = `cust_${this.nextCustomerSeq++}`;
    seat.occupantId = id;

    const regSpot = REGISTER_QUEUE_SPOTS[registerIndex];
    // ~72% enter from North-West vestibule, ~28% enter from East vestibule
    const useEastEntrance = Math.random() < 0.28;
    const spawnPos = useEastEntrance ? ENTRANCE_EAST_OUTSIDE : ENTRANCE_NW_OUTSIDE;
    const vestPos = useEastEntrance ? ENTRANCE_EAST_VESTIBULE : ENTRANCE_NW_VESTIBULE;
    const insidePos = useEastEntrance ? ENTRANCE_EAST_INSIDE : ENTRANCE_NW_INSIDE;
    const path = findPath(insidePos, regSpot);

    const greet =
      chosenCat.greetLines[Math.floor(Math.random() * chosenCat.greetLines.length)] ??
      'いらっしゃいませにゃ♪';

    const customer: CustomerState = {
      id,
      catId: chosenCat.id,
      name: chosenCat.name,
      x: spawnPos.x,
      z: spawnPos.z,
      vx: 0,
      vz: 0,
      facingX: useEastEntrance ? -1 : 1,
      walkPhase: 0,
      phase: 'entering',
      mood: 'normal',
      moodLine: '',
      waitTimer: 0,
      registerIndex,
      seatId: seat.id,
      seatLabel: seat.label,
      serviceMode: seat.serviceMode,
      orderId: null,
      orderKind: picked.kind,
      drinkType: picked.drinkType,
      hasCoupon,
      registerLine: regLine.line,
      registerRetryLine: regLine.retryLine,
      activeRegisterPlayerId: null,
      eatTimer: 0,
      eatDuration: EAT_DURATION_SEC,
      speech: greet,
      speechTimer: 3.0,
      path: [vestPos, insidePos, ...path],
    };

    this.customers.push(customer);
  }

  private updateDriveThru(dt: number): void {
    // 1. Update existing car if present
    const car = this.driveThruCar;
    if (car) {
      if (car.speechTimer > 0) {
        car.speechTimer = Math.max(0, car.speechTimer - dt);
        if (car.speechTimer === 0) car.speech = '';
      }

      if (car.phase === 'approaching') {
        car.z -= DRIVE_THRU_CAR_SPEED * dt;
        if (car.z <= DRIVE_THRU_WINDOW_Z) {
          car.z = DRIVE_THRU_WINDOW_Z;
          car.phase = 'waiting_food';
          car.waitTimer = 0;
          this.createDriveThruOrder(car);
        }
      } else if (car.phase === 'waiting_food') {
        const activePlayers = Math.max(1, this.players.filter((p) => p.connected).length);
        const pacing = getScaledPacing(this.difficulty, activePlayers);
        if (car.mood === 'normal') {
          car.waitTimer += dt;
          if (car.waitTimer >= pacing.napGraceSec) {
            car.mood = 'playing';
            car.moodLine = 'ぷっぷー♪ のんびり待つにゃ';
          }
        }
      } else if (car.phase === 'leaving') {
        car.z -= DRIVE_THRU_CAR_SPEED * 1.15 * dt;
        if (car.z <= DRIVE_THRU_EXIT_Z) {
          this.driveThruCar = null;
          this.driveThruSpawnTimer = this.pickNextDriveThruInterval();
        }
      }
      return;
    }

    // 2. Spawn next Drive-Thru car ONLY when 3+ players active & before Last Order
    if (!this.driveThruActive || this.lastOrderActive) return;

    this.driveThruSpawnTimer -= dt;
    if (this.driveThruSpawnTimer <= 0) {
      this.spawnDriveThruCar();
    }
  }

  private pickNextDriveThruInterval(): number {
    if (this.difficulty === 'easy') return 16 + Math.random() * 8;
    if (this.difficulty === 'hard') return 10 + Math.random() * 6;
    return 13 + Math.random() * 7;
  }

  private spawnDriveThruCar(): void {
    const presentCats = new Set(this.customers.map((c) => c.catId));
    const pool = CUSTOMER_CATS.filter((c) => !presentCats.has(c.id));
    const chosenCat = (pool.length > 0 ? pool : CUSTOMER_CATS)[
      Math.floor(Math.random() * (pool.length > 0 ? pool.length : CUSTOMER_CATS.length))
    ];
    const picked = pickRandomOrder(false);
    const recipe = ORDER_RECIPES[picked.kind];
    const color =
      DRIVE_THRU_CAR_COLORS[Math.floor(Math.random() * DRIVE_THRU_CAR_COLORS.length)];

    this.driveThruCar = {
      id: `dt_${this.nextDriveThruSeq++}`,
      catId: chosenCat.id,
      catName: chosenCat.name,
      carColor: color,
      isKeiVan: Math.random() < 0.4,
      x: DRIVE_THRU_LANE_X,
      z: DRIVE_THRU_SPAWN_Z,
      phase: 'approaching',
      orderId: null,
      orderKind: picked.kind,
      drinkType: picked.drinkType,
      priceYen: recipe.normalPriceYen,
      waitTimer: 0,
      mood: 'normal',
      moodLine: '',
      speech: 'ドライブスルー来たにゃ〜🚗',
      speechTimer: 2.4,
    };
  }

  private createDriveThruOrder(car: DriveThruCarState): void {
    const recipe = ORDER_RECIPES[car.orderKind];
    const orderNo = this.nextOrderNo++;
    const orderId = `ord_${orderNo}`;
    const freeSlot = this.stations.find((s) => s.kind === 'pass_slot' && !s.orderId);

    const order: OrderTicket = {
      id: orderId,
      orderNo,
      customerId: car.id,
      customerCatId: car.catId,
      customerName: car.catName,
      seatId: 'drive_thru',
      seatLabel: 'DT',
      serviceMode: 'drive_thru',
      kind: car.orderKind,
      burgerType: recipe.burgerType,
      needsFries: recipe.needsFries,
      drinkType: car.drinkType,
      specialId: this.dailySpecialId,
      priceYen: car.priceYen,
      hasCoupon: false,
      paid: false,
      passSlotId: freeSlot ? freeSlot.id : null,
      burgerDone: !recipe.burgerType,
      friesDone: !recipe.needsFries,
      crispyFries: false,
      drinkDone: !car.drinkType,
      pickedUpByPlayerId: null,
      delivered: false,
      createdAt: GAME_DURATION_SEC - this.timeRemaining,
    };

    if (freeSlot) {
      freeSlot.orderId = orderId;
      freeSlot.status = 'occupied';
    }

    this.orders.push(order);
    car.orderId = orderId;
    car.speech = 'ドライブスルー注文お願いにゃ🚗♪';
    car.speechTimer = 3.5;
    this.tickerMessage = `🚗 ドライブスルー注文 #${orderNo} が入ったにゃ！西の窓口へお届け＆会計しよう♪`;
    this.pushFx('order_taken', DRIVE_THRU_HANDOFF_POINT.x, DRIVE_THRU_HANDOFF_POINT.z, `🚗 DT #${orderNo}`);
  }

  private findServableDriveThruOrder(player: PlayerState): OrderTicket | null {
    const h = player.holding;
    const car = this.driveThruCar;
    if (!h || !car || car.phase !== 'waiting_food' || !car.orderId) return null;

    const d = dist(player.x, player.z, DRIVE_THRU_HANDOFF_POINT.x, DRIVE_THRU_HANDOFF_POINT.z);
    if (d > DRIVE_THRU_HANDOFF_RADIUS) return null;

    const order = this.orders.find((o) => o.id === car.orderId && !o.delivered);
    if (!order) return null;

    if (h.kind === 'completed_order') {
      if (
        h.orderId === order.id ||
        (h.burgerType === order.burgerType &&
          h.hasFries === order.needsFries &&
          h.drinkType === order.drinkType)
      ) {
        return order;
      }
    } else if (
      h.kind === 'burger' &&
      order.burgerType === h.burgerType &&
      !order.needsFries &&
      !order.drinkType
    ) {
      return order;
    } else if (h.kind === 'fries' && !order.burgerType && order.needsFries && !order.drinkType) {
      return order;
    } else if (
      h.kind === 'drink' &&
      !order.burgerType &&
      !order.needsFries &&
      order.drinkType === h.drinkType
    ) {
      return order;
    }
    return null;
  }

  private deliverOrderToDriveThru(
    player: PlayerState,
    car: DriveThruCarState,
    order: OrderTicket,
  ): void {
    player.holding = null;
    player.stats.serveCount += 1;
    player.stats.driveThruCount += 1;
    this.servedCount += 1;
    this.checkoutCount += 1;
    this.salesYen += order.priceYen;

    order.paid = true;
    order.delivered = true;
    order.pickedUpByPlayerId = null;

    if (order.passSlotId) {
      const slot = this.stations.find((s) => s.id === order.passSlotId);
      if (slot && slot.orderId === order.id) {
        slot.orderId = null;
        slot.status = 'idle';
      }
      order.passSlotId = null;
    }
    this.assignPendingOrdersToFreePassSlots();

    this.orders = this.orders.filter((o) => o.id !== order.id);
    car.orderId = null;
    car.phase = 'leaving';
    car.mood = 'normal';
    car.speech = `ありがとにゃ！¥${order.priceYen} 安全運転で行くにゃ〜🚗♪`;
    car.speechTimer = 3.2;

    this.pushFx(
      'register_ok',
      DRIVE_THRU_HANDOFF_POINT.x,
      DRIVE_THRU_HANDOFF_POINT.z,
      `🚗 DT ¥${order.priceYen} OK!`,
    );
  }

  private updateCustomers(dt: number): void {
    const activePlayers = Math.max(1, this.players.filter((p) => p.connected).length);
    const pacing = getScaledPacing(this.difficulty, activePlayers);

    for (let i = this.customers.length - 1; i >= 0; i--) {
      const c = this.customers[i];

      if (c.speechTimer > 0) {
        c.speechTimer = Math.max(0, c.speechTimer - dt);
        if (c.speechTimer === 0) c.speech = '';
      }

      if (c.phase === 'entering' || c.phase === 'walking_to_seat' || c.phase === 'leaving') {
        const done = this.advanceCustomerAlongPath(c, dt);
        if (done) {
          if (c.phase === 'entering') {
            c.phase = 'waiting_register';
            c.waitTimer = 0;
            c.vx = 0;
            c.vz = 0;
          } else if (c.phase === 'walking_to_seat') {
            const seat = this.seats.find((s) => s.id === c.seatId);
            if (seat) {
              c.x = seat.x;
              c.z = seat.z;
              c.facingX = seat.facingX !== 0 ? seat.facingX : 1;
            }
            c.phase = 'waiting_food';
            c.waitTimer = 0;
            c.vx = 0;
            c.vz = 0;
          } else if (c.phase === 'leaving') {
            this.customers.splice(i, 1);
            continue;
          }
        }
      } else if (c.phase === 'waiting_register' || c.phase === 'waiting_food') {
        if (c.mood === 'normal') {
          c.waitTimer += dt;
          if (c.waitTimer >= pacing.napGraceSec) {
            // Cozy AI: NEVER angry, either naps or plays cheerfully!
            const cat = getCatById(c.catId);
            if (Math.random() < 0.5) {
              c.mood = 'sleeping';
              c.moodLine = 'Zzz…すやすや';
            } else {
              c.mood = 'playing';
              c.moodLine =
                cat.playLines[Math.floor(Math.random() * cat.playLines.length)] ?? 'るんるん♪';
            }
          }
        }
      } else if (c.phase === 'eating') {
        c.eatTimer += dt;
        if (c.eatTimer >= c.eatDuration) {
          const seat = this.seats.find((s) => s.id === c.seatId);
          const startPos = seat ? { x: seat.standX, z: seat.standZ } : { x: c.x, z: c.z };
          if (seat) {
            seat.occupantId = null;
            seat.dirty = seat.serviceMode === 'dine_in';
            seat.servedOrderPreview = null;
          }
          c.path = [
            ...(seat ? [startPos] : []),
            ...this.buildExitPath(startPos),
          ];
          c.phase = 'leaving';
          c.speech = 'ごちそうさまにゃ♪';
          c.speechTimer = 3.2;
        }
      }
    }
  }

  private advanceCustomerAlongPath(c: CustomerState, dt: number): boolean {
    if (c.path.length === 0) return true;
    const target = c.path[0];
    const dx = target.x - c.x;
    const dz = target.z - c.z;
    const d = Math.hypot(dx, dz);
    const stepDist = CUSTOMER_SPEED * dt;

    if (d <= stepDist + 0.04) {
      c.x = target.x;
      c.z = target.z;
      c.path.shift();
      return c.path.length === 0;
    }

    const ux = dx / d;
    const uz = dz / d;
    c.x += ux * stepDist;
    c.z += uz * stepDist;
    c.vx = ux * CUSTOMER_SPEED;
    c.vz = uz * CUSTOMER_SPEED;
    if (Math.abs(ux) > 0.08) c.facingX = ux >= 0 ? 1 : -1;
    c.walkPhase += dt * 9.5;
    return false;
  }

  private finalizeCustomerOrderAndPayment(
    customer: CustomerState,
    player: PlayerState | null,
    autoChef: boolean,
  ): void {
    const recipe = ORDER_RECIPES[customer.orderKind];
    const priceYen = customer.hasCoupon ? recipe.couponPriceYen : recipe.normalPriceYen;

    if (player) {
      player.stats.orderTakeCount += 1;
    }
    this.checkoutCount += 1;
    this.salesYen += priceYen;

    const orderNo = this.nextOrderNo++;
    const orderId = `ord_${orderNo}`;

    // Find an available pass counter slot for this order's tray / takeout bag
    const freeSlot = this.stations.find((s) => s.kind === 'pass_slot' && !s.orderId);

    const order: OrderTicket = {
      id: orderId,
      orderNo,
      customerId: customer.id,
      customerCatId: customer.catId,
      customerName: customer.name,
      seatId: customer.seatId,
      seatLabel: customer.seatLabel,
      serviceMode: customer.serviceMode,
      kind: customer.orderKind,
      burgerType: recipe.burgerType,
      needsFries: recipe.needsFries,
      drinkType: customer.drinkType,
      specialId: this.dailySpecialId,
      priceYen,
      hasCoupon: customer.hasCoupon,
      paid: true,
      passSlotId: freeSlot ? freeSlot.id : null,
      burgerDone: !recipe.burgerType,
      friesDone: !recipe.needsFries,
      crispyFries: false,
      drinkDone: !customer.drinkType,
      pickedUpByPlayerId: null,
      delivered: false,
      createdAt: GAME_DURATION_SEC - this.timeRemaining,
    };

    if (freeSlot) {
      freeSlot.orderId = orderId;
      freeSlot.status = 'occupied';
    }

    this.orders.push(order);
    customer.orderId = orderId;
    customer.waitTimer = 0;
    customer.mood = 'normal';

    if (autoChef) {
      this.chef.speech = `お会計${priceYen}円ありがとにゃ♪`;
      this.chef.speechTimer = 2.4;
      this.chef.action = 'checkout';
      this.pushFx('order_taken', customer.x, customer.z, `#${orderNo} 注文OK!`);
    } else {
      this.pushFx('register_ok', customer.x, customer.z, `¥${priceYen} 会計OK!`);
    }

    // Customer walks happily to seat or takeout bench
    const seat = this.seats.find((s) => s.id === customer.seatId);
    if (seat) {
      customer.path = [
        ...findPath({ x: customer.x, z: customer.z }, { x: seat.standX, z: seat.standZ }),
        { x: seat.x, z: seat.z },
      ];
    }
    customer.phase = 'walking_to_seat';
    customer.speech =
      customer.serviceMode === 'takeout' ? 'テイクアウト楽しみだにゃ♪' : '席で待ってるにゃ♪';
    customer.speechTimer = 2.8;
  }

  private deliverOrderToCustomer(
    player: PlayerState,
    customer: CustomerState,
    order: OrderTicket,
  ): void {
    player.holding = null;
    player.stats.serveCount += 1;
    this.servedCount += 1;

    order.delivered = true;
    order.pickedUpByPlayerId = null;

    // Free up any pass slot tied to this order (e.g. if direct single-item delivery)
    if (order.passSlotId) {
      const slot = this.stations.find((s) => s.id === order.passSlotId);
      if (slot && slot.orderId === order.id) {
        slot.orderId = null;
        slot.status = 'idle';
      }
      order.passSlotId = null;
    }

    // Assign any waiting unslotted order into a newly freed pass slot
    this.assignPendingOrdersToFreePassSlots();

    this.pushFx('get', customer.x, customer.z, 'お待たせしました♪');

    const seat = this.seats.find((s) => s.id === customer.seatId);
    if (customer.serviceMode === 'takeout') {
      if (seat) seat.occupantId = null;
      customer.phase = 'leaving';
      customer.speech = 'ありがとにゃ！お家で食べるにゃ♪';
      customer.speechTimer = 3.2;
      const startPos = seat ? { x: seat.standX, z: seat.standZ } : { x: customer.x, z: customer.z };
      customer.path = [
        ...(seat ? [startPos] : []),
        ...this.buildExitPath(startPos),
      ];
    } else {
      customer.phase = 'eating';
      customer.eatTimer = 0;
      customer.speech = 'わーい！いただきまーすにゃ♪';
      customer.speechTimer = 3.0;
      if (seat) {
        seat.servedOrderPreview = {
          burgerType: order.burgerType,
          hasFries: order.needsFries,
          drinkType: order.drinkType,
          specialId: order.specialId,
        };
      }
    }

    // Remove delivered ticket from active list
    this.orders = this.orders.filter((o) => o.id !== order.id);
  }

  private buildExitPath(from: Vec2): Vec2[] {
    const dNw = dist(from.x, from.z, ENTRANCE_NW_INSIDE.x, ENTRANCE_NW_INSIDE.z);
    const dEast = dist(from.x, from.z, ENTRANCE_EAST_INSIDE.x, ENTRANCE_EAST_INSIDE.z);
    if (dEast < dNw) {
      return [
        ...findPath(from, ENTRANCE_EAST_INSIDE),
        ENTRANCE_EAST_VESTIBULE,
        ENTRANCE_EAST_OUTSIDE,
      ];
    }
    return [
      ...findPath(from, ENTRANCE_NW_INSIDE),
      ENTRANCE_NW_VESTIBULE,
      ENTRANCE_NW_OUTSIDE,
    ];
  }

  private assignPendingOrdersToFreePassSlots(): void {
    for (const o of this.orders) {
      if (o.delivered || o.passSlotId || o.pickedUpByPlayerId) continue;
      const freeSlot = this.stations.find((s) => s.kind === 'pass_slot' && !s.orderId);
      if (!freeSlot) break;
      freeSlot.orderId = o.id;
      o.passSlotId = freeSlot.id;
      freeSlot.status = this.isOrderComplete(o) ? 'ready' : 'occupied';
    }
  }

  private wakeCustomer(customer: CustomerState, player: PlayerState, quiet: boolean): void {
    customer.mood = 'normal';
    customer.moodLine = '';
    customer.waitTimer = 0;
    player.stats.wakeCount += 1;
    if (!quiet) {
      customer.speech = 'はっ！ごめんにゃ、待ってたよ〜♪';
      customer.speechTimer = 2.6;
      this.pushFx('wake', customer.x, customer.z, 'はっ！');
    }
  }

  private isOrderComplete(o: OrderTicket): boolean {
    return o.burgerDone && o.friesDone && o.drinkDone;
  }

  private findServableCustomer(
    player: PlayerState,
  ): { customer: CustomerState; order: OrderTicket } | null {
    const h = player.holding;
    if (!h) return null;

    let best: { customer: CustomerState; order: OrderTicket; d: number } | null = null;

    for (const c of this.customers) {
      if (c.phase !== 'waiting_food' || !c.orderId) continue;
      const seat = this.seats.find((s) => s.id === c.seatId);
      const d = Math.min(
        dist(player.x, player.z, c.x, c.z),
        seat ? dist(player.x, player.z, seat.tableX, seat.tableZ) : 99,
      );
      if (d > 2.55) continue;

      const order = this.orders.find((o) => o.id === c.orderId && !o.delivered);
      if (!order) continue;

      let matches = false;
      if (h.kind === 'completed_order') {
        if (h.orderId === order.id) {
          matches = true;
        } else {
          // Also allow matching any identical order composition for smooth UX!
          matches =
            h.burgerType === order.burgerType &&
            h.hasFries === order.needsFries &&
            h.drinkType === order.drinkType;
        }
      } else if (
        h.kind === 'burger' &&
        order.burgerType === h.burgerType &&
        !order.needsFries &&
        !order.drinkType
      ) {
        matches = true;
      } else if (h.kind === 'fries' && !order.burgerType && order.needsFries && !order.drinkType) {
        matches = true;
      }

      if (matches && (!best || d < best.d)) {
        best = { customer: c, order, d };
      }
    }

    return best ? { customer: best.customer, order: best.order } : null;
  }

  private findNearbySleepyCustomer(player: PlayerState): CustomerState | null {
    let best: { c: CustomerState; d: number } | null = null;
    for (const c of this.customers) {
      if (c.mood === 'normal') continue;
      const d = dist(player.x, player.z, c.x, c.z);
      if (d <= 2.2 && (!best || d < best.d)) {
        best = { c, d };
      }
    }
    return best ? best.c : null;
  }

  private findNearbyRegisterCustomer(player: PlayerState): CustomerState | null {
    let best: { c: CustomerState; d: number } | null = null;
    for (const c of this.customers) {
      if (c.phase !== 'waiting_register') continue;
      const regStation = this.stations.find(
        (s) => s.kind === 'register' && s.index === c.registerIndex,
      );
      const dCust = dist(player.x, player.z, c.x, c.z);
      const dReg = regStation ? dist(player.x, player.z, regStation.x, regStation.z) : 99;
      const d = Math.min(dCust, dReg);
      if (d <= 2.25 && (!best || d < best.d)) {
        best = { c, d };
      }
    }
    return best ? best.c : null;
  }

  private findNearbyDirtySeat(player: PlayerState): SeatState | null {
    let best: { s: SeatState; d: number } | null = null;
    for (const s of this.seats) {
      if (!s.dirty) continue;
      const d = dist(player.x, player.z, s.tableX, s.tableZ);
      if (d <= 2.05 && (!best || d < best.d)) {
        best = { s, d };
      }
    }
    return best ? best.s : null;
  }

  private canItemFitOrder(item: HoldableItem, order: OrderTicket): boolean {
    if (order.delivered || order.pickedUpByPlayerId) return false;
    if (item.kind === 'burger') {
      return order.burgerType === item.burgerType && !order.burgerDone;
    }
    if (item.kind === 'fries') {
      return order.needsFries && !order.friesDone;
    }
    if (item.kind === 'drink') {
      return order.drinkType === item.drinkType && !order.drinkDone;
    }
    return false;
  }

  private findBestPassSlotForItem(
    player: PlayerState,
    item: HoldableItem,
  ): { slot: StationState; order: OrderTicket } | null {
    if (
      player.x < PASS_COUNTER_BOUNDS.minX ||
      player.x > PASS_COUNTER_BOUNDS.maxX ||
      player.z < PASS_COUNTER_BOUNDS.minZ ||
      player.z > PASS_COUNTER_BOUNDS.maxZ
    ) {
      return null;
    }
    let best: { slot: StationState; order: OrderTicket; score: number } | null = null;
    for (const slot of this.stations) {
      if (slot.kind !== 'pass_slot' || !slot.orderId) continue;
      const order = this.orders.find((o) => o.id === slot.orderId);
      if (!order || !this.canItemFitOrder(item, order)) continue;
      const d = dist(player.x, player.z, slot.x, slot.z);
      if (d > 3.5) continue;
      // Prefer closest matching slot, tie-break oldest order
      const score = d + order.orderNo * 0.05;
      if (!best || score < best.score) {
        best = { slot, order, score };
      }
    }
    return best ? { slot: best.slot, order: best.order } : null;
  }

  private findClosestCompletedPassSlot(
    player: PlayerState,
  ): { slot: StationState; order: OrderTicket } | null {
    let best: { slot: StationState; order: OrderTicket; d: number } | null = null;
    for (const slot of this.stations) {
      if (slot.kind !== 'pass_slot' || !slot.orderId) continue;
      const order = this.orders.find((o) => o.id === slot.orderId);
      if (!order || !this.isOrderComplete(order)) continue;
      const d = dist(player.x, player.z, slot.x, slot.z);
      if (d <= 2.1 && (!best || d < best.d)) {
        best = { slot, order, d };
      }
    }
    return best ? { slot: best.slot, order: best.order } : null;
  }

  private previewPassCounterHint(player: PlayerState): ActionHint | null {
    const h = player.holding;
    if (h && (h.kind === 'burger' || h.kind === 'fries' || h.kind === 'drink')) {
      const match = this.findBestPassSlotForItem(player, h);
      if (match) {
        return {
          icon: '📥',
          label: `#${match.order.orderNo}のトレイにのせる`,
          active: true,
          highlightX: match.slot.x,
          highlightZ: match.slot.z,
          kind: 'place',
        };
      }
    }

    if (!h) {
      const ready = this.findClosestCompletedPassSlot(player);
      if (ready) {
        return {
          icon:
            ready.order.serviceMode === 'drive_thru'
              ? '🚗'
              : ready.order.serviceMode === 'takeout'
                ? '🛍️'
                : '🍱',
          label: `#${ready.order.orderNo} (${ready.order.seatLabel}) を持つ`,
          active: true,
          highlightX: ready.slot.x,
          highlightZ: ready.slot.z,
          kind: 'pickup',
        };
      }
    }

    if (h?.kind === 'completed_order') {
      const emptySlot = this.stations.find(
        (s) => s.kind === 'pass_slot' && !s.orderId && dist(player.x, player.z, s.x, s.z) <= 1.7,
      );
      if (emptySlot) {
        return {
          icon: '📤',
          label: 'セット台に戻す',
          active: true,
          highlightX: emptySlot.x,
          highlightZ: emptySlot.z,
          kind: 'place',
        };
      }
    }

    return null;
  }

  private tryInteractPassCounter(player: PlayerState): boolean {
    const h = player.holding;

    if (h && (h.kind === 'burger' || h.kind === 'fries' || h.kind === 'drink')) {
      const match = this.findBestPassSlotForItem(player, h);
      if (!match) return false;
      const { slot, order } = match;
      if (h.kind === 'burger') order.burgerDone = true;
      else if (h.kind === 'fries') {
        order.friesDone = true;
        if (h.crispy) order.crispyFries = true;
      } else if (h.kind === 'drink') order.drinkDone = true;

      player.holding = null;
      if (this.isOrderComplete(order)) {
        slot.status = 'ready';
        this.pushFx('get', slot.x, slot.z, `#${order.orderNo} 完成✨`);
      } else {
        this.pushFx('assemble_done', slot.x, slot.z, 'セットOK');
      }
      return true;
    }

    if (!h) {
      const ready = this.findClosestCompletedPassSlot(player);
      if (!ready) return false;
      const { slot, order } = ready;
      slot.orderId = null;
      slot.status = 'idle';
      order.passSlotId = null;
      order.pickedUpByPlayerId = player.id;
      player.holding = {
        kind: 'completed_order',
        orderId: order.id,
        orderNo: order.orderNo,
        serviceMode: order.serviceMode,
        burgerType: order.burgerType,
        hasFries: order.needsFries,
        drinkType: order.drinkType,
        specialId: order.specialId,
        crispyFries: order.crispyFries,
      };
      this.assignPendingOrdersToFreePassSlots();
      return true;
    }

    if (h.kind === 'completed_order') {
      const emptySlot = this.stations.find(
        (s) => s.kind === 'pass_slot' && !s.orderId && dist(player.x, player.z, s.x, s.z) <= 1.7,
      );
      if (!emptySlot) return false;
      const order = this.orders.find((o) => o.id === h.orderId);
      if (order) {
        emptySlot.orderId = order.id;
        emptySlot.status = 'ready';
        order.passSlotId = emptySlot.id;
        order.pickedUpByPlayerId = null;
        player.holding = null;
        return true;
      }
    }

    return false;
  }

  private pickNextNeededBurgerType(): BurgerType {
    const types: BurgerType[] = ['cheese', 'teriyaki', 'lemon_chicken'];
    const supply: Record<BurgerType, number> = { cheese: 0, teriyaki: 0, lemon_chicken: 0 };
    const demand: Record<BurgerType, number> = { cheese: 0, teriyaki: 0, lemon_chicken: 0 };

    for (const o of this.orders) {
      if (!o.delivered && o.burgerType && !o.burgerDone) {
        demand[o.burgerType] += 1;
      }
    }
    for (const s of this.stations) {
      if (s.kind === 'assembly' && s.status !== 'idle' && s.burgerType) {
        supply[s.burgerType] += 1;
      }
    }
    for (const p of this.players) {
      if (p.holding?.kind === 'burger') {
        supply[p.holding.burgerType] += 1;
      }
    }

    // Prioritize oldest unfulfilled order whose burger isn't already supplied
    for (const o of this.orders) {
      if (!o.delivered && o.burgerType && !o.burgerDone) {
        if (demand[o.burgerType] > supply[o.burgerType]) {
          return o.burgerType;
        }
      }
    }
    // Fallback to any active order's burger
    for (const o of this.orders) {
      if (!o.delivered && o.burgerType && !o.burgerDone) {
        return o.burgerType;
      }
    }

    const fallback = types[this.cycleBurgerIdx % types.length];
    return fallback;
  }

  private findBestKitchenStation(player: PlayerState): StationState | null {
    let best: { s: StationState; score: number } | null = null;
    for (const s of this.stations) {
      if (s.kind === 'pass_slot' || s.kind === 'register' || s.kind === 'return_bin') continue;
      const d = dist(player.x, player.z, s.x, s.z);
      if (d > 1.88) continue;

      const usable = this.isKitchenStationUsable(player, s);
      // Prioritize usable stations strongly over non-usable ones
      const score = d + (usable ? 0 : 10);
      if (!best || score < best.score) {
        best = { s, score };
      }
    }
    return best ? best.s : null;
  }

  private isKitchenStationUsable(player: PlayerState, s: StationState): boolean {
    const h = player.holding;
    switch (s.kind) {
      case 'freezer':
        return !h || h.kind === 'raw_fries';
      case 'fryer':
        return (
          (h?.kind === 'raw_fries' && s.status === 'idle') ||
          (!h && (s.status === 'ready' || s.status === 'overcooked_crispy'))
        );
      case 'grill':
        return (!h && s.status === 'idle') || (!h && s.status === 'ready');
      case 'assembly':
        return (h?.kind === 'cooked_patty' && s.status === 'idle') || (!h && s.status === 'ready');
      case 'drink_cola':
      case 'drink_mikan':
      case 'drink_special':
        return (!h && s.status === 'idle') || (!h && s.status === 'ready');
      case 'trash':
        return Boolean(h && h.kind !== 'completed_order' && h.kind !== 'dirty_tray');
      default:
        return false;
    }
  }

  private previewKitchenStationHint(player: PlayerState, s: StationState): ActionHint {
    const h = player.holding;
    const basePos = { highlightX: s.x, highlightZ: s.z };

    switch (s.kind) {
      case 'freezer':
        if (!h) {
          return { icon: '❄️', label: '冷凍ポテトを取る', active: true, ...basePos, kind: 'station' };
        }
        if (h.kind === 'raw_fries') {
          return { icon: '❄️', label: '冷凍庫へ戻す', active: true, ...basePos, kind: 'station' };
        }
        return { icon: '❄️', label: '冷凍ポテト庫', active: false, ...basePos, kind: 'none' };

      case 'fryer':
        if (h?.kind === 'raw_fries' && s.status === 'idle') {
          return { icon: '🍟', label: 'ポテトを揚げる', active: true, ...basePos, kind: 'station' };
        }
        if (!h && (s.status === 'ready' || s.status === 'overcooked_crispy')) {
          return { icon: '🍟', label: '揚げたてポテトを取る', active: true, ...basePos, kind: 'pickup' };
        }
        if (s.status === 'cooking') {
          return { icon: '⏳', label: 'ポテト揚げ中…', active: false, ...basePos, kind: 'none' };
        }
        return { icon: '🍟', label: '冷凍ポテトを入れよう', active: false, ...basePos, kind: 'none' };

      case 'grill':
        if (!h && s.status === 'idle') {
          return { icon: '🥩', label: 'パティを焼く', active: true, ...basePos, kind: 'station' };
        }
        if (!h && s.status === 'ready') {
          return { icon: '🥩', label: '焼きたてパティを取る', active: true, ...basePos, kind: 'pickup' };
        }
        if (s.status === 'cooking') {
          return { icon: '🔥', label: 'パティ焼き中…', active: false, ...basePos, kind: 'none' };
        }
        return { icon: '🔥', label: 'グリル鉄板', active: false, ...basePos, kind: 'none' };

      case 'assembly':
        if (h?.kind === 'cooked_patty' && s.status === 'idle') {
          const nextBt = this.pickNextNeededBurgerType();
          const meta = BURGER_METAS[nextBt];
          return {
            icon: meta.icon,
            label: `${meta.shortName}を包む`,
            active: true,
            ...basePos,
            kind: 'station',
          };
        }
        if (!h && s.status === 'ready' && s.burgerType) {
          const meta = BURGER_METAS[s.burgerType];
          return {
            icon: meta.icon,
            label: `${meta.shortName}を取る`,
            active: true,
            ...basePos,
            kind: 'pickup',
          };
        }
        if (s.status === 'cooking') {
          return { icon: '🍔', label: 'バーガー組み立て中…', active: false, ...basePos, kind: 'none' };
        }
        return { icon: '🍔', label: '焼いたパティを運ぼう', active: false, ...basePos, kind: 'none' };

      case 'drink_cola':
      case 'drink_mikan':
      case 'drink_special': {
        const dt: DrinkType =
          s.kind === 'drink_cola' ? 'cola' : s.kind === 'drink_mikan' ? 'mikan' : 'special';
        const dm = getDrinkMeta(dt, this.dailySpecialId);
        if (!h && s.status === 'idle') {
          return { icon: dm.icon, label: `${dm.shortName}を注ぐ`, active: true, ...basePos, kind: 'station' };
        }
        if (!h && s.status === 'ready') {
          return { icon: dm.icon, label: `${dm.shortName}を取る`, active: true, ...basePos, kind: 'pickup' };
        }
        if (s.status === 'cooking') {
          return { icon: dm.icon, label: `${dm.shortName}準備中…`, active: false, ...basePos, kind: 'none' };
        }
        return { icon: dm.icon, label: dm.name, active: false, ...basePos, kind: 'none' };
      }

      case 'trash':
        if (h && h.kind !== 'completed_order' && h.kind !== 'dirty_tray') {
          return { icon: '🗑️', label: '持ち物を片付ける', active: true, ...basePos, kind: 'trash' };
        }
        return { icon: '🗑️', label: 'キッチンダスト', active: false, ...basePos, kind: 'none' };

      default:
        return { icon: '🐾', label: 'アクション', active: false, kind: 'none' };
    }
  }

  private interactKitchenStation(player: PlayerState, s: StationState): void {
    const h = player.holding;
    switch (s.kind) {
      case 'freezer':
        if (!h) {
          player.holding = { kind: 'raw_fries' };
        } else if (h.kind === 'raw_fries') {
          player.holding = null;
        }
        break;

      case 'fryer':
        if (h?.kind === 'raw_fries' && s.status === 'idle') {
          player.holding = null;
          s.status = 'cooking';
          s.cookTimer = 0;
          s.progress = 0;
          s.cookDuration = 3.5;
          s.readyElapsed = 0;
          s.item = null;
        } else if (!h && (s.status === 'ready' || s.status === 'overcooked_crispy')) {
          player.holding = s.item ?? { kind: 'fries' };
          player.stats.friesCount += 1;
          s.status = 'idle';
          s.progress = 0;
          s.cookTimer = 0;
          s.readyElapsed = 0;
          s.item = null;
        }
        break;

      case 'grill':
        if (!h && s.status === 'idle') {
          s.status = 'cooking';
          s.cookTimer = 0;
          s.progress = 0;
          s.cookDuration = 3.4;
          s.item = null;
        } else if (!h && s.status === 'ready') {
          player.holding = { kind: 'cooked_patty' };
          s.status = 'idle';
          s.progress = 0;
          s.cookTimer = 0;
          s.item = null;
        }
        break;

      case 'assembly':
        if (h?.kind === 'cooked_patty' && s.status === 'idle') {
          const bt = this.pickNextNeededBurgerType();
          this.cycleBurgerIdx += 1;
          player.holding = null;
          s.burgerType = bt;
          s.status = 'cooking';
          s.cookTimer = 0;
          s.progress = 0;
          s.cookDuration = 1.6;
          s.item = null;
        } else if (!h && s.status === 'ready' && s.item) {
          player.holding = s.item;
          player.stats.burgerCount += 1;
          s.status = 'idle';
          s.progress = 0;
          s.cookTimer = 0;
          s.burgerType = undefined;
          s.item = null;
        }
        break;

      case 'drink_cola':
      case 'drink_mikan':
      case 'drink_special':
        if (!h && s.status === 'idle') {
          s.status = 'cooking';
          s.cookTimer = 0;
          s.progress = 0;
          s.cookDuration = s.kind === 'drink_special' ? 2.1 : 2.0;
          s.item = null;
        } else if (!h && s.status === 'ready' && s.item) {
          player.holding = s.item;
          player.stats.drinkCount += 1;
          s.status = 'idle';
          s.progress = 0;
          s.cookTimer = 0;
          s.item = null;
        }
        break;

      case 'trash':
        if (h && h.kind !== 'completed_order' && h.kind !== 'dirty_tray') {
          player.holding = null;
        }
        break;
    }
  }

  private formatCustomerOrderShort(c: CustomerState): string {
    const recipe = ORDER_RECIPES[c.orderKind];
    if (!c.drinkType) return recipe.shortLabel;
    const dm = getDrinkMeta(c.drinkType, this.dailySpecialId);
    return `${recipe.shortLabel}＋${dm.shortName}`;
  }

  private pushFx(kind: FxKind, x: number, z: number, label?: string): void {
    this.fxEvents.push({
      seq: ++this.fxSeq,
      kind,
      x,
      z,
      label,
    });
  }

  public getSnapshot(): GameSnapshot {
    return {
      phase: this.phase,
      difficulty: this.difficulty,
      dailySpecialId: this.dailySpecialId,
      timeRemaining: this.timeRemaining,
      totalDuration: GAME_DURATION_SEC,
      lastOrderActive: this.lastOrderActive,
      salesYen: this.salesYen,
      servedCount: this.servedCount,
      checkoutCount: this.checkoutCount,
      registerRuleActive: this.registerRuleActive,
      driveThruActive: this.driveThruActive,
      driveThruCar: this.driveThruCar ? { ...this.driveThruCar } : null,
      tickerMessage: this.tickerMessage,
      players: this.players.map((p) => ({
        ...p,
        stats: { ...p.stats },
        holding: p.holding ? { ...p.holding } : null,
      })),
      chef: { ...this.chef },
      customers: this.customers.map((c) => ({
        ...c,
        path: [], // Omit path arrays from network snapshots to keep JSON ultra-lightweight
      })),
      orders: this.orders.map((o) => ({ ...o })),
      stations: this.stations.map((s) => ({
        ...s,
        item: s.item ? { ...s.item } : null,
      })),
      seats: this.seats.map((seat) => ({
        ...seat,
        servedOrderPreview: seat.servedOrderPreview ? { ...seat.servedOrderPreview } : null,
      })),
      fxEvents: this.fxEvents.slice(-12),
      resultData: this.resultData,
    };
  }
}

export function computeActionHintFromSnapshot(
  snapshot: GameSnapshot,
  playerId: string,
): ActionHint {
  if (snapshot.phase !== 'playing') {
    return { icon: '🐾', label: 'アクション', active: false, kind: 'none' };
  }
  const player = snapshot.players.find((p) => p.id === playerId);
  if (!player) {
    return { icon: '🐾', label: 'アクション', active: false, kind: 'none' };
  }

  const h = player.holding;

  // 1. Serve Drive-Thru window OR indoor waiting customer
  if (h) {
    const dtCar = snapshot.driveThruCar;
    if (
      dtCar &&
      dtCar.phase === 'waiting_food' &&
      dtCar.orderId &&
      dist(player.x, player.z, DRIVE_THRU_HANDOFF_POINT.x, DRIVE_THRU_HANDOFF_POINT.z) <=
        DRIVE_THRU_HANDOFF_RADIUS
    ) {
      const dtOrder = snapshot.orders.find((o) => o.id === dtCar.orderId && !o.delivered);
      if (dtOrder) {
        const dtMatches =
          (h.kind === 'completed_order' &&
            (h.orderId === dtOrder.id ||
              (h.burgerType === dtOrder.burgerType &&
                h.hasFries === dtOrder.needsFries &&
                h.drinkType === dtOrder.drinkType))) ||
          (h.kind === 'burger' &&
            dtOrder.burgerType === h.burgerType &&
            !dtOrder.needsFries &&
            !dtOrder.drinkType) ||
          (h.kind === 'fries' && !dtOrder.burgerType && dtOrder.needsFries && !dtOrder.drinkType);
        if (dtMatches) {
          return {
            icon: '🚗',
            label: 'DT窓口へお渡し＆会計',
            active: true,
            highlightX: DRIVE_THRU_HANDOFF_POINT.x,
            highlightZ: DRIVE_THRU_HANDOFF_POINT.z,
            kind: 'serve',
          };
        }
      }
    }

    let bestServe: { c: CustomerState; d: number } | null = null;
    for (const c of snapshot.customers) {
      if (c.phase !== 'waiting_food' || !c.orderId) continue;
      const seat = snapshot.seats.find((s) => s.id === c.seatId);
      const d = Math.min(
        dist(player.x, player.z, c.x, c.z),
        seat ? dist(player.x, player.z, seat.tableX, seat.tableZ) : 99,
      );
      if (d > 2.55) continue;
      const order = snapshot.orders.find((o) => o.id === c.orderId && !o.delivered);
      if (!order) continue;
      let matches = false;
      if (h.kind === 'completed_order') {
        matches =
          h.orderId === order.id ||
          (h.burgerType === order.burgerType &&
            h.hasFries === order.needsFries &&
            h.drinkType === order.drinkType);
      } else if (
        h.kind === 'burger' &&
        order.burgerType === h.burgerType &&
        !order.needsFries &&
        !order.drinkType
      ) {
        matches = true;
      } else if (h.kind === 'fries' && !order.burgerType && order.needsFries && !order.drinkType) {
        matches = true;
      }
      if (matches && (!bestServe || d < bestServe.d)) {
        bestServe = { c, d };
      }
    }
    if (bestServe) {
      return {
        icon: bestServe.c.serviceMode === 'takeout' ? '🛍️' : '🍽️',
        label: `${bestServe.c.seatLabel}へお渡し`,
        active: true,
        highlightX: bestServe.c.x,
        highlightZ: bestServe.c.z,
        kind: 'serve',
      };
    }
  }

  // 2. Wake sleepy / playful cat (Drive-Thru driver or indoor)
  if (
    snapshot.driveThruCar &&
    snapshot.driveThruCar.phase === 'waiting_food' &&
    snapshot.driveThruCar.mood !== 'normal' &&
    dist(player.x, player.z, DRIVE_THRU_HANDOFF_POINT.x, DRIVE_THRU_HANDOFF_POINT.z) <=
      DRIVE_THRU_HANDOFF_RADIUS
  ) {
    return {
      icon: '💬',
      label: 'DTのお客さんに声かけ',
      active: true,
      highlightX: DRIVE_THRU_HANDOFF_POINT.x,
      highlightZ: DRIVE_THRU_HANDOFF_POINT.z,
      kind: 'wake',
    };
  }

  let bestSleepy: { c: CustomerState; d: number } | null = null;
  for (const c of snapshot.customers) {
    if (c.mood === 'normal') continue;
    const d = dist(player.x, player.z, c.x, c.z);
    if (d <= 2.2 && (!bestSleepy || d < bestSleepy.d)) {
      bestSleepy = { c, d };
    }
  }
  if (bestSleepy) {
    return {
      icon: '💬',
      label: 'やさしく声をかける',
      active: true,
      highlightX: bestSleepy.c.x,
      highlightZ: bestSleepy.c.z,
      kind: 'wake',
    };
  }

  // 3. Register / Order
  let bestReg: { c: CustomerState; d: number } | null = null;
  for (const c of snapshot.customers) {
    if (c.phase !== 'waiting_register') continue;
    const regSt = snapshot.stations.find((s) => s.kind === 'register' && s.index === c.registerIndex);
    const d = Math.min(
      dist(player.x, player.z, c.x, c.z),
      regSt ? dist(player.x, player.z, regSt.x, regSt.z) : 99,
    );
    if (d <= 2.25 && (!bestReg || d < bestReg.d)) {
      bestReg = { c, d };
    }
  }
  if (bestReg) {
    return {
      icon: snapshot.registerRuleActive ? '💰' : '📋',
      label: snapshot.registerRuleActive ? 'スマイルレジ会計' : '注文を受ける',
      active: true,
      highlightX: bestReg.c.x,
      highlightZ: bestReg.c.z,
      kind: snapshot.registerRuleActive ? 'register' : 'take_order',
    };
  }

  // 4. Clean dirty seat
  if (!h) {
    let bestDirty: { s: SeatState; d: number } | null = null;
    for (const s of snapshot.seats) {
      if (!s.dirty) continue;
      const d = dist(player.x, player.z, s.tableX, s.tableZ);
      if (d <= 2.05 && (!bestDirty || d < bestDirty.d)) {
        bestDirty = { s, d };
      }
    }
    if (bestDirty) {
      return {
        icon: '🧹',
        label: `${bestDirty.s.label}を片付ける`,
        active: true,
        highlightX: bestDirty.s.tableX,
        highlightZ: bestDirty.s.tableZ,
        kind: 'clean',
      };
    }
  }

  // 5. Return dirty tray
  if (h?.kind === 'dirty_tray') {
    const bin = snapshot.stations.find((s) => s.kind === 'return_bin');
    if (bin && dist(player.x, player.z, bin.x, bin.z) <= 2.15) {
      return {
        icon: '♻️',
        label: 'トレイを返却する',
        active: true,
        highlightX: bin.x,
        highlightZ: bin.z,
        kind: 'return_bin',
      };
    }
  }

  // 6. Pass counter
  if (
    h &&
    (h.kind === 'burger' || h.kind === 'fries' || h.kind === 'drink') &&
    player.x >= PASS_COUNTER_BOUNDS.minX &&
    player.x <= PASS_COUNTER_BOUNDS.maxX &&
    player.z >= PASS_COUNTER_BOUNDS.minZ &&
    player.z <= PASS_COUNTER_BOUNDS.maxZ
  ) {
    let bestSlot: { slot: StationState; order: OrderTicket; score: number } | null = null;
    for (const slot of snapshot.stations) {
      if (slot.kind !== 'pass_slot' || !slot.orderId) continue;
      const order = snapshot.orders.find((o) => o.id === slot.orderId);
      if (!order || order.delivered || order.pickedUpByPlayerId) continue;
      const fits =
        (h.kind === 'burger' && order.burgerType === h.burgerType && !order.burgerDone) ||
        (h.kind === 'fries' && order.needsFries && !order.friesDone) ||
        (h.kind === 'drink' && order.drinkType === h.drinkType && !order.drinkDone);
      if (!fits) continue;
      const d = dist(player.x, player.z, slot.x, slot.z);
      if (d > 3.5) continue;
      const score = d + order.orderNo * 0.05;
      if (!bestSlot || score < bestSlot.score) bestSlot = { slot, order, score };
    }
    if (bestSlot) {
      return {
        icon: '📥',
        label: `#${bestSlot.order.orderNo}のトレイにのせる`,
        active: true,
        highlightX: bestSlot.slot.x,
        highlightZ: bestSlot.slot.z,
        kind: 'place',
      };
    }
  }

  if (!h) {
    let bestReady: { slot: StationState; order: OrderTicket; d: number } | null = null;
    for (const slot of snapshot.stations) {
      if (slot.kind !== 'pass_slot' || !slot.orderId) continue;
      const order = snapshot.orders.find((o) => o.id === slot.orderId);
      if (!order || !(order.burgerDone && order.friesDone && order.drinkDone)) continue;
      const d = dist(player.x, player.z, slot.x, slot.z);
      if (d <= 2.1 && (!bestReady || d < bestReady.d)) {
        bestReady = { slot, order, d };
      }
    }
    if (bestReady) {
      return {
        icon:
          bestReady.order.serviceMode === 'drive_thru'
            ? '🚗'
            : bestReady.order.serviceMode === 'takeout'
              ? '🛍️'
              : '🍱',
        label: `#${bestReady.order.orderNo} (${bestReady.order.seatLabel}) を持つ`,
        active: true,
        highlightX: bestReady.slot.x,
        highlightZ: bestReady.slot.z,
        kind: 'pickup',
      };
    }
  }

  if (h?.kind === 'completed_order') {
    const emptySlot = snapshot.stations.find(
      (s) => s.kind === 'pass_slot' && !s.orderId && dist(player.x, player.z, s.x, s.z) <= 1.7,
    );
    if (emptySlot) {
      return {
        icon: '📤',
        label: 'セット台に戻す',
        active: true,
        highlightX: emptySlot.x,
        highlightZ: emptySlot.z,
        kind: 'place',
      };
    }
  }

  // 7. Kitchen stations
  let bestSt: { s: StationState; score: number } | null = null;
  for (const s of snapshot.stations) {
    if (s.kind === 'pass_slot' || s.kind === 'register' || s.kind === 'return_bin') continue;
    const d = dist(player.x, player.z, s.x, s.z);
    if (d > 1.88) continue;
    const usable =
      (s.kind === 'freezer' && (!h || h.kind === 'raw_fries')) ||
      (s.kind === 'fryer' &&
        ((h?.kind === 'raw_fries' && s.status === 'idle') ||
          (!h && (s.status === 'ready' || s.status === 'overcooked_crispy')))) ||
      (s.kind === 'grill' && !h && (s.status === 'idle' || s.status === 'ready')) ||
      (s.kind === 'assembly' &&
        ((h?.kind === 'cooked_patty' && s.status === 'idle') || (!h && s.status === 'ready'))) ||
      ((s.kind === 'drink_cola' || s.kind === 'drink_mikan' || s.kind === 'drink_special') &&
        !h &&
        (s.status === 'idle' || s.status === 'ready')) ||
      (s.kind === 'trash' && Boolean(h && h.kind !== 'completed_order' && h.kind !== 'dirty_tray'));
    const score = d + (usable ? 0 : 10);
    if (!bestSt || score < bestSt.score) bestSt = { s, score };
  }

  if (bestSt) {
    const s = bestSt.s;
    const basePos = { highlightX: s.x, highlightZ: s.z };
    if (s.kind === 'freezer') {
      if (!h) return { icon: '❄️', label: '冷凍ポテトを取る', active: true, ...basePos, kind: 'station' };
      if (h.kind === 'raw_fries')
        return { icon: '❄️', label: '冷凍庫へ戻す', active: true, ...basePos, kind: 'station' };
    } else if (s.kind === 'fryer') {
      if (h?.kind === 'raw_fries' && s.status === 'idle')
        return { icon: '🍟', label: 'ポテトを揚げる', active: true, ...basePos, kind: 'station' };
      if (!h && (s.status === 'ready' || s.status === 'overcooked_crispy'))
        return { icon: '🍟', label: '揚げたてポテトを取る', active: true, ...basePos, kind: 'pickup' };
      if (s.status === 'cooking')
        return { icon: '⏳', label: 'ポテト揚げ中…', active: false, ...basePos, kind: 'none' };
      return { icon: '🍟', label: '冷凍ポテトを入れよう', active: false, ...basePos, kind: 'none' };
    } else if (s.kind === 'grill') {
      if (!h && s.status === 'idle')
        return { icon: '🥩', label: 'パティを焼く', active: true, ...basePos, kind: 'station' };
      if (!h && s.status === 'ready')
        return { icon: '🥩', label: '焼きたてパティを取る', active: true, ...basePos, kind: 'pickup' };
      if (s.status === 'cooking')
        return { icon: '🔥', label: 'パティ焼き中…', active: false, ...basePos, kind: 'none' };
    } else if (s.kind === 'assembly') {
      if (h?.kind === 'cooked_patty' && s.status === 'idle') {
        const nextOrder = snapshot.orders.find((o) => !o.delivered && o.burgerType && !o.burgerDone);
        const bt: BurgerType = nextOrder?.burgerType ?? 'cheese';
        const meta = BURGER_METAS[bt];
        return { icon: meta.icon, label: `${meta.shortName}を包む`, active: true, ...basePos, kind: 'station' };
      }
      if (!h && s.status === 'ready' && s.burgerType) {
        const meta = BURGER_METAS[s.burgerType];
        return { icon: meta.icon, label: `${meta.shortName}を取る`, active: true, ...basePos, kind: 'pickup' };
      }
      if (s.status === 'cooking')
        return { icon: '🍔', label: 'バーガー組み立て中…', active: false, ...basePos, kind: 'none' };
      return { icon: '🍔', label: '焼いたパティを運ぼう', active: false, ...basePos, kind: 'none' };
    } else if (s.kind === 'drink_cola' || s.kind === 'drink_mikan' || s.kind === 'drink_special') {
      const dt: DrinkType =
        s.kind === 'drink_cola' ? 'cola' : s.kind === 'drink_mikan' ? 'mikan' : 'special';
      const dm = getDrinkMeta(dt, snapshot.dailySpecialId);
      if (!h && s.status === 'idle')
        return { icon: dm.icon, label: `${dm.shortName}を注ぐ`, active: true, ...basePos, kind: 'station' };
      if (!h && s.status === 'ready')
        return { icon: dm.icon, label: `${dm.shortName}を取る`, active: true, ...basePos, kind: 'pickup' };
      if (s.status === 'cooking')
        return { icon: dm.icon, label: `${dm.shortName}準備中…`, active: false, ...basePos, kind: 'none' };
    } else if (s.kind === 'trash' && h && h.kind !== 'completed_order' && h.kind !== 'dirty_tray') {
      return { icon: '🗑️', label: '持ち物を片付ける', active: true, ...basePos, kind: 'trash' };
    }
  }

  return { icon: '🐾', label: 'ちかくでタップ', active: false, kind: 'none' };
}
