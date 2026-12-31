// The page of a light (D-123): every lesson has its line and its own picture.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PATHS } from '../www/js/content/journey.js';
import { ABOUT } from '../www/js/content/about.js';
import { pictures, inside } from '../www/js/screens/light.js';

const lights = [...new Set([...PATHS.single, ...PATHS.married])];

test('every lesson has a short line about it, and no line is left without a lesson', () => {
  const ids = lights.flatMap((l) => l.lessons.map((x) => x.id));
  assert.deepEqual(Object.keys(ABOUT).sort(), ids.sort());
  for (const [id, [line]] of Object.entries(ABOUT)) assert.ok(line.length > 20 && line.length <= 90, `${id}: ${line.length} letters`);
});

test('no picture is shown twice in one light', () => {
  for (const l of lights) { const p = pictures(l); assert.equal(new Set(p).size, p.length, `${l.id}: ${p}`); }
});

test('what is inside a lesson is told from its steps', () => {
  const l = (id) => lights.flatMap((x) => x.lessons).find((x) => x.id === id);
  assert.deepEqual(inside(l('niyyah-1')), ['Qur’an', '4 cards']);
  assert.ok(inside(l('niyyah-caste')).includes('Hadith'));
});
