// brand_delete — براند بيتشال من المكانين (SF-040 §3): `has_products` لو عليه منتجات.
import { fail } from '../fail.js';
/** One `brand_delete`: `{ action, result }`. */
export async function brandDeleteAct(request, deps) {
  const id = Number((request.body || {}).id);
  if (!Number.isInteger(id) || id <= 0) return fail('bad_request');
  const { data, error } = await deps.db.rpc('shop_brand_delete', { p_id: id });
  if (error) throw error;
  if (!data || data.ok !== true) return fail(data && data.error);
  return { status: 200, body: { action: 'brand_delete', result: 'ok' } };
}
