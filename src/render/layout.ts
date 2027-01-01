/**
 * Geometry of the screen and of the mat. Pure arithmetic, no DOM.
 * All mat coordinates are local to the mat's top-left corner, in CSS px.
 */
import type { Place } from '../logic/placeValue.ts';
import { dimsFor } from './sprites.ts';
import type { ItemDims } from './sprites.ts';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface Pt {
  x: number;
  y: number;
}

export const GAP = 8;
/** Minimum touch target, per the brief. */
export const HIT = 64;

export function inset(r: Rect, d: number): Rect {
  return { x: r.x + d, y: r.y + d, w: Math.max(0, r.w - 2 * d), h: Math.max(0, r.h - 2 * d) };
}

export function contains(r: Rect, x: number, y: number, margin = 0): boolean {
  return x >= r.x - margin && x <= r.x + r.w + margin && y >= r.y - margin && y <= r.y + r.h + margin;
}

export function centre(r: Rect): Pt {
  return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
}

/** Cuts a strip of `size` from one side of r. Returns [strip, rest]. */
export function cut(r: Rect, side: 'top' | 'bottom' | 'left' | 'right', size: number, gap = 0): [Rect, Rect] {
  switch (side) {
    case 'top':
      return [{ x: r.x, y: r.y, w: r.w, h: size }, { x: r.x, y: r.y + size + gap, w: r.w, h: r.h - size - gap }];
    case 'bottom':
      return [{ x: r.x, y: r.y + r.h - size, w: r.w, h: size }, { x: r.x, y: r.y, w: r.w, h: r.h - size - gap }];
    case 'left':
      return [{ x: r.x, y: r.y, w: size, h: r.h }, { x: r.x + size + gap, y: r.y, w: r.w - size - gap, h: r.h }];
    case 'right':
      return [{ x: r.x + r.w - size, y: r.y, w: size, h: r.h }, { x: r.x, y: r.y, w: r.w - size - gap, h: r.h }];
  }
}

export function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

// ---------------------------------------------------------------------------
// Mat geometry

/** Preferred unit-bead diameter for each bead-size setting. */
export const BEAD_PREF = { small: 22, medium: 28, large: 34 } as const;

interface Grid {
  cols: number;
  rows: number;
  cell: number; // unit beads
  cellW: number;
  cellH: number;
}

export interface ColumnGeom {
  place: Place;
  /** whole column, header included */
  col: Rect;
  /** where items lie */
  area: Rect;
  /** one band per group of ten */
  bands: Rect[];
  dims: ItemDims;
  grid: Grid | null;
}

export interface MatGeom {
  w: number;
  h: number;
  header: number;
  columns: ColumnGeom[];
}

/**
 * Largest item (height) whose pile of ten still shows every item:
 * the step between items must stay visible.
 */
function fanHeight(bw: number, bh: number, aspect: number, capH: number): number {
  let hh = Math.min(bh, bw / aspect, capH);
  for (let i = 0; i < 80 && hh > 12; i++) {
    const w = hh * aspect;
    const dx = (bw - w) / 9;
    const dy = (bh - hh) / 9;
    if (Math.hypot(Math.max(0, dx), Math.max(0, dy)) >= Math.max(9, 0.13 * Math.max(w, hh))) return hh;
    hh *= 0.97;
  }
  return Math.max(12, hh);
}

function bandsOf(area: Rect, n: 1 | 2): Rect[] {
  if (n === 1) return [area];
  if (area.h >= area.w * 0.75) {
    const h = (area.h - GAP * 2) / 2;
    return [
      { x: area.x, y: area.y, w: area.w, h },
      { x: area.x, y: area.y + h + GAP * 2, w: area.w, h },
    ];
  }
  const w = (area.w - GAP * 2) / 2;
  return [
    { x: area.x, y: area.y, w, h: area.h },
    { x: area.x + w + GAP * 2, y: area.y, w, h: area.h },
  ];
}

/** Largest item height for ten items in a non-overlapping grid. */
function gridFit(bw: number, bh: number, aspect: number): { cols: number; rows: number; h: number } {
  let best = { cols: 5, rows: 2, h: 0 };
  for (const [cols, rows] of [
    [10, 1],
    [5, 2],
    [4, 3],
    [3, 4],
    [2, 5],
    [1, 10],
  ]) {
    const h = Math.min(bh / rows, bw / cols / aspect) * 0.88;
    if (h > best.h) best = { cols, rows, h };
  }
  return best;
}

function itemGeometry(place: Place, band: Rect, pref: number, preferGrid: boolean): { dims: ItemDims; grid: Grid | null } {
  const bw = band.w;
  const bh = band.h;
  if (place === 0) {
    let best: Grid = { cols: 5, rows: 2, cell: 0, cellW: 0, cellH: 0 };
    for (const [cols, rows] of [
      [5, 2],
      [2, 5],
      [10, 1],
      [1, 10],
    ]) {
      const d = Math.min(bw / cols, bh / rows) * 0.8;
      if (d > best.cell) best = { cols, rows, cell: d, cellW: 0, cellH: 0 };
    }
    const d = Math.min(best.cell, pref);
    best.cell = d;
    best.cellW = best.cellH = d * 1.25;
    return { dims: dimsFor(0, d), grid: best };
  }
  if (place === 1) {
    const vp = Math.min(bw / 10 / 1.4, (bh * 0.96) / 10);
    const hp = Math.min((bw * 0.96) / 10, bh / 10 / 1.4);
    const cap = pref * 0.72;
    if (vp >= hp) {
      const p = Math.min(vp, cap);
      return { dims: dimsFor(1, p, 'v'), grid: { cols: 10, rows: 1, cell: p, cellW: p * 1.4, cellH: p * 10 } };
    }
    const p = Math.min(hp, cap);
    return { dims: dimsFor(1, p, 'h'), grid: { cols: 1, rows: 10, cell: p, cellW: p * 10, cellH: p * 1.4 } };
  }
  const aspect = place === 2 ? 1 : Math.sqrt(3) / 2;
  const cap = place === 2 ? pref * 5.2 : pref * 6;
  if (preferGrid) {
    // reading a quantity: every item must be countable, so no overlap if possible
    const g = gridFit(bw, bh, aspect);
    if (g.h >= 40) {
      const h = Math.min(g.h, cap);
      const dims = place === 2 ? dimsFor(2, h / 10) : dimsFor(3, h / 2);
      return { dims, grid: { cols: g.cols, rows: g.rows, cell: h, cellW: dims.w / 0.88, cellH: dims.h / 0.88 } };
    }
  }
  const h = fanHeight(bw, bh, aspect, cap);
  return { dims: place === 2 ? dimsFor(2, h / 10) : dimsFor(3, h / 2), grid: null };
}

/**
 * Splits the mat into one column per place (thousands on the left) and
 * sizes every category so that a full group of ten fits each band.
 */
export function matGeometry(
  w: number,
  h: number,
  places: readonly Place[],
  pref: number,
  bands: 1 | 2,
  header: number,
): MatGeom {
  const cw = w / places.length;
  const columns = places.map((place, i) => {
    const col: Rect = { x: i * cw, y: 0, w: cw, h };
    const area = inset({ x: col.x, y: header, w: cw, h: h - header }, GAP + 2);
    const bs = bandsOf(area, bands);
    const { dims, grid } = itemGeometry(place, bs[0], pref, bands === 1);
    return { place, col, area, bands: bs, dims, grid };
  });
  return { w, h, header, columns };
}

function gridSlot(g: Grid, band: Rect, j: number): Pt {
  const gw = g.cols * g.cellW;
  const gh = g.rows * g.cellH;
  const c = j % g.cols;
  const r = Math.floor(j / g.cols);
  return {
    x: band.x + (band.w - gw) / 2 + (c + 0.5) * g.cellW,
    y: band.y + (band.h - gh) / 2 + (r + 0.5) * g.cellH,
  };
}

/** Pile of nb items: side by side if they fit, otherwise fanned diagonally. */
function fanSlot(nb: number, j: number, band: Rect, w: number, h: number): Pt {
  if (nb <= 1) return centre(band);
  let dx = Math.min(w + GAP, (band.w - w) / (nb - 1));
  let dy = 0;
  if (dx < w + GAP) {
    // does not fit in a row: also step down so every edge stays visible
    if (nb * (h + GAP) - GAP <= band.h && band.h - h > band.w - w) {
      dx = 0;
      dy = h + GAP;
    } else {
      dy = Math.min(h + GAP, Math.max(0, (band.h - h) / (nb - 1)));
      dx = Math.max(0, dx);
    }
  }
  const totalW = w + dx * (nb - 1);
  const totalH = h + dy * (nb - 1);
  return {
    x: band.x + (band.w - totalW) / 2 + w / 2 + j * dx,
    y: band.y + (band.h - totalH) / 2 + h / 2 + j * dy,
  };
}

/** Centres of n items in a column. Items 0–9 fill the first band, 10–19 the second. */
export function slots(c: ColumnGeom, n: number): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const b = Math.min(Math.floor(i / 10), c.bands.length - 1);
    const band = c.bands[b];
    const j = i - b * 10;
    if (c.grid) {
      out.push(gridSlot(c.grid, band, j % (c.grid.cols * c.grid.rows)));
    } else {
      const nb = b === c.bands.length - 1 ? n - b * 10 : Math.min(10, n - b * 10);
      out.push(fanSlot(nb, j, band, c.dims.w, c.dims.h));
    }
  }
  return out;
}

export function columnAt(g: MatGeom, x: number): ColumnGeom | null {
  for (const c of g.columns) if (x >= c.col.x && x < c.col.x + c.col.w) return c;
  return null;
}

// ---------------------------------------------------------------------------
// Cards

export interface CardMetrics {
  /** card height */
  h: number;
  /** font size */
  f: number;
  /** width of one digit cell */
  cw: number;
  /** side padding */
  pad: number;
}

export function cardMetrics(height: number): CardMetrics {
  const h = Math.round(height);
  const f = Math.round(h * 0.66);
  const cw = Math.round(f * 0.64);
  return { h, f, cw, pad: Math.round(cw * 0.14) };
}

export function cardWidth(digits: number, m: CardMetrics): number {
  return digits * m.cw + m.pad * 2;
}
