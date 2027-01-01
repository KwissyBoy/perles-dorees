/**
 * Activity 1 — free play: build anything; a composed number card shows the
 * current total, each digit in its place colour. No target, no validation.
 */
import type { Counts } from '../logic/placeValue.ts';
import { EMPTY, compose } from '../logic/placeValue.ts';
import { ComposedCard } from '../render/cards.ts';
import type { Rect } from '../render/layout.ts';
import { BeadWorkspace, beadPref, places, removeAll, splitCardRow } from './common.ts';
import type { Mode, ModeContext } from './common.ts';

export class FreePlay implements Mode {
  readonly id = 'free' as const;
  readonly action = 'clear' as const;
  private counts: Counts = EMPTY;
  private ws: BeadWorkspace | null = null;
  private card: ComposedCard | null = null;

  private ctx: ModeContext;

  constructor(ctx: ModeContext) {
    this.ctx = ctx;
  }

  mount(): void {
    this.ws = new BeadWorkspace(this.ctx);
    this.card = new ComposedCard(this.ctx.cardStyle);
    this.ws.mount();
    this.ctx.stage.appendChild(this.card.el);
    this.ws.mat.setCounts(this.counts);
    this.ws.mat.onChange = (c) => {
      this.counts = c;
      this.card?.set(compose(c));
    };
    this.card.set(compose(this.counts));
  }

  unmount(): void {
    removeAll(this.ws?.mat.el, this.ws?.tray.el, this.card?.el);
    this.ws = null;
    this.card = null;
  }

  layout(content: Rect): void {
    if (!this.ws || !this.card) return;
    const rest = this.ws.layoutTray(content);
    const s = splitCardRow(rest);
    this.card.setRect(s.cards.x, s.cards.y, s.cards.w, s.cards.h, s.metrics);
    this.ws.mat.setLayout(s.mat, places(this.ctx), beadPref(this.ctx));
    this.counts = this.ws.mat.counts;
    this.card.set(compose(this.counts));
  }

  doAction(): void {
    this.ws?.mat.clear();
  }

  reset(): void {
    this.counts = EMPTY;
  }
}
