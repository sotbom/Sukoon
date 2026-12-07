// Real people (0.7): cleaning another person's card, and the stages of a path with a real person.
// The database rules are tested in supabase/tests/03_paths.test.sql; the whole walk in tests/browser-two-phones.mjs.
// Run with `npm test`. No browser needed.
import test from 'node:test';
import assert from 'node:assert/strict';

const values = new Map();
globalThis.localStorage = { getItem: (k) => values.get(k) || null, setItem: (k, v) => values.set(k, v), removeItem: (k) => values.delete(k) };
localStorage.setItem('sukoon.state.v1', JSON.stringify({ onboarded: true, profile: { handle: 'Quiet Jasmine', gender: 'woman' } }));

const { S } = await import('../www/js/store.js');
const P = await import('../www/js/shared-path.js');
const { peerFrom, idFor } = await import('../www/js/live.js');
const { compare, personById, PEOPLE } = await import('../www/js/content/people.js');
const { SECTIONS } = await import('../www/js/content/together.js');

const UID = '11111111-2222-3333-4444-555555555555';

test('a real person gets an id that cannot be mistaken for a sample, and is found by the screens', () => {
  const p = peerFrom({ uid: UID, handle: 'Graceful Lemon', gender: 'man', card: {} });
  assert.equal(p.id, 'u-' + UID);
  assert.equal(idFor(UID), p.id);
  assert.equal(P.isLive(p.id), true);
  assert.equal(P.isLive(PEOPLE[0].id), false, 'a sample person is not live');
  S.live.peers[p.id] = p;
  assert.equal(personById(p.id).handle, 'Graceful Lemon');
  assert.equal(personById('nobody'), undefined);
  delete S.live.peers[p.id];
});

test('another person’s card is cleaned: control characters, size, and shape', () => {
  const p = peerFrom({
    uid: UID, handle: 'Name\u0000with breaks\n', gender: 'robot',
    card: {
      age: '25–29\u0007', region: 'Lahore'.padEnd(200, 'x'),
      narratives: [
        { key: 'about', text: 'x'.repeat(5000) },
        { key: 'constructor', text: 'not an allowed key' },
        { key: 'hopes', text: 'Line one\nLine two' },
        null, 42,
      ],
      answers: [{ key: 'a', label: 'Label', text: 'Text\u0000here' }, { key: 'b', label: '', text: 'no label' }, 'junk'],
    },
  });
  assert.equal(p.handle, 'Name with breaks');
  assert.equal(p.g, 'woman', 'any unknown gender falls back, never passes through');
  assert.equal(p.age, '25–29');
  assert.equal(p.region.length, 40);
  assert.equal(p.about.length, 900);
  assert.equal(p.hopes, 'Line one\nLine two', 'paragraph breaks are kept');
  assert.equal(p.stage, '');
  assert.deepEqual(p.said, [{ key: 'a', label: 'Label', text: 'Text here' }]);
  assert.ok(!Object.hasOwn(p.prefs, 'constructor') && !Object.hasOwn(p, '__proto__'));
});

test('a card that is not an object is harmless', () => {
  for (const card of [null, undefined, 'text', 7, [], [1, 2], { narratives: 'x', answers: { a: 1 }, prefs: 'x' }]) {
    const p = peerFrom({ uid: UID, handle: undefined, gender: undefined, card });
    assert.equal(p.handle, 'Someone');
    assert.deepEqual(p.said, []);
    assert.deepEqual(p.prefs, {});
    assert.deepEqual(p.langs, []);
  }
});

test('preferences: only known keys, strings stay short, scales stay in range, lists stay lists', () => {
  const p = peerFrom({
    uid: UID, handle: 'X', gender: 'man',
    card: { prefs: {
      living: 'own_place', children: 'y'.repeat(300), money: 5, evil: '<script>', __proto__: { polluted: 1 },
      pace: 40, social: 140, languages: ['Urdu', 3, 'Punjabi', { a: 1 }], topics: 'books', family_now: 'close',
    } },
  });
  assert.equal(p.prefs.living, 'own_place');
  assert.equal(p.prefs.children.length, 40);
  assert.ok(!('money' in p.prefs), 'a number is not a choice');
  assert.ok(!('evil' in p.prefs));
  assert.equal(p.prefs.pace, 40);
  assert.ok(!('social' in p.prefs), 'out of range is dropped');
  assert.deepEqual(p.langs, ['Urdu', 'Punjabi']);
  assert.deepEqual(p.topics, [], 'a list that is not a list is dropped');
  assert.equal(p.family, 'close');
  assert.equal({}.polluted, undefined);
});

test('markup in a name or a card stays characters: nothing here turns text into elements', () => {
  const evil = '<img src=x onerror=window.__pwned=1>';
  const p = peerFrom({ uid: UID, handle: evil, gender: 'man', card: { narratives: [{ key: 'about', text: evil }] } });
  // Cleaning keeps the characters (the screens print them with textContent); the database also refuses them in a handle.
  assert.equal(p.about, evil);
  assert.equal(typeof p.handle, 'string');
});

test('compare works against a real person who has shared only some answers', () => {
  const mine = { living: 'own_place', children: 'soon', pace: 20, social: 80, languages: ['Urdu'], topics: ['books'] };
  const p = peerFrom({ uid: UID, handle: 'X', gender: 'man', card: { prefs: { living: 'own_place', children: 'later', languages: ['Urdu', 'English'] } } });
  const r = compare(mine, p);
  assert.ok(r.align.some((a) => /both chose/.test(a.text)), 'agreement is shown');
  assert.ok(r.discuss.some((d) => /They chose/.test(d.text)), 'a difference is shown');
  assert.ok(r.align.some((a) => a.topic === 'Language'));
  assert.ok(!r.align.concat(r.discuss).some((x) => /undefined|null|NaN/.test(x.text)), 'nothing invented for what they did not share');
  const none = compare(mine, peerFrom({ uid: UID, handle: 'X', gender: 'man', card: {} }));
  assert.deepEqual(none.align, []);
  assert.deepEqual(none.discuss, []);
});

// ───────────── the stages of a path with a real person ─────────────
const ID = idFor(UID);
const all = (extra = {}) => Object.fromEntries(SECTIONS.map((s) => [s.id, { text: 'answer ' + s.id, at: 1, ...extra }]));

function reset(state = {}) {
  S.people[ID] = 'mutual';
  S.shared[ID] = { answers: {}, peerAnswers: {}, further: null, peerFurther: null, waliStatus: null, peerWali: null, closed: false, ...state };
}

test('lights: lit only when BOTH have sealed; then "wait" once all seven of mine are written', () => {
  reset();
  assert.equal(P.stageOf(ID), 'lights');
  P.mirror(ID, { answers: { niyyah: { text: 'mine', at: 1 } } });
  assert.deepEqual(P.litIds(ID), [], 'my seal alone lights nothing for a real person');
  P.mirror(ID, { peerAnswers: { niyyah: { text: 'theirs', at: 2 } } });
  assert.deepEqual(P.litIds(ID), ['niyyah']);
  P.mirror(ID, { answers: all() });
  assert.equal(P.mySealedCount(ID), 7);
  assert.equal(P.stageOf(ID), 'wait-lights', 'all of mine written, the others still being waited for');
  P.mirror(ID, { peerAnswers: all() });
  assert.equal(P.allLit(ID), true);
  assert.equal(P.stageOf(ID), 'further');
});

test('nothing about a real person is simulated, and nothing is sealed or decided on this device', () => {
  reset({ answers: all(), peerAnswers: all() });
  assert.equal(P.commitAnswer(ID, 'niyyah', 'x'), false);
  assert.equal(P.chooseFurther(ID), false);
  assert.equal(P.simulatePeerFurther(ID, true), false);
  assert.equal(P.path(ID).peerFurther, null, 'their answer is not made up');
  assert.equal(P.chatOpen(ID), false, 'the conversation is not open for a real person yet');
});

test('take it further, wali, and the honest end of this version', () => {
  reset({ answers: all(), peerAnswers: all(), further: true });
  assert.equal(P.stageOf(ID), 'wait-further');
  P.mirror(ID, { peerFurther: true });
  S.wali = null; S.noWali = null;
  assert.equal(P.stageOf(ID), 'wali', 'a wali (or a declared reason) comes first');
  S.wali = { name: 'Abbu', relation: 'Father', contact: '0300' };
  P.mirror(ID, { waliStatus: 'pending' });
  assert.equal(P.stageOf(ID), 'wali-pending');
  P.mirror(ID, { waliStatus: 'declined' });
  assert.equal(P.stageOf(ID), 'wali-declined');
  P.mirror(ID, { waliStatus: 'approved', peerWali: 'none' });
  assert.equal(P.stageOf(ID), 'peer-nowali', 'told THAT they have no wali, once');
  P.mirror(ID, { peerNoWaliSeen: true });
  assert.equal(P.stageOf(ID), 'chat-soon');
  P.mirror(ID, { peerWali: 'declined' });
  assert.equal(P.stageOf(ID), 'closed', 'their wali said no: it comes to rest');
  P.mirror(ID, { peerWali: 'approved' });
  assert.equal(P.stageOf(ID), 'chat-soon');
  assert.equal(P.stageOf(ID) === 'chat', false);
  S.wali = null;
});

test('a changed answer about their wali must be acknowledged afresh', () => {
  reset({ answers: all(), peerAnswers: all(), further: true, peerFurther: true, waliStatus: 'approved', peerWali: 'none', peerNoWaliSeen: true });
  S.wali = { name: 'Abbu', relation: 'Father', contact: '0300' };
  P.mirror(ID, { peerWali: 'approved' });
  assert.equal(P.path(ID).peerNoWaliSeen, false);
  S.wali = null;
});

test('closed: either one stepping back, or a "no", ends it for both', () => {
  reset({ answers: all(), peerAnswers: all(), further: true, peerFurther: false });
  assert.equal(P.stageOf(ID), 'closed');
  reset({ answers: { niyyah: { text: 'mine', at: 1 } }, closed: true, closedByMe: false });
  assert.equal(P.stageOf(ID), 'closed', 'even in the middle of the lights');
  reset();
  S.people[ID] = 'sent';
  assert.equal(P.stageOf(ID), 'none', 'interest alone opens no path');
});

test('stage labels say honestly where a real path stands', () => {
  reset({ answers: all(), peerAnswers: {} });
  assert.match(P.stageLabel(ID), /Waiting for them to finish/);
  reset({ answers: all(), peerAnswers: all(), further: true, peerFurther: true, waliStatus: 'approved', peerWali: 'approved' });
  S.wali = { name: 'Abbu', relation: 'Father', contact: '0300' };
  assert.match(P.stageLabel(ID), /opens in the next version/);
  S.wali = null;
});
