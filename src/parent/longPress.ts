/**
 * Long-press gate for the parent menu: holding for `ms` fills a ring, then
 * fires. A tap (or a short press, or sliding away) does nothing at all.
 */
export const LONG_PRESS_MS = 1200;

export function attachLongPress(el: HTMLElement, fire: () => void, ms = LONG_PRESS_MS): void {
  let timer = 0;
  let id = -1;
  let sx = 0;
  let sy = 0;

  const cancel = () => {
    if (timer) clearTimeout(timer);
    timer = 0;
    id = -1;
    el.classList.remove('holding');
  };

  el.style.setProperty('--hold-ms', `${ms}ms`);
  el.addEventListener('contextmenu', (e) => e.preventDefault());
  el.addEventListener('pointerdown', (e) => {
    if (id !== -1) return;
    e.preventDefault();
    id = e.pointerId;
    sx = e.clientX;
    sy = e.clientY;
    void el.offsetWidth; // restart the ring transition
    el.classList.add('holding');
    timer = window.setTimeout(() => {
      cancel();
      fire();
    }, ms);
  });
  el.addEventListener('pointermove', (e) => {
    if (e.pointerId === id && Math.hypot(e.clientX - sx, e.clientY - sy) > 24) cancel();
  });
  for (const type of ['pointerup', 'pointercancel'] as const) {
    el.addEventListener(type, (e) => {
      if (e.pointerId === id) cancel();
    });
  }
  // a click (including keyboard / VoiceOver activation) deliberately does nothing
  el.addEventListener('click', (e) => e.preventDefault());
}
