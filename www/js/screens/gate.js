// The doors before the path (0.4): who is holding the phone, the wali's home, creating the sign-in ID and
// password, and the lock screen. There is no server yet, so the ID signs in to nothing: it is created here
// so the flow, the wording and the on-device encryption can be tried now.
import { h, icon, haptic, toast, confirmSheet, cornerBack, withEye } from '../dom.js';
import * as Push from '../push.js';
import { S, save, adopt, flushSave, keepGuest } from '../store.js';
import { BRAND } from '../content/brand.js';
import { lantern, rosette, spot } from '../art.js';
import { clouds } from '../guide.js';
import { sfx } from '../sound.js';
import { canVault, createVault, unlock, openWithBytes, newId, vaultId, destroyVault, accounts, useAccount, useGuest } from '../vault.js';
import * as Quick from '../quick.js';
import { pinPad } from './quickui.js';
import { firstQuestions } from './firstrun.js';
import { backupNow, restore } from '../backup.js';
import { passwordProblem } from '../password-rules.js';
import { humanCheck } from '../turnstile.js';
import { signUp, signIn, reconnect, pullProfile, pushProfile, syncProfile, ServerError, signedIn, learnAdmin, myDeletion, keepMyAccount, signOut as dropSession } from '../server.js';

const shell = (cls, ...kids) => h('section', { class: 'screen gate ' + cls }, clouds(), h('div', { class: 'scroll gate-body' }, kids));
const withBack = (el, onBack) => { if (onBack) el.prepend(cornerBack(() => { haptic(); onBack(); })); return el; };

// ── 1. Why are you here? (0.14.0, D-104) ──
// First: to learn, or to use the matrimonial service. A learner is then asked whether they are married (the married
// path skips the lessons about choosing a spouse); the matrimonial service asks who is holding the phone, as before.
// el.goBack() steps back inside this screen, and says false on the first question (Android back then leaves the app).
export function RoleChoice(onChosen, onSignIn, start = 'why') {
  let step = start;
  const pick = (role, track = null) => { S.role = role; S.track = track; save(); haptic(); sfx.select(); onChosen(role); };
  const choice = (art, title, sub, onclick) => h('button', { class: 'role', onclick },
    h('span', { class: 'role-art', html: art }), h('span', { class: 'role-main' }, h('b', {}, title), h('small', {}, sub)), h('span', { class: 'row-go', html: icon('next', 20) }));
  const to = (next) => { haptic(); step = next; paint(); };
  const STEPS = {
    why: () => [
      h('div', { class: 'gate-hero' }, h('span', { class: 'gate-lan', html: lantern('honey', true) }),
        h('em', {}, 'Assalamu alaikum'), h('h1', {}, `Welcome to ${BRAND.name}. Why are you here?`)),
      h('div', { class: 'roles' },
        choice(spot('book', 'aqua', true), 'I am here to learn', 'Lessons for a good marriage, before or after the nikah. No matchmaking.', () => to('learn')),
        choice(rosette('Seeker'), 'I am here for the matrimonial service', 'To look for a match, or to stand beside someone as their wali.', () => to('match'))),
      h('button', { class: 'btn-link', onclick: () => onSignIn?.() }, 'I already have a Sukoon ID'),
      h('p', { class: 'hint', html: icon('lock', 14) + '<span>You can change this until you begin. Someone who comes to learn never appears to anyone.</span>' })],
    learn: () => [
      h('div', { class: 'gate-hero' }, h('span', { class: 'gate-lan', html: lantern('rose', true) }),
        h('em', {}, 'To learn'), h('h1', {}, 'Are you married?')),
      h('div', { class: 'roles' },
        choice(lantern('honey', true), 'I am not married yet', 'The seven lights: your intention, yourself, talking, repair, home, faith and the years ahead.', () => pick('learner', 'single')),
        choice(lantern('rose', true), 'I am married', 'Lessons for the marriage you have: renewing it, talking, repair, rights, family and closeness.', () => pick('learner', 'married'))),
      h('p', { class: 'hint', html: icon('lock', 14) + '<span>This stays on this phone. It only chooses your lessons, and you can change it later in Me.</span>' })],
    match: () => [
      h('div', { class: 'gate-hero' }, h('span', { class: 'gate-lan', html: lantern('honey', true) }),
        h('em', {}, 'The matrimonial service'), h('h1', {}, 'Who is holding this phone?')),
      h('div', { class: 'roles' },
        choice(rosette('Seeker'), 'I am looking for a match', 'Prepare yourself, then meet people through what matters to them.', () => pick('seeker')),
        choice(lantern('sage', true), 'I am a wali', 'Someone has asked you to stand beside them. You approve, advise and are kept informed.', () => pick('wali'))),
      h('button', { class: 'btn-link', onclick: () => onSignIn?.() }, 'I already have a Sukoon ID'),
      h('p', { class: 'hint', html: icon('lock', 14) + '<span>You can change this until you begin. A wali never needs to make a profile.</span>' })],
  };
  const body = h('div', { class: 'scroll gate-body' });
  const el = h('section', { class: 'screen gate gate-role' }, clouds(), body);
  let corner = null;
  function paint() {
    corner?.remove(); corner = null;
    if (step !== 'why') { corner = cornerBack(() => el.goBack()); el.prepend(corner); }
    body.replaceChildren(...STEPS[step]());
    body.scrollTop = 0;
  }
  el.goBack = () => { if (step === 'why') return false; to('why'); return true; };
  paint();
  return el;
}

// A learner from 0.14.0 was never asked woman or man. From 0.14.1 (D-108) the owner's totals need it: asked once.
export function GenderAsk(onDone) {
  const pick = (g) => { S.profile.gender = g; save(); haptic(); sfx.select(); if (signedIn()) syncProfile(); onDone(); };
  const choice = (g, title, art) => h('button', { class: 'role', onclick: () => pick(g) },
    h('span', { class: 'role-art', html: art }), h('span', { class: 'role-main' }, h('b', {}, title)), h('span', { class: 'row-go', html: icon('next', 20) }));
  return shell('gate-role',
    h('div', { class: 'gate-hero' }, h('span', { class: 'gate-lan', html: lantern('honey', true) }),
      h('em', {}, 'One quick question'), h('h1', {}, 'Are you a woman or a man?')),
    h('div', { class: 'roles' }, choice('woman', 'I am a woman', lantern('rose', true)), choice('man', 'I am a man', lantern('peri', true))),
    h('p', { class: 'hint', html: icon('lock', 14) + '<span>Only counted in totals, never shown to anyone. If you ever join the matrimonial service, you will not be asked again.</span>' }));
}

// A learner signing in on a new phone, when the saved progress could not come back: which path? (D-104)
export function TrackChoice(onChosen) {
  const el = RoleChoice(onChosen, null, 'learn');
  el.goBack = () => false;
  el.querySelector('.corner-back')?.remove();
  return el;
}

// An account that asked to be deleted is kept 14 days (D-78, 0.9.6). Signing in within them asks: keep it?
// Resolves true when the account is (still) the person's to use, false when they leave it to be deleted.
async function keepIfLeaving() {
  const at = await myDeletion().catch(() => null);
  if (!at) return true;
  const keep = await confirmSheet({ title: 'Keep your account?', body: `You asked to delete this account. It will be deleted for good on ${at.toLocaleDateString([], { dateStyle: 'medium' })}. Keep it, and everything saved comes back. Introductions that came to rest do not come back, and you appear in Explore again only when you choose.`, yes: 'Keep my account', no: 'Let it be deleted' });
  if (!keep) { dropSession(); return false; }
  try { await keepMyAccount(); toast('Your account is kept.'); return true; }
  catch (e) { dropSession(); throw e; }
}

// ── 1b. Coming back on a new phone, or after erasing ──
export function SignIn(onDone, onBack) {
  const id = h('input', { type: 'text', placeholder: 'SK-XXXX-XXXX', maxlength: 14, autocapitalize: 'characters', autocomplete: 'username', 'aria-label': 'Sign-in ID' });
  const pw = h('input', { type: 'password', autocomplete: 'current-password', placeholder: 'Password', 'aria-label': 'Password' });
  const msg = h('p', { class: 'lock-msg', 'aria-live': 'polite' });
  const go = h('button', { class: 'btn btn-primary' }, 'Sign in');
  go.onclick = async () => {
    const who = id.value.trim().toUpperCase();
    if (!/^SK-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(who) || !pw.value) { msg.textContent = 'Enter your ID as SK-XXXX-XXXX, and your password.'; return; }
    // Already on this phone: open its own box with the password, as after a switch.
    if (accounts().includes(who) && vaultId() !== who) { useAccount(who); toast('This ID is already on this phone. Enter its password.'); return onDone(); }
    go.disabled = true; go.textContent = 'Signing in…'; msg.textContent = '';
    try {
      const guest = { ...S, session: null };   // what was on this phone without an ID
      await signIn(who, pw.value);
      if (!(await keepIfLeaving())) { go.disabled = false; go.textContent = 'Sign in'; msg.textContent = 'Not signed in. The account stays set to be deleted.'; return; }
      const session = S.session;
      const mine = await pullProfile();
      await learnAdmin().catch(() => {});
      // The locked copy from the server (D-69): everything this ID had, on the old phone or before the app was removed.
      go.textContent = 'Bringing back your progress…';
      let restored = null;
      try { restored = await restore(pw.value, who); }
      catch (e) { toast(e.kind === 'locked' ? 'Your saved progress could not be opened with this password. Starting from your profile.' : 'Your saved progress could not be fetched now. Starting from your profile.', 5000); }
      if (restored) { adopt(restored); S.session = session; keepGuest(guest); }
      S.role = mine?.role || S.role || 'seeker';
      if (mine?.handle) S.profile.handle = mine.handle;
      if (mine?.gender) S.profile.gender = mine.gender;
      if (S.role !== 'learner') S.track = null;   // the married path is only for a learner (D-104)
      S.onboarded = (restored && S.onboarded) || (S.role === 'seeker' && !!mine?.handle && !!mine?.gender) || (S.role === 'learner' && !!mine?.handle);
      S.keyAsked = true; S.account = { id: who, pending: false };
      if (restored) { flushSave(); toast('Welcome back. Your progress is here again.'); }
      else { await createVault(pw.value, who, JSON.stringify(S)); backupNow(); }
      sfx.good(); onDone();
      const typed = pw.value;
      setTimeout(() => firstQuestions(typed).catch(() => {}), 400);   // a PIN, then notifications (0.10.4)
    } catch (e) { go.disabled = false; go.textContent = 'Sign in'; msg.textContent = e instanceof ServerError ? e.message : 'Something went wrong. Please try again.'; }
  };
  return shell('gate-lock',
    h('div', { class: 'gate-hero' }, h('span', { class: 'gate-lan', html: lantern('lilac', true) }), h('em', {}, BRAND.name), h('h1', {}, 'Sign in with your ID')),
    h('p', { class: 'prose-s' }, 'Your progress comes back from the server: your lessons, cards, answers and journal. It was kept there locked with your password, so only your password opens it.'),
    h('div', { class: 'wali-form' }, h('label', {}, h('span', {}, 'Your sign-in ID'), id), h('label', {}, h('span', {}, 'Your password'), withEye(pw)), msg, go),
    h('button', { class: 'btn-link', onclick: onBack }, 'Back'));
}

// ── 2. The wali's home: see wali.js (0.8.7) ──
export { WaliHome } from './wali.js';

// ── 3. Your sign-in ID and password ──
export function CreateKey(onDone, role = 'seeker', onBack) {
  let id = newId();
  const idText = h('b', {}, id);
  // The check that a person is creating this account (D-99). Usually invisible; Cloudflare may ask for one tap.
  const checkBox = h('div', { class: 'human-check' }), check = humanCheck(checkBox);
  const p1 = h('input', { type: 'password', autocomplete: 'new-password', placeholder: 'At least 8 characters', 'aria-label': 'Password' });
  const p2 = h('input', { type: 'password', autocomplete: 'new-password', placeholder: 'Once more', 'aria-label': 'Repeat password' });
  const sure = h('input', { type: 'checkbox' });
  const go = h('button', { class: 'btn btn-primary' }, 'Lock my app');
  go.onclick = async () => {
    const weak = passwordProblem(p1.value, id);   // D-97
    if (weak) return toast(weak);
    if (p1.value !== p2.value) return toast('The two passwords are not the same.');
    if (!sure.checked) return toast('Please confirm that you understand what a forgotten password means.');
    go.disabled = true; go.textContent = 'Locking…';
    const again = (text) => { go.disabled = false; go.textContent = 'Lock my app'; check.reset(); toast(text); };
    try {
      // 1. the account on the server: needs a connection and the Turnstile check (D-99; no more accounts made offline)
      try { await signUp(id, p1.value, await check.get(20000)); await pushProfile(role); }
      catch (e) {
        if (e instanceof ServerError && e.kind === 'taken') {   // this ID was just taken by someone else: very rare
          id = newId(); idText.textContent = id;
          return again('That ID was just taken by someone else. Here is a new one: write it down, then press Lock my app again.');
        }
        if (e instanceof ServerError && e.kind === 'offline') return again('Creating an account needs a connection. Connect to the internet, then try again.');
        return again(e.message || 'The account could not be created.');
      }
      // 2. the lock on this phone
      S.keyAsked = true; S.account = { id, pending: false };
      await createVault(p1.value, id, JSON.stringify(S));
      backupNow();
      haptic('success'); sfx.good(); toast('Account created, and locked with your password.');
      onDone();
      const typed = p1.value;
      setTimeout(() => firstQuestions(typed).catch(() => {}), 400);   // a PIN, then notifications (0.10.4)
    } catch { go.disabled = false; go.textContent = 'Lock my app'; toast('This device could not lock the app. You can try again from Me.'); }
  };
  return withBack(shell('gate-key',
    h('div', { class: 'gate-hero' }, h('span', { class: 'gate-art', html: spot('arches', 'lilac') }),
      h('em', {}, 'One last thing'), h('h1', {}, 'Your key to this app')),
    h('p', { class: 'prose-s' }, 'We do not ask for your email or phone number. You sign in with an ID that says nothing about you, and a password only you know.'),
    h('div', { class: 'key-id' }, h('small', {}, 'Your sign-in ID'), idText, h('span', {}, 'Write it down. It is also shown in Me.')),
    h('div', { class: 'wali-form' },
      h('label', {}, h('span', {}, 'Choose a password'), withEye(p1)),
      h('label', {}, h('span', {}, 'Repeat it'), withEye(p2)),
      h('label', { class: 'pledge' }, sure, h('span', {}, 'I understand: this password also locks everything the app keeps on this phone. If I forget it, that data cannot be recovered by anyone.')),
      checkBox, go),
    h('button', { class: 'btn-link', onclick: () => { S.keyAsked = true; save(); onDone(); } }, 'Not now'),
    h('p', { class: 'hint', html: icon('info', 14) + '<span>This creates your account on the server (needs a connection) and locks this phone. Only your chosen name and the card you share are sent. A quick check by Cloudflare makes sure a person, not a program, is creating it; signing in is never checked.</span>' })), onBack);
}

// ── 4. Locked ──
export function Lock(onOpen) {
  const id = vaultId();
  const pw = h('input', { type: 'password', autocomplete: 'current-password', placeholder: 'Password', 'aria-label': 'Password' });
  const msg = h('p', { class: 'lock-msg', 'aria-live': 'polite' });
  const go = h('button', { class: 'btn btn-primary' }, 'Unlock');
  // What happens once the box is open. With the password, a lost server sign-in is made again; with a PIN or a
  // fingerprint there is no password to sign in with, so the app carries on with the sign-in it kept.
  const opened = (password) => {
    sfx.good(); onOpen();
    const was = signedIn();
    (async () => {
      if (password) { try { await reconnect(password); } catch { return; } }
      if (!signedIn()) return;
      if (!(await keepIfLeaving().catch(() => false))) return;
      await syncProfile();
      learnAdmin().catch(() => {});
      backupNow();
      Push.resume().catch(() => {});   // notifications for this account, if it had them on
      if (!was && signedIn()) onOpen();
    })();
    setTimeout(() => firstQuestions(password).catch(() => {}), 400);   // a PIN (D-93), then notifications, once each
  };
  const open = async () => {
    if (!pw.value) return;
    go.disabled = true; go.textContent = 'Unlocking…'; msg.textContent = '';
    try { adopt(await unlock(pw.value)); opened(pw.value); }
    catch { go.disabled = false; go.textContent = 'Unlock'; msg.textContent = 'That password does not open this app.'; pw.select(); }
  };
  go.onclick = open;
  pw.addEventListener('keydown', (e) => { if (e.key === 'Enter') open(); });
  const passwordForm = h('div', { class: 'wali-form' }, h('label', {}, h('span', {}, 'Your password'), withEye(pw)), msg, go);

  // Quick unlock (D-93): a PIN pad, and the fingerprint, when this account set them on this phone.
  const st = Quick.status(id);
  const quick = h('div', { class: 'quick-lock', hidden: true });
  const qmsg = h('p', { class: 'lock-msg', 'aria-live': 'polite' });
  const toPassword = (why) => { quick.hidden = true; passwordForm.hidden = false; usePw.hidden = true; if (why) msg.textContent = why; setTimeout(() => pw.focus(), 50); };
  const withBytes = async (bits) => { adopt(await openWithBytes(bits)); opened(null); };
  const bio = st.bio ? async () => {
    qmsg.textContent = '';
    try { await withBytes(await Quick.openBio(id)); }
    catch (e) { qmsg.textContent = e.message || 'Fingerprint not checked.'; if (!Quick.status(id).pin) toPassword(e.message); }
  } : null;
  const pad = pinPad(async (pin) => {
    qmsg.textContent = '';
    try { await withBytes(await Quick.openPin(id, pin)); }
    catch (e) {
      pad.shake();
      if (e.kind === 'locked' || e.kind === 'lost' || e.kind === 'off') return toPassword(e.message);
      qmsg.textContent = e.message || 'That PIN is not right.';
    }
  }, { bio, label: 'PIN' });
  const usePw = h('button', { class: 'btn-link', onclick: () => toPassword('') }, 'Use my password instead');
  usePw.hidden = true;
  if (st.pin || st.bio) {
    Quick.available().then((av) => {
      if (!av.pin) return;                        // a browser: the password only
      quick.hidden = false; passwordForm.hidden = true; usePw.hidden = false;
      if (st.pin) quick.append(h('p', { class: 'muted quick-say' }, 'Enter your PIN'), pad, qmsg);
      else quick.append(h('button', { class: 'btn btn-primary', onclick: bio, html: icon('finger', 20) + '<span>Use my fingerprint</span>' }), qmsg);
      if (bio) setTimeout(bio, 350);              // the fingerprint check opens by itself
      else setTimeout(() => pad.focus(), 50);
    });
  }
  return shell('gate-lock',
    h('div', { class: 'gate-hero' }, h('span', { class: 'gate-lan', html: lantern('lilac', true) }),
      h('em', {}, BRAND.name), h('h1', {}, 'Welcome back')),
    h('div', { class: 'key-id' }, h('small', {}, 'Signed in as'), h('b', {}, id || '')),
    quick, passwordForm, usePw,
    h('button', { class: 'btn-link', onclick: async () => {
      if (!(await confirmSheet({ title: 'Erase this app’s data?', body: 'Without the password, nothing saved for this ID can be read, on this phone or in the copy on the server, by you or by us. Erasing removes this ID from this phone so you can start again. This cannot be undone. Other accounts on this phone are not touched.', yes: 'Erase and start again', no: 'Keep trying', danger: true }))) return;
      await Quick.clear(id, { keepOffered: false }); destroyVault(); location.hash = ''; location.reload();
    } }, 'I forgot my password'),
    h('button', { class: 'btn-link', onclick: () => { useAccount(null); location.hash = ''; location.reload(); } }, 'Use another account'));
}
// ── 5. Several accounts on this phone (D-70): who is using the app now? ──
export function Accounts(onChosen, onSignIn) {
  const pick = (id) => { haptic(); useAccount(id); onChosen(); };
  const row = (id) => h('div', { class: 'role' },
    h('button', { class: 'role-main', style: 'background:none;border:0;padding:0;text-align:start;font:inherit;color:inherit;cursor:pointer;flex:1', onclick: () => pick(id) }, h('b', {}, id), h('small', {}, 'Kept on this phone, locked with its password')),
    h('button', { class: 'btn-link', 'aria-label': 'Remove ' + id + ' from this phone', onclick: async () => {
      if (!(await confirmSheet({ title: `Remove ${id} from this phone?`, body: 'Its data on this phone is deleted. If it has a copy on the server, signing in again with its ID and password brings it back.', yes: 'Remove from this phone', no: 'Keep it', danger: true }))) return;
      await Quick.clear(id, { keepOffered: false }); destroyVault(id); onChosen();
    } }, 'Remove'));
  return shell('gate-role',
    h('div', { class: 'gate-hero' }, h('span', { class: 'gate-lan', html: lantern('honey', true) }),
      h('em', {}, BRAND.name), h('h1', {}, 'Who is using the app?')),
    h('div', { class: 'roles' }, accounts().map(row)),
    h('button', { class: 'btn btn-primary', onclick: () => onSignIn?.() }, 'Sign in with another ID'),
    h('button', { class: 'btn-link', onclick: () => { useGuest(); onChosen(); } }, 'Continue without an ID'),
    h('p', { class: 'hint', html: icon('lock', 14) + '<span>Each account keeps its own progress on this phone, locked with its own password. Nobody can open another person’s.</span>' }));
}
export { canVault };
