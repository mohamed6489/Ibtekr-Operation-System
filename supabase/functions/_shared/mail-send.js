// mail-send.js — نداء Resend واحد (brief-SF-027 §3). مش بيعرف حاجة عن الأوردر ولا عن الطابور:
// بياخد رسالة جاهزة وبيرجّع نتيجة. الـ`Idempotency-Key` من رقم صف الطابور، فإعادة المحاولة مابتخلصش لإيميل تاني.

const RESEND = 'https://api.resend.com/emails';

/**
 * يبعت رسالة واحدة.
 * @param {object} o `{ key, from, to, subject, html, text, idempotencyKey, replyTo, fetchImpl }`
 * @returns {Promise<{ok: boolean, status: number, id?: string, why?: string}>}
 */
export async function mailSend(o) {
  const key = String((o && o.key) || '');
  const to = String((o && o.to) || '');
  const from = String((o && o.from) || '');
  if (!key || !to || !from) return { ok: false, status: 0, why: 'missing' };
  const fetchImpl = (o && o.fetchImpl) || globalThis.fetch;
  const body = { from, to: [to], subject: String(o.subject || ''), html: String(o.html || '') };
  if (o.text) body.text = String(o.text);
  if (o.replyTo) body.reply_to = String(o.replyTo);
  const headers = { 'content-type': 'application/json', authorization: 'Bearer ' + key };
  if (o.idempotencyKey) headers['idempotency-key'] = String(o.idempotencyKey);
  let answer;
  try {
    answer = await fetchImpl(RESEND, { method: 'POST', headers, body: JSON.stringify(body) });
  } catch (e) {
    return { ok: false, status: 0, why: 'network' }; // الرد الضاع مش إيميل تاني: الإعادة بنفس المفتاح
  }
  const status = Number(answer && answer.status) || 0;
  let got = null;
  try {
    got = await answer.json();
  } catch (e) {
    got = null;
  }
  if (status >= 200 && status < 300) return { ok: true, status, id: (got && got.id) || null };
  // 429 = كتير قوي: يتعاد بعدين. 4xx تانية = الرسالة نفسها غلط: مفيش فايدة من الإعادة.
  const why = status === 429 ? 'busy' : status >= 500 ? 'server' : 'refused';
  return { ok: false, status, why, message: (got && (got.message || got.error)) || null };
}
