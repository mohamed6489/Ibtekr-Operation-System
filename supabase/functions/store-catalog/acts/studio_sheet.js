// studio_sheet — شيت جوجل بيتقرا على السيرفر (SF-041 §3 · نفس رد woo-sync بالحرف): `{ url }` ← `{ action, result, csv }`،
// و`bad_link` 400 بـ`field: url`، والشيت اللي مش منشور بيرجع 200 بـ`result: 'error'` وسببه — الشاشة بتقرا الاتنين.
import { fail } from '../fail.js';
import { fetchSheetCsv } from '../../_shared/woo-studio.js';

/** One `studio_sheet`: `{ action, result, csv }` أو `{ action, result: 'error', reason }`. */
export async function studioSheetAct(request, deps) {
  const body = request.body || {};
  const url = typeof body.url === 'string' ? body.url.slice(0, 2000) : '';
  const r = await fetchSheetCsv(url, deps.fetch || fetch);
  if (r.error === 'bad_link') return fail('bad_link', 400, 'url');
  if (r.error) return { status: 200, body: { action: 'studio_sheet', result: 'error', reason: r.error } };
  return { status: 200, body: { action: 'studio_sheet', result: 'ok', csv: r.csv } };
}
