// The messenger tab (0.8.8, D-73): which conversation is open, and how many of its messages are unread.
import test from 'node:test';
import assert from 'node:assert/strict';

const values = new Map();
globalThis.localStorage = { getItem: (k) => (values.has(k) ? values.get(k) : null), setItem: (k, v) => values.set(k, String(v)), removeItem: (k) => values.delete(k) };
const { S } = await import('../www/js/store.js');
const L = await import('../www/js/live.js');

test('only an open conversation with a real person turns Explore into the messenger tab', () => {
  S.role = 'seeker'; S.session = { access: 'a', refresh: 'r', until: Date.now() + 3600e3, uid: 'me' };
  S.shared = { 'u-1': { conv: { state: 'ready' } }, sample: { conv: { state: 'open' } } };
  assert.equal(L.openChatId(), null);
  S.shared['u-2'] = { conv: { state: 'open' } };
  assert.equal(L.openChatId(), 'u-2');
  S.shared['u-2'].conv.state = 'ended';
  assert.equal(L.openChatId(), null, 'when it ends, Explore comes back');
});

test('unread counts only their messages after the last one seen, and not deleted ones', () => {
  S.shared = { 'u-2': { conv: { state: 'open' }, readId: 2, lchat: [
    { id: 1, mine: false }, { id: 2, mine: true }, { id: 3, mine: false }, { id: 4, mine: true }, { id: 5, mine: false, deleted: true }, { id: 6, mine: false }] } };
  assert.equal(L.unreadCount('u-2'), 2);
  L.markRead('u-2');
  assert.equal(L.unreadCount('u-2'), 0);
  assert.equal(L.unreadCount('u-9'), 0);
});
