// Quick unlock with a PIN or a fingerprint (0.10.3, D-93), in the real app against the stand-in for Supabase.
// A browser has no Android Keystore, so the test puts a stand-in for the Keystore plugin on the page
// (window.__sukoonKeystore, kept in sessionStorage so it survives a reload, as a Keystore survives a restart).
//
//   PGHOST=/tmp PGPORT=55432 PGUSER=postgres supabase/tests/harness.sh sukoon_e2e
//   PGHOST=/tmp PGPORT=55432 PGUSER=postgres PLAYWRIGHT_MODULE=… node tests/browser-quick.mjs
//
// Walks: a new account must set a PIN (D-95) -> a new PIN from Me -> reload: the PIN pad opens the app -> 5 wrong
// PINs: the password, then a new PIN -> a password change requires a new PIN -> a wali's PIN, in Settings.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { resolve, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createShim, fakeTurnstile } from './supabase-shim.mjs';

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
  await fakeTurnstile(ctx);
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
  await ph.page.getByRole('button', { name: /here for the matrimonial service/ }).click(); await ph.page.waitForTimeout(500); await ph.page.getByRole('button', { name: /I am looking for a match/ }).click(); await ph.wait(800);
  for (let i = 0; i < 8 && !(await ph.page.locator('.gate-key').count()); i++) {
    if (await ph.page.locator('.w-setup').count()) await ph.page.locator(`.w-setup .opt[data-g="${gender}"]`).click();
    await ph.page.locator('.w-foot .btn-primary').click(); await ph.wait(900);
  }
  await ph.page.getByLabel('Password', { exact: true }).fill(PASSWORD); await ph.page.getByLabel('Repeat password').fill(PASSWORD);
  await ph.page.locator('.gate-key .pledge input').check();
  await click(ph, 'Lock my app');
  await ph.page.waitForFunction(() => location.hash === '#journey' || document.querySelector('.pin-gate, .sheet'), null, { timeout: 15000 });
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

  // 0. the PIN is required (D-95, 0.10.5): straight after the account is made, a whole screen asks for it, and a
  // change of screen does not take it away
  await A.page.locator('.pin-gate').waitFor({ timeout: 9000 });
  await shot(A, 'pin-required');
  await A.page.evaluate(() => { location.hash = '#me'; }); await A.wait(800);
  await A.page.keyboard.press('Escape'); await A.wait(300);
  assert.equal(await A.page.locator('.pin-gate').count(), 1, 'nothing gets past the PIN screen');
  await pin(A, '2580'); await pin(A, '2580'); await A.wait(800);
  await waitFor(A, 'Your PIN is set');
  await click(A, 'Continue'); await A.wait(500);
  assert.equal(await A.page.locator('.pin-gate').count(), 0);
  let rec = await A.page.evaluate((i) => localStorage.getItem('sukoon.quick.v1:' + i), id);
  assert.ok(rec && rec.includes('"pin"'), 'the locked PIN record is kept on this phone');
  done.push('a new account must set a PIN at once; a change of screen does not skip it');

  // 1. Settings › Account and lock › Change your PIN: the password first, then the new PIN twice
  await nav(A, '#settings-account');
  await A.page.getByRole('button', { name: /Change your PIN/ }).first().click(); await A.wait(600);
  await A.page.getByLabel('Password', { exact: true }).last().fill('wrong password');
  await click(A, 'Choose a new PIN'); await A.wait(1500);
  await waitFor(A, 'That is not your password.');
  await A.page.getByLabel('Password', { exact: true }).last().fill(PASSWORD);
  await click(A, 'Choose a new PIN'); await A.wait(2000);
  await pin(A, '1234');
  await waitFor(A, 'too easy to guess');
  await pin(A, '3691'); await pin(A, '3691'); await A.wait(800);
  await waitFor(A, 'Your PIN is set.');
  await shot(A, 'quick-set');
  assert.equal(await A.page.getByText(/fingerprint/i).count(), 0, 'no fingerprint offered');
  await click(A, 'Done'); await A.wait(400);
  done.push('the PIN is changed from Settings, after the password; an easy PIN is refused');

  // 2. reload: the PIN pad opens the app
  await A.page.reload(); await A.wait(1500);
  await waitFor(A, 'Enter your PIN');
  assert.equal(await A.page.getByLabel('Password', { exact: true }).isVisible(), false, 'the PIN pad, not the password');
  await shot(A, 'quick-lock');
  await pin(A, '2580'); await A.wait(600);
  await waitFor(A, '4 tries left');
  await pin(A, '3691'); await A.wait(1500);
  await A.page.waitForFunction(() => !document.querySelector('.gate-lock'), null, { timeout: 10000 });
  assert.equal(await A.page.locator('.pin-gate').count(), 0, 'a PIN is set: not asked again');
  done.push('after a restart the new PIN opens the app; a wrong one says how many tries are left');

  // 3. five wrong PINs: the password is needed, and then a new PIN is required
  await A.page.reload(); await A.wait(1500);
  for (let i = 0; i < 5; i++) await pin(A, '1357');
  await waitFor(A, '5 wrong PINs. Use your password');
  assert.equal(await A.page.getByLabel('Password', { exact: true }).isVisible(), true, 'the password form is back');
  await A.page.getByLabel('Password', { exact: true }).fill(PASSWORD); await click(A, 'Unlock'); await A.wait(2500);
  await A.page.locator('.pin-gate').waitFor({ timeout: 9000 });
  await pin(A, '7391'); await pin(A, '7391'); await A.wait(800);
  await waitFor(A, 'Your PIN is set');
  await click(A, 'Continue'); await A.wait(400);
  done.push('5 wrong PINs need the password; then a new PIN is required');

  // 4. changing the password turns the PIN off (it kept the old key), and a new one is required at once
  await nav(A, '#me');
  await A.page.evaluate(async () => { const m = await import('/js/screens/account.js'); m.passwordSheet(); }); await A.wait(500);
  await A.page.getByLabel('Current password').fill(PASSWORD);
  await A.page.getByLabel('New password', { exact: true }).fill('a new horse 43');
  await A.page.getByLabel('Repeat new password').fill('a new horse 43');
  await A.page.locator('.sheet').getByRole('button', { name: 'Change password' }).click(); await A.wait(3500);
  rec = await A.page.evaluate((i) => localStorage.getItem('sukoon.quick.v1:' + i), id);
  assert.ok(!rec || !rec.includes('"pin"'), 'the old PIN is gone after a password change: ' + rec);
  await A.page.locator('.pin-gate').waitFor({ timeout: 9000 });
  done.push('a password change removes the old PIN and requires a new one');

  // 5. a wali sets the PIN too, and finds it in Settings
  const W = await phone('W');
  await W.ctx.addInitScript(KEYSTORE);
  await W.page.goto(origin); await W.wait(800);
  await W.page.getByRole('button', { name: /here for the matrimonial service/ }).click(); await W.page.waitForTimeout(500); await W.page.getByRole('button', { name: /I am a wali/ }).click(); await W.wait(900);
  await W.page.getByLabel('Password', { exact: true }).fill(PASSWORD); await W.page.getByLabel('Repeat password').fill(PASSWORD);
  await W.page.locator('.gate-key .pledge input').check();
  await click(W, 'Lock my app');
  await W.page.locator('.pin-gate').waitFor({ timeout: 15000 });
  await pin(W, '4826'); await pin(W, '4826'); await W.wait(800);
  await click(W, 'Continue'); await W.wait(600);
  await W.page.locator('.wl-tabs').getByRole('button', { name: /Settings/ }).click(); await W.wait(600);
  await W.page.getByRole('button', { name: /Change your PIN/ }).first().waitFor({ timeout: 5000 });
  await shot(W, 'wali-settings-pin');
  done.push('a wali must set a PIN too, and can change it in Settings');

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
  await nav(B, '#settings', 1500);
  assert.ok((await text(B, '[data-to="sound"]')).includes('notifications off'), 'Settings says notifications are off');
  await B.page.locator('[data-to="sound"]').click(); await B.wait(800);
  assert.equal(await B.page.getByRole('checkbox', { name: 'Notifications' }).isChecked(), false);
  await shot(B, 'settings-notifications');
  done.push('the Android app asks for notifications during setup, once; Settings shows them');

  assert.deepEqual(errors, []);
  console.log('PASS (quick unlock):\n - ' + done.join('\n - '));
} finally {
  await browser.close(); await new Promise((r) => web.close(r));
}
