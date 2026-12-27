// The app's connection to its server (0.5): account, sign-in, and the person's own profile.
// Plain fetch calls to Supabase's sign-in and data endpoints; no library to bundle.
// The session is kept inside the saved state, so it is encrypted on the phone along with everything else.
import { SERVER } from './config.js';
import { S, save, flushSave } from './store.js';
import { discoveryData } from './profile-data.js';
import { suggestHandle } from './content/names.js';

const emailOf = (id) => String(id).trim().toLowerCase() + '@' + SERVER.idDomain;
export class ServerError extends Error { constructor(kind, message) { super(message); this.kind = kind; } }

async function call(path, { method = 'GET', token, body, prefer } = {}) {
  const headers = { apikey: SERVER.key, 'Content-Type': 'application/json' };
  if (token) headers.Authorization = 'Bearer ' + token;
  if (prefer) headers.Prefer = prefer;
  let res;
  try { res = await fetch(SERVER.url + path, { method, headers, body: body ? JSON.stringify(body) : undefined }); }
  catch { throw new ServerError('offline', 'No connection to the server. Check your internet and try again.'); }
  let json = null; try { json = await res.json(); } catch { /* empty reply */ }
  return { ok: res.ok, status: res.status, json };
}
function fail(r, fallback) {
  const code = r.json?.error_code || r.json?.code || r.json?.error || '';
  if (code === 'invalid_credentials' || code === 'invalid_grant') return new ServerError('credentials', 'That ID and password do not match.');
  if (code === 'user_banned') return new ServerError('banned', 'This account has been suspended. If you think this is a mistake, please contact the Sukoon team. If it is not resolved within 30 days of the suspension, the account and its data are deleted.');
  if (code === 'user_already_exists') return new ServerError('taken', 'That ID is already in use.');
  if (code === 'weak_password') return new ServerError('weak', 'Please choose a longer password.');
  if (code === 'same_password') return new ServerError('same', 'The new password must be different from the old one.');
  if (code === 'reauthentication_needed') return new ServerError('reauth', 'The server asks to confirm this change another way. Please tell the team.');
  if (r.status === 429) return new ServerError('busy', 'Too many attempts. Please wait a few minutes.');
  return new ServerError('server', fallback + ` (${r.status}${code ? ' ' + code : ''})`);
}
function keep(json) {
  S.session = { access: json.access_token, refresh: json.refresh_token, until: Date.now() + (json.expires_in || 3600) * 1000 - 60000, uid: json.user?.id || S.session?.uid };
  save();
}

export const signedIn = () => !!S.session?.access;
// A new account (0.12.1, D-99): only through the server function "signup", which first checks the Turnstile answer
// (turnstile.js) with Cloudflare. Supabase's own sign-up is switched off. Then an ordinary sign-in, with no check.
export async function signUp(id, password, check) {
  if (!check) throw new ServerError('check', 'Creating an account needs a connection and a quick check that you are a person. Please try again.');
  const r = await call('/functions/v1/signup', { method: 'POST', body: { id: String(id).trim().toUpperCase(), password, token: check } });
  if (!r.ok) {
    const code = r.json?.error;
    if (r.status === 409 || code === 'taken') throw new ServerError('taken', 'That ID is already in use.');
    if (r.status === 403 || code === 'check') throw new ServerError('check', 'The check that you are a person did not pass. Please try again.');
    throw fail(r, 'The account could not be created.');
  }
  await signIn(id, password);
}
export async function signIn(id, password) {
  const r = await call('/auth/v1/token?grant_type=password', { method: 'POST', body: { email: emailOf(id), password } });
  if (!r.ok) throw fail(r, 'Sign-in failed.');
  keep(r.json);
}
// A new password for this account on the server (0.8.7). The phone's own lock is changed by password.js.
export async function changePassword(password) {
  const t = await token();
  const r = await call('/auth/v1/user', { method: 'PUT', token: t, body: { password } });
  if (!r.ok) throw fail(r, 'The password could not be changed.');
}
export function signOut() { S.session = null; S.access = null; save(); }
// Several calls can find the session expired at once (opening the app runs three or four). They share one
// refresh, because Supabase rotates the refresh token: a second refresh with the old one can end the session.
let refreshing = null;
async function token() {
  if (!signedIn()) throw new ServerError('signedout', 'Not signed in.');
  if (Date.now() < S.session.until) return S.session.access;
  refreshing ||= (async () => {
    const r = await call('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: S.session.refresh } });
    if (!r.ok) { if (r.status === 400 || r.status === 401) signOut(); throw fail(r, 'Your session has ended. Sign in again.'); }
    keep(r.json);
    flushSave();   // keep the new refresh token even if the app is closed straight away
  })().finally(() => { refreshing = null; });
  await refreshing;
  return S.session.access;
}
// Signed out on this phone but the account exists (the session ended, or it was made while offline):
// sign in again with the same password that opens the app. Returns true when signed in.
export async function reconnect(password) {
  if (signedIn()) return true;
  const id = S.account?.id;
  if (!id || !password) return false;
  if (S.account.pending) {
    // Made offline before 0.12.1 (D-99): a new account now needs the Turnstile check, which only the screen that
    // creates an account has. So here it can only be signed in to, if it already exists (V-12).
    await signIn(id, password);
    S.account = { ...S.account, pending: false }; save();
  } else {
    await signIn(id, password);
  }
  return signedIn();
}

// The person's own row. Created once with their role; afterwards only name, gender and card can change.
// Names are unique (0.9.3, supabase/13_names_and_steps.sql). If mine is taken, the same name with a number is
// chosen (D-79, 0.9.6: "Quiet River 2"), saved, and the app tells the person (event 'app:renamed').
const nameTaken = (r) => r.status === 409 && r.json?.code === '23505' && /handle/.test((r.json?.message || '') + (r.json?.details || ''));
export async function pushProfile(role) {
  try { return await pushProfileOnce(role); }
  catch (e) {
    if (e.kind !== 'name_taken') throw e;
    const was = S.profile.handle, next = (await numberedName(was).catch(() => null)) || await freeName([was]);
    S.profile.handle = next; save();
    window.dispatchEvent(new CustomEvent('app:renamed', { detail: { was, next } }));
    return pushProfileOnce(role);
  }
}
export const nameFree = (handle) => rest('rpc/name_free', { method: 'POST', body: { p_handle: handle } }).then((r) => (r.ok ? r.json === true : null));
async function freeName(avoid) {
  for (let i = 0; i < 12; i++) { const n = suggestHandle(avoid); avoid.push(n); if (await nameFree(n)) return n; }
  throw new ServerError('name_taken', 'Your chosen name is taken. Choose another in Me.');
}
async function pushProfileOnce(role) {
  const t = await token(), uid = S.session.uid;
  const mine = { handle: S.profile.handle || null, gender: S.profile.gender || null, card: role === 'seeker' ? discoveryData() : {}, updated_at: new Date().toISOString() };   // a wali and a learner (D-104) have no card
  if (role === 'learner') mine.learn_path = S.track === 'married' ? 'married' : 'single';   // for the admins' totals (D-108, step 30)
  // a server before step 30 does not know learn_path: send the rest without it
  const unknownPath = (r) => !r.ok && 'learn_path' in mine && /learn_path/.test(JSON.stringify(r.json || ''));
  let made = await call('/rest/v1/profiles', { method: 'POST', token: t, prefer: 'return=minimal', body: { id: uid, role, ...mine } });
  if (unknownPath(made)) { delete mine.learn_path; made = await call('/rest/v1/profiles', { method: 'POST', token: t, prefer: 'return=minimal', body: { id: uid, role, ...mine } }); }
  if (made.ok) return 'created';
  if (nameTaken(made)) throw new ServerError('name_taken', 'That name is already used by someone.');
  if (role === 'learner' && made.json?.code === '23514') throw new ServerError('missing', 'The server does not know learners yet. Has step 29 (supabase/migrations/…_step_29_learners.sql) reached Supabase?');
  if (made.status !== 409) throw fail(made, 'Your profile could not be saved.');
  let changed = await call('/rest/v1/profiles?id=eq.' + uid, { method: 'PATCH', token: t, prefer: 'return=minimal', body: mine });
  if (unknownPath(changed)) { delete mine.learn_path; changed = await call('/rest/v1/profiles?id=eq.' + uid, { method: 'PATCH', token: t, prefer: 'return=minimal', body: mine }); }
  if (nameTaken(changed)) throw new ServerError('name_taken', 'That name is already used by someone.');
  if (!changed.ok) throw fail(changed, 'Your profile could not be saved.');
  return 'updated';
}
export async function pullProfile() {
  const t = await token();
  const r = await call('/rest/v1/profiles?select=role,handle,gender,card,visible&id=eq.' + S.session.uid, { token: t });
  if (!r.ok) throw fail(r, 'Your profile could not be read.');
  return r.json?.[0] || null;
}
// Quietly bring the server up to date. Never interrupts the person; the next attempt will catch up.
let syncing = false;
export async function syncProfile() {
  if (syncing || !signedIn() || !S.role) return false;
  syncing = true;
  try { await pushProfile(S.role); S.account = { ...(S.account || {}), pending: false, synced: Date.now() }; save(); return true; }
  catch { return false; }
  finally { syncing = false; }
}

// ───────────── a person and their wali (0.6) ─────────────
// The person creates an invitation code and passes it on themselves; the wali accepts it on their own phone.
// Then, for each conversation, the person asks and the wali answers. supabase/01 and 02 hold the rules.
const rest = async (path, opts = {}) => call('/rest/v1/' + path, { ...opts, token: await token() });
const said = (r, fallback) => new ServerError('server', r.json?.message || fallback); // wording raised by the database's own rules
const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(10)), (b) => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[b % 31]).join('');

export async function myInvite() {
  const r = await rest('wali_links?select=id,code,status,relation,wali_id,accepted_at&seeker_id=eq.' + S.session.uid);
  if (!r.ok) throw fail(r, 'Your invitation could not be read.');
  return r.json?.[0] || null;
}
export async function createInvite(relation) {
  const existing = await myInvite();
  if (existing) return existing;
  const r = await rest('wali_links', { method: 'POST', prefer: 'return=representation', body: { seeker_id: S.session.uid, code: newCode(), relation: relation || null } });
  if (!r.ok || !r.json?.[0]) throw fail(r, 'The invitation could not be created.');
  return r.json[0];
}
export async function removeInvite() {
  const r = await rest('wali_links?seeker_id=eq.' + S.session.uid, { method: 'DELETE' });
  if (!r.ok) throw fail(r, 'The invitation could not be removed.');
}
export async function myRequest(ref) {
  const r = await rest(`wali_requests?select=id,status,answered_at&seeker_id=eq.${S.session.uid}&ref=eq.${encodeURIComponent(ref)}`);
  if (!r.ok) throw fail(r, 'Your request could not be read.');
  return r.json?.[0] || null;
}
export async function askApproval(link, ref, about) {
  const found = await myRequest(ref);
  if (found) return found;
  const r = await rest('wali_requests', { method: 'POST', prefer: 'return=representation', body: { link_id: link.id, seeker_id: S.session.uid, wali_id: link.wali_id, about, ref } });
  if (!r.ok || !r.json?.[0]) throw fail(r, 'The request could not be sent.');
  return r.json[0];
}
// "Ask again" after a no: the old request is withdrawn so the wali is asked afresh, not shown the old answer.
export async function withdrawRequest(ref) {
  const r = await rest(`wali_requests?seeker_id=eq.${S.session.uid}&ref=eq.${encodeURIComponent(ref)}`, { method: 'DELETE' });
  if (!r.ok) throw fail(r, 'The request could not be withdrawn.');
}
// the wali's side
export async function acceptInvite(code) {
  const r = await rest('rpc/accept_wali_invite', { method: 'POST', body: { p_code: code } });
  if (!r.ok) throw said(r, 'That code could not be accepted.');
  return r.json;
}
export async function myWards() {
  const r = await rest('rpc/my_wards', { method: 'POST', body: {} });
  if (!r.ok) throw said(r, 'The list could not be read. Has step 4 been run in Supabase?');
  return r.json || [];
}
export async function waliRequests() {
  const r = await rest('wali_requests?select=id,link_id,about,status,created_at&wali_id=eq.' + S.session.uid + '&order=created_at.desc');
  if (!r.ok) throw fail(r, 'Requests could not be read. Has step 4 been run in Supabase?');
  return r.json || [];
}
export async function answerRequest(id, response) {
  const r = await rest('rpc/answer_wali_request', { method: 'POST', body: { p_id: id, p_response: response } });
  if (!r.ok) throw said(r, 'Your answer could not be saved.');
  return r.json;
}

// ───────────── real people (0.7) ─────────────
// Everything between two people goes through database functions (supabase/03_paths.sql), which hold the rules:
// who may be seen, that interest stays secret until it is mutual, that a light is sealed once and shown to the
// other person only after both are sealed. The app only asks; the database answers or refuses in plain words.
const rpc = async (name, body = {}) => {
  const r = await rest('rpc/' + name, { method: 'POST', body });
  if (!r.ok) {
    if (r.status === 404) throw new ServerError('server', 'The server does not know this yet. Has step 5 (03_paths.sql) been run in Supabase?');
    throw said(r, 'That did not work (' + r.status + ').');
  }
  return r.json;
};
// Appear in Explore, or step out of it. The card is brought up to date first so that nobody is shown a stale one.
export async function setVisible(on) {
  if (on) await pushProfile(S.role);
  const r = await rest('profiles?id=eq.' + S.session.uid, { method: 'PATCH', prefer: 'return=minimal', body: { visible: !!on } });
  if (!r.ok) {
    if (r.status === 400 && /visible/.test(r.json?.message || '')) throw new ServerError('server', 'The server does not know this yet. Has step 5 (03_paths.sql) been run in Supabase?');
    throw fail(r, 'That could not be saved.');
  }
}
export const discover = () => rpc('discover').then((x) => x || []);
export const expressInterest = (uid) => rpc('express_interest', { p_to: uid });
export const withdrawInterest = (uid) => rpc('withdraw_interest', { p_to: uid });
export const myPaths = () => rpc('my_paths').then((x) => x || []);
export const pathLights = (pathId) => rpc('path_lights', { p_path: pathId }).then((x) => x || []);
export const pathState = (pathId) => rpc('path_state', { p_path: pathId });
export const sealLight = (pathId, light, body) => rpc('seal_light', { p_path: pathId, p_light: light, p_body: body });
export const chooseFurther = (pathId, yes) => rpc('choose_further', { p_path: pathId, p_yes: !!yes });
export const endPath = (pathId) => rpc('end_path', { p_path: pathId });
// without a wali: the reason stays with the service's admin and its author; the other side learns only that
// From 0.9.4 the server keeps the time of the pledges (supabase/14_pilot.sql); an older server does not know p_pledged.
export async function declareNoWali(category, reason) {
  try { return await rpc16('declare_no_wali', { p_category: category, p_reason: reason, p_pledged: true }); }
  catch (e) { if (e.kind === 'missing') return rpc('declare_no_wali', { p_category: category, p_reason: reason }); throw e; }
}
export const withdrawNoWali = () => rpc('withdraw_no_wali');
export const proceedWithoutWali = (pathId) => rpc('proceed_without_wali', { p_path: pathId });

// ───────────── the conversation (0.8) ─────────────
// supabase/04_conversation.sql holds the rules: it opens only when both said yes and each wali condition is met,
// only the two people can read it, and while it is open both are out of Explore and other paths are paused.
const rpc6 = async (name, body = {}) => {
  const r = await rest('rpc/' + name, { method: 'POST', body });
  if (!r.ok) {
    if (r.status === 404) throw new ServerError('missing', 'The server does not know this yet. Has step 6 (04_conversation.sql) been run in Supabase?');
    throw said(r, 'That did not work (' + r.status + ').');
  }
  return r.json;
};
export const conversationState = (pathId) => rpc6('conversation_state', { p_path: pathId });
export const startConversation = (pathId) => rpc6('start_conversation', { p_path: pathId });
export const sendMessage = (pathId, body, topic) => rpc6('send_message', { p_path: pathId, p_body: body, p_topic: topic || null });
export const messagesSince = (pathId, after) => rpc6('messages_since', { p_path: pathId, p_after: after || 0 }).then((x) => x || []);
export const markTopic = (pathId, topic, done) => rpc6('mark_topic', { p_path: pathId, p_topic: topic, p_done: !!done });
export const endConversation = (pathId) => rpc6('end_conversation', { p_path: pathId });
export const blockPerson = (pathId) => rpc6('block_person', { p_path: pathId });
export const reportPerson = (pathId, category, note) => rpc6('report_person', { p_path: pathId, p_category: category, p_note: note || null });
// v0.8.1 (supabase/05_family_notices.sql): reply to one message, delete for everyone, and a poll that carries deletions.
const rpc7 = async (name, body = {}) => {
  const r = await rest('rpc/' + name, { method: 'POST', body });
  if (!r.ok) {
    if (r.status === 404) throw new ServerError('missing', 'The server does not know this yet. Has step 7 (05_family_notices.sql) been run in Supabase?');
    throw said(r, 'That did not work (' + r.status + ').');
  }
  return r.json;
};
export const sendChat = (pathId, body, topic, replyTo) => rpc7('send_chat', { p_path: pathId, p_body: body, p_topic: topic || null, p_reply_to: replyTo || null });
export const deleteMessage = (id) => rpc7('delete_message', { p_id: id });
export const chooseFamily = (pathId, yes) => rpc7('choose_family', { p_path: pathId, p_yes: !!yes });
export const wardNews = () => rpc7('ward_news', {}).then((x) => x || []);
export const shareReceipt = (pathId) => rpc7('share_receipt', { p_path: pathId });
export const unshareReceipt = (pathId) => rpc7('unshare_receipt', { p_path: pathId });
export const myReceipts = () => rpc7('my_receipts', {}).then((x) => x || []);
export const myNotices = () => rpc7('my_notices', {}).then((x) => x || []);
// v0.8.2 (supabase/06_photos.sql): real photos, shown only when both agree.
const rpc8 = async (name, body = {}) => {
  const r = await rest('rpc/' + name, { method: 'POST', body });
  if (!r.ok) {
    if (r.status === 404) throw new ServerError('missing', 'The server does not know this yet. Has step 8 (06_photos.sql) been run in Supabase?');
    throw said(r, 'That did not work (' + r.status + ').');
  }
  return r.json;
};
export const setMyPhoto = (data) => rpc8('set_my_photo', { p_data: data });
export const clearMyPhoto = () => rpc8('clear_my_photo', {});
export const myPhoto = () => rpc8('my_photo', {});
export const photoState = (pathId) => rpc8('photo_state', { p_path: pathId });
export const revealPhoto = (pathId, yes) => rpc8('reveal_photo', { p_path: pathId, p_yes: !!yes });
// v0.13.1 (supabase/migrations/20261221000100_step_28_photo_profile.sql, step 28): the small answer the conversation screen asks for often.
// Before step 28 has run, the full photo_state answers instead (it carries the picture, so it is heavier).
export const photoBrief = async (pathId) => {
  const r = await rest('rpc/photo_brief', { method: 'POST', body: { p_path: pathId } });
  if (r.status === 404) return { ...(await photoState(pathId)), full: true };
  if (!r.ok) throw said(r, 'That did not work (' + r.status + ').');
  return r.json;
};
// v0.8.3 (supabase/07_push.sql): this phone's notification token.
const rpc9 = async (name, body = {}) => {
  const r = await rest('rpc/' + name, { method: 'POST', body });
  if (!r.ok) {
    if (r.status === 404) throw new ServerError('missing', 'The server does not know this yet. Has step 9 (07_push.sql) been run in Supabase?');
    throw said(r, 'That did not work (' + r.status + ').');
  }
  return r.json;
};
export const savePushToken = (token) => rpc9('save_push_token', { p_token: token });
export const forgetPushToken = (token) => rpc9('forget_push_token', { p_token: token });
export const chatSince = (pathId, after) => rpc7('chat_since', { p_path: pathId, p_after: after || 0 }).then((x) => x || { messages: [], deleted: [] });

// v0.8.5 (supabase/08_interest_and_parting.sql): who is interested in me glows in Explore; parting words.
const rpc10 = async (name, body = {}) => {
  const r = await rest('rpc/' + name, { method: 'POST', body });
  if (!r.ok) {
    if (r.status === 404) throw new ServerError('missing', 'The server does not know this yet. Has step 10 (08_interest_and_parting.sql) been run in Supabase?');
    throw said(r, 'That did not work (' + r.status + ').');
  }
  return r.json;
};
// Explore with "admires"; falls back to the older discover() until step 10 has been run.
export const explorePeople = () => rpc10('explore_people').then((x) => x || []).catch((e) => { if (e.kind === 'missing') return discover(); throw e; });
// Ending with an optional reason; falls back to a plain ending (no reason) until step 10 has been run.
export const endConversationKindly = (pathId, reason, share) => rpc10('end_conversation_kindly', { p_path: pathId, p_reason: reason || null, p_share: !!share })
  .catch((e) => { if (e.kind === 'missing') return endConversation(pathId); throw e; });
export const parting = (pathId) => rpc10('parting', { p_path: pathId }).catch((e) => { if (e.kind === 'missing') return null; throw e; });

// v0.8.6 (supabase/09_backup.sql): the locked copy of this person's progress (D-69). The server only keeps
// text it cannot read; the password opens it again on a new phone.
const rpc11 = async (name, body = {}) => {
  const r = await rest('rpc/' + name, { method: 'POST', body });
  if (!r.ok) {
    if (r.status === 404) throw new ServerError('missing', 'The server does not know this yet. Has step 11 (09_backup.sql) been run in Supabase?');
    throw said(r, 'That did not work (' + r.status + ').');
  }
  return r.json;
};
export const saveBackup = (c) => rpc11('save_backup', { p_salt: c.salt, p_iter: c.iter, p_iv: c.iv, p_ct: c.ct });
export const myBackup = () => rpc11('my_backup', {});
export const forgetBackup = () => rpc11('forget_backup', {});

// v0.8.9 (supabase/10_push_count.sql, D-74): the app was opened, so the message count on notifications starts again.
export const pushSeen = () => rpc11('push_seen', {}).catch((e) => { if (e.kind === 'missing') return null; throw e; });

// v0.9.1 (supabase/11_admin.sql, D-63, D-76): the Admin screen. Every function checks on the server that the
// caller is an admin; the app only decides whether to show the row in Me, and the server refuses everyone else.
const rpc13 = async (name, body = {}) => {
  const r = await rest('rpc/' + name, { method: 'POST', body });
  if (!r.ok) {
    if (r.status === 404) throw new ServerError('missing', 'The server does not know this yet. Has step 13 (11_admin.sql) been run in Supabase?');
    throw said(r, 'That did not work (' + r.status + ').');
  }
  return r.json;
};
// Asked quietly after sign-in. A server without step 13, or no connection, simply means "no".
export async function learnAdmin() {
  if (!signedIn()) return false;
  try { S.admin = (await rpc13('am_i_admin')) === true; } catch (e) { if (e.kind === 'missing') S.admin = false; }
  save();
  return !!S.admin;
}
export const adminOverview = () => rpc13('admin_overview');
export const adminReports = (openOnly = true) => rpc13('admin_reports', { p_open_only: !!openOnly }).then((x) => x || []);
export const adminResolveReport = (id, note) => rpc13('admin_resolve_report', { p_id: id, p_note: note || null });
export const adminNoWali = () => rpc13('admin_no_wali').then((x) => x || []);
export const adminPerson = (signInId) => rpc13('admin_person', { p_sign_in: signInId });
export const adminBanned = () => rpc13('admin_banned').then((x) => x || []);
export const adminBan = (uid, reason) => rpc13('admin_ban', { p_user: uid, p_reason: reason });
export const adminUnban = (uid) => rpc13('admin_unban', { p_user: uid });
export const adminActions = () => rpc13('admin_actions').then((x) => x || []);

// v0.9.2 (supabase/12_account.sql): delete my own account (B-02). From step 18 (0.9.6, D-78) the server waits
// 14 days before deleting, and signing in within them can undo it (myDeletion, keepMyAccount).
export async function deleteMyAccount() {
  const r = await rest('rpc/delete_my_account', { method: 'POST', body: {} });
  if (!r.ok) {
    if (r.status === 404) throw new ServerError('missing', 'The server does not know this yet. Has step 14 (12_account.sql) been run in Supabase?');
    throw said(r, 'The account could not be deleted (' + r.status + ').');
  }
  const at = await myDeletion().catch(() => null);   // a date: deleted then (step 18); null: deleted now (older server)
  S.session = null; save();
  return at;
}

// v0.9.3 (supabase/13_names_and_steps.sql): which setup steps the server has run (B-22). Null if step 15 is missing.
export const SETUP_STEPS = [1, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27];
export async function setupSteps() {
  const r = await rest('rpc/setup_steps', { method: 'POST', body: {} });
  return r.ok && Array.isArray(r.json) ? r.json : null;
}

// v0.9.4 (supabase/14_pilot.sql): the closed pilot. Invitation codes, the promises before Explore.
async function rpc16(name, body = {}) {
  const r = await rest('rpc/' + name, { method: 'POST', body });
  if (!r.ok) {
    if (r.status === 404) throw new ServerError('missing', 'The server does not know this yet. Has step 16 (14_pilot.sql) been run in Supabase?');
    throw said(r, 'That did not work (' + r.status + ').');
  }
  return r.json;
}
// Null on a server without step 16: then Explore works as before, with no code and no promises kept.
export async function pilotStatus() {
  try { return await rpc16('pilot_status'); } catch (e) { if (e.kind === 'missing') return null; throw e; }
}
export const redeemInvite = (code) => rpc16('redeem_invite', { p_code: code });
export const acceptTerms = (version) => rpc16('accept_terms', { p_version: version });
export const adminInvites = () => rpc16('admin_invites');
export const adminCreateInvite = (uses, note) => rpc16('admin_create_invite', { p_uses: uses, p_note: note || null });
export const adminRevokeInvite = (code) => rpc16('admin_revoke_invite', { p_code: code });
export const adminSetInviteOnly = (on) => rpc16('admin_set_invite_only', { p_on: !!on });

// v0.9.6 (supabase/16_admins_deletion_stars.sql, step 18): the owner's answers to D-77, D-78 and D-81.
async function rpc18(name, body = {}) {
  const r = await rest('rpc/' + name, { method: 'POST', body });
  if (!r.ok) {
    if (r.status === 404) throw new ServerError('missing', 'The server does not know this yet. Has step 18 (16_admins_deletion_stars.sql) been run in Supabase?');
    throw said(r, 'That did not work (' + r.status + ').');
  }
  return r.json;
}
export const adminAddAdmin = (signInId) => rpc18('admin_add_admin', { p_sign_in: signInId });
// Deletes the accounts whose time has come (suspended 30 days, or 14 days after asking). Quietly nothing on an older server.
export const purgeDue = () => rpc18('purge_due').catch((e) => { if (e.kind === 'missing') return 0; throw e; });
// When this account will be deleted, or null. Null too on a server without step 18 (deletion was immediate there).
export async function myDeletion() {
  try { const at = await rpc18('my_deletion'); return at ? new Date(at) : null; } catch (e) { if (e.kind === 'missing') return null; throw e; }
}
export const keepMyAccount = () => rpc18('keep_my_account');
// Stars (D-81): private. The other person is never told. Null from myStars on a server without step 18.
export const starPerson = (uid, on) => rpc18('star_person', { p_target: uid, p_on: !!on });
export async function myStars() {
  try { const x = await rpc18('my_stars'); return Array.isArray(x) ? x : []; } catch (e) { if (e.kind === 'missing') return null; throw e; }
}
// Names (D-79): a taken name is kept, with a number: "Quiet River 2". Null if no number up to 99 is free.
export const baseName = (handle) => String(handle || '').replace(/ (\(\d+\)|\d+)$/, '');
export async function numberedName(handle) {
  const base = baseName(handle);
  if (await nameFree(base)) return base;
  for (let n = 2; n < 100; n++) { const next = `${base} ${n}`; if (next.length <= 40 && await nameFree(next)) return next; }
  return null;
}

// v0.9.7 (supabase/17_private_chat.sql, step 19): private chat (D-87). The server keeps public keys and locked bytes.
async function rpc19(name, body = {}) {
  const r = await rest('rpc/' + name, { method: 'POST', body });
  if (!r.ok) {
    if (r.status === 404) throw new ServerError('missing', 'The server does not know this yet. Has step 19 (17_private_chat.sql) been run in Supabase?');
    throw said(r, 'That did not work (' + r.status + ').');
  }
  return r.json;
}
export const setChatKey = (pub, replace = false) => rpc19('set_chat_key', { p_pub: pub, p_replace: !!replace });
export const chatPeerKey = (pathId) => rpc19('chat_peer_key', { p_path: pathId });
export const myWaliKey = () => rpc19('my_wali_key');
export const sendSealed = (pathId, body, frank, topic, replyTo) =>
  rpc19('send_sealed', { p_path: pathId, p_body: body, p_frank: frank, p_topic: topic || null, p_reply_to: replyTo || null });
export const shareSealedCopy = (pathId, box, upto) => rpc19('share_sealed_copy', { p_path: pathId, p_box: box, p_upto: upto });
export const mySealedCopies = () => rpc19('my_sealed_copies').then((x) => x || []);

// v0.9.8 (supabase/18_admin_console.sql, step 20): the admin console's graphs and list of admins (D-88).
async function rpc20(name, body = {}) {
  const r = await rest('rpc/' + name, { method: 'POST', body });
  if (!r.ok) {
    if (r.status === 404) throw new ServerError('missing', 'The server does not know this yet. Has step 20 (18_admin_console.sql) been run in Supabase?');
    throw said(r, 'That did not work (' + r.status + ').');
  }
  return r.json;
}
export const adminStats = (weeks = 12) => rpc20('admin_stats', { p_weeks: weeks });
export const adminList = () => rpc20('admin_list').then((x) => x || []);

// v0.9.9 (supabase/19_admin_roles.sql, step 21): admin roles and approvals (D-89).
async function rpc21(name, body = {}) {
  const r = await rest('rpc/' + name, { method: 'POST', body });
  if (!r.ok) {
    if (r.status === 404) throw new ServerError('missing', 'The server does not know this yet. Has step 21 (19_admin_roles.sql) been run in Supabase?');
    throw said(r, 'That did not work (' + r.status + ').');
  }
  return r.json;
}
export const adminMe = () => rpc21('admin_me');
export const adminAddAdminAs = (signInId, role) => rpc21('admin_add_admin_as', { p_sign_in: signInId, p_role: role });
export const adminSetRole = (uid, role) => rpc21('admin_set_role', { p_user: uid, p_role: role });
export const adminRemove = (uid) => rpc21('admin_remove', { p_user: uid });
export const adminPropose = (action, target, args, reason) => rpc21('admin_propose', { p_action: action, p_target: target, p_args: args || {}, p_reason: reason });
export const adminProposals = (openOnly = true) => rpc21('admin_proposals_list', { p_open_only: !!openOnly }).then((x) => x || []);
export const adminDecide = (id, yes, note) => rpc21('admin_decide', { p_id: id, p_yes: !!yes, p_note: note || null });

// v0.10.0 (supabase/20_cases.sql, step 22): warnings and suspensions for some days (D-90).
async function rpc22(name, body = {}) {
  const r = await rest('rpc/' + name, { method: 'POST', body });
  if (!r.ok) {
    if (r.status === 404) throw new ServerError('missing', 'The server does not know this yet. Has step 22 (20_cases.sql) been run in Supabase?');
    throw said(r, 'That did not work (' + r.status + ').');
  }
  return r.json;
}
// days: 1 to 365, or null for "until lifted" (the 0.9 kind). An older server only knows "until lifted".
export const adminSuspend = (uid, reason, days) => rpc22('admin_suspend', { p_user: uid, p_reason: reason, p_days: days ?? null });
export const adminWarn = (uid, message, reportId) => rpc22('admin_warn', { p_user: uid, p_message: message, p_report: reportId || null });
// My own warnings ("A message from Sukoon"). An empty list on a server without step 22.
export async function myWarnings() {
  try { const x = await rpc22('my_warnings'); return Array.isArray(x) ? x : []; } catch (e) { if (e.kind === 'missing') return []; throw e; }
}
export const seenWarning = (id) => rpc22('seen_warning', { p_id: id });

// v0.10.1 (supabase/21_report_messages.sql, step 23): messages shared in a report, proven by their fingerprints (D-91).
async function rpc23(name, body = {}) {
  const r = await rest('rpc/' + name, { method: 'POST', body });
  if (!r.ok) {
    if (r.status === 404) throw new ServerError('missing', 'The server does not know this yet. Has step 23 (21_report_messages.sql) been run in Supabase?');
    throw said(r, 'That did not work (' + r.status + ').');
  }
  return r.json;
}
// messages: [{ id, text, fk }] as kept on this phone. The server checks each against its fingerprint.
export const reportWithMessages = (pathId, category, note, messages) =>
  rpc23('report_with_messages', { p_path: pathId, p_category: category, p_note: note || null, p_messages: messages });
export const adminReportMessages = (reportId) => rpc23('admin_report_messages', { p_report: reportId });

// v0.10.2 (supabase/22_standing.sql, step 24): a suspended person still signs in and learns (D-92).
// Am I suspended, and until when? null on a server without step 24 (the app then shows nothing new).
export async function myStanding() {
  const r = await rest('rpc/my_standing', { method: 'POST', body: {} });
  if (!r.ok) {
    if (r.status === 404) return null;
    throw said(r, 'That did not work (' + r.status + ').');
  }
  return r.json;
}

// v0.11.0 (supabase/23_smart_reports.sql, step 25): smart reports (D-96). Your side of a warning or a suspension,
// reporting a picture, and reporting an answer of the seven lights.
async function rpc25(name, body = {}) {
  const r = await rest('rpc/' + name, { method: 'POST', body });
  if (!r.ok) {
    if (r.status === 404) throw new ServerError('missing', 'The server does not know this yet. Has step 25 (23_smart_reports.sql) been run in Supabase?');
    throw said(r, 'That did not work (' + r.status + ').');
  }
  return r.json;
}
// warningId: the warning replied to, or null for the suspension that lasts now.
// messages: [{ path, id, text, fk, at, mine }] as kept on this phone (at most 30). The server proves each one it still has.
export const sendAppeal = (warningId, text, messages) => rpc25('send_appeal', { p_warning: warningId || null, p_body: text, p_messages: messages || [] });
export const reportPhoto = (pathId, category, note) => rpc25('report_photo', { p_path: pathId, p_category: category, p_note: note || null });
export const reportAnswer = (pathId, light, category, note, end) =>
  rpc25('report_answer', { p_path: pathId, p_light: light, p_category: category, p_note: note || null, p_end: !!end });
export const adminAppeals = (openOnly = true) => rpc25('admin_appeals', { p_open_only: !!openOnly }).then((x) => x || []);
export const adminAppealMessages = (id) => rpc25('admin_appeal_messages', { p_appeal: id });
export const adminAnswerAppeal = (id, outcome, note) => rpc25('admin_answer_appeal', { p_appeal: id, p_outcome: outcome, p_note: note || null });
export const adminReportEvidence = (id) => rpc25('admin_report_evidence', { p_report: id });
export const adminRemovePhoto = (id, note) => rpc25('admin_remove_photo', { p_report: id, p_note: note || null });

// v0.13.0 (supabase/25_light_steps.sql, step 27): Explore opens step by step with the seven lights (D-102).
// After light 1 a person looks and stars; after light 3 they appear and answer interest; after light 7 they send it.
// The server cannot read the lessons (they are locked on the phone), so the app tells it the number; it only goes up.
async function rpc27(name, body = {}) {
  const r = await rest('rpc/' + name, { method: 'POST', body });
  if (!r.ok) {
    if (r.status === 404) throw new ServerError('missing', 'The server does not know this yet. Has step 27 (25_light_steps.sql) been run in Supabase?');
    throw said(r, 'That did not work (' + r.status + ').');
  }
  return r.json;
}
// Each resolves my access: { lights, counted, unlock_all, may_unlock, tester, browse, appear, answer, express },
// or null on a server without step 27 (the app then keeps the older rules).
const orNull = (p) => p.catch((e) => { if (e.kind === 'missing') return null; throw e; });
export const setMyLights = (n) => orNull(rpc27('set_my_lights', { p_n: n }));
export const setUnlockAll = (on) => orNull(rpc27('set_unlock_all', { p_on: !!on }));
export const myAccess = () => orNull(rpc27('my_access'));
// Explore with each person's number of lights; the older list (without it) until step 27 has been run.
export const exploreList = () => rpc27('explore_list').then((x) => x || []).catch((e) => { if (e.kind === 'missing') return explorePeople(); throw e; });
export const adminSetTester = (uid, on) => rpc27('admin_set_tester', { p_user: uid, p_on: !!on });
export const adminLights = (uid) => orNull(rpc27('admin_lights', { p_user: uid }));
export const adminTesters = () => orNull(rpc27('admin_testers')).then((x) => x || []);

// v0.14.0 (supabase/migrations/20261221000200_step_29_learners.sql, step 29): people who come only to learn (D-104). The server keeps them as
// role 'learner': never in Explore, no card, no wali. Only a learner can become a seeker, and only for themselves.
// From step 30 (D-108) the gender given at the start is kept: pass null when the learner already gave it.
export async function becomeSeeker(gender) {
  const r = await rest('rpc/become_seeker', { method: 'POST', body: { p_gender: gender || null } });
  if (!r.ok) {
    if (r.status === 404) throw new ServerError('missing', 'The server does not know this yet. Has step 29 (supabase/migrations/…_step_29_learners.sql) reached Supabase?');
    throw said(r, 'That did not work (' + r.status + ').');
  }
  return r.json === true;
}

// v0.14.1 (step 30, D-108): totals of learners for the admin overview. Null on a server without step 30.
export const adminLearners = () => rest('rpc/admin_learners', { method: 'POST', body: {} }).then((r) => {
  if (r.status === 404) return null;
  if (!r.ok) throw said(r, 'The learners could not be counted (' + r.status + ').');
  return r.json;
});

// v0.16.0 (supabase/migrations/20261221140000_step_33_rishta_outcome.sql, step 33, D-111): after the families met,
// how the rishta went. Null on a server without step 33 (then nothing is asked).
const rpc33 = async (name, body = {}) => {
  const r = await rest('rpc/' + name, { method: 'POST', body });
  if (!r.ok) {
    if (r.status === 404) throw new ServerError('missing', 'The server does not know this yet. Has step 33 (supabase/migrations/…_step_33_rishta_outcome.sql) reached Supabase?');
    throw said(r, 'That did not work (' + r.status + ').');
  }
  return r.json;
};
export const rishtaOutcome = (pathId) => rpc33('rishta_outcome', { p_path: pathId }).catch((e) => { if (e.kind === 'missing') return null; throw e; });
// answer: 'waiting' (still talking, ask me later), 'married' (both must say it) or 'ended'; reason only with 'ended'.
export const tellRishta = (pathId, answer, reason) => rpc33('tell_rishta', { p_path: pathId, p_answer: answer, p_reason: reason || null });
export const adminRishta = () => rpc33('admin_rishta').catch((e) => { if (e.kind === 'missing') return null; throw e; });

// v0.18.0 (step 34, D-115): report or block someone in Explore, with whom there is no shared path yet.
const rpc34 = async (name, body = {}) => {
  const r = await rest('rpc/' + name, { method: 'POST', body });
  if (!r.ok) {
    if (r.status === 404) throw new ServerError('missing', 'This part of Sukoon is not ready on the server yet. Please tell the Sukoon team (step 34).');
    throw said(r, 'That did not work (' + r.status + ').');
  }
  return r.json;
};
export const reportCard = (uid, category, note) => rpc34('report_card', { p_person: uid, p_category: category, p_note: note || null });
export const blockProfile = (uid) => rpc34('block_profile', { p_person: uid });
