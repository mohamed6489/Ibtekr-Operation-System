// vendor_store — عنوان متجر المبتكر (SF-040 §4): `/store/<slug>/` فريد.
import { fail } from '../fail.js';
/** One `vendor_store`: `{ action, result, store_url }`. */
export async function vendorStoreAct(request, deps) {
  const b = request.body || {};
  if (!b.vendor_id) return fail('bad_request');
  const { data, error } = await deps.db.rpc('shop_vendor_store', { p_id: b.vendor_id, p_slug: b.slug });
  if (error) throw error;
  if (!data || data.ok !== true) return fail(data && data.error);
  return { status: 200, body: { action: 'vendor_store', result: 'ok', store_url: data.store_url } };
}
