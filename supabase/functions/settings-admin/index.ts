// settings-admin: the admin's door of «الإعدادات › الربط بالمنصات» and the team's status (phase 11, decisions 9 / 10 / 12 / 19 of
// docs/superpowers/plans/2026-11-07-phase-11-settings.md). Deployed with verify_jwt false; it authenticates each request itself —
// the admin only (is_admin through the caller's own JWT). Every platform key lives in Vault (0056 app_secret_*), is written from
// here only, and leaves the server as its last 4 characters at most.
//   POST { action: 'status' } → every known link: the fields (a secret as its tail), ready, linked_at / linked_by, the last test;
//        plus the cards catalogue (which platforms the system uses).
//   POST { action: 'secret_set', name, fields } → merge over what is stored (a given value replaces, '' removes, omitted stays),
//        save to Vault, then the platform's probe when it has one → { link, test }.
//   POST { action: 'woo_set', fields, confirm? } → the site's keys (decision 2): the probe FIRST and it must pass; without confirm
//        true the answer is { result: 'tested', account } and nothing is saved; with it the keys are saved (and used by every
//        function from the next call — Vault wins over the Supabase secrets).
//   POST { action: 'secret_test', name } → the probe on what is stored. POST { action: 'secret_unlink', name } → removed.
//   POST { action: 'member_status', member_id, status, reason? } → member_status_set (the caller's JWT: the RPC's own guards) +
//        the Auth user banned / unbanned.
// activity_log: settings.integration.* with the name and the field names only; settings.member.* by the RPC. No value, no URL
// with a key, no token in any answer or log.
import { createClient } from 'npm:@supabase/supabase-js@2.118.0';
import { secretOf, secretSet, withVault } from '../_shared/secrets.js';
import { sendFix } from '../_shared/seo-apply.js';
import { isSystem, modeOf } from '../_shared/blog-mode.js';
import { CARDS, MG_LOW, SECRET_NAMES, fieldsOf, nameOk, parseSecret, probeCode, probesOf, secretPublic } from '../_shared/settings-link.js';
import { tokenOf } from '../_shared/gsc.js';
import { amazonToken, jumiaToken, noonLogin, etsyRefresh, etsyPkce, etsyChallenge, etsyAuthorizeUrl, etsyExchange } from '../_shared/tp-auth.js';
import { McpError, mcpClient, type McpClient } from '../_shared/mcp-client.ts';
import { PLATFORMS as AD_PLATFORMS, LINK_FIELDS as AD_FIELDS, linkReady as adReady } from '../_shared/mkt-ads-link.js';

// deno-lint-ignore no-explicit-any
type Db = any;
// deno-lint-ignore no-explicit-any
type Json = Record<string, any>;
export type Deps = {
  env: Record<string, string | undefined>; db: Db; fetch: typeof fetch; now: () => string;
  userDb?: (jwt: string) => Db; userId?: (jwt: string) => Promise<string | null>;
  auth?: { ban: (id: string, on: boolean) => Promise<string | null> }; // null = ok
  mcp?: (url: string, token: string | null) => McpClient; // decision 4: an MCP server's probe = initialize + tools/list
};

const ACTIONS = ['status', 'secret_set', 'woo_set', 'secret_test', 'secret_unlink', 'member_status', 'map', 'proposal_apply', 'etsy_start', 'etsy_callback'];
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const isObj = (v: unknown): v is Json => v !== null && typeof v === 'object' && !Array.isArray(v);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PROBE_MS = 15_000;
const errText = (e: unknown) => String((e as Error)?.message ?? 'error').replace(/[^\w: .-]/g, '').slice(0, 200);

async function adminOf(req: Request, deps: Deps): Promise<{ id: string; jwt: string } | null> {
  const jwt = /^Bearer\s+(\S+)$/i.exec(req.headers.get('authorization') ?? '')?.[1];
  if (!jwt || !deps.userDb || !deps.userId) return null;
  const { data, error } = await deps.userDb(jwt).rpc('is_admin');
  if (error || data !== true) return null;
  const id = await deps.userId(jwt);
  return id ? { id, jwt } : null;
}
// 0111 (the owner 16 Nov — the direct manager edits his team too): member_status runs on the caller's own JWT and the RPC decides
// (the admin, or the member's direct manager — member_can_edit); every other action stays the admin's
async function memberOf(req: Request, deps: Deps): Promise<{ id: string; jwt: string } | null> {
  const jwt = /^Bearer\s+(\S+)$/i.exec(req.headers.get('authorization') ?? '')?.[1];
  if (!jwt || !deps.userId) return null;
  const id = await deps.userId(jwt);
  return id ? { id, jwt } : null;
}
async function log(deps: Deps, actor: string, action: string, name: string, value: Json | null) {
  try { await deps.db.from('activity_log').insert({ at: deps.now(), actor, action, entity: 'integration', entity_id: name, new_value: value }); } catch { /* never blocks */ }
}

// the non-secret meta of the links lives in settings «integrations» → { meta: { <name>: { linked_at, linked_by, test } } }
async function metaAll(deps: Deps): Promise<Json> {
  const { data } = await deps.db.from('settings').select('data').eq('section', 'integrations').maybeSingle();
  const m = data?.data?.meta;
  return isObj(m) ? m : {};
}
async function metaPut(deps: Deps, name: string, patch: Json | null) {
  const { data } = await deps.db.from('settings').select('data').eq('section', 'integrations').maybeSingle();
  const cur = isObj(data?.data) ? data.data : {};
  const meta = isObj(cur.meta) ? { ...cur.meta } : {};
  if (patch === null) delete meta[name]; else meta[name] = { ...(isObj(meta[name]) ? meta[name] : {}), ...patch };
  const next = { ...cur, meta };
  if (data) await deps.db.from('settings').update({ data: next }).eq('section', 'integrations');
  else await deps.db.from('settings').insert({ section: 'integrations', data: next });
}

// data-real decision 8 (0139): the site linked before the settings page — by the Supabase function secrets — is a link too: the card shows it
// (source «server») and «فصل» turns it off for good (settings «integrations» { off: { woo: true } } → integration_paused); linking again
// from the page clears that. Never a value back: the same tails as a Vault link.
function serverWoo(env: Deps['env']): Json | null {
  if (!env.WOO_URL || !env.WOO_CK || !env.WOO_CS) return null;
  const out: Json = { url: env.WOO_URL, ck: env.WOO_CK, cs: env.WOO_CS };
  if (env.WOO_WP_USER) out.wp_user = env.WOO_WP_USER;
  if (env.WOO_WP_APP_PASSWORD) out.wp_app_password = env.WOO_WP_APP_PASSWORD;
  if (env.WOO_PUSH_ENABLED) out.push = env.WOO_PUSH_ENABLED === '1';
  return out;
}
// The owner 22 Nov (model-routing decision 12 — «متظهرش في اختيار المزودين الشركات لو مش مربوطة»): an AI key that lives in the
// function secrets (set before the settings page) is a link too, or the company that works would read «غير متصل» and leave the
// providers' lists. The same tail only; «فصل» on it = off (integration_paused drops the secret of the same name), linking again
// from the page clears it. Magnific's API key is shown the same way but its «off» is the bridge's too, so «فصل» leaves it.
const SERVER_KEYS: Record<string, string> = { anthropic: 'ANTHROPIC_API_KEY', openai: 'OPENAI_API_KEY', gemini: 'GEMINI_API_KEY', elevenlabs: 'ELEVENLABS_API_KEY', magnific_api: 'MAGNIFIC_API_KEY' };
const offKey = (name: string) => (name === 'magnific_api' ? 'magnific' : name);
function serverLink(env: Deps['env'], name: string): Json | null {
  if (name === 'woo') return serverWoo(env);
  const v = SERVER_KEYS[name] ? String(env[SERVER_KEYS[name]] ?? '').trim() : '';
  return v ? { key: v } : null;
}
async function offAll(deps: Deps): Promise<Json> {
  const { data } = await deps.db.from('settings').select('data').eq('section', 'integrations').maybeSingle();
  const o = data?.data?.off;
  return isObj(o) ? o : {};
}
async function offPut(deps: Deps, name: string, on: boolean) {
  const { data } = await deps.db.from('settings').select('data').eq('section', 'integrations').maybeSingle();
  const cur = isObj(data?.data) ? data.data : {};
  const off = isObj(cur.off) ? { ...cur.off } : {};
  if (on) off[name] = true; else delete off[name];
  const next = { ...cur, off };
  if (data) await deps.db.from('settings').update({ data: next }).eq('section', 'integrations');
  else await deps.db.from('settings').insert({ section: 'integrations', data: next });
}

// the one cheap read (or two for WooCommerce) that proves a key works; never a write, never the URL with a key in an error
type Probe = { ok: boolean; at: string; latency_ms: number; account?: string; error?: string; step?: string; tools?: string[]; models?: string[] };
async function callerEmail(deps: Deps, id: string): Promise<string | null> {
  try { const { data } = await deps.db.from('profiles').select('email').eq('id', id).maybeSingle(); return typeof data?.email === 'string' ? data.email : null; } catch { return null; }
}
async function runProbes(deps: Deps, name: string, link: Json, ctx: { email?: string | null; gscToken?: string; amazonToken?: string; jumiaToken?: string; noonCookie?: string; etsyToken?: string; etsyUser?: string } = {}): Promise<Probe | null> {
  if (name.startsWith('mcp_')) return await mcpProbe(deps, link);
  // Search Console's key is a service account: its token is minted here (the one probe whose credential is signed, not sent), and a
  // key that cannot be signed is answered as a wrong key — never as a pass (_shared/gsc.js).
  if (name === 'gsc') { const t = await tokenOf(link?.sa_json, deps.fetch, Date.now()); if (t.ok) ctx = { ...ctx, gscToken: t.token }; }
  // the four shops (28 Dec): each one's sign-in is minted here first — the LWA token, Jumia's, noon's session cookie, and Etsy's refreshed
  // access token — and the probe that follows is the one cheap read it unlocks (_shared/tp-auth.js). A sign-in that fails is the answer:
  // wrong key, incomplete fields, or the shop refusing.
  if (name === 'amazon') { const t: Json = await amazonToken(deps.fetch, link); if (!t.ok) return { ok: false, at: deps.now(), latency_ms: 0, error: t.error, step: t.step }; ctx = { ...ctx, amazonToken: t.token }; }
  if (name === 'jumia') { const t: Json = await jumiaToken(deps.fetch, link); if (!t.ok) return { ok: false, at: deps.now(), latency_ms: 0, error: t.error, step: t.step }; ctx = { ...ctx, jumiaToken: t.token }; }
  if (name === 'noon') { const t: Json = await noonLogin(deps.fetch, link, Date.now()); if (!t.ok) return { ok: false, at: deps.now(), latency_ms: 0, error: t.error, step: t.step }; ctx = { ...ctx, noonCookie: t.cookie }; }
  if (name === 'etsy') {
    const t: Json = await etsyRefresh(deps.fetch, link);
    // Etsy may hand back a new refresh token with the access token: the newest one is kept, so a test never spends the link
    if (t.ok && t.refresh && t.refresh !== link?.refresh_token && link?.keystring) await secretSet(deps.db, 'etsy', { ...link, access_token: t.access, refresh_token: t.refresh });
    if (t.ok) ctx = { ...ctx, etsyToken: t.access, etsyUser: String(t.access).split('.')[0] || String(link?.user_id ?? '') };
    else if (typeof link?.access_token === 'string' && link.access_token) ctx = { ...ctx, etsyToken: link.access_token, etsyUser: String(link?.user_id ?? String(link.access_token).split('.')[0] ?? '') };
    else return { ok: false, at: deps.now(), latency_ms: 0, error: t.error === 'incomplete' ? 'incomplete' : 'unauthorized', step: 'oauth' };
  }
  // a probe marked `opt` (video tools ز2 decision 47 — fal.ai's balance) never fails the test: its `fail` line is said instead; `models`
  // (Gemini's Veo models) are kept with the test
  const probes = probesOf(name, link, ctx) as Array<{ id: string; method: string; url: string; headers: Record<string, string>; body?: unknown; opt?: boolean; fail?: string; ok: (s: number, b: unknown) => { account: string; models?: string[] } | null }> | null;
  if (!probes) return null;
  const started = Date.now(); const accounts: string[] = []; const models: string[] = [];
  for (const p of probes) {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), PROBE_MS);
    let res: Response;
    try { res = await deps.fetch(p.url, { method: p.method, headers: p.headers, signal: ctl.signal, ...(p.body !== undefined ? { body: JSON.stringify(p.body) } : {}) }); } catch (e) { clearTimeout(t); if (p.opt) { if (p.fail) accounts.push(p.fail); continue; } return { ok: false, at: deps.now(), latency_ms: Date.now() - started, error: (e as Error)?.name === 'AbortError' ? 'timeout' : 'network', step: p.id }; }
    clearTimeout(t);
    let body: unknown = null; try { body = await res.json(); } catch { body = null; }
    const got = p.ok(res.status, body);
    if (!got) { if (p.opt) { if (p.fail) accounts.push(p.fail); continue; } return { ok: false, at: deps.now(), latency_ms: Date.now() - started, error: probeCode(res.status), step: p.id }; }
    accounts.push(got.account); if (Array.isArray(got.models)) models.push(...got.models.filter((x) => typeof x === 'string'));
  }
  return { ok: true, at: deps.now(), latency_ms: Date.now() - started, account: accounts.filter(Boolean).join(' · '), ...(models.length ? { models: models.slice(0, 20) } : {}) };
}

// an MCP server: initialize + tools/list → the tools it offers (their names kept in the test for the page's MCP section)
async function mcpProbe(deps: Deps, link: Json): Promise<Probe> {
  const started = Date.now();
  if (!deps.mcp || typeof link.url !== 'string') return { ok: false, at: deps.now(), latency_ms: 0, error: 'untested' };
  try {
    const tools = await deps.mcp(link.url, typeof link.token === 'string' ? link.token : null).listTools();
    return { ok: true, at: deps.now(), latency_ms: Date.now() - started, account: tools.length + ' أدوات', ...(tools.length ? { tools: tools.slice(0, 40).map((t) => t.name) } : {}) } as Probe;
  } catch (e) {
    const k = e instanceof McpError ? (e.kind === 'not_linked' ? 'unauthorized' : e.kind === 'busy' ? 'provider' : 'refused') : 'network';
    return { ok: false, at: deps.now(), latency_ms: Date.now() - started, error: k, step: 'mcp' };
  }
}

async function status(deps: Deps) {
  const meta = await metaAll(deps);
  const names = [...new Set([...SECRET_NAMES, ...Object.keys(meta).filter((n) => nameOk(n))])];
  const links: Json = {};
  for (const n of names) {
    const stored = await secretOf(deps.db, n);
    if (!stored && !meta[n]) continue;
    links[n] = secretPublic(n, stored, meta[n]);
    // Etsy's keystring and secret are only half the link: «متصلة» waits for the OAuth tokens the «ربط Etsy» button writes
    if (n === 'etsy' && links[n] && (links[n] as Json).ready && !(stored && stored.access_token)) (links[n] as Json).ready = false;
  }
  const off = await offAll(deps);
  for (const n of ['woo', ...Object.keys(SERVER_KEYS)]) {
    const srv = serverLink(deps.env, n);
    if (srv && !(links[n]?.ready) && off[offKey(n)] !== true) links[n] = { ...secretPublic(n, srv, meta[n]), source: 'server' };
  }
  return json(200, { links, cards: CARDS, now: deps.now() });
}

// «العقل الذكي» (Safwat 24 Nov — «يظهر لكل الفريق بس الادمن بس اللي يقدر يعدل الباقي مشاهدة»): the map's one read for any active member —
// connected or not per key (never a value, a tail or who linked it), the ads accounts and the Magnific bridge the same way, the CS
// channels' states, the site's checks (plugin names and versions, speed, pixel), today's activity as action names and times only (no
// actor, no entity), the last sync results, the pauses and the AI providers. Writing (the pauses) stays the admin's — the settings row.
async function vaultJson(deps: Deps, fn: string, name: string): Promise<Json | null> {
  try { const { data, error } = await deps.db.rpc(fn, { p_name: name }); if (error || typeof data !== 'string' || !data) return null; const j = JSON.parse(data); return isObj(j) ? j : null; } catch { return null; }
}
async function mapView(deps: Deps, who: { id: string }, args: Json) {
  const { data: me } = await deps.db.from('profiles').select('status').eq('id', who.id).maybeSingle();
  if (!isObj(me) || me.status !== 'active') return json(403, { error: 'forbidden' });
  const meta = await metaAll(deps); const off = await offAll(deps);
  const names = [...new Set([...SECRET_NAMES, ...Object.keys(meta).filter((n) => nameOk(n))])];
  const links: Json = {};
  for (const n of names) { const stored = await secretOf(deps.db, n); if (!stored && !meta[n]) continue; links[n] = { ready: !!(secretPublic(n, stored, meta[n]) as Json).ready }; }
  for (const n of ['woo', ...Object.keys(SERVER_KEYS)]) if (!(links[n]?.ready) && off[offKey(n)] !== true && serverLink(deps.env, n)) links[n] = { ready: false, source: 'server' };
  const ads: Json = {};
  for (const p of AD_PLATFORMS) {
    const v = await vaultJson(deps, 'mkt_secret_get', 'ads_' + p); const link: Json = {};
    if (v) for (const [k, x] of Object.entries(v)) if (typeof x === 'string' && x && k in (AD_FIELDS as Json)[p]) link[k] = x;
    let ready = adReady(p, link); let acc = typeof link.account_id === 'string' ? link.account_id : typeof link.advertiser_id === 'string' ? link.advertiser_id : typeof link.customer_id === 'string' ? link.customer_id : null;
    if (p === 'meta' && !ready && String(deps.env.META_ADS_TOKEN ?? '').trim() && String(deps.env.META_AD_ACCOUNT_ID ?? '').trim()) { ready = true; acc = String(deps.env.META_AD_ACCOUNT_ID).trim().replace(/^act_/, ''); }
    let error: string | null = null;
    if (ready && acc) { const { data } = await deps.db.from('mkt_ad_objects').select('meta').eq('platform', p).eq('kind', 'account').eq('id', acc).maybeSingle(); const m = isObj(data) && isObj(data.meta) ? data.meta : {}; error = typeof m.error === 'string' && m.error ? (m.error.replace(/[^a-z0-9_]/gi, '').slice(0, 40) || 'error') : null; }
    ads[p] = { configured: ready, error };
  }
  const tokens = await vaultJson(deps, 'magnific_secret_get', 'magnific_mcp_tokens');
  const nowMs = Date.parse(deps.now()); const sinceRaw = typeof args.since === 'string' ? Date.parse(args.since) : NaN;
  const since = new Date(Number.isFinite(sinceRaw) && sinceRaw > nowMs - 2 * 86400000 && sinceRaw <= nowMs ? sinceRaw : nowMs - 86400000).toISOString();
  const [chs, checks, ev, sync, ai, bks] = await Promise.all([
    deps.db.from('cs_channels').select('id, status, kind, audience, name'), // 0214: each WhatsApp number's role and name (no phone, no secret)
    deps.db.from('site_checks').select('kind, data, checked_at').in('kind', ['wp_updates', 'pagespeed', 'pixel']),
    deps.db.from('activity_log').select('id, at, action').gte('at', since).order('at', { ascending: false }).limit(1000),
    deps.db.from('woo_sync_log').select('result, at').eq('direction', 'in').gte('at', new Date(nowMs - 3600000).toISOString()).order('at', { ascending: false }).limit(3),
    deps.db.from('settings').select('data').eq('section', 'ai').maybeSingle(),
    // usage plan decision 16 (15 Dec): the nightly backup's own beat and what the system's last request for it came to
    deps.db.from('sync_state').select('key, value').in('key', ['db_backup', 'backup_start']),
  ]);
  const integ = await deps.db.from('settings').select('data').eq('section', 'integrations').maybeSingle();
  const paused = isObj(integ.data?.data) && isObj(integ.data.data.paused) ? integ.data.data.paused : {};
  const aiRow = isObj(ai.data?.data) ? ai.data.data : {};
  // the site's checks trimmed to what the map draws: plugin / core / theme names and versions, the lowest speed score, the pixel's ok
  const str = (v: unknown, n = 60) => (typeof v === 'string' ? v.slice(0, n) : typeof v === 'number' ? String(v) : '');
  const ver = (x: unknown) => (isObj(x) ? { name: str(x.name), version: str(x.version, 20), update: x.update === true, latest: str(x.latest, 20), ...(x.active === false ? { active: false } : {}) } : null);
  const slim = (r: Json): Json | null => {
    const d = isObj(r.data) ? r.data : {};
    if (r.kind === 'wp_updates') return { kind: r.kind, checked_at: r.checked_at, data: { core: ver(d.core), woo: ver(d.woo), theme: ver(d.theme), plugins: Array.isArray(d.plugins) ? d.plugins.slice(0, 200).map(ver).filter(Boolean) : [] } };
    if (r.kind === 'pagespeed') return { kind: r.kind, checked_at: r.checked_at, data: { score: typeof d.score === 'number' ? d.score : null } };
    if (r.kind === 'pixel') return { kind: r.kind, checked_at: r.checked_at, data: { ok: d.ok !== false } };
    return null;
  };
  // the backup as the map draws it: when the last good one was made, whether a run failed since, and the request's word — times and
  // a word, nothing else of the beat (null = not read)
  const when = (v: unknown) => (typeof v === 'string' && Number.isFinite(Date.parse(v)) ? new Date(Date.parse(v)).toISOString() : null);
  const bkOf = (k: string): Json | null => { const r = (Array.isArray(bks.data) ? bks.data as Json[] : []).find((x) => isObj(x) && x.key === k); return r && isObj(r.value) ? r.value : null; };
  const beat = bkOf('db_backup'); const asked = bkOf('backup_start');
  const backup = bks.error || !Array.isArray(bks.data) ? null
    : { at: beat && beat.ok === true ? when(beat.at) : null, fail_at: beat ? when(beat.fail_at) : null, start: asked ? { day: str(asked.day, 10), status: str(asked.status, 12).replace(/[^a-z_]/g, '') } : null };
  return json(200, { links, ads, bridge: { linked: !!(tokens && typeof tokens.access_token === 'string') }, channels: chs.data ?? [], checks: (checks.data ?? []).filter(isObj).map(slim).filter(Boolean),
    events: ev.data ?? [], sync: sync.data ?? [], paused, providers: isObj(aiRow.providers) ? aiRow.providers : {}, backup, now: deps.now() });
}

async function secretSetAction(deps: Deps, admin: string, args: Json) {
  const name = String(args.name ?? '');
  if (!nameOk(name) || !fieldsOf(name)) return json(400, { error: 'unknown_secret' });
  if (name === 'woo') return json(400, { error: 'invalid', field: 'name' }); // the site's keys go through woo_set (the probe first)
  const stored = await secretOf(deps.db, name);
  const parsed = parseSecret(name, args.fields, stored) as { link?: Json; error?: string; field?: string };
  if (parsed.error) return json(400, { error: parsed.error, field: parsed.field });
  const link = parsed.link as Json;
  const saved = await secretSet(deps.db, name, link);
  if (!saved.ok) return json(saved.error === 'no_vault' ? 503 : 500, { error: saved.error });
  if (SERVER_KEYS[name] && name !== 'magnific_api' && (await offAll(deps))[offKey(name)] === true) await offPut(deps, offKey(name), false); // linked again from the page
  const test = await runProbes(deps, name, link, { email: await callerEmail(deps, admin) });
  await metaPut(deps, name, { linked_at: deps.now(), linked_by: admin, ...(test ? { test } : {}) });
  await log(deps, admin, 'settings.integration.set', name, { keys: Object.keys(isObj(args.fields) ? args.fields : {}), test: test ? (test.ok ? 'ok' : test.error) : 'untested' });
  const meta = await metaAll(deps);
  return json(200, { link: secretPublic(name, link, meta[name]), test });
}

async function wooSet(deps: Deps, admin: string, args: Json) {
  const stored = await secretOf(deps.db, 'woo');
  const parsed = parseSecret('woo', args.fields, stored) as { link?: Json; error?: string; field?: string };
  if (parsed.error) return json(400, { error: parsed.error, field: parsed.field });
  const link = parsed.link as Json;
  const test = await runProbes(deps, 'woo', link);
  if (!test || !test.ok) {
    await log(deps, admin, 'settings.integration.woo', 'woo', { result: 'test_failed', error: test?.error ?? 'untested', step: test?.step ?? null });
    return json(502, { error: 'test_failed', step: test?.step ?? null, code: test?.error ?? 'untested' });
  }
  await log(deps, admin, 'settings.integration.woo', 'woo', { result: args.confirm === true ? 'test_ok' : 'tested', url: link.url }); // every probe is logged with its host
  if (args.confirm !== true) return json(200, { result: 'tested', account: test.account, latency_ms: test.latency_ms, url: link.url });
  const saved = await secretSet(deps.db, 'woo', link);
  if (!saved.ok) return json(saved.error === 'no_vault' ? 503 : 500, { error: saved.error });
  await metaPut(deps, 'woo', { linked_at: deps.now(), linked_by: admin, test });
  await offPut(deps, 'woo', false);
  await log(deps, admin, 'settings.integration.woo', 'woo', { result: 'saved', url: link.url, keys: Object.keys(isObj(args.fields) ? args.fields : {}), push: link.push === true });
  const meta = await metaAll(deps);
  return json(200, { result: 'saved', link: secretPublic('woo', link, meta.woo), test });
}

async function secretTest(deps: Deps, admin: string, args: Json) {
  const name = String(args.name ?? '');
  if (!nameOk(name) || !fieldsOf(name)) return json(400, { error: 'unknown_secret' });
  const stored = (await secretOf(deps.db, name)) ?? ((name === 'woo' || SERVER_KEYS[name]) && (await offAll(deps))[offKey(name)] !== true ? serverLink(deps.env, name) : null);
  if (!stored) return json(404, { error: 'not_linked' });
  const test = await runProbes(deps, name, stored, { email: await callerEmail(deps, admin) });
  // Magnific's list read never says the credits: the last image it refused for them does (ai-images keeps sync_state «magnific_api_state»)
  if (test && test.ok && name === 'magnific_api') { try { const { data } = await deps.db.from('sync_state').select('value').eq('key', 'magnific_api_state').maybeSingle(); if (isObj(data?.value) && data.value.low === true) test.account = MG_LOW; } catch { /* the key's own result stands */ } }
  if (test) await metaPut(deps, name, { test });
  await log(deps, admin, 'settings.integration.test', name, { result: test ? (test.ok ? 'ok' : test.error) : 'untested' });
  return json(200, { test });
}

async function secretUnlink(deps: Deps, admin: string, args: Json) {
  const name = String(args.name ?? '');
  if (!nameOk(name) || !fieldsOf(name)) return json(400, { error: 'unknown_secret' });
  const r = await secretSet(deps.db, name, null);
  if (!r.ok) return json(r.error === 'no_vault' ? 503 : 500, { error: r.error });
  await metaPut(deps, name, null);
  if (name !== 'magnific_api' && serverLink(deps.env, name)) await offPut(deps, offKey(name), true); // the server's secrets stay — off keeps them out (0139; the AI keys since 22 Nov)
  await log(deps, admin, 'settings.integration.unlink', name, null);
  return json(200, { result: 'unlinked' });
}

async function memberStatus(deps: Deps, who: { id: string; jwt: string }, args: Json) {
  const id = typeof args.member_id === 'string' && UUID.test(args.member_id) ? args.member_id.toLowerCase() : null;
  const st = args.status === 'suspended' ? 'suspended' : args.status === 'active' ? 'active' : null;
  if (!id) return json(400, { error: 'invalid', field: 'member_id' });
  if (!st) return json(400, { error: 'invalid', field: 'status' });
  const reason = typeof args.reason === 'string' ? args.reason.replace(/[\u0000-\u001f<>]/g, ' ').trim().slice(0, 300) : '';
  const { error } = await deps.userDb!(who.jwt).rpc('member_status_set', { p_member: id, p_status: st, p_reason: reason || null });
  if (error) {
    const msg = String(error.message ?? '');
    if (error.code === '42501') return json(403, { error: 'unauthorized' });
    if (error.code === 'P0002') return json(404, { error: 'not_found' });
    if (error.code === '22023') return json(400, { error: /last admin/.test(msg) ? 'last_admin' : 'invalid', field: /invalid: (\w+)/.exec(msg)?.[1] ?? null });
    return json(500, { error: 'failed' });
  }
  const banErr = deps.auth ? await deps.auth.ban(id, st === 'suspended') : 'no_auth';
  return json(200, { ok: true, status: st, auth: banErr ? 'not_applied' : 'applied' });
}

/** 0324 review (the blocker): the approved change is written to the site HERE, by the member's press — never by the cron round.
 *  The keys are the Vault's (app_secret_env, 0056/0099 — a paused or unlinked card leaves none), and the site's own «السماح بالكتابة»
 *  (WOO_PUSH_ENABLED) and the pause are read before anything is sent. A refusal is kept as the site said it. */
/** The site's mode, the way `blog-publish` reads it: `site_mode` in the settings row, and absent means `woo`. */
async function siteMode(deps: Deps): Promise<string> {
  try {
    const { data } = await deps.db.from('settings').select('data').eq('section', 'site').maybeSingle();
    return modeOf(data);
  } catch { return 'woo'; } // a settings read that fails is not a reason to change where a change goes
}

/** SF-023 §4: on a `system` site the page is ours, so the approved change is written into its own document — by the page's
 *  number, through `shop_page_put` (the same function the panel's publish uses) — and no request leaves the building.
 *  The page's address is the proposal's `entity_id`; `sf_pages` carries its number, and the document is `shop_docs`.
 *  A product's change is SF-025's, and an alt text lives in the picture library — both are refused as `unsupported`. */
/**
 * SF-025 §2: on a `system` site a product's approved SEO change is written into the product itself — through
 * `shop_product_write`, the same function the panel's save uses — and no request leaves the building. The proposal's
 * `entity_id` is the product's number; `change.lang = 'ar'` writes the Arabic row's title, and the default is the English one.
 */
async function systemProductFix(deps: Deps, fix: Json, by: string, jwt: string): Promise<{ ok: boolean; status: number | null; error: string }> {
  const kind = String(fix.kind ?? '');
  const id = Number(fix.entity_id ?? 0);
  const value = String(((fix.change ?? {}) as Json).value ?? '');
  if (kind !== 'seo_title' && kind !== 'seo_desc') return { ok: false, status: null, error: 'unsupported' };
  if (!Number.isInteger(id) || id <= 0 || !value) return { ok: false, status: null, error: 'nothing to send' };
  // the member's own client, not the service one: the database's `has_perm('products.edit')` inside the write must be
  // *his* permission — approving a settings proposal is not a licence to change a product he may not touch
  const asMember = deps.userDb ? deps.userDb(jwt) : deps.db;
  const { data: doc, error: readErr } = await asMember.rpc('shop_product_doc', { p_id: id });
  if (readErr) return { ok: false, status: null, error: String(readErr.code || 'failed') };
  if (!isObj(doc)) return { ok: false, status: null, error: 'no_product' };
  const lang = String(((fix.change ?? {}) as Json).lang ?? '') === 'ar' ? 'ar' : 'en';
  const row = Object.assign({}, isObj(lang === 'ar' ? doc.ar : doc.fields) ? (lang === 'ar' ? doc.ar : doc.fields) : {});
  if (kind === 'seo_title') row.seo_title = value; else row.seo_description = value;
  const p: Json = {
    id, fields: lang === 'en' ? row : (isObj(doc.fields) ? doc.fields : {}),
    ar: lang === 'ar' ? row : (isObj(doc.ar) ? doc.ar : {}),
    variations: Array.isArray(doc.variations) ? doc.variations : [], vendor_id: doc.vendor_id ?? null, why: by,
  };
  const { error } = await asMember.rpc('shop_product_write', { p, p_seen: doc.modified ?? null });
  if (error) return { ok: false, status: null, error: String(error.code || 'failed') };
  return { ok: true, status: 200, error: '' };
}

async function systemFix(deps: Deps, fix: Json, by: string, jwt: string): Promise<{ ok: boolean; status: number | null; error: string }> {
  const kind = String(fix.kind ?? '');
  const path = String(fix.entity_id ?? '');
  const value = String(((fix.change ?? {}) as Json).value ?? '');
  if (String(fix.entity_type ?? 'page') === 'product') return await systemProductFix(deps, fix, by, jwt);
  if (String(fix.entity_type ?? 'page') !== 'page') return { ok: false, status: null, error: 'unsupported' };
  if (kind !== 'seo_title' && kind !== 'seo_desc') return { ok: false, status: null, error: 'unsupported' };
  if (!path || !value) return { ok: false, status: null, error: 'nothing to send' };
  const { data: row } = await deps.db.from('sf_pages').select('ref, lang').eq('path', path).maybeSingle();
  const no = row && row.ref ? String(row.ref) : '';
  if (!no) return { ok: false, status: null, error: 'no_page' };
  const { data: doc } = await deps.db.from('shop_docs').select('draft, live').eq('kind', 'page').eq('key', no).maybeSingle();
  const page = doc && isObj(doc.draft) ? doc.draft : (doc && isObj(doc.live) ? doc.live : null);
  if (!page) return { ok: false, status: null, error: 'no_page' };
  const lang = String(row && row.lang) === 'ar' ? 'ar' : 'en';
  const next = JSON.parse(JSON.stringify(page));
  next.no = Number(no); // the number is the document's key: a document handed back without it would be given a new one
  next[lang] = Object.assign({}, isObj(next[lang]) ? next[lang] : {}, kind === 'seo_title' ? { title: value } : { seo_description: value });
  // the member's own client: `shop_page_put` asks for `store.edit` on *his* permission (SF-025 closed the service-role door)
  const asMember = deps.userDb ? deps.userDb(jwt) : deps.db;
  const { error } = await asMember.rpc('shop_page_put', { p: next, p_by: by, p_publish: true });
  if (error) return { ok: false, status: null, error: String(error.code || 'failed') };
  return { ok: true, status: 200, error: '' };
}

async function proposalApply(deps: Deps, who: { id: string; jwt: string }, args: Json): Promise<Response> {
  const id = typeof args.id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(args.id) ? args.id : '';
  if (!id) return json(400, { error: 'invalid', field: 'id' });
  // the writer: the admin, or a member whose «النشر على الموقع» is full (F) — the same permission mkt-publish asks
  const { data: isAdmin } = await deps.userDb!(who.jwt).rpc('is_admin');
  if (isAdmin !== true) {
    const { data: lvl, error } = await deps.userDb!(who.jwt).rpc('has_perm', { key: 'marketing.publish' });
    if (error || String(lvl ?? 'N') !== 'F') return json(403, { error: 'unauthorized' });
  }
  // the proposal first: whether it is ours to write does not depend on a WordPress being linked
  const { data: row, error: rErr } = await deps.db.from('ai_proposals').select('id, kind, entity_type, entity_id, change, status').eq('id', id).maybeSingle();
  if (rErr || !isObj(row)) return json(404, { error: 'not_found' });
  if (String(row.status ?? '') !== 'approved') return json(409, { error: 'not_approved' });
  // SF-023: on `system` there is no WordPress behind the page — the change is ours to write, and the push/link checks
  // (which exist for a WordPress that is not there) never run. On `woo`, and on an absent value, nothing changes here.
  if (isSystem(await siteMode(deps))) {
    const sys = { kind: String(row.kind ?? ''), entity_type: String(row.entity_type ?? 'page'), entity_id: String(row.entity_id ?? ''), change: isObj(row.change) ? row.change : {} };
    const got = await systemFix(deps, sys, 'proposal:' + id, who.jwt);
    try { await deps.db.rpc('ai_proposal_applied', { p_id: id, p_ok: got.ok, p_note: got.ok ? 'applied' : got.error }); } catch { /* before 0324 */ }
    return json(200, { ok: got.ok, status: got.status, error: got.error || null });
  }
  const env = deps.env; // withVault's: the Vault's keys, and a paused or unlinked card leaves none of them
  if (String(env.WOO_PUSH_ENABLED ?? '') !== '1') return json(409, { error: 'push_off' });
  const site = String(env.WOO_URL ?? '').replace(/\/+$/, '');
  if (!site || !String(env.WOO_CK ?? '') || !String(env.WOO_CS ?? '')) return json(409, { error: 'not_linked' }); // paused / unlinked = no keys
  const fix = { kind: String(row.kind ?? ''), entity_type: String(row.entity_type ?? 'page'), entity_id: String(row.entity_id ?? ''), change: isObj(row.change) ? row.change : {} };
  const got = await sendFix(fix, { site, fetch: deps.fetch, auth: { wp_user: String(env.WOO_WP_USER ?? env.WOO_USER ?? ''), wp_app_password: String(env.WOO_WP_APP_PASSWORD ?? env.WOO_APP_PASSWORD ?? ''), ck: String(env.WOO_CK ?? ''), cs: String(env.WOO_CS ?? '') } });
  try { await deps.db.rpc('ai_proposal_applied', { p_id: id, p_ok: got.ok, p_note: got.ok ? 'applied' : String(got.error || got.status) }); } catch { /* before 0324 */ }
  return json(200, { ok: got.ok, status: got.status ?? null, error: got.error || null });
}

/** Etsy's link, step 1 (the admin's press): a state and a PKCE verifier in cs_oauth_states — the table the ads' links already use, with
 *  channel 'etsy' — and the authorize address the browser is sent to. Nothing is written to the Vault here: the code comes back first. */
/** Etsy's redirect is the app's own callback page (ETSY_REDIRECT_URL moves it, like ADS_REDIRECT_URL): the request's own value must be it. */
const etsyRedirect = (deps: Deps) => String((deps.env as Json).ETSY_REDIRECT_URL ?? '').trim() || 'https://operation-system.ibtekr.club/thirdparty-callback.html';
async function etsyStart(deps: Deps, admin: string, args: Json) {
  const stored = await secretOf(deps.db, 'etsy');
  if (!stored || !stored.keystring || !stored.shared_secret) return json(409, { error: 'incomplete', field: 'keystring' });
  const redirect = String(args.redirect ?? '').trim();
  if (redirect !== etsyRedirect(deps)) return json(400, { error: 'invalid', field: 'redirect' });
  const pk = etsyPkce();
  const challenge = await etsyChallenge(pk.verifier);
  const state = etsyPkce().verifier; // its own random (43 characters — cs_oauth_states_state_check wants 32–128), never a piece of the verifier
  const { error } = await deps.db.from('cs_oauth_states').insert({ state, verifier: pk.verifier, channel: 'etsy', created_by: admin, created_at: deps.now() });
  if (error) return json(500, { error: 'failed' });
  return json(200, { url: etsyAuthorizeUrl(String(stored.keystring), redirect, state, challenge) });
}

/** Etsy's link, step 2: the state is spent (once, and not older than ten minutes), the code is exchanged, and the tokens are written into
 *  the same Vault entry as the keystring — never returned, only their presence. */
async function etsyCallback(deps: Deps, admin: string, args: Json) {
  const code = String(args.code ?? '').trim(), state = String(args.state ?? '').trim(), redirect = String(args.redirect ?? '').trim();
  if (!code || !state) return json(400, { error: 'invalid', field: 'state' });
  if (redirect !== etsyRedirect(deps)) return json(400, { error: 'invalid', field: 'redirect' });
  const { data: row } = await deps.db.from('cs_oauth_states').select('state, verifier, channel, created_by, created_at, used_at').eq('state', state).maybeSingle();
  if (!row || row.channel !== 'etsy' || row.used_at) return json(400, { error: 'invalid', field: 'state' });
  // spent once, whatever follows — marked like the ads' links (mkt-ads link_callback), never deleted (the functions never delete)
  await deps.db.from('cs_oauth_states').update({ used_at: deps.now() }).eq('state', state);
  if (Date.parse(String(row.created_at)) < Date.parse(deps.now()) - 10 * 60 * 1000) return json(400, { error: 'expired', field: 'state' });
  if (row.created_by && row.created_by !== admin) return json(403, { error: 'unauthorized' });
  const stored = await secretOf(deps.db, 'etsy');
  if (!stored || !stored.keystring || !stored.shared_secret) return json(409, { error: 'incomplete', field: 'keystring' });
  const got: Json = await etsyExchange(deps.fetch, stored, code, String(row.verifier), redirect);
  if (!got.ok) return json(400, { error: got.error, field: 'token' });
  const next = { ...stored, access_token: got.access, refresh_token: got.refresh || stored.refresh_token || '', user_id: got.userId || stored.user_id || '' };
  const w = await secretSet(deps.db, 'etsy', next);
  if (!w.ok) return json(500, { error: w.error });
  await metaPut(deps, 'etsy', { linked_at: deps.now(), linked_by: admin, user_id: next.user_id }); // never the keys: the settings row is read by settings.view
  await log(deps, admin, 'settings.integration.link', 'etsy', null);
  return json(200, { linked: true, user_id: next.user_id, shop: '' });
}

export async function handler(req: Request, deps: Deps): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json(405, { error: 'method' });
  let args: Json;
  try { args = await req.json(); } catch { return json(400, { error: 'bad_json' }); }
  if (!isObj(args)) return json(400, { error: 'bad_json' });
  const action = String(args.action ?? '');
  // 0324: proposal_apply is the member's own door (the admin, or a full «marketing.publish») — the rest is the admin's
  const who = action === 'member_status' || action === 'map' || action === 'proposal_apply' ? await memberOf(req, deps) : await adminOf(req, deps);
  if (!who) return json(401, { error: 'unauthorized' });
  if (!ACTIONS.includes(action)) return json(400, { error: 'unknown_action' });
  try {
    if (action === 'status') return await status(deps);
    if (action === 'map') return await mapView(deps, who, args);
    if (action === 'secret_set') return await secretSetAction(deps, who.id, args);
    if (action === 'woo_set') return await wooSet(deps, who.id, args);
    if (action === 'secret_test') return await secretTest(deps, who.id, args);
    if (action === 'secret_unlink') return await secretUnlink(deps, who.id, args);
    if (action === 'proposal_apply') return await proposalApply(deps, who, args);
    if (action === 'etsy_start') return await etsyStart(deps, who.id, args);
    if (action === 'etsy_callback') return await etsyCallback(deps, who.id, args);
    return await memberStatus(deps, who, args);
  } catch (e) {
    console.error('settings-admin ' + action + ': ' + errText(e));
    return json(500, { error: 'failed' });
  }
}

const NO_SESSION = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
let service: Db = null;
function realDeps(): Deps {
  const env = Deno.env.toObject();
  service ??= createClient(env.SUPABASE_URL ?? '', env.SUPABASE_SERVICE_ROLE_KEY ?? '', NO_SESSION);
  return {
    env, db: service, fetch: globalThis.fetch, now: () => new Date().toISOString(),
    userDb: (jwt) => createClient(env.SUPABASE_URL ?? '', env.SUPABASE_ANON_KEY ?? '', { ...NO_SESSION, global: { headers: { Authorization: `Bearer ${jwt}` } } }),
    userId: async (jwt) => { const { data, error } = await service.auth.getUser(jwt); return error ? null : data?.user?.id ?? null; },
    mcp: (url, token) => mcpClient(url, token, globalThis.fetch),
    auth: { ban: async (id, on) => { const { error } = await service.auth.admin.updateUserById(id, { ban_duration: on ? '876000h' : 'none' }); return error ? 'failed' : null; } },
  };
}

if (import.meta.main || 'EdgeRuntime' in globalThis) Deno.serve(async (req) => handler(req, await withVault(realDeps()))); // the site's keys and Search Console's live in Vault (app_woo / app_gsc), never in a settings row
