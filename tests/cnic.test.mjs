// The card check (www/js/cnic.js). Every number and card here is made up.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cnicOf, genderDigit, dayOf, numbersIn, datesIn, readFront, readBack, codeShape, ageOn, checkCard, codeHalves, shapesOf } from '../www/js/cnic.js';

const NUM = '6110112345678', PRINT = '61101-1234567-8', UNDER = '502913847726';
const NOW = Date.UTC(2027, 0, 1, 8);
const front = (o = {}) => `SAMPLE\n\nGender\n\nCountry of Stay\n\n${o.g ?? 'F'}\n\nPakistan\n\nIdentity Number\n\nDate of Birth\n\n${o.n ?? PRINT}\n\n${o.b ?? '05.03.1996'}\n\nDate of Issue\n\nDate of Expiry\n\n${o.i ?? '01.02.2020'}\n\n${o.e ?? '01.02.2030'}\n`;
const run = (o = {}, code = UNDER + NUM, back = `${PRINT}\n${UNDER}`, said = 'F', now = NOW) => {
  const f = readFront(front(o));
  return checkCard(f, readBack(code, back, f.cnic), { now, said });
};

test('a number has 13 digits, a real region and a last digit that is not 0', () => {
  assert.equal(cnicOf(PRINT), NUM);
  for (const bad of ['', '61101-1234567', '81101-1234567-8', '01101-1234567-8', '61101-1234567-0', null]) assert.equal(cnicOf(bad), null);
  assert.equal(genderDigit(NUM), 'F');
  assert.equal(genderDigit('6110112345677'), 'M');
});

test('numbers and dates are read with the usual slips of a reader, and impossible dates are refused', () => {
  assert.deepEqual(numbersIn('6l1O1-1234567-8 and 61101 - 1234567 - 8'), [NUM]);
  assert.deepEqual(numbersIn('161101-1234567-8'), []);
  assert.equal(dayOf(31, 2, 2020), null);
  assert.deepEqual(datesIn('O1.02.2020 31.02.2020 01,02,2020'), [Date.UTC(2020, 1, 1)]);
});

test('the front is read by order, and two different numbers mean it was not read', () => {
  const f = readFront(front());
  assert.deepEqual(f, { cnic: NUM, gender: 'F', born: Date.UTC(1996, 2, 5), issued: Date.UTC(2020, 1, 1), expires: Date.UTC(2030, 1, 1), lifetime: false });
  assert.equal(readFront(front({ g: 'FE' })).gender, 'F');
  assert.equal(readFront(front({ g: '' })).gender, null);
  assert.equal(readFront(front() + '61101-7654321-8').cnic, null);
  assert.equal(readFront(front({ e: '' })).born, null);
});

test('a card that agrees with itself is ok', () => {
  const r = run();
  assert.equal(r.result, 'ok');
  assert.ok(Object.values(r.steps).every((x) => x === 'ok'));
  assert.equal(run({}, NUM + UNDER).result, 'ok');   // the order inside the code does not matter
});

test('an expired card is refused, and the last day still counts', () => {
  assert.equal(run({ i: '01.01.2017', e: '31.12.2026' }).steps.current, 'no');
  assert.equal(run({ i: '01.01.2017', e: '01.01.2027' }).steps.current, 'ok');
  // the day is the day in Pakistan: 20:00 UTC on 1 January is already 2 January there
  assert.equal(run({ i: '01.01.2017', e: '01.01.2027' }, undefined, undefined, 'F', Date.UTC(2027, 0, 1, 20)).steps.current, 'no');
});

test('a card for life has no expiry date', () => {
  const r = run({ b: '05.03.1950', e: 'Lifetime' });
  assert.equal(r.steps.current, 'ok');
  assert.equal(r.result, 'ok');
});

test('age is counted to the day', () => {
  assert.equal(ageOn(Date.UTC(2009, 0, 1), Date.UTC(2027, 0, 1)), 18);
  assert.equal(run({ b: '01.01.2009' }).steps.adult, 'ok');
  assert.equal(run({ b: '02.01.2009' }).steps.adult, 'no');
});

test('the gender on the card, the last digit and what the person said must agree', () => {
  assert.equal(run({ g: 'M' }).steps.gender, 'no');
  assert.equal(run({}, undefined, undefined, 'M').steps.person, 'no');
  const unread = run({ g: '' });
  assert.equal(unread.steps.gender, 'unread');
  assert.equal(unread.result, 'ok');
  assert.equal(run({ g: '' }, undefined, undefined, 'M').result, 'no');
  assert.equal(run({ g: 'X' }, undefined, undefined, 'M').result, 'ok');
});

test('a changed front does not match the code on the back', () => {
  const other = '3520198765432', shown = `35201-9876543-2\n${UNDER}`;
  assert.equal(run({}, UNDER + other, shown).steps.code, 'no');
  // without another CNIC printed on the back and inside the code there is no proof, so nobody is refused
  assert.equal(run({}, UNDER + other).result, 'partly');
});

test('a slip of one or two digits asks for a new picture, and is never ok', () => {
  const r = run({}, UNDER + '6110112345668');
  assert.equal(r.steps.code, 'unread');
  assert.equal(r.result, 'unread');
});

test('the number under the code must be the one inside it', () => {
  assert.equal(run({}, undefined, `${PRINT}\n999999999999`).result, 'unread');
  assert.equal(run({}, undefined, PRINT).result, 'unread');
});

test('a code of a kind not seen yet is never judged', () => {
  const r = run({}, 'NADRA|v2|9f8a7c==');
  assert.equal(r.steps.code, 'unknown');
  assert.equal(r.result, 'partly');
  assert.equal(run({}, '').result, 'unread');   // no code found at all: a better picture may help
  assert.equal(run({}, '123456' + NUM + '1234567').result, 'partly');   // the CNIC is there, in an order not seen before
});

test('the layout of the real card: one digit, the CNIC and the 12 digits under the code', () => {
  for (const raw of ['7' + NUM + UNDER, UNDER + NUM + '7']) {
    const r = run({}, raw);
    assert.deepEqual([r.steps.code, r.steps.second, r.result], ['ok', 'ok', 'ok']);
  }
});

test('the shape of a code holds no digit and no word of it', () => {
  const s = codeShape(`AB${NUM}:Sample Person`);
  assert.deepEqual(s, { length: 29, kind: 'other', runs: ['2 other', '13 digits', '14 other'], more: 0 });
  assert.ok(!JSON.stringify(s).includes('611'));
});

test('nothing read is unread, never a refusal', () => {
  const f = readFront('');
  assert.equal(checkCard(f, readBack(null, '', f.cnic), { now: NOW, said: 'F' }).result, 'unread');
});

test('a code of 26 digits is described without showing a digit', () => {
  const other = '5029138477261', back = `${PRINT}\n${other}`;
  for (const [raw, me] of [[NUM + other, 0], [other + NUM, 1]]) {
    const h = codeHalves(raw, back, NUM);
    assert.deepEqual([h[me].couldBeCnic, h[me].differs, h[me].printedOnBack], [true, 0, true]);
    assert.ok(h[1 - me].differs > 2 && h[1 - me].printedOnBack);
    const r = readBack(raw, back, NUM);
    assert.equal(r.inCode, true); assert.equal(r.secondPrinted, true);
  }
  assert.deepEqual(codeHalves(NUM + '123', back, NUM), []);
  assert.equal(codeHalves(NUM + other, '', null)[0].differs, null);
  assert.deepEqual(shapesOf(`Sample Person\n${PRINT}\nDOB 01.02.1990`), ['99999-9999999-9', 'aaa 99.99.9999']);
});
