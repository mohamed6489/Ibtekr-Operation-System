// studio_media — صورة من صور الدفعة (SF-041 §3): بتتسجّل في `shop_media` وبتتكتب على الدفعة (`result.urls[path]`)،
// و**آمنة تتكرر**: نفس المسار تاني بيرجّع نفس الصورة بدل ما يعمل صف تاني.
import { fail } from '../fail.js';

/** One `studio_media`: `{ action, result, id, url }`. */
export async function studioMediaAct(request, deps) {
  const body = request.body || {};
  const batchId = String(body.batch_id || body.batch || '');
  const path = String(body.path || '');
  const url = String(body.url || '');
  const bytes = Number(body.bytes) || 0;
  if (!batchId) return fail('bad_request', 400, 'batch_id');
  if (!path) return fail('bad_request', 400, 'path');
  if (!/^https:\/\//.test(url)) return fail('bad_request', 400, 'url');
  const { data: batch, error: e1 } = await deps.db.from('studio_batches').select('result').eq('id', batchId)
    .maybeSingle();
  if (e1) throw e1;
  const result = (batch && batch.result) || {};
  const urls = (result && result.urls) || {};
  if (urls[path]) return { status: 200, body: { action: 'studio_media', result: 'ok', id: urls[path], url } };
  const { data: media, error: e2 } = await deps.db.rpc('shop_media_taken', {
    p: { path, url, kind: 'picture', bytes, set_name: batchId, alt_en: body.name || null },
  });
  if (e2) throw e2;
  const id = media && media.id;
  const next = { ...result, urls: { ...urls, [path]: id } };
  const { error: e3 } = await deps.db.from('studio_batches').update({ result: next }).eq('id', batchId);
  if (e3) throw e3;
  return { status: 200, body: { action: 'studio_media', result: 'ok', id, url } };
}
