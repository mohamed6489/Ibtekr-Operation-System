// اللي على الشاشة هو اللي بيتطبع — نفس المستند مرة بـ`renderSvg` (اللي الصفحة بترسمه) ومرة بطريق ملف الطباعة
// (`paintPlan` ثم `loadFonts` و`loadPictures` ثم `draw` في design/js/raster.js)، والمقارنة بالبكسل. المقبول: أقل من 0.5% مختلف (السليم كله تحت 0.13%).
import { test, expect } from '@playwright/test';
import { openProduct, prodOf, seed } from './design-kit.mjs';

const FONTS = seed('fonts.json').map((f) => ({ id: f.id, family: f.family, weight: f.weight }));
const W = 1200;

// صورة بألوان مختلفة في كل ركن: لو الزوم أو المكان اختلفوا، الفرق بيبان
const PIC = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><rect width="400" height="300" fill="#8E0A07"/><rect x="400" width="400" height="300" fill="#005642"/><rect y="300" width="400" height="300" fill="#D4AF37"/><rect x="400" y="300" width="400" height="300" fill="#2E2A1B"/></svg>');

// المستند: أول قالب على الوش، بعناصره زي ما القالب جابهم
function docOf(key) {
  const x = prodOf(key), tpl = (x.rows.templates || [])[0], area = x.rows.areas[0];
  return {
    doc: {
      v: 1, w: area.w_mm, h: area.h_mm, bg: tpl.bg || '#FFFFFF',
      // رسمة القالب تحت، وكلامه وأماكن صوره فوقها، واللي بيتحط على الكل آخر حاجة (زي applyTemplate في doc.js)
      objs: [
        ...(tpl.artwork ? [{ id: 'art', k: 'art', tpl: tpl.id, x: area.w_mm / 2, y: area.h_mm / 2, w: area.w_mm, h: area.h_mm }] : []),
        ...(tpl.elements || []).map((e, i) => ({ ...e, id: 'e' + i, t: e.t && typeof e.t === 'object' ? (e.t.ar || e.t.en || '') : e.t })),
        ...(tpl.artwork_over ? [{ id: 'over', k: 'art', tpl: tpl.id, over: true, x: area.w_mm / 2, y: area.h_mm / 2, w: area.w_mm, h: area.h_mm }] : []),
      ],
    },
    area: { w: area.w_mm, h: area.h_mm, shape: area.clip || 'rect' },
    tpl,
  };
}

/** يرسم المستند بالطريقتين في المتصفح، ويقارن البكسل — بيرجّع نسبة المختلف. */
async function diffOf(page, key, { doc: given = null, width = W } = {}) {
  const { doc, area, tpl } = docOf(key);
  const d = given || doc;
  // ١) اللي الصفحة بترسمه: الـSVG نفسه محطوط في الصفحة
  await page.evaluate(async ([d, area, tpl, width, pic]) => {
    const R = await import('/js/render.js'), S = await import('/js/raster.js');
    const fonts = window.__fonts || [];
    const svg = R.renderSvg(d, area, { art: (id, over) => (over ? tpl.artwork_over : tpl.artwork) || '', artBox: () => ({ w: tpl.size_w || 0, h: tpl.size_h || 0 }), fonts, photos: { 'asset-1': pic }, sizes: { 'asset-1': { w: 800, h: 600 } }, dir: 'rtl', prefix: 'cmp' });
    let holder = document.getElementById('cmp-svg');
    if (holder) holder.remove();
    holder = document.createElement('div');
    holder.id = 'cmp-svg';
    holder.style.cssText = `position:fixed;left:0;top:0;width:${width}px;z-index:99999;background:#fff`;
    holder.style.height = Math.round(width * (area.h / area.w)) + 'px';
    holder.innerHTML = svg;
    // الارتفاع بيتقرّب لبكسل كامل، والرسمة تتملا فيه بالظبط بدل ما تصغر شعرة
    holder.firstElementChild.setAttribute('preserveAspectRatio', 'none');
    holder.firstElementChild.setAttribute('style', 'display:block;width:100%;height:100%');
    document.body.appendChild(holder);
    await S.loadFonts(S.paintPlan(d, area, { dpi: 72, fonts, art: () => '', photos: {} }));
    await document.fonts.ready;
  }, [d, area, tpl, width, PIC]);
  const shot = (await page.locator('#cmp-svg').screenshot()).toString('base64');
  // ٢) طريق ملف الطباعة بنفس المقاس، والمقارنة بكسل ببكسل
  return page.evaluate(async ([d, area, tpl, width, shot, pic]) => {
    const S = await import('/js/raster.js');
    const fonts = window.__fonts || [];
    const plan = S.paintPlan(d, area, { dpi: (width / area.w) * 25.4, fonts, art: (id, over) => (over ? tpl.artwork_over : tpl.artwork) || '', artBox: () => ({ w: tpl.size_w || 0, h: tpl.size_h || 0 }), photos: { 'asset-1': pic } });
    await S.loadFonts(plan);
    const pictures = await S.loadPictures(plan);
    if (S.missingPictures(plan, pictures).length) throw new Error('فيه صورة أو رسمة ماوصلتش لملف الطباعة');
    const b = document.createElement('canvas');
    b.width = plan.width; b.height = plan.height;
    // الاتنين على نفس الخلفية: الطباعة شفافة بره الشكل، والشاشة بيضا — من غير كده المقارنة بتحسب الشفافية فرق لون
    const gb = b.getContext('2d', { willReadFrequently: true });
    S.draw(b, plan, pictures);
    // الخلفية تحت الرسمة: الطباعة شفافة بره الشكل، والشاشة بيضا
    gb.globalCompositeOperation = 'destination-over';
    gb.fillStyle = '#fff'; gb.fillRect(0, 0, b.width, b.height);
    gb.globalCompositeOperation = 'source-over';
    const img = new Image();
    img.src = 'data:image/png;base64,' + shot;
    await img.decode();
    const a = document.createElement('canvas');
    a.width = plan.width; a.height = plan.height;
    const ga = a.getContext('2d', { willReadFrequently: true });
    ga.fillStyle = '#fff'; ga.fillRect(0, 0, a.width, a.height);
    ga.drawImage(img, 0, 0, plan.width, plan.height);
    const A = ga.getImageData(0, 0, plan.width, plan.height).data;
    const B = gb.getImageData(0, 0, plan.width, plan.height).data;
    // حافة ناعمة وقعت على نص بكسل مش فرق في الرسمة: البكسل مختلف لما لونه يبقى برّه كل ألوان المربع 3×3 اللي مكانه في الصورة التانية
    const PW = plan.width, PH = plan.height, total = PW * PH;
    const inside = (P, Q, x, y) => [0, 1, 2].every((c) => {
      let lo = 255, hi = 0;
      for (let v = Math.max(0, y - 1); v <= Math.min(PH - 1, y + 1); v += 1) for (let u = Math.max(0, x - 1); u <= Math.min(PW - 1, x + 1); u += 1) { const q = Q[(v * PW + u) * 4 + c]; if (q < lo) lo = q; if (q > hi) hi = q; }
      const at = P[(y * PW + x) * 4 + c];
      return at >= lo - 24 && at <= hi + 24;
    });
    let diff = 0;
    for (let y = 0; y < PH; y += 1) for (let x = 0; x < PW; x += 1) if (!inside(A, B, x, y) || !inside(B, A, x, y)) diff += 1;
    return { pct: (diff / total) * 100, w: plan.width, h: plan.height, total };
  }, [d, area, tpl, width, shot, PIC]);
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1900 });
  await openProduct(page, 'mug');
  await page.evaluate((f) => { window.__fonts = f; }, FONTS);
});

test('المج: نفس المستند بالطريقتين — فرق البكسل أقل من 0.5%', async ({ page }) => {
  const out = await diffOf(page, 'mug');
  expect(out.w).toBeGreaterThan(100);
  expect(out.pct, `فرق ${out.pct.toFixed(2)}% من ${out.total} بكسل`).toBeLessThan(0.5);
});

// كل منتج من الـ31 (كلهم ما عدا كتاب القصة وعلبة الشوكولاتة): أول قالب على أول وش
const PRODUCTS = seed('products.page.json').filter((p) => !['book', 'choc'].includes(p.key)).map((p) => p.key);
for (const key of PRODUCTS) {
  test(`${key}: أول قالب على أول وش — الشاشة والطباعة نفس البكسل`, async ({ page }) => {
    const out = await diffOf(page, key);
    expect(out.pct, `${key}: فرق ${out.pct.toFixed(2)}% من ${out.total} بكسل`).toBeLessThan(0.5);
  });
}

// وزيادة على المج: صورة بزوم وإزاحة، أشكال الإطار الأربعة، كلام مايل، وكلام على ٣ سطور بالعربي وبالإنجليزي
const extra = (kind) => {
  const x = prodOf('mug'), tpl = (x.rows.templates || [])[0], area = x.rows.areas[0];
  const base = { v: 1, w: area.w_mm, h: area.h_mm, bg: '#FFFFFF', objs: [] };
  if (kind.startsWith('shape-')) base.objs = [{ id: 'f', k: 'frame', p: 'asset-1', sh: kind.slice(6), x: 60, y: 45, w: 40, h: 40, a: 0 }];
  if (kind === 'photo-zoom') base.objs = [{ id: 'f', k: 'frame', p: 'asset-1', x: 60, y: 45, w: 40, h: 40, a: 0, zm: 2, px: 0.3, py: 0.7 }];
  if (kind === 'tilted') base.objs = [{ id: 't', k: 'text', t: 'كلام مايل', f: 'cairo', c: '#2E2A1B', z: 14, x: 100, y: 45, al: 'center', mw: 120, a: 12 }];
  if (kind === 'lines-ar') base.objs = [{ id: 't', k: 'text', t: 'سطر أول\nسطر تاني\nسطر تالت', f: 'cairo', c: '#005642', z: 14, x: 100, y: 45, al: 'center', mw: 120 }];
  if (kind === 'lines-en') base.objs = [{ id: 't', k: 'text', t: 'First line\nSecond line\nThird line', f: 'cairo', c: '#005642', z: 14, x: 100, y: 45, al: 'center', mw: 120 }];
  return base;
};
for (const kind of ['photo-zoom', 'shape-rect', 'shape-circle', 'shape-arch', 'shape-heart', 'tilted', 'lines-ar', 'lines-en']) {
  test(`المج — ${kind}: الشاشة والطباعة نفس البكسل`, async ({ page }) => {
    const out = await diffOf(page, 'mug', { doc: extra(kind) });
    expect(out.pct, `${kind}: فرق ${out.pct.toFixed(2)}%`).toBeLessThan(0.5);
  });
}
