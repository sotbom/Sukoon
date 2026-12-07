// Regenerates the app icon, web icons and Android splash screens from the same
// lantern drawing the app uses. The outputs are committed, so you only need this
// if you change the artwork.
//
//   node tools/make-assets.mjs        (needs `rsvg-convert` and ImageMagick `convert` on PATH)

import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lanternBody, starPath, PAL } from '../www/js/art.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const tmp = join(root, '.assets-tmp');
mkdirSync(tmp, { recursive: true });
const BG = '#F4F2FA';
const lamp = lanternBody(PAL.rose, true);

const emblem = (cx, cy, s) => `
  <path d="${starPath(cx, cy, 62 * s, 48 * s, 8)}" fill="#fff" opacity=".7"/>
  <circle cx="${cx}" cy="${cy + 4 * s}" r="${36 * s}" fill="#FFF3C4" opacity=".85"/>
  <g transform="translate(${cx - 40 * s * 0.92} ${cy - 60 * s * 0.92}) scale(${s * 0.92})">${lamp}</g>`;

const sky = `<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E4DBF8"/><stop offset=".6" stop-color="#F6E3EC"/><stop offset="1" stop-color="#FCE9DC"/></linearGradient></defs>`;
const svgs = {
  // full icon, rounded square (web, legacy Android)
  icon: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${sky}<rect width="512" height="512" rx="112" fill="url(#sky)"/>${emblem(256, 258, 3.1)}</svg>`,
  // full-bleed square with extra margin (maskable web icon)
  maskable: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${sky}<rect width="512" height="512" fill="url(#sky)"/>${emblem(256, 258, 2.4)}</svg>`,
  round: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${sky}<circle cx="256" cy="256" r="256" fill="url(#sky)"/>${emblem(256, 258, 2.9)}</svg>`,
  // Android adaptive foreground: art must sit inside the centre 66 of 108
  fg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 108 108">${emblem(54, 54.500, 0.5)}</svg>`,
};
const splash = (w, h) => {
  const s = Math.min(w, h) / 200;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="${BG}"/>${emblem(w / 2, h / 2, s)}</svg>`;
};

function png(svg, out, w, h = w) {
  mkdirSync(dirname(out), { recursive: true });
  const src = join(tmp, 'a.svg');
  writeFileSync(src, svg);
  execFileSync('rsvg-convert', ['-w', String(w), '-h', String(h), src, '-o', out]);
  try { execFileSync('convert', [out, '-strip', '-define', 'png:compression-level=9', out]); } catch { /* optional */ }
}

// web
writeFileSync(join(root, 'www/img/icon.svg'), svgs.icon);
png(svgs.icon, join(root, 'www/img/icon-192.png'), 192);
png(svgs.icon, join(root, 'www/img/icon-512.png'), 512);
png(svgs.maskable, join(root, 'www/img/icon-maskable-512.png'), 512);

// Android launcher icons
const res = join(root, 'android-overlay/res');
const dens = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
for (const [d, k] of Object.entries(dens)) {
  png(svgs.icon, join(res, `mipmap-${d}/ic_launcher.png`), 48 * k);
  png(svgs.round, join(res, `mipmap-${d}/ic_launcher_round.png`), 48 * k);
  png(svgs.fg, join(res, `mipmap-${d}/sukoon_ic_fg.png`), 108 * k);
}
const adaptive = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/sukoon_icon_bg"/>
    <foreground android:drawable="@mipmap/sukoon_ic_fg"/>
</adaptive-icon>
`;
mkdirSync(join(res, 'mipmap-anydpi-v26'), { recursive: true });
writeFileSync(join(res, 'mipmap-anydpi-v26/ic_launcher.xml'), adaptive);
writeFileSync(join(res, 'mipmap-anydpi-v26/ic_launcher_round.xml'), adaptive);
mkdirSync(join(res, 'values'), { recursive: true });
writeFileSync(join(res, 'values/sukoon_icon.xml'), `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="sukoon_icon_bg">#EFE7FA</color>
</resources>
`);

// Android splash screens (same file names the Capacitor template uses)
const port = { mdpi: [320, 480], hdpi: [480, 800], xhdpi: [720, 1280], xxhdpi: [960, 1600], xxxhdpi: [1280, 1920] };
png(splash(480, 320), join(res, 'drawable/splash.png'), 480, 320);
for (const [d, [w, h]] of Object.entries(port)) {
  png(splash(w, h), join(res, `drawable-port-${d}/splash.png`), w, h);
  png(splash(h, w), join(res, `drawable-land-${d}/splash.png`), h, w);
}

rmSync(tmp, { recursive: true, force: true });
console.log('assets written');
