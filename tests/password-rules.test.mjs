// Stronger passwords for new accounts and password changes (0.11.1, D-97).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { passwordProblem, MIN } from '../www/js/password-rules.js';

test("a new password needs at least 8 characters (the owner's minimum)", () => {
  assert.equal(MIN, 8);
  assert.match(passwordProblem('short'), /at least 8/);
  assert.match(passwordProblem('seven c'), /at least 8/);
  assert.equal(passwordProblem('my garden'), null);
  assert.equal(passwordProblem('correct horse 42'), null);
  assert.equal(passwordProblem('a long password 42'), null);
  assert.equal(passwordProblem('new-password'), null);
});

test('common passwords with digits or symbols around them are refused', () => {
  for (const pw of ['password123', 'Password!!!', 'pakistan123', '@Bismillah786', 'iloveyou12345', 'P@ssw0rd2024', 'Muhammad1234', 'qwertyuiop', 'sukoon12345', 'ALLAHUAKBAR1', 'pakistan', 'password', 'karachi1']) {
    assert.ok(passwordProblem(pw), `${pw} should be refused`);
  }
});

test('runs, repeats and numbers only are refused', () => {
  for (const pw of ['1234567890', '0987654321', 'aaaaaaaaaa', '1111111111', '03001234567', '12345678', '87654321', '1q2w3e4r5t', '12345678901']) {
    assert.ok(passwordProblem(pw), `${pw} should be refused`);
  }
});

test('the sign-in ID cannot be the password or inside it', () => {
  assert.match(passwordProblem('SK-ABCD-2345', 'SK-ABCD-2345'), /Sukoon ID/);
  assert.match(passwordProblem('my id abcd2345!', 'SK-ABCD-2345'), /Sukoon ID/);
  assert.equal(passwordProblem('my own garden 7', 'SK-ABCD-2345'), null);
});

test('words of one\'s own, even with a common word inside, are fine', () => {
  for (const pw of ['my password is long', 'karachi rain in july', 'chai at 4 with ammi', 'Bismillah, we begin 9']) {
    assert.equal(passwordProblem(pw), null, `${pw} should be accepted`);
  }
});
