// The check that a new account is made by a person, not a program (0.12.1, D-99): Cloudflare Turnstile.
// Shown ONLY on the screen that creates an account; signing in is never checked (owner rule, 18 Dec).
//
// Most people see nothing: the widget runs in "interaction-only" mode and appears only when Cloudflare wants a tap.
// It gives a one-time answer (a token, valid about 5 minutes) that the server function supabase/functions/signup
// checks with Cloudflare before it creates the account. Without a connection there is no answer, so no account.
import { SERVER } from './config.js';

const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
export const ACTION = 'signup';   // the server function accepts only answers made for this

let loading = null;
function load() {
  if (typeof window === 'undefined') return Promise.reject(new Error('no window'));
  if (window.turnstile) return Promise.resolve(window.turnstile);
  loading ||= new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = SCRIPT; s.async = true;
    s.onload = () => (window.turnstile ? ok(window.turnstile) : no(new Error('no turnstile')));
    s.onerror = () => { loading = null; s.remove(); no(new Error('offline')); };
    document.head.append(s);
  });
  return loading;
}

// Put the check into `box`. Returns { get(ms), reset() }: get waits up to `ms` for an answer and returns it
// (each answer is used once: get() hands it over and forgets it), or null.
export function humanCheck(box) {
  let token = null, id = null, waiters = [];
  const give = (t) => { token = t; const w = waiters; waiters = []; w.forEach((f) => f(t)); };
  load().then((ts) => {
    id = ts.render(box, {
      sitekey: SERVER.turnstileSiteKey, action: ACTION, appearance: 'interaction-only', theme: 'light', size: 'flexible',
      callback: (t) => give(t),
      'expired-callback': () => { token = null; try { ts.reset(id); } catch { /* gone */ } },
      'error-callback': () => { token = null; return true; },   // Cloudflare tries again by itself
    });
  }).catch(() => { /* offline: get() answers null */ });
  return {
    get(ms = 15000) {
      if (token) { const t = token; token = null; return Promise.resolve(t); }
      return new Promise((ok) => {
        const f = (t) => { clearTimeout(timer); token = null; ok(t); };
        const timer = setTimeout(() => { waiters = waiters.filter((x) => x !== f); ok(null); }, ms);
        waiters.push(f);
      });
    },
    reset() { token = null; try { if (id !== null) window.turnstile?.reset(id); } catch { /* gone */ } },
  };
}
