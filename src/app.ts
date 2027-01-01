/**
 * App shell: toolbar (icons only), stage, drag layer, theme, settings,
 * activity switching, the hidden parent menu.
 */
import { mulberry32 } from './logic/activities.ts';
import { strings } from './i18n/strings.ts';
import type { Strings } from './i18n/strings.ts';
import { ACTIVITIES, cloneSettings, loadSettings, saveSettings } from './settings.ts';
import type { ActivityId, KeyValueStore, Settings } from './settings.ts';
import { Pointers } from './input/drag.ts';
import { SpriteFactory } from './render/sprites.ts';
import type { CardStyle } from './render/cards.ts';
import { Chime, onTap } from './render/feedback.ts';
import { iconButton } from './render/icons.ts';
import type { IconName } from './render/icons.ts';
import { mix } from './render/colour.ts';
import { onReducedMotionChange } from './render/motion.ts';
import type { Rect } from './render/layout.ts';
import { GAP } from './render/layout.ts';
import type { Mode, ModeContext } from './modes/common.ts';
import { FreePlay } from './modes/freePlay.ts';
import { BuildNumber } from './modes/buildNumber.ts';
import { ReadBeads } from './modes/readBeads.ts';
import { Superpose } from './modes/superpose.ts';
import { ParentMenu } from './parent/menu.ts';
import { attachLongPress } from './parent/longPress.ts';

const TOOLBAR_H = 76;
const ICON_OF: Record<ActivityId, IconName> = { free: 'free', build: 'build', read: 'read', superpose: 'superpose' };
const LABEL_OF: Record<ActivityId, keyof Strings> = { free: 'aFree', build: 'aBuild', read: 'aRead', superpose: 'aSuperpose' };

function storage(): KeyValueStore | null {
  try {
    const s = window.localStorage;
    const k = '__probe__';
    s.setItem(k, '1');
    s.removeItem(k);
    return s;
  } catch {
    return null; // private mode or disabled: settings live in memory only
  }
}

export class App {
  private store = storage();
  private settings: Settings = loadSettings(this.store);
  private sprites: SpriteFactory;
  private pointers = new Pointers();
  private chime = new Chime();
  private modes: Record<ActivityId, Mode>;
  private current: Mode;
  private toolbar: HTMLDivElement;
  private modeBar: HTMLDivElement;
  private actionBtn: HTMLButtonElement | null = null;
  private gear: HTMLButtonElement;
  private stage: HTMLDivElement;
  private dragLayer: HTMLDivElement;
  private safeProbe: HTMLDivElement;
  private menu: ParentMenu;
  private layoutQueued = false;

  constructor(root: HTMLElement) {
    this.sprites = new SpriteFactory(this.settings.colours.beads, this.dpr());
    this.chime.enabled = this.settings.sound;

    this.safeProbe = document.createElement('div');
    this.safeProbe.className = 'safe-probe';
    this.toolbar = document.createElement('div');
    this.toolbar.className = 'toolbar';
    this.modeBar = document.createElement('div');
    this.modeBar.className = 'mode-bar';
    this.toolbar.appendChild(this.modeBar);
    this.gear = iconButton('gear', '', 'gear');
    this.gear.insertAdjacentHTML(
      'beforeend',
      '<svg class="ring" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="29"/></svg>',
    );
    attachLongPress(this.gear, () => this.menu.open());
    this.stage = document.createElement('div');
    this.stage.className = 'stage';
    this.dragLayer = document.createElement('div');
    this.dragLayer.className = 'drag-layer';
    const rotate = document.createElement('div');
    rotate.className = 'rotate';
    rotate.setAttribute('role', 'img');
    rotate.innerHTML = iconButton('rotate', '').innerHTML;
    rotate.id = 'rotate';
    const menuRoot = document.createElement('div');
    menuRoot.className = 'menu-root';
    root.append(this.safeProbe, this.stage, this.toolbar, this.dragLayer, rotate);
    // outside #app: the child area blocks all touch gestures, the menu must scroll
    document.body.appendChild(menuRoot);
    this.toolbar.appendChild(this.gear);

    const ctx: ModeContext = {
      stage: this.stage,
      dragLayer: this.dragLayer,
      pointers: this.pointers,
      settings: () => this.settings,
      strings: () => strings(this.settings.lang),
      sprites: () => this.sprites,
      cardStyle: (): CardStyle => ({
        mode: this.settings.cardColours,
        text: this.settings.colours.text,
        background: this.settings.colours.background,
      }),
      rng: mulberry32((Date.now() ^ (Math.random() * 0x7fffffff)) >>> 0),
      chime: this.chime,
      hintAction: (on) => this.actionBtn?.classList.toggle('hint', on),
    };
    this.modes = {
      free: new FreePlay(ctx),
      build: new BuildNumber(ctx),
      read: new ReadBeads(ctx),
      superpose: new Superpose(ctx),
    };
    this.menu = new ParentMenu(menuRoot, {
      get: () => this.settings,
      set: (next) => this.applySettings(next),
      onClose: () => this.queueLayout(),
    });

    this.current = this.modes[this.firstAvailable(this.settings.lastActivity)];
    this.applyTheme();
    this.buildToolbar();
    this.current.mount();
    this.layout();

    // audio may only start after a gesture (iOS)
    window.addEventListener('pointerdown', () => this.chime.unlock(), { capture: true, passive: true });
    window.addEventListener('resize', () => this.queueLayout());
    window.addEventListener('orientationchange', () => setTimeout(() => this.queueLayout(), 120));
    onReducedMotionChange(() => this.remount());
    // no pinch-zoom / double-tap zoom / callouts on the child's screen
    document.addEventListener('gesturestart', (e) => e.preventDefault());
    document.addEventListener('dblclick', (e) => e.preventDefault());
  }

  private dpr(): number {
    return Math.min(2, window.devicePixelRatio || 1);
  }

  private get t(): Strings {
    return strings(this.settings.lang);
  }

  /** Activities shown in the toolbar. Superposition needs at least two cards, so not with range 10. */
  private available(): ActivityId[] {
    const s = this.settings;
    const list = ACTIVITIES.filter((id) => s.activities[id] && !(id === 'superpose' && s.maxNumber === 10));
    return list.length ? list : ['free'];
  }

  private firstAvailable(preferred: ActivityId): ActivityId {
    const list = this.available();
    return list.indexOf(preferred) >= 0 ? preferred : list[0];
  }

  // -------------------------------------------------------------------------

  private applyTheme(): void {
    const c = this.settings.colours;
    const st = document.documentElement.style;
    st.setProperty('--bg', c.background);
    st.setProperty('--mat', c.mat);
    st.setProperty('--text', c.text);
    st.setProperty('--mat-line', mix(c.mat, c.text, 0.18));
    st.setProperty('--mat-tint', mix(c.mat, '#ffffff', 0.35));
    st.setProperty('--tray', mix(c.background, c.mat, 0.45));
    st.setProperty('--ui', mix(c.background, c.text, 0.1));
    document.documentElement.lang = this.settings.lang;
    document.title = this.t.appName;
    const meta = document.querySelector('meta[name=theme-color]');
    meta?.setAttribute('content', c.background);
  }

  private buildToolbar(): void {
    const t = this.t;
    this.modeBar.textContent = '';
    const list = this.available();
    for (const id of list) {
      const b = iconButton(ICON_OF[id], t[LABEL_OF[id]] as string, 'mode-btn');
      b.setAttribute('aria-pressed', String(id === this.current.id));
      if (list.length === 1) b.style.visibility = 'hidden';
      onTap(b, () => this.switchTo(id));
      this.modeBar.appendChild(b);
    }
    this.actionBtn?.parentNode?.removeChild(this.actionBtn);
    this.actionBtn = null;
    const action = this.current.action;
    if (action) {
      const b = iconButton(action === 'new' ? 'dice' : 'clear', action === 'new' ? t.aNew : t.aClear, 'action-btn');
      onTap(b, () => {
        b.classList.remove('hint');
        this.current.doAction();
      });
      this.toolbar.insertBefore(b, this.gear);
      this.actionBtn = b;
    }
    this.gear.setAttribute('aria-label', t.aSettings);
    const rotate = document.getElementById('rotate');
    rotate?.setAttribute('aria-label', t.aRotate);
  }

  private switchTo(id: ActivityId): void {
    if (id === this.current.id) return;
    this.pointers.cancelAll();
    this.current.unmount();
    this.current = this.modes[id];
    this.settings = { ...this.settings, lastActivity: id };
    saveSettings(this.store, this.settings);
    this.buildToolbar();
    this.current.mount();
    this.layout();
  }

  private remount(): void {
    this.pointers.cancelAll();
    this.current.unmount();
    this.current = this.modes[this.firstAvailable(this.current.id)];
    this.buildToolbar();
    this.current.mount();
    this.layout();
  }

  applySettings(next: Settings): void {
    const prev = this.settings;
    this.settings = cloneSettings(next);
    saveSettings(this.store, this.settings);
    this.chime.enabled = this.settings.sound;
    if (prev.colours.beads !== this.settings.colours.beads) {
      this.sprites = new SpriteFactory(this.settings.colours.beads, this.dpr());
    }
    if (prev.maxNumber !== this.settings.maxNumber) {
      for (const m of Object.values(this.modes)) m.reset();
    }
    this.applyTheme();
    this.remount();
  }

  // -------------------------------------------------------------------------
  // layout

  private safeInsets(): { t: number; r: number; b: number; l: number } {
    const cs = getComputedStyle(this.safeProbe);
    const px = (v: string) => parseFloat(v) || 0;
    return { t: px(cs.paddingTop), r: px(cs.paddingRight), b: px(cs.paddingBottom), l: px(cs.paddingLeft) };
  }

  private queueLayout(): void {
    if (this.layoutQueued) return;
    this.layoutQueued = true;
    requestAnimationFrame(() => {
      this.layoutQueued = false;
      this.layout();
    });
  }

  private lastDpr = 0;

  private layout(): void {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    if (this.dpr() !== this.lastDpr) {
      this.lastDpr = this.dpr();
      this.sprites = new SpriteFactory(this.settings.colours.beads, this.dpr());
    }
    const s = this.safeInsets();
    const pad = GAP * 1.5;
    Object.assign(this.toolbar.style, {
      left: `${s.l + pad}px`,
      top: `${s.t + 6}px`,
      width: `${vw - s.l - s.r - pad * 2}px`,
      height: `${TOOLBAR_H}px`,
    });
    const top = s.t + 6 + TOOLBAR_H + 4;
    const content: Rect = {
      x: s.l + pad,
      y: top,
      w: vw - s.l - s.r - pad * 2,
      h: vh - top - s.b - pad,
    };
    if (content.w < 200 || content.h < 200) return;
    this.current.layout(content);
  }
}
