// deno-lint-ignore-file no-explicit-any
// The database's part of the campaigns (0285: cs_campaign_pace / cs_campaign_gate / cs_campaign_counts) over the fake tables of fakes.ts,
// for the two senders' tests. The SQL itself is tested on a real Postgres by supabase/tests/rls_campaign_safety.sql — the same rules here.
//   let db: any; db = fakeDb(seed, { rpc: { ...campaignRpcs(() => db, () => NOW) } })
type Row = Record<string, any>;
const WENT = ['sent', 'delivered', 'read', 'replied', 'ordered'];
const LOOKED = ['no_phone', 'missing_var', 'not_on_whatsapp'];
const tried = (r: Row) => WENT.includes(r.status) || (r.status === 'failed' && !LOOKED.includes(String(r.error ?? '')));
const refused = (r: Row) => r.status === 'failed' && ![...LOOKED, 'uncertain'].includes(String(r.error ?? ''));
const looked = (r: Row) => r.status === 'failed' && r.error === 'not_on_whatsapp';
const t = (v: unknown) => { const n = Date.parse(String(v ?? '')); return Number.isFinite(n) ? n : -Infinity; };
const top = (rows: Row[], k: string) => { const l = rows.filter((r) => r[k]).sort((a, b) => t(b[k]) - t(a[k]) || Number(b.id) - Number(a.id)); return l.length ? l[0] : null; };
/** the customers with an order that did not reach them: given by the test (the orders' side is SQL's) */
export function campaignRpcs(db: () => any, now: () => string, open: () => string[] = () => []): Record<string, (args: any) => unknown> {
  const rows = (name: string): Row[] => db().rows(name);
  return {
    cs_campaign_pace: ({ p_channel, p_day, p_now }: any) => {
      const ks = new Set(rows('cs_campaigns').filter((k) => k.channel === p_channel).map((k) => k.id));
      const mine = rows('cs_campaign_recipients').filter((r) => ks.has(r.campaign_id));
      const from = t(p_now) - 3600e3; const seen = mine.filter((r) => r.at && t(r.at) >= Math.min(t(p_day), from));
      const day = seen.filter((r) => tried(r) && t(r.at) >= t(p_day)); const hour = seen.filter((r) => tried(r) && t(r.at) > from);
      const last = top(seen.filter((r) => tried(r) || looked(r)), 'at'); const by: Row = {};
      for (const r of day) by[r.campaign_id] = (by[r.campaign_id] ?? 0) + 1;
      return { day: day.length, hour: hour.length, hour_at: hour.length ? hour.map((r) => r.at).sort()[0] : null, sent_at: top(seen.filter(tried), 'at')?.at ?? null, last_id: last?.id ?? null, last_at: last?.at ?? null, last_bad: last ? refused(last) : false,
        claimed_at: top(mine.filter((r) => r.status === 'queued'), 'claimed_at')?.claimed_at ?? null, by };
    },
    cs_campaign_gate: ({ p_recipient, p_complaint, p_again_days }: any) => {
      const r = rows('cs_campaign_recipients').find((x) => Number(x.id) === Number(p_recipient)); const k = r && rows('cs_campaigns').find((x) => x.id === r.campaign_id); const c = r && rows('cs_customers').find((x) => x.id === r.customer_id);
      if (!r || !k || !c) return 'gone';
      if (c.consent !== true) return 'opted_out'; if (c.blocked_at) return 'blocked'; if (c.merged_into) return 'merged';
      if ((k.exclude_ids ?? []).includes(c.id)) return 'excluded';
      if (k.skip_open_orders !== false && open().includes(c.id)) return 'open_order';
      if (p_complaint === true && rows('cs_conversations').some((v) => v.customer_id === c.id && v.status !== 'اتحلت' && (v.tags ?? []).includes('شكوى'))) return 'complaint';
      const others = rows('cs_campaign_recipients').filter((x) => x.customer_id === c.id);
      if (Number(p_again_days) > 0 && others.some((x) => x.campaign_id !== r.campaign_id && WENT.includes(x.status) && t(x.at) > t(now()) - Number(p_again_days) * 864e5)) return 'recent';
      if (others.some((x) => looked(x) && t(x.at) > t(now()) - 90 * 864e5)) return 'no_whatsapp';
      return null;
    },
    cs_campaign_counts: ({ p_campaign }: any) => {
      const k = rows('cs_campaigns').find((x) => x.id === p_campaign); if (!k) return null;
      const all = rows('cs_campaign_recipients').filter((r) => r.campaign_id === p_campaign); const by: Row = {}; for (const r of all) by[r.status] = (by[r.status] ?? 0) + 1;
      const from = k.run_from ? t(k.run_from) : -Infinity; const run = all.filter((r) => tried(r) && t(r.at) >= from);
      const lastGood = Math.max(-Infinity, ...run.filter((r) => !refused(r)).map((r) => t(r.at))); const lastTry = Math.max(-Infinity, ...run.map((r) => t(r.at)));
      const stop = (l: Row[]) => l.filter((r) => r.status === 'replied' && r.error === 'stop').length;
      return { status: k.status, stopped: k.stats?.stopped ?? null, by, stops: stop(all), run: { tried: run.length, refused: run.filter(refused).length, stops: stop(run),
        streak: run.filter((r) => refused(r) && t(r.at) > lastGood).length, misses: all.filter((r) => looked(r) && t(r.at) >= from && t(r.at) > lastTry).length } };
    },
  };
}
