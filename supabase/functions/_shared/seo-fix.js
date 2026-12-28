// seo-fix: the half that improves the site, not the half that reports on it (Safwat 27 Dec — «المهم إنه يضيف اللي بيقوّي السيو،
// مش إنه يقولنا المشاكل»). Pure: it takes a page's facts (seo-scan's parsePage) and the words around it, and returns the change it
// proposes. Nothing is written here, nothing is fetched here, and no model is asked: the words come from the page's own heading and
// the site's keyword, and he sees the exact text in the approval row before anything is applied.
//
//   MODES                    → the two runs, each in one line: what it does and what it costs
//   capOf(mode)              → how many pages that run may read
//   titleOf(page, o)         → a title for a page that has none, or that shares one with another
//   descOf(page, o)          → a description from the page's own lead, or from its heading and the site
//   altOf(img, o)            → alt text from what the image is of
//   linksOf(post, others, o) → up to three articles to link from inside this one
//   fixesOf(page, o)         → the proposals the audit feeds: one per thing to fix, each with its words
//   applyOf(fix)             → the WordPress request that makes the change (the tick sends it after his approval)
//   wordsOf(fix)             → the one line he reads in the approval row

export const MODES = Object.freeze({
  // the two, in one line each — nothing else ever runs on a clock
  on_demand: { cap: 250, days: 0, what: 'فحص كامل لما تطلبه انت: كل صفحة منشورة في الموقع (لحد 250)، مرة واحدة، وبيقف لوحده.' },
  weekly: { cap: 25, days: 7, what: 'بصة خفيفة مرة في الأسبوع: 25 صفحة بس — اللي اتغيّر في آخر 7 أيام وأهم الصفحات في Search Console.' },
});
export const capOf = (mode) => (MODES[mode] || MODES.on_demand).cap;
export const modeOf = (mode) => (MODES[mode] ? mode : 'on_demand');

const str = (v) => String(v ?? '');
const clean = (v) => str(v).replace(/[<>]/g, ' ').replace(/\s+/g, ' ').trim();
/** Cut at a word, never mid-word: a title that ends in half a word is worse than a shorter one. */
export function clip(s, n) {
  const t = clean(s); if (t.length <= n) return t;
  const cut = t.slice(0, n); const i = cut.lastIndexOf(' ');
  return (i > n * 0.6 ? cut.slice(0, i) : cut).replace(/[\s,،.:;-]+$/, '');
}

/** A page with no title of its own gets one from its heading; the site's name is the tail, once. */
export function titleOf(page, o = {}) {
  const p = page || {}; const site = clean(o.site);
  const head = clean(p.h1) || clean(o.keyword);
  if (!head) return '';
  return clip(site && !head.includes(site) ? head + ' | ' + site : head, 60);
}

/** A description: the page's own lead when it has one, else its heading and the site, in a sentence that is true of any page. */
export function descOf(page, o = {}) {
  const p = page || {}; const own = clean(p.lead); const kw = clean(o.keyword); const site = clean(o.site);
  if (own.length >= 60) return clip(own, 158);
  const subject = clean(p.h1) || kw;
  if (!subject) return '';
  const tail = site ? ' على ' + site : '';
  return clip((own ? own + ' ' : '') + subject + tail + ' — كل التفاصيل والأمثلة في صفحة واحدة.', 158);
}

/** Alt text says what the picture is of. A product's own name is the best answer there is; nothing else is invented. */
export function altOf(img, o = {}) {
  const i = img || {}; const name = clean(i.name) || clean(o.name);
  if (!name) return '';
  const kind = str(i.kind || o.kind);
  return clip(kind === 'product' ? name + ' — صورة المنتج' : kind === 'post' ? name + ' — صورة من المقال' : name, 125);
}

/** Articles to link from inside this one: the ones that share its keywords, never the ones it already links to. */
export function linksOf(post, others, o = {}) {
  const p = post || {}; const mine = new Set((p.keywords || []).map((k) => clean(k).toLowerCase()).filter(Boolean));
  if (!mine.size) return [];
  const have = new Set((p.links || []).map((u) => str(u)));
  const max = Math.max(1, Math.min(3, Number(o.max) || 3));
  return (others || [])
    .filter((x) => x && x.url && x.url !== p.url && !have.has(x.url) && clean(x.title))
    .map((x) => ({ url: str(x.url), title: clip(x.title, 70), score: (x.keywords || []).filter((k) => mine.has(clean(k).toLowerCase())).length }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.url.localeCompare(b.url))
    .slice(0, max);
}

const LEVEL = Object.freeze({ seo_title: 'digest', seo_desc: 'digest', seo_links: 'digest', seo_alt: 'fyi' });

/** One proposal per thing to fix. `issues` are seo-scan's codes for this page; `o` carries the words and the neighbours. */
export function fixesOf(page, o = {}) {
  const p = page || {}; const codes = new Set(o.issues || []); const out = [];
  const id = str(p.url) || str(p.id);
  if (!id) return out;
  const type = str(p.type) === 'product' ? 'product' : 'page';
  const at = (kind, field, value, title, why, impact) => {
    if (!value) return;
    out.push({ kind, entity_type: type, entity_id: id, wp_id: p.wp_id ?? null, title: clip(title, 120),
      why: clip(why, 400), change: { field, value, wp_id: p.wp_id ?? null }, impact: clip(impact, 200), level: LEVEL[kind] || 'fyi' });
  };
  if (codes.has('title_missing') || codes.has('title_dupe')) {
    at('seo_title', 'title', titleOf(p, o), 'عنوان للصفحة: ' + (clean(p.h1) || id),
      codes.has('title_dupe') ? 'الصفحة دي بتشارك عنوانها مع صفحة تانية، وجوجل مش عارف يختار.' : 'الصفحة ملهاش عنوان في نتايج البحث.',
      'العنوان اللي بيتكتب في نتايج البحث، وبيفرق في نسبة الضغط.');
  }
  if (codes.has('desc_missing') || codes.has('desc_dupe')) {
    at('seo_desc', 'description', descOf(p, o), 'وصف للصفحة: ' + (clean(p.h1) || id),
      codes.has('desc_dupe') ? 'الوصف متكرر مع صفحة تانية.' : 'مفيش وصف، فجوجل بيكتب أول سطر من الصفحة.',
      'السطرين اللي بيقنعوا اللي بيدوّر إنه يدخل.');
  }
  for (const img of (o.images || []).slice(0, 12)) {
    const v = altOf(img, { kind: type === 'product' ? 'product' : 'post' });
    if (v) at('seo_alt', 'alt_text', v, 'نص بديل لصورة: ' + v, 'الصورة ملهاش نص بديل.', 'بيوصّف الصورة لمحركات البحث وللقارئ اللي مش شايفها، وبيدخل في بحث الصور.');
  }
  const links = linksOf(p, o.others || [], o);
  if (links.length && (codes.has('orphan') || codes.has('thin') || o.alwaysLinks)) {
    at('seo_links', 'links', links.map((l) => l.url).join('\n'), 'لينكات داخلية من المقال: ' + (clean(p.h1) || id),
      'المقال مش مترابط مع مقالات تانية في نفس الموضوع.', 'اللينك الداخلي بيوصّل القارئ وبيفهّم جوجل الصفحة دي عن إيه.');
  }
  return out;
}

/** The request that makes the change. Core REST for posts, pages and media; Woo's own for a product (the same keys the store
 *  connection already holds). `auth` says which credential the sender uses. The mu-plugin stays read-only: nothing is written
 *  through it. */
export function applyOf(fix) {
  const f = fix || {}; const v = (f.change || {}).value; const id = Number((f.change || {}).wp_id ?? f.wp_id);
  if (!id || v == null || v === '') return null;
  if (f.kind === 'seo_alt') return { auth: 'wp', method: 'POST', path: '/wp-json/wp/v2/media/' + id, body: { alt_text: str(v) } };
  if (f.kind === 'seo_links') {
    const links = str(v).split('\n').map((u) => u.trim()).filter(Boolean);
    if (!links.length) return null;
    return { auth: 'wp', method: 'POST', path: '/wp-json/wp/v2/' + (f.entity_type === 'product' ? 'product' : 'posts') + '/' + id,
      body: { links, append: links.map((u) => '<p><a href="' + u + '">' + u + '</a></p>').join('') } };
  }
  if (f.kind === 'seo_title') return f.entity_type === 'product'
    ? { auth: 'woo', method: 'PUT', path: '/wp-json/wc/v3/products/' + id, body: { name: str(v) } }
    : { auth: 'wp', method: 'POST', path: '/wp-json/wp/v2/posts/' + id, body: { title: str(v) } };
  if (f.kind === 'seo_desc') return f.entity_type === 'product'
    ? { auth: 'woo', method: 'PUT', path: '/wp-json/wc/v3/products/' + id, body: { short_description: str(v) } }
    // Rank Math falls back to the excerpt when its own description is empty, and the excerpt is the one the core API writes
    : { auth: 'wp', method: 'POST', path: '/wp-json/wp/v2/posts/' + id, body: { excerpt: str(v) } };
  return null;
}

/** The one line he reads: what changes, on which page, and what it is worth. */
export function wordsOf(fix) {
  const f = fix || {}; const v = (f.change || {}).value;
  if (!f.kind) return '';
  const what = f.kind === 'seo_title' ? 'عنوان' : f.kind === 'seo_desc' ? 'وصف' : f.kind === 'seo_alt' ? 'نص بديل' : 'لينكات داخلية';
  const n = f.kind === 'seo_links' ? str(v).split('\n').filter(Boolean).length : 0;
  return what + (n ? ' (' + n + ')' : '') + ' — ' + clip(f.entity_id, 80);
}
