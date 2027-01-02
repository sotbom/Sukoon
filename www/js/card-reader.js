// THE CARD READER (D-126): PaddleOCR's small models, run on the phone by ONNX Runtime. Used by card-worker.js and by the
// test page (tools/card-test). The models are not in www/: see card.js.
// Nothing here sends or stores anything. `ort` is handed in, so the same file runs in the page and in Node.
//   picture   { data (RGBA), width, height }
//   corners   the card's four corners in the picture: top left, top right, bottom right, bottom left

// The shape of a bank card, in steps of 32 as the finder needs: small is quicker, large finds smaller print.
export const SMALL = [960, 608], LARGE = [1216, 768];
// What the English reader can answer, in its own order. Place 0 means "nothing here".
const LETTERS = ['', ...'0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`abcdefghijklmnopqrstuvwxyz{|}~!"#$%&\'()*+,-./', ' ', ' '];

// The change from a flat card (0..1, 0..1) to the picture, from the four corners.
export function flatten([a, b, c, d]) {
  const sx = a[0] - b[0] + c[0] - d[0], sy = a[1] - b[1] + c[1] - d[1];
  const dx1 = b[0] - c[0], dx2 = d[0] - c[0], dy1 = b[1] - c[1], dy2 = d[1] - c[1], den = dx1 * dy2 - dx2 * dy1;
  const g = (sx * dy2 - dx2 * sy) / den, h = (dx1 * sy - sx * dy1) / den;
  const m = [b[0] - a[0] + g * b[0], d[0] - a[0] + h * d[0], a[0], b[1] - a[1] + g * b[1], d[1] - a[1] + h * d[1], a[1]];
  return (u, v) => { const w = g * u + h * v + 1; return [(m[0] * u + m[1] * v + m[2]) / w, (m[3] * u + m[4] * v + m[5]) / w]; };
}

// A part of the flat card (in 0..1) as numbers for a model: blue, green, red planes.
function sample(pic, at, [x0, y0, x1, y1], w, h, mean, std) {
  const { data, width, height } = pic, out = new Float32Array(3 * w * h), n = w * h;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let [px, py] = at(x0 + (x1 - x0) * (x + 0.5) / w, y0 + (y1 - y0) * (y + 0.5) / h);
    px = Math.min(width - 1.001, Math.max(0, px - 0.5)); py = Math.min(height - 1.001, Math.max(0, py - 0.5));
    const ix = px | 0, iy = py | 0, fx = px - ix, fy = py - iy, p = (iy * width + ix) * 4, q = p + width * 4;
    for (let k = 0; k < 3; k++) {
      const c = 2 - k;
      const v = (data[p + c] * (1 - fx) + data[p + 4 + c] * fx) * (1 - fy) + (data[q + c] * (1 - fx) + data[q + 4 + c] * fx) * fy;
      out[k * n + y * w + x] = (v / 255 - mean[k]) / std[k];
    }
  }
  return out;
}

// The places the finder marked as text -> boxes in 0..1, made a little larger, top to bottom.
function boxesIn(map, w, h) {
  const seen = new Uint8Array(w * h), out = [], stack = [];
  for (let i = 0; i < map.length; i++) {
    if (seen[i] || map[i] < 0.3) continue;
    let l = w, r = 0, t = h, b = 0, sum = 0, n = 0; stack.push(i); seen[i] = 1;
    while (stack.length) {
      const j = stack.pop(), x = j % w, y = (j / w) | 0; n++; sum += map[j];
      if (x < l) l = x; if (x > r) r = x; if (y < t) t = y; if (y > b) b = y;
      for (const k of [x ? j - 1 : -1, x < w - 1 ? j + 1 : -1, j - w, j + w]) if (k >= 0 && k < map.length && !seen[k] && map[k] >= 0.3) { seen[k] = 1; stack.push(k); }
    }
    const bw = r - l + 1, bh = b - t + 1;
    if (n < 24 || sum / n < 0.5 || bh < 4) continue;
    const grow = Math.max(3, 0.85 * bw * bh / (bw + bh));
    out.push([Math.max(0, l - grow) / w, Math.max(0, t - grow) / h, Math.min(w, r + 1 + grow) / w, Math.min(h, b + 1 + grow) / h]);
  }
  return out.sort((p, q) => p[1] - q[1]);
}

export function makeReader(ort, find, read) {
  // Every line on the card: { text, sure (0..1), box }. Reading is the slow part, so the lines shaped like a number, a
  // date or a short label come first, and `enough(lines)` may stop it there: the long lines are names and Urdu.
  // `everything`: also the places where there is print that it cannot read, such as Urdu (for the training tool, which covers them).
  async function lines(pic, corners, enough = null, [CARD_W, CARD_H] = LARGE, everything = false) {
    const at = flatten(corners);
    const d = sample(pic, at, [0, 0, 1, 1], CARD_W, CARD_H, [0.406, 0.456, 0.485], [0.225, 0.224, 0.229]);
    const map = (await find.run({ [find.inputNames[0]]: new ort.Tensor('float32', d, [1, 3, CARD_H, CARD_W]) }))[find.outputNames[0]].data;
    const out = [], shape = (b) => ((b[2] - b[0]) * CARD_W) / ((b[3] - b[1]) * CARD_H);
    const all = boxesIn(map, CARD_W, CARD_H), long = (b) => shape(b) > 9.2;
    for (const box of enough ? [...all.filter((b) => !long(b)), ...all.filter(long)] : all) {
      const ratio = shape(box);
      if (enough && long(box) && enough(out)) break;
      const w = Math.min(960, Math.max(48, Math.round(48 * ratio)));
      const t = new ort.Tensor('float32', sample(pic, at, box, w, 48, [0.5, 0.5, 0.5], [0.5, 0.5, 0.5]), [1, 3, 48, w]);
      const o = (await read.run({ [read.inputNames[0]]: t }))[read.outputNames[0]];
      const [, steps, kinds] = o.dims; let text = '', last = 0, sum = 0, n = 0;
      for (let i = 0; i < steps; i++) {
        let best = 0, v = -1; for (let k = 0; k < kinds; k++) { const z = o.data[i * kinds + k]; if (z > v) { v = z; best = k; } }
        if (best && best !== last) { text += LETTERS[best] ?? ''; sum += v; n++; }
        last = best;
      }
      if (n || everything) out.push({ text: text.trim(), sure: n ? sum / n : 0, box });
    }
    return out;
  }
  return { lines };
}
