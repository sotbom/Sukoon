// The sun or moon beside the greeting, and the sheet behind it: what time of day the sky shows, the whole day to
// drag through, and the choice to follow the day or stay light or dark.

import { h, icon, sheet } from '../dom.js';
import { S, save } from '../store.js';
import { orb } from '../art.js';
import { sunDay } from '../sun.js';
import * as Sky from '../sky.js';

const HOUR = 3600000;
const MODES = [['day', 'Follow the day'], ['light', 'Always light'], ['dark', 'Always dark']];
export const modeName = () => MODES.find(([id]) => id === Sky.mode())?.[1] || MODES[0][1];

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
    face.innerHTML = orb(p); name.textContent = Sky.PHASES[p];
    line.textContent = live ? (Sky.mode() === 'day' ? `Now${where}, ${clock(ms)}` : 'The sky stays like this all day') : `${clock(ms)}${where}`;
    slider.setAttribute('aria-valuetext', `${Sky.PHASES[p]}, ${clock(ms)}`);
  };
  const toNow = () => { const now = Date.now(); slider.value = String(Math.max(0, Math.min(1439, (now - start) / 60000))); say(now, true); };
  slider.addEventListener('input', () => { const ms = start + slider.value * 60000; Sky.preview(ms); say(ms, false); });
  const modes = h('div', { class: 'sky-modes', role: 'group', 'aria-label': 'The sky' }, MODES.map(([id, label]) =>
    h('button', { class: 'sky-mode', 'data-mode': id, onclick: () => { Sky.setMode(id); save(); mark(); toNow(); } }, label)));
  const mark = () => modes.querySelectorAll('button').forEach((b) => { const on = b.dataset.mode === Sky.mode(); b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
  Sky.endPreview(); mark(); toNow();
  return sheet(() => h('div', { class: 'sheet-body sky-sheet' },
    h('div', { class: 'sky-now' }, face, h('div', {}, name, line)),
    h('div', { class: 'sky-day' }, slider),
    h('div', { class: 'sky-hours', 'aria-hidden': 'true' }, [['Sunrise', sun.sunrise], ['Noon', sun.noon], ['Sunset', sun.sunset]].map(([t, ms]) => h('span', { style: { '--at': `${((ms - start) / 864000).toFixed(1)}%` } }, h('b', {}, t), clock(ms)))),
    modes,
  ), { onDismiss: () => { Sky.endPreview(); onDone?.(); } });
}

// The row in Me › How it feels.
export function skyRow() {
  const small = h('small', {}, modeName());
  return h('button', { class: 'row', onclick: () => skySheet(() => { small.textContent = modeName(); }) },
    h('span', { class: 'row-main' }, h('b', {}, 'The sky'), small),
    h('span', { class: 'row-go', html: icon('next', 18) }));
}
