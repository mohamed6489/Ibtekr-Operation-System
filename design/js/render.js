// render: one design's document → one picture. Standalone on purpose (PLAN section 4, P2 item 5): no imports, no DOM, no clock and
// no randomness, so the same document always produces the same picture, here and in the reviewer's browser in P7 where the same
// file draws the print file. The page shows this output; P7 rasterises it at the product's dpi.
//
// A document (millimetres, the print area's own units):
//   { v, w, h, bg, objs: [ { id, k: 'text'|'photo'|'frame'|'art', x, y, a?, off?, … } ] }
//   text  : t (lines with \n), f (font id), c (#RRGGBB), z (size, mm), al (right|center|left), mw (max width, mm)
//   photo : p (asset id), w, h, zm (1..4), px, py (where the picture sits behind its place, 0..1 — see coverBox)
//   frame : sh (rect|circle|arch|heart), w, h, p? (a photo inside it, with the same zm, px, py)
//   art   : tpl (a template's id — its drawing comes in through opts.art, never from the document), w, h, over?
// The caller brings what the document may not carry: the template drawings (opts.art), the photo sources (opts.photos) and their own
// sizes (opts.sizes), the font files (opts.fonts). Nothing here is HTML: text goes through xml(), and an incoming drawing is stripped of scripts.

const MM_PER_INCH = 25.4;
const XML = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const xml = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => XML[c]);
const n = (v, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const r2 = (v) => Math.round(n(v) * 100) / 100;

/** A drawing we hand in (a template's artwork) with anything that could act removed: scripts, event handlers, foreign objects,
 *  external references. The artwork is ours, but a document never gets to run code through the renderer. */
export function safeArt(svg) {
  const s = String(svg ?? '');
  if (!s.trim()) return '';
  const body = s.replace(/<\?xml[\s\S]*?\?>/g, '').replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<\s*(script|foreignObject|iframe|object|embed|animate|set)\b[\s\S]*?<\s*\/\s*\1\s*>/gi, '')
    .replace(/<\s*(script|foreignObject|iframe|object|embed|animate|set)\b[^>]*\/?>/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(?:href|xlink:href|src)\s*=\s*("|')\s*(?:javascript|data:text\/html)[^"']*\1/gi, '');
  // an inner <svg> wrapper becomes a group, so it can sit inside our own root at the size we give it
  const inner = body.replace(/^\s*<svg\b([^>]*)>/i, '<g$1>').replace(/<\/svg>\s*$/i, '</g>');
  return inner.trim();
}

/** A place with an outline of its own (a hexagon, a cushion, a tray's rounded floor): M H V L Q Z in any units, fitted to its millimetres
 *  → [[command, …numbers]], and null for every other shape. */
function ownShape(shape, w, h) {
  const s = String(shape ?? '');
  if (s.length > 600 || !/^M[-\d\s.,MHVLQZ]+Z$/.test(s)) return null;
  const out = [];
  let x = 0, y = 0;
  for (const [, c, rest] of s.matchAll(/([MHVLQZ])([^MHVLQZ]*)/g)) {
    const v = (rest.match(/-?\d*\.?\d+/g) || []).map(Number);
    if (c === 'Z') { out.push(['Z']); continue; }
    const size = { M: 2, L: 2, H: 1, V: 1, Q: 4 }[c];
    if (!v.length || v.length % size) return null;
    for (let i = 0; i < v.length; i += size) {
      const p = v.slice(i, i + size);
      if (c === 'H') x = p[0]; else if (c === 'V') y = p[0]; else [x, y] = p.slice(-2);
      out.push(c === 'Q' ? ['Q', p[0], p[1], x, y] : [c === 'M' && !out.length ? 'M' : 'L', x, y]);
    }
  }
  const ends = out.filter((p) => p.length > 1).map((p) => p.slice(-2)), xs = ends.map((p) => p[0]), ys = ends.map((p) => p[1]);
  const l = Math.min(...xs), t = Math.min(...ys), bw = Math.max(...xs) - l, bh = Math.max(...ys) - t;
  if (!(bw > 0) || !(bh > 0)) return null;
  return out.map(([c, ...v]) => [c, ...v.map((q, i) => (i % 2 ? (q - t) / bh * h : (q - l) / bw * w))]);
}
/** The same outline as points, its curves cut into short lines: is a point inside it? null for the shapes that have no outline of theirs. */
export function shapePoints(shape, w, h) {
  const own = ownShape(shape, n(w), n(h));
  if (!own) return null;
  const at = [];
  for (const [c, ...v] of own) {
    if (c === 'Z') continue;
    if (c !== 'Q') { at.push([v[0], v[1]]); continue; }
    const [x0, y0] = at[at.length - 1] || [v[0], v[1]];
    for (let i = 1; i <= 8; i++) { const q = i / 8, a = (1 - q) ** 2, b = 2 * q * (1 - q), d = q * q; at.push([a * x0 + b * v[0] + d * v[2], a * y0 + b * v[1] + d * v[3]]); }
  }
  return at;
}

/** The path of a print area's shape, in millimetres. */
export function shapePath(shape, w, h) {
  const W = r2(w), H = r2(h), own = ownShape(shape, n(w), n(h));
  if (own) return own.map(([c, ...v]) => c + v.map(r2).join(' ')).join('');
  if (shape === 'circle') return `M0 ${r2(H / 2)}A${r2(W / 2)} ${r2(H / 2)} 0 1 1 ${W} ${r2(H / 2)}A${r2(W / 2)} ${r2(H / 2)} 0 1 1 0 ${r2(H / 2)}Z`;
  if (shape === 'arch') return `M0 ${H}V${r2(H * 0.45)}A${r2(W / 2)} ${r2(H * 0.45)} 0 0 1 ${W} ${r2(H * 0.45)}V${H}Z`;
  if (shape === 'heart') {
    const q = Math.min(W, H);
    const cx = r2(W / 2), cy = r2(H * 0.34);
    return `M${cx} ${H}L${r2(W * 0.06)} ${r2(H * 0.42)}A${r2(q * 0.22)} ${r2(q * 0.22)} 0 0 1 ${cx} ${r2(H * 0.2)}A${r2(q * 0.22)} ${r2(q * 0.22)} 0 0 1 ${r2(W * 0.94)} ${r2(H * 0.42)}Z`;
  }
  return `M0 0H${W}V${H}H0Z`;
}

// A text's width without measuring: our fonts average about 0.52 of the size per character, and a line that must fit inside `mw`
// is scaled by that estimate. It is the same estimate everywhere, so the same words give the same picture.
const CHAR_W = 0.52;
const widthOf = (line, z) => [...String(line)].length * z * CHAR_W;

// A text object's numbers, in the area's own units: what the SVG draws and what the raster draws come from here, so a word sits in
// the same place in both. Exported because raster.js paints the same lines on a canvas.
export function textPlan(o) {
  const z = n(o.z);
  const lines = String(o.t ?? '').split('\n');
  const widest = Math.max(1, ...lines.map((l) => widthOf(l, z)));
  const mw = n(o.mw, 0);
  const k = mw > 0 && widest > mw ? mw / widest : 1;
  const size = r2(z * k);
  const lead = r2(size * 1.12);
  const anchor = o.al === 'left' ? 'start' : o.al === 'right' ? 'end' : 'middle';
  const anchorX = o.al === 'left' ? r2(-widest * k / 2) : o.al === 'right' ? r2(widest * k / 2) : 0;
  const y0 = r2(-(lines.length - 1) * lead / 2 + size * 0.36);
  return { lines, size, lead, anchor, anchorX, y0, widest: r2(widest * k) };
}

// A text object drawn from outlines instead of a font: the page composes the line (wordpaths.js) and hands it in, because this file
// imports nothing. The print file's engraving SVG has to carry the words as paths, and a font at print time is what it cannot have.
function textPathEl(o, def, plan) {
  const { lines, size, lead, anchorX, y0 } = plan;
  const parts = [];
  for (let i = 0; i < lines.length; i++) {
    const c = def.pathsOf(lines[i], o.f);
    // a word the data cannot draw is not drawn as half a word: the caller has already been told, and the file is not made
    if (!c || !c.glyphs || !c.glyphs.length || (Array.isArray(c.missing) && c.missing.length)) return '';
    const k = size / (c.upem || 1000);
    const w = c.width * k;
    // the same three places the text uses: left-aligned begins at the anchor, right-aligned ends there, centred sits on it
    const left = o.al === 'left' ? anchorX : o.al === 'right' ? anchorX - w : anchorX - w / 2;
    const glyphs = c.glyphs.map((g) => `<path transform="translate(${r2(g.x)} 0)" d="${xml(g.d)}"/>`).join('');
    parts.push(`<g transform="translate(${r2(left)} ${r2(y0 + i * lead)}) scale(${Number(k.toFixed(6))})">${glyphs}</g>`);
  }
  const rot = n(o.a, 0);
  return `<g data-obj="${xml(o.id)}" transform="translate(${r2(o.x)} ${r2(o.y)})${rot ? ` rotate(${r2(rot)})` : ''}" fill="${xml(def.colourOf(o.c))}">${parts.join('')}</g>`;
}

export const mixOf = (hex, to, k) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - k) + to * k).toString(16).padStart(2, '0')).join('').toUpperCase();
const HEX = /^#[0-9a-f]{6}$/i, isDark = (h) => parseInt(h.slice(1, 3), 16) * 0.3 + parseInt(h.slice(3, 5), 16) * 0.59 + parseInt(h.slice(5, 7), 16) * 0.11 < 130;

/** How words look on the product itself, from its own row (`shape`) and the colour it was chosen in: engraved in its one ink — or, with none
 *  of its own, in the metal's, nearly black —, with a thin edge of light under them, or of shadow when they are light; or sewn, in threads
 *  that lie side by side. Null: printed as they are. For the screen and the design's own picture; the print file has the words alone. */
export function wordsLook(shape, colour) {
  if (['sew', 'embroider'].includes(shape?.print)) return { stitch: true };
  if (!['engrave', 'cut'].includes(shape?.print)) return null;
  const own = HEX.test(String(shape.ink ?? '')), ink = own ? shape.ink : HEX.test(String(colour ?? '')) ? mixOf(colour, 0, 0.66) : '#2E2A1B';
  return { ink: own ? null : ink, lite: !isDark(ink), edge: isDark(ink) ? ['#FFEED2', 0.6] : ['#1E0E04', 0.55] };
}
/** What a design with no ground of its own is seen on where the product's picture is not there: the colour he chose it in; for engraving in an
 *  ink of its own, something that ink is seen on. Empty: its sheet will do. */
export function seenOn(shape, colour) {
  const k = wordsLook(shape, colour);
  return k && k.edge && !k.ink ? (k.lite ? '#6B6558' : '#FFFFFF') : HEX.test(String(colour ?? '')) ? String(colour) : '';
}
/** What lies under one word: how far down, how soft, its colour and how strong. `u` is a thousandth of the place's long side. */
export const underWord = (look, size, u) => (look.stitch ? { dy: 5 * u, blur: 3.5 * u, c: '#1E1204', a: 0.5 } : { dy: Math.max(u, size * 0.014), blur: u / 2, c: look.edge[0], a: look.edge[1] });
/** The threads of one colour: a square of 24, a dark line and a light one at every eight. */
export const THREADS = (hex) => [[0, mixOf(hex, 0, 0.3)], [3.4, mixOf(hex, 255, 0.24)]].map(([at, c]) => ({ c, x: [-24, -16, -8, 0, 8, 16, 24, 32, 40, 48].map((i) => i + at) }));
/** A sewn word's outline, under its threads: over them it would cut an Arabic word at every joint. */
export const seamOf = (hex, u) => ({ c: mixOf(hex, 0, 0.38), w: 2.5 * u });

const f4 = (v) => Number(v.toFixed(4));
function dressed(node, size, look, id) {
  const e = underWord(look, size, look.u);
  return `<filter id="${id}" x="-20%" y="-60%" width="140%" height="220%"><feDropShadow dx="0" dy="${f4(e.dy)}" stdDeviation="${f4(e.blur)}" flood-color="${e.c}" flood-opacity="${e.a}"/></filter><g filter="url(#${id})">${node}</g>`;
}
const threadsEl = (hex, id, u) => `<pattern id="${id}" patternUnits="userSpaceOnUse" width="24" height="24" patternTransform="scale(${f4(u)})"><rect width="24" height="24" fill="${hex}"/>${THREADS(hex).map((l) => `<path d="${l.x.map((x) => `M${r2(x)} 24l24-24`).join('')}" stroke="${l.c}" stroke-width="2.6"/>`).join('')}</pattern>`;

function textEl(o, def) {
  const plan = textPlan(o);
  if (typeof def.pathsOf === 'function') {
    const paths = textPathEl(o, def, plan);
    if (paths) return paths;
  }
  const { lines, size, lead, anchor, anchorX, y0 } = plan;
  // «يمين» and «شمال» are the sheet's own sides. SVG's start and end follow the text's direction, so in an Arabic line they are the other
  // way round: without this an Arabic word aligned right began at the right edge and ran out of the sheet
  const side = def.dir === 'rtl' ? { start: 'end', end: 'start', middle: 'middle' }[anchor] : anchor;
  const spans = lines.map((line, i) => `<tspan x="${anchorX}" y="${r2(y0 + i * lead)}">${xml(line)}</tspan>`).join('');
  const rot = n(o.a, 0);
  const family = xml(def.familyOf(o.f));
  const look = def.look, colour = def.colourOf((look && look.ink) || o.c), sewn = look && look.stitch ? def.seq() : null, seam = sewn && seamOf(colour, look.u);
  const node = `<g data-obj="${xml(o.id)}" transform="translate(${r2(o.x)} ${r2(o.y)})${rot ? ` rotate(${r2(rot)})` : ''}">${sewn ? threadsEl(colour, sewn, look.u) : ''}<text font-family="${family}" font-size="${size}" font-weight="${n(def.weightOf(o.f), 400)}" fill="${sewn ? `url(#${sewn})` : xml(colour)}"${sewn ? ` stroke="${seam.c}" stroke-width="${f4(seam.w)}" paint-order="stroke"` : ''} text-anchor="${side}" direction="${def.dir}" xml:space="preserve">${spans}</text></g>`;
  return look ? dressed(node, size, look, def.seq()) : node;
}

/** Where a picture sits behind the w × h place that shows it, measured from the place's own middle. It always fills the place: `zm`
 *  brings it nearer, and px/py walk over what is left outside — 0 its left (its top), 1 its right (its bottom) — so no number leaves a
 *  gap. The raster asks the same function, which is what makes the file print the part of the picture the customer saw.
 *  `size` is the picture's own {w, h} as the browser shows it; until it is known the picture is taken to have its place's shape. */
export function coverBox(w, h, size, zm = 1, px = 0.5, py = 0.5) {
  const known = n(size?.w) > 0 && n(size?.h) > 0;
  const iw = known ? size.w : w, ih = known ? size.h : h;
  const s = Math.max(w / iw, h / ih) * Math.max(1, n(zm, 1));
  const bw = iw * s, bh = ih * s;
  return { x: -w / 2 - (bw - w) * n(px, 0.5), y: -h / 2 - (bh - h) * n(py, 0.5), w: bw, h: bh };
}

const pictureEl = (o, def, href) => {
  const b = coverBox(n(o.w), n(o.h), def.sizeOf(o.p), o.zm, o.px, o.py);
  return `<image href="${xml(href)}" x="${r2(b.x)}" y="${r2(b.y)}" width="${r2(b.w)}" height="${r2(b.h)}" preserveAspectRatio="xMidYMid slice"/>`;
};

function photoEl(o, def) {
  const w = n(o.w), h = n(o.h);
  const href = def.photoOf(o.p);
  const rot = n(o.a, 0);
  const clip = def.seq();
  const inner = href ? pictureEl(o, def, href) : `<rect x="${r2(-w / 2)}" y="${r2(-h / 2)}" width="${r2(w)}" height="${r2(h)}" fill="#DDD5C6"/>`;
  return `<g data-obj="${xml(o.id)}" transform="translate(${r2(o.x)} ${r2(o.y)})${rot ? ` rotate(${r2(rot)})` : ''}"><clipPath id="${clip}"><rect x="${r2(-w / 2)}" y="${r2(-h / 2)}" width="${r2(w)}" height="${r2(h)}"/></clipPath><g clip-path="url(#${clip})">${inner}</g></g>`;
}

function frameEl(o, def) {
  const w = n(o.w), h = n(o.h);
  const rot = n(o.a, 0);
  const path = shapePath(o.sh || 'rect', w, h);
  const clip = def.seq();
  const href = o.p ? def.photoOf(o.p) : null;
  // the shape is drawn from its own corner (0, 0): inside the element it sits on the element's centre, so the path is moved
  // there. Without that move an empty frame showed a quarter of itself, and a heart was cut in the wrong corner.
  const body = href ? pictureEl(o, def, href) : `<g transform="translate(${r2(-w / 2)} ${r2(-h / 2)})"><path d="${path}" fill="#DDD5C6"/></g>`;
  return `<g data-obj="${xml(o.id)}" transform="translate(${r2(o.x)} ${r2(o.y)})${rot ? ` rotate(${r2(rot)})` : ''}"><clipPath id="${clip}" transform="translate(${r2(-w / 2)} ${r2(-h / 2)})"><path d="${path}"/></clipPath><g clip-path="url(#${clip})">${body}</g></g>`;
}

function artEl(o, def) {
  const svg = safeArt(def.artOf(o.tpl, o.over === true));
  if (!svg) return '';
  const w = n(o.w), h = n(o.h);
  // a template's drawing is in the units the template was drawn in (the mug's 1230 × 540), never in the area's millimetres:
  // it keeps its own viewBox and is scaled to the place it takes, so nothing is stretched and nothing shows a corner of itself
  const box = def.artBoxOf(o.tpl, w, h);
  return `<g data-obj="${xml(o.id)}" transform="translate(${r2(o.x - w / 2)} ${r2(o.y - h / 2)})"><svg width="${r2(w)}" height="${r2(h)}" viewBox="0 0 ${r2(box.w)} ${r2(box.h)}" preserveAspectRatio="xMidYMid meet">${svg}</svg></g>`;
}

/**
 * The design as one SVG picture.
 * @param doc    the document (see above)
 * @param area   { w, h, shape? } in millimetres — the print area the document is drawn in
 * @param opts   { art(tpl, over) → svg string, artBox(tpl) → {w, h} of the drawing's own units, photos: {id: href},
 *                 sizes: {id: {w, h}} of the photos, fonts: [{id, family, weight}], dir, prefix, pxPerMm,
 *                 look: wordsLook(…), for a design seen on its product }
 *               pxPerMm: the picture's scale (a 300 dpi file is 300/25.4). Omit for millimetres.
 */
export function renderSvg(doc, area, opts = {}) {
  const w = r2(n(area?.w, n(doc?.w)));
  const h = r2(n(area?.h, n(doc?.h)));
  const shape = area?.shape || 'rect';
  const scale = typeof opts.pxPerMm === 'number' && opts.pxPerMm > 0 ? opts.pxPerMm : 0;
  const fonts = Array.isArray(opts.fonts) ? opts.fonts : [];
  const fontById = new Map(fonts.map((f) => [f.id, f]));
  const photos = opts.photos && typeof opts.photos === 'object' ? opts.photos : {};
  const sizes = opts.sizes && typeof opts.sizes === 'object' ? opts.sizes : {};
  let seq = 0;
  // every picture this call draws gets clip ids of its own: the page holds a stage, a thumbnail per template and the layer
  // pictures at once, and two clipPaths named the same cut a photo into another drawing's shape
  const prefix = String(opts.prefix || 'r').replace(/[^a-zA-Z0-9_-]/g, '');
  const def = {
    dir: opts.dir === 'ltr' ? 'ltr' : 'rtl',
    seq: () => `${prefix}-${++seq}`,
    artBoxOf: (tpl, w, h) => {
      const box = typeof opts.artBox === 'function' ? opts.artBox(tpl) : null;
      const bw = n(box?.w, 0), bh = n(box?.h, 0);
      return bw > 0 && bh > 0 ? { w: bw, h: bh } : { w, h };
    },
    familyOf: (id) => (fontById.get(id)?.family || id || fonts[0]?.family || 'Cairo'),
    weightOf: (id) => n(fontById.get(id)?.weight, 400),
    colourOf: (c) => (/^#[0-9a-f]{6}$/i.test(String(c ?? '')) ? String(c).toUpperCase() : '#2E2A1B'),
    photoOf: (id) => (typeof photos[id] === 'string' && /^(https:\/\/|blob:|data:image\/)/.test(photos[id]) ? photos[id] : null),
    sizeOf: (id) => sizes[id] || null,
    artOf: (tpl, over) => (typeof opts.art === 'function' ? opts.art(tpl, over) : ''),
    pathsOf: typeof opts.pathsOf === 'function' ? opts.pathsOf : null,
    look: opts.look ? { ...opts.look, u: Math.max(w, h) / 1000 } : null,
  };
  const objs = Array.isArray(doc?.objs) ? doc.objs : [];
  const body = objs.filter((o) => o && o.off !== true).map((o) => (o.k === 'text' ? textEl(o, def) : o.k === 'photo' ? photoEl(o, def) : o.k === 'frame' ? frameEl(o, def) : o.k === 'art' ? artEl(o, def) : '')).join('');
  const bg = doc?.bg ? `<rect x="0" y="0" width="${w}" height="${h}" fill="${xml(def.colourOf(doc.bg))}"/>` : '';
  const clipId = `area-${prefix}`;
  const clip = shape === 'rect' ? '' : `<clipPath id="${clipId}"><path d="${shapePath(shape, w, h)}"/></clipPath>`;
  const inner = `<g${shape === 'rect' ? '' : ` clip-path="url(#${clipId})"`}>${bg}${body}</g>`;
  const size = scale ? ` width="${Math.round(w * scale)}" height="${Math.round(h * scale)}"` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}"${size} role="img">${clip}${inner}</svg>`;
}

/** A document's fingerprint: the same document, the same string — what the page sends with a save and what the server compares. */
export function docKey(doc) {
  const objs = (Array.isArray(doc?.objs) ? doc.objs : []).map((o) => [o.k, r2(o.x), r2(o.y), o.k === 'text' ? String(o.t ?? '') : '', o.k === 'text' ? r2(o.z) : r2(o.w), o.k === 'text' ? '' : r2(o.h), o.p ?? '', o.tpl ?? '', o.off === true ? 0 : 1].join('~')).join('|');
  return `${r2(doc?.w)}x${r2(doc?.h)}/${String(doc?.bg ?? '')}/${objs}`;
}

/** Pixels at a print resolution: 15 × 20 cm at 300 dpi = 1772 × 2362 (PLAN section 13). */
export const pxOf = (mm, dpi) => Math.round((n(mm) / MM_PER_INCH) * n(dpi));

/** The open faces of a saved design, each with its own drawing — whichever of the three shapes the document is in. */
export function sheetsOf(doc, areas, areaId = null) {
  const byId = new Map((areas || []).map((a) => [String(a.id), a]));
  const v = Array.isArray(doc?.variants) ? doc.variants[Math.max(0, doc.variants.findIndex((x) => x && x.id === doc.active))] || doc.variants[0] : null;
  const list = v ? v.areas || [] : Array.isArray(doc?.areas) ? doc.areas : doc?.objs ? [{ ...doc, id: areaId || areas?.[0]?.id }] : [];
  const order = v && Array.isArray(v.order) && v.order.length ? v.order.map(String) : list.map((s) => String(s.id));
  return order.flatMap((id) => {
    const s = list.find((x) => String(x.id) === id), a = byId.get(id);
    return s && a ? [{ id, w: Number(a.w ?? a.w_mm), h: Number(a.h ?? a.h_mm), shape: a.shape || a.clip || 'rect', ar: a.ar ?? a.name_ar ?? '', en: a.en ?? a.name_en ?? '', doc: { ...s, w: Number(a.w ?? a.w_mm), h: Number(a.h ?? a.h_mm) } }] : [];
  });
}
