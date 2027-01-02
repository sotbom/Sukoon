#!/usr/bin/env python3
"""Teaches a model to tell an original CNIC from a copy, on your own computer (D-130, docs/CARD_TRAINING.md).

  python card_train.py             opens the tool in your browser, on this computer only
  python card_train.py pretend     fills a folder with made-up cards (--home another-folder), to try it without a real one

Nothing here uses the internet, and no picture leaves the folder "sukoon-cards". The network that looks at the pictures
(backbone.onnx) was trained before, on ordinary photographs. Only what it should conclude about a CNIC is learned here.
"""
import argparse, json, shutil, sys
from pathlib import Path
import numpy as np, cv2, onnxruntime

HERE = Path(__file__).resolve().parent
CW, CH, N = 1280, 807, 224               # the flat card, and what the network takes
SIDES, KINDS = ('front', 'back'), ('originals', 'copies')
PICTURES = {'.jpg', '.jpeg', '.png', '.webp', '.bmp'}
SYNCED = ('onedrive', 'dropbox', 'google drive', 'googledrive', 'icloud')

# ───────────── files ─────────────
def home(path):
    p = Path(path).expanduser().resolve()
    if any(s in str(p).lower() for s in SYNCED): sys.exit(f'{p}\nis in a folder that is copied to the internet. Choose another one.')
    if any((q / '.git').exists() for q in [p, *p.parents]): sys.exit(f'{p}\nis inside a code project. Card pictures must stay out of it.')
    return p
def read(path):   # cv2.imread cannot open names with other letters on Windows
    return cv2.imdecode(np.fromfile(str(path), np.uint8), cv2.IMREAD_COLOR)
def write(path, pic): path.parent.mkdir(parents=True, exist_ok=True); cv2.imencode(path.suffix, pic)[1].tofile(str(path))
def pictures(folder):
    if not folder.exists(): return []
    all_ = sorted(p for p in folder.rglob('*') if p.is_file()); odd = [p for p in all_ if p.suffix.lower() in ('.heic', '.heif')]
    if odd: print(f'{len(odd)} pictures are HEIC and cannot be read, such as {odd[0].name}. Set the camera to JPG.')
    return [p for p in all_ if p.suffix.lower() in PICTURES]

# ───────────── finding the card ─────────────
def in_order(q):   # top left, top right, bottom right, bottom left
    q = np.float32(q).reshape(4, 2); c = q.mean(0); q = q[np.argsort(np.arctan2(q[:, 1] - c[1], q[:, 0] - c[0]))]
    return np.roll(q, -int(np.argmin(q.sum(1))), 0)
def sides(q): return [float(np.hypot(*(q[i] - q[(i + 1) % 4]))) for i in range(4)]
def find_card(pic):
    """The four corners of the card, or None. Every side must be a real edge, with another colour on the other side of it."""
    k = 900 / max(pic.shape[:2]); small = cv2.resize(pic, None, fx=k, fy=k, interpolation=cv2.INTER_AREA); H, W = small.shape[:2]; lab = cv2.cvtColor(small, cv2.COLOR_BGR2LAB); soft = cv2.GaussianBlur(lab, (9, 9), 0).astype(np.float32); best, top = None, 6
    def edge(q):
        c = q.mean(0); worst = 1e9
        for i in range(4):
            a, b = q[i], q[(i + 1) % 4]; t = np.linspace(.12, .88, 24)[:, None]; on = a + (b - a) * t; n = np.array([b[1] - a[1], a[0] - b[0]]); n = n / (np.hypot(*n) + 1e-6); n = n if n @ (on.mean(0) - c) > 0 else -n
            at = lambda p: soft[np.clip(p[:, 1].round().astype(int), 0, H - 1), np.clip(p[:, 0].round().astype(int), 0, W - 1)]
            out, in_ = on + 9 * n, on - 9 * n
            if np.mean((out < 1) | (out > [W - 2, H - 2])) > .1: return 0
            worst = min(worst, float(np.median(np.abs(at(out) - at(in_)).sum(1))))
        return worst
    masks = []
    for blur in (5, 11, 21):
        for c in range(3):
            g = cv2.GaussianBlur(lab[:, :, c], (blur, blur), 0); t = cv2.threshold(g, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)[1]; masks += [t, 255 - t, cv2.dilate(cv2.Canny(g, 15, 50), np.ones((5, 5), np.uint8))]
    for m in masks:
        for size in (3, 11):
            for o in cv2.findContours(cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((size, size), np.uint8)), cv2.RETR_LIST, cv2.CHAIN_APPROX_SIMPLE)[0]:
                o = cv2.convexHull(o); a = cv2.contourArea(o)
                if not .08 * W * H < a < .96 * W * H: continue
                q = next((q for e in (.015, .03, .05) for q in [cv2.approxPolyDP(o, e * cv2.arcLength(o, True), True)] if len(q) == 4), None); q = in_order(cv2.boxPoints(cv2.minAreaRect(o)) if q is None else q)
                s = sides(q); w, h = (s[0] + s[2]) / 2, (s[1] + s[3]) / 2
                if not 1.25 < max(w, h) / max(1, min(w, h)) < 2 or a < .93 * cv2.contourArea(q): continue
                v = edge(q) * (a / (W * H)) ** .25
                if v > top: best, top = q / k, v
    return best
def flat(pic, q):
    w = (sides(q)[0] + sides(q)[2]) / 2
    if w > 1.5 * CW: pic = cv2.GaussianBlur(pic, (0, 0), .4 * w / CW)      # or the fine print would flicker when made smaller
    return cv2.warpPerspective(pic, cv2.getPerspectiveTransform(np.float32(q), np.float32([[0, 0], [CW, 0], [CW, CH], [0, CH]])), (CW, CH), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
def upright(q):   # a card that stands on its side in the picture: turned to lie. Upside down is for the person to see.
    s = sides(q); return np.roll(q, -1, 0) if s[0] + s[2] < s[1] + s[3] else q

def boxes_px(b): return [int(round(np.clip(v, 0, 1) * (CW if i % 2 == 0 else CH))) for i, v in enumerate(b)]
def cover(card, boxes):
    """A plain block over every private place. Not a blur: a blurred number can sometimes be read again."""
    out = card.copy()
    for b in boxes:
        x0, y0, x1, y1 = boxes_px(b)
        if x1 > x0 and y1 > y0: out[y0:y1, x0:x1] = (128, 128, 128)
    return out
_face = None
def faces(card):
    """Where the face is, with the whole photo around it, in 0..1 of the card"""
    global _face
    if _face is None: _face = cv2.FaceDetectorYN.create(str(HERE / 'face.onnx'), '', (CW // 2, CH // 2), .6)
    found = _face.detect(cv2.resize(card, (CW // 2, CH // 2), interpolation=cv2.INTER_AREA))[1]; out = []
    for f in (found if found is not None else []):
        x, y, w, h = [float(v) * 2 for v in f[:4]]; out.append([max(0, (x - .55 * w) / CW), max(0, (y - .5 * h) / CH), min(1, (x + 1.55 * w) / CW), min(1, (y + 1.75 * h) / CH)])
    return out

# ───────────── what the network sees ─────────────
_net = None
def look(batch):
    global _net
    if _net is None:
        if hasattr(onnxruntime, 'disable_telemetry_events'): onnxruntime.disable_telemetry_events()     # Windows: tell Microsoft nothing
        _net = onnxruntime.InferenceSession(str(HERE / 'backbone.onnx'), providers=['CPUExecutionProvider'])
    return _net.run(None, {'x': np.asarray(batch, np.float32)})[0]
def pieces(card, rng=None):
    """The whole card in 5 x 3 pieces, sharp enough to see how it was printed, and once as a whole -> 16 pictures"""
    w, h = CW / 5, CH / 3; out = []
    for j in range(3):
        for i in range(5):
            dx, dy = rng.uniform(-24, 24, 2) if rng is not None else (0, 0)
            x, y = int(np.clip(i * w + dx, 0, CW - w)), int(np.clip(j * h + dy, 0, CH - h)); out.append(cv2.resize(card[y:y + int(h), x:x + int(w)], (N, N), interpolation=cv2.INTER_AREA))
    out.append(cv2.resize(card, (N, N), interpolation=cv2.INTER_AREA)); return np.stack(out)[..., ::-1]
def other_light(card, rng):
    """The same card as if taken by another phone, in another light"""
    p = card.astype(np.float32) * np.float32(rng.uniform(.7, 1.2) * rng.uniform(.93, 1.07, 3)); line = lambda n: np.linspace(-1, 1, n, dtype=np.float32)
    s = line(CW)[None, :, None] * np.float32(rng.uniform(-.15, .15)) + line(CH)[:, None, None] * np.float32(rng.uniform(-.15, .15))
    p = np.clip(p * (1 + s), 0, 255); k = rng.uniform(.55, 1)
    if rng.random() < .5: p = cv2.resize(cv2.resize(p, None, fx=k, fy=k, interpolation=cv2.INTER_AREA), (CW, CH), interpolation=cv2.INTER_LINEAR)
    p = np.uint8(np.clip(p + rng.standard_normal(p.shape, np.float32) * np.float32(rng.uniform(0, 5)), 0, 255))
    return cv2.imdecode(cv2.imencode('.jpg', p, [cv2.IMWRITE_JPEG_QUALITY, int(rng.integers(60, 96))])[1], 1)
def spectrum(card):
    """How the card was printed: the dots of a printer and the grain of paper show as peaks at their own fineness -> 15 pieces, 96 numbers"""
    w, h = CW // 5, CH // 3; win = np.outer(np.hanning(h), np.hanning(w)).astype(np.float32); r = np.hypot(np.fft.fftfreq(h)[:, None], np.fft.rfftfreq(w)[None]); rings = [(r >= .03 * a + .02) & (r < .03 * a + .05) for a in range(16)]; out = []
    lab = cv2.cvtColor(card.astype(np.float32) / 255, cv2.COLOR_BGR2LAB)
    for j in range(3):
        for i in range(5):
            t = lab[j * h:j * h + h, i * w:i * w + w]; P = np.log(np.abs(np.fft.rfft2((t - t.mean((0, 1))) * win[..., None], axes=(0, 1))) ** 2 + 1e-2); row = []
            for c in range(3):
                for q in rings: v = P[..., c][q]; m = np.median(v); row += [m, np.percentile(v, 99.5) - m]
            out.append(row)
    return np.array(out, np.float32)
def seen(card, times=0, seed=0):   # -> for each way of looking (pieces, whole, print): times + 1, parts, numbers
    rng = np.random.default_rng(seed); all_ = []
    for t in range(times + 1): c = other_light(card, rng) if t else card; f = look(pieces(c, rng if t else None)); all_.append((f[:15], f[15:], spectrum(c)))
    return [np.stack(v) for v in zip(*all_)]

# ───────────── learning ─────────────
def sums(X, y, c):   # what ridge regression needs to know of a group of pictures
    X1 = np.concatenate([X, np.ones((len(X), 1), X.dtype)], 1); return (X1 * c[:, None]).T @ X1, X1.T @ (y * c)
def solve(S, lam): A, b = sum(s[0] for s in S), sum(s[1] for s in S); return np.linalg.solve(A + np.diag([lam * np.trace(A) / len(A)] * (len(A) - 1) + [1e-6]), b)
LAMS = (1e-3, 1e-2, 1e-1, 1)
def auc(s, y): a, b = s[y > 0], s[y < 0]; return float(np.mean((a[:, None] > b[None]) + .5 * (a[:, None] == b[None]))) if len(a) and len(b) else .5
def learn(ways, y, card, seed=0, folds=5):
    """ways: for each way of looking: pictures, times, parts, numbers. Whole cards are kept out in turn -> heads, and the answer for each picture from a model that never saw its card"""
    cards = np.unique(card); np.random.default_rng(seed).shuffle(cards); folds = min(folds, len(cards)); fold = np.array([int(np.where(cards == c)[0][0]) % folds for c in card])
    heads, held, shares = [], np.zeros(len(y)), np.zeros(len(y))
    for G in ways:
        n, t, p, d = G.shape; flatG = G.reshape(-1, d); mean, std = flatG.mean(0), flatG.std(0) + 1e-3; Z = ((G - mean) / std).astype(np.float64)
        weight = np.array([1 / max(1, np.sum(y == v)) for v in y]); S = []
        for f in range(folds):
            q = fold == f; S.append(sums(Z[q].reshape(-1, d), np.repeat(y[q], t * p), np.repeat(weight[q], t * p)))
        plain = Z[:, 0].mean(1); use = lambda w, q: plain[q] @ w[:-1] + w[-1]
        def best(fs):      # how strict to be and how much this way of looking counts, found without the cards that are kept out
            if len(fs) < 2: return .1, 1, 1
            tries = []
            for l in LAMS:
                h = np.zeros(len(y))
                for f in fs: q = fold == f; h[q] = use(solve([S[g] for g in fs if g != f], l), q)
                q = np.isin(fold, fs); tries.append((auc(h[q], y[q]), l, h[q].std() + 1e-6))
            a, l, spread = max(tries); return l, max(.02, a - .5) ** 2, spread
        for f in range(folds): rest = [g for g in range(folds) if g != f]; l, k, spread = best(rest); q = fold == f; held[q] += use(solve([S[g] for g in rest], l), q) / spread * k; shares[q] += k
        l, k, spread = best(list(range(folds))); w = solve(S, l); heads.append({'mean': mean, 'std': std, 'w': w[:-1] / spread, 'b': w[-1] / spread, 'share': k})
    held /= shares; a, b = 3., 0.; t = (y + 1) / 2 * .96 + .02; c = np.where(y > 0, 1 / np.sum(y > 0), 1 / np.sum(y < 0))      # from a number to a chance
    for _ in range(3000): e = (1 / (1 + np.exp(-(a * held + b))) - t) * c; a, b = max(.1, a - 2 * np.sum(e * held)), b - .5 * np.sum(e)
    return heads, (a, b), 1 / (1 + np.exp(-(a * held + b)))
def answer(model, ways):
    s = sum(np.mean((f[0] - h['mean']) / h['std'] @ h['w'] + h['b']) * h['share'] for f, h in zip(ways, model['heads'])) / sum(h['share'] for h in model['heads'])
    return float(1 / (1 + np.exp(-(model['scale'][0] * s + model['scale'][1]))))

# ───────────── edited text ─────────────
# Each line of print is measured, and compared with the other lines of the same card: how sharp its edges are, how dark and
# what shape its letters are (another font), and whether the paper behind it is the same. Only these numbers are kept, never the letters.
def measure(card, box):
    a, b = ink_and_paper(card, box), letters(card, box); return None if a is None or b is None else np.concatenate([a, b])
def ink_and_paper(card, box):
    x0, y0, x1, y1 = boxes_px(box); w, h = x1 - x0, y1 - y0
    if w < 20 or h < 12: return None
    m = max(4, h // 3); X0, Y0, X1, Y1 = max(0, x0 - m), max(0, y0 - m), min(CW, x1 + m), min(CH, y1 + m)
    area = card[Y0:Y1, X0:X1].astype(np.float32); lab = cv2.cvtColor(area / 255, cv2.COLOR_BGR2LAB); L = lab[..., 0]; inside = np.zeros(L.shape, bool); inside[y0 - Y0:y1 - Y0, x0 - X0:x1 - X0] = True
    lo, hi = np.percentile(L[inside], [4, 75]); con = hi - lo
    if con < 8: return None
    ink = (L < (lo + hi) / 2) & inside; n = int(ink.sum())
    if n < 30: return None
    near = cv2.dilate(ink.astype(np.uint8), np.ones((5, 5))) > 0; paper, ring = inside & ~near, ~inside & ~near
    if paper.sum() < 30 or ring.sum() < 30: return None
    gx, gy = cv2.Sobel(L, cv2.CV_32F, 1, 0) / 8, cv2.Sobel(L, cv2.CV_32F, 0, 1) / 8; g = np.hypot(gx, gy); edge = near & inside
    fine = L - cv2.GaussianBlur(L, (0, 0), 1.2); mid = cv2.GaussianBlur(L, (0, 0), 1.2) - cv2.GaussianBlur(L, (0, 0), 5)
    around = float(np.count_nonzero(ink & ~(cv2.erode(ink.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0))); rows = np.where(ink.sum(1) > .04 * w)[0]; tall = (rows[-1] - rows[0] + 1) if len(rows) else h
    both = lambda f, a, b: np.log((f[a].std() + .15) / (f[b].std() + .15)); dark = ink & (L <= np.percentile(L[ink], 50))
    return np.array([np.log(np.percentile(g[edge], 95) / con + 1e-3), np.log(np.percentile(g[edge], 80) / con + 1e-3), np.log(fine[paper].std() + .15), np.log(mid[paper].std() + .15),
        both(fine, paper, ring), both(mid, paper, ring), np.hypot(*(lab[..., c][paper].mean() - lab[..., c][ring].mean() for c in (1, 2))), abs(L[paper].mean() - L[ring].mean()),
        lo, lab[..., 1][dark].mean(), lab[..., 2][dark].mean(), np.log(2 * n / (around + 1)), np.log(tall)], np.float32)
def letters(card, box):   # the shape of the letters, all brought to the same height
    x0, y0, x1, y1 = boxes_px(box); g = cv2.cvtColor(card[y0:y1, x0:x1], cv2.COLOR_BGR2GRAY).astype(np.float32); g = g - cv2.GaussianBlur(g, (0, 0), 25); lo, hi = np.percentile(g, [4, 75])
    if hi - lo < 8: return None
    a = np.clip((hi - g) / (hi - lo), 0, 1).astype(np.float32); ink = a > .5; rows = np.where(ink.sum(1) > .04 * ink.shape[1])[0]
    if len(rows) < 6 or ink.sum() < 30: return None
    a = a[rows[0]:rows[-1] + 1]; k = 48 / a.shape[0]; a = cv2.resize(a, None, fx=k, fy=k, interpolation=cv2.INTER_AREA if k < 1 else cv2.INTER_CUBIC); b = (a > .5).astype(np.uint8)
    gx, gy = cv2.Sobel(a, cv2.CV_32F, 1, 0), cv2.Sobel(a, cv2.CV_32F, 0, 1); way = np.histogram(np.mod(np.arctan2(gy, gx), np.pi), 12, (0, np.pi), weights=np.hypot(gx, gy))[0]; way = way / (way.sum() + 1e-6)
    d = cv2.distanceTransform(b, cv2.DIST_L2, 3); thick = d[(d >= cv2.dilate(d, np.ones((3, 3), np.uint8))) & (d > 0)]
    if len(thick) < 5: return None
    st = cv2.connectedComponentsWithStats(b)[2][1:]; st = st[st[:, 4] > 40]; wide = st[:, 2] if len(st) else np.array([20]); gap = b.sum(0) == 0; gaps = np.diff(np.where(np.diff(np.r_[0, gap, 0]) != 0)[0])[::2] if gap.any() else np.array([0])
    row = cv2.resize(a.mean(1)[:, None], (1, 8), interpolation=cv2.INTER_AREA)[:, 0]; row = row / (row.sum() + 1e-6)
    return np.r_[way * 5, np.percentile(thick, [25, 50, 85]) / 5, b.mean() * 3, np.median(wide) / 20, np.percentile(wide, 85) / 20, np.median(gaps) / 8, row * 8, ((a > .2) & (a < .8)).sum() / (b.sum() + 1), thick.std() / 3].astype(np.float32)
def compared(ms):   # each line against the middle of the others -> the differences, None where a line could not be measured
    good = [m for m in ms if m is not None]
    return [None if m is None or len(good) < 4 else m - np.median([o for o in good if o is not m], 0) for m in ms]
def small_net(X, y, seed, H=32, steps=3000):
    """Two small layers, trained on differences between lines (Adam, with a little noise so that it does not learn them by heart)"""
    rng = np.random.default_rng(seed); d = X.shape[1]; w = [rng.normal(size=(d, H)) * np.sqrt(2 / d), np.zeros(H), rng.normal(size=(H, 16)) * np.sqrt(2 / H), np.zeros(16), rng.normal(size=16) * .1, np.zeros(1)]; m = [0 * a for a in w]; v = [0 * a for a in w]; P, N = np.where(y > 0)[0], np.where(y < 0)[0]
    for i in range(steps):
        q = np.r_[rng.choice(P, 64), rng.choice(N, 192)]; x = X[q] + rng.normal(0, .15, (256, d)); a = x @ w[0] + w[1]; A = np.maximum(a, 0); b = A @ w[2] + w[3]; B = np.maximum(b, 0); e = (1 / (1 + np.exp(-(B @ w[4] + w[5]))) - (y[q] > 0)) / 256
        gb = e[:, None] * w[4] * (b > 0); ga = gb @ w[2].T * (a > 0); rate = 1e-3 * (1 + np.cos(np.pi * i / steps))
        for k, g in enumerate([x.T @ ga, ga.sum(0), A.T @ gb, gb.sum(0), B.T @ e, e.sum(keepdims=True)]):
            m[k] = .9 * m[k] + .1 * g; v[k] = .999 * v[k] + .001 * g * g; w[k] = w[k] - rate * (m[k] / (1 - .9 ** (i + 1)) / (np.sqrt(v[k] / (1 - .999 ** (i + 1))) + 1e-8) + (.02 * w[k] if w[k].ndim > 1 else 0))
    return w
def net_scores(nets, mean, std, D):
    Z = np.clip((np.asarray(D, float) - mean) / std, -6, 6); up = lambda z: np.maximum(z, 0); return np.mean([up(up(Z @ w[0] + w[1]) @ w[2] + w[3]) @ w[4] + w[5] for w in nets], 0)
_fonts = None
def fonts():
    global _fonts
    if _fonts is None:
        names = ('arial', 'calibri', 'tahoma', 'verdana', 'times', 'segoeui', 'cour', 'dejavusans', 'carlito', 'liberation', 'inter', 'loma'); found = []
        for d in (Path('C:/Windows/Fonts'), Path('/usr/share/fonts'), Path('/System/Library/Fonts'), Path('/Library/Fonts')):
            if d.exists(): found += [str(p) for p in d.rglob('*.ttf') if p.stem.lower().startswith(names) and not any(k in p.stem.lower() for k in ('italic', 'oblique', 'wing'))]
        _fonts = sorted(found) or [None]
    return _fonts
def edited(card, boxes, i, rng):
    """The same card with line i changed, the way people do it: another text on a patch, or pieces of other lines -> card, how"""
    from PIL import Image, ImageDraw, ImageFont
    x0, y0, x1, y1 = boxes_px(boxes[i]); w, h = x1 - x0, y1 - y0; p = card.copy(); spot = p[y0:y1, x0:x1]; g = cv2.cvtColor(spot, cv2.COLOR_BGR2GRAY); cut = (np.percentile(g, 4) + np.percentile(g, 75)) / 2
    ink = cv2.dilate((g < cut).astype(np.uint8), np.ones((3, 3), np.uint8)); colour = np.median(spot[g <= np.percentile(g, 8)], 0); clean = cv2.inpaint(spot, ink, 3, cv2.INPAINT_TELEA)
    if rng.random() < .5: clean = np.uint8(np.clip(cv2.GaussianBlur(clean, (0, 0), 6) + rng.normal(0, 1, clean.shape), 0, 255))      # a plain patch instead of a careful repair
    how = 'moved' if rng.random() < .3 else 'typed'
    if how == 'moved':      # digits taken from elsewhere on the same card, the hardest to see
        others = [b for j, b in enumerate(boxes) if j != i and .6 < (b[3] - b[1]) / (boxes[i][3] - boxes[i][1]) < 1.6]
        if not others: how = 'typed'
        else:
            out = clean.copy(); x = 0
            while x < w:
                a0, b0, a1, b1 = boxes_px(others[rng.integers(len(others))]); src = card[b0:b1, a0:a1]; cw = int(min(w - x, max(8, h * rng.uniform(.5, 1.5)), src.shape[1])); s = int(rng.integers(0, max(1, src.shape[1] - cw + 1))); q = cv2.resize(src[:, s:s + cw], (cw, h), interpolation=cv2.INTER_LINEAR)
                out[:, x:x + cw] = np.minimum(out[:, x:x + cw], q) if rng.random() < .5 else q; x += cw
            p[y0:y1, x0:x1] = out
    if how == 'typed':
        k = 4; f = fonts()[rng.integers(len(fonts()))]; size = max(8, int(h * k * rng.uniform(.5, .68))); font = ImageFont.truetype(f, size) if f else ImageFont.load_default(size); chars = '0123456789' if rng.random() < .6 else 'ABDEHIKLMNORSTU'
        im = Image.new('L', (w * k, h * k)); d = ImageDraw.Draw(im); t = ''
        while d.textlength(t, font) < w * k * .78 and len(t) < 40: t += str(rng.choice(list(chars))) if len(t) % 6 != 5 else rng.choice(['-', '.', ' '])
        d.text((h * k * .3, h * k / 2), t, 255, font, anchor='lm'); a = cv2.resize(np.array(im), (w, h), interpolation=cv2.INTER_AREA).astype(np.float32) / 255; s = rng.uniform(0, 1.1); a = (cv2.GaussianBlur(a, (0, 0), s) if s > .3 else a)[..., None]
        p[y0:y1, x0:x1] = np.uint8(np.clip(clean * (1 - a) + np.clip(colour + rng.normal(0, 12), 0, 255) * a, 0, 255))
    return p, how
def lines_of(card, boxes): return compared([measure(card, b) for b in boxes])
def edit_samples(card, boxes, seed, each=10):
    """What is kept of a card for learning about edits: differences only. Half of them as if photographed once more."""
    rng = np.random.default_rng(seed); tolist = lambda v: None if v is None else np.round(v, 3).tolist(); same, changed = [], []
    for v in range(4): same.append([tolist(d) for d in lines_of(other_light(card, rng) if v else card, boxes) if d is not None])
    good = [i for i, d in enumerate(lines_of(card, boxes)) if d is not None]
    for _ in range(each if good else 0):
        i = good[rng.integers(len(good))]; p, how = edited(card, boxes, i, rng); again = rng.random() < .5; d = lines_of(other_light(p, rng) if again else p, boxes)[i]
        if d is not None: changed.append([how, again, tolist(d)])
    return {'same': same, 'changed': changed}
def learn_edits(samples, card, tell=print, seed=0, folds=5):
    """-> model, text. The limit is set so that few untouched cards are called edited."""
    cards = np.unique(card); np.random.default_rng(seed).shuffle(cards); folds = min(folds, len(cards)); fold = np.array([int(np.where(cards == c)[0][0]) % folds for c in card]); X, y, f = [], [], []
    for s, k in zip(samples, fold):
        for v in s['same']: X += v; y += [-1] * len(v); f += [k] * len(v)
        for c in s['changed']: X.append(c[2]); y.append(1); f.append(k)
    X = np.array(X, float); y = np.array(y, float); f = np.array(f); mean, std = X.mean(0), X.std(0) + 1e-3; Z = np.clip((X - mean) / std, -6, 6); plain, got = [], []
    for g in range(folds):
        tell(f'Learning about edited text: {g + 1} of {folds + 1}'); nets = [small_net(Z[f != g], y[f != g], q) for q in range(2)]; score = lambda D: net_scores(nets, mean, std, D)
        for s, k in zip(samples, fold):
            if k == g: plain += [max(score(v)) for v in s['same'] if v]; got += [(c[0], c[1], float(score([c[2]])[0])) for c in s['changed']]
    plain = np.array(plain); limit = float(np.quantile(plain, .95)); rate = lambda q: f'{sum(v[2] > limit for v in q)} of {len(q)}'
    text = ['\nEdited text, on cards the model had never seen (edits made by this tool on your own pictures):', f'  untouched pictures it would call edited: {int(np.sum(plain > limit))} of {len(plain)}', f'  noticed when new text was typed:         {rate([g for g in got if g[0] == "typed"])}',
            f'  noticed when digits were moved:          {rate([g for g in got if g[0] == "moved"])}', f'  of all of them, photographed once more:  {rate([g for g in got if g[1]])}']
    return {'mean': mean.tolist(), 'std': std.tolist(), 'nets': [[a.round(6).tolist() for a in small_net(Z, y, q)] for q in range(2)], 'limit': limit}, text
def edit_scores(model, card, boxes):   # how far each line is above the limit; None: could not be measured
    nets = [[np.array(a) for a in w] for w in model['nets']]; D = lines_of(card, boxes)
    return [None if d is None else float(net_scores(nets, np.array(model['mean']), np.array(model['std']), [d])[0] - model['limit']) for d in D]

# ───────────── how well the reader reads ─────────────
def reading_report(rows):
    """rows: what was read, and what the card really says. The report holds no name and no number, so it can be shared."""
    import difflib
    kinds = {'CNIC number': [0, 0], 'dates': [0, 0], 'other lines': [0, 0]}; letters = [0, 0]; mixed = {}
    for r in rows:
        if r.get('real') is None: continue
        a, b = ' '.join(r['read'].split()), ' '.join(r['real'].split()); d = ''.join(filter(str.isdigit, b)); k = 'CNIC number' if len(d) == 13 and len(b) <= 17 else 'dates' if len(d) == 8 and len(b) <= 12 else 'other lines'
        kinds[k][1] += 1; kinds[k][0] += a == b
        for op, i, j, x, z in difflib.SequenceMatcher(None, a, b, False).get_opcodes():
            letters[1] += z - x
            if op == 'equal': letters[0] += z - x
            elif op == 'replace' and j - i == z - x:
                for p, q in zip(a[i:j], b[x:z]): mixed[(q, p)] = mixed.get((q, p), 0) + 1
    if not letters[1]: return ['\nReading: you have not marked any line as right or wrong yet.']
    out = ['\nReading, compared with what you said is on the card:'] + [f'  {k}: {v[0]} of {v[1]} exactly right' for k, v in kinds.items() if v[1]] + [f'  letters and digits: {letters[0]} of {letters[1]} right']
    often = sorted(mixed.items(), key=lambda x: -x[1])[:8]
    return out + (['  most often mixed up: ' + ', '.join(f'{q} read as {p} ({n})' for (q, p), n in often)] if often else [])

# ───────────── the steps ─────────────
def load(path, other): return json.loads(path.read_text('utf8')) if path.exists() else other
def save(path, x): path.parent.mkdir(parents=True, exist_ok=True); t = path.with_suffix('.tmp'); t.write_text(json.dumps(x, ensure_ascii=False, indent=1), 'utf8'); t.replace(path)
def folders(root, count=30):
    for k in KINDS:
        for i in range(1, count + 1): (root / 'pictures' / k / f'card-{i:02d}').mkdir(parents=True, exist_ok=True)
def todo(root):
    done = load(root / 'prepared' / 'list.json', {}); all_ = [(k, p, p.relative_to(root / 'pictures').as_posix()) for k in KINDS for p in pictures(root / 'pictures' / k)]
    return all_, [x for x in all_ if x[2] not in done], done
def keep(root, name, card, side, covers, lines):
    """Saves one picture that the person has looked at: the covered card, the numbers about its lines, and the readings."""
    p = root / 'pictures' / name; kind = name.split('/')[0]; folder = p.parent.name; out = f'{kind}/{folder}/{p.stem}-{side}.png'; write(root / 'prepared' / out, cover(card, covers))
    boxes = [l['box'] for l in lines if l.get('text')]; edits = load(root / 'prepared' / 'edits.json', {}); edits[name] = {'card': folder, **edit_samples(card, boxes, len(edits))}; save(root / 'prepared' / 'edits.json', edits)
    said = load(root / 'private' / 'readings.json', {}); said[name] = [{'side': side, 'read': l['text'], 'real': l.get('real')} for l in lines if l.get('text') or l.get('real')]; save(root / 'private' / 'readings.json', said)
    done = load(root / 'prepared' / 'list.json', {}); done[name] = {'file': out, 'kind': kind, 'card': folder, 'side': side}; save(root / 'prepared' / 'list.json', done)
def train(root, times=5, tell=lambda t: print(t, flush=True)):
    rows = [v for v in load(root / 'prepared' / 'list.json', {}).values() if v]; out = {'name': 'card-model', 'backbone': 'mobilenetv3_small_100', 'size': [CW, CH], 'sides': {}}; text = []
    for side in SIDES:
        R = [r for r in rows if r['side'] == side]; y = np.array([1. if r['kind'] == 'originals' else -1. for r in R]); card = np.array([r['card'] for r in R])
        if min(len({r['card'] for r in R if r['kind'] == k}) for k in KINDS) < 3: text.append(f'\nThe {side}: pictures of at least 3 original cards and 3 copies are needed. Left out.'); continue
        F = []
        for i, r in enumerate(R):
            if i % 5 == 0: tell(f'Looking at the {side}: {i + 1} of {len(R)}')
            F.append(seen(read(root / 'prepared' / r['file']), times, i))
        tell(f'Learning about the {side}'); heads, scale, held = learn([np.stack(w) for w in zip(*F)], y, card); o, c = held[y > 0], held[y < 0]; no = len(set(card[y > 0])); nc = len(set(card[y < 0]))
        text += [f'\nThe {side}, on cards the model had never seen:', f'  originals it would refuse: {np.sum(o < .5)} of {len(o)} pictures ({no} cards)', f'  copies it would accept:    {np.sum(c >= .5)} of {len(c)} pictures ({nc} cards)',
                 f'  With so few cards, even no mistakes at all still means that up to about {min(100, round(300 / min(no, nc)))} in 100 could go wrong.']
        out['sides'][side] = {'heads': [{k: np.asarray(v, np.float32).round(6).tolist() for k, v in h.items()} for h in heads], 'scale': [float(s) for s in scale], 'cards': [no, nc]}
    E = [e for e in load(root / 'prepared' / 'edits.json', {}).values() if e['changed']]
    if len({e['card'] for e in E}) >= 3: out['edits'], t = learn_edits(E, np.array([e['card'] for e in E]), tell); text += t
    text += reading_report([r for v in load(root / 'private' / 'readings.json', {}).values() for r in v])
    if out['sides'] or 'edits' in out: save(root / 'model' / 'card-model.json', out)
    text += ['\nThe model knows only the kinds of copy you showed it. Another kind, such as a printed plastic card, may pass.']; text = '\n'.join(text).strip()
    (root / 'model').mkdir(parents=True, exist_ok=True); (root / 'model' / 'result.txt').write_text(text, 'utf8'); return text
def judge(root, card, side, covers, lines):
    m = load(root / 'model' / 'card-model.json', None)
    if not m: raise ValueError('Train the model first.')
    boxes = [l['box'] for l in lines if l.get('text')]; out = {'original': None, 'edits': []}
    if side in m['sides']: s = m['sides'][side]; out['original'] = answer({'heads': [{k: np.asarray(v) for k, v in h.items()} for h in s['heads']], 'scale': s['scale']}, seen(cover(card, covers)))
    if 'edits' in m: out['edits'] = [b for b, v in zip(boxes, edit_scores(m['edits'], card, boxes)) if v is not None and v > 0]
    return out
def forget(root): shutil.rmtree(root / 'prepared', ignore_errors=True); shutil.rmtree(root / 'private', ignore_errors=True)
def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter); a.add_argument('step', nargs='?', default='open', choices=['open', 'train', 'pretend'])
    a.add_argument('--home', default=str(Path.home() / 'sukoon-cards')); a.add_argument('--cards', type=int, default=12); a.add_argument('--port', type=int, default=8777); a.add_argument('--no-browser', action='store_true'); o = a.parse_args(); root = home(o.home)
    if o.step == 'pretend': import pretend; pretend.make(root, o.cards)
    elif o.step == 'train': print(train(root))
    else: folders(root); import page; page.serve(root, o.port, not o.no_browser)
if __name__ == '__main__': main()
