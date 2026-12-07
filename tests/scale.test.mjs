// Sliders (0.3.1): seven graded positions with their own words, used on the card and in comparisons.
import test from 'node:test';
import assert from 'node:assert/strict';

const values = new Map();
globalThis.localStorage = { getItem: (k) => values.get(k) || null, setItem: (k, v) => values.set(k, v), removeItem: (k) => values.delete(k) };
const { S, setAnswer } = await import('../www/js/store.js');
const { LESSONS, scaleBand, scaleSay } = await import('../www/js/content/journey.js');
const { compare, PEOPLE } = await import('../www/js/content/people.js');
const { discoveryData } = await import('../www/js/profile-data.js');

const scales = LESSONS.flatMap((l) => l.steps).filter((s) => s.t === 'scale');
const weekend = scales.find((s) => s.save === 'social');

test('a slider is read in seven bands, mirrored around the middle', () => {
  const edges = { 0: 0, 12: 0, 13: 1, 27: 1, 28: 2, 42: 2, 43: 3, 50: 3, 57: 3, 58: 4, 72: 4, 73: 5, 87: 5, 88: 6, 100: 6 };
  for (const [v, band] of Object.entries(edges)) assert.equal(scaleBand(+v), band, 'value ' + v);
  for (let v = 0; v <= 100; v++) assert.equal(scaleBand(100 - v), 6 - scaleBand(v), 'mirror at ' + v);
});

test('every slider in the curriculum has seven different phrases', () => {
  assert.ok(scales.length >= 3);
  for (const s of scales) {
    assert.equal(s.say.length, 7, s.q);
    assert.equal(new Set(s.say).size, 7, s.q);
    assert.equal(scaleSay(s, 50), s.say[3]);
  }
  assert.equal(scaleSay({ left: 'tea', right: 'coffee' }, 20), 'Mostly tea', 'a slider without its own phrases still grades');
});

test('the weekend slider: a little left of the middle is not the same as the far left', () => {
  assert.equal(weekend.scene, 'weekend');
  assert.equal(scaleSay(weekend, 0), 'Almost always quiet, at home');
  assert.equal(scaleSay(weekend, 38), 'Usually quiet, with a plan now and then');
  assert.equal(scaleSay(weekend, 50), 'A balance: some quiet, some company');
  assert.equal(scaleSay(weekend, 65), 'Usually with people, with a quiet day in between');
  assert.equal(scaleSay(weekend, 100), 'Almost always full of people and plans');
});

test('the card and the comparisons use the same graded words', () => {
  setAnswer('social', 38); S.share.social = true;
  assert.equal(discoveryData().answers.find((a) => a.key === 'social').text, 'Usually quiet, with a plan now and then');
  const person = { ...PEOPLE[0], prefs: { ...PEOPLE[0].prefs, social: 40 } };
  const line = (r) => [...r.align, ...r.discuss].find((x) => x.topic === 'Weekends').text;
  assert.equal(line(compare({ social: 38 }, person)), 'You both said “usually quiet, with a plan now and then”.');
  assert.match(line(compare({ social: 20 }, person)), /^Close\. You said “mostly quiet, at home”; they said “usually quiet/);
  const far = compare({ social: 95 }, person);
  assert.ok(far.discuss.some((x) => x.topic === 'Weekends' && x.text.includes('almost always full of people and plans')));
});
