// content-base: the one base every piece of writing stands on (Safwat 27 Dec — «كل حاجة مكتوبة على نفس الأساس: التريندات،
// والأهداف، وكلمات الهاند ميد (أسواق، خامات، منتجات)»). One assistant writes the post, the article and the product's copy, and
// all three read this. Pure: no database, no network, no model — the caller reads `content_keywords`, the settings' goals and
// `mkt_trends` and hands them here; the same inputs give the same block, which is what keeps one base and not three prompts.
//
//   KINDS / BASE_MAX          the kinds a keyword can be, and how many fit one piece
//   pickKeywords(rows, piece, max) → the keywords of THIS piece, best first, deterministic (no randomness, no locale)
//   baseBlock({goals, keywords, trends, piece, en}) → the block a prompt carries ('' when there is nothing to say)
//   offBase(copy, keywords)   → true when a written piece carries none of its keywords (the audit's `off_base`)
//   keywordAdd(row)           → the row a proposal carries into `content_keywords` (clean, or null)

export const KINDS = Object.freeze(['market', 'material', 'product', 'audience', 'handmade']);
export const BASE_MAX = 12;
export const SOURCES = Object.freeze(['his', 'derived', 'trend']);

const str = (v) => String(v ?? '');
const norm = (s) => str(s).toLowerCase()
  .replace(/[\u064B-\u0652\u0640]/g, '')      // the diacritics and the tatweel
  .replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
  .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const words = (s) => norm(s).split(' ').filter((w) => w.length > 1);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** One keyword row, cleaned (null when it is not one). The page and the tick both read rows this way. */
export function cleanKeyword(r) {
  const x = r && typeof r === 'object' ? r : null; if (!x) return null;
  const raw = str(x.keyword);
  if (/[<>]/.test(raw)) return null;                       // a tag is not a keyword: refused, never cleaned into one
  const keyword = raw.replace(/\s+/g, ' ').trim().slice(0, 80);
  if (keyword.length < 2) return null;
  return { keyword, kind: KINDS.includes(x.kind) ? x.kind : 'product', lang: x.lang === 'en' ? 'en' : 'ar',
    weight: Number.isFinite(Number(x.weight)) ? clamp(Math.round(Number(x.weight)), 0, 5) : 1,
    source: SOURCES.includes(x.source) ? x.source : 'derived', active: x.active !== false };
}

/**
 * A product with no English name: its own proposal, never folded into the copy's — so approving the copy never carries the name,
 * and the name never rides in on a piece nobody asked about (review 27 Dec, 0324 #10). Null when the product has a name or the
 * row is not one.
 */
export function translationOf(p) {
  const x = p && typeof p === 'object' ? p : null; if (!x) return null;
  const name = str(x.name).trim(); const en = str(x.name_en ?? x.nameEn).trim();
  if (!name || en) return null;
  const id = str(x.id ?? x.product_id).trim();
  if (!id) return null;
  return { kind: 'translation', entity_type: 'product', entity_id: id, title: ('اسم إنجليزي لـ «' + name + '»').slice(0, 120),
    why: 'المنتج مالوش اسم إنجليزي — والزوار برّه بيدوّروا بالإنجليزي', impact: 'المنتج يظهر في البحث الإنجليزي', level: 'digest',
    change: { name, name_en: '' } };
}

/** The row a `keyword_add` proposal carries: the same cleaning, and nothing else gets into the base. */
export const keywordAdd = (r) => cleanKeyword(r);

/**
 * The keywords of one piece, best first. `piece` = { name, category, kind, lang, text } — a product's name and category, a post's
 * subject, an article's title. Scoring is arithmetic on the base itself (weight, the piece's own words, the kind and the language),
 * so the same base gives the same list every run — a model never picks it, and nothing here is random.
 */
export function pickKeywords(rows, piece, max = BASE_MAX) {
  const p = piece && typeof piece === 'object' ? piece : {};
  const lang = p.lang === 'en' ? 'en' : 'ar';
  const own = new Set(words([p.name, p.category, p.kind, p.text].filter(Boolean).join(' ')));
  const out = [];
  for (const raw of Array.isArray(rows) ? rows : []) {
    const k = cleanKeyword(raw); if (!k || !k.active) continue;
    const kw = words(k.keyword);
    if (!kw.length) continue;
    let score = k.weight * 2;
    if (k.lang === lang) score += 3;
    if (k.source === 'his') score += 2;                 // what he approved outranks what the system derived
    for (const w of kw) if (own.has(w)) score += 3;      // the piece's own words — a product's category, a post's subject
    out.push({ ...k, score, key: norm(k.keyword) });
  }
  out.sort((a, b) => (b.score - a.score) || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0) || (a.lang < b.lang ? -1 : a.lang > b.lang ? 1 : 0));
  const seen = new Set(); const picked = [];
  for (const k of out) { const id = k.key + '|' + k.lang; if (seen.has(id)) continue; seen.add(id); picked.push(k); if (picked.length >= Math.max(1, max)) break; }
  return picked;
}

/** Does a written piece carry any of its keywords? The audit's `off_base` is this, over the published page's own text. */
export function offBase(copy, keywords) {
  const text = norm(copy); if (!text) return true;
  const list = (Array.isArray(keywords) ? keywords : []).map((k) => norm(k && k.keyword !== undefined ? k.keyword : k)).filter(Boolean);
  if (!list.length) return false;                        // nothing to judge against: not off base, just unknown
  return !list.some((k) => text.includes(k));
}

/**
 * The block a prompt carries. Compact on purpose (a prompt pays for every character): the goals in one line, the keywords that fit
 * this piece with their kind, and three trends. `en` switches the labels only — the keywords themselves stay as they are.
 */
export function baseBlock(input, o = {}) {
  const x = input && typeof input === 'object' ? input : {};
  const en = !!o.en;
  const goals = (Array.isArray(x.goals) ? x.goals : []).map((g) => str(g).replace(/[<>]/g, ' ').trim()).filter(Boolean).slice(0, 6);
  const picked = Array.isArray(x.keywords) ? x.keywords.slice(0, BASE_MAX) : pickKeywords(x.rows, x.piece, BASE_MAX);
  const trends = (Array.isArray(x.trends) ? x.trends : []).map((t) => str(t && t.title !== undefined ? t.title : t).replace(/[<>]/g, ' ').trim()).filter(Boolean).slice(0, 3);
  if (!goals.length && !picked.length && !trends.length) return '';
  const out = [];
  if (goals.length) out.push((en ? 'Goals: ' : 'الأهداف: ') + goals.join(' · '));
  if (picked.length) out.push((en ? 'Keywords for this piece: ' : 'كلمات القطعة دي: ') + picked.map((k) => k.keyword + ' (' + k.kind + ')').join(' · '));
  if (trends.length) out.push((en ? 'Trends now: ' : 'التريندات دلوقتي: ') + trends.join(' · '));
  out.push(en ? 'Write from this base only: no keyword outside it, and no claim about a number it does not give.'
    : 'اكتب من الأساس ده بس: مفيش كلمة من برّه، ومفيش رقم مش موجود فيه.');
  return out.join('\n').slice(0, 1200);
}
