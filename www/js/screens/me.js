// Me: the pseudonym, private progress, the discovery card preview, and prototype controls.

import * as Quick from '../quick.js';
import { quickSheet, offerAfterPassword } from './quickui.js';
import { h, icon, go, back, toast, confirmSheet, refresh, sheet, withEye } from '../dom.js';
import { S, save, resetAll, litCount, lightLit, myCards, flushSave, canAppear, exploreLights, mayUnlock, learner, track, myLights, myLessons } from '../store.js';
import { LIGHTS, scaleSay } from '../content/journey.js';
import { TOPICS, optionLabel, randomHandle } from '../content/people.js';
import { BRAND } from '../content/brand.js';
import { chooseName } from '../components/name-picker.js';
import { narrativePreview } from './profile.js';
import { skyRow } from './sky.js';
import { PAL, rosette, lantern } from '../art.js';
import { taarufByKey, TAARUF } from '../content/taaruf.js';
import { taarufCount, taarufLabel } from './taaruf.js';
import { soundOn, setSound } from '../sound.js';
import { waliSheet, noWaliSheet } from './together.js';
import { helpSheet } from './help.js';
import { canVault, hasVault, vaultId, removeVault, settled, lockNow } from '../vault.js';
import { backupNow } from '../backup.js';
import { changePassword } from '../password.js';
import { forgetPushToken, learnAdmin, signedIn, deleteMyAccount, becomeSeeker, syncProfile } from '../server.js';
import * as Notices from '../notices.js';
import { messagesSheet } from './side.js';
import * as Push from '../push.js';
import * as Live from '../live.js';
import { visibleSheet, privacyList } from './explore.js';
import * as Update from '../update.js';

// Me -> the lock: set one up, lock now, or remove it.
function keySheet() {
  if (!hasVault()) { S.role = S.role || 'seeker'; S.keyAsked = false; save(); refresh(); return; }
  sheet((close) => h('div', { class: 'sheet-body' },
    h('div', { class: 'key-id' }, h('small', {}, 'Your sign-in ID'), h('b', {}, vaultId())),
    h('p', { class: 'muted' }, 'Everything this app keeps on this phone is encrypted with your password. If you forget it, that data cannot be recovered.'),
    h('p', { class: 'muted small' }, backupLine()),
    S.session && h('button', { class: 'btn btn-quiet', onclick: async (e) => {
      e.target.disabled = true;
      const ok = await backupNow({ force: true });
      toast(ok ? 'Saved. Your progress is safe on the server.' : 'Not saved now. Check your connection; it will be tried again.'); close(); keySheet();
    } }, 'Save my progress now'),
    h('button', { class: 'btn btn-primary', onclick: async () => { await settled(); location.reload(); } }, 'Lock now'),
    h('button', { class: 'btn btn-quiet', onclick: () => { close(); quickSheet(); } }, Quick.status(vaultId()).pin ? 'Change your PIN' : 'Set your PIN'),
    h('button', { class: 'btn btn-quiet', onclick: () => passwordSheet() }, 'Change password'),
    h('button', { class: 'btn btn-quiet', onclick: () => switchAccount() }, 'Switch account'),
    h('button', { class: 'btn btn-quiet', onclick: () => signOut() }, 'Sign out of this phone'),
    h('button', { class: 'btn btn-quiet', onclick: async () => {
      if (!(await confirmSheet({ title: 'Remove the password?', body: 'The app’s data will be stored unencrypted on this phone again, and your sign-in ID is discarded.', yes: 'Remove it', no: 'Keep it', danger: true }))) return;
      S.session = null; // signed out of the server: its session is never kept unencrypted
      await Quick.clear(vaultId(), { keepOffered: false });
      await removeVault(JSON.stringify(S)); close(); toast('Password removed'); refresh();
    } }, 'Remove the password'),
    S.session && h('button', { class: 'btn-link danger-link', onclick: () => deleteAccount() }, 'Delete my account')), { title: 'Your key' });
}

// The copy kept on this phone from before the account was made (store.keepGuest) is this person's own, when it
// carries the same chosen name: it goes too, so signing out or deleting leaves nothing of them behind.
function dropOwnGuestCopy() {
  try { const g = JSON.parse(localStorage.getItem('sukoon.state.v1') || 'null'); if (g && g.profile?.handle === S.profile.handle) localStorage.removeItem('sukoon.state.v1'); } catch { /* ignore */ }
}

// Sign out (0.9.2): save the locked copy, then remove this account from this phone. Signing in again brings it back.
export async function signOut() {
  const ok = S.session ? await backupNow({ force: true }) : false;
  const body = ok ? 'Your progress is saved on the server, locked with your password. This account is removed from this phone; sign in with your ID and password to bring it back, here or on another phone.'
    : S.session ? 'Your progress could not be saved to the server just now (check the connection). If you sign out now, what changed since the last save is lost.'
      : 'This account is not on the server yet, so its progress is kept only on this phone. Signing out deletes it.';
  if (!(await confirmSheet({ title: 'Sign out of this phone?', body, yes: 'Sign out', no: 'Stay signed in', danger: !ok }))) return;
  const token = S.push?.token;
  if (token) { try { await forgetPushToken(token); } catch { /* the token is useless without the account on this phone */ } }
  await settled();
  await Quick.clear(vaultId(), { keepOffered: false });
  dropOwnGuestCopy();
  resetAll();   // this account's box goes, and nothing of it stays in memory to be saved again
  location.hash = ''; location.reload();
}

// Delete my account (0.9.2, B-02). From 0.9.6 (D-78, supabase/16_admins_deletion_stars.sql) the server waits
// 14 days: signing in with the same ID and password within them can undo it. Then everything is deleted.
export async function deleteAccount() {
  const yes = await confirmSheet({ title: 'Delete your account?', body: 'You leave Explore at once, your interest is withdrawn, and any introduction or conversation comes to rest; the other person is not told why. The account goes from this phone now. On the server it is kept for 14 days, locked: if you change your mind, sign in with your ID and password within 14 days and choose “Keep my account”. After that, your card, photo, answers, messages and saved progress are deleted for good.', yes: 'Delete my account', no: 'Keep it', danger: true });
  if (!yes) return;
  await backupNow({ force: true }).catch(() => false);   // so that an undo brings everything back
  const token = S.push?.token;
  if (token) { try { await forgetPushToken(token); } catch { /* deleted with the account anyway */ } }
  let at = null;
  try { at = await deleteMyAccount(); }
  catch (e) { return toast(e.message || 'The account could not be deleted. Check the connection and try again.', 5000); }
  await settled();
  dropOwnGuestCopy();
  resetAll();   // this account's box goes, and nothing of it stays in memory to be saved again
  toast(at ? `Your account will be deleted on ${at.toLocaleDateString([], { dateStyle: 'medium' })}. Sign in before then to keep it.` : 'Your account is deleted.', 5000);
  setTimeout(() => { location.hash = ''; location.reload(); }, 900);
}

// Change the password (0.8.7): the server sign-in, this phone's lock and the saved progress change together.
export function passwordSheet() {
  const field = (label, auto) => h('input', { type: 'password', autocomplete: auto, 'aria-label': label });
  const old = field('Current password', 'current-password'), p1 = field('New password', 'new-password'), p2 = field('Repeat new password', 'new-password');
  const msg = h('p', { class: 'lock-msg', 'aria-live': 'polite' });
  sheet((close) => {
    const go = h('button', { class: 'btn btn-primary' }, 'Change password');
    go.onclick = async () => {
      go.disabled = true; go.textContent = 'Changing…'; msg.textContent = '';
      try { await changePassword(old.value, p1.value, p2.value); close(); toast('Password changed. Use the new one from now on, on every phone.', 4200); offerAfterPassword(p1.value).catch(() => {}); }
      catch (e) { go.disabled = false; go.textContent = 'Change password'; msg.textContent = e.message || 'The password could not be changed. Please try again.'; }
    };
    return h('div', { class: 'sheet-body wali-form' },
      h('p', { class: 'muted small' }, 'One password signs you in, opens this app on this phone, and opens your saved progress. All three change together. You need a connection.'),
      h('label', {}, h('span', {}, 'Current password'), withEye(old)),
      h('label', {}, h('span', {}, 'New password (at least 8 characters)'), withEye(p1)),
      h('label', {}, h('span', {}, 'Repeat the new password'), withEye(p2)),
      msg, go);
  }, { title: 'Change password' });
}

function backupLine() {
  if (S.account?.pending || !S.session) return 'Your progress is kept only on this phone until you are signed in to the server.';
  if (!S.backup?.at) return 'Your progress is saved to the server, locked with your password, when you leave the app.';
  return `Your progress was last saved to the server, locked with your password, on ${new Date(S.backup.at).toLocaleString()}. Removing the app or changing phones loses nothing: sign in with your ID and password.`;
}
// Several accounts on one phone (D-70): this account is saved, locked and kept here; another can be opened.
export async function switchAccount() {
  toast('Saving and locking…');
  await backupNow();
  const token = S.push?.token;
  if (token) { try { await forgetPushToken(token); } catch { /* the next account takes the token over anyway */ } delete S.push.token; }
  flushSave();
  await lockNow();
  location.hash = ''; location.reload();
}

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

const toggle = (on, fn, label) => {
  const input = h('input', { type: 'checkbox', class: 'switch', 'aria-label': label });
  input.checked = !!on;
  input.addEventListener('change', () => fn(input.checked));
  return input;
};

// A titled group of rows; nothing at all when every row in it is hidden.
const group = (title, ...rows) => rows.some(Boolean) && h('div', { class: 'block' }, title && h('h2', { class: 'block-h' }, title), h('div', { class: 'rows' }, rows));

export function Me() {
  const stats = [
    [myLessons().filter((l) => S.lessons[l.id]).length, `of ${myLessons().length} steps taken`],
    [S.journal.length, 'private reflections'],
    [myCards().length, 'cards kept'],
  ];
  const el = h('section', { class: 'screen me' },
    h('header', { class: 'top' }, h('h1', {}, 'Me')),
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
      group('',
        // Only the row is hidden here; every admin action is checked by the database (supabase/11_admin.sql).
        S.admin && h('button', { class: 'row', onclick: () => go('#admin') },
          h('span', { class: 'row-ic on', html: icon('shield', 18) }),
          h('span', { class: 'row-main' }, h('b', {}, 'Admin controls'), h('small', {}, 'Overview, cases, people, admins, log and pilot')),
          h('span', { class: 'row-go', html: icon('next', 18) })),
        // A learner (D-104): which path, and the door to the matrimonial service
        learner() && h('button', { class: 'row', onclick: () => pathSheet() },
          h('span', { class: 'row-ic on', html: icon('lantern', 18) }),
          h('span', { class: 'row-main' }, h('b', {}, 'Why you are here: to learn'), h('small', {}, track() === 'married' ? 'The path for married people. Change it here' : 'The path before marriage. Change it, or start looking for a match')),
          h('span', { class: 'row-go', html: icon('next', 18) })),
        !learner() && h('button', { class: 'row', onclick: () => go('#notices') },
          h('span', { class: 'row-ic' + (Notices.unread() ? ' on' : ''), html: icon('bell', 18) }),
          h('span', { class: 'row-main' }, h('b', {}, Notices.unread() ? `Notices (${Notices.unread()} new)` : 'Notices'), h('small', {}, 'Interest, replies, your wali and your daily review')),
          h('span', { class: 'row-go', html: icon('next', 18) })),
        // Warnings and notes from the team, with "Give my side" (0.11.0, D-96).
        Live.active() && h('button', { class: 'row', onclick: () => messagesSheet() },
          h('span', { class: 'row-ic', html: icon('shield', 18) }),
          h('span', { class: 'row-main' }, h('b', {}, 'Messages from Sukoon'), h('small', {}, 'Warnings and notes from the team; give your side')),
          h('span', { class: 'row-go', html: icon('next', 18) })),
        Push.availableNow() && Live.active() && h('button', { class: 'row', onclick: async () => {
          if (Push.isOn()) { await Push.turnOff(); toast('Notifications are off on this phone'); return refresh(); }
          const ok = await Push.turnOn(() => go('#notices')).catch(() => false);
          toast(ok ? 'Notifications are on. They never show a name or a message.' : 'Notifications were not allowed. You can allow them in Android settings.', 4200);
          refresh();
        } },
          h('span', { class: 'row-ic' + (Push.isOn() ? ' on' : ''), html: icon('bell', 18) }),
          h('span', { class: 'row-main' }, h('b', {}, Push.isOn() ? 'Notifications are on' : 'Turn on notifications'),
            h('small', {}, Push.isOn() ? 'Tap to turn them off on this phone' : 'When the app is closed. They never show a name or a message.')),
          h('span', { class: 'row-go', html: icon('next', 18) })),
        ),
      group('Your introduction',
        !learner() && h('button', { class: 'row', onclick: () => go('#taaruf') },
          h('span', { class: 'row-ic on', html: icon('chat', 18) }),
          h('span', { class: 'row-main' }, h('b', {}, S.taaruf.done ? 'Tell me about you, again' : 'Tell me about you'), h('small', {}, `${taarufCount()} of ${TAARUF.length} answered. A short conversation that writes your card.`)),
          h('span', { class: 'row-go', html: icon('next', 18) })),
        ...(learner() ? [] : [['#profile','pen','My introduction & requirements','Write your own words and choose what to share'],['#preview','eye','See my card as others see it','Exactly what another person can read'],['#photos','photo','My photo','Your own photo; shown only when you and one person both agree']].map(([route,ic,title,desc]) => h('button',{class:'row',onclick:()=>go(route)},h('span',{class:'row-ic',html:icon(ic,18)}),h('span',{class:'row-main'},h('b',{},title),h('small',{},desc)),h('span',{class:'row-go',html:icon('next',18)})))),
        !learner() && h('button', { class: 'row', onclick: () => go('#card') },
          h('span', { class: 'row-ic', html: icon('cards', 18) }),
          h('span', { class: 'row-main' }, h('b', {}, 'My discovery card'), h('small', {}, 'What a stranger would see, and nothing more')),
          h('span', { class: 'row-go', html: icon('next', 18) })),
        // In a conversation the switch is not offered at all (D-73); the server refuses it too (script 04).
        Live.active() && Live.openChatId() && h('button', { class: 'row', onclick: () => go('#chat-' + Live.openChatId()) },
          h('span', { class: 'row-ic', html: icon('chat', 18) }),
          h('span', { class: 'row-main' }, h('b', {}, 'Explore is paused'), h('small', {}, 'You are in a conversation. You can appear in Explore again when it ends.')),
          h('span', { class: 'row-go', html: icon('next', 18) })),
        // Appearing in Explore opens after the third light (D-102); the server refuses it before then too.
        Live.active() && !Live.openChatId() && !S.live.visible && !canAppear() && h('div', { class: 'row' },
          h('span', { class: 'row-ic', html: icon('lock', 18) }),
          h('span', { class: 'row-main' }, h('b', {}, 'Visible in Explore'), h('small', {}, `Opens after your third light. You have lit ${exploreLights()} of 7. Until then you can look around Explore, and nobody sees you.`))),
        Live.active() && !Live.openChatId() && (S.live.visible || canAppear()) && h('div', { class: 'row' },
          h('span', { class: 'row-ic' + (S.live.visible ? ' on' : ''), html: icon('compass', 18) }),
          h('span', { class: 'row-main' }, h('b', {}, 'Visible in Explore'), h('small', {}, S.live.visible ? 'Other people here can read your card. Switch off to step out.' : Live.browsing() ? 'Off. You can look around, and nobody can see your card.' : 'Off. Nobody can see your card, and you see nobody.')),
          toggle(S.live.visible, async (v) => {
            if (v) { visibleSheet(() => refresh()); refresh(); return; } // the sheet asks first; the switch settles when it closes
            try { await Live.setVisible(false); toast('You are out of Explore'); } catch (e) { toast(e.message || 'That did not work.'); }
            refresh();
          }, 'Visible in Explore')),
        ),
      group('Safety and account',
        canVault() && h('button', { class: 'row', onclick: () => keySheet() },
          h('span', { class: 'row-ic', html: icon('lock', 18) }),
          h('span', { class: 'row-main' }, h('b', {}, hasVault() ? `Signed in as ${vaultId()}` : 'Lock this app with a password'), h('small', {}, hasVault() ? (S.account?.pending ? 'Locked on this phone. Your account is created when you are next online' : S.session ? 'Account active on the server. Locked with your password. Switch account here' : 'Locked with your password') : 'Get a sign-in ID, create your account and encrypt everything kept on this phone')),
          h('span', { class: 'row-go', html: icon('next', 18) })),
        // The PIN has its own row (0.10.4): inside “Your key” alone, people did not find it. Required from 0.10.5 (D-95).
        hasVault() && Quick.availableNow() && h('button', { class: 'row', onclick: () => quickSheet() },
          h('span', { class: 'row-ic' + (Quick.status(vaultId()).pin ? ' on' : ''), html: icon('finger', 18) }),
          h('span', { class: 'row-main' }, h('b', {}, Quick.status(vaultId()).pin ? 'Change your PIN' : 'Set your PIN'),
            h('small', {}, Quick.status(vaultId()).pin ? 'Your PIN opens Sukoon on this phone. Choose a new one here' : '4 digits open Sukoon on this phone instead of your password')),
          h('span', { class: 'row-go', html: icon('next', 18) })),
        !learner() && S.noWali && h('button', { class: 'row', onclick: () => noWaliSheet() },
          h('span', { class: 'row-ic', html: icon('shield', 18) }),
          h('span', { class: 'row-main' }, h('b', {}, 'Proceeding without a wali'), h('small', {}, 'Your reason and your pledges. Read them, change them or take them back')),
          h('span', { class: 'row-go', html: icon('next', 18) })),
        !learner() && S.wali && h('button', { class: 'row', onclick: () => waliSheet() },
          h('span', { class: 'row-ic', html: icon('shield', 18) }),
          h('span', { class: 'row-main' }, h('b', {}, 'My wali'), h('small', {}, `${S.wali.name}, ${S.wali.relation.toLowerCase()}. See, change or remove this contact`)),
          h('span', { class: 'row-go', html: icon('next', 18) })),
        h('button', { class: 'row', onclick: () => helpSheet() },
          h('span', { class: 'row-ic', html: icon('heart', 18) }),
          h('span', { class: 'row-main' }, h('b', {}, 'If you need help'), h('small', {}, 'If you are not safe at home, or are being forced into a marriage')),
          h('span', { class: 'row-go', html: icon('next', 18) })),
        h('button', { class: 'row', onclick: () => go('#about') },
          h('span', { class: 'row-ic', html: icon('info', 18) }),
          h('span', { class: 'row-main' }, h('b', {}, 'About this prototype'), h('small', {}, 'What works, what does not yet, and our promises to you')),
          h('span', { class: 'row-go', html: icon('next', 18) })),
        Update.available() && h('button', { class: 'row', onclick: () => Update.check({ manual: true }) },
          h('span', { class: 'row-ic', html: icon('refresh', 18) }),
          h('span', { class: 'row-main' }, h('b', {}, 'Check for updates'), h('small', {}, `Version ${BRAND.version}. See if a newer one is ready, and what is new`)),
          h('span', { class: 'row-go', html: icon('next', 18) }))),
      h('div', { class: 'block feel' },
        h('h2', { class: 'block-h' }, 'How it feels'),
        h('div', { class: 'rows' },
          skyRow(),
          h('label', { class: 'row' },
            h('span', { class: 'row-main' }, h('b', {}, 'Sound'), h('small', {}, 'Soft tones on each touch, and a bowl when a lantern is lit')),
            toggle(soundOn(), (v) => { setSound(v); }, 'Sound')),
          h('label', { class: 'row' },
            h('span', { class: 'row-main' }, h('b', {}, 'Stillness'), h('small', {}, 'Fewer animations and no mist between screens')),
            toggle(S.settings.calm, (v) => { S.settings.calm = v; save(); document.documentElement.classList.toggle('still', v); }, 'Reduce motion')))),
      h('div', { class: 'block demo' },
        h('h2', { class: 'block-h' }, 'Prototype controls'),
        // Only for admins and testers (D-102): an admin marks a tester in Admin › People. The server checks it too.
        mayUnlock() && h('label', { class: 'row' },
          h('span', { class: 'row-main' }, h('b', {}, 'Unlock everything'), h('small', {}, S.admin ? 'Open all lessons and all of Explore. For admins and testers only' : 'You are a tester: open all lessons and all of Explore')),
          toggle(!!S.demo.unlockAll, async (v) => {
            try { await Live.setUnlock(v); toast(v ? 'Everything is unlocked' : 'Back to the normal order'); }
            catch (e) { S.demo.unlockAll = false; save(); toast(e.message || 'That did not work.'); }
            refresh();
          }, 'Unlock everything')),
        !learner() && h('label', { class: 'row' },
          h('span', { class: 'row-main' }, h('b', {}, 'Automatic sample responses'), h('small', {}, 'When on, sample people answer by themselves after a moment. When off, nothing happens until you press a “Prototype: simulate” control')),
          toggle(!!S.demo.auto, (v) => { S.demo.auto = v; save(); toast(v ? 'Sample people now answer by themselves' : 'Nothing answers by itself now'); }, 'Automatic sample responses')),
        Live.active() && h('label', { class: 'row' },
          h('span', { class: 'row-main' }, h('b', {}, 'Show fictional sample people'), h('small', {}, 'In Explore, under the real people. They are made up, and answer only if “Automatic sample responses” is on')),
          toggle(!!S.demo.samples, (v) => { S.demo.samples = v; save(); refresh(); }, 'Show fictional sample people')),
        !learner() && h('button', { class: 'row', onclick: () => { S.demo.dayOffset = (S.demo.dayOffset || 0) + 1; save(); toast('Explore now shows tomorrow’s introductions'); } },
          h('span', { class: 'row-main' }, h('b', {}, 'Jump to tomorrow'), h('small', {}, 'See the next set of introductions'))),
        h('button', { class: 'row danger', onclick: async () => {
          if (!(await confirmSheet({ title: 'Erase everything?', body: hasVault() ? 'This account’s progress, answers and journal will be removed from this device. A copy saved on the server comes back if you sign in again. Other accounts on this phone are not touched.' : 'Your progress, answers and journal will be removed from this device. This cannot be undone.', yes: 'Erase everything', danger: true }))) return;
          if (S.session && S.live?.visible) { try { await Live.setVisible(false); } catch { /* offline: the card stays until the next sign-in */ } }
          resetAll(); go('#journey', true); refresh();
        } }, h('span', { class: 'row-main' }, h('b', {}, 'Erase everything on this device'), h('small', {}, 'Start again from the welcome screen')))),
      h('p', { class: 'fineprint' }, `${BRAND.name} prototype ${BRAND.version}. Working title.`)));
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
