// «تخيّل مع ابتكر» (0291; docs/superpowers/plans/2026-12-23-imagine.md): the Edge Function `imagine` emulated for supabase-mock.mjs
// (not a test file itself). imagineRoute(c) answers POST /functions/v1/imagine the way the real function does — config / looks / track —
// on mock.imagine's own rows, through the same pure rules (_shared/imagine.js: cleanQuery · scoreLook · publicItem · publicLook ·
// rankLooks · trackInput). Every call lands in mock.imagine.calls; the counts in mock.imagine.counts; mock.imagine.busy = 429.
import { cleanQuery, protoLook, protoProduct, publicItem, publicLook, rankLooks, scoreLook, trackInput } from '../../supabase/functions/_shared/imagine.js';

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
  if (!(method === 'POST' && path === '/functions/v1/imagine')) return null;
  const b = c.body() || {}; const action = String(b.action || '');
  const rec = { action }; I.calls.push(rec);
  if (!['config', 'looks', 'catalog', 'shelf', 'items', 'track'].includes(action)) return json(400, { error: 'unknown_action' });
  if (I.busy) return json(429, { error: 'busy' });
  const cfg = Object.assign({ on: !!I.on }, IMAGINE_DEFAULTS, I.cfg || {});
  if (action === 'config') { const o = Object.assign({ fashion: 'soon' }, cfg, { room_open: Number(cfg.room_week) > 0 }); delete o.room_week; return json(200, cfg.on ? o : { on: false }); }
  if (!cfg.on && !['shelf', 'items'].includes(action)) return json(403, { error: 'off' });
  if (action === 'track') {
    const t = trackInput(b, cfg); if (!t) return json(400, { error: 'track' });
    I.counts.push([t.kind, t.key]); return json(200, { ok: true });
  }
  // part two (0294): the prototype's shape — the same rules as the function (protoProduct · protoLook)
  if (action === 'catalog' || action === 'shelf' || action === 'items') {
    const prods = new Map();
    for (const p of I.products) { const x = protoProduct(Object.assign({}, p, { image_url: 'https://ibtekr.club/x.jpg' }), p._ar, p._maker, CATS); if (x) { x.img = p._img; prods.set(x.id, x); } }
    const products = Object.fromEntries([...prods].map(([k, v]) => [k, v]));
    if (action === 'items') { const want = new Set((b.ids || []).map(Number)); return json(200, { products: Object.fromEntries([...prods].filter(([k]) => want.has(k))) }); }
    if (action === 'shelf') {
      const tree = {}; for (const c of CATS.values()) tree[c.id] = { id: c.id, ar: c.name, en: c.name, parent: c.parent_id, kids: [...CATS.values()].filter((k) => k.parent_id === c.id).map((k) => k.id), n: [...prods.values()].filter((p) => p.cat === c.id).length };
      return json(200, { products: Object.fromEntries([...prods].filter(([, p]) => !p.oos)), tree, roots: [241, 42, 3672, 1624] });
    }
    const looks = I.looks.filter((l) => l.status === 'pub').sort((x, y) => x.sort - y.sort).map((l) => {
      const pic = l.image || (l.image_path ? c.url.origin + '/storage/v1/object/sign/imagine/' + l.image_path + '?token=pub' : null);
      return protoLook(l, prods, pic);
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
    const pic = l.image || (l.image_path ? c.url.origin + '/storage/v1/object/sign/imagine/' + l.image_path + '?token=pub' : null); // a look the team saved: its picture from the bucket
    return publicLook(l, items, pic, scoreLook(l, total, q, cfg));
  }).filter(Boolean);
  return json(200, { looks: rankLooks(out) });
}

// ---------------------------------------------------------------- the team's page (phase 3): the RPCs of 0291, the looks and the
// counters under their RLS (imagine_can_edit), and the private bucket «imagine» (upload / sign / remove under looks/). The rules are
// the server's: the editors = the admin or the role × level in I.editors (none = «designer» manager + employee), the admin alone
// changes them; a save checks the lists, 1–5 pieces from the mirror with a dot inside, a published look complete, and «stale».
const EDITORS_DEF = { designer: ['manager', 'employee'] };
const lookRow = (l) => Object.assign({ title_en: null, descr: null, descr_en: null, light: null, hero: (l.items && l.items[0] && l.items[0].id) || null, created_at: '2026-12-20T10:00:00Z', updated_at: l.updated_at || '2026-12-20T10:00:00Z', image_path: l.image_path !== undefined ? l.image_path : 'looks/' + l.id.slice(-4) + '.png' }, l);
// a room picture's bytes for the bucket's signed links: a flat 400×300 PNG (the editor sizes the picture by its own pixels; fixed bytes —
// the preview copy runs this file in the browser, so no node:zlib)
const ROOM_PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAZAAAAEsCAIAAABi1XKVAAADAklEQVR42u3UMQ0AIAwAwepHCwqYkVAFKKkKhjaXnIIfPl4egBZCAsCwAAwLMCwAwwIwLMCwAAwLwLAAwwIwLADDAgwLwLAADAswLADDAjAswLAADAvAsADDAjAsAMMCDAvAsAAMCzAsAMMCDEsFwLAADAswLADDAjAswLAADAvAsADDAjAsAMMCDAvAsAAMCzAsAMMCMCzAsAAMC8CwAMMCMCwAwwIMC8CwAAwLMCwAwwIMSwXAsAAMCzAsAMMCMCzAsAAMC8CwAMMCMCwAwwIMC8CwAAwLMCwAwwIwLMCwAAwLwLAAwwIwLADDAgwLwLAADAswLADDAgwLwLAADAswLADDAjAswLAADAvAsADDAjAsAMMCDAvAsAAMCzAsAMMCMCzAsAAMC8CwAMMCMCwAwwIMC8CwAAwLMCwAwwIMC8CwAAwLMCwAwwIwLMCwAAwLwLAAwwIwLADDAgwLwLAADAswLADDAjAswLAADAvAsADDAjAsAMMCDAvAsAAMCzAsAMMCDAvAsAAMCzAsAMMCMCzAsAAMC8CwAMMCMCwAwwIMC8CwAAwLMCwAwwIwLMCwAAwLwLAAwwIwLADDAgwLwLAADAswLADDAgwLwLAADAswLADDAjAswLAADAvAsADDAjAsAMMCDAvAsAAMCzAsAMMCMCzAsAAMC8CwAMMCMCwAwwIMC+DjsO5eAC0YFmBYAIYFGBaAYQEYFmBYAIYFYFiAYQEYFoBhAYYFYFgAhgUYFoBhARgWYFgAhgVgWIBhARgWgGEBhgVgWACGBRgWgGEBhiUBYFgAhgUYFoBhARgWYFgAhgVgWIBhARgWgGEBhgVgWACGBRgWgGEBGBZgWACGBWBYgGEBGBaAYQGGBWBYAIYFGBaAYQGGpQJgWACGBRgWgGEBGBZgWACGBWBYgGEBGBaAYQGGBWBYAIYFGBaAYQEYFmBYAIYFYFiAYQEYFoBhAYYFYFgAhgUYFoBhAYalAmBYAIYFGBaAYQEYFmBYAIYFYFiAYQEYFoBhAYMVfo/NMyljwNoAAAAASUVORK5CYII=', 'base64');
export function imagineSigned(c) {
  const { method, path, mock, route, cors } = c; const I = mock.imagine; if (!I) return null;
  const m = /^\/storage\/v1\/object\/sign\/imagine\/(.+)$/.exec(path); if (!(method === 'GET' && m)) return null;
  const key = decodeURIComponent(m[1]); I.objects = I.objects || new Map();
  return I.objects.has(key) || /^looks\/000[1-5]\.png$/.test(key) ? route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'image/png' }, body: ROOM_PNG })
    : c.json(400, { statusCode: '400', error: 'not_found', message: 'Object not found' });
}
export function imagineAdminRoute(c) {
  const { method, path, json, mock, u, isAdmin, req, url } = c; const I = mock.imagine; if (!I) return null;
  const isRpc = /^\/rest\/v1\/rpc\/imagine_/.test(path); const isRest = /^\/rest\/v1\/imagine_(looks|stats)$/.test(path); const st = /^\/storage\/v1\/object\/(sign\/)?imagine(?:\/(.+))?$/.exec(path);
  let gen = null; if (method === 'POST' && path === '/functions/v1/ai-images') { try { gen = c.body() || {}; } catch (e) { gen = {}; } if (!/^imagine_/.test(String(gen.action || ''))) gen = null; }
  // decision 16: an editor's save brings the site's whole-look coupons up to date (woo-sync imagine_coupons) — calls kept in I.couponCalls
  if (method === 'POST' && path === '/functions/v1/woo-sync') {
    let b = {}; try { b = c.body() || {}; } catch (e) { b = {}; }
    if (b.action === 'imagine_coupons') {
      I.couponCalls = (I.couponCalls || 0) + 1;
      if (!u) return json(401, { error: 'unauthorized' });
      return json(200, { action: 'imagine_coupons', result: 'ok', counts: { made: 0, updated: 0, drafted: 0, failed: 0 }, looks: I.looks.filter((l) => l.status === 'pub').length, coupon: 'takhayal' });
    }
  }
  if (!isRpc && !isRest && !st && !gen) return null;
  // phase 8: the shopper's room picture — no sign-in (ai-images imagine_shop / imagine_shop_fetch): the page on and the week's limit
  // (I.week — the settings' room_week; I.shopPending = the first answer still running); every call kept in I.shopCalls
  if (gen && /^imagine_shop/.test(gen.action)) {
    I.shopCalls = I.shopCalls || []; I.shopCalls.push(JSON.parse(JSON.stringify(gen)));
    const week = I.cfg && I.cfg.room_week != null ? I.cfg.room_week : 0;
    if (!I.on) return json(403, { error: 'off' });
    if (!(week > 0)) return json(403, { error: 'closed' });
    const done = () => json(200, { result: 'ok', image: 'data:image/png;base64,' + ROOM_PNG.toString('base64') });
    if (gen.action === 'imagine_shop_fetch') return gen.key === I.shopKey ? done() : json(404, { error: 'not_found' });
    if (!Array.isArray(gen.items) || !gen.items.length) return json(400, { error: 'bad_request', field: 'items' });
    I.shopUsed = (I.shopUsed || 0) + 1; if (I.shopUsed > week) return json(429, { error: 'week' });
    if (I.shopPending) { I.shopPending = false; I.shopKey = '0123abcd-0000-4000-8000-00000000000a'; return json(200, { result: 'pending', run_id: 77, key: I.shopKey }); }
    return done();
  }
  I.objects = I.objects || new Map(); I.adminCalls = I.adminCalls || [];
  const refuse = (status, code, message) => json(status, { code, details: null, hint: null, message });
  const eds = () => I.editors || EDITORS_DEF;
  const canEdit = () => !!u && (isAdmin(u) || (u.status === 'active' && (((eds()[u.role_id] || []).includes(u.level || 'employee')) || (u.extra_roles || []).some((r) => (eds()[r] || []).includes('employee')))));
  const cfg = () => Object.assign({ on: !!I.on }, IMAGINE_DEFAULTS, I.cfg || {}, { editors: eds(), ai: Object.assign({ tool: null, model: null }, I.ai || {}) });
  const settingsOut = () => Object.assign({}, cfg(), { defaults: Object.assign({ on: false }, IMAGINE_DEFAULTS, { editors: EDITORS_DEF, ai: { tool: null, model: null } }), can_edit: true, is_admin: isAdmin(u), editors_custom: !!I.editors });
  if (st) {
    if (!u) return json(401, { statusCode: '401', error: 'Unauthorized', message: 'invalid JWT' });
    if (!canEdit()) return json(403, { statusCode: '403', error: 'Unauthorized', message: 'new row violates row-level security policy' });
    if (method === 'DELETE') { let b = {}; try { b = c.body() || {}; } catch (e) { b = {}; } (b.prefixes || []).forEach((p) => { I.objects.delete(p); I.adminCalls.push(['remove', p]); }); return json(200, (b.prefixes || []).map((name) => ({ name }))); }
    const key = st[2] ? decodeURIComponent(st[2]) : '';
    if (st[1]) return json(200, { signedURL: '/object/sign/imagine/' + key + '?token=im-' + (I.objects.size + 1) });
    if (method === 'POST') {
      if (!/^looks\/[A-Za-z0-9_.-]{1,120}$/.test(key)) return json(403, { statusCode: '403', error: 'Unauthorized', message: 'new row violates row-level security policy' });
      let type = (req && req.headers()['content-type']) || ''; const bytes = (req && req.postDataBuffer()) || Buffer.alloc(0);
      if (/^multipart\/form-data/.test(type)) { const raw = bytes.toString('latin1'); const m = /Content-Type:\s*([^\r\n]+)\r\n\r\n/i.exec(raw); type = m ? m[1].trim() : ''; }
      if (!['image/png', 'image/jpeg', 'image/webp'].includes(type)) return json(415, { statusCode: '415', error: 'invalid_mime_type', message: 'mime type ' + type + ' is not supported' });
      I.objects.set(key, { type, by: u.id }); I.adminCalls.push(['upload', key]); return json(200, { Key: 'imagine/' + key, Id: 'obj-im-' + I.objects.size });
    }
    return null;
  }
  if (!u) return json(401, { code: 'PGRST301', message: 'JWT could not be decoded' });
  // decision 12: ai-images imagine_quote / imagine_room / imagine_fetch as the function answers — the tool of settings «imagine».ai,
  // its price, the room in the bucket at looks/<uuid>.png (I.gen: { pending: true } = the first answer still running; calls in I.genCalls)
  if (gen) {
    I.genCalls = I.genCalls || []; I.genCalls.push(JSON.parse(JSON.stringify(gen)));
    if (!canEdit()) return json(401, { error: 'unauthorized' });
    const ai = cfg().ai; const G = I.gen || {};
    if (gen.action === 'imagine_fetch') {
      if (!G.run || Number(gen.run_id) !== G.run.id) return json(404, { error: 'not_found' });
      if (G.run.done) return json(409, { error: 'closed' });
      G.run.done = true; I.objects.set(G.run.path, { type: 'image/png', by: u.id }); return json(200, { result: 'ok', bucket: 'imagine', path: G.run.path, paths: [G.run.path], run_id: G.run.id });
    }
    if (!(cfg().rooms || []).some((r) => r.v === gen.room)) return json(400, { error: 'bad_request', field: 'room' });
    if (!ai.tool) return json(409, { error: 'no_tool' });
    if (ai.tool === 'space') return json(409, { error: 'space' });
    if (gen.action === 'imagine_quote') return json(200, ai.tool === 'magnific' ? { result: 'ok', tool: 'magnific', model: ai.model, unit: 'credits', amount: 55 + (gen.items || []).length * 5, cap: 500, used: 120 } : { result: 'ok', tool: ai.tool, model: ai.model, unit: 'usd', amount: 0.17 });
    const path = 'looks/' + '0123abcd-0000-4000-8000-' + String(I.objects.size + 1).padStart(12, '0') + '.png';
    if (G.pending && !G.run) { G.run = { id: 901, path, done: false }; I.gen = G; return json(200, { result: 'pending', run_id: 901, provider: 'magnific' }); }
    I.objects.set(path, { type: 'image/png', by: u.id }); return json(200, { result: 'ok', bucket: 'imagine', path, paths: [path], credits: 55, run_id: 900 });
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
      if (!['on', 'rooms', 'styles', 'colors', 'budgets', 'ai', 'lights', 'range', 'questions', 'sell', 'fashion', 'room_week', 'rules', 'roles', 'pals'].includes(k)) return refuse(400, '22023', 'invalid: ' + k);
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
