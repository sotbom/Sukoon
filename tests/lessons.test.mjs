// The Seven Lights content (0.12, D-98): stories and passages are well formed, and the revision
// kept every saved answer and every journal entry where it was.
import { test } from 'node:test';
import assert from 'node:assert/strict';

const { LIGHTS, LESSONS, CARDS, passage } = await import('../www/js/content/journey.js');
const steps = LESSONS.flatMap((l) => l.steps.map((s) => ({ ...s, lesson: l.id })));
const KNOWN = ['read', 'breathe', 'flip', 'choice', 'multi', 'sort', 'order', 'build', 'poll', 'scale', 'reflect', 'story', 'verse'];

test('seven lights, three lessons each, every step of a known type', () => {
  assert.equal(LIGHTS.length, 7);
  LIGHTS.forEach((l) => assert.equal(l.lessons.length, 3, l.id));
  steps.forEach((s) => assert.ok(KNOWN.includes(s.t), `${s.lesson}: unknown step ${s.t}`));
});

test('every story page shows something, and every passage is complete', () => {
  const passages = [];
  steps.filter((s) => s.t === 'story').forEach((s) => {
    assert.ok(s.pages.length >= 2, `${s.lesson}: a story has at least two pages`);
    s.pages.forEach((pg, i) => assert.ok(pg.html || pg.verse || pg.rows, `${s.lesson} "${s.title}" page ${i + 1} is empty`));
    s.pages.filter((pg) => pg.verse).forEach((pg) => passages.push(pg.verse));
  });
  steps.filter((s) => s.t === 'verse').forEach((s) => passages.push(s));
  assert.ok(passages.length >= 8);
  passages.forEach((v) => {
    assert.match(v.ar, /[؀-ۿ]/, 'Arabic text');
    assert.ok(v.en && v.ref, 'translation and reference');
    const html = passage(v);
    assert.ok(html.includes('dir="rtl"') && html.includes(v.ref));
  });
});

test('the revision kept all eighteen saved answers', () => {
  const saved = steps.filter((s) => s.save).map((s) => s.save).sort();
  assert.deepEqual(saved, ['children', 'chores', 'family_role', 'languages', 'living', 'money', 'musts', 'pace', 'parenting',
    'photos', 'practice', 'qualities', 'relocate', 'repair_style', 'social', 'talk', 'topics', 'work'].sort());
});

test('journal entries written before 0.12 keep their place (keys are counted per lesson)', () => {
  const keys = Object.fromEntries(steps.filter((s) => s.t === 'reflect').map((s) => [s.key, s.title]));
  assert.equal(keys['niyyah-3:0'], 'What marriage means to you');
  assert.equal(keys['niyyah-3:1'], 'What you are still unsure about');
  assert.equal(keys['aaina-3:0'], 'Changing your mind');
  assert.equal(keys['aaina-3:1'], 'On tired days');
  assert.equal(keys['guftagu-3:0'], 'A time someone was misunderstood');
  assert.equal(keys['sulh-3:0'], 'A real disagreement');
  assert.equal(keys['sulh-3:1'], 'When sorry is hard');
  assert.equal(keys['ghar-3:0'], 'The home you imagine');
  assert.equal(keys['deen-3:0'], 'One principle');
  assert.equal(keys['deen-3:1'], 'What shaped you');
  assert.equal(keys['ufuq-3:0'], 'The next few years');
  assert.equal(keys['ufuq-3:1'], 'What a biodata cannot show');
});

test('coloured sort items say the same words as their plain text', () => {
  steps.filter((s) => s.t === 'sort').flatMap((s) => s.items).filter((it) => it[2]).forEach(([text, , html]) => {
    assert.equal(html.replace(/<[^>]+>/g, ''), text);
  });
  CARDS.forEach((c) => assert.ok(c.front && c.back));
});
