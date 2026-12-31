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
const { peerFrom, idFor, convFrom, messageFrom, applyDeleted, familyFrom, receiptFrom, receiptLinesFrom, forgetVanished, openChatId } = await import('../www/js/live.js');
const { compare, personById, PEOPLE } = await import('../www/js/content/people.js');
const { SECTIONS, wardLabel, OTHER_PERSON } = await import('../www/js/content/together.js');

const UID = '11111111-2222-3333-4444-555555555555';

test('woman or man is taken as given, and never guessed (D-119)', () => {
  for (const [gender, g] of [['woman', 'woman'], ['man', 'man'], [undefined, null], ['<b>', null]]) {
    assert.equal(peerFrom({ uid: '00000000-0000-4000-8000-000000000001', handle: 'Calm Lake', gender, card: {} }).g, g);
  }
});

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
  assert.equal(p.g, null, 'any unknown gender is left out, never passes through');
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
  assert.equal(P.chatOpen(ID), false, 'the sample conversation is never opened with a real person');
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
  assert.match(P.stageLabel(ID), /Waiting for the conversation to open/);
  S.wali = null;
});

test('the real conversation (0.8): the server says where it stands, and the stage follows', () => {
  reset({ answers: all(), peerAnswers: all(), further: true, peerFurther: true, waliStatus: 'approved', peerWali: 'approved' });
  S.wali = { name: 'Abbu', relation: 'Father', contact: '0300' };
  assert.equal(P.stageOf(ID), 'chat-soon', 'no word from the server yet (or step 6 not run): it waits');
  P.mirror(ID, { conv: convFrom({ state: 'waiting' }) });
  assert.equal(P.stageOf(ID), 'chat-soon');
  P.mirror(ID, { conv: convFrom({ state: 'ready' }) });
  assert.equal(P.stageOf(ID), 'chat-ready');
  assert.match(P.stageLabel(ID), /can open/);
  P.mirror(ID, { conv: convFrom({ state: 'paused' }) });
  assert.equal(P.stageOf(ID), 'chat-paused');
  P.mirror(ID, { conv: convFrom({ state: 'open', my_topics: ['niyyah', 'money', 'deen'], peer_topics: ['niyyah'] }) });
  assert.equal(P.stageOf(ID), 'live-chat');
  assert.equal(P.liveChatOpen(ID), true);
  assert.equal(P.chatOpen(ID), false, 'the sample conversation is never used for a real person');
  assert.deepEqual(P.path(ID).conv.myTopics, ['niyyah', 'deen'], 'an unknown topic from the server is dropped');
  assert.equal(P.liveTalkedCount(ID), 2);
  assert.match(P.stageLabel(ID), /Conversation open, 2 of 7/);
  P.mirror(ID, { conv: convFrom({ state: 'ended' }), closed: true });
  assert.equal(P.stageOf(ID), 'closed', 'an ended conversation has come to rest');
  assert.equal(P.liveChatOpen(ID), false);
  assert.equal(convFrom(null), null);
  assert.equal(convFrom({ state: 'something new' }).state, 'waiting', 'an unknown state is treated as not open');
  S.wali = null;
});

test('a message from the other person is text, cleaned and limited', () => {
  const m = messageFrom({ id: '12', mine: false, body: '<img src=x onerror=alert(1)>\u0000 Hello\u2028there ' + 'x'.repeat(3000), topic: 'money', created_at: '2026-12-07T10:00:00Z' });
  assert.equal(m.id, 12);
  assert.equal(m.mine, false);
  assert.ok(m.text.startsWith('<img src=x onerror=alert(1)> Hello'), 'kept as plain text (the screen never reads it as markup)');
  assert.ok(!m.text.includes('\u0000') && !m.text.includes('\u2028'), 'control characters are removed');
  assert.equal(m.text.length <= 2000, true);
  assert.equal(m.topic, null, 'an unknown topic is dropped');
  assert.equal(messageFrom({ id: 1, mine: 'yes', body: 'hi', topic: 'deen' }).mine, false, 'only a real true is "mine"');
  assert.equal(messageFrom({ id: 1, mine: true, body: 'hi', topic: 'deen' }).topic, 'deen');
});

test('a wali is shown a relation, never a name (D-53)', () => {
  assert.equal(wardLabel('Father', 'man'), 'Your son');
  assert.equal(wardLabel('Mother', 'woman'), 'Your daughter');
  assert.equal(wardLabel('Elder sister', 'man'), 'Your brother');
  assert.equal(wardLabel('Brother', 'woman'), 'Your sister');
  assert.equal(wardLabel('Grandfather', 'woman'), 'Your granddaughter');
  assert.equal(wardLabel('Uncle', 'man'), 'Your nephew');
  assert.equal(wardLabel('Another guardian', 'woman'), 'The person you stand beside');
  assert.equal(wardLabel('Father', null), 'The person you stand beside');
  assert.equal(OTHER_PERSON, 'a potential spouse');
});

test('a reply keeps the id it answers; a deleted message keeps its place with no text (D-57)', () => {
  const r = messageFrom({ id: 5, mine: true, body: 'yes', topic: 'deen', reply_to: '3', deleted: false });
  assert.equal(r.replyTo, 3); assert.equal(r.deleted, false); assert.equal(r.text, 'yes');
  const d = messageFrom({ id: 6, mine: false, body: 'still here?', topic: 'deen', reply_to: null, deleted: true });
  assert.equal(d.text, ''); assert.equal(d.topic, null); assert.equal(d.deleted, true); assert.equal(d.replyTo, null);
  assert.equal(messageFrom({ id: 7, body: 'x', reply_to: 'abc' }).replyTo, null, 'a broken reply id is ignored');
  assert.equal(messageFrom({ id: 8, body: 'x', deleted: 'yes' }).deleted, false, 'only a real true means deleted');
  const list = [{ id: 1, text: 'a', topic: 'deen', deleted: false }, { id: 2, text: 'b', deleted: false }];
  const out = applyDeleted(list, [2, 99]);
  assert.deepEqual(out.map((m) => [m.id, m.text, m.deleted]), [[1, 'a', false], [2, '', true]]);
  assert.equal(applyDeleted(out, [2]), null, 'nothing new: no change');
  assert.equal(applyDeleted(list, []), null);
});

test('the families answer: only my own answer and whether both said yes (D-58)', () => {
  assert.deepEqual(familyFrom({ mine: true, both: false, ready: true, at: null }), { mine: true, both: false, ready: true, at: null });
  assert.equal(familyFrom({ mine: 'yes', both: 1 }).mine, false, 'only a real true counts');
  assert.equal(familyFrom({ both: true, at: '2026-12-08T10:00:00Z' }).at, Date.parse('2026-12-08T10:00:00Z'));
  assert.equal(familyFrom(null), null);
});

test('a copy for the wali is text only (D-59)', () => {
  assert.deepEqual(receiptFrom({ shared_at: '2026-12-08T10:00:00Z' }), { at: Date.parse('2026-12-08T10:00:00Z') });
  assert.equal(receiptFrom(null), null); assert.equal(receiptFrom({ shared_at: 'x' }), null);
  const lines = receiptLinesFrom([{ mine: true, body: '<b>hi</b>', at: '2026-12-08T10:00:00Z' }, { mine: 'yes', body: '' }, { body: 'ok' }]);
  assert.equal(lines.length, 2, 'empty lines are dropped');
  assert.equal(lines[0].text, '<b>hi</b>', 'kept as text; the screen shows it as text only');
  assert.equal(lines[1].mine, false);
  assert.deepEqual(receiptLinesFrom('nope'), []);
});

test('notices: interest never says who; names only once mutual (D-54, D-60)', async () => {
  const { noticeFrom, reviewNotice } = await import('../www/js/notices.js');
  const at = '2026-12-08T10:00:00Z';
  const i = noticeFrom({ kind: 'interest', peer: UID, handle: 'Graceful Lemon', at });
  assert.ok(i.text.startsWith('Someone is interested in you') && !i.text.includes('Graceful'), 'never who');
  assert.equal(i.href, '#explore');
  const m = noticeFrom({ kind: 'message', peer: UID, handle: 'Graceful\u0000 Lemon', at });
  assert.equal(m.text, 'Graceful Lemon sent you a message.'); assert.equal(m.href, '#chat-u-' + UID);
  assert.equal(noticeFrom({ kind: 'mutual', peer: 'not-a-uid', handle: 'x', at }), null, 'a broken id is dropped');
  assert.equal(noticeFrom({ kind: 'surprise', peer: UID, at }), null, 'unknown kinds are dropped');
  assert.equal(noticeFrom({ kind: 'families', peer: UID, at: 'never' }), null);
  assert.equal(reviewNotice(0), null);
  const r = reviewNotice(3, Date.parse(at));
  assert.equal(r.text, '3 cards are waiting for today’s review.'); assert.equal(r.href, '#review');
  assert.equal(reviewNotice(1, Date.parse(at)).key, r.key, 'one review notice a day');
});

test('a photo from the server is used only as a JPEG data URL, and only when revealed (D-61)', async () => {
  const { safePhoto, photoStateFrom } = await import('../www/js/photo.js');
  const ok = 'data:image/jpeg;base64,/9j/AAAA';
  assert.equal(safePhoto(ok), ok);
  assert.equal(safePhoto('javascript:alert(1)'), null);
  assert.equal(safePhoto('data:image/svg+xml;base64,PHN2Zz4='), null);
  assert.equal(safePhoto(ok + '"><img'), null);
  assert.deepEqual(photoStateFrom({ has_mine: true, mine_agreed: true, revealed: false, their_photo: ok }), { hasMine: true, myCount: 1, mineAgreed: true, revealed: false, theirPhoto: null, theirPhotos: [] });
  assert.deepEqual(photoStateFrom({ has_mine: false, my_count: 2, revealed: true, their_photo: ok, their_photos: [ok, 'javascript:1', ok + 'AAAA'] }).theirPhotos, [{ slot: 1, data: ok }, { slot: 3, data: ok + 'AAAA' }], 'each keeps its place, and anything that is not a JPEG is left out (D-120)');
  assert.equal(photoStateFrom({ revealed: true, their_photo: ok }).theirPhoto, ok);
  assert.equal(photoStateFrom({ revealed: true, their_photo: 'http://x/y.jpg' }).revealed, false);
  assert.equal(photoStateFrom(null), null);
});

test('parting words: only text, and the share flag only when true (0.8.5)', async () => {
  const { partingFrom } = await import('../www/js/live.js');
  assert.deepEqual(partingFrom(null), { reason: null, mine: false, shared: false });
  assert.deepEqual(partingFrom({ reason: 'Far apart', mine: false, shared: true }), { reason: 'Far apart', mine: false, shared: true });
  assert.deepEqual(partingFrom({ reason: { html: '<b>' }, mine: 'yes', shared: 1 }), { reason: null, mine: false, shared: false });
  assert.equal(partingFrom({ reason: 'x'.repeat(900) }).reason.length, 400);
});

test('notices: someone ended a conversation, by name, leading to the chat (0.8.5)', async () => {
  const { noticeFrom } = await import('../www/js/notices.js');
  const e = noticeFrom({ kind: 'ended', peer: UID, handle: 'Graceful Lemon', at: '2026-12-09T10:00:00Z' });
  assert.ok(e.text.startsWith('Graceful Lemon has ended your conversation'));
  assert.equal(e.href, '#chat-u-' + UID);
});

test('an introduction the server no longer has is forgotten here too: no Chat tab points at nothing (0.9.2)', () => {
  const gone = 'u-' + UID, kept = 'u-99999999-2222-3333-4444-555555555555';
  S.shared[gone] = { pathId: 'p-gone', conv: { state: 'open' } }; S.people[gone] = 'mutual';
  S.shared[kept] = { pathId: 'p-kept' }; S.people[kept] = 'mutual';
  S.shared.w1 = { answers: {} };   // a sample person is never touched
  forgetVanished([{ path_id: 'p-kept' }]);
  assert.equal(S.shared[gone], undefined); assert.equal(S.people[gone], undefined);
  assert.ok(S.shared[kept]); assert.equal(S.people[kept], 'mutual'); assert.ok(S.shared.w1);
  assert.equal(openChatId(), null);
  delete S.shared[kept]; delete S.people[kept]; delete S.shared.w1;
});

test('the inbox is red until it is opened, also for words already shown on the full screen (D-120)', async () => {
  const { learnTeam, teamUnread, markTeamSeen } = await import('../www/js/notices.js');
  globalThis.window ||= new EventTarget();
  const { S } = await import('../www/js/store.js');
  S.notices = { list: [], seenAt: 0, toasted: {} };
  const old = { created_at: '2026-12-01T10:00:00Z', seen_at: '2026-12-01T10:05:00Z' }, fresh = { created_at: '2026-12-30T10:00:00Z', seen_at: null };
  learnTeam([old]); assert.equal(teamUnread(), 0, 'what was read before this version stays quiet');
  learnTeam([fresh, old]); assert.equal(teamUnread(), 1);
  learnTeam([{ ...fresh, seen_at: '2026-12-30T10:01:00Z' }, old]); assert.equal(teamUnread(), 1, 'reading it on the full screen is not opening the inbox');
  markTeamSeen([fresh, old]); learnTeam([fresh, old]); assert.equal(teamUnread(), 0);
  learnTeam(null); assert.equal(teamUnread(), 0);
});
