// Quick unlock with a PIN or a fingerprint (0.10.3, D-93), in the real app against the stand-in for Supabase.
// A browser has no Android Keystore, so the test puts a stand-in for the Keystore plugin on the page
// (window.__sukoonKeystore, kept in sessionStorage so it survives a reload, as a Keystore survives a restart).
//
//   PGHOST=/tmp PGPORT=55432 PGUSER=postgres supabase/tests/harness.sh sukoon_e2e
//   PGHOST=/tmp PGPORT=55432 PGUSER=postgres PLAYWRIGHT_MODULE=… node tests/browser-quick.mjs
//
// Walks: a seeker sets a PIN from Me › Your key -> reload: the PIN pad opens the app -> 5 wrong PINs: the
// password is needed, then a new PIN is offered -> fingerprint unlock -> a password change turns it off.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { resolve, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createShim } from './supabase-shim.mjs';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../www');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png', '.ttf': 'font/ttf', '.webmanifest': 'application/manifest+json' };
const web = createServer(async (req, res) => {
  try {
    let file = resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://local').pathname));
    if (!file.startsWith(root + '/') && file !== root) throw Error();
    if (file === root) file = resolve(root, 'index.html');
    res.setHeader('Content-Type', types[extname(file)] || 'application/octet-stream');
    res.end(await readFile(file));
  } catch { res.statusCode = 404; res.end(); }
});
await new Promise((r) => web.listen(0, '127.0.0.1', r));
const origin = `http://127.0.0.1:${web.address().port}`;
const HOST = 'https://ksbsevfwrlyptysvoved.supabase.co';
const shim = createShim({ db: process.env.E2E_DB || 'sukoon_e2e' });
const sql = async (q) => { const r = await shim.psql(q); assert.equal(r.code, 0, r.err); return r.out; };

const browser = await chromium.launch({ headless: true, executablePath: process.env.BROWSER_EXECUTABLE || undefined, args: ['--no-sandbox'] });
const errors = [], done = [], phones = [];
const PASSWORD = 'correct horse 42';
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };

async function phone(name) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.route(HOST + '/**', async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    let body = null; try { body = req.postDataJSON(); } catch { /* none */ }
    const r = await shim.handle({ method: req.method(), url: req.url(), headers: req.headers(), body });
    return route.fulfill({ status: r.status, headers: cors, contentType: 'application/json', body: r.body === undefined ? '' : JSON.stringify(r.body) });
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(name + ': ' + e.message));
  const ph = { name, ctx, page, wait: (ms) => page.waitForTimeout(ms) };
  phones.push(ph);
  return ph;
}
// all the text on the screen, including folded-away parts, so "must not contain" checks are strict
const shot = async (ph, name) => { if (!process.env.SCREENSHOTS_DIR) return; await mkdir(process.env.SCREENSHOTS_DIR, { recursive: true }); await ph.page.screenshot({ path: resolve(process.env.SCREENSHOTS_DIR, name + '.png') }); };
const text = async (ph, sel = 'body') => (await ph.page.locator(sel).first().textContent()).replace(/\s+/g, ' ');
const clickIf = async (ph, name) => { const b = ph.page.getByRole('button', { name, exact: true }); if (await b.count()) { await b.first().click(); await ph.wait(1200); } };
const waitFor = (ph, str, timeout = 9000) => ph.page.getByText(str).first().waitFor({ timeout });
const click = async (ph, name, scope) => { await (scope || ph.page).getByRole('button', { name, exact: true }).click(); };
// go to a screen; if already there, leave and come back so that it is drawn (and asks the server) afresh
const nav = async (ph, hash, ms = 1100) => {
  if (await ph.page.evaluate(() => location.hash) === hash) { await ph.page.evaluate(() => { location.hash = '#me'; }); await ph.wait(250); }
  await ph.page.evaluate((h) => { location.hash = h; }, hash); await ph.wait(ms);
};
const mine = (ph, fn, arg) => ph.page.evaluate(async ([src, a]) => { const m = await import('/js/store.js'); return new Function('S', 'save', 'arg', 'return (' + src + ')(S, save, arg)')(m.S, m.save, a); }, [fn.toString(), arg]);

// create a real account the way a person would: welcome, then ID and password
async function seeker(ph, gender) {
  await ph.page.goto(origin); await ph.wait(800);
  await ph.page.getByRole('button', { name: /I am looking for a match/ }).click(); await ph.wait(800);
  for (let i = 0; i < 8 && !(await ph.page.locator('.gate-key').count()); i++) {
    if (await ph.page.locator('.w-setup').count()) await ph.page.locator(`.w-setup .opt[data-g="${gender}"]`).click();
    await ph.page.locator('.w-foot .btn-primary').click(); await ph.wait(900);
  }
  await ph.page.getByLabel('Password', { exact: true }).fill(PASSWORD); await ph.page.getByLabel('Repeat password').fill(PASSWORD);
  await ph.page.locator('.gate-key .pledge input').check();
  await click(ph, 'Lock my app');
  await ph.page.waitForFunction(() => location.hash === '#journey', null, { timeout: 15000 });
}

// The stand-in Keystore: the fingerprint check passes unless window.__fingerNo is set.
const KEYSTORE = () => {
  const load = () => JSON.parse(sessionStorage.getItem('fake-keystore') || '{}');
  const keep = (x) => sessionStorage.setItem('fake-keystore', JSON.stringify(x));
  window.__sukoonKeystore = {
    isAvailable: async () => ({ isAvailable: true }),
    setData: async ({ key, value, accessControl }) => { const x = load(); x[key] = { value, bio: !!accessControl }; keep(x); window.__bioPrompts = (window.__bioPrompts || 0) + (accessControl ? 1 : 0); },
    getData: async ({ key }) => { const v = load()[key]; if (!v || v.bio) throw new Error('No data'); return { value: v.value }; },
    getSecureData: async ({ key }) => { const v = load()[key]; if (!v?.bio) throw new Error('No protected data found'); if (window.__fingerNo) throw new Error('cancelled'); return { value: v.value }; },
    deleteData: async ({ key }) => { const x = load(); delete x[key]; keep(x); },
  };
};
const pin = async (ph, digits) => { for (const d of digits) { await ph.page.locator('.pin-key', { hasText: new RegExp('^' + d + '$') }).last().click(); } await ph.wait(900); };

try {
  const A = await phone('A');
  await A.ctx.addInitScript(KEYSTORE);
  await seeker(A, 'woman');
  const id = await mine(A, (S) => S.account.id);

  // 0. straight after the account is made, a PIN is offered by itself (0.10.4); "Not now" is remembered
  await waitFor(A, 'Open Sukoon faster?');
  await A.page.locator('.sheet').getByRole('button', { name: 'Not now', exact: true }).click(); await A.wait(600);
  assert.equal(await A.page.locator('.sheet').count(), 0, 'no notification question in a browser');
  assert.equal(await A.page.evaluate((i) => JSON.parse(localStorage.getItem('sukoon.quick.v1:' + i) || '{}').offered, id), 2, 'not offered again by itself');
  done.push('a new account is offered a PIN at once; "Not now" is remembered');

  // 1. Me › Set a PIN (its own row, 0.10.4): the password first, then the PIN twice
  await nav(A, '#me');
  await A.page.getByRole('button', { name: /Set a PIN to open Sukoon/ }).first().click(); await A.wait(600);
  await A.page.getByLabel('Password', { exact: true }).last().fill('wrong password');
  await click(A, 'Set a PIN'); await A.wait(1500);
  await waitFor(A, 'That is not your password.');
  await A.page.getByLabel('Password', { exact: true }).last().fill(PASSWORD);
  await click(A, 'Set a PIN'); await A.wait(2000);
  await pin(A, '1234');
  await waitFor(A, 'too easy to guess');
  await pin(A, '2580'); await pin(A, '2580'); await A.wait(800);
  await waitFor(A, 'Your PIN is set.');
  await shot(A, 'quick-set');
  await click(A, 'Done'); await A.wait(400);
  const rec = await A.page.evaluate((i) => localStorage.getItem('sukoon.quick.v1:' + i), id);
  assert.ok(rec && rec.includes('"pin"'), 'the locked PIN record is kept on this phone');
  await A.page.getByRole('button', { name: /Quick unlock is on: PIN/ }).first().waitFor({ timeout: 5000 });
  done.push('a PIN is set from its own row in Me, after the password; an easy PIN is refused');

  // 2. reload: the PIN pad opens the app
  await A.page.reload(); await A.wait(1500);
  await waitFor(A, 'Enter your PIN');
  assert.equal(await A.page.getByLabel('Password', { exact: true }).isVisible(), false, 'the PIN pad, not the password');
  await shot(A, 'quick-lock');
  await pin(A, '2589'); await A.wait(600);
  await waitFor(A, '4 tries left');
  await pin(A, '2580'); await A.wait(1500);
  await A.page.waitForFunction(() => !document.querySelector('.gate-lock'), null, { timeout: 10000 });
  done.push('after a restart the PIN opens the app; a wrong one says how many tries are left');

  // 3. five wrong PINs: the password is needed, and a new PIN is offered after it
  await A.page.reload(); await A.wait(1500);
  for (let i = 0; i < 5; i++) await pin(A, '1357');
  await waitFor(A, '5 wrong PINs. Use your password');
  assert.equal(await A.page.getByLabel('Password', { exact: true }).isVisible(), true, 'the password form is back');
  await A.page.getByLabel('Password', { exact: true }).fill(PASSWORD); await click(A, 'Unlock'); await A.wait(2500);
  await waitFor(A, 'Open Sukoon faster?');
  await pin(A, '7391'); await pin(A, '7391'); await A.wait(800);
  await waitFor(A, 'Your PIN is set.');
  // 4. the fingerprint, from the same sheet
  await click(A, 'Also use my fingerprint'); await A.wait(1200);
  assert.equal(await A.page.evaluate(() => window.__bioPrompts), 1, 'stored behind the fingerprint check');
  done.push('5 wrong PINs need the password; then a new PIN, and the fingerprint, are offered');

  await A.page.reload(); await A.wait(2500);     // the fingerprint check opens by itself
  await A.page.waitForFunction(() => !document.querySelector('.gate-lock'), null, { timeout: 10000 });
  await A.page.evaluate(() => { window.__fingerNo = true; });
  await A.page.reload(); await A.page.evaluate(() => { window.__fingerNo = true; }).catch(() => {});
  await A.wait(2500);
  if (await A.page.locator('.gate-lock').count()) {
    await pin(A, '7391'); await A.wait(1500);
    await A.page.waitForFunction(() => !document.querySelector('.gate-lock'), null, { timeout: 10000 });
  }
  done.push('the fingerprint opens the app; the PIN still works beside it');

  // 5. changing the password turns quick unlock off (it kept the old key)
  await nav(A, '#me');
  await A.page.evaluate(async () => { const m = await import('/js/screens/me.js'); m.passwordSheet(); }); await A.wait(500);
  await A.page.getByLabel('Current password').fill(PASSWORD);
  await A.page.getByLabel('New password', { exact: true }).fill('a new horse 43');
  await A.page.getByLabel('Repeat new password').fill('a new horse 43');
  await A.page.locator('.sheet').getByRole('button', { name: 'Change password' }).click(); await A.wait(3500);
  const after = await A.page.evaluate((i) => localStorage.getItem('sukoon.quick.v1:' + i), id);
  assert.ok(!after || !after.includes('"pin"'), 'the old PIN is gone after a password change: ' + after);
  assert.equal(await A.page.evaluate(() => Object.keys(JSON.parse(sessionStorage.getItem('fake-keystore') || '{}')).length), 0, 'and nothing is left in the Keystore');
  await waitFor(A, 'Open Sukoon faster?');
  done.push('a password change turns quick unlock off and offers a new PIN');

  // 6. on the Android app, notifications are asked for during setup (0.10.4). A stand-in says "Android app with the
  // notification plugin"; there is no Firebase here, so turning on fails, and the app says how to do it later.
  const B = await phone('B');
  await B.ctx.addInitScript(() => { window.Capacitor = { isNativePlatform: () => true, isPluginAvailable: (n) => n === 'PushNotifications' }; });
  await seeker(B, 'man');
  await waitFor(B, 'Turn on notifications?');
  await shot(B, 'notifications-ask');
  await B.page.locator('.sheet').getByRole('button', { name: 'Turn on notifications', exact: true }).click(); await B.wait(1200);
  await waitFor(B, 'Notifications were not allowed');
  assert.equal(await mine(B, (S) => S.push?.asked), true, 'asked once, and remembered');
  await B.page.reload(); await B.wait(1200);
  await B.page.getByLabel('Password', { exact: true }).fill(PASSWORD); await click(B, 'Unlock'); await B.wait(2500);
  assert.equal(await B.page.getByText('Turn on notifications?').count(), 0, 'not asked again');
  done.push('the Android app asks for notifications during setup, once');

  assert.deepEqual(errors, []);
  console.log('PASS (quick unlock):\n - ' + done.join('\n - '));
} finally {
  await browser.close(); await new Promise((r) => web.close(r));
}
