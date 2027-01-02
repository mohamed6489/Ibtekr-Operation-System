// Did staging pay what the rule says? (package storefront-0, output 6). Every order of the staging site, line by
// line, from the rate Dokan itself wrote on it, against the maker's share and Ibtekr's share Dokan reports for the
// order. Pure: the probe (tools/woo-probe.mjs, PROBE=golden) reads the site and prints what `compare` returns —
// counts and nothing else, no amount, order number, maker or customer, because its log is public.
const meta = (x, k) => (Array.isArray(x?.meta_data) ? x.meta_data.find((m) => m?.key === k)?.value : undefined);
const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
// whole pounds, half away from zero, as PHP rounds
export const round = (v) => Math.sign(v) * Math.floor(Math.abs(v) + 0.5 + 1e-9);

/** What Ibtekr pays of a line's discount: the coupon's own setting, kept by Dokan on the line. */
export function paidByIbtekr(line) {
  const info = meta(line, '_dokan_coupon_info');
  return Object.values(info && typeof info === 'object' ? info : {}).reduce((s, c) => {
    const off = num(c?.discount), part = num(c?.admin_shared_coupon_amount);
    if (c?.coupon_commissions_type === 'from_admin') return s + off;
    if (c?.coupon_commissions_type === 'shared_coupon') {
      return s + (c.admin_shared_coupon_type === 'percentage' ? off * part / 100 : Math.min(off, part));
    }
    return s;
  }, 0);
}

/** One line's shares from the rate written on it. */
export function shareOfLine(line) {
  const total = num(line.total), paid = paidByIbtekr(line), percent = num(meta(line, '_dokan_commission_rate'));
  const flat = num(meta(line, '_dokan_additional_fee')), type = String(meta(line, '_dokan_commission_type') ?? '');
  const fee = type === 'combine' ? flat : flat * num(line.quantity);
  const ibtekr = Math.min(round((total + paid) * percent / 100 + fee - paid), total);
  return { ibtekr, maker: total - ibtekr };
}

/** What kind of case an order is, in words that name nobody. */
export function classOf(order) {
  const lines = order.line_items ?? [],
    of = (k) => [...new Set(lines.map((l) => String(meta(l, k) ?? '') || 'old'))].sort().join('+');
  return [
    of('_dokan_commission_source'),
    of('_dokan_commission_type'),
    lines.some((l) => paidByIbtekr(l) > 0) ? 'coupon' : null,
    num(order.shipping_total) > 0 ? 'shipping' : null,
    (order.refunds ?? []).length ? 'refund' : null,
    num(order.parent_id) ? 'part of an order' : null,
  ].filter(Boolean).join(' · ');
}

/**
 * orders (wc/v3/orders) × results (wc-analytics/reports/orders) → counts. An order that Dokan split is left to its
 * parts.
 */
export function compare(orders, results) {
  const by = new Map(results.map((r) => [num(r.order_id), r])),
    out = {
      orders: orders.length,
      split: 0,
      no_lines: 0,
      no_result: 0,
      compared: 0,
      same: 0,
      classes: {},
      different: {},
    };
  for (const o of orders) {
    if (num(meta(o, 'has_sub_order')) === 1) {
      out.split++;
      continue;
    }
    const lines = o.line_items ?? [], r = by.get(num(o.id));
    if (!lines.length) {
      out.no_lines++;
      continue;
    }
    if (!r) {
      out.no_result++;
      continue;
    }
    const want = lines.map(shareOfLine).reduce((s, x) => ({ ibtekr: s.ibtekr + x.ibtekr, maker: s.maker + x.maker }), {
      ibtekr: 0,
      maker: 0,
    });
    const kind = classOf(o), off = num(r.vendor_earning) - want.maker, c = (out.classes[kind] ??= [0, 0]);
    out.compared++;
    c[1]++;
    if (Math.abs(off) < 0.005) {
      out.same++;
      c[0]++;
    } else {
      const size = Math.abs(off) <= 1
        ? 'up to 1'
        : Math.abs(off) < 10
        ? 'under 10'
        : `${Math.round(Math.abs(off) / Math.max(1, want.maker + want.ibtekr) * 20) * 5}% of the order`;
      const k = `${kind} | ${String(o.date_created_gmt ?? '').slice(0, 7)} | ${o.status} | ${
        off > 0 ? 'more' : 'less'
      } for the maker, ${size}`;
      out.different[k] = (out.different[k] ?? 0) + 1;
    }
  }
  return out;
}
