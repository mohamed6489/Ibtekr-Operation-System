// editor: the customer's screen, laid out as the closed prototype has it (page/app.js and page/any.js there): a column of tabs and a panel
// beside the board on a computer, the tabs as a bottom bar and the panel under the board on a phone; the album's first screen, the
// questions, and the preview that says «شكله عاجبك؟» — in the prototype's own words, in both languages.
// The drawing is render.js and the document is doc.js; this file is only the screen.
import { API } from './config.js';
import { coverBox, renderSvg, safeArt, seenOn, shapePath, textPlan, wordsLook } from './render.js';
import { draw, loadFonts, loadPictures, paintPlan, pictureSizes } from './raster.js';
import { skin } from './skin.js';
import { MUG_SIDES, SIDES, angles, first, mugOf, paint, show } from './turn.js';
import * as D from './doc.js';
import { getToken } from './turnstile.js';
import { boxOf, fixNote, isUntouched, notesForSheet, noteText, safeOf, words } from './notes.js';
import { inkBox, onDrawing } from './legible.js';
import { layAnswers, objOf } from './answers.js';
import { filled, layPage } from './story.js';
import { askBox, sorter, toaster, zoomView } from './ui.js';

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
/** The design as it wraps round a cup: the flat drawing cut into thin upright strips, each squeezed by the cosine of its angle and
 *  placed on the circle, so the print follows the body instead of sitting on it as a flat card. */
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

/** A cup that is engraved (P5), where the product has no picture of its own: the glass is drawn here, with the customer's design etched into
 *  its face in the product's own ink — the same drawing the printer gets. */
function cupSvg(designSvg, id = 'cup', { w = 620, h = 460 } = {}) {
  const face = { x: 96, y: 120, w: 330, h: 190 };
  const wrapped = wrapArt(designSvg, face, 0.82, id);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" role="img" class="cupart">
  <defs>
    ${wrapped.filter}
    <clipPath id="${id}face"><rect x="${face.x}" y="${face.y}" width="${face.w}" height="${face.h}" rx="6"/></clipPath>
    <linearGradient id="${id}glass" x1="0" x2="1">
      <stop offset="0" stop-color="#a8bcb7"/><stop offset=".16" stop-color="#cfdedb"/>
      <stop offset=".5" stop-color="#e2ece9"/><stop offset=".84" stop-color="#ccdcd8"/><stop offset="1" stop-color="#a3b8b3"/>
    </linearGradient>
    <linearGradient id="${id}light" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#fff" stop-opacity=".75"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/>
    </linearGradient>
  </defs>
  <path d="M 66 96 L 90 392 Q 92 410 110 410 L 410 410 Q 428 410 430 392 L 454 96 Z" fill="url(#${id}glass)" stroke="#9db2ad" stroke-width="3"/>
  <ellipse cx="260" cy="96" rx="194" ry="25" fill="#d8e5e2" stroke="#9db2ad" stroke-width="3"/>
  <ellipse cx="260" cy="100" rx="176" ry="18" fill="#bfd0cc"/>
  <g class="frost">${wrapped.art}</g>
  <path d="M 104 110 L 118 386" stroke="#fff" stroke-opacity=".55" stroke-width="16" stroke-linecap="round"/>
  <rect x="66" y="96" width="388" height="90" fill="url(#${id}light)"/>
</svg>`;
}

/** The whole sheet as the page shows it: the month's part, and the design inside the picture's own rectangle. `wide`: as wide as what holds
 *  it — in the row of pages, in the preview — and not measured for the board. */
function sheetNode(m, layout, lang, designSvg, wide) {
  const g = MONTH_SHEET[layout] || MONTH_SHEET.under;
  const sheet = el('div', { class: 'sheet' });
  if (wide) sheet.style.width = '100%';
  sheet.style.aspectRatio = `${g.sheet.w}/${g.sheet.h}`;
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
  cup: 'M5 9h11v7a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4zM16 11h2a2 2 0 0 1 0 5h-2M8 3v3M12 3v3',
  hand: 'M18 11v-1a2 2 0 0 0-4 0M14 10V9a2 2 0 0 0-4 0v1M10 9.5V4a2 2 0 0 0-4 0v10M18 11a2 2 0 1 1 4 0v3a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.9-6-2.3l-3.6-3.6a2 2 0 0 1 2.8-2.8L7 15',
  sort: 'M7 4v16M7 4L4 7M7 4l3 3M17 20V4M17 20l-3-3M17 20l3-3', next: 'M15 5l-7 7 7 7',
  item: 'M8 4l-5 4 3 4 2-1.4V20h8v-9.4L18 12l3-4-5-4a4 4 0 0 1-8 0z', frame: 'M4 4h16v16H4zM8 8h8v8H8z',
  art: 'M4 20c0-3 1-5 3-5s3 1 3 3-2 3-6 2zM9.5 15.5L19 5a1.8 1.8 0 0 1 2.6 2.6L11.5 17',
  right: 'M4 6h16M10 12h10M4 18h16', center: 'M4 6h16M7 12h10M4 18h16', left: 'M4 6h16M4 12h10M4 18h16',
  lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3', grip: 'M9 6h.01M9 12h.01M9 18h.01M15 6h.01M15 12h.01M15 18h.01',
};

// the palette's own two gradients (the prototype's), kept here rather than in the sheet: a sheet may only use the system's tokens
const SHADE = 'linear-gradient(to top,#000,transparent),linear-gradient(to right,#fff,var(--hue))';
const HUES = 'linear-gradient(to right,red,#ff0 16.6%,lime 33.3%,cyan 50%,blue 66.6%,#f0f 83.3%,red)';

/** Everything the screen needs, and nothing else: the words, the product's own configuration, the design, and how to save it. */
const round2 = (v) => Math.round(v * 100) / 100, round4 = (v) => Math.round(v * 1e4) / 1e4;
const HEX = /^#[0-9a-f]{6}$/i, isDark = (h) => parseInt(h.slice(1, 3), 16) * 0.3 + parseInt(h.slice(3, 5), 16) * 0.59 + parseInt(h.slice(5, 7), 16) * 0.11 < 130;
/** A number typed on either keyboard. */
const digits = (s) => String(s).replace(/[٠-٩]/g, (c) => '٠١٢٣٤٥٦٧٨٩'.indexOf(c)).replace(/[^\d.]/g, '');
/** Several pieces seen together, where the prototype stands them: [across, down, turned] on a sheet 1600 wide. */
const TOGETHER = { 2: { h: 0.66, at: [[440, 500, 0], [1130, 520, 0]], wide: (r) => 520 / Math.max(1, 0.62 / r) }, 4: { h: 0.78, at: [[450, 320, -7], [1120, 300, 5], [480, 930, 4], [1150, 910, -6]], wide: (r) => 545 / Math.max(1, 1 / r) } };
/** A picture the page may read the pixels of: one of ours, or one that is on this page already. The store's are shown and nothing more. */
const readable = (src) => /^(data|blob):/.test(src) || src.startsWith(new URL(API).origin + '/');
/** A picture, ready to be drawn. */
const pictureAt = (src) => new Promise((ok) => { const i = new Image(); if (/^https:/.test(src) && readable(src)) i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });

export function mount(host, o) {
  const { t, lang, config, design, save, confirmDesign, photoStart, photoDone, photoRemove, photoRestore, uploadFile, cart, leave, openLatest, previewStart, previewDone, review = null, asked = null, sent = null, look = null, build = null, aiPreview = null } = o;
  // what the page listens to outside its own nodes is taken off with it
  const off = new AbortController(), onWindow = (kind, fn, more) => addEventListener(kind, fn, { ...more, signal: off.signal });
  // the settings' own rules, and what is on the page for this design alone (closed by the team since) is drawn and not offered
  const rules = config.rules || {}, offered = (l) => (l || []).filter((x) => !x.hid);
  const MIMES = { JPG: 'image/jpeg', PNG: 'image/png', WebP: 'image/webp' }, kinds = (Array.isArray(rules.types) && rules.types.length ? rules.types : Object.keys(MIMES)).filter((k) => MIMES[k]);
  const accept = kinds.map((k) => MIMES[k]).join(',');
  const dir = lang === 'en' ? 'ltr' : 'rtl';
  const areas = config.areas || [];
  let area = areas.find((a) => a.id === design.area) || areas[0];
  // «أسئلة»: the product is designed by answering, not by drawing
  const steps = !!(config.shape && config.shape.steps);
  const tplOf = (id) => (config.templates || []).find((x) => x.id === id) || null;
  /** The template a sheet was made from: the sheet says it, and one kept before it did has it on its drawing. */
  const madeFrom = (doc) => doc.tpl || (doc.objs.find((o) => o.k === 'art' && o.over !== true) || {}).tpl || null;
  // a new design opens on its templates, not on an empty board: every face and page on its own first one, and the first of them on the
  // product's. The words it opens with are the customer's to change, and this first copy is saved like any other change
  const firstTpl = (a) => tplOf(a.first) || (a === areas[0] ? (config.templates || [])[0] : null) || null;
  const freshDoc = (a) => { const doc = D.newDoc({ area: a }), tpl = steps ? null : firstTpl(a); if (tpl) D.applyTemplate(doc, tpl); return doc; };

  const empty = !(design.doc && (Array.isArray(design.doc.objs) || Array.isArray(design.doc.areas) || Array.isArray(design.doc.variants)));
  // The document, read once into the shape the page works in (P3-fix1, points 3/4/5): a list of variants, each with its own choices
  // and its own sheets in its own page order. The old shapes still open — a v1 document is one variant with one sheet, a v2 document
  // is one variant with a sheet per area in the order it was saved.
  const savedVariants = Array.isArray(design.doc?.variants) ? design.doc.variants
    // a design that was never saved starts on the product's own choices (REVIEW-P3-fix1 point 6): white, men's, L — never an
    // empty size on the way to the cart
    : [{ id: 'v1', opts: design.doc?.opts ?? { ...((config.shape && config.shape.opts) || {}) }, order: Array.isArray(design.doc?.areas) ? design.doc.areas.map((x) => String(x.id)) : null,
      areas: Array.isArray(design.doc?.areas) ? design.doc.areas : (design.doc && Array.isArray(design.doc.objs) ? [{ id: String(areas[0]?.id ?? 'a1'), w: design.doc.w, h: design.doc.h, bg: design.doc.bg, tpl: design.doc.tpl, objs: design.doc.objs }] : []) }];
  const variants = savedVariants.map((v, i) => ({
    id: String(v.id || 'v' + (i + 1)),
    opts: { ...(v.opts && typeof v.opts === 'object' ? v.opts : {}) },
    order: (Array.isArray(v.order) && v.order.length ? v.order.map(String) : areas.map((a) => String(a.id))).filter((id) => areas.some((a) => String(a.id) === id)),
    sheets: Array.isArray(v.areas) ? v.areas : [],
  }));
  if (!variants.length) variants.push({ id: 'v1', opts: {}, order: areas.map((a) => String(a.id)), sheets: [] });
  const vkey = (vid, aid) => vid + '|' + aid;
  const histories = new Map();
  for (const v of variants) for (const a of areas) {
    const sheet = v.sheets.find((x) => String(x.id) === String(a.id));
    let doc;
    if (sheet) doc = { v: 1, w: sheet.w || a.w, h: sheet.h || a.h, bg: sheet.bg || null, ...(sheet.tpl ? { tpl: sheet.tpl } : {}), objs: (sheet.objs || []).map((o) => ({ ...o })) };
    else if (areas.length === 1 && design.doc && Array.isArray(design.doc.objs)) doc = { ...design.doc };
    else doc = empty ? freshDoc(a) : D.newDoc({ area: a });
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
  /** A version's own name: its choices in the customer's language («أسود · رجالي · L»), and «نسخة 2» only where there is nothing to name it by. */
  const variantName = (v, i = variants.indexOf(v)) => fields.filter((f) => !f.check).map((f) => { const c = valueOf(f, v.opts || {}); return c ? say(c) || String(c.value) : ''; }).filter(Boolean).join(' · ') || T('variantN', i + 1);

  let hist = histories.get(vkey(variants[0].id, area.id)) || histories.values().next().value;
  // a design that was never saved is version 0 (not 1): the first save has to match the row the server made
  const startVersion = Number.isInteger(design.version) ? design.version : 0;
  const state = { tab: null, occ: null, sel: null, zoom: 1, step: 'design', version: startVersion, savedAt: 0, conflict: false, saveFailed: false, confirmed: false, lastBg: null, rateLimited: false, said: null, saidBad: false, snapX: false, snapY: false, gateOpen: design.doc?.gate === true, variant: (typeof design.doc?.active === 'string' && variants.some((v) => v.id === design.doc.active) ? design.doc.active : variants[0].id), order: [], pvAt: 0 };
  state.order = activeVariant().order;
  const photos = { ...(design.photos || {}) }; // asset id → href, for the pictures this design already has
  /** One of two languages, and the Arabic where the other is not written. */
  const say = (x) => (lang === 'en' ? x.en : x.ar) || x.ar || '';
  // the product's own choices, rows of its settings: its colours, who it is for, the sizes that follow, and a printed side that costs more.
  // They are the open version's, always, and are kept with the document so the maker reads them beside the file
  const fields = (Array.isArray(config.shape?.fields) ? config.shape.fields : [])
    .filter((f) => f && f.key && ((Array.isArray(f.choices) && f.choices.length) || (f.choicesBy && Object.keys(f.choicesBy).length) || f.check));
  const multi = !!(config.shape && config.shape.multi); // one design, several versions of it at once
  const optsOf = () => activeVariant().opts;
  /** What a row offers now: the sizes are the ones of who it is for. */
  const listOf = (f, opts) => (f.choicesBy && f.by ? f.choicesBy[opts[f.by]] || [] : f.choices || []);
  const valueOf = (f, opts) => listOf(f, opts).find((c) => String(c.value) === String(opts[f.key] ?? ''));
  /** The rows that follow this one: a value the new list does not have becomes its third, or its last where it is shorter. */
  const follow = (opts, key) => { for (const f of fields) if (f.by === key && listOf(f, opts).length && !valueOf(f, opts)) { const l = listOf(f, opts); opts[f.key] = String(l[Math.min(2, l.length - 1)].value); } };
  /** The price on the page: the product's own, and what every version's choices and printed sides add to it. The store prices the cart. */
  function priceNow() {
    const base = Number(config.product && config.product.price) || 0;
    const one = (opts) => fields.reduce((n, f) => n + (f.check ? (String(opts[f.key] ?? '') === '1' ? Number(f.add) || 0 : 0) : Number((valueOf(f, opts) || {}).price) || 0), base);
    return variants.reduce((n, v) => n + one(v.opts || {}), 0) || null;
  }
  // every area of a product of questions carries one, and the answers are kept with the document (opts). An answer is printed on its
  // question's own page — or, when the question says so (`on`), with the others on the one place the product has. A page is open only when
  // something was answered on it, and the first one always is
  const questions = steps ? areas.filter((a) => a && a.question && a.page).map((a) => ({ q: a.question, key: a.page, on: areas.find((x) => String(x.id) === String(a.question.on)) || a })) : [];

  const answerOf = (key) => { const v = optsOf()[key]; return typeof v === 'string' ? v : ''; };
  /** What a question asks for, box by box: its own, and the ones beside it («من مين؟», «ولد ولا بنت؟»). */
  const boxesOf = (one) => [{ ...one.q, key: one.key }, ...(Array.isArray(one.q.more) ? one.q.more : [])];
  const answered = (key) => answerOf(key).trim() !== '';
  const has = (one) => boxesOf(one).some((b, i) => (!i || b.kind !== 'choice') && answered(b.key));
  const openPages = () => [...new Set(questions.filter((one, i) => i === 0 || has(one)).map((one) => String(one.on.id)))];
  /** The first question the product must have answered and has not (-1: none): the preview and the cart wait for it. */
  const missing = () => questions.findIndex((one) => one.q.need && !answered(one.key));
  const unanswered = () => missing() >= 0;
  /** How many photos the product wants before its pages open, and whether they are shut: defined here, above the top bar, because the
   *  preview button asks them and it is drawn before the album's own section is reached (the page showed nothing at all when the
   *  question came before its answer). */
  function gateNeed() { return Number(config.shape && config.shape.gate) || 0; }
  function shutGate() { return gateNeed() > 0 && !state.gateOpen && review !== 'team'; }
  // a face that opens with a choice is in the design only while the choice says so — at the first draw too (the back of a t-shirt)
  if (areas.some((a) => a.opt)) syncAreas();
  // the page opens on the version that was open, and on a face that is open in it
  if (!state.order.map(String).includes(String(area.id))) area = areas.find((a) => String(a.id) === String(state.order[0])) || area;
  hist = histories.get(vkey(state.variant, String(area.id))) || hist;
  let qi = 0;
  const sizes = {}; // asset id → {w, h} of the photo as this browser shows it: where it sits behind its place, and «small for this size»
  let timer = 0, retry = 0, dead = false, inflight = false, pending = false, dirty = false, drag = null;

  const T = (k, ...a) => { const v = t[k]; return typeof v === 'function' ? v(...a) : v; };
  const fonts = (config.fonts || []).map((f) => ({ id: f.id, family: f.family || f.id, weight: f.weight || 400 }));
  const familyOf = (id) => fonts.find((f) => f.id === id)?.family || id || 'Cairo';
  const photoHint = (each = false) => T('photoRule', Math.round(((config.limits && config.limits.maxBytes) || 20 * 1024 * 1024) / (1024 * 1024)), kinds, each);
  // the drawing of a template, and the part of it that sits over the photo; a template's own units come with it
  const artOf = (id, over) => { const one = tplOf(id); return one ? (over ? (one.over || '') : (one.art || '')) : ''; };
  const artBox = (id) => { const one = tplOf(id); return one && one.size ? one.size : null; };
  const drawOpts = (prefix) => ({ art: artOf, artBox, photos, sizes, fonts, dir, prefix, look: lookNow() });
  // engraved, or sewn: its words look it on every picture of the product (js/render.js)
  const engraved = !!(config.shape && ['engrave', 'cut'].includes(config.shape.print)), lookNow = (v = activeVariant()) => wordsLook(config.shape, (v.opts || {}).color);
  const groundOf = (v = activeVariant()) => seenOn(config.shape, (v.opts || {}).color), onGround = (node, v) => { node.style.setProperty('--paper', groundOf(v)); return node; };
  // «صورة بس»: the place is the product's own, and the hand moves the picture behind it. «اسم بس» has its name and nothing else. Neither
  // is copied, ordered or taken off — the prototype's `lock`
  const single = !!(config.shape && config.shape.single), onlyPhoto = !!(config.shape && config.shape.name === 'photo'), locked = onlyPhoto || single;
  // a calendar, an album, a game of cards: photos are given to it in one go, and laid over its places in their order
  const pages = !!(config.shape && config.shape.pages);
  // «العميل يقدر»: what the template keeps from the customer. The team building one is held by nothing
  const heldAs = (o) => (build || !o ? null : o.hold || null);
  // a template's own drawing is not carried; the picture the team is putting on one is, until it is saved into it
  const loose = (o) => !!build && !!o && o.k === 'art' && build.carries(o);
  const stays = (o) => !!heldAs(o) || (onlyPhoto && !!o && o.k === 'frame') || (!!build && !!o && o.k === 'art' && !loose(o));
  /** What of a picture is left outside its place, in millimetres: how far it can walk behind it. */
  const roomOf = (o) => { const b = coverBox(o.w, o.h, sizes[o.p], o.zm); return { x: b.w - o.w, y: b.h - o.h }; };
  // the words the customer wrote himself, not the ones a template (or «ضيف كلام») brought
  const wordsOf = (x) => ((x && x.objs) || []).filter((o) => o.k === 'text').map((o) => (typeof o.t === 'string' ? o.t : (o.t && (o.t[lang] || o.t.ar)) || ''));
  const brought = new Set([T('emptyText'), ...(config.templates || []).flatMap(wordsOf)].map(words));
  const isOwn = (o) => !!words(o.t) && !brought.has(words(o.t));
  /** A product of one thing has it in the hand from the start, and never lets go of it: the panel is that thing's. */
  const rest = () => { if (build || !locked) return null; const l = hist.doc.objs.filter((o) => o.off !== true && (single ? o.k === 'text' : o.k === 'frame' || o.k === 'photo')); return l.length && (single || l.length === 1) ? l[0].id : null; };

  // ---------------------------------------------------------------- the shell
  const root = el('div', { class: 'shell' });
  const bar = el('header', { class: 'bar' });
  const ed = el('div', { class: 'ed', role: 'main' });
  const tabs = el('div', { class: 'tabs', role: 'tablist', 'aria-label': T('toolsLabel') });
  const panel = el('section', { class: 'panel', role: 'tabpanel' });
  const stage = el('section', { class: 'stage' });
  // what the product calls itself on the page's buttons: its own two names from its row, never a name written here
  const shortName = () => { const it = (config.shape && config.shape.it) || []; return it.length ? String((lang === 'en' ? it[1] || it[0] : it[0]) || '') : ''; };
  const previewLabel = () => { const n = lang === 'en' ? '' : shortName(); return n ? T('previewThing', n) : T('previewItem'); };
  // the hand drawn beside the design is the mug's own: a product whose row does not say so has none
  const isMug = () => !!(config.shape && config.shape.mug), magic = isMug() && config.shape.draw === 'magic'; // black until something hot is in it
  // «المنتج بيلف»: the board is the print laid flat, and over it the product turns with the design on it — its own picture, or a mug
  // drawn here when it has none (js/turn.js)
  const spin = (config.shape && config.shape.turn) || null, turns = !steps && (isMug() || !!spin), thingWord = isMug() ? 'mugWith' : 'thingWith';
  const live = el('div', { class: 'live', hidden: !turns }), liveCv = turns ? el('canvas', { width: 1300, height: 760, role: 'img', 'aria-label': T(thingWord) }) : null;
  // the board itself stays in the page's own direction, so «مساحة الأمان» starts at the start of its line; only the drawing inside it is
  // laid out left to right
  const board = el('div', { class: 'board' });
  const holder = el('div', { class: 'm', dir: 'ltr' });
  const edge = el('div', { class: 'fr', 'aria-hidden': 'true' }), margin = el('div', { class: 'sb' });
  const sideA = el('span', { class: 'side start' }), sideB = el('span', { class: 'side end' });
  const selBox = el('div', { class: 'sel', hidden: true });
  // the two thin green lines the prototype draws while a thing is lined up with the middle of the area
  const guideX = el('div', { class: 'guide v', hidden: true }), guideY = el('div', { class: 'guide h', hidden: true });
  const pluses = el('div', { class: 'pluses' });
  addKids(board, holder, edge, margin, sideA, sideB, selBox, pluses, guideX, guideY);
  const tools = el('div', { class: 'tools', role: 'toolbar' });
  // the pieces, faces or pages of the product: a picture of each, in the customer's own order, and the one being designed marked
  const strip = el('div', { class: 'areas', role: 'tablist', 'aria-label': T('parts') });
  // the versions of one design, over the picture: a chip for each
  const vars = el('div', { class: 'vars', role: 'group', 'aria-label': T('yourChoices'), hidden: true });
  // the whole screen, for the questions and for the album before its photos
  const qs = el('section', { class: 'bk quiz', hidden: true }), gateEl = el('section', { class: 'bk gate', hidden: true });
  // «رتّب الصفحات»: every page at once, to drag or to move with the arrows
  const arrange = el('dialog', { class: 'arrange', 'data-scroll': '', 'aria-label': T('arrangePages') });
  addKids(stage, gateEl, qs, vars, live, board, strip, tools);
  ed.classList.toggle('turns', turns);
  addKids(ed, tabs, panel, stage);
  addKids(root, bar, review === 'edit' && asked ? el('p', { class: 'asked', role: 'note' }, el('b', { text: T('weAsked') + ': ' }), asked) : null, ed, arrange);
  setKids(host, root);
  const toast = toaster(root);
  const zoomer = () => zoomView({ icons: [icon(ICON.minus), icon(ICON.plus)], names: [T('zoomOut'), T('zoomIn'), T('fit')], label: T('zoom') });
  const nameOf = (a) => say(a) || a.side || String(a.id);
  /** The faces a version is made of now, in its own order. */
  const facesOf = (v = activeVariant()) => v.order.map((id) => areas.find((a) => String(a.id) === String(id))).filter(Boolean);
  /** A line with numbers in it: each keeps its own direction, so «1 من 4» is not read the other way round. */
  const counted = (line, tag = 'b') => String(line).split(/(\d+)/).map((x, i) => (i % 2 ? el(tag, { class: 'num', text: x }) : x)).filter(Boolean);
  /** A line with a name in it, the name in bold. */
  const strong = (line, name) => { const at = String(line).lastIndexOf(name); return at < 0 || !name ? [line] : [line.slice(0, at), el('b', { text: name }), line.slice(at + name.length)].filter(Boolean); };

  // ---------------------------------------------------------------- the product's own picture
  const looks = new Map(); // a picture and a place on it → what is done to the design there
  /** The product's picture in the colour a version is made in: a colour with a picture of its own shows every place that is on the
   *  product's first picture in it, and the others keep theirs. */
  function inColour(a, v) {
    const f = fields.find((x) => x.key === 'color'), one = f && a.pic.url === (areas[0].pic || {}).url && (f.choices || []).find((c) => String(c.value) === String((v.opts || {}).color ?? ''));
    return (one && one.pic) || a.pic.url;
  }
  /** The part of a picture that takes the print, and the shade that falls on it (js/skin.js), read once. On a picture that may not be read
   *  the design is simply laid. */
  function lookOf(url, p) {
    const key = [url, p.x, p.y, p.bw, p.bh].join('|'), src = (c) => (c ? c.toDataURL() : null);
    if (!looks.has(key)) looks.set(key, !readable(url) ? Promise.resolve({}) : pictureAt(url).then((img) => { const k = img ? skin(img, [p.x * 100, p.y * 100, p.bw * 100, p.bh * 100]) : {}; return { mask: src(k.mask), shade: src(k.shade) }; }).catch(() => ({})));
    return looks.get(key);
  }
  /** A place on the product's own picture, as it is in the settings: the design where it is printed, cut to the product and under its
   *  shade. → the node, and `put(svg)` for the design on it. */
  function thingOf(a, v = activeVariant()) {
    const p = a.pic, url = inColour(a, v), dsg = el('div', { class: 'dsg' }), ds = el('div', { class: 'ds' }, dsg), pct = (n) => (n * 100).toFixed(3) + '%', pic = (src, cls) => el('img', { src, class: cls, alt: '', draggable: false });
    Object.assign(dsg.style, { left: pct(p.x), top: pct(p.y), width: pct(p.bw), height: pct(p.bh) });
    const node = el('div', { class: 'thing' }, pic(url), ds);
    node.style.aspectRatio = p.w + '/' + p.h;
    lookOf(url, p).then(({ mask, shade }) => { if (mask) for (const k of ['maskImage', 'webkitMaskImage']) ds.style[k] = `url(${mask})`; if (shade) addKids(node, pic(shade, 'shade')); });
    return { node, key: a.id + '|' + url, put: (svg) => { dsg.innerHTML = svg; const n = dsg.firstElementChild; if (n) n.setAttribute('preserveAspectRatio', 'none'); return n; } };
  }
  /** The product's own line over the agreement; one the team added says what its kind says. */
  const ownLine = () => { const s = config.shape || {}; return (s.note && s.note[lang]) || T(magic ? 'lineMagic' : s.name === 'pages' || gateNeed() ? 'linePages' : 'lineAny'); };
  const flat = (a, doc, prefix, bare = false) => renderSvg(bare ? { ...doc, bg: null } : doc, { w: doc.w, h: doc.h, shape: a.shape || 'rect' }, drawOpts(prefix));
  /** What is drawn on it: an engraving has no colour of its own under it. */
  const faceOn = (a, doc, prefix) => flat(a, doc, prefix, engraved && !!a.pic);
  /** The design alone on the screen is as its place is cut: a circle, or an outline of its own. */
  const cutTo = (svg, a) => { if (svg && a.shape && a.shape !== 'rect') svg.classList.add(a.shape === 'circle' ? 'round' : 'outline'); return svg; };
  /** The month a page of a calendar is, where the product prints one beside the design. */
  const monthOf = (a) => { const l = config.shape && config.shape.layout, m = Number(a.page); return (l === 'under' || l === 'beside') && Number.isFinite(m) ? { l, m } : null; };
  /** A page as it is in the product: under the light that falls on it, in the open book or on the box, with a piece of chocolate under every
   *  letter where the row says so. An Arabic book opens from the right. */
  function leafNode(a, prefix) {
    const f = a.question.page.leaf, flip = !!f.flip && lang !== 'en', pct = (n) => (n * 100).toFixed(3) + '%', src = (n, k) => new URL(`../img/steps/${String(n).replace(/[^a-z0-9-]/g, '')}-${k}.webp`, import.meta.url).href;
    const pic = (n, k) => el('img', { src: src(n, k), alt: '', draggable: false }), at = (node, x, y, w, h) => { Object.assign(node.style, { left: pct(x), top: pct(y), width: pct(w), ...(h ? { height: pct(h) } : {}) }); return node; };
    const sheet = (cls) => at(el('div', { class: 'pg ' + cls }), flip ? 1 - f.x - f.bw : f.x, f.y, f.bw), low = sheet('low'), high = sheet('high');
    const node = el('div', { class: 'leaf' + (flip ? ' flip' : '') }, pic(f.pic, 'u'), low, f.matt ? null : pic(f.pic, 'o'), ...(f.over || []).map((o) => at(pic(o.pic, 'u'), o.x, o.y, o.w, o.h)), high);
    node.style.aspectRatio = f.w + '/' + f.h;
    return { node, put: (doc, more = '') => {
      const objs = doc.objs, cut = objs.findIndex((o) => o.k !== 'art'), n = cut < 0 ? objs.length : cut, t = f.tile;
      low.innerHTML = n ? flat(a, { ...doc, bg: null, objs: objs.slice(0, n) }, prefix + 'l') : '';
      high.innerHTML = flat(a, { ...doc, bg: null, objs: objs.slice(n) }, prefix + 'h');
      if (more) high.firstElementChild.insertAdjacentHTML('beforeend', more);
      if (t) setKids(low, ...objs.filter((o) => o.k === 'text').map((o) => { const x = o.x / doc.w * 100 - t.cw / 2, y = o.y / doc.w * 100 - t.ch / 2, c = at(el('i', { class: 'tile' }), x / 100, y / 100, t.cw / 100, t.ch / 100); Object.assign(c.style, { backgroundImage: `url("${src(t.pic, 'u')}")`, backgroundSize: `${pct(t.w / t.cw)} ${pct(t.h / t.ch)}`, backgroundPosition: `${pct((x - t.x) / (t.w - t.cw))} ${pct((y - t.y) / (t.h - t.ch))}` }); return c; }));
      if (f.wall && doc.bg) { const w = el('i', { class: 'wall' }); w.style.borderColor = doc.bg; low.prepend(w); }
    } };
  }
  /** One place of the product with its design on it, as wide as whatever holds it: its picture where it has one, the calendar's sheet, a cup
   *  drawn here, or the design alone. → the node, and `put(doc)` for the design on it. */
  function pieceOf(a, v, prefix) {
    const node = el('div', { class: 'pgbox' }), ratio = (r) => node.style.setProperty('--ra', String(round4(r))), cal = monthOf(a);
    if (cal) { const g = MONTH_SHEET[cal.l]; ratio(g.sheet.w / g.sheet.h); return { node, put: (doc) => setKids(node, sheetNode(cal.m, cal.l, lang, flat(a, doc, prefix), true)) }; }
    if (a.question && a.question.page && a.question.page.leaf) { const on = leafNode(a, prefix), f = a.question.page.leaf; ratio(f.w / f.h); setKids(node, on.node); return { node, put: on.put }; }
    if (a.pic) { const on = thingOf(a, v); ratio(a.pic.w / a.pic.h); setKids(node, on.node); return { node, put: (doc) => on.put(faceOn(a, doc, prefix)) }; }
    if (engraved && config.shape.draw === 'cup') { ratio(620 / 460); return { node, put: (doc) => { node.innerHTML = cupSvg(flat(a, doc, prefix, true), prefix + 'cup'); } }; }
    onGround(node, v);
    return { node, put: (doc) => { ratio(doc.w / doc.h); node.innerHTML = flat(a, doc, prefix, engraved); cutTo(node.firstElementChild, a); } };
  }
  const minis = new Map();
  /** The same, kept: in the row of faces, in the pages put in order, on the album's first screen, in the preview. It is drawn again only when
   *  what is on that face is another thing. */
  function mini(where, a, v = activeVariant()) {
    const h = histories.get(vkey(v.id, String(a.id)));
    if (!h) return null;
    const key = [where, v.id, a.id, a.pic ? inColour(a, v) : ''].join('|'), doc = h.doc, at = JSON.stringify(doc) + Object.keys(sizes).length;
    let one = minis.get(key);
    if (!one) minis.set(key, one = { ...pieceOf(a, v, where + '-' + v.id + '-' + a.id), at: null });
    if (one.at !== at) { one.at = at; one.put(doc); }
    return one.node;
  }
  /** What words start in: the engraving's one colour, the first thread, or what can be read on the product — cream on a dark one. */
  function inkOn(place) {
    const s = config.shape || {}, sewn = ['sew', 'embroider'].includes(s.print) && (s.threads || [])[0], f = fields.find((x) => x.key === 'color'), hex = f && HEX.test(String(optsOf().color ?? '')) ? String(optsOf().color) : null, bg = hist.doc && hist.doc.bg;
    if (s.ink || sewn) return s.ink || sewn;
    return (bg ? isDark(bg) : hex ? isDark(hex) : place.pic && place.pic.dark) ? '#FFF7EF' : '#2E2A1B';
  }

  // ---------------------------------------------------------------- it turns
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // where the small one stands: a mug a little to its side, so its handle is seen
  const small = { u: spin ? 0.5 : 0.62, goal: spin ? 0.5 : 0.62, run: 0, tex: null, wait: 0, again: false, cost: 0 };
  let thing = null, handled = false, drawn = new Map(); // the product itself, once it is here; whether a hand has turned it; the pictures of the last drawing
  const come = !turns ? null : (async () => {
    const a = areas[0], img = spin ? await pictureAt(spin.url) : await first().catch(() => null);
    thing = !img ? null : spin ? { img, box: spin.box, face: spin.face, around: spin.around, w: a.w, h: a.h } : mugOf(a, magic ? 'magic' : 'white');
    if (!dead && thing) drawLive();
    if (thing && !spin) setTimeout(() => { if (!dead) angles().then(() => { if (!dead) paintLive(); }, () => {}); }, 1200); // its other sides, once the page itself is up
    return thing;
  })();
  /** The print laid flat, `px` across: the drawing the print file is made with, so what goes round the product is what is printed. */
  async function laid(doc, a, px, look = null) {
    const plan = paintPlan(doc, { w: a.w, h: a.h, shape: a.shape || 'rect' }, { dpi: px * 25.4 / a.w, fonts, dir, art: artOf, artBox, photos, look });
    await loadFonts(plan);
    const got = await loadPictures(plan, Object.fromEntries(drawn)), used = plan.ops.flatMap((o) => [o.href, o.svg]);
    drawn = new Map([...got].filter(([k]) => used.includes(k)));
    return draw(document.createElement('canvas'), plan, got);
  }
  const paintLive = () => { if (thing && small.tex) paint(liveCv, thing, small.tex, { u: small.u, z: 1.02 }); };
  /** The small one follows the board, no faster than this browser draws it. */
  function drawLive() {
    if (!turns) return;
    if (small.wait) { small.again = true; return; }
    small.wait = setTimeout(async () => {
      small.again = false;
      const t0 = performance.now(), c = thing && state.step === 'design' ? await laid(hist.doc, area, 1200).catch(() => null) : null;
      small.cost = performance.now() - t0; small.wait = 0;
      if (dead) return;
      if (c) { small.tex = c; paintLive(); }
      if (small.again) drawLive();
    }, Math.max(30, small.cost * 1.5));
  }
  /** The small mug turns to what is being changed on it. */
  function faceLive(o) {
    if (!isMug() || !thing) return;
    let g = o ? 0.5 + (o.x / area.w - 0.5) * thing.w / thing.around : 0.62;
    g = Math.abs(g - 0.5) < 0.1 ? 0.62 : Math.min(0.76, Math.max(0.24, g));
    if (Math.abs(g - small.goal) < 0.004) return;
    small.goal = g;
    const my = ++small.run, from = small.u, t0 = performance.now();
    if (calm) { small.u = g; paintLive(); return; }
    const go = (t) => { if (dead || my !== small.run) return; const k = Math.min(1, Math.max(0, (t - t0) / 420)); small.u = from + (g - from) * (1 - (1 - k) ** 3); paintLive(); if (k < 1) requestAnimationFrame(go); };
    requestAnimationFrame(go);
  }
  // «لفّه بإيدك», until a hand has turned it once
  const hint = () => (handled ? null : el('div', { class: 'spin', 'aria-hidden': 'true' }, el('span', {}, icon(ICON.hand)), el('b', { text: T('turnIt') })));
  const taken = () => { handled = true; for (const n of root.querySelectorAll('.spin')) n.classList.add('gone'); };
  if (turns) {
    addKids(live, el('p', { text: T(magic ? 'onWarm' : isMug() ? 'onMug' : 'onThing') }), liveCv, hint());
    let hand = null;
    liveCv.onpointerdown = (e) => { small.run++; taken(); hand = [e.clientX, small.u]; liveCv.setPointerCapture(e.pointerId); };
    liveCv.onpointermove = (e) => { if (hand) { small.u = hand[1] - (e.clientX - hand[0]) / 520; paintLive(); } };
    liveCv.onpointerup = liveCv.onpointercancel = () => { hand = null; };
  }
  /** The board is as high as the print laid flat needs, and the product takes the rest of the stage. */
  function fitBoard() {
    if (!turns) return;
    const tall = (n) => (n.hidden ? 0 : n.offsetHeight), free = stage.clientHeight - tall(tools) - tall(vars) - tall(strip), s = getComputedStyle(board), pad = (...l) => l.reduce((n, k) => n + parseFloat(s[k]), 0);
    const h = Math.max(90, Math.min((Math.min(stage.clientWidth, 980) - pad('paddingLeft', 'paddingRight')) * hist.doc.h / hist.doc.w + pad('paddingTop', 'paddingBottom'), Math.max(free - 150, free * 0.75)));
    board.style.height = Math.round(h) + 'px';
    live.style.visibility = free - h < 46 ? 'hidden' : '';
  }
  /** The product turning with the design on it, big, in the preview: kept while the screen is drawn again round the same design. */
  let round = null;
  const still = () => { if (round && round.it) round.it.stop(); round = null; };
  function roundOf(v, a, doc) {
    const key = vkey(v.id, a.id) + JSON.stringify(doc);
    if (round && round.key === key) return round;
    still();
    const box = el('div', { class: 'turnbox' }, hint()), views = el('div', { class: 'views' }), one = round = { key, it: null, heat: magic ? 0 : 1, box, foot: el('div', { class: 'heat' }) };
    if (magic) warm(one, views);
    addKids(views, ...(isMug() ? MUG_SIDES : SIDES).map(([to, k]) => el('button', { type: 'button', class: 'btn line', text: T(k), onclick: () => { if (one.it) one.it.turn(to); } })));
    addKids(one.foot, views);
    box.addEventListener('pointerdown', taken, true);
    // no WebGL: the photographs stay, turned by hand, and the customer is told
    const plain = () => { if (round === one) toast(T('no3d')); };
    Promise.all([come, laid(doc, a, 1800).catch(() => null)]).then(([t, c]) => { if (dead || round !== one || !t || !c) return; one.it = show(box, t, c, { label: T(thingWord), heat: one.heat, solid: () => import('./mug3d.js'), plain }); });
    return one;
  }
  /** The magic mug comes black: it is warmed by hand, or by pouring the tea — by itself once, a moment after the preview opens. */
  function warm(one, views) {
    const bar = el('input', { type: 'range', min: '0', max: '1', step: '0.01', value: '0', 'aria-label': T('heatOf') });
    let run = 0, touched = false;
    const heat = (v) => { one.heat = v; bar.value = String(v); if (pv) pv.shot.classList.toggle('cold', v < 0.3); if (one.it) one.it.heat(v); };
    const pour = () => { const my = ++run; let t0 = 0; heat(0); const go = (t) => { if (my !== run || round !== one) return; t0 = t0 || t; const v = Math.min(1, (t - t0) / 3200); heat(v); if (v < 1) requestAnimationFrame(go); }; if (calm) heat(1); else requestAnimationFrame(go); };
    bar.oninput = () => { touched = true; run++; heat(Number(bar.value)); };
    addKids(one.foot, el('div', { class: 'row' }, el('b', { text: T('cold') }), bar, el('b', { text: T('hot') })));
    addKids(views, el('button', { type: 'button', class: 'btn green', onclick: () => { touched = true; pour(); } }, icon(ICON.cup), T('pour')));
    setTimeout(() => { if (round === one && !touched && !one.heat) pour(); }, 1500);
  }

  // ---------------------------------------------------------------- the board
  // the design itself on the screen: the element the marks over the board are measured from (the board may sit inside a bigger sheet)
  let designEl = null, under = null, onBoard = null;
  // the rows over and under the board come and go (another version, the faces): it is drawn again in the room that is left
  let boardAt = '';
  const boardNow = () => holder.offsetWidth + ' ' + holder.offsetHeight;
  const fits = new ResizeObserver(() => { if (!dead && state.step === 'design' && !board.hidden && holder.offsetHeight && boardNow() !== boardAt) drawStage(); });
  fits.observe(holder);
  function drawStage() {
    const doc = hist.doc, cal = monthOf(area);
    fitBoard(); drawLive(); boardAt = boardNow();
    if (cal) {
      // the calendar is a sheet bigger than the design: the design sits in the picture's own place and the month takes the rest
      const g = MONTH_SHEET[cal.l].sheet, sheet = sheetNode(cal.m, cal.l, lang, flat(area, doc, 'stage'), false);
      designEl = sheet.querySelector('.dsg > svg');
      setKids(holder, sheet); onBoard = { node: sheet, w: g.w, h: g.h };
    } else if (area.pic) {
      // the product itself is under the design while it is made; its picture stays while only the design changes
      const next = thingOf(area);
      if (!under || under.key !== next.key || under.node.parentNode !== holder) { under = next; setKids(holder, under.node); }
      designEl = under.put(faceOn(area, doc, 'stage')); onBoard = { node: under.node, w: area.pic.w, h: area.pic.h };
    } else {
      onGround(holder).innerHTML = flat(area, doc, 'stage');
      designEl = cutTo(holder.firstElementChild, area); onBoard = { node: designEl, w: doc.w, h: doc.h };
    }
    sizeStage(); drawOverlays();
    // its own small picture in the row, a moment behind the hand
    clearTimeout(thumbAt); thumbAt = setTimeout(() => { if (!dead && !strip.hidden) mini('th', area); }, 120);
  }
  let thumbAt = 0;
  /** As big as the board holds it, and as many times that as the customer asked for: only then has the board bars to go round it with. */
  function sizeStage() {
    if (!onBoard || !onBoard.node) return;
    const { node, w, h } = onBoard, k = Math.min(Math.max(120, holder.offsetWidth) / w, Math.max(80, holder.offsetHeight) / h) * state.zoom;
    node.style.width = Math.max(60, Math.floor(w * k)) + 'px'; node.style.height = Math.max(20, Math.floor(h * k)) + 'px';
    board.classList.toggle('zoomed', state.zoom > 1);
  }
  /** Nearer or further, round what is picked, else round the middle of the board — or where the fingers or the mouse are. */
  function setZoom(z, x = null, y = null) {
    const to = Math.min(4, Math.max(1, Math.round(z * 100) / 100)), r = designEl && designEl.getBoundingClientRect(), v = holder.getBoundingClientRect();
    if (to === state.zoom || !r || !r.width) return;
    const o = to > state.zoom && x == null ? hist.doc.objs.find((q) => q.id === state.sel) : null, sx = x ?? v.left + v.width / 2, sy = y ?? v.top + v.height / 2;
    const fx = o ? o.x / hist.doc.w : (sx - r.left) / r.width, fy = o ? o.y / hist.doc.h : (sy - r.top) / r.height;
    state.zoom = to; sizeStage();
    const q = designEl.getBoundingClientRect();
    holder.scrollLeft += q.left + fx * q.width - sx; holder.scrollTop += q.top + fy * q.height - sy;
    drawOverlays(); drawTools();
  }

  /** A line along the print area's own shape, `r` of the board: each stroke is [colour, width, dashes]. */
  function lineOn(node, r, strokes, word = null) {
    const w = Math.max(1, Math.round(r.w)), h = Math.max(1, Math.round(r.h)), d = shapePath(area.shape || 'rect', w, h), s = svgEl('svg', { viewBox: `0 0 ${w} ${h}`, 'aria-hidden': 'true' });
    for (const [stroke, wide, dash] of strokes) addKids(s, svgEl('path', { d, stroke, 'stroke-width': wide, ...(dash ? { 'stroke-dasharray': dash } : {}) }));
    for (const [k, v] of [['left', r.x], ['top', r.y], ['width', w], ['height', h]]) node.style[k] = Math.round(v) + 'px';
    setKids(node, s, word);
  }

  // everything drawn over the board — where the print ends, the safety margin, the two «إيد المج», the «+» on an empty place and the box
  // round what is picked — placed from where the design really is on the screen. It is put back whenever the board is scrolled, so a design
  // shown bigger than its board and its marks travel together
  function drawOverlays() {
    const box = designEl ? designEl.getBoundingClientRect() : null, frame = board.getBoundingClientRect();
    edge.hidden = !(box && config.shape && config.shape.frame); margin.hidden = !box || (onlyPhoto && pages);
    if (box) {
      const at = { x: box.left - frame.left, y: box.top - frame.top, w: box.width, h: box.height };
      if (!edge.hidden) lineOn(edge, at, [['rgba(46,42,27,.55)', 1.5], ['rgba(255,255,255,.95)', 1.5, '6 5']]);
      const safeMm = safeOf({ w: hist.doc.w, h: hist.doc.h, safe: config.limits && config.limits.safe }), inset = Math.round((safeMm / hist.doc.w) * box.width); // the product's own margin
      if (inset < 1) margin.hidden = true;
      const picked = state.sel && hist.doc.objs.find((o) => o.id === state.sel), word = at.h > 90 && at.w > 150 ? el('span', { text: T('safety') }) : null;
      if (!margin.hidden) lineOn(margin, { x: at.x + inset, y: at.y + inset, w: at.w - inset * 2, h: at.h - inset * 2 }, [['rgba(255,255,255,.85)', 1.6], [picked && picked.k === 'text' ? 'rgba(163,39,59,.95)' : 'rgba(0,86,66,.8)', 1.2, '5 5']], word);
      margin.classList.toggle('mid', area.shape === 'circle');
    }
    for (const side of [sideA, sideB]) { side.hidden = !isMug(); side.textContent = isMug() ? T('handle') : ''; }
    drawPluses();
    drawSel();
    // the middle of the design on the screen: the lines that say «you are on the middle» while the hand moves something
    guideX.hidden = !(box && state.snapX);
    guideY.hidden = !(box && state.snapY);
    if (box) {
      guideX.style.left = Math.round(box.left - frame.left + box.width / 2) + 'px';
      guideY.style.top = Math.round(box.top - frame.top + box.height / 2) + 'px';
    }
  }
  holder.addEventListener('scroll', () => { if (!dead) drawOverlays(); }, { passive: true });

  // «+» on every place that has no photo yet: the way to put one there, exactly where the prototype draws it
  function drawPluses() {
    setKids(pluses);
    if (state.step !== 'design' || design.locked) return;
    const b = board.getBoundingClientRect();
    for (const o of hist.doc.objs) {
      if (o.k !== 'frame' || o.p || o.off === true) continue;
      const g = holder.querySelector(`[data-obj="${o.id}"]`);
      if (!g) continue;
      const r = placeOf(o, g);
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

  // the «+» picks that place and asks for the picture at once: one picture, for that place
  let picker = null;
  function pickFor(id) {
    if (build || state.uploading || !TAB_KEYS.includes('photo')) return;
    select(id);
    if (picker) picker.remove();
    picker = fileInput(false, id);
    addKids(root, picker); picker.click();
  }
  /** «ارفع»: what is picked goes to the place it was asked for, or over the empty ones. */
  function fileInput(many, into = null, spread = false) {
    const input = el('input', { type: 'file', accept, multiple: many, hidden: true });
    input.onchange = () => { const files = [...(input.files || [])]; input.value = ''; addPhotos(files, { into, spread }); };
    return input;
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
    faceLive(obj && obj.off !== true ? obj : null);
    if (!g || !obj || obj.off === true) { selBox.hidden = true; return; }
    // where the element really is on the screen: getBoundingClientRect carries the element's own transform, and the box is placed
    // from the board's own left/top in pixels — no inline-start arithmetic with numbers taken from the left
    const r = placeOf(obj, g);
    const b = board.getBoundingClientRect();
    selBox.style.left = Math.round(r.left - b.left) + 'px';
    selBox.style.top = Math.round(r.top - b.top) + 'px';
    selBox.style.width = Math.max(12, Math.round(r.width)) + 'px';
    selBox.style.height = Math.max(12, Math.round(r.height)) + 'px';
    // a picture that is the whole product needs no box round it; what stays where it is has nothing to pull it by, and neither has a name:
    // the hand carries it, and «حجم الكلام» makes it bigger
    selBox.hidden = onlyPhoto && !pages;
    selBox.dataset.for = id;
    setKids(selBox, ...(stays(obj) || single ? [] : [...['nw', 'ne', 'sw', 'se'].map((c) => el('i', { class: 'h ' + c, 'data-handle': c })),
      obj.k === 'art' ? null : el('i', { class: 'h rot', 'data-handle': 'rot', 'aria-hidden': 'true' })].filter(Boolean)));
  }

  /** The tab a thing is changed in: words in «كلام», a picture in «صور». */
  const tabFor = (o) => (!o ? null : o.k === 'text' ? 'text' : build ? o.k : o.k === 'frame' || o.k === 'photo' ? 'photo' : 'layers');
  // picking something on the board opens the tab that changes it, so what is picked and the boxes that change it are on the screen together.
  // From «الطبقات» it stays where it is: that is the tab they are picked in
  const select = (id, open = true) => {
    state.sel = id || rest();
    const want = tabFor(state.sel && hist.doc.objs.find((x) => x.id === state.sel));
    if (open && want && state.tab !== 'layers' && state.tab !== want && TAB_KEYS.includes(want)) { state.tab = want; drawTabs(); }
    drawOverlays(); drawTools(); drawPanel();
  };

  // a tap picks the topmost thing under the finger; a drag moves it
  board.addEventListener('pointerdown', (e) => {
    if (state.step !== 'design' || design.locked || e.button > 0) return;
    // the «+» on an empty place is a button of its own: it asks for the picture and does not start a drag
    if (e.target.closest && e.target.closest('.fplus')) return;
    const handle = e.target.closest && e.target.closest('[data-handle]');
    if (handle && state.sel) {
      const obj = hist.doc.objs.find((x) => x.id === state.sel);
      if (!obj) return;
      drag = { kind: handle.dataset.handle, id: obj.id, moved: false };
      hist.end();
      e.preventDefault();
      return;
    }
    // what is really under the finger: the element itself and its way up to the group that carries the object's name, so a
    // letter inside a line, a picture inside a frame and a shape's own path all pick their own element
    const on = document.elementFromPoint(e.clientX, e.clientY);
    const near = on && on.closest ? on.closest('[data-obj]') : null;
    const objs = hist.doc.objs, of = (id) => objs.find((x) => x.id === id);
    // the template's own drawing is not something the customer picks on the board: it is reached from «الطبقات» alone. Words the team
    // fixed are part of that drawing
    const drawnIn = (o) => !o || (o.k === 'art' && !loose(o)) || heldAs(o) === 'all';
    let hit = near && holder.contains(near) ? near.getAttribute('data-obj') : null;
    if (hit && drawnIn(of(hit))) hit = null;
    if (!hit) {
      // the middle of a line of words is mostly the space between letters, and a shape's middle is its own empty inside: when
      // nothing named is under the finger, the topmost element whose own box holds the point is the one that was touched
      for (const g of [...holder.querySelectorAll('[data-obj]')].reverse()) {
        const id = g.getAttribute('data-obj');
        if (drawnIn(of(id))) continue;
        const r = placeOf(of(id), g);
        if (e.clientX >= r.left - 2 && e.clientX <= r.right + 2 && e.clientY >= r.top - 2 && e.clientY <= r.bottom + 2) { hit = id; break; }
      }
    }
    if (!hit) {
      select(null);
      // a design shown bigger than its board is moved by dragging the empty space round it
      if (state.zoom > 1) { drag = { kind: 'pan', x: e.clientX, y: e.clientY, left: holder.scrollLeft, top: holder.scrollTop, moved: false }; e.preventDefault(); }
      return;
    }
    const obj = of(hit);
    if (!obj) return;
    select(hit);
    // what stays in its place is picked and not carried: on «صورة بس» the hand carries the picture behind it
    if (stays(obj)) {
      drag = onlyPhoto && obj.p ? { kind: 'slide', id: hit, moved: false, x: e.clientX, y: e.clientY, px: obj.px ?? 0.5, py: obj.py ?? 0.5 } : { kind: 'tap', id: hit, moved: false, x: e.clientX, y: e.clientY };
      hist.end();
      e.preventDefault();
      return;
    }
    // free is where the hand has taken it with nothing taken off it: every step of the move adds to it from the pick, and the
    // catching is decided from it
    drag = { kind: 'move', id: hit, moved: false, x: e.clientX, y: e.clientY, last: { x: e.clientX, y: e.clientY }, free: { x: obj.x, y: obj.y } };
    hist.end();
    e.preventDefault();
  });
  onWindow('pointermove', (e) => {
    if (!drag || drag.kind === 'tap') return;
    // the board under a bigger design: the hand moves the design, the design stays where it was drawn
    if (drag.kind === 'pan') { holder.scrollLeft = drag.left - (e.clientX - drag.x); holder.scrollTop = drag.top - (e.clientY - drag.y); return; }
    const p = pointOf(e);
    const doc = D.clone(hist.doc);
    const obj = doc.objs.find((x) => x.id === drag.id);
    if (!obj) return;
    const r = designEl.getBoundingClientRect(), kx = r.width > 0 ? doc.w / r.width : 0, ky = r.height > 0 ? doc.h / r.height : 0;
    if (drag.kind === 'slide') {
      const room = roomOf(obj), by = (d, side, now) => (side > 0.2 ? now - d / side : now);
      const dx = (e.clientX - drag.x) * kx, dy = (e.clientY - drag.y) * ky;
      if (!drag.moved && Math.abs(dx) < 0.2 && Math.abs(dy) < 0.2) return;
      drag.moved = true;
      D.setPhotoView(doc, drag.id, { px: by(dx, room.x, drag.px), py: by(dy, room.y, drag.py) });
      hist.edit(doc); drawStage();
      return;
    }
    if (drag.kind === 'move') {
      // the hand's own movement, step by step: a redraw under the finger never moves the ruler the move is measured with
      const dx = (e.clientX - drag.last.x) * kx, dy = (e.clientY - drag.last.y) * ky;
      drag.last = { x: e.clientX, y: e.clientY };
      if (!drag.moved && Math.abs(dx) < 0.2 && Math.abs(dy) < 0.2) return;
      if (Math.abs(dx) >= 0.01 || Math.abs(dy) >= 0.01) drag.moved = true;
      drag.free.x += dx; drag.free.y += dy;
      // 7 px of the screen from the middle of the width or the height, the way the prototype lines a thing up: inside that the
      // element sits on the middle exactly, and a thin green line says which middle it caught
      let nx = drag.free.x, ny = drag.free.y;
      state.snapX = Math.abs(nx - doc.w / 2) < 7 * kx; if (state.snapX) nx = doc.w / 2;
      state.snapY = Math.abs(ny - doc.h / 2) < 7 * ky; if (state.snapY) ny = doc.h / 2;
      if (single) [nx, ny] = inside(obj, nx, ny);
      D.moveObj(doc, drag.id, nx, ny);
    } else if (drag.kind === 'rot') {
      drag.moved = true;
      // a quarter or half a quarter of the way round is caught when the hand is near it
      const a = Math.atan2(p.y - obj.y, p.x - obj.x) * 180 / Math.PI + 90, near = Math.round(a / 45) * 45;
      D.rotateObj(doc, drag.id, e.shiftKey ? Math.round(a / 15) * 15 : Math.abs(a - near) < 4 ? near : a);
    } else {
      drag.moved = true;
      const w = Math.abs(p.x - obj.x) * 2, h = Math.abs(p.y - obj.y) * 2;
      if (obj.k === 'text') D.resizeObj(doc, drag.id, h, h);
      else D.resizeObj(doc, drag.id, w, h, loose(obj));
    }
    hist.edit(doc);
    drawStage();
  });
  /** A name stays whole on the place it is made for. */
  function inside(o, x, y) {
    const b = boxOf({ ...o, x, y }, inkBox(o, fonts, dir)), W = hist.doc.w, H = hist.doc.h;
    return [x + Math.max(0, -b.l) - Math.max(0, b.r - W), y + Math.max(0, -b.t) - Math.max(0, b.b - H)];
  }
  const endDrag = (e) => {
    if (!drag) return;
    const { moved, id, x, y } = drag;
    drag = null;
    // the lines of the middle go with the hand, whether or not the thing was moved at all
    state.snapX = state.snapY = false;
    drawOverlays();
    hist.end();
    if (moved) { commit(true); return; }
    // a tap on a place that has no photo asks for one
    const o = id && hist.doc.objs.find((q) => q.id === id);
    if (o && o.k === 'frame' && !o.p && e.type === 'pointerup' && x != null && Math.hypot(e.clientX - x, e.clientY - y) < 6) pickFor(o.id);
  };
  onWindow('pointerup', endDrag);
  onWindow('pointercancel', endDrag);
  // two fingers, or Ctrl and the wheel: nearer and further. What one finger had begun is put back
  let pinch = null;
  const gap = (l) => Math.hypot(l[0].clientX - l[1].clientX, l[0].clientY - l[1].clientY), between = (l) => [(l[0].clientX + l[1].clientX) / 2, (l[0].clientY + l[1].clientY) / 2];
  board.addEventListener('touchstart', (e) => {
    if (e.touches.length !== 2 || state.step !== 'design') return;
    e.stopPropagation();
    if (drag && drag.moved && drag.kind !== 'pan') { hist.end(); hist.undo(); stepAt = Math.max(0, stepAt - 1); undoSteps.length = stepAt; drawStage(); }
    drag = null; pinch = { d: gap(e.touches), z: state.zoom };
  }, { capture: true, passive: true });
  board.addEventListener('touchmove', (e) => { if (!pinch || e.touches.length < 2) return; e.preventDefault(); e.stopPropagation(); setZoom(pinch.z * gap(e.touches) / pinch.d, ...between(e.touches)); }, { capture: true, passive: false });
  board.addEventListener('touchend', (e) => { if (e.touches.length < 2) pinch = null; }, { capture: true });
  board.addEventListener('wheel', (e) => { if (!e.ctrlKey || state.step !== 'design') return; e.preventDefault(); setZoom(state.zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1), e.clientX, e.clientY); }, { passive: false });

  // ---------------------------------------------------------------- the header
  const toPage = (step) => { state.step = step; drawAll(); };
  function drawBar() {
    const pre = state.step === 'preview', shop = 'https://ibtekr.club/';
    const back = pre && !build ? el('button', { class: 'ib', type: 'button', 'aria-label': T('toDesign'), title: T('toDesign'), onclick: () => toPage('design') }, icon(ICON.back, 'flip'))
      : el('a', { class: 'ib', href: shop, 'aria-label': T('back'), title: T('back') }, icon(ICON.back, 'flip'));
    const home = el('a', { class: 'home', href: shop, 'aria-label': 'ابتكر' }, el('img', { src: 'img/logo.svg', width: 132, height: 22, alt: '' }));
    const road = el('ol', { class: 'steps' }, ...[0, 1, 2].map((i) => el('li', { text: T('steps')[i], ...(i === (pre ? 1 : 0) ? { 'aria-current': 'step' } : {}) })));
    // «اتحفظ» stands there with its tick from the moment the page opens: a new design is saved at once, and a line that only appears after
    // the first save looks like the design was never kept. In the preview it is there only when it was not
    const status = build || state.conflict ? null
      : state.saveFailed ? el('button', { class: 'saved bad', type: 'button', title: T('saveRetry'), onclick: () => { state.saveFailed = false; state.rateLimited = false; dirty = true; flush(); } }, icon(ICON.warn), el('span', { text: state.rateLimited ? T('busyNow') : T('saveFailed') }))
        : pre ? null : el('span', { class: 'saved' }, icon(ICON.check), el('span', { text: T(inflight ? 'saving' : 'saved') }));
    // «عاين» does not open before the album's pages, and a product of questions has it on its last one
    const next = !pre && !steps && !design.locked && !gateShut() ? el('button', { class: 'btn gold', type: 'button', text: build ? build.names.preview : previewLabel(), onclick: toPreview }) : null;
    bar.classList.toggle('tight', !pre);
    setKids(bar, back, home, el('span', { class: 'sp' }), road, el('span', { class: 'sp' }), status, next);
  }
  /** A face is as it opened: nothing was put on it, written, or moved. */
  function untouched(a) {
    const now = histories.get(vkey(state.variant, String(a.id))).doc, was = freshDoc(a);
    return (now.bg || null) === (was.bg || null) && (was.objs.length ? isUntouched(now, a, { first: null }, was.objs) : !now.objs.length);
  }
  /** «عاين»: several pieces and only one of them designed — the same design is offered to the rest of them first. */
  async function toPreview() {
    if (copyAll && !steps && !build) {
      const l = facesOf(), mine = l.filter((a) => !untouched(a));
      if (l.length > 1 && mine.length === 1) {
        const yes = await askBox({ title: T('copyAsk'), text: T('copyOnly', nameOf(mine[0])), yes: T('copyYes', l.length), no: T('copyNo') });
        if (dead || yes === null) return;
        if (!yes) { goArea(String(l.find((a) => a !== mine[0]).id)); return; }
        goArea(String(mine[0].id)); copyToRest(); toast(T('copied'));
      }
    }
    state.pvAt = 0;
    if (look) look();
    toPage('preview');
  }

  // ---------------------------------------------------------------- the toolbar
  // a tool that cannot be used now is faded and does nothing, the way the prototype fades it
  const ibtn = (name, ic, on, disabled) => {
    const b = el('button', { class: 'ib', type: 'button', 'aria-label': T(name), title: T(name), ...(disabled ? { disabled: true, 'aria-disabled': 'true' } : {}) }, icon(ic, name === 'undo' || name === 'redo' ? 'mir' : ''));
    if (!disabled) b.onclick = on;
    return b;
  };
  /** One way back and one way forward, for the toolbar and for the keyboard. There is one history for the whole design: the page goes to the
   *  face the step was taken on, so the customer sees what changed. A copy, or pages that changed places, are one step of many faces. */
  function walk(back) {
    const at = back ? stepAt - 1 : stepAt, one = undoSteps[at];
    if (!one) return;
    if (one.multi) {
      for (const { h, before, after } of one.multi) {
        // a copy pushed its own step on every face it reached; pages that changed places traded the steps that were already there, so they
        // are put back as they were
        const now = JSON.stringify(h.doc);
        if (back) { if (one.kind === 'copy' && now === JSON.stringify(after) && h.canUndo) h.undo(); else h.replace(before); }
        else if (one.kind === 'copy' && now === JSON.stringify(before) && h.canRedo) h.redo(); else h.replace(after);
      }
    }
    if (one.key !== vkey(state.variant, area.id)) goStep(one);
    if (!one.multi) { if (back ? !hist.canUndo : !hist.canRedo) return; if (back) hist.undo(); else hist.redo(); hist.end(); }
    stepAt = back ? at : at + 1;
    state.sel = rest();
    drawAll(); revivePhotos().then(() => commit(false));
  }
  const undo = () => walk(true), redo = () => walk(false);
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
    // the prototype's own rule: «لقدّام» has nowhere to go on the top layer and «لورا» on the bottom one, «−» stops at 100 %,
    // and a template's drawing is not duplicated from the toolbar
    // one copy of the document for the three answers: `hist.doc` parses the stack on every read, so an element found in one copy is
    // in no other and «لقدّام»/«لورا» were never at their end
    const doc = hist.doc;
    const picked = state.sel ? doc.objs.find((x) => x.id === state.sel) : null;
    const at = picked ? doc.objs.indexOf(picked) : -1;
    const top = at === doc.objs.length - 1, bottom = at === 0, art = Boolean(picked && picked.k === 'art'), kept = heldAs(picked) === 'all';
    setKids(tools,
      ibtn('undo', ICON.undo, undo, stepAt === 0),
      ibtn('redo', ICON.redo, redo, stepAt >= undoSteps.length),
      el('i', { class: 'sep' }),
      ibtn('zoomOut', ICON.minus, () => setZoom(state.zoom - 0.5), state.zoom <= 1),
      el('span', { class: 'num', text: Math.round(state.zoom * 100) + '%' }),
      ibtn('zoomIn', ICON.plus, () => setZoom(state.zoom + 0.5), state.zoom >= 4),
      ...(locked ? [] : [el('i', { class: 'sep' }),
        ibtn('duplicate', ICON.copy, () => { const d = D.clone(hist.doc); const copy = D.duplicateObj(d, state.sel); if (!copy) return; state.sel = copy.id; hist.push(d); commit(); }, !picked || art),
        ibtn('forward', ICON.up, () => { const d = D.clone(hist.doc); D.raise(d, state.sel, 1); hist.push(d); commit(); }, !picked || top),
        ibtn('backward', ICON.down, () => { const d = D.clone(hist.doc); D.raise(d, state.sel, -1); hist.push(d); commit(); }, !picked || bottom),
        ibtn('remove', ICON.trash, () => removeSelected(), !picked || kept)]),
    );
  }

  // ---------------------------------------------------------------- the tabs
  // the tabs this product has: a board that is engraved has no photos and no background, a puzzle has nothing but photos — and it is the
  // product's own row that says so, never its name. «الطبقات» orders words and pictures over each other, so a product that is one thing and
  // nothing else has no such tab — and with one tab there is no column of tabs at all, as in the prototype
  const allowedTabs = new Set((config.shape && config.shape.tools) || ['tpl', 'photo', 'text', 'bg']);
  // a product whose row says `copy` takes the same design on every piece, so the row of faces offers «انسخه على الباقي»
  const copyAll = !!(config.shape && config.shape.copy) && areas.length > 1;
  const TAB_KEYS = build ? build.tabs : [...allowedTabs].filter((k) => k !== 'layers' && T('tabs')[k]).concat(allowedTabs.size > 1 ? ['layers'] : []);
  state.tab = TAB_KEYS[0];
  const TAB_ICON = { ...ICON, tpl: ICON.tpl };
  const tabName = (k) => (build && build.names[k]) || T('tabs')[k];
  ed.classList.toggle('solo', TAB_KEYS.length < 2);
  /** Another tab: what is picked stays in the hand only where that tab changes it, or orders it. */
  function setTab(k) {
    const o = state.sel && hist.doc.objs.find((x) => x.id === state.sel);
    state.tab = k;
    if (o && k !== 'layers' && k !== tabFor(o)) state.sel = rest();
    drawTabs(); drawPanel(); drawOverlays(); drawTools();
  }
  function drawTabs() {
    const had = tabs.contains(document.activeElement);
    tabs.hidden = TAB_KEYS.length < 2;
    setKids(tabs, ...TAB_KEYS.map((k) => el('button', { type: 'button', role: 'tab', 'aria-selected': String(state.tab === k), 'data-tab': k, title: tabName(k), onclick: () => setTab(k) }, icon(TAB_ICON[k]), el('span', { text: tabName(k) }))));
    if (had) tabs.querySelector('[aria-selected=true]')?.focus({ preventScroll: true });
  }

  // ---------------------------------------------------------------- the panels, tab by tab
  function panelTemplates(body) {
    const tpls = offered(config.templates), chip = (id, text) => el('button', { class: 'chip', type: 'button', text, 'aria-pressed': String((state.occ || null) === id), onclick: () => { state.occ = state.occ === id ? null : id; drawPanel(); } });
    // an occasion that has no template for this product has nothing behind it, so it is not offered; «من الأول» is the last one: a board with
    // nothing on it
    addKids(body, el('div', { class: 'chips' }, chip(null, T('allOccasions')), ...(config.occasions || []).filter((o) => tpls.some((x) => (x.occ || []).includes(o.id))).map((o) => chip(o.id, o[lang] || o.id)), chip('blank', T('fromScratch'))));
    const wide = area.w / area.h, grid = el('div', { class: 'tps' + (area.shape === 'circle' ? ' round' : '') });
    grid.style.setProperty('--tw', (wide > 4 ? 280 : wide > 1.25 ? 132 : 92) + 'px');
    /** A template in the panel, on the product's own surface. */
    const tile = (id, name, on, doc, press) => {
      // its name alone, not the words that are drawn on it
      const b = el('button', { class: 'tp', type: 'button', title: name, 'aria-label': name, 'aria-pressed': String(on), 'data-tpl': id, onclick: press });
      b.innerHTML = flat(area, doc, 'tpl-' + id, engraved && !!area.pic);
      if (!doc.bg || engraved) surface(b.firstElementChild);
      return addKids(area.pic ? b : onGround(b), el('span', { text: name }));
    };
    if (state.occ === 'blank') { addKids(body, addKids(grid, tile('blank', T('emptyBoard'), !hist.doc.objs.length, D.newDoc({ area }), () => { hist.end(); hist.push(D.newDoc({ area })); state.sel = rest(); commit(); }))); return; }
    const list = tpls.filter((x) => !state.occ || (x.occ || []).includes(state.occ)), now = hist.doc;
    for (const tpl of list) {
      // each one is shown with the customer's own photos and words in it, which is what a press on it gives (the prototype's `carry`)
      const doc = D.clone(now), on = madeFrom(now) === tpl.id;
      if (!on) D.applyTemplate(doc, tpl, isOwn);
      addKids(grid, tile(tpl.id, tpl[lang] || tpl.id, on, doc, () => {
        const d = D.clone(hist.doc), had = d.objs.filter((o) => o.p).length;
        D.applyTemplate(d, tpl, isOwn); hist.end(); hist.push(d); state.sel = rest(); commit();
        if (d.objs.filter((o) => o.p).length < had) toast(T('photosLeft'));
      }));
    }
    addKids(body, list.length ? grid : el('p', { class: 's', text: T('noTemplates') }));
  }
  /** What the print lies on, under a template that has no ground of its own: that part of the product's picture. */
  function surface(svg) {
    const p = area.pic;
    if (!p || !svg) return;
    Object.assign(svg.style, { backgroundImage: `url("${inColour(area, activeVariant())}")`, backgroundSize: `${100 / p.bw}% ${100 / p.bh}%`, backgroundPosition: `${p.bw < 1 ? p.x / (1 - p.bw) * 100 : 0}% ${p.bh < 1 ? p.y / (1 - p.bh) * 100 : 0}%` });
  }

  /** Pictures onto the empty places, page by page in the order the pages are in. A page that is full is left as the customer arranged it,
   *  and the whole of it is one step of «تراجع». Returns how many found a place. */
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
  /** The photos that are not on this version yet: «رتّب الألبوم» lays these out, and never the same picture twice. */
  function waiting() {
    const on = new Set(state.order.flatMap((id) => (histories.get(vkey(state.variant, String(id)))?.doc.objs || []).map((o) => o.p)));
    return [...livePhotos].filter((id) => !on.has(id));
  }

  /** The button that takes pictures, and under it what it takes. */
  function dropBox(label, small, input, big = false) {
    const up = el('button', { class: 'btn green' + (big ? ' big' : ''), type: 'button', ...(state.uploading ? { 'aria-disabled': 'true' } : {}), onclick: () => { if (!state.uploading) input.click(); } }, icon(ICON.photo), el('span', { text: state.uploading ? T('uploading') : label }));
    return el('div', { class: 'drop' }, up, input, el('small', { text: small }));
  }
  const progress = (line, now, all) => el('div', { class: 'prog' }, el('p', {}, ...counted(line)), el('progress', { max: all, value: Math.min(now, all) }));

  function panelPhotos(body) {
    const sel = hist.doc.objs.find((x) => x.id === state.sel && (x.k === 'frame' || x.k === 'photo')), has = !!(sel && sel.p);
    if (onlyPhoto) addKids(body, prodHead(), facesOf().length > 1 ? el('p', { class: 's' }, ...strong(T('eachSide', nameOf(area)), nameOf(area))) : null);
    if (pages) {
      const all = facesOf().flatMap((a) => histories.get(vkey(state.variant, String(a.id))).doc.objs.filter((x) => x.k === 'frame' && x.off !== true)), full = all.filter((x) => x.p).length;
      if (all.length) addKids(body, progress(T('framesDone', full, all.length), full, all.length));
      if (!has) addKids(body, dropBox(T('uploadAll'), T(facesOf().length > 1 ? 'uploadAllNote' : 'uploadCardsNote'), fileInput(true, null, true)));
    }
    if (has) {
      for (const note of notesAt(hist.doc, area).filter((x) => x.id === sel.id)) addKids(body, el('p', { class: 'note' }, icon(ICON.warn), el('span', { text: noteText(note, lang) })));
      if (onlyPhoto) addKids(body, el('p', { class: 's', text: T('dragPhoto') }));
      addKids(body, ...photoTools(sel));
    }
    if (!pages || has) addKids(body, dropBox(has ? T('replacePhoto') : T('upload'), photoHint(), fileInput(!onlyPhoto, sel ? sel.id : null)));
    addKids(body, photoSaid());
    // a photo the customer deleted leaves «صوري» at once: it is out of the design, so it is not one of the pictures they may put back
    const mine = Object.keys(photos).filter((id) => livePhotos.has(id));
    if (mine.length) addKids(body, el('div', { class: 'f' }, el('span', { text: T(review === 'team' ? 'photosOf' : 'photos') }), el('div', { class: 'pics' }, ...mine.map((id) => {
      const pick = el('button', { type: 'button', class: isSmall(id) ? 'bad' : '', 'aria-label': T('photoLayer'), title: T('addPhoto'), onclick: () => placePhoto(id) });
      pick.style.backgroundImage = `url("${photos[id]}")`;
      return el('span', { class: 'pi' }, pick, el('button', { type: 'button', class: 'x', 'aria-label': T('deletePhoto'), title: T('deletePhoto'), onclick: () => deletePhoto(id) }, icon(ICON.close)));
    }))));
  }
  const isSmall = (id) => !!sizes[id] && Math.min(sizes[id].w, sizes[id].h) < 700;

  // the tools of the picture that is picked, word for word from the prototype: «قرّب الصورة»، «حرّكها يمين وشمال»، «حرّكها فوق وتحت»،
  // و«شكل الإطار» بأربع أشكال
  function photoTools(sel) {
    const live = (patch) => { const d = D.clone(hist.doc); D.setPhotoView(d, sel.id, patch); hist.edit(d); drawStage(); };
    const slider = (label, min, max, value, set) => el('input', { type: 'range', min, max, step: '0.01', value: String(value), 'aria-label': label, dir: 'ltr', oninput: (e) => set(Number(e.target.value)), onchange: () => { hist.end(); commit({ rebuild: false }); } });
    const near = slider(T('zoomPhoto'), 1, 3, Number(sel.zm ?? 1), (v) => { live({ zm: v }); free(); });
    // the picture goes the way the slider goes, so what it shows is the other side of the number the document keeps; a side with nothing
    // left outside the place has nowhere to go
    const x = slider(T('moveX'), 0, 1, 1 - Number(sel.px ?? 0.5), (v) => live({ px: 1 - v })), y = slider(T('moveY'), 0, 1, 1 - Number(sel.py ?? 0.5), (v) => live({ py: 1 - v }));
    const free = () => { const o = hist.doc.objs.find((q) => q.id === sel.id), room = o ? roomOf(o) : { x: 0, y: 0 }; x.disabled = room.x <= 0.2; y.disabled = room.y <= 0.2; };
    free();
    return [...[near, x, y].map((inp) => el('label', { class: 'f range' }, el('span', { text: inp.getAttribute('aria-label') }), inp)),
      sel.k === 'frame' && !stays(sel) ? el('div', { class: 'f' }, el('span', { text: T('frameShape') }), shapeRow((k) => { const d = D.clone(hist.doc); D.setFrameShape(d, sel.id, k); hist.end(); hist.push(d); commit(); }, sel.sh || 'rect')) : null];
  }
  const shapeRow = (press, on = null) => el('div', { class: 'shapes' }, ...D.SHAPES.map((k) => el('button', { type: 'button', 'aria-label': T(k), title: T(k), [on ? 'data-shape' : 'data-place']: k, ...(on ? { 'aria-pressed': String(on === k) } : {}), onclick: () => press(k) }, shapeIcon(k))));
  // the four shapes of a frame, drawn from the same path the design itself is drawn with
  function shapeIcon(k) { const s = svgEl('svg', { viewBox: '-1 -1 32 32', 'aria-hidden': 'true', class: 'sh' }); addKids(s, svgEl('path', { d: shapePath(k, 30, 30) })); return s; }

  /** The product's own choices, as rows: the colours as circles, the sizes that follow, and a printed side that costs more. They are the
   *  «المنتج» tab, and they stand under the field of a product that has no such tab. No product's name is here. */
  function choiceRows(body) {
    const opts = optsOf();
    for (const f of fields) {
      const title = say(f) || f.key;
      if (f.check) {
        const box = el('input', { type: 'checkbox', checked: opts[f.key] === '1', 'data-opt': f.key }), base = areas.find((a) => !a.opt);
        box.onchange = () => setOpt(f, box.checked ? '1' : '');
        addKids(body, el('div', { class: 'f' }, el('span', { text: title }), base ? el('p', { class: 'tick' }, icon(ICON.check), el('span', { text: say(base) })) : null,
          el('label', { class: 'tick' }, box, el('span', { text: say(f.check) }), Number(f.add) ? el('b', { text: '+ ' + T('price', Number(f.add)) }) : null)));
        continue;
      }
      const list = listOf(f, opts), now = valueOf(f, opts), hexes = list.length > 0 && list.every((c) => HEX.test(String(c.value)));
      const row = el('div', { class: hexes ? 'sw' : 'seg', role: 'group', 'aria-label': title }, ...list.map((c) => {
        const name = say(c) || String(c.value);
        const b = el('button', { type: 'button', 'data-opt': f.key, 'data-value': String(c.value), 'aria-pressed': String(c === now), title: name, ...(hexes ? { 'aria-label': name } : {}), onclick: () => setOpt(f, String(c.value)) },
          // a size is a number with its own direction: «30×40» is not read the other way round in Arabic
          hexes ? null : el('span', { text: name, dir: /^\d+\s*[×x]\s*\d+$/.test(name) ? 'ltr' : 'auto' }),
          c.price ? el('small', { text: '+ ' + T('price', c.price) }) : null);
        if (hexes) b.style.background = String(c.value);
        return b;
      }));
      addKids(body, el('div', { class: 'f' }, el('span', { text: hexes && now ? title + ': ' + say(now) : title }), row));
    }
  }
  /** One of them picked: what follows it follows, and the side it opens is the side on the screen — or, where it closed the open one, the one
   *  that is left, with the design turned to it. */
  function setOpt(f, v) {
    const opts = optsOf(), from = area, old = hist.doc;
    opts[f.key] = v; follow(opts, f.key); syncAreas();
    const opened = f.check && v ? areas.find((a) => a.opt === f.key) : null, ids = state.order.map(String);
    if (opened) goArea(String(opened.id));
    else if (!ids.includes(String(area.id))) {
      if (ids.length === 1 && !f.check) refit(old, from, areas.find((a) => String(a.id) === ids[0]));
      goArea(ids[0]);
    }
    drawVariants(); commit();
  }

  /** The product and its price, over what the customer picks it by (the prototype's `head`). */
  const prodHead = () => el('div', { class: 'pt' }, el('h2', { text: (config.product && config.product.name) || '' }), el('b', { text: priceNow() ? T('price', priceNow()) : '' }));
  function panelItem(body) {
    addKids(body, prodHead());
    if (!fields.length) { addKids(body, el('p', { class: 's', text: T('noChoices') })); return; }
    choiceRows(body);
  }

  /** «ضيف كلام»: on a free line of the design — not over the words or the photos that are there — and ready to be written over. */
  function addWords() {
    const d = hist.doc, z = round2(Math.min(d.w, d.h) * 0.155), n = d.objs.filter((o) => o.k === 'text').length, def = (config.fonts || []).find((f) => f.def) || (config.fonts || [])[0] || { id: 'cairo' };
    const taken = d.objs.filter((o) => o.off !== true && ['text', 'frame', 'photo'].includes(o.k)).map((o) => boxOf(o)), free = [0.5, 0.8, 0.2, 0.66, 0.34, 0.88, 0.12].find((k) => taken.every((b) => d.h * k + z * 0.55 < b.t || d.h * k - z * 0.55 > b.b));
    const one = D.addText(d, { font: def.id, text: T('emptyText'), colour: inkOn(area), size: z });
    if (!one) return;
    one.y = round2(d.h * (free ?? 0.5 + (n % 3) * 0.13));
    // «اسم بس»: the place the settings gave the name, in hundredths of the print area
    const box = single && config.shape.nameBox;
    if (box) Object.assign(one, { x: round2(d.w * (box[0] + box[2] / 2) / 100), y: round2(d.h * (box[1] + box[3] / 2) / 100), mw: round2(d.w * box[2] / 100), z: round2(Math.max(2, d.h * box[3] / 100 * 0.74)) });
    state.sel = one.id; hist.end(); hist.push(d);
    if (state.tab !== 'text' && TAB_KEYS.includes('text')) { state.tab = 'text'; drawTabs(); }
    commit();
    const on = panel.querySelector('textarea,input[type=text]');
    if (on) { on.focus({ preventScroll: true }); on.select(); }
  }
  const addButton = (cls) => el('button', { class: 'btn ' + cls, type: 'button', onclick: addWords }, icon(ICON.plus), el('span', { text: T('addText') }));
  const fontRow = (one) => el('div', { class: 'f' }, el('span', { text: T('font') }), el('div', { class: 'fonts' }, ...offered(config.fonts).map((f) => {
    const b = el('button', { type: 'button', 'aria-label': f[lang] || f.id, title: f[lang] || f.id, 'aria-pressed': String(one.f === f.id), text: lang === 'en' ? 'Abc' : 'ابتكر', onclick: () => setText({ f: f.id }) });
    b.style.fontFamily = `'${familyOf(f.id)}'`;
    return b;
  })));
  /** «حجم الكلام», in pixels: typed in, or a twentieth more or less at a time. `now` is what is on the product, however wide the words are. */
  function sizeBox(now, set, of = '') {
    const inp = el('input', { type: 'text', inputMode: 'numeric', dir: 'ltr', autocomplete: 'off', value: String(now()), 'aria-label': T('size') + of });
    const go = (px) => { if (px > 0) set(Math.max(4, px)); inp.value = String(now()); };
    inp.onchange = () => go(Number(digits(inp.value)));
    inp.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); inp.onchange(); } };
    const by = (way, name, ic) => el('button', { type: 'button', 'aria-label': name + of, title: name, onclick: () => { const n = now(); go(n + way * Math.max(1, Math.round(n * 0.05))); } }, icon(ic));
    return { node: el('div', { class: 'px' }, by(-1, T('smaller'), ICON.minus), el('span', {}, inp, el('b', { text: 'px' })), by(1, T('bigger'), ICON.plus)), again: () => { if (document.activeElement !== inp) inp.value = String(now()); } };
  }
  const textSize = (one) => el('div', { class: 'f' }, el('span', { text: T('size') }), sizeBox(() => D.pxOfMm(textPlan(hist.doc.objs.find((o) => o.id === one.id) || one).size), (px) => setText({ z: D.mmOfPx(px), fit: single }, one.id)).node);
  const colourRow = (one) => el('div', { class: 'f' }, el('span', { text: T('colour') }), colourPanel(one.c, (c, done) => setTextLive({ c }, done)));

  /** «اسم بس»: the product and one field, its own letter count, and under it the font, the size, the thread it is sewn in and what the
   *  product comes in. The name is in the hand from the start, and the hand carries it. */
  function panelName(body, one) {
    const letters = Number(config.shape.letters) || 0, few = letters > 0 && letters < 4, max = letters || D.MAX_LINE_CHARS, threads = config.shape.threads || [], sewn = threads.length > 0;
    // a field left empty is the template's own word again: the sample is on the product, not in the box
    const sample = wordsOf(firstTpl(area))[0] || T('emptyText'), raw = isOwn(one) ? one.t : '';
    const count = el('b', { class: 'num', text: raw.length + '/' + max });
    const inp = el('input', { type: 'text', maxLength: max, autocomplete: 'off', dir: 'auto', value: raw, placeholder: T(few ? 'phLetter' : 'phName'), 'data-name': '' });
    inp.oninput = () => { count.textContent = inp.value.length + '/' + max; writeLive(one.id, inp.value.trim() ? inp.value : sample, max); };
    inp.onblur = () => hist.end();
    addKids(body, prodHead(), el('label', { class: 'f' }, el('span', { text: T(few ? 'letterField' : sewn ? 'nameSewn' : 'nameField') }), inp, el('small', {}, count)),
      stays(one) ? null : el('p', { class: 's tipm' }, icon(ICON.hand), el('span', { text: T(few ? 'dragLetter' : 'dragName') })), fontRow(one), textSize(one),
      sewn ? el('div', { class: 'f' }, el('span', { text: T('thread') }), el('div', { class: 'sw', role: 'group', 'aria-label': T('thread') }, ...threads.map((hex) => {
        const b = el('button', { type: 'button', 'data-thread': hex, 'aria-pressed': String(String(one.c || '').toUpperCase() === String(hex).toUpperCase()), 'aria-label': hex, title: hex, onclick: () => setText({ c: String(hex) }) });
        b.style.background = String(hex);
        return b;
      }))) : engraved ? null : colourRow(one));
    if (!TAB_KEYS.includes('item')) choiceRows(body);
  }

  function panelText(body) {
    const doc = hist.doc, name = single && doc.objs.find((x) => x.k === 'text' && x.off !== true);
    if (name) { panelName(body, name); return; }
    const sel = doc.objs.find((x) => x.id === state.sel && x.k === 'text');
    if (!sel) {
      // the words that are on the design, and «ضيف كلام»
      const list = doc.objs.filter((x) => x.k === 'text' && x.off !== true && heldAs(x) !== 'all');
      if (list.length) addKids(body, el('h3', { text: T('wordsOnDesign') }), ...list.map((x) => el('button', { class: 'btn line', type: 'button', 'data-words': x.id, onclick: () => select(x.id) }, el('span', { class: 'cut', text: x.t.replace(/\n/g, ' ') || '—' }))));
      else addKids(body, el('p', { class: 's', text: T('noWords') }));
      addKids(body, addButton('green'));
      if (!TAB_KEYS.includes('item')) choiceRows(body);
      return;
    }
    const longest = (s) => Math.max(...String(s).split('\n').map((l) => l.length)), chars = Number(config.shape && config.shape.letters) || D.MAX_LINE_CHARS;
    const ta = el('textarea', { rows: 2, 'aria-label': T('yourWords'), dir: 'auto', value: sel.t });
    const count = el('small', { class: 'cnt' }, el('span', { text: T('lettersInLine') + ' ' }), el('b', { class: 'num', text: longest(sel.t) + '/' + chars }));
    // «ترتيب السطور» is for words of more than one line: on one there is nothing to line up
    const order = lang === 'en' ? ['left', 'center', 'right'] : ['right', 'center', 'left'];
    const lines = el('div', { class: 'f', hidden: !sel.t.includes('\n') }, el('span', { text: T('align') }), el('div', { class: 'seg' }, ...order.map((a) => el('button', { type: 'button', 'data-align': a, 'aria-label': T(a), title: T(a), 'aria-pressed': String((sel.al || 'center') === a), onclick: () => setText({ al: a }) }, icon(ICON[a])))));
    // typing is one edit, and it does not redraw the panel: the box keeps its focus and its place, and «تراجع» comes back to the words that
    // were there before the customer touched them
    ta.oninput = () => {
      const kept = writeLive(sel.id, ta.value, chars), at = ta.selectionStart;
      if (kept !== ta.value) { ta.value = kept; ta.setSelectionRange(at, at); }
      count.querySelector('b').textContent = longest(kept) + '/' + chars; lines.hidden = !kept.includes('\n');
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
    // engraving is one burnt colour on the whole product: the customer is told, and not offered a palette the maker cannot print
    const shape = config.shape || {};
    addKids(body, fontRow(sel), textSize(sel), engraved ? el('p', { class: 's', text: (shape.inkNote && say(shape.inkNote)) || T('oneInk') }) : colourRow(sel), lines, addButton('line'));
  }

  /** What is typed, on the design while it is typed. → the words as they are kept: so many letters in a line, and so many lines. */
  function writeLive(id, text, max) {
    const d = D.clone(hist.doc), one = D.setText(d, id, { t: text, max });
    hist.edit(d); drawStage(); drawTools(); drawBar(); scheduleSave();
    return one ? one.t : text;
  }
  function setText(patch, id = state.sel) { const d = D.clone(hist.doc); D.setText(d, id, patch); hist.end(); hist.push(d); commit(); }
  // a change made while a finger is still moving: one step of «تراجع» for the whole gesture, and the panel is not rebuilt under it
  function setTextLive(patch, done) {
    const d = D.clone(hist.doc); D.setText(d, state.sel, patch); hist.edit(d); drawStage();
    if (done) { hist.end(); commit({ rebuild: false }); }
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
    addKids(body, el('h3', { text: facesOf().length > 1 ? T('bgOf', nameOf(area)) : T('backgroundColour') }), colourPanel(hist.doc.bg || '#FFFFFF', (c, done) => setBg(c, done)));
    // the magic mug's own sentence: it is about this product, so only this product says it
    if (magic) addKids(body, el('p', { class: 's', text: T('colourNote') }));
  }
  const putAway = new Map(); // the ground of a face that is hidden: its colour is kept until it is shown again
  function setBg(c, done) {
    const d = D.clone(hist.doc), key = vkey(state.variant, String(area.id));
    if (c) putAway.delete(key); else if (d.bg) putAway.set(key, d.bg);
    D.setBg(d, c); hist.edit(d); drawStage();
    if (done) { hist.end(); commit({ rebuild: false }); }
  }

  function panelLayers(body) {
    const doc = hist.doc, name = (x) => (x.k === 'text' ? (x.t.trim().replace(/\n/g, ' ') || T('emptyLayer')) : x.k === 'art' ? (x.over ? T('artLayerOver') : T('artLayer')) : x.p ? T('photoLayer') : T('emptyFrame'));
    /** A small picture of what the layer holds. */
    const pic = (x) => {
      const i = el('i', { class: 'lt' });
      if (x.k === 'text') { i.textContent = lang === 'en' ? 'T' : 'ك'; i.style.fontFamily = `'${familyOf(x.f)}'`; }
      else if (x.p && photos[x.p]) i.style.backgroundImage = `url("${photos[x.p]}")`;
      else if (x.k === 'art') i.innerHTML = renderSvg({ v: 1, w: area.w, h: area.h, bg: null, objs: [{ ...x, x: area.w / 2, y: area.h / 2, w: area.w, h: area.h }] }, { w: area.w, h: area.h, shape: 'rect' }, drawOpts('lay-' + x.id));
      else addKids(i, icon(ICON.photo));
      return i;
    };
    const eye = (on, label, press) => el('button', { class: 'ib', type: 'button', 'aria-label': label, title: label, 'aria-pressed': String(on), onclick: press }, icon(on ? ICON.eye : ICON.eyeoff));
    addKids(body, el('h3', { text: facesOf().length > 1 ? T('layersOf', nameOf(area)) : T('layers') }), el('p', { class: 's', text: T('layersNote') }));
    // the top of the list is the top of the design
    const rows = doc.objs.filter((o) => heldAs(o) !== 'all').reverse(), list = el('ul', { class: 'lay' }, ...rows.map((x) => {
      const n = name(x), on = state.sel === x.id;
      return el('li', { 'data-id': x.id, class: [on ? 'on' : '', x.off ? 'off' : ''].join(' ').trim() },
        el('button', { class: 'lg', type: 'button', 'data-grip': x.id, 'aria-label': T('orderLayer', n), title: T('orderLayer', n) }, icon(ICON.grip)),
        el('button', { class: 'lm', type: 'button', 'aria-pressed': String(on), onclick: () => select(x.id) }, pic(x), el('span', { class: 'cut', text: n })),
        eye(!x.off, T(x.off ? 'show' : 'hide', n), () => { const d = D.clone(hist.doc); D.toggleHidden(d, x.id); if (!x.off && on) state.sel = null; hist.end(); hist.push(d); commit(); }),
        el('button', { class: 'ib', type: 'button', 'aria-label': T('removeOne', n), title: T('removeOne', n), onclick: () => removeOne(x.id, 'goneLayer') }, icon(ICON.trash)));
    }));
    sorter(list, { item: 'li', grip: '[data-grip]', on: layerOrder });
    addKids(body, list);
    // «لون الخلفية» sits right under the layers, with its own eye: the colour can be put away without losing it
    const away = putAway.get(vkey(state.variant, String(area.id))), ground = doc.bg || away;
    if (ground) {
      const swatch = el('i', { class: 'lt' });
      swatch.style.background = ground;
      addKids(body, el('ul', { class: 'lay base' }, el('li', { class: doc.bg ? '' : 'off' }, el('i', { class: 'lg' }, icon(ICON.lock)),
        el('button', { class: 'lm', type: 'button', onclick: () => { if (TAB_KEYS.includes('bg')) setTab('bg'); } }, swatch, el('span', { class: 'cut', text: T('backgroundColour') })),
        eye(!!doc.bg, T(doc.bg ? 'hideBg' : 'showBg'), () => { setBg(doc.bg ? null : away, true); drawPanel(); }))));
    }
    if (!rows.length) addKids(body, el('p', { class: 's', text: T('noLayers') }));
  }

  function removeOne(id, said = 'goneIt') {
    if (!id) return;
    const d = D.clone(hist.doc);
    D.removeObj(d, id);
    if (state.sel === id) state.sel = null;
    hist.end(); hist.push(d); commit(); toast(T(said));
  }
  const removeSelected = () => { if (state.sel && heldAs(hist.doc.objs.find((x) => x.id === state.sel)) !== 'all') removeOne(state.sel); };

  /** The layers as the list has them now, the top one first. What the template keeps is not in the list, and stays where it was. */
  function layerOrder(ids, id) {
    const d = D.clone(hist.doc), now = [...ids].reverse().map((x) => d.objs.find((o) => o.id === x)).filter(Boolean);
    let n = 0;
    d.objs = d.objs.map((o) => (heldAs(o) === 'all' ? o : now[n++] || o));
    hist.end(); hist.push(d); commit();
    panel.querySelector(`[data-grip="${id}"]`)?.focus({ preventScroll: true });
  }

  /** A face that opens with a choice (the back, the canvas' direction) is in the design only while the choice says so. */
  function openOf(opts, order) {
    const ids = areas.filter((a) => !a.opt || String(opts[a.opt] ?? '') === String(a.optValue ?? '')).map((a) => String(a.id)), kept = order.map(String).filter((id) => ids.includes(id));
    return [...kept, ...ids.filter((id) => !kept.includes(id))];
  }
  function syncAreas() { state.order = activeVariant().order = openOf(optsOf(), state.order); }

  /** What a panel of the team's own (js/studio.js) is given: the page's pieces, the design as it is, and one way to change it. */
  const buildCtx = () => ({ el, addKids, icon, ICON, shapeRow, doc: hist.doc, area, sel: hist.doc.objs.find((x) => x.id === state.sel) || null, remove: removeSelected,
    draw: (o) => { const s = el('span', { class: 'artp' }); s.innerHTML = renderSvg({ v: 1, w: area.w, h: area.h, bg: null, objs: [o] }, { w: area.w, h: area.h, shape: 'rect' }, drawOpts('artp')); return s; },
    change: (fn) => { const d = D.clone(hist.doc), keep = fn(d); if (keep !== undefined) state.sel = keep; hist.end(); hist.push(d); commit(); } });

  let panelAt = '';
  function drawPanel() {
    const body = el('div', { class: 'body' });
    if (state.conflict) addKids(body, el('div', { class: 'conf', role: 'alert' }, el('b', { text: T('conflict') }), el('span', { text: T('conflictText') }), el('button', { class: 'btn line', type: 'button', text: T('conflictOpen'), onclick: () => openLatest() })));
    if (build && build.panels[state.tab]) build.panels[state.tab](body, buildCtx());
    else if (state.tab === 'item') panelItem(body);
    else if (state.tab === 'tpl') panelTemplates(body);
    else if (state.tab === 'photo') panelPhotos(body);
    else if (state.tab === 'text') panelText(body);
    else if (state.tab === 'bg') panelBg(body);
    else panelLayers(body);
    // the same panel again keeps its place, and what was pressed in it keeps the focus
    const key = [state.variant, area.id, state.tab, state.sel].join('|'), old = panel.firstElementChild, top = old && key === panelAt ? old.scrollTop : 0, sign = (x) => [x.tagName, x.type, x.getAttribute('aria-label') || x.textContent, JSON.stringify(x.dataset)].join('|');
    const had = panel.contains(document.activeElement) ? sign(document.activeElement) : null;
    panelAt = key;
    setKids(panel, body);
    body.scrollTop = top;
    if (had) [...body.querySelectorAll('button,input,textarea')].find((x) => sign(x) === had)?.focus({ preventScroll: true });
  }

  function drawAll() {
    const pre = state.step === 'preview', asks = steps || gateShut();
    ed.hidden = pre; ed.classList.toggle('whole', asks);
    qs.hidden = !steps; gateEl.hidden = steps || !asks;
    for (const node of [board, tools]) node.hidden = asks;
    live.hidden = asks || !turns; tabs.hidden = panel.hidden = asks;
    drawBar(); drawVariants(); drawAreas();
    if (steps) { if (pre) book = null; else drawQuestions(); }
    else if (asks) drawGate();
    else { drawGate(); drawTabs(); drawTools(); drawPanel(); if (!pre) drawStage(); }
    drawPreview();
  }

  // ---------------------------------------------------------------- «أسئلة»: the shape without a board
  const inLang = (t) => (t && (lang === 'en' ? t.en : t.ar)) || '';
  /** An answer for a line that has its place in it, and what stands there until it comes. */
  const boxes = new Map(questions.flatMap(boxesOf).map((b) => [b.key, b])), wordFor = (key) => ({ v: answerOf(key).trim(), ph: inLang((boxes.get(key) || {}).ph) });
  const labelOf = (one) => (one.q.title ? filled(inLang(one.q.title), wordFor) : inLang(one.q)) || one.on.en || one.on.ar;
  const nameFor = (b, one) => inLang(b.label) || (one && b.key === one.key ? labelOf(one) : inLang(b));
  // a page's words are measured with the font they are printed in: the page has its fonts before it opens
  const ruler = document.createElement('canvas').getContext('2d'), wide = new Map();
  const measure = (s, id) => { const k = id + '|' + s; if (!wide.has(k)) { const f = (config.fonts || []).find((x) => x.id === id) || {}; ruler.textRendering = 'geometricPrecision'; ruler.font = `${f.weight || 400} 100px "${f.family || id}"`; wide.set(k, ruler.measureText(s).width / 100); } return wide.get(k); };
  /** Where a font's baseline is from the middle of its line, at the size of one: from the font's own box, as the browser sets a line. */
  const sits = new Map();
  const sit = (id) => {
    if (!sits.has(id)) {
      const f = (config.fonts || []).find((x) => x.id === id) || {}; ruler.font = `${f.weight || 400} 100px "${f.family || id}"`;
      const m = ruler.measureText('ا'), n = (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 200; sits.set(id, n > 0 && n < 1 ? n : 0.36);
    }
    return sits.get(id);
  };
  /** The size a box says, and what the customer made of it: half to twice what the page was drawn with. */
  const timesOf = (key) => { const b = boxes.get(key), n = Number(optsOf()[key + ':z']); return b && b.px && n > 0 ? Math.min(2, Math.max(0.5, n / b.px)) : 1; };
  const pageOf = (place, waiting = false) => layPage(place.question.page, place, { lang, val: wordFor, scale: timesOf, measure, sit, fontOf: fontFor, waiting });
  const paged = (place) => !!(place.question && place.question.page);
  /** One of the product's fonts: the first of these it has, else its own first. */
  const fontFor = (id) => { const mine = offered(config.fonts); return (mine.find((f) => f.id === id) || mine.find((f) => f.def) || mine[0] || { id: 'cairo' }).id; };
  /** What is printed on a place. `waiting`: with the places of the answers still to come, for the picture beside the question. */
  function answersOn(place, waiting = false) {
    if (paged(place)) return pageOf(place, waiting).objs;
    const rows = questions.filter((one) => one.on === place && (one.q.kind !== 'choice' || one.q.words) && (waiting || has(one))).map((one) => {
      const v = answerOf(one.key).trim(), c = (one.q.choices || []).find((x) => String(x.value) === v);
      return { key: one.key, kind: one.q.kind, max: one.q.max, z: Number(optsOf()[one.key + ':z']), p: v, t: !v ? labelOf(one).replace(/\s*[؟?]\s*$/, '') : one.q.kind === 'choice' ? (c && (lang === 'en' ? c.en : c.ar)) || v : v };
    });
    return layAnswers(rows, place, { name: fontFor('aref-ruqaa'), font: fontFor('cairo'), colour: inkOn(place), safe: safeOf({ ...place, safe: config.limits && config.limits.safe }) });
  }
  /** The place an answer is printed on is laid again from every answer on it, and the pages with something on them are the design. */
  function layAnswer(one) {
    // a page of a story may have any of the answers in its words
    const open = new Set(openPages());
    for (const a of paged(one.on) ? [...new Set(questions.map((x) => x.on))] : [one.on]) {
      const h = histories.get(vkey(state.variant, String(a.id))), p = h && (!paged(a) ? { objs: answersOn(a) } : open.has(String(a.id)) ? pageOf(a) : { objs: [] }); // a page nothing was answered for is not in the design
      if (h) h.replace({ ...h.doc, objs: p.objs, ...(p.bg ? { bg: p.bg } : {}) });
    }
    state.order = activeVariant().order = openPages();
  }
  function setAnswer(one, v, key = one.key) {
    if (v) optsOf()[key] = v; else delete optsOf()[key];
    layAnswer(one); scheduleSave(); drawBar();
  }

  let book = null; // the list of questions and the picture beside them, kept while they are answered
  /** The answer on what it is printed on, beside its question: the product's own picture where there is one, else the page. */
  function drawQPreview() {
    const one = questions[qi], a = one && one.on, v = activeVariant(), h = a && histories.get(vkey(v.id, String(a.id)));
    if (!book || !h) return;
    if (book.at !== a) { book.at = a; book.piece = pieceOf(a, v, 'q'); book.view.put(book.piece.node); }
    if (paged(a)) {
      // the places still to be filled are dashed, and what this question put on the page has a line under it
      const p = pageOf(a, true), mark = HEX.test(String(a.question.page.mark)) ? a.question.page.mark : '#8F887B', mine = new Set(boxesOf(one).map((b) => b.key));
      const more = p.marks.map((m) => (m.ph ? `<rect x="${m.x - m.h * 0.2}" y="${m.y}" width="${m.w + m.h * 0.4}" height="${m.h}" rx="${m.h * 0.12}" fill="#E6BA65" fill-opacity=".18" stroke="${mark}" stroke-width="2" stroke-dasharray="6 4" vector-effect="non-scaling-stroke"/>` : a.question.page.line && mine.has(m.key) ? `<path d="M${m.x} ${m.y + m.h * 0.94}h${m.w}" stroke="#E6BA65" stroke-width="${m.h * 0.07}"/>` : '')).join('');
      book.piece.put({ ...h.doc, objs: p.objs, ...(p.bg ? { bg: p.bg } : {}) }, more);
      return;
    }
    book.piece.put({ ...h.doc, objs: answersOn(a, true) });
    // what is not answered yet is only a place: the question itself, faint
    for (const x of questions) if (x.on === a && !has(x)) book.piece.node.querySelector(`[data-obj="${objOf(x.key)}"]`)?.setAttribute('opacity', '.4');
  }

  /** The photo a question asks for: one, and the one it takes the place of leaves the design with it. */
  async function answerPhoto(one, file) {
    if (state.uploading || !file) return;
    state.uploading = true; state.said = null; drawQuestions();
    const r = await addPhoto(file);
    state.uploading = false;
    if (dead) return;
    if (r.id) putPhoto(one, r.id); else state.said = r.why;
    drawQuestions();
    qs.querySelector('.drop .btn')?.focus({ preventScroll: true });
  }
  function putPhoto(one, id) {
    const was = answerOf(one.key);
    setAnswer(one, id);
    if (was && !questions.some((x) => answerOf(x.key) === was)) { livePhotos.delete(was); if (photoRemove) photoRemove({ asset: was }); }
  }

  /** Another question, with the cursor in its box where there is a keyboard for it. */
  function goQuestion(i) {
    qi = Math.max(0, Math.min(questions.length - 1, i)); state.said = null;
    if (state.step !== 'design') toPage('design'); else drawQuestions();
    const box = qs.querySelector('.qb input[type=text]'), keys = matchMedia('(pointer:fine)').matches;
    if (box && keys) box.focus({ preventScroll: false }); else qs.querySelector('.on>.qh')?.focus({ preventScroll: true });
  }

  function drawQuestions() {
    const all = questions.length;
    if (!all) { setKids(qs, el('section', { class: 'ask' }, prodHead(), el('p', { class: 's', text: T('noQuestions') }))); return; }
    if (!book) {
      book = { list: el('ol', { class: 'ql' }), view: zoomer(), at: null, piece: null };
      setKids(qs, el('section', { class: 'ask' }, prodHead(), book.list), el('section', { class: 'show' }, book.view.node));
    }
    // what is answered can be opened again, and nothing after the first one that has to be answered and is not
    const stop = missing(), reach = stop < 0 ? all : stop;
    const said = (one) => { const b = boxesOf(one).find((x, i) => (!i || x.kind !== 'choice') && answered(x.key)), v = b ? answerOf(b.key) : '', c = one.q.kind === 'choice' && (one.q.choices || []).find((x) => String(x.value) === v); return !v.trim() ? '' : one.q.kind === 'photo' ? T('added') : c ? say(c) || String(c.value) : v; };
    setKids(book.list, ...questions.map((one, i) => {
      const on = i === qi, tick = !on && i < reach && has(one), got = on ? '' : said(one);
      return el('li', { class: on ? 'on' : tick ? 'ok' : '', 'data-question': one.key },
        el('button', { class: 'qh', type: 'button', disabled: i > reach, 'aria-expanded': String(on), onclick: () => { if (i !== qi) goQuestion(i); } }, addKids(el('i', { text: tick ? '' : String(i + 1) }), tick ? icon(ICON.check) : null), el('b', { text: labelOf(one) }), got ? el('span', { class: 'cut', text: got }) : null),
        on ? questionBox(one, i) : null);
    }));
    drawQPreview();
  }
  function questionBox(one, i) {
    const q = one.q, label = labelOf(one), last = i === questions.length - 1, again = (sel) => { drawQuestions(); qs.querySelector(sel)?.focus({ preventScroll: true }); };
    let input = null;
    const bad = el('small', { class: 'err', role: 'alert', hidden: true });
    /** One of a few, in words or in pictures: a look is shown as it is printed. */
    const picks = (b, name) => { const l = Array.isArray(b.choices) ? b.choices : [], looks = l.some((c) => c.look), seg = el('div', { class: looks ? 'looks' : 'seg', role: 'group', 'aria-label': name }, ...l.map((c, n) => {
      const it = el('button', { type: 'button', 'data-choice': String(c.value), 'aria-pressed': String(answerOf(b.key) === String(c.value)), onclick: () => { setAnswer(one, String(c.value), b.key); again(`[data-choice="${CSS.escape(String(c.value))}"]`); } }), w = c.look && Array.isArray(c.look.box) ? c.look.box.map(Number) : null;
      if (w) it.innerHTML = `<svg viewBox="${w.join(' ')}" aria-hidden="true">${safeArt(artOf(c.look.tpl))}</svg>`;
      return addKids(it, el('span', { text: say(c) || String(c.value) }));
    })); return seg; };
    const words = (b, own) => {
      const name = nameFor(b, one), max = Number(b.max) || D.MAX_LINE_CHARS, zkey = b.key + ':z';
      const size = paged(one.on) && b.px ? sizeBox(() => Math.round(b.px * timesOf(b.key)), (px) => { setAnswer(one, String(Math.round(Math.min(b.px * 2, Math.max(b.px / 2, px)))), zkey); drawQPreview(); }, ': ' + name)
        : sizeBox(() => D.pxOfMm(textPlan(answersOn(one.on, true).find((x) => x.id === objOf(b.key)) || { z: 1 }).size), (px) => { setAnswer(one, String(D.mmOfPx(px)), zkey); drawQPreview(); }, ': ' + name);
      const box = el('input', { type: 'text', class: 'q-in', 'data-q': b.key, value: answerOf(b.key), maxLength: max, autocomplete: 'off', dir: 'auto', placeholder: inLang(b.hint) || T(max <= 30 ? 'typeHere' : 'yourWords') });
      box.oninput = () => { box.removeAttribute('aria-invalid'); if (own) bad.hidden = true; setAnswer(one, box.value, b.key); drawQPreview(); size.again(); };
      box.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); next(); } };
      if (own) input = box;
      return el('div', { class: 'qrow' }, el('label', { class: 'f' }, el('span', {}, name, b.need ? null : el('small', { text: ' ' + T('ifYouLike') })), box, own ? bad : null), el('div', { class: 'qsz' }, el('span', { text: T('size') }), size.node));
    };
    const field = boxesOf(one).flatMap((b, n) => {
      if (b.kind === 'choice') return [n ? el('div', { class: 'f' }, el('span', { text: nameFor(b, one) }), picks(b, nameFor(b, one))) : picks(b, label)];
      if (b.kind !== 'photo') return [words(b, !n)];
      const file = el('input', { type: 'file', accept, hidden: true, onchange: () => { const f = file.files && file.files[0]; file.value = ''; answerPhoto(one, f); } });
      return [dropBox(answered(b.key) ? T('replacePhoto') : T('upload'), inLang(b.note) || T('photoLands'), file), answered(b.key) ? el('button', { class: 'lk', type: 'button', text: T('takePhoto'), onclick: () => { putPhoto(one, ''); again('.drop .btn'); } }) : null, photoSaid()];
    });
    const next = () => {
      if (q.need && !answered(one.key)) { bad.textContent = (lang === 'en' ? q.miss_en : q.miss_ar) || T('needAnswer'); bad.hidden = false; if (input) { input.setAttribute('aria-invalid', 'true'); input.focus(); } else qs.querySelector('.qf button')?.focus(); return; }
      if (!last) { goQuestion(i + 1); return; }
      if (unanswered()) { goQuestion(missing()); return; }
      toPreview();
    };
    return el('div', { class: 'qb' }, el('div', { class: 'of' }, el('p', {}, ...counted(T('questionOf', i + 1, questions.length))), el('progress', { max: questions.length, value: i + 1 }), el('h2', { text: label })),
      el('div', { class: 'qf' + (input ? '' : ' f') }, ...field, input ? null : bad),
      el('div', { class: 'qn' }, i ? el('button', { class: 'btn line big', type: 'button', text: T('prevQuestion'), onclick: () => goQuestion(i - 1) }) : null, el('button', { class: 'btn big ' + (last ? 'gold' : 'green'), type: 'button', text: last ? previewLabel() : T('nextQuestion'), onclick: next })));
  }

  // ---------------------------------------------------------------- the album's first screen
  // its pages do not open before the photos are in and the customer has laid them out. They open once and stay open: deleting a picture
  // later does not shut the pages he already has, and that they were opened is kept with the design
  const gateShut = shutGate;
  function drawGate() {
    if (!gateShut()) { setKids(gateEl); return; }
    const need = gateNeed(), have = livePhotos.size, face = facesOf()[0] || areas[0];
    setKids(gateEl, el('section', { class: 'ask' }, prodHead(), el('h1', { text: T('gateTitle') }), el('p', {}, ...counted(T('gateText', need))), progress(T('gateCount', have, need), have, need),
      dropBox(have ? T('gateMore') : T('gatePick'), photoHint(true), fileInput(true), true), photoSaid(),
      have ? el('div', { class: 'pics' }, ...[...livePhotos].filter((id) => photos[id]).map((id) => { const i = el('i'); i.style.backgroundImage = `url("${photos[id]}")`; return i; })) : null,
      el('button', { class: 'btn gold big', type: 'button', text: T('spreadAlbum'), disabled: have < need, onclick: () => { const n = spreadPhotos(waiting()); state.gateOpen = true; state.said = null; scheduleSave(); drawAll(); if (n) toast(T('placed', n)); } })),
      el('section', { class: 'show', 'aria-hidden': 'true' }, mini('gate', face)));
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
        sheets.push({ id, w: h.doc.w, h: h.doc.h, bg: sheet.bg, ...(sheet.tpl ? { tpl: sheet.tpl } : {}), objs: sheet.objs });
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
    const doc = D.scaled(old, to), was = madeFrom(old);
    if (was) {
      const base = from.optValue && was.endsWith('-' + from.optValue) ? was.slice(0, -String(from.optValue).length - 1) : was;
      const twin = tplOf(base + '-' + to.optValue) || tplOf(base) || tplOf(was);
      if (twin) D.applyTemplate(doc, twin, isOwn);
    }
    h.end(); h.replace(doc);
  }

  function goArea(id) {
    const next = histories.get(vkey(state.variant, String(id)));
    if (!next || next === hist) return;
    hist = next;
    area = areas.find((a) => String(a.id) === String(id)) || area;
    state.sel = rest();
    // on a page of photos, another page is for its photo
    if (pages && state.tab === 'text' && TAB_KEYS.includes('photo')) { state.tab = 'photo'; drawTabs(); }
    drawStage(); drawTools(); drawPanel(); drawBar(); drawAreas();
  }

  // ---------------------------------------------------------------- several versions of one design
  /** Another one: a copy of the open one's sheets, in the next colour no version has yet — or the next size, where there is no colour left. */
  function addVariant(from = activeVariant()) {
    if (variants.length >= 6) return;
    let n = variants.length + 1;
    while (variants.some((v) => v.id === 'v' + n)) n += 1;
    const copy = { id: 'v' + n, opts: { ...from.opts }, order: [...from.order], sheets: [] };
    for (const f of fields.filter((x) => !x.check)) {
      const free = listOf(f, copy.opts).find((c) => !variants.some((v) => String((v.opts || {})[f.key] ?? '') === String(c.value)));
      if (free) { copy.opts[f.key] = String(free.value); follow(copy.opts, f.key); break; }
    }
    copy.order = openOf(copy.opts, from.order);
    variants.push(copy);
    for (const a of areas) {
      const key = vkey(copy.id, a.id), h = histories.get(vkey(from.id, String(a.id)));
      histories.set(key, recordable(key, new D.History(h ? h.doc : D.newDoc({ area: a }))));
    }
    state.tab = TAB_KEYS[0];
    switchVariant(copy.id);
    toast(T('pickKind'));
  }

  function switchVariant(id) {
    const v = variants.find((x) => x.id === id);
    if (!v) return;
    const to = v.order.map(String).includes(String(area.id)) ? String(area.id) : String(v.order[0]);
    state.variant = v.id;
    state.order = v.order;
    hist = histories.get(vkey(v.id, to)) || hist;
    area = areas.find((a) => String(a.id) === to) || area;
    state.sel = rest();
    drawAll();
    commit();
  }

  function dropVariant(id) {
    const at = variants.findIndex((v) => v.id === id);
    if (variants.length < 2 || at < 0) return;
    variants.splice(at, 1);
    for (const a of areas) histories.delete(vkey(id, a.id));
    // the steps that were taken on it go with it: «تراجع» was lit for work that no longer exists and did nothing when it was pressed. One
    // press that reached several versions stays while one of them is there
    const alive = new Set(histories.values()), keep = (s) => (s.multi ? s.multi.some((x) => alive.has(x.h)) : s.variant !== id);
    const head = undoSteps.slice(0, stepAt).filter(keep), tail = undoSteps.slice(stepAt).filter(keep);
    undoSteps.splice(0, undoSteps.length, ...head, ...tail);
    stepAt = head.length;
    if (state.variant === id) switchVariant(variants[Math.max(0, at - 1)].id); else { drawAll(); commit(); }
  }

  /** «طبّق التصميم ده على الكل»: what is on every face of this one goes on the others, which keep their own choices. One step of «تراجع». */
  function applyToAll() {
    const from = activeVariant(), made = [];
    for (const v of variants) if (v.id !== from.id) for (const a of areas) {
      const h = histories.get(vkey(v.id, String(a.id))), mine = histories.get(vkey(from.id, String(a.id)));
      if (h && mine) made.push({ h, doc: mine.doc });
    }
    together(made);
    drawAll();
    commit();
    toast(variants.length === 2 ? T('onBoth') : T('onAll', variants.length));
  }

  /** The versions, over the picture: a chip for each with its colour, «×» to drop it, and the way to another. */
  function drawVariants() {
    const more = multi && !review && !build, several = variants.length > 1;
    vars.hidden = steps || gateShut() || (!more && !several);
    if (vars.hidden) { setKids(vars); return; }
    const at = vars.scrollLeft, full = variants.length >= 6, hexOf = (v) => (fields.some((f) => f.key === 'color') && HEX.test(String((v.opts || {}).color ?? '')) ? String(v.opts.color) : null);
    setKids(vars, ...variants.map((v, i) => {
      const name = variantName(v, i), on = v.id === state.variant, dot = hexOf(v) ? el('i') : null;
      if (dot) dot.style.background = hexOf(v);
      return el('span', { class: 'vchip' + (on ? ' on' : '') }, el('button', { type: 'button', class: 'chip', 'aria-pressed': String(on), 'data-variant': v.id, onclick: () => { if (v.id !== state.variant) switchVariant(v.id); } }, dot, el('span', { text: name, dir: 'auto' })),
        several ? el('button', { type: 'button', class: 'x', 'aria-label': T('dropVariant', name), title: T('dropVariant', name), onclick: () => dropVariant(v.id) }, icon(ICON.close)) : null);
    }), more ? el('button', { class: 'addv', type: 'button', disabled: full, onclick: () => addVariant() }, icon(ICON.plus), el('span', { text: T(full ? 'variantCap' : 'variant') })) : null,
    several ? el('button', { class: 'allv', type: 'button', onclick: applyToAll }, icon(ICON.copy), el('span', { text: T('applyAll') })) : null);
    vars.scrollLeft = at;
  }

  // ---------------------------------------------------------------- the pages in their order
  /** Pages change places: what is on them moves, and the places — a month, a page's number — stay. Whichever is first is the cover. One step
   *  of «تراجع», and the page that was moved is the one on the screen. */
  function relay(ids, moved) {
    const at = state.order.map(String), key = (id) => vkey(state.variant, id), was = new Map(at.map((id) => [id, histories.get(key(id)).doc])), to = at[ids.indexOf(String(moved))], pairs = [];
    at.forEach((id, i) => {
      if (ids[i] === id) return;
      const h = histories.get(key(id)), before = was.get(id), from = was.get(ids[i]), after = from.w === before.w && from.h === before.h ? from : D.scaled(from, before);
      h.end(); h.replace(after); pairs.push({ h, before, after });
    });
    if (!pairs.length) return;
    undoSteps.length = stepAt;
    undoSteps.push({ key: key(to), variant: state.variant, area: to, multi: pairs });
    stepAt = undoSteps.length;
    area = areas.find((a) => String(a.id) === to) || area;
    hist = histories.get(key(to));
    state.sel = rest();
    drawStage(); drawPanel(); commit({ paint: false, rebuild: false });
  }
  function openArrange() { drawArrange(); arrange.showModal(); }
  arrange.onclose = () => { setKids(arrange); strip.querySelector('.arrange-open')?.focus({ preventScroll: true }); };
  arrange.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); arrange.close(); } });
  function drawArrange(on = null) {
    const top = arrange.scrollTop, grid = el('div', { class: 'pgs' }, ...facesOf().map((a) => el('div', { class: 'pgo', 'data-id': String(a.id), 'data-page': String(a.id) }, el('span', { class: 'th', 'aria-hidden': 'true' }, mini('ar', a)),
      el('div', {}, el('b', { class: 'cut', text: nameOf(a) }), el('button', { class: 'ib grip', type: 'button', 'aria-label': T('movePage', nameOf(a)), title: T('movePage', nameOf(a)) }, icon(ICON.grip))))));
    setKids(arrange, el('header', {}, el('div', {}, el('h2', { text: T('arrangePages') }), el('p', { class: 's', text: T('arrangeHint') })), el('div', { class: 'acts' }, el('button', { class: 'btn green', type: 'button', text: T('done'), onclick: () => arrange.close() }))), grid);
    sorter(grid, { item: '.pgo', grip: '.pgo>.th,.grip', on: (ids, id) => { const to = ids.indexOf(id); relay(ids, id); drawArrange(to); } });
    arrange.scrollTop = top;
    if (on != null) grid.children[on]?.querySelector('.grip').focus({ preventScroll: true });
  }

  /** «انسخه على الباقي»: the design on the open face goes onto every other face of this version. It is one step of undo for all of them,
   *  and a face that already carries the same design is left alone. */
  function copyToRest() {
    const from = hist.doc, same = (d) => JSON.stringify([d.bg || null, D.toServer(d).objs]), mine = same(from);
    const rest = state.order.map(String).filter((id) => id !== String(area.id)).map((id) => histories.get(vkey(state.variant, id))).filter((h) => h && same(h.doc) !== mine);
    const done = together(rest.map((h) => { const d = h.doc; return { h, doc: from.w === d.w && from.h === d.h ? D.clone(from) : D.scaled(from, d) }; }));
    if (done) { drawAreas(); commit({ paint: false }); }
    return done;
  }

  /** The row of faces: a picture of each with its name, the pages in the order they are in — dragged there by the mouse, or put in order in a
   *  box of their own. */
  function drawAreas() {
    const l = facesOf(), move = pages && !locked && l.length > 2, at = strip.scrollLeft, had = strip.contains(document.activeElement) ? document.activeElement.dataset.area : null;
    strip.hidden = steps || gateShut() || l.length < 2;
    if (strip.hidden) { setKids(strip); return; }
    setKids(strip, move ? el('button', { type: 'button', class: 'all arrange-open', onclick: openArrange }, icon(ICON.sort), el('span', { text: T('arrangePages') })) : null,
      ...l.map((a) => { const id = String(a.id); return el('button', { type: 'button', class: 'pgb', role: 'tab', 'aria-selected': String(a === area), 'data-area': id, 'data-id': id, title: nameOf(a), onclick: () => goArea(id) }, el('span', { class: 'th', 'aria-hidden': 'true' }, mini('th', a)), el('span', { class: 't', text: nameOf(a) })); }),
      copyAll ? el('button', { type: 'button', class: 'all copy-all', onclick: () => { copyToRest(); toast(T('copied')); } }, icon(ICON.copy), el('span', { text: T('copyAll') })) : null);
    strip.scrollLeft = at;
    if (had) strip.querySelector(`[data-area="${had}"]`)?.focus({ preventScroll: true });
    // the open one is in sight, in the middle of a long row
    const on = strip.querySelector('[aria-selected=true]'), r = on && on.getBoundingClientRect(), box = strip.getBoundingClientRect();
    if (r && strip.scrollWidth > strip.clientWidth && (r.left < box.left || r.right > box.right)) strip.scrollLeft += r.left + r.width / 2 - box.left - box.width / 2;
    if (move) sorter(strip, { item: '.pgb', grip: '.pgb', mouse: true, on: relay }); else strip.onpointerdown = null;
  }

  // ---------------------------------------------------------------- the photos
  const livePhotos = new Set(Object.keys(photos));
  // how many photos this product takes: the product's own number, never a number written into the page
  const capOf = () => Number(config.limits && config.limits.photos) || 8;
  // what the page has to say about a photo stays under the button until the next one is picked: the panel is drawn again at once, and a line
  // that was only added to it went with it
  const photoSaid = () => (state.said ? el('p', { class: 's' + (state.saidBad ? ' err' : ''), role: 'status', text: state.said }) : null);
  const photoSay = (text, bad = false) => {
    state.said = text; state.saidBad = bad;
    if (gateShut()) { drawGate(); return; }
    if (state.tab !== 'photo' && TAB_KEYS.includes('photo')) { state.tab = 'photo'; drawTabs(); }
    drawPanel();
  };
  const photoFull = () => photoSay(T('photoFull', capOf()), true);
  /** One picture into the design: the place that is picked, else the first empty one, else a place of its own (doc.js says the rule). */
  function placePhoto(assetId, into = state.sel) {
    const doc = D.clone(hist.doc), o = D.placePhoto(doc, assetId, { into, size: sizes[assetId], fixed: onlyPhoto });
    if (!o) return;
    state.sel = o.id; state.said = null;
    if (state.tab !== 'photo' && TAB_KEYS.includes('photo')) { state.tab = 'photo'; drawTabs(); }
    hist.end(); hist.push(doc); commit();
  }

  function deletePhoto(assetId) {
    // a picture can be on more than one face, and on more than one version: it leaves every sheet of every one in one step, so
    // «تراجع» brings it back on all of them together
    const made = [];
    for (const v of variants) for (const aid of v.order) {
      const h = histories.get(vkey(v.id, aid)), doc = h && h.doc;
      if (!doc || !doc.objs.some((x) => x.p === assetId)) continue;
      for (const x of doc.objs) if (x.p === assetId) delete x.p;
      made.push({ h, doc });
    }
    const used = together(made);
    // the picture stays in this browser (so «تراجع» brings it back at once) and is marked gone on the server: it stops counting
    // against the product's number and does not come back after a reload; its file goes with the copy that gets printed
    livePhotos.delete(assetId);
    state.said = null; state.sel = rest();
    if (photoRemove) photoRemove({ asset: assetId });
    if (gateShut()) { drawAll(); scheduleSave(); return; }
    commit();
    if (used) toast(T('photoGone'));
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
    for (const h of histories.values()) {
      const doc = h.doc, mine = doc.objs.filter((x) => refused.includes(x.p));
      for (const x of mine) delete x.p;
      if (mine.length) h.replace(doc);
    }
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
   *  one is in — a pile of them over the empty places of the pages in their order; otherwise the first to the place that was picked and the
   *  rest find their own. While the album's gate is shut they only gather there. */
  async function addPhotos(files, { into = null, spread = false } = {}) {
    if (!files.length || state.uploading) return;
    state.uploading = true; state.said = null;
    const ids = [], show = () => { if (gateShut()) drawGate(); else if (state.tab === 'photo') drawPanel(); };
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
      state.sel = rest(); drawAll(); commit();
      if (n) toast(T('placed', n));
      if (n < ids.length) why = why || T('framesFull');
    } else ids.forEach((id, i) => placePhoto(id, i ? null : into));
    if (!ids.length) drawPanel();
    if (why) photoSay(why, ids.length === 0);
  }
  // pictures brought to the page by the mouse, from anywhere on the computer
  const files = (e) => !!e.dataTransfer && [...e.dataTransfer.types].includes('Files');
  for (const kind of ['dragover', 'dragleave', 'drop']) onWindow(kind, (e) => {
    if (!files(e)) return;
    e.preventDefault(); // left to the browser, a picture dropped beside the board takes the place of the whole page
    const may = state.step === 'design' && !design.locked && !build && !steps && !gateShut() && TAB_KEYS.includes('photo');
    stage.classList.toggle('over', may && kind === 'dragover');
    if (!may || kind !== 'drop' || !e.dataTransfer.files.length) return;
    const on = hist.doc.objs.find((x) => x.id === state.sel && (x.k === 'frame' || x.k === 'photo'));
    addPhotos([...e.dataTransfer.files], { into: pages ? null : on ? on.id : null, spread: pages });
  });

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
  root.insertBefore(preview, arrange);
  /** Every face of every version: the customer approves the whole design, not the page that happened to be open. */
  const every = () => variants.flatMap((v) => facesOf(v).map((a) => ({ v, a, id: String(a.id) })));

  // whether the words lie on the drawing is found by looking at the two together, which takes a moment: the preview is on the screen
  // meanwhile, and what it says is said again when there is something to add. «أضف للسلة» waits for the look when the settings make it a stop
  const looked = new Map(); // face → { key, ids }
  let looking = null;
  const faceKey = (f) => vkey(f.v.id, f.id), docOf = (f) => histories.get(faceKey(f)).doc;
  const lookedAt = (f) => { const one = looked.get(faceKey(f)); return one && one.key === JSON.stringify(docOf(f).objs) ? one.ids : null; };
  function lookOver(faces) {
    const over = rules.warn && rules.warn.over, left = over === 'off' || single || steps ? [] : faces.filter((f) => !lookedAt(f));
    if (!left.length || looking) return;
    looking = (async () => {
      let news = false;
      for (const f of left) {
        const doc = docOf(f), ids = await onDrawing(doc, { w: f.a.w, h: f.a.h }, tplOf, { art: artOf, artBox, fonts, dir }).catch(() => new Set());
        if (dead) return;
        looked.set(faceKey(f), { key: JSON.stringify(doc.objs), ids }); if (ids.size) news = true;
      }
      looking = null;
      // something to read that was not there when he agreed: he agrees again
      if (news && pv) { state.confirmed = false; drawSide(); }
    })();
  }

  // the alerts: what is wrong on the paper, and the way to fix it. What the template itself gives comes along, so «untouched» is the same set
  // of objects and «الكلام الجاهز» the template's own words, not a guess
  const inkOf = (o) => inkBox(o, fonts, dir);
  function notesAt(d0, a0, sure = null) {
    const row = a0.first ? tplOf(a0.first) : null, its = tplOf(madeFrom(d0));
    return notesForSheet({ rules, doc: d0, area: { ...a0, safe: config.limits && config.limits.safe }, px: sizes, ink: inkOf, onart: sure,
      samples: [T('emptyText'), ...[row, its].filter(Boolean).flatMap(wordsOf)],
      pristine: row ? D.applyTemplate(D.newDoc({ area: { w: a0.w, h: a0.h } }), row).objs : null,
      shape: { ...(config.shape || {}), first: a0.first || null, fonts: fonts.map((f) => f.id), dpi: config.shape && config.shape.dpi } });
  }

  // the picture on one side and what is said about it on the other, made once and kept while the preview is open: another face, or a tick,
  // never starts the other side again
  let pv = null;
  function drawPreview() {
    preview.hidden = state.step !== 'preview';
    if (preview.hidden) { still(); pv = null; setKids(preview); return; }
    if (!pv) {
      const nav = (by, name, ic) => el('button', { class: 'ib', type: 'button', 'data-nav': name, 'aria-label': T(name), title: T(name), onclick: () => flip(by) }, icon(ic, 'flip'));
      const one = pv = { view: zoomer(), shot: el('section', { class: 'shot' }), side: el('section', { class: 'pvs' }), name: el('p', { 'aria-live': 'polite' }), prev: nav(-1, 'prev', ICON.back), next: nav(1, 'next', ICON.next) };
      one.pager = el('div', { class: 'pager' }, one.prev, one.name, one.next);
      // a hand that goes sideways over the picture turns to the one after it
      let from = null;
      one.view.node.addEventListener('pointerdown', (e) => { from = e.button ? null : e.clientX; });
      one.view.node.addEventListener('pointercancel', () => { from = null; });
      one.view.node.addEventListener('pointerup', (e) => { const by = from == null ? 0 : e.clientX - from; from = null; if (Math.abs(by) > 40 && !turns && !one.view.zoomed) flip((by > 0) === (lang !== 'en') ? 1 : -1); });
      state.confirmed = false;
      setKids(preview, el('div', { class: 'pvwrap' }, one.shot, one.side));
    }
    drawScene(); drawSide();
  }

  /** What the preview turns through: every face of every version, each by its name — and first, where the product is a set of one design, all
   *  of it together. */
  const scenes = () => {
    if (build) return [{ v: activeVariant(), a: area, n: '' }];
    if (variants.length > 1) return variants.flatMap((v, i) => facesOf(v).map((a, at, l) => ({ v, a, n: variantName(v, i) + (l.length > 1 ? ' · ' + nameOf(a) : '') })));
    const v = variants[0], l = facesOf(v).map((a) => ({ v, a, n: nameOf(a) }));
    return copyAll && !onlyPhoto && TOGETHER[l.length] ? [{ v, all: true, n: T('allTogether') }, ...l] : l;
  };
  /** The pieces of a set as they stand together. */
  function setOf(v) {
    const l = facesOf(v), as = TOGETHER[l.length], H = 1600 * as.h, node = el('div', { class: 'pgbox set' });
    node.style.setProperty('--ra', String(round4(1600 / H))); node.style.aspectRatio = '1600/' + Math.round(H);
    l.forEach((a, i) => {
      const one = mini('set', a, v), ra = Number(one.style.getPropertyValue('--ra')) || 1, [x, y, turn] = as.at[i], w = as.wide(ra);
      Object.assign(one.style, { width: w / 16 + '%', left: (x - w / 2) / 16 + '%', top: (y - w / ra / 2) / H * 100 + '%', transform: turn ? `rotate(${turn}deg)` : '' });
      addKids(node, one);
    });
    return node;
  }
  function drawScene() {
    const all = scenes(), at = state.pvAt = Math.min(all.length - 1, Math.max(0, state.pvAt)), one = all[at], had = pv.pager.contains(document.activeElement);
    const big = turns ? roundOf(one.v, one.a, histories.get(vkey(one.v.id, String(one.a.id))).doc) : null, ground = config.shape && config.shape.scene;
    pv.shot.className = 'shot' + (ground ? ' ' + ground : '') + (magic && big.heat < 0.3 ? ' cold' : '');
    pv.view.put(big ? big.box : one.all ? setOf(one.v) : mini('pv', one.a, one.v));
    setKids(pv.name, el('b', { dir: 'auto', text: one.n }), ' ', el('small', {}, ...counted(T('ofFaces', at + 1, all.length), 'span')));
    pv.prev.disabled = !at; pv.next.disabled = at === all.length - 1;
    setKids(pv.shot, pv.view.node, big ? big.foot : null, all.length > 1 ? pv.pager : null);
    // the arrow that was pressed is off at the end of the row: the keyboard is left on the other one
    if (had) (document.activeElement === document.body || document.activeElement.disabled ? pv.prev.disabled ? pv.next : pv.prev : document.activeElement).focus({ preventScroll: true });
  }
  const flip = (by) => { const to = Math.min(scenes().length - 1, Math.max(0, state.pvAt + by)); if (to !== state.pvAt) { state.pvAt = to; drawScene(); } };

  /** What was picked on a version, under the product's name: the name in the book or on the cushion, the colour and the size, and the side
   *  that was added; a product with nothing to pick but its drawing says the drawing's name. */
  function pickedIn(v) {
    const opts = v.opts || {}, base = areas.find((a) => !a.opt), first = base && histories.get(vkey(v.id, String(base.id))).doc, out = [];
    if (steps) { const by = questions.find((x) => x.q.called), one = questions.find((x) => x.q.kind === 'text' && String(opts[x.key] || '').trim()); return !one ? '' : by && String(opts[by.key] || '').trim() ? filled(inLang(by.q.called), (k) => ({ v: String(opts[k] || '').trim() })) : String(opts[one.key]).trim(); }
    if (single && first) { const o = first.objs.find((x) => x.k === 'text' && x.off !== true); if (o && o.t.trim()) out.push(o.t.trim()); }
    for (const f of fields) {
      const c = f.check ? null : valueOf(f, opts), added = f.check && String(opts[f.key] ?? '') === '1' && areas.find((a) => a.opt === f.key);
      if (c) out.push(say(c) || String(c.value)); else if (f.check && base) out.push(added ? T('twoSides', nameOf(base), nameOf(added)) : nameOf(base));
    }
    if (!out.length && first && areas.length === 1 && offered(config.templates).length > 1) { const tpl = tplOf(madeFrom(first)); if (tpl) out.push(tpl[lang] || tpl.id); }
    return out.join(' · ');
  }

  /** «معاينة بالذكاء الاصطناعي», where the team picked it for this product: made when the customer asks and never by itself. The box is one for as
   *  long as the preview is open, so a tick beside it, or another face, leaves the picture where it is. */
  function aiCard() {
    const out = el('div', { class: 'ai-b', hidden: true, 'aria-live': 'polite' }), said = el('p', { role: 'status', text: T('aiSay') + ' ' + T('aiSent') }), word = el('span', { text: T('aiGo') }), go = el('button', { class: 'btn green', type: 'button' }, icon(ICON.eye), word), box = el('div', { class: 'ai' }, el('div', { class: 'ai-h' }, el('b', { text: T('aiName') }), el('span', { class: 'chip', text: T('aiTrial') })), out, said, go);
    let busy = false;
    go.onclick = async () => {
      if (busy) return; busy = true; go.setAttribute('aria-disabled', 'true'); const had = out.querySelector('img'); out.hidden = false; setKids(out, el('div', { class: 'w', text: T('aiWait') }));
      const at = scenes()[state.pvAt], pic = await smallPicture(at ? at.v : activeVariant()).catch(() => null), r = pic ? await aiPreview(pic) : { ok: false, data: {} }, why = r.data && r.data.error; busy = false;
      const made = r.ok && /^data:image\/(jpeg|png|webp);base64,/.test(r.data.image || '') ? el('img', { alt: T('aiAlt'), src: r.data.image }) : null, over = made ? !(r.data.left > 0) : why === 'max' || why === 'day';
      if (made || had) setKids(out, made || had); else { setKids(out); out.hidden = true; }
      said.textContent = made ? T('aiMade') + (over ? ' ' + T('aiMax') : '') : T(why === 'max' ? 'aiMax' : why === 'day' ? 'aiDay' : 'aiFail');
      if (over) go.remove(); else { go.removeAttribute('aria-disabled'); if (made) word.textContent = T('aiAgain'); }
    };
    return box;
  }
  /** The cart's own picture, on white and under 512 each way: what the tool takes. */
  async function smallPicture(v) {
    const from = await linePicture(v), k = Math.min(1, 504 / Math.max(from.width, from.height)), c = el('canvas', { width: Math.max(64, Math.round(from.width * k)), height: Math.max(64, Math.round(from.height * k)) }), g = c.getContext('2d');
    g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, c.width, c.height); g.drawImage(from, 0, 0, c.width, c.height);
    for (const q of [0.9, 0.75, 0.6, 0.4]) { const u = c.toDataURL('image/jpeg', q); if (u.length < 90000) return u; }
    return null;
  }

  function drawSide() {
    const team = review === 'team', faces = every(), had = pv.side.contains(document.activeElement);
    const line = (cls, ic, text, press = null) => el('div', { class: ('note ' + cls).trim() }, icon(ic), el('p', { text }), press ? el('button', { type: 'button', text: T('fix'), onclick: press }) : null);
    const again = el('button', { class: 'btn line', type: 'button', text: T('keepEditing'), onclick: () => toPage('design') });
    if (build) {
      setKids(pv.side, el('h1', { text: build.names.title }), el('div', { class: 'notes' }, line('good', ICON.check, T('allGood'))), el('p', { text: build.names.note }), el('button', { class: 'btn gold big', type: 'button', text: build.names.save, onclick: () => build.save(hist.doc) }), again);
      return;
    }
    // what stops the order stops it from any page; the team that fixes a design is told and never stopped
    const all = faces.flatMap((f) => notesAt(docOf(f), f.a, lookedAt(f)).map((x) => ({ ...x, level: team ? 'warning' : x.level, f })));
    // what the customer read and went past, on every face: it goes with the confirmation, for the reviewer
    state.notes = all.map(({ f, ...x }) => ({ ...x, area: f.id }));
    const change = (note, make) => { const h = histories.get(faceKey(note.f)), next = make(h.doc, note.f.a); if (!next) return; h.end(); h.push(next); state.sel = rest(); state.confirmed = false; commit({ paint: false, rebuild: false }); drawPreview(); };
    const one = (d, id) => { const next = D.clone(d); return [next, (next.objs || []).find((x) => x && x.id === id)]; };
    const open = (note, tab, sel) => {
      if (steps) { const at = questions.findIndex((x) => objOf(x.key) === note.id); const blank = questions.findIndex((x) => x.on === note.f.a && !has(x)); goQuestion(at >= 0 ? at : blank >= 0 ? blank : questions.findIndex((x) => x.on === note.f.a)); return; }
      state.step = 'design';
      if (note.f.v.id !== state.variant) switchVariant(note.f.v.id);
      if (note.f.id !== String(area.id)) goArea(note.f.id);
      state.tab = TAB_KEYS.includes(tab) ? tab : TAB_KEYS[0]; state.sel = sel ? note.id : rest();
      drawAll();
    };
    // «صلّحها»: what the page can put right by itself is put right, and the rest opens the place it is put right in
    const fixers = {
      clamp: (note) => change(note, (d, a) => fixNote(note, d, { ...a, safe: config.limits && config.limits.safe }, inkOf)),
      words: (note) => open(note, 'text', true),
      photos: (note) => open(note, 'photo', true),
      photo: (note) => open(note, 'photo', true),
      templates: (note) => open(note, 'tpl'),
      bigger: (note) => change(note, (d) => { const [next, o] = one(d, note.id); if (!o) return null; o.z = Math.max(Number(o.z) || 0, 2); return next; }),
      font: (note) => change(note, (d) => { const [next, o] = one(d, note.id); if (!o) return null; o.f = (config.fonts || [])[0]?.id; return next; }),
    };
    // the same alert on several places is one line that names them, or counts them where they are all on one page; a version says whose it is
    const sep = lang === 'en' ? ', ' : '، ', lines = variants.flatMap((v, i) => {
      const l = facesOf(v), many = l.length > 1, groups = new Map();
      for (const note of all) if (note.f.v === v) { const k = many || pages ? [note.k, note.level, note.t || ''].join('|') : note, g = groups.get(k); if (g) { g.n += 1; if (!g.at.includes(note.f.a)) g.at.push(note.f.a); } else groups.set(k, { ...note, n: 1, at: [note.f.a] }); }
      return [...groups.values()].map((g) => {
        const names = g.at.map(nameOf), where = !many ? (g.n > 1 ? ' (' + g.n + ')' : '') : ' (' + (names.length === l.length && names.length > 2 ? T('allFaces') : names.length > 4 ? names.slice(0, 3).join(sep) + T('andMore', names.length - 3) : names.join(sep)) + ')';
        return { ...g, said: (variants.length > 1 ? variantName(v, i) + ': ' : '') + noteText(g, lang, Number(config.shape && config.shape.letters)) + where };
      });
    }).sort((a, b) => (b.level === 'error') - (a.level === 'error'));
    const blocked = all.some((note) => note.level === 'error'), price = priceNow(), picked = variants.map(pickedIn).filter(Boolean);
    const ready = () => !blocked && (team || state.confirmed);
    const go = el('button', { class: 'btn gold big', type: 'button', text: review ? T(team ? 'saveTeam' : 'sendReview') : price ? T('toCart') + ' · ' + T('price', price) : T('toCart'), 'aria-disabled': String(!ready()) });
    const box = el('input', { type: 'checkbox', id: 'ok', checked: state.confirmed });
    // ticking the sentence only lets the button go: nothing is rebuilt under the customer's finger
    box.onchange = () => { state.confirmed = box.checked; go.setAttribute('aria-disabled', String(!ready())); if (told) { told.remove(); told = null; } };
    // what a press on the closed button says: one line, however many times it is pressed
    let told = null;
    const tell = (text) => { if (told) told.remove(); told = el('p', { class: 'err', role: 'alert', text }); addKids(pv ? pv.side : preview, told); };
    go.onclick = () => {
      // the preview is the last screen before the cart, so the gate and the questions are asked again here: a design that came back to
      // this screen from an older state does not reach «أضف للسلة»
      if (gateShut()) { toPage('design'); return; }
      if (unanswered()) { goQuestion(missing()); return; }
      if (blocked) { pv.side.querySelector('.note.bad button')?.focus(); return; } // the line above the button says what to do
      if (!ready()) { tell(T('mustConfirm')); return; }
      // still being looked at: said again means there is something to read first
      if (looking && rules.warn && rules.warn.over === 'stop') { looking.then(() => { if (go.isConnected) goToCart(go, tell); }); return; }
      goToCart(go, tell);
    };
    setKids(pv.side, el('h1', { text: T(team ? 'afterChange' : 'happyWith') }), aiPreview && !team ? (pv.ai ??= aiCard()) : null,
      el('div', { class: 'notes', role: 'status' }, ...(lines.length ? lines.map((x) => line(x.level === 'error' ? 'bad' : '', ICON.warn, x.said, () => fixers[x.fix]?.(x))) : [line('good', ICON.check, T('allGood'))])),
      picked.length ? el('p', {}, el('b', { text: (config.product && config.product.name) || '' }), ...picked.flatMap((x) => [el('br'), el('span', { dir: 'auto', text: x })])) : null,
      ...(blocked ? [el('p', { class: 'mustn', role: 'status', text: T('fixFirst') })] : team ? [el('p', { text: T('teamLine') })]
        : [el('p', { text: ownLine() }), el('label', { class: 'agree' }, box, el('span', { text: (rules.sure && rules.sure[lang]) || T('confirm') }))]),
      go, again);
    if (had) (pv.side.querySelector('.note button') || (box.isConnected ? box : go)).focus({ preventScroll: true });
    lookOver(faces);
  }

  /** One place of the product with its design on it, `w` across (the prototype's `compose`): cut to the product and under its shade, as on the
   *  board. A picture the page may not read is not one it can draw on: the design alone, on what it is printed on. */
  async function onProduct(v, a, w) {
    const p = a.pic, url = p && inColour(a, v), img = p && readable(url) ? await pictureAt(url) : null, h = histories.get(vkey(v.id, String(a.id))), doc = h ? h.doc : hist.doc, bg = engraved ? null : doc.bg;
    if (!img) return laid({ ...doc, bg: bg || groundOf(v) || '#FFFFFF' }, a, w, lookNow(v));
    const [c, over] = [0, 1].map(() => el('canvas', { width: w, height: Math.round(w * p.h / p.w) })), at = [p.x * c.width, p.y * c.height, p.bw * c.width, p.bh * c.height], g = c.getContext('2d'), q = over.getContext('2d'), { mask, shade } = await lookOf(url, p);
    const [f, m, dim] = await Promise.all([laid({ ...doc, bg }, a, Math.max(8, Math.round(at[2])), lookNow(v)), mask && pictureAt(mask), shade && pictureAt(shade)]);
    q.drawImage(f, ...at); if (m) { q.globalCompositeOperation = 'destination-in'; q.drawImage(m, 0, 0, c.width, c.height); }
    g.drawImage(img, 0, 0, c.width, c.height); g.drawImage(over, 0, 0); if (dim) g.drawImage(dim, 0, 0, c.width, c.height);
    return c;
  }
  /** What the cart, the order and the email show, 600 across — the prototype's own line: the product with this design on it, what turns turned a
   *  little, the pieces of a set together. */
  async function linePicture(v) {
    const l = facesOf(v), set = copyAll && !onlyPhoto && TOGETHER[l.length], on = (turns && await come) || null, c = el('canvas', { width: 600, height: on ? 540 : set ? Math.round(600 * set.h) : 1 }), g = c.getContext('2d');
    if (on) { const h = histories.get(vkey(v.id, String(l[0].id))); paint(c, on, await laid(h.doc, l[0], 1200), { u: spin ? 0.5 : 0.62 }); return c; }
    if (!set) return onProduct(v, l[0] || area, 600);
    for (const [i, a] of l.entries()) { // where they stand is measured on a sheet 1600 wide
      const r = a.pic ? a.pic.w / a.pic.h : a.w / a.h, [x, y, turn] = set.at[i], w = set.wide(r) * 0.375, one = await onProduct(v, a, Math.round(w));
      g.save(); g.translate(x * 0.375, y * 0.375); g.rotate(turn * Math.PI / 180); g.drawImage(one, -w / 2, -w * one.height / one.width / 2, w, w * one.height / one.width); g.restore();
    }
    return c;
  }
  // Best effort on purpose: a picture that failed to upload must not stop a sale, and the line still says its number and its variant without it.
  async function uploadPicture(v = null) {
    try {
      const c = await linePicture(v || activeVariant()), blob = await new Promise((ok) => c.toBlob(ok, 'image/png'));
      if (!blob || !(blob.size > 0) || blob.size > 2 * 1024 * 1024) return false;
      const started = await previewStart({ bytes: blob.size, ...(v ? { key: v.id } : {}) });
      if (!started.ok || !started.data || !started.data.url) return false;
      const sent = await uploadFile(started.data.url, blob, { 'content-type': 'image/png', 'x-upsert': 'true' });
      if (!sent || sent.ok === false) return false;
      const done = await previewDone({ path: started.data.path, ...(v ? { key: v.id } : {}) });
      return !!(done && done.ok);
    } catch { return false; }
  }

  async function goToCart(btn, tell) {
    const label = btn.textContent, stop = (text) => { btn.setAttribute('aria-disabled', 'false'); btn.textContent = label; tell(text); };
    btn.setAttribute('aria-disabled', 'true'); btn.textContent = T(review ? 'sending' : 'adding');
    if (!await savedUpToDate()) { stop(state.conflict ? T('conflictText') : state.rateLimited ? T('busyNow') : T('saveFailed')); return; }
    if (review) await uploadPicture(); // the confirmation closes an order's design, so its picture goes first
    const c = await confirmDesign({ version: state.version, notes: state.notes || [] });
    // the picture goes up before the cart asks for its lines: the line carries it, so it has to be there first
    if (c.ok && !review) await uploadPicture();
    if (!c.ok) { stop(c.status === 429 ? T('busyNow') : T('saveFailed')); return; }
    if (review) { if (sent) sent(review === 'team'); return; }
    const r = await cart();
    if (!r.ok) { stop(T('failed')); return; }
    // a design in several versions is a line for each: every line shows its own version
    if (r.keys && r.keys.length) await Promise.all(variants.filter((v) => r.keys.includes(v.id)).map((v) => uploadPicture(v)));
    leave(r.url);
  }

  // ---------------------------------------------------------------- the keys
  document.addEventListener('keydown', (e) => {
    if (dead || document.querySelector('dialog[open]')) return;
    // a key pressed inside a box belongs to the box: the arrows in a line of words move the cursor, not the design
    if (e.target && e.target.closest && e.target.closest('input,textarea,select,[contenteditable=""],[contenteditable="true"]')) return;
    const on = state.step === 'design' && !design.locked && !steps && !gateShut(), k = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && (k === 'z' || k === 'y')) { e.preventDefault(); if (on) { if (k === 'y' || e.shiftKey) redo(); else undo(); } return; }
    if (!on || !state.sel) return;
    if (k === 'escape') { if (!rest()) { e.preventDefault(); select(null); } return; } // Escape lets go of what is picked, not of the popup around us
    if (k === 'delete' || k === 'backspace') { if (!locked) { e.preventDefault(); removeSelected(); } return; }
    if (!['arrowleft', 'arrowright', 'arrowup', 'arrowdown'].includes(k)) return;
    // the arrows of a tab, of a row and of a layer are its own
    if (e.target && e.target.closest && e.target.closest('[role=tab],[data-grip]')) return;
    const d = D.clone(hist.doc), o = d.objs.find((x) => x.id === state.sel);
    if (!o || stays(o)) return;
    e.preventDefault();
    const step = e.shiftKey ? 5 : 1, to = [o.x + (k === 'arrowleft' ? -step : k === 'arrowright' ? step : 0), o.y + (k === 'arrowup' ? -step : k === 'arrowdown' ? step : 0)];
    // each press is its own step, so «تراجع» walks the moves back one at a time
    D.moveObj(d, o.id, ...(single ? inside(o, ...to) : to));
    hist.end(); hist.push(d); commit();
  }, { signal: off.signal });

  // ---------------------------------------------------------------- start
  if (steps) {
    // a choice that is printed starts on its first one, and what is on every page is laid from the answers that are kept
    for (const one of questions) for (const b of boxesOf(one)) if (b.kind === 'choice' && (b.words || paged(one.on)) && !answered(b.key) && b.choices?.[0]) optsOf()[b.key] = String(b.choices[0].value);
    questions.forEach(layAnswer);
  }
  state.sel = rest();
  // the team that opens an order's design finds its words first: that is what gets changed most
  if (review === 'team' && !steps && !state.sel) {
    const said = hist.doc.objs.find((o) => o.k === 'text' && o.off !== true && heldAs(o) !== 'all');
    if (said && TAB_KEYS.includes('text')) { state.tab = 'text'; state.sel = said.id; } else if (TAB_KEYS.includes('photo')) state.tab = 'photo';
  }
  drawAll();
  if (empty) scheduleSave();
  if (Object.keys(photos).length) pictureSizes(photos).then((l) => {
    if (dead) return;
    Object.assign(sizes, l);
    if (state.step === 'preview') { drawPreview(); return; }
    if (steps) { drawQPreview(); return; }
    if (gateShut()) return;
    drawStage(); drawAreas();
    // a box the customer is already typing in stays where it is
    if (!panel.contains(document.activeElement)) drawPanel();
  });
  onWindow('resize', () => { if (!dead && state.step === 'design' && !steps && !gateShut()) drawStage(); });
  return {
    drawAll, state, commit, select,
    get doc() { return hist.doc; },
    destroy() { dead = true; off.abort(); fits.disconnect(); clearTimeout(timer); clearTimeout(retry); clearTimeout(small.wait); clearTimeout(thumbAt); still(); },
  };
}
