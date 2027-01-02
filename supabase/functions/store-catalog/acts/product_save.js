// product_save — كتابة منتج واحد (SF-025 §3). التنضيف والصلاحية في `catalog-product.js` والدالة، والرد زي رد ووكومرس.
import { fail } from '../fail.js';
import { cleanProduct } from '../../_shared/catalog-product.js';

/** One `product_save`: `{ action, result, counts, id, status }`، أو `stale` بالرقم. */
export async function productSaveAct(request, deps) {
  const body = request.body || {};
  const { doc, error, field } = cleanProduct(body);
  if (error) return fail(error, 400, field);
  const { data, error: dbError } = await deps.db.rpc('shop_product_write', { p: doc, p_seen: body.seen ?? null });
  if (dbError) throw dbError;
  if (data && data.error === 'stale') {
    return { status: 409, body: { action: 'product_save', error: 'stale', id: data.id } };
  }
  const counts = { saved: data.wrote ? 1 : 0, variations: (doc.variations || []).length, variations_failed: 0 };
  // an update answers exactly what woo-sync answers; a new product (no id in the request) also says its number and its
  // Arabic twin's — WooCommerce has no such request, so there is no shape to match and the screen needs both
  if (doc.id) return { status: 200, body: { action: 'product_save', result: 'ok', counts } };
  return {
    status: 200,
    body: { action: 'product_save', result: 'ok', counts, id: data.id, ar_id: data.ar_id, status: data.status },
  };
}
