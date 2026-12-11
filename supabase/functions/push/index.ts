// Supabase Edge Function "push" (v0.8.3, D-62): sends one notification from public.push_outbox through Firebase.
// Called by a database webhook on INSERT into public.push_outbox (see docs/PUSH_SETUP.md).
//
// Secrets (set by the owner in Supabase > Edge Functions > Secrets, never in this repo):
//   FCM_SERVICE_ACCOUNT   the whole Firebase service-account JSON file
// Provided by Supabase itself: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY.
//
// What it trusts from the webhook: only the row id. The words and the phones come from the database
// (public.push_claim), which marks the row sent, so a forged call can only send a row that is really waiting,
// and only once. The words are fixed per kind and name nobody.

export const CHANNEL = 'sukoon_alerts';

// One Firebase message per phone. Kept free of imports so it can be tested with Node.
export function buildMessages(claim: any) {
  if (!claim || !claim.text || typeof claim.text.body !== 'string' || !Array.isArray(claim.tokens)) return [];
  const title = String(claim.text.title || 'Sukoon').slice(0, 60), body = claim.text.body.slice(0, 120);
  const kind = String(claim.kind || '').replace(/[^a-z_]/g, '').slice(0, 20);
  // 0.8.9 (D-74): messages since the app was last opened (step 12); shown on the app icon where the phone supports it
  const count = Math.min(Math.max(Math.floor(Number(claim.count) || 1), 1), 999);
  return claim.tokens.filter((t: unknown) => typeof t === 'string' && t.length >= 20).map((token: string) => ({
    message: {
      token,
      notification: { title, body },
      data: { kind, count: String(count) },
      // The same tag replaces the earlier notification of its kind and sounds again, so a run of messages shows as
      // one notification, "Someone messaged you (3)"; cleared or not, the next one always shows (D-74).
      // CHANNEL: made by the app (www/js/push.js) with high importance, so Android pops it up over the screen
      // with a sound, like a chat message (0.8.5).
      android: { priority: 'high', notification: { tag: kind || 'sukoon', channel_id: CHANNEL, default_sound: true, default_vibrate_timings: true, notification_priority: 'PRIORITY_HIGH', notification_count: count } },
    },
  }));
}

// The webhook body -> the row id, or null.
export function rowId(payload: any) {
  const id = Number(payload?.record?.id);
  return payload?.table === 'push_outbox' && payload?.type === 'INSERT' && Number.isInteger(id) && id > 0 ? id : null;
}

async function accessToken(sa: any) {
  const { JWT } = await import('npm:google-auth-library@^10');
  const jwt = new JWT({ email: sa.client_email, key: sa.private_key, scopes: ['https://www.googleapis.com/auth/firebase.messaging'] });
  const t = await jwt.authorize();
  return t.access_token;
}

async function handle(req: Request) {
  if (req.method !== 'POST') return new Response('POST only', { status: 405 });
  const id = rowId(await req.json().catch(() => null));
  if (!id) return new Response('ignored', { status: 200 });

  const env = (globalThis as any).Deno.env;
  const { createClient } = await import('npm:@supabase/supabase-js@2');
  const db = createClient(env.get('SUPABASE_URL'), env.get('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });
  const { data: claim, error } = await db.rpc('push_claim', { p_id: id });
  if (error) return new Response('claim failed', { status: 500 });
  const messages = buildMessages(claim);
  if (!messages.length) return new Response('nothing to send', { status: 200 });

  const sa = JSON.parse(env.get('FCM_SERVICE_ACCOUNT') || '{}');
  if (!sa.project_id || !sa.client_email || !sa.private_key) return new Response('FCM_SERVICE_ACCOUNT is missing', { status: 500 });
  const token = await accessToken(sa);
  let sent = 0;
  for (const m of messages) {
    const r = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
      method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(m),
    });
    if (r.ok) { sent++; continue; }
    const text = await r.text();
    if (r.status === 404 || /UNREGISTERED/.test(text)) await db.rpc('push_drop_token', { p_token: m.message.token });
  }
  return new Response(JSON.stringify({ sent }), { status: 200, headers: { 'Content-Type': 'application/json' } });
}

if ((globalThis as any).Deno?.serve) (globalThis as any).Deno.serve(handle);
