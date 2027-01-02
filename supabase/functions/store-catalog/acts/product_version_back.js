// product_version_back — الرجوع لنسخة قديمة من تاريخ المنتج (SF-025 §2): القراية `products.view` والرجوع `products.edit`.
import { fail } from '../fail.js';
/** One `product_version_back`: `{ action, result, id, status }`. */
export async function productVersionBackAct(request, deps) {
  const history = Number(request.body && request.body.history);
  if (!Number.isInteger(history) || history <= 0) return fail('bad_request', 400, 'history');
  const { data, error } = await deps.db.rpc('shop_product_version_back', { p_history: history });
  if (error) throw error;
  return {
    status: 200,
    body: { action: 'product_version_back', result: 'ok', ok: true, id: data.id, status: data.status },
  };
}
