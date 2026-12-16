// What makes a new password acceptable (0.11.1, D-97). Used when an account is made and when a password is changed.
// Passwords that already exist keep working: only a NEW password must pass these rules.
//
// Why: the password is the key to the locked box on the phone and to the locked copy on the server (vault.js,
// backup.js). If the server's data ever leaked, an attacker could try likely passwords against a copy, with no limit.
// Each try is slow (PBKDF2, 310,000 rounds), so a password that is not on any common list holds out much longer.
export const MIN = 8;   // the owner's choice (16 Dec): 8, as before

// Common words that people build passwords from, in English, Urdu (as typed in Latin letters) and from Pakistan.
// A password that is one of these, with only digits or symbols added before or after it, is refused.
const WORDS = new Set([
  'password', 'passw0rd', 'qwerty', 'qwertyuiop', 'asdfgh', 'asdfghjkl', 'zxcvbnm', 'abc', 'abcdef', 'abcdefgh', 'abcdefghij',
  'iloveyou', 'welcome', 'letmein', 'admin', 'administrator', 'login', 'monkey', 'dragon', 'football', 'cricket', 'sunshine',
  'princess', 'master', 'shadow', 'superman', 'batman', 'starwars', 'freedom', 'whatever', 'trustno1', 'secret', 'computer',
  'internet', 'samsung', 'iphone', 'android', 'google', 'facebook', 'whatsapp', 'pakistan', 'pakistani', 'pakistanzindabad',
  'karachi', 'lahore', 'islamabad', 'rawalpindi', 'peshawar', 'quetta', 'multan', 'faisalabad', 'allah', 'allahuakbar',
  'bismillah', 'subhanallah', 'alhamdulillah', 'mashallah', 'inshallah', 'muhammad', 'mohammad', 'muhammed', 'islam',
  'muslim', 'quran', 'madina', 'makkah', 'mecca', 'shaadi', 'shadi', 'rishta', 'nikah', 'pyar', 'mohabbat', 'jaan', 'jaanu',
  'sukoon', 'sukoonapp', 'marriage', 'mylove', 'love', 'lovely', 'baby', 'babygirl', 'babyboy', 'mother', 'father', 'family',
]);
// Also refused whole: easy runs of digits and keys that the word rule above does not catch.
const RUNS = ['0123456789', '1234567890', '9876543210', '0987654321', 'qwertyuiop', 'asdfghjkl', 'zxcvbnm', '1q2w3e4r5t', 'q1w2e3r4t5', '1qaz2wsx3edc'];

// Returns null when the password is acceptable, or a short sentence saying why not.
// `id` is the person's sign-in ID (SK-XXXX-XXXX), which must not be the password or inside it.
export function passwordProblem(password, id = '') {
  const pw = String(password ?? '');
  if (pw.length < MIN) return `Use at least ${MIN} characters.`;
  const low = pw.toLowerCase();
  if (/^(.)\1+$/.test(pw)) return 'That password is too easy to guess. Choose another.';
  const compact = low.replace(/[^a-z0-9]/g, '');
  if (RUNS.some((r) => compact === r || ((compact.startsWith(r) || compact.endsWith(r)) && compact.length - r.length <= 2))) {
    return 'That password is too easy to guess. Choose another.';
  }
  // Only digits (a phone number, a date, a PIN made longer): easy to try one after another.
  if (/^[\d\s\-+/.]+$/.test(pw)) return 'Use some letters as well as numbers.';
  // A common word with only digits or symbols around it: "pakistan123", "@Bismillah786", "password!!".
  const core = low.replace(/^[^a-z]+|[^a-z]+$/g, '').replace(/\s+/g, '');
  if (WORDS.has(core) || WORDS.has(core.replace(/0/g, 'o').replace(/1/g, 'i').replace(/3/g, 'e').replace(/4|@/g, 'a').replace(/5|\$/g, 's'))) {
    return 'That password is too common. Add some words of your own.';
  }
  const bare = String(id || '').toLowerCase().replace(/^sk-?/, '').replace(/[^a-z0-9]/g, '');   // the 8 letters and digits
  if (bare && low.replace(/[^a-z0-9]/g, '').includes(bare)) return 'Do not use your Sukoon ID in your password.';
  return null;
}
