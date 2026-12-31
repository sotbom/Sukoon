// The seven lights of a person, as a small ring that can come alive (D-121).
// At rest: a ring of seven pieces, one for each light; the lit ones carry their colour, the others are grey.
// Playing: the ring opens like a string, the string gathers into seven beads (lit ones large and glowing),
// and then it loops back into the ring. It plays only when a person rests on a card or holds it (rest.js).

import { h } from './dom.js';
import { PAL } from './art.js';
import { LIGHTS } from './content/journey.js';

const N = 7, TAU = Math.PI * 2;
const lerp = (a, b, k) => a + (b - a) * k;
const clamp = (v) => Math.min(1, Math.max(0, v));
const ease = (v) => { const k = clamp(v); return k * k * k * (k * (k * 6 - 15) + 10); };
const span = (ms, from, to) => ease((ms - from) / (to - from));

// ───────────── the movement (no drawing here, so it can be tested) ─────────────
export const LOOP = 7000;   // one turn: ring, string, beads, string, ring
// open: 0 ring, 1 straight string. bead: 0 joined pieces, 1 seven beads. spin: turns of the closed ring.
export function poseAt(ms) {
  const at = ((ms % LOOP) + LOOP) % LOOP;
  return {
    open: span(at, 400, 1700) - span(at, 4500, 5800),
    bead: span(at, 1450, 2200) - span(at, 4000, 4700),
    spin: span(at, 5700, 6900) % 1,
  };
}
// A point of the string. s runs from -0.5 to 0.5 along it; the string bends evenly, from a full circle to a line.
export function pointAt(s, { open, spin = 0 }, { r, long, x0, x1, y }) {
  const angle = TAU * (1 - clamp(open)), len = lerp(TAU * r, long, clamp(open) ** 2), cx = lerp(x0, x1, clamp(open));
  if (angle < 0.02) return [cx + s * len, y];
  const R = len / angle, tall = R * (1 - Math.cos(angle / 2)), a = angle * s + TAU * spin;
  return [cx + R * Math.sin(a), y - tall / 2 + R * (1 - Math.cos(a))];
}

export const lightsText = (n) => (n >= N ? 'All seven lights lit' : `${n} of 7 lights lit`);

// n: how many lights are lit. Unknown (an older server): nothing is shown.
// centre: the ring sits in the middle and opens to both sides; otherwise it sits at the left, with words beside it.
// of: the lights themselves, when they are not the ones of the first path (the married path has its own).
export function lightString(n, { centre = false, of = LIGHTS } = {}) {
  if (!Number.isInteger(n) || n < 0) return null;
  const lit = Math.min(n, N), W = 150, H = 32;
  const at = { r: 10, long: 124, x0: centre ? W / 2 : 14, x1: W / 2, y: H / 2 };
  const colour = of.slice(0, N).map((l) => PAL[l.color].c);
  const each = (fn) => colour.map((c, i) => fn(c, i < lit)).join('');
  const el = h('span', { class: 'ld' + (lit === N ? ' ld-full' : '') + (centre ? ' ld-mid' : ''), role: 'img', 'aria-label': lightsText(lit) });
  el.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" fill="none" stroke-linecap="round" aria-hidden="true">`
    + '<path class="ls-thread"/>'
    + each((c, on) => (on ? `<circle class="ls-halo" fill="${c}"/>` : '<circle class="ls-halo"/>'))
    + each((c, on) => `<path class="ls-seg${on ? ' on' : ''}"${on ? ` stroke="${c}"` : ''}/>`) + '</svg>';
  if (!centre) el.append(h('small', { 'aria-hidden': 'true' }, lit === N ? 'All seven lights' : `${lit} of 7 lights`));
  const thread = el.querySelector('.ls-thread'), halos = [...el.querySelectorAll('.ls-halo')], segs = [...el.querySelectorAll('.ls-seg')];

  let pose = { open: 0, bead: 0, spin: 0 };
  function draw(now = 0) {
    const { open, bead } = pose, len = lerp(TAU * at.r, at.long, open ** 2);
    const spot = (s) => { const [x, y] = pointAt(s, pose, at); return [x, y + open * 2 * Math.sin(s * 7 + now * 0.0024)]; };
    const line = (from, to, steps) => 'M' + Array.from({ length: steps + 1 }, (_, k) => spot(lerp(from, to, k / steps)).map((v) => v.toFixed(2)).join(' ')).join('L');
    thread.setAttribute('d', line(-0.5, 0.5, 36));
    thread.style.opacity = bead * 0.8;
    segs.forEach((seg, i) => {
      const on = i < lit, mid = (i + 0.5) / N - 0.5;
      const twinkle = bead * Math.max(0, Math.sin(now * 0.0034 - i * 0.75));      // the light walks along the beads
      const wide = lerp(4.4, on ? 9 + twinkle * 1.6 : 5, bead);
      const half = Math.max(0, lerp(0.92 / N / 2, 0, bead) - wide / 2 / len);      // the round ends are part of the length
      seg.setAttribute('d', line(mid - half, mid + half, half > 0.005 ? 6 : 1));
      seg.setAttribute('stroke-width', wide.toFixed(2));
      const [x, y] = spot(mid);
      halos[i].setAttribute('cx', x.toFixed(2)); halos[i].setAttribute('cy', y.toFixed(2));
      halos[i].setAttribute('r', lerp(5, 8 + twinkle * 2.5, bead).toFixed(2));
      halos[i].style.opacity = on ? (bead * (0.26 + 0.16 * twinkle)).toFixed(3) : 0;
    });
    el.style.setProperty('--ring', clamp(1 - open * 4).toFixed(2));
  }
  draw();

  let frame = 0, run = 0;
  const still = () => document.documentElement.classList.contains('still');
  // loops: after so many turns it goes back to being a ring, so a phone left lying open does not draw for ever
  el.play = ({ loops = Infinity } = {}) => {
    if (el.playing) { el.loops = loops; return; }
    el.playing = true; el.loops = loops;
    if (still()) { pose = { open: 1, bead: 1, spin: 0 }; draw(); return; }          // less motion: the beads, at once
    const token = ++run; let start = null;
    const step = (now) => {
      if (token !== run || !el.isConnected) return;
      start ??= now;
      if (now - start >= LOOP * el.loops) { pose = poseAt(0); draw(now); return; }
      pose = poseAt(now - start); draw(now);
      frame = requestAnimationFrame(step);
    };
    cancelAnimationFrame(frame); frame = requestAnimationFrame(step);
  };
  // Back to the ring from wherever it is, without a jump.
  el.settle = () => {
    if (!el.playing) return;
    el.playing = false;
    const token = ++run, from = pose; let start = null;
    if (still() || !el.isConnected) { pose = { open: 0, bead: 0, spin: 0 }; draw(); return; }
    const ms = 250 + 450 * from.open;
    const step = (now) => {
      if (token !== run) return;
      start ??= now;
      const k = clamp((now - start) / ms);
      pose = { open: from.open * (1 - ease(k)), bead: from.bead * (1 - ease(k * 1.8)), spin: from.spin && lerp(from.spin, 1, ease(k)) % 1 };
      draw(now);
      if (k < 1) frame = requestAnimationFrame(step);
    };
    cancelAnimationFrame(frame); frame = requestAnimationFrame(step);
  };
  return el;
}
