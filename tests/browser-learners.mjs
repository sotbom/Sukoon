// Two ways to use the app (0.14.0, D-104): the first question, the learning paths and the door to the matrimonial
// service. Runs without a server (no account is made: "Not now" on the key). Run: node tests/browser-learners.mjs
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { resolve, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../www');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png', '.ttf': 'font/ttf' };
const server = createServer(async (req, res) => {
  try {
    let file = resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://local').pathname));
    if (!file.startsWith(root + '/') && file !== root) throw Error();
    if (file === root) file = resolve(root, 'index.html');
    res.setHeader('Content-Type', types[extname(file)] || 'application/octet-stream'); res.end(await readFile(file));
  } catch { res.statusCode = 404; res.end(); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ headless: true, executablePath: process.env.BROWSER_EXECUTABLE || undefined, args: ['--no-sandbox'] });
const errors = [];
const done = [];
const phone = async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: process.env.SCREENSHOTS_DIR ? 2 : 1 });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(origin); await page.waitForTimeout(700);
  return page;
};
const shot = async (page, n) => { if (process.env.SCREENSHOTS_DIR) { await mkdir(process.env.SCREENSHOTS_DIR, { recursive: true }); await page.screenshot({ path: resolve(process.env.SCREENSHOTS_DIR, n + '.png') }); } };
const button = (page, name) => page.getByRole('button', { name, exact: true });
const state = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('sukoon.state.v1')));
const tabs = (page) => page.locator('#tabs .tab-l').allInnerTexts();
// through the welcome panels to the path, without making an account
async function welcome(page, { gender } = {}) {
  for (let i = 0; i < 3; i++) { await page.locator('.w-foot .btn-primary').click(); await page.waitForTimeout(450); }
  if (gender) { await page.getByRole('button', { name: gender }).click(); await page.waitForTimeout(200); }
  await page.locator('.w-foot .btn-primary').click(); await page.waitForTimeout(800);
  await button(page, 'Not now').click(); await page.waitForTimeout(900);
}

try {
  // ── 1. the first question, and a step back ──
  let page = await phone();
  assert.ok((await page.locator('.gate-role h1').innerText()).includes('Why are you here?'));
  await shot(page, 'learn-1-why');
  await page.getByRole('button', { name: /I am here to learn/ }).click(); await page.waitForTimeout(500);
  assert.ok((await page.locator('.gate-role h1').innerText()).includes('Are you married?'));
  await shot(page, 'learn-2-married');
  await button(page, 'Back').click(); await page.waitForTimeout(400);
  await page.getByRole('button', { name: /here for the matrimonial service/ }).click(); await page.waitForTimeout(500);
  assert.ok((await page.locator('.gate-role h1').innerText()).includes('Who is holding this phone?'));
  await button(page, 'Back').click(); await page.waitForTimeout(400);
  assert.ok((await page.locator('.gate-role h1').innerText()).includes('Why are you here?'));
  done.push('the first question: learn or the matrimonial service, with a way back');

  // ── 2. a married learner ──
  await page.getByRole('button', { name: /I am here to learn/ }).click(); await page.waitForTimeout(400);
  await page.getByRole('button', { name: /I am married/ }).click(); await page.waitForTimeout(800);
  assert.equal(await page.locator('.w-setup .opts').count(), 1, 'a learner is asked woman or man too (D-108)');
  await welcome(page, { gender: 'A woman' });
  let s = await state(page);
  assert.equal(s.role, 'learner'); assert.equal(s.track, 'married'); assert.equal(s.profile.gender, 'woman');
  assert.deepEqual(await tabs(page), ['Path', 'Review', 'Journal', 'Me'], 'no Explore for a learner');
  const banners = await page.locator('.j-banner h2').allInnerTexts();
  assert.deepEqual(banners.map((b) => b.match(/^[A-Za-z]+/)[0]), ['Tajdeed', 'Guftagu', 'Sulh', 'Huqooq', 'Khandan', 'Qurbat', 'Tarbiyat'], 'the married lights, in order');
  assert.equal(await page.locator('.j-soon').count(), 0, 'all seven are written (D-108)');
  assert.ok((await page.locator('.j-lits span').innerText()).includes('0 of 7'));
  assert.equal(await page.locator('.j-invite').count(), 0, 'no card to write');
  await shot(page, 'learn-3-married-path');
  await page.goto(origin + '/#explore'); await page.waitForTimeout(700);
  assert.ok(page.url().endsWith('#journey'), 'Explore sends a learner back to the path');
  await page.goto(origin + '/#lesson-tajdeed-1'); await page.waitForTimeout(700);
  assert.equal(await page.locator('.screen.lesson').count(), 1, 'the first married lesson opens');
  await shot(page, 'learn-4-tajdeed');
  await page.goto(origin + '/#me'); await page.waitForTimeout(700);
  const me = await page.locator('.screen.me').innerText();
  assert.ok(me.includes('Why you are here: to learn') && me.includes('of 7 lights lit') && me.includes('of 21 steps taken'));
  for (const gone of ['My discovery card', 'Tell me about you', 'My photo', 'In my words']) assert.ok(!me.includes(gone), `no "${gone}" for a learner`);
  await shot(page, 'learn-5-me');
  await page.getByRole('button', { name: /Why you are here/ }).click(); await page.waitForTimeout(500);
  assert.equal(await page.getByRole('button', { name: 'Start looking for a match' }).count(), 0, 'a married learner is not offered matchmaking');
  await button(page, 'Change to the path before marriage').click(); await page.waitForTimeout(800);
  assert.equal((await state(page)).track, 'single');
  done.push('a married learner: asked woman or man, the seven married lights, no Explore, card or notices; path changed in Me');

  // ── 3. an unmarried learner joins the matrimonial service ──
  await page.getByRole('button', { name: /Why you are here/ }).click(); await page.waitForTimeout(500);
  await button(page, 'Start looking for a match').click(); await page.waitForTimeout(500);
  await shot(page, 'learn-6-join');
  assert.equal(await page.locator('.sheet').getByRole('button', { name: 'A woman' }).count(), 0, 'not asked again (D-108)');
  await button(page, 'Join the matrimonial service').click(); await page.waitForTimeout(1200);
  s = await state(page);
  assert.equal(s.role, 'seeker'); assert.equal(s.track, null); assert.equal(s.profile.gender, 'woman');
  assert.deepEqual(await tabs(page), ['Path', 'Review', 'Explore', 'Journal', 'Me'], 'Explore comes back');
  assert.ok((await page.locator('.j-banner h2').first().innerText()).startsWith('Niyyah'));
  done.push('an unmarried learner joins the matrimonial service from Me without being asked again; Explore appears');

  // ── 4. an unmarried learner from the start: the same seven lights ──
  page = await phone();
  await page.getByRole('button', { name: /I am here to learn/ }).click(); await page.waitForTimeout(400);
  await page.getByRole('button', { name: /I am not married yet/ }).click(); await page.waitForTimeout(800);
  await welcome(page, { gender: 'A man' });
  assert.equal((await page.locator('.j-banner h2').allInnerTexts()).length, 7);
  assert.equal(await page.locator('.j-soon').count(), 0);
  assert.deepEqual(await tabs(page), ['Path', 'Review', 'Journal', 'Me']);
  done.push('an unmarried learner: the seven lights, without Explore');

  // ── 4b. a learner from 0.14.0 (no gender) is asked once ──
  await page.evaluate(async () => { const { S, save } = await import('/js/store.js'); S.profile.gender = null; save(); });
  await page.reload(); await page.waitForTimeout(900);
  assert.ok((await page.locator('.gate-role h1').innerText()).includes('woman or a man'));
  await shot(page, 'learn-7-gender-ask');
  await page.getByRole('button', { name: /I am a man/ }).click(); await page.waitForTimeout(800);
  assert.equal((await state(page)).profile.gender, 'man');
  assert.ok((await tabs(page)).includes('Path'));
  done.push('a learner from 0.14.0 without a gender is asked once');

  // ── 5. the matrimonial service is as before ──
  page = await phone();
  await page.getByRole('button', { name: /here for the matrimonial service/ }).click(); await page.waitForTimeout(400);
  await page.getByRole('button', { name: /I am looking for a match/ }).click(); await page.waitForTimeout(800);
  await welcome(page, { gender: 'A man' });
  assert.equal((await state(page)).role, 'seeker');
  assert.ok((await tabs(page)).includes('Explore'));
  done.push('a seeker: as before, with Explore');

  assert.deepEqual(errors, []);
  console.log('PASS:\n- ' + done.join('\n- '));
} finally { await browser.close(); await new Promise((r) => server.close(r)); }
