// Boot, routing, tab bar, mist between screens, and the thin bridge to Android (back button, haptics).

import { Lock, RoleChoice, TrackChoice, GenderAsk, WaliHome, CreateKey, SignIn, Accounts } from './screens/gate.js';
import { syncProfile, signedIn } from './server.js';
import * as Standing from './standing.js';
import { canVault, hasVault, vaultLocked, seal, destroyVault, choosing, vaultId, settled } from './vault.js';
import * as Quick from './quick.js';
import { backupNow } from './backup.js';
import { useVault, flushSave } from './store.js';
import { h, $, icon, toast, sheet, noteRoute, go, back, canGoBack, closeTopSheet, closeAllSheets, setNativeHaptics } from './dom.js';
import { S, save, exploreOpen, dueCards, litCount, learner } from './store.js';
import { Welcome } from './screens/welcome.js';
import { Journey } from './screens/journey.js';
import { Lesson } from './screens/lesson.js';
import { Light } from './screens/light.js';
import { Review } from './screens/review.js';
import { Explore, Person } from './screens/explore.js';
import { Mutual, Wali, Chat, Decide, marriedSheet } from './screens/together.js';
import { Taaruf } from './screens/taaruf.js';
import { initSound, sfx } from './sound.js';
import { Journal, Entry } from './screens/journal.js';
import { Photos } from './screens/photos.js';
import { Profile, ProspectPreview } from './screens/profile.js';
import { Me, Card, About } from './screens/me.js';
import { Settings, leftSettings } from './screens/settings.js';
import { NoticesScreen } from './screens/notices.js';
import { Admin } from './screens/admin.js';
import { Cnic } from './screens/cnic.js';
import * as Notices from './notices.js';
import * as Push from './push.js';
import * as Live from './live.js';
import * as Privacy from './privacy.js';
import * as Sky from './sky.js';
import * as Update from './update.js';
import { personById } from './content/people.js';

// Updates (D-109): tell the updater at once that this version started, or it goes back to the previous one.
Update.ready();
// Before the app restarts into an update: everything saved on the phone, and the locked copy sent (at most 5 seconds).
Update.beforeRestart(async () => { flushSave(); await Promise.race([backupNow(), new Promise((r) => setTimeout(r, 5000))]); });

const TABS = [
  ['journey', 'Path', 'lantern'],
  ['review', 'Review', 'cards'],
  ['explore', 'Explore', 'compass'],
  ['journal', 'Journal', 'journal'],
  ['me', 'Me', 'me'],
];
const ROUTES = { journey: Journey, review: Review, explore: Explore, journal: Journal, me: Me, lesson: Lesson, light: Light, person: Person, mutual: Mutual, entry: Entry, card: Card, about: About, taaruf: Taaruf, wali: Wali, chat: Chat, decide: Decide, profile: Profile, preview: ProspectPreview, photos: Photos, notices: NoticesScreen, admin: Admin, settings: Settings, cnic: Cnic };
const isTab = (name) => TABS.some((t) => t[0] === name);
// A learner (D-104) has no Explore, no card, no wali and no conversation: these screens send them to the path.
const MATCHING = new Set(['explore', 'person', 'mutual', 'taaruf', 'wali', 'chat', 'decide', 'profile', 'preview', 'photos', 'card']);
const myTabs = () => (learner() ? TABS.filter((t) => t[0] !== 'explore') : TABS);

const view = $('#view');
const tabs = $('#tabs');
let current = null, currentName = '', lastDepth = 0;

// Screens are addressed as #name or #name-id (for example #lesson-niyyah-1), plain ASCII only.
function parse() {
  const hash = location.hash.replace(/^#\/?/, '');
  const cut = hash.indexOf('-');
  const name = cut < 0 ? hash : hash.slice(0, cut);
  return { name: ROUTES[name] ? name : 'journey', id: cut < 0 ? null : decodeURIComponent(hash.slice(cut + 1)) };
}

function paintTabs(name) {
  const chatId = Live.openChatId();
  tabs.replaceChildren(...myTabs().map(([id, label, ic]) => {
    const due = id === 'review' ? dueCards().length : 0, fresh = id === 'me' ? Notices.unread() : 0, team = id === 'me' ? Notices.teamUnread() : 0;
    // In a conversation (0.8.8, D-73) Explore is paused, so its place becomes the conversation itself, with the unread count.
    if (id === 'explore' && chatId && !Standing.suspended()) {
      const n = Live.unreadCount(chatId);
      return h('button', { class: 'tab tab-chat', 'aria-label': n ? `Conversation, ${n} unread` : 'Conversation', onclick: () => go('#chat-' + chatId) },
        h('span', { class: 'tab-ic', html: icon('chat', 23) }),
        h('span', { class: 'tab-l' }, 'Chat'),
        n > 0 && h('span', { class: 'tab-count', 'aria-hidden': 'true' }, n > 99 ? '99+' : String(n)));
    }
    return h('button', {
      class: 'tab' + (id === name ? ' on' : ''), 'aria-current': id === name ? 'page' : null,
      onclick: () => go('#' + id, true),
    },
      h('span', { class: 'tab-ic', html: icon(ic, 23) }),
      h('span', { class: 'tab-l' }, label),
      id === 'explore' && (!exploreOpen() || Standing.suspended()) && h('span', { class: 'tab-lock', html: icon('lock', 10) }),
      due > 0 && id !== name && h('span', { class: 'tab-dot', 'aria-label': `${due} cards to review` }),
      team > 0 ? h('span', { class: 'tab-dot red', 'aria-label': 'A message from Sukoon' })
        : fresh > 0 && h('span', { class: 'tab-dot', 'aria-label': `${fresh} new notices` }));
  }));
}

let signingIn = false; // the 'I already have an ID' screen is showing
// One step back from the first screens (0.8.5), so a wrong tap never traps anyone. null where there is no way back.
let startBack = null;
const toRoles = () => { S.role = null; S.track = null; S.keyAsked = false; save(); render(); };
function render({ soft = false } = {}) {
  if (!soft) closeAllSheets();
  Sky.refresh();   // after the lock opens, or another region is chosen
  const keep = soft && current ? current.querySelector('.scroll, .j-scroll')?.scrollTop : null;
  current?.onHide?.();

  let el, name;
  const begin = () => { if (location.hash === '#journey') render(); else go('#journey', true); };
  startBack = null;
  if (choosing()) {
    // several accounts are kept on this phone and none is open (D-70)
    name = 'welcome';
    if (signingIn) { startBack = () => { signingIn = false; render(); }; el = SignIn(() => { signingIn = false; render(); }, startBack); }
    else el = Accounts(() => render(), () => { signingIn = true; render(); });
  } else if (vaultLocked()) {
    name = 'welcome'; el = Lock(() => render());
  } else if (!S.onboarded && !S.role) {
    name = 'welcome';
    if (signingIn) { startBack = () => { signingIn = false; render(); }; el = SignIn(() => { signingIn = false; render(); }, startBack); }
    else { el = RoleChoice(() => render(), () => { signingIn = true; render(); }); startBack = () => el.goBack(); }
  } else if (!S.onboarded && S.role === 'wali' && !S.keyAsked && !hasVault() && canVault()) {
    name = 'welcome'; startBack = toRoles; el = CreateKey(() => render(), 'wali', startBack);
  } else if (!S.onboarded && S.role === 'wali') {
    // with an account the role is fixed on the server, so the way back is only before one exists
    name = 'welcome'; if (!S.account) startBack = toRoles; el = WaliHome(() => render(), startBack);
  } else if (!S.onboarded) {
    name = 'welcome';
    el = Welcome(() => render(), toRoles);
    startBack = () => el.goBack();
  } else if ((S.role === 'seeker' || S.role === 'learner') && !S.keyAsked && !hasVault() && canVault()) {
    // asked once, straight after the welcome; later it lives in Me
    name = 'welcome'; startBack = () => { S.onboarded = false; save(); render(); }; el = CreateKey(begin, S.role, startBack);
  } else if (learner() && !S.profile.gender) {
    // a learner from 0.14.0 was never asked (D-108)
    name = 'welcome'; el = GenderAsk(() => render());
  } else if (learner() && !S.track) {
    // a learner signed in on a new phone and the saved progress did not come back: which path? (D-104)
    name = 'welcome'; el = TrackChoice(() => render());
  } else {
    const r = parse();
    if (learner() && MATCHING.has(r.name)) { r.name = 'journey'; r.id = null; if (location.hash && location.hash !== '#journey') history.replaceState(null, '', '#journey'); }
    name = r.name;
    el = ROUTES[name]({ id: r.id });
  }
  const within = name === 'settings' && currentName === 'settings';   // from one settings page to another: they move by themselves
  if (name !== 'settings') leftSettings();
  const depth = name === 'welcome' || isTab(name) ? 0 : 1;
  if (!soft && !within) el.classList.add(depth > lastDepth ? 'enter-push' : depth < lastDepth ? 'enter-pop' : 'enter-fade');
  lastDepth = depth;
  currentName = name;
  current = el;
  view.replaceChildren(el);
  Privacy.forRoute(name);   // no screenshots of photos, conversations and the admin console (D-100)

  tabs.hidden = depth !== 0 || name === 'welcome';
  if (!tabs.hidden) paintTabs(name);
  if (keep != null) { const sc = el.querySelector('.scroll, .j-scroll'); if (sc) sc.scrollTop = keep; }
  else el.onShown?.();
  // updates with patch notes (D-109): asked once the phone is open (not on the lock or account screens)
  if (!updatesAsked && !choosing() && !vaultLocked()) { updatesAsked = true; setTimeout(() => Update.check(), 2000); }
  // a new sign-in (or another account opened on this phone): ask about warnings and suspensions at once
  const who = name !== 'welcome' && signedIn() ? S.session?.uid || '' : '';
  if (who && who !== lastChecked) { lastChecked = who; setTimeout(checkWarnings, 600); }
}
let lastChecked = '', updatesAsked = false;

window.addEventListener('app:renamed', (e) => toast(`Someone here already uses the name ${e.detail.was}, so you are now ${e.detail.next}. You can choose another in Me.`, 7000));
window.addEventListener('app:storageerror', () => toast('Device storage is unavailable or full. Changes are only in memory; keep the app open.', 6000));
// Mist rolls in, the screen changes underneath it, and the mist clears.
const mist = h('div', { id: 'mist', 'aria-hidden': 'true' }, h('i'), h('i'), h('i'), h('i'), h('i'));
document.getElementById('app').append(mist);
const still = () => document.documentElement.classList.contains('still');
let navToken = 0;
function navigate() {
  noteRoute(location.hash);
  const light = isTab(currentName) && isTab(parse().name);   // from one tab to another: thinner, quicker mist
  const token = ++navToken;
  if (still() || (currentName === 'settings' && parse().name === 'settings')) return render();
  mist.classList.remove('roll');
  void mist.offsetWidth;
  mist.classList.toggle('light', light);
  mist.classList.add('roll');
  sfx.mist();
  setTimeout(() => { if (token === navToken) render(); }, light ? 130 : 200);
}
window.addEventListener('hashchange', navigate);

// A soft ring of light where the finger lands.
document.addEventListener('pointerdown', (e) => {
  const el = e.target.closest?.('.btn, .opt, .pc, .tq-opt, .so-bucket, .row, .ask, .pin, .invite');
  if (!el || el.disabled) return;
  const r = el.getBoundingClientRect();
  el.style.setProperty('--px', e.clientX - r.left + 'px');
  el.style.setProperty('--py', e.clientY - r.top + 'px');
  el.classList.remove('rip');
  void el.offsetWidth;
  el.classList.add('rip');
}, { passive: true });
window.addEventListener('app:refresh', () => render({ soft: true }));

// Keep the layout above the on-screen keyboard where the WebView does not resize by itself.
if (window.visualViewport) {
  const fit = () => document.documentElement.style.setProperty('--vvh', window.visualViewport.height + 'px');
  window.visualViewport.addEventListener('resize', fit);
  fit();
}

// ───────────── Android (Capacitor) ─────────────
// Works without a bundler: use the official runtime if the build copied it in,
// otherwise fall back to the bridge calls it would have made.
async function initNative() {
  const cap = window.Capacitor;
  if (!cap || !(window.androidBridge || cap.isNativePlatform?.())) return;
  let App, Haptics;
  try {
    const core = await import('./vendor/capacitor-core.js');
    App = core.registerPlugin('App');
    Haptics = core.registerPlugin('Haptics');
  } catch {
    if (!cap.nativePromise) return;
    App = {
      addListener: (eventName, cb) => cap.nativeCallback('App', 'addListener', { eventName }, cb),
      minimizeApp: () => cap.nativePromise('App', 'minimizeApp', {}),
    };
    Haptics = { impact: (o) => cap.nativePromise('Haptics', 'impact', o) };
  }
  try {
    App.addListener('backButton', () => {
      if (closeTopSheet()) return;
      if (current?.onBack?.()) return;   // a lesson goes one card back first (D-122)
      if (canGoBack()) return history.back();
      if (isTab(currentName) && currentName !== 'journey') return go('#journey', true);
      if (!isTab(currentName) && currentName !== 'welcome') return back('#journey');
      if (currentName === 'welcome' && startBack && startBack() !== false) return;
      App.minimizeApp?.();
    });
  } catch { /* the system default (leave the app) still works */ }
  setNativeHaptics((kind) => {
    const p = Haptics.impact({ style: kind === 'success' ? 'MEDIUM' : 'LIGHT' });
    if (p && p.catch) p.catch(() => {});
  });
}

// Installable web app: cache files for offline use (skipped inside the Android app).
function initWeb() {
  if (window.Capacitor || !('serviceWorker' in navigator) || !/^https:|^http:\/\/localhost/.test(location.href)) return;
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

Sky.startSky();
document.documentElement.classList.toggle('still', !!S.settings.calm || window.matchMedia('(prefers-reduced-motion: reduce)').matches);
useVault({ has: hasVault, locked: vaultLocked, seal, destroy: destroyVault });
// Notices inside the app (D-60): checked on opening, every minute while open, and on coming back to the app.
let lightsTold = false;
async function checkNotices() {
  if (vaultLocked() || !S.onboarded || S.role !== 'seeker') return;
  let fresh = [];
  // My lights (D-102): told to the server once per opening, and again whenever another light is lit.
  if (Live.active() && (!lightsTold || (S.access && S.access.lights < litCount()))) {
    const was = JSON.stringify(S.access);
    try { await Live.syncLights(); lightsTold = true; } catch { /* offline: next time */ }
    if (JSON.stringify(S.access) !== was && !tabs.hidden) paintTabs(currentName);
  }
  try { fresh = await Notices.pull(); } catch { return; /* offline: next time */ }
  // After the families met (D-111): the other person may have completed "we are married" while this phone was away.
  const rishta = await Live.checkRishta().catch(() => null);
  if (rishta?.married) { go('#journey', true); setTimeout(() => marriedSheet(null), 400); return; }
  const today = new Date().toDateString();
  if (rishta?.due?.length && S.flags.rishtaToldOn !== today && !location.hash.startsWith('#chat-')) {
    S.flags.rishtaToldOn = today; save();
    fresh = [{ text: 'How is the rishta going? Open your conversation to tell Sukoon.', href: '#chat-' + rishta.due[0] }, ...fresh];
  }
  // the messenger tab's count (D-73): bring the open conversation up to date, unless it is on screen (it polls itself)
  const chatId = Live.openChatId(), p = chatId && personById(chatId);
  if (p?.live && location.hash !== '#chat-' + chatId) await Live.pullChat(p).catch(() => {});
  const here = location.hash;
  const show = fresh.filter((n) => n.href !== here && currentName !== 'notices');
  if (show.length) toast(show.length > 1 ? `${show.length} new notices. See your inbox, at the top of Me.` : show[0].text, 4200);
  showInbox();
}
// The inbox on Me and the dot on its tab, whenever something new has come (D-120).
const showInbox = () => { if (!tabs.hidden) paintTabs(currentName); current?.onInbox?.(); };
window.addEventListener('app:inbox', showInbox);
setInterval(checkNotices, 60000);
// Warnings and suspensions take the whole screen (D-92, www/js/standing.js): checked on opening, after a sign-in,
// every minute while open, when a notification arrives, and on coming back to the app.
const checkWarnings = () => Standing.check().catch(() => {});
setInterval(checkWarnings, 60000);
// Notifications while the app is closed (D-62): a tap opens the right place; a push while open refreshes the notices.
const openFromPush = (kind) => {
  if (kind === 'warning' || kind === 'suspended') { checkWarnings(); return; }
  if (S.role === 'wali') return render();
  go(kind === 'review' ? '#review' : '#notices');
};
window.addEventListener('app:push', () => { checkNotices(); checkWarnings(); });
setTimeout(() => { Push.resume(openFromPush).catch(() => {}); }, 2000);
setTimeout(checkNotices, 1500);
setTimeout(checkWarnings, 2500);
// With quick unlock on (D-93), coming back after 5 minutes away locks the app: the PIN or fingerprint opens it.
let hiddenAt = 0;
const LOCK_AFTER = 5 * 60000;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { hiddenAt = Date.now(); flushSave(); syncProfile(); backupNow(); return; }
  const st = vaultId() && !vaultLocked() ? Quick.status(vaultId()) : null;
  if (st && (st.pin || st.bio) && hiddenAt && Date.now() - hiddenAt > LOCK_AFTER) { settled().then(() => { location.hash = ''; location.reload(); }); return; }
  checkNotices(); checkWarnings(); Push.seen();
  if (updatesAsked) Update.check();   // after six hours away it asks the server again (update.js)
});
setTimeout(() => Push.seen(), 2500);   // opening the app starts the message count on notifications again (D-74)
// The locked copy on the server (D-69): sent when the app goes to the background, and every few minutes if anything changed.
setInterval(() => backupNow(), 5 * 60000);
initSound();
noteRoute(location.hash);
render();
initNative().catch(() => {});
try { initWeb(); } catch { /* optional */ }
document.documentElement.classList.add('ready');
