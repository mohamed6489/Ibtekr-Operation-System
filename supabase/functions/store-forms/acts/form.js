// store-forms · الفعل `form` (SF-030 · العقد §3.2): رسالة من فورم الموقع → طلب في «طلبات الفريق».
//
// **اللي بيقرر هنا، مش في المتصفح:** الفورم بيتسكّ في الـ Worker وقت الرسمة (`IBFormToken.mint`) بتوقيع على
// المسار والوقت والـnonce، والمتصفح بيشيله ويرجّعه زي ما هو. الدالة بتتحقق بنفسها من التوقيع وبتقيس العمر
// وبتقرا الفخ — فبوت بيبعت «دلوقتي ناقص عشر دقايق» بيبقى توقيعه غلط، والفخ مليان بيتقفل هنا مش في السكربت.
//
// بصمة التكرار بتتولد هنا كمان (HMAC على النص واليوم): لو جاية من المتصفح، أي حد يقدر يبعت نفس البصمة
// لكل رسالة ويعطّل منع التكرار، أو يغيّرها وياخد طلبين لنفس الرسالة.
import '../../_shared/form-token.js';
import '../../_shared/form-kinds.js';

const T = () => globalThis.IBFormToken;
const K = () => globalThis.IBFormKinds;

/** hex من SHA-256، للسطر اللي بيتوقّع. */
const hex = async (text) => {
  const raw = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(text)));
  return Array.from(new Uint8Array(raw)).map((one) => one.toString(16).padStart(2, '0')).join('');
};

/** البصمة: نفس النوع واللغة والنص في نفس اليوم (بتوقيت القاهرة) = نفس البصمة. */
export async function markOf(secret, name, lang, text, now) {
  const day = new Date((Number(now) || Math.floor(Date.now() / 1000)) * 1000 + 2 * 3600).toISOString().slice(0, 10);
  return hex([T().PREFIX, 'mark', String(name), String(lang), day, String(text), String(secret || '')].join('\n'));
}

/**
 * @param deps `{ secret, now, take }` — `take(name, lang, fields, mark)` بتكتب الطلب وبترجّع رقمه.
 * @param body `{ name, lang, fields, trap, token, path, human? }`.
 * @returns `{ status, body }` — 200 `{ ok, ticket }`، أو 403/400 برفضه.
 */
export async function formAct(deps, body) {
  const now = Number(deps && deps.now != null ? deps.now : Math.floor(Date.now() / 1000));
  const name = String((body && body.name) || '');
  const lang = String((body && body.lang) || '');
  const values = (body && body.fields) || {};
  // 1) الفورم اللي الـ Worker سكّه، على المسار ده
  const token = await T().verify(deps && deps.secret, {
    path: String((body && body.path) || ''),
    token: (body && body.token) || {},
    now,
  });
  if (!token.ok) return { status: 403, body: { error: token.why } };
  // 2) الفخ: خانة مخفية مليانة = برنامج بيملا، والقرار هنا (اللي اتملى جوه الفورم المتوقّع)
  if (String((body && body.trap) || '').trim() !== '') return { status: 400, body: { error: 'human' } };
  // 3) الفحص بالحرف بنفس الملف اللي الصفحة بترسم بيه — مش نسخة تانية من القواعد
  const bad = K().check(name, lang, values);
  if (!bad.ok) {
    const first = Object.keys(bad.errors)[0];
    return { status: 400, body: { error: 'invalid', field: first, why: bad.errors[first] } };
  }
  // 4) النص بيتكتب هنا من الخانات المعروفة بس
  const text = K().words(name, lang, values).trim();
  if (!text) return { status: 400, body: { error: 'empty' } };
  const mark = await markOf(deps && deps.secret, name, lang, text, now);
  const ticket = await deps.take(name, lang, { text }, mark);
  return { status: 200, body: { ok: true, ticket } };
}
