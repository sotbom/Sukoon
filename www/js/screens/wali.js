// The wali's home (0.8.7, D-71): four tabs, and what matters most glows in the middle of the screen.
//   Events   — what their son or daughter has asked or decided: a request to talk, "take it to the families".
//   Invite   — the invitation code; swipe up (or tap) to check for new requests.
//   Notices  — everything that happened, newest first, and the conversations shared with them (D-59).
//   Settings — sign-in ID, change password, PIN, switch account, lock, notifications.
// A wali still sees no names and cannot read any conversation unless their own person shares it (D-53, D-59).
// Every rule stays in the database; this screen only asks and shows.
import { h, icon, haptic, toast, sheet, withEye } from '../dom.js';
import { receiptLinesFrom, wardCopies, ensureChatKey } from '../live.js';
import * as Push from '../push.js';
import { S, save } from '../store.js';
import { BRAND } from '../content/brand.js';
import { GUIDE, wardLabel, OTHER_PERSON } from '../content/together.js';
import { lantern } from '../art.js';
import { guide, clouds } from '../guide.js';
import { sfx } from '../sound.js';
import { canVault, hasVault, vaultId, settled } from '../vault.js';
import { reconnect, syncProfile, ServerError, signedIn, acceptInvite, myWards, waliRequests, answerRequest, wardNews } from '../server.js';
import { switchAccount, passwordSheet, signOut, deleteAccount } from './me.js';
import * as Quick from '../quick.js';
import { quickSheet } from './quickui.js';
import { waliEvents } from '../wali-events.js';
import * as Privacy from '../privacy.js';
import * as Update from '../update.js';
import { helpSheet } from './help.js';

const TABS = [['home', 'Events', 'star'], ['invite', 'Invite', 'plus'], ['notices', 'Notices', 'chat'], ['settings', 'Settings', 'me']];
let tab = null;                 // kept while the app is open, so a redraw stays on the same tab
const later = new Set();        // highlights put aside with "Later": they come back the next time the app opens
const day = (t) => new Date(t).toLocaleDateString();

// What this wali has already acknowledged, on this phone: { families: {key: at}, copies: {key: at}, linked }.
const seen = () => {
  const w = S.waliSeen && typeof S.waliSeen === 'object' && !Array.isArray(S.waliSeen) ? S.waliSeen : {};
  for (const k of ['families', 'copies']) if (!w[k] || typeof w[k] !== 'object') w[k] = {};
  S.waliSeen = w;
  return w;
};

// A copy shared by the person a wali stands beside (D-59): text only, no names.
export function readCopy(who, copy) {
  const lines = receiptLinesFrom(copy.lines);
  const release = Privacy.hold();   // no screenshots of a shared conversation (D-100)
  sheet(() => h('div', { class: 'sheet-body copy' },
    h('p', { class: 'muted small' }, `${who} chose to share this with you. Please keep it private.`),
    !lines.length && h('p', { class: 'muted' }, copy.unreadable
      ? 'This copy was locked for a key this phone no longer has. Ask them to share it again.' : 'There is nothing left to read in this copy.'),
    h('div', { class: 'copy-lines' }, lines.map((l) => h('div', { class: 'copy-line' + (l.mine ? ' mine' : '') },
      h('b', {}, l.mine ? who : 'A potential spouse'), h('p', {}, l.text))))), { title: 'A shared conversation', onDismiss: release });
}

const ASK = (who) => `${who} asks your approval to talk with ${OTHER_PERSON}.`;
const FAMILIES = (who) => `${who} and ${OTHER_PERSON} both wish to take this forward to the families.`;

export function WaliHome(onSwitch, onBack) {
  const live = signedIn();
  if (!tab) tab = live && seen().linked ? 'home' : 'invite';
  let data = { wards: [], reqs: [], news: [], copies: [] }, loaded = false;

  // ── answers ──
  const answer = async (id, response) => {
    try { await answerRequest(id, response); haptic('success'); sfx.good(); toast(response === 'approved' ? 'Approved. They can talk now.' : 'Recorded. They will be told.'); load(); }
    catch (e) { toast(e.message || 'Could not reach the server.'); }
  };
  const acknowledge = (item) => { seen().families[item.key] = Date.now(); save(); paint(); };
  const actions = (item) => item.kind === 'request'
    ? [h('button', { class: 'btn btn-primary', onclick: () => answer(item.r.id, 'approved') }, 'I approve this conversation'),
      h('button', { class: 'btn btn-quiet', onclick: () => answer(item.r.id, 'declined') }, 'I do not approve')]
    : [h('button', { class: 'btn btn-primary', onclick: () => acknowledge(item) }, 'I will speak with them')];
  const glowCard = (item, inSpot) => h('div', { class: 'wl-glow' + (inSpot ? ' in-spot' : ''), role: inSpot ? null : 'region', 'aria-label': inSpot ? null : 'Needs your attention' },
    h('span', { class: 'wl-glow-lan', html: lantern(item.kind === 'request' ? 'honey' : 'sage', true) }),
    h('span', { class: 'wl-glow-tag' }, item.kind === 'request' ? 'Asks for your approval' : 'Taken to the families'),
    h('p', { class: 'wl-glow-text' }, item.kind === 'request' ? ASK(item.who) : FAMILIES(item.who)),
    h('p', { class: 'muted small' }, item.kind === 'request'
      ? `Asked on ${day(item.at)}. You approve a conversation, not a marriage. You can withdraw at any time.`
      : `Told on ${day(item.at)}. Please speak with them about the next step.`),
    h('div', { class: 'wl-glow-acts' }, actions(item)));

  // ── the spotlight: one highlight at a time, in the centre, over everything else ──
  const spot = h('div', { class: 'wl-spot', hidden: true, role: 'dialog', 'aria-modal': 'true', 'aria-label': 'News from your family' });
  const showSpot = (items) => {
    const next = items.find((i) => !later.has(i.key));
    const body = [scroll, bar];
    if (!next) { spot.hidden = true; spot.textContent = ''; body.forEach((b) => b.removeAttribute('aria-hidden')); return; }
    spot.replaceChildren(h('div', { class: 'wl-spot-in' },
      glowCard(next, true),
      h('button', { class: 'btn-link', onclick: () => { later.add(next.key); haptic(); showSpot(items); } }, 'Later')));
    if (spot.hidden) { sfx.good?.(); haptic('success'); }
    spot.hidden = false;
    body.forEach((b) => b.setAttribute('aria-hidden', 'true'));
  };

  // ── not signed in: shown above every tab ──
  const again = !live && S.account?.id && h('div', { class: 'mu-card' },
    h('h2', {}, 'Sign in again'),
    h('p', { class: 'muted small' }, `This phone is no longer signed in as ${S.account.id}. Enter the password you use to open the app.`),
    (() => {
      const pw = h('input', { type: 'password', autocomplete: 'current-password', placeholder: 'Password', 'aria-label': 'Password' });
      const go = h('button', { class: 'btn btn-primary' }, 'Sign in');
      go.onclick = async () => {
        if (!pw.value) return;
        go.disabled = true;
        try { await reconnect(pw.value); await syncProfile(); haptic('success'); toast('Signed in. Now enter the code.'); onSwitch(); }
        catch (e) { go.disabled = false; toast(e instanceof ServerError ? e.message : 'Could not sign in. Please try again.'); }
      };
      return h('div', { class: 'wali-form' }, h('label', {}, h('span', {}, 'Your password'), withEye(pw)), go);
    })());
  const makeKey = !live && !S.account?.id && canVault() && h('button', { class: 'btn btn-primary', onclick: () => { S.keyAsked = false; save(); onSwitch(); } }, 'Create my sign-in ID');

  // ── Events ──
  const highlightsEl = h('div', { class: 'wl-highlights', 'aria-live': 'polite' });
  const wardsEl = h('div', { class: 'wali-live', 'aria-live': 'polite' });
  const sample = h('div', { class: 'mu-card', hidden: true },
    h('h2', {}, 'A sample request'),
    h('p', { class: 'prose-s' }, 'Your daughter asks your approval to talk with a potential spouse. They have walked seven lights together: seven written answers each, opened together. Both wish to talk further.'),
    h('ul', { class: 'bullets' }, ['You approve a conversation, not a marriage.', 'Be patient: let them come to know each other at their own pace, and keep them in your dua.', 'You are told if both of them wish to move toward marriage, and you can withdraw approval at any time.'].map((t) => h('li', {}, t))));
  const home = h('div', { class: 'wl-panel', 'data-tab': 'home' },
    h('div', { class: 'gate-hero wl-hero' }, h('span', { class: 'gate-lan', html: lantern('sage', true) }),
      h('em', {}, `${BRAND.name} for families`), h('h1', {}, 'You have been asked to stand beside someone.')),
    highlightsEl,
    guide(GUIDE.forWali),
    wardsEl,
    live && h('button', { class: 'btn btn-quiet', onclick: () => load() }, 'Check for new requests'),
    !live && h('button', { class: 'btn btn-quiet', onclick: () => { sample.hidden = false; sample.scrollIntoView({ behavior: 'smooth', block: 'start' }); } }, 'Prototype: see a sample request'),
    sample);

  // ── Invite ──
  const code = h('input', { type: 'text', placeholder: 'Invitation code', maxlength: 24, autocapitalize: 'characters', 'aria-label': 'Invitation code' });
  const open = async () => {
    if (!code.value.trim()) return toast('Enter the code from the invitation.');
    if (!signedIn()) return toast(S.account?.id ? 'Sign in again first (above), then enter the code.' : 'Create your sign-in ID first (the button above), then enter the code.', 4200);
    try { await acceptInvite(code.value.trim()); code.value = ''; haptic('success'); sfx.good(); toast('Invitation accepted'); tab = 'home'; await load(); }
    catch (e) { toast(e.message || 'Could not reach the server.'); }
  };
  const linkedEl = h('div', { class: 'wl-linked' });
  const pull = h('button', { class: 'wl-pull', 'aria-label': 'Check for new requests' },
    h('span', { class: 'wl-pull-grip' }), h('span', { html: icon('refresh', 18) }), h('span', {}, 'Swipe up to check for new requests'));
  const checkNew = async () => {
    if (!signedIn()) return toast('Sign in first, then check for requests.');
    pull.classList.add('busy'); haptic();
    await load();
    pull.classList.remove('busy');
    const waiting = waliEvents(data, seen()).highlights.filter((i) => i.kind === 'request');
    sheet((close) => h('div', { class: 'sheet-body' },
      waiting.length ? waiting.map((i) => glowCard(i, false)) : h('p', { class: 'muted' }, 'No new requests. When your son or daughter asks your approval, it appears here and on Events.'),
      h('button', { class: 'btn btn-quiet', onclick: () => { close(); tab = 'home'; paint(); } }, 'Go to Events')), { title: waiting.length ? 'Waiting for your answer' : 'Nothing new' });
  };
  pull.onclick = checkNew;
  const invite = h('div', { class: 'wl-panel', 'data-tab': 'invite' },
    !seen().linked && h('div', { class: 'gate-hero wl-hero' }, h('span', { class: 'gate-lan', html: lantern('sage', true) }),
      h('em', {}, `${BRAND.name} for families`), h('h1', {}, 'You have been asked to stand beside someone.')),
    h('div', { class: 'wl-head' }, h('em', {}, 'Invitation'), h('h2', {}, 'Enter the code they sent you')),
    h('p', { class: 'muted small' }, 'Your son or daughter makes a code in their app and sends it to you. One code links you to one person.'),
    h('div', { class: 'wali-form' }, h('label', {}, h('span', {}, 'Invitation code'), code),
      h('button', { class: 'btn btn-primary', onclick: open }, 'Open the invitation')),
    linkedEl,
    pull);
  // swipe up anywhere on this tab, once it is scrolled to the end
  let y0 = null, x0 = 0;
  invite.addEventListener('touchstart', (e) => { y0 = e.touches[0].clientY; x0 = e.touches[0].clientX; }, { passive: true });
  invite.addEventListener('touchend', (e) => {
    if (y0 == null) return;
    const t = e.changedTouches[0], dy = t.clientY - y0, dx = Math.abs(t.clientX - x0); y0 = null;
    const atEnd = scroll.scrollTop + scroll.clientHeight >= scroll.scrollHeight - 8;
    if (dy < -70 && dx < 60 && atEnd) checkNew();
  });

  // ── Notices ──
  const noticesEl = h('div', { class: 'wl-notices' });
  const notices = h('div', { class: 'wl-panel', 'data-tab': 'notices' },
    h('div', { class: 'wl-head' }, h('em', {}, 'Notices'), h('h2', {}, 'What has happened')),
    noticesEl,
    live && Push.availableNow() && !Push.isOn() && h('button', { class: 'btn btn-quiet', onclick: async (e) => {
      const ok = await Push.turnOn(() => load()).catch(() => false);
      toast(ok ? 'You will be told on this phone when there is news. No names are shown.' : 'Notifications were not allowed. You can allow them in Android settings.', 4200);
      if (ok) e.target.remove();
    } }, 'Tell me on this phone when there is news'));

  // ── Settings ──
  const row = (ic, title, sub, onclick) => h('button', { class: 'row wl-row', onclick },
    h('span', { class: 'row-ic', html: icon(ic, 20) }), h('span', { class: 'row-main' }, h('b', {}, title), sub && h('small', {}, sub)), h('span', { class: 'row-go', html: icon('next', 18) }));
  const settings = h('div', { class: 'wl-panel', 'data-tab': 'settings' },
    h('div', { class: 'wl-head' }, h('em', {}, 'Settings'), h('h2', {}, 'Your account')),
    hasVault()
      ? h('div', { class: 'key-id' }, h('small', {}, 'Your sign-in ID'), h('b', {}, vaultId() || ''), h('span', {}, live ? 'Signed in. Write it down: you need it on a new phone.' : 'Not signed in to the server now.'))
      : h('p', { class: 'muted small' }, 'You have no sign-in ID yet. You need one to accept an invitation.'),
    h('div', { class: 'rows wl-rows' },
      hasVault() && row('lock', 'Change password', 'Signs you in, and opens this app on this phone', () => passwordSheet()),
      // The PIN (D-95, 0.10.5): required, so it can be set or changed here, not turned off.
      hasVault() && Quick.availableNow() && row('lock', Quick.status(vaultId()).pin ? 'Change your PIN' : 'Set your PIN', '4 digits open Sukoon on this phone instead of your password', () => quickSheet()),
      hasVault() && row('refresh', 'Switch account', 'Keep this one locked here, and open another', () => switchAccount()),
      hasVault() && row('shield', 'Lock now', 'Ask for the password before anyone opens it', async () => { await settled(); location.reload(); }),
      hasVault() && row('door', 'Sign out of this phone', 'Your account stays on the server; sign in again any time', () => signOut()),
      row('heart', 'If someone needs help', 'If a person is not safe at home, or is being forced into a marriage', () => helpSheet()),
      S.session && row('trash', 'Delete my account', 'Deleted for good after 14 days. The person you stand beside can invite someone else straight away', () => deleteAccount()),
      Update.available() && row('refresh', 'Check for updates', `Version ${BRAND.version}. See if a newer one is ready`, () => Update.check({ manual: true })),
      !hasVault() && canVault() && row('lock', 'Create my sign-in ID', 'An ID and a password; no email or phone number', () => { S.keyAsked = false; save(); onSwitch(); })),
    !S.account && h('button', { class: 'btn-link', onclick: () => { S.role = 'seeker'; save(); onSwitch(); } }, 'I am here to look for a match instead'),
    h('p', { class: 'fineprint' }, `${BRAND.name} for families, version ${BRAND.version}. You never see names, and you read a conversation only if they share it with you.`));

  // ── the frame ──
  const panels = { home, invite, notices, settings };
  const scroll = h('div', { class: 'scroll gate-body wl-body' }, again, makeKey, home, invite, notices, settings);
  const bar = h('nav', { class: 'wl-tabs', 'aria-label': 'Wali' });
  const el = h('section', { class: 'screen gate gate-wali' }, clouds(), scroll, bar, spot);
  if (onBack) el.prepend(h('button', { class: 'icon-btn corner-back', 'aria-label': 'Back', onclick: () => { haptic(); onBack(); }, html: icon('back') }));

  function paint() {
    const known = seen();
    const { highlights, timeline, unread } = waliEvents(data, known);
    if (tab === 'notices' && unread) {
      for (const i of timeline) if (i.kind === 'copy' && i.fresh) known.copies[i.key] = Date.now();
      save();
    }
    for (const [k, p] of Object.entries(panels)) p.hidden = k !== tab;
    bar.replaceChildren(...TABS.map(([id, label, ic]) => {
      const dot = id === 'home' ? highlights.length : id === 'notices' && tab !== 'notices' ? unread : 0;
      return h('button', { class: 'tab' + (id === tab ? ' on' : ''), 'aria-current': id === tab ? 'page' : null,
        onclick: () => { if (tab === id) return; tab = id; haptic(); sfx.select?.(); paint(); scroll.scrollTop = 0; } },
      h('span', { class: 'tab-ic', html: icon(ic, 22) }), h('span', { class: 'tab-l' }, label),
      dot > 0 && h('span', { class: 'tab-dot' + (id === 'home' ? ' glow' : ''), 'aria-label': id === 'home' ? `${dot} waiting for you` : `${dot} new` }));
    }));
    if (!live || !loaded) return;
    highlightsEl.replaceChildren(...highlights.map((i) => glowCard(i, false)));
    const { wards, reqs } = data;
    wardsEl.textContent = '';
    if (!wards.length) wardsEl.append(h('div', { class: 'mu-card' }, h('p', { class: 'muted' }, 'No one is linked to you yet. Enter the code they sent you.'),
      h('button', { class: 'btn btn-quiet', onclick: () => { tab = 'invite'; paint(); } }, 'Enter an invitation code')));
    for (const w of wards) {
      const who = wardLabel(w.relation, w.gender), answered = reqs.filter((r) => r.link_id === w.link_id && r.status !== 'pending');
      const told = timeline.filter((i) => i.kind === 'families' && i.n.link_id === w.link_id && known.families[i.key]);
      wardsEl.append(h('div', { class: 'mu-card' },
        h('h2', {}, who), h('p', { class: 'muted small' }, 'You are their wali. Be patient with them: good things take time, and your dua helps them more than you know.'),
        told.map((i) => h('div', { class: 'wreq news' }, h('p', { class: 'prose-s' }, FAMILIES(who)), h('p', { class: 'muted small' }, `Told on ${day(i.at)}.`))),
        !answered.length && !told.length && !highlights.some((i) => i.who === who) && h('p', { class: 'muted small' }, 'No requests yet.'),
        answered.map((r) => h('div', { class: 'wreq' },
          h('p', { class: 'prose-s' }, ASK(who)),
          h('p', { class: 'muted small' }, r.status === 'approved' ? 'You approved this conversation.' : 'You did not approve this conversation.'),
          h('button', { class: 'btn-link', onclick: () => answer(r.id, r.status === 'approved' ? 'declined' : 'approved') }, r.status === 'approved' ? 'Withdraw my approval' : 'Approve after all')))));
    }
    linkedEl.replaceChildren(...(wards.length ? [h('p', { class: 'muted small' }, 'You stand beside:'), h('ul', { class: 'bullets' }, wards.map((w) => h('li', {}, wardLabel(w.relation, w.gender))))] : []));
    noticesEl.replaceChildren(...(timeline.length ? timeline.map((i) => h('div', { class: 'wl-note' + (i.kind === 'copy' && i.fresh ? ' fresh' : '') },
      h('span', { class: 'wl-note-ic', html: icon(i.kind === 'copy' ? 'chat' : i.kind === 'families' ? 'heart' : 'seal', 18) }),
      h('div', { class: 'wl-note-main' },
        i.kind === 'copy' ? [h('p', {}, `${i.who} shared a copy of a conversation with you.`), h('small', {}, `Shared on ${day(i.at)}. No names are shown.`),
          h('button', { class: 'btn btn-quiet', onclick: () => readCopy(i.who, i.c) }, 'Read the copy')]
        : i.kind === 'families' ? [h('p', {}, FAMILIES(i.who)), h('small', {}, `Told on ${day(i.at)}.`)]
        : [h('p', {}, ASK(i.who)), h('small', {}, `Asked on ${day(i.at)}. ${i.r.status === 'pending' ? 'Waiting for your answer.' : i.r.status === 'approved' ? 'You approved.' : 'You did not approve.'}`)]))) : [h('p', { class: 'muted small center' }, 'Nothing yet. Requests, news and anything shared with you will appear here.')]));
    showSpot(highlights);
  }

  async function load() {
    if (!signedIn()) return;
    try {
      const [wards, reqs] = [await myWards(), await waliRequests()];
      const news = await wardNews().catch(() => []);     // needs script 05; older servers simply have no news
      await ensureChatKey().catch(() => {});             // private chat (D-87): a copy can be locked for me only once I have a key
      const copies = await wardCopies().catch(() => []);
      data = { wards, reqs, news, copies }; loaded = true;
      const known = seen();
      if (!known.linked && wards.length && tab === 'invite') tab = 'home';
      known.linked = wards.length; save();
      paint();
    } catch (e) { wardsEl.replaceChildren(h('p', { class: 'lock-msg' }, e.message || 'Could not reach the server.')); }
  }

  paint();
  if (live) { wardsEl.append(h('p', { class: 'muted' }, 'Loading…')); load(); }
  return el;
}
