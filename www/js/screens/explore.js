// Explore: meeting people through what they have said matters to them.
// No photos, no names, no scores, and only a few introductions a day (blueprint 5C, 7).

import { h, icon, toast, sheet, go, back, refresh, haptic, confirmSheet, genderMark, genderSay, genderEdge } from '../dom.js';
import { S, save, exploreOpen, lessonDone, today, exploreLights, canAppear, canExpress } from '../store.js';
import { LIGHTS } from '../content/journey.js';
import { PEOPLE, personById, todaysPeople, compare, optionLabel } from '../content/people.js';
import { stageLabel } from '../shared-path.js';
import * as Live from '../live.js';
import * as Srv from '../server.js';
import { discoveryData } from '../profile-data.js';
import { taarufCount } from './taaruf.js';
import { safetyButton } from './together.js';
import { guide } from '../guide.js';
import { GUIDE } from '../content/together.js';
import { sfx } from '../sound.js';
import { rosette, sceneGate, letter } from '../art.js';
import * as Photo from '../photo.js';
import { PROMISES, PRIVACY, TERMS_VERSION } from '../content/privacy.js';
import { lightString, lightsText } from '../light-string.js';
import { watchRest } from '../rest.js';
import * as Standing from '../standing.js';
import { pausedLine } from '../standing-words.js';

const meta = (p) => [p.age, p.region].filter(Boolean).join(', ');
// A comparison line: the icon is ours, the words may be another person's, so they go in as text.
const cmpLine = (ic, size, item, cls = 'pc-line') => h('span', { class: cls, html: icon(ic, size) }, h('span', {}, h('b', {}, item.topic + '.'), ' ' + item.text));

// Sample people who "like back" respond the next time Explore is opened.
function settleReplies() {
  let n = 0;
  for (const p of PEOPLE) if (S.people[p.id] === 'sent' && p.likesBack) { S.people[p.id] = 'mutual'; n++; }
  if (n) save();
  return n;
}

// How far along the seven lights a person is (D-102): the ring of lights in light-string.js (D-121).
// Sample people have walked all seven. Unknown (an older server): nothing is shown.
const lightsOf = (p) => (p?.live ? p.lights : 7);
// Mutual, but one of us has not lit all seven: the shared path waits (D-102).
const waiting = (p) => !!p?.live && (S.live.waiting || []).includes(p.id);
const LIGHT3 = LIGHTS[2]?.name || 'third';

// Is this person interested in me, and have I not answered yet? (D-65: shown in the app, never on the lock screen)
const admires = (p) => !!p?.live && (S.live.admirers || []).includes(p.id) && !S.people[p.id];
// Starred by me (D-81): private, nobody is told. Only people I have not answered or sent interest to.
const starred = (p) => !!p && !!S.stars[p.id] && !S.people[p.id];
function personCard(p) {
  const c = compare(S.answers, p);
  const about = p.about || p.stage || p.said?.[0]?.text || '';
  const glow = admires(p);
  return h('button', { class: 'pc' + genderEdge(p.g) + (glow ? ' pc-glow' : ''), onclick: () => go('#person-' + p.id) },
    h('span', { class: 'pc-arch', html: rosette(p.handle) }),
    h('span', { class: 'pc-main' },
      glow && h('span', { class: 'pc-admires' }, 'Interested in you'),
      starred(p) && h('span', { class: 'pc-star', html: icon('star', 13) + '<span>Starred</span>' }),
      h('span', { class: 'pc-name-row' }, h('b', { class: 'pc-name' }, p.handle, genderSay(p.g))),
      h('small', {}, meta(p)),
      lightString(lightsOf(p)),
      about && h('span', { class: 'pc-about' }, about),
      c.align[0] && cmpLine('check', 15, c.align[0]),
      c.discuss[0] && cmpLine('chat', 15, c.discuss[0], 'pc-line talk')),
    cardMore(p));
}
// The folded part of a card (D-121), opened by resting on it or holding it. Only what this person chose to show on
// their card: the same words as in their introduction, which a tap opens.
function cardMore(p) {
  const part = (title, text, cls = '') => text && h('span', { class: 'pc-part ' + cls }, h('b', {}, title), h('span', {}, text));
  const qualities = (p.said || []).find((a) => a.key === 'qualities')?.text;
  const parts = [
    part('What matters most to them', p.essentials, 'pc-must'),
    part('Qualities they hope for', qualities),
    part('The life they hope for', p.hopes),
    part('Where they are flexible', p.flexible)].filter(Boolean).slice(0, 3);
  const tags = [...(p.langs || []).slice(0, 4), p.family && optionLabel('family_now', p.family)].filter(Boolean);
  return h('span', { class: 'pc-more', 'aria-hidden': 'true' }, h('span', { class: 'pc-more-in' },
    parts.length ? parts : h('span', { class: 'pc-part' }, h('span', {}, 'They have not shared more on their card yet.')),
    tags.length > 0 && h('span', { class: 'tags pc-tags' }, tags.map((t) => h('span', { class: 'tag' }, t))),
    h('span', { class: 'pc-tap' }, 'Tap to open their introduction')));
}
// Said once above the cards, not on every card: why none of them compares anything yet.
const noCompareYet = (list) => list.every((p) => { const c = compare(S.answers, p); return !c.align.length && !c.discuss.length; })
  && h('p', { class: 'hint ex-note', html: icon('info', 15) + '<span>Comparisons appear as you answer more along the path.</span>' });

// The three steps of Explore (D-102), with the ones already reached ticked.
export function stepsList() {
  const n = exploreLights();
  const row = (at, text) => h('li', { class: n >= at ? 'done' : '', html: icon(n >= at ? 'check' : 'lock', 15) }, h('span', {}, text));
  return h('ul', { class: 'plain ex-steps' },
    row(1, 'After light 1: look around Explore and star people.'),
    row(3, `After light 3 (${LIGHT3}): appear in Explore, and answer someone who is interested in you.`),
    row(7, 'After all seven lights: send interest yourself.'),
    h('li', { class: 'ex-steps-n' }, `You have lit ${n} of 7.`));
}

// It is mutual, but the lessons come first (D-102).
function waitingSheet(p) {
  haptic('success'); sfx.light();
  sheet((close) => h('div', { class: 'sheet-body center' },
    h('div', { class: 'mu-pair', html: rosette(S.profile.handle) + '<i></i>' + rosette(p.handle) }),
    h('h3', {}, 'It is mutual'),
    h('p', { class: 'muted' }, `You and ${p.handle} are both interested. Your shared path opens when you have both finished the seven lights. Until then, you both wait.`),
    h('button', { class: 'btn btn-primary', onclick: () => { close(); go('#journey', true); } }, 'Go to my lessons'),
    h('button', { class: 'btn btn-quiet', onclick: () => { close(); refresh(); } }, 'Later')));
}

// Which side of Explore I am on (D-119). The database only ever shows the other gender.
const whoAmI = () => { const g = S.profile.gender; return genderMark(g)
  && h('p', { class: 'ex-me' }, 'You are here as a ', genderMark(g), h('span', {}, ` Everyone you see is a ${g === 'woman' ? 'man' : 'woman'}.`)); };

const personRow = (p, note, to) => h('button', { class: 'row', onclick: () => go(to + p.id) },
  h('span', { class: 'row-av' + genderEdge(p.g), html: rosette(p.handle) }),
  h('span', { class: 'row-main' }, h('b', {}, p.handle, genderSay(p.g)), h('small', {}, note)),
  h('span', { class: 'row-go', html: icon('next', 18) }));

// ───────────── appearing in Explore (a choice, and a reversible one) ─────────────
const li = (b, t) => h('li', {}, h('b', {}, b), ' ', t);
export function visibleSheet(done) {
  if (Live.openChatId()) { toast('You are in a conversation. Explore stays paused until it ends.'); return; }
  // The closed pilot (0.9.4, supabase/14_pilot.sql): the server says whether a code is needed and which promises
  // were accepted. It also refuses Explore without them; this sheet only asks. Null: a server without step 16.
  Srv.pilotStatus().catch(() => null).then((pilot) => openVisibleSheet(pilot, done));
}
export const privacyList = () => h('ul', { class: 'plain privacy' }, PRIVACY.map(([b, t]) => li(b, t)));
function openVisibleSheet(pilot, done) {
  const d = discoveryData();
  const thin = !d.narratives.length && d.answers.length < 3;
  const needCode = !!(pilot?.invite_only && !pilot.member);
  const code = needCode ? h('input', { type: 'text', maxlength: 12, autocapitalize: 'characters', autocomplete: 'off', placeholder: 'ABCD2345', 'aria-label': 'Invitation code' }) : null;
  const ticks = PROMISES.map((text) => ({ box: h('input', { type: 'checkbox' }), text }));
  const go2 = h('button', { class: 'btn btn-primary', disabled: true }, 'Appear in Explore');
  const ready = () => { go2.disabled = !ticks.every((x) => x.box.checked) || (needCode && code.value.trim().length < 8); };
  ticks.forEach((t) => t.box.addEventListener('change', ready));
  code?.addEventListener('input', ready);
  sheet((close) => {
    go2.onclick = async () => {
      go2.disabled = true; go2.textContent = 'One moment…';
      try {
        if (needCode) await Srv.redeemInvite(code.value);
        if (pilot && pilot.terms !== TERMS_VERSION) await Srv.acceptTerms(TERMS_VERSION);
        await Live.setVisible(true); close(); haptic('success'); sfx.good(); toast('You are in Explore'); done?.();
      } catch (e) { go2.textContent = 'Appear in Explore'; ready(); toast(e.message || 'That did not work. Try again.', 5000); }
    };
    return h('div', { class: 'sheet-body' },
      guide('Being seen is a choice. Make it slowly, and know you can undo it.'),
      h('p', { class: 'prose-s' }, 'People of the other gender who are also visible can read your card: your chosen name, your age band and region, and only the answers you have switched on. Never a photo, never a real name, never your private journal.'),
      h('ul', { class: 'plain' },
        li('Interest stays private.', 'They learn you are interested only if they are interested in you too.'),
        li('Nothing is rated.', 'There are no scores, and nobody sees who passed.')),
      thin && h('p', { class: 'note-card', html: icon('info', 17) + '<span>Your card is nearly empty. “Tell me about you” (in Me) makes it truer, and the comparisons more honest.</span>' }),
      h('details', { class: 'privacy-more' }, h('summary', {}, 'How your data is used, in plain words'), privacyList()),
      h('div', { class: 'wali-form' },
        needCode && h('label', {}, h('span', {}, 'Your invitation code'), code, h('small', { class: 'muted' }, 'Sukoon is a closed pilot. The person who invited you has your code.')),
        ticks.map((t) => h('label', { class: 'pledge' }, t.box, h('span', {}, t.text)))),
      go2,
      h('button', { class: 'btn btn-quiet', onclick: close }, 'Not now'));
  }, { title: 'Appear in Explore' });
}

// "It is mutual" (shown when real or sample interest meets mine)
function mutualSheet(p) {
  haptic('success'); sfx.light();
  sheet((close) => h('div', { class: 'sheet-body center' },
    h('div', { class: 'mu-pair', html: rosette(S.profile.handle) + '<i></i>' + rosette(p.handle) }),
    h('h3', {}, 'It is mutual'),
    h('p', { class: 'muted' }, `${p.handle} is interested too. Next you walk the seven lights together: one question each, answered by both and opened together.`),
    guide(GUIDE.mutual),
    h('button', { class: 'btn btn-primary', onclick: () => { close(); go('#mutual-' + p.id); } }, 'Open your shared path'),
    h('button', { class: 'btn btn-quiet', onclick: () => { close(); refresh(); } }, 'Later')));
}

// ───────────── Explore ─────────────
let polling = 0;
export function Explore() {
  // Suspended (D-92): Explore is closed, learning is not. The database refuses interest, messages and appearing here.
  if (Standing.suspended() && Live.active()) {
    const st = Standing.current();
    const line = h('p', { class: 'small', role: 'timer' }, pausedLine(st));
    const el = h('section', { class: 'screen explore' },
      h('header', { class: 'top' }, h('h1', {}, 'Explore')),
      h('div', { class: 'scroll' }, h('div', { class: 'empty ex-suspended' },
        h('div', { class: 'ex-sus-sign', html: icon('lock', 30) }),
        h('h2', {}, 'Explore is closed for now'),
        h('p', {}, 'Your account is suspended, so you cannot see people, send interest or talk here.'),
        line,
        h('p', { class: 'muted small' }, 'Your lessons, review and journal stay open.'),
        h('button', { class: 'btn btn-primary', onclick: () => go('#journey', true) }, 'Go to the path'))));
    const tick = setInterval(() => { if (!line.isConnected) return clearInterval(tick); line.textContent = pausedLine(Standing.current()); }, 30000);
    return el;
  }
  if (!exploreOpen()) {
    const first = LIGHTS[0];
    const done = first.lessons.filter((l) => lessonDone(l.id)).length;
    // the server may count more (a tester who unlocked everything): ask once, and draw again if it does
    if (Live.active()) { const was = JSON.stringify(S.access); Live.syncLights().then(() => { if (JSON.stringify(S.access) !== was && exploreOpen()) refresh(); }).catch(() => {}); }
    return h('section', { class: 'screen explore' },
      h('header', { class: 'top' }, h('h1', {}, 'Explore')),
      h('div', { class: 'scroll' }, h('div', { class: 'empty' },
        h('div', { class: 'empty-art', html: sceneGate('aqua', true) }),
        h('h2', {}, 'Explore opens after your first light'),
        h('p', {}, `First get to know yourself, then other people. Finish ${first.name}, your first light, and you can look around here.`),
        h('p', { class: 'muted small' }, `${done} of ${first.lessons.length} steps done`),
        h('button', { class: 'btn btn-primary', onclick: () => go('#journey', true) }, 'Go to the path'))));
  }

  const live = Live.active();
  const samples = !live || !!S.demo.samples;            // fictional people: always without an account; opt-in with one
  const fresh = samples ? settleReplies() : 0;
  const peers = S.live.peers;
  const realMutual = live ? Object.values(peers).filter((p) => S.people[p.id] === 'mutual') : [];
  const talking = live ? realMutual.find((p) => S.shared[p.id]?.conv?.state === 'open') : null; // exclusive mode (0.8)
  // The order (D-81): interest I sent, then people I starred, then people interested in me, then everyone else.
  const looking = live && Live.browsing();             // after light 1, visible or not (D-102); before step 27, only while visible
  const realStarred = looking ? S.live.listed.map((id) => peers[id]).filter(starred) : [];
  const realAdmirers = looking ? (S.live.admirers || []).map((id) => peers[id]).filter((p) => admires(p) && !starred(p)) : [];
  const realToday = looking ? S.live.listed.map((id) => peers[id]).filter((p) => p && !S.people[p.id] && !admires(p) && !starred(p)) : [];
  const waitingPeople = live ? (S.live.waiting || []).map((id) => peers[id]).filter((p) => p && S.people[p.id] === 'sent') : [];
  const realSent = live ? S.live.sent.map((id) => peers[id]).filter((p) => p && S.people[p.id] === 'sent' && !waiting(p)) : [];
  const mutual = [...realMutual, ...(samples ? PEOPLE.filter((p) => S.people[p.id] === 'mutual') : [])];
  const sent = samples ? PEOPLE.filter((p) => S.people[p.id] === 'sent') : [];
  const sampleStarred = samples ? PEOPLE.filter((p) => starred(p) && p.g !== S.profile.gender) : [];
  const todays = samples ? todaysPeople(S.profile.gender, today(), S.people).filter((p) => !starred(p)) : [];
  const stars = [...realStarred, ...sampleStarred];
  if (fresh) setTimeout(() => toast(fresh > 1 ? 'Two people are interested too' : `${mutual[mutual.length - 1].handle} is interested too`), 500);

  const stateLine = h('p', { class: 'muted small live-state', role: 'status' });
  async function check({ force = false, quiet = true } = {}) {
    if (!live) return;
    try {
      const r = await Live.refresh({ force });
      stateLine.textContent = '';
      if (r.newlyMutual.length) { sfx.receive(); const p = S.live.peers[r.newlyMutual[0]]; if (p) mutualSheet(p); }
      if (r.changed) refresh();
      else if (!quiet) toast('Up to date');
    } catch (e) { stateLine.textContent = e.message || 'Could not reach the server.'; if (!quiet) toast(e.message || 'Could not reach the server.'); }
  }

  const el = h('section', { class: 'screen explore' },
    h('header', { class: 'top' },
      h('h1', {}, 'Explore'),
      h('p', { class: 'top-sub' }, 'A few introductions a day. Values first; no photos yet.'),
      whoAmI()),
    h('div', { class: 'scroll' },
      stateLine,
      !S.taaruf.done && h('button', { class: 'invite', onclick: () => go('#taaruf') },
        h('span', { class: 'invite-av', html: rosette(S.profile.handle) }),
        h('span', { class: 'invite-main' }, h('b', {}, taarufCount() ? 'Finish telling me about you' : 'Let them meet you, too'), h('small', {}, 'A few gentle questions write your card, and make these comparisons truer.')),
        h('span', { class: 'row-go', html: icon('next', 18) })),
      talking && h('div', { class: 'quiet-card live-off' },
        h('h2', {}, `In conversation with ${talking.handle}`),
        h('p', {}, 'While it is open, Explore is paused for both of you, and other introductions wait. When it ends, you can appear here again if you choose.'),
        h('button', { class: 'btn btn-primary', onclick: () => go('#chat-' + talking.id) }, 'Open the conversation')),
      live && !S.live.visible && !talking && (canAppear()
        ? h('div', { class: 'quiet-card live-off' },
          h('h2', {}, 'Meet real people'),
          h('p', {}, Live.browsing() ? 'You can look around, but nobody can see you yet. Appearing is your choice, and you can step out again whenever you like.' : 'You are not in Explore yet, so you cannot see anyone, and nobody can see you. Appearing is your choice, and you can step out again whenever you like.'),
          h('button', { class: 'btn btn-primary', onclick: () => visibleSheet(() => refresh()) }, 'Appear in Explore'))
        : h('div', { class: 'quiet-card live-off steps-card' },
          h('h2', {}, 'Look around for now'),
          stepsList(),
          h('button', { class: 'btn btn-quiet', onclick: () => go('#journey', true) }, 'Go to the path'))),
      waitingPeople.length > 0 && h('div', { class: 'block glow-block' },
        h('h2', { class: 'block-h' }, 'Mutual, waiting for the lessons'),
        h('p', { class: 'muted small' }, canExpress() ? 'They are interested too. Your shared path opens by itself when they finish the seven lights.' : 'You are both interested. Your shared path opens by itself when you have both finished the seven lights.'),
        h('div', { class: 'rows' }, waitingPeople.map((p) => personRow(p, 'Mutual. Waiting for the lessons', '#person-')))),
      mutual.length === 0 && (todays.length > 0 || realToday.length > 0) && guide('Read slowly. Each of these is a person, not a profile. You are looking for someone you could talk to for forty years.'),
      mutual.length > 0 && h('div', { class: 'block' },
        h('h2', { class: 'block-h' }, 'Mutual interest'),
        h('div', { class: 'rows' }, mutual.map((p) => personRow(p, stageLabel(p.id), '#mutual-')))),
      realSent.length > 0 && h('div', { class: 'block' },
        h('h2', { class: 'block-h' }, 'Interest you have sent'),
        h('p', { class: 'muted small' }, live ? 'Each one sees that you are interested, and answers when they are ready. A no is never shown to you as a no.' : 'Each person sees it only if they are interested too.'),
        h('div', { class: 'rows' }, realSent.map((p) => personRow(p, meta(p) || 'Waiting', '#person-'))),
        guide(GUIDE.interestSent)),
      stars.length > 0 && h('div', { class: 'block' },
        h('h2', { class: 'block-h' }, 'Starred by you'),
        h('p', { class: 'muted small' }, 'Kept near the top for you. Nobody is told that you starred them.'),
        h('div', { class: 'pcs' }, stars.map(personCard))),
      realAdmirers.length > 0 && h('div', { class: 'block glow-block' },
        h('h2', { class: 'block-h' }, realAdmirers.length > 1 ? 'They are interested in you' : 'Someone is interested in you'),
        guide(GUIDE.admired),
        !canExpress() && h('p', { class: 'muted small' }, canAppear()
          ? 'You can answer now. If you do, it becomes mutual, and your shared path opens when you finish the seven lights.'
          : 'Finish your lessons to answer.'),
        h('div', { class: 'pcs' }, realAdmirers.map(personCard))),
      looking && h('div', { class: 'block' },
        h('h2', { class: 'block-h' }, 'People here'),
        !canExpress() && h('p', { class: 'muted small' }, canAppear()
          ? `You have lit ${exploreLights()} of 7 lights. You can star people and answer interest. Sending interest yourself opens after all seven.`
          : `You have lit ${exploreLights()} of 7 lights. You can look and star. You can appear here after light 3, and send interest after all seven.`),
        realToday.length
          ? [noCompareYet(realToday), h('div', { class: 'pcs' }, realToday.map(personCard))]
          : h('div', { class: 'quiet-card' },
            h('p', {}, S.live.at ? 'There is no one new to meet right now.' : 'Looking for people…'),
            h('p', { class: 'muted small' }, 'Only people who chose to appear are here. New people arrive as they join; there is no endless feed, on purpose.'),
            h('button', { class: 'btn-link', onclick: () => check({ force: true, quiet: false }) }, 'Look again'))),
      samples && h('div', { class: 'block' },
        h('h2', { class: 'block-h' }, live ? 'Fictional samples' : 'Today'),
        live && h('p', { class: 'muted small' }, 'These are made up, for trying the app alone. They are not real people.'),
        todays.length
          ? [noCompareYet(todays), h('div', { class: 'pcs' }, todays.map(personCard))]
          : h('div', { class: 'quiet-card' },
            h('p', {}, 'That is everyone for today. New introductions arrive tomorrow.'),
            h('p', { class: 'muted small' }, 'There is no endless feed here, on purpose.'),
            h('button', { class: 'btn-link', onclick: () => { S.demo.dayOffset = (S.demo.dayOffset || 0) + 1; save(); refresh(); } }, 'Prototype only: jump to tomorrow'))),
      samples && sent.length > 0 && h('div', { class: 'block' },
        h('h2', { class: 'block-h' }, 'Sample interest you have sent'),
        h('p', { class: 'muted small' }, live ? 'Each one sees that you are interested, and answers when they are ready. A no is never shown to you as a no.' : 'Each person sees it only if they are interested too.'),
        h('div', { class: 'rows' }, sent.map((p) => personRow(p, meta(p), '#person-')))),
      live && S.live.visible && h('div', { class: 'block' },
        h('button', { class: 'btn btn-quiet', onclick: async () => {
          if (!(await confirmSheet({ title: 'Step out of Explore?', body: 'Nobody will be able to see your card, and you will not see anyone. Introductions already begun carry on.', yes: 'Step out', no: 'Stay' }))) return;
          try { await Live.setVisible(false); toast('You are out of Explore'); refresh(); } catch (e) { toast(e.message); }
        } }, 'Step out of Explore')),
      h('p', { class: 'fineprint' }, live ? (samples ? 'People under “Fictional samples” are made up. Everyone else here is a real person who chose to appear.' : 'Everyone here is a real person who chose to appear.') : 'Everyone shown here is a fictional sample profile for this prototype.')));

  watchRest(el.querySelector('.scroll'), [...el.querySelectorAll('.pc')]);
  // Bring the real list up to date now, and again every half minute while this screen stays open.
  if (live) {
    let dead = false;
    const token = ++polling;
    const later = () => setTimeout(async () => { if (dead || token !== polling) return; await check({ quiet: true }); if (!dead && token === polling) timer = later(); }, 30000);
    let timer = later();
    setTimeout(() => { if (!dead) check({ quiet: true }); }, 50);
    el.onHide = () => { dead = true; clearTimeout(timer); };
  }
  return el;
}

// A private star (D-81): keeps a person near the top of Explore, without telling them.
function starButton(p) {
  const on = !!S.stars[p.id];
  return h('button', { class: 'star-btn' + (on ? ' on' : ''), 'aria-pressed': String(on), html: icon('star', 16) + `<span>${on ? 'Starred' : 'Star'}</span>`,
    onclick: async (e) => {
      const btn = e.currentTarget; btn.disabled = true;
      try { await Live.star(p, !on); haptic(); toast(on ? 'Star taken away' : 'Starred. Only you can see this.'); refresh(); }
      catch (err) { btn.disabled = false; toast(err.message || 'That did not work. Try again.', 4500); }
    } });
}

// The database asks for the three photos when a person with all seven lights sends interest (step 36, D-120).
const needsPhotos = (err) => /^Add your three photos first/.test(err?.message || '');
function photosFirst() {
  sheet((close) => h('div', { class: 'sheet-body' },
    h('p', {}, 'You have lit all seven lights, so you can send interest now. Before the first one, add three recent photos of yourself, from different angles.'),
    h('p', { class: 'muted small' }, 'They never appear in Explore. Someone sees them only when you have both agreed.'),
    h('button', { class: 'btn btn-primary', onclick: () => { close(); go('#photos'); } }, Photo.myCount() ? 'Finish my photos' : 'Add my photos'),
    h('button', { class: 'btn btn-quiet', onclick: () => close() }, 'Not now')), { title: 'Your photos first' });
}

// ───────────── one person ─────────────
export function Person({ id }) {
  const p = personById(id);
  if (!p) { go('#explore', true); return h('section', { class: 'screen' }); }
  const c = compare(S.answers, p);
  const status = S.people[p.id];
  const real = !!p.live;
  const set = (v, msg) => { if (v) S.people[p.id] = v; else delete S.people[p.id]; save(); if (msg) toast(msg); };

  const items = (list, cls, ic) => h('ul', { class: 'cmp ' + cls }, list.map((x) => h('li', { html: icon(ic, 17) }, h('span', {}, h('b', {}, x.topic + '.'), ' ' + x.text))));

  const label = real && admires(p) ? 'Answer their interest' : 'Express interest';
  let bar;
  if (status === 'mutual') bar = [h('button', { class: 'btn btn-primary', onclick: () => go('#mutual-' + p.id) }, 'Open your shared path')];
  else if (status === 'sent') bar = [
    h('p', { class: 'bar-note' }, waiting(p)
      ? (canExpress() ? `It is mutual. Your shared path opens when ${p.handle} finishes the seven lights.` : 'It is mutual. Your shared path opens when you have both finished the seven lights.')
      : real ? 'Interest sent. They see it in Explore, and answer when they are ready.' : 'Interest sent. They see it only if they are interested too.'),
    h('button', { class: 'btn btn-quiet', onclick: async () => {
      if (real) { try { await Live.withdraw(p); toast('Interest withdrawn'); refresh(); } catch (e) { toast(e.message); } return; }
      set(null, 'Interest withdrawn'); refresh();
    } }, 'Withdraw')];
  else if (status === 'passed' || status === 'ended') bar = [
    h('p', { class: 'bar-note' }, status === 'ended' ? 'You stepped back from this introduction.' : 'You passed on this introduction.'),
    status === 'passed' && h('button', { class: 'btn btn-quiet', onclick: () => { set(null); refresh(); } }, 'Undo')];
  else if (!canExpress() && !(real && admires(p) && canAppear())) bar = [
    // Before all seven lights, interest waits (D-102). Someone interested in me can be answered after light 3.
    h('p', { class: 'bar-note' }, admires(p) ? 'Finish your third light to answer them.' : 'You can send interest after all seven lights.'),
    h('button', { class: 'btn btn-quiet', onclick: () => { set('passed', 'Passed. Nobody is told.'); back('#explore'); } }, 'Not for me'),
    h('button', { class: 'btn btn-primary', onclick: () => go('#journey', true) }, 'Go to my lessons')];
  else bar = [
    h('button', { class: 'btn btn-quiet', onclick: () => { set('passed', 'Passed. Nobody is told.'); back('#explore'); } }, 'Not for me'),
    h('button', { class: 'btn btn-primary', onclick: async (e) => {
      if (real) {
        if (!S.live.visible) return visibleSheet(() => refresh());
        const btn = e.currentTarget; btn.disabled = true; btn.textContent = 'Sending…';
        try {
          const r = await Live.interest(p);
          haptic('success'); sfx.good();
          if (r.waiting) { refresh(); waitingSheet(p); } else if (r.mutual) { refresh(); mutualSheet(p); } else { toast('Interest sent privately'); refresh(); }
        } catch (err) { btn.disabled = false; btn.textContent = label; if (needsPhotos(err)) return photosFirst(); toast(err.message || 'That did not work. Try again.', 4500); }
        return;
      }
      haptic('success'); sfx.good();
      set('sent', 'Interest sent privately');
      refresh();
      const becomeMutual = () => { if (S.people[p.id] !== 'sent') return; set('mutual'); mutualSheet(p); };
      if (p.likesBack && S.demo.auto) setTimeout(becomeMutual, 2600);
      else if (p.likesBack) sheet((close) => h('div', { class: 'sheet-body center' },
        h('h3', {}, 'Interest sent privately'),
        h('p', { class: 'muted' }, 'Automatic sample responses are off, so nothing will happen by itself.'),
        h('button', { class: 'btn btn-primary', onclick: () => { close(); becomeMutual(); } }, 'Prototype: simulate their interest'),
        h('button', { class: 'btn btn-quiet', onclick: close }, 'Leave it waiting')), { title: 'Sent' });
    } }, label)];

  const prose = (title, text) => text && h('div', { class: 'block' }, h('h2', { class: 'block-h' }, title), h('p', { class: 'prose-s' }, text));
  const el = h('section', { class: 'screen person' },
    h('header', { class: 'top top-bar' },
      h('button', { class: 'icon-btn', 'aria-label': 'Back', onclick: () => back('#explore'), html: icon('back') }),
      h('span', { class: 'top-title' }, 'Introduction'),
      safetyButton(p)),
    h('div', { class: 'scroll' },
      h('div', { class: 'p-hero' + (admires(p) ? ' p-glow' : '') },
        h('span', { class: 'p-arch', html: rosette(p.handle) }),
        admires(p) && h('p', { class: 'p-admires' }, `${p.handle} is interested in you`),
        h('h1', {}, p.handle),
        genderMark(p.g),
        h('div', { class: 'p-lights' }, lightString(lightsOf(p), { centre: true }), Number.isInteger(lightsOf(p)) && h('small', { 'aria-hidden': 'true' }, lightsText(lightsOf(p)))),
        !status && starButton(p),
        h('p', { class: 'p-meta' }, meta(p)),
        p.stage && h('p', { class: 'p-stage' }, p.stage),
        h('div', { class: 'tags' }, (p.langs || []).map((l) => h('span', { class: 'tag' }, l)), p.family && h('span', { class: 'tag' }, optionLabel('family_now', p.family)))),
      admires(p) && guide(GUIDE.answerInterest),
      p.about && h('div', { class: 'block' }, h('h2', { class: 'block-h' }, 'In their words'), h('p', { class: 'quote' }, p.about)),
      prose('The life they hope for', p.hopes),
      prose('What matters most to them', p.essentials),
      real && prose('Where they are flexible', p.flexible),
      real && p.said.length > 0 && h('div', { class: 'block' },
        h('h2', { class: 'block-h' }, 'What they chose to share'),
        h('dl', { class: 'cd-lines' }, p.said.map((a) => [h('dt', {}, a.label), h('dd', {}, a.text)]))),
      real && !p.about && !p.hopes && !p.said.length && h('p', { class: 'note-card', html: icon('info', 17) + '<span>They have not shared much on their card yet.</span>' }),
      c.align.length > 0 && h('div', { class: 'block' }, h('h2', { class: 'block-h' }, 'Where your answers meet'), items(c.align, 'ok', 'check')),
      c.discuss.length > 0 && h('div', { class: 'block' },
        h('h2', { class: 'block-h' }, 'Worth talking about early'),
        items(c.discuss, 'talk', 'chat'),
        h('p', { class: 'muted small' }, 'A difference is something to talk about. It does not mean no.')),
      c.unanswered > 0 && h('p', { class: 'note-card', html: icon('info', 17) + `<span>${c.unanswered} topic${c.unanswered > 1 ? 's have' : ' has'} nothing to compare yet. They fill in as you answer along the path.</span>` }),
      h('div', { class: 'block' },
        h('h2', { class: 'block-h' }, 'Kept back for now'),
        h('ul', { class: 'held' },
          h('li', { html: `<span class="held-ic">${letter('rose', true)}</span><span><b>Seven written answers.</b> One under each light, opened together with yours after mutual interest.</span>` }),
          h('li', { html: `<span class="held-ic round">${icon('photo', 22)}</span><span><b>Their photo.</b> ${real ? 'Hidden until you are both interested and both agree to reveal faces.' : 'Sample people have no photo.'}</span>` }),
          h('li', { html: `<span class="held-ic round">${icon('shield', 22)}</span><span><b>A conversation.</b> Opens only after the seven lights, and once both walis approve.</span>` })))),
    h('footer', { class: 'p-bar' }, bar));
  watchRest(el.querySelector('.scroll'), [el.querySelector('.p-hero')]);
  return el;
}
