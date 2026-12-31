// Going back to earlier lessons (D-123), in a real browser: the page of a light, and the path that keeps your place.
// Optional: SCREENSHOTS_DIR=out  saves a picture of each stage.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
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
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
const wait = (ms) => page.waitForTimeout(ms);

const shot = async (name) => { if (process.env.SCREENSHOTS_DIR) await page.screenshot({ path: resolve(process.env.SCREENSHOTS_DIR, name + '.png') }); };
const hash = () => page.evaluate(() => location.hash);
const button = (name) => page.getByRole('button', { name, exact: true });
// How far the middle of an element is from the middle of the screen, in pixels.
const offCentre = async (sel) => { const b = await page.locator(sel).boundingBox(); return Math.abs(b.y + b.height / 2 - 422); };
// To the end of a lesson made of stories, polls and reflections: skip what can be skipped, else continue.
const finishLesson = async () => {
  for (let i = 0; i < 40 && !(await page.locator('.l-step.done').count()); i++) {
    const skip = page.locator('.l-actions .btn-link');
    if (await skip.isVisible() && /^Skip/.test(await skip.innerText())) await skip.click(); else await page.locator('.l-cta').click();
    await wait(120);
  }
  assert.equal(await page.locator('.l-step.done').count(), 1, 'the lesson reached its end');
};
try {
  await page.goto(origin);
  await page.evaluate(async () => {
    const { S, save, flushSave } = await import('/js/store.js');
    const { LESSONS } = await import('/js/content/journey.js');
    Object.assign(S, { onboarded: true, role: 'seeker', keyAsked: true });
    S.taaruf.done = true; S.settings.sky = 'morning';
    for (const l of LESSONS.slice(0, 12)) { S.lessons[l.id] = { at: 1 }; for (const c of l.cards) S.cards[c] = { box: 0, due: 1 }; }
    save(); flushSave();
  });
  await page.reload(); await wait(700);
  assert.ok(await offCentre('.j-node.cur') < 20, 'the app opens at the newest lesson');
  assert.equal(await page.locator('.j-now').isVisible(), false);

  // 1. a lantern opens the page of its light
  await page.locator('.j-lantern').first().click({ force: true }); await wait(1300);
  assert.equal(await hash(), '#light-niyyah');
  assert.equal(await page.locator('.lp-card').count(), 4);
  assert.equal(await page.locator('.light-page .scroll').evaluate((e) => e.scrollTop), 0, 'a first look starts at the top');
  assert.equal(await page.locator('.light-page .scroll').evaluate((e) => e.scrollWidth > e.clientWidth), false);
  await shot('1-light-page');

  // 2. a lesson repeated from there: back to the same place on the page, and then on the path
  await page.locator('.lp-card').nth(3).click(); await wait(1100);
  await finishLesson(); await wait(900); await shot('2-lesson-end');
  await button('Back to Niyyah').click(); await wait(1300);
  assert.equal(await hash(), '#light-niyyah');
  assert.match(await page.locator('.lp-card.is-here').innerText(), /In your own words/);
  assert.ok(await page.locator('.lp-card.is-here').evaluate((e) => { const b = e.getBoundingClientRect(); return b.top >= 0 && b.bottom <= innerHeight; }), 'the lesson just seen is on the screen');
  await shot('3-back-on-the-page');
  await page.locator('.lp-back').click(); await wait(1300);
  assert.match(await page.locator('.j-node.here').innerText(), /In your own words/);
  assert.ok(await offCentre('.j-node.here') < 20, 'the path stands at the lesson just seen');
  await shot('4-path-keeps-place');

  // 3. one tap goes back to the newest lesson
  await page.locator('.j-now').click(); await wait(1800);
  assert.ok(await offCentre('.j-node.cur') < 20);
  assert.equal(await page.locator('.j-now').isVisible(), false);

  // 4. a lesson repeated straight from the path, then the one after it
  await page.evaluate(() => { location.hash = '#lesson-guftagu-2'; }); await wait(1000);
  await page.locator('.l-top .icon-btn').click(); await wait(1200);
  assert.match(await page.locator('.j-node.here').innerText(), /Saying hard things/, 'closing a lesson early keeps the place too');
  await page.evaluate(() => { location.hash = '#lesson-niyyah-3'; }); await wait(1000);
  await finishLesson();
  await button('Back to the path').click(); await wait(1200);
  assert.ok(await offCentre('.j-node.here') < 20);

  // 5. a new lesson finished: the path moves on to the next one
  await page.evaluate(async () => { const { S, save } = await import('/js/store.js'); delete S.lessons['sulh-3']; delete S.lessons['sulh-2']; S.lessons['sulh-1'] = S.lessons['sulh-2'] = { at: 1 }; delete S.lessons['ghar-1']; save(); location.hash = '#lesson-sulh-3'; });
  await wait(1100); await finishLesson();
  await button('Continue on the path').click(); await wait(1300);
  assert.match(await page.locator('.j-node.cur').innerText(), /Who does what/);
  assert.ok(await offCentre('.j-node.cur') < 20);

  // 6. the cards of one light
  await page.evaluate(() => { location.hash = '#light-aaina'; }); await wait(1100);
  await page.locator('.lp-review').click(); await wait(1100);
  assert.equal(await page.locator('.top-sub').innerText(), 'Card 1 of 4');

  // 7. a small phone, and the night
  await page.setViewportSize({ width: 320, height: 640 });
  await page.evaluate(() => { location.hash = '#light-ghar'; }); await wait(1100);
  assert.equal(await page.locator('.light-page .scroll').evaluate((e) => e.scrollWidth > e.clientWidth), false);
  await shot('5-small');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(async () => { (await import('/js/sky.js')).setMode('night'); location.hash = '#light-sulh'; }); await wait(3500);   // the sky fades to night first
  await shot('6-night');
  assert.deepEqual(errors, []);
  console.log('PASS: the page of a light; the path and the page keep the place of the lesson just seen; one tap to the newest lesson; no JS errors.');
} finally { await browser.close(); await new Promise((r) => server.close(r)); }
