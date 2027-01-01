/**
 * Wordless success feedback: a large check mark and an optional soft
 * three-note chime synthesised with Web Audio (no audio files).
 * There is deliberately no failure feedback of any kind.
 */
import { ICONS } from './icons.ts';
import { replayClass, reducedMotion } from './motion.ts';

type AudioCtor = typeof AudioContext;

export class Chime {
  private ctx: AudioContext | null = null;
  enabled = true;

  /** iOS only allows audio after a user gesture: call from a pointerdown. */
  unlock(): void {
    if (!this.enabled) return;
    try {
      if (!this.ctx) {
        const Ctor: AudioCtor | undefined =
          (window as unknown as { AudioContext?: AudioCtor }).AudioContext ??
          (window as unknown as { webkitAudioContext?: AudioCtor }).webkitAudioContext;
        if (!Ctor) return;
        this.ctx = new Ctor();
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume();
    } catch {
      this.ctx = null;
    }
  }

  /** C5 – E5 – G5, soft sine bells, about one second. */
  play(): void {
    if (!this.enabled || !this.ctx) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + 0.02;
    const master = ctx.createGain();
    master.gain.value = 0.18;
    master.connect(ctx.destination);
    [523.25, 659.25, 783.99].forEach((freq, i) => {
      const start = t0 + i * 0.13;
      for (const [mult, level] of [
        [1, 1],
        [2, 0.18],
      ]) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq * mult;
        g.gain.setValueAtTime(0.0001, start);
        g.gain.exponentialRampToValueAtTime(level, start + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, start + 0.9);
        osc.connect(g);
        g.connect(master);
        osc.start(start);
        osc.stop(start + 0.95);
      }
    });
  }
}

export class CheckMark {
  readonly el: HTMLDivElement;
  private shown = false;

  constructor(label: string) {
    this.el = document.createElement('div');
    this.el.className = 'check';
    this.el.setAttribute('role', 'img');
    this.el.setAttribute('aria-label', label);
    this.el.innerHTML = ICONS.check;
  }

  setLabel(label: string): void {
    this.el.setAttribute('aria-label', label);
  }

  place(x: number, y: number, size: number): void {
    Object.assign(this.el.style, { left: `${x}px`, top: `${y}px`, width: `${size}px`, height: `${size}px` });
  }

  set(on: boolean): void {
    if (on === this.shown) return;
    this.shown = on;
    this.el.classList.toggle('reduced', reducedMotion());
    if (on) replayClass(this.el, 'show');
    else this.el.classList.remove('show');
  }

  get isShown(): boolean {
    return this.shown;
  }
}

/**
 * Tap that works with several fingers on the screen (iOS may drop `click`
 * for a second touch) and with VoiceOver / keyboard activation.
 */
export function onTap(el: HTMLElement, fn: (e: Event) => void): void {
  const downs = new Map<number, { x: number; y: number }>();
  el.addEventListener('pointerdown', (e) => {
    downs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    el.classList.add('pressed');
  });
  const clear = (e: PointerEvent) => {
    downs.delete(e.pointerId);
    if (!downs.size) el.classList.remove('pressed');
  };
  el.addEventListener('pointerup', (e) => {
    const d = downs.get(e.pointerId);
    clear(e);
    if (d && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 30) fn(e);
  });
  el.addEventListener('pointercancel', clear);
  el.addEventListener('pointerleave', clear);
  // assistive technology and keyboards produce clicks with detail === 0
  el.addEventListener('click', (e) => {
    if (e.detail === 0) fn(e);
  });
}
