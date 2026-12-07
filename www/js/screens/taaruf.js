// Taaruf: a conversation that builds the person's card, one question at a time.
// Opens by itself after the first step on the path; every answer can be changed later from
// Me -> My discovery card, which reopens a single question here (#taaruf-<key>).

import { h, icon, back, go, haptic, toast } from '../dom.js';
import { S, save, setAnswer } from '../store.js';
import { TAARUF, CHAPTERS, taarufByKey } from '../content/taaruf.js';
import { optionLabel } from '../content/people.js';
import { PAL, rosette, sceneHorizon } from '../art.js';
import { guide, spoken, starRing, sparks, clouds } from '../guide.js';
import { sfx } from '../sound.js';

const TINT = { roots: 'rose', days: 'honey', ahead: 'aqua', words: 'lilac' };

export const taarufValue = (q) => (q.store === 'profile' ? S.profile[q.key] : S.answers[q.key]);
const has = (q) => { const v = taarufValue(q); return !(v == null || v === '' || (Array.isArray(v) && !v.length)); };
export const taarufCount = () => TAARUF.filter(has).length;
export function taarufLabel(q) {
  const v = taarufValue(q);
  if (!has(q)) return '';
  if (q.kind === 'text') return v;
  return Array.isArray(v) ? v.map((x) => optionLabel(q.key, x)).join(', ') : (q.opts.find(([val]) => val === v)?.[1] ?? String(v));
}
const shareKey = (q) => q.share || q.key;

function store(q, value) {
  if (q.store === 'profile') {
    S.profile[q.key] = value;
    if (q.share && !(q.share in S.share)) S.share[q.share] = true; // written for the card; can be hidden in review
    save();
  } else setAnswer(q.key, value, { sensitive: q.sensitive });
}

export function Taaruf({ id }) {
  const single = id ? taarufByKey(id) : null;
  const list = single ? [single] : TAARUF;
  const firstOpen = list.findIndex((q) => !has(q) && !S.taaruf.seen[q.key]);
  let i = single ? 0 : (taarufCount() === 0 && !Object.keys(S.taaruf.seen).length ? -1 : firstOpen < 0 ? list.length : firstOpen);
  let timer = null;

  const tiles = h('div', { class: 'tq-tiles' });
  const stage = h('div', { class: 'tq-stage' });
  const cta = h('button', { class: 'btn btn-primary' }, 'Continue');
  const skip = h('button', { class: 'btn-link' }, 'Not yet');
  const foot = h('footer', { class: 'tq-foot' }, cta, skip);
  const backBtn = h('button', { class: 'icon-btn', 'aria-label': 'Previous question', html: icon('back') });
  const scene = h('div', { class: 'tq-scene', 'aria-hidden': 'true' });
  let sceneName = '';
  const setScene = (name, color) => {
    if (name === sceneName) return;
    sceneName = name;
    scene.innerHTML = sceneHorizon(name, color);
    scene.classList.remove('in'); void scene.offsetWidth; scene.classList.add('in');
  };
  const el = h('section', { class: 'screen taaruf' },
    clouds(), scene,
    h('header', { class: 'tq-top' }, backBtn, tiles,
      h('button', { class: 'icon-btn', 'aria-label': 'Close and continue later', onclick: () => back('#journey'), html: icon('x') })),
    stage, foot);

  const tint = (name) => { const p = PAL[name]; for (const [k, v] of Object.entries({ '--c': p.c, '--soft': p.soft, '--deep': p.deep })) el.style.setProperty(k, v); };
  const paintTiles = () => {
    tiles.replaceChildren(...(single ? [] : list.map((q, n) => h('i', { class: (has(q) ? 'on ' : '') + (n === i ? 'now' : ''), style: { '--c': PAL[TINT[q.chapter]].c } }))));
  };
  const swap = (node) => {
    clearTimeout(timer);
    stage.classList.remove('in');
    void stage.offsetWidth;
    stage.replaceChildren(node);
    stage.classList.add('in');
    stage.scrollTop = 0;
    paintTiles();
  };
  const medal = (lit) => h('div', { class: 'tq-medal' },
    h('span', { class: 'tq-ring', html: starRing(TAARUF.length, lit, '#E6B93F') }),
    h('span', { class: 'tq-face', html: rosette(S.profile.handle) }));

  function intro() {
    tint('rose'); setScene('roots', 'rose');
    backBtn.style.visibility = 'hidden';
    foot.hidden = false; skip.hidden = false;
    cta.textContent = 'Begin'; cta.disabled = false;
    cta.onclick = () => { sfx.select(); show(0); };
    skip.textContent = 'Later';
    skip.onclick = () => back('#journey');
    swap(h('div', { class: 'tq-q tq-intro' },
      medal(0),
      spoken(`Sit with me a moment, ${S.profile.handle.split(' ')[0]}.`, 'h2', 'tq-say'),
      h('p', { class: 'tq-lead' }, 'I would like to know you a little, the way a kind elder asks over tea. A few gentle questions, and your card will write itself as we talk.'),
      guide('Tap what is true. Pass over anything that is not ready to be said. You can change every answer later.')));
  }

  function show(n) {
    i = n;
    if (i >= list.length) return single ? back('#card') : review();
    const q = list[i];
    const chapter = CHAPTERS.find((c) => c.id === q.chapter);
    tint(TINT[q.chapter]); setScene(q.chapter, TINT[q.chapter]);
    backBtn.style.visibility = !single && i > 0 ? 'visible' : 'hidden';
    backBtn.onclick = () => { sfx.soft(); show(i - 1); };
    foot.hidden = false; skip.hidden = false;
    skip.textContent = single ? 'Leave it as it is' : 'Not yet';
    skip.onclick = () => { if (single) return back('#card'); S.taaruf.seen[q.key] = true; save(); show(i + 1); };

    const ack = h('p', { class: 'tq-ack', 'aria-live': 'polite' });
    const leave = (value) => {
      store(q, value);
      S.taaruf.seen[q.key] = true; save();
      ack.replaceChildren(spoken(q.ack || 'Thank you.', 'span'));
      ack.classList.add('show');
      paintTiles();
      el.querySelectorAll('.tq-opt, textarea').forEach((x) => { x.disabled = true; });
      cta.disabled = true;
      timer = setTimeout(() => show(i + 1), 1150);
    };

    let body;
    if (q.kind === 'text') {
      const ta = h('textarea', { class: 'tq-text', rows: q.long ? 4 : 2, maxlength: q.max, placeholder: q.ph, 'aria-label': q.say });
      if (!q.long) ta.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); if (!cta.disabled) cta.click(); } });
      ta.value = taarufValue(q) || '';
      const paint = () => { cta.disabled = !ta.value.trim(); };
      ta.addEventListener('input', paint);
      ta.addEventListener('focus', () => setTimeout(() => ta.scrollIntoView({ block: 'center', behavior: 'smooth' }), 280));
      cta.textContent = 'Continue'; cta.hidden = false;
      cta.onclick = () => { sfx.select(); haptic(); leave(ta.value.trim().slice(0, q.max)); };
      paint();
      body = ta;
    } else {
      const cur = taarufValue(q);
      const sel = new Set(q.many ? cur || [] : cur ? [cur] : []);
      const opts = q.opts.map(([value, label, hint]) => h('button', { class: 'tq-opt' + (sel.has(value) ? ' picked' : ''), 'data-quiet': '', onclick: () => {
        haptic();
        if (q.many) {
          sel.has(value) ? sel.delete(value) : sel.add(value);
          sfx.tap();
          paint();
        } else {
          sel.clear(); sel.add(value);
          sfx.select();
          paint();
          leave(value);
        }
      } }, h('span', { class: 'tq-mark' }), h('span', { class: 'tq-otext' }, h('b', {}, label), hint && h('small', {}, hint))));
      const paint = () => {
        opts.forEach((o, n) => o.classList.toggle('picked', sel.has(q.opts[n][0])));
        cta.disabled = sel.size === 0;
      };
      cta.textContent = q.many ? 'Continue' : 'Keep this';
      cta.hidden = !q.many && sel.size === 0;
      cta.onclick = () => { sfx.select(); haptic(); leave(q.many ? [...sel] : [...sel][0]); };
      paint();
      body = h('div', { class: 'tq-opts' + (q.wrap ? ' wrap' : '') }, opts);
    }

    swap(h('div', { class: 'tq-q' },
      h('em', { class: 'tq-chapter' }, single ? q.label : chapter.name),
      spoken(q.say, 'h2', 'tq-say'),
      q.sub && h('p', { class: 'tq-sub', html: (q.sensitive ? icon('lock', 14) : '') + `<span>${q.sub}</span>` }),
      body, ack));
  }

  function review() {
    tint('lilac'); setScene('words', 'lilac');
    i = list.length;
    backBtn.style.visibility = 'visible';
    backBtn.onclick = () => show(list.length - 1);
    const answered = TAARUF.filter(has);
    const row = (q) => {
      const key = shareKey(q), always = q.key === 'age' || q.key === 'region';
      const sw = h('input', { type: 'checkbox', class: 'switch', 'aria-label': `Show ${q.label} on my card` });
      sw.checked = always || S.share[key] === true;
      sw.disabled = always;
      sw.addEventListener('change', () => { S.share[key] = sw.checked; save(); });
      return h('div', { class: 'tq-line' },
        h('button', { class: 'tq-line-main', onclick: () => show(TAARUF.indexOf(q)) },
          h('small', {}, q.label, q.sensitive && h('span', { class: 'pill tiny', html: icon('lock', 11) + '<span>private by default</span>' })),
          h('b', {}, taarufLabel(q))),
        sw);
    };
    foot.hidden = false;
    cta.hidden = false; cta.disabled = false; cta.textContent = 'This is me';
    cta.onclick = () => {
      const firstTime = !S.taaruf.done;
      S.taaruf.done = true; S.taaruf.at = Date.now(); save();
      haptic('success');
      if (firstTime) sfx.bowl();
      toast('Your card is written. Change it any time from Me.');
      back('#journey');
    };
    skip.hidden = false; skip.textContent = 'See it as a prospect would';
    skip.onclick = () => { S.taaruf.done = true; save(); go('#preview', true); };
    swap(h('div', { class: 'tq-q tq-review' },
      h('div', { class: 'tq-burst' }, medal(answered.length), sparks(12)),
      spoken(answered.length ? 'This is you, so far.' : 'Nothing written yet.', 'h2', 'tq-say'),
      h('p', { class: 'tq-lead' }, answered.length
        ? 'Each line is yours to show or keep back. Tap a line to change it.'
        : 'That is alright. Come back whenever you are ready.'),
      answered.length > 0 && h('div', { class: 'tq-card' }, answered.map(row)),
      guide('A card is an opening line, not the whole of you. The rest is for conversation.')));
    if (answered.length) sfx.good();
  }

  el.onHide = () => clearTimeout(timer);
  i < 0 ? intro() : show(i);
  return el;
}
