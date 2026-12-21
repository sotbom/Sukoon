// Updates inside the app, with patch notes (0.15.0, D-109). Which update a phone gets is decided in the database
// (public.app_update, step 31, tested in supabase/tests/31_app_updates.test.sql); here: the app's side, the Edge
// Function "release" and the workflow's plan.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
const Update = await import('../www/js/update.js');
const Release = await import('../supabase/functions/release/index.ts');
const { plan, readNotes } = await import('../tools/release-plan.mjs');

const H = 'a'.repeat(64);
const web = { version: '0.15.1', kind: 'web', url: 'https://x.supabase.co/storage/v1/object/public/app-updates/0.15.1/w.zip', sha256: H, bytes: 900000, required: false,
  notes: [{ version: '0.15.1', date: '2026-12-22', notes: 'Kinder lessons.' }] };

test('the level of the Android parts comes from the version code', () => {
  assert.equal(Update.nativeLevel(161), 0, 'APKs before 0.15.0');
  assert.equal(Update.nativeLevel(100161), 1);
  assert.equal(Update.nativeLevel(200102), 2);
  assert.equal(Update.nativeLevel('nonsense'), 0);
});

test('what the server offers is checked before anything is downloaded', () => {
  assert.deepEqual(Update.readOffer(web), web);
  assert.equal(Update.readOffer(null), null);
  for (const bad of [{ ...web, url: 'http://evil.example/w.zip' }, { ...web, kind: 'exe' }, { ...web, sha256: 'abc' }, { ...web, version: 'latest' }]) {
    assert.equal(Update.readOffer(bad), null, JSON.stringify(bad).slice(0, 80));
  }
  assert.equal(Update.readOffer({ ...web, required: 'yes' }).required, false, 'only a real true makes it required');
  assert.equal(Update.readOffer({ ...web, notes: [{ version: '1', notes: 5 }, null] }).notes.length, 0, 'odd notes are left out');
});

test('a SHA-256 of the downloaded APK is worked out on the phone', async () => {
  const data = Buffer.from('an apk, more or less');
  assert.equal(await Update.sha256OfBase64(data.toString('base64')), createHash('sha256').update(data).digest('hex'));
});

// A stand-in for the plugins: plain functions, as update.js makes them from the Capacitor Proxies (B-43).
function fakePlugins({ apkBytes = Buffer.from('apk'), failDownload = false } = {}) {
  const calls = [];
  return { calls, p: {
    ready: async () => { calls.push('ready'); return true; },
    appBuild: async () => 100161,
    onWebProgress: async (cb) => { cb(50); return () => calls.push('web-progress-off'); },
    download: async (o) => { calls.push(['download', o]); if (failDownload) throw Error('net'); return { id: 'b7' }; },
    apply: async (id) => { calls.push(['apply', id]); return true; },
    canApk: true,
    apkUri: async () => 'file:///cache/sukoon-update.apk',
    onApkProgress: async (cb) => { cb(30); return () => calls.push('apk-progress-off'); },
    fetchApk: async (url, path) => { calls.push(['fetch', url, path]); return true; },
    readApk: async () => apkBytes.toString('base64'),
    install: async (path) => { calls.push(['install', path]); return true; },
  } };
}

test('a live update downloads with its checksum, saves everything, then restarts into it', async () => {
  Update._reset();
  const { calls, p } = fakePlugins(); Update.useBackend(p);
  const order = []; Update.beforeRestart(async () => { order.push('saved'); calls.push('saved'); });
  const steps = [];
  assert.equal(await Update.install(web, (n) => steps.push(n)), 'restarting');
  assert.deepEqual(calls[0], ['download', { url: web.url, version: '0.15.1', checksum: H }]);
  assert.deepEqual(calls.slice(1), ['web-progress-off', 'saved', ['apply', 'b7']], 'saved before the restart');
  assert.deepEqual(steps, [50, 100]);
});

test('a failed download says so in plain words and changes nothing', async () => {
  Update._reset();
  const { calls, p } = fakePlugins({ failDownload: true }); Update.useBackend(p);
  await assert.rejects(Update.install(web), /could not be downloaded/);
  assert.ok(!calls.some((c) => c[0] === 'apply'));
});

test('a new APK is checked against its SHA-256 before Android’s installer opens', async () => {
  Update._reset();
  const bytes = Buffer.from('the real apk');
  const sha = createHash('sha256').update(bytes).digest('hex');
  const apk = { ...web, kind: 'apk', url: 'https://x.supabase.co/a.apk', sha256: sha };
  let { calls, p } = fakePlugins({ apkBytes: bytes }); Update.useBackend(p);
  assert.equal(await Update.install(apk), 'installer');
  assert.deepEqual(calls.at(-1), ['install', 'file:///cache/sukoon-update.apk']);
  Update._reset();
  ({ calls, p } = fakePlugins({ apkBytes: Buffer.from('tampered') })); Update.useBackend(p);
  await assert.rejects(Update.install(apk), /damaged/);
  assert.ok(!calls.some((c) => c[0] === 'install'), 'a damaged file is never installed');
});

test('in a browser there is nothing to update', async () => {
  Update._reset(); Update.useBackend(null);
  assert.equal(Update.available(), false);
  assert.equal(await Update.check(), null);
  await assert.rejects(Update.install(web), /Android app only/);
});

test('the phone asks with its version and the level of its Android parts; up to date shows nothing', async () => {
  Update._reset();
  const { p } = fakePlugins(); Update.useBackend(p);
  const asked = []; Update.useServer(async (v, n) => { asked.push([v, n]); return null; });
  assert.equal(await Update.check(), null);
  assert.equal(asked.length, 1);
  assert.match(asked[0][0], /^\d+\.\d+\.\d+$/);
  assert.equal(asked[0][1], 1);
  assert.equal(await Update.check(), null);
  assert.equal(asked.length, 1, 'not asked again within six hours');
  Update.useServer(async () => { throw Error('offline'); });
  Update._reset(); Update.useBackend(p); Update.useServer(async () => { throw Error('offline'); });
  assert.equal(await Update.check(), null, 'offline: quiet');
});

test('the Edge Function "release": only the token, only sensible requests', () => {
  assert.equal(Release.sameToken('s3cret-long-token', 's3cret-long-token'), true);
  assert.equal(Release.sameToken('s3cret-long-tokem', 's3cret-long-token'), false);
  assert.equal(Release.sameToken('', ''), false, 'no secret set: nothing passes');
  assert.equal(Release.sameToken(undefined, 'x'), false);
  assert.deepEqual(Release.readRequest({ action: 'prepare', version: '0.15.0', web: true }), { action: 'prepare', version: '0.15.0', web: true, apk: false });
  assert.deepEqual(Release.readRequest({ action: 'publish', version: '0.15.0', notes: ' New.\r\n- a ', native: 1, required: true }),
    { action: 'publish', version: '0.15.0', notes: 'New.\n- a', native: 1, required: true });
  for (const bad of [null, {}, { action: 'prepare', version: '0.15.0' }, { action: 'prepare', version: '../x', web: true },
    { action: 'publish', version: '0.15.0', notes: '' }, { action: 'publish', version: '0.15.0', notes: 'x'.repeat(4001) },
    { action: 'publish', version: '0.15.0', notes: 'x', native: -1 }, { action: 'delete', version: '0.15.0' }]) {
    assert.equal(Release.readRequest(bad), null, JSON.stringify(bad)?.slice(0, 60));
  }
  assert.deepEqual(Release.paths('0.15.0'), { web: '0.15.0/sukoon-web-0.15.0.zip', apk: '0.15.0/sukoon-0.15.0.apk' });
});

test('old files are removed, but the newest three and the newest APK stay', () => {
  assert.deepEqual(Release.toPrune(['0.9.9', '0.15.0', '0.10.0', '0.15.2', '0.15.1', 'junk'], '0.10.0'), ['0.9.9']);
  assert.deepEqual(Release.toPrune(['0.15.0', '0.15.1'], null), []);
});

test('the workflow publishes only a new version with patch notes, and builds an APK when the Android parts changed', () => {
  const pkg = { version: '0.15.1', nativeVersion: 1 };
  const notes = 'Kinder lessons.\n- One\n- Two';
  assert.deepEqual(plan({ pkg, brandVersion: '0.15.1', notesText: notes, published: false, latestNative: 1 }),
    { publish: true, version: '0.15.1', native: 1, apk: false, required: false, notes });
  assert.equal(plan({ pkg, brandVersion: '0.15.1', notesText: notes, published: false, latestNative: 0 }).apk, true, 'Android parts changed');
  assert.equal(plan({ pkg, brandVersion: '0.15.1', notesText: notes, published: false, latestNative: null }).apk, true, 'nothing published yet');
  assert.equal(plan({ pkg, brandVersion: '0.15.1', notesText: notes, published: false, latestNative: 1, forceApk: true }).apk, true, 'asked for');
  assert.equal(plan({ pkg, brandVersion: '0.15.1', notesText: null, published: false, latestNative: 1 }).publish, false, 'no notes: nothing');
  assert.equal(plan({ pkg, brandVersion: '0.15.1', notesText: notes, published: true, latestNative: 1 }).publish, false, 'already out');
  assert.equal(plan({ pkg, brandVersion: '0.15.0', notesText: notes, published: false, latestNative: 1 }).error, true, 'versions must agree');
  assert.equal(plan({ pkg: { ...pkg, nativeVersion: 0 }, brandVersion: '0.15.1', notesText: notes, published: false, latestNative: 1 }).error, true, 'never lower');
  assert.deepEqual(readNotes('required: yes\nA safety fix.'), { notes: 'A safety fix.', required: true });
  assert.equal(readNotes('  \n'), null);
});

test('this version has its patch notes, and the version numbers agree', async () => {
  const { readFile } = await import('node:fs/promises');
  const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
  const { BRAND } = await import('../www/js/content/brand.js');
  assert.equal(BRAND.version, pkg.version);
  assert.ok(Number.isInteger(pkg.nativeVersion) && pkg.nativeVersion >= 1);
  const notes = await readFile(new URL(`../release-notes/${pkg.version}.md`, import.meta.url), 'utf8');
  assert.ok(readNotes(notes));
});
