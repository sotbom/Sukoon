// Quick unlock with a PIN or a fingerprint (0.10.3, D-93). No phone: localStorage and the Keystore plugin are
// stand-ins; the encryption is the real one. The stand-in "Keystore" keeps values only in memory, as a phone keeps
// them only in its Keystore, so a copy of localStorage alone cannot open anything.
import test from 'node:test';
import assert from 'node:assert/strict';

const values = new Map();
globalThis.localStorage = { getItem: (k) => (values.has(k) ? values.get(k) : null), setItem: (k, v) => values.set(k, String(v)), removeItem: (k) => values.delete(k) };

const V = await import('../www/js/vault.js');
const Q = await import('../www/js/quick.js');

const keystore = new Map();
let fingerOk = true;
const fake = {
  isAvailable: async () => ({ isAvailable: true }),
  setData: async ({ key, value, accessControl }) => { keystore.set(key, { value, bio: !!accessControl }); },
  getData: async ({ key }) => { const x = keystore.get(key); if (!x || x.bio) throw new Error('No data'); return { value: x.value }; },
  getSecureData: async ({ key }) => { const x = keystore.get(key); if (!x?.bio) throw new Error('No protected data found'); if (!fingerOk) throw new Error('User cancelled'); return { value: x.value }; },
  deleteData: async ({ key }) => { keystore.delete(key); },
};
const ID = 'SK-QUIK-0001', PW = 'a long password 42';

test('the key bytes from the password open the box, as the password does', async () => {
  await V.createVault(PW, ID, JSON.stringify({ who: 'amna' }));
  assert.equal(await V.keyBytes('wrong password'), null, 'a wrong password gives nothing');
  const bits = await V.keyBytes(PW);
  assert.equal(bits.length, 32);
  await V.lockNow(); V.useAccount(ID);
  assert.equal(JSON.parse(await V.openWithBytes(bits)).who, 'amna');
  await assert.rejects(V.openWithBytes(new Uint8Array(32)), 'other bytes do not open it');
});

test('in a browser there is no quick unlock', async () => {
  Q.useBackend(null);
  assert.deepEqual(await Q.available(), { pin: false, bio: false });
  await assert.rejects(Q.setPin(ID, '2580', new Uint8Array(32)), /Android/);
});

test('a PIN opens the box; easy PINs are refused', async () => {
  Q.useBackend(fake);
  const bits = await V.keyBytes(PW);
  for (const weak of ['1111', '1234', '9876', '12a4', '123']) await assert.rejects(Q.setPin(ID, weak, bits), (e) => e.kind === 'weak', weak);
  await Q.setPin(ID, '2580', bits);
  assert.deepEqual([Q.status(ID).pin, Q.status(ID).left], [true, 5]);
  assert.ok(!String(values.get('sukoon.quick.v1:' + ID)).includes(Buffer.from(bits).toString('base64')), 'the key is not kept readable');
  const got = await Q.openPin(ID, '2580');
  await V.lockNow(); V.useAccount(ID);
  assert.equal(JSON.parse(await V.openWithBytes(got)).who, 'amna');
});

test('the PIN alone, without this phone\'s Keystore, opens nothing', async () => {
  const kept = new Map(keystore);
  keystore.clear();
  await assert.rejects(Q.openPin(ID, '2580'), (e) => e.kind === 'lost');
  assert.equal(Q.status(ID).pin, false, 'and the PIN is turned off');
  for (const [k, v] of kept) keystore.set(k, v);
});

test('5 wrong PINs: the PIN is deleted and the password is needed; the password sets a new one', async () => {
  await Q.setPin(ID, '2580', await V.keyBytes(PW));
  for (let i = 1; i <= 4; i++) await assert.rejects(Q.openPin(ID, '0852'), (e) => e.kind === 'wrong' && e.left === 5 - i);
  await assert.rejects(Q.openPin(ID, '0852'), (e) => e.kind === 'locked');
  assert.equal(Q.status(ID).pin, false);
  assert.equal(keystore.has('sukoon-pin-' + ID), false, 'the Keystore secret is gone too');
  await assert.rejects(Q.openPin(ID, '2580'), (e) => e.kind === 'off', 'even the right PIN no longer works');
  await Q.setPin(ID, '7391', await V.keyBytes(PW));
  assert.ok(await Q.openPin(ID, '7391'));
});

test('a right PIN starts the count again', async () => {
  await assert.rejects(Q.openPin(ID, '0000'));
  await assert.rejects(Q.openPin(ID, '0000'));
  await Q.openPin(ID, '7391');
  assert.equal(Q.status(ID).left, 5);
});

test('a fingerprint opens the box; a cancelled check does not', async () => {
  const bits = await V.keyBytes(PW);
  await Q.setBio(ID, bits);
  assert.equal(keystore.get('sukoon-bio-' + ID).bio, true, 'kept behind the fingerprint check');
  assert.deepEqual([...await Q.openBio(ID)], [...bits]);
  fingerOk = false;
  await assert.rejects(Q.openBio(ID), (e) => e.kind === 'cancel');
  fingerOk = true;
});

test('turning it off removes everything from the Keystore', async () => {
  await Q.clear(ID);
  assert.deepEqual([Q.status(ID).pin, Q.status(ID).bio], [false, false]);
  assert.equal(keystore.size, 0);
});

// B-43 (0.10.5): a real Capacitor plugin is a Proxy that answers every name, `then` too. Awaiting it called a
// "then" that Android does not have, so on the phone nothing opened. This stand-in behaves the same way.
test('a Capacitor plugin (which answers to "then") still works', async () => {
  const calls = [];
  const capacitorLike = new Proxy({}, { get: (_, name) => (o) => { calls.push(String(name)); return name === 'then' ? new Promise(() => {}) : fake[name](o); } });
  Q.useBackend(capacitorLike);
  const av = await Promise.race([Q.available(), new Promise((r) => setTimeout(() => r('stuck'), 1000))]);
  assert.deepEqual(av, { pin: true, bio: true }, 'available() answers instead of waiting for ever');
  assert.ok(!calls.includes('then'), 'Android is never asked for "then"');
  Q.useBackend(fake);
});
