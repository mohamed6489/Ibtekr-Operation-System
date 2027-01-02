// Store sign — the one line the Worker signs and the function checks (SF-017; contract §3.2). It is also the same bytes
// in supabase/functions/_shared/store-sign.js, so it carries no import and no export: it puts `IBStoreSign` on the
// global the way the money rules put theirs. The signature covers the action, the session, the address and the body, so
// a changed byte anywhere fails it, and the clock keeps an old request from being replayed.
(function (root) {
  'use strict';
  /** The version line every signature starts with: a new shape of the line gets a new prefix. */
  const PREFIX = 'ibtekr-store.v2';
  /** How far a request's clock may be from this machine's, in seconds, either way. */
  const WINDOW = 120;
  const enc = new TextEncoder();

  /** Bytes as the lowercase hex the header carries. */
  const hexOf = (buffer) =>
    Array.from(new Uint8Array(buffer))
      .map((one) => one.toString(16).padStart(2, '0')).join('');

  /** SHA-256 of a text, as hex: the session and the body go into the line hashed, never as themselves. */
  const digestOf = async (text) =>
    hexOf(
      await crypto.subtle.digest('SHA-256', enc.encode(text == null ? '' : String(text))),
    );

  /** The exact line that is signed: eight parts, a newline between each, and nothing else. v2 added the device: a value
   *  that decides who may claim a customer's photo must not be a header the signature never covered. */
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

  /** The signature of one request, as hex. An empty secret signs nothing the function will accept. */
  const signOf = async (secret, parts) => {
    const raw = enc.encode(String(secret || ''));
    const key = await crypto.subtle.importKey('raw', raw, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    return hexOf(await crypto.subtle.sign('HMAC', key, enc.encode(await lineOf(parts || {}))));
  };

  /** Two hex signatures compared without stopping at the first different letter. */
  const sameOf = (one, other) => {
    const first = String(one || '');
    const second = String(other || '');
    if (first.length !== second.length) return false;
    let diff = 0;
    for (let at = 0; at < first.length; at += 1) diff |= first.charCodeAt(at) ^ second.charCodeAt(at);
    return diff === 0;
  };

  /** The header a request is missing, or null when all five are there. */
  const missingOf = (one) => {
    const there = one.sign && one.time != null && one.id && one.action && one.ip != null;
    return there ? null : 'missing';
  };

  /** Whether a request's clock is inside the window this machine keeps. */
  const inTime = (time, nowSeconds) => Number.isFinite(time) && Math.abs(Number(nowSeconds) - time) <= WINDOW;

  /** Whether a request's headers are signed for this action, this address, this body and this minute. */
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
