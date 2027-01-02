// product_get — المنتج زي ما هو في السيستم، بنفس مفاتيح ووكومرس (SF-025 §2). `products.view <> N` جوه الدالة نفسها.
import { fail } from '../fail.js';
import { editViewOf, variationViewOf } from '../../_shared/catalog-product.js';

/** One `product_get`: `{ action, product, ar, variations }` — أو 404 لو الرقم مش عندنا. */
export async function productGetAct(request, deps) {
  const id = Number(request.body && request.body.id);
  if (!Number.isInteger(id) || id <= 0) return fail('bad_request');
  const { data, error } = await deps.db.rpc('shop_product_doc', { p_id: id });
  if (error) throw error;
  if (!data) return fail('not_found', 404);
  const ar = data.ar && data.ar.id ? data.ar : null;
  return {
    status: 200,
    body: {
      action: 'product_get',
      product: editViewOf(data),
      ar,
      variations: (Array.isArray(data.variations) ? data.variations : []).map(variationViewOf).filter(Boolean),
    },
  };
}
