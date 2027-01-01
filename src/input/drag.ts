/**
 * Pointer-event drag sessions. One session per pointerId, so several
 * fingers can drag several things at once without stepping on each other.
 * Coordinates are client (viewport) pixels.
 */

export interface DragHandlers {
  move(x: number, y: number): void;
  /** cancelled = the system took the touch (call, gesture, app switch). */
  end(x: number, y: number, cancelled: boolean): void;
}

interface Session extends DragHandlers {
  id: number;
  x: number;
  y: number;
}

export class Pointers {
  private sessions = new Map<number, Session>();
  private pendingMove = new Set<Session>();
  private raf = 0;

  constructor() {
    window.addEventListener('pointermove', this.onMove, { passive: true });
    window.addEventListener('pointerup', (e) => this.finish(e, false));
    window.addEventListener('pointercancel', (e) => this.finish(e, true));
    // a lost touch must never leave something floating
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.cancelAll();
    });
    window.addEventListener('blur', () => this.cancelAll());
  }

  get active(): number {
    return this.sessions.size;
  }

  /** Starts tracking e.pointerId. Returns false if that pointer is already dragging. */
  begin(e: PointerEvent, h: DragHandlers): boolean {
    if (this.sessions.has(e.pointerId)) return false;
    // release implicit touch capture so moves are hit-tested freely
    const t = e.target as Element | null;
    if (t && 'releasePointerCapture' in t && t.hasPointerCapture?.(e.pointerId)) t.releasePointerCapture(e.pointerId);
    this.sessions.set(e.pointerId, { id: e.pointerId, x: e.clientX, y: e.clientY, ...h });
    return true;
  }

  private onMove = (e: PointerEvent): void => {
    const s = this.sessions.get(e.pointerId);
    if (!s) return;
    s.x = e.clientX;
    s.y = e.clientY;
    // coalesce to one update per frame per finger
    this.pendingMove.add(s);
    if (!this.raf) this.raf = requestAnimationFrame(this.flush);
  };

  private flush = (): void => {
    this.raf = 0;
    for (const s of this.pendingMove) if (this.sessions.get(s.id) === s) s.move(s.x, s.y);
    this.pendingMove.clear();
  };

  private finish(e: PointerEvent, cancelled: boolean): void {
    const s = this.sessions.get(e.pointerId);
    if (!s) return;
    this.sessions.delete(e.pointerId);
    this.pendingMove.delete(s);
    s.end(e.clientX, e.clientY, cancelled);
  }

  cancelAll(): void {
    for (const s of Array.from(this.sessions.values())) {
      this.sessions.delete(s.id);
      this.pendingMove.delete(s);
      s.end(s.x, s.y, true);
    }
  }
}

/** A floating element that follows a finger (in a fixed, full-screen layer). */
export class Ghost {
  readonly el: HTMLElement;
  private layer: HTMLElement;
  /** offset from the element's top-left to the finger */
  ox: number;
  oy: number;

  constructor(el: HTMLElement, layer: HTMLElement, ox: number, oy: number) {
    this.el = el;
    this.layer = layer;
    this.ox = ox;
    this.oy = oy;
    el.classList.add('ghost');
    layer.appendChild(el);
  }

  moveTo(x: number, y: number): void {
    this.el.style.transform = `translate3d(${x - this.ox}px, ${y - this.oy}px, 0) scale(1.06)`;
  }

  /** Top-left of the element in client coordinates. */
  topLeft(x: number, y: number): { x: number; y: number } {
    return { x: x - this.ox, y: y - this.oy };
  }

  /** Flies to a point (element centre) and fades, then removes itself. */
  flyAway(cx: number, cy: number, reduced: boolean): void {
    const el = this.el;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    el.classList.add(reduced ? 'ghost-fade' : 'ghost-fly');
    if (!reduced) el.style.transform = `translate3d(${cx - w / 2}px, ${cy - h / 2}px, 0) scale(0.6)`;
    el.style.opacity = '0';
    setTimeout(() => this.remove(), 320);
  }

  /** Glides to a top-left position at normal scale, then removes itself. */
  flyTo(left: number, top: number, reduced: boolean): void {
    const el = this.el;
    if (reduced) {
      this.remove();
      return;
    }
    el.classList.add('ghost-fly');
    el.style.transform = `translate3d(${left}px, ${top}px, 0)`;
    setTimeout(() => this.remove(), 280);
  }

  remove(): void {
    if (this.el.parentNode === this.layer) this.layer.removeChild(this.el);
  }
}
