// The Qur'an text in the lessons (D-112): word for word the King Fahd Complex's own text, and drawable by its font.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { LIGHTS, MARRIED_LIGHTS } from '../www/js/content/journey.js';

const mushaf = JSON.parse(readFileSync(new URL('./fixtures/mushaf-verses.json', import.meta.url), 'utf8')).verses;
const source = readFileSync(new URL('../www/js/content/journey.js', import.meta.url), 'utf8');
const font = readFileSync(new URL('../www/fonts/KFGQPC-Hafs-V30.ttf', import.meta.url));

// Every passage in the AYAH table, used in a lesson or not.
const passages = [...source.matchAll(/^ {2}\w+: \{ (kind: 'hadith', )?ar: '([^']+)', en: .*?ref: '([^']+)' \},$/gm)]
  .map(([, hadith, ar, ref]) => ({ hadith: !!hadith, ar, ref }));
const quran = passages.filter((x) => !x.hadith);

// The characters a TrueType font can draw (cmap format 4).
function characters(buf) {
  const tables = new Map();
  for (let i = 0; i < buf.readUInt16BE(4); i += 1) {
    const at = 12 + i * 16;
    tables.set(buf.toString('latin1', at, at + 4), buf.readUInt32BE(at + 8));
  }
  const cmap = tables.get('cmap');
  const have = new Set();
  for (let i = 0; i < buf.readUInt16BE(cmap + 2); i += 1) {
    const t = cmap + buf.readUInt32BE(cmap + 4 + i * 8 + 4);
    if (buf.readUInt16BE(t) !== 4) continue;
    const n = buf.readUInt16BE(t + 6);
    for (let s = 0; s < n; s += 2) {
      const end = buf.readUInt16BE(t + 14 + s);
      const start = buf.readUInt16BE(t + 16 + n + s);
      const delta = buf.readUInt16BE(t + 16 + 2 * n + s);
      const rangeAt = t + 16 + 3 * n + s;
      const range = buf.readUInt16BE(rangeAt);
      for (let c = start; c <= end && c !== 0xffff; c += 1) {
        const g = range ? buf.readUInt16BE(rangeAt + range + (c - start) * 2) : c;
        if (g && ((g + delta) & 0xffff)) have.add(c);
      }
    }
  }
  return have;
}

test('every passage in the lessons is in the table this test reads', () => {
  const refs = new Set(passages.map((x) => x.ar));
  const used = [...LIGHTS, ...MARRIED_LIGHTS].flatMap((l) => l.lessons).flatMap((l) => l.steps)
    .flatMap((s) => (s.t === 'verse' ? [s] : (s.pages || []).map((pg) => pg.verse).filter(Boolean)));
  assert.ok(used.length >= 20 && quran.length >= 13);
  used.forEach((v) => assert.ok(refs.has(v.ar), v.ref));
});

test('every Qur’an passage is word for word the King Fahd Complex text', () => {
  quran.forEach(({ ar, ref }) => {
    const full = mushaf[ref.match(/\d+:\d+/)[0]];
    assert.ok(full, `${ref}: add the full verse to tests/fixtures/mushaf-verses.json`);
    assert.ok(` ${full} `.includes(` ${ar} `), `${ref} differs from the printed text`);
  });
});

test('the Mushaf font can draw every letter and mark of the Qur’an passages', () => {
  const have = characters(font);
  quran.forEach(({ ar, ref }) => [...ar].forEach((c) => assert.ok(c === ' ' || have.has(c.codePointAt(0)), `${ref}: U+${c.codePointAt(0).toString(16)}`)));
});

test('the Mushaf font is the unchanged original, as its licence asks', () => {
  assert.equal(createHash('sha256').update(font).digest('hex'), 'c9dd7e71a454565b13d89e5e6f2663a918acb0a20a23eea31eccb32a3aeec47a');
});
