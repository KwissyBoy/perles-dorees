/**
 * Parent settings: schema, defaults, validation and persistence.
 * Storage is injected so this module runs (and is tested) without a browser.
 * Everything stays in localStorage on the device.
 */
import { DEFAULT_LANG, LANGS } from './i18n/strings.ts';
import type { Lang } from './i18n/strings.ts';
import type { MaxNumber } from './logic/placeValue.ts';
import { MAX_NUMBERS } from './logic/placeValue.ts';
import { isHexColor, normalizeHex } from './logic/contrast.ts';

export type ActivityId = 'free' | 'build' | 'read' | 'superpose';
export const ACTIVITIES: readonly ActivityId[] = ['free', 'build', 'read', 'superpose'];

export type TrayPosition = 'bottom' | 'left' | 'right';
export type BeadSize = 'small' | 'medium' | 'large';
export type CardColours = 'montessori' | 'monochrome';
export type ColumnLabels = 'dots' | 'words';

export interface Colours {
  background: string;
  mat: string;
  text: string;
  beads: string;
}

export interface Settings {
  version: 1;
  lang: Lang;
  colours: Colours;
  trayPosition: TrayPosition;
  beadSize: BeadSize;
  cardColours: CardColours;
  columnLabels: ColumnLabels;
  sound: boolean;
  maxNumber: MaxNumber;
  activities: Record<ActivityId, boolean>;
  lastActivity: ActivityId;
}

export const DEFAULT_SETTINGS: Settings = {
  version: 1,
  lang: DEFAULT_LANG,
  colours: {
    background: '#f6f1e7',
    mat: '#dfe6d8',
    text: '#1f2933',
    beads: '#e0a526',
  },
  trayPosition: 'bottom',
  beadSize: 'medium',
  cardColours: 'montessori',
  columnLabels: 'dots',
  sound: true,
  maxNumber: 1000,
  activities: { free: true, build: true, read: true, superpose: true },
  lastActivity: 'free',
};

/** Preset swatches offered in the parent menu. */
export const PRESETS: Record<keyof Colours, readonly string[]> = {
  background: ['#f6f1e7', '#ffffff', '#eceff1', '#e3eef7', '#e8f0e3', '#263238'],
  mat: ['#dfe6d8', '#e8dcc4', '#d7e3ec', '#ffffff', '#3e5c76', '#37474f'],
  text: ['#1f2933', '#000000', '#3b2f2f', '#0b3d91', '#ffffff', '#f5f5f5'],
  beads: ['#e0a526', '#f2c94c', '#d4881e', '#c0c7cf', '#b07a4a', '#e57373'],
};

export const STORAGE_KEY = 'golden-beads.settings.v1';

function pick<T>(value: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.includes(value as T) ? (value as T) : fallback;
}

function colour(value: unknown, fallback: string): string {
  return isHexColor(value) ? (normalizeHex(value) as string) : fallback;
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/**
 * Turns anything (old versions, hand-edited storage, garbage) into valid
 * settings: unknown keys are dropped, invalid values fall back to defaults,
 * and at least one activity always stays enabled.
 */
export function sanitizeSettings(raw: unknown): Settings {
  const d = DEFAULT_SETTINGS;
  const r = isObject(raw) ? raw : {};
  const c = isObject(r.colours) ? r.colours : {};
  const a = isObject(r.activities) ? r.activities : {};

  const activities = {} as Record<ActivityId, boolean>;
  for (const id of ACTIVITIES) activities[id] = typeof a[id] === 'boolean' ? (a[id] as boolean) : d.activities[id];
  if (!ACTIVITIES.some((id) => activities[id])) activities.free = true;

  let lastActivity = pick<ActivityId>(r.lastActivity, ACTIVITIES, d.lastActivity);
  if (!activities[lastActivity]) lastActivity = ACTIVITIES.find((id) => activities[id]) as ActivityId;

  return {
    version: 1,
    lang: pick<Lang>(r.lang, LANGS, d.lang),
    colours: {
      background: colour(c.background, d.colours.background),
      mat: colour(c.mat, d.colours.mat),
      text: colour(c.text, d.colours.text),
      beads: colour(c.beads, d.colours.beads),
    },
    trayPosition: pick<TrayPosition>(r.trayPosition, ['bottom', 'left', 'right'], d.trayPosition),
    beadSize: pick<BeadSize>(r.beadSize, ['small', 'medium', 'large'], d.beadSize),
    cardColours: pick<CardColours>(r.cardColours, ['montessori', 'monochrome'], d.cardColours),
    columnLabels: pick<ColumnLabels>(r.columnLabels, ['dots', 'words'], d.columnLabels),
    sound: typeof r.sound === 'boolean' ? r.sound : d.sound,
    maxNumber: pick<MaxNumber>(r.maxNumber, MAX_NUMBERS, d.maxNumber),
    activities,
    lastActivity,
  };
}

/** Minimal slice of the Web Storage API, so tests can pass a Map-backed fake. */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function loadSettings(store: KeyValueStore | null): Settings {
  if (!store) return sanitizeSettings(null);
  try {
    const text = store.getItem(STORAGE_KEY);
    return sanitizeSettings(text ? JSON.parse(text) : null);
  } catch {
    return sanitizeSettings(null);
  }
}

/** Returns false when storage is unavailable or full; the app keeps working in memory. */
export function saveSettings(store: KeyValueStore | null, s: Settings): boolean {
  if (!store) return false;
  try {
    store.setItem(STORAGE_KEY, JSON.stringify(s));
    return true;
  } catch {
    return false;
  }
}

export function cloneSettings(s: Settings): Settings {
  return sanitizeSettings(JSON.parse(JSON.stringify(s)));
}
