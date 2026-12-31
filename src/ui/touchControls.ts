import type { ActionHint, EmoteType } from '../types/game';

export interface InputCallbacks {
  onAction: () => void;
  onEmote: (emote: EmoteType) => void;
  onCanvasTap: (clientX: number, clientY: number) => void;
  isVirtualLandscape: () => boolean;
  isPlaying: () => boolean;
}

const MAX_JOY_RADIUS = 44;

export class TouchControls {
  private readonly joyZone: HTMLElement;
  private readonly joyKnob: HTMLElement;
  private readonly actionBtn: HTMLButtonElement;
  private readonly actionIconEl: HTMLElement;
  private readonly actionLabelEl: HTMLElement;
  private readonly cb: InputCallbacks;

  private keysDown = new Set<string>();
  private joyPointerId: number | null = null;
  private joyOriginX = 0;
  private joyOriginY = 0;
  private joyVx = 0;
  private joyVz = 0;

  private touchDetected = false;
  private lastHintKey = '';

  constructor(opts: {
    joyZone: HTMLElement;
    joyKnob: HTMLElement;
    actionBtn: HTMLButtonElement;
    canvasHost: HTMLElement;
    callbacks: InputCallbacks;
  }) {
    this.joyZone = opts.joyZone;
    this.joyKnob = opts.joyKnob;
    this.actionBtn = opts.actionBtn;
    this.actionIconEl = opts.actionBtn.querySelector('.action-icon') as HTMLElement;
    this.actionLabelEl = opts.actionBtn.querySelector('.action-label') as HTMLElement;
    this.cb = opts.callbacks;

    this.touchDetected =
      'ontouchstart' in window ||
      navigator.maxTouchPoints > 0 ||
      window.matchMedia('(pointer: coarse)').matches;

    this.syncTouchVisibility();
    this.bindJoystick();
    this.bindActionButton();
    this.bindKeyboard();
    this.bindCanvasTap(opts.canvasHost);
  }

  public isTouchUiActive(): boolean {
    return this.touchDetected;
  }

  public enableTouchUi(): void {
    if (!this.touchDetected) {
      this.touchDetected = true;
      this.syncTouchVisibility();
    }
  }

  private syncTouchVisibility(): void {
    this.joyZone.classList.toggle('touch-visible', this.touchDetected);
  }

  public getMoveVector(): { vx: number; vz: number } {
    let kx = 0;
    let kz = 0;
    if (this.keysDown.has('KeyA') || this.keysDown.has('ArrowLeft')) kx -= 1;
    if (this.keysDown.has('KeyD') || this.keysDown.has('ArrowRight')) kx += 1;
    if (this.keysDown.has('KeyW') || this.keysDown.has('ArrowUp')) kz -= 1;
    if (this.keysDown.has('KeyS') || this.keysDown.has('ArrowDown')) kz += 1;

    if (kx !== 0 || kz !== 0) {
      const len = Math.hypot(kx, kz);
      return { vx: kx / len, vz: kz / len };
    }
    return { vx: this.joyVx, vz: this.joyVz };
  }

  public updateActionHint(hint: ActionHint): void {
    const key = `${hint.icon}|${hint.label}|${hint.active ? 1 : 0}`;
    if (key === this.lastHintKey) return;
    this.lastHintKey = key;

    this.actionIconEl.textContent = hint.icon;
    this.actionLabelEl.textContent = hint.label;
    this.actionBtn.classList.toggle('is-active', hint.active);
  }

  public resetMovement(): void {
    this.keysDown.clear();
    this.joyPointerId = null;
    this.joyVx = 0;
    this.joyVz = 0;
    this.joyKnob.style.transform = 'translate(-50%, -50%)';
    this.joyZone.classList.remove('dragging');
  }

  private bindJoystick(): void {
    this.joyZone.addEventListener('pointerdown', (e) => {
      if (!this.cb.isPlaying()) return;
      e.preventDefault();
      e.stopPropagation();
      this.enableTouchUi();
      this.joyPointerId = e.pointerId;
      this.joyZone.setPointerCapture(e.pointerId);
      const rect = this.joyZone.getBoundingClientRect();
      this.joyOriginX = rect.left + rect.width / 2;
      this.joyOriginY = rect.top + rect.height / 2;
      this.joyZone.classList.add('dragging');
      this.updateJoystickFromClient(e.clientX, e.clientY);
    });

    this.joyZone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.joyPointerId) return;
      e.preventDefault();
      this.updateJoystickFromClient(e.clientX, e.clientY);
    });

    const endJoy = (e: PointerEvent) => {
      if (e.pointerId !== this.joyPointerId) return;
      this.joyPointerId = null;
      this.joyVx = 0;
      this.joyVz = 0;
      this.joyKnob.style.transform = 'translate(-50%, -50%)';
      this.joyZone.classList.remove('dragging');
    };

    this.joyZone.addEventListener('pointerup', endJoy);
    this.joyZone.addEventListener('pointercancel', endJoy);
  }

  private updateJoystickFromClient(clientX: number, clientY: number): void {
    const rawDx = clientX - this.joyOriginX;
    const rawDy = clientY - this.joyOriginY;

    // CRITICAL Section 1-4: 90-degree inverse correction when #app.virtual-landscape is rotated +90deg
    let dx: number;
    let dy: number;
    if (this.cb.isVirtualLandscape()) {
      dx = rawDy;
      dy = -rawDx;
    } else {
      dx = rawDx;
      dy = rawDy;
    }

    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(MAX_JOY_RADIUS, dist);
    const angle = Math.atan2(dy, dx);
    const kx = Math.cos(angle) * clamped;
    const ky = Math.sin(angle) * clamped;

    this.joyKnob.style.transform = `translate(calc(-50% + ${kx.toFixed(1)}px), calc(-50% + ${ky.toFixed(1)}px))`;

    if (clamped < 6) {
      this.joyVx = 0;
      this.joyVz = 0;
    } else {
      this.joyVx = kx / MAX_JOY_RADIUS;
      this.joyVz = ky / MAX_JOY_RADIUS;
    }
  }

  private bindActionButton(): void {
    this.actionBtn.addEventListener('pointerdown', (e) => {
      if (!this.cb.isPlaying()) return;
      e.preventDefault();
      e.stopPropagation();
      this.cb.onAction();
    });
  }

  private bindKeyboard(): void {
    window.addEventListener('keydown', (e) => {
      if (!this.cb.isPlaying()) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (
        e.code === 'ArrowUp' ||
        e.code === 'ArrowDown' ||
        e.code === 'ArrowLeft' ||
        e.code === 'ArrowRight' ||
        e.code === 'Space'
      ) {
        e.preventDefault();
      }

      if (e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyE') {
        if (!e.repeat) this.cb.onAction();
        return;
      }
      if (e.code === 'Digit1' && !e.repeat) {
        this.cb.onEmote('meow');
        return;
      }
      if (e.code === 'Digit2' && !e.repeat) {
        this.cb.onEmote('purr');
        return;
      }
      if (e.code === 'Digit3' && !e.repeat) {
        this.cb.onEmote('bow');
        return;
      }

      this.keysDown.add(e.code);
    });

    window.addEventListener('keyup', (e) => {
      this.keysDown.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.keysDown.clear();
    });
  }

  private bindCanvasTap(canvasHost: HTMLElement): void {
    let downX = 0;
    let downY = 0;
    let downAt = 0;

    canvasHost.addEventListener('pointerdown', (e) => {
      if (!this.cb.isPlaying()) return;
      if (e.pointerType === 'touch') {
        this.enableTouchUi();
      }
      downX = e.clientX;
      downY = e.clientY;
      downAt = performance.now();
    });

    canvasHost.addEventListener('pointerup', (e) => {
      if (!this.cb.isPlaying()) return;
      const dt = performance.now() - downAt;
      const move = Math.hypot(e.clientX - downX, e.clientY - downY);
      if (dt < 380 && move < 22) {
        this.cb.onCanvasTap(e.clientX, e.clientY);
      }
    });
  }
}
