// brand_site — براند المبتكر على الموقع (SF-040 §3): كتابة بالرقم في المكانين.
import { fail } from '../fail.js';
/** One `brand_site`: `{ action, result, id, slug }`. */
export async function brandSiteAct(request, deps) {
  const b = request.body || {};
  const { data, error } = await deps.db.rpc('shop_brand_save', {
    p: { id: b.id, name: b.name, name_ar: b.name_ar, slug: b.slug },
  });
  if (error) throw error;
  if (!data || data.ok !== true) return fail(data && data.error);
  return { status: 200, body: { action: 'brand_site', result: 'ok', id: data.id, slug: data.slug } };
}
