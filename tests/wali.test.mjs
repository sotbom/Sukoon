// The wali's home (0.8.7, D-71) and changing the password (0.8.7, D-72).
// Run with `npm test`. No browser, no server: localStorage and fetch are stand-ins, the encryption is the real one.
import test from 'node:test';
import assert from 'node:assert/strict';

const values = new Map();
globalThis.localStorage = { getItem: (k) => (values.has(k) ? values.get(k) : null), setItem: (k, v) => values.set(k, String(v)), removeItem: (k) => values.delete(k) };

const V = await import('../www/js/vault.js');
const { S } = await import('../www/js/store.js');
const B = await import('../www/js/backup.js');
const { changePassword } = await import('../www/js/password.js');
const { waliEvents } = await import('../www/js/wali-events.js');

// ── a stand-in server ──
let calls = [], stored = null, authReply = () => reply(200, { id: 'u-amna' });
const reply = (status, json) => ({ ok: status < 300, status, json: async () => json });
globalThis.fetch = async (url, opts) => {
  const body = opts.body ? JSON.parse(opts.body) : null;
  calls.push({ url: String(url), method: opts.method, body });
  if (String(url).endsWith('/auth/v1/user')) return authReply(body);
  if (String(url).endsWith('/rpc/save_backup')) { stored = { salt: body.p_salt, iter: body.p_iter, iv: body.p_iv, ct: body.p_ct }; return reply(200, { saved_at: '2026-12-11T10:00:00Z' }); }
  if (String(url).endsWith('/rpc/my_backup')) return reply(200, stored);
  return reply(500, {});
};
async function phone() {
  values.clear(); calls = []; stored = null; authReply = () => reply(200, { id: 'u-amna' });
  await V.createVault('old-password', 'SK-AMNA-1111', JSON.stringify({ who: 'amna' }));
  S.session = { access: 'access-1', refresh: 'r', until: Date.now() + 3600e3, uid: 'u-amna' };
  S.account = { id: 'SK-AMNA-1111', pending: false };
  S.journal = [{ id: 'j1', text: 'only mine' }];
  B.forget();
}

test('changing the password changes the server sign-in, the lock on this phone and the saved copy together', async () => {
  await phone();
  await changePassword('old-password', 'new-password', 'new-password');
  const put = calls.find((c) => c.url.endsWith('/auth/v1/user'));
  assert.equal(put.method, 'PUT');
  assert.deepEqual(put.body, { password: 'new-password' }, 'the server is told the new password');
  assert.ok(calls.some((c) => c.url.endsWith('/rpc/save_backup')), 'a fresh copy is sent');
  await V.lockNow(); V.useAccount('SK-AMNA-1111');
  await assert.rejects(V.unlock('old-password'), 'the old password no longer opens this phone');
  assert.equal(JSON.parse(await V.unlock('new-password')).journal[0].text, 'only mine');
  await V.lockNow(); values.clear();
  await assert.rejects(B.restore('old-password', 'SK-AMNA-1111'), (e) => e.kind === 'locked');
  await V.lockNow(); values.clear();
  assert.equal(JSON.parse(await B.restore('new-password', 'SK-AMNA-1111')).journal[0].text, 'only mine', 'a new phone opens the copy with the new one');
});

test('a wrong current password, a short one or two different ones change nothing and reach no server', async () => {
  await phone();
  await assert.rejects(changePassword('not-mine', 'new-password'), (e) => e.kind === 'old');
  await assert.rejects(changePassword('old-password', 'short'), (e) => e.kind === 'short');
  await assert.rejects(changePassword('old-password', 'new-password', 'other-password'), (e) => e.kind === 'again');
  await assert.rejects(changePassword('old-password', 'old-password'), (e) => e.kind === 'same');
  assert.equal(calls.length, 0);
  await V.lockNow(); V.useAccount('SK-AMNA-1111');
  assert.ok(await V.unlock('old-password'));
});

test('if the server refuses, this phone keeps the old password', async () => {
  await phone();
  authReply = () => reply(422, { error_code: 'same_password' });
  await assert.rejects(changePassword('old-password', 'new-password'), (e) => e.kind === 'same');
  await V.lockNow(); V.useAccount('SK-AMNA-1111');
  assert.ok(await V.unlock('old-password'), 'still opens with the old one');
});

test('an account not yet on the server changes only this phone', async () => {
  await phone();
  S.account = { id: 'SK-AMNA-1111', pending: true }; S.session = null;
  await changePassword('old-password', 'new-password');
  assert.equal(calls.length, 0);
  assert.equal(await V.checkPassword('new-password'), true);
});

// ── what the wali sees ──
const wards = [{ link_id: 'L1', relation: 'father', gender: 'woman' }];
test('a request waiting for an answer and news for the families glow; a request comes first', () => {
  const { highlights, timeline, unread } = waliEvents({ wards,
    reqs: [{ id: 'r1', link_id: 'L1', status: 'pending', created_at: '2026-12-01T10:00:00Z' }, { id: 'r0', link_id: 'L1', status: 'approved', created_at: '2026-11-01T10:00:00Z' }],
    news: [{ link_id: 'L1', kind: 'families', at: '2026-12-05T10:00:00Z' }],
    copies: [{ link_id: 'L1', shared_at: '2026-12-06T10:00:00Z', lines: [] }] });
  assert.deepEqual(highlights.map((i) => i.kind), ['request', 'families']);
  assert.equal(highlights[0].who, 'Your daughter');
  assert.deepEqual(timeline.map((i) => i.kind), ['copy', 'families', 'request', 'request'], 'Notices: newest first');
  assert.equal(unread, 1);
});

test('acknowledged news stops glowing, an opened copy is no longer new, and other people\'s rows are left out', () => {
  const news = [{ link_id: 'L1', kind: 'families', at: '2026-12-05T10:00:00Z' }, { link_id: 'X', kind: 'families', at: '2026-12-05T10:00:00Z' }];
  const copies = [{ link_id: 'L1', shared_at: '2026-12-06T10:00:00Z' }];
  const known = { families: { 'f:L1:2026-12-05T10:00:00Z': 1 }, copies: { 'c:L1:2026-12-06T10:00:00Z': 1 } };
  const { highlights, timeline, unread } = waliEvents({ wards, reqs: [], news, copies }, known);
  assert.equal(highlights.length, 0);
  assert.equal(unread, 0);
  assert.equal(timeline.length, 2);
  assert.ok(timeline.every((i) => !JSON.stringify(i).includes('"X"')));
});
