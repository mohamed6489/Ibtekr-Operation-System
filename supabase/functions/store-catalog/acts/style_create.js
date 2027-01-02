// style_create — ستايل جديد (SF-040 §2): باللغتين، ومفيش مسح.
import { fail } from '../fail.js';
/** One `style_create`: `{ action, result, id }`. */
export async function styleCreateAct(request, deps) {
  const b = request.body || {};
  const { data, error } = await deps.db.rpc('shop_style_save', { p: { en: b.en, ar: b.ar } });
  if (error) throw error;
  if (!data || data.ok !== true) return fail(data && data.error);
  return { status: 200, body: { action: 'style_create', result: 'ok', id: data.id } };
}
