// Resting on a card in Explore, or holding it (D-121), with a real finger in a real browser: the card grows and opens,
// its ring of lights plays, scrolling lets it go, letting go does not open the introduction, and a tap still does.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { resolve, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../www');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ttf': 'font/ttf', '.woff2': 'font/woff2' };
const server = createServer(async (req, res) => {
  try {
    const path = new URL(req.url, 'http://local').pathname, file = resolve(root, '.' + (path === '/' ? '/index.html' : path));
    if (!file.startsWith(root + '/')) throw Error();
    const body = await readFile(file);
    res.setHeader('Content-Type', types[extname(file)] || 'application/octet-stream'); res.end(body);
  } catch { res.statusCode = 404; res.end(); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const origin = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({ headless: true, executablePath: process.env.BROWSER_EXECUTABLE || undefined, args: ['--no-sandbox'] });
const errors = [], dir = process.env.SCREENSHOTS_DIR;
if (dir) await mkdir(dir, { recursive: true });

async function phone(calm = false) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: dir ? 2 : 1, serviceWorkers: 'block' });
  const page = await ctx.newPage(); page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(origin);
  await page.evaluate(async (calm) => {
    const { S, save, flushSave } = await import('/js/store.js');
    const { LESSONS } = await import('/js/content/journey.js');
    Object.assign(S, { onboarded: true, role: 'seeker', keyAsked: true });
    Object.assign(S.profile, { handle: 'Calm Willow', gender: 'man' });
    Object.assign(S.settings, { calm, sky: 'day' }); S.taaruf.done = true;
    for (const l of LESSONS) S.lessons[l.id] = { at: 1 };
    save(); flushSave();
  }, calm);
  await page.goto(origin + '#explore'); await page.reload();
  await page.locator('.pc').first().waitFor();
  const cdp = await ctx.newCDPSession(page);
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const spot = async (i) => { const b = await page.locator('.pc').nth(i).boundingBox(); return [b.x + b.width / 2, Math.min(b.y + b.height / 2, 700)]; };
  const which = (cls) => page.evaluate((c) => [...document.querySelectorAll('.pc')].map((e, i) => (e.classList.contains(c) ? i : -1)).filter((i) => i >= 0), cls);
  return { page, touch, spot, which, wait: (ms) => page.waitForTimeout(ms), shot: (n) => dir && page.screenshot({ path: resolve(dir, n + '.png') }) };
}
try {
  const { page, touch, spot, which, wait, shot } = await phone();
  assert.deepEqual(await which('is-rest'), [], 'nothing moves while the screen has just opened');
  await shot('1-ring');

  // 1. resting: the first card opens by itself, and its ring becomes beads
  await page.locator('.pc.is-rest').waitFor({ timeout: 4000 });
  assert.deepEqual(await which('is-rest'), [0]);
  await wait(3000);
  const card = page.locator('.pc').first();
  assert.ok((await card.locator('.pc-more').boundingBox()).height > 60, 'the folded part is open');
  assert.match(await card.locator('.pc-must').textContent(), /What matters most to them/);
  const wide = await card.locator('.ls-thread').evaluate((e) => e.getBBox().width);
  assert.ok(wide > 115, `the ring has opened into a string (${wide})`);
  await shot('2-beads');

  // 2. a finger scrolls: the card is let go, and its ring closes; at rest again a card below opens in its place
  let [x, y] = await spot(0);
  await touch('touchStart', x, 700);
  for (let k = 1; k <= 12; k++) { await touch('touchMove', x, 700 - k * 40); await wait(16); }
  assert.deepEqual(await which('is-rest'), [], 'moving the screen lets the card go');
  await wait(1700);                                                    // the finger is still down, the screen still
  const [next] = await which('is-rest');
  assert.ok(next > 0, 'the card now in view is chosen, with the finger still on the screen');
  await touch('touchEnd');
  assert.deepEqual(await which('is-open'), [next], 'only one card is open');
  assert.ok(await card.locator('.ls-thread').evaluate((e) => e.getBBox().width) < 24, 'the first ring is closed again');
  assert.equal(await page.evaluate(() => location.hash), '#explore');

  // 3. holding another card: it does not move under the finger, and letting go does not open the introduction
  const other = next === 1 ? 2 : 1;
  await page.locator('.pc').nth(other).scrollIntoViewIfNeeded(); await wait(150);
  [x, y] = await spot(other);
  const top0 = (await page.locator('.pc').nth(other).boundingBox()).y;
  await touch('touchStart', x, y); await wait(1100);
  assert.deepEqual(await which('is-held'), [other]);
  const held = await page.locator('.pc').nth(other).boundingBox(), tabs = await page.locator('#tabs').boundingBox();
  assert.ok(held.y <= top0 + 10 && held.y < y && held.y + held.height > y, 'the held card stays under the finger');
  assert.ok(held.y + held.height < tabs.y + 12, 'and all of it can be seen above the tabs');
  await wait(1800); await shot('3-held');
  await touch('touchEnd'); await wait(500);
  assert.deepEqual(await which('is-held'), []);
  assert.equal(await page.evaluate(() => location.hash), '#explore', 'letting go is not a tap');

  // 4. a tap still opens the introduction, and its ring plays there too
  [x, y] = await spot(other);
  await page.touchscreen.tap(x, y);
  await page.locator('.person .p-hero.is-rest').waitFor({ timeout: 5000 });
  await wait(2600); await shot('4-introduction');
  assert.ok(await page.locator('.p-hero .ld-mid .ls-thread').evaluate((e) => e.getBBox().width) > 115, 'the string is open here too');
  assert.equal(await page.locator('.p-hero .gm').count(), 1, 'beside the word Woman or Man');

  // 4b. a smaller phone, with a comparison of each kind: the whole open card fits between the title and the tabs (D-124)
  await page.setViewportSize({ width: 360, height: 732 });
  await page.evaluate(async () => { const { S, save, flushSave } = await import('/js/store.js'); Object.assign(S.answers, { living: 'near', relocate: 'abroad' }); save(); flushSave(); document.documentElement.style.setProperty('--safe-area-inset-top', '24px'); location.hash = '#explore'; });
  await page.locator('.explore .pc').first().waitFor(); await wait(600);
  await page.locator('.pc').first().evaluate((e) => e.scrollIntoView({ block: 'center' })); await wait(150);
  [x, y] = await spot(0); await touch('touchStart', x, y); await wait(1300);
  const whole = await page.locator('.pc').first().boundingBox(), title = await page.locator('.ex-top').boundingBox(), bar = await page.locator('#tabs').boundingBox();
  assert.equal(await page.locator('.pc').first().locator('.pc-line').count(), 2);
  assert.ok(whole.y >= title.y + title.height - 1 && whole.y + whole.height <= bar.y, `the open card fits: ${JSON.stringify([title, whole, bar])}`);
  await touch('touchEnd');

  // 5. less motion: the beads are there at once, without moving
  const calm = await phone(true);
  await calm.page.locator('.pc.is-rest').waitFor({ timeout: 4000 });
  const d = () => calm.page.locator('.pc').first().locator('.ls-thread').getAttribute('d');
  const one = await d(); await calm.wait(300);
  assert.equal(await d(), one);
  assert.deepEqual(errors, []);
  console.log('PASS: resting and holding open one card; the ring becomes beads and closes; scrolling lets go; a hold is not a tap; less motion is still; no JS errors.');
} finally { await browser.close(); await new Promise((r) => server.close(r)); }
