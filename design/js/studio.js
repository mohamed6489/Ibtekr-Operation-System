// The same page, told what to draw by the system instead of by the function (?studio=1, inside «اعمل تصميمك» in the system):
//   try    «المعاينة»: the customer's page exactly, on settings that are not saved yet. Nothing it does is kept — a photo stays in this
//          tab, and «أضف للسلة» only says so to the system.
//   build  a template's own drawing: the picture, the places for the customer's photos and the words. «احفظ» gives them back.
// It speaks to the address that framed it alone (js/frame.js), and it never calls the function.
import { answer, onStudio } from './frame.js';
import { loadFonts } from './fonts.js';
import { mount } from './editor.js';
import { addFrame, setFrameShape, uid } from './doc.js';
import { TEXT } from './text.js';

const NAMES = { art: 'الرسمة', frame: 'أماكن الصور', preview: 'المعاينة', save: 'احفظ الرسمة', title: 'العميل هيبدأ من الشكل ده', note: 'أماكن الصور الفاضية العميل بيحط فيها صوره، والكلام بيغيّره بكلامه.' };
const UI = { put: 'ارفع الرسمة', swap: 'بدّل الرسمة', drop: 'شيل الرسمة', fill: 'تملا المساحة', whole: 'كلها تبان', kinds: 'PNG أو JPG أو WebP لحد 20 ميجا', cut: 'PNG أو JPG. هتتحوّل للون الحفر لوحدها', bad: 'مقدرناش نفتح الصورة دي. جرّب صورة تانية.',
  carry: 'اسحبها على المنتج أو شد أركانها لحد ما تظبط.', same: 'دي رسمة القالب دلوقتي. تقدر تبدّلها بصورة من عندك، أو تشيلها وتفضل أماكن الصور والكلام.', none: 'ارفع الرسمة اللي هتبقى تحت الصور والكلام. ممكن تسيبها فاضية.',
  places: 'أماكن صور العميل', how: 'دوس على الشكل، يتحط مكان صورة على المنتج. اسحبه وشد أركانه.', add: 'ضيف مكان صورة', of: 'شكل المكان اللي إنت عليه', away: 'شيل المكان ده', words: 'ممكن قالب من غير صور، كلام بس.',
  count: (n) => `على القالب ${n === 1 ? 'مكان صورة واحد' : n === 2 ? 'مكانين' : n + ' أماكن'}. دوس على أي واحد عشان تظبطه.` };
// «العميل يقدر»: what the template leaves him of a word, and of a place for his photo
const CAN = { text: [['free', 'يغيّره ويحرّكه'], ['pos', 'يغيّر الكلام بس'], ['all', 'ثابت']], frame: [['free', 'يحط صورته ويحرّكها'], ['pos', 'يحط صورته بس']] };
let mounted = null, turn = 0;

export function studio(host) {
  document.documentElement.classList.add('studio');
  onStudio(async (q) => {
    if (!q || !q.config || typeof q.config !== 'object' || !Array.isArray(q.config.areas) || !q.config.areas.length) return;
    const my = ++turn, lang = q.lang === 'en' ? 'en' : 'ar';
    await loadFonts(q.config.fonts, q.config.areas);
    if (my !== turn) return; // a newer one arrived while the fonts were coming
    document.documentElement.lang = lang; document.documentElement.dir = lang === 'en' ? 'ltr' : 'rtl';
    mounted?.destroy?.();
    const page = q.mode === 'build' ? await building(q) : trying(q, lang);
    if (my !== turn) return;
    mounted = mount(host, page);
    if (page.pick) mounted.select(page.pick); // the picture he begins on is in his hand
    answer('ibtekr-design-shown');
  });
  answer('ibtekr-design-ready');
}

const ok = (data = {}) => Promise.resolve({ ok: true, status: 200, data }), no = () => Promise.resolve({ ok: false, status: 0, data: {} });

function trying(q, lang) {
  const files = new Map(); let version = 0, n = 0;
  return {
    t: TEXT[lang], lang, config: q.config, design: { no: '', version: 0, area: q.config.areas[0].id, doc: null, photos: {} },
    save: () => ok({ version: ++version }), confirmDesign: () => ok(), photoStart: () => ok({ url: 'here', path: String(++n) }),
    uploadFile: async (url, file) => { files.set(String(n), file); return { ok: true }; },
    photoDone: async ({ path }) => {
      const url = URL.createObjectURL(files.get(path)), i = await picture(url).catch(() => null);
      return i ? { ok: true, status: 200, data: { id: crypto.randomUUID(), w: i.naturalWidth, h: i.naturalHeight, url } } : no();
    },
    photoRemove: () => ok(), photoRestore: () => ok(), previewStart: no, previewDone: no, openLatest: () => {},
    cart: () => ok({ url: 'cart', keys: [] }), leave: () => answer('ibtekr-design-cart'),
  };
}

const picture = (src) => new Promise((done, bad) => { const i = new Image(); i.onload = () => done(i); i.onerror = bad; i.src = src; });
const BIG = 2000; // the longer side of a drawing that is kept
/** The team's own picture, as it goes on the template: on an engraving it takes the engraving's one colour, darker where it is darker. */
async function brought(src, ink) {
  const i = await picture(src), k = Math.min(1, BIG / Math.max(i.naturalWidth, i.naturalHeight)), w = Math.max(1, Math.round(i.naturalWidth * k)), h = Math.max(1, Math.round(i.naturalHeight * k));
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h }), g = c.getContext('2d');
  g.drawImage(i, 0, 0, w, h);
  if (ink) {
    const m = g.getImageData(0, 0, w, h), d = m.data, rgb = [1, 3, 5].map((n) => parseInt(ink.slice(n, n + 2), 16));
    for (let n = 0; n < d.length; n += 4) { const dark = d[n + 3] / 255 * (1 - (d[n] * 0.3 + d[n + 1] * 0.59 + d[n + 2] * 0.11) / 255); [d[n], d[n + 1], d[n + 2]] = rgb; d[n + 3] = Math.min(255, dark * 1.35 * 255); }
    g.putImageData(m, 0, 0);
  }
  return { data: c.toDataURL('image/webp', 0.9), w, h };
}
/** The print area with the picture where the team put it: what the template keeps as its drawing. */
async function flat(pic, o, doc) {
  const k = BIG / Math.max(doc.w, doc.h), c = Object.assign(document.createElement('canvas'), { width: Math.round(doc.w * k), height: Math.round(doc.h * k) });
  c.getContext('2d').drawImage(await picture(pic.data), (o.x - o.w / 2) * k, (o.y - o.h / 2) * k, o.w * k, o.h * k);
  return { data: c.toDataURL('image/webp', 0.9), w: c.width, h: c.height };
}
const DATA = /^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/=]+$/;

async function building(q) {
  const area = q.config.areas[0], ink = (q.config.shape && q.config.shape.ink) || null, cut = !!ink, base = (q.config.templates || []).find((t) => !t.part) || null; // the starts every product has are not a template to build on
  // the words of both languages ride with the element while it is being built
  if (base) base.objs = (base.objs || []).map((o) => (o.k === 'text' && o.t && typeof o.t === 'object' ? { ...o, t: o.t.ar || '', en: o.t.en || '' } : o));
  const config = { ...q.config, areas: [area], templates: base ? [base] : [], shape: { ...q.config.shape, tools: ['photo', 'text', 'bg'], steps: false, single: false, multi: false, copy: false, fields: [], gate: null, mug: q.config.shape && q.config.shape.mug } };
  // every picture put on it keeps its own name, so «تراجع» gives back the one before
  const own = new Map(), box = (p, fill) => { const s = (fill ? Math.max : Math.min)(area.w / p.w, area.h / p.h); return { x: area.w / 2, y: area.h / 2, w: p.w * s, h: p.h * s }; };
  const artOf = (doc) => doc.objs.find((o) => o.k === 'art' && o.off !== true) || null, full = (o) => Math.abs(o.w * o.h / (area.w * area.h) - 1) < 0.02;
  /** The picture as an element: filling the area when it nearly has its proportions, and whole inside it when it does not. */
  async function place(src) {
    const p = await brought(src, ink), tpl = 'draft-' + (own.size + 1);
    own.set(tpl, p);
    config.templates.push({ id: tpl, art: `<image href="${p.data}" x="0" y="0" width="${p.w}" height="${p.h}"/>`, over: null, size: { w: p.w, h: p.h }, objs: [], bg: null });
    return { id: uid('a'), k: 'art', tpl, ...box(p, Math.abs(Math.log(p.w / p.h / (area.w / area.h))) < 0.08) };
  }
  // a new template begins on the team's own picture; one that does not open leaves an empty sheet
  const first = typeof q.art === 'string' && DATA.test(q.art) ? await place(q.art).catch(() => null) : null;
  const panels = {
    art(body, ctx) {
      const { el, addKids, icon, ICON, doc } = ctx, o = artOf(doc), mine = o && own.has(o.tpl), input = el('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp', hidden: true }), err = el('p', { class: 'err', role: 'alert', hidden: true });
      addKids(body, el('h3', { text: NAMES.art }), el('p', { class: 's', text: mine ? UI.carry : o ? UI.same : UI.none }), o ? ctx.draw({ ...o, x: area.w / 2, y: area.h / 2, ...(mine ? box(own.get(o.tpl)) : {}) }) : el('span'));
      const up = el('button', { class: 'btn green', type: 'button' }, icon(ICON.photo), el('span', { text: o ? UI.swap : UI.put }));
      up.onclick = () => input.click();
      input.onchange = async () => {
        const f = input.files && input.files[0]; input.value = '';
        if (!f) return;
        const src = URL.createObjectURL(f), one = f.size > 20 * 1024 * 1024 ? null : await place(src).catch(() => null);
        URL.revokeObjectURL(src);
        if (!one) { err.hidden = false; err.textContent = UI.bad; return; }
        ctx.change((d) => { const at = d.objs.findIndex((x) => x.k === 'art'); d.objs = d.objs.filter((x) => x.k !== 'art'); d.objs.splice(Math.max(0, at), 0, one); return one.id; });
      };
      addKids(body, el('div', { class: 'drop' }, up, input, el('small', { text: cut ? UI.cut : UI.kinds })), err);
      if (mine) addKids(body, el('div', { class: 'seg wide' }, ...[[true, UI.fill], [false, UI.whole]].map(([v, label]) => {
        const b = el('button', { type: 'button', text: label, ...(v ? { 'aria-pressed': String(full(o)) } : {}) });
        b.onclick = () => ctx.change((d) => { Object.assign(d.objs.find((x) => x.id === o.id), box(own.get(o.tpl), v)); return o.id; });
        return b;
      })));
      if (o) { const x = el('button', { class: 'btn line', type: 'button' }, icon(ICON.trash), el('span', { text: UI.drop })); x.onclick = () => ctx.change((d) => { d.objs = d.objs.filter((y) => y.k !== 'art'); return null; }); addKids(body, x); }
    },
    frame(body, ctx) {
      const { el, addKids, icon, ICON, doc, sel, shapeRow } = ctx, n = doc.objs.filter((o) => o.k === 'frame').length, on = sel && sel.k === 'frame' ? sel : null;
      addKids(body, el('h3', { text: UI.places }), el('p', { class: 's', text: UI.how }), el('div', { class: 'f' }, el('span', { text: UI.add }), shapeRow((sh) => ctx.change((d) => {
        const s = Math.min(d.w, d.h), one = addFrame(d, null, { w: s * (sh === 'arch' ? 0.42 : 0.5), h: s * 0.5, sh, x: d.w * (0.5 + ((n % 3) - 1) * (n ? 0.22 : 0)), y: d.h * 0.45 });
        return one ? one.id : null;
      }))));
      if (!on) { addKids(body, el('p', { class: 's', text: n ? UI.count(n) : UI.words })); return; }
      const x = el('button', { class: 'btn line', type: 'button' }, icon(ICON.trash), el('span', { text: UI.away }));
      x.onclick = () => ctx.remove();
      addKids(body, el('div', { class: 'f' }, el('span', { text: UI.of }), shapeRow((sh) => ctx.change((d) => { setFrameShape(d, on.id, sh); return on.id; }), on.sh || 'rect')), holds(ctx, on), x);
    },
  };
  const holds = ({ el, change }, o) => el('div', { class: 'f' }, el('span', { text: 'العميل يقدر' }), el('div', { class: 'seg wide', role: 'group', 'aria-label': 'العميل يقدر' }, ...CAN[o.k].map(([v, label]) => {
    const b = el('button', { type: 'button', 'data-hold': v, 'aria-pressed': String((o.hold || 'free') === v), text: label });
    b.onclick = () => change((d) => { const x = d.objs.find((y) => y.id === o.id); if (v === 'free') delete x.hold; else x.hold = v; return o.id; });
    return b;
  })));
  return {
    t: TEXT.ar, lang: 'ar', config, pick: first && first.id, design: { no: '', version: 0, area: area.id, doc: first ? { v: 1, w: area.w, h: area.h, bg: null, objs: [first] } : null, photos: {} },
    save: () => ok({ version: 1 }), confirmDesign: no, photoStart: no, photoDone: no, photoRemove: no, photoRestore: no, uploadFile: no, previewStart: no, previewDone: no, cart: no, leave: () => {}, openLatest: () => {},
    build: {
      tabs: ['art', ...(cut ? [] : ['frame']), 'text', ...(cut ? [] : ['bg']), 'layers'], names: NAMES, words: 'الكلام اللي بيبان في القالب', english: 'نفس الكلام بالإنجليزي', panels, holds, carries: (o) => own.has(o.tpl),
      async save(doc) {
        const list = doc.objs.filter((o) => o.off !== true), arts = list.filter((o) => o.k === 'art'), o = arts[0], pic = o && own.get(o.tpl);
        // a drawing put above a place for a photo is drawn over the photo
        const over = !!o && list.findIndex((x) => x.k === 'frame') >= 0 && list.indexOf(o) > list.findIndex((x) => x.k === 'frame');
        const art = !o ? { kind: 'none' } : pic ? { kind: 'new', ...(await flat(pic, o, doc)), over } : { kind: 'same', ...(arts.length === 1 && over !== (o.over === true) ? { over } : {}) };
        answer('ibtekr-design-built', { doc: { w: doc.w, h: doc.h, bg: doc.bg || null, objs: list.filter((x) => (x.k === 'text' && String(x.t).trim()) || x.k === 'frame')
          .map((x) => ({ k: x.k, x: x.x, y: x.y, a: x.a || 0, ...(x.hold ? { hold: x.hold } : {}), ...(x.k === 'frame' ? { w: x.w, h: x.h, sh: x.sh || 'rect' } : { t: { ar: x.t, en: x.en || '' }, f: x.f, c: x.c, z: x.z, al: x.al, ...(x.mw ? { mw: x.mw } : {}) }) })) }, art });
      },
    },
  };
}
