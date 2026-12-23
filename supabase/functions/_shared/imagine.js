// «تخيّل مع ابتكر» — the pure rules of the public page's door (docs/superpowers/plans/2026-12-23-imagine.md, phase 1). No I/O here:
// the Edge Function `imagine` reads the rows and calls these. Everything the public page receives passes through publicItem / publicLook —
// the product's public fields only (name, price, picture, link, in stock; from part two the store's public name, as the site shows it):
// never a commission, a cost, a phone or a vendor id.

const KEY = /^[a-z0-9_-]{1,30}$/;
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const listOf = (cfg, k) => (isObj(cfg) && Array.isArray(cfg[k]) ? cfg[k] : []);
const known = (cfg, k, v) => typeof v === 'string' && KEY.test(v) && listOf(cfg, k).some((o) => isObj(o) && o.v === v);

// the customer's answers, kept to the lists in force (anything else is dropped, not an error)
export function cleanQuery(body, cfg) {
  const b = isObj(body) ? body : {};
  const many = (k, v) => [...new Set((Array.isArray(v) ? v : []).filter((x) => known(cfg, k, x)))].slice(0, 10);
  return {
    room: known(cfg, 'rooms', b.room) ? b.room : null,
    styles: many('styles', b.styles),
    colors: many('colors', b.colors),
    budget: known(cfg, 'budgets', b.budget) ? b.budget : null,
  };
}

export function budgetOf(cfg, v) {
  const o = listOf(cfg, 'budgets').find((x) => isObj(x) && x.v === v);
  if (!o) return null;
  const min = Number(o.min) || 0;
  const max = o.max === null || o.max === undefined || o.max === '' ? null : Number(o.max);
  return { min, max: Number.isFinite(max) ? max : null };
}

// how well a look fits the answers, 0–100 (only what the customer answered counts): styles 50 · colours 25 · budget 25
// (inside the range = all of it, up to 15% over = half); the room is a filter, not a score
export function scoreLook(look, total, q, cfg) {
  let got = 0, out = 0;
  const reasons = [];
  const inter = (a, b) => (Array.isArray(a) ? a : []).filter((x) => (Array.isArray(b) ? b : []).includes(x));
  if (q.styles.length) { out += 50; const k = inter(q.styles, look.styles); if (k.length) { got += 50 * Math.min(1, k.length / Math.min(2, q.styles.length)); reasons.push('style'); } }
  if (q.colors.length) { out += 25; if (inter(q.colors, look.colors).length) { got += 25; reasons.push('color'); } }
  const b = q.budget ? budgetOf(cfg, q.budget) : null;
  let inBudget = null;
  if (b) {
    out += 25;
    const over = b.max !== null && total > b.max;
    inBudget = total >= b.min && !over;
    if (inBudget) { got += 25; reasons.push('budget'); } else if (over && total <= b.max * 1.15) got += 12.5;
  }
  return { pct: out ? Math.round((got / out) * 100) : 100, reasons, inBudget };
}

const https = (u) => { try { const x = new URL(String(u ?? '')); return x.protocol === 'https:' && !x.username && !x.password ? x.toString() : null; } catch { return null; } };
const text = (s, n) => String(s ?? '').replace(/[<>]/g, '').trim().slice(0, n);

// one piece for the public page: the product row (the mirror) + its Arabic name + the look's dot. null = not on sale (the piece leaves the look)
export function publicItem(p, arName, dot) {
  if (!isObj(p) || p.status !== 'publish' || p.trashed_at) return null;
  const url = https(p.permalink);
  if (!url) return null;
  const price = Number(p.price);
  const d = isObj(dot) && Number.isFinite(Number(dot.x)) && Number.isFinite(Number(dot.y)) ? { x: Number(dot.x), y: Number(dot.y) } : null;
  return {
    id: Number(p.id),
    name: text(arName || p.name, 120),
    name_en: text(p.name, 120),
    price: Number.isFinite(price) && price > 0 ? price : null,
    image: https(p.image_url),
    url,
    in_stock: p.stock_status !== 'outofstock',
    x: d ? d.x : null,
    y: d ? d.y : null,
  };
}

// one look for the public page; null when none of its pieces is on sale any more
export function publicLook(look, items, image, score) {
  const list = (Array.isArray(items) ? items : []).filter(Boolean);
  if (!list.length || !image) return null;
  const total = list.reduce((s, it) => s + (it.price || 0), 0);
  return {
    id: String(look.id),
    title: text(look.title, 80),
    title_en: text(look.title_en, 80),
    descr: text(look.descr, 600),
    room: look.room,
    styles: Array.isArray(look.styles) ? look.styles : [],
    colors: Array.isArray(look.colors) ? look.colors : [],
    image,
    items: list,
    total,
    pct: score ? score.pct : 100,
    reasons: score ? score.reasons : [],
    in_budget: score ? score.inBudget : null,
  };
}

// the order on the page: the best fit first, then the team's own order
export function rankLooks(looks) {
  return looks.map((l, i) => ({ l, i })).sort((a, b) => (b.l.pct - a.l.pct) || (a.i - b.i)).map((x) => x.l);
}

const KINDS = ['open', 'room', 'style', 'color', 'light', 'budget', 'look', 'product', 'cart', 'wa', 'share', 'save', 'swap', 'checkout', 'notify', 'studio'];
const LIST_OF = { room: 'rooms', style: 'styles', color: 'colors', light: 'lights', budget: 'budgets' };
const LOOK_ACTS = ['cart', 'wa', 'share', 'save', 'checkout']; // the shopper's actions on a look (0292): the look's id, or none
// a count from the page: the kind, and a key that names something in the system (a list value, a published look, a product id) — never free text
export function trackInput(body, cfg) {
  const b = isObj(body) ? body : {};
  const kind = String(b.kind ?? '');
  if (!KINDS.includes(kind)) return null;
  if (kind === 'open' || kind === 'notify' || kind === 'studio') return { kind, key: '' };
  if (LOOK_ACTS.includes(kind)) {
    if (b.key === undefined || b.key === null || b.key === '') return { kind, key: '' };
    return typeof b.key === 'string' && /^[0-9a-f-]{36}$/.test(b.key) ? { kind, key: b.key.replace(/-/g, '').slice(0, 32) } : null;
  }
  if (LIST_OF[kind]) return known(cfg, LIST_OF[kind], b.key) ? { kind, key: b.key } : null;
  if (kind === 'look') return typeof b.key === 'string' && /^[0-9a-f-]{36}$/.test(b.key) ? { kind, key: b.key.replace(/-/g, '').slice(0, 32) } : null;
  return /^[0-9]{1,12}$/.test(String(b.key ?? '')) ? { kind, key: String(b.key) } : null;
}

// the request limit's tag: SHA-256 of the caller + the server's salt + Cairo's day (the raw address is never stored)
export async function rateTag(ip, salt, day) {
  const bytes = new TextEncoder().encode(String(ip || 'unknown') + '|' + String(salt || '') + '|' + String(day || ''));
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return [...h].map((x) => x.toString(16).padStart(2, '0')).join('');
}

// ---------------------------------------------------------------- part two (0292 — the prototype's shape; decisions 13–20)
// The catalogue the public page reads in one call: the published looks in the prototype's shape and every product they name (+ the
// in-stock alternatives of the same category and the rooms' pictures) in the prototype's product shape. Still the public fields only —
// the maker is the store's name as the site itself shows it on the product page (decision 20); never a phone, a cost or a commission.

// «60*50*50 cm» / «40×180» / «120 x 60 x 75 سم» → { w, d, h } in cm (the prototype's: width × depth × height; two numbers = width × height)
export function dimsOf(sizes) {
  for (const s of Array.isArray(sizes) ? sizes : [sizes]) {
    const nums = String(s ?? '').replace(/[٠-٩]/g, (c) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(c))).match(/\d+(?:\.\d+)?/g);
    if (!nums || nums.length < 2) continue;
    const n = nums.slice(0, 3).map(Number);
    if (n.some((x) => !(x > 0 && x < 2000))) continue;
    return n.length === 3 ? { w: n[0], d: n[1], h: n[2] } : { w: n[0], d: null, h: n[1] };
  }
  return null;
}

// the category's root (the tree's top: furniture / lighting / …) — the prototype's «group»
export function rootOf(catId, cats) {
  let id = Number(catId); const seen = new Set();
  while (cats.has(id) && !seen.has(id)) { seen.add(id); const p = Number(cats.get(id)?.parent_id) || 0; if (!p || !cats.has(p)) return id; id = p; }
  return cats.has(id) ? id : null;
}

// the site's home roots → the prototype's group keys (the look page groups its pieces by these and names them); other roots by their id
export const ROOT_GROUP = { 241: 'furniture', 42: 'lighting', 3672: 'textiles', 1624: 'decor' };
const lower = (a) => (Array.isArray(a) ? a : []).map((x) => text(x, 40).toLowerCase()).filter(Boolean);
// the site's style names → the prototype's keys (the studio and the quiz score on these); a natural material = «natural» too
const STYLE_KEY = [[/boh/i, 'boho'], [/minimal/i, 'minimal'], [/modern/i, 'modern'], [/rustic|rural/i, 'rustic'], [/vintage|classic/i, 'classic'],
  [/heritage|egypt|pharao|فرعون|تراث/i, 'heritage'], [/natural|bamboo/i, 'natural']];
export function stylesOf(raw, mat, name) {
  const out = new Set();
  for (const v of Array.isArray(raw) ? raw : []) for (const part of String(v).split(/[,،]/)) for (const [re, k] of STYLE_KEY) if (re.test(part)) out.add(k);
  if (/pharao|tut|فرعون/i.test(String(name ?? ''))) out.add('heritage');
  if (['rattan', 'wood', 'fiber'].includes(mat)) out.add('natural');
  return [...out].sort();
}
// the material's family: rattan · fiber · wood · metal, or «mixed» when the site names more than one
const MAT_KEY = [[/rattan|pampo|bamboo|wicker|خوص|بامبو/i, 'rattan'], [/fib(er|re)|macram|cotton|jute|rope|cord|yarn|linen|polyester/i, 'fiber'],
  [/wood|oak|sleeper|mdf|veneer|خشب/i, 'wood'], [/metal|steel|iron|brass|معدن/i, 'metal']];
export function matOf(raw) {
  const hit = new Set();
  for (const v of Array.isArray(raw) ? raw : []) for (const [re, k] of MAT_KEY) if (re.test(String(v))) hit.add(k);
  return hit.size === 0 ? '' : hit.size === 1 ? [...hit][0] : 'mixed';
}
export function protoProduct(p, arName, maker, cats) {
  if (!isObj(p) || p.status !== 'publish' || p.trashed_at) return null;
  const url = https(p.permalink);
  if (!url) return null;
  const price = Number(p.price); const regular = Number(p.regular_price);
  const a = isObj(p.attrs) ? p.attrs : {};
  const catIds = (Array.isArray(p.category_ids) ? p.category_ids : []).map(Number).filter(Number.isInteger);
  const cat = catIds.find((c) => cats.has(c)) ?? catIds[0] ?? null;
  const root = cat !== null && cats ? rootOf(cat, cats) : null;
  return {
    id: Number(p.id),
    ar: text(arName || p.name, 120),
    en: text(p.name, 120),
    price: Number.isFinite(price) && price > 0 ? price : 0,
    regular: Number.isFinite(regular) && regular > price ? regular : null,
    url,
    maker: text(maker, 60),
    cat,
    group: root === null ? null : (ROOT_GROUP[root] || String(root)),
    sec: root === null ? null : (ROOT_GROUP[root] || String(root)),
    size: text((Array.isArray(a.size) ? a.size : [])[0], 40),
    dims: dimsOf(a.size),
    styles: stylesOf(a.style, matOf(a.material), p.name),
    colors: lower(a.colors),
    mat: matOf(a.material),
    img: https(p.image_url),
    oos: p.stock_status === 'outofstock',
  };
}

// a look in the prototype's shape; the dots as hotspots { id: [x, y] } (the prototype's); oos = the first sold-out piece and alt = an in-stock
// alternative of the same category for it (the page shows / swaps it — «لو قطعة خلصت»); null when none of its pieces is on sale or it has no picture
export function protoLook(look, products, image) {
  if (!isObj(look) || !image) return null;
  const items = (Array.isArray(look.items) ? look.items : []).filter((it) => products.has(Number(it?.id)))
    .map((it) => ({ id: Number(it.id), qty: Math.min(9, Math.max(1, Number(it.qty) || 1)) }));
  if (!items.length) return null;
  const hotspots = {};
  for (const it of look.items || []) if (products.has(Number(it?.id)) && Number.isFinite(Number(it.x)) && Number.isFinite(Number(it.y)) && it.x !== null && it.y !== null) hotspots[Number(it.id)] = [Number(it.x), Number(it.y)];
  const hero = items.some((it) => it.id === Number(look.hero)) ? Number(look.hero) : items[0].id;
  const oosId = items.find((it) => products.get(it.id)?.oos)?.id ?? null;
  let alt = null;
  if (oosId !== null) {
    const cat = products.get(oosId)?.cat; const inLook = new Set(items.map((it) => it.id));
    for (const [id, p] of products) if (!inLook.has(id) && !p.oos && p.cat !== null && p.cat === cat) { alt = id; break; }
  }
  return {
    id: String(look.id), kind: 'room', room: look.room, light: look.light || null, size: ['S', 'M', 'L'].includes(look.size) ? look.size : 'M',
    styles: Array.isArray(look.styles) ? look.styles : [], colors: Array.isArray(look.colors) ? look.colors : [],
    title: { ar: text(look.title, 80), en: text(look.title_en, 80) },
    desc: { ar: text(look.descr, 600), en: text(look.descr_en, 600) },
    items, hero, image, hotspots, oos: oosId, alt, status: 'pub',
  };
}

// ---------------------------------------------------------------- the whole-look coupons on the site (part two — decision 16, phase 9)
// One coupon a published look (Safwat 23 Dec: «كوبون لكل لوك»): its code from the look's id (lower case — WooCommerce keeps codes in lower
// case), the discount on the look's pieces only, and a minimum spend of the whole look's value — so the code seen in the checkout link
// does little on its own. The site's coupons with the prefix and no published look behind them are put to draft (never deleted).
export const COUPON_PREFIX = 'takhayal-';
export const couponCode = (lookId) => (/^[0-9a-f-]{36}$/.test(String(lookId)) ? COUPON_PREFIX + String(lookId).replace(/-/g, '').slice(-8) : null);
/** The whole-look discount's four tiers (decision 16 — صفوت): by the room's area and its number of pieces. Each { to: up to m²
 *  (the last null), pieces: from how many pieces, pct }. A look takes the tier of its pieces (the quantities counted); fewer than the
 *  first tier's pieces = no discount, and a single piece is always the site's price. */
export const TIERS0 = [{ to: 12, pieces: 2, pct: 5 }, { to: 20, pieces: 6, pct: 7 }, { to: 30, pieces: 9, pct: 10 }, { to: null, pieces: 12, pct: 12 }];
export function tiersOf(tiers) {
  if (!Array.isArray(tiers) || tiers.length !== 4) return null;
  const out = []; let prevTo = 0, prevN = 1;
  for (let i = 0; i < 4; i++) {
    const t = tiers[i] || {}, pct = Number(t.pct), n = Number(t.pieces), to = t.to === null || t.to === undefined ? null : Number(t.to);
    if (!(pct >= 0 && pct <= 50) || !Number.isInteger(n) || n < 2 || n > 40 || n <= prevN) return null;
    if (i < 3 ? !(to > prevTo && to <= 500) : to !== null) return null;
    out.push({ to, pieces: n, pct }); prevN = n; if (to !== null) prevTo = to;
  }
  return out;
}
export const piecesOf = (look) => (Array.isArray(look && look.items) ? look.items : []).reduce((s, it) => s + Math.min(9, Math.max(1, Number(it && it.qty) || 1)), 0);
/** the tier a look sits in (index 0–3), or -1 under the first; tiers invalid = the one old discount for every look of 2+ pieces */
export function tierOf(look, tiers) {
  const T = tiersOf(tiers); if (!T) return -1;
  const n = piecesOf(look); let at = -1;
  T.forEach((t, i) => { if (n >= t.pieces) at = i; });
  return at;
}
export function lookPct(look, discount, tiers) {
  const T = tiersOf(tiers);
  if (!T) { const d = Number(discount); return piecesOf(look) >= 2 && d >= 0 && d <= 50 ? d : 0; }
  const i = tierOf(look, T); return i < 0 ? 0 : T[i].pct;
}

/** «صمّم أوضتك» (decision 16 — صفوت «الأوضة بتاخد خصم برضو بنفس الطريقة»): the room's tier by the area the customer gave AND its pieces —
 *  the lower of the two, so a big area with two pieces takes the two pieces' tier. */
export function areaTier(area, tiers) {
  const T = tiersOf(tiers); const a = Number(area); if (!T || !(a > 0)) return -1;
  for (let i = 0; i < 4; i++) if (T[i].to === null || a <= T[i].to) return i;
  return 3;
}
export function roomPct(area, look, discount, tiers) {
  const T = tiersOf(tiers);
  if (!T) return lookPct(look, discount, tiers);
  const one = { items: (Array.isArray(look && look.items) ? look.items : []).map((it) => ({ id: it && it.id, qty: 1 })) }; // distinct pieces: cheap copies never raise the tier
  const i = Math.min(areaTier(area, T), tierOf(one, T)); return i < 0 ? 0 : T[i].pct;
}

/** looks: the published rows ({ id, title, items: [{ id, qty }] }); prices: Map id → price; discount: % (0–50). */
export function couponPlan(looks, prices, discount, tiers) {
  const out = [];
  for (const L of looks || []) {
    const code = couponCode(L && L.id); if (!code) continue;
    const items = (Array.isArray(L.items) ? L.items : []).map((it) => ({ id: Number(it && it.id), qty: Math.min(9, Math.max(1, Number(it && it.qty) || 1)) })).filter((it) => Number.isInteger(it.id) && it.id > 0 && prices.has(it.id));
    if (items.length < 2) continue; // a «look» of one piece has no whole-look discount
    const pct = lookPct({ items }, discount, tiers); // the tier of the pieces the coupon covers (the sellable ones)
    if (!(pct > 0 && pct <= 50)) continue; // a tier at 0 % = no coupon
    const total = items.reduce((s, it) => s + Number(prices.get(it.id)) * it.qty, 0);
    if (!(total > 0)) continue;
    out.push({ code, look: L.id, product_ids: [...new Set(items.map((it) => it.id))], amount: String(pct), minimum_amount: String(Math.floor(total)), limit_items: items.reduce((n, it) => n + it.qty, 0),
      description: ('تخيّل — ' + String(L.title || '')).replace(/[<>]/g, '').slice(0, 120) });
  }
  return out;
}

/** a single piece bought alone (decision 16 — صفوت «خصم ثابت أو مفيش بناء على تحديدي»): one coupon `takhayal-1` on the pieces of the
 *  published looks, one item, the fixed % — none when 0. */
export const SINGLE_CODE = 'takhayal-1';
export function singlePlan(looks, prices, single) {
  const pct = Number(single); if (!(pct > 0 && pct <= 50)) return null;
  const ids = [...new Set((looks || []).flatMap((L) => (Array.isArray(L && L.items) ? L.items : []).map((it) => Number(it && it.id))).filter((id) => prices.has(id)))];
  if (!ids.length) return null;
  return { code: SINGLE_CODE, product_ids: ids.slice(0, 2000), amount: String(pct), limit_items: 1, minimum_amount: '0', description: 'تخيّل — قطعة لوحدها' };
}
