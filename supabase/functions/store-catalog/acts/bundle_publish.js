// bundle_publish — نشر طقم على الموقع (SF-041 §5). القطع والخصم بيتحقّقوا في `shop_product_write`، والرد `{ id }`.
import { fail } from '../fail.js';

/** One `bundle_publish`: `{ action, result, id }`، أو رفض بالسبب (`piece_missing` بأرقام القطع). */
export async function bundlePublishAct(request, deps) {
  const body = request.body || {};
  const { data, error } = await deps.db.rpc('shop_bundle_publish', { p: body });
  if (error) throw error;
  if (data && data.error) return fail(data.error, data.error === 'piece_missing' ? 409 : 400, data.field);
  return { status: 200, body: { action: 'bundle_publish', result: 'ok', id: data && data.id } };
}
