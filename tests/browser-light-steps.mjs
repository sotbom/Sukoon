// Explore step by step with the seven lights (0.13.0, D-102): the real app in three browsers against the stand-in
// for Supabase (supabase-shim.mjs) running supabase/01 to 25 on a local PostgreSQL, with the steps switched ON.
//
//   PGHOST=/tmp PGPORT=55432 PGUSER=postgres supabase/tests/harness.sh sukoon_e2e
//   PGHOST=/tmp PGPORT=55432 PGUSER=postgres node tests/browser-light-steps.mjs
//
// Walks: A (light 1) looks around without being visible, sees C with a full ring, stars him, cannot send interest
// -> A (light 3) appears; C sends interest; A answers: mutual, waiting; C sees A's three dots -> A lights all seven:
// the shared path opens -> "Unlock everything" is hidden from B until an admin makes B a tester in Admin › People.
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

// light the first n lights on this phone, and tell the server
async function lightUp(ph, n) {
  await ph.page.evaluate(async (n) => {
    const { S, save } = await import('/js/store.js'); const { LIGHTS } = await import('/js/content/journey.js');
    for (const l of LIGHTS.slice(0, n)) for (const x of l.lessons) S.lessons[x.id] = { at: Date.now() };
    save();
    await (await import('/js/live.js')).syncLights();
    await (await import('/js/live.js')).refresh({ force: true });
  }, n);
}

try {
  await sql('select 1');
  await sql('update public.light_settings set gate = true');
  const A = await phone('A'), B = await phone('B'), C = await phone('C');
  await Promise.all([seeker(A, 'woman'), seeker(B, 'man'), seeker(C, 'man')]);
  const uid = {}, sid = {};
  for (const [n, ph] of [['A', A], ['B', B], ['C', C]]) { uid[n] = await mine(ph, (S) => S.session.uid); sid[n] = await mine(ph, (S) => S.account.id); }
  const hA = await mine(A, (S) => S.profile.handle), hC = await mine(C, (S) => S.profile.handle);
  await sql(`insert into public.consents (user_id, version) select id, public._terms_version() from public.profiles where role = 'seeker'`);
  // C has walked all seven and is visible
  await lightUp(C, 7);
  await sql(`update public.profiles set visible = true where id = '${uid.C}'`);
  await mine(C, (S, save) => { S.live.visible = true; save(); });

  // ── 1. light 1: A looks around without being visible, and stars ──
  await nav(A, '#explore', 1200);
  assert.ok((await text(A, '.explore')).includes('Explore opens after your first light'), 'before light 1 Explore is closed');
  await lightUp(A, 1);
  assert.equal(await sql(`select lights from public.profiles where id = '${uid.A}'`), '1', 'the server knows A has lit one light');
  await nav(A, '#explore', 1800);
  let page = await text(A, '.explore');
  assert.ok(page.includes('Look around for now') && page.includes('After light 3'), 'A is told what opens when: ' + page);
  assert.ok(!page.includes('Appear in Explore'), 'no way to appear yet');
  assert.ok(page.includes(hC), 'A sees C while not visible herself');
  assert.equal(await A.page.locator('.pc .ld-full').count(), 1, 'C carries the full ring of seven lights');
  await shot(A, 'steps-1-look-around');
  await nav(A, '#person-u-' + uid.C, 1200);
  page = await text(A, '.p-bar');
  assert.ok(page.includes('You can send interest after all seven lights'), 'no interest yet: ' + page);
  assert.equal(await A.page.getByRole('button', { name: 'Express interest', exact: true }).count(), 0);
  await click(A, 'Star'); await A.wait(1200);
  assert.equal(await sql(`select count(*) from public.stars where user_id = '${uid.A}'`), '1', 'A stars C at light 1');
  await shot(A, 'steps-1-person');
  await nav(A, '#me', 1000);
  assert.ok((await text(A, '.scroll')).includes('Opens after your third light'), 'Me: appearing opens after light 3');
  await nav(A, '#settings-testing', 1000);
  assert.ok(!(await text(A, '.scroll')).includes('Unlock everything'), 'Settings: no "Unlock everything" for a normal person');
  done.push('light 1: A looks around without being visible, sees C’s full ring, stars him, cannot send interest');

  // ── 2. light 3: A appears; C sends interest; A answers: mutual, waiting ──
  await lightUp(A, 3);
  await nav(A, '#explore', 1500);
  await click(A, 'Appear in Explore'); await A.wait(500);
  for (let i = 0; i < 3; i++) await A.page.locator('.sheet .pledge input').nth(i).check();
  await A.page.locator('.sheet').getByRole('button', { name: 'Appear in Explore', exact: true }).click(); await A.wait(1800);
  assert.equal(await sql(`select visible from public.profiles where id = '${uid.A}'`), 't', 'A appears after light 3');
  await C.page.evaluate(async () => { await (await import('/js/live.js')).refresh({ force: true }); });
  await nav(C, '#explore', 1500);
  assert.equal(await C.page.locator('.pc .ld .ls-seg.on').count(), 3, 'C sees A with three lit lights');
  assert.equal(await C.page.locator('.pc .ld .ls-seg:not(.on)').count(), 4, 'and four grey ones');
  await shot(C, 'steps-2-dots');
  await nav(C, '#person-u-' + uid.A, 1200);
  await click(C, 'Express interest'); await C.wait(1500);
  assert.equal(await sql(`select count(*) from public.interests where from_id = '${uid.C}' and not withdrawn`), '1', 'C sent interest: ' + await text(C));
  await A.page.evaluate(async () => { await (await import('/js/live.js')).refresh({ force: true }); });
  await nav(A, '#explore', 1500);
  page = await text(A, '.explore');
  assert.ok(page.includes('Interested in you') && page.includes('You can star people and answer interest'), 'A can answer: ' + page);
  await nav(A, '#person-u-' + uid.C, 1200);
  await click(A, 'Answer their interest'); await A.wait(1500);
  await waitFor(A, 'Your shared path opens when you have both finished the seven lights');
  await shot(A, 'steps-2-waiting-sheet');
  await click(A, 'Later'); await A.wait(800);
  assert.equal(await sql(`select count(*) from public.paths`), '0', 'no shared path while A has three lights');
  await nav(A, '#explore', 1500);
  assert.ok((await text(A, '.explore')).includes('Mutual, waiting for the lessons'), 'Explore shows the waiting pair');
  await shot(A, 'steps-2-waiting-explore');
  await C.page.evaluate(async () => { await (await import('/js/live.js')).refresh({ force: true }); });
  await nav(C, '#explore', 1500);
  assert.ok((await text(C, '.explore')).includes('Your shared path opens by itself when they finish the seven lights'), 'C is told it waits for A');
  done.push('light 3: A appears; C sends interest; A answers; it is mutual and waits; C sees A’s 3 of 7 dots');

  // ── 3. A lights all seven: the shared path opens by itself ──
  await lightUp(A, 7);
  assert.equal(await sql(`select count(*) from public.paths where a_id = '${uid.C}' and b_id = '${uid.A}'`), '1', 'the path opens, C first');
  await nav(A, '#explore', 1500);
  page = await text(A, '.explore');
  assert.ok(page.includes('Mutual interest') && !page.includes('Mutual, waiting'), 'A: mutual now: ' + page);
  done.push('light 7: the shared path opens by itself');

  // ── 4. "Unlock everything": B only after an admin makes him a tester ──
  await nav(B, '#me', 1000); await nav(B, '#settings-testing', 1000);
  assert.ok(!(await text(B, '.scroll')).includes('Unlock everything'), 'B does not see Unlock everything');
  await sql(`select public.make_admin('${sid.A}')`);
  await A.page.evaluate(async () => { await (await import('/js/server.js')).learnAdmin(); });
  await nav(A, '#admin', 1500);
  await A.page.getByRole('tab', { name: 'People', exact: true }).click(); await A.wait(1500);
  await A.page.getByLabel('Sign-in ID').fill(sid.B); await click(A, 'Look up'); await A.wait(1500);
  assert.ok((await text(A, '.adm-lights')).includes('0 of 7 lights lit'), 'the admin sees B’s lights');
  await click(A, 'Make tester'); await A.wait(500);
  await A.page.locator('.sheet').getByRole('button', { name: 'Make tester', exact: true }).click(); await A.wait(1500);
  assert.equal(await sql(`select count(*) from public.testers where user_id = '${uid.B}'`), '1', 'B is a tester');
  await shot(A, 'steps-4-admin-tester');
  await B.page.evaluate(async () => { await (await import('/js/live.js')).syncLights(); });
  await nav(B, '#journey', 600); await nav(B, '#me', 1000); await nav(B, '#settings-testing', 1000);
  assert.ok((await text(B, '.scroll')).includes('You are a tester'), 'B now sees Unlock everything');
  await B.page.getByLabel('Unlock everything').check(); await B.wait(1500);
  assert.equal(await sql(`select unlock_all from public.profiles where id = '${uid.B}'`), 't', 'the server knows B unlocked everything');
  await nav(B, '#explore', 1800);
  assert.ok(!(await text(B, '.explore')).includes('Explore opens after your first light'), 'Explore is open for the tester');
  await shot(B, 'steps-4-tester-explore');
  done.push('"Unlock everything" appears only after an admin makes B a tester, and the server counts it');

  assert.deepEqual(errors, []);
  console.log('PASS (light steps):\n - ' + done.join('\n - '));
} finally {
  await browser.close(); await new Promise((r) => web.close(r));
}
