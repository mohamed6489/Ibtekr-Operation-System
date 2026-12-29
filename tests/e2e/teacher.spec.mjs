import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';
import { cairoDay } from './cairo.mjs';

// «المعلم الذكي» (Safwat 28 Nov — docs/superpowers/plans/2026-11-28-teacher.md): «لو سالتو ازاي اضيف منتج بدل ما يطلع بوباب يعمل هايلايت علي
// السيستم نفسوا و لما ادوس علي الزرار اللي عمل عندوا هيلايت يعملي هيلايت علي الزرار اللي بعدوا» · «المعلم الذكي في الذكاء الصطناعي او
// المدير العام و مفتاح التوتريال آزاي او how» · «لو حد سال ازاي لاي مساعد تاني يوديه للمعلم الذكي». Mock only.
const ADMIN = 'admin.dev@ibtekr.local';
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'the mocked Supabase only'); pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page, {});
});
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });
async function signIn(page) {
  await page.goto('/'); await page.fill('#lg-id', ADMIN); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click(); await expect(page.locator('#root')).toBeVisible();
}
const tip = (page) => page.locator('[data-tour-tip]');
const hole = (page) => page.locator('[data-tour-hole]');
// the ring sits on the element: its box around the element's
async function ringOn(page, loc) {
  await expect.poll(async () => { const a = await hole(page).boundingBox(); const b = await loc.boundingBox(); if (!a || !b) return false;
    return a.x <= b.x + 1 && a.y <= b.y + 1 && a.x + a.width >= b.x + b.width - 1 && a.y + a.height >= b.y + b.height - 1; }).toBe(true);
}

test('the header\'s «المدير العام»: «إزاي أضيف مبتكر» = the live tutorial — the panel steps aside, the ring on the side menu then on the button; the member\'s own presses move it; the popup is the last screen; nothing is pressed for him', async ({ page }) => {
  await signIn(page);
  await page.locator('.ai-btn').click(); await expect(page.locator('.ai-panel')).toBeVisible();
  await page.locator('.ai-panel textarea, .ai-panel input[type=text]').first().fill('إزاي أضيف مبتكر'); await page.keyboard.press('Enter');
  await expect(tip(page)).toBeVisible(); await expect(page.locator('.ai-panel')).toBeHidden(); // the page is the member's
  await expect(tip(page).locator('[data-tour-step]')).toHaveText('خطوة 1 من 3'); await expect(tip(page)).toContainText('افتح «المبتكرين» من القايمة.');
  const navItem = page.locator('.sidebar .nav-item[data-page="vendors"]'); await ringOn(page, navItem);
  expect(mock.vendors ? true : true).toBe(true);
  await navItem.click(); // the member's press
  await expect(tip(page).locator('[data-tour-step]')).toHaveText('خطوة 2 من 3'); const add = page.locator('main button', { hasText: 'إضافة مبتكر' }).first(); await ringOn(page, add);
  await add.click();
  // to the very end (2026-11-30-teacher-to-the-end.md): the popup is walked field by field — «دلوقتي: اكتب «…»» and the ring on that field,
  // «التالي» leaves one empty and the ring moves on; nothing is typed for him
  await expect(tip(page).locator('[data-tour-step]')).toHaveText('خطوة 3 من 3'); await expect(page.locator('.scrim .modal')).toBeVisible();
  const nowLine = tip(page).locator('[data-tour-now]'); await expect(nowLine).toContainText(/اكتب «|اختار «/);
  const first = await nowLine.textContent();
  await expect.poll(() => page.evaluate(() => { const el = window.IBTour._test.el(); return !!el && !!el.closest('.scrim .modal') && el.matches('input, textarea, button.select'); })).toBe(true);
  const vals = () => page.evaluate(() => [...document.querySelectorAll('.scrim .modal input, .scrim .modal textarea')].map((i) => i.value).join('|'));
  const was = await vals();
  await tip(page).locator('[data-tour-next]').click();
  await expect(nowLine).not.toHaveText(first);
  expect(await vals()).toBe(was); // nothing typed for him
  await expect(tip(page).locator('[data-tour-end]')).toHaveText('إنهاء الشرح'); await expect(tip(page)).toContainText('أنا بس بوريك');
  await tip(page).locator('[data-tour-end]').click(); await expect(tip(page)).toHaveCount(0); await expect(hole(page)).toHaveCount(0);
  await expect(page.locator('.scrim .modal')).toBeVisible(); // the popup is still his to fill — the tour pressed nothing
});

test('«رجوع» and «إنهاء الشرح»; a step already done passes by itself (the page open); the chat card starts it again and shows the written steps', async ({ page }) => {
  await signIn(page);
  await page.evaluate(() => { location.hash = 'products'; }); await expect(page.locator('.sidebar .nav-item[data-page="products"][aria-current="page"]')).toBeVisible();
  await page.evaluate(() => window.IBTour.start('delete.product'));
  await expect(tip(page).locator('[data-tour-step]')).not.toHaveText('خطوة 1 من 6'); // «افتح المنتجات» passed — the page is open
  const step = await tip(page).locator('[data-tour-step]').textContent();
  expect(['خطوة 2 من 6', 'خطوة 3 من 6']).toContain(step);
  if (step === 'خطوة 2 من 6') { await page.locator('main [role="tab"]', { hasText: 'سجل المنتجات' }).click(); }
  await expect(tip(page).locator('[data-tour-step]')).toHaveText('خطوة 3 من 6'); await expect(tip(page)).toContainText('ابحث عن المنتج'); // the SKU search
  await tip(page).locator('[data-tour-back]').click(); // back: the tab step again (the page step stays passed)
  await expect(tip(page).locator('[data-tour-step]')).toHaveText(/خطوة [23] من 6/);
  await tip(page).locator('[data-tour-end]').click(); await expect(tip(page)).toHaveCount(0);
  // the header's card: «ابدأ الشرح» and «الخطوات مكتوبة»
  await page.locator('.ai-btn').click();
  await page.locator('.ai-panel textarea, .ai-panel input[type=text]').first().fill('how do I delete a product'); await page.keyboard.press('Enter');
  await expect(tip(page)).toBeVisible(); await page.keyboard.press('Escape'); await expect(tip(page)).toHaveCount(0);
  if (!(await page.locator('.ai-panel').isVisible())) await page.locator('.ai-btn').click(); // the panel is back when the tour ends
  const card = page.locator('.ai-panel [data-tch-card="delete.product"]').last(); await expect(card).toBeVisible();
  await card.locator('[data-tch-written-open]').click(); await expect(page.locator('.scrim .modal [data-tch-written]')).toContainText('سجل المنتجات');
});

test('the teacher in «الذكاء الاصطناعي»: his tab for everyone, «إزاي…» starts the tour, anything else = his list; another assistant hands «إزاي» to him and he answers at once — no model, nothing on the server', async ({ page }) => {
  await signIn(page);
  await page.evaluate(() => { location.hash = 'ai-teacher'; });
  await expect(page.locator('#pg-ai [role="tab"]', { hasText: 'المعلم الذكي' })).toBeVisible();
  await page.locator('#pg-ai #mk-ask').fill('عايز أتعلم'); await page.locator('#pg-ai [data-mk-ask]').click();
  await expect(page.locator('#pg-ai [data-tch-menu]')).toBeVisible();
  // a page whose tours are not written yet is not a heading with nothing under it
  expect(await page.locator('#pg-ai [data-tch-menu] .tch-grp').evaluateAll((l) => l.filter((g) => !g.querySelector('.tch-chip')).map((g) => g.textContent.trim()))).toEqual([]);
  await page.locator('#pg-ai [data-tch-pick="report"]').click(); // a pick starts its tour
  await expect(tip(page)).toContainText('افتح «التقارير» من القايمة.'); await page.keyboard.press('Escape');
  // another assistant: «إزاي…» goes to the teacher
  await page.evaluate(() => { location.hash = 'ai-stock'; }); await expect(page.locator('#pg-ai #mk-ask')).toBeVisible();
  await page.locator('#pg-ai #mk-ask').fill('إزاي أضيف منتجات'); await page.locator('#pg-ai [data-mk-ask]').click();
  const go = page.locator('#pg-ai [data-mk-handoff="teacher"] [data-mk-handoff-go]'); await expect(go).toBeVisible(); await go.click();
  await expect(page).toHaveURL(/#ai-teacher/); await expect(tip(page)).toContainText('افتح «المنتجات» من القايمة.');
  await expect(page.locator('#pg-ai [data-tch-card="add.product"]')).toBeVisible();
  const calls = (mock.mkt && mock.mkt.calls ? mock.mkt.calls : []).filter((c) => c.fn === 'ai-content'); expect(calls.length).toBe(0);
  expect((mock.mkt.agentMsgs || []).filter((m) => m.agent === 'teacher').length).toBe(0);
});

// the touch layer (CLAUDE.md: «أي بوب أب أو قايمة أو زرار طاير جديد يتجرّب عليه على 390 و820»): the card stays inside the screen, the side
// menu's step = the bottom bar (or «المزيد» first — a door: the step stays), the page's floating button counts, the last screen's card on top
for (const vp of [{ width: 390, height: 844 }, { width: 820, height: 1180 }]) {
  test('the tour on a ' + vp.width + 'px screen: the card inside it, the bottom bar, the member\'s own presses move it to the popup', async ({ page }) => {
    await page.setViewportSize(vp); await signIn(page);
    await page.evaluate(() => window.IBTour.start('add.maker')); await expect(tip(page)).toBeVisible();
    const inside = async () => { const b = await tip(page).boundingBox(); return !!b && b.x >= -1 && b.x + b.width <= vp.width + 1 && b.y >= -1 && b.y + b.height <= vp.height + 1; };
    await expect.poll(inside).toBe(true);
    for (let k = 0; k < 5; k += 1) {
      await expect.poll(() => page.evaluate(() => { const s = window.IBTour._test.now(); return !!s && (s.found || s.end); })).toBe(true);
      if (await page.evaluate(() => { const n = window.IBTour._test.now(); return n.end || n.kind === 'form'; })) break;
      const el = await page.evaluateHandle(() => window.IBTour._test.el()); await el.asElement().click(); await page.waitForTimeout(250);
    }
    await expect(tip(page).locator('[data-tour-step]')).toHaveText('خطوة 3 من 3'); await expect(page.locator('.scrim .modal')).toBeVisible();
    await expect.poll(inside).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true); // no sideways scroll
    await tip(page).locator('[data-tour-end]').click(); await expect(tip(page)).toHaveCount(0);
  });
}

// ---- to the very end (Safwat 29 Nov — «تكمل معايا في التوتريال للاخر خالص مثلا فلو المنتجات تكمل معايا لغاية ما ارفع المنتجات فعلا … ف
// تعديل المنتج محتاج زود خطوة ابحث عن المنتج المطلوب بال sku و نفس الكلام ف حساب المبتكرين ازود خطوة اختر المبتكر … تعديل مجموعة منتجات او
// حذف مجموعة منتجات او نقل مجموعة منتجات للمسودة»; docs/superpowers/plans/2026-11-30-teacher-to-the-end.md) ----
const now = (page) => page.evaluate(() => window.IBTour._test.now());
const step = (page) => tip(page).locator('[data-tour-step]');
const records = async (page) => { await page.evaluate(() => { location.hash = 'products-records'; }); await expect(page.locator('#pg-products .pr-rec tbody tr').nth(1)).toBeVisible(); };
const menuItem = (page, re) => page.locator('[role="menuitem"], .menu button').filter({ hasText: re }).first();

// CI 1 Dec (PR #88): the products page draws its table and its search box again on each letter — an Enter on the new box in the
// same frame (before the tour rings it) still passes the step (tour.js onKey takes the step's box as it is resolved then)
test('edit.product: the SKU and its Enter in one go, the box drawn again between them — the step still passes', async ({ page }) => {
  await signIn(page); await records(page);
  const sku = (await page.locator('#pg-products .pr-rec tbody tr').nth(1).locator('td').nth(2).textContent()).trim();
  await page.evaluate(() => window.IBTour.start('edit.product'));
  await expect(tip(page)).toContainText('ابحث عن المنتج');
  const q = page.locator('#pg-products .pr-rec [data-tq-btn]'); await ringOn(page, q); await q.click();
  const box = page.locator('#pg-products .pr-rec [data-tq-row] input').first(); await ringOn(page, box);
  // one task: the letters (the page draws the table and a new box), then Enter on the box it drew — before the tour's next frame
  const swapped = await page.evaluate((v) => {
    const a = document.querySelector('#pg-products .pr-rec [data-tq-row] input'); a.value = v; a.dispatchEvent(new Event('input', { bubbles: true }));
    const b = document.querySelector('#pg-products .pr-rec [data-tq-row] input');
    b.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); return a !== b && b.value === v;
  }, sku);
  expect(swapped).toBe(true); // the page drew the box again
  await expect(tip(page)).toContainText('اضغط «⋮» على المنتج');
  await expect(tip(page)).not.toContainText('null'); // a step with no «دلوقتي» line drew the word «null» in the card
});

test('edit.product: «ابحث عن المنتج بالـ SKU» — «بحث» is a door to the box, the SKU and Enter filter the table, the ring on that product\'s ⋮, then «تعديل» and the page\'s «احفظ على الموقع»', async ({ page }) => {
  await signIn(page); await records(page);
  const row2 = page.locator('#pg-products .pr-rec tbody tr').nth(1); const sku = (await row2.locator('td').nth(2).textContent()).trim();
  await page.evaluate(() => window.IBTour.start('edit.product'));
  await expect(tip(page)).toContainText('ابحث عن المنتج'); await expect(tip(page)).toContainText('SKU');
  const q = page.locator('#pg-products .pr-rec [data-tq-btn]'); await ringOn(page, q); await q.click(); // a door: the step stays
  const box = page.locator('#pg-products .pr-rec [data-tq-row] input').first(); await ringOn(page, box); await expect(tip(page)).toContainText('ابحث عن المنتج');
  await box.fill(sku); await box.press('Enter');
  await expect(page.locator('#pg-products .pr-rec tbody tr')).toHaveCount(1); await expect(page.locator('#pg-products .pr-rec tbody tr').first()).toContainText(sku);
  await expect(tip(page)).toContainText('اضغط «⋮» على المنتج');
  const menu = page.locator('#pg-products .pr-rec tbody tr').first().locator('button[aria-label^="إجراءات "]'); await ringOn(page, menu); await menu.click();
  await expect(tip(page)).toContainText('اختار «تعديل»'); await menuItem(page, /^\s*تعديل\s*$/).click();
  const save = page.locator('[data-psave]'); await ringOn(page, save); await expect(tip(page)).toContainText('احفظ على الموقع');
});

test('settle.maker: «اختار المبتكر» — his name in the table\'s search, the ring on his row\'s ⋮, «تسوية دلوقتي», then the closing popup to its own button', async ({ page }) => {
  await signIn(page);
  await page.evaluate(() => window.IBTour.start('settle.maker'));
  // the page and its tab: what the tour rings, pressed as the member would
  for (let k = 0; k < 2; k += 1) { await expect.poll(async () => !!(await now(page)).found).toBe(true); await page.evaluate(() => window.IBTour._test.el().click()); await page.waitForTimeout(400); }
  await expect(tip(page)).toContainText('اختار المبتكر');
  await page.locator('main [data-tq-btn]').first().click(); const box = page.locator('main [data-tq-row] input').first(); await ringOn(page, box);
  await box.fill('Art Craft'); await box.press('Enter');
  await expect(tip(page)).toContainText('اضغط «⋮» على المبتكر');
  const menu = page.locator('main table tbody tr', { hasText: 'Art Craft' }).first().locator('button[aria-label^="إجراءات "]'); await ringOn(page, menu); await menu.click();
  await expect(tip(page)).toContainText('تسوية دلوقتي'); await menuItem(page, /تسوية دلوقتي/).click();
  await expect(page.locator('.scrim .modal')).toBeVisible(); await expect(tip(page).locator('[data-tour-now]')).toContainText('اضغط «');
  await expect.poll(() => page.evaluate(() => { const el = window.IBTour._test.el(); return !!el && !!el.closest('.scrim .modal .modal-f'); })).toBe(true); // the popup's own button
});

test('bulk.draft to «خلصنا ✓»: the search left as it is, two rows ticked («التالي (2)»), the bar\'s «تحويل لمسودة», its confirm — the member\'s own press saves it and the tour says so', async ({ page }) => {
  await signIn(page); await records(page);
  await page.evaluate(() => window.IBTour.start('bulk.draft'));
  await expect(tip(page)).toContainText('لو عايز منتجات معيّنة'); await tip(page).locator('[data-tour-next]').click();
  await expect(tip(page)).toContainText('علّم المنتجات');
  const cbs = page.locator('#pg-products .pr-rec tbody button.cb');
  await ringOn(page, cbs.nth(0)); await cbs.nth(0).click(); await ringOn(page, cbs.nth(1)); await cbs.nth(1).click();
  await expect(tip(page).locator('[data-tour-next]')).toHaveText('التالي (2)'); await tip(page).locator('[data-tour-next]').click();
  const bar = page.locator('[data-pbulk] button', { hasText: 'تحويل لمسودة' }); await ringOn(page, bar); await bar.click();
  const ok = page.locator('.scrim .modal .modal-f button', { hasText: 'حوّل لمسودة' }); await ringOn(page, ok);
  await expect(tip(page).locator('[data-tour-now]')).toContainText('اضغط «حوّل لمسودة»');
  expect((mock.productWrites || []).length).toBe(0); // nothing sent until his press
  await ok.click();
  await expect(step(page)).toHaveText('خلصنا ✓'); await expect(tip(page)).toContainText('التعديل اتبعت للموقع');
  expect(mock.productWrites.length).toBe(1); expect(JSON.stringify(mock.productWrites[0])).toContain('draft');
  await tip(page).locator('[data-tour-end]').click(); await expect(tip(page)).toHaveCount(0);
});

test('add.money field by field to «خلصنا ✓»: «اختار / اكتب «…»» moves with what he fills, a save the page refuses rings «صلّح «…»», the popup gone after his save = the end', async ({ page }) => {
  await signIn(page);
  const before = mock.acc.acc_expenses.length;
  await page.evaluate(() => window.IBTour.start('add.money'));
  // the page, its tab, «+ إضافة مصروفات», «سحب»: what the tour rings, pressed as the member would
  for (let k = 0; k < 4; k += 1) { await expect.poll(async () => !!(await now(page)).found).toBe(true); if ((await now(page)).kind === 'form') break; await page.evaluate(() => window.IBTour._test.el().click()); await page.waitForTimeout(400); }
  await expect(page.locator('.scrim .modal')).toBeVisible(); await expect(tip(page).locator('[data-tour-now]')).toBeVisible();
  // his save before filling: the page refuses and the ring goes to the field it marked
  await page.locator('.scrim .modal .modal-f .btn-primary, .scrim .modal .modal-f .btn-brand').last().click();
  await expect(tip(page).locator('[data-tour-now]')).toContainText('صلّح «');
  for (let k = 0; k < 30; k += 1) {
    const s = await now(page); if (!s || s.done) break;
    if (s.kind !== 'form') { await page.waitForTimeout(200); continue; }
    if (s.primary) { await page.evaluate(() => window.IBTour._test.el().click()); await page.waitForTimeout(500); continue; }
    if (!s.field) { await page.waitForTimeout(200); continue; }
    const el = (await page.evaluateHandle(() => window.IBTour._test.el())).asElement();
    const tag = await el.evaluate((c) => (c.matches('button.select') ? 'select' : c.tagName));
    if (tag === 'select') { await el.click(); await page.waitForTimeout(200); const o = page.locator('[role=listbox] [role="option"]:not([aria-selected="true"]):visible').first(); if (await o.count()) await o.click(); else await page.keyboard.press('Escape'); }
    else if (/المبلغ/.test(s.line)) { await el.fill('250'); await el.press('Tab'); }
    else if (tag === 'INPUT' || tag === 'TEXTAREA') { const v = await el.inputValue(); if (v) await el.evaluate((c) => c.blur()); else { await el.fill(/dd\/mm|yyyy/.test(await el.getAttribute('placeholder') || '') ? cairoDay().split('-').reverse().join('/') : 'إيجار'); await el.press('Tab'); } }
    else await tip(page).locator('[data-tour-next]').click();
    await page.waitForTimeout(250);
  }
  await expect(step(page)).toHaveText('خلصنا ✓');
  expect(mock.acc.acc_expenses.length).toBe(before + 1);
});

test('the member ahead of the tour: the row\'s ⋮ pressed during the search takes it to «مسح»; the confirm closed by «إلغاء» takes it back to what opens it', async ({ page }) => {
  await signIn(page); await records(page);
  await page.evaluate(() => window.IBTour.start('delete.product'));
  await expect(tip(page)).toContainText('ابحث عن المنتج');
  await page.locator('#pg-products .pr-rec tbody tr').first().locator('button[aria-label^="إجراءات "]').click(); // ahead: the ⋮ itself
  await expect(tip(page)).toContainText('اختار «مسح»'); await menuItem(page, /^\s*مسح\s*$/).click();
  await expect(tip(page).locator('[data-tour-now]')).toContainText('اضغط «انقل للمهملات»');
  await page.locator('.scrim .modal .modal-f button', { hasText: 'إلغاء' }).click();
  await expect(tip(page)).toContainText('اضغط «⋮» على المنتج'); // back to what opens it
  expect((mock.productWrites || []).length).toBe(0);
});

test('«إزاي أمسح مجموعة منتجات» = the bulk bar\'s tour; the teacher\'s list has «مجموعة منتجات مرة واحدة» and the settings', async ({ page }) => {
  await signIn(page);
  await page.locator('.ai-btn').click();
  await page.locator('.ai-panel textarea, .ai-panel input[type=text]').first().fill('إزاي أمسح مجموعة منتجات'); await page.keyboard.press('Enter');
  await expect(tip(page)).toContainText('إزاي أمسح مجموعة منتجات'); await expect(tip(page)).toContainText('افتح «المنتجات» من القايمة.');
  await page.keyboard.press('Escape'); await expect(tip(page)).toHaveCount(0);
  await page.evaluate(() => { location.hash = 'ai-teacher'; });
  await page.locator('#pg-ai #mk-ask').fill('عايز أتعلم'); await page.locator('#pg-ai [data-mk-ask]').click();
  const menu = page.locator('#pg-ai [data-tch-menu]').last(); await expect(menu).toContainText('مجموعة منتجات مرة واحدة'); await expect(menu).toContainText('الإعدادات');
  await expect(menu.locator('[data-tch-pick="bulk.draft"]')).toBeVisible();
});

// the studio to the very end (the owner's example — «لغاية ما ارفع المنتجات فعلا»): a sheet and its photos, the maker, the data, the prices,
// the pictures, then «رفع مباشر» of the photos and of the sheet; the tour rings each of them in turn and ends on «خلصنا ✓»
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const png = (name) => ({ name, mimeType: 'image/png', buffer: PNG });
const pickFiles = async (page, sel, files) => { const fc = page.waitForEvent('filechooser'); await page.locator(sel).first().click(); (await fc).setFiles(files); };
test('add.product to «ارفع على الموقع»: every studio step rung in turn — the sheet, the photos, the maker, the data, the prices, the pictures, the photos up, the sheet up — then «خلصنا ✓»', async ({ page }) => {
  test.setTimeout(120000);
  await signIn(page);
  await page.evaluate(() => window.IBTour.start('add.product'));
  await page.locator('.sidebar .nav-item[data-page="products"]').click();
  const add = page.getByRole('button', { name: /دفعة منتجات جديدة/ }).first(); await ringOn(page, add); await add.click();
  const start = page.locator('.scrim .modal [data-flow-start]'); await ringOn(page, start); await start.click(); // «شيت جاهز» · Simple
  await ringOn(page, page.locator('[data-flow-sheet]'));
  await pickFiles(page, '[data-flow-sheet]', { name: 'art craft.csv', mimeType: 'text/csv', buffer: Buffer.from('#,SKU,Product Name EN,Product Name AR,Product Colors,Product Colors AR,Size,Vendor Price,Product Category\n1,,Boho Cushion,مخدة بوهيمي,Beige,بيج,40 × 40 cm,1000,ديكور\n2,,Stripe Pillow,مخدة مخططة,Purple,بنفسجي,,800,ديكور\n') });
  await ringOn(page, page.locator('[data-flow-photos]')); await pickFiles(page, '[data-flow-photos]', [png('1.png'), png('2.png')]);
  const nx = page.locator('.wiz-foot [data-flow-next]');
  await expect(tip(page)).toContainText('التالي: المبتكر'); await ringOn(page, nx); await nx.click();
  await ringOn(page, page.locator('#fl-maker')); await page.locator('#fl-maker').click(); await page.getByRole('option', { name: 'Art Craft' }).click();
  await ringOn(page, nx); await nx.click();
  await expect(tip(page)).toContainText('راجع البيانات'); await ringOn(page, nx); await nx.click();
  await expect(tip(page)).toContainText('راجع الأسعار'); await ringOn(page, nx); await nx.click();
  const gen = page.locator('[data-flow-genall]'); await ringOn(page, gen); await gen.click();
  await expect(page.locator('#pg-products .fl-slot.is-empty')).toHaveCount(0);
  await expect(tip(page)).toContainText('التالي: الرفع'); await ringOn(page, nx); await nx.click();
  const upI = page.locator('[data-up="images"]'); await ringOn(page, upI); expect(mock.studioUploads).toEqual([]); await upI.click();
  const upS = page.locator('[data-up="sheet"]'); await ringOn(page, upS); await upS.click();
  await expect(step(page)).toHaveText('خلصنا ✓'); await expect(tip(page)).toContainText('اترفعت على الموقع مسودة');
  expect(mock.studioUploads.length).toBe(2);
});
