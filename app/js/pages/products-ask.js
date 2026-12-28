/* «منتجات بالكلام» — the member's own words → a products plan step, with no model call (Safwat 26 Dec, voice 4:11 PM: «لما أكلم المساعد
   التشغيلي وأقول له انقل منتجات من هنا لهنا، أو شيل منتجات من هنا، أو حط منتجات من هنا، المساعد يفهم ويستجيب بوضوح، بأي صياغة، مش شرط
   مصري، ومن غير ما السيستم يتقل» · his four decisions, 27 Dec). Not a block.
   The words become the same step shape the server's plan uses (_shared/product-plan.js cleanPlan), so the chat's plan popup and the
   products page's own adapters run it — resolve() here is the client's twin of resolvePlan().
     parse(text, ctx)      → { steps, notice, needs, said } — the member's words read; ctx: { cats, makers, brands } names, optional
     resolve(steps, data, o) → the steps against the member's own rows: the count, the examples, what is missing, and a category's
                               sub-categories (decision 2) with their counts
     gate(step)            → { count, confirm } — decision 3: more than five products asks for an explicit confirmation
     paths()               → ['system', 'self'] — decision 4: in the system, or the assistant in the member's place
     say(step) / noDelete() / words()
   Decisions (Safwat 27 Dec):
     1. «شيل» is a draft, never a delete; an explicit delete is refused and the draft offered — no step here has op 'trash'.
     2. a category is asked about: the category alone or with its sub-categories, and the sub-categories are listed to pick from.
     3. more than five products: the count is said and an explicit confirmation is asked before anything runs.
     4. both ways are offered: the system's own popup, or the assistant doing it with the member's own rights.
   Pure: no DOM, no adapter, nothing written. */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.IBProductsAsk = api;
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';
  const AR = '٠١٢٣٤٥٦٧٨٩';
  const THRESHOLD = 5; // decision 3 (Safwat 27 Dec): more than this = the count said and an explicit confirmation
  const norm = (s) => String(s == null ? '' : s).toLowerCase().replace(/[ً-ْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
    .replace(/[٠-٩]/g, (d) => String(AR.indexOf(d))).replace(/[؟?!.,،:;()«»"']/g, ' ').replace(/\s+/g, ' ').trim();
  const pad = (t) => ' ' + t + ' ';
  const words = (t) => String(t || '').split(' ').filter(Boolean);
  const hasW = (p, list) => list.some((w) => p.indexOf(' ' + w + ' ') >= 0 || p.indexOf(' ال' + w + ' ') >= 0);
  const which = (p, groups) => { const g = groups.find(([, l]) => hasW(p, l)); return g ? g[0] : ''; };

  // ---- the words (they go to ai_phrases too — words() is the list)
  const V = {
    move: ['انقل', 'نقل', 'حول', 'رحل', 'ضم', 'خليهم', 'خليها', 'خلي', 'تبقي', 'يبقي', 'move', 'transfer', 'put', 'assign', 'انقلهم', 'حولهم'],
    remove: ['شيل', 'اشيل', 'نشيل', 'اطلع', 'طلعهم', 'اخرج', 'وقف', 'remove', 'off'],
    add: ['ضيف', 'اضف', 'اضيف', 'حط', 'زود', 'اعمل', 'add', 'create', 'upload'],
    back: ['رجع', 'ارجع', 'رجعهم', 'استرجع', 'restore', 'bring'],
    del: ['امسح', 'احذف', 'مسح', 'حذف', 'delete', 'ارميهم', 'اتخلص', 'تخلص'],
    status: ['انشر', 'نشر', 'خليهم', 'خليها', 'رجع', 'سيبهم', 'publish'],
  };
  const W = {
    status: [['publish', ['الموقع', 'منشور', 'منشوره', 'انشر', 'ينشر', 'publish', 'live']], ['draft', ['مسوده', 'draft', 'مخفي', 'مخفيه']],
      ['pending', ['مراجعه', 'pending', 'انتظار']]],
    mode: [['set', ['بدل', 'بدلهم', 'بدلها', 'replace', 'بس']], ['remove', ['من غير']]],
    sub: [['with', ['بالفروع', 'والفروع', 'مع الفروع', 'كل الفروع']], ['only', ['من غير الفروع', 'بدون الفروع', 'القسم لوحده']]],
    kase: [['photos', ['صور', 'photo', 'images']], ['sheet', ['شيت', 'اكسل', 'excel', 'sheet', 'csv']], ['whatsapp', ['واتساب', 'واتس', 'whatsapp']]],
  };
  const SITE = ['الموقع', 'site', 'live'];
  const MODE_W = ['بدل', 'بدلهم', 'بدلها', 'replace', 'بس'];
  const stop = (w) => TO_W.indexOf(w) >= 0 || MODE_W.indexOf(w) >= 0 || V.move.indexOf(w) >= 0 || V.remove.indexOf(w) >= 0
    || V.del.indexOf(w) >= 0 || V.add.indexOf(w) >= 0 || STATUS_W.indexOf(w) >= 0 || SITE.indexOf(w) >= 0;
  const FILLER = ['تاني', 'تانيه', 'اخر', 'اخري', 'another', 'other', 'الجديد', 'الجديده', 'جديد', 'جديده', 'دول', 'دولا'];
  const NOUN = ['قسم', 'الاقسام', 'اقسام', 'category', 'categories', 'مبتكر', 'المبتكرين', 'مبتكرين', 'maker', 'vendor', 'براند', 'البراندات', 'brand'];
  const FROM_W = ['من', 'from'];
  const TO_W = ['الي', 'الى', 'ل', 'علي', 'في', 'تحت', 'لتحت', 'to', 'into', 'under'];
  const NOISE = new Set(NOUN.concat(FROM_W).concat(TO_W).concat(FILLER).concat(SITE)
    .concat(['منتجات', 'منتج', 'products', 'product', 'كل', 'ال', 'هنا', 'هناك', 'here', 'there', 'all', 'the', 'علي', 'على', 'داخل', 'جوه']));

  // «لقسم» «للمبتكر» «للمراجعه» — the attached ل is a marker of its own
  const STATUS_W = W.status.flatMap(([, l]) => l);
  function tokens(t, ctx) {
    const c = ctx || {}; const names = [].concat(c.cats || [], c.makers || [], c.brands || []).map((x) => norm(typeof x === 'string' ? x : x && x.name));
    const bare = (x) => String(x).replace(/^ال/, '');
    const known = (r) => NOUN.indexOf(bare(r)) >= 0 || STATUS_W.indexOf(bare(r)) >= 0 || TO_W.indexOf(r) >= 0 || bare(r) === 'موقع' || names.some((n) => bare(n) === bare(r));
    const out = [];
    words(t).forEach((w) => {
      let rest = w; let cut = 0;
      while (rest.length > 2 && rest.charAt(0) === 'ل' && cut < 2) { const r = rest.slice(1); if (known(r)) { out.push('ل'); rest = r; break; } rest = r; cut += 1; }
      out.push(rest);
    });
    return out;
  }
  function containers(tk) {
    const out = { from: '', to: '', fromAt: -1, toAt: -1 };
    const take = (i) => { const o = []; for (let k = i + 1; k < tk.length; k += 1) { const w = tk[k]; if (stop(w)) break; if (!NOISE.has(w)) o.push(w); } return o.join(' '); };
    tk.forEach((w, i) => {
      const after = take(i);
      if (!after) return;
      if (FROM_W.indexOf(w) >= 0 && !out.from) { out.from = after; out.fromAt = i; }
      else if (TO_W.indexOf(w) >= 0 && !out.to) { out.to = after; out.toAt = i; }
    });
    // the source named before the marker («منتجات Art Craft تبقى على Dolce» · «شيل منتجات قسم السجاد من الموقع»)
    const first = [out.fromAt, out.toAt].filter((i) => i >= 0).sort((a, b) => a - b)[0];
    if (!out.from && first > 0) {
      const before = tk.slice(0, first).filter((w) => !NOISE.has(w) && !stop(w) && !V.move.includes(w));
      if (before.length) { out.from = before.join(' '); out.fromAt = 0; }
    }
    if (!out.from && !out.to) { // no marker at all: the content words are the source («امسح كل منتجات براند Shabaka»)
      const any = tk.filter((w) => !NOISE.has(w) && !stop(w) && !V.move.includes(w) && !V.remove.includes(w) && !V.del.includes(w) && !V.add.includes(w));
      if (any.length) out.from = any.join(' ');
    }
    // a filler is not a name: «لمبتكر تاني» asks which maker
    const clean = (s) => words(s).filter((w) => FILLER.indexOf(w) < 0).join(' ');
    out.from = clean(out.from); out.to = clean(out.to);
    return out;
  }

  // a name the member said → the closest of the system's own names (exact, then contained, then the shared words)
  const score = (a, b) => {
    const x = norm(a); const y = norm(b); if (!x || !y) return 0;
    if (x === y) return 1;
    if ((' ' + y + ' ').indexOf(' ' + x + ' ') >= 0 || (' ' + x + ' ').indexOf(' ' + y + ' ') >= 0) return 0.9;
    const A = new Set(words(x)); const B = new Set(words(y)); let n = 0; A.forEach((k) => { if (B.has(k)) n += 1; });
    return n ? (2 * n) / (A.size + B.size) : 0;
  };
  // ---- how a name is written (Safwat 27 Dec, corrected by voice: «المطابقة على الكتابة مش على النطق»): the Arabic spelling of a Latin
  // name and the Latin spelling of an Arabic one meet, letter by letter — «ارت كرافت» ↔ «Art Craft». The Arabic letters are said in Latin
  // (ش → sh, ث → th, ذ → dh, خ → kh, غ → gh, ق → k, ع → a), the spellings that are one letter in another dress are folded
  // (c · q · k → k, ph → f, th → t, dh → d, kh → k, gh → g, sh → s, z · v → f, x → ks, y → i, w → u), and the doubled letter is one.
  // The vowels stay: it is the writing that is compared, not the sound. Voice is the same case — what he says is transcribed before it
  // reaches the assistant, so it is always writing.
  const AR2LAT = { 'ا': 'a', 'ب': 'b', 'ت': 't', 'ث': 'th', 'ج': 'j', 'ح': 'h', 'خ': 'kh', 'د': 'd', 'ذ': 'dh', 'ر': 'r', 'ز': 'z', 'س': 's',
    'ش': 'sh', 'ص': 's', 'ض': 'd', 'ط': 't', 'ظ': 'z', 'ع': 'a', 'غ': 'gh', 'ف': 'f', 'ق': 'k', 'ك': 'k', 'ل': 'l', 'م': 'm', 'ن': 'n', 'ه': 'h', 'و': 'w', 'ي': 'y', 'ء': '', 'ة': 'a', 'ى': 'a', 'ئ': 'y', 'ؤ': 'w' };
  const spell = (v) => {
    let out = '';
    for (const ch of String(v == null ? '' : v).toLowerCase().replace(/[^a-z\u0621-\u064a]/g, '')) out += (AR2LAT[ch] != null ? AR2LAT[ch] : ch);
    return out.replace(/ph/g, 'f').replace(/th/g, 't').replace(/dh/g, 'd').replace(/kh/g, 'k').replace(/gh/g, 'g').replace(/sh/g, 's')
      .replace(/ch/g, 'k').replace(/ck/g, 'k').replace(/[cq]/g, 'k').replace(/x/g, 'ks').replace(/[zv]/g, 'f')
      .replace(/y/g, 'i').replace(/w/g, 'u').replace(/(.)\1+/g, '$1');
  };
  // the written letters compared one by one: a letter more, a letter less, or two neighbours swapped is the same name written twice
  const lev = (a, b) => {
    if (a === b) return 0;
    const m = a.length; const n = b.length; if (!m || !n) return m || n;
    let prev = Array.from({ length: n + 1 }, (_, j) => j);
    for (let i = 1; i <= m; i += 1) {
      const row = [i];
      for (let j = 1; j <= n; j += 1) row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1));
      prev = row;
    }
    return prev[n];
  };
  const spellScore = (a, b) => {
    const x = spell(a); const y = spell(b); if (!x || !y) return 0;
    if (x === y) return 1;
    const s = 1 - lev(x, y) / Math.max(x.length, y.length);
    return x.charAt(0) === y.charAt(0) ? Math.max(0, s) : Math.max(0, s - 0.1); // a name does not start with another letter
  };
  const nameOf = (x, key) => (typeof x === 'string' ? x : key ? key(x) : x && x.name) || '';
  // an exact or a contained name resolves; a name that only sounds like it resolves too, but only when it sounds almost the same
  // (0.9 and up) — anything looser is offered as a candidate for him to pick, never used by itself (Safwat 27 Dec)
  const best = (name, list, key) => {
    if (!name) return null;
    let top = null; let s = 0;
    (list || []).forEach((x) => { const v = Math.max(score(name, nameOf(x, key)), spellScore(name, nameOf(x, key)) >= 0.9 ? 0.9 : 0); if (v > s) { s = v; top = x; } });
    return s >= 0.6 ? top : null;
  };
  const near = (name, list, key, n) => (list || []).map((x) => ({ x, s: Math.max(score(name, nameOf(x, key)), spellScore(name, nameOf(x, key))) }))
    .filter((r) => r.s > 0).sort((a, b) => b.s - a.s).slice(0, n || 3).map((r) => nameOf(r.x, key)); // a wrong or a missing letter still lands in the list
  const kindOf = (name, ctx) => {
    const c = ctx || {};
    if (!name) return '';
    if (best(name, c.cats)) return 'category';
    if (best(name, c.makers)) return 'maker';
    if (best(name, c.brands)) return 'brand';
    return '';
  };

  /** Is this message about products at all? (0323 review, the hijack.) True when it says «منتج / منتجات / product» or when a
   *  container in it is one the system really has — a category, a maker, a brand. Everything else («امسح المصروف ده»، «احذف العضو
   *  أحمد»، «خلي الحملة مسودة»، «انشر البوست»، «المبرمج بيعدّل الإعدادات») is the assistant's, never this tool's. */
  function isProductTalk(text, ctx) {
    const raw = String(text == null ? '' : text).trim();
    const tk = tokens(norm(raw), ctx); const t = tk.join(' ');
    if (!t || tk.length > 18) return false;
    const c = ctx || {};
    if (hasW(pad(t), ['منتج', 'منتجات', 'product', 'products'])) return true;
    const cts = containers(tk);
    return !!(kindOf(cts.from, c) || kindOf(cts.to, c));
  }

  /** The member's words → plan steps (the server's own shape), a notice, and what is still missing. */
  function parse(text, ctx) {
    const raw = String(text == null ? '' : text).trim();
    const tk = tokens(norm(raw), ctx); const t = tk.join(' '); const p = pad(t);
    const out = { steps: [], notice: '', needs: [], said: raw.slice(0, 200) };
    if (!t) return out;
    if (tk.length > 18) return out; // a paragraph is the assistant's own answer, not a command
    const c = ctx || {};
    const cts = containers(tk);
    const fromKind = kindOf(cts.from, c) || (cts.from ? 'category' : '');
    const toKind = kindOf(cts.to, c) || (cts.to ? 'category' : '');
    const rm = hasW(p, V.remove); const st = which(p, W.status); const site = hasW(p, SITE);
    const mv = hasW(p, V.move) || rm || (st && (cts.from || cts.to)) || (hasW(p, V.add) && !!cts.to); // «ضيف منتجات لقسم» is a move
    // 1. an explicit delete: refused, the draft offered (decision 1)
    if (hasW(p, V.del)) {
      out.notice = 'no_delete';
      const from = cts.from || cts.to; const k = kindOf(from, c);
      if (from && k === 'category') out.steps.push({ op: 'status', fromCategory: from, category: '', maker: '', query: [], status: 'draft', note: from });
      else if (from && k === 'maker') out.steps.push({ op: 'status', maker: from, category: '', query: [], status: 'draft', note: from });
      else if (from && k === 'brand') { out.unsupported = 'brand'; out.needs = []; }
      else out.needs = ['from'];
      return out;
    }
    // 2. products in (the studio): «حط منتجات من الشيت» / «ضيف منتج جديد …» — not «ضيف منتجات لقسم» (that is a move)
    const kase = which(p, W.kase);
    const adding = hasW(p, V.add) && hasW(p, ['منتج', 'منتجات', 'product', 'products']);
    if (adding && (kase || hasW(p, ['جديد', 'جديده', 'new'])) || (!adding && kase && !hasW(p, V.move) && !hasW(p, V.remove))) {
      const maker = best(cts.to || cts.from, c.makers) || '';
      out.steps.push({ op: 'studio', maker: maker || '', kase: kase || '', category: best(cts.to || cts.from, c.cats) || '', type: '' });
      return out;
    }
    if (!mv) return out;
    if (!cts.from && !cts.to) { out.needs = ['from', 'to']; return out; }
    // «شيل قسم السجاد من منتجات قسم المفروشات»: X off the products of Y — the source is before the marker
    if (rm && !cts.to && cts.from && cts.fromAt > 0) {
      const before = tk.slice(0, cts.fromAt).filter((w) => !NOISE.has(w) && !stop(w) && !V.remove.includes(w) && !V.move.includes(w) && !V.del.includes(w));
      const src = before.join(' ');
      if (src && kindOf(src, c) === 'category' && kindOf(cts.from, c) === 'category') {
        out.steps.push({ op: 'category_remove', maker: '', query: [], category: cts.from, fromCategory: src, note: '' });
        return out;
      }
    }
    // a status: «شيل من الموقع» is a draft (decision 1), «خليهم مسودة» is said
    const statusTarget = rm && (site || !cts.to) ? 'draft' : (st && !cts.to ? st : '');
    if (statusTarget) {
      if (!cts.from) { out.needs = ['from']; return out; }
      out.steps.push({ op: 'status', maker: fromKind === 'maker' ? cts.from : '', query: [], fromCategory: fromKind === 'category' ? cts.from : '', category: '', status: statusTarget, note: '' });
      return out;
    }
    if (fromKind === 'maker' && toKind === 'maker') { out.steps.push({ op: 'move_maker', maker: cts.from, query: [], toMaker: cts.to, note: '' }); return out; }
    if (toKind === 'brand' || fromKind === 'brand') { out.unsupported = 'brand'; out.needs = []; return out; }
    if (toKind === 'category' && (fromKind === 'maker' || fromKind === 'category')) {
      const mode = rm && fromKind === 'category' ? 'remove' : (which(p, W.mode) === 'set' ? 'set' : 'add');
      out.steps.push({ op: 'category_' + mode, maker: fromKind === 'maker' ? cts.from : '', query: [], category: cts.to, fromCategory: fromKind === 'category' ? cts.from : '', note: '' });
      return out;
    }
    if (!cts.to) { out.needs = ['to']; return out; }
    out.needs = ['from'];
    return out;
  }

  /** The steps against the member's own rows → what it touches, its count, its examples, what is missing, and a category's children.
   *  data: { vendors: [{ id, name }], products: [{ id, name, nameAr, sku, vendorId, categoryIds, status }], categories: [{ id, name, nameAr, parentId }] }
   *  o: { sub: 'only' | 'with' | [ids] } — decision 2's answer (default: the category itself) */
  function resolve(steps, data, o) {
    const d = data || {}; const vendors = d.vendors || []; const products = d.products || []; const cats = d.categories || []; const opts = o || {};
    const bare = (x) => String(x == null ? '' : x).replace(/^ال/, '');
    const catOf = (name) => (!name ? null : best(name, cats, (x) => x.name) || best(name, cats, (x) => x.nameAr || '')
      || best(name, cats, (x) => bare(x.name)) || best(name, cats, (x) => bare(x.nameAr || '')));
    // the names the system really has that sound like the one said (Safwat 27 Dec): offered with their counts, never picked for him
    const cands = (name, kind) => {
      const src = kind === 'maker' ? vendors : kind === 'category' ? cats : [];
      const label = (x) => (kind === 'category' ? (x.nameAr || x.name) : x.name);
      return near(name, src, label, 5).map((nm) => {
        const it = src.find((x) => label(x) === nm) || src.find((x) => (x.name || '') === nm);
        const count = !it ? 0 : kind === 'maker' ? live.filter((p) => String(p.vendorId) === String(it.id)).length
          : live.filter((p) => (p.categoryIds || []).some((id) => String(id) === String(it.id))).length;
        return { kind, name: nm, id: it ? it.id : null, count };
      });
    };
    const notFound = (name, kind) => {
      const c = cands(name, kind);
      return { problem: 'مش لاقي «' + name + '» بالظبط' + (c.length ? ' — أقرب اللي عندنا:' : ' ومفيش اسم قريب منه خالص — قولي الاسم بالظبط أو أول حروفه'), candidates: c };
    };
    const makerOf = (name) => (!name ? null : best(name, vendors, (x) => x.name) || best(name, vendors, (x) => bare(x.name)));
    const kids = (id) => cats.filter((x) => String(x.parentId) === String(id));
    const live = products.filter((x) => x.status !== 'trash');
    return (Array.isArray(steps) ? steps : []).map((s) => {
      const out = { op: s.op, label: '', ids: [], count: 0, sample: [], maker: null, toMaker: null, category: null, fromCategory: null,
        status: s.status || '', mode: '', subNeeded: false, subcats: [], problem: '', candidates: [], kase: s.kase || '' };
      if (s.op === 'studio') {
        const v = makerOf(s.maker); const c0 = catOf(s.category);
        out.maker = v ? { id: v.id, name: v.name } : null; out.category = c0 ? { id: c0.id, name: c0.name } : null;
        out.label = 'منتجات جديدة' + (s.kase ? ' — ' + ({ sheet: 'شيت جاهز', whatsapp: 'داتا على الواتساب', photos: 'صور وعايز شيت' })[s.kase] : '') + (v ? ' لـ ' + v.name : '');
        return out;
      }
      let list = live;
      const v = s.maker ? makerOf(s.maker) : null;
      if (s.maker && !v) { const nf = notFound(s.maker, 'maker'); out.problem = nf.problem; out.candidates = nf.candidates; return out; }
      if (v) list = list.filter((x) => String(x.vendorId) === String(v.id));
      const fromCat = s.fromCategory ? catOf(s.fromCategory) : null;
      if (s.fromCategory && !fromCat) { const nf = notFound(s.fromCategory, 'category'); out.problem = nf.problem; out.candidates = nf.candidates; return out; }
      if (fromCat) {
        const want = subIds(fromCat, cats, opts.sub);
        list = list.filter((x) => (x.categoryIds || []).some((id) => want.has(String(id))));
        out.fromCategory = { id: fromCat.id, name: fromCat.name };
        const ch = kids(fromCat.id);
        if (ch.length) {
          out.subNeeded = true;
          out.subcats = ch.map((k) => ({ id: k.id, name: k.name, count: live.filter((x) => (x.categoryIds || []).some((id) => String(id) === String(k.id))).length }));
        }
      }
      if (s.query && s.query.length) {
        const qs = s.query.map((q) => norm(q)).filter(Boolean);
        list = list.filter((x) => qs.some((q) => [x.name, x.nameAr, x.sku].some((f) => f && (norm(f).indexOf(q) >= 0 || score(q, f) >= 0.8))));
      }
      out.maker = v ? { id: v.id, name: v.name } : null;
      if (!v && !fromCat && !(s.query && s.query.length)) { out.problem = 'محتاج أعرف المنتجات: مبتكر، ولا قسم، ولا اسم'; return out; } // never «all the products»
      if (!list.length) { out.problem = 'مفيش منتجات ' + (v ? 'لـ ' + v.name + ' ' : '') + (fromCat ? 'في «' + fromCat.name + '» ' : '') + 'بالكلام ده'; return out; }
      out.ids = list.map((x) => Number(x.id)); out.count = list.length;
      out.sample = list.slice(0, 8).map((x) => x.nameAr || x.name || x.sku);
      const what = (out.count === 1 ? 'منتج' : out.count + ' منتج') + (v ? ' من ' + v.name : '') + (fromCat ? ' في «' + fromCat.name + '»' : '');
      if (s.op === 'status') {
        if (!s.status) { out.problem = 'محتاج الحالة (منشور / مسودة / مراجعة)'; return out; }
        out.label = 'خلّي ' + what + ' «' + ({ publish: 'منشور', draft: 'مسودة', pending: 'في انتظار المراجعة' }[s.status] || s.status) + '»';
        return out;
      }
      if (s.op === 'move_maker') {
        const t2 = makerOf(s.toMaker);
        out.toMaker = t2 ? { id: t2.id, name: t2.name } : null;
        if (!t2) { const nf = notFound(s.toMaker, 'maker'); out.problem = nf.problem; out.candidates = nf.candidates; }
        out.label = 'انقل ' + what + ' لـ ' + (t2 ? t2.name : s.toMaker);
        return out;
      }
      if (s.op && s.op.indexOf('category_') === 0) {
        const c1 = catOf(s.category);
        out.category = c1 ? { id: c1.id, name: c1.name } : null;
        if (!c1) { const nf = notFound(s.category, 'category'); out.problem = nf.problem; out.candidates = nf.candidates; return out; }
        out.mode = s.op.slice(9);
        out.label = (out.mode === 'remove' ? 'شيل ' + what + ' من' : out.mode === 'set' ? 'خلّي ' + what + ' في' : 'ضيف ' + what + ' لـ') + ' «' + c1.name + '»';
        return out;
      }
      out.problem = out.problem || 'الخطوة دي مش معروفة';
      return out;
    });
  }
  // decision 2: the category alone, with all its sub-categories, or the ones picked
  function subIds(cat, cats, sub) {
    const out = new Set([String(cat.id)]);
    const walk = (id) => cats.filter((x) => String(x.parentId) === String(id)).forEach((k) => { out.add(String(k.id)); walk(k.id); });
    if (sub === 'with') walk(cat.id);
    else if (Array.isArray(sub)) sub.forEach((id) => out.add(String(id)));
    return out;
  }
  /** decision 3: more than five products = the count said and an explicit confirmation before anything runs. */
  const gate = (step) => { const count = Number(step && step.count) || 0; return { count, confirm: count > THRESHOLD, threshold: THRESHOLD }; };
  /** decision 4: the two ways — the system's own popup, or the assistant in the member's place. */
  const paths = () => ['system', 'self'];
  const noDelete = () => 'أنا مابمسحش. الحذف بيعمله حد من الفريق بإيده من تاب «المهملات» — تحب أخليهم مسودة بدل كده؟';
  const say = (step) => {
    const s = step || {}; if (s.problem) return s.problem;
    if (s.op === 'studio') return 'تمام — هفتحلك استوديو المنتجات، ونسألك الحالة والمبتكر والملفات.';
    const n = Number(s.count) || 0; const g = gate(s);
    return (s.label || 'الخطوة') + (g.confirm ? '، وهتلمس ' + n + ' منتج — أكتر من ' + THRESHOLD + '، فمحتاج تأكيدك الصريح قبل أي تنفيذ.' : '.');
  };
  /** the words the server's learning keeps (ai_phrases) — one per verb */
  const wordsList = () => [].concat(V.move, V.remove, V.add, V.back).map((w) => norm(w)).filter((w) => w && w.length >= 2 && w.length <= 20 && !/[0-9]/.test(w)).filter((w, i, a) => a.indexOf(w) === i);

  return Object.freeze({ THRESHOLD, norm, score, spell, spellScore, best, near, isProductTalk, parse, resolve, subIds, gate, paths, noDelete, say, words: wordsList, V, W });
});
