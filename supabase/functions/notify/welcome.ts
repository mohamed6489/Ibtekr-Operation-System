// PW-001 v1 — the makers' portal welcome message on WhatsApp (docs/superpowers/plans/2026-12-29-portal-welcome.md). A row of
// vendor_logins marked welcome_due ('new' or 'reset') is sent the message of its kind from the «المبتكرين» number: the text from
// the portal's settings over the default one, the variables filled from the maker's row and the temporary password from Vault.
// The row is the lock (a conditional update takes it), so two runs never send the same row twice, and the delivery comes back on
// the row through cs_messages' trigger (0410).
//   · §2 decision 2: within a minute, even in the quiet hours — this runs on the fast poke, not on the quarter's round.
//   · §2 decision 8: the manual button marks the row itself, so no switch is read here (the switch is read where the row is marked).
//   · §2 decision 9: the password never leaves the message: no console, no return value, no sync_state, no thrown Error.
// No import from index.ts (that would be a circle): the Deps this needs is the little of it that is used here, and the daily cap,
// the template and the link come in as tools built by index.ts.
import { type Deps, type Links, makerKey, makerNumbers, makerSend, numbersOf, linksOf } from '../_shared/cs-auto-run.ts';
import '../_shared/portal-welcome.js';

type Json = Record<string, unknown>;
type Row = Record<string, any>;
export type WelcomeCtx = { now: string; nowMs: number; settings: Record<string, Json> };
export type WelcomeTools = {
  cap: (ch: string) => Promise<number>; // numberCapOf − waUsedToday for this number (index.ts builds it like sendOutside)
  template: string; // waTemplateOf(ctx.notif)
  prefer: (string | null)[]; // [null, defaultsOf(ctx.settings.notif_wa).vendors]
  portalUrl: string; // PORTAL_URL, else DEFAULT_PORTAL_URL
};
export type WelcomeCounts = { picked: number; sent: number; queued: number; failed: number; no_phone: number; not_linked: number; no_password: number; disabled: number; capped: number };
const W = (globalThis as any).IBPortalWelcome;
const rows = (r: any): Row[] => (Array.isArray(r?.data) ? r.data : []);
const isObj = (v: unknown): v is Json => v !== null && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown) => (v == null ? '' : String(v));

export async function portalWelcome(deps: Deps, ctx: WelcomeCtx, tools: WelcomeTools): Promise<WelcomeCounts> {
  const out: WelcomeCounts = { picked: 0, sent: 0, queued: 0, failed: 0, no_phone: 0, not_linked: 0, no_password: 0, disabled: 0, capped: 0 };
  const pending = rows(await deps.db.from('vendor_logins')
    .select('vendor_id, username, email, status, welcome_due')
    .not('welcome_due', 'is', null)
    .order('updated_at')
    .limit(20));
  out.picked = pending.length;
  if (!pending.length) return out;
  const ids = pending.map((r) => String(r.vendor_id));
  const makers = new Map<string, Row>();
  for (const v of rows(await deps.db.from('vendors').select('id, name, phone, status, archived_at').in('id', ids))) makers.set(String(v.id), v);
  const cfg = W.config(isObj(ctx.settings.portal) ? (ctx.settings.portal as Json).welcome : null);
  const company = str(isObj(ctx.settings.general) ? (ctx.settings.general as Json).company : '');
  const nums = await numbersOf(deps);
  const numOf = await makerNumbers(deps, nums, ids.map((v) => ({ vendor: v, prefer: tools.prefer as any })));
  let links: Links | null = null;
  const left = new Map<string, number>();

  // the row is marked with what came of it — and a failure says a code, never a word of the message
  const finish = async (id: string, kind: string, res: string, msg?: string | null) => {
    await deps.db.from('vendor_logins').update({ welcome_result: res, welcome_kind: kind, welcome_at: ctx.now, ...(msg ? { welcome_msg: msg } : {}) }).eq('vendor_id', id);
    out[res as keyof WelcomeCounts] = (out[res as keyof WelcomeCounts] as number) + 1;
    if (res !== 'sent' && res !== 'queued') console.error('notify welcome ' + res + ' ' + kind); // codes only
  };

  for (const row of pending) {
    const id = String(row.vendor_id);
    const kind = str(row.welcome_due);
    const v = makers.get(id);
    // 1. a maker who is gone, stopped, or whose account is stopped: nothing is sent
    if (!v || v.archived_at || v.status === 'inactive' || row.status === 'disabled') { await finish(id, kind, 'disabled'); continue; }
    // 2. the makers' number this maker's message would go out from
    const ch = numOf.get(makerKey(id, tools.prefer as any));
    if (!ch) { await finish(id, kind, 'not_linked'); continue; }
    // 3. no phone: no conversation is made for nothing
    if (!str(v.phone).trim()) { await finish(id, kind, 'no_phone'); continue; }
    // 4. the day's cap of that number: the row waits, it is not lost, and the next run tries again
    if (!left.has(ch)) left.set(ch, await tools.cap(ch));
    if ((left.get(ch) as number) <= 0) {
      await deps.db.from('vendor_logins').update({ welcome_result: 'capped', welcome_kind: kind, welcome_at: ctx.now })
        .eq('vendor_id', id).eq('welcome_due', kind).neq('welcome_result', 'capped');
      out.capped += 1;
      continue;
    }
    // 5. the lock: whoever takes the row sends it, and only one run can take it
    const took = await deps.db.from('vendor_logins').update({ welcome_due: null }).eq('vendor_id', id).eq('welcome_due', kind).select('vendor_id');
    if (!rows(took).length) continue;
    // 6. the temporary password from Vault (the server's own door)
    const pw = await deps.db.rpc('vendor_login_temp_for_send', { p_vendor: id }).then((r: any) => (r && !r.error ? r.data : null)).catch(() => null); // the rpc's answer, never a thrown one
    if (typeof pw !== 'string' || !pw) { await finish(id, kind, 'no_password'); continue; }
    // 7. the text of this kind, filled
    const text = W.render(cfg[kind].text, { 'المبتكر': v.name, 'اسم_الشركة': company, 'لينك_البوابة': tools.portalUrl, 'اسم_المستخدم': row.username, 'الإيميل': row.email, 'الباسورد': pw });
    // 8. out it goes
    if (!links) links = await linksOf(deps, nums);
    const r = await makerSend(deps, links, v, text, 'portal-welcome', tools.template, 'ar', { prefer: tools.prefer as any })
      .catch(() => ({ status: 'failed', channel: null, msg: null as string | null }));
    const res = r.status === 'no_contact' ? 'no_phone' : r.status;
    if (res === 'queued' || res === 'sent') left.set(ch, (left.get(ch) as number) - 1);
    // 9. the bridge may have sent it before welcome_msg was written: the trigger then found no row, so the delivery is read here
    let final = res;
    if (res === 'queued' && r.msg) {
      const one = rows(await deps.db.from('cs_messages').select('delivery').eq('id', r.msg).limit(1))[0];
      if (one && ['sent', 'delivered', 'read'].includes(str(one.delivery))) final = 'sent';
      else if (one && str(one.delivery) === 'failed') final = 'failed';
    }
    await finish(id, kind, final, r.msg ?? null);
  }
  return out;
}
