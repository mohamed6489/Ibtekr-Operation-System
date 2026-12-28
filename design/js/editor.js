// editor: the customer's screen for the `full` shape — built tab by tab from the closed prototype (REVIEW item 8): a column of tabs
// and a panel beside the board on a computer, the tabs as a bottom bar and the panel under the board on a phone, the prototype's own
// words in both languages, its toolbar (undo, redo, zoom, duplicate, forward, back, delete), the safety margin, the mug's handles, a
// «+» on an empty photo frame, and the resize and rotate handles it draws round whatever is selected.
// The drawing is render.js and the document is doc.js; this file is only the screen.
import { coverBox, renderSvg, shapePath } from './render.js';
import { paintPlan, pictureSizes, rasterBlob } from './raster.js';
import * as D from './doc.js';
import { getToken } from './turnstile.js';
import { FIX_TEXT, fixNote, notesForSheet, noteText, safeOf, words } from './notes.js';
import { inkBox, onDrawing } from './legible.js';

// Nothing that is not a node ever reaches the screen (REVIEW-P3-fix1 point 3): a `null` from a part that is not there used to be
// printed as the word «null» beside the words and in the row of versions. Every append and every replaceChildren goes through these.
const addKids = (node, ...kids) => { node.append(...kids.filter(Boolean)); return node; };
const setKids = (node, ...kids) => { node.replaceChildren(...kids.filter(Boolean)); return node; };

/** The calendar's own page (review of p3-fix1, point 2): the month's name, the year and the days are printed on the product's sheet,
 *  not on the customer's design. The page draws them itself from `page/pics.js` (`M.cal` — under the picture; `M.desk` — beside it),
 *  so they never enter the document, the layers or the template list, and they do not move when a page's design is moved.
 *  The sheet is bigger than the design board: the board sits in the picture's own rectangle and the month takes the rest, in the
 *  prototype's own units (review of 09f046c2, point 1). */
const MONTH_AR = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const MONTH_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEK_AR = ['سبت', 'حد', 'اتنين', 'تلات', 'أربع', 'خميس', 'جمعة'];
const WEEK_EN = ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
// the month's own colour, from the prototype's `MON` (page/products.js): the name and the year are printed in it, not in one colour
const MONTH_COL = ['#0E3B4A', '#A3273B', '#D86F7C', '#4F7F5F', '#D9683A', '#C39E57', '#2F6E7F', '#D9683A', '#8E2F16', '#6E1526', '#005642', '#1F2A44'];
const CAL_YEAR = 2027;
const CAL_GREEN = '#005642', CAL_GOLD = '#C39E57';
/** The sheet of a month product, in the prototype's own units: `page/pics.js` `M.cal` and `M.desk`. The desk one is written there
 *  from x=80 and y=100, so its own origin is taken off here and the sheet is the paper that holds both the picture and the month. */
const MONTH_SHEET = {
  under: {
    sheet: { w: 630, h: 891 }, image: { x: 0, y: 0, w: 630, h: 600 },
    month: { x: 0, y: 600, w: 630, h: 291 },
    name: { y: 636, size: 46, start: 40, end: 590 }, year: { y: 638, size: 30, start: 40, end: 590 },
    grid: { x: 0, w: 630, y: 690, step: 29, z: 23 },
    cover: { x: 0, y: 600, w: 630, h: 291 }, coverYear: { x: 315, y: 742, size: 176 },
  },
  beside: {
    sheet: { w: 1140, h: 700 }, image: { x: 500, y: 0, w: 640, h: 700 },
    month: { x: 0, y: 0, w: 500, h: 700 },
    name: { y: 106, size: 54, start: 40, end: 460 }, year: { y: 110, size: 32, start: 40, end: 460 },
    grid: { x: 0, w: 500, y: 206, step: 74, z: 29 },
    cover: { x: 0, y: 0, w: 500, h: 700 }, coverYear: { x: 250, y: 350, size: 176 },
  },
};
/** A colour mixed towards white, as the prototype's `mix(col, 255, .88)` does: the month's own tint behind its days. */
const tint = (hex, k) => {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v + (255 - v) * k));
  return '#' + ch.map((v) => v.toString(16).padStart(2, '0')).join('');
};
/** The month's own part of the sheet — the name on one side, the year on the other, both in the month's colour, and the days under
 *  them — and, on the cover, the green slot with the year in gold (the prototype's `M.cal`/`M.desk`, point for point). */
/** The part of the sheet the month is printed on: the month's own box, and the cover's green slot. */
const monthBox = (g, m) => (m ? g.month : g.cover);
function monthLayer(m, layout, lang) {
  const g = MONTH_SHEET[layout] || MONTH_SHEET.under;
  const en = lang === 'en';
  const parts = [];
  // `fit` squeezes a word into its own column: the desk calendar's columns are 60 units and «خميس»/«جمعة» ran into each other
  // beside it (review of 09f046c2, point 1), so a weekday label is drawn to the column's own width and not to the font's
  // the prototype's `word()` sets textBaseline = 'middle', whose SVG equivalent is dominant-baseline central: the name and the year
  // sit on their own line and the cover's year is centred in the green (review of 09f046c2, point 8)
  const put = (t, x, y, z, fill, weight, anchor, dir) => parts.push(`<text x="${x.toFixed(2)}" y="${y.toFixed(2)}" font-size="${z.toFixed(2)}" fill="${fill}" font-weight="${weight}" text-anchor="${anchor}" direction="${dir}" dominant-baseline="central">${t}</text>`);
  if (!m) {
    parts.push(`<rect x="${g.cover.x}" y="${g.cover.y}" width="${g.cover.w}" height="${g.cover.h}" fill="${CAL_GREEN}"/>`);
    put(String(CAL_YEAR), g.coverYear.x, g.coverYear.y, g.coverYear.size, CAL_GOLD, 900, 'middle', 'ltr');
    return sheetSvg(g, parts, monthBox(g, m));
  }
  const col = MONTH_COL[m - 1] || MONTH_COL[0];
  const name = en ? MONTH_EN[m - 1] : MONTH_AR[m - 1];
  const week = en ? WEEK_EN : WEEK_AR;
  parts.push(`<rect x="${g.month.x}" y="${g.month.y}" width="${g.month.w}" height="${g.month.h}" fill="${tint(col, 0.88)}"/>`);
  // the prototype's `word(g, s, x, y, z, w, c, align)` with the canvas' own alignment: the name starts where the month's side starts
  // (its right in Arabic, its left in English) and the year ends on the other side — `text-anchor` follows the text's own direction
  put(name, en ? g.name.start : g.name.end, g.name.y, g.name.size, col, 900, 'start', en ? 'ltr' : 'rtl');
  put(String(CAL_YEAR), en ? g.year.end : g.year.start, g.year.y, g.year.size, col, 700, en ? 'end' : 'start', 'ltr');
  // the days: the prototype's own grid — a column per weekday, forty units of margin on the two sides, and the week starting on Saturday
  const c = (g.grid.w - 80) / 7;
  const X = (i) => (en ? g.grid.x + 40 + c / 2 + i * c : g.grid.x + g.grid.w - 40 - c / 2 - i * c);
  const first = (new Date(CAL_YEAR, m - 1, 1).getDay() + 1) % 7;
  const days = new Date(CAL_YEAR, m, 0).getDate();
  // the weekday's own size: the prototype's `z * .83`, and never wider than its column — the desk calendar's columns are 60 units and
  // «خميس» ran into «جمعة» beside it (review of 09f046c2, point 1)
  const wd = Math.min(g.grid.z * 0.83, c * 0.34);
  week.forEach((d, i) => put(d, X(i), g.grid.y, wd, i === 6 ? '#8E0A07' : '#6B6558', 700, 'middle', en ? 'ltr' : 'rtl'));
  for (let d = 1; d <= days; d++) {
    const i = first + d - 1;
    put(String(d), X(i % 7), g.grid.y + g.grid.step * 1.3 + Math.floor(i / 7) * g.grid.step, g.grid.z, i % 7 === 6 ? '#8E0A07' : '#2E2A1B', 600, 'middle', 'ltr');
  }
  return sheetSvg(g, parts, monthBox(g, m));
}
// the drawing of one part of the sheet: its own viewBox, so the month is laid out on the paper and not scaled into the picture
const sheetSvg = (g, parts, box = g.sheet) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box.x} ${box.y} ${box.w} ${box.h}" width="100%" height="100%" preserveAspectRatio="none" font-family="Cairo, sans-serif">${parts.join('')}</svg>`;
/** Where one part of the sheet sits, as percentages of the sheet: set through the CSSOM, never as a style attribute — the page's own
 *  Content-Security-Policy is `style-src 'self'` and an inline style attribute is refused (review of 09f046c2, point 1). */
function place(node, g, box) {
  node.style.position = 'absolute';
  node.style.left = (box.x / g.sheet.w * 100).toFixed(3) + '%';
  node.style.top = (box.y / g.sheet.h * 100).toFixed(3) + '%';
  node.style.width = (box.w / g.sheet.w * 100).toFixed(3) + '%';
  node.style.height = (box.h / g.sheet.h * 100).toFixed(3) + '%';
  return node;
}
/** A mug (P5): the product's own shape drawn here — a body, a rim and a handle — with the customer's design on its face, held to the
 *  curve by a clip and two shades at the sides. The page draws it, so it needs no picture of a mug and no WebGL; the design is the same
 *  drawing the printer gets, placed where a mug's face is. */
/** The design as it wraps round the mug: the flat drawing cut into thin upright strips, each squeezed by the cosine of its angle and
 *  placed on the circle, so the print follows the body instead of sitting on it as a flat card. The prototype does the same thing with
 *  `wrapOf()` and photographs of the mug (`page/mug.js`), and this is the same idea in the page's own units. */
function mugWarp(face, spread = 0.82) {
  // how far the widest column moves, which is the filter's scale: the map itself is the shipped design/img/mug-warp.svg, one red value
  // per column, made by tools/build-mug-warp.mjs and checked against the same numbers by tests/design/mug-warp.test.mjs
  const R = (face.w / 2) / Math.sin(spread), half = face.w / 2, sin = Math.sin(spread);
  let maxDx = 1;
  for (let i = 0; i <= 200; i++) {
    const a = Math.asin(Math.max(-sin, Math.min(sin, (i / 200 * face.w - half) / R)));
    maxDx = Math.max(maxDx, Math.abs(half * (a / spread) - R * Math.sin(a)));
  }
  return maxDx * 2;
}

function wrapArt(designSvg, face, spread = 0.82, id = 'body') {
  const inner = designSvg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
  const view = /viewBox="([^"]+)"/.exec(designSvg);
  const [vx, vy, vw, vh] = (view ? view[1] : '0 0 205 90').split(/\s+/).map(Number);
  const scale = mugWarp(face, spread);
  return {
    art: `<g clip-path="url(#${id}face)" filter="url(#${id}warp)"><svg x="${face.x}" y="${face.y}" width="${face.w}" height="${face.h}" viewBox="${vx} ${vy} ${vw} ${vh}" preserveAspectRatio="none">${inner}</svg></g>`,
    filter: `<filter id="${id}warp" filterUnits="userSpaceOnUse" x="${face.x}" y="${face.y}" width="${face.w}" height="${face.h}" color-interpolation-filters="sRGB"><feImage href="img/mug-warp.svg" x="${face.x}" y="${face.y}" width="${face.w}" height="${face.h}" preserveAspectRatio="none" result="map"/><feDisplacementMap in="SourceGraphic" in2="map" scale="${scale.toFixed(2)}" xChannelSelector="R" yChannelSelector="G"/></filter>`,
  };
}

function mugSvg(designSvg, { w = 620, h = 460 } = {}) {
  // the face the design wraps on: the body's own rectangle, inset from the rim and the foot
  const face = { x: 96, y: 120, w: 330, h: 190 };
  const body = { x: 64, y: 74, w: 392, h: 330, r: 34 };
  const wrapped = wrapArt(designSvg, face);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" role="img" class="mugart">
  <defs>
    ${wrapped.filter}
    <clipPath id="bodyface"><rect x="${face.x}" y="${face.y}" width="${face.w}" height="${face.h}" rx="8"/></clipPath>
    <linearGradient id="mugside" x1="0" x2="1">
      <stop offset="0" stop-color="#000" stop-opacity=".22"/><stop offset=".18" stop-color="#000" stop-opacity="0"/>
      <stop offset=".82" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".26"/>
    </linearGradient>
    <linearGradient id="mugglaze" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".25" stop-color="#fff" stop-opacity="0"/>
    </linearGradient>
  </defs>
  <path d="M ${body.x + body.w} ${body.y + 90} q 118 14 104 92 q -12 70 -104 62" fill="none" stroke="#E7E2D6" stroke-width="34" stroke-linecap="round"/>
  <path d="M ${body.x + body.w} ${body.y + 90} q 118 14 104 92 q -12 70 -104 62" fill="none" stroke="#CFC8B8" stroke-width="14" stroke-linecap="round"/>
  <rect x="${body.x}" y="${body.y}" width="${body.w}" height="${body.h}" rx="${body.r}" fill="#F6F3EA" stroke="#E0D9C9" stroke-width="3"/>
  <ellipse cx="${body.x + body.w / 2}" cy="${body.y + 6}" rx="${body.w / 2 - 4}" ry="18" fill="#EDE8DB" stroke="#DDD5C3" stroke-width="3"/>
  ${wrapped.art}
  <rect x="${face.x}" y="${face.y}" width="${face.w}" height="${face.h}" fill="url(#mugside)"/>
  <rect x="${body.x}" y="${body.y}" width="${body.w}" height="${body.h}" rx="${body.r}" fill="url(#mugglaze)"/>
</svg>`;
}

/** A cup that is engraved (P5): the glass itself, drawn here the way the mug is, with the customer's design etched into its face — the
 *  marks of the drawing made white and frosted over the glass, which is what an etching looks like. The prototype puts the studio's own
 *  picture of the glass under the design (`page/pics.js`, `plain('glass', …)`); the page has no such pictures, so it draws the vessel,
 *  and the design is the same drawing the printer gets. */
function cupSvg(designSvg, { w = 620, h = 460 } = {}) {
  const face = { x: 96, y: 120, w: 330, h: 190 };
  const wrapped = wrapArt(designSvg, face, 0.82, 'cup');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" role="img" class="cupart">
  <defs>
    ${wrapped.filter}
    <clipPath id="cupface"><rect x="${face.x}" y="${face.y}" width="${face.w}" height="${face.h}" rx="6"/></clipPath>
    <linearGradient id="cupglass" x1="0" x2="1">
      <stop offset="0" stop-color="#a8bcb7"/><stop offset=".16" stop-color="#cfdedb"/>
      <stop offset=".5" stop-color="#e2ece9"/><stop offset=".84" stop-color="#ccdcd8"/><stop offset="1" stop-color="#a3b8b3"/>
    </linearGradient>
    <linearGradient id="cuplight" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#fff" stop-opacity=".75"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/>
    </linearGradient>
  </defs>
  <path d="M 66 96 L 90 392 Q 92 410 110 410 L 410 410 Q 428 410 430 392 L 454 96 Z" fill="url(#cupglass)" stroke="#9db2ad" stroke-width="3"/>
  <ellipse cx="260" cy="96" rx="194" ry="25" fill="#d8e5e2" stroke="#9db2ad" stroke-width="3"/>
  <ellipse cx="260" cy="100" rx="176" ry="18" fill="#bfd0cc"/>
  <g class="frost">${wrapped.art}</g>
  <path d="M 104 110 L 118 386" stroke="#fff" stroke-opacity=".55" stroke-width="16" stroke-linecap="round"/>
  <rect x="66" y="96" width="388" height="90" fill="url(#cuplight)"/>
</svg>`;
}

/** The whole sheet as the page shows it: the month's part and the design inside the picture's own rectangle. Used by the preview,
 *  which shows the sheet the customer will get and not the design alone (review of 09f046c2, point 1). */
function sheetNode(m, layout, lang, designSvg, wide) {
  const g = MONTH_SHEET[layout] || MONTH_SHEET.under;
  const sheet = el('div', { class: 'sheet' });
  if (wide) sheet.style.width = '100%';
  sheet.style.aspectRatio = `${g.sheet.w}/${g.sheet.h}`;
  // the paper's own proportion, for the stylesheet: the preview's box is the smaller of the room it has and the height it may take
  // times this ratio, so a narrow screen shrinks the sheet whole instead of stretching it or leaving it small in a corner (the design
  // group's point 2 of his review of bdc1276a)
  sheet.style.setProperty('--pv-ar', String(g.sheet.w / g.sheet.h));
  const mon = place(el('div', { class: 'mon' }), g, monthBox(g, m));
  mon.innerHTML = monthLayer(m, layout, lang);
  const dsg = place(el('div', { class: 'dsg' }), g, g.image);
  dsg.innerHTML = designSvg;
  addKids(sheet, mon, dsg);
  return sheet;
}

const el = (tag, props = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') n.className = v;
    else if (k === 'text') n.textContent = v;
    // aria-*, data-* and role are attributes, never JavaScript properties: an object property named 'aria-selected' is not an
    // attribute, so the tab that is open and the button that is off looked exactly like the others (REVIEW item 5)
    else if (k.includes('-') || k === 'role') n.setAttribute(k, String(v));
    else if (k in n) n[k] = v;
    else n.setAttribute(k, String(v));
  }
  addKids(n, ...kids.filter(Boolean));
  return n;
};

const svgEl = (tag, props = {}) => { const n = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [k, v] of Object.entries(props)) n.setAttribute(k, String(v)); return n; };
const icon = (d, cls = '') => { const s = svgEl('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true', class: ('i ' + cls).trim() }); addKids(s, svgEl('path', { d })); return s; };
// the prototype's own icons, path for path and in its own order: the two arrows of undo and redo are drawn for Arabic and mirrored
// in English, the way back the other way round (REVIEW item 3)
export const ICON = {
  back: 'M9 5l7 7-7 7', undo: 'M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3', redo: 'M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3',
  minus: 'M5 12h14', plus: 'M12 5v14M5 12h14', check: 'M5 12l5 5L20 7', warn: 'M12 4l9 16H3zM12 10v4M12 17h.01',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6a3 3 0 0 0 0-6z',
  eyeoff: 'M3 3l18 18M10.6 5.1A10.8 10.8 0 0 1 12 5c6 0 10 7 10 7a17 17 0 0 1-3 3.6M6.5 6.6A16.6 16.6 0 0 0 2 12s4 7 10 7a10.4 10.4 0 0 0 4.5-1M9.9 9.9a3 3 0 0 0 4.2 4.2',
  up: 'M12 4l8 5-8 5-8-5zM4 14l8 5 8-5', down: 'M12 20l8-5-8-5-8 5zM4 10l8-5 8 5', trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  photo: 'M4 6h16v13H4zM4 16l5-5 4 4 3-3 4 4M15.5 9.5h.01', text: 'M5 7V5h14v2M12 5v14M9 19h6', close: 'M6 6l12 12M18 6L6 18',
  copy: 'M8 8h12v12H8zM16 8V4H4v12h4', tpl: 'M4 4h7v9H4zM13 4h7v5h-7zM13 11h7v9h-7zM4 15h7v5H4z',
  bg: 'M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11z', layers: 'M12 3l9 5-9 5-9-5zM3 12.5l9 5 9-5M3 17l9 5 9-5',
  lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3', grip: 'M9 6h.01M9 12h.01M9 18h.01M15 6h.01M15 12h.01M15 18h.01',
};

// the palette's own two gradients (the prototype's), kept here rather than in the sheet: a sheet may only use the system's tokens
const SHADE = 'linear-gradient(to top,#000,transparent),linear-gradient(to right,#fff,var(--hue))';
const HUES = 'linear-gradient(to right,red,#ff0 16.6%,lime 33.3%,cyan 50%,blue 66.6%,#f0f 83.3%,red)';

/** Everything the screen needs, and nothing else: the words, the product's own configuration, the design, and how to save it. */
const round2 = (v) => Math.round(v * 100) / 100;
/** The design on the product's own picture: both are one drawing, so the place is the picture's own whatever the screen is. */
function onPicture(pic, svg) {
  const n = (v) => Math.round(v * 100) / 100, url = String(pic.url).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n(pic.w)} ${n(pic.h)}" role="img"><image href="${url}" width="${n(pic.w)}" height="${n(pic.h)}"/><g class="ds">${svg.replace('<svg ', `<svg x="${n(pic.x * pic.w)}" y="${n(pic.y * pic.h)}" width="${n(pic.bw * pic.w)}" height="${n(pic.bh * pic.h)}" preserveAspectRatio="none" `)}</g></svg>`;
}

export function mount(host, o) {
  const { t, lang, config, design, save, confirmDesign, photoStart, photoDone, photoRemove, photoRestore, uploadFile, cart, leave, openLatest, previewStart, previewDone, review = null, asked = null, sent = null, look = null, build = null } = o;
  // the settings' own rules, and what is on the page for this design alone (closed by the team since) is drawn and not offered
  const rules = config.rules || {}, offered = (l) => (l || []).filter((x) => !x.hid);
  const MIMES = { JPG: 'image/jpeg', PNG: 'image/png', WebP: 'image/webp' }, kinds = (Array.isArray(rules.types) && rules.types.length ? rules.types : Object.keys(MIMES)).filter((k) => MIMES[k]);
  const accept = kinds.map((k) => MIMES[k]).join(',');
  const dir = lang === 'en' ? 'ltr' : 'rtl';
  const areas = config.areas || [];
  let area = areas.find((a) => a.id === design.area) || areas[0];
  // a new design opens on the first template, not on an empty board (the prototype does the same, REVIEW item 8); the words it
  // opens with are the customer's to change, and this first copy is saved like any other change.
  // One sheet per print area (P3): a mug has one, a set of coasters has four pieces, a calendar thirteen pages — each with its own
  // steps of undo, and the list is the customer's order, the first page being the cover.
  const empty = !(design.doc && (Array.isArray(design.doc.objs) || Array.isArray(design.doc.areas) || Array.isArray(design.doc.variants)));
  // The document, read once into the shape the page works in (P3-fix1, points 3/4/5): a list of variants, each with its own choices
  // and its own sheets in its own page order. The old shapes still open — a v1 document is one variant with one sheet, a v2 document
  // is one variant with a sheet per area in the order it was saved.
  const savedVariants = Array.isArray(design.doc?.variants) ? design.doc.variants
    // a design that was never saved starts on the product's own choices (REVIEW-P3-fix1 point 6): white, men's, L — never an
    // empty size on the way to the cart
    : [{ id: 'v1', opts: design.doc?.opts ?? { ...((config.shape && config.shape.opts) || {}) }, order: Array.isArray(design.doc?.areas) ? design.doc.areas.map((x) => String(x.id)) : null,
      areas: Array.isArray(design.doc?.areas) ? design.doc.areas : (design.doc && Array.isArray(design.doc.objs) ? [{ id: String(areas[0]?.id ?? 'a1'), w: design.doc.w, h: design.doc.h, bg: design.doc.bg, objs: design.doc.objs }] : []) }];
  const variants = savedVariants.map((v, i) => ({
    id: String(v.id || 'v' + (i + 1)),
    opts: { ...(v.opts && typeof v.opts === 'object' ? v.opts : {}) },
    order: (Array.isArray(v.order) && v.order.length ? v.order.map(String) : areas.map((a) => String(a.id))).filter((id) => areas.some((a) => String(a.id) === id)),
    sheets: Array.isArray(v.areas) ? v.areas : [],
  }));
  if (!variants.length) variants.push({ id: 'v1', opts: {}, order: areas.map((a) => String(a.id)), sheets: [] });
  const vkey = (vid, aid) => vid + '|' + aid;
  const histories = new Map();
  for (const v of variants) for (const [i, a] of areas.entries()) {
    const sheet = v.sheets.find((x) => String(x.id) === String(a.id));
    let doc;
    if (sheet) doc = { v: 1, w: sheet.w || a.w, h: sheet.h || a.h, bg: sheet.bg || null, objs: (sheet.objs || []).map((o) => ({ ...o })) };
    else if (areas.length === 1 && design.doc && Array.isArray(design.doc.objs)) doc = { ...design.doc };
    else {
      doc = D.newDoc({ area: a });
      // every face and page opens on its own first template (point 12), and the first one on the product's first template
      const first = a.first || (i === 0 ? (config.templates || [])[0]?.id : null);
      const tpl = (config.templates || []).find((t) => t.id === first) || (i === 0 ? (config.templates || [])[0] : null);
      if (empty && tpl) D.applyTemplate(doc, tpl);
    }
    histories.set(vkey(v.id, a.id), new D.History(doc));
  }
  // the customer's own history is one list, not one per face (REVIEW point 20): every step records the face it was taken on, so
  // «تراجع» goes back to that face and takes the step off it. A push that changes nothing is not a step.
  const undoSteps = [];
  let stepAt = 0;
  // every history the page makes is one the customer can undo, including the ones a new variant makes later (review of p3-fix1,
  // point 18: a step taken on a new variant was in no list, so «تراجع» was lit for nothing and then did nothing)
  // a push that is only one piece of a step (the copy to all the faces, a swap of two pages) is not a step of its own: the page
  // counts it and pushes the one step that holds them all (review of 09f046c2, point 2)
  let quiet = 0;
  const recordable = (key, h) => {
    const push = h.push.bind(h);
    h.push = (d) => {
      const made = push(d);
      if (made && !quiet) { undoSteps.length = stepAt; undoSteps.push({ key, variant: key.split('|')[0], area: key.split('|')[1] }); stepAt = undoSteps.length; }
      return made;
    };
    return h;
  };
  for (const [key, h] of histories) recordable(key, h);
  const activeVariant = () => variants.find((v) => v.id === state.variant) || variants[0];
  /** A variant's own name: its choices in the customer's language («أسود · رجالي · L»), and «نسخة 2» only where there is nothing
   *  to name it by (review of p3-fix1, point 12). */
  function variantName(v, i) {
    const parts = [];
    for (const f of fields) {
      const val = v.opts?.[f.key];
      if (val == null || val === '' || val === '1' || val === false) continue;
      const list = f.choicesBy && f.by ? (f.choicesBy[v.opts[f.by]] || []) : (f.choices || []);
      const found = list.find((c) => String(c.value) === String(val));
      parts.push(found ? ((lang === 'en' ? found.en : found.ar) || String(val)) : String(val));
    }
    return parts.join(' · ') || T('variantN', i + 1);
  }
  let hist = histories.get(vkey(variants[0].id, area.id)) || histories.values().next().value;
  // a design that was never saved is version 0 (not 1): the first save has to match the row the server made
  const startVersion = Number.isInteger(design.version) ? design.version : 0;
  const state = { tab: 'tpl', occ: null, sel: null, zoom: 1, step: 'design', version: startVersion, savedAt: 0, conflict: false, saveFailed: false, confirmed: false, lastBg: null, rateLimited: false, snapX: false, snapY: false, gateOpen: design.doc?.gate === true, variant: (typeof design.doc?.active === 'string' && variants.some((v) => v.id === design.doc.active) ? design.doc.active : variants[0].id), order: [], pvAt: 0 };
  state.order = activeVariant().order;
  const photos = { ...(design.photos || {}) }; // asset id → href, for the pictures this design already has
  // the choices this design was made in, kept with the document so the maker reads them beside the file; a product that is not
  // made in choices has none, and one that can be made several times at once also starts its second version from this bar
  // the choices are the product's own rows and show whether or not the design is made several times at once (review of p3-fix1,
  // point 11): `multi` is about variants, not about the colour and the size being on the screen
  const fields = (Array.isArray(config.shape?.fields) ? config.shape.fields : [])
    .filter((f) => f && f.key && ((Array.isArray(f.choices) && f.choices.length) || (f.choicesBy && Object.keys(f.choicesBy).length) || f.check));
  // several variants of one design: the t-shirt and the hoodie, the products whose own row says so (point 11)
  const multi = !!(config.shape && config.shape.multi);
  // the choices are always the open version's (REVIEW-P3-fix1 point 4): read once at the start, a second version changed the first
  // one's colour on the way to the cart. Every read goes through `optsOf()`.
  const optsOf = () => activeVariant().opts;
  /** The price on the page: the product's own row, plus what the open printed sides add and what the chosen options add — the
   *  prototype's `oneOf` (review of p3-fix1, point 14). The store still prices the cart; this is what the customer sees here. */
  function priceNow() {
    const base = Number(config.product && config.product.price) || 0;
    // one price for every variant the customer is buying (review of 09f046c2, point 6): two t-shirts with the back are two shirts
    const one = (opts) => {
      let extra = 0;
      for (const f of fields) {
        if (f.check) { if (String(opts[f.key] ?? '') === '1') extra += Number(f.add) || 0; continue; }
        const list = f.choicesBy && f.by ? (f.choicesBy[opts[f.by]] || []) : (f.choices || []);
        const found = list.find((c) => String(c.value) === String(opts[f.key] ?? ''));
        extra += Number(found && found.price) || 0;
      }
      return base + extra;
    };
    const total = variants.reduce((n, v) => n + one(v.opts || {}), 0);
    return total || null;
  }
  // «أسئلة» (P4): the product is designed by answering, not by drawing. Every area is a page and carries its own question, the
  // answers are kept with the document (opts), and a page is open only when its answer is there — the first page is always open
  const steps = !!(config.shape && config.shape.steps);
  const questions = steps ? areas.filter((a) => a && a.question && a.page).map((a) => ({ area: a, q: a.question, key: a.page })) : [];
  const answerOf = (key) => { const v = optsOf()[key]; return typeof v === 'string' ? v : ''; };
  const openPages = () => questions.filter((one, i) => i === 0 || answerOf(one.key).trim() !== '').map((one) => String(one.area.id));
  /** A question the product must have answered and has not: the preview and the cart wait for it, in the page as the server does. */
  const unanswered = () => questions.some((one) => one.q && one.q.need && answerOf(one.key).trim() === '');
  /** How many photos the product wants before its pages open, and whether they are shut: defined here, above the top bar, because the
   *  preview button asks them and it is drawn before the album's own section is reached (the page showed nothing at all when the
   *  question came before its answer). */
  function gateNeed() { return Number(config.shape && config.shape.gate) || 0; }
  function shutGate() { const need = gateNeed(); return need > 0 && !state.gateOpen; }
  if (steps) { activeVariant().order = openPages(); state.order = activeVariant().order; }
  // a face that opens with a choice is in the design only while the choice says so — at the first draw too (the back of a t-shirt)
  if (areas.some((a) => a.opt)) syncAreas();
  let qi = 0;
  const sizes = {}; // asset id → {w, h} of the photo as this browser shows it: where it sits behind its place, and «small for this size»
  let timer = 0, retry = 0, dead = false, inflight = false, pending = false, dirty = false, drag = null;

  const T = (k, ...a) => { const v = t[k]; return typeof v === 'function' ? v(...a) : v; };
  const fonts = (config.fonts || []).map((f) => ({ id: f.id, family: f.family || f.id, weight: f.weight || 400 }));
  const familyOf = (id) => fonts.find((f) => f.id === id)?.family || id || 'Cairo';
  const photoHint = () => T('photoRule', Math.round(((config.limits && config.limits.maxBytes) || 20 * 1024 * 1024) / (1024 * 1024)), kinds);
  const tplOf = (id) => (config.templates || []).find((x) => x.id === id) || null;
  // the drawing of a template, and the part of it that sits over the photo; a template's own units come with it
  const artOf = (id, over) => { const one = tplOf(id); return one ? (over ? (one.over || '') : (one.art || '')) : ''; };
  const artBox = (id) => { const one = tplOf(id); return one && one.size ? one.size : null; };
  const drawOpts = (prefix) => ({ art: artOf, artBox, photos, sizes, fonts, dir, prefix });
  // «صورة بس»: the place is the product's own, and the hand moves the picture behind it. «اسم بس» has its name and nothing else. Neither
  // is copied, ordered or taken off — the prototype's `lock`
  const onlyPhoto = !!(config.shape && config.shape.name === 'photo'), locked = onlyPhoto || !!(config.shape && config.shape.single);
  // «العميل يقدر»: what the template keeps from the customer. The team building one is held by nothing
  const heldAs = (o) => (build || !o ? null : o.hold || null);
  // a template's own drawing is not carried; the picture the team is putting on one is, until it is saved into it
  const loose = (o) => !!build && !!o && o.k === 'art' && build.carries(o);
  const stays = (o) => !!heldAs(o) || (onlyPhoto && !!o && o.k === 'frame') || (!!build && !!o && o.k === 'art' && !loose(o));
  /** What of a picture is left outside its place, in millimetres: how far it can walk behind it. */
  const roomOf = (o) => { const b = coverBox(o.w, o.h, sizes[o.p], o.zm); return { x: b.w - o.w, y: b.h - o.h }; };
  // the words the customer wrote himself, not the ones a template (or «ضيف كلام») brought
  const brought = new Set([T('emptyText'), ...(config.templates || []).flatMap((x) => (x.objs || []).filter((o) => o.k === 'text').map((o) => (typeof o.t === 'string' ? o.t : (o.t && (o.t[lang] || o.t.ar)) || '')))].map(words));
  const isOwn = (o) => !!words(o.t) && !brought.has(words(o.t));

  // ---------------------------------------------------------------- the shell
  const root = el('div', { class: 'shell' });
  const bar = el('header', { class: 'bar' });
  const ed = el('div', { class: 'ed', role: 'main' });
  const tabs = el('div', { class: 'tabs', role: 'tablist', 'aria-label': T('toolsLabel') });
  const panel = el('section', { class: 'panel', role: 'tabpanel' });
  const stage = el('section', { class: 'stage' });
  const live = el('div', { class: 'live' });
  // the board itself stays in the page's own direction, so «مساحة الأمان» starts at the start of its line (the right in Arabic) and
  // «إيد المج» is named on the two sides it is drawn on; only the drawing inside it is laid out left to right
  // what the product calls itself on the page's buttons (REVIEW point 8): its own two names from its row, never a name written here
  const shortName = () => {
    const it = (config.shape && config.shape.it) || [];
    return it.length ? String((lang === 'en' ? it[1] || it[0] : it[0]) || '') : '';
  };
  // T already calls a word that is a function, so the product's name goes in as its argument, not after it
  const previewLabel = () => { const n = shortName(); return n ? T('previewThing', n) : T('previewItem'); };
  // the hand drawn beside the design is the mug's own: a product whose row does not say so has none (REVIEW point 8)
  const isMug = () => !!(config.shape && config.shape.mug);
  const board = el('div', { class: 'board' });
  const margin = el('div', { class: 'sb' });
  const sideA = el('span', { class: 'side start' });
  const sideB = el('span', { class: 'side end' });
  const holder = el('div', { class: 'm', dir: 'ltr' });
  const selBox = el('div', { class: 'sel', hidden: true });
  // the two thin green lines the prototype draws while a thing is lined up with the middle of the area (REVIEW 7)
  const guideX = el('div', { class: 'guide v', hidden: true });
  const guideY = el('div', { class: 'guide h', hidden: true });
  const tools = el('div', { class: 'tools', role: 'toolbar' });
  // the pieces, faces or pages of the product: one button each, in the customer's own order, and the one being designed is marked
  const strip = el('div', { class: 'areas', role: 'tablist' });
  // the product's own choices (PLAN section 3, «اختيارات المنتج»): a t-shirt is a colour, a cut and a size before it is a drawing,
  // and they are the product's rows — no product's name is written here
  const vars = el('div', { class: 'vars', hidden: true });
  const pluses = el('div', { class: 'pluses' });
  addKids(board, holder, margin, sideA, sideB, selBox, pluses, guideX, guideY);
  // the album's own first screen (PLAN section 3, «الصور الأول»): its pages do not open until the customer has the photos the
  // product asks for — and the number is the product's own row, not a number written into the page
  const gateEl = el('section', { class: 'gate', hidden: true });
  // «أسئلة» (P4): the whole screen for the shape without a board
  const qs = el('section', { class: 'qs', hidden: true });
  // «رتّب الصفحات» (P3-fix1, point 4): the pages in their order, dragged or moved with two arrows, with the order to come back to
  const arrange = el('section', { class: 'arrange', hidden: true, role: 'dialog', 'aria-label': '' });
  addKids(stage, live, gateEl, qs, vars, strip, board, tools, arrange);
  addKids(ed, tabs, panel, stage);
  addKids(root, bar, review === 'edit' && asked ? el('p', { class: 'asked', role: 'note' }, el('b', { text: T('weAsked') + ': ' }), asked) : null, ed);
  setKids(host, root);

  // ---------------------------------------------------------------- the board
  // the design itself on the screen: the element the marks over the board are measured from (the board may sit inside a bigger sheet)
  let designEl = null;
  function drawStage() {
    const doc = hist.doc;
    const layout = config.shape && config.shape.layout;
    const m = Number(area.page);
    const onSheet = (layout === 'under' || layout === 'beside') && Number.isFinite(m);
    if (!onSheet) {
      holder.innerHTML = renderSvg(doc, { w: doc.w, h: doc.h, shape: area.shape || 'rect' }, drawOpts('stage'));
      designEl = holder.firstElementChild;
      if (designEl) {
        // the board is as wide as its own content box allows and as tall as the design's proportions make it: measured on the board's
        // inside, not on its padding, so the design sits in the middle with «إيد المج» on either side of it (REVIEW item 5)
        const room = { w: Math.max(120, holder.clientWidth), h: Math.max(120, holder.clientHeight) };
        const k = Math.min(room.w / doc.w, room.h / doc.h) * state.zoom;
        designEl.style.width = Math.max(80, Math.round(doc.w * k)) + 'px';
        designEl.style.height = Math.max(60, Math.round(doc.h * k)) + 'px';
      }
      drawOverlays();
      return;
    }
    // the month's product is a sheet bigger than the design: the design sits in the picture's own rectangle and the month takes the
    // rest, so the two never share a place on the screen (review of 09f046c2, point 1)
    const g = MONTH_SHEET[layout];
    const room = { w: Math.max(120, holder.clientWidth), h: Math.max(120, holder.clientHeight) };
    const k = Math.min(room.w / g.sheet.w, room.h / g.sheet.h) * state.zoom;
    const sheet = sheetNode(m, layout, lang, renderSvg(doc, { w: doc.w, h: doc.h, shape: area.shape || 'rect' }, drawOpts('stage')), false);
    sheet.style.width = Math.max(80, Math.round(g.sheet.w * k)) + 'px';
    sheet.style.height = Math.max(80, Math.round(g.sheet.h * k)) + 'px';
    designEl = sheet.querySelector('.dsg > svg');
    if (designEl) { designEl.style.width = '100%'; designEl.style.height = '100%'; designEl.style.display = 'block'; }
    setKids(holder, sheet);
    drawOverlays();
  }

  // everything drawn over the board — the safety margin, the two «إيد المج», the «+» on an empty place and the box round what is
  // picked — placed from where the design really is on the screen. It is put back whenever the board is scrolled, so a design shown
  // bigger than its board and its marks travel together (REVIEW item 12)
  function drawOverlays() {
    const box = designEl ? designEl.getBoundingClientRect() : null;
    const frame = board.getBoundingClientRect();
    if (box) {
      const safeMm = safeOf({ w: hist.doc.w, h: hist.doc.h, safe: config.limits && config.limits.safe }); // the product's own margin
      const inset = Math.max(3, Math.round((safeMm / hist.doc.w) * box.width));
      margin.style.left = Math.round(box.left - frame.left + inset) + 'px';
      margin.style.top = Math.round(box.top - frame.top + inset) + 'px';
      margin.style.width = Math.round(box.width - inset * 2) + 'px';
      margin.style.height = Math.round(box.height - inset * 2) + 'px';
    }
    setKids(margin, el('span', { text: T('safety') }));
    sideA.hidden = !isMug();
    sideB.hidden = !isMug();
    sideA.textContent = isMug() ? T('handle') : '';
    sideB.textContent = isMug() ? T('handle') : '';
    drawPluses();
    drawSel();
    // the middle of the design on the screen: the lines that say «you are on the middle» while the hand moves something (REVIEW 7)
    guideX.hidden = !(box && state.snapX);
    guideY.hidden = !(box && state.snapY);
    if (box) {
      guideX.style.left = Math.round(box.left - frame.left + box.width / 2) + 'px';
      guideY.style.top = Math.round(box.top - frame.top + box.height / 2) + 'px';
    }
  }
  holder.addEventListener('scroll', () => { if (!dead) drawOverlays(); }, { passive: true });

  // «+» on every place that has no photo yet: the way to put one there, exactly where the prototype draws it (REVIEW item 4)
  function drawPluses() {
    setKids(pluses, );
    if (state.step !== 'design' || design.locked) return;
    const b = board.getBoundingClientRect();
    for (const o of hist.doc.objs) {
      if (o.k !== 'frame' || o.p || o.off === true) continue;
      const g = holder.querySelector(`[data-obj="${o.id}"]`);
      if (!g) continue;
      const r = g.getBoundingClientRect();
      if (r.width < 24 || r.height < 24) continue;
      const size = Math.round(Math.max(28, Math.min(52, Math.min(r.width, r.height) * 0.5)));
      const add = el('button', { class: 'fplus', type: 'button', 'aria-label': T('addPhoto'), title: T('addPhoto'), 'data-plus': o.id }, icon(ICON.plus));
      add.style.left = Math.round(r.left - b.left + r.width / 2) + 'px';
      add.style.top = Math.round(r.top - b.top + r.height / 2) + 'px';
      add.style.width = size + 'px';
      add.style.height = size + 'px';
      add.onclick = (e) => { e.stopPropagation(); pickFor(o.id); };
      addKids(pluses, add);
    }
  }

  // the «+» opens the photos tab on that place and asks for the picture at once
  function pickFor(id) {
    state.sel = id;
    state.tab = 'photo';
    drawTabs(); drawPanel(); drawSel();
    const input = panel.querySelector('input[type=file]');
    if (input) input.click();
  }

  /** The scale of the board: how many millimetres one screen pixel is. */
  function scaleOf() {
    const r = designEl ? designEl.getBoundingClientRect() : null;
    return r && r.width > 0 ? hist.doc.w / r.width : 1;
  }
  const pointOf = (e) => { const r = designEl.getBoundingClientRect(); return { x: (e.clientX - r.left) * (hist.doc.w / r.width), y: (e.clientY - r.top) * (hist.doc.h / r.height) }; };

  /** Where a thing is on the screen. A picture is bigger than the place that shows it and the browser measures all of it, so a place is
   *  measured by its own numbers. */
  function placeOf(o, g) {
    if (o.k !== 'frame' && o.k !== 'photo') return g.getBoundingClientRect();
    const r = designEl.getBoundingClientRect(), kx = r.width / hist.doc.w, ky = r.height / hist.doc.h, a = (o.a || 0) * Math.PI / 180;
    const c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)), w = (o.w * c + o.h * s) * kx, h = (o.w * s + o.h * c) * ky;
    return new DOMRect(r.left + o.x * kx - w / 2, r.top + o.y * ky - h / 2, w, h);
  }

  function drawSel() {
    const id = state.sel;
    const g = id && holder.querySelector(`[data-obj="${id}"]`);
    const obj = id && hist.doc.objs.find((x) => x.id === id);
    if (!g || !obj || obj.off === true) { selBox.hidden = true; return; }
    // where the element really is on the screen: getBoundingClientRect carries the element's own transform, and the box is placed
    // from the board's own left/top in pixels — no inline-start arithmetic with numbers taken from the left (REVIEW item 2)
    const r = placeOf(obj, g);
    const b = board.getBoundingClientRect();
    selBox.style.left = Math.round(r.left - b.left) + 'px';
    selBox.style.top = Math.round(r.top - b.top) + 'px';
    selBox.style.width = Math.max(12, Math.round(r.width)) + 'px';
    selBox.style.height = Math.max(12, Math.round(r.height)) + 'px';
    // a place that stays where it is has nothing to pull it by, and a picture that is the whole product needs no box round it
    selBox.hidden = onlyPhoto && variantFrames() < 2;
    selBox.dataset.for = id;
    setKids(selBox, ...(stays(obj) ? [] : [...['nw', 'ne', 'sw', 'se'].map((c) => el('i', { class: 'h ' + c, 'data-handle': c })),
      obj.k === 'art' ? null : el('i', { class: 'h rot', 'data-handle': 'rot', 'aria-hidden': 'true' })].filter(Boolean)));
  }

  // picking something on the board opens the tab that changes it — words to «كلام», a picture to «صور» — the way the prototype
  // does, so what is picked and the boxes that change it are on the screen together
  const select = (id, open = true) => {
    state.sel = id;
    const o = id && hist.doc.objs.find((x) => x.id === id);
    const want = !o ? null : o.k === 'text' ? 'text' : build ? o.k : o.k === 'frame' || o.k === 'photo' ? 'photo' : null;
    if (open && want && state.tab !== want) { state.tab = want; drawTabs(); }
    // the toolbar says what can be done with what is picked: «امسح» and «كرّر» stayed faded after a pick because the toolbar was
    // drawn before the pick and never again (REVIEW 3)
    drawSel(); drawTools(); drawPanel();
  };

  // a tap picks the topmost thing under the finger; a drag moves it
  board.addEventListener('pointerdown', (e) => {
    if (state.step !== 'design' || design.locked) return;
    // the «+» on an empty place is a button of its own: it asks for the picture and does not start a drag
    if (e.target.closest && e.target.closest('.fplus')) return;
    const handle = e.target.closest && e.target.closest('[data-handle]');
    if (handle && state.sel) {
      const obj = hist.doc.objs.find((x) => x.id === state.sel);
      if (!obj) return;
      drag = { kind: handle.dataset.handle, id: obj.id, before: D.clone(hist.doc), moved: false, at: pointOf(e), start: { w: obj.w, h: obj.h, z: obj.z, a: obj.a || 0, x: obj.x, y: obj.y } };
      hist.end();
      e.preventDefault();
      return;
    }
    const p = pointOf(e);
    // what is really under the finger: the element itself and its way up to the group that carries the object's name, so a
    // letter inside a line, a picture inside a frame and a shape's own path all pick their own element
    const under = document.elementFromPoint(e.clientX, e.clientY);
    const near = under && under.closest ? under.closest('[data-obj]') : null;
    const objs = hist.doc.objs, of = (id) => objs.find((x) => x.id === id);
    // the template's own drawing is not something the customer picks on the board: in the prototype it is reached from «الطبقات»
    // alone, and a tap on a balloon dragged the whole drawing with it (REVIEW item 9). Words the team fixed are part of that drawing
    const drawn = (o) => !o || (o.k === 'art' && !loose(o)) || heldAs(o) === 'all';
    let hit = near ? near.getAttribute('data-obj') : null;
    if (hit && drawn(of(hit))) hit = null;
    if (!hit) {
      // the middle of a line of words is mostly the space between letters, and a shape's middle is its own empty inside: when
      // nothing named is under the finger, the topmost element whose own box holds the point is the one that was touched
      for (const g of [...holder.querySelectorAll('[data-obj]')].reverse()) {
        const id = g.getAttribute('data-obj');
        if (drawn(of(id))) continue;
        const r = placeOf(of(id), g);
        if (e.clientX >= r.left - 2 && e.clientX <= r.right + 2 && e.clientY >= r.top - 2 && e.clientY <= r.bottom + 2) { hit = id; break; }
      }
    }
    if (!hit) {
      select(null);
      // a design shown bigger than its board is moved by dragging the empty space round it: at 180 % on a phone the rest of it was
      // out of reach, with no way to scroll to it (REVIEW item 12)
      if (state.zoom > 1) { drag = { kind: 'pan', x: e.clientX, y: e.clientY, left: holder.scrollLeft, top: holder.scrollTop, moved: false }; e.preventDefault(); }
      return;
    }
    const obj = of(hit);
    if (!obj) return;
    select(hit);
    // what stays in its place is picked and not carried: on «صورة بس» the hand carries the picture behind it
    if (stays(obj)) {
      if (onlyPhoto && obj.p) { drag = { kind: 'slide', id: hit, moved: false, x: e.clientX, y: e.clientY, px: obj.px ?? 0.5, py: obj.py ?? 0.5 }; hist.end(); }
      e.preventDefault();
      return;
    }
    // free is where the hand has taken it with nothing taken off it: every step of the move adds to it from the pick, and the
    // catching is decided from it (REVIEW try8 item 1)
    drag = { kind: 'move', id: hit, before: D.clone(hist.doc), moved: false, at: p, last: { x: e.clientX, y: e.clientY }, start: { x: obj.x, y: obj.y }, free: { x: obj.x, y: obj.y } };
    hist.end();
    e.preventDefault();
  });
  addEventListener('pointermove', (e) => {
    if (!drag) return;
    // the board under a bigger design: the hand moves the design, the design stays where it was drawn
    if (drag.kind === 'pan') { holder.scrollLeft = drag.left - (e.clientX - drag.x); holder.scrollTop = drag.top - (e.clientY - drag.y); return; }
    const p = pointOf(e);
    const doc = D.clone(hist.doc);
    const obj = doc.objs.find((x) => x.id === drag.id);
    if (!obj) return;
    if (drag.kind === 'slide') {
      const r = designEl.getBoundingClientRect(), room = roomOf(obj), by = (d, side, now) => (side > 0.2 ? now - d / side : now);
      const dx = (e.clientX - drag.x) * (doc.w / r.width), dy = (e.clientY - drag.y) * (doc.h / r.height);
      if (!drag.moved && Math.abs(dx) < 0.2 && Math.abs(dy) < 0.2) return;
      drag.moved = true;
      D.setPhotoView(doc, drag.id, { px: by(dx, room.x, drag.px), py: by(dy, room.y, drag.py) });
      hist.edit(doc); drawStage();
      return;
    }
    if (drag.kind === 'move') {
      // the hand's own movement, step by step: a redraw under the finger never moves the ruler the move is measured with
      const r = designEl.getBoundingClientRect();
      const kx = r.width > 0 ? hist.doc.w / r.width : 0, ky = r.height > 0 ? hist.doc.h / r.height : 0;
      const dx = (e.clientX - drag.last.x) * kx, dy = (e.clientY - drag.last.y) * ky;
      drag.last = { x: e.clientX, y: e.clientY };
      if (!drag.moved && Math.abs(dx) < 0.2 && Math.abs(dy) < 0.2) return;
      if (Math.abs(dx) >= 0.01 || Math.abs(dy) >= 0.01) drag.moved = true;
      // the free place takes every step of the hand, and the catching is decided from it: measured from where the thing already
      // sits, every step under 7 px put it back on the middle again, so a whole 60 px drag in steps of 1, 2 or 4 px moved it 0
      // (REVIEW try8 item 1)
      drag.free.x += dx; drag.free.y += dy;
      // 7 px of the screen from the middle of the width or the height, the way the prototype lines a thing up: inside that the
      // element sits on the middle exactly, and a thin green line says which middle it caught (REVIEW 7)
      let nx = drag.free.x, ny = drag.free.y;
      state.snapX = Math.abs(nx - doc.w / 2) < 7 * kx; if (state.snapX) nx = doc.w / 2;
      state.snapY = Math.abs(ny - doc.h / 2) < 7 * ky; if (state.snapY) ny = doc.h / 2;
      D.moveObj(doc, drag.id, nx, ny);
    } else if (drag.kind === 'rot') {
      drag.moved = true;
      const a = Math.atan2(p.y - obj.y, p.x - obj.x) * 180 / Math.PI + 90;
      D.rotateObj(doc, drag.id, e.shiftKey ? Math.round(a / 15) * 15 : a);
    } else {
      drag.moved = true;
      const w = Math.abs(p.x - obj.x) * 2, h = Math.abs(p.y - obj.y) * 2;
      if (obj.k === 'text') D.resizeObj(doc, drag.id, h, h);
      else D.resizeObj(doc, drag.id, w, h, loose(obj));
    }
    hist.edit(doc);
    drawStage();
  });
  const endDrag = () => {
    if (!drag) return;
    const moved = drag.moved;
    drag = null;
    // the lines of the middle go with the hand, whether or not the thing was moved at all
    state.snapX = state.snapY = false;
    drawOverlays();
    hist.end();
    if (!moved) return;
    commit(true);
  };
  addEventListener('pointerup', endDrag);
  addEventListener('pointercancel', endDrag);

  // ---------------------------------------------------------------- the header
  function drawBar() {
    const back = el('a', { class: 'ib', href: 'https://ibtekr.club/', 'aria-label': T('back'), title: T('back') }, icon(ICON.back, 'flip'));
    const home = el('a', { class: 'home', href: 'https://ibtekr.club/', 'aria-label': 'ابتكر' });
    addKids(home, el('img', { src: 'img/logo.svg', width: 132, height: 22, alt: '' }));
    const now = state.step === 'preview' ? 1 : 0;
    const steps = el('ol', { class: 'steps' }, ...[0, 1, 2].map((i) => el('li', { text: T('steps')[i], ...(i === now ? { 'aria-current': 'step' } : {}) })));
    // «اتحفظ» stands there with its tick from the moment the page opens: a new design opens on a template and is saved at once, and
    // a line that only appears after the first save looks like the design was never kept (REVIEW item 7)
    const status = build || state.conflict ? null
      : state.saveFailed ? el('button', { class: 'saved bad', type: 'button', title: T('saveRetry'), onclick: () => { state.saveFailed = false; state.rateLimited = false; dirty = true; flush(); } }, icon(ICON.warn), el('span', { text: state.rateLimited ? T('busyNow') : T('saveFailed') }))
        : inflight ? el('span', { class: 'saved' }, icon(ICON.check), el('span', { text: T('saving') }))
          : el('span', { class: 'saved' }, icon(ICON.check), el('span', { text: T('saved') }));
    // «عاين» does not open before the album's pages and before the answers the product asks for: the album at nought of twenty photos
    // and the book with no words were reaching «أضف للسلة» (P5, the design group's point 3)
    const ready = !gateShut() && !unanswered();
    const next = state.step === 'design' && !design.locked && ready ? el('button', { class: 'btn gold', type: 'button', text: build ? build.names.preview : previewLabel(), onclick: () => { state.step = 'preview'; if (look) look(); drawAll(); } }) : null;
    setKids(bar, back, home, el('span', { class: 'sp' }), steps, el('span', { class: 'sp' }), status, next || el('span'));
  }

  // ---------------------------------------------------------------- the toolbar
  // a tool that cannot be used now is faded and does nothing, the way the prototype fades it (REVIEW item 3)
  const ibtn = (name, ic, on, disabled) => {
    const b = el('button', { class: 'ib', type: 'button', 'aria-label': T(name), title: T(name), ...(disabled ? { disabled: true, 'aria-disabled': 'true' } : {}) }, icon(ic, name === 'undo' || name === 'redo' ? 'mir' : ''));
    if (!disabled) b.onclick = on;
    return b;
  };
  // one way back and one way forward, for the toolbar and for the keyboard
  function undo() {
    // one history for the whole design: the last step comes off the face it was taken on, and the page goes there so the
    // customer sees what changed (REVIEW point 20)
    const last = undoSteps[stepAt - 1];
    if (last && last.multi) {
      // a copy left its own step on every face it reached: taking it back is stepping that face back, so the step before it is
      // still there for the next press (review of 09f046c2, point 2 — «تراجع» pressed three times did nothing twice)
      for (const { h, before, after } of last.multi) {
        // a copy pushed its own step on every face it reached; a swap traded the steps that were already there, so only the copy
        // steps back and the swap is put back as it was
        if (last.kind === 'copy' && after && JSON.stringify(h.doc) === JSON.stringify(after) && h.canUndo) h.undo();
        else h.replace(before);
      }
      stepAt = Math.max(0, stepAt - 1); state.sel = null; drawAll(); revivePhotos().then(() => commit(false)); return;
    }
    if (last && last.key !== vkey(state.variant, area.id)) goStep(last);
    if (!hist.canUndo) return; hist.undo(); stepAt = Math.max(0, stepAt - 1); hist.end(); state.sel = null; drawAll(); revivePhotos().then(() => commit(false));
  }
  function redo() {
    const multi = undoSteps[stepAt];
    if (multi && multi.multi) {
      for (const { h, before, after } of multi.multi) {
        if (multi.kind === 'copy' && before && JSON.stringify(h.doc) === JSON.stringify(before) && h.canRedo) h.redo();
        else h.replace(after);
      }
      stepAt = Math.min(undoSteps.length, stepAt + 1); state.sel = null; drawAll(); revivePhotos().then(() => commit(false)); return;
    }
    const next = undoSteps[stepAt];
    if (next && next.key !== vkey(state.variant, area.id)) goStep(next);
    if (!hist.canRedo) return; hist.redo(); stepAt = Math.min(undoSteps.length, stepAt + 1); hist.end(); state.sel = null; drawAll(); revivePhotos().then(() => commit(false));
  }
  /** One press that reaches several faces is one step of «تراجع»: `made` is each face's own history with what it becomes. */
  function together(made) {
    const multi = [];
    quiet++;
    try { for (const { h, doc } of made) { const before = h.doc; h.end(); if (h.push(doc)) multi.push({ h, before, after: h.doc }); } } finally { quiet--; }
    if (!multi.length) return 0;
    undoSteps.length = stepAt;
    undoSteps.push({ key: vkey(state.variant, area.id), variant: state.variant, area: String(area.id), multi, kind: 'copy' });
    stepAt = undoSteps.length;
    return multi.length;
  }

  function drawTools() {
    const out = el('span', { class: 'num', text: Math.round(state.zoom * 100) + '%' });
    const has = Boolean(state.sel);
    // the prototype's own rule: «لقدّام» has nowhere to go on the top layer and «لورا» on the bottom one, «−» stops at 100 %,
    // and a template's drawing is not duplicated from the toolbar (REVIEW 3)
    // one copy of the document for the three answers: `hist.doc` parses the stack on every read, so an element found in one copy is
    // in no other and «لقدّام»/«لورا» were never at their end
    const doc = hist.doc;
    const picked = has ? doc.objs.find((x) => x.id === state.sel) : null;
    const at = picked ? doc.objs.indexOf(picked) : -1;
    const top = at === doc.objs.length - 1, bottom = at === 0, art = Boolean(picked && picked.k === 'art');
    setKids(tools, 
      ibtn('undo', ICON.undo, undo, stepAt === 0),
      ibtn('redo', ICON.redo, redo, stepAt >= undoSteps.length),
      el('i', { class: 'sep' }),
      ibtn('zoomOut', ICON.minus, () => { state.zoom = Math.max(1, Math.round((state.zoom - 0.2) * 10) / 10); drawStage(); drawTools(); }, state.zoom <= 1),
      out,
      ibtn('zoomIn', ICON.plus, () => { state.zoom = Math.min(3, Math.round((state.zoom + 0.2) * 10) / 10); drawStage(); drawTools(); }),
      ...(locked ? [] : [el('i', { class: 'sep' }),
      ibtn('duplicate', ICON.copy, () => { const d = D.clone(hist.doc); const copy = D.duplicateObj(d, state.sel); if (!copy) return; state.sel = copy.id; hist.push(d); commit(); }, !has || art),
      ibtn('forward', ICON.up, () => { const d = D.clone(hist.doc); D.raise(d, state.sel, 1); hist.push(d); commit(); }, !has || top),
      ibtn('backward', ICON.down, () => { const d = D.clone(hist.doc); D.raise(d, state.sel, -1); hist.push(d); commit(); }, !has || bottom),
      ibtn('remove', ICON.trash, () => removeSelected(), !has)]),
    );
  }

  // ---------------------------------------------------------------- the tabs
  // the tabs this product has (PLAN section 3): a board that is engraved has no photos and no background, a puzzle has nothing but
  // photos — and it is the product's own row that says so, never its name. «الطبقات» is every product's.
  const allowedTabs = new Set((config.shape && config.shape.tools) || ['tpl', 'photo', 'text', 'bg']);
  // «الطبقات» orders words and pictures over each other: a product that is one photo and nothing else (the jigsaw, the teddy, the
  // memory game) has nothing to order, so it has no layers tab (REVIEW point 18)
  const hasLayers = allowedTabs.has('layers') || allowedTabs.has('text') || allowedTabs.has('tpl') || allowedTabs.has('bg');
  // a product whose row says `copy` takes the same design on every piece, so the row of faces offers «انسخه على الباقي»
  const copyAll = !!(config.shape && config.shape.copy) && areas.length > 1;
  const TAB_KEYS = build ? build.tabs : ['item', 'tpl', 'photo', 'text', 'bg', 'layers'].filter((k) => (k === 'layers' ? hasLayers : allowedTabs.has(k)));
  if (!TAB_KEYS.includes(state.tab)) state.tab = TAB_KEYS[0];
  const TAB_ICON = { item: ICON.tpl, tpl: ICON.tpl, photo: ICON.photo, text: ICON.text, bg: ICON.bg, layers: ICON.layers, art: ICON.photo, frame: ICON.tpl };
  const tabName = (k) => (build && build.names[k]) || T('tabs')[k];
  function drawTabs() {
    setKids(tabs, ...TAB_KEYS.map((k) => {
      const b = el('button', { type: 'button', role: 'tab', 'aria-selected': String(state.tab === k), 'data-tab': k, title: tabName(k) }, icon(TAB_ICON[k]), el('span', { text: tabName(k) }));
      b.onclick = () => { state.tab = k; drawTabs(); drawPanel(); };
      return b;
    }));
  }

  // ---------------------------------------------------------------- the panels, tab by tab
  function panelTemplates(body) {
    const tpls = offered(config.templates);
    const chips = el('div', { class: 'chips' });
    const all = el('button', { class: 'chip', type: 'button', text: T('allOccasions'), 'aria-pressed': String(!state.occ) });
    all.onclick = () => { state.occ = null; drawPanel(); };
    addKids(chips, all);
    // an occasion that has no template for this product has nothing behind it, so it is not offered at all (REVIEW item 8)
    for (const x of (config.occasions || []).filter((o) => tpls.some((t) => (t.occ || []).includes(o.id)))) {
      const b = el('button', { class: 'chip', type: 'button', text: x[lang] || x.id, 'aria-pressed': String(state.occ === x.id) });
      b.onclick = () => { state.occ = state.occ === x.id ? null : x.id; drawPanel(); };
      addKids(chips, b);
    }
    // «من الأول» is the last one, as it is in the prototype: a board with nothing on it
    const scratch = el('button', { class: 'chip', type: 'button', text: T('fromScratch'), 'aria-pressed': String(state.occ === 'blank') });
    scratch.onclick = () => { state.occ = 'blank'; drawPanel(); };
    addKids(chips, scratch);
    addKids(body, chips);
    const grid = el('div', { class: 'tps' });
    if (state.occ === 'blank') {
      const b = el('button', { class: 'tp', type: 'button', 'aria-label': T('emptyBoard'), title: T('emptyBoard'), 'aria-pressed': String(!hist.doc.objs.length) });
      const thumb = el('span', { class: 'th' });
      thumb.innerHTML = renderSvg(D.newDoc({ area }), { w: area.w, h: area.h, shape: area.shape || 'rect' }, drawOpts('tpl-blank'));
      addKids(b, thumb.firstElementChild, el('span', { text: T('emptyBoard') }));
      b.onclick = () => { const d = D.newDoc({ area }); hist.end(); hist.push(d); state.sel = null; commit(); };
      addKids(grid, b);
      addKids(body, grid);
      return;
    }
    const list = tpls.filter((x) => !state.occ || (x.occ || []).includes(state.occ));
    for (const tpl of list) {
      const on = hist.doc.objs.some((x) => x.k === 'art' && x.tpl === tpl.id && x.over !== true);
      const name = tpl[lang] || tpl.id;
      const b = el('button', { class: 'tp', type: 'button', 'aria-label': name, title: name, 'aria-pressed': String(on) });
      const thumb = el('span', { class: 'th' });
      // each one is shown with the customer's own photos and words in it, which is what a press on it gives (the prototype's `carry`)
      const one = D.clone(hist.doc);
      D.applyTemplate(one, tpl, isOwn);
      thumb.innerHTML = renderSvg(one, { w: area.w, h: area.h, shape: area.shape || 'rect' }, drawOpts('tpl-' + tpl.id));
      addKids(b, thumb.firstElementChild, el('span', { text: name }));
      b.onclick = () => {
        const d = D.clone(hist.doc), had = d.objs.filter((o) => o.p).length;
        D.applyTemplate(d, tpl, isOwn); hist.end(); hist.push(d); state.sel = null; commit();
        if (d.objs.filter((o) => o.p).length < had) photoSay(T('photosLeft'));
      };
      addKids(grid, b);
    }
    addKids(body, list.length ? grid : el('p', { class: 's', text: T('noTemplates') }));
  }

  /** Pictures onto the empty places, page by page in the order the pages are in — the prototype's own `spread`. A page that is full is left
   *  as the customer arranged it, and the whole of it is one step of «تراجع». Returns how many found a place. */
  function spreadPhotos(ids) {
    const list = [...ids], made = [];
    for (const id of state.order) {
      const h = histories.get(vkey(state.variant, String(id)));
      if (!h || !list.length) continue;
      const doc = h.doc, was = list.length;
      for (const o of doc.objs.filter((x) => x.k === 'frame' && !x.p && x.off !== true)) if (list.length) D.setPhoto(doc, o.id, list.shift());
      // a page of the album whose template has no place of its own still takes one: its pages are for the pictures
      if (gateNeed() && list.length && !doc.objs.some((o) => o.k === 'frame')) D.placePhoto(doc, list[0], { size: sizes[list[0]] }) && list.shift();
      if (list.length < was) made.push({ h, doc });
    }
    together(made);
    return ids.length - list.length;
  }
  /** The photos that are not on this variant yet: «رتّب الألبوم» lays these out, and never the same picture twice. */
  function waiting() {
    const on = new Set(state.order.flatMap((id) => (histories.get(vkey(state.variant, String(id)))?.doc.objs || []).map((o) => o.p)));
    return [...livePhotos].filter((id) => !on.has(id));
  }
  const spreadAlbum = () => { const ids = waiting(), n = spreadPhotos(ids); state.sel = null; drawAll(); commit(); if (ids.length > n) photoSay(T('framesFull')); };

  function panelPhotos(body) {
    const sel = hist.doc.objs.find((x) => x.id === state.sel && (x.k === 'frame' || x.k === 'photo'));
    // a product whose sheets have more than one place for a picture: «ارفع صورك كلها مرة واحدة», the prototype's own button. With one of
    // them picked, the button is that place's
    const many = variantFrames() > 1 && !(sel && sel.p);
    // several pictures in one go (review of p3-fix1, point 10): the memory game and the album are made of twelve and forty
    const input = el('input', { type: 'file', accept, multiple: true, hidden: true });
    const up = el('button', { class: 'btn green' + (many ? ' big' : ''), type: 'button', ...(state.uploading ? { 'aria-disabled': 'true' } : {}) }, icon(ICON.photo), el('span', { text: state.uploading ? T('uploading') : many ? T('uploadAll') : sel && sel.p ? T('replacePhoto') : T('upload') }));
    up.onclick = () => { if (!state.uploading) input.click(); };
    input.onchange = () => { const files = [...(input.files || [])]; input.value = ''; addPhotos(files, { into: sel ? sel.id : null, spread: many }); };
    // a picture picked on the board brings its own tools: zoom, the two moves, the frame's shape, and the button that swaps it
    // (REVIEW item 11) — the prototype's own set, in its own order
    if (sel) addKids(body, photoTools(sel));
    addKids(body, el('div', { class: 'drop' }, up, input, el('small', { text: many ? T('uploadAllNote') : photoHint() })));
    // a photo the customer deleted leaves «صوري» at once: it is out of the design, so it is not one of the pictures they may put
    // back, and a photo put on the design after that was one the server had already thrown away (REVIEW item 2)
    const mine = Object.keys(photos).filter((id) => livePhotos.has(id));
    if (!mine.length) { addKids(body, el('p', { class: 's', text: T('noPhotos') }), photoSaid()); return; }
    const grid = el('div', { class: 'pics' });
    for (const id of mine) {
      const small = isSmall(id);
      const one = el('span', { class: 'pi' });
      const pick = el('button', { type: 'button', class: small ? 'bad' : '', 'aria-label': T('photoLayer'), title: T('addPhoto') });
      pick.style.backgroundImage = `url("${photos[id]}")`;
      pick.onclick = () => placePhoto(id);
      const x = el('button', { type: 'button', class: 'x', 'aria-label': T('deletePhoto'), title: T('deletePhoto') }, icon(ICON.close));
      x.onclick = (e) => { e.stopPropagation(); deletePhoto(id); };
      addKids(one, pick, x);
      addKids(grid, one);
    }
    // several pages or cards: one button lays every picture the customer uploaded onto the pages, in their order
    const spread = state.order.length > 1 && mine.length > 1 ? el('button', { class: 'btn line wide', type: 'button', text: T('spreadAlbum'), onclick: spreadAlbum }) : null;
    if (spread) addKids(body, spread);
    addKids(body, el('div', { class: 'f' }, el('span', { text: T('photos') }), grid), smallNote(mine), photoSaid());
  }

  /** How many places for a picture this variant's sheets have, from the product's own templates (review of p3-fix1, point 10). */
  function variantFrames() {
    let n = 0;
    for (const a of areas) {
      const h = histories.get(vkey(state.variant, String(a.id)));
      if (h) n += h.doc.objs.filter((o) => o.k === 'frame' || o.k === 'photo').length;
    }
    return n;
  }

  const isSmall = (id) => !!sizes[id] && Math.min(sizes[id].w, sizes[id].h) < 700;
  const smallNote = (ids) => { const bad = ids.filter(isSmall); return bad.length ? el('p', { class: 's warn', text: T('photoBad') }) : el('span'); };

  // the tools of the picture that is picked, word for word from the prototype: «قرّب الصورة»، «حرّكها يمين وشمال»، «حرّكها فوق
  // وتحت»، «شكل الإطار» بأربع أشكال، و«بدّل الصورة» في زر الرفع تحتهم (REVIEW item 11)
  function photoTools(sel) {
    const box = el('div', { class: 'f' });
    const live = (patch) => { const d = D.clone(hist.doc); D.setPhotoView(d, sel.id, patch); hist.edit(d); drawStage(); };
    const done = () => { hist.end(); commit({ rebuild: false }); };
    const slider = (label, min, max, value, set) => {
      const inp = el('input', { type: 'range', min, max, step: '0.01', value: String(value), 'aria-label': label, dir: 'ltr' });
      inp.oninput = () => set(Number(inp.value));
      inp.onchange = done;
      addKids(box, el('label', { class: 'f range' }, el('span', { text: label }), inp));
      return inp;
    };
    if (sel.p) {
      if (onlyPhoto) addKids(box, el('p', { class: 's', text: T('dragPhoto') }));
      slider(T('zoomPhoto'), 1, 3, Number(sel.zm ?? 1), (v) => { live({ zm: v }); free(); });
      // the picture goes the way the slider goes, so what it shows is the other side of the number the document keeps; a side with
      // nothing left outside the place has nowhere to go
      const x = slider(T('moveX'), 0, 1, 1 - Number(sel.px ?? 0.5), (v) => live({ px: 1 - v })), y = slider(T('moveY'), 0, 1, 1 - Number(sel.py ?? 0.5), (v) => live({ py: 1 - v }));
      const free = () => { const o = hist.doc.objs.find((q) => q.id === sel.id), room = o ? roomOf(o) : { x: 0, y: 0 }; x.disabled = room.x <= 0.2; y.disabled = room.y <= 0.2; };
      free();
    }
    if (sel.k === 'frame' && !stays(sel)) addKids(box, el('div', { class: 'f' }, el('span', { text: T('frameShape') }), shapeRow((k) => { const d = D.clone(hist.doc); D.setFrameShape(d, sel.id, k); hist.end(); hist.push(d); commit(); }, sel.sh || 'rect')));
    return box;
  }
  const shapeRow = (press, on = null) => el('div', { class: 'seg wide' }, ...D.SHAPES.map((k) => {
    const b = el('button', { type: 'button', 'aria-label': T(k), title: T(k), [on ? 'data-shape' : 'data-place']: k, ...(on ? { 'aria-pressed': String(on === k) } : {}) }, shapeIcon(k));
    b.onclick = () => press(k);
    return b;
  }));

  // the four shapes of a frame, drawn from the same path the design itself is drawn with
  function shapeIcon(k) {
    const s = svgEl('svg', { viewBox: '-1 -1 32 32', 'aria-hidden': 'true', class: 'sh' });
    addKids(s, svgEl('path', { d: shapePath(k, 30, 30) }));
    return s;
  }

  /** «المنتج» (P3-fix1, point 10): the choices the product is made in, in their own tab and not over the board — the colours, who it is
   *  for, the sizes that follow, and the printed sides with their price. The rows are the product's own; no product's name is here. */
  /** The product's own choices, as rows: the colours with their square, the sizes that follow, and the printed sides with their
   *  price. Used by the «المنتج» tab, and by the products that have no such tab under their text field (review of 09f046c2,
   *  second review, point 5: the pillow, the chain, the bracelet and the backpack had a colour nothing showed). */
  function choiceRows(body) {
    for (const f of fields) {
      const label = el('h3', { text: (lang === 'en' ? f.en : f.ar) || f.key });
      const chosen = optsOf()[f.key];
      const list = f.choicesBy && f.by ? (f.choicesBy[optsOf()[f.by]] || []) : (f.choices || []);
      const seg = el('div', { class: 'seg wide', role: 'group', 'aria-label': (lang === 'en' ? f.en : f.ar) || f.key },
        ...list.map((c) => {
          const hex = /^#[0-9a-f]{6}$/i.test(String(c.value)) ? String(c.value) : null;
          const choiceLabel = (lang === 'en' ? c.en : c.ar) || String(c.value);
          const b = el('button', { type: 'button', 'data-opt': f.key, 'data-value': String(c.value), 'aria-pressed': String(chosen === String(c.value)), title: (lang === 'en' ? c.en : c.ar) || String(c.value) },
            hex ? el('i', { class: 'sw', style: 'background:' + hex }) : null,
            // a size is a number with its own direction: «30×40» is not read the other way round in Arabic
            el('span', { text: choiceLabel, ...(/^\d+\s*[×x]\s*\d+$/.test(choiceLabel) ? { dir: 'ltr' } : {}) }),
            c.price ? el('small', { class: 'num', text: ' +' + c.price }) : null);
          b.onclick = () => {
            optsOf()[f.key] = String(c.value);
            // a choice another row follows (the sizes after «لمين؟»): the old value is kept only while the new list has it, and
            // otherwise the row starts on its first value — a size the customer can no longer pick is never left saved
            for (const other of fields) if (other.by === f.key) {
              const list2 = other.choicesBy?.[String(c.value)] || [];
              // the prototype's own line (setOpt): a value the new list does not offer becomes its third entry, or its last one
              // when the list is shorter — it is never left out and never removed
              if (list2.length && !list2.some((x) => String(x.value) === String(optsOf()[other.key] ?? ''))) {
                optsOf()[other.key] = String(list2[Math.min(2, list2.length - 1)].value);
              }
            }
            // the board the choice opens is the board on the screen (review of 09f046c2, point 3): picking «عرضي» shows the landscape
            // canvas at once, not a row of three
            const from = area, old = hist.doc;
            syncAreas();
            if (!state.order.map(String).includes(String(area.id))) {
              if (state.order.length === 1) refit(old, from, areas.find((a) => String(a.id) === String(state.order[0])));
              goArea(state.order[0]);
            }
            drawPanel(); drawVariants(); commit();
          };
          return b;
        }));
      // the printed sides: a tick that adds the back face to this design
      if (f.check) {
        const box = el('input', { type: 'checkbox', checked: optsOf()[f.key] === '1' });
        box.onchange = () => { optsOf()[f.key] = box.checked ? '1' : ''; syncAreas(); drawPanel(); drawVariants(); commit(); };
        // the printed side's own price, from the product's row (review of p3-fix1, point 14): «الضهر كمان · + 90 جنيه»
        addKids(body, el('div', { class: 'f' }, label, el('label', { class: 'check' }, box, el('span', { text: (lang === 'en' ? f.check.en : f.check.ar) || '' }),
          Number(f.add) ? el('b', { class: 'num', text: '+ ' + T('price', Number(f.add)) }) : null)));
        continue;
      }
      addKids(body, el('div', { class: 'f' }, label, seg));
    }
  }

  function panelItem(body) {
    if (!fields.length) { addKids(body, el('p', { class: 's', text: T('noChoices') })); return; }
    choiceRows(body);
  }

  function panelText(body) {
    const doc = hist.doc;
    const sel = doc.objs.find((x) => x.id === state.sel && x.k === 'text');
    // «اسم بس» (P4): one field, and the product's own letter count — the name starts on the place the admin set and the customer
    // only types it and moves it inside the print area
    const single = !!(config.shape && config.shape.single);
    // a product designed by its name has no «المنتج» tab: its colour and its thread are under the name, as the prototype has them
    const withChoices = !TAB_KEYS.includes('item') && fields.length > 0;
    const chars = Number(config.shape && config.shape.letters) || D.MAX_LINE_CHARS;
    const add = single && doc.objs.some((x) => x.k === 'text') ? null : el('button', { class: 'btn green', type: 'button' }, icon(ICON.plus), el('span', { text: T('addText') }));
    if (add) add.onclick = () => {
      const d = D.clone(hist.doc);
      const def = (config.fonts || []).find((f) => f.def) || (config.fonts || [])[0] || { id: 'cairo' };
      const one = D.addText(d, { font: def.id, text: T('emptyText'), colour: (config.shape && (config.shape.ink || (single && config.shape.threads?.[0]))) || undefined });
      if (one) {
        state.sel = one.id;
        // «اسم بس»: the place the settings gave the name, in hundredths of the print area
        const nb = single && config.shape.nameBox;
        if (nb) { one.x = round2(d.w * (nb[0] + nb[2] / 2) / 100); one.y = round2(d.h * (nb[1] + nb[3] / 2) / 100); one.mw = round2(d.w * nb[2] / 100); one.z = round2(Math.max(2, d.h * nb[3] / 100 * 0.74)); }
      }
      hist.end(); hist.push(d); commit();
    };
    if (!sel) {
      // the words tab opens on the words that are on the design, the way the prototype does: a list of them, and «ضيف كلام»
      const list = doc.objs.filter((x) => x.k === 'text' && x.off !== true && heldAs(x) !== 'all');
      addKids(body, el('h3', { text: T('wordsOnDesign') }));
      if (list.length) {
        addKids(body, el('div', { class: 'words' }, ...list.map((x) => {
          const b = el('button', { class: 'btn line', type: 'button' }, el('span', { class: 'cut', text: x.t.replace(/\n/g, ' ') || '—' }));
          b.onclick = () => select(x.id);
          return b;
        })));
      } else addKids(body, el('p', { class: 's', text: T('noWords') }));
      if (add) addKids(body, add);
      if (withChoices) { addKids(body, el('h3', { text: T('choices') })); choiceRows(body); }
      // the thread the name is sewn in: the product's own list (or the page's eight), under the name, as the prototype has it
      const threads = (config.shape && config.shape.threads) || [];
      if (threads.length && single) addKids(body, el('div', { class: 'f' }, el('span', { text: T('thread') }),
        el('div', { class: 'seg wide' }, ...threads.map((hex) => {
          const on = String(hist.doc.objs.find((x) => x.k === 'text')?.c || '') === String(hex);
          const b = el('button', { type: 'button', 'data-thread': hex, 'aria-pressed': String(on), 'aria-label': hex, title: hex }, el('i', { class: 'sw', style: 'background:' + hex }));
          b.onclick = () => {
            const d = D.clone(hist.doc);
            const one = d.objs.find((x) => x.k === 'text');
            if (!one) return;
            one.c = String(hex);
            hist.end(); hist.push(d); commit();
          };
          return b;
        }))));
      return;
    }
    const longest = (s) => Math.max(...String(s).split('\n').map((l) => l.length));
    const ta = el('textarea', { rows: 2, 'aria-label': T('yourWords'), dir: 'auto', value: sel.t });
    // «الحروف في السطر 15/60», as the prototype counts it (REVIEW item 14)
    const count = el('small', { class: 'cnt' }, el('span', { text: T('lettersInLine') + ' ' }), el('b', { class: 'num', text: longest(sel.t) + '/' + chars }));
    // typing is one edit, and it does not redraw the panel: the box keeps its focus and its place, and «تراجع» comes back to the
    // words that were there before the customer touched them (REVIEW items 3 and 4)
    ta.oninput = () => {
      const d = D.clone(hist.doc);
      D.setText(d, sel.id, { t: ta.value, max: chars });
      hist.edit(d);
      count.querySelector('b').textContent = longest(ta.value) + '/' + chars;
      drawStage(); drawTools(); drawBar(); scheduleSave();
    };
    ta.onblur = () => hist.end();
    addKids(body, el('label', { class: 'f' }, el('span', { text: build ? build.words : T('yourWords') }), ta, count));
    // a template is drawn once and read in both languages: the English words beside the Arabic ones
    if (build) {
      const en = el('textarea', { rows: 2, dir: 'ltr', 'aria-label': build.english, value: sel.en || '' });
      en.oninput = () => { const d = D.clone(hist.doc), x = d.objs.find((q) => q.id === sel.id); if (x) x.en = en.value; hist.edit(d); };
      en.onblur = () => hist.end();
      addKids(body, el('label', { class: 'f' }, el('span', { text: build.english }), en), build.holds(buildCtx(), sel));
    }
    const fontRow = el('div', { class: 'f' }, el('span', { text: T('font') }), el('div', { class: 'fonts' }, ...offered(config.fonts).map((f) => {
      const b = el('button', { type: 'button', 'aria-label': f[lang] || f.id, title: f[lang] || f.id, 'aria-pressed': String(sel.f === f.id), text: lang === 'en' ? 'Abc' : 'ابتكر' });
      b.style.setProperty('font-family', `'${familyOf(f.id)}'`);
      b.onclick = () => setText({ f: f.id });
      return b;
    })));
    addKids(body, fontRow);
    addKids(body, sizeGroup(sel));
    // engraving is one burnt colour on the whole product: the customer is not offered a palette the maker cannot print. «اسم بس»
    // (the cushion, the chain, the bracelet, the pack) never had that line — its screen is one field and a font — so it keeps none
    const ink = config.shape && config.shape.ink;
    if (!single) addKids(body, el('div', { class: 'f' }, el('span', { text: T('colour') }),
      ink ? el('div', { class: 'ink' }, el('i', { style: `background:${ink}` }), el('span', { text: T('oneInk') }))
        : colourPanel(sel.c, (c, done) => setTextLive({ c }, done))));
    // «ترتيب السطور» is the prototype's own box for words of more than one line: on a single line there is nothing to line up, and
    // the panel does not show it (REVIEW item 10)
    if (String(sel.t).includes('\n')) {
      const aligns = lang === 'en' ? ['left', 'center', 'right'] : ['right', 'center', 'left'];
      addKids(body, el('div', { class: 'f' }, el('span', { text: T('align') }), el('div', { class: 'seg' }, ...aligns.map((a) => {
        const b = el('button', { type: 'button', 'aria-label': T(a), title: T(a), 'aria-pressed': String((sel.al || 'center') === a) }, el('span', { text: T(a) }));
        b.onclick = () => setText({ al: a });
        return b;
      }))));
    }
    // the prototype's panel ends with «+ ضيف كلام»: it has no «امسح» in it (the layer's own bin and the toolbar delete are the way
    // to take words off the design), and no note about long words (REVIEW item 10)
    addKids(body, add);
  }

  function setText(patch) { const d = D.clone(hist.doc); D.setText(d, state.sel, patch); hist.end(); hist.push(d); commit(); }
  // a change made while a finger is still moving: one step of «تراجع» for the whole gesture, and the panel is not rebuilt under it
  function setTextLive(patch, done) {
    const d = D.clone(hist.doc); D.setText(d, state.sel, patch); hist.edit(d); drawStage();
    if (done) { hist.end(); commit({ rebuild: false }); }
  }

  function sizeGroup(sel) {
    const px = D.pxOfMm(sel.z);
    const inp = el('input', { type: 'text', inputMode: 'numeric', dir: 'ltr', value: String(px), 'aria-label': T('size') });
    const apply = (v) => { const n = Number(String(v).replace(/[^\d.]/g, '')); if (Number.isFinite(n) && n >= 4) setText({ z: D.mmOfPx(n) }); };
    inp.onchange = () => apply(inp.value);
    inp.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); apply(inp.value); } };
    const minus = el('button', { type: 'button', 'aria-label': T('zoomOut'), title: T('zoomOut') }, icon(ICON.minus));
    minus.onclick = () => setText({ z: D.mmOfPx(Math.max(4, px - 2)) });
    const plus = el('button', { type: 'button', 'aria-label': T('zoomIn'), title: T('zoomIn') }, icon(ICON.plus));
    plus.onclick = () => setText({ z: D.mmOfPx(px + 2) });
    return el('div', { class: 'f' }, el('span', { text: T('size') }), el('div', { class: 'px' }, minus, el('span', {}, inp, el('b', { text: 'px' })), plus));
  }

  // the prototype's own palette: a square of shade and light, a strip of hues, then the colour and its code beside it. The code is
  // typed in and the square and the strip move with it; nothing here is a preset circle (REVIEW item 2)
  function colourPanel(value, apply) {
    const read = (s) => { const v = String(s ?? '').trim().replace(/^#/, ''); return /^[0-9a-f]{6}$/i.test(v) ? '#' + v.toUpperCase() : /^[0-9a-f]{3}$/i.test(v) ? '#' + [...v].map((c) => c + c).join('').toUpperCase() : null; };
    const toHsv = (x) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16) / 255), m = Math.max(r, g, b), d = m - Math.min(r, g, b); return [d ? 60 * (m === r ? ((g - b) / d + 6) % 6 : m === g ? (b - r) / d + 2 : (r - g) / d + 4) : 0, m ? d / m : 0, m]; };
    const fromHsv = (h, s, v) => { const f = (n) => { const k = (n + h / 60) % 6; return 255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1))); }; return '#' + [f(5), f(3), f(1)].map((x) => Math.round(x).toString(16).padStart(2, '0')).join('').toUpperCase(); };
    let hex = read(value) || '#2E2A1B';
    let [H, S, V] = toHsv(hex);
    const sq = el('div', { class: 'pal-sv', tabindex: '0', role: 'slider', 'aria-label': T('colour'), 'aria-valuetext': hex });
    const dot = el('i');
    const hue = el('input', { class: 'pal-h', type: 'range', min: 0, max: 359, step: 1, dir: 'ltr', 'aria-label': T('hue') });
    hue.style.background = HUES;
    const chip = el('span', { class: 'pal-c' });
    const inp = el('input', { class: 'pal-x', type: 'text', dir: 'ltr', maxLength: 7, spellcheck: 'false', autocomplete: 'off', 'aria-label': T('hex') });
    addKids(sq, dot);
    const show = (typing) => {
      sq.style.setProperty('--hue', `hsl(${Math.round(H)} 100% 50%)`);
      sq.style.background = SHADE;
      dot.style.left = S * 100 + '%'; dot.style.top = (1 - V) * 100 + '%';
      hue.value = String(Math.round(H));
      chip.style.background = hex;
      sq.setAttribute('aria-valuetext', hex);
      if (!typing) { inp.value = hex; inp.removeAttribute('aria-invalid'); }
    };
    const mix = (done) => { hex = fromHsv(H, S, V); show(); apply(hex, done); };
    const at = (e) => { const r = sq.getBoundingClientRect(); S = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)); V = 1 - Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)); };
    sq.onpointerdown = (e) => { e.preventDefault(); sq.focus({ preventScroll: true }); sq.setPointerCapture(e.pointerId); at(e); mix(false); sq.onpointermove = (m) => { at(m); mix(false); }; sq.onpointerup = sq.onpointercancel = () => { sq.onpointermove = sq.onpointerup = sq.onpointercancel = null; mix(true); }; };
    sq.onkeydown = (e) => { const q = e.shiftKey ? 0.1 : 0.02, d = { ArrowLeft: [-q, 0], ArrowRight: [q, 0], ArrowUp: [0, q], ArrowDown: [0, -q] }[e.key]; if (!d) return; e.preventDefault(); e.stopPropagation(); S = Math.min(1, Math.max(0, S + d[0])); V = Math.min(1, Math.max(0, V + d[1])); mix(true); };
    hue.oninput = () => { H = Number(hue.value); if (S < 0.02) S = 0.8; if (V < 0.08) V = 0.7; mix(false); };
    hue.onchange = () => mix(true);
    inp.oninput = () => { const v = read(inp.value); inp.setAttribute('aria-invalid', String(!v && inp.value.replace('#', '').length > 5)); if (!v) return; hex = v; [H, S, V] = toHsv(v); show(true); apply(hex, false); };
    inp.onchange = () => { const v = read(inp.value); if (v) { hex = v; show(); apply(hex, true); } else show(); };
    inp.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); inp.blur(); } };
    show();
    return el('div', { class: 'pal' }, sq, hue, el('div', { class: 'pal-b' }, chip, el('label', {}, el('span', { text: T('hex') }), inp)));
  }

  function panelBg(body) {
    addKids(body, el('h3', { text: T('backgroundColour') }));
    addKids(body, colourPanel(hist.doc.bg || '#FFFFFF', (c, done) => setBg(c, done)));
    // the magic mug's own sentence, word for word from the prototype — it is about this product, so only this product says it
    if (isMug()) addKids(body, el('p', { class: 's', text: T('colourNote') }));
    // the product's own line about its ink, from its row (REVIEW point 15)
    const inkNote = config.shape && config.shape.inkNote;
    const inkLine = inkNote ? String((lang === 'en' ? inkNote.en : inkNote.ar) || '') : '';
    if (inkLine) addKids(body, el('p', { class: 's', text: inkLine }));
  }
  function setBg(c, done) {
    const d = D.clone(hist.doc);
    if (c) state.lastBg = c;
    D.setBg(d, c); hist.edit(d); drawStage();
    if (done) { hist.end(); commit({ rebuild: false }); }
  }

  function panelLayers(body) {
    const doc = hist.doc;
    const name = (x) => (x.k === 'text' ? (x.t.trim().replace(/\n/g, ' ') || T('emptyLayer')) : x.k === 'art' ? (x.over ? T('artLayerOver') : T('artLayer')) : x.p ? T('photoLayer') : T('emptyFrame'));
    const pic = (x) => {
      const i = el('i', { class: 'lt' });
      if (x.k === 'text') { i.textContent = lang === 'en' ? 'T' : 'ك'; i.style.fontFamily = `'${familyOf(x.f)}'`; }
      else if (x.p && photos[x.p]) i.style.backgroundImage = `url("${photos[x.p]}")`;
      else if (x.k === 'art') {
        // a real picture of the drawing this layer holds, not a stand-in icon (REVIEW item 9)
        const one = { v: 1, w: area.w, h: area.h, bg: null, objs: [{ ...x, x: area.w / 2, y: area.h / 2, w: area.w, h: area.h }] };
        const box = el('span');
        box.innerHTML = renderSvg(one, { w: area.w, h: area.h, shape: 'rect' }, drawOpts('lay-' + x.id));
        if (box.firstElementChild) addKids(i, box.firstElementChild);
      } else addKids(i, icon(ICON.photo));
      return i;
    };
    addKids(body, el('h3', { text: T('layers') }), el('p', { class: 's', text: T('layersNote') }));
    const list = el('ul', { class: 'lay' });
    for (const x of doc.objs.filter((o) => heldAs(o) !== 'all').reverse()) {
      const row = el('li', { 'data-id': x.id, class: (state.sel === x.id ? 'on ' : '') + (x.off ? 'off' : '') });
      // the dots are the handle that orders the layers: they say what they do, they can be dragged, and the same thing is done
      // from the keyboard with the arrows (REVIEW item 7)
      const grip = el('button', { class: 'lg', type: 'button', 'data-grip': x.id, 'aria-label': T('orderLayer', name(x)), title: T('orderLayer', name(x)) }, icon(ICON.grip));
      grip.onpointerdown = (e) => startOrder(e, x.id);
      grip.onkeydown = (e) => {
        const step = e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0;
        if (!step) return;
        e.preventDefault(); e.stopPropagation();
        const ids = [...list.children].map((r) => r.getAttribute('data-id')), at = ids.indexOf(x.id), to = at - step;
        if (to < 0 || to >= ids.length) return; // the end of the list: nothing to move
        [ids[at], ids[to]] = [ids[to], ids[at]];
        layerOrder(ids, x.id);
      };
      const nm = el('button', { class: 'lm', type: 'button', 'aria-pressed': String(state.sel === x.id) }, pic(x), el('span', { class: 'cut', text: name(x) }));
      nm.onclick = () => select(x.id);
      const eye = el('button', { class: 'ib', type: 'button', 'aria-label': x.off ? T('show') : T('hide'), title: x.off ? T('show') : T('hide'), 'aria-pressed': String(!x.off) }, icon(x.off ? ICON.eyeoff : ICON.eye));
      eye.onclick = () => { const d = D.clone(hist.doc); D.toggleHidden(d, x.id); hist.end(); hist.push(d); commit(); };
      const rm = el('button', { class: 'ib', type: 'button', 'aria-label': T('remove'), title: T('remove') }, icon(ICON.trash));
      rm.onclick = () => { state.sel = x.id; removeSelected(); };
      addKids(row, grip, nm, eye, rm);
      addKids(list, row);
    }
    addKids(body, list);
    // «لون الخلفية» sits right under the layers, with its own eye: the colour can be put away without losing it (REVIEW item 9)
    const base = el('ul', { class: 'lay base' });
    const row = el('li', {});
    const lock = el('i', { class: 'lg' }, icon(ICON.lock));
    const swatch = el('i', { class: 'lt' });
    swatch.style.background = doc.bg || 'transparent';
    const nm = el('button', { class: 'lm', type: 'button' }, swatch, el('span', { class: 'cut', text: T('backgroundColour') }));
    nm.onclick = () => { state.tab = 'bg'; drawTabs(); drawPanel(); };
    const eye = el('button', { class: 'ib', type: 'button', 'aria-label': doc.bg ? T('hide') : T('show'), title: doc.bg ? T('hide') : T('show'), 'aria-pressed': String(!!doc.bg) }, icon(doc.bg ? ICON.eye : ICON.eyeoff));
    eye.onclick = () => setBg(doc.bg ? null : (state.lastBg || '#FFF7EF'), true);
    addKids(row, lock, nm, eye);
    addKids(base, row);
    addKids(body, base);
  }

  function removeSelected() { if (!state.sel) return; const d = D.clone(hist.doc); D.removeObj(d, state.sel); state.sel = null; hist.end(); hist.push(d); commit(); }

  // ---------------------------------------------------------------- ordering the layers
  // A layer is dragged by its dots to its new place in the list, or moved one step with the up and down arrows on the same dots.
  // The list is the design top first and the document bottom first, so a drop on the row at the top is the last place in the document.
  let order = null;
  function startOrder(e, id) {
    if (e.button !== 0 || state.step !== 'design') return;
    const list = panel.querySelector('.lay:not(.base)');
    if (!list) return;
    const rows = [...list.querySelectorAll('li')];
    if (rows.length < 2) return;
    e.preventDefault();
    const first = rows[0].getBoundingClientRect();
    const gap = rows.length > 1 ? rows[1].getBoundingClientRect().top - first.top - first.height : 6;
    order = { id, rows, top: first.top, h: first.height, gap: Math.max(0, gap), at: rows.findIndex((r) => r.getAttribute('data-id') === id) };
    rows[order.at].classList.add('drag');
    addEventListener('pointermove', moveOrder);
    addEventListener('pointerup', endOrder);
    addEventListener('pointercancel', endOrder);
  }
  function orderAt(e) {
    const step = order.h + order.gap;
    return Math.max(0, Math.min(order.rows.length - 1, Math.round((e.clientY - order.top - order.h / 2) / step)));
  }
  function moveOrder(e) {
    if (!order) return;
    const i = orderAt(e);
    order.rows.forEach((r, n) => r.classList.toggle('over', n === i && n !== order.at));
  }
  function endOrder(e) {
    if (!order) return;
    removeEventListener('pointermove', moveOrder);
    removeEventListener('pointerup', endOrder);
    removeEventListener('pointercancel', endOrder);
    const { id, rows, at } = order;
    const i = orderAt(e);
    order = null;
    if (i === at) { drawPanel(); return; }
    const ids = rows.map((r) => r.getAttribute('data-id'));
    ids.splice(i, 0, ids.splice(at, 1)[0]);
    layerOrder(ids, id);
  }
  /** The layers as the list has them now, the top one first. What the template keeps is not in the list, and stays where it was. */
  function layerOrder(ids, id) {
    const d = D.clone(hist.doc), now = [...ids].reverse().map((x) => d.objs.find((o) => o.id === x)).filter(Boolean);
    let n = 0;
    d.objs = d.objs.map((o) => (heldAs(o) === 'all' ? o : now[n++] || o));
    hist.end(); hist.push(d); commit();
    panel.querySelector(`[data-grip="${id}"]`)?.focus();
  }

  /** A face that opens with a choice (the back, the canvas' direction) is in the design only while the choice says so. */
  function syncAreas() {
    const open = areas.filter((a) => !a.opt || String(optsOf()[a.opt] ?? '') === String(a.optValue ?? ''));
    const ids = open.map((a) => String(a.id));
    const order = state.order.filter((id) => ids.includes(id));
    for (const id of ids) if (!order.includes(id)) order.push(id);
    activeVariant().order = order;
    state.order = activeVariant().order;
  }

  /** What a panel of the team's own (js/studio.js) is given: the page's pieces, the design as it is, and one way to change it. */
  const buildCtx = () => ({ el, addKids, icon, ICON, shapeRow, doc: hist.doc, area, sel: hist.doc.objs.find((x) => x.id === state.sel) || null, remove: removeSelected,
    draw: (o) => { const s = el('span', { class: 'artp' }); s.innerHTML = renderSvg({ v: 1, w: area.w, h: area.h, bg: null, objs: [o] }, { w: area.w, h: area.h, shape: 'rect' }, drawOpts('artp')); return s; },
    change: (fn) => { const d = D.clone(hist.doc), keep = fn(d); if (keep !== undefined) state.sel = keep; hist.end(); hist.push(d); commit(); } });

  function drawPanel() {
    const body = el('div', { class: 'body' });
    if (state.conflict) {
      const open = el('button', { class: 'btn line', type: 'button', text: T('conflictOpen') });
      open.onclick = () => openLatest();
      addKids(body, el('div', { class: 'warn', role: 'alert' }, el('b', { text: T('conflict') }), el('span', { text: T('conflictText') }), open));
    }
    if (build && build.panels[state.tab]) build.panels[state.tab](body, buildCtx());
    else if (state.tab === 'item') panelItem(body);
    else if (state.tab === 'tpl') panelTemplates(body);
    else if (state.tab === 'photo') panelPhotos(body);
    else if (state.tab === 'text') panelText(body);
    else if (state.tab === 'bg') panelBg(body);
    else panelLayers(body);
    setKids(panel, body);
  }

  function drawAll() {
    drawBar();
    if (steps) {
      // no board, no tabs, no layers: the questions and the page each answer lands on
      ed.hidden = state.step === 'preview';
      qs.hidden = state.step === 'preview';
      tabs.hidden = true; panel.hidden = true; board.hidden = true; tools.hidden = true; strip.hidden = true;
      vars.hidden = true; gateEl.hidden = true;
      if (state.step !== 'preview') drawQuestions();
      drawPreview();
      return;
    }
    qs.hidden = true;
    drawTabs(); drawStage(); drawVariants(); drawAreas(); drawTools(); drawPanel(); drawPreview(); drawGate();
  }

  // ---------------------------------------------------------------- «أسئلة»: the shape without a board
  /** The page an answer lands on: its words go on the page's own sheet, in the middle of the print area, so the file the maker gets
   *  has the customer's words in it — the same text object any other shape uses. */
  function putAnswer(one) {
    const h = histories.get(vkey(state.variant, one.area.id));
    if (!h) return;
    const text = answerOf(one.key).trim();
    const d = D.clone(h.doc);
    // the answer is the page's own line of words: the only text object on that sheet
    const mine = d.objs.find((x) => x.k === 'text');
    if (!text) {
      if (mine) { d.objs = d.objs.filter((x) => x !== mine); h.end(); h.push(d); }
      return;
    }
    const font = (config.fonts || []).find((f) => f.def) || (config.fonts || [])[0] || { id: 'cairo' };
    const size = Math.max(6, Math.round(Math.min(one.area.w, one.area.h) / Math.max(6, text.length) * 1.6));
    if (mine) D.setText(d, mine.id, { t: text, max: Number(one.q.max) || D.MAX_LINE_CHARS });
    else {
      const made = D.addText(d, { font: font.id, text });
      if (!made) return;
      Object.assign(made, { x: one.area.w / 2, y: one.area.h / 2, z: size, al: 'center' });
    }
    h.end(); h.push(d);
  }

  function drawQPreview(one, host = qs.querySelector('.q-shot')) {
    if (!host) return;
    const h = histories.get(vkey(state.variant, one.area.id));
    if (!h) return;
    const a = one.area;
    setKids(host, );
    const inner = el('div', { class: 'q-page' });
    inner.style.width = Math.round(a.w * state.zoom) + 'px';
    inner.innerHTML = renderSvg(h.doc, { w: a.w, h: a.h, shape: a.shape || 'rect' }, drawOpts('q-' + one.key));
    addKids(host, inner);
  }

  function drawQuestions() {
    qs.hidden = false;
    const one = questions[qi];
    if (!one) { setKids(qs, el('p', { class: 's', text: T('noQuestions') })); return; }
    const q = one.q;
    const label = (lang === 'en' ? q.en : q.ar) || one.area.en || one.area.ar;
    const miss = (lang === 'en' ? q.miss_en : q.miss_ar) || T('needAnswer');
    const step = el('p', { class: 'step num', text: (qi + 1) + ' / ' + questions.length });
    const head = el('h2', { text: label });
    let field;
    if (q.kind === 'choice') {
      const choices = Array.isArray(q.choices) ? q.choices : [];
      field = el('div', { class: 'seg wide', role: 'group', 'aria-label': label }, ...choices.map((c) => {
        const b = el('button', { type: 'button', 'data-choice': String(c.value), 'aria-pressed': String(answerOf(one.key) === String(c.value)) },
          el('span', { text: (lang === 'en' ? c.en : c.ar) || String(c.value) }));
        b.onclick = () => { optsOf()[one.key] = String(c.value); drawQuestions(); commit(); };
        return b;
      }));
    } else {
      const input = el('input', { type: 'text', class: 'q-in', value: answerOf(one.key), maxLength: Number(q.max) || D.MAX_LINE_CHARS, dir: 'auto', 'aria-label': label, placeholder: label });
      input.oninput = () => { optsOf()[one.key] = input.value; putAnswer(one); activeVariant().order = openPages(); state.order = activeVariant().order; scheduleSave(); drawQPreview(one); };
      field = input;
    }
    const note = el('p', { class: 's', text: q.need ? miss : '' });
    const shot = el('div', { class: 'q-shot' });
    const zoom = el('span', { class: 'num', text: Math.round(state.zoom * 100) + '%' });
    const zoomOut = el('button', { class: 'ib', type: 'button', 'aria-label': T('zoomOut'), disabled: state.zoom <= 1 }, el('span', { text: '−' }));
    const zoomIn = el('button', { class: 'ib', type: 'button', 'aria-label': T('zoomIn') }, el('span', { text: '+' }));
    zoomOut.onclick = () => { state.zoom = Math.max(1, Math.round((state.zoom - 0.2) * 10) / 10); drawQuestions(); };
    zoomIn.onclick = () => { state.zoom = Math.min(3, Math.round((state.zoom + 0.2) * 10) / 10); drawQuestions(); };
    const back = el('button', { class: 'btn line', type: 'button', text: T('prevQuestion'), disabled: qi === 0 });
    back.onclick = () => { if (qi > 0) { qi -= 1; drawQuestions(); } };
    const next = el('button', { class: 'btn green', type: 'button', text: qi === questions.length - 1 ? previewLabel() : T('nextQuestion') });
    next.onclick = () => {
      if (q.need && answerOf(one.key).trim() === '') { note.classList.add('bad'); note.textContent = miss; field.focus?.(); return; }
      if (qi === questions.length - 1) { state.step = 'preview'; drawAll(); return; }
      qi += 1; drawQuestions();
    };
    setKids(qs, el('div', { class: 'q-form' }, step, head, field, note, el('div', { class: 'acts' }, back, next)),
      el('div', { class: 'q-view' }, el('div', { class: 'tools' }, zoomOut, zoom, zoomIn), shot));
    drawQPreview(one, shot);
  }

  // ---------------------------------------------------------------- the album's gate
  /** How many photos the product wants before its pages open: its own number, and none for every other product. */
  const gateOf = gateNeed;
  /** The pages do not open before the photos: while the gate is shut, the strip of pages is shut with it. */
  // the gate opens once and stays open (P3-fix1, point 2): deleting a picture later does not shut the pages the customer already has,
  // and the fact that it opened is kept with the design so a reload does not lock it again
  // the gate is shut until the customer lays the album out, not until the count is reached (REVIEW-P3-fix1 point 9): twenty photos
  // in, the gate is still the screen, with «رتّب الألبوم» on it. Once it is open it stays open (point 2 of the first review).
  const gateShut = shutGate;
  function drawGate() {
    const need = gateOf();
    if (!need) { gateEl.hidden = true; setKids(gateEl, ); return; }
    const have = livePhotos.size;
    const shut = gateShut();
    gateEl.hidden = !shut;
    board.hidden = shut;
    tools.hidden = shut;
    if (!shut) { setKids(gateEl, ); return; }
    const pick = el('input', { type: 'file', accept, multiple: true, hidden: true });
    const add = el('button', { class: 'btn green big', type: 'button', text: state.uploading ? T('uploading') : have ? T('gateMore') : T('gatePick'), ...(state.uploading ? { 'aria-disabled': 'true' } : {}) });
    add.onclick = () => { if (!state.uploading) pick.click(); };
    pick.onchange = () => { const files = [...(pick.files || [])]; pick.value = ''; addPhotos(files); };
    // the photos are on the gate's own screen, and «رتّب الألبوم» is there with them: it is closed until the number is in, and one
    // press lays them out over the pages and opens the design (REVIEW-P3-fix1 point 9)
    const thumbs = el('div', { class: 'gth' });
    for (const id of livePhotos) {
      const url = photos[id];
      if (url) addKids(thumbs, el('img', { src: url, alt: '', loading: 'lazy' }));
    }
    const lay = el('button', { class: 'btn gold big', type: 'button', text: T('spreadAlbum'), disabled: have < need });
    lay.onclick = () => { spreadPhotos(waiting()); state.gateOpen = true; scheduleSave(); drawAll(); };
    setKids(gateEl,
      el('h2', { text: T('gateTitle') }),
      el('p', { class: 'lead', text: T('gateText', need) }),
      el('p', { class: 'prog', text: T('gateCount', have, need) }),
      el('div', { class: 'acts' }, add, lay, pick),
      photoSaid(),
      thumbs,
    );
  }

  // a change the customer made: history, screen, and a save a moment later. `rebuild: false` for a change made from a box the
  // customer is typing in — the box is not thrown away under their hands
  function commit(opts = {}) {
    const { paint = true, rebuild = true } = typeof opts === 'boolean' ? { paint: opts } : opts;
    if (paint) drawStage();
    drawTools(); drawBar(); if (rebuild) drawPanel(); drawAreas();
    scheduleSave();
  }

  // ---------------------------------------------------------------- the pieces, faces and pages
  // the document as the server keeps it: one sheet for a product with one print area (the shape phase 2 stored), a sheet per area
  // for the rest, in the customer's order — the first page is the cover
  function docForSave() {
    const out = [];
    for (const v of variants) {
      // every face this variant has work on keeps its sheet, and the order holds only the open ones: a face closed by a choice (the
      // back, until «الضهر كمان») keeps its work in the document without being printed or priced, and a page nobody answered yet
      // has nothing on it so it is not a sheet at all
      const sheets = [];
      const open = [];
      for (const a of areas) {
        const id = String(a.id);
        const h = histories.get(vkey(v.id, id));
        if (!h) continue;
        const sheet = D.toServer(h.doc);
        const isOpen = v.order.map((x) => String(x)).includes(id);
        if (!isOpen && !(sheet.objs || []).length) continue;
        sheets.push({ id, w: h.doc.w, h: h.doc.h, bg: sheet.bg, objs: sheet.objs });
      }
      // the order is the customer's (the popup writes v.order), never the product's own
      for (const id of v.order.map((x) => String(x))) if (sheets.some((sh) => sh.id === id) && !open.includes(id)) open.push(id);
      if (!sheets.length || !open.length) continue;
      const one = { id: v.id, order: open, areas: sheets };
      if (Object.keys(v.opts).length) one.opts = { ...v.opts };
      out.push(one);
    }
    if (!out.length) return { v: 1, ...D.toServer(hist.doc) };
    const doc = { v: 3, active: state.variant, variants: out };
    if (state.gateOpen) doc.gate = true; // the pages opened once: they stay open after a reload
    return doc;
  }

  /** Go to the face (and the variant) a step in the customer's history belongs to. A face a choice has closed since opens again. */
  function goStep(step) {
    if (step.variant !== state.variant && variants.some((v) => v.id === step.variant)) {
      state.variant = step.variant;
      state.order = activeVariant().order;
    }
    const to = areas.find((a) => String(a.id) === String(step.area));
    if (to && to.opt && String(optsOf()[to.opt] ?? '') !== String(to.optValue ?? '')) { optsOf()[to.opt] = String(to.optValue ?? ''); syncAreas(); }
    goArea(step.area);
  }

  /** The same design on the product's other proportions — a canvas turned on its side: its template is the one drawn for that side, with
   *  the customer's photos and words in it, and everything else is measured again for the new sheet (the prototype's `refit`). */
  function refit(old, from, to) {
    const h = to && histories.get(vkey(state.variant, String(to.id)));
    if (!h) return;
    const doc = D.scaled(old, to), was = (old.objs.find((o) => o.k === 'art' && !o.over) || {}).tpl;
    if (was) {
      const base = from.optValue && was.endsWith('-' + from.optValue) ? was.slice(0, -String(from.optValue).length - 1) : was;
      const twin = tplOf(base + '-' + to.optValue) || tplOf(base) || tplOf(was);
      if (twin) D.applyTemplate(doc, twin, isOwn);
    }
    h.end(); h.replace(doc);
  }

  function goArea(id) {
    const next = histories.get(vkey(state.variant, id));
    if (!next || next === hist) return;
    hist = next;
    area = areas.find((a) => String(a.id) === String(id)) || area;
    state.sel = null;
    drawStage(); drawOverlays(); drawSel(); drawPanel(); drawBar(); drawAreas();
  }

  /** The page moves one place earlier or later: the first place is the cover, and the document is saved in this order. */
  function moveArea(id, by) {
    const at = state.order.indexOf(String(id));
    const to = at + by;
    if (at < 0 || to < 0 || to >= state.order.length) return;
    [state.order[at], state.order[to]] = [state.order[to], state.order[at]];
    drawAreas();
    commit({ paint: false, rebuild: false });
  }

  // ---------------------------------------------------------------- the variants of one design (P3-fix1, point 9)
  /** A new variant of the same design: its own copy of the sheets, its own choices, in the same document — nothing is lost, and the
   *  first variant keeps its id and its work. */
  function addVariant(from = activeVariant()) {
    if (variants.length >= 6) return;
    const n = variants.length + 1;
    let id = 'v' + n;
    while (variants.some((v) => v.id === id)) id = 'v' + (Number(id.slice(1)) + 1);
    const copy = { id, opts: { ...from.opts }, order: [...from.order], sheets: [] };
    // the new variant takes the first colour no other variant has (review of p3-fix1, point 12, the prototype's `nextKind`): two
    // variants that look the same are a mistake the customer finds in the cart
    const colour = fields.find((f) => Array.isArray(f.choices) && f.choices.some((c) => /^#[0-9a-f]{6}$/i.test(String(c.value))));
    if (colour) {
      const taken = new Set(variants.map((v) => String(v.opts?.[colour.key] ?? '')));
      const free = (colour.choices || []).find((c) => !taken.has(String(c.value)));
      if (free) copy.opts[colour.key] = String(free.value);
    }
    for (const aid of from.order) {
      const h = histories.get(vkey(from.id, aid));
      if (!h) continue;
      copy.sheets.push({ id: aid, w: h.doc.w, h: h.doc.h, bg: h.doc.bg, objs: h.doc.objs.map((o) => ({ ...o })) });
    }
    variants.push(copy);
    for (const a of areas) {
      const sheet = copy.sheets.find((x) => String(x.id) === String(a.id));
      histories.set(vkey(id, a.id), recordable(vkey(id, a.id), new D.History(sheet ? { v: 1, w: sheet.w, h: sheet.h, bg: sheet.bg, objs: sheet.objs.map((o) => ({ ...o })) } : D.newDoc({ area: a }))));
    }
    switchVariant(id);
  }

  function switchVariant(id) {
    const v = variants.find((x) => x.id === id);
    if (!v) return;
    state.variant = v.id;
    state.order = v.order;
    state.sel = null;
    hist = histories.get(vkey(v.id, area.id)) || histories.get(vkey(v.id, v.order[0])) || hist;
    area = areas.find((a) => String(a.id) === String(v.order[0])) || area;
    drawAll();
    commit();
  }

  function dropVariant(id) {
    if (variants.length < 2) return;
    const at = variants.findIndex((v) => v.id === id);
    if (at < 0) return;
    variants.splice(at, 1);
    for (const a of areas) histories.delete(vkey(id, a.id));
    // the steps that were taken on it go with it (review of p3-fix1, point 18): «تراجع» was lit for work that no longer exists and
    // did nothing when it was pressed. The steps of the other variants keep their place, before and after the one undone to
    const head = undoSteps.slice(0, stepAt).filter((s) => s.variant !== id);
    const tail = undoSteps.slice(stepAt).filter((s) => s.variant !== id);
    undoSteps.length = 0;
    undoSteps.push(...head, ...tail);
    stepAt = head.length;
    if (state.variant === id) { state.variant = variants[0].id; state.order = variants[0].order; hist = histories.get(vkey(variants[0].id, area.id)) || hist; }
    drawAll();
    commit();
  }

  /** «طبّق التصميم ده على الكل»: the sheets of this variant go on every other variant, keeping their own choices. */
  function applyToAll() {
    const from = activeVariant();
    for (const v of variants) {
      if (v.id === from.id) continue;
      for (const aid of from.order) {
        const h = histories.get(vkey(from.id, aid));
        if (!h) continue;
        const mine = histories.get(vkey(v.id, aid));
        if (!mine) continue;
        mine.end();
        mine.push({ v: 1, w: h.doc.w, h: h.doc.h, bg: h.doc.bg, objs: h.doc.objs.map((o) => ({ ...o })) });
      }
      v.order = [...from.order];
    }
    drawAll();
    commit();
  }

  function drawVariants() {
    if (!multi && variants.length < 2) { vars.hidden = true; setKids(vars, ); return; }
    vars.hidden = false;
    // a chip for every variant, the one on the screen marked, and «×» to drop it
    const chips = variants.length > 1 ? el('div', { class: 'vchips', role: 'tablist' }, ...variants.map((v, i) => {
      const name = variantName(v, i);
      const chip = el('button', { type: 'button', class: 'chip', role: 'tab', 'aria-selected': String(v.id === state.variant), 'data-variant': v.id }, el('span', { text: name }));
      chip.onclick = () => switchVariant(v.id);
      const x = el('button', { type: 'button', class: 'x', 'aria-label': T('dropVariant'), title: T('dropVariant') }, el('span', { text: '×' }));
      x.onclick = (e) => { e.stopPropagation(); dropVariant(v.id); };
      return el('span', { class: 'vchip' }, chip, x);
    })) : null;
    if (!multi) { setKids(vars, chips || '', variants.length > 1 ? el('button', { class: 'btn line', type: 'button', text: T('applyAll'), onclick: applyToAll }) : ''); return; }
    // the choices themselves are in the «المنتج» tab (point 10); the bar keeps the variants and the way to another one
    const rows = [];
    const full = variants.length >= 6;
    const more = el('button', { class: 'btn line', type: 'button', text: full ? T('variantCap') : T('variant'), disabled: full, title: full ? T('variantCap') : '', onclick: () => addVariant() });
    if (full) more.classList.add('bad');
    const all = variants.length > 1 ? el('button', { class: 'btn line', type: 'button', text: T('applyAll'), onclick: applyToAll }) : null;
    setKids(vars, ...(chips ? [chips] : []), ...rows, more, all);
  }

  /** The order the customer set, kept aside while the popup is open so «رجّع الترتيب» can put it back. */
  let orderBefore = null;
  let stepsBefore = null;
  let dragFrom = null;
  let orderSheets = [];

  function openArrange() {
    orderBefore = [...state.order];
    // the steps the popup takes are the customer's, but the presses of a swap that was put back are not: «رجّع الترتيب» puts the
    // list of steps back with the order (review of 09f046c2, point 3), so «تراجع» is not lit for a step that was cancelled
    stepsBefore = { steps: undoSteps.map((x) => x), at: stepAt };
    // the content of every page as it was when the popup opened (review of p3-fix1, point 1 of the second review): «رجّع الترتيب»
    // puts the designs back, and the order no longer changes at all — so a copy of the order alone restores nothing
    orderSheets = state.order.map((id) => {
      const h = histories.get(vkey(state.variant, String(id)));
      return h ? { h, doc: D.clone(h.doc) } : null;
    }).filter(Boolean);
    arrange.hidden = false;
    drawArrange();
  }

  function closeArrange(keep) {
    if (!keep && orderSheets.length) { for (const { h, doc } of orderSheets) h.replace(doc); }
    if (!keep && orderBefore) {
      state.order = [...orderBefore];
      // «رجّع الترتيب» puts the version's own order back, not only the screen's: the save that follows carries the old order
      activeVariant().order = [...orderBefore];
    }
    if (!keep && stepsBefore) {
      undoSteps.length = 0;
      undoSteps.push(...stepsBefore.steps);
      stepAt = stepsBefore.at;
    }
    orderBefore = null; orderSheets = []; stepsBefore = null;
    arrange.hidden = true;
    setKids(arrange, );
    drawAreas();
    commit();
  }

  /** Two pages trade what is on them (REVIEW-P3-fix1 point 8): the sheets move, the pages stay where they are, so the calendar's
   *  months keep their names and order while the design on them changes place. */
  function swapSheets(aId, bId) {
    const ka = vkey(state.variant, aId), kb = vkey(state.variant, bId);
    const ha = histories.get(ka), hb = histories.get(kb);
    if (!ha || !hb || ka === kb) return;
    const beforeA = D.clone(ha.doc), beforeB = D.clone(hb.doc);
    const fit = (d, from, to) => {
      // the words and pictures keep their places relative to the page they were drawn on
      const sx = to.w / from.w, sy = to.h / from.h;
      d.w = to.w; d.h = to.h;
      for (const o of d.objs) { o.x = Math.round(o.x * sx * 100) / 100; o.y = Math.round(o.y * sy * 100) / 100; if (o.w) o.w = Math.round(o.w * sx * 100) / 100; if (o.h) o.h = Math.round(o.h * sy * 100) / 100; }
      return d;
    };
    // the two histories stay the objects they are — the steps the customer already took on them stay undoable — and only their own
    // steps trade places (review of p3-fix1, point 2 of the second review: a fresh empty History lost the earlier steps)
    const nextA = fit(D.clone(beforeB), beforeB, beforeA), nextB = fit(D.clone(beforeA), beforeA, beforeB);
    ha.replace(nextA); hb.replace(nextB);
    // and the swap itself is one step of the customer's history, so undo takes it back and redo puts it again
    undoSteps.length = stepAt;
    undoSteps.push({ key: ka, variant: state.variant, area: aId, multi: [
      { h: ha, before: beforeA, after: nextA },
      { h: hb, before: beforeB, after: nextB },
    ] });
    stepAt = undoSteps.length;
    if (String(area.id) === aId || String(area.id) === bId) hist = histories.get(vkey(state.variant, String(area.id)));
  }

  /** A dragged page goes to the slot it was dropped on, and the pages between the two move one place towards where it came from. */
  function moveSheets(fromId, toId) {
    const ids = state.order.map((x) => String(x));
    const from = ids.indexOf(fromId), to = ids.indexOf(toId);
    if (from < 0 || to < 0 || from === to) return;
    // the content travels: take it out of its page, and give every page between the two what the one beside it had
    const docs = ids.map((id) => {
      const h = histories.get(vkey(state.variant, id));
      return h ? D.clone(h.doc) : null;
    });
    const order = ids.slice();
    order.splice(from, 1);
    order.splice(to, 0, fromId);
    const pairs = [];
    for (let i = 0; i < ids.length; i++) {
      const target = ids[i];
      const source = order[i];
      const h = histories.get(vkey(state.variant, target));
      const d = docs[ids.indexOf(source)];
      if (!h || !d) continue;
      const copy = D.clone(d);
      copy.w = h.doc.w; copy.h = h.doc.h;
      pairs.push({ h, before: D.clone(h.doc), after: copy });
      h.replace(copy);
    }
    undoSteps.length = stepAt;
    undoSteps.push({ key: vkey(state.variant, fromId), variant: state.variant, area: fromId, multi: pairs });
    stepAt = undoSteps.length;
    if (pairs.some((p) => p.h === hist)) hist = histories.get(vkey(state.variant, String(area.id)));
  }

  function drawArrange() {
    const name = (a) => (lang === 'en' ? a.en : a.ar) || a.side || a.id;
    const row = (id, i) => {
      const a = areas.find((x) => String(x.id) === String(id));
      if (!a) return null;
      const swap = (by) => {
        // what moves is what is ON the page, not the page's own name (REVIEW-P3-fix1 point 8, the prototype's `reorder`): the month
        // stays where it is and the design goes to the page beside it. The two sheets trade places, and the order stays the product's.
        const at = i;
        const to = at + by;
        if (at < 0 || to < 0 || to >= state.order.length) return;
        swapSheets(String(state.order[at]), String(state.order[to]));
        drawArrange();
        drawAreas();
        commit({ paint: false, rebuild: false });
      };
      const up = el('button', { type: 'button', class: 'ib', 'aria-label': T('earlier'), disabled: i === 0 }, el('span', { text: '↑' }));
      up.onclick = () => swap(-1);
      const down = el('button', { type: 'button', class: 'ib', 'aria-label': T('later'), disabled: i === state.order.length - 1 }, el('span', { text: '↓' }));
      down.onclick = () => swap(1);
      // the name is the handle that is dragged: a draggable row swallows the clicks of the two arrows inside it
      const handle = el('b', { class: 'grab', draggable: 'true', text: name(a) });
      handle.ondragstart = (e) => { dragFrom = String(id); e.dataTransfer?.setData('text/plain', String(id)); };
      const line = el('div', { class: 'row', 'data-page': String(id) },
        el('span', { class: 'n num', text: String(i + 1) }), handle, el('span', { class: 'sp' }), up, down);
      line.ondragover = (e) => { e.preventDefault(); };
      line.ondrop = (e) => {
        e.preventDefault();
        // the drag's own data, or the page the drag started on: a browser that does not fill dataTransfer still moves the page
        const from = String(e.dataTransfer?.getData('text/plain') || dragFrom || '');
        if (!from || from === String(id)) return;
        const at = state.order.findIndex((x) => String(x) === from);
        if (at < 0) return;
        // dragging page 2 to slot 5 moves everything between them one step, it does not swap the two (review of p3-fix1, point 4 of
        // the second review). The arrows stay a swap, because they work between neighbours.
        moveSheets(from, String(id));
        drawArrange();
        drawAreas();
        commit({ paint: false, rebuild: false });
      };
      return line;
    };
    const done = el('button', { class: 'btn green', type: 'button', text: T('done'), onclick: () => closeArrange(true) });
    const back = el('button', { class: 'btn line', type: 'button', text: T('arrangeUndo'), onclick: () => closeArrange(false) });
    setKids(arrange, 
      el('h2', { text: T('arrangePages') }),
      el('p', { class: 's', text: T('arrangeHint') }),
      el('div', { class: 'rows' }, ...state.order.map(row).filter(Boolean)),
      el('div', { class: 'acts' }, back, done),
    );
  }

  /** «انسخه على الباقي» (REVIEW point 17): the design on the open face goes onto every other face of this variant. It is one step
   *  of undo for all of them, and a face that already carries the same design is left alone. */
  function copyToRest() {
    const from = hist.doc, same = JSON.stringify(D.toServer(from).objs);
    const rest = state.order.map(String).filter((id) => id !== String(area.id)).map((id) => histories.get(vkey(state.variant, id))).filter((h) => h && JSON.stringify(D.toServer(h.doc).objs) !== same);
    // the whole copy is one step of the customer's history (REVIEW-P3-fix1 point 15): «تراجع» puts every piece back at once, not one
    // piece per press. It is the last step, so it is what the next undo takes off.
    const done = together(rest.map((h) => ({ h, doc: { ...D.clone(from), w: h.doc.w, h: h.doc.h } })));
    if (done) { drawAreas(); commit({ paint: false }); }
    return done;
  }

  function drawAreas() {
    if (areas.length <= 1) { strip.hidden = true; setKids(strip, ); return; }
    // an album whose photos are not in yet: its pages are not open, so the row of pages is not on the screen either
    if (gateShut()) { strip.hidden = true; setKids(strip, ); return; }
    strip.hidden = false;
    const id = String(area.id);
    const name = (a) => (lang === 'en' ? a.en : a.ar) || a.side || a.id;
    // a product with pages (the calendar, the album) can put its pages in order; the count comes from the product's own row
    const pages = !!(config.shape && config.shape.pages);
    setKids(strip, ...state.order.map((one, i) => {
      const a = areas.find((x) => String(x.id) === one);
      if (!a) return null;
      // a small picture of what is on that face (REVIEW point 17): the customer sees the piece, not only its name
      const thumb = el('span', { class: 'th', 'aria-hidden': 'true' });
      const there = histories.get(vkey(state.variant, one));
      if (there) thumb.innerHTML = renderSvg(there.doc, { w: there.doc.w, h: there.doc.h, shape: a.shape || 'rect' }, drawOpts('th-' + one));
      const b = el('button', { type: 'button', role: 'tab', 'aria-selected': String(one === id), 'data-area': one },
        thumb, el('span', { class: 'n', text: String(i + 1) }), el('span', { class: 't', text: name(a) }));
      b.onclick = () => goArea(one);
      return b;
    }).filter(Boolean), // a page in the order with no area is not a button and never the word «null» on the screen (REVIEW point 7)
    // the page-order bar keeps its own container: the row of pages is one button per page, and these three are not pages
    // the order of the faces is a product with pages (the calendar, the album): on the coasters and the cups the faces are the
    // pieces and have no order to change, so neither the arrows nor «رتّب الصفحات» are on the screen (review of p3-fix1, point 16)
    el('div', { class: 'mv' },
      copyAll ? el('button', { type: 'button', class: 'copy-all', 'aria-label': T('copyAll'), title: T('copyAll'), onclick: copyToRest }, icon(ICON.copy)) : null,
      pages ? el('button', { type: 'button', 'aria-label': T('earlier'), title: T('earlier'), onclick: () => moveArea(id, -1) }, icon(ICON.up)) : null,
      pages ? el('button', { type: 'button', 'aria-label': T('later'), title: T('later'), onclick: () => moveArea(id, 1) }, icon(ICON.down)) : null,
      // the prototype's own popup (P3-fix1, point 4): drag a page or move it with an arrow, and the order can be put back
      pages ? el('button', { type: 'button', class: 'arrange-open', 'aria-label': T('arrangePages'), title: T('arrangePages'), onclick: openArrange }, icon(ICON.layers)) : null));
  }

  // ---------------------------------------------------------------- the photos
  const livePhotos = new Set(Object.keys(photos));
  // how many photos this product takes: the product's own number, never a number written into the page
  const capOf = () => Number(config.limits && config.limits.photos) || 8;
  // what the page has to say about a photo stays in the panel until the next one is picked: the panel is drawn again at once, and a line
  // that was only added to it went with it
  const photoSaid = () => (state.said ? el('p', { class: 's', role: 'status', text: state.said }) : el('span'));
  const photoSay = (text, bad = false) => { state.said = text; if (state.tab !== 'photo' && !gateShut()) { state.tab = 'photo'; drawTabs(); } drawPanel(); drawGate(); if (bad) panel.querySelector('[role=status]')?.classList.add('err'); };
  const photoFull = () => photoSay(T('photoFull', capOf()), true);
  /** One picture into the design: the place that is picked, else the first empty one, else a place of its own (doc.js says the rule). */
  function placePhoto(assetId, into = state.sel) {
    const doc = D.clone(hist.doc), o = D.placePhoto(doc, assetId, { into, size: sizes[assetId], fixed: onlyPhoto });
    if (!o) return;
    state.sel = o.id; state.said = null;
    hist.end(); hist.push(doc); commit();
  }

  function deletePhoto(assetId) {
    // a picture can be on more than one face, and on more than one variant: it leaves every sheet of every variant in one step, so
    // «تراجع» brings it back on all of them together (P3-fix1, point 6)
    const made = [];
    for (const v of variants) for (const aid of v.order) {
      const h = histories.get(vkey(v.id, aid)), doc = h && h.doc;
      if (!doc || !doc.objs.some((x) => x.p === assetId)) continue;
      for (const x of doc.objs) if (x.p === assetId) delete x.p;
      made.push({ h, doc });
    }
    const used = together(made);
    // the picture stays in this browser (so «تراجع» brings it back at once) and is marked gone on the server: it stops counting
    // against the eight and does not come back after a reload; its file goes with the copy that gets printed
    livePhotos.delete(assetId);
    if (photoRemove) photoRemove({ asset: assetId });
    drawGate();
    commit();
    if (used) addKids(panel, el('p', { class: 's', text: T('photoGone') }));
  }

  // after «تراجع»: a photo the document names again is the customer's again — and the save that follows waits for the server to
  // have it back, so the picture is not dropped from the design again by the save itself (REVIEW item 2)
  async function revivePhotos() {
    const named = new Set();
    for (const v of variants) for (const aid of v.order) {
      const h = histories.get(vkey(v.id, aid));
      if (h) for (const x of h.doc.objs) if (x.p) named.add(x.p);
    }
    const back = [];
    for (const id of named) if (!livePhotos.has(id) && photos[id]) { livePhotos.add(id); back.push(id); }
    if (!back.length) return;
    const answers = await Promise.all(back.map((id) => (photoRestore ? photoRestore({ asset: id }) : null)));
    // a photo the server will not take back — the product's own cap is full — does not come back on the design: it leaves the
    // document it was named in, and the customer is told the number and what to do (his note, 27 Dec)
    const refused = back.filter((id, i) => answers[i] && answers[i].ok === false && answers[i].status === 409
      && answers[i].data && answers[i].data.error === 'photos');
    if (!refused.length) return;
    for (const id of refused) livePhotos.delete(id);
    const doc = D.clone(hist.doc);
    let touched = false;
    for (const x of doc.objs) if (refused.includes(x.p)) { x.p = undefined; touched = true; }
    if (touched) hist.replace(doc);
    commit();
    photoFull();
  }

  /** One file up to the server and into «صوري». Returns its id, or what stopped it. */
  async function addPhoto(file) {
    if (!accept.split(',').includes(file.type)) return { why: photoHint() };
    const limit = (config.limits && config.limits.maxBytes) || 20 * 1024 * 1024;
    if (file.size > limit) return { why: photoHint() };
    // the cap is full: the server says which, and the page says the number and what to do. The design's rows full, not its photos: the
    // customer waits a moment instead of deleting a picture they may not have
    const full = (r) => (r.status === 409 && r.data && r.data.error === 'photos' ? { why: T('photoFull', capOf()), stop: true } : r.status === 409 && r.data && r.data.error === 'rows' ? { why: T('photoBusy'), stop: true } : null);
    const start = await photoStart({ mime: file.type, bytes: file.size, turnstile: await token() });
    if (!start.ok) return full(start) || { why: start.status === 429 ? T('busyNow') : T('saveFailed'), stop: start.status === 429 };
    const put = await uploadFile(start.data.url, file, start.data.headers || {});
    if (!put.ok) return { why: T('failed') };
    // the file is in the bucket already: a storage that blinked, or a connection that dropped, is retried on the SAME path before
    // the customer is told it failed — a new attempt would take a new row and the picture would be uploaded twice (his review of
    // P2-fix2, point 1)
    let done = await photoDone({ path: start.data.path });
    for (let tries = 0; tries < 2 && !done.ok && (done.status === 503 || done.status === 0); tries++) {
      await new Promise((ok) => setTimeout(ok, 700 * (tries + 1)));
      done = await photoDone({ path: start.data.path });
    }
    if (!done.ok) return full(done) || { why: T('failed') };
    const id = done.data.id;
    photos[id] = done.data.url;
    // measured from the file in the customer's hand: a phone's picture stands on its side in the numbers of its header
    const here = URL.createObjectURL(file);
    sizes[id] = (await pictureSizes({ own: here })).own || { w: done.data.w, h: done.data.h };
    URL.revokeObjectURL(here);
    livePhotos.add(id);
    return { id };
  }

  /** The files the customer picked, one after another: each shows in «صوري» as it arrives, and they go on the design together when the last
   *  one is in — several places and none of them picked: over the empty places in their order; otherwise the first to the place that was
   *  picked and the rest find their own. While the album's gate is shut they only gather there. */
  async function addPhotos(files, { into = null, spread = false } = {}) {
    if (!files.length || state.uploading) return;
    state.uploading = true; state.said = null;
    const ids = [], show = () => { drawGate(); if (state.tab === 'photo') drawPanel(); };
    let why = null;
    show();
    for (const f of files) {
      if (dead) return;
      const r = await addPhoto(f);
      if (r.id) ids.push(r.id); else why = r.why;
      if (r.stop) break;
      if (files.length > 1) show();
    }
    state.uploading = false;
    if (dead) return;
    if (gateShut()) { drawGate(); if (why) photoSay(why, true); return; }
    if (ids.length && spread && !into) {
      const n = spreadPhotos(ids);
      state.sel = null; drawAll(); commit();
      if (n < ids.length) why = why || T('framesFull');
    } else ids.forEach((id, i) => placePhoto(id, i ? null : into));
    if (!ids.length) drawPanel();
    if (why) photoSay(why, ids.length === 0);
  }

  // ---------------------------------------------------------------- saving
  const siteKey = config.turnstile || null;
  async function token() { return siteKey ? await getToken(siteKey) : null; }
  function scheduleSave() { if (design.locked) return; dirty = true; clearTimeout(timer); timer = setTimeout(flush, 1200); }

  // one save in flight at a time: a change made while a save is out waits for that save's own version instead of sending the same
  // number twice and being told «حد تاني غيّره» (REVIEW item 9)
  async function flush() {
    clearTimeout(timer);
    if (dead || design.locked || state.conflict) return;
    if (inflight) { pending = true; return; }
    if (!dirty) return;
    const body = docForSave();
    const version = state.version;
    inflight = true; dirty = false; drawBar();
    const r = await save({ area: area.id, doc: body, version, turnstile: await token() });
    inflight = false;
    if (dead) return;
    if (r.ok) { state.version = r.data.version ?? version; state.savedAt = Date.now(); state.saveFailed = false; }
    else if (r.status === 409) { state.conflict = true; dirty = false; }
    else if (r.status === 429) {
      // too many calls from this design in the hour: the page says what is true instead of blaming the customer's connection
      // (REVIEW item 20), and waits longer before it tries again
      state.rateLimited = true; state.saveFailed = true; dirty = true;
      clearTimeout(retry); retry = setTimeout(() => { if (!dead) { state.rateLimited = false; flush(); } }, 15000);
    }
    else {
      // the work stays on the screen, the customer is told, and it tries again by itself (REVIEW item 10)
      state.saveFailed = true; dirty = true;
      clearTimeout(retry); retry = setTimeout(() => { if (!dead) flush(); }, 4000);
    }
    drawBar();
    if (state.conflict) drawPanel();
    if (pending) { pending = false; flush(); }
  }

  /** Nothing may go to the cart until the latest change is on the server. A save that is out is waited for until it answers —
   *  up to twenty seconds — instead of a fixed 0.9 s: a save that took 2.5 s was called a failure while it was working, the customer
   *  was told «مقدرناش نحفظ» and the cart closed on them (REVIEW item 4). The two tries with a breath between them are for a save
   *  that answered with a failure: one tap on the cart never becomes a burst of twenty-five saves. */
  async function savedUpToDate() {
    const until = Date.now() + 20_000;
    while (inflight && Date.now() < until) await new Promise((ok) => setTimeout(ok, 100));
    if (state.conflict) return false;
    for (let i = 0; i < 2; i++) {
      if (!inflight && !dirty && !state.saveFailed) return true;
      if (!inflight) await flush();
      if (state.conflict) return false;
      if (i === 0) await new Promise((ok) => setTimeout(ok, 600));
    }
    return !inflight && !dirty && !state.saveFailed;
  }

  // ---------------------------------------------------------------- the preview and the cart
  const preview = el('section', { class: 'pv', hidden: true });
  addKids(root, preview);

  // whether the words lie on the drawing is found by looking at the two together, which takes a moment: the preview is on the screen
  // meanwhile, and is drawn again when there is something to say. «أضف للسلة» waits for the look when the settings make it a stop
  const looked = new Map(); // face → { key, ids }
  let looking = null;
  const faceKey = (f) => vkey(f.v.id, f.id), docOf = (f) => (histories.get(faceKey(f)) || hist).doc;
  const lookedAt = (f) => { const one = looked.get(faceKey(f)); return one && one.key === JSON.stringify(docOf(f).objs) ? one.ids : null; };
  function lookOver(faces) {
    const over = rules.warn && rules.warn.over, left = over === 'off' || (config.shape && config.shape.single) || steps ? [] : faces.filter((f) => !lookedAt(f));
    if (!left.length || looking) return;
    looking = (async () => {
      let news = false;
      for (const f of left) {
        const doc = docOf(f), ids = await onDrawing(doc, { w: f.a.w, h: f.a.h }, tplOf, { art: artOf, artBox, fonts, dir }).catch(() => new Set());
        if (dead) return;
        looked.set(faceKey(f), { key: JSON.stringify(doc.objs), ids }); if (ids.size) news = true;
      }
      looking = null;
      if (news && state.step === 'preview') drawPreview();
    })();
  }

  function drawPreview() {
    preview.hidden = state.step !== 'preview';
    ed.hidden = state.step === 'preview';
    if (state.step !== 'preview') { setKids(preview, ); return; }
    // every face the design has is shown, one after another with «1 من 13» and the two arrows (REVIEW point 19): the customer
    // approves the whole design, not the page that happened to be open
    // every face of every version (REVIEW-P3-fix1 point 7): with two versions the customer was approving the two of them while the
    // preview showed the open one only. The row runs version by version, and each step says whose it is.
    const faces = variants.flatMap((v) => v.order.map((id) => ({ v, id: String(id) })).map((one) => {
      const a = areas.find((x) => String(x.id) === one.id);
      return a ? { ...one, a } : null;
    })).filter(Boolean);
    const at = Math.min(Math.max(0, state.pvAt || 0), Math.max(0, faces.length - 1));
    state.pvAt = at;
    const pick = faces[at] || { v: activeVariant(), id: String(area.id), a: area };
    const shown = pick.a;
    const doc = (histories.get(vkey(pick.v.id, shown.id)) || hist).doc;
    // the alerts (P5, decision 53): what is wrong on the paper, and the way to fix it. What the template itself gives comes along, so
    // «untouched» is the same set of objects and «الكلام الجاهز» the template's own words, not a guess
    const inkOf = (o) => inkBox(o, fonts, dir), asked = [T('emptyText')];
    const notesAt = (d0, a0, sure = null) => { const row = a0.first ? tplOf(a0.first) : null, its = (d0.objs || []).map((o) => o.k === 'art' && tplOf(o.tpl)).filter(Boolean); return notesForSheet({ rules, doc: d0, area: { ...a0, safe: config.limits && config.limits.safe }, px: sizes, ink: inkOf, onart: sure,
      samples: asked.concat([row, ...its].filter(Boolean).flatMap((x) => (x.objs || []).filter((o) => o.k === 'text').map((o) => (typeof o.t === 'string' ? o.t : (o.t && (o.t[lang] || o.t.ar)) || '')))),
      pristine: row ? D.applyTemplate(D.newDoc({ area: { w: a0.w, h: a0.h } }), row).objs : null,
      shape: { ...(config.shape || {}), first: a0.first || null, fonts: (config.fonts || []).map((f) => f.id), dpi: config.shape && config.shape.dpi } }); };
    // every face of every version is looked at, not the one on the screen alone: what stops the order stops it from any page, as in
    // the prototype (decision 53). The team that fixes a design is told and never stopped, as in the prototype
    const all = (faces.length ? faces : [pick]).flatMap((f) => { const h = histories.get(vkey(f.v.id, f.id)) || (f === pick ? hist : null);
      return h ? notesAt(h.doc, f.a, lookedAt(f)).map((x) => ({ ...x, level: review === 'team' ? 'warning' : x.level, f })) : []; });
    // what the customer read and went past, on every face: it goes with the confirmation, for the reviewer
    state.notes = all.map(({ f, ...x }) => ({ ...x, area: f.id }));
    // the version's own name on the step: its choices in the customer's language («أسود · رجالي · L»), as the page's chips do
    const versionName = (one = pick.v) => {
      if (variants.length < 2) return '';
      const parts = [];
      for (const f of fields) {
        const val = one.opts?.[f.key];
        if (val == null || val === '' || val === '1' || val === false) continue;
        const list = f.choicesBy && f.by ? (f.choicesBy[one.opts[f.by]] || []) : (f.choices || []);
        const found = list.find((c) => String(c.value) === String(val));
        parts.push(found ? ((lang === 'en' ? found.en : found.ar) || String(val)) : String(val));
      }
      return parts.join(' · ') || T('variantN', variants.findIndex((v) => v.id === one.id) + 1);
    };
    const faceName = (f) => [(lang === 'en' ? f.a.en : f.a.ar) || T('faceOf'), versionName(f.v)].filter(Boolean).join(' · ');
    const shot = el('div', { class: 'shot' });
    const pvMonth = Number(shown.page);
    const pvLayout = config.shape && config.shape.layout;
    const pvSvg = renderSvg(doc, { w: doc.w, h: doc.h, shape: shown.shape || 'rect' }, drawOpts('pv'));
    // the preview shows the sheet the customer gets, the month and the design in the picture's own rectangle (review of 09f046c2, point 1)
    if ((pvLayout === 'under' || pvLayout === 'beside') && Number.isFinite(pvMonth)) addKids(shot, sheetNode(pvMonth, pvLayout, lang, pvSvg, true));
    else shot.innerHTML = pvSvg;
    // «المج 3D»: a mug is shown round, and every other product flat (P5). The 3D is the page's own transform, with no WebGL: where the
    // browser cannot turn a box in space, the flat picture is what it gets — the same design, never a broken one
    // the product's own plain picture, with the design where it is printed on it (its place is marked in the settings)
    if (shown.pic && !(config.shape && config.shape.mug)) {
      const engraved = config.shape && config.shape.print === 'engrave';
      const wrap = el('div', { class: 'onpic' + (engraved ? ' engrave' : '') });
      wrap.innerHTML = onPicture(shown.pic, engraved ? renderSvg({ ...doc, bg: null }, { w: doc.w, h: doc.h, shape: shown.shape || 'rect' }, drawOpts('pic')) : pvSvg);
      setKids(shot, wrap);
    }
    const mugShape = !!(config.shape && config.shape.mug);
    const canTurn = typeof CSS !== 'undefined' && CSS.supports && CSS.supports('transform-style', 'preserve-3d');
    if (mugShape) {
      // the mug itself: the body, the rim and the handle, with the design on its face — and «شوفه مسطّح» for the sheet as it prints
      if (state.mug3d !== false) state.mug3d = true;
      if (state.mug3d) {
        const wrap = el('div', { class: 'roundbox on' + (config.shape.print === 'engrave' ? ' engrave' : '') });
        wrap.innerHTML = mugSvg(pvSvg);
        setKids(shot, wrap);
      }
      const toggle = el('button', { type: 'button', class: 'btn line roundtoggle', text: state.mug3d ? T('flat') : T('round') });
      toggle.onclick = () => { state.mug3d = !state.mug3d; drawPreview(); };
      addKids(shot, toggle);
    } else if (shown.pic) { /* drawn above */
    } else if (config.shape && config.shape.print === 'engrave' && config.shape.draw === 'cup') {
      // a cup: the glass drawn here, the design etched into its face (his review of 11:10 PM — the etching has to read on the cup)
      const wrap = el('div', { class: 'engraved oncup' });
      const face = el('div', { class: 'roundface' });
      face.innerHTML = cupSvg(renderSvg({ ...doc, bg: null }, { w: doc.w, h: doc.h, shape: shown.shape || 'rect' }, drawOpts('eng')));
      wrap.append(face);
      setKids(shot, wrap);
    } else if (config.shape && config.shape.print === 'engrave') {
      // a cup, a glass, a pen: the design is cut into the product, not printed on paper — shown dark on the product's own picture
      // the sheet's own colour is not engraved, only the design's marks are: the drawing is made again with no background, and it is
      // multiplied onto the product's white — dark where the laser cuts, nothing where it does not
      const wrap = el('div', { class: 'engraved' });
      const face = el('div', { class: 'roundface' });
      face.innerHTML = renderSvg({ ...doc, bg: null }, { w: doc.w, h: doc.h, shape: shown.shape || 'rect' }, drawOpts('eng'));
      wrap.append(face);
      setKids(shot, wrap);
    }
    // the step the prototype shows before the cart: «شكله عاجبك؟», the product and the template it came from, the sentence that
    // fixes the copy, and «أضف للسلة · السعر» closed until the customer ticks it (REVIEW item 13). The picture stays big beside them
    if (build) {
      const keep = el('button', { class: 'btn gold', type: 'button', text: build.names.save }); keep.onclick = () => build.save(hist.doc);
      const again = el('button', { class: 'btn line', type: 'button', text: T('keepEditing') }); again.onclick = () => { state.step = 'design'; drawAll(); };
      setKids(preview, el('div', { class: 'pvwrap' }, shot, el('section', { class: 'pvs' }, el('h1', { text: build.names.title }), el('p', { class: 's', text: build.names.note }), keep, again)));
      return;
    }
    const art = doc.objs.find((x) => x.k === 'art' && x.over !== true);
    const tpl = art ? tplOf(art.tpl) : null;
    const price = priceNow();
    const label = review ? T(review === 'team' ? 'saveTeam' : 'sendReview') : price ? T('toCart') + ' · ' + T('price', price) : T('toCart');
    const box = el('input', { type: 'checkbox', id: 'ok' });
    const go = el('button', { class: 'btn gold', type: 'button', text: label, 'aria-disabled': 'true' });
    // ticking the sentence only lets the button go: nothing is rebuilt under the customer's finger
    box.onchange = () => { state.confirmed = box.checked; go.setAttribute('aria-disabled', String(!box.checked)); };
    state.confirmed = false;
    const side = el('section', { class: 'pvs' });
    // «قبل ما تكمّل»: the alerts of the whole design, what stops the order first, each with the way to fix it (P5). One that stops holds
    // the cart back until it is fixed; a warning is the customer's to go past. «صلّحها» opens the face the alert is about.
    const goTo = (f) => { if (f.v.id !== state.variant) switchVariant(f.v.id); if (String(f.id) !== String(area.id)) goArea(f.id); };
    const change = (note, make) => { const h = histories.get(vkey(note.f.v.id, note.f.id)); const next = h && make(h.doc, note.f.a); if (!next) return; h.push(next); state.sel = null; commit(); drawAll(); };
    const one = (d, id) => { const next = D.clone(d); return [next, (next.objs || []).find((x) => x && x.id === id)]; };
    const open = (note, tab, sel) => { state.step = 'design'; state.tab = tab; goTo(note.f); if (sel) state.sel = note.id; drawAll(); };
    const fixers = {
      clamp: (note) => change(note, (d, a) => fixNote(note, d, { ...a, safe: config.limits && config.limits.safe }, inkOf)),
      words: (note) => open(note, 'text', true),
      photos: (note) => open(note, 'photo'),
      photo: (note) => open(note, 'photo', true),
      templates: (note) => open(note, 'tpl'),
      bigger: (note) => change(note, (d) => { const [next, o] = one(d, note.id); if (!o) return null; o.z = Math.max(Number(o.z) || 0, 2); return next; }),
      font: (note) => change(note, (d) => { const [next, o] = one(d, note.id); if (!o) return null; o.f = (config.fonts || [])[0]?.id; return next; }),
    };
    // several faces: the same alert on many of them is one line that names them, in the prototype's own words
    const groups = new Map();
    for (const note of all) { const k = faces.length > 1 ? [note.k, note.level, note.t || ''].join('|') : note; const g = groups.get(k); if (g) { if (!g.at.includes(note.f)) g.at.push(note.f); } else groups.set(k, { ...note, at: [note.f] }); }
    const lines = [...groups.values()].sort((a, b) => (b.level === 'error') - (a.level === 'error'));
    const where = (at) => { if (faces.length < 2) return ''; const names = at.map(faceName), sep = lang === 'en' ? ', ' : '، ';
      return ' (' + (at.length === faces.length && at.length > 2 ? T('allFaces') : names.length > 4 ? names.slice(0, 3).join(sep) + T('andMore', names.length - 3) : names.join(sep)) + ')'; };
    const notesList = lines.length ? el('div', { class: 'notes', role: 'status' },
      ...lines.map((note) => el('div', { class: 'note ' + (note.level === 'error' ? 'bad' : 'warn') },
        el('p', { text: noteText(note, lang, Number(config.shape && config.shape.letters)) + where(note.at) }),
        el('button', { type: 'button', class: 'btn line', text: (FIX_TEXT[lang] || FIX_TEXT.ar)[note.fix] || (lang === 'en' ? 'Fix it' : 'صلّحها'),
          onclick: () => { fixers[note.fix]?.(note); } })))) : null;
    const blocked = all.some((note) => note.level === 'error');
    // what a press on the closed button says: one line, however many times it is pressed
    let told = null;
    const say = (text) => { if (told) told.remove(); told = el('p', { class: 'err', role: 'alert', text }); addKids(side, told); };
    go.onclick = () => {
      // the preview is the last screen before the cart, so the gate and the questions are asked again here: a design that came back to
      // this screen from an older state does not reach «أضف للسلة» (P5, the design group's point 3). Not by redrawing from inside the
      // preview — that is the page's own recursion, and it left the screen empty.
      if (gateShut()) { state.step = 'design'; drawAll(); return; }
      if (unanswered()) { state.step = 'questions'; drawAll(); return; }
      if (blocked) { side.querySelector('.note.bad .btn')?.focus(); return; } // the line above the button says what to do
      if (!state.confirmed) { say(T('mustConfirm')); return; }
      if (looking && rules.warn && rules.warn.over === 'stop') { looking.then(() => { if (go.isConnected) goToCart(go, price); }); return; } // still being looked at: drawn again means there is something to read first
      goToCart(go, price);
    };
    const back = el('button', { class: 'btn line', type: 'button', text: T('keepEditing') });
    back.onclick = () => { state.step = 'design'; drawAll(); };
    // the face's name, «1 من 13», and the two arrows — a product with one face has none of it
    const pager = faces.length > 1 ? el('div', { class: 'pvf' },
      el('span', { class: 'num', text: T('ofFaces', at + 1, faces.length) }),
      el('b', { text: faceName(pick) }),
      el('button', { type: 'button', class: 'btn line', 'aria-label': T('prev'), text: T('prev'), disabled: at === 0,
        onclick: () => { state.pvAt = Math.max(0, at - 1); drawPreview(); } }),
      el('button', { type: 'button', class: 'btn line', 'aria-label': T('next'), text: T('next'), disabled: at === faces.length - 1,
        onclick: () => { state.pvAt = Math.min(faces.length - 1, at + 1); drawPreview(); } })) : null;
    // «ننسخ التصميم ده على الباقي؟» — the question comes with the preview when the product takes the same design on every piece and
    // the faces do not all carry it yet (REVIEW point 17). «انسخ» puts the open face on the rest; «سيبهم» leaves each piece as it is
    const differs = copyAll && state.order.some((id) => {
      const h = histories.get(vkey(state.variant, id));
      return h && String(id) !== String(shown.id) && JSON.stringify(D.toServer(h.doc).objs) !== JSON.stringify(D.toServer(doc).objs);
    });
    const ask = differs && state.copyAsk !== false ? el('div', { class: 'ask' },
      el('p', { class: 's', text: T('copyAsk') }),
      el('div', { class: 'acts' },
        el('button', { type: 'button', class: 'btn green', text: T('copyYes'), onclick: () => { goArea(shown.id); copyToRest(); drawPreview(); } }),
        el('button', { type: 'button', class: 'btn line', text: T('copyNo'), onclick: () => { state.copyAsk = false; drawPreview(); } }))) : null;
    addKids(side, 
      el('h1', { text: T('happyWith') }),
      pager,
      ask,
      el('div', { class: 'pinfo' },
        el('b', { text: (config.product && config.product.name) || '' }),
        el('span', { class: 'tname cut', text: tpl ? (tpl[lang] || tpl.id) : T('fromScratch') }),
        el('span', { class: 'no num', text: 'D-' + (design.no || '') })),
      notesList,
      // something stops it: the prototype's own sentence stands where the customer's agreement is asked for
      ...(blocked ? [el('p', { class: 'mustn', role: 'status', text: T('fixFirst') })]
        : [el('label', { class: 'check' }, box, el('span', { text: (rules.sure && rules.sure[lang]) || T('confirm') })), el('p', { class: 's', text: T('confirmNote') })]),
      go,
      back,
    );
    setKids(preview, el('div', { class: 'pvwrap' }, shot, side));
    lookOver(faces);
  }

  // The design's own picture, for the cart line, the order and the email (P7). The page draws it with the same file the print file
  // uses — raster.js — so what the customer sees in the cart is what will be printed, Arabic shaping and all. 600 pixels across the
  // face: enough for a line in a cart and a picture in an email, small enough to upload on a phone. Best effort on purpose: a picture
  // that failed to upload must not stop a sale, and the line still says its number and its variant without it.
  async function uploadPicture(v = null) {
    try {
      // the design's first face, not the document's own box: a mug's document is bigger than its print area
      const of = v || activeVariant(), id = of.order[0], h0 = histories.get(vkey(of.id, id));
      const one = h0 ? h0.doc : hist.doc;
      const row = areas.find((a) => String(a.id) === String(h0 ? id : area.id)) || areas[0] || {};
      const face = { w: Number(row.w) || one.w, h: Number(row.h) || one.h, shape: row.shape || 'rect' };
      // 600 pixels across the face exactly, whatever the face's width is: the dpi is worked out from it, not rounded to a whole number
      const dpi = Math.max(96, 600 / (Number(face.w) / 25.4));
      let plan = paintPlan(one, face, { dpi, fonts, dir, art: artOf, artBox, photos });
      // the picture is 600 across whatever the face's own width works out to: the dpi is corrected once, against the width the plan
      // really produced, so no rounding anywhere leaves a cart line with a picture that is 597 or 775
      if (plan.width !== 600 && plan.width > 0) plan = paintPlan(one, face, { dpi: (dpi * 600) / plan.width, fonts, dir, art: artOf, artBox, photos });
      const { blob } = await rasterBlob(plan);
      if (!blob || !(blob.size > 0) || blob.size > 2 * 1024 * 1024) return false;
      const started = await previewStart({ bytes: blob.size, ...(v ? { key: v.id } : {}) });
      if (!started.ok || !started.data || !started.data.url) return false;
      const sent = await uploadFile(started.data.url, blob, { 'content-type': 'image/png', 'x-upsert': 'true' });
      if (!sent || sent.ok === false) return false;
      const done = await previewDone({ path: started.data.path, ...(v ? { key: v.id } : {}) });
      return !!(done && done.ok);
    } catch { return false; }
  }

  async function goToCart(btn, price = null) {
    const label = btn.textContent;
    btn.setAttribute('aria-disabled', 'true'); btn.textContent = T(review ? 'sending' : 'adding');
    const ok = await savedUpToDate();
    if (!ok) {
      btn.removeAttribute('aria-disabled'); btn.textContent = label;
      addKids(preview, el('p', { class: 'err', role: 'alert', text: state.conflict ? T('conflictText') : state.rateLimited ? T('busyNow') : T('saveFailed') }));
      if (state.conflict) drawPanel();
      return;
    }
    if (review) await uploadPicture(); // the confirmation closes an order's design, so its picture goes first
    const c = await confirmDesign({ version: state.version, notes: state.notes || [] });
    // the picture goes up before the cart asks for its lines: the line carries it, so it has to be there first
    if (c.ok && !review) await uploadPicture();
    if (!c.ok) { btn.removeAttribute('aria-disabled'); btn.textContent = label; addKids(preview, el('p', { class: 'err', role: 'alert', text: c.status === 429 ? T('busyNow') : T('saveFailed') })); return; }
    if (review) { if (sent) sent(review === 'team'); return; }
    const r = await cart();
    if (!r.ok) { btn.removeAttribute('aria-disabled'); btn.textContent = label; addKids(preview, el('p', { class: 'err', role: 'alert', text: T('failed') })); return; }
    // a design in several versions is a line for each: every line shows its own version
    if (r.keys && r.keys.length) await Promise.all(variants.filter((v) => r.keys.includes(v.id)).map((v) => uploadPicture(v)));
    leave(r.url);
  }

  // ---------------------------------------------------------------- the keys
  host.addEventListener('keydown', (e) => {
    // a key pressed inside a box belongs to the box: the arrows in a line of words moved the design instead of the cursor, and the
    // box lost the focus the customer was typing in (REVIEW item 8)
    const box = e.target;
    if (box && box.closest && box.closest('input,textarea,select,[contenteditable=""],[contenteditable="true"]')) return;
    const mod = e.ctrlKey || e.metaKey;
    if (mod && (e.key === 'z' || e.key === 'Z')) {
      e.preventDefault();
      if (state.step === 'design' && !design.locked) { if (e.shiftKey) redo(); else undo(); }
      return;
    }
    if (e.key === 'Escape' && state.sel) { e.preventDefault(); select(null); return; } // Escape closes the selection, not the popup around us
    if (state.sel && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key) && state.step === 'design') {
      e.preventDefault();
      const d = D.clone(hist.doc), obj = d.objs.find((x) => x.id === state.sel);
      if (!obj || stays(obj)) return;
      const step = e.shiftKey ? 5 : 1;
      // each press is its own step, so «تراجع» walks the moves back one at a time (REVIEW item 4)
      D.moveObj(d, obj.id, obj.x + (e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0), obj.y + (e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0));
      hist.end(); hist.push(d); commit();
    }
  });

  // ---------------------------------------------------------------- start
  drawAll();
  if (empty) scheduleSave();
  if (Object.keys(photos).length) pictureSizes(photos).then((l) => {
    if (dead) return;
    Object.assign(sizes, l);
    drawStage(); drawAreas();
    // a box the customer is already typing in stays where it is
    if (state.step === 'preview') drawPreview(); else if (!panel.contains(document.activeElement)) drawPanel();
  });
  addEventListener('resize', () => { if (!dead) drawStage(); });
  return {
    drawAll, state, commit, select,
    get doc() { return hist.doc; },
    destroy() { dead = true; clearTimeout(timer); clearTimeout(retry); removeEventListener('resize', drawStage); },
  };
}
