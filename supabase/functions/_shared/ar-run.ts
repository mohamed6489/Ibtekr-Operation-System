// deno-lint-ignore-file no-explicit-any
// «الرد الآلي»'s runner (docs/superpowers/plans/2026-12-06-autoreply-live.md phase 3 — decisions 14–18): one inbound message on a
// customers' / makers' / team's conversation → the pure engine (_shared/ar-engine.js) decides → this writes what it says.
//   The master switch `settings` «ar».live off (the default) = the decision is only logged: one `ar_runs` row with `what` it would have done,
//   `result = 'skipped'`, `code = 'off'` (its own reason in meta.code) — nothing sent, no state, nothing learnt (decision 15).
//   `liveFor` (decision 24 — Safwat 6 Dec): the switch on for some of customers / makers / team only — the makers first, the rest logged-only.
//   On: the conversation's flags in `ar_states`, «السيستم اتعلّم» in `ar_learned` (the message masked — decision 16), and each line sent
//   on the conversation's own channel through `sendAuto` (the same road as the old rules: a Meta number by its own link, the page's DMs,
//   a QR number left queued for the bridge). A blocked / merged customer or one who turned the automatic messages off gets nothing.
//   A customer's message nothing understood goes to Claude first (2026-12-23-autoreply-customers.md decisions 21–31 — _shared/ar-brain-run.ts),
//   on the switch settings «ar».unk.ext and the day's money: what he found is decided by the same engine, and learned for the next one.
//   Nothing here logs a message's text, a phone or a token; `ar_runs.meta` holds counts and codes only.
// cs-whatsapp / cs-channel / cs-wa call arInboundSafe right after an `in` row (it never breaks their webhook).
import './ar-engine.js';
import { cairoClock } from './cs-auto.js';
import { firstName } from './agent-actions.js';
import { AUTO_ACTOR, autoCap, autoSentToday, autoSettings, deliver, linksOf, numbersOf, onBridge, quiet, sendAuto, type Deps, type Nums } from './cs-auto-run.ts';
import { doesUse, isWa } from './wa-numbers.js';
import { normPhone } from './cs-wa.js';
import { ASK_PRODUCT, CHOOSE_ORDER, CHOOSE_PERIOD, fillAll, trimAll } from './ar-answer.js';
import { ASK_MAKER, CHOOSE_MODE, NO_PERM } from './ar-team.js';
import { SHEET_ASK, SHEET_CHOICES, SHEET_FAIL, SHEET_SENT, varsRows, xlsxBytes } from './ar-sheet.js';
import { answer, customerFill, type AskQuery } from './ar-read.ts';
import { askBrain, brainOn, hideName, learnFrom, lineFor, phraseBook, type Line, type Question } from './ar-brain-run.ts';

type Json = Record<string, any>;
const E = (globalThis as any).IBArEngine;
const isObj = (v: unknown): v is Json => v !== null && typeof v === 'object' && !Array.isArray(v);
const rows = (r: { data?: unknown }) => (Array.isArray(r?.data) ? r.data as Json[] : []);
const AUD: Record<string, string> = { customers: 'customers', vendors: 'makers', team: 'team' };
const STRANGER = ['الرقم ده لفريق إبتكر بس 🙏', 'This number is for the Ibtekr team only 🙏'];
// phase 4 (decision 22): the audiences whose inquiries the system answers from its data — 4a the customers · 4b the makers; the team's next
const ANSWERS = ['customers', 'makers', 'team'];
// phase 5 (decision 41): the audiences whose requests the system takes — the details, «تأكيد», then the approval or the team
const REQUESTS = ['customers', 'makers', 'team'];
// the person's own names a text may hold — always filled when it goes out
// a customer's first name as a reply says it — never the name the system gave a stranger («عميل واتساب» would be «يا عميل»)
const callName = (n: unknown) => (/^(عميل|زائر)(\s|$)/.test(String(n ?? '').trim()) ? '' : firstName(n));
// «معلومات إبتكر» (2026-12-23-autoreply-customers.md decision 7): the customers' general replies an inquiry about an order he doesn't have falls on
// («الشحن بكام؟» · «هيوصل امتي» · «الدفع ازاي» before he orders) — while the page keeps them on
const INFO = { cost: 'a2960000-0000-4000-8000-000000000001', time: 'a2230000-0000-4000-8000-000000000080', pay: 'a2960000-0000-4000-8000-000000000003' };
const TIME_ASKED = /امتي|امتا|امته|يوم|ايام|قد ايه|اد ايه|وقت|مده|بدري|متوقع|مستعجل|ضروري|بكره|يلحق|تلحق|قبل|when|long|days|time|urgent|asap|soon|before/;
const ASK_GOV = ['الشحن لأي محافظة؟ 🚚', 'Which governorate would it ship to? 🚚'];
const NAME_VARS = ['الاسم', 'العميل', 'المبتكر', 'العضو', 'المدير'];
// what Claude did with a message (ar_runs.meta.brain) — or how a call of his ended with nothing (`refused` · `error`: paid for, so counted); anything
// else there says why he was not called. A conversation has six calls a day
const BRAIN_CALLS = ['match', 'answer', 'choose', 'upset', 'team', 'none', 'refused', 'error']; const BRAIN_A_DAY = 6;

// `messageId`: the message's own id on its channel (cs_messages.external_id) — with it the run knows its message among the person's others
export type ArInbound = { conversationId: string; channel: string; text: string; messageId?: string | null };

// ---------------------------------------------------------------- a run of messages = one reply (Safwat 15 Dec —
// docs/superpowers/plans/2026-12-15-autoreply-burst.md decisions 1–4)
// how far back one reply reads what the person wrote, and how many of his messages at most
const RUN_BACK_MS = 10 * 60_000; const RUN_MAX = 8;
type Spot = { at: string; id: string };
const spotOf = (r: Json): Spot => ({ at: String(r.created_at ?? ''), id: String(r.id ?? '') });
// a message's place in its conversation: its time, then its id (two messages of the same second keep one order for every run)
const later = (a: Spot, b: Spot) => { const x = Date.parse(a.at) || 0; const y = Date.parse(b.at) || 0; return x > y || (x === y && a.id > b.id); };
/** the wait before a run decides (the live road): a QR number waits the gap's lower end — its bridge then types the reply on its
 *  own —, a Meta number and the page's DMs a time between «الإرسال»'s gapMin and gapMax (20–60 s by default) */
export function settleOf(s: Json, bridge: boolean, rand: number): number { return gapOf(s, bridge ? 0 : rand); }

// an ar_items row as the engine reads it (the page's shape: spec spread, the row's own fields over it)
const itemOf = (r: Json) => ({ ...(isObj(r.spec) ? r.spec : {}), id: String(r.id), to: r.aud, kind: r.kind, name: String(r.name ?? ''), on: r.active !== false });
// the person's names and the inquiry's data (phase 4 — `data` from _shared/ar-read.ts); a variable left without a value is never sent (checked before)
function fill(tpl: string, v: Json): string {
  return String(tpl ?? '').replace(/\{([^{}\s]{1,30})\}/g, (_m, k) => (typeof v[k] === 'string' ? v[k] : '')).replace(/[ \t]+([،,.!؟?])/g, '$1').replace(/ {2,}/g, ' ').trim();
}
const withChoices = (text: string, choices: Json[], en: boolean) => (choices.length ? text + '\n\n' + choices.map((c, i) => (i + 1) + ') ' + String(en && c.labelEn ? c.labelEn : c.label)).join('\n') : text);

export async function arInbound(deps: Deps, ev: ArInbound): Promise<{ what: string; result: string; code: string | null }> {
  const db = deps.db; const start = deps.now(); let now = start; let nowMs = Date.parse(now);
  const convOf = async (): Promise<unknown> => (await db.from('cs_conversations').select('id, seg, channel, status, customer_id, vendor_id, member_id, external_id, last_in_at').eq('id', ev.conversationId).maybeSingle()).data;
  let conv: any = await convOf();
  if (!isObj(conv)) return { what: 'none', result: 'skipped', code: 'no_conversation' };
  const aud = AUD[String(conv.seg)]; if (!aud) return { what: 'none', result: 'skipped', code: 'seg' }; // the comments: never
  const { data: srow } = await db.from('settings').select('data').eq('section', 'ar').maybeSingle();
  // the switch: on for everybody (`live`), or for some of the three only (`liveFor` — Safwat 6 Dec «عايز اشغله علي المبتكرين بس الاول»:
  // the makers on their own numbers first; a customer's or a member's message stays logged-only till the master switch)
  const s: Json = isObj(srow?.data) ? srow.data : {}; const live = s.live === true || (Array.isArray(s.liveFor) && s.liveFor.includes(aud));
  const base = { aud, channel: String(conv.channel ?? ''), conversation_id: conv.id };
  const log = async (what: string, result: string, code: string | null, item: string | null, meta: Json = {}) => {
    const { error } = await db.from('ar_runs').insert({ ...base, item_id: item, what, result, code, meta, at: now });
    if (error) throw new Error('ar_runs: ' + (error.code ?? 'insert'));
    return { what, result, code };
  };
  // a maker or a member of the team writing on the customers' number (docs/superpowers/plans/2026-12-23-autoreply-customers.md decision 1 — he is no
  // customer): nothing answers him by itself, the team reads him in the inbox
  if (aud === 'customers' && await insider(deps, conv)) return await log('hold', 'skipped', 'not_customer', null);
  // One reply for a run of messages (Safwat 15 Dec — the first live customer wrote four messages in forty seconds and got six automatic
  // ones in a mixed order: each message decided at once, then waited its own 20–60 s). The person may still be writing — on the live
  // road the run waits first, and a newer message of his in those seconds takes the turn (this one ends, `newer`); the one left reads
  // the conversation as it is then and answers all he wrote since the last decision as one message, sent at once.
  const mine: Json | null = live && ev.messageId
    ? rows(await db.from('cs_messages').select('id, kind, text, created_at').eq('conversation_id', conv.id).eq('external_id', String(ev.messageId)).limit(1))[0] ?? null : null;
  // the conversation moved on while the run waited (its seconds, or Claude reading): a newer message of his takes the turn (`newer`); a member of
  // the team answered, or closed the chat (15 Dec — 2026-12-15-autoreply-switch.md decision 2) — his answer wins (`answered`): nothing is decided,
  // kept or asked of the team for this message
  const moved = async (): Promise<string | null> => {
    if (isObj(mine)) {
      const me = spotOf(mine);
      const since = rows(await db.from('cs_messages').select('id, created_at').eq('conversation_id', conv.id).eq('kind', 'in').gte('created_at', me.at).order('created_at', { ascending: false }).limit(50));
      if (since.some((r) => String(r.id) !== me.id && later(spotOf(r), me))) return 'newer';
    }
    const { data: answered } = await db.from('cs_messages').select('id').eq('conversation_id', conv.id).eq('kind', 'out').gt('created_at', start).limit(1);
    if (Array.isArray(answered) && answered.length) return 'answered';
    const fresh = await convOf(); if (!isObj(fresh)) return 'gone'; if (fresh.status === 'اتحلت') return 'answered';
    conv = fresh; return null;
  };
  let numbers: Nums | null = null; const numbersNow = async (): Promise<Nums> => (numbers ??= await numbersOf(deps)); // the WhatsApp numbers, read once a run
  const settle = (deps as any).arWait as ((ms: number) => Promise<void>) | undefined;
  if (live && settle && !(aud !== 'team' && chanOf(s, conv.channel).on === false)) {
    const ms = settleOf(s, onBridge(await numbersNow(), conv.channel), (deps.rand ?? Math.random)());
    if (ms > 0) await settle(ms);
    now = deps.now(); nowMs = Date.parse(now);
    const m = await moved(); if (m) return m === 'gone' ? { what: 'none', result: 'skipped', code: 'no_conversation' } : await log('hold', 'skipped', m, null);
  }
  const items = rows(await db.from('ar_items').select('id, aud, kind, name, spec, active').eq('aud', aud).eq('active', true).limit(1000)).map(itemOf);
  // the phrases learned from «قصدك» picks (0260 — decision 5) and by Claude (0302): the reply each one means, read with the message when nothing
  // matched — and the ones the team took off («شيل»): a message that says one is the team's, never Claude's
  const { learned, dismissed: off } = await phraseBook(db, aud); const dismissed = off.map((phrase) => ({ phrase, item: 'x' }));
  const { data: strow } = await db.from('ar_states').select('flags').eq('conversation_id', conv.id).maybeSingle();
  const { data: lastOut } = await db.from('cs_messages').select('created_at').eq('conversation_id', conv.id).eq('kind', 'out').order('created_at', { ascending: false }).limit(1);
  const lastHuman = Array.isArray(lastOut) && isObj(lastOut[0]) ? Date.parse(String(lastOut[0].created_at)) || null : null;
  const c = cairoClock(nowMs); const clock = { ms: nowMs, day: c.day, min: c.hour * 60 + c.minute };
  // who: a member by his profile (his role and level), else a stranger on a team's number; a customer by his row (his «no» to automatic messages)
  let member: Json | null = null; let customer: Json | null = null; let vendor: Json | null = null;
  if (aud === 'team' && conv.member_id) member = (await db.from('profiles').select('id, name, role_id, level, manager_id, status').eq('id', conv.member_id).maybeSingle()).data ?? null;
  if (aud === 'customers' && conv.customer_id) customer = (await db.from('cs_customers').select('id, name, auto_consent, blocked_at, merged_into').eq('id', conv.customer_id).maybeSingle()).data ?? null;
  if (aud === 'makers' && conv.vendor_id) vendor = (await db.from('vendors').select('id, name').eq('id', conv.vendor_id).maybeSingle()).data ?? null;
  // phase 7 (the security review — decision 43): the person is the thread's number now, read again on every message — exactly one
  // member / maker on it, and the one on the thread. A number two makers share, a phone moved to someone else since, or a customer's
  // thread moved to another customer: nothing of anyone's own is answered (the team reads the message as any other)
  if (!(await partyOk(deps, aud, conv))) return await log('scope', 'skipped', 'party', null);
  // the flags the engine left (the switch on)
  const kept: Json | null = live && isObj(strow?.flags) ? strow.flags : null;
  // what the person wrote: this message — and, with its id, every message of his before it that no decision read yet (back to the last
  // reply or member's message, ten minutes and eight messages at most), in their order, as one text
  let said = String(ev.text ?? ''); let parts: string[] = []; let spot: Spot | null = null; let ran = 1; const runIds = new Set<string>();
  if (isObj(mine)) {
    const me = spotOf(mine); spot = me;
    const upTo: Spot | null = kept && isObj(kept.upTo) ? { at: String(kept.upTo.at ?? ''), id: String(kept.upTo.id ?? '') } : null;
    const from = new Date((Date.parse(me.at) || nowMs) - RUN_BACK_MS).toISOString();
    const L = rows(await db.from('cs_messages').select('id, kind, text, created_at').eq('conversation_id', conv.id).in('kind', ['in', 'out', 'auto']).gte('created_at', from).lte('created_at', me.at).order('created_at', { ascending: false }).limit(100))
      .map((r) => ({ r, p: spotOf(r) })).filter((x) => x.p.id === me.id || later(me, x.p)).sort((a, b) => (later(a.p, b.p) ? -1 : 1)); // the newest first — this message on top
    const run: string[] = [];
    if (L.length && L[0].p.id === me.id) for (const x of L) {
      if (x.r.kind !== 'in' || (upTo && !later(x.p, upTo)) || run.length >= RUN_MAX) break;
      run.unshift(String(x.r.text ?? '').trim()); runIds.add(x.p.id);
    }
    // (a message with no words — a picture — among them adds nothing; the one with the words is still read)
    if (run.length > 1) { ran = run.length; parts = run.filter(Boolean); said = parts.join('\n'); }
  }
  // no flags yet = a conversation that had a message before this run of his is not on its first
  const before = async () => rows(await db.from('cs_messages').select('id').eq('conversation_id', conv.id).in('kind', ['in', 'out', 'auto']).limit(ran + 1)).length > ran;
  const flags: Json = kept ?? { seen: await before() };
  // (true on every live road: the message that starts this run opened the chat again before it was read here. A chat the team closed
  // starts over all the same — 0264's trigger clears those flags at the closing itself, 2026-12-19-autoreply-close.md)
  const open = conv.status !== 'اتحلت';

  // `brain` — what Claude found in the message (decision 23): the engine decides again with it
  const think = (brain?: Json): Json => E.decide({ aud, level: member?.level ?? 'employee', role: member?.role_id ?? null, text: said, parts, items, learned, settings: s, state: flags, now: clock, lastHuman, open, answer: ANSWERS, requests: REQUESTS, ...(brain ? { brain } : {}) });
  let d: Json;
  if (aud === 'team' && !(isObj(member) && member.status === 'active')) {
    // a number nobody of the team has: once, «الرقم ده لفريق إبتكر بس» — no item, no handoff, nothing learnt
    const en = (globalThis as any).IBArMatch.isEn(said);
    d = { what: 'scope', code: 'not_member', item: null, say: flags.stranger ? [] : [{ tpl: STRANGER[en ? 1 : 0], en, choices: [] }], handoff: null, learn: null, after: null, state: { ...flags, stranger: true } };
  } else {
    d = think();
  }
  const pick = d.learn && d.learn.how === 'pick' && d.learn.item ? { message: String(d.learn.message ?? ''), item: String(d.learn.item) } : null;
  // an inquiry the system answers (phase 4): its data read for this person only, else the team (`no_data`) — never a line with a hole in it
  let data: Json = {};
  let sheetFile = null as { title: string; rows: unknown[][] } | null;
  const chan: Json = chanOf(s, conv.channel);
  const dayStart = (() => { const [y, mo, dd] = c.day.split('-').map(Number); return new Date(Date.UTC(y, mo - 1, dd) - c.offset).toISOString(); })(); // Cairo's midnight
  // how many automatic lines the WhatsApp number may still send today (the counting: the note at the sending below)
  const roomToday = async (nums: Nums, settings: Json): Promise<number> => {
    const ch = String(conv.channel);
    const ext = rows(await db.from('notif_ext_out').select('channel').eq('ch', 'whatsapp').in('result', ['queued', 'sent']).gte('sent_at', dayStart).limit(5000)).filter((r) => String(r.channel ?? 'wa2') === ch).length;
    // the number's own cap on the page («الحد في اليوم» — chans.<id>.cap) over the old settings' one when it is set
    return (Number(chan.cap) > 0 ? Math.round(Number(chan.cap)) : autoCap(settings as any, nums, ch)) - ((await autoSentToday(deps, nowMs))[ch] ?? 0) - ext;
  };
  const read = async (): Promise<void> => {
    if (d.what === 'sheet' && isObj(d.ask)) {
      // «محتاج المعلومات دي في شيت؟» — «أيوه» (4c2 — decision 29): the same answer read again, its rows as a file
      const en = M_EN(said); let a: any = null;
      try { a = await answer(deps, { aud, ask: d.ask as AskQuery['ask'], text: '', en, today: c.day, customerId: null, vendorId: conv.vendor_id ? String(conv.vendor_id) : null,
        memberId: isObj(member) ? String(member.id) : null, tpl: String(d.item?.text ?? ''), nowIso: now, state: d.state, settings: s, sheet: true }); } catch (e) { console.error('ar sheet: ' + quiet(e)); a = null; }
      const L = en ? 1 : 0;
      if (a && isObj(a.vars)) {
        sheetFile = { title: String(a.sheet?.title || d.item?.name || 'Sheet'), rows: Array.isArray(a.sheet?.rows) && a.sheet.rows.length > 1 ? a.sheet.rows : varsRows(a.vars, en) };
        d = { ...d, say: [{ tpl: SHEET_SENT[L], en, choices: [] }] };
      } else d = { ...d, code: 'sheet_fail', say: [{ tpl: SHEET_FAIL[L], en, choices: [] }] };
    }
    if (d.what === 'ask' && isObj(d.ask)) {
      const en = !!(d.say[0] && d.say[0].en); const L = en ? 1 : 0;
      let a: any = null;
      try { a = await answer(deps, { aud, ask: d.ask as AskQuery['ask'], text: said, en, today: c.day, customerId: conv.customer_id ? String(conv.customer_id) : null, vendorId: conv.vendor_id ? String(conv.vendor_id) : null,
        memberId: isObj(member) ? String(member.id) : null, tpl: String(d.say[0]?.tpl ?? ''), nowIso: now, state: d.state, settings: s }); } catch (e) { console.error('ar answer: ' + quiet(e)); a = null; }
      const ask0 = !a || (d.ask as Json).d === 'pay' ? d.ask : null; const back = (code: string) => ({ ...(d.unread ? { unread: d.unread } : {}), ...d.fallback, ask0, code: d.fallback.code === 'later' ? code : d.fallback.code }); // the product asked for once: what nobody understood
      if (a && isObj(a.vars)) {
        // nothing to list (4b — decision 25): its plain line instead of the template, the item's follow-up choices kept
        // (the site's button — everything about the product: what the site doesn't say of it is left out, its name and one fact at least)
        if (aud === 'customers' && d.item && d.item.el === 'products' && d.item.d === 'details' && !(Array.isArray(d.item.modes) && d.item.modes.length)) {
          const facts = ['السعر', 'المقاسات', 'الألوان', 'الخامة', 'الوزن', 'الستايل'].some((k) => a.vars[k]);
          d = { ...d, say: [{ ...d.say[0], tpl: a.vars['المنتج'] && facts ? trimAll(String(d.say[0]?.tpl ?? ''), { ...Object.fromEntries(NAME_VARS.map((k) => [k, '{' + k + '}'])), ...a.vars }, en) : '{بيانات_المنتج}' }] };
        }
        // his order's own answer (decision 12): «الشحن» of an order already on its way = its shipment; and a line that lost a side fact (no confirmation
        // day yet, no tracking number with the maker's courier) goes without it, as long as what he asked is known
        if (aud === 'customers' && d.item && ['orders', 'subs'].includes(String(d.item.el))) {
          const sent = a.vars['حالة_الشحن'] && a.vars['شركة_الشحن'] && !a.vars['لسه_ماخرجش']; const r = d.item.d === 'shipping' && sent ? (items as Json[]).find((x) => x.kind === 'ask' && !x.gen && x.el === 'orders' && x.d === 'ship') : null;
          if (r) { const E2 = en && !!String(r.textEn ?? '').trim(); const choices = (Array.isArray(r.choices) ? r.choices : []).slice(0, 10); d = { ...d, item: r, say: [{ tpl: E2 ? r.textEn : r.text, en: E2, choices }], state: { ...d.state, choices, pending: r.id } }; }
          const key = ({ 'orders.status': 'حالة_الأوردر', 'orders.confirm': 'حالة_التأكيد', 'orders.ship': 'حالة_الشحن', 'orders.value': 'المتبقي', 'subs.status': 'حالة_المنتجات' } as Json)[String(d.item.el) + '.' + String(d.item.d)];
          if (key && a.vars[key]) d = { ...d, say: [{ ...d.say[0], tpl: trimAll(String(d.say[0]?.tpl ?? ''), { ...Object.fromEntries(NAME_VARS.map((k) => [k, '{' + k + '}'])), ...a.vars }, !!d.say[0]?.en) }] };
        }
        if (Array.isArray(a.line)) d = { ...d, code: 'nothing', say: [{ ...d.say[0], tpl: String(a.line[L] ?? a.line[0]), en }] };
        const ok = fillAll(String(d.say[0]?.tpl ?? ''), { ...Object.fromEntries(NAME_VARS.map((k) => [k, '·'])), ...a.vars }).missing.length === 0;
        if (ok) {
          data = a.vars; d = { ...d, state: { ...d.state, ctx: a.ctx } };
          // a member's inquiry with a sheet (4c2 — decision 29): «محتاج المعلومات دي في شيت؟» after the answer — on its own line, or with the
          // answer's own follow-up choices when it has some (one numbered list on WhatsApp)
          if (aud === 'team' && d.item && d.item.file === true && d.code !== 'nothing') {
            const sheet = { id: String(d.item.id), ask: { ...(a.resolved?.pick ? { pick: String(a.resolved.pick) } : {}), ...(a.resolved?.period ? { period: String(a.resolved.period) } : {}) } };
            const own = Array.isArray(d.say[0]?.choices) ? d.say[0].choices : [];
            if (own.length) {
              const yes = { label: en ? 'Send it as a sheet' : 'ابعتهالي في شيت', labelEn: 'Send it as a sheet', to: 'sheet:yes' };
              d = { ...d, say: [{ ...d.say[0], choices: [...own, yes] }], state: { ...d.state, sheet, choices: [...own, yes] } };
            } else d = { ...d, say: [...d.say, { tpl: SHEET_ASK[L], en, choices: SHEET_CHOICES }], state: { ...d.state, sheet, choices: SHEET_CHOICES } };
          }
        } else d = back('no_data');
      } else if (a && (a.need === 'product' || a.need === 'maker')) {
        // a product (decision 20) / a maker (4c2 — «رصيد مبتكر») not named: ask for its name once
        d = { ...d, code: 'need_' + a.need, say: [{ tpl: (a.need === 'maker' ? ASK_MAKER : ASK_PRODUCT)[L], en, choices: [] }], state: { ...d.state, need: a.need, choices: [] } };
      } else if (a && a.deny === true) {
        // a member's inquiry about a page he can't see (4c — decision 32): «ده مش من صلاحياتك» — nothing read
        d = { ...d, code: 'no_perm', say: [{ tpl: NO_PERM[L], en, choices: [] }], state: { ...d.state, choices: [], pending: '' } };
      } else if (a && Array.isArray(a.choose)) {
        // which period (4b — decision 26), which «{الوضع}» (4c — decision 31), else which of his open orders (decision 19)
        const about = a.about === 'period' ? 'period' : a.about === 'mode' ? 'mode' : 'order';
        const line = about === 'period' ? CHOOSE_PERIOD : about === 'mode' ? CHOOSE_MODE : CHOOSE_ORDER;
        d = { ...d, code: 'choose_' + about, say: [{ tpl: line[L], en, choices: a.choose }], state: { ...d.state, choices: a.choose, ...(a.pick ? { pick: String(a.pick) } : {}) } };
      } else d = back('no_data');
    }
    if (aud === 'customers' && d.what === 'ask' && d.code === 'no_data' && isObj(d.ask0) && d.ask0.el === 'orders' && ['shipping', 'ship', 'pay'].includes(String(d.ask0.d))) {
      const id = d.ask0.d === 'pay' ? INFO.pay : TIME_ASKED.test((globalThis as any).IBArMatch.words(said)) || d.ask0.d === 'ship' ? INFO.time : INFO.cost; const r = (items as Json[]).find((x) => x.id === id);
      if (r) { const en = M_EN(said) && !!String(r.textEn ?? '').trim(); const choices = (Array.isArray(r.choices) ? r.choices : []).slice(0, 10);
        d = { what: 'reply', code: null, item: r, say: [{ tpl: en ? r.textEn : r.text, en, choices }], handoff: null, learn: null, after: null, state: { ...flags, seen: true, menu: false, handed: false, choices, pending: '', need: '', req: '' } }; }
    }
  };
  await read();
  // a customer's message nothing here understood (2026-12-23-autoreply-customers.md decisions 21–25): Claude reads it — when he is on, the reply could
  // go out at all, and the day's money allows it. What he found is learned, then decided by the same engine; not available = the line above
  let brain: string | null = null; const doubt = typeof d.doubt === 'string' ? d.doubt : null; // the reply it was found in without being sure (decision 31)
  // why he may not read it (kept in the log), or null: nothing is paid for a line that could not go out, for words the team took off («شيل»), or past
  // six messages a day of one conversation
  const mayAsk = async (): Promise<string | null> => {
    if (chan.on === false || (isWa(conv.channel) && !doesUse((await numbersNow()).get(String(conv.channel)), 'auto'))) return 'chan';
    if (isObj(customer) && (customer.blocked_at || customer.merged_into || customer.auto_consent === false)) return 'blocked';
    const M = (globalThis as any).IBArMatch;
    if (dismissed.length && M.read([{ id: 'x', to: 'customers', on: true, kind: 'reply', name: '', keys: [], text: '' }], 'customers', M.words(String(d.unread)), s.dict, dismissed)) return 'dismissed';
    const today = rows(await db.from('ar_runs').select('meta').eq('conversation_id', conv.id).gte('at', dayStart).limit(500)).filter((r) => isObj(r.meta) && BRAIN_CALLS.includes(String(r.meta.brain))).length;
    if (today >= BRAIN_A_DAY) return 'limit';
    if (isWa(conv.channel) && await roomToday(await numbersNow(), (await autoSettings(deps)).settings) < 1) return 'full';
    return null;
  };
  // the last lines of the hour before what he wrote now, as Claude may read them (lineFor), oldest first
  const linesBefore = async (name: unknown): Promise<Line[]> => {
    const L = rows(await db.from('cs_messages').select('id, kind, text, created_at').eq('conversation_id', conv.id).in('kind', ['in', 'out', 'auto']).gte('created_at', new Date(nowMs - 3_600_000).toISOString()).order('created_at', { ascending: false }).limit(30));
    const rest = runIds.size ? L.filter((r) => !runIds.has(String(r.id))) : L[0]?.kind === 'in' ? L.slice(1) : L;
    return rest.map((r) => ({ me: r.kind !== 'in', text: lineFor(r.text, name) })).filter((x) => x.text).slice(0, 4).reverse();
  };
  if (aud === 'customers' && live && typeof d.unread === 'string' && d.unread && brainOn(s)) {
    // several messages read as one: the one that is an address or a phone is left out of what he reads (decision 22)
    const name = customer?.name; const unread = parts.length > 1 ? parts.map((p) => lineFor(p, name)).filter(Boolean).join('\n').slice(0, 500) : hideName(String(d.unread), name);
    if (unread) brain = await mayAsk();
    if (unread && !brain) {
      const q: Question = { s, items: items as Json[], learned, said: unread, history: await linesBefore(name), en: !!(globalThis as any).IBArMatch.isEn(said) };
      const r = await askBrain(deps, q); const v = r.verdict; brain = v ? String(v.act) : r.why ?? 'error';
      if (v) {
        const { row } = await learnFrom(deps, q, v, String(conv.id)); if (row) { items.push(row as any); v.item = row.id; }
        now = deps.now(); nowMs = Date.parse(now);
        const m = await moved(); if (m) return m === 'gone' ? { what: 'none', result: 'skipped', code: 'no_conversation' } : await log('hold', 'skipped', m, null, { brain });
        d = think({ ...v, said: d.unread }); await read();
      }
    }
  }
  const meta: Json = { n: d.say.length, ...(brain ? { brain } : {}), ...(doubt ? { doubt } : {}), ...(d.code ? { code: d.code } : {}), ...(d.handoff ? { to: d.handoff.mgr ? 'mgr' : String(d.handoff.role) + ':' + String(d.handoff.level) } : {}), ...(d.after ? { after: d.after } : {}) };
  const itemId = d.item ? String(d.item.id) : null;
  if (!live) return await log(d.what, 'skipped', 'off', itemId, meta);
  // a «قصدك» pick (decision 5): what the person picked is learnt whatever its answer turns out to be — the team's at once, a customer's /
  // maker's once a second conversation picks the same (ar_phrase_teach; till then «السيستم اتعلّم»)
  if (pick) {
    const { error } = await db.rpc('ar_phrase_teach', { p_aud: aud, p_phrase: pick.message, p_item: pick.item, p_conv: conv.id });
    if (error) console.error('ar teach: ' + (error.code ?? 'rpc'));
  }
  // phase 8 prep (Safwat 13 Dec — «ابدء»): each number's own «يرد آليًا» on the page (settings «ar».chans.<id>.on) — off = nothing sent on
  // it (`chan_off`, logged like «off»); no entry = on. A team's number has no switch (its assistants and approvals)
  if (aud !== 'team' && chan.on === false) return await log(d.what, 'skipped', 'chan_off', itemId, meta);
  // and the number's own job (0283 — Safwat 22 Dec «تنبيهات او رد الي او الاتنين»): a number set to the alerts only never answers by
  // itself, whatever the page's switch says (the same word: the number is shut for the auto-reply)
  if (isWa(conv.channel) && !doesUse((await numbersNow()).get(String(conv.channel)), 'auto')) return await log(d.what, 'skipped', 'chan_off', itemId, meta);
  // «قواعد المحادثة» (Safwat 13 Dec — the settings' «سلوك المحادثة», each group its own): the same reply to the same person not again
  // within its gap (the conversation reads as the team's after it — nothing is lost), and at most N requests a day from one conversation
  const rule = convRules(s, aud);
  if (d.what === 'reply' && itemId && rule.rep > 0 && d.again !== true) { // (the governorate he was asked for: the same reply, its answer)
    const recent = rows(await db.from('ar_runs').select('id').eq('conversation_id', conv.id).eq('item_id', itemId).in('result', ['sent', 'queued', 'held']).gte('at', new Date(nowMs - rule.rep * 60_000).toISOString()).limit(1));
    if (recent.length) return await log(d.what, 'skipped', 'repeat', itemId, meta);
  }

  // a customer's reply or request that names his order, its products or his request (2026-12-23-autoreply-customers.md decision 2): read for him
  // before it goes; a request about one of several open orders asks which first («pick:order» brings its text back about that one)
  if (aud === 'customers' && d.item && (d.what === 'reply' || (d.what === 'req' && d.code === 'asked'))) {
    const tpl = String(d.say[0]?.tpl ?? ''); const en = !!d.say[0]?.en;
    if ([...tpl.matchAll(/\{([^{}\s]{1,30})\}/g)].some((m) => !NAME_VARS.includes(m[1]))) {
      let f: Json | null = null;
      try { f = await customerFill(deps, { aud, ask: { el: '', d: '', mode: '', retry: d.again === true }, text: said, en, today: c.day, customerId: conv.customer_id ? String(conv.customer_id) : null, state: d.state, settings: s }, tpl, d.what === 'req'); }
      catch (e) { console.error('ar fill: ' + quiet(e)); }
      if (f && f.need === 'gov') { d = { ...d, code: 'need_gov', say: [{ tpl: ASK_GOV[en ? 1 : 0], en, choices: [] }], state: { ...d.state, need: 'gov', pending: itemId, choices: [] } }; meta.code = 'need_gov'; }
      else if (f && Array.isArray(f.choose)) { d = { ...d, code: 'choose_order', say: [{ tpl: CHOOSE_ORDER[en ? 1 : 0], en, choices: f.choose }], state: { ...d.state, choices: f.choose, req: '', pending: itemId } }; meta.code = 'choose_order'; }
      else if (f) { data = { ...data, ...f.vars }; d = { ...d, state: { ...d.state, ctx: { ...f.ctx, ...(f.order ? { orderNo: f.order } : {}) } } }; }
    }
  }

  // … and how far this decision read (`upTo`): the next run's text starts after it
  if (spot) d = { ...d, state: { ...d.state, upTo: spot } };
  await db.from('ar_states').upsert({ conversation_id: conv.id, item_id: itemId, flags: d.state, updated_at: now }, { onConflict: 'conversation_id' });
  if (d.learn && d.learn.message && d.learn.how !== 'pick') {
    const { data: had } = await db.from('ar_learned').select('id').eq('aud', aud).eq('status', 'pending').eq('message', d.learn.message).limit(1);
    if (!(Array.isArray(had) && had.length)) await db.from('ar_learned').insert({ aud, message: d.learn.message, how: d.learn.how, conversation_id: conv.id, ...(d.learn.about ? { suggestion: { about: d.learn.about } } : {}) });
  }
  if (!d.say.length) return await log(d.what, 'skipped', d.code ?? null, itemId, meta);
  if (isObj(customer) && (customer.blocked_at || customer.merged_into || customer.auto_consent === false)) return await log(d.what, 'skipped', 'blocked', itemId, meta);
  // the daily cap of a WhatsApp number counts every automatic line it sent today — the old rules', this engine's (`meta.n` a run —
  // autoSentToday) and the alerts' messages to makers / customers / members (notif_ext_out) — the same count notify reads
  const nums = await numbersNow(); const { settings } = await autoSettings(deps);
  let hold: string | null = null;
  if (isWa(conv.channel)) {
    if (d.say.length > await roomToday(nums, settings)) {
      // phase 8 prep: a fixed reply past the cap waits for tomorrow's opening hour (`held` / `cap` — arSendDue sends it then, unless the
      // conversation moved on); an answer from the data, a request or a sheet is never held (its data would be a day old) — skipped
      if (d.what !== 'reply') return await log(d.what, 'skipped', 'cap', itemId, meta);
      hold = morningAfter(s, nowMs);
    }
  }
  // (after the daily cap — phase 7: a number past its cap takes no request it couldn't confirm)
  // a request confirmed (phase 5 — decision 41): its approval (ar_approvals — the item's roles × level, «@self» = the member's own role)
  // or, needing none, a request for the item's team; the line after it says which. Never a phone in it (the engine masked the details)
  if (d.what === 'req' && isObj(d.request) && d.item) {
    const party = { customer_id: aud === 'customers' ? conv.customer_id ?? null : null, vendor_id: aud === 'makers' ? conv.vendor_id ?? null : null, member_id: aud === 'team' ? member?.id ?? null : null };
    const taken = rule.req > 0 ? rows(await db.from('ar_runs').select('meta').eq('conversation_id', conv.id).eq('what', 'req').gte('at', dayStart).limit(500)).filter((r) => isObj(r.meta) && r.meta.req).length : 0;
    if (rule.req > 0 && taken >= rule.req) { const en = !!d.say[0]?.en; d = { ...d, code: 'req_limit', say: [{ tpl: REQ_LIMIT[en ? 1 : 0], en, choices: [] }] }; meta.code = 'req_limit'; }
    else {
    const made = await takeRequest(deps, { aud, item: d.item, details: orderLine(d) + String(d.request.details ?? ''), approval: d.request.approval === true, en: !!d.say[0]?.en, conv, party, member, who: String(customer?.name ?? vendor?.name ?? member?.name ?? ''), now });
    meta.req = made.kind;
    if (!made.ok) { d = { ...d, code: 'req_fail', say: [{ tpl: REQ_FAIL[d.say[0]?.en ? 1 : 0], en: !!d.say[0]?.en, choices: [] }] }; }
    }
  }

  // a reply that says the team was told («بعد الرد: يفتح طلب للفريق» — «حوّلت العربون» · «صور حقيقية») opens that request
  // (2026-12-23-autoreply-customers.md decision 5): once a day for the same reply in the same conversation
  if (aud === 'customers' && (d.what === 'reply' || d.code === 'upset') && d.after === 'ticket' && d.item) {
    const had = rows(await db.from('ar_runs').select('meta').eq('conversation_id', conv.id).eq('item_id', String(d.item.id)).gte('at', dayStart).limit(200)).some((r) => isObj(r.meta) && r.meta.tk);
    if (!had) {
      const no = isObj(d.state.ctx) && data['رقم_الأوردر'] ? 'أوردر ' + String(data['رقم_الأوردر']) + '\n' : '';
      const id = await reqTicket(deps, { aud, team: d.code === 'upset' ? String(d.item.team ?? '') : String(isObj(d.item.after) ? d.item.after.team ?? '' : ''), title: d.code === 'upset' ? 'شكوى عميل' : String(d.item.name ?? 'طلب').replace(/[<>]/g, '').slice(0, 70), details: no + String(E.details(said)), who: String(customer?.name ?? ''), conv, now });
      if (id != null) meta.tk = id;
    }
  }
  if (sheetFile) {
    const url = await sheetLink(deps, sheetFile, now);
    if (url) data = { ...data, 'الملف': url };
    else { const L = d.say[0]?.en ? 1 : 0; d = { ...d, code: 'sheet_fail', say: [{ tpl: SHEET_FAIL[L], en: !!d.say[0]?.en, choices: [] }] }; }
  }
  let mgr = ''; if (isObj(member) && member.manager_id) { const { data: m } = await db.from('profiles').select('name').eq('id', member.manager_id).maybeSingle(); mgr = isObj(m) ? firstName(m.name) || String(m.name ?? '') : ''; }
  const vars: Json = { ...data, 'الاسم': callName(customer?.name), 'العميل': callName(customer?.name), 'المبتكر': aud === 'makers' ? String(vendor?.name ?? '').slice(0, 60) : String(data['المبتكر'] ?? '').slice(0, 60), 'العضو': firstName(member?.name), 'المدير': mgr || 'مدير دورك' };
  const links = await linksOf(deps, nums);
  const phone = conv.external_id && /^\d{6,15}$/.test(String(conv.external_id)) ? String(conv.external_id) : null;
  const t = { channel: String(conv.channel), convId: String(conv.id), externalId: conv.external_id ? String(conv.external_id) : null, phone, customerId: conv.customer_id ? String(conv.customer_id) : null, lastInAt: conv.last_in_at ?? now };
  // (the wait of «الإرسال» — gapMin / gapMax — came first, before the decision: the reply goes at once, on what the conversation is now)
  let result = 'sent'; let fail: string | null = null; const msgs: string[] = [];
  for (const m of d.say.slice(0, Math.max(1, Number(s.maxChain) || 3))) {
    const line = aud === 'customers' ? trimAll(m.tpl, vars, !!m.en) : fill(m.tpl, vars); if (!line) continue;
    const text = withChoices(line, Array.isArray(m.choices) ? m.choices : [], !!m.en); if (!text) continue;
    const r = await sendAuto(deps, links, t, { text, mode: 'text', params: [], template: null, ruleId: itemId ?? 'ar', dueAt: hold }, settings);
    if (r.messageId) msgs.push(r.messageId);
    if (hold) continue;
    if (r.status === 'failed') { result = 'failed'; fail = r.code ?? 'failed'; break; }
    if (r.status === 'queued') result = 'queued';
  }
  if (hold) return await log(d.what, 'held', 'cap', itemId, { ...meta, due: hold, msgs });
  return await log(d.what, result, fail ?? d.code ?? null, itemId, meta);
}
// the order a request is about (the one its own text named), before the person's words — «أوردر #183870»
const orderLine = (d: Json): string => (/\{(رقم_الأوردر|المنتجات)\}/.test(String(d.item?.text ?? '')) && isObj(d.state?.ctx) && d.state.ctx.orderNo ? 'أوردر #' + String(d.state.ctx.orderNo).replace(/[^\w-]/g, '').slice(0, 20) + ' — ' : '');
/** a maker (not archived) or an active member whose number this WhatsApp thread is */
export async function insider(deps: Deps, conv: Json): Promise<boolean> {
  const ext = String(conv.external_id ?? ''); if (!isWa(conv.channel) || !/^\d{6,15}$/.test(ext)) return false;
  const db = deps.db; const phone = normPhone(ext); const same = (v: unknown) => !!v && normPhone(String(v)) === phone;
  if (rows(await db.from('vendors').select('id, phone, alt_phone, archived_at').limit(5000)).some((r) => !r.archived_at && (same(r.phone) || same(r.alt_phone)))) return true;
  return rows(await db.from('profiles').select('id, phone, status').eq('status', 'active').limit(2000)).some((r) => same(r.phone));
}
// the sheet (decision 29): the private bucket «ar-sheets» (0232) under the Cairo day, a random name, a link signed for an hour; a day's
// folder older than yesterday is removed on the way (no file is kept longer). null = not made (the member is told to try again)
const M_EN = (t: string) => !!(globalThis as any).IBArMatch?.isEn?.(t);
async function sheetLink(deps: Deps, f: { title: string; rows: unknown[][] }, now: string): Promise<string | null> {
  try {
    const st = deps.db.storage.from('ar-sheets'); const day = cairoClock(Date.parse(now)).day;
    const bytes = xlsxBytes(f.rows, f.title, new Date(now));
    const path = day + '/' + crypto.randomUUID() + '.xlsx';
    const up = await st.upload(path, bytes, { contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', upsert: false });
    if (up.error) return null;
    const { data, error } = await st.createSignedUrl(path, 3600);
    if (error || !data?.signedUrl) return null;
    try { // yesterday's and older folders out
      const old = typeof st.list === 'function' ? (await st.list('', { limit: 100 })).data ?? [] : [];
      const y = new Date(Date.parse(day + 'T12:00:00Z') - 864e5).toISOString().slice(0, 10);
      for (const dir of old.map((x: Json) => String(x.name ?? '')).filter((n: string) => /^\d{4}-\d{2}-\d{2}$/.test(n) && n < y)) {
        const files = ((await st.list(dir, { limit: 1000 })).data ?? []).map((x: Json) => dir + '/' + String(x.name ?? '')).filter((p: string) => p.endsWith('.xlsx'));
        if (files.length) await st.remove(files);
      }
    } catch (_e) { /* the next sheet tries again */ }
    return String(data.signedUrl);
  } catch (e) { console.error('ar sheet file: ' + quiet(e)); return null; }
}
// ---------------------------------------------------------------- phase 5: a request confirmed (decision 41)
// «قواعد المحادثة»: past the day's requests of a conversation — the team takes it from here (the message stays in the inbox)
const REQ_LIMIT = ['وصلتنا طلباتك النهارده 🙏 الفريق هيكمّل معاك في أي طلب جديد.', 'We have your requests for today 🙏 Our team will follow up on anything new.'];
/** «قواعد المحادثة» of a group (settings «ar».rules.<aud>): { req: requests a day from one conversation (0 = no limit), rep: minutes
 *  before the same reply again (0 = none) } — 5 and 10 by default, at most 50 and 240. */
export const RULE_DEF = Object.freeze({ req: 5, rep: 10 });
export function convRules(s: Json, aud: string): { req: number; rep: number } {
  const r: Json = isObj(s) && isObj(s.rules) && isObj(s.rules[aud]) ? s.rules[aud] : {};
  const num = (v: unknown, def: number, max: number) => { if (v == null || v === '') return def; const n = Number(v); return Number.isFinite(n) && n >= 0 ? Math.min(max, Math.round(n)) : def; };
  return { req: num(r.req, RULE_DEF.req, 50), rep: num(r.rep, RULE_DEF.rep, 240) };
}
const REQ_FAIL = ['حصلت مشكلة وأنا ببعت طلبك 🙏 الفريق هيتواصل معاك.', 'Something went wrong sending your request 🙏 the team will get back to you.'];
const LEVELS = ['manager', 'employee', 'all'];
const CHANNELS = ['bell', 'email', 'wa'];
const AFTER = ['remind', 'mgr', 'admin', 'auto'];
type ReqIn = { aud: string; item: Json; details: string; approval: boolean; en?: boolean; conv: Json; party: Json; member: Json | null; who: string; now: string };
/** the approval row, or the team's request — { ok, kind: 'approval' | 'ticket' } */
export async function takeRequest(deps: Deps, r: ReqIn): Promise<{ ok: boolean; kind: string }> {
  const db = deps.db; const it = r.item; const ap: Json = isObj(it.approval) ? it.approval : {};
  const title = String(it.name ?? 'طلب').replace(/[<>]/g, '').trim().slice(0, 120) || 'طلب';
  if (r.approval) {
    const self = isObj(r.member) && r.member.role_id ? String(r.member.role_id) : null;
    const roles = [...new Set((Array.isArray(ap.roles) ? ap.roles : []).map(String).map((x: string) => (x === '@self' ? self : x)).filter(Boolean))] as string[];
    const timeout = Math.min(1440, Math.max(1, Number(ap.timeout) || 15));
    const row = { item_id: String(it.id), aud: r.aud, conversation_id: r.conv.id, ...r.party, title, answers: { details: r.details.slice(0, 400), ...(r.en ? { en: true } : {}) },
      roles: roles.length ? roles : ['admin'], level: LEVELS.includes(String(ap.level)) ? String(ap.level) : 'manager',
      channels: (Array.isArray(ap.channels) ? ap.channels : ['bell']).map(String).filter((c: string) => CHANNELS.includes(c)),
      after: (Array.isArray(ap.after) ? ap.after : []).map(String).filter((c: string) => AFTER.includes(c)),
      timeout_at: new Date(Date.parse(r.now) + timeout * 60000).toISOString(), status: 'pending', created_at: r.now, updated_at: r.now };
    const { error } = await db.from('ar_approvals').insert(row);
    if (error) { console.error('ar approval: ' + (error.code ?? 'insert')); return { ok: false, kind: 'approval' }; }
    return { ok: true, kind: 'approval' };
  }
  const id = await reqTicket(deps, { aud: r.aud, team: String(it.team ?? ''), title, details: r.details, who: r.who, conv: r.conv, now: r.now });
  return { ok: id != null, kind: 'ticket' };
}
/** a request for the item's team (the role's name today — ticket_label_canon's rule), internal: never an order's reason it can't know */
export async function reqTicket(deps: Deps, t: { aud: string; team: string; title: string; details: string; who: string; conv: Json; now: string }): Promise<number | null> {
  const db = deps.db;
  const fallback = t.aud === 'makers' ? 'vendors_followup' : t.aud === 'team' ? 'admin' : 'cs';
  const ids = [t.team, fallback].filter(Boolean);
  const named = rows(await db.from('roles').select('id, name').in('id', ids));
  const role = String((named.find((x) => x.id === t.team) ?? named.find((x) => x.id === fallback) ?? {}).name ?? 'خدمة العملاء');
  const who = String(t.who ?? '').replace(/\+?[0-9٠-٩][0-9٠-٩\s-]{7,}[0-9٠-٩]/g, '').trim().slice(0, 60);
  const desc = ('طلب من الواتساب' + (who ? ' — ' + who : '') + ':\n' + t.details).slice(0, 5000);
  const row = { type: 'internal', title: ('طلب: ' + t.title).slice(0, 80), description: desc, priority: 'normal', assignee_role: role,
    cs_customer_id: t.conv.customer_id ?? null, cs_conversation_id: t.conv.id ?? null, vendor_id: t.conv.vendor_id ?? null,
    created_by: null, created_by_name: AUTO_ACTOR.name, created_by_role: AUTO_ACTOR.role, status: 'open', created_at: t.now, last_update: t.now };
  const { data, error } = await db.from('tickets').insert(row).select('id').single();
  if (error || !isObj(data)) { console.error('ar ticket: ' + (error?.code ?? 'insert')); return null; }
  await db.from('ticket_events').insert([
    { ticket_id: data.id, kind: 'event', actor: null, actor_name: AUTO_ACTOR.name, actor_role: AUTO_ACTOR.role, text: AUTO_ACTOR.name + ' فتح الطلب وعيّنه لدور «' + role + '»', at: t.now },
    { ticket_id: data.id, kind: 'message', actor: null, actor_name: AUTO_ACTOR.name, actor_role: AUTO_ACTOR.role, text: desc, at: t.now },
  ]);
  return Number(data.id);
}

// the inbound hook never breaks a webhook: an error is a code on the console only. The run's wait («الإرسال» — settleOf: every channel,
// 15 Dec) runs after the webhook answered — EdgeRuntime.waitUntil where there is one (the tests, without it, run it in line)
export async function arInboundSafe(deps: Deps, ev: ArInbound): Promise<void> {
  const run = (async () => {
    try { await arInbound({ ...deps, arWait: deps.sleep ?? ((ms: number) => new Promise<void>((ok) => setTimeout(ok, ms))) } as Deps, ev); }
    catch (e) { console.error('ar inbound: ' + quiet(e)); }
  })();
  const rt = (globalThis as { EdgeRuntime?: { waitUntil?: (p: Promise<unknown>) => void } }).EdgeRuntime;
  if (rt && typeof rt.waitUntil === 'function') rt.waitUntil(run); else await run;
}

// ---------------------------------------------------------------- phase 8 prep: the number's switch, the wait, the held reply
/** a number's own row on the page («الأرقام والقنوات» — settings «ar».chans.<id>: { on, cap }); {} when the page never saved it */
export const chanOf = (s: Json, channel: unknown): Json => (isObj(s) && isObj(s.chans) && isObj(s.chans[String(channel)]) ? s.chans[String(channel)] : {});
/** the wait before a reply on a Meta number: between «الإرسال»'s gapMin and gapMax seconds (20–60 by default, 0–120 at most) */
export function gapOf(s: Json, rand: number): number {
  const n = (v: unknown, def: number) => { const x = Number(v); return Number.isFinite(x) && x >= 0 ? Math.min(120, x) : def; };
  const lo = n(s?.gapMin, 20); const hi = Math.max(lo, n(s?.gapMax, 60));
  return Math.round((lo + (hi - lo) * Math.min(1, Math.max(0, rand))) * 1000);
}
/** tomorrow's opening hour in Cairo (the auto-reply's «from», 09:00 by default) as an ISO moment */
export function morningAfter(s: Json, nowMs: number): string {
  const c = cairoClock(nowMs); const [y, m, d] = c.day.split('-').map(Number);
  const hm = /^(\d{1,2}):(\d{2})$/.exec(String(s?.from ?? '')); const hh = hm ? Math.min(23, Number(hm[1])) : 9; const mm = hm ? Math.min(59, Number(hm[2])) : 0;
  return new Date(Date.UTC(y, m - 1, d + 1, hh, mm) - c.offset).toISOString();
}
/**
 * the held replies whose morning came (cs-auto's tick, every 5 minutes): the switch still on for the conversation's people and its number,
 * the conversation not moved on since (any message in or out after it, or closed by the team = dropped, `stale`), a Meta number still inside its 24 hours, and
 * the cap not reached again (else one more day). Sent = the run is `sent` / `queued` at its sending moment (so today's cap counts it).
 */
export async function arSendDue(deps: Deps): Promise<{ sent: number; dropped: number; later: number }> {
  const db = deps.db; const now = deps.now(); const nowMs = Date.parse(now); const out = { sent: 0, dropped: 0, later: 0 };
  const held = rows(await db.from('ar_runs').select('id, aud, channel, conversation_id, meta, at').eq('result', 'held').eq('code', 'cap').order('at').limit(50))
    .filter((r) => isObj(r.meta) && typeof r.meta.due === 'string' && Date.parse(r.meta.due) <= nowMs).slice(0, 20);
  if (!held.length) return out;
  const { data: srow } = await db.from('settings').select('data').eq('section', 'ar').maybeSingle(); const s: Json = isObj(srow?.data) ? srow.data : {};
  const nums = await numbersOf(deps); const { settings } = await autoSettings(deps); const links = await linksOf(deps, nums);
  const today = await autoSentToday(deps, nowMs);
  for (const r of held) {
    const ids: string[] = Array.isArray(r.meta.msgs) ? r.meta.msgs.map(String) : [];
    const drop = async (code: string) => {
      // never sent: the rows say why, like the old rules' held rows («فشل الإرسال» with its code) — functions never delete
      for (const id of ids) {
        const { data: m } = await db.from('cs_messages').select('id, meta, delivery').eq('id', id).maybeSingle();
        if (isObj(m) && m.delivery == null) await db.from('cs_messages').update({ delivery: 'failed', meta: { ...(isObj(m.meta) ? m.meta : {}), due_at: null, error: code } }).eq('id', id);
      }
      await db.from('ar_runs').update({ result: 'skipped', code, meta: { ...r.meta, msgs: [] } }).eq('id', r.id); out.dropped++;
    };
    const live = s.live === true || (Array.isArray(s.liveFor) && s.liveFor.includes(r.aud));
    if (!live || (r.aud !== 'team' && chanOf(s, r.channel).on === false)) { await drop('off'); continue; }
    const { data: c } = await db.from('cs_conversations').select('id, channel, status, external_id, customer_id, vendor_id, member_id, last_in_at').eq('id', r.conversation_id).maybeSingle();
    if (!isObj(c) || !ids.length) { await drop('lost'); continue; }
    // closed by the team since it was held = it moved on too (Safwat 15 Dec — 2026-12-15-autoreply-switch.md decision 2): yesterday's
    // fixed reply does not open a chat the team finished. (On a QR number it could not go anyway: the bridge takes the open chats' rows)
    if (c.status === 'اتحلت') { await drop('stale'); continue; }
    // the same gates arInbound used, read again at the sending moment: the person still the number's one (partyOk), and a customer
    // not blocked / merged / turned the automatic messages off since
    if (!(await partyOk(deps, String(r.aud ?? ''), c))) { await drop('party'); continue; }
    if (r.aud === 'customers' && c.customer_id) {
      const { data: cu } = await db.from('cs_customers').select('id, auto_consent, blocked_at, merged_into').eq('id', c.customer_id).maybeSingle();
      if (isObj(cu) && (cu.blocked_at || cu.merged_into || cu.auto_consent === false)) { await drop('blocked'); continue; }
    }
    const { data: later } = await db.from('cs_messages').select('id').eq('conversation_id', c.id).in('kind', ['in', 'out']).gt('created_at', r.at).limit(1);
    if (Array.isArray(later) && later.length) { await drop('stale'); continue; }
    const ch = String(c.channel);
    if (!onBridge(nums, ch) && (!c.last_in_at || nowMs - Date.parse(String(c.last_in_at)) > 24 * 3_600_000)) { await drop('window'); continue; }
    const chan = chanOf(s, ch); const cap = Number(chan.cap) > 0 ? Math.round(Number(chan.cap)) : autoCap(settings, nums, ch);
    if (isWa(ch) && (today[ch] ?? 0) + ids.length > cap) { await db.from('ar_runs').update({ meta: { ...r.meta, due: morningAfter(s, nowMs) } }).eq('id', r.id); out.later++; continue; }
    const msgs = rows(await db.from('cs_messages').select('id, text, meta').in('id', ids).is('delivery', null)).sort((a, b) => ids.indexOf(String(a.id)) - ids.indexOf(String(b.id)));
    const phone = c.external_id && /^\d{6,15}$/.test(String(c.external_id)) ? String(c.external_id) : null;
    const t = { channel: ch, convId: String(c.id), externalId: c.external_id ? String(c.external_id) : null, phone, customerId: c.customer_id ? String(c.customer_id) : null, lastInAt: c.last_in_at ?? null };
    let result = 'sent'; let fail: string | null = null;
    for (const m of msgs) {
      await db.from('cs_messages').update({ delivery: 'queued', meta: { ...(isObj(m.meta) ? m.meta : {}), due_at: null, queued_at: now } }).eq('id', m.id);
      const sent = await deliver(deps, links, t, String(m.id), { text: String(m.text ?? ''), mode: 'text', params: [], template: null }, settings);
      if (sent.status === 'failed') { result = 'failed'; fail = sent.code ?? 'failed'; break; }
      if (sent.status === 'queued') result = 'queued';
    }
    await db.from('ar_runs').update({ result, code: fail, at: now, meta: { ...r.meta, held_at: r.at } }).eq('id', r.id);
    if (result !== 'failed') { out.sent++; today[ch] = (today[ch] ?? 0) + msgs.length; }
  }
  return out;
}

/**
 * phase 7 (decision 43): is the thread's party still its number's? A member / a maker: exactly one active profile / one maker (not
 * archived) has the thread's number (his phone or his second phone), and it is the one on the thread. A customer on WhatsApp: the thread's
 * customer is the number's own (or the one it merged into), or a WhatsApp contact of his has the number. Messenger / Instagram threads are
 * their contact's (the team links them by hand). No party on the thread (a stranger) = nothing to check.
 */
export async function partyOk(deps: Deps, aud: string, conv: Json): Promise<boolean> {
  const db = deps.db; const ext = String(conv.external_id ?? ''); const phone = /^\d{6,15}$/.test(ext) ? normPhone(ext) : '';
  const same = (v: unknown) => !!v && normPhone(String(v)) === phone;
  if (aud === 'team') {
    if (!conv.member_id) return true; if (!phone) return false;
    const L = rows(await db.from('profiles').select('id, phone, status').eq('status', 'active').limit(2000)).filter((r) => same(r.phone));
    return L.length === 1 && String(L[0].id) === String(conv.member_id);
  }
  if (aud === 'makers') {
    if (!conv.vendor_id) return true; if (!phone) return false;
    const L = rows(await db.from('vendors').select('id, phone, alt_phone, archived_at').limit(5000)).filter((r) => !r.archived_at && (same(r.phone) || same(r.alt_phone)));
    return L.length === 1 && String(L[0].id) === String(conv.vendor_id);
  }
  if (!conv.customer_id || !isWa(conv.channel)) return true; if (!phone) return false;
  const cid = String(conv.customer_id);
  const { data: own } = await db.from('cs_customers').select('id, merged_into').eq('phone', phone).maybeSingle();
  if (isObj(own) && (String(own.id) === cid || String(own.merged_into ?? '') === cid)) return true;
  const { data: ct } = await db.from('cs_contacts').select('id').eq('platform', 'whatsapp').eq('external_id', phone).eq('customer_id', cid).limit(1);
  return Array.isArray(ct) && ct.length > 0;
}
