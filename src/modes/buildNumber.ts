/**
 * Activity 2 — build the number: the place-value cards of a number are shown
 * apart (1000 300 40 2); the child builds the quantity with beads.
 * Correct only in standard form, so ten of a kind must be exchanged.
 */
import type { Counts } from '../logic/placeValue.ts';
import { EMPTY, placeValues } from '../logic/placeValue.ts';
import { checkBuild, randomTarget } from '../logic/activities.ts';
import { CardRow } from '../render/cards.ts';
import type { CheckMark } from '../render/feedback.ts';
import type { Rect } from '../render/layout.ts';
import { BeadWorkspace, beadPref, makeCheck, places, removeAll, splitCardRow } from './common.ts';
import type { Mode, ModeContext } from './common.ts';

export class BuildNumber implements Mode {
  readonly id = 'build' as const;
  readonly action = 'new' as const;
  private target = 0;
  private counts: Counts = EMPTY;
  private success = false;
  private ws: BeadWorkspace | null = null;
  private row: CardRow | null = null;
  private check: CheckMark | null = null;

  private ctx: ModeContext;

  constructor(ctx: ModeContext) {
    this.ctx = ctx;
  }

  private ensureTarget(): void {
    if (!this.target || this.target > this.ctx.settings().maxNumber) {
      this.target = randomTarget(this.ctx.settings().maxNumber, this.ctx.rng, this.target);
    }
  }

  mount(): void {
    this.ensureTarget();
    this.ws = new BeadWorkspace(this.ctx);
    this.row = new CardRow(this.ctx.cardStyle);
    this.check = makeCheck(this.ctx);
    this.ws.mount();
    this.ctx.stage.appendChild(this.row.el);
    this.ctx.stage.appendChild(this.check.el);
    this.row.setValues(placeValues(this.target));
    this.ws.mat.setCounts(this.counts);
    this.ws.mat.onChange = (c) => {
      this.counts = c;
      this.evaluate(true);
    };
  }

  unmount(): void {
    removeAll(this.ws?.mat.el, this.ws?.tray.el, this.row?.el, this.check?.el);
    this.ws = null;
    this.row = null;
    this.check = null;
    this.ctx.hintAction(false);
  }

  layout(content: Rect): void {
    if (!this.ws || !this.row || !this.check) return;
    const rest = this.ws.layoutTray(content);
    const s = splitCardRow(rest);
    this.row.setRect(s.cards.x, s.cards.y, s.cards.w, s.cards.h, s.metrics);
    this.check.place(s.check.x, s.check.y, s.check.size);
    this.ws.mat.setLayout(s.mat, places(this.ctx), beadPref(this.ctx));
    this.counts = this.ws.mat.counts;
    // restore the visual state silently after a re-layout
    const ok = checkBuild(this.target, this.counts) === 'correct';
    this.success = ok;
    this.row.setValues(placeValues(this.target));
    if (ok) this.row.setMerged(true, false);
    this.ws.mat.el.classList.toggle('success', ok);
    this.check.set(ok);
    this.ctx.hintAction(ok);
  }

  private evaluate(animate: boolean): void {
    const ok = checkBuild(this.target, this.counts) === 'correct';
    if (ok === this.success) return;
    this.success = ok;
    const show = () => {
      if (this.success !== ok) return; // changed again meanwhile
      this.ws?.mat.setSuccess(ok);
      this.row?.setMerged(ok);
      this.check?.set(ok);
      this.ctx.hintAction(ok);
      if (ok && animate) this.ctx.chime.play();
    };
    // light up only once the last bead has landed; switch off at once
    if (ok && this.ws) this.ws.mat.whenSettled(show);
    else show();
  }

  doAction(): void {
    this.target = randomTarget(this.ctx.settings().maxNumber, this.ctx.rng, this.target);
    this.success = false;
    this.ws?.mat.setSuccess(false);
    this.check?.set(false);
    this.ctx.hintAction(false);
    this.row?.setValues(placeValues(this.target));
    this.ws?.mat.clear();
  }

  reset(): void {
    this.target = 0;
    this.counts = EMPTY;
    this.success = false;
  }
}
