import type {
  DailySpecialId,
  DifficultyId,
  EmoteType,
  GameSnapshot,
  LobbyMember,
  PlayerSlot,
  RegisterPrompt,
  ResultData,
} from '../types/game';

export type ClientToHostMessage =
  | { type: 'join_req'; catId: string }
  | { type: 'change_cat'; catId: string }
  | { type: 'input'; vx: number; vz: number }
  | { type: 'move_target'; x: number; z: number }
  | { type: 'action' }
  | { type: 'emote'; emote: EmoteType }
  | { type: 'register_answer'; customerId: string; selectedCoupon: boolean }
  | { type: 'register_cancel'; customerId: string }
  | { type: 'heartbeat'; ts: number }
  | { type: 'guest_bye' };

export type HostToClientMessage =
  | {
      type: 'join_ack';
      playerId: string;
      slot: PlayerSlot;
      difficulty: DifficultyId;
      dailySpecialId: DailySpecialId;
      members: LobbyMember[];
    }
  | {
      type: 'lobby_state';
      difficulty: DifficultyId;
      dailySpecialId: DailySpecialId;
      members: LobbyMember[];
    }
  | { type: 'open_menu_preview'; difficulty: DifficultyId; dailySpecialId: DailySpecialId }
  | { type: 'start_game'; difficulty: DifficultyId; dailySpecialId: DailySpecialId }
  | { type: 'snapshot'; snapshot: GameSnapshot }
  | { type: 'register_prompt'; prompt: RegisterPrompt | null }
  | { type: 'game_result'; result: ResultData }
  | { type: 'return_lobby'; members: LobbyMember[]; difficulty: DifficultyId }
  | { type: 'heartbeat_ack'; ts: number }
  | { type: 'room_error'; message: string };
