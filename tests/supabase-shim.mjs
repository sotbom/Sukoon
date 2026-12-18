// A small stand-in for Supabase, for tests only. It answers the app's real HTTP calls (sign-up, sign-in, the three
// tables, and the database functions) by running them against a local PostgreSQL that holds supabase/01, 02 and 03,
// as the right user, with the real row-level security in force. So a browser test drives the real app against the
// real rules, not against replies made up for the test.
//
//   const shim = createShim({ db: 'sukoon_e2e' });      // PGHOST / PGPORT / PGUSER come from the environment
//   await shim.handle({ method, url, headers, body })    // -> { status, body }
//
// It is NOT PostgREST: it understands only the few request shapes the app uses, and refuses the rest.
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readRequest } from '../supabase/functions/signup/index.ts';

const ID = /^[a-z_][a-z0-9_]*$/;
const lit = (v) => {
  if (v === null || v === undefined) return 'null';
  if (typeof v === 'boolean' || typeof v === 'number') return String(v);
  if (typeof v === 'string') return `'${v.replace(/'/g, "''")}'`;
  return `'${JSON.stringify(v).replace(/'/g, "''")}'::jsonb`;
};
const TABLES = new Set(['profiles', 'wali_links', 'wali_requests']);

// Cloudflare Turnstile, imitated for the browser tests (D-99): the widget answers at once with this token, and the
// "signup" function above accepts only it. Call fakeTurnstile(ctx) next to the route for the server.
export const FAKE_TURNSTILE_TOKEN = 'fake-turnstile-token-for-tests';
const FAKE_TURNSTILE_JS = `(() => { let o = null; const answer = () => setTimeout(() => o && o.callback(${JSON.stringify(FAKE_TURNSTILE_TOKEN)}), 50);
  window.turnstile = { render(box, opts) { o = opts; window.__turnstileRendered = (window.__turnstileRendered || 0) + 1; answer(); return 'w1'; }, reset() { answer(); }, remove() {} }; })();`;
export const fakeTurnstile = (ctx) => ctx.route('https://challenges.cloudflare.com/**', (route) =>
  route.fulfill({ status: 200, contentType: 'text/javascript', body: FAKE_TURNSTILE_JS }));

export function createShim({ db }) {
  const users = new Map();     // email -> { id, password }
  const tokens = new Map();    // access token -> uid
  const refresh = new Map();   // refresh token -> uid
  const calls = [];            // every request, for assertions
  const kinds = new Map();     // function name -> 'table' | 'void' | 'value' | null (unknown)

  function psql(sql) {
    return new Promise((res) => {
      const p = spawn('psql', ['-X', '-q', '-t', '-A', '-v', 'ON_ERROR_STOP=1', '-v', 'VERBOSITY=verbose', '-d', db], { env: process.env });
      let out = '', err = '';
      p.stdout.on('data', (d) => { out += d; });
      p.stderr.on('data', (d) => { err += d; });
      p.on('close', (code) => res({ code, out: out.trim(), err }));
      p.stdin.end(sql);
    });
  }
  const asUser = (uid, statement) => `begin;\nset local role ${uid ? 'authenticated' : 'anon'};\n\\o /dev/null\nselect set_config('request.jwt.claim.sub', ${lit(uid || '')}, true);\n\\o\n${statement};\ncommit;\n`;

  function dbError(err) {
    const m = err.match(/ERROR:\s+([0-9A-Z]{5}):\s+([^\n]*)/);
    const code = m?.[1] || 'XX000', message = m?.[2] || err.trim().split('\n')[0] || 'error';
    const status = code === '23505' ? 409 : code === '42501' ? 403 : code === '42883' || code === '42P01' ? 404 : 400;
    return { status, body: { code: code === '42883' ? 'PGRST202' : code, message, details: null, hint: null } };
  }

  async function kindOf(fn) {
    if (kinds.has(fn)) return kinds.get(fn);
    const r = await psql(`select case when proretset then 'table' when prorettype = 'void'::regtype then 'void' else 'value' end from pg_proc where proname = ${lit(fn)} and pronamespace = 'public'::regnamespace limit 1;`);
    const k = r.out || null; kinds.set(fn, k); return k;
  }

  // as Supabase Auth does: an account with banned_until in the future cannot sign in or renew its sign-in (11_admin.sql)
  const banned = async (id) => (await psql(`select coalesce(banned_until > now(), false) from auth.users where id = ${lit(id)};`)).out === 't';
  async function auth(path, query, body, uid, method) {
    const grant = query.get('grant_type');
    const session = (uid, email) => {
      const access = `tok.${uid}.${tokens.size}`, ref = `ref.${uid}.${refresh.size}`;
      tokens.set(access, uid); refresh.set(ref, uid);
      return { status: 200, body: { access_token: access, token_type: 'bearer', expires_in: 3600, refresh_token: ref, user: { id: uid, email } } };
    };
    // Supabase's own sign-up is switched off from 0.12.1 (D-99): accounts come only through the "signup" function.
    if (path === '/auth/v1/signup') return { status: 422, body: { error_code: 'signup_disabled', msg: 'Signups not allowed for this instance' } };
    if (path === '/functions/v1/signup') {
      const ask = readRequest(body);
      if (!ask) return { status: 400, body: { error: 'bad' } };
      if (ask.token !== FAKE_TURNSTILE_TOKEN) return { status: 403, body: { error: 'check' } };
      if (users.has(ask.email)) return { status: 409, body: { error: 'taken' } };
      const id = randomUUID();
      const r = await psql(`insert into auth.users (id, email) values (${lit(id)}, ${lit(ask.email)});`);
      if (r.code) return dbError(r.err);
      users.set(ask.email, { id, password: ask.password });
      return { status: 200, body: { ok: true } };
    }
    if (path === '/auth/v1/token' && grant === 'password') {
      const u = users.get(String(body?.email || '').toLowerCase());
      if (!u || u.password !== body?.password) return { status: 400, body: { error_code: 'invalid_credentials', msg: 'Invalid login credentials' } };
      if (await banned(u.id)) return { status: 400, body: { error_code: 'user_banned', msg: 'User is banned' } };
      return session(u.id, body.email);
    }
    if (path === '/auth/v1/token' && grant === 'refresh_token') {
      const uid = refresh.get(body?.refresh_token);
      if (uid && await banned(uid)) return { status: 400, body: { error_code: 'user_banned', msg: 'User is banned' } };
      return uid ? session(uid, '') : { status: 400, body: { error_code: 'invalid_grant', msg: 'Invalid refresh token' } };
    }
    if (path === '/auth/v1/user' && method === 'PUT') {
      const u = [...users.values()].find((x) => x.id === uid);
      if (!u) return { status: 401, body: { error_code: 'no_authorization', msg: 'not signed in' } };
      if (String(body?.password || '').length < 6) return { status: 422, body: { error_code: 'weak_password', msg: 'Password should be at least 6 characters.' } };
      if (body.password === u.password) return { status: 422, body: { error_code: 'same_password', msg: 'New password should be different from the old password.' } };
      u.password = body.password;
      return { status: 200, body: { id: uid } };
    }
    return { status: 404, body: { msg: 'not here' } };
  }

  async function rest(method, path, query, body, uid, prefer) {
    const rel = path.slice('/rest/v1/'.length);
    if (rel.startsWith('rpc/')) {
      const fn = rel.slice(4);
      if (!ID.test(fn)) return { status: 400, body: { message: 'bad function name' } };
      const kind = await kindOf(fn);
      if (!kind) return { status: 404, body: { code: 'PGRST202', message: `Could not find the function public.${fn} in the schema cache` } };
      const args = Object.entries(body || {}).map(([k, v]) => { if (!ID.test(k)) throw Error('bad argument'); return `${k} := ${lit(v)}`; }).join(', ');
      const call = `public.${fn}(${args})`;
      const sql = kind === 'table' ? `select coalesce(json_agg(t), '[]'::json) from ${call} t` : kind === 'void' ? `select ${call}` : `select to_json(${call})`;
      const r = await psql(asUser(uid, sql));
      if (r.code) return dbError(r.err);
      return kind === 'void' ? { status: 204, body: undefined } : { status: 200, body: r.out === '' ? null : JSON.parse(r.out) };   // a SQL null comes back as JSON null, as from PostgREST
    }
    const table = rel.split('?')[0];
    if (!TABLES.has(table)) return { status: 404, body: { message: 'unknown table' } };
    const filters = [];
    for (const [k, v] of query) {
      if (['select', 'order', 'limit'].includes(k)) continue;
      const m = /^eq\.(.*)$/.exec(v);
      if (!ID.test(k) || !m) return { status: 400, body: { message: 'only eq filters are understood' } };
      filters.push(`${k} = ${lit(m[1])}`);
    }
    const where = filters.length ? ' where ' + filters.join(' and ') : '';
    const cols = (c) => { for (const k of c) if (!ID.test(k)) throw Error('bad column'); return c; };
    const wantBack = /return=representation/.test(prefer || '');
    let sql, ok = 200;
    if (method === 'GET') {
      const sel = (query.get('select') || '*'); if (!/^[a-z_,*]+$/.test(sel)) return { status: 400, body: { message: 'bad select' } };
      sql = `select coalesce(json_agg(t), '[]'::json) from (select ${sel} from public.${table}${where}) t`;
    } else if (method === 'POST') {
      const keys = cols(Object.keys(body || {}));
      sql = `${wantBack ? 'with ins as (' : ''}insert into public.${table} (${keys.join(', ')}) values (${keys.map((k) => lit(body[k])).join(', ')})${wantBack ? ' returning *) select coalesce(json_agg(ins), \'[]\'::json) from ins' : ''}`;
      ok = 201;
    } else if (method === 'PATCH') {
      const keys = cols(Object.keys(body || {}));
      sql = `update public.${table} set ${keys.map((k) => `${k} = ${lit(body[k])}`).join(', ')}${where}`;
      ok = 204;
    } else if (method === 'DELETE') { sql = `delete from public.${table}${where}`; ok = 204; }
    else return { status: 405, body: {} };
    const r = await psql(asUser(uid, sql));
    if (r.code) return dbError(r.err);
    return { status: ok, body: method === 'GET' || (method === 'POST' && wantBack) ? JSON.parse(r.out) : undefined };
  }

  async function handle({ method, url, headers = {}, body = null }) {
    const u = new URL(url);
    const authz = headers.authorization || headers.Authorization || '';
    const uid = authz.startsWith('Bearer ') ? tokens.get(authz.slice(7)) || null : null;
    const apikey = headers.apikey || '';
    const entry = { method, path: u.pathname, query: u.search, body, uid, apikey };
    calls.push(entry);
    if (!apikey.startsWith('sb_publishable_')) return { status: 401, body: { message: 'No API key found in request' } };
    let r;
    try {
      r = u.pathname.startsWith('/auth/v1/') || u.pathname === '/functions/v1/signup' ? await auth(u.pathname, u.searchParams, body, uid, method)
        : u.pathname.startsWith('/rest/v1/') ? await rest(method, u.pathname, u.searchParams, body, uid, headers.prefer || headers.Prefer)
        : { status: 404, body: {} };
    } catch (e) { r = { status: 400, body: { message: String(e.message) } }; }
    entry.status = r.status;
    return r;
  }
  return { handle, calls, psql };
}
