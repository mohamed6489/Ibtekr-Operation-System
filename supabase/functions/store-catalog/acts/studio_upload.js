// studio_upload — دفعة رفع (SF-041 §3): بتنسخ سطورها مرة واحدة (`shop_upload_begin`) وبتكتب اللي بعدها
// (`shop_upload_run`). الموضع في صفوف الدفعة، فالتكرار آمن: نداء تاني بيكمّل، مش بيعيد.
import { fail } from '../fail.js';

/** One `studio_upload`: `{ action, result, batch, begun, progress, done, left }`. */
export async function studioUploadAct(request, deps) {
  const body = request.body || {};
  const batch = String(body.batch || body.batch_id || '');
  if (!batch) return fail('bad_request', 400, 'batch');
  const { data: begin, error: e1 } = await deps.db.rpc('shop_upload_begin', { p_batch: batch });
  if (e1) throw e1;
  if (begin && begin.error) return fail(begin.error, begin.error === 'no_items' ? 400 : 409);
  // الكتابة خطوة واحدة في المرة؛ السيرفر بينادي تاني طول ما `left > 0` (نفس اللي المهمة المجدولة بتعمله)
  const { data: run, error: e2 } = await deps.db.rpc('shop_upload_run', {
    p_batch: batch,
    p_limit: Number(body.limit) || 10,
  });
  if (e2) throw e2;
  if (run && run.error) return fail(run.error, 400);
  const { data: progress, error: e3 } = await deps.db.rpc('shop_upload_progress', { p_batch: batch });
  if (e3) throw e3;
  return {
    status: 200,
    body: {
      action: 'studio_upload',
      result: 'ok',
      batch,
      begun: !!(begin && begin.begun),
      done: (run && run.done) || [],
      left: (run && run.left) || 0,
      progress: progress || null,
    },
  };
}
