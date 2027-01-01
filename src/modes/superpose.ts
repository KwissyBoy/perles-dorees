/**
 * Activity 4 — card superposition: the separate cards of a number are
 * dragged onto a stack where they align on the right. Laid largest first,
 * they read as the number (1000 + 300 + 40 + 2 → 1342), every digit keeping
 * its place colour. Laid in another order, a larger card hides the smaller
 * ones — the material itself shows the error, nothing else does.
 */
import { cardLength, randomTarget, shuffledCards, superpose } from '../logic/activities.ts';
import { makeCard } from '../render/cards.ts';
import type { CheckMark } from '../render/feedback.ts';
import { GAP, cardMetrics, cardWidth, clamp, contains } from '../render/layout.ts';
import type { CardMetrics, Pt, Rect } from '../render/layout.ts';
import { reducedMotion } from '../render/motion.ts';
import { makeCheck, removeAll } from './common.ts';
import type { Mode, ModeContext } from './common.ts';

interface Piece {
  value: number;
  el: HTMLDivElement;
  home: Pt;
  pos: Pt;
}

export class Superpose implements Mode {
  readonly id = 'superpose' as const;
  readonly action = 'new' as const;
  private target = 0;
  private order: number[] = []; // shuffled card values, home order
  private stack: number[] = []; // values on the stack, bottom → top
  private success = false;
  private pieces = new Map<number, Piece>();
  private board: HTMLDivElement | null = null;
  private zone: HTMLDivElement | null = null;
  private outline: HTMLDivElement | null = null;
  private zoneRect: Rect = { x: 0, y: 0, w: 0, h: 0 };
  private check: CheckMark | null = null;
  private m: CardMetrics | null = null;
  private dragging = new Set<number>();
  /** remembered so "new number" can rebuild the board */
  private lastContent: Rect | null = null;

  private ctx: ModeContext;

  constructor(ctx: ModeContext) {
    this.ctx = ctx;
  }

  private ensureTarget(): void {
    if (!this.target || this.target > this.ctx.settings().maxNumber) this.newTarget();
  }

  private newTarget(): void {
    this.target = randomTarget(this.ctx.settings().maxNumber, this.ctx.rng, this.target);
    // a one-card number has nothing to superpose: draw again a few times
    for (let i = 0; i < 10 && this.ctx.settings().maxNumber > 10 && String(this.target).replace(/0/g, '').length < 2; i++) {
      this.target = randomTarget(this.ctx.settings().maxNumber, this.ctx.rng, this.target);
    }
    this.order = shuffledCards(this.target, this.ctx.rng);
    this.stack = [];
  }

  mount(): void {
    this.ensureTarget();
    this.board = document.createElement('div');
    this.board.className = 'board';
    this.zone = document.createElement('div');
    this.zone.className = 'stack-zone';
    this.check = makeCheck(this.ctx);
    this.board.appendChild(this.zone);
    this.ctx.stage.appendChild(this.board);
    this.ctx.stage.appendChild(this.check.el);
  }

  unmount(): void {
    removeAll(this.board, this.check?.el);
    this.board = null;
    this.zone = null;
    this.check = null;
    this.pieces.clear();
    this.dragging.clear();
    this.ctx.hintAction(false);
  }

  layout(content: Rect): void {
    if (!this.board || !this.zone || !this.check) return;
    this.lastContent = content;
    const m = cardMetrics(clamp(content.h * 0.19, 76, 132));
    this.m = m;
    const len = String(this.target).length;
    const zw = cardWidth(len, m) + GAP * 5;
    const zh = m.h + GAP * 5;
    this.zoneRect = {
      x: content.x + (content.w - zw) / 2,
      y: content.y + content.h * 0.64 - zh / 2,
      w: zw,
      h: zh,
    };
    Object.assign(this.zone.style, {
      left: `${this.zoneRect.x}px`,
      top: `${this.zoneRect.y}px`,
      width: `${zw}px`,
      height: `${zh}px`,
      borderRadius: `${m.h * 0.14}px`,
    });
    const size = Math.min(110, zh);
    this.check.place(this.zoneRect.x + zw + GAP * 3, this.zoneRect.y + (zh - size) / 2, size);
    this.build(content, m);
    this.refresh(false);
  }

  /** Creates the card elements at their home positions (shuffled order). */
  private build(content: Rect, m: CardMetrics): void {
    const board = this.board as HTMLDivElement;
    for (const p of this.pieces.values()) removeAll(p.el);
    this.pieces.clear();
    removeAll(this.outline);
    const largest = Math.max(...this.order);
    this.outline = document.createElement('div');
    this.outline.className = 'fuse-outline';
    Object.assign(this.outline.style, {
      width: `${cardWidth(cardLength(largest), m)}px`,
      height: `${m.h}px`,
      borderRadius: `${Math.max(4, m.h * 0.08)}px`,
    });
    board.appendChild(this.outline);
    const gap = m.cw * 1.1;
    const widths = this.order.map((v) => cardWidth(cardLength(v), m));
    const total = widths.reduce((a, b) => a + b, 0) + gap * (widths.length - 1);
    let x = content.x + (content.w - total) / 2;
    const y = content.y + content.h * 0.2 - m.h / 2;
    this.order.forEach((value, i) => {
      const el = makeCard(value, m, this.ctx.cardStyle());
      el.classList.add('piece');
      el.setAttribute('role', 'button');
      el.setAttribute('aria-label', String(value));
      const home = { x, y };
      x += widths[i] + gap;
      const piece: Piece = { value, el, home, pos: home };
      el.addEventListener('pointerdown', (e) => this.onDown(e, piece));
      board.appendChild(el);
      this.pieces.set(value, piece);
    });
  }

  private stackPos(value: number): Pt {
    const m = this.m as CardMetrics;
    const z = this.zoneRect;
    return { x: z.x + z.w - GAP * 2.5 - cardWidth(cardLength(value), m), y: z.y + (z.h - m.h) / 2 };
  }

  private moveTo(p: Piece, pos: Pt, animate: boolean, lift = false): void {
    p.pos = pos;
    p.el.classList.toggle('animate', animate && !reducedMotion());
    p.el.style.transform = `translate3d(${Math.round(pos.x)}px, ${Math.round(pos.y)}px, 0)${lift ? ' scale(1.05)' : ''}`;
  }

  /** Puts every piece where the state says, sets z-order, checks success. */
  private refresh(animate: boolean): void {
    for (const p of this.pieces.values()) {
      if (this.dragging.has(p.value)) continue;
      const i = this.stack.indexOf(p.value);
      p.el.classList.toggle('stacked', i >= 0);
      p.el.classList.toggle('base', i === 0);
      p.el.style.zIndex = i >= 0 ? String(10 + i) : '1';
      this.moveTo(p, i >= 0 ? this.stackPos(p.value) : p.home, animate);
    }
    if (this.outline) {
      const base = this.stackPos(Math.max(...this.order));
      this.outline.style.transform = `translate3d(${Math.round(base.x)}px, ${Math.round(base.y)}px, 0)`;
    }
    const ok = this.stack.length === this.order.length && superpose(this.stack) === this.target;
    const changed = ok !== this.success;
    this.success = ok;
    this.board?.classList.toggle('fused', ok);
    this.zone?.classList.toggle('success', ok);
    this.check?.set(ok);
    this.ctx.hintAction(ok);
    if (ok && changed && animate) this.ctx.chime.play();
  }

  private onDown(e: PointerEvent, p: Piece): void {
    if (this.dragging.has(p.value)) return;
    const ox = e.clientX - p.pos.x;
    const oy = e.clientY - p.pos.y;
    const ok = this.ctx.pointers.begin(e, {
      move: (x, y) => this.moveTo(p, { x: x - ox, y: y - oy }, false, true),
      end: (x, y, cancelled) => {
        this.dragging.delete(p.value);
        p.el.classList.remove('dragging');
        const m = this.m as CardMetrics;
        const cardRect = { x: x - ox, y: y - oy, w: cardWidth(cardLength(p.value), m), h: m.h };
        const overZone =
          contains(this.zoneRect, x, y, 30) ||
          contains(this.zoneRect, cardRect.x + cardRect.w / 2, cardRect.y + cardRect.h / 2, 20);
        this.stack = this.stack.filter((v) => v !== p.value);
        if (!cancelled && overZone) this.stack.push(p.value);
        this.refresh(true);
      },
    });
    if (!ok) return;
    e.preventDefault();
    this.dragging.add(p.value);
    p.el.classList.add('dragging');
    p.el.style.zIndex = '100';
    this.moveTo(p, p.pos, false, true);
  }

  doAction(): void {
    this.newTarget();
    this.success = false;
    this.ctx.hintAction(false);
    const content = this.lastContent;
    if (content) this.layout(content);
  }

  reset(): void {
    this.target = 0;
    this.stack = [];
    this.success = false;
  }
}
