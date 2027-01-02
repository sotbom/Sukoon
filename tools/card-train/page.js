// The screen of the training tool. Everything it asks for comes from this computer. The reading is done by the app's own
// reader (www/js/card-reader.js), so what you see here is what the phone would read.
import { makeReader } from '/app/card-reader.js';
import { numbersIn, datesIn } from '/app/cnic.js';
import { FILES } from '/app/card.js';

const key = location.hash.slice(1), main = document.getElementById('main'), CW = 1280, CH = 807;
const h = (tag, props = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(props)) k.startsWith('on') ? e.addEventListener(k.slice(2), v) : k in e && k !== 'list' ? (e[k] = v) : e.setAttribute(k, v); e.append(...kids.filter((x) => x != null && x !== false)); return e; };
const say = (t = '') => { document.getElementById('say').textContent = t; if (t) setTimeout(() => say(), 7000); };
const api = async (what, body = {}) => { const r = await fetch('/api/' + what, { method: 'POST', headers: { 'X-Key': key }, body: JSON.stringify(body) }), j = await r.json(); if (!r.ok) throw new Error(j.error || 'That did not work.'); return j; };
const safe = (f) => async (...a) => { try { await f(...a); } catch (e) { say(e.message); } };
const image = async (src) => { const i = new Image(); i.src = src; await i.decode(); return i; };

// ───────────── the reader ─────────────
let ready = null;
const reader = () => (ready ??= (async () => {
  const get = async (n) => { const r = await fetch('/reader/' + n); if (!r.ok) throw new Error('The reader is missing from this folder.'); return r.arrayBuffer(); };
  const load = async (b, tail = '') => import(URL.createObjectURL(new Blob([b, tail], { type: 'text/javascript' })));
  const ort = await load(await get(FILES.ort)); ort.env.wasm.numThreads = 1; ort.env.wasm.wasmBinary = await get(FILES.wasm);
  const open = async (n) => ort.InferenceSession.create(new Uint8Array(await get(n)));
  const zxing = (await load(await get(FILES.zx), '\nexport default ZXingWASM;')).default; zxing.prepareZXingModule({ overrides: { wasmBinary: await get(FILES.zxWasm) } });
  return { reader: makeReader(ort, await open(FILES.find), await open(FILES.read)), zxing };
})());
// Words that are the same on every card. All other print, also what cannot be read, is private and is covered.
const FIXED = ['pakistan', 'islamicrepublicofpakistan', 'nationalidentitycard', 'name', 'fathername', 'husbandname', 'gender', 'countryofstay', 'identitynumber', 'dateofbirth', 'dateofissue', 'dateofexpiry', 'holderssignature', 'signature'];
const isFixed = (t) => { const s = t.toLowerCase().replace(/[^a-z]/g, ''); return !/\d/.test(t) && FIXED.includes(s); };

async function open(shown, corners, say_) {
  const f = await api('flat', { name: shown.name, corners }), img = await image(f.card), c = h('canvas', { width: CW, height: CH }), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0);
  const pic = x.getImageData(0, 0, CW, CH); say_('Reading the card…'); const { reader: r, zxing } = await reader();
  const lines = (await r.lines(pic, [[0, 0], [CW, 0], [CW, CH], [0, CH]], null, undefined, true)).sort((a, b) => a.box[1] - b.box[1] || a.box[0] - b.box[0]).map((l) => ({ text: l.text, box: l.box, real: null }));
  const codes = (await zxing.readBarcodes(pic, { formats: ['QRCode', 'PDF417'], tryHarder: true, maxNumberOfSymbols: 3 })).map(({ position: p }) => { const q = [p.topLeft, p.topRight, p.bottomRight, p.bottomLeft], X = q.map((a) => a.x / CW), Y = q.map((a) => a.y / CH); return [Math.min(...X) - .01, Math.min(...Y) - .015, Math.max(...X) + .01, Math.max(...Y) + .015]; });
  const inCode = (b) => codes.some((q) => (b[0] + b[2]) / 2 > q[0] && (b[0] + b[2]) / 2 < q[2] && (b[1] + b[3]) / 2 > q[1] && (b[1] + b[3]) / 2 < q[3]);
  return { img, lines: lines.filter((l) => !inCode(l.box)), covers: [...lines.filter((l) => !isFixed(l.text)).map((l) => [...l.box]), ...codes, ...f.faces] };
}

// ───────────── 1. the edges of the card ─────────────
async function crop(shown, title, then, leave) {
  const img = await image(shown.photo), W = img.naturalWidth, H = img.naturalHeight, c = h('canvas', { width: W, height: H, 'aria-label': 'The picture, with the edges of the card' }), x = c.getContext('2d');
  let q = (shown.corners || [[.15, .2], [.85, .2], [.85, .8], [.15, .8]]).map((p) => [...p]), held = -1;
  const draw = () => {
    x.drawImage(img, 0, 0); x.lineWidth = W / 300; x.strokeStyle = '#21d07a'; x.beginPath(); q.forEach(([a, b], i) => x[i ? 'lineTo' : 'moveTo'](a * W, b * H)); x.closePath(); x.stroke();
    q.forEach(([a, b], i) => { x.beginPath(); x.arc(a * W, b * H, W / 70, 0, 7); x.fillStyle = i ? '#21d07a' : '#ffb400'; x.fill(); });
  };
  const at = (e) => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
  c.onpointerdown = (e) => { const p = at(e); held = q.map(([a, b]) => Math.hypot((a - p[0]) * W, (b - p[1]) * H)).reduce((m, d, i, all) => (d < all[m] ? i : m), 0); c.setPointerCapture(e.pointerId); q[held] = p; draw(); };
  c.onpointermove = (e) => { if (held >= 0) { q[held] = at(e).map((v) => Math.min(1, Math.max(0, v))); draw(); } }; c.onpointerup = () => { held = -1; };
  const go = (side) => safe(async () => { buttons.forEach((b) => { b.disabled = true; }); note.textContent = 'Cutting out the card…'; try { await then(side, await open(shown, q, (t) => { note.textContent = t; })); } catch (e) { buttons.forEach((b) => { b.disabled = false; }); throw e; } });
  const note = h('p', { className: 'quiet', role: 'status' }, shown.corners ? 'Does the green line fit the edges of the card? If not, drag its corners.' : 'The card was not found by itself. Drag the green corners onto the corners of the card.');
  const buttons = [h('button', { className: 'main', onclick: go('front') }, 'This is the front'), h('button', { className: 'main', onclick: go('back') }, 'This is the back'), h('button', { onclick: () => { q = [q[1], q[2], q[3], q[0]]; draw(); } }, 'Turn it'), h('button', { onclick: safe(leave) }, 'Leave it out'), h('button', { onclick: safe(home) }, 'Stop for now')];
  draw(); main.replaceChildren(h('h1', {}, title), note, h('p', { className: 'quiet' }, 'The yellow dot must be at the top left of the card, as you read it.'), h('div', { className: 'row' }, ...buttons), c);
}

// ───────────── 2. what is covered, and what was read ─────────────
function look(title, side, card, last) {
  const c = h('canvas', { width: CW, height: CH, 'aria-label': 'The card, with the places that will be covered' }), x = c.getContext('2d'); let as = false, from = null, now = null, marked = card.edits || [];
  const draw = () => {
    x.drawImage(card.img, 0, 0);
    for (const b of [...card.covers, now].filter(Boolean)) { const r = [b[0] * CW, b[1] * CH, (b[2] - b[0]) * CW, (b[3] - b[1]) * CH]; if (as) { x.fillStyle = '#808080'; x.fillRect(...r); } else { x.fillStyle = 'rgba(90,70,200,.16)'; x.fillRect(...r); x.strokeStyle = '#5a46c8'; x.lineWidth = 2; x.strokeRect(...r); } }
    for (const b of marked) { x.strokeStyle = '#d3321b'; x.lineWidth = 6; x.strokeRect(b[0] * CW, b[1] * CH, (b[2] - b[0]) * CW, (b[3] - b[1]) * CH); }
  };
  const at = (e) => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height].map((v) => Math.min(1, Math.max(0, v))); };
  c.onpointerdown = (e) => { from = at(e); c.setPointerCapture(e.pointerId); };
  c.onpointermove = (e) => { if (!from) return; const p = at(e); now = [Math.min(from[0], p[0]), Math.min(from[1], p[1]), Math.max(from[0], p[0]), Math.max(from[1], p[1])]; draw(); };
  c.onpointerup = () => { if (now && now[2] - now[0] > .01 && now[3] - now[1] > .01) card.covers.push(now); else if (from) { const i = card.covers.findLastIndex((b) => from[0] > b[0] && from[0] < b[2] && from[1] > b[1] && from[1] < b[3]); if (i >= 0) card.covers.splice(i, 1); } from = now = null; draw(); };
  const eye = h('button', { ariaPressed: 'false', onclick: () => { as = !as; eye.ariaPressed = String(as); draw(); } }, 'See it as the model does');
  const row = (l) => {
    const [a, b, d, e] = [l.box[0] * CW, l.box[1] * CH, (l.box[2] - l.box[0]) * CW, (l.box[3] - l.box[1]) * CH], piece = h('canvas', { width: Math.max(1, d), height: Math.max(1, e) }); piece.getContext('2d').drawImage(card.img, a, b, d, e, 0, 0, d, e);
    const t = h('input', { type: 'text', value: l.real ?? l.text, spellcheck: false, 'aria-label': 'What the card says here' }), box = h('div', { className: 'line' });
    const mark = () => { l.real = t.value.trim(); box.className = 'line ' + (l.real === l.text ? 'right' : 'wrong'); }; t.oninput = mark; l.mark = () => { if (l.real == null) mark(); };
    box.append(piece, h('div', { className: 'row' }, t, h('button', { onclick: mark }, 'Right')), h('div', { className: 'quiet' }, numbersIn(l.text).length ? 'read as the CNIC number' : datesIn(l.text).length ? 'read as a date' : '')); return box;
  };
  const shown = card.lines.filter((l) => l.text); draw();
  main.replaceChildren(h('h1', {}, title), h('div', { className: 'two' },
    h('div', {}, c, h('p', { className: 'quiet' }, 'Purple places will be covered. Click one to uncover it. Draw a box with the mouse to cover something else, such as the signature or the small second photo.'), h('div', { className: 'row' }, eye, ...last)),
    h('div', {}, h('h2', {}, 'What the reader read'), h('p', { className: 'quiet' }, 'Press Right, or type what the card really says. Lines you do not touch are not counted.'), h('div', { className: 'row' }, h('button', { onclick: () => shown.forEach((l) => l.mark()) }, 'All the others are right')), h('div', { className: 'lines' }, ...shown.map(row)))));
}
const plain = (card) => ({ covers: card.covers, lines: card.lines.map(({ text, box, real }) => ({ text, box, real })) });

async function prepare() {
  main.replaceChildren(h('p', {}, 'Opening the next picture…')); const s = await api('next'); if (!s.name) return home();
  const title = `Picture ${s.i} of ${s.n}: ${s.name.split('/').slice(0, 2).join(', ')}`;
  await crop(s, title, (side, card) => {
    const keep = h('button', { className: 'main', onclick: safe(async () => { keep.disabled = true; keep.textContent = 'Saving…'; try { await api('keep', { name: s.name, side, ...plain(card) }); } catch (e) { keep.disabled = false; throw e; } await prepare(); }) }, 'Save, and show the next one');
    look(`${title}, ${side}`, side, card, [keep, h('button', { onclick: safe(prepare) }, 'Crop it again')]);
  }, async () => { await api('skip', { name: s.name }); await prepare(); });
}
const base64 = (file) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.onerror = no; r.readAsDataURL(file); });
async function tryOne(file) {
  const s = await api('bring', { kind: 'try', card: 1, file: file.name, data: await base64(file) });
  await crop(s, 'Try a picture', async (side, card) => {
    const r = await api('judge', { name: s.name, side, ...plain(card) }), p = r.original; card.edits = r.edits;
    const words = p == null ? 'The model does not know this side yet.' : p >= .7 ? 'Looks like an original' : p < .3 ? 'Looks like a copy' : 'Not sure';
    look(`${words}${p == null ? '' : ` (${Math.round(p * 100)} of 100)`}${r.edits.length ? `. ${r.edits.length === 1 ? 'One line looks' : r.edits.length + ' lines look'} edited: see the red box.` : '. No line looks edited.'}`, side, card, [h('button', { className: 'main', onclick: safe(home) }, 'Done')]);
  }, home);
}

// ───────────── the first screen ─────────────
let timer = 0;
async function home() {
  clearTimeout(timer); const s = await api('state'), busy = s.training === 'busy';
  const kind = h('select', { 'aria-label': 'What kind of card' }, h('option', { value: 'originals' }, 'the original'), h('option', { value: 'copies' }, 'a copy of it')), number = h('input', { type: 'number', min: 1, max: 999, value: 1, 'aria-label': 'Card number' });
  const files = h('input', { type: 'file', multiple: true, accept: '.jpg,.jpeg,.png,.webp', 'aria-label': 'Pictures to bring in', onchange: safe(async () => { const all = [...files.files]; for (const [i, f] of all.entries()) { files.disabled = true; say(`Bringing in ${i + 1} of ${all.length}`); await api('bring', { kind: kind.value, card: number.value, file: f.name, data: await base64(f) }); } say(); await home(); }) });
  const one = h('input', { type: 'file', accept: '.jpg,.jpeg,.png,.webp', 'aria-label': 'A picture to try', onchange: safe(() => tryOne(one.files[0])) });
  main.replaceChildren(h('h1', {}, 'Sukoon card training'), h('p', { className: 'quiet' }, `Everything stays on this computer, in ${s.home}. You can turn the internet off.`),
    h('section', {}, h('h2', {}, '1. Bring in pictures'), h('p', {}, 'Give every card a number. Its copy gets the same number.'), h('div', { className: 'row' }, 'Card number', number, 'and these are pictures of', kind, files), h('p', { className: 'quiet' }, `${s.pictures} pictures so far.`)),
    h('section', {}, h('h2', {}, '2. Crop, cover and check the reading'), h('p', {}, `${s.left} pictures are waiting. Ready: ${s.cards.originals} original cards and ${s.cards.copies} copies.`), h('button', { className: 'main', disabled: !s.left || busy, onclick: safe(prepare) }, 'Go through the pictures')),
    h('section', {}, h('h2', {}, '3. Train'), h('p', {}, 'Cards the model has not seen are kept apart, so that the result is honest.'), h('button', { className: 'main', disabled: busy || s.pictures === s.left, onclick: safe(async () => { await api('train'); await home(); }) }, busy ? 'Training…' : 'Train now'), (busy || s.training === 'failed') && h('p', { className: 'quiet', role: 'status' }, s.text), s.result && !busy && h('pre', { style: 'margin-top:14px' }, s.result)),
    h('section', {}, h('h2', {}, '4. Try the model on a new picture'), h('p', {}, 'Use a card that was not part of the training. The picture is deleted again after the answer.'), s.model ? one : h('p', { className: 'quiet' }, 'Train first.')),
    h('section', {}, h('h2', {}, 'Clean up'), h('p', {}, 'Deletes the covered cards and your corrections. The model stays. Your own pictures stay too: delete those yourself in the folder when you are done.'), h('button', { onclick: safe(async (e) => { if (e.target.dataset.sure) { await api('forget'); await home(); } else { e.target.dataset.sure = 1; e.target.textContent = 'Press again to delete them'; } }) }, 'Delete covered cards and corrections')));
  if (busy) timer = setTimeout(safe(home), 1500);
}
safe(home)();
