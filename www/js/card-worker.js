// The card reader at work, away from the screen so that the screen never freezes (D-126). What is read from the card stays
// in this worker: only the steps go back. Closing the worker forgets everything.
import { makeReader, flatten, SMALL, LARGE } from './card-reader.js';
import { placesOf, place, colourShare, colour, shineOf, shine, unflatten, judge } from './card-original.js';
import { readFront, readBack, checkCard } from './cnic.js';

let reader = null, zxing = null, front = null, signs = null, numbers = null;

const load = async (buffer, tail = '') => {
  const url = URL.createObjectURL(new Blob([buffer, tail], { type: 'text/javascript' }));
  try { return await import(url); } finally { URL.revokeObjectURL(url); }
};
async function start({ files }) {
  const ort = await load(files.ort);
  ort.env.wasm.numThreads = 1; ort.env.wasm.wasmBinary = files.wasm;
  const open = (b) => ort.InferenceSession.create(new Uint8Array(b));
  reader = makeReader(ort, await open(files.find), await open(files.read));
  zxing = (await load(files.zx, '\nexport default ZXingWASM;')).default;
  zxing.prepareZXingModule({ overrides: { wasmBinary: files.zxWasm } });
}

// The corners a little further in (by < 0), for a card that did not fill the frame.
const grown = (c, by) => { const x = c.reduce((a, p) => a + p[0], 0) / 4, y = c.reduce((a, p) => a + p[1], 0) / 4; return c.map(([a, b]) => [x + (a - x) * (1 + by), y + (b - y) * (1 + by)]); };
const text = (lines) => lines.map((l) => l.text).join('\n');
const full = (f) => !!f.cnic && f.born != null;
const TRIES = [[0, SMALL], [0, LARGE], [-0.08, LARGE]];   // most cards need only the first

async function readTheFront({ pic, corners }) {
  front = null; let best = null, where = {};
  for (const [by, size] of TRIES) {
    const lines = await reader.lines(pic, grown(corners, by), (l) => full(readFront(text(l))), size), f = readFront(text(lines));
    if (!best || full(f) || (!best.cnic && f.cnic)) { best = f; where = placesOf(lines); }
    if (full(f)) break;
  }
  front = best;
  const share = colourShare(pic, flatten(corners));
  signs = { place: place(where), colour: colour(share), shine: 'unread' };
  numbers = { front: where, colour: share };   // places and shares only: for setting the limits during the trial
  return { read: full(best) };
}
// The pictures taken while the front is tilted.
function tilt({ pics, corners }) {
  const s = shineOf(pics, flatten(corners));
  signs.shine = shine(s); numbers.tilt = s;
}
async function readTheBack({ pic, corners, said }) {
  const f = front || readFront('');
  const found = (await zxing.readBarcodes({ data: pic.data, width: pic.width, height: pic.height, colorSpace: 'srgb' }, { formats: ['QRCode', 'PDF417'], tryHarder: true, maxNumberOfSymbols: 2 }))[0], code = found?.text ?? '';
  let b = readBack(code, '', f.cnic);
  // Without a code the picture is taken again anyway, so the slow part is left out.
  if (code) for (const [by, size] of TRIES) {
    const done = (r) => r.secondPrinted || r.inCode === false;
    b = readBack(code, text(await reader.lines(pic, grown(corners, by), (l) => done(readBack(code, text(l), f.cnic)), size)), f.cnic);
    if (done(b) || b.known === false) break;
  }
  if (found?.position) { const at = unflatten(flatten(corners)), p = found.position; numbers.code = [p.topLeft, p.bottomRight].map((q) => at([q.x, q.y])); }
  const { steps, result } = judge(checkCard(f, b, { said }), signs, b.known);
  return { steps, result, codeFound: !!code, numbers };
}

const WORK = { start, front: readTheFront, tilt, back: readTheBack };
self.onmessage = async ({ data }) => {
  try { self.postMessage({ id: data.id, answer: (await WORK[data.what](data)) ?? true }); }
  catch (e) { self.postMessage({ id: data.id, error: String(e?.message || e) }); }
};
