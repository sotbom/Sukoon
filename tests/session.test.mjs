// The sign-in to the server (0.8.4): a lost session comes back with the app's password, and calls that find
// the session expired at the same moment share one refresh. Run with `npm test`. No browser, no server.
import test from 'node:test';
import assert from 'node:assert/strict';

const values = new Map();
globalThis.localStorage = { getItem: (k) => values.get(k) || null, setItem: (k, v) => values.set(k, v), removeItem: (k) => values.delete(k) };

const { S } = await import('../www/js/store.js');
const Srv = await import('../www/js/server.js');

let calls = [];
const reply = (status, json) => ({ ok: status < 300, status, json: async () => json });
const session = (n) => ({ access_token: 'access-' + n, refresh_token: 'refresh-' + n, expires_in: 3600, user: { id: 'u1' } });
function fake(handler) {
  calls = [];
  globalThis.fetch = async (url, opts) => { const body = opts.body ? JSON.parse(opts.body) : null; calls.push({ url: String(url), body }); return handler(String(url), body); };
}

test('a lost session signs in again with the same password', async () => {
  S.session = null; S.account = { id: 'SK-AAAA-BBBB', pending: false };
  fake((url) => url.includes('grant_type=password') ? reply(200, session(1)) : reply(500, {}));
  assert.equal(await Srv.reconnect('a good password'), true);
  assert.equal(Srv.signedIn(), true);
  assert.match(calls[0].url, /grant_type=password/);
  assert.equal(calls[0].body.email.startsWith('sk-aaaa-bbbb@'), true);
});

test('already signed in: nothing is sent', async () => {
  fake(() => reply(500, {}));
  assert.equal(await Srv.reconnect('a good password'), true);
  assert.equal(calls.length, 0);
});

test('no account on this phone: nothing to sign in to', async () => {
  S.session = null; S.account = null;
  fake(() => reply(500, {}));
  assert.equal(await Srv.reconnect('a good password'), false);
  assert.equal(calls.length, 0);
});

test('an account made while offline is created now, then marked as made', async () => {
  S.session = null; S.account = { id: 'SK-CCCC-DDDD', pending: true };
  fake((url) => url.includes('/signup') ? reply(200, session(2)) : reply(500, {}));
  assert.equal(await Srv.reconnect('a good password'), true);
  assert.equal(S.account.pending, false);
});

test('an offline account that already exists signs in instead', async () => {
  S.session = null; S.account = { id: 'SK-CCCC-DDDD', pending: true };
  fake((url) => url.includes('/signup') ? reply(422, { error_code: 'user_already_exists' }) : reply(200, session(3)));
  assert.equal(await Srv.reconnect('a good password'), true);
  assert.equal(S.account.pending, false);
});

test('a wrong password says so and stays signed out', async () => {
  S.session = null; S.account = { id: 'SK-AAAA-BBBB', pending: false };
  fake(() => reply(400, { error_code: 'invalid_credentials' }));
  await assert.rejects(Srv.reconnect('wrong'), (e) => e.kind === 'credentials');
  assert.equal(Srv.signedIn(), false);
});

test('calls that find the session expired together share one refresh', async () => {
  S.session = { access: 'old', refresh: 'refresh-old', until: Date.now() - 1, uid: 'u1' };
  fake((url) => url.includes('grant_type=refresh_token') ? reply(200, session(4)) : reply(200, []));
  await Promise.all([Srv.myWards().catch(() => {}), Srv.waliRequests().catch(() => {}), Srv.myWards().catch(() => {})]);
  assert.equal(calls.filter((c) => c.url.includes('grant_type=refresh_token')).length, 1);
  assert.equal(S.session.access, 'access-4');
});
