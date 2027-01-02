"""Made-up cards, to try the tool without a real one. They look nothing like a CNIC up close: only the steps are tested."""
import numpy as np, cv2
from card_train import write
W, H = 1720, 1084
def card(rng, side):
    X, Y = np.meshgrid(np.arange(W, dtype=np.float32), np.arange(H, dtype=np.float32)); p = np.ones((H, W, 3), np.float32) * [212, 226, 214]
    for c, s in (((1200, 400), 9), ((300, 900), 11), ((860, -300), 13)): r = np.hypot(X - c[0], Y - c[1] + 20 * np.sin(X / 90)); p -= (np.sin(r / s * 2) > .75)[..., None] * np.array(rng.uniform(10, 45, 3), np.float32)
    p = np.ascontiguousarray(np.clip(p, 0, 255).astype(np.uint8)); put = lambda t, x, y, s=1.3: cv2.putText(p, t, (x, y), cv2.FONT_HERSHEY_DUPLEX, s, (40, 40, 45), 2, cv2.LINE_AA); num = ''.join(map(str, rng.integers(0, 10, 13)))
    put('MADE UP - NOT A REAL CARD', 80, 90)
    if side == 'front':
        for i in range(4): put(''.join(rng.choice(list('ABDEHIKLMNORSTU'), 9)), 480, 260 + 130 * i)
        put(f'{num[:5]}-{num[5:12]}-{num[12]}', 480, 840); put('01.02.2020', 480, 980); put('01.02.2030', 900, 980)
        f = cv2.resize(np.uint8(rng.uniform(60, 220, (7, 5, 3))), (400, 520), interpolation=cv2.INTER_CUBIC); p[290:810, 1240:1640] = f; cv2.rectangle(p, (1460, 50), (1640, 170), (70, 130, 40), -1); cv2.circle(p, (1560, 110), 35, (230, 235, 230), -1)
    else:
        q = cv2.resize(cv2.QRCodeEncoder.create().encode(num + num[:12] + '0'), (464, 464), interpolation=cv2.INTER_NEAREST); p[200:664, 1130:1594] = np.maximum(q, 20)[..., None]; put(num, 1130, 170); put(num[:12], 1130, 730)
        for i in range(4): put(''.join(rng.choice(list('ABDEHIKLMNORSTU'), 14)), 90, 300 + 150 * i)
    return p
def copied(p, rng):
    """A colour copy: fewer details, dots of ink, other colours, and the grain of paper"""
    k = rng.uniform(.45, .75); q = cv2.resize(cv2.resize(p, None, fx=k, fy=k, interpolation=cv2.INTER_AREA), (W, H), interpolation=cv2.INTER_LINEAR).astype(np.float32)
    X, Y = np.meshgrid(np.arange(W), np.arange(H)); s = rng.uniform(4.5, 7)
    for c, a in enumerate(np.radians([15, 75, 45])): d = (np.cos((X * np.cos(a) + Y * np.sin(a)) * 2 * np.pi / s) + np.cos((Y * np.cos(a) - X * np.sin(a)) * 2 * np.pi / s)) / 4 + .5; q[..., c] = .45 * q[..., c] + .55 * 255 * np.clip((q[..., c] / 255 - d) * 3 + .5, 0, 1)
    return np.clip(q * rng.uniform(.88, 1.08, 3) + cv2.GaussianBlur(rng.normal(0, 9, (H, W, 1)).astype(np.float32), (0, 0), 1)[..., None], 0, 255).astype(np.uint8)
def photo(p, rng):
    w, h = 2000, 1500; t = np.ones((h, w, 3), np.float32) * rng.uniform(40, 110, 3); t += cv2.resize(rng.normal(0, 14, (h // 8, w // 60, 3)).astype(np.float32), (w, h))
    s = rng.uniform(.75, .95); q = np.float32([[-W, -H], [W, -H], [W, H], [-W, H]]) / 2 * s * (1 + rng.uniform(-.04, .04, (4, 2))); a = rng.uniform(-.12, .12); q = q @ np.float32([[np.cos(a), np.sin(a)], [-np.sin(a), np.cos(a)]]) + [w / 2 + rng.uniform(-80, 80), h / 2 + rng.uniform(-80, 80)]
    M = cv2.getPerspectiveTransform(np.float32([[0, 0], [W, 0], [W, H], [0, H]]), np.float32(q)); m = cv2.warpPerspective(np.ones((H, W), np.float32), M, (w, h), flags=cv2.INTER_AREA)[..., None]; out = t * (1 - m) + cv2.warpPerspective(p, M, (w, h), flags=cv2.INTER_AREA).astype(np.float32) * m
    X, Y = np.meshgrid(np.linspace(-1, 1, w), np.linspace(-1, 1, h)); out *= (1 + rng.uniform(-.2, .2) * X + rng.uniform(-.2, .2) * Y)[..., None] * rng.uniform(.7, 1.1) * rng.uniform(.94, 1.06, 3)
    g = np.exp(-((X - rng.uniform(-.6, .6)) ** 2 + (Y - rng.uniform(-.6, .6)) ** 2) / rng.uniform(.01, .05))[..., None] * m * rng.uniform(0, .6); out = out * (1 - g) + 255 * g
    return np.uint8(np.clip(cv2.GaussianBlur(out, (0, 0), rng.uniform(.5, 1.4)) + rng.normal(0, 4, out.shape), 0, 255))
def make(root, cards):
    if (root / 'pictures').exists() and any((root / 'pictures').rglob('*.*')): raise SystemExit(f'{root} already has pictures. Choose another folder for made-up cards.')
    for i in range(cards):
        rng = np.random.default_rng(1000 + i); print(f'\rMaking card {i + 1} of {cards}', end='', flush=True)
        for side in ('front', 'back'):
            p = card(rng, side)
            for kind, q in (('originals', p), ('copies', copied(p, rng))):
                for n in range(3): write(root / 'pictures' / kind / f'card-{i + 1:02d}' / f'{side}-{n + 1}.jpg', photo(q, rng))
                if i == 0: write(root / 'check' / f'{kind}-{side}.jpg', photo(q, rng))
    print(f'\nMade-up cards are in {root}')
