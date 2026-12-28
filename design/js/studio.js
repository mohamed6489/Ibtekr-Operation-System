// The same page, told what to draw by the system instead of by the function (?studio=1, inside «اعمل تصميمك» in the system):
//   try    «المعاينة»: the customer's page exactly, on settings that are not saved yet. Nothing it does is kept — a photo stays in this
//          tab, and «أضف للسلة» only says so to the system.
//   build  a template's own drawing: the picture, the places for the customer's photos and the words. «احفظ» gives them back.
// It speaks to the address that framed it alone (js/frame.js), and it never calls the function.
import { answer, onStudio } from './frame.js';
import { loadFonts } from './fonts.js';
import { mount } from './editor.js';
import { SHAPES, addFrame, uid } from './doc.js';
import { TEXT } from './text.js';

const NAMES = { art: 'الرسمة', frame: 'أماكن الصور', preview: 'المعاينة', save: 'احفظ الرسمة', title: 'العميل هيبدأ من الشكل ده', note: 'أماكن الصور الفاضية العميل بيحط فيها صوره، والكلام بيغيّره بكلامه.' };
const UI = { put: 'ارفع رسمة', swap: 'غيّر الرسمة', drop: 'شيل الرسمة', fit: 'الرسمة على مساحة الطباعة', fill: 'تملا المساحة', whole: 'تبان كاملة', hint: 'JPG أو PNG أو WebP، ويفضّل بنفس نسبة الطباعة', bad: 'مقدرناش نفتح الصورة دي. جرّب صورة تانية.',
  add: 'ضيف مكان صورة', places: 'أماكن صور العميل', none: 'مفيش أماكن صور لسه.', hold: 'اسحبه لمكانه، وكبّره من طرفه.', shapes: { rect: 'مستطيل', circle: 'دايرة', arch: 'قوس', heart: 'قلب' } };
let mounted = null, turn = 0;

export function studio(host) {
  document.documentElement.classList.add('studio');
  onStudio(async (q) => {
    if (!q || !q.config || typeof q.config !== 'object' || !Array.isArray(q.config.areas) || !q.config.areas.length) return;
    const my = ++turn, lang = q.lang === 'en' ? 'en' : 'ar';
    await loadFonts(q.config.fonts);
    if (my !== turn) return; // a newer one arrived while the fonts were coming
    document.documentElement.lang = lang; document.documentElement.dir = lang === 'en' ? 'ltr' : 'rtl';
    mounted?.destroy?.();
    if (q.mode === 'build' && typeof q.art === 'string') await started(q); // a new template begins on the team's own picture
    if (my !== turn) return;
    mounted = mount(host, q.mode === 'build' ? building(q) : trying(q, lang));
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
/** The team's picture on the whole print area: it fills it (and loses its edges), or it is whole inside it. */
async function drawn(src, area, whole) {
  const i = await picture(src), k = area.w / area.h, w = Math.round(k >= 1 ? 2000 : 2000 * k), h = Math.round(k >= 1 ? 2000 / k : 2000);
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h }), s = (whole ? Math.min : Math.max)(w / i.naturalWidth, h / i.naturalHeight), a = i.naturalWidth * s, b = i.naturalHeight * s;
  c.getContext('2d').drawImage(i, (w - a) / 2, (h - b) / 2, a, b);
  return { data: c.toDataURL('image/webp', 0.9), w, h };
}

const oneArt = (a) => ({ id: 'draft', art: `<image href="${a.data}" x="0" y="0" width="${a.w}" height="${a.h}"/>`, over: null, size: { w: a.w, h: a.h }, objs: [], bg: null });
/** The picture the team chose before this page opened: it is on the print area when the page shows. A picture that does not open = an empty one. */
async function started(q) {
  if (!/^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(q.art)) { q.art = null; return; }
  q.made = await drawn(q.art, q.config.areas[0], false).catch(() => null);
  if (q.made) { q.config.templates = [oneArt(q.made)]; q.config.areas[0].first = 'draft'; }
}

function building(q) {
  const area = q.config.areas[0], cut = !!(q.config.shape && q.config.shape.ink), base = (q.config.templates || [])[0] || null;
  // the words of both languages ride with the element while it is being built
  if (base) base.objs = (base.objs || []).map((o) => (o.k === 'text' && o.t && typeof o.t === 'object' ? { ...o, t: o.t.ar || '', en: o.t.en || '' } : o));
  const config = { ...q.config, areas: [area], templates: base ? [base] : [], shape: { ...q.config.shape, tools: ['photo', 'text', 'bg'], steps: false, single: false, multi: false, copy: false, fields: [], gate: null, mug: q.config.shape && q.config.shape.mug } };
  let art = q.made ? { kind: 'new', ...q.made } : base && (base.art || base.over) ? { kind: 'same' } : { kind: 'none' }, raw = q.made ? q.art : null, whole = false;
  const put = async (ctx, note) => {
    try { art = { kind: 'new', ...(await drawn(raw, area, whole)) }; } catch { note(UI.bad); return; }
    config.templates = [oneArt(art)];
    ctx.change((d) => { d.objs = [{ id: uid('a'), k: 'art', tpl: 'draft', x: d.w / 2, y: d.h / 2, w: d.w, h: d.h }, ...d.objs.filter((o) => o.k !== 'art')]; return null; });
  };
  const panels = {
    art(body, ctx) {
      const { el, addKids, icon, ICON } = ctx, input = el('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp', hidden: true }), err = el('p', { class: 'err', role: 'alert', hidden: true });
      const say = (s) => { err.hidden = false; err.textContent = s; };
      const up = el('button', { class: 'btn green', type: 'button' }, icon(ICON.photo), el('span', { text: art.kind === 'none' ? UI.put : UI.swap }));
      up.onclick = () => input.click();
      input.onchange = () => { const f = input.files && input.files[0]; if (f) { raw = URL.createObjectURL(f); put(ctx, say); } input.value = ''; };
      addKids(body, el('div', { class: 'drop' }, up, input, el('small', { text: UI.hint })), err);
      if (raw) addKids(body, el('div', { class: 'f' }, el('span', { text: UI.fit }), el('div', { class: 'seg wide' }, ...[[false, UI.fill], [true, UI.whole]].map(([v, label]) => {
        const b = el('button', { type: 'button', 'aria-pressed': String(whole === v), text: label }); b.onclick = () => { whole = v; put(ctx, say); }; return b;
      }))));
      if (art.kind !== 'none') {
        const x = el('button', { class: 'btn line', type: 'button', text: UI.drop });
        x.onclick = () => { art = { kind: 'none' }; raw = null; ctx.change((d) => { d.objs = d.objs.filter((o) => o.k !== 'art'); return null; }); };
        addKids(body, x);
      }
    },
    frame(body, ctx) {
      const { el, addKids, icon, ICON, doc, sel } = ctx, list = doc.objs.filter((o) => o.k === 'frame');
      if (sel && sel.k === 'frame') addKids(body, ctx.photoTools(sel), el('p', { class: 's', text: UI.hold }));
      addKids(body, el('div', { class: 'f' }, el('span', { text: UI.add }), el('div', { class: 'seg wide' }, ...SHAPES.map((sh) => {
        const b = el('button', { type: 'button', 'data-place': sh, text: UI.shapes[sh] });
        b.onclick = () => ctx.change((d) => { const s = Math.min(d.w, d.h) * 0.5, one = addFrame(d, null, { w: sh === 'rect' ? s * 1.2 : s, h: s }); if (!one) return null; one.sh = sh; return one.id; });
        return b;
      }))));
      addKids(body, el('h3', { text: UI.places }), list.length ? el('div', { class: 'words' }, ...list.map((o, i) => { const b = el('button', { class: 'btn line', type: 'button' }, icon(ICON.photo), el('span', { text: UI.shapes[o.sh || 'rect'] + ' ' + (i + 1) })); b.onclick = () => ctx.select(o.id); return b; })) : el('p', { class: 's', text: UI.none }));
    },
  };
  return {
    t: TEXT.ar, lang: 'ar', config, design: { no: '', version: 0, area: area.id, doc: null, photos: {} },
    save: () => ok({ version: 1 }), confirmDesign: no, photoStart: no, photoDone: no, photoRemove: no, photoRestore: no, uploadFile: no, previewStart: no, previewDone: no, cart: no, leave: () => {}, openLatest: () => {},
    build: {
      tabs: ['art', ...(cut ? [] : ['frame']), 'text', ...(cut ? [] : ['bg']), 'layers'], names: NAMES, english: 'نفس الكلام بالإنجليزي', panels,
      save(doc) {
        const keep = doc.objs.some((o) => o.k === 'art');
        answer('ibtekr-design-built', { doc: { w: doc.w, h: doc.h, bg: doc.bg || null, objs: doc.objs.filter((o) => (o.k === 'text' && String(o.t).trim()) || o.k === 'frame')
          .map((o) => ({ k: o.k, x: o.x, y: o.y, a: o.a || 0, ...(o.k === 'frame' ? { w: o.w, h: o.h, sh: o.sh || 'rect' } : { t: { ar: o.t, en: o.en || '' }, f: o.f, c: o.c, z: o.z, al: o.al, ...(o.mw ? { mw: o.mw } : {}) }) })) },
        art: keep ? art : { kind: 'none' } });
      },
    },
  };
}
