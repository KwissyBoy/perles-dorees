/**
 * Exchange — ten of one category for one of the next, and back.
 * Pure functions; the counts never change value, only form.
 */
import type { Counts, Place } from './placeValue.ts';
import { BASE, THOUSANDS, capacity } from './placeValue.ts';

function copy(c: Counts): [number, number, number, number] {
  return [c[0], c[1], c[2], c[3]];
}

/** Ten in column p can become one in column p + 1. */
export function canExchangeUp(c: Counts, p: Place, top: Place = THOUSANDS): boolean {
  if (p >= top) return false;
  const next = (p + 1) as Place;
  return c[p] >= BASE && c[next] + 1 <= capacity(next, top);
}

/** Ten in column p become one in column p + 1. Throws when not allowed. */
export function exchangeUp(c: Counts, p: Place, top: Place = THOUSANDS): Counts {
  if (!canExchangeUp(c, p, top)) throw new RangeError(`Cannot exchange up from column ${p}`);
  const out = copy(c);
  out[p] -= BASE;
  out[p + 1] += 1;
  return out;
}

/** One in column p can become ten in column p − 1. */
export function canBreakDown(c: Counts, p: Place, top: Place = THOUSANDS): boolean {
  if (p === 0 || p > top) return false;
  const prev = (p - 1) as Place;
  return c[p] >= 1 && c[prev] + BASE <= capacity(prev, top);
}

/** One in column p becomes ten in column p − 1. Throws when not allowed. */
export function breakDown(c: Counts, p: Place, top: Place = THOUSANDS): Counts {
  if (!canBreakDown(c, p, top)) throw new RangeError(`Cannot break down column ${p}`);
  const out = copy(c);
  out[p] -= 1;
  out[p - 1] += BASE;
  return out;
}

/** Columns whose exchange button should show, low → high. */
export function exchangeablePlaces(c: Counts, top: Place = THOUSANDS): Place[] {
  const out: Place[] = [];
  for (let p = 0; p < top; p++) if (canExchangeUp(c, p as Place, top)) out.push(p as Place);
  return out;
}
