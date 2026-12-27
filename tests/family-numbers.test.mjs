// One family number each (0.19.0, D-116): what counts as a number, and what is believed from the other phone.
import test from 'node:test';
import assert from 'node:assert/strict';

const values = new Map();
globalThis.localStorage = { getItem: (k) => (values.has(k) ? values.get(k) : null), setItem: (k, v) => values.set(k, String(v)), removeItem: (k) => values.delete(k) };
const L = await import('../www/js/live.js');

test('cleanNumber accepts the ways people write a phone number', () => {
  assert.equal(L.cleanNumber('0300 123-4567'), '03001234567');
  assert.equal(L.cleanNumber('+92 (300) 123.4567'), '+923001234567');
  assert.equal(L.cleanNumber('0092 300 1234567'), '+923001234567');
  for (const bad of ['', null, '12345', '0300 12345678901234', 'call me', '0300-CALL-ME', '+', '03001234567;ext=1']) assert.equal(L.cleanNumber(bad), null, String(bad));
});

test('numberFrom believes nothing but a number and a known relation', () => {
  assert.deepEqual(L.numberFrom('{"number":"0300 1234567","who":"Father","note":"x"}'), { number: '03001234567', who: 'Father' });
  assert.equal(L.numberFrom('{"number":"0300 1234567","who":"<b>x</b>"}'), null);
  assert.equal(L.numberFrom('{"number":"javascript:1","who":"Father"}'), null);
  assert.equal(L.numberFrom('not json'), null);
  assert.equal(L.numberFrom('null'), null);
});
