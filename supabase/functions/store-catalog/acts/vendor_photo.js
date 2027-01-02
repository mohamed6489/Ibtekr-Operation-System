// vendor_photo — صورة المبتكر وبانره من مكتبة الصور (SF-040 §4).
import { fail } from '../fail.js';
/** One `vendor_photo`: `{ action, result, photo, banner }`. */
export async function vendorPhotoAct(request, deps) {
  const b = request.body || {};
  if (!b.vendor_id) return fail('bad_request');
  const { data, error } = await deps.db.rpc('shop_vendor_photo', { p_id: b.vendor_id, p_photo: b.photo || null, p_banner: b.banner || null });
  if (error) throw error;
  if (!data || data.ok !== true) return fail(data && data.error);
  return { status: 200, body: { action: 'vendor_photo', result: 'ok', photo: data.photo, banner: data.banner } };
}
