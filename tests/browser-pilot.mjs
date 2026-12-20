// The closed pilot, end to end (0.9.4, B-06, B-07): the real app in two browsers against the stand-in for Supabase
// (supabase-shim.mjs) running supabase/01 to 14 on a local PostgreSQL.
//
//   PGHOST=/tmp PGPORT=55432 PGUSER=postgres supabase/tests/harness.sh sukoon_e2e
//   PGHOST=/tmp PGPORT=55432 PGUSER=postgres PLAYWRIGHT_MODULE=… node tests/browser-pilot.mjs
//
// Walks: the admin makes an invitation code -> a seeker opens "Appear in Explore", reads the privacy statement,
// is asked for a code -> a wrong code is refused -> the right one, with the promises, lets them appear ->
// the server kept the promises and the admission -> the code is used up.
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
  await ph.page.waitForFunction(() => location.hash === '#journey', null, { timeout: 15000 });
}
async function walisPhone(ph) {
  await ph.page.goto(origin); await ph.wait(800);
  await ph.page.getByRole('button', { name: /here for the matrimonial service/ }).click(); await ph.page.waitForTimeout(500); await ph.page.getByRole('button', { name: /I am a wali/ }).click(); await ph.wait(800);
  await ph.page.getByLabel('Password', { exact: true }).fill(PASSWORD); await ph.page.getByLabel('Repeat password').fill(PASSWORD);
  await ph.page.locator('.gate-key .pledge input').check();
  await click(ph, 'Lock my app');
  await ph.page.locator('.gate-wali').waitFor({ timeout: 15000 });
}


try {
  await sql('select 1');
  await sql('update public.pilot_settings set invite_only = true');
  const A = await phone('Admin'), B = await phone('B');
  await Promise.all([seeker(A, 'woman'), seeker(B, 'man')]);
  const idA = await mine(A, (S) => S.account.id), uidB = await mine(B, (S) => S.session.uid);
  await sql(`select public.make_admin('${idA}')`);

  // 1. the admin makes a code
  await nav(A, '#me', 1600);
  await A.page.getByRole('button', { name: /^Admin/ }).click(); await A.wait(1500);
  await A.page.getByRole('tab', { name: 'Pilot', exact: true }).click(); await A.wait(1200);
  await A.page.getByLabel('Note').fill('For B');
  await click(A, 'Make a code'); await A.wait(1200);
  const code = (await A.page.locator('.key-id .adm-code').textContent()).trim();
  assert.match(code, /^[A-Z2-9]{8}$/);
  await shot(A, 'pilot-admin-invites');
  done.push('the admin makes an invitation code: ' + code);

  // 2. the seeker is asked for a code
  await mine(B, (S, save) => { S.demo.unlockAll = true; save(); });
  await nav(B, '#me', 1500);
  await B.page.getByRole('checkbox', { name: 'Visible in Explore', exact: true }).click(); await B.wait(1500);
  await B.page.getByText('How your data is used, in plain words').click(); await B.wait(300);
  await waitFor(B, 'removes your account and everything of yours from the server after 14 days');
  const sheetEl = B.page.locator('.sheet').last();
  await B.page.getByLabel('Invitation code').fill('WRONG234');
  for (const box of await sheetEl.locator('.pledge input').all()) await box.check();
  await shot(B, 'pilot-appear-sheet');
  await click(B, 'Appear in Explore'); await B.wait(1500);
  await waitFor(B, 'That invitation code does not work');
  assert.equal(await sql(`select visible from public.profiles where id = '${uidB}'`), 'f');
  done.push('the seeker reads the privacy statement and is asked for a code; a wrong code is refused');

  // 3. the right code
  await B.page.getByLabel('Invitation code').fill(code.toLowerCase());
  await click(B, 'Appear in Explore'); await B.wait(2000);
  assert.equal(await sql(`select visible from public.profiles where id = '${uidB}'`), 't', 'B appears in Explore');
  assert.equal(await sql(`select version from public.consents where user_id = '${uidB}'`), '1', 'the promises are kept, with their version');
  assert.equal(await sql(`select code from public.pilot_members where user_id = '${uidB}'`), code, 'the admission is kept, with the code');
  assert.equal(await sql(`select uses_left from public.invites where code = '${code}'`), '0', 'the code is used up');
  done.push('with the right code and the promises, the seeker appears; the server kept the promises and the admission');

  assert.deepEqual(errors, []);
  console.log('PASS (pilot):\n - ' + done.join('\n - '));
} finally {
  await browser.close(); await new Promise((r) => web.close(r));
}
