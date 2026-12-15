// NOTIFICATIONS WHILE THE APP IS CLOSED (0.8.3, D-62).
// The server decides who is told what, with fixed words that name nobody (supabase/07_push.sql); Firebase
// delivers it. This file only asks Android for permission, gives the server this phone's token, and sets the
// daily review reminder on the phone. In a browser, or in an APK built without the plugins, it does nothing.
import * as Srv from './server.js';
import { S, save } from './store.js';

let plugins = null;
async function load() {
  if (plugins !== null) return plugins;
  plugins = false;
  const cap = window.Capacitor;
  if (!cap?.isNativePlatform?.()) return plugins;
  try {
    const core = await import('./vendor/capacitor-core.js');
    if (!cap.isPluginAvailable?.('PushNotifications')) return plugins;
    plugins = { push: core.registerPlugin('PushNotifications'), local: cap.isPluginAvailable?.('LocalNotifications') ? core.registerPlugin('LocalNotifications') : null };
  } catch { plugins = false; }
  return plugins;
}
const state = () => (S.push && typeof S.push === 'object' ? S.push : (S.push = { on: false }));

export const available = async () => !!(await load());
// Without waiting: is this the Android app with the notification plugin inside?
export const availableNow = () => !!(window.Capacitor?.isNativePlatform?.() && window.Capacitor?.isPluginAvailable?.('PushNotifications'));
export const isOn = () => state().on === true;

// One Android channel with high importance: a sound, and a pop-up over the screen like a chat message (0.8.5).
// Its id must match CHANNEL in supabase/functions/push/index.ts. Android fixes a channel's importance when it is
// first made, so a change of importance needs a new id.
export const CHANNEL = 'sukoon_alerts';
const CHANNEL_SPEC = { id: CHANNEL, name: 'Sukoon', description: 'Interest, answers, your wali, messages and the daily review. No names are shown.', importance: 5, visibility: 1, vibration: true, lights: true };
async function makeChannel(p) {
  try { await p.push.createChannel?.(CHANNEL_SPEC); } catch { /* older Android: no channels */ }
  try { await p.local?.createChannel?.(CHANNEL_SPEC); } catch { /* the same channel; either plugin may make it */ }
}

const REVIEW_ID = 7001;   // the one daily reminder
async function scheduleReview(local, on) {
  if (!local) return;
  try {
    await local.cancel({ notifications: [{ id: REVIEW_ID }] });
    if (!on || S.role !== 'seeker') return;
    await local.schedule({ notifications: [{ id: REVIEW_ID, title: 'Sukoon', body: 'Your daily review is waiting',
      schedule: { on: { hour: 20, minute: 0 }, allowWhileIdle: true }, channelId: CHANNEL, extra: { kind: 'review' } }] });
  } catch { /* the reminder is optional */ }
}

let wired = false, opener = null;
// Listen for the token and for taps once per app start. `onOpen(kind)` is called when a notification is tapped.
// The listeners are added once, and the first `onOpen` given is kept (the app's own, at start). A call without
// one, such as the first-run question (0.10.4), no longer leaves taps doing nothing until the next start.
async function wire(onOpen) {
  if (onOpen && !opener) opener = onOpen;
  const p = await load();
  if (!p || wired) return p;
  wired = true;
  await p.push.addListener('registration', async (t) => {
    const token = String(t?.value || '');
    if (!token) return;
    try { await Srv.savePushToken(token); state().token = token; save(); } catch { /* tried again at the next start */ }
  });
  await p.push.addListener('pushNotificationReceived', () => window.dispatchEvent(new Event('app:push')));
  await p.push.addListener('pushNotificationActionPerformed', (a) => opener?.(String(a?.notification?.data?.kind || '')));
  if (p.local) await p.local.addListener('localNotificationActionPerformed', () => opener?.('review'));
  return p;
}

// Ask Android, then register. Resolves true when notifications are on.
export async function turnOn(onOpen) {
  const p = await wire(onOpen);
  if (!p) return false;
  let perm = await p.push.checkPermissions();
  if (perm.receive !== 'granted') perm = await p.push.requestPermissions();
  if (perm.receive !== 'granted') return false;
  if (p.local) { try { const lp = await p.local.checkPermissions(); if (lp.display !== 'granted') await p.local.requestPermissions(); } catch { /* optional */ } }
  await makeChannel(p);
  await p.push.register();
  state().on = true; save();
  await scheduleReview(p.local, true);
  return true;
}
export async function turnOff() {
  const p = await load();
  const token = state().token;
  state().on = false; delete state().token; save();
  if (token) { try { await Srv.forgetPushToken(token); } catch { /* the server drops dead tokens itself */ } }
  if (p) { try { await p.push.unregister?.(); } catch { /* fine */ } await scheduleReview(p.local, false); }
}
// The app is open now (D-74): the next message notification counts from one again. Quiet on failure.
export async function seen() {
  if (!isOn() || !Srv.signedIn()) return;
  try { await Srv.pushSeen(); } catch { /* next time */ }
}
// Was this account asked once already (the first-run question, 0.10.4)? Kept in its own state, so each account is asked.
export const asked = () => state().asked === true;
export function markAsked() { state().asked = true; save(); }

// At each start: if notifications were on, register again (the token can change).
export async function resume(onOpen) {
  if (!isOn() || !Srv.signedIn()) { await wire(onOpen); return; }
  const p = await wire(onOpen);
  if (!p) return;
  try { const perm = await p.push.checkPermissions(); if (perm.receive === 'granted') { await makeChannel(p); await p.push.register(); } } catch { /* next time */ }
  await scheduleReview(p.local, true);
}
