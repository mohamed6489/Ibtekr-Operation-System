// products_restore — الرجوع من السلة بمسودة (SF-025): النشر قرار تاني. `products.trash = F`.
import { fail } from '../fail.js';
/** One `products_restore`: `{ action, result, restored, ids }`. */
export async function productsRestoreAct(request, deps) {
  const ids = (request.body && request.body.ids) || [];
  if (!Array.isArray(ids) || !ids.length || ids.length > 100) return fail('bad_request');
  const { data, error } = await deps.db.rpc('shop_product_restore', { p_ids: ids });
  if (error) throw error;
  return {
    status: 200,
    body: { action: 'products_restore', result: 'ok', counts: { done: data.restored, failed: 0 }, failed_ids: [] },
  };
}
