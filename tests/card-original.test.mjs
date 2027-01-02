// Is it the original card? (D-127) Places, colour and the tilt, on drawings made here. No picture of a real card.
import test from 'node:test';
import assert from 'node:assert/strict';
import { placesOf, place, colour, colourShare, watcher, shine, judge, unflatten, SIDES } from '../www/js/card-original.js';
import { flatten } from '../www/js/card-reader.js';

const line = (text, x, y, w = 0.18) => ({ text, sure: 1, box: [x, y, x + w, y + 0.05] });
const CARD = [line('Sample Person', 0.29, 0.17), line('05.03.1996', 0.56, 0.56), line('61101-1234567-8', 0.29, 0.57), line('01.02.2020', 0.29, 0.69), line('01.02.2030', 0.56, 0.69)];
const LIST = [line('61101-1234567-8', 0.1, 0.1), line('05.03.1996', 0.1, 0.3), line('01.02.2020', 0.1, 0.5), line('01.02.2030', 0.1, 0.7)];

test('the two rows of a card are found, and a list on paper is not a card', () => {
  assert.equal(place(placesOf(CARD)), 'ok');
  assert.equal(place(placesOf(LIST)), 'no');
  assert.equal(place(placesOf(CARD.slice(0, 3))), 'unread');
  // half of it in place: a card we have not seen, perhaps. Never held against anyone
  assert.equal(place(placesOf([...CARD.slice(0, 3), line('01.02.2020', 0.29, 0.69), line('01.02.2030', 0.29, 0.83)])), 'unknown');
  assert.ok(!JSON.stringify(placesOf(CARD)).includes('61101'), 'places only');
});

const good = { steps: { number: 'ok', code: 'ok' }, result: 'ok' }, fine = { place: 'ok', colour: 'ok', shine: 'ok' };
test('a copy asks for the original; other troubles are said first', () => {
  assert.equal(judge(good, fine).result, 'ok');
  for (const k of ['place', 'colour', 'shine']) assert.equal(judge(good, { ...fine, [k]: 'no' }).result, 'original', k);
  assert.equal(judge(good, { ...fine, shine: 'unread' }).result, 'unread');
  assert.equal(judge(good, { ...fine, place: 'unknown' }).result, 'partly');
  assert.equal(judge({ steps: {}, result: 'no' }, { ...fine, shine: 'no' }).result, 'no');
  assert.equal(judge({ steps: {}, result: 'unread' }, { ...fine, shine: 'no' }).result, 'unread');
  // a new kind of card may have other marks
  assert.equal(judge({ steps: {}, result: 'partly' }, { ...fine, shine: 'no' }, false).result, 'partly');
});

// A drawn card with blocks of colour, seen from an angle; `mark` is the colour of a patch of ink, `glare` a white spot.
const WD = 400, HT = 300, seeded = () => { let s = 7; return () => (s = (s * 48271) % 2147483647) / 2147483647; };
const blocks = (() => { const r = seeded(); return Array.from({ length: 26 * 16 }, () => { const v = 90 + r() * 120; return [v, v * (0.9 + r() * 0.1), v * 0.8]; }); })();
function seen(corners, mark, { glare = null, grey = false } = {}) {
  const back = unflatten(flatten(corners)), data = new Uint8ClampedArray(WD * HT * 4).fill(255);
  for (let y = 0; y < HT; y++) for (let x = 0; x < WD; x++) {
    const [u, v] = back([x, y]); let c = [110, 100, 95];
    if (u >= 0 && v >= 0 && u < 1 && v < 1) { c = u > 0.8 && u < 0.93 && v > 0.07 && v < 0.24 ? mark : blocks[((v * 16) | 0) * 26 + ((u * 26) | 0)]; if (glare) { const g = Math.max(0, 1 - Math.hypot(u - glare[0], (v - glare[1]) * 0.63) / 0.16); c = c.map((z) => z + (255 - z) * g); } }
    if (grey) c = [c[1], c[1], c[1]];
    data.set(c, (y * WD + x) * 4);
  }
  return { data, width: WD, height: HT };
}
const GOLD = [190, 150, 50], GREEN = [60, 150, 70];
// The card held flat, then leaned with one side after the other going away, as the screen asks.
const FLAT = [[60, 50], [340, 50], [340, 227], [60, 227]], AT = flatten(FLAT);
function leaned(side, a) {   // a: how much shorter the far side looks
  const [p, q, r, s] = FLAT.map((c) => [...c]), x = 280 * a / 2, y = 177 * a / 2;
  if (side === 'left') { p[1] += y; s[1] -= y; p[0] += x; s[0] += x; } if (side === 'right') { q[1] += y; r[1] -= y; q[0] -= x; r[0] -= x; }
  if (side === 'top') { p[0] += x; q[0] -= x; p[1] += y; q[1] += y; } if (side === 'bottom') { s[0] += x; r[0] -= x; s[1] -= y; r[1] -= y; }
  return [p, q, r, s];
}
function watch(ink, { far = 0.18, sides = SIDES, ...o } = {}) {
  const w = watcher(seen(FLAT, GREEN, o), AT), done = [];
  for (const side of sides) for (const k of [0.3, 0.6, 1, 1, 1, 1, 0.6, 0.3]) {
    const mark = ink === 'turns' ? GREEN.map((g, c) => g + (GOLD[c] - g) * k * (side === 'left' || side === 'top' ? 1 : 0.5)) : GREEN;
    const r = w.next(seen(leaned(side, far * k), mark, { ...o, glare: o.gloss && [0.75 + 0.1 * k, 0.2] })); done.push(r.done.join());
  }
  return { ...w.result(), done: [...new Set(done)] };
}

test('a flag that turns from green to gold is seen; a copy, a glossy copy and a card held still are not taken for it', () => {
  const real = watch('turns'), copy = watch('same'), gloss = watch('same', { gloss: true }), still = watch('same', { far: 0.02 });
  // each side is recognised by itself, in the order in which it was leaned
  assert.deepEqual(real.done, ['', 'left', 'left,right', 'left,right,top', 'left,right,top,bottom'], JSON.stringify(real));
  assert.equal(shine(real), 'ok', JSON.stringify(real));
  assert.equal(shine(copy), 'no', JSON.stringify(copy));
  assert.equal(shine(gloss), 'no', JSON.stringify(gloss));
  assert.equal(shine(still), 'unread', JSON.stringify(still));
  assert.ok(real.colours.left[0] > real.colours.flat[0] + 0.03, 'redder towards gold');
  assert.equal(shine(watch('turns', { sides: ['left', 'top'] })), 'unread', 'two sides are not enough');
  assert.equal(shine(watch('turns', { sides: ['top', 'bottom', 'left'] })), 'ok', 'one may be left out, in any order');
  assert.equal(shine(null), 'unread');
});

test('a black and white copy has no colour', () => {
  assert.equal(colour(colourShare(seen(FLAT, GREEN), AT)), 'ok');
  assert.equal(colour(colourShare(seen(FLAT, GREEN, { grey: true }), AT)), 'no');
});
