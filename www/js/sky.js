// The living sky (D-117): the app's colours follow the sun where the person lives.
// Eight times of day, each with its own colours. Every minute the app moves a small step from one to the next.
// Only twice a day is there a turn instead: after sunset and before dawn the writing changes between dark and
// light. Halfway between them it could not be read, so there the whole screen fades once, slowly.

import { S } from './store.js';
import { place, sunDay } from './sun.js';

const MIN = 60000, HOUR = 60 * MIN, KEY = 'sukoon.sky';
export const PHASES = {
  twilight: 'Twilight', dawn: 'Dawn', morning: 'Morning', noon: 'Noon', afternoon: 'Afternoon', sunset: 'Sunset', night: 'Night', midnight: 'Midnight',
};

// sky: the top of the screen. mist: the page. low: the foot of the page, where the horizon is. paper: cards.
// ink, ink-2, ink-3: writing, strong to faint. btn: the main button. sh: the colour of shadows.
// By day the writing is indigo; from noon to sunset it turns warm with the sky, so nothing blue is left in it.
const INDIGO = ['#2B2850', '#5C5980', '#655F89', '#2B2850', '#3C3278'], MOONLIT = ['#F1EDFC', '#BDB7DC', '#A9A3CC', '#F0DDB0', '#030212'];
const look = (dark, stars, [sky, mist, mist2, low, paper, line, unlit], [ink, ink2, ink3, btn, sh]) =>
  ({ dark, stars, colours: { sky, mist, 'mist-2': mist2, low, paper, line, unlit, ink, 'ink-2': ink2, 'ink-3': ink3, btn, sh } });
export const LOOKS = {
  firstLight: look(false, 0, ['#DEDCF3', '#F0EDF8', '#E6E1F2', '#F9E3E6', '#FFFFFF', '#DFDAEC', '#D3CDE4'], INDIGO),
  dawn:       look(false, 0, ['#F9E1E6', '#F6F1F8', '#EFE6F2', '#FDEBDD', '#FFFFFF', '#E7DDEB', '#DBD0E1'], INDIGO),
  morning:    look(false, 0, ['#DFECFB', '#F3F5FB', '#E6EBF7', '#FFF6E6', '#FFFFFF', '#DCE2F0', '#D0D7E8'], INDIGO),
  noon:       look(false, 0, ['#FFE169', '#FFF6D2', '#FBEBB4', '#FFEB9C', '#FFFEF8', '#F0DFA6', '#E6D393'], ['#3A2A10', '#66521F', '#6E5A28', '#4B3510', '#6E5210']),
  afternoon:  look(false, 0, ['#FFB765', '#FFEAD2', '#FBDAB6', '#FFCB90', '#FFFCF7', '#F3D3AE', '#E8C39A'], ['#3E2110', '#66401F', '#6B4526', '#5C2E10', '#7A4210']),
  sunset:     look(false, 0, ['#FF6F43', '#FFD3BC', '#FBBCA0', '#FF9468', '#FFFAF6', '#F5BFA6', '#EAAC92'], ['#38101A', '#521F22', '#5A2627', '#611A20', '#7A1E18']),
  dusk:       look(true, .3, ['#48203F', '#2B1838', '#3A2146', '#6B2A34', '#3B2550', '#553A64', '#5E4570'], MOONLIT),
  night:      look(true, .9, ['#1C1B46', '#15142F', '#211F42', '#1E1C42', '#25234A', '#3A3764', '#4A4674'], MOONLIT),
  midnight:   look(true, 1, ['#0B0C24', '#0D0D20', '#191833', '#100F26', '#1C1B39', '#302E52', '#3F3C66'], MOONLIT),
  twilight:   look(true, .5, ['#1C2552', '#1B1C3E', '#272A52', '#3B3466', '#2A2C56', '#40426F', '#4E4F7E'], MOONLIT),
  // the app as it was before the sky
  plain:      look(false, 0, ['#F4F2FA', '#F4F2FA', '#ECE8F6', '#F4F2FA', '#FFFFFF', '#E2DEEF', '#D8D4E6'], INDIGO),
};

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const hexOf = (c) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase();
function blend(a, b, t) {
  const colours = {};
  for (const k of Object.keys(a.colours)) { const x = rgb(a.colours[k]), y = rgb(b.colours[k]); colours[k] = hexOf(x.map((v, i) => v + (y[i] - v) * t)); }
  return { dark: a.dark, stars: a.stars + (b.stars - a.stars) * t, colours };
}

// One night and the day after it, as [when, colours]. Between two entries the colours blend; two entries at the
// same moment are a turn.
function anchors(at, region) {
  const list = [];
  for (const shift of [-1, 0, 1]) {
    const d = sunDay(at, region, shift), before = sunDay(at, region, shift - 1);
    const middle = (before.sunset + d.sunrise) / 2, still = Math.max(middle, d.firstLight - 40 * MIN);
    list.push([middle, 'midnight'], [still, 'midnight'], [d.firstLight + (d.light - d.firstLight) * .55, 'twilight'], [d.light, 'twilight'], [d.light, 'firstLight'],
      [d.sunrise + 10 * MIN, 'dawn'], [d.sunrise + (d.noon - d.sunrise) * .45, 'morning'], [d.noon, 'noon'], [d.noon + (d.sunset - d.noon) * .62, 'afternoon'],
      [d.sunset - 8 * MIN, 'sunset'], [d.dusk, 'sunset'], [d.dusk, 'dusk'], [d.isha, 'night']);
  }
  return list;
}

export function skyAt(ms, region) {
  const list = anchors(ms, region);
  let i = 0;
  while (i < list.length - 2 && list[i + 1][0] <= ms) i++;
  const [from, a] = list[i], [to, b] = list[i + 1];
  return { ...blend(LOOKS[a], LOOKS[b], to > from ? Math.min(1, Math.max(0, (ms - from) / (to - from))) : 0), phase: phaseAt(ms, region) };
}

export function phaseAt(ms, region) {
  const d = sunDay(ms, region), next = sunDay(ms, region, 1), last = sunDay(ms, region, -1);
  if (ms < d.firstLight) return ms > (last.sunset + d.sunrise) / 2 - HOUR ? 'midnight' : 'night';
  if (ms < d.light) return 'twilight';
  if (ms < d.sunrise + 45 * MIN) return 'dawn';
  if (ms < d.noon - 75 * MIN) return 'morning';
  if (ms < d.noon + 75 * MIN) return 'noon';
  if (ms < d.sunset - 40 * MIN) return 'afternoon';
  if (ms < d.dusk) return 'sunset';
  return ms > (d.sunset + next.sunrise) / 2 - HOUR ? 'midnight' : 'night';
}

// ───── on the screen ─────
export const here = () => place(S.profile?.region);
const store = {
  get: () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null') || {}; } catch { return {}; } },
  set: (v) => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* storage full: the sky still works */ } },
};
// 'day' follows the sun; the name of a time of day (or 'plain') keeps the app at that one.
const known = (m) => (PHASES[m] || m === 'plain' ? m : 'day');
export const mode = () => known(S.settings.sky);
export function setMode(m) { S.settings.sky = m; shown = null; paint(); }

let shown = null;      // a moment being looked at with the slider, instead of now
let dark = null, phase = '';
export const current = () => phase;

function lookNow() {
  if (shown != null) return skyAt(shown, here());
  // before the lock is opened the settings cannot be read yet, so the last choice on this phone is used
  const m = S.onboarded || S.role ? mode() : known(store.get().mode);
  if (m !== 'day') return { ...LOOKS[m], phase: m === 'plain' ? 'dawn' : m };
  return skyAt(Date.now(), here());
}

function put(v) {
  const el = document.documentElement, c = v.colours;
  el.classList.toggle('dark', v.dark);
  el.dataset.sky = v.phase;
  for (const k of Object.keys(c)) el.style.setProperty('--' + k, c[k]);
  for (const [k, from] of [['m', 'mist'], ['w', 'paper'], ['s', 'sky'], ['l', 'low'], ['sh', 'sh']]) el.style.setProperty('--' + k, rgb(c[from]).join(', '));
  el.style.setProperty('--stars', v.stars.toFixed(2));
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', c.sky);
}

export function paint({ quick = false } = {}) {
  const v = lookNow(), turn = dark !== null && dark !== v.dark, el = document.documentElement;
  if (turn && document.startViewTransition && !document.hidden && !el.classList.contains('still')) {
    el.style.setProperty('--turn', quick ? '.45s' : '4s');
    document.startViewTransition(() => put(v)).finished.catch(() => {});
  } else put(v);
  if (dark !== v.dark) bars(v.dark);
  dark = v.dark;
  if (phase !== v.phase) { phase = v.phase; window.dispatchEvent(new CustomEvent('app:sky', { detail: phase })); }
  // kept for the next opening, so the first moment has the right colours (index.html reads it)
  if (shown == null) store.set({ mode: S.onboarded || S.role ? mode() : store.get().mode, dark: v.dark, colours: v.colours });
}
export function refresh() { if (dark !== null && shown == null) paint({ quick: true }); }
export function preview(ms) { shown = ms; paint({ quick: true }); }
export function endPreview() { if (shown == null) return; shown = null; paint({ quick: true }); }

// The clock and battery at the top of an Android phone: light on a dark sky, dark on a light one.
function bars(night) {
  const cap = window.Capacitor;
  if (!cap?.isNativePlatform?.() || !cap.nativePromise) return;
  try { cap.nativePromise('SystemBars', 'setStyle', { style: night ? 'DARK' : 'LIGHT' }).catch(() => {}); } catch { /* an older build */ }
}

export function startSky() {
  paint();
  setInterval(() => { if (!document.hidden) paint(); }, MIN);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) paint(); });
}
