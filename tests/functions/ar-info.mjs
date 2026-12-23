// The customers' «معلومات إبتكر» as the migration writes it (0296) — the engine's and the runner's tests read the same rows the site gets.
import { readFileSync } from 'node:fs';
const SQL = readFileSync(new URL('../../supabase/migrations/0296_ar_customer_info.sql', import.meta.url), 'utf8');
const un = (s) => s.replace(/''/g, "'");
export const INFO = [...SQL.matchAll(/\(\d+, '([0-9a-f-]{36})', '(\w+)', '((?:[^']|'')*)',\n {3}'((?:[^']|'')*)'\)/g)]
  .map((m) => ({ id: m[1], aud: 'customers', kind: m[2], name: un(m[3]), active: true, spec: JSON.parse(un(m[4])) }));
export const WORDS = Object.fromEntries([...SQL.matchAll(/\('(a223[0-9a-f-]{32})'::uuid, '((?:[^']|'')*)'::jsonb, '((?:[^']|'')*)'::jsonb\)/g)].map((m) => [m[1], [JSON.parse(un(m[2])), JSON.parse(un(m[3]))]]));
/** the seed's customers' rows as they are after the migration */
export const customersAfter = (items) => items.filter((x) => x.aud === 'customers').map((x) => {
  const w = WORDS[x.id]; const s = { ...x.spec }; const add = (a, b) => [...(a || []), ...b.filter((k) => !(a || []).includes(k))];
  if (w) { s.keys = add(s.keys, w[0]); s.keysEn = add(s.keysEn, w[1]); }
  if (x.id.endsWith('000016')) s.keysEn = s.keysEn.filter((k) => k !== 'order');
  if (x.id.endsWith('000059')) s.keys = s.keys.filter((k) => k !== 'التاكيد').concat('حاله التاكيد');
  if (x.id.endsWith('000080')) { s.text = '{المنتج} بيوصلك في خلال {مدة_التوصيل} من تأكيد الأوردر (تصنيع وتوصيل) 🙏 وأول ما يخرج هنبلّغك هنا.'; s.textEn = '{المنتج} reaches you within {مدة_التوصيل} of confirming the order (making and delivery) 🙏 We will tell you here once it is on its way.'; }
  return { ...x, spec: s };
}).concat(INFO);
