// IBDesigns — «اعمل تصميمك» for the team: the designs of the orders, the pictures of one, its print files, and the review's moves
// (docs/superpowers/plans/2026-12-23-design-editor.md §5, §9 and §13).
//
// The reads: design_review_list() in one call (0348 — who reviews is design_can('review') in the settings), and one design's document,
// its faces, templates, photos and history when it is opened. The writes are the RPCs of 0345 / 0346 and the «design» function's
// team_* actions (the customer's page inside our popup, and the message to him). The print file is drawn here, by the same files the
// customer's page draws with (app/js/design = design/js, byte for byte), and design_approve takes it only at the product's own size.
(function () {
  'use strict';
  const cl = () => (window.IBSupabase && window.IBSupabase.client) || null;
  const DESIGN_ORIGIN = 'https://design.ibtekr.club';
  const no = (reason, message, extra) => Object.assign({ ok: false, reason, message }, extra || {});
  const say = (detail) => document.dispatchEvent(new CustomEvent('ib:designs', { detail: detail || {} }));
  const SAY = {
    forbidden: 'مراجعة التصميمات مش من صلاحياتك.', network: 'مقدرناش نوصل للسيرفر. جرّب تاني.', design: 'التصميم ده مابقاش موجود.',
    status: 'حد تاني سبقك وغيّر حالة التصميم ده. اتحدّث قدامك.', version: 'التصميم اتغيّر من شوية. افتحه تاني وراجعه.', note: 'اكتب المطلوب في لحد 300 حرف.',
    file: 'ملف الطباعة ماكملش. جرّب تاني.', upload: 'ملف الطباعة ماترفعش. جرّب تاني.', size: 'مقاس ملف الطباعة مش مقاس المنتج.', closed: 'التعديل من عندنا مقفول من الإعدادات.',
    font: 'خط من خطوط التصميم ماتحمّلش، فالملف ماتعملش. اعمل رفريش وجرّب تاني.', paths: 'خط الحفر ماتحمّلش، فالملف ماتعملش. اعمل رفريش وجرّب تاني.',
    picture: 'صورة من صور التصميم ماتحمّلتش، فالملف ماتعملش. جرّب تاني.', rate: 'اتبعت أكتر من مرة ورا بعض. استنى شوية وجرّب تاني.', mail: 'مفيش إيميل نبعت عليه.', via: 'مفيش طريقة إرسال مفتوحة في الإعدادات.',
  };
  const refused = (reason, extra) => no(reason, SAY[reason] || SAY.network, extra);
  const errOf = (error) => refused(error && error.code === '42501' ? 'forbidden' : 'network');

  let cfg = null, rows = [], mode = 'idle', asking = null;
  const signed = new Map(), pics = new Map(); // path → { url, till } · picture key → Promise<blob url>

  // ---------- who sees it, and the settings that shape the buttons ----------
  async function access() {
    const c = cl(); if (!c) return null;
    try { const { data, error } = await c.rpc('design_settings'); if (!error) cfg = data || {}; else if (error.code === '42883' || error.code === 'PGRST202') cfg = {}; } catch (e) { /* keeps what it knew */ }
    say({ access: true }); return cfg;
  }
  const may = (what) => !!(cfg && cfg.may && cfg.may[what]);
  const settings = () => ({ late: Number(cfg && cfg.late_h) || 24, edits: (cfg && cfg.edits) || 'both', agree: !(cfg && cfg.agree === false), link: Number(cfg && cfg.link_days) || 7, after: (cfg && cfg.after) || 'deposit', chan: { wa: !(cfg && cfg.chan && cfg.chan.wa === false), mail: !(cfg && cfg.chan && cfg.chan.mail === false) } });

  // ---------- the lists ----------
  async function load(opt) {
    if (asking) return asking;
    const c = cl(); if (!c || !may('review')) return rows;
    if (mode === 'idle') mode = 'loading';
    asking = (async () => {
      try {
        const { data, error } = await c.rpc('design_review_list');
        if (error) { if (mode !== 'ready') mode = 'error'; } else { rows = Array.isArray(data) ? data : []; mode = 'ready'; }
      } catch (e) { if (mode !== 'ready') mode = 'error'; }
      asking = null; say(opt); return rows;
    })();
    return asking;
  }
  /** The designs of one order, for its popup; nothing when he does not review, or the order has none. */
  async function forOrder(orderId) {
    const c = cl(), id = String(orderId || ''); if (!c || !/^\d+$/.test(id) || !may('review')) return [];
    const { data, error } = await c.rpc('design_review_list', { p_order: Number(id) });
    return error || !Array.isArray(data) ? [] : data;
  }

  // ---------- signed addresses ----------
  async function sign(bucket, paths) {
    const c = cl(), now = Date.now(), want = [...new Set(paths.filter(Boolean).map(String))].filter((p) => { const s = signed.get(bucket + '/' + p); return !s || s.till < now; });
    if (c && want.length) {
      const { data } = await c.storage.from(bucket).createSignedUrls(want, 3600);
      (data || []).forEach((x) => { if (x && x.signedUrl && !x.error) signed.set(bucket + '/' + x.path, { url: x.signedUrl, till: now + 50 * 60000 }); });
    }
    return Object.fromEntries(paths.filter(Boolean).map((p) => [p, (signed.get(bucket + '/' + p) || {}).url || null]));
  }
  /** The card's picture: the one the customer's page took when he confirmed. */
  const previews = (list) => sign('designs', list.map((d) => d.preview));

  // ---------- one design, whole ----------
  const J = (path) => import('../design/' + path); // app/js/design
  async function detail(row) {
    const c = cl(); if (!c) return refused('network');
    const [d0, p0, a0, f0, ph, ev] = await Promise.all([
      c.from('designs').select('id, no, doc, prev_doc, doc_version, area_id, lang, notes').eq('id', row.id).maybeSingle(),
      c.from('design_products').select('id, print, file, dpi, threads, ink, mug, draw, turn, fields').eq('id', row.product).maybeSingle(),
      c.from('design_areas').select('id, side, name_ar, name_en, w_mm, h_mm, clip, img_x, img_y, img_w, img_h, pic, pic_w, pic_h, gone_at, position').eq('design_product_id', row.product),
      c.from('design_fonts').select('slug, name_ar, name_en, family, weight, file_path, source').limit(300),
      c.rpc('design_photos', { p_id: row.id }),
      c.from('design_events').select('at, what').eq('design_id', row.id).order('at', { ascending: true }).limit(200),
    ]);
    if (d0.error || p0.error || a0.error || f0.error) return errOf(d0.error || p0.error || a0.error || f0.error);
    if (!d0.data || !p0.data) return refused('design');
    const [{ seenOn, sheetsOf, wordsLook }, { inkArt }] = await Promise.all([J('render.js'), J('design-doc.js')]), hue = (row.opts || {}).color, ink = ['engrave', 'cut'].includes(p0.data.print) ? p0.data.ink : null;
    const doc = d0.data.doc, prev = d0.data.prev_doc, areas = (a0.data || []).slice().sort((x, y) => (x.position || 0) - (y.position || 0));
    const sheets = sheetsOf(doc, areas, d0.data.area_id), before = prev ? sheetsOf(prev, areas, d0.data.area_id) : [];
    const ids = [...new Set([...sheets, ...before].flatMap((s) => (s.doc.objs || []).filter((o) => o && o.k === 'art' && o.tpl).map((o) => String(o.tpl))))];
    const t0 = ids.length ? await c.from('design_templates').select('id, name_ar, artwork, artwork_over, size_w, size_h').in('id', ids) : { data: [] };
    if (t0.error) return errOf(t0.error);
    const tpl = new Map((t0.data || []).map((t) => [String(t.id), t]));
    const files = Array.isArray(ph.data) ? ph.data : [], urls = await sign('designs', files.map((x) => x.path));
    // what the team added is a file of ours (design-lib): the font of a word is really here before it is drawn, and a drawing's own picture has its address
    const S = window.IBDesignSetup, words = new Set([...sheets, ...before].flatMap((s) => (s.doc.objs || []).filter((o) => o && o.k === 'text').map((o) => o.f)));
    const fonts = (f0.data || []).map((f) => ({ id: f.slug, family: f.family, weight: f.weight || 400, ar: f.name_ar || f.name_en || f.family, url: S.fontUrl(f) }));
    await Promise.race([Promise.all(fonts.filter((f) => f.url && words.has(f.id)).map((f) => S.face({ id: f.family, url: f.url, weight: f.weight }))), new Promise((ok) => setTimeout(ok, 8000))]);
    return { ok: true, id: row.id, no: row.no, order: row.order, version: Number(d0.data.doc_version), notes: Array.isArray(d0.data.notes) ? d0.data.notes : [], product: p0.data, areas, sheets, before, fonts, events: ev.data || [], look: wordsLook(p0.data, hue), ground: seenOn(p0.data, hue),
      templates: [...tpl.values()].map((t) => t.name_ar || t.id),
      draw: { art: (id, over) => { const t = tpl.get(String(id)); return t ? S.libUrl(inkArt((over ? t.artwork_over : t.artwork) || '', ink) || '') : ''; }, artBox: (id) => { const t = tpl.get(String(id)); return t && t.size_w && t.size_h ? { w: Number(t.size_w), h: Number(t.size_h) } : null; },
        photos: Object.fromEntries(files.filter((x) => urls[x.path]).map((x) => [x.id, urls[x.path]])), fonts, dir: d0.data.lang === 'en' ? 'ltr' : 'rtl' } };
  }
  /** One face as a picture for the screen: the print file's own drawing, at a screen's size. `key` «on»: as it looks on the product. */
  function picture(x, sheet, key) {
    const k = [x.id, x.version, sheet.id, key || ''].join('|');
    if (!pics.has(k)) {
      const job = J('raster.js').then(async ({ paintPlan, rasterBlob }) => {
        const on = key === 'on' ? x.look : null, { blob, canvas } = await rasterBlob(paintPlan(on && on.edge ? { ...sheet.doc, bg: null } : sheet.doc, sheet, { ...x.draw, look: on, dpi: Math.min(300, (1500 / Math.max(sheet.w, sheet.h)) * 25.4) }));
        if (canvas) { canvas.width = 1; canvas.height = 1; }
        return URL.createObjectURL(blob);
      });
      job.catch(() => pics.delete(k)); pics.set(k, job);
      if (pics.size > 80) { const [old, p] = pics.entries().next().value; pics.delete(old); p.then((u) => setTimeout(() => URL.revokeObjectURL(u), 60000)).catch(() => {}); }
    }
    return pics.get(k);
  }

  // ---------- the print file ----------
  const textOf = (x) => x.sheets.flatMap((s) => (s.doc.objs || []).filter((o) => o && o.k === 'text' && o.off !== true && String(o.t || '').trim()));
  function specOf(x) { // the embroidery sheet: the words, their font, the thread, the size
    const l = textOf(x), f = (id) => (x.fonts.find((y) => y.id === id) || {}).ar || '', uniq = (a) => [...new Set(a.filter(Boolean))].join(' · '), cm = (v) => Math.round(v) / 10;
    return { name: l.map((o) => o.t.replace(/\n/g, ' ')).join(' · '), font: uniq(l.map((o) => f(o.f))), colour: uniq(l.map((o) => o.c)), size: x.sheets.map((s) => cm(s.w) + ' × ' + cm(s.h) + ' سم').join(' · ') };
  }
  async function outlines(x) {
    const { filePlan, PATH_FONTS } = await J('printfiles.js'); if (filePlan(x.product).kind !== 'svg') return null;
    const out = {}, used = new Set(textOf(x).map((o) => (x.fonts.find((f) => f.id === o.f) || {}).family));
    for (const family of used) if (PATH_FONTS.has(family)) { const r = await fetch('fonts/design/paths/' + family.toLowerCase() + '.json').catch(() => null); if (r && r.ok) out[family] = await r.json(); }
    return out;
  }
  async function upload(id, file) { // a name that is taken (the design was approved before) gets the next number: nothing is written over
    const c = cl(), [, base, ext] = /^(.*)(\.[a-z]+)$/.exec(file.name);
    for (let i = 1; i < 30; i++) {
      const path = id + '/' + base + (i > 1 ? '-' + i : '') + ext, { error } = await c.storage.from('design-print').upload(path, file.blob, { contentType: file.blob.type, upsert: false });
      if (!error) return path;
      if (!/exist|duplicate|409/i.test(String(error.message || '') + (error.statusCode || ''))) break;
    }
    return null;
  }
  /** Draw every face, put the files up, and approve — or keep them for the customer's answer (agree). */
  async function approve(x, opt) {
    const c = cl(); if (!c) return refused('network');
    let files;
    try {
      const { buildFiles } = await J('printfiles.js');
      files = await buildFiles({ sheets: x.sheets, product: x.product, order: x.order, design: x.no, spec: specOf(x), pathData: await outlines(x), ...x.draw });
    } catch (e) { console.error('design print file', e); return refused(['font', 'paths', 'picture'].includes(e && e.code) ? e.code : 'file'); }
    const list = [];
    for (const f of files) { const path = await upload(x.id, f); if (!path) return refused('upload'); f.areas.forEach((a) => list.push({ area: a.id, path, w: a.w, h: a.h, kind: f.kind })); }
    const { data, error } = await c.rpc('design_approve', { p_id: x.id, p_version: x.version, p_files: list, p_agree: !!(opt && opt.agree) });
    if (error) return errOf(error);
    return data && data.ok ? { ok: true } : refused(data && data.reason);
  }
  /** The approved files, each with an address that saves it under its own name. */
  async function files(row) {
    const c = cl(), paths = [...new Set((row.files || []).map((f) => f && f.path).filter(Boolean))], out = [];
    for (const path of paths) { const name = path.split('/').pop(), { data } = await c.storage.from('design-print').createSignedUrl(path, 300, { download: name }); if (data && data.signedUrl) out.push({ name, url: data.signedUrl }); }
    return out;
  }

  // ---------- the moves ----------
  async function act(id, what, note) {
    const c = cl(); if (!c) return refused('network');
    const { data, error } = await c.rpc('design_review_act', { p_id: id, p_act: what, p_note: note || null });
    if (error) return errOf(error);
    return data && data.ok ? { ok: true, version: data.version } : refused(data && data.reason);
  }
  async function call(body) {
    const c = cl(); if (!c) return refused('network');
    const { data, error } = await c.functions.invoke('design', { body });
    if (!error && data && !data.error) return { ok: true, ...data, ok: data.ok !== false };
    let e = data; if (error && error.context && error.context.json) { try { e = await error.context.json(); } catch (x) { /* not JSON */ } }
    return refused((e && e.error) || 'network');
  }
  const ways = (id) => call({ action: 'team_ways', id });
  async function open(id) { // our edit: the design is ours (team), and its page opens in the popup
    const a = await act(id, 'team'); if (!a.ok) return a;
    const r = await call({ action: 'team_open', id }); if (!r.ok) return r;
    try { return { ok: true, url: r.url, origin: new URL(r.url).origin }; } catch (e) { return refused('network'); }
  }
  /** The link and the message. { ok, went: ['wa','mail'], sent } — ok is «it reached at least one of them». */
  async function send(id, via, mail, done) {
    const r = await call({ action: 'team_send', id, via, ...(mail ? { mail } : {}), ...(done ? { done: true } : {}) });
    const sent = r.sent || {}, went = Object.keys(sent).filter((k) => ['sent', 'queued'].includes(sent[k]));
    return { ...r, ok: r.ok && went.length > 0, went, message: r.message || 'الرسالة ماوصلتش' };
  }

  document.addEventListener('ib:directory', () => { const me = window.IBDirectory && window.IBDirectory.me && window.IBDirectory.me(); if (me) access().then(() => { if (may('review')) load(); }); else { cfg = null; rows = []; mode = 'idle'; } });
  if (window.IBLive && window.IBLive.on) window.IBLive.on('designs', () => (may('review') ? load({ live: true }) : null));

  window.IBDesigns = { access, may, settings, load, list: () => rows, state: () => mode, can: () => (cfg ? may('review') || may('products') || may('library') : null), forOrder, previews, detail, picture, approve, files, act, ways, open, send, SAY, DESIGN_ORIGIN };
})();
