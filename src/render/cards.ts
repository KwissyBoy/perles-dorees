/**
 * Place-value cards (DOM). Digits are numerals only, never words.
 * Montessori colours: units green, tens blue, hundreds red, thousands green.
 * Cards of one number have the same height and right padding, so stacking
 * them right-aligned lines up the digits exactly like the paper cards.
 */
import { cardLength } from '../logic/activities.ts';
import { placeOfCard } from '../logic/placeValue.ts';
import type { CardColours } from '../settings.ts';
import { cardMetrics, cardWidth } from './layout.ts';
import type { CardMetrics, Pt } from './layout.ts';
import { placeColour } from './colour.ts';
import { reducedMotion } from './motion.ts';

export interface CardStyle {
  mode: CardColours;
  /** used by the monochrome style */
  text: string;
  background: string;
}

function applyBox(el: HTMLElement, digits: number, m: CardMetrics): void {
  el.style.width = `${cardWidth(digits, m)}px`;
  el.style.height = `${m.h}px`;
  el.style.fontSize = `${m.f}px`;
  el.style.lineHeight = `${m.h}px`;
  el.style.paddingLeft = el.style.paddingRight = `${m.pad}px`;
  el.style.borderRadius = `${Math.max(4, m.h * 0.08)}px`;
}

function digitSpan(ch: string, colour: string, m: CardMetrics): HTMLSpanElement {
  const s = document.createElement('span');
  s.className = 'digit';
  s.textContent = ch;
  s.style.width = `${m.cw}px`;
  s.style.color = colour;
  return s;
}

function styleCard(el: HTMLElement, st: CardStyle): void {
  el.classList.toggle('mono', st.mode === 'monochrome');
  if (st.mode === 'monochrome') {
    el.style.background = st.background;
    el.style.setProperty('--edge', st.text);
  } else {
    el.style.background = '';
    el.style.removeProperty('--edge');
  }
}

/** One place-value card: 300 → "300", all digits in the hundreds colour. */
export function makeCard(value: number, m: CardMetrics, st: CardStyle): HTMLDivElement {
  const el = document.createElement('div');
  el.className = 'card';
  el.dataset.value = String(value);
  const place = placeOfCard(value);
  const colour = st.mode === 'monochrome' ? st.text : placeColour(place);
  for (const ch of String(value)) el.appendChild(digitSpan(ch, colour, m));
  applyBox(el, cardLength(value), m);
  styleCard(el, st);
  el.setAttribute('aria-hidden', 'true');
  return el;
}

/** A composed number card: each digit keeps the colour of its place. 0 → empty outline. */
export function makeComposedCard(n: number, m: CardMetrics, st: CardStyle): HTMLDivElement {
  const el = document.createElement('div');
  el.className = 'card composed';
  if (n <= 0) {
    el.classList.add('blank');
    applyBox(el, 1, m);
    styleCard(el, st);
    return el;
  }
  const s = String(n);
  s.split('').forEach((ch, i) => {
    const place = s.length - 1 - i;
    el.appendChild(digitSpan(ch, st.mode === 'monochrome' ? st.text : placeColour(place), m));
  });
  applyBox(el, s.length, m);
  styleCard(el, st);
  el.setAttribute('aria-label', s);
  return el;
}

export function setCardPos(el: HTMLElement, p: Pt): void {
  el.style.transform = `translate3d(${Math.round(p.x)}px, ${Math.round(p.y)}px, 0)`;
}

/**
 * A row of place-value cards that can be shown apart (1000 300 40 2) or slid
 * together into the composed number (1342). Used for the target in "build",
 * the answer in "read", and the total in free play.
 */
export class CardRow {
  readonly el: HTMLDivElement;
  private cards: HTMLDivElement[] = [];
  private outline: HTMLDivElement | null = null;
  private values: number[] = [];
  private merged = false;
  private m: CardMetrics | null = null;
  private baseM: CardMetrics | null = null;
  private rectW = 0;
  private rectH = 0;
  /** read mode: number of fixed place slots (thousands … units) instead of a centred group; 0 = off */
  slotted = 0;

  private style: () => CardStyle;

  constructor(style: () => CardStyle) {
    this.style = style;
    this.el = document.createElement('div');
    this.el.className = 'card-row';
  }

  private rectX = 0;
  private rectY = 0;

  setRect(x: number, y: number, w: number, h: number, m: CardMetrics): void {
    Object.assign(this.el.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` });
    this.rectX = x;
    this.rectY = y;
    this.rectW = w;
    this.rectH = h;
    this.baseM = m;
    this.render();
  }

  /** Width the row needs when apart, for metrics m. */
  private neededWidth(m: CardMetrics): number {
    const gap = m.cw * 0.7;
    const digits = this.slotted ? (this.slotted * (this.slotted + 1)) / 2 : this.values.reduce((a, v) => a + cardLength(v), 0);
    const n = this.slotted || this.values.length;
    return digits * m.cw + n * m.pad * 2 + gap * Math.max(0, n - 1);
  }

  /** Shrinks the cards until the row fits its width. */
  private fit(): void {
    if (!this.baseM) return;
    let m = this.baseM;
    for (let i = 0; i < 20 && this.neededWidth(m) > this.rectW && m.h > 30; i++) m = cardMetrics(m.h * 0.92);
    this.m = m;
  }

  /** Values high → low. */
  setValues(values: readonly number[]): void {
    this.values = [...values].sort((a, b) => b - a);
    this.merged = false;
    this.render();
  }

  getValues(): number[] {
    return [...this.values];
  }

  cardElements(): HTMLDivElement[] {
    return this.cards;
  }

  private render(): void {
    this.fit();
    const m = this.m;
    if (!m) return;
    this.el.textContent = '';
    if (this.slotted) {
      // faint dashed places where the cards go
      for (let p = 0; p < this.slotted; p++) {
        const slot = document.createElement('div');
        slot.className = 'card-slot';
        Object.assign(slot.style, {
          width: `${cardWidth(p + 1, m)}px`,
          height: `${m.h}px`,
          borderRadius: `${Math.max(4, m.h * 0.08)}px`,
        });
        setCardPos(slot, this.slotXY(p));
        this.el.appendChild(slot);
      }
    }
    this.cards = this.values.map((v) => {
      const c = makeCard(v, m, this.style());
      c.classList.add('in-row');
      this.el.appendChild(c);
      return c;
    });
    // one outline over the merged stack so it reads as a single card
    this.outline = document.createElement('div');
    this.outline.className = 'fuse-outline';
    this.outline.style.height = `${m.h}px`;
    this.outline.style.borderRadius = `${Math.max(4, m.h * 0.08)}px`;
    this.el.appendChild(this.outline);
    this.place(false);
  }

  /** Separate positions (by place slot when `slotted`, else a centred group). */
  private separatePositions(): Pt[] {
    const m = this.m as CardMetrics;
    const y = (this.rectH - m.h) / 2;
    const gap = m.cw * 0.7;
    if (this.slotted) return this.values.map((v) => this.slotXY(placeOfCard(v)));
    const widths = this.values.map((v) => cardWidth(cardLength(v), m));
    const total = widths.reduce((a, b) => a + b, 0) + gap * Math.max(0, widths.length - 1);
    let x = (this.rectW - total) / 2;
    return widths.map((w) => {
      const p = { x, y };
      x += w + gap;
      return p;
    });
  }

  /** Top-left of the fixed slot of a place (slotted rows), highest place on the left. */
  private slotXY(place: number): Pt {
    const m = this.m as CardMetrics;
    const gap = m.cw * 0.7;
    const n = this.slotted;
    const widths: number[] = [];
    for (let p = n - 1; p >= 0; p--) widths.push(cardWidth(p + 1, m));
    const total = widths.reduce((a, b) => a + b, 0) + gap * (n - 1);
    let x = Math.max(0, (this.rectW - total) / 2);
    for (let i = 0; i < n; i++) {
      if (n - 1 - i === place) break;
      x += widths[i] + gap;
    }
    return { x, y: (this.rectH - m.h) / 2 };
  }

  /** All cards right-aligned on the widest one, centred in the row. */
  private mergedPositions(): Pt[] {
    const m = this.m as CardMetrics;
    const y = (this.rectH - m.h) / 2;
    const maxLen = Math.max(1, ...this.values.map(cardLength));
    const right = (this.rectW + cardWidth(maxLen, m)) / 2;
    return this.values.map((v) => ({ x: right - cardWidth(cardLength(v), m), y }));
  }

  private place(animate: boolean): void {
    if (!this.m) return;
    const pos = this.merged ? this.mergedPositions() : this.separatePositions();
    this.cards.forEach((c, i) => {
      c.classList.toggle('animate', animate && !reducedMotion());
      setCardPos(c, pos[i]);
    });
    this.el.classList.toggle('fused', this.merged);
    if (this.outline && this.values.length) {
      const base = this.mergedPositions()[0];
      this.outline.style.width = `${cardWidth(cardLength(this.values[0]), this.m)}px`;
      setCardPos(this.outline, base);
    }
  }

  /** Client top-left where a card of this value sits when the row is apart. */
  slotOf(value: number): Pt | null {
    if (!this.m) return null;
    const saved = this.values;
    this.values = [...new Set([...saved, value])].sort((a, b) => b - a);
    const pos = this.separatePositions()[this.values.indexOf(value)];
    this.values = saved;
    return pos ? { x: this.rectX + pos.x, y: this.rectY + pos.y } : null;
  }

  /** Marks a card as arriving (stays invisible until a flying ghost lands). */
  arrive(value: number): void {
    const el = this.cards.find((c) => c.dataset.value === String(value));
    if (el && !reducedMotion()) {
      el.classList.add('arriving');
      setTimeout(() => el.classList.remove('arriving'), 260);
    }
  }

  metrics(): CardMetrics | null {
    return this.m;
  }

  isMerged(): boolean {
    return this.merged;
  }

  /** Slides the cards together (or apart). With reduced motion, cross-fades. */
  setMerged(merged: boolean, animate = true): void {
    if (merged === this.merged) return;
    this.merged = merged;
    if (!animate) {
      this.place(false);
    } else if (reducedMotion()) {
      this.el.classList.add('fade-swap');
      setTimeout(() => {
        this.place(false);
        this.el.classList.remove('fade-swap');
      }, 160);
    } else {
      this.place(true);
    }
  }
}

/** A single composed card centred in a box (free play total). */
export class ComposedCard {
  readonly el: HTMLDivElement;
  private value = 0;
  private m: CardMetrics | null = null;
  private w = 0;
  private h = 0;

  private style: () => CardStyle;

  constructor(style: () => CardStyle) {
    this.style = style;
    this.el = document.createElement('div');
    this.el.className = 'card-row';
  }

  setRect(x: number, y: number, w: number, h: number, m: CardMetrics): void {
    Object.assign(this.el.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` });
    this.w = w;
    this.h = h;
    this.m = m;
    this.render();
  }

  set(n: number): void {
    if (n === this.value && this.el.firstChild) return;
    this.value = n;
    this.render();
  }

  private render(): void {
    if (!this.m) return;
    this.el.textContent = '';
    const c = makeComposedCard(this.value, this.m, this.style());
    const digits = Math.max(1, String(this.value).length);
    setCardPos(c, { x: (this.w - cardWidth(digits, this.m)) / 2, y: (this.h - this.m.h) / 2 });
    this.el.appendChild(c);
  }
}
