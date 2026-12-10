// THE LOCKED COPY ON THE SERVER (0.8.6, D-69).
// Everything the app keeps on this phone (lessons, answers, cards, journal, paths) is sealed with the person's
// password, on the phone, and the sealed copy is kept on the server. Removing the app, updating it, or moving to
// a new phone then loses nothing: signing in with the same ID and password opens the copy again.
// The server cannot read the copy. A forgotten password still means it cannot be opened, by anyone.
import { S, save } from './store.js';
import * as Srv from './server.js';
import { hasVault, vaultLocked, lockedCopy, restoreVault } from './vault.js';

// What goes into the copy: everything, except what belongs to this phone only.
export function portable(state = S) {
  const { session, push, ...rest } = state;
  return JSON.stringify({ ...rest, backup: null, push: { on: false } });
}

let last = '', running = null;
// Send the copy if anything changed since the last one. Quiet: a failure is tried again next time.
// Returns true when the server has the current state.
export function backupNow({ force = false } = {}) {
  if (running) return running;
  if (!hasVault() || vaultLocked() || !Srv.signedIn() || S.account?.pending) return Promise.resolve(false);
  const json = portable();
  if (!force && json === last) return Promise.resolve(true);
  running = (async () => {
    try {
      const copy = await lockedCopy(json);
      if (!copy) return false;
      const r = await Srv.saveBackup(copy);
      last = json;
      S.backup = { at: Date.parse(r?.saved_at) || Date.now() }; save();
      return true;
    } catch { return false; }
    finally { running = null; }
  })();
  return running;
}
// For tests, and after switching account: the next backup is compared with nothing.
export const forget = () => { last = ''; };

// After signing in on a phone that does not have this account: bring back the locked copy, if there is one.
// Returns the saved state as text, null if there is no copy, or throws { kind: 'locked' } if the password
// does not open it (a copy made before a password change).
export async function restore(password, id) {
  let copy = null;
  try { copy = await Srv.myBackup(); } catch (e) { if (e.kind === 'missing') return null; throw e; }
  if (!copy?.ct) return null;
  try { return await restoreVault(password, id, copy); }
  catch { const e = new Error('The saved copy could not be opened with this password.'); e.kind = 'locked'; throw e; }
}
