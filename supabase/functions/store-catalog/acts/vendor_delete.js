// vendor_delete — مسح مبتكر (SF-040 §4): الأدمن بس، وممنوع لو عليه منتجات — الرفض بكلمته.
import { fail } from '../fail.js';
/** One `vendor_delete`: `{ action, result }`. */
export async function vendorDeleteAct(request, deps) {
  const id = (request.body || {}).vendor_id;
  if (!id) return fail('bad_request');
  const { data, error } = await deps.db.rpc('shop_vendor_delete', { p_id: id });
  if (error) throw error;
  if (!data || data.ok !== true) return fail(data && data.error);
  return { status: 200, body: { action: 'vendor_delete', result: 'ok' } };
}
