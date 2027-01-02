// portal: the maker portal's one door (phase 13 T4, docs/superpowers/plans/2026-11-09-phase-13-leftovers.md decision 10). The maker is
// not a Supabase Auth user: this function (service_role) checks the sign-in through the 0065 definer functions, signs its own HS256
// token (12 hours, the Vault secret app_portal_jwt) and answers the maker's own view — every query filtered by the token's vendor id,
// never a customer's phone, never another maker. Deployed with verify_jwt false; the token travels in the header x-portal-token.
//   POST { action: 'login', user, password }            → { ok, token, must_change, name } | 401 { error: wrong | locked, until? } (unknown / disabled / no-password all read wrong)
//   POST { action: 'set_password', password }           (a «first» token: the first sign-in only) → { ok, token }
//   POST { action: 'change_password', current, password } (token) → { ok, token } | 401 { error: wrong | locked }
//   POST { action: 'reset_request', user }              → { ok, mode: 'email' | 'team' } whatever the user (nothing says whether it exists)
//   POST { action: 'reset', token, password }           → { ok, token, name } | 404 { error: 'reset_invalid' }
//   POST { action: 'me' | 'orders' | 'account' }        (token) → the maker's data
//   POST { action: 'bank_request', note? }              (token) → { ok, id, existing? }: a ticket for the accounts role, one open at a time
// activity_log rows come from the database functions (portal.login / locked / password / reset…) and here portal.bank_request —
// the maker's uuid only. The e-mail of a reset goes through Resend (the Vault key app_resend of 0056) when it is set; else the
// answer says «كلّم فريق إبتكر» (mode team).
import { createClient } from 'npm:@supabase/supabase-js@2.118.0';
import { withVault } from '../_shared/secrets.js';
import { emailHtml } from '../_shared/notify.js';
import { wooApi } from '../_shared/woo-api.js';
import { readStatement } from '../_shared/dokan-statement.js';
import { dokanWithdraw } from '../_shared/dokan-withdraw.js';
import { logSync } from '../_shared/db.js';
import { wooId } from '../_shared/woo-write.js';
import { isConfirmed } from '../_shared/delay.js';
import { DESIGN_SEEN, DONE_STATUSES, OPEN_SUB, PORTAL_ACTOR, REQ_KINDS, cairoDay, ordersFrom, makerPriceOf, bankNote, ledgerView, canPrint, canUndo, designPaid, lineStatusOk, makerDesigns, startRefusal, picOf, productsView, requestInput, requestNote, requestView, loginInput, makerLedger, makerLines, maskedBank, passwordIssues, resetEmail, resetLink, resetTokenOk, tokenClaims } from '../_shared/portal.js';

// deno-lint-ignore no-explicit-any
type Db = any;
// deno-lint-ignore no-explicit-any
type Json = Record<string, any>;
export type Deps = { env: Record<string, string | undefined>; db: Db; now: () => string; fetch?: typeof fetch };
type Who = { vendor: string; scope: 'first' | 'full' };

const ACTIONS = ['login', 'set_password', 'change_password', 'reset_request', 'reset', 'me', 'orders', 'account', 'bank_request', 'products', 'requests', 'request_create', 'request_cancel', 'ledger', 'line_status', 'designs', 'design_printed', 'design_got'];
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-portal-token', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const isObj = (v: unknown): v is Json => v !== null && typeof v === 'object' && !Array.isArray(v);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const errText = (e: unknown) => String((e as Error)?.message ?? 'error').replace(/[^\w: .-]/g, '').slice(0, 200);

// ---------------------------------------------------------------- the token (HS256, WebCrypto)
const enc = new TextEncoder();
const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const b64urlJson = (v: unknown) => b64url(enc.encode(JSON.stringify(v)));
const fromB64url = (s: string) => { const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4)); return Uint8Array.from(b, (c) => c.charCodeAt(0)); };
async function hmacKey(secret: string, usage: KeyUsage) { return await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [usage]); }
export async function signToken(secret: string, claims: Json): Promise<string> {
  const head = b64urlJson({ alg: 'HS256', typ: 'JWT' }) + '.' + b64urlJson(claims);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', await hmacKey(secret, 'sign'), enc.encode(head)));
  return head + '.' + b64url(sig);
}
export async function verifyToken(secret: string, token: string, nowSec: number): Promise<Json | null> {
  const parts = String(token ?? '').split('.'); if (parts.length !== 3) return null;
  let ok = false;
  try { ok = await crypto.subtle.verify('HMAC', await hmacKey(secret, 'verify'), fromB64url(parts[2]), enc.encode(parts[0] + '.' + parts[1])); } catch { return null; }
  if (!ok) return null;
  let claims: unknown; try { claims = JSON.parse(new TextDecoder().decode(fromB64url(parts[1]))); } catch { return null; }
  if (!isObj(claims) || typeof claims.sub !== 'string' || !UUID.test(claims.sub) || typeof claims.exp !== 'number' || claims.exp <= nowSec) return null;
  return claims;
}
let secretCache: { value: string; at: number } | null = null;
async function jwtSecret(deps: Deps): Promise<string | null> {
  if (secretCache && Date.now() - secretCache.at < 600_000) return secretCache.value;
  const { data, error } = await deps.db.rpc('portal_jwt_secret');
  if (error || typeof data !== 'string' || data.length < 32) return null;
  secretCache = { value: data, at: Date.now() };
  return data;
}
const nowSec = (deps: Deps) => Math.floor(Date.parse(deps.now()) / 1000);
async function whoOf(req: Request, deps: Deps): Promise<Who | null> {
  const tok = req.headers.get('x-portal-token') ?? ''; if (!tok) return null;
  const secret = await jwtSecret(deps); if (!secret) return null;
  const c = await verifyToken(secret, tok, nowSec(deps)); if (!c) return null;
  const vendor = String(c.sub).toLowerCase();
  // the login row on every call: a disabled login or a password changed after the token was made ends the session (security review)
  const [{ data: l }, { data: v }] = await Promise.all([
    deps.db.from('vendor_logins').select('vendor_id, status, password_set_at').eq('vendor_id', vendor).maybeSingle(),
    deps.db.from('vendors').select('id, status').eq('id', vendor).maybeSingle(),
  ]);
  if (!isObj(l) || l.status === 'disabled' || !isObj(v) || v.status === 'inactive') return null; // a disabled login or a maker taken off the site: no session
  const setAt = Date.parse(String(l.password_set_at ?? '')); const iat = typeof c.iat === 'number' ? c.iat * 1000 : 0;
  if (Number.isFinite(setAt) && setAt - iat > 5000) return null; // a token from before the last password change (5 s of slack for the one made right after it)
  return { vendor, scope: c.scope === 'first' ? 'first' : 'full' };
}
async function tokenFor(deps: Deps, vendor: string, scope: 'first' | 'full'): Promise<string | null> {
  const secret = await jwtSecret(deps); if (!secret) return null;
  return await signToken(secret, tokenClaims(vendor, scope, nowSec(deps)));
}
const rpcCode = (error: Json | null) => String(error?.code ?? '');

// ---------------------------------------------------------------- the actions
async function vendorName(deps: Deps, id: string): Promise<string> {
  const { data } = await deps.db.from('vendors').select('id, name').eq('id', id).maybeSingle();
  return isObj(data) ? String(data.name ?? '') : '';
}

async function login(deps: Deps, args: Json) {
  const inp = loginInput(args); if ('error' in inp) return json(400, inp);
  const { data, error } = await deps.db.rpc('vendor_login_check', { p_user: inp.user, p_password: inp.password });
  if (error) return json(rpcCode(error) === '0A000' ? 503 : 500, { error: rpcCode(error) === '0A000' ? 'not_configured' : 'failed' });
  if (!isObj(data) || data.ok !== true) {
    const raw = isObj(data) && typeof data.reason === 'string' ? data.reason : 'wrong';
    // security review: an unknown user, a wrong password, a disabled login and a login without a password all read «wrong» — nothing
    // in the answer says whether the account exists; only the lock (after five wrong tries on a real login) is named, so the maker
    // knows to wait or reset
    const reason = raw === 'locked' ? 'locked' : 'wrong';
    return json(401, { error: reason, ...(reason === 'locked' && data?.until ? { until: String(data.until) } : {}) });
  }
  const vendor = String(data.vendor_id).toLowerCase(); const must = data.must_change === true;
  const token = await tokenFor(deps, vendor, must ? 'first' : 'full'); if (!token) return json(503, { error: 'not_configured' });
  return json(200, { ok: true, token, must_change: must, name: await vendorName(deps, vendor) });
}

async function setOwn(deps: Deps, vendor: string, password: unknown) {
  const issues = passwordIssues(password);
  if (issues.length) return { res: json(400, { error: 'weak_password', issues }) };
  const { error } = await deps.db.rpc('vendor_login_set_own', { p_vendor: vendor, p_password: password });
  if (error) {
    const code = rpcCode(error);
    return { res: json(code === '0A000' ? 503 : code === '22023' ? 400 : code === '42501' ? 401 : code === 'P0002' ? 404 : 500, { error: code === '0A000' ? 'not_configured' : code === '22023' ? 'weak_password' : code === '42501' ? 'disabled' : code === 'P0002' ? 'not_found' : 'failed' }) };
  }
  return { res: null };
}
async function setPassword(deps: Deps, who: Who, args: Json) {
  const r = await setOwn(deps, who.vendor, args.password); if (r.res) return r.res;
  const token = await tokenFor(deps, who.vendor, 'full'); if (!token) return json(503, { error: 'not_configured' });
  return json(200, { ok: true, token });
}
async function changePassword(deps: Deps, who: Who, args: Json) {
  if (typeof args.current !== 'string' || !args.current || args.current.length > 128) return json(400, { error: 'bad_request', field: 'current' });
  const { data: l } = await deps.db.from('vendor_logins').select('vendor_id, username').eq('vendor_id', who.vendor).maybeSingle();
  if (!isObj(l)) return json(404, { error: 'not_found' });
  const { data, error } = await deps.db.rpc('vendor_login_check', { p_user: String(l.username), p_password: args.current });
  if (error) return json(rpcCode(error) === '0A000' ? 503 : 500, { error: rpcCode(error) === '0A000' ? 'not_configured' : 'failed' });
  if (!isObj(data) || data.ok !== true) return json(401, { error: isObj(data) && typeof data.reason === 'string' ? data.reason : 'wrong' });
  return await setPassword(deps, who, args);
}

async function sendResetMail(deps: Deps, to: string, name: string, token: string): Promise<boolean> {
  const key = (deps.env.RESEND_API_KEY ?? '').trim(); if (!key) return false;
  const m = resetEmail(name, resetLink(deps.env.PORTAL_URL, token));
  try {
    const res = await (deps.fetch ?? fetch)('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: (deps.env.RESEND_FROM ?? '').trim() || 'alerts@ibtekr.club', to: [to], subject: m.subject, html: emailHtml(m.subject, m.body, 'فريق إبتكر كلوب') }), signal: AbortSignal.timeout(15_000) });
    return res.ok;
  } catch { return false; }
}
async function resetRequest(deps: Deps, args: Json) {
  const user = typeof args.user === 'string' ? args.user.trim().toLowerCase() : '';
  if (!user || user.length > 160) return json(400, { error: 'bad_request', field: 'user' });
  const mode = (deps.env.RESEND_API_KEY ?? '').trim() ? 'email' : 'team';
  const { data, error } = await deps.db.rpc('vendor_login_reset_create', { p_user: user });
  if (error) return json(500, { error: 'failed' });
  // the same answer whether or not the login exists; the mail goes out only when it does and Resend is set
  if (isObj(data) && typeof data.token === 'string' && typeof data.email === 'string' && mode === 'email') {
    const p = sendResetMail(deps, data.email, String(data.name ?? ''), data.token).catch(() => false);
    const rt = (globalThis as { EdgeRuntime?: { waitUntil?: (p: Promise<unknown>) => void } }).EdgeRuntime;
    if (rt && typeof rt.waitUntil === 'function') rt.waitUntil(p); else await p;
  }
  return json(200, { ok: true, mode });
}
async function reset(deps: Deps, args: Json) {
  if (!resetTokenOk(args.token)) return json(404, { error: 'reset_invalid' });
  const issues = passwordIssues(args.password); if (issues.length) return json(400, { error: 'weak_password', issues });
  const { data, error } = await deps.db.rpc('vendor_login_reset_use', { p_token: args.token, p_password: args.password });
  if (error) { const code = rpcCode(error); return json(code === 'P0002' ? 404 : code === '0A000' ? 503 : code === '22023' ? 400 : code === '42501' ? 401 : 500, { error: code === 'P0002' ? 'reset_invalid' : code === '0A000' ? 'not_configured' : code === '22023' ? 'weak_password' : code === '42501' ? 'disabled' : 'failed' }); }
  const vendor = String(data ?? '').toLowerCase(); if (!UUID.test(vendor)) return json(500, { error: 'failed' });
  const token = await tokenFor(deps, vendor, 'full'); if (!token) return json(503, { error: 'not_configured' });
  return json(200, { ok: true, token, name: await vendorName(deps, vendor) });
}

async function me(deps: Deps, who: Who) {
  const [{ data: v }, { data: l }, { data: b }, { data: own }, { data: store }] = await Promise.all([
    deps.db.from('vendors').select('id, name, phone, email, status, lead_days, exec_pieces_max, joined_at').eq('id', who.vendor).maybeSingle(),
    deps.db.from('vendor_logins').select('vendor_id, username, email, must_change, own_password, last_login_at').eq('vendor_id', who.vendor).maybeSingle(),
    deps.db.from('vendor_bank').select('vendor_id, method, holder, bank_name, iban, account_number, wallet').eq('vendor_id', who.vendor).maybeSingle(),
    deps.db.from('brand_owners').select('brand_id, vendor_id, since').eq('vendor_id', who.vendor),
    deps.db.from('brands').select('id, name, store_vendor_id').eq('store_vendor_id', who.vendor),
  ]);
  if (!isObj(v)) return json(404, { error: 'not_found' });
  const ids = new Set<string>((Array.isArray(own) ? own : []).map((o: Json) => String(o.brand_id)));
  const named = new Map<string, string>();
  for (const b2 of Array.isArray(store) ? store : []) named.set(String(b2.id), String(b2.name ?? ''));
  const missing = [...ids].filter((id) => !named.has(id));
  if (missing.length) { const { data: more } = await deps.db.from('brands').select('id, name').in('id', missing); for (const b2 of Array.isArray(more) ? more : []) named.set(String(b2.id), String(b2.name ?? '')); }
  return json(200, { result: 'ok', v: { id: v.id, name: v.name ?? '', phone: v.phone ?? null, email: (isObj(l) ? l.email : null) ?? v.email ?? null, status: v.status ?? 'active', lead: v.lead_days ?? null, cap: v.exec_pieces_max ?? null, joined: v.joined_at ?? null },
    login: isObj(l) ? { username: l.username, ownPassword: l.own_password === true, mustChange: l.must_change === true, lastLoginAt: l.last_login_at ?? null } : null,
    brands: [...named.values()].filter(Boolean).map((name) => ({ name })), bank: maskedBank(b) });
}

async function orders(deps: Deps, who: Who) {
  const from = ordersFrom(deps.now()); const since = new Date(from + 'T00:00:00+03:00').toISOString(); // Cairo's midnight (its summer clock, the earlier of the two)
  const { data: subs } = await deps.db.from('sub_orders').select('id, order_id, vendor_id, woo_order_id, shop_no, woo_status').eq('vendor_id', who.vendor).order('id', { ascending: false }).limit(1000); // one read's most rows: his newest, never any 1000
  const { data: items } = await deps.db.from('order_items').select('id, order_id, sub_order_id, product_id, name, qty, total, status, expected_at, removed, comment, special, special_total, note_files').eq('vendor_id', who.vendor).order('id', { ascending: false }).limit(1000);
  const orderIds = [...new Set([...(Array.isArray(subs) ? subs : []), ...(Array.isArray(items) ? items : [])].map((r: Json) => r.order_id).filter((x) => x != null))];
  const ords: Json[] = [];
  for (let i = 0; i < orderIds.length; i += 100) {
    const { data } = await deps.db.from('orders').select('id, number, status, confirm, confirm_at, placed_at, deleted_at, customer_state').in('id', orderIds.slice(i, i + 100)).gte('placed_at', since);
    for (const o of Array.isArray(data) ? data : []) ords.push(o);
  }
  // phase 13 decision 52: the making days — the products' own over the maker's «مدة التجهيز»
  const pids = [...new Set((Array.isArray(items) ? items : []).map((it: Json) => it.product_id).filter((x) => x != null))];
  const leads = new Map<string, number>();
  for (let i = 0; i < pids.length; i += 200) { const { data } = await deps.db.from('product_lead_days').select('product_id, days').in('product_id', pids.slice(i, i + 200)); for (const x of Array.isArray(data) ? data : []) leads.set(String(x.product_id), Number(x.days)); }
  const { data: me } = await deps.db.from('vendors').select('lead_days').eq('id', who.vendor).maybeSingle();
  const { data: mkRow } = await deps.db.from('settings').select('data').eq('section', 'makers').maybeSingle(); // owner batch 2 decision 17: the delay rules
  const rows = makerLines({ items: Array.isArray(items) ? items : [], orders: ords.filter((o: Json) => !o.deleted_at), subs: Array.isArray(subs) ? subs : [], now: deps.now(), leads, makerLead: me ? me.lead_days : null, rules: (mkRow as Json | null)?.data?.delay ?? null });
  // decision 10: the governorate only (its name from woo_states) — the line never carries the customer's name, phone or address
  const codes = [...new Set(ords.map((o: Json) => o.customer_state).filter(Boolean).map(String))];
  const { data: sts } = codes.length ? await deps.db.from('woo_states').select('code, name').in('code', codes) : { data: [] };
  const stName = new Map((Array.isArray(sts) ? sts : []).map((x: Json) => [String(x.code), String(x.name)]));
  const govOf = new Map(ords.map((o: Json) => [String(o.number ?? o.id), o.customer_state ? stName.get(String(o.customer_state)) ?? null : null]));
  for (const r of rows) (r as Json).gov = govOf.get(String(r.order)) ?? null;
  await signFiles(deps, rows);
  await signPhotos(deps, who, rows);
  return json(200, { result: 'ok', rows, since: from });
}

// 0245: the pictures of a special request and of the note — signed for an hour from the private bucket «order-files»; the maker gets
// the links only (never a path), and a picture that does not sign is left out
// SF-020: the customer's photos of each line — the maker's own lines only (the SQL says so with the token's vendor),
// signed for an hour and as a download, from the private bucket «shop-uploads». A photo that does not sign is left out.
async function signPhotos(deps: Deps, who: Who, rows: Json[]) {
  const st = (deps.db as Json).storage;
  const lines = rows.map((r: Json) => Number(r.id)).filter((n) => Number.isSafeInteger(n));
  if (!lines.length || !st || typeof st.from !== 'function') return;
  const { data } = await deps.db.rpc('shop_photos_lines', { p_lines: lines, p_vendor: who.vendor });
  const photos = Array.isArray(data) ? data : [];
  if (!photos.length) return;
  const signed = new Map<string, string>();
  try {
    for (const photo of photos) {
      const { data: one } = await st.from('shop-uploads').createSignedUrl(String(photo.path), 3600,
        { download: String(photo.name || 'photo') });
      if (one && one.signedUrl) signed.set(String(photo.id), String(one.signedUrl));
    }
  } catch (_e) { /* none signed — the lines go without photos */ }
  for (const r of rows) {
    const mine = photos.filter((p: Json) => Number(p.line) === Number(r.id))
      .map((p: Json) => ({ id: String(p.id), url: signed.get(String(p.id)) })).filter((p: Json) => p.url);
    if (mine.length) r.photos = mine;
  }
}

async function signFiles(deps: Deps, rows: Json[]) {
  const paths = [...new Set(rows.flatMap((r: Json) => [...(r.specialFiles ?? []), ...(r.noteFiles ?? [])]))] as string[];
  const urls = new Map<string, string>();
  const st = (deps.db as Json).storage;
  if (paths.length && st && typeof st.from === 'function') {
    try {
      const { data } = await st.from('order-files').createSignedUrls(paths, 3600);
      for (const x of Array.isArray(data) ? data : []) if (x && x.path && x.signedUrl && !x.error) urls.set(String(x.path), String(x.signedUrl));
    } catch (_e) { /* none signed — the rows go without pictures */ }
  }
  for (const r of rows) {
    r.specialPics = (r.specialFiles ?? []).map((p: string) => urls.get(p)).filter(Boolean);
    r.notePics = (r.noteFiles ?? []).map((p: string) => urls.get(p)).filter(Boolean);
    delete r.specialFiles; delete r.noteFiles;
  }
}

async function account(deps: Deps, who: Who) {
  const [{ data: bal }, { data: moves }, { data: wds }, { data: sets }] = await Promise.all([
    deps.db.from('dokan_balances').select('vendor_id, balance, synced_at').eq('vendor_id', who.vendor).maybeSingle(),
    deps.db.from('acc_vendor_moves').select('id, direction, kind, kind_name, amount, on_date, voided_at, settled_by').eq('vendor_id', who.vendor).is('voided_at', null),
    deps.db.from('dokan_withdrawals').select('id, amount, status, method, requested_at').eq('vendor_id', who.vendor).order('requested_at', { ascending: false }).limit(3),
    // 0078: the settlements — the latest one's carry, and what each approved request transferred (the request less the moves it covered)
    deps.db.from('acc_vendor_settlements').select('id, withdraw_id, cash, carry_out').eq('vendor_id', who.vendor).order('id', { ascending: false }).limit(50),
  ]);
  const st = Array.isArray(sets) ? sets : [];
  const ledger = makerLedger({ balance: isObj(bal) ? bal.balance : null, moves: Array.isArray(moves) ? moves : [], carry: st.length ? st[0].carry_out : 0 });
  const cashOf = new Map(st.map((x: Json) => [Number(x.withdraw_id), Number(x.cash)]));
  return json(200, { result: 'ok', ledger, synced_at: isObj(bal) ? bal.synced_at ?? null : null, dokan: isObj(bal),
    withdrawals: (Array.isArray(wds) ? wds : []).map((w: Json) => ({ id: w.id, amount: Number(w.amount) || 0, status: String(w.status ?? ''), method: w.method ?? null, at: w.requested_at ?? null,
      cash: cashOf.has(Number(w.id)) && Number.isFinite(cashOf.get(Number(w.id))) ? cashOf.get(Number(w.id)) : null })) });
}

const OPEN_TICKET = ['open', 'in_progress', 'waiting'];
async function bankRequest(deps: Deps, who: Who, args: Json) {
  const name = await vendorName(deps, who.vendor); if (!name) return json(404, { error: 'not_found' });
  const { data: open } = await deps.db.from('tickets').select('id, status, created_by_role').eq('vendor_id', who.vendor).eq('created_by_role', PORTAL_ACTOR.role).in('status', OPEN_TICKET);
  const live = (Array.isArray(open) ? open : []).find((t: Json) => OPEN_TICKET.includes(String(t.status)));
  if (live) return json(200, { ok: true, id: Number(live.id), existing: true });
  const note = bankNote(args.note);
  const description = ('المبتكر «' + name + '» طلب من بوابة المبتكر تعديل / تسجيل حسابه البنكي. الحسابات تتواصل معاه وتتأكد من البيانات قبل أي تغيير.' + (note ? '\n\nملاحظته: ' + note : '')).slice(0, 5000);
  const row = { type: 'vendor', title: ('طلب تعديل الحساب البنكي — ' + name).slice(0, 80), description, priority: 'normal', assignee_role: 'الحسابات', vendor_id: who.vendor, vendor: name.slice(0, 80),
    created_by: null, created_by_name: PORTAL_ACTOR.name, created_by_role: PORTAL_ACTOR.role, status: 'open', created_at: deps.now(), last_update: deps.now() };
  const { data, error } = await deps.db.from('tickets').insert(row).select('id').single();
  if (error || !isObj(data)) return json(500, { error: 'failed' });
  await deps.db.from('ticket_events').insert([
    { ticket_id: data.id, kind: 'event', actor: null, actor_name: PORTAL_ACTOR.name, actor_role: PORTAL_ACTOR.role, text: PORTAL_ACTOR.name + ' فتحت الطلب وعيّنته لدور «الحسابات»', at: deps.now() },
    { ticket_id: data.id, kind: 'message', actor: null, actor_name: PORTAL_ACTOR.name, actor_role: PORTAL_ACTOR.role, text: description, at: deps.now() },
  ]);
  try { await deps.db.from('activity_log').insert({ at: deps.now(), actor: null, action: 'portal.bank_request', entity: 'vendor', entity_id: who.vendor, new_value: String(data.id) }); } catch { /* never blocks */ }
  return json(200, { ok: true, id: Number(data.id) });
}

// ---------------------------------------------------------------- the portal v2 (0287 — docs/superpowers/plans/2026-12-23-maker-portal-v2.md)
// Every change a maker makes is a request (Safwat 22 Dec) that «متابعة المبتكرين» decides in the system (portal_request_decide); this
// function only writes the maker's own rows, checked against his own data (requestInput) — never anything on the site or on Dokan.
const PROD_COLS = 'id, sku, name, image_url, vendor_id, price, status, lang, category_ids, total_sales, permalink';
async function ownProducts(deps: Deps, vendor: string): Promise<Json[]> {
  const out: Json[] = [];
  for (let from = 0; from < 5000; from += 1000) {
    const { data } = await deps.db.from('products').select(PROD_COLS).eq('vendor_id', vendor).order('id', { ascending: false }).range(from, from + 999);
    const rows = Array.isArray(data) ? data : []; out.push(...rows); if (rows.length < 1000) break;
  }
  return out;
}
// decision 9: «سعر المبتكر» of his products — computed here with the rates (the page never sees one); id → price | null
async function makerPrices(deps: Deps, vendor: string, rows: Json[]): Promise<Map<number, number | null>> {
  const today = cairoDay(deps.now()); const ids = rows.map((r) => Number(r.id));
  const [{ data: vr }, { data: cr }] = await Promise.all([
    deps.db.from('vendor_rates').select('rate, flat, commission_type, since').eq('vendor_id', vendor).lte('since', today).order('since', { ascending: false }).limit(1),
    deps.db.from('vendor_category_rates').select('woo_category_id, rate, flat, since').eq('vendor_id', vendor).lte('since', today).order('since', { ascending: false }),
  ]);
  const own = new Map<number, Json>();
  for (let i = 0; i < ids.length; i += 200) { const { data } = await deps.db.from('product_commissions').select('product_id, rate, type, fee').in('product_id', ids.slice(i, i + 200)); for (const x of Array.isArray(data) ? data : []) own.set(Number(x.product_id), x); }
  const catRates = new Map<number, Json>(); for (const x of Array.isArray(cr) ? cr : []) if (!catRates.has(Number(x.woo_category_id))) catRates.set(Number(x.woo_category_id), x); // the latest per category
  const catIds = [...new Set(rows.flatMap((r) => (Array.isArray(r.category_ids) ? r.category_ids : [])).map(Number))];
  const parentOf = new Map<number, number | null>(); let todo = catIds;
  for (let k = 0; k < 6 && todo.length; k++) {
    const { data } = await deps.db.from('woo_categories').select('id, parent_id').in('id', todo.slice(0, 500));
    const next: number[] = [];
    for (const c of Array.isArray(data) ? data : []) { const p = c.parent_id ? Number(c.parent_id) : null; parentOf.set(Number(c.id), p); if (p && !parentOf.has(p)) next.push(p); }
    todo = next;
  }
  const v = Array.isArray(vr) && vr.length ? { rate: vr[0].rate, flat: vr[0].flat, type: vr[0].commission_type } : null;
  return new Map(rows.map((r) => [Number(r.id), makerPriceOf(r.price, r.category_ids, { own: own.get(Number(r.id)) ?? null, vendor: v, catRates, parentOf })]));
}
async function readyOf(deps: Deps, skus: string[]): Promise<Map<string, number>> {
  const m = new Map<string, number>();
  for (let i = 0; i < skus.length; i += 200) {
    const { data } = await deps.db.from('product_stock').select('sku, maker_ready').in('sku', skus.slice(i, i + 200));
    for (const r of Array.isArray(data) ? data : []) if (r.maker_ready != null) m.set(String(r.sku), Number(r.maker_ready));
  }
  return m;
}
async function products(deps: Deps, who: Who) {
  const rows = await ownProducts(deps, who.vendor);
  const skus = [...new Set(rows.map((r) => r.sku).filter(Boolean).map(String))];
  const ids = [...new Set(rows.flatMap((r) => (Array.isArray(r.category_ids) ? r.category_ids : [])).map(Number))];
  const cats = new Map<number, Json>();
  for (let i = 0; i < ids.length; i += 200) { const { data } = await deps.db.from('woo_categories').select('id, name, parent_id').in('id', ids.slice(i, i + 200)); for (const c of Array.isArray(data) ? data : []) cats.set(Number(c.id), { name: c.name, parent: c.parent_id ? Number(c.parent_id) : null }); }
  const parents = [...new Set([...cats.values()].map((c) => c.parent).filter((x) => x && !cats.has(x)))];
  if (parents.length) { const { data } = await deps.db.from('woo_categories').select('id, name, parent_id').in('id', parents); for (const c of Array.isArray(data) ? data : []) cats.set(Number(c.id), { name: c.name, parent: c.parent_id ? Number(c.parent_id) : null }); }
  const mp = await makerPrices(deps, who.vendor, rows.filter((r) => r.lang !== 'ar'));
  return json(200, { result: 'ok', products: productsView(rows, await readyOf(deps, skus), cats).map((p) => ({ ...p, mp: mp.get(p.id) ?? null })) });
}
async function requests(deps: Deps, who: Who) {
  const { data, error } = await deps.db.from('portal_requests').select('id, kind, details, summary, status, reply, created_at, decided_at')
    .eq('vendor_id', who.vendor).order('created_at', { ascending: false }).limit(100);
  if (error) return json(503, { error: 'not_ready' }); // before 0287 on the database
  return json(200, { result: 'ok', requests: (Array.isArray(data) ? data : []).map(requestView) });
}
async function requestCtx(deps: Deps, who: Who, kind: string, pics: number): Promise<Json | null> {
  const ctx: Json = { pics };
  if (kind === 'price' || kind === 'stock' || kind === 'delivery') {
    const raw = await ownProducts(deps, who.vendor); const rows = productsView(raw, null);
    const mp = kind === 'price' ? await makerPrices(deps, who.vendor, raw.filter((r) => r.lang !== 'ar')) : null;
    const ready = kind === 'stock' ? await readyOf(deps, rows.map((r) => r.sku).filter((x): x is string => !!x)) : null;
    ctx.products = new Map(rows.map((r) => [r.id, { name: r.name, price: mp ? mp.get(r.id) ?? null : r.price, stock: ready && r.sku && ready.has(r.sku) ? ready.get(r.sku) : null }]));
  }
  if (kind === 'lead' || kind === 'capacity') {
    const { data: v } = await deps.db.from('vendors').select('id, lead_days, exec_pieces_max').eq('id', who.vendor).maybeSingle();
    ctx.lead = isObj(v) ? v.lead_days ?? null : null; ctx.cap = isObj(v) ? v.exec_pieces_max ?? null : null;
  }
  if (kind === 'withdraw') {
    const got = await Promise.all([
      deps.db.from('dokan_balances').select('vendor_id, balance').eq('vendor_id', who.vendor).maybeSingle(),
      deps.db.from('acc_vendor_moves').select('id, direction, kind, kind_name, amount, voided_at, settled_by').eq('vendor_id', who.vendor).is('voided_at', null),
      deps.db.from('acc_vendor_settlements').select('id, carry_out').eq('vendor_id', who.vendor).order('id', { ascending: false }).limit(1),
      deps.db.from('portal_requests').select('id').eq('vendor_id', who.vendor).eq('kind', 'withdraw').eq('status', 'pending').limit(1),
      deps.db.from('dokan_withdrawals').select('id, status').eq('vendor_id', who.vendor).eq('status', 'pending').limit(1),
    ]);
    if (got.some((r: Json) => r.error)) return null; // money: a read that failed never lets a request through (security review)
    const [{ data: bal }, { data: moves }, { data: sets }, { data: open }, { data: wd }] = got;
    const st = Array.isArray(sets) ? sets : [];
    ctx.available = makerLedger({ balance: isObj(bal) ? bal.balance : null, moves: Array.isArray(moves) ? moves : [], carry: st.length ? st[0].carry_out : 0 }).net;
    ctx.pendingWithdraw = (Array.isArray(open) && open.length > 0) || (Array.isArray(wd) && wd.length > 0); // one at a time, here or on Dokan
  }
  return ctx;
}
async function requestCreate(deps: Deps, who: Who, args: Json) {
  const kind = String(args.kind ?? ''); if (!REQ_KINDS.includes(kind)) return json(400, { error: 'bad_request', field: 'kind' });
  // «إضافة منتجات جديدة»: the pictures come as data: URLs; the bytes say what they are, and each goes to the private bucket «portal-files»
  const rawPics = kind === 'newprod' && Array.isArray(args.pics) ? args.pics : [];
  if (rawPics.length > 40) return json(400, { error: 'bad_request', field: 'pics' });
  const pics = rawPics.map(picOf);
  if (pics.some((p) => !p)) return json(400, { error: 'bad_request', field: 'pics' });
  const { data: busy, error: busyErr } = await deps.db.from('portal_requests').select('id').eq('vendor_id', who.vendor).eq('status', 'pending');
  if (busyErr) return json(503, { error: 'try_again' });
  if (Array.isArray(busy) && busy.length >= 30) return json(429, { error: 'too_many' }); // 30 open requests at most
  const ctx = await requestCtx(deps, who, kind, pics.length);
  if (!ctx) return json(503, { error: 'try_again' });
  const input = requestInput(kind, isObj(args.input) ? args.input : {}, ctx);
  if ('error' in input) return json(400, input);
  const nt = kind === 'bank' || kind === 'other' ? { note: null } : requestNote(isObj(args.input) ? args.input.note : null); // bank / other: the text is the request
  if ('error' in nt) return json(400, nt);
  const details: Json = { ...input.details, ...(nt.note ? { note: nt.note } : {}) };
  if (pics.length) {
    const st = (deps.db as Json).storage; const stamp = Date.parse(deps.now()); const paths: string[] = [];
    for (let i = 0; i < pics.length; i++) {
      const p = pics[i]!; const path = who.vendor + '/' + stamp + '-' + i + '.' + p.ext;
      const { error } = await st.from('portal-files').upload(path, p.bytes, { contentType: p.type, upsert: false });
      if (error) return json(500, { error: 'upload' });
      paths.push(path);
    }
    details.pics = paths;
  }
  const sending = kind === 'withdraw' && deps.env.WOO_PUSH_ENABLED?.trim() === '1'; // in flight from the insert on: no cancel while Dokan may make it
  const { data, error } = await deps.db.from('portal_requests').insert({ vendor_id: who.vendor, kind, details, summary: input.summary, status: 'pending', created_at: deps.now(), ...(sending ? { reply: PORTAL_WITHDRAW_SENDING } : {}) }).select('id, kind, details, summary, status, reply, created_at, decided_at').single();
  if (rpcCode(error) === '23505') return json(400, { error: 'pending', field: 'amount' }); // 0287: one pending withdrawal, even two calls at once
  if (error || !isObj(data)) return json(rpcCode(error) === '42P01' ? 503 : 500, { error: rpcCode(error) === '42P01' ? 'not_ready' : 'failed' });
  try { await deps.db.from('activity_log').insert({ at: deps.now(), actor: null, action: 'portal.req.create', entity: 'portal_requests', entity_id: String(data.id), new_value: { kind } }); } catch { /* never blocks */ }
  const made = sending ? await withdrawOnDokan(deps, who, data) : null;
  return json(200, { ok: true, request: requestView(made ?? data) });
}

// Safwat 29 Dec («لما مبتكر يعمل طلب سحب من لوحة المبتكرين … يبقي يظهر طلب سحب في الحسابات عندي حسابات المبتكرين»): the maker's
// withdrawal request is made on Dokan at once, pending — «حسابات المبتكرين» shows it with «موافقة» / «رفض» like any request, and the
// portal shows its state from Dokan. The portal request is closed «done» with the Dokan request's number. Anything that stops it (the
// push off, no store, no bank, Dokan refusing or not answering) leaves the portal request pending for the team, as before.
export const PORTAL_WITHDRAW_NOTE = 'طلب سحب من بوابة المبتكر';
export const PORTAL_WITHDRAW_SENDING = 'بيتبعت لـ «حسابات المبتكرين»…';
export const PORTAL_WITHDRAW_UNSURE = 'اتبعت لـ Dokan ومااتأكدش — راجع «حسابات المبتكرين» قبل أي طلب سحب تاني';
export const PORTAL_WITHDRAW_REPLY = 'اتعمل طلب سحب في «حسابات المبتكرين» — مستني موافقة الحسابات';
async function withdrawOnDokan(deps: Deps, who: Who, req: Json): Promise<Json | null> {
  const entry = { kind: 'push', direction: 'out', entity: 'dokan_withdrawals', entity_id: 'portal:' + String(req.id), action: 'withdraw_create' }; // woo_sync_log.kind: webhook | sync | push | manual | cron
  try {
    // a definite «not made on Dokan»: the marker goes, the request stays pending for the team as before
    const clear = async (detail: Json) => {
      await logSync(deps.db, { ...entry, result: 'skipped', detail });
      const { data: back } = await deps.db.from('portal_requests').update({ reply: null }).eq('id', req.id).eq('status', 'pending').select('id, kind, details, summary, status, reply, created_at, decided_at');
      return Array.isArray(back) && back.length ? back[0] : null;
    };
    const { data: v } = await deps.db.from('vendors').select('id, woo_vendor_id').eq('id', who.vendor).maybeSingle();
    const store = isObj(v) ? wooId(v.woo_vendor_id) : null;
    if (store === null) return await clear({ reason: 'no_store' });
    const amount = Number(isObj(req.details) ? req.details.amount : NaN);
    if (!(amount > 0)) return await clear({ reason: 'no_amount' });
    const r = await dokanWithdraw({ db: deps.db, woo: wooApi(deps.env, deps.fetch ?? fetch), vendorId: who.vendor, store, amount, note: PORTAL_WITHDRAW_NOTE, now: deps.now() });
    if (!r.ok) return await clear({ reason: r.reason, ...(r.code ? { code: r.code } : {}), ...(r.hint ? { hint: r.hint } : {}) });
    const details = { ...(isObj(req.details) ? req.details : {}), wd: r.row.id };
    const { data: done } = await deps.db.from('portal_requests').update({ status: 'done', reply: PORTAL_WITHDRAW_REPLY, decided_at: deps.now(), details })
      .eq('id', req.id).eq('status', 'pending').select('id, kind, details, summary, status, reply, created_at, decided_at');
    if (!Array.isArray(done) || !done.length) {
      // the maker cancelled it while Dokan answered: the Dokan request stands (the accounts page rejects it) — its number is kept on the row
      await deps.db.from('portal_requests').update({ details }).eq('id', req.id);
      await logSync(deps.db, { ...entry, entity_id: String(r.row.id), result: 'conflict', detail: { request: req.id, reason: 'cancelled_meanwhile' } });
      return null;
    }
    await logSync(deps.db, { ...entry, entity_id: String(r.row.id), result: 'ok', detail: { request: req.id, amount: r.row.amount, status: r.row.status } });
    return done[0];
  } catch (e) {
    console.error('portal withdraw: ' + errText(e));
    try { await logSync(deps.db, { ...entry, result: 'error', detail: { error: (e as { status?: number })?.status ? 'woo ' + (e as { status?: number }).status : 'error' } }); } catch { /* never blocks */ }
    // an unknown outcome (Dokan did not answer, or the mirror failed): the request may stand on Dokan — the row says so to the team
    try { await deps.db.from('portal_requests').update({ reply: PORTAL_WITHDRAW_UNSURE }).eq('id', req.id); } catch { /* never blocks */ }
    return null;
  }
}
async function requestCancel(deps: Deps, who: Who, args: Json) {
  const id = Number(args.id); if (!Number.isInteger(id) || id <= 0) return json(400, { error: 'bad_request', field: 'id' });
  // a withdrawal whose Dokan request may stand (Dokan did not answer) is the team's to settle: cancelling it would let a second one through
  // (the marker is set at the insert and only a definite outcome clears it, so a read before the update cannot miss a request in flight)
  const { data: cur, error: curErr } = await deps.db.from('portal_requests').select('id, reply').eq('id', id).eq('vendor_id', who.vendor).maybeSingle();
  if (curErr) return json(503, { error: 'try_again' });
  if (isObj(cur) && (cur.reply === PORTAL_WITHDRAW_UNSURE || cur.reply === PORTAL_WITHDRAW_SENDING)) return json(409, { error: 'checking' });
  // his own and still pending, in one conditional update (a decision in the same second wins)
  const { data, error } = await deps.db.from('portal_requests').update({ status: 'cancelled', cancelled_at: deps.now() })
    .eq('id', id).eq('vendor_id', who.vendor).eq('status', 'pending').select('id');
  if (error) return json(500, { error: 'failed' });
  if (!Array.isArray(data) || !data.length) return json(409, { error: 'not_pending' });
  try { await deps.db.from('activity_log').insert({ at: deps.now(), actor: null, action: 'portal.req.cancel', entity: 'portal_requests', entity_id: String(id), new_value: null }); } catch { /* never blocks */ }
  return json(200, { ok: true });
}

// decision 8: the statement — Dokan's rows for the maker (read through the site's keys, never stored) + our moves on him; at most 400 days
const ISO = /^\d{4}-\d{2}-\d{2}$/;
async function ledger(deps: Deps, who: Who, args: Json) {
  const from = typeof args.from === 'string' && ISO.test(args.from) ? args.from : null; const to = typeof args.to === 'string' && ISO.test(args.to) ? args.to : null;
  const days = from && to ? (Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / 86400000 : NaN;
  if (!(days >= 0 && days <= 400)) return json(400, { error: 'bad_request', field: 'from' });
  const [{ data: v }, { data: moves, error: mErr }, { data: sets, error: sErr }] = await Promise.all([
    deps.db.from('vendors').select('id, woo_vendor_id').eq('id', who.vendor).maybeSingle(),
    deps.db.from('acc_vendor_moves').select('id, direction, kind, kind_name, amount, on_date, order_id, voided_at, settled_at').eq('vendor_id', who.vendor).is('voided_at', null).lte('on_date', to),
    deps.db.from('acc_vendor_settlements').select('withdraw_id, cash').eq('vendor_id', who.vendor),
  ]);
  if (mErr || sErr) return json(503, { error: 'try_again' });
  let statement: Json[] = []; let done = true; let dokan = 'ok';
  try {
    const st = await readStatement({ db: deps.db, woo: wooApi(deps.env, deps.fetch ?? fetch), store: isObj(v) ? wooId(v.woo_vendor_id) : null, vendorId: who.vendor, from, to });
    if (st) { statement = st.rows; done = st.done; } else dokan = 'no_store';
  } catch (e) { console.error('portal ledger: ' + errText(e)); dokan = 'down'; } // the moves still show; the page says Dokan did not answer
  const subs = [...new Set(statement.filter((r) => r.type === 'dokan_orders' && r.ref != null).map((r) => Number(r.ref)))];
  const orderOf = new Map<number, string>();
  for (let i = 0; i < subs.length; i += 200) {
    const { data: so } = await deps.db.from('sub_orders').select('woo_order_id, shop_no, order_id').eq('vendor_id', who.vendor).in('woo_order_id', subs.slice(i, i + 200));
    const ids = [...new Set((Array.isArray(so) ? so : []).map((x: Json) => x.order_id))];
    const { data: os } = ids.length ? await deps.db.from('orders').select('id, number').in('id', ids) : { data: [] };
    const num = new Map((Array.isArray(os) ? os : []).map((o: Json) => [String(o.id), String(o.number ?? o.id)]));
    for (const x of Array.isArray(so) ? so : []) orderOf.set(Number(x.woo_order_id ?? x.shop_no), num.get(String(x.order_id)) ?? String(x.order_id));
  }
  for (const r of statement) if (r.type === 'dokan_orders' && r.ref != null && !orderOf.has(Number(r.ref))) orderOf.set(Number(r.ref), String(r.ref)); // his own order on Dokan (no sub-order)
  const cashOf = new Map((Array.isArray(sets) ? sets : []).map((x: Json) => [Number(x.withdraw_id), Number(x.cash)]));
  const view = ledgerView({ statement, moves: Array.isArray(moves) ? moves : [], cashOf, orderOf, from: from as string, to: to as string });
  return json(200, { result: 'ok', from, to, dokan, complete: done, opening: view.opening, rows: view.rows });
}

// decision 11: the maker's own line, «قيد التنفيذ» ↔ «جاهز للشحن» — straight, not a request (Safwat). His line only, the order alive and
// not in the archive, the sub-order open; one conditional write on the status he saw (a team change in the same second wins).
// P8: «اتطبع» — the maker says he printed it. Only his own line's design, only when it is approved with the deposit in, only with the
// print file of the reviewed version on the row, and never on a closed order. The status is the design's own (approved → printed), and
// the trigger of 0344 gives the change its time.
// the order as the design's rules read it: its money too, and the settings' «الملف يوصل للمبتكر بعد»
const ORDER_DSN = 'id, number, status, confirm, payment_method, raw->>date_paid_gmt, deleted_at, archived_at';
// (0349) the order runs by the rule of the day it came in; `d` is its design, and the settings answer for one that has none
async function dsnCfg(deps: Deps): Promise<{ after: (d?: Json | null) => string; seconds: number }> {
  const { data } = await deps.db.rpc('design_cfg'), min = Number(isObj(data) ? data.file_min : NaN);
  return { after: (d) => { const v = String((isObj(d?.rule) && d.rule.after) || (isObj(data) && data.after) || ''); return ['paid', 'confirmed'].includes(v) ? v : 'deposit'; }, seconds: (Number.isFinite(min) && min >= 5 && min <= 1440 ? min : 60) * 60 };
}
async function designPrinted(deps: Deps, who: Who, args: Json) {
  const id = String(args.id ?? '');
  if (!UUID.test(id)) return json(400, { error: 'bad_request', field: 'id' });
  const { data: d } = await deps.db.from('designs').select('id, no, status, order_item_id, print_path, rule').eq('id', id).maybeSingle();
  if (!isObj(d) || d.order_item_id == null) return json(404, { error: 'not_found' });
  const { data: it } = await deps.db.from('order_items').select('id, order_id, vendor_id, removed, dropped_at').eq('id', d.order_item_id).eq('vendor_id', who.vendor).maybeSingle();
  if (!isObj(it) || it.removed || it.dropped_at) return json(404, { error: 'not_found' });
  const { data: o } = await deps.db.from('orders').select(ORDER_DSN).eq('id', it.order_id).maybeSingle();
  if (!isObj(o) || o.deleted_at || o.archived_at || DONE_STATUSES.includes(String(o.status ?? ''))) return json(409, { error: 'closed' });
  o.after = (await dsnCfg(deps)).after(d);
  // «رجّعه» (the owner, 28 Dec): a printed design goes back to «جاهز للطباعة» — the maker's own undo, so a wrong press is not a mug the
  // office thinks was printed. The same two things must hold as for printing it, and the row has to be printed in the first place.
  const undo = args.undo === true;
  if (undo ? !canUndo(d, o) : !canPrint(d, o)) return json(409, { error: 'not_ready', reason: !DESIGN_SEEN.includes(String(d.status ?? '')) ? 'design' : !designPaid(o) ? 'deposit' : 'file' });
  const to = undo ? 'approved' : 'printed';
  const { data: upd, error } = await deps.db.from('designs').update({ status: to, printed_at: undo ? null : deps.now() }).eq('id', id).eq('status', d.status).select('id');
  if (error) return json(500, { error: 'failed' });
  if (!Array.isArray(upd) || !upd.length) return json(409, { error: 'stale' });
  try { await deps.db.from('design_events').insert({ design_id: id, what: undo ? 'unprinted' : 'printed' }); } catch { /* «اللي حصل» never blocks */ }
  try { await deps.db.from('activity_log').insert({ at: deps.now(), actor: null, action: undo ? 'portal.design.print_undo' : 'portal.design.printed', entity: 'designs', entity_id: id, new_value: { from: d.status, to, order: o.number ?? null } }); } catch { /* never blocks */ }
  return json(200, { ok: true, id, status: to });
}

// P8: the maker's designs — his own lines' only, approved and the deposit in, of an order that still runs (makerDesigns holds the rule).
// The print file is signed for an hour from the private bucket «design-print», like the special request's pictures: the maker gets the
// link, never a path. The answer carries no customer field at all — the test reads the reply itself for the name and the phone.
async function designs(deps: Deps, who: Who) {
  const { data: items } = await deps.db.from('order_items').select('id, order_id, vendor_id, name, removed, dropped_at').eq('vendor_id', who.vendor).limit(2000);
  const mine = (Array.isArray(items) ? items : []).filter((it: Json) => !it.removed && !it.dropped_at);
  const ids = mine.map((it: Json) => it.id).filter((x: unknown) => x != null);
  const rows: Json[] = [];
  for (let i = 0; i < ids.length; i += 200) {
    const { data } = await deps.db.from('designs').select('id, no, status, order_item_id, doc_version, print_path, print_files, approved_at, rule').in('order_item_id', ids.slice(i, i + 200));
    for (const d of Array.isArray(data) ? data : []) rows.push(d);
  }
  const orderIds = [...new Set(mine.map((it: Json) => it.order_id).filter((x: unknown) => x != null))];
  const ords: Json[] = [];
  for (let i = 0; i < orderIds.length; i += 100) {
    const { data } = await deps.db.from('orders').select(ORDER_DSN).in('id', orderIds.slice(i, i + 100));
    for (const o of Array.isArray(data) ? data : []) ords.push(o);
  }
  const cfg = await dsnCfg(deps), lineOf = new Map(mine.map((it: Json) => [Number(it.id), Number(it.order_id)]));
  for (const o of ords) o.after = cfg.after(rows.find((d) => lineOf.get(Number(d.order_item_id)) === Number(o.id)));
  const out = makerDesigns({ designs: rows, items: mine, orders: ords });
  await signPrints(deps, out, cfg.seconds);
  return json(200, { result: 'ok', rows: out });
}

// the print file, an hour's link from the private bucket; a file that does not sign goes without a link rather than with a broken one
async function signPrints(deps: Deps, rows: Json[], seconds: number) {
  const paths = [...new Set(rows.flatMap((r: Json) => r.prints ?? []).filter((p: unknown) => typeof p === 'string' && p))] as string[];
  const urls = new Map<string, string>();
  const st = (deps.db as Json).storage;
  if (paths.length && st && typeof st.from === 'function') {
    try {
      const { data } = await st.from('design-print').createSignedUrls(paths, seconds);
      for (const x of Array.isArray(data) ? data : []) if (x && x.path && x.signedUrl && !x.error) urls.set(String(x.path), String(x.signedUrl));
    } catch (_e) { /* none signed — the rows go without the file */ }
  }
  for (const r of rows) {
    r.files = (r.prints ?? []).map((p: string) => ({ name: String(p).split('/').pop(), url: urls.get(p) })).filter((f: Json) => f.url);
    r.url = r.files[0]?.url ?? null; delete r.print; delete r.prints;
  }
}

// «نزّل الملف»: the maker opened a print file — once, for the review's «اللي حصل»
async function designGot(deps: Deps, who: Who, args: Json) {
  const id = String(args.id ?? '');
  if (!UUID.test(id)) return json(400, { error: 'bad_request', field: 'id' });
  const { data: d } = await deps.db.from('designs').select('id, status, order_item_id').eq('id', id).maybeSingle();
  const { data: it } = isObj(d) && d.order_item_id != null ? await deps.db.from('order_items').select('id').eq('id', d.order_item_id).eq('vendor_id', who.vendor).maybeSingle() : { data: null };
  if (!isObj(d) || !isObj(it)) return json(404, { error: 'not_found' });
  const { data: upd } = await deps.db.from('designs').update({ got_at: deps.now() }).eq('id', id).in('status', DESIGN_SEEN).is('got_at', null).select('id');
  if (Array.isArray(upd) && upd.length) await deps.db.from('design_events').insert({ design_id: id, what: 'got' });
  return json(200, { ok: true });
}

async function lineStatus(deps: Deps, who: Who, args: Json) {
  const id = Number(args.id); const to = String(args.status ?? '');
  if (!Number.isInteger(id) || id <= 0) return json(400, { error: 'bad_request', field: 'id' });
  const { data: it } = await deps.db.from('order_items').select('id, order_id, sub_order_id, vendor_id, status, removed, dropped_at').eq('id', id).eq('vendor_id', who.vendor).maybeSingle();
  if (!isObj(it) || it.removed || it.dropped_at) return json(404, { error: 'not_found' });
  const { data: o } = await deps.db.from('orders').select(ORDER_DSN).eq('id', it.order_id).maybeSingle();
  if (!isObj(o) || o.deleted_at || o.archived_at || DONE_STATUSES.includes(String(o.status ?? ''))) return json(409, { error: 'closed' });
  // a line nobody set yet starts only on a confirmed order (lineStatusOk — the pilot, Safwat 23 Dec)
  if (!lineStatusOk(it.status, to, isConfirmed(o.confirm))) return json(409, { error: 'not_allowed', status: it.status ?? null });
  // P8: «قيد التنفيذ» on a line that carries a design waits for the design to be approved and the deposit to be in — refused here, not
  // only hidden in the page, because a maker starting a line he cannot see is a mug made from the wrong file
  if (to === 'قيد التنفيذ') {
    const { data: dsn } = await deps.db.from('designs').select('id, status, rule').eq('order_item_id', id).maybeSingle();
    if (isObj(dsn)) o.after = (await dsnCfg(deps)).after(dsn);
    const why = startRefusal(isObj(dsn) ? dsn : null, o);
    if (why) return json(409, { error: 'design_wait', reason: why });
  }
  if (it.sub_order_id != null) {
    const { data: so } = await deps.db.from('sub_orders').select('id, woo_status').eq('id', it.sub_order_id).maybeSingle();
    if (isObj(so) && so.woo_status && !OPEN_SUB.includes(String(so.woo_status))) return json(409, { error: 'closed' });
  }
  const q0 = deps.db.from('order_items').update({ status: to }).eq('id', id).eq('vendor_id', who.vendor);
  const { data: upd, error } = await (it.status == null ? q0.is('status', null) : q0.eq('status', it.status)).select('id'); // a line with no status yet: null, not ''
  if (error) return json(500, { error: 'failed' });
  if (!Array.isArray(upd) || !upd.length) return json(409, { error: 'stale' });
  try { await deps.db.from('activity_log').insert({ at: deps.now(), actor: null, action: 'portal.line.status', entity: 'order_items', entity_id: String(id), new_value: { from: it.status, to } }); } catch { /* never blocks */ }
  return json(200, { ok: true, id, status: to });
}

export async function handler(req: Request, deps: Deps): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json(405, { error: 'method' });
  let args: Json;
  try { args = await req.json(); } catch { return json(400, { error: 'bad_json' }); }
  if (!isObj(args)) return json(400, { error: 'bad_json' });
  const action = String(args.action ?? '');
  if (!ACTIONS.includes(action)) return json(400, { error: 'unknown_action' });
  try {
    if (action === 'login') return await login(deps, args);
    if (action === 'reset_request') return await resetRequest(deps, args);
    if (action === 'reset') return await reset(deps, args);
    const who = await whoOf(req, deps);
    if (!who) return json(401, { error: 'unauthorized' });
    // set_password belongs to the first sign-in only (a «first» token); a signed-in maker changes it through change_password with the current one
    if (action === 'set_password') return who.scope === 'first' ? await setPassword(deps, who, args) : json(401, { error: 'use_change_password' });
    if (who.scope !== 'full') return json(401, { error: 'must_change' }); // the first sign-in: the password first, everything else after
    if (action === 'change_password') return await changePassword(deps, who, args);
    if (action === 'me') return await me(deps, who);
    if (action === 'orders') return await orders(deps, who);
    if (action === 'account') return await account(deps, who);
    if (action === 'products') return await products(deps, who);
    if (action === 'requests') return await requests(deps, who);
    if (action === 'request_create') return await requestCreate(deps, who, args);
    if (action === 'request_cancel') return await requestCancel(deps, who, args);
    if (action === 'ledger') return await ledger(deps, who, args);
    if (action === 'designs') return await designs(deps, who);
    if (action === 'design_got') return await designGot(deps, who, args);
    if (action === 'design_printed') return await designPrinted(deps, who, args);
    if (action === 'line_status') return await lineStatus(deps, who, args);
    return await bankRequest(deps, who, args);
  } catch (e) {
    console.error('portal ' + action + ': ' + errText(e));
    return json(500, { error: 'failed' });
  }
}

const NO_SESSION = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
let service: Db = null;
async function realDeps(): Promise<Deps> {
  const env = Deno.env.toObject();
  service ??= createClient(env.SUPABASE_URL ?? '', env.SUPABASE_SERVICE_ROLE_KEY ?? '', NO_SESSION);
  return await withVault({ env, db: service, now: () => new Date().toISOString() });
}

if (import.meta.main || 'EdgeRuntime' in globalThis) Deno.serve(async (req) => handler(req, await realDeps()));
