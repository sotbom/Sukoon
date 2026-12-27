// The Seven Lights content (0.12, D-98): stories and passages are well formed, and the revision
// kept every saved answer and every journal entry where it was.
import { test } from 'node:test';
import assert from 'node:assert/strict';

const { LIGHTS, MARRIED_LIGHTS, LESSONS, CARDS, passage, lessonById: LESSON_OF } = await import('../www/js/content/journey.js');
const steps = LESSONS.flatMap((l) => l.steps.map((s) => ({ ...s, lesson: l.id })));
const KNOWN = ['read', 'breathe', 'flip', 'choice', 'multi', 'sort', 'order', 'build', 'poll', 'scale', 'reflect', 'story', 'verse'];

test('seven lights, three lessons each (four in Niyyah and Ghar), every step of a known type', () => {
  assert.equal(LIGHTS.length, 7);
  LIGHTS.forEach((l) => assert.equal(l.lessons.length, ['niyyah', 'ghar'].includes(l.id) ? 4 : 3, l.id));
  assert.deepEqual(LIGHTS[0].lessons.map((l) => l.id), ['niyyah-1', 'niyyah-2', 'niyyah-caste', 'niyyah-3']);
  assert.deepEqual(LIGHTS[4].lessons.map((l) => l.id), ['ghar-1', 'ghar-2', 'ghar-jahez', 'ghar-3']);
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

test('Hudaybiyyah in plain words (owner field test, 18 Dec): words to know, many pages, a check, local spelling', () => {
  const lesson = LESSONS.find((l) => l.id === 'aaina-3');
  const i = lesson.steps.findIndex((s) => s.t === 'story');
  const st = lesson.steps[i];
  assert.ok(st.pages.length >= 14);
  assert.equal(st.pages[1].title, 'Words to know');
  assert.equal(lesson.steps[i + 1].t, 'choice', 'a quick check right after the story');
  const text = JSON.stringify(st);
  assert.ok(text.includes('ahram') && !/ihram/i.test(text));
  assert.ok(text.includes('Fatah-e-Makkah'));
});

test('jahez and caste each have their own lesson, with a story before the journal', () => {
  for (const id of ['niyyah-caste', 'ghar-jahez']) {
    const t = LESSONS.find((l) => l.id === id).steps.map((s) => s.t);
    assert.ok(t.indexOf('story') >= 0 && t.indexOf('story') < t.indexOf('reflect'), id);
  }
});

test('the right answer is not always in the same place (0.16.2, D-113)', () => {
  const every = [...new Set([...LIGHTS, ...MARRIED_LIGHTS])].flatMap((l) => l.lessons).flatMap((l) => l.steps);
  const at = [0, 0, 0];
  every.filter((s) => s.t === 'choice').forEach((s) => { assert.ok(s.opts[s.a], s.q); at[s.a]++; });
  const total = at[0] + at[1] + at[2];
  at.forEach((n, i) => assert.ok(n / total >= 0.2 && n / total <= 0.5, `answer ${i + 1} is right ${n} times of ${total}`));
  every.filter((s) => s.t === 'multi').forEach((s) => s.a.forEach((i) => assert.ok(s.opts[i], s.q)));
});

test('a story comes before each journal prompt on the first path too (owner rule, 18 Dec; 0.16.2)', () => {
  LESSONS.forEach((l) => {
    const t = l.steps.map((s) => s.t);
    if (t.includes('reflect')) assert.ok(t.indexOf('story') >= 0 && t.indexOf('story') < t.indexOf('reflect'), l.id);
  });
});

test('no two different couples in the married lessons share a name (0.16.2)', () => {
  const text = (id) => JSON.stringify(LESSON_OF(id).steps);
  assert.ok(!/Rabia|Hamza/.test(text('khandan-3')) && /Rabia/.test(text('tajdeed-2')));
  assert.ok(!/Bilal|Ayesha/.test(text('tarbiyat-2')) && /Bilal/.test(text('tajdeed-3')) && /Ayesha/.test(text('khandan-2')));
});
