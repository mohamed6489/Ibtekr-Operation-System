// «تخيّل مع ابتكر» (0290; docs/superpowers/plans/2026-12-23-imagine.md): the Edge Function `imagine` emulated for supabase-mock.mjs
// (not a test file itself). imagineRoute(c) answers POST /functions/v1/imagine the way the real function does — config / looks / track —
// on mock.imagine's own rows, through the same pure rules (_shared/imagine.js: cleanQuery · scoreLook · publicItem · publicLook ·
// rankLooks · trackInput). Every call lands in mock.imagine.calls; the counts in mock.imagine.counts; mock.imagine.busy = 429.
import { cleanQuery, publicItem, publicLook, rankLooks, scoreLook, trackInput } from '../../supabase/functions/_shared/imagine.js';

// the defaults of 0290 (imagine_defaults) — the page starts on, so the tests see it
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
};

// a room picture with no network: a flat SVG (the real ones are signed links to the private bucket)
const scene = (hue) => 'data:image/svg+xml;utf8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><rect width="400" height="300" fill="hsl(${hue},35%,82%)"/><rect y="200" width="400" height="100" fill="hsl(${hue},30%,70%)"/></svg>`);
const P = (id, name, ar, price, extra = {}) => ({ id, name, price, image_url: null, permalink: `https://ibtekr.club/product/p-${id}/`, status: 'publish', stock_status: 'instock', translation_ids: { ar: id + 1000000 }, _ar: ar, ...extra });

export function imagineState() {
  return {
    on: true, busy: false, calls: [], counts: [],
    products: [
      P(173671, 'Honey Bamboo Sofa', 'كنبة بامبو عسلي', 18500), P(170494, 'Rattan Coffee Table', 'طاولة قهوة خيزران', 4200), P(132414, 'Round Halfa Rug', 'سجادة حلفا دائرية', 2600),
      P(133025, 'Macrame Chandelier', 'نجفة مكرمية', 3100), P(173669, 'Linen Sofa', 'كنبة كتان', 21000), P(165226, 'Wood Floor Lamp', 'أباجورة خشب', 2900, { stock_status: 'outofstock' }),
      P(170390, 'Bamboo Bed', 'سرير بامبو', 24000), P(999001, 'Gone Piece', 'قطعة اتشالت', 1000, { status: 'draft' }),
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
  if (!['config', 'looks', 'track'].includes(action)) return json(400, { error: 'unknown_action' });
  if (I.busy) return json(429, { error: 'busy' });
  const cfg = Object.assign({ on: !!I.on }, IMAGINE_DEFAULTS, I.cfg || {});
  if (action === 'config') return json(200, cfg.on ? Object.assign({}, cfg, { fashion: 'soon' }) : { on: false });
  if (!cfg.on) return json(403, { error: 'off' });
  if (action === 'track') {
    const t = trackInput(b, cfg); if (!t) return json(400, { error: 'track' });
    I.counts.push([t.kind, t.key]); return json(200, { ok: true });
  }
  const q = cleanQuery(b, cfg); rec.q = q;
  if (!q.room) return json(400, { error: 'room' });
  const byId = new Map(I.products.map((p) => [p.id, p]));
  const out = I.looks.filter((l) => l.status === 'pub' && l.room === q.room).sort((x, y) => x.sort - y.sort).map((l) => {
    const items = l.items.map((it) => { const p = byId.get(it.id); return p ? publicItem(p, p._ar, it) : null; }).filter(Boolean);
    const total = items.reduce((s, it) => s + (it.price || 0), 0);
    return publicLook(l, items, l.image, scoreLook(l, total, q, cfg));
  }).filter(Boolean);
  return json(200, { looks: rankLooks(out) });
}
