// «اعمل تصميمك» › the team's own tabs in the real page (docs/superpowers/plans/2026-12-23-design-editor.md §5, decisions 45–52): نظرة عامة ·
// المنتجات · القوالب · إضافة خطوط جديدة · الإعدادات, «معاينة على الموقع» and «اكتب بالذكاء الاصطناعي». Each is worked by its own buttons to its
// end, and what left the page is read back (the RPC the server gets — supabase/tests/rls_design_admin.sql runs the same calls on Postgres).
// The customer's page inside the popups is the repo's own design/, at its own address. Mocked Supabase only.
import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';
import { designSite, seedSetup } from './design-site.mjs';
import { cairoDay } from './cairo.mjs';
import { near, pngOf, shown } from './png.mjs';

let mock = null, errors = [], quiet = null;
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'the mocked Supabase only');
  errors = []; quiet = null; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' && /design|Refused|Content Security/i.test(m.text() + ((m.location() || {}).url || '')) && !(quiet && quiet.test(m.text()))) errors.push(m.text() + ' ' + ((m.location() || {}).url || '')); });
  mock = await installSupabaseMock(page); await seedSetup(mock); await designSite(page);
});
test.afterEach(() => { if (LIVE) return; expect(errors).toEqual([]); expect(mock.unhandled).toEqual([]); });

const P = (page) => page.locator('#pg-design'), M = (page) => page.locator('.modal').last(), T = (page, name) => P(page).locator('[role=tablist]').first().getByRole('tab', { name, exact: true }), btn = (at, name, exact = true) => at.getByRole('button', { name, exact });
const calls = (fn) => mock.design.calls.filter((c) => c.fn === fn), last = (fn) => calls(fn).at(-1), row = (woo) => mock.design.setup.design_products.find((p) => p.product_id === woo), toast = (page, text) => expect(page.locator('.toast').filter({ hasText: text }).last()).toBeVisible();
async function open(page, tab = 'home', who = 'admin') {
  await page.goto('/'); await page.fill('#lg-id', who + '.dev@ibtekr.local'); await page.fill('#lg-pw', DEV_PW); await btn(page, 'دخول').click(); await expect(page.locator('#root')).toBeVisible();
  await page.evaluate((x) => { location.hash = 'design-' + x; }, tab); await expect(P(page).locator('[role=tab]').first()).toBeVisible();
}
/** The customer's page inside a box of ours. */
const his = (page, box) => page.frameLocator(box + ' iframe');
/** A real press inside a page that is drawn smaller than it is (our boxes scale the frame): Playwright leaves the scale out, so the point is worked out here, frame by frame. */
async function press(page, frames, target) {
  let x = 0, y = 0, k = 1; await expect(target).toBeVisible();
  for (const f of frames) { const [a, b, s] = await f.evaluate((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.width / e.offsetWidth]; }); x += a * k; y += b * k; k *= s; }
  const [a, b] = await target.evaluate((e) => { e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }); await page.mouse.click(x + a * k, y + b * k);
}
const picture = async (page, w = 1200, h = 527, colour = '#C0392B') => ({ name: 'ورد وذكريات.png', mimeType: 'image/png', buffer: Buffer.from(await page.evaluate(([w, h, c]) => { const k = document.createElement('canvas'); k.width = w; k.height = h; const g = k.getContext('2d'); g.fillStyle = '#FFF7EF'; g.fillRect(0, 0, w, h); g.fillStyle = c; g.beginPath(); g.arc(w / 2, h / 2, h / 4, 0, 7); g.fill(); return k.toDataURL('image/png').split(',')[1]; }, [w, h, colour]), 'base64') });
const font = (file = 'marhey-600-arabic.woff2') => readFileSync(new URL('../../app/fonts/design/' + file, import.meta.url));

test('نظرة عامة: the period’s numbers with what each is out of, what waits now opens its place, and a read that failed is asked for once', async ({ page }) => {
  const S = mock.design.setup, cush = row(9203); S.design_areas.filter((a) => a.design_product_id === cush.id).forEach((a) => { a.w_mm = null; });
  // one season ahead, whatever the day: the library's own dates are real ones («رمضان والعيد» from 20 January 2027)
  S.design_occasions.forEach((o, i) => Object.assign(o, i ? { starts_on: null, ends_on: null } : { starts_on: cairoDay(20), ends_on: cairoDay(40) })); const season = S.design_occasions[0].name_ar;
  await open(page); const k = (t) => P(page).locator('.cards .card').filter({ hasText: t });
  await expect(k('تصميمات اتعملت')).toContainText('96'); await expect(k('تصميمات اتعملت')).toContainText('من 240 فتحوا الصفحة');
  await expect(k('بقت أوردر')).toContainText('25% من التصميمات'); await expect(k('المبيعات')).toContainText('10,240'); await expect(k('المبيعات')).toContainText('الأوردر في المتوسط 465 ج.م'); await expect(k('احتاجت تعديل')).toContainText('13% من الأوردرات');
  await expect(P(page).locator('.da-fun li')).toHaveText([/فتح الصفحة.*240/, /بدأ يصمّم.*96.*40%/, /عاين.*60.*63%/, /ضاف للسلة.*31.*52%/, /طلب.*24.*77%/]); await expect(P(page)).toContainText('أكتر ناس بتقف بين «فتح الصفحة» و«بدأ يصمّم».');
  await expect(P(page).locator('.da-best li').first()).toContainText('المج السحري'); await expect(P(page).locator('.da-best li').first()).toContainText('35%'); await expect(P(page).locator('.da-top-i')).toHaveCount(6); await expect(P(page).locator('.da-top-i svg').first()).toBeVisible();
  const todo = P(page).locator('.da-todo li'); await expect(todo).toHaveText([/منتج ناقصه بيانات/, new RegExp(season + ' هيبدأ')]);
  await btn(todo.nth(1), 'شوفها').click(); await expect(T(page, 'القوالب')).toHaveAttribute('aria-selected', 'true'); await expect(P(page).locator('.da-seg .chip[aria-pressed=true]')).toContainText(season);
  await T(page, 'نظرة عامة').click(); await btn(todo.nth(0), 'كمّلهم').click(); await expect(P(page).locator('tbody tr')).toHaveCount(1); await expect(P(page).locator('tbody tr')).toContainText('خدادية بالاسم');
  expect(calls('design_numbers')).toHaveLength(1); // coming back to the tab asks nothing again
  // the numbers do not come: said once, and nothing goes round asking
  quiet = /500/; let asked = 0; await page.route('**/rpc/design_numbers', (r) => { asked++; return r.fulfill({ status: 500, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"message":"down"}' }); });
  await T(page, 'نظرة عامة').click(); await P(page).locator('.da-sh button').first().click(); await page.locator('.dp .presets [role=radio]', { hasText: 'آخر 7 أيام' }).click(); await btn(page.locator('.dp'), 'تحديث').click();
  await expect(P(page)).toContainText('الأرقام ماتحمّلتش'); await page.waitForTimeout(1200); expect(asked).toBe(1);
});

test('المنتجات: open and close with a word before it closes, what is missing opens its own field, and one leaves the page without leaving the store', async ({ page }) => {
  const cush = row(9203); mock.design.setup.design_areas.filter((a) => a.design_product_id === cush.id).forEach((a) => { a.w_mm = null; });
  await open(page, 'products'); const rows = P(page).locator('tbody tr'), chip = (t) => P(page).locator('.da-seg .chip').filter({ hasText: t }), sw = (n) => P(page).getByRole('switch', { name: 'مفتوح للعملاء: ' + n });
  await expect(rows).toHaveCount(8); await expect(P(page).locator('.da-seg .chip')).toHaveText([/الكل\s*8/, /مفتوح\s*2/, /ناقصه بيانات\s*1/, /مقفول\s*5/]);
  await sw('المج السحري').click(); await expect(M(page)).toContainText('زرار «ابدأ التصميم» هيختفي من صفحته'); await btn(M(page), 'اقفله').click(); await toast(page, '«المج السحري» اتقفل'); expect(last('design_product_set')).toMatchObject({ p_id: row(9201).id, p_what: 'off' }); await expect(sw('المج السحري')).toHaveAttribute('aria-checked', 'false');
  await sw('كوسترات').click(); await toast(page, '«كوسترات» اتفتح للعملاء'); expect(last('design_product_set')).toMatchObject({ p_id: row(9207).id, p_what: 'on' });
  await rows.filter({ hasText: 'خدادية بالاسم' }).getByRole('button', { name: /ناقص مقاس الطباعة/ }).click(); await expect(M(page).getByRole('tab', { name: /الطباعة \(ناقص\)/ })).toHaveAttribute('aria-selected', 'true'); await expect(M(page).locator('#ps-w')).toHaveAttribute('aria-invalid', 'true'); await expect(M(page)).toContainText('اكتب العرض'); await btn(M(page), 'إغلاق').click();
  await btn(rows.filter({ hasText: 'لوح محفور' }), 'إجراءات لوح محفور').click(); await page.getByRole('menuitem', { name: 'شيله من التصميم' }).click(); await expect(M(page)).toContainText('المنتج نفسه بيفضل على الموقع'); await btn(M(page), 'شيله').click(); await expect(rows).toHaveCount(7); expect(last('design_product_set')).toMatchObject({ p_id: row(9208).id, p_what: 'drop' });
  await chip('مفتوح').click(); await expect(rows).toHaveCount(2);
});

test('one product: his page runs beside the settings and follows them, the size is saved in millimetres, and leaving asks first', async ({ page }) => {
  test.setTimeout(60000); await open(page, 'products'); const go = () => P(page).locator('button.da-p', { hasText: 'المج السحري' }).click(), m = M(page), live = his(page, '.da-live'), tool = (t) => m.getByRole('switch', { name: t, exact: true });
  await go(); await expect(btn(live, 'عاين المج')).toBeVisible(); const bg = live.locator('[data-tab=bg]'); await expect(bg).toBeVisible(); await expect(btn(live, 'بلالين')).toBeVisible();
  await expect(btn(m, 'احفظ')).toBeDisabled(); await tool('لون الخلفية').click(); await expect(bg).toHaveCount(0); await expect(btn(m, 'احفظ')).toBeEnabled();
  await btn(m, 'English').click(); await expect(live.locator('[data-tab=tpl]')).toHaveText('Templates');
  await m.getByRole('tab', { name: 'الطباعة' }).click(); await m.locator('#ps-w').fill('18'); await m.locator('#ps-w').press('Tab'); await expect(m.locator('.da-rect-t')).toContainText('18'); await expect(m.getByRole('radio', { name: /2126 × 1063 بيكسل/ })).toBeVisible();
  await m.getByRole('tab', { name: /القوالب/ }).click(); const tiles = m.locator('.da-tl'), on = m.locator('.da-tl[aria-checked=true]'), had = await on.count(); expect(had).toBeGreaterThan(0); await on.first().click(); await expect(on).toHaveCount(had - 1); await expect(m.locator('.da-tp-h [role=status]')).toContainText('اخترت'); await expect(tiles.first().locator('svg').first()).toBeVisible();
  await btn(m, 'إغلاق').click(); await expect(M(page)).toContainText('غيّرت في «المج السحري» ولسه ماحفظتش.'); await btn(M(page), 'احفظ').click(); await toast(page, '«المج السحري» اتحفظ');
  const p = last('design_product_save').p, a = mock.design.setup; expect(p).toMatchObject({ product_id: 9201, active: true, shape: 'full', print: 'print', file: 'pdf', dpi: 300, mug: true, tools: ['tpl', 'photo', 'text'] }); expect(p.areas.map((x) => [x.side, x.w_mm, x.h_mm])).toEqual([['wrap', 180, 90]]); expect(p.templates).toHaveLength(had - 1); expect(a.design_products.filter((x) => x.product_id === 9201)).toHaveLength(1);
  await go(); await expect(tool('لون الخلفية')).toHaveAttribute('aria-checked', 'false'); await tool('كلام').click(); await btn(m, 'إغلاق').click(); await btn(M(page), 'تجاهل التغييرات').click(); await expect(page.locator('.modal')).toHaveCount(0); expect(calls('design_product_save')).toHaveLength(1);
});

/** A file as the team picks it: a plain picture of a product, `c` on white. */
const file = (c, w = 300, h = 400, [x0, y0, x1, y1] = [.25, .1, .75, .92]) => ({ name: 'product.png', mimeType: 'image/png', buffer: pngOf(w, h, (x, y) => (x > w * x0 && x < w * x1 && y > h * y0 && y < h * y1 ? c : [255, 255, 255])) });
const keep = async (page, name) => { if (process.env.SHOTS_DIR) { await page.waitForTimeout(700); await page.screenshot({ path: process.env.SHOTS_DIR + '/' + name + '.png' }); } };

test('«الطباعة»: a mug turns as our own mug in its photographs, or on a picture of its own; the numbers turn with it, and what it is goes with it', async ({ page }) => {
  test.setTimeout(60000); await open(page, 'products'); const go = () => P(page).locator('button.da-p', { hasText: 'المج السحري' }).click(), m = M(page), cup = m.locator('.da-spin canvas'), GREEN = [40, 120, 80];
  await go(); await m.getByRole('tab', { name: 'الطباعة' }).click(); await expect(m.getByRole('switch', { name: 'المنتج بيلف' })).toHaveAttribute('aria-checked', 'true'); await expect(cup).toHaveCount(1); await expect(m.locator('.da-spin .da-if-w')).toBeHidden(); await expect(m.locator('.da-body')).toBeVisible();
  await expect.poll(async () => { const [on, off] = await shown(cup, [.5, .55], [.03, .1]); return near(on, off, 12); }).toBe(false); await keep(page, 'print-mug'); const was = (await cup.screenshot()).toString('base64');
  await expect(m.locator('.da-spin-h')).toHaveText('لفّه بإيدك'); const b = await cup.boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await page.mouse.move(b.x + b.width / 2 + 130, b.y + b.height / 2, { steps: 5 }); await page.mouse.up(); await expect(m.locator('.da-spin-h')).toHaveClass(/gone/); expect((await cup.screenshot()).toString('base64')).not.toBe(was);
  await expect(m.locator('#ps-r')).toHaveCount(0); await m.locator('#ps-file').setInputFiles(file(GREEN)); await expect(m.locator('#ps-r')).toBeVisible(); const all = Number(await m.locator('#ps-r').inputValue()); expect(all).toBeGreaterThan(20.4); // its own picture: how far it is all the way round is worked out, until it is measured
  await expect.poll(async () => near((await shown(cup, [.5, .93]))[0], GREEN, 60) || near((await shown(cup, [.5, .88]))[0], GREEN, 60)).toBe(true); await keep(page, 'print-round'); await m.locator('#ps-r').fill('26'); await m.locator('#ps-r').press('Tab'); await btn(m, 'احفظ').click(); await toast(page, '«المج السحري» اتحفظ');
  let p = last('design_product_save').p; expect(p).toMatchObject({ mug: true, turn: { around: 260 } }); expect('draw' in p).toBe(false); expect(p.turn.box).toHaveLength(4); expect(p.areas[0].pic).toMatch(/^design-lib:products\//);
  await go(); await m.getByRole('tab', { name: 'الطباعة' }).click(); await expect(m.locator('#ps-r')).toHaveValue('26'); await btn(m, 'الصورة الأصلية').click(); await expect(m.locator('#ps-r')).toHaveCount(0); await expect(cup).toHaveCount(1); await btn(m, 'احفظ').click(); await toast(page, '«المج السحري» اتحفظ'); p = last('design_product_save').p; expect(p).toMatchObject({ mug: true, draw: 'magic', turn: null }); expect(p.areas[0].pic ?? null).toBe(null);
});

test('«العميل بيشوفه إزاي؟»: the AI preview is picked for a product, says what it does, and stays with it', async ({ page }) => {
  await open(page, 'products'); const go = () => P(page).locator('button.da-p', { hasText: 'المج السحري' }).click(), m = M(page), how = m.locator('.field', { hasText: 'العميل بيشوفه إزاي؟' }).last();
  await go(); await m.getByRole('tab', { name: 'الطباعة' }).click(); await expect(how).toContainText('على المنتج وهو بيلف'); await expect(how).toContainText('من غير ذكاء اصطناعي');
  await m.locator('#ps-ai').click(); await page.getByRole('option', { name: 'معاينة بالذكاء الاصطناعي' }).click(); await expect(how).toContainText('«شوفه بالذكاء الاصطناعي»'); await m.locator('#ps-ai').scrollIntoViewIfNeeded(); await keep(page, 'print-ai');
  await btn(m, 'احفظ').click(); await toast(page, '«المج السحري» اتحفظ'); expect(last('design_product_save').p.ai).toBe(true);
  await go(); await m.getByRole('tab', { name: 'الطباعة' }).click(); await expect(how).toContainText('«شوفه بالذكاء الاصطناعي»');
});

test('a shirt: a colour with a picture of its own and a second place to print; the page beside them wears it, and all of it is kept', async ({ page }) => {
  test.setTimeout(60000); await open(page, 'products'); await P(page).locator('button.da-p', { hasText: 'تيشيرت مطبوع' }).click(); const m = M(page), live = his(page, '.da-live'), RED = [170, 30, 40], GREY = [150, 150, 150], BLUE = [40, 60, 130], wears = async (c) => { const i = live.locator('.board .thing > img').first(); await expect(i).toHaveCount(1); return near(await i.evaluate(async (e) => { await e.decode(); const k = document.createElement('canvas'); k.width = k.height = 100; const g = k.getContext('2d'); g.drawImage(e, 0, 0, 100, 100); return [...g.getImageData(50, 88, 1, 1).data].slice(0, 3); }), c, 12); }; // our box draws his page smaller, so the picture itself is read
  await expect(m.locator('.da-cols li')).toHaveCount(6); await m.getByRole('tab', { name: 'الطباعة' }).click(); await m.locator('#ps-file').setInputFiles(file(GREY)); await expect(m.locator('.da-area img')).toHaveAttribute('src', /^data:/);
  await m.locator('.da-ps-t .chip', { hasText: 'الضهر' }).click(); await m.locator('#ps-file').setInputFiles(file(BLUE)); await expect(m.locator('.da-shot[aria-pressed=true]')).toHaveCount(1); await m.locator('.da-rect').press('ArrowDown');
  await m.getByRole('tab', { name: 'صفحة العميل' }).click(); await expect.poll(() => wears(GREY)).toBe(true); await m.locator('#op-f0').setInputFiles(file(RED)); await expect(m.locator('.da-cols li').first().locator('.da-shot.on img')).toBeVisible(); await expect.poll(() => wears(RED)).toBe(true); expect(await live.locator('.board > .m').evaluate((e) => e.scrollHeight - e.clientHeight)).toBeLessThanOrEqual(1); await keep(page, 'shirt-red'); // white is what it starts on, and white is this picture now
  await btn(m, 'احفظ').click(); await toast(page, '«تيشيرت مطبوع» اتحفظ'); const p = last('design_product_save').p, lib = mock.design.lib, own = /^design-lib:products\/[a-z0-9-]+\.(webp|png)$/;
  expect(p.areas.map((a) => [a.side, own.test(a.pic), a.w_mm, a.h_mm])).toEqual([['front', true, 280, 360], ['back', true, 280, 360]]); expect(new Set(p.areas.map((a) => a.pic)).size).toBe(2); p.areas.forEach((a) => expect([a.img_x, a.img_y, a.img_w, a.img_h].every((v) => v >= 0 && v <= 1)).toBe(true)); expect(p.areas[1].img_y).toBeGreaterThan(p.areas[0].img_y);
  const c = p.fields.find((f) => f.key === 'color').choices; expect(c.map((x) => !!x.pic)).toEqual([true, false, false, false, false, false]); expect(c[0]).toMatchObject({ value: '#FFFFFF', ar: 'أبيض' }); expect(c[0].pic).toMatch(own); expect([...p.areas.map((a) => a.pic), c[0].pic].every((x) => lib[x.slice(11)].length > 200)).toBe(true); expect(p.fields.map((f) => f.key)).toEqual(['color', 'who', 'size', 'back']);
});

test('«أسئلة خطوة بخطوة» on a new product: a name, a photo and a choice, answered on its own picture, and kept as places of one print', async ({ page }) => {
  test.setTimeout(75000); await open(page, 'products'); await btn(page, 'منتج للتصميم').first().click(); const m = M(page), next = btn(m, 'التالي'), live = his(page, '.da-live');
  await m.locator('#ap-q').fill('مريلة'); await m.locator('.da-r', { hasText: 'مريلة مطبخ' }).click(); await next.click(); await m.locator('#ps-file').setInputFiles(file([30, 60, 50])); await m.locator('#ps-w').fill('20'); await m.locator('#ps-h').fill('26'); await m.locator('#ps-h').press('Tab'); await expect(m.locator('.da-rect')).toBeVisible(); await next.click(); await next.click();
  await m.locator('#sh-form').click(); await expect(m.locator('#as-t0')).toBeVisible(); await m.locator('#as-t0').fill('اسم الطباخ'); await m.locator('#as-t1').fill('صورته'); await m.locator('#as-k1').click(); await page.getByRole('option', { name: 'صورة', exact: true }).click();
  await btn(m, 'سؤال').click(); await expect(m.locator('#as-t2')).toBeFocused(); await m.locator('#as-t2').fill('شاطر في إيه؟'); await m.locator('#as-k2').click(); await page.getByRole('option', { name: 'اختيارات' }).click(); await m.locator('#as-o2').fill('محاشي، حلويات'); await m.locator('#as-o2').press('Tab');
  // the customer's page beside them: the first question, and the name lands on the product itself
  await expect(live.locator('.quiz')).toContainText('اسم الطباخ'); await live.locator('.quiz .q-in').first().fill('منى'); await expect(live.locator('.quiz .thing text').first()).toContainText('منى'); await keep(page, 'asks');
  await next.click(); await btn(m, 'افتحه للعملاء').click(); await expect(m).toContainText('«مريلة مطبخ» اتفتح للعملاء'); const p = last('design_product_save').p;
  expect(p).toMatchObject({ product_id: 9302, active: true, shape: 'steps', tools: [], fields: [] }); expect(p.areas.map((a) => [a.question.ar, a.question.kind, a.question.need, a.w_mm, a.h_mm])).toEqual([['اسم الطباخ', 'text', true, 200, 260], ['صورته', 'photo', false, 200, 260], ['شاطر في إيه؟', 'choice', false, 200, 260]]);
  expect(p.areas.map((a) => a.question.on ?? null)).toEqual([null, p.areas[0].side, p.areas[0].side]); expect(p.areas[2].question.choices.map((c) => c.ar)).toEqual(['محاشي', 'حلويات']); expect(p.areas[0]).toMatchObject({ pic_dark: true }); expect(new Set(p.areas.map((a) => a.pic)).size).toBe(1);
});

test('«منتج للتصميم»: one of the store’s, step by step to «افتحه للعملاء» — the picture is kept with us and the size is asked for', async ({ page }) => {
  test.setTimeout(60000); await open(page, 'products'); await btn(page, 'منتج للتصميم').first().click(); const m = M(page), next = btn(m, 'التالي');
  await expect(next).toBeDisabled(); await m.locator('#ap-q').fill('مج'); await expect(m.locator('.da-r').filter({ hasText: 'المج السحري' })).toContainText('موجود، افتحه'); // what is here already is not added twice
  await m.locator('#ap-q').fill('شنطة'); await m.locator('.da-r', { hasText: 'شنطة قماش' }).click(); await expect(m.locator('.da-fig img')).toBeVisible(); await next.click();
  await next.click(); await expect(m).toContainText('اكتب العرض'); await expect(m.locator('#ps-w')).toBeFocused(); await m.locator('#ps-w').fill('28'); await m.locator('#ps-h').fill('٣٦'); await m.locator('#ps-h').press('Tab'); await expect(m.locator('.da-rect')).toBeVisible();
  await m.getByRole('radio', { name: /PNG شفاف للقماش/ }).check({ force: true }); await next.click(); await expect(m).toContainText('على مقاس الطباعة اللي كتبته'); await expect(m).toContainText('عرض 28'); const picked = await m.locator('.da-tl[aria-checked=true]').count(); await next.click();
  await expect(m.locator('#sh-full')).toHaveAttribute('aria-checked', 'true'); await expect(btn(his(page, '.da-live'), 'عاين التصميم')).toBeVisible(); await next.click();
  await expect(m).toContainText('جرّبها كأنك العميل'); await btn(m, 'افتحه للعملاء').click(); await expect(m).toContainText('«شنطة قماش» اتفتح للعملاء'); await expect(m).toContainText('لو ملف التصميم متركّب هناك');
  const p = last('design_product_save').p; expect(p).toMatchObject({ product_id: 9301, active: true, shape: 'full', print: 'print', file: 'png', dpi: 300, tools: ['tpl', 'photo', 'text', 'bg'], fields: [] }); expect(p.templates).toHaveLength(picked);
  expect(p.areas).toHaveLength(1); const a = p.areas[0]; expect(a).toMatchObject({ side: 'front', w_mm: 280, h_mm: 360 }); expect([a.img_x, a.img_y, a.img_w, a.img_h].every((v) => v >= 0 && v <= 1)).toBe(true); expect(a.pic).toMatch(/^(design-lib:products\/|https:\/\/ibtekr\.club\/)/); if (a.pic.startsWith('design-lib:')) expect(mock.design.lib[a.pic.slice(11)].length).toBeGreaterThan(500);
  await btn(m, 'تمام').click(); await expect(P(page).locator('tbody tr').first()).toContainText('شنطة قماش'); await expect(P(page).locator('tbody tr').first()).toContainText('جديد');
});

test('«معاينة على الموقع»: the store’s page in both languages, «ابدأ التصميم» opens his page over it, and the design goes to the cart with its number', async ({ page }) => {
  test.setTimeout(60000); await open(page, 'products'); await btn(P(page).locator('tbody tr').filter({ hasText: 'المج السحري' }), 'معاينة').click(); const m = M(page), site = his(page, '.da-site'), pop = site.frameLocator('.pop iframe');
  await expect(site.locator('h1')).toHaveText('المج السحري'); await expect(site.locator('.go')).toHaveText('ابدأ التصميم'); await expect(site.locator('.price b')).toContainText('420'); await expect(m).toContainText('زي ما هي باينة للعميل على ibtekr.club');
  await btn(m, 'English').click(); await expect(site.locator('h1')).toHaveText('Magic mug'); await expect(site.locator('.go')).toHaveText('Start designing'); await btn(m, 'عربي').click(); await expect(site.locator('h1')).toHaveText('المج السحري');
  await site.locator('.go').click(); await expect(btn(pop, 'عاين المج')).toBeVisible(); const at = [page.locator('.da-site iframe'), site.locator('.pop iframe')], tpl = (n) => pop.locator(`.tp[aria-label="${n}"]`), check = pop.locator('.pv input[type=checkbox]');
  // it stops where the settings stop it: a template with its photo place empty is not bought, and the page says why
  await press(page, at, tpl('بلالين')); await expect(tpl('بلالين')).toHaveAttribute('aria-pressed', 'true'); await press(page, at, btn(pop, 'عاين المج')); await expect(pop.locator('.pv .note.bad p')).toHaveText(['مكان صورة لسه فاضي']); await expect(pop.locator('.pv .mustn')).toHaveText('صلّح اللي بالأحمر الأول، وبعدها ضيفه للسلة.'); await expect(check).toHaveCount(0);
  await press(page, at, btn(pop, 'ارجع عدّل')); await press(page, at, tpl('اسمك بالكليم')); await expect(tpl('اسمك بالكليم')).toHaveAttribute('aria-pressed', 'true'); await press(page, at, btn(pop, 'عاين المج')); await press(page, at, check); await expect(check).toBeChecked(); await press(page, at, pop.getByRole('button', { name: /أضف للسلة/ }));
  await expect(site.locator('.side')).toContainText('D-1001'); await expect(site.locator('.side')).toContainText('المج السحري'); await expect(site.locator('.pop')).toHaveCount(0); await btn(site.locator('.side'), 'كمّل تسوق').click();
  await site.locator('.go').click(); await expect(btn(pop, 'عاين المج')).toBeVisible(); await site.locator('.pop .x').click(); await expect(site.locator('.pop')).toHaveClass(/away/); // «رجوع للمنتج» keeps the design as it is
  await btn(m, 'تمام').click(); expect(calls('design_product_save')).toEqual([]); // nothing of it is kept
  // from the head of the page: any product that is ready, open to the customers or not
  await btn(page, 'معاينة على الموقع').first().click(); await expect(site.locator('h1')).toHaveText('المج السحري'); await M(page).locator('#sv-p').click(); await page.getByRole('option', { name: 'خدادية بالاسم' }).click(); await expect(site.locator('h1')).toHaveText('خدادية بالاسم');
});

const card = (page, name) => P(page).locator('.da-t').filter({ has: page.locator('.da-t-h b', { hasText: name }) }), menu = async (page, at, label, item) => { await btn(at, 'إجراءات ' + label).click(); await page.getByRole('menuitem', { name: item, exact: true }).click(); };
const tplRow = (name) => mock.design.setup.design_templates.find((t) => t.name_ar === name && !t.gone);

test('«معاينة على الموقع»: the design page’s own editor arrives after its first word, and the product is still drawn', async ({ page }) => {
  await page.route('**/js/studio.js', async (r) => { await new Promise((ok) => setTimeout(ok, 1500)); await r.fallback(); }); // a slow network: js/frame.js there has answered the hello already
  await open(page, 'products'); await btn(P(page).locator('tbody tr').filter({ hasText: 'المج السحري' }), 'معاينة').click(); const site = his(page, '.da-site');
  await expect(site.locator('.go')).toBeVisible(); await site.locator('.go').evaluate((e) => e.click()); await expect(btn(site.frameLocator('.pop iframe'), 'عاين المج')).toBeVisible();
});

test('«منتج للتصميم» opened before the store’s products arrived: the list fills by itself, with what was typed kept', async ({ page }) => {
  await open(page, 'products'); await page.waitForFunction(() => window.IBProducts.state() === 'ready'); await page.evaluate(() => { const P = window.IBProducts; window.__p = [P.state, P.list]; P.state = () => 'loading'; P.list = () => []; });
  await btn(page, 'منتج للتصميم').first().click(); const m = M(page); await expect(m).toContainText('بنحمّل منتجات الموقع'); await m.locator('#ap-q').fill('شنطة');
  const say = (state) => page.evaluate((x) => { const P = window.IBProducts; if (x) P.state = () => x; else [P.state, P.list] = window.__p; document.dispatchEvent(new CustomEvent('ib:products', { detail: {} })); }, state);
  await say('error'); await expect(m).toContainText('منتجات الموقع ماتحمّلتش'); await expect(btn(m, 'جرّب تاني')).toBeVisible();
  await say(''); await expect(m.locator('.da-r').filter({ hasText: 'شنطة قماش' })).toBeVisible(); await expect(m.locator('#ap-q')).toHaveValue('شنطة');
});

test('no product is open: the page does not say it is running until one is', async ({ page }) => {
  mock.design.setup.design_products.forEach((p) => { p.active = false; }); await open(page, 'products'); await expect(P(page).locator('.da-title')).toContainText('مفيش منتج مفتوح');
  await P(page).locator('tbody tr').filter({ hasText: 'المج السحري' }).getByRole('switch').click(); await expect(P(page).locator('.da-title')).toContainText('شغّالة');
});

test('no product at all: the page says what to do first', async ({ page }) => {
  mock.design.setup.design_products.length = 0; await open(page, 'products'); await expect(P(page)).toContainText('لسه مفيش منتجات بتتصمم'); await expect(P(page)).not.toContainText('اختار حالة تانية');
});

test('ops: a new product shows them the templates to choose from, and not a button for a template they may not save', async ({ page }) => {
  await open(page, 'products', 'ops'); await btn(page, 'منتج للتصميم').first().click(); const m = M(page), next = btn(m, 'التالي');
  await m.locator('#ap-q').fill('شنطة'); await m.locator('.da-r', { hasText: 'شنطة قماش' }).click(); await next.click(); await m.locator('#ps-w').fill('28'); await m.locator('#ps-h').fill('36'); await next.click();
  await expect(m).toContainText('على مقاس الطباعة اللي كتبته'); await expect(m.locator('.da-tl').first()).toBeVisible(); await expect(m.locator('#tp-new')).toHaveCount(0);
});

test('«إضافة قالب» from a drawing: what is missing is asked for, it is built on the customer’s own page, and it is saved with its drawing, its words and its places', async ({ page }) => {
  test.setTimeout(60000); await open(page, 'ready'); await btn(page, 'إضافة قالب').first().click(); const m = page.locator('.modal').first(), next = m.locator('[data-next]'), his1 = his(page, '.da-hold'), tab = (k) => his1.locator(`[data-tab=${k}]`);
  await next.click(); await expect(m).toContainText('اختار منتج واحد على الأقل'); await expect(m).toContainText('ارفع الرسمة الأول'); await expect(m.locator('#pr-q')).toBeFocused();
  await m.locator('#pr-q').fill('المج السحري'); await m.locator('#pr-q').press('Enter'); await expect(m.locator('.da-prc .chip')).toHaveText(['المج السحري']); await m.locator('#nr-f').setInputFiles(await picture(page)); await expect(m.locator('.da-upl img')).toBeVisible(); await expect(m.locator('.da-upl b')).toHaveText('ورد وذكريات.png');
  await m.locator('#pr-q').fill('لوح محفور'); await expect(m.locator('.da-pr', { hasText: 'لوح محفور' })).toBeDisabled(); // an engraved board takes another kind of template
  await next.click(); await expect(m).toContainText('ابني القالب في نفس صفحة العميل'); await next.click(); await expect(m).toContainText('افتح صفحة التصميم وابني القالب، وبعدها كمّل');
  await btn(m, 'افتح صفحة التصميم').click(); await expect(tab('art')).toBeVisible(); await expect(his1.locator('.board svg image')).toHaveCount(1); // the drawing is on the print area already
  await tab('frame').click(); await his1.locator('[data-place=circle]').click(); await tab('text').click(); await btn(his1, 'ضيف كلام').click(); await his1.locator('.panel textarea').first().fill('ذكرياتنا'); await his1.getByLabel('نفس الكلام بالإنجليزي').fill('Our memories');
  await btn(his1, 'المعاينة').click(); await expect(his1.locator('.pv h1')).toHaveText('العميل هيبدأ من الشكل ده'); await btn(his1, 'احفظ الرسمة').click(); await expect(m).toContainText('الرسمة جاهزة'); await expect(m.locator('.da-look-s svg[role=img]')).toContainText('ذكرياتنا');
  await next.click(); await btn(m, 'احفظه وأظهره').click(); await expect(m).toContainText('اكتب الاسم'); await expect(m).toContainText('اختار مناسبة واحدة على الأقل'); await expect(m.locator('#er-n')).toBeFocused(); expect(calls('design_template_save')).toHaveLength(0);
  await m.locator('#er-n').fill('ورد وذكريات'); await m.locator('#er-e').fill('Roses'); await btn(m, 'عيد ميلاد').click(); await btn(m, 'احفظه وأظهره').click(); await toast(page, '«ورد وذكريات» ظهر للعملاء');
  const p = last('design_template_save').p; expect(p).toMatchObject({ name_ar: 'ورد وذكريات', name_en: 'Roses', products: [row(9201).id], on: true, pinned: false, art: { w: 2000, h: 878 } }); expect(p.id).toBeUndefined(); expect(p.occasions).toHaveLength(1); expect(p.art.path).toMatch(/^templates\/[\w-]+\.webp$/); expect(mock.design.lib[p.art.path].length).toBeGreaterThan(1000);
  expect(p.doc).toMatchObject({ w: 205, h: 90 }); expect(p.doc.objs.map((o) => o.k)).toEqual(['frame', 'text']); expect(p.doc.objs[0]).toMatchObject({ sh: 'circle' }); expect(p.doc.objs[1].t).toEqual({ ar: 'ذكرياتنا', en: 'Our memories' }); expect(JSON.stringify(p.doc)).not.toContain('data:');
  await expect(P(page).locator('.da-t').first()).toContainText('ورد وذكريات'); await expect(P(page).locator('.da-t').first()).toHaveClass(/fresh/); await expect(P(page).locator('.da-t').first().locator('.da-tp svg[role=img]')).toBeVisible();
});

test('a template: hiding and showing it is asked about, it is pinned, copied, deleted, and edited with its drawing left as it is', async ({ page }) => {
  test.setTimeout(60000); await open(page, 'ready'); const name = 'بلالين', c = card(page, name).first(), all = Number((await P(page).locator('.da-seg .chip').first().innerText()).match(/\d+/)[0]); await expect(c).toBeVisible(); const id = await c.getAttribute('data-t');
  await c.getByRole('switch').click(); await expect(M(page)).toContainText('العميل الجديد مش هيشوفه. التصميمات اللي اتعملت منه بتفضل زي ما هي.'); await btn(M(page), 'اخفيه').click(); await toast(page, '«بلالين» اختفى من عند العملاء'); expect(last('design_template_set')).toMatchObject({ p_id: id, p_what: 'off' }); await expect(c.getByRole('switch')).toHaveAttribute('aria-checked', 'false');
  await P(page).locator('.da-seg .chip', { hasText: 'مش ظاهر' }).click(); await expect(P(page).locator('.da-t')).toHaveCount(1); await c.getByRole('switch').click(); await btn(M(page), 'أظهره').click(); await toast(page, '«بلالين» ظهر للعملاء'); await P(page).locator('.da-seg .chip').first().click();
  await menu(page, c, name, 'ثبّته في الأول'); await toast(page, '«بلالين» بقى أول واحد عند العميل'); await expect(P(page).locator('.da-t').first()).toContainText('متثبّت'); await expect(P(page).locator('.da-t').first()).toContainText(name);
  await menu(page, c, name, 'اعمل نسخة'); const two = card(page, 'بلالين (نسخة)'); await expect(two).toBeVisible(); await expect(two.getByRole('switch')).toHaveAttribute('aria-checked', 'false'); expect(last('design_template_save').p).toMatchObject({ name_ar: 'بلالين (نسخة)', on: false, art: { from: id } });
  await expect(P(page).locator('.da-seg .chip').first()).toContainText(String(all + 1)); await menu(page, two, 'بلالين (نسخة)', 'حذف'); await expect(M(page)).toContainText('تصميمات العملاء اللي اتعملت منه بتفضل زي ما هي.'); await btn(M(page), 'احذفه').click(); await expect(two).toHaveCount(0);
  // edit: a word of it, and its drawing opened on the page and saved as it is
  const before = structuredClone(tplRow(name)); await btn(c, 'عدّل «بلالين»').click(); const m = page.locator('.modal').first(); await m.locator('#er-n').fill('بلالين العيد'); await m.locator('#er-art').click(); const f = his(page, '.da-hold'); await expect(btn(f, 'المعاينة')).toBeVisible(); await expect(f.locator('.board svg[role=img]')).toBeVisible();
  await btn(f, 'المعاينة').click(); await btn(f, 'احفظ الرسمة').click(); await expect(page.locator('.modal')).toHaveCount(1); await btn(m, 'احفظ').click(); await toast(page, '«بلالين العيد» اتحفظ'); const p = last('design_template_save').p, now = tplRow('بلالين العيد');
  expect(p).toMatchObject({ id, name_ar: 'بلالين العيد', pinned: true, on: true }); expect(p.art).toBeUndefined(); expect(now.artwork).toBe(before.artwork); expect(now.elements.map((e) => [e.k, e.x, e.y])).toEqual(before.elements.map((e) => [e.k, e.x, e.y])); expect(now.elements.find((e) => e.k === 'text').t).toEqual(before.elements.find((e) => e.k === 'text').t);
  // leaving a change behind asks first
  await btn(card(page, 'بلالين العيد'), 'عدّل «بلالين العيد»').click(); await m.locator('#er-n').fill('حاجة تانية'); await btn(m, 'إغلاق').click(); await expect(M(page)).toContainText('غيّرت في «بلالين العيد» ولسه ماحفظتش.'); await btn(M(page), 'تجاهل التغييرات').click(); await expect(page.locator('.modal')).toHaveCount(0); await expect(card(page, 'حاجة تانية')).toHaveCount(0);
});

test('المناسبات: a new one, a season that starts after it ends, the order his filters follow, and one with templates on it is not deleted', async ({ page }) => {
  await open(page, 'ready'); await btn(page, 'المناسبات والمواسم').click(); const box = page.locator('.modal').first(), li = (n) => box.locator('.da-occ li').filter({ hasText: n }), names = () => box.locator('.da-occ li b').allInnerTexts(), f = M(page);
  await expect(box.locator('.da-occ li')).toHaveCount(8); await expect(li('عيد ميلاد')).toContainText('طول السنة'); await expect(li('رمضان والعيد')).toContainText('أول القايمة من');
  const n = mock.design.setup.design_templates.filter((t) => t.occasions.includes('birthday')).length; expect(n).toBeGreaterThan(2); await btn(li('عيد ميلاد'), 'إجراءات عيد ميلاد').click(); await expect(page.getByRole('menuitem', { name: /حذف/ })).toHaveAttribute('aria-disabled', 'true'); await expect(page.getByRole('menuitem', { name: /حذف/ })).toContainText('عليها ' + n + (n > 10 ? ' قالب' : ' قوالب')); await page.keyboard.press('Escape'); // the menu alone is closed
  await expect(box).toBeVisible(); await btn(box, 'مناسبة جديدة').click(); await btn(f, 'احفظ').click(); await expect(f).toContainText('اكتب الاسم'); await expect(f).toContainText('اكتبه بالإنجليزي');
  await f.getByLabel('الاسم بالعربي').fill('عيد ميلاد'); await f.getByLabel('بالإنجليزي').fill('Birthday 2'); await btn(f, 'احفظ').click(); await expect(f).toContainText('المناسبة دي موجودة'); expect(calls('design_occasion_save')).toHaveLength(0);
  await f.getByLabel('الاسم بالعربي').fill('عيد الأب'); await f.getByLabel('بالإنجليزي').fill('Father’s day'); await f.locator('#oc-s').click(); const day = async (label, d) => { const e = f.getByLabel(label, { exact: true }); await e.fill(d.split('-').reverse().join('/')); await e.press('Tab'); };
  await day('من', '2027-06-20'); await day('لحد', '2027-06-01'); await btn(f, 'احفظ').click(); await expect(f).toContainText('النهاية قبل البداية'); await day('لحد', '2027-06-25'); await btn(f, 'احفظ').click(); await expect(li('عيد الأب')).toBeVisible();
  expect(last('design_occasion_save').p).toEqual({ name_ar: 'عيد الأب', name_en: 'Father’s day', starts_on: '2027-06-20', ends_on: '2027-06-25' }); await expect(li('عيد الأب')).toContainText('من غير قوالب');
  // the season is taken off it again: it is an occasion of the whole year
  await btn(li('عيد الأب'), 'إجراءات عيد الأب').click(); await page.getByRole('menuitem', { name: 'تعديل' }).click(); await f.locator('#oc-s').click(); await btn(f, 'احفظ').click(); await toast(page, '«عيد الأب» اتحفظت'); expect(last('design_occasion_save').p).toMatchObject({ starts_on: null, ends_on: null }); expect(last('design_occasion_save').p.slug).toBeTruthy(); await expect(li('عيد الأب')).toContainText('طول السنة');
  const was = await names(); await li(was[1]).locator('[data-grip]').press('ArrowUp'); await toast(page, 'الترتيب اتحفظ'); expect((await names()).slice(0, 2)).toEqual([was[1], was[0]]); expect(last('design_library_order')).toMatchObject({ p_what: 'occasions' }); expect(last('design_library_order').p_ids).toHaveLength(9);
  await btn(li('عيد الأب'), 'إجراءات عيد الأب').click(); await page.getByRole('menuitem', { name: 'حذف' }).click(); await toast(page, '«عيد الأب» اتحذفت'); await expect(box.locator('.da-occ li')).toHaveCount(8); await btn(box, 'تمام').click();
  await expect(P(page).locator('.da-seg .chip').nth(1)).toContainText(was[1]); // the chips above the templates follow the same order
  // from the chips themselves
  await P(page).locator('.da-seg .da-plus').click(); await M(page).getByLabel('الاسم بالعربي').fill('حفلة'); await M(page).getByLabel('بالإنجليزي').fill('Party'); await btn(M(page), 'احفظ').click(); await toast(page, '«حفلة» اتضافت للمناسبات');
});

test('الخطوط: the first one is not switched off or deleted, another takes its place, and one is added from Google and one from a file', async ({ page }) => {
  await page.route('https://fonts.googleapis.com/css2*', (r) => { const q = decodeURIComponent(r.request().url()); return /family=Tajawal/.test(q) ? r.fulfill({ contentType: 'text/css', headers: { 'access-control-allow-origin': '*' }, body: "@font-face{font-family:'Tajawal';font-weight:700;src:url(https://fonts.gstatic.com/s/tajawal/x.woff2) format('woff2')}" }) : r.fulfill({ status: 400, body: 'no' }); });
  await page.route('https://fonts.gstatic.com/**', (r) => r.fulfill({ contentType: 'font/woff2', headers: { 'access-control-allow-origin': '*' }, body: font() })); mock.design.font = font();
  await open(page, 'looks'); const li = (n) => P(page).locator('.da-fonts li').filter({ has: page.locator('b', { hasText: new RegExp('^' + n + '$') }) }), sw = (n) => li(n).getByRole('switch'), m = M(page), opt = async (n, item) => { await btn(li(n), 'إجراءات ' + n).click(); await page.getByRole('menuitem', { name: item }).click(); };
  await expect(P(page).locator('.da-fonts li')).toHaveCount(6); await expect(li('عارف رقعة')).toContainText('الأساسي'); await expect(li('عارف رقعة').locator('.da-fs')).toHaveCSS('font-family', /Aref Ruqaa/);
  await sw('عارف رقعة').click(); await toast(page, 'ده الخط الأساسي. خلّي خط تاني الأساسي الأول.'); expect(calls('design_font_set')).toHaveLength(0);
  await sw('أميري').click(); await toast(page, '«أميري» اختفى من عند العملاء'); await expect(sw('أميري')).toHaveAttribute('aria-checked', 'false'); await sw('أميري').click(); await toast(page, '«أميري» رجع للعملاء');
  await opt('مرحي', 'خلّيه الأساسي'); await toast(page, 'أي كلام جديد هيبدأ بـ«مرحي»'); await expect(li('مرحي')).toContainText('الأساسي'); await expect(li('عارف رقعة')).not.toContainText('الأساسي');
  await opt('لاله زار', 'حذف'); await expect(M(page)).toContainText('أي تصميم مكتوب بيه بيفضل زي ما هو.'); await btn(M(page), 'احذفه').click(); await toast(page, 'الخط اتحذف'); await expect(P(page).locator('.da-fonts li')).toHaveCount(5);
  await li('القاهرة').locator('[data-grip]').press('ArrowDown'); await toast(page, 'الترتيب اتحفظ'); expect(last('design_library_order').p_ids.slice(0, 2)).toEqual(['aref-ruqaa', 'cairo']);
  // Google: a name it does not have, one we have, then one pressed from the known ones
  await btn(page, 'خط جديد').click(); await expect(m.locator('#nf-q')).toBeFocused(); await expect(btn(m, 'ضيفه')).toBeDisabled(); await btn(m, 'دوّر').click(); await expect(m).toContainText('اكتب اسم الخط أو الصق اللينك بتاعه');
  quiet = /400|Failed to load/; await m.locator('#nf-q').fill('Nothing Like It'); await m.locator('#nf-q').press('Enter'); await expect(m).toContainText('مالقيناش «Nothing Like It» على Google Fonts.'); await m.locator('#nf-q').fill('cairo'); await btn(m, 'دوّر').click(); await expect(m).toContainText('الخط ده موجود عندك');
  await m.locator('#nf-q').fill('https://fonts.google.com/specimen/Tajawal?query=taj'); await btn(m, 'دوّر').click(); await expect(m.locator('.da-fprev')).toBeVisible(); await expect(m.locator('#nf-n')).toHaveValue('Tajawal'); await m.locator('#nf-n').fill('تجوال'); await btn(m, 'ضيفه').click(); await toast(page, '«تجوال» بقى عند العملاء'); await expect(li('تجوال')).toContainText('من Google Fonts');
  expect(last('font_google')).toMatchObject({ family: 'Tajawal' }); expect(last('design_font_add').p).toMatchObject({ name: 'تجوال', family: 'Tajawal', source: 'google', weight: 700, latin: false, path: 'design-lib/fonts/g.woff2' });
  // a file: what is not a font is said, a real one is kept with us
  await btn(page, 'خط جديد').click(); await btn(m, 'ملف خط').click(); await m.locator('#nf-f').setInputFiles({ name: 'notes.ttf', mimeType: 'font/ttf', buffer: Buffer.from('not a font at all') }); await expect(m).toContainText('مقدرناش نفتح الملف ده كخط.');
  await m.locator('#nf-f').setInputFiles({ name: 'Wedding_Night-Bold.woff2', mimeType: 'font/woff2', buffer: font('amiri-700-latin.woff2') }); await expect(m).toContainText('الخط ده مفيهوش حروف عربي'); await expect(m.locator('#nf-n')).toHaveValue('Wedding Night Bold'); await m.locator('#nf-n').fill(''); await btn(m, 'ضيفه').click(); await expect(m).toContainText('اكتب الاسم'); await m.locator('#nf-n').fill('ليلة الفرح'); await btn(m, 'ضيفه').click(); await toast(page, '«ليلة الفرح» بقى عند العملاء');
  const p = last('design_font_add').p; expect(p).toMatchObject({ name: 'ليلة الفرح', source: 'file', latin: true }); expect(p.path).toMatch(/^design-lib\/fonts\/[\w-]+\.woff2$/); expect(mock.design.lib[p.path.slice(11)].length).toBe(font('amiri-700-latin.woff2').length);
});

test('الإعدادات: one bar saves only what was changed, a wrong number opens its own field, and leaving asks first', async ({ page }) => {
  test.setTimeout(60000); await open(page, 'settings'); const sub = (n) => P(page).getByRole('tab', { name: n, exact: true }), bar = P(page).locator('.save-bar'), save = btn(bar, 'احفظ'), pick = async (id, label) => { await page.locator('#' + id).click(); await page.getByRole('option', { name: label }).click(); }, saves = () => calls('design_settings_save');
  await expect(P(page).getByRole('switch', { name: 'الصفحة شغّالة للعملاء' })).toHaveAttribute('aria-checked', 'true'); await expect(bar).toHaveCount(0);
  await page.locator('#se-btnAr').fill('صمّمه بإيدك'); await expect(bar).toContainText('فيه تغييرات لسه ماتحفظتش'); await page.locator('#se-btnAr').fill('ابدأ التصميم'); await expect(bar).toHaveCount(0); // back as it was: nothing to save
  await pick('wn-over', 'من غير تنبيه'); await pick('se-sharp', 'دقيق'); await btn(P(page), 'WebP').click(); await btn(P(page), 'PNG').click(); await btn(P(page), 'JPG').click(); await toast(page, 'لازم نوع واحد على الأقل'); await page.locator('#se-mb').fill('١٢'); await page.locator('#se-btnAr').fill('  صمّمه بإيدك ');
  await save.click(); await toast(page, 'الإعدادات اتحفظت'); await expect(bar).toHaveCount(0); expect(last('design_settings_save').p).toEqual({ types: ['JPG'], sharp: 'strict', warn: { weak: 'tell', hole: 'stop', same: 'tell', out: 'tell', over: 'off' }, btn_ar: 'صمّمه بإيدك', mb: 12 });
  // a number out of its range, on another part of the settings: it opens there and the field is asked for
  await sub('المراجعة والدفع').click(); await page.locator('#se-dep').fill('3'); await page.locator('#se-giveup').fill('2'); await sub('الطباعة والمبتكر').click(); await save.click(); await expect(sub('المراجعة والدفع')).toHaveAttribute('aria-selected', 'true'); await expect(P(page)).toContainText('من 5 لحد 100'); await expect(P(page)).toContainText('لازم تبقى أكتر من مدة التفكير'); expect(saves()).toHaveLength(1);
  await page.locator('#se-dep').fill('30'); await page.locator('#se-giveup').fill('6'); await P(page).getByRole('radio', { name: /اللي عليه ملاحظة بس/ }).click(); await P(page).getByRole('radio', { name: /العميل بس/ }).click(); await expect(P(page).getByRole('switch', { name: 'العميل يوافق على تعديل الفريق' })).toHaveCount(0); await save.click(); await toast(page, 'الإعدادات اتحفظت'); expect(last('design_settings_save').p).toEqual({ review: 'flags', edits: 'customer', dep: 30, giveup_days: 6 });
  await P(page).getByRole('radio', { name: /بعد الدفع كامل/ }).click(); await expect(page.locator('#se-dep')).toHaveCount(0); await expect(P(page)).toContainText('بيمشي على الأوردرات الجديدة بس.'); await save.click(); await expect.poll(() => last('design_settings_save').p).toEqual({ after: 'paid' });
  await sub('الصور والمساحة').click(); await expect(P(page)).toContainText('مستخدم 3.1 جيجا من 100 جيجا'); await expect(P(page)).toContainText('صور العملاء 2.2 جيجا'); await page.locator('#se-drafts').fill('45');
  // leaving: by another tab of the page, then by the menu of the system
  await T(page, 'المنتجات').click(); await expect(M(page)).toContainText('غيّرت في الإعدادات ولسه ماحفظتش.'); await btn(M(page), 'احفظ').click(); await expect(T(page, 'المنتجات')).toHaveAttribute('aria-selected', 'true'); expect(last('design_settings_save').p).toEqual({ drafts_days: 45 });
  await T(page, 'الإعدادات').click(); await sub('صفحة العميل').click(); await page.locator('#se-mb').fill('9'); await page.locator('.sidebar .nav-item[data-page="orders"]').click(); await expect(M(page)).toContainText('غيّرت في الإعدادات ولسه ماحفظتش.'); await btn(M(page), 'تجاهل التغييرات').click(); await expect(P(page)).toBeHidden(); const n = saves().length;
  await page.locator('.sidebar .nav-item[data-page="design"]').click(); await expect(page.locator('#se-mb')).toHaveValue('12'); expect(saves()).toHaveLength(n);
  // closing the page to the customers is asked about, and it opens again from the strip
  await P(page).getByRole('switch', { name: 'الصفحة شغّالة للعملاء' }).click(); await save.click(); await expect(M(page)).toContainText('زرار «صمّمه بإيدك» هيختفي من منتجين'); await btn(M(page), 'اقفلها').click(); await expect(P(page).locator('.da-strip.off')).toContainText('الصفحة مقفولة للعملاء.'); expect(last('design_settings_save').p).toEqual({ on: false }); await expect(P(page).locator('.da-title')).toContainText('مقفولة');
  await btn(P(page).locator('.da-strip'), 'شغّلها').click(); await toast(page, 'الصفحة رجعت للعملاء'); await expect(P(page).locator('.da-title')).toContainText('شغّالة'); await expect(P(page).locator('.da-strip')).toHaveCount(0); await expect(bar).toHaveCount(0);
});

test('«مين يعمل إيه؟»: a team is given its part, the page is seen as they see it, and what they are given is what they get', async ({ page }) => {
  await open(page, 'settings'); await P(page).getByRole('tab', { name: 'الفريق والرسايل', exact: true }).click(); const save = btn(P(page).locator('.save-bar'), 'احفظ'), box = (t, k) => P(page).getByRole('checkbox', { name: t + ': ' + k }), role = (id) => page.evaluate((x) => window.IBDirectory.roles().find((r) => r.id === x).name, id);
  const ops = await role('ops'), cs = await role('cs'), acc = await role('accounts'); await expect(box(ops, 'يراجع التصميمات')).toBeChecked(); await expect(box(cs, 'يعدّل المنتجات')).not.toBeChecked();
  await btn(P(page), 'إيميل').click(); await btn(P(page), 'واتساب').click(); await toast(page, 'لازم قناة واحدة على الأقل'); await P(page).getByRole('switch', { name: 'المنتج اتطبع' }).click();
  await page.locator('#tm-more').click(); await page.getByRole('option', { name: acc, exact: true }).click(); await box(acc, 'يراجع التصميمات').uncheck({ force: true }); await box(acc, 'يعمل قوالب وخطوط').check({ force: true });
  await btn(P(page), 'إجراءات ' + cs).click(); await page.getByRole('menuitem', { name: 'شيل الفريق' }).click(); await save.click(); await toast(page, 'الإعدادات اتحفظت');
  const p = last('design_settings_save').p; expect(Object.keys(p).sort()).toEqual(['can', 'chan', 'say']); expect(p.chan).toEqual({ wa: true, mail: false }); expect(p.say).toEqual({ ok: true, printed: false }); expect(Object.keys(p.can.review).sort()).toEqual(['designer', 'ops', 'vendors_followup']); expect(p.can.library).toEqual({ designer: ['manager', 'employee'], accounts: ['manager', 'employee'] }); expect(p.can.products).toEqual({ ops: ['manager', 'employee'], designer: ['manager', 'employee'] });
  await btn(P(page), 'إجراءات ' + ops).click(); await page.getByRole('menuitem', { name: 'شوف الصفحة بعينهم' }).click(); await expect(P(page).locator('.da-strip.as')).toContainText('زي ما فريق «' + ops + '» بيشوفها'); await expect(P(page).locator('[role=tablist]').first().getByRole('tab')).toHaveText(['تصميمات العملاء', 'المنتجات']);
  await btn(P(page).locator('.da-strip'), 'ارجع لشكل الأدمن').click(); await expect(P(page).getByRole('tab', { name: 'الفريق والرسايل', exact: true })).toHaveAttribute('aria-selected', 'true');
});

for (const [who, tabs, no] of [['ops', ['تصميمات العملاء', 'المنتجات'], ['design_settings_all', 'design_numbers', 'design_space']], ['vf', ['تصميمات العملاء'], ['design_setup', 'design_settings_all', 'design_numbers', 'design_space']]]) test(`${who}: the tabs of their part only, and nothing of the rest is asked for`, async ({ page }) => {
  await open(page, 'home', who); await expect(P(page).locator('[role=tablist]').first().getByRole('tab')).toHaveText(tabs); await expect(T(page, tabs[0])).toHaveAttribute('aria-selected', 'true');
  if (tabs[1]) { await T(page, tabs[1]).click(); await expect(P(page).locator('tbody tr')).toHaveCount(8); await expect(btn(page, 'منتج للتصميم').first()).toBeVisible(); }
  await page.evaluate(() => { location.hash = 'design-settings'; }); await expect(P(page).locator('[role=tablist]').first().getByRole('tab')).toHaveText(tabs); await expect(P(page).locator('.da-set')).toHaveCount(0); for (const fn of no) expect(calls(fn), fn).toHaveLength(0);
});

test('a team that has no part of it has no page, and no line about it on a product', async ({ page }) => {
  await page.goto('/'); await page.fill('#lg-id', 'accounts.dev@ibtekr.local'); await page.fill('#lg-pw', DEV_PW); await btn(page, 'دخول').click(); await expect(page.locator('.sidebar .nav-item[data-page="orders"]')).toBeVisible(); await expect(page.locator('.sidebar .nav-item[data-page="design"]')).toBeHidden(); expect(calls('design_setup')).toHaveLength(0);
});

test('«اكتب بالذكاء الاصطناعي»: a suggestion goes in only when it is taken, the next one is told what was said, and a refusal is said in words', async ({ page }) => {
  let turn = 0; const said = ['ابدأ تصميمك', 'صمّمها دلوقتي', 'Design it now', 'ده كلام طويل جدًا عن الزرار ومش هينفع يتحط فيه خالص']; mock.aiAnswer = (action, req) => (action === 'design_words' ? { text: req.lang === 'en' ? said[2] : said[turn++] || said[3] } : null);
  await open(page, 'settings'); const f = page.locator('#se-btnAr'), at = P(page).locator('.da-ai-f').filter({ has: f }), ai = at.locator('.da-ai-b'), words = at.locator('.da-ai-x'); await ai.click(); await expect(words).toHaveText('ابدأ تصميمك'); await expect(f).toHaveValue('ابدأ التصميم'); await expect(P(page).locator('.save-bar')).toHaveCount(0);
  await btn(at, 'اقتراح تاني').click(); await expect(words).toHaveText('صمّمها دلوقتي'); await btn(at, 'استخدمه').click(); await expect(f).toHaveValue('صمّمها دلوقتي'); await expect(P(page).locator('.save-bar')).toBeVisible(); const asked = mock.aiCalls.filter((c) => c.action === 'design_words'); expect(asked.map((c) => [c.field, c.lang])).toEqual([['btn', 'ar'], ['btn', 'ar']]); expect(asked[0].avoid).toEqual(['ابدأ التصميم']); expect(asked[1].avoid).toEqual(['ابدأ تصميمك', 'ابدأ التصميم']);
  // the English one is told its Arabic
  const en = P(page).locator('.da-ai-f').filter({ has: page.locator('#se-btnEn') }); await en.locator('.da-ai-b').click(); await btn(en, 'استخدمه').click(); await expect(page.locator('#se-btnEn')).toHaveValue('Design it now'); expect(mock.aiCalls.at(-1)).toMatchObject({ field: 'btn', lang: 'en', context: { pair: 'صمّمها دلوقتي' } });
  await ai.click(); await expect(at.locator('.da-bad1')).toHaveText('مفيش اقتراح مناسب. جرّب تاني.'); await expect(f).toHaveValue('صمّمها دلوقتي'); // what is too long for the field is not offered
  quiet = /503|Failed to load/; mock.aiFail = 'not_configured'; await ai.click(); await expect(at.locator('.da-bad1')).toContainText('الذكاء الاصطناعي لسه مش مربوط'); await expect(ai).toBeEnabled(); expect(calls('design_settings_save')).toHaveLength(0);
});

test('from «المنتجات»: a product’s menu and the card on its own page open its design settings, or bring it here', async ({ page }) => {
  await page.goto('/'); await page.fill('#lg-id', 'admin.dev@ibtekr.local'); await page.fill('#lg-pw', DEV_PW); await btn(page, 'دخول').click(); await expect(page.locator('#root')).toBeVisible(); const X = page.locator('#pg-products'), m = M(page), card = X.locator('[data-pe-design]');
  await page.evaluate(() => { location.hash = 'products-edit-9201'; }); await expect(card).toContainText('مفتوح للعملاء'); await expect(card).toContainText('كل الأدوات'); await btn(card, 'إعدادات التصميم').click(); await expect(m.locator('.modal-h')).toContainText('المج السحري'); await expect(btn(his(page, '.da-live'), 'عاين المج')).toBeVisible(); await btn(m, 'إغلاق').click(); await expect(page).toHaveURL(/#products-edit-9201/);
  await page.evaluate(() => { location.hash = 'products-edit-9302'; }); await expect(card).toContainText('العميل يقدر يحط عليه صورته وكلامه قبل ما يشتري.'); await btn(card, 'خلّي العميل يصمّمه').click(); await expect(m.locator('.modal-h')).toContainText('«مريلة مطبخ» للتصميم'); const next = btn(m, 'التالي'); await next.click(); await m.locator('#ps-w').fill('30'); await m.locator('#ps-h').fill('30');
  for (let i = 0; i < 5 && await next.count(); i++) await next.click(); await btn(m, 'احفظه مقفول').click(); await expect.poll(() => (last('design_product_save') || {}).p).toMatchObject({ product_id: 9302, active: false }); await expect(m).toContainText('«مريلة مطبخ» اتحفظ وهو مقفول'); await btn(m, 'تمام').click(); await expect(card).toContainText('مقفول'); await expect(page).toHaveURL(/#products-edit-9302/);
  await page.evaluate(() => { location.hash = 'products-records'; }); const tr = X.locator('tbody tr').filter({ hasText: 'IBTDS9203' }).first(); await tr.getByRole('button', { name: /^إجراءات/ }).click(); await page.getByRole('menuitem', { name: 'إعدادات التصميم' }).click(); await expect(m.locator('.modal-h')).toContainText('خدادية بالاسم');
});
