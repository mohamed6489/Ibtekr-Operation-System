import { test, expect } from '@playwright/test';
import { LIVE, signIn, setup, MORE_2B, seed2b } from './tour-walk.mjs';
import { installSupabaseMock, DEV_PW } from './supabase-mock.mjs';
import { MKT_ID } from './mkt-mock.mjs';
import { auditScreen, openPage, clickTab, lists } from './ui-audit.mjs';

// Safwat 26 Dec (docs/superpowers/plans/2026-12-23-ui-rhythm.md decision 7), on his picture of «تفاصيل نشر الكامبين»: «شيك علي شكل الجدول ده
// غلط و كمان فيه جداول في السيستم فيها اسكرول بالعرض علي ابيض يعني اسكرول غلط ف ظبطه» — his picks «يدخل كله في الكارت» · «تاخد عرض الكارت» ·
// «رفيع على مجرى بيج». On a computer: a cut name no longer makes its column as wide as its whole text, a table takes its card's width (the
// 640px floor is gone), the campaign's publish table fits its card, and a table that does slide has the tabs' slim bar on a beige track.
test.beforeEach(() => { test.skip(LIVE, 'the mocked Supabase only'); });

const C1 = MKT_ID(1);
const HOOK = 'ريل 15 ثانية بالطول، 3 مشاهد في ورشة صاحب الحرفة وهو بيشتغل على المخدة المكرمية من أول الخيط لحد ما تبقى جاهزة على الكنبة في صالة هادية، والكاميرا قريبة من الإيدين والإضاءة نهار طبيعية دافية من الشباك';
const V = { id: 'V1', kind: 'فيديو', n: 1, size: '9:16', dur: 15, model: 'seedance-2.5', idea: 'ورشة', title: HOOK, caption: 'كابشن', img: C1 + '/gen-V1.png', approved: true, gen: 1,
  scenes: [{ text: 'a', img: C1 + '/gen-V1.png' }, { text: 'b' }, { text: 'c' }] };
const P = { id: 'P1', kind: 'بوست', n: 1, size: '1080x1350', model: 'seedream-5-pro', idea: 'كنبة', title: 'كنبة الشتا', caption: 'كابشن', img: C1 + '/gen-P1.png', approved: true, gen: 1 };
const STATE = { w: { goal: 'منتج جديد', idea: 'كولكشن الشتا', mediaTab: 'video', media: { video: { count: 1, size: '9:16', dur: 15, model: 'seedance-2.5', notes: '', use: [], ref: [] }, post: { count: 1, size: '1080x1350', model: 'seedream-5-pro', notes: '', use: [], ref: [] }, carousel: { count: 0, slides: 4, size: '1080x1350', model: 'seedream-5-pro', notes: '', use: [], ref: [] } }, extra: { count: 0, model: 'seedream-5-pro', notes: '', use: [], ref: [] } },
  pieces: [V, P] };

async function publishStep(page, width) {
  await page.setViewportSize({ width, height: 900 });
  const mock = await installSupabaseMock(page, { mktCampaigns: [{ id: C1, name: 'كولكشن الشتا', goal: 'منتج جديد', step: 4, state: STATE }], mktObjects: { [C1 + '/gen-V1.png']: { type: 'image/png' }, [C1 + '/gen-P1.png']: { type: 'image/png' } } });
  await page.goto('/');
  await page.fill('#lg-id', 'admin.dev@ibtekr.local'); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  await page.locator('.sidebar .nav-item[data-page="marketing"]').click();
  await page.locator('#pg-marketing [role=tab]', { hasText: 'إنشاء' }).click();
  await page.locator('#pg-marketing [data-mk-open="' + C1 + '"]').click();
  await expect(page.locator('#pg-marketing .wstepper .stp-cur')).toContainText('النشر والتحميل');
  return mock;
}
const look = (page) => page.locator('.cw-pub .scroll-x').evaluate((box) => {
  const t = box.querySelector('table'); const hr = t.tHead.rows[0]; const B = box.getBoundingClientRect();
  const row = [...t.tBodies[0].rows].find((r) => r.textContent.includes('فيديو'));
  const small = row.cells[1].querySelector('.prod small');
  return {
    over: box.scrollWidth - box.clientWidth, xs: box.getAttribute('data-xs'), heads: hr.cells.length,
    inside: [...hr.cells].every((c) => { const r = c.getBoundingClientRect(); return r.left >= B.left - 1 && r.right <= B.right + 1; }),
    art: Math.round(hr.cells[1].getBoundingClientRect().width),
    cut: small.scrollWidth > small.clientWidth, title: small.title,
    selW: t.style.getPropertyValue('--sel-w'), first: Math.round(hr.cells[0].getBoundingClientRect().width),
  };
});

for (const width of [1440, 1280, 1024]) {
  test('«تفاصيل نشر الكامبين» at ' + width + ': the seven columns sit in the card, a long description cut with «…»', async ({ page }) => {
    const mock = await publishStep(page, width);
    // read once the step is on the screen and drawn (a hidden box measures 0 — nothing to slide) and again a moment later
    await expect(page.locator('.cw-pub .scroll-x')).toBeVisible();
    await expect.poll(async () => { const x = await look(page); return x.heads === 7 && x.over <= 1 && x.inside; }).toBe(true);
    await page.waitForTimeout(500);
    const s = await look(page);
    expect(s.over).toBeLessThanOrEqual(1);
    expect(s.heads).toBe(7); expect(s.inside).toBe(true); expect(s.xs).toBeNull();
    expect(s.art).toBeLessThanOrEqual(300); // was as wide as the whole description (1,105px at 1440)
    expect(s.cut).toBe(true); expect(s.title).toBe(HOOK); // cut on the screen, whole on hover
    expect(s.selW).toBe(s.first + 'px'); // the name pinned right after the box column, as wide as it is now
    expect((await auditScreen(page)).filter((f) => f.rule === 'R7' || f.rule === 'R8')).toEqual([]);
    expect(mock.unhandled).toEqual([]);
  });
}

// the tables on the screen with their card's title and how far each slides
const slides = (page) => page.evaluate(() => [...document.querySelectorAll('main.content table')].filter((t) => t.getBoundingClientRect().width > 1).map((t) => {
  const box = t.closest('.scroll-x'); const card = t.closest('.card, section, .sec, .table-card'); const h = card && card.querySelector('h2, h3, .card-title');
  return { title: h ? h.textContent.replace(/\s+/g, ' ').trim() : '', over: box ? box.scrollWidth - box.clientWidth : 0 };
}));
test('a small table in a half-width card takes the card, it does not slide over nothing (1440)', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const mock = await setup(page, MORE_2B); seed2b(mock); await signIn(page);
  const seen = [];
  for (const [pid, tab, titles] of [['dashboard', null, ['المبتكرين المحتاجين متابعة']], ['vendors', 'نظرة عامة', ['أكتر مبتكرين مبيعات', 'المتأخرين', 'العقود اللي قربت تخلص']],
    ['accounts', 'نظرة عامة', ['المصروفات حسب النوع', 'الحسابات الفعلية']]]) {
    await openPage(page, pid);
    if (tab) { const t = ((await lists(page))[0] || []).find((x) => x.startsWith(tab)); expect(t, tab).toBeTruthy(); await clickTab(page, 0, t); }
    for (const title of titles) {
      await expect.poll(async () => (await slides(page)).some((x) => x.title.startsWith(title)), title).toBe(true);
      await page.waitForTimeout(400); // drawn with its rows
      const x = (await slides(page)).find((y) => y.title.startsWith(title)); expect(x.over, title).toBeLessThanOrEqual(1); seen.push(title);
    }
    expect((await auditScreen(page)).filter((f) => f.rule === 'R8'), pid).toEqual([]);
  }
  expect(seen).toHaveLength(6);
  expect(mock.unhandled).toEqual([]);
});

test('a table wider than its box: the slim bar on a beige track, green under the mouse; the box column measured again', async ({ page }) => {
  // opened as cards (a tablet's width), then a computer's: the box column's width is taken again (it was the CSS 44px)
  await page.setViewportSize({ width: 900, height: 900 });
  const mock = await setup(page, MORE_2B); seed2b(mock); await signIn(page);
  await page.locator('.sidebar .nav-item[data-page="accounts"]').click();
  await page.getByRole('tab', { name: /^الاشتراكات/ }).click();
  const box = page.locator('main.content .scroll-x:has(.subs-tbl)'); await expect(box).toBeVisible();
  await page.setViewportSize({ width: 1100, height: 900 });
  await expect.poll(() => box.evaluate((b) => b.scrollWidth - b.clientWidth)).toBeGreaterThan(40);
  await expect.poll(() => box.evaluate((b) => { const t = b.querySelector('table'); return t.style.getPropertyValue('--sel-w') === Math.round(t.tHead.rows[0].cells[0].getBoundingClientRect().width) + 'px'; })).toBe(true);
  const s = await box.evaluate((b) => ({ sw: getComputedStyle(b).scrollbarWidth, h: getComputedStyle(b, '::-webkit-scrollbar').height }));
  expect(s).toEqual({ sw: 'auto', h: '12px' }); // Chrome draws the box's own bar (a scrollbar-width there would turn it off)
  // the bar's track and thumb: the horizontal one only (a box that also scrolls down keeps its vertical bar)
  const rules = await page.evaluate(() => {
    const out = []; for (const sh of document.styleSheets) { let list; try { list = sh.cssRules; } catch (e) { continue; } const walk = (L) => { for (const r of L) { if (r.cssRules && !r.selectorText) walk(r.cssRules); else if (r.selectorText && r.selectorText.includes('.scroll-x') && r.selectorText.includes('::-webkit-scrollbar')) out.push([r.selectorText, r.style.backgroundColor, r.style.borderTopWidth]); } }; walk(list); }
    return out;
  });
  expect(rules.some(([sel, bg]) => sel.includes('-track:horizontal') && bg.includes('--color-bg-tint'))).toBe(true);
  expect(rules.some(([sel, , bw]) => sel.includes('-thumb:horizontal') && bw === '4px')).toBe(true);
  expect(rules.some(([sel, bg]) => sel.includes('-thumb:horizontal:hover') && bg.includes('--color-brand-default'))).toBe(true);
  expect(mock.unhandled).toEqual([]);
});
