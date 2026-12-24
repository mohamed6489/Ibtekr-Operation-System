// deno-lint-ignore-file no-explicit-any
// The site's lists (wc/v3/products, wc/v3/orders) as WooCommerce answers them — never deployed: nothing outside this folder and the tests
// imports it. Read from the source of the version on the site on 24 Dec 2026 (WooCommerce 11.3.2 — class-wc-rest-crud-controller.php
// prepare_objects_query; WordPress — WP_Date_Query::build_mysql_datetime) and checked against the site's own public list the same day:
// * a date parameter that names its zone («…Z») is turned into the SITE's own time and then compared with the GMT column, so it means two
//   hours later in winter and three in summer; a date with no zone is compared as it is (WooCommerce 11.4 mends the first, leaves the second);
// * status any by default — never the trash; `lang` en by default, ar, or all; include; `_fields`; pages with X-WP-Total / X-WP-TotalPages;
// * orderby=modified with no tie-break (`ties: true` — a WooCommerce older than 11.3): the rows of one second come in another order at every
//   request, so a row can be on two pages and another on none.
import type { Reply, WooCall } from './fakes.ts';

type Row = Record<string, any>;

const CAIRO = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
/** A moment as the site's own clock writes it: 'YYYY-MM-DDTHH:MM:SS' in Cairo. */
export function siteClock(iso: string): string {
  const p = Object.fromEntries(CAIRO.formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}`;
}
/** What the site really compares the GMT column with when it is given `v`. */
export const comparedAs = (v: string): string => (/(Z|[+-]\d{2}:?\d{2})$/.test(v) ? siteClock(v) : v);

/** A route for fakeWoo: `rows()` is what the site holds at that moment (each { id, status, lang?, date_modified_gmt, … }). */
export function siteList(rows: () => Row[], { ties = false, before }: { ties?: boolean; before?: (call: WooCall, n: number) => Reply | undefined | void } = {}) {
  let n = 0;
  return (c: WooCall): Reply => {
    n += 1;
    const stop = before?.(c, n);
    if (stop) return stop;
    const q = c.query;
    let list = rows().filter((r) => (q.status === 'trash' ? r.status === 'trash' : r.status !== 'trash' && (!q.status || q.status === 'any' || r.status === q.status)));
    if (q.lang !== 'all') list = list.filter((r) => r.lang === undefined || r.lang === (q.lang ?? 'en'));
    if (q.include) { const ids = new Set(q.include.split(',').map(Number)); list = list.filter((r) => ids.has(r.id)); }
    if (q.modified_after) { const t = comparedAs(q.modified_after); list = list.filter((r) => r.date_modified_gmt > t); }
    const shuffle = (r: Row) => (ties ? (r.id * 7919 + n * 104729) % 10007 : r.id);
    list = q.orderby === 'id' ? list.sort((a, b) => a.id - b.id)
      : list.sort((a, b) => (a.date_modified_gmt < b.date_modified_gmt ? -1 : a.date_modified_gmt > b.date_modified_gmt ? 1 : shuffle(a) - shuffle(b)));
    if (q.orderby !== 'id' && q.order !== 'asc') list.reverse();
    const per = Number(q.per_page ?? 10), page = Number(q.page ?? 1);
    const fields = q._fields?.split(',');
    const body = list.slice((page - 1) * per, page * per).map((r) => (fields ? Object.fromEntries(fields.filter((f) => f in r).map((f) => [f, r[f]])) : r));
    return { body, headers: { 'X-WP-Total': String(list.length), 'X-WP-TotalPages': String(Math.ceil(list.length / per)) } };
  };
}

/** One product by its own number, as wc/v3/products/{id} answers it: in the trash too; one the site does not know → 404 «Invalid ID.». */
export const siteItem = (rows: () => Row[], id: number) => (): Reply => {
  const r = rows().find((x) => x.id === id);
  return r ? { body: r } : { status: 404, body: { code: 'woocommerce_rest_product_invalid_id', message: 'Invalid ID.', data: { status: 404 } } };
};
