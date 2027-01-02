(function (root) {
  'use strict';

  const PREFIX = 'ibtekr-store.v2';

  const WINDOW = 120;
  const enc = new TextEncoder();

  const hexOf = (buffer) =>
    Array.from(new Uint8Array(buffer))
      .map((one) => one.toString(16).padStart(2, '0')).join('');

  const digestOf = async (text) =>
    hexOf(
      await crypto.subtle.digest('SHA-256', enc.encode(text == null ? '' : String(text))),
    );

  const lineOf = async (parts) =>
    [
      PREFIX,
      String(parts.time),
      String(parts.id),
      String(parts.action),
      String(parts.ip),
      await digestOf(parts.session),
      await digestOf(parts.device),
      await digestOf(parts.body),
    ].join('\n');

  const signOf = async (secret, parts) => {
    const raw = enc.encode(String(secret || ''));
    const key = await crypto.subtle.importKey('raw', raw, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    return hexOf(await crypto.subtle.sign('HMAC', key, enc.encode(await lineOf(parts || {}))));
  };

  const sameOf = (one, other) => {
    const first = String(one || '');
    const second = String(other || '');
    if (first.length !== second.length) return false;
    let diff = 0;
    for (let at = 0; at < first.length; at += 1) diff |= first.charCodeAt(at) ^ second.charCodeAt(at);
    return diff === 0;
  };

  const missingOf = (one) => {
    const there = one.sign && one.time != null && one.id && one.action && one.ip != null;
    return there ? null : 'missing';
  };

  const inTime = (time, nowSeconds) => Number.isFinite(time) && Math.abs(Number(nowSeconds) - time) <= WINDOW;

  const checkOf = async (parts, secret, nowSeconds) => {
    if (!secret) return { ok: false, why: 'secret' };
    const one = parts || {};
    const missing = missingOf(one);
    if (missing) return { ok: false, why: missing };
    if (!inTime(Number(one.time), nowSeconds)) return { ok: false, why: 'time' };
    const want = await signOf(secret, one);
    return sameOf(want, one.sign) ? { ok: true, why: null } : { ok: false, why: 'signature' };
  };

  root.IBStoreSign = { PREFIX, WINDOW, lineOf, signOf, sameOf, checkOf };
})(typeof globalThis === 'undefined' ? this : globalThis);
