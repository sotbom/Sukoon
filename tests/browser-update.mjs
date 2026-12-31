// Updates inside the app, with patch notes (0.15.0, D-109): the sheet, its notes as text only, Later, Update now, and
// Settings › Check for updates. The plugins are a stand-in (window.__sukoonUpdate) and the server's answer is faked, so it
// runs without Android and without a server. Run: node tests/browser-update.mjs
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { resolve, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
const APP = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8')).version;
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
const errors = [], done = [];
const shot = async (page, n) => { if (process.env.SCREENSHOTS_DIR) { await mkdir(process.env.SCREENSHOTS_DIR, { recursive: true }); await page.screenshot({ path: resolve(process.env.SCREENSHOTS_DIR, n + '.png') }); } };

const H = 'a'.repeat(64);
const offer = (o = {}) => ({ version: '0.15.1', kind: 'web', url: 'https://x.supabase.co/storage/v1/object/public/app-updates/0.15.1/w.zip', sha256: H, bytes: 912000, required: false,
  notes: [
    { version: '0.15.1', date: '2026-12-22', notes: 'Kinder lesson screens.\n- Bigger text in Review\n- <b>not bold</b> stays as written' },
    { version: '0.15.0', date: '2026-12-21', notes: 'Sukoon can now update itself.' },
  ], ...o });

async function phone(answer) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: process.env.SCREENSHOTS_DIR ? 2 : 1 });
  page.on('pageerror', (e) => errors.push(e.message));
  const asked = [];
  await page.route('**/rest/v1/rpc/app_update', async (route) => {
    asked.push(JSON.parse(route.request().postData() || '{}'));
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(answer()) });
  });
  await page.addInitScript(() => {
    window.__updCalls = [];
    const c = (x) => window.__updCalls.push(x);
    window.__sukoonUpdate = {
      ready: async () => { c('ready'); return true; },
      appBuild: async () => 100161,
      onWebProgress: async (cb) => { setTimeout(() => cb(60), 10); return () => {}; },
      download: async (o) => { c('download:' + o.version + ':' + o.checksum.slice(0, 4)); await new Promise((r) => setTimeout(r, 150)); return { id: 'b1' }; },
      apply: async (id) => { c('apply:' + id); return true; },
      canApk: true,
      apkUri: async () => 'file:///cache/sukoon-update.apk',
      onApkProgress: async () => () => {},
      fetchApk: async () => true, readApk: async () => '', install: async () => true,
    };
  });
  await page.goto(origin);
  return { page, asked };
}
const calls = (page) => page.evaluate(() => window.__updCalls);

try {
  // ── 1. on opening: the sheet with every newer note, as text only ──
  let { page, asked } = await phone(() => offer());
  await page.waitForSelector('.sheet-title', { timeout: 6000 });
  assert.equal(await page.locator('.sheet-title').innerText(), 'A new version of Sukoon');
  assert.deepEqual(asked[0], { p_version: APP, p_native: 1 }, 'asks with its version and the level of its Android parts');
  assert.ok((await calls(page)).includes('ready'), 'tells the updater at once that this version started');
  const notes = await page.locator('.upd-notes').innerText();
  assert.ok(notes.includes('Version 0.15.1') && notes.includes('Version 0.15.0') && notes.includes('Bigger text in Review'));
  assert.equal(await page.locator('.upd-notes li').count(), 2, 'lines starting "- " are points');
  assert.equal(await page.locator('.upd-notes b').count(), 0, 'notes are text only');
  assert.ok(notes.includes('<b>not bold</b>'));
  assert.ok((await page.locator('.sheet-body').innerText()).includes('(912 KB)'));
  await shot(page, 'update-1-sheet');
  done.push('on opening: the sheet with every newer note, as text only');

  // ── 2. Later puts it aside for now ──
  await page.getByRole('button', { name: 'Later', exact: true }).click(); await page.waitForTimeout(400);
  assert.equal(await page.locator('.sheet-title').count(), 0);
  done.push('Later puts it aside');

  // ── 3. Update now: downloads with the checksum, then restarts ──
  await page.close();
  ({ page } = await phone(() => offer()));
  await page.waitForSelector('.sheet-title', { timeout: 6000 });
  await page.getByRole('button', { name: 'Update now', exact: true }).click();
  await page.waitForFunction(() => window.__updCalls.includes('apply:b1'), null, { timeout: 4000 });
  assert.deepEqual((await calls(page)).filter((c) => c !== 'ready'), ['download:0.15.1:aaaa', 'apply:b1']);
  await shot(page, 'update-2-restarting');
  done.push('Update now downloads with the checksum, saves and restarts');
  await page.close();

  // ── 4. a required update cannot be put aside; an APK says Android will ask ──
  ({ page } = await phone(() => offer({ kind: 'apk', required: true, bytes: 5200000 })));
  await page.waitForSelector('.sheet-title', { timeout: 6000 });
  assert.equal(await page.getByRole('button', { name: 'Later', exact: true }).count(), 0);
  const body = await page.locator('.sheet-body').innerText();
  assert.ok(body.includes('Android will ask you to confirm') && body.includes('(5.2 MB)') && body.includes('needed to keep using the app'));
  assert.ok(await page.getByRole('button', { name: 'Download and install', exact: true }).isVisible());
  await page.keyboard.press('Escape'); await page.mouse.click(195, 40); await page.waitForTimeout(400);
  assert.equal(await page.locator('.sheet-title').count(), 1, 'a tap outside does not close it');
  await shot(page, 'update-3-required-apk');
  done.push('a required APK update cannot be put aside');
  await page.close();

  // ── 5. Settings › Check for updates ──
  let answer = null;
  ({ page } = await phone(() => answer));
  await page.waitForTimeout(2600);
  assert.equal(await page.locator('.sheet-title').count(), 0, 'up to date: nothing shows');
  await page.getByRole('button', { name: /I am here to learn/ }).click(); await page.waitForTimeout(400);
  await page.getByRole('button', { name: /I am not married yet/ }).click(); await page.waitForTimeout(800);
  for (let i = 0; i < 3; i++) { await page.locator('.w-foot .btn-primary').click(); await page.waitForTimeout(450); }
  await page.getByRole('button', { name: 'A woman' }).click(); await page.waitForTimeout(200);
  await page.locator('.w-foot .btn-primary').click(); await page.waitForTimeout(800);
  const notNow = page.getByRole('button', { name: 'Not now', exact: true });
  if (await notNow.count()) { await notNow.click(); await page.waitForTimeout(900); }
  await page.evaluate(() => { location.hash = '#settings'; }); await page.waitForTimeout(900);
  const row = page.getByRole('button', { name: /Check for updates/ });
  assert.ok((await row.innerText()).includes('Version ' + APP));
  await row.click(); await page.waitForTimeout(500);
  assert.ok((await page.locator('#toast').innerText()).includes('up to date'));
  answer = offer();
  await row.click(); await page.waitForSelector('.sheet-title', { timeout: 3000 });
  done.push('Settings › Check for updates: up to date, then a new version');
  await page.close();

  assert.deepEqual(errors, [], 'no page errors');
  console.log('PASS ' + done.join('\nPASS '));
} finally {
  await browser.close(); server.close();
}
