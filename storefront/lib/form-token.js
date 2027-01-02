// توقيع الفورم — الحالة اللي ضد السبام بتتولد على السيرفر، مش في المتصفح (SF-030).
// الصفحة بتترسم في الـ Worker، فهو اللي بيسكّ الفورم: وقت الإصدار و`nonce` وتوقيعهم. المتصفح بيشيلهم في
// خانات مخفية وبيبعتهم زي ما هم، والسيرفر هو اللي بيقيس الزمن وبيقرر. لو السكربت هو اللي بيكتب الوقت،
// أي بوت بيكتب «دلوقتي ناقص عشر دقايق» والقاعدة بتبقى ولا حاجة — والتستات كلها تفضل خضرا.
// نفس البايتات في supabase/functions/_shared/form-token.js (الدالة بتتحقق بنفسها، مش بتصدّق اللي جاي).
(function (root) {
  'use strict';
  const PREFIX = 'ibtekr-form.v1';
  /** أقل زمن من الرسمة للإرسال: أقل من كده = بوت. */
  const FAST = 3;
  /** أطول عمر للفورم: ساعة. بعده بيتطلب من الزائر يرسم الصفحة تاني. */
  const OLD = 3600;
  const enc = new TextEncoder();
  const hexOf = (buffer) => Array.from(new Uint8Array(buffer)).map((one) => one.toString(16).padStart(2, '0')).join('');
  /** السطر اللي بيتوقّع: المسار جزء منه، فتوقيع صفحة مايشتغلش على صفحة تانية. */
  const lineOf = (parts) => [PREFIX, String(parts.path || ''), String(parts.t), String(parts.nonce || '')].join('\n');
  const keyOf = async (secret) =>
    crypto.subtle.importKey('raw', enc.encode(String(secret || '')), { name: 'HMAC', hash: 'SHA-256' }, false, [
      'sign',
    ]);
  const sigOf = async (secret, parts) =>
    hexOf(await crypto.subtle.sign('HMAC', await keyOf(secret), enc.encode(lineOf(parts))));
  const sameOf = (one, other) => {
    const a = String(one || ''), b = String(other || '');
    if (a.length !== b.length || !a) return false;
    let diff = 0;
    for (let at = 0; at < a.length; at += 1) diff |= a.charCodeAt(at) ^ b.charCodeAt(at);
    return diff === 0;
  };
  /** `nonce` جديد لكل رسمة: توقيعين لنفس الثانية مش نفس الحاجة. */
  const nonceOf = () => {
    const bytes = new Uint8Array(12);
    crypto.getRandomValues(bytes);
    return Array.from(bytes).map((one) => one.toString(16).padStart(2, '0')).join('');
  };

  /** الـ Worker بيسكّ الفورم وقت الرسمة، مرة واحدة. */
  const mint = async (secret, parts) => {
    const t = Math.floor(Number((parts || {}).now != null ? parts.now : Date.now() / 1000));
    const nonce = nonceOf();
    const token = { t, nonce, sig: await sigOf(secret, { path: (parts || {}).path, t, nonce }) };
    return token;
  };

  /**
   * التحقق: التوقيع الأول (على المسار والوقت والـnonce)، وبعده العمر.
   * @returns `{ ok: true, age }` أو `{ ok: false, why }` — `why` من: missing · sig · fast · old.
   */
  const verify = async (secret, parts) => {
    const p = parts || {};
    const token = p.token || {};
    const t = Number(token.t);
    const now = Math.floor(Number(p.now != null ? p.now : Date.now() / 1000));
    if (!token.sig || !token.nonce || !Number.isFinite(t)) return { ok: false, why: 'missing' };
    const want = await sigOf(secret, { path: p.path, t, nonce: token.nonce });
    if (!sameOf(want, token.sig)) return { ok: false, why: 'sig' };
    const age = now - t;
    if (age < (p.fast != null ? p.fast : FAST)) return { ok: false, why: 'fast' };
    if (age > (p.old != null ? p.old : OLD)) return { ok: false, why: 'old' };
    return { ok: true, age };
  };

  root.IBFormToken = { PREFIX, FAST, OLD, mint, verify, sigOf, nonceOf };
})(typeof globalThis !== 'undefined' ? globalThis : this);
