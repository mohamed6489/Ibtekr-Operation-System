/* «تخيّل مع ابتكر» — the first page's sections (decision 28 in docs/superpowers/plans/2026-12-23-imagine.md): what each one says and shows
   before the team touches it, one file for the customer's page (app.js draws them) and the panel's «الواجهة الرئيسية» (admin.js edits
   them). The server keeps only what the team changed — settings «imagine».home, its shape in imagine_home_ok (0306), the same keys and
   lengths as here (tests/tools/imagine-home.test.mjs compares them). A word the team wiped is there and empty: the page shows nothing. */
(function () {
  'use strict';
  const HOME0 = {
    order: ['hero', 'tiers', 'how', 'rooms', 'designs'], off: [],
    hero: {
      eyebrow: { ar: 'جديد على ابتكر', en: 'New on Ibtekr' },
      title: null, // the feature's own name («اسم الميزة» in «البيع والخصم › بيانات البيع»)
      title2: { ar: 'فرّش أوضتك على مقاسها', en: 'Furnish your room to its real size' },
      lead: { ar: 'اختار نوع الغرفة ومقاسها وستايلك، ونطلّعلك أوضة كاملة من قطع صنّاع ابتكر متنسقة مع بعض وعلى قد المساحة. أو ارفع صورة أوضتك وشوف أي قطعة جواها قبل ما تشتري.',
        en: 'Pick the room type, its size and your style, and we’ll build a complete room from Ibtekr makers’ pieces that match each other and fit the space. Or upload a photo of your room and see any piece inside it before you buy.' },
      img: null, // «تلقائي»: the first design with a picture
      card: true, // the main piece of the pictured design, over it
      cta1: { on: true, text: { ar: 'ابني أوضتك', en: 'Build your room' }, to: 'studio:room' },
      cta2: { on: true, text: { ar: 'جرّب قطعة في أوضتك', en: 'Try a piece in your room' }, to: 'studio:piece' },
    },
    tiers: { title: { ar: 'خصم على سلتك من «تخيّل»', en: 'A discount on your «Imagine» cart' } },
    how: { steps: [
      { title: { ar: 'الغرفة والمقاس', en: 'Room & size' }, text: { ar: 'نوع الغرفة ومقاسها أو صورتها', en: 'Room type, size or a photo' } },
      { title: { ar: 'الستايل والألوان', en: 'Style & colours' }, text: { ar: 'والميزانية اللي تناسبك', en: 'And a budget that suits you' } },
      { title: { ar: 'أوضتك جاهزة', en: 'Your room is ready' }, text: { ar: 'قطع على المقاس واشتريها كلها بخصم', en: 'Pieces that fit, bought together at a discount' } }] },
    rooms: { title: { ar: 'ابدأ بالغرفة', en: 'Start with the room' }, sub: { ar: 'اختار الغرفة وشوف التصميمات الجاهزة ليها.', en: 'Pick a room and see the designs made for it.' }, items: [] },
    designs: { title: { ar: 'إلهام: تصميمات جاهزة', en: 'Inspiration: ready-made designs' }, sub: { ar: 'تصميمات عملها فريق ابتكر. افتحها واشتريها زي ما هي.', en: 'Designs by the Ibtekr team. Open one and buy it as it is.' }, first: [] },
    banners: [],
  };
  const KEYS = HOME0.order.slice();
  const TONES = ['green', 'beige', 'gold'];
  const BANNERS_MAX = 6, FIRST_MAX = 12;
  // the longest each text may be
  const MAX = { hero: { eyebrow: 60, title: 60, title2: 100, lead: 400, cta: 40 }, tiers: { title: 80 }, how: { title: 60, text: 140 },
    rooms: { title: 80, sub: 200, name: 40 }, designs: { title: 80, sub: 200 }, banner: { title: 80, text: 300, cta: 40 } };

  const isObj = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
  const clone = (o) => (o === undefined ? undefined : JSON.parse(JSON.stringify(o)));
  const sameText = (a, b) => !!a && !!b && a.ar === b.ar && a.en === b.en;
  // a text: the team's word in each language it wrote, else the original
  function text(v, d) {
    const x = isObj(v) ? v : {}; const o = d || {};
    return { ar: typeof x.ar === 'string' ? x.ar : o.ar || '', en: typeof x.en === 'string' ? x.en : o.en || '' };
  }
  // the order drawn: the team's, every section and banner once, one it does not name in its original place (a banner at the end)
  function orderOf(home) {
    const all = KEYS.concat((home.banners || []).map((b) => 'banner:' + b.id));
    const out = (Array.isArray(home.order) ? home.order : KEYS).filter((k, i, a) => all.includes(k) && a.indexOf(k) === i);
    KEYS.forEach((k, i) => { if (out.includes(k)) return; let at = 0; for (let j = i - 1; j >= 0; j--) { const x = out.indexOf(KEYS[j]); if (x >= 0) { at = x + 1; break; } } out.splice(at, 0, k); });
    for (const k of all) if (!out.includes(k)) out.push(k);
    return out;
  }
  // the whole first page: the original with the team's changes over it (both languages; the page takes its own)
  function of(home) {
    const h = isObj(home) ? home : {}; const D = HOME0; const hero = isObj(h.hero) ? h.hero : {};
    const cta = (v, d) => { const x = isObj(v) ? v : {}; return { on: x.on !== false, text: text(x.text, d.text), to: typeof x.to === 'string' ? x.to : d.to }; };
    const sub = (k) => (isObj(h[k]) ? h[k] : {});
    const steps = Array.isArray(sub('how').steps) ? sub('how').steps : [];
    const banners = (Array.isArray(h.banners) ? h.banners : []).filter((b) => isObj(b) && b.id).map((b) => ({ id: String(b.id), title: text(b.title), text: text(b.text), cta: text(b.cta), to: b.to || null, img: b.img || null, tone: TONES.includes(b.tone) ? b.tone : 'green' }));
    return {
      order: orderOf({ order: h.order, banners }), off: Array.isArray(h.off) ? h.off.slice() : [],
      hero: { eyebrow: text(hero.eyebrow, D.hero.eyebrow), title: isObj(hero.title) ? text(hero.title) : null, title2: text(hero.title2, D.hero.title2), lead: text(hero.lead, D.hero.lead),
        img: hero.img || null, card: hero.card !== false, cta1: cta(hero.cta1, D.hero.cta1), cta2: cta(hero.cta2, D.hero.cta2) },
      tiers: { title: text(sub('tiers').title, D.tiers.title) },
      how: { steps: D.how.steps.map((d, i) => ({ title: text((steps[i] || {}).title, d.title), text: text((steps[i] || {}).text, d.text) })) },
      rooms: { title: text(sub('rooms').title, D.rooms.title), sub: text(sub('rooms').sub, D.rooms.sub),
        items: (Array.isArray(sub('rooms').items) ? sub('rooms').items : []).filter((x) => isObj(x) && x.v).map((x) => ({ v: String(x.v), on: x.on !== false, name: isObj(x.name) ? text(x.name) : null, img: x.img || null })) },
      designs: { title: text(sub('designs').title, D.designs.title), sub: text(sub('designs').sub, D.designs.sub), first: (Array.isArray(sub('designs').first) ? sub('designs').first : []).map(String) },
      banners,
    };
  }

  // the other way: only what differs from the original (what the panel saves; {} = the original page)
  const trimmed = (t) => ({ ar: String((t && t.ar) || '').trim(), en: String((t && t.en) || '').trim() });
  function textDiff(v, d) { const x = trimmed(v); const out = {}; for (const l of ['ar', 'en']) if (x[l] !== ((d && d[l]) || '')) out[l] = x[l]; return Object.keys(out).length ? out : undefined; }
  const put = (o, k, v) => { if (v !== undefined) o[k] = v; };
  const some = (o) => (Object.keys(o).length ? o : undefined);
  function diff(full) {
    const D = HOME0; const out = {};
    const banners = full.banners.map((b) => { const x = { id: b.id, title: trimmed(b.title) }; const t = trimmed(b.text), c = trimmed(b.cta); if (t.ar || t.en) x.text = t; if (c.ar || c.en) x.cta = c; if (b.to) x.to = b.to; if (b.img) x.img = b.img; if (b.tone !== 'green') x.tone = b.tone; return x; });
    const all = KEYS.concat(banners.map((b) => 'banner:' + b.id));
    const order = full.order.filter((k) => all.includes(k)); if (order.join() !== orderOf({ banners }).join()) out.order = order;
    const off = full.off.filter((k) => all.includes(k)); if (off.length) out.off = off;
    const hero = {}; for (const k of ['eyebrow', 'title2', 'lead']) put(hero, k, textDiff(full.hero[k], D.hero[k]));
    if (full.hero.title) hero.title = trimmed(full.hero.title); if (full.hero.img) hero.img = full.hero.img; if (!full.hero.card) hero.card = false;
    for (const k of ['cta1', 'cta2']) { const c = full.hero[k], d = D.hero[k], x = {}; if (!c.on) x.on = false; put(x, 'text', textDiff(c.text, d.text)); if (c.to !== d.to) x.to = c.to; put(hero, k, some(x)); }
    put(out, 'hero', some(hero));
    const tiers = {}; put(tiers, 'title', textDiff(full.tiers.title, D.tiers.title)); put(out, 'tiers', some(tiers));
    const steps = full.how.steps.map((s, i) => { const x = {}; put(x, 'title', textDiff(s.title, D.how.steps[i].title)); put(x, 'text', textDiff(s.text, D.how.steps[i].text)); return x; });
    if (steps.some((s) => Object.keys(s).length)) out.how = { steps };
    const rooms = {}; put(rooms, 'title', textDiff(full.rooms.title, D.rooms.title)); put(rooms, 'sub', textDiff(full.rooms.sub, D.rooms.sub));
    const items = full.rooms.items.map((r) => { const x = { v: r.v }; if (!r.on) x.on = false; const n = r.name ? trimmed(r.name) : null; if (n && (n.ar || n.en)) x.name = n; if (r.img) x.img = r.img; return x; }).filter((x) => Object.keys(x).length > 1);
    if (items.length) rooms.items = items; put(out, 'rooms', some(rooms));
    const designs = {}; put(designs, 'title', textDiff(full.designs.title, D.designs.title)); put(designs, 'sub', textDiff(full.designs.sub, D.designs.sub));
    if (full.designs.first.length) designs.first = full.designs.first.slice(0, FIRST_MAX); put(out, 'designs', some(designs));
    if (banners.length) out.banners = banners;
    return out;
  }
  // every picture the first page names (files the team uploaded, and designs' — «look:<id>»)
  const picsOf = (full) => [full.hero.img, ...full.rooms.items.map((r) => r.img), ...full.banners.map((b) => b.img)].filter(Boolean);

  const api = { HOME0, KEYS, TONES, MAX, BANNERS_MAX, FIRST_MAX, of, diff, picsOf, sameText, clone };
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.IBImagineHome = api;
})();
