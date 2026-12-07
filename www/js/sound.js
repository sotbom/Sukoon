// Calm sound effects, synthesised on the device with the Web Audio API.
// There are no audio files: every tone is a few sine waves through a soft reverb,
// tuned to one pentatonic scale so that any sequence of taps sounds consonant.
//
// Use: sfx.tap(), sfx.good(), sfx.light() ...  Everything is a no-op when sound is
// switched off (Me -> Sound) or the browser refuses audio.

import { S, save } from './store.js';

const SCALE = [293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 659.25, 739.99, 880.0]; // D major pentatonic
const BELL = [[1, 1], [2, 0.3], [3.01, 0.09], [4.2, 0.03]];
const BOWL = [[1, 1], [2.71, 0.42], [5.15, 0.16], [8.2, 0.05]];

let ctx = null, bus = null, out = null, verb = null;
let lastSpecific = 0, walk = 3;

export const soundOn = () => S.settings?.sound !== false;
export function setSound(on) {
  S.settings = { ...(S.settings || {}), sound: !!on };
  save();
  if (on) { ensure(); sfx.select(); } else ambience.stop();
}

function impulse(seconds) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.4);
  }
  return buf;
}

function ensure() {
  if (!soundOn()) return null;
  try {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC({ latencyHint: 'interactive' });
      out = ctx.createDynamicsCompressor(); // keeps layered tones from clipping
      out.threshold.value = -16; out.knee.value = 18; out.ratio.value = 5; out.attack.value = 0.004; out.release.value = 0.25;
      const master = ctx.createGain();
      master.gain.value = 0.9;
      out.connect(master); master.connect(ctx.destination);
      bus = ctx.createGain();
      bus.gain.value = 0.8;
      verb = ctx.createConvolver();
      verb.buffer = impulse(2.6);
      const wet = ctx.createGain();
      wet.gain.value = 0.42;
      bus.connect(out); bus.connect(verb); verb.connect(wet); wet.connect(out);
    }
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
    return ctx;
  } catch { return null; }
}

// One struck tone: a few sine partials sharing an exponential decay.
function tone(freq, { at = 0, dur = 0.7, gain = 0.16, attack = 0.005, partials = BELL, detune = 0, to = bus } = {}) {
  const t0 = ctx.currentTime + at;
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, t0);
  env.gain.exponentialRampToValueAtTime(gain, t0 + attack);
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  env.connect(to);
  for (const [mult, amp] of partials) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq * mult;
    osc.detune.value = detune;
    g.gain.value = amp;
    osc.connect(g); g.connect(env);
    osc.start(t0); osc.stop(t0 + dur + 0.05);
  }
}

// A breath of filtered noise: page turns, mist, sent messages.
function air({ at = 0, dur = 0.3, gain = 0.05, from = 500, to = 2200, q = 0.9 } = {}) {
  const t0 = ctx.currentTime + at;
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass'; f.Q.value = q;
  f.frequency.setValueAtTime(from, t0);
  f.frequency.exponentialRampToValueAtTime(to, t0 + dur);
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, t0);
  env.gain.exponentialRampToValueAtTime(gain, t0 + dur * 0.35);
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f); f.connect(env); env.connect(bus);
  src.start(t0);
}

const note = () => { // wander gently through the scale so repeated taps make a small melody
  walk = Math.max(1, Math.min(SCALE.length - 2, walk + [-1, 1, 1, -1, 2, -2][Math.floor(Math.random() * 6)]));
  return SCALE[walk];
};
const play = (fn) => (...args) => {
  lastSpecific = performance.now();
  if (!ensure()) return;
  try { fn(...args); } catch { /* sound is a nicety */ }
};

export const sfx = {
  tap: play(() => tone(note(), { dur: 0.5, gain: 0.11 })),
  soft: play(() => tone(SCALE[0] / 2, { dur: 0.32, gain: 0.1, partials: [[1, 1], [2, 0.18]] })),
  select: play(() => { tone(SCALE[3], { dur: 0.6, gain: 0.12 }); tone(SCALE[5], { at: 0.07, dur: 0.7, gain: 0.1 }); }),
  good: play(() => { tone(SCALE[3], { dur: 0.6, gain: 0.12 }); tone(SCALE[6], { at: 0.1, dur: 0.9, gain: 0.12 }); tone(SCALE[8], { at: 0.2, dur: 1.1, gain: 0.07 }); }),
  gentle: play(() => tone(SCALE[1] / 2, { dur: 0.9, gain: 0.12, attack: 0.03, partials: [[1, 1], [2, 0.22]] })),
  flip: play(() => { air({ dur: 0.22, gain: 0.05, from: 700, to: 2800 }); tone(SCALE[4], { at: 0.05, dur: 0.4, gain: 0.05 }); }),
  mist: play(() => air({ dur: 0.8, gain: 0.06, from: 380, to: 1300, q: 0.5 })),
  send: play(() => { air({ dur: 0.16, gain: 0.03, from: 900, to: 2600 }); tone(SCALE[5], { at: 0.03, dur: 0.35, gain: 0.07 }); }),
  receive: play(() => { tone(SCALE[6], { dur: 0.5, gain: 0.08 }); tone(SCALE[4], { at: 0.11, dur: 0.7, gain: 0.08 }); }),
  breath: play((inward) => air({ dur: 3.4, gain: 0.05, from: inward ? 300 : 800, to: inward ? 800 : 300, q: 0.4 })),
  // A singing bowl: two slightly detuned strikes so the tone slowly beats.
  bowl: play(() => {
    tone(146.83, { dur: 4.8, gain: 0.17, attack: 0.02, partials: BOWL });
    tone(146.83, { dur: 4.8, gain: 0.12, attack: 0.02, partials: BOWL, detune: 7 });
    air({ dur: 0.5, gain: 0.02, from: 1800, to: 500 });
  }),
  // A lantern is lit: the bowl, then the scale climbing like a flame catching.
  light: play(() => {
    tone(146.83, { dur: 5.2, gain: 0.16, attack: 0.02, partials: BOWL });
    tone(146.83, { dur: 5.2, gain: 0.11, attack: 0.02, partials: BOWL, detune: 6 });
    [0, 2, 3, 5, 7, 8].forEach((i, n) => tone(SCALE[i], { at: 0.35 + n * 0.13, dur: 1.6, gain: 0.085 }));
    air({ at: 0.2, dur: 1.2, gain: 0.018, from: 500, to: 3200, q: 0.6 });
  }),
};

// ───────────── ambience: a place you can hear ─────────────
// One number blends two places. 0 is a still night: a breeze, crickets, a grasshopper far off.
// 1 is a full house: many voices talking over one another, cups on saucers. The middle is a
// quiet evening with one or two people. Used by the "A good weekend is…" slider.
// Nothing is recorded. The voices are a formant synthesiser: a buzz shaped by two moving
// filters, the way a mouth shapes a vowel, with no words in it.
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const rnd = (a, b) => a + Math.random() * (b - a);
const VOWELS = [[730, 1090], [270, 2290], [300, 870], [530, 1840], [570, 840], [440, 1020], [660, 1720], [390, 1990]];
let amb = null, ambWanted = null;

function noiseBuffer(seconds) {
  const n = Math.floor(ctx.sampleRate * seconds), buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}
// A cricket: short pulses of one high note, in groups, with silence between groups.
function cricketBuffer({ f, pulses, pulseMs, gapMs, every, seconds }) {
  const sr = ctx.sampleRate, n = Math.floor(sr * seconds), buf = ctx.createBuffer(1, n, sr), d = buf.getChannelData(0);
  for (let t0 = 0.04; t0 + (pulses * (pulseMs + gapMs)) / 1000 < seconds - 0.04; t0 += every * rnd(0.93, 1.09)) { // never quite regular
    const loud = rnd(0.7, 1);
    for (let k = 0; k < pulses; k++) {
      const start = Math.floor((t0 + (k * (pulseMs + gapMs)) / 1000) * sr), len = Math.floor((pulseMs / 1000) * sr);
      for (let i = 0; i < len; i++) d[start + i] += Math.sin((2 * Math.PI * f * (start + i)) / sr) * Math.sin((Math.PI * i) / len) ** 2 * (0.65 + (0.35 * k) / pulses) * loud;
    }
  }
  return buf;
}
// A grasshopper: a dry rattle, in bursts. Rendered as noise chopped at ~24 times a second.
function rattleBuffer(seconds, burst, rate) {
  const sr = ctx.sampleRate, n = Math.floor(sr * seconds), buf = ctx.createBuffer(1, n, sr), d = buf.getChannelData(0);
  for (let i = 0; i < Math.floor(burst * sr); i++) {
    const t = i / sr, swell = Math.sin((Math.PI * t) / burst), chop = Math.max(0, Math.sin(2 * Math.PI * rate * t)) ** 3;
    d[i + Math.floor(0.05 * sr)] = (Math.random() * 2 - 1) * swell * chop;
  }
  return buf;
}

function buildAmbience() {
  const nodes = [], sources = [];
  const keep = (n) => { nodes.push(n); return n; };
  const gain = (v) => { const g = keep(ctx.createGain()); g.gain.value = v; return g; };
  const filter = (type, f, q) => { const b = keep(ctx.createBiquadFilter()); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
  const pan = (v) => { if (!ctx.createStereoPanner) return gain(1); const p = keep(ctx.createStereoPanner()); p.pan.value = v; return p; };
  const loop = (buffer, rate = 1) => { const s = keep(ctx.createBufferSource()); s.buffer = buffer; s.loop = true; s.playbackRate.value = rate; s.start(ctx.currentTime, Math.random() * buffer.duration); sources.push(s); return s; };
  const lfo = (hz, depth, param) => { const o = keep(ctx.createOscillator()); o.frequency.value = hz; const g = gain(depth); o.connect(g); g.connect(param); o.start(); sources.push(o); };

  const master = gain(0.0001);
  master.connect(out);
  const send = gain(0.3); master.connect(send); send.connect(verb);

  // night
  const breeze = gain(0), crickets = gain(0);
  breeze.connect(master); crickets.connect(master);
  const wind = filter('lowpass', 520, 0.4), windLevel = gain(0.15);
  loop(noiseBuffer(5)).connect(wind); wind.connect(filter('highpass', 110, 0.5)).connect(windLevel).connect(breeze);
  lfo(0.11, 0.06, windLevel.gain); lfo(0.29, 0.04, windLevel.gain); lfo(0.07, 170, wind.frequency);
  [[{ f: 4450, pulses: 3, pulseMs: 17, gapMs: 13, every: 0.62, seconds: 2.48 }, 0.17, -0.55],
   [{ f: 4820, pulses: 2, pulseMs: 15, gapMs: 14, every: 0.47, seconds: 1.88 }, 0.11, 0.6],
   [{ f: 3980, pulses: 4, pulseMs: 19, gapMs: 12, every: 0.91, seconds: 2.73 }, 0.09, 0.1]].forEach(([spec, level, where]) => {
    loop(cricketBuffer(spec)).connect(gain(level)).connect(pan(where)).connect(crickets);
  });
  loop(rattleBuffer(4.6, 0.9, 24)).connect(filter('bandpass', 6400, 6)).connect(gain(0.16)).connect(pan(-0.2)).connect(crickets);

  // company: two voices close by, five more further off
  const few = gain(0), many = gain(0);
  few.connect(master); many.connect(master);
  const breath = loop(noiseBuffer(3));
  const voices = [[118, -0.35, few, 0.9], [205, 0.3, few, 0.8], [132, -0.75, many, 0.7], [221, 0.7, many, 0.7], [148, 0.05, many, 0.75], [187, -0.15, many, 0.6], [104, 0.45, many, 0.65]].map(([f0, where, group, level]) => {
    const osc = keep(ctx.createOscillator()); osc.type = 'sawtooth'; osc.frequency.value = f0; osc.start(); sources.push(osc);
    const f1 = filter('bandpass', 500, 6), f2 = filter('bandpass', 1500, 9), env = gain(0), air = gain(0.12);
    osc.connect(f1); osc.connect(f2); breath.connect(air); air.connect(f1); air.connect(f2);
    f1.connect(env); f2.connect(gain(0.6)).connect(env);
    env.connect(filter('lowpass', group === few ? 3000 : 2200, 0.5)).connect(pan(where)).connect(group);
    return { osc, f1, f2, env, f0, level, next: ctx.currentTime + rnd(0, 1.5), left: 0 };
  });

  const state = { v: 0.5 };
  const tick = () => {
    const now = ctx.currentTime;
    for (const vo of voices) {
      if (now < vo.next) continue;
      if (vo.left <= 0) { // a breath between phrases, then a new phrase
        vo.env.gain.setTargetAtTime(0, now, 0.07);
        vo.left = Math.floor(rnd(4, 15));
        vo.next = now + rnd(0.35, 1.9);
        continue;
      }
      const dur = rnd(0.11, 0.27), [a, b] = VOWELS[Math.floor(Math.random() * VOWELS.length)];
      vo.f1.frequency.setTargetAtTime(a * rnd(0.92, 1.08), now, 0.03);
      vo.f2.frequency.setTargetAtTime(b * rnd(0.94, 1.06), now, 0.03);
      vo.osc.frequency.setTargetAtTime(vo.f0 * rnd(0.88, 1.2), now, 0.05);
      vo.env.gain.setTargetAtTime(vo.level * rnd(0.55, 1), now, 0.025);
      vo.env.gain.setTargetAtTime(vo.level * 0.25, now + dur * 0.62, 0.04);
      vo.left--; vo.next = now + dur;
    }
    // a cup set down on a saucer, more often as the room fills
    if (Math.random() < 0.018 * smooth(0.3, 1, state.v)) tone(rnd(1900, 2900), { dur: 0.22, gain: 0.022, partials: [[1, 1], [2.76, 0.45], [5.4, 0.2]], to: master });
  };
  const timer = setInterval(tick, 90);

  const set = (v, fast) => {
    state.v = v = Math.max(0, Math.min(1, v));
    const now = ctx.currentTime, k = fast ? 0.02 : 0.14;
    crickets.gain.setTargetAtTime(1 - smooth(0.3, 0.74, v), now, k);
    breeze.gain.setTargetAtTime(1 - 0.85 * smooth(0.45, 0.95, v), now, k);
    few.gain.setTargetAtTime(0.42 * smooth(0.2, 0.5, v), now, k);
    many.gain.setTargetAtTime(0.4 * smooth(0.5, 0.95, v), now, k);
  };
  const stop = () => {
    clearInterval(timer);
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.12);
    setTimeout(() => {
      for (const s of sources) { try { s.stop(); } catch { /* already stopped */ } }
      for (const n of [master, send, ...nodes]) { try { n.disconnect(); } catch { /* fine */ } }
    }, 700);
  };
  return { master, set, stop };
}

export const ambience = {
  // Begin (or carry on) at position v, between 0 and 1.
  start(v = 0.5) {
    ambWanted = { v };
    if (amb || !ensure()) return;
    try {
      amb = buildAmbience();
      amb.set(v, true);
      amb.master.gain.setTargetAtTime(1, ctx.currentTime + 0.05, 0.5);
    } catch { amb = null; }
  },
  set(v) { if (ambWanted) ambWanted.v = v; if (amb) { try { amb.set(v); } catch { /* sound is a nicety */ } } },
  stop() { ambWanted = null; if (amb) { const a = amb; amb = null; try { a.stop(); } catch { /* fine */ } } },
  get playing() { return !!amb; },
};
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => {
  if (document.hidden) { if (amb) { const a = amb; amb = null; try { a.stop(); } catch { /* fine */ } } }
  else if (ambWanted) ambience.start(ambWanted.v);
});

// Every press gets a quiet tone unless the handler already played something more specific.
const PRESSABLE = 'button, summary, select, [role="button"], input[type="checkbox"], input[type="radio"], input[type="range"], label.row';
const QUIET = '.tab, .icon-btn, .btn-link, summary, select';
export function initSound() {
  const unlock = () => { ensure(); };
  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('keydown', unlock);
  document.addEventListener('click', (e) => {
    const el = e.target.closest?.(PRESSABLE);
    if (!el || el.disabled || el.closest('[data-quiet]')) return;
    const at = performance.now();
    setTimeout(() => {
      if (lastSpecific >= at) return;
      (el.matches(QUIET) ? sfx.soft : sfx.tap)();
    }, 0);
  }, true);
}

// For automated checks only: lets a test measure what the engine actually outputs.
export function probe() {
  if (!ensure()) return null;
  const an = ctx.createAnalyser();
  an.fftSize = 2048;
  out.connect(an);
  return { analyser: an, ctx };
}
