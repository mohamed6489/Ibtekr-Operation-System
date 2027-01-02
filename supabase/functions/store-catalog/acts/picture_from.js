// picture_from — صورة من لينك في الشيت (SF-041 §3): بتتجاب من القايمة المسموحة (الموقع القديم و Drive)،
// وكل قفزة تحويل بتتفحص قبل ما تتفتح، والمحتوى بيتأكد من أول بايتاته. البايتات بترجع للمتصفح، وهو بيكمّل
// زي أي صورة (الرفع الموقّع في SF-026).
import { fail } from '../fail.js';
import { fetchPicture } from '../../_shared/picture-link.js';
import { imageHosts } from '../../_shared/site-image.js';

/** One `picture_from`: `{ action, result, url, type, bytes, size }` — `bytes` base64، أو رفض بسبب. */
export async function pictureFromAct(request, deps) {
  const body = request.body || {};
  const url = String(body.url || '').trim();
  if (!url) return fail('bad_request', 400, 'url');
  const hosts = imageHosts(deps.env || {});
  const got = await fetchPicture(url, { fetch: deps.fetch || fetch, hosts });
  if (!got.ok) {
    const status = got.error === 'host_not_allowed' || got.error === 'redirect_not_allowed' ? 403 : 400;
    return fail(got.error, status, 'url');
  }
  let b64;
  try {
    let bin = '';
    for (const byte of got.bytes) bin += String.fromCharCode(byte);
    b64 = btoa(bin);
  } catch (e) {
    return fail('bad_request', 400, 'url');
  }
  return {
    status: 200,
    body: { action: 'picture_from', result: 'ok', url: got.url, type: got.type, bytes: b64, size: got.bytes.length },
  };
}
