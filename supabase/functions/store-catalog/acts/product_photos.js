// product_photos — صور منتجات بأرقامها للتقارير والشاشة (SF-025 §2): قراية بس، ومفيش عنوان من برّه.
/** One `product_photos`: `{ action, result, photos }`. */
export async function productPhotosAct(request, deps) {
  const ids = (request.body && request.body.ids) || [];
  const { data, error } = await deps.db.rpc('shop_product_photos', { p_ids: Array.isArray(ids) ? ids : [] });
  if (error) throw error;
  // نفس مفاتيح woo-sync: `read` = العناوين اللي اتقرت، `down` = اللي نزل بايتات (مفيش هنا: مفيش موقع برّه)
  return {
    status: 200,
    body: { action: 'product_photos', result: 'ok', read: Array.isArray(data) ? data.length : 0, down: 0 },
  };
}
