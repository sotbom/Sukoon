// Private chat (0.9.7, D-87): the locking on the phone. No server, no browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../www/js/e2e.js';

const PATH = '6f1c2b8e-1111-4222-8333-944455556666';

test('a key pair has a public key the server accepts', async () => {
  const k = await E.makeKeys();
  assert.ok(E.isKeys(k));
  assert.match(k.pub, /^[A-Za-z0-9_-]{80,100}$/);       // the same check as set_chat_key
  assert.ok(!JSON.stringify(k.pub).includes(k.priv.d));
});

test('both phones derive the same conversation key, and only they can open a message', async () => {
  const a = await E.makeKeys(), b = await E.makeKeys(), eve = await E.makeKeys();
  const ka = await E.conversationKey(a, b.pub, PATH), kb = await E.conversationKey(b, a.pub, PATH);
  assert.equal(ka.kid, kb.kid);
  const s = await E.sealMessage(ka, 'Assalamu alaikum. آپ کیسے ہیں؟', 'uid-a');
  assert.match(s.body, /^s1\.[0-9a-f]{8}\.[A-Za-z0-9_-]+$/);   // the same check as send_sealed
  assert.match(s.frank, /^[0-9a-f]{64}$/);
  assert.ok(!s.body.includes('alaikum'));
  const got = await E.openMessage(kb, s.body, 'uid-a');
  assert.equal(got.text, 'Assalamu alaikum. آپ کیسے ہیں؟');
  assert.equal(got.fk, s.fk);
  // a third person, even with the conversation id, works out a different key
  const ke = await E.conversationKey(eve, a.pub, PATH);
  assert.notEqual(ke.kid, ka.kid);
  assert.deepEqual(await E.openMessage(ke, s.body, 'uid-a'), { old: true });
  await assert.rejects(E.openMessage({ ...ke, kid: ka.kid }, s.body, 'uid-a'));
});

test('a message cannot be passed off as the other person\'s, or changed', async () => {
  const a = await E.makeKeys(), b = await E.makeKeys();
  const k = await E.conversationKey(a, b.pub, PATH);
  const s = await E.sealMessage(k, 'hello', 'uid-a');
  await assert.rejects(E.openMessage(k, s.body, 'uid-b'));
  const flipped = s.body.slice(0, -2) + (s.body.at(-2) === 'A' ? 'B' : 'A') + s.body.at(-1);
  await assert.rejects(E.openMessage(k, flipped, 'uid-a'));
});

test('another conversation between the same two people has another key', async () => {
  const a = await E.makeKeys(), b = await E.makeKeys();
  const k1 = await E.conversationKey(a, b.pub, PATH), k2 = await E.conversationKey(a, b.pub, 'another-path');
  const s = await E.sealMessage(k1, 'hello', 'uid-a');
  await assert.rejects(E.openMessage(k2, s.body, 'uid-a'));
});

test('the fingerprint proves the text, and only that text', async () => {
  const a = await E.makeKeys(), b = await E.makeKeys();
  const k = await E.conversationKey(a, b.pub, PATH);
  const s = await E.sealMessage(k, 'You must answer me now.', 'uid-a');
  assert.equal(await E.frankOf(s.fk, 'You must answer me now.'), s.frank);
  assert.notEqual(await E.frankOf(s.fk, 'You may answer me later.'), s.frank);
});

test('a copy for the wali opens only with the wali\'s key', async () => {
  const wali = await E.makeKeys(), other = await E.makeKeys();
  const lines = [{ id: 1, mine: true, text: 'first', at: 1 }, { id: 2, mine: false, text: 'second', at: 2 }];
  const box = await E.sealFor(wali.pub, { v: 1, lines });
  assert.match(box, /^w1\./);
  assert.ok(!box.includes('first'));
  assert.deepEqual((await E.openFor(wali, box)).lines, lines);
  await assert.rejects(E.openFor(other, box));
});

test('base64url round trip, also for large data', () => {
  const big = new Uint8Array(200000).map((_, i) => i % 251);
  assert.deepEqual(E.unb64u(E.b64u(big)), big);
});

// The same stamp and text as supabase/tests/21_report_messages.test.sql: the phone and the database must agree,
// or a shared message in a report could never be proven (D-91).
test('frankOf matches the fingerprint the database checks', async () => {
  const fp = await E.frankOf('uEKDQA04eds129fWI5th-yixLR45HqnAtnJg6xixrxo', 'Salaam! Kaise hain? ✓ ہاں');
  assert.equal(fp, 'cd50db5931299677bdf0cf3b2ba0c7f371a9ebc1581e638c8e30892a1b1bc97e');
});
