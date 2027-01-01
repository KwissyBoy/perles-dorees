/**
 * Procedural bead sprites drawn once into canvases (no image assets):
 * unit bead, ten-bar, hundred-square and isometric thousand-cube.
 * The mat then only blits these bitmaps, which keeps old iPads at 60 fps.
 */
import type { Place } from '../logic/placeValue.ts';
import { beadPalette } from './colour.ts';
import type { BeadPalette } from './colour.ts';

export type Orient = 'v' | 'h';

/** On-screen size of one item, in CSS pixels. `unit` = bead pitch (or cube edge). */
export interface ItemDims {
  w: number;
  h: number;
  unit: number;
  orient: Orient;
}

export interface Sprite {
  canvas: HTMLCanvasElement;
  /** item size without the baked shadow margin */
  w: number;
  h: number;
  /** margin around the item inside the canvas (shadow room), CSS px */
  m: number;
}

const SQRT3 = Math.sqrt(3);

export function dimsFor(place: Place, unit: number, orient: Orient = 'v'): ItemDims {
  switch (place) {
    case 0:
      return { w: unit, h: unit, unit, orient };
    case 1:
      return orient === 'v' ? { w: unit, h: unit * 10, unit, orient } : { w: unit * 10, h: unit, unit, orient };
    case 2:
      return { w: unit * 10, h: unit * 10, unit, orient };
    case 3:
      return { w: SQRT3 * unit, h: 2 * unit, unit, orient };
  }
}

function makeCanvas(w: number, h: number, dpr: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w * dpr));
  c.height = Math.max(1, Math.ceil(h * dpr));
  const ctx = c.getContext('2d') as CanvasRenderingContext2D;
  ctx.scale(dpr, dpr);
  return [c, ctx];
}

export class SpriteFactory {
  private cache = new Map<string, Sprite>();
  private stamps = new Map<string, HTMLCanvasElement>();
  private pal: BeadPalette;

  private dpr: number;

  constructor(beadColour: string, dpr: number) {
    this.dpr = dpr;
    this.pal = beadPalette(beadColour);
  }

  /** A sprite for one item of a place at the given dimensions. Cached. */
  get(place: Place, d: ItemDims): Sprite {
    const key = `${place}:${d.unit.toFixed(2)}:${d.orient}`;
    let s = this.cache.get(key);
    if (!s) {
      s = this.draw(place, d);
      this.cache.set(key, s);
    }
    return s;
  }

  /** A shaded bead bitmap of radius r (CSS px). */
  private stamp(r: number): HTMLCanvasElement {
    const key = r.toFixed(2);
    let s = this.stamps.get(key);
    if (s) return s;
    const size = r * 2;
    const [c, ctx] = makeCanvas(size, size, this.dpr);
    const g = ctx.createRadialGradient(r * 0.62, r * 0.55, r * 0.08, r, r, r);
    g.addColorStop(0, this.pal.light);
    g.addColorStop(0.42, this.pal.base);
    g.addColorStop(1, this.pal.dark);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(r, r, r * 0.97, 0, Math.PI * 2);
    ctx.fill();
    // specular highlight
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.ellipse(r * 0.68, r * 0.55, r * 0.22, r * 0.15, -0.6, 0, Math.PI * 2);
    ctx.fill();
    this.stamps.set(key, c);
    s = c;
    return s;
  }

  private bead(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
    ctx.drawImage(this.stamp(r), cx - r, cy - r, r * 2, r * 2);
  }

  /** 10×10 bead face (no shadow), side = 10·pitch. Used for squares and cube faces. */
  private face(pitch: number): HTMLCanvasElement {
    const key = `face:${pitch.toFixed(2)}`;
    const cached = this.stamps.get(key);
    if (cached) return cached;
    const side = pitch * 10;
    const [c, ctx] = makeCanvas(side, side, this.dpr);
    const r = pitch * 0.5;
    ctx.strokeStyle = this.pal.wire;
    ctx.lineWidth = Math.max(0.6, pitch * 0.1);
    for (let row = 0; row < 10; row++) {
      const y = (row + 0.5) * pitch;
      ctx.beginPath();
      ctx.moveTo(pitch * 0.2, y);
      ctx.lineTo(side - pitch * 0.2, y);
      ctx.stroke();
    }
    for (let row = 0; row < 10; row++) {
      for (let col = 0; col < 10; col++) this.bead(ctx, (col + 0.5) * pitch, (row + 0.5) * pitch, r);
    }
    this.stamps.set(key, c);
    return c;
  }

  private draw(place: Place, d: ItemDims): Sprite {
    const m = Math.max(2, Math.round(d.unit * (place >= 2 ? 0.35 : 0.25)));
    const [c, ctx] = makeCanvas(d.w + m * 2, d.h + m * 2, this.dpr);
    ctx.translate(m, m);
    const shadow = (fn: () => void) => {
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.28)';
      ctx.shadowBlur = m * 0.9;
      ctx.shadowOffsetY = m * 0.35;
      fn();
      ctx.restore();
    };
    const u = d.unit;
    if (place === 0) {
      shadow(() => {
        ctx.fillStyle = this.pal.dark;
        ctx.beginPath();
        ctx.arc(u / 2, u / 2, u * 0.47, 0, Math.PI * 2);
        ctx.fill();
      });
      this.bead(ctx, u / 2, u / 2, u / 2);
    } else if (place === 1) {
      const v = d.orient === 'v';
      const len = u * 10;
      shadow(() => {
        ctx.fillStyle = this.pal.dark;
        ctx.beginPath();
        if (v) ctx.rect(u * 0.1, u * 0.1, u * 0.8, len - u * 0.2);
        else ctx.rect(u * 0.1, u * 0.1, len - u * 0.2, u * 0.8);
        ctx.fill();
      });
      // wire with end loops
      ctx.strokeStyle = this.pal.wire;
      ctx.lineWidth = Math.max(0.8, u * 0.1);
      ctx.beginPath();
      if (v) {
        ctx.moveTo(u / 2, 0);
        ctx.lineTo(u / 2, len);
      } else {
        ctx.moveTo(0, u / 2);
        ctx.lineTo(len, u / 2);
      }
      ctx.stroke();
      for (let i = 0; i < 10; i++) {
        const t = (i + 0.5) * u;
        if (v) this.bead(ctx, u / 2, t, u * 0.5);
        else this.bead(ctx, t, u / 2, u * 0.5);
      }
    } else if (place === 2) {
      shadow(() => {
        ctx.fillStyle = this.pal.dark;
        ctx.fillRect(u * 0.15, u * 0.15, d.w - u * 0.3, d.h - u * 0.3);
      });
      ctx.drawImage(this.face(u), 0, 0, d.w, d.h);
      // a clear edge keeps overlapping squares countable
      ctx.strokeStyle = 'rgba(70,45,0,0.6)';
      ctx.lineWidth = Math.max(1.5, u * 0.18);
      ctx.strokeRect(ctx.lineWidth / 2, ctx.lineWidth / 2, d.w - ctx.lineWidth, d.h - ctx.lineWidth);
    } else {
      this.cube(ctx, d, shadow);
    }
    return { canvas: c, w: d.w, h: d.h, m };
  }

  /** Isometric cube with edge a: three faces of 10×10 beads, shaded. */
  private cube(ctx: CanvasRenderingContext2D, d: ItemDims, shadow: (fn: () => void) => void): void {
    const a = d.unit;
    const cx = d.w / 2;
    const cy = d.h / 2;
    const hx = (SQRT3 / 2) * a;
    const T = { x: cx, y: cy - a };
    const C = { x: cx, y: cy };
    const L = { x: cx - hx, y: cy - a / 2 };
    const R = { x: cx + hx, y: cy - a / 2 };
    const B = { x: cx, y: cy + a };
    const BL = { x: cx - hx, y: cy + a / 2 };
    const BR = { x: cx + hx, y: cy + a / 2 };
    const hexPath = () => {
      ctx.beginPath();
      ctx.moveTo(T.x, T.y);
      ctx.lineTo(R.x, R.y);
      ctx.lineTo(BR.x, BR.y);
      ctx.lineTo(B.x, B.y);
      ctx.lineTo(BL.x, BL.y);
      ctx.lineTo(L.x, L.y);
      ctx.closePath();
    };
    shadow(() => {
      ctx.fillStyle = this.pal.dark;
      hexPath();
      ctx.fill();
    });
    const pitch = a / 10;
    const face = this.face(Math.max(1.5, pitch));
    const fs = face.width / this.dpr; // face side in CSS px
    type P = { x: number; y: number };
    const drawFace = (O: P, U: P, V: P, shade: string) => {
      ctx.save();
      ctx.transform((U.x - O.x) / fs, (U.y - O.y) / fs, (V.x - O.x) / fs, (V.y - O.y) / fs, O.x, O.y);
      ctx.drawImage(face, 0, 0, fs, fs);
      ctx.fillStyle = shade;
      ctx.fillRect(0, 0, fs, fs);
      ctx.restore();
    };
    drawFace(L, T, C, 'rgba(255,255,255,0.22)'); // top, lit
    drawFace(L, C, BL, 'rgba(0,0,0,0.04)'); // left
    drawFace(C, R, B, 'rgba(0,0,0,0.26)'); // right, in shade
    ctx.strokeStyle = 'rgba(60,40,0,0.45)';
    ctx.lineWidth = Math.max(1, a * 0.02);
    ctx.lineJoin = 'round';
    hexPath();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(L.x, L.y);
    ctx.lineTo(C.x, C.y);
    ctx.lineTo(R.x, R.y);
    ctx.moveTo(C.x, C.y);
    ctx.lineTo(B.x, B.y);
    ctx.stroke();
  }
}

/** Draws a sprite centred at (x, y) with scale s and alpha a. */
export function blit(ctx: CanvasRenderingContext2D, sp: Sprite, x: number, y: number, s = 1, a = 1): void {
  if (a <= 0.003 || s <= 0.003) return;
  const fw = (sp.w + sp.m * 2) * s;
  const fh = (sp.h + sp.m * 2) * s;
  if (a < 1) ctx.globalAlpha = a;
  ctx.drawImage(sp.canvas, x - fw / 2, y - fh / 2, fw, fh);
  if (a < 1) ctx.globalAlpha = 1;
}

/** A standalone canvas element showing a sprite (for drag ghosts and the tray). */
export function spriteElement(sp: Sprite, scale = 1): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = sp.canvas.width;
  c.height = sp.canvas.height;
  (c.getContext('2d') as CanvasRenderingContext2D).drawImage(sp.canvas, 0, 0);
  c.style.width = `${(sp.w + sp.m * 2) * scale}px`;
  c.style.height = `${(sp.h + sp.m * 2) * scale}px`;
  return c;
}
