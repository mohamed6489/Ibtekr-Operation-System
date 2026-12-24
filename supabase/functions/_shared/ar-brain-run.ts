// deno-lint-ignore-file no-explicit-any
// «الرد الآلي»: Claude reads what the system did not understand and teaches it (docs/superpowers/plans/2026-12-23-autoreply-customers.md
// decisions 21–31) — the side that books the day's money, calls him and writes what was learned. What he is asked and what of his answer is
// taken is pure: _shared/ar-brain.js.
//   askBrain   a customer's message (ar-run.ts)             → the verdict, or why he did not read it
//   learnFrom  the phrase on the reply it was · a new reply → the item the line is logged on
//   brainTick  the questions the team answered itself (cs-auto's tick — public.ar_brain_due) → a suggestion in «السيستم اتعلّم», once a question
//   tryBrain   «شوف رد Claude» of «جرّب المحادثة» (a member) → what he would do: nothing is sent, nothing is learned
// Only the customers', only on the switch settings «ar».unk.ext, and never past settings «ar».unk.day dollars of a Cairo day (ar_brain_start
// books the most a call can cost before it runs). ai_runs keeps the model, the tokens, the cost and the act — never a word a customer wrote.
// Nothing here logs a text, a phone or a key.
import Anthropic from 'npm:@anthropic-ai/sdk@1.3.0';
import { aiSettings, costOf, FALLBACK, PRICES, readAnswer, usageOf } from './ai-content.js';
import { claudeParams, routeOf } from './ai-routing.js';
import { askRequest, cleanAsk, cleanTeam, listFor, reserveOf, teamRequest } from './ar-brain.js';
import { vaultEnv } from './secrets.js';
import { quiet, type Deps } from './cs-auto-run.ts';
import './ar-engine.js';

type Json = Record<string, any>;
export type Learned = { phrase: string; item: string }[];
export type Line = { me: boolean; text: string };
const E = (globalThis as any).IBArEngine;
// (plain JavaScript modules: their optional lists have no element type of their own)
const readAsk = cleanAsk as unknown as (json: Json, ctx: Json) => Json; const readTeam = cleanTeam as unknown as (json: Json, ctx: Json) => Json;
const isObj = (v: unknown): v is Json => v !== null && typeof v === 'object' && !Array.isArray(v);
const rows = (r: { data?: unknown }) => (Array.isArray(r?.data) ? r.data as Json[] : []);

/** «المساعد الخارجي» on the page: read by the customers' messages only (decision 30) */
export const brainOn = (s: Json): boolean => isObj(s?.unk) && s.unk.ext === true;
/** the most a Cairo day may cost, in dollars («الحد في اليوم») */
export const DAY_USD = 1; const DAY_MAX = 20;
export const dayCapOf = (s: Json): number => { const n = Number(isObj(s?.unk) ? s.unk.day : NaN); return Number.isFinite(n) && n > 0 ? Math.min(DAY_MAX, n) : DAY_USD; };
/** «يضيف اللي اتعلّمه لوحده» — off = every phrase and reply waits for «ضيف» in «السيستم اتعلّم» */
export const learnsItself = (s: Json): boolean => !(isObj(s?.unk) && s.unk.learn === false);
/** new replies a day (decision 25) — the ones after wait for «ضيف» */
export const REPLIES_A_DAY = 5;
const TRY_THROTTLE = 20; // «شوف رد Claude» of one member in ten minutes

let sdk: Anthropic | null = null; let sdkKey = '';
const callClaude = async (key: string, params: Json): Promise<Json> => {
  if (!sdk || sdkKey !== key) { sdk = new Anthropic({ apiKey: key, timeout: 40_000, maxRetries: 0 }); sdkKey = key; }
  return await sdk.beta.messages.create(params as any) as unknown as Json;
};
const statusOf = (e: unknown): number | null => (typeof (e as Json)?.status === 'number' ? (e as Json).status as number : null);
/** once more after a «busy» answer only: a call with no answer (a timeout) may have run and been paid for */
async function send(deps: Deps, key: string, params: Json): Promise<Json> {
  const f = deps.claude ?? ((p: Json) => callClaude(key, p));
  try { return await f(params); }
  catch (e) {
    const st = statusOf(e); if (!(st === 429 || (st !== null && st >= 500))) throw e;
    await (deps.sleep ?? ((ms: number) => new Promise<void>((ok) => setTimeout(ok, ms))))(2000); return await f(params);
  }
}
const modelId = (v: unknown) => (typeof v === 'string' ? v.toLowerCase().replace(/[^a-z0-9.-]/g, '').slice(0, 60) : '') || null;

type Ask = { source: 'chat' | 'template' | 'tool'; by?: string | null; day: number; build: (r: { model: string; effort: string }) => Json; clean: (answer: Json) => Json };
/** one call on its ai_runs row: the key, the model of the command «autoreply», the day's money booked, the answer cleaned → { out } or { why } */
async function call(deps: Deps, a: Ask): Promise<{ out: Json; cost: number } | { why: string }> {
  const db = deps.db; const env = await vaultEnv(db, deps.env) as Record<string, string | undefined>;
  const key = String(env.ANTHROPIC_API_KEY ?? '').trim(); if (!key) return { why: 'off' };
  const { data: airow } = await db.from('settings').select('data').eq('section', 'ai').maybeSingle(); const ai: Json = isObj(airow?.data) ? airow.data : {};
  const base = aiSettings(ai, env); const route = routeOf(ai, 'autoreply', base); const request = a.build({ model: route.model, effort: route.effort });
  const price = (PRICES as Record<string, number[]>)[route.model] ?? [5, 25]; const reserve = reserveOf(request, [price[0], price[1]]);
  const { data: booked, error } = await db.rpc('ar_brain_start', { p_row: { source: a.source, model: route.model, label: 'الرد الآلي', ...(a.by ? { created_by: a.by } : {}) },
    p_day: a.day, p_month: base.cap, p_reserve: reserve, p_throttle: a.by ? TRY_THROTTLE : null });
  if (error || !isObj(booked)) { console.error('ar brain start: ' + (error?.code ?? 'rpc')); return { why: 'busy' }; }
  if (booked.result !== 'ok') return { why: booked.result === 'day' ? 'cap' : booked.result === 'cap' ? 'month' : 'busy' };
  const id = Number(booked.id); const done = async (row: Json) => { const { error: e } = await db.from('ai_runs').update(row).eq('id', id); if (e) console.error('ar brain run: ' + (e.code ?? 'update')); };
  let msg: Json;
  try { msg = await send(deps, key, claudeParams({ ...FALLBACK, ...request })); }
  catch (e) {
    // no answer at all (a timeout, the network) keeps what was booked: the call may have run. A refusal by status cost nothing
    const status = statusOf(e);
    console.error('ar brain: ' + (status ?? 'no answer'));
    await done({ status: 'error', error: status === 401 || status === 403 ? 'not_configured' : 'ai_error', ...(status === null ? {} : { cost_usd: 0 }) });
    return { why: status === 401 || status === 403 ? 'off' : 'error' };
  }
  const model = modelId(msg.model) ?? route.model; const u = usageOf(msg.usage); const cost = costOf(model, msg.usage);
  const spent = { model, input_tokens: u.input, output_tokens: u.output, cache_read_tokens: u.cacheRead, cache_write_tokens: u.cacheWrite, cost_usd: cost };
  const answer = readAnswer(msg);
  if (answer.status !== 'ok') { await done({ ...spent, status: answer.status === 'refused' ? 'refused' : 'error', error: answer.status === 'refused' ? 'refused' : 'ai_error' }); return { why: answer.status === 'refused' ? 'refused' : 'error' }; }
  let out: Json; try { out = a.clean(answer.json as Json); } catch (e) { console.error('ar brain clean: ' + quiet(e)); await done({ ...spent, status: 'error', error: 'ai_error' }); return { why: 'error' }; }
  await done({ ...spent, status: 'ok', output: { act: String(out.act ?? out.t ?? ''), ...(out.why ? { why: String(out.why) } : {}) } });
  return { out, cost };
}

/** the customer's own name out of a text (every word of it) — «عميل واتساب» and the like are nobody's name */
export function hideName(text: string, name: unknown): string {
  const M = (globalThis as any).IBArMatch; const n = String(name ?? '').trim(); if (!n || /^(عميل|زائر)(\s|$)/.test(n)) return text;
  const own = new Set(M.norm(n).split(' ').filter((w: string) => w.length >= 3)); if (!own.size) return text;
  return text.split(/(\s+)/).map((w) => (own.has(M.norm(w.replace(/[^\p{L}\p{N}]+/gu, ''))) ? '•••' : w)).join('');
}
/** a line of the conversation as Claude may read it: masked, without the name — an address or a phone alone says nothing to him */
export function lineFor(text: unknown, name: unknown): string {
  const t = String(text ?? '').trim(); if (!t || (globalThis as any).IBArMatch.info(t)) return '';
  return hideName(E.mask(t), name);
}

export type Question = { s: Json; items: Json[]; learned: Learned; said: string; history?: Line[]; en: boolean };
/** what a customer's message needs, checked (cleanAsk) — or why he didn't read it: off · cap · month · busy · refused · error */
export async function askBrain(deps: Deps, q: Question, how: { source?: 'chat' | 'tool'; by?: string | null } = {}): Promise<{ verdict: Json | null; why: string | null; cost?: number }> {
  const list = listFor(q.items); if (!list.length) return { verdict: null, why: 'off' };
  const dict = Array.isArray(q.s?.dict) ? q.s.dict : [];
  const r = await call(deps, { source: how.source ?? 'chat', by: how.by ?? null, day: dayCapOf(q.s), build: ({ model, effort }) => askRequest({ model, effort, said: q.said, history: q.history ?? [], list }) as Json,
    clean: (json) => readAsk(json, { list, items: q.items, said: q.said, en: q.en, learned: q.learned, dict }) });
  return 'why' in r ? { verdict: null, why: r.why } : { verdict: r.out, why: null, cost: r.cost };
}

// ---------------------------------------------------------------- what is learned (decision 25)
/** a reply of Claude's as the page keeps one: its sign (`by`) and the replies it was taken from (`from`) stay on it until somebody looks at it */
export const specOf = (v: Json): Json => ({ el: '', d: null, modes: [], keys: v.words, keysEn: v.wordsEn, text: v.text, textEn: v.textEn, choices: [], first: false, gen: false, file: false, how: 'both', mgr: true, team: '',
  after: { act: 'none', team: 'ops', tk: 'مشكلة عميل' }, timing: { mode: 'instant', n: 30, unit: 'm' }, approval: { on: false, roles: [], level: 'manager', timeout: 15, after: [], channels: [] },
  by: 'claude', from: Array.isArray(v.from) ? v.from.slice(0, 6) : [] });

/** «السيستم اتعلّم»: one open row a message — the suggestion waits there for «ضيف» */
async function keep(deps: Deps, r: { message: string; reply?: string; suggestion: Json; conv: string | null }): Promise<void> {
  const message = r.message.trim().slice(0, 500); if (!message) return;
  const had = rows(await deps.db.from('ar_learned').select('id').eq('aud', 'customers').eq('status', 'pending').eq('message', message).limit(1));
  if (had.length) return;
  const { error } = await deps.db.from('ar_learned').insert({ aud: 'customers', message, how: 'ext', ...(r.reply ? { reply: r.reply.slice(0, 1500) } : {}), suggestion: r.suggestion, conversation_id: r.conv });
  if (error) console.error('ar brain keep: ' + (error.code ?? 'insert'));
}
const words = (L: string[]) => ({ words: L.filter((w) => /[؀-ۿ]/.test(w)), wordsEn: L.filter((w) => !/[؀-ۿ]/.test(w)) });

/**
 * match: each phrase on the reply it was (ar_phrase_learn) · answer: a new reply (ar_reply_learn — `row` is it as the engine reads one), or a
 * suggestion when the day's five are in, no word of it is clear alone, or the page keeps the learning for «ضيف». Never stops the reply itself.
 */
export async function learnFrom(deps: Deps, q: Question, v: Json, conv: string | null): Promise<{ row: Json | null }> {
  const db = deps.db; const auto = learnsItself(q.s);
  try {
    if (v.act === 'match' && Array.isArray(v.words) && v.words.length) {
      if (auto) { for (const w of v.words) { const { error } = await db.rpc('ar_phrase_learn', { p_phrase: w, p_item: v.item }); if (error) console.error('ar learn: ' + (error.code ?? 'rpc')); } }
      else await keep(deps, { message: q.said, conv, suggestion: { t: 'kw', by: 'claude', rule: String(q.items.find((r) => r.id === v.item)?.name ?? '').slice(0, 80), item: v.item, ...words(v.words) } });
    } else if (v.act === 'answer') {
      const spec = specOf(v);
      if (auto && (v.words.length || v.wordsEn.length)) {
        const { data: id, error } = await db.rpc('ar_reply_learn', { p_name: v.name, p_spec: spec, p_max: REPLIES_A_DAY });
        if (error) console.error('ar learn reply: ' + (error.code ?? 'rpc'));
        if (typeof id === 'string' && id) return { row: { ...spec, id, to: 'customers', kind: 'reply', name: v.name, on: true } };
      }
      await keep(deps, { message: q.said, conv, reply: v.text, suggestion: { t: 'new', by: 'claude', kind: 'reply', el: '', name: v.name, words: v.words, wordsEn: v.wordsEn, text: v.text, textEn: v.textEn, from: spec.from } });
    }
  } catch (e) { console.error('ar learn: ' + quiet(e)); }
  return { row: null };
}

// ---------------------------------------------------------------- the team's own answers (decision 27)
const TICK_MAX = 3; const ANSWER_MS = 10 * 60_000; const TICK_DAYS = 3;
/** the phrases learned for one people (`item` = the reply each means) and the ones the team took off, the newest first — the API gives a thousand
 *  rows at a time, and a phrase left out would be one it had learned and doesn't know */
export async function phraseBook(db: any, aud: string): Promise<{ learned: Learned; dismissed: string[] }> {
  const P: Json[] = [];
  for (let i = 0; i < 4000; i += 1000) {
    const r = rows(await db.from('ai_phrases').select('phrase, meaning, status').eq('aud', aud).in('status', ['learned', 'dismissed']).order('id', { ascending: false }).range(i, i + 999));
    P.push(...r); if (r.length < 1000) break;
  }
  return { learned: P.filter((r) => r.status === 'learned' && r.meaning).map((r) => ({ phrase: String(r.phrase ?? ''), item: String(r.meaning) })), dismissed: P.filter((r) => r.status === 'dismissed').map((r) => String(r.phrase ?? '')) };
}
/** the customers' items and learned phrases as arInbound reads them */
export async function customersBook(deps: Deps): Promise<{ items: Json[]; learned: Learned; dismissed: string[] }> {
  const items = rows(await deps.db.from('ar_items').select('id, aud, kind, name, spec, active').eq('aud', 'customers').eq('active', true).limit(1000))
    .map((r) => ({ ...(isObj(r.spec) ? r.spec : {}), id: String(r.id), to: r.aud, kind: r.kind, name: String(r.name ?? ''), on: r.active !== false }));
  return { items, ...(await phraseBook(deps.db, 'customers')) };
}
/** cs-auto's tick: questions of the last three days the system couldn't answer and a member did — read once each, on half of the day's money */
export async function brainTick(deps: Deps): Promise<{ read: number; kept: number }> {
  const db = deps.db; const out = { read: 0, kept: 0 }; const nowMs = Date.parse(deps.now());
  // one question to the database — the same one that called this tick (cs_auto_due): nothing waiting = nothing read
  const { data: due } = await db.rpc('ar_brain_due'); if (due !== true) return out;
  const { data: srow } = await db.from('settings').select('data').eq('section', 'ar').maybeSingle(); const s: Json = isObj(srow?.data) ? srow.data : {};
  if (!brainOn(s) || !(s.live === true || (Array.isArray(s.liveFor) && s.liveFor.includes('customers')))) return out;
  const since = new Date(nowMs - TICK_DAYS * 864e5).toISOString();
  const asked = rows(await db.from('ar_learned').select('id, message, conversation_id, suggestion, created_at').eq('aud', 'customers').eq('status', 'pending').in('how', ['human', 'menu']).gte('created_at', since).order('created_at').limit(200))
    .filter((r) => r.conversation_id && !(isObj(r.suggestion) && r.suggestion.t));
  if (!asked.length) return out;
  let book: Awaited<ReturnType<typeof customersBook>> | null = null;
  for (const r of asked) {
    if (out.read >= TICK_MAX) break;
    const L = rows(await db.from('cs_messages').select('text, created_at').eq('conversation_id', r.conversation_id).eq('kind', 'out').gt('created_at', r.created_at).order('created_at').limit(10));
    const first = L.length ? Date.parse(String(L[0].created_at)) : NaN; if (!Number.isFinite(first) || nowMs - first < ANSWER_MS) continue;
    const { data: cv } = await db.from('cs_conversations').select('customer_id').eq('id', r.conversation_id).maybeSingle();
    const { data: cu } = isObj(cv) && cv.customer_id ? await db.from('cs_customers').select('name').eq('id', cv.customer_id).maybeSingle() : { data: null };
    const name = isObj(cu) ? cu.name : '';
    const reply = L.filter((m) => Date.parse(String(m.created_at)) - first <= ANSWER_MS).slice(0, 3).map((m) => lineFor(m.text, name)).filter(Boolean).join('\n');
    const put = async (suggestion: Json, text = '') => { await db.from('ar_learned').update({ suggestion, ...(text ? { reply: text.slice(0, 1500) } : {}) }).eq('id', r.id).eq('status', 'pending'); };
    const about = isObj(r.suggestion) && typeof r.suggestion.about === 'string' ? { about: r.suggestion.about } : {};
    if (reply.replace(/[•\s]/g, '').length < 6) { await put({ t: 'none', by: 'claude', ...about }); continue; } // a picture, a number or «تمام»: nothing to keep
    book ??= await customersBook(deps); const b = book; const list = listFor(b.items); const dict = Array.isArray(s.dict) ? s.dict : []; const said = lineFor(r.message, name);
    if (!said) { await put({ t: 'none', by: 'claude', ...about }); continue; } // (an address or a phone: not his to read — decision 22)
    out.read++;
    const a = await call(deps, { source: 'template', day: dayCapOf(s) / 2, build: ({ model, effort }) => teamRequest({ model, effort, said, reply, list }) as Json,
      clean: (json) => readTeam(json, { list, items: b.items, said, learned: b.learned, dict }) });
    if ('why' in a) { if (['off', 'cap', 'month', 'busy'].includes(a.why)) break; await put({ t: 'none', by: 'claude', ...about }, reply); continue; }
    await put({ ...a.out, ...about }, reply); if (a.out.t !== 'none') out.kept++;
  }
  return out;
}

// ---------------------------------------------------------------- «شوف رد Claude» (decision 28)
/** a member's try of a message on the page — a real call on the same day's money; nothing is sent, nothing is learned */
export async function tryBrain(deps: Deps, text: string, by: string): Promise<Json> {
  const { data: srow } = await deps.db.from('settings').select('data').eq('section', 'ar').maybeSingle(); const s: Json = isObj(srow?.data) ? srow.data : {};
  const said = lineFor(String(text ?? '').slice(0, 500), ''); if (!said) return { result: 'empty' }; // (an address or a phone isn't his to read here either)
  const b = await customersBook(deps); const en = !!(globalThis as any).IBArMatch?.isEn?.(text);
  const r = await askBrain(deps, { s, items: b.items, learned: b.learned, said, en }, { source: 'tool', by });
  const v = r.verdict; if (!v) return { result: 'no', why: r.why };
  const nameOf = (id: unknown) => String(b.items.find((x) => x.id === id)?.name ?? '');
  return { result: 'ok', act: v.act, cost_usd: r.cost ?? 0,
    ...(v.act === 'match' ? { item: v.item, name: nameOf(v.item), words: v.words } : {}), ...(v.act === 'choose' ? { items: (v.items as string[]).map((id) => ({ id, name: nameOf(id) })) } : {}),
    ...(v.act === 'answer' ? { text: v.text, textEn: v.textEn, name: v.name, words: [...v.words, ...v.wordsEn], from: (v.from as string[]).map(nameOf).filter(Boolean) } : {}),
    ...(v.act === 'team' && v.about ? { about: v.about } : {}), ...(v.why ? { why: v.why } : {}) };
}
