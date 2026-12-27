// The style sheet's own rules (D-114): mistakes that nobody sees in the code, only on the phone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const css = (await readFile(new URL('../www/css/app.css', import.meta.url), 'utf8')).replace(/\/\*[\s\S]*?\*\//g, '');

test('every animation has its own name (a second one silently replaces the first)', () => {
  const names = [...css.matchAll(/@keyframes\s+([\w-]+)/g)].map((m) => m[1]);
  assert.deepEqual(names.filter((n, i) => names.indexOf(n) !== i), []);
});

test('the three text colours can be read on the page background and on cards', () => {
  const token = (name) => css.match(new RegExp(`--${name}:\\s*#([0-9A-Fa-f]{6})`))[1];
  const light = (hex) => [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
  const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  for (const ink of ['ink', 'ink-2', 'ink-3']) for (const page of ['mist', 'mist-2']) {
    const c = contrast(token(ink), token(page));
    assert.ok(c >= 4, `--${ink} on --${page} is ${c.toFixed(2)}, below 4`);
  }
  assert.ok(contrast(token('ink-3'), token('mist')) >= 4.5, 'small text on the page background meets 4.5');
});
