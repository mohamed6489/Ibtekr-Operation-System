// deno-lint-ignore-file no-explicit-any
// «الرد الآلي» phase 5 (docs/superpowers/plans/2026-12-06-autoreply-live.md decision 41): what happens to a request after its «تأكيد», every
// cs-auto tick (5 minutes):
//   * decided and not told → the requester gets the line on his own conversation: approved («الفريق بيشتغل عليه») · rejected (the
//     conversation goes to the team, the note of who decided after it) — 0248's ar_approval_decide wrote the decision
//   * approved and its team's request solved / closed → «done» and «تم ✅»
//   * pending past its time with «إرسال تلقائي» (`after` has 'auto') → «expired»: a request for its team (nothing done for him on its own —
//     decision 1) and «طلبك اتحوّل للفريق»; without 'auto' it keeps waiting (the bell's «المهلة خلصت» says it — notify)
// The line goes only while the auto-reply is on for the requester's audience (`live` / `liveFor`) — else `told = 'off'`, never sent
// later. A blocked / merged customer or one who turned the automatic messages off is told nothing. No phone, no message text in any log.
import { linksOf, numbersOf, autoSettings, quiet, sendAuto, type Deps } from './cs-auto-run.ts';
import { reqTicket } from './ar-run.ts';

type Json = Record<string, any>;
const isObj = (v: unknown): v is Json => v !== null && typeof v === 'object' && !Array.isArray(v);
const rows = (r: { data?: unknown }) => (Array.isArray(r?.data) ? r.data as Json[] : []);
const clean = (s: unknown, n: number) => String(s ?? '').replace(/[{}<>]/g, '').replace(/\+?[0-9٠-٩][0-9٠-٩\s-]{7,}[0-9٠-٩]/g, '').replace(/\s+/g, ' ').trim().slice(0, n);

export const TOLD: Record<string, [string, string]> = {
  approved: ['تمام 👌 اتوافق على طلبك «{الطلب}»، والفريق بيشتغل عليه — هبلغك هنا أول ما يخلص.', 'Good news 👌 your request «{الطلب}» was approved and the team is on it — I\'ll tell you here once it\'s done.'],
  rejected: ['للأسف مانقدرش ننفّذ طلبك «{الطلب}» دلوقتي 🙏{السبب} الفريق هيتواصل معاك هنا.', 'Sorry, we can\'t do your request «{الطلب}» right now 🙏{السبب} the team will get back to you here.'],
  done: ['تم ✅ طلبك «{الطلب}» خلص.', 'Done ✅ your request «{الطلب}» is complete.'],
  expired: ['طلبك «{الطلب}» اتحوّل للفريق وهيتواصلوا معاك هنا 🙏', 'Your request «{الطلب}» went to the team — they\'ll get back to you here 🙏'],
};
const AUD: Record<string, string> = { customers: 'customers', makers: 'makers', team: 'team' };
/** the line the requester gets, filled (pure) */
export function toldLine(kind: string, title: string, note: string | null, en: boolean): string {
  const L = en ? 1 : 0; const t = TOLD[kind]; if (!t) return '';
  const why = note ? (en ? ' (' + clean(note, 200) + ')' : ' (' + clean(note, 200) + ')') : '';
  return t[L].replace('{الطلب}', clean(title, 80)).replace('{السبب}', why ? why + (en ? '.' : '.') : '').replace(/\s+([.،,])/g, '$1').replace(/\s{2,}/g, ' ').trim();
}

export async function approvalsTick(deps: Deps): Promise<Json> {
  const db = deps.db; const now = deps.now(); const nowMs = Date.parse(now);
  const out = { told: 0, off: 0, done: 0, expired: 0, failed: 0 };
  // usage plan decision 21: one look first — nothing pending, nothing approved (its team's request may end) and nothing decided still to
  // tell = none of the three reads below has anything to find (the cron asks every 5 minutes; most of the time there is none)
  const gate = await db.from('ar_approvals').select('id').or('status.eq.pending,status.eq.approved,told.is.null').limit(1);
  if (!gate.error && Array.isArray(gate.data) && !gate.data.length) return out;
  const cols = 'id, item_id, aud, conversation_id, customer_id, vendor_id, member_id, title, answers, after, timeout_at, status, note, ticket_id, told';
  // 1) pending past their time with «إرسال تلقائي» → expired + the team's request
  const late = rows(await db.from('ar_approvals').select(cols).eq('status', 'pending').lte('timeout_at', now).limit(100))
    .filter((a) => Array.isArray(a.after) && a.after.includes('auto'));
  for (const a of late) {
    const { data: it } = a.item_id ? await db.from('ar_items').select('spec').eq('id', a.item_id).maybeSingle() : { data: null };
    const { data: cv } = a.conversation_id ? await db.from('cs_conversations').select('id, customer_id, vendor_id').eq('id', a.conversation_id).maybeSingle() : { data: null };
    const t = await reqTicket(deps, { aud: String(a.aud), team: String(isObj(it?.spec) ? it.spec.team ?? '' : ''), title: String(a.title), details: String(isObj(a.answers) ? a.answers.details ?? '' : '') + '\n(محدش وافق في المهلة)',
      who: '', conv: isObj(cv) ? cv : { id: a.conversation_id, customer_id: a.customer_id, vendor_id: a.vendor_id }, now });
    const { error } = await db.from('ar_approvals').update({ status: 'expired', ticket_id: t, updated_at: now }).eq('id', a.id).eq('status', 'pending');
    if (!error) out.expired++;
  }
  // 2) approved whose team's request is solved / closed → done
  const ap = rows(await db.from('ar_approvals').select('id, ticket_id').eq('status', 'approved').not('ticket_id', 'is', null).limit(200));
  if (ap.length) {
    const T = rows(await db.from('tickets').select('id, status').in('id', ap.map((a) => a.ticket_id)));
    const fin = new Set(T.filter((t) => t.status === 'resolved' || t.status === 'closed').map((t) => String(t.id)));
    for (const a of ap.filter((x) => fin.has(String(x.ticket_id)))) {
      const { error } = await db.from('ar_approvals').update({ status: 'done', told: null, told_at: null, updated_at: now }).eq('id', a.id).eq('status', 'approved');
      if (!error) out.done++;
    }
  }
  // 3) tell what was decided / done / expired (one line each)
  const todo = rows(await db.from('ar_approvals').select(cols).in('status', ['approved', 'rejected', 'done', 'expired']).is('told', null).limit(50));
  if (!todo.length) return out;
  const { data: srow } = await db.from('settings').select('data').eq('section', 'ar').maybeSingle();
  const s: Json = isObj(srow?.data) ? srow.data : {};
  const liveFor = (aud: string) => s.live === true || (Array.isArray(s.liveFor) && s.liveFor.includes(aud));
  const nums = await numbersOf(deps); const links = await linksOf(deps, nums); const { settings } = await autoSettings(deps);
  for (const a of todo) {
    const kind = String(a.status); const mark = (told: string) => db.from('ar_approvals').update({ told, told_at: now, updated_at: now }).eq('id', a.id).is('told', null);
    if (!liveFor(AUD[String(a.aud)] ?? '')) { await mark('off'); out.off++; continue; }
    const { data: conv } = a.conversation_id ? await db.from('cs_conversations').select('id, channel, external_id, customer_id, last_in_at').eq('id', a.conversation_id).maybeSingle() : { data: null };
    if (!isObj(conv)) { await mark('off'); out.off++; continue; }
    if (conv.customer_id) {
      const { data: cu } = await db.from('cs_customers').select('blocked_at, merged_into, auto_consent').eq('id', conv.customer_id).maybeSingle();
      if (isObj(cu) && (cu.blocked_at || cu.merged_into || cu.auto_consent === false)) { await mark('off'); out.off++; continue; }
    }
    const en = isObj(a.answers) && a.answers.en === true;
    const text = toldLine(kind, String(a.title), kind === 'rejected' ? (a.note ? String(a.note) : null) : null, en);
    const phone = conv.external_id && /^\d{6,15}$/.test(String(conv.external_id)) ? String(conv.external_id) : null;
    const t = { channel: String(conv.channel), convId: String(conv.id), externalId: conv.external_id ? String(conv.external_id) : null, phone, customerId: conv.customer_id ? String(conv.customer_id) : null, lastInAt: conv.last_in_at ?? now };
    let ok = false;
    try { const r = await sendAuto(deps, links, t, { text, mode: 'text', params: [], template: null, ruleId: 'ar-approval' }, settings); ok = r.status !== 'failed'; } catch (e) { console.error('ar approval tell: ' + quiet(e)); }
    if (!ok) { out.failed++; continue; } // tried again next tick
    await mark(kind); out.told++;
    // rejected / expired: the conversation is the team's now (the engine keeps quiet till a member answers — ar_states.flags.handed)
    if (kind === 'rejected' || kind === 'expired') {
      const { data: st } = await db.from('ar_states').select('flags').eq('conversation_id', conv.id).maybeSingle();
      const flags = { ...(isObj(st?.flags) ? st.flags : {}), handed: true, handedAt: nowMs, choices: [], req: '', reqText: '', pending: '' };
      await db.from('ar_states').upsert({ conversation_id: conv.id, flags, updated_at: now }, { onConflict: 'conversation_id' });
    }
  }
  return out;
}
