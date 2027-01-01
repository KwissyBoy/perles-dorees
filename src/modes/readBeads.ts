/**
 * Activity 3 — read the beads: a quantity is laid on the mat (standard
 * form); the child takes the matching cards from the card bank (laid out as
 * in the classroom: one column per place, 1–9 downwards). Tap or drag.
 */
import type { Place } from '../logic/placeValue.ts';
import { decompose, placeOfCard, pow10 } from '../logic/placeValue.ts';
import { checkCards, randomTarget } from '../logic/activities.ts';
import { CardRow, makeCard, setCardPos } from '../render/cards.ts';
import type { CheckMark } from '../render/feedback.ts';
import { Mat } from '../render/mat.ts';
import { Ghost } from '../input/drag.ts';
import { GAP, cardMetrics, cardWidth, clamp, contains, cut } from '../render/layout.ts';
import type { CardMetrics, Rect } from '../render/layout.ts';
import { reducedMotion } from '../render/motion.ts';
import { beadPref, makeCheck, places, removeAll, splitCardRow } from './common.ts';
import type { Mode, ModeContext } from './common.ts';

const TAP_SLOP = 14;

export class ReadBeads implements Mode {
  readonly id = 'read' as const;
  readonly action = 'new' as const;
  private target = 0;
  private picked: number[] = [];
  private success = false;
  private fresh = true;
  private mat: Mat | null = null;
  private bank: HTMLDivElement | null = null;
  private bankRect: Rect = { x: 0, y: 0, w: 0, h: 0 };
  private bankCells = new Map<number, HTMLDivElement>();
  private row: CardRow | null = null;
  private check: CheckMark | null = null;

  private ctx: ModeContext;

  constructor(ctx: ModeContext) {
    this.ctx = ctx;
  }

  private ensureTarget(): void {
    if (!this.target || this.target > this.ctx.settings().maxNumber) {
      this.target = randomTarget(this.ctx.settings().maxNumber, this.ctx.rng, this.target);
      this.picked = [];
      this.fresh = true;
    }
  }

  mount(): void {
    this.ensureTarget();
    this.mat = new Mat(
      {
        pointers: this.ctx.pointers,
        dragLayer: this.ctx.dragLayer,
        sprites: this.ctx.sprites,
        strings: this.ctx.strings,
        labels: () => this.ctx.settings().columnLabels,
      },
      { interactive: false, bands: 1, header: 44 },
    );
    this.bank = document.createElement('div');
    this.bank.className = 'bank';
    this.row = new CardRow(this.ctx.cardStyle);
    this.row.el.classList.add('answer');
    this.check = makeCheck(this.ctx);
    for (const el of [this.mat.el, this.bank, this.row.el, this.check.el]) this.ctx.stage.appendChild(el);
    this.row.el.addEventListener('pointerdown', this.onRowDown);
  }

  unmount(): void {
    removeAll(this.mat?.el, this.bank, this.row?.el, this.check?.el);
    this.mat = null;
    this.bank = null;
    this.row = null;
    this.check = null;
    this.ctx.hintAction(false);
  }

  layout(content: Rect): void {
    if (!this.mat || !this.bank || !this.row || !this.check) return;
    const ps = places(this.ctx);
    // card bank: one column per place, 9 rows
    const rowGap = 4;
    const rh = Math.max(44, (content.h - rowGap * 10) / 9);
    const m = cardMetrics(clamp(rh - 6, 40, 70));
    const colW = ps.map((p) => Math.max(cardWidth(p + 1, m), 64));
    const bankW = colW.reduce((a, b) => a + b, 0) + GAP * (ps.length + 1);
    const side = this.ctx.settings().trayPosition === 'left' ? 'left' : 'right';
    const [bankRect, rest] = cut(content, side, bankW, GAP * 1.5);
    this.bankRect = bankRect;
    this.layoutBank(bankRect, ps, colW, rh, rowGap, m);

    const s = splitCardRow(rest);
    this.row.slotted = ps.length;
    this.row.setRect(s.cards.x, s.cards.y, s.cards.w, s.cards.h, s.metrics);
    this.check.place(s.check.x, s.check.y, s.check.size);
    this.mat.setLayout(s.mat, ps, beadPref(this.ctx));
    this.mat.setCounts(decompose(this.target), this.fresh ? 'appear' : 'snap');
    this.fresh = false;
    this.row.setValues(this.picked);
    this.syncBank();
    const ok = checkCards(this.target, this.picked);
    this.success = ok;
    if (ok) this.row.setMerged(true, false);
    this.mat.el.classList.toggle('success', ok);
    this.check.set(ok);
    this.ctx.hintAction(ok);
  }

  private layoutBank(r: Rect, ps: Place[], colW: number[], rh: number, rowGap: number, m: CardMetrics): void {
    const bank = this.bank as HTMLDivElement;
    Object.assign(bank.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` });
    bank.textContent = '';
    this.bankCells.clear();
    let x = GAP;
    ps.forEach((p, i) => {
      for (let d = 1; d <= 9; d++) {
        const value = d * pow10(p);
        const cell = document.createElement('div');
        cell.className = 'bank-cell';
        cell.dataset.value = String(value);
        cell.setAttribute('role', 'button');
        cell.setAttribute('aria-label', String(value));
        Object.assign(cell.style, {
          left: `${x}px`,
          top: `${rowGap + (d - 1) * (rh + rowGap)}px`,
          width: `${colW[i]}px`,
          height: `${rh}px`,
        });
        const card = makeCard(value, m, this.ctx.cardStyle());
        setCardPos(card, { x: colW[i] - cardWidth(p + 1, m), y: (rh - m.h) / 2 });
        cell.appendChild(card);
        cell.addEventListener('pointerdown', (e) => this.onBankDown(e, value, cell));
        bank.appendChild(cell);
        this.bankCells.set(value, cell);
      }
      x += colW[i] + GAP;
    });
  }

  private syncBank(): void {
    for (const [v, cell] of this.bankCells) cell.classList.toggle('taken', this.picked.indexOf(v) >= 0);
  }

  // -------------------------------------------------------------------------
  // picking

  private onBankDown(e: PointerEvent, value: number, cell: HTMLDivElement): void {
    if (cell.classList.contains('taken')) return;
    const card = cell.firstElementChild as HTMLElement;
    const r = card.getBoundingClientRect();
    const ghostEl = card.cloneNode(true) as HTMLElement;
    ghostEl.style.transform = '';
    const ghost = new Ghost(ghostEl, this.ctx.dragLayer, e.clientX - r.left, e.clientY - r.top);
    const sx = e.clientX;
    const sy = e.clientY;
    let moved = false;
    const ok = this.ctx.pointers.begin(e, {
      move: (x, y) => {
        if (Math.hypot(x - sx, y - sy) > TAP_SLOP) moved = true;
        ghost.moveTo(x, y);
      },
      end: (x, y, cancelled) => {
        cell.classList.remove('lifting');
        const outsideBank = !contains(this.bankRect, x, y);
        if (!cancelled && (!moved || outsideBank)) this.pick(value, ghost);
        else ghost.flyTo(r.left, r.top, reducedMotion());
      },
    });
    if (!ok) return ghost.remove();
    e.preventDefault();
    cell.classList.add('lifting');
    ghost.moveTo(e.clientX, e.clientY);
  }

  private pick(value: number, ghost: Ghost): void {
    const p = placeOfCard(value);
    this.picked = this.picked.filter((v) => placeOfCard(v) !== p).concat(value);
    const slot = this.row?.slotOf(value);
    this.row?.setValues(this.picked);
    this.row?.arrive(value);
    if (slot) ghost.flyTo(slot.x, slot.y, reducedMotion());
    else ghost.remove();
    this.syncBank();
    this.evaluate();
  }

  private onRowDown = (e: PointerEvent): void => {
    if (this.success) return; // the composed number stays together until something changes
    const cardEl = (e.target as Element).closest('.card') as HTMLElement | null;
    if (!cardEl || !cardEl.dataset.value) return;
    const value = Number(cardEl.dataset.value);
    const r = cardEl.getBoundingClientRect();
    const ghostEl = cardEl.cloneNode(true) as HTMLElement;
    ghostEl.style.transform = '';
    ghostEl.classList.remove('in-row', 'animate');
    const ghost = new Ghost(ghostEl, this.ctx.dragLayer, e.clientX - r.left, e.clientY - r.top);
    const sx = e.clientX;
    const sy = e.clientY;
    let moved = false;
    const ok = this.ctx.pointers.begin(e, {
      move: (x, y) => {
        if (Math.hypot(x - sx, y - sy) > TAP_SLOP) moved = true;
        ghost.moveTo(x, y);
      },
      end: (x, y, cancelled) => {
        cardEl.style.visibility = '';
        if (!cancelled && (!moved || contains(this.bankRect, x, y, 20))) {
          this.unpick(value, ghost);
        } else {
          ghost.flyTo(r.left, r.top, reducedMotion());
          setTimeout(() => (cardEl.style.visibility = ''), reducedMotion() ? 0 : 260);
        }
      },
    });
    if (!ok) return ghost.remove();
    e.preventDefault();
    cardEl.style.visibility = 'hidden';
    ghost.moveTo(e.clientX, e.clientY);
  };

  private unpick(value: number, ghost: Ghost): void {
    this.picked = this.picked.filter((v) => v !== value);
    this.row?.setValues(this.picked);
    const cell = this.bankCells.get(value);
    const card = cell?.firstElementChild as HTMLElement | undefined;
    if (card && cell) {
      const r = card.getBoundingClientRect();
      ghost.flyTo(r.left, r.top, reducedMotion());
      cell.classList.add('returning');
      setTimeout(() => cell.classList.remove('returning'), reducedMotion() ? 0 : 260);
    } else ghost.remove();
    this.syncBank();
    this.evaluate();
  }

  private evaluate(): void {
    const ok = checkCards(this.target, this.picked);
    if (ok === this.success) return;
    this.success = ok;
    // let the last card land before sliding the cards together
    setTimeout(() => {
      if (this.success !== ok || !this.row) return;
      this.row.setMerged(ok);
      this.mat?.setSuccess(ok);
      this.check?.set(ok);
      this.ctx.hintAction(ok);
      if (ok) this.ctx.chime.play();
    }, ok && !reducedMotion() ? 280 : 0);
  }

  doAction(): void {
    this.target = randomTarget(this.ctx.settings().maxNumber, this.ctx.rng, this.target);
    this.picked = [];
    this.success = false;
    this.mat?.setSuccess(false);
    this.check?.set(false);
    this.ctx.hintAction(false);
    this.row?.setValues([]);
    this.syncBank();
    this.mat?.setCounts(decompose(this.target), 'appear');
  }

  reset(): void {
    this.target = 0;
    this.picked = [];
    this.success = false;
    this.fresh = true;
  }
}
