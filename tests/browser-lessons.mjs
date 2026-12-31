// Every lesson of the Seven Lights, walked end to end in a phone-sized browser (0.12, D-98).
// No server needed. Checks the new story pages and the Qur'an and hadith passages, and that no step breaks.
//   node tests/browser-lessons.mjs            (SCREENSHOTS_DIR=… to keep pictures)
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { resolve, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../www');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ttf': 'font/ttf', '.webmanifest': 'application/manifest+json' };
const server = createServer(async (req, res) => {
  try {
    let file = resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://local').pathname));
    if (!file.startsWith(root + '/') && file !== root) throw Error();
    if (file === root) file = resolve(root, 'index.html');
    res.setHeader('Content-Type', types[extname(file)] || 'application/octet-stream');
    res.end(await readFile(file));
  } catch { res.statusCode = 404; res.end(); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ headless: true, executablePath: process.env.BROWSER_EXECUTABLE || undefined, args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const wait = (ms) => page.waitForTimeout(ms);
const shots = new Set();
const shot = async (n) => {
  if (!process.env.SCREENSHOTS_DIR || shots.has(n)) return;
  shots.add(n);
  await mkdir(process.env.SCREENSHOTS_DIR, { recursive: true });
  await page.screenshot({ path: resolve(process.env.SCREENSHOTS_DIR, n + '.png') });
};
const cta = () => page.locator('.l-cta').click();

try {
  await page.goto(origin);
  await page.evaluate(async () => {
    const { S, save } = await import('/js/store.js');
    Object.assign(S, { onboarded: true, profile: { handle: 'Quiet Jasmine', gender: 'man', age: '25–29', region: 'Lahore' }, demo: { unlockAll: true }, admin: true, taaruf: { ...S.taaruf, done: true } });
    save();
  });
  await page.reload();
  // both paths (D-104, D-108): the seven lights, then the married path's own lessons
  const J = await import('../www/js/content/journey.js');
  const [part, parts] = (process.env.LESSONS_PART || '1/1').split('/').map(Number);   // LESSONS_PART=2/4: the second quarter only, to run quarters side by side
  const LESSONS = [...J.LESSONS, ...J.MARRIED_LIGHTS.flatMap((l) => l.lessons).filter((l) => !J.LESSONS.includes(l))]
    .filter((_, i) => i % parts === part - 1);
  let stories = 0, verses = 0;
  for (const lesson of LESSONS) {
    await page.goto(origin + '/#lesson-' + lesson.id); await wait(500);
    for (let guard = 0; guard < 60; guard++) {
      await wait(350);
      const cls = await page.locator('.l-step').getAttribute('class');
      if (cls.includes('done')) break;
      const kind = (cls.match(/st-(\w+)/) || [])[1];
      if (kind === 'story') {
        stories++;
        const n = await page.locator('.sy-dots i').count() || 1;
        for (let k = 0; k < n; k++) {
          assert.ok(await page.locator('.sy-page').count(), 'a story page is shown');
          await shot(`${lesson.id}-story-p${k + 1}`);
          await cta(); await wait(450);
        }
      } else if (kind === 'verse') {
        verses++;
        assert.equal(await page.locator('.vr-ar[dir="rtl"]').count() > 0, true, 'the Arabic is shown right to left');
        await shot(`${lesson.id}-verse`); await cta();
      } else if (kind === 'read' || kind === 'breathe') {
        if (await page.locator('.vr').count()) await shot(`${lesson.id}-read-passage`);
        await cta();
      } else if (kind === 'flip') {
        const n = Math.max(1, await page.locator('.st-flip .dots i').count());
        for (let k = 0; k < n; k++) { await page.locator('.fc').click(); await wait(500); await cta(); await wait(250); }
      } else if (kind === 'choice') { await page.locator('.opts .opt').first().click(); await wait(300); await cta(); }
      else if (kind === 'multi') { await page.locator('.opts .opt').first().click(); await cta(); await wait(300); await cta(); }
      else if (kind === 'sort') {
        const n = await page.locator('.st-sort .dots i').count();
        for (let k = 0; k < n; k++) {
          if (k === 0 && await page.locator('.so-card .hl-ap').count()) await shot(`${lesson.id}-sort-colours`);
          await page.locator('.so-bucket').first().click(); await wait(2000);
        }
        await cta();
      } else if (kind === 'order') {
        const n = await page.locator('.or-row').count();
        for (let k = 0; k < n; k++) await page.locator('.or-row:not(.picked)').first().click();
        await cta(); await wait(300); await cta();
      } else if (kind === 'build') {
        const n = await page.locator('.bu-slot').count();
        for (let k = 0; k < n; k++) await page.locator('.bu-chip:not(.used)').first().click();
        await cta(); await wait(300); await cta();
      } else if (kind === 'poll') { await page.locator('.opts .opt').first().click(); await wait(200); await cta(); }
      else if (kind === 'scale') { await page.evaluate(() => { const i = document.querySelector('.sc-range'); i.value = 30; i.dispatchEvent(new Event('input', { bubbles: true })); }); await wait(200); await cta(); }
      else if (kind === 'reflect') { await page.locator('.l-actions .btn-link').click(); }
      else throw new Error('Unknown step: ' + cls);
    }
    assert.ok((await page.locator('.l-step').getAttribute('class')).includes('done'), `${lesson.id} reaches its end`);
  }
  // every story and passage step of both paths was shown (10 and 8 on the seven lights alone, 0.12)
  const count = (t) => LESSONS.flatMap((l) => l.steps).filter((s) => s.t === t).length;
  assert.equal(stories, count('story'), 'every story');
  assert.equal(verses, count('verse'), 'every passage step');
  // A story can be read backwards too.
  await page.goto(origin + '/#lesson-aaina-3'); await wait(600);
  await cta(); await wait(450);
  await page.getByRole('button', { name: 'Back a page', exact: true }).click(); await wait(450);
  assert.equal(await page.locator('.sy-dots i.now').count(), 1);
  assert.equal(await page.locator('.sy-dots i').first().getAttribute('class'), 'now', 'back on the first page');
  await page.setViewportSize({ width: 320, height: 700 }); await wait(300);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scroll at 320px');
  assert.deepEqual(errors, []);
  console.log(`PASS: all ${LESSONS.length} lessons walked; ${stories} stories page by page, ${verses} passage steps, colour marks; back a page; 320px; no JS errors.`);
} finally { await browser.close(); await new Promise((r) => server.close(r)); }
