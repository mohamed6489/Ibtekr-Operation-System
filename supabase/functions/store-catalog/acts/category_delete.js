// category_delete — مسح قسم (SF-040 §3): الدالة بترفض `has_children` / `has_products` / `has_makers` بكلماتها.
import { fail } from '../fail.js';
/** One `category_delete`: `{ action, result }` or the refusal as it came. */
export async function categoryDeleteAct(request, deps) {
  const id = Number((request.body || {}).id);
  if (!Number.isInteger(id) || id <= 0) return fail('bad_request');
  const { data, error } = await deps.db.rpc('shop_category_delete', { p_id: id });
  if (error) throw error;
  if (!data || data.ok !== true) return fail(data && data.error);
  return { status: 200, body: { action: 'category_delete', result: 'ok' } };
}
