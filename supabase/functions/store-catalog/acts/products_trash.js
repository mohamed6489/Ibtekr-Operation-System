// products_trash — السلة (SF-025 §5، 25.9): مفيش مسح نهائي من الشاشة، و100 في المرة. `products.trash = F` في الدالة.
import { fail } from '../fail.js';
/** One `products_trash`: `{ action, result, trashed, ids }`. */
export async function productsTrashAct(request, deps) {
  const ids = (request.body && request.body.ids) || [];
  if (!Array.isArray(ids) || !ids.length || ids.length > 100) return fail('bad_request');
  const { data, error } = await deps.db.rpc('shop_product_trash', { p_ids: ids });
  if (error) throw error;
  return {
    status: 200,
    body: { action: 'products_trash', result: 'ok', counts: { done: data.trashed, failed: 0 }, failed_ids: [] },
  };
}
