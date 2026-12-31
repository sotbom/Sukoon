// The account on this phone: save, lock, switch, sign out, change or remove the password, delete.
// Used by Settings › Account and lock (settings.js) and by the wali's Settings (wali.js).

import * as Quick from '../quick.js';
import { offerAfterPassword } from './quickui.js';
import { h, go, toast, confirmSheet, refresh, sheet, withEye } from '../dom.js';
import { S, resetAll, flushSave } from '../store.js';
import { hasVault, vaultId, removeVault, settled, lockNow } from '../vault.js';
import { backupNow } from '../backup.js';
import { changePassword } from '../password.js';
import { forgetPushToken, deleteMyAccount } from '../server.js';
import * as Live from '../live.js';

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

export function backupLine() {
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

// Remove the password: the app's data is kept unencrypted on this phone again.
export async function removePassword() {
  if (!(await confirmSheet({ title: 'Remove the password?', body: 'The app’s data will be stored unencrypted on this phone again, and your sign-in ID is discarded.', yes: 'Remove it', no: 'Keep it', danger: true }))) return;
  S.session = null; // signed out of the server: its session is never kept unencrypted
  await Quick.clear(vaultId(), { keepOffered: false });
  await removeVault(JSON.stringify(S)); toast('Password removed'); refresh();
}

// Save the locked copy on the server now, instead of waiting for the app to go to the background.
export async function saveNow() {
  const ok = await backupNow({ force: true });
  toast(ok ? 'Saved. Your progress is safe on the server.' : 'Not saved now. Check your connection; it will be tried again.'); refresh();
}

// Start again on this phone. A copy on the server and other accounts are not touched.
export async function eraseAll() {
  if (!(await confirmSheet({ title: 'Erase everything?', body: hasVault() ? 'This account’s progress, answers and journal will be removed from this device. A copy saved on the server comes back if you sign in again. Other accounts on this phone are not touched.' : 'Your progress, answers and journal will be removed from this device. This cannot be undone.', yes: 'Erase everything', danger: true }))) return;
  if (S.session && S.live?.visible) { try { await Live.setVisible(false); } catch { /* offline: the card stays until the next sign-in */ } }
  resetAll(); go('#journey', true); refresh();
}
