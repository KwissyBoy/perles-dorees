/** What every activity receives from the app, and the shared bead workspace. */
import type { Place } from '../logic/placeValue.ts';
import { visiblePlaces } from '../logic/placeValue.ts';
import type { Rng } from '../logic/activities.ts';
import type { Strings } from '../i18n/strings.ts';
import type { ActivityId, Settings } from '../settings.ts';
import type { Pointers } from '../input/drag.ts';
import type { SpriteFactory } from '../render/sprites.ts';
import type { CardStyle } from '../render/cards.ts';
import type { Chime } from '../render/feedback.ts';
import { CheckMark } from '../render/feedback.ts';
import { Mat } from '../render/mat.ts';
import type { MatOptions } from '../render/mat.ts';
import { Tray } from '../render/tray.ts';
import { BEAD_PREF, GAP, cardMetrics, clamp, cut } from '../render/layout.ts';
import type { CardMetrics, Rect } from '../render/layout.ts';

export interface ModeContext {
  stage: HTMLElement;
  dragLayer: HTMLElement;
  pointers: Pointers;
  settings(): Settings;
  strings(): Strings;
  sprites(): SpriteFactory;
  cardStyle(): CardStyle;
  rng: Rng;
  chime: Chime;
  /** gently draws attention to the "new number" button after a success */
  hintAction(on: boolean): void;
}

export interface Mode {
  readonly id: ActivityId;
  /** toolbar action shown with this activity */
  readonly action: 'new' | 'clear' | null;
  /** creates the DOM inside ctx.stage; keeps the activity's state */
  mount(): void;
  unmount(): void;
  /** content = screen area below the toolbar */
  layout(content: Rect): void;
  doAction(): void;
  /** forget the state (range changed) */
  reset(): void;
}

export function places(ctx: ModeContext): Place[] {
  return visiblePlaces(ctx.settings().maxNumber);
}

export function beadPref(ctx: ModeContext): number {
  return BEAD_PREF[ctx.settings().beadSize];
}

/** Mat + tray, wired together. Used by free play and "build the number". */
export class BeadWorkspace {
  readonly mat: Mat;
  readonly tray: Tray;

  private ctx: ModeContext;

  constructor(ctx: ModeContext, opts: Partial<MatOptions> = {}) {
    this.ctx = ctx;
    this.mat = new Mat(
      {
        pointers: ctx.pointers,
        dragLayer: ctx.dragLayer,
        sprites: ctx.sprites,
        strings: ctx.strings,
        labels: () => ctx.settings().columnLabels,
        homeOf: (p) => this.tray.home(p),
      },
      { interactive: true, bands: 2, header: 64, ...opts },
    );
    this.tray = new Tray({
      pointers: ctx.pointers,
      dragLayer: ctx.dragLayer,
      sprites: ctx.sprites,
      strings: ctx.strings,
      matSprite: (p) => this.mat.spriteOf(p),
      hover: (p, x, y) => this.mat.showDrop(this.mat.contains(x, y, 24) && this.mat.canTake(p) ? p : null),
      endHover: () => this.mat.showDrop(null),
      // dropping anywhere on the mat snaps the item into its own column
      drop: (p, x, y) => this.mat.contains(x, y, 24) && this.mat.addAt(p, x, y),
    });
  }

  mount(): void {
    this.ctx.stage.appendChild(this.mat.el);
    this.ctx.stage.appendChild(this.tray.el);
  }

  /** Places the tray, returns the rest of the area (for cards + mat). */
  layoutTray(content: Rect): Rect {
    const pos = this.ctx.settings().trayPosition;
    const size = pos === 'bottom' ? clamp(content.h * 0.2, 112, 160) : clamp(content.w * 0.15, 132, 180);
    const side = pos === 'bottom' ? 'bottom' : pos;
    const [trayRect, rest] = cut(content, side, size, GAP * 1.5);
    this.tray.setLayout(trayRect, places(this.ctx), pos);
    return rest;
  }
}

export interface RowSplit {
  /** whole strip above the mat */
  row: Rect;
  /** where cards go (row minus room for the check mark at both ends) */
  cards: Rect;
  check: { x: number; y: number; size: number };
  mat: Rect;
  metrics: CardMetrics;
}

/** A strip of cards above the mat, with room for the check mark on the right. */
export function splitCardRow(area: Rect, minH = 76, maxH = 116): RowSplit {
  const h = clamp(area.h * 0.19, minH, maxH);
  const [row, mat] = cut(area, 'top', h, GAP * 1.5);
  const size = Math.round(Math.min(h * 0.95, 104));
  return {
    row,
    cards: { x: row.x + size + GAP, y: row.y, w: row.w - 2 * (size + GAP), h: row.h },
    check: { x: row.x + row.w - size, y: row.y + (h - size) / 2, size },
    mat,
    metrics: cardMetrics(Math.min(h - 10, 100)),
  };
}

export function makeCheck(ctx: ModeContext): CheckMark {
  return new CheckMark(ctx.strings().aCorrect);
}

export function removeAll(...els: (Element | null | undefined)[]): void {
  for (const el of els) el?.parentNode?.removeChild(el);
}
