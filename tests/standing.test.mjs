// The words and the countdown of the full-screen warning and suspension (0.10.2, D-92).
// Who is suspended and until when is decided in the database (supabase/22_standing.sql, tested there).
import test from 'node:test';
import assert from 'node:assert/strict';
import { parts, timeLeft, standingFrom, pausedLine, warningFrom, taggable, tagOf, TAG_MAX, SIDE_MAX } from '../www/js/standing-words.js';

const H = 3600e3, D = 24 * H, now = Date.parse('2026-12-12T10:00:00Z');

test('the countdown splits time into days, hours, minutes and seconds', () => {
  assert.deepEqual(parts(3 * D + 4 * H + 2 * 60e3 + 5e3), { d: 3, h: 4, m: 2, s: 5 });
  assert.deepEqual(parts(-5000), { d: 0, h: 0, m: 0, s: 0 }, 'never below zero');
  assert.deepEqual(parts('nonsense'), { d: 0, h: 0, m: 0, s: 0 });
});

test('time left reads as plain words', () => {
  assert.equal(timeLeft(2 * D + 23 * H + 59 * 60e3), '2 days and 23 hours');
  assert.equal(timeLeft(1 * D), '1 day');
  assert.equal(timeLeft(3 * H + 10 * 60e3), '3 hours and 10 minutes');
  assert.equal(timeLeft(60e3), '1 minute');
  assert.equal(timeLeft(30e3), 'less than a minute');
});

test('what the server says is made safe', () => {
  assert.deepEqual(standingFrom(null), { suspended: false });
  assert.deepEqual(standingFrom({ suspended: 'yes' }), { suspended: false }, 'only a real true counts');
  const timed = standingFrom({ suspended: true, since: '2026-12-12T09:00:00Z', until: '2026-12-15T09:00:00Z', deleted_after: '2027-01-11T09:00:00Z' }, now);
  assert.equal(timed.suspended, true);
  assert.equal(timed.until, Date.parse('2026-12-15T09:00:00Z'));
  assert.equal(timed.deletedAfter, null, 'a suspension for some days is never deleted');
  const lifted = standingFrom({ suspended: true, since: '2026-12-12T09:00:00Z', until: null, deleted_after: '2027-01-11T09:00:00Z' }, now);
  assert.equal(lifted.until, null);
  assert.equal(lifted.deletedAfter, Date.parse('2027-01-11T09:00:00Z'));
  assert.deepEqual(standingFrom({ suspended: true, since: '2026-12-01T00:00:00Z', until: '2026-12-12T09:59:00Z' }, now), { suspended: false }, 'the days are over');
});

test('Explore says how long it stays closed', () => {
  assert.equal(pausedLine({ suspended: false }, now), '');
  assert.match(pausedLine({ suspended: true, until: now + 2 * D + 5 * H }, now), /^Explore and conversations open again in 2 days and 5 hours, on /);
  assert.match(pausedLine({ suspended: true, until: null }, now), /until the Sukoon team lifts the suspension/);
});

// ───────────── your side (0.11.0, D-96) ─────────────
test('a suspension says whether my side was sent', () => {
  const base = { suspended: true, since: '2026-12-12T09:00:00Z', until: '2026-12-15T09:00:00Z' };
  assert.equal(standingFrom(base, now).appeal, null);
  assert.equal(standingFrom({ ...base, appeal: 'sent' }, now).appeal, 'sent');
  assert.equal(standingFrom({ ...base, appeal: '<b>x</b>' }, now).appeal, null, 'only the two known words count');
});

test('only a warning that stands takes my side, once', () => {
  const w = { id: 'w1', message: 'Please speak with respect.', created_at: '2026-12-12T09:00:00Z', seen_at: null };
  assert.equal(warningFrom(w).canReply, true);
  assert.equal(warningFrom({ ...w, kind: 'warning', appeal: 'sent' }).canReply, false, 'not twice');
  assert.equal(warningFrom({ ...w, withdrawn_at: '2026-12-13T09:00:00Z' }).canReply, false, 'not a withdrawn one');
  assert.equal(warningFrom({ ...w, kind: 'note' }).canReply, false, 'not a note');
  assert.equal(warningFrom({ ...w, kind: 'something' }).kind, 'warning', 'an older server sends no kind: a warning');
  assert.equal(warningFrom(null), null);
  assert.equal(warningFrom({ message: 'no id' }), null);
});

test('messages are tagged only from conversations on this phone, readable and not deleted', () => {
  const shared = {
    p1: { pathId: 'path-1', lchat: [{ id: 1, text: 'Salaam', mine: true, at: 1, fk: 'k' }, { id: 2, text: 'x', deleted: true }, { id: -3, text: 'sending' }, { id: 4, locked: true, text: '' }] },
    p2: { pathId: 'path-2', lchat: [] },
    p3: { lchat: [{ id: 9, text: 'no path' }] },
  };
  const list = taggable(shared, (id) => ({ p1: 'Bilal' })[id]);
  assert.equal(list.length, 1);
  assert.equal(list[0].name, 'Bilal');
  assert.deepEqual(list[0].msgs.map((m) => m.id), [1]);
  assert.deepEqual(tagOf('path-1', list[0].msgs[0]), { path: 'path-1', id: 1, text: 'Salaam', at: new Date(1).toISOString(), mine: true, fk: 'k' });
  assert.equal(TAG_MAX, 30);
  assert.equal(SIDE_MAX, 2000);
});
