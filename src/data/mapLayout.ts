import type { SeatState, StationState, Vec2 } from '../types/game';

// Real store floor plan proportions: North (-Z) = Dining Hall, South (+Z) = Kitchen & Backroom
export const STORE_WIDTH = 22;
export const STORE_HEIGHT = 15;

// Primary Entrance: North-West Vestibule (風除室)
export const ENTRANCE_NW_OUTSIDE: Vec2 = { x: 1.7, z: -1.1 };
export const ENTRANCE_NW_VESTIBULE: Vec2 = { x: 1.7, z: 1.45 };
export const ENTRANCE_NW_INSIDE: Vec2 = { x: 4.1, z: 1.65 };

// Secondary Entrance: East-Center Vestibule (風除室)
export const ENTRANCE_EAST_OUTSIDE: Vec2 = { x: 23.1, z: 5.7 };
export const ENTRANCE_EAST_VESTIBULE: Vec2 = { x: 20.3, z: 5.7 };
export const ENTRANCE_EAST_INSIDE: Vec2 = { x: 17.8, z: 5.7 };

// Legacy aliases kept for compatibility
export const ENTRANCE_POS: Vec2 = ENTRANCE_NW_OUTSIDE;
export const ENTRANCE_INSIDE_POS: Vec2 = ENTRANCE_NW_INSIDE;

// Crew player spawns inside the Kitchen behind the main counter
export const PLAYER_SPAWNS: Vec2[] = [
  { x: 6.4, z: 6.2 },
  { x: 9.8, z: 6.2 },
  { x: 3.1, z: 6.6 },
  { x: 12.8, z: 6.2 },
];

// Chef Cat stands in the kitchen aisle between 作り台 (assembly) and 肉（グリル）
export const CHEF_HOME: Vec2 = { x: 6.45, z: 8.6 };

export interface RectObstacle {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  blocksPlayer?: boolean;
  blocksCustomer?: boolean;
}

// Customers line up on the NORTH (hall) side of the 3 white POS registers (注文口・レジ)
export const REGISTER_QUEUE_SPOTS: Vec2[] = [
  { x: 6.1, z: 3.75 },
  { x: 8.2, z: 3.75 },
  { x: 10.3, z: 3.75 },
];

// Pass counter interactive bounding box (used for auto-snapping food onto trays along 受渡口)
export const PASS_COUNTER_BOUNDS = {
  minX: 10.8,
  maxX: 17.2,
  minZ: 3.1,
  maxZ: 7.4,
};

export function createInitialStations(): StationState[] {
  return [
    // === WEST WALL UPPER: のみもの (Drinks) & アイス (Ice Cream / Shake Special) ===
    {
      id: 'drink_cola',
      kind: 'drink_cola',
      index: 0,
      label: 'のみもの（コーラ）',
      x: 0.95,
      z: 3.45,
      interactX: 1.85,
      interactZ: 3.45,
      status: 'idle',
      progress: 0,
      cookTimer: 0,
      cookDuration: 2.0,
      readyElapsed: 0,
      item: null,
      orderId: null,
      assignedPlayerId: null,
    },
    {
      id: 'drink_mikan',
      kind: 'drink_mikan',
      index: 1,
      label: 'のみもの（島みかん）',
      x: 0.95,
      z: 4.35,
      interactX: 1.85,
      interactZ: 4.35,
      status: 'idle',
      progress: 0,
      cookTimer: 0,
      cookDuration: 2.0,
      readyElapsed: 0,
      item: null,
      orderId: null,
      assignedPlayerId: null,
    },
    {
      id: 'drink_special',
      kind: 'drink_special',
      index: 2,
      label: 'アイス・おすすめ機',
      x: 2.85,
      z: 3.75,
      interactX: 2.85,
      interactZ: 4.9,
      status: 'idle',
      progress: 0,
      cookTimer: 0,
      cookDuration: 2.1,
      readyElapsed: 0,
      item: null,
      orderId: null,
      assignedPlayerId: null,
    },

    // === WEST WALL LOWER (below Drive-Thru window): ポテト & あげ (Fryers) ===
    {
      id: 'fryer_1',
      kind: 'fryer',
      index: 0,
      label: 'ポテト（フライヤー台）',
      x: 1.05,
      z: 8.35,
      interactX: 2.15,
      interactZ: 8.35,
      status: 'idle',
      progress: 0,
      cookTimer: 0,
      cookDuration: 3.5,
      readyElapsed: 0,
      item: null,
      orderId: null,
      assignedPlayerId: null,
    },
    {
      id: 'fryer_2',
      kind: 'fryer',
      index: 1,
      label: 'あげ（フライヤー）',
      x: 1.05,
      z: 10.05,
      interactX: 2.15,
      interactZ: 10.05,
      status: 'idle',
      progress: 0,
      cookTimer: 0,
      cookDuration: 3.5,
      readyElapsed: 0,
      item: null,
      orderId: null,
      assignedPlayerId: null,
    },

    // === SOUTH-WEST: れいぞうこ (Walk-in Refrigerator / Frozen Fries Door) ===
    {
      id: 'freezer_1',
      kind: 'freezer',
      index: 0,
      label: 'れいぞうこ（冷凍ポテト）',
      x: 2.95,
      z: 12.2,
      interactX: 2.95,
      interactZ: 11.45,
      status: 'idle',
      progress: 0,
      cookTimer: 0,
      cookDuration: 0,
      readyElapsed: 0,
      item: null,
      orderId: null,
      assignedPlayerId: null,
    },

    // === CENTER-LEFT VERTICAL ISLAND: 作り台 (Hamburger Assembly Table) ===
    {
      id: 'assembly_1',
      kind: 'assembly',
      index: 0,
      label: '作り台①（バーガー組立）',
      x: 4.5,
      z: 8.45,
      interactX: 5.65,
      interactZ: 8.45,
      status: 'idle',
      progress: 0,
      cookTimer: 0,
      cookDuration: 1.6,
      readyElapsed: 0,
      item: null,
      orderId: null,
      assignedPlayerId: null,
    },
    {
      id: 'assembly_2',
      kind: 'assembly',
      index: 1,
      label: '作り台②（バーガー組立）',
      x: 4.5,
      z: 10.2,
      interactX: 5.65,
      interactZ: 10.2,
      status: 'idle',
      progress: 0,
      cookTimer: 0,
      cookDuration: 1.6,
      readyElapsed: 0,
      item: null,
      orderId: null,
      assignedPlayerId: null,
    },

    // === RIGHT OF 作り台 (Partitioned Kitchen Block): 肉（グリル）& 台（資材/ダスト） ===
    {
      id: 'grill_1',
      kind: 'grill',
      index: 0,
      label: '肉（グリル①）',
      x: 8.2,
      z: 8.05,
      interactX: 7.05,
      interactZ: 8.05,
      status: 'idle',
      progress: 0,
      cookTimer: 0,
      cookDuration: 3.4,
      readyElapsed: 0,
      item: null,
      orderId: null,
      assignedPlayerId: null,
    },
    {
      id: 'grill_2',
      kind: 'grill',
      index: 1,
      label: '肉（グリル②）',
      x: 8.2,
      z: 9.2,
      interactX: 7.05,
      interactZ: 9.2,
      status: 'idle',
      progress: 0,
      cookTimer: 0,
      cookDuration: 3.4,
      readyElapsed: 0,
      item: null,
      orderId: null,
      assignedPlayerId: null,
    },
    {
      id: 'trash_kitchen',
      kind: 'trash',
      index: 0,
      label: '台（資材・ダスト）',
      x: 8.2,
      z: 10.55,
      interactX: 7.05,
      interactZ: 10.55,
      status: 'idle',
      progress: 0,
      cookTimer: 0,
      cookDuration: 0,
      readyElapsed: 0,
      item: null,
      orderId: null,
      assignedPlayerId: null,
    },

    // === CENTER COUNTER LEFT: 注文口・レジ (3 White POS Registers) ===
    ...[0, 1, 2].map((idx) => ({
      id: `register_${idx + 1}`,
      kind: 'register' as const,
      index: idx,
      label: `注文口レジ${idx + 1}`,
      x: 6.1 + idx * 2.1,
      z: 4.85,
      interactX: 6.1 + idx * 2.1,
      interactZ: 5.9,
      status: 'idle' as const,
      progress: 0,
      cookTimer: 0,
      cookDuration: 0,
      readyElapsed: 0,
      item: null,
      orderId: null,
      assignedPlayerId: null,
    })),

    // === CENTER COUNTER RIGHT (L-shaped Neko Café Counter): 受渡口 (5 Set-Merge Slots) ===
    {
      id: 'pass_1',
      kind: 'pass_slot',
      index: 0,
      label: '受渡トレイ①',
      x: 11.75,
      z: 4.85,
      interactX: 11.75,
      interactZ: 5.9,
      status: 'idle',
      progress: 0,
      cookTimer: 0,
      cookDuration: 0,
      readyElapsed: 0,
      item: null,
      orderId: null,
      assignedPlayerId: null,
    },
    {
      id: 'pass_2',
      kind: 'pass_slot',
      index: 1,
      label: '受渡トレイ②',
      x: 12.85,
      z: 4.85,
      interactX: 12.85,
      interactZ: 5.9,
      status: 'idle',
      progress: 0,
      cookTimer: 0,
      cookDuration: 0,
      readyElapsed: 0,
      item: null,
      orderId: null,
      assignedPlayerId: null,
    },
    {
      id: 'pass_3',
      kind: 'pass_slot',
      index: 2,
      label: '受渡トレイ③',
      x: 13.95,
      z: 4.85,
      interactX: 13.95,
      interactZ: 5.9,
      status: 'idle',
      progress: 0,
      cookTimer: 0,
      cookDuration: 0,
      readyElapsed: 0,
      item: null,
      orderId: null,
      assignedPlayerId: null,
    },
    {
      id: 'pass_4',
      kind: 'pass_slot',
      index: 3,
      label: '受渡トレイ④',
      x: 15.05,
      z: 4.85,
      interactX: 15.05,
      interactZ: 5.9,
      status: 'idle',
      progress: 0,
      cookTimer: 0,
      cookDuration: 0,
      readyElapsed: 0,
      item: null,
      orderId: null,
      assignedPlayerId: null,
    },
    {
      id: 'pass_5',
      kind: 'pass_slot',
      index: 4,
      label: '受渡トレイ⑤',
      x: 15.65,
      z: 5.95,
      interactX: 14.55,
      interactZ: 5.95,
      status: 'idle',
      progress: 0,
      cookTimer: 0,
      cookDuration: 0,
      readyElapsed: 0,
      item: null,
      orderId: null,
      assignedPlayerId: null,
    },

    // === DINING HALL TRAY RETURN & TRASH STATION (next to East exit, Photo 6) ===
    {
      id: 'return_bin',
      kind: 'return_bin',
      index: 0,
      label: 'トレイ返却口',
      x: 17.85,
      z: 3.45,
      interactX: 16.9,
      interactZ: 3.45,
      status: 'idle',
      progress: 0,
      cookTimer: 0,
      cookDuration: 0,
      readyElapsed: 0,
      item: null,
      orderId: null,
      assignedPlayerId: null,
    },
  ];
}

export function createInitialSeats(): SeatState[] {
  return [
    // Type 4: North Window Counter (West section, 10-seat counter with terrazzo stools)
    {
      id: 'seat_1',
      index: 1,
      label: '窓1',
      serviceMode: 'dine_in',
      style: 'window',
      x: 7.4,
      z: 1.48,
      tableX: 7.4,
      tableZ: 0.72,
      standX: 7.4,
      standZ: 2.35,
      facingX: 0,
      facingZ: -1,
      occupantId: null,
      dirty: false,
      servedOrderPreview: null,
    },
    // Type 2: Iconic Long Speckled High Counter Table with Camel & Pink Stools!
    {
      id: 'seat_2',
      index: 2,
      label: 'ハイ席',
      serviceMode: 'dine_in',
      style: 'table',
      x: 10.6,
      z: 2.85,
      tableX: 10.6,
      tableZ: 2.1,
      standX: 10.6,
      standZ: 3.45,
      facingX: 0,
      facingZ: -1,
      occupantId: null,
      dirty: false,
      servedOrderPreview: null,
    },
    // Type 3: Light Wood Table + Camel Faux-Leather Armchairs & Ribbed Bench Sofa
    {
      id: 'seat_3',
      index: 3,
      label: 'ソファ1',
      serviceMode: 'dine_in',
      style: 'booth',
      x: 13.75,
      z: 2.75,
      tableX: 13.75,
      tableZ: 2.05,
      standX: 13.75,
      standZ: 3.45,
      facingX: 0,
      facingZ: -1,
      occupantId: null,
      dirty: false,
      servedOrderPreview: null,
    },
    // Type 4: North-East 4-Seat Window Counter + Terrazzo Stools
    {
      id: 'seat_4',
      index: 4,
      label: '窓2',
      serviceMode: 'dine_in',
      style: 'window',
      x: 18.6,
      z: 1.48,
      tableX: 18.6,
      tableZ: 0.72,
      standX: 18.6,
      standZ: 2.45,
      facingX: 0,
      facingZ: -1,
      occupantId: null,
      dirty: false,
      servedOrderPreview: null,
    },
    // Type 1: Café-Front / East-South Red-Leg Rounded Wood Long Table + Terrazzo Stools
    {
      id: 'seat_5',
      index: 5,
      label: 'カフェ席',
      serviceMode: 'dine_in',
      style: 'table',
      x: 19.0,
      z: 8.85,
      tableX: 19.85,
      tableZ: 8.85,
      standX: 17.9,
      standZ: 8.85,
      facingX: 1,
      facingZ: 0,
      occupantId: null,
      dirty: false,
      servedOrderPreview: null,
    },
    // Type 3 (Second Table): Cozy Camel Armchair Table in North-West Hall
    {
      id: 'seat_6',
      index: 6,
      label: '席6',
      serviceMode: 'dine_in',
      style: 'booth',
      x: 5.1,
      z: 2.85,
      tableX: 5.1,
      tableZ: 2.15,
      standX: 5.1,
      standZ: 3.45,
      facingX: 0,
      facingZ: -1,
      occupantId: null,
      dirty: false,
      servedOrderPreview: null,
    },
    // Takeout Waiting Spots directly in front of 受渡口 (Neko Café Pickup Counter)
    {
      id: 'takeout_1',
      index: 1,
      label: '受渡1',
      serviceMode: 'takeout',
      style: 'bench',
      x: 13.15,
      z: 3.72,
      tableX: 13.15,
      tableZ: 4.55,
      standX: 13.15,
      standZ: 3.35,
      facingX: 0,
      facingZ: 1,
      occupantId: null,
      dirty: false,
      servedOrderPreview: null,
    },
    {
      id: 'takeout_2',
      index: 2,
      label: '受渡2',
      serviceMode: 'takeout',
      style: 'bench',
      x: 14.85,
      z: 3.72,
      tableX: 14.85,
      tableZ: 4.55,
      standX: 14.85,
      standZ: 3.35,
      facingX: 0,
      facingZ: 1,
      occupantId: null,
      dirty: false,
      servedOrderPreview: null,
    },
  ];
}

// Solid collision rectangles matching the exact floor plan
export const MAP_OBSTACLES: RectObstacle[] = [
  // North-West Vestibule (blocks players from wandering into glass foyer; customers walk through via pathfinding)
  { id: 'obs_nw_vestibule_wall_s', minX: 0.0, maxX: 3.45, minZ: 2.45, maxZ: 2.85, blocksPlayer: true, blocksCustomer: true },
  { id: 'obs_nw_vestibule_wall_e_top', minX: 3.25, maxX: 3.55, minZ: 0.0, maxZ: 0.75, blocksPlayer: true, blocksCustomer: true },
  { id: 'obs_nw_vestibule_wall_e_bot', minX: 3.25, maxX: 3.55, minZ: 2.15, maxZ: 2.85, blocksPlayer: true, blocksCustomer: true },

  // North Window Counter (10 seats) & North-East Window Counter (4 seats)
  { id: 'obs_north_counter_1', minX: 6.2, maxX: 15.6, minZ: 0.2, maxZ: 1.08, blocksPlayer: true, blocksCustomer: true },
  { id: 'obs_ne_counter_2', minX: 16.7, maxX: 21.3, minZ: 0.2, maxZ: 1.08, blocksPlayer: true, blocksCustomer: true },
  // East wall seat next to NE counter
  { id: 'obs_ne_east_seat', minX: 20.5, maxX: 21.6, minZ: 1.6, maxZ: 3.6, blocksPlayer: true, blocksCustomer: true },

  // Hall Furniture Tables (keep generous aisles around every table!)
  { id: 'obs_table_nw', minX: 4.6, maxX: 5.6, minZ: 1.75, maxZ: 2.55, blocksPlayer: true, blocksCustomer: true },
  { id: 'obs_high_counter', minX: 9.0, maxX: 12.15, minZ: 1.72, maxZ: 2.42, blocksPlayer: true, blocksCustomer: true },
  { id: 'obs_sofa_table', minX: 13.0, maxX: 14.6, minZ: 1.65, maxZ: 2.45, blocksPlayer: true, blocksCustomer: true },

  // Structural Wood Column in Dining Hall (Photo 3, 4, 6 signature!)
  { id: 'obs_pillar_hall', minX: 15.9, maxX: 16.45, minZ: 1.9, maxZ: 2.45, blocksPlayer: true, blocksCustomer: true },

  // Dining Hall Tray Return / Trash Cabinet
  { id: 'obs_return_bin', minX: 17.45, maxX: 18.4, minZ: 2.95, maxZ: 3.95, blocksPlayer: true, blocksCustomer: true },

  // East Vestibule walls (open interior doorway x=18.8, z=4.9..6.5)
  { id: 'obs_east_vest_n', minX: 18.7, maxX: 22.0, minZ: 3.95, maxZ: 4.35, blocksPlayer: true, blocksCustomer: true },
  { id: 'obs_east_vest_s', minX: 18.7, maxX: 22.0, minZ: 7.05, maxZ: 7.45, blocksPlayer: true, blocksCustomer: true },

  // East-South Café Long Table (Red legs + Terrazzo stools)
  { id: 'obs_east_long_table', minX: 19.35, maxX: 20.65, minZ: 7.95, maxZ: 9.95, blocksPlayer: true, blocksCustomer: true },

  // South-East Non-Playable Restroom & Handwash Block (トイレ・手洗い場)
  { id: 'obs_restroom_block', minX: 17.2, maxX: 22.0, minZ: 10.65, maxZ: 15.0, blocksPlayer: true, blocksCustomer: true },

  // === MAIN L-SHAPED COUNTER (注文口・レジ + 受渡口 Neko Café) ===
  // Leaves open West kitchen-hall aisle (x: 3.45..4.65) AND East aisle (x: 16.2..17.6)!
  { id: 'obs_main_counter', minX: 4.75, maxX: 16.1, minZ: 4.4, maxZ: 5.3, blocksPlayer: true, blocksCustomer: true },
  { id: 'obs_cafe_l_wing', minX: 15.2, maxX: 16.15, minZ: 5.2, maxZ: 6.75, blocksPlayer: true, blocksCustomer: true },

  // === KITCHEN EQUIPMENT ===
  // のみもの (Drinks) + アイス (Ice Cream) + partition wall against West hall corridor
  { id: 'obs_drinks', minX: 0.35, maxX: 1.55, minZ: 2.95, maxZ: 4.8, blocksPlayer: true, blocksCustomer: true },
  { id: 'obs_ice_machine', minX: 2.35, maxX: 3.45, minZ: 2.95, maxZ: 4.45, blocksPlayer: true, blocksCustomer: true },

  // ポテト & あげ (West wall fryers below Drive-Thru window)
  { id: 'obs_fryers', minX: 0.35, maxX: 1.65, minZ: 7.3, maxZ: 11.15, blocksPlayer: true, blocksCustomer: true },

  // 作り台 (Vertical Stainless Hamburger Assembly Island)
  { id: 'obs_assembly_island', minX: 3.8, maxX: 5.2, minZ: 7.45, maxZ: 11.15, blocksPlayer: true, blocksCustomer: true },

  // Partitioned Kitchen Core: 肉（グリル）+ 台（バンズ・資材）+ そうじどうぐ
  { id: 'obs_grill_buns_closet', minX: 7.6, maxX: 11.1, minZ: 7.3, maxZ: 11.05, blocksPlayer: true, blocksCustomer: true },

  // 南西 れいぞうこ (Walk-in Refrigerator / Freezer)
  { id: 'obs_walkin_fridge', minX: 0.4, maxX: 8.15, minZ: 12.15, maxZ: 14.7, blocksPlayer: true, blocksCustomer: true },

  // 中央右〜南東 バックヤード: 従業員通路・準備スペース & 休憩室・事務スペース
  { id: 'obs_backroom_prep', minX: 12.25, maxX: 16.9, minZ: 7.35, maxZ: 14.8, blocksPlayer: true, blocksCustomer: true },
  // Staff entrance corridor wall south of closet (keeps players inside active kitchen!)
  { id: 'obs_south_staff_block', minX: 8.15, maxX: 12.35, minZ: 12.6, maxZ: 15.0, blocksPlayer: true, blocksCustomer: true },
];

export function resolvePlayerCollision(x: number, z: number, radius = 0.35): Vec2 {
  let nx = Math.max(0.55 + radius, Math.min(STORE_WIDTH - 0.55 - radius, x));
  let nz = Math.max(0.55 + radius, Math.min(STORE_HEIGHT - 0.55 - radius, z));

  for (let pass = 0; pass < 3; pass++) {
    for (const obs of MAP_OBSTACLES) {
      if (obs.blocksPlayer === false) continue;
      const closestX = Math.max(obs.minX, Math.min(nx, obs.maxX));
      const closestZ = Math.max(obs.minZ, Math.min(nz, obs.maxZ));
      const dx = nx - closestX;
      const dz = nz - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq < radius * radius) {
        if (distSq < 1e-6) {
          const dl = Math.abs(nx - obs.minX);
          const dr = Math.abs(obs.maxX - nx);
          const dt = Math.abs(nz - obs.minZ);
          const db = Math.abs(obs.maxZ - nz);
          const m = Math.min(dl, dr, dt, db);
          if (m === dl) nx = obs.minX - radius;
          else if (m === dr) nx = obs.maxX + radius;
          else if (m === dt) nz = obs.minZ - radius;
          else nz = obs.maxZ + radius;
        } else {
          const dist = Math.sqrt(distSq);
          const push = radius - dist;
          nx += (dx / dist) * push;
          nz += (dz / dist) * push;
        }
      }
    }
    nx = Math.max(0.55 + radius, Math.min(STORE_WIDTH - 0.55 - radius, nx));
    nz = Math.max(0.55 + radius, Math.min(STORE_HEIGHT - 0.55 - radius, nz));
  }

  return { x: nx, z: nz };
}
