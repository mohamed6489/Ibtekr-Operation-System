/* «البلوج» — مقال في الكومبوزر، بيتنشر على بلوج الموقع (WordPress) بنسختين مترابطتين: عربي وإنجليزي (WPML).
   Safwat 27 Dec (docs/superpowers/plans/2026-12-27-blog.md). Not a block. Pure (UMD), no model and no network — the page
   (the article's card and its SEO review) and the server (blog-publish, which re-checks before it publishes) run the same file:
   app/js/pages/blog-domain.js = supabase/functions/_shared/blog.js byte for byte (tests/domain/blog.test.mjs).
     IBBlog.LANGS / CODES / CATS / LIMITS
     IBBlog.defaults()            the «بلوج» tab's settings inside a campaign
     IBBlog.piece(n, m)           one article — two versions, ar and en
     IBBlog.slug(title, lang)     the link from the title (Arabic stays Arabic, diacritics dropped)
     IBBlog.words(html) / read(html)
     IBBlog.check(a, ctx)         one version's SEO review: { score, blocks, warns, findings }
     IBBlog.pairCheck(p, ctx)     both versions: { ar, en, blocks, warns, score, ready, missing }
     IBBlog.wp(a, ctx)            one version as the WordPress bridge takes it
     IBBlog.pairWp(p, ctx)        both, Arabic first then English linked to it
     IBBlog.status(a, now)        'draft' | 'future' | 'publish'
   a = { title, slug, meta, kw, body, tags[], cover:{ path, alt, width }, cat, lang, status, date }
   p = { id, n, kind:'مقال', cat, tags[], langs: { ar: a, en: a } }
   ctx = { slugs: [], titles: [], ids: [], own, now } — per language (WPML lets the same slug live in both languages); `ids` runs
         beside the two lists, and `own` (else the version's own wp.wpId) is this article on the site: never a duplicate of itself
   A version is blocked (level 'block') when: no title, no short description, no body under 250 words, no category, no cover or no
   alt on it, the keyword missing from the title or from the first 100 words, or the slug already used on the site in that language.
   The warnings (level 'warn') never block: under 500 words, fewer than 3 H3s, no internal link, a paragraph over 120 words, fewer
   than 2 tags, a cover under 1200 px, a title close to an existing article's. */
(function (root, factory) {
  const api = factory();
  root.IBBlog = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const LANGS = Object.freeze([['ar', 'عربي'], ['en', 'إنجليزي']]);
  const CODES = Object.freeze(['ar', 'en']);
  // The blog's categories on the site today (wp-json/wp/v2/categories, 27 Dec 2026) — a starting set, not a fixed list: the page reads
  // the live ones through the bridge and these are what it shows before the first read (or when the bridge is not installed).
  const CATS = Object.freeze([
    { key: 'inspiration', ar: 'إلهام', en: 'Inspiration', count: 21 },
    { key: 'decoration', ar: 'ديكور', en: 'Decoration', count: 12 },
    { key: 'design-trends', ar: 'ترندات التصميم', en: 'Design trends', count: 0 },
    { key: 'furniture', ar: 'أثاث', en: 'Furniture', count: 0 },
  ]);
  const LIMITS = Object.freeze({
    title: [25, 65],      // characters
    meta: [110, 165],     // the short description = meta description
    body: [250, 500],     // words: under 250 is not an article, under 500 is shorter than his own (360–420)
    tags: 2,
    h3: 3,
    para: 120,            // words in one paragraph
    cover: 1200,          // px, the cover's smallest accepted width
    slug: 60,
    count: 3,             // articles in one campaign at most
  });

  const s = (v) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim();
  const strip = (html) => s(String(html || '').replace(/<[^>]*>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' '));

  function words(html) {
    const t = strip(html);
    if (!t) return 0;
    return t.split(' ').filter((w) => /[\u0600-\u06FF\w]/.test(w)).length;
  }
  function read(html) { return Math.max(1, Math.round(words(html) / 200)); }

  function slug(title, lang) {
    const t = s(title).toLowerCase();
    let out;
    if (lang === 'ar') {
      out = t.replace(/[\u064B-\u0652\u0670]/g, '')
        .replace(/[^\u0600-\u06FF0-9\s-]/g, ' ').replace(/\s+/g, '-').replace(/-+/g, '-');
    } else {
      out = t.normalize ? t.normalize('NFKD').replace(/[\u0300-\u036f]/g, '') : t;
      out = out.replace(/[^a-z0-9\s-]/g, ' ').replace(/\s+/g, '-').replace(/-+/g, '-');
    }
    return out.replace(/^-+|-+$/g, '').slice(0, LIMITS.slug).replace(/-+$/, '');
  }

  function blankLang(lang) {
    return {
      lang, title: '', slug: '', meta: '', kw: '', body: '',
      cover: null, coverAlt: '', coverWidth: 0,
      wp: null, status: 'draft', date: null, approved: false, seo: null,
    };
  }
  function defaults() { return { count: 0, cat: CATS[0].key, model: null, notes: '', use: [], ref: [] }; }
  // one piece = one article in two versions; they publish together and are linked in WPML
  function piece(n, m) {
    return {
      id: 'B' + n, n, kind: 'مقال',
      cat: (m && m.cat) || CATS[0].key,
      tags: [],
      model: (m && m.model) || null, ref: [], use: [],
      active: 'ar',
      langs: { ar: blankLang('ar'), en: blankLang('en') },
    };
  }

  const has = (hay, needle) => {
    const h = s(hay).toLowerCase(), n = s(needle).toLowerCase();
    return !!n && h.indexOf(n) >= 0;
  };
  const head = (html) => strip(html).split(' ').slice(0, 100).join(' ');
  const h3s = (html) => (String(html || '').match(/<h3[^>]*>/gi) || []).length;
  const inner = (html) => (String(html || '').match(/href="https?:\/\/(www\.)?ibtekr\.club\//gi) || []).length;
  const paras = (html) => (String(html || '').match(/<p[^>]*>([\s\S]*?)<\/p>/gi) || []).map(words);
  const overlap = (a, b) => {
    const A = new Set(strip(a).toLowerCase().split(/\s+/).filter((w) => w.length > 2));
    const B = new Set(strip(b).toLowerCase().split(/\s+/).filter((w) => w.length > 2));
    if (!A.size || !B.size) return 0;
    let n = 0; A.forEach((w) => { if (B.has(w)) n++; });
    return n / Math.min(A.size, B.size);
  };
  const catKey = (cat) => (cat && typeof cat === 'object' ? s(cat.key || cat.slug) : s(cat));

  // ---------------------------------------------------------------- one version's review
  function check(a, ctx) {
    a = a || {}; ctx = ctx || {};
    const L = LIMITS; const out = [];
    const add = (key, level, ar, fix) => out.push({ key, level, ar, fix: fix || '' });
    const title = s(a.title), meta = s(a.meta), kw = s(a.kw), body = String(a.body || '');
    const w = words(body);

    if (!title) add('title', 'block', 'مفيش عنوان.', 'اكتب عنوان ٣٠–٦٠ حرف.');
    else if (title.length < L.title[0]) add('title', 'warn', 'العنوان قصير (' + title.length + ' حرف).', 'عنوان ٣٠–٦٠ حرف بياخد مساحة أكتر في نتيجة البحث.');
    else if (title.length > L.title[1]) add('title', 'warn', 'العنوان طويل (' + title.length + ' حرف) — جوجل بيقصّه.', 'قصّره لـ ٦٠ حرف.');
    else add('title', 'ok', 'طول العنوان مناسب (' + title.length + ' حرف).');

    if (!meta) add('meta', 'block', 'مفيش وصف قصير — وده اللي بيظهر تحت العنوان في جوجل.', 'اكتب ١٢٠–١٦٠ حرف.');
    else if (meta.length < L.meta[0]) add('meta', 'warn', 'الوصف قصير (' + meta.length + ' حرف).', '١٢٠–١٦٠ حرف.');
    else if (meta.length > L.meta[1]) add('meta', 'warn', 'الوصف طويل (' + meta.length + ' حرف) — جوجل بيقصّه.', '١٢٠–١٦٠ حرف.');
    else add('meta', 'ok', 'طول الوصف مناسب (' + meta.length + ' حرف).');

    if (!kw) add('kw', 'warn', 'مفيش كلمة مفتاحية — مش هعرف أقولك المقال بيستهدف إيه.', 'كلمة واحدة أو عبارة قصيرة.');
    else {
      if (!has(title, kw)) add('kw.title', 'block', 'الكلمة المفتاحية مش في العنوان.', 'حطّها في أول العنوان أو نصه.');
      if (!has(head(body), kw)) add('kw.body', 'block', 'الكلمة المفتاحية مش في أول ١٠٠ كلمة.', 'استعملها في أول فقرة.');
    }

    if (!w) add('body', 'block', 'مفيش نص.', 'اكتب المقال، أو خلّي الـ AI يكتب المسودة من الفكرة.');
    else if (w < L.body[0]) add('body', 'block', 'النص ' + w + ' كلمة — ده مش مقال لسه.', 'على الأقل ' + L.body[0] + ' كلمة.');
    else if (w < L.body[1]) add('body', 'warn', 'النص ' + w + ' كلمة — مقالاتك الحالية ٣٦٠–٤٢٠ كلمة.', 'زوّد لحد ٦٠٠ كلمة: مثال، سؤال بيتكرر، أو مقاس.');
    else add('body', 'ok', 'النص ' + w + ' كلمة — أطول من مقالاتك الحالية.');

    const h = h3s(body);
    if (h < L.h3) add('h3', 'warn', 'عناوين فرعية ' + h + ' — المقال محتاج تقسيم.', '٣ عناوين H3 على الأقل (مقالاتك كلها ٥).');

    if (!inner(body)) add('links', 'warn', 'مفيش ولا لينك داخلي للمتجر.', 'اربط منتج أو قسم — دي أقوى حاجة في مقالاتك، وكلها دلوقتي من غير لينك واحد.');

    const long = paras(body).filter((n) => n > L.para).length;
    if (long) add('para', 'warn', long + ' فقرة طويلة (أكتر من ' + L.para + ' كلمة).', 'قسّمها — القارئ على الموبايل بيسيبها.');

    if (!catKey(a.cat)) add('cat', 'block', 'مفيش قسم.', 'اختار من أقسام المدونة اللي على الموقع.');

    const cov = a.cover || {};
    if (!cov.path && !cov.url) add('cover', 'block', 'مفيش صورة غلاف — المقال بيظهر من غير صورة في المدونة وفي الشير.', 'ولّدها من المراجع أو ارفعها.');
    else {
      if (cov.width && cov.width < L.cover) add('cover.size', 'warn', 'عرض الغلاف ' + cov.width + ' — صغير.', '١٢٠٠ بكسل على الأقل (١٦:٩).');
      if (!s(a.coverAlt || cov.alt)) add('cover.alt', 'block', 'صورة الغلاف من غير وصف (alt).', 'سطر واحد بيوصف الصورة — جوجل بيقراه.');
    }

    // once it is published its own link is on the site too: without this the second press («حدّث النسختين») was always refused
    const own = Number(ctx.own !== undefined ? ctx.own : (a.wp && a.wp.wpId)) || 0;
    const others = (list) => (list || []).filter((x, i) => !(own && Number((ctx.ids || [])[i]) === own));
    const sl = s(a.slug);
    if (!sl) add('slug', 'block', 'مفيش رابط.', 'بيتعمل من العنوان لوحده.');
    else if (others(ctx.slugs).map((x) => s(x).toLowerCase()).indexOf(sl.toLowerCase()) >= 0) add('slug', 'block', 'الرابط ده مستعمل على الموقع.', 'غيّر كلمة في العنوان أو الرابط.');

    const dup = others(ctx.titles).find((t) => overlap(title, t) >= 0.75);
    if (dup) add('dup', 'warn', 'فيه مقال قريب من العنوان ده: «' + s(dup).slice(0, 70) + '».', 'مش مشكلة لو المقال زاوية تانية — بصّ عليه الأول.');

    const blocks = out.filter((f) => f.level === 'block').length;
    const warns = out.filter((f) => f.level === 'warn').length;
    return { score: Math.max(0, 100 - blocks * 15 - warns * 5), blocks, warns, findings: out };
  }

  // ---------------------------------------------------------------- both versions
  // Not publishable until both are written and clean — the missing one is named
  function pairCheck(p, ctx) {
    p = p || {}; ctx = ctx || {};
    const L = p.langs || {};
    const out = {}; let blocks = 0, warns = 0, score = 100; const missing = [];
    CODES.forEach((c) => {
      const a = L[c] || blankLang(c);
      const r = check(Object.assign({}, a, { cat: p.cat }), ctx[c] || {});
      out[c] = r;
      blocks += r.blocks; warns += r.warns; score = Math.min(score, r.score);
      if (!s(a.title) || !words(a.body)) missing.push(c);
    });
    return { ar: out.ar, en: out.en, blocks, warns, score, ready: missing.length === 0, missing };
  }

  // ---------------------------------------------------------------- WordPress
  function status(a, now) {
    if (!a) return 'draft';
    if (a.status === 'publish') return 'publish';
    if (a.date && Date.parse(a.date) > (now || Date.now())) return 'future';
    return 'draft';
  }
  // what the bridge (ibtekr/v1/post) takes for one version — the category by its key, the bridge turns it into that language's term
  function wp(a, ctx) {
    a = a || {}; ctx = ctx || {};
    const st = status(a, ctx.now);
    const out = {
      title: s(a.title),
      slug: s(a.slug) || slug(a.title, a.lang),
      content: String(a.body || ''),
      excerpt: s(a.meta),
      status: st,
      lang: a.lang === 'en' ? 'en' : 'ar',
      rank_math: { title: s(a.title), description: s(a.meta), focus_keyword: s(a.kw) },
    };
    const k = catKey(a.cat);
    if (k) out.categories = [k];
    if (st === 'future' && a.date) out.date = a.date;
    if (ctx.featured) out.featured_media = Number(ctx.featured);
    if (ctx.translation_of) out.translation_of = Number(ctx.translation_of);
    return out;
  }
  function pairWp(p, ctx) {
    p = p || {}; ctx = ctx || {};
    const L = p.langs || {};
    const ar = wp(Object.assign({}, L.ar, { lang: 'ar', cat: p.cat }), Object.assign({}, ctx.ar, { now: ctx.now }));
    const en = wp(Object.assign({}, L.en, { lang: 'en', cat: p.cat }), Object.assign({}, ctx.en, { now: ctx.now }));
    return [ar, en];
  }

  return Object.freeze({ LANGS, CODES, CATS, LIMITS, defaults, piece, blankLang, slug, words, read, check, pairCheck, wp, pairWp, status, catKey });
});
