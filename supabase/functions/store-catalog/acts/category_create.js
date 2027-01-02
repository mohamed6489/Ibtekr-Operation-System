// category_create — قسم جديد باللغتين مع بعض (SF-040 §3): نفس طلب woo-sync، والرد فيه رقم القسم وعنوانه.
import { fail } from '../fail.js';
/** One `category_create`: `{ action, result, id, slug, path }`. */
export async function categoryCreateAct(request, deps) {
  const b = request.body || {};
  const { data, error } = await deps.db.rpc('shop_category_save', {
    p: {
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
    body: { action: 'category_create', result: 'ok', id: data.id, slug: data.slug, path: data.path },
  };
}
