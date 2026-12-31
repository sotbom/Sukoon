// Warnings and suspensions, shown to the person (0.10.2, D-92).
// A warning or a suspension takes the whole screen: its sign drops from the top, and where it lands the colour
// spreads until it fills the screen (light yellow for a warning, deep red for a suspension). Then the words.
// It is shown when it happens while the app is open (checked every minute, and at once when a notification
// arrives), and at every new start of the app while a suspension lasts. A warning is shown until "I understand".
// The rules (who is suspended, until when) are the database's (22_standing.sql); the app only asks and shows.
// The person never learns who reported them, which admin acted, or the admin's reason.

import { h, icon, go, haptic, toast, refresh } from './dom.js';
import { S } from './store.js';
import { signedIn, myWarnings, seenWarning, myStanding } from './server.js';
import { vaultLocked } from './vault.js';
import { sfx } from './sound.js';
import { learnTeam } from './notices.js';
import { forgetMine } from './photo.js';
import { parts, dayText, whenText, standingFrom, warningFrom } from './standing-words.js';
import { sideSheet } from './screens/side.js';

let standing = { suspended: false };
let shownFor = '';          // the suspension already shown in this start of the app ("uid:since")
let busy = false, open = false;

export const current = () => standing;
export const suspended = () => !!standing.suspended && (!standing.until || standing.until > Date.now());

const WARN_SIGN = `<svg viewBox="0 0 96 96" aria-hidden="true"><path class="tk-shape" d="M42.8 12.6a6 6 0 0 1 10.4 0l36.1 63.1A6 6 0 0 1 84.1 84.7H11.9a6 6 0 0 1-5.2-9z"/><path class="tk-mark" d="M48 35v23"/><circle class="tk-dot" cx="48" cy="69" r="4"/></svg>`;
const BAN_SIGN = `<svg viewBox="0 0 96 96" aria-hidden="true"><path class="tk-shape" d="M33 6h30l27 27v30L63 90H33L6 63V33z"/><path class="tk-mark" d="M48 26v30"/><circle class="tk-dot" cx="48" cy="69" r="4.5"/></svg>`;

// The full-screen layer. kind: 'warn' | 'ban'. body: the elements under the title. Resolves when it closes.
function takeover(kind, { title, lead, body = [], button, label }) {
  return new Promise((resolve) => {
    const app = document.getElementById('app');
    const id = 'tk-title-' + Date.now();
    let closed = false;
    const close = (after) => {
      if (closed) return;
      closed = true;
      layer.classList.add('tk-out');
      setTimeout(() => { layer.remove(); resolve(after); }, 380);
    };
    const btn = h('button', { class: 'btn tk-btn', onclick: () => button.onclick(close) }, button.text);
    const layer = h('div', { class: `takeover tk-${kind}`, role: 'alertdialog', 'aria-modal': 'true', 'aria-labelledby': id },
      h('div', { class: 'tk-veil' }),
      h('div', { class: 'tk-wash' }),
      h('div', { class: 'tk-body' },
        h('div', { class: 'tk-sign', html: kind === 'ban' ? BAN_SIGN : WARN_SIGN }),
        h('small', { class: 'tk-label tk-rise' }, label),
        h('h2', { class: 'tk-title tk-rise', id }, title),
        lead && h('p', { class: 'tk-lead tk-rise' }, lead),
        ...body.map((b) => { b.classList.add('tk-rise'); return b; }),
        h('div', { class: 'tk-foot tk-rise' }, btn)));
    app.append(layer);
    // the colour spreads from where the sign lands
    const sign = layer.querySelector('.tk-sign');
    layer.style.setProperty('--tk-at', `50% ${Math.round(sign.offsetTop + sign.offsetHeight / 2)}px`);
    requestAnimationFrame(() => layer.classList.add('tk-go'));
    setTimeout(() => { haptic('medium'); sfx.gentle(); }, 560);          // the moment the sign lands
    setTimeout(() => { try { btn.focus({ preventScroll: true }); } catch { /* focus is a nicety */ } }, 1500);
    layer.close = close;
  });
}

// Four tiles that count down to `until`. When it reaches zero, onEnd() runs once.
function countdown(until, onEnd) {
  const tile = (k, word) => h('div', { class: 'tk-tile' }, h('b', { data: { k } }, '0'), h('small', {}, word));
  const el = h('div', { class: 'tk-count', role: 'timer', 'aria-live': 'off' },
    tile('d', 'days'), tile('h', 'hours'), tile('m', 'minutes'), tile('s', 'seconds'));
  let ended = false;
  const paint = () => {
    const left = until - Date.now();
    const p = parts(left);
    for (const k of ['d', 'h', 'm', 's']) el.querySelector(`[data-k="${k}"]`).textContent = k === 'd' ? String(p[k]) : String(p[k]).padStart(2, '0');
    if (left <= 0 && !ended) { ended = true; clearInterval(timer); onEnd?.(); }
    if (!el.isConnected && el.dataset.shown) clearInterval(timer);
  };
  const timer = setInterval(paint, 1000);
  paint();
  requestAnimationFrame(() => { el.dataset.shown = '1'; });
  return el;
}

function showSuspension(st) {
  const body = [];
  if (st.until) {
    body.push(h('p', { class: 'tk-small' }, 'Time left'));
    body.push(countdown(st.until, () => { check({ force: true }); }));
    body.push(h('p', { class: 'tk-small' }, `It ends by itself on ${whenText(st.until)}.`));
  } else {
    body.push(h('p', { class: 'tk-small tk-strong' }, 'This suspension lasts until the Sukoon team lifts it.'));
    if (st.deletedAfter) body.push(h('p', { class: 'tk-small' }, `If it is not lifted by ${dayText(st.deletedAfter)}, the account and everything in it are deleted.`));
  }
  body.push(h('div', { class: 'tk-keeps' },
    h('p', {}, h('span', { html: icon('lock', 16) }), ' Closed: Explore, interest and conversations.'),
    h('p', {}, h('span', { html: icon('check', 16) }), ' Still open: your lessons, review and journal.')));
  // Your side (0.11.0, D-96): once per suspension, while it lasts.
  let side = null;
  if (st.appeal) body.push(h('p', { class: 'tk-small' }, st.appeal === 'answered' ? 'Your side was answered: see your inbox, at the top of Me.' : 'Your side was sent. The team will answer you in the app.'));
  else {
    body.push(h('p', { class: 'tk-small' }, 'If you think this is a mistake, you can give your side once.'));
    body.push(h('button', { class: 'btn tk-side', onclick: () => side?.() }, 'Give my side'));
  }
  const layer = takeover('ban', {
    label: 'Sukoon',
    title: 'Your account is suspended',
    lead: st.until ? 'For a while, you cannot meet or talk with people here.' : 'For now, you cannot meet or talk with people here.',
    body,
    button: { text: 'Continue to learning', onclick: (close) => { close(); if (S.role === 'seeker') go('#journey', true); } },
  });
  side = () => { document.querySelector('.takeover.tk-ban')?.close?.(); layer.then(() => sideSheet({ suspension: true })); };
  return layer;
}

function showWarnings(raw) {
  const list = raw.map(warningFrom).filter(Boolean);
  const warnings = list.filter((w) => w.kind === 'warning');
  let reply = null;
  const cards = list.map((w) => h('article', { class: 'tk-msg' + (w.kind === 'note' ? ' tk-note' : '') },
    h('small', {}, new Date(w.at).toLocaleDateString([], { dateStyle: 'medium' })),
    h('p', {}, w.message),                                    // the admin's words: text only, never HTML
    w.canReply && h('button', { class: 'btn-link tk-side', onclick: () => reply?.(w) }, 'Give my side')));
  const seen = () => Promise.all(list.map((w) => seenWarning(w.id).catch(() => {})));
  const layer = takeover('warn', {
    label: 'A message from Sukoon',
    title: !warnings.length ? (list.length > 1 ? `${list.length} messages from Sukoon` : 'A message from Sukoon') : warnings.length > 1 ? `You got ${warnings.length} warnings` : 'You got a warning',
    body: [...cards, warnings.length
      ? h('p', { class: 'tk-small' }, 'This comes from the people who look after Sukoon, after a report or something they noticed. Please take it to heart. If it happens again, the account can be suspended. If you think it is a mistake, you can give your side once, now or later from your inbox, at the top of Me.')
      : h('p', { class: 'tk-small' }, 'You can read it again in your inbox, at the top of Me.')],
    button: { text: warnings.length ? 'I understand' : 'Thank you', onclick: async (close) => { await seen(); close(); } },
  });
  reply = async (w) => { await seen(); document.querySelector('.takeover.tk-warn')?.close?.(); layer.then(() => sideSheet({ warning: w })); };
  return layer;
}

// Ask the server, then show what is new. Safe to call often: it does nothing while a screen is showing.
export async function check({ force = false } = {}) {
  if (busy || open || vaultLocked() || !S.onboarded || !signedIn()) return;
  busy = true;
  try {
    const was = standing;
    let raw = null;
    try { raw = await myStanding(); } catch { raw = null; }
    if (raw) standing = standingFrom(raw);
    const key = (S.session?.uid || '') + ':' + (standing.since || '');
    if (was.suspended && !standing.suspended && raw) { shownFor = ''; toast('Your suspension has ended. Explore and conversations are open again.', 6000); refresh(); }
    if (standing.suspended && (shownFor !== key || force)) {
      shownFor = key;
      open = true;
      refresh();                                               // Explore and the tab bar show it too
      await showSuspension(standing);
      open = false;
    }
    let list = [];
    try { const all = await myWarnings(); learnTeam(all); list = all.filter((w) => !w.seen_at); } catch { list = []; }
    if (list.length) { forgetMine(); open = true; await showWarnings(list); open = false; }
  } finally { busy = false; open = false; }
}

// For tests and the browser check: show a screen without a server.
export const preview = { suspension: (st) => showSuspension(st), warnings: (list) => showWarnings(list) };
