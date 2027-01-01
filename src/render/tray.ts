/**
 * The tray: an unlimited supply of each category. Each cell shows a small
 * pile; dragging from it always produces a new item.
 */
import type { Place } from '../logic/placeValue.ts';
import type { Strings } from '../i18n/strings.ts';
import type { TrayPosition } from '../settings.ts';
import type { Pointers } from '../input/drag.ts';
import { Ghost } from '../input/drag.ts';
import type { Pt, Rect } from './layout.ts';
import { GAP, centre } from './layout.ts';
import { blit, dimsFor, spriteElement } from './sprites.ts';
import type { Sprite, SpriteFactory } from './sprites.ts';
import { reducedMotion } from './motion.ts';

export interface TrayEnv {
  pointers: Pointers;
  dragLayer: HTMLElement;
  sprites(): SpriteFactory;
  strings(): Strings;
  /** the sprite the item has on the mat (the ghost uses it so the drop is seamless) */
  matSprite(p: Place): Sprite;
  hover(p: Place, x: number, y: number): void;
  /** returns true if the mat took the item; (x, y) = sprite centre, client coords */
  drop(p: Place, x: number, y: number): boolean;
  /** pointer position when released, to decide whether it landed on the mat */
  endHover(): void;
}

export class Tray {
  readonly el: HTMLDivElement;
  private cells = new Map<Place, { el: HTMLDivElement; rect: Rect }>();

  private env: TrayEnv;

  constructor(env: TrayEnv) {
    this.env = env;
    this.el = document.createElement('div');
    this.el.className = 'tray';
    this.el.setAttribute('role', 'group');
  }

  setLayout(rect: Rect, places: Place[], position: TrayPosition): void {
    Object.assign(this.el.style, { left: `${rect.x}px`, top: `${rect.y}px`, width: `${rect.w}px`, height: `${rect.h}px` });
    this.el.textContent = '';
    this.el.setAttribute('aria-label', this.env.strings().aTray);
    this.cells.clear();
    const horizontal = position === 'bottom';
    const n = places.length;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    places.forEach((p, i) => {
      const cw = horizontal ? (rect.w - GAP * (n + 1)) / n : rect.w - GAP * 2;
      const ch = horizontal ? rect.h - GAP * 2 : (rect.h - GAP * (n + 1)) / n;
      const local: Rect = horizontal
        ? { x: GAP + i * (cw + GAP), y: GAP, w: cw, h: ch }
        : { x: GAP, y: GAP + i * (ch + GAP), w: cw, h: ch };
      const cell = document.createElement('div');
      cell.className = 'tray-cell';
      cell.setAttribute('role', 'button');
      cell.setAttribute('aria-label', this.env.strings().categoryNames[p]);
      Object.assign(cell.style, { left: `${local.x}px`, top: `${local.y}px`, width: `${local.w}px`, height: `${local.h}px` });
      cell.appendChild(this.drawPile(p, local.w, local.h, dpr));
      cell.addEventListener('pointerdown', (e) => this.start(e, p));
      this.el.appendChild(cell);
      this.cells.set(p, { el: cell, rect: { x: rect.x + local.x, y: rect.y + local.y, w: local.w, h: local.h } });
    });
  }

  /** Centre of a cell in client coordinates (where removed items fly back to). */
  home(p: Place): Pt | null {
    const c = this.cells.get(p);
    return c ? centre(c.rect) : null;
  }

  /** A small pile suggesting "there are always more". */
  private drawPile(p: Place, w: number, h: number, dpr: number): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
    c.style.width = `${w}px`;
    c.style.height = `${h}px`;
    const ctx = c.getContext('2d') as CanvasRenderingContext2D;
    ctx.scale(dpr, dpr);
    const f = this.env.sprites();
    const m = Math.min(w, h);
    if (p === 0) {
      const d = Math.min(m * 0.3, 40);
      const sp = f.get(0, dimsFor(0, d));
      for (const [dx, dy] of [
        [-0.55, 0.35],
        [0.55, 0.35],
        [0, -0.5],
      ])
        blit(ctx, sp, w / 2 + dx * d, h / 2 + dy * d);
    } else if (p === 1) {
      const pitch = Math.min((h * 0.82) / 10, (w * 0.8) / 5);
      const sp = f.get(1, dimsFor(1, pitch, 'v'));
      for (const dx of [-1.5, 0, 1.5]) blit(ctx, sp, w / 2 + dx * pitch, h / 2);
    } else if (p === 2) {
      const side = Math.min(h * 0.68, w * 0.62);
      const sp = f.get(2, dimsFor(2, side / 10));
      const o = side * 0.1;
      for (let k = 0; k < 3; k++) blit(ctx, sp, w / 2 + (k - 1) * o, h / 2 + (k - 1) * o);
    } else {
      const a = Math.min((h * 0.72) / 2, (w * 0.62) / Math.sqrt(3)) * 0.9;
      const sp = f.get(3, dimsFor(3, a));
      const o = a * 0.18;
      blit(ctx, sp, w / 2 - o, h / 2 - o * 0.6);
      blit(ctx, sp, w / 2 + o, h / 2 + o * 0.6);
    }
    return c;
  }

  private start(e: PointerEvent, p: Place): void {
    const sp = this.env.matSprite(p);
    if (!sp) return;
    const el = spriteElement(sp);
    const fw = sp.w + sp.m * 2;
    const fh = sp.h + sp.m * 2;
    const ghost = new Ghost(el, this.env.dragLayer, fw / 2, fh / 2);
    const ok = this.env.pointers.begin(e, {
      move: (x, y) => {
        ghost.moveTo(x, y);
        this.env.hover(p, x, y);
      },
      end: (x, y, cancelled) => {
        this.env.endHover();
        const tl = ghost.topLeft(x, y);
        if (!cancelled && this.env.drop(p, tl.x + fw / 2, tl.y + fh / 2)) {
          ghost.remove();
        } else {
          const h = this.home(p) ?? { x, y };
          ghost.flyAway(h.x, h.y, reducedMotion());
        }
      },
    });
    if (!ok) {
      ghost.remove();
      return;
    }
    e.preventDefault();
    ghost.moveTo(e.clientX, e.clientY);
    this.env.hover(p, e.clientX, e.clientY);
  }
}
