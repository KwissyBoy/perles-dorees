/** Colour helpers for rendering (shading beads, tints). */
import { parseHex } from '../logic/contrast.ts';
import type { Rgb } from '../logic/contrast.ts';
import type { Place } from '../logic/placeValue.ts';

/** Montessori hierarchy colours, chosen to pass 4.5:1 on white cards. */
export const MONTESSORI = {
  green: '#1b7a3e',
  blue: '#1565c0',
  red: '#c62828',
};

/** units green, tens blue, hundreds red, thousands green — and the cycle repeats. */
export function placeColour(place: number): string {
  const cycle = [MONTESSORI.green, MONTESSORI.blue, MONTESSORI.red];
  return cycle[((place % 3) + 3) % 3];
}

export function placeColourOf(p: Place): string {
  return placeColour(p);
}

function toRgb(hex: string): Rgb {
  return parseHex(hex) ?? { r: 128, g: 128, b: 128 };
}

function toHex(c: Rgb): string {
  const h = (v: number) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0');
  return `#${h(c.r)}${h(c.g)}${h(c.b)}`;
}

/** Linear mix: t = 0 → a, t = 1 → b. */
export function mix(a: string, b: string, t: number): string {
  const x = toRgb(a);
  const y = toRgb(b);
  return toHex({ r: x.r + (y.r - x.r) * t, g: x.g + (y.g - x.g) * t, b: x.b + (y.b - x.b) * t });
}

export function rgba(hex: string, alpha: number): string {
  const c = toRgb(hex);
  return `rgba(${c.r},${c.g},${c.b},${alpha})`;
}

export interface BeadPalette {
  base: string;
  light: string;
  dark: string;
  wire: string;
}

export function beadPalette(base: string): BeadPalette {
  return {
    base,
    light: mix(base, '#ffffff', 0.65),
    dark: mix(base, '#000000', 0.42),
    wire: mix(base, '#000000', 0.6),
  };
}
