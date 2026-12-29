// «اعمل تصميمك» › the popups of the team's tabs, by the system's own ruler (docs/superpowers/plans/2026-12-23-ui-rhythm.md) — ui-rhythm.spec.mjs
// measures the page and its tabs and leaves a popup out, and most of this page's work is in popups. On a computer (1440), an upright tablet
// (820) and a phone (390) each popup is opened by its own button and measured: one line one height, boxes apart and on one edge, nothing out
// to the side; and under 1024 what is pressed answers a 44px finger. Mocked Supabase only.
import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';
import { seedDesign } from './design-site.mjs';
import { audit } from './ui-audit.mjs';

test.beforeEach(() => { test.skip(LIVE, 'the mocked Supabase only'); });
test.describe.configure({ mode: 'parallel' });
const CTL = 'button, a.btn, .select, .date-field, .search-field, .input:not(textarea):not(input), input:not([type=checkbox]):not([type=radio]):not([type=hidden]):not([type=file]):not([type=range]):not([type=color]), select';
/** A control the popup's stuck foot is lying over is not beside the foot's buttons: only what answers at its own middle is measured. */
const seen = (sels) => { const m = document.querySelector('[data-ruler]'); m.querySelectorAll('[data-seen]').forEach((e) => e.removeAttribute('data-seen')); sels.forEach((s) => m.querySelectorAll(s).forEach((e) => { const r = e.getBoundingClientRect(), h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); if (h && (h === e || e.contains(h) || h.contains(e) && !h.matches('.modal-f, .modal'))) e.setAttribute('data-seen', ''); })); };
// a choice drawn as a card (its words and what it means under them) and a face of the design in the review (a picture you press) are not a line's controls
const NOT = '.da-face, .da-pick-i, .radio, .radio *, [role=radio], .opt, .chip, .chip *, .cb, .sw, [role=switch], [role=checkbox], [role=tab], .da-lk, [data-grip], .grip, .tag, .da-r, .da-p';
const SKIP = '.menu, [role=listbox], [role=menu], .dp, .cal, .toast, .busy, .da-stage, .da-frame, iframe, [data-sr-ui]';

/** What is pressed in the popup and does not answer 21px each side of its middle: another thing takes the finger, or it is smaller. */
function fingers() {
  const m = [...document.querySelectorAll('.modal')].at(-1); if (!m) return ['no popup'];
  const SEL = 'button, a[href], [role=tab], [role=switch], [role=checkbox], input[type=checkbox], input[type=radio], select', out = [];
  for (const e of m.querySelectorAll(SEL)) {
    if (e.closest('.da-stage, .da-frame, iframe') || (e.tagName === 'INPUT' && e.closest('label')) || e.disabled) continue;
    const r = e.getBoundingClientRect(), cs = getComputedStyle(e); if (r.width < 2 || r.height < 2 || cs.visibility === 'hidden' || Number(cs.opacity) < 0.05) continue;
    const x = r.left + r.width / 2, y = r.top + r.height / 2; if (x < 24 || x > innerWidth - 24 || y < 24 || y > innerHeight - 24) continue;
    const at = (a, b) => document.elementFromPoint(a, b), c = at(x, y); if (!c || !(c === e || e.contains(c))) continue; // under a stuck foot: the scroll brings it
    for (const [dx, dy] of [[0, -21], [0, 21], [-21, 0], [21, 0]]) { const h = at(x + dx, y + dy);
      if (!h || h === e || e.contains(h)) continue; const p = h.closest(SEL), size = dy ? r.height : r.width; if (size >= 43 && !p) continue;
      out.push((e.getAttribute('aria-label') || e.textContent || e.tagName).replace(/\s+/g, ' ').trim().slice(0, 30) + ' ' + Math.round(r.width) + '×' + Math.round(r.height) + ' ← ' + (dy ? (dy < 0 ? 'فوق' : 'تحت') : 'جنب') + ' ' + h.tagName.toLowerCase() + '.' + String(h.className.baseVal || h.className || '').split(' ')[0]); break; }
  }
  return out;
}

const PARTS = {
  products: async ({ page, P, M, tab, take, step }) => {
    await tab('المنتجات'); await P.locator('button.da-p', { hasText: 'المج السحري' }).click(); await take('المج · صفحة العميل', 1500);
    for (const t of [/الطباعة/, /القوالب/]) { await M().getByRole('tab', { name: t }).click(); await take('المج · ' + t.source, 700); }
    await M().getByRole('button', { name: 'معاينة على الموقع' }).click(); await take('معاينة على الموقع', 1500);
    await step.close(); await step.close(); await page.getByRole('button', { name: 'منتج للتصميم' }).first().click(); await take('منتج للتصميم');
    await M().locator('#ap-q').fill('شنطة'); await M().locator('.da-r', { hasText: 'شنطة قماش' }).click(); await take('منتج للتصميم · المنتج', 900);
    const next = () => M().getByRole('button', { name: 'التالي' }).click(); await next(); await take('منتج للتصميم · الطباعة', 700);
    await next(); await take('منتج للتصميم · الناقص', 500); await M().locator('.da-side input').first().fill('28'); await M().locator('.da-side input').nth(1).fill('36');
    for (const t of ['المقاس', 'القوالب', 'صفحة العميل', 'افتحه']) { await next().catch(() => null); await take('منتج للتصميم · ' + t, 1000); }
  },
  templates: async ({ page, P, M, tab, take, step }) => {
    await tab('القوالب'); await page.getByRole('button', { name: 'المناسبات والمواسم' }).click(); await take('المناسبات'); await M().getByRole('button', { name: 'مناسبة جديدة' }).click(); await take('مناسبة جديدة'); await step.close(); await step.close();
    await P.locator('.da-t').first().locator('button.da-tp').click(); await take('تعديل القالب', 900); await M().locator('#er-art').click(); await take('رسمة القالب', 2500); await step.close(); await step.close();
    await page.getByRole('button', { name: 'إضافة قالب' }).first().click(); await take('إضافة قالب', 700);
  },
  rest: async ({ page, P, M, tab, take, step }) => {
    await tab('إضافة خطوط جديدة'); await page.getByRole('button', { name: 'خط جديد' }).first().click(); await take('خط جديد'); await step.close();
    await tab('الإعدادات'); await P.getByRole('tab', { name: 'الفريق والرسايل' }).click(); await page.waitForTimeout(300); const as = P.getByRole('button', { name: /شوف الصفحة|شوفها/ }).first(); if (await as.count()) { await as.click(); await take('الصفحة زي ما الفريق شايفها'); await step.close(); }
    await tab('تصميمات العملاء'); await P.getByRole('button', { name: 'راجعه' }).first().click(); await take('المراجعة', 2500); await step.close();
  },
};

for (const S of [{ name: 'computer 1440', viewport: { width: 1440, height: 900 } }, { name: 'tablet 820', viewport: { width: 820, height: 1180 }, touch: true }, { name: 'phone 390', viewport: { width: 390, height: 844 }, touch: true }]) {
  test.describe(S.name, () => {
    test.use({ viewport: S.viewport, hasTouch: !!S.touch, isMobile: !!S.touch });
    for (const [part, run] of Object.entries(PARTS)) test('every popup keeps the layout rules — ' + part, async ({ page }) => {
      test.setTimeout(100000); page.setDefaultTimeout(6000); const mock = await installSupabaseMock(page); await seedDesign(page, mock);
      await page.goto('/'); await page.fill('#lg-id', 'admin.dev@ibtekr.local'); await page.fill('#lg-pw', DEV_PW); await page.getByRole('button', { name: 'دخول', exact: true }).click(); await expect(page.locator('#root')).toBeVisible();
      await page.evaluate(() => { location.hash = 'design'; }); const P = page.locator('#pg-design'), M = () => page.locator('.modal').last(), res = []; await expect(P.locator('[role=tab]').first()).toBeVisible();
      const tab = async (t) => { await P.locator('[role=tablist]').first().getByRole('tab', { name: new RegExp('^' + t) }).click(); await page.waitForTimeout(400); };
      const take = async (where, wait = 400) => {
        await expect(M()).toBeVisible(); await page.waitForTimeout(wait); await page.evaluate(() => { document.querySelectorAll('[data-ruler]').forEach((e) => e.removeAttribute('data-ruler')); [...document.querySelectorAll('.modal')].at(-1).setAttribute('data-ruler', ''); });
        await page.evaluate(seen, CTL.split(', ')); for (const f of await page.evaluate(audit, { root: '[data-ruler]', skip: SKIP, notCtl: NOT, ctl: CTL.split(', ').map((x) => x + '[data-seen]').join(', ') })) res.push(f.rule + ' · ' + where + ' · ' + f.where + ' — ' + f.what);
        if (S.touch) for (const f of await page.evaluate(fingers)) res.push('44 · ' + where + ' · ' + f);
        if (process.env.LOOK) await page.screenshot({ path: process.env.LOOK + '/' + part + '-' + S.viewport.width + '-' + String(shots++).padStart(2, '0') + '.png' });
      }; let shots = 0;
      const step = { close: async () => { const n = await page.locator('.modal').count(); await M().locator('.modal-h button').last().click(); await expect.poll(() => page.locator('.modal').count()).toBeLessThan(n).catch(async () => { await M().getByRole('button', { name: /من غير حفظ|سيبه|اخرج/ }).first().click(); await expect.poll(() => page.locator('.modal').count()).toBeLessThan(n); }); await page.waitForTimeout(200); } };
      await run({ page, P, M, tab, take, step }); const uniq = [...new Set(res)];
      expect(uniq, uniq.join('\n')).toEqual([]); expect(mock.unhandled).toEqual([]);
    });
  });
}
