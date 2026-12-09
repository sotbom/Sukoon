// The Edge Function "push" (v0.8.3, D-62): what it sends, and what it accepts from the webhook.
// The database side (who is told what, and the fixed words) is tested in supabase/tests/07_push.test.sql.
import test from 'node:test';
import assert from 'node:assert/strict';
const { buildMessages, rowId } = await import('../supabase/functions/push/index.ts');

const token = 'tok_' + 'x'.repeat(40);
test('one message per phone, with the fixed words and nothing else', () => {
  const m = buildMessages({ kind: 'message', text: { title: 'Sukoon', body: 'Someone messaged you' }, tokens: [token, 'short', 42] });
  assert.equal(m.length, 1, 'only real tokens');
  assert.deepEqual(m[0].message.notification, { title: 'Sukoon', body: 'Someone messaged you' });
  assert.deepEqual(m[0].message.data, { kind: 'message' });
  assert.equal(m[0].message.token, token);
});
test('nothing is sent for a missing or odd claim', () => {
  assert.deepEqual(buildMessages(null), []);
  assert.deepEqual(buildMessages({ text: null, tokens: [token] }), []);
  assert.deepEqual(buildMessages({ text: { body: 'x' }, tokens: 'nope' }), []);
  assert.equal(buildMessages({ kind: 'mes sage<>', text: { body: 'x' }, tokens: [token] })[0].message.data.kind, 'message');
});
test('only an INSERT into push_outbox with a whole-number id is accepted', () => {
  assert.equal(rowId({ type: 'INSERT', table: 'push_outbox', record: { id: 7 } }), 7);
  assert.equal(rowId({ type: 'UPDATE', table: 'push_outbox', record: { id: 7 } }), null);
  assert.equal(rowId({ type: 'INSERT', table: 'messages', record: { id: 7 } }), null);
  assert.equal(rowId({ type: 'INSERT', table: 'push_outbox', record: { id: '7; drop' } }), null);
  assert.equal(rowId(null), null);
});
