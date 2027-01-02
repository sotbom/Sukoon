// Is it the original card? (D-127) Places, colour and the tilt, on drawings made here. No picture of a real card.
import test from 'node:test';
import assert from 'node:assert/strict';
import { placesOf, place, colour, colourShare, shineOf, shine, judge, unflatten } from '../www/js/card-original.js';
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
    if (u >= 0 && v >= 0 && u < 1 && v < 1) { c = u > 0.6 && u < 0.78 && v > 0.3 && v < 0.6 ? mark : blocks[((v * 16) | 0) * 26 + ((u * 26) | 0)]; if (glare) { const g = Math.max(0, 1 - Math.hypot(u - glare[0], (v - glare[1]) * 0.63) / 0.16); c = c.map((z) => z + (255 - z) * g); } }
    if (grey) c = [c[1], c[1], c[1]];
    data.set(c, (y * WD + x) * 4);
  }
  return { data, width: WD, height: HT };
}
const GOLD = [190, 150, 50], GREEN = [60, 150, 70];
const film = (ink, o = {}) => Array.from({ length: 14 }, (_, i) => {
  const t = (i / 13) * Math.PI * 2, a = (o.tilt ?? 14) * Math.sin(t), dx = 3 * Math.sin(3 * t), k = (Math.sin(t) + 1) / 2;
  return seen([[40 + dx + a / 2, 40 + a], [360 + dx - a / 2, 40 - a], [360 + dx - a / 2, 242 + a], [40 + dx + a / 2, 242 - a]], ink === 'turns' ? GOLD.map((g, c) => g + (GREEN[c] - g) * k) : GREEN, { ...o, glare: o.gloss && [0.2 + 0.6 * k, 0.45] });
});
const AT = flatten([[40, 40], [360, 40], [360, 242], [40, 242]]);

test('ink that turns from gold to green is seen; a copy, a glossy copy and a still card are not taken for it', () => {
  const real = shineOf(film('turns'), AT), copy = shineOf(film('same'), AT), gloss = shineOf(film('same', { gloss: true }), AT), still = shineOf(film('same', { tilt: 0 }), AT);
  assert.equal(shine(real), 'ok', JSON.stringify(real));
  assert.equal(shine(copy), 'no', JSON.stringify(copy));
  assert.equal(shine(gloss), 'no', JSON.stringify(gloss));
  assert.equal(shine(still), 'unread', JSON.stringify(still));
  assert.equal(shine(null), 'unread');
  // the trial numbers say where: the patch of ink is in columns 8 to 10 and rows 3 to 5 of the 12 by 8 map
  assert.ok(real.swing[4] > 40 && copy.swing[4] < 5, JSON.stringify([real.swing, copy.swing]));
  assert.equal(real.map.length, 8); assert.match(real.map[3].slice(8, 9), /[f-j]/); assert.match(copy.map.join(''), /^[ab]{96}$/);
});

test('a black and white copy has no colour', () => {
  assert.equal(colour(colourShare(film('same')[0], AT)), 'ok');
  assert.equal(colour(colourShare(film('same', { grey: true })[0], AT)), 'no');
});
