// The sun or moon beside the greeting, and the sheet behind it: what time of day the sky shows, the whole day to
// drag through, and the choice to follow the day or keep one time of day.

import { h, icon, sheet } from '../dom.js';
import { S, save } from '../store.js';
import { orb } from '../art.js';
import { sunDay } from '../sun.js';
import * as Sky from '../sky.js';

const HOUR = 3600000;
const FIXED = [...Object.entries(Sky.PHASES), ['plain', 'Plain']];
export const modeName = () => (Sky.mode() === 'day' ? 'Follows the day' : `Always ${Sky.mode() === 'plain' ? 'plain' : Sky.PHASES[Sky.mode()].toLowerCase()}`);

// Pakistan has one clock; anywhere else, the phone's own.
const abroad = () => S.profile.region === 'Outside Pakistan';
const clock = (ms) => new Date(ms).toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true, ...(abroad() ? {} : { timeZone: 'Asia/Karachi' }) });

export function skyOrb() {
  const el = h('button', { class: 'j-orb', onclick: () => skySheet() });
  const draw = () => { const p = Sky.current() || 'dawn'; el.innerHTML = orb(p); el.setAttribute('aria-label', `The sky: ${Sky.PHASES[p].toLowerCase()}. Change it`); };
  draw();
  const on = () => { if (!el.isConnected) return window.removeEventListener('app:sky', on); draw(); };
  window.addEventListener('app:sky', on);
  return el;
}

export function skySheet(onDone) {
  const region = Sky.here(), sun = sunDay(Date.now(), region), start = sun.noon - 12 * HOUR;
  const face = h('span'), name = h('b'), line = h('small');
  const day = Array.from({ length: 49 }, (_, i) => { const v = Sky.skyAt(start + i * HOUR / 2, region); return `${v.dark ? v.colours.low : v.colours.sky} ${(i / 48 * 100).toFixed(1)}%`; });
  const slider = h('input', { type: 'range', min: 0, max: 1439, step: 5, 'aria-label': 'Drag through the day', style: { '--day': `linear-gradient(to right, ${day.join(', ')})` } });
  const where = S.profile.region && !abroad() && S.profile.region !== 'Elsewhere in Pakistan' ? ` in ${S.profile.region}` : '';
  const say = (ms, live) => {
    const p = Sky.current();
    face.innerHTML = orb(p); name.textContent = live && Sky.mode() === 'plain' ? 'Plain' : Sky.PHASES[p];
    line.textContent = live ? (Sky.mode() === 'day' ? `Now${where}, ${clock(ms)}` : 'It stays like this until you change it') : `${clock(ms)}${where}`;
    slider.setAttribute('aria-valuetext', `${Sky.PHASES[p]}, ${clock(ms)}`);
  };
  const toNow = () => { const now = Date.now(); slider.value = String(Math.max(0, Math.min(1439, (now - start) / 60000))); say(now, true); };
  slider.addEventListener('input', () => { const ms = start + slider.value * 60000; Sky.preview(ms); say(ms, false); });
  const choose = (id) => { Sky.setMode(id); save(); mark(); toNow(); };
  const follow = h('button', { class: 'sky-follow', 'data-mode': 'day', onclick: () => choose('day') }, h('b', {}, 'Follow the day'), h('small', {}, 'The colours change with the sun, a little every minute'));
  const tiles = h('div', { class: 'sky-tiles', role: 'group', 'aria-label': 'Keep one time of day' }, FIXED.map(([id, label]) => {
    const { sky, mist, low, ink } = Sky.LOOKS[id].colours;
    return h('button', { class: 'sky-tile', 'data-mode': id, style: { background: `linear-gradient(${sky}, ${mist} 60%, ${low})`, color: ink }, onclick: () => choose(id) },
      h('span', { html: orb(id === 'plain' ? 'dawn' : id) }), label);
  }));
  const mark = () => [follow, ...tiles.children].forEach((b) => { const on = b.dataset.mode === Sky.mode(); b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
  Sky.endPreview(); mark(); toNow();
  return sheet(() => h('div', { class: 'sheet-body sky-sheet' },
    h('div', { class: 'sky-now' }, face, h('div', {}, name, line)),
    h('div', { class: 'sky-day' }, slider),
    h('div', { class: 'sky-hours', 'aria-hidden': 'true' }, [['Sunrise', sun.sunrise], ['Noon', sun.noon], ['Sunset', sun.sunset]].map(([t, ms]) => h('span', { style: { '--at': `${((ms - start) / 864000).toFixed(1)}%` } }, h('b', {}, t), clock(ms)))),
    follow,
    h('p', { class: 'sky-or' }, 'Or keep one time of day'),
    tiles,
  ), { onDismiss: () => { Sky.endPreview(); onDone?.(); } });
}

// The row in Me › How it feels.
export function skyRow() {
  const small = h('small', {}, modeName());
  return h('button', { class: 'row', onclick: () => skySheet(() => { small.textContent = modeName(); }) },
    h('span', { class: 'row-main' }, h('b', {}, 'The sky'), small),
    h('span', { class: 'row-go', html: icon('next', 18) }));
}
