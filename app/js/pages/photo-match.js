/* The product a photo is of (docs/superpowers/plans/2026-12-23-product-photo-search.md — Safwat 22 Dec: «لما ارفع لمساعد خدمة العملاء اي صورة
   لمنتج عندنا في الموقع يلاقيها حتى لو الكلام مش باين فيها»). Not a block. The arithmetic alone — no engine, no server, no page:
   every photo of the site is kept as a «print»: 256 small numbers out of the 1,024 the image engine reads in it (js/pages/photo-search.js),
   and a photo sent is looked at in frames (the whole of it, then a 7:8 window slid over it at three sizes — a screenshot holds the product's
   photo somewhere inside it); the product is the one with the print nearest to any of the frames.
     IBPhotoMatch.VERSION   the prints of one engine and one arithmetic are only compared with each other: another version = made again
                            (the server's product_print_model() is this very word — 0290)
     IBPhotoMatch.print(features) → Int8Array(256) · encode(print) → its 344 letters · unpack(text) → many prints' letters, one after the
                            other, as one Int8Array (a piece that is no print = null)
     IBPhotoMatch.frames(w, h) → [[x, y, w, h], …]
     IBPhotoMatch.pack(ids, prints) → the prints ready to compare: ids[i] = the product of the i-th 256 numbers
     IBPhotoMatch.look(pack, print, best) → best[i] = the nearest any frame came to photo i (best: Float32Array of pack.n, made when absent)
     IBPhotoMatch.rank(pack, best, keep) → [{ id, score }] a product once, by its nearest photo, the nearest first — keep(id) = false leaves
                            a product out (gone from the shop)
     IBPhotoMatch.verdict(list) → { kind: 'sure' | 'unsure' | 'none', same: [ids] } — «ده المنتج» is said only when it is clear; same = the
                            products that carry this very photo (two sizes of one design)
   Measured on 300 of the site's own photos among 3,970 (the plan): the right product first in 98.9% and among the first six in 99.6% of 280
   changed copies; 'sure' was never wrong, and said of 3.9% when the photo is of nothing of ours. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.IBPhotoMatch = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const VERSION = 'mnv3s-1'; const DIMS = 256; const FEATURES = 1024; const SIDE = 224; const LETTERS = 344;

  // ---- a photo's features → its print: their sums under 256 fixed patterns of signs (the same in every browser — whole-number
  // arithmetic alone), then −127…127. The distance between two photos stays what it was, in a sixteenth of the room
  let signs = null;
  function signsOf() {
    if (signs) return signs;
    let a = 20261223; const next = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return (t ^ (t >>> 14)) >>> 0; };
    signs = new Int8Array(DIMS * FEATURES); for (let i = 0; i < signs.length; i += 1) signs[i] = next() & 1 ? 1 : -1;
    return signs;
  }
  function print(features) {
    if (!features || features.length !== FEATURES) return null;
    const S = signsOf(); const sum = new Float64Array(DIMS); let top = 0;
    for (let i = 0; i < DIMS; i += 1) { let t = 0; const at = i * FEATURES; for (let j = 0; j < FEATURES; j += 1) t += S[at + j] * features[j]; sum[i] = t; const m = Math.abs(t); if (m > top) top = m; }
    if (!(top > 0) || !Number.isFinite(top)) return null; // nothing read in it
    const out = new Int8Array(DIMS); for (let i = 0; i < DIMS; i += 1) out[i] = Math.round((sum[i] / top) * 127);
    return out;
  }
  const encode = (p) => { let s = ''; for (let i = 0; i < p.length; i += 1) s += String.fromCharCode(p[i] & 255); return btoa(s); };
  function unpack(text) {
    const s = String(text == null ? '' : text); if (s.length % LETTERS) return null;
    const n = s.length / LETTERS; const out = new Int8Array(n * DIMS);
    for (let k = 0; k < n; k += 1) {
      let b = ''; try { b = atob(s.substr(k * LETTERS, LETTERS)); } catch (e) { return null; }
      if (b.length !== DIMS) return null;
      for (let i = 0; i < DIMS; i += 1) out[k * DIMS + i] = (b.charCodeAt(i) << 24) >> 24;
    }
    return out;
  }

  // ---- where the product's photo may be inside the picture sent: all of it, then a 7:8 window (the site's own shape) at its full width,
  // three quarters and a half of it, each step under a third of the window
  function frames(w, h) {
    const W = Number(w); const H = Number(h); if (!(W > 0) || !(H > 0)) return [];
    const out = [[0, 0, W, H]]; const full = Math.min(W, (H * 7) / 8);
    [1, 0.75, 0.55].forEach((k) => {
      const fw = full * k; const fh = (fw * 8) / 7; const nx = Math.max(1, Math.round((W - fw) / (fw * 0.3)) + 1); const ny = Math.max(1, Math.round((H - fh) / (fh * 0.25)) + 1);
      for (let a = 0; a < nx; a += 1) for (let b = 0; b < ny; b += 1) out.push([nx > 1 ? ((W - fw) * a) / (nx - 1) : (W - fw) / 2, ny > 1 ? ((H - fh) * b) / (ny - 1) : (H - fh) / 2, fw, fh]);
    });
    return out;
  }

  // ---- the prints side by side, and the nearest
  const long = (P, at) => { let z = 0; for (let j = 0; j < DIMS; j += 1) z += P[at + j] * P[at + j]; return Math.sqrt(z) || 1; };
  function pack(ids, prints) {
    const n = Math.min((ids || []).length, Math.floor((prints || []).length / DIMS)); const len = new Float32Array(n);
    for (let i = 0; i < n; i += 1) len[i] = long(prints, i * DIMS);
    return { n, ids: Array.from(ids || []).slice(0, n).map(Number), prints: prints || new Int8Array(0), len };
  }
  function look(pk, p, best) {
    const out = best || new Float32Array(pk.n).fill(-1); if (!p || p.length !== DIMS) return out;
    const own = long(p, 0); const P = pk.prints; const n = pk.n; const len = pk.len;
    for (let i = 0, at = 0; i < n; i += 1, at += DIMS) { let s = 0; for (let j = 0; j < DIMS; j += 1) s += p[j] * P[at + j]; const v = s / (own * len[i]); if (v > out[i]) out[i] = v; }
    return out;
  }
  function rank(pk, best, keep) {
    const by = new Map(); for (let i = 0; i < pk.n; i += 1) { const id = pk.ids[i]; const v = best[i]; if (!by.has(id) || by.get(id) < v) by.set(id, v); }
    return [...by].filter(([id]) => !keep || keep(id)).map(([id, score]) => ({ id, score })).sort((a, b) => b.score - a.score || b.id - a.id);
  }
  // clear = very near, or near and well ahead of the next one; the products of the very same photo (their scores one) stand together
  const SURE = 0.8; const NEAR = 0.65; const AHEAD = 0.06; const NONE = 0.45; const SAME = 0.004;
  function verdict(list) {
    const L = list || []; if (!L.length || L[0].score < NONE) return { kind: 'none', same: [] };
    const top = L[0].score; const same = L.filter((x) => top - x.score <= SAME).map((x) => x.id); const next = L[same.length];
    const sure = same.length <= 12 && (top >= SURE || (top >= NEAR && (!next || top - next.score >= AHEAD)));
    return { kind: sure ? 'sure' : 'unsure', same: sure ? same : [] };
  }
  return Object.freeze({ VERSION, DIMS, FEATURES, SIDE, LETTERS, print, encode, unpack, frames, pack, look, rank, verdict });
});
