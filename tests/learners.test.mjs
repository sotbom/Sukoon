// Two ways to use the app (0.14.0, D-104): to learn only (before marriage, or married), or the matrimonial service.
// What the phone shows for each. The server side is tested in supabase/tests/27_learners.test.sql (step 29).
// Run with `npm test`. No browser needed.
import test from 'node:test';
import assert from 'node:assert/strict';

const values = new Map();
globalThis.localStorage = { getItem: (k) => values.get(k) || null, setItem: (k, v) => values.set(k, v), removeItem: (k) => values.delete(k) };

const store = await import('../www/js/store.js');
const { S, learner, track, myLights, myLessons, litCount, lightLit, currentLesson, lessonUnlocked, lightNo, exploreOpen, canAppear, canExpress } = store;
const { LIGHTS, LESSONS, MARRIED_LIGHTS, PATHS, CARDS, lessonById, lightById, cardById } = await import('../www/js/content/journey.js');

const finish = (lights) => { for (const l of lights) for (const x of l.lessons) S.lessons[x.id] = { at: 1 }; };
const as = (role, t = null) => { S.role = role; S.track = t; S.lessons = {}; S.admin = false; S.access = null; S.demo.unlockAll = false; };

test('a seeker and an unmarried learner follow the same seven lights', () => {
  as('seeker');
  assert.equal(track(), 'single');
  assert.equal(myLights(), LIGHTS);
  as('learner', 'single');
  assert.ok(learner());
  assert.equal(myLights(), LIGHTS);
  assert.equal(myLessons().length, LESSONS.length);
  assert.equal(currentLesson().id, 'niyyah-1');
});

test('the married path skips choosing a spouse and shares Guftagu and Sulh', () => {
  as('learner', 'married');
  assert.equal(track(), 'married');
  const ids = myLights().map((l) => l.id);
  assert.deepEqual(ids, ['tajdeed', 'guftagu', 'sulh', 'huqooq', 'khandan', 'qurbat', 'tarbiyat']);
  assert.equal(PATHS.married, MARRIED_LIGHTS);
  for (const id of ['niyyah', 'aaina', 'ghar', 'deen', 'ufuq']) assert.ok(!ids.includes(id), `${id} is not on the married path`);
  assert.equal(myLights()[1], lightById('guftagu'), 'the same light object, so progress counts on both paths');
  assert.equal(currentLesson().id, 'tajdeed-1');
  assert.equal(lightNo(lightById('sulh')), 3, 'Sulh is the third light here');
  assert.equal(lightById('sulh').n, 4, 'and stays the fourth on the first path');
});

test('the married lessons are found by their address, in order, with their cards', () => {
  as('learner', 'married');
  const t1 = lessonById('tajdeed-1');
  assert.ok(t1 && t1.light === lightById('tajdeed'));
  assert.ok(lessonUnlocked(t1));
  assert.ok(!lessonUnlocked(lessonById('tajdeed-2')), 'one step at a time');
  S.lessons['tajdeed-1'] = { at: 1 };
  assert.ok(lessonUnlocked(lessonById('tajdeed-2')));
  for (const l of lightById('tajdeed').lessons) for (const c of l.cards) assert.ok(cardById(c), `card ${c} exists`);
  assert.ok(CARDS.filter((c) => c.light === 'tajdeed').length >= 4);
  const keys = lightById('tajdeed').lessons.flatMap((l) => l.steps).filter((s) => s.t === 'reflect').map((s) => s.key);
  assert.deepEqual(keys, ['tajdeed-3:0', 'tajdeed-3:1'], 'journal keys of their own');
  assert.ok(!lightById('tajdeed').lessons.flatMap((l) => l.steps).some((s) => s.save), 'no saved answers: nothing here feeds a card');
});

test('all seven married lights are written: three lessons each, no step that feeds a card', () => {
  as('learner', 'married');
  assert.equal(myLights().filter((l) => l.soon).length, 0);
  myLights().forEach((l) => assert.equal(l.lessons.length, 3, l.id));
  const own = myLights().filter((l) => !LIGHTS.includes(l));
  assert.deepEqual(own.map((l) => l.id), ['tajdeed', 'huqooq', 'khandan', 'qurbat', 'tarbiyat']);
  for (const l of own) {
    assert.equal(l.lessons[2].kind, 'reflect', `${l.id} ends with a reflection`);
    for (const lesson of l.lessons) {
      assert.equal(lesson.light, l);
      for (const c of lesson.cards) assert.equal(cardById(c)?.light, l.id, `card ${c} belongs to ${l.id}`);
      assert.ok(!lesson.steps.some((s) => s.save), `${lesson.id}: nothing feeds a card`);
      const reflects = lesson.steps.filter((s) => s.t === 'reflect');
      reflects.forEach((s, i) => assert.equal(s.key, `${lesson.id}:${i}`));
      // a story comes before each journal prompt (owner rule, 2026-12-18)
      if (reflects.length) assert.ok(lesson.steps.findIndex((s) => s.t === 'story') < lesson.steps.indexOf(reflects[0]), `${lesson.id}: a story first`);
    }
  }
  finish(myLights());
  assert.equal(litCount(), 7);
  assert.equal(currentLesson(), null);
});

test('every passage on the married path is complete', () => {
  const steps = MARRIED_LIGHTS.flatMap((l) => l.lessons).flatMap((l) => l.steps);
  const passages = [...steps.filter((s) => s.t === 'verse'), ...steps.filter((s) => s.t === 'story').flatMap((s) => s.pages.filter((p) => p.verse).map((p) => p.verse))];
  assert.ok(passages.length >= 15);
  passages.forEach((v) => { assert.match(v.ar, /[؀-ۿ]/); assert.ok(v.en && v.ref, v.ref); });
});

test('a learner has no Explore, whatever their lights', () => {
  as('learner', 'single');
  finish(LIGHTS);
  assert.equal(litCount(), 7);
  assert.ok(!exploreOpen() && !canAppear() && !canExpress());
  S.access = { counted: 7 };
  assert.ok(!exploreOpen(), 'not even if the server counted seven');
  S.role = 'seeker';
  assert.ok(exploreOpen() && canExpress(), 'the same lessons open Explore once they join the matrimonial service');
});

test('lessons done on one path stay done on the other', () => {
  as('learner', 'single');
  finish([lightById('guftagu'), lightById('sulh')]);
  S.track = 'married';
  assert.ok(lightLit(myLights()[1]) && lightLit(myLights()[2]));
  assert.equal(litCount(), 2);
});
