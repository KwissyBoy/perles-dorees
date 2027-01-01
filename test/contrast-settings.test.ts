import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { contrastRatio, meetsTextContrast, normalizeHex, parseHex } from '../src/logic/index.ts';
import {
  DEFAULT_SETTINGS, PRESETS, STORAGE_KEY, loadSettings, sanitizeSettings, saveSettings,
} from '../src/settings.ts';
import type { KeyValueStore } from '../src/settings.ts';

const close = (a: number, b: number) => Math.abs(a - b) < 0.01;

describe('contrast', () => {
  it('matches WCAG reference values', () => {
    assert.ok(close(contrastRatio('#000000', '#ffffff'), 21));
    assert.ok(close(contrastRatio('#fff', '#fff'), 1));
    assert.ok(close(contrastRatio('#777777', '#ffffff'), 4.48));
    assert.equal(contrastRatio('#123456', '#abcdef'), contrastRatio('#abcdef', '#123456'));
  });
  it('parses and normalises hex colours', () => {
    assert.deepEqual(parseHex('#0f8'), { r: 0, g: 255, b: 136 });
    assert.equal(parseHex('red'), null);
    assert.equal(normalizeHex('#ABC'), '#aabbcc');
    assert.throws(() => contrastRatio('nope', '#fff'), TypeError);
  });
  it('default colours pass 4.5:1 for text on background and on mat', () => {
    const c = DEFAULT_SETTINGS.colours;
    assert.ok(meetsTextContrast(c.text, c.background));
    assert.ok(meetsTextContrast(c.text, c.mat));
  });
  it('Montessori card colours are readable on white cards', () => {
    for (const col of ['#1b7a3e', '#c62828', '#1565c0']) assert.ok(meetsTextContrast(col, '#ffffff'), col);
  });
});

function memoryStore(): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => (data.has(k) ? (data.get(k) as string) : null),
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

describe('settings', () => {
  it('falls back to defaults for garbage', () => {
    assert.deepEqual(sanitizeSettings(null), DEFAULT_SETTINGS);
    assert.deepEqual(sanitizeSettings('x'), DEFAULT_SETTINGS);
    const s = sanitizeSettings({ maxNumber: 42, trayPosition: 'top', colours: { mat: 'blue', text: '#FFF' } });
    assert.equal(s.maxNumber, DEFAULT_SETTINGS.maxNumber);
    assert.equal(s.trayPosition, 'bottom');
    assert.equal(s.colours.mat, DEFAULT_SETTINGS.colours.mat);
    assert.equal(s.colours.text, '#ffffff');
  });
  it('always keeps one activity enabled and a valid last activity', () => {
    const s = sanitizeSettings({ activities: { free: false, build: false, read: false, superpose: false } });
    assert.equal(s.activities.free, true);
    const t = sanitizeSettings({ activities: { free: false }, lastActivity: 'free' });
    assert.equal(t.lastActivity, 'build');
  });
  it('round-trips through storage', () => {
    const store = memoryStore();
    const s = sanitizeSettings({ ...DEFAULT_SETTINGS, maxNumber: 100, sound: false, trayPosition: 'left' });
    assert.ok(saveSettings(store, s));
    assert.ok(store.data.has(STORAGE_KEY));
    assert.deepEqual(loadSettings(store), s);
  });
  it('survives broken JSON and missing storage', () => {
    const store = memoryStore();
    store.setItem(STORAGE_KEY, '{not json');
    assert.deepEqual(loadSettings(store), DEFAULT_SETTINGS);
    assert.deepEqual(loadSettings(null), DEFAULT_SETTINGS);
    assert.equal(saveSettings(null, DEFAULT_SETTINGS), false);
  });
  it('presets are valid colours', () => {
    for (const list of Object.values(PRESETS)) for (const c of list) assert.ok(parseHex(c), c);
  });
});
