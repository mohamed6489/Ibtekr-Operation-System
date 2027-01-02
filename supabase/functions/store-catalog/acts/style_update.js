// style_update — تعديل ستايل (SF-040 §2): اللي جه بس، والناقص بيفضل زي ما هو.
import { fail } from '../fail.js';
/** One `style_update`: `{ action, result, id }`. */
export async function styleUpdateAct(request, deps) {
  const b = request.body || {};
  if (!Number.isInteger(Number(b.id)) || Number(b.id) <= 0) return fail('bad_request');
  const { data, error } = await deps.db.rpc('shop_style_save', { p: { id: Number(b.id), en: b.en, ar: b.ar } });
  if (error) throw error;
  if (!data || data.ok !== true) return fail(data && data.error);
  return { status: 200, body: { action: 'style_update', result: 'ok', id: data.id } };
}
