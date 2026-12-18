// REAL PHOTOS (0.8.2, D-61; a profile photo in the conversation from 0.13.0, D-102). The rules live in supabase/06_photos.sql: a face is shown only inside an open
// introduction, only when both have a photo and both agreed. Photos are never kept on this phone's storage:
// they stay in memory while a screen is open.
import * as Srv from './server.js';

const JPEG = /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/;
export const MAX = 400000;   // characters, as the database allows
// Only a JPEG data URL is ever put into an <img>; anything else from the server is ignored.
export const safePhoto = (v) => (typeof v === 'string' && v.length <= MAX && JPEG.test(v) ? v : null);
export function photoStateFrom(s) {
  if (!s || typeof s !== 'object') return null;
  const theirs = s.revealed === true ? safePhoto(s.their_photo) : null;
  return { hasMine: s.has_mine === true, mineAgreed: s.mine_agreed === true, revealed: !!theirs, theirPhoto: theirs };
}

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

export const mine = async () => safePhoto((await Srv.myPhoto())?.photo);
export const setMine = (data) => Srv.setMyPhoto(data);
export const clearMine = () => Srv.clearMyPhoto();
export const state = async (pathId) => photoStateFrom(await Srv.photoState(pathId));
export const reveal = async (pathId, yes) => photoStateFrom(await Srv.revealPhoto(pathId, yes));

// The conversation's profile photo (0.13.0, D-102). The screen asks for the small brief often; the picture itself is
// fetched only when it is new (their photo changed, or both faces have just been shown). Kept in memory only.
const faces = new Map();   // path id -> { at, data }
export async function current(pathId) {
  const b = await Srv.photoBrief(pathId);
  if (!b || typeof b !== 'object') return null;
  if (b.full) { const st = photoStateFrom(b); if (st?.revealed) faces.set(pathId, { at: 'full', data: st.theirPhoto }); else faces.delete(pathId); return st; }
  const base = { hasMine: b.has_mine === true, mineAgreed: b.mine_agreed === true, revealed: false, theirPhoto: null };
  if (b.revealed !== true) { faces.delete(pathId); return base; }
  const at = String(b.their_at ?? '');
  let had = faces.get(pathId);
  if (!had || had.at !== at) {
    const st = await state(pathId);
    if (!st?.revealed) { faces.delete(pathId); return st || base; }
    had = { at, data: st.theirPhoto }; faces.set(pathId, had);
  }
  return { ...base, revealed: true, theirPhoto: had.data };
}
export const forget = (pathId) => faces.delete(pathId);
