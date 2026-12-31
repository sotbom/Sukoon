// The page of one light (D-123): its lessons as an illustrated series, for going back to any of them.
// Opened from the lantern on the path. Coming back from a lesson, the page stands at that lesson.

import { h, icon, toast, back, go, ordinal } from '../dom.js';
import { lessonDone, lightLit, currentLesson, lessonUnlocked, myCards, myLights, lightNo } from '../store.js';
import { lightById } from '../content/journey.js';
import { ABOUT } from '../content/about.js';
import { PAL, lantern, spot, starPath, starTile } from '../art.js';
import { place, atLight } from '../place.js';

const seal = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${starPath(12, 12, 11.5, 8.6)}" fill="currentColor"/><path d="M7.800 12.300l2.900 2.900 5.600-6" fill="none" stroke="var(--paper)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

// Each lesson's picture: its own first one, but never the same picture twice in one light.
export function pictures(light) {
  const used = new Set();
  return light.lessons.map((l) => {
    const own = l.steps.flatMap((s) => [s.art, ...(s.pages || []).map((p) => p.art)]).filter(Boolean);
    const pic = ABOUT[l.id]?.[1] || own.find((a) => !used.has(a)) || own[0] || 'lantern';
    used.add(pic);
    return pic;
  });
}
// What is inside a lesson, in a few words.
export function inside(lesson) {
  const passages = lesson.steps.flatMap((s) => [s.t === 'verse' && s, ...(s.pages || []).map((p) => p.verse)]).filter(Boolean);
  const text = lesson.steps.map((s) => s.body || '').join('');
  const n = lesson.cards?.length || 0;
  return [
    (passages.some((v) => v.kind !== 'hadith') || text.includes('vr-quran')) && 'Qur’an',
    (passages.some((v) => v.kind === 'hadith') || text.includes('vr-hadith')) && 'Hadith',
    lesson.steps.some((s) => s.t === 'story') && 'A story',
    lesson.steps.some((s) => s.t === 'reflect') && 'Your notes',
    n > 0 && `${n} card${n > 1 ? 's' : ''}`,
  ].filter(Boolean).slice(0, 3);
}

export function Light({ id }) {
  const light = lightById(id);
  if (!light) { go('#journey', true); return h('section', { class: 'screen' }); }
  const pal = PAL[light.color], lit = lightLit(light), cur = currentLesson();
  const total = light.lessons.length, doneCount = light.lessons.filter((l) => lessonDone(l.id)).length;
  const cards = myCards().filter((c) => c.light === light.id).length;
  const mins = light.lessons.reduce((n, l) => n + l.mins, 0);
  const seen = place()?.lesson, pics = pictures(light);
  let target = null;

  const items = light.lessons.map((lesson, k) => {
    const done = lessonDone(lesson.id), open = lessonUnlocked(lesson), isCur = cur === lesson;
    const here = seen === lesson.id && !isCur && open;
    const el = h('li', { class: 'lp-item' + (k % 2 ? ' flip' : '') + (done ? ' done' : '') },
      h('button', {
        class: 'lp-card' + (open ? '' : ' is-off') + (here || isCur ? ' is-here' : ''),
        onclick: () => (open ? go('#lesson-' + lesson.id) : toast('Finish the step before this one first')),
      },
        h('span', { class: 'lp-art' }, h('span', { html: spot(pics[k], light.color, true) }),
          done && h('span', { class: 'lp-seal', html: seal }),
          !open && h('span', { class: 'lp-seal off', html: icon('lock', 15) })),
        h('span', { class: 'lp-text' },
          h('em', {}, `Lesson ${k + 1}`),
          h('b', {}, lesson.title),
          h('span', { class: 'lp-about' }, ABOUT[lesson.id]?.[0]),
          h('small', {}, [`${lesson.mins} min`, ...inside(lesson)].join(' · ')),
          h('span', { class: 'sr' }, done ? 'Completed.' : open ? '' : 'Locked.')),
        (here || isCur) && h('span', { class: 'lp-cue' }, isCur ? (doneCount || lightNo(light) > 1 ? 'Continue here' : 'Start here') : 'You were here')));
    if (here || (isCur && !target)) target = el;
    return el;
  });

  // the light before and the light after, so that the whole series can be turned through
  const all = myLights(), at = all.indexOf(light);
  const step = (l, label, cls) => l ? h('button', { class: 'lp-step ' + cls, style: { '--c': PAL[l.color].c, '--soft': PAL[l.color].soft, '--deep': PAL[l.color].deep }, onclick: () => { atLight(l.id); go('#light-' + l.id, true); } },
    h('span', { class: 'lp-mini', html: lantern(l.color, lightLit(l)) }), h('span', {}, h('small', {}, label), h('b', {}, l.name))) : h('span');

  const el = h('section', { class: 'screen light-page', style: { '--c': pal.c, '--soft': pal.soft, '--deep': pal.deep, '--tile': starTile('#ffffff', 0.9) } },
    h('button', { class: 'icon-btn lp-back', 'aria-label': 'Back', onclick: () => back('#journey'), html: icon('back') }),
    h('div', { class: 'scroll' },
      h('header', { class: 'lp-hero' + (lit ? ' lit' : '') },
        h('span', { class: 'lp-lantern', html: lantern(light.color, lit) }),
        h('em', {}, `${ordinal[lightNo(light) - 1]} light`),
        h('h1', {}, light.name, ' ', h('span', { class: 'ur', lang: 'ur' }, light.ur)),
        h('p', {}, light.line),
        total > 0 && h('div', { class: 'lp-prog' }, h('span', { class: 'lp-beads', 'aria-hidden': 'true' }, light.lessons.map((l) => h('i', { class: lessonDone(l.id) ? 'on' : '' }))),
          h('span', {}, lit ? `All ${total} lessons done · ${mins} min` : `${doneCount} of ${total} lessons done · ${mins} min`))),
      light.soon && h('p', { class: 'muted lp-note' }, 'These lessons are being written, and will be checked by scholars before they arrive. They come in a later update, by themselves.'),
      h('ol', { class: 'lp-list' }, items),
      total > 0 && h('p', { class: 'muted small lp-note' }, lit ? 'Open any lesson again. Your answers can change as you do.' : `Finish all ${total} lessons to light this lantern.`),
      cards > 0 && h('button', { class: 'btn btn-quiet lp-review', onclick: () => go('#review-' + light.id) }, h('span', { html: icon('cards', 19) }), `Review ${cards} card${cards > 1 ? 's' : ''} from this light`),
      at >= 0 && h('nav', { class: 'lp-steps', 'aria-label': 'Other lights' }, step(all[at - 1], 'Before', 'prev'), step(all[at + 1], 'Next', 'next'))));

  // Only after a lesson: a first look at the page starts at its top.
  el.onShown = () => { if (target && light.lessons.some((l) => l.id === seen)) target.scrollIntoView({ block: 'center' }); };
  return el;
}
