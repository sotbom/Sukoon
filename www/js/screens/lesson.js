// The lesson player: short interactive steps, one idea at a time.
// Wrong answers cost nothing: no hearts, no lives, no streak to lose (blueprint, Pillar A).

import { h, icon, haptic, toast, back, go, cameFrom, ordinal } from '../dom.js';
import { S, completeLesson, lightLit, lessonDone, lessonUnlocked, setAnswer, upsertReflection, reflectionByKey, exploreOpen, canAppear, canExpress, lightNo, learner } from '../store.js';
import { syncLights } from '../live.js';
import { lessonById, cardById, scaleBand, scaleSay, passage } from '../content/journey.js';
import { PAL, spot, lantern, starPath, sceneWeekend, sceneDawn, weekendKnob } from '../art.js';
import { sfx, ambience } from '../sound.js';
import { sparks } from '../guide.js';
import { atLesson, noPlace } from '../place.js';

const palVars = (pal) => ({ '--c': pal.c, '--soft': pal.soft, '--deep': pal.deep });
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const grow = (ta) => { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight + 2, 320) + 'px'; };

export const privateBadge = (text = 'Private. Only you can read this.') =>
  h('p', { class: 'private', html: icon('lock', 15) + `<span>${text}</span>` });

export function flashcard(card, light, onFlip) {
  const el = h('button', {
    class: 'fc', style: palVars(PAL[light.color]), 'aria-label': `${card.front}. Tap to turn the card over.`,
    'data-quiet': '',
    onclick: () => { el.classList.toggle('flipped'); haptic(); sfx.flip(); onFlip && onFlip(el.classList.contains('flipped')); },
  },
    h('span', { class: 'fc-in' },
      h('span', { class: 'fc-face fc-front' },
        h('span', { class: 'fc-tag' }, light.name),
        h('strong', { class: 'fc-term' }, card.front),
        h('span', { class: 'fc-turn', html: icon('refresh', 15) + '<span>Tap to turn</span>' })),
      h('span', { class: 'fc-face fc-back' },
        h('span', { class: 'fc-tag' }, card.front),
        h('span', { class: 'fc-def' }, card.back))));
  return el;
}

// ───────────── step renderers ─────────────
const STEP = {
  read(s, api) {
    return [
      h('div', { class: 'art', html: spot(s.art, api.light.color) }),
      h('h2', { class: 'st-h' }, s.title),
      h('div', { class: 'prose', html: s.body }),
    ];
  },

  // A Qur'an verse or a hadith, shown whole: Arabic, translation, reference, then what it teaches (D-98).
  verse(s, api) {
    return [
      h('div', { class: 'vr-orn', 'aria-hidden': 'true', html: `<svg viewBox="0 0 100 100"><path d="${starPath(50, 50, 46, 34)}" fill="${PAL[api.light.color].soft}"/><path d="${starPath(50, 50, 30, 22)}" fill="${PAL[api.light.color].c}"/><path d="${starPath(50, 50, 12, 8.5, 8, 0)}" fill="#fff"/></svg>` }),
      s.title && h('h2', { class: 'st-h' }, s.title),
      h('div', { class: 'prose', html: (s.before || '') + passage(s) + (s.after || '') }),
    ];
  },

  // A story told over several pages, one moment at a time (D-98). Pages may hold a picture,
  // styled text, a passage (verse or hadith) and labelled rows (used for the four habits).
  story(s, api) {
    let i = 0;
    const pages = s.pages;
    const stage = h('div', { class: 'sy-stage' });
    const dots = h('div', { class: 'dots sy-dots' }, pages.map(() => h('i')));
    const draw = (dir = 1) => {
      const pg = pages[i];
      stage.replaceChildren(h('article', { class: 'sy-page ' + (dir > 0 ? 'fwd' : 'bck') },
        pg.art && h('div', { class: 'art', html: spot(pg.art, api.light.color) }),
        pg.title && h('h3', { class: 'sy-h' }, pg.title),
        pg.html && h('div', { class: 'prose', html: pg.html }),
        pg.verse && h('div', { class: 'prose', html: passage(pg.verse) }),
        pg.rows && h('dl', { class: 'sy-rows' }, pg.rows.map(([k, v], n) => h('div', { class: 'sy-row', style: `--d:${n * 90}ms` }, h('dt', {}, k), h('dd', { html: v })))),
      ));
      [...dots.children].forEach((d, k) => { d.className = k < i ? 'done' : k === i ? 'now' : ''; });
      api.cta(i < pages.length - 1 ? 'Next' : (s.cta || 'Continue'));
      if (i > 0) api.skip('Back a page', () => { haptic(); i--; draw(-1); });
      else api.skip('');
      stage.closest?.('.l-body')?.scrollTo({ top: 0 });
    };
    let seen = 0;   // the furthest page read, so a swipe can go forward again up to it
    const turn = (to, dir) => { i = to; seen = Math.max(seen, i); sfx.flip(); draw(dir); return true; };
    api.onCta(() => { if (i < pages.length - 1) turn(i + 1, 1); else api.advance(); });
    api.onSwipe({ back: () => i > 0 && turn(i - 1, -1), forward: () => i < seen && turn(i + 1, 1) });
    draw();
    return [
      s.kicker && h('p', { class: 'st-kicker' }, s.kicker),
      s.title && h('h2', { class: 'st-h sy-title' }, s.title),
      pages.length > 1 && dots,
      stage,
    ];
  },

  breathe(s, api) {
    const word = h('span', { class: 'br-word' }, 'Breathe in');
    const orb = h('div', { class: 'br-orb' },
      h('span', { class: 'br-ring' }), h('span', { class: 'br-ring r2' }),
      h('span', { class: 'br-core', html: `<svg viewBox="0 0 100 100"><path d="${starPath(50, 50, 44, 32)}" fill="#fff"/></svg>` }),
      word);
    let n = 0;
    const tick = () => {
      n++;
      orb.classList.toggle('in', n % 2 === 0);
      if (n < 4) sfx.breath(n % 2 === 0);
      word.textContent = n >= 4 ? 'Ready' : n % 2 ? 'Breathe out' : 'Breathe in';
      if (n < 4) api.later(tick, 4000);
    };
    api.later(() => { orb.classList.add('in'); sfx.breath(true); }, 60);
    api.later(tick, 4000);
    api.cta('Begin');
    return [orb, h('p', { class: 'br-line' }, s.line)];
  },

  flip(s, api) {
    const cards = s.ids.map(cardById);
    const seen = new Set();
    let i = 0;
    const stage = h('div', { class: 'fl-stage' });
    const dots = h('div', { class: 'dots' }, cards.map(() => h('i')));
    const update = () => {
      [...dots.children].forEach((d, k) => { d.className = k === i ? 'now' : seen.has(k) ? 'done' : ''; });
      api.cta(i === cards.length - 1 ? 'Continue' : 'Next card', seen.has(i));
    };
    const draw = () => { stage.replaceChildren(flashcard(cards[i], api.light, () => { seen.add(i); update(); })); update(); };
    let far = 0;
    const turn = (to) => { i = to; far = Math.max(far, i); draw(); return true; };
    api.onCta(() => { if (i < cards.length - 1) turn(i + 1); else api.advance(); });
    api.onSwipe({ back: () => i > 0 && turn(i - 1), forward: () => i < far && turn(i + 1) });
    api.need('Tap the card to turn it over', '.fc-front');
    draw();
    return [
      h('p', { class: 'st-kicker' }, cards.length > 1 ? `${cards.length} cards to keep` : 'A card to keep'),
      stage, cards.length > 1 && dots,
      h('p', { class: 'hint' }, 'These join your Review deck when you finish this step.'),
    ];
  },

  choice(s, api) {
    let done = false;
    const opts = s.opts.map((text, i) => h('button', { class: 'opt', onclick: () => {
      if (done) return;
      done = true;
      const ok = i === s.a;
      opts[i].classList.add(ok ? 'right' : 'wrong');
      opts[s.a].classList.add('right');
      opts.forEach((o) => { o.disabled = true; });
      api.feedback(ok, s.why);
    } }, h('span', { class: 'opt-dot' }), h('span', {}, text)));
    api.cta('Continue', false);
    api.need('Choose an answer', '.opt');
    return [h('h2', { class: 'st-q' }, s.q), h('div', { class: 'opts' }, opts)];
  },

  multi(s, api) {
    const sel = new Set();
    let done = false;
    const opts = s.opts.map((text, i) => h('button', { class: 'opt', onclick: () => {
      if (done) return;
      sel.has(i) ? sel.delete(i) : sel.add(i);
      opts[i].classList.toggle('picked');
      api.cta('Check', sel.size > 0);
    } }, h('span', { class: 'opt-box' }), h('span', {}, text)));
    api.cta('Check', false);
    api.need('Choose your answers', '.opt');
    api.onCta(() => {
      done = true;
      let ok = true;
      opts.forEach((o, i) => {
        const should = s.a.includes(i);
        if (should !== sel.has(i)) ok = false;
        o.classList.remove('picked');
        if (should) o.classList.add('right'); else if (sel.has(i)) o.classList.add('wrong');
        o.disabled = true;
      });
      api.feedback(ok, s.why);
    });
    return [h('h2', { class: 'st-q' }, s.q), h('div', { class: 'opts' }, opts)];
  },

  sort(s, api) {
    let i = 0, right = 0, busy = false;
    const card = h('div', { class: 'so-card' });
    const note = h('p', { class: 'so-note' });
    const dots = h('div', { class: 'dots' }, s.items.map(() => h('i')));
    const btns = s.buckets.map((b, k) => h('button', { class: 'so-bucket', onclick: () => pick(k) }, b));
    const paintDots = () => [...dots.children].forEach((d, k) => { d.className = k < i ? 'done' : k === i ? 'now' : ''; });
    const draw = () => {
      card.className = 'so-card';
      void card.offsetWidth; // restart the entrance animation
      card.classList.add('in');
      // Our own lesson text may carry colour marks (D-98); people's text never reaches here.
      if (s.items[i][2]) card.innerHTML = s.items[i][2]; else card.textContent = s.items[i][0];
      note.textContent = '';
      btns.forEach((b) => { b.className = 'so-bucket'; });
      paintDots();
    };
    function pick(k) {
      if (busy || i >= s.items.length) return;
      busy = true;
      const ans = s.items[i][1], ok = k === ans;
      if (ok) right++;
      card.classList.add(ok ? 'right' : 'wrong');
      btns[ans].classList.add('right');
      if (!ok) { btns[k].classList.add('wrong'); note.textContent = `This one belongs in “${s.buckets[ans]}”.`; }
      haptic(ok ? 'light' : 'medium');
      (ok ? sfx.select : sfx.gentle)();
      api.later(() => {
        i++; busy = false;
        if (i < s.items.length) return draw();
        paintDots();
        btns.forEach((b) => { b.disabled = true; b.className = 'so-bucket'; });
        card.className = 'so-card in end';
        card.textContent = right === s.items.length ? 'All sorted.' : `${right} of ${s.items.length} in the right place.`;
        note.textContent = '';
        api.feedback(right === s.items.length, s.why);
      }, ok ? 800 : 1900);
    }
    api.cta('Continue', false);
    api.need('Choose where each one belongs', '.so-bucket');
    draw();
    return [h('h2', { class: 'st-q' }, s.q), dots, card, note, h('div', { class: 'so-buckets' }, btns),
      s.key && h('p', { class: 'so-key', html: s.key })];
  },

  order(s, api) {
    const items = s.items.map((text, i) => ({ text, i }));
    do { shuffle(items); } while (items.every((it, k) => it.i === k));
    const picked = [];
    let done = false;
    const rows = items.map((it) => h('button', { class: 'or-row', onclick: () => {
      if (done) return;
      const at = picked.indexOf(it);
      at >= 0 ? picked.splice(at, 1) : picked.push(it);
      paint();
    } }, h('span', { class: 'or-n' }), h('span', {}, it.text)));
    const listEl = h('div', { class: 'or-list' }, rows);
    function paint() {
      rows.forEach((r, k) => {
        const at = picked.indexOf(items[k]);
        r.classList.toggle('picked', at >= 0);
        r.firstChild.textContent = at >= 0 ? at + 1 : '';
      });
      api.cta('Check', picked.length === rows.length);
    }
    api.cta('Check', false);
    api.need('Tap them all in order', '.or-row:not(.picked)');
    api.onCta(() => {
      done = true;
      const ok = picked.every((it, n) => it.i === n);
      const sorted = items.map((it, k) => ({ it, row: rows[k] })).sort((a, b) => a.it.i - b.it.i);
      sorted.forEach(({ it, row }) => {
        row.disabled = true;
        row.classList.remove('picked');
        row.classList.add(picked.indexOf(it) === it.i ? 'right' : 'moved');
        row.firstChild.textContent = it.i + 1;
      });
      listEl.replaceChildren(...sorted.map((x) => x.row));
      api.feedback(ok, s.why);
    });
    return [h('h2', { class: 'st-q' }, s.q), h('p', { class: 'hint' }, 'Tap them in the order you would do them.'), listEl];
  },

  build(s, api) {
    const blanks = [], slots = [];
    let done = false;
    const chips = s.bank.map((w, k) => h('button', { class: 'bu-chip', onclick: () => {
      if (done || chips[k].classList.contains('used')) return;
      const n = blanks.indexOf(null);
      if (n < 0) return;
      blanks[n] = k;
      chips[k].classList.add('used');
      paint();
    } }, w));
    const sentence = h('p', { class: 'bu-sent' }, s.parts.map((part) => {
      if (part !== null) return part;
      const slot = h('button', { class: 'bu-slot', 'aria-label': 'Blank', onclick: () => {
        const n = slots.indexOf(slot);
        if (done || blanks[n] == null) return;
        chips[blanks[n]].classList.remove('used');
        blanks[n] = null;
        paint();
      } });
      slots.push(slot);
      blanks.push(null);
      return slot;
    }));
    function paint() {
      slots.forEach((sl, n) => {
        sl.textContent = blanks[n] != null ? s.bank[blanks[n]] : '';
        sl.classList.toggle('filled', blanks[n] != null);
      });
      api.cta('Check', !blanks.includes(null));
    }
    api.cta('Check', false);
    api.need('Fill in the blanks', '.bu-chip:not(.used)');
    api.onCta(() => {
      done = true;
      let ok = true;
      slots.forEach((sl, n) => {
        const good = s.bank[blanks[n]] === s.answers[n];
        sl.classList.add(good ? 'right' : 'moved');
        if (!good) { ok = false; sl.textContent = s.answers[n]; }
      });
      api.feedback(ok, s.why);
    });
    return [h('h2', { class: 'st-q' }, s.q), sentence, h('div', { class: 'bu-bank' }, chips)];
  },

  poll(s, api) {
    const many = s.many || 0;
    const prev = s.save ? S.answers[s.save] : null;
    const sel = new Set(prev == null ? [] : many ? prev : [prev]);
    const note = h('div', { class: 'po-note', hidden: true }, h('strong', {}, 'No right answer here. '), s.note);
    const opts = s.opts.map(([v, label]) => h('button', { class: 'opt', onclick: () => {
      if (many) {
        if (sel.has(v)) sel.delete(v);
        else if (sel.size < many) sel.add(v);
        else return toast(`Choose up to ${many}`);
      } else { sel.clear(); sel.add(v); }
      haptic();
      api.changed();
      paint();
    } }, h('span', { class: many ? 'opt-box' : 'opt-dot' }), h('span', {}, label)));
    function paint() {
      opts.forEach((o, i) => o.classList.toggle('picked', sel.has(s.opts[i][0])));
      note.hidden = sel.size === 0;
      api.cta('Continue', sel.size > 0);
    }
    api.onCta(() => {
      if (s.save) setAnswer(s.save, many ? [...sel] : [...sel][0], { sensitive: s.sensitive });
      api.advance();
    });
    api.skip(s.sensitive ? 'Keep this to myself' : 'Skip');
    api.need('Choose an answer', '.opt');
    paint();
    return [
      h('h2', { class: 'st-q' }, s.q),
      s.sensitive && privateBadge('Stays off your card unless you switch it on.'),
      h('div', { class: 'opts' + (s.opts.length > 5 ? ' opts-wrap' : '') }, opts),
      note,
    ];
  },

  scale(s, api) {
    const prev = s.save ? S.answers[s.save] : null;
    let touched = prev != null, band = -1;
    const input = h('input', { type: 'range', min: 0, max: 100, step: 1, class: 'sc-range', 'aria-label': `${s.q} From ${s.left} to ${s.right}.` });
    input.value = prev ?? 50;
    const say = h('p', { class: 'sc-say', 'aria-live': 'polite' });
    const note = h('div', { class: 'po-note', hidden: true }, h('strong', {}, 'No right answer here. '), s.note);
    // A scene that can be seen and heard, blended by the slider (see sceneWeekend and ambience).
    const scenic = s.scene === 'weekend';
    const wrap = h('div', { class: 'sc' + (scenic ? ' sc-scenic' : ''), 'data-quiet': scenic ? '' : null },
      scenic && h('div', { class: 'wk', 'aria-hidden': 'true', html: sceneWeekend() }),
      say,
      h('div', { class: 'sc-slide' }, input, scenic && h('span', { class: 'sc-knob', 'aria-hidden': 'true', html: weekendKnob() })),
      h('div', { class: 'sc-ticks', 'aria-hidden': 'true' }, Array.from({ length: 7 }, () => h('i'))),
      h('div', { class: 'sc-poles' }, h('span', {}, s.left), h('span', {}, s.right)));
    const paint = () => {
      const v = +input.value, b = scaleBand(v);
      input.style.setProperty('--v', v + '%');
      wrap.style.setProperty('--t', (v / 100).toFixed(3));
      if (b !== band) {
        if (band >= 0) haptic();
        band = b;
        say.textContent = scaleSay(s, v);
        input.setAttribute('aria-valuetext', say.textContent);
        say.classList.remove('in'); void say.offsetWidth; say.classList.add('in');
        wrap.querySelectorAll('.sc-ticks i').forEach((dot, i) => dot.classList.toggle('on', i === b));
      }
      note.hidden = !touched;
      api.cta('Continue', touched);
      if (scenic) ambience.set(v / 100);
    };
    input.addEventListener('input', () => { touched = true; api.changed(); paint(); });
    api.onCta(() => { if (s.save) setAnswer(s.save, +input.value); api.advance(); });
    api.skip('Skip');
    api.need('Move the slider', '.sc-slide');
    if (scenic) { api.onShow(() => ambience.start(+input.value / 100)); api.onLeave(() => ambience.stop()); }
    paint();
    return [
      h('h2', { class: 'st-q' }, s.q),
      wrap,
      !touched && h('p', { class: 'hint' }, scenic ? 'Slide, look and listen. Stop where your weekends usually are.' : 'Slide to where you usually are.'),
      note,
    ];
  },

  reflect(s, api) {
    const prev = reflectionByKey(s.key);
    const fields = s.chain
      ? s.chain.map(([k, label, ph]) => ({ k, label, ta: h('textarea', { rows: 2, placeholder: ph }) }))
      : [{ k: 'text', ta: h('textarea', { rows: 6, placeholder: 'A few honest lines are enough.' }) }];
    const filled = () => fields.some((f) => f.ta.value.trim());
    const paint = () => api.cta(prev ? 'Save changes' : 'Save and continue', filled());
    fields.forEach((f) => {
      f.ta.value = (prev && (s.chain ? prev.parts?.[f.k] : prev.text)) || '';
      f.ta.addEventListener('input', () => { grow(f.ta); paint(); });
      f.ta.addEventListener('focus', () => setTimeout(() => f.ta.scrollIntoView({ block: 'center', behavior: 'smooth' }), 280));
    });
    api.onLeave(() => {
      if (!filled()) return;
      const entry = { key: s.key, lessonId: api.lesson.id, light: api.light.id, title: s.title, prompt: s.prompt };
      if (s.chain) {
        entry.parts = Object.fromEntries(fields.map((f) => [f.k, f.ta.value.trim()]));
        entry.labels = Object.fromEntries(s.chain.map(([k, label]) => [k, label]));
      } else entry.text = fields[0].ta.value.trim();
      upsertReflection(entry);
      api.stats.reflections.add(s.key);
    });
    api.skip('Skip for now');
    api.need('Write a few lines and save them', 'textarea');
    paint();
    setTimeout(() => fields.forEach((f) => grow(f.ta)), 0);
    return [
      h('h2', { class: 'st-h' }, s.title),
      h('p', { class: 'rf-prompt' }, s.prompt),
      privateBadge(),
      h('div', { class: 'rf-fields' }, fields.map((f) => h('label', { class: 'rf-field' }, f.label && h('span', {}, f.label), f.ta))),
      h('p', { class: 'hint' }, s.chain
        ? 'Answer any that fit. Please leave out other people’s names. If nothing comes to mind, skip.'
        : 'Short is fine. Please leave out other people’s names.'),
    ];
  },
};

// ───────────── the player ─────────────
export function Lesson({ id }) {
  const lesson = lessonById(id);
  if (!lesson || !lessonUnlocked(lesson)) { go('#journey', true); return h('section', { class: 'screen' }); }
  const light = lesson.light, pal = PAL[light.color];
  const wasLit = lightLit(light), exploreWas = exploreOpen(), appearWas = canAppear(), expressWas = canExpress();
  const again = lessonDone(lesson.id);   // a lesson being repeated: the path stays here afterwards (D-123)
  atLesson(lesson.id);
  const stats = { reflections: new Set() };
  // Each card is made once and kept, so going back shows it as the person left it (D-122).
  // idx = the card on screen; far = the furthest card reached with the buttons.
  const views = [];
  let idx = 0, far = 0, view = null, finished = false;

  const beads = h('div', { class: 'l-beads', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': lesson.steps.length }, lesson.steps.map(() => h('i')));
  const body = h('div', { class: 'l-body' });
  const foot = h('footer', { class: 'l-foot' });
  const dawn = h('div', { class: 'l-dawn', 'aria-hidden': 'true', html: sceneDawn(light.color) });

  const el = h('section', { class: 'screen lesson', style: palVars(pal) },
    h('header', { class: 'l-top' },
      h('button', { class: 'icon-btn', 'aria-label': 'Close this step', onclick: () => back('#journey'), html: icon('x') }),
      beads),
    dawn, body, foot);

  // One card: its content, its own buttons and feedback, and what it still needs from the person.
  function makeView(n) {
    const fb = h('div', { class: 'l-fb', 'aria-live': 'polite' });
    const cta = h('button', { class: 'btn btn-primary l-cta' }, 'Continue');
    const skip = h('button', { class: 'btn-link', hidden: true });
    const v = { n, node: null, foot: [fb, h('div', { class: 'l-actions' }, cta, skip)], cta, skip, dirty: false, need: null, swipe: {}, timers: new Set() };
    let onCta = null;
    const run = (t) => { t.at = Date.now(); t.id = setTimeout(() => { v.timers.delete(t); t.fn(); }, t.left); };
    const api = {
      light, lesson, stats,
      cta(label, enabled = true) { cta.textContent = label; cta.disabled = !enabled; },
      onCta(fn) { onCta = fn; },
      onShow(fn) { v.onShow = fn; },
      onLeave(fn) { v.onLeave = fn; },
      onSwipe(o) { v.swipe = o; },               // a card with pages of its own
      need(say, sel) { v.need = { say, sel }; },  // what is missing while the main button is off
      changed() { v.dirty = true; },              // a new choice that no button has kept yet
      skip(label, fn) { skip.textContent = label; skip.hidden = !label; skip.onclick = fn || (() => { haptic(); advance(); }); },
      later(fn, ms) { const t = { fn, left: ms }; v.timers.add(t); if (view === v) run(t); },
      advance,
      feedback(ok, text) {
        fb.className = 'l-fb show ' + (ok ? 'ok' : 'soft');
        fb.replaceChildren(
          h('strong', { html: icon(ok ? 'check' : 'star', 17) + `<span>${ok ? ['That’s it', 'Yes', 'Exactly'][n % 3] : 'Not quite, and that is fine'}</span>` }),
          h('p', {}, text));
        haptic(ok ? 'success' : 'light');
        (ok ? sfx.good : sfx.gentle)();
        onCta = null;
        skip.hidden = true;
        api.cta('Continue', true);
        setTimeout(() => { if (view === v) body.scrollTo({ top: body.scrollHeight, behavior: 'smooth' }); }, 120);
      },
    };
    cta.onclick = () => { if (cta.disabled) return; haptic(); (onCta || advance)(); };
    // Off the screen a card stands still: its timers wait, and go on when it is shown again.
    v.enter = () => { v.timers.forEach(run); v.onShow?.(); };
    v.leave = () => { v.timers.forEach((t) => { clearTimeout(t.id); t.left = Math.max(0, t.left - (Date.now() - t.at)); }); v.onLeave?.(); };
    v.api = api;
    return v;
  }

  function put(v, dir) {
    const focused = view && document.activeElement === view.cta;
    calm();
    view = v;
    v.node.style.cssText = '';
    v.node.classList.toggle('bck', dir < 0);
    body.replaceChildren(v.node);
    foot.replaceChildren(...v.foot);
    body.scrollTop = 0;
    v.enter();
    if (focused) v.cta.focus({ preventScroll: true });
  }

  function show(dir = 1) {
    const step = lesson.steps[idx];
    let v = views[idx];
    if (!v) {
      v = views[idx] = makeView(idx);
      v.node = h('div', { class: 'l-step st-' + step.t }, STEP[step.t](step, v.api));
    }
    put(v, dir);
    [...beads.children].forEach((b, i) => { b.className = i === idx ? 'now' : i <= far ? 'done' : ''; });
    beads.setAttribute('aria-valuenow', idx);
    // The sun climbs with every step. It stays low behind long reading, and away where the step has its own scene.
    dawn.className = 'l-dawn' + (step.scene ? ' off' : ['read', 'verse', 'story', 'reflect'].includes(step.t) ? ' low' : '');
    dawn.style.setProperty('--p', (idx / lesson.steps.length).toFixed(3));
  }

  function advance() {
    view.dirty = false;
    view.leave();
    idx++;
    far = Math.max(far, idx);
    if (idx >= lesson.steps.length) return finish();
    show();
  }

  // ── swiping (D-122): back to any earlier card, and forward again as far as the person has reached ──
  const settle = () => {
    const n = view.node;
    n.style.transition = 'transform .38s cubic-bezier(.2, 1.3, .4, 1)';
    n.style.transform = '';
  };
  function stepBack() {
    if (finished) return false;
    if (view.swipe.back?.()) { view.node.style.cssText = 'animation: none'; return true; }
    if (idx === 0) return false;
    view.leave();
    idx--;
    show(-1);
    sfx.flip();
    return true;
  }
  function stepForward() {
    if (view.swipe.forward?.()) { view.node.style.cssText = 'animation: none'; return true; }
    if (idx >= far || view.dirty) return false;
    view.leave();
    idx++;
    show();
    sfx.flip();
    return true;
  }
  // At the furthest card only the buttons go on: say what to do, and let the right ones glow for a moment.
  let glowing = [], glowTimer;
  function calm() { clearTimeout(glowTimer); glowing.forEach((g) => g.classList.remove('l-glow')); glowing = []; }
  function pointTheWay() {
    calm();
    const { cta, skip, need, node } = view, name = (b) => `“${b.textContent}”`;
    if (!cta.disabled || !need) {
      glowing = [cta];
      toast(view.dirty && idx < far ? `Tap ${name(cta)} to keep your change.` : `Tap ${name(cta)} to go on.`);
    } else {
      const canSkip = !skip.hidden, writing = need.sel === 'textarea';
      glowing = [...node.querySelectorAll(need.sel), writing && cta, canSkip && skip].filter(Boolean);
      toast(canSkip ? `${need.say}, or tap ${name(skip)}.` : `${need.say} first.`);
    }
    void el.offsetWidth;   // so a second swipe starts the glow again
    glowing.forEach((g) => g.classList.add('l-glow'));
    glowTimer = setTimeout(calm, 2600);
    haptic('medium');
  }

  let drag = null, swallow = false;
  body.addEventListener('pointerdown', (e) => {
    swallow = false;
    if (!e.isPrimary) { if (drag?.on) settle(); drag = null; return; }
    if (finished || e.pointerType === 'mouse') return;
    // the slider, and a note being written, keep their own sideways movement
    if (e.target.closest('.sc-slide') || (e.target.tagName === 'TEXTAREA' && e.target === document.activeElement)) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, at: e.timeStamp, on: false };
  });
  body.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.on) {
      if (Math.abs(dy) > 12 && Math.abs(dy) >= Math.abs(dx)) { drag = null; return; }
      if (Math.abs(dx) < 12 || Math.abs(dx) < Math.abs(dy) * 1.3) return;
      drag.on = true;
      view.node.style.cssText = 'animation: none';
      try { body.setPointerCapture(e.pointerId); } catch { /* the finger is already up */ }
    }
    // The card follows the finger, and pulls like elastic where there is nowhere to go.
    const free = dx > 0 ? idx > 0 : idx < far && !view.dirty;
    view.node.style.transform = `translateX(${(free ? dx * .7 : Math.sign(dx) * 46 * (1 - Math.exp(-Math.abs(dx) / 110))).toFixed(1)}px)`;
  });
  // Our swipe is not a scroll. Without this, Chrome thinks the card is still gliding and may ignore the next tap.
  body.addEventListener('touchmove', (e) => { if (drag?.on && e.cancelable) e.preventDefault(); }, { passive: false });
  const drop = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const { on, x, at } = drag, dx = e.clientX - x;
    drag = null;
    if (!on) return;
    swallow = true;   // a swipe that began on a button is not a press of it
    const enough = Math.abs(dx) > 56 || (Math.abs(dx) > 28 && Math.abs(dx) / Math.max(1, e.timeStamp - at) > .5);
    if (e.type === 'pointerup' && enough) {
      if (dx > 0 ? stepBack() : stepForward()) return;
      if (dx < 0) pointTheWay();
    }
    settle();
  };
  body.addEventListener('pointerup', drop);
  body.addEventListener('pointercancel', drop);
  body.addEventListener('click', (e) => { if (swallow) { swallow = false; e.stopPropagation(); e.preventDefault(); } }, true);

  function finish() {
    finished = true;
    if (!again) noPlace();
    const { added } = completeLesson(lesson);
    const justLit = !wasLit && lightLit(light);
    const openedExplore = !exploreWas && exploreOpen();
    const openedAppear = !appearWas && canAppear(), openedExpress = !expressWas && canExpress();
    if (justLit) syncLights().catch(() => {});   // the server learns the new number of lights (D-102)
    const stepNo = light.lessons.indexOf(lesson) + 1;
    [...beads.children].forEach((b) => { b.className = 'done'; });
    el.classList.add('is-done');
    dawn.className = 'l-dawn';
    dawn.style.setProperty('--p', 1);

    const rays = `<svg class="done-rays" viewBox="0 0 200 200" aria-hidden="true"><path d="${starPath(100, 100, 96, 70, 16)}" fill="${pal.soft}"/><path d="${starPath(100, 100, 74, 56, 8)}" fill="var(--snow)" opacity=".85"/></svg>`;
    const items = [
      added > 0 && [icon('cards', 18), `${added} card${added > 1 ? 's' : ''} added to Review`],
      stats.reflections.size > 0 && [icon('lock', 18), `${stats.reflections.size} reflection${stats.reflections.size > 1 ? 's' : ''} saved in your private journal`],
      openedExplore && [icon('compass', 18), 'Explore is now open: look around and star people'],
      openedAppear && !openedExpress && [icon('eye', 18), 'You can now appear in Explore, and answer interest'],
      openedExpress && [icon('heart', 18), 'All seven lights: you can now send interest'],
    ].filter(Boolean);

    const end = makeView(lesson.steps.length), { api } = end;
    end.node = h('div', { class: 'l-step done' + (justLit ? ' lit' : '') },
      justLit && h('div', { class: 'done-sparks' }, sparks(18)),
      h('div', { class: 'done-art', html: rays + (justLit
        ? `<span class="done-halo"></span>${lantern(light.color, true, 'done-lantern')}`
        : `<svg class="done-star" viewBox="0 0 100 100"><path d="${starPath(50, 50, 30, 22)}" fill="${pal.c}"/><path d="${starPath(50, 50, 14, 10, 8, 0)}" fill="#fff"/></svg>`) }),
      h('em', { class: 'done-kicker' }, justLit ? `${ordinal[lightNo(light) - 1]} light` : `Step ${stepNo} of ${light.lessons.length} in ${light.name}`),
      h('h2', { class: 'done-h' }, justLit ? `${light.name} is lit` : lesson.title),
      h('p', { class: 'done-line' }, justLit ? light.line : 'Done. Take what was useful and leave the rest.'),
      items.length > 0 && h('ul', { class: 'done-list' }, items.map(([i, t]) => h('li', { html: i + `<span>${t}</span>` }))),
    );
    put(end, 1);
    haptic('success');
    (justLit ? sfx.light : sfx.good)();
    // After the very first step, the guide asks to get to know the person (taaruf).
    const invite = !learner() && !S.taaruf.done && !justLit && lesson === light.lessons[0] && light.n === 1;   // no card for a learner (D-104)
    // From the page of its light, or repeated: the lesson after this one is one tap away.
    const fromLight = cameFrom() === '#light-' + light.id;
    const after = (again || fromLight) && light.lessons[stepNo];
    api.cta(invite ? 'Continue' : fromLight ? `Back to ${light.name}` : justLit ? 'Continue on the path' : 'Back to the path', true);
    api.onCta(() => (invite ? go('#taaruf', true) : back('#journey')));
    if (openedExplore) api.skip('See today’s introductions', () => go('#explore', true));
    else if (invite) api.skip('Later', () => back('#journey'));
    else if (after) api.skip(`Next lesson: ${after.title}`, () => go('#lesson-' + after.id, true));
    else api.skip('');
  }

  el.onHide = () => { view.leave(); calm(); };
  el.onBack = stepBack;   // the phone's own back gesture goes one card back; on the first card it leaves
  show();
  return el;
}
