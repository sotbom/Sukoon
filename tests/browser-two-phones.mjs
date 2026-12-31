// Two real people, end to end (0.7): the real app in two browsers, talking to a stand-in for Supabase that runs the
// app's real calls against a local PostgreSQL holding supabase/01 to 04 (see supabase-shim.mjs), so the real
// row-level security and database rules decide. Needs a running local PostgreSQL:
//
//   PGHOST=/tmp PGPORT=55432 PGUSER=postgres supabase/tests/harness.sh sukoon_e2e
//   PGHOST=/tmp PGPORT=55432 PGUSER=postgres PLAYWRIGHT_MODULE=… BROWSER_EXECUTABLE=… node tests/browser-two-phones.mjs
//
// Walks: both people appear in Explore (a choice) -> they see each other -> interest stays secret until mutual ->
// the seven lights are written, sealed and opened together -> "take it further" -> one wali approves, the other
// person goes on without one -> both ready -> the real conversation (0.8): opened, exclusive mode, messages both
// ways, a topic marked -> a report and a block, and the other is told only that it has come to rest.
// Also: another person's words are never run as markup; the app never shows fictional people to an account.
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
await sql('update public.chat_settings set sealed_only = true');   // private chat (0.9.7, D-87): as on the real server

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
// what each person has chosen to put on their card
const seedCard = (extra) => (S, save, x) => {
  Object.assign(S.profile, { age: '25–29', region: 'Lahore', stage: x.stage, about: x.about, hopes: x.hopes });
  for (const k of ['stage', 'about', 'hopes']) S.share['profile:' + k] = true;
  Object.assign(S.answers, x.answers);
  for (const k of Object.keys(x.answers)) S.share[k] = true;
  S.demo.unlockAll = true;
  save();
};
async function giveCard(ph, x) {
  await mine(ph, seedCard(), x);
  await ph.page.evaluate(async () => { const { pushProfile } = await import('/js/server.js'); await pushProfile('seeker'); });
}

try {
  await sql("select 1");
  const A = await phone('A'), B = await phone('B'), WA = await phone('A’s wali');
  await Promise.all([seeker(A, 'woman'), seeker(B, 'man')]);
  const hA = await mine(A, (S) => S.profile.handle), hB = await mine(B, (S) => S.profile.handle);
  assert.notEqual(hA, hB);
  // A's card carries markup on purpose: another person's words must only ever be shown as words
  const EVIL = '<img src=x onerror="window.__pwned=1"> and <b>bold</b>';
  await giveCard(A, { stage: 'A teacher', about: 'I enjoy quiet mornings. ' + EVIL, hopes: 'A calm home.', answers: { living: 'near', children: 'later', pace: 30, family_role: 'lead' } });
  await giveCard(B, { stage: 'An engineer', about: 'I like long walks and plain talk.', hopes: 'A kind, honest home.', answers: { living: 'near', children: 'soon', pace: 80, family_role: 'lead' } });
  assert.equal(await sql("select count(*) from public.profiles where role = 'seeker'"), '2', 'both accounts exist on the server');
  assert.equal(await sql("select count(*) from public.profiles where visible"), '0', 'nobody is visible until they choose');

  // ── 1. Explore with an account: no fictional people, and nobody is visible until they choose ──
  await nav(A, '#explore');
  assert.ok((await text(A, '.explore')).includes('Meet real people'), 'an account is first asked whether to appear');
  assert.equal(await A.page.locator('.pc').count(), 0);
  assert.ok(!(await text(A, '.explore')).includes('Fictional samples'), 'no made-up people are shown to an account');
  await shot(A, '20-explore-meet-real-people');
  done.push('an account sees no fictional people, and starts out invisible');

  // ── 2. Appearing is a deliberate choice: three statements, then a button ──
  await click(A, 'Appear in Explore'); await A.wait(500);
  const appear = A.page.locator('.sheet').getByRole('button', { name: 'Appear in Explore', exact: true });
  assert.equal(await appear.isDisabled(), true, 'the button stays off until all three statements are agreed to');
  const boxes = A.page.locator('.sheet .pledge input');
  assert.equal(await boxes.count(), 3);
  await shot(A, '21-appear-sheet');
  await boxes.nth(0).check(); await boxes.nth(1).check();
  assert.equal(await appear.isDisabled(), true, 'two of three is not enough');
  await boxes.nth(2).check();
  await appear.click(); await A.wait(1500);
  assert.equal(await sql(`select visible from public.profiles where handle = '${hA}'`), 't', 'now A is visible on the server');
  assert.ok((await sql(`select card::text from public.profiles where handle = '${hA}'`)).includes('quiet mornings'), 'and the card was sent first');
  assert.ok((await text(A, '.explore')).includes('There is no one new to meet right now'), 'nobody else is visible yet');
  done.push('appearing is a deliberate, recorded choice');

  // ── 3. B appears and sees A; A looks again and sees B ──
  await nav(B, '#explore');
  await click(B, 'Appear in Explore'); await B.wait(500);
  await B.page.locator('.sheet .pledge input').nth(0).check(); await B.page.locator('.sheet .pledge input').nth(1).check(); await B.page.locator('.sheet .pledge input').nth(2).check();
  await B.page.locator('.sheet').getByRole('button', { name: 'Appear in Explore', exact: true }).click(); await B.wait(1800);
  assert.equal(await B.page.locator('.pc').count(), 1, 'B sees one person: A');
  const cardA = await text(B, '.pc');
  assert.ok(cardA.includes(hA) && cardA.includes('quiet mornings'), 'with the words A chose to share');
  assert.equal(await B.page.evaluate(() => window.__pwned), undefined, 'markup in A’s card is not run on B’s phone');
  assert.equal(await B.page.locator('.pc img, .pc-about b').count(), 0, 'and does not appear as an image or bold text in the list');
  assert.ok(cardA.includes('<img src=x'), 'it is shown as plain text instead');
  await shot(B, '22-explore-people-here');
  await clickIf(A, 'Look again');
  assert.equal(await A.page.locator('.pc').count(), 1, 'A now sees B');
  assert.ok((await text(A, '.pc')).includes(hB));
  done.push('two visible people see each other, and another person’s markup is shown as plain text');

  // ── 4. The person screen: their card, and a comparison from real answers ──
  await B.page.locator('.pc').click(); await B.wait(900);
  const personB = await text(B);
  assert.ok(personB.includes('In their words') && personB.includes('A calm home.'), 'B reads A’s card');
  assert.equal(await B.page.evaluate(() => window.__pwned), undefined);
  assert.equal(await B.page.locator('.person img').count(), 0, 'no injected image on the person screen either');
  assert.ok(personB.includes('Where your answers meet') && personB.includes('Worth talking about early'), 'their answers are set against B’s own');
  await shot(B, '23-person-real');
  done.push('the person screen shows the card and compares real answers');

  // ── 5. Interest is private until it is mutual ──
  await nav(A, '#explore');
  await A.page.locator('.pc').click(); await A.wait(800);
  await click(A, 'Express interest'); await A.wait(1500);
  assert.equal(await sql('select count(*) from public.interests'), '1');
  assert.equal(await sql('select count(*) from public.paths'), '0', 'one-sided interest opens nothing');
  await nav(A, '#explore');
  assert.ok((await text(A, '.explore')).includes('Interest you have sent'), 'A sees her own interest');
  await nav(B, '#explore');
  await B.page.locator('.pc.pc-glow').waitFor({ timeout: 9000 });
  const bView = await text(B, '.explore');
  assert.ok(!bView.includes('Mutual interest'), 'nothing is mutual yet');
  assert.equal(await B.page.locator('.pc.pc-glow').count(), 1, 'A glows for B until B answers (D-65)');
  assert.ok(bView.includes('Someone is interested in you') && bView.includes('Interested in you'), 'and B is told, inside the app');
  await shot(B, '23a-glowing-in-explore');
  await nav(A, '#explore');
  assert.equal(await A.page.locator('.pc-glow').count(), 0, 'A does not glow for herself');
  await nav(B, '#explore');
  await nav(B, '#notices', 2500);
  await waitFor(B, 'Someone is interested in you.', 9000);
  assert.ok(!(await text(B, '.notices')).includes(hA), 'the notice itself names nobody (D-54)');
  await shot(B, '23b-someone-is-interested');
  await nav(B, '#explore');
  done.push('interest opens nothing until it is mutual; the one who is interested glows in Explore until answered (D-65), and the notice names nobody');

  // ── 6. B is interested too: it is mutual, for both ──
  await B.page.locator('.pc').click(); await B.wait(700);
  await click(B, 'Answer their interest'); await B.wait(1800);   // the one who is interested in B is answered (D-102 wording)
  await waitFor(B, 'It is mutual');
  await shot(B, '24-it-is-mutual');
  assert.equal(await sql('select count(*) from public.paths'), '1', 'one path now exists');
  await click(B, 'Open your shared path', B.page.getByRole('dialog')); await B.wait(1200);
  assert.ok((await text(B)).includes('Seven lights, together'));
  await nav(A, '#me', 300); await nav(A, '#explore', 600);
  await waitFor(A, 'It is mutual', 9000);
  await click(A, 'Open your shared path', A.page.getByRole('dialog')); await A.wait(1200);
  assert.ok((await text(A)).includes('Seven lights, together') && (await text(A)).includes(`You and ${hB}`));
  const pathA = await A.page.evaluate(() => location.hash);
  const pathB = await B.page.evaluate(() => location.hash);
  assert.ok(pathA.startsWith('#mutual-u-') && pathB.startsWith('#mutual-u-'));
  done.push('mutual interest opens a path for both');

  // ── 7. The seven lights: sealed by one, hidden from the other until both are in ──
  const SECTIONS = ['niyyah', 'aaina', 'guftagu', 'sulh', 'ghar', 'deen', 'ufuq'];
  const write = async (ph, who, id) => {
    await ph.page.locator('.tg-row.now').getByRole('button', { name: 'Write my answer' }).click(); await ph.wait(400);
    await ph.page.locator('.sheet textarea').fill(`${who} answer for ${id}`);
    await click(ph, 'Seal my answer', ph.page.locator('.sheet')); await ph.wait(1500);
  };
  await write(A, 'Alif', 'niyyah');
  assert.ok((await text(A)).includes(`Waiting for ${hB} to seal theirs`), 'A: sealed, and waiting for B');
  await shot(A, '25-light-sealed-waiting');
  await nav(B, pathB);
  assert.ok((await text(B)).includes(`${hA} has written and sealed theirs`), 'B is told A has sealed, but not what');
  assert.ok(!(await text(B)).includes('Alif answer'), 'B cannot read A’s answer before sealing their own');
  await shot(B, '26-light-theirs-sealed');
  assert.ok(!JSON.stringify(await mine(B, (S) => S.shared)).includes('Alif answer'), 'nor is it stored on B’s phone');
  await write(B, 'Ba', 'niyyah');
  assert.ok((await text(B)).includes('Alif answer for niyyah') && (await text(B)).includes('Ba answer for niyyah'), 'B: now both are shown, side by side');
  await shot(B, '27-light-lit-together');
  await nav(A, pathA);
  assert.ok((await text(A)).includes('Ba answer for niyyah'), 'A is shown B’s answer too, once both are sealed');
  assert.equal(await sql('select count(*) from public.light_answers'), '2');
  done.push('a sealed answer stays hidden until the other has sealed theirs, then both open together');

  // ── 8. All seven. A finishes first and waits; then B; then both are at "take it further" ──
  for (const id of SECTIONS.slice(1)) await write(A, 'Alif', id);
  assert.ok((await text(A)).includes('All seven are written'), 'A has written all seven and waits');
  await shot(A, '28-all-seven-waiting');
  await nav(B, pathB);
  for (const id of SECTIONS.slice(1)) await write(B, 'Ba', id);
  await B.wait(500);
  assert.ok((await text(B)).includes('Take it further') || (await text(B)).includes('Yes, I would like to'), 'B reaches “take it further”');
  await nav(A, pathA);
  assert.ok((await text(A)).includes('Yes, I would like to'), 'and so does A, as soon as she looks');
  await shot(A, '29-take-it-further');
  assert.equal(await sql('select count(*) from public.light_answers'), '14');
  done.push('all seven lights, and “take it further” opens for both');

  // ── 9. Take it further: private until both say yes ──
  await click(A, 'Yes, I would like to'); await A.wait(1500);
  assert.ok((await text(A)).includes('not told your answer unless theirs is also yes'), 'A waits, knowing B is not told');
  await nav(B, pathB);
  assert.ok((await text(B)).includes('Yes, I would like to') && !/said yes|wants to take/i.test(await text(B)), 'B is told nothing about A’s answer');
  await click(B, 'Yes, I would like to'); await B.wait(1500);
  assert.ok((await text(B)).includes('Bring your wali in'), 'B said yes too: on to the wali');
  await nav(A, pathA);
  assert.ok((await text(A)).includes('Bring your wali in'), 'A sees the same');
  await shot(A, '30-bring-your-wali');
  done.push('“take it further” stays private until both say yes');

  // ── 10. B goes on without a wali: a reason, three pledges; A is told only THAT ──
  await click(B, 'I cannot involve a wali'); await B.wait(500);
  await B.page.locator('.sheet textarea').fill('My family is far away and would not understand this at all.');
  const pledges = B.page.locator('.sheet .pledge input'); for (let i = 0; i < await pledges.count(); i++) await pledges.nth(i).check();
  await click(B, 'I take this responsibility', B.page.locator('.sheet')); await B.wait(1800);
  assert.equal(await sql('select count(*) from public.no_wali_declarations'), '1', 'the reason is kept for the admin');
  assert.equal(await sql('select count(*) from public.path_waivers'), '1');
  assert.ok((await text(B)).includes('going on without a wali') || (await text(B)).includes('Waiting for'), 'B now waits for A’s wali');
  done.push('going on without a wali is declared to the server, with a reason only the admin and its writer can read');

  // ── 11. A brings her wali in: a real code, accepted on another phone, approved there ──
  await nav(A, pathA);
  await A.page.getByLabel('Wali’s name').fill('Abbu');
  await click(A, 'Create the invitation'); await A.wait(1500);
  const code = (await A.page.locator('.invite-code').innerText()).trim();
  assert.match(code, /^[A-Z2-9]{10}$/, 'A is shown an invitation code');
  await shot(A, '31-invitation-code');
  await walisPhone(WA);
  // 0.8.4: a wali phone whose server sign-in was lost is not stuck. (a) the wali screen offers to sign in again
  const dropSession = () => mine(WA, (S) => { S.session = null; return import('/js/store.js').then((m) => m.flushSave()); });
  await dropSession();
  await WA.page.evaluate(() => { location.hash = '#again'; }); await WA.wait(700);
  assert.ok((await text(WA, '.gate-wali')).includes('Sign in again'), 'the wali is offered to sign in again');
  await WA.page.getByLabel('Invitation code').fill(code); await click(WA, 'Open the invitation'); await WA.wait(400);
  assert.ok((await text(WA)).includes('Sign in again first'), 'the code waits for the sign-in, and says why');
  await WA.page.getByLabel('Password', { exact: true }).fill(PASSWORD); await click(WA, 'Sign in'); await WA.wait(1500);
  assert.ok(!(await text(WA, '.gate-wali')).includes('Sign in again'), 'signed in again from the wali screen');
  // (b) after a restart, the password that unlocks the phone also signs in again
  await dropSession();
  await WA.page.reload(); await WA.wait(900);
  await WA.page.getByLabel('Password', { exact: true }).fill(PASSWORD); await click(WA, 'Unlock'); await WA.wait(2500);
  assert.ok(await WA.page.evaluate(async () => (await import('/js/server.js')).signedIn()), 'unlocking signs in again');
  assert.ok(!(await text(WA, '.gate-wali')).includes('Sign in again'), 'and the wali screen is drawn signed in');
  done.push('a wali phone that lost its sign-in signs in again: on unlock, or from the wali screen (0.8.4)');
  await WA.page.getByLabel('Invitation code').fill(code); await click(WA, 'Open the invitation'); await WA.wait(2000);
  await click(A, 'Check now'); await A.wait(2000);
  assert.ok((await text(A)).includes('Abbu has joined'), 'A: the wali has joined');
  const ref = await sql('select ref from public.wali_requests');
  assert.equal(ref, (await sql('select id from public.paths')), 'the request is about this path');
  await clickIf(WA, 'Check for new requests'); await WA.wait(1500);
  // 0.8.7 (D-71): the request glows in the middle of the wali's screen, over everything else
  await WA.page.locator('.wl-spot:not([hidden]) .wl-glow').waitFor({ timeout: 8000 });
  await shot(WA, '31b-wali-spotlight-request');
  const waliSees = await text(WA, '.gate-wali');
  assert.ok(waliSees.includes('Your daughter asks your approval to talk with a potential spouse'), 'the wali is told by relation, not by name (D-53)');
  assert.ok(!waliSees.includes(hA) && !waliSees.includes(hB), 'neither chosen name reaches the wali');
  assert.equal(await sql("select count(*) from public.wali_requests where about <> 'a potential spouse'"), '0', 'no name is stored in the request');
  assert.ok(!waliSees.includes('answer for'), 'and cannot read the lights');
  await click(WA, 'I approve this conversation'); await WA.wait(1500);
  await click(A, 'Check now'); await A.wait(2000);
  assert.ok((await text(A)).includes('Abbu approved') || (await text(A)).includes('proceeding without a wali'), 'A: the wali’s answer moves the path on');
  done.push('A’s wali joins by code and approves, on their own phone');

  // ── 12. A is told THAT B has no wali, never why; then both are ready ──
  await nav(A, pathA);
  const told = await text(A);
  assert.ok(told.includes(`${hB} is proceeding without a wali`), 'A is told B has no wali');
  await shot(A, '32-told-no-wali');
  assert.ok(!told.includes('far away') && !told.includes('would not understand'), 'but not B’s reason');
  await click(A, 'I understand. Continue'); await A.wait(1500);
  assert.ok((await text(A)).includes('You are both ready'), 'A: both ready');
  assert.equal(await A.page.getByRole('button', { name: 'Open the conversation', exact: true }).count(), 1, 'and may open the real conversation');
  await shot(A, '33-both-ready');
  await nav(B, pathB);
  assert.ok((await text(B)).includes('You are both ready'), 'B: both ready, once A’s wali has approved');
  done.push('the other side is told that, never why; then both are ready, and nothing is simulated');

  // ── 13. The real conversation (0.8): opened by one, for both; exclusive mode; only the two can read it ──
  await click(A, 'Open the conversation'); await A.wait(500);
  await click(A, 'Open the conversation', A.page.locator('.sheet')); await A.wait(1800);
  assert.match(await A.page.evaluate(() => location.hash), /^#chat-u-/, 'A is in the conversation');
  assert.deepEqual([(await A.page.locator('.ch-top .gsay').textContent()).trim(), await B.page.locator('.mu-hero .gm').textContent()], ['(Man)', 'Woman'], 'a border in the conversation, the word on the shared path (D-119)');
  if (process.env.SCREENSHOTS_DIR) await A.page.screenshot({ path: process.env.SCREENSHOTS_DIR + '/gender-chat.png' });
  assert.equal(await sql('select count(*) from public.conversations where ended_at is null'), '1');
  assert.equal(await sql("select count(*) from public.profiles where role = 'seeker' and visible"), '0', 'exclusive mode: both are out of Explore');
  const hello = 'Assalamu alaikum. <b onmouseover="window.__pwned=1">Where</b> would you like to begin?';
  await A.page.getByLabel('Message', { exact: true }).fill(hello);
  await A.page.getByRole('button', { name: 'Send', exact: true }).click(); await A.wait(1500);
  assert.equal(await sql('select count(*) from public.messages where sealed'), '1', 'the message is on the server, locked');
  assert.equal(await sql("select count(*) from public.messages where body like '%alaikum%' or body like '%begin%'"), '0', 'the server cannot read it (D-87)');
  assert.equal(await sql("select count(*) from public.chat_keys k join public.profiles p on p.id = k.user_id where p.role = 'seeker'"), '2', 'both phones sent their public key, and only that');
  await shot(A, '35-chat-sent');
  await nav(B, pathB);
  assert.ok((await text(B)).includes('The conversation is open'), 'B is told the conversation is open');
  await click(B, 'Open the conversation'); await B.wait(2000);
  await waitFor(B, 'Where</b> would you like to begin?');
  assert.equal(await B.page.locator('.ch-msg b').count(), 0, 'another person’s markup arrives as plain text');
  await B.page.getByLabel('Message', { exact: true }).fill('Wa alaikum assalam. With niyyah, as the lights did.');
  await B.page.getByRole('button', { name: 'Send', exact: true }).click(); await B.wait(1200);
  await waitFor(A, 'With niyyah, as the lights did.', 12000);
  await shot(A, '36-chat-reply');
  done.push('the real conversation opens for both, takes them out of Explore, and messages arrive by themselves');
  // reply to one message, and delete for everyone (0.8.1, D-57)
  await A.page.locator('.ch-msg.them').last().click(); await A.wait(400);
  await click(A, 'Reply', A.page.locator('.sheet')); await A.wait(300);
  assert.ok((await text(A, '.ch-replybar')).includes(`Replying to ${hB}`), 'A sees what she is replying to');
  await A.page.getByLabel('Message', { exact: true }).fill('Then let us begin with niyyah.');
  await A.page.getByRole('button', { name: 'Send', exact: true }).click(); await A.wait(1500);
  assert.equal(await sql("select count(*) from public.messages r join public.messages o on o.id = r.reply_to where r.sealed and o.sealed and o.author_id <> r.author_id"), '1', 'the reply points to B’s message on the server');
  assert.equal(await sql("select count(*) from public.messages where body like '%niyyah%'"), '0', 'no words of the conversation are readable on the server');
  await waitFor(B, 'Then let us begin with niyyah.', 12000);
  assert.ok((await text(B, '.ch-msg.them:last-of-type .ch-quote')).includes('Wa alaikum assalam'), 'B sees the quoted message above the reply');
  await A.page.getByLabel('Message', { exact: true }).fill('Sent by mistake');
  await A.page.getByRole('button', { name: 'Send', exact: true }).click(); await A.wait(1500);
  await waitFor(B, 'Sent by mistake', 12000);
  await A.page.locator('.ch-msg.me').last().click(); await A.wait(400);
  await click(A, 'Delete for everyone', A.page.locator('.sheet')); await A.wait(400);
  await click(A, 'Delete for everyone', A.page.locator('.sheet')); await A.wait(1500);
  assert.equal(await sql("select count(*) from public.messages where deleted_at is not null and body = ''"), '1', 'the text is erased on the server');
  await waitFor(B, 'This message was deleted.', 12000);
  assert.ok(!(await text(B)).includes('Sent by mistake'), 'the deleted words are gone from B’s phone too');
  await B.page.locator('.ch-msg.them').first().click(); await B.wait(400);
  assert.equal(await B.page.getByRole('button', { name: 'Delete for everyone', exact: true }).count(), 0, 'B cannot delete A’s message');
  await B.page.locator('.sheet-wrap').click({ position: { x: 5, y: 5 } }); await B.wait(500);
  await shot(B, '36b-reply-and-deleted');
  done.push('a reply quotes the message it answers; a message deleted for everyone loses its text on both phones and on the server');
  await B.page.locator('.ch-pins .pin').first().click(); await B.wait(600);
  await B.page.locator('.sheet .talk-row input').check(); await B.wait(1500);
  assert.equal(await sql('select count(*) from public.topic_marks'), '1', 'a topic marked as talked through is kept on the server');
  await nav(A, '#explore');
  assert.ok((await text(A)).includes(`In conversation with ${hB}`), 'Explore tells A it is paused, and why');
  done.push('topics are marked on the server, and Explore says it is paused');
  // ── 13a. The messenger tab (0.8.8, D-73): Explore's place becomes the conversation, with the unread count ──
  assert.equal(await A.page.locator('#tabs .tab-chat').count(), 1, 'in a conversation, the Explore tab is the conversation');
  await B.page.getByLabel('Message', { exact: true }).fill('One more thought on niyyah.');
  await B.page.getByRole('button', { name: 'Send', exact: true }).click(); await B.wait(1200);
  await A.page.evaluate(async () => { const L = await import('/js/live.js'); const { personById } = await import('/js/content/people.js'); await L.pullChat(personById(L.openChatId())); });
  await nav(A, '#me');
  assert.equal((await text(A, '#tabs .tab-count')).trim(), '1', 'the tab shows one unread message');
  assert.ok((await text(A)).includes('Explore is paused'), 'Me says Explore is paused');
  assert.equal(await A.page.getByRole('checkbox', { name: 'Visible in Explore' }).count(), 0, 'and offers no switch to appear in Explore during a conversation');
  await shot(A, '36a-messenger-tab');
  await A.page.locator('#tabs .tab-chat').click(); await A.wait(1500);
  assert.match(await A.page.evaluate(() => location.hash), /^#chat-u-/, 'one tap opens the conversation');
  await waitFor(A, 'One more thought on niyyah.');
  await nav(A, '#me');
  assert.equal(await A.page.locator('#tabs .tab-count').count(), 0, 'once read, the count is gone');
  const refused = await A.page.evaluate(async () => { try { await (await import('/js/server.js')).setVisible(true); return false; } catch { return true; } });
  assert.ok(refused, 'the server refuses to put A back in Explore during the conversation');
  shim.calls.filter((c) => c.status >= 400 && c.path === '/rest/v1/profiles' && /visible/.test(JSON.stringify(c.body))).forEach((c) => { c.expected = true; });
  done.push('in a conversation the Explore tab becomes the conversation with an unread count, one tap opens it, and Explore cannot be switched on (D-73)');

  // ── 13b. "Take this forward to our families?" (0.8.1, D-58): private until both say yes; then the wali is told ──
  await sql(`insert into public.topic_marks (path_id, user_id, topic)
               select c.path_id, u.id, t from public.conversations c join public.paths p on p.id = c.path_id
               cross join lateral (values (p.a_id), (p.b_id)) u(id)
               cross join unnest(array['niyyah','aaina','guftagu','sulh','ghar','deen','ufuq']) t
              where c.ended_at is null on conflict do nothing`);
  const chatA = pathA.replace('#mutual-', '#chat-'), chatB = pathB.replace('#mutual-', '#chat-');
  await nav(A, chatA, 2500);
  await waitFor(A, 'You have talked through all seven lights.', 12000);
  await click(A, 'See the question'); await A.wait(800);
  assert.ok((await text(A)).includes('take this forward to your families'), 'A is asked the families question');
  await click(A, 'Yes, I do'); await A.wait(1500);
  await waitFor(A, 'You said yes to taking this to your families.');
  await nav(B, chatB, 2500);
  await waitFor(B, 'You have talked through all seven lights.', 12000);
  assert.ok(!(await text(B, '.ch-family')).includes('said yes'), 'B is not told A’s answer');
  await clickIf(WA, 'Check for new requests');
  assert.ok(!(await text(WA, '.gate-wali')).includes('take this forward'), 'the wali is told nothing yet');
  await click(B, 'See the question'); await B.wait(800);
  await click(B, 'Yes, I do'); await B.wait(1500);
  await waitFor(B, 'You both wish to take this forward to your families.');
  await waitFor(A, 'You both wish to take this forward to your families.', 12000);
  assert.equal(await sql('select count(*) from public.conversations where families_at is not null'), '1');
  await clickIf(WA, 'Check for new requests');
  const waliNews = await text(WA, '.gate-wali');
  assert.ok(waliNews.includes('Your daughter and a potential spouse both wish to take this forward to the families'), 'A’s wali is told, by relation only');
  assert.ok(!waliNews.includes(hA) && !waliNews.includes(hB), 'still no names for the wali');
  assert.ok(await WA.page.locator('.wl-spot:not([hidden])').count(), 'the families news glows in the middle of the screen (D-71)');
  await shot(WA, '36c-wali-families');
  await click(WA, 'I will speak with them'); await WA.wait(500);
  assert.equal(await WA.page.locator('.wl-spot:not([hidden])').count(), 0, 'acknowledged: the light settles');
  done.push('“take this forward to our families?” stays private until both say yes; then the wali is told, without names');

  // ── 13c. A copy for A's own wali (0.8.1, D-59): only when she shares it; no names; deleted lines stay hidden ──
  assert.ok(!(await text(WA, '.gate-wali')).includes('copy'), 'the wali is not told a copy is possible');
  await A.page.getByRole('button', { name: 'Share with my wali, end, report or block', exact: true }).click(); await A.wait(500);
  await click(A, 'Share a copy with my wali', A.page.locator('.sheet')); await A.wait(500);
  await click(A, 'Share a copy', A.page.locator('.sheet')); await A.wait(1500);
  assert.equal(await sql('select count(*) from public.sealed_copies'), '1', 'the copy is on the server, locked for the wali');
  assert.equal(await sql("select count(*) from public.sealed_copies where box like '%niyyah%'"), '0', 'and the server cannot read it');
  await clickIf(WA, 'Check for new requests');
  assert.ok((await text(WA, '.gate-wali')).includes('Your daughter shared a copy of a conversation with you.'));
  await WA.page.locator('.wl-tabs').getByRole('button', { name: /^Notices/ }).click(); await WA.wait(500);
  await shot(WA, '36e-wali-notices');
  await click(WA, 'Read the copy'); await WA.wait(600);
  const copy = await text(WA, '.sheet');
  assert.ok(copy.includes('Then let us begin with niyyah.') && copy.includes('A potential spouse') && copy.includes('Your daughter'), 'the wali reads the lines, by role');
  assert.ok(!copy.includes(hA) && !copy.includes(hB), 'no names in the copy');
  assert.ok(!copy.includes('Sent by mistake'), 'a message deleted for everyone is not in the copy');
  await shot(WA, '36d-wali-copy');
  await WA.page.locator('.sheet-wrap').click({ position: { x: 5, y: 5 } }); await WA.wait(400);
  done.push('a person may share a copy with their own wali; it has no names and leaves out deleted messages');

  // ── 13c-2. The wali changes the password (0.8.7, D-72): the server, the phone and the saved copy together ──
  await WA.page.locator('.wl-tabs').getByRole('button', { name: /^Settings/ }).click(); await WA.wait(500);
  await shot(WA, '36f-wali-settings');
  await WA.page.getByRole('button', { name: /^Change password/ }).click(); await WA.wait(500);
  await WA.page.getByLabel('Current password', { exact: true }).fill(PASSWORD);
  await WA.page.getByLabel('New password', { exact: true }).fill(PASSWORD + '-new'); await WA.page.getByLabel('Repeat new password').fill(PASSWORD + '-new');
  await click(WA, 'Change password', WA.page.locator('.sheet')); await WA.wait(1500);
  await WA.page.reload(); await WA.wait(900);
  await WA.page.getByLabel('Password', { exact: true }).fill(PASSWORD); await click(WA, 'Unlock'); await WA.wait(1200);
  assert.ok((await text(WA)).includes('That password does not open this app.'), 'the old password no longer opens the wali phone');
  await WA.page.getByLabel('Password', { exact: true }).fill(PASSWORD + '-new'); await click(WA, 'Unlock'); await WA.wait(2000);
  await WA.page.locator('.gate-wali').waitFor({ timeout: 8000 });
  const signsWith = (pw) => WA.page.evaluate(async (p) => { const s = await import('/js/server.js'); const { S } = await import('/js/store.js');
    try { await s.signIn(S.account.id, p); return true; } catch { return false; } }, pw);
  assert.equal(await signsWith(PASSWORD), false, 'the server refuses the old password');
  // this refusal is the point of the check (other phones keep polling, so find it by what it is, not by position)
  shim.calls.filter((c) => c.path === '/auth/v1/token' && c.status === 400).forEach((c) => { c.expected = true; });
  assert.equal(await signsWith(PASSWORD + '-new'), true, 'and accepts the new one');
  done.push('a wali changes the password from Settings: the old one stops opening the phone, the new one opens it (D-72)');

  // ── 13d. Real photos (0.8.2, D-61): each adds their own; faces only when both agree; never in Explore ──
  const jpeg = async (ph, colour) => Buffer.from((await ph.page.evaluate((c) => {
    const cv = document.createElement('canvas'); cv.width = 300; cv.height = 300;
    const g = cv.getContext('2d'); g.fillStyle = c; g.fillRect(0, 0, 300, 300); return cv.toDataURL('image/jpeg', 0.9);
  }, colour)).split(',')[1], 'base64');
  for (const [ph, colour] of [[A, '#c08'], [B, '#08c']]) {
    await nav(ph, '#photos', 1500);
    for (const [place, c] of [['Main photo', colour], ['From the side', colour + '4'], ['Another day', colour + '8']]) {   // three (D-120)
      await ph.page.getByRole('button', { name: `Add: ${place}` }).click();
      await ph.page.locator('input[type=file]').setInputFiles({ name: 'me.jpg', mimeType: 'image/jpeg', buffer: await jpeg(ph, c) });
      await ph.wait(800);
      await click(ph, 'Use this photo', ph.page.locator('.sheet')); await ph.wait(1200);
    }
    assert.equal(await ph.page.locator('.mp img').count(), 3, 'the photos are shown to their owner');
  }
  assert.equal(await sql('select count(*) from public.photos'), '2', 'both photos are on the server');
  await shot(A, '36e-my-photo');
  // 0.13.1 (D-103): asked once on the shared path, then a switch in the conversation; the face is the profile photo
  await nav(A, pathA, 2000);
  assert.equal(await A.page.locator('.photo-reveal img').count(), 0, 'no face before both agree');
  assert.ok((await text(A, '.photo-reveal')).includes('Would you like to show your photos'), 'the one question, after the seven lights');
  await A.page.locator('.photo-reveal').scrollIntoViewIfNeeded();
  await shot(A, '36e-photo-question');
  await click(A, 'Yes, if they agree too', A.page.locator('.photo-reveal')); await A.wait(400);
  await click(A, 'Yes, show my photos', A.page.locator('.sheet')); await A.wait(1500);
  assert.ok((await text(A, '.photo-reveal')).includes('appear here if they say yes too'));
  assert.equal(await sql('select count(*) from public.photo_reveals'), '1', 'A said yes');
  await nav(B, pathB, 2000);
  assert.equal(await B.page.locator('.photo-reveal img').count(), 0, 'B sees no face yet');
  assert.ok(!(await text(B, '.photo-reveal')).includes('said yes'), 'B is not told that A said yes');
  await click(B, 'Not now', B.page.locator('.photo-reveal')); await B.wait(800);
  assert.ok((await text(B, '.photo-reveal')).includes('You chose not to share photos for now'), 'not now is kept');
  await nav(B, '#me', 300); await nav(B, pathB, 1500);
  assert.ok(!(await text(B, '.photo-reveal')).includes('Would you like'), 'the question is asked only once');
  await nav(A, chatA, 2000);
  await nav(B, chatB, 2000);
  assert.equal(await B.page.locator('.ch-av img').count(), 0, 'no profile photo yet in the conversation');
  assert.ok((await text(B, '.ch-photo')).includes('Off'));
  await B.page.getByRole('checkbox', { name: `Show my photos to ${hA}` }).click(); await B.wait(400);
  await shot(B, '36f-photo-switch-note');
  await click(B, 'Yes, show my photos', B.page.locator('.sheet')); await B.wait(1500);
  await B.page.locator('.ch-av img').waitFor({ timeout: 9000 });
  assert.ok((await text(B, '.ch-photo')).includes('You see each other'), 'the switch says both photos show');
  await waitFor(A, 'You can now see each other’s photos', 40000);
  await A.page.locator('.ch-av img').waitFor({ timeout: 9000 });
  await shot(A, '36f-faces-revealed');
  await A.page.locator('.ch-av').click(); await A.wait(600);
  await A.page.locator('.sheet img.pv-img').first().waitFor({ timeout: 6000 });
  assert.ok(await A.page.locator('.sheet').getByRole('button', { name: 'Report this picture' }).isVisible(), 'the large photo can be reported');
  await shot(A, '36g-photo-large');
  await A.page.locator('.sheet-wrap').click({ position: { x: 5, y: 5 } }); await A.wait(400);
  await B.page.getByRole('checkbox', { name: `Show my photos to ${hA}` }).click(); await B.wait(400);
  await click(B, 'Hide the photos', B.page.locator('.sheet')); await B.wait(1500);
  assert.equal(await B.page.locator('.ch-av img').count(), 0, 'one switch off hides both');
  await waitFor(A, 'The photos are hidden again.', 40000);
  assert.equal(await A.page.locator('.ch-av img').count(), 0, 'A no longer sees the face');
  done.push('the photo is asked once after the seven lights; in the conversation a switch shows both faces as profile photos, a tap shows it large, one switch off hides both (D-103)');
  await nav(B, chatB, 2000);

  // ── 14a. Ending asks for an optional reason, and whether to share it; "Stay" changes nothing (0.8.5) ──
  await B.page.getByRole('button', { name: 'Share with my wali, end, report or block', exact: true }).click(); await B.wait(500);
  await click(B, 'End the conversation'); await B.wait(500);
  assert.ok(await B.page.getByLabel('Why you are ending it (optional)').isVisible(), 'a reason is asked for, and optional');
  assert.ok(await B.page.getByRole('checkbox', { name: `Let ${hA} read this` }).isChecked(), 'sharing it is a visible choice');
  await shot(B, '36b-parting-sheet');
  await click(B, 'Stay'); await B.wait(600);
  assert.equal(await sql('select count(*) from public.conversations where ended_at is null'), '1', 'Stay keeps it open');
  // ── 14. Report and block: the conversation ends; the other is told only that it ended ──
  await B.page.getByRole('button', { name: 'Share with my wali, end, report or block', exact: true }).click(); await B.wait(500);
  await click(B, `Report ${hA}`); await B.wait(500);
  await B.page.getByText('Disrespectful or hurtful').click();
  await B.page.getByLabel('What happened').fill('Only a test.');
  // share messages with it (D-91): the last 5, then three from a point chosen with the timeline pointer
  const shown = await B.page.locator('.rp-msg').count();
  assert.ok(shown >= 4, 'the messages on this phone can be chosen: ' + shown);
  await B.page.getByRole('radio', { name: 'Last 5' }).click(); await B.wait(300);
  assert.equal(await B.page.locator('.rp-msg.on').count(), Math.min(5, shown), 'Last 5 marks up to five');
  await B.page.locator('.rp-pointer').fill(String(shown - 3)); await B.wait(400);
  assert.equal(await B.page.locator('.rp-msg.on').count(), 3, 'the pointer moves the start');
  assert.match(await text(B, '.rp-count'), /^3 messages, yours and theirs/, 'and says how many');
  assert.equal(await B.page.getByRole('radio', { name: 'From a point' }).getAttribute('aria-checked'), 'true');
  const chosen = await B.page.locator('.rp-msg.on span').allTextContents();
  await shot(B, '36b-report-share');
  await B.page.locator('.sheet .talk-row input').check();
  await click(B, 'Send the report'); await B.wait(2000);
  assert.equal(await sql("select category || ':' || note from public.reports"), 'disrespect:Only a test.', 'the report reaches the admin');
  assert.equal(await sql('select shared_count from public.reports'), '3', 'with three proven messages');
  assert.deepEqual((await sql('select body from public.report_messages order by message_id')).split('\n'), chosen, 'exactly the words chosen');
  assert.equal(await sql('select count(*) from public.blocks'), '1', 'and the block');
  assert.equal(await sql('select status from public.paths'), 'closed');
  assert.ok((await text(B)).includes(`You blocked ${hA}`), 'B sees it has ended');
  await shot(B, '37-blocked');
  await nav(A, pathA);
  const rest = await text(A);
  assert.ok(rest.includes('has come to rest') && rest.includes(`${hB} has ended the conversation`), 'A is told, in a banner, that B ended it');
  assert.ok(rest.includes('Perhaps you dislike a thing and it is good for you'), 'with words of hope');
  assert.ok(!rest.includes('No reason') && !rest.includes('left these words'), 'no words were left, and no "no reason" line');
  assert.ok(!/block|report/i.test(rest), 'never that she was blocked or reported');
  await shot(A, '38-come-to-rest');
  await click(A, 'Return to Explore'); await A.wait(1500);
  await A.page.evaluate(async () => { const m = await import('/js/server.js'); await m.setVisible(true); });
  await nav(A, '#explore'); await clickIf(A, 'Look again');
  assert.equal(await A.page.locator('.pc').count(), 0, 'they never appear to each other again');
  done.push('report and block end it at once; the other is told only that it ended, and they never meet again');

  // ── 15. Nothing broke ──
  assert.equal(await A.page.evaluate(() => window.__pwned), undefined);
  assert.equal(await B.page.evaluate(() => window.__pwned), undefined);
  assert.deepEqual(errors, []);
  const blocked = shim.calls.filter((c) => c.status >= 400 && ![409].includes(c.status) && !c.expected);
  assert.deepEqual(blocked.map((c) => `${c.status} ${c.path}`), [], 'no call was refused during a normal walk');
  console.log('PASS: ' + done.join('; ') + '; no JS errors, and no refused calls.');
} catch (e) {
  console.error(e);
  for (const ph of phones) { try { await mkdir('/tmp/twophones', { recursive: true }); await ph.page.screenshot({ path: `/tmp/twophones/${ph.name.replace(/\W+/g, '_')}.png` }); console.error(ph.name, 'is at', await ph.page.evaluate(() => location.hash), '::', (await ph.page.locator('#stage').first().textContent({ timeout: 500 }).catch(() => '(no stage card)')).replace(/\s+/g, ' ').slice(0, 300)); } catch { /* ignore */ } }
  console.error('Calls refused:', shim.calls.filter((c) => c.status >= 400).map((c) => `${c.status} ${c.path} ${JSON.stringify(c.body)}`).slice(-8));
  console.error('JS errors:', errors);
  process.exitCode = 1;
} finally {
  await browser.close();
  await new Promise((r) => web.close(r));
}
