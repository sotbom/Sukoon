// How the rishta went, after the families met (0.16.0, D-111): what the phone keeps of the server's answer,
// and how a phone follows when both said "we are married".
import test from 'node:test';
import assert from 'node:assert/strict';

const values = new Map();
globalThis.localStorage = { getItem: (k) => (values.has(k) ? values.get(k) : null), setItem: (k, v) => values.set(k, String(v)), removeItem: (k) => values.delete(k) };
const { S } = await import('../www/js/store.js');
const L = await import('../www/js/live.js');

test('rishtaFrom keeps only known states and answers', () => {
  assert.equal(L.rishtaFrom(null), null);
  assert.equal(L.rishtaFrom({ state: 'none' }), null, 'before the families: nothing to show');
  assert.equal(L.rishtaFrom({ state: 'divorced' }), null);
  const r = L.rishtaFrom({ state: 'open', due: true, mine: 'waiting', peer_married: true, ask_from: '2026-12-28T10:00:00Z', at: null });
  assert.deepEqual(r, { state: 'open', due: true, mine: 'waiting', peerMarried: true, askFrom: Date.parse('2026-12-28T10:00:00Z'), at: null });
  assert.equal(L.rishtaFrom({ state: 'ended', mine: '<b>x</b>' }).mine, null, 'an unknown answer is dropped');
  assert.equal(L.rishtaFrom({ state: 'open', due: 'yes' }).due, false, 'only a real true asks');
});

test('the reasons are a short fixed list, and optional', () => {
  assert.deepEqual(L.RISHTA_REASONS.map(([k]) => k), ['families', 'differences', 'changed_mind', 'other']);
});

test('becomeMarried moves a seeker to the married path once, and leaves Explore', () => {
  S.role = 'seeker'; S.track = null; S.live.visible = true; S.live.listed = ['u-1']; S.flags = {};
  assert.equal(L.becomeMarried(), true);
  assert.equal(S.role, 'learner');
  assert.equal(S.track, 'married');
  assert.equal(S.live.visible, false);
  assert.deepEqual(S.live.listed, []);
  assert.ok(S.flags.marriedAt > 0);
  assert.equal(L.becomeMarried(), false, 'the second time changes nothing');
});

test('checkRishta does nothing for a learner or without a server', async () => {
  S.role = 'learner'; S.session = null;
  assert.deepEqual(await L.checkRishta(), { married: false, due: [] });
});
