// product_duplicate — نسخة مسودة جديدة (T2): رقم جديد ولينك جديد وSKU جديد. `products.add = F`.
import { fail } from '../fail.js';
/** One `product_duplicate`: `{ action, result, id, status }` — رقم النسخة. */
export async function productDuplicateAct(request, deps) {
  const id = Number(request.body && request.body.id);
  if (!Number.isInteger(id) || id <= 0) return fail('bad_request', 400, 'id');
  const { data, error } = await deps.db.rpc('shop_product_duplicate', { p_id: id });
  if (error) throw error;
  return {
    status: 200,
    body: { action: 'product_duplicate', result: 'ok', id: data.id, ar_id: data.ar_id, status: data.status },
  };
}
