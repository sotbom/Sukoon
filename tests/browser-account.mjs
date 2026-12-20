// Delete my account and sign out, end to end (0.9.2, B-02): the real app in two browsers against the stand-in for
// Supabase (supabase-shim.mjs) running supabase/01 to 12 on a local PostgreSQL.
//
//   PGHOST=/tmp PGPORT=55432 PGUSER=postgres supabase/tests/harness.sh sukoon_e2e
//   PGHOST=/tmp PGPORT=55432 PGUSER=postgres PLAYWRIGHT_MODULE=… node tests/browser-account.mjs
//
// Walks: two people in a conversation -> one deletes their account from Me -> the server holds nothing of them,
// their phone starts afresh, and the other's Chat tab goes -> the other signs out of the phone -> signs in again
// and finds their progress.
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
  const A = await phone('A'), B = await phone('B');
  await Promise.all([seeker(A, 'woman'), seeker(B, 'man')]);
  const idA = await mine(A, (S) => S.account.id), uidA = await mine(A, (S) => S.session.uid), uidB = await mine(B, (S) => S.session.uid);
  const hA = await mine(A, (S) => S.profile.handle), idB = await mine(B, (S) => S.account.id), hB = await mine(B, (S) => S.profile.handle);
  await mine(B, (S, save) => { S.lessons['niyyah-1'] = { at: 2 }; save(); });
  await sql(`insert into public.interests (from_id, to_id) values ('${uidA}', '${uidB}'), ('${uidB}', '${uidA}')`);
  const pid = await sql(`insert into public.paths (a_id, b_id) values ('${uidA}', '${uidB}') returning id`);
  const P = pid.split('\n')[0];
  for (const u of [uidA, uidB]) {
    await sql(`insert into public.path_choices (path_id, user_id, further) values ('${P}', '${u}', true)`);
    await sql(`insert into public.no_wali_declarations (user_id, category, reason) values ('${u}', 'none', 'No wali in this test.')`);
    await sql(`insert into public.path_waivers (path_id, user_id) values ('${P}', '${u}')`);
  }
  await sql(`insert into public.conversations (path_id, started_by) values ('${P}', '${uidA}')`);
  await mine(A, (S, save) => { S.demo.unlockAll = true; S.lessons['niyyah-1'] = { at: 1 }; save(); });
  await A.page.evaluate(async () => { const L = await import('/js/live.js'); await L.refresh({ force: true }); const id = Object.keys((await import('/js/store.js')).S.live.peers)[0]; await L.syncPath(id, { force: true }); });
  assert.ok(await A.page.evaluate(async () => (await import('/js/live.js')).openChatId()), 'A is in a conversation');
  done.push('two people are in a conversation');

  // 1. B deletes their account from Me
  await nav(B, '#me');
  await B.page.getByRole('button', { name: /^Signed in as/ }).click(); await B.wait(500);
  await shot(B, 'account-key-sheet');
  await click(B, 'Delete my account'); await B.wait(500);
  await shot(B, 'account-delete-confirm');
  await B.page.locator('.sheet').last().getByRole('button', { name: 'Delete my account' }).click();
  await B.page.getByText('Why are you here?').waitFor({ timeout: 15000 });
  assert.equal(await sql(`select (delete_after > now() + interval '13 days') from public.profiles where id = '${uidB}'`), 't', 'deleted in 14 days (D-78)');
  assert.equal(await sql(`select count(*) from public.paths where (a_id = '${uidB}' or b_id = '${uidB}') and status = 'open'`), '0', 'the introduction came to rest');
  assert.equal(await B.page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('sukoon.vault')).length), 0, 'nothing of the account stays on the phone');
  done.push('B asks to delete their account: it leaves the phone, rests on the server for 14 days');

  // 2. A's Chat tab goes
  await A.page.evaluate(async () => { const L = await import('/js/live.js'); await L.refresh({ force: true }); for (const id of Object.keys((await import('/js/store.js')).S.live.peers)) await L.syncPath(id, { force: true }); });
  assert.equal(await A.page.evaluate(async () => (await import('/js/live.js')).openChatId()), null, 'no open Chat tab');
  done.push('the other person\'s conversation comes to rest');

  // 2b. B changes their mind within the 14 days
  await click(B, 'I already have a Sukoon ID'); await B.wait(600);
  await B.page.getByLabel('Sign-in ID').fill(idB); await B.page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await click(B, 'Sign in');
  await B.page.getByText('Keep your account?').waitFor({ timeout: 15000 });
  await shot(B, 'account-keep');
  await click(B, 'Let it be deleted');
  await B.page.getByText('Not signed in. The account stays set to be deleted.').waitFor({ timeout: 5000 });
  assert.equal(await sql(`select delete_after is not null from public.profiles where id = '${uidB}'`), 't', 'still waiting');
  await click(B, 'Sign in');
  await B.page.getByText('Keep your account?').waitFor({ timeout: 15000 });
  await click(B, 'Keep my account');
  await B.page.getByText('Assalamu alaikum').first().waitFor({ timeout: 15000 }); await B.wait(800);
  assert.equal(await sql(`select delete_after is null from public.profiles where id = '${uidB}'`), 't', 'no longer waiting to be deleted');
  assert.equal(await mine(B, (S) => S.profile.handle), hB);
  assert.ok(await mine(B, (S) => !!S.lessons['niyyah-1']), 'B\'s progress came back');
  done.push('B signs in within 14 days and keeps the account: progress comes back (undo)');

  // 3. A signs out of the phone, then signs in again
  await nav(A, '#me');
  await A.page.getByRole('button', { name: /^Signed in as/ }).click(); await A.wait(500);
  await click(A, 'Sign out of this phone'); await A.wait(2000);
  await A.page.locator('.sheet').last().getByRole('button', { name: 'Sign out' }).click();
  await A.page.getByText('Why are you here?').waitFor({ timeout: 15000 });
  done.push('A signs out: the account leaves the phone');
  await click(A, 'I already have a Sukoon ID'); await A.wait(600);
  await A.page.getByLabel('Sign-in ID').fill(idA); await A.page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await click(A, 'Sign in');
  await A.page.getByText('Assalamu alaikum').first().waitFor({ timeout: 15000 }); await A.wait(800);
  assert.equal(await mine(A, (S) => S.profile.handle), hA);
  assert.ok(await mine(A, (S) => !!S.lessons['niyyah-1']), 'progress came back');
  done.push('A signs in again and finds their progress');

  assert.deepEqual(errors, []);
  console.log('PASS (account):\n - ' + done.join('\n - '));
} finally {
  await browser.close(); await new Promise((r) => web.close(r));
}
