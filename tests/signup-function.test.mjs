// The Edge Function "signup" (0.12.1, D-99): a new account only after a Turnstile check; signing in is never checked.
import test from 'node:test';
import assert from 'node:assert/strict';
const { readRequest, turnstileOk, ACTION, ID_DOMAIN } = await import('../supabase/functions/signup/index.ts');

const good = { id: 'SK-ABCD-2345', password: 'correct horse 42', token: 'x'.repeat(40) };
test('a proper request gives the hidden sign-in address, the password and the answer', () => {
  assert.deepEqual(readRequest(good), { id: 'SK-ABCD-2345', email: 'sk-abcd-2345@' + ID_DOMAIN, password: good.password, token: good.token });
  assert.equal(readRequest({ ...good, id: ' sk-abcd-2345 ' }).id, 'SK-ABCD-2345', 'letter case and spaces do not matter');
});
test('anything odd is refused before Cloudflare or the database is asked', () => {
  for (const bad of [null, 'text', {}, { ...good, id: 'SK-ABCD-234' }, { ...good, id: 'SK-ABCI-2345' }, { ...good, id: 'someone@mail.com' },
    { ...good, password: 'short' }, { ...good, password: 'x'.repeat(73) }, { ...good, password: 12345678 }, { ...good, token: '' }, { ...good, token: undefined }]) {
    assert.equal(readRequest(bad), null, JSON.stringify(bad)?.slice(0, 60));
  }
});
test('only a real, fresh answer made for creating an account passes', async () => {
  const sent = [];
  const cf = (reply) => async (url, init) => { sent.push({ url, form: Object.fromEntries(init.body) }); return { json: async () => reply }; };
  assert.equal(await turnstileOk(cf({ success: true, action: ACTION }), 'sec', 'tok', '1.2.3.4'), true);
  assert.equal(sent[0].url, 'https://challenges.cloudflare.com/turnstile/v0/siteverify');
  assert.deepEqual(sent[0].form, { secret: 'sec', response: 'tok', remoteip: '1.2.3.4' });
  assert.equal(await turnstileOk(cf({ success: false, 'error-codes': ['timeout-or-duplicate'] }), 'sec', 'tok', null), false, 'used twice or too old');
  assert.equal(await turnstileOk(cf({ success: true, action: 'login' }), 'sec', 'tok', null), false, 'an answer made for something else');
  assert.equal(await turnstileOk(cf({ success: true, action: ACTION }), '', 'tok', null), false, 'no secret set: nothing passes');
  assert.equal(await turnstileOk(async () => { throw new Error('offline'); }, 'sec', 'tok', null), false, 'Cloudflare unreachable: nothing passes');
});
