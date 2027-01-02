// «تخيّل مع ابتكر» (0291; docs/superpowers/plans/2026-12-23-imagine.md): the Edge Function `imagine` emulated for supabase-mock.mjs
// (not a test file itself). imagineRoute(c) answers POST /functions/v1/imagine the way the real function does — config / looks / track —
// on mock.imagine's own rows, through the same pure rules (_shared/imagine.js: cleanQuery · scoreLook · publicItem · publicLook ·
// rankLooks · trackInput). Every call lands in mock.imagine.calls; the counts in mock.imagine.counts; mock.imagine.busy = 429.
// GET ?buttons=1 = which of the store's product pages carry which button (decision 34 — buttonList, over the same rows).
import '../../supabase/functions/_shared/seller-say.js';
import '../../supabase/functions/_shared/image-tools.js'; // sets globalThis.IBImageTools: how many photos the shoppers' model takes
import { buttonList, cleanQuery, homePics, protoLook, protoProduct, publicItem, publicLook, rankLooks, scoreLook, smallOf, trackInput } from '../../supabase/functions/_shared/imagine.js';
// the settings that open the shoppers' pictures (decision 33): their own tool, and the week's number
export const SHOP_OPEN = { room_week: 5, shop_ai: { tool: 'gemini', model: 'gemini-2.5-flash-image' } };
// … on the free tool (decision 37): its share of the day used up = «cloudflare» in mock.imgTools.low, the one mark the server keeps (ai-images
// sets it, imagine_public and the tools' list read it)
export const SHOP_FREE = { room_week: 5, shop_ai: { tool: 'cloudflare', model: 'flux-2-klein-4b' } };
const dayOver = (cfg, mock) => (cfg.shop_ai || {}).tool === 'cloudflare' && ((mock.imgTools || {}).low || []).includes('cloudflare');
const shopSet = (cfg) => !!(cfg.shop_ai && cfg.shop_ai.tool) && Number(cfg.room_week) > 0;
const roomOpen = (cfg, mock) => shopSet(cfg) && !dayOver(cfg, mock);

// the defaults of 0291 (imagine_defaults) — the page starts on, so the tests see it
export const IMAGINE_DEFAULTS = {
  rooms: [{ v: 'living', ar: 'غرفة معيشة', en: 'Living room' }, { v: 'bedroom', ar: 'غرفة نوم', en: 'Bedroom' }, { v: 'dining', ar: 'سفرة', en: 'Dining' },
    { v: 'outdoor', ar: 'خارجي وجنينة', en: 'Outdoor & garden' }, { v: 'kids', ar: 'أطفال', en: 'Kids' }, { v: 'entry', ar: 'مدخل', en: 'Entryway' }],
  styles: [{ v: 'boho', ar: 'بوهيمي', en: 'Boho' }, { v: 'natural', ar: 'طبيعي / بامبو', en: 'Natural / bamboo' }, { v: 'modern', ar: 'حديث', en: 'Modern' },
    { v: 'minimal', ar: 'بسيط', en: 'Minimal' }, { v: 'rustic', ar: 'ريفي', en: 'Rustic' }, { v: 'heritage', ar: 'مصري تراثي', en: 'Egyptian heritage' }, { v: 'classic', ar: 'كلاسيكي', en: 'Classic' }],
  colors: [{ v: 'light', ar: 'محايدة فاتحة', en: 'Light neutrals', sw: ['#F3EBDD', '#D9CBB3', '#B9A88C'] }, { v: 'warm', ar: 'دافي وترابي', en: 'Warm & earthy', sw: ['#D7A574', '#A86B43', '#6E4A30'] },
    { v: 'calm', ar: 'هادي ومنعش', en: 'Calm & fresh', sw: ['#D3E2DA', '#8FB3A5', '#4F7F72'] }, { v: 'bright', ar: 'زاهي وحيوي', en: 'Bright & lively', sw: ['#F1C24B', '#D9683A', '#2E7FA8'] },
    { v: 'mono', ar: 'أحادي اللون', en: 'Monochrome', sw: ['#EDEDED', '#8E8E8E', '#2B2B2B'] }],
  budgets: [{ v: 'value', ar: 'اقتصادي', en: 'Value', min: 0, max: 40000 }, { v: 'mid', ar: 'متوسط', en: 'Mid', min: 40000, max: 80000 },
    { v: 'premium', ar: 'فاخر', en: 'Premium', min: 80000, max: null }],
  // 0294 (part two)
  lights: [{ v: 'macrame', ar: 'نجفة مكرمية', en: 'Macrame chandelier' }, { v: 'wood', ar: 'إضاءة خشب', en: 'Wooden pendant' }, { v: 'floor', ar: 'أباجورة أرضية', en: 'Floor lamp' },
    { v: 'wall', ar: 'أبليك حائط', en: 'Wall lights' }, { v: 'natural', ar: 'إضاءة طبيعية', en: 'Natural light' }],
  range: { max: 150000, step: 1000 },
  questions: [{ id: 'room', on: true }, { id: 'colors', on: true }, { id: 'styles', on: true }, { id: 'light', on: true }, { id: 'budget', on: true }],
  sell: { discount: 5, tiers: [{ min: 10000, pct: 5 }, { min: 20000, pct: 8 }, { min: 40000, pct: 12 }], coupon: null, whatsapp: '201040353675', oos: 'alt', name: { ar: 'تخيّل مع ابتكر', en: 'Imagine with Ibtekr' },
    disclaimer: { ar: 'هذه الصورة مولّدة بالذكاء الاصطناعي وقد لا تعكس بدقة مقاس المنتج أو لونه أو تفاصيل شغله اليدوي. ارجع لصفحة المنتج للتفاصيل الدقيقة.', en: 'This image is AI-generated.' } },
  room_open: false,
};
// the home categories of the site (the studio's shelf)
const CATS = new Map([[241, { id: 241, name: 'Furniture', parent_id: 0 }], [4482, { id: 4482, name: 'Sofas', parent_id: 241 }], [5015, { id: 5015, name: 'Coffee tables', parent_id: 241 }],
  [5301, { id: 5301, name: 'Beds', parent_id: 241 }], [3672, { id: 3672, name: 'Textiles', parent_id: 0 }], [4041, { id: 4041, name: 'Rugs', parent_id: 3672 }],
  [42, { id: 42, name: 'Lighting', parent_id: 0 }], [4106, { id: 4106, name: 'Chandeliers', parent_id: 42 }], [4112, { id: 4112, name: 'Floor lamps', parent_id: 42 }],
  [1624, { id: 1624, name: 'Decor', parent_id: 0 }]]);

// a room picture with no network: a flat SVG (the real ones are signed links to the private bucket)
const scene = (hue) => 'data:image/svg+xml;utf8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><rect width="400" height="300" fill="hsl(${hue},35%,82%)"/><rect y="200" width="400" height="100" fill="hsl(${hue},30%,70%)"/></svg>`);
// a product picture with no network: a flat SVG tile with its initial
const tile = (id) => 'data:image/svg+xml;utf8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="hsl(${id % 360},30%,78%)"/></svg>`);
const P = (id, name, ar, price, extra = {}) => ({ id, name, price, regular_price: Math.round(price * 1.3), image_url: null, _img: tile(id), permalink: `https://ibtekr.club/product/p-${id}/`,
  status: 'publish', stock_status: 'instock', translation_ids: { ar: id + 1000000 }, _ar: ar, _maker: 'Zana', category_ids: [], attrs: {}, ...extra });

export function imagineState() {
  return {
    on: true, busy: false, calls: [], counts: [],
    seller: { on: false, cfg: {}, info: {} }, // «البائع الذكي» (task 2 of 2026-12-26-smart-seller.md): GET ?seller — the settings and each piece's answer
    products: [
      P(173671, 'Honey Bamboo Sofa', 'كنبة بامبو عسلي', 18500, { category_ids: [4482], attrs: { size: ['200*90*80 cm'], style: ['Bohemian'], material: ['Bamboo'], colors: ['Beige'] } }), P(170494, 'Rattan Coffee Table', 'طاولة قهوة خيزران', 4200, { category_ids: [5015], attrs: { size: ['90*60*45 cm'], style: ['Bohemian'], material: ['Rattan'] } }), P(132414, 'Round Halfa Rug', 'سجادة حلفا دائرية', 2600, { category_ids: [4041], attrs: { size: ['160*160 cm'], material: ['Fiber'] } }),
      P(133025, 'Macrame Chandelier', 'نجفة مكرمية', 3100, { category_ids: [4106], attrs: { size: ['50*50*60 cm'], style: ['Bohemian'], material: ['Cotton macrame cord'] } }), P(173669, 'Linen Sofa', 'كنبة كتان', 21000, { category_ids: [4482], attrs: { size: ['220*90*80 cm'], style: ['Modern'], material: ['Wood'] } }), P(165226, 'Wood Floor Lamp', 'أباجورة خشب', 2900, { stock_status: 'outofstock', category_ids: [4112], attrs: { size: ['40*40*150 cm'], material: ['Wood'] } }),
      P(4112001, 'Rattan Floor Lamp', 'أباجورة خيزران', 3400, { category_ids: [4112], attrs: { size: ['40*40*150 cm'], material: ['Rattan'] } }),
      P(170390, 'Bamboo Bed', 'سرير بامبو', 24000, { category_ids: [5301], attrs: { size: ['200*180*100 cm'], style: ['Bohemian'], material: ['Bamboo'] } }), P(999001, 'Gone Piece', 'قطعة اتشالت', 1000, { status: 'draft' }),
    ],
    looks: [
      { id: '0e0a0000-0000-4000-8000-000000000001', title: 'صالة بوهو دافية', title_en: 'Warm boho living room', descr: 'صالة مريحة حوالين كنبة بامبو بلون العسل وسجادة حلفا دائرية.', room: 'living',
        styles: ['boho', 'natural'], colors: ['warm'], status: 'pub', sort: 0, image: scene(32),
        items: [{ id: 173671, x: 48, y: 62 }, { id: 170494, x: 52, y: 78 }, { id: 132414, x: 30, y: 88 }, { id: 133025, x: 50, y: 14 }] },
      { id: '0e0a0000-0000-4000-8000-000000000002', title: 'صالة مودرن هادية', title_en: 'Calm modern living room', descr: '', room: 'living',
        styles: ['modern', 'minimal'], colors: ['light'], status: 'pub', sort: 1, image: scene(200),
        items: [{ id: 173669, x: 45, y: 60 }, { id: 165226, x: 85, y: 50 }] },
      { id: '0e0a0000-0000-4000-8000-000000000003', title: 'أوضة نوم طبيعية', room: 'bedroom', styles: ['natural'], colors: ['light'], status: 'pub', sort: 2, image: scene(90),
        items: [{ id: 170390, x: 50, y: 60 }] },
      { id: '0e0a0000-0000-4000-8000-000000000004', title: 'مسودة', room: 'living', styles: [], colors: [], status: 'draft', sort: 3, image: scene(0), items: [{ id: 173671 }] },
      { id: '0e0a0000-0000-4000-8000-000000000005', title: 'لوك قطعه اتشالت', room: 'living', styles: [], colors: [], status: 'pub', sort: 4, image: scene(10), items: [{ id: 999001 }] },
    ],
  };
}

export function imagineRoute(c) {
  const { method, path, json, mock } = c; const I = mock.imagine; if (!I) return null;
  if (method === 'GET' && path === '/functions/v1/imagine' && c.url.searchParams.get('buttons') === '1') {
    const cfg = Object.assign({ on: !!I.on }, I.cfg || {}); I.calls.push({ action: 'buttons' }); if (!cfg.on) return json(200, { on: false });
    const twins = I.products.filter((p) => (p.translation_ids || {}).ar).map((p) => ({ id: p.translation_ids.ar, lang: 'ar', translation_ids: { en: p.id, ar: p.translation_ids.ar }, name: p._ar, price: p._arPrice || p.price, status: p._arOff ? 'draft' : 'publish', stock_status: 'instock', category_ids: p.category_ids }));
    return json(200, buttonList(cfg.buttons, [...I.products, ...twins], CATS, roomOpen(cfg, mock)));
  }
  if (method === 'GET' && path === '/functions/v1/imagine' && c.url.searchParams.has('seller')) {
    const id = Number(c.url.searchParams.get('seller')), lang = c.url.searchParams.get('lang') === 'en' ? 'en' : 'ar', S = I.seller || {};
    I.calls.push({ action: 'seller', id, lang }); if (!S.on) return json(200, { on: false });
    const one = (S.info || {})[id] || { line: lang === 'en' ? 'This piece is 200 by 90 by 80 cm. You can check it before you accept delivery.' : 'القطعة دي مقاسها ٢٠٠ في ٩٠ في ٨٠ سم. وتقدر تعاينها قبل ما تستلمها.', ready: false, eta: { ar: 'من 13 لـ 18 يوم عمل', en: '13 to 18 working days' } };
    return json(200, { on: true, say: globalThis.IBSellerSay.clean({ ...(S.cfg || {}), on: true }), ...one });
  }
  if (!(method === 'POST' && path === '/functions/v1/imagine')) return null;
  const b = c.body() || {}; const action = String(b.action || '');
  const rec = { action }; I.calls.push(rec);
  if (!['config', 'looks', 'catalog', 'shelf', 'items', 'track'].includes(action)) return json(400, { error: 'unknown_action' });
  if (I.busy) return json(429, { error: 'busy' });
  const cfg = Object.assign({ on: !!I.on }, IMAGINE_DEFAULTS, I.cfg || {});
  const link = (p) => (p ? c.url.origin + '/storage/v1/object/sign/imagine/' + p + '?token=pub' : null);
  if (action === 'config') { // decision 28: the home page's words and the links of its own pictures; the team's own keys never leave
    const o = Object.assign({ fashion: 'soon' }, cfg, { room_open: roomOpen(cfg, mock), ...(shopSet(cfg) && dayOver(cfg, mock) ? { room_why: 'today' } : {}), photo_shape: (cfg.shop_ai || {}).tool === 'openai' ? '3:2' : '4:3', pics: {} }); for (const k of ['room_week', 'shop_ai', 'shop_each', 'buttons', 'seeded']) delete o[k];
    for (const p of homePics(o.home)) o.pics[p] = { l: link(p), s: link(smallOf(p) || p) };
    return json(200, cfg.on ? o : { on: false });
  }
  if (!cfg.on && !['shelf', 'items'].includes(action)) return json(403, { error: 'off' });
  if (action === 'track') {
    const t = trackInput(b, cfg); if (!t) return json(400, { error: 'track' });
    I.counts.push([t.kind, t.key]); return json(200, { ok: true });
  }
  // part two (0294): the prototype's shape — the same rules as the function (protoProduct · protoLook)
  if (action === 'catalog' || action === 'shelf' || action === 'items') {
    const prods = new Map();
    for (const p of I.products) { const x = protoProduct(Object.assign({}, p, { image_url: 'https://ibtekr.club/x.jpg' }), { name: p._ar, id: p._arOff ? null : (p.translation_ids || {}).ar || null, off: !!p._arOff, price: p._arPrice || null, regular: null }, p._maker, CATS); if (x) { x.img = p._img; prods.set(x.id, x); } }
    const products = Object.fromEntries([...prods].map(([k, v]) => [k, v]));
    if (action === 'items') { // over = the popup on a product's page: an Arabic page's number answers with its piece, and up to ten of its kind come with it
      const alias = {}; if (b.over) for (const p of I.products) { const a = (p.translation_ids || {}).ar; if (a && (b.ids || []).map(Number).includes(a)) alias[a] = p.id; }
      const want = new Set((b.ids || []).map((x) => alias[x] || Number(x))), main = [...prods.values()].find((p) => want.has(p.id));
      if (b.over && main) for (const p of [...prods.values()].filter((x) => !x.oos && x.cat === main.cat).slice(0, 10)) want.add(p.id);
      const list = [...prods].filter(([k]) => want.has(k)), tree = {}; for (const [, p] of list) for (let x = p.cat; CATS.has(x); x = CATS.get(x).parent_id) tree[x] = { id: x, ar: CATS.get(x).name, en: CATS.get(x).name, parent: CATS.get(x).parent_id };
      return json(200, Object.assign({ products: Object.fromEntries(list) }, Object.keys(alias).length ? { alias } : {}, b.over ? { tree } : {}));
    }
    if (action === 'shelf') {
      const count = new Map(); for (const p of prods.values()) if (!p.oos) { const seen = new Set(); for (let c of p.cats || [p.cat]) while (CATS.has(c) && !seen.has(c)) { seen.add(c); count.set(c, (count.get(c) || 0) + 1); c = CATS.get(c).parent_id; } } // once in every place it stands, and above it
      const tree = {}; for (const c of CATS.values()) tree[c.id] = { id: c.id, ar: c.name, en: c.name, parent: c.parent_id, kids: [...CATS.values()].filter((k) => k.parent_id === c.id).map((k) => k.id), n: count.get(c.id) || 0 };
      return json(200, { products: Object.fromEntries([...prods].filter(([, p]) => !p.oos)), tree, roots: [241, 42, 3672, 1624] });
    }
    const looks = I.looks.filter((l) => l.status === 'pub').sort((x, y) => x.sort - y.sort).map((l) => {
      return protoLook(l, prods, l.image || link(l.image_path), l.image ? null : link(smallOf(l.image_path)));
    }).filter(Boolean);
    const tree = {}; for (const c of CATS.values()) tree[c.id] = { id: c.id, ar: c.name, en: c.name, parent: c.parent_id };
    return json(200, { looks, products, tree });
  }
  const q = cleanQuery(b, cfg); rec.q = q;
  if (!q.room) return json(400, { error: 'room' });
  const byId = new Map(I.products.map((p) => [p.id, p]));
  const out = I.looks.filter((l) => l.status === 'pub' && l.room === q.room).sort((x, y) => x.sort - y.sort).map((l) => {
    const items = l.items.map((it) => { const p = byId.get(it.id); return p ? publicItem(p, p._ar, it) : null; }).filter(Boolean);
    const total = items.reduce((s, it) => s + (it.price || 0), 0);
    const pic = l.image || link(l.image_path); // a look the team saved: its picture from the bucket
    return publicLook(l, items, pic, scoreLook(l, total, q, cfg));
  }).filter(Boolean);
  return json(200, { looks: rankLooks(out) });
}

// ---------------------------------------------------------------- the team's page (phase 3): the RPCs of 0291, the looks and the
// counters under their RLS (imagine_can_edit), and the private bucket «imagine» (upload / sign / remove under looks/). The rules are
// the server's: the editors = the admin or the role × level in I.editors (none = «designer» manager + employee), the admin alone
// changes them; a save checks the lists, 1–5 pieces from the mirror with a dot inside, a published look complete, and «stale».
const EDITORS_DEF = { designer: ['manager', 'employee'] };
/** imagine_can_edit(): the admin, or the role × level in the list (settings «imagine».editors — the admin's). */
export const imagineCanEdit = (I, u, isAdmin) => { const e = (I && I.editors) || EDITORS_DEF; return !!u && (isAdmin(u) || (u.status === 'active' && (((e[u.role_id] || []).includes(u.level || 'employee')) || (u.extra_roles || []).some((r) => (e[r] || []).includes('employee'))))); };
// 0306 imagine_home_ok in the parts a page can get wrong: the known sections, words with no < > under their limits, pictures of the bucket or
// a design's, buttons to a place of the page or a link of the store (the whole rule: supabase/tests/rls_imagine_home.sql)
const isO = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const txtOk = (t, n) => isO(t) && Object.entries(t).every(([k, v]) => ['ar', 'en'].includes(k) && typeof v === 'string' && [...v].length <= n && !/[<>]/.test(v));
const UU = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const picOk = (v) => typeof v === 'string' && new RegExp('^(look:' + UU + '|(looks|home)/[A-Za-z0-9_-]{1,100}\\.(webp|jpg|png))$').test(v);
const toOk = (v) => typeof v === 'string' && (['studio:room', 'studio:piece', 'designs'].includes(v) || /^room:[a-z0-9_-]{1,30}$/.test(v) || new RegExp('^look:' + UU + '$').test(v) || /^https:\/\/(www\.)?ibtekr\.club(\/[A-Za-z0-9%/_.~-]{0,250})?$/.test(v));
const only = (o, ks) => isO(o) && Object.keys(o).every((k) => ks.includes(k));
const btnOk = (b) => only(b, ['on', 'text', 'to']) && (!('on' in b) || typeof b.on === 'boolean') && (!('text' in b) || txtOk(b.text, 40)) && (!('to' in b) || toOk(b.to));
// imagine_buttons_ok (0306): the store's two buttons
const KINDS = ['both', 'room', 'piece', 'none'];
export function buttonsOk(b) {
  if (!only(b, ['on', 'place', 'layout', 'shape', 'size', 'room', 'piece', 'note', 'all', 'cats', 'products']) || JSON.stringify(b).length > 60000) return false;
  const one = (k, ok) => !(k in b) || ok.includes(b[k]);
  if (('on' in b && typeof b.on !== 'boolean') || !one('place', ['after', 'before', 'price', 'gallery']) || !one('layout', ['stack', 'row']) || !one('shape', ['soft', 'round', 'square']) || !one('size', ['m', 'l']) || !one('all', KINDS) || ('note' in b && !txtOk(b.note, 100))) return false;
  if (['room', 'piece'].some((k) => k in b && !(only(b[k], ['text', 'look', 'icon']) && (!('text' in b[k]) || txtOk(b[k].text, 40)) && (!('look' in b[k]) || ['gold', 'green', 'dark', 'line', 'soft'].includes(b[k].look)) && (!('icon' in b[k]) || typeof b[k].icon === 'boolean')))) return false;
  return [['cats', 400], ['products', 1000]].every(([k, n]) => !(k in b) || (isO(b[k]) && Object.keys(b[k]).length <= n && Object.entries(b[k]).every(([id, v]) => /^[1-9][0-9]{0,11}$/.test(id) && KINDS.includes(v))));
}
export function homeOk(h) {
  if (!only(h, ['order', 'off', 'hero', 'tiers', 'how', 'rooms', 'designs', 'banners'])) return false;
  const bans = new Set();
  if ('banners' in h) { if (!Array.isArray(h.banners) || h.banners.length > 6) return false;
    for (const b of h.banners) { if (!only(b, ['id', 'title', 'text', 'cta', 'to', 'img', 'tone']) || !/^[a-z0-9]{1,12}$/.test(b.id || '') || bans.has(b.id) || !txtOk(b.title, 80) || !String(b.title.ar || '').trim()
      || ('text' in b && !txtOk(b.text, 300)) || ('cta' in b && !txtOk(b.cta, 40)) || ('to' in b && !toOk(b.to)) || (b.img != null && !picOk(b.img)) || !['green', 'beige', 'gold'].includes(b.tone || 'green')) return false; bans.add(b.id); } }
  for (const k of ['order', 'off']) if (k in h) { if (!Array.isArray(h[k]) || h[k].length > 20 || new Set(h[k]).size !== h[k].length || h[k].some((x) => !['hero', 'tiers', 'how', 'rooms', 'designs'].includes(x) && !(/^banner:/.test(x) && bans.has(x.slice(7))))) return false; }
  if ('hero' in h) { const s = h.hero; if (!only(s, ['eyebrow', 'title', 'title2', 'lead', 'img', 'card', 'cta1', 'cta2'])) return false;
    for (const [k, n] of [['eyebrow', 60], ['title', 60], ['title2', 100], ['lead', 400]]) if (k in s && !txtOk(s[k], n)) return false;
    if (('img' in s && !picOk(s.img)) || ('card' in s && typeof s.card !== 'boolean') || ('cta1' in s && !btnOk(s.cta1)) || ('cta2' in s && !btnOk(s.cta2))) return false; }
  if ('tiers' in h && !(only(h.tiers, ['title']) && (!('title' in h.tiers) || txtOk(h.tiers.title, 80)))) return false;
  if ('how' in h && !(only(h.how, ['steps']) && Array.isArray(h.how.steps) && h.how.steps.length === 3 && h.how.steps.every((x) => only(x, ['title', 'text']) && (!('title' in x) || txtOk(x.title, 60)) && (!('text' in x) || txtOk(x.text, 140))))) return false;
  if ('rooms' in h) { const s = h.rooms; if (!only(s, ['title', 'sub', 'items']) || ('title' in s && !txtOk(s.title, 80)) || ('sub' in s && !txtOk(s.sub, 200))) return false;
    if ('items' in s && !(Array.isArray(s.items) && s.items.length <= 30 && new Set(s.items.map((x) => x && x.v)).size === s.items.length && s.items.every((x) => only(x, ['v', 'on', 'name', 'img']) && /^[a-z0-9_-]{1,30}$/.test(x.v || '')
      && (!('on' in x) || typeof x.on === 'boolean') && (!('name' in x) || txtOk(x.name, 40)) && (!('img' in x) || picOk(x.img))))) return false; }
  if ('designs' in h) { const s = h.designs; if (!only(s, ['title', 'sub', 'first']) || ('title' in s && !txtOk(s.title, 80)) || ('sub' in s && !txtOk(s.sub, 200))) return false;
    if ('first' in s && !(Array.isArray(s.first) && s.first.length <= 12 && new Set(s.first).size === s.first.length && s.first.every((x) => new RegExp('^' + UU + '$').test(x)))) return false; }
  return true;
}
const lookRow = (l) => Object.assign({ title_en: null, descr: null, descr_en: null, light: null, hero: (l.items && l.items[0] && l.items[0].id) || null, created_at: '2026-12-20T10:00:00Z', updated_at: l.updated_at || '2026-12-20T10:00:00Z', image_path: l.image_path !== undefined ? l.image_path : 'looks/' + l.id.slice(-4) + '.png' }, l);
// a room picture's bytes for the bucket's signed links: a flat 400×300 PNG (the editor sizes the picture by its own pixels; fixed bytes —
// the preview copy runs this file in the browser, so no node:zlib)
const ROOM_PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAZAAAAEsCAIAAABi1XKVAAADAklEQVR42u3UMQ0AIAwAwepHCwqYkVAFKKkKhjaXnIIfPl4egBZCAsCwAAwLMCwAwwIwLMCwAAwLwLAAwwIwLADDAgwLwLAADAswLADDAjAswLAADAvAsADDAjAsAMMCDAvAsAAMCzAsAMMCDEsFwLAADAswLADDAjAswLAADAvAsADDAjAsAMMCDAvAsAAMCzAsAMMCMCzAsAAMC8CwAMMCMCwAwwIMC8CwAAwLMCwAwwIMSwXAsAAMCzAsAMMCMCzAsAAMC8CwAMMCMCwAwwIMC8CwAAwLMCwAwwIwLMCwAAwLwLAAwwIwLADDAgwLwLAADAswLADDAgwLwLAADAswLADDAjAswLAADAvAsADDAjAsAMMCDAvAsAAMCzAsAMMCMCzAsAAMC8CwAMMCMCwAwwIMC8CwAAwLMCwAwwIMC8CwAAwLMCwAwwIwLMCwAAwLwLAAwwIwLADDAgwLwLAADAswLADDAjAswLAADAvAsADDAjAsAMMCDAvAsAAMCzAsAMMCDAvAsAAMCzAsAMMCMCzAsAAMC8CwAMMCMCwAwwIMC8CwAAwLMCwAwwIwLMCwAAwLwLAAwwIwLADDAgwLwLAADAswLADDAgwLwLAADAswLADDAjAswLAADAvAsADDAjAsAMMCDAvAsAAMCzAsAMMCMCzAsAAMC8CwAMMCMCwAwwIMC+DjsO5eAC0YFmBYAIYFGBaAYQEYFmBYAIYFYFiAYQEYFoBhAYYFYFgAhgUYFoBhARgWYFgAhgVgWIBhARgWgGEBhgVgWACGBRgWgGEBhiUBYFgAhgUYFoBhARgWYFgAhgVgWIBhARgWgGEBhgVgWACGBRgWgGEBGBZgWACGBWBYgGEBGBaAYQGGBWBYAIYFGBaAYQGGpQJgWACGBRgWgGEBGBZgWACGBWBYgGEBGBaAYQGGBWBYAIYFGBaAYQEYFmBYAIYFYFiAYQEYFoBhAYYFYFgAhgUYFoBhAYalAmBYAIYFGBaAYQEYFmBYAIYFYFiAYQEYFoBhAYMVfo/NMyljwNoAAAAASUVORK5CYII=', 'base64');
const SEEDED = /^looks\/000[1-5]\.png$/; // the five looks' own pictures
export function imagineSigned(c) {
  const { method, path, mock, route, cors } = c; const I = mock.imagine; if (!I) return null;
  const m = /^\/storage\/v1\/object\/sign\/imagine\/(.+)$/.exec(path); if (!(method === 'GET' && m)) return null;
  const key = decodeURIComponent(m[1]); I.objects = I.objects || new Map();
  return I.objects.has(key) || SEEDED.test(key) ? route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'image/png' }, body: ROOM_PNG })
    : c.json(400, { statusCode: '400', error: 'not_found', message: 'Object not found' });
}
export function imagineAdminRoute(c) {
  const { method, path, json, mock, u, isAdmin, req, url, route } = c; const I = mock.imagine; if (!I) return null;
  const isRpc = /^\/rest\/v1\/rpc\/imagine_/.test(path); const isRest = /^\/rest\/v1\/imagine_(looks|stats)$/.test(path); const st = /^\/storage\/v1\/object\/(sign\/)?imagine(?:\/(.+))?$/.exec(path);
  let gen = null; if (method === 'POST' && path === '/functions/v1/ai-images') { try { gen = c.body() || {}; } catch (e) { gen = {}; } if (!/^imagine_/.test(String(gen.action || ''))) gen = null; }
  // decision 16: an editor's save brings the site's whole-look coupons up to date (woo-sync imagine_coupons) — calls kept in I.couponCalls
  if (method === 'POST' && path === '/functions/v1/woo-sync') {
    let b = {}; try { b = c.body() || {}; } catch (e) { b = {}; }
    if (b.action === 'imagine_coupons') {
      I.couponCalls = (I.couponCalls || 0) + 1;
      if (!u) return json(401, { error: 'unauthorized' });
      return json(200, { action: 'imagine_coupons', result: 'ok', counts: { made: 0, updated: 0, drafted: 0, failed: 0 }, looks: I.looks.filter((l) => l.status === 'pub').length, coupon: 'imagine' });
    }
  }
  if (!isRpc && !isRest && !st && !gen) return null;
  // the shopper's own picture — no sign-in (ai-images imagine_shop — decision 33): the page on, their tool chosen and the week's number;
  // I.shopSlow = the answer takes that long (the tool draws inside the call); every call kept in I.shopCalls. I.shopLow = the free tool says its
  // day is used up at this picture: the mark is set and the week's place comes back (decision 37)
  if (gen && gen.action === 'imagine_shop') {
    I.shopCalls = I.shopCalls || []; I.shopCalls.push(JSON.parse(JSON.stringify(gen))); const cfg = I.cfg || {};
    if (!I.on) return json(403, { error: 'off' });
    if (!shopSet(cfg)) return json(403, { error: 'closed' });
    if (dayOver(cfg, mock)) return json(429, { error: 'today' });
    if (!Array.isArray(gen.items) || !gen.items.length) return json(400, { error: 'bad_request', field: 'items' });
    if (I.shopDay) return json(429, { error: 'day' }); // this visitor's own day is full (SHOP_DAY)
    I.shopUsed = (I.shopUsed || 0) + 1; if (I.shopUsed > cfg.room_week) return json(429, { error: 'week' });
    if (I.shopLow) { I.shopUsed -= 1; mock.imgTools = Object.assign({}, mock.imgTools, { low: ['cloudflare'] }); return json(429, { error: 'today' }); }
    const refs = globalThis.IBImageTools.model(cfg.shop_ai.tool, cfg.shop_ai.model).refs - (gen.photo ? 1 : 0); // the photos the model takes in one go, his room among them
    const answer = () => json(200, { result: 'ok', image: 'data:image/png;base64,' + ROOM_PNG.toString('base64'), pieces: Math.min(gen.items.length, refs) });
    return I.shopSlow ? new Promise((ok) => setTimeout(ok, I.shopSlow)).then(answer) : answer();
  }
  I.objects = I.objects || new Map(); I.adminCalls = I.adminCalls || [];
  const refuse = (status, code, message) => json(status, { code, details: null, hint: null, message });
  const eds = () => I.editors || EDITORS_DEF; const canEdit = () => imagineCanEdit(I, u, isAdmin);
  const cfg = () => Object.assign({ on: !!I.on }, IMAGINE_DEFAULTS, I.cfg || {}, { editors: eds(), ai: Object.assign({ tool: null, model: null }, I.ai || {}) });
  const settingsOut = () => Object.assign({}, cfg(), { defaults: Object.assign({ on: false }, IMAGINE_DEFAULTS, { editors: EDITORS_DEF, ai: { tool: null, model: null } }), can_edit: true, is_admin: isAdmin(u), editors_custom: !!I.editors, room_used: I.shopUsed || 0 });
  if (st) {
    if (!u) return json(401, { statusCode: '401', error: 'Unauthorized', message: 'invalid JWT' });
    if (!canEdit()) return json(403, { statusCode: '403', error: 'Unauthorized', message: 'new row violates row-level security policy' });
    if (method === 'DELETE') { let b = {}; try { b = c.body() || {}; } catch (e) { b = {}; } (b.prefixes || []).forEach((p) => { I.objects.delete(p); I.adminCalls.push(['remove', p]); }); return json(200, (b.prefixes || []).map((name) => ({ name }))); }
    const key = st[2] ? decodeURIComponent(st[2]) : ''; const there = (k) => I.objects.has(k) || SEEDED.test(k);
    if (st[1] && !key) { let b = {}; try { b = c.body() || {}; } catch (e) { b = {}; } I.adminCalls.push(['sign', (b.paths || []).length]); return json(200, (b.paths || []).map((p) => (there(p) ? { error: null, path: p, signedURL: '/object/sign/imagine/' + p + '?token=im' } : { error: 'Either the object does not exist or you do not have access to it', path: p, signedURL: null }))); }
    if (st[1]) return there(key) ? json(200, { signedURL: '/object/sign/imagine/' + key + '?token=im-' + (I.objects.size + 1) }) : json(400, { statusCode: '404', error: 'not_found', message: 'Object not found' });
    if (method === 'GET') return there(key) ? route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'image/png' }, body: ROOM_PNG }) : json(400, { statusCode: '404', error: 'not_found', message: 'Object not found' });
    if (method === 'POST') {
      if (!/^(looks|home)\/[A-Za-z0-9_.-]{1,120}$/.test(key)) return json(403, { statusCode: '403', error: 'Unauthorized', message: 'new row violates row-level security policy' });
      let type = (req && req.headers()['content-type']) || ''; const bytes = (req && req.postDataBuffer()) || Buffer.alloc(0);
      if (/^multipart\/form-data/.test(type)) { const raw = bytes.toString('latin1'); const m = /Content-Type:\s*([^\r\n]+)\r\n\r\n/i.exec(raw); type = m ? m[1].trim() : ''; }
      if (!['image/png', 'image/jpeg', 'image/webp'].includes(type)) return json(415, { statusCode: '415', error: 'invalid_mime_type', message: 'mime type ' + type + ' is not supported' });
      I.objects.set(key, { type, by: u.id }); I.adminCalls.push(['upload', key]); return json(200, { Key: 'imagine/' + key, Id: 'obj-im-' + I.objects.size });
    }
    return null;
  }
  if (!u) return json(401, { code: 'PGRST301', message: 'JWT could not be decoded' });
  // decisions 12 and 24: ai-images imagine_quote / imagine_room / imagine_fetch as the function answers — the tool of settings «imagine».ai
  // and its price; each picture made once under the page's own number (key) at looks/<key>.png. I.runs = the pictures paid for; I.gen =
  // { pending: n } = a new one answers «pending» to its first n asks · { lost: n } = the first n answers never reach the page (the picture is
  // made and paid for) · { fail: n } = the first n are refused by the tool · { low: true } = the tool has nothing left (402 credits_low). Every
  // call is kept in I.genCalls.
  if (gen) {
    I.genCalls = I.genCalls || []; I.genCalls.push(JSON.parse(JSON.stringify(gen))); I.runs = I.runs || new Map();
    if (!canEdit()) return json(401, { error: 'unauthorized' });
    const ai = cfg().ai; const G = I.gen || {};
    const answer = (r) => {
      if (r.left > 0) { r.left -= 1; return json(200, { result: 'pending', run_id: r.id, provider: ai.tool }); }
      if (!r.kept) { r.kept = true; I.objects.set(r.path, { type: 'image/png', by: u.id }); }
      return json(200, { result: 'ok', bucket: 'imagine', path: r.path, paths: [r.path], run_id: r.id });
    };
    if (gen.action === 'imagine_fetch') { const r = gen.key ? I.runs.get(gen.key) : [...I.runs.values()].find((x) => x.id === Number(gen.run_id)); return r && r.by === u.id ? answer(r) : json(404, { error: 'not_found' }); }
    if (!(cfg().rooms || []).some((r) => r.v === gen.room)) return json(400, { error: 'bad_request', field: 'room' });
    if (!ai.tool) return json(409, { error: 'no_tool' });
    if (ai.tool === 'space') return json(409, { error: 'space' });
    if (gen.action === 'imagine_quote') return json(200, ai.tool === 'magnific' ? { result: 'ok', tool: 'magnific', model: ai.model, unit: 'credits', amount: 55 + (gen.items || []).length * 5, cap: 500, used: 120 } : ai.tool === 'cloudflare' ? { result: 'ok', tool: 'cloudflare', model: ai.model, unit: 'free', amount: 0 } : { result: 'ok', tool: ai.tool, model: ai.model, unit: 'usd', amount: 0.17 });
    const key = gen.key || '0123abcd-0000-4000-8000-' + String(I.runs.size + 1).padStart(12, '0');
    if (I.runs.has(key)) return answer(I.runs.get(key));
    if (G.fail > 0) { G.fail -= 1; return json(502, { error: 'ai_error', provider: ai.tool }); }
    if (G.low) { mock.imgTools = Object.assign({}, mock.imgTools, { low: [ai.tool] }); return json(402, { error: 'credits_low', provider: ai.tool }); }
    I.runs.set(key, { id: 900 + I.runs.size, by: u.id, path: 'looks/' + key + '.png', left: Number(G.pending) || 0 });
    if (G.lost > 0) { G.lost -= 1; return route.abort('connectionreset'); }
    return answer(I.runs.get(key));
  }
  if (isRest && method === 'GET') {
    if (!canEdit()) return json(200, []);
    if (path.endsWith('imagine_stats')) { const from = (url.searchParams.get('day') || '').replace(/^gte\./, ''); return json(200, (I.stats || []).filter((r) => !from || r.day >= from)); }
    return json(200, I.looks.map(lookRow).sort((a, b) => a.sort - b.sort).map((r) => { const o = Object.assign({}, r); delete o.image; return o; }));
  }
  if (!isRpc || method !== 'POST') return null;
  const fn = path.split('/').pop(); const b = c.body() || {}; I.adminCalls.push([fn, b]);
  if (fn === 'imagine_can_edit') return json(200, canEdit());
  if (fn === 'imagine_editors_set') {
    if (!isAdmin(u)) return refuse(403, '42501', 'admin only');
    I.editors = b.p_access == null ? null : b.p_access; return json(200, eds());
  }
  if (!canEdit()) return fn === 'imagine_settings' ? json(200, null) : refuse(403, '42501', 'not allowed');
  if (fn === 'imagine_settings') return json(200, settingsOut());
  if (fn === 'imagine_settings_set') {
    const p = b.p || {};
    for (const k of Object.keys(p)) {
      if (!['on', 'rooms', 'styles', 'colors', 'budgets', 'ai', 'lights', 'range', 'questions', 'sell', 'fashion', 'room_week', 'shop_ai', 'shop_each', 'buttons', 'rules', 'roles', 'pals', 'home', 'site', 'seeded'].includes(k)) return refuse(400, '22023', 'invalid: ' + k);
      if (['site', 'room_week', 'shop_ai', 'shop_each'].includes(k) && !isAdmin(u)) return refuse(403, '42501', 'invalid: ' + k); // 0306: the page's address and what the shoppers' pictures cost are the admin's
      if (k === 'room_week' && p.room_week !== null && !(Number.isInteger(p.room_week) && p.room_week >= 0 && p.room_week <= 10000)) return refuse(400, '22023', 'invalid: room_week');
      if (k === 'shop_each' && p.shop_each !== null && !(Number.isInteger(p.shop_each) && p.shop_each >= 1 && p.shop_each <= 20)) return refuse(400, '22023', 'invalid: shop_each');
      if (k === 'shop_ai' && p.shop_ai && !(['openai', 'gemini', 'cloudflare'].includes(p.shop_ai.tool) && /^[a-z0-9.-]{1,60}$/.test(p.shop_ai.model || ''))) return refuse(400, '22023', 'invalid: shop_ai');
      if (k === 'buttons' && p.buttons && !buttonsOk(p.buttons)) return refuse(400, '22023', 'invalid: buttons');
      if (k === 'site' && p.site && (typeof p.site.on !== 'boolean' || (p.site.on && !p.site.ar) || ['ar', 'en'].some((l) => p.site[l] && !/^https:\/\/(www\.)?ibtekr\.club\/[A-Za-z0-9%/_.~-]{1,250}$/.test(p.site[l])))) return refuse(400, '22023', 'invalid: site');
      if (k === 'seeded' && p.seeded && (!Array.isArray(p.seeded) || p.seeded.length > 200 || p.seeded.some((x) => !/^[a-z0-9-]{1,40}$/.test(x)))) return refuse(400, '22023', 'invalid: seeded');
      if (k === 'home' && p.home && !homeOk(p.home)) return refuse(400, '22023', 'invalid: home');
      if (k === 'sell' && p.sell && (p.sell.discount < 0 || p.sell.discount > 50)) return refuse(400, '22023', 'invalid: sell');
      if (k === 'questions' && p.questions && !p.questions.some((q) => q.id === 'room')) return refuse(400, '22023', 'invalid: questions');
      if (p[k] === null) { if (k === 'on') I.on = false; else if (k === 'ai') I.ai = null; else if (I.cfg) delete I.cfg[k]; continue; }
      if (k === 'on') I.on = !!p.on; else if (k === 'ai') I.ai = p.ai; else { I.cfg = I.cfg || {}; I.cfg[k] = p[k]; }
    }
    return json(200, settingsOut());
  }
  const C = cfg(); const has = (kind, v) => (C[kind] || []).some((o) => o.v === v);
  if (fn === 'imagine_look_save') {
    const p = b.p || {}; const status = p.status || 'draft';
    if (p.room && !has('rooms', p.room)) return refuse(400, '22023', 'invalid: room');
    if ((p.styles || []).some((s) => !has('styles', s))) return refuse(400, '22023', 'invalid: styles');
    if ((p.colors || []).some((s) => !has('colors', s))) return refuse(400, '22023', 'invalid: colors');
    const items = Array.isArray(p.items) ? p.items : []; const known = new Set((mock.products || []).map((x) => Number(x.id)).concat(I.products.map((x) => x.id)));
    if (items.length > 10 || items.some((x) => x.qty != null && (x.qty < 1 || x.qty > 9)) || new Set(items.map((x) => x.id)).size !== items.length || items.some((x) => !known.has(Number(x.id)))) return refuse(400, '22023', 'invalid: items');
    if (items.some((x) => (x.x == null) !== (x.y == null) || x.x < 0 || x.x > 100 || x.y < 0 || x.y > 100)) return refuse(400, '22023', 'invalid: dot');
    if (status === 'pub' && (!p.image_path || !p.room || !items.length)) return refuse(400, '22023', 'invalid: incomplete');
    const now = new Date(Date.now() + I.adminCalls.length).toISOString();
    if (!['draft', 'pub', 'hidden'].includes(status)) return refuse(400, '22023', 'invalid: status');
    if (p.light && !has('lights', p.light)) return refuse(400, '22023', 'invalid: light');
    if (p.hero != null && !items.some((x) => Number(x.id) === Number(p.hero))) return refuse(400, '22023', 'invalid: hero');
    const row = { title: String(p.title || '').trim(), title_en: p.title_en || null, descr: p.descr || null, descr_en: p.descr_en || null, light: p.light || null, hero: p.hero || (items[0] && items[0].id) || null, room: p.room || null, styles: p.styles || [], colors: p.colors || [], image_path: p.image_path || null, items: items.map((x) => (x.x == null ? { id: x.id, qty: x.qty || 1, x: null, y: null } : { id: x.id, qty: x.qty || 1, x: Math.round(x.x * 10) / 10, y: Math.round(x.y * 10) / 10 })), status, updated_at: now };
    if (!p.id) { const id = '0e0a0000-0000-4000-8000-' + String(100 + I.looks.length).padStart(12, '0'); const l = Object.assign({ id, sort: I.looks.length, created_at: now }, row); I.looks.push(l); return json(200, lookRow(l)); }
    const l = I.looks.find((x) => x.id === p.id); if (!l) return refuse(400, 'P0002', 'look not found');
    if (b.p_seen && lookRow(l).updated_at !== b.p_seen) return refuse(409, '40001', 'stale');
    Object.assign(l, row); delete l.image; return json(200, lookRow(l));
  }
  if (fn === 'imagine_look_delete') {
    const i = I.looks.findIndex((x) => x.id === b.p_id); if (i < 0) return refuse(400, 'P0002', 'look not found');
    const [l] = I.looks.splice(i, 1); return json(200, { id: l.id, image_path: lookRow(l).image_path });
  }
  if (fn === 'imagine_look_order') { let n = 0; (b.p_ids || []).forEach((id, i) => { const l = I.looks.find((x) => x.id === id); if (l && l.sort !== i) { l.sort = i; n += 1; } }); return json(200, n); }
  return null;
}
