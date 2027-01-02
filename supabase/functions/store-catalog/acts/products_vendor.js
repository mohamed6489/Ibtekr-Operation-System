// products_vendor — «نقل لمبتكر تاني» (SF-025 §2): `products.bulk = F` في الدالة، والرفع لوحده ماينقلش مبتكر.
import { fail } from '../fail.js';
/** One `products_vendor`: `{ action, result, moved, ids }`. */
export async function productsVendorAct(request, deps) {
  const body = request.body || {};
  const ids = Array.isArray(body.ids) ? body.ids : [];
  if (!ids.length || ids.length > 100) return fail('bad_request');
  if (typeof body.vendor_id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(body.vendor_id)) {
    return { status: 400, body: { error: 'bad_request', field: 'vendor_id' } };
  }
  const { data, error } = await deps.db.rpc('shop_product_vendor', { p_ids: ids, p_vendor: body.vendor_id ?? null });
  if (error) throw error;
  return { status: 200, body: { action: 'products_vendor', result: 'ok', counts: { moved: data.moved, failed: 0 }, failed_ids: [] } };
}
