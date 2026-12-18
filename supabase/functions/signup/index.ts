// Supabase Edge Function "signup" (v0.12.1, D-99): a new account is made only after a Cloudflare Turnstile check.
// Owner rule, 18 Dec: the check is for creating an account only, never for signing in.
//
// How it fits: in Supabase, "Allow new users to sign up" is turned OFF, so nobody can create an account straight
// through the sign-up address any more. This function is the only way in. It checks the Turnstile answer with
// Cloudflare, then makes the account with the admin API (which still works with sign-ups off). The phone then signs
// in as usual, with no check (www/js/server.js).
//
// Secrets (set by the owner in Supabase > Edge Functions > Secrets, never in this repo):
//   TURNSTILE_SECRET      the Secret Key of the Turnstile widget "Sukoon sign-in"
// Provided by Supabase itself: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY.
// Deploy with "Verify JWT" OFF: the person has no account yet, so there is no sign-in to verify. Turnstile is the gate.
//
// Replies: 200 { ok: true } | 400 { error: 'bad' } | 403 { error: 'check' } | 409 { error: 'taken' } | 500 { error: 'server' }

const ID = /^SK-[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{4}-[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{4}$/;   // as vault.js newId() makes them
export const ID_DOMAIN = 'id.sukoon.invalid';   // as www/js/config.js
export const ACTION = 'signup';                 // the widget's action, set by the app

export const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'apikey, authorization, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

// The request body -> what is needed, or null when anything is missing or odd. Kept free of imports, so Node can test it.
export function readRequest(body: any) {
  if (!body || typeof body !== 'object') return null;
  const id = String(body.id ?? '').trim().toUpperCase(), password = body.password, token = body.token;
  if (!ID.test(id)) return null;
  // At least 8 characters (the owner's minimum, D-97); at most 72 bytes, the most a password hash keeps.
  if (typeof password !== 'string' || password.length < 8 || new TextEncoder().encode(password).length > 72) return null;
  if (typeof token !== 'string' || token.length < 10 || token.length > 4096) return null;
  return { id, email: id.toLowerCase() + '@' + ID_DOMAIN, password, token };
}

// Ask Cloudflare whether this Turnstile answer is real, fresh, unused, and made for creating an account.
// `post` is fetch (a stand-in in tests). Returns true or false; never throws.
export async function turnstileOk(post: any, secret: string, token: string, ip: string | null) {
  if (!secret || !token) return false;
  const form = new URLSearchParams({ secret, response: token });
  if (ip) form.set('remoteip', ip);
  try {
    const r = await post('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: form });
    const j = await r.json();
    return j?.success === true && j.action === ACTION;
  } catch { return false; }
}

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

async function handle(req: Request) {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return reply(405, { error: 'bad' });
  const ask = readRequest(await req.json().catch(() => null));
  if (!ask) return reply(400, { error: 'bad' });

  const env = (globalThis as any).Deno.env;
  const ip = req.headers.get('cf-connecting-ip') || (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || null;
  if (!(await turnstileOk(fetch, env.get('TURNSTILE_SECRET') || '', ask.token, ip))) return reply(403, { error: 'check' });

  const { createClient } = await import('npm:@supabase/supabase-js@2');
  const db = createClient(env.get('SUPABASE_URL'), env.get('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });
  const { error } = await db.auth.admin.createUser({ email: ask.email, password: ask.password, email_confirm: true });
  if (!error) return reply(200, { ok: true });
  const code = String((error as any).code || ''), msg = String(error.message || '');
  if (code === 'email_exists' || /already (been )?registered|already exists/i.test(msg)) return reply(409, { error: 'taken' });
  if (code === 'weak_password') return reply(400, { error: 'bad' });
  return reply(500, { error: 'server' });
}

if ((globalThis as any).Deno?.serve) (globalThis as any).Deno.serve(handle);
