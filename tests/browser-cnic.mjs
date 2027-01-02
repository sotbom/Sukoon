// The card check (D-126) on a phone-sized screen, with a pretend camera. The reader is replaced by one that gives the
// answers each step needs, because its files are in the APK and not in www/. With CARD_READER=<folder made by
// tools/card-files.mjs> and CARD_PICTURES=<front.jpg,back.jpg,woman|man>, the real reader is used instead.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../www'), real = process.env.CARD_READER;
const pictures = (process.env.CARD_PICTURES || '').split(',');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ttf': 'font/ttf', '.woff2': 'font/woff2' };
const STUB = `let n = 0; const good = { number: 'ok', gender: 'ok', person: 'ok', adult: 'ok', dates: 'ok', current: 'ok', code: 'ok', second: 'ok', place: 'ok', colour: 'ok', shine: 'ok' }, numbers = { front: {}, colour: .9, tilt: { seen: 20, lost: 0, sides: { left: 3, right: 3, top: 3, bottom: 3 }, far: { left: 1.2, right: 1.1, top: 1, bottom: 1.3 }, flag: .1, others: [.01, .01, .02], colours: { flat: [.3, .38], left: [.39, .35] } } }; let bad = false;
self.onmessage = ({ data }) => { const d = data; let a = true;
  if (d.what === 'tilt') { if (d.seen.flag !== .1) bad = true; return self.postMessage({ id: d.id, answer: true }); }
  if (d.what !== 'start' && (bad || d.pic.width < 300 || d.corners.length !== 4)) return self.postMessage({ id: d.id, error: 'bad picture' });
  if (d.what === 'front') a = { read: d.pic.data[0] > 0 };
  if (d.what === 'back') a = n++ === 0 && d.pic.data[0] !== 255 ? { steps: { ...good, code: 'unread', second: 'unread' }, result: 'unread', codeFound: false } : d.pic.data[0] === 255 && d.pic.data[1] === 0 ? { steps: { ...good, shine: 'no' }, result: 'original', codeFound: true, numbers } : { steps: good, result: 'ok', codeFound: true, numbers };
  self.postMessage({ id: d.id, answer: a }); };`;
// The watcher: a side is done every 5 pictures, except the bottom, which never is: it has to be left out by hand.
const EYE = `let n = 0, ok = false; self.onmessage = ({ data: d }) => { if (d.what === 'first') ok = d.corners.length === 4 && d.pic.width > 300 && d.pic.width <= 900;
  const done = ['left', 'right', 'top'].slice(0, n / 5 | 0); if (d.what === 'next') { n++; if (d.frame?.length !== 4) ok = false; }
  self.postMessage({ id: d.id, answer: d.what === 'next' ? { seen: true, done, lean: {} } : d.what === 'result' ? { flag: ok ? .1 : 0 } : true }); };`;
const server = createServer(async (req, res) => {
  try {
    const path = new URL(req.url, 'http://local').pathname;
    if (!real && path === '/js/card-worker.js') { res.setHeader('Content-Type', 'text/javascript'); return res.end(STUB); }
    if (!real && path === '/js/card-tilt-worker.js') { res.setHeader('Content-Type', 'text/javascript'); return res.end(EYE); }
    if (path.startsWith('/card-reader/')) return res.end(real ? await readFile(resolve(real, path.slice(13))) : 'x');
    if (/^\/film\d+$/.test(path)) return res.end(await readFile(process.env.CARD_FILM + path.slice(5) + '.jpg'));
    if (/^\/picture[01]$/.test(path)) return res.end(await readFile(pictures[path.slice(-1)]));
    const file = resolve(root, '.' + (path === '/' ? '/index.html' : path));
    if (!file.startsWith(root + '/')) throw Error();
    const body = await readFile(file);
    res.setHeader('Content-Type', types[extname(file)] || 'application/octet-stream'); res.end(body);
  } catch { res.statusCode = 404; res.end(); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const origin = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({ headless: true, executablePath: process.env.BROWSER_EXECUTABLE || undefined, args: ['--no-sandbox'] });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, serviceWorkers: 'block' });
const page = await context.newPage();
const errors = [], away = []; page.on('pageerror', (e) => errors.push(e.message));
page.on('request', (r) => { if (!r.url().startsWith(origin) && !/^(blob|data):/.test(r.url())) away.push(r.url()); });
const wait = (ms) => page.waitForTimeout(ms);
const shot = async (name) => { if (process.env.SCREENSHOTS_DIR) await page.screenshot({ path: resolve(process.env.SCREENSHOTS_DIR, name + '.png') }); };
// A camera that shows a drawing, held upright like a phone.
await page.addInitScript(({ real }) => {
  const c = document.createElement('canvas'); c.width = 1440; c.height = 2560;
  window.__camera = { open: 0, torch: false, leftOn: 0, deny: false, side: 0, pics: [] };
  const draw = () => { const x = c.getContext('2d'), p = window.__camera.pics[window.__camera.side]; if (window.__camera.red) { x.fillStyle = '#f00'; x.fillRect(0, 0, 1440, 2560); } else if (window.__camera.film && document.querySelector('.cn-guide')) { const f = window.__camera.film; x.drawImage(f[((window.__camera.at = (window.__camera.at ?? 0) + .12) | 0) % f.length], ...window.__camera.pics[0].at); } else if (window.__camera.blank) { x.fillStyle = '#000'; x.fillRect(0, 0, 1440, 2560); } else if (p) x.drawImage(p.img, ...p.at); else { x.fillStyle = '#566'; x.fillRect(0, 0, 1440, 2560); x.fillStyle = '#dec'; x.fillRect(100, 750, 1240, 780); } };
  setInterval(draw, 50);
  const md = { getUserMedia: async (o) => {
    window.__camera.asked = o;
    if (window.__camera.deny) throw new DOMException('no', 'NotAllowedError');
    const s = c.captureStream(15); window.__camera.open++; const t = s.getVideoTracks()[0], stop = t.stop.bind(t);
    const cam = window.__camera;
    // A torch like a phone's: slow to answer, and it stays on when the camera is stopped while it is lit (V-16).
    t.getCapabilities = () => ({ torch: true });
    t.applyConstraints = async (k) => { await new Promise((ok) => setTimeout(ok, 120)); if (t.readyState === 'live') cam.torch = k.advanced[0].torch; };
    t.stop = () => { cam.open--; if (cam.torch) cam.leftOn++; stop(); }; return s;
  } };
  Object.defineProperty(navigator, 'mediaDevices', { value: md });
}, { real: !!real });
const camera = (f) => page.evaluate(f);
const heading = () => page.locator('.cn-say h2').innerText();
const skipLast = async () => { await page.getByText('Now towards you').waitFor(); await page.getByRole('button', { name: 'Skip this side' }).click({ timeout: 12000 }); };
const press = async () => { await page.waitForFunction(() => { const b = document.querySelector('.cn-press'); return b && !b.disabled; }); await wait(200); await page.getByRole('button', { name: 'Take the picture' }).click(); };
try {
  await page.goto(origin);
  await page.evaluate(async (gender) => {
    const { S, save, flushSave } = await import('/js/store.js');
    S.profile.handle = 'Quiet Jasmine'; S.profile.gender = gender;
    Object.assign(S, { onboarded: true, role: 'seeker', keyAsked: true, access: { may_unlock: false } }); save(); flushSave();
  }, pictures[2] || 'woman');
  await page.reload(); await wait(400);
  await page.evaluate(() => { location.hash = '#cnic'; }); await wait(800);
  assert.equal(await heading(), 'Not open yet', 'only admins and testers');
  await page.evaluate(async () => { const { S, save, flushSave } = await import('/js/store.js'); S.access = { may_unlock: true }; save(); flushSave(); location.hash = '#settings-testing'; }); await wait(900);
  await page.getByRole('button', { name: /^Check my card/ }).click(); await wait(900);
  assert.equal(await page.locator('input[type=file]').count(), 0, 'no way to choose a saved picture'); await shot('cnic-start');

  // no permission: said plainly, and it can be tried again
  await camera(() => { window.__camera.deny = true; });
  await page.getByRole('button', { name: 'Start' }).click(); await wait(300);
  assert.equal(await heading(), 'Sukoon may not use the camera');
  await camera(() => { window.__camera.deny = false; });
  await page.getByRole('button', { name: 'Try again' }).click();

  if (real) await page.evaluate(async ({ at, film }) => {
    for (const i of [0, 1]) { const img = new Image(); img.src = '/picture' + i; await img.decode(); window.__camera.pics.push({ img, at: at[i] }); }
    if (film) window.__camera.film = await Promise.all(Array.from({ length: 24 }, async (_, i) => { const img = new Image(); img.src = '/film' + i; await img.decode(); return img; }));
  }, { at: JSON.parse(process.env.CARD_AT), film: !!process.env.CARD_FILM });
  await page.getByRole('button', { name: 'Start' }).click(); await wait(500);
  // the frame is on the screen, whole, and the camera fills it
  const box = await page.locator('.cn-frame').boundingBox(), cam = await page.locator('.cn-cam').boundingBox();
  assert.ok(box.x >= 0 && box.x + box.width <= 390 && cam.y === 0 && cam.height === 844, 'the camera fills the screen'); await shot('cnic-front');
  assert.equal(await camera(() => window.__camera.asked.video.facingMode.ideal), 'environment');
  const t0 = Date.now();
  await press();
  await page.getByText('Move the phone to the left').waitFor(); await wait(1000); await shot('cnic-left');
  assert.equal(await page.locator('.cn-mini').count(), 1, 'a small card shows how');
  await page.getByText('Now over the top edge').waitFor({ timeout: 30000 }).catch((e) => { if (!real) throw e; }); await wait(900); await shot('cnic-top');
  if (!real) await skipLast();
  await page.getByText('Now the back').waitFor({ timeout: 60000 }); await camera(() => { window.__camera.side = 1; }); await wait(1100); await shot('cnic-back'); assert.equal(await page.locator('.cn-mini.turn').count(), 1, 'a small card turns over');
  await page.getByRole('button', { name: 'Light', exact: true }).click(); await wait(200); assert.equal(await camera(() => window.__camera.torch), true);
  await press(); await wait(50);
  const t1 = Date.now();
  await page.locator('.cn-steps').waitFor({ timeout: 60000 }); await wait(400);
  assert.equal(await camera(() => window.__camera.open), 0, 'the camera is off when the result shows');
  if (real) { await page.getByRole('button', { name: 'Copy numbers: the original' }).click(); await wait(200); console.log(await page.locator('.cn-numbers').innerText().catch(() => page.evaluate(() => navigator.clipboard.readText()))); }
  if (real) { console.log('front + back', Date.now() - t0, 'ms; waited after the back', Date.now() - t1, 'ms;', await heading(), (await page.locator('.cn-steps').innerText()).replace(/\n+/g, ' ')); await shot('cnic-real'); }
  else {
    assert.equal(await heading(), 'The back was not clear'); await shot('cnic-again');
    // only the back is taken again
    await page.getByRole('button', { name: 'Take the back again' }).click(); await page.getByText('Now the back').waitFor(); await press();
    await page.getByText('Your card was read').waitFor(); await shot('cnic-ok');
    assert.equal(await page.locator('.cn-steps .ok').count(), 11);
    // the test numbers hold places and counts only
    await page.getByRole('button', { name: 'Copy numbers: the original' }).click(); await wait(200);
    assert.ok(!/[0-9]{5}/.test(await page.locator('.cn').innerText()), 'no long number');
    // it may be a copy: said without blame, and not refused during the trial
    await page.getByRole('button', { name: 'Done' }).click(); await wait(900); await page.evaluate(() => { location.hash = '#cnic'; }); await wait(700);
    await page.getByRole('button', { name: 'Start' }).click(); await press(); await skipLast(); await page.getByText('Now the back').waitFor(); await camera(() => { window.__camera.red = true; }); await wait(200); await press();
    await page.locator('.cn-steps').waitFor(); await shot('cnic-copy');
    assert.equal(await heading(), 'Read, but not sure it is the original', 'nobody is refused while the limits are guesses');
    await camera(() => { window.__camera.red = false; });
    await page.evaluate(() => { location.hash = '#me'; }); await wait(700);
    // a front that cannot be read is said at once, without waiting for the back
    await page.evaluate(() => { location.hash = '#cnic'; }); await wait(700); await camera(() => { window.__camera.blank = true; });
    await page.getByRole('button', { name: 'Start' }).click(); await wait(400); await press();
    await page.getByRole('button', { name: 'Take the front again' }).waitFor(); await wait(400); assert.equal(await camera(() => window.__camera.open), 0);
    await camera(() => { window.__camera.blank = false; }); await page.evaluate(() => { location.hash = '#me'; }); await wait(700);
    // leaving turns the camera off
    await page.evaluate(() => { location.hash = '#me'; }); await wait(700);
    await page.evaluate(() => { location.hash = '#cnic'; }); await wait(700);
    await page.getByRole('button', { name: 'Start' }).click(); await wait(400);
    assert.equal(await camera(() => window.__camera.open), 1);
    // another app comes in front, or the person leaves, with the light on
    await page.getByRole('button', { name: 'Light', exact: true }).click(); await wait(200);
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); delete document.hidden; }); await wait(400);
    assert.deepEqual(await camera(() => [window.__camera.open, window.__camera.torch]), [0, false], 'off behind another app');
    await page.getByRole('button', { name: 'Start' }).click(); await wait(400);
    await page.getByRole('button', { name: 'Light', exact: true }).click(); await wait(200); await page.getByRole('button', { name: 'Close the camera' }).click(); await wait(400);
    assert.deepEqual(await camera(() => [window.__camera.open, window.__camera.torch]), [0, false], 'off after closing');
    await page.getByRole('button', { name: 'Start' }).click(); await wait(400);
    await page.getByRole('button', { name: 'Light', exact: true }).click();   // and at once away: the order is still on its way
    await page.evaluate(() => { location.hash = '#me'; }); await wait(700);
    assert.equal(await camera(() => window.__camera.open), 0, 'the camera is off after leaving');
    assert.deepEqual(await camera(() => [window.__camera.torch, window.__camera.leftOn]), [false, 0], 'the light was off before every camera was let go');
    assert.ok(!(await page.evaluate(() => JSON.stringify(localStorage))).includes('"cnic'), 'nothing is kept');
  }
  assert.deepEqual(away, [], 'nothing is sent anywhere'); assert.deepEqual(errors, []);
  console.log('The card check works on a phone-sized screen.');
} catch (e) { await shot('cnic-failed'); throw e; } finally { await browser.close(); server.close(); }
