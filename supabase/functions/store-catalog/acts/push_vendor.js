// push_vendor — حقول المبتكر (SF-040 §4): نفس طلب woo-sync (`vendor_id`, `fields`) ورده — على `system` بتتكتب عندنا
// بدل ما تتبعت لدكان. **مش** إنشاء مبتكر: الإنشاء له شاشته (`shop_vendor_create`).
/** One `push_vendor`: `{ action, result, accepted, refused }`. */
import { fail } from '../fail.js';

export async function pushVendorAct(request, deps) {
  const b = request.body || {};
  if (!b.vendor_id || !b.fields || typeof b.fields !== 'object') return fail('bad_request');
  const { data, error } = await deps.db.rpc('shop_vendor_fields', { p_id: b.vendor_id, p_fields: b.fields });
  if (error) throw error;
  if (!data || data.ok !== true) return fail(data && data.error);
  return { status: 200, body: { action: 'push_vendor', result: 'ok', accepted: data.accepted || [], refused: data.refused || [] } };
}
