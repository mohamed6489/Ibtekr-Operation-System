// category_order — ترتيب الأقسام (SF-040 §3): الأرقام بترتيبها، و`menu_order` على كل واحد.
import { fail } from '../fail.js';
/** One `category_order`: `{ action, result, ordered }`. */
export async function categoryOrderAct(request, deps) {
  const ids = (request.body || {}).ids;
  if (!Array.isArray(ids) || !ids.length || ids.length > 200) return fail('bad_request');
  const { data, error } = await deps.db.rpc('shop_category_order', { p_ids: ids.map(Number) });
  if (error) throw error;
  if (!data || data.ok !== true) return fail(data && data.error);
  return { status: 200, body: { action: 'category_order', result: 'ok', ordered: data.ordered } };
}
