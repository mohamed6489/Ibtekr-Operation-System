// category_update — تعديل قسم (SF-040 §3): نفس `category_create` بالرقم، ونفس الرد.
import { fail } from '../fail.js';
/** One `category_update`: `{ action, result, id, slug, path }`. */
export async function categoryUpdateAct(request, deps) {
  const b = request.body || {};
  if (!Number.isInteger(Number(b.id)) || Number(b.id) <= 0) return fail('bad_request');
  const { data, error } = await deps.db.rpc('shop_category_save', {
    p: {
      id: Number(b.id),
      name: b.name_en,
      name_ar: b.name_ar,
      slug: b.slug,
      parent: b.parent,
      image_url: b.image,
      menu_order: b.order,
    },
  });
  if (error) throw error;
  if (!data || data.ok !== true) return fail(data && data.error);
  return {
    status: 200,
    body: { action: 'category_update', result: 'ok', id: data.id, slug: data.slug, path: data.path },
  };
}
