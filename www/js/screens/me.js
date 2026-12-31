// Me: the pseudonym, private progress, the introduction and card, the wali, and the way to Settings (settings.js).

import { h, icon, go, back, toast, refresh, sheet } from '../dom.js';
import { S, save, litCount, lightLit, myCards, canAppear, exploreLights, learner, track, myLights, myLessons } from '../store.js';
import { LIGHTS, scaleSay } from '../content/journey.js';
import { TOPICS, optionLabel } from '../content/people.js';
import { BRAND } from '../content/brand.js';
import { chooseName } from '../components/name-picker.js';
import { row, card, tile, toggle } from '../components/rows.js';
import { narrativePreview } from './profile.js';
import { PAL, rosette, lantern } from '../art.js';
import { taarufByKey, TAARUF } from '../content/taaruf.js';
import { taarufCount, taarufLabel } from './taaruf.js';
import { waliSheet, noWaliSheet } from './together.js';
import { helpSheet } from './help.js';
import { learnAdmin, signedIn, becomeSeeker, syncProfile } from '../server.js';
import * as Notices from '../notices.js';
import { messagesSheet } from './side.js';
import * as Live from '../live.js';
import { visibleSheet, privacyList } from './explore.js';

// Why I am here (D-104): a learner can change between the two learning paths, and someone who is not married can
// start looking for a match. Lessons done stay done: Guftagu and Sulh are on both paths.
function pathSheet() {
  const married = track() === 'married';
  sheet((close) => h('div', { class: 'sheet-body' },
    h('p', {}, married ? 'You are here to learn, on the path for married people.' : 'You are here to learn, on the path before marriage.'),
    h('p', { class: 'muted small' }, 'Nobody sees you, and you see nobody. Your lessons, cards and reflections stay with you if you change path.'),
    h('button', { class: 'btn btn-quiet', onclick: () => {
      S.track = married ? 'single' : 'married'; save(); close(); refresh();
      if (signedIn()) syncProfile();   // the admins' totals count the path (D-108)
      toast(married ? 'You are now on the path before marriage.' : 'You are now on the path for married people.');
    } }, married ? 'Change to the path before marriage' : 'I am married: change to the married path'),
    !married && h('button', { class: 'btn btn-primary', onclick: () => { close(); seekerSheet(); } }, 'Start looking for a match')), { title: 'Why you are here' });
}
// The gender given at the start is kept (D-108): only a learner from 0.14.0, who was never asked, is asked here.
function seekerSheet() {
  const known = S.profile.gender === 'woman' || S.profile.gender === 'man';
  let gender = known ? S.profile.gender : null;
  const join = h('button', { class: 'btn btn-primary', disabled: !known }, 'Join the matrimonial service');
  const opts = [['woman', 'A woman'], ['man', 'A man']].map(([g, label]) => h('button', { class: 'opt', onclick: () => {
    gender = g; opts.forEach((b, i) => b.classList.toggle('picked', i === (g === 'woman' ? 0 : 1))); join.disabled = false;
  } }, h('span', { class: 'opt-dot' }), h('span', {}, label)));
  sheet((close) => {
    join.onclick = async () => {
      if (S.account && !signedIn()) return toast('This needs a connection to the server. Lock the app, open it with your password, then try again.', 5000);
      join.disabled = true; join.textContent = 'Joining…';
      try {
        if (signedIn()) await becomeSeeker(gender);   // the server keeps a gender it already has
        S.role = 'seeker'; S.track = null; S.profile.gender = gender; save();
        if (signedIn()) syncProfile();
        close(); toast('Welcome to the matrimonial service. Explore opens step by step as you light your lanterns.', 5000);
        go('#journey', true); refresh();
      } catch (e) { join.disabled = false; join.textContent = 'Join the matrimonial service'; toast(e.message || 'That did not work. Please try again.', 5000); }
    };
    return h('div', { class: 'sheet-body' },
      h('p', {}, 'You will follow the same seven lights. Explore opens step by step: you can look around after the first light, appear after the third, and show interest after all seven.'),
      h('p', { class: 'muted small' }, 'You will be asked for a wali before any conversation. You cannot go back to learning only from the app.'),
      !known && h('p', { class: 'w-q' }, 'I am'), !known && h('div', { class: 'opts' }, opts), join);
  }, { title: 'Look for a match?' });
}

export function Me() {
  const stats = [
    [myLessons().filter((l) => S.lessons[l.id]).length, `of ${myLessons().length} steps taken`],
    [S.journal.length, 'private reflections'],
    [myCards().length, 'cards kept'],
  ];
  const el = h('section', { class: 'screen set me' },
    h('header', { class: 'top me-top' }, h('h1', {}, 'Me'),
      h('button', { class: 'icon-btn', 'aria-label': 'Open settings', onclick: () => go('#settings'), html: icon('gear', 24) })),
    h('div', { class: 'scroll' },
      h('div', { class: 'me-id' },
        h('span', { class: 'p-arch', html: rosette(S.profile.handle) }),
        h('div', {},
          h('h2', {}, S.profile.handle),
          h('p', { class: 'muted small' }, 'A made-up name. Nobody here sees your real name.'),
          h('button', { class: 'btn-link', onclick: () => chooseName(S.profile.handle, name => { S.profile.handle = name; save(); refresh(); }) }, 'Choose another name'))),
      h('div', { class: 'block' },
        h('h2', { class: 'block-h' }, 'Your path, privately'),
        h('div', { class: 'me-lights' },
          h('span', { 'aria-hidden': 'true', html: myLights().map((l) => lantern(l.color, lightLit(l), lightLit(l) ? 'on' : '').replace('<svg ', `<svg style="--c:${PAL[l.color].c}" `)).join('') }),
          h('p', {}, h('b', {}, litCount()), ` of ${myLights().length} lights lit`)),
        h('div', { class: 'stats' }, stats.map(([n, l]) => h('div', {}, h('b', {}, n), h('span', {}, l)))),
        h('p', { class: 'muted small' }, 'Only you see this. It counts effort, not worth.')),
      card('',
        // Only the row is hidden here; every admin action is checked by the database (supabase/11_admin.sql).
        S.admin && row(['shield', 'lilac'], 'Admin controls', 'Overview, cases, people, admins, log and pilot', () => go('#admin')),
        // A learner (D-104): which path, and the door to the matrimonial service
        learner() && row(['lantern', 'honey'], 'Why you are here: to learn', track() === 'married' ? 'The path for married people. Change it here' : 'The path before marriage. Change it, or start looking for a match', () => pathSheet()),
        !learner() && row(['bell', 'peri'], Notices.unread() ? `Notices (${Notices.unread()} new)` : 'Notices', 'Interest, replies, your wali and your daily review', () => go('#notices')),
        // Warnings and notes from the team, with "Give my side" (0.11.0, D-96).
        Live.active() && row(['chat', 'aqua'], 'Messages from Sukoon', 'Warnings and notes from the team; give your side', () => messagesSheet())),
      !learner() && card('Your introduction',
        row(['chat', 'sage'], S.taaruf.done ? 'Tell me about you, again' : 'Tell me about you', `${taarufCount()} of ${TAARUF.length} answered. A short conversation that writes your card.`, () => go('#taaruf')),
        row(['pen', 'apricot'], 'My introduction & requirements', 'Write your own words and choose what to share', () => go('#profile')),
        row(['eye', 'peri'], 'See my card as others see it', 'Exactly what another person can read', () => go('#preview')),
        row(['photo', 'rose'], 'My photo', 'Your own photo; shown only when you and one person both agree', () => go('#photos')),
        row(['cards', 'lilac'], 'My discovery card', 'What a stranger would see, and nothing more', () => go('#card')),
        // In a conversation the switch is not offered at all (D-73); the server refuses it too (script 04).
        Live.active() && Live.openChatId() && row(['compass', 'aqua'], 'Explore is paused', 'You are in a conversation. You can appear in Explore again when it ends.', () => go('#chat-' + Live.openChatId())),
        // Appearing in Explore opens after the third light (D-102); the server refuses it before then too.
        Live.active() && !Live.openChatId() && !S.live.visible && !canAppear() && h('div', { class: 'row' }, tile('lock', 'aqua'),
          h('span', { class: 'row-main' }, h('b', {}, 'Visible in Explore'), h('small', {}, `Opens after your third light. You have lit ${exploreLights()} of 7. Until then you can look around Explore, and nobody sees you.`))),
        Live.active() && !Live.openChatId() && (S.live.visible || canAppear()) && h('div', { class: 'row' }, tile('compass', 'aqua'),
          h('span', { class: 'row-main' }, h('b', {}, 'Visible in Explore'), h('small', {}, S.live.visible ? 'Other people here can read your card. Switch off to step out.' : Live.browsing() ? 'Off. You can look around, and nobody can see your card.' : 'Off. Nobody can see your card, and you see nobody.')),
          toggle(S.live.visible, async (v) => {
            if (v) { visibleSheet(() => refresh()); refresh(); return; } // the sheet asks first; the switch settles when it closes
            try { await Live.setVisible(false); toast('You are out of Explore'); } catch (e) { toast(e.message || 'That did not work.'); }
            refresh();
          }, 'Visible in Explore'))),
      !learner() && card('Your wali',
        S.noWali && row(['shield', 'honey'], 'Proceeding without a wali', 'Your reason and your pledges. Read them, change them or take them back', () => noWaliSheet()),
        S.wali && row(['shield', 'sage'], 'My wali', `${S.wali.name}, ${S.wali.relation.toLowerCase()}. See, change or remove this contact`, () => waliSheet())),
      card('',
        // Help stays one tap from Me: someone who is not safe should not have to look for it (D-115).
        row(['heart', 'rose'], 'If you need help', 'If you are not safe at home, or are being forced into a marriage', () => helpSheet()),
        row(['gear', 'aqua'], 'Settings', 'Sound, display, your account and lock', () => go('#settings')))));
  // Ask the server again each time Me opens, so a new admin (or a removed one) sees the change at once.
  // My lights too (D-102): what Explore allows me, and whether I may "Unlock everything" (a tester).
  el.onShown = () => {
    if (!signedIn()) return;
    const was = !!S.admin, access = JSON.stringify(S.access);
    learnAdmin().then((now) => { if (now !== was) refresh(); }).catch(() => {});
    Live.syncLights().then(() => { if (JSON.stringify(S.access) !== access) refresh(); }).catch(() => {});
  };
  return el;
}

// which light asks each question, for "not answered yet" hints
const SOURCE = {};
for (const light of LIGHTS) for (const lesson of light.lessons) for (const s of lesson.steps) if (s.save) SOURCE[s.save] = { light, sensitive: !!s.sensitive, step: s };

const AGES = ['', '18–21', '22–25', '25–29', '28–32', '30–34', '35–39', '40+'];
const REGIONS = ['', 'Lahore', 'Karachi', 'Islamabad', 'Rawalpindi', 'Faisalabad', 'Multan', 'Peshawar', 'Quetta', 'Hyderabad', 'Sialkot', 'Gilgit', 'Elsewhere in Pakistan', 'Outside Pakistan'];
const EXTRA = [['family_now', 'Family'], ['occupation', 'These days'], ['education', 'Studies'], ['marital', 'Married before'], ['languages', 'Languages'], ['topics', 'Favourite topics'], ['qualities', 'Qualities I hope for'], ['pace', 'When I am upset'], ['social', 'Weekends']];

function valueText(key) {
  const v = S.answers[key];
  if (v == null || (Array.isArray(v) && !v.length)) return null;
  const step = SOURCE[key]?.step;
  if (step?.t === 'scale') return scaleSay(step, v);
  if (Array.isArray(v)) return v.map((x) => optionLabel(key, x)).join(', ');
  return optionLabel(key, v);
}

export function Card() {
  const keys = [...TOPICS, ...EXTRA];
  const preview = h('div', { class: 'cd-preview' });
  const select = (list, cur, fn, label) => {
    const el = h('select', { 'aria-label': label }, list.map((x) => h('option', { value: x }, x || 'Not set')));
    el.value = cur || '';
    el.addEventListener('change', () => { fn(el.value); save(); paint(); });
    return el;
  };

  function paint() {
    const shown = keys.filter(([k]) => S.share[k] && valueText(k));
    preview.replaceChildren(
      h('div', { class: 'p-hero' },
        h('span', { class: 'p-arch', html: rosette(S.profile.handle) }),
        h('h2', {}, S.profile.handle),
        h('p', { class: 'p-meta' }, [S.profile.age, S.profile.region].filter(Boolean).join(', ') || 'Age band and region not set')),
      narrativePreview(),
      shown.length
        ? h('dl', { class: 'cd-lines' }, shown.map(([k, label]) => [h('dt', {}, label), h('dd', {}, valueText(k))]))
        : h('p', { class: 'muted small center' }, 'Nothing is switched on yet.'));
  }
  paint();

  return h('section', { class: 'screen card-screen' },
    h('header', { class: 'top top-bar' },
      h('button', { class: 'icon-btn', 'aria-label': 'Back', onclick: () => back('#me'), html: icon('back') }),
      h('span', { class: 'top-title' }, 'My discovery card')),
    h('div', { class: 'scroll' },
      h('p', { class: 'lead' }, 'This is everything a stranger would see. No photo, no real name, no family details. Switch off anything you would rather keep back.'),
      h('button',{class:'btn btn-quiet',onclick:()=>go('#profile')},'Edit introduction & requirements'),
      h('button',{class:'btn-link',onclick:()=>go('#preview')},'Open prospect-view preview'),
      preview,
      h('div', { class: 'block' },
        h('h2', { class: 'block-h' }, 'Basics'),
        h('div', { class: 'rows' },
          ...['age', 'region', 'stage'].map((k) => { const q = taarufByKey(k); return h('button', { class: 'row', onclick: () => go('#taaruf-' + k) },
            h('span', { class: 'row-main' }, h('b', {}, q.label), h('small', {}, taarufLabel(q) || 'Not answered yet')),
            h('span', { class: 'row-edit', html: icon('pen', 16) })); }))),
      h('div', { class: 'block' },
        h('h2', { class: 'block-h' }, 'From your answers'),
        h('div', { class: 'rows' }, keys.map(([k, label]) => {
          const val = valueText(k), src = SOURCE[k] || (taarufByKey(k)?.sensitive ? { sensitive: true } : null);
          return h('label', { class: 'row' + (val ? '' : ' is-off') },
            h('span', { class: 'row-main' },
              h('b', {}, label, src?.sensitive && h('span', { class: 'pill tiny', html: icon('lock', 11) + '<span>sensitive</span>' })),
              h('small', {}, val || (taarufByKey(k) ? 'Not answered yet. Tap the pen to answer.' : `Not answered yet. Comes up in ${src?.light.name || 'the path'}.`))),
            taarufByKey(k) && h('button', { class: 'row-edit', 'aria-label': `Change ${label}`, onclick: (e) => { e.preventDefault(); go('#taaruf-' + k); }, html: icon('pen', 16) }),
            val ? toggle(S.share[k], (v) => { S.share[k] = v; save(); paint(); }, `Show ${label}`) : null);
        }))),
      h('p', { class: 'fineprint' }, Live.active() ? (S.live.visible ? 'You are visible in Explore: this card is kept on the server and shown to other people who are visible. Only what is switched on above leaves this phone.' : 'You are not visible in Explore, so this card has not been shown to anyone. Switch “Visible in Explore” on in Me when you are ready.') : 'This card is a preview only. It is not published or sent anywhere.')));
}

export function About() {
  const li = (b, t) => h('li', {}, h('b', {}, b), ' ', t);
  return h('section', { class: 'screen about' },
    h('header', { class: 'top top-bar' },
      h('button', { class: 'icon-btn', 'aria-label': 'Back', onclick: () => back('#me'), html: icon('back') }),
      h('span', { class: 'top-title' }, 'About this prototype')),
    h('div', { class: 'scroll' },
      h('div', { class: 'ab-hero' }, h('span', { html: lantern('rose', true) }), h('h1', {}, BRAND.name, ' ', h('span', { class: 'ur', lang: 'ur' }, BRAND.ur)), h('p', { class: 'muted' }, learner() ? 'Prepare your heart, and care for your home.' : BRAND.tagline)),
      h('div', { class: 'block' },
        h('h2', { class: 'block-h' }, 'What this is'),
        h('p', { class: 'prose-s' }, 'An early version of Sukoon. A small group of invited people is testing it before it opens to everyone.')),
      h('div', { class: 'block' },
        h('h2', { class: 'block-h' }, 'Our promises'),
        h('ul', { class: 'plain' },
          li('Know yourself first.', 'Explore opens only after your first light.'),
          li('No scores.', 'We never give two people a “match percentage”, and we never rank anyone’s faith or worth.'),
          li('Values before photos.', 'In Explore you see a made-up name, and only what the person chose to share.'),
          li('Nothing to lose.', 'If you miss a day, you lose nothing. There is no endless list of people to scroll.'),
          li('Leaving is allowed.', 'Saying “this is not for me”, kindly, is a good result too.'))),
      h('div', { class: 'block' },
        h('h2', { class: 'block-h' }, 'Your data, in plain words'),
        privacyList()),
      h('div', { class: 'block' },
        h('h2', { class: 'block-h' }, 'What is not ready yet'),
        h('ul', { class: 'plain' },
          li('Checking who people are.', 'We have not checked anyone’s identity yet. Real people in Explore are pilot testers who chose to appear; anyone made up is marked as a fictional sample.'),
          li('The conversation.', 'Real people can meet, light the seven lights together, bring their walis in and talk. With fictional samples everything runs on this phone and says so.'),
          li('Urdu.', 'The app is only in English for now.'))),
      h('div', { class: 'block' },
        h('h2', { class: 'block-h' }, 'About the lessons'),
        h('p', { class: 'prose-s' }, 'The lessons are a draft. Scholars and marriage experts have not checked them yet. They do not give religious rulings or professional advice.')),
      h('p', { class: 'fineprint' }, `Version ${BRAND.version}. Typefaces: Lora and Poppins, under the SIL Open Font License.`)));
}
