// Every graphic in the app is drawn here as SVG, so the APK ships no image files
// and everything stays sharp on any screen. Style rules: soft pastel fills, brass
// outlines, arches and eight-point stars. No faces or figures (see blueprint 14).

// `soft` and `deep` change between day and night (css/app.css); `dk` is the fixed dark shade for drawings.
export const PAL = {
  rose:    { c: '#EC8A9B', soft: 'var(--rose-s)', deep: 'var(--rose-t)', dk: '#B4475E' },
  apricot: { c: '#F2A265', soft: 'var(--apricot-s)', deep: 'var(--apricot-t)', dk: '#B5651F' },
  honey:   { c: '#E6B93F', soft: 'var(--honey-s)', deep: 'var(--honey-t)', dk: '#94700F' },
  sage:    { c: '#74C492', soft: 'var(--sage-s)', deep: 'var(--sage-t)', dk: '#2F8153' },
  aqua:    { c: '#58BFCB', soft: 'var(--aqua-s)', deep: 'var(--aqua-t)', dk: '#1F7F8B' },
  peri:    { c: '#7C97E8', soft: 'var(--peri-s)', deep: 'var(--peri-t)', dk: '#3C56B0' },
  lilac:   { c: '#AA8BE3', soft: 'var(--lilac-s)', deep: 'var(--lilac-t)', dk: '#6A47B5' },
};
export const PAL_KEYS = Object.keys(PAL);
const BR = '#B48A48';      // brass
const BR2 = '#D9BC84';     // light brass
const GOLD = '#E8BF58';
const GLOW = '#FFF3C4';

let uid = 0;
const id = (p) => `${p}${++uid}`;

// ---------- primitives ----------
export function starPath(cx, cy, R, r, n = 8, rot = -Math.PI / 2) {
  let d = '';
  for (let i = 0; i < n * 2; i++) {
    const a = rot + (i * Math.PI) / n;
    const rad = i % 2 ? r : R;
    d += (i ? 'L' : 'M') + (cx + Math.cos(a) * rad).toFixed(2) + ' ' + (cy + Math.sin(a) * rad).toFixed(2);
  }
  return d + 'Z';
}
function sparkle(x, y, s, fill = '#fff', op = 1) {
  const k = s * 0.22;
  return `<path d="M${x} ${y - s}C${x} ${y - k} ${x + k} ${y} ${x + s} ${y}C${x + k} ${y} ${x} ${y + k} ${x} ${y + s}C${x} ${y + k} ${x - k} ${y} ${x - s} ${y}C${x - k} ${y} ${x} ${y - k} ${x} ${y - s}Z" fill="${fill}" opacity="${op}"/>`;
}

// ---------- lantern ----------
// Drawn on an 80x120 grid. `lit` fills the glass with the light's colour and adds a flame.
export function lanternBody(pal, lit) {
  const g = id('lg');
  const glass = lit
    ? `<defs><radialGradient id="${g}" cx="50%" cy="58%" r="62%"><stop offset="0" stop-color="#FFFBE6"/><stop offset=".42" stop-color="${pal.c}"/><stop offset="1" stop-color="${pal.dk}"/></radialGradient></defs>`
    : '';
  const metal = lit ? BR : 'var(--tin)';
  const metal2 = lit ? '#8E6A30' : 'var(--tin-2)';
  return `${glass}
  <circle cx="40" cy="8" r="5" fill="none" stroke="${metal}" stroke-width="2.4"/>
  <path d="M40 13C31 19 22 24 20 34H60C58 24 49 19 40 13Z" fill="${metal}"/>
  <rect x="16.500" y="33" width="47" height="5.500" rx="2.750" fill="${metal2}"/>
  <path d="M20 38.500H60L64 86Q64 92 58 92H22Q16 92 16 86Z" fill="${lit ? `url(#${g})` : 'var(--mist-2)'}" ${lit ? '' : 'opacity=".9"'}/>
  <path d="M28 92V63Q28 50 40 50Q52 50 52 63V92" fill="${lit ? '#fff' : 'none'}" fill-opacity=".16" stroke="${metal}" stroke-width="1.600" opacity=".75"/>
  <path d="M20 38.500L16 86M60 38.500L64 86" stroke="${metal}" stroke-width="2" fill="none"/>
  ${lit ? `<g class="flame"><path d="M40 58C46.500 67 47.500 74 40 81C32.500 74 33.500 67 40 58Z" fill="${GLOW}"/><path d="M40 66C43 71 43.500 75 40 78.500C36.500 75 37 71 40 66Z" fill="#fff"/></g>` : ''}
  <rect x="13.500" y="90.500" width="53" height="6.500" rx="3.250" fill="${metal2}"/>
  <path d="M24 97H56L52 106H28Z" fill="${metal}"/>
  <circle cx="40" cy="111.500" r="3.600" fill="${metal}"/>`;
}
export function lantern(color, lit = true, cls = '') {
  return `<svg class="lantern ${cls}" viewBox="0 0 80 120" aria-hidden="true">${lanternBody(PAL[color], lit)}</svg>`;
}

// ---------- rosette avatar (stands in for a photo: values first) ----------
function hash(str) {
  let x = 2166136261;
  for (let i = 0; i < str.length; i++) { x ^= str.charCodeAt(i); x = Math.imul(x, 16777619); }
  return x >>> 0;
}
// The first colour of a name's star: Me wears it.
export const starColor = (seed) => PAL[PAL_KEYS[hash(String(seed)) % 7]];
export function rosette(seed, cls = '') {
  const x = hash(String(seed));
  const ia = x % 7;
  let ib = (x >>> 3) % 7;
  if (ib === ia) ib = (ia + 3) % 7;
  const a = PAL[PAL_KEYS[ia]], b = PAL[PAL_KEYS[ib]];
  const n = [8, 10, 12, 8, 16][(x >>> 6) % 5];
  const k = [0.62, 0.7, 0.54, 0.78][(x >>> 9) % 4];
  const rot = ((x >>> 12) % 4) * (Math.PI / (n * 2));
  return `<svg class="rosette ${cls}" viewBox="0 0 100 100" aria-hidden="true">
  <circle cx="50" cy="50" r="50" fill="${a.soft}"/>
  <path d="${starPath(50, 50, 44, 44 * k, n, rot)}" fill="${a.c}" opacity=".9"/>
  <path d="${starPath(50, 50, 33, 33 * k, n, rot + Math.PI / n)}" fill="${b.c}" opacity=".85"/>
  <path d="${starPath(50, 50, 21, 21 * 0.74, 8, rot)}" fill="#fff" opacity=".92"/>
  <circle cx="50" cy="50" r="6.500" fill="${b.dk}" opacity=".8"/>
  <circle cx="50" cy="50" r="46.500" fill="none" stroke="${BR2}" stroke-width="1.200" opacity=".9"/>
  </svg>`;
}

// ---------- spot illustrations for lessons ----------
// 240x170 canvas; each sits on a pointed arch tinted with the current light's colour.
const SPOTS = {
  lantern: (p) => `
    <circle cx="120" cy="92" r="58" fill="var(--snow)" opacity=".45"/><circle cx="120" cy="92" r="38" fill="${GLOW}" opacity=".7"/>
    <g transform="translate(86 34) scale(.85)">${lanternBody(p, true)}</g>
    ${sparkle(68, 62, 7)}${sparkle(176, 80, 5)}${sparkle(160, 40, 4, '#fff', .8)}`,
  arches: (p) => `
    <path d="M62 152V98C62 72 84 62 98 46C112 62 134 72 134 98V152Z" fill="${p.c}" opacity=".9"/>
    <path d="M106 152V98C106 72 128 62 142 46C156 62 178 72 178 98V152Z" fill="${p.dk}" opacity=".5"/>
    <path d="${starPath(120, 108, 13, 9.500)}" fill="#fff"/>
    <path d="M52 152H188" stroke="${BR}" stroke-width="3" stroke-linecap="round"/>
    ${sparkle(120, 34, 6, GOLD)}${sparkle(74, 40, 4)}${sparkle(170, 36, 4)}`,
  mirror: (p) => `
    <ellipse cx="120" cy="84" rx="38" ry="48" fill="#fff" stroke="${BR}" stroke-width="4"/>
    <ellipse cx="120" cy="84" rx="30" ry="40" fill="${p.c}" opacity=".32"/>
    <path d="M104 66L118 52M108 82L130 60" stroke="#fff" stroke-width="4" stroke-linecap="round"/>
    <path d="M120 132V148M96 151H144" stroke="${BR}" stroke-width="4" stroke-linecap="round"/>
    <path d="${starPath(120, 31, 8, 5.500)}" fill="${GOLD}"/>
    ${sparkle(72, 58, 5)}${sparkle(172, 110, 6)}`,
  chai: (p) => `
    <ellipse cx="120" cy="143" rx="72" ry="7" fill="${p.dk}" opacity=".25"/>
    <g id="cupL"><ellipse cx="90" cy="138" rx="30" ry="5.500" fill="${p.c}"/>
    <path d="M69 98H111L107 128Q106 134 99 134H81Q74 134 73 128Z" fill="#fff" stroke="${BR}" stroke-width="2.500"/>
    <ellipse cx="90" cy="99" rx="20" ry="4" fill="#C9905A"/>
    <path d="M70 106q-11 3-8 13q3 8 12 6" fill="none" stroke="${BR}" stroke-width="2.500" stroke-linecap="round"/>
    <path d="M90 86q-6-8 0-15q6-8 0-15" fill="none" stroke="#fff" stroke-width="3.500" stroke-linecap="round"/></g>
    <g><ellipse cx="152" cy="138" rx="30" ry="5.500" fill="${p.c}"/>
    <path d="M131 98H173L169 128Q168 134 161 134H143Q136 134 135 128Z" fill="#fff" stroke="${BR}" stroke-width="2.500"/>
    <ellipse cx="152" cy="99" rx="20" ry="4" fill="#C9905A"/>
    <path d="M172 106q11 3 8 13q-3 8-12 6" fill="none" stroke="${BR}" stroke-width="2.500" stroke-linecap="round"/>
    <path d="M152 86q6-8 0-15q-6-8 0-15" fill="none" stroke="#fff" stroke-width="3.500" stroke-linecap="round"/></g>`,
  speech: (p) => `
    <path d="M74 50H132Q148 50 148 66V92Q148 108 132 108H92L72 124V108Q58 106 58 92V66Q58 50 74 50Z" fill="${p.c}"/>
    <circle cx="86" cy="79" r="4.500" fill="#fff"/><circle cx="103" cy="79" r="4.500" fill="#fff"/><circle cx="120" cy="79" r="4.500" fill="#fff"/>
    <path d="M118 88H168Q182 88 182 102V122Q182 136 168 136V150L150 136H118Q104 136 104 122V102Q104 88 118 88Z" fill="#fff" stroke="${BR}" stroke-width="2.500"/>
    <path d="M143 124s-10-6-10-13a5.500 5.500 0 0110-3a5.500 5.500 0 0110 3c0 7-10 13-10 13z" fill="${p.dk}" opacity=".75"/>
    ${sparkle(170, 58, 6)}${sparkle(66, 140, 4)}`,
  bridge: (p) => `
    <path d="M36 138Q60 130 84 138T132 138T180 138T204 136V170H36Z" fill="${p.c}" opacity=".5"/>
    <path d="M36 170V120Q52 110 70 120V170Z" fill="${p.dk}" opacity=".5"/><path d="M204 170V120Q188 110 170 120V170Z" fill="${p.dk}" opacity=".5"/>
    <path d="M58 122Q120 56 182 122H172Q120 74 68 122Z" fill="${BR}"/>
    <path d="M82 100V88M101 86V74M120 80V68M139 86V74M158 100V88" stroke="${BR}" stroke-width="3" stroke-linecap="round"/>
    <path d="M78 90Q120 52 162 90" fill="none" stroke="${BR2}" stroke-width="2.500"/>
    <path d="${starPath(120, 40, 10, 7)}" fill="#fff"/>${sparkle(76, 58, 4)}${sparkle(170, 62, 5)}`,
  mend: (p) => `
    <ellipse cx="120" cy="146" rx="50" ry="6" fill="${p.dk}" opacity=".22"/>
    <path d="M68 84H172Q172 138 120 140Q68 138 68 84Z" fill="#fff" stroke="${BR}" stroke-width="2.500"/>
    <ellipse cx="120" cy="84" rx="52" ry="9" fill="${p.c}" stroke="${BR}" stroke-width="2.500"/>
    <path d="M106 92L115 106L103 118L116 138M115 106L128 112" fill="none" stroke="${GOLD}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="104" y="139" width="32" height="7" rx="3.500" fill="${BR}"/>
    ${sparkle(140, 104, 6, GOLD)}${sparkle(92, 126, 4, GOLD)}${sparkle(160, 52, 5)}${sparkle(78, 54, 4)}`,
  house: (p) => `
    <path d="M44 150H196" stroke="${BR}" stroke-width="3" stroke-linecap="round"/>
    <rect x="62" y="124" width="5" height="26" rx="2" fill="${BR}"/><circle cx="64" cy="114" r="17" fill="${p.dk}" opacity=".55"/><circle cx="56" cy="122" r="10" fill="${p.c}"/>
    <rect x="88" y="90" width="72" height="60" rx="5" fill="#fff" stroke="${BR}" stroke-width="2.500"/>
    <path d="M78 94L124 54L170 94Z" fill="${p.c}" stroke="${BR}" stroke-width="2.500" stroke-linejoin="round"/>
    <path d="M114 150V124Q114 112 124 112Q134 112 134 124V150Z" fill="${p.dk}" opacity=".7"/>
    <rect x="96" y="104" width="12" height="13" rx="6" fill="${GLOW}" stroke="${BR}" stroke-width="1.500"/><rect x="141" y="104" width="12" height="13" rx="6" fill="${GLOW}" stroke="${BR}" stroke-width="1.500"/>
    <path d="${starPath(124, 34, 8, 5.500)}" fill="${GOLD}"/>${sparkle(176, 60, 5)}`,
  coins: (p) => `
    <ellipse cx="120" cy="150" rx="46" ry="5.500" fill="${p.dk}" opacity=".22"/>
    <path d="M98 72H142V80Q160 88 160 110V134Q160 148 146 148H94Q80 148 80 134V110Q80 88 98 80Z" fill="#fff" fill-opacity=".8" stroke="${BR}" stroke-width="2.500"/>
    <rect x="93" y="62" width="54" height="11" rx="4.500" fill="${p.c}" stroke="${BR}" stroke-width="2"/>
    <ellipse cx="120" cy="138" rx="27" ry="6" fill="${GOLD}" stroke="${BR}" stroke-width="1.500"/><ellipse cx="113" cy="128" rx="21" ry="5.500" fill="${GOLD}" stroke="${BR}" stroke-width="1.500"/><ellipse cx="127" cy="119" rx="18" ry="5" fill="${GOLD}" stroke="${BR}" stroke-width="1.500"/>
    <circle cx="120" cy="38" r="10" fill="${GOLD}" stroke="${BR}" stroke-width="1.800"/><path d="${starPath(120, 38, 5, 3.500)}" fill="#fff"/>
    ${sparkle(172, 70, 5)}${sparkle(70, 86, 4)}`,
  moon: (p) => `
    <path d="M48 152H192" stroke="${BR}" stroke-width="3" stroke-linecap="round"/>
    <rect x="56" y="92" width="13" height="60" rx="3" fill="#fff" stroke="${BR}" stroke-width="2"/><path d="M54 92L62.500 76L71 92Z" fill="${p.c}" stroke="${BR}" stroke-width="2" stroke-linejoin="round"/>
    <rect x="171" y="92" width="13" height="60" rx="3" fill="#fff" stroke="${BR}" stroke-width="2"/><path d="M169 92L177.500 76L186 92Z" fill="${p.c}" stroke="${BR}" stroke-width="2" stroke-linejoin="round"/>
    <path d="M82 152V118Q82 82 120 68Q158 82 158 118V152Z" fill="#fff" stroke="${BR}" stroke-width="2.500"/>
    <path d="M108 152V130Q108 116 120 112Q132 116 132 130V152Z" fill="${p.c}"/>
    <path d="M120 68V54" stroke="${BR}" stroke-width="2.500"/>
    <path d="M127 30A12 12 0 1 0 127 52A9.500 9.500 0 1 1 127 30Z" fill="${GOLD}"/>
    ${sparkle(78, 48, 5)}${sparkle(164, 44, 6)}${sparkle(146, 26, 3.500)}${sparkle(98, 28, 3)}`,
  sprout: (p) => `
    <circle cx="170" cy="50" r="14" fill="${GLOW}"/><circle cx="170" cy="50" r="22" fill="${GLOW}" opacity=".4"/>
    <path d="M52 152Q120 116 188 152Z" fill="${p.dk}" opacity=".45"/>
    <path d="M104 136V98" stroke="${p.dk}" stroke-width="3.500" stroke-linecap="round"/>
    <path d="M104 112Q86 110 82 88Q102 88 104 112Z" fill="${p.c}"/><path d="M104 104Q120 98 122 76Q104 80 104 104Z" fill="${p.c}" opacity=".8"/>
    <path d="M142 140V116" stroke="${p.dk}" stroke-width="3" stroke-linecap="round"/>
    <path d="M142 126Q130 124 128 110Q141 110 142 126Z" fill="${p.c}"/><path d="M142 122Q153 118 154 104Q142 106 142 122Z" fill="${p.c}" opacity=".8"/>
    ${sparkle(72, 62, 5)}${sparkle(122, 48, 4)}`,
  horizon: (p) => `
    <circle cx="120" cy="112" r="44" fill="${GLOW}" opacity=".45"/><circle cx="120" cy="112" r="28" fill="#FFE3A0"/>
    <path d="M36 128Q78 98 122 120T204 110V170H36Z" fill="${p.c}" opacity=".6"/>
    <path d="M36 148Q88 122 140 144T204 138V170H36Z" fill="${p.dk}" opacity=".45"/>
    <path d="M126 170Q102 154 128 142Q144 134 124 124" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-dasharray="1 9"/>
    ${sparkle(76, 56, 5)}${sparkle(168, 48, 6)}${sparkle(120, 36, 4)}`,
  phone: (p) => `
    <rect x="90" y="34" width="60" height="112" rx="12" fill="#fff" stroke="${BR}" stroke-width="2.500"/>
    <rect x="97" y="46" width="46" height="82" rx="6" fill="${p.c}" opacity=".3"/>
    <path d="M120 64L136 70V84Q136 98 120 106Q104 98 104 84V70Z" fill="${p.c}" stroke="${p.dk}" stroke-width="1.500" stroke-opacity=".5"/>
    <path d="M112 85L118 91L129 79" fill="none" stroke="#fff" stroke-width="3.500" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="120" cy="137" r="3" fill="${BR2}"/>
    ${sparkle(68, 72, 6)}${sparkle(172, 96, 5)}${sparkle(166, 44, 4)}`,
  scales: (p) => `
    <path d="M120 52V142M96 144H144" stroke="${BR}" stroke-width="4" stroke-linecap="round"/>
    <path d="M70 68H170" stroke="${BR}" stroke-width="4" stroke-linecap="round"/><circle cx="120" cy="56" r="6" fill="${GOLD}" stroke="${BR}" stroke-width="2"/>
    <path d="M70 68L56 100M70 68L84 100M170 68L156 100M170 68L184 100" stroke="${BR2}" stroke-width="2"/>
    <path d="M52 100H88Q84 116 70 116Q56 116 52 100Z" fill="${p.c}" stroke="${BR}" stroke-width="2"/>
    <path d="M152 100H188Q184 116 170 116Q156 116 152 100Z" fill="${p.dk}" fill-opacity=".6" stroke="${BR}" stroke-width="2"/>
    ${sparkle(120, 30, 6, GOLD)}${sparkle(186, 60, 4)}${sparkle(56, 56, 4)}`,
  door: (p) => `
    <path d="M118 152L176 170H84Z" fill="${GLOW}" opacity=".75"/>
    <path d="M86 152V86Q86 52 120 44Q154 52 154 86V152Z" fill="${GLOW}" stroke="${BR}" stroke-width="3"/>
    <path d="M86 152V86Q86 66 96 56L116 70V160Z" fill="${p.c}" stroke="${p.dk}" stroke-width="1.500" stroke-opacity=".6"/>
    <circle cx="108" cy="112" r="3" fill="${BR}"/>
    <path d="M134 78L146 68M138 100H152M134 122L146 132" stroke="#fff" stroke-width="3.500" stroke-linecap="round"/>
    ${sparkle(64, 70, 5)}${sparkle(178, 56, 6)}`,
  book: (p) => `
    <path d="M88 152L152 128M152 152L88 128" stroke="${BR}" stroke-width="4" stroke-linecap="round"/>
    <path d="M120 74Q96 62 66 70V132Q96 124 120 138Z" fill="#fff" stroke="${BR}" stroke-width="2.500" stroke-linejoin="round"/>
    <path d="M120 74Q144 62 174 70V132Q144 124 120 138Z" fill="#fff" stroke="${BR}" stroke-width="2.500" stroke-linejoin="round"/>
    <path d="M78 86Q94 82 108 88M78 100Q94 96 108 102M78 114Q94 110 108 116M132 88Q146 82 162 86M132 102Q146 96 162 100M132 116Q146 110 162 114" fill="none" stroke="${p.c}" stroke-width="2.500" stroke-linecap="round"/>
    <path d="M120 58V44M104 60L96 50M136 60L144 50M90 68L80 62M150 68L160 62" stroke="${GOLD}" stroke-width="3" stroke-linecap="round"/>`,
  // 0.12: spots for the story pages (D-98). Still no faces or figures.
  tent: (p) => `
    <path d="M40 150H200" stroke="${BR}" stroke-width="3" stroke-linecap="round"/>
    <path d="M60 150L120 52L180 150Z" fill="${p.c}"/>
    <path d="M120 52L180 150H150Z" fill="${p.dk}" opacity=".35"/>
    <path d="M108 150Q120 112 132 150Z" fill="#fff"/>
    <path d="M120 52L120 38" stroke="${BR}" stroke-width="3" stroke-linecap="round"/>
    <path d="M188 46A12 12 0 1 0 188 70A9 9 0 1 1 188 46Z" fill="${GOLD}"/>
    ${sparkle(62, 54, 5)}${sparkle(150, 34, 4)}`,
  chair: (p) => `
    <ellipse cx="120" cy="150" rx="60" ry="6" fill="${p.dk}" opacity=".2"/>
    <path d="M92 40H148Q154 40 154 46V100H86V46Q86 40 92 40Z" fill="#fff" stroke="${BR}" stroke-width="3"/>
    <path d="M78 100H162V112H78Z" fill="${p.c}"/>
    <path d="M86 112V150M154 112V150M98 112V140M142 112V140" stroke="${BR}" stroke-width="4" stroke-linecap="round"/>
    <path d="${starPath(120, 70, 12, 8.5)}" fill="${p.c}" opacity=".6"/>
    ${sparkle(184, 52, 5)}${sparkle(56, 76, 4)}`,
  mountain: (p) => `
    <path d="M30 152L92 62L124 106L150 72L210 152Z" fill="${p.c}" opacity=".85"/>
    <path d="M92 62L108 86L98 82L88 92L80 80Z" fill="#fff" opacity=".9"/>
    <path d="M150 72L162 90L152 86L144 94Z" fill="#fff" opacity=".85"/>
    <path d="M30 152H210" stroke="${BR}" stroke-width="3" stroke-linecap="round"/>
    <path d="M62 36A13 13 0 1 0 62 62A10 10 0 1 1 62 36Z" fill="${GOLD}"/>
    ${sparkle(176, 40, 5)}${sparkle(120, 30, 4)}`,
  map: (p) => `
    <path d="M50 52L96 40L144 52L190 40V136L144 148L96 136L50 148Z" fill="#fff" stroke="${BR}" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M96 40V136M144 52V148" stroke="${BR2}" stroke-width="2"/>
    <path d="M70 118Q100 70 124 98T172 66" fill="none" stroke="${p.dk}" stroke-width="3" stroke-dasharray="2 7" stroke-linecap="round"/>
    <circle cx="70" cy="118" r="7" fill="${p.c}"/><circle cx="172" cy="66" r="7" fill="${p.dk}"/>`,
  card: (p) => `
    <rect x="62" y="34" width="116" height="118" rx="12" fill="#fff" stroke="${BR}" stroke-width="2.5"/>
    <rect x="76" y="50" width="30" height="30" rx="8" fill="${p.soft}"/>
    <path d="M116 56H164M116 68H150M76 94H164M76 106H150M76 118H158" stroke="${BR2}" stroke-width="4" stroke-linecap="round"/>
    <path d="M150 148s-20-12-20-26a10 10 0 0120-6a10 10 0 0120 6c0 14-20 26-20 26z" fill="${p.c}"/>`,
  key: (p) => `
    <circle cx="88" cy="92" r="30" fill="none" stroke="${BR}" stroke-width="9"/>
    <circle cx="88" cy="92" r="30" fill="${p.c}" opacity=".35"/>
    <path d="M118 92H190M168 92V112M184 92V106" stroke="${BR}" stroke-width="9" stroke-linecap="round"/>
    <path d="${starPath(88, 92, 13, 9)}" fill="#fff"/>
    ${sparkle(170, 56, 6, GOLD)}${sparkle(60, 140, 4)}`,
  arrow: (p) => `
    <circle cx="160" cy="94" r="38" fill="${p.soft}" stroke="${p.c}" stroke-width="4"/>
    <circle cx="160" cy="94" r="20" fill="${p.c}" opacity=".5"/>
    <path d="M44 94H146" stroke="${p.dk}" stroke-width="5" stroke-linecap="round"/>
    <path d="M132 80L150 94L132 108" fill="none" stroke="${p.dk}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M44 94L34 82M44 94L34 106" stroke="${BR}" stroke-width="4" stroke-linecap="round"/>`,
  crack: (p) => `
    <path d="M120 150s-56-32-56-72a28 28 0 0156-12a28 28 0 0156 12c0 40-56 72-56 72z" fill="${p.c}"/>
    <path d="M120 66L110 90L128 104L114 128L120 150" fill="none" stroke="#fff" stroke-width="5" stroke-linejoin="round"/>
    ${sparkle(60, 50, 4)}${sparkle(184, 54, 5)}`,
  shield: (p) => `
    <path d="M120 34L170 52V92Q170 132 120 152Q70 132 70 92V52Z" fill="${p.c}" stroke="${BR}" stroke-width="3"/>
    <path d="M120 48L156 62V92Q156 122 120 138Z" fill="#fff" opacity=".45"/>
    <path d="M54 80L36 70M54 100H34M54 120L36 130M186 80L204 70M186 100H206M186 120L204 130" stroke="${p.dk}" stroke-width="3" stroke-linecap="round" opacity=".6"/>`,
  wall: (p) => `
    <g fill="${p.c}" stroke="#fff" stroke-width="3">
    <rect x="54" y="120" width="44" height="26"/><rect x="98" y="120" width="44" height="26"/><rect x="142" y="120" width="44" height="26"/>
    <rect x="76" y="94" width="44" height="26"/><rect x="120" y="94" width="44" height="26"/>
    <rect x="54" y="68" width="44" height="26"/><rect x="98" y="68" width="44" height="26"/><rect x="142" y="68" width="44" height="26"/>
    <rect x="76" y="42" width="44" height="26"/><rect x="120" y="42" width="44" height="26"/></g>
    <path d="M40 146H200" stroke="${BR}" stroke-width="3" stroke-linecap="round"/>`,
  breath: (p) => `
    <circle cx="120" cy="92" r="56" fill="var(--snow)" opacity=".4"/><circle cx="120" cy="92" r="40" fill="${p.c}" opacity=".35"/>
    <path d="${starPath(120, 92, 26, 19)}" fill="#fff"/><path d="${starPath(120, 92, 12, 8.500, 8, 0)}" fill="${p.c}"/>`,
};

// `close` crops in on the drawing, for small places such as the buttons on the first screen.
export function spot(name, color, close = false) {
  const p = PAL[color] || PAL.rose;
  const body = (SPOTS[name] || SPOTS.lantern)(p);
  return `<svg class="spot" viewBox="${close ? '34 4 172 168' : '0 0 240 170'}" aria-hidden="true">
  <path d="M36 170V86C36 46 78 28 120 6C162 28 204 46 204 86V170Z" fill="${p.soft}"/>
  <path d="M44 170V88C44 52 82 36 120 16C158 36 196 52 196 88V170" fill="none" stroke="#fff" stroke-width="1.500" opacity=".9"/>
  ${body}</svg>`;
}

// ---------- scenes ----------
// The foot of a lesson: a sun behind three hills, in the light's colour. CSS moves the sun (--p, app.css).
export function sceneDawn(color) {
  const p = PAL[color] || PAL.rose, g = id('dawn');
  return `<svg viewBox="0 0 360 282" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
  <defs><radialGradient id="${g}"><stop offset="0" stop-color="#FFF3C4" stop-opacity=".95"/><stop offset=".45" stop-color="#FFE9B0" stop-opacity=".5"/><stop offset="1" stop-color="#FFE9B0" stop-opacity="0"/></radialGradient></defs>
  <g class="l-stars">${sparkle(52, 40, 4.5)}${sparkle(118, 16, 3.5)}${sparkle(196, 46, 4)}${sparkle(322, 24, 4.5)}</g>
  <g class="l-sun"><circle cx="262" cy="86" r="84" fill="url(#${g})"/><circle cx="262" cy="86" r="25" fill="#FFF6D8"/><circle cx="262" cy="86" r="25" fill="none" stroke="${GOLD}" stroke-opacity=".7" stroke-width="1.4"/></g>
  <path d="M0 150Q88 104 178 138T360 122V282H0Z" fill="${p.soft}"/><path d="M0 150Q88 104 178 138T360 122V282H0Z" fill="${p.c}" opacity=".2"/>
  <path d="M0 182Q100 140 200 174T360 162V282H0Z" fill="${p.c}" opacity=".2"/>
  <path d="M0 216Q110 182 220 210T360 200V282H0Z" fill="var(--snow)" opacity=".6"/>
  </svg>`;
}

// Welcome hero: seven lights climbing toward a crescent.
export function sceneAscent() {
  const pts = [[70, 318], [128, 282], [196, 250], [236, 206], [190, 164], [140, 126], [192, 84]];
  const path = 'M40 352C56 330 60 322 70 318S108 300 128 282S170 262 196 250S246 232 236 206S214 176 190 164S136 150 140 126S170 96 192 84';
  const lights = pts.map(([x, y], i) => {
    const p = PAL[PAL_KEYS[i]];
    const s = 0.2 + i * 0.012;
    return `<circle cx="${x}" cy="${y + 6}" r="${17 - i * 0.6}" fill="${p.c}" opacity=".28"/><circle cx="${x}" cy="${y + 6}" r="${9 - i * 0.3}" fill="${p.c}" opacity=".45"/>
    <g transform="translate(${x - 40 * s} ${y - 50 * s}) scale(${s})">${lanternBody(p, true)}</g>`;
  }).join('');
  return `<svg class="scene" viewBox="0 0 320 380" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
  <defs><linearGradient id="skyA" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--sky)"/><stop offset=".55" stop-color="var(--veil-2)"/><stop offset="1" stop-color="var(--apricot-s)"/></linearGradient></defs>
  <rect width="320" height="380" fill="url(#skyA)"/>
  <path d="M252 34A22 22 0 1 0 252 76A17 17 0 1 1 252 34Z" fill="#fff" opacity=".95"/>
  ${sparkle(60, 50, 6)}${sparkle(112, 30, 4)}${sparkle(170, 46, 5)}${sparkle(34, 120, 4)}${sparkle(288, 130, 5)}${sparkle(94, 88, 3)}${sparkle(276, 220, 4)}${sparkle(40, 220, 5)}
  <path d="M0 240Q70 190 150 226T320 200V380H0Z" fill="var(--lilac-s)" opacity=".9"/>
  <path d="M0 292Q90 244 180 280T320 262V380H0Z" fill="var(--ground-1)" opacity=".9"/>
  <path d="M0 338Q100 300 200 330T320 320V380H0Z" fill="var(--apricot-s)"/>
  <path d="${path}" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-dasharray="1 8" opacity=".95"/>
  ${lights}
  </svg>`;
}

// A low horizon for the profile conversation: three soft hills and one small thing to look at,
// different in each chapter (the home that raised you, the day's sun, the road ahead, the night's lamp).
const HORIZON = {
  roots: (p) => `
    <g class="hz-a"><path d="M300 138V112" stroke="${BR}" stroke-width="2.600" stroke-linecap="round"/>
    <circle cx="300" cy="102" r="16" fill="${p.c}" opacity=".75"/><circle cx="290" cy="111" r="10.500" fill="${p.c}" opacity=".6"/><circle cx="311" cy="112" r="9.500" fill="${p.c}" opacity=".6"/></g>
    <g transform="translate(226 90)">
      <path d="M0 50V23Q0 17 5.500 14L24 2L42.500 14Q48 17 48 23V50Z" fill="#fff" stroke="${BR}" stroke-width="1.800" stroke-linejoin="round"/>
      <path d="M17.500 50V37Q17.500 28 24 25.500Q30.500 28 30.500 37V50Z" fill="${p.c}" opacity=".85"/>
      <rect x="6.500" y="24" width="7" height="9.500" rx="3.500" fill="${GLOW}" stroke="${BR2}"/><rect x="34.500" y="24" width="7" height="9.500" rx="3.500" fill="${GLOW}" stroke="${BR2}"/>
      <path d="${starPath(24, 13.500, 3.600, 2.500)}" fill="${GOLD}"/>
    </g>
    ${sparkle(58, 62, 5, '#fff', .9)}${sparkle(120, 34, 3.500, '#fff', .8)}${sparkle(196, 58, 4, '#fff', .85)}`,
  days: (p) => `
    <g class="hz-a"><circle cx="96" cy="112" r="46" fill="${GLOW}" opacity=".5"/><circle cx="96" cy="112" r="27" fill="#FFF8DC"/><circle cx="96" cy="112" r="27" fill="none" stroke="${GOLD}" stroke-width="1.600"/>
    ${Array.from({ length: 9 }, (_, i) => { const a = Math.PI + (i * Math.PI) / 8; return `<path d="M${(96 + Math.cos(a) * 35).toFixed(1)} ${(112 + Math.sin(a) * 35).toFixed(1)}L${(96 + Math.cos(a) * 44).toFixed(1)} ${(112 + Math.sin(a) * 44).toFixed(1)}" stroke="${GOLD}" stroke-width="2.200" stroke-linecap="round"/>`; }).join('')}</g>
    <g fill="${p.dk}" opacity=".3"><path d="M232 142Q232 118 252 111Q272 118 272 142Z"/><path d="M251 111V101" stroke="${p.dk}" stroke-width="2" /><circle cx="251" cy="99" r="2.400"/>
    <path d="M286 142V98Q286 93 290 91Q294 93 294 98V142Z"/><path d="M290 91V84" stroke="${p.dk}" stroke-width="1.800"/><rect x="283.500" y="108" width="13" height="3" rx="1.500"/></g>
    ${sparkle(190, 46, 4, '#fff', .9)}${sparkle(318, 64, 5, '#fff', .85)}`,
  ahead: (p) => `
    <path d="M132 282C120 256 196 240 150 222C176 200 112 186 164 168S222 154 208 138" fill="none" stroke="#fff" stroke-width="3.200" stroke-linecap="round" stroke-dasharray="1 8.500"/>
    <g class="hz-a"><circle cx="210" cy="112" r="34" fill="${GLOW}" opacity=".55"/>
    <path d="M194 138V113Q194 99 210 91Q226 99 226 113V138Z" fill="${p.c}" opacity=".9"/>
    <path d="M200.500 138V115Q200.500 106 210 100.500Q219.500 106 219.500 115V138Z" fill="${GLOW}"/>
    <path d="${starPath(210, 76, 6.500, 4.600)}" fill="${GOLD}"/></g>
    ${sparkle(66, 70, 5, '#fff', .9)}${sparkle(286, 52, 4, '#fff', .85)}${sparkle(318, 104, 3.500, '#fff', .8)}`,
  words: (p) => `
    <path d="M286 30A20 20 0 1 0 286 68A15.500 15.500 0 1 1 286 30Z" fill="#fff" opacity=".95"/>
    <g class="hz-a"><circle cx="92" cy="118" r="38" fill="${GLOW}" opacity=".6"/>
    <g transform="translate(74 82) scale(.45)">${lanternBody(p, true)}</g></g>
    ${sparkle(150, 44, 5, '#fff', .9)}${sparkle(210, 78, 3.500, '#fff', .85)}${sparkle(332, 96, 4, '#fff', .85)}${sparkle(40, 52, 4, '#fff', .8)}`,
};
export function sceneHorizon(name, color) {
  const p = PAL[color] || PAL.rose;
  return `<svg class="horizon" viewBox="0 0 360 282" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
  <path d="M0 124Q88 76 178 112T360 96V282H0Z" fill="${p.c}" opacity=".2"/>
  ${(HORIZON[name] || HORIZON.roots)(p)}
  <path d="M0 160Q100 116 200 152T360 140V282H0Z" fill="${p.c}" opacity=".3"/>
  <path d="M0 198Q110 162 220 192T360 182V282H0Z" fill="var(--snow)" opacity=".72"/>
  </svg>`;
}

// The weekend slider's scene. One CSS variable on the container, --t from 0 to 1, blends it:
// 0 a still night (moon, stars, fireflies, one lit window, one cup), 0.5 dusk with tea for two,
// 1 a full house (every window lit, strings of lights, a crowded tray, talk rising from the courtyard).
// Classes: wk-night, wk-warm, wk-moon, wk-stars, wk-veil, wk-lights, wk-flies fade with --t;
// wk-th appears once --t passes its own --th. People are heard, not drawn.
export function sceneWeekend() {
  const q = (a, b, c, t) => [(1 - t) ** 2 * a[0] + 2 * (1 - t) * t * b[0] + t * t * c[0], (1 - t) ** 2 * a[1] + 2 * (1 - t) * t * b[1] + t * t * c[1]];
  const colours = PAL_KEYS.map((k) => PAL[k].c);
  let n = 0;
  const bulbs = (a, b, c, count) => Array.from({ length: count }, (_, i) => {
    const [x, y] = q(a, b, c, (i + 1) / (count + 1)), col = colours[n++ % colours.length];
    return `<g class="wk-bulb" style="--i:${n}"><circle cx="${x.toFixed(1)}" cy="${(y + 4).toFixed(1)}" r="7.500" fill="${col}" opacity=".3"/><circle cx="${x.toFixed(1)}" cy="${(y + 4).toFixed(1)}" r="3.300" fill="${col}"/><circle cx="${(x - 0.9).toFixed(1)}" cy="${(y + 3).toFixed(1)}" r="1.100" fill="#fff" opacity=".85"/></g>`;
  }).join('');
  const win = (x, th) => `<rect x="${x}" y="112" width="10" height="17" rx="5" fill="#2B2850" opacity=".2"/>` +
    `<rect ${th == null ? '' : `class="wk-th" style="--th:${th}"`} x="${x}" y="112" width="10" height="17" rx="5" fill="${GLOW}" stroke="${GOLD}" stroke-width=".800"/>`;
  const cup = (x, th) => `<g ${th == null ? '' : `class="wk-th" style="--th:${th}"`} transform="translate(${x} 163)"><path d="M-4.500 -7H4.500L3.300 0H-3.300Z" fill="#fff" stroke="${BR}" stroke-width="1"/><path d="M4.300 -5.500Q8 -4.500 4 -1.500" fill="none" stroke="${BR}" stroke-width="1"/><path class="wk-steam" d="M0 -9q-2.500 -3 0 -6t0 -6" fill="none" stroke="#fff" stroke-width="1.200" stroke-linecap="round" opacity=".8"/></g>`;
  const bubble = (x, y, th, d) => `<g class="wk-th" style="--th:${th}"><g class="wk-bub" style="--d:${d}s"><path d="M${x} ${y}h16a6 6 0 010 12h-9l-4.500 4v-4h-2.500a6 6 0 010-12z" fill="#fff" opacity=".95"/><circle cx="${x + 3}" cy="${y + 6}" r="1.300" fill="${BR}"/><circle cx="${x + 8}" cy="${y + 6}" r="1.300" fill="${BR}"/><circle cx="${x + 13}" cy="${y + 6}" r="1.300" fill="${BR}"/></g></g>`;
  const fly = (x, y, i) => `<g class="wk-fly" style="--i:${i}"><circle cx="${x}" cy="${y}" r="4.500" fill="${GLOW}" opacity=".35"/><circle cx="${x}" cy="${y}" r="1.500" fill="#FFFBE0"/></g>`;
  return `<svg class="weekend" viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
  <defs>
    <linearGradient id="wkDusk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#C9B8EE"/><stop offset=".6" stop-color="#F3CFDC"/><stop offset="1" stop-color="#FBE3CF"/></linearGradient>
    <linearGradient id="wkNight" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2E2D6C"/><stop offset=".62" stop-color="#5B50A2"/><stop offset="1" stop-color="#9483CD"/></linearGradient>
    <linearGradient id="wkWarm" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F0A98F"/><stop offset=".55" stop-color="#F8CC9C"/><stop offset="1" stop-color="#FDEACB"/></linearGradient>
    <radialGradient id="wkGlow" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#FFF1C2" stop-opacity=".95"/><stop offset="1" stop-color="#FFF1C2" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="320" height="200" fill="url(#wkDusk)"/>
  <rect class="wk-night" width="320" height="200" fill="url(#wkNight)"/>
  <rect class="wk-warm" width="320" height="200" fill="url(#wkWarm)"/>
  <g class="wk-moon"><circle cx="66" cy="42" r="30" fill="url(#wkGlow)" opacity=".5"/><path d="M74 21A21 21 0 1 0 74 61A16.500 16.500 0 1 1 74 21Z" fill="#fff"/></g>
  <g class="wk-stars">${[[118, 26, 4.5], [150, 52, 3], [188, 22, 5], [226, 44, 3.5], [262, 20, 4.5], [296, 50, 3.5], [24, 78, 3], [300, 96, 3]].map(([x, y, r], i) => `<g class="wk-star" style="--i:${i}">${sparkle(x, y, r)}</g>`).join('')}</g>
  <path d="M0 134Q84 106 172 126T320 114V200H0Z" fill="#2B2850" opacity=".13"/>
  <path d="M0 158Q92 148 182 154T320 150V200H0Z" fill="#fff" opacity=".55"/>
  <g><path d="M58 158V112" stroke="${BR}" stroke-width="3.200" stroke-linecap="round"/><path d="M58 126Q70 122 80 114" fill="none" stroke="${BR}" stroke-width="2" stroke-linecap="round"/>
    <circle cx="58" cy="98" r="23" fill="#7DC79A"/><circle cx="41" cy="111" r="14.500" fill="#8FD0A8"/><circle cx="75" cy="108" r="13" fill="#6DBB8C"/></g>
  <g><path d="M172 158V104Q172 98 178 95.500L232 70L286 95.500Q292 98 292 104V158Z" fill="#FFFBF4" stroke="${BR}" stroke-width="1.700" stroke-linejoin="round"/>
    <path d="${starPath(232, 91, 6.500, 4.600)}" fill="${GOLD}"/>
    <path d="M221 158V134Q221 123 232 118.500Q243 123 243 134V158Z" fill="#EC8A9B"/></g>
  <g><rect x="80" y="163" width="96" height="5" rx="2.500" fill="#fff" stroke="${BR}" stroke-width="1.100"/><path d="M90 168V178M166 168V178" stroke="${BR}" stroke-width="2" stroke-linecap="round"/></g>
  <g class="wk-grass" fill="none" stroke="#5FAE80" stroke-width="1.600" stroke-linecap="round"><path d="M14 182q1-11 5-15M19 182q0-9 4-12M24 182q2-8 7-10"/><path d="M286 184q1-10 5-14M291 184q0-8 4-11M297 184q2-7 6-9"/></g>
  <rect class="wk-veil" width="320" height="200" fill="#25245C"/>
  <path class="wk-th" style="--th:.52" d="M221 158V134Q221 123 232 118.500Q243 123 243 134V158Z" fill="${GLOW}"/>
  ${win(256, null)}${win(202, 0.28)}${win(272, 0.52)}${win(186, 0.74)}
  <ellipse class="wk-warm" cx="200" cy="170" rx="150" ry="26" fill="url(#wkGlow)" opacity=".8"/>
  <g><circle cx="81" cy="124" r="13" fill="url(#wkGlow)"/><g transform="translate(74.600 113) scale(.16)">${lanternBody(PAL.honey, true)}</g></g>
  <g class="wk-lights"><path d="M60 82Q146 124 232 70Q272 104 312 82" fill="none" stroke="${BR}" stroke-width="1"/>
    ${bulbs([60, 82], [146, 124], [232, 70], 7)}${bulbs([232, 70], [272, 104], [312, 82], 3)}</g>
  ${cup(128, null)}${cup(144, 0.3)}
  <g class="wk-th" style="--th:.3" transform="translate(111 163)"><path d="M-6 0Q-8 -9 0 -10Q8 -9 6 0Z" fill="#fff" stroke="${BR}" stroke-width="1"/><path d="M-6 -6Q-11 -6 -9 -1M6 -6L10 -9" fill="none" stroke="${BR}" stroke-width="1"/><circle cx="0" cy="-11" r="1.300" fill="${BR}"/></g>
  ${cup(96, 0.56)}${cup(158, 0.56)}${cup(170, 0.78)}
  <g class="wk-flies">${[[24, 150], [44, 170], [102, 142], [132, 186], [18, 128], [270, 172], [304, 138], [208, 184]].map(([x, y], i) => fly(x, y, i)).join('')}</g>
  ${bubble(120, 128, 0.56, 0)}${bubble(196, 136, 0.66, 1.2)}${bubble(258, 132, 0.78, 0.5)}${bubble(152, 108, 0.9, 1.9)}
  </svg>`;
}
// What rides on the slider's thumb: a moon, a cup, a cluster of lights.
export function weekendKnob() {
  return `<svg class="kn-moon" viewBox="0 0 24 24" aria-hidden="true"><path d="M15.500 4.500A8 8 0 1 0 15.500 19.500A6.200 6.200 0 1 1 15.500 4.500Z" fill="#5B50A2"/></svg>` +
    `<svg class="kn-cup" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 10H17L15.600 18.500H7.400Z" fill="${BR}"/><path d="M17 11.500Q21 12.500 16.200 16.500" fill="none" stroke="${BR}" stroke-width="1.700"/><path d="M10 7.500q-1.500-2 0-4M13.500 7.500q-1.500-2 0-4" fill="none" stroke="${BR2}" stroke-width="1.500" stroke-linecap="round"/></svg>` +
    `<svg class="kn-many" viewBox="0 0 24 24" aria-hidden="true"><circle cx="7" cy="9" r="3.400" fill="#EC8A9B"/><circle cx="16.500" cy="8" r="3.400" fill="#E6B93F"/><circle cx="12" cy="16" r="3.400" fill="#58BFCB"/><circle cx="19" cy="16.500" r="2.200" fill="#AA8BE3"/><circle cx="5" cy="17" r="2.200" fill="#74C492"/></svg>`;
}

// An arch gate with a soft glow behind it: used for "opens later" states.
export function sceneGate(color = 'aqua', locked = true) {
  const p = PAL[color];
  return `<svg class="scene-sm" viewBox="0 0 240 190" aria-hidden="true">
  <circle cx="120" cy="100" r="78" fill="${p.soft}"/><circle cx="120" cy="100" r="52" fill="#fff" opacity=".7"/>
  <path d="M74 172V96C74 62 98 48 120 30C142 48 166 62 166 96V172Z" fill="${p.c}" opacity=".85"/>
  <path d="M88 172V100C88 76 104 64 120 50C136 64 152 76 152 100V172Z" fill="${locked ? '#fff' : GLOW}" opacity="${locked ? '.55' : '1'}"/>
  ${locked ? `<g transform="translate(105 100)"><rect x="0" y="12" width="30" height="24" rx="6" fill="${p.dk}" opacity=".8"/><path d="M7 12V7a8 8 0 0116 0v5" fill="none" stroke="${p.dk}" stroke-width="4" opacity=".8"/></g>` : `<path d="${starPath(120, 112, 18, 13)}" fill="${GOLD}"/>`}
  <path d="M56 172H184" stroke="${BR}" stroke-width="3" stroke-linecap="round"/>
  ${sparkle(44, 60, 6, p.c)}${sparkle(200, 76, 5, p.c)}${sparkle(186, 30, 4, p.c)}</svg>`;
}

// Open notebook with a pen: empty journal state.
export function scenePage(color = 'lilac') {
  const p = PAL[color];
  return `<svg class="scene-sm" viewBox="0 0 240 190" aria-hidden="true">
  <circle cx="120" cy="98" r="78" fill="${p.soft}"/>
  <rect x="70" y="40" width="100" height="126" rx="10" fill="#fff" stroke="${BR}" stroke-width="2.500"/>
  <path d="M88 70H152M88 90H152M88 110H134" stroke="${p.c}" stroke-width="3" stroke-linecap="round"/>
  <path d="M146 150L176 100L188 108L158 158L144 164Z" fill="${p.c}" stroke="${p.dk}" stroke-width="1.500" stroke-opacity=".5"/>
  <path d="${starPath(96, 138, 9, 6.500)}" fill="${GOLD}"/>
  ${sparkle(46, 70, 6, p.c)}${sparkle(200, 60, 5, p.c)}</svg>`;
}

// Two sealed/unsealed letters for the simultaneous reveal.
export function letter(color, sealed) {
  const p = PAL[color];
  return `<svg viewBox="0 0 120 90" class="letter" aria-hidden="true">
  <rect x="6" y="14" width="108" height="70" rx="10" fill="#fff" stroke="${BR}" stroke-width="2.500"/>
  ${sealed
    ? `<path d="M8 20L60 58L112 20" fill="none" stroke="${BR}" stroke-width="2.500" stroke-linejoin="round"/><circle cx="60" cy="56" r="13" fill="${p.c}"/><path d="${starPath(60, 56, 7.500, 5.200)}" fill="#fff"/>`
    : `<path d="M8 20L60 -6L112 20" fill="${p.soft}" stroke="${BR}" stroke-width="2.500" stroke-linejoin="round"/><path d="M24 36H96M24 50H96M24 64H72" stroke="${p.c}" stroke-width="3" stroke-linecap="round"/>`}
  </svg>`;
}

// Faint tiling of eight-point stars, used as a background texture.
export function starTile(color = '#fff', op = 0.5) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="56" height="56" viewBox="0 0 56 56"><path d="${starPath(28, 28, 11, 8.200)}" fill="none" stroke="${color}" stroke-opacity="${op}" stroke-width="1"/><path d="${starPath(0, 0, 6, 4.400)}M${0} 0" fill="none" stroke="${color}" stroke-opacity="${op * 0.7}" stroke-width="1"/><path d="${starPath(56, 56, 6, 4.400)}" fill="none" stroke="${color}" stroke-opacity="${op * 0.7}" stroke-width="1"/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

// The sun or the moon of each time of day, for the path's header and the sky sheet. 48x48.
const sun = (y, r, rays, fill = '#FFE08A') => `<circle cx="24" cy="${y}" r="${r + 7}" fill="#F6C65B" opacity=".22"/>` +
  Array.from({ length: rays }, (_, i) => { const a = (i * 2 * Math.PI) / rays - Math.PI / 2, at = (k) => `${(24 + Math.cos(a) * k).toFixed(1)} ${(y + Math.sin(a) * k).toFixed(1)}`; return `<path d="M${at(r + 3.5)}L${at(r + 7)}" stroke="${GOLD}" stroke-width="2" stroke-linecap="round"/>`; }).join('') +
  `<circle cx="24" cy="${y}" r="${r}" fill="${fill}" stroke="${BR}" stroke-width="1.4"/>`;
const crescent = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><circle r="19" fill="#FFEFC2" opacity=".13"/><path d="M14 1.200A14 14 0 1 1 -1.200 -14A10.900 10.900 0 0 0 14 1.200Z" fill="#FFEFC2" stroke="${BR2}" stroke-width="1"/></g>`;
const ground = `<path d="M7 34H41" stroke="${BR}" stroke-width="2" stroke-linecap="round"/><path d="M14 39H34" stroke="${BR2}" stroke-width="2" stroke-linecap="round"/>`;
const above = (inner) => { const c = id('orb'); return `<defs><clipPath id="${c}"><path d="M0 0H48V33H0Z"/></clipPath></defs><g clip-path="url(#${c})">${inner}</g>${ground}`; };
const ORBS = {
  twilight: () => above(`<circle cx="24" cy="36" r="17" fill="#9A83D8" opacity=".45"/>${crescent(23, 18, .72)}`) + sparkle(36, 11, 3.5, '#FFEFC2'),
  dawn: () => above(sun(33, 9, 12, '#FFC9A8')),
  morning: () => above(sun(24, 8.5, 12)),
  noon: () => sun(24, 10, 12),
  afternoon: () => sun(26, 9, 8, '#FFD071'),
  sunset: () => above(sun(32, 11, 0, '#FF9F7A')),
  night: () => crescent(23, 24, 1) + sparkle(35, 15, 4, '#FFEFC2'),
  midnight: () => crescent(23, 25, .9) + sparkle(36, 12, 4, '#FFEFC2') + sparkle(39, 27, 3, '#FFEFC2') + sparkle(12, 9, 2.6, '#FFEFC2'),
};
export const orb = (phase) => `<svg viewBox="0 0 48 48" aria-hidden="true">${(ORBS[phase] || ORBS.dawn)()}</svg>`;
