import Peer, { type DataConnection } from 'peerjs';
import { PLAYER_COLORS, PLAYER_SLOT_LABELS } from '../data/cats';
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
import { buildPeerIdFromPasscode } from './passcode';
import type { ClientToHostMessage, HostToClientMessage } from './protocol';

const BACKPRESSURE_LIMIT_BYTES = 49152; // 48 KB mobile WebView freeze protection
const HEARTBEAT_INTERVAL_MS = 2500;
const HEARTBEAT_TIMEOUT_MS = 9000;
const SNAPSHOT_INTERVAL_MS = 52; // ~19.2 Hz
const RESULT_RESEND_INTERVAL_MS = 600;
const INPUT_SEND_INTERVAL_MS = 40; // ~25 Hz

export type NetRole = 'none' | 'host' | 'guest';

export interface MultiplayerCallbacks {
  onLobbyUpdated: (members: LobbyMember[], difficulty: DifficultyId, dailySpecialId: DailySpecialId) => void;
  onStatusMessage: (msg: string, isError?: boolean) => void;
  onOpenMenuPreview: (difficulty: DifficultyId, dailySpecialId: DailySpecialId) => void;
  onGameStarted: (difficulty: DifficultyId, dailySpecialId: DailySpecialId) => void;
  onSnapshotReceived: (snapshot: GameSnapshot) => void;
  onRegisterPromptReceived: (prompt: RegisterPrompt | null) => void;
  onGameResultReceived: (result: ResultData) => void;
  onReturnToLobby: () => void;
  onDisconnected: (reason: string) => void;

  // Host-only gameplay hooks
  onGuestInput?: (playerId: string, vx: number, vz: number) => void;
  onGuestMoveTarget?: (playerId: string, x: number, z: number) => void;
  onGuestAction?: (playerId: string) => void;
  onGuestEmote?: (playerId: string, emote: EmoteType) => void;
  onGuestRegisterAnswer?: (playerId: string, customerId: string, selectedCoupon: boolean) => void;
  onGuestRegisterCancel?: (playerId: string, customerId: string) => void;
  onGuestCatChanged?: (playerId: string, catId: string) => void;
  onGuestDisconnected?: (playerId: string) => void;
}

interface GuestEntry {
  playerId: string;
  slot: PlayerSlot;
  conn: DataConnection;
  lastSeen: number;
}

export class MultiplayerManager {
  private peer: Peer | null = null;
  private role: NetRole = 'none';
  private localPlayerId = 'p_host';
  private localSlot: PlayerSlot = 0;
  private passcode: string[] = [];
  private difficulty: DifficultyId = 'normal';
  private dailySpecialId: DailySpecialId = 'vanilla_shake';
  private members: LobbyMember[] = [];
  private inGame = false;

  // Host state
  private guests = new Map<string, GuestEntry>();
  private snapshotTimer: number | null = null;
  private resultResendTimer: number | null = null;
  private heartbeatTimer: number | null = null;
  private latestResultSnapshot: GameSnapshot | null = null;

  // Guest state
  private hostConn: DataConnection | null = null;
  private lastHostSeen = 0;
  private lastInputSentAt = 0;
  private lastSentVx = 0;
  private lastSentVz = 0;

  private cb: MultiplayerCallbacks;

  constructor(callbacks: MultiplayerCallbacks) {
    this.cb = callbacks;
    window.addEventListener('pagehide', this.handlePageUnload);
    window.addEventListener('beforeunload', this.handlePageUnload);
  }

  private handlePageUnload = (): void => {
    if (this.role === 'guest' && this.hostConn?.open) {
      try {
        this.hostConn.send({ type: 'guest_bye' } satisfies ClientToHostMessage);
      } catch {
        // ignore
      }
    }
  };

  public getRole(): NetRole {
    return this.role;
  }

  public getLocalPlayerId(): string {
    return this.localPlayerId;
  }

  public getLocalSlot(): PlayerSlot {
    return this.localSlot;
  }

  public getPasscode(): string[] {
    return [...this.passcode];
  }

  public getMembers(): LobbyMember[] {
    return [...this.members];
  }

  public getDifficulty(): DifficultyId {
    return this.difficulty;
  }

  public isHost(): boolean {
    return this.role === 'host';
  }

  public isGuest(): boolean {
    return this.role === 'guest';
  }

  public isMultiplayer(): boolean {
    return this.role === 'host' || this.role === 'guest';
  }

  public createRoom(
    passcode: string[],
    catId: string,
    difficulty: DifficultyId,
    dailySpecialId: DailySpecialId,
  ): Promise<void> {
    this.leaveRoom();
    this.role = 'host';
    this.passcode = [...passcode];
    this.difficulty = difficulty;
    this.dailySpecialId = dailySpecialId;
    this.localPlayerId = 'p_host';
    this.localSlot = 0;
    this.inGame = false;
    this.latestResultSnapshot = null;

    this.members = [
      {
        id: this.localPlayerId,
        slot: 0,
        name: PLAYER_SLOT_LABELS[0],
        catId,
        color: PLAYER_COLORS[0],
        isHost: true,
        connected: true,
      },
    ];

    const peerId = buildPeerIdFromPasscode(passcode);

    return new Promise((resolve, reject) => {
      let settled = false;
      const peer = new Peer(peerId, { debug: 0 });
      this.peer = peer;

      const openTimeout = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          this.leaveRoom();
          reject(new Error('通信サーバーへの接続に時間がかかっています。もう一度お試しくださいにゃ。'));
        }
      }, 10000);

      peer.on('open', () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(openTimeout);
        this.startHostHeartbeatLoop();
        this.cb.onLobbyUpdated(this.getMembers(), this.difficulty, this.dailySpecialId);
        resolve();
      });

      peer.on('connection', (conn) => {
        this.handleIncomingGuestConnection(conn);
      });

      peer.on('error', (err: { type?: string; message?: string }) => {
        if (!settled) {
          settled = true;
          window.clearTimeout(openTimeout);
          this.leaveRoom();
          if (err.type === 'unavailable-id') {
            reject(
              new Error(
                'そのあいことばのお部屋はもう作られています！別アイコンを選ぶか「お部屋に入る」を使ってにゃ♪',
              ),
            );
          } else {
            reject(new Error('お部屋を作れませんでした。少し時間をおいてお試しくださいにゃ。'));
          }
        } else {
          console.warn('[MultiplayerManager] host peer error:', err);
        }
      });
    });
  }

  public joinRoom(passcode: string[], catId: string): Promise<void> {
    this.leaveRoom();
    this.role = 'guest';
    this.passcode = [...passcode];
    this.inGame = false;

    const hostPeerId = buildPeerIdFromPasscode(passcode);

    return new Promise((resolve, reject) => {
      let settled = false;
      const peer = new Peer({ debug: 0 });
      this.peer = peer;

      const timeout = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          this.leaveRoom();
          reject(
            new Error(
              'お部屋が見つかりませんでした。ホストが開いているか・あいことばが合っているか確認してねにゃ♪',
            ),
          );
        }
      }, 9000);

      const fail = (message: string) => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timeout);
          this.leaveRoom();
          reject(new Error(message));
        }
      };

      peer.on('open', () => {
        // CRITICAL: Always use serialization: 'json' to avoid mobile WebView BinaryPack stalls
        const conn = peer.connect(hostPeerId, {
          reliable: true,
          serialization: 'json',
        });
        this.hostConn = conn;
        this.lastHostSeen = Date.now();

        conn.on('open', () => {
          this.sendToHost({ type: 'join_req', catId });
        });

        conn.on('data', (raw) => {
          this.lastHostSeen = Date.now();
          const msg = raw as HostToClientMessage;
          if (!msg || typeof msg !== 'object' || !('type' in msg)) return;

          if (msg.type === 'room_error') {
            fail(msg.message);
            return;
          }

          if (msg.type === 'join_ack') {
            this.localPlayerId = msg.playerId;
            this.localSlot = msg.slot;
            this.difficulty = msg.difficulty;
            this.dailySpecialId = msg.dailySpecialId;
            this.members = msg.members;
            this.startGuestHeartbeatLoop();
            if (!settled) {
              settled = true;
              window.clearTimeout(timeout);
              resolve();
            }
            this.cb.onLobbyUpdated(this.getMembers(), this.difficulty, this.dailySpecialId);
            return;
          }

          this.handleHostMessage(msg);
        });

        conn.on('close', () => {
          if (!settled) {
            fail('ホストのお部屋に接続できませんでした。あいことばを確認してにゃ♪');
          } else if (this.role === 'guest') {
            this.leaveRoom();
            this.cb.onDisconnected('ホストとの接続が切れました。タイトルへ戻りますにゃ。');
          }
        });

        conn.on('error', () => {
          fail('通信エラーが起きました。もう一度お試しくださいにゃ♪');
        });
      });

      peer.on('error', (err: { type?: string }) => {
        if (err.type === 'peer-unavailable') {
          fail('そのあいことばのお部屋が見つかりませんでした。アイコン3つを確認してみてにゃ♪');
        } else {
          fail('お部屋へ参加できませんでした。通信状態を確認してみてにゃ♪');
        }
      });
    });
  }

  private handleIncomingGuestConnection(conn: DataConnection): void {
    conn.on('data', (raw) => {
      const msg = raw as ClientToHostMessage;
      if (!msg || typeof msg !== 'object' || !('type' in msg)) return;

      const existingEntry = [...this.guests.values()].find((g) => g.conn === conn);
      if (existingEntry) {
        existingEntry.lastSeen = Date.now();
      }

      if (msg.type === 'join_req') {
        if (this.inGame) {
          this.safeSend(conn, {
            type: 'room_error',
            message: 'このお部屋は営業中です！次の回で一緒に遊ぼうにゃ♪',
          });
          setTimeout(() => conn.close(), 250);
          return;
        }
        const freeSlot = this.findFreeSlot();
        if (freeSlot === null) {
          this.safeSend(conn, {
            type: 'room_error',
            message: 'このお部屋は満員（4人）ですにゃ！',
          });
          setTimeout(() => conn.close(), 250);
          return;
        }

        const playerId = `p_slot_${freeSlot}_${Math.random().toString(36).slice(2, 6)}`;
        this.guests.set(playerId, {
          playerId,
          slot: freeSlot,
          conn,
          lastSeen: Date.now(),
        });

        this.members.push({
          id: playerId,
          slot: freeSlot,
          name: PLAYER_SLOT_LABELS[freeSlot],
          catId: msg.catId,
          color: PLAYER_COLORS[freeSlot],
          isHost: false,
          connected: true,
        });
        this.members.sort((a, b) => a.slot - b.slot);

        this.safeSend(conn, {
          type: 'join_ack',
          playerId,
          slot: freeSlot,
          difficulty: this.difficulty,
          dailySpecialId: this.dailySpecialId,
          members: this.getMembers(),
        });
        this.broadcastLobbyState();
        this.cb.onLobbyUpdated(this.getMembers(), this.difficulty, this.dailySpecialId);
        return;
      }

      if (!existingEntry) return;
      const pid = existingEntry.playerId;

      switch (msg.type) {
        case 'heartbeat':
          this.safeSend(conn, { type: 'heartbeat_ack', ts: msg.ts });
          break;
        case 'guest_bye':
          this.removeGuest(pid);
          break;
        case 'change_cat': {
          const member = this.members.find((m) => m.id === pid);
          if (member) member.catId = msg.catId;
          this.cb.onGuestCatChanged?.(pid, msg.catId);
          this.broadcastLobbyState();
          this.cb.onLobbyUpdated(this.getMembers(), this.difficulty, this.dailySpecialId);
          break;
        }
        case 'input':
          this.cb.onGuestInput?.(pid, msg.vx, msg.vz);
          break;
        case 'move_target':
          this.cb.onGuestMoveTarget?.(pid, msg.x, msg.z);
          break;
        case 'action':
          this.cb.onGuestAction?.(pid);
          break;
        case 'emote':
          this.cb.onGuestEmote?.(pid, msg.emote);
          break;
        case 'register_answer':
          this.cb.onGuestRegisterAnswer?.(pid, msg.customerId, msg.selectedCoupon);
          break;
        case 'register_cancel':
          this.cb.onGuestRegisterCancel?.(pid, msg.customerId);
          break;
      }
    });

    conn.on('close', () => {
      const entry = [...this.guests.values()].find((g) => g.conn === conn);
      if (entry) {
        this.removeGuest(entry.playerId);
      }
    });
  }

  private removeGuest(playerId: string): void {
    const entry = this.guests.get(playerId);
    if (!entry) return;
    this.guests.delete(playerId);
    try {
      entry.conn.close();
    } catch {
      // ignore
    }

    if (this.inGame) {
      const m = this.members.find((mb) => mb.id === playerId);
      if (m) m.connected = false;
      this.cb.onGuestDisconnected?.(playerId);
    } else {
      this.members = this.members.filter((m) => m.id !== playerId);
    }

    this.broadcastLobbyState();
    this.cb.onLobbyUpdated(this.getMembers(), this.difficulty, this.dailySpecialId);
  }

  private findFreeSlot(): PlayerSlot | null {
    const used = new Set(this.members.map((m) => m.slot));
    const slots: PlayerSlot[] = [1, 2, 3];
    for (const s of slots) {
      if (!used.has(s)) return s;
    }
    return null;
  }

  private handleHostMessage(msg: HostToClientMessage): void {
    switch (msg.type) {
      case 'lobby_state':
        this.difficulty = msg.difficulty;
        this.dailySpecialId = msg.dailySpecialId;
        this.members = msg.members;
        this.cb.onLobbyUpdated(this.getMembers(), this.difficulty, this.dailySpecialId);
        break;
      case 'open_menu_preview':
        this.difficulty = msg.difficulty;
        this.dailySpecialId = msg.dailySpecialId;
        this.cb.onOpenMenuPreview(msg.difficulty, msg.dailySpecialId);
        break;
      case 'start_game':
        this.difficulty = msg.difficulty;
        this.dailySpecialId = msg.dailySpecialId;
        this.inGame = true;
        this.cb.onGameStarted(msg.difficulty, msg.dailySpecialId);
        break;
      case 'snapshot':
        this.cb.onSnapshotReceived(msg.snapshot);
        if (msg.snapshot.phase === 'result' && msg.snapshot.resultData) {
          this.cb.onGameResultReceived(msg.snapshot.resultData);
        }
        break;
      case 'register_prompt':
        this.cb.onRegisterPromptReceived(msg.prompt);
        break;
      case 'game_result':
        this.cb.onGameResultReceived(msg.result);
        break;
      case 'return_lobby':
        this.inGame = false;
        this.difficulty = msg.difficulty;
        this.members = msg.members;
        this.cb.onLobbyUpdated(this.getMembers(), this.difficulty, this.dailySpecialId);
        this.cb.onReturnToLobby();
        break;
      case 'heartbeat_ack':
        break;
      case 'room_error':
        this.cb.onStatusMessage(msg.message, true);
        break;
    }
  }

  public setLocalCat(catId: string): void {
    if (this.role === 'host') {
      const hostMember = this.members.find((m) => m.id === this.localPlayerId);
      if (hostMember) hostMember.catId = catId;
      this.broadcastLobbyState();
      this.cb.onLobbyUpdated(this.getMembers(), this.difficulty, this.dailySpecialId);
    } else if (this.role === 'guest') {
      this.sendToHost({ type: 'change_cat', catId });
    }
  }

  public setHostDifficulty(difficulty: DifficultyId): void {
    if (this.role !== 'host') return;
    this.difficulty = difficulty;
    this.broadcastLobbyState();
    this.cb.onLobbyUpdated(this.getMembers(), this.difficulty, this.dailySpecialId);
  }

  public hostOpenMenuPreview(dailySpecialId: DailySpecialId): void {
    if (this.role !== 'host') return;
    this.dailySpecialId = dailySpecialId;
    this.broadcast({
      type: 'open_menu_preview',
      difficulty: this.difficulty,
      dailySpecialId,
    });
  }

  public hostStartGame(dailySpecialId: DailySpecialId, getSnapshot: () => GameSnapshot): void {
    if (this.role !== 'host') return;
    this.dailySpecialId = dailySpecialId;
    this.inGame = true;
    this.latestResultSnapshot = null;
    this.stopResultResend();

    this.broadcast({
      type: 'start_game',
      difficulty: this.difficulty,
      dailySpecialId,
    });

    this.stopSnapshotLoop();
    this.snapshotTimer = window.setInterval(() => {
      if (this.role !== 'host') return;
      const snap = getSnapshot();
      this.broadcastSnapshot(snap);
    }, SNAPSHOT_INTERVAL_MS);
  }

  public hostSendRegisterPrompt(playerId: string, prompt: RegisterPrompt | null): void {
    if (this.role !== 'host') return;
    const g = this.guests.get(playerId);
    if (!g) return;
    this.safeSend(g.conn, { type: 'register_prompt', prompt }, true);
  }

  public hostBroadcastGameResult(result: ResultData, resultSnapshot: GameSnapshot): void {
    if (this.role !== 'host') return;
    this.stopSnapshotLoop();
    this.latestResultSnapshot = resultSnapshot;

    // Immediately broadcast explicit game_result + result snapshot (NEVER skipped by backpressure)
    this.broadcast({ type: 'game_result', result }, true);
    this.broadcastSnapshot(resultSnapshot);

    // Keep periodically resending result snapshot every 0.6s while on result screen so zero guests miss it
    this.stopResultResend();
    this.resultResendTimer = window.setInterval(() => {
      if (this.role !== 'host' || !this.latestResultSnapshot) return;
      this.broadcastSnapshot(this.latestResultSnapshot);
    }, RESULT_RESEND_INTERVAL_MS);
  }

  public hostReturnToLobby(): void {
    if (this.role !== 'host') return;
    this.inGame = false;
    this.latestResultSnapshot = null;
    this.stopSnapshotLoop();
    this.stopResultResend();
    this.members = this.members.filter((m) => m.isHost || this.guests.has(m.id));
    this.members.forEach((m) => (m.connected = true));
    this.broadcast({
      type: 'return_lobby',
      members: this.getMembers(),
      difficulty: this.difficulty,
    }, true);
    this.cb.onLobbyUpdated(this.getMembers(), this.difficulty, this.dailySpecialId);
  }

  public sendGuestInput(vx: number, vz: number): void {
    if (this.role !== 'guest') return;
    const now = performance.now();
    const stopped = Math.abs(vx) < 0.01 && Math.abs(vz) < 0.01;
    const wasMoving = Math.abs(this.lastSentVx) >= 0.01 || Math.abs(this.lastSentVz) >= 0.01;

    if ((stopped && wasMoving) || now - this.lastInputSentAt >= INPUT_SEND_INTERVAL_MS) {
      if (
        stopped &&
        !wasMoving &&
        now - this.lastInputSentAt < 250
      ) {
        return;
      }
      this.lastInputSentAt = now;
      this.lastSentVx = vx;
      this.lastSentVz = vz;
      this.sendToHost({ type: 'input', vx, vz });
    }
  }

  public sendGuestMoveTarget(x: number, z: number): void {
    if (this.role !== 'guest') return;
    this.sendToHost({ type: 'move_target', x, z });
  }

  public sendGuestAction(): void {
    if (this.role !== 'guest') return;
    this.sendToHost({ type: 'action' });
  }

  public sendGuestEmote(emote: EmoteType): void {
    if (this.role !== 'guest') return;
    this.sendToHost({ type: 'emote', emote });
  }

  public sendGuestRegisterAnswer(customerId: string, selectedCoupon: boolean): void {
    if (this.role !== 'guest') return;
    this.sendToHost({ type: 'register_answer', customerId, selectedCoupon });
  }

  public sendGuestRegisterCancel(customerId: string): void {
    if (this.role !== 'guest') return;
    this.sendToHost({ type: 'register_cancel', customerId });
  }

  private broadcastLobbyState(): void {
    this.broadcast({
      type: 'lobby_state',
      difficulty: this.difficulty,
      dailySpecialId: this.dailySpecialId,
      members: this.getMembers(),
    });
  }

  private broadcastSnapshot(snapshot: GameSnapshot): void {
    const isResult = snapshot.phase === 'result';
    const msg: HostToClientMessage = { type: 'snapshot', snapshot };
    for (const g of this.guests.values()) {
      this.safeSend(g.conn, msg, isResult);
    }
  }

  private broadcast(msg: HostToClientMessage, bypassBackpressure = false): void {
    for (const g of this.guests.values()) {
      this.safeSend(g.conn, msg, bypassBackpressure);
    }
  }

  private safeSend(conn: DataConnection, msg: HostToClientMessage, bypassBackpressure = false): void {
    if (!conn.open) return;
    if (!bypassBackpressure) {
      const dc = (conn as unknown as { dataChannel?: RTCDataChannel }).dataChannel;
      if (dc && dc.bufferedAmount > BACKPRESSURE_LIMIT_BYTES) {
        return; // Drop non-critical frame under mobile WebView backpressure
      }
    }
    try {
      conn.send(msg);
    } catch {
      // ignore transient send error
    }
  }

  private sendToHost(msg: ClientToHostMessage): void {
    if (!this.hostConn?.open) return;
    try {
      this.hostConn.send(msg);
    } catch {
      // ignore
    }
  }

  private startHostHeartbeatLoop(): void {
    this.stopHeartbeatLoop();
    this.heartbeatTimer = window.setInterval(() => {
      const now = Date.now();
      for (const [pid, g] of [...this.guests.entries()]) {
        if (now - g.lastSeen > HEARTBEAT_TIMEOUT_MS) {
          this.removeGuest(pid);
        }
      }
    }, HEARTBEAT_INTERVAL_MS);
  }

  private startGuestHeartbeatLoop(): void {
    this.stopHeartbeatLoop();
    this.heartbeatTimer = window.setInterval(() => {
      if (!this.hostConn?.open) return;
      const now = Date.now();
      if (now - this.lastHostSeen > HEARTBEAT_TIMEOUT_MS) {
        this.leaveRoom();
        this.cb.onDisconnected('ホストからの応答が途切れました。タイトルへ戻りますにゃ。');
        return;
      }
      this.sendToHost({ type: 'heartbeat', ts: now });
    }, HEARTBEAT_INTERVAL_MS);
  }

  private stopSnapshotLoop(): void {
    if (this.snapshotTimer !== null) {
      window.clearInterval(this.snapshotTimer);
      this.snapshotTimer = null;
    }
  }

  private stopResultResend(): void {
    if (this.resultResendTimer !== null) {
      window.clearInterval(this.resultResendTimer);
      this.resultResendTimer = null;
    }
  }

  private stopHeartbeatLoop(): void {
    if (this.heartbeatTimer !== null) {
      window.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  public leaveRoom(): void {
    this.stopSnapshotLoop();
    this.stopResultResend();
    this.stopHeartbeatLoop();

    if (this.role === 'guest' && this.hostConn?.open) {
      this.sendToHost({ type: 'guest_bye' });
    }
    if (this.hostConn) {
      try {
        this.hostConn.close();
      } catch {
        // ignore
      }
      this.hostConn = null;
    }

    for (const g of this.guests.values()) {
      try {
        g.conn.close();
      } catch {
        // ignore
      }
    }
    this.guests.clear();

    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // ignore
      }
      this.peer = null;
    }

    this.role = 'none';
    this.inGame = false;
    this.members = [];
    this.latestResultSnapshot = null;
    this.localPlayerId = 'p_host';
    this.localSlot = 0;
  }
}
