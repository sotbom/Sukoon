// The living sky (D-117): the sun of each Pakistani city, the eight times of day, a blend without jumps,
// and writing that can be read at every minute.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const keep = new Map();
globalThis.localStorage = { getItem: (k) => keep.get(k) ?? null, setItem: (k, v) => keep.set(k, String(v)), removeItem: (k) => keep.delete(k) };
const { place, sunDay } = await import('../www/js/sun.js');
const { skyAt, phaseAt, PHASES, LOOKS } = await import('../www/js/sky.js');

const MIN = 60000, PKT = 5 * 60;
const at = (day, minute = 0) => Date.parse(day + 'T00:00:00Z') + (minute - PKT) * MIN;            // a Pakistani clock time
const minuteOf = (ms) => (Math.round(ms / MIN) + PKT) % 1440;
const near = (ms, clock, what) => { const [h, m] = clock.split(':').map(Number); assert.ok(Math.abs(minuteOf(ms) - h * 60 - m) <= 4, `${what}: ${minuteOf(ms)} is not ${clock}`); };

test('sunrise and sunset follow the city and the season, in Pakistani time', () => {
  // the same formulas give 05:00 to 19:11 in Lahore in June, and sunset 45 minutes later in Karachi in December
  const lahore = sunDay(at('2026-12-27', 720), place('Lahore')), karachi = sunDay(at('2026-12-27', 720), place('Karachi'));
  near(lahore.sunrise, '07:01', 'Lahore sunrise'); near(lahore.sunset, '17:07', 'Lahore sunset');
  near(sunDay(at('2026-06-21', 720), place('Lahore')).sunset, '19:11', 'Lahore sunset in June');
  const later = (karachi.sunset - lahore.sunset) / MIN;
  assert.ok(later > 40 && later < 50, `Karachi's sunset is ${later} minutes after Lahore's`);
  assert.deepEqual(place(''), place('Elsewhere in Pakistan'));
});

test('a day passes through the eight times in order', () => {
  for (const [day, city] of [['2026-12-27', 'Karachi'], ['2026-06-21', 'Gilgit']]) {
    const seen = [];
    for (let m = 0; m < 1440; m++) { const p = phaseAt(at(day, 720 + m), place(city)); if (seen.at(-1) !== p) seen.push(p); }
    assert.deepEqual(seen, ['noon', 'afternoon', 'sunset', 'night', 'midnight', 'twilight', 'dawn', 'morning', 'noon'], city);
  }
  assert.equal(Object.keys(PHASES).length, 8);
});

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
test('every minute the colours move a little, and turn only twice a day', () => {
  for (const day of ['2026-12-27', '2026-06-21']) {
    let turns = 0, last = null;
    for (let m = 0; m < 1440; m++) {
      const v = skyAt(at(day, 720 + m), place('Lahore'));
      if (last && last.dark !== v.dark) turns++;
      else if (last) for (const k of Object.keys(v.colours)) rgb(v.colours[k]).forEach((c, i) =>
        assert.ok(Math.abs(c - rgb(last.colours[k])[i]) <= 4, `--${k} jumps from ${last.colours[k]} to ${v.colours[k]} at minute ${m}`));
      last = v;
    }
    assert.equal(turns, 2, day);
  }
});

test('noon is yellow, afternoon orange and sunset orange-red, with no blue in them (the owner, 27 Dec)', () => {
  for (const name of ['noon', 'afternoon', 'sunset']) for (const [k, hex] of Object.entries(LOOKS[name].colours)) {
    const [r, g, b] = rgb(hex);
    assert.ok(r >= g && (g >= b || r - b > 20), `--${k} at ${name} is ${hex}`);
  }
});

const css = (await readFile(new URL('../www/css/app.css', import.meta.url), 'utf8')).replace(/\/\*[\s\S]*?\*\//g, '');
const block = (start) => css.slice(css.indexOf(start), css.indexOf('}', css.indexOf(start)));
const tokens = (text) => Object.fromEntries([...text.matchAll(/--([\w-]+):\s*(#[0-9A-Fa-f]{6})/g)].map((m) => [m[1], m[2]]));
const day = tokens(block(':root {')), night = { ...day, ...tokens(block('html.dark {')) };
const light = (hex) => rgb(hex).map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };

test('writing can be read at every minute, on the sky, the page and the cards', () => {
  const low = new Map();
  const need = (name, a, b, min) => { const c = contrast(a, b); if (c < min && c < (low.get(name) ?? 99)) low.set(name, +c.toFixed(2)); };
  for (let m = 0; m < 1440; m += 5) {
    const v = skyAt(at('2026-12-27', m), place('Lahore')), t = { ...(v.dark ? night : day), ...v.colours };
    need(`words on the main button, ${v.phase}`, t.on, t.btn, 4.5);
    for (const on of ['sky', 'mist', 'low', 'paper']) {
      for (const ink of ['ink', 'ink-2']) need(`${ink} on ${on}, ${v.phase}`, t[ink], v.colours[on], 4.5);
      need(`ink-3 on ${on}, ${v.phase}`, t['ink-3'], v.colours[on], 4);
    }
    if (!v.dark) continue;
    for (const c of ['rose', 'apricot', 'honey', 'sage', 'aqua', 'peri', 'lilac']) {
      need(`${c} words on a card`, t[c + '-t'], v.colours.paper, 4.5);
      need(`${c} words on their own tint`, t[c + '-t'], t[c + '-s'], 4.5);
      need(`ink-2 on ${c}`, t['ink-2'], t[c + '-s'], 4.5);
      need(`button words on ${c}`, t.on, t[c + '-t'], 4.5);
    }
  }
  for (const [a, b] of [['on', 'btn'], ['cream-ink', 'cream-2'], ['brass-deep', 'cream-3'], ['ok', 'ok-soft'], ['warm', 'warm-soft'], ['off-ink', 'off'], ['ap', 'ap-s'], ['ac', 'ac-s'], ['on', 'rose-deep']]) need(`${a} on ${b}`, night[a], night[b], 4.5);
  assert.deepEqual(Object.fromEntries(low), {});
});

test('no card or bar has a fixed white background: it would glare at night', () => {
  const allowed = /switch::after|sc-range|sky-day|motes|tk-|pin-dot|j-lantern|\.rip/;   // knobs, sparks, the full-screen warning
  const white = css.split('\n').filter((l) => /background(-color)?:\s*(#fff\b|white\b|rgba\(255, ?255, ?255)/i.test(l) && !allowed.test(l));
  assert.deepEqual(white.map((l) => l.trim().slice(0, 60)), []);
});
