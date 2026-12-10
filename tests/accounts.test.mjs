// Keeping progress across updates, removal and several accounts (0.8.6, D-69, D-70).
// Run with `npm test`. No browser, no server: localStorage and fetch are stand-ins, the encryption is the real one.
import test from 'node:test';
import assert from 'node:assert/strict';

const values = new Map();
globalThis.localStorage = { getItem: (k) => (values.has(k) ? values.get(k) : null), setItem: (k, v) => values.set(k, String(v)), removeItem: (k) => values.delete(k) };

// A phone that had 0.8.5: one locked box under the old fixed names. (Its contents are not needed to move it.)
values.set('sukoon.vault.v1', JSON.stringify({ id: 'SK-OLD0-0000', salt: 'c2FsdHNhbHRzYWx0c2FsdA==', iter: 310000 }));
values.set('sukoon.vault.data', JSON.stringify({ iv: 'aXZpdml2aXZpdml2', ct: 'QUJDREVG' }));

const V = await import('../www/js/vault.js');
const { S } = await import('../www/js/store.js');
const Srv = await import('../www/js/server.js');
const B = await import('../www/js/backup.js');

test('a box from 0.8.5 moves into its own account place, once', () => {
  assert.deepEqual(V.accounts(), ['SK-OLD0-0000']);
  assert.equal(V.vaultId(), 'SK-OLD0-0000');
  assert.equal(values.has('sukoon.vault.v1'), false);
  assert.equal(values.has('sukoon.vault.data'), false);
  assert.equal(JSON.parse(values.get('sukoon.vault.data:SK-OLD0-0000')).ct, 'QUJDREVG');
  V.destroyVault('SK-OLD0-0000');
  assert.deepEqual(V.accounts(), []);
});

test('two accounts on one phone: each opens only with its own password', async () => {
  await V.createVault('password-of-amna', 'SK-AMNA-1111', JSON.stringify({ who: 'amna', lessons: { a: 1 } }));
  await V.lockNow();
  assert.equal(V.choosing(), true, 'with nobody chosen, the app asks who is using it');
  values.set('sukoon.state.v1', JSON.stringify({ who: 'guest' }));
  await V.createVault('password-of-bilal', 'SK-BILA-2222', JSON.stringify({ who: 'bilal' }));
  assert.deepEqual(V.accounts(), ['SK-BILA-2222', 'SK-AMNA-1111']);
  await V.lockNow();

  V.useAccount('SK-AMNA-1111');
  assert.equal(V.vaultLocked(), true);
  await assert.rejects(V.unlock('password-of-bilal'));
  assert.equal(JSON.parse(await V.unlock('password-of-amna')).who, 'amna');
  await V.lockNow();
  V.useAccount('SK-BILA-2222');
  assert.equal(JSON.parse(await V.unlock('password-of-bilal')).who, 'bilal');
});

test('switching locks the box and keeps it; removing one leaves the other', async () => {
  V.useAccount('SK-BILA-2222');
  await V.unlock('password-of-bilal');
  await V.seal(JSON.stringify({ who: 'bilal', lessons: { x: 1 } }));
  await V.lockNow();
  assert.equal(V.vaultLocked(), false, 'nothing is open after a switch');
  V.destroyVault('SK-AMNA-1111');
  assert.deepEqual(V.accounts(), ['SK-BILA-2222']);
  V.useAccount('SK-BILA-2222');
  assert.deepEqual(JSON.parse(await V.unlock('password-of-bilal')).lessons, { x: 1 });
});

test('the locked copy opens on a new phone with the password, and only with it', async () => {
  V.useAccount('SK-BILA-2222');
  await V.unlock('password-of-bilal');
  const copy = await V.lockedCopy(JSON.stringify({ who: 'bilal', journal: ['a private line'] }));
  assert.ok(copy.salt && copy.iter === 310000 && copy.iv && copy.ct);
  assert.equal(JSON.stringify(copy).includes('private line'), false, 'the copy is not readable');

  values.clear();                      // the app was removed: nothing is left on the phone
  await V.lockNow();
  await assert.rejects(V.restoreVault('a wrong password', 'SK-BILA-2222', copy));
  const back = JSON.parse(await V.restoreVault('password-of-bilal', 'SK-BILA-2222', copy));
  assert.deepEqual(back.journal, ['a private line']);
  assert.equal(V.vaultId(), 'SK-BILA-2222');
  await V.lockNow(); V.useAccount('SK-BILA-2222');
  assert.deepEqual(JSON.parse(await V.unlock('password-of-bilal')).journal, ['a private line'], 'it is this phone\'s box again');
});

// ── backup.js, with a stand-in server ──
let calls = [], stored = null;
const reply = (status, json) => ({ ok: status < 300, status, json: async () => json });
globalThis.fetch = async (url, opts) => {
  const body = opts.body ? JSON.parse(opts.body) : null;
  calls.push({ url: String(url), body });
  if (String(url).endsWith('/rpc/save_backup')) { stored = { salt: body.p_salt, iter: body.p_iter, iv: body.p_iv, ct: body.p_ct }; return reply(200, { saved_at: '2026-12-10T10:00:00Z' }); }
  if (String(url).endsWith('/rpc/my_backup')) return reply(200, stored);
  return reply(500, {});
};

test('what goes to the server leaves out this phone\'s sign-in and notification token', () => {
  const out = JSON.parse(B.portable({ lessons: { a: 1 }, session: { access: 'secret-token' }, push: { on: true, token: 'device-token' }, backup: { at: 5 } }));
  assert.deepEqual(out.lessons, { a: 1 });
  assert.equal(out.session, undefined);
  assert.deepEqual(out.push, { on: false });
  assert.equal(out.backup, null);
});

test('backupNow sends a sealed copy once, and again only after a change', async () => {
  V.useAccount('SK-BILA-2222');
  await V.unlock('password-of-bilal');
  S.session = { access: 'access-1', refresh: 'r', until: Date.now() + 3600e3, uid: 'u-bilal' };
  S.account = { id: 'SK-BILA-2222', pending: false };
  S.journal = [{ id: 'j1', text: 'only mine' }];
  calls = [];
  assert.equal(await B.backupNow(), true);
  assert.equal(calls.length, 1);
  assert.equal(JSON.stringify(calls[0].body).includes('only mine'), false, 'the server never sees the journal');
  assert.equal(JSON.stringify(calls[0].body).includes('access-1'), false, 'nor the sign-in');
  assert.ok(S.backup?.at);
  assert.equal(await B.backupNow(), true);
  assert.equal(calls.length, 1, 'nothing changed: nothing sent');
  S.lessons = { 'niyyah-1': { at: 1 } };
  await B.backupNow();
  assert.equal(calls.length, 2);
});

test('restore brings everything back after the app was removed', async () => {
  values.clear(); await V.lockNow();
  const text = await B.restore('password-of-bilal', 'SK-BILA-2222');
  const back = JSON.parse(text);
  assert.deepEqual(back.lessons, { 'niyyah-1': { at: 1 } });
  assert.equal(back.journal[0].text, 'only mine');
  assert.equal(back.session, undefined);
  await V.lockNow(); values.clear();
  await assert.rejects(B.restore('wrong password', 'SK-BILA-2222'), (e) => e.kind === 'locked');
});

test('no copy on the server: restore says so, and the sign-in carries on', async () => {
  stored = null; await V.lockNow();
  assert.equal(await B.restore('password-of-bilal', 'SK-NEW0-0000'), null);
});

test('without an account nothing is sent', async () => {
  await V.lockNow(); V.useGuest();
  calls = [];
  assert.equal(await B.backupNow({ force: true }), false);
  assert.equal(calls.length, 0);
  assert.equal(Srv.signedIn(), true); // signed in, but with no locked box there is nothing to seal
});
