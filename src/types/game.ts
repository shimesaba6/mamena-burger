export type DifficultyId = 'easy' | 'normal' | 'hard';

export type GamePhase = 'title' | 'lobby' | 'menu_preview' | 'playing' | 'result';

export type PlayerSlot = 0 | 1 | 2 | 3;

export type EmoteType = 'meow' | 'purr' | 'bow';

export type BurgerType = 'cheese' | 'teriyaki' | 'lemon_chicken';

export type DrinkType = 'cola' | 'mikan' | 'special';

export type DailySpecialId = 'vanilla_shake' | 'lemon_shake' | 'mikan_pie';

export type ServiceMode = 'dine_in' | 'takeout' | 'drive_thru';

export type OrderKind =
  | 'set_a'
  | 'set_b'
  | 'set_c'
  | 'single_cheese'
  | 'single_teriyaki'
  | 'single_lemon'
  | 'single_fries';

export type HoldableItem =
  | { kind: 'raw_fries' }
  | { kind: 'fries'; crispy?: boolean }
  | { kind: 'cooked_patty' }
  | { kind: 'burger'; burgerType: BurgerType }
  | { kind: 'drink'; drinkType: DrinkType; specialId?: DailySpecialId }
  | {
      kind: 'completed_order';
      orderId: string;
      orderNo: number;
      serviceMode: ServiceMode;
      burgerType?: BurgerType;
      hasFries: boolean;
      drinkType?: DrinkType;
      specialId?: DailySpecialId;
      crispyFries?: boolean;
    }
  | { kind: 'dirty_tray' };

export type StationKind =
  | 'freezer'
  | 'fryer'
  | 'grill'
  | 'assembly'
  | 'drink_cola'
  | 'drink_mikan'
  | 'drink_special'
  | 'pass_slot'
  | 'register'
  | 'return_bin'
  | 'trash';

export type StationStatus = 'idle' | 'cooking' | 'ready' | 'overcooked_crispy' | 'occupied';

export interface StationState {
  id: string;
  kind: StationKind;
  index: number;
  label: string;
  x: number;
  z: number;
  interactX: number;
  interactZ: number;
  status: StationStatus;
  progress: number;
  cookTimer: number;
  cookDuration: number;
  readyElapsed: number;
  burgerType?: BurgerType;
  item: HoldableItem | null;
  orderId: string | null;
  assignedPlayerId: string | null;
}

export type SeatStyle = 'booth' | 'table' | 'window' | 'bench';

export interface SeatState {
  id: string;
  index: number;
  label: string;
  serviceMode: ServiceMode;
  style: SeatStyle;
  x: number;
  z: number;
  tableX: number;
  tableZ: number;
  standX: number;
  standZ: number;
  facingX: number;
  facingZ: number;
  occupantId: string | null;
  dirty: boolean;
  servedOrderPreview: {
    burgerType?: BurgerType;
    hasFries: boolean;
    drinkType?: DrinkType;
    specialId?: DailySpecialId;
  } | null;
}

export type CustomerPhase =
  | 'entering'
  | 'waiting_register'
  | 'waiting_payment'
  | 'walking_to_seat'
  | 'waiting_food'
  | 'eating'
  | 'leaving';

export type CustomerMood = 'normal' | 'sleeping' | 'playing';

export interface Vec2 {
  x: number;
  z: number;
}

export interface CustomerState {
  id: string;
  catId: string;
  name: string;
  x: number;
  z: number;
  vx: number;
  vz: number;
  facingX: number;
  walkPhase: number;
  phase: CustomerPhase;
  mood: CustomerMood;
  moodLine: string;
  waitTimer: number;
  registerIndex: number;
  seatId: string;
  seatLabel: string;
  serviceMode: ServiceMode;
  orderId: string | null;
  orderKind: OrderKind;
  drinkType?: DrinkType;
  hasCoupon: boolean;
  registerLine: string;
  registerRetryLine: string;
  activeRegisterPlayerId: string | null;
  eatTimer: number;
  eatDuration: number;
  speech: string;
  speechTimer: number;
  path: Vec2[];
}

export interface OrderTicket {
  id: string;
  orderNo: number;
  customerId: string;
  customerCatId: string;
  customerName: string;
  seatId: string;
  seatLabel: string;
  serviceMode: ServiceMode;
  kind: OrderKind;
  burgerType?: BurgerType;
  needsFries: boolean;
  drinkType?: DrinkType;
  specialId: DailySpecialId;
  priceYen: number;
  hasCoupon: boolean;
  paid: boolean;
  passSlotId: string | null;
  burgerDone: boolean;
  friesDone: boolean;
  crispyFries: boolean;
  drinkDone: boolean;
  pickedUpByPlayerId: string | null;
  delivered: boolean;
  createdAt: number;
}

export interface PlayerStats {
  friesCount: number;
  burgerCount: number;
  drinkCount: number;
  serveCount: number;
  cleanCount: number;
  registerCount: number;
  wakeCount: number;
  orderTakeCount: number;
  driveThruCount: number;
}

export interface PlayerState {
  id: string;
  slot: PlayerSlot;
  name: string;
  catId: string;
  color: string;
  x: number;
  z: number;
  vx: number;
  vz: number;
  facingX: number;
  walkPhase: number;
  holding: HoldableItem | null;
  workingStationId: string | null;
  workProgress: number;
  emote: EmoteType | null;
  emoteTimer: number;
  emoteCooldown: number;
  connected: boolean;
  isHost: boolean;
  stats: PlayerStats;
}

export interface ChefState {
  x: number;
  z: number;
  facingX: number;
  walkPhase: number;
  action: 'idle' | 'walking' | 'grilling' | 'checkout';
  speech: string;
  speechTimer: number;
  targetGrillId: string | null;
}

export type FxKind =
  | 'get'
  | 'cat'
  | 'purr'
  | 'bow'
  | 'fry_done'
  | 'grill_done'
  | 'assemble_done'
  | 'pour_done'
  | 'order_taken'
  | 'register_ok'
  | 'register_retry'
  | 'clean'
  | 'wake'
  | 'crispy_note'
  | 'last_order'
  | 'finish';

export interface FxEvent {
  seq: number;
  kind: FxKind;
  x: number;
  z: number;
  label?: string;
}

export interface RegisterPrompt {
  customerId: string;
  customerCatId: string;
  customerName: string;
  orderSummary: string;
  line: string;
  feedback: string | null;
  isRetry: boolean;
}

export interface AwardEntry {
  id: string;
  icon: string;
  title: string;
  winnerSlot: PlayerSlot;
  winnerName: string;
  winnerCatId: string;
  winnerColor: string;
  count: number;
  unit: string;
}

export interface ResultData {
  difficulty: DifficultyId;
  rank: 'S' | 'A' | 'B' | 'C';
  titleBadge: string;
  titleReason: string;
  chefComment: string;
  servedCount: number;
  checkoutCount: number;
  salesYen: number;
  score: number;
  playerCount: number;
  isMultiplayer: boolean;
  usedRegisterRule: boolean;
  awards: AwardEntry[];
  dailySpecialId: DailySpecialId;
  dateIso: string;
  isNewRecord?: boolean;
}

export type DriveThruCarPhase = 'approaching' | 'waiting_food' | 'leaving';

export interface DriveThruCarState {
  id: string;
  catId: string;
  catName: string;
  carColor: string;
  isKeiVan: boolean;
  x: number;
  z: number;
  phase: DriveThruCarPhase;
  orderId: string | null;
  orderKind: OrderKind;
  drinkType?: DrinkType;
  priceYen: number;
  waitTimer: number;
  mood: CustomerMood;
  moodLine: string;
  speech: string;
  speechTimer: number;
}

export interface GameSnapshot {
  phase: GamePhase;
  difficulty: DifficultyId;
  dailySpecialId: DailySpecialId;
  timeRemaining: number;
  totalDuration: number;
  lastOrderActive: boolean;
  salesYen: number;
  servedCount: number;
  checkoutCount: number;
  registerRuleActive: boolean;
  driveThruActive: boolean;
  driveThruCar: DriveThruCarState | null;
  tickerMessage: string;
  players: PlayerState[];
  chef: ChefState;
  customers: CustomerState[];
  orders: OrderTicket[];
  stations: StationState[];
  seats: SeatState[];
  fxEvents: FxEvent[];
  resultData: ResultData | null;
}

export interface ActionHint {
  icon: string;
  label: string;
  active: boolean;
  highlightX?: number;
  highlightZ?: number;
  kind:
    | 'none'
    | 'take_order'
    | 'register'
    | 'wake'
    | 'serve'
    | 'clean'
    | 'station'
    | 'pickup'
    | 'place'
    | 'return_bin'
    | 'trash';
}

export interface RankingRecord {
  salesYen: number;
  score: number;
  rank: 'S' | 'A' | 'B' | 'C';
  titleBadge: string;
  playerCount: number;
  dateLabel: string;
}

export interface LobbyMember {
  id: string;
  slot: PlayerSlot;
  name: string;
  catId: string;
  color: string;
  isHost: boolean;
  connected: boolean;
}
