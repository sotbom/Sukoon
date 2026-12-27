// How the rishta went, after the families met (0.16.0, D-111): the real app in four browsers against the stand-in
// for Supabase (supabase-shim.mjs) running supabase/01 to 25 and the migrations on a local PostgreSQL.
//
//   PGHOST=/tmp PGPORT=55432 PGUSER=postgres supabase/tests/harness.sh sukoon_e2e
//   PGHOST=/tmp PGPORT=55432 PGUSER=postgres node tests/browser-rishta.mjs
//
// Two pairs are put straight into an open conversation whose families were told (the steps before are walked in
// browser-two-phones.mjs). Walks: A and B: "Tell Sukoon how it went" shows; seven days later the question comes up
// by itself; A says married; B is asked to confirm and does: Mubarak, both on the married path (B's phone at once,
// A's phone with its next check). C and D: D says it did not work out, with a reason; C is told kindly; D may
// appear in Explore again; the admin overview counts both, without names.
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
  const A = await phone('A'), B = await phone('B'), C = await phone('C'), D = await phone('D');
  await Promise.all([seeker(A, 'man'), seeker(B, 'woman'), seeker(C, 'man'), seeker(D, 'woman')]);
  const uid = {}, sid = {};
  for (const [n, ph] of [['A', A], ['B', B], ['C', C], ['D', D]]) { uid[n] = await mine(ph, (S) => S.session.uid); sid[n] = await mine(ph, (S) => S.account.id); }
  const hA = await mine(A, (S) => S.profile.handle), hD = await mine(D, (S) => S.profile.handle);
  await sql(`insert into public.consents (user_id, version) select id, public._terms_version() from public.profiles where role = 'seeker' on conflict do nothing`);
  const pAB = await familiesPair(uid.A, uid.B, 1);
  for (const ph of [A, B]) await pull(ph);

  // ── 1. a day after the families were told: not asked yet, but can tell at any time ──
  await nav(A, '#chat-u-' + uid.B, 2500);
  await waitFor(A, 'You both wish to take this forward to your families.');
  assert.ok((await text(A, '.ch-family')).includes('you can tell Sukoon how it went at any time'), 'A is told it can answer any time');
  assert.equal(await A.page.locator('.sheet').count(), 0, 'no question pops up in the first days');
  assert.equal(await A.page.locator('.ch-family .btn-link', { hasText: 'Tell Sukoon how it went' }).count(), 1, 'a quiet link to answer');
  await shot(A, 'rishta-1-families-link');
  done.push('after the families were told: a quiet "Tell Sukoon how it went", no pop-up in the first days');

  // ── 2. seven days later the question comes up by itself, once ──
  await sql(`update public.conversations set families_at = now() - interval '8 days' where path_id = '${pAB}'`);
  await pull(A);
  await nav(A, '#chat-u-' + uid.B, 2500);
  await waitFor(A, 'How is the rishta going?');
  await shot(A, 'rishta-2-question');
  await click(A, 'We are married (the nikah is done)', A.page.locator('.sheet')); await A.wait(1500);
  assert.equal(await sql(`select answer from public.rishta_answers where user_id = '${uid.A}'`), 'married', 'A said married');
  assert.equal(await sql(`select role from public.profiles where id = '${uid.A}'`), 'seeker', 'nothing changes until both say it');
  assert.ok((await text(A, '.ch-family')).includes('When ' + (await mine(B, (S) => S.profile.handle)) + ' says so too'), 'A waits for B');
  done.push('seven days later the question comes up by itself; A says married; nothing changes yet');

  // ── 3. B is asked to confirm, at once, and does ──
  await pull(B);
  await nav(B, '#chat-u-' + uid.A, 2500);
  await waitFor(B, `${hA} told Sukoon that the two of you are married`);
  await shot(B, 'rishta-3-confirm');
  await click(B, 'Yes, we are married', B.page.locator('.sheet')); await B.wait(2000);
  await waitFor(B, `Mubarak! You and ${hA} are married.`);
  await shot(B, 'rishta-3-mubarak');
  assert.equal(await sql(`select string_agg(role || '/' || learn_path, ',' order by role) from public.profiles where id in ('${uid.A}', '${uid.B}')`), 'learner/married,learner/married', 'both on the married path');
  assert.deepEqual(await mine(B, (S) => [S.role, S.track]), ['learner', 'married'], 'B’s phone follows at once');
  await click(B, 'Begin the married path', B.page.locator('.sheet')); await B.wait(1500);
  assert.equal(await B.page.evaluate(() => location.hash), '#journey');
  // A's phone follows with its next check of the notices
  await A.page.evaluate(async () => { await (await import('/js/live.js')).checkRishta(); });
  assert.deepEqual(await mine(A, (S) => [S.role, S.track]), ['learner', 'married'], 'A’s phone follows with its next check');
  done.push('B confirms: Mubarak; both are learners on the married path, and both phones follow');

  // ── 4. C and D: it did not work out ──
  const pCD = await familiesPair(uid.C, uid.D, 9);
  for (const ph of [C, D]) await pull(ph);
  await nav(D, '#chat-u-' + uid.C, 2500);
  await waitFor(D, 'How is the rishta going?');
  await click(D, 'It did not work out', D.page.locator('.sheet')); await D.wait(800);
  await D.page.locator('.sheet .opt', { hasText: 'Our families could not agree' }).click();
  await shot(D, 'rishta-4-reason');
  await click(D, 'Let Sukoon know', D.page.locator('.sheet')); await D.wait(2000);
  assert.equal(await sql(`select outcome || '/' || end_reason from public.conversations where path_id = '${pCD}'`), 'ended/rishta', 'the conversation ended');
  assert.equal(await sql(`select reason from public.rishta_answers where user_id = '${uid.D}'`), 'families', 'the reason is kept for the totals');
  await waitFor(D, 'Appear in Explore again');
  await shot(D, 'rishta-4-come-to-rest');
  await click(D, 'Appear in Explore again', D.page.locator('.sheet')); await D.wait(2000);
  assert.equal(await sql(`select visible from public.profiles where id = '${uid.D}'`), 't', 'D appears in Explore again');
  await pull(C);
  await nav(C, '#chat-u-' + uid.D, 2500);
  await waitFor(C, `${hD} has ended the conversation`); await waitFor(C, "The rishta did not go ahead.");
  assert.ok(!(await text(C)).includes('families could not agree'), 'C never reads the reason');
  await shot(C, 'rishta-4-told-kindly');
  done.push('D: it did not work out, with a reason; D appears in Explore again; C is told kindly, without the reason');

  // ── 5. the admin overview counts them, without names ──
  await sql(`select public.make_admin('${sid.C}')`);
  await C.page.evaluate(async () => { await (await import('/js/server.js')).learnAdmin(); });
  await nav(C, '#admin', 2500);
  const adm = await text(C, '.scroll');
  assert.ok(adm.includes('After the families met') && adm.includes('pairs married (both confirmed)'), 'the overview has the totals: ' + adm.slice(0, 300));
  assert.ok(!adm.includes(hA) && !adm.includes(hD), 'no names');
  done.push('Admin › Overview counts married and ended rishtas and the reasons, without names');

  assert.deepEqual(errors, []);
  console.log('PASS (rishta outcome):\n - ' + done.join('\n - '));
} finally {
  await browser.close(); await new Promise((r) => web.close(r));
}
