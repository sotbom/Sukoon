// Small DOM toolkit: element builder, icons, toasts, bottom sheets, haptics.
// No framework and no build step: these few helpers are the whole "UI library".

export function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v; // trusted app content only, never user text
    else if (k === 'style' && typeof v === 'object') {
      for (const [p, val] of Object.entries(v)) el.style.setProperty(p, val);
    } else if (k.startsWith('on') && typeof v === 'function') {
      el.addEventListener(k.slice(2).toLowerCase(), v);
    } else if (k === 'data') Object.assign(el.dataset, v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid == null || kid === false) continue;
    el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  return el;
}

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

// ---------- icons (24px grid, stroke) ----------
const P = {
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  next: '<path d="M9 5l7 7-7 7"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  ticks: '<path d="M2 12.800l4.200 4.200L15 8"/><path d="M11 17l9.500-9"/>',
  send: '<path d="M20.500 3.500L3.500 10.200l6.300 3 3 6.300z"/><path d="M20.500 3.500L9.800 13.200"/>',
  lock: '<rect x="6" y="11" width="12" height="9" rx="2.5"/><path d="M9 11V8a3 3 0 016 0v3"/>',
  finger: '<path d="M7.5 5.2A8 8 0 0120 12v1.5M4.4 8.5A8 8 0 004 11v2.5M8 19.5c-.6-1.8-1-3.8-1-6v-1.5a5 5 0 0110 0v2M12 12v2.5c0 2.700.6 5 1.500 6.500M16.8 17.500c.2-.8.2-1.600.2-2.500M9.5 21c-.7-1.400-1.200-3.400-1.200-6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  star: '<path d="M12 3l2.1 4.9L19 6l-1.9 4.9L21 12l-3.9 1.1L19 18l-4.9-1.9L12 21l-2.1-4.9L5 18l1.9-4.9L3 12l3.9-1.1L5 6l4.9 1.9z"/>',
  bell: '<path d="M6 16.500V11a6 6 0 0112 0v5.500l1.500 1.500h-15zM10 20.500a2.200 2.200 0 004 0M12 5V3.200"/>',
  lantern: '<path d="M12 2.5v2M8.5 7.5c0-1.7 1.6-3 3.5-3s3.5 1.3 3.5 3M7.5 7.5h9l.8 10.2a1.5 1.5 0 01-1.5 1.6H8.2a1.5 1.5 0 01-1.5-1.6zM9.5 19.3l.6 2.2h3.8l.6-2.2M12 11c1.2 1.4 1.4 2.6 0 3.8-1.4-1.2-1.2-2.4 0-3.8z"/>',
  cards: '<rect x="4" y="7" width="13" height="13" rx="3"/><path d="M8 4h9a3 3 0 013 3v9"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
  journal: '<path d="M6 3.5h10.5a2 2 0 012 2V20.5H7.5a2 2 0 01-2-2V4M5.5 17a2 2 0 012-2h11M9.5 8h5M9.5 11.5h3"/>',
  me: '<circle cx="12" cy="9" r="3.6"/><path d="M5 20c.8-3.6 3.6-5.4 7-5.4s6.2 1.8 7 5.4"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
  eyeoff: '<path d="M4 4l16 16M9.9 6A8.6 8.6 0 0112 5.5c6 0 9.5 6.5 9.5 6.5a17 17 0 01-2.8 3.6M6.3 7.7A16.500 16.500 0 002.5 12S6 18.500 12 18.500c1.300 0 2.500-.300 3.600-.800"/>',
  trash: '<path d="M5 7h14M10 7V4.500h4V7M7 7l.800 12.500h8.400L17 7"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.500M12 7.600v.200"/>',
  heart: '<path d="M12 20s-7.500-4.600-7.500-10.200A4.300 4.300 0 0112 7.200a4.300 4.300 0 017.500 2.600C19.500 15.400 12 20 12 20z"/>',
  pen: '<path d="M4 20l1-4.500L16.500 4a2.100 2.100 0 013 3L8 18.500zM14.500 6l3 3"/>',
  shield: '<path d="M12 3l7.500 2.800v5.700c0 4.600-3.200 7.900-7.500 9.500-4.300-1.600-7.500-4.900-7.500-9.500V5.800z"/>',
  refresh: '<path d="M19.500 12a7.500 7.500 0 11-2.300-5.400M19.500 4v4.500H15"/>',
  seal: '<circle cx="12" cy="12" r="6.500"/><path d="M12 8.500l1 2.300 2.500.200-1.900 1.600.600 2.400L12 13.700 9.800 15l.600-2.400-1.900-1.600 2.500-.200z"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5.500l3.500 2"/>',
  chat: '<path d="M4.500 6.500a2 2 0 012-2h11a2 2 0 012 2v8a2 2 0 01-2 2H11l-4.500 3.500v-3.500a2 2 0 01-2-2z"/>',
  photo: '<rect x="3.500" y="5" width="17" height="14" rx="3"/><circle cx="9" cy="10.500" r="1.800"/><path d="M4 17l5-4.500 3.500 3 3-2.500 5 4"/>',
  inbox: '<path d="M4 13.500l2.400-6.800A2.500 2.500 0 018.800 5h6.400a2.500 2.500 0 012.400 1.700L20 13.500v3.500a2 2 0 01-2 2H6a2 2 0 01-2-2zM4 13.500h4.300l1.200 2.300h5l1.200-2.300H20"/>',
  camera: '<path d="M4 9a2 2 0 012-2h1.800l1.400-2h5.600l1.400 2H18a2 2 0 012 2v8.500a2 2 0 01-2 2H6a2 2 0 01-2-2z"/><circle cx="12" cy="13" r="3.400"/>',
  gear: '<path d="M10.300 3.500h3.400l.500 2.400 1.700 1 2.300-.800 1.700 2.900-1.800 1.600v2.800l1.800 1.600-1.700 2.900-2.300-.800-1.700 1-.500 2.400h-3.400l-.500-2.400-1.700-1-2.300.800L4.100 15l1.800-1.600v-2.800L4.100 9l1.700-2.900 2.300.800 1.700-1z"/><circle cx="12" cy="12" r="2.800"/>',
  door: '<path d="M6.500 20.500V5.500a2 2 0 012-2h7a2 2 0 012 2v15M4 20.500h16M14 12.500v.200"/>',
};

export function icon(name, size = 22, cls = '') {
  return `<svg class="ic ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.700" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || ''}</svg>`;
}
// A password box with an eye that shows or hides what is typed (0.9). Returns the box wrapped with its eye;
// the input itself stays the caller's (keep using its .value). Put the input first, so a <label> still names it.
export function withEye(input) {
  const eye = h('button', { type: 'button', class: 'pw-eye', 'aria-label': 'Show password', 'aria-pressed': 'false', html: icon('eye', 20) });
  eye.addEventListener('pointerdown', (e) => e.preventDefault());   // keep the keyboard open
  eye.addEventListener('click', (e) => {
    e.preventDefault();
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    eye.innerHTML = icon(show ? 'eyeoff' : 'eye', 20);
    eye.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
    eye.setAttribute('aria-pressed', String(show));
  });
  return h('span', { class: 'pw-wrap' }, input, eye);
}
export const ic = (name, size, cls) => h('span', { class: 'ic-wrap', html: icon(name, size, cls) });

// Woman or man (D-119): a pink or a blue border, and nothing else (the owner: no dots). genderEdge is the class that
// colours a name card or a round picture; genderSay is the word for a screen reader beside it; genderMark is the word
// with the same border, for a screen about one person.
// Anything else (not given, an older server) shows nothing: the app never guesses.
const GENDER = { woman: 'Woman', man: 'Man' };
export const genderEdge = (g) => (GENDER[g] ? ' ge ge-' + g : '');
export const genderSay = (g) => (GENDER[g] ? h('span', { class: 'gsay' }, ` (${GENDER[g]})`) : null);
export const genderMark = (g) => (GENDER[g] ? h('span', { class: 'gm' + genderEdge(g) }, GENDER[g]) : null);

// ---------- haptics ----------
let nativeHaptics = null;
export function setNativeHaptics(fn) { nativeHaptics = fn; }
export function haptic(kind = 'light') {
  try {
    if (nativeHaptics) return nativeHaptics(kind);
    if (navigator.vibrate) navigator.vibrate(kind === 'success' ? [12, 40, 18] : kind === 'medium' ? 16 : 8);
  } catch { /* haptics are a nicety */ }
}

// ---------- toast ----------
let toastTimer;
export function toast(msg, ms = 2600) {
  let t = $('#toast');
  if (!t) { t = h('div', { id: 'toast', role: 'status' }); document.getElementById('app').append(t); }
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), ms);
}

// ---------- bottom sheet ----------
const open = [];
export function sheet(content, { title, onDismiss } = {}) {
  // why: 'route' when a change of screen closes every sheet (closeAllSheets), so a sheet can tell that the
  // person did not choose to close it. Any other close (a button, the back button, a tap outside) passes nothing.
  const close = (why) => {
    const i = open.indexOf(close);
    if (i < 0) return;
    open.splice(i, 1);
    onDismiss?.(why === 'route' ? 'route' : undefined);
    wrap.classList.remove('show');
    panel.classList.remove('dragging'); panel.style.transform = '';
    setTimeout(() => wrap.remove(), 360);   // after the sheet has finished sliding away
  };
  const grip = h('div', { class: 'sheet-grip' });
  const panel = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true' },
    grip,
    title && h('h3', { class: 'sheet-title' }, title),
    typeof content === 'function' ? content(close) : content,
  );
  const wrap = h('div', { class: 'sheet-wrap', onclick: (e) => { if (e.target === wrap) close(); } }, panel);
  // Dragging the grip down closes the sheet, the same as a tap outside it.
  let from = null, at = 0;
  grip.addEventListener('pointerdown', (e) => { from = e.clientY; at = e.timeStamp; grip.setPointerCapture(e.pointerId); panel.classList.add('dragging'); });
  grip.addEventListener('pointermove', (e) => { if (from != null) panel.style.transform = `translateY(${Math.max(0, e.clientY - from)}px)`; });
  const drop = (e) => {
    if (from == null) return;
    const dy = e.clientY - from, quick = dy > 24 && dy / Math.max(1, e.timeStamp - at) > .5;
    from = null;
    panel.classList.remove('dragging'); panel.style.transform = '';
    if (e.type === 'pointerup' && (dy > 90 || quick)) close();
  };
  grip.addEventListener('pointerup', drop);
  grip.addEventListener('pointercancel', drop);
  document.getElementById('app').append(wrap);
  requestAnimationFrame(() => wrap.classList.add('show'));
  open.push(close);
  return close;
}
export function closeTopSheet() {
  if (!open.length) return false;
  open[open.length - 1]();
  return true;
}
export function closeAllSheets() { while (open.length) open[open.length - 1]('route'); }

export function confirmSheet({ title, body, yes, no = 'Cancel', danger }) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (close, value) => { settled = true; resolve(value); close(); };
    sheet((close) => h('div', { class: 'sheet-body' },
      h('p', { class: 'muted' }, body),
      h('div', { class: 'stack' },
        h('button', { class: 'btn ' + (danger ? 'btn-danger' : 'btn-primary'), onclick: () => { finish(close, true); } }, yes),
        h('button', { class: 'btn btn-quiet', onclick: () => { finish(close, false); } }, no),
      ),
    ), { title, onDismiss: () => { if (!settled) resolve(false); } });
  });
}

// ---------- misc ----------
export function fmtDate(ts) {
  try { return new Date(ts).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }); }
  catch { return ''; }
}
// Navigation. The app is a single page; screens are addressed by the URL hash.
// A small stack mirrors in-app history so "back" never drops the user out of the app by accident.
const stack = [];
let replacing = false;
export function go(hash, replace = false) {
  if (location.hash === hash) return;
  if (replace) { replacing = true; location.replace(location.pathname + location.search + hash); }
  else location.hash = hash;
}
export function noteRoute(hash) {
  if (replacing || !stack.length) { stack[Math.max(0, stack.length - 1)] = hash; replacing = false; }
  else if (stack.length > 1 && stack[stack.length - 2] === hash) stack.pop();
  else if (stack[stack.length - 1] !== hash) stack.push(hash);
}
export const canGoBack = () => stack.length > 1;
export const cameFrom = () => stack[stack.length - 2] || '';
// Redraw the current screen in place (after a change of state), keeping the scroll position.
export const refresh = () => window.dispatchEvent(new Event('app:refresh'));
// The back arrow in the top corner of the first screens, where there is no history to go back through (0.8.5).
export const cornerBack = (onclick) => h('button', { class: 'icon-btn corner-back', 'aria-label': 'Back', onclick, html: icon('back') });
export function back(fallback = '#journey') {
  if (canGoBack()) history.back(); else go(fallback, true);
}
export const ordinal = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh'];
