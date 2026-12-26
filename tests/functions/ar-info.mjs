// The customers' «معلومات إبتكر» and words as the migrations write them (0295 · 0296 · 0298 · 0302) — the engine's and the runner's tests read the same rows the site gets.
import { readFileSync } from 'node:fs';
const read = (f) => readFileSync(new URL('../../supabase/migrations/' + f, import.meta.url), 'utf8');
const SQL = read('0296_ar_customer_info.sql'); const SQL2 = read('0298_ar_customer_words.sql'); const SQL0 = read('0295_ar_site_product.sql');
const un = (s) => s.replace(/''/g, "'");
const itemsOf = (sql) => [...sql.matchAll(/\(\d+, '([0-9a-f-]{36})', '(\w+)', '((?:[^']|'')*)',\n {3}'((?:[^']|'')*)'\)/g)]
  .map((m) => ({ id: m[1], aud: 'customers', kind: m[2], name: un(m[3]), active: true, spec: JSON.parse(un(m[4])) }));
const wordsOf = (sql) => Object.fromEntries([...sql.matchAll(/\('([0-9a-f-]{36})'::uuid, '((?:[^']|'')*)'::jsonb, '((?:[^']|'')*)'::jsonb\)/g)].map((m) => [m[1], [JSON.parse(un(m[2])), JSON.parse(un(m[3]))]]));
export const INFO = itemsOf(SQL); export const WORDS = wordsOf(SQL);
/** 0298: the new replies, the words added to an item and the ones taken off it */
export const INFO2 = itemsOf(SQL2); export const WORDS2 = wordsOf(SQL2);
const offOf = (sql) => Object.fromEntries([...sql.matchAll(/\('([0-9a-f-]{36})'::uuid, '((?:[^']|'')*)'::jsonb\)/g)].map((m) => [m[1], JSON.parse(un(m[2]))]));
export const OFF2 = offOf(SQL2);
/** 0302 (decision 32): the words of «قد إيه» and «إمتى» */
const SQL3 = read('0302_ar_brain.sql'); export const WORDS3 = wordsOf(SQL3); export const OFF3 = offOf(SQL3);
const sqlList = (k) => [...SQL0.match(new RegExp(`'${k}', jsonb_build_array\\(([^)]*)\\)`))[1].matchAll(/'([^']*)'/g)].map((m) => m[1]);
const sqlText = (k) => SQL0.match(new RegExp(`'${k}', E'([^']*)'`))[1].replace(/\\n/g, '\n');
/** the site's button's inquiry (0295) — and «حالة الشحن», a row the team made on the page (its shape only): 0298 adds words to both */
export const SITE = { id: 'a2940000-0000-4000-8000-000000000001', aud: 'customers', kind: 'ask', active: true, name: 'بيانات منتج من الموقع', spec: { el: 'products', d: 'details', modes: [], keys: sqlList('keys'), keysEn: sqlList('keysEn'), text: sqlText('text'), textEn: sqlText('textEn'), choices: [], after: { act: 'none' } } };
export const SHIP = { id: '5922d1e1-4189-438e-a301-3f7c2a7e8c53', aud: 'customers', kind: 'ask', active: true, name: 'حالة الشحن', spec: { el: 'orders', d: 'ship', modes: [], keys: ['حاله الشحن', 'الشحنه فين', 'رقم التتبع'], keysEn: ['shipment status', 'tracking link'], text: 'أوردرك {رقم_الأوردر} مع {شركة_الشحن}: {حالة_الشحن}.', textEn: 'Your order {رقم_الأوردر} is with {شركة_الشحن}: {حالة_الشحن}.', choices: [], after: { act: 'none' } } };
const add = (a, b) => [...(a || []), ...b.filter((k) => !(a || []).includes(k))];
/** the seed's customers' rows as 0296 left them */
export const customersAfter0296 = (items) => items.filter((x) => x.aud === 'customers').map((x) => {
  const w = WORDS[x.id]; const s = { ...x.spec };
  if (w) { s.keys = add(s.keys, w[0]); s.keysEn = add(s.keysEn, w[1]); }
  if (x.id.endsWith('000016')) s.keysEn = s.keysEn.filter((k) => k !== 'order');
  if (x.id.endsWith('000059')) s.keys = s.keys.filter((k) => k !== 'التاكيد').concat('حاله التاكيد');
  if (x.id.endsWith('000080')) { s.text = '{المنتج} بيوصلك في خلال {مدة_التوصيل} من تأكيد الأوردر (تصنيع وتوصيل) 🙏 وأول ما يخرج هنبلّغك هنا.'; s.textEn = '{المنتج} reaches you within {مدة_التوصيل} of confirming the order (making and delivery) 🙏 We will tell you here once it is on its way.'; }
  return { ...x, spec: s };
}).concat(INFO);
/** … and as they are after 0298 and 0302: what the live site has (with `team` — the row the team added on the page) */
const worded = (x, OFF, W) => { // the words a migration takes off a row, then the ones it adds while there is place
  const s = { ...x.spec }; const off = OFF[x.id]; const w = W[x.id];
  if (off) { s.keys = s.keys.filter((k) => !off.includes(k)); s.keysEn = (s.keysEn || []).filter((k) => !off.includes(k)); }
  if (w) { s.keys = add(s.keys, w[0]).slice(0, Math.max(60, s.keys.length)); s.keysEn = add(s.keysEn, w[1]).slice(0, Math.max(60, (s.keysEn || []).length)); }
  return { ...x, spec: s };
};
export const customersAfter = (items, { team = false } = {}) => customersAfter0296(items).concat(SITE, team ? [SHIP] : []).map((x) => worded(x, OFF2, WORDS2)).map((x) => (x.id.endsWith('000192')
  ? { ...x, spec: { ...x.spec, text: 'أكيد يا {الاسم} 👋 اكتب سؤالك وهجاوبك على طول، أو اختار من دول:', textEn: 'Sure {الاسم} 👋 type your question and I will answer right away, or pick one:' } } : x)).concat(INFO2).map((x) => worded(x, OFF3, WORDS3));
