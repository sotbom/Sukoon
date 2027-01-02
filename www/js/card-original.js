// IS IT THE ORIGINAL CARD? (D-127) Signs a phone camera can see, without internet. Pure functions: no screen, no camera.
//   1. place   the number and the dates sit in the two rows of a CNIC, and not in a list on paper
//   2. colour  the picture is not black and white
//   3. shine   when the card is tilted, some of its print changes colour: the flag and the map on both sides turn from
//              green to gold (owner, 2 Jan 2027). The EU's register of documents (PRADO, PAK-BO-02001) also lists an ink
//              that turns from gold to green, and a hologram-like mark, on the front.
//              A colour copy or a picture on a screen keeps the same colours at every angle.
// None of this proves that NADRA made the card, and a genuine card can fail it (worn, dim light, held too still). So a
// failure only ever asks for the original card: it never accuses anyone. Limits are first guesses from made-up cards.
import { numbersIn, datesIn } from './cnic.js';

const mid = (b) => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];

// Where the number and the three dates are, in 0..1 of the card. Places only: nothing of what they say.
export function placesOf(lines) {
  const at = {}, dates = [];
  for (const l of lines) {
    if (numbersIn(l.text).length && !at.number) at.number = mid(l.box);
    const d = datesIn(l.text); if (d.length === 1 && !dates.some((x) => x[0] === d[0])) dates.push([d[0], mid(l.box)]);
  }
  dates.sort((a, b) => a[0] - b[0]);
  if (dates.length === 3) [at.born, at.issued, at.expires] = dates.map((d) => d[1]);
  return at;
}
// Number | date of birth in one row; date of issue | date of expiry in the next. 'no' only when neither row is there.
export function place(at) {
  if (!at.number || !at.born) return 'unread';
  const row = (a, b) => Math.abs(a[1] - b[1]) < 0.07 && b[0] - a[0] > 0.12;
  const one = row(at.number, at.born), two = row(at.issued, at.expires), below = at.issued[1] > at.number[1];
  return one && two && below ? 'ok' : !one && !two ? 'no' : 'unknown';
}

// How much colour there is in a picture of the card: the share of points that are clearly not grey.
export function colourShare({ data, width, height }, at) {
  let n = 0, c = 0;
  for (let v = 0.06; v < 0.95; v += 0.02) for (let u = 0.04; u < 0.97; u += 0.015) {
    const [x, y] = at(u, v), i = (Math.round(y) * width + Math.round(x)) * 4;
    if (x < 0 || y < 0 || x > width - 1 || y > height - 1) continue;
    const r = data[i], g = data[i + 1], b = data[i + 2], hi = Math.max(r, g, b);
    if (hi < 40) continue; n++; if ((hi - Math.min(r, g, b)) / hi > 0.1) c++;
  }
  return n ? c / n : 0;
}
export const colour = (share) => (share > 0.12 ? 'ok' : 'no');

// ───────────── the tilt ─────────────
const W = 192, H = 121, CW = 48, CH = 30;      // the flat card for following it, and the squares for its colours

const mul = (a, b) => { const o = new Float64Array(9); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) o[i * 3 + j] += a[i * 3 + k] * b[k * 3 + j]; return o.map((v) => v / o[8]); };
function inverse(m) {
  const [a, b, c, d, e, f, g, h, i] = m, A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, D = a * A + b * B + c * C;
  return [A, c * h - b * i, b * f - c * e, B, a * i - c * g, c * d - a * f, C, b * g - a * h, a * e - b * d].map((v) => v / D);
}
function solve(M, y) {   // 8 x 8, with the largest pivot
  const n = 8, a = M.map((r, i) => [...r, y[i]]);
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(a[r][c]) > Math.abs(a[p][c])) p = r;
    [a[c], a[p]] = [a[p], a[c]]; if (Math.abs(a[c][c]) < 1e-12) return null;
    for (let r = 0; r < n; r++) if (r !== c) { const k = a[r][c] / a[c][c]; for (let j = c; j <= n; j++) a[r][j] -= k * a[c][j]; }
  }
  return a.map((r, i) => r[n] / r[i]);
}
// The matrix that takes the flat card (-1..1, -1..1) to the picture, from a function made by flatten().
function matrixOf(at) {
  const P = [[-1, -1], [1, -1], [1, 1], [-1, 1]], M = [], y = [];
  for (const [u, v] of P) { const [x, z] = at((u + 1) / 2, (v + 1) / 2); M.push([u, v, 1, 0, 0, 0, -u * x, -v * x]); y.push(x); M.push([0, 0, 0, u, v, 1, -u * z, -v * z]); y.push(z); }
  return [...solve(M, y), 1];
}
function grey(pic, m, out = new Float32Array(W * H)) {
  const { data, width, height } = pic;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const u = (2 * i + 1) / W - 1, v = (2 * j + 1) / H - 1, w = m[6] * u + m[7] * v + m[8], x = (m[0] * u + m[1] * v + m[2]) / w, y = (m[3] * u + m[4] * v + m[5]) / w;
    if (!(x >= 0 && y >= 0 && x < width - 1 && y < height - 1)) { out[j * W + i] = NaN; continue; }
    const a = x | 0, b = y | 0, f = x - a, g = y - b, p = (b * width + a) * 4, q = p + width * 4, l = (k) => data[k] * 0.3 + data[k + 1] * 0.59 + data[k + 2] * 0.11;
    out[j * W + i] = (l(p) * (1 - f) + l(p + 4) * f) * (1 - g) + (l(q) * (1 - f) + l(q + 4) * f) * g;
  }
  return out;
}
// Light changes as the card is tilted, so only the local pattern counts: each point against its surroundings.
function pattern(raw) {
  // Softened first: the fine lines printed on a card shimmer from picture to picture, and would drown the rest.
  const g = new Float32Array(W * H).fill(NaN);
  for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) { const k = j * W + i; g[k] = (raw[k] * 4 + 2 * (raw[k - 1] + raw[k + 1] + raw[k - W] + raw[k + W]) + raw[k - W - 1] + raw[k - W + 1] + raw[k + W - 1] + raw[k + W + 1]) / 16; }
  const R = 6, S = new Float64Array((W + 1) * (H + 1)), Q = new Float64Array((W + 1) * (H + 1)), N = new Float64Array((W + 1) * (H + 1)), out = new Float32Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const v = g[j * W + i], ok = v === v, k = (j + 1) * (W + 1) + i + 1, t = (A, x) => { A[k] = x + A[k - 1] + A[k - W - 1] - A[k - W - 2]; }; t(S, ok ? v : 0); t(Q, ok ? v * v : 0); t(N, ok ? 1 : 0); }
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const a = Math.max(0, i - R), b = Math.min(W, i + R + 1), c = Math.max(0, j - R) * (W + 1), d = Math.min(H, j + R + 1) * (W + 1), s = (A) => A[d + b] - A[c + b] - A[d + a] + A[c + a];
    const n = s(N), m = s(S) / n; out[j * W + i] = (g[j * W + i] - m) / (Math.sqrt(Math.max(0, s(Q) / n - m * m)) + 6);
  }
  return out;
}

// Follows the card from picture to picture (inverse compositional alignment of a flat thing in perspective).
export function follower(pic, at) {
  const first = matrixOf(at); let m = first;
  const T = pattern(grey(pic, first)), J = [], M = Array.from({ length: 8 }, () => new Float64Array(8));
  const edge = 0.9;   // the border may be table, which does not move with the card
  for (let j = 2; j < H - 2; j++) for (let i = 2; i < W - 2; i++) {
    const u = (2 * i + 1) / W - 1, v = (2 * j + 1) / H - 1, k = j * W + i; if (Math.abs(u) > edge || Math.abs(v) > edge) continue;
    const gx = (T[k + 1] - T[k - 1]) * W / 4, gy = (T[k + W] - T[k - W]) * H / 4; if (!(Math.abs(gx) + Math.abs(gy) > 8)) continue;
    const z = -(gx * u + gy * v), d = [gx * u, gx * v, gx, gy * u, gy * v, gy, z * u, z * v];
    J.push([k, d]); for (let a = 0; a < 8; a++) for (let b = 0; b < 8; b++) M[a][b] += d[a] * d[b];
  }
  for (let a = 0; a < 8; a++) M[a][a] *= 1.001;
  const g = new Float32Array(W * H);
  return (next) => {
    let n = m, like = -1;
    // First a slide, for a hand that moved: the best match a few steps away. Then the exact place, lean and turn.
    const P0 = pattern(grey(next, m, g)); let best = -Infinity, sx = 0, sy = 0;
    const look = (dx, dy) => {
      let ab = 0, bb = 0, c = 0;
      for (let q = 0; q < J.length; q += 5) { const k = J[q][0], i = k % W + dx, j = (k / W | 0) + dy; if (i < 0 || j < 0 || i >= W || j >= H) continue; const e = P0[j * W + i]; if (e !== e) continue; ab += e * T[k]; bb += e * e; c++; }
      const v = c > J.length / 10 ? ab / Math.sqrt(bb || 1) : -Infinity; if (v > best) { best = v; sx = dx; sy = dy; }
    };
    for (let dy = -16; dy <= 16; dy += 2) for (let dx = -20; dx <= 20; dx += 2) look(dx, dy);
    for (const [x, y] of [[sx, sy]]) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) look(x + dx, y + dy);
    n = mul(m, [1, 0, 2 * sx / W, 0, 1, 2 * sy / H, 0, 0, 1]);
    for (let it = 0; it < 25; it++) {
      const I = pattern(grey(next, n, g)), y = new Float64Array(8); let ab = 0, aa = 0, bb = 0;
      for (const [k, d] of J) {
        const e = I[k] - T[k]; if (e !== e) continue; ab += I[k] * T[k]; aa += I[k] ** 2; bb += T[k] ** 2;
        const w = Math.abs(e) < 1 ? 1 : 1 / Math.abs(e); for (let a = 0; a < 8; a++) y[a] += d[a] * e * w;
      }
      like = ab / Math.sqrt(aa * bb || 1);
      const s = solve(M, y); if (!s) break;
      n = mul(n, inverse([1 + s[0], s[1], s[2], s[3], 1 + s[4], s[5], s[6], s[7], 1])); if (!n.every(Number.isFinite)) return null;
      if (Math.max(...s.map(Math.abs)) < 5e-4) break;
    }
    if (!(like > 0.55)) return null;    // lost: the next picture starts from the last good place
    m = n; return { m, like };
  };
}
// How far it leans: how unequal the opposite sides look, and how much its shape is squeezed.
function lean(m) {
  const p = (u, v) => { const w = m[6] * u + m[7] * v + m[8]; return [(m[0] * u + m[1] * v + m[2]) / w, (m[3] * u + m[4] * v + m[5]) / w]; };
  const [a, b, c, d] = [p(-1, -1), p(1, -1), p(1, 1), p(-1, 1)], len = (x, y) => Math.hypot(x[0] - y[0], x[1] - y[1]);
  const t = len(a, b), r = len(b, c), o = len(c, d), l = len(d, a);
  return [Math.log(t / o), Math.log(r / l), Math.log((t + o) / (r + l))];
}
// The colour of each square of the card: [red share, green share], without what is blinding or black. NaN: cannot be told.
function squares({ data, width, height }, m) {
  const out = new Float32Array(CW * CH * 2).fill(NaN), K = 4;
  for (let j = 0; j < CH; j++) for (let i = 0; i < CW; i++) {
    let r = 0, g = 0, b = 0, n = 0;
    for (let q = 0; q < K; q++) for (let p = 0; p < K; p++) {
      const u = 2 * (i + (p + 0.5) / K) / CW - 1, v = 2 * (j + (q + 0.5) / K) / CH - 1, w = m[6] * u + m[7] * v + m[8];
      const x = Math.round((m[0] * u + m[1] * v + m[2]) / w), y = Math.round((m[3] * u + m[4] * v + m[5]) / w); if (x < 0 || y < 0 || x >= width || y >= height) continue;
      const k = (y * width + x) * 4, hi = Math.max(data[k], data[k + 1], data[k + 2]); if (hi > 249 || hi < 45) continue;
      r += data[k]; g += data[k + 1]; b += data[k + 2]; n++;
    }
    if (n >= K * K / 2) { const s = r + g + b, k = (j * CW + i) * 2; out[k] = r / s; out[k + 1] = g / s; }
  }
  return out;
}
const median = (a) => { const s = a.filter((x) => x === x).sort((x, y) => x - y); return s.length ? s[s.length >> 1] : NaN; };
const turn = (a, b) => { const d = Math.abs(a - b) % (2 * Math.PI); return d > Math.PI ? 2 * Math.PI - d : d; };
const STRONG = 0.035, TURNED = 0.7, LESS = 0.4;   // how much colour there must be, and how far it must turn (0.7 is 40 degrees)

// The pictures taken while the card is tilted -> { seen, leaned, changed, slightly }: pictures in which the card was followed, how
// far it leaned, and how many of the 1440 squares changed from one clear colour to another. White glare only washes a
// colour out, and does not turn it, so it does not count.
export function shineOf(pics, at) {
  const go = follower(pics[0], at), frames = [], leans = [], early = [];   // early: taken in the first half, with the torch on
  pics.forEach((p, i) => { const f = go(p); if (!f) return; frames.push(squares(p, f.m)); leans.push(lean(f.m)); early.push(i < pics.length / 2); });
  const leaned = frames.length ? Math.max(...[0, 1, 2].map((k) => Math.max(...leans.map((l) => l[k])) - Math.min(...leans.map((l) => l[k])))) : 0;
  if (frames.length < 4) return { seen: frames.length, leaned, changed: 0, slightly: 0 };
  // The camera shifts its white balance: bring the middle colour of every picture to that of the first.
  const middle = (f) => [0, 1].map((c) => median(Array.from({ length: CW * CH }, (_, i) => f[i * 2 + c]))), base = middle(frames[0]);
  const hue = frames.map((f) => {
    const mm = middle(f), h = new Float32Array(CW * CH).fill(NaN);
    for (let i = 0; i < CW * CH; i++) { const r = f[i * 2] - mm[0] + base[0] - 1 / 3, g = f[i * 2 + 1] - mm[1] + base[1] - 1 / 3, x = 2 * r + g; if (Math.hypot(r, g) > STRONG) h[i] = Math.atan2(g * 1.732, x); }
    return h;
  });
  const all = count(hue), part = (on) => count(hue.filter((_, i) => early[i] === on)).changed;
  // The rest only helps to set the limits during the trial: each half by itself, the share of squares with a clear
  // colour, and where on the card the small changes are (6 across, 4 down).
  const clear = hue.reduce((n, h) => n + h.reduce((a, x) => a + (x === x), 0), 0) / (hue.length * CW * CH);
  return { seen: frames.length, leaned, ...all, torch: part(true), plain: part(false), clear, ...swingOf(frames, middle, base, early) };
}
function count(hue) {
  let changed = 0, slightly = 0; const where = new Array(24).fill(0);
  for (let j = 1; j < CH - 1; j++) for (let i = 1; i < CW - 1; i++) {
    const k = j * CW + i; let most = 0, some = 0;
    for (let a = 0; a < hue.length; a++) { const ha = hue[a][k]; if (ha !== ha) continue; let held = 0, less = 0;
      for (let b = 0; b < hue.length; b++) {
        if (hue[b][k] !== hue[b][k]) continue;
        // A small slip in following the card shows a neighbour's colour: that is no change.
        let near = Infinity; for (const d of [0, 1, -1, CW, -CW, CW + 1, CW - 1, 1 - CW, -CW - 1]) { const q = hue[b][k + d]; if (q === q) near = Math.min(near, turn(ha, q)); }
        if (near < 9 && near > TURNED) held++;
        if (near < 9 && near > LESS) less++;
      }
      most = Math.max(most, held); some = Math.max(some, less);
    }
    if (most >= 2) changed++;   // in more than one picture, so that noise does not count
    if (some >= 2) { slightly++; where[(j * 4 / CH | 0) * 6 + (i * 6 / CW | 0)]++; }
  }
  return { changed, slightly, where };
}
// The same question for pale print (V-16: on the owner's card only 7 % of the squares had a clear colour). Not "did the
// colour turn from one clear colour to another", but how far it moved sideways, to another colour. White glare only moves
// a colour towards grey, so it counts for little. Pictures with and without the torch are not compared: the torch itself
// has another colour. For the trial numbers only, until real cards and copies show where the limit is.
// -> { swing: how many squares moved by more than 1, 2, 3, 4 and 6 hundredths, map: 8 rows of 12 letters, a (still) to j }
function swingOf(frames, middle, base, early) {
  const N = CW * CH, F = frames.map((f) => {
    const mm = middle(f), o = new Float32Array(N * 2);
    for (let i = 0; i < N; i++) { const r = f[i * 2] - mm[0] + base[0] - 1 / 3, g = f[i * 2 + 1] - mm[1] + base[1] - 1 / 3; o[i * 2] = 2 * r + g; o[i * 2 + 1] = g * 1.732; }
    return o;
  });
  const side = (x, y, u, v) => { const a = Math.hypot(x, y), b = Math.hypot(u, v), m = Math.max(a, b); return m < 1e-6 ? 0 : x * u + y * v < 0 ? m : Math.abs(x * v - y * u) / m; };
  const swing = [0, 0, 0, 0, 0], cells = Array.from({ length: 96 }, () => []);
  for (let j = 1; j < CH - 1; j++) for (let i = 1; i < CW - 1; i++) {
    const k = j * CW + i; let best = 0;
    for (let a = 0; a < F.length; a++) {
      const x = F[a][k * 2], y = F[a][k * 2 + 1]; if (x !== x) continue; let one = 0, two = 0;   // the second largest, so that one bad picture does not count
      for (let b = 0; b < F.length; b++) {
        if (early[a] !== early[b] || a === b) continue;
        let near = Infinity;   // a small slip in following the card shows a neighbour's colour: that is no change
        for (const d of [0, 1, -1, CW, -CW, CW + 1, CW - 1, 1 - CW, -CW - 1]) { const u = F[b][(k + d) * 2], v = F[b][(k + d) * 2 + 1]; if (u === u) near = Math.min(near, side(x, y, u, v)); }
        if (near === Infinity) continue;
        if (near > one) { two = one; one = near; } else if (near > two) two = near;
      }
      best = Math.max(best, two);
    }
    [0.01, 0.02, 0.03, 0.04, 0.06].forEach((l, q) => { if (best > l) swing[q]++; });
    cells[(j * 8 / CH | 0) * 12 + (i * 12 / CW | 0)].push(best);
  }
  const letter = (c) => 'abcdefghij'[Math.min(9, Math.floor((median(c) || 0) * 100))];
  return { swing, map: Array.from({ length: 8 }, (_, r) => cells.slice(r * 12, r * 12 + 12).map(letter).join('')) };
}
export const ENOUGH = { seen: 8, leaned: 0.08, changed: 10 };
export function shine(s) {
  if (!s) return 'unread';
  if (s.changed >= ENOUGH.changed) return 'ok';
  return s.seen < ENOUGH.seen || s.leaned < ENOUGH.leaned ? 'unread' : 'no';   // not followed, or hardly tilted: try again
}

// Where a point of the picture is on the flat card (0..1): the other way round from flatten().
export function unflatten(at) {
  const m = inverse(matrixOf(at));
  return ([x, y]) => { const w = m[6] * x + m[7] * y + m[8]; return [((m[0] * x + m[1] * y + m[2]) / w + 1) / 2, ((m[3] * x + m[4] * y + m[5]) / w + 1) / 2]; };
}

// The reading (checkCard) together with these signs. 'original': it reads well, but it looks like a copy or like paper,
// so ask for the original. A card with a code we do not know may have other marks as well: nothing is held against it.
export function judge({ steps, result }, signs, known = true) {
  const soft = (v) => (v === 'no' && !known ? 'unknown' : v);
  const all = { ...steps, place: soft(signs.place), colour: signs.colour, shine: soft(signs.shine) }, mine = [all.place, all.colour, all.shine];
  return { steps: all, result: result === 'no' || result === 'unread' ? result : mine.includes('no') ? 'original' : all.shine === 'unread' ? 'unread' : mine.includes('unknown') ? 'partly' : result };
}
