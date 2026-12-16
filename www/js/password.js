// Change the password (0.8.7). One password does three jobs, so all three change together:
//   1. it signs in to the server (Supabase), 2. it opens the locked box on this phone (vault.js),
//   3. it opens the locked copy of the progress on the server (backup.js).
// The old password must open this phone's box first. The server is changed before the phone, so a failure
// there (no connection, same password) changes nothing at all.
import { S } from './store.js';
import { hasVault, checkPassword, rekey, vaultId } from './vault.js';
import * as Quick from './quick.js';
import * as Srv from './server.js';
import { backupNow, forget } from './backup.js';
import { passwordProblem, MIN } from './password-rules.js';

export class PasswordError extends Error { constructor(kind, message) { super(message); this.kind = kind; } }

export async function changePassword(old, next, again = next) {
  if (!hasVault()) throw new PasswordError('none', 'This phone has no password to change yet.');
  if (!(await checkPassword(old))) throw new PasswordError('old', 'That is not your current password.');
  if (next === old) throw new PasswordError('same', 'The new password must be different from the old one.');
  const weak = passwordProblem(next, vaultId());   // D-97: at least 8 characters, not a common password
  if (weak) throw new PasswordError(String(next).length < MIN ? 'short' : 'weak', weak);
  if (next !== again) throw new PasswordError('again', 'The two new passwords are not the same.');
  // An account that is not yet on the server is created with the new password when the phone is next online.
  if (S.account?.id && !S.account.pending) {
    if (!Srv.signedIn()) await Srv.reconnect(old);
    await Srv.changePassword(next);
  }
  await rekey(next, JSON.stringify(S));
  await Quick.clear(vaultId(), { keepOffered: false });   // the PIN kept the old key: it is set again (D-93)
  forget();
  await backupNow({ force: true });   // the copy on the server now opens with the new password
  return true;
}
