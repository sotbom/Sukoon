// THE CARD CHECK (D-125): the rules that decide what a CNIC says, kept free of the screen, the camera and the server.
// Everything here runs on the phone. Nothing in this file sends, stores or logs anything.
//
// What it can show: that the two sides of a card agree with each other, and that the card has not expired.
// What it cannot show: that NADRA printed the card. Someone who makes a whole new card with matching numbers and a
// matching code passes, and so does a changed app. Never call the result "verified by NADRA".

export const ADULT = 18;
const DAY = 86400000;

export const digitsOf = (s) => String(s ?? '').replace(/\D/g, '');

// The 13 digits of a CNIC, or null. First digit: the region (1 to 7). Last digit: odd for men, even for women, never 0.
export function cnicOf(s) {
  const d = digitsOf(s);
  return /^[1-7]\d{11}[1-9]$/.test(d) ? d : null;
}
export const genderDigit = (cnic) => (Number(cnic[12]) % 2 ? 'M' : 'F');

// Letters that a reader often sees in place of a digit. Used only inside something already shaped like a number or a date.
const LOOKS = { O: '0', o: '0', Q: '0', D: '0', I: '1', l: '1', '|': '1', '!': '1', Z: '2', z: '2', S: '5', s: '5', B: '8' };
const asDigits = (s) => s.replace(/[OoQDIl|!ZzSsB]/g, (c) => LOOKS[c]);
const N = '[0-9OoQDIl|!ZzSsB]';
const DASH = '\\s?[-–—_.~]\\s?';

// 'DD.MM.YYYY' as a day in UTC, or null when there is no such day.
export function dayOf(d, m, y) {
  const t = Date.UTC(+y, +m - 1, +d), x = new Date(t);
  return x.getUTCFullYear() === +y && x.getUTCMonth() === +m - 1 && x.getUTCDate() === +d ? t : null;
}

const unique = (list) => [...new Set(list)];

// Every CNIC printed in a text (5-7-1 with dashes).
export function numbersIn(text) {
  const out = [];
  for (const m of String(text ?? '').matchAll(new RegExp(`(?<!${N})(${N}{5})${DASH}(${N}{7})${DASH}(${N})(?!${N})`, 'g'))) {
    const c = cnicOf(asDigits(m[1] + m[2] + m[3]));
    if (c) out.push(c);
  }
  return unique(out);
}

export function datesIn(text) {
  const out = [];
  for (const m of String(text ?? '').matchAll(new RegExp(`(?<!${N})(${N}{2})\\s?[.,/-]\\s?(${N}{2})\\s?[.,/-]\\s?(${N}{4})(?!${N})`, 'g'))) {
    const t = dayOf(asDigits(m[1]), asDigits(m[2]), asDigits(m[3]));
    if (t != null) out.push(t);
  }
  return unique(out).sort((a, b) => a - b);
}

// The words read from the front -> { cnic, gender, born, issued, expires, lifetime }. A part that was not read is null.
// More than one number on the front means a bad reading, so the number is then null: never guess which one is right.
export function readFront(text) {
  const t = String(text ?? '');
  const nums = numbersIn(t), dates = datesIn(t);
  const lifetime = /life\s?-?time/i.test(t);
  const need = lifetime ? 2 : 3;
  // By order, not by label: a person is born before the card is issued, and it is issued before it expires.
  const [born, issued, expires] = dates.length === need ? dates : [null, null, null];
  // The letter stands alone, a few words after "Gender" (labels of the next column can come between). Readers often see
  // a lone F as FE or FF. Anything else is left unread.
  const g = /\b(?:gender|sex)\b([\s\S]{0,60})/i.exec(t);
  const letter = g && /(?:^|[\s:|])(M|F[EF]?|X)(?=$|[\s:|])/.exec(g[1]);
  return { cnic: nums.length === 1 ? nums[0] : null, gender: letter ? letter[1][0] : null,
    born: born ?? null, issued: issued ?? null, expires: lifetime ? null : expires ?? null, lifetime };
}

// What is inside the code on the back, in words only: no digit of it is ever returned here.
//   kind 'digits'  only digits, as the owner describes the smart card (the CNIC and the number under the code)
//   kind 'other'   anything else: the signed code of the cards made since August 2026, or a card not seen yet
export function codeShape(raw) {
  const s = String(raw ?? '');
  const runs = (s.match(/\d+|[^\d]+/g) || []).map((r) => (/\d/.test(r) ? `${r.length} digits` : `${r.length} other`));
  return { length: s.length, kind: /^\d+$/.test(s) ? 'digits' : 'other', runs: runs.slice(0, 12), more: Math.max(0, runs.length - 12) };
}

// Does a run of digits hold a number that differs from this one in only one or two places?
function nearly(d, cnic) {
  for (let i = 0; i + 13 <= d.length; i++) {
    let off = 0;
    for (let j = 0; j < 13 && off < 3; j++) if (d[i + j] !== cnic[j]) off++;
    if (off < 3) return true;
  }
  return false;
}

// The back: the code, and the words printed around it, against the number from the front.
//   second: the other number in the code, and whether it is also printed on the back
// The one real card seen so far (1 Jan 2027): 26 digits, which are the CNIC, the 12 digits printed under the code on one
// side of it, and one more digit on the other side. Cards may differ, so another order or length is never held against
// anyone: `known` is false when there is a code and it cannot be judged.
export function readBack(raw, text, cnic) {
  const s = String(raw ?? ''), shape = codeShape(s);
  const printed = numbersIn(text);
  const d = s.replace(/[\s-]/g, '');
  const at = cnic ? d.indexOf(cnic) : -1;
  // An unknown kind of code cannot be judged. A number only one or two digits away is a bad reading of the front, far
  // more often than a changed card: ask for the picture again. It is still never 'ok'.
  // 'no' needs proof: another CNIC, printed on the back and also inside the code, far from the one on the front.
  const other = cnic ? printed.find((p) => p !== cnic && !nearly(p, cnic) && d.includes(p)) : null;
  const inCode = !cnic || !s ? null : at >= 0 ? true : shape.kind === 'digits' && other ? false : null;
  const known = !s || !cnic || inCode !== null || (shape.kind === 'digits' && nearly(d, cnic));
  let second = null, secondPrinted = null;
  if (at >= 0 && shape.kind === 'digits') {
    const rest = [d.slice(0, at), d.slice(at + 13)].filter((x) => x.length >= 6);
    if (rest.length === 1) {
      second = rest[0];
      const all = String(text ?? '').split('\n').map((line) => digitsOf(asDigits(line.replace(/[^0-9OoQDIl|!ZzSsB]/g, ''))));
      secondPrinted = all.some((x) => x.includes(second));
    }
  }
  return { shape, known, inCode, second, secondPrinted, printed: cnic && printed.length ? printed.includes(cnic) : null };
}

// For finding out what the code on a real card holds, without showing a digit of it. The owner's card had 26 digits, which
// may be two numbers of 13 joined. For each half: could it be a CNIC, how many places differ from the number on the front
// (null: front not read), and is it printed on the back?
export function codeHalves(raw, text, cnic) {
  const d = String(raw ?? '').replace(/[\s-]/g, '');
  if (!/^\d{26}$/.test(d)) return [];
  const all = String(text ?? '').split('\n').map((l) => digitsOf(asDigits(l.replace(/[^0-9OoQDIl|!ZzSsB]/g, ''))));
  return [d.slice(0, 13), d.slice(13)].map((h) => ({ couldBeCnic: !!cnicOf(h),
    differs: cnic ? [...h].filter((x, i) => x !== cnic[i]).length : null, printedOnBack: all.some((x) => x.includes(h)) }));
}

// A line as a shape: every digit becomes 9 and every letter a. Only lines with at least 6 digits, so no name can appear.
export const shapesOf = (text) => String(text ?? '').split('\n').filter((l) => digitsOf(l).length >= 6)
  .map((l) => l.replace(/\d/g, '9').replace(/\p{L}/gu, 'a'));

export function ageOn(born, now) {
  const b = new Date(born), n = new Date(now);
  const had = n.getUTCMonth() > b.getUTCMonth() || (n.getUTCMonth() === b.getUTCMonth() && n.getUTCDate() >= b.getUTCDate());
  return n.getUTCFullYear() - b.getUTCFullYear() - (had ? 0 : 1);
}

// The steps, in order. Each is 'ok', 'no' (the card says something that does not fit), 'unread' (take the picture again)
// or 'unknown' (a code of a kind we do not know: a new picture would not help, and it is not the person's fault).
// 'unread' is never 'no': a blurred picture must not accuse anyone. `said` is what the person told Sukoon ('M' or 'F').
export function checkCard(front, back, { now = Date.now(), said = null } = {}) {
  const today = Math.floor((now + 5 * 3600000) / DAY) * DAY;   // the day in Pakistan (UTC+5)
  const tell = (v) => (v === null || v === undefined ? 'unread' : v ? 'ok' : 'no');
  const { cnic, gender, born, issued, expires, lifetime } = front;
  const steps = {
    number: cnic ? 'ok' : 'unread',
    // A card marked X is not judged by the last digit: no published rule says which digit it carries.
    gender: !cnic || !gender ? 'unread' : gender === 'X' ? 'ok' : tell(genderDigit(cnic) === gender),
    // What the person told Sukoon, against the letter, or against the last digit when the letter could not be read.
    person: gender === 'X' || !said ? 'ok' : !gender && !cnic ? 'unread' : tell(said === (gender ?? genderDigit(cnic))),
    adult: born == null ? 'unread' : tell(ageOn(born, today) >= ADULT),
    dates: born == null || issued == null ? 'unread' : tell(born < issued && issued <= today),
    current: lifetime ? 'ok' : expires == null ? 'unread' : tell(expires >= today),
    code: back.known === false ? 'unknown' : tell(back.inCode),
    second: back.second ? (back.secondPrinted ? 'ok' : 'unread') : back.known === false || back.inCode ? 'unknown' : 'unread',
  };
  // One letter alone is hard to read, and the last digit already says the same. So an unread letter does not stop a card;
  // a letter that was read and disagrees does.
  const all = Object.entries(steps).filter(([k, v]) => !(k === 'gender' && v === 'unread')).map(([, v]) => v);
  // 'partly': everything that can be judged fits, and the code is of a kind we do not know.
  return { steps, result: all.includes('no') ? 'no' : all.includes('unread') ? 'unread' : all.includes('unknown') ? 'partly' : 'ok' };
}
