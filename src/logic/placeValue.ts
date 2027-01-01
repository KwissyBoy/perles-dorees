/**
 * Place value — pure functions, no DOM, no side effects.
 *
 * A quantity on the mat is a tuple of counts indexed by place:
 *   index 0 = units, 1 = tens, 2 = hundreds, 3 = thousands.
 * Counts may be in non-standard form (e.g. 12 units); only the exchange
 * turns them into standard form, and that is the lesson.
 */

export type Place = 0 | 1 | 2 | 3;
export type Counts = readonly [number, number, number, number];

export const UNITS: Place = 0;
export const TENS: Place = 1;
export const HUNDREDS: Place = 2;
export const THOUSANDS: Place = 3;

/** All places, low → high. */
export const PLACES: readonly Place[] = [0, 1, 2, 3];
export const EMPTY: Counts = [0, 0, 0, 0];
export const BASE = 10;
export const MAX_NUMBER = 9999;

/** Number ranges a parent can choose. */
export type MaxNumber = 10 | 100 | 1000 | 9999;
export const MAX_NUMBERS: readonly MaxNumber[] = [10, 100, 1000, 9999];

/**
 * Most items one column can hold when it is not the highest column.
 * 19 = one full group of ten plus nine: enough to need an exchange,
 * never enough to fill two groups.
 */
export const COLUMN_CAPACITY = 19;

export function isPlace(n: unknown): n is Place {
  return n === 0 || n === 1 || n === 2 || n === 3;
}

export function pow10(p: Place): number {
  return p === 0 ? 1 : p === 1 ? 10 : p === 2 ? 100 : 1000;
}

export function counts(units = 0, tens = 0, hundreds = 0, thousands = 0): Counts {
  return [units, tens, hundreds, thousands];
}

function assertCount(n: number): void {
  if (!Number.isInteger(n) || n < 0) throw new RangeError(`Invalid count: ${n}`);
}

function assertNumber(n: number, min = 0): void {
  if (!Number.isInteger(n) || n < min || n > MAX_NUMBER) {
    throw new RangeError(`Number out of range ${min}..${MAX_NUMBER}: ${n}`);
  }
}

/** Total value of the counts, standard form or not. */
export function compose(c: Counts): number {
  c.forEach(assertCount);
  return c[0] + c[1] * 10 + c[2] * 100 + c[3] * 1000;
}

/** Standard-form counts of a number: 1342 → [2, 4, 3, 1]. */
export function decompose(n: number): Counts {
  assertNumber(n);
  return [n % 10, Math.floor(n / 10) % 10, Math.floor(n / 100) % 10, Math.floor(n / 1000)];
}

/** True when no column holds 10 or more. */
export function isStandardForm(c: Counts): boolean {
  return c.every((n) => Number.isInteger(n) && n >= 0 && n < BASE);
}

/** Place-value cards of a number, high → low, zeros left out: 1042 → [1000, 40, 2]. */
export function placeValues(n: number): number[] {
  const c = decompose(n);
  const out: number[] = [];
  for (let p = 3; p >= 0; p--) {
    const d = c[p];
    if (d > 0) out.push(d * pow10(p as Place));
  }
  return out;
}

/** True for d·10^p with d in 1..9 and p a place (the cards in the Montessori set). */
export function isPlaceValueCard(v: number): boolean {
  if (!Number.isInteger(v) || v <= 0) return false;
  for (const p of PLACES) {
    const unit = pow10(p);
    if (v % unit === 0 && v / unit >= 1 && v / unit <= 9) return true;
  }
  return false;
}

/** Place of a card value: 300 → 2. Throws on a value that is not a card. */
export function placeOfCard(v: number): Place {
  for (const p of [3, 2, 1, 0] as Place[]) {
    const unit = pow10(p);
    if (v % unit === 0 && v / unit >= 1 && v / unit <= 9) return p;
  }
  throw new RangeError(`Not a place-value card: ${v}`);
}

export interface PlacedDigit {
  digit: number;
  place: Place;
}

/** Digits of a number with their places, high → low, inner zeros kept: 1042 → 1,0,4,2. */
export function digitsOf(n: number): PlacedDigit[] {
  assertNumber(n);
  const s = String(n);
  return s.split('').map((ch, i) => ({ digit: Number(ch), place: (s.length - 1 - i) as Place }));
}

/** Highest column available for a range: 10 → tens, 100 → hundreds, 1000 and 9999 → thousands. */
export function topPlace(max: MaxNumber): Place {
  return max === 10 ? 1 : max === 100 ? 2 : 3;
}

/** Columns shown on the mat for a range, high → low (thousands on the left). */
export function visiblePlaces(max: MaxNumber): Place[] {
  const top = topPlace(max);
  const out: Place[] = [];
  for (let p = top; p >= 0; p--) out.push(p as Place);
  return out;
}

/**
 * How many items column p can hold. The highest column holds at most 9:
 * there is no next category to exchange into.
 */
export function capacity(p: Place, top: Place = THOUSANDS): number {
  if (p > top) return 0;
  return p === top ? BASE - 1 : COLUMN_CAPACITY;
}

export function canAdd(c: Counts, p: Place, top: Place = THOUSANDS, k = 1): boolean {
  return k >= 0 && c[p] + k <= capacity(p, top);
}

function withCount(c: Counts, p: Place, n: number): Counts {
  const out = [c[0], c[1], c[2], c[3]] as [number, number, number, number];
  out[p] = n;
  return out;
}

/** Adds k items to column p. Throws past the column's capacity. */
export function add(c: Counts, p: Place, k = 1, top: Place = THOUSANDS): Counts {
  if (!canAdd(c, p, top, k)) throw new RangeError(`Column ${p} cannot take ${k} more`);
  return withCount(c, p, c[p] + k);
}

/** Removes k items from column p. Throws if the column holds fewer. */
export function remove(c: Counts, p: Place, k = 1): Counts {
  if (k < 0 || c[p] < k) throw new RangeError(`Column ${p} holds fewer than ${k}`);
  return withCount(c, p, c[p] - k);
}

export function sameCounts(a: Counts, b: Counts): boolean {
  return a[0] === b[0] && a[1] === b[1] && a[2] === b[2] && a[3] === b[3];
}

/** Column-wise sum, no carrying: the start of an addition (phase 2). */
export function sumCounts(a: Counts, b: Counts): Counts {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2], a[3] + b[3]];
}

/** Carries every column until standard form. Throws if the total exceeds 9999. */
export function normalize(c: Counts): Counts {
  return decompose(compose(c));
}
