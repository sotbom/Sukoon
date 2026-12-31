// Settings (0.21.0, D-118) in a real browser: the gear, a page for each part, going in and out, what each row says,
// the switches, and help still one tap from Me. SCREENSHOTS_DIR=<folder> keeps pictures.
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
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
const wait = (ms) => page.waitForTimeout(ms);
const title = () => page.locator('.settings:not(.set-leaving) h1').innerText();
const tap = async (name) => { await page.getByRole('button', { name }).click(); await wait(600); };
const shot = async (name) => { if (process.env.SCREENSHOTS_DIR) await page.screenshot({ path: resolve(process.env.SCREENSHOTS_DIR, name + '.png') }); };
try {
  await page.goto(origin);
  await page.evaluate(async () => {
    const { S, save, flushSave } = await import('/js/store.js');
    S.profile.handle = 'Quiet Jasmine';
    Object.assign(S, { onboarded: true, role: 'seeker', keyAsked: true, wali: { name: 'Abbu', relation: 'Father', phone: '03001234567' } }); save(); flushSave();
  });
  await page.reload(); await wait(500);
  await page.evaluate(() => { location.hash = '#me'; }); await wait(1600); await shot('me');
  assert.ok(await page.getByRole('button', { name: /^If you need help/ }).count() === 1, 'help is one tap from Me');
  await page.locator('.scroll').evaluate((el) => { el.scrollTop = 9999; }); await wait(200); await shot('me-end');

  // the gear, the list, and each part on its own page
  await page.getByRole('button', { name: 'Open settings' }).click(); await wait(1700);
  assert.equal(await title(), 'Settings'); await shot('settings');
  await page.getByRole('button', { name: /^Display/ }).click(); await wait(130); await shot('settings-moving');
  assert.equal(await page.locator('.settings').count(), 2, 'the two pages pass each other'); await wait(600);
  assert.equal(await page.locator('.settings').count(), 1, 'and one is left');
  assert.equal(await title(), 'Display'); await shot('settings-display');

  // looking through the day does not stay; a choice does, and the list says so
  const colours = () => page.evaluate(() => document.documentElement.getAttribute('data-sky'));
  await page.locator('[data-mode="night"]').click(); await wait(900); assert.equal(await colours(), 'night');
  await page.locator('.sky-day input').fill('720'); await wait(900); assert.notEqual(await colours(), 'night', 'dragging shows noon');
  await page.getByRole('button', { name: 'Back' }).click(); await wait(1200);
  assert.equal(await colours(), 'night', 'the chosen sky is back'); assert.equal(await title(), 'Settings');
  assert.ok((await page.locator('[data-to="display"]').innerText()).includes('Always night')); await shot('settings-night');
  await page.getByRole('button', { name: /^Sound/ }).click(); await wait(600); await shot('settings-sound');
  await page.getByRole('checkbox', { name: 'Sound' }).uncheck();
  await page.goBack(); await wait(700);
  assert.ok((await page.locator('[data-to="sound"]').innerText()).includes('Sound off'), 'the row says what is chosen');

  // quick taps in and out leave one page, with every row name visible
  await page.evaluate(() => { location.hash = '#settings-testing'; }); await wait(90); await page.evaluate(() => history.back()); await wait(900);
  assert.equal(await page.locator('.settings').count(), 1); assert.equal(await title(), 'Settings');
  assert.deepEqual(await page.locator('.row-main b').evaluateAll((l) => l.filter((b) => b.style.visibility).length), 0);
  await tap(/^Prototype controls/); assert.ok(await page.getByLabel('Automatic sample responses').isVisible()); await shot('settings-testing');
  await page.goBack(); await wait(700);
  await tap(/^Account and lock/); assert.ok(await page.getByRole('button', { name: /Lock this app with a password/ }).isVisible()); await shot('settings-account-none');
  await page.getByRole('button', { name: 'Back' }).click(); await wait(700); await page.getByRole('button', { name: 'Back' }).click(); await wait(1200);
  assert.equal(await page.evaluate(() => location.hash), '#me', 'back leads to Me');

  // with less motion a page changes at once
  await page.evaluate(() => document.documentElement.classList.add('still'));
  await page.evaluate(() => { location.hash = '#settings'; }); await wait(200); await page.locator('[data-to="sound"]').click(); await wait(80);
  assert.equal(await page.locator('.settings').count(), 1);

  // the longest title fits the smallest phones
  for (const width of [320, 360]) {
    await page.setViewportSize({ width, height: 640 });
    const right = await page.locator('.settings h1').evaluate((el) => { el.textContent = 'Sound and notifications'; const r = document.createRange(); r.selectNodeContents(el); return r.getBoundingClientRect().right; });
    assert.ok(right <= width - 8, `the title ends at ${right} of ${width}`);
  }
  assert.deepEqual(errors, []);
  console.log('PASS: the gear opens Settings; each part has its own page; rows say what is chosen; looking at the sky does not change it; help stays on Me; no JS errors.');
} finally { await browser.close(); await new Promise((r) => server.close(r)); }
