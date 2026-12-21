// Updates inside the app, with patch notes (0.15.0, D-109).
//
// Each time the app opens (and when it comes back after some hours), it asks the server (public.app_update, step 31)
// whether a newer version is published. If so, a sheet shows what is new and offers "Update now".
//   * A live update (kind 'web'): the new www/ folder is downloaded as a zip by @capgo/capacitor-updater, checked
//     against its SHA-256, and the app restarts into it. No reinstall, nothing lost. If the new version fails to
//     start, the plugin goes back to the last one that worked (notifyAppReady below).
//   * A new APK (kind 'apk'), when the Android parts changed: the APK is downloaded to the app's cache, checked
//     against its SHA-256, and handed to Android's installer. Android always asks the person to confirm.
// The files are in the Supabase Storage bucket "app-updates"; the GitHub workflow "Publish an app update" puts them
// there. In a browser nothing happens: the web version is always the newest.
//
// The level of the installed Android parts comes from the APK's version code (tools/configure-android.mjs):
// nativeVersion × 100000 + 100 + build number. APKs before 0.15.0 have codes under 100000: level 0.
import { SERVER } from './config.js';
import { BRAND } from './content/brand.js';
import { h, sheet, toast } from './dom.js';

export const NATIVE_STEP = 100000;
const AGAIN_AFTER = 6 * 3600 * 1000;   // coming back to the app after this long asks again
const APK_FILE = 'sukoon-update.apk';

let backend;          // the plugins (plain functions), a stand-in in tests, or null in a browser
export function useBackend(b) { backend = b; }
let asker = null;     // a stand-in for the server in tests
export function useServer(fn) { asker = fn; }

// A Capacitor plugin is a Proxy that answers every name, `then` too (B-43): only plain functions leave this function.
async function plugins() {
  if (backend !== undefined) return backend;
  if (typeof window !== 'undefined' && window.__sukoonUpdate) { backend = window.__sukoonUpdate; return backend; }
  const cap = typeof window !== 'undefined' ? window.Capacitor : null;
  if (!cap?.isNativePlatform?.() || !cap.isPluginAvailable?.('CapacitorUpdater')) { backend = null; return null; }
  try {
    const { registerPlugin } = await import('./vendor/capacitor-core.js');
    const Up = registerPlugin('CapacitorUpdater'), App = registerPlugin('App');
    const has = (n) => cap.isPluginAvailable?.(n);
    const Fs = has('Filesystem') ? registerPlugin('Filesystem') : null;
    const Ft = has('FileTransfer') ? registerPlugin('FileTransfer') : null;
    const Fo = has('FileOpener') ? registerPlugin('FileOpener') : null;
    backend = {
      ready: () => Up.notifyAppReady().then(() => true),
      appBuild: () => App.getInfo().then((i) => Number(i?.build) || 0),
      onWebProgress: (cb) => Up.addListener('download', (e) => cb(Number(e?.percent) || 0)).then((l) => () => l.remove()),
      download: (o) => Up.download(o).then((b) => ({ id: String(b?.id || '') })),
      apply: (id) => Up.set({ id }).then(() => true),
      canApk: !!(Fs && Ft && Fo),
      apkUri: () => Fs.getUri({ directory: 'CACHE', path: APK_FILE }).then((r) => String(r?.uri || '')),
      onApkProgress: (cb) => Ft.addListener('progress', (e) => cb(e?.contentLength ? Math.round(100 * e.bytes / e.contentLength) : 0)).then((l) => () => l.remove()),
      fetchApk: (url, path) => Ft.downloadFile({ url, path, progress: true }).then(() => true),
      readApk: () => Fs.readFile({ directory: 'CACHE', path: APK_FILE }).then((r) => String(r?.data || '')),
      install: (path) => Fo.openFile({ path, mimeType: 'application/vnd.android.package-archive' }).then(() => true),
    };
  } catch { backend = null; }
  return backend;
}

// Tell the updater that this version started, as early as possible: otherwise it goes back to the previous one.
export async function ready() {
  const p = await plugins();
  if (!p) return false;
  try { return await p.ready(); } catch { return false; }
}

// Whether this is the Android app with the updater (the Me and wali Settings rows show only then).
export function available() {
  if (backend !== undefined) return !!backend;
  if (typeof window !== 'undefined' && window.__sukoonUpdate) return true;
  const cap = typeof window !== 'undefined' ? window.Capacitor : null;
  return !!(cap?.isNativePlatform?.() && cap.isPluginAvailable?.('CapacitorUpdater'));
}

export const nativeLevel = (build) => Math.floor((Number(build) || 0) / NATIVE_STEP);

async function ask(version, native) {
  if (asker) return asker(version, native);
  const res = await fetch(SERVER.url + '/rest/v1/rpc/app_update', {
    method: 'POST', headers: { apikey: SERVER.key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_version: version, p_native: native }),
  });
  if (!res.ok) throw new Error('server ' + res.status);
  return res.json();
}

// What the server answered -> a plain offer, or null when anything is odd (never trust a shape blindly).
export function readOffer(r) {
  if (!r || typeof r !== 'object') return null;
  const version = String(r.version || ''), kind = r.kind, url = String(r.url || ''), sha = String(r.sha256 || '');
  if (!/^\d+\.\d+\.\d+$/.test(version) || !['web', 'apk'].includes(kind) || !/^https:\/\//.test(url) || !/^[0-9a-f]{64}$/.test(sha)) return null;
  const notes = (Array.isArray(r.notes) ? r.notes : []).slice(0, 12)
    .filter((n) => n && typeof n.notes === 'string')
    .map((n) => ({ version: String(n.version || ''), date: String(n.date || ''), notes: n.notes.slice(0, 4000) }));
  return { version, kind, url, sha256: sha, bytes: Number(r.bytes) || 0, required: r.required === true, notes };
}

// Patch notes are plain text written by the team: shown as text only (rule 7). A line starting "- " is a point.
export function notesBlock(notes) {
  return h('div', { class: 'upd-notes' }, ...notes.map((n) => {
    const parts = [], points = [];
    const flush = () => { if (points.length) parts.push(h('ul', {}, ...points.splice(0).map((t) => h('li', {}, t)))); };
    for (const line of n.notes.split('\n')) {
      const t = line.trim();
      if (!t) { flush(); continue; }
      if (/^[-*•]\s+/.test(t)) points.push(t.replace(/^[-*•]\s+/, ''));
      else { flush(); parts.push(h('p', { class: 'prose-s' }, t)); }
    }
    flush();
    return h('div', { class: 'upd-note' }, h('h4', {}, `Version ${n.version}`, n.date && h('small', { class: 'muted' }, ` · ${n.date}`)), ...parts);
  }));
}

const size = (b) => (b >= 1e6 ? `${(b / 1e6).toFixed(1)} MB` : b > 0 ? `${Math.max(1, Math.round(b / 1e3))} KB` : '');

export async function sha256OfBase64(b64) {
  const bin = atob(b64), bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const d = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

let before = async () => {};   // app.js: save everything before the app restarts
export function beforeRestart(fn) { before = fn; }

// Download and install. Reports progress (0..100) through `step`. Throws with words for the person.
export async function install(offer, step = () => {}) {
  const p = await plugins();
  if (!p) throw new Error('Updates are installed from the Android app only.');
  if (offer.kind === 'web') {
    const off = await p.onWebProgress(step).catch(() => null);
    let b;
    try { b = await p.download({ url: offer.url, version: offer.version, checksum: offer.sha256 }); }
    catch { throw new Error('The update could not be downloaded. Check your internet and try again.'); }
    finally { off?.(); }
    if (!b.id) throw new Error('The update could not be downloaded. Check your internet and try again.');
    step(100);
    await before().catch(() => {});
    await p.apply(b.id);   // the app restarts into the new version here
    return 'restarting';
  }
  if (!p.canApk) throw new Error('This version needs a new app. Please ask the Sukoon team for the latest APK.');
  const path = await p.apkUri();
  const off = await p.onApkProgress(step).catch(() => null);
  try { await p.fetchApk(offer.url, path); }
  catch { throw new Error('The new app could not be downloaded. Check your internet and try again.'); }
  finally { off?.(); }
  const sum = await sha256OfBase64(await p.readApk()).catch(() => '');
  if (sum !== offer.sha256) throw new Error('The download was damaged. Please try again.');
  step(100);
  await before().catch(() => {});
  await p.install(path);   // Android's installer asks the person to confirm
  return 'installer';
}

// The sheet with the patch notes.
export function offerSheet(offer, { onLater } = {}) {
  let busy = false, done = false;
  const bar = h('div', { class: 'upd-bar', hidden: true }, h('i'));
  const status = h('p', { class: 'fineprint', 'aria-live': 'polite' }, '');
  const go = h('button', { class: 'btn btn-primary' }, offer.kind === 'apk' ? 'Download and install' : 'Update now');
  const later = !offer.required && h('button', { class: 'btn btn-quiet' }, 'Later');
  const body = h('div', { class: 'sheet-body' },
    h('p', { class: 'muted' }, offer.kind === 'apk'
      ? `Version ${offer.version} of ${BRAND.name} is ready${offer.bytes ? ` (${size(offer.bytes)})` : ''}. It is a new app: Android will ask you to confirm the installation. Everything you have done stays.`
      : `Version ${offer.version} of ${BRAND.name} is ready${offer.bytes ? ` (${size(offer.bytes)})` : ''}. ${BRAND.name} will restart; everything you have done stays.`),
    offer.required && h('p', { class: 'prose-s' }, 'This update is needed to keep using the app.'),
    h('h3', { class: 'block-h' }, 'What’s new'),
    notesBlock(offer.notes),
    bar, status,
    h('div', { class: 'stack' }, go, later));
  const fill = bar.firstChild;
  let close;
  const open = () => {
    close = sheet(() => body, { title: 'A new version of Sukoon', onDismiss: (why) => {
      if (done) return;
      // a change of screen is not a choice; a required update cannot be put aside; a download cannot be left half-way
      if (why === 'route' || offer.required || busy) setTimeout(open, 50);
      else onLater?.();
    } });
  };
  go.addEventListener('click', async () => {
    if (busy) return;
    busy = true; go.disabled = true; if (later) later.disabled = true;
    bar.hidden = false; status.textContent = 'Downloading…';
    try {
      const how = await install(offer, (n) => { fill.style.width = Math.max(0, Math.min(100, n)) + '%'; });
      if (how === 'installer') { status.textContent = 'Tap Install on the next screen. If Android asks, allow installs from Sukoon, then come back and tap Install.'; go.textContent = 'Open the installer again'; }
      else status.textContent = 'Restarting…';
    } catch (e) {
      status.textContent = e.message || 'That did not work. Please try again.';
      go.textContent = 'Try again';
    }
    busy = false; go.disabled = false; if (later) later.disabled = false;
  });
  if (later) later.addEventListener('click', () => { done = true; close?.(); onLater?.(); });
  open();
  return () => { done = true; close?.(); };
}

// Ask the server, and show the sheet when there is something newer. Quiet when offline or in a browser.
let lastAsked = 0, showing = null, putAside = '';
export async function check({ manual = false } = {}) {
  const p = await plugins();
  if (!p) { if (manual) toast(`You have version ${BRAND.version}. In a browser the newest version is always loaded.`); return null; }
  if (showing) return null;
  if (!manual && lastAsked && Date.now() - lastAsked < AGAIN_AFTER) return null;
  lastAsked = Date.now();
  let offer;
  try { offer = readOffer(await ask(BRAND.version, nativeLevel(await p.appBuild()))); }
  catch { if (manual) toast('Could not reach the server. Check your internet and try again.'); return null; }
  if (!offer) { if (manual) toast(`${BRAND.name} is up to date (version ${BRAND.version}).`); return null; }
  if (!manual && !offer.required && putAside === offer.version) return null;   // "Later" holds until the app is opened again
  showing = offerSheet(offer, { onLater: () => { putAside = offer.version; showing = null; } });
  return offer;
}
export const _reset = () => { lastAsked = 0; showing = null; putAside = ''; backend = undefined; asker = null; };
