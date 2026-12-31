// After mutual interest: the seven lights walked together, the wali's approval,
// the conversation, and the final question. See shared-path.js for the rules.
// A SAMPLE person's replies, and their wali's, are simulated and labelled as such. A REAL person (id 'u-…', 0.7) is the
// server's: the seven lights and "take it further" are real, and the wali's part runs between real accounts. Everything
// after both walis approve is simulated for samples. For real people the conversation (0.8) runs on the server
// (supabase/04_conversation.sql); the final question and the families step are not built yet for real people.

import * as Srv from '../server.js';
import { h, icon, toast, sheet, confirmSheet, go, back, refresh, haptic, fmtDate, genderMark, genderDot } from '../dom.js';
import { S, save, reflectionByKey, entryText } from '../store.js';
import { lightById } from '../content/journey.js';
import { personById, optionLabel } from '../content/people.js';
import { SECTIONS, sectionById, GUIDE, WALI_RELATIONS, OTHER_PERSON, PARTING_HOPE } from '../content/together.js';
import * as P from '../shared-path.js';
import * as Live from '../live.js';
import { PAL, rosette, lantern, letter, starTile } from '../art.js';
import { guide, spoken, sparks, clouds } from '../guide.js';
import { sfx } from '../sound.js';
import { privateBadge } from './lesson.js';
import { photoAskCard, chatPhoto } from './photos.js';
import { helpSheet } from './help.js';

const palVars = (color) => { const p = PAL[color]; return { '--c': p.c, '--soft': p.soft, '--deep': p.deep }; };
let justLit = null; // section id revealed a moment ago, for the one-time animation
let lastSeen = ''; // "<person>:<stage>" of the last shared-path render, to bring a new step into view

// Who stands behind this conversation: two walis, one, or (both having declared) none.
const alone = (st) => st.waliStatus === 'none';
const basis = (p, st) => (alone(st) && st.peerWali === 'none' ? 'Neither of you has a wali here.'
  : alone(st) ? `${p.handle}’s wali approved. You are proceeding without one.`
  : st.peerWali === 'none' ? `${S.wali.name} approved. ${p.handle} has no wali here.`
  : 'Both walis approved.');
// What stepping back means, in words that fit the person: a real one is told kindly, a sample is not.
const stepNote = (p) => (p.live ? 'They will be told, simply and kindly, that this has come to rest. Nobody is rated.'
  : 'This is a fictional introduction; no one will be notified. In the real service they would be told simply and kindly.');
// "Check now": ask the server where this path stands.
async function checkNow(p) {
  try { const changed = await Live.syncPath(p.id, { force: true }); refresh(); if (!changed) toast('Nothing new yet'); }
  catch (e) { toast(e.message || 'Could not reach the server.'); }
}
const demo = (summary, ...buttons) => h('details', { class: 'demo-reply' },
  h('summary', {}, summary),
  h('p', { class: 'small muted' }, 'No other person is connected. Choose a sample response to see the other outcome.'),
  h('div', { class: 'stack' }, buttons));

// ───────────── side-by-side preference under each revealed light ─────────────
function sideBySide(section, person) {
  const mine = S.answers[section.pref], theirs = person.prefs[section.pref] ?? person[section.pref];
  if (person.live && (section.pref === 'topics' ? !(person.topics || []).length : theirs == null)) return null; // they did not share it
  const scale = typeof theirs === 'number';
  let body;
  if (section.pref === 'topics') {
    const both = (mine || []).filter((t) => person.topics.includes(t));
    body = h('div', { class: 'sbs-chips' }, person.topics.map((t) => h('span', { class: 'tag' + (both.includes(t) ? ' both' : '') }, optionLabel('topics', t))));
  } else if (scale) {
    body = h('div', { class: 'sbs-scale' },
      h('span', { class: 'sbs-track' },
        mine != null && h('i', { class: 'me', style: { left: mine + '%' } }, 'You'),
        h('i', { class: 'them', style: { left: theirs + '%' } }, 'Them')),
      h('span', { class: 'sbs-poles' }, h('small', {}, 'quiet time first'), h('small', {}, 'talk right away')));
  } else {
    const hidden = section.pref === 'practice' && S.share.practice !== true;
    body = h('div', { class: 'sbs-pair' },
      h('span', {}, h('small', {}, 'You'), h('b', {}, mine == null ? 'Not answered yet' : hidden ? 'Kept private' : optionLabel(section.pref, mine))),
      h('span', {}, h('small', {}, 'Them'), h('b', {}, optionLabel(section.pref, theirs))));
  }
  return h('div', { class: 'sbs' },
    h('em', {}, section.prefTitle + (section.pref === 'topics' ? ': shared ones are marked' : ', side by side')),
    body);
}

// ───────────── writing an answer ─────────────
function writeAnswer(p, section, light) {
  const seed = reflectionByKey(section.seed);
  const earlier = P.path(p.id).legacy?.[section.id]?.text;
  const ta = h('textarea', { rows: 6, placeholder: 'Write for one reader. A few honest lines are enough.' });
  if (earlier) ta.value = earlier;
  const commit = h('button', { class: 'btn btn-primary', disabled: !ta.value.trim() }, 'Seal my answer');
  const fill = (text, msg) => { ta.value = text; commit.disabled = !ta.value.trim(); toast(msg); };
  ta.addEventListener('input', () => { commit.disabled = !ta.value.trim(); });
  sheet((close) => {
    commit.onclick = async () => {
      if (p.live) {
        commit.disabled = true; commit.textContent = 'Sealing…';
        try { await Live.seal(p, section.id, ta.value); }
        catch (e) { commit.disabled = !ta.value.trim(); commit.textContent = 'Seal my answer'; return toast(e.message || 'That did not work. Try again.', 4500); }
        close();
        if (P.path(p.id).peerAnswers?.[section.id]) justLit = section.id;
        haptic('success'); sfx.light(); refresh();
        return;
      }
      if (!P.commitAnswer(p.id, section.id, ta.value)) return;
      close();
      justLit = section.id;
      haptic('success');
      sfx.light();
      refresh();
    };
    return h('div', { class: 'sheet-body', style: palVars(light.color) },
      h('p', { class: 'rf-prompt' }, section.q),
      h('div', { class: 'sheet-links' },
        seed && h('button', { class: 'btn-link', onclick: () => fill(entryText(seed), 'Copied from your journal. Edit before you seal it.') }, 'Start from my private reflection'),
        h('button', { class: 'btn-link', onclick: () => fill(section.sample, 'Sample text added. Make it yours.') }, 'Prototype: use a sample answer')),
      ta,
      h('p', { class: 'hint' }, `Once sealed, it cannot be changed, and neither of you sees the other’s until both are in. ${!p.live || P.path(p.id).peerSealed?.[section.id] ? `${p.handle} has already sealed theirs.` : `${p.handle} has not written theirs yet. It opens beside yours when they do.`} Leave out names.`),
      commit);
  }, { title: `${light.name}: your answer` });
}

// ───────────── the seven lights, together ─────────────
function lightsList(p) {
  const st = P.path(p.id), next = P.nextSection(p.id), real = !!p.live;
  return h('div', { class: 'tg-list' }, SECTIONS.map((section, n) => {
    const light = lightById(section.id);
    const mine = st.answers[section.id];
    const theirs = real ? st.peerAnswers?.[section.id]?.text : p.answers[section.id];
    const theirsSealed = real ? !!st.peerSealed?.[section.id] : true;
    const state = mine && theirs ? 'lit' : mine ? 'sealed' : next?.id === section.id ? 'now' : 'far';
    const head = [
      h('span', { class: 'tg-lan', html: lantern(light.color, !!mine) }),
      h('span', { class: 'tg-name' }, h('em', {}, light.gloss), h('b', {}, light.name)),
    ];
    if (state === 'far') return h('div', { class: 'tg-row far', style: palVars(light.color) }, h('div', { class: 'tg-head' }, head, h('span', { class: 'tg-lock', html: icon('lock', 15) })));
    if (state === 'now') return h('div', { class: 'tg-row now', style: palVars(light.color) },
      h('div', { class: 'tg-head' }, head),
      h('p', { class: 'tg-q' }, section.q),
      h('div', { class: 'tg-sealed' },
        h('span', { class: theirsSealed ? '' : 'dim', html: letter(light.color, theirsSealed) }, h('small', {}, theirsSealed ? `${p.handle} has written and sealed theirs` : `${p.handle} has not written theirs yet`)),
        h('span', { class: 'dim', html: letter('peri', false) }, h('small', {}, 'Yours is not written yet'))),
      h('button', { class: 'btn btn-primary', onclick: () => writeAnswer(p, section, light) }, 'Write my answer'));
    if (state === 'sealed') return h('div', { class: 'tg-row sealed', style: palVars(light.color) },
      h('div', { class: 'tg-head' }, head),
      h('p', { class: 'tg-q' }, section.q),
      h('div', { class: 'tg-sealed' },
        h('span', { html: letter(light.color, true) }, h('small', {}, 'Yours is sealed')),
        h('span', { class: 'dim', html: letter('peri', false) }, h('small', {}, `Waiting for ${p.handle} to seal theirs`))),
      h('details', { class: 'quiet-details' }, h('summary', {}, 'What I wrote'), h('p', { class: 'prose-s' }, mine.text)),
      h('p', { class: 'muted small' }, 'Theirs opens beside yours the moment they seal it. They cannot read yours before then, either.'));
    const fresh = justLit === section.id;
    const openNow = fresh || (!next && n === SECTIONS.length - 1 && P.stageOf(p.id) === 'further');
    return h('details', { class: 'tg-row lit' + (fresh ? ' just' : ''), style: palVars(light.color), open: fresh || openNow },
      h('summary', { class: 'tg-head' }, head, h('span', { class: 'tg-chev', html: icon('next', 17) })),
      fresh && sparks(12),
      h('p', { class: 'tg-q' }, section.q),
      h('div', { class: 'rv-pair' },
        h('div', { class: 'rv-ans mine' }, h('span', { class: 'rv-who', html: rosette(S.profile.handle) }, h('b', {}, 'You')), h('p', {}, mine.text)),
        h('div', { class: 'rv-ans theirs' }, h('span', { class: 'rv-who', html: rosette(p.handle) }, h('b', {}, p.handle)), h('p', {}, theirs),
          real && !st.closed && h('button', { class: 'btn-link rp-link', onclick: () => reportAnswerSheet(p, section, light) }, 'Report this answer'))),
      sideBySide(section, p),
      guide(section.tip),
      h('p', { class: 'muted small' }, `Both sealed before either was shown. ${fmtDate(mine.at)}.`));
  }));
}

// ───────────── what happens next, by stage ─────────────
function waliInputs() {
  const w = S.wali || {};
  const rel = h('select', { 'aria-label': 'Relationship' }, WALI_RELATIONS[S.profile.gender === 'man' ? 'man' : 'woman'].map((r) => h('option', { value: r }, r)));
  if (w.relation) rel.value = w.relation;
  const name = h('input', { type: 'text', placeholder: 'What you call them', maxlength: 60, 'aria-label': 'Wali’s name' });
  name.value = w.name || '';
  const contact = h('input', { type: 'tel', placeholder: 'Mobile number', maxlength: 40, inputmode: 'tel', 'aria-label': 'Wali’s mobile number' });
  contact.value = w.contact || '';
  return {
    read: () => ({ name: name.value, relation: rel.value, contact: contact.value }),
    nodes: [
      h('label', {}, h('span', {}, 'Who is your wali here?'), rel),
      h('label', {}, h('span', {}, 'Their name'), name),
      h('label', {}, h('span', {}, 'Their mobile number'), contact),
      h('p', { class: 'hint', html: icon('lock', 14) + '<span>Prototype: use a made-up number. Nothing is sent to anyone, and it is kept unencrypted on this device.</span>' }),
    ],
  };
}
const WALI_INVALID = 'Add their name and a phone number with at least seven digits.';

function waliForm(p) {
  const f = waliInputs();
  const send = h('button', { class: 'btn btn-primary' }, Srv.signedIn() ? 'Create the invitation' : 'Ask my wali to approve');
  send.onclick = () => {
    const v = f.read(); if (Srv.signedIn()) v.contact = P.BY_CODE;
    if (!P.setWali(v)) return toast(Srv.signedIn() ? 'Add the name you call them.' : WALI_INVALID);
    P.inviteWali(p.id);
    haptic('success'); sfx.good();
    refresh();
  };
  return h('div', { class: 'wali-form' },
    Srv.signedIn() ? [f.nodes[0], f.nodes[1], h('p', { class: 'hint', html: icon('lock', 14) + '<span>No phone number is needed. You will get a code to pass to them yourself.</span>' })] : f.nodes,
    send,
    h('button', { class: 'btn-link', onclick: () => noWaliSheet(p.id) }, 'I cannot involve a wali'));
}

// The one exception to "a wali is required": a reason, three pledges, and the other side is told.
export function noWaliSheet(id) {
  const prev = S.noWali || {};
  const cat = h('select', { 'aria-label': 'Your situation' }, Object.entries(P.NO_WALI_REASONS).map(([k, v]) => h('option', { value: k }, v)));
  if (prev.category) cat.value = prev.category;
  const why = h('textarea', { rows: 3, maxlength: 500, placeholder: 'In a few honest sentences', 'aria-label': 'Your reason' });
  why.value = prev.reason || '';
  const ticks = P.NO_WALI_PLEDGES.map((text) => { const box = h('input', { type: 'checkbox' }); return { box, row: h('label', { class: 'pledge' }, box, h('span', {}, text)) }; });
  sheet((close) => h('div', { class: 'sheet-body' },
    guide('This is a serious step. Another person will trust you because of what you promise here.'),
    h('p', { class: 'muted' }, 'A wali is part of this path for everyone. If you truly cannot have one, or your family would stop every match, you may go on alone. But then the responsibility is yours.'),
    h('div', { class: 'wali-form' },
      h('label', {}, h('span', {}, 'Your situation'), cat),
      h('label', {}, h('span', {}, 'Your reason'), why),
      h('p', { class: 'hint', html: icon('lock', 14) + '<span>Read only by you and the service’s admin. The other person and their wali are told that you have no wali here, never why.</span>' }),
      h('p', { class: 'pledge-h' }, 'I give my word that:'),
      ticks.map((t) => t.row),
      h('button', { class: 'btn btn-primary', onclick: async () => {
        if (!P.declareNoWali({ category: cat.value, reason: why.value, pledges: ticks.map((t) => t.box.checked) })) return toast('Write your reason in a sentence or two, and give all three pledges.');
        if (id) {
          const who = personById(id);
          if (who?.live) { try { await Live.proceedWithoutWali(who); } catch (e) { return toast(e.message || 'That did not work. Try again.', 4500); } }
          else P.proceedWithoutWali(id);
        }
        close(); haptic('success'); sfx.gentle(); toast('Saved. Please keep your word.'); refresh();
      } }, 'I take this responsibility'),
      S.noWali && h('button', { class: 'btn btn-quiet', onclick: async () => {
        if (!(await confirmSheet({ title: 'Take this declaration back?', body: 'Your reason is deleted from this device. Any conversation that rested on it closes until a wali approves.', yes: 'Take it back', no: 'Keep it', danger: true }))) return;
        P.withdrawNoWali(); Live.takeBackNoWali().catch(() => {}); close(); toast('Declaration withdrawn'); refresh();
      } }, 'Take this declaration back'))), { title: 'Proceeding without a wali' });
}

// Me -> My wali: see, change or remove the saved contact.
export function waliSheet() {
  const f = waliInputs();
  sheet((close) => h('div', { class: 'sheet-body' },
    h('p', { class: 'muted' }, 'The elder you have asked to approve your conversations. Changing or removing them closes any open conversation until the new wali approves.'),
    h('div', { class: 'wali-form' },
      f.nodes,
      h('button', { class: 'btn btn-primary', onclick: () => {
        if (!P.setWali(f.read())) return toast(WALI_INVALID);
        close(); toast('Saved'); refresh();
      } }, 'Save'),
      S.wali && h('button', { class: 'btn btn-quiet', onclick: async () => {
        if (!(await confirmSheet({ title: 'Remove this contact?', body: 'Their name and number are deleted from this device. Conversations they approved close until you name a wali again.', yes: 'Remove', no: 'Keep', danger: true }))) return;
        P.forgetWali(); S.waliLink = null; save(); if (Srv.signedIn()) Srv.removeInvite().catch(() => {}); // the old code stops working
        close(); toast('Wali removed'); refresh();
      } }, 'Remove this contact'))), { title: 'My wali' });
}

// The real route to a wali (0.6): make sure the invitation exists; once the wali has accepted it, send this
// conversation's request; then bring their answer (or a later withdrawal) into the shared path.
async function syncWali(p) {
  if (!Srv.signedIn()) return;
  const link = await Srv.createInvite(S.wali?.relation);
  S.waliLink = { id: link.id, code: link.code, status: link.status, wali_id: link.wali_id };
  if (link.status === 'accepted') {
    const req = await Srv.askApproval(link, p.pathId || p.id, OTHER_PERSON), now = P.path(p.id).waliStatus;
    if (req.status !== 'pending' && req.status !== now) P.waliRespond(p.id, req.status);
  }
  save();
}

function stageCard(p, later) {
  const id = p.id, st = P.path(id), stage = P.stageOf(id);
  const card = (cls, ...kids) => h('div', { class: 'mu-card stage sg-' + cls, id: 'stage' }, kids);
  const man = S.profile.gender === 'man';
  const end = async (title, body) => {
    if (!(await confirmSheet({ title, body, yes: 'Step back respectfully', no: 'Stay' }))) return;
    if (p.live) { try { await Live.stepBack(p); } catch (e) { return toast(e.message || 'That did not work. Try again.', 4500); } }
    P.endIntroduction(id);
    sfx.gentle();
    toast('You have stepped back');
    back('#explore');
  };

  if (stage === 'lights') return null;

  if (stage === 'further') return card('ask',
    h('h2', {}, 'Seven lights, walked together'),
    guide(GUIDE.further),
    h('p', { class: 'stage-q' }, `Would you like to take this further with ${p.handle}?`),
    h('button', { class: 'btn btn-primary btn-big', onclick: async (e) => {
      if (p.live) {
        const b = e.currentTarget; b.disabled = true;
        try { await Live.sayFurther(p); } catch (err) { b.disabled = false; return toast(err.message || 'That did not work. Try again.', 4500); }
        haptic('success'); sfx.good(); refresh(); return;
      }
      P.chooseFurther(id); haptic('success'); sfx.good(); refresh();
    } }, 'Yes, I would like to'),
    h('p', { class: 'stage-private', html: icon('lock', 14) + '<span>Your answer is private. They learn it only if theirs is also yes.</span>' }),
    h('button', { class: 'btn btn-quiet', onclick: () => toast('Take all the time you need. Nothing changes until you choose.') }, 'I need more time'),
    h('button', { class: 'btn-link', onclick: () => end('Step back from this introduction?', stepNote(p)) }, 'No, and I thank them'));

  if (stage === 'wait-lights') return card('wait',
    h('h2', {}, 'All seven are written'),
    h('div', { class: 'waiting' }, h('i'), h('i'), h('i')),
    h('p', { class: 'muted' }, `Waiting for ${p.handle} to write the rest. Each light opens beside yours the moment they seal theirs.`),
    guide('Waiting is part of it. Someone writing honestly takes longer than someone writing quickly.'),
    h('button', { class: 'btn btn-quiet', onclick: () => checkNow(p) }, 'Check now'));

  if (stage === 'wait-further') {
    if (S.demo.auto && !p.live) later(() => { if (P.simulatePeerFurther(id, true)) { sfx.receive(); toast(`${p.handle} would like to continue too`); refresh(); } }, 2800);
    return card('wait',
      h('h2', {}, 'You said yes'),
      h('div', { class: 'waiting' }, h('i'), h('i'), h('i')),
      h('p', { class: 'muted' }, p.live ? `Waiting to hear from ${p.handle}. They are not told your answer unless theirs is also yes.` : `Waiting to hear from ${p.handle}.` + (S.demo.auto ? ' A sample answer arrives in a moment.' : ' Nothing happens by itself: use the control below.')),
      guide(GUIDE.waitFurther),
      p.live ? h('button', { class: 'btn btn-quiet', onclick: () => checkNow(p) }, 'Check now')
        : demo('Prototype: simulate their answer', h('button', { class: 'btn btn-quiet', onclick: () => { P.simulatePeerFurther(id, true); sfx.receive(); refresh(); } }, 'Simulate “yes”'), h('button', { class: 'btn btn-quiet', onclick: () => { P.simulatePeerFurther(id, false); refresh(); } }, 'Simulate “not for me”')));
  }

  if (stage === 'wali') return card('wali',
    h('h2', {}, 'Bring your wali in'),
    guide(GUIDE.wali),
    h('p', { class: 'prose-s' }, `You both said yes. From here your families walk with you: the conversation with ${p.handle} opens only once both walis approve.`),
    man && h('p', { class: 'muted small' }, 'For a man this is the elder who will speak for your family: often a father, mother or elder brother.'),
    S.noWali && h('button', { class: 'btn btn-quiet', onclick: async () => {
      if (p.live) { try { await Live.proceedWithoutWali(p); } catch (e) { return toast(e.message || 'That did not work. Try again.', 4500); } refresh(); return; }
      P.proceedWithoutWali(id); refresh();
    } }, 'Proceed without a wali, as I declared'),
    waliForm(p));

  if (stage === 'wali-pending') {
    const link = S.waliLink, live = Srv.signedIn();
    const check = async (quiet) => {
      try { await syncWali(p); if (p.live) await Live.syncPath(id, { force: true }); if (!quiet) toast(P.path(id).waliStatus === 'approved' ? `${S.wali.name} approved` : S.waliLink?.status === 'accepted' ? 'No answer yet' : 'Not accepted yet'); refresh(); }
      catch (e) { if (!quiet) toast(e.message || 'Could not reach the server.'); }
    };
    if (live && !link) later(() => check(true), 60);
    const words = link && `Assalamu alaikum. I would like you to be my wali on Sukoon. Install the app, choose “I am a wali”, and enter this code: ${link.code}`;
    return card('wait',
      h('h2', {}, link?.status === 'accepted' ? `${S.wali.name} has joined` : `Invite ${S.wali.name}`),
      !live && h('p', { class: 'muted' }, 'You have no account on the server yet (Settings › Account and lock), so this step can only be played on this phone.'),
      live && !link && h('p', { class: 'muted' }, 'Creating your invitation…'),
      live && link?.status === 'invited' && [
        h('p', { class: 'prose-s' }, `Ask ${S.wali.name} to install Sukoon, choose “I am a wali”, and enter this code. It works once.`),
        h('div', { class: 'key-id' }, h('small', {}, 'Invitation code'), h('b', { class: 'invite-code' }, link.code)),
        h('a', { class: 'btn btn-primary', href: 'https://wa.me/?text=' + encodeURIComponent(words), target: '_blank', rel: 'noopener' }, 'Send on WhatsApp'),
        h('button', { class: 'btn btn-quiet', onclick: async () => { try { await navigator.clipboard.writeText(link.code); toast('Code copied'); } catch { toast('Copy it by hand: ' + link.code); } } }, 'Copy the code')],
      live && link?.status === 'accepted' && h('p', { class: 'prose-s' }, `Your request to talk with ${p.handle} is on ${S.wali.name}’s phone, waiting for their answer.`),
      h('div', { class: 'waiting' }, h('i'), h('i'), h('i')),
      live && h('button', { class: 'btn btn-quiet', onclick: () => check(false) }, 'Check now'),
      guide(GUIDE.waliWaiting),
      !p.live && demo('Prototype: play the wali on this phone', h('button', { class: 'btn btn-quiet', onclick: () => go('#wali-' + id) }, 'Prototype: open the wali’s screen')));
  }

  if (stage === 'wali-declined') return card('wait',
    h('h2', {}, st.chat.length ? `${S.wali.name} has closed the conversation` : `${S.wali.name} has not approved`),
    guide('This does not have to be the end. Talk at home. Ask what worries them, and listen before you answer.'),
    h('button', { class: 'btn btn-primary', onclick: async () => {
      if (p.live) { try { await Live.askAgain(p); } catch (e) { return toast(e.message || 'That did not work. Try again.', 4500); } refresh(); return; }
      P.inviteWali(id); refresh();
    } }, 'Ask again'),
    h('button', { class: 'btn-link', onclick: () => end('Step back from this introduction?', stepNote(p)) }, 'Step back instead'));

  if (stage === 'peer-wali') {
    if (S.demo.auto && !p.live) later(() => { if (P.simulatePeerWali(id, 'approved')) { sfx.light(); haptic('success'); toast(`${p.handle}’s wali has approved`); refresh(); } }, 3200);
    return card('wait',
      h('h2', {}, alone(st) ? 'You are going on without a wali' : `${S.wali.name} approved`),
      alone(st) && h('p', { class: 'prose-s' }, `${p.handle} and their wali have been told that you have no wali here. They have not been told why.`),
      h('div', { class: 'waiting' }, h('i'), h('i'), h('i')),
      h('p', { class: 'muted' }, p.live ? `Waiting for ${p.handle}’s wali to answer.` : `Waiting for ${p.handle}’s wali.` + (S.demo.auto ? ' A sample approval arrives in a moment.' : ' Nothing happens by itself: use the control below.')),
      guide(GUIDE.waliWaiting),
      p.live ? h('button', { class: 'btn btn-quiet', onclick: () => checkNow(p) }, 'Check now') : demo('Prototype: simulate their wali', h('button', { class: 'btn btn-quiet', onclick: () => { P.simulatePeerWali(id, 'approved'); sfx.light(); refresh(); } }, 'Simulate their wali approving'), h('button', { class: 'btn btn-quiet', onclick: () => { P.simulatePeerWali(id, 'declined'); refresh(); } }, 'Simulate their wali declining'),
        h('button', { class: 'btn btn-quiet', onclick: () => { P.simulatePeerWali(id, 'none'); refresh(); } }, 'Simulate: they have no wali')));
  }

  // The other person declared they cannot involve a wali. I am told before anything opens, and it is my choice.
  if (stage === 'peer-nowali') return card('ask',
    h('h2', {}, 'Before you talk'),
    guide('You are owed this before a single message. Take it to your own wali, and to prayer, before you answer.'),
    h('p', { class: 'stage-q' }, `${p.handle} is proceeding without a wali.`),
    h('p', { class: 'prose-s' }, 'They have told Sukoon their reason, and the reason is private. They have given their word that they are free to marry, and that if their family objects, they will face it themselves.'),
    h('button', { class: 'btn btn-primary btn-big', onclick: () => { P.acknowledgePeerNoWali(id); haptic('success'); sfx.good(); refresh(); } }, 'I understand. Continue'),
    h('button', { class: 'btn-link', onclick: () => end('Step back from this introduction?', stepNote(p)) }, 'This is not for me'));

  // A real path, both sides settled, but the server has not opened the way yet.
  if (stage === 'chat-soon') return card('open',
    h('h2', {}, 'You are both ready'),
    h('p', { class: 'muted' }, `${basis(p, st)} The conversation opens here as soon as the server confirms both sides.`),
    guide('Nothing here is lost while you wait. Your answers, and theirs, stay exactly as they are.'),
    h('button', { class: 'btn btn-quiet', onclick: () => checkNow(p) }, 'Check now'));

  // A real conversation may open. Opening it is a step with weight: both leave Explore until it ends.
  if (stage === 'chat-ready') return card('open',
    h('h2', {}, 'You are both ready'),
    h('p', { class: 'muted' }, basis(p, st)),
    guide('Once it is open, you both step out of Explore and any other introductions wait, until this conversation ends.'),
    h('button', { class: 'btn btn-primary', onclick: async (e) => {
      if (!(await confirmSheet({ title: 'Open the conversation?', body: `While it is open, you and ${p.handle} are out of Explore, and your other introductions pause. Either of you can end it at any time. A wali cannot read it.`, yes: 'Open the conversation', no: 'Not yet' }))) return;
      const b = e.target; b.disabled = true;
      try { await Live.startChat(p); } catch (err) { b.disabled = false; return toast(err.message || 'That did not work. Try again.', 4500); }
      haptic('success'); sfx.light(); go('#chat-' + id);
    } }, 'Open the conversation'));

  if (stage === 'chat-paused') return card('wait',
    h('h2', {}, 'Paused for now'),
    h('p', { class: 'muted' }, 'One of you is in another conversation. This introduction waits, exactly as it is, until that one ends.'),
    guide('Giving one conversation your whole attention is a kindness to everyone involved.'),
    h('button', { class: 'btn btn-quiet', onclick: () => checkNow(p) }, 'Check now'));

  if (stage === 'live-chat') return card('open',
    h('h2', {}, 'The conversation is open'),
    h('p', { class: 'muted' }, `${basis(p, st)} You have marked ${P.liveTalkedCount(id)} of 7 lights as talked through.`),
    h('div', { class: 'tg-dots' }, SECTIONS.map((s) => h('i', { class: P.liveTalked(id, s.id) ? 'on' : '', style: { '--c': PAL[lightById(s.id).color].c } }))),
    h('button', { class: 'btn btn-primary', onclick: () => go('#chat-' + id) }, 'Open the conversation'));

  if (stage === 'chat') return card('open',
    h('h2', {}, 'The conversation is open'),
    h('p', { class: 'muted' }, `${basis(p, st)} ${P.talkedCount(id)} of 7 lights talked through so far.`),
    h('div', { class: 'tg-dots' }, SECTIONS.map((s) => h('i', { class: st.talked[s.id] ? 'on' : '', style: { '--c': PAL[lightById(s.id).color].c } }))),
    h('button', { class: 'btn btn-primary', onclick: () => go('#chat-' + id) }, 'Open the conversation'),
    h('button', { class: 'btn-link', onclick: () => go('#wali-' + id) }, 'Prototype: open the wali’s screen'));

  if (stage === 'decision') return card('ask',
    h('h2', {}, 'All seven lights, talked through'),
    guide(GUIDE.decision),
    h('button', { class: 'btn btn-primary btn-big', onclick: () => go('#decide-' + id) }, 'I am ready for the question'),
    h('button', { class: 'btn btn-quiet', onclick: () => go('#chat-' + id) }, 'Keep talking'));

  if (stage === 'wait-decision') {
    if (S.demo.auto) later(() => { if (P.simulatePeerDecision(id, true)) { sfx.light(); haptic('success'); refresh(); } }, 3400);
    return card('wait',
      h('h2', {}, 'You said yes'),
      h('div', { class: 'waiting' }, h('i'), h('i'), h('i')),
      h('p', { class: 'muted' }, `Waiting to hear from ${p.handle}. They are not told your answer unless theirs is also yes.`),
      guide(GUIDE.waitDecision),
      demo('Prototype: simulate their answer', h('button', { class: 'btn btn-quiet', onclick: () => { P.simulatePeerDecision(id, true); sfx.light(); refresh(); } }, 'Simulate “yes”'), h('button', { class: 'btn btn-quiet', onclick: () => { P.simulatePeerDecision(id, false); refresh(); } }, 'Simulate “not for me”')));
  }

  if (stage === 'families') return card('families',
    h('div', { class: 'fam-art' }, h('span', { html: lantern('rose', true) }), h('span', { html: lantern('lilac', true) }), sparks(16)),
    h('em', {}, 'Alhamdulillah'),
    h('h2', {}, 'Both of you said yes'),
    h('p', { class: 'prose-s' }, alone(st) && st.peerWali === 'none' ? 'Neither of you has a wali here, so the next step is yours to take together, with people you trust beside you.' : alone(st) ? `${p.handle}’s wali has been told. From here you meet their family, and answer their questions yourself.` : st.peerWali === 'none' ? `${S.wali.name} has been told. ${p.handle} has no wali here, so your family will speak with them directly.` : 'Your walis have been told. From here the families meet, ask their own questions, and decide the rest together.'),
    h('div', { class: 'fam-walis' },
      h('div', {}, h('small', {}, 'Your wali'), h('b', {}, alone(st) ? 'None' : S.wali.name), h('span', {}, alone(st) ? 'You declared this' : `${S.wali.relation}, ${S.wali.contact}`)),
      h('div', {}, h('small', {}, `${p.handle}’s wali`), h('b', {}, st.peerWali === 'none' ? 'None' : 'Contact shared'), h('span', {}, st.peerWali === 'none' ? 'They declared this' : alone(st) ? 'with you' : `with ${S.wali.name} only`))),
    guide(GUIDE.families),
    h('ul', { class: 'plain fam-next' },
      h('li', {}, h('b', {}, 'Let the elders speak first.'), ' Your part now is honesty when asked, and patience.'),
      h('li', {}, h('b', {}, 'Keep asking.'), ' Mahr, where you will live and what each family expects are still open questions.'),
      h('li', {}, h('b', {}, 'Seek counsel.'), ' A scholar or counsellor you both trust can help before the nikah.')),
    h('p', { class: 'fineprint' }, 'Fictional introduction. No one has been contacted.'));

  // closed by the other side, or by their wali
  return card('closed',
    h('h2', {}, 'This introduction has come to rest'),
    guide(GUIDE.ended),
    p.live && st.conv?.state === 'ended' && !st.conv?.endedByMe ? endedBanner(p, st.conv, st.parting, true)
      : h('p', { class: 'muted' }, p.live && st.conv?.state === 'ended' ? 'The conversation has ended. Nobody is rated here.'
        : st.peerWali === 'declined' ? 'Their wali did not approve. Nobody is rated here, and your path goes on.' : `${p.handle} has stepped back. Nobody is rated here, and your path goes on.`),
    !(p.live && st.conv?.state === 'ended' && !st.conv?.endedByMe) && h('ul', { class: 'parting-hope' }, PARTING_HOPE.slice(0, 2).map((t) => h('li', {}, t))),
    h('button', { class: 'btn btn-primary', onclick: () => { P.endIntroduction(id); back('#explore'); } }, 'Return to Explore'));
}

export function Mutual({ id }) {
  const p = personById(id);
  if (!p || !P.isMutual(id)) { go('#explore', true); return h('section', { class: 'screen' }); }
  const timers = [];
  const later = (fn, ms) => timers.push(setTimeout(fn, ms));
  const stage = P.stageOf(id), lit = P.litIds(id).length, fresh = !!justLit;
  const card = stageCard(p, later);
  // The one photo question, once the seven lights are lit (0.13.1, D-103)
  const photo = p.live && p.pathId && P.allLit(id) && stage !== 'closed'
    && photoAskCard(p, { chatOpen: P.liveChatOpen(id), asked: !!P.path(id).photoAsked, onAsked: () => P.markPhotoAsked(id) });
  const lightsBlock = h('div', { class: 'block' },
    h('h2', { class: 'block-h' }, 'Seven lights, together'),
    h('p', { class: 'muted small' }, lit < 7 ? 'One question under each light. You each write, and the two answers open together.' : 'All seven are lit. Open any of them to read again.'),
    lightsList(p));

  const el = h('section', { class: 'screen mutual' },
    h('header', { class: 'top top-bar' },
      h('button', { class: 'icon-btn', 'aria-label': 'Back', onclick: () => back('#explore'), html: icon('back') }),
      h('span', { class: 'top-title' }, 'Shared path'),
      safetyButton(p)),
    h('div', { class: 'scroll' },
      h('div', { class: 'mu-hero' },
        h('div', { class: 'mu-pair' + (stage === 'families' ? ' joined' : ''), html: rosette(S.profile.handle) + '<i></i>' + rosette(p.handle) }),
        h('h1', {}, `You and ${p.handle}`),
        genderMark(p.g),
        h('p', { class: 'muted' }, P.stageLabel(id)),
        h('div', { class: 'tg-dots big' }, SECTIONS.map((s) => h('i', { class: P.litIds(id).includes(s.id) ? 'on' : '', style: { '--c': PAL[lightById(s.id).color].c } })))),
      stage === 'lights' && P.mySealedCount(id) === 0 && guide(GUIDE.start),
      stage === 'lights' || fresh ? [lightsBlock, card, photo] : [card, photo, lightsBlock],
      stage !== 'families' && stage !== 'closed' && h('div', { class: 'mu-exit' },
        h('p', { class: 'muted small' }, 'Deciding this is not right, kindly and early, is a good outcome.'),
        h('button', { class: 'btn btn-quiet', onclick: async () => {
          const ok = await confirmSheet({ title: 'Step back from this introduction?', body: p.live ? `${stepNote(p)} What they were shown stays with them; your own copy is removed from this phone.` : 'This is a fictional introduction; no one will be notified. Your answers, messages and reveal permissions for this prospect will be deleted from this device.', yes: 'Step back respectfully', no: 'Stay' });
          if (!ok) return;
          if (p.live) { try { await Live.stepBack(p); } catch (e) { return toast(e.message || 'That did not work. Try again.', 4500); } }
          P.endIntroduction(id);
          toast('You have stepped back');
          back('#explore');
        } }, 'Step back respectfully'))));

  el.onShown = () => {
    const target = fresh ? el.querySelector('.tg-row.just') : stage === 'lights' && lit > 0 ? el.querySelector('.tg-row.now') : null;
    if (target) target.scrollIntoView({ block: 'start' });
  };
  el.onHide = () => timers.forEach(clearTimeout);
  if (p.live) {
    // A real person answers in their own time. Ask the server soon after opening, then every twenty seconds while this
    // screen stays open; anything new is shown at once. (A new screen is drawn each time something changes.)
    let dead = false, timer = null;
    const tick = async () => {
      if (dead) return;
      let changed = false;
      try {
        if (stage === 'wali-pending') await syncWali(p).catch(() => {});
        changed = await Live.syncPath(id, { force: true });
      } catch { /* offline: try again next time */ }
      if (dead) return;
      if (changed) { sfx.receive(); refresh(); } else timer = setTimeout(tick, 20000);
    };
    timer = setTimeout(tick, 400);
    const hide = el.onHide;
    el.onHide = () => { dead = true; clearTimeout(timer); hide(); };
  }
  const seen = id + ':' + stage, moved = lastSeen.startsWith(id + ':') && lastSeen !== seen;
  lastSeen = seen;
  if (justLit) setTimeout(() => { el.querySelector('.tg-row.just')?.scrollIntoView({ block: 'start', behavior: 'smooth' }); justLit = null; }, 60);
  else if (moved) setTimeout(() => el.querySelector('.scroll')?.scrollTo({ top: 0, behavior: 'smooth' }), 60);
  return el;
}

// ───────────── the wali's own screen ─────────────
export function Wali({ id }) {
  const p = personById(id);
  const st = p && P.path(id);
  if (!p || p.live || !P.isMutual(id) || !S.wali || !st.waliStatus || st.waliStatus === 'none') { go('#mutual-' + id, true); return h('section', { class: 'screen' }); }
  const ward = S.profile.handle, child = S.profile.gender === 'man' ? 'son' : 'daughter';
  const answer = (response, msg, sound) => { P.waliRespond(id, response); haptic('success'); sound(); toast(msg); back('#mutual-' + id); };
  if (st.waliStatus === 'approved') return h('section', { class: 'screen wali' },
    clouds(),
    h('header', { class: 'top top-bar' },
      h('button', { class: 'icon-btn', 'aria-label': 'Back', onclick: () => back('#mutual-' + id), html: icon('back') }),
      h('span', { class: 'top-title' }, 'Sukoon for families')),
    h('div', { class: 'scroll' },
      h('p', { class: 'note-card', html: icon('info', 17) + `<span>Prototype. This is what <b>${S.wali.name}</b> would see on their own phone. Here you play their part.</span>` }),
      h('div', { class: 'wa-hero' },
        h('span', { class: 'wa-seal', html: lantern('honey', true) }),
        h('em', {}, `Assalamu alaikum, ${S.wali.name}`),
        h('h1', {}, `You approved ${ward}’s conversation with ${p.handle}.`)),
      h('p', { class: 'prose-s' }, P.familiesInformed(id)
        ? `Both of them have said they wish to move toward marriage. This is the moment for the families to meet.`
        : `They are talking through seven subjects. You will be told if both of them wish to move toward marriage.`),
      (() => {
        const t = P.sharedTranscript(id);
        return t
          ? h('details', { class: 'mu-card wa-transcript' },
            h('summary', {}, `${ward} sent you their conversation`),
            h('p', { class: 'small muted' }, `${t.messages.length} messages, as it stood on ${new Date(t.at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}. Anything written later is not here unless ${ward} sends it again.`),
            t.messages.map((m) => h('p', { class: 'wa-line' }, h('b', {}, (m.from === 'me' ? ward : p.handle) + ': '), m.text)))
          : h('p', { class: 'prose-s' }, `Be patient with ${ward} while they get to know each other. Ask gently how it is going, and keep them in your dua.`);
      })(),
      guide('Your part does not end when you approve. Stay close, ask how it is going, and notice if something seems wrong.'),
      h('div', { class: 'stack wa-actions' },
        h('button', { class: 'btn btn-primary', onclick: () => back('#mutual-' + id) }, 'Leave it open'),
        h('button', { class: 'btn-link', onclick: async () => {
          if (!(await confirmSheet({ title: 'Withdraw your approval?', body: `The conversation closes for both of them straight away. ${ward} is told that you withdrew, and can ask you again.`, yes: 'Withdraw approval', no: 'Keep it open', danger: true }))) return;
          answer('declined', `${S.wali.name} withdrew approval`, sfx.gentle);
        } }, 'Withdraw my approval'))));
  return h('section', { class: 'screen wali' },
    clouds(),
    h('header', { class: 'top top-bar' },
      h('button', { class: 'icon-btn', 'aria-label': 'Back', onclick: () => back('#mutual-' + id), html: icon('back') }),
      h('span', { class: 'top-title' }, 'Sukoon for families')),
    h('div', { class: 'scroll' },
      h('p', { class: 'note-card', html: icon('info', 17) + `<span>Prototype. This is what <b>${S.wali.name}</b> would see on their own phone. Here you play their part.</span>` }),
      h('div', { class: 'wa-hero' },
        h('span', { class: 'wa-seal', html: lantern('honey', true) }),
        h('em', {}, `Assalamu alaikum, ${S.wali.name}`),
        spoken(`${ward} is asking for your blessing to talk further.`, 'h1')),
      h('p', { class: 'prose-s' }, `Your ${child} has answered seven questions alongside one person, and both of them would like to continue. Nothing more happens unless you approve.`),
      h('div', { class: 'block' },
        h('h2', { class: 'block-h' }, 'The person they have met'),
        h('div', { class: 'pc wa-card' },
          h('span', { class: 'pc-arch', html: rosette(p.handle) }),
          h('span', { class: 'pc-main' },
            h('b', { class: 'pc-name' }, p.handle),
            h('small', {}, `${p.age}, ${p.region}`),
            h('span', { class: 'pc-about' }, p.stage),
            h('span', { class: 'pc-line', html: icon('check', 15) + '<span>Seven shared questions answered by both</span>' }),
            h('span', { class: 'pc-line', html: icon('check', 15) + '<span>Their own wali is being asked as well</span>' })))),
      h('div', { class: 'block' },
        h('h2', { class: 'block-h' }, 'What you are approving'),
        h('ul', { class: 'plain' },
          h('li', {}, h('b', {}, 'They may write to each other'), ' inside Sukoon, about the same seven subjects.'),
          h('li', {}, h('b', {}, 'You will be told'), ' if they both wish to move toward marriage, so the families can meet.'),
          h('li', {}, h('b', {}, 'You can withdraw'), ' at any time, and the conversation closes.'),
          h('li', {}, h('b', {}, 'You will not see their messages'), ` unless your ${child} chooses to show you.`))),
      guide(GUIDE.forWali),
      h('div', { class: 'stack wa-actions' },
        h('button', { class: 'btn btn-primary', onclick: () => answer('approved', `${S.wali.name} approved`, sfx.good) }, 'I approve this conversation'),
        h('button', { class: 'btn btn-quiet', onclick: () => { toast('Nothing changes until a decision is made.'); back('#mutual-' + id); } }, `I will speak with my ${child} first`),
        h('button', { class: 'btn-link', onclick: () => answer('declined', `${S.wali.name} did not approve`, sfx.gentle) }, 'I do not approve')),
      h('p', { class: 'fineprint' }, 'In the real service the wali confirms their own identity and sees their ward’s real name. Neither exists in this prototype.')));
}

// ───────────── the conversation ─────────────
function topicSheet(p, section, light, onPick, onChange) {
  const id = p.id, st = P.path(id), live = !!p.live;
  const talked = () => (live ? P.liveTalked(id, section.id) : !!P.path(id).talked[section.id]);
  const notes = ((S.notes[id] ||= {})[section.id] ||= { text: '' });
  const note = h('textarea', { rows: 2, placeholder: 'A private note to yourself' });
  note.value = notes.text || '';
  note.addEventListener('input', () => { notes.text = note.value; save(); });
  const tick = h('input', { type: 'checkbox', class: 'switch', 'aria-label': 'We have talked this through' });
  tick.checked = talked();
  sheet((close) => {
    tick.addEventListener('change', async () => {
      if (live) {
        tick.disabled = true;
        try { await Live.markTopic(p, section.id, tick.checked); } catch (e) { tick.checked = !tick.checked; toast(e.message || 'That did not work. Try again.', 4500); }
        tick.disabled = false;
      } else P.markTalked(id, section.id, tick.checked);
      tick.checked ? sfx.good() : sfx.soft();
      onChange();
      if (tick.checked) setTimeout(close, 450);
    });
    return h('div', { class: 'sheet-body topic', style: palVars(light.color) },
      h('div', { class: 'ls-head' },
        h('span', { class: 'ls-lantern', html: lantern(light.color, true) }),
        h('div', {}, h('em', {}, light.gloss), h('h3', {}, light.name, ' ', h('span', { class: 'ur', lang: 'ur' }, light.ur)))),
      guide(section.calm),
      h('h4', {}, 'You might ask'),
      h('div', { class: 'ask-list' }, section.more.map(([q]) => h('button', { class: 'ask', onclick: () => { close(); onPick(q, section.id); } }, h('span', {}, q), h('span', { class: 'ask-go', html: icon('next', 16) })))),
      h('details', { class: 'quiet-details' },
        h('summary', {}, 'What you both wrote under this light'),
        h('p', { class: 'small muted' }, section.q),
        h('div', { class: 'rv-pair' },
          h('div', { class: 'rv-ans mine' }, h('span', { class: 'rv-who', html: '<b>You</b>' }), h('p', {}, st.answers[section.id]?.text || '')),
          h('div', { class: 'rv-ans theirs' }, h('span', { class: 'rv-who' }, h('b', {}, p.handle)), h('p', {}, live ? st.peerAnswers?.[section.id]?.text || '' : p.answers[section.id])))),
      note,
      h('label', { class: 'row talk-row' }, h('span', { class: 'row-main' }, h('b', {}, 'We have talked this through'),
        h('small', {}, live ? (P.path(id).conv?.peerTopics || []).includes(section.id) ? `${p.handle} has marked it too` : `${p.handle} sees that you marked it` : 'Prototype: counts for both of you')), tick));
  });
}

export function Chat({ id }) {
  const p = personById(id);
  if (p?.live) return LiveChat(p);
  if (!p || !P.chatOpen(id)) { go(p ? '#mutual-' + id : '#explore', true); return h('section', { class: 'screen' }); }
  P.openChat(id);
  let timer = null, shown = 0;

  const list = h('div', { class: 'ch-list', role: 'log', 'aria-live': 'polite', style: { '--tile': starTile('#ffffff', 0.85) } });
  const typing = h('div', { class: 'ch-typing', hidden: true }, h('i'), h('i'), h('i'));
  const input = h('textarea', { rows: 1, placeholder: 'Write a message', 'aria-label': 'Message' });
  const sendBtn = h('button', { class: 'ch-send', 'aria-label': 'Send', 'data-quiet': '', disabled: true, html: icon('send', 21) });
  const pins = h('div', { class: 'ch-pins' });
  const count = h('small', {});
  const done = h('div', { class: 'ch-done', hidden: true });

  const bubble = (m) => {
    if (m.from === 'sys') return h('div', { class: 'ch-sys' }, m.text);
    if (m.from === 'guide') return guide(m.text, 'ch-guide');
    return h('div', { class: 'ch-msg ' + m.from }, h('p', {}, m.text),
      h('time', {}, new Date(m.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }), m.from === 'me' && h('span', { class: 'ch-tick', html: icon('ticks', 15) })));
  };
  const markRead = () => list.querySelectorAll('.ch-msg.me .ch-tick:not(.read)').forEach((t) => t.classList.add('read'));
  const paintPins = () => {
    const st = P.path(id);
    pins.replaceChildren(...SECTIONS.map((s) => {
      const light = lightById(s.id);
      return h('button', { class: 'pin' + (st.talked[s.id] ? ' on' : ''), style: palVars(light.color), 'aria-label': `${light.name}, ${light.gloss}${st.talked[s.id] ? ', talked through' : ''}`,
        onclick: () => topicSheet(p, s, light, (q) => { input.value = q; grow(); input.focus(); }, () => { paintPins(); }) },
        h('span', { class: 'pin-dot', html: st.talked[s.id] ? icon('check', 12) : '' }), h('b', {}, light.name));
    }));
    count.textContent = `${P.talkedCount(id)} of 7 talked through`;
    const all = P.allTalked(id);
    done.hidden = !all;
    if (all && !done.childNodes.length) done.append(
      h('p', {}, 'You have talked through all seven lights.'),
      h('button', { class: 'btn btn-primary', onclick: () => go('#decide-' + id) }, 'Continue'));
  };
  const grow = () => { input.style.height = 'auto'; input.style.height = Math.min(input.scrollHeight, 120) + 'px'; sendBtn.disabled = !input.value.trim(); };
  const toBottom = (smooth) => list.scrollTo({ top: list.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });

  function paint(first) {
    clearTimeout(timer);
    const msgs = P.path(id).chat, now = Date.now();
    const ready = msgs.filter((m) => m.at <= now);
    for (const m of ready.slice(shown)) {
      const node = bubble(m);
      if (!first) node.classList.add('new');
      list.insertBefore(node, typing);
      if (m.from === 'them') markRead();
      if (!first && m.from === 'them') sfx.receive();
    }
    shown = ready.length;
    const waiting = msgs.find((m) => m.at > now);
    typing.hidden = !waiting;
    if (waiting) timer = setTimeout(() => paint(false), Math.max(60, waiting.at - Date.now()));
    toBottom(!first);
  }
  function send() {
    const text = input.value.trim();
    if (!text || !P.sendMessage(id, text)) return;
    sfx.send(); haptic();
    input.value = ''; grow();
    paint(false);
  }
  input.addEventListener('input', grow);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && window.matchMedia('(pointer: fine)').matches) { e.preventDefault(); send(); } });
  sendBtn.onclick = send;
  list.append(typing);

  const el = h('section', { class: 'screen chat' },
    h('header', { class: 'ch-top' },
      h('button', { class: 'icon-btn', 'aria-label': 'Back', onclick: () => back('#mutual-' + id), html: icon('back') }),
      h('span', { class: 'ch-av', html: rosette(p.handle) }),
      h('span', { class: 'ch-who' }, h('span', { class: 'gm-name' }, h('b', {}, p.handle), genderDot(p.g)), h('small', {}, basis(p, P.path(id)) + ' Sample replies.')),
      P.path(id).waliStatus === 'approved' && h('button', { class: 'icon-btn ch-share', 'aria-label': 'Send this conversation to my wali', onclick: async () => {
        if (!(await confirmSheet({ title: `Send this conversation to ${S.wali.name}?`, body: `${S.wali.name} cannot read your messages. This sends them a copy of everything written so far. ${p.handle} knows that either of you may do this.`, yes: 'Send a copy', no: 'Not now' }))) return;
        const n = P.shareTranscript(id);
        toast(n ? `Sent to ${S.wali.name}: ${n} message${n === 1 ? '' : 's'}` : 'Nothing to send yet'); if (n) { sfx.send(); paint(); }
      }, html: icon('shield', 20) })),
    h('div', { class: 'ch-pinbar' },
      h('div', { class: 'ch-pinhead' }, h('em', {}, 'Seven lights to talk through'), count),
      pins),
    list, done,
    !S.demo.auto && h('button', { class: 'btn-link ch-sim', onclick: () => { if (P.simulateReply(id)) paint(); } }, 'Prototype: simulate a reply'),
    h('footer', { class: 'ch-compose' }, input, sendBtn));

  paintPins();
  el.onShown = () => { paint(true); };
  el.onHide = () => clearTimeout(timer);
  return el;
}

// ───────────── the conversation with a real person (0.8) ─────────────
// Everything here is asked of the server (live.js -> supabase/04_conversation.sql): it opens the conversation, keeps
// the messages from everyone but the two people, and ends it. The screen asks for new messages every five seconds
// while it is open. Another person's words are shown as text only.
const REPORT_REASONS = [
  ['disrespect', 'Disrespectful or hurtful'],
  ['pressure', 'Pressure, or rushing me'],
  ['inappropriate', 'Inappropriate or indecent'],
  ['not_genuine', 'Not who they say they are'],
  ['safety', 'I feel unsafe'],
  ['other', 'Something else'],
];
// Report, block and help, from any screen about a real person (0.18.0, D-115). Before this, only the conversation had
// them. A person in Explore has no shared path yet: live.js then asks the server by person, not by path.
export function safetyButton(p) {
  return p.live && h('button', { class: 'icon-btn', 'aria-label': `Report or block ${p.handle}, or get help`, onclick: () => safetySheet(p), html: icon('shield', 20) });
}
const blockWords = (p) => (P.liveChatOpen(p.id) ? 'The conversation ends now, and you will never be introduced again.'
  : p.pathId ? 'Your shared path closes now, and you will never be introduced again.'
    : 'You will not see each other in Explore again, and any interest between you is taken back.');
function safetySheet(p) {
  const gone = async () => { await Live.refresh({ force: true }).catch(() => {}); back('#explore'); };
  sheet((close) => h('div', { class: 'sheet-body' },
    h('p', { class: 'muted small' }, `${p.handle} is never told that you reported or blocked them.`),
    h('div', { class: 'stack' },
      h('button', { class: 'btn btn-quiet', onclick: () => { close(); reportSheet(p, gone); } }, `Report ${p.handle}`),
      h('button', { class: 'btn btn-danger', onclick: async () => {
        close();
        if (!(await confirmSheet({ title: `Block ${p.handle}?`, body: `${blockWords(p)} ${p.pathId ? 'They are told only that it has ended, not that you blocked them.' : 'They are told nothing.'}`, yes: 'Block', no: 'Cancel', danger: true }))) return;
        try { await Live.block(p); } catch (e) { return toast(e.message || 'That did not work. Try again.', 4500); }
        toast(`You blocked ${p.handle}`); gone();
      } }, `Block ${p.handle}`),
      h('button', { class: 'btn-link', onclick: () => { close(); helpSheet(); } }, 'If you are not safe, or being forced'))), { title: 'Report, block or get help' });
}
function reportSheet(p, onBlocked) {
  let choice = null;
  const note = h('textarea', { rows: 3, maxlength: 1000, placeholder: 'What happened? (optional)', 'aria-label': 'What happened' });
  const alsoBlock = h('input', { type: 'checkbox', class: 'switch', 'aria-label': 'Also block' });
  const share = p.pathId && Live.reportable(p).length ? shareMessages(p) : null;     // nothing to share before a conversation
  sheet((close) => {
    const send = h('button', { class: 'btn btn-primary', disabled: true, onclick: async () => {
      send.disabled = true;
      const msgs = share ? share.chosen() : [];
      let res;
      try {
        res = await Live.reportWith(p, choice, note.value.trim(), msgs);
        if (alsoBlock.checked) { await Live.block(p); onBlocked(); }
      } catch (e) { send.disabled = false; return toast(e.message || 'That did not work. Try again.', 4500); }
      close(); haptic('success');
      const shared = res.shared ? ` ${msgs.length} ${msgs.length === 1 ? 'message was' : 'messages were'} shared with it.` : msgs.length ? ' The messages could not go with it: the server is not ready for them yet.' : '';
      toast((alsoBlock.checked ? 'Reported and blocked.' : 'Reported.') + shared + ' Thank you for telling us.', 4500);
    } }, 'Send the report');
    const opts = REPORT_REASONS.map(([k, label]) => h('label', { class: 'row' },
      h('input', { type: 'radio', name: 'report-why', value: k, onchange: () => { choice = k; send.disabled = false; } }),
      h('span', { class: 'row-main' }, h('b', {}, label))));
    return h('div', { class: 'sheet-body' },
      h('p', { class: 'muted small' }, `Only the people who run Sukoon read this. ${p.handle} is not told who reported them, or that anyone did.${p.pathId ? '' : ' A copy of their card goes with your report.'}`),
      h('div', { class: 'stack', role: 'radiogroup', 'aria-label': 'Reason' }, opts),
      note,
      share?.el,
      h('label', { class: 'row talk-row' }, h('span', { class: 'row-main' }, h('b', {}, 'Also block them'), h('small', {}, blockWords(p))), alsoBlock),
      send);
  }, { title: `Report ${p.handle}` });
}

// Reporting an answer of the seven lights (0.11.0, D-96). An answer is meant for its question; someone may answer
// something else, or ask for what the question does not (a number, money, private details). The server keeps a copy
// of the answer with the report. The reporter may let this introduction come to rest at the same time.
const ANSWER_REASONS = [
  ['off_question', 'Did not answer the question', 'Wrote about something else'],
  ['beyond_question', 'Asked for more than the question', 'A phone number, money, a meeting or private details'],
  ['disrespect', 'Disrespectful', ''],
  ['other', 'Something else', ''],
];
function reportAnswerSheet(p, section, light) {
  let choice = null;
  const note = h('textarea', { rows: 3, maxlength: 1000, placeholder: 'What is wrong with it? (optional)', 'aria-label': 'Note' });
  const alsoEnd = h('input', { type: 'checkbox', class: 'switch', 'aria-label': 'Also end this introduction' });
  sheet((close) => {
    const send = h('button', { class: 'btn btn-primary', disabled: true, onclick: async () => {
      send.disabled = true;
      try { await Srv.reportAnswer(p.pathId, section.id, choice, note.value.trim(), alsoEnd.checked); }
      catch (e) { send.disabled = false; return toast(e.message || 'That did not work. Try again.', 4500); }
      close(); haptic('success');
      toast(alsoEnd.checked ? 'Reported, and this introduction has come to rest. Thank you for telling us.' : 'Reported. Thank you for telling us.', 4500);
      if (alsoEnd.checked) { await Live.syncPath(p.id, { force: true }).catch(() => {}); refresh(); }
    } }, 'Send the report');
    return h('div', { class: 'sheet-body' },
      h('p', { class: 'muted small' }, `Only the people who run Sukoon read this. ${p.handle} is not told who reported them, or that anyone did. A copy of this answer goes with your report.`),
      h('p', { class: 'small' }, h('span', { class: 'muted' }, `${light.name}: `), section.q),
      h('div', { class: 'stack', role: 'radiogroup', 'aria-label': 'Reason' }, ANSWER_REASONS.map(([k, label, hint]) => h('label', { class: 'row' },
        h('input', { type: 'radio', name: 'answer-why', value: k, onchange: () => { choice = k; send.disabled = false; } }),
        h('span', { class: 'row-main' }, h('b', {}, label), hint && h('small', {}, hint))))),
      note,
      h('label', { class: 'row talk-row' }, h('span', { class: 'row-main' }, h('b', {}, 'Also end this introduction'), h('small', {}, `It comes to rest for both of you. ${p.handle} is told only that it has ended.`)), alsoEnd),
      send);
  }, { title: 'Report this answer' });
}

// Sharing messages with a report (D-91): none, the last 5, 10 or 15, or every message from a point the reporter
// chooses with the timeline pointer (drag it, or tap the message to start from). The chosen messages are shown
// before sending. The server proves each one against the fingerprint it kept, so nobody can change what was said.
const SHARE_CHOICES = [[0, 'None'], [5, 'Last 5'], [10, 'Last 10'], [15, 'Last 15'], [-1, 'From a point']];
const SHARE_MAX = 100;
function shareMessages(p) {
  const all = Live.reportable(p);
  const n = all.length;
  let start = n, pick = 0;                     // start = index of the first shared message; n = none
  const chips = h('div', { class: 'rp-chips', role: 'radiogroup', 'aria-label': 'Messages to share' });
  const count = h('p', { class: 'small rp-count', 'aria-live': 'polite' });
  const lowest = Math.max(0, n - SHARE_MAX);
  const pointer = h('input', { type: 'range', class: 'rp-pointer', min: lowest, max: Math.max(lowest, n - 1), step: 1, value: Math.max(lowest, n - 1), 'aria-label': 'Share from this message onward' });
  const items = all.map((m, i) => h('button', { type: 'button', class: 'rp-msg ' + (m.mine ? 'me' : 'them'), 'aria-label': `${m.mine ? 'You' : p.handle}: ${m.text}`,
    onclick: () => { if (i >= lowest) { pick = -1; setStart(i, true); } } },
    h('small', {}, `${m.mine ? 'You' : p.handle} · ${new Date(m.at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}`),
    h('span', {}, m.text)));
  const list = h('div', { class: 'rp-list' }, items);
  const timeline = h('div', { class: 'rp-timeline', hidden: true },
    h('div', { class: 'rp-pointer-row' }, h('small', {}, 'Older'), pointer, h('small', {}, 'Newest')), list);
  function paint() {
    chips.replaceChildren(...SHARE_CHOICES.map(([k, label]) => h('button', { type: 'button', class: 'rp-chip' + (k === pick ? ' on' : ''), role: 'radio', 'aria-checked': String(k === pick),
      disabled: k !== 0 && !n, onclick: () => { pick = k; setStart(k === 0 ? n : k === -1 ? Math.max(lowest, Math.min(start, n - 1)) : Math.max(lowest, n - k), true); } }, label)));
    items.forEach((el, i) => el.classList.toggle('on', i >= start));
    const k = n - start;
    timeline.hidden = !k;
    count.textContent = !n ? 'There are no messages on this phone to share.'
      : !k ? 'No messages will be shared. You can share the last few, or choose where to start.'
        : `${k} ${k === 1 ? 'message' : 'messages'}, yours and theirs, will go with the report, from ${new Date(all[start].at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}. The admins will read them. They are erased 90 days after the report is dealt with.`;
  }
  function setStart(i, scroll) {
    start = Math.max(lowest, Math.min(n, i));
    if (start < n) pointer.value = String(start);
    paint();
    if (scroll && start < n) requestAnimationFrame(() => items[start]?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
  }
  pointer.addEventListener('input', () => { pick = -1; setStart(Number(pointer.value), true); });
  paint();
  const el = h('section', { class: 'rp-share' },
    h('b', {}, 'Share messages with the report?'),
    h('p', { class: 'muted small' }, 'Messages are private: nobody at Sukoon can read them unless you choose to share some here.'),
    chips, count, timeline);
  return { el, chosen: () => all.slice(start) };
}

// Ending a conversation (0.8.5): a reason is optional, and the writer decides whether the other may read it.
// Resolves { reason, share } to end it, or null to stay.
function partingSheet(p) {
  return new Promise((resolve) => {
    let chosen = null;
    const why = h('textarea', { rows: 3, maxlength: 400, placeholder: 'Optional. A few kind, honest words.', 'aria-label': 'Why you are ending it (optional)' });
    const share = h('input', { type: 'checkbox', class: 'switch', checked: true, 'aria-label': `Let ${p.handle} read this` });
    sheet((close) => h('div', { class: 'sheet-body parting-sheet' },
      h('p', { class: 'muted small' }, `The conversation ends for both of you, and it does not reopen. ${p.handle} is told kindly.`),
      guide(GUIDE.parting),
      h('label', { class: 'field' }, h('span', {}, 'Would you like to say why?'), why),
      h('label', { class: 'row talk-row' }, h('span', { class: 'row-main' }, h('b', {}, `Let ${p.handle} read this`), h('small', {}, 'If you switch this off, only you can see what you wrote.')), share),
      h('button', { class: 'btn btn-primary', onclick: () => { chosen = { reason: why.value.trim(), share: share.checked }; close(); } }, 'End the conversation'),
      h('button', { class: 'btn btn-quiet', onclick: () => close() }, 'Stay')),
    { title: 'End this conversation?', onDismiss: () => resolve(chosen) });
  });
}
// What each person sees once it has ended (0.8.5). The other person gets their words, if shared, and hope.
function endedBanner(p, c, w, bare = false) {
  const r = P.path(p.id).rishta;
  if (r?.state === 'married') return h('div', { class: 'parting-banner', role: 'status' },
    h('span', { class: 'parting-lan', html: lantern('rose', true) }),
    h('h3', {}, `Mubarak! You and ${p.handle} are married.`),
    h('p', { class: 'muted small' }, 'This conversation has come to rest. Sukoon now walks with you on the married path.'),
    !bare && h('button', { class: 'btn btn-primary', onclick: () => { go('#journey', true); refresh(); } }, 'Go to the married path'));
  if (r?.state === 'ended' && !c?.endedByMe) return h('div', { class: 'parting-banner', role: 'status' },
    h('span', { class: 'parting-lan', html: lantern('lilac', true) }),
    h('h3', {}, `${p.handle} has ended the conversation`),   // true however it ended: told through the rishta sheet, ended or blocked
    h('p', { class: 'muted small' }, 'The rishta did not go ahead. It has come to rest, with respect on both sides.'),
    h('ul', { class: 'parting-hope' }, PARTING_HOPE.map((t) => h('li', {}, t))),
    !bare && h('button', { class: 'btn btn-primary', onclick: () => go('#explore', true) }, 'Return to Explore'));
  const words = w?.reason && h('blockquote', { class: 'parting-words' }, w.reason);
  if (c?.endedByMe) return h('div', { class: 'parting-mine' },
    h('p', {}, c.endReason === 'blocked' ? `You blocked ${p.handle}. The conversation has ended.` : c.endReason === 'rishta' ? 'You let Sukoon know the rishta did not go ahead. The conversation has ended.' : 'You ended this conversation, gently.'),
    words && h('p', { class: 'muted small' }, w.shared ? `${p.handle} can read what you wrote:` : 'What you wrote, kept only for you:'), words,
    h('button', { class: 'btn btn-quiet', onclick: () => go('#explore', true) }, 'Return to Explore'));
  return h('div', { class: 'parting-banner', role: 'status' },
    h('span', { class: 'parting-lan', html: lantern('lilac', true) }),
    h('h3', {}, `${p.handle} has ended the conversation`),
    words ? [h('p', { class: 'muted small' }, 'They left these words for you:'), words] : h('p', { class: 'muted small' }, 'It has come to rest, with respect on both sides.'),
    h('ul', { class: 'parting-hope' }, PARTING_HOPE.map((t) => h('li', {}, t))),
    !bare && guide(GUIDE.ended),
    !bare && h('button', { class: 'btn btn-primary', onclick: () => go('#explore', true) }, 'Return to Explore'));
}

function LiveChat(p) {
  const id = p.id;
  const st0 = P.path(id);
  if (!P.liveChatOpen(id) && !(st0.lchat || []).length) { go('#mutual-' + id, true); return h('section', { class: 'screen' }); }
  let timer = null, dead = false, topic = null, sending = false, replyTo = null;
  const nodes = new Map();   // message id -> [bubble, deleted when painted]

  const list = h('div', { class: 'ch-list', role: 'log', 'aria-live': 'polite', style: { '--tile': starTile('#ffffff', 0.85) } });
  const input = h('textarea', { rows: 1, maxlength: 2000, placeholder: 'Write a message', 'aria-label': 'Message' });
  const sendBtn = h('button', { class: 'ch-send', 'aria-label': 'Send', 'data-quiet': '', disabled: true, html: icon('send', 21) });
  const pins = h('div', { class: 'ch-pins' });
  const count = h('small', {});
  const ended = h('div', { class: 'ch-done', hidden: true });
  // Private chat (D-87): said once at the top, and again if the other person's key changes.
  const keyNote = h('p', { class: 'ch-private small' });
  const paintKey = () => {
    const at = P.path(id).keyChangedAt;
    keyNote.classList.toggle('warn', !!at);
    keyNote.textContent = at
      ? `${p.handle}’s security key changed on ${new Date(at).toLocaleDateString()}. This happens when someone sets up Sukoon again after a forgotten password. If you are unsure, ask them in your own words before you share anything personal.`
      : 'Messages are locked on your phones. Nobody else can read them, not even Sukoon’s team.';
  };
  const replyBar = h('div', { class: 'ch-replybar', hidden: true });
  const family = h('div', { class: 'ch-family', hidden: true, 'aria-live': 'polite' });
  // "Take this forward to our families?" once I have talked through all seven lights (D-58)
  const paintFamily = () => {
    const st = P.path(id), f = st.family, open = st.conv?.state === 'open';
    const ready = f?.ready || P.liveTalkedCount(id) === 7;
    family.hidden = !open || !f || (!ready && !f.both);
    if (family.hidden) return;
    family.replaceChildren(...(f.both ? [
      h('b', {}, 'You both wish to take this forward to your families.'),
      h('span', {}, rishtaLine(p, st.rishta)),
      st.numbers && h('span', { class: 'fn-line' }, numbersLine(p, st.numbers)),
      st.numbers && h('button', { class: st.numbers.mine ? 'btn btn-quiet' : 'btn btn-primary', onclick: () => numbersSheet(p, paintFamily) },
        st.numbers.theirs ? 'See both numbers' : st.numbers.mine ? 'Your family number' : 'Share a family number'),
      st.rishta?.state === 'open' && h('button', { class: st.rishta.due ? 'btn btn-primary' : 'btn-link', onclick: () => rishtaSheet(p, paintState) },
        st.rishta.peerMarried && st.rishta.mine !== 'married' ? `Did you marry ${p.handle}?` : 'Tell Sukoon how it went')]
    : f.mine ? [
      h('b', {}, 'You said yes to taking this to your families.'),
      h('span', {}, `Your answer stays private. ${p.handle} learns it only if they say yes too.`),
      h('button', { class: 'btn-link', onclick: async () => {
        try { await Live.chooseFamily(p, false); } catch (e) { return toast(e.message || 'That did not work. Try again.', 4500); }
        paintFamily();
      } }, 'Take back my yes')]
    : [
      h('b', {}, 'You have talked through all seven lights.'),
      h('span', {}, 'When you are ready, there is one question about your families.'),
      h('button', { class: 'btn btn-primary', onclick: () => go('#decide-' + id) }, 'See the question')]));
  };
  const compose = h('footer', { class: 'ch-compose' }, input, sendBtn);
  const msgById = (mid) => (P.path(id).lchat || []).find((m) => m.id === mid);
  const snippet = (m) => (!m ? 'An earlier message' : m.deleted ? 'This message was deleted.' : m.text.length > 90 ? m.text.slice(0, 90) + '…' : m.text);
  const setReply = (m) => {
    replyTo = m ? m.id : null;
    replyBar.hidden = !m;
    replyBar.replaceChildren(...(m ? [
      h('span', {}, h('b', {}, m.mine ? 'Replying to yourself' : `Replying to ${p.handle}`), h('small', {}, snippet(m))),
      h('button', { class: 'btn-link', 'aria-label': 'Cancel the reply', onclick: () => setReply(null) }, 'Cancel')] : []));
    if (m) input.focus();
  };

  // Tap a message to reply to it, or (your own) to delete it for everyone.
  const options = (m) => {
    if (m.deleted || !P.liveChatOpen(id)) return;
    sheet((close) => h('div', { class: 'sheet-body' },
      h('p', { class: 'muted small' }, snippet(m)),
      h('div', { class: 'stack' },
        h('button', { class: 'btn btn-quiet', onclick: () => { close(); setReply(m); } }, 'Reply'),
        m.mine && h('button', { class: 'btn btn-danger', onclick: async () => {
          close();
          if (!(await confirmSheet({ title: 'Delete for everyone?', body: `It is removed for both of you. ${p.handle} will see “This message was deleted.”`, yes: 'Delete for everyone', no: 'Keep it', danger: true }))) return;
          try { await Live.deleteMessage(p, m.id); } catch (e) { return toast(e.message || 'That did not work. Try again.', 4500); }
          if (replyTo === m.id) setReply(null);
          paint(false);
        } }, 'Delete for everyone'))));
  };
  const bubble = (m) => {
    const quoted = m.replyTo && msgById(m.replyTo);
    return h('div', { class: 'ch-msg ' + (m.mine ? 'me' : 'them') + (m.deleted ? ' gone' : m.locked ? ' gone locked' : ''), tabindex: m.deleted ? null : 0,
      'aria-label': m.deleted ? null : 'Message. Press for reply' + (m.mine ? ' or delete' : ''),
      onclick: () => options(m), onkeydown: (e) => { if (e.key === 'Enter') options(m); } },
      m.replyTo && !m.deleted && h('blockquote', { class: 'ch-quote' }, h('b', {}, quoted?.mine ? 'You' : quoted ? p.handle : ''), h('span', {}, snippet(quoted))),
      m.topic && h('small', { class: 'ch-topic' }, lightById(m.topic)?.name || ''),
      h('p', {}, m.deleted ? 'This message was deleted.' : m.text),
      h('time', {}, new Date(m.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })));
  };
  const paintPins = () => {
    const conv = P.path(id).conv || {};
    pins.replaceChildren(...SECTIONS.map((s) => {
      const light = lightById(s.id), mine = P.liveTalked(id, s.id), theirs = (conv.peerTopics || []).includes(s.id);
      return h('button', { class: 'pin' + (mine ? ' on' : ''), style: palVars(light.color), 'aria-label': `${light.name}, ${light.gloss}${mine ? ', you marked it talked through' : ''}${theirs ? `, ${p.handle} marked it` : ''}`,
        onclick: () => topicSheet(p, s, light, (q, sid) => { input.value = q; topic = sid; grow(); input.focus(); }, () => { paintPins(); }) },
        h('span', { class: 'pin-dot', html: mine ? icon('check', 12) : '' }), h('b', {}, light.name));
    }));
    count.textContent = `${P.liveTalkedCount(id)} of 7 talked through`;
  };
  const paintState = () => {
    paintKey();
    const c = P.path(id).conv;
    const open = c?.state === 'open';
    compose.hidden = !open;
    paintFamily();
    if (!open) { replyBar.hidden = true; replyTo = null; }
    ended.hidden = open;
    const w = P.path(id).parting, key = JSON.stringify([c?.state, c?.endedByMe, w, P.path(id).rishta?.state]);
    if (!open && ended.dataset.key !== key) { ended.dataset.key = key; ended.replaceChildren(endedBanner(p, c, w)); }
  };
  const grow = () => { input.style.height = 'auto'; input.style.height = Math.min(input.scrollHeight, 120) + 'px'; sendBtn.disabled = sending || !input.value.trim(); };
  const toBottom = (smooth) => list.scrollTo({ top: list.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });

  function paint(first) {
    const msgs = P.path(id).lchat || [];
    let added = false;
    for (const m of msgs) {
      const had = nodes.get(m.id);
      if (had && had[1] === !!m.deleted) continue;
      const node = bubble(m);
      if (had) {
        had[0].replaceWith(node);
        // replies that quote it now say it was deleted
        for (const r of msgs) if (r.replyTo === m.id && nodes.has(r.id)) { const n2 = bubble(r); nodes.get(r.id)[0].replaceWith(n2); nodes.set(r.id, [n2, !!r.deleted]); }
      } else { if (!first) node.classList.add('new'); list.append(node); added = true; }
      nodes.set(m.id, [node, !!m.deleted]);
    }
    paintPins(); paintState();
    if (!dead && !document.hidden) Live.markRead(id);   // the messenger tab counts only what was not seen here (D-73)
    if (added || first) toBottom(!first);
  }
  async function poll() {
    if (dead) return;
    try {
      const r = await Live.pullChat(p);
      if (dead) return;
      if (r.changed) { paint(false); if (r.fromThem) sfx.receive(); askRishta(); }
    } catch { /* offline: try again next time */ }
    if (!dead && P.liveChatOpen(id)) timer = setTimeout(poll, 5000);
  }
  async function send() {
    const text = input.value.trim();
    if (!text || sending) return;
    sending = true; grow();
    try { await Live.sendChat(p, text, topic, replyTo); }
    catch (e) { sending = false; grow(); return toast(e.message || 'Your message was not sent. Try again.', 4500); }
    sending = false; topic = null; setReply(null);
    sfx.send(); haptic();
    input.value = ''; grow();
    paint(false);
  }
  input.addEventListener('input', grow);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && window.matchMedia('(pointer: fine)').matches) { e.preventDefault(); send(); } });
  sendBtn.onclick = send;

  const afterEnd = () => { clearTimeout(timer); paint(false); };
  const menu = () => sheet((close) => h('div', { class: 'sheet-body' },
    h('p', { class: 'muted small' }, P.path(id).receipt
      ? `You shared a copy with your wali on ${fmtDate(P.path(id).receipt.at)}. They see no names.`
      : 'Nobody can read this conversation but the two of you, not even Sukoon’s team or a wali, unless you share a copy with your own wali.'),
    h('div', { class: 'stack' },
      h('button', { class: 'btn btn-quiet', onclick: async () => {
        close();
        const again = !!P.path(id).receipt;
        if (!(await confirmSheet({ title: again ? 'Update the copy for your wali?' : 'Share a copy with your wali?', body: `Your wali will be able to read this conversation up to now, without names: your words as yours, ${p.handle}’s as “a potential spouse”. Messages deleted for everyone stay hidden. The copy is locked on your phone for your wali alone. It shows the conversation up to now: to add later messages, update it. You can take the copy back at any time.`, yes: again ? 'Update the copy' : 'Share a copy' }))) return;
        try { await Live.shareReceipt(p); } catch (e) { return toast(e.message || 'That did not work. Try again.', 4500); }
        haptic('success'); toast('Your wali can now read a copy');
      } }, P.path(id).receipt ? 'Update the copy for my wali' : 'Share a copy with my wali'),
      P.path(id).receipt && h('button', { class: 'btn btn-quiet', onclick: async () => {
        close();
        try { await Live.unshareReceipt(p); } catch (e) { return toast(e.message || 'That did not work. Try again.', 4500); }
        toast('The copy has been taken back');
      } }, 'Take back the copy'),
      h('button', { class: 'btn btn-quiet', onclick: async () => {
        close();
        const parting = await partingSheet(p);
        if (!parting) return;
        try { await Live.endChat(p, parting.reason, parting.share); } catch (e) { return toast(e.message || 'That did not work. Try again.', 4500); }
        sfx.gentle(); toast('The conversation has ended'); afterEnd();
      } }, 'End the conversation'),
      h('button', { class: 'btn btn-quiet', onclick: () => { close(); reportSheet(p, afterEnd); } }, `Report ${p.handle}`),
      h('button', { class: 'btn btn-danger', onclick: async () => {
        close();
        if (!(await confirmSheet({ title: `Block ${p.handle}?`, body: 'The conversation ends now, and you will never be introduced again. They are told only that it has ended, not that you blocked them.', yes: 'Block', no: 'Cancel', danger: true }))) return;
        try { await Live.block(p); } catch (e) { return toast(e.message || 'That did not work. Try again.', 4500); }
        toast(`You blocked ${p.handle}`); afterEnd();
      } }, `Block ${p.handle}`),
      h('button', { class: 'btn-link', onclick: () => { close(); helpSheet(); } }, 'If you are not safe, or being forced'))), { title: 'This conversation' });

  // Their shared photo is the profile photo here, and a switch shares mine (0.13.1, D-103)
  const av = h('button', { class: 'ch-av', type: 'button', html: rosette(p.handle) });
  const face = chatPhoto(p, av, {
    onNews: (text) => { list.append(h('div', { class: 'ch-sys new' }, text)); toBottom(true); },
    isOpen: () => P.liveChatOpen(id) });
  const intro = [
    h('div', { class: 'ch-sys' }, basis(p, P.path(id))),
    h('div', { class: 'ch-sys' }, 'A wali cannot read this. Either of you may share a copy with your own wali, and either of you may end it at any time.'),
    guide(GUIDE.chat, 'ch-guide'),
  ];
  list.append(...intro);

  const el = h('section', { class: 'screen chat' },
    h('header', { class: 'ch-top' },
      h('button', { class: 'icon-btn', 'aria-label': 'Back', onclick: () => back('#mutual-' + id), html: icon('back') }),
      av,
      h('span', { class: 'ch-who' }, h('span', { class: 'gm-name' }, h('b', {}, p.handle), genderDot(p.g)), h('small', {}, 'Real conversation')),
      h('button', { class: 'icon-btn ch-share', 'aria-label': 'Share with my wali, end, report or block', onclick: menu, html: icon('shield', 20) })),
    face.row,
    h('div', { class: 'ch-pinbar' },
      h('div', { class: 'ch-pinhead' }, h('em', {}, 'Seven lights to talk through'), count),
      pins),
    keyNote, list, ended, family, replyBar, compose);

  // After the families met (D-111): when it is time, the question comes up by itself, at most once a day.
  const askRishta = () => {
    const r = P.path(id).rishta, today = new Date().toDateString();
    if (dead || !r?.due || r.state !== 'open' || P.path(id).rishtaAskedOn === today) return;
    P.mirror(id, { rishtaAskedOn: today }); save();
    rishtaSheet(p, paintState);
  };
  el.onShown = () => { paint(true); timer = setTimeout(poll, 300); face.start(); setTimeout(askRishta, 900); };
  el.onHide = () => { dead = true; clearTimeout(timer); face.stop(); };
  return el;
}

// ───────────── one family number each (0.19.0, D-116) ─────────────
const numbersLine = (p, n) => (n.theirs ? 'Both family numbers are open. Give theirs to your family.'
  : n.mine ? `Your family number is ready. It opens when ${p.handle} gives one too.`
    : n.peerGiven ? `${p.handle} has given a family number. It opens when you give one too.`
      : 'So that your families can talk, you can each share one family number.');
function numbersSheet(p, after) {
  const n = P.path(p.id).numbers || {};
  const failed = (e) => toast(e.message || 'That did not work. Try again.', 4500);
  if (!n.mine) return numberForm(p, after);
  const line = (whose, x) => h('div', { class: 'fn-row' },
    h('span', { class: 'row-main' }, h('b', {}, x.unreadable ? whose : `${whose}: ${x.who === 'My own number' ? 'own number' : x.who.toLowerCase()}`),
      x.unreadable ? h('small', {}, whose === 'Yours' ? 'This phone cannot open it any more. Please write it again.' : `It cannot be opened on this phone. Ask ${p.handle} to write it again.`)
        : h('span', { class: 'fn-num', dir: 'ltr' }, x.number)),
    whose === 'Theirs' && !x.unreadable && h('button', { class: 'btn btn-quiet', onclick: async () => {
      try { await navigator.clipboard.writeText(x.number); toast('Copied. You can send it to your family.'); } catch { toast('Could not copy. Please write it down.'); }
    } }, 'Copy'));
  sheet((close) => h('div', { class: 'sheet-body' },
    n.theirs && line('Theirs', n.theirs),
    line('Yours', n.mine),
    n.theirs ? [
      h('p', {}, 'Give their number to your family. A parent or elder can make the first call.'),
      h('p', { class: 'small' }, h('b', {}, 'A simple way to start: '), '“Assalamu alaikum. Our children have been getting to know each other, and we would like to meet your family.”'),
      h('p', { class: 'muted small' }, 'Sukoon has not checked this number. Meet with family present, and never send money.')]
      : h('p', { class: 'muted small' }, numbersLine(p, n)),
    h('div', { class: 'stack' },
      h('button', { class: 'btn btn-quiet', onclick: () => { close(); numberForm(p, after); } }, 'Change my number'),
      !n.theirs && h('button', { class: 'btn-link', onclick: async () => {
        try { await Live.giveNumber(p, null); } catch (e) { return failed(e); }
        close(); toast('Your number has been taken back'); after?.();
      } }, 'Take it back'))), { title: n.theirs ? 'Your two families' : 'Your family number' });
}
function numberForm(p, after) {
  const old = P.path(p.id).numbers?.mine;
  let who = old?.who || null;
  const number = h('input', { type: 'tel', inputmode: 'tel', autocomplete: 'off', maxlength: 22, placeholder: '0300 1234567', value: old?.number || '', 'aria-label': 'Phone number' });
  const agreed = h('input', { type: 'checkbox' });
  const err = h('p', { class: 'fn-err', role: 'alert' });
  const opts = Live.NUMBER_OWNERS.map((x) => h('button', { type: 'button', class: 'rp-chip' + (x === who ? ' on' : ''), role: 'radio', 'aria-checked': String(x === who), onclick: () => {
    who = x; opts.forEach((b, i) => { const on = Live.NUMBER_OWNERS[i] === x; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); });
  } }, x));
  sheet((close) => h('div', { class: 'sheet-body wali-form' },
    h('p', {}, `Write one number that ${p.handle}’s family can call. The two numbers open together, only after you have both given one.`),
    h('p', { class: 'w-q' }, 'Whose number is it?'),
    h('div', { class: 'rp-chips', role: 'radiogroup', 'aria-label': 'Whose number is it?' }, opts),
    number,
    h('label', { class: 'pledge' }, agreed, h('span', {}, 'This person knows that I am sharing their number, or it is my own.')),
    err,
    h('button', { class: 'btn btn-primary', onclick: async (e) => {
      const clean = Live.cleanNumber(number.value);
      if (!who) { err.textContent = 'Choose whose number it is.'; return; }
      if (!clean) { err.textContent = 'Write the whole number, for example 0300 1234567.'; number.focus(); return; }
      if (!agreed.checked) { err.textContent = 'Please ask them first, then tick the box.'; return; }
      const b = e.currentTarget; b.disabled = true;
      let n;
      try { n = await Live.giveNumber(p, { number: clean, who }); } catch (x) { b.disabled = false; err.textContent = x.message || 'That did not work. Try again.'; return; }
      close(); haptic('success'); after?.();
      if (n?.theirs) numbersSheet(p, after); else toast(`Saved. It opens when ${p.handle} gives one too.`, 4500);
    } }, 'Save this number'),
    h('p', { class: 'muted small' }, 'It is locked on your phone first, so the Sukoon team cannot read it. It is deleted when the conversation ends. No wali is shown it by the app.')),
  { title: 'Share a family number' });
}

// ───────────── how the rishta went (0.16.0, D-111) ─────────────
// What the families block says once both took it to their families.
function rishtaLine(p, r) {
  if (!r || r.state !== 'open') return 'Each wali who stands beside one of you has been told, without names. Speak with your family next.';
  if (r.mine === 'married') return `You told Sukoon you are married. When ${p.handle} says so too, you both continue on the married path of the lessons.`;
  if (r.peerMarried) return `${p.handle} told Sukoon that you are married. Is it so?`;
  if (r.mine === 'waiting') return 'Still talking. Sukoon will ask again in a few days. You can tell us sooner at any time.';
  return 'Your walis have been told. While your families meet, you can tell Sukoon how it went at any time.';
}
// The question itself: married, still talking, or it did not work out (with an optional reason).
function rishtaSheet(p, after) {
  const r = P.path(p.id).rishta || {};
  const tell = async (close, answer, reason) => {
    let got;
    try { got = await Live.tellRishta(p, answer, reason); } catch (e) { return toast(e.message || 'That did not work. Try again.', 4500); }
    close();
    if (got?.state === 'married') { haptic('success'); sfx.bowl(); marriedSheet(p); }
    else if (answer === 'married') toast(`Thank you. When ${p.handle} says so too, you both move to the married path.`, 5000);
    else if (answer === 'waiting') toast('May Allah make it easy. Sukoon will ask again in a few days.', 4500);
    else if (got?.state === 'ended') { sfx.gentle(); endedRishtaSheet(); }
    after?.();
  };
  sheet((close) => h('div', { class: 'sheet-body' },
    h('p', {}, r.peerMarried && r.mine !== 'married'
      ? `${p.handle} told Sukoon that the two of you are married. When you say so too, you both continue on the married path of the lessons, and leave the matrimonial service.`
      : 'Your families have been talking. Where has it led? Your answer helps Sukoon walk with you on the next step.'),
    h('div', { class: 'stack' },
      h('button', { class: 'btn btn-primary', onclick: () => tell(close, 'married') },
        r.peerMarried && r.mine !== 'married' ? 'Yes, we are married' : 'We are married (the nikah is done)'),
      h('button', { class: 'btn btn-quiet', onclick: () => tell(close, 'waiting') }, 'Still talking, or engaged: ask me later'),
      h('button', { class: 'btn-link', onclick: () => { close(); rishtaEndSheet(p, (reason) => tell(() => {}, 'ended', reason)); } }, 'It did not work out')),
    h('p', { class: 'muted small' }, 'Sukoon never rates anyone, and the other person never reads your reason.')),
  { title: 'How is the rishta going?' });
}
function rishtaEndSheet(p, done) {
  let reason = null;
  const opts = Live.RISHTA_REASONS.map(([key, label]) => h('button', { class: 'opt', onclick: () => {
    reason = reason === key ? null : key;
    opts.forEach((b, i) => b.classList.toggle('picked', Live.RISHTA_REASONS[i][0] === reason));
  } }, h('span', { class: 'opt-dot' }), h('span', {}, label)));
  sheet((close) => h('div', { class: 'sheet-body' },
    h('p', {}, `The conversation with ${p.handle} ends for both of you, and your introduction comes to rest. You will not meet again in Explore. ${p.handle} is told kindly that it did not go ahead.`),
    h('p', { class: 'w-q' }, 'If you wish, tell us why (optional)'),
    h('div', { class: 'opts' }, opts),
    h('p', { class: 'muted small' }, 'Only counted, without names, to help Sukoon improve. Never shown to anyone.'),
    h('div', { class: 'stack' },
      h('button', { class: 'btn btn-primary', onclick: () => { close(); done(reason); } }, 'Let Sukoon know'),
      h('button', { class: 'btn btn-quiet', onclick: () => close() }, 'Not now'))),
  { title: 'It did not work out' });
}
// After it ended: Explore can open again, if the person wishes.
function endedRishtaSheet() {
  sheet((close) => h('div', { class: 'sheet-body' },
    h('p', {}, 'Thank you for telling us. What was written for you will reach you. May Allah grant you what is good.'),
    h('ul', { class: 'parting-hope' }, PARTING_HOPE.map((t) => h('li', {}, t))),
    h('div', { class: 'stack' },
      h('button', { class: 'btn btn-primary', onclick: async () => {
        try { await Live.setVisible(true); } catch (e) { return toast(e.message || 'That did not work. Try again from Explore.', 5000); }
        close(); toast('You appear in Explore again.'); go('#explore', true);
      } }, 'Appear in Explore again'),
      h('button', { class: 'btn btn-quiet', onclick: () => { close(); go('#explore', true); } }, 'Not yet'))),
  { title: 'It has come to rest' });
}
// Both said "we are married".
export function marriedSheet(p) {
  sheet((close) => h('div', { class: 'sheet-body center' },
    h('div', { class: 'de-art' }, h('span', { html: lantern('rose', true) }), h('span', { html: lantern('honey', true) })),
    h('p', {}, p ? `Mubarak! You and ${p.handle} are married. Barakallahu lakuma wa baraka alaykuma wa jama‘a baynakuma fi khayr.` : 'Mubarak! You are married. Barakallahu lakuma wa baraka alaykuma wa jama‘a baynakuma fi khayr.'),
    h('p', { class: 'muted small' }, 'You have left the matrimonial service. From now on Sukoon walks with you on the married path: renewing, talking, repair, rights, family, closeness and raising children.'),
    h('button', { class: 'btn btn-primary', onclick: () => { close(); go('#journey', true); refresh(); } }, 'Begin the married path')),
  { title: 'Mubarak' });
}

// ───────────── the question ─────────────
// The real question (D-58): private until both say yes; then each wali who stands beside one of them is told.
function LiveDecide(p) {
  const id = p.id, st = P.path(id);
  if (st.conv?.state !== 'open' || (P.liveTalkedCount(id) < 7 && !st.family?.ready)) { go('#chat-' + id, true); return h('section', { class: 'screen' }); }
  const answer = async () => {
    let f;
    try { f = await Live.chooseFamily(p, true); } catch (e) { return toast(e.message || 'That did not work. Try again.', 4500); }
    haptic('success'); sfx.bowl();
    toast(f?.both ? 'You both said yes. Your walis have been told.' : 'Your yes is kept privately.');
    go('#chat-' + id, true);
  };
  return h('section', { class: 'screen decide' },
    clouds(),
    h('header', { class: 'top top-bar' },
      h('button', { class: 'icon-btn', 'aria-label': 'Back', onclick: () => back('#chat-' + id), html: icon('back') }),
      h('span', { class: 'top-title' }, 'The question')),
    h('div', { class: 'scroll' },
      h('div', { class: 'de-art' }, h('span', { html: lantern('rose', true) }), h('span', { html: lantern('lilac', true) })),
      guide(GUIDE.decision),
      spoken(`Do you see ${p.handle} as compatible, and do you wish to take this forward to your families?`, 'h1', 'de-q'),
      h('p', { class: 'muted small center' }, `Your answer is private. ${p.handle} learns it only if theirs is also yes. If both of you say yes, each wali who stands beside one of you is told, without names.`),
      h('div', { class: 'stack' },
        h('button', { class: 'btn btn-primary', onclick: answer }, 'Yes, I do'),
        h('button', { class: 'btn btn-quiet', onclick: () => { toast('There is no clock here. Come back when you are sure.'); back('#chat-' + id); } }, 'I need more time'),
        h('button', { class: 'btn-link', onclick: async () => {
          const parting = await partingSheet(p);
          if (!parting) return;
          try { await Live.endChat(p, parting.reason, parting.share); } catch (e) { return toast(e.message || 'That did not work. Try again.', 4500); }
          sfx.gentle(); toast('You have stepped back'); go('#explore', true);
        } }, 'No. I would like to part with respect'))));
}

export function Decide({ id }) {
  const p = personById(id);
  if (p?.live) return LiveDecide(p);
  if (!p || !P.chatOpen(id) || !P.allTalked(id)) { go(p ? '#mutual-' + id : '#explore', true); return h('section', { class: 'screen' }); }
  return h('section', { class: 'screen decide' },
    clouds(),
    h('header', { class: 'top top-bar' },
      h('button', { class: 'icon-btn', 'aria-label': 'Back', onclick: () => back('#mutual-' + id), html: icon('back') }),
      h('span', { class: 'top-title' }, 'The question')),
    h('div', { class: 'scroll' },
      h('div', { class: 'de-art' }, h('span', { html: lantern('rose', true) }), h('span', { html: lantern('lilac', true) })),
      guide(GUIDE.decision),
      spoken(`Do you see ${p.handle} as your future spouse, and do you wish to move toward marriage with them?`, 'h1', 'de-q'),
      h('p', { class: 'muted small center' }, 'Your answer is private. They learn it only if theirs is also yes. If both of you say yes, the walis are told.'),
      h('div', { class: 'stack' },
        h('button', { class: 'btn btn-primary', onclick: () => { if (P.decide(id, 'yes')) { haptic('success'); sfx.bowl(); go('#mutual-' + id, true); } } }, 'Yes, I do'),
        h('button', { class: 'btn btn-quiet', onclick: () => { toast('There is no clock here. Come back when you are sure.'); back('#mutual-' + id); } }, 'I need more time'),
        h('button', { class: 'btn-link', onclick: async () => {
          if (!(await confirmSheet({ title: 'Part with respect?', body: 'This is a fictional introduction; no one will be notified. In the real service they would be told kindly, with your words if you chose to share them.', yes: 'Part with respect', no: 'Stay' }))) return;
          P.endIntroduction(id); sfx.gentle(); toast('You have stepped back'); go('#explore', true);
        } }, 'No. I would like to part with respect'))));
}
