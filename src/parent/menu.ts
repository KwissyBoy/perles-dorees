/**
 * Hidden parent menu (text is fine here: it is for adults).
 * Every change is applied live and saved to localStorage by the app.
 */
import { LANGS, LANG_NAMES, format, strings } from '../i18n/strings.ts';
import type { Lang, Strings } from '../i18n/strings.ts';
import { MAX_NUMBERS } from '../logic/placeValue.ts';
import type { MaxNumber } from '../logic/placeValue.ts';
import { MIN_TEXT_CONTRAST, contrastRatio } from '../logic/contrast.ts';
import { ACTIVITIES, DEFAULT_SETTINGS, PRESETS, cloneSettings } from '../settings.ts';
import type { ActivityId, Colours, Settings } from '../settings.ts';
import { ICONS } from '../render/icons.ts';

export interface MenuHost {
  get(): Settings;
  set(next: Settings): void;
  onClose(): void;
}

const ACTIVITY_LABEL: Record<ActivityId, keyof Strings> = {
  free: 'aFree',
  build: 'aBuild',
  read: 'aRead',
  superpose: 'aSuperpose',
};
const ACTIVITY_ICON: Record<ActivityId, keyof typeof ICONS> = {
  free: 'free',
  build: 'build',
  read: 'read',
  superpose: 'superpose',
};

function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string> = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') el.className = v;
    else el.setAttribute(k, v);
  }
  for (const c of children) el.append(typeof c === 'string' ? document.createTextNode(c) : c);
  return el;
}

let uid = 0;

export class ParentMenu {
  private backdrop: HTMLDivElement | null = null;
  private panel: HTMLDivElement | null = null;
  private warnings: HTMLDivElement | null = null;
  private lastFocus: Element | null = null;

  private root: HTMLElement;
  private host: MenuHost;

  constructor(root: HTMLElement, host: MenuHost) {
    this.root = root;
    this.host = host;
  }

  get isOpen(): boolean {
    return !!this.backdrop;
  }

  open(): void {
    if (this.backdrop) return;
    this.lastFocus = document.activeElement;
    this.backdrop = h('div', { class: 'menu-backdrop' });
    this.backdrop.addEventListener('pointerdown', (e) => {
      if (e.target === this.backdrop) this.close();
    });
    this.root.appendChild(this.backdrop);
    this.render();
    document.addEventListener('keydown', this.onKey);
  }

  close(): void {
    if (!this.backdrop) return;
    document.removeEventListener('keydown', this.onKey);
    this.root.removeChild(this.backdrop);
    this.backdrop = null;
    this.panel = null;
    (this.lastFocus as HTMLElement | null)?.focus?.();
    this.host.onClose();
  }

  private onKey = (e: KeyboardEvent): void => {
    if (e.key === 'Escape') this.close();
  };

  private update(fn: (s: Settings) => void, rerender = true): void {
    const next = cloneSettings(this.host.get());
    fn(next);
    this.host.set(next);
    if (rerender) this.render();
    else this.refreshDynamic();
  }

  private render(): void {
    if (!this.backdrop) return;
    const scroll = this.panel?.scrollTop ?? 0;
    const s = this.host.get();
    const t = strings(s.lang);
    const title = h('h2', { id: 'menu-title' }, t.menuTitle);
    const close = h('button', { type: 'button', class: 'menu-close' }, t.close);
    close.addEventListener('click', () => this.close());

    this.warnings = h('div', { class: 'menu-warnings', 'aria-live': 'polite' });

    const panel = h(
      'div',
      { class: 'menu', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'menu-title', lang: s.lang },
      h('header', {}, title, close),
      h('p', { class: 'menu-intro' }, t.menuIntro),
      h(
        'section',
        {},
        h('h3', {}, t.sectionColours),
        this.colourRow('background', t.colourBackground, t),
        this.colourRow('mat', t.colourMat, t),
        this.colourRow('text', t.colourText, t),
        this.colourRow('beads', t.colourBeads, t),
        this.warnings,
      ),
      h(
        'section',
        {},
        h('h3', {}, t.sectionLayout),
        this.segmented(t.trayPosition, s.trayPosition, [
          ['bottom', t.trayBottom],
          ['left', t.trayLeft],
          ['right', t.trayRight],
        ], (v) => this.update((n) => (n.trayPosition = v as Settings['trayPosition']))),
        this.segmented(t.beadSize, s.beadSize, [
          ['small', t.sizeSmall],
          ['medium', t.sizeMedium],
          ['large', t.sizeLarge],
        ], (v) => this.update((n) => (n.beadSize = v as Settings['beadSize']))),
        this.segmented(t.cardColours, s.cardColours, [
          ['montessori', t.cardMontessori],
          ['monochrome', t.cardMonochrome],
        ], (v) => this.update((n) => (n.cardColours = v as Settings['cardColours']))),
        this.segmented(t.columnLabels, s.columnLabels, [
          ['dots', t.labelsDots],
          ['words', t.labelsWords],
        ], (v) => this.update((n) => (n.columnLabels = v as Settings['columnLabels']))),
      ),
      h(
        'section',
        {},
        h('h3', {}, t.sectionActivity),
        this.segmented(t.sound, s.sound ? 'on' : 'off', [
          ['on', t.on],
          ['off', t.off],
        ], (v) => this.update((n) => (n.sound = v === 'on'))),
        this.segmented(
          t.maxNumber,
          String(s.maxNumber),
          MAX_NUMBERS.map((m) => [String(m), m.toLocaleString(s.lang)] as [string, string]),
          (v) => this.update((n) => (n.maxNumber = Number(v) as MaxNumber)),
        ),
        this.activities(s, t),
        this.languageRow(s, t),
      ),
      h('section', {}, this.resetButton(t), h('p', { class: 'menu-about' }, t.about)),
    );
    this.backdrop.textContent = '';
    this.backdrop.appendChild(panel);
    this.panel = panel;
    panel.scrollTop = scroll;
    this.refreshDynamic();
    if (!scroll) close.focus();
  }

  private colourRow(key: keyof Colours, label: string, t: Strings): HTMLElement {
    const id = `c${++uid}`;
    const current = this.host.get().colours[key];
    const swatches = h('div', { class: 'swatches', role: 'radiogroup', 'aria-labelledby': `${id}-l` });
    for (const c of PRESETS[key]) {
      const b = h('button', {
        type: 'button',
        class: 'swatch',
        role: 'radio',
        'data-colour': c,
        'data-key': key,
        'aria-label': c,
        'aria-checked': String(c === current),
      });
      b.style.background = c;
      b.addEventListener('click', () => this.update((n) => (n.colours[key] = c), false));
      swatches.appendChild(b);
    }
    const input = h('input', { type: 'color', id, value: current, 'data-key': key, 'aria-label': `${label} — ${t.customColour}` });
    input.addEventListener('input', () => this.update((n) => (n.colours[key] = input.value), false));
    const custom = h('label', { class: 'custom-colour', title: t.customColour }, input);
    return h('div', { class: 'menu-row' }, h('span', { class: 'menu-label', id: `${id}-l` }, label), h('div', { class: 'menu-control' }, swatches, custom));
  }

  private segmented(label: string, current: string, options: [string, string][], onPick: (v: string) => void): HTMLElement {
    const id = `g${++uid}`;
    const group = h('div', { class: 'segmented', role: 'radiogroup', 'aria-labelledby': id });
    for (const [value, text] of options) {
      const b = h('button', { type: 'button', role: 'radio', 'aria-checked': String(value === current) }, text);
      b.addEventListener('click', () => {
        if (value !== current) onPick(value);
      });
      group.appendChild(b);
    }
    return h('div', { class: 'menu-row' }, h('span', { class: 'menu-label', id }, label), h('div', { class: 'menu-control' }, group));
  }

  private activities(s: Settings, t: Strings): HTMLElement {
    const list = h('div', { class: 'activity-list' });
    const enabledCount = ACTIVITIES.filter((a) => s.activities[a]).length;
    for (const a of ACTIVITIES) {
      const id = `a${++uid}`;
      const box = h('input', { type: 'checkbox', id });
      box.checked = s.activities[a];
      if (box.checked && enabledCount === 1) box.disabled = true;
      box.addEventListener('change', () => this.update((n) => (n.activities[a] = box.checked)));
      const icon = h('span', { class: 'activity-icon', 'aria-hidden': 'true' });
      icon.innerHTML = ICONS[ACTIVITY_ICON[a]];
      list.appendChild(h('label', { class: 'activity', for: id }, box, icon, t[ACTIVITY_LABEL[a]] as string));
    }
    const note = h('p', { class: 'menu-note' }, t.lastActivityNote);
    return h('div', { class: 'menu-row column' }, h('span', { class: 'menu-label' }, t.activitiesEnabled), list, note);
  }

  private languageRow(s: Settings, t: Strings): HTMLElement {
    const id = `l${++uid}`;
    const sel = h('select', { id });
    for (const l of LANGS) {
      const o = h('option', { value: l }, LANG_NAMES[l]);
      if (l === s.lang) o.selected = true;
      sel.appendChild(o);
    }
    sel.addEventListener('change', () => this.update((n) => (n.lang = sel.value as Lang)));
    return h('div', { class: 'menu-row' }, h('label', { class: 'menu-label', for: id }, t.language), h('div', { class: 'menu-control' }, sel));
  }

  private resetButton(t: Strings): HTMLElement {
    const b = h('button', { type: 'button', class: 'menu-reset' }, t.reset);
    b.addEventListener('click', () => {
      if (window.confirm(t.resetConfirm)) this.update((n) => Object.assign(n, cloneSettings(DEFAULT_SETTINGS)));
    });
    return b;
  }

  /** Updates the parts that change while a colour is being picked. */
  private refreshDynamic(): void {
    if (!this.panel || !this.warnings) return;
    const s = this.host.get();
    const t = strings(s.lang);
    this.panel.querySelectorAll<HTMLButtonElement>('.swatch').forEach((b) => {
      const key = b.dataset.key as keyof Colours;
      b.setAttribute('aria-checked', String(s.colours[key] === b.dataset.colour));
    });
    this.panel.querySelectorAll<HTMLInputElement>('input[type=color]').forEach((i) => {
      const key = i.dataset.key as keyof Colours;
      if (i.value !== s.colours[key]) i.value = s.colours[key];
    });
    this.warnings.textContent = '';
    const pairs: [string, string, string][] = [
      [t.pairTextBackground, s.colours.text, s.colours.background],
      [t.pairTextMat, s.colours.text, s.colours.mat],
    ];
    for (const [pair, a, b] of pairs) {
      const ratio = contrastRatio(a, b);
      if (ratio >= MIN_TEXT_CONTRAST) continue;
      const shown = (Math.floor(ratio * 10) / 10).toLocaleString(s.lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
      this.warnings.appendChild(
        h('p', { class: 'menu-warning', role: 'alert' }, '⚠ ', format(t.contrastWarning, { pair, ratio: shown })),
      );
    }
  }
}
