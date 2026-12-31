import { BURGER_METAS, getDrinkMeta } from '../data/menus';
import type { GameSnapshot } from '../types/game';
import type { ThreeGameRenderer } from './three/threeGameRenderer';

interface OffscreenMarker {
  id: string;
  x: number;
  y: number;
  angle: number;
  icon: string;
  label: string;
  bgColor: string;
  borderColor: string;
  priority: number;
}

const EDGE_INSET = 34; // Section 1-2 exact inset margin

export class OverlayRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly container: HTMLElement;
  private width = 1;
  private height = 1;

  constructor(container: HTMLElement) {
    this.container = container;
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'overlay-canvas';
    const ctx = this.canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Failed to create 2D overlay canvas context');
    }
    this.ctx = ctx;
    this.container.appendChild(this.canvas);
    this.resize();
  }

  public resize(): void {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.width = w;
    this.height = h;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  public clear(): void {
    this.ctx.clearRect(0, 0, this.width, this.height);
  }

  public render(
    snapshot: GameSnapshot | null,
    three: ThreeGameRenderer,
    localPlayerId: string,
    touchUiActive: boolean,
  ): void {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);
    if (!snapshot || snapshot.phase !== 'playing') return;

    const markers: OffscreenMarker[] = [];
    const localPlayer = snapshot.players.find((p) => p.id === localPlayerId);

    // 1. Station progress bars, ready badges & pass-counter tags
    for (const s of snapshot.stations) {
      if (s.kind === 'pass_slot') {
        if (!s.orderId) continue;
        const order = snapshot.orders.find((o) => o.id === s.orderId);
        if (!order) continue;
        const complete = order.burgerDone && order.friesDone && order.drinkDone;
        const proj = three.projectToScreen(s.x, 1.55, s.z);
        if (proj.inView) {
          if (complete) {
            const passIcon =
              order.serviceMode === 'drive_thru'
                ? '🚗'
                : order.serviceMode === 'takeout'
                  ? '🛍️'
                  : '✨';
            this.drawPill(
              proj.x,
              proj.y,
              `${passIcon} #${order.orderNo} ${order.seatLabel}`,
              order.serviceMode === 'drive_thru' ? '#0284c7' : '#16a34a',
              '#ffffff',
              '#fef08a',
            );
          } else {
            const icons: string[] = [];
            if (order.burgerType && !order.burgerDone) icons.push(BURGER_METAS[order.burgerType].icon);
            if (order.needsFries && !order.friesDone) icons.push('🍟');
            if (order.drinkType && !order.drinkDone) {
              icons.push(getDrinkMeta(order.drinkType, order.specialId).icon);
            }
            this.drawPill(
              proj.x,
              proj.y,
              `#${order.orderNo} ${icons.join('')}`,
              'rgba(38, 30, 24, 0.84)',
              '#fff7e6',
              '#f59e0b',
            );
          }
        } else if (complete) {
          this.pushOffscreenMarker(markers, {
            id: `pass_${order.id}`,
            proj,
            icon:
              order.serviceMode === 'drive_thru'
                ? '🚗'
                : order.serviceMode === 'takeout'
                  ? '🛍️'
                  : '🍱',
            label: `#${order.orderNo}`,
            bgColor: order.serviceMode === 'drive_thru' ? '#0284c7' : '#16a34a',
            borderColor: '#fef08a',
            priority: 4,
            touchUiActive,
          });
        }
        continue;
      }

      if (s.status === 'cooking') {
        const proj = three.projectToScreen(s.x, 1.62, s.z);
        if (proj.inView) {
          this.drawProgressBar(proj.x, proj.y, s.progress, '#f59e0b');
        }
      } else if (s.status === 'ready' || s.status === 'overcooked_crispy') {
        const proj = three.projectToScreen(s.x, 1.68, s.z);
        let icon = '✨';
        let text = '完成！';
        if (s.kind === 'fryer') {
          icon = '🍟';
          text = s.status === 'overcooked_crispy' ? 'カリカリ♪' : '揚げたて！';
        } else if (s.kind === 'grill') {
          icon = '🥩';
          text = '焼けた！';
        } else if (s.kind === 'assembly' && s.burgerType) {
          icon = BURGER_METAS[s.burgerType].icon;
          text = `${BURGER_METAS[s.burgerType].shortName}OK`;
        } else if (s.kind === 'drink_cola' || s.kind === 'drink_mikan' || s.kind === 'drink_special') {
          const dt = s.kind === 'drink_cola' ? 'cola' : s.kind === 'drink_mikan' ? 'mikan' : 'special';
          const dm = getDrinkMeta(dt, snapshot.dailySpecialId);
          icon = dm.icon;
          text = `${dm.shortName}OK`;
        }
        if (proj.inView) {
          this.drawPill(
            proj.x,
            proj.y,
            `${icon} ${text}`,
            s.status === 'overcooked_crispy' ? '#ea580c' : '#eab308',
            '#1f140a',
            '#fffbeb',
          );
        } else {
          this.pushOffscreenMarker(markers, {
            id: `st_${s.id}`,
            proj,
            icon,
            label: '完成',
            bgColor: '#eab308',
            borderColor: '#fffbeb',
            priority: 2,
            touchUiActive,
          });
        }
      }
    }

    // 2. Dirty seats
    for (const seat of snapshot.seats) {
      if (!seat.dirty) continue;
      const proj = three.projectToScreen(seat.tableX, 1.35, seat.tableZ);
      if (proj.inView) {
        this.drawPill(proj.x, proj.y, `🧹 ${seat.label} 片付け`, '#0284c7', '#ffffff', '#bae6fd');
      } else {
        this.pushOffscreenMarker(markers, {
          id: `dirty_${seat.id}`,
          proj,
          icon: '🧹',
          label: seat.label,
          bgColor: '#0284c7',
          borderColor: '#bae6fd',
          priority: 2,
          touchUiActive,
        });
      }
    }

    // 3. Customers (bubbles & offscreen task markers)
    for (const c of snapshot.customers) {
      const pos = three.getEntityRenderPosition(c.id, c.x, c.z);
      const proj = three.projectToScreen(pos.x, 1.66, pos.z);

      const isDeliveryTarget =
        localPlayer?.holding?.kind === 'completed_order' &&
        localPlayer.holding.orderId === c.orderId &&
        c.phase === 'waiting_food';

      if (proj.inView) {
        if (c.mood === 'sleeping') {
          this.drawPill(proj.x, proj.y, '💤 Zzz…', '#6366f1', '#ffffff', '#e0e7ff');
        } else if (c.mood === 'playing') {
          this.drawPill(proj.x, proj.y, `♪ ${c.moodLine}`, '#ec4899', '#ffffff', '#fce7f3');
        } else if (c.phase === 'waiting_register' || c.phase === 'waiting_payment') {
          const isReg = snapshot.registerRuleActive;
          this.drawPill(
            proj.x,
            proj.y,
            isReg ? `💰 レジ${c.registerIndex + 1} 会計` : `📋 注文待ち`,
            isReg ? '#d97706' : '#ea580c',
            '#ffffff',
            '#fef08a',
          );
        } else if (isDeliveryTarget) {
          this.drawPill(
            proj.x,
            proj.y,
            `🎯 ${c.seatLabel} お届け！`,
            '#dc2626',
            '#ffffff',
            '#fef08a',
          );
        } else if (c.speech) {
          this.drawSpeechBubble(proj.x, proj.y, c.speech);
        } else if (c.phase === 'waiting_food') {
          const badge = c.serviceMode === 'takeout' ? `🛍️ ${c.seatLabel}` : `🍽️ ${c.seatLabel}`;
          this.drawPill(proj.x, proj.y, badge, 'rgba(42, 30, 22, 0.72)', '#fff8eb', '#fde68a');
        }
      } else {
        // Off-screen indicators for actionable customers
        if (isDeliveryTarget) {
          this.pushOffscreenMarker(markers, {
            id: `deliver_${c.id}`,
            proj,
            icon: c.serviceMode === 'takeout' ? '🛍️' : '🍽️',
            label: c.seatLabel,
            bgColor: '#dc2626',
            borderColor: '#fef08a',
            priority: 6,
            touchUiActive,
          });
        } else if (c.mood === 'sleeping' || c.mood === 'playing') {
          this.pushOffscreenMarker(markers, {
            id: `mood_${c.id}`,
            proj,
            icon: c.mood === 'sleeping' ? '💤' : '♪',
            label: c.seatLabel,
            bgColor: c.mood === 'sleeping' ? '#6366f1' : '#ec4899',
            borderColor: '#ffffff',
            priority: 3,
            touchUiActive,
          });
        } else if (c.phase === 'waiting_register') {
          const isReg = snapshot.registerRuleActive;
          this.pushOffscreenMarker(markers, {
            id: `reg_${c.id}`,
            proj,
            icon: isReg ? '💰' : '📋',
            label: `レジ${c.registerIndex + 1}`,
            bgColor: isReg ? '#d97706' : '#ea580c',
            borderColor: '#fef08a',
            priority: 5,
            touchUiActive,
          });
        }
      }
    }

    // 3b. Dynamic 3+ Player Drive-Thru Car & Window Indicator
    const dtCar = snapshot.driveThruCar;
    if (dtCar) {
      const dtPos = three.getDriveThruRenderPosition() ?? { x: dtCar.x, z: dtCar.z };
      const proj = three.projectToScreen(dtPos.x + 0.5, 2.05, dtPos.z);
      const isDtDeliveryTarget =
        dtCar.phase === 'waiting_food' &&
        localPlayer?.holding?.kind === 'completed_order' &&
        localPlayer.holding.orderId === dtCar.orderId;

      if (proj.inView) {
        if (isDtDeliveryTarget) {
          this.drawPill(proj.x, proj.y, '🎯 🚗 DT窓口へお渡し！', '#0284c7', '#ffffff', '#fef08a');
        } else if (dtCar.mood === 'playing') {
          this.drawPill(proj.x, proj.y, `♪ ${dtCar.moodLine}`, '#ec4899', '#ffffff', '#fce7f3');
        } else if (dtCar.speech) {
          this.drawSpeechBubble(proj.x, proj.y, dtCar.speech);
        } else if (dtCar.phase === 'waiting_food') {
          this.drawPill(proj.x, proj.y, '🚗 DT お渡し待ち', '#0284c7', '#ffffff', '#bae6fd');
        }
      } else if (dtCar.phase === 'waiting_food') {
        this.pushOffscreenMarker(markers, {
          id: 'drive_thru_car',
          proj,
          icon: '🚗',
          label: 'DT',
          bgColor: isDtDeliveryTarget ? '#dc2626' : '#0284c7',
          borderColor: '#fef08a',
          priority: isDtDeliveryTarget ? 7 : 5,
          touchUiActive,
        });
      }
    }

    // 4. Chef speech bubble
    if (snapshot.chef.speech) {
      const cp = three.getChefRenderPosition();
      const proj = three.projectToScreen(cp.x, 1.84, cp.z);
      if (proj.inView) {
        this.drawSpeechBubble(proj.x, proj.y, `👨‍🍳 ${snapshot.chef.speech}`);
      }
    }

    // 5. Player badges & emotes
    for (const p of snapshot.players) {
      if (!p.connected) continue;
      const pos = three.getEntityRenderPosition(p.id, p.x, p.z);
      const proj = three.projectToScreen(pos.x, 1.72, pos.z);
      if (!proj.inView) continue;

      if (snapshot.players.length > 1) {
        this.drawPlayerBadge(proj.x, proj.y, p.name, p.color);
      }

      if (p.emote) {
        const text =
          p.emote === 'meow' ? '🐾 にゃー♪' : p.emote === 'purr' ? '💛 ごろごろ' : '🙇 ぺこり';
        this.drawSpeechBubble(proj.x, proj.y - (snapshot.players.length > 1 ? 24 : 4), text);
      }
    }

    // 6. Resolve off-screen marker overlaps with repulsion & render
    this.repelMarkers(markers, touchUiActive);
    for (const m of markers) {
      this.drawOffscreenMarker(m);
    }
  }

  private pushOffscreenMarker(
    list: OffscreenMarker[],
    opts: {
      id: string;
      proj: { x: number; y: number; behind: boolean };
      icon: string;
      label: string;
      bgColor: string;
      borderColor: string;
      priority: number;
      touchUiActive: boolean;
    },
  ): void {
    const cx = this.width / 2;
    const cy = this.height / 2;
    let dx = opts.proj.x - cx;
    let dy = opts.proj.y - cy;
    if (opts.proj.behind) {
      dx = -dx;
      dy = -dy;
    }
    if (Math.abs(dx) < 0.001 && Math.abs(dy) < 0.001) {
      dy = -1;
    }
    const angle = Math.atan2(dy, dx);

    const minX = EDGE_INSET;
    const maxX = this.width - EDGE_INSET;
    const minY = Math.max(EDGE_INSET, 78); // Avoid top HUD / order cards
    const maxY = this.height - EDGE_INSET;

    const halfW = (maxX - minX) / 2;
    const halfH = (maxY - minY) / 2;
    const midX = (minX + maxX) / 2;
    const midY = (minY + maxY) / 2;

    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const tx = Math.abs(cos) > 1e-4 ? halfW / Math.abs(cos) : 1e9;
    const ty = Math.abs(sin) > 1e-4 ? halfH / Math.abs(sin) : 1e9;
    const scale = Math.min(tx, ty);

    let x = midX + cos * scale;
    let y = midY + sin * scale;

    // Avoid touch control corners (bottom-left joystick, bottom-right action & emotes)
    if (opts.touchUiActive) {
      if (x < 146 && y > this.height - 142) {
        y = this.height - 148;
      }
      if (x > this.width - 178 && y > this.height - 156) {
        y = this.height - 162;
      }
    }

    list.push({
      id: opts.id,
      x,
      y,
      angle,
      icon: opts.icon,
      label: opts.label,
      bgColor: opts.bgColor,
      borderColor: opts.borderColor,
      priority: opts.priority,
    });
  }

  private repelMarkers(markers: OffscreenMarker[], touchUiActive: boolean): void {
    if (markers.length <= 1) return;
    markers.sort((a, b) => b.priority - a.priority);
    const minDist = 48;
    const minX = EDGE_INSET;
    const maxX = this.width - EDGE_INSET;
    const minY = Math.max(EDGE_INSET, 78);
    const maxY = this.height - EDGE_INSET;

    for (let pass = 0; pass < 4; pass++) {
      for (let i = 0; i < markers.length; i++) {
        for (let j = i + 1; j < markers.length; j++) {
          const a = markers[i];
          const b = markers[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const d = Math.hypot(dx, dy);
          if (d < minDist) {
            const nx = d > 0.01 ? dx / d : 0;
            const ny = d > 0.01 ? dy / d : 1;
            const push = (minDist - d) * 0.55;
            a.x -= nx * push * 0.4;
            a.y -= ny * push * 0.4;
            b.x += nx * push * 0.6;
            b.y += ny * push * 0.6;
          }
        }
      }
      for (const m of markers) {
        m.x = Math.max(minX, Math.min(maxX, m.x));
        m.y = Math.max(minY, Math.min(maxY, m.y));
        if (touchUiActive) {
          if (m.x < 146 && m.y > this.height - 142) m.y = this.height - 148;
          if (m.x > this.width - 178 && m.y > this.height - 156) m.y = this.height - 162;
        }
      }
    }
  }

  private drawOffscreenMarker(m: OffscreenMarker): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(m.x, m.y);

    // Directional arrow pointing toward off-screen target
    ctx.save();
    ctx.rotate(m.angle);
    ctx.fillStyle = m.borderColor;
    ctx.beginPath();
    ctx.moveTo(27, 0);
    ctx.lineTo(16, -7);
    ctx.lineTo(16, 7);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Circular badge
    ctx.shadowColor = 'rgba(0, 0, 0, 0.28)';
    ctx.shadowBlur = 6;
    ctx.fillStyle = m.bgColor;
    ctx.beginPath();
    ctx.arc(0, 0, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.lineWidth = 2.5;
    ctx.strokeStyle = m.borderColor;
    ctx.stroke();

    // Icon
    ctx.font = '15px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(m.icon, 0, -1);

    // Seat / Lane micro-tag underneath
    if (m.label) {
      ctx.font = 'bold 10px "Hiragino Maru Gothic ProN", "Yu Gothic UI", sans-serif';
      const tw = ctx.measureText(m.label).width + 10;
      const bw = Math.max(26, tw);
      this.roundRect(ctx, -bw / 2, 14, bw, 14, 7);
      ctx.fillStyle = 'rgba(30, 22, 18, 0.88)';
      ctx.fill();
      ctx.fillStyle = '#fff9ec';
      ctx.fillText(m.label, 0, 21.5);
    }

    ctx.restore();
  }

  private drawPlayerBadge(x: number, y: number, label: string, color: string): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.font = 'bold 11px "Hiragino Maru Gothic ProN", "Yu Gothic UI", sans-serif';
    const w = Math.max(30, ctx.measureText(label).width + 12);
    this.roundRect(ctx, x - w / 2, y - 10, w, 18, 9);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.fillStyle = color === '#facc15' ? '#1f160a' : '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x, y - 0.5);
    ctx.restore();
  }

  private drawPill(
    x: number,
    y: number,
    text: string,
    bg: string,
    fg: string,
    border: string,
  ): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.font = 'bold 12px "Hiragino Maru Gothic ProN", "Yu Gothic UI", sans-serif';
    const w = ctx.measureText(text).width + 16;
    const h = 23;
    this.roundRect(ctx, x - w / 2, y - h / 2, w, h, 11.5);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = border;
    ctx.stroke();
    ctx.fillStyle = fg;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y + 0.5);
    ctx.restore();
  }

  private drawSpeechBubble(x: number, y: number, text: string): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.font = 'bold 12px "Hiragino Maru Gothic ProN", "Yu Gothic UI", sans-serif';
    const w = Math.min(200, ctx.measureText(text).width + 18);
    const h = 24;
    const rx = x - w / 2;
    const ry = y - h - 4;
    this.roundRect(ctx, rx, ry, w, h, 10);
    ctx.fillStyle = 'rgba(255, 252, 245, 0.95)';
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = '#d97706';
    ctx.stroke();

    // Pointer triangle
    ctx.beginPath();
    ctx.moveTo(x - 5, ry + h);
    ctx.lineTo(x + 5, ry + h);
    ctx.lineTo(x, ry + h + 6);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255, 252, 245, 0.95)';
    ctx.fill();

    ctx.fillStyle = '#3b2414';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, ry + h / 2 + 0.5, w - 12);
    ctx.restore();
  }

  private drawProgressBar(x: number, y: number, progress: number, color: string): void {
    const ctx = this.ctx;
    const w = 52;
    const h = 9;
    const p = Math.max(0, Math.min(1, progress));
    ctx.save();
    this.roundRect(ctx, x - w / 2, y - h / 2, w, h, 4.5);
    ctx.fillStyle = 'rgba(30, 22, 16, 0.78)';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#fff8eb';
    ctx.stroke();

    if (p > 0.02) {
      this.roundRect(ctx, x - w / 2 + 1.5, y - h / 2 + 1.5, (w - 3) * p, h - 3, 3);
      ctx.fillStyle = color;
      ctx.fill();
    }
    ctx.restore();
  }

  private roundRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
  ): void {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }
}
