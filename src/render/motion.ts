/** Animation helpers: easing, a demand-driven frame loop, reduced-motion query. */

export type Ease = (t: number) => number;

export const ease = {
  linear: ((t) => t) as Ease,
  outCubic: ((t) => 1 - Math.pow(1 - t, 3)) as Ease,
  inCubic: ((t) => t * t * t) as Ease,
  inOutCubic: ((t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)) as Ease,
  outBack: ((t) => {
    const c1 = 1.4;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  }) as Ease,
};

/**
 * Runs callbacks on animation frames only while at least one of them asks
 * for more frames, so an idle screen costs nothing (battery on old iPads).
 */
export class Ticker {
  private subs = new Set<(now: number) => boolean>();
  private raf = 0;

  /** fn returns true while it still needs frames. */
  add(fn: (now: number) => boolean): void {
    this.subs.add(fn);
    if (!this.raf) this.raf = requestAnimationFrame(this.frame);
  }

  remove(fn: (now: number) => boolean): void {
    this.subs.delete(fn);
  }

  private frame = (now: number): void => {
    this.raf = 0;
    for (const fn of Array.from(this.subs)) {
      if (!fn(now)) this.subs.delete(fn);
    }
    if (this.subs.size) this.raf = requestAnimationFrame(this.frame);
  };
}

export const ticker = new Ticker();

const query = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;

export function reducedMotion(): boolean {
  return !!query && query.matches;
}

export function onReducedMotionChange(fn: () => void): void {
  if (!query) return;
  if (typeof query.addEventListener === 'function') query.addEventListener('change', fn);
  else if (typeof (query as MediaQueryList).addListener === 'function') (query as MediaQueryList).addListener(fn);
}

export function now(): number {
  return performance.now();
}

/** Resolves after ms (used to sequence DOM transitions). */
export function wait(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

/** Restarts a CSS animation class on an element. */
export function replayClass(el: Element, cls: string): void {
  el.classList.remove(cls);
  void (el as HTMLElement).offsetWidth;
  el.classList.add(cls);
}
