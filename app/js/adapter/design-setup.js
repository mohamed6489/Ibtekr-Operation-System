// IBDesignSetup — «اعمل تصميمك» › the team's own tabs: the products the customer designs, the templates and their occasions, the fonts, the
// settings and the overview's numbers (docs/superpowers/plans/2026-12-23-design-editor.md §5, decisions 45–52; 0349).
//
// One read, design_setup(), and one RPC for every write (design_can on the server decides). The rows are handed to the page in the shape
// its screens were drawn on (a product with its faces in millimetres and its tools; a template; an occasion; a font), and are turned back
// into rows here: rowOf() is the only place that knows both. What the screens have no field for — the sizes that change with another
// choice, a calendar's months — is kept from the row as it was. The pictures on the screen are drawn by the customer's own files
// (app/js/design = design/js, byte for byte) from the same config his page is given (design-doc.js configOf = the «design» function's).
(function () {
  'use strict';
  const cl = () => (window.IBSupabase && window.IBSupabase.client) || null;
  const say = (d) => document.dispatchEvent(new CustomEvent('ib:design-setup', { detail: d || {} }));
  const J = (path) => import('../design/' + path); // app/js/design
  const LIB = () => String((window.IB_CONFIG || {}).supabaseUrl || '').replace(/\/+$/, '') + '/storage/v1/object/public/design-lib/';
  const libUrl = (v) => String(v || '').replace(/design-lib:([A-Za-z0-9._/-]+)/g, (_, p) => LIB() + p);
  const uuid = () => (window.crypto && crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 10));
  const cp = (x) => JSON.parse(JSON.stringify(x)), r1 = (v) => Math.round(v * 10000) / 10000, num = (v) => (v == null || v === '' ? 0 : Number(v) || 0);
  const SAY = { network: 'مقدرناش نوصل للسيرفر. جرّب تاني.', forbidden: 'ده مش من صلاحياتك.', product: 'المنتج ده مابقاش موجود على الموقع.', template: 'القالب ده مابقاش موجود.', occasion: 'المناسبة دي مابقتش موجودة.', font: 'الخط ده مابقاش موجود.', taken: 'الاسم ده موجود.', used: 'عليها قوالب.', default: 'ده الخط الأساسي. خلّي خط تاني الأساسي الأول.', missing: 'المنتج ناقصه بيانات.', invalid: 'فيه خانة محتاجة تتظبط.', upload: 'الملف ماترفعش. جرّب تاني.', google: 'مقدرناش نجيب الخط من Google Fonts. جرّب تاني.' };
  const no = (reason, extra) => Object.assign({ ok: false, reason, message: SAY[reason] || SAY.network }, extra || {});
  async function rpc(fn, args) {
    const c = cl(); if (!c) return no('network');
    try { const { data, error } = await c.rpc(fn, args); if (error) return no(error.code === '42501' ? 'forbidden' : 'network'); return data && data.ok === false ? no(data.reason || 'invalid', { field: data.field, missing: data.missing }) : { ok: true, data }; } catch (e) { return no('network'); }
  }

  // ---------------------------------------------------------------- the rows, as the screens know them
  const G = { products: [], store: [], T: [], OCC: [], FONTS: [], rules: {} }; let mode = 'idle', asking = null;
  const SHAPE = { pieces: 'many', steps: 'form' }, SHAPE_ROW = { many: 'pieces', form: 'steps' };
  const FILE = { pdf: 'PDF', png: 'PNG', svg: 'SVG', spec: 'اسم وخط' }, FILE_ROW = { PDF: 'pdf', PNG: 'png', SVG: 'svg', 'اسم وخط': 'spec' };
  const THREADS = ['#005642', '#A3273B', '#C39E57', '#1F2A44', '#D9683A', '#2E2A1B', '#FFF7EF', '#D86F7C']; // the prototype's threads for a sewn name
  const TOOLS = ['tpl', 'photo', 'text', 'bg'], HEX = /^#[0-9a-f]{6}$/i, counted = (l) => l.length > 1 && l.every((a) => /^p?\d+$/.test(a.side));
  const one = (shape, l) => ['pages', 'album', 'form'].includes(shape) || (shape === 'many' && counted(l)); // one place stands for all of them
  const kindOf = (q) => (q.kind === 'choice' ? 'pick' : q.kind === 'photo' ? 'photo' : num(q.max) > 20 ? 'long' : 'text');
  const split = (row) => { // the product's own choices: its colours, its sizes, the other places to print, and the rest kept as they are
    const fields = Array.isArray(row.fields) ? row.fields : [], sides = new Set((row.areas || []).map((a) => a.side)), out = { colors: [], sizes: [], sizesAs: null, more: [], add: {}, colorAs: null };
    fields.forEach((f) => { const l = Array.isArray(f.choices) ? f.choices : [];
      if (f.key === 'color' && l.length && l.every((c) => HEX.test(c.value))) { out.colors = l.map(({ pic, ...c }) => ({ ...c, hex: String(c.value).toUpperCase(), ar: c.ar || '', ...(pic ? { src: pic, url: libUrl(pic) } : {}) })); out.colorAs = [f.ar, f.en]; }
      else if (f.key === 'size' && l.length) { out.sizes = l.map((c) => c.ar || c.value); out.sizesRaw = l; if (f.ar && f.ar !== 'المقاس') out.sizesAs = [f.ar, f.en || f.ar, f.ar]; }
      else if (f.check && sides.has(f.key)) out.add[f.key] = num(f.add); else out.more.push(f); });
    return out;
  };
  // `blind`: where the product is in it was not read yet
  const picOf = (a) => (a.pic ? { url: libUrl(a.pic), src: a.pic, w: num(a.pic_w) || 1000, h: num(a.pic_h) || 1000, box: [0, 0, 100, 100], face: null, dark: a.pic_dark == null ? null : a.pic_dark, blind: true } : null);
  const sideOf = (a, add) => { const w = num(a.w_mm), h = num(a.h_mm), at = num(a.img_w) > 0 && num(a.img_h) > 0 ? [a.img_x, a.img_y, a.img_w, a.img_h].map((v) => num(v) * 100) : null; return { id: a.side, ar: a.name_ar || '', en: a.name_en || '', w, h, off: !!a.off, pic: picOf(a), at, set: !!at, for: [w, h], add: add || 0 }; };
  // what its places are made of, and what its choices are: a change in one of them leaves the other as it was in the row
  const placesOf = (x) => JSON.stringify([x.shape, x.file, x.pieces, x.pages, x.questions, (x.sides || []).map((s) => s.id)]), choicesOf = (x) => JSON.stringify([x.shape, x.colors, x.sizes, (x.sides || []).map((s) => [s.id, s.ar, s.add || 0])]);
  function productOf(row) {
    const shape = SHAPE[row.shape] || row.shape, areas = row.areas || [], c = split(row), print = row.print || 'print', cut = ['cut', 'engrave'].includes(print), sew = ['sew', 'embroider'].includes(print);
    const site = [row.image].concat(Array.isArray(row.photos_site) ? row.photos_site.map((x) => (typeof x === 'string' ? x : x && (x.src || x.url))) : []).filter(Boolean);
    const p = { id: row.id, woo: Number(row.product_id), sku: row.sku || '', name: row.name || row.name_site_en || '', en: row.name_site_en || row.name || '', price: num(row.price), was: num(row.regular), maker: row.maker || '', made: num(row.made), sold: num(row.sold), on: !!row.active, link: row.permalink_ar || row.permalink || '', gallery: [...new Set(site)].slice(0, 8), image: row.image || '',
      shape, file: FILE[row.file] || (cut ? 'SVG' : sew ? 'اسم وخط' : 'PDF'), dpi: num(row.dpi) || 300, safe: row.safe == null ? 3 : num(row.safe), tools: Object.fromEntries(TOOLS.map((k) => [k, !(row.tools || []).length || row.tools.includes(k)])), photos: num(row.photos) || 8, letters: num(row.letters) || 60, min: num(row.gate) || 20,
      pieces: shape === 'many' && counted(areas) ? areas.length : 1, pages: ['pages', 'album'].includes(shape) ? areas.length : 0, ink: row.ink || '', multi: !!row.multi, ai: !!row.ai, wrap: !!row.mug, as: row.mug && row.draw === 'magic' ? 'magic' : '', around: row.turn && row.turn.own ? num(row.turn.around) : 0, faces: (row.faces || []).length ? row.faces : null, box: Array.isArray(row.name_box) ? row.name_box.map(Number) : null,
      colors: c.colors, sizes: c.sizes, sizesAs: c.sizesAs, more: c.more, questions: shape === 'form' ? areas.filter((a) => a.question).map((a) => { const q = a.question; return { side: a.side, key: a.page_key, t: q.ar || '', en: q.en || '', kind: kindOf(q), need: !!q.need, was: q, ...(kindOf(q) === 'pick' ? { opts: (q.choices || []).map((x) => x.ar), optsEn: (q.choices || []).map((x) => x.en || x.ar) } : {}) }; }) : [],
      sides: (one(shape, areas) ? areas.slice(0, 1) : areas).map((a) => sideOf(a, c.add[a.side])), row };
    if (!p.sides.length) p.sides = [{ id: 'front', ar: '', w: 0, h: 0 }];
    if (row.turn && p.sides[0].pic) Object.assign(p.sides[0].pic, { box: row.turn.box.map(Number), face: row.turn.face ? row.turn.face.map(Number) : null, blind: false });
    p.places = placesOf(p); p.choices = choicesOf(p); return p;
  }
  /** A product of the store that is not on the page yet, from the products page's own record. */
  function newOf(rec) {
    const own = rec.attrsOwn || {}, ar = rec.attrs || {}, many = rec.type === 'Variable', C = (window.IBStudio && window.IBStudio.colors && window.IBStudio.colors()) || [];
    const l = (k) => (many && Array.isArray(ar[k]) ? ar[k] : []), en = (k, i) => (Array.isArray(own[k]) && own[k].length === l(k).length ? own[k][i] : l(k)[i]);
    const hex = (a, b) => (C.find((x) => [x.name_ar, x.name_en].some((n) => n && [a, b].includes(n)) && HEX.test(x.hex || '')) || {}).hex || '#C39E57';
    return { id: 'r' + rec.id, woo: Number(rec.id), sku: rec.sku || '', name: rec.nameAr || rec.nameEn, en: rec.nameEn || rec.nameAr, price: num(rec.sale || rec.price), was: num(rec.regular), maker: rec.vendor || '', gallery: rec.img ? [rec.img] : [], image: rec.img || '', link: rec.permalink || '', made: 0, sold: 0, on: false, modified: rec.modified || '',
      file: 'PDF', dpi: 300, safe: 3, shape: 'full', tools: { tpl: true, photo: true, text: true, bg: true }, photos: 8, letters: 60, min: 20, pieces: 1, pages: 0, ink: '', multi: false, ai: false, wrap: false, around: 0, faces: null, box: null, questions: [], more: [], sizesAs: null,
      colors: l('colors').map((c, i) => ({ hex: hex(c, en('colors', i)), ar: c, en: en('colors', i) })), sizes: l('size').slice(), sizesRaw: l('size').map((c, i) => ({ value: String(en('size', i)), ar: c, en: en('size', i) })), sides: [{ id: 'front', ar: '', w: 0, h: 0 }], row: null, places: '', choices: '' };
  }
  const templateOf = (t, on) => ({ id: t.id, name: t.name_ar || t.id, en: t.name_en || '', occ: t.occasions || [], on: !t.archived, pin: !!t.pinned, used: num(t.used), w: num(t.w_mm) || num(t.size_w) || 1, h: num(t.h_mm) || num(t.size_h) || 1, els: t.elements || [], bg: t.bg || null, size: num(t.size_w) > 0 && num(t.size_h) > 0 ? { w: num(t.size_w), h: num(t.size_h) } : null, art: !!t.art, over: !!t.over, at: t.at || '', products: on });

  async function load() {
    if (asking) return asking;
    if (mode === 'idle') mode = 'loading';
    asking = (async () => {
      const r = await rpc('design_setup'); if (window.IBProducts && window.IBProducts.state && window.IBProducts.state() === 'idle') window.IBProducts.load(); if (window.IBStudio && window.IBStudio.colors && !window.IBStudio.colors().length && window.IBStudio.load) Promise.resolve(window.IBStudio.load()).catch(() => {});
      if (!r.ok) { if (mode !== 'ready') mode = 'error'; } else {
        const d = r.data || {}, cut = new Set((d.products || []).filter((p) => ['cut', 'engrave'].includes(p.print)).map((p) => p.id));
        G.products = (d.products || []).map(productOf);
        G.T = (d.templates || []).map((t) => { const on = G.products.filter((p) => (p.row.templates || []).includes(t.id)).map((p) => p.id), x = templateOf(t, on); x.cut = on.some((id) => cut.has(id)); return x; });
        G.OCC = (d.occasions || []).filter((o) => o.active !== false).map((o) => ({ id: o.slug, ar: o.name_ar, en: o.name_en, from: o.starts_on || undefined, to: o.ends_on || undefined }));
        G.FONTS = (d.fonts || []).map((f) => ({ id: f.family || f.slug, slug: f.slug, name: f.name_ar || f.family, weight: num(f.weight) || 400, on: f.active !== false, def: !!f.is_default, latin: !!f.latin, source: f.source || 'seed', file_path: f.file_path, name_en: f.name_en, url: fontUrl(f) }));
        G.rules = d.rules || {}; mode = 'ready'; G.FONTS.forEach(face);
      }
      asking = null; say(); return mode;
    })();
    return asking;
  }
  /** What the store has and the page does not: the products page's own mirror. */
  const site = () => { const P = window.IBProducts; if (!P || !P.list) return []; const here = new Set(G.products.map((p) => p.woo)); return P.list().filter((r) => !here.has(r.id) && !r.trashedAt && (r.nameAr || r.nameEn)); };
  const siteState = () => { const P = window.IBProducts; return P && P.state ? P.state() : 'error'; };

  // ---------------------------------------------------------------- pictures of our own
  const sent = new Map(); // a picture that is already up is not sent twice
  const bytesOf = (u) => { const m = /^data:([\w/+.-]+);base64,(.*)$/s.exec(u); if (!m) return new Blob([]); const b = atob(m[2]), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return new Blob([a], { type: m[1] }); }; // read here: the page's own policy lets nothing fetch a data: address
  async function up(folder, data, ext) {
    if (sent.has(data)) return sent.get(data);
    const c = cl(); if (!c) return null; const blob = data instanceof Blob ? data : bytesOf(data), type = blob.type || 'application/octet-stream', name = folder + '/' + uuid() + '.' + (ext || { 'image/webp': 'webp', 'image/png': 'png', 'image/jpeg': 'jpg' }[type] || 'webp');
    const { error } = await c.storage.from('design-lib').upload(name, blob, { contentType: type, upsert: false }); if (error) return null;
    sent.set(data, name); return name;
  }

  // ---------------------------------------------------------------- the fonts the team added, on our own screens too
  const faces = new Map(); // address → its job; one that did not arrive is asked for again the next time
  const fontUrl = (f) => (f.source && f.source !== 'seed' && f.file_path ? LIB() + String(f.file_path).replace(/^design-lib\//, '') : null);
  function face(f) {
    if (!f.url) return Promise.resolve(false);
    if (!faces.has(f.url)) faces.set(f.url, fetch(f.url).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error('font')))).then((b) => new FontFace(f.id, b, { weight: String(f.weight) }).load()).then((x) => { document.fonts.add(x); return true; }).catch(() => { faces.delete(f.url); return false; }));
    return faces.get(f.url);
  }

  // ---------------------------------------------------------------- a product's plain picture: the print's place on it, and what it says about the product
  const lim = (v, a, z) => Math.max(a, Math.min(z, v));
  /** Where the print's rectangle stands now, in % of the picture; when a number was typed, only that side of it moves. */
  function place(ph, x) {
    const free = () => { const b = ph.face || ph.box, m = ph.face ? .97 : .6, k = (x.h / x.w) * (ph.w / ph.h); let w = b[2] * m, t = w * k; if (t > b[3] * m) { t = b[3] * m; w = t / k; } return [b[0] + (b[2] - w) / 2, b[1] + (b[3] - t) / 2, w, t]; };
    if (!x.set || !x.at) { x.at = free(); x.for = [x.w, x.h]; }
    let [a, b, w, t] = x.at; const f = x.for || [x.w, x.h], cx = a + w / 2, cy = b + t / 2; if (f[0] !== x.w || f[1] !== x.h) { w *= x.w / f[0]; t *= x.h / f[1]; const z = Math.min(1, 100 / w, 100 / t); w *= z; t *= z; x.at = [lim(cx - w / 2, 0, 100 - w), lim(cy - t / 2, 0, 100 - t), w, t]; x.for = [x.w, x.h]; x.set = true; } return x.at;
  }
  /** All the way round a product that turns, in mm: as it was measured, or worked out from its picture. 0: no picture of it, or no size yet. */
  function aroundOf(f) {
    const x = f.sides[0], ph = x.pic; if (f.around) return Math.max(f.around, x.w || 0); if (!ph || !x.w || !x.h) return 0;
    return Math.max(Math.round(Math.min(x.w * 3.2, x.w * ph.box[2] / place(ph, { ...x })[2] * Math.PI) / 10) * 10, x.w);
  }
  const copies = new Map(); // the store shows its pictures and lets no page read them: a small copy of one, through our own server
  function readable(url) {
    if (!/^https?:/.test(url) || url.startsWith(LIB())) return Promise.resolve(url);
    if (!copies.has(url)) copies.set(url, (async () => { const P = window.IBProductPhotos, r = P ? await P.bytes([url]) : null, x = r && r.ok && r.images[0]; if (!x) { copies.delete(url); return ''; } return 'data:' + x.type + ';base64,' + x.data; })());
    return copies.get(url);
  }
  /** Where the product is in a picture that was not read yet. → did anything about it change? */
  async function look(pic) {
    if (!pic || !pic.blind) return false; pic.blind = false;
    try { const u = await readable(pic.url), r = u ? await window.IBPhoto.look(u) : null; if (!r) return false; const was = JSON.stringify([pic.box, pic.face]); pic.box = r.box; pic.face = r.face; return JSON.stringify([pic.box, pic.face]) !== was; } catch (e) { return false; }
  }
  // is the product dark where the print sits? Words start in cream there. Read as it is shown or saved, once for each place on a picture
  const darks = new WeakMap(), spotOf = (s) => (s.at || place(s.pic, { ...s })).map(Math.round).join();
  async function shade(f) {
    if (!['name', 'form'].includes(f.shape)) return;
    await Promise.all(f.sides.filter((s) => s.pic && s.w && s.h).map((s) => { const at = spotOf(s), was = darks.get(s.pic); if (was && was.at === at) return was.job;
      const x = { at, dark: null, job: readable(s.pic.url).then((u) => (u ? window.IBPhoto.dark(u, at.split(',').map(Number)) : null)).then((v) => { x.dark = v; }).catch(() => {}) }; darks.set(s.pic, x); return x.job; }));
  }
  const darkOf = (s) => { const x = s.w && s.h ? darks.get(s.pic) : null; return x && x.dark != null && x.at === spotOf(s) ? x.dark : s.pic.dark == null ? null : s.pic.dark; };

  // ---------------------------------------------------------------- a product, back into its row
  const cutOf = (f) => f.file === 'SVG', sewOf = (f) => f.file === 'اسم وخط';
  const latinKey = (v, i, used) => { let k = String(v || '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^[^a-z]+/, '').slice(0, 16) || 'q' + (i + 1); while (used.has(k)) k = k.slice(0, 14) + '_' + (i + 1); used.add(k); return k; };
  const placed = (s) => ({ w_mm: s.w || null, h_mm: s.h || null, ...(s.pic ? { pic: s.pic.src, pic_w: Math.round(s.pic.w), pic_h: Math.round(s.pic.h), pic_dark: darkOf(s) } : {}), ...(s.pic && s.at && s.w && s.h ? { img_x: r1(s.at[0] / 100), img_y: r1(s.at[1] / 100), img_w: r1(Math.min(1, s.at[2] / 100)), img_h: r1(Math.min(1, s.at[3] / 100)) } : {}) });
  /** The tabs in the order the product has them, the added ones after: his page opens on the first. */
  const inOrder = (l, was) => { const at = (k) => (was || []).includes(k) ? was.indexOf(k) : 9; return l.slice().sort((a, b) => at(a) - at(b)); };
  /** The questions' places. The answers are printed together on the product's one place (the first question's own, `on`) — or each on a page of its own, on a product that was made so. */
  function asksOf(raw, f, side, used) {
    const old = ((raw && raw.areas) || []).filter((a) => a.question), apart = old.length > 1 && !old.some((a) => a.question.on); let first = ''; f.questions.forEach((q) => { if (q.key) used.add(q.key); });
    return f.questions.filter((q) => q.t.trim()).map((q, i) => { const a = q.side && old.find((x) => x.side === q.side), key = q.key || latinKey(q.en, i, used), id = q.side || 'q' + (i + 1) + '-' + key.replace(/_/g, '-').slice(0, 20), own = a && a.name_ar && a.name_ar !== a.question.ar; if (!i) first = id;
      return side(id, own ? a.name_ar : q.t, own ? a.name_en : q.en || q.t, f.sides[0], { page_key: key, question: { ...askOf(q), ...(apart || !i ? {} : { on: first }) } }); });
  }
  /** A question back into its row. What the screen has no field for — its own length, its choices' values, what it says when it is left empty — stays as it was. */
  function askOf(q) {
    const w = q.was || {}, same = !!w.kind && kindOf(w) === q.kind, out = { ar: q.t.trim(), en: (q.en || q.t).trim(), kind: q.kind === 'pick' ? 'choice' : q.kind === 'photo' ? 'photo' : 'text', need: ['text', 'long'].includes(q.kind) ? !!q.need : same && q.kind === 'pick' && !!w.need };
    if (same && w.ar === out.ar) ['miss_ar', 'miss_en', 'title', 'label', 'called'].forEach((k) => { if (w[k]) out[k] = w[k]; });
    if (same) ['more', 'page', 'px', 'hint', 'ph', 'note'].forEach((k) => { if (w[k]) out[k] = w[k]; }); // the page of the product its answer lands on, and the box beside it
    if (q.kind === 'photo') return out;
    if (q.kind !== 'pick') return { ...out, max: same ? num(w.max) || 20 : q.kind === 'long' ? 60 : 20 };
    const old = same ? w.choices || [] : [], used = new Set(old.map((c) => String(c.value))), taken = new Set(); let n = 0;
    return { ...out, words: same ? !!w.words : true, choices: (q.opts || []).map((t, k) => { const c = old.find((x) => x.ar === t && !taken.has(x.value)); let v = c && c.value; while (!v) { n += 1; if (!used.has(String(n))) v = String(n); } taken.add(v); return { ...(c && c.look ? { look: c.look } : {}), value: v, ar: t, en: (q.optsEn || [])[k] || t }; }) };
  }
  function rowOf(p, f) {
    const form = ['pages', 'album'].includes(f.shape) ? 'pages' : f.shape, raw = p.row, same = !!raw && placesOf(f) === p.places, A = f.sides[0], was = raw && raw.areas ? raw.areas[0] : null, used = new Set();
    let areas, fields, opts;
    if (same) { // nothing about its build changed: the row's own places, with the sizes, the names and the pictures of the screen
      areas = raw.areas.map((a) => { const s = f.sides.find((x) => x.id === a.side), twin = !s && was && num(a.w_mm) === num(was.w_mm) && num(a.h_mm) === num(was.h_mm), q = f.shape === 'form' ? f.questions.find((x) => x.side === a.side) : null;
        const base = { side: a.side, name_ar: a.name_ar, name_en: a.name_en, off: !!a.off, extra_price: num(a.extra_price), w_mm: a.w_mm, h_mm: a.h_mm, pic: a.pic, pic_w: a.pic_w, pic_h: a.pic_h, pic_dark: a.pic_dark, img_x: a.img_x, img_y: a.img_y, img_w: a.img_w, img_h: a.img_h }, clean = { pic: null, pic_w: null, pic_h: null, pic_dark: null, img_x: null, img_y: null, img_w: null, img_h: null };
        return s ? { ...base, ...clean, name_ar: s.ar || '', off: !!s.off, ...placed(s) } : twin ? { ...base, ...clean, ...placed(A) } : base; });
    } else {
      const side = (id, ar, en, s, more) => ({ side: id, name_ar: String(ar || '').slice(0, 40), name_en: String(en || '').slice(0, 40), off: !!s.off, extra_price: 0, opt: null, opt_value: null, page_key: null, question: null, first_template: null, ...placed(s), ...(more || {}) });
      const EN = ['Front', 'Back', 'Side', 'Side 2'];
      areas = form === 'pages' ? Array.from({ length: f.pages }, (_, i) => side(String(i), i ? 'صفحة ' + i : 'الغلاف', i ? 'Page ' + i : 'Cover', A, { page_key: null }))
        : form === 'form' ? asksOf(raw, f, side, used)
        : f.shape === 'many' && f.sides.length === 1 ? Array.from({ length: f.pieces }, (_, i) => side(String(i + 1), 'قطعة ' + (i + 1), 'Piece ' + (i + 1), A))
        : f.sides.map((s, i) => side(s.id, s.ar || (f.sides.length > 1 ? 'قدّام' : ''), s.en || (f.sides.length > 1 ? EN[i] || 'Side' : ''), s, f.shape === 'options' && i ? { opt: s.id, opt_value: '1' } : {}));
    }
    if (raw && choicesOf(f) === p.choices) { fields = raw.fields; opts = raw.opts; } else {
      const S = f.sizesRaw || (raw ? split(raw).sizesRaw : null) || p.sizesRaw || [];
      fields = f.shape !== 'options' && f.shape !== 'name' ? [] : [
        f.colors.length ? { key: 'color', ar: 'اللون', en: 'Colour', choices: f.colors.map((c) => ({ value: c.hex.toUpperCase(), ar: c.ar, en: c.en || c.ar, ...(c.price ? { price: c.price } : {}), ...(c.url ? { pic: c.src || c.url } : {}) })) } : null,
        f.sizes.length ? { key: 'size', ar: (f.sizesAs || ['المقاس'])[0], en: (f.sizesAs || ['', 'Size'])[1], choices: f.sizes.map((t) => S.find((c) => c.ar === t) || { value: t, ar: t, en: t }) } : null,
        ...(f.more || []), ...(f.shape === 'options' ? f.sides.slice(1).map((s) => ({ key: s.id, ar: 'الطباعة فين؟', en: 'Where do we print?', check: { ar: (s.ar || 'الضهر') + ' كمان', en: (s.en || 'The back') + ' too' }, add: num(s.add) })) : [])].filter(Boolean).slice(0, 6);
      opts = Object.fromEntries(fields.map((x) => { const l = x.choicesBy && x.by ? [] : x.choices || [], old = raw && raw.opts ? raw.opts[x.key] : undefined; return [x.key, x.check ? false : old !== undefined && l.some((c) => c.value === old) ? old : l.length ? l[0].value : old]; }).filter((x) => x[1] !== undefined));
    }
    const kept = raw && raw.print && (cutOf(f) ? ['cut', 'engrave'] : sewOf(f) ? ['sew', 'embroider'] : ['print']).includes(raw.print) ? raw.print : cutOf(f) ? 'engrave' : sewOf(f) ? 'embroider' : 'print';
    return { product_id: p.woo, active: !!f.on, shape: SHAPE_ROW[f.shape] || f.shape, print: kept, file: FILE_ROW[f.file], ink: cutOf(f) ? f.ink || null : null, dpi: cutOf(f) ? 600 : sewOf(f) ? 0 : f.dpi || 300, safe: f.safe, tools: f.shape === 'form' ? [] : (f.shape === 'options' ? ['item'] : []).concat(inOrder(TOOLS.filter((k) => f.tools[k]), raw && raw.shape === (SHAPE_ROW[f.shape] || f.shape) ? raw.tools : null)), photos: Math.max(1, f.photos || 1), letters: Math.max(1, f.letters || 1),
      gate: f.shape === 'album' ? f.min : null, pages: form === 'pages' ? f.pages : raw && same ? raw.pages : null, copy: raw && same ? !!raw.copy : f.shape === 'many' && areas.length > 1, multi: f.shape === 'options' && !!f.multi, ai: !!f.ai, mug: !!f.wrap, ...(f.wrap && !A.pic ? { draw: f.as || null } : {}), turn: f.wrap && A.pic && A.w && A.h ? { around: aroundOf(f), own: !!f.around, box: A.pic.box.map(r1), face: A.pic.face ? A.pic.face.map(r1) : null } : null, faces: f.wrap && f.shape === 'photo' ? f.faces : null, name_box: f.shape === 'name' ? f.box : null, threads: raw && raw.threads ? raw.threads : sewOf(f) ? THREADS : null, fields, opts, areas, templates: f.tpls };
  }
  async function saveProduct(p, f) {
    const x = cp({ ...f, redraw: undefined, touch: undefined });
    for (const s of x.sides) if (s.pic && /^data:/.test(s.pic.url)) { const name = await up('products', s.pic.url); if (!name) return no('upload'); s.pic.src = 'design-lib:' + name; } else if (s.pic && !/^(https:\/\/([a-z0-9-]+\.)*ibtekr\.club\/|design-lib:)/.test(s.pic.src)) s.pic.src = s.pic.url;
    for (const c of x.colors) if (/^data:/.test(c.url || '')) { const name = await up('products', c.url); if (!name) return no('upload'); c.src = 'design-lib:' + name; }
    await shade(x); const r = await rpc('design_product_save', { p: rowOf(p, x) }); if (!r.ok) return r;
    await load(); return { ok: true, id: r.data.id, on: r.data.active };
  }
  const then = async (r) => { if (r.ok) await load(); return r; };
  const setProduct = (id, what) => rpc('design_product_set', { p_id: id, p_what: what }).then(then);

  // ---------------------------------------------------------------- the templates
  const arts = new Map(); // id|when → { art, over }
  async function drawings(list) {
    const c = cl(), key = (t) => t.id + '|' + t.at, need = list.filter((t) => (t.art || t.over) && !t.own && !arts.has(key(t)));
    for (let i = 0; c && i < need.length; i += 24) { const part = need.slice(i, i + 24), { data } = await c.from('design_templates').select('id, artwork, artwork_over').in('id', part.map((t) => t.id)); part.forEach((t) => { const x = (data || []).find((y) => y.id === t.id); if (x) arts.set(key(t), { art: libUrl(x.artwork || ''), over: libUrl(x.artwork_over || '') }); }); }
    return new Map(list.map((t) => [t.id, t.own || arts.get(key(t)) || { art: '', over: '' }]));
  }
  /** A template as the row the config is made of; `own` is a drawing that is not saved yet. */
  const tplRow = (t, d) => ({ id: t.id, name_ar: t.name, name_en: t.en, occasions: t.occ, bg: t.bg, artwork: d.art || null, artwork_over: d.over || null, w_mm: t.w, h_mm: t.h, size_w: t.size ? t.size.w : null, size_h: t.size ? t.size.h : null, elements: t.els, page: !!t.page });
  let seq = 0;
  /** A template drawn at a size (its own, or a product's), as an SVG the page puts in the box. The words are the screen's own text, so an Arabic one is joined. */
  async function draw(list, size) {
    const [{ newDoc }, { renderSvg }, { elementsFor }, d] = await Promise.all([J('doc.js'), J('render.js'), J('design-doc.js'), drawings(list)]), out = new Map();
    list.forEach((t) => { const w = size ? size.w : t.w, h = size ? size.h : t.h, x = d.get(t.id), doc = newDoc({ area: { w, h }, template: { ...t, art: x.art || null, over: x.over || null, objs: elementsFor(t.els, 'ar') } });
      out.set(t.id, renderSvg(doc, { w, h, shape: (size && size.clip) || 'rect' }, { art: (_, over) => (over ? x.over : x.art) || '', artBox: () => t.size, fonts: G.FONTS.map((f) => ({ id: f.slug, family: f.id, weight: f.weight })), prefix: 'ds' + ++seq })); });
    return out;
  }
  /** x: { id?, name, en, occ, products, on, pin } and, when its drawing changed, doc and art ({ kind: 'same' | 'none' | 'new' }) with base (whose drawing «same» is). */
  async function saveTemplate(x) {
    const p = { ...(x.id ? { id: x.id } : {}), name_ar: x.name, name_en: x.en || '', occasions: x.occ, products: x.products, on: !!x.on, pinned: !!x.pin };
    if (x.doc) p.doc = x.doc;
    const over = x.art && typeof x.art.over === 'boolean' ? { over: x.art.over } : {}; // above the places for his photos, or under them
    if (x.art && x.art.kind === 'new') { const path = await up('templates', x.art.data); if (!path) return no('upload'); p.art = { path, w: x.art.w, h: x.art.h, ...over }; } else if (x.art && x.art.kind === 'none') p.art = {}; else if (x.base && x.base !== x.id) p.art = { from: x.base, ...over }; else if ('over' in over) p.art = over;
    return rpc('design_template_save', { p }).then(then);
  }
  const setTemplate = (id, what) => rpc('design_template_set', { p_id: id, p_what: what }).then(then);

  // ---------------------------------------------------------------- the occasions and the fonts
  const saveOccasion = (o) => rpc('design_occasion_save', { p: { ...(o.id ? { slug: o.id } : {}), name_ar: o.ar, name_en: o.en, starts_on: o.from || null, ends_on: o.to || null } }).then(then);
  const dropOccasion = (id) => rpc('design_occasion_drop', { p_slug: id }).then(then);
  const order = (what, ids) => rpc('design_library_order', { p_what: what, p_ids: ids }).then(then);
  const setFont = (slug, what) => rpc('design_font_set', { p_slug: slug, p_what: what }).then(then);
  /** f: { family, name, weight, latin, google: true } or { …, bytes, ext }: the file is ours before the customer sees it. */
  async function addFont(f) {
    const c = cl(); if (!c) return no('network'); let path, family = f.family;
    if (f.google) { const { data, error } = await c.functions.invoke('design', { body: { action: 'font_google', family } }); if (error || !data || !data.path) return no('google'); path = data.path; family = data.family || family; f = { ...f, weight: data.weight || f.weight }; }
    else { const name = 'fonts/' + uuid() + '.' + f.ext, { error } = await c.storage.from('design-lib').upload(name, new Blob([f.bytes], { type: 'font/' + f.ext }), { contentType: 'font/' + f.ext, upsert: false }); if (error) return no('upload'); path = 'design-lib/' + name; }
    return rpc('design_font_add', { p: { name: f.name, family, path, source: f.google ? 'google' : 'file', weight: f.weight, latin: !!f.latin } }).then(then);
  }

  // ---------------------------------------------------------------- the settings and the numbers (the admin's)
  const settings = () => rpc('design_settings_all'), numbers = (from, to) => rpc('design_numbers', { p_from: from, p_to: to }), space = () => rpc('design_space');
  /** → { ok, data: every setting as it is now } */
  async function saveSettings(p) { const r = await rpc('design_settings_save', { p }); if (!r.ok) return r; if (window.IBDesigns) await window.IBDesigns.access(); await load(); return { ok: true, data: r.data && r.data.data }; }

  // ---------------------------------------------------------------- the customer's page on what is on the screen now, saved or not
  /** The config his page is given by the server, from a product as it is being set. `list`: the templates he is offered. */
  async function config(p, f, picked, rules, lang) {
    const list = picked.concat(((p.row && p.row.drawn) || []).map((t) => ({ ...templateOf(t, []), page: true }))); // the drawings of the product's own pages
    await shade(f); const { configOf } = await J('design-doc.js'), row = rowOf(p, f), d = await drawings(list), by = new Map(f.sides.map((s) => [s.id, s])), pics = new Map(f.colors.filter((c) => c.url).map((c) => [c.src || c.url, c.url]));
    const its = new Map(p.row && placesOf(f) === p.places ? p.row.areas.map((a) => [a.side, a]) : []); // what a place has that the screen does not: the template it opens on, the choice that opens it, its cut
    const areas = row.areas.filter((a) => !a.off).map((a) => { const s = by.get(a.side) || f.sides[0]; return { ...its.get(a.side), ...a, id: a.side, w_mm: a.w_mm || 100, h_mm: a.h_mm || 100, pic: s && s.pic ? s.pic.url : null }; });
    const fields = (row.fields || []).map((x) => (x.key === 'color' && pics.size ? { ...x, choices: (x.choices || []).map((c) => (c.pic ? { ...c, pic: pics.get(c.pic) || libUrl(c.pic) } : c)) } : x));
    return configOf({ product: { id: p.woo, name: p.name, image_url: p.image, price: p.price }, areas, templates: list.map((t) => tplRow(t, d.get(t.id))), lang: lang === 'en' ? 'en' : 'ar', occasions: G.OCC.map((o) => ({ slug: o.id, name_ar: o.ar, name_en: o.en, starts_on: o.from, ends_on: o.to })),
      fonts: G.FONTS.filter((x) => x.on).map((x) => ({ slug: x.slug, name_ar: x.name, name_en: x.name_en || x.name, family: x.id, weight: x.weight, file_path: x.file_path, is_default: x.def, url: x.url })),
      shape: { ...row, fields, name_buttons: p.row ? p.row.name_buttons : [], ink_note: p.row ? p.row.ink_note : null, note: p.row ? p.row.note : null, scene: p.row ? p.row.scene : null, frame: p.row && p.row.shape === row.shape ? p.row.frame : null, layout: p.row && placesOf(f) === p.places ? p.row.layout : null, card_mm: p.row ? p.row.card_mm : null, draw: f.wrap && !f.sides[0].pic ? f.as || null : p.row ? p.row.draw : null }, rules,
      limits: { photos: row.photos, maxBytes: (Number(rules.mb) || 20) * 1048576, chars: row.letters, textPx: 200, safe: row.safe } });
  }

  /** The design his page opens on, as pixels (a canvas `px` wide): what a product that turns wears in the print step. */
  async function opening(p, f, list, px) {
    const [{ newDoc }, R, c] = await Promise.all([J('doc.js'), J('raster.js'), config(p, f, list, G.rules, 'ar')]), a = c.areas[0], t = c.templates.find((x) => x.id === a.first) || c.templates[0], canvas = document.createElement('canvas');
    const plan = R.paintPlan(newDoc({ area: { w: a.w, h: a.h }, template: t }), { w: a.w, h: a.h }, { dpi: px / a.w * 25.4, art: (id, over) => (over ? t.over : t.art) || '', artBox: () => t.size, fonts: c.fonts });
    await R.loadFonts(plan); R.draw(canvas, plan, await R.loadPictures(plan)); return canvas;
  }

  if (window.IBLive && window.IBLive.on) window.IBLive.on('design', () => (mode === 'ready' ? load() : null));
  document.addEventListener('ib:directory', () => { if (!(window.IBDirectory && window.IBDirectory.me && window.IBDirectory.me())) { mode = 'idle'; G.products = []; G.T = []; } });
  window.IBDesignSetup = { G, load, state: () => mode, site, siteState, newOf, saveProduct, setProduct, saveTemplate, setTemplate, draw, drawings, config, saveOccasion, dropOccasion, order, setFont, addFont, settings, saveSettings, numbers, space, SAY, libUrl, fontUrl, face, place, aroundOf, look, opening, _test: { productOf, rowOf } };
})();
