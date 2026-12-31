// Me, the three photos and the inbox (0.22.0, D-120), two phones against the real SQL, as browser-two-phones.mjs:
//   PGHOST=/tmp PGPORT=55432 PGUSER=postgres npm run test:photos     (SCREENSHOTS_DIR=<folder> keeps pictures)
// Walks: Me before anything -> photos may be added at any time -> all seven lights: interest is refused until all three
// are there -> the picture on Me turns between the photo and the star -> both agree: all three can be looked through ->
// the second one is reported -> the admin removes them: the inbox on Me turns red until it is opened.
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
  await sql('update public.light_settings set gate = true, photos_first = true');
  const A = await phone('A'), B = await phone('B'), D = await phone('D');
  await Promise.all([seeker(A, 'woman'), seeker(B, 'man'), seeker(D, 'man')]);
  const hB = await mine(B, (S) => S.profile.handle), hA = await mine(A, (S) => S.profile.handle);
  const uid = {}; for (const [k, ph] of [['A', A], ['B', B], ['D', D]]) uid[k] = await mine(ph, (S) => S.session.uid);
  await sql(`insert into public.consents (user_id, version) select id, public._terms_version() from public.profiles where role = 'seeker'`);
  const inbox = (ph) => ph.page.locator('.in-btn');
  // a drawn figure, not a real person: `turn` moves the face, so that each picture is different
  const picture = async (ph, colour, turn) => Buffer.from((await ph.page.evaluate(([c, t]) => {
    const cv = document.createElement('canvas'); cv.width = 480; cv.height = 600; const g = cv.getContext('2d');
    const bg = g.createLinearGradient(0, 0, 0, 600); bg.addColorStop(0, '#f6e3cf'); bg.addColorStop(1, c); g.fillStyle = bg; g.fillRect(0, 0, 480, 600);
    const oval = (x, y, rx, ry, f) => { g.fillStyle = f; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.fill(); };
    oval(240, 600, 210, 190, c); oval(240 + t / 3, 275, 135, 160, c); oval(240 + t, 285, 88, 112, '#e8b995');
    oval(208 + t * 1.3, 275, 8, 10, '#3b2a2a'); oval(272 + t * 1.3, 275, 8, 10, '#3b2a2a');
    g.strokeStyle = '#a5533f'; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.arc(240 + t * 1.3, 318, 26, .3, 2.84); g.stroke();
    return cv.toDataURL('image/jpeg', 0.9);
  }, [colour, turn])).split(',')[1], 'base64');
  const add = async (ph, place, colour, turn, name) => {
    await ph.page.getByRole('button', { name: `Add: ${place}` }).click();
    await ph.page.locator('input[type=file]').setInputFiles({ name: 'me.jpg', mimeType: 'image/jpeg', buffer: await picture(ph, colour, turn) }); await ph.wait(700);
    if (name) await shot(ph, name);
    await click(ph, 'Use this photo', ph.page.locator('.sheet')); await ph.wait(900);
  };

  // ── 1. Me at the start: nothing asks for photos, and the camera is there for whoever wants it ──
  await nav(A, '#me', 1500);
  assert.equal(await A.page.locator('.mh-photos').count(), 0, 'photos are not asked for before the seven lights');
  assert.equal(await inbox(A).getAttribute('aria-label'), 'Inbox');
  await shot(A, 'me-new');
  await A.page.getByRole('button', { name: 'Add my photos' }).click(); await A.wait(1400);
  assert.ok(await A.page.getByRole('button', { name: 'Add: From the side' }).isDisabled(), 'the main photo comes first');
  await shot(A, 'photos-empty');
  await add(A, 'Main photo', '#7a5ba8', 0, 'photos-use');
  assert.ok((await text(A, '.mp-count')).includes('1 of 3 added'));
  done.push('photos can be added from the camera on Me at any time, the main one first');

  // ── 2. all seven lights: interest asks for the rest ──
  await lightUp(A, 7); await lightUp(B, 7); await lightUp(D, 7);
  await sql('update public.profiles set visible = true');
  for (const ph of [A, B]) { await mine(ph, (S, save) => { S.live.visible = true; Object.assign(S.profile, { age: '25–29', region: 'Lahore', about: 'I teach maths, I love long walks after Fajr, and I am looking for a home where people speak gently.' }); S.share['profile:about'] = true; save(); }); }
  await A.page.evaluate(async () => { await (await import('/js/live.js')).refresh({ force: true }); });
  await nav(A, '#person-u-' + uid.B, 1300);
  const refusal = () => shim.calls.filter((c) => c.status >= 400 && /express_interest/.test(c.path)).forEach((c) => { c.expected = true; });
  await click(A, 'Express interest'); await A.wait(1000); refusal();
  assert.ok((await text(A, '.sheet')).includes('add three recent photos of yourself'), 'the app says why');
  await shot(A, 'interest-photos-first');
  assert.equal(await sql('select count(*) from public.interests'), '0');
  await click(A, 'Finish my photos'); await A.wait(1500);
  await add(A, 'From the side', '#7a5ba8', 26);
  await nav(A, '#me', 1600);
  assert.ok((await text(A, '.mh-photos')).includes('Add one more photo')); await shot(A, 'me-one-more');
  await A.page.locator('.mh-photos').click(); await A.wait(1300);
  // the same picture again is refused
  await A.page.getByRole('button', { name: 'Add: Another day' }).click();
  await A.page.locator('input[type=file]').setInputFiles({ name: 'me.jpg', mimeType: 'image/jpeg', buffer: await picture(A, '#7a5ba8', 26) }); await A.wait(700);
  await click(A, 'Use this photo', A.page.locator('.sheet')); await waitFor(A, 'already added this picture');
  shim.calls.filter((c) => c.status >= 400 && /set_my_photo_at/.test(c.path)).forEach((c) => { c.expected = true; });
  await A.wait(500); await add(A, 'Another day', '#4d7f8f', -20);
  assert.ok((await text(A, '.mp-count')).includes('All three are here')); await A.wait(2800); await shot(A, 'photos-all');
  await nav(A, '#person-u-' + uid.B, 1300); await click(A, 'Express interest'); await A.wait(1300);
  assert.equal(await sql('select count(*) from public.interests'), '1', 'with all three, interest is sent');
  done.push('after the seven lights, sending interest asks for the three photos; a repeated picture is refused; with all three it is sent');

  // ── 3. Me: the photo and the star take turns; a tap turns it ──
  await nav(A, '#me', 1600);
  const turned = () => A.page.locator('.mf-turn').evaluate((el) => el.classList.contains('to-photo'));
  await A.page.waitForFunction(() => document.querySelector('.mf-turn.to-photo'), null, { timeout: 7000 }); await A.wait(1300); await shot(A, 'me-photo');
  await A.page.waitForFunction(() => !document.querySelector('.mf-turn.to-photo'), null, { timeout: 7000 });
  await A.page.locator('.mf-face').click(); assert.equal(await turned(), true, 'a tap turns it');
  assert.equal(await A.page.locator('.mh-photos').count(), 0, 'nothing is asked any more');
  await A.page.evaluate(() => document.documentElement.classList.add('still')); await nav(A, '#journal', 500); await nav(A, '#me', 500);
  const side = await turned(); await A.wait(6000); assert.equal(await turned(), side, 'with less motion it stays');
  await A.page.evaluate(() => document.documentElement.classList.remove('still'));
  done.push('the picture on Me turns between the photo and the star, at once on a tap, and only on a tap with less motion');

  // ── 4. another main photo, on the photos page ──
  await nav(A, '#photos', 1300); await A.page.getByRole('button', { name: 'Another day: see or change it' }).click(); await A.wait(500);
  const third = await sql(`select md5(data) from public.photo_angles where slot = 3 and user_id = '${uid.A}'`);
  await click(A, 'Make this my main photo'); await A.wait(1000);
  assert.equal(await sql(`select md5(data) from public.photos where user_id = '${uid.A}'`), third, 'it is the main one now');

  // ── 5. both agree: all three can be looked through, and one is reported ──
  await nav(B, '#photos', 1300);
  await add(B, 'Main photo', '#2f6f5e', 0); await add(B, 'From the side', '#2f6f5e', 24); await add(B, 'Another day', '#8f6a3a', -24);
  await B.page.evaluate(async () => { await (await import('/js/live.js')).refresh({ force: true }); });
  await nav(B, '#person-u-' + uid.A, 1300); await click(B, 'Answer their interest'); await B.wait(1500);
  const pid = await sql('select id from public.paths');
  await sql(`insert into public.light_answers (path_id, author_id, light, body) select '${pid}', u, l, 'An honest answer.' from unnest(array['${uid.A}', '${uid.B}']::uuid[]) u, unnest(array['niyyah','aaina','guftagu','sulh','ghar','deen','ufuq']) l`);
  await sql(`insert into public.photo_reveals (path_id, user_id) values ('${pid}', '${uid.B}')`);
  await A.page.evaluate(async () => { await (await import('/js/live.js')).refresh({ force: true }); });
  await nav(A, '#mutual-u-' + uid.B, 2500);
  await click(A, 'Yes, if they agree too', A.page.locator('.photo-reveal')); await A.wait(500);
  await click(A, 'Yes, show my photos', A.page.locator('.sheet')); await A.wait(1600);
  await A.page.locator('.pv-face').click(); await A.wait(700);
  assert.equal(await A.page.locator('.pv-strip img').count(), 3, 'all three of theirs');
  await A.page.locator('.pv-strip').evaluate((el) => { el.scrollTo({ left: el.clientWidth, behavior: 'instant' }); }); await A.wait(400);
  await shot(A, 'their-photos');
  await A.page.getByRole('button', { name: 'Report this picture' }).click(); await A.wait(600);
  await A.page.locator('.sheet').last().getByText('It is not this person').click(); await click(A, 'Report the picture', A.page.locator('.sheet').last()); await A.wait(1200);
  assert.equal(await sql(`select md5(evidence) = (select md5(data) from public.photo_angles where slot = 2 and user_id = '${uid.B}') from public.reports`), 't', 'the report is about the one on screen');
  done.push('after both agree, all three photos can be looked through, and the one on screen is the one reported');

  // ── 6. the team writes: the inbox turns red, and stays red until it is opened ──
  await sql(`insert into public.admins (user_id) values ('${uid.D}')`);
  await sql(`select set_config('request.jwt.claim.sub', '${uid.D}', false); select public.admin_remove_photo((select id from public.reports))`);
  await nav(B, '#me', 1000);
  await B.page.evaluate(() => window.dispatchEvent(new Event('app:push')));
  await B.page.locator('.takeover.tk-warn').waitFor({ timeout: 9000 });
  assert.ok((await text(B, '.takeover')).includes('Your photos were removed'));
  await click(B, 'Thank you'); await B.wait(1200);
  assert.equal(await inbox(B).getAttribute('aria-label'), 'Inbox, 1 new from Sukoon'); assert.ok(await B.page.locator('.in-btn.red').isVisible());
  await nav(B, '#journey', 900); assert.equal(await B.page.locator('.tab-dot.red').count(), 1, 'the tab says so too');
  await nav(B, '#me', 1500); await shot(B, 'me-inbox-red');
  assert.equal(await B.page.locator('.mf-photo img[src]').count(), 0, 'the removed photo is gone from Me');
  await inbox(B).click(); await B.wait(1700);
  assert.ok((await text(B, '.in-team')).includes('Your photos were removed')); await shot(B, 'inbox');
  await B.page.getByRole('button', { name: 'Back' }).click(); await B.wait(1300);
  assert.equal(await B.page.locator('.in-btn.red').count(), 0, 'opened: it is calm again');
  done.push('a message from the team turns the inbox red, on Me and on the tab, until it is opened');

  assert.deepEqual(errors, []);
  console.log('PASS (photos, Me, inbox):\n - ' + done.join('\n - '));
} finally {
  await browser.close(); await new Promise((r) => web.close(r));
}
