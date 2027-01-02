// IS IT THE ORIGINAL CARD? (D-127) Signs a phone camera can see, without internet. Pure functions: no screen, no camera.
//   1. place   the number and the dates sit in the two rows of a CNIC, and not in a list on paper
//   2. colour  the picture is not black and white
//   3. shine   seen from another side, the flag at the top right of the front turns from green to gold (owner, 2 Jan
//              2027). The card lies flat, the phone looks at it from four sides, and only the flag's colour is compared. The EU's register of documents (PRADO, PAK-BO-02001) also lists an ink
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
  const g = new Float32Array(W * H); let lost = 0;
  // `guess`: the matrix of the frame on the screen, where the card should be. It is tried when the last place does not do.
  return (next, guess) => {
    const f = from(next, m) || (guess && from(next, guess));
    if (f) { m = f.m; lost = 0; } else if (++lost >= 3) m = first;   // lost for a while: look again where the card began
    return f;
  };
  function from(next, m) {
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
    return like > 0.55 ? { m: n, like } : null;
  }
}
// How far it leans: how unequal the opposite sides look, and how much its shape is squeezed.
function lean(m) {
  const p = (u, v) => { const w = m[6] * u + m[7] * v + m[8]; return [(m[0] * u + m[1] * v + m[2]) / w, (m[3] * u + m[4] * v + m[5]) / w]; };
  const [a, b, c, d] = [p(-1, -1), p(1, -1), p(1, 1), p(-1, 1)], len = (x, y) => Math.hypot(x[0] - y[0], x[1] - y[1]);
  const t = len(a, b), r = len(b, c), o = len(c, d), l = len(d, a);
  return [Math.log(t / o), Math.log(r / l), Math.log((t + o) / (r + l))];
}
// The colour of each square of a part of the card (u, v, width, height in 0..1), as [red share, green share], without
// what is blinding or black. NaN: cannot be told.
function squares({ data, width, height }, m, [u0, v0, uw, vh], nx, ny) {
  const out = new Float32Array(nx * ny * 2).fill(NaN), K = 5;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    let r = 0, g = 0, b = 0, n = 0;
    for (let q = 0; q < K; q++) for (let p = 0; p < K; p++) {
      const u = 2 * (u0 + uw * (i + (p + 0.5) / K) / nx) - 1, v = 2 * (v0 + vh * (j + (q + 0.5) / K) / ny) - 1, w = m[6] * u + m[7] * v + m[8];
      const x = Math.round((m[0] * u + m[1] * v + m[2]) / w), y = Math.round((m[3] * u + m[4] * v + m[5]) / w); if (x < 0 || y < 0 || x >= width || y >= height) continue;
      const k = (y * width + x) * 4, hi = Math.max(data[k], data[k + 1], data[k + 2]); if (hi > 249 || hi < 45) continue;
      r += data[k]; g += data[k + 1]; b += data[k + 2]; n++;
    }
    if (n >= K * K / 2) { const t = r + g + b, k = (j * nx + i) * 2; out[k] = r / t; out[k + 1] = g / t; }
  }
  return out;
}
const median = (a) => { const s = a.filter((x) => x === x).sort((x, y) => x - y); return s.length ? s[s.length >> 1] : NaN; };

export const SIDES = ['left', 'right', 'top', 'bottom'];     // the side of the card the phone is moved to: that side looks bigger
const LEAN = { x: 0.16, y: 0.1 }, HELD = 3, KEEP = 6;         // about half as far as the frame shows; pictures wanted and kept on each side
// The shape of a flat card seen from one side, in 0..1 of the frame: what the eye sees from 28 degrees aside, at 1.35
// times the width of the card. Top left, top right, bottom right, bottom left.
export function seenFrom(side) {
  const A = 28 * Math.PI / 180, FAR = 1.35, HIGH = 1 / 1.586, s = Math.sin(A), c = Math.cos(A);
  const q = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]].map(([x, y]) => {
    y *= HIGH; const z = { left: x, right: -x, top: y, bottom: -y }[side] * s, k = FAR / (FAR + z);   // z: further away
    return side === 'left' || side === 'right' ? [x * c * k, y * k / HIGH] : [x * k, y * c * k / HIGH];
  });
  const mx = (Math.max(...q.map((p) => p[0])) + Math.min(...q.map((p) => p[0]))) / 2, my = (Math.max(...q.map((p) => p[1])) + Math.min(...q.map((p) => p[1]))) / 2;
  const fit = Math.min(1, 1 / (2 * Math.max(...q.map((p) => Math.abs(p[0] - mx)))), 1.1 / (2 * Math.max(...q.map((p) => Math.abs(p[1] - my)))));
  return q.map(([x, y]) => [0.5 + (x - mx) * fit, 0.5 + (y - my) * fit]);
}
// The flag, and for comparison three places of the same size, where a colour should stay as it is.
const FLAG = [0.67, 0.04, 0.29, 0.3], OTHERS = [[0.35, 0.04, 0.29, 0.3], [0.35, 0.36, 0.29, 0.3], [0.67, 0.36, 0.29, 0.3]], FX = 18, FY = 12;

// Watches the card while the phone moves to each side. watcher(first picture, from straight above; where the card is in it) ->
//   next(picture, where the frame is in it) -> { seen, done: the sides that have enough pictures, lean: how far towards each side, 1 is enough }
//   result()      -> numbers about colours, see below. Nothing that is written on the card.
export function watcher(first, at) {
  const go = follower(first, at), poses = { flat: [], left: [], right: [], top: [], bottom: [] }; let zero = null, seen = 0, lost = 0;
  const colours = (pic, m) => {
    const all = squares(pic, m, [0.04, 0.05, 0.92, 0.9], 32, 20);
    return { middle: [0, 1].map((c) => median(Array.from({ length: 640 }, (_, i) => all[i * 2 + c]))), parts: [FLAG, ...OTHERS].map((p) => squares(pic, m, p, FX, FY)) };
  };
  const look = (pic, frame) => {
    const f = go(pic, frame && matrixOf(frame)); if (!f) { lost++; return { seen: false, done: done(), lean: {} }; }
    const [top, side] = lean(f.m); seen++;
    if (!zero) { zero = [top, side]; poses.flat.push({ far: 0, ...colours(pic, f.m) }); return { seen: true, done: [], lean: {} }; }
    const x = (side - zero[1]) / LEAN.x, y = (top - zero[0]) / LEAN.y, far = { left: -x, right: x, top: y, bottom: -y };
    for (const s of SIDES) if (far[s] >= 1 && far[s] >= Math.max(...SIDES.map((o) => far[o])) - 1e-9) {
      poses[s].push({ far: far[s], ...colours(pic, f.m) }); poses[s].sort((a, b) => b.far - a.far); poses[s].length = Math.min(KEEP, poses[s].length);
    }
    return { seen: true, done: done(), lean: far };
  };
  const done = () => SIDES.filter((s) => poses[s].length >= HELD);
  look(first);
  return { next: look, result: () => ({ seen, lost, ...compare(poses) }) };
}

// How far a colour moved sideways, to another colour. White glare only moves it towards grey, so it counts for little.
const sideways = (x, y, u, v) => { const m = Math.max(Math.hypot(x, y), Math.hypot(u, v)); return m < 1e-6 ? 0 : x * u + y * v < 0 ? m : Math.abs(x * v - y * u) / m; };
// { sides: pictures on each side, far: how far each leaned, flag: how much the flag's colour moved, others: the same for
//   the three other places, colours: the middle colour of the part of the flag that moved most, on each side [red, green share] }
function compare(poses) {
  const names = Object.keys(poses).filter((k) => poses[k].length), base = poses.flat[0]?.middle;
  const out = { sides: {}, far: {}, flag: 0, others: [], colours: {} };
  for (const k of SIDES) { out.sides[k] = poses[k].length; out.far[k] = poses[k][0]?.far ?? 0; }
  if (!base) return out;
  // One colour for each square and side: the middle of its pictures. The camera shifts its white balance, so the middle
  // colour of every picture is first brought to that of the flat card.
  const sheet = (k, part) => Float32Array.from({ length: FX * FY * 2 }, (_, i) => median(poses[k].map((f) => f.parts[part][i] - f.middle[i % 2] + base[i % 2])));
  const moved = [0, 1, 2, 3].map((part) => {
    const all = names.map((k) => sheet(k, part)), best = [];
    for (let j = 1; j < FY - 1; j++) for (let i = 1; i < FX - 1; i++) {
      const k = j * FX + i; let most = 0;
      for (const a of all) for (const b of all) {
        if (a === b) continue; const x = a[k * 2] - 1 / 3, y = a[k * 2 + 1] - 1 / 3; if (x !== x) continue;
        let near = Infinity;   // a small slip in following the card shows a neighbour's colour: that is no change
        for (const d of [0, 1, -1, FX, -FX, FX + 1, FX - 1, 1 - FX, -FX - 1]) { const u = b[(k + d) * 2] - 1 / 3, v = b[(k + d) * 2 + 1] - 1 / 3; if (u === u) near = Math.min(near, sideways(2 * x + y, y * 1.732, 2 * u + v, v * 1.732)); }
        if (near < Infinity) most = Math.max(most, near);
      }
      best.push([most, k]);
    }
    // the sixth part that moved most: the flag fills only some of its place
    best.sort((a, b) => b[0] - a[0]); best.length = Math.ceil(best.length / 6);
    if (part === 0) names.forEach((k, n) => { out.colours[k] = [0, 1].map((c) => median(best.map(([, i]) => all[n][i * 2 + c]))); });
    return best.reduce((a, x) => a + x[0], 0) / best.length;
  });
  [out.flag, ...out.others] = moved; return out;
}
// A first guess from made-up cards, until real cards and real copies are measured (V-16).
// The owner's original, seen from two sides: flag 0.045, others 0.004 to 0.021 (0.25.3).
export const ENOUGH = { sides: 3, flag: 0.04, times: 1.5 };
export function shine(s) {
  const sides = s ? SIDES.filter((k) => s.sides[k] >= HELD).length : 0;
  if (sides >= 2 && s.flag >= ENOUGH.flag && s.flag >= ENOUGH.times * median(s.others)) return 'ok';
  return sides < ENOUGH.sides ? 'unread' : 'no';   // not seen from enough sides: try again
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
