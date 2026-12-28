// The five alerts the page shows before the cart (P5): what the customer should look at before their design is printed, the sentence in
// their own language, whether it stops them (an error) or only warns them, and what «صلّحها» does about it.
//   weak       a photo that does not have the pixels its place on the paper needs — printed, it is a blur
//   empty      a face or a page with nothing on it at all
//   untouched  the design is still the product's own first template: nothing was made
//   cut        something hangs over the edge of the print area, and the edge of the paper is not printed
//   hole       a photo place of the template that has no photo in it
//   unreadable words too small for the paper, or a font this product does not have
// A note is only raised when its own fact is true: an empty face raises `empty`, never `cut`; a cup nobody touched raises `untouched`,
// never `weak`. Plain ESM, no DOM, no I/O, so the same rules run in the page and in the tests.

export const NOTE_KINDS = ['weak', 'empty', 'untouched', 'cut', 'unreadable', 'hole'];
/** The settings' own names for them («الإعدادات › قبل ما يضيف للسلة»), and what each may say: `stop` · `tell` · `off`. */
const RULE_OF = { weak: 'weak', hole: 'hole', untouched: 'same', cut: 'out', unreadable: 'over' };
const SLACK = { easy: 0.45, normal: 0.9, strict: 1 };
/** A text smaller than this, in millimetres, is not readable on paper. */
export const MIN_READABLE_MM = 2;
const n = (v, d = NaN) => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : d);
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** The box an object takes on the paper, turned: the corners of its own rectangle, rotated about its middle. */
export function boxOf(o) {
  const w = n(o.w, 0), h = n(o.h, 0), a = ((n(o.a, 0) || 0) * Math.PI) / 180;
  // a text's own box is its width limit and its line height; a photo, a frame and a drawing carry theirs
  const bw = o.k === 'text' ? Math.min(n(o.mw, w || 0) || 0, w || 1e9) || Math.max(n(o.z, 0) * 2, 1) : w;
  const bh = o.k === 'text' ? Math.max(n(o.z, 0), 1) : h;
  const dx = Math.abs(Math.cos(a)) * bw / 2 + Math.abs(Math.sin(a)) * bh / 2;
  const dy = Math.abs(Math.sin(a)) * bw / 2 + Math.abs(Math.cos(a)) * bh / 2;
  return { l: n(o.x, 0) - dx, r: n(o.x, 0) + dx, t: n(o.y, 0) - dy, b: n(o.y, 0) + dy };
}

/** Is any part of this object off the paper? A millimetre of slack, so a piece drawn to the very edge is not called cut. */
export function isCut(o, area) {
  const w = n(area?.w, 0), h = n(area?.h, 0);
  if (!w || !h) return false;
  const b = boxOf(o);
  return b.l < -1 || b.t < -1 || b.r > w + 1 || b.b > h + 1;
}

/** Does this photo have the pixels its place needs, at the product's own dpi? Unknown pixel sizes are not called weak. */
export function isWeak(o, area, px, dpi, slack = SLACK.normal) {
  if (o.k !== 'photo' && !(o.k === 'frame' && o.p)) return false;
  const asset = px && px[o.p];
  const a = n(asset?.w, 0), b = n(asset?.h, 0);
  if (!a || !b) return false;
  const rate = n(dpi, 0) || 150;
  const needW = (n(o.w, 0) / 25.4) * rate, needH = (n(o.h, 0) / 25.4) * rate;
  // a tenth of slack: a picture a hair under is not a blur — more or less of it where the settings say so
  return a < needW * slack || b < needH * slack;
}

/** The design is still the template the product opened on, exactly as the page made it: nothing added, moved or written over. The page
 *  hands in `pristine` — the objects the template itself gives — so «untouched» is the same set, not a guess. Without it, a design of
 *  nothing but the template's own drawings counts as untouched. */
export function isUntouched(doc, area, shape, pristine) {
  const objs = (Array.isArray(doc?.objs) ? doc.objs : []).filter((o) => isObj(o) && o.off !== true);
  if (!objs.length) return false; // nothing at all is «empty», not «untouched»
  const r = (v) => Math.round((n(v, 0) || 0) * 10) / 10;
  const key = (o) => JSON.stringify([o.k, o.tpl ?? null, o.t ?? null, o.f ?? null, o.c ?? null, r(o.x), r(o.y), r(o.w), r(o.h), r(o.z), o.over === true]);
  const first = shape?.first ? String(shape.first) : null;
  const bare = first ? first.replace(/^[a-z0-9]+-/, '') : null;
  const ofFirst = (o) => !first || String(o.tpl) === first || String(o.tpl) === bare;
  if (!Array.isArray(pristine)) return objs.every((o) => o.k === 'art' && ofFirst(o));
  const want = pristine.filter(isObj).map(key).sort(), got = objs.map(key).sort();
  return want.length === got.length && want.every((k, i) => k === got[i]);
}

/** The notes for one sheet: its own objects, its own size, the product's own numbers. */
export function notesForSheet({ rules = null, ...one }) {
  const warn = rules && isObj(rules.warn) ? rules.warn : {};
  const all = sheetNotes(one, SLACK[rules && rules.sharp] || SLACK.normal);
  // «ماغيّرتش فيه حاجة» says it all by itself, unless an empty photo place is what stops the order
  return all.filter((x) => x.k !== 'hole' || warn.hole === 'stop' || !all.some((y) => y.k === 'untouched'))
    .flatMap((x) => { const say = warn[RULE_OF[x.k]]; return say === 'off' ? [] : [say ? { ...x, level: say === 'stop' ? 'error' : 'warning' } : x]; });
}
function sheetNotes({ doc, area, shape = {}, px = {}, pristine = null }, slack) {
  const out = [];
  const objs = (Array.isArray(doc?.objs) ? doc.objs : []).filter((o) => isObj(o) && o.off !== true);
  const fonts = Array.isArray(shape.fonts) ? shape.fonts : null;
  if (!objs.length) return [{ k: 'empty', id: 'empty', level: 'warning', fix: 'templates' }];
  // a place with no photo prints as a grey block, whoever drew it
  for (const o of objs) if (o.k === 'frame' && !o.p) out.push({ k: 'hole', id: o.id, level: 'warning', fix: 'photo' });
  if (isUntouched(doc, area, shape, pristine)) return [{ k: 'untouched', id: 'untouched', level: 'warning', fix: 'templates' }, ...out];
  for (const o of objs) {
    if (isCut(o, area)) out.push({ k: 'cut', id: o.id, level: 'error', fix: 'clamp' });
    if (isWeak(o, area, px, shape.dpi, slack)) out.push({ k: 'weak', id: o.id, level: 'warning', fix: 'photos' });
    if (o.k === 'text') {
      const small = n(o.z, 0) < Math.max(MIN_READABLE_MM, n(shape.minText, 0));
      const missing = fonts && o.f && !fonts.includes(String(o.f));
      if (small || missing) out.push({ k: 'unreadable', id: o.id, level: 'error', fix: small ? 'bigger' : 'font' });
    }
  }
  return out;
}

/** Every sheet of the document the customer is on, and the notes of each — one list, with the sheet it belongs to. */
export function notesFor({ doc, areas = [], shape = {}, px = {}, lang = 'ar', rules = null }) {
  const sheets = doc && Number(doc.v) === 3 && Array.isArray(doc.variants)
    ? (doc.variants.find((v) => v.id === doc.active) || doc.variants[0])?.areas || []
    : (Array.isArray(doc?.areas) ? doc.areas : doc ? [doc] : []);
  const out = [];
  for (const sheet of sheets) {
    const area = areas.find((a) => a.id === sheet.id) || { w: sheet.w, h: sheet.h };
    for (const note of notesForSheet({ doc: sheet, area, shape, px, lang, rules })) out.push({ ...note, area: sheet.id });
  }
  return out;
}

/** «صلّحها»: what the page does. A cut object is put back inside the paper (the only one the page can fix by itself); the rest send the
 *  customer to the place that fixes them. Returns a document for a fix that changes it, or null for a place to go. */
export function fixNote(note, doc, area) {
  if (!note || note.fix !== 'clamp') return null;
  const next = JSON.parse(JSON.stringify(doc || {}));
  const objs = Array.isArray(next.objs) ? next.objs : [];
  const o = objs.find((x) => x && x.id === note.id);
  if (!o) return null;
  const w = n(area?.w, 0), h = n(area?.h, 0);
  const b = boxOf(o);
  const dx = b.l < 0 ? -b.l : b.r > w ? w - b.r : 0;
  const dy = b.t < 0 ? -b.t : b.b > h ? h - b.b : 0;
  o.x = Math.round(Math.min(Math.max(n(o.x, 0) + dx, 0), w) * 100) / 100;
  o.y = Math.round(Math.min(Math.max(n(o.y, 0) + dy, 0), h) * 100) / 100;
  return next;
}

/** The sentence the customer reads, in their own language: what is wrong, and what «صلّحها» will do. */
export const NOTE_TEXT = {
  ar: {
    weak: 'الصورة دي دقتها قليلة لمكانها على الورق، وممكن تطلع مش واضحة في الطباعة.',
    empty: 'الوش ده فاضي: مفيش عليه أي حاجة.',
    untouched: 'التصميم لسه زي ما فتحته بالظبط — ماغيّرتش فيه حاجة.',
    cut: 'فيه حاجة طالعة بره مكان الطباعة، والجزء اللي بره مش هيتطبع.',
    hole: 'فيه مكان صورة لسه فاضي، وهيتطبع فاضي.',
    unreadable: 'الكلام ده صغير أوي للورق، أو الخط مش متاح للمنتج ده.',
  },
  en: {
    weak: 'This picture is too small for the place it takes on the paper: printed, it will be a blur.',
    empty: 'This face is empty: there is nothing on it.',
    untouched: 'The design is still exactly the template it opened on — nothing was changed.',
    cut: 'Something hangs over the edge of the print area, and what is over the edge is not printed.',
    hole: 'A photo place is still empty, and it prints empty.',
    unreadable: 'These words are too small for the paper, or this font is not one the product has.',
  },
};
export const FIX_TEXT = { ar: { clamp: 'صلّحها', photos: 'صورة أوضح', photo: 'حط صورة', templates: 'ابدأ من قالب', bigger: 'كبّر الكلام', font: 'خط تاني' },
  en: { clamp: 'Fix it', photos: 'A sharper picture', photo: 'Add a photo', templates: 'Start from a template', bigger: 'Make the words bigger', font: 'Another font' } };
