/**
 * Inline SVG icons (no image files, no text). viewBox 0 0 64 64.
 * Colours use currentColor plus a few fixed material colours.
 */

const GOLD = '#e0a526';
const GOLD_DARK = '#9a6b0c';

function bead(cx: number, cy: number, r: number): string {
  return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${GOLD}" stroke="${GOLD_DARK}" stroke-width="1.2"/>`;
}

function bar(x: number, y: number, n: number, r: number, vertical = true): string {
  let s = '';
  for (let i = 0; i < n; i++) s += vertical ? bead(x, y + i * r * 2, r) : bead(x + i * r * 2, y, r);
  return s;
}

function square(x: number, y: number, n: number, r: number): string {
  let s = `<rect x="${x - r}" y="${y - r}" width="${n * r * 2}" height="${n * r * 2}" rx="2" fill="${GOLD_DARK}" opacity=".35"/>`;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) s += bead(x + i * r * 2, y + j * r * 2, r);
  return s;
}

/** A small card with coloured digit strokes (abstract, no real numerals). */
function card(x: number, y: number, w: number, h: number, colours: string[]): string {
  let s = `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="#fff" stroke="currentColor" stroke-width="2"/>`;
  const step = (w - 6) / colours.length;
  colours.forEach((c, i) => {
    const cx = x + 3 + step * (i + 0.5);
    s += `<rect x="${cx - step * 0.22}" y="${y + h * 0.22}" width="${step * 0.44}" height="${h * 0.56}" rx="${step * 0.2}" fill="${c}"/>`;
  });
  return s;
}

const G = '#1b7a3e';
const B = '#1565c0';
const R = '#c62828';

const svg = (body: string) =>
  `<svg viewBox="0 0 64 64" width="100%" height="100%" aria-hidden="true" focusable="false">${body}</svg>`;

const arrow = (x1: number, y1: number, x2: number, y2: number) => {
  const a = Math.atan2(y2 - y1, x2 - x1);
  const hx = (d: number, s: number) => x2 - 7 * Math.cos(a + s * 0.6) * d;
  const hy = (d: number, s: number) => y2 - 7 * Math.sin(a + s * 0.6) * d;
  return `<path d="M${x1} ${y1} L${x2} ${y2} M${hx(1, 1)} ${hy(1, 1)} L${x2} ${y2} L${hx(1, -1)} ${hy(1, -1)}" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>`;
};

export const ICONS = {
  /** free play: a bit of everything */
  free: svg(square(10, 12, 4, 3.2) + bar(42, 10, 6, 3.2) + bead(54, 44, 4) + bead(30, 50, 4) + bead(44, 54, 4)),
  /** build the number: card → beads */
  build: svg(card(4, 6, 34, 18, [R, B, G]) + arrow(21, 30, 21, 44) + bar(40, 30, 5, 3) + bead(52, 34, 4) + bead(52, 46, 4) + square(4, 50, 3, 3)),
  /** read the beads: beads → card */
  read: svg(square(6, 8, 3, 3) + bar(30, 8, 5, 3) + bead(44, 14, 4) + bead(54, 14, 4) + arrow(32, 38, 32, 46).replace('M32 38', 'M32 36') + card(18, 46, 34, 16, [R, B, G])),
  /** superposition: stacked cards, right-aligned */
  superpose: svg(card(4, 8, 56, 18, [G, G, G, G]) + card(17, 23, 43, 18, [R, R, R]) + card(30, 38, 30, 18, [B, B]) + card(43, 50, 17, 12, [G])),
  /** new number: a die */
  dice: svg(
    `<rect x="8" y="8" width="48" height="48" rx="11" fill="#fff" stroke="currentColor" stroke-width="3.5"/>` +
      [
        [21, 21],
        [43, 21],
        [32, 32],
        [21, 43],
        [43, 43],
      ]
        .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4.6" fill="currentColor"/>`)
        .join(''),
  ),
  /** clear the mat: a broom */
  clear: svg(
    `<path d="M44 6 L30 34" stroke="#8d6e63" stroke-width="5" stroke-linecap="round"/>` +
      `<path d="M22 30 L40 39 L36 47 Q30 58 12 56 Q16 46 18 40 Z" fill="${GOLD}" stroke="${GOLD_DARK}" stroke-width="2.5" stroke-linejoin="round"/>` +
      `<path d="M20 45 L30 49 M17 51 L27 54" stroke="${GOLD_DARK}" stroke-width="2" stroke-linecap="round"/>`,
  ),
  /** exchange: ten ⇄ one */
  exchange: svg(
    `<path d="M50 22 H16 M24 13 L15 22 L24 31" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>` +
      `<path d="M14 42 H48 M40 33 L49 42 L40 51" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`,
  ),
  gear: svg(
    `<path fill="currentColor" fill-rule="evenodd" d="M27.6 4h8.8l1.3 6.6a22 22 0 0 1 5.2 3l6.4-2.2 4.4 7.6-5 4.5a22 22 0 0 1 0 6l5 4.5-4.4 7.6-6.4-2.2a22 22 0 0 1-5.2 3L36.4 49h-8.8l-1.3-6.6a22 22 0 0 1-5.2-3l-6.4 2.2-4.4-7.6 5-4.5a22 22 0 0 1 0-6l-5-4.5 4.4-7.6 6.4 2.2a22 22 0 0 1 5.2-3zM32 18.5a8 8 0 1 0 0 16 8 8 0 0 0 0-16z" transform="translate(0 5.5)"/>`,
  ),
  check: svg(
    `<circle cx="32" cy="32" r="29" fill="#2e7d32"/>` +
      `<path d="M17 33 L28 44 L48 21" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>`,
  ),
  rotate: svg(
    `<rect x="20" y="6" width="24" height="40" rx="4" fill="none" stroke="currentColor" stroke-width="3" opacity=".45"/>` +
      `<rect x="8" y="26" width="44" height="26" rx="4" fill="none" stroke="currentColor" stroke-width="3.5"/>` +
      `<path d="M48 8 A18 18 0 0 1 58 22 M58 22 L59 14 M58 22 L51 19" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>`,
  ),
};

export type IconName = keyof typeof ICONS;

export function iconButton(name: IconName, label: string, cls = ''): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = `icon-btn ${cls}`.trim();
  b.setAttribute('aria-label', label);
  b.innerHTML = ICONS[name];
  return b;
}
