// category_get — قسم واحد للشاشة (SF-040 §3): اسمه باللغتين، وأبوه، وصورته، وترتيبه، وعنوانه.
import { fail } from '../fail.js';
/** One `category_get`: `{ action, result, category }`. */
export async function categoryGetAct(request, deps) {
  const id = Number((request.body || {}).id);
  if (!Number.isInteger(id) || id <= 0) return fail('bad_request');
  const { data, error } = await deps.db.rpc('shop_category_read', { p_id: id });
  if (error) throw error;
  if (!data || data.ok !== true) return fail('not_found', 404);
  return { status: 200, body: { action: 'category_get', result: 'ok', category: data.category } };
}
