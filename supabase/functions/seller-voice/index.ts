// seller-voice: the «البائع الذكي»'s audio (Safwat 27 Dec — brief «brief-azure-voice.md» §3; docs/superpowers/plans/2026-12-26-smart-seller.md
// «التاسك 5»). One file per line, made once on the server, kept in the private bucket «seller-voice» and served by `imagine` as a signed
// link — a visitor's page never calls Azure.
//   POST { action: 'stats' } → seller_voice_stats(p_cap): the lines that have audio, the month's characters, the cap.
//   POST { action: 'state', rows: [{ id, lang, text }] } → the same for the lines the page is showing: { state: ok | stale | none | off,
//        url } a row — so a line's own audio sits beside it, with a way to hear it and a mark when it has none. ≤ 100 rows a call.
//   POST { action: 'gen', lang?: 'ar'|'en'|'both', limit?: 1..20, after?: product id, force?: true, only?: [{ id, lang }] }
//        → { generated, skipped, failed, chars, used, cap, after, more }. `only` makes one line (the button beside it); without it the
//        call walks the catalogue from `after`, so the page can make the rest in batches. The month's cap is checked before every call
//        to Azure.
// The caller is an editor of «تخيّل» (imagine_can_edit on their own JWT) to make anything; `stats` and `state` are also for anyone the
// seller page serves (seller_settings() answers them). The key is Azure's, from app_secret_env (AZURE_SPEECH_KEY / AZURE_SPEECH_REGION),
// and it never leaves this function: not in an answer, not in a log, not in the file's name.
// ai_runs: one row a line — action 'voice', tool 'seller_voice', the characters in `credits`, the voice in `model`, status ok / error / cap.
// No text of any line is written there or in activity_log.
import { createClient } from 'npm:@supabase/supabase-js@2.118.0';
import { probeCode } from '../_shared/settings-link.js';
import { withVault } from '../_shared/secrets.js';
import '../_shared/seller-say.js';
import '../_shared/seller-voice.js';

// deno-lint-ignore no-explicit-any
type Db = any;
// deno-lint-ignore no-explicit-any
type Json = Record<string, any>;
type Task = { pid: number; lang: string; text: string };
export type Deps = {
  env: Record<string, string | undefined>; db: Db; fetch: typeof fetch; now: () => string;
  userDb?: (jwt: string) => Db; userId?: (jwt: string) => Promise<string | null>;
};

// deno-lint-ignore no-explicit-any
const G = globalThis as any;
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const isObj = (v: unknown): v is Json => v !== null && typeof v === 'object' && !Array.isArray(v);
const errText = (e: unknown) => String((e as Error)?.message ?? 'error').replace(/[^\w: .-]/g, '').slice(0, 200);

const BUCKET = 'seller-voice';
const AZURE_MS = 20_000;
const SCAN = 200;        // candidates read a call (PostgREST pages at 1,000 — 200 keeps the ids' filter short)
const MAX_LIMIT = 20;    // lines made a call: Azure's answer + the upload fit inside the function's own timeout
const MAX_ROWS = 100;    // lines the page may ask about in one `state` call
const THROTTLE = 600;    // voices a caller a window of their own (0431): Azure sets the pace (20 a minute on its free plan, one answer after another on the paid one), the month's characters the spend
const WINDOW = 10;
const VOICE_SIGN_SECONDS = 6 * 3600; // longer than the store's own hour of cache, as `imagine` signs it
const LINE_COLS = 'product_id, ar, en, updated_at';

const jwtOf = (req: Request) => /^Bearer\s+(\S+)$/i.exec(req.headers.get('authorization') ?? '')?.[1] ?? null;

/** an editor of «تخيّل»: the one who may make a file */
async function editorOf(req: Request, deps: Deps): Promise<{ id: string } | null> {
  const jwt = jwtOf(req);
  if (!jwt || !deps.userDb || !deps.userId) return null;
  const { data, error } = await deps.userDb(jwt).rpc('imagine_can_edit');
  if (error || data !== true) return null;
  const id = await deps.userId(jwt);
  return id ? { id } : null;
}

/** anyone the seller page serves: the page's own read answers them (an editor, or a member who sees the products) */
async function maySee(req: Request, deps: Deps): Promise<boolean> {
  const jwt = jwtOf(req);
  if (!jwt || !deps.userDb) return false;
  const { data, error } = await deps.userDb(jwt).rpc('seller_settings');
  return !error && isObj(data);
}

async function settingsOf(deps: Deps): Promise<{ seller: Json; ai: Json }> {
  const { data, error } = await deps.db.from('settings').select('section, data').in('section', ['seller', 'ai']);
  if (error) throw new Error('settings ' + (error.code ?? ''));
  const by: Json = {}; for (const r of Array.isArray(data) ? data : []) by[r.section] = isObj(r.data) ? r.data : {};
  return { seller: by.seller ?? {}, ai: by.ai ?? {} };
}

// the lines to consider: published products that have a line, in product order, after the last id the page saw
async function candidates(deps: Deps, langs: string[], after: number): Promise<Json[]> {
  let q = deps.db.from('product_seller_lines').select(LINE_COLS).gt('product_id', after).order('product_id', { ascending: true }).limit(SCAN);
  if (langs.length === 1) q = q.not(langs[0] === 'en' ? 'en' : 'ar', 'is', null); // only the lines that language has
  const { data, error } = await q;
  if (error) throw new Error('lines ' + (error.code ?? ''));
  return (Array.isArray(data) ? data : []).filter(isObj);
}

async function linesOf(deps: Deps, ids: number[]): Promise<Map<number, Json>> {
  const out = new Map<number, Json>();
  if (!ids.length) return out;
  const { data, error } = await deps.db.from('product_seller_lines').select(LINE_COLS).in('product_id', ids.slice(0, MAX_ROWS));
  if (error) throw new Error('lines ' + (error.code ?? ''));
  for (const r of Array.isArray(data) ? data : []) if (isObj(r)) out.set(Number(r.product_id), r);
  return out;
}

// which of these products already have a file for a language, and for what words — a read that fell is a fault, never «no file yet»: Azure would be paid for the same words again
async function storedOf(deps: Deps, ids: number[]): Promise<Map<string, Json>> {
  const out = new Map<string, Json>();
  if (!ids.length) return out;
  const { data, error } = await deps.db.from('seller_voice').select('product_id, lang, text_hash, voice, path, at').in('product_id', ids.slice(0, SCAN));
  if (error) throw new Error('stored ' + (error.code ?? ''));
  for (const r of Array.isArray(data) ? data : []) if (isObj(r)) out.set(String(r.product_id) + ':' + String(r.lang), r);
  return out;
}

const taskText = (row: Json | undefined, lang: string) => String((row ? (lang === 'en' ? row.en : row.ar) : '') ?? '');

async function azureSay(deps: Deps, text: string, voice: string, lang: string): Promise<{ ok: true; bytes: ArrayBuffer } | { ok: false; code: string }> {
  const key = String(deps.env.AZURE_SPEECH_KEY ?? '').trim();
  const region = String(deps.env.AZURE_SPEECH_REGION ?? '').trim();
  if (!key || !/^[a-z0-9]{3,30}$/.test(region)) return { ok: false, code: 'not_linked' };
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), AZURE_MS);
  try {
    const res = await deps.fetch('https://' + region + '.tts.speech.microsoft.com/cognitiveservices/v1', {
      method: 'POST', signal: ctl.signal,
      headers: { 'Ocp-Apim-Subscription-Key': key, 'Content-Type': 'application/ssml+xml', 'X-Microsoft-OutputFormat': 'audio-24khz-48kbitrate-mono-mp3', 'User-Agent': 'ibtekr-ops' },
      body: G.IBSellerVoice.ssml(text, voice, lang),
    });
    if (!res.ok) return { ok: false, code: probeCode(res.status) };
    const bytes = await res.arrayBuffer();
    if (!bytes || bytes.byteLength < 512) return { ok: false, code: 'refused' }; // an empty body is not a file
    return { ok: true, bytes };
  } catch (e) {
    return { ok: false, code: (e as Error)?.name === 'AbortError' ? 'timeout' : 'network' };
  } finally { clearTimeout(t); }
}

/** the lines the page is showing, with their own audio's state and a link to hear it */
async function state(deps: Deps, body: Json): Promise<Response> {
  const V = G.IBSellerVoice;
  const rows = (Array.isArray(body.rows) ? body.rows : []).slice(0, MAX_ROWS).map((r: Json) => ({ id: Number(r?.id), lang: r?.lang === 'en' ? 'en' : 'ar', text: String(r?.text ?? '') })).filter((r: Json) => Number.isInteger(r.id) && r.id > 0);
  const cfg = await settingsOf(deps);
  const say = G.IBSellerSay.clean(cfg.seller);
  const on = V.mayVoice(say);
  const stored = await storedOf(deps, [...new Set(rows.map((r: Json) => r.id))]);
  const out: Json[] = [];
  const sign: string[] = [];
  for (const r of rows) {
    if (!on) { out.push({ id: r.id, lang: r.lang, state: 'off' }); continue; }
    const voice = V.voiceFor(r.lang, say);
    const had = stored.get(r.id + ':' + r.lang) ?? null;
    const s = V.stateOf(had, r.lang, r.text, voice);
    out.push({ id: r.id, lang: r.lang, state: s });
    if (s === 'ok' && had) sign.push(String(had.path));
  }
  if (sign.length) {
    const { data: links } = await deps.db.storage.from(BUCKET).createSignedUrls(sign, VOICE_SIGN_SECONDS);
    const byPath = new Map<string, string>();
    for (const l of Array.isArray(links) ? links : []) if (l && l.path && l.signedUrl) byPath.set(String(l.path), String(l.signedUrl));
    for (const r of out) {
      if (r.state !== 'ok') continue;
      const had = stored.get(r.id + ':' + r.lang);
      const url = had ? byPath.get(String(had.path)) : null;
      if (url) r.url = url; else r.state = 'none'; // a row whose file is gone is no file
    }
  }
  return json(200, { rows: out, voice: on });
}

async function gen(deps: Deps, who: { id: string }, body: Json): Promise<Response> {
  const V = G.IBSellerVoice;
  const cfg = await settingsOf(deps);
  const say = G.IBSellerSay.clean(cfg.seller);
  if (!V.mayVoice(say)) return json(409, { error: 'voice_off' });
  const key = String(deps.env.AZURE_SPEECH_KEY ?? '').trim();
  const region = String(deps.env.AZURE_SPEECH_REGION ?? '').trim();
  if (!key || !/^[a-z0-9]{3,30}$/.test(region)) return json(409, { error: 'not_linked' });
  const cap = V.capOf(cfg.ai);
  if (cap === 0) return json(409, { error: 'cap', used: 0, cap: 0 });
  const force = body.force === true;
  const limit = Math.min(MAX_LIMIT, Math.max(1, Math.trunc(Number(body.limit) || MAX_LIMIT)));
  const only = Array.isArray(body.only) ? body.only.slice(0, MAX_LIMIT).map((r: Json) => ({ id: Number(r?.id), lang: r?.lang === 'en' ? 'en' : 'ar' })).filter((r: Json) => Number.isInteger(r.id) && r.id > 0) : null;

  let tasks: Task[] = [];
  let after = Math.max(0, Math.trunc(Number(body.after) || 0));
  let more = false;
  if (only && only.length) {
    const rows = await linesOf(deps, [...new Set(only.map((o: Json) => o.id))]);
    tasks = only.map((o: Json) => ({ pid: o.id, lang: o.lang, text: taskText(rows.get(o.id), o.lang) }));
  } else {
    const langs = body.lang === 'en' ? ['en'] : body.lang === 'ar' ? ['ar'] : ['ar', 'en'];
    const list = await candidates(deps, langs, after);
    if (list.length) after = Number(list[list.length - 1].product_id);
    more = list.length === SCAN;
    for (const row of list) for (const lang of langs) tasks.push({ pid: Number(row.product_id), lang, text: taskText(row, lang) });
  }

  const stored = await storedOf(deps, [...new Set(tasks.map((t) => t.pid))]);
  let generated = 0, skipped = 0, failed = 0, chars = 0;
  let stop: Json | null = null;

  for (const task of tasks) {
    const voice = V.voiceFor(task.lang, say);
    const had = stored.get(task.pid + ':' + task.lang) ?? null;
    if (!V.needsVoice(had, task.lang, task.text, voice) && !(force && task.text)) { skipped += 1; continue; }
    if (generated >= limit) { more = true; if (!only) after = task.pid - 1; break; } // the row is looked at again next call: its other language is not skipped
    const n = V.charsOf(task.text);
    if (n < 1) { skipped += 1; continue; }
    // the month's characters are reserved before Azure is called (one reservation at a time, a 'cap' row when it is full)
    const { data: take, error: te } = await deps.db.rpc('ai_voice_take', { p_row: { created_by: who.id, voice }, p_chars: n, p_cap: cap, p_throttle: THROTTLE, p_window_minutes: WINDOW });
    if (te) throw new Error('take ' + (te.code ?? ''));
    const t = isObj(take) ? take : {};
    if (t.result === 'busy') { stop = { error: 'busy' }; break; }
    if (t.result === 'cap') { stop = { error: 'cap', used: Number(t.used) || 0, cap }; break; }
    const runId = Number(t.id) || null;
    const said = await azureSay(deps, task.text, voice, task.lang);
    if (!said.ok) {
      failed += 1;
      if (runId) await deps.db.from('ai_runs').update({ status: 'error', error: said.code.slice(0, 40), credits: 0 }).eq('id', runId);
      stop = { error: said.code === 'not_linked' ? 'not_linked' : 'azure', code: said.code };
      break;
    }
    const hash = V.textHash(task.lang, task.text, voice);
    const path = V.pathOf(task.lang, task.pid, hash);
    const up = await deps.db.storage.from(BUCKET).upload(path, said.bytes, { contentType: 'audio/mpeg', upsert: true });
    if (up?.error) {
      failed += 1;
      if (runId) await deps.db.from('ai_runs').update({ status: 'error', error: 'storage', credits: 0 }).eq('id', runId);
      stop = { error: 'storage' };
      break;
    }
    const { error: se } = await deps.db.from('seller_voice').upsert({ product_id: task.pid, lang: task.lang, text_hash: hash, voice, path, chars: n, at: deps.now() }, { onConflict: 'product_id,lang' });
    if (se) {
      failed += 1;
      if (runId) await deps.db.from('ai_runs').update({ status: 'error', error: 'row', credits: 0 }).eq('id', runId);
      stop = { error: 'row' };
      break;
    }
    if (runId) await deps.db.from('ai_runs').update({ status: 'ok' }).eq('id', runId);
    generated += 1; chars += n;
  }

  const { data: used } = await deps.db.rpc('ai_voice_chars_used');
  if (generated > 0) {
    try {
      await deps.db.from('activity_log').insert({ at: deps.now(), actor: who.id, action: 'imagine.seller.voice', entity: 'settings', entity_id: 'seller',
        new_value: { generated, skipped, failed, chars, one: !!(only && only.length) } }); // counts only: never a line
    } catch { /* never blocks the run */ }
  }
  return json(stop ? 409 : 200, { generated, skipped, failed, chars, used: Number(used) || 0, cap, after, more: more && !stop, ...(stop ?? {}) });
}

export async function handler(req: Request, deps: Deps): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json(405, { error: 'method' });
  let args: Json;
  try { args = await req.json(); } catch { return json(400, { error: 'bad_json' }); }
  if (!isObj(args)) return json(400, { error: 'bad_json' });
  const action = String(args.action ?? '');
  if (!['stats', 'state', 'gen'].includes(action)) return json(400, { error: 'action' });
  try {
    if (action === 'gen') {
      const who = await editorOf(req, deps);
      if (!who) return json(403, { error: 'forbidden' });
      return await gen(deps, who, args);
    }
    if (!(await maySee(req, deps))) return json(403, { error: 'forbidden' });
    if (action === 'state') return await state(deps, args);
    const cfg = await settingsOf(deps);
    const cap = G.IBSellerVoice.capOf(cfg.ai);
    const { data, error } = await deps.userDb!(jwtOf(req)!).rpc('seller_voice_stats', { p_cap: cap }); // the caller's own session: the database answers a member, and null to the server's key
    if (error) throw new Error('stats ' + (error.code ?? ''));
    return json(200, { ...(isObj(data) ? data : {}), voice: G.IBSellerVoice.mayVoice(G.IBSellerSay.clean(cfg.seller)) });
  } catch (e) {
    console.error('seller-voice ' + action + ': ' + errText(e));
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
  };
}

if (import.meta.main || 'EdgeRuntime' in globalThis) Deno.serve(async (req) => handler(req, await withVault(realDeps()))); // the key linked from «الربط بالمنصات» lives in Vault (app_azure → AZURE_SPEECH_*), a paused card drops it
