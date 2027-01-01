/**
 * Activity rules — validation and number generation. Pure functions.
 */
import type { Counts, MaxNumber, Place } from './placeValue.ts';
import {
  compose,
  isPlaceValueCard,
  isStandardForm,
  placeOfCard,
  placeValues,
  pow10,
} from './placeValue.ts';

/**
 * Internal verdict on a build. The child never sees it: only 'correct'
 * lights the mat, everything else simply stays as it is.
 */
export type Verdict = 'empty' | 'incomplete' | 'needs-exchange' | 'correct';

export function checkBuild(target: number, built: Counts): Verdict {
  const value = compose(built);
  if (value === 0) return target === 0 ? 'correct' : 'empty';
  if (value !== target) return 'incomplete';
  return isStandardForm(built) ? 'correct' : 'needs-exchange';
}

/** True when the picked cards are exactly the place-value cards of the target. */
export function checkCards(target: number, picked: readonly number[]): boolean {
  const want = placeValues(target);
  if (picked.length !== want.length) return false;
  const got = [...picked].sort((a, b) => b - a);
  return got.every((v, i) => v === want[i]);
}

/**
 * Value of a set of cards laid together, or null when they cannot form one
 * number (a value that is not a card, or two cards of the same place).
 */
export function composeCards(cards: readonly number[]): number | null {
  const seen = new Set<Place>();
  let total = 0;
  for (const v of cards) {
    if (!isPlaceValueCard(v)) return null;
    const p = placeOfCard(v);
    if (seen.has(p)) return null;
    seen.add(p);
    total += v;
  }
  return total;
}

/** Number of digits printed on a card: 300 → 3. */
export function cardLength(v: number): number {
  return placeOfCard(v) + 1;
}

/**
 * What can be read after stacking cards right-aligned, in the given order
 * (later cards on top). Each card hides the digits under it, zeros included,
 * so the order matters exactly as with the paper cards:
 *   [1000, 300, 40, 2] → 1342,   [2, 40, 300, 1000] → 1000.
 */
export function superpose(order: readonly number[]): number {
  const digits = [0, 0, 0, 0];
  for (const v of order) {
    const len = cardLength(v);
    const s = String(v);
    for (let i = 0; i < len; i++) digits[len - 1 - i] = Number(s[i]);
  }
  return digits[0] + digits[1] * 10 + digits[2] * 100 + digits[3] * 1000;
}

/** Visible place of every digit of a stack, high → low, with the card that shows it. */
export function superposeDigits(order: readonly number[]): { digit: number; place: Place; card: number }[] {
  const shown: ({ digit: number; card: number } | null)[] = [null, null, null, null];
  for (const v of order) {
    const len = cardLength(v);
    const s = String(v);
    for (let i = 0; i < len; i++) shown[len - 1 - i] = { digit: Number(s[i]), card: v };
  }
  const out: { digit: number; place: Place; card: number }[] = [];
  for (let p = 3; p >= 0; p--) {
    const d = shown[p];
    if (d) out.push({ digit: d.digit, place: p as Place, card: d.card });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Random numbers (seedable, so tests are deterministic)

export type Rng = () => number;

/** Small, fast, seedable PRNG. Returns floats in [0, 1). */
export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randomInt(rng: Rng, min: number, max: number): number {
  return min + Math.floor(rng() * (max - min + 1));
}

/**
 * A target in 1..max, never the same as `previous`.
 * For ranges above 10, half the targets use every column of the range so the
 * child meets all categories often; the other half are uniform in the range.
 */
export function randomTarget(max: MaxNumber, rng: Rng, previous?: number): number {
  for (let attempt = 0; attempt < 50; attempt++) {
    let n: number;
    if (max === 10 || rng() < 0.5) {
      n = randomInt(rng, 1, max);
    } else {
      const top = max === 100 ? 1 : max === 1000 ? 2 : 3; // highest place with a free digit
      n = 0;
      for (let p = 0; p <= top; p++) n += randomInt(rng, p === top ? 1 : 0, 9) * pow10(p as Place);
    }
    if (n !== previous) return n;
  }
  return previous === 1 ? 2 : 1;
}

/** Fisher–Yates shuffle into a new array. */
export function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

/**
 * A shuffled order for the superposition cards that is never already the
 * solved order (largest first), so the child always does the stacking.
 */
export function shuffledCards(target: number, rng: Rng): number[] {
  const cards = placeValues(target);
  if (cards.length < 2) return cards;
  for (let i = 0; i < 20; i++) {
    const s = shuffle(cards, rng);
    if (s.some((v, k) => v !== cards[k])) return s;
  }
  return [...cards].reverse();
}
