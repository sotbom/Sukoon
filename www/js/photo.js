// REAL PHOTOS (0.8.2, D-61; a profile photo in the conversation from 0.13.1, D-103). The rules live in supabase/06_photos.sql: a face is shown only inside an open
// introduction, only when both have a photo and both agreed. Photos are never kept on this phone's storage:
// they stay in memory while the app is open. From 0.22.0 (D-120) there are three: the main one, and two from other angles.
import * as Srv from './server.js';
import { S, save } from './store.js';

const JPEG = /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/;
export const MAX = 400000;   // characters, as the database allows
// Only a JPEG data URL is ever put into an <img>; anything else from the server is ignored.
export const safePhoto = (v) => (typeof v === 'string' && v.length <= MAX && JPEG.test(v) ? v : null);
export function photoStateFrom(s) {
  if (!s || typeof s !== 'object') return null;
  const theirs = s.revealed === true ? threeFrom(s.their_photos, s.their_photo) : [null, null, null];
  return { hasMine: s.has_mine === true, myCount: countOf(s), mineAgreed: s.mine_agreed === true, revealed: !!theirs[0], theirPhoto: theirs[0], theirPhotos: theirs[0] ? shown(theirs) : [] };
}
// Always three places, null where there is no photo. `main` alone: a server before step 36.
const threeFrom = (list, main) => [0, 1, 2].map((i) => safePhoto(Array.isArray(list) ? list[i] : i ? null : main));
const countOf = (s) => (Number.isInteger(s.my_count) ? s.my_count : s.has_mine === true ? 1 : 0);
// The ones that are there, each with its place on the server (1, 2, 3), which a report needs.
const shown = (three) => three.map((data, i) => ({ slot: i + 1, data })).filter((x) => x.data);

// A picture chosen on the phone -> a square-ish JPEG no wider or taller than `side`, small enough for the server.
export async function shrink(file, side = 640) {
  if (!file || !/^image\//.test(file.type)) throw new Error('Choose a picture.');
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('That picture could not be opened.')); i.src = url; });
    const scale = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale)), hgt = Math.max(1, Math.round(img.naturalHeight * scale));
    const c = document.createElement('canvas'); c.width = w; c.height = hgt;
    c.getContext('2d').drawImage(img, 0, 0, w, hgt);
    for (const q of [0.85, 0.75, 0.6, 0.45]) { const d = c.toDataURL('image/jpeg', q); if (d.length <= MAX) return d; }
    throw new Error('That picture is too large. Try another.');
  } finally { URL.revokeObjectURL(url); }
}

// My own three, fetched once and kept in memory for this account. How many there are is remembered on the phone
// (the number only), so that Me can be drawn before the server answers.
let own = null;   // { uid, three }
const uid = () => S.session?.uid || null;
export const mineNow = () => (own && own.uid === uid() ? own.three : null);
export const myCount = () => (mineNow() ? mineNow().filter(Boolean).length : S.flags.myPhotos || 0);
const keep = (three, who) => {
  own = { uid: who, three };
  const n = three.filter(Boolean).length;
  if ((S.flags.myPhotos || 0) !== n) { S.flags.myPhotos = n; save(); }
  return three;
};
export async function mine() {
  if (mineNow()) return mineNow();
  const who = uid(), r = await Srv.myPhoto();
  const three = threeFrom(r?.photos, r?.photo);
  return who === uid() ? keep(three, who) : three;
}
export const forgetMine = () => { own = null; };   // an admin may have removed them: ask again
export async function setMine(slot, data) {
  await Srv.setMyPhoto(slot, data);
  const three = [...(await mine())]; three[slot - 1] = data;
  return keep(three, uid());
}
export async function makeMain(slot) {
  await Srv.makeMainPhoto(slot);
  const three = [...(await mine())]; [three[0], three[slot - 1]] = [three[slot - 1], three[0]];
  return keep(three, uid());
}
export async function clearMine() { await Srv.clearMyPhoto(); return keep([null, null, null], uid()); }
export const state = async (pathId) => photoStateFrom(await Srv.photoState(pathId));
export const reveal = async (pathId, yes) => photoStateFrom(await Srv.revealPhoto(pathId, yes));

// The conversation's profile photo (0.13.1, D-103). The screen asks for the small brief often; the picture itself is
// fetched only when it is new (their photo changed, or both faces have just been shown). Kept in memory only.
const faces = new Map();   // path id -> { at, data }
export async function current(pathId) {
  const b = await Srv.photoBrief(pathId);
  if (!b || typeof b !== 'object') return null;
  if (b.full) { const st = photoStateFrom(b); if (st?.revealed) faces.set(pathId, { at: 'full', data: st.theirPhotos }); else faces.delete(pathId); return st; }
  const base = { hasMine: b.has_mine === true, myCount: countOf(b), mineAgreed: b.mine_agreed === true, revealed: false, theirPhoto: null, theirPhotos: [] };
  if (b.revealed !== true) { faces.delete(pathId); return base; }
  const at = String(b.their_at ?? '');
  let had = faces.get(pathId);
  if (!had || had.at !== at) {
    const st = await state(pathId);
    if (!st?.revealed) { faces.delete(pathId); return st || base; }
    had = { at, data: st.theirPhotos }; faces.set(pathId, had);
  }
  return { ...base, revealed: true, theirPhoto: had.data[0].data, theirPhotos: had.data };
}
export const forget = (pathId) => faces.delete(pathId);
