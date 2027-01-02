// ads-send.js — نداء منصة إعلانات واحد (brief-SF-028 §2). مابيعرفش حاجة عن الأوردر ولا الطابور:
// بياخد جسم رسالة جاهز وعنوان وتوكن وبيرجّع نتيجة. `Idempotency-Key` من رقم صف الطابور.
// **VERIFY:** مكان التوكن في كل منصة (هيدر ولا باراميتر في العنوان) لازم يتأكد من توثيقها الرسمي قبل النشر.

/**
 * يبعت رسالة منصة واحدة.
 * @param {object} o `{ platform, url, body, token, idempotencyKey, fetchImpl }`
 * @returns {Promise<{ok: boolean, status: number, why?: string}>}
 */
export async function adsSend(o) {
  const platform = String((o && o.platform) || '');
  const url = String((o && o.url) || '');
  const token = String((o && o.token) || '');
  if (!platform || !url || !token) return { ok: false, status: 0, why: 'missing' };
  const fetchImpl = (o && o.fetchImpl) || globalThis.fetch;
  const headers = { 'content-type': 'application/json' };
  let target = url;
  if (platform === 'meta') target = url + (url.includes('?') ? '&' : '?') + 'access_token=' + encodeURIComponent(token);
  else if (platform === 'tiktok') headers['access-token'] = token;
  else if (platform === 'ga4') {
    target = url + (url.includes('?') ? '&' : '?') + 'api_secret=' + encodeURIComponent(token);
  }
  if (o.idempotencyKey) headers['idempotency-key'] = String(o.idempotencyKey);
  let answer;
  try {
    answer = await fetchImpl(target, { method: 'POST', headers, body: JSON.stringify(o.body || {}) });
  } catch (e) {
    return { ok: false, status: 0, why: 'network' };
  }
  if (!answer || !answer.ok) {
    let why = 'http';
    try {
      const t = await answer.text();
      if (t) why = t.slice(0, 200);
    } catch (e) { /* ignore */ }
    return { ok: false, status: (answer && answer.status) || 0, why };
  }
  return { ok: true, status: answer.status };
}
