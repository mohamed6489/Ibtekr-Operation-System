// What the page says before the cart (P5, decision 53): the prototype's own alerts, in its own words — what the customer should look at
// before their design is printed, whether it stops them (an error) or only warns them, and what «صلّحها» does about it.
//   empty      a face with nothing on it at all                            always stops
//   name       a product made of a name, and the name is still the sample  always stops
//   hole       a photo place of the template that has no photo in it       «مكان صورة فاضي»
//   weak       a photo with too few pixels for its place on the paper      «صورة ضعيفة»
//   sample     words left as the template brought them                     «كلام لسه زي ما هو»
//   untouched  the whole design is still the template it opened on              the same
//   cut        a photo that hangs over the print area                      «حاجة هتتقص»
//   edge       words outside the safe line                                      the same
//   onart      words lying on the drawing                                  «كلام مايتقريش»
//   hidden     words behind a photo                                             the same
//   unreadable words too small for the paper, or a font this product does not have
//   blank      a line with no words in it
// The settings («قبل ما يضيف للسلة») say of each group whether it stops, warns or is left out. A note is only raised when its own fact is
// true. Plain ESM, no DOM, no I/O, so the same rules run in the page and in the tests: what can only be seen — how wide the words are in
// their font, and what they lie on — is looked at by legible.js and handed in.

import { textPlan } from './render.js';

export const NOTE_KINDS = ['weak', 'empty', 'untouched', 'cut', 'unreadable', 'hole', 'edge', 'sample', 'blank', 'name', 'hidden', 'onart'];
/** The settings' own names for them, and what each may say: `stop` · `tell` · `off`. */
const RULE_OF = { weak: 'weak', hole: 'hole', untouched: 'same', sample: 'same', cut: 'out', edge: 'out', unreadable: 'over', hidden: 'over', onart: 'over' };
/** What a photo needs of the print file's own resolution: half of it, less by 40% when the settings are easy, all of it when strict. */
const SLACK = { easy: 0.3, normal: 0.5, strict: 1 };
/** A text smaller than this, in millimetres, is not readable on paper. */
export const MIN_READABLE_MM = 2;
const n = (v, d = NaN) => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : d);
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
export const words = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();
/** The safe line round the design: as far in as the product's own settings say (`area.safe`), three millimetres where they say nothing —
 *  and never so far that a small face has no room left. */
export const safeOf = (area) => { const small = Math.min(n(area?.w, 0), n(area?.h, 0)), own = n(area?.safe, 3); return own === 3 ? Math.min(3, small * 0.1) : Math.min(Math.max(0, own), small * 0.25); };

/** The box an object takes on the paper, turned: the corners of its own rectangle, rotated about its middle. Words are as wide as their
 *  ink (`ink`, from the page); without it, as the page's own estimate has them — never as wide as the room they were given. */
export function boxOf(o, ink = null) {
  const a = ((n(o.a, 0) || 0) * Math.PI) / 180, cos = Math.cos(a), sin = Math.sin(a);
  let one = null;
  if (o.k === 'text') {
    one = ink;
    if (!one) { const p = textPlan(o), h = p.lines.length * p.lead; one = { l: -p.widest / 2, r: p.widest / 2, t: -h / 2, b: h / 2 }; }
  } else { const w = n(o.w, 0) / 2, h = n(o.h, 0) / 2; one = { l: -w, r: w, t: -h, b: h }; }
  const at = [[one.l, one.t], [one.r, one.t], [one.r, one.b], [one.l, one.b]].map(([x, y]) => [n(o.x, 0) + x * cos - y * sin, n(o.y, 0) + x * sin + y * cos]);
  const xs = at.map((p) => p[0]), ys = at.map((p) => p[1]);
  return { l: Math.min(...xs), r: Math.max(...xs), t: Math.min(...ys), b: Math.max(...ys) };
}

/** Is a point of the paper inside the face's own shape, `pad` millimetres from its edge? */
function inShape(area, x, y, pad) {
  const w = n(area.w, 0), h = n(area.h, 0), X = w / 2 + (x - w / 2) * (1 + (2 * pad) / w), Y = h / 2 + (y - h / 2) * (1 + (2 * pad) / h);
  if (area.shape === 'circle') return ((X - w / 2) / (w / 2)) ** 2 + ((Y - h / 2) / (h / 2)) ** 2 <= 1;
  if (area.shape === 'arch' && Y < h * 0.45) return Y >= 0 && ((X - w / 2) / (w / 2)) ** 2 + ((Y - h * 0.45) / (h * 0.45)) ** 2 <= 1;
  return X >= 0 && X <= w && Y >= 0 && Y <= h;
}

/** Will a part of this be lost? A photo: when less than 92% of it is on the paper, unless it fills the paper from side to side. Words:
 *  when they pass the safe line, a millimetre of slack given. */
export function isCut(o, area, ink = null) {
  const w = n(area?.w, 0), h = n(area?.h, 0);
  if (!w || !h) return false;
  const b = boxOf(o, ink);
  if (o.k === 'text') {
    const safe = safeOf(area);
    if (b.l < safe - 1 || b.t < safe - 1 || b.r > w - safe + 1 || b.b > h - safe + 1) return true;
    return !!area.shape && area.shape !== 'rect' && [b.l, b.r].some((x) => [b.t, b.b].some((y) => !inShape(area, x, y, safe * 0.6)));
  }
  const size = (b.r - b.l) * (b.b - b.t);
  if (!size || (b.l <= 0 && b.r >= w) || (b.t <= 0 && b.b >= h)) return false;
  return (Math.max(0, Math.min(b.r, w) - Math.max(b.l, 0)) * Math.max(0, Math.min(b.b, h) - Math.max(b.t, 0))) / size < 0.92;
}

/** Does this photo have the pixels its place needs, at the product's own dpi and as near as the customer brought it? Unknown pixel sizes
 *  are not called weak. */
export function isWeak(o, area, px, dpi, slack = SLACK.normal) {
  if (o.k !== 'photo' && !(o.k === 'frame' && o.p)) return false;
  const asset = px && px[o.p];
  const a = n(asset?.w, 0), b = n(asset?.h, 0), w = n(o.w, 0), h = n(o.h, 0);
  if (!a || !b || !w || !h) return false;
  return 25.4 / (Math.max(w / a, h / b) * Math.max(1, n(o.zm, 1))) < (n(dpi, 0) || 150) * slack;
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

/** Words behind a photo that sits above them: two of three places along their middle are covered. */
function isHidden(o, above, ink) {
  const b = boxOf(o, ink), y = (b.t + b.b) / 2;
  return above.some((x) => { if (x.k !== 'photo' && !(x.k === 'frame' && x.p)) return false; const q = boxOf(x); return [0.25, 0.5, 0.75].filter((at) => { const X = b.l + (b.r - b.l) * at; return X > q.l && X < q.r && y > q.t && y < q.b; }).length > 1; });
}

/** The notes for one sheet: its own objects, its own size, the product's own numbers — each at the level the settings give it. */
export function notesForSheet({ rules = null, ...one }) {
  const warn = rules && isObj(rules.warn) ? rules.warn : {};
  const all = sheetNotes(one, SLACK[rules && rules.sharp] || SLACK.normal);
  const said = all.filter((x) => warn[RULE_OF[x.k]] !== 'off').map((x) => { const say = warn[RULE_OF[x.k]]; return say ? { ...x, level: say === 'stop' ? 'error' : 'warning' } : x; });
  // «ماغيّرتش فيه حاجة» says it all by itself: of a design nobody touched only what stops the order is said beside it
  return said.some((x) => x.k === 'untouched') ? said.filter((x) => x.k === 'untouched' || x.level === 'error') : said;
}
function sheetNotes({ doc, area, shape = {}, px = {}, pristine = null, samples = [], ink = null, onart = null }, slack) {
  const out = [], add = (k, o, fix, level = 'warning', more = null) => out.push({ k, id: o ? o.id : k, level, fix, ...more });
  const objs = (Array.isArray(doc?.objs) ? doc.objs : []).filter((o) => isObj(o) && o.off !== true);
  const fonts = Array.isArray(shape.fonts) ? shape.fonts : null, sample = new Set(samples.map(words).filter(Boolean));
  const written = objs.filter((o) => o.k === 'text' && words(o.t) && !sample.has(words(o.t)));
  // a product made of a name is not made without one: the sample's own name is nobody's
  if (shape.single && !written.length) { add('name', objs.find((o) => o.k === 'text') || null, 'words', 'error'); return out; }
  // a face with nothing on it is not printed: it stops the order, whatever the settings say
  if (!objs.length) { add('empty', null, 'templates', 'error'); return out; }
  const still = isUntouched(doc, area, shape, pristine);
  if (still) add('untouched', null, 'templates');
  objs.forEach((o, i) => {
    if (o.k === 'frame' && !o.p) { add('hole', o, 'photo', 'error'); return; }
    if (o.k === 'photo' || o.k === 'frame') {
      if (isWeak(o, area, px, shape.dpi, slack)) add('weak', o, 'photos');
      if (isCut(o, area)) add('cut', o, 'clamp');
    } else if (o.k === 'text') {
      if (!words(o.t)) { add('blank', o, 'words'); return; }
      const box = typeof ink === 'function' ? ink(o) : null;
      const held = o.hold === 'all'; // words that are part of the template's drawing are the team's: nothing the customer can put right
      if (!held && sample.has(words(o.t))) add('sample', o, 'words', 'warning', { t: words(o.t) });
      if (!held && isCut(o, area, box)) add('edge', o, 'clamp');
      const small = n(o.z, 0) < Math.max(MIN_READABLE_MM, n(shape.minText, 0));
      if (small || (fonts && o.f && !fonts.includes(String(o.f)))) add('unreadable', o, small ? 'bigger' : 'font');
      if (isHidden(o, objs.slice(i + 1), box)) add('hidden', o, 'words');
      else if (!held && onart && onart.has(o.id)) add('onart', o, 'words');
    }
  });
  return out;
}

/** Every sheet of the document the customer is on, and the notes of each — one list, with the sheet it belongs to. */
export function notesFor({ doc, areas = [], ...rest }) {
  const sheets = doc && Number(doc.v) === 3 && Array.isArray(doc.variants)
    ? (doc.variants.find((v) => v.id === doc.active) || doc.variants[0])?.areas || []
    : (Array.isArray(doc?.areas) ? doc.areas : doc ? [doc] : []);
  const out = [];
  for (const sheet of sheets) {
    const area = areas.find((a) => a.id === sheet.id) || { w: sheet.w, h: sheet.h };
    for (const note of notesForSheet({ ...rest, doc: sheet, area })) out.push({ ...note, area: sheet.id });
  }
  return out;
}

/** «صلّحها»: what the page does. What hangs over the edge is put back inside — words inside the safe line, made smaller only when they
 *  are wider than the room (the only one the page can fix by itself); the rest send the customer to the place that fixes them. Returns a
 *  document for a fix that changes it, or null for a place to go. */
export function fixNote(note, doc, area, ink = null) {
  if (!note || note.fix !== 'clamp') return null;
  const next = JSON.parse(JSON.stringify(doc || {}));
  const o = (Array.isArray(next.objs) ? next.objs : []).find((x) => x && x.id === note.id);
  if (!o) return null;
  const pad = o.k === 'text' ? safeOf(area) + (area?.shape && area.shape !== 'rect' ? safeOf(area) : 0) : 0, w = n(area?.w, 0) - pad * 2, h = n(area?.h, 0) - pad * 2;
  const see = () => boxOf(o, typeof ink === 'function' ? ink(o) : null);
  let b = see();
  if (o.k === 'text') { const k = Math.min(1, w / (b.r - b.l), h / (b.b - b.t)); if (k < 1) { o.z = Math.max(MIN_READABLE_MM, Math.round(n(o.z, 0) * k * 98) / 100); b = see(); } }
  const dx = b.l < pad ? pad - b.l : b.r > pad + w ? pad + w - b.r : 0;
  const dy = b.t < pad ? pad - b.t : b.b > pad + h ? pad + h - b.b : 0;
  o.x = Math.round(Math.min(Math.max(n(o.x, 0) + dx, 0), n(area?.w, 0)) * 100) / 100;
  o.y = Math.round(Math.min(Math.max(n(o.y, 0) + dy, 0), n(area?.h, 0)) * 100) / 100;
  // a round or an arched face is narrower than its box: the words are brought towards its middle until they are inside it
  for (let i = 0; i < 40 && o.k === 'text' && isCut(o, area, typeof ink === 'function' ? ink(o) : null); i += 1) { o.x = Math.round((o.x + (n(area.w, 0) / 2 - o.x) * 0.1) * 100) / 100; o.y = Math.round((o.y + (n(area.h, 0) / 2 - o.y) * 0.1) * 100) / 100; }
  return next;
}

/** The sentence the customer reads, in their own language: what is wrong. The prototype's own words. */
export const NOTE_TEXT = {
  ar: {
    weak: 'صورة جودتها ضعيفة وممكن تطلع مش واضحة',
    empty: 'لسه فاضي',
    untouched: 'التصميم لسه زي ما فتحته بالظبط — ماغيّرتش فيه حاجة.',
    cut: 'جزء من صورة برّه مساحة الطباعة وهيتقص',
    hole: 'مكان صورة لسه فاضي',
    unreadable: 'الكلام ده صغير أوي للورق، أو الخط مش متاح للمنتج ده.',
    edge: 'كلام طالع برّه مساحة الأمان وممكن يتقص',
    sample: 'لسه مكتوب الكلام الجاهز: «{t}»',
    blank: 'فيه كلام فاضي',
    name: 'اكتب الاسم الأول',
    letter: 'اكتب الحرف الأول',
    hidden: 'كلام مستخبي ورا صورة',
    onart: 'كلام راكب على الرسمة وممكن مايتقريش',
  },
  en: {
    weak: 'A photo is low quality and may print blurry',
    empty: 'Still empty',
    untouched: 'The design is still exactly the template it opened on — nothing was changed.',
    cut: 'Part of a photo is outside the print area and will be cut',
    hole: 'A photo frame is still empty',
    unreadable: 'These words are too small for the paper, or this font is not one the product has.',
    edge: 'Text is outside the safe area and may be cut',
    sample: 'Still the sample text: “{t}”',
    blank: 'A text is empty',
    name: 'Write the name first',
    letter: 'Write the letter first',
    hidden: 'Some words are hidden behind a photo',
    onart: 'Some words sit on the drawing and may be hard to read',
  },
};
/** One note in the customer's language; a product of one letter asks for its letter. */
export const noteText = (note, lang, letters = 0) => { const t = NOTE_TEXT[lang] || NOTE_TEXT.ar; return (t[note.k === 'name' && letters > 0 && letters < 4 ? 'letter' : note.k] || '').replace('{t}', note.t || ''); };
export const FIX_TEXT = { ar: { clamp: 'صلّحها', photos: 'صورة أوضح', photo: 'حط صورة', templates: 'ابدأ من قالب', bigger: 'كبّر الكلام', font: 'خط تاني', words: 'صلّحها' },
  en: { clamp: 'Fix it', photos: 'A sharper picture', photo: 'Add a photo', templates: 'Start from a template', bigger: 'Make the words bigger', font: 'Another font', words: 'Fix it' } };
