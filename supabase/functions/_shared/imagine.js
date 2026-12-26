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

// studio = «ابني أوضتك» opened · try = «جرّب القطعة في أوضتك» opened (its key: the product's page it was opened on, if any) · made = a picture came
// out · cart_room / cart_piece = what each popup put in the cart (decision 31)
const KINDS = ['open', 'room', 'style', 'color', 'light', 'budget', 'look', 'product', 'cart', 'wa', 'share', 'save', 'swap', 'checkout', 'notify', 'studio', 'try', 'made', 'cart_room', 'cart_piece'];
const PLAIN = ['open', 'notify', 'studio', 'made', 'cart_room', 'cart_piece']; // counted alone: nothing sent with them is kept
const LIST_OF = { room: 'rooms', style: 'styles', color: 'colors', light: 'lights', budget: 'budgets' };
const LOOK_ACTS = ['cart', 'wa', 'share', 'save', 'checkout']; // the shopper's actions on a look (0294): the look's id, or none
// a count from the page: the kind, and a key that names something in the system (a list value, a published look, a product id) — never free text
export function trackInput(body, cfg) {
  const b = isObj(body) ? body : {};
  const kind = String(b.kind ?? '');
  if (!KINDS.includes(kind)) return null;
  if (PLAIN.includes(kind) || (kind === 'try' && (b.key === undefined || b.key === null || b.key === ''))) return { kind, key: '' };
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

// ---------------------------------------------------------------- part two (0294 — the prototype's shape; decisions 13–20)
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
// where a piece stands: its categories under the home roots, the ones with a deeper one of its own under them left out, the deepest first.
// (The store files more than half of its products under «Best Seller» first — a copy of the same tree that says nothing about what a piece
// is: taken as the category, a TV unit was offered a lantern in its place and the studio never saw the piece.) A piece outside the home
// roots — kitchenware, kids — keeps its own deepest ones.
export const HOME_ROOTS = [241, 42, 3672, 1624]; // on the site: furniture · lighting · textiles · decor (the prototype's data.roots)
export function catsOf(ids, cats, roots = HOME_ROOTS) {
  const path = (id) => { const out = []; for (let c = id; cats.has(c) && !out.includes(c); c = Number(cats.get(c).parent_id) || 0) out.push(c); return out; };
  const all = [...new Set((Array.isArray(ids) ? ids : []).map(Number))].map(path).filter((p) => p.length);
  const home = all.filter((p) => roots.includes(p[p.length - 1])); const use = home.length ? home : all;
  const above = new Set(use.flatMap((p) => p.slice(1)));
  return use.filter((p) => !above.has(p[0])).sort((a, b) => b.length - a.length).map((p) => p[0]);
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
// the store keeps a product twice, once in each language: the Arabic copy of a product that has an English one is the same piece (its name and
// its page go on the English row), so it never stands on the shelf by itself; a product the store has in Arabic only does
export const isTwin = (p) => isObj(p) && p.lang === 'ar' && Number(p.translation_ids?.en) > 0;
// the Arabic copy of a product — what an Arabic visitor is sold. `row` = that copy as this system keeps it (one it does not keep is on sale
// there: 160 of 160 asked, 24 Dec). off = the Arabic store does not sell it (156 copies are not published): its cart takes the piece and
// drops it on the next page, and a link to it is a 404. price = the Arabic store asks more for it (16 products; a lower one is not said here:
// the cart is never dearer than the page, and the copies this system holds an old price of are all lower). wrong = the store has joined it to
// another product's Arabic page altogether (26 lamps: a tray, a bandana — made long before, with another picture) and puts that product in
// an Arabic visitor's cart: the piece stays off the page until the store's own translation is put right.
export function arabicOf(p, row) {
  const other = Number(p.translation_ids?.ar), none = { name: '', id: null, wrong: false, off: false, price: null, regular: null };
  if (!isObj(row)) return { ...none, id: Number.isInteger(other) && other > 0 && other !== Number(p.id) ? other : null };
  const id = Number(row.id), on = row.status === 'publish', wrong = id < Number(p.id) && !!row.image_url && !!p.image_url && row.image_url !== p.image_url;
  if (wrong) return { ...none, wrong };
  const price = Number(row.price), regular = Number(row.regular_price), more = on && price > Number(p.price);
  return { name: String(row.name ?? ''), id: on && Number.isInteger(id) ? id : null, wrong, off: !on || row.stock_status === 'outofstock',
    price: more ? price : null, regular: more && regular > price ? regular : null };
}
// ar = what arabicOf says (or the Arabic name alone)
export function protoProduct(p, ar, maker, cats, roots) {
  const other = isObj(ar) ? ar : { name: ar, id: null };
  if (!isObj(p) || p.status !== 'publish' || p.trashed_at || other.wrong) return null;
  const url = https(p.permalink);
  if (!url) return null;
  const price = Number(p.price); const regular = Number(p.regular_price);
  const a = isObj(p.attrs) ? p.attrs : {};
  const catIds = (Array.isArray(p.category_ids) ? p.category_ids : []).map(Number).filter(Number.isInteger);
  const own = cats ? catsOf(catIds, cats, roots) : [];
  const cat = own[0] ?? catIds[0] ?? null;
  const root = cat !== null && cats ? rootOf(cat, cats) : null;
  return {
    id: Number(p.id),
    ar: text(other.name || p.name, 120),
    en: text(p.name, 120),
    price: Number.isFinite(price) && price > 0 ? price : 0,
    regular: Number.isFinite(regular) && regular > price ? regular : null,
    url,
    maker: text(maker, 60),
    cat,
    ...(own.length > 1 ? { cats: own } : {}), // in more than one place of the tree (side tables, and living room)
    group: root === null ? null : (ROOT_GROUP[root] || String(root)),
    sec: root === null ? null : (ROOT_GROUP[root] || String(root)),
    size: text((Array.isArray(a.size) ? a.size : [])[0], 40),
    dims: dimsOf(a.size),
    styles: stylesOf(a.style, matOf(a.material), p.name),
    colors: lower(a.colors),
    mat: matOf(a.material),
    img: https(p.image_url),
    oos: p.stock_status === 'outofstock',
    arId: other.id, // the same product on the Arabic store (its page's link, its colours' list)
    ...(other.off ? { arOff: true } : {}), ...(other.price ? { arPrice: other.price, arRegular: other.regular } : {}), // byLang in app.js
    opts: p.type === 'variable', // sold in colours / sizes: the page asks which one before it goes in the cart (decision 26)
  };
}

// The team keeps two light copies of every picture (decision 24 — IBImagineData.keepLight): …-l.<ext> for the look's own page and the
// hero, …-s.<ext> for the cards and the rooms. A picture from before that has its one file only.
export const smallOf = (path) => (typeof path === 'string' && /-l\.(webp|jpg)$/.test(path) ? path.replace(/-l\.(webp|jpg)$/, '-s.$1') : null);
/** The bucket's files the home page's settings name (decision 28): the hero, the rooms, the banners — a design's picture (look:<id>) is
 *  the catalogue's. */
export function homePics(home) {
  if (!isObj(home)) return [];
  const all = [isObj(home.hero) ? home.hero.img : null, ...(isObj(home.rooms) && Array.isArray(home.rooms.items) ? home.rooms.items.map((x) => x && x.img) : []),
    ...(Array.isArray(home.banners) ? home.banners.map((x) => x && x.img) : [])];
  return [...new Set(all.filter((x) => typeof x === 'string' && /^(looks|home)\/[A-Za-z0-9_-]{1,100}\.(webp|jpg|png)$/.test(x)))].slice(0, 40);
}

// a look in the prototype's shape; the dots as hotspots { id: [x, y] } (the prototype's); oos = the first sold-out piece and alt = an in-stock
// alternative of the same category for it (the page shows / swaps it — «لو قطعة خلصت»); null when none of its pieces is on sale or it has no picture
export function protoLook(look, products, image, thumb) {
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
    items, hero, image, thumb: thumb || image, hotspots, oos: oosId, alt, status: 'pub',
  };
}

// ---------------------------------------------------------------- the two buttons on the store's product pages (decision 34)
// «ابني أوضتك» and «جرّبه في أوضتك» under a product's «أضف للسلة»: how they look, where they stand, and which products carry them — the
// team's (settings «imagine».buttons), what it left alone = BUTTONS0. The page's copy of this block = app/js/pages/imagine/buttons.js
// (tests/tools/imagine-buttons.test.mjs compares the two).
export const BUTTONS0 = {
  on: false, place: 'after', layout: 'row', shape: 'soft', size: 'm',
  room: { text: { ar: 'ابني أوضتك حواليها', en: 'Build a room around it' }, look: 'line', icon: true },
  piece: { text: { ar: 'جرّبها في أوضتك', en: 'See it in your room' }, look: 'green', icon: true },
  note: { ar: '', en: '' }, all: 'none', cats: {}, products: {},
};
const BTN = { place: ['after', 'before', 'price', 'gallery'], layout: ['stack', 'row'], shape: ['soft', 'round', 'square'], size: ['m', 'l'], look: ['gold', 'green', 'dark', 'line', 'soft'], kind: ['both', 'room', 'piece', 'none'] };
export function buttonsOf(saved) {
  const s = isObj(saved) ? saved : {}, one = (k, v, d) => (BTN[k].includes(v) ? v : d);
  const words = (t, d) => { const x = isObj(t) ? t : {}; return { ar: text(x.ar, 100) || d.ar, en: text(x.en, 100) || d.en }; };
  const btn = (k) => { const b = isObj(s[k]) ? s[k] : {}, d = BUTTONS0[k]; return { text: words(b.text, d.text), look: one('look', b.look, d.look), icon: typeof b.icon === 'boolean' ? b.icon : d.icon }; };
  const map = (m) => Object.fromEntries(Object.entries(isObj(m) ? m : {}).filter(([id, v]) => /^[0-9]{1,12}$/.test(id) && BTN.kind.includes(v)));
  return { on: s.on === true, place: one('place', s.place, BUTTONS0.place), layout: one('layout', s.layout, BUTTONS0.layout), shape: one('shape', s.shape, BUTTONS0.shape), size: one('size', s.size, BUTTONS0.size),
    room: btn('room'), piece: btn('piece'), note: words(s.note, BUTTONS0.note), all: one('kind', s.all, BUTTONS0.all), cats: map(s.cats), products: map(s.products) };
}
/** Which buttons a product carries: what was said about the product itself, else about the places it stands in — each place's own word or
 *  the nearest one above it (a word said beats a place nobody spoke about; two places = both their buttons) — else the word for every
 *  piece of the home (`all`). A product outside the home's categories carries what was said about itself only. */
export function buttonFor(b, id, catIds, cats, roots = HOME_ROOTS) {
  const own = b.products[String(id)]; if (own) return own;
  const at = catsOf(catIds, cats, roots).filter((c) => roots.includes(rootOf(c, cats))); if (!at.length) return 'none';
  const said = [];
  for (const c of at) { const seen = new Set(); for (let x = c; cats.has(x) && !seen.has(x); x = Number(cats.get(x)?.parent_id) || 0) { seen.add(x); const v = b.cats[String(x)]; if (v) { said.push(v); break; } } }
  const all = said.length ? said : [b.all], room = all.some((v) => v === 'both' || v === 'room'), piece = all.some((v) => v === 'both' || v === 'piece');
  return room && piece ? 'both' : room ? 'room' : piece ? 'piece' : 'none';
}
/** Product numbers in as few letters as they take: sorted, each as its distance from the one before it, base 36 («3o7.1.4»). */
export function packIds(ids) {
  let at = 0; const out = [];
  for (const n of [...new Set(ids.map(Number))].filter((x) => Number.isInteger(x) && x > 0).sort((a, b) => a - b)) { out.push((n - at).toString(36)); at = n; }
  return out.join('.');
}
/** The store's answer: the look, and the numbers — in both languages — that carry both buttons, the room's alone, the piece's alone.
 *  rows = the products on sale; open = shoppers' pictures can be made now (closed: no «جرّبه» anywhere). */
export function buttonList(saved, rows, cats, open, roots = HOME_ROOTS) {
  const b = buttonsOf(saved); if (!b.on) return { on: false };
  const got = { both: [], room: [], piece: [] }, ar = new Map(rows.map((p) => [Number(p.id), p]));
  for (const p of rows) {
    if (!isObj(p) || isTwin(p) || p.status !== 'publish' || p.trashed_at || p.stock_status === 'outofstock') continue;
    let k = buttonFor(b, p.id, p.category_ids, cats, roots); if (!open) k = k === 'both' ? 'room' : k === 'piece' ? 'none' : k; if (k === 'none') continue;
    const twin = ar.get(Number(p.translation_ids?.ar)), other = arabicOf(p, twin); if (other.wrong) continue;
    got[k].push(Number(p.id)); if (other.id && !other.off) got[k].push(other.id);
  }
  const { place, layout, shape, size, room, piece, note } = b;
  return { on: true, look: { place, layout, shape, size, room, piece, note }, both: packIds(got.both), room: packIds(got.room), piece: packIds(got.piece) };
}

// ---------------------------------------------------------------- the discount coupons on the site (part two — decision 16, phase 9)
// The site's coupons of ours (the prefix, then the value — isOurCoupon) with no tier behind them are put to draft (never deleted); a
// coupon of the site's own with a name that only starts the same («imagine-winter») is never touched. The prefix is «imagine-»
// (decision 22 — صفوت 23 ديسمبر «خلي الكوبون imagine بدل takhayal»); the name woo-sync saves = imagine_sell_coupon_set (0297).
export const COUPON_PREFIX = 'imagine-';
export const isOurCoupon = (code) => typeof code === 'string' && new RegExp('^' + COUPON_PREFIX + '[0-9]+$').test(code.toLowerCase());
/** The discount = fixed values on the cart (decision 16 — صفوت «رقم ٣»): each tier { min: the cart's value from (ج.م), pct } is one
 *  site coupon `imagine-<min>` (percent, the whole cart, minimum = min). The customer sees them on entry and the checkout link takes the
 *  highest one the cart reaches. Up to 5, both growing tier after tier. A fixed code can spread beyond «تخيّل» — صفوت knows. */
export const TIERS0 = [{ min: 10000, pct: 5 }, { min: 20000, pct: 8 }, { min: 40000, pct: 12 }];
export function tiersOf(tiers) {
  if (!Array.isArray(tiers) || tiers.length < 1 || tiers.length > 5) return null;
  const out = []; let pm = 0, pp = 0;
  for (const t of tiers) {
    const min = Number(t && t.min), pct = Number(t && t.pct);
    if (!Number.isInteger(min) || min < 100 || min > 10000000 || min <= pm || !(pct > 0 && pct <= 50) || pct <= pp) return null;
    out.push({ min, pct }); pm = min; pp = pct;
  }
  return out;
}
/** the tier a cart of this value reaches (-1 = none) */
export function cartTier(total, tiers) {
  const T = tiersOf(tiers); const v = Number(total); if (!T || !(v > 0)) return -1;
  let at = -1; T.forEach((t, i) => { if (v >= t.min) at = i; }); return at;
}
export const tierCode = (t) => COUPON_PREFIX + Number(t.min);
/** the site's coupons for the tiers */
export function couponPlan(tiers) {
  return (tiersOf(tiers) || []).map((t) => ({ code: tierCode(t), amount: String(t.pct), minimum_amount: String(t.min), description: 'تخيّل — خصم ' + t.pct + '٪ من ' + t.min + ' ج.م' }));
}
