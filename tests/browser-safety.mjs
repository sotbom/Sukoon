// Report, block and help outside a conversation (0.18.0, D-115): the real app in three browsers against the stand-in
// for Supabase (supabase-shim.mjs) on a local PostgreSQL.
//
//   PGHOST=/tmp PGPORT=55432 PGUSER=postgres npm run test:safety
//
// Walks: A reports and blocks B from Explore -> A blocks C on a shared path -> the help sheet -> an admin reads the card.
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
  const uid = {}, name = {};
  for (const [n, ph] of [['A', A], ['B', B], ['C', C]]) { uid[n] = await mine(ph, (S) => S.session.uid); name[n] = await mine(ph, (S) => S.profile.handle); }
  await sql(`insert into public.consents (user_id, version) select id, public._terms_version() from public.profiles where role = 'seeker'`);
  await Promise.all([lightUp(A, 7), lightUp(B, 7), lightUp(C, 7)]);
  await sql(`update public.profiles set visible = true where id in ('${uid.A}', '${uid.B}', '${uid.C}')`);
  for (const ph of [A, B, C]) await mine(ph, (S, save) => { S.live.visible = true; save(); });
  await sql(`insert into public.interests (from_id, to_id) values ('${uid.B}', '${uid.A}')`);
  const again = (ph) => ph.page.evaluate(async () => { await (await import('/js/live.js')).refresh({ force: true }); });

  // ── 1. A reports and blocks B from his introduction, although he is interested in her ──
  await again(A);
  await nav(A, '#explore', 900); await nav(A, '#person-u-' + uid.B, 1200);
  await click(A, `Report or block ${name.B}, or get help`); await A.wait(400);
  assert.ok((await text(A, '.sheet')).includes('never told'), 'the menu says that he is never told');
  await shot(A, 'safety-menu');
  await click(A, `Report ${name.B}`); await A.wait(400);
  const sheet = await text(A, '.sheet-wrap:last-child .sheet');
  assert.ok(sheet.includes('A copy of their card goes with your report'), 'she is told what is sent');
  assert.ok(!sheet.includes('messages'), 'nothing about messages before a conversation: ' + sheet);
  await A.page.getByRole('radio', { name: 'Not who they say they are' }).check();
  await A.page.getByLabel('Also block').check();
  await shot(A, 'safety-report');
  await click(A, 'Send the report'); await A.wait(1800);
  assert.equal(await sql(`select subject || ' ' || category from public.reports where reporter_id = '${uid.A}' and reported_id = '${uid.B}'`), 'card not_genuine');
  assert.equal(await sql(`select count(*) from public.blocks where blocker_id = '${uid.A}' and blocked_id = '${uid.B}'`), '1');
  assert.equal(await A.page.evaluate(() => location.hash), '#explore', 'A is back in Explore');
  let page = await text(A, '.explore');
  assert.ok(!page.includes(name.B) && page.includes(name.C), 'B is gone from Explore, C is still there: ' + page);
  await again(B); await nav(B, '#explore', 1500);
  page = await text(B, '.explore');
  assert.ok(!page.includes(name.A) && !/block|report/i.test(page), 'B no longer sees A, and nothing says why: ' + page);
  done.push('Explore: A reports and blocks B; both vanish for each other, B is told nothing');

  // ── 2. a shared path: A blocks C before any conversation ──
  await sql(`insert into public.interests (from_id, to_id) values ('${uid.A}', '${uid.C}'), ('${uid.C}', '${uid.A}')`);
  await sql(`insert into public.paths (a_id, b_id) values ('${uid.A}', '${uid.C}')`);
  await again(A);
  await nav(A, '#mutual-u-' + uid.C, 1500);
  await shot(A, 'safety-path');
  await click(A, `Report or block ${name.C}, or get help`); await A.wait(400);
  await click(A, `Block ${name.C}`); await A.wait(400);
  assert.ok((await text(A, '.sheet-wrap:last-child .sheet')).includes('Your shared path closes now'), 'the words fit a path without a conversation');
  await click(A, 'Block'); await A.wait(1800);
  assert.equal(await sql(`select status from public.paths where a_id = '${uid.A}' and b_id = '${uid.C}'`), 'closed');
  assert.equal(await sql(`select count(*) from public.blocks where blocker_id = '${uid.A}'`), '2');
  done.push('shared path: A blocks C before any conversation, and the path closes');

  // ── 3. help ──
  await nav(A, '#me', 1000);
  await A.page.getByRole('button', { name: /If you need help/ }).click(); await A.wait(500);
  assert.deepEqual(await A.page.locator('.sheet .help a').evaluateAll((as) => as.map((a) => a.getAttribute('href'))), ['tel:15', 'tel:1099', 'tel:1043', 'tel:1094', 'tel:080039393']);
  await shot(A, 'safety-help');
  done.push('Me: the help sheet, with numbers that can be called');

  // ── 4. the admin reads the copied card ──
  await sql(`select public.make_admin((select upper(split_part(email, '@', 1)) from auth.users where id = '${uid.C}'))`);
  await nav(C, '#me', 1500); await nav(C, '#admin', 2000);
  await C.page.getByRole('tab', { name: /^Cases/ }).click(); await C.wait(1400);
  await C.page.getByRole('button', { name: 'Read the card' }).first().click(); await C.wait(900);
  assert.ok((await text(C, '.sheet .adm-note')).includes(name.B), 'the admin reads the copied card');
  await shot(C, 'safety-admin');
  done.push('Admin › Cases: the copied card can be read');
  assert.deepEqual(errors, []);
  for (const d of done) console.log('PASS  ' + d);
  console.log('all safety checks passed');
} finally {
  await browser.close(); await new Promise((r) => web.close(r));
}
