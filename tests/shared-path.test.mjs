// Rules of the shared path (0.3): seven lights, "take it further?", wali approval, conversation,
// the final question, families. Run with `npm test`. No browser needed.
import test from 'node:test';
import assert from 'node:assert/strict';

const values = new Map();
globalThis.localStorage = { getItem: (k) => values.get(k) || null, setItem: (k, v) => values.set(k, v), removeItem: (k) => values.delete(k) };
// A device that still holds 0.2 data: one revealed answer per person, kept under `reveals`.
localStorage.setItem('sukoon.state.v1', JSON.stringify({
  onboarded: true, profile: { handle: 'Quiet Jasmine', gender: 'woman' },
  people: { m1: 'mutual' }, reveals: { m1: { promptId: 'conflict', text: 'An old answer about a disagreement', at: 7 } },
}));

const { S, resetAll, setAnswer } = await import('../www/js/store.js');
const P = await import('../www/js/shared-path.js');
const { SECTIONS, GUIDE, sampleReply, WALI_RELATIONS } = await import('../www/js/content/together.js');
const { PEOPLE } = await import('../www/js/content/people.js');
const { TAARUF } = await import('../www/js/content/taaruf.js');
const { discoveryData } = await import('../www/js/profile-data.js');

const IDS = SECTIONS.map((s) => s.id);
const lightAll = (id) => IDS.forEach((s) => assert.equal(P.commitAnswer(id, s, 'answer for ' + s), true));
const wali = { name: 'Abbu', relation: 'Father', contact: '0300 0000000' };

test('0.2 data: an earlier revealed answer is carried over as a draft, and new settings get defaults', () => {
  assert.equal(P.path('m1').legacy.sulh.text, 'An old answer about a disagreement');
  assert.deepEqual(P.litIds('m1'), [], 'a carried-over draft is not a sealed answer');
  assert.equal(S.settings.sound, true);
  assert.equal(S.taaruf.done, false);
  assert.equal(S.wali, null);
});

test('content: seven sections, each with a question, guidance and follow-up questions; every sample person answers all seven', () => {
  assert.deepEqual(IDS, ['niyyah', 'aaina', 'guftagu', 'sulh', 'ghar', 'deen', 'ufuq']);
  for (const s of SECTIONS) {
    for (const key of ['q', 'sample', 'tip', 'calm', 'pref', 'prefTitle']) assert.ok(s[key], `${s.id}.${key}`);
    assert.ok(s.more.length >= 2, `${s.id} has at least two follow-up questions`);
    for (const p of PEOPLE) {
      assert.ok(p.answers[s.id]?.length > 20, `${p.id} answers ${s.id}`);
      for (const [q, reply] of s.more) { const r = reply(p); assert.ok(typeof r === 'string' && r.length > 8 && !/undefined|null/.test(r), `${p.id} reply to "${q}"`); }
    }
  }
  for (const key of ['start', 'further', 'waitFurther', 'wali', 'waliWaiting', 'chat', 'decision', 'waitDecision', 'families', 'ended', 'forWali']) assert.ok(GUIDE[key], 'guide.' + key);
  assert.ok(WALI_RELATIONS.woman.length && WALI_RELATIONS.man.length);
});

test('lights: answers are sealed in order, only after mutual interest, and never rewritten', () => {
  resetAll();
  assert.equal(P.commitAnswer('m1', 'niyyah', 'too early'), false, 'no mutual interest yet');
  S.people.m1 = 'sent';
  assert.equal(P.commitAnswer('m1', 'niyyah', 'one-sided'), false, 'one-sided interest opens nothing');
  S.people.m1 = 'mutual';
  assert.equal(P.stageOf('m1'), 'lights');
  assert.equal(P.commitAnswer('m1', 'aaina', 'skipping ahead'), false);
  assert.equal(P.commitAnswer('m1', 'niyyah', '   '), false);
  assert.equal(P.commitAnswer('m1', 'niyyah', 'first'), true);
  assert.equal(P.commitAnswer('m1', 'niyyah', 'changed my mind'), false);
  assert.equal(P.path('m1').answers.niyyah.text, 'first');
  assert.equal(P.nextSection('m1').id, 'aaina');
});

test('further: asked only after all seven; a one-sided yes records nothing about the other person', () => {
  assert.equal(P.chooseFurther('m1'), false, 'not before all seven lights');
  IDS.slice(1).forEach((s) => assert.equal(P.commitAnswer('m1', s, 'answer for ' + s), true));
  assert.equal(P.stageOf('m1'), 'further');
  assert.equal(P.simulatePeerFurther('m1', true), false, 'their answer is only learned after yours');
  assert.equal(P.chooseFurther('m1'), true);
  assert.equal(P.stageOf('m1'), 'wait-further');
  assert.equal(P.bothFurther('m1'), false);
  assert.equal(P.simulatePeerFurther('m1', false), true);
  assert.equal(P.stageOf('m1'), 'closed');
  assert.equal(P.simulatePeerFurther('m1', true), true);
  assert.equal(P.stageOf('m1'), 'wali');
});

test('wali: a name and a usable number are required; the conversation opens only when both walis approve', () => {
  assert.equal(P.setWali({ name: 'Abbu', relation: 'Father', contact: '12345' }), false);
  assert.equal(P.setWali({ name: '', relation: 'Father', contact: '0300 0000000' }), false);
  assert.equal(P.inviteWali('m1'), false, 'no wali saved yet');
  assert.equal(P.setWali(wali), true);
  assert.equal(P.inviteWali('m1'), true);
  assert.equal(P.stageOf('m1'), 'wali-pending');
  assert.equal(P.chatOpen('m1'), false);
  assert.equal(P.sendMessage('m1', 'hello'), 0, 'no messages before approval');
  assert.equal(P.waliRespond('m1', 'maybe'), false);
  assert.equal(P.waliRespond('m1', 'declined'), true);
  assert.equal(P.stageOf('m1'), 'wali-declined');
  assert.equal(P.waliRespond('m1', 'approved'), true);
  assert.equal(P.stageOf('m1'), 'peer-wali');
  assert.equal(P.chatOpen('m1'), false, 'one approval is not enough');
  assert.equal(P.simulatePeerWali('m1', 'approved'), true);
  assert.equal(P.chatOpen('m1'), true);
  assert.equal(P.stageOf('m1'), 'chat');
});

test('conversation: messages, sample replies, and the seven topics', () => {
  S.demo.auto = true;
  assert.equal(P.simulateReply('zz'), false);
  assert.equal(P.openChat('m1'), true);
  const before = P.path('m1').chat.length;
  assert.equal(P.openChat('m1'), true);
  assert.equal(P.path('m1').chat.length, before, 'opening twice does not repeat the greeting');
  assert.equal(P.sendMessage('m1', '   '), 0);
  const question = SECTIONS[0].more[0][0];
  assert.ok(P.sendMessage('m1', question) > 0);
  const [mine, theirs] = P.path('m1').chat.slice(-2);
  assert.equal(mine.from, 'me'); assert.equal(theirs.from, 'them'); assert.equal(theirs.sample, true);
  assert.ok(theirs.at > mine.at, 'the sample reply arrives after a pause');
  assert.ok(theirs.text.startsWith(SECTIONS[0].more[0][1](PEOPLE.find((p) => p.id === 'm1'))));
  assert.ok(sampleReply(PEOPLE[0], 'something unscripted', 0).length > 5);
  assert.equal(P.markTalked('m1', 'nonsense', true), false);
  assert.equal(P.decide('m1', 'yes'), false, 'not before all seven are talked through');
  IDS.forEach((s) => assert.equal(P.markTalked('m1', s, true), true));
  assert.equal(P.talkedCount('m1'), 7);
  P.markTalked('m1', 'deen', false);
  assert.equal(P.allTalked('m1'), false);
  assert.equal(P.stageOf('m1'), 'chat');
  P.markTalked('m1', 'deen', true);
  assert.equal(P.stageOf('m1'), 'decision');
});

test('the question: private until both say yes; then the families are told', () => {
  assert.equal(P.simulatePeerDecision('m1', true), false, 'their answer is only learned after yours');
  assert.equal(P.decide('m1', 'no'), false, 'a no ends the introduction instead of being stored');
  assert.equal(P.decide('m1', 'yes'), true);
  assert.equal(P.stageOf('m1'), 'wait-decision');
  assert.equal(P.familiesInformed('m1'), false);
  assert.equal(P.simulatePeerDecision('m1', false), true);
  assert.equal(P.stageOf('m1'), 'closed');
  assert.equal(P.simulatePeerDecision('m1', true), true);
  assert.equal(P.stageOf('m1'), 'families');
  assert.equal(P.familiesInformed('m1'), true);
});

test('a wali who withdraws closes the conversation, even after both said yes', () => {
  assert.equal(P.waliRespond('m1', 'declined'), true);
  assert.equal(P.chatOpen('m1'), false);
  assert.equal(P.familiesInformed('m1'), false);
  assert.equal(P.sendMessage('m1', 'still there?'), 0);
  assert.equal(P.stageOf('m1'), 'wali-declined');
  P.waliRespond('m1', 'approved');
  assert.equal(P.chatOpen('m1'), true);
});

test('changing or removing the wali cancels every approval they gave', () => {
  S.people.m2 = 'mutual'; lightAll('m2'); P.chooseFurther('m2'); P.simulatePeerFurther('m2', true); P.inviteWali('m2'); P.waliRespond('m2', 'approved'); P.simulatePeerWali('m2', 'approved');
  assert.equal(P.chatOpen('m2'), true);
  assert.equal(P.setWali({ ...wali }), true);
  assert.equal(P.chatOpen('m2'), true, 'saving the same wali again changes nothing');
  assert.equal(P.setWali({ name: 'Bhai', relation: 'Brother', contact: '0311 1111111' }), true);
  assert.equal(P.chatOpen('m1'), false); assert.equal(P.chatOpen('m2'), false);
  assert.equal(P.stageOf('m2'), 'wali');
  P.inviteWali('m2'); P.waliRespond('m2', 'approved');
  assert.equal(P.chatOpen('m2'), true);
  P.forgetWali();
  assert.equal(S.wali, null);
  assert.equal(P.chatOpen('m2'), false);
  assert.ok(!JSON.stringify(S).includes('0311 1111111'), 'the removed number is gone from the device');
});

test('stepping back deletes the answers, messages and notes for that introduction only', () => {
  S.notes.m1 = { niyyah: { text: 'private note' } };
  P.endIntroduction('m1');
  assert.equal(S.people.m1, 'ended');
  assert.equal(S.shared.m1, undefined); assert.equal(S.notes.m1, undefined);
  assert.equal(P.stageOf('m1'), 'none');
  assert.equal(P.commitAnswer('m1', 'niyyah', 'again'), false);
  assert.equal(P.litIds('m2').length, 7, 'another introduction is untouched');
});

test('taaruf: questions are well formed, and the card shows only what is switched on', () => {
  assert.equal(new Set(TAARUF.map((q) => q.key)).size, TAARUF.length);
  for (const q of TAARUF) {
    assert.ok(q.say && q.label && q.ack && q.chapter, q.key);
    if (q.kind !== 'text') assert.ok(q.opts.length >= 2, q.key + ' has options');
  }
  for (const key of ['family_now', 'occupation', 'education', 'work', 'living', 'children', 'marital']) assert.ok(TAARUF.some((q) => q.key === key), key);
  resetAll();
  S.wali = { ...wali };
  setAnswer('family_now', 'joint'); setAnswer('marital', 'divorced', { sensitive: true });
  let d = discoveryData();
  assert.ok(d.answers.some((a) => a.key === 'family_now' && a.text === 'A joint family'));
  assert.ok(!d.answers.some((a) => a.key === 'marital'), 'sensitive answers stay off the card until switched on');
  S.share.marital = true;
  assert.ok(discoveryData().answers.some((a) => a.key === 'marital' && a.text === 'Divorced'));
  S.share.family_now = false;
  d = discoveryData();
  assert.ok(!d.answers.some((a) => a.key === 'family_now'));
  assert.ok(!JSON.stringify(d).includes('0300'), 'a wali’s contact is never part of the card');
});

// ── 0.4: without a wali, and transcripts ──
const openUpTo = (id) => { S.people[id] = 'mutual'; lightAll(id); P.chooseFurther(id); P.simulatePeerFurther(id, true); };
const pledges3 = [true, true, true];

test('without a wali: a reason and all three pledges are required, and the conversation still waits for the other side', () => {
  resetAll(); openUpTo('m3');
  assert.equal(P.proceedWithoutWali('m3'), false, 'no declaration yet');
  assert.equal(P.declareNoWali({ category: 'unsafe', reason: 'short', pledges: pledges3 }), false, 'a real reason is required');
  assert.equal(P.declareNoWali({ category: 'unsafe', reason: 'My family would not allow any proposal at all.', pledges: [true, true, false] }), false, 'every pledge is required');
  assert.equal(P.declareNoWali({ category: 'made-up', reason: 'My family would not allow any proposal at all.', pledges: pledges3 }), false);
  assert.equal(P.declareNoWali({ category: 'unsafe', reason: 'My family would not allow any proposal at all.', pledges: pledges3 }), true);
  assert.equal(P.stageOf('m3'), 'wali', 'declaring alone does not attach it to an introduction');
  assert.equal(P.proceedWithoutWali('m3'), true);
  assert.equal(P.stageOf('m3'), 'peer-wali');
  assert.equal(P.chatOpen('m3'), false);
  assert.equal(P.waliRespond('m3', 'approved'), false, 'there is no wali to respond');
  P.simulatePeerWali('m3', 'approved');
  assert.equal(P.chatOpen('m3'), true);
  P.openChat('m3');
  assert.ok(P.path('m3').chat.some((m) => m.from === 'sys' && m.text.includes('One of you has none')));
});

test('without a wali: the other side is told that, and never why', () => {
  const notice = P.noWaliNotice();
  assert.deepEqual(Object.keys(notice).sort(), ['since', 'withoutWali']);
  assert.ok(!JSON.stringify(notice).includes('family'), 'the reason is not in what the other side receives');
  assert.ok(!JSON.stringify(discoveryData()).includes('would not allow'), 'nor on the card');
  assert.equal(P.shareTranscript('m3'), 0, 'no wali, so nobody to send a transcript to');
});

test('without a wali: taking the declaration back closes the conversation and deletes the reason', () => {
  P.withdrawNoWali();
  assert.equal(S.noWali, null);
  assert.equal(P.chatOpen('m3'), false);
  assert.equal(P.stageOf('m3'), 'wali');
  assert.ok(!JSON.stringify(S).includes('would not allow'));
});

test('when the other person has no wali, I am told and must acknowledge it before any conversation', () => {
  resetAll(); openUpTo('m4'); P.setWali(wali); P.inviteWali('m4'); P.waliRespond('m4', 'approved');
  assert.equal(P.acknowledgePeerNoWali('m4'), false, 'nothing to acknowledge yet');
  assert.equal(P.simulatePeerWali('m4', 'none'), true);
  assert.equal(P.stageOf('m4'), 'peer-nowali');
  assert.equal(P.chatOpen('m4'), false, 'not open until I have been told');
  assert.equal(P.acknowledgePeerNoWali('m4'), true);
  assert.equal(P.chatOpen('m4'), true);
});

test('transcript: the wali reads only what was sent, as it stood when it was sent', () => {
  assert.equal(P.sharedTranscript('m4'), null, 'nothing is readable until something is sent');
  P.openChat('m4');
  P.sendMessage('m4', 'Assalamu alaikum');
  const future = P.path('m4').chat.filter((m) => m.at > Date.now()).length;
  const sent = P.shareTranscript('m4');
  assert.ok(sent >= 1);
  const t = P.sharedTranscript('m4');
  assert.equal(t.messages.length, sent);
  assert.ok(t.messages.every((m) => m.from === 'me' || m.from === 'them'));
  assert.ok(t.messages.some((m) => m.text === 'Assalamu alaikum'));
  assert.ok(future === 0 || t.messages.every((m) => m.at <= t.at), 'a reply that has not arrived yet is not included');
  P.sendMessage('m4', 'A later message');
  assert.ok(!P.sharedTranscript('m4').messages.some((m) => m.text === 'A later message'), 'later messages are not readable until sent again');
  assert.ok(P.path('m4').chat.some((m) => m.from === 'sys' && m.text.startsWith('You sent this conversation to Abbu')));
  P.setWali({ name: 'Bhai', relation: 'Brother', contact: '0311 1111111' });
  assert.equal(P.sharedTranscript('m4'), null, 'a new wali inherits nothing that was sent to the old one');
});
