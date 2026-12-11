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
  assert.deepEqual(m[0].message.data, { kind: 'message', count: '1' });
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
test('it pops up over the screen with a sound, on the channel the app makes (0.8.5)', async () => {
  const [m] = buildMessages({ kind: 'interest', text: { title: 'Sukoon', body: 'Someone is interested in you' }, tokens: [token] });
  const n = m.message.android.notification;
  assert.equal(m.message.android.priority, 'high');
  assert.equal(n.default_sound, true);
  assert.equal(n.notification_priority, 'PRIORITY_HIGH');
  const src = await (await import('node:fs/promises')).readFile(new URL('../www/js/push.js', import.meta.url), 'utf8');
  assert.match(src, new RegExp(`CHANNEL = '${n.channel_id}'`), 'the app makes the same channel');
  assert.match(src, /importance: 5/, 'with high importance');
});

test('a run of messages: one notification of its kind, replaced each time, with the count (0.8.9, D-74)', () => {
  const [m] = buildMessages({ kind: 'message', count: 3, text: { title: 'Sukoon', body: 'Someone messaged you (3)' }, tokens: [token] });
  assert.equal(m.message.notification.body, 'Someone messaged you (3)');
  assert.equal(m.message.android.notification.tag, 'message', 'the same tag replaces the earlier one');
  assert.equal(m.message.android.notification.notification_count, 3, 'the app icon shows 3 where the phone supports it');
  assert.equal(m.message.android.notification.default_sound, true, 'and it sounds again');
  assert.equal(buildMessages({ kind: 'message', count: 'x', text: { body: 'b' }, tokens: [token] })[0].message.android.notification.notification_count, 1);
});
