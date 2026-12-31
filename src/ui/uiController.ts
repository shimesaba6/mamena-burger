import { getSpriteDataUrl } from '../assets/spriteLoader';
import { soundEngine } from '../audio/soundEngine';
import { PLAYABLE_CATS, PLAYER_COLORS, PLAYER_SLOT_LABELS, getCatById } from '../data/cats';
import {
  DIFFICULTY_CONFIGS,
  DRIVE_THRU_MIN_PLAYERS,
  GAME_DURATION_SEC,
} from '../data/difficulty';
import { BURGER_METAS, DAILY_SPECIALS, getDrinkMeta } from '../data/menus';
import { clearRankings, getRankings } from '../data/ranking';
import {
  PASSCODE_ICONS,
  formatPasscodeEmojis,
  generateRandomPasscode,
} from '../net/passcode';
import type {
  BurgerType,
  DailySpecialId,
  DifficultyId,
  EmoteType,
  GamePhase,
  GameSnapshot,
  HoldableItem,
  LobbyMember,
  OrderTicket,
  PlayerSlot,
  RegisterPrompt,
  ResultData,
} from '../types/game';

export interface UICallbacks {
  onSelectDifficulty: (diff: DifficultyId) => void;
  onSelectCat: (catId: string) => void;
  onStartSoloMenu: () => void;
  onOpenStoreFromMenu: () => void;
  onBackFromMenu: () => void;
  onCreateRoom: (passcode: string[]) => Promise<void>;
  onJoinRoom: (passcode: string[]) => Promise<void>;
  onLeaveLobby: () => void;
  onHostProceedMenuFromLobby: () => void;
  onTriggerEmote: (emote: EmoteType) => void;
  onSubmitRegisterAnswer: (customerId: string, selectedCoupon: boolean) => void;
  onCancelRegisterPrompt: (customerId: string) => void;
  onPlayAgain: () => void;
  onReturnToLobbyFromResult: () => void;
  onReturnToTitle: () => void;
  onViewportLayoutChanged: () => void;
}

interface OrderCardDom {
  el: HTMLElement;
  seatTag: HTMLElement;
  noEl: HTMLElement;
  itemsRow: HTMLElement;
  progressFill: HTMLElement;
  sig: string;
  pct: number;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderMenuTraySvg(burgerType: BurgerType): string {
  const toppingSvg =
    burgerType === 'cheese'
      ? `<polygon points="28,46 66,46 60,55 34,55" fill="#fbbf24" stroke="#b45309" stroke-width="1.2"/>`
      : burgerType === 'teriyaki'
        ? `<path d="M26,47 Q34,42 42,47 T58,47 T68,47 L66,53 L28,53 Z" fill="#4ade80" stroke="#15803d" stroke-width="1.2"/>`
        : `<ellipse cx="47" cy="48" rx="18" ry="4" fill="#ef4444"/><ellipse cx="52" cy="45" rx="13" ry="3.5" fill="#fde047" stroke="#ca8a04" stroke-width="1"/>`;

  const pattyFill =
    burgerType === 'cheese' ? '#7c3f21' : burgerType === 'teriyaki' ? '#5c2811' : '#d98a2b';
  const drinkFill =
    burgerType === 'cheese' ? '#dc2626' : burgerType === 'teriyaki' ? '#f97316' : '#38bdf8';

  return `
  <svg class="menu-tray-svg" viewBox="0 0 180 86" aria-hidden="true">
    <!-- Red Tray -->
    <rect x="6" y="16" width="168" height="64" rx="11" fill="#d9483b" stroke="#991b1b" stroke-width="2.5"/>
    <rect x="14" y="22" width="152" height="52" rx="7" fill="#fffaf0"/>
    <!-- Burger -->
    <g>
      <ellipse cx="47" cy="60" rx="20" ry="7" fill="#e5a050" stroke="#9a5b1c" stroke-width="1.5"/>
      <ellipse cx="47" cy="54" rx="20" ry="6" fill="${pattyFill}"/>
      ${toppingSvg}
      <path d="M27,45 C27,26 67,26 67,45 Z" fill="#e9a756" stroke="#9a5b1c" stroke-width="1.5"/>
      <circle cx="40" cy="35" r="1.4" fill="#fffbeb"/>
      <circle cx="49" cy="33" r="1.4" fill="#fffbeb"/>
      <circle cx="56" cy="37" r="1.4" fill="#fffbeb"/>
    </g>
    <!-- Fries -->
    <g>
      <rect x="82" y="22" width="5" height="22" rx="2" fill="#facc15" transform="rotate(-10 84 32)"/>
      <rect x="89" y="19" width="5" height="24" rx="2" fill="#fbbf24"/>
      <rect x="96" y="20" width="5" height="23" rx="2" fill="#facc15" transform="rotate(8 98 32)"/>
      <rect x="103" y="23" width="5" height="20" rx="2" fill="#f59e0b" transform="rotate(14 105 32)"/>
      <path d="M79,36 L111,36 L107,65 L83,65 Z" fill="#dc2626" stroke="#991b1b" stroke-width="1.5"/>
      <rect x="87" y="45" width="16" height="8" rx="3" fill="#facc15"/>
    </g>
    <!-- Drink -->
    <g>
      <line x1="142" y1="12" x2="138" y2="30" stroke="#f43f5e" stroke-width="3" stroke-linecap="round"/>
      <path d="M126,30 L152,30 L148,65 L130,65 Z" fill="${drinkFill}" stroke="#334155" stroke-width="1.5"/>
      <rect x="128" y="42" width="22" height="9" fill="#fffaf0" opacity="0.9"/>
      <rect x="123" y="26" width="32" height="5" rx="2.5" fill="#f8fafc" stroke="#94a3b8" stroke-width="1.2"/>
    </g>
  </svg>`;
}

export class UIController {
  private readonly appRoot: HTMLElement;
  private readonly cb: UICallbacks;

  public readonly stageWrap: HTMLElement;
  public readonly joyZone: HTMLElement;
  public readonly joyKnob: HTMLElement;
  public readonly actionBtn: HTMLButtonElement;

  private readonly hudLayer: HTMLElement;
  private readonly orderCardsList: HTMLElement;
  private readonly orderOverflowBadge: HTMLElement;
  private readonly statsPill: HTMLElement;
  private readonly tickerEl: HTMLElement;
  private readonly holdingChip: HTMLElement;
  private readonly exitGameBtn: HTMLButtonElement;
  private readonly muteBtn: HTMLButtonElement;
  private readonly fullscreenBtn: HTMLButtonElement;
  private readonly unrotateBtn: HTMLButtonElement;
  private readonly emoteBtns: Record<EmoteType, HTMLButtonElement>;

  private readonly titleScreen: HTMLElement;
  private readonly menuScreen: HTMLElement;
  private readonly lobbyScreen: HTMLElement;
  private readonly resultScreen: HTMLElement;
  private readonly modalBackdrop: HTMLElement;
  private readonly registerModal: HTMLElement;
  private readonly portraitOverlay: HTMLElement;

  // State
  private currentPhase: GamePhase = 'title';
  private difficulty: DifficultyId = 'normal';
  private selectedCatId = 'player';
  private dailySpecialId: DailySpecialId = 'vanilla_shake';
  private virtualLandscape = false;
  private isMultiplayer = false;
  private isHost = true;
  private passcodeDraft: string[] = [];
  private lobbyMembers: LobbyMember[] = [];
  private lobbyPasscode: string[] = [];
  private rankingTab: DifficultyId = 'normal';
  private rankingConfirmReset = false;
  private resultData: ResultData | null = null;
  private resultPage: 0 | 1 = 0;
  private activeRegisterPrompt: RegisterPrompt | null = null;

  // Anti-flicker diffed HUD caches
  private orderCardMap = new Map<string, OrderCardDom>();
  private lastOverflowCount = 0;
  private lastStatsText = '';
  private lastLastOrder = false;
  private lastTickerText = '';
  private lastHoldingText = '';

  constructor(appRoot: HTMLElement, callbacks: UICallbacks, initialCatId: string) {
    this.appRoot = appRoot;
    this.cb = callbacks;
    this.selectedCatId = initialCatId;

    this.appRoot.innerHTML = `
      <div class="stage-wrap" id="stage-wrap"></div>

      <div class="global-top-right">
        <button class="icon-pill-btn hidden" id="btn-unrotate" type="button">🔄 縦に戻す</button>
        <button class="icon-pill-btn" id="btn-mute" type="button" aria-label="音量切替">🔊</button>
        <button class="icon-pill-btn" id="btn-fullscreen" type="button">⛶ 全画面</button>
        <button class="icon-pill-btn hidden" id="btn-exit-game" type="button">🏠</button>
      </div>

      <div class="holding-chip hidden" id="holding-chip">🐾 てぶら</div>

      <div class="hud-layer hidden" id="hud-layer">
        <div class="order-cards-row" id="order-cards-row">
          <div class="order-cards-list" id="order-cards-list"></div>
          <div class="order-overflow-badge hidden" id="order-overflow-badge"></div>
        </div>
        <div class="hud-top-center">
          <div class="hud-stats-pill" id="hud-stats-pill"></div>
          <div class="hud-ticker" id="hud-ticker"></div>
        </div>
        <div class="joystick-zone" id="joystick-zone">
          <div class="joystick-knob" id="joystick-knob"></div>
        </div>
        <div class="hud-bottom-right">
          <div class="emote-row">
            <button class="emote-btn" data-emote="meow" type="button">🐾 にゃー</button>
            <button class="emote-btn" data-emote="purr" type="button">💛 ごろごろ</button>
            <button class="emote-btn" data-emote="bow" type="button">🙇 ぺこり</button>
          </div>
          <button class="action-btn" id="action-btn" type="button">
            <span class="action-icon">🐾</span>
            <span class="action-label">アクション</span>
          </button>
        </div>
      </div>

      <div class="register-modal hidden" id="register-modal"></div>
      <div class="screen-layer" id="title-screen"></div>
      <div class="screen-layer hidden" id="menu-screen"></div>
      <div class="screen-layer hidden" id="lobby-screen"></div>
      <div class="result-screen hidden" id="result-screen"></div>
      <div class="modal-backdrop hidden" id="modal-backdrop"></div>
    `;

    // Portrait overlay mounts on document.body (outside #app so it never double-rotates)
    this.portraitOverlay = document.createElement('div');
    this.portraitOverlay.className = 'portrait-overlay';
    this.portraitOverlay.innerHTML = `
      <img id="portrait-cat-img" alt="しろねこ" />
      <h2>🍔 横画面で広々あそべるにゃ♪</h2>
      <p>スマホを横向きにするか、下のボタンから横画面モードに切り替えられるよ！</p>
      <button class="btn btn-primary btn-xl" id="btn-enter-landscape" type="button">
        📱 横向き・全画面で遊ぶ
      </button>
    `;
    document.body.appendChild(this.portraitOverlay);

    this.stageWrap = this.appRoot.querySelector('#stage-wrap')!;
    this.hudLayer = this.appRoot.querySelector('#hud-layer')!;
    this.orderCardsList = this.appRoot.querySelector('#order-cards-list')!;
    this.orderOverflowBadge = this.appRoot.querySelector('#order-overflow-badge')!;
    this.statsPill = this.appRoot.querySelector('#hud-stats-pill')!;
    this.tickerEl = this.appRoot.querySelector('#hud-ticker')!;
    this.holdingChip = this.appRoot.querySelector('#holding-chip')!;
    this.joyZone = this.appRoot.querySelector('#joystick-zone')!;
    this.joyKnob = this.appRoot.querySelector('#joystick-knob')!;
    this.actionBtn = this.appRoot.querySelector('#action-btn')!;
    this.muteBtn = this.appRoot.querySelector('#btn-mute')!;
    this.fullscreenBtn = this.appRoot.querySelector('#btn-fullscreen')!;
    this.unrotateBtn = this.appRoot.querySelector('#btn-unrotate')!;
    this.exitGameBtn = this.appRoot.querySelector('#btn-exit-game')!;
    this.titleScreen = this.appRoot.querySelector('#title-screen')!;
    this.menuScreen = this.appRoot.querySelector('#menu-screen')!;
    this.lobbyScreen = this.appRoot.querySelector('#lobby-screen')!;
    this.resultScreen = this.appRoot.querySelector('#result-screen')!;
    this.modalBackdrop = this.appRoot.querySelector('#modal-backdrop')!;
    this.registerModal = this.appRoot.querySelector('#register-modal')!;

    this.emoteBtns = {
      meow: this.appRoot.querySelector('[data-emote="meow"]')!,
      purr: this.appRoot.querySelector('[data-emote="purr"]')!,
      bow: this.appRoot.querySelector('[data-emote="bow"]')!,
    };

    this.bindGlobalControls();
    this.refreshMuteButton();
    this.renderTitleScreen();
    this.checkOrientationState();
  }

  private bindGlobalControls(): void {
    this.muteBtn.addEventListener('click', () => {
      soundEngine.unlock();
      soundEngine.toggleMute();
      this.refreshMuteButton();
    });

    this.fullscreenBtn.addEventListener('click', () => {
      soundEngine.unlock();
      soundEngine.playClick();
      void this.toggleFullscreenAndLandscape();
    });

    this.unrotateBtn.addEventListener('click', () => {
      soundEngine.unlock();
      soundEngine.playClick();
      this.setVirtualLandscape(false);
    });

    this.exitGameBtn.addEventListener('click', () => {
      soundEngine.playClick();
      this.openExitConfirmModal();
    });

    (['meow', 'purr', 'bow'] as EmoteType[]).forEach((em) => {
      this.emoteBtns[em].addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        soundEngine.unlock();
        this.cb.onTriggerEmote(em);
      });
    });

    const enterLandscapeBtn = this.portraitOverlay.querySelector('#btn-enter-landscape')!;
    enterLandscapeBtn.addEventListener('click', () => {
      soundEngine.unlock();
      soundEngine.playClick();
      void this.handlePortraitEnterLandscape();
    });

    const onResizeOrOrient = () => {
      // Auto-disable virtual landscape if device physically rotates to landscape!
      if (this.virtualLandscape && window.innerWidth > window.innerHeight) {
        this.setVirtualLandscape(false);
      } else {
        this.checkOrientationState();
        this.cb.onViewportLayoutChanged();
      }
    };
    window.addEventListener('resize', onResizeOrOrient);
    window.addEventListener('orientationchange', () => setTimeout(onResizeOrOrient, 120));
  }

  public isVirtualLandscape(): boolean {
    return this.virtualLandscape;
  }

  private setVirtualLandscape(enabled: boolean): void {
    this.virtualLandscape = enabled;
    this.appRoot.classList.toggle('virtual-landscape', enabled);
    this.unrotateBtn.classList.toggle('hidden', !enabled);
    this.checkOrientationState();
    this.cb.onViewportLayoutChanged();
  }

  private checkOrientationState(): void {
    const isPortrait = window.innerHeight > window.innerWidth;
    const showOverlay = isPortrait && !this.virtualLandscape;
    this.portraitOverlay.classList.toggle('visible', showOverlay);
    const img = this.portraitOverlay.querySelector('#portrait-cat-img') as HTMLImageElement | null;
    if (img) {
      img.src = getSpriteDataUrl(this.selectedCatId);
    }
  }

  private async tryNativeFullscreenAndLandscape(timeoutMs = 450): Promise<void> {
    const docEl = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    };
    const attempt = (async () => {
      try {
        if (!document.fullscreenElement) {
          if (docEl.requestFullscreen) {
            await docEl.requestFullscreen();
          } else if (docEl.webkitRequestFullscreen) {
            await docEl.webkitRequestFullscreen();
          }
        }
      } catch {
        // Ignore browser restriction
      }
      try {
        const orient = screen.orientation as ScreenOrientation & {
          lock?: (orientation: string) => Promise<void>;
        };
        if (orient?.lock) {
          await orient.lock('landscape');
        }
      } catch {
        // Ignore browser restriction
      }
    })();

    await Promise.race([attempt, new Promise<void>((r) => setTimeout(r, timeoutMs))]);
  }

  private async handlePortraitEnterLandscape(): Promise<void> {
    // Stage 1: Try native fullscreen + landscape orientation lock with 450ms timeout
    await this.tryNativeFullscreenAndLandscape(450);

    // Stage 2: If still portrait (e.g. iPhone Safari), seamlessly enable virtual-landscape!
    if (window.innerHeight > window.innerWidth) {
      this.setVirtualLandscape(true);
    } else {
      this.checkOrientationState();
      this.cb.onViewportLayoutChanged();
    }
  }

  private async toggleFullscreenAndLandscape(): Promise<void> {
    const doc = document as Document & {
      webkitFullscreenElement?: Element;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    try {
      if (doc.fullscreenElement || doc.webkitFullscreenElement) {
        if (doc.exitFullscreen) await doc.exitFullscreen();
        else if (doc.webkitExitFullscreen) await doc.webkitExitFullscreen();
      } else {
        await this.tryNativeFullscreenAndLandscape(450);
      }
    } catch {
      // Ignore
    }
    this.cb.onViewportLayoutChanged();
  }

  private refreshMuteButton(): void {
    this.muteBtn.textContent = soundEngine.isMuted() ? '🔇' : '🔊';
  }

  public refreshSprites(): void {
    this.checkOrientationState();
    if (this.currentPhase === 'title') this.renderTitleScreen();
    else if (this.currentPhase === 'lobby') this.renderLobbyScreen();
    else if (this.currentPhase === 'result') this.renderResultScreen();
  }

  public setPhase(
    phase: GamePhase,
    opts?: {
      isMultiplayer?: boolean;
      isHost?: boolean;
      dailySpecialId?: DailySpecialId;
      difficulty?: DifficultyId;
    },
  ): void {
    this.currentPhase = phase;
    if (opts?.isMultiplayer !== undefined) this.isMultiplayer = opts.isMultiplayer;
    if (opts?.isHost !== undefined) this.isHost = opts.isHost;
    if (opts?.dailySpecialId) this.dailySpecialId = opts.dailySpecialId;
    if (opts?.difficulty) this.difficulty = opts.difficulty;

    this.closeModal();
    this.titleScreen.classList.toggle('hidden', phase !== 'title');
    this.menuScreen.classList.toggle('hidden', phase !== 'menu_preview');
    this.lobbyScreen.classList.toggle('hidden', phase !== 'lobby');
    this.hudLayer.classList.toggle('hidden', phase !== 'playing');
    this.resultScreen.classList.toggle('hidden', phase !== 'result');

    this.holdingChip.classList.toggle('hidden', phase !== 'playing');
    this.exitGameBtn.classList.toggle('hidden', phase !== 'playing');
    if (phase !== 'playing') {
      this.setRegisterPrompt(null);
      this.clearOrderCards();
    }

    if (phase === 'title') this.renderTitleScreen();
    else if (phase === 'menu_preview') this.renderMenuPreviewScreen();
    else if (phase === 'lobby') this.renderLobbyScreen();
    else if (phase === 'result') this.renderResultScreen();
  }

  public setSelectedCat(catId: string): void {
    this.selectedCatId = catId;
    this.checkOrientationState();
    if (this.currentPhase === 'title') this.renderTitleScreen();
    else if (this.currentPhase === 'lobby') this.renderLobbyScreen();
  }

  public setDifficulty(diff: DifficultyId): void {
    this.difficulty = diff;
    if (this.currentPhase === 'title') this.renderTitleScreen();
    else if (this.currentPhase === 'lobby') this.renderLobbyScreen();
  }

  public updateLobbyState(
    members: LobbyMember[],
    difficulty: DifficultyId,
    dailySpecialId: DailySpecialId,
    passcode: string[],
    isHost: boolean,
  ): void {
    this.lobbyMembers = members;
    this.difficulty = difficulty;
    this.dailySpecialId = dailySpecialId;
    this.lobbyPasscode = passcode;
    this.isHost = isHost;
    this.isMultiplayer = true;
    if (this.currentPhase === 'lobby') {
      this.renderLobbyScreen();
    }
  }

  public showResult(result: ResultData): void {
    this.resultData = result;
    this.resultPage = 0;
    this.setPhase('result', {
      isMultiplayer: result.isMultiplayer,
      dailySpecialId: result.dailySpecialId,
      difficulty: result.difficulty,
    });
  }

  private isIosSafariNonStandalone(): boolean {
    const ua = navigator.userAgent || '';
    const isIos = /iP(hone|ad|od)/.test(ua);
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      window.matchMedia('(display-mode: fullscreen)').matches ||
      Boolean((navigator as unknown as { standalone?: boolean }).standalone);
    return isIos && !isStandalone;
  }

  private renderTitleScreen(): void {
    const cat = getCatById(this.selectedCatId);
    const diffBtns = (['easy', 'normal', 'hard'] as DifficultyId[])
      .map((id) => {
        const cfg = DIFFICULTY_CONFIGS[id];
        return `
          <button class="diff-btn ${this.difficulty === id ? 'selected' : ''}" data-diff="${id}" type="button">
            <span class="diff-title">${cfg.label}</span>
            <span class="diff-desc">${cfg.description}</span>
          </button>`;
      })
      .join('');

    const iosHint = this.isIosSafariNonStandalone()
      ? `<div class="ios-pwa-hint">共有→ホーム画面に追加で全画面</div>`
      : '';

    this.titleScreen.innerHTML = `
      <div class="title-card">
        <div class="title-left">
          <span class="title-badge">瀬戸内 3Dジオラマ接客ゲーム</span>
          <h1 class="title-logo">🍔 まめなバーガー</h1>
          <p class="title-sub">〜島ねこたちのスマイルキッチン〜</p>
          <div class="title-cat-row">
            <img class="title-cat-avatar" src="${getSpriteDataUrl(cat.id)}" alt="${escapeHtml(cat.name)}" />
            <div class="title-cat-info">
              <div class="title-cat-name">担当クルー：${escapeHtml(cat.name)}</div>
              <div class="title-sub-actions">
                <button class="btn btn-soft" id="btn-open-cats" type="button" style="padding:5px 10px;font-size:12px;">🐱 キャラ変更</button>
                <button class="btn btn-soft" id="btn-open-ranking" type="button" style="padding:5px 10px;font-size:12px;">🏆 ランキング</button>
              </div>
            </div>
          </div>
          ${iosHint}
        </div>
        <div class="title-right">
          <div>
            <div class="section-mini-label">難易度えらび（営業時間 11:00〜15:00 / 5分間）</div>
            <div class="diff-grid">${diffBtns}</div>
          </div>
          <div class="title-play-btns">
            <button class="btn btn-primary btn-xl" id="btn-solo-start" type="button">
              🍔 ひとりで開店する
            </button>
            <button class="btn btn-secondary btn-xl" id="btn-multi-open" type="button">
              🐾 みんなで協力（最大4人）
            </button>
          </div>
        </div>
      </div>
    `;

    this.titleScreen.querySelectorAll<HTMLButtonElement>('[data-diff]').forEach((btn) => {
      btn.addEventListener('click', () => {
        soundEngine.unlock();
        soundEngine.playClick();
        const d = btn.dataset.diff as DifficultyId;
        this.difficulty = d;
        this.cb.onSelectDifficulty(d);
        this.renderTitleScreen();
      });
    });

    this.titleScreen.querySelector('#btn-open-cats')?.addEventListener('click', () => {
      soundEngine.unlock();
      soundEngine.playClick();
      this.openCatSelectModal();
    });

    this.titleScreen.querySelector('#btn-open-ranking')?.addEventListener('click', () => {
      soundEngine.unlock();
      soundEngine.playClick();
      this.rankingTab = this.difficulty;
      this.rankingConfirmReset = false;
      this.openRankingModal();
    });

    this.titleScreen.querySelector('#btn-solo-start')?.addEventListener('click', () => {
      soundEngine.unlock();
      soundEngine.playClick();
      this.cb.onStartSoloMenu();
    });

    this.titleScreen.querySelector('#btn-multi-open')?.addEventListener('click', () => {
      soundEngine.unlock();
      soundEngine.playClick();
      this.passcodeDraft = [];
      this.openPasscodeModal();
    });
  }

  private renderMenuPreviewScreen(): void {
    const sp = DAILY_SPECIALS[this.dailySpecialId];
    const sets: Array<{ bt: BurgerType; title: string }> = [
      { bt: 'cheese', title: 'Aセット（王道）' },
      { bt: 'teriyaki', title: 'Bセット（てりやき）' },
      { bt: 'lemon_chicken', title: 'Cセット（ご当地）' },
    ];

    const trayCards = sets
      .map(({ bt, title }) => {
        const meta = BURGER_METAS[bt];
        return `
          <div class="menu-tray-item">
            ${renderMenuTraySvg(bt)}
            <div class="menu-tray-name">${title}：${meta.name}</div>
            <div class="menu-tray-sub">${meta.ingredients}＋🍟＋🥤</div>
            <div class="menu-tray-price">通常 ¥700 ／ クーポン ¥500</div>
          </div>
        `;
      })
      .join('');

    const canStart = !this.isMultiplayer || this.isHost;

    this.menuScreen.innerHTML = `
      <div class="menu-card">
        <div class="menu-head">
          <div class="menu-head-title">
            <h2>📋 本日のメニュー表</h2>
            <span class="menu-hours">11:00 〜 15:00 ランチタイム（${DIFFICULTY_CONFIGS[this.difficulty].label}）</span>
          </div>
          <button class="btn btn-secondary" id="btn-howto" type="button" style="padding:6px 12px;font-size:12px;">
            ❓ 遊び方はこちら
          </button>
        </div>

        <div class="menu-trays-grid">${trayCards}</div>

        <div class="menu-special-bar">
          <span>✨ 本日のおすすめ枠：<strong>${sp.icon} ${sp.name}</strong>（${sp.description}）</span>
          <span>🥤 コーラ ／ 🍊 島みかんもご用意！</span>
        </div>

        <div class="menu-footer">
          <button class="btn btn-soft" id="btn-menu-back" type="button">← 戻る</button>
          ${
            canStart
              ? `<button class="btn btn-primary btn-xl" id="btn-menu-open" type="button">🔔 お店をオープンする！</button>`
              : `<div class="status-banner" style="flex:1;">ホストがオープンボタンを押すのを待ってるにゃ…♪</div>`
          }
        </div>
      </div>
    `;

    this.menuScreen.querySelector('#btn-howto')?.addEventListener('click', () => {
      soundEngine.playClick();
      this.openHowToPlayModal();
    });
    this.menuScreen.querySelector('#btn-menu-back')?.addEventListener('click', () => {
      soundEngine.playClick();
      this.cb.onBackFromMenu();
    });
    this.menuScreen.querySelector('#btn-menu-open')?.addEventListener('click', () => {
      soundEngine.unlock();
      soundEngine.playGet();
      this.cb.onOpenStoreFromMenu();
    });
  }

  private renderLobbyScreen(): void {
    const count = this.lobbyMembers.length;
    const slotsHtml = ([0, 1, 2, 3] as PlayerSlot[])
      .map((slot) => {
        const m = this.lobbyMembers.find((mb) => mb.slot === slot);
        if (!m) {
          return `
            <div class="lobby-slot-card empty">
              <span class="lobby-slot-tag" style="background:${PLAYER_COLORS[slot]};color:${slot === 2 ? '#1f160a' : '#fff'};">${PLAYER_SLOT_LABELS[slot]}</span>
              <div style="font-size:22px;">🐾</div>
              <div class="lobby-slot-name">募集中…</div>
            </div>
          `;
        }
        const cat = getCatById(m.catId);
        return `
          <div class="lobby-slot-card" style="border-color:${m.color};">
            <span class="lobby-slot-tag" style="background:${m.color};color:${slot === 2 ? '#1f160a' : '#fff'};">
              ${m.name}${m.isHost ? ' ★ホスト' : ''}
            </span>
            <img class="lobby-slot-img" src="${getSpriteDataUrl(cat.id)}" alt="${escapeHtml(cat.name)}" />
            <div class="lobby-slot-name">${escapeHtml(cat.name)}</div>
          </div>
        `;
      })
      .join('');

    const diffPills = (['easy', 'normal', 'hard'] as DifficultyId[])
      .map(
        (id) => `
          <button
            class="btn ${this.difficulty === id ? 'btn-primary' : 'btn-soft'}"
            data-lobby-diff="${id}"
            type="button"
            style="padding:5px 10px;font-size:12px;"
            ${this.isHost ? '' : 'disabled'}
          >${DIFFICULTY_CONFIGS[id].label}</button>`,
      )
      .join('');

    const ruleText =
      count >= DRIVE_THRU_MIN_PLAYERS
        ? '✨ 3〜4人特別ルール発動！スマイルレジ会計（700/500円）＆🚗ドライブスルーがオープンするにゃ♪'
        : '💡 3人以上あつまると「スマイルレジ会計」＆「🚗ドライブスルー」がオープン！（1〜2人時は店長会計＆DT休業）';

    this.lobbyScreen.innerHTML = `
      <div class="lobby-card">
        <div class="lobby-head">
          <div class="lobby-passcode-pill">🔑 あいことば：${formatPasscodeEmojis(this.lobbyPasscode)}</div>
          <div style="font-size:13px;font-weight:900;color:var(--burger-red);">参加中 ${count}/4人</div>
        </div>

        <div class="lobby-members-grid">${slotsHtml}</div>

        <div class="lobby-rule-banner">${ruleText}</div>

        <div class="lobby-controls">
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
            <button class="btn btn-soft" id="btn-lobby-leave" type="button" style="padding:7px 12px;font-size:12.5px;">← 退出</button>
            <button class="btn btn-soft" id="btn-lobby-cat" type="button" style="padding:7px 12px;font-size:12.5px;">🐱 キャラ変更</button>
            <div style="display:flex;gap:4px;align-items:center;">${diffPills}</div>
          </div>
          ${
            this.isHost
              ? `<button class="btn btn-primary" id="btn-lobby-start" type="button">📋 メニュー確認へ進む</button>`
              : `<span style="font-size:12px;font-weight:800;color:var(--ink-soft);">ホストの開始を待ってるにゃ♪</span>`
          }
        </div>
      </div>
    `;

    this.lobbyScreen.querySelector('#btn-lobby-leave')?.addEventListener('click', () => {
      soundEngine.playClick();
      this.cb.onLeaveLobby();
    });

    this.lobbyScreen.querySelector('#btn-lobby-cat')?.addEventListener('click', () => {
      soundEngine.playClick();
      this.openCatSelectModal();
    });

    this.lobbyScreen.querySelectorAll<HTMLButtonElement>('[data-lobby-diff]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!this.isHost) return;
        soundEngine.playClick();
        const d = btn.dataset.lobbyDiff as DifficultyId;
        this.difficulty = d;
        this.cb.onSelectDifficulty(d);
        this.renderLobbyScreen();
      });
    });

    this.lobbyScreen.querySelector('#btn-lobby-start')?.addEventListener('click', () => {
      soundEngine.unlock();
      soundEngine.playClick();
      this.cb.onHostProceedMenuFromLobby();
    });
  }

  private openCatSelectModal(): void {
    const cards = PLAYABLE_CATS.map(
      (cat) => `
        <button class="cat-option ${this.selectedCatId === cat.id ? 'selected' : ''}" data-cat-id="${cat.id}" type="button">
          <img src="${getSpriteDataUrl(cat.id)}" alt="${escapeHtml(cat.name)}" />
          <span>${escapeHtml(cat.name)}</span>
        </button>
      `,
    ).join('');

    this.modalBackdrop.innerHTML = `
      <div class="modal-box">
        <div class="modal-head">
          <h3>🐱 クルー猫をえらぶ（全12種）</h3>
          <button class="btn btn-soft" id="modal-close" type="button" style="padding:5px 12px;font-size:12px;">✕ とじる</button>
        </div>
        <div class="cat-grid">${cards}</div>
      </div>
    `;
    this.modalBackdrop.classList.remove('hidden');

    this.modalBackdrop.querySelector('#modal-close')?.addEventListener('click', () => {
      soundEngine.playClick();
      this.closeModal();
    });

    this.modalBackdrop.querySelectorAll<HTMLButtonElement>('[data-cat-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        soundEngine.unlock();
        soundEngine.playCatMeow();
        const id = btn.dataset.catId!;
        this.selectedCatId = id;
        this.cb.onSelectCat(id);
        this.closeModal();
      });
    });
  }

  private openHowToPlayModal(): void {
    this.modalBackdrop.innerHTML = `
      <div class="modal-box">
        <div class="modal-head">
          <h3>❓ まめなバーガーの遊び方</h3>
          <button class="btn btn-soft" id="modal-close" type="button" style="padding:5px 12px;font-size:12px;">✕ とじる</button>
        </div>
        <div class="howto-grid">
          <div class="howto-step">
            <strong>① 注文口・レジで注文を受けよう</strong>
            お客さん猫が白いレジ前に並んだら近づいてアクション！注文カードと受渡口のトレイが出るよ♪
          </div>
          <div class="howto-step">
            <strong>② 厨房でアツアツ調理</strong>
            ❄️れいぞうこ→🍟ポテト/あげ、🔥肉（グリル）→🍔作り台、🥤のみもの・🍦アイスを準備しよう！店長もパティを焼くよ♪
          </div>
          <div class="howto-step">
            <strong>③ 受渡口（Neko Café）で合流＆お届け</strong>
            できた品は右側の受渡口トレイへのせよう！揃ったら持って客席や受渡待ちのお客さんへお届け♪
          </div>
          <div class="howto-step">
            <strong>④ 片付け＆ほのぼの見守り</strong>
            食後のトレイは♻️返却口へ！待たせても猫は怒らず寝たり遊んだりするよ。優しく声をかけてね♪（3〜4人時はレジ会計＆🚗ドライブスルーも追加！）
          </div>
        </div>
        <div style="display:flex;justify-content:center;">
          <button class="btn btn-primary" id="howto-ok" type="button">🐾 OK！わかったにゃ</button>
        </div>
      </div>
    `;
    this.modalBackdrop.classList.remove('hidden');

    const close = () => {
      soundEngine.playClick();
      this.closeModal();
    };
    this.modalBackdrop.querySelector('#modal-close')?.addEventListener('click', close);
    this.modalBackdrop.querySelector('#howto-ok')?.addEventListener('click', close);
  }

  private openRankingModal(): void {
    const records = getRankings(this.rankingTab);
    const tabs = (['easy', 'normal', 'hard'] as DifficultyId[])
      .map(
        (id) => `
          <button class="ranking-tab ${this.rankingTab === id ? 'active' : ''}" data-rtab="${id}" type="button">
            ${DIFFICULTY_CONFIGS[id].label}
          </button>`,
      )
      .join('');

    const medals = ['🥇', '🥈', '🥉', '4位', '5位'];
    const listHtml =
      records.length === 0
        ? `<div class="ranking-empty">まだ営業記録がないにゃ♪ ランチタイムに挑戦してみよう！</div>`
        : records
            .map(
              (r, i) => `
                <div class="ranking-row">
                  <span>${medals[i] ?? `${i + 1}位`}</span>
                  <span style="color:var(--burger-red);">¥${r.salesYen.toLocaleString()}</span>
                  <span>ランク${r.rank}</span>
                  <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(r.titleBadge)}</span>
                  <span>${r.playerCount}人</span>
                  <span style="color:var(--ink-soft);">${escapeHtml(r.dateLabel)}</span>
                </div>`,
            )
            .join('');

    const resetArea = this.rankingConfirmReset
      ? `<div style="display:flex;align-items:center;gap:6px;">
           <span style="font-size:11.5px;font-weight:900;color:#b91c1c;">この難易度の記録を消しますか？</span>
           <button class="btn btn-danger" id="btn-rank-reset-yes" type="button" style="padding:4px 10px;font-size:11.5px;">消去する</button>
           <button class="btn btn-soft" id="btn-rank-reset-no" type="button" style="padding:4px 10px;font-size:11.5px;">やめる</button>
         </div>`
      : `<button class="btn btn-soft" id="btn-rank-reset" type="button" style="padding:5px 10px;font-size:11.5px;">🗑️ 記録をリセット</button>`;

    this.modalBackdrop.innerHTML = `
      <div class="modal-box">
        <div class="modal-head">
          <h3>🏆 最高売上ランキング（TOP 5）</h3>
          <button class="btn btn-soft" id="modal-close" type="button" style="padding:5px 12px;font-size:12px;">✕ とじる</button>
        </div>
        <div class="ranking-tabs">${tabs}</div>
        <div class="ranking-list">${listHtml}</div>
        <div style="display:flex;justify-content:flex-end;">${resetArea}</div>
      </div>
    `;
    this.modalBackdrop.classList.remove('hidden');

    this.modalBackdrop.querySelector('#modal-close')?.addEventListener('click', () => {
      soundEngine.playClick();
      this.closeModal();
    });
    this.modalBackdrop.querySelectorAll<HTMLButtonElement>('[data-rtab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        soundEngine.playClick();
        this.rankingTab = btn.dataset.rtab as DifficultyId;
        this.rankingConfirmReset = false;
        this.openRankingModal();
      });
    });
    this.modalBackdrop.querySelector('#btn-rank-reset')?.addEventListener('click', () => {
      soundEngine.playClick();
      this.rankingConfirmReset = true;
      this.openRankingModal();
    });
    this.modalBackdrop.querySelector('#btn-rank-reset-no')?.addEventListener('click', () => {
      soundEngine.playClick();
      this.rankingConfirmReset = false;
      this.openRankingModal();
    });
    this.modalBackdrop.querySelector('#btn-rank-reset-yes')?.addEventListener('click', () => {
      soundEngine.playClick();
      clearRankings(this.rankingTab);
      this.rankingConfirmReset = false;
      this.openRankingModal();
    });
  }

  private openPasscodeModal(statusMsg = '', isError = false, busy = false): void {
    const slotsHtml = [0, 1, 2]
      .map((i) => {
        const id = this.passcodeDraft[i];
        const emoji = id ? PASSCODE_ICONS.find((p) => p.id === id)?.emoji ?? '❓' : '';
        return `<div class="passcode-slot ${id ? 'filled' : ''}">${emoji}</div>`;
      })
      .join('');

    const keysHtml = PASSCODE_ICONS.map(
      (ic) => `
        <button class="passcode-key" data-pk="${ic.id}" type="button" ${busy ? 'disabled' : ''}>
          <span class="pk-emoji">${ic.emoji}</span>
          <span class="pk-lbl">${ic.label}</span>
        </button>`,
    ).join('');

    const ready = this.passcodeDraft.length === 3 && !busy;

    this.modalBackdrop.innerHTML = `
      <div class="modal-box">
        <div class="modal-head">
          <h3>🐾 あいことばで合流（アイコン3つ）</h3>
          <button class="btn btn-soft" id="modal-close" type="button" style="padding:5px 12px;font-size:12px;">✕ とじる</button>
        </div>
        <div style="display:flex;align-items:center;justify-content:center;gap:10px;flex-wrap:wrap;">
          <div class="passcode-slots">${slotsHtml}</div>
          <button class="btn btn-soft" id="pk-clear" type="button" style="padding:6px 10px;font-size:12px;" ${busy ? 'disabled' : ''}>↺ やりなおす</button>
          <button class="btn btn-secondary" id="pk-random" type="button" style="padding:6px 10px;font-size:12px;" ${busy ? 'disabled' : ''}>🎲 おまかせ</button>
        </div>
        <div class="passcode-grid">${keysHtml}</div>
        ${statusMsg ? `<div class="status-banner ${isError ? 'error' : ''}">${escapeHtml(statusMsg)}</div>` : ''}
        <div style="display:flex;justify-content:center;gap:10px;">
          <button class="btn btn-primary" id="pk-create" type="button" ${ready ? '' : 'disabled style="opacity:0.5;"'}>
            🏠 お部屋をつくる
          </button>
          <button class="btn btn-secondary" id="pk-join" type="button" ${ready ? '' : 'disabled style="opacity:0.5;"'}>
            🚪 お部屋に入る
          </button>
        </div>
      </div>
    `;
    this.modalBackdrop.classList.remove('hidden');

    this.modalBackdrop.querySelector('#modal-close')?.addEventListener('click', () => {
      soundEngine.playClick();
      this.closeModal();
    });

    this.modalBackdrop.querySelectorAll<HTMLButtonElement>('[data-pk]').forEach((btn) => {
      btn.addEventListener('click', () => {
        soundEngine.playClick();
        if (this.passcodeDraft.length < 3) {
          this.passcodeDraft.push(btn.dataset.pk!);
          this.openPasscodeModal();
        }
      });
    });

    this.modalBackdrop.querySelector('#pk-clear')?.addEventListener('click', () => {
      soundEngine.playClick();
      this.passcodeDraft = [];
      this.openPasscodeModal();
    });

    this.modalBackdrop.querySelector('#pk-random')?.addEventListener('click', () => {
      soundEngine.playClick();
      this.passcodeDraft = generateRandomPasscode();
      this.openPasscodeModal();
    });

    this.modalBackdrop.querySelector('#pk-create')?.addEventListener('click', async () => {
      if (this.passcodeDraft.length !== 3) return;
      soundEngine.unlock();
      soundEngine.playClick();
      this.openPasscodeModal('お部屋をひらいています…🐾', false, true);
      try {
        await this.cb.onCreateRoom([...this.passcodeDraft]);
        this.closeModal();
      } catch (err) {
        this.openPasscodeModal(err instanceof Error ? err.message : 'お部屋を作れませんでした。', true, false);
      }
    });

    this.modalBackdrop.querySelector('#pk-join')?.addEventListener('click', async () => {
      if (this.passcodeDraft.length !== 3) return;
      soundEngine.unlock();
      soundEngine.playClick();
      this.openPasscodeModal('お部屋をさがしています…🐾', false, true);
      try {
        await this.cb.onJoinRoom([...this.passcodeDraft]);
        this.closeModal();
      } catch (err) {
        this.openPasscodeModal(err instanceof Error ? err.message : 'お部屋が見つかりませんでした。', true, false);
      }
    });
  }

  private openExitConfirmModal(): void {
    this.modalBackdrop.innerHTML = `
      <div class="modal-box" style="max-width:380px;text-align:center;">
        <h3 style="margin:0;color:var(--burger-red);">🏠 タイトルへ戻りますか？</h3>
        <div style="font-size:12.5px;font-weight:800;color:var(--ink-soft);">
          いまの営業は途中終了になりますにゃ。
        </div>
        <div style="display:flex;justify-content:center;gap:10px;margin-top:4px;">
          <button class="btn btn-soft" id="exit-no" type="button">つづける</button>
          <button class="btn btn-danger" id="exit-yes" type="button">タイトルへ戻る</button>
        </div>
      </div>
    `;
    this.modalBackdrop.classList.remove('hidden');

    this.modalBackdrop.querySelector('#exit-no')?.addEventListener('click', () => {
      soundEngine.playClick();
      this.closeModal();
    });
    this.modalBackdrop.querySelector('#exit-yes')?.addEventListener('click', () => {
      soundEngine.playClick();
      this.closeModal();
      this.cb.onReturnToTitle();
    });
  }

  public showToastModal(message: string): void {
    this.modalBackdrop.innerHTML = `
      <div class="modal-box" style="max-width:420px;text-align:center;">
        <h3 style="margin:0;color:var(--burger-red);">🐾 お知らせ</h3>
        <div class="status-banner">${escapeHtml(message)}</div>
        <div style="display:flex;justify-content:center;">
          <button class="btn btn-primary" id="toast-ok" type="button">OK</button>
        </div>
      </div>
    `;
    this.modalBackdrop.classList.remove('hidden');
    this.modalBackdrop.querySelector('#toast-ok')?.addEventListener('click', () => {
      soundEngine.playClick();
      this.closeModal();
    });
  }

  public closeModal(): void {
    this.modalBackdrop.classList.add('hidden');
    this.modalBackdrop.innerHTML = '';
  }

  // ===== IN-GAME HUD UPDATES (ANTI-FLICKER DIFFING!) =====
  public updateHud(snapshot: GameSnapshot, localPlayerId: string): void {
    if (snapshot.phase !== 'playing') return;

    // 1. Top-center clock (11:00 -> 15:00) + remaining MM:SS + sales + served
    const elapsedRatio = Math.max(
      0,
      Math.min(1, (GAME_DURATION_SEC - snapshot.timeRemaining) / GAME_DURATION_SEC),
    );
    const totalLunchMinutes = 240; // 11:00 to 15:00
    const curMinutes = Math.floor(elapsedRatio * totalLunchMinutes);
    const hh = 11 + Math.floor(curMinutes / 60);
    const mm = curMinutes % 60;
    const remSec = Math.ceil(snapshot.timeRemaining);
    const remM = Math.floor(remSec / 60);
    const remS = remSec % 60;

    const regTag = snapshot.driveThruActive
      ? ' ｜ 💰レジ＆🚗DT'
      : snapshot.registerRuleActive
        ? ' ｜ 💰レジ担当中'
        : '';
    const statsText = `🕒 ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')} (${remM}:${String(remS).padStart(2, '0')}) ｜ ¥${snapshot.salesYen.toLocaleString()} ｜ 🍽️${snapshot.servedCount}${regTag}`;

    if (statsText !== this.lastStatsText) {
      this.lastStatsText = statsText;
      this.statsPill.textContent = statsText;
    }
    if (snapshot.lastOrderActive !== this.lastLastOrder) {
      this.lastLastOrder = snapshot.lastOrderActive;
      this.statsPill.classList.toggle('last-order', snapshot.lastOrderActive);
    }

    // 2. Wrap-safe ticker
    if (snapshot.tickerMessage !== this.lastTickerText) {
      this.lastTickerText = snapshot.tickerMessage;
      this.tickerEl.textContent = snapshot.tickerMessage;
    }

    // 3. Holding chip & emote cooldowns
    const localPlayer = snapshot.players.find((p) => p.id === localPlayerId);
    const holdText = this.formatHoldingLabel(localPlayer?.holding ?? null, snapshot.dailySpecialId);
    if (holdText !== this.lastHoldingText) {
      this.lastHoldingText = holdText;
      this.holdingChip.textContent = holdText;
    }

    const onCooldown = (localPlayer?.emoteCooldown ?? 0) > 0.05;
    this.emoteBtns.meow.classList.toggle('cooldown', onCooldown);
    this.emoteBtns.purr.classList.toggle('cooldown', onCooldown);
    this.emoteBtns.bow.classList.toggle('cooldown', onCooldown);

    // 4. Diffed Order Cards (STRICT ZERO-FLICKER DOM UPDATE!)
    this.updateOrderCardsDiffed(snapshot.orders);
  }

  private formatHoldingLabel(item: HoldableItem | null, specialId: DailySpecialId): string {
    if (!item) return '🐾 てぶら';
    switch (item.kind) {
      case 'raw_fries':
        return '❄️ 冷凍ポテト';
      case 'fries':
        return item.crispy ? '🍟 カリカリポテト' : '🍟 揚げたてポテト';
      case 'cooked_patty':
        return '🥩 焼きたてパティ';
      case 'burger':
        return `${BURGER_METAS[item.burgerType].icon} ${BURGER_METAS[item.burgerType].shortName}`;
      case 'drink': {
        const dm = getDrinkMeta(item.drinkType, item.specialId ?? specialId);
        return `${dm.icon} ${dm.shortName}`;
      }
      case 'completed_order':
        return `${item.serviceMode === 'drive_thru' ? '🚗' : item.serviceMode === 'takeout' ? '🛍️' : '🍱'} #${item.orderNo} ${item.serviceMode === 'drive_thru' ? 'DT窓口へ！' : 'お届け！'}`;
      case 'dirty_tray':
        return '🧹 使用済みトレイ';
    }
  }

  private clearOrderCards(): void {
    this.orderCardMap.clear();
    this.orderCardsList.replaceChildren();
    this.lastOverflowCount = 0;
    this.orderOverflowBadge.classList.add('hidden');
    this.orderOverflowBadge.textContent = '';
  }

  private getOrderBurgerLabel(burgerType: BurgerType): string {
    if (burgerType === 'cheese') return 'チーズバーガー';
    if (burgerType === 'teriyaki') return 'てりやき';
    return '島レモン';
  }

  private getOrderDrinkLabel(
    drinkType: NonNullable<OrderTicket['drinkType']>,
    specialId: DailySpecialId,
  ): string {
    if (drinkType === 'cola') return 'コーラ';
    if (drinkType === 'mikan') return 'みかん';
    if (specialId === 'vanilla_shake') return 'シェイク';
    if (specialId === 'lemon_shake') return 'レモンS';
    return 'みかんパイ';
  }

  private updateOrderCardsDiffed(orders: OrderTicket[]): void {
    const activeIds = new Set<string>();
    // Strictly show only the 2 oldest active orders; remaining orders show in compact "+N件" badge!
    const visibleOrders = orders.slice(0, 2);
    const overflowCount = Math.max(0, orders.length - 2);

    // Ensure cards appear in exact oldest-first DOM order without recreating existing nodes
    for (let idx = 0; idx < visibleOrders.length; idx++) {
      const o = visibleOrders[idx];
      activeIds.add(o.id);
      let ref = this.orderCardMap.get(o.id);

      if (!ref) {
        const el = document.createElement('div');
        el.className = 'order-card';

        const top = document.createElement('div');
        top.className = 'order-card-top';
        const noEl = document.createElement('span');
        const seatTag = document.createElement('span');
        seatTag.className = 'order-seat-tag';
        top.append(noEl, seatTag);

        const itemsRow = document.createElement('div');
        itemsRow.className = 'order-items-line';

        const track = document.createElement('div');
        track.className = 'order-progress-track';
        const fill = document.createElement('div');
        fill.className = 'order-progress-fill';
        track.appendChild(fill);

        el.append(top, itemsRow, track);
        this.orderCardsList.appendChild(el);

        ref = {
          el,
          seatTag,
          noEl,
          itemsRow,
          progressFill: fill,
          sig: '',
          pct: -1,
        };
        this.orderCardMap.set(o.id, ref);
      } else {
        // Keep oldest-first order cleanly without moving if already in right position
        const currentAtIdx = this.orderCardsList.children[idx];
        if (currentAtIdx !== ref.el) {
          this.orderCardsList.insertBefore(ref.el, currentAtIdx ?? null);
        }
      }

      const totalParts =
        (o.burgerType ? 1 : 0) + (o.needsFries ? 1 : 0) + (o.drinkType ? 1 : 0);
      const doneParts =
        (o.burgerType && o.burgerDone ? 1 : 0) +
        (o.needsFries && o.friesDone ? 1 : 0) +
        (o.drinkType && o.drinkDone ? 1 : 0);
      const pct = totalParts > 0 ? Math.round((doneParts / totalParts) * 100) : 100;
      const isReady = doneParts >= totalParts;

      const sig = `${o.orderNo}|${o.seatLabel}|${o.serviceMode}|${o.burgerType ?? ''}:${o.burgerDone ? 1 : 0}|${o.needsFries ? 1 : 0}:${o.friesDone ? 1 : 0}|${o.drinkType ?? ''}:${o.drinkDone ? 1 : 0}|${o.specialId}|${isReady ? 1 : 0}`;

      if (ref.sig !== sig) {
        ref.sig = sig;
        ref.noEl.textContent = `#${o.orderNo}`;
        ref.seatTag.textContent =
          o.serviceMode === 'drive_thru'
            ? '🚗 DT'
            : o.serviceMode === 'takeout'
              ? `🛍️${o.seatLabel}`
              : o.seatLabel;
        ref.seatTag.classList.toggle('takeout', o.serviceMode === 'takeout');
        ref.seatTag.classList.toggle('drive-thru', o.serviceMode === 'drive_thru');
        ref.el.classList.toggle('drive-thru', o.serviceMode === 'drive_thru');
        ref.el.classList.toggle('ready', isReady);

        // Build icon + short item name chips ONLY when completion state actually changed
        const chips: HTMLElement[] = [];
        const makeChip = (icon: string, label: string, done: boolean): HTMLElement => {
          const c = document.createElement('span');
          c.className = `order-item-chip${done ? ' done' : ''}`;
          c.textContent = `${done ? '✓' : icon} ${label}`;
          return c;
        };

        if (o.burgerType) {
          chips.push(
            makeChip(
              BURGER_METAS[o.burgerType].icon,
              this.getOrderBurgerLabel(o.burgerType),
              o.burgerDone,
            ),
          );
        }
        if (o.needsFries) {
          chips.push(makeChip('🍟', 'ポテト', o.friesDone));
        }
        if (o.drinkType) {
          chips.push(
            makeChip(
              getDrinkMeta(o.drinkType, o.specialId).icon,
              this.getOrderDrinkLabel(o.drinkType, o.specialId),
              o.drinkDone,
            ),
          );
        }
        ref.itemsRow.replaceChildren(...chips);
      }

      if (ref.pct !== pct) {
        ref.pct = pct;
        ref.progressFill.style.width = `${pct}%`;
      }
    }

    // Remove finished or shifted-out orders cleanly
    for (const [id, ref] of [...this.orderCardMap.entries()]) {
      if (!activeIds.has(id)) {
        ref.el.remove();
        this.orderCardMap.delete(id);
      }
    }

    // Diffed overflow badge ("他 +◯件") for 3rd+ orders
    if (overflowCount !== this.lastOverflowCount) {
      this.lastOverflowCount = overflowCount;
      if (overflowCount > 0) {
        this.orderOverflowBadge.textContent = `他 +${overflowCount}件`;
        this.orderOverflowBadge.classList.remove('hidden');
      } else {
        this.orderOverflowBadge.classList.add('hidden');
      }
    }
  }

  // ===== 3-4P SMILE REGISTER 2-CHOICE MODAL =====
  public setRegisterPrompt(prompt: RegisterPrompt | null): void {
    this.activeRegisterPrompt = prompt;
    if (!prompt) {
      this.registerModal.classList.add('hidden');
      this.registerModal.innerHTML = '';
      return;
    }

    this.registerModal.innerHTML = `
      <div class="register-top">
        <img class="register-avatar" src="${getSpriteDataUrl(prompt.customerCatId)}" alt="${escapeHtml(prompt.customerName)}" />
        <div class="register-bubble-wrap">
          <div class="register-meta">
            <span>💰 スマイルレジ会計：${escapeHtml(prompt.customerName)}（${escapeHtml(prompt.orderSummary)}）</span>
            <button class="btn btn-soft" id="reg-cancel" type="button" style="padding:2px 8px;font-size:11px;">✕</button>
          </div>
          <div class="register-line">「${escapeHtml(prompt.line)}」</div>
          ${
            prompt.feedback
              ? `<div class="register-feedback">🐾 ${escapeHtml(prompt.feedback)}</div>`
              : ''
          }
        </div>
      </div>
      <div class="register-choices">
        <button class="btn btn-primary register-choice-btn" id="reg-normal" type="button">
          💴 700円（通常）
        </button>
        <button class="btn btn-secondary register-choice-btn" id="reg-coupon" type="button">
          🎫 500円（クーポン割）
        </button>
      </div>
    `;
    this.registerModal.classList.remove('hidden');

    this.registerModal.querySelector('#reg-normal')?.addEventListener('click', () => {
      if (!this.activeRegisterPrompt) return;
      soundEngine.playClick();
      this.cb.onSubmitRegisterAnswer(this.activeRegisterPrompt.customerId, false);
    });
    this.registerModal.querySelector('#reg-coupon')?.addEventListener('click', () => {
      if (!this.activeRegisterPrompt) return;
      soundEngine.playClick();
      this.cb.onSubmitRegisterAnswer(this.activeRegisterPrompt.customerId, true);
    });
    this.registerModal.querySelector('#reg-cancel')?.addEventListener('click', () => {
      if (!this.activeRegisterPrompt) return;
      soundEngine.playClick();
      this.cb.onCancelRegisterPrompt(this.activeRegisterPrompt.customerId);
    });
  }

  // ===== 1-SCREEN RESULT + MULTIPLAYER 2-PAGE STAFF AWARDS =====
  private renderResultScreen(): void {
    const r = this.resultData;
    if (!r) return;

    const tabsHtml = r.isMultiplayer
      ? `
        <div class="result-tabs">
          <button class="result-tab-btn" id="res-prev" type="button">◀</button>
          <button class="result-tab-btn ${this.resultPage === 0 ? 'active' : ''}" id="res-tab-0" type="button">📊 総合リザルト</button>
          <button class="result-tab-btn ${this.resultPage === 1 ? 'active' : ''}" id="res-tab-1" type="button">🏆 スタッフ表彰</button>
          <button class="result-tab-btn" id="res-next" type="button">▶</button>
        </div>`
      : '';

    const canHostControl = !r.isMultiplayer || this.isHost;

    let bodyHtml = '';
    if (this.resultPage === 0 || !r.isMultiplayer) {
      const actionsHtml = r.isMultiplayer
        ? canHostControl
          ? `<button class="btn btn-primary" id="res-lobby" type="button">🐾 ロビーへ戻る</button>
             <button class="btn btn-soft" id="res-title" type="button">🏠 タイトルへ</button>`
          : `<span style="font-size:12px;font-weight:800;color:var(--ink-soft);">ホストの操作を待ってるにゃ♪</span>
             <button class="btn btn-soft" id="res-title" type="button">🏠 タイトルへ</button>`
        : `<button class="btn btn-primary" id="res-again" type="button">🔁 もういちど営業する</button>
           <button class="btn btn-soft" id="res-title" type="button">🏠 タイトルへ</button>`;

      bodyHtml = `
        <div class="result-page-1">
          <div class="result-chef-col">
            <img class="result-chef-img" src="${getSpriteDataUrl('chef')}" alt="店長ねこ" />
            <div class="result-chef-bubble">「${escapeHtml(r.chefComment)}」</div>
          </div>
          <div class="result-info-col">
            <div class="result-rank-row">
              <div class="rank-emblem rank-${r.rank}">${r.rank}</div>
              <div>
                <div class="result-title-badge">🏅 ${escapeHtml(r.titleBadge)}</div>
                <div class="result-title-reason">${escapeHtml(r.titleReason)}</div>
              </div>
            </div>
            <div class="result-record-line">
              <span>🍽️ 提供 ${r.servedCount}件</span>
              <span>💰 会計 ${r.checkoutCount}組</span>
              <span style="color:var(--burger-red);">売上 ¥${r.salesYen.toLocaleString()}</span>
              ${r.isNewRecord ? `<span class="new-record-pill">🎉 NEW RECORD!</span>` : ''}
              <span style="color:var(--ink-soft);">スコア ${r.score.toLocaleString()}</span>
            </div>
            <div class="result-actions">${actionsHtml}</div>
          </div>
        </div>
      `;
    } else {
      const awardCards = r.awards
        .map(
          (a) => `
            <div class="award-card">
              <img class="award-cat-img" src="${getSpriteDataUrl(a.winnerCatId)}" alt="${escapeHtml(a.winnerName)}" />
              <div class="award-meta">
                <div class="award-title">${a.icon} ${escapeHtml(a.title)}</div>
                <div class="award-winner-row">
                  <span class="award-slot-pill" style="background:${a.winnerColor};color:${a.winnerSlot === 2 ? '#1f160a' : '#fff'};">${escapeHtml(a.winnerName)}</span>
                  <span>${a.count}${a.unit}</span>
                </div>
              </div>
            </div>`,
        )
        .join('');

      bodyHtml = `
        <div style="display:flex;flex-direction:column;gap:8px;">
          <div class="awards-grid">${awardCards}</div>
          <div class="result-actions" style="justify-content:flex-end;">
            ${
              canHostControl
                ? `<button class="btn btn-primary" id="res-lobby" type="button">🐾 ロビーへ戻る</button>`
                : ''
            }
            <button class="btn btn-soft" id="res-title" type="button">🏠 タイトルへ</button>
          </div>
        </div>
      `;
    }

    this.resultScreen.innerHTML = `
      ${tabsHtml}
      <div class="result-card">${bodyHtml}</div>
    `;

    this.resultScreen.querySelector('#res-tab-0')?.addEventListener('click', () => {
      soundEngine.playClick();
      this.resultPage = 0;
      this.renderResultScreen();
    });
    this.resultScreen.querySelector('#res-tab-1')?.addEventListener('click', () => {
      soundEngine.playClick();
      this.resultPage = 1;
      this.renderResultScreen();
    });
    const flipPage = () => {
      soundEngine.playClick();
      this.resultPage = this.resultPage === 0 ? 1 : 0;
      this.renderResultScreen();
    };
    this.resultScreen.querySelector('#res-prev')?.addEventListener('click', flipPage);
    this.resultScreen.querySelector('#res-next')?.addEventListener('click', flipPage);

    this.resultScreen.querySelector('#res-again')?.addEventListener('click', () => {
      soundEngine.playClick();
      this.cb.onPlayAgain();
    });
    this.resultScreen.querySelector('#res-lobby')?.addEventListener('click', () => {
      soundEngine.playClick();
      this.cb.onReturnToLobbyFromResult();
    });
    this.resultScreen.querySelector('#res-title')?.addEventListener('click', () => {
      soundEngine.playClick();
      this.cb.onReturnToTitle();
    });
  }
}
