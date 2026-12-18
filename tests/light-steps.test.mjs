// Explore opens step by step with the seven lights (0.13.0, D-102): what the app shows at each step.
// The rules themselves are in the database and tested in supabase/tests/25_light_steps.test.sql.
// Run with `npm test`. No browser needed.
import test from 'node:test';
import assert from 'node:assert/strict';

const values = new Map();
globalThis.localStorage = { getItem: (k) => values.get(k) || null, setItem: (k, v) => values.set(k, v), removeItem: (k) => values.delete(k) };
localStorage.setItem('sukoon.state.v1', JSON.stringify({ onboarded: true, profile: { handle: 'Quiet Jasmine', gender: 'woman' } }));

const store = await import('../www/js/store.js');
const { S, litCount, exploreLights, exploreOpen, canAppear, canExpress, mayUnlock, unlocked, lessonUnlocked } = store;
const { LIGHTS, LESSONS } = await import('../www/js/content/journey.js');
const { peerFrom } = await import('../www/js/live.js');
const { noticeFrom } = await import('../www/js/notices.js');

const UID = '11111111-2222-3333-4444-555555555555';
const light = (n) => { S.lessons = {}; for (const l of LIGHTS.slice(0, n)) for (const x of l.lessons) S.lessons[x.id] = { at: 1 }; };

test('the steps follow the lights lit on this phone', () => {
  light(0);
  assert.equal(litCount(), 0);
  assert.ok(!exploreOpen() && !canAppear() && !canExpress(), 'nothing before the first light');
  light(1);
  assert.ok(exploreOpen() && !canAppear() && !canExpress(), 'light 1: look and star');
  light(3);
  assert.ok(exploreOpen() && canAppear() && !canExpress(), 'light 3: appear and answer');
  light(7);
  assert.ok(canExpress(), 'all seven: send interest');
  assert.equal(exploreLights(), 7);
});

test('“Unlock everything” works only for admins and testers (D-102)', () => {
  light(0);
  S.admin = false; S.access = null; S.demo.unlockAll = true;
  assert.equal(mayUnlock(), false);
  assert.equal(unlocked(), false, 'a normal person switching it on changes nothing');
  assert.ok(!exploreOpen() && !lessonUnlocked(LESSONS[1]), 'lessons and Explore stay in order');
  S.access = { may_unlock: true, counted: 0 };
  assert.ok(unlocked() && canExpress() && lessonUnlocked(LESSONS[5]), 'a tester unlocks everything');
  S.access = null; S.admin = true;
  assert.ok(unlocked() && canExpress(), 'an admin too');
  S.admin = false; S.demo.unlockAll = false;
});

test('the server’s count wins when it is higher (a tester, or the gate switched off)', () => {
  light(1);
  S.access = { counted: 7, may_unlock: false };
  assert.ok(canExpress());
  S.access = { counted: 0 };
  assert.ok(exploreOpen() && !canAppear(), 'this phone’s own lights still count');
  S.access = null;
});

test('a person from the server keeps their number of lights only when it is a whole number from 0 to 7', () => {
  assert.equal(peerFrom({ uid: UID, handle: 'A', gender: 'man', card: {}, lights: 3 }).lights, 3);
  assert.equal(peerFrom({ uid: UID, handle: 'A', gender: 'man', card: {}, lights: 9 }).lights, null);
  assert.equal(peerFrom({ uid: UID, handle: 'A', gender: 'man', card: {}, lights: '7' }).lights, null);
  assert.equal(peerFrom({ uid: UID, handle: 'A', gender: 'man', card: {} }).lights, null, 'an older server: no dots');
});

test('notices: interest asks to finish the lessons; a waiting mutual names the person', () => {
  const at = '2026-12-18T10:00:00Z';
  light(1);
  let n = noticeFrom({ kind: 'interest', peer: null, at });
  assert.match(n.text, /^Someone is interested in you\. Finish your lessons to answer them\.$/);
  light(3);
  n = noticeFrom({ kind: 'interest', peer: null, at });
  assert.match(n.text, /You can see who in Explore and answer/);
  light(7);
  n = noticeFrom({ kind: 'interest', peer: UID, handle: 'Graceful Lemon', at });
  assert.ok(!n.text.includes('Graceful'), 'interest still never says who (D-54)');
  const w = noticeFrom({ kind: 'waiting', peer: UID, handle: 'Graceful Lemon', at });
  assert.match(w.text, /Graceful Lemon/);
  assert.match(w.text, /finished the seven lights/);
  assert.equal(w.href, '#person-u-' + UID);
  assert.equal(noticeFrom({ kind: 'waiting', peer: 'nope', handle: 'x', at }), null, 'a broken id is dropped');
});
