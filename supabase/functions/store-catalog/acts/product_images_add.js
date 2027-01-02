// product_images_add — صور من الجهاز على منتج (SF-025 §2): بترفع الأول (SF-026) وبتوصل هنا أرقام `shop_media`.
import { fail } from '../fail.js';
/** One `product_images_add`: `{ action, result, added }`. */
export async function productImagesAddAct(request, deps) {
  const body = request.body || {};
  const id = Number(body.id);
  const pictures = Array.isArray(body.pictures) ? body.pictures : [];
  if (!Number.isInteger(id) || id <= 0 || !pictures.length) {
    return fail('bad_request', 400, pictures.length ? 'id' : 'pictures');
  }
  const { data, error } = await deps.db.rpc('shop_product_pictures_add', { p_id: id, p_pictures: pictures });
  if (error) throw error;
  return { status: 200, body: { action: 'product_images_add', result: 'ok', added: data.added } };
}
