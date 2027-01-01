import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  breakDown, canBreakDown, canExchangeUp, compose, counts, exchangeUp, exchangeablePlaces, isStandardForm,
} from '../src/logic/index.ts';
import type { Counts, Place } from '../src/logic/index.ts';

describe('exchange up (10 → 1)', () => {
  it('turns ten units into one ten', () => {
    assert.deepEqual(exchangeUp(counts(12, 3), 0), [2, 4, 0, 0]);
  });
  it('works for tens → hundred and hundreds → thousand', () => {
    assert.deepEqual(exchangeUp(counts(0, 10), 1), [0, 0, 1, 0]);
    assert.deepEqual(exchangeUp(counts(0, 0, 15, 2), 2), [0, 0, 5, 3]);
  });
  it('keeps the value', () => {
    const c = counts(17, 11, 10, 0);
    for (const p of [0, 1, 2] as Place[]) assert.equal(compose(exchangeUp(c, p)), compose(c));
  });
  it('needs at least ten', () => {
    assert.equal(canExchangeUp(counts(9), 0), false);
    assert.throws(() => exchangeUp(counts(9), 0), RangeError);
  });
  it('cannot exchange out of the top column', () => {
    assert.equal(canExchangeUp(counts(0, 0, 0, 9), 3), false);
    assert.equal(canExchangeUp(counts(0, 10), 1, 1), false); // range 10: tens is the top
  });
  it('cannot overflow the next column', () => {
    assert.equal(canExchangeUp(counts(0, 0, 10, 9), 2), false); // thousands already at 9
    assert.equal(canExchangeUp(counts(10, 19), 0), false);
  });
  it('lists the columns that show an exchange button', () => {
    assert.deepEqual(exchangeablePlaces(counts(10, 3, 12, 1)), [0, 2]);
    assert.deepEqual(exchangeablePlaces(counts(1, 2, 3, 4)), []);
  });
  it('repeated exchanges always reach standard form', () => {
    let c: Counts = counts(19, 19, 19, 0);
    let guard = 0;
    while (!isStandardForm(c) && guard++ < 20) {
      const p = exchangeablePlaces(c)[0];
      c = exchangeUp(c, p);
    }
    assert.ok(isStandardForm(c));
    assert.equal(compose(c), 19 + 190 + 1900);
  });
});

describe('break down (1 → 10)', () => {
  it('turns one ten into ten units', () => {
    assert.deepEqual(breakDown(counts(3, 2), 1), [13, 1, 0, 0]);
  });
  it('works for thousand → hundreds and hundred → tens', () => {
    assert.deepEqual(breakDown(counts(0, 0, 0, 1), 3), [0, 0, 10, 0]);
    assert.deepEqual(breakDown(counts(0, 5, 2), 2), [0, 15, 1, 0]);
  });
  it('keeps the value', () => {
    const c = counts(4, 5, 6, 7);
    for (const p of [1, 2, 3] as Place[]) assert.equal(compose(breakDown(c, p)), compose(c));
  });
  it('cannot break units or an empty column', () => {
    assert.equal(canBreakDown(counts(5), 0), false);
    assert.equal(canBreakDown(counts(0, 0), 1), false);
    assert.throws(() => breakDown(counts(5), 0), RangeError);
  });
  it('cannot overflow the lower column', () => {
    assert.equal(canBreakDown(counts(10, 1), 1), false); // 10 + 10 > 19
    assert.equal(canBreakDown(counts(9, 1), 1), true);
  });
  it('ignores columns above the range', () => {
    assert.equal(canBreakDown(counts(0, 0, 1), 2, 1), false);
  });
  it('is the inverse of exchange up', () => {
    const c = counts(3, 4, 5, 6);
    for (const p of [1, 2, 3] as Place[]) {
      const down = breakDown(c, p);
      assert.deepEqual(exchangeUp(down, (p - 1) as Place), c);
    }
  });
});
