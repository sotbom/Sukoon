// No screenshots of private screens (0.12.3, D-101): which screens are secure, and the flag follows them.
import test from 'node:test';
import assert from 'node:assert/strict';
const Privacy = await import('../www/js/privacy.js');

const calls = [];
// A stand-in for the PrivacyScreen plugin; a Proxy like the real one, which also answers `then` (B-43).
const fake = new Proxy({}, { get: (_, name) => name === 'then' ? undefined : async () => { calls.push(name); } });
Privacy.useBackend(fake);

test('photos, conversations and the admin console are secure; learning screens are not', async () => {
  for (const name of ['chat', 'mutual', 'photos', 'admin', 'cnic']) assert.ok(Privacy.SECURE_ROUTES.has(name), name);
  for (const name of ['journey', 'lesson', 'review', 'journal', 'explore', 'person', 'me', 'welcome']) assert.ok(!Privacy.SECURE_ROUTES.has(name), name);
  await Privacy.forRoute('journey'); assert.deepEqual(calls, ['disable']);
  await Privacy.forRoute('chat'); assert.equal(Privacy.isSecure(), true);
  await Privacy.forRoute('mutual'); await Privacy.forRoute('photos');
  assert.deepEqual(calls, ['disable', 'enable'], 'moving between secure screens asks Android only once');
  await Privacy.forRoute('lesson'); assert.equal(Privacy.isSecure(), false);
  assert.deepEqual(calls, ['disable', 'enable', 'disable']);
});

test('a private sheet (a wali\'s shared copy) is secure while it is open, on any screen', async () => {
  calls.length = 0;
  await Privacy.forRoute('me');
  const release = Privacy.hold(); await Privacy.settled();
  assert.equal(Privacy.isSecure(), true);
  await Privacy.forRoute('journey'); assert.equal(Privacy.isSecure(), true, 'still secure while the sheet is open');
  release(); release(); await Privacy.settled();
  assert.equal(Privacy.isSecure(), false, 'closing it (even twice) lifts the flag');
  assert.deepEqual(calls, ['enable', 'disable']);
});

test('in a browser there is no plugin: nothing happens, nothing breaks', async () => {
  Privacy.useBackend(null);
  await Privacy.forRoute('chat');
  const release = Privacy.hold(); release(); await Privacy.settled();
  assert.equal(Privacy.isSecure(), false);
});
