import type { SeatState, StationState, Vec2 } from '../types/game';

// Expanded spacious store floor plan (26 x 18): North (-Z) = Dining Hall, South (+Z) = Kitchen & Backroom
export const STORE_WIDTH = 26;
export const STORE_HEIGHT = 18;

// Primary Entrance: North-West Vestibule (風除室)
export const ENTRANCE_NW_OUTSIDE: Vec2 = { x: 1.8, z: -1.1 };
export const ENTRANCE_NW_VESTIBULE: Vec2 = { x: 1.8, z: 1.45 };
export const ENTRANCE_NW_INSIDE: Vec2 = { x: 4.35, z: 1.65 };

// Secondary Entrance: East-Center Vestibule (風除室)
export const ENTRANCE_EAST_OUTSIDE: Vec2 = { x: 27.1, z: 7.1 };
export const ENTRANCE_EAST_VESTIBULE: Vec2 = { x: 24.3, z: 7.1 };
export const ENTRANCE_EAST_INSIDE: Vec2 = { x: 21.8, z: 7.1 };

export const ENTRANCE_POS: Vec2 = ENTRANCE_NW_OUTSIDE;
export const ENTRANCE_INSIDE_POS: Vec2 = ENTRANCE_NW_INSIDE;

// Crew player spawns inside the spacious Kitchen behind the main counter
export const PLAYER_SPAWNS: Vec2[] = [
  { x: 8.6, z: 8.35 },
  { x: 12.6, z: 8.35 },
  { x: 5.5, z: 8.55 },
  { x: 16.2, z: 8.35 },
];

// Chef Cat stands in the wide kitchen aisle between 作り台 and 肉（グリル）
export const CHEF_HOME: Vec2 = { x: 7.85, z: 11.0 };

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
  { x: 8.4, z: 5.85 },
  { x: 10.6, z: 5.85 },
  { x: 12.8, z: 5.85 },
];

// Drive-Thru West Lane & Wide Delivery Window Zone (3+ players only!)
export const DRIVE_THRU_LANE_X = -2.15;
export const DRIVE_THRU_SPAWN_Z = 18.8;
export const DRIVE_THRU_WINDOW_Z = 8.55;
export const DRIVE_THRU_EXIT_Z = -6.2;
export const DRIVE_THRU_HANDOFF_POINT: Vec2 = { x: 0.75, z: 8.55 };
export const DRIVE_THRU_HANDOFF_RADIUS = 2.75; // Generous radius so 3–4 players never jam!

// Pass counter interactive bounding box along 受渡口 (Neko Café L-counter)
export const PASS_COUNTER_BOUNDS = {
  minX: 13.4,
  maxX: 20.1,
  minZ: 5.2,
  maxZ: 9.6,
};

export function createInitialStations(): StationState[] {
  return [
    // === SPACIOUS UPPER-LEFT KITCHEN BAY: のみもの (Drinks) & アイス (Ice Cream / Special) ===
    {
      id: 'drink_cola',
      kind: 'drink_cola',
      index: 0,
      label: 'のみもの（コーラ）',
      x: 1.05,
      z: 3.85,
      interactX: 2.1,
      interactZ: 3.85,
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
      x: 1.05,
      z: 5.55,
      interactX: 2.1,
      interactZ: 5.55,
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
      x: 3.65,
      z: 4.45,
      interactX: 2.6,
      interactZ: 4.45,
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
      x: 1.1,
      z: 10.6,
      interactX: 2.35,
      interactZ: 10.6,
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
      x: 1.1,
      z: 12.6,
      interactX: 2.35,
      interactZ: 12.6,
      status: 'idle',
      progress: 0,
      cookTimer: 0,
      cookDuration: 3.5,
      readyElapsed: 0,
      item: null,
      orderId: null,
      assignedPlayerId: null,
    },

    // === SOUTH-WEST COMPACT REFRIGERATOR: れいぞうこ (Compact size!) ===
    {
      id: 'freezer_1',
      kind: 'freezer',
      index: 0,
      label: 'れいぞうこ（冷凍ポテト）',
      x: 3.0,
      z: 15.65,
      interactX: 3.0,
      interactZ: 14.7,
      status: 'idle',
      progress: 0,
      cookTimer: 0,
      cookDuration: 0,
      readyElapsed: 0,
      item: null,
      orderId: null,
      assignedPlayerId: null,
    },

    // === CENTER-LEFT VERTICAL ISLAND: 作り台 (Hamburger Assembly Table, wide aisles on all sides!) ===
    {
      id: 'assembly_1',
      kind: 'assembly',
      index: 0,
      label: '作り台①（バーガー組立）',
      x: 5.4,
      z: 10.55,
      interactX: 6.65,
      interactZ: 10.55,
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
      x: 5.4,
      z: 12.5,
      interactX: 6.65,
      interactZ: 12.5,
      status: 'idle',
      progress: 0,
      cookTimer: 0,
      cookDuration: 1.6,
      readyElapsed: 0,
      item: null,
      orderId: null,
      assignedPlayerId: null,
    },

    // === PARTITIONED KITCHEN CORE: 肉（グリル）& 台（バンズ・資材/ダスト） ===
    {
      id: 'grill_1',
      kind: 'grill',
      index: 0,
      label: '肉（グリル①）',
      x: 10.1,
      z: 10.35,
      interactX: 8.8,
      interactZ: 10.35,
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
      x: 10.1,
      z: 11.7,
      interactX: 8.8,
      interactZ: 11.7,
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
      x: 10.1,
      z: 13.05,
      interactX: 8.8,
      interactZ: 13.05,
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
      x: 8.4 + idx * 2.2,
      z: 7.0,
      interactX: 8.4 + idx * 2.2,
      interactZ: 8.15,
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
      x: 14.45,
      z: 7.0,
      interactX: 14.45,
      interactZ: 8.15,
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
      x: 15.55,
      z: 7.0,
      interactX: 15.55,
      interactZ: 8.15,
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
      x: 16.65,
      z: 7.0,
      interactX: 16.65,
      interactZ: 8.15,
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
      x: 17.75,
      z: 7.0,
      interactX: 17.75,
      interactZ: 8.15,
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
      x: 18.55,
      z: 8.15,
      interactX: 17.4,
      interactZ: 8.15,
      status: 'idle',
      progress: 0,
      cookTimer: 0,
      cookDuration: 0,
      readyElapsed: 0,
      item: null,
      orderId: null,
      assignedPlayerId: null,
    },

    // === DINING HALL TRAY RETURN & TRASH STATION (spacious clearance near East exit) ===
    {
      id: 'return_bin',
      kind: 'return_bin',
      index: 0,
      label: 'トレイ返却口',
      x: 21.85,
      z: 4.3,
      interactX: 20.85,
      interactZ: 4.3,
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
    // Type 4: North Window Counter (West section)
    {
      id: 'seat_1',
      index: 1,
      label: '窓1',
      serviceMode: 'dine_in',
      style: 'window',
      x: 8.6,
      z: 1.5,
      tableX: 8.6,
      tableZ: 0.72,
      standX: 8.6,
      standZ: 2.35,
      facingX: 0,
      facingZ: -1,
      occupantId: null,
      dirty: false,
      servedOrderPreview: null,
    },
    // Type 2: Long Speckled High Counter Table with Camel & Pink Stools
    {
      id: 'seat_2',
      index: 2,
      label: 'ハイ席',
      serviceMode: 'dine_in',
      style: 'table',
      x: 11.4,
      z: 4.15,
      tableX: 11.4,
      tableZ: 3.35,
      standX: 11.4,
      standZ: 4.85,
      facingX: 0,
      facingZ: -1,
      occupantId: null,
      dirty: false,
      servedOrderPreview: null,
    },
    // Type 3: Light Wood Table + Camel Armchairs & Ribbed Bench Sofa
    {
      id: 'seat_3',
      index: 3,
      label: 'ソファ1',
      serviceMode: 'dine_in',
      style: 'booth',
      x: 15.8,
      z: 4.1,
      tableX: 15.8,
      tableZ: 3.35,
      standX: 15.8,
      standZ: 4.85,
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
      x: 21.8,
      z: 1.5,
      tableX: 21.8,
      tableZ: 0.72,
      standX: 21.8,
      standZ: 2.45,
      facingX: 0,
      facingZ: -1,
      occupantId: null,
      dirty: false,
      servedOrderPreview: null,
    },
    // Type 1: East-South Red-Leg Rounded Wood Long Table + Terrazzo Stools
    {
      id: 'seat_5',
      index: 5,
      label: 'カフェ席',
      serviceMode: 'dine_in',
      style: 'table',
      x: 22.9,
      z: 11.0,
      tableX: 23.8,
      tableZ: 11.0,
      standX: 21.7,
      standZ: 11.0,
      facingX: 1,
      facingZ: 0,
      occupantId: null,
      dirty: false,
      servedOrderPreview: null,
    },
    // Type 3 (Second Table): NW Cozy Camel Armchair Table with wide clearance on all sides
    {
      id: 'seat_6',
      index: 6,
      label: '席6',
      serviceMode: 'dine_in',
      style: 'booth',
      x: 5.5,
      z: 4.05,
      tableX: 5.5,
      tableZ: 3.3,
      standX: 5.5,
      standZ: 4.75,
      facingX: 0,
      facingZ: -1,
      occupantId: null,
      dirty: false,
      servedOrderPreview: null,
    },
    // Takeout Waiting Spots in front of 受渡口 (Neko Café Pickup Counter)
    {
      id: 'takeout_1',
      index: 1,
      label: '受渡1',
      serviceMode: 'takeout',
      style: 'bench',
      x: 15.85,
      z: 5.85,
      tableX: 15.85,
      tableZ: 6.7,
      standX: 15.85,
      standZ: 5.35,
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
      x: 17.65,
      z: 5.85,
      tableX: 17.65,
      tableZ: 6.7,
      standX: 17.65,
      standZ: 5.35,
      facingX: 0,
      facingZ: 1,
      occupantId: null,
      dirty: false,
      servedOrderPreview: null,
    },
  ];
}

// Solid collision rectangles for the spacious 26 x 18 layout
export const MAP_OBSTACLES: RectObstacle[] = [
  // North-West Vestibule (open interior doorway x=3.6, z=0.8..2.2)
  { id: 'obs_nw_vestibule_wall_s', minX: 0.0, maxX: 3.65, minZ: 2.55, maxZ: 2.95, blocksPlayer: true, blocksCustomer: true },
  { id: 'obs_nw_vestibule_wall_e_top', minX: 3.45, maxX: 3.75, minZ: 0.0, maxZ: 0.78, blocksPlayer: true, blocksCustomer: true },
  { id: 'obs_nw_vestibule_wall_e_bot', minX: 3.45, maxX: 3.75, minZ: 2.22, maxZ: 2.95, blocksPlayer: true, blocksCustomer: true },

  // North Window Counter (10 seats) & North-East Window Counter (4 seats)
  { id: 'obs_north_counter_1', minX: 7.2, maxX: 17.8, minZ: 0.2, maxZ: 1.08, blocksPlayer: true, blocksCustomer: true },
  { id: 'obs_ne_counter_2', minX: 19.9, maxX: 25.3, minZ: 0.2, maxZ: 1.08, blocksPlayer: true, blocksCustomer: true },
  // East wall seat next to NE counter
  { id: 'obs_ne_east_seat', minX: 24.45, maxX: 25.6, minZ: 2.0, maxZ: 4.3, blocksPlayer: true, blocksCustomer: true },

  // Spacious Dining Hall Tables (wide 1.6~2.2+ unit aisles around EVERY table!)
  { id: 'obs_table_nw', minX: 4.95, maxX: 6.05, minZ: 2.88, maxZ: 3.72, blocksPlayer: true, blocksCustomer: true },
  { id: 'obs_high_counter', minX: 9.75, maxX: 13.05, minZ: 2.96, maxZ: 3.72, blocksPlayer: true, blocksCustomer: true },
  { id: 'obs_sofa_table', minX: 14.95, maxX: 16.65, minZ: 2.88, maxZ: 3.78, blocksPlayer: true, blocksCustomer: true },

  // Structural Wood Column in Dining Hall
  { id: 'obs_pillar_hall', minX: 18.3, maxX: 18.9, minZ: 2.5, maxZ: 3.1, blocksPlayer: true, blocksCustomer: true },

  // Dining Hall Tray Return / Trash Cabinet
  { id: 'obs_return_bin', minX: 21.4, maxX: 22.35, minZ: 3.8, maxZ: 4.8, blocksPlayer: true, blocksCustomer: true },

  // East Vestibule walls (open interior doorway x=22.7, z=6.2..8.0)
  { id: 'obs_east_vest_n', minX: 22.65, maxX: 26.0, minZ: 5.3, maxZ: 5.7, blocksPlayer: true, blocksCustomer: true },
  { id: 'obs_east_vest_s', minX: 22.65, maxX: 26.0, minZ: 8.5, maxZ: 8.9, blocksPlayer: true, blocksCustomer: true },

  // East-South Café Long Table (Red legs + Terrazzo stools)
  { id: 'obs_east_long_table', minX: 23.2, maxX: 24.5, minZ: 9.95, maxZ: 12.15, blocksPlayer: true, blocksCustomer: true },

  // South-East Non-Playable Restroom & Handwash Block (トイレ・手洗い場)
  { id: 'obs_restroom_block', minX: 21.0, maxX: 26.0, minZ: 13.35, maxZ: 18.0, blocksPlayer: true, blocksCustomer: true },

  // === MAIN L-SHAPED COUNTER (注文口・レジ + 受渡口 Neko Café) ===
  // TWO WIDE KITCHEN <-> HALL PASSAGES:
  //   Passage #1 (WEST, Left of Order Counter): x = 4.45 .. 7.05 (2.6 units wide!)
  //   Passage #2 (EAST, Right of Neko Café L-Counter): x = 19.1 .. 21.4 (2.3 units wide!)
  { id: 'obs_main_counter', minX: 7.05, maxX: 19.05, minZ: 6.52, maxZ: 7.48, blocksPlayer: true, blocksCustomer: true },
  { id: 'obs_cafe_l_wing', minX: 18.08, maxX: 19.08, minZ: 7.35, maxZ: 8.9, blocksPlayer: true, blocksCustomer: true },

  // === SPACIOUS KITCHEN EQUIPMENT ===
  // Upper-Left Drink Bay: のみもの (west wall) & アイス (right side, wide center aisle x: 1.7..3.05!)
  { id: 'obs_drinks', minX: 0.35, maxX: 1.68, minZ: 3.25, maxZ: 6.2, blocksPlayer: true, blocksCustomer: true },
  { id: 'obs_ice_machine', minX: 3.1, maxX: 4.45, minZ: 3.6, maxZ: 5.3, blocksPlayer: true, blocksCustomer: true },
  // Short partition behind Ice machine separating Drink bay from Passage #1
  { id: 'obs_drink_divider', minX: 4.25, maxX: 4.5, minZ: 2.9, maxZ: 5.45, blocksPlayer: true, blocksCustomer: true },

  // Lower-West Fryers: ポテト & あげ (below Drive-Thru window)
  { id: 'obs_fryers', minX: 0.35, maxX: 1.75, minZ: 9.65, maxZ: 13.6, blocksPlayer: true, blocksCustomer: true },

  // Vertical Stainless 作り台 (wide 3.0u left aisle & 3.3u right aisle!)
  { id: 'obs_assembly_island', minX: 4.72, maxX: 6.08, minZ: 9.55, maxZ: 13.5, blocksPlayer: true, blocksCustomer: true },

  // Partitioned Kitchen Core: 肉（グリル）+ 台（バンズ・資材）+ そうじどうぐ
  { id: 'obs_grill_buns_closet', minX: 9.4, maxX: 13.4, minZ: 9.55, maxZ: 13.65, blocksPlayer: true, blocksCustomer: true },

  // COMPACT South-West Refrigerator: れいぞうこ (shrunk from 7.75x2.55 down to 3.2x1.6!)
  { id: 'obs_walkin_fridge', minX: 1.35, maxX: 4.65, minZ: 15.5, maxZ: 17.35, blocksPlayer: true, blocksCustomer: true },

  // Backroom Prep & Breakroom (shifted South so East Passage #2 has a full 1.8u wide rear corridor z: 8.9..10.3!)
  { id: 'obs_backroom_prep', minX: 15.0, maxX: 19.6, minZ: 10.4, maxZ: 17.7, blocksPlayer: true, blocksCustomer: true },
];

export function resolvePlayerCollision(x: number, z: number, radius = 0.34): Vec2 {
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
