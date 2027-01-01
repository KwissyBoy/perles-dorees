/**
 * The work mat: one column per place (thousands → units, left → right),
 * beads drawn from cached sprites on two canvases — a static layer redrawn
 * only when its content changes, and a dynamic layer for whatever is moving —
 * DOM only for column backgrounds, labels and the exchange buttons.
 *
 * The logical state is just `Counts`; visual items mirror it one to one
 * (items[p].length === counts[p] at all times) and only animate.
 */
import type { Counts, Place } from '../logic/placeValue.ts';
import { EMPTY, add, canAdd, remove } from '../logic/placeValue.ts';
import { breakDown, canBreakDown, canExchangeUp, exchangeUp } from '../logic/exchange.ts';
import type { Strings } from '../i18n/strings.ts';
import type { ColumnLabels } from '../settings.ts';
import type { Pointers } from '../input/drag.ts';
import { Ghost } from '../input/drag.ts';
import { columnAt, contains, matGeometry, slots } from './layout.ts';
import type { MatGeom, Pt, Rect } from './layout.ts';
import { blit, spriteElement } from './sprites.ts';
import type { Sprite, SpriteFactory } from './sprites.ts';
import { iconButton } from './icons.ts';
import { onTap } from './feedback.ts';
import { ease, now, reducedMotion, ticker } from './motion.ts';
import type { Ease } from './motion.ts';
import { placeColour } from './colour.ts';

interface Tween {
  tx?: number;
  ty?: number;
  ts?: number;
  ta?: number;
  dur: number;
  delay: number;
  ease: Ease;
  // filled when the tween starts
  start?: number;
  fx?: number;
  fy?: number;
  fs?: number;
  fa?: number;
}

interface Item {
  x: number;
  y: number;
  s: number;
  a: number;
  q: Tween[];
  /** start time of a success hop, 0 = none */
  hop: number;
  lifted: boolean;
  /** currently drawn on the dynamic layer */
  dyn?: boolean;
  /** effects only: removed when its tweens end */
  place?: Place;
}

export interface MatEnv {
  pointers: Pointers;
  dragLayer: HTMLElement;
  sprites(): SpriteFactory;
  strings(): Strings;
  labels(): ColumnLabels;
  /** where an item dragged off the mat flies back to (client coords), e.g. its tray cell */
  homeOf?(p: Place): Pt | null;
}

export interface MatOptions {
  interactive: boolean;
  /** 2 = room for an overflowing group of ten; 1 = standard form only (read mode) */
  bands: 1 | 2;
  header: number;
}

const HOP_MS = 460;

function tween(t: Partial<Tween> & { dur: number }): Tween {
  return { delay: 0, ease: ease.outCubic, ...t };
}

export class Mat {
  readonly el: HTMLDivElement;
  /** dynamic layer (on top, receives touches) */
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  /** static layer: items at rest */
  private staticCanvas: HTMLCanvasElement;
  private sctx: CanvasRenderingContext2D;
  /** columns whose static layer must be redrawn */
  private staticDirty = new Set<Place>([0, 1, 2, 3]);
  private dynDirty = false;
  /** area drawn on the dynamic layer last frame (cleared next frame) */
  private dynBox: Rect | null = null;
  private colEls = new Map<Place, HTMLDivElement>();
  private exBtns = new Map<Place, HTMLButtonElement>();
  private rect: Rect = { x: 0, y: 0, w: 0, h: 0 };
  private geom: MatGeom | null = null;
  private places: Place[] = [];
  private dpr = 1;
  private items: Record<Place, Item[]> = { 0: [], 1: [], 2: [], 3: [] };
  private effects: Item[] = [];
  private spriteCache = new Map<Place, Sprite>();
  private running = false;
  private settleWaiters: (() => void)[] = [];
  private moving = false;
  private _counts: Counts = EMPTY;

  /** Called after every change of the counts (never during a drag). */
  onChange: ((c: Counts) => void) | null = null;

  private env: MatEnv;
  private opts: MatOptions;

  constructor(env: MatEnv, opts: MatOptions) {
    this.env = env;
    this.opts = opts;
    this.el = document.createElement('div');
    this.el.className = 'mat';
    this.el.setAttribute('role', 'img');
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'mat-canvas';
    this.ctx = this.canvas.getContext('2d') as CanvasRenderingContext2D;
    this.staticCanvas = document.createElement('canvas');
    this.staticCanvas.className = 'mat-canvas';
    this.sctx = this.staticCanvas.getContext('2d') as CanvasRenderingContext2D;
    if (opts.interactive) this.canvas.addEventListener('pointerdown', this.onPointerDown);
  }

  get counts(): Counts {
    return this._counts;
  }

  /** Highest column shown: its capacity is 9, nothing to exchange into. */
  get top(): Place {
    return this.places[0] ?? 3;
  }

  get bounds(): Rect {
    return this.rect;
  }

  contains(x: number, y: number, margin = 0): boolean {
    return contains(this.rect, x, y, margin);
  }

  // -------------------------------------------------------------------------
  // layout

  setLayout(rect: Rect, places: Place[], beadPref: number): void {
    this.rect = rect;
    this.places = places;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    Object.assign(this.el.style, {
      left: `${rect.x}px`,
      top: `${rect.y}px`,
      width: `${rect.w}px`,
      height: `${rect.h}px`,
    });
    this.dynBox = null;
    for (const c of [this.canvas, this.staticCanvas]) {
      c.width = Math.round(rect.w * this.dpr);
      c.height = Math.round(rect.h * this.dpr);
      c.style.width = `${rect.w}px`;
      c.style.height = `${rect.h}px`;
    }
    this.geom = matGeometry(rect.w, rect.h, places, beadPref, this.opts.bands, this.opts.header);
    this.refreshSprites();
    this.buildDom();
    // hidden columns lose their items (range was reduced)
    for (const p of [0, 1, 2, 3] as Place[]) {
      if (!places.includes(p) && this._counts[p]) this._counts = remove(this._counts, p, this._counts[p]);
    }
    this.snapAll();
    this.updateButtons();
    this.kick();
  }

  /** Re-creates sprites, e.g. after a bead colour change. */
  refreshSprites(): void {
    this.spriteCache.clear();
    if (!this.geom) return;
    for (const c of this.geom.columns) this.spriteCache.set(c.place, this.env.sprites().get(c.place, c.dims));
    this.kick();
  }

  spriteOf(p: Place): Sprite {
    return this.spriteCache.get(p) as Sprite;
  }

  private buildDom(): void {
    const g = this.geom as MatGeom;
    const s = this.env.strings();
    this.el.textContent = '';
    this.colEls.clear();
    this.exBtns.clear();
    this.el.setAttribute('aria-label', s.aMat);
    for (const c of g.columns) {
      const col = document.createElement('div');
      col.className = 'mat-col';
      col.dataset.place = String(c.place);
      Object.assign(col.style, { left: `${c.col.x}px`, width: `${c.col.w}px` });
      const label = document.createElement('div');
      label.className = 'mat-label';
      label.style.height = `${g.header}px`;
      if (this.env.labels() === 'words') {
        const w = document.createElement('span');
        w.className = 'word';
        w.textContent = s.placeWords[c.place];
        w.style.borderBottomColor = placeColour(c.place);
        label.appendChild(w);
      } else {
        const dot = document.createElement('span');
        dot.className = 'dot';
        dot.style.background = placeColour(c.place);
        dot.setAttribute('aria-label', s.placeWords[c.place]);
        label.appendChild(dot);
      }
      col.appendChild(label);
      this.el.appendChild(col);
      this.colEls.set(c.place, col);
    }
    this.el.appendChild(this.staticCanvas);
    this.el.appendChild(this.canvas);
    if (!this.opts.interactive) return;
    // exchange buttons sit on the boundary between column p and p + 1
    for (const c of g.columns) {
      if (c.place === this.top) continue;
      const b = iconButton('exchange', s.aExchangeUp, 'exchange-btn');
      const size = Math.min(64, g.header + 8);
      Object.assign(b.style, {
        left: `${c.col.x - size / 2}px`,
        top: `${(g.header - size) / 2}px`,
        width: `${size}px`,
        height: `${size}px`,
      });
      const place = c.place;
      onTap(b, () => this.exchange(place));
      this.el.appendChild(b);
      this.exBtns.set(place, b);
    }
  }

  // -------------------------------------------------------------------------
  // state

  /** Replaces the whole content. 'appear' fades the items in. */
  setCounts(c: Counts, how: 'snap' | 'appear' = 'snap'): void {
    this._counts = [c[0], c[1], c[2], c[3]];
    this.el.dataset.counts = this._counts.join(',');
    for (const p of [0, 1, 2, 3] as Place[]) this.items[p] = [];
    this.effects = [];
    this.snapAll();
    if (how === 'appear') {
      let k = 0;
      for (const p of this.places) {
        for (const it of this.items[p]) {
          it.a = 0;
          it.s = reducedMotion() ? 1 : 0.6;
          it.q = [tween({ ta: 1, ts: 1, dur: 260, delay: Math.min(k++, 24) * 22, ease: ease.outBack })];
        }
      }
    }
    this.updateButtons();
    this.kick();
  }

  /** Empties the mat (items fade away) and reports the change. */
  clear(): void {
    for (const p of [0, 1, 2, 3] as Place[]) {
      for (const it of this.items[p]) {
        it.place = p;
        it.lifted = false;
        it.q = [tween({ ta: 0, ts: reducedMotion() ? 1 : 0.7, dur: 220 })];
        this.effects.push(it);
      }
      this.items[p] = [];
    }
    this._counts = EMPTY;
    this.updateButtons();
    this.kick();
    this.emit();
  }

  private emit(): void {
    this.el.dataset.counts = this._counts.join(',');
    this.updateButtons();
    this.onChange?.(this._counts);
  }

  private snapAll(): void {
    if (!this.geom) return;
    for (const c of this.geom.columns) {
      const list = this.items[c.place];
      while (list.length < this._counts[c.place]) list.push(this.newItem(0, 0));
      list.length = this._counts[c.place];
      const pos = slots(c, list.length);
      list.forEach((it, i) => {
        it.x = pos[i].x;
        it.y = pos[i].y;
        it.s = 1;
        it.a = 1;
        it.q = [];
        it.hop = 0;
      });
    }
    this.effects = [];
  }

  private newItem(x: number, y: number): Item {
    return { x, y, s: 1, a: 1, q: [], hop: 0, lifted: false };
  }

  /** Moves every item of a column towards its slot (or retargets its flight). */
  private reflow(p: Place): void {
    const c = this.geom?.columns.find((k) => k.place === p);
    if (!c) return;
    const list = this.items[p];
    const pos = slots(c, list.length);
    list.forEach((it, i) => {
      const last = it.q[it.q.length - 1];
      if (last) {
        last.tx = pos[i].x;
        last.ty = pos[i].y;
      } else if (Math.abs(it.x - pos[i].x) > 0.5 || Math.abs(it.y - pos[i].y) > 0.5) {
        it.q.push(tween({ tx: pos[i].x, ty: pos[i].y, dur: reducedMotion() ? 1 : 260 }));
      }
    });
    this.kick(p);
  }

  private updateButtons(): void {
    for (const [p, b] of this.exBtns) {
      const free = this.items[p].filter((i) => !i.lifted).length;
      b.classList.toggle('show', canExchangeUp(this._counts, p, this.top) && free >= 10);
    }
  }

  // -------------------------------------------------------------------------
  // exchange

  /** Ten items of column p merge into one item of column p + 1. */
  exchange(p: Place): void {
    if (!canExchangeUp(this._counts, p, this.top)) return;
    const list = this.items[p];
    const take = list.filter((i) => !i.lifted).slice(0, 10);
    if (take.length < 10) return;
    this._counts = exchangeUp(this._counts, p, this.top);
    this.items[p] = list.filter((i) => take.indexOf(i) < 0);
    const next = (p + 1) as Place;
    const cx = take.reduce((s, i) => s + i.x, 0) / 10;
    const cy = take.reduce((s, i) => s + i.y, 0) / 10;
    const reduced = reducedMotion();
    take.forEach((it, k) => {
      it.place = p;
      it.hop = 0;
      it.q = reduced
        ? [tween({ ta: 0, dur: 260 })]
        : [
            tween({ tx: cx, ty: cy, ts: 0.75, dur: 340, delay: k * 12, ease: ease.inCubic }),
            tween({ ta: 0, ts: 0.4, dur: 120 }),
          ];
      this.effects.push(it);
    });
    const born = this.newItem(cx, cy);
    born.a = 0;
    born.s = reduced ? 1 : 0.4;
    born.q = reduced
      ? [tween({ ta: 1, dur: 260, delay: 140 })]
      : [tween({ ta: 1, ts: 1.12, dur: 200, delay: 420, ease: ease.outBack }), tween({ ts: 1, dur: 460, ease: ease.inOutCubic })];
    this.items[next].push(born);
    if (reduced) {
      // appear directly in its slot
      const c = this.geom?.columns.find((k) => k.place === next);
      if (c) {
        const pos = slots(c, this.items[next].length);
        born.x = pos[pos.length - 1].x;
        born.y = pos[pos.length - 1].y;
      }
    }
    this.reflow(p);
    this.reflow(next);
    this.emit();
  }

  /** One item of column p (already removed from the list) becomes ten in p − 1, from point (x, y). */
  private breakApart(p: Place, x: number, y: number): void {
    const lower = (p - 1) as Place;
    this._counts = breakDown(this._counts, p, this.top);
    const reduced = reducedMotion();
    const fx = this.newItem(x, y);
    fx.place = p;
    fx.q = [tween({ ta: 0, ts: reduced ? 1 : 1.15, dur: 240 })];
    this.effects.push(fx);
    const c = this.geom?.columns.find((k) => k.place === lower);
    const before = this.items[lower].length;
    const pos = c ? slots(c, before + 10) : [];
    for (let k = 0; k < 10; k++) {
      const it = this.newItem(x, y);
      it.a = 0;
      if (reduced) {
        const target = pos[before + k] ?? { x, y };
        it.x = target.x;
        it.y = target.y;
        it.q = [tween({ ta: 1, dur: 260, delay: 120 })];
      } else {
        it.s = 0.5;
        it.q = [tween({ ta: 1, ts: 1, dur: 160, delay: 140 + k * 30 }), tween({ dur: 400, ease: ease.inOutCubic })];
      }
      this.items[lower].push(it);
    }
    this.reflow(p);
    this.reflow(lower);
    this.emit();
  }

  // -------------------------------------------------------------------------
  // adding from the tray

  /** True if an item of place p can be dropped now. */
  canTake(p: Place): boolean {
    return this.places.includes(p) && canAdd(this._counts, p, this.top);
  }

  /**
   * Adds an item of place p whose sprite centre is at client (x, y); it then
   * glides to its own column (snapping). Returns false if the column is full.
   */
  addAt(p: Place, x: number, y: number): boolean {
    if (!this.canTake(p)) return false;
    this._counts = add(this._counts, p, 1, this.top);
    this.items[p].push(this.newItem(x - this.rect.x, y - this.rect.y));
    this.reflow(p);
    this.emit();
    return true;
  }

  /** Highlights the column a dragged item would go to. */
  showDrop(p: Place | null, kind: 'add' | 'break' = 'add'): void {
    for (const [place, el] of this.colEls) {
      el.classList.toggle('drop-add', kind === 'add' && place === p);
      el.classList.toggle('drop-break', kind === 'break' && place === p);
    }
  }

  // -------------------------------------------------------------------------
  // lifting items off the mat

  private hit(lx: number, ly: number): { p: Place; it: Item } | null {
    if (!this.geom) return null;
    const c = columnAt(this.geom, lx);
    if (!c) return null;
    const list = this.items[c.place];
    const { w, h } = c.dims;
    for (let i = list.length - 1; i >= 0; i--) {
      const it = list[i];
      if (it.lifted) continue;
      if (Math.abs(lx - it.x) <= w / 2 + 6 && Math.abs(ly - it.y) <= h / 2 + 6) return { p: c.place, it };
    }
    // forgiving: nearest item within reach of a small finger
    let best: Item | null = null;
    let bd = 40;
    for (const it of list) {
      if (it.lifted) continue;
      const d = Math.hypot(lx - it.x, ly - it.y) - Math.min(w, h) / 2;
      if (d < bd) {
        bd = d;
        best = it;
      }
    }
    return best ? { p: c.place, it: best } : null;
  }

  private onPointerDown = (e: PointerEvent): void => {
    const lx = e.clientX - this.rect.x;
    const ly = e.clientY - this.rect.y;
    const h = this.hit(lx, ly);
    if (!h) return;
    const { p, it } = h;
    const sp = this.spriteOf(p);
    const el = spriteElement(sp);
    const left = this.rect.x + it.x - sp.w / 2 - sp.m;
    const top = this.rect.y + it.y - sp.h / 2 - sp.m;
    const ghost = new Ghost(el, this.env.dragLayer, e.clientX - left, e.clientY - top);
    if (!this.env.pointers.begin(e, { move: (x, y) => this.dragMove(p, ghost, x, y), end: (x, y, c) => this.dragEnd(p, it, ghost, x, y, c) })) {
      ghost.remove();
      return;
    }
    e.preventDefault();
    it.lifted = true;
    it.q = [];
    it.hop = 0;
    ghost.moveTo(e.clientX, e.clientY);
    this.updateButtons();
    this.kick(p);
  };

  private dragMove(p: Place, ghost: Ghost, x: number, y: number): void {
    ghost.moveTo(x, y);
    if (!this.geom || !this.contains(x, y)) return this.showDrop(null);
    const c = columnAt(this.geom, x - this.rect.x);
    if (c && c.place === p - 1 && canBreakDown(this._counts, p, this.top)) this.showDrop(c.place, 'break');
    else this.showDrop(null);
  }

  private dragEnd(p: Place, it: Item, ghost: Ghost, x: number, y: number, cancelled: boolean): void {
    this.showDrop(null);
    const tl = ghost.topLeft(x, y);
    const sp = this.spriteOf(p);
    const gx = tl.x + sp.w / 2 + sp.m - this.rect.x; // ghost centre, mat-local
    const gy = tl.y + sp.h / 2 + sp.m - this.rect.y;
    const stillHere = this.items[p].indexOf(it) >= 0;
    if (!stillHere) {
      // the item went away meanwhile (range change, clear): nothing to drop
      ghost.remove();
      return;
    }
    const inside = this.contains(x, y);
    const c = inside && this.geom ? columnAt(this.geom, x - this.rect.x) : null;
    if (!cancelled && c && c.place === p - 1 && canBreakDown(this._counts, p, this.top)) {
      ghost.remove();
      this.items[p].splice(this.items[p].indexOf(it), 1);
      this.breakApart(p, gx, gy);
      return;
    }
    if (cancelled || inside) {
      // back to its place
      ghost.remove();
      it.lifted = false;
      it.x = gx;
      it.y = gy;
      this.reflow(p);
      this.updateButtons();
      return;
    }
    // dragged off the mat: the item goes back to the supply
    this.items[p].splice(this.items[p].indexOf(it), 1);
    this._counts = remove(this._counts, p);
    const home = this.env.homeOf?.(p);
    ghost.flyAway(home ? home.x : x, home ? home.y : y + 40, reducedMotion() || !home);
    this.reflow(p);
    this.emit();
  }

  /** Runs fn once no item is travelling (after an exchange or a drop has landed). */
  whenSettled(fn: () => void): void {
    if (!this.moving && !this.running) fn();
    else this.settleWaiters.push(fn);
  }

  // -------------------------------------------------------------------------
  // success

  setSuccess(on: boolean): void {
    this.el.classList.toggle('success', on);
    if (on) this.hop();
  }

  /** Short hop of every item (or a soft fade pulse with reduced motion). */
  hop(): void {
    const t = now();
    let k = 0;
    for (const p of this.places) for (const it of this.items[p]) if (!it.lifted) it.hop = t + Math.min(k++ * 14, 320);
    this.kick();
  }

  // -------------------------------------------------------------------------
  // drawing

  /** Schedules frames; marks one column (or all) for a static redraw. */
  private kick(p?: Place): void {
    if (p === undefined) for (const q of [0, 1, 2, 3] as Place[]) this.staticDirty.add(q);
    else this.staticDirty.add(p);
    if (this.running) return;
    this.running = true;
    ticker.add(this.frame);
  }

  private frame = (t: number): boolean => {
    const busy = this.draw(t);
    if (!busy) this.running = false;
    return busy;
  };

  /** Advances an item's tweens. Returns true while it is still animating. */
  private step(it: Item, t: number): boolean {
    while (it.q.length) {
      const tw = it.q[0];
      if (tw.start === undefined) {
        tw.start = t + tw.delay;
        tw.fx = it.x;
        tw.fy = it.y;
        tw.fs = it.s;
        tw.fa = it.a;
      }
      if (t < tw.start) return true;
      const k = Math.min(1, (t - tw.start) / Math.max(1, tw.dur));
      const e = tw.ease(k);
      if (tw.tx !== undefined) it.x = (tw.fx as number) + (tw.tx - (tw.fx as number)) * e;
      if (tw.ty !== undefined) it.y = (tw.fy as number) + (tw.ty - (tw.fy as number)) * e;
      if (tw.ts !== undefined) it.s = (tw.fs as number) + (tw.ts - (tw.fs as number)) * e;
      if (tw.ta !== undefined) it.a = Math.max(0, Math.min(1, (tw.fa as number) + (tw.ta - (tw.fa as number)) * e));
      if (k < 1) return true;
      it.q.shift();
      // the next tween starts from here, now
      if (it.q.length) it.q[0].start = undefined;
      if (it.q.length && it.q[0].delay) it.q[0].delay = 0;
    }
    return false;
  }

  private hopOffset(it: Item, sp: Sprite, t: number, reduced: boolean): { dy: number; a: number; active: boolean } {
    if (!it.hop) return { dy: 0, a: 1, active: false };
    const k = (t - it.hop) / HOP_MS;
    if (k >= 1) {
      it.hop = 0;
      return { dy: 0, a: 1, active: false };
    }
    if (k <= 0) return { dy: 0, a: 1, active: true };
    const wave = Math.sin(Math.PI * k);
    return reduced
      ? { dy: 0, a: 1 - 0.45 * wave, active: true }
      : { dy: -Math.min(14, sp.h * 0.25 + 4) * wave, a: 1, active: true };
  }

  private draw(t: number): boolean {
    let busy = false;
    const reduced = reducedMotion();
    const dynamic: [Item, Sprite, number, number][] = [];
    let moving = false;
    // 1. advance everything and sort items into the two layers
    for (const p of this.places) {
      const sp = this.spriteCache.get(p);
      if (!sp) continue;
      for (const it of this.items[p]) {
        if (it.lifted) {
          if (it.dyn) this.staticDirty.add(p);
          it.dyn = false;
          continue;
        }
        if (this.step(it, t)) busy = true;
        if (it.q.length) moving = true;
        const h = this.hopOffset(it, sp, t, reduced);
        if (h.active) busy = true;
        const dyn = it.q.length > 0 || h.active;
        if (dyn !== !!it.dyn) {
          it.dyn = dyn;
          this.staticDirty.add(p);
        }
        if (dyn) dynamic.push([it, sp, h.dy, h.a]);
      }
    }
    // 2. static layer: only the columns whose content changed
    if (this.staticDirty.size && this.geom) {
      const sctx = this.sctx;
      sctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      for (const c of this.geom.columns) {
        if (!this.staticDirty.has(c.place)) continue;
        sctx.clearRect(c.col.x, 0, c.col.w, this.rect.h);
        const sp = this.spriteCache.get(c.place);
        if (!sp) continue;
        for (const it of this.items[c.place]) if (!it.lifted && !it.dyn) blit(sctx, sp, it.x, it.y, it.s, it.a);
      }
      this.staticDirty.clear();
    }
    // 3. dynamic layer: moving items and effects, every frame while busy
    const ctx = this.ctx;
    if (dynamic.length || this.effects.length || this.dynDirty) {
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      const old = this.dynBox;
      if (old) ctx.clearRect(old.x, old.y, old.w, old.h);
      let box: Rect | null = null;
      const draw = (sp: Sprite, x: number, y: number, sc: number, a: number) => {
        blit(ctx, sp, x, y, sc, a);
        const hw = ((sp.w + sp.m * 2) * sc) / 2 + 2;
        const hh = ((sp.h + sp.m * 2) * sc) / 2 + 2;
        const r = { x: x - hw, y: y - hh, w: hw * 2, h: hh * 2 };
        if (!box) box = r;
        else {
          const x0 = Math.min(box.x, r.x);
          const y0 = Math.min(box.y, r.y);
          box = { x: x0, y: y0, w: Math.max(box.x + box.w, r.x + r.w) - x0, h: Math.max(box.y + box.h, r.y + r.h) - y0 };
        }
      };
      // settled-but-hopping first, travelling items above them
      for (const [it, sp, dy, a] of dynamic) if (!it.q.length) draw(sp, it.x, it.y + dy, it.s, it.a * a);
      for (const [it, sp] of dynamic) if (it.q.length) draw(sp, it.x, it.y, it.s, it.a);
      this.effects = this.effects.filter((it) => {
        const sp = this.spriteCache.get(it.place as Place);
        const alive = this.step(it, t);
        if (sp) draw(sp, it.x, it.y, it.s, it.a);
        return alive;
      });
      this.dynBox = box;
      // one more frame after the last mover, to clear the layer
      this.dynDirty = dynamic.length > 0 || this.effects.length > 0;
      if (this.dynDirty) busy = true;
    }
    this.moving = moving || this.effects.length > 0;
    if (!this.moving && this.settleWaiters.length) {
      const waiters = this.settleWaiters;
      this.settleWaiters = [];
      for (const fn of waiters) fn();
    }
    return busy;
  }
}
