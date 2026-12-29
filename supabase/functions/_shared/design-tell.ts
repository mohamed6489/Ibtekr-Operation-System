// design-tell: a message about a customer's own design, whoever starts it — a member from the review (`design`) or the clock (`notify`).
// It goes the way every customer message goes: the customers' number on his own chat (customerSend), and Resend to an e-mail address.
import { customerOptedOut, customerSend, linksOf } from './cs-auto-run.ts';
import { firstName } from './agent-actions.js';
import { PAGE, langOf, newToken, productIn, tokenHash } from './design.js';
import { designText } from './design-msg.js';

// deno-lint-ignore no-explicit-any
type Json = Record<string, any>;
type Env = Record<string, string | undefined>;
// deno-lint-ignore no-explicit-any
export type TellDeps = { env: Env; db: any; now: () => string; fetch: typeof fetch };
const EMAIL = /^[^\s@<>"',;]{1,64}@[^\s@<>"',;]{1,180}\.[a-z]{2,24}$/i;
const isObj = (v: unknown): v is Json => v !== null && typeof v === 'object' && !Array.isArray(v);

/** The product's page on this design: what a link opens, whoever it is for. */
export async function pageUrl(env: Env, p: Json | null, d: Json, param: 'edit' | 'approve', token: string, extra = ''): Promise<string> {
  const lang = langOf(d.lang);
  return await Promise.resolve(`${env.DESIGN_PAGE || PAGE}/?${param}=${token}${p ? '&product=' + productIn(p, lang) : ''}&lang=${lang}${extra}`);
}
// deno-lint-ignore no-explicit-any
export async function linkFor(db: any, d: Json, kind: 'edit' | 'approve', days: number, by: string | null): Promise<string> {
  const token = newToken();
  const { data, error } = await db.rpc('design_link_new', { p_id: d.id, p_hash: await tokenHash(token), p_kind: kind, p_days: days, p_by: by });
  if (error || !isObj(data) || data.ok !== true) throw new Error('design_link_new ' + ((error as Json)?.code ?? 'db'));
  return token;
}
/** His first name, letters only: a link or a number typed as a name is no greeting. */
export const called = (v: unknown): string => { const n = String(firstName(v) ?? ''); return /^[\p{L}\p{M}'’-]{1,30}$/u.test(n) ? n : ''; };
/** The order's own e-mail, from WooCommerce's billing. */
export const orderMail = (o: Json | null): string => { const m = o?.raw?.billing?.email; return typeof m === 'string' && EMAIL.test(m.trim()) ? m.trim() : ''; };

/** One message on the ways it may go; the answer is how each one went (`sent` · `queued` · `failed` · why it did not). */
export async function sayDesign(cd: TellDeps, o: Json, msg: { text: string; subject: string }, via: string[], to: string): Promise<Json> {
  const { env, db } = cd, sent: Json = {};
  if (via.includes('wa')) {
    try {
      const { data: n } = await db.from('settings').select('data').eq('section', 'notif').maybeSingle();
      const tpl = /^[a-z0-9_]{1,120}$/.test(String(n?.data?.whatsappTemplate ?? '')) ? String(n.data.whatsappTemplate) : 'ibtekr_alert';
      sent.wa = (await customerSend(cd, await linksOf(cd), o, msg.text, 'design', tpl, 'ar')).status;
    } catch (e) { console.error('design say wa: ' + String((e as Error)?.message ?? 'error').replace(/[^\w: .-]/g, '').slice(0, 200)); sent.wa = 'failed'; }
  }
  if (via.includes('mail')) {
    const key = String(env.RESEND_API_KEY ?? '').trim();
    if (!to) sent.mail = 'no_contact'; else if (!key) sent.mail = 'not_linked'; else if (await customerOptedOut(cd, o)) sent.mail = 'opted_out';
    else {
      try {
        const res = await cd.fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
          body: JSON.stringify({ from: String(env.RESEND_FROM ?? '').trim() || 'alerts@ibtekr.club', to: [to], subject: msg.subject, text: msg.text }), signal: AbortSignal.timeout(15_000) });
        sent.mail = res.ok ? 'sent' : 'failed';
      } catch { sent.mail = 'failed'; }
    }
  }
  return sent;
}

/** What the clock sends (design_tell_due — 0349): «اتوافق عليه» and «اتطبع» where the settings say so, and one reminder to a customer
 *  we asked who has not answered. Each once: the design is marked first, so a run that dies in the middle does not say it twice. */
export async function tellDue(cd: TellDeps): Promise<Json | null> {
  const { db, env, now } = cd;
  const { data: due, error } = await db.rpc('design_tell_due');
  if (error) return null; // 0349 not applied yet
  const list = (Array.isArray(due) ? due : []).filter((x: Json) => isObj(x) && ['ok', 'printed', 'nudge'].includes(String(x.kind))).slice(0, 40);
  const out: Json = { due: list.length, sent: 0 };
  if (!list.length) return out;
  const { data: c0 } = await db.rpc('design_cfg'); const cfg: Json = isObj(c0) ? c0 : {}, chan: Json = isObj(cfg.chan) ? cfg.chan : {};
  const via = ['wa', 'mail'].filter((k) => chan[k] !== false), days = Math.min(60, Math.max(1, Math.floor(Number(cfg.link_days)) || 7));
  for (const x of list) {
    try {
      const { data: d } = await db.from('designs').select('id, no, design_product_id, lang, status, wait, asked, order_id, locked_at, told, sent').eq('id', x.id).maybeSingle();
      const { data: o } = isObj(d) && d.order_id != null ? await db.from('orders').select('id, number, customer_name, customer_phone, status, deleted_at, raw').eq('id', d.order_id).maybeSingle() : { data: null };
      if (!isObj(d) || !isObj(o) || o.deleted_at) continue;
      const told: string[] = Array.isArray(d.told) ? d.told : [];
      if (told.includes(x.kind)) continue;
      const { data: mark } = await db.from('designs').update({ told: [...told, x.kind] }).eq('id', d.id).eq('status', d.status).select('id');
      if (!(mark ?? []).length) continue;
      const { data: dp } = await db.from('design_products').select('id, product_id').eq('id', d.design_product_id).maybeSingle();
      const { data: p } = dp ? await db.from('products').select('id, name, translation_ids').eq('id', dp.product_id).maybeSingle() : { data: null };
      const arId = p ? productIn(p, langOf(d.lang)) : null;
      const { data: own } = arId != null && Number(arId) !== Number(p.id) ? await db.from('products').select('id, name').eq('id', Number(arId)).maybeSingle() : { data: null };
      const kind = x.kind === 'nudge' ? (d.wait === 'agree' ? 'approve' : 'edit') : x.kind;
      const link = x.kind === 'nudge' ? await pageUrl(env, p, d, kind, await linkFor(db, d, kind, days, null)) : '';
      const msg = designText({ kind, again: x.kind === 'nudge', no: d.no, customer: called(o.customer_name), product: own?.name ?? p?.name ?? '', note: x.kind === 'nudge' ? d.asked ?? '' : '', link, days });
      if (!msg.ok) continue;
      // a reminder goes on the way the first one went
      const ways = x.kind === 'nudge' && Array.isArray(d.sent) && d.sent.length ? via.filter((k) => d.sent.includes(k)) : via;
      const sent = await sayDesign(cd, o, { text: String(msg.text), subject: String(msg.subject) }, ways, orderMail(o));
      if (!Object.values(sent).some((s) => ['sent', 'queued'].includes(String(s)))) continue;
      out.sent++;
      if (x.kind === 'nudge') await db.from('design_events').insert({ design_id: d.id, what: 'sent' });
    } catch (e) { console.error('design tell: ' + String((e as Error)?.message ?? 'error').replace(/[^\w: .-]/g, '').slice(0, 200)); }
  }
  void now;
  return out;
}
