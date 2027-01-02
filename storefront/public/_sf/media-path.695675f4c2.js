(function (root) {
  'use strict';

  const PREFIX = 'ibtekr-media.v1';

  const TTL = 600;

  const MAX_BYTES = 15 * 1024 * 1024;

  const SIZES = [320, 640, 960, 1280, 1920];
  const FULL = 'full';

  const UPLOAD = /^\/wp-content\/uploads\/\d{4}\/\d{2}\/[^/]+\.(jpe?g|png|webp|gif|avif|svg)$/;
  const MEDIA = /^\/media\/\d{4}\/\d{2}\/[a-z0-9-]{1,80}-[0-9a-f]{8}(-(320|640|960|1280|1920|full))?\.(webp|jpg|png)$/;
  const SOCIAL = /^\/media\/social\/[0-9a-f-]{36}\.(webp|jpg|png)$/;

  const OTHER_FILES = { '/wp-content/uploads/2026/12/ibtekr-vendor-contract-and-pricing.pdf': 'application/pdf' };

  const shapeOf = (path) => {
    const one = String(path == null ? '' : path);

    if (one.indexOf('%') >= 0) return null;
    if (UPLOAD.test(one)) return 'upload';
    if (MEDIA.test(one)) return 'media';
    if (SOCIAL.test(one)) return 'social';
    if (Object.prototype.hasOwnProperty.call(OTHER_FILES, one)) return 'other';
    return null;
  };

  const mineOf = (path) => /^\/(wp-content\/uploads|media)\//.test(String(path == null ? '' : path));

  const withSize = (path, size) => {
    const one = String(path == null ? '' : path);
    const at = one.lastIndexOf('.');
    if (at < 0) return null;
    const base = one.slice(0, at).replace(/-(320|640|960|1280|1920|full)$/, '');
    return base + '-' + String(size) + one.slice(at);
  };

  const isFull = (path) => /-full\.[a-z]+$/.test(String(path == null ? '' : path));

  const mimeOf = (bytes) => {
    const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
    if (b.length < 12) return null;
    const ascii = (from, to) => String.fromCharCode.apply(null, Array.prototype.slice.call(b, from, to));
    if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
    if (b[0] === 0x89 && ascii(1, 4) === 'PNG') return 'image/png';
    if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'image/webp';
    if (ascii(0, 6) === 'GIF87a' || ascii(0, 6) === 'GIF89a') return 'image/gif';
    if (ascii(4, 8) === 'ftyp' && /^(avif|avis)$/.test(ascii(8, 12))) return 'image/avif';

    const head = ascii(0, Math.min(b.length, 400)).replace(/^\uFEFF/, '').trim();
    if (/^(<\?xml|<svg|<!--|<!DOCTYPE svg)/i.test(head) && /<svg[\s>]/i.test(ascii(0, Math.min(b.length, 2000)))) {
      return 'image/svg+xml';
    }
    return null;
  };

  const typeOfName = (path) => {
    const m = /\.([a-z0-9]+)$/i.exec(String(path == null ? '' : path));
    const ext = m ? m[1].toLowerCase() : '';
    return {
      jpg: 'image/jpeg',
      jpeg: 'image/jpeg',
      png: 'image/png',
      webp: 'image/webp',
      gif: 'image/gif',
      avif: 'image/avif',
      svg: 'image/svg+xml',
      pdf: 'application/pdf',
    }[ext] || null;
  };

  const setOf = (rows) =>
    (Array.isArray(rows) ? rows : [])
      .filter((one) => one && Number(one.w) > 0 && Number(one.h) > 0)
      .map((one) => Number(one.w) + 'x' + Number(one.h))
      .sort((a, b) => Number(String(a).split('x')[0]) - Number(String(b).split('x')[0]))
      .join(' ');

  const lineOf = (parts) => {
    const one = parts || {};
    return [PREFIX, String(one.path), String(one.size), String(one.type), String(one.until)].join('\n');
  };

  const enc = new TextEncoder();
  const hexOf = (buffer) =>
    Array.prototype.map.call(new Uint8Array(buffer), (x) => x.toString(16).padStart(2, '0')).join('');

  const signOf = async (secret, parts) => {
    if (!secret) return null;
    const key = await crypto.subtle.importKey(
      'raw',
      enc.encode(String(secret)),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign'],
    );
    return hexOf(await crypto.subtle.sign('HMAC', key, enc.encode(lineOf(parts))));
  };

  const sameOf = (one, other) => {
    const a = String(one == null ? '' : one), b = String(other == null ? '' : other);
    if (a.length !== b.length || !a.length) return false;
    let diff = 0;
    for (let at = 0; at < a.length; at += 1) diff |= a.charCodeAt(at) ^ b.charCodeAt(at);
    return diff === 0;
  };

  const checkOf = async (parts, secret, nowSeconds) => {
    const one = parts || {};
    if (!secret) return { ok: false, why: 'secret' };
    if (!one.path || one.size == null || !one.type || one.until == null || !one.sign) {
      return { ok: false, why: 'missing' };
    }
    if (!Number.isFinite(Number(one.size)) || Number(one.size) <= 0 || Number(one.size) > MAX_BYTES) {
      return { ok: false, why: 'size' };
    }
    if (!(Number(one.until) >= Number(nowSeconds))) return { ok: false, why: 'time' };
    const want = await signOf(secret, one);
    return sameOf(want, one.sign) ? { ok: true, why: null } : { ok: false, why: 'signature' };
  };

  root.IBMediaPath = {
    PREFIX,
    TTL,
    MAX_BYTES,
    SIZES,
    FULL,
    OTHER_FILES,
    shapeOf,
    mineOf,
    withSize,
    isFull,
    mimeOf,
    typeOfName,
    setOf,
    lineOf,
    signOf,
    sameOf,
    checkOf,
  };
})(typeof globalThis === 'undefined' ? this : globalThis);
