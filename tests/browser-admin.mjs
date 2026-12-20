// The Admin screen, end to end (0.9.1, D-63, D-76): the real app in two browsers against the stand-in for Supabase
// (supabase-shim.mjs) running supabase/01 to 11 on a local PostgreSQL, so the real database rules decide.
//
//   PGHOST=/tmp PGPORT=55432 PGUSER=postgres supabase/tests/harness.sh sukoon_e2e
//   PGHOST=/tmp PGPORT=55432 PGUSER=postgres PLAYWRIGHT_MODULE=… node tests/browser-admin.mjs
//
// Walks: a normal account sees no Admin row, and the Admin screen refuses it -> the owner makes an admin in SQL ->
// the admin sees the row, the overview, a report (names shown as text only), the no-wali reason -> suspends the
// reported person -> that person is out of Explore and cannot sign in again -> the report is dealt with ->
// the suspension is lifted -> the log lists all three.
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
  const A = await phone('Admin'), B = await phone('B');
  await Promise.all([seeker(A, 'woman'), seeker(B, 'man')]);
  const idA = await mine(A, (S) => S.account.id), idB = await mine(B, (S) => S.account.id);
  const uidA = await mine(A, (S) => S.session.uid), uidB = await mine(B, (S) => S.session.uid);
  await sql(`update public.profiles set handle = 'Rude Stone', visible = true where id = '${uidB}'`);
  await sql(`insert into public.reports (reporter_id, reported_id, category, note) values ('${uidA}', '${uidB}', 'disrespect', '<img src=x onerror=alert(1)> was rude')`);
  // two messages shared with the report (D-91), as report_with_messages keeps them after proving them
  await sql(`insert into public.report_messages (report_id, message_id, author_id, body, sent_at) select r.id, g, case g when 1 then '${uidB}'::uuid else '${uidA}'::uuid end, case g when 1 then 'Give me your number <b>now</b>' else 'Please stop.' end, now() - interval '1 hour' + g * interval '1 minute' from public.reports r, generate_series(1, 2) g`);
  await sql(`update public.reports set shared_count = 2`);
  await sql(`insert into public.no_wali_declarations (user_id, category, reason) values ('${uidB}', 'unsafe', 'My family is not safe to involve.')`);

  // 1. nobody is an admin yet
  await nav(A, '#me');
  assert.equal(await A.page.getByRole('button', { name: /^Admin/ }).count(), 0, 'no Admin row for a normal account');
  await nav(A, '#admin', 1500);
  await waitFor(A, 'Only an admin can do this.');
  done.push('a normal account sees no Admin row, and the server refuses the Admin screen');

  // 2. the owner makes an admin in the SQL Editor; Me asks again when it opens
  assert.match(await sql(`select public.make_admin('${idA}')`), /is an admin/);
  await nav(A, '#me', 1600);
  await A.page.getByRole('button', { name: /^Admin/ }).click(); await A.wait(1500);
  await waitFor(A, 'open reports');
  await waitFor(A, 'The server has run every setup step');
  // the console opens on its Overview (0.9.8, D-88): counts, and a graph per measure with a table behind it
  await waitFor(A, 'Reports made');
  assert.equal(await A.page.locator('.adm-chart svg[role="img"]').count(), 6, 'six weekly graphs');
  assert.ok((await A.page.locator('.adm-chart svg').first().getAttribute('aria-label')).includes('in 12 weeks'), 'each graph says what it shows');
  assert.equal(await A.page.locator('.adm-tab .adm-badge').count(), 1, 'Cases shows how many reports wait');
  await shot(A, 'admin-overview');
  await A.page.getByRole('tab', { name: /^Cases/ }).click(); await A.wait(1200);
  const report = A.page.locator('.adm-card').first();
  const rt = (await report.textContent()).replace(/\s+/g, ' ');
  assert.ok(rt.includes('Rude Stone') && rt.includes(idB) && rt.includes('<img src=x onerror=alert(1)> was rude'), 'names and notes are shown as text: ' + rt);
  assert.equal(await A.page.locator('.adm-card img').count(), 0, 'no markup from people is run');
  await shot(A, 'admin-reports');
  done.push('after make_admin the row appears; the report shows who and why, as text only');

  // 3. no-wali reasons, now under People
  await A.page.getByRole('tab', { name: 'People', exact: true }).click(); await A.wait(1500);
  await waitFor(A, 'My family is not safe to involve.');
  done.push('the admin reads the no-wali reason');

  // 3b. the case shows both IDs with their record; the admin warns the reported person (0.10.0, D-90)
  await A.page.getByRole('tab', { name: /^Cases/ }).click(); await A.wait(1200);
  const parties = A.page.locator('.adm-card').first().locator('.adm-party');
  assert.equal(await parties.count(), 2, 'a case has two sides');
  assert.equal((await parties.nth(0).locator('.adm-id').textContent()), idB, 'the reported person\'s ID');
  assert.equal((await parties.nth(1).locator('.adm-id').textContent()), idA, 'the reporter\'s ID');
  assert.match(await parties.nth(0).textContent(), /0 warnings · 0 suspensions · 1 reported about them/, 'and their record');
  await shot(A, 'admin-case');
  // the shared messages: read in a sheet, with each side named; the reading is logged
  await click(A, 'Read the 2 shared messages'); await A.wait(1200);
  const shared = await text(A, '.sheet');
  assert.ok(shared.includes('Give me your number <b>now</b>') && shared.includes(`Reported · ${idB}`) && shared.includes(`Reporter · ${idA}`), 'the shared messages, as text: ' + shared);
  assert.equal(await A.page.locator('.sheet b').count(), 0, 'no markup from people is run');
  await shot(A, 'admin-shared');
  await A.page.keyboard.press('Escape'); await A.page.locator('.sheet-wrap').last().click({ position: { x: 10, y: 10 } }).catch(() => {}); await A.wait(500);
  assert.equal(await sql(`select count(*) from public.admin_log where action = 'read_messages'`), '1', 'the reading is in the log');
  await parties.nth(0).getByRole('button', { name: 'Warn', exact: true }).click(); await A.wait(500);
  await A.page.getByLabel('The warning').fill('Please speak with respect. Another report will mean a suspension.');
  await shot(A, 'admin-warn');
  await click(A, 'Send the warning', A.page.locator('.sheet')); await A.wait(1600);
  assert.equal(await sql(`select count(*) from public.warnings where user_id = '${uidB}'`), '1', 'the warning is kept');
  await waitFor(A, 'Warnings in this case');
  assert.match(await parties.nth(0).textContent(), /1 warning · 0 suspensions/, 'the record counts it');
  // B's screen turns light yellow at once (the notification arrives while the app is open: D-92), and B says they understand
  await B.page.evaluate(() => window.dispatchEvent(new Event('app:push'))); await B.wait(2600);
  await B.page.locator('.takeover.tk-warn').waitFor({ timeout: 9000 });
  await waitFor(B, 'You got a warning');
  await waitFor(B, 'Please speak with respect.');
  assert.ok(!(await text(B, '.takeover')).includes(idA), 'the warning does not name the reporter');
  await shot(B, 'warning-received');
  await click(B, 'I understand'); await B.wait(1200);
  assert.equal(await B.page.locator('.takeover').count(), 0, 'the yellow screen goes');
  assert.equal(await sql(`select seen_at is not null from public.warnings where user_id = '${uidB}'`), 't', 'marked as read');
  done.push('a case shows both IDs and records; the admin warns, and the person reads it without learning who reported');

  // 4. suspend from the report, for some days (D-90)
  await parties.nth(0).getByRole('button', { name: 'Suspend', exact: true }).click(); await A.wait(500);
  await A.page.locator('.sheet').getByRole('radio', { name: '3 days' }).click();
  await A.page.getByLabel('Reason').fill('Rude in a report');
  await shot(A, 'admin-suspend');
  await A.page.getByRole('button', { name: 'Suspend for 3 days' }).click(); await A.wait(1600);
  assert.equal(await sql(`select banned_at is not null and not visible from public.profiles where id = '${uidB}'`), 't', 'suspended and out of Explore');
  assert.equal(await sql(`select banned_until is null from auth.users where id = '${uidB}'`), 't', 'sign-in stays open (D-92)');
  await waitFor(A, 'suspended until');
  done.push('the admin suspends for 3 days; the person is out of Explore');

  // 5. B's screen turns red, with the countdown; learning stays open, Explore is closed (D-92)
  await B.page.evaluate(() => window.dispatchEvent(new Event('app:push'))); await B.wait(2600);
  await B.page.locator('.takeover.tk-ban').waitFor({ timeout: 9000 });
  await waitFor(B, 'Your account is suspended');
  assert.equal(await B.page.locator('.tk-count .tk-tile').count(), 4, 'a countdown: days, hours, minutes, seconds');
  assert.equal(await B.page.locator('.tk-count [data-k="d"]').textContent(), '2', '2 whole days and some hours left');
  assert.ok(!(await text(B, '.takeover')).includes('Rude in a report'), 'the admin\'s reason is not shown');
  await shot(B, 'suspended-received');
  await click(B, 'Continue to learning'); await B.wait(1400);
  assert.equal(await B.page.evaluate(() => location.hash), '#journey', 'back to the path');
  await nav(B, '#explore', 1400);
  await waitFor(B, 'Explore is closed for now');
  await shot(B, 'suspended-explore');
  await B.page.evaluate(async (id) => { const { signIn } = await import('/js/server.js'); try { await signIn(id, 'correct horse 42'); window.__r = 'signed in'; } catch (e) { window.__r = e.message; } }, idB);
  assert.equal(await B.page.evaluate(() => window.__r), 'signed in', 'a suspended person can still sign in');
  done.push('the suspended person sees the red screen with a countdown, keeps learning, finds Explore closed, and can still sign in');

  // 6. deal with the report
  await nav(A, '#admin', 1500);
  await A.page.locator('.adm-card').first().getByRole('button', { name: 'Mark as dealt with' }).click(); await A.wait(500);
  await A.page.getByLabel('What you did').fill('Suspended.');
  await A.page.locator('.sheet').getByRole('button', { name: 'Mark as dealt with' }).click(); await A.wait(1500);
  await waitFor(A, 'No open reports');
  done.push('the report is dealt with and leaves the open list');

  // 7. lift the suspension from People
  await A.page.getByRole('tab', { name: 'People', exact: true }).click(); await A.wait(1200);
  await A.wait(800); await shot(A, 'admin-people');
  await waitFor(A, 'Rude in a report');
  await waitFor(A, 'then they can sign in again by themselves');    // D-90: a suspension for some days is never deleted
  await A.page.getByRole('button', { name: 'Lift the suspension', exact: true }).first().click(); await A.wait(500);
  await click(A, 'Lift it'); await A.wait(1500);
  await waitFor(A, 'Nobody is suspended.');
  assert.equal(await sql(`select banned_until is null from auth.users where id = '${uidB}'`), 't');
  await A.page.getByLabel('Sign-in ID').fill(idB.toLowerCase()); await click(A, 'Look up'); await A.wait(1200);
  await waitFor(A, '1 warning · 1 suspension · 1 reported about them');
  await waitFor(A, '1 message from Sukoon');
  done.push('the suspension is lifted; a person can be looked up by ID');

  // 7b. make B an admin from the app (D-77, 0.9.6)
  await click(A, 'Make admin'); await A.wait(500);
  await A.page.locator('.sheet').last().getByRole('button', { name: 'Make admin', exact: true }).click(); await A.wait(1500);
  assert.equal(await sql(`select count(*) from public.admins where user_id = '${uidB}'`), '1', 'B is an admin');
  await sql(`select public.remove_admin('${idB}')`);
  done.push('an admin makes another person an admin by sign-in ID');

  // 7c. the Admins tab lists the admins and adds one by ID (0.9.8)
  await A.page.getByRole('tab', { name: 'Admins', exact: true }).click(); await A.wait(1200);
  await waitFor(A, idA);
  await A.page.getByLabel('Sign-in ID of the new admin').fill(idB); await click(A, 'Make admin'); await A.wait(500);
  await A.page.locator('.sheet').last().getByRole('button', { name: 'Make admin', exact: true }).click(); await A.wait(1500);
  await waitFor(A, idB);
  assert.equal(await sql(`select role from public.admins where user_id = '${uidB}'`), 'viewer', 'B is an admin again, from the Admins tab, as a viewer (D-89)');
  // the owner makes B a dependent moderator (0.9.9, D-89)
  await A.page.getByLabel(`Role of ${idB}`).selectOption('dependent'); await A.wait(500);
  await click(A, 'Change the role'); await A.wait(1500);
  assert.equal(await sql(`select role from public.admins where user_id = '${uidB}'`), 'dependent', 'the owner changes the role from the app');
  assert.equal(await A.page.locator('.adm-card', { hasText: idB }).locator('p.small > b').textContent(), 'Dependent moderator', 'the card shows the new role');
  await shot(A, 'admin-admins');
  done.push('the Admins tab lists the admins with roles, adds one by sign-in ID, and the owner changes a role');

  // 7d. B proposes; A approves in the Approvals tab, and it happens in A's name with B named as proposer
  await sql(`select set_config('request.jwt.claim.sub', '${uidB}', false); select public.admin_propose('invite', null, '{"uses": 2, "note": "cousins"}', 'Two cousins of a tester')`);
  await A.page.getByRole('tab', { name: /^Overview/ }).click(); await A.wait(400);
  await A.page.getByRole('button', { name: 'Refresh', exact: true }).click(); await A.wait(1800);
  assert.equal((await text(A, '.adm-tab .adm-badge')).includes('1'), true, 'Approvals shows one waiting');
  await A.page.getByRole('tab', { name: /^Approvals/ }).click(); await A.wait(1200);
  await waitFor(A, 'Two cousins of a tester');
  await shot(A, 'admin-approvals');
  await click(A, 'Approve'); await A.wait(500);
  await click(A, 'Approve, and do it now', A.page.locator('.sheet')); await A.wait(1600);
  assert.equal(await sql(`select count(*) from public.invites where uses_left = 2 and note = 'cousins'`), '1', 'the approved code exists');
  assert.equal(await sql(`select count(*) from public.admin_log where action = 'approve' and proposed_by = '${uidB}'`), '1', 'the log names who proposed it');
  await waitFor(A, 'Nothing waits for approval.');
  await sql(`select public.remove_admin('${idB}')`);
  done.push('a dependent moderator proposes; the owner approves, and it happens with both names in the log');

  // 8. the log
  await A.page.getByRole('tab', { name: 'Log', exact: true }).click(); await A.wait(1200);
  const log = await text(A, '.adm-body');
  assert.ok(log.indexOf('Made an admin:') < log.indexOf('Lifted the suspension') && log.indexOf('Lifted the suspension') < log.indexOf('Dealt with a report') && log.indexOf('Dealt with a report') < log.indexOf('Suspended Rude'), 'the log, newest first: ' + log);
  await shot(A, 'admin-log');
  // on a computer the tabs become a side bar and the console uses the whole window (0.9.8)
  await A.page.setViewportSize({ width: 1280, height: 800 });
  await A.page.getByRole('tab', { name: 'Overview', exact: true }).click(); await A.wait(1500);
  const side = await A.page.locator('.adm-nav').boundingBox(), main = await A.page.locator('.adm-main').boundingBox();
  assert.ok(side && main && side.x + side.width <= main.x + 1 && main.width > 800, 'a side bar beside a wide main area');
  await shot(A, 'admin-desktop');
  await A.page.setViewportSize({ width: 390, height: 844 });
  done.push('the log lists every action, newest first');

  // 9. removed as admin: the row goes
  await sql(`select public.remove_admin('${idA}')`);
  await nav(A, '#me', 1600);
  assert.equal(await A.page.getByRole('button', { name: /^Admin/ }).count(), 0, 'the row goes when the admin is removed');
  done.push('a removed admin loses the row');

  assert.deepEqual(errors, []);
  console.log('PASS (admin):\n - ' + done.join('\n - '));
} finally {
  await browser.close(); await new Promise((r) => web.close(r));
}
