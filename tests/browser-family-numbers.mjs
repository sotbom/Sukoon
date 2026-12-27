// One family number from each person, after both chose their families (0.19.0, D-116): the real app in two browsers
// against the stand-in for Supabase (supabase-shim.mjs) on a local PostgreSQL.
//
//   PGHOST=/tmp PGPORT=55432 PGUSER=postgres npm run test:family-numbers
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


// an open conversation between x and y whose families were told `days` days ago (no wali: each made the declaration)
async function familiesPair(x, y, days) {
  const pid = (await sql(`insert into public.paths (a_id, b_id) values ('${x}', '${y}') returning id`)).split('\n')[0].trim();
  await sql(`insert into public.path_choices (path_id, user_id, further) values ('${pid}', '${x}', true), ('${pid}', '${y}', true)`);
  await sql(`insert into public.path_waivers (path_id, user_id) values ('${pid}', '${x}'), ('${pid}', '${y}')`);
  await sql(`insert into public.conversations (path_id, started_by, families_at) values ('${pid}', '${x}', now() - interval '${days} days')`);
  return pid;
}
// bring the phone up to date: its paths, then each open conversation (as the messenger tab does)
const pull = async (ph) => {
  await ph.page.evaluate(async () => { await (await import('/js/live.js')).refresh({ force: true }); });
  await ph.wait(1500);
  await ph.page.evaluate(async () => {
    const L = await import('/js/live.js'), { personById } = await import('/js/content/people.js'), { S } = await import('/js/store.js');
    for (const id of Object.keys(S.shared)) { const p = personById(id); if (p?.live) await L.pullChat(p).catch(() => {}); }
  });
};

try {
  await sql('select 1');
  const A = await phone('A'), B = await phone('B');
  await Promise.all([seeker(A, 'man'), seeker(B, 'woman')]);
  const uid = {}, sid = {};
  for (const [n, ph] of [['A', A], ['B', B]]) { uid[n] = await mine(ph, (S) => S.session.uid); sid[n] = await mine(ph, (S) => S.account.id); }
  const hA = await mine(A, (S) => S.profile.handle);
  await sql(`insert into public.consents (user_id, version) select id, public._terms_version() from public.profiles where role = 'seeker' on conflict do nothing`);
  const pAB = await familiesPair(uid.A, uid.B, 1);
  for (const ph of [A, B]) await pull(ph);

  // ── 1. A gives a number ──
  const hB = await mine(B, (S) => S.profile.handle);
  await nav(A, '#chat-u-' + uid.B, 2500);
  await waitFor(A, 'So that your families can talk');
  await shot(A, 'numbers-1-offer');
  await click(A, 'Share a family number'); await A.wait(500);
  const form = A.page.locator('.sheet');
  await click(A, 'Save this number', form);
  assert.ok((await text(A, '.fn-err')).includes('Choose whose'), 'whose number it is must be said');
  await form.getByRole('radio', { name: 'Father', exact: true }).click();
  await form.getByLabel('Phone number').fill('0300 12');
  await click(A, 'Save this number', form);
  assert.ok((await text(A, '.fn-err')).includes('whole number'), 'a short number is refused');
  await form.getByLabel('Phone number').fill('0300 123-4567');
  await click(A, 'Save this number', form);
  assert.ok((await text(A, '.fn-err')).includes('ask them first'), 'the person must know');
  await form.locator('.pledge input').check();
  await shot(A, 'numbers-2-form');
  await click(A, 'Save this number', form); await A.wait(1500);
  assert.ok((await text(A, '.ch-family')).includes(`It opens when ${hB} gives one too`), 'A waits for B');
  const kept = await sql(`select box from public.family_numbers where user_id = '${uid.A}'`);
  assert.ok(kept.startsWith('s1.') && !kept.includes('3001234567'), 'the server holds only a locked box');
  done.push('A gives her father’s number; the server holds only a locked box');

  // ── 2. B is told that one is there, not what it is ──
  await pull(B); await nav(B, '#chat-u-' + uid.A, 2500);
  await waitFor(B, `${hA} has given a family number`);
  assert.ok(!(await mine(B, (S) => JSON.stringify(S.shared))).includes('3001234567'), 'the number is not on B’s phone yet');
  await click(B, 'Share a family number'); await B.wait(500);
  const formB = B.page.locator('.sheet');
  await formB.getByRole('radio', { name: 'Mother', exact: true }).click();
  await formB.getByLabel('Phone number').fill('+92 321 7654321');
  await formB.locator('.pledge input').check();
  await click(B, 'Save this number', formB);
  await waitFor(B, 'Your two families');
  const both = await text(B, '.sheet-wrap:last-child .sheet');
  assert.ok(both.includes('Theirs: father') && both.includes('03001234567') && both.includes('+923217654321'), 'both are open for B: ' + both);
  await shot(B, 'numbers-3-both');
  // A's open conversation finds out by itself
  await A.page.getByText('Both family numbers are open').first().waitFor({ timeout: 30000 });
  await click(A, 'See both numbers'); await A.wait(500);
  assert.ok((await text(A, '.sheet')).includes('+923217654321'), 'and for A');
  done.push('B gives one too; both open together, on both phones');

  // ── 3. the end deletes them ──
  await B.page.evaluate(async (id) => { const L = await import('/js/live.js'), { personById } = await import('/js/content/people.js'); await L.tellRishta(personById(id), 'ended', null); }, 'u-' + uid.A);
  await pull(A);
  assert.equal(await sql('select count(*) from public.family_numbers'), '0', 'the server keeps nothing');
  for (const ph of [A, B]) assert.ok(!/3001234567|3217654321/.test(await mine(ph, (S) => JSON.stringify(S.shared))), ph.name + '’s phone keeps nothing');
  done.push('when it ends, the numbers are gone from the server and from both phones');

  assert.deepEqual(errors, []);
  console.log('PASS (family numbers):\n - ' + done.join('\n - '));
} finally {
  await browser.close(); await new Promise((r) => web.close(r));
}
