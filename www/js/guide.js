// The guide: a quiet voice that appears at the moments when feelings run high.
// Also the small typographic effects that make text feel spoken instead of printed.

import { h } from './dom.js';
import { PAL, lanternBody, starPath } from './art.js';

const glyph = `<svg viewBox="0 0 80 120" aria-hidden="true">${lanternBody(PAL.honey, true)}</svg>`;

// A tip from the guide. Use sparingly: one per moment.
export const guide = (text, cls = '') => h('div', { class: 'guide ' + cls },
  h('span', { class: 'guide-ic', html: glyph }),
  h('p', {}, text));

// Text that arrives word by word, like someone speaking slowly.
export function spoken(text, tag = 'h2', cls = '') {
  const el = h(tag, { class: 'spoken ' + cls, 'aria-label': text });
  text.split(' ').forEach((word, i) => {
    el.append(h('span', { style: { '--w': i }, 'aria-hidden': 'true' }, word), ' ');
  });
  return el;
}

// A ring of small eight-point stars around something; `lit` of them glow.
export function starRing(total, lit, color = '#E6B93F') {
  const R = 46, stars = [];
  for (let i = 0; i < total; i++) {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / total;
    const x = 50 + Math.cos(a) * R, y = 50 + Math.sin(a) * R;
    stars.push(`<path class="${i < lit ? 'on' : ''}" style="--i:${i}" d="${starPath(x, y, 3.6, 2.6)}" fill="${i < lit ? color : 'var(--unlit)'}"/>`);
  }
  return `<svg class="star-ring" viewBox="0 0 100 100" aria-hidden="true">${stars.join('')}</svg>`;
}

// Sparks thrown outward when something is lit.
export const sparks = (n = 14) => h('span', { class: 'sparks', 'aria-hidden': 'true' },
  Array.from({ length: n }, (_, i) => h('i', { style: { '--a': `${(360 / n) * i + (i % 2 ? 9 : -7)}deg`, '--d': `${70 + (i * 37) % 60}px`, '--t': `${(i % 5) * 40}ms` } })));

// Soft cloud bank used behind calm screens.
export const clouds = (cls = '') => h('div', { class: 'clouds ' + cls, 'aria-hidden': 'true' }, h('i'), h('i'), h('i'));
