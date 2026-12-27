// raster: the same document, drawn as pixels at the product's own dpi (P7).
//
// Why this file exists rather than a picture of render.js's SVG: an SVG opened as an image does not run the browser's text shaper,
// so an Arabic word inside it comes out as disconnected letters — measured, not assumed (a standalone SVG carrying its own
// @font-face and a <text> rendered one broken glyph). Canvas text does shape, harakat and all, for every font in the seed. So the
// print file's pixels come from the canvas, and its geometry comes from render.js: textPlan() and shapePath() are the same calls the
// SVG makes, which is what keeps a word in the same place in both.
//
// The plan is pure — no DOM, no canvas — so a node test can read the numbers. draw() is the only part that needs a canvas.

import { pxOf, safeArt, shapePath, textPlan } from './render.js';

const n = (v, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const r2 = (v) => Math.round(n(v) * 100) / 100;
const isColour = (c) => (/^#[0-9a-f]{6}$/i.test(String(c ?? '')) ? String(c).toUpperCase() : '#2E2A1B');
const isHref = (h) => typeof h === 'string' && /^(https:\/\/|blob:|data:image\/)/.test(h);

/**
 * What the raster will contain, in the area's own millimetres, plus the pixel size it will be drawn at.
 * @param doc    the document (see render.js)
 * @param area   { w, h, shape? } in millimetres
 * @param opts   { dpi, art(tpl, over) → svg, artBox(tpl) → {w,h}, photos: {id: href}, fonts: [{id, family, weight}] }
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
      ops.push({ k: 'text', x: r2(o.x), y: r2(o.y), rot, size: t.size, lead: t.lead, anchor: t.anchor, anchorX: t.anchorX, y0: t.y0, lines: t.lines, family: familyOf(o.f), weight: weightOf(o.f), fill: isColour(o.c), id: o.id });
    } else if (o.k === 'photo') {
      const pw = n(o.w), ph = n(o.h);
      const href = isHref(photos[o.p]) ? photos[o.p] : null;
      ops.push({ k: 'photo', x: r2(o.x), y: r2(o.y), rot, w: r2(pw), h: r2(ph), zm: n(o.zm, 1), px: n(o.px, 0.5), py: n(o.py, 0.5), href, id: o.id });
    } else if (o.k === 'frame') {
      const fw = n(o.w), fh = n(o.h);
      ops.push({ k: 'frame', x: r2(o.x), y: r2(o.y), rot, w: r2(fw), h: r2(fh), shape: o.sh || 'rect', zm: n(o.zm, 1), px: n(o.px, 0.5), py: n(o.py, 0.5), href: o.p && isHref(photos[o.p]) ? photos[o.p] : null, id: o.id });
    } else if (o.k === 'art') {
      const aw = n(o.w), ah = n(o.h);
      const svg = safeArt(typeof opts.art === 'function' ? opts.art(o.tpl, o.over === true) : '');
      if (!svg) continue;
      ops.push({ k: 'art', x: r2(o.x), y: r2(o.y), w: r2(aw), h: r2(ah), box: artBoxOf(o.tpl, aw, ah), svg, id: o.id });
    }
  }
  return {
    w, h, dpi, shape, pxPerMm: dpi / 25.4,
    width: pxOf(w, dpi),
    height: pxOf(h, dpi),
    bg: doc?.bg ? isColour(doc.bg) : null,
    ops,
  };
}

/** Every picture the plan needs, loaded and ready to draw. The caller may pass what it already has. */
export async function loadPictures(plan, have = {}) {
  const want = new Set();
  for (const o of plan.ops) {
    if (o.href) want.add(o.href);
    if (o.k === 'art') want.add(o.svg);
  }
  const out = new Map(Object.entries(have));
  const load = (src) => new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = /^data:/.test(src) ? src : src;
  });
  const jobs = [];
  for (const src of want) {
    if (out.has(src)) continue;
    if (typeof Image === 'undefined') continue;
    const data = /^<svg/.test(src) ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(src)}` : src;
    jobs.push(load(data).then((img) => { if (img) out.set(src, img); }));
  }
  await Promise.all(jobs);
  return out;
}

const paintCover = (ctx, img, w, h, zm, px, py) => {
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
  if (!iw || !ih) return;
  const dw = w * zm, dh = h * zm;
  const s = Math.max(dw / iw, dh / ih);
  const sw = iw * s, sh = ih * s;
  // the visible centre of the picture sits on the element's centre: that is what px/py mean in the document
  ctx.drawImage(img, -sw * px, -sh * py, sw, sh);
};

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
      ctx.direction = 'rtl';
      ctx.textBaseline = 'alphabetic';
      ctx.textAlign = o.anchor === 'start' ? 'start' : o.anchor === 'end' ? 'end' : 'center';
      ctx.fillStyle = o.fill;
      ctx.font = `${o.weight} ${o.size}px "${o.family}"`;
      o.lines.forEach((line, i) => ctx.fillText(line, o.anchorX, o.y0 + i * o.lead));
    } else if (o.k === 'photo') {
      ctx.beginPath();
      ctx.rect(-o.w / 2, -o.h / 2, o.w, o.h);
      ctx.clip();
      const img = o.href ? pictures.get(o.href) : null;
      if (img) paintCover(ctx, img, o.w, o.h, o.zm, o.px, o.py);
      else { ctx.fillStyle = '#DDD5C6'; ctx.fillRect(-o.w / 2, -o.h / 2, o.w, o.h); }
    } else if (o.k === 'frame') {
      ctx.beginPath();
      const p = new Path2D(shapePath(o.shape, o.w, o.h));
      ctx.save();
      ctx.translate(-o.w / 2, -o.h / 2);
      ctx.clip(p);
      const img = o.href ? pictures.get(o.href) : null;
      if (img) paintCover(ctx, img, o.w, o.h, o.zm, o.px, o.py);
      else { ctx.fillStyle = '#DDD5C6'; ctx.fillRect(0, 0, o.w, o.h); }
      ctx.restore();
    } else if (o.k === 'art') {
      const img = pictures.get(o.svg);
      if (!img) continue;
      // the drawing keeps its own units and fits the place it takes, the way the SVG's meet does
      const k = Math.min(o.w / o.box.w, o.h / o.box.h);
      const dw = o.box.w * k, dh = o.box.h * k;
      ctx.drawImage(img, -o.w / 2 + (o.w - dw) / 2, -o.h / 2 + (o.h - dh) / 2, dw, dh);
    }
    ctx.restore();
  }
  ctx.restore();
  return canvas;
}

/** The plan drawn, as a PNG blob — what the print file and the design's own picture are made of. */
export async function rasterBlob(plan, pictures = new Map(), type = 'image/png') {
  const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  if (!canvas) throw new Error('no canvas');
  draw(canvas, plan, pictures);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, type));
  if (!blob) throw new Error('no blob');
  return { blob, width: plan.width, height: plan.height, dpi: plan.dpi, canvas };
}
