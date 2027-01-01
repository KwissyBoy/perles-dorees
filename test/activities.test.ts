import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  checkBuild, checkCards, composeCards, counts, decompose, mulberry32, randomTarget, shuffledCards,
  superpose, superposeDigits,
} from '../src/logic/index.ts';
import type { MaxNumber } from '../src/logic/index.ts';

describe('checkBuild (standard-form validation)', () => {
  it('is correct only for the exact value in standard form', () => {
    assert.equal(checkBuild(1342, counts(2, 4, 3, 1)), 'correct');
  });
  it('does not accept the right value in non-standard form', () => {
    assert.equal(checkBuild(1342, counts(12, 3, 3, 1)), 'needs-exchange');
    assert.equal(checkBuild(10, counts(10)), 'needs-exchange');
    assert.equal(checkBuild(100, counts(0, 10)), 'needs-exchange');
  });
  it('reports other states without judging', () => {
    assert.equal(checkBuild(1342, counts()), 'empty');
    assert.equal(checkBuild(1342, counts(1, 4, 3, 1)), 'incomplete');
    assert.equal(checkBuild(5, counts(6)), 'incomplete');
  });
  it('accepts decompose(n) for every n', () => {
    for (let n = 1; n <= 9999; n += 7) assert.equal(checkBuild(n, decompose(n)), 'correct');
  });
});

describe('cards', () => {
  it('checkCards needs exactly the place values, in any order', () => {
    assert.equal(checkCards(1342, [2, 40, 1000, 300]), true);
    assert.equal(checkCards(1342, [1000, 300, 40]), false);
    assert.equal(checkCards(1342, [1000, 300, 40, 3]), false);
    assert.equal(checkCards(1042, [1000, 40, 2]), true);
    assert.equal(checkCards(1042, [1000, 0, 40, 2]), false);
  });
  it('composeCards refuses duplicates and non-cards', () => {
    assert.equal(composeCards([1000, 300, 40, 2]), 1342);
    assert.equal(composeCards([300, 200]), null);
    assert.equal(composeCards([11]), null);
    assert.equal(composeCards([]), 0);
  });
});

describe('superposition', () => {
  it('reads the number when stacked largest first', () => {
    assert.equal(superpose([1000, 300, 40, 2]), 1342);
    assert.equal(superpose([1000, 40, 2]), 1042);
  });
  it('hides digits when a larger card is laid on top', () => {
    assert.equal(superpose([2, 40, 300, 1000]), 1000);
    assert.equal(superpose([1000, 40, 300, 2]), 1302);
    assert.equal(superpose([300]), 300);
  });
  it('keeps the colour (place) of each visible digit', () => {
    assert.deepEqual(superposeDigits([1000, 300, 40, 2]).map((d) => [d.digit, d.place, d.card]), [
      [1, 3, 1000], [3, 2, 300], [4, 1, 40], [2, 0, 2],
    ]);
    assert.deepEqual(superposeDigits([1000, 2]).map((d) => d.card), [1000, 1000, 1000, 2]);
  });
});

describe('random targets', () => {
  it('stays in range and never repeats the previous number', () => {
    const rng = mulberry32(42);
    for (const max of [10, 100, 1000, 9999] as MaxNumber[]) {
      let prev: number | undefined;
      for (let i = 0; i < 2000; i++) {
        const n = randomTarget(max, rng, prev);
        assert.ok(Number.isInteger(n) && n >= 1 && n <= max, `${n} in 1..${max}`);
        assert.notEqual(n, prev);
        prev = n;
      }
    }
  });
  it('is deterministic for a seed', () => {
    const a = mulberry32(7);
    const b = mulberry32(7);
    for (let i = 0; i < 20; i++) assert.equal(randomTarget(9999, a), randomTarget(9999, b));
  });
  it('shuffled cards are never already in solved order', () => {
    const rng = mulberry32(3);
    for (let i = 0; i < 200; i++) {
      const cards = shuffledCards(1342, rng);
      assert.notEqual(cards.join(), '1000,300,40,2');
      assert.deepEqual([...cards].sort((x, y) => y - x), [1000, 300, 40, 2]);
    }
    assert.deepEqual(shuffledCards(7, rng), [7]);
  });
});
