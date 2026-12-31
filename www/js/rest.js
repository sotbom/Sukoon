// Resting on a card, or holding it (D-121). When the screen has stopped moving, or a finger stays on a card, that one
// card grows a little, opens the part it keeps folded, and its ring of lights plays (light-string.js).
//
//   .is-rest   this card has the person's attention (a little larger, its lights play); ends when the screen moves
//   .is-held   a finger is on it (larger still)
//   .is-open   its folded part is open; stays open until another card is chosen, so the page does not jump

import { haptic } from './dom.js';

export const REST = 900, HOLD = 340, SLIP = 12;   // ms, ms, px
const LOOPS = 6;                                   // turns of the ring while nobody touches the screen

// Which card is the person looking at? The one nearest to a line that travels down the screen as the page is scrolled,
// so that the first and the last card can be chosen too. boxes: [{ top, bottom }] against a screen of this height.
export function chooseCard(boxes, height, progress) {
  const line = height * (0.25 + 0.5 * Math.min(1, Math.max(0, progress || 0)));
  let best = -1, least = Infinity;
  boxes.forEach((b, i) => {
    const seen = Math.min(b.bottom, height) - Math.max(b.top, 0);
    if (seen < Math.min(120, (b.bottom - b.top) * 0.6)) return;   // hardly on the screen
    const away = line < b.top ? b.top - line : line > b.bottom ? line - b.bottom : 0;
    if (away < least) { least = away; best = i; }
  });
  return best;
}

// scroller: the part of the screen that scrolls. cards: the elements in it, each with a .ld (lights) or none.
export function watchRest(scroller, cards) {
  if (!scroller || !cards.length) return;
  let now = null, open = null, timer = 0, press = null, swallow = false, deafUntil = 0;
  const lights = (card) => card.querySelector('.ld');

  const relax = () => {
    if (!now) return;
    now.classList.remove('is-rest', 'is-held');
    lights(now)?.settle?.();
    now = null;
  };
  // Opening one card closes the other. The chosen card must not jump while that happens: it stays where it is, or
  // slides up a little if its folded part would open below the edge of the screen.
  const unfold = (card) => {
    if (open === card || !card.querySelector('.pc-more')) return;
    const place = () => card.offsetTop - scroller.scrollTop;
    const before = place(), skew = card.getBoundingClientRect().top - scroller.getBoundingClientRect().top - before;
    const edge = scroller.clientHeight - parseFloat(getComputedStyle(scroller).paddingBottom) + 14;   // above the tabs
    const until = performance.now() + 560;
    scroller.style.overflowAnchor = 'none';
    open?.classList.remove('is-open');
    card.classList.add('is-open'); open = card;
    const hold = () => {
      const top = before + skew, below = top + card.offsetHeight - edge;
      const off = place() - before + Math.max(0, Math.min(below, top - 12));
      if (Math.abs(off) >= 1) { deafUntil = performance.now() + 120; scroller.scrollTop += off; }
      if (open === card && now === card && performance.now() < until) requestAnimationFrame(hold);
      else if (open === card) { deafUntil = performance.now() + 200; scroller.style.overflowAnchor = ''; }
    };
    requestAnimationFrame(hold);
  };
  const attend = (card, held) => {
    if (now !== card) relax();
    now = card;
    card.classList.add('is-rest');
    card.classList.toggle('is-held', held);
    lights(card)?.play?.({ loops: held ? Infinity : LOOPS });
    unfold(card);
  };

  const settleSoon = () => { clearTimeout(timer); timer = setTimeout(settled, REST); };
  function settled() {
    if (!scroller.isConnected || now) return;
    if (document.hidden || document.querySelector('.sheet-wrap')) return settleSoon();   // something lies over the cards
    const top = scroller.getBoundingClientRect().top, room = scroller.scrollHeight - scroller.clientHeight;
    const i = chooseCard(cards.map((c) => { const b = c.getBoundingClientRect(); return { top: b.top - top, bottom: b.bottom - top }; }),
      scroller.clientHeight, room > 0 ? scroller.scrollTop / room : 0);
    if (i >= 0) attend(cards[i], false);
  }

  scroller.addEventListener('scroll', () => {
    // Our own small correction, not the person. (A finger that starts to scroll ends its hold first: pointercancel.)
    if (performance.now() < deafUntil || press?.held) return;
    clearTimeout(press?.timer); press = null;
    relax(); settleSoon();
  }, { passive: true });

  for (const card of cards) {
    card.addEventListener('pointerdown', (e) => {
      if (e.button) return;
      swallow = false;
      clearTimeout(press?.timer);
      press = { x: e.clientX, y: e.clientY, held: false };
      press.timer = setTimeout(() => { press.held = true; swallow = true; haptic('light'); attend(card, true); }, HOLD);
    }, { passive: true });
    card.addEventListener('pointermove', (e) => {
      if (press && !press.held && Math.hypot(e.clientX - press.x, e.clientY - press.y) > SLIP) { clearTimeout(press.timer); press = null; }
    }, { passive: true });
    const lift = () => { clearTimeout(press?.timer); press = null; if (now === card && card.classList.contains('is-held')) attend(card, false); };
    for (const type of ['pointerup', 'pointercancel', 'pointerleave']) card.addEventListener(type, lift);
    // Letting go after holding is not a tap: it must not open the introduction.
    card.addEventListener('click', (e) => { if (!swallow) return; swallow = false; e.preventDefault(); e.stopImmediatePropagation(); }, true);
    card.addEventListener('contextmenu', (e) => { if (press || swallow) e.preventDefault(); });
  }
  settleSoon();
}
