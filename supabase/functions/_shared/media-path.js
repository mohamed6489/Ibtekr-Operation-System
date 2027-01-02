// Media path — the one shape a picture's address is allowed to have, and the one line that signs an upload (SF-026;
// contract §10, rules G4's single exception and G14). It carries no import and no export: it puts `IBMediaPath` on the
// global, and the same bytes live in supabase/functions/_shared/media-path.js so the Worker and the functions agree.
// Three shapes and nothing else: the old site's uploads (same address, moved here), our own sized pictures, and the
// eight social ones. Anything else is not a picture and is answered 404 without touching the bucket.
(function (root) {
  'use strict';
  /** The version line every upload signature starts with. */
  const PREFIX = 'ibtekr-media.v1';
  /** How long an upload's signature is good for, in seconds. */
  const TTL = 600;
  /** The most a picture may weigh. */
  const MAX_BYTES = 15 * 1024 * 1024;
  /** The widths the browser makes, and the original's own name. */
  const SIZES = [320, 640, 960, 1280, 1920];
  const FULL = 'full';

  const UPLOAD = /^\/wp-content\/uploads\/\d{4}\/\d{2}\/[^/]+\.(jpe?g|png|webp|gif|avif|svg)$/;
  const MEDIA = /^\/media\/\d{4}\/\d{2}\/[a-z0-9-]{1,80}-[0-9a-f]{8}(-(320|640|960|1280|1920|full))?\.(webp|jpg|png)$/;
  const SOCIAL = /^\/media\/social\/[0-9a-f-]{36}\.(webp|jpg|png)$/;
  /** Files that are not pictures and are carried by their written name alone (the vendor contract, spec-SF-013). */
  const OTHER_FILES = { '/wp-content/uploads/2026/12/ibtekr-vendor-contract-and-pricing.pdf': 'application/pdf' };

  /** 'upload' · 'media' · 'social' · 'other', or null when this address is not one of ours. */
  const shapeOf = (path) => {
    const one = String(path == null ? '' : path);
    // an encoded byte is never part of a real address: `%2e%2e%2f` is a way of writing `../` that a regex reads as one
    // plain segment, and the old site would decode it on the way out — so an address carrying `%` has no shape at all
    if (one.indexOf('%') >= 0) return null;
    if (UPLOAD.test(one)) return 'upload';
    if (MEDIA.test(one)) return 'media';
    if (SOCIAL.test(one)) return 'social';
    if (Object.prototype.hasOwnProperty.call(OTHER_FILES, one)) return 'other';
    return null;
  };

  /** Whether the address is one of ours at all — a bad address under our two roots is 404, never a page. */
  const mineOf = (path) => /^\/(wp-content\/uploads|media)\//.test(String(path == null ? '' : path));

  /** The address of one size of a picture: `…-<8 of the hash>-640.webp`. `full` is the original, kept and never served. */
  const withSize = (path, size) => {
    const one = String(path == null ? '' : path);
    const at = one.lastIndexOf('.');
    if (at < 0) return null;
    const base = one.slice(0, at).replace(/-(320|640|960|1280|1920|full)$/, '');
    return base + '-' + String(size) + one.slice(at);
  };

  /** Whether this address is the original — kept so a size can be made later, and answered 404 to a visitor. */
  const isFull = (path) => /-full\.[a-z]+$/.test(String(path == null ? '' : path));

  /** The picture's real type from its first bytes, or null for anything that is not a picture (an HTML named .jpg). */
  const mimeOf = (bytes) => {
    const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
    if (b.length < 12) return null;
    const ascii = (from, to) => String.fromCharCode.apply(null, Array.prototype.slice.call(b, from, to));
    if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
    if (b[0] === 0x89 && ascii(1, 4) === 'PNG') return 'image/png';
    if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'image/webp';
    if (ascii(0, 6) === 'GIF87a' || ascii(0, 6) === 'GIF89a') return 'image/gif';
    if (ascii(4, 8) === 'ftyp' && /^(avif|avis)$/.test(ascii(8, 12))) return 'image/avif';
    // an SVG is text: it may carry a BOM, an XML line, a comment or a doctype before its root
    const head = ascii(0, Math.min(b.length, 400)).replace(/^\uFEFF/, '').trim();
    if (/^(<\?xml|<svg|<!--|<!DOCTYPE svg)/i.test(head) && /<svg[\s>]/i.test(ascii(0, Math.min(b.length, 2000)))) {
      return 'image/svg+xml';
    }
    return null;
  };

  /** The type an address's own name promises, for a cross-check that the bytes match the name. */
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

  /**
   * The sizes of one picture as the page writes them — `320x213 640x427 1280x853` — smallest first, from the widths and
   * heights the row kept. A size whose numbers are unknown is left out: the page then falls back to the original alone,
   * which is a square room, and that is the one case where the room is not the picture's own.
   */
  const setOf = (rows) =>
    (Array.isArray(rows) ? rows : [])
      .filter((one) => one && Number(one.w) > 0 && Number(one.h) > 0)
      .map((one) => Number(one.w) + 'x' + Number(one.h))
      .sort((a, b) => Number(String(a).split('x')[0]) - Number(String(b).split('x')[0]))
      .join(' ');

  /** The exact line that is signed: the prefix, the address, the size, the type, and the last minute it is good. */
  const lineOf = (parts) => {
    const one = parts || {};
    return [PREFIX, String(one.path), String(one.size), String(one.type), String(one.until)].join('\n');
  };

  const enc = new TextEncoder();
  const hexOf = (buffer) =>
    Array.prototype.map.call(new Uint8Array(buffer), (x) => x.toString(16).padStart(2, '0')).join('');

  /** The signature of one upload, as hex. An empty secret signs nothing anyone will accept. */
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

  /** Two hex signatures compared without stopping at the first different letter. */
  const sameOf = (one, other) => {
    const a = String(one == null ? '' : one), b = String(other == null ? '' : other);
    if (a.length !== b.length || !a.length) return false;
    let diff = 0;
    for (let at = 0; at < a.length; at += 1) diff |= a.charCodeAt(at) ^ b.charCodeAt(at);
    return diff === 0;
  };

  /** Whether an upload's line is signed for this address, this size, this type and this minute. */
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
