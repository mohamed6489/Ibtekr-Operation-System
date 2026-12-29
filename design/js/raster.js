// raster: the same document, drawn as pixels at the product's own dpi (P7).
//
// Why this file exists rather than a picture of render.js's SVG: an SVG opened as an image does not run the browser's text shaper,
// so an Arabic word inside it comes out as disconnected letters — measured, not assumed (a standalone SVG carrying its own
// @font-face and a <text> rendered one broken glyph). Canvas text does shape, harakat and all, for every font in the seed. So the
// print file's pixels come from the canvas, and its geometry comes from render.js: textPlan() and shapePath() are the same calls the
// SVG makes, which is what keeps a word in the same place in both.
//
// The plan is pure — no DOM, no canvas — so a node test can read the numbers. draw() is the only part that needs a canvas.

import { coverBox, pxOf, safeArt, seamOf, shapePath, textPlan, THREADS, underWord } from './render.js';

const n = (v, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const r2 = (v) => Math.round(n(v) * 100) / 100;
const isColour = (c) => (/^#[0-9a-f]{6}$/i.test(String(c ?? '')) ? String(c).toUpperCase() : '#2E2A1B');
const isHref = (h) => typeof h === 'string' && /^(https:\/\/|blob:|data:image\/)/.test(h);

/**
 * What the raster will contain, in the area's own millimetres, plus the pixel size it will be drawn at.
 * @param doc    the document (see render.js)
 * @param area   { w, h, shape? } in millimetres
 * @param opts   { dpi, art(tpl, over) → svg, artBox(tpl) → {w,h}, photos: {id: href}, fonts: [{id, family, weight}],
 *                 look: wordsLook(…) for a picture of the product — the print file has none }
 */
export function paintPlan(doc, area, opts = {}) {
  const w = r2(n(area?.w, n(doc?.w)));
  const h = r2(n(area?.h, n(doc?.h)));
  const dpi = n(opts.dpi, 300) > 0 ? n(opts.dpi, 300) : 300;
  const shape = area?.shape || 'rect';
  const fonts = Array.isArray(opts.fonts) ? opts.fonts : [];
  const fontById = new Map(fonts.map((f) => [f.id, f]));
  const photos = opts.photos && typeof opts.photos === 'object' ? opts.photos : {};
  const familyOf = (id) => fontById.get(id)?.family || id || fonts[0]?.family || 'Cairo';
  const weightOf = (id) => n(fontById.get(id)?.weight, 400);
  const artBoxOf = (tpl, bw, bh) => {
    const box = typeof opts.artBox === 'function' ? opts.artBox(tpl) : null;
    const x = n(box?.w, 0), y = n(box?.h, 0);
    return x > 0 && y > 0 ? { w: x, h: y } : { w: bw, h: bh };
  };
  const ops = [];
  const objs = Array.isArray(doc?.objs) ? doc.objs : [];
  for (const o of objs) {
    if (!o || o.off === true) continue;
    const rot = n(o.a, 0);
    if (o.k === 'text') {
      const t = textPlan(o);
      ops.push({ k: 'text', x: r2(o.x), y: r2(o.y), rot, size: t.size, lead: t.lead, anchor: t.anchor, anchorX: t.anchorX, y0: t.y0, lines: t.lines, family: familyOf(o.f), weight: weightOf(o.f), fill: isColour((opts.look && opts.look.ink) || o.c), id: o.id });
    } else if (o.k === 'photo') {
      const pw = n(o.w), ph = n(o.h);
      const href = isHref(photos[o.p]) ? photos[o.p] : null;
      ops.push({ k: 'photo', x: r2(o.x), y: r2(o.y), rot, w: r2(pw), h: r2(ph), zm: n(o.zm, 1), px: n(o.px, 0.5), py: n(o.py, 0.5), href, id: o.id });
    } else if (o.k === 'frame') {
      const fw = n(o.w), fh = n(o.h);
      ops.push({ k: 'frame', x: r2(o.x), y: r2(o.y), rot, w: r2(fw), h: r2(fh), shape: o.sh || 'rect', zm: n(o.zm, 1), px: n(o.px, 0.5), py: n(o.py, 0.5), href: o.p && isHref(photos[o.p]) ? photos[o.p] : null, asked: !!o.p, id: o.id });
    } else if (o.k === 'art') {
      const aw = n(o.w), ah = n(o.h);
      const svg = safeArt(typeof opts.art === 'function' ? opts.art(o.tpl, o.over === true) : '');
      if (!svg) continue;
      ops.push({ k: 'art', x: r2(o.x), y: r2(o.y), w: r2(aw), h: r2(ah), box: artBoxOf(o.tpl, aw, ah), svg, id: o.id });
    }
  }
  return {
    w, h, dpi, shape, dir: opts.dir === 'ltr' ? 'ltr' : 'rtl', pxPerMm: dpi / 25.4,
    width: pxOf(w, dpi),
    height: pxOf(h, dpi),
    bg: doc?.bg ? isColour(doc.bg) : null,
    ...(opts.look ? { look: { ...opts.look, u: Math.max(w, h) / 1000 } } : {}),
    ops,
  };
}

// the drawing's pixels on the file: the browser turns an SVG into pixels once, at this size, so a small one would print soft
const artPx = (o, plan) => { const k = Math.min(o.w / o.box.w, o.h / o.box.h) * plan.pxPerMm; const top = Math.min(1, 8000 / Math.max(1, o.box.w * k, o.box.h * k)); return { w: Math.max(1, Math.round(o.box.w * k * top)), h: Math.max(1, Math.round(o.box.h * k * top)) }; };

/** The pictures of a plan that did not arrive: a photo the document names with no address, or one that would not load. */
export function missingPictures(plan, pictures) {
  return plan.ops.filter((o) => ((o.k === 'photo' || (o.k === 'frame' && o.asked)) && !(o.href && pictures.get(o.href))) || (o.k === 'art' && !pictures.get(o.svg))).map((o) => o.id);
}

/** The words' fonts, really loaded: a canvas does not wait for a font, it draws with another one. */
export async function loadFonts(plan) {
  if (typeof document === 'undefined' || !document.fonts) return;
  await Promise.all(plan.ops.filter((o) => o.k === 'text').map((o) => document.fonts.load(`${o.weight} 20px "${o.family}"`, o.lines.join(' ') || 'ا').catch(() => [])));
}

/** A drawing that holds pictures of its own (a template drawn on a picture): an SVG shown as an image loads nothing from outside, so its
 *  pictures are written into it first. One that does not arrive gives no drawing — never a drawing with a hole in it. */
const inlined = new Map();
export async function inlineArt(svg) {
  const urls = [...new Set([...svg.matchAll(/href="(https:\/\/[^"]+)"/g)].map((m) => m[1]))];
  for (const url of urls) {
    if (!inlined.has(url)) {
      const got = await fetch(url.replace(/&amp;/g, '&'), { credentials: 'omit', referrerPolicy: 'no-referrer' }).then((r) => (r.ok ? r.blob() : null)).catch(() => null);
      if (!got || !/^image\//.test(got.type)) return null;
      inlined.set(url, await new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(String(f.result)); f.onerror = no; f.readAsDataURL(got); }));
    }
    svg = svg.split(`href="${url}"`).join(`href="${inlined.get(url)}"`);
  }
  return svg;
}

/** Every picture the plan needs, loaded and ready to draw. The caller may pass what it already has. */
export async function loadPictures(plan, have = {}) {
  const want = new Map();
  for (const o of plan.ops) {
    if (o.href) want.set(o.href, o.href);
    // a template's drawing arrives as a fragment in its own units: on its own it is no picture, so it gets the sheet it was drawn on
    const own = o.k === 'art' ? (typeof Image === 'undefined' ? o.svg : await inlineArt(o.svg)) : null;
    if (own) want.set(o.svg, `data:image/svg+xml;charset=utf-8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${artPx(o, plan).w}" height="${artPx(o, plan).h}" viewBox="0 0 ${o.box.w} ${o.box.h}">${own}</svg>`)}`);
  }
  const out = new Map(Object.entries(have));
  const load = (src) => new Promise((resolve) => {
    const img = new Image();
    // a picture from the store's bucket: without this the canvas may be drawn but never read back, and there is no file
    if (/^https:/.test(src)) img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
  const jobs = [];
  for (const [src, data] of want) {
    if (out.has(src)) continue;
    if (typeof Image === 'undefined') continue;
    jobs.push(load(data).then((img) => { if (img) out.set(src, img); }));
  }
  await Promise.all(jobs);
  return out;
}

/** A photo's own size, the way the browser shows it: a phone turns its picture with a note inside the file, and the numbers in the
 *  file's header do not say so. */
export const sizeOf = (img) => ({ w: img?.naturalWidth || img?.width || 0, h: img?.naturalHeight || img?.height || 0 });

/** The photos' own sizes, by their id: what render.js needs to put a picture behind its place. One that does not arrive has none. */
export async function pictureSizes(photos) {
  const got = await Promise.all(Object.entries(photos || {}).map(([id, src]) => new Promise((ok) => {
    const img = new Image();
    img.onload = () => ok([id, sizeOf(img)]);
    img.onerror = () => ok(null);
    img.src = src;
  })));
  return Object.fromEntries(got.filter((x) => x && x[1].w > 0 && x[1].h > 0));
}

const paintCover = (ctx, img, w, h, zm, px, py) => {
  const size = sizeOf(img);
  if (!size.w || !size.h) return;
  const b = coverBox(w, h, size, zm, px, py);
  ctx.drawImage(img, b.x, b.y, b.w, b.h);
};

/** What render.js puts under a word and in it, on the canvas: `s` is its pixels for a millimetre. */
function dress(ctx, o, look, s) {
  const e = underWord(look, o.size, look.u);
  Object.assign(ctx, { shadowColor: e.c + Math.round(e.a * 255).toString(16).padStart(2, '0'), shadowOffsetX: 0, shadowOffsetY: e.dy * s, shadowBlur: e.blur * 2 * s });
  if (!look.stitch) return;
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = 24; g.fillStyle = o.fill; g.fillRect(0, 0, 24, 24); g.lineWidth = 2.6;
  for (const l of THREADS(o.fill)) { g.strokeStyle = l.c; g.beginPath(); for (const x of l.x) { g.moveTo(x, 24); g.lineTo(x + 24, 0); } g.stroke(); }
  const p = ctx.createPattern(c, 'repeat'); p.setTransform(new DOMMatrix([look.u, 0, 0, look.u, 0, 0])); ctx.fillStyle = p;
}

/**
 * Draw the plan on a canvas, at its own pixel size. The canvas is resized to plan.width × plan.height, so a 15 × 20 cm area at
 * 300 dpi is exactly 1772 × 2362 pixels (PLAN section 13).
 */
export function draw(canvas, plan, pictures = new Map()) {
  canvas.width = plan.width;
  canvas.height = plan.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('no 2d context');
  const s = plan.width / plan.w; // pixels per millimetre, taken from the rounded width so the edges are exact
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, plan.width, plan.height);
  ctx.setTransform(s, 0, 0, plan.height / plan.h, 0, 0);
  ctx.save();
  if (plan.shape && plan.shape !== 'rect') {
    ctx.beginPath();
    ctx.clip(new Path2D(shapePath(plan.shape, plan.w, plan.h)));
  } else {
    ctx.beginPath();
    ctx.rect(0, 0, plan.w, plan.h);
    ctx.clip();
  }
  if (plan.bg) {
    ctx.fillStyle = plan.bg;
    ctx.fillRect(0, 0, plan.w, plan.h);
  }
  for (const o of plan.ops) {
    ctx.save();
    ctx.translate(o.x, o.y);
    if (o.rot) ctx.rotate((o.rot * Math.PI) / 180);
    if (o.k === 'text') {
      ctx.direction = plan.dir || 'rtl';
      ctx.textBaseline = 'alphabetic';
      ctx.textAlign = o.anchor === 'start' ? 'left' : o.anchor === 'end' ? 'right' : 'center'; // the sheet's sides, whatever the language
      ctx.fillStyle = o.fill;
      ctx.textRendering = 'geometricPrecision'; // a canvas shapes word by word and drops the font's own closing of a space («Aref Ruqaa»): the screen keeps it, so the file does too
      ctx.font = `${o.weight} ${o.size}px "${o.family}"`;
      const put = (how) => o.lines.forEach((line, i) => ctx[how](line, o.anchorX, o.y0 + i * o.lead));
      if (plan.look) dress(ctx, o, plan.look, s);
      put('fillText');
      if (plan.look && plan.look.stitch) { const k = seamOf(o.fill, plan.look.u); Object.assign(ctx, { shadowColor: 'transparent', strokeStyle: k.c, lineWidth: k.w, lineJoin: 'round' }); put('strokeText'); put('fillText'); }
    } else if (o.k === 'photo' || o.k === 'frame') {
      // the shape is drawn from its own corner and the picture from the middle of its place, as in render.js
      ctx.translate(-o.w / 2, -o.h / 2);
      ctx.clip(new Path2D(shapePath(o.k === 'frame' ? o.shape : 'rect', o.w, o.h)));
      ctx.translate(o.w / 2, o.h / 2);
      const img = o.href ? pictures.get(o.href) : null;
      if (img) paintCover(ctx, img, o.w, o.h, o.zm, o.px, o.py);
      else { ctx.fillStyle = '#DDD5C6'; ctx.fillRect(-o.w / 2, -o.h / 2, o.w, o.h); }
    } else if (o.k === 'art') {
      const img = pictures.get(o.svg);
      // the drawing keeps its own units and fits the place it takes, the way the SVG's meet does
      const k = Math.min(o.w / o.box.w, o.h / o.box.h);
      const dw = o.box.w * k, dh = o.box.h * k;
      if (img) ctx.drawImage(img, -o.w / 2 + (o.w - dw) / 2, -o.h / 2 + (o.h - dh) / 2, dw, dh);
    }
    ctx.restore();
  }
  ctx.restore();
  return canvas;
}

/** The plan drawn, as a PNG blob — what the print file and the design's own picture are made of. With no pictures handed in it brings
 *  them itself; with `strict` a picture that did not arrive stops the file (a grey block is not something to print). */
export async function rasterBlob(plan, pictures = null, type = 'image/png', { strict = false } = {}) {
  await loadFonts(plan);
  if (!pictures) pictures = await loadPictures(plan);
  if (strict) {
    const gone = missingPictures(plan, pictures);
    if (gone.length) { const err = new Error('picture'); err.code = 'picture'; err.ids = gone; throw err; }
  }
  const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  if (!canvas) throw new Error('no canvas');
  draw(canvas, plan, pictures);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, type));
  if (!blob) throw new Error('no blob');
  return { blob, width: plan.width, height: plan.height, dpi: plan.dpi, canvas };
}
