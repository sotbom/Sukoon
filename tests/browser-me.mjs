// Me and the inbox without a server (0.22.0, D-120): what a person looking for a match sees, what a learner sees,
// a small phone, and the calm dot for ordinary news. The photos and the red inbox are in browser-photos.mjs.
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
const shot = async (name) => { if (process.env.SCREENSHOTS_DIR) await page.screenshot({ path: resolve(process.env.SCREENSHOTS_DIR, name + '.png') }); };
const me = async (change) => {
  await page.evaluate(async (c) => {
    const { S, save, flushSave } = await import('/js/store.js');
    const { LIGHTS, CARDS } = await import('/js/content/journey.js');
    S.cards = { [CARDS[0].id]: { box: 0, due: 0 } };   // one card is due, so there is ordinary news
    Object.assign(S, { onboarded: true, keyAsked: true }, c.S); Object.assign(S.profile, c.profile); Object.assign(S.share, c.share || {});
    for (const l of LIGHTS.slice(0, c.lights || 0)) for (const x of l.lessons) S.lessons[x.id] = { at: 1 };
    save(); flushSave();
  }, change);
  await page.evaluate(() => { location.hash = '#me'; }); await page.reload(); await wait(2200);
};
const end = () => page.locator('.me .scroll').evaluate((el) => { el.scrollTop = 9999; });
try {
  await page.goto(origin);
  await me({ S: { role: 'seeker', wali: { name: 'Abbu', relation: 'Father', phone: '03001234567' }, admin: true },
    profile: { handle: 'Quiet Jasmine', gender: 'woman', age: '25–29', region: 'Lahore', about: 'I teach maths and I am looking for a home where people speak gently.' }, share: { 'profile:about': true }, lights: 3 });
  const text = await page.locator('.screen.me').innerText();
  for (const gone of ['Messages from Sukoon', 'Notices', 'My photo\n', 'Sound']) assert.ok(!text.includes(gone), `no row "${gone}"`);
  for (const there of ['Quiet Jasmine', 'Woman · 25–29 · Lahore', 'See my card as others see it', '3 of 7 lights lit', 'people speak gently', 'On your card', '1 thing shown', 'Abbu', 'My wali, father']) assert.ok(text.includes(there), there);
  assert.equal(await page.locator('.in-btn .in-dot').count(), 1, 'ordinary news is a calm dot');
  assert.equal(await page.locator('.in-btn.red').count(), 0, 'red is only for the team');
  assert.ok(await page.locator('.mf-face').isDisabled(), 'without a photo there is nothing to turn');
  assert.ok(await page.locator('.me-id.ge-woman').isVisible(), 'the border says woman (D-119)');
  assert.equal(await page.locator('.me-id .ls-seg.on').count(), 3, 'the ring of lights has three lit pieces (D-121)');
  await page.locator('.me-id.is-rest').waitFor({ timeout: 4000 }); await wait(2600);
  assert.ok(await page.locator('.me-id .ls-thread').evaluate((e) => e.getBBox().width) > 115, 'and opens into beads while the screen rests');
  await shot('me-top'); await end(); await wait(200); await shot('me-end');
  // every way out of Me leads somewhere, and back
  for (const [name, hash] of [['See my card as others see it', '#preview'], [/^In my words/, '#profile'], [/^Tell me about you/, '#taaruf'], [/^My discovery card/, '#card'], ['Add my photos', '#photos'], ['Admin controls', '#admin'], [/^Inbox/, '#notices']]) {
    await page.getByRole('button', { name }).click(); await wait(500);
    assert.equal(await page.evaluate(() => location.hash), hash); await page.goBack(); await wait(500);
  }
  await page.getByRole('button', { name: /^Inbox/ }).click(); await wait(900);
  assert.ok((await page.locator('.notices').innerText()).includes('From Sukoon')); await page.goBack(); await wait(700);
  assert.equal(await page.locator('.in-dot').count(), 0, 'opened: the dot is gone');
  await page.getByRole('button', { name: 'If you need help' }).click(); await wait(500); assert.equal(await page.locator('.sheet').count(), 1); await page.reload(); await wait(1000);
  // night, and the smallest phone with a long name
  await page.evaluate(async () => { const { S, save } = await import('/js/store.js'); S.settings.sky = 'night'; S.profile.handle = 'Thoughtful Pomegranate 12'; save(); });
  await page.setViewportSize({ width: 320, height: 640 }); await page.reload(); await wait(1300); await shot('me-night-320');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.me .scroll *')].every((e) => e.closest('.mh-star') || e.closest('.mf-turn') || e.getBoundingClientRect().right <= innerWidth)), 'nothing is cut at 320');
  await end(); await wait(200); await shot('me-night-320-end');
  await page.setViewportSize({ width: 390, height: 844 });
  await me({ S: { role: 'learner', track: 'married', wali: null, admin: false, settings: { sound: true, calm: false, sky: 'day' } }, profile: { handle: 'Calm River' } });
  const learner = await page.locator('.screen.me').innerText();
  assert.ok(learner.includes('Why you are here: to learn')); assert.ok(!learner.includes('See my card') && !learner.includes('In my words'));
  assert.equal(await page.locator('.mf-cam').count(), 0, 'a learner is not offered photos'); await shot('me-learner');
  assert.deepEqual(errors, []);
  console.log('PASS: Me shows the person first; the inbox is an icon; every door opens; it fits 320px at night; a learner has no card or photos; no JS errors.');
} finally { await browser.close(); await new Promise((r) => server.close(r)); }
