// The card check (D-125, D-126): both sides of the CNIC, with the live camera only, read on this phone. For now a trial
// for admins and testers, in Settings › Prototype controls. Nothing is saved or sent: see card.js.
import { h, icon, back, haptic } from '../dom.js';
import { S, mayUnlock } from '../store.js';
import { openReader, openWatcher, inPicture } from '../card.js';
import { seenFrom } from '../card-original.js';

const SIDES = {
  front: ['Front of the card', 'Lay your original card flat on a table. Hold the phone above it, and fit the card inside the frame.'],
  back: ['Now the back', 'Turn the card over on the table. The square code must be sharp.'],
};
const LEANS = ['left', 'right', 'top', 'bottom'], HINT = 'Leave the card on the table. Move and tilt the phone until the card fits the frame.';
// A small drawing of a card that turns over, or that lies on a table while a phone moves around it (the class says how).
const drawing = (how = '') => h('div', { class: 'cn-mini ' + how, 'aria-hidden': 'true' }, h('div', {},
  h('span', { class: 'front' }, h('i', { class: 'face' }), h('i', { class: 'flag' }), h('i'), h('i'), h('i')), h('span', { class: 'rear' }, h('i', { class: 'code' }), h('i'), h('i')), how !== 'turn' && h('span', { class: 'phone' }, h('i'))));
const WORDS = { number: 'CNIC number', gender: 'Gender and number agree', person: 'Same as in your profile', adult: '18 or older', dates: 'Dates make sense',
  current: 'Not expired', code: 'The code on the back matches the front', second: 'The number under the code matches',
  place: 'Everything is in its place', colour: 'In colour', shine: 'The flag changes colour' };
const TELL = { ok: 'Yes', no: 'No', unread: 'Not read', unknown: 'New to us' };

// What to say, and which side to take again (null: none).
export function verdict({ steps: s, result, codeFound }) {
  if (result === 'ok') return ['Your card was read', 'Both sides agree, and the card has not expired.', null];
  if (s.current === 'no') return ['This card has expired', 'Please renew it with NADRA, then check the new one here.', null];
  if (s.adult === 'no') return ['Sukoon is for adults', 'The date of birth on this card is less than 18 years ago.', null];
  if (s.person === 'no') return ['This card does not fit your profile', 'The card and your profile say different things about being a woman or a man. Use your own card.', 'front'];
  if (result === 'no') return ['The two sides do not match', 'Take both sides of the same card. If they are, the picture may have been misread: try again in better light.', 'front'];
  // The limits are still guesses, and refused a genuine card (V-16): until they are set from real cards, nobody is refused.
  if (result === 'original') return ['Read, but not sure it is the original', 'The details agree. Sukoon is still learning to tell an original from a copy, so this is not held against your card. Please copy the test numbers below and send them to the team.', 'front'];
  if (s.number === 'unread' || s.dates === 'unread' || s.adult === 'unread' || s.current === 'unread') return ['The front was not clear', 'Hold the phone still, closer, and without glare.', 'front'];
  if (s.shine === 'unread' && s.code !== 'unread' && s.second !== 'unread') return ['Move the phone a little more', 'Take the front again. Then move the phone to each side as the drawing shows, in good light, so that the flag changes colour.', 'front'];
  if (result === 'partly') return ['Your card was read', 'Something on it is new to Sukoon, such as another kind of code. That is not a problem with your card.', null];
  return ['The back was not clear', codeFound ? 'The number under the square code could not be read. Hold the phone still, and a little closer.' : 'The square code could not be read. Hold the phone still, and a little closer.', 'back'];
}

// One order to the torch at a time, in the order they were given: an order still on its way could turn it on again.
const orders = new WeakMap();
function torch(track, on) {
  const next = (orders.get(track) || Promise.resolve()).then(() => track.applyConstraints({ advanced: [{ torch: on }] })).catch(() => {});
  orders.set(track, next); return next;
}
let leaving = Promise.resolve();   // the last camera, still being let go: the next one waits for it
// Turn the torch off, wait for the phone to do it (not for ever), then let go of the camera.
async function letGo(stream) {
  for (const t of stream.getTracks()) {
    if (t.getCapabilities?.().torch) await Promise.race([torch(t, false), new Promise((ok) => setTimeout(ok, 1500))]);
    t.stop();
  }
}

const WHERE = { left: 'Move the phone to the left', right: 'Now to the right', top: 'Now over the top edge', bottom: 'Now towards you' };
const FULL = [[0, 0], [1, 0], [1, 1], [0, 1]];
// The frame as an outline that slides from one shape to the next, with everything outside it darker.
function outline(shade, frame) {
  const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), dark = document.createElementNS(NS, 'path'), line = document.createElementNS(NS, 'path');
  svg.setAttribute('class', 'cn-shape'); svg.setAttribute('aria-hidden', 'true'); dark.setAttribute('class', 'dark'); line.setAttribute('class', 'line'); svg.append(dark, line);
  frame.after(svg); frame.style.visibility = 'hidden';
  let now = FULL, going = 0;
  const draw = (q) => {
    now = q; const f = frame.getBoundingClientRect(), v = shade.getBoundingClientRect(), W = v.width, H = v.height;
    const d = 'M' + q.map(([x, y]) => `${(f.x - v.x + x * f.width).toFixed(1)} ${(f.y - v.y + y * f.height).toFixed(1)}`).join('L') + 'Z';
    dark.setAttribute('d', `M0 0H${W}V${H}H0Z` + d); line.setAttribute('d', d);
  };
  draw(now);
  return {
    to(q) {
      cancelAnimationFrame(going); const from = now, t0 = performance.now();
      if (document.documentElement.classList.contains('still')) return draw(q);
      const step = (t) => { const k = Math.min(1, Math.max(0, (t - t0) / 600)), e = k * k * (3 - 2 * k); draw(from.map((p, i) => p.map((c, j) => c + (q[i][j] - c) * e))); if (k < 1) going = requestAnimationFrame(step); };
      going = requestAnimationFrame(step);
    },
    near: (k) => line.classList.toggle('near', k >= 1),
    stop: () => cancelAnimationFrame(going),
  };
}

export function Cnic() {
  const body = h('div', { class: 'scroll cn' });
  const el = h('section', { class: 'screen' },
    h('header', { class: 'top set-top' },
      h('button', { class: 'icon-btn', 'aria-label': 'Back', onclick: () => back('#settings-testing'), html: icon('back') }), h('h1', { tabindex: '-1' }, 'Check my card')),
    body);
  let light = null;   // the phone's torch: null where there is none
  let opening = false;
  let reader = null, stream = null, shade = null, frontRead = null, tilted = null, gone = false;
  const said = { woman: 'F', man: 'M' }[S.profile.gender] || null;

  // The torch goes off first, and the camera only after that: on a real phone the light stayed on when the camera was
  // simply stopped, and the phone's own switch could not turn it off (V-16). Used for every way out.
  const stopCamera = () => { const was = stream; stream = null; shade?.remove(); shade = null; light = null; if (was) leaving = letGo(was); };
  const closeReader = () => { reader?.close(); reader = null; frontRead = tilted = null; };
  el.onHide = () => { gone = true; stopCamera(); closeReader(); document.removeEventListener('visibilitychange', away); };
  // The camera does not stay open behind another app.
  const away = () => { if (document.hidden && stream) { stopCamera(); intro(); } };
  document.addEventListener('visibilitychange', away);

  const say = (title, text, ...more) => { body.scrollTop = 0; body.replaceChildren(h('div', { class: 'cn-say', role: 'status' }, h('h2', {}, title), h('p', { class: 'lead' }, text)), ...more.filter(Boolean)); };
  const problem = (e) => {
    stopCamera(); closeReader(); if (gone) return;
    const no = e?.name === 'NotAllowedError', none = e?.name === 'NotFoundError';
    say(no ? 'Sukoon may not use the camera' : none ? 'No camera was found' : 'That did not work',
      no ? 'Allow the camera for Sukoon in Android’s settings, then come back.' : none ? 'The card can only be taken with a live camera.' : e?.message || 'Try again.',
      h('button', { class: 'btn btn-primary', onclick: intro }, 'Try again'));
  };

  function warm() {
    if (reader) return;
    const mine = reader = openReader();
    mine.ready.catch((e) => { if (mine === reader) problem(e.missing ? new Error('The card reader comes with the newest Android app. Update Sukoon, then try again.') : e); });
  }
  function intro() {
    if (!mayUnlock()) return say('Not open yet', 'The card check is being tried by admins and testers first.');
    warm();   // the reader starts while the person reads this
    say('Your card, read on your phone', 'Have your original CNIC ready, in good light. Lay it flat on a table. You take the front, move the phone to each side of it, then turn the card over. Small drawings show you how.',
      h('ul', { class: 'plain cn-plain' },
        h('li', {}, 'Your phone reads the card by itself, even without internet.'),
        h('li', {}, 'This is a trial: nothing is saved, and nothing is sent to anyone.'),
        h('li', {}, 'It checks that the two sides agree, that the card has not expired, and that it does not look like a copy. It cannot show that NADRA made the card.')),
      h('button', { class: 'btn btn-primary', onclick: () => take('front') }, 'Start'));
  }

  // What is in the frame now, with a little room around it, no wider than `most`.
  function grab(video, frame, room = 0.1, most = 4000) {
    const f = frame.getBoundingClientRect(), v = video.getBoundingClientRect();
    const { cut, corners } = inPicture({ x: f.x - v.x, y: f.y - v.y, width: f.width, height: f.height }, v, { width: video.videoWidth, height: video.videoHeight }, room);
    const k = Math.min(1, most / cut.width), c = document.createElement('canvas'); c.width = Math.round(cut.width * k); c.height = Math.round(cut.height * k);
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(video, cut.x, cut.y, cut.width, cut.height, 0, 0, c.width, c.height);
    const d = x.getImageData(0, 0, c.width, c.height); c.width = c.height = 0;
    return { pic: { data: d.data, width: d.width, height: d.height }, corners: corners.map((p) => p.map((q) => q * k)) };
  }
  // The card lies flat, and the phone moves to each side of it in turn. The frame takes the shape the card has from there,
  // and a small drawing shows how. The pictures are taken by themselves, as soon as the phone is far enough aside. Sides may be done in any order; one that does not work can be left out.
  async function guide(video, frame, flat, lamp) {
    const mine = shade, eye = openWatcher(), todo = [...LEANS], dots = {}, top = mine.querySelector('.cn-top');
    const words = [top.querySelector('b'), top.querySelector('p')], mini = drawing(), skip = h('button', { class: 'cn-lamp cn-skip', hidden: true }, 'Skip this side');
    let since = Date.now(), last = Date.now(), want = FULL;
    const shape = outline(mine, frame);
    const show = () => {
      const side = todo[0]; if (!side) return;
      since = last = Date.now(); skip.hidden = true; mini.className = 'cn-mini to-' + side;
      words[0].textContent = WHERE[side]; shape.to(want = seenFrom(side)); words[1].textContent = HINT; mine.setAttribute('aria-label', words[0].textContent);
      for (const k of LEANS) dots[k].className = k === side ? 'now' : todo.includes(k) ? '' : 'done';
    };
    const finish = (side) => { const k = todo.indexOf(side); if (k < 0) return; todo.splice(k, 1); haptic('light'); show(); if (!todo.length) for (const d of Object.values(dots)) d.className = 'done'; };
    skip.onclick = () => finish(todo[0]);
    mine.querySelector('.cn-low').replaceChildren(h('div', { class: 'cn-guide' }, mini, h('div', { class: 'cn-dots', 'aria-hidden': 'true' }, LEANS.map((k) => (dots[k] = h('i'))))), ...[skip, lamp].filter(Boolean));
    top.querySelector('div').setAttribute('role', 'status'); show();
    try {
      await eye.first(flat.pic, flat.corners);
      while (todo.length) {
        const t = Date.now(), { pic, corners: [a, b, , d] } = grab(video, frame, 0.3, 900);
        const r = await eye.next(pic, want.map(([x, y]) => [a[0] + x * (b[0] - a[0]), a[1] + y * (d[1] - a[1])]));
        if (shade !== mine) return null;   // closed, or the front was not clear
        shape.near(r.seen ? r.lean[todo[0]] || 0 : 0); r.done.forEach(finish); if (r.seen) last = Date.now();
        words[1].textContent = Date.now() - last > 1500 ? 'Keep the whole card in view, and come back slowly.' : HINT;
        if (Date.now() - since > 8000) skip.hidden = false;
        await new Promise((ok) => setTimeout(ok, Math.max(20, 90 - (Date.now() - t))));
        if (shade !== mine) return null;
      }
      return await eye.result();
    } finally { eye.close(); shape.stop(); }
  }

  // The live camera, whole screen, with a frame the shape of a card. There is no way to choose a saved picture.
  async function take(side) {
    if (opening) return;   // a second tap must not open a second camera, which nothing would close
    opening = true;
    try {
      warm();
      if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error(), { name: 'NotFoundError' });
      await leaving;
      stream ??= await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 2560 }, height: { ideal: 1440 } } });
      if (gone || !reader) return stopCamera();
      const [title, hint] = SIDES[side];
      const video = h('video', { autoplay: true, playsinline: true, muted: true }); video.muted = true; video.srcObject = stream;
      const frame = h('div', { class: 'cn-frame ' + side, 'aria-hidden': 'true' }, h('i'), h('i'), h('i'), h('i'));
      const press = h('button', { class: 'cn-press', 'aria-label': 'Take the picture', disabled: true });
      const track = stream.getVideoTracks()[0]; let lit = false;
      light = track.getCapabilities?.().torch ? (on) => torch(track, on) : null;
      const lamp = light && h('button', { class: 'cn-lamp', 'aria-pressed': 'false', onclick: () => { lit = !lit; lamp.setAttribute('aria-pressed', String(lit)); light(lit); } }, 'Light');
      shade?.remove();
      shade = h('div', { class: 'cn-cam', role: 'dialog', 'aria-label': title }, video, frame,
        h('div', { class: 'cn-top' }, h('button', { class: 'icon-btn', 'aria-label': 'Close the camera', onclick: () => { stopCamera(); closeReader(); intro(); }, html: icon('back') }), h('div', {}, h('b', {}, title), h('p', {}, hint))),
        side === 'back' && h('div', { class: 'cn-turn' }, drawing('turn')),
        h('div', { class: 'cn-low' }, press, lamp));
      el.append(shade);
      video.onloadeddata = () => { press.disabled = false; };
      video.play().catch(() => {});
      press.onclick = () => {
        press.disabled = true; haptic('light');
        const flat = side === 'front' && grab(video, frame, 0.25, 900), { pic, corners } = grab(video, frame);
        taken(side, pic, corners, () => guide(video, frame, flat, lamp));
      };
    } catch (e) { problem(e); } finally { opening = false; }
  }

  // The front is read while the person turns the card over, so there is less to wait for at the end.
  async function taken(side, pic, corners, lean) {
    const mine = reader;
    try {
      if (side === 'front') {
        frontRead = mine.front(pic, corners);
        // Not clear: say so at once, and not after the back has been taken too.
        frontRead.then((r) => { if (!r.read && !gone && mine === reader) { stopCamera(); closeReader(); unclear(); } }).catch(() => {});
        const f = await lean();
        if (!f || gone || mine !== reader) return;
        tilted = mine.tilt(f); tilted.catch(() => {});
        haptic('light');
        return take('back');
      }
      stopCamera();
      say('Reading your card…', 'This takes a few seconds. Nothing leaves your phone.', h('div', { class: 'cn-wait', 'aria-hidden': 'true' }, h('i'), h('i'), h('i')));
      await frontRead; await tilted;
      const r = await mine.back(pic, corners, said);
      if (!gone && mine === reader) result(r);
    } catch (e) { if (!gone && mine === reader) problem(e); }
  }

  // For setting the limits during the trial: places, shares and counts. Nothing that is written on the card.
  async function copyNumbers(r, btn, which) {
    const pc = (p) => (p ? p.map((v) => Math.round(v * 100)).join(',') : '-'), n = r.numbers, t = n.tilt || {}, pm = (v) => (v == null || v !== v ? '-' : Math.round(v * 1000));
    const text = ['Sukoon card trial 0.25.4', 'this was ' + which, 'result ' + r.result, ...Object.entries(r.steps).map(([k, v]) => k + ' ' + v),
      `places: number ${pc(n.front.number)} born ${pc(n.front.born)} issued ${pc(n.front.issued)} expires ${pc(n.front.expires)}`, `code: ${n.code ? n.code.map(pc).join(' to ') : '-'}`,
      `colour ${Math.round(n.colour * 100)}`, `tilt: seen ${t.seen ?? '-'} lost ${t.lost ?? '-'}` + LEANS.map((k) => ` ${k} ${t.sides?.[k] ?? '-'} far ${t.far?.[k]?.toFixed(1) ?? '-'}`).join(''),
      `moved: flag ${pm(t.flag)} others ${t.others?.map(pm).join(',') ?? '-'}`, 'flag:' + Object.entries(t.colours || {}).map(([k, c]) => ` ${k} ${c.map(pm).join(',')}`).join('')].join('\n');
    try { await navigator.clipboard.writeText(text); btn.textContent = 'Copied'; }
    catch { btn.replaceWith(h('pre', { class: 'cn-numbers' }, text)); }
  }
  const unclear = () => say('The front was not clear', 'Hold the phone still, closer, and without glare.',
    h('button', { class: 'btn btn-primary', onclick: () => take('front') }, 'Take the front again'));
  function result(r) {
    const [title, text, again] = verdict(r);
    haptic(r.result === 'ok' || r.result === 'partly' ? 'success' : 'light');
    // Only the back again: the front stays in the reader. Otherwise everything is forgotten now.
    if (again !== 'back') closeReader();
    say(title, text,
      h('ul', { class: 'cn-steps' }, Object.entries(r.steps).map(([k, v]) => h('li', { class: v }, h('span', {}, WORDS[k]), h('b', {}, TELL[v])))),
      again && h('button', { class: 'btn btn-primary', onclick: () => take(again) }, again === 'back' ? 'Take the back again' : 'Take the pictures again'),
      h('button', { class: 'btn btn-quiet', onclick: () => { closeReader(); back('#settings-testing'); } }, 'Done'),
      r.numbers && h('p', { class: 'fineprint' }, 'For the trial: which card was this? The test numbers are copied, without anything that is written on the card.'),
      r.numbers && h('button', { class: 'btn btn-quiet', onclick: (e) => copyNumbers(r, e.currentTarget, 'the original') }, 'Copy numbers: the original'),
      r.numbers && h('button', { class: 'btn btn-quiet', onclick: (e) => copyNumbers(r, e.currentTarget, 'a copy') }, 'Copy numbers: a copy'),
      h('p', { class: 'fineprint' }, 'A trial. Nothing was saved or sent. This is not a check by NADRA.'));
  }
  intro();
  return el;
}
