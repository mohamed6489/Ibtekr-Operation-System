// acts.js — SF-035 · what every `woo-sync` action does for an order of the new site, and on `system`.
// Brief: brief-SF-035-v1.md §2. Rule zero: a WooCommerce order's behaviour does not change; every line here is
// read only when the platform is `system` or the order's `origin` is `store`.
//
// The five groups:
//   same   — it never talks to WooCommerce, so it runs as it is (Bosta, the sheet, the speed check, the thumbs)
//   ours   — the work is in the database only (the order's status, its address, its lines, a chat order)
//   closed — the door of the new shop has no such thing yet: `skipped`, and the button says why
//   later  — products, styles and money, each moving to the system in its own package; `skipped` with `later`
//   gone   — a WooCommerce-wide read or job that means nothing on `system`: `skipped` with `system`

/** The group of every action `woo-sync` takes. An action with no row here is a test failure, not a surprise. */
export const GROUPS = {
  same: [
    'bosta_send',
    'bosta_prep',
    'bosta_cod',
    'bosta_awb',
    'bosta_locations',
    'bosta_location_add',
    'bosta_pickup',
    'bosta_pickup_again',
    'bosta_zones',
    'bosta_track',
    'bosta_terminate',
    'bosta_rates',
    'bosta_rate',
    'bosta_rate_probe',
    'bosta_probe',
    'vendor_address_bosta',
    'vendor_address_update',
    'vendor_address_delete',
    'vendor_address_link',
    'vendor_address_locations',
    'thumbs',
    'studio_sheet',
    'site_speed',
    'store_hub',
  ],
  ours: [
    'push_status',
    'suborder_status',
    'order_trash',
    'suborder_trash',
    'line_trash',
    'line_qty',
    'order_address',
    'order_create',
    // SF-025: the products and the makers' tick are the system's own now — the work is in our database, and the
    // adapter sends these to `store-catalog`; one that still arrives here runs instead of answering `later`
    'product_get',
    'product_save',
    'products_batch',
    'products_style',
    'products_vendor',
    'products_trash',
    'products_restore',
    'product_images_add',
    'product_duplicate',
    'product_photos',
    'exec_tick',
    'exec_resume',
    // SF-040: the words, the categories, the brands, the styles and the makers are the system's own — the adapter sends
    // these to `store-catalog`, and one that still arrives here runs instead of answering `later`
    'category_create',
    'category_get',
    'category_update',
    'category_delete',
    'category_order',
    'style_create',
    'style_update',
    'styles',
    'site_brands',
    'brand_delete',
    'brand_site',
    'push_vendor',
    'vendor_photo',
    'vendor_store',
    'vendor_delete',
    // SF-041: the batch upload and the stock are the system's own — the adapter sends them to `store-catalog`
    'studio_upload',
    'inventory_push',
    'stock_push',
    // SF-041: the bundle is published from our own screen, and a picture comes from a sheet's link — woo-sync never had either
    'bundle_publish',
    'picture_from',
    // SF-042: the maker's accounts on `system` are the book's — same request and answer, the numbers from `mk_*`
    'accounts',
    'withdrawals',
    'statement',
    'withdraw_create',
    'withdraw_approve',
    'withdraw_reject',
    'collect',
  ],
  closed: ['line_add', 'order_pay_link'],
  later: [
    'studio_media', // the site's media tool: its act comes with the media package
  ],
  gone: [
    'all',
    'orders',
    'products',
    'vendors',
    'categories',
    'states',
    'carts',
    'register_webhooks',
    'probe_store',
    'probe_dokan',
    'imagine_coupons',
    'wp_updates',
    'legacy_report',
    'legacy_import',
  ],
};

/** Every action with the group it belongs to, built once from the table above. */
export const ACTS = new Map(Object.entries(GROUPS).flatMap(([group, list]) => list.map((one) => [one, group])));

/** The word a skipped action answers with, and the reason the button shows. */
const SKIP = {
  closed: { result: 'skipped', reason: 'store_order' },
  later: { result: 'skipped', reason: 'later' },
  gone: { result: 'skipped', reason: 'system' },
};

/**
 * What this action does here: `{ group }` when it runs, or `{ group, skipped }` when it does not.
 * `origin` is the order's own (`store` for the new shop), `platform` is the shop's (`system` after the move).
 * @param {string} action
 * @param {{ origin?: string | null, platform?: string }} [where]
 */
export function actOf(action, { origin = null, platform = 'woo' } = {}) {
  const group = ACTS.get(action);
  if (!group) return { error: 'unknown_action' };
  const mine = origin === 'store';
  const system = platform === 'system';
  if (group === 'same' || group === 'ours') return { group };
  if (!mine && !system) return { group };
  return { group, skipped: SKIP[group] };
}
