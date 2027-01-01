import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  add, canAdd, capacity, compose, counts, decompose, digitsOf, isPlaceValueCard, isStandardForm,
  normalize, placeOfCard, placeValues, remove, sumCounts, topPlace, visiblePlaces,
} from '../src/logic/index.ts';

describe('compose / decompose', () => {
  it('composes standard counts', () => {
    assert.equal(compose(counts(2, 4, 3, 1)), 1342);
    assert.equal(compose(counts()), 0);
    assert.equal(compose(counts(9, 9, 9, 9)), 9999);
  });
  it('composes non-standard counts to their true value', () => {
    assert.equal(compose(counts(12)), 12);
    assert.equal(compose(counts(10, 10, 10)), 1110);
    assert.equal(compose(counts(19, 19, 19, 9)), 11109);
  });
  it('decomposes into standard form', () => {
    assert.deepEqual(decompose(1342), [2, 4, 3, 1]);
    assert.deepEqual(decompose(1042), [2, 4, 0, 1]);
    assert.deepEqual(decompose(10), [0, 1, 0, 0]);
    assert.deepEqual(decompose(0), [0, 0, 0, 0]);
    assert.deepEqual(decompose(9999), [9, 9, 9, 9]);
  });
  it('round-trips every number 0..9999', () => {
    for (let n = 0; n <= 9999; n++) {
      const c = decompose(n);
      assert.equal(compose(c), n);
      assert.ok(isStandardForm(c));
    }
  });
  it('rejects invalid input', () => {
    assert.throws(() => decompose(-1), RangeError);
    assert.throws(() => decompose(10000), RangeError);
    assert.throws(() => decompose(1.5), RangeError);
    assert.throws(() => compose(counts(-1)), RangeError);
    assert.throws(() => compose(counts(0.5)), RangeError);
  });
});

describe('standard form', () => {
  it('is true only when every column is below ten', () => {
    assert.equal(isStandardForm(counts(9, 9, 9, 9)), true);
    assert.equal(isStandardForm(counts(0)), true);
    assert.equal(isStandardForm(counts(10)), false);
    assert.equal(isStandardForm(counts(0, 0, 0, 10)), false);
    assert.equal(isStandardForm(counts(2, 14, 3, 1)), false);
  });
  it('normalize carries into standard form', () => {
    assert.deepEqual(normalize(counts(12, 13, 0, 0)), [2, 4, 1, 0]);
    assert.deepEqual(normalize(counts(19, 19, 19, 7)), [9, 0, 1, 9]); // 9109
    assert.throws(() => normalize(counts(0, 0, 0, 10)), RangeError);
  });
  it('sumCounts adds column-wise without carrying', () => {
    assert.deepEqual(sumCounts(counts(7, 5), counts(6, 8)), [13, 13, 0, 0]);
  });
});

describe('cards and digits', () => {
  it('lists place values high to low, zeros left out', () => {
    assert.deepEqual(placeValues(1342), [1000, 300, 40, 2]);
    assert.deepEqual(placeValues(1042), [1000, 40, 2]);
    assert.deepEqual(placeValues(10), [10]);
    assert.deepEqual(placeValues(0), []);
  });
  it('recognises place-value cards', () => {
    for (const v of [1, 9, 10, 90, 100, 900, 1000, 9000]) assert.ok(isPlaceValueCard(v), String(v));
    for (const v of [0, 11, 110, 1100, 10000, -10, 2.5]) assert.equal(isPlaceValueCard(v), false, String(v));
    assert.equal(placeOfCard(300), 2);
    assert.equal(placeOfCard(7), 0);
    assert.throws(() => placeOfCard(110), RangeError);
  });
  it('gives digits with their places', () => {
    assert.deepEqual(digitsOf(1042), [
      { digit: 1, place: 3 }, { digit: 0, place: 2 }, { digit: 4, place: 1 }, { digit: 2, place: 0 },
    ]);
  });
});

describe('ranges and capacity', () => {
  it('maps ranges to columns', () => {
    assert.equal(topPlace(10), 1);
    assert.equal(topPlace(100), 2);
    assert.equal(topPlace(1000), 3);
    assert.equal(topPlace(9999), 3);
    assert.deepEqual(visiblePlaces(10), [1, 0]);
    assert.deepEqual(visiblePlaces(9999), [3, 2, 1, 0]);
  });
  it('lets lower columns overflow to 19 but caps the top column at 9', () => {
    assert.equal(capacity(0, 3), 19);
    assert.equal(capacity(3, 3), 9);
    assert.equal(capacity(1, 1), 9);
    assert.equal(capacity(2, 1), 0);
  });
  it('add and remove respect capacity and never go negative', () => {
    let c = counts();
    for (let i = 0; i < 19; i++) c = add(c, 0);
    assert.equal(c[0], 19);
    assert.equal(canAdd(c, 0), false);
    assert.throws(() => add(c, 0), RangeError);
    assert.throws(() => add(counts(0, 0, 0, 9), 3), RangeError);
    assert.deepEqual(remove(counts(3), 0, 2), [1, 0, 0, 0]);
    assert.throws(() => remove(counts(), 0), RangeError);
  });
  it('never mutates its input', () => {
    const c = counts(1, 2, 3, 4);
    add(c, 0);
    remove(c, 3);
    assert.deepEqual(c, [1, 2, 3, 4]);
  });
});
