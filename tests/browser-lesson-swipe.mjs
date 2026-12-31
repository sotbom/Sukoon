// Swiping between the cards of a lesson, with real touches in a phone-sized browser (D-122).
// No server needed.   node tests/browser-lesson-swipe.mjs   (SCREENSHOTS_DIR=… to keep pictures)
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
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
page.setDefaultTimeout(4000);
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const cdp = await page.context().newCDPSession(page);
const wait = (ms) => page.waitForTimeout(ms);
const shot = async (n) => {
  if (!process.env.SCREENSHOTS_DIR) return;
  await mkdir(process.env.SCREENSHOTS_DIR, { recursive: true });
  await page.screenshot({ path: resolve(process.env.SCREENSHOTS_DIR, n + '.png') });
};
// one finger from (x, y), moved by (dx, dy)
async function finger(x, y, dx, dy, steps = 8) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  for (let i = 1; i <= steps; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + dx * i / steps, y: y + dy * i / steps }] }); await wait(12); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await wait(550);
}
const swipeBack = (y = 420) => finger(110, y, 180, 6);
const swipeOn = (y = 420) => finger(290, y, -180, 6);
const cta = async () => { await page.locator('.l-cta').tap(); await wait(500); };
const at = () => page.evaluate(() => [...document.querySelectorAll('.l-beads i')].findIndex((b) => b.className === 'now'));
const glow = () => page.evaluate(() => [...document.querySelectorAll('.l-glow')].map((e) => (e.matches('.l-cta') ? 'cta' : e.matches('.l-actions .btn-link') ? 'skip' : e.tagName === 'TEXTAREA' ? 'textarea' : e.classList[0])));
const toastText = () => page.locator('#toast').textContent();
const kind = async () => ((await page.locator('.l-step').getAttribute('class')).match(/st-(\w+)/) || [])[1];

// a small lesson with one card of each kind that behaves differently
async function open(steps) {
  await page.evaluate(async (list) => {
    const { LESSONS } = await import('/js/content/journey.js');
    LESSONS[0].steps.splice(0, 99, ...list);
    location.hash = '#journey';
  }, steps);
  await wait(400);
  await page.evaluate(async () => { const { LESSONS } = await import('/js/content/journey.js'); location.hash = '#lesson-' + LESSONS[0].id; });
  await wait(700);
}

try {
  await page.goto(origin);
  await page.evaluate(async () => {
    const { S, save } = await import('/js/store.js');
    Object.assign(S, { onboarded: true, profile: { handle: 'Quiet Jasmine', gender: 'man', age: '25–29', region: 'Lahore' }, demo: { unlockAll: true }, admin: true, taaruf: { ...S.taaruf, done: true } });
    save();
  });
  await page.reload(); await wait(500);
  const read = (t) => ({ t: 'read', art: 'lantern', title: t, body: '<p>' + 'Some words to read. '.repeat(90) + '</p>' });
  await open([
    read('One'),
    { t: 'story', title: 'A story', pages: [{ title: 'P1', html: '<p>a</p>' }, { title: 'P2', html: '<p>b</p>' }] },
    { t: 'choice', q: 'Pick', opts: ['Right', 'Wrong'], a: 0, why: 'Because.' },
    { t: 'poll', q: 'Which?', save: 'swipe_test', opts: [['a', 'Aa'], ['b', 'Bb']], note: 'Fine.' },
    { t: 'reflect', key: 'swipe-note', title: 'Write', prompt: 'What stayed with you?' },
    read('Last'),
  ]);

  // The first card: nothing behind it, and forward only with the button.
  await swipeBack(); assert.equal(await at(), 0, 'no card before the first');
  await swipeOn(); assert.equal(await at(), 0, 'a swipe never passes the furthest card');
  assert.deepEqual(await glow(), ['cta']); assert.match(await toastText(), /Continue/);
  await wait(2700); assert.deepEqual(await glow(), [], 'the glow is only for a while');
  // Up and down still scrolls, and does not turn the card.
  await finger(200, 600, 10, -260); assert.ok(await page.evaluate(() => document.querySelector('.l-body').scrollTop) > 50, 'the card scrolls');
  assert.equal(await at(), 0);

  // A story: its pages come first.
  await cta(); await swipeOn();
  assert.equal(await page.locator('.sy-h').textContent(), 'P1', 'an unread page needs its button'); assert.deepEqual(await glow(), ['cta']);
  await cta(); await swipeBack(); assert.equal(await page.locator('.sy-h').textContent(), 'P1');
  await swipeOn(); assert.equal(await page.locator('.sy-h').textContent(), 'P2');
  await cta();

  // A question: a swipe that starts on an answer does not choose it.
  assert.equal(await kind(), 'choice');
  const box = await page.locator('.opt').first().boundingBox();
  await swipeOn(box.y + box.height / 2);
  assert.equal(await page.locator('.opt.right, .opt.wrong').count(), 0, 'not chosen by the swipe');
  assert.deepEqual(await glow(), ['opt', 'opt']); assert.match(await toastText(), /Choose an answer first/);
  await page.locator('.opt').first().tap(); await wait(300);
  await swipeBack(box.y + box.height / 2); assert.equal(await page.locator('.sy-h').textContent(), 'P2', 'back into the story, on its last page');
  await swipeOn(); assert.equal(await kind(), 'choice');
  assert.equal(await page.locator('.opt.right').count(), 1, 'the answer is still there');
  assert.equal(await page.locator('.l-fb.show').count(), 1, 'and its explanation');
  await cta();

  // A choice about oneself: kept by the button only, and a change on the way back is never lost quietly.
  await swipeOn(); assert.deepEqual(await glow(), ['opt', 'opt', 'skip']);
  await page.locator('.opt').first().tap(); await cta();
  assert.equal(await kind(), 'reflect');
  await swipeBack(); await page.locator('.opt').nth(1).tap(); await wait(200);
  await swipeOn(); assert.equal(await kind(), 'poll', 'an unkept change stays'); assert.match(await toastText(), /keep your change/);
  await cta(); assert.equal(await kind(), 'reflect');
  assert.equal(await page.evaluate(async () => (await import('/js/store.js')).S.answers.swipe_test), 'b');

  // A note: write or skip, and both buttons glow.
  await swipeOn(); assert.deepEqual(await glow(), ['textarea', 'cta', 'skip']); assert.match(await toastText(), /Write a few lines.*Skip for now/);
  await wait(500); await shot('swipe-note-glow');
  await page.locator('textarea').fill('A line I wrote.');
  await swipeBack(600); assert.equal(await kind(), 'poll');
  await swipeOn(); assert.equal(await page.locator('textarea').inputValue(), 'A line I wrote.', 'the note is still there');
  await swipeOn(600); assert.deepEqual(await glow(), ['cta'], 'written: only the save button glows');
  await cta(); assert.equal(await at(), 5);

  // All the way back and forward again; then the phone's own back gesture.
  for (let k = 0; k < 6; k++) await swipeBack(620);
  assert.equal(await at(), 0, 'back to the very first card');
  assert.equal(await page.locator('.l-beads i.done').count(), 5, 'the beads remember how far');
  for (let k = 0; k < 6; k++) await swipeOn(620);
  assert.equal(await at(), 5);
  const sys = () => page.evaluate(() => document.querySelector('.screen.lesson').onBack());
  assert.equal(await sys(), true); assert.equal(await at(), 4);
  await swipeOn(620);
  await cta(); assert.equal(await page.locator('.l-step.done').count(), 1, 'the lesson ends');
  assert.match(await page.locator('.done-list').textContent(), /1 reflection saved/, 'a note visited twice is one note');
  assert.equal(await sys(), false, 'after the end, back leaves the lesson');
  await swipeBack(); assert.equal(await page.locator('.l-step.done').count(), 1);
  assert.deepEqual(errors, []);
  console.log('PASS: swipe back and forward, a stop and a glow at the furthest card, stories, answers, notes, scrolling, the back gesture; no JS errors.');
} catch (e) { await shot('failed'); throw e;
} finally { await browser.close(); await new Promise((r) => server.close(r)); }
