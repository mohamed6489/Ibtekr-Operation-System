// seller-voice: the «البائع الذكي»'s audio (Safwat 27 Dec — brief «brief-azure-voice.md» §3; docs/superpowers/plans/2026-12-26-smart-seller.md
// «التاسك 5»). One file per line, made once on the server, kept in the private bucket «seller-voice» and served by `imagine` as a signed
// link — a visitor's page never calls Azure.
//   POST { action: 'stats' } → seller_voice_stats(p_cap): the lines that have audio, the month's characters, the cap.
//   POST { action: 'gen', lang?: 'ar' | 'en' | 'both', limit?: 1..20, after?: product id, force?: true }
//        → { generated, skipped, failed, chars, used, cap, after, more }. The page calls it in a row (each call continues after the last
//        product it saw), so 2,996 lines are made in batches of a few, with the month's cap checked before every call to Azure.
// The caller is an editor of «تخيّل» (imagine_can_edit on their own JWT); the key is Azure's, from app_secret_env (AZURE_SPEECH_KEY /
// AZURE_SPEECH_REGION), and it never leaves this function: not in an answer, not in a log, not in the file's name.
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
const SCAN = 200;      // candidates read a call (PostgREST pages at 1,000 — 200 keeps the ids' filter short)
const MAX_LIMIT = 20;  // lines made a call: Azure's answer + the upload fit inside the function's own timeout
const THROTTLE = 120;  // reservations a caller a window (the video tools' own shape)
const WINDOW = 10;
const LINE_COLS = 'product_id, ar, en, updated_at';

async function editorOf(req: Request, deps: Deps): Promise<{ id: string } | null> {
  const jwt = /^Bearer\s+(\S+)$/i.exec(req.headers.get('authorization') ?? '')?.[1];
  if (!jwt || !deps.userDb || !deps.userId) return null;
  const { data, error } = await deps.userDb(jwt).rpc('imagine_can_edit');
  if (error || data !== true) return null;
  const id = await deps.userId(jwt);
  return id ? { id } : null;
}

async function settingsOf(deps: Deps): Promise<{ seller: Json; ai: Json }> {
  const { data, error } = await deps.db.from('settings').select('section, data').in('section', ['seller', 'ai']);
  if (error) throw new Error('settings ' + (error.code ?? ''));
  const by: Json = {}; for (const r of Array.isArray(data) ? data : []) by[r.section] = isObj(r.data) ? r.data : {};
  return { seller: by.seller ?? {}, ai: by.ai ?? {} };
}

// the lines to consider: published products that have a line, in product order, after the last id the page saw
async function candidates(deps: Db, langs: string[], after: number): Promise<Json[]> {
  let q = deps.db.from('product_seller_lines').select(LINE_COLS).gt('product_id', after).order('product_id', { ascending: true }).limit(SCAN);
  if (langs.length === 1) q = q.not(langs[0] === 'en' ? 'en' : 'ar', 'is', null); // only the lines that language has
  const { data, error } = await q;
  if (error) throw new Error('lines ' + (error.code ?? ''));
  return (Array.isArray(data) ? data : []).filter(isObj);
}

// which of these products already have a file for a language, and for what words
async function storedOf(deps: Db, ids: number[]): Promise<Map<string, Json>> {
  const out = new Map<string, Json>();
  if (!ids.length) return out;
  const { data } = await deps.db.from('seller_voice').select('product_id, lang, text_hash, voice, at').in('product_id', ids.slice(0, 200));
  for (const r of Array.isArray(data) ? data : []) if (isObj(r)) out.set(String(r.product_id) + ':' + String(r.lang), r);
  return out;
}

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
  const langs = body.lang === 'en' ? ['en'] : body.lang === 'ar' ? ['ar'] : ['ar', 'en'];
  const limit = Math.min(MAX_LIMIT, Math.max(1, Math.trunc(Number(body.limit) || MAX_LIMIT)));
  const after = Math.max(0, Math.trunc(Number(body.after) || 0));
  const force = body.force === true;

  const list = await candidates(deps.db, langs, after);
  const stored = await storedOf(deps.db, list.map((r) => Number(r.product_id)));
  let generated = 0, skipped = 0, failed = 0, chars = 0, last = after, more = false, stop: Json | null = null;

  for (const row of list) {
    const pid = Number(row.product_id); last = pid;
    for (const lang of langs) {
      const text = String((lang === 'en' ? row.en : row.ar) ?? '');
      const voice = V.voiceFor(lang, say);
      const had = stored.get(pid + ':' + lang) ?? null;
      if (!V.needsVoice(had, lang, text, voice) && !(force && text)) { skipped += 1; continue; }
      if (generated >= limit) { more = true; last = pid - 1; break; } // the row is looked at again next call: its other language is not skipped
      const n = V.charsOf(text);
      if (n < 1) { skipped += 1; continue; }
      // the month's characters are reserved before Azure is called (one reservation at a time, a 'cap' row when it is full)
      const { data: take, error: te } = await deps.db.rpc('ai_voice_take', { p_row: { created_by: who.id, voice }, p_chars: n, p_cap: cap, p_throttle: THROTTLE, p_window_minutes: WINDOW });
      if (te) throw new Error('take ' + (te.code ?? ''));
      const t = isObj(take) ? take : {};
      if (t.result === 'busy') { stop = { error: 'busy' }; break; }
      if (t.result === 'cap') { stop = { error: 'cap', used: Number(t.used) || 0, cap }; break; }
      const runId = Number(t.id) || null;
      const said = await azureSay(deps, text, voice, lang);
      if (!said.ok) {
        failed += 1;
        if (runId) await deps.db.from('ai_runs').update({ status: 'error', error: said.code.slice(0, 40), credits: 0 }).eq('id', runId);
        stop = { error: said.code === 'not_linked' ? 'not_linked' : 'azure', code: said.code };
        break;
      }
      const hash = V.textHash(lang, text, voice);
      const path = V.pathOf(lang, pid, hash);
      const up = await deps.db.storage.from(BUCKET).upload(path, said.bytes, { contentType: 'audio/mpeg', upsert: true });
      if (up?.error) {
        failed += 1;
        if (runId) await deps.db.from('ai_runs').update({ status: 'error', error: 'storage', credits: 0 }).eq('id', runId);
        stop = { error: 'storage' };
        break;
      }
      const { error: se } = await deps.db.from('seller_voice').upsert({ product_id: pid, lang, text_hash: hash, voice, path, chars: n, at: deps.now() }, { onConflict: 'product_id,lang' });
      if (se) {
        failed += 1;
        if (runId) await deps.db.from('ai_runs').update({ status: 'error', error: 'row', credits: 0 }).eq('id', runId);
        stop = { error: 'row' };
        break;
      }
      if (runId) await deps.db.from('ai_runs').update({ status: 'ok' }).eq('id', runId);
      generated += 1; chars += n;
    }
    if (stop || more) break;
  }

  const { data: used } = await deps.db.rpc('ai_voice_chars_used');
  if (generated > 0) {
    try {
      await deps.db.from('activity_log').insert({ at: deps.now(), actor: who.id, action: 'imagine.seller.voice', entity: 'settings', entity_id: 'seller',
        new_value: { generated, skipped, failed, chars, lang: langs.join('+') } }); // counts only: never a line
    } catch { /* never blocks the run */ }
  }
  return json(stop ? 409 : 200, { generated, skipped, failed, chars, used: Number(used) || 0, cap, after: last, more, ...(stop ?? {}) });
}

export async function handler(req: Request, deps: Deps): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json(405, { error: 'method' });
  let args: Json;
  try { args = await req.json(); } catch { return json(400, { error: 'bad_json' }); }
  if (!isObj(args)) return json(400, { error: 'bad_json' });
  const action = String(args.action ?? '');
  if (!['stats', 'gen'].includes(action)) return json(400, { error: 'action' });
  try {
    const who = await editorOf(req, deps);
    if (!who) return json(403, { error: 'forbidden' });
    if (action === 'stats') {
      const cfg = await settingsOf(deps);
      const cap = G.IBSellerVoice.capOf(cfg.ai);
      const { data, error } = await deps.db.rpc('seller_voice_stats', { p_cap: cap });
      if (error) throw new Error('stats ' + (error.code ?? ''));
      return json(200, { ...(isObj(data) ? data : {}), voice: G.IBSellerVoice.mayVoice(G.IBSellerSay.clean(cfg.seller)) });
    }
    return await gen(deps, who, args);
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
