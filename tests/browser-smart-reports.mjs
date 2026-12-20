// Smart reports, end to end (0.11.0, D-96): the real app in three browsers against the stand-in for Supabase
// (supabase-shim.mjs) running supabase/01 to 23 on a local PostgreSQL, so the real database rules decide.
//
//   PGHOST=/tmp PGPORT=55432 PGUSER=postgres supabase/tests/harness.sh sukoon_e2e
//   PGHOST=/tmp PGPORT=55432 PGUSER=postgres node tests/browser-smart-reports.mjs
//
// Walks: B reports C's answer of the first light and C's picture -> the admin reads the answer, sees the picture and
// removes it -> the admin warns C -> C reads it and gives his side with a tagged message -> the admin withdraws the
// warning -> C reads the answer -> C is suspended, gives his side from the red screen, and the admin lifts it.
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

// a small JPEG face, made once with Pillow, so the screenshots show a picture
const JPG = 'data:image/jpeg;base64,' + Buffer.from(await (async () => {
  const { execFileSync } = await import('node:child_process');
  try {
    return execFileSync('python3', ['-c', "from PIL import Image, ImageDraw; import io,sys\nim=Image.new('RGB',(160,160),'#7a9cc6'); d=ImageDraw.Draw(im); d.ellipse((50,30,110,90),fill='#f1d3b3'); d.rectangle((35,95,125,160),fill='#34506e')\nb=io.BytesIO(); im.save(b,'JPEG',quality=70); sys.stdout.buffer.write(b.getvalue())"]);
  } catch { return Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQH/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACv/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AfwD/2Q==', 'base64'); }
})()).toString('base64');
const asUser = (uid, q) => sql(`select set_config('request.jwt.claim.sub', '${uid}', false); ${q}`);
const pull = async (ph) => { await ph.page.evaluate(async () => { const L = await import('/js/live.js'); await L.refresh({ force: true }); }); await ph.wait(400); };
const push = async (ph) => { await ph.page.evaluate(() => window.dispatchEvent(new Event('app:push'))); await ph.wait(2600); };

try {
  await sql('select 1');
  const A = await phone('Admin'), B = await phone('B'), C = await phone('C');
  await Promise.all([seeker(A, 'woman'), seeker(B, 'woman'), seeker(C, 'man')]);
  const idA = await mine(A, (S) => S.account.id);
  const uidA = await mine(A, (S) => S.session.uid), uidB = await mine(B, (S) => S.session.uid), uidC = await mine(C, (S) => S.session.uid);
  await sql(`update public.profiles set handle = 'Sana' where id = '${uidB}'; update public.profiles set handle = 'Kamran' where id = '${uidC}'`);
  await sql(`select public.make_admin('${idA}')`);
  // an introduction between B and C: all seven lights sealed by both (photos are shared only after them, D-102), both photos shown
  const pid = (await sql(`insert into public.paths (a_id, b_id) values ('${uidB}', '${uidC}') returning id`)).trim().split('\n')[0].trim();
  await sql(`insert into public.light_answers (path_id, author_id, light, body) values ('${pid}', '${uidB}', 'niyyah', 'To build a calm, honest home.'), ('${pid}', '${uidC}', 'niyyah', 'Send me your number <b>now</b>, we can talk there.')`);
  await sql(`insert into public.light_answers (path_id, author_id, light, body) select '${pid}', u, l, 'An answer about ' || l from unnest(array['${uidB}'::uuid, '${uidC}'::uuid]) u, unnest(array['aaina','guftagu','sulh','ghar','deen','ufuq']) l`);
  await sql(`insert into public.photos (user_id, data) values ('${uidB}', '${JPG}'), ('${uidC}', '${JPG}')`);
  await sql(`insert into public.photo_reveals (path_id, user_id) values ('${pid}', '${uidB}'), ('${pid}', '${uidC}')`);

  // ── 1. B reports C's answer: it asks for more than the question ──
  await pull(B);
  await nav(B, `#mutual-u-${uidC}`, 2200);
  await waitFor(B, 'Seven lights, together');
  const lit = B.page.locator('details.tg-row.lit').first();
  if (!(await lit.getAttribute('open'))) { await lit.locator('summary').click(); await B.wait(500); }
  await waitFor(B, 'Send me your number <b>now</b>, we can talk there.');
  await lit.getByRole('button', { name: 'Report this answer' }).click(); await B.wait(600);
  await B.page.locator('.sheet').getByText('Asked for more than the question').click();
  await B.page.locator('.sheet').getByLabel('Note').fill('He wants my number before the first light.');
  await shot(B, 'report-answer');
  await click(B, 'Send the report', B.page.locator('.sheet')); await B.wait(1600);
  assert.equal(await sql(`select subject || '/' || light || '/' || category from public.reports where reporter_id = '${uidB}'`), 'answer/niyyah/beyond_question');
  assert.equal(await sql(`select evidence from public.reports where subject = 'answer'`), 'Send me your number <b>now</b>, we can talk there.', 'the answer is copied');
  assert.equal(await sql(`select status from public.paths where id = '${pid}'`), 'open', 'reporting alone does not end the introduction');
  done.push('on the shared path, an answer that asks for more than its question is reported, with a copy of it');

  // ── 2. B reports C's picture: it is not him ──
  const card = B.page.locator('.photo-reveal');
  await card.scrollIntoViewIfNeeded();
  await card.locator('img').waitFor({ timeout: 9000 });
  await card.locator('.pv-face').click(); await B.wait(600);
  await B.page.locator('.sheet').getByRole('button', { name: 'Report this picture' }).click(); await B.wait(600);
  await B.page.locator('.sheet').getByText('It is not this person').click();
  await shot(B, 'report-picture');
  await click(B, 'Report the picture', B.page.locator('.sheet')); await B.wait(1800);
  assert.equal(await card.locator('img').count(), 0, 'both faces are hidden at once');
  assert.equal(await sql(`select count(*) from public.photo_reveals where path_id = '${pid}' and user_id = '${uidB}'`), '0');
  assert.equal(await sql(`select count(*) from public.reports where subject = 'photo' and evidence = '${JPG}'`), '1', 'the picture is copied');
  done.push('a picture shown after both agreed is reported; both faces are hidden at once, and a copy goes with the report');

  // ── 3. the admin sees both cases, the answer and the picture, and removes the picture ──
  await nav(A, '#admin', 1600);
  await A.page.getByRole('tab', { name: /^Cases/ }).click(); await A.wait(1400);
  const photoCase = A.page.locator('.adm-card', { hasText: 'About a picture' });
  const answerCase = A.page.locator('.adm-card', { hasText: 'About an answer' });
  assert.match(await answerCase.textContent(), /Asked for more than the question/);
  assert.match(await answerCase.textContent(), /the question: Why do you want to marry, and why now\?/, 'the case shows the question');
  await answerCase.getByRole('button', { name: 'Read the answer' }).click(); await A.wait(1200);
  assert.ok((await text(A, '.sheet')).includes('Send me your number <b>now</b>, we can talk there.'), 'the answer, as text');
  assert.equal(await A.page.locator('.sheet b').count(), 0, 'no markup from people is run');
  await shot(A, 'admin-answer');
  await A.page.keyboard.press('Escape'); await A.page.locator('.sheet-wrap').last().click({ position: { x: 10, y: 10 } }).catch(() => {}); await A.wait(500);
  await photoCase.getByRole('button', { name: 'See the picture' }).click(); await A.wait(1200);
  await A.page.locator('.sheet img.adm-photo').waitFor({ timeout: 6000 });
  await waitFor(A, 'This picture is still on their account.');
  await shot(A, 'admin-picture');
  await click(A, 'Remove this picture', A.page.locator('.sheet')); await A.wait(700);
  await A.page.getByLabel('A line they will read').fill('A face of a film star is not allowed.');
  await click(A, 'Remove the picture', A.page.locator('.sheet').last()); await A.wait(1600);
  assert.equal(await sql(`select count(*) from public.photos where user_id = '${uidC}'`), '0', 'the picture is gone');
  assert.equal(await sql(`select count(*) from public.admin_log where action = 'read_messages'`), '2', 'both lookings are logged');
  done.push('the admin reads the copied answer and sees the picture (both logged), and removes the picture');

  // ── 4. the admin warns C; C reads the warning and the note, and gives his side with a tagged message ──
  const rid = await sql(`select id from public.reports where subject = 'answer'`);
  await asUser(uidA, `select public.admin_warn('${uidC}', 'Please keep to each question. Contact details come much later, through your walis.', '${rid}')`);
  await pull(C);
  // C's phone keeps an old conversation the server no longer has (erased after 30 days): it goes as "could not be checked"
  await mine(C, (S, save, a) => { const k = 'u-' + a.uidB; S.shared[k] = { ...(S.shared[k] || {}), pathId: a.pid, lchat: [{ id: 987654, text: 'Assalamu alaikum. I only asked how we could talk with our families.', mine: true, at: Date.now() - 86400000 }] }; save(); }, { uidB, pid });
  await push(C);
  await C.page.locator('.takeover.tk-warn').waitFor({ timeout: 9000 });
  await waitFor(C, 'You got a warning');
  await waitFor(C, 'Your photo was removed');
  const tk = await text(C, '.takeover');
  assert.ok(!tk.includes('Sana') && !tk.includes(idA), 'it names neither the reporter nor the admin');
  assert.equal(await C.page.locator('.takeover').getByRole('button', { name: 'Give my side' }).count(), 1, 'only the warning takes a side, not the note');
  await shot(C, 'warning-with-side');
  await C.page.locator('.takeover').getByRole('button', { name: 'Give my side' }).click(); await C.wait(1600);
  await C.page.locator('.sheet').getByLabel('Your side').fill('I did not ask for her number to talk alone. I meant for our families to talk.');
  await C.page.locator('.sheet .rp-msg').first().click(); await C.wait(300);
  await waitFor(C, '1 message tagged');
  await shot(C, 'your-side');
  await click(C, 'Send my side', C.page.locator('.sheet')); await C.wait(1600);
  assert.equal(await sql(`select count(*) from public.appeals where user_id = '${uidC}'`), '1', 'the side is kept');
  assert.equal(await sql(`select proven from public.appeal_messages`), 'f', 'the old message could not be checked');
  done.push('the warned person reads the warning and the note, and gives his side with a tagged message');

  // ── 5. the admin reads the side and withdraws the warning; C reads the answer ──
  await nav(A, '#admin', 1600);
  await A.page.getByRole('tab', { name: /^Cases/ }).click(); await A.wait(1400);
  await waitFor(A, 'Sides waiting for an answer');
  const sideCard = A.page.locator('.adm-side').first();
  assert.match(await sideCard.textContent(), /I meant for our families to talk/);
  await sideCard.getByRole('button', { name: 'Read the 1 tagged message' }).click(); await A.wait(1200);
  await waitFor(A, 'could not be checked');
  await shot(A, 'admin-tagged');
  await A.page.keyboard.press('Escape'); await A.page.locator('.sheet-wrap').last().click({ position: { x: 10, y: 10 } }).catch(() => {}); await A.wait(500);
  await shot(A, 'admin-side');
  await sideCard.getByRole('button', { name: 'Withdraw the warning' }).click(); await A.wait(600);
  await A.page.getByLabel('A line they will read').fill('Thank you for explaining.');
  await click(A, 'Send the answer', A.page.locator('.sheet')); await A.wait(1600);
  assert.equal(await sql(`select withdrawn_at is not null from public.warnings where kind = 'warning' and user_id = '${uidC}'`), 't');
  await push(C);
  await C.page.locator('.takeover.tk-warn').waitFor({ timeout: 9000 });
  await waitFor(C, 'The warning is withdrawn, and no longer counts. Thank you for explaining.');
  await shot(C, 'side-answered');
  await click(C, 'Thank you'); await C.wait(1000);
  await nav(C, '#me', 1200);
  await C.page.getByRole('button', { name: /^Messages from Sukoon/ }).click(); await C.wait(1500);
  await waitFor(C, 'Warning, withdrawn');
  await shot(C, 'messages-from-sukoon');
  await C.page.keyboard.press('Escape'); await C.page.locator('.sheet-wrap').last().click({ position: { x: 10, y: 10 } }).catch(() => {}); await C.wait(500);
  done.push('the admin reads the side and the tagged message, withdraws the warning, and the person reads the answer; Me lists it');

  // ── 6. a suspension: C gives his side from the red screen; the admin lifts it ──
  await asUser(uidA, `select public.admin_suspend('${uidC}', 'Second report', 7)`);
  await push(C);
  await C.page.locator('.takeover.tk-ban').waitFor({ timeout: 9000 });
  await shot(C, 'suspended-with-side');
  await C.page.locator('.takeover').getByRole('button', { name: 'Give my side' }).click(); await C.wait(1600);
  await C.page.locator('.sheet').getByLabel('Your side').fill('This report came from the same misunderstanding.');
  await click(C, 'Send my side', C.page.locator('.sheet')); await C.wait(1600);
  assert.equal(await sql(`select count(*) from public.appeals where user_id = '${uidC}' and suspension_at is not null`), '1');
  await nav(A, '#admin', 1600);
  await A.page.getByRole('tab', { name: /^Cases/ }).click(); await A.wait(1400);
  await A.page.locator('.adm-side').first().getByRole('button', { name: 'Lift the suspension' }).click(); await A.wait(600);
  await click(A, 'Send the answer', A.page.locator('.sheet')); await A.wait(1600);
  assert.equal(await sql(`select banned_at is null from public.profiles where id = '${uidC}'`), 't', 'the suspension is lifted');
  done.push('a suspended person gives his side from the red screen; the admin lifts the suspension from it');

  assert.deepEqual(errors, []);
  console.log('PASS (smart reports):\n - ' + done.join('\n - '));
} finally {
  await browser.close(); await new Promise((r) => web.close(r));
}
