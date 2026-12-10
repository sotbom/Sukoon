// The doors before the path (0.4): who is holding the phone, the wali's home, creating the sign-in ID and
// password, and the lock screen. There is no server yet, so the ID signs in to nothing: it is created here
// so the flow, the wording and the on-device encryption can be tried now.
import { h, icon, haptic, toast, confirmSheet, sheet, cornerBack } from '../dom.js';
import { receiptLinesFrom } from '../live.js';
import * as Push from '../push.js';
import { S, save, adopt, flushSave, keepGuest } from '../store.js';
import { BRAND } from '../content/brand.js';
import { GUIDE, wardLabel, OTHER_PERSON } from '../content/together.js';
import { lantern, rosette, spot } from '../art.js';
import { guide, clouds } from '../guide.js';
import { sfx } from '../sound.js';
import { canVault, createVault, unlock, newId, vaultId, destroyVault, accounts, useAccount, useGuest } from '../vault.js';
import { backupNow, restore } from '../backup.js';
import { signUp, signIn, reconnect, pullProfile, pushProfile, syncProfile, ServerError, signedIn, acceptInvite, myWards, waliRequests, answerRequest, wardNews, myReceipts } from '../server.js';

const shell = (cls, ...kids) => h('section', { class: 'screen gate ' + cls }, clouds(), h('div', { class: 'scroll gate-body' }, kids));
const withBack = (el, onBack) => { if (onBack) el.prepend(cornerBack(() => { haptic(); onBack(); })); return el; };

// ── 1. Who is holding this phone? ──
export function RoleChoice(onChosen, onSignIn) {
  const pick = (role) => { S.role = role; save(); haptic(); sfx.select(); onChosen(role); };
  const choice = (role, art, title, sub) => h('button', { class: 'role', onclick: () => pick(role) },
    h('span', { class: 'role-art', html: art }), h('span', { class: 'role-main' }, h('b', {}, title), h('small', {}, sub)), h('span', { class: 'row-go', html: icon('next', 20) }));
  return shell('gate-role',
    h('div', { class: 'gate-hero' }, h('span', { class: 'gate-lan', html: lantern('honey', true) }),
      h('em', {}, 'Assalamu alaikum'), h('h1', {}, `Welcome to ${BRAND.name}. Who is holding this phone?`)),
    h('div', { class: 'roles' },
      choice('seeker', rosette('Seeker'), 'I am looking for a match', 'Prepare yourself, then meet people through what matters to them.'),
      choice('wali', lantern('sage', true), 'I am a wali', 'Someone has asked you to stand beside them. You approve, advise and are kept informed.')),
    h('button', { class: 'btn-link', onclick: () => onSignIn?.() }, 'I already have a Sukoon ID'),
    h('p', { class: 'hint', html: icon('lock', 14) + '<span>You can change this until you begin. A wali never needs to make a profile.</span>' }));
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
      const session = S.session;
      const mine = await pullProfile();
      // The locked copy from the server (D-69): everything this ID had, on the old phone or before the app was removed.
      go.textContent = 'Bringing back your progress…';
      let restored = null;
      try { restored = await restore(pw.value, who); }
      catch (e) { toast(e.kind === 'locked' ? 'Your saved progress could not be opened with this password. Starting from your profile.' : 'Your saved progress could not be fetched now. Starting from your profile.', 5000); }
      if (restored) { adopt(restored); S.session = session; keepGuest(guest); }
      S.role = mine?.role || S.role || 'seeker';
      if (mine?.handle) S.profile.handle = mine.handle;
      if (mine?.gender) S.profile.gender = mine.gender;
      S.onboarded = (restored && S.onboarded) || (S.role === 'seeker' && !!mine?.handle && !!mine?.gender);
      S.keyAsked = true; S.account = { id: who, pending: false };
      if (restored) { flushSave(); toast('Welcome back. Your progress is here again.'); }
      else { await createVault(pw.value, who, JSON.stringify(S)); backupNow(); }
      sfx.good(); onDone();
    } catch (e) { go.disabled = false; go.textContent = 'Sign in'; msg.textContent = e instanceof ServerError ? e.message : 'Something went wrong. Please try again.'; }
  };
  return shell('gate-lock',
    h('div', { class: 'gate-hero' }, h('span', { class: 'gate-lan', html: lantern('lilac', true) }), h('em', {}, BRAND.name), h('h1', {}, 'Sign in with your ID')),
    h('p', { class: 'prose-s' }, 'Your progress comes back from the server: your lessons, cards, answers and journal. It was kept there locked with your password, so only your password opens it.'),
    h('div', { class: 'wali-form' }, h('label', {}, h('span', {}, 'Your sign-in ID'), id), h('label', {}, h('span', {}, 'Your password'), pw), msg, go),
    h('button', { class: 'btn-link', onclick: onBack }, 'Back'));
}

// A copy shared by the person a wali stands beside (D-59): text only, no names.
function readCopy(who, copy) {
  const lines = receiptLinesFrom(copy.lines);
  sheet(() => h('div', { class: 'sheet-body copy' },
    h('p', { class: 'muted small' }, `${who} chose to share this with you. Please keep it private.`),
    !lines.length && h('p', { class: 'muted' }, 'There is nothing left to read in this copy.'),
    h('div', { class: 'copy-lines' }, lines.map((l) => h('div', { class: 'copy-line' + (l.mine ? ' mine' : '') },
      h('b', {}, l.mine ? who : 'A potential spouse'), h('p', {}, l.text))))), { title: 'A shared conversation' });
}

// ── 2. The wali's home ──
export function WaliHome(onSwitch, onBack) {
  const live = signedIn();
  // Not signed in to the server: with an account, sign in again with the app's password; without one, make it.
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
      return h('div', { class: 'wali-form' }, h('label', {}, h('span', {}, 'Your password'), pw), go);
    })());
  const makeKey = !live && !S.account?.id && canVault() && h('button', { class: 'btn btn-primary', onclick: () => { S.keyAsked = false; save(); onSwitch(); } }, 'Create my sign-in ID');
  const code = h('input', { type: 'text', placeholder: 'Invitation code', maxlength: 24, autocapitalize: 'characters', 'aria-label': 'Invitation code' });
  const list = h('div', { class: 'wali-live', 'aria-live': 'polite' });
  const say = (cls, text) => { list.textContent = ''; list.append(h('p', { class: cls }, text)); };
  const answer = async (id, response) => {
    try { await answerRequest(id, response); haptic('success'); sfx.good(); toast(response === 'approved' ? 'Approved. They can talk now.' : 'Recorded. They will be told.'); load(); }
    catch (e) { toast(e.message || 'Could not reach the server.'); }
  };
  const load = async () => {
    if (!live) return;
    say('muted', 'Loading…');
    try {
      const wards = await myWards(), reqs = await waliRequests();
      const news = await wardNews().catch(() => []);   // needs script 05; older servers simply have no news
      const copies = await myReceipts().catch(() => []);
      list.textContent = '';
      if (!wards.length) return say('muted', 'No one is linked to you yet. Enter the code they sent you.');
      for (const w of wards) {
        const mine = reqs.filter((r) => r.link_id === w.link_id), who = wardLabel(w.relation, w.gender);
        list.append(h('div', { class: 'mu-card' },
          h('h2', {}, who), h('p', { class: 'muted small' }, 'You are their wali. Be patient with them: good things take time, and your du’a carries them further than you know.'),
          news.filter((n) => n.link_id === w.link_id && n.kind === 'families').map((n) => h('div', { class: 'wreq news' },
            h('p', { class: 'prose-s' }, `${who} and ${OTHER_PERSON} both wish to take this forward to the families.`),
            h('p', { class: 'muted small' }, `Told on ${new Date(n.at).toLocaleDateString()}. Please speak with them about the next step.`))),
          copies.filter((c) => c.link_id === w.link_id).map((c) => h('div', { class: 'wreq news' },
            h('p', { class: 'prose-s' }, `${who} shared a copy of a conversation with you.`),
            h('p', { class: 'muted small' }, `Shared on ${new Date(c.shared_at).toLocaleDateString()}. No names are shown.`),
            h('button', { class: 'btn btn-quiet', onclick: () => readCopy(who, c) }, 'Read the copy'))),
          !mine.length && h('p', { class: 'muted small' }, 'No requests yet.'),
          mine.map((r) => h('div', { class: 'wreq' },
            h('p', { class: 'prose-s' }, `${who} asks your approval to talk with ${OTHER_PERSON}.`),
            r.status === 'pending'
              ? [h('button', { class: 'btn btn-primary', onclick: () => answer(r.id, 'approved') }, 'I approve this conversation'), h('button', { class: 'btn btn-quiet', onclick: () => answer(r.id, 'declined') }, 'I do not approve')]
              : [h('p', { class: 'muted small' }, r.status === 'approved' ? 'You approved this conversation.' : 'You did not approve this conversation.'),
                h('button', { class: 'btn-link', onclick: () => answer(r.id, r.status === 'approved' ? 'declined' : 'approved') }, r.status === 'approved' ? 'Withdraw my approval' : 'Approve after all')]))));
      }
    } catch (e) { say('lock-msg', e.message || 'Could not reach the server.'); }
  };
  const open = async () => {
    if (!code.value.trim()) return toast('Enter the code from the invitation.');
    if (!signedIn()) return toast(S.account?.id ? 'Sign in again first (above), then enter the code.' : 'Create your sign-in ID first (the button above), then enter the code.', 4200);
    try { await acceptInvite(code.value.trim()); code.value = ''; haptic('success'); sfx.good(); toast('Invitation accepted'); load(); }
    catch (e) { toast(e.message || 'Could not reach the server.'); }
  };
  const sample = h('div', { class: 'mu-card', hidden: true },
    h('h2', {}, 'A sample request'),
    h('p', { class: 'prose-s' }, 'Your daughter asks your approval to talk with a potential spouse. They have walked seven lights together: seven written answers each, opened together. Both wish to talk further.'),
    h('ul', { class: 'bullets' }, ['You approve a conversation, not a marriage.', 'Be patient: let them come to know each other at their own pace, and keep them in your du’a.', 'You are told if both of them wish to move toward marriage, and you can withdraw approval at any time.'].map((t) => h('li', {}, t))));
  load();
  return withBack(shell('gate-wali',
    h('div', { class: 'gate-hero' }, h('span', { class: 'gate-lan', html: lantern('sage', true) }),
      h('em', {}, `${BRAND.name} for families`), h('h1', {}, 'You have been asked to stand beside someone.')),
    guide(GUIDE.forWali),
    again, makeKey,
    h('div', { class: 'wali-form' }, h('label', {}, h('span', {}, 'Invitation code'), code),
      h('button', { class: 'btn btn-primary', onclick: open }, 'Open the invitation')),
    live && h('button', { class: 'btn btn-quiet', onclick: load }, 'Check for new requests'),
    live && Push.availableNow() && !Push.isOn() && h('button', { class: 'btn btn-quiet', onclick: async (e) => {
      const ok = await Push.turnOn(() => load()).catch(() => false);
      toast(ok ? 'You will be told on this phone when there is news. No names are shown.' : 'Notifications were not allowed. You can allow them in Android settings.', 4200);
      if (ok) e.target.remove();
    } }, 'Tell me on this phone when there is news'),
    list,
    !live && h('button', { class: 'btn btn-quiet', onclick: () => { sample.hidden = false; sample.scrollIntoView({ behavior: 'smooth', block: 'start' }); } }, 'Prototype: see a sample request'),
    sample,
    !live && !S.account && h('button', { class: 'btn-link', onclick: () => { S.role = 'seeker'; save(); onSwitch(); } }, 'I am here to look for a match instead')), onBack);
}

// ── 3. Your sign-in ID and password ──
export function CreateKey(onDone, role = 'seeker', onBack) {
  const id = newId();
  const p1 = h('input', { type: 'password', autocomplete: 'new-password', placeholder: 'At least 8 characters', 'aria-label': 'Password' });
  const p2 = h('input', { type: 'password', autocomplete: 'new-password', placeholder: 'Once more', 'aria-label': 'Repeat password' });
  const sure = h('input', { type: 'checkbox' });
  const go = h('button', { class: 'btn btn-primary' }, 'Lock my app');
  go.onclick = async () => {
    if (p1.value.length < 8) return toast('Use at least 8 characters.');
    if (p1.value !== p2.value) return toast('The two passwords are not the same.');
    if (!sure.checked) return toast('Please confirm that you understand what a forgotten password means.');
    go.disabled = true; go.textContent = 'Locking…';
    try {
      // 1. the account on the server (needs a connection; if there is none it is created at the next unlock)
      let made = false;
      try { await signUp(id, p1.value); await pushProfile(role); made = true; }
      catch (e) { if (!(e instanceof ServerError) || e.kind !== 'offline') { go.disabled = false; go.textContent = 'Lock my app'; return toast(e.message || 'The account could not be created.'); } }
      // 2. the lock on this phone
      S.keyAsked = true; S.account = { id, pending: !made };
      await createVault(p1.value, id, JSON.stringify(S));
      if (made) backupNow();
      haptic('success'); sfx.good(); toast(made ? 'Account created, and locked with your password.' : 'Locked on this phone. Your account will be created when you are next online.');
      onDone();
    } catch { go.disabled = false; go.textContent = 'Lock my app'; toast('This device could not lock the app. You can try again from Me.'); }
  };
  return withBack(shell('gate-key',
    h('div', { class: 'gate-hero' }, h('span', { class: 'gate-art', html: spot('arches', 'lilac') }),
      h('em', {}, 'One last thing'), h('h1', {}, 'Your key to this app')),
    h('p', { class: 'prose-s' }, 'We do not ask for your email or phone number. You sign in with an ID that says nothing about you, and a password only you know.'),
    h('div', { class: 'key-id' }, h('small', {}, 'Your sign-in ID'), h('b', {}, id), h('span', {}, 'Write it down. It is also shown in Me.')),
    h('div', { class: 'wali-form' },
      h('label', {}, h('span', {}, 'Choose a password'), p1),
      h('label', {}, h('span', {}, 'Repeat it'), p2),
      h('label', { class: 'pledge' }, sure, h('span', {}, 'I understand: this password also locks everything the app keeps on this phone. If I forget it, that data cannot be recovered by anyone.')),
      go),
    h('button', { class: 'btn-link', onclick: () => { S.keyAsked = true; save(); onDone(); } }, 'Not now'),
    h('p', { class: 'hint', html: icon('info', 14) + '<span>This creates your account on the server (needs a connection) and locks this phone. Only your chosen name and the card you share are sent.</span>' })), onBack);
}

// ── 4. Locked ──
export function Lock(onOpen) {
  const pw = h('input', { type: 'password', autocomplete: 'current-password', placeholder: 'Password', 'aria-label': 'Password' });
  const msg = h('p', { class: 'lock-msg', 'aria-live': 'polite' });
  const go = h('button', { class: 'btn btn-primary' }, 'Unlock');
  const open = async () => {
    if (!pw.value) return;
    go.disabled = true; go.textContent = 'Unlocking…'; msg.textContent = '';
    try {
      adopt(await unlock(pw.value)); sfx.good(); onOpen();
      // If the server sign-in was lost (or never made), the same password signs in again. Then the screen
      // is drawn once more, so a wali's screen finds its sign-in.
      const was = signedIn();
      const finish = async () => {
        try { await reconnect(pw.value); } catch { return; }
        await syncProfile();
        backupNow();
        Push.resume().catch(() => {});   // notifications for this account, if it had them on
        if (!was && signedIn()) onOpen();
      };
      finish();
    }
    catch { go.disabled = false; go.textContent = 'Unlock'; msg.textContent = 'That password does not open this app.'; pw.select(); }
  };
  go.onclick = open;
  pw.addEventListener('keydown', (e) => { if (e.key === 'Enter') open(); });
  return shell('gate-lock',
    h('div', { class: 'gate-hero' }, h('span', { class: 'gate-lan', html: lantern('lilac', true) }),
      h('em', {}, BRAND.name), h('h1', {}, 'Welcome back')),
    h('div', { class: 'key-id' }, h('small', {}, 'Signed in as'), h('b', {}, vaultId() || '')),
    h('div', { class: 'wali-form' }, h('label', {}, h('span', {}, 'Your password'), pw), msg, go),
    h('button', { class: 'btn-link', onclick: async () => {
      if (!(await confirmSheet({ title: 'Erase this app’s data?', body: 'Without the password, nothing saved for this ID can be read, on this phone or in the copy on the server, by you or by us. Erasing removes this ID from this phone so you can start again. This cannot be undone. Other accounts on this phone are not touched.', yes: 'Erase and start again', no: 'Keep trying', danger: true }))) return;
      destroyVault(); location.hash = ''; location.reload();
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
      destroyVault(id); onChosen();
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
