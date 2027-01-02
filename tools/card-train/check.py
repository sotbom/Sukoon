"""Quick checks of the tool, on made-up cards only: python tools/card-train/check.py"""
import sys, tempfile
from pathlib import Path
sys.dont_write_bytecode = True
import numpy as np
import card_train as T, pretend as P

# The crop follows the edges of the card
for i in range(4):
    rng = np.random.default_rng(1000 + i); got = {}; real = P.cv2.getPerspectiveTransform
    def spy(a, b): got['q'] = b; return real(a, b)
    P.cv2.getPerspectiveTransform = spy; pic = P.photo(P.card(rng, 'front' if i % 2 else 'back'), rng); P.cv2.getPerspectiveTransform = real
    assert np.abs(T.in_order(T.find_card(pic)) - T.in_order(got['q'])).max() < 30, 'the crop is wrong'
# A covered place holds nothing of what was there, and the rest is untouched
card = np.random.default_rng(1).integers(0, 255, (T.CH, T.CW, 3), np.uint8); box = [.2, .2, .5, .3]; out = T.cover(card, [box]); x0, y0, x1, y1 = T.boxes_px(box)
assert (out[y0:y1, x0:x1] == 128).all() and (out[y1:] == card[y1:]).all(), 'the cover is wrong'
# Folders that are copied to the internet, or belong to a code project, are refused
with tempfile.TemporaryDirectory() as d:
    (Path(d) / 'code' / '.git').mkdir(parents=True)
    for bad in (Path(d) / 'OneDrive' / 'cards', Path(d) / 'code' / 'cards'):
        try: T.home(bad)
        except SystemExit: continue
        raise AssertionError(f'{bad} was accepted')
    T.home(Path(d) / 'cards')
print('The training tool checks pass.')
