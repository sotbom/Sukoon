// The ring of lights and resting on a card (D-121): the movement and the choice of card, without a browser.
import test from 'node:test';
import assert from 'node:assert/strict';

const values = new Map();
globalThis.localStorage = { getItem: (k) => values.get(k) || null, setItem: (k, v) => values.set(k, v), removeItem: (k) => values.delete(k) };
const { poseAt, pointAt, lightsText, LOOP } = await import('../www/js/light-string.js');
const { chooseCard } = await import('../www/js/rest.js');
const at = { r: 10, long: 124, x0: 14, x1: 75, y: 16 };

test('one turn goes from ring to string to beads and back to the same ring', () => {
  assert.deepEqual(poseAt(0), { open: 0, bead: 0, spin: 0 });
  const mid = poseAt(3000);
  assert.ok(mid.open === 1 && mid.bead === 1, 'beads on a straight string in the middle');
  assert.ok(poseAt(1300).bead === 0 && poseAt(1300).open > 0.5, 'it opens before it divides');
  assert.deepEqual(poseAt(LOOP), poseAt(0));
  // no jumps: 60 pictures a second, never more than a small step (a whole turn of the ring is the same as none)
  for (let t = 0; t < LOOP; t += 16) for (const k of ['open', 'bead', 'spin']) {
    const d = Math.abs(poseAt(t + 16)[k] - poseAt(t)[k]);
    assert.ok(Math.min(d, k === 'spin' ? 1 - d : d) < 0.06, `${k} jumps at ${t}`);
  }
});

test('closed, the two ends meet in a circle; open, it is a level line; in between it stays inside its place', () => {
  const [a, b] = [-0.5, 0.5].map((s) => pointAt(s, { open: 0 }, at));
  assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6);
  for (const s of [-0.4, 0, 0.3]) assert.ok(Math.abs(Math.hypot(...pointAt(s, { open: 0 }, at).map((v, i) => v - [14, 16][i])) - 10) < 1e-6);
  assert.deepEqual(pointAt(-0.5, { open: 1 }, at), [13, 16]);
  assert.deepEqual(pointAt(0.5, { open: 1 }, at), [137, 16]);
  for (let open = 0; open <= 1; open += 0.05) for (let s = -0.5; s <= 0.5; s += 0.05) {
    const [x, y] = pointAt(s, { open }, at);
    assert.ok(x > 0 && x < 150 && y > 2 && y < 30, `outside at ${open}, ${s}: ${x}, ${y}`);
  }
});

test('the words say how many lights are lit', () => {
  assert.equal(lightsText(3), '3 of 7 lights lit');
  assert.equal(lightsText(7), 'All seven lights lit');
});

test('the card being looked at: the first at the top, the last at the bottom, none when none can be seen', () => {
  const boxes = [[60, 260], [274, 474], [488, 688]].map(([top, bottom]) => ({ top, bottom }));
  assert.equal(chooseCard(boxes, 700, 0), 0);
  assert.equal(chooseCard(boxes, 700, 0.5), 1);
  assert.equal(chooseCard(boxes, 700, 1), 2);
  assert.equal(chooseCard([{ top: 660, bottom: 860 }], 700, 0), -1, 'only an edge of it is on the screen');
  assert.equal(chooseCard([], 700, 0), -1);
});
