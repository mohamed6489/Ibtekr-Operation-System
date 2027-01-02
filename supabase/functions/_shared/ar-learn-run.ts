// deno-lint-ignore-file no-explicit-any
// «السيستم يتعلّم من المحادثات» — the database side of _shared/ar-learn.js (Safwat 27 Dec 2026 — docs/superpowers/plans/2026-12-27-ar-learn.md,
// the migration 0318). It runs inside the notifications' own round (notify's tick, every 15 minutes — 0056), once a week, behind
// sync_state «ar_learn»: no cron of its own, and no read on a message's path (Safwat's rule — «مافيش cron جديد ولا لفّة أقصر ولا
// قراية تقيلة على كل رسالة»). What it does, once a week, on the auto-reply's own log:
//
//   capture — the questions the engine left for the team (ar_learned — already masked by the engine) and the conversations it handed
//     over and nobody answered (`ar_runs` what = handoff, no message of the team's after it, past the wait). Both with the team's own
//     answer where there is one. Nothing new is written on a message's path; the engine's log is the capture.
//   propose — per question (folded, so two wordings are one case): the answer the team gave, how many times, and how sure it is —
//     a rule, not a model's word (_shared/ar-learn.js: two conversations or more, two identical answers, the reply's keywords catch
//     the question through the engine's own matcher, and nothing in the answer belongs to one customer).
//   route — sure → a new reply (ar_items, `active = true`: a sure reply goes out at once — the owner 28 Dec 07:14, which cancelled 0308's
//     «a new reply goes in stopped») and the row marked
//     added; not sure → the row keeps the proposal and the reasons, and the case goes in the review file for a person or Claude.
//   record — the proposal stays beside the reply it became: when a member saves one from the page, the next run links it
//     (`item_id`) and says whether its words are the proposal's or a correction (outcomeOf). A reply that caught nothing in two
//     weeks is named in the file too.
//
// Claude is not an API the system can call: the automatic part is the file (sync_state «ar_review», which the page downloads) — the
// reviewing is a person or Claude opening it, and the answer comes back through the page («ضيف» / «عدّل» in «السيستم اتعلّم»).
// Nothing here sends a message to anybody, and no phone, address, bank account or link is read for it.
import { LEARN, casesOf, isSure, learnDue, mask, maskLite, outcomeOf, proposeOf, replyRowOf, reviewOf, statsOf, suggestionOf } from './ar-learn.js';

type Json = Record<string, any>;
export type Deps = { db: any; now: () => string };
export const LEARN_KEY = 'ar_learn';
export const REVIEW_KEY = 'ar_review';
export const GAPS_KEY = 'ai_gaps'; // the assistants' own gaps (a count of what they could not answer — never a member's words)
const OPEN_DAYS = 60; // the backlog the file keeps showing until it is decided
const ROWS = 500; // the pending rows one run looks at
const RUNS = 2000; // the week's log rows
const MSGS = 3000; // the messages of those conversations
const CHUNK = 100; // conversations a read asks for
const AGO = 30 * 864e5; // a saved reply is followed for this long
const MAX = LEARN.max; // cases one run works on (the rest of the backlog waits for the next week)

const rows = (r: { data?: unknown }) => (Array.isArray(r?.data) ? r.data as Json[] : []);
const isObj = (v: unknown): v is Json => v !== null && typeof v === 'object' && !Array.isArray(v);
const quiet = (e: unknown) => String((e as Error)?.message ?? 'error').replace(/[^\w: .-]/g, '').slice(0, 200);
/** a conversation's segment → the audience the auto-reply answers (cs_conversations.seg) */
const AUD: Record<string, string> = { customers: 'customers', vendors: 'makers', makers: 'makers', team: 'team' };
const audOf = (seg: unknown) => AUD[String(seg)] || 'customers';

export type LearnCtx = { now: string; nowMs: number; cairo: { day: string }; settings: Record<string, Json> };

/**
 * One week's run. `kept` = the tick's own sync_state rows (decision 21 of the usage plan — one read a tick); without it the guard's
 * row is read here. Returns the counts the tick keeps (sync_state «notify»), or null when the week has not turned yet.
 */
export async function learnBatch(deps: Deps, ctx: LearnCtx, kept?: Map<string, Json> | null): Promise<Json | null> {
  const db = deps.db;
  const ar = isObj(ctx.settings?.ar) ? ctx.settings.ar : {};
  const dict = Array.isArray(ar.dict) ? ar.dict : null;
  // the guard: once every LEARN.days (a row not there = the first run)
  let state: Json | null = null;
  if (kept) { const x = kept.get(LEARN_KEY); state = x && isObj(x.value) ? x.value : null; }
  else { const { data } = await db.from('sync_state').select('value').eq('key', LEARN_KEY).maybeSingle(); state = isObj(data?.value) ? data.value : null; }
  if (!learnDue(ctx.nowMs, state)) return null;

  const week = new Date(ctx.nowMs - LEARN.days * 864e5).toISOString();
  const open = new Date(ctx.nowMs - OPEN_DAYS * 864e5).toISOString();
  // ---------------------------------------------------------------- what the run reads (one bounded read each)
  const [learnedRead, runsRead, itemsRead, gapsRead] = await Promise.all([
    db.from('ar_learned').select('id, aud, message, how, reply, suggestion, status, seen, src, item_id, conversation_id, created_at')
      .eq('status', 'pending').gte('created_at', open).order('created_at', { ascending: false }).limit(ROWS),
    db.from('ar_runs').select('conversation_id, what, code, result, item_id, at').gte('at', week).limit(RUNS),
    db.from('ar_items').select('id, aud, kind, name, spec, active').limit(1000),
    // the gaps row comes with the round's kept rows (notify decision 21 — one read a tick); a run without them asks for it
    kept ? Promise.resolve({ data: kept.get(GAPS_KEY) ?? null }) : db.from('sync_state').select('value').eq('key', GAPS_KEY).maybeSingle(),
  ]);
  if (learnedRead?.error || runsRead?.error) return null; // 0222 / 0318 not there, or the read failed: nothing is judged this week
  const learned = rows(learnedRead);
  const runs = rows(runsRead);
  const items = rows(itemsRead).filter((x) => isObj(x) && ['customers', 'makers', 'team'].includes(String(x.aud)));
  // the conversations to read: the rows the engine left, and the ones it handed over this week
  const convIds = [...new Set(learned.map((x) => String(x.conversation_id ?? '')).concat(runs.filter((r) => String(r.what) === 'handoff').map((r) => String(r.conversation_id ?? ''))).filter(Boolean))];
  const [convRows, messages] = await conversationsAndMessages(deps, convIds);
  // who each conversation is — the «two» of «sure» is two people (review fix); a conversation with nobody known counts for nobody
  const parties: Record<string, string> = {};
  for (const [id, c] of convRows) { const p = c.customer_id ? 'c:' + c.customer_id : c.vendor_id ? 'v:' + c.vendor_id : c.member_id ? 'm:' + c.member_id : ''; if (p) parties[id] = p; }
  // ---------------------------------------------------------------- the cases, and the proposal each one gets
  const cases = casesOf({ learned, messages, runs, settings: ar, items, now: ctx.now, parties }) as Json[];
  const worked: Json[] = cases.slice(0, MAX).map((c) => ({ ...c, p: proposeOf(c, items, dict) as Json })).filter((c) => isObj(c.p));
  const sure = worked.filter((c) => isSure(c.p));
  const unsure = worked.filter((c) => !isSure(c.p));
  const out: Json = { cases: worked.length, sure: sure.length, unsure: unsure.length, added: 0, left: Math.max(0, cases.length - worked.length) };
  // ---------------------------------------------------------------- sure → a new reply, live (Safwat 27 Dec)
  let saved: (Json | null)[] = sure.map(() => null);
  if (sure.length) {
    const base = Math.max(-1, ...items.map((x) => Number(isObj(x.spec) ? x.spec.sort : 0) || 0));
    const insert = sure.map((c, i) => ({ ...replyRowOf(c, c.p, base + 1 + i), created_by: null }));
    const { data, error } = await db.from('ar_items').insert(insert).select('id');
    if (!error) { const made = rows({ data }); saved = sure.map((_, i) => made[i] ?? null); }
  }
  // ---------------------------------------------------------------- the rows: the team's answer, the proposal, the reply it became
  const known = new Map(learned.map((x) => [String(x.id), x]));
  const writes: Json[] = [];
  const fresh: Json[] = [];
  worked.forEach((c, i) => {
    const sg = suggestionOf(c, c.p) as Json | null;
    const sureOne = isSure(c.p);
    const item = sureOne ? saved[sure.indexOf(c)] : null;
    const ids = Array.isArray(c.ids) ? c.ids.map(String).filter((id) => known.has(id)) : [];
    for (const id of ids) {
      const old = known.get(id) as Json;
      writes.push({ id, aud: old.aud, message: old.message, how: old.how, src: old.src ?? 'engine', conversation_id: old.conversation_id ?? null,
        reply: maskLite(c.p.text).slice(0, 1500) || old.reply || null, // a phone in the team's answer never lands in the row (the engine masks its own side)
        suggestion: sg ? { ...sg, saved: sureOne } : (isObj(old.suggestion) ? old.suggestion : {}),
        seen: Math.max(1, Number(c.seen) || 1), status: sureOne ? 'added' : 'pending',
        item_id: item ? String(item.id) : (old.item_id ?? null), ...(sureOne ? { decided_by: null, decided_at: ctx.now } : {}) });
    }
    // a conversation the batch itself caught (no engine row): its own row, so the page shows it and it is not caught twice
    if (!ids.length && !sureOne) {
      fresh.push({ aud: String(c.aud || 'customers'), message: mask(c.question), how: 'ai', src: 'batch', conversation_id: c.conv || null,
        seen: Math.max(1, Number(c.seen) || 1), reply: maskLite(c.p.text).slice(0, 1500) || null, suggestion: sg ? { ...sg, saved: false } : {} });
    }
  });
  if (fresh.length) {
    const { data, error } = await db.from('ar_learned').insert(fresh).select('id');
    if (!error) out.fresh = rows({ data }).length;
  }
  if (writes.length) {
    const { error } = await db.from('ar_learned').upsert(writes, { onConflict: 'id' });
    if (error) out.write_error = String(error.code ?? 'error');
    out.added = writes.filter((x) => x.status === 'added').length;
  }
  // ---------------------------------------------------------------- the review file: what a person or Claude answers
  const added = await followSaved(deps, ctx, week);
  const stats = statsOf({ runs, messages });
  const gaps = gapList(isObj(gapsRead?.data?.value) ? gapsRead.data.value : null);
  const review = reviewOf({ at: ctx.now, cases: worked, stats, added, gaps }) as { text: string; n: number };
  const value = { at: ctx.now, md: review.text, n: review.n, sure: sure.length, unsure: unsure.length, added: out.added, stats, gaps: gaps.length };
  await db.from('sync_state').upsert({ key: REVIEW_KEY, value, updated_at: ctx.now }, { onConflict: 'key' });
  // the week's own beat — what the next run reads as «last time»
  const beat = { at: ctx.now, cases: out.cases, sure: out.sure, unsure: out.unsure, added: out.added, review: review.n };
  await db.from('sync_state').upsert({ key: LEARN_KEY, value: beat, updated_at: ctx.now }, { onConflict: 'key' });
  // the bell: counts only — never a question, never a name (the file and the page carry the words)
  try {
    await db.rpc('ai_agent_note_add', {
      p_agent: 'cs', p_kind: out.unsure ? 'alert' : 'info', p_ref: 'ar-learn',
      p_title: 'السيستم اتعلّم ' + out.cases + ' سؤال — ' + out.unsure + ' محتاج قرار',
      p_body: 'الأسبوع ده: ' + out.cases + ' سؤال من المحادثات. ' + out.sure + ' رد اتحفظ لوحده وشغّال (اقفله من الصفحة لو مش موافق)، و' + out.unsure
        + ' محتاج قرار في ملف المراجعة. المحادثات اللي اتحوّلت للفريق: ' + (stats.handed ?? 0) + ' — الفريق رد على ' + (stats.answered ?? 0)
        + (stats.mins == null ? '' : '، في ' + stats.mins + ' دقيقة في المتوسط') + '.',
      p_link: 'autoreply-customers', p_perm: null,
    });
  } catch (e) { console.error('ar-learn note: ' + quiet(e)); }
  return { ...out, review: review.n, stats };
}

/** the conversations' own rows and their messages — a chunk at a time (the ids are the run's, never the whole table) */
async function conversationsAndMessages(deps: Deps, ids: string[]): Promise<[Map<string, Json>, Json[]]> {
  const db = deps.db; const convs = new Map<string, Json>(); const messages: Json[] = [];
  for (let i = 0; i < ids.length; i += CHUNK) {
    const part = ids.slice(i, i + CHUNK);
    const [c, m] = await Promise.all([
      db.from('cs_conversations').select('id, seg, channel, status, customer_id, vendor_id, member_id').in('id', part).limit(CHUNK),
      db.from('cs_messages').select('conversation_id, kind, text, created_at').in('conversation_id', part).in('kind', ['in', 'out', 'auto'])
        .order('created_at', { ascending: true }).limit(MSGS),
    ]);
    for (const x of rows(c)) convs.set(String(x.id), x);
    for (const x of rows(m)) messages.push(x);
  }
  // the audience of a conversation travels with its messages (a conversation with no row is a customer's)
  const withAud = messages.map((x) => ({ ...x, aud: audOf(convs.get(String(x.conversation_id))?.seg) }));
  return [convs, withAud];
}

/**
 * The replies the batch saved before: how many messages each one caught since (ar_runs.item_id), and whether its words are the
 * proposal's or a member's correction. The file names the ones that caught nothing — a reply that answers nobody is a keyword to fix.
 */
async function followSaved(deps: Deps, ctx: LearnCtx, since: string): Promise<Json[]> {
  const db = deps.db;
  const { data, error } = await db.from('ar_learned').select('id, message, reply, suggestion, item_id, created_at')
    .eq('status', 'added').not('item_id', 'is', null).gte('created_at', new Date(ctx.nowMs - AGO).toISOString())
    .order('created_at', { ascending: false }).limit(100);
  if (error) return [];
  const list = rows({ data });
  if (!list.length) return [];
  const ids = [...new Set(list.map((x) => String(x.item_id)))];
  const { data: used } = await db.from('ar_runs').select('item_id').in('item_id', ids).gte('at', since).limit(RUNS);
  const count = new Map<string, number>();
  for (const r of rows({ data: used })) count.set(String(r.item_id), (count.get(String(r.item_id)) || 0) + 1);
  const { data: items } = await db.from('ar_items').select('id, name, spec').in('id', ids).limit(100);
  const byId = new Map(rows({ data: items }).map((x) => [String(x.id), x]));
  return list.map((x) => {
    const item = byId.get(String(x.item_id)) as Json | undefined;
    return { id: String(x.id), name: String(item?.name ?? x.message ?? ''), matched: count.get(String(x.item_id)) || 0,
      fixed: item ? outcomeOf(isObj(x.suggestion) ? x.suggestion : {}, item) === 'added_fixed' : false };
  });
}

/** the assistants' gaps as the file reads them: [{ agent, kinds: [..], n, last }] (a count — no question, no member) */
function gapList(state: Json | null): Json[] {
  const list = isObj(state) && Array.isArray(state.list) ? state.list : [];
  const cut = Date.now() - AGO;
  return list.filter((x) => isObj(x) && Date.parse(String(x.last ?? '')) >= cut).slice(0, 10)
    .map((x) => ({ agent: String(x.agent ?? ''), kinds: Array.isArray(x.kinds) ? x.kinds.map(String).slice(0, 6) : [], n: Number(x.n) || 1, last: String(x.last ?? '') }));
}

/**
 * An assistant of the system answered with a figure and had no data behind it (ai-content's refusal, 26 Dec) — the one unsure case
 * of the assistants' own chats. Only the gap is kept: which assistant and which kinds it would have needed, a count and a date. Never
 * the member's question and never his name (Safwat's rule for a review file: no phone, no address, no bank account — and a member's
 * question is not the team's to read). The week's file says it in one line; the fix is a rule or a knowledge row, not a reply.
 */
export async function noteAssistantGap(deps: Deps, agent: string, kinds: string[], now: string): Promise<void> {
  const key = String(agent || '').replace(/[^a-z0-9_-]/gi, '').slice(0, 40); if (!key) return;
  const { data } = await deps.db.from('sync_state').select('value').eq('key', GAPS_KEY).maybeSingle();
  const list = gapList(isObj(data?.value) ? data.value : null);
  const had = list.find((x) => x.agent === key);
  const mine = [...new Set((Array.isArray(kinds) ? kinds : []).map((k) => String(k)).filter(Boolean))].slice(0, 6);
  if (had) { had.n += 1; had.last = now; had.kinds = [...new Set(had.kinds.concat(mine))].slice(0, 6); }
  else list.unshift({ agent: key, kinds: mine, n: 1, last: now });
  await deps.db.from('sync_state').upsert({ key: GAPS_KEY, value: { at: now, list: list.slice(0, 10) }, updated_at: now }, { onConflict: 'key' });
}
