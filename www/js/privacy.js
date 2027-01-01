// No screenshots of private screens (0.12.3, D-101). On the Android app, a screen that shows a real person's photo,
// a conversation, a shared copy for a wali, a CNIC, or the admin console is marked secure (Android's FLAG_SECURE, through the
// plugin @capacitor-community/privacy-screen): screenshots and screen recordings come out black, and the screen is
// blank in the list of recent apps. Every other screen (lessons, journal, Explore cards) can be captured as before.
// A second phone's camera can still photograph the screen: this stops the easy copy, not every copy.
// In a browser there is no such flag; nothing happens.

// The screens (app.js routes) that are always secure.
export const SECURE_ROUTES = new Set(['chat', 'mutual', 'photos', 'admin', 'cnic']);

let backend;   // the PrivacyScreen plugin, a stand-in in tests, or null
export function useBackend(b) { backend = b ? plain(b) : b; }
async function plugin() {
  if (backend !== undefined) return backend;
  if (typeof window !== 'undefined' && window.__sukoonPrivacy) { backend = plain(window.__sukoonPrivacy); return backend; }
  const cap = typeof window !== 'undefined' ? window.Capacitor : null;
  if (!cap?.isNativePlatform?.() || !cap.isPluginAvailable?.('PrivacyScreen')) { backend = null; return null; }
  try { const core = await import('./vendor/capacitor-core.js'); backend = plain(core.registerPlugin('PrivacyScreen')); }
  catch { backend = null; }
  return backend;
}
// A Capacitor plugin is a Proxy that answers every name, `then` too (B-43): only these plain functions leave this file.
function plain(x) { return { enable: () => x.enable(), disable: () => x.disable() }; }

let route = false, holds = 0, applied = null, queue = Promise.resolve();
function apply() {
  const want = route || holds > 0;
  queue = queue.then(async () => {
    if (want === applied) return;
    const p = await plugin();
    if (!p) return;
    try { await (want ? p.enable() : p.disable()); applied = want; } catch { /* the flag stays as it was */ }
  });
  return queue;
}
// app.js, after each screen is drawn.
export function forRoute(name) { route = SECURE_ROUTES.has(name); return apply(); }
// A sheet that shows something private (a wali's shared copy): secure while it is open. Returns the release.
export function hold() {
  holds++; apply();
  let done = false;
  return () => { if (done) return; done = true; holds = Math.max(0, holds - 1); apply(); };
}
export const isSecure = () => applied === true;
export const settled = () => queue;
