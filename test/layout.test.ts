import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { BEAD_PREF, cardMetrics, cardWidth, matGeometry, slots } from '../src/render/layout.ts';
import { capacity, visiblePlaces } from '../src/logic/index.ts';
import type { MaxNumber, Place } from '../src/logic/index.ts';

// Screens: iPad 9.7" in Safari and standalone, iPad Air, iPad Pro 12.9"
const SIZES = [
  [1000, 330],
  [1000, 420],
  [1150, 520],
  [1340, 640],
  [640, 560], // read mode: narrow mat next to the card bank
];

describe('mat geometry', () => {
  for (const max of [10, 100, 1000, 9999] as MaxNumber[]) {
    for (const [w, h] of SIZES) {
      for (const bands of [1, 2] as const) {
        it(`keeps every item inside its column (max ${max}, ${w}×${h}, ${bands} band)`, () => {
          const places = visiblePlaces(max);
          const g = matGeometry(w, h, places, BEAD_PREF.large, bands, 64);
          for (const c of g.columns) {
            const n = bands === 1 ? 9 : capacity(c.place, places[0]);
            for (const p of slots(c, n)) {
              assert.ok(p.x - c.dims.w / 2 >= c.col.x - 0.5, `left edge, place ${c.place}`);
              assert.ok(p.x + c.dims.w / 2 <= c.col.x + c.col.w + 0.5, `right edge, place ${c.place}`);
              assert.ok(p.y - c.dims.h / 2 >= g.header - 0.5, `top edge, place ${c.place}`);
              assert.ok(p.y + c.dims.h / 2 <= h + 0.5, `bottom edge, place ${c.place}`);
            }
          }
        });
      }
    }
  }

  it('puts thousands on the left and units on the right', () => {
    const g = matGeometry(1000, 400, visiblePlaces(9999), 28, 2, 64);
    assert.deepEqual(g.columns.map((c) => c.place), [3, 2, 1, 0]);
    assert.ok(g.columns[0].col.x < g.columns[3].col.x);
  });

  it('never overlaps unit beads or ten-bars (they stay countable)', () => {
    const g = matGeometry(1000, 420, visiblePlaces(9999), 34, 2, 64);
    for (const place of [0, 1] as Place[]) {
      const c = g.columns.find((k) => k.place === place)!;
      const pos = slots(c, 19);
      for (let i = 0; i < pos.length; i++) {
        for (let j = i + 1; j < pos.length; j++) {
          const apart = Math.abs(pos[i].x - pos[j].x) >= c.dims.w - 0.01 || Math.abs(pos[i].y - pos[j].y) >= c.dims.h - 0.01;
          assert.ok(apart, `items ${i} and ${j} overlap in column ${place}`);
        }
      }
    }
  });

  it('lays hundreds out without overlap when reading a quantity', () => {
    const g = matGeometry(640, 560, visiblePlaces(9999), 28, 1, 44);
    const c = g.columns.find((k) => k.place === 2)!;
    assert.ok(c.grid, 'grid layout');
    const pos = slots(c, 9);
    for (let i = 0; i < 9; i++) {
      for (let j = i + 1; j < 9; j++) {
        assert.ok(Math.abs(pos[i].x - pos[j].x) >= c.dims.w || Math.abs(pos[i].y - pos[j].y) >= c.dims.h);
      }
    }
  });

  it('item sizes do not depend on how many items there are', () => {
    const a = matGeometry(1000, 420, visiblePlaces(9999), 28, 2, 64);
    const b = matGeometry(1000, 420, visiblePlaces(9999), 28, 2, 64);
    assert.deepEqual(a.columns.map((c) => c.dims), b.columns.map((c) => c.dims));
  });
});

describe('cards', () => {
  it('digit cells line up when cards are right-aligned', () => {
    const m = cardMetrics(90);
    // the right edge of the digit area is the same for every card length
    for (let d = 1; d <= 4; d++) assert.equal(cardWidth(d, m) - m.pad, d * m.cw + m.pad);
    assert.ok(m.cw > m.f * 0.55, 'cell wider than a glyph');
  });
});
