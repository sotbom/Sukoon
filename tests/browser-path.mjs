// Browser walk-through for 0.3. Run it the same way as browser-smoke.mjs:
//   PLAYWRIGHT_MODULE=/path/to/playwright/index.mjs BROWSER_EXECUTABLE=/path/to/chrome node tests/browser-path.mjs
// Optional: SCREENSHOTS_DIR=out  saves a picture of each stage.
//
// Covers: first step on the path -> the profile conversation (taaruf) -> the card it writes -> changing an
// answer; then mutual interest -> seven lights -> "take it further?" -> wali approval -> conversation with
// seven pinned topics -> the final question -> families informed. Also: the conversation stays closed until
// both walis approve, the weekend slider (0.3.1), sound output is present and never clips, Stillness removes
// the mist, 320px layout.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { resolve, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fakeTurnstile, FAKE_TURNSTILE_TOKEN } from './supabase-shim.mjs';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../www');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png', '.ttf': 'font/ttf', '.webmanifest': 'application/manifest+json' };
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
const shot = async (name) => {
  if (!process.env.SCREENSHOTS_DIR) return;
  await mkdir(process.env.SCREENSHOTS_DIR, { recursive: true });
  await page.screenshot({ path: resolve(process.env.SCREENSHOTS_DIR, name + '.png') });
};
const hash = () => page.evaluate(() => location.hash);
const state = () => page.evaluate(() => JSON.parse(localStorage.getItem('sukoon.state.v1')));
const route = async (h) => { await page.goto(origin + '/' + h); await wait(700); };
const button = (name, scope = page) => scope.getByRole('button', { name, exact: true });
const done = [];

try {
  // ── 1. A new person: welcome, then the first step on the path ──
  await page.goto(origin); await wait(900);
  // 0.4: the app first asks who is holding the phone
  assert.equal(await page.locator('.role').count(), 2, 'first screen offers two roles');
  await shot('00-who-is-holding-this-phone');
  await page.getByRole('button', { name: /here for the matrimonial service/ }).click(); await page.waitForTimeout(500); await page.getByRole('button', { name: /I am looking for a match/ }).click(); await wait(900);
  for (let i = 0; i < 8 && !(await state())?.onboarded; i++) {
    if (await page.locator('.w-setup').count()) await page.locator('.w-setup .opt').first().click();
    await page.locator('.w-foot .btn-primary').click(); await wait(800);
  }
  assert.equal((await state()).onboarded, true);
  await wait(900);
  // 0.4: straight after the welcome, the sign-in ID and password are offered once. Skipped here; tested at the end.
  assert.match(await page.locator('.key-id b').innerText(), /^SK-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  await shot('00b-your-key');
  await button('Not now').click(); await wait(1500);
  await page.locator('.j-node.cur').click(); await wait(900);
  for (let guard = 0; guard < 30; guard++) {
    await wait(500);
    const cls = await page.locator('.l-step').getAttribute('class');
    if (cls.includes('done')) break;
    const kind = (cls.match(/st-(\w+)/) || [])[1];
    const cta = () => page.locator('.l-cta').click();
    if (kind === 'read') await cta();
    else if (kind === 'breathe') { await wait(1500); await cta(); }
    else if (kind === 'flip') { const n = Math.max(1, await page.locator('.st-flip .dots i').count()); for (let k = 0; k < n; k++) { await page.locator('.fc').click(); await wait(700); await cta(); await wait(300); } }
    else if (kind === 'choice') { await page.locator('.opts .opt').first().click(); await wait(400); await cta(); }
    else if (kind === 'sort') { const n = await page.locator('.st-sort .dots i').count(); for (let k = 0; k < n; k++) { await wait(300); await page.locator('.so-bucket').first().click(); await wait(2000); } await wait(400); await cta(); }
    else throw new Error('This test does not know the lesson step type: ' + cls);
  }
  await wait(1400);
  await shot('01-first-step-done');
  assert.equal((await page.locator('.l-cta').innerText()).trim(), 'Continue');
  await page.locator('.l-cta').click(); await wait(1200);
  assert.equal(await hash(), '#taaruf', 'after the first step the app opens the profile conversation by itself');
  done.push('first step leads into the profile conversation');

  // ── 2. Taaruf: answer every question by tapping and typing ──
  await shot('02-taaruf-intro');
  await button('Begin').click(); await wait(900);
  const texts = ['Final-year pharmacy student', 'Steady, a little bookish, and quick to laugh once I know someone.', 'Dinner cooked together, phones on the shelf, family close enough to drop in.'];
  let typed = 0, asked = 0;
  for (; asked < 30 && !(await page.locator('.tq-review').count()); asked++) {
    if (asked === 3) await shot('03-taaruf-question');
    if (await page.locator('.tq-text').count()) { await page.locator('.tq-text').fill(texts[typed++ % 3]); await button('Continue').click(); }
    else if (await button('Continue').isVisible()) { await page.locator('.tq-opt').nth(0).click(); await page.locator('.tq-opt').nth(1).click(); await button('Continue').click(); }
    else await page.locator('.tq-opt').nth(1).click();
    await wait(1500);
  }
  await wait(900);
  await shot('04-taaruf-review');
  let s = await state();
  assert.equal(asked, 14, 'fourteen questions, one at a time');
  assert.ok(s.profile.age && s.profile.region && s.profile.stage && s.profile.about && s.profile.hopes);
  for (const key of ['languages', 'family_now', 'occupation', 'education', 'work', 'living', 'relocate', 'children', 'marital']) assert.ok(s.answers[key] != null, key + ' answered');
  assert.equal(s.share.marital, false, 'the sensitive answer is off the card by default');
  assert.equal(s.share.family_now, true);
  assert.ok((await page.locator('.tq-line').count()) >= 14);
  await button('This is me').click(); await wait(1200);
  assert.equal(await hash(), '#journey');
  assert.equal((await state()).taaruf.done, true);
  assert.equal(await page.locator('.j-invite').count(), 0, 'the invitation disappears once the card is written');
  done.push('fourteen questions build the card');

  // ── 3. The card shows the answers, and each can be changed from there ──
  await route('#preview');
  const card = await page.locator('.prospect-public').textContent();
  assert.ok(card.includes('Final-year pharmacy student') && card.includes('Steady, a little bookish'));
  assert.ok(!/Divorced|Widowed|Never married/.test(card), 'marital status is not shown until switched on');
  await route('#card');
  await page.getByRole('button', { name: 'Change Family' }).click(); await wait(1000);
  assert.equal(await hash(), '#taaruf-family_now');
  await page.locator('.tq-opt').nth(3).click(); await wait(1900);
  assert.equal(await hash(), '#card');
  assert.equal((await state()).answers.family_now, 'spread');
  await shot('05-card');
  done.push('answers can be viewed and changed');

  // ── 4. Mutual interest, then the seven lights walked together ──
  await page.evaluate(async () => { const { S, save } = await import('/js/store.js'); S.profile.gender = 'woman'; S.demo.unlockAll = true; S.admin = true; S.demo.auto = true; S.people = { m1: 'mutual' }; save(); });
  await page.reload(); await wait(500);
  await route('#chat-m1');
  assert.equal(await hash(), '#mutual-m1', 'no conversation before the lights and the walis');
  for (let i = 0; i < 7; i++) {
    await page.locator('.tg-row.now .btn-primary').click(); await wait(500);
    await button('Prototype: use a sample answer').click();
    await button('Seal my answer').click(); await wait(1500);
    assert.equal(await page.locator('.tg-row.lit').count(), i + 1);
    if (i === 0) { await shot('06-first-light-opened'); assert.equal(await page.locator('.tg-row.lit .rv-ans').count(), 2, 'both answers open together'); }
  }
  assert.equal(await page.locator('.tg-row.far, .tg-row.now').count(), 0);
  done.push('seven lights, one question each, sealed then opened together');

  // ── 5. Take it further? -> wali -> approval on the wali's screen ──
  await page.locator('#stage').scrollIntoViewIfNeeded(); await shot('07-take-it-further');
  // 0.3.2: this card once laid out in columns and ran off the screen. It must be stacked rows with a wide button.
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 740 }); await wait(250);
    const box = await page.evaluate(() => { const c = document.querySelector('#stage'), kids = [...c.children].map((k) => k.getBoundingClientRect()), b = c.querySelector('.btn-big').getBoundingClientRect(); return { stacked: kids.every((k, i) => i === 0 || k.top >= kids[i - 1].bottom - 1), share: b.width / c.getBoundingClientRect().width, inside: b.left >= 0 && b.right <= innerWidth, fits: document.documentElement.scrollWidth <= innerWidth }; });
    assert.ok(box.stacked && box.inside && box.fits && box.share > 0.75, `"take it further" card is stacked and on screen at ${width}px: ${JSON.stringify(box)}`);
  }
  await page.setViewportSize({ width: 390, height: 844 }); await wait(250);
  await button('Yes, I would like to').click(); await wait(3600);
  await page.getByLabel('Wali’s name').fill('Abbu');
  await page.getByLabel('Wali’s mobile number').fill('123');
  await button('Ask my wali to approve').click(); await wait(300);
  assert.ok(!(await state()).wali, 'a wali needs a usable phone number');
  await page.getByLabel('Wali’s mobile number').fill('0300 0000000');
  await shot('08-wali-form');
  await button('Ask my wali to approve').click(); await wait(600);
  await route('#chat-m1');
  assert.equal(await hash(), '#mutual-m1', 'still closed while the wali has not answered');
  await page.locator('#stage summary').click();
  await button('Prototype: open the wali’s screen').click(); await wait(1200);
  assert.equal(await hash(), '#wali-m1');
  await shot('09-wali-screen');
  await button('I approve this conversation').click(); await wait(900);
  await route('#chat-m1');
  assert.equal(await hash(), '#mutual-m1', 'one wali is not enough');
  await wait(3600);
  assert.equal((await state()).shared.m1.peerWali, 'approved');
  done.push('conversation stays closed until both walis approve');

  // ── 6. The conversation: seven pinned topics, suggested questions, sample replies ──
  await button('Open the conversation').click(); await wait(2600);
  assert.equal(await hash(), '#chat-m1');
  assert.equal(await page.locator('.pin').count(), 7);
  await page.locator('.pin').nth(4).click(); await wait(600);
  await shot('10-topic-sheet');
  assert.ok((await page.locator('.ask').count()) >= 2, 'each pinned topic suggests questions');
  const asking = (await page.locator('.ask').first().innerText()).trim();
  await page.locator('.ask').first().click(); await wait(400);
  assert.equal(await page.locator('.ch-compose textarea').inputValue(), asking);
  await page.locator('.ch-send').click(); await wait(5200);
  assert.equal(await page.locator('.ch-msg.me').count(), 1);
  assert.equal(await page.locator('.ch-msg.them').count(), 2, 'greeting plus one sample reply');
  await page.locator('.ch-compose textarea').fill('JazakAllah khair.'); await page.locator('.ch-send').click(); await wait(2600);
  await shot('11-conversation');
  assert.equal(await page.locator('.ch-done').isVisible(), false);
  for (let i = 0; i < 7; i++) {
    await page.locator('.pin').nth(i).click(); await wait(450);
    await page.locator('.sheet .talk-row .switch').check(); await wait(900);
  }
  assert.equal(await page.locator('.pin.on').count(), 7);
  await button('Continue', page.locator('.ch-done')).click(); await wait(1200);
  done.push('conversation with seven pinned topics');

  // ── 7. The final question, and the families ──
  assert.equal(await hash(), '#decide-m1');
  await shot('12-the-question');
  await button('Yes, I do').click(); await wait(4600);
  assert.equal(await hash(), '#mutual-m1');
  const fam = await page.locator('#stage').innerText();
  assert.ok(fam.includes('Both of you said yes') && fam.includes('Your walis have been told') && fam.includes('Abbu'));
  await shot('13-families');
  // the wali can still withdraw, and that closes the conversation
  await route('#wali-m1');
  await button('Withdraw my approval').click(); await wait(400);
  await button('Withdraw approval').click(); await wait(1200);
  await route('#chat-m1');
  assert.equal(await hash(), '#mutual-m1', 'a withdrawn approval closes the conversation');
  done.push('both say yes -> walis informed; a wali can withdraw');

  // ── 7b. The weekend slider: graded words, a scene and a sound that blend as it moves ──
  await route('#lesson-aaina-2');
  for (let guard = 0; guard < 12; guard++) {
    const cls = await page.locator('.l-step').getAttribute('class');
    if (cls.includes('st-scale')) break;
    if (cls.includes('st-flip')) { const n = Math.max(1, await page.locator('.st-flip .dots i').count()); for (let k = 0; k < n; k++) { await page.locator('.fc').click(); await wait(700); await page.locator('.l-cta').click(); await wait(300); } }
    else if (cls.includes('st-poll')) { await page.locator('.opts .opt').first().click(); await wait(300); await page.locator('.l-cta').click(); }
    else await page.locator('.l-cta').click();
    await wait(700);
  }
  assert.ok((await page.locator('.l-step').getAttribute('class')).includes('st-scale'));
  assert.equal(await page.locator('.wk svg').count(), 1, 'the weekend slider has its scene');
  const slide = async (v) => { await page.evaluate((v) => { const i = document.querySelector('.sc-range'); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); }, v); await wait(500); return (await page.locator('.sc-say').innerText()).trim(); };
  const layer = (sel) => page.evaluate((sel) => +getComputedStyle(document.querySelector(sel)).opacity, sel);
  assert.equal(await slide(0), 'Almost always quiet, at home');
  assert.ok((await layer('.wk-night')) > 0.9 && (await layer('.wk-lights')) === 0, 'far left is night');
  await shot('14-weekend-quiet');
  assert.equal(await slide(38), 'Usually quiet, with a plan now and then');
  assert.equal(await slide(50), 'A balance: some quiet, some company');
  assert.ok((await layer('.wk-night')) === 0 && (await layer('.wk-warm')) === 0, 'the middle is dusk, neither night nor party');
  assert.equal(await slide(100), 'Almost always full of people and plans');
  assert.ok((await layer('.wk-warm')) > 0.9 && (await layer('.wk-lights')) > 0.9 && (await layer('.wk-stars')) === 0, 'far right is the gathering');
  await shot('15-weekend-full');
  const heard = await page.evaluate(async () => {
    const { ambience, probe } = await import('/js/sound.js');
    const p = probe(); if (!p || !ambience.playing) return null;
    const an = p.analyser, hz = p.ctx.sampleRate / an.fftSize, fd = new Float32Array(an.frequencyBinCount), td = new Float32Array(an.fftSize);
    const input = document.querySelector('.sc-range');
    const at = async (v) => {
      input.value = v; input.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 2200));
      let high = 0, voice = 0, peak = 0; const t0 = performance.now();
      while (performance.now() - t0 < 3000) {
        an.getFloatFrequencyData(fd); an.getFloatTimeDomainData(td);
        for (let i = 0; i < fd.length; i++) { const f = i * hz, pw = 10 ** (fd[i] / 10); if (f >= 3500 && f < 9000) high += pw; else if (f >= 180 && f < 3200) voice += pw; }
        for (const x of td) peak = Math.max(peak, Math.abs(x));
        await new Promise((r) => setTimeout(r, 30));
      }
      return { highShare: high / (high + voice), peak };
    };
    return { quiet: await at(0), busy: await at(100) };
  });
  if (heard) {
    assert.ok(heard.quiet.highShare > 0.1 && heard.busy.highShare < 0.02, `crickets at the quiet end, voices at the busy end (${heard.quiet.highShare.toFixed(2)} vs ${heard.busy.highShare.toFixed(3)})`);
    assert.ok(heard.quiet.peak > 0.01 && heard.quiet.peak < 0.9 && heard.busy.peak > 0.01 && heard.busy.peak < 0.9, 'audible, not clipping');
  }
  await button('Continue').click(); await wait(1500);
  assert.equal(await page.evaluate(async () => (await import('/js/sound.js')).ambience.playing), false, 'the ambience stops when the step is left');
  assert.equal((await state()).answers.social, 100);
  done.push('weekend slider blends words, scene and sound' + (heard ? '' : ' (sound not measured: no audio context)'));

  // ── 8. Sound: present, never clipping, silent when switched off ──
  await route('#me');
  await page.mouse.click(195, 60); await wait(200);
  const sound = await page.evaluate(async () => {
    const { sfx, probe, setSound } = await import('/js/sound.js');
    const p = probe(); if (!p) return null;
    const buf = new Float32Array(p.analyser.fftSize);
    const listen = async (ms) => { let peak = 0; const t0 = performance.now(); while (performance.now() - t0 < ms) { p.analyser.getFloatTimeDomainData(buf); for (const v of buf) peak = Math.max(peak, Math.abs(v)); await new Promise((r) => setTimeout(r, 15)); } return peak; };
    const out = {};
    for (const k of ['tap', 'select', 'good', 'send', 'receive', 'light']) { await new Promise((r) => setTimeout(r, 500)); sfx[k](); out[k] = await listen(k === 'light' ? 1800 : 700); }
    for (let i = 0; i < 10; i++) setTimeout(() => sfx.tap(), i * 40); sfx.light(); sfx.bowl(); out.everythingAtOnce = await listen(2000);
    setSound(false); await new Promise((r) => setTimeout(r, 6500)); sfx.light(); sfx.tap(); out.off = await listen(600);
    setSound(true);
    return out;
  });
  if (sound) {
    for (const [k, v] of Object.entries(sound)) if (k !== 'off') assert.ok(v > 0.01 && v < 0.95, `${k} is audible and does not clip (peak ${v.toFixed(3)})`);
    assert.equal(sound.off, 0, 'nothing plays when sound is switched off');
    done.push('sound output measured (not listened to)');
  } else done.push('SKIPPED sound: this browser gave no audio context');

  // ── 9. Stillness, and a small phone ──
  await route('#settings-display');
  await page.getByRole('checkbox', { name: 'Reduce motion' }).check(); await wait(200);
  assert.ok(await page.evaluate(() => document.documentElement.classList.contains('still')));
  await route('#me'); await page.locator('.tab').nth(0).click(); await wait(150);
  assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('mist')).display), 'none', 'no mist in Stillness');
  assert.equal(await hash(), '#journey');
  await page.setViewportSize({ width: 320, height: 640 });
  for (const h of ['#taaruf-region', '#mutual-m1', '#me', '#settings', '#settings-sound', '#settings-display', '#settings-account', '#settings-testing', '#card']) { await route(h); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), h + ' fits a 320px screen'); }
  done.push('Stillness and 320px layout');

  // The server, with Supabase's replies imitated (used from section 10 on: from 0.12.1 an account needs a connection
  // and the Turnstile check, D-99)
  const HOST = 'https://ksbsevfwrlyptysvoved.supabase.co', calls = [], fake = { link: null, accepted: false, req: null, approved: false };
  const imitate = (ctx) => ctx.route(HOST + '/**', async (route) => {
    const req = route.request(), url = new URL(req.url()), cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    let body = null; try { body = req.postDataJSON(); } catch { /* none */ }
    calls.push({ method: req.method(), path: url.pathname, body, auth: req.headers().authorization || '', apikey: req.headers().apikey || '' });
    const reply = (status, data) => route.fulfill({ status, headers: cors, contentType: 'application/json', body: data === undefined ? '' : JSON.stringify(data) });
    const session = (n) => ({ access_token: 'tok-' + n, refresh_token: 'ref-' + n, expires_in: 3600, user: { id: 'uid-1' } });
    if (url.pathname === '/auth/v1/signup') return reply(422, { error_code: 'signup_disabled', msg: 'Signups not allowed for this instance' });   // off from 0.12.1 (D-99)
    if (url.pathname === '/functions/v1/signup') return body?.token === FAKE_TURNSTILE_TOKEN ? reply(200, { ok: true }) : reply(403, { error: 'check' });
    if (url.pathname === '/auth/v1/token') return body?.password === 'correct horse 42' ? reply(200, session(2)) : reply(400, { error_code: 'invalid_credentials', msg: 'Invalid login credentials' });
    if (url.pathname === '/rest/v1/profiles' && req.method() === 'GET') return reply(200, [{ role: 'seeker', handle: 'Quiet Jasmine', gender: 'woman', card: {} }]);
    if (url.pathname === '/rest/v1/profiles') return reply(req.method() === 'POST' ? 201 : 204);
    if (url.pathname === '/rest/v1/wali_links' && req.method() === 'GET') return reply(200, fake.link ? [{ ...fake.link, status: fake.accepted ? 'accepted' : 'invited', wali_id: fake.accepted ? 'uid-wali' : null }] : []);
    if (url.pathname === '/rest/v1/wali_links' && req.method() === 'POST') { fake.link = { id: 'link-1', code: body.code, relation: body.relation }; return reply(201, [{ ...fake.link, status: 'invited', wali_id: null }]); }
    if (url.pathname === '/rest/v1/wali_requests' && req.method() === 'GET') return reply(200, fake.req ? [{ id: 'req-1', status: fake.approved ? 'approved' : 'pending' }] : []);
    if (url.pathname === '/rest/v1/wali_requests' && req.method() === 'POST') { fake.req = body; return reply(201, [{ id: 'req-1', status: 'pending' }]); }
    if (url.pathname === '/rest/v1/rpc/save_backup') { fake.backup = body; return reply(200, { saved_at: new Date().toISOString() }); }
    if (url.pathname === '/rest/v1/rpc/my_backup') return reply(200, fake.backup ? { salt: fake.backup.p_salt, iter: fake.backup.p_iter, iv: fake.backup.p_iv, ct: fake.backup.p_ct } : null);
    return reply(404, {});
  });
  // ── 10. The lock (0.4): ID and password, everything on the phone encrypted, wrong password refused ──
  await imitate(page.context()); await fakeTurnstile(page.context());
  await page.setViewportSize({ width: 390, height: 844 });
  await route('#me');
  const handle = (await state()).profile.handle;
  await route('#settings-account');
  await page.getByRole('button', { name: /Lock this app with a password/ }).click(); await wait(900);
  const signIn = (await page.locator('.key-id b').innerText()).trim();
  await page.getByLabel('Password', { exact: true }).fill('correct horse 42');
  await page.getByLabel('Repeat password').fill('correct horse 42');
  await button('Lock my app').click(); await wait(300);
  assert.equal(await page.evaluate(() => localStorage.getItem('sukoon.accounts')), null, 'not locked until the warning is acknowledged');
  await page.locator('.gate-key .pledge input').check();
  await button('Lock my app').click(); await wait(3000);
  const stored = await page.evaluate(() => ({ plain: localStorage.getItem('sukoon.state.v1'), meta: JSON.parse(localStorage.getItem('sukoon.vault.v1:' + localStorage.getItem('sukoon.active'))), data: localStorage.getItem('sukoon.vault.data:' + localStorage.getItem('sukoon.active')), all: JSON.stringify(localStorage) }));
  assert.equal(stored.plain, null, 'no readable copy is left on the phone');
  assert.equal(stored.meta.id, signIn);
  assert.ok(stored.data.length > 500 && !stored.all.includes(handle) && !stored.all.includes('Abbu') && !stored.all.includes('pharmacy'), 'what is stored cannot be read');
  await route('#journal'); await route('#me'); await wait(400);   // keep using the app: saves stay encrypted
  assert.equal(await page.evaluate(() => localStorage.getItem('sukoon.state.v1')), null);
  await page.reload(); await wait(900);
  assert.equal(await page.locator('.gate-lock').count(), 1, 'after a restart the app is locked');
  assert.ok((await page.locator('.gate-lock').innerText()).includes(signIn));
  await shot('16-locked');
  // 0.9.0 (D-75): the eye shows what is typed, and hides it again
  await page.getByLabel('Password', { exact: true }).fill('wrong password');
  assert.equal(await page.getByLabel('Password', { exact: true }).getAttribute('type'), 'password');
  await button('Show password').click(); assert.equal(await page.getByLabel('Password', { exact: true }).getAttribute('type'), 'text', 'the eye shows the password');
  await button('Hide password').click(); assert.equal(await page.getByLabel('Password', { exact: true }).getAttribute('type'), 'password', 'and hides it again');
  await button('Unlock').click(); await wait(2500);
  assert.equal(await page.locator('.gate-lock').count(), 1);
  assert.ok((await page.locator('.lock-msg').innerText()).includes('does not open'));
  await page.getByLabel('Password', { exact: true }).fill('correct horse 42'); await button('Unlock').click(); await wait(2500);
  assert.equal(await page.locator('.gate-lock').count(), 0, 'the right password opens it');
  await route('#me');
  assert.ok((await page.locator('.me-id h2').innerText()).includes(handle), 'the same person is back');
  await route('#settings-account'); assert.ok((await page.locator('.key-id').innerText()).includes(signIn));
  await page.getByRole('button', { name: /^Remove the password/ }).click(); await wait(400); await button('Remove it').click(); await wait(900);
  assert.ok((await state()).profile.handle === handle && (await page.evaluate(() => localStorage.getItem('sukoon.accounts'))) === '[]', 'removing the password restores plain storage');
  done.push('ID and password: encrypted on the phone, locked after restart, wrong password refused');

  // ── 11. A wali opening the app for the first time ──
  const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const wp = await ctx2.newPage(); wp.on('pageerror', (e) => errors.push('wali page: ' + e.message));
  await wp.goto(origin); await wp.waitForTimeout(900);
  await wp.getByRole('button', { name: /here for the matrimonial service/ }).click(); await wp.waitForTimeout(500); await wp.getByRole('button', { name: /I am a wali/ }).click(); await wp.waitForTimeout(900);
  assert.equal(await wp.locator('.gate-key').count(), 1, 'a wali is offered an ID and password too');
  // 0.8.5: a wrong tap is never a trap. Back from the wali's key, and from the first page of the welcome
  await wp.getByRole('button', { name: 'Back', exact: true }).click(); await wp.waitForTimeout(700);
  assert.equal(await wp.locator('.gate-role').count(), 1, 'back from the wali key leads to the role choice');
  await wp.getByRole('button', { name: /here for the matrimonial service/ }).click(); await wp.waitForTimeout(500); await wp.getByRole('button', { name: /I am looking for a match/ }).click(); await wp.waitForTimeout(900);
  await wp.locator('.w-foot .btn-primary').click(); await wp.waitForTimeout(700);
  await wp.getByRole('button', { name: 'Back', exact: true }).click(); await wp.waitForTimeout(700);
  assert.equal(await wp.locator('.w-track').count(), 1, 'back on the second welcome page goes to the first page');
  await wp.getByRole('button', { name: 'Back', exact: true }).click(); await wp.waitForTimeout(700);
  assert.equal(await wp.locator('.gate-role').count(), 1, 'back on the first welcome page leads to the role choice');
  await wp.reload(); await wp.waitForTimeout(900);
  assert.equal(await wp.locator('.gate-role').count(), 1, 'and it stays there after a restart');
  await wp.getByRole('button', { name: /here for the matrimonial service/ }).click(); await wp.waitForTimeout(500); await wp.getByRole('button', { name: /I am a wali/ }).click(); await wp.waitForTimeout(900);
  await wp.getByRole('button', { name: 'Not now' }).click(); await wp.waitForTimeout(900);
  assert.ok((await wp.locator('.gate-wali').innerText()).includes('You have been asked to stand beside someone'));
  assert.ok((await wp.locator('.gate-wali').innerText()).includes('Enter the code they sent you'), 'a wali with nobody linked starts on Invite (D-71)');
  await wp.locator('.wl-tabs').getByRole('button', { name: /^Events/ }).click(); await wp.waitForTimeout(400);
  await wp.getByRole('button', { name: 'Prototype: see a sample request' }).click(); await wp.waitForTimeout(500);
  const waliText = await wp.locator('.gate-wali').innerText();
  assert.ok(waliText.includes('Be patient') && !waliText.includes('cannot read'), 'the wali is asked for patience, and not told what they cannot read');
  if (process.env.SCREENSHOTS_DIR) await wp.screenshot({ path: resolve(process.env.SCREENSHOTS_DIR, '17-wali-home.png') });
  await wp.locator('.wl-tabs').getByRole('button', { name: /^Settings/ }).click(); await wp.waitForTimeout(400);
  await wp.getByRole('button', { name: 'I am here to look for a match instead' }).click(); await wp.waitForTimeout(900);
  assert.equal(await wp.locator('.w-track').count(), 1, 'switching role leads to the welcome');
  await ctx2.close();
  done.push('wali role opens the wali home');

  // ── 12. The server (0.5), with Supabase's replies imitated (the imitation is set up before section 10) ──
  calls.length = 0; delete fake.backup; fake.link = null;
  const ctx3 = await browser.newContext({ viewport: { width: 390, height: 844 } }); await imitate(ctx3); await fakeTurnstile(ctx3);
  const p3 = await ctx3.newPage(); p3.on('pageerror', (e) => errors.push('account page: ' + e.message));
  await p3.goto(origin); await p3.waitForTimeout(800);
  await p3.getByRole('button', { name: /here for the matrimonial service/ }).click(); await p3.waitForTimeout(500); await p3.getByRole('button', { name: /I am looking for a match/ }).click(); await p3.waitForTimeout(800);
  for (let i = 0; i < 8 && !(await p3.locator('.gate-key').count()); i++) {
    if (await p3.locator('.w-setup').count()) await p3.locator('.w-setup .opt').first().click();
    await p3.locator('.w-foot .btn-primary').click(); await p3.waitForTimeout(900);
  }
  const newId3 = (await p3.locator('.key-id b').innerText()).trim();
  await p3.getByLabel('Password', { exact: true }).fill('correct horse 42'); await p3.getByLabel('Repeat password').fill('correct horse 42');
  await p3.locator('.gate-key .pledge input').check();
  await p3.getByRole('button', { name: 'Lock my app' }).click(); await p3.waitForTimeout(3500);
  const signup = calls.find((c) => c.path === '/functions/v1/signup'), made = calls.find((c) => c.path === '/rest/v1/profiles' && c.method === 'POST');
  assert.ok(signup && made, 'creating the key creates the account and the profile');
  assert.equal(signup.body.id, newId3, 'the new account is asked for through the signup function, with its ID');
  assert.equal(signup.body.token, FAKE_TURNSTILE_TOKEN, 'with the Turnstile answer (D-99)');
  assert.ok(!calls.some((c) => c.path === '/auth/v1/signup'), 'Supabase\'s own sign-up is not used');
  const signin = calls.find((c) => c.path === '/auth/v1/token');
  assert.equal(signin.body.email, newId3.toLowerCase() + '@id.sukoon.invalid', 'then an ordinary sign-in: the ID stands in for an email address');
  assert.ok(signup.apikey.startsWith('sb_publishable_'));
  assert.equal(made.auth, 'Bearer tok-2');
  assert.equal(made.body.role, 'seeker'); assert.ok(made.body.handle && made.body.gender && typeof made.body.card === 'object');
  assert.deepEqual(Object.keys(made.body).sort(), ['card', 'gender', 'handle', 'id', 'role', 'updated_at'], 'nothing else is sent');
  assert.ok(!(await p3.evaluate(() => JSON.stringify(localStorage))).includes('tok-2'), 'the session is not stored readable');
  assert.equal(await p3.evaluate(() => location.hash), '#journey');
  // 0.6: inviting a wali shows a real code; the request goes out once they accept; their answer opens the next step
  await p3.evaluate(async () => {
    const { S, save } = await import('/js/store.js');
    const answers = Object.fromEntries(['niyyah', 'aaina', 'guftagu', 'sulh', 'ghar', 'deen', 'ufuq'].map((k) => [k, { text: 'answer ' + k, at: 5 }]));
    S.demo.unlockAll = true; S.admin = true; S.people = { m1: 'mutual' }; S.shared = { m1: { answers, further: true, peerFurther: true } }; save();
  });
  await p3.goto(origin + '/#mutual-m1'); await p3.waitForTimeout(1200);
  assert.equal(await p3.getByLabel('Wali’s mobile number').count(), 0, 'with an account, no phone number is asked for');
  await p3.getByLabel('Wali’s name').fill('Abbu');
  await p3.getByRole('button', { name: 'Create the invitation' }).click(); await p3.waitForTimeout(1500);
  const shown = (await p3.locator('.invite-code').innerText()).trim();
  assert.match(shown, /^[A-Z2-9]{10}$/, 'the invitation code is shown');
  assert.equal(shown, fake.link.code, 'and it is the code the server holds');
  assert.ok((await p3.locator('#stage a.btn').getAttribute('href')).includes(shown), 'the WhatsApp message carries the code');
  if (process.env.SCREENSHOTS_DIR) await p3.screenshot({ path: resolve(process.env.SCREENSHOTS_DIR, '18-invitation-code.png') });
  await p3.getByRole('button', { name: 'Check now' }).click(); await p3.waitForTimeout(900);
  assert.equal(fake.req, null, 'no request is sent before the wali has accepted');
  fake.accepted = true;
  await p3.getByRole('button', { name: 'Check now' }).click(); await p3.waitForTimeout(900);
  assert.deepEqual({ about: fake.req.about, ref: fake.req.ref, wali_id: fake.req.wali_id, link_id: fake.req.link_id }, { about: 'a potential spouse', ref: 'm1', wali_id: 'uid-wali', link_id: 'link-1' });
  assert.ok((await p3.locator('#stage').innerText()).includes('Abbu has joined'));
  fake.approved = true;
  await p3.getByRole('button', { name: 'Check now' }).click(); await p3.waitForTimeout(1000);
  assert.ok((await p3.locator('#stage').innerText()).includes('Abbu approved'), 'the wali’s real answer moves the path on');
  assert.ok((await p3.locator('#stage').innerText()).includes('Nothing happens by itself'), 'and nothing is simulated unless asked');
  const progress = (pg) => pg.evaluate(async () => { const { S } = await import('./js/store.js'); return JSON.stringify({ lessons: S.lessons, answers: S.answers, journal: S.journal, taaruf: S.taaruf }); });
  await p3.evaluate(async () => { const st = await import('./js/store.js'); st.upsertReflection({ text: 'a line only this phone knew' }); st.S.lessons['niyyah-1'] = { at: 1 }; st.save(); });
  assert.equal(await p3.evaluate(async () => (await import('./js/backup.js')).backupNow()), true, 'the first phone saves its locked copy (as when the app goes to the background)');
  const before = await progress(p3);
  await ctx3.close();
  // another phone: sign in with the ID
  const ctx4 = await browser.newContext({ viewport: { width: 390, height: 844 } }); await imitate(ctx4);
  const p4 = await ctx4.newPage(); p4.on('pageerror', (e) => errors.push('sign-in page: ' + e.message));
  await p4.goto(origin); await p4.waitForTimeout(800);
  await p4.getByRole('button', { name: 'I already have a Sukoon ID' }).click(); await p4.waitForTimeout(700);
  await p4.getByLabel('Sign-in ID').fill('sk-abcd-2345'); await p4.getByLabel('Password', { exact: true }).fill('not the password');
  await p4.getByRole('button', { name: 'Sign in', exact: true }).click(); await p4.waitForTimeout(1200);
  assert.ok((await p4.locator('.lock-msg').innerText()).includes('do not match'));
  await p4.getByLabel('Password', { exact: true }).fill('correct horse 42');
  await p4.getByRole('button', { name: 'Sign in', exact: true }).click(); await p4.waitForTimeout(3500);
  await p4.goto(origin + '/#me'); await p4.waitForTimeout(900);
  assert.ok((await p4.locator('.me-id h2').innerText()).includes('Quiet Jasmine'), 'the name comes back from the server');
  assert.ok(fake.backup && fake.backup.p_ct.length > 200 && !JSON.stringify(fake.backup).includes('Abbu'), 'the first phone kept a locked copy on the server, which the server cannot read');
  assert.ok(calls.some((c) => c.path === '/rest/v1/rpc/my_backup'), 'the new phone asked for it');
  const after = await progress(p4);
  if (after !== before) console.log('before', before, '\nafter', after);
  assert.ok(before.includes('a line only this phone knew') && after === before, 'and everything that lived only on the first phone came back with it');
  assert.ok((await p4.evaluate(() => localStorage.getItem('sukoon.vault.v1:SK-ABCD-2345'))).includes('SK-ABCD-2345'), 'and this phone is locked with the same password');
  // several accounts on one phone (D-70): switching locks this one and keeps it; the phone asks who is using it
  await p4.goto(origin + '/#settings-account'); await p4.waitForTimeout(900);
  await p4.getByRole('button', { name: /^Switch account/ }).click(); await p4.waitForTimeout(2500);
  assert.ok((await p4.locator('.gate').innerText()).includes('Who is using the app?'), 'switching shows who is using the app');
  assert.ok((await p4.locator('.gate').innerText()).includes('SK-ABCD-2345'), 'the account stays on this phone');
  if (process.env.SCREENSHOTS_DIR) await p4.screenshot({ path: resolve(process.env.SCREENSHOTS_DIR, '39-who-is-using.png') });
  await p4.getByRole('button', { name: /^SK-ABCD-2345/ }).click(); await p4.waitForTimeout(700);
  assert.equal(await p4.locator('.gate-lock').count(), 1, 'choosing it asks for its password');
  await p4.getByLabel('Password', { exact: true }).fill('correct horse 42'); await p4.getByRole('button', { name: 'Unlock' }).click(); await p4.waitForTimeout(2500);
  await p4.goto(origin + '/#me'); await p4.waitForTimeout(900);
  assert.ok((await p4.locator('.me-id h2').innerText()).includes('Quiet Jasmine'), 'and the same person is back');
  await ctx4.close();
  done.push('account creation, wali invitation code and approval, sign-in and switching account, against an imitated server');

  assert.deepEqual(errors, []);
  console.log('PASS: ' + done.join('; ') + '; no JS errors.');
} finally {
  await browser.close();
  await new Promise((r) => server.close(r));
}
