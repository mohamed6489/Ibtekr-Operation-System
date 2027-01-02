// stock_push — تطبيق المخزون على الموقع (SF-041 §4): نفس `product_stock_due()` اللي ووكومرس بياخد منه،
// والكتابة على الجداول بتاعتنا. `{ sku }` لصف واحد (الزرار)، ومن غيره الدُفعة (المهمة المجدولة).
import { fail } from '../fail.js';

/** One `stock_push`: `{ action, result, written, skipped, rows }`. */
export async function stockPushAct(request, deps) {
  const body = request.body || {};
  const sku = body.sku == null || body.sku === '' ? null : String(body.sku);
  const { data, error } = await deps.db.rpc('shop_stock_apply', { p_sku: sku, p_limit: Number(body.limit) || 30 });
  if (error) throw error;
  if (data && data.error) return fail(data.error, 400);
  return {
    status: 200,
    body: { action: 'stock_push', result: 'ok', written: data.written, skipped: data.skipped, rows: data.rows || [] },
  };
}
