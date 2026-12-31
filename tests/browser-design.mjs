// The moving parts of the design (D-114), in a real browser: going back slides, a sheet closes when its grip is
// pulled down, the main button of a lesson keeps its place, and the sun climbs with each step.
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
const sun = () => page.locator('.l-dawn').evaluate((el) => +el.style.getPropertyValue('--p'));
try {
  await page.goto(origin);
  await page.evaluate(async () => {
    const { S, save, flushSave } = await import('/js/store.js');
    Object.assign(S, { onboarded: true, role: 'seeker', keyAsked: true }); save(); flushSave();
  });
  await page.reload(); await wait(500);

  // back slides
  await page.evaluate(() => { location.hash = '#about'; }); await wait(1100);
  await page.locator('.icon-btn').first().click(); await wait(320);
  const name = await page.locator('.screen').evaluate((el) => getComputedStyle(el).animationName);
  assert.equal(name, 'popBack');
  await wait(900);

  // a sheet: a small pull springs back, a long pull closes it
  const pull = async (dy) => {
    const b = await page.locator('.sheet-grip').boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2;
    await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x, y + dy / 2); await wait(250);
    await page.mouse.move(x, y + dy); await page.mouse.up(); await wait(600);
  };
  await page.locator('.j-orb').click(); await wait(600);   // the sky sheet (a lantern now opens a page, D-123)
  await pull(40); assert.equal(await page.locator('.sheet').count(), 1, 'a small pull keeps the sheet');
  await pull(200); assert.equal(await page.locator('.sheet').count(), 0, 'a long pull closes it');

  // a lesson: the button stays, the sun climbs
  await page.evaluate(() => { location.hash = '#lesson-niyyah-1'; }); await wait(1100);
  const y0 = (await page.locator('.l-cta').boundingBox()).y, p0 = await sun();
  await page.evaluate(() => { const b = document.querySelector('.l-actions .btn-link'); b.hidden = false; b.textContent = 'Skip'; });
  assert.equal((await page.locator('.l-cta').boundingBox()).y, y0, 'the button does not move when Skip appears');
  await page.locator('.l-cta').click(); await wait(500);
  assert.ok(await sun() > p0, 'the sun climbed');
  assert.deepEqual(errors, []);
  console.log('PASS: going back slides; a sheet can be pulled down; the lesson button keeps its place; the sun climbs; no JS errors.');
} finally { await browser.close(); await new Promise((r) => server.close(r)); }
