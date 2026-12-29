import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';
import { cairoDay } from './cairo.mjs';

// Safwat 3 Dec («عايز اضيف العملاء كعنصر في التنبيهات و يبقا نوع التنبيه "حالة الاوردر الرئيسي و حالة الاوردر الفرعي" … بحيث المستخدم يقدر
// يحدد تنبيهات تتبعت للعميل مباشرة و الرسالة بتوصل للعميل علي حسب القنوات الارسال اللي المستخدم مختارها» — docs/superpowers/plans/
// 2026-12-05-customer-alerts.md, 0217): «العملاء» in the alert form — its two alert types; the order's own customer instead of the roles,
// WhatsApp / e-mail only (never the bell), his own message with his variables and the side showing it as it reaches him; the AI writes it;
// saved with no role; the tree's card says «العميل صاحب الأوردر». Mock only.
const ADMIN = 'admin.dev@ibtekr.local';
const M1 = '00000000-0000-4000-8000-0000000007e1'; const S1 = '00000000-0000-4000-8000-0000000007e2';
const BASE = { section_id: S1, at: '09:00', repeat: '24h', show: 'until_state', hours: 0, mode: 'single', conds: [] };
const TREE = {
  sections: [{ id: M1, parent_id: null, name: 'خدمة العملاء', sort: 0 }, { id: S1, parent_id: M1, name: 'رسايل العملاء', sort: 0 }],
  rules: [{ ...BASE, id: 'cu1', name: 'أوردرك اتشحن', element: 'customers', type: 'order_status', state: 'قيد الشحن', roles: [], channels: ['whatsapp'], instant: true },
    { ...BASE, id: 'or1', name: 'أوردر غير مؤكد', element: 'orders', type: 'confirm', state: 'غير مؤكد', roles: ['cs'], channels: ['bell'], sort: 1 }],
};
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'asserts on the mocked Supabase');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page, { notifTree: JSON.parse(JSON.stringify(TREE)) });
});
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });
async function signIn(page) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await page.fill('#lg-id', ADMIN); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  await page.evaluate(() => { location.hash = 'settings-notifications'; });
  await page.waitForFunction(() => window.IBSettings && window.IBSettings.data && window.IBSettings.data.loaded);
  await expect(page.locator('[data-nr-tree]')).toBeVisible();
}
async function pick(page, form, id, label) {
  await form.locator('#' + id).click();
  await page.getByRole('option', { name: label, exact: true }).click();
  await expect(form.locator('#' + id)).toContainText(label);
}
async function edit(page, id) {
  await page.locator('[data-nr-tree] [data-nr-rule="' + id + '"]').locator('.row-menu, [aria-haspopup=menu]').last().click();
  await page.getByRole('menuitem', { name: 'تعديل', exact: true }).click();
  const form = page.locator('.modal[role=dialog]', { hasText: 'تعديل التنبيه' });
  await expect(form).toBeVisible();
  return form;
}
const box = (form, label) => form.locator('[data-nr-channels] [role=checkbox]', { hasText: label });
const sum = (form, k) => form.locator('[data-nr-summary] [data-nr-sum="' + k + '"] dd');

test('a new alert on «العملاء»: its three types, the customer in place of the roles, WhatsApp / e-mail only, his message and the side showing it; saved with no role', async ({ page }) => {
  await signIn(page);
  await page.locator('[data-nr-add="' + S1 + '"]').click();
  const form = page.locator('.modal[role=dialog]', { hasText: 'إضافة تنبيه' });
  await expect(form).toBeVisible();
  await form.locator('#nr-name').fill('منتجك جاهز');
  await pick(page, form, 'nr-el', 'العملاء');
  // the element's alert types only (the reports' data types are not an alert's)
  await form.locator('#nr-type').click();
  await expect(page.getByRole('option')).toHaveText(['حالة الأوردر الرئيسي', 'حالة الأوردر الفرعي']); // «أوردر جديد» is a state of the first (0263)
  await page.getByRole('option', { name: 'حالة الأوردر الفرعي', exact: true }).click();
  await pick(page, form, 'nr-state', 'جاهز للشحن من المبتكر للعميل');
  await expect(form.locator('[data-nr-cu-note]')).toContainText('رسالة للعميل صاحب الأوردر نفسه');
  // no extra element, no mode / level, no repeat, no bell visibility, no roles / level
  for (const sel of ['[data-nr-cond-add]', '[data-nr-sec="kind"]', '[data-nr-sec="repeat"]', '[data-nr-sec="show"]', '[data-nr-roles]', '[data-nr-audience]', '#nr-tpl', '[data-nr-icons]']) await expect(form.locator(sel)).toHaveCount(0);
  // his channels: WhatsApp from a customers' number (none linked here — said), e-mail when he has an account; never the bell
  await expect(form.locator('[data-nr-channels] [role=checkbox]')).toHaveCount(2);
  await expect(box(form, 'الواتساب (رقم العملاء)')).toContainText('مفيش رقم واتساب للعملاء مربوط');
  await expect(box(form, 'الواتساب (رقم العملاء)')).toHaveAttribute('aria-checked', 'false');
  await expect(box(form, 'الإيميل')).toContainText('لو عامل حساب على الموقع');
  await expect(form.locator('[data-nr-customer-to]')).toContainText('العميل صاحب الأوردر بس');
  await expect(sum(form, 'roles')).toHaveText('العميل صاحب الأوردر');
  await expect(sum(form, 'channels')).toHaveText('لسه');
  // nothing picked: the save says why beside «حفظ», nothing written
  await form.locator('[data-nr-save]').click();
  await expect(form.locator('.nr-foot-err')).toContainText('الواتساب أو الإيميل بس');
  expect(mock.notif.rules.length).toBe(2);
  await box(form, 'الواتساب (رقم العملاء)').click();
  await expect(form.locator('[data-nr-cu-how]')).toContainText('العميل صاحب الأوردر بتوصله رسالته على الواتساب (رقم العملاء)');
  // his message: the side shows the default as it reaches him (a sample customer); his variables only
  const side = form.locator('[data-nr-side-cu] .nr-mprev-t');
  await expect(side).toHaveText('أهلًا منى\nتحديث على أوردرك رقم 183870: سلة راتان × 2، فازة فخار — «جاهز للشحن من المبتكر للعميل»');
  await expect(form.locator('[data-nr-cvar]')).toHaveText(['{العميل}', '{رقم_الأوردر}', '{الحالة}', '{المنتجات}', '{إجمالي_الأوردر}', '{المتبقي}', '{رقم_التتبع}', '{وقت_التوصيل_المتوقع}', '{التاريخ}', '{رابط_التصميم}']);
  await form.locator('#nr-ctpl').fill('يا ');
  await form.locator('[data-nr-cvar="العميل"]').click();
  await expect(form.locator('#nr-ctpl')).toHaveValue('يا {العميل}');
  await expect(form.locator('#nr-ctpl')).toBeFocused();
  await expect(side).toHaveText('يا منى');
  await form.locator('[data-nr-save]').click(); await expect(form).toHaveCount(0);
  const r = mock.notif.rules.find((x) => x.name === 'منتجك جاهز');
  expect([r.element, r.type, r.roles, r.channels, r.customer_tpl, r.makers]).toEqual(['customers', 'sub_status', [], ['whatsapp'], 'يا {العميل}', false]);
  // the tree's card: «العميل صاحب الأوردر», no role to add or take off, no bell visibility line
  const chips = page.locator('[data-nr-roles-of="' + r.id + '"]');
  await expect(chips.locator('[data-nr-customer-of]')).toHaveText('العميل صاحب الأوردر');
  await expect(chips.locator('.nr-role-add')).toHaveCount(0);
  await expect(page.locator('[data-nr-rule="' + r.id + '"] [data-nr-lv-cu]')).toHaveText('للعميل');
});

test('a saved «العملاء» rule: e-mail and a linked customers\' number; «اكتب بالذكاء الاصطناعي» writes his message with his variables only; leaving the element takes the bell back', async ({ page }) => {
  mock.cs.channels.find((c) => c.id === 'wa1').status = 'connected';
  await signIn(page);
  const form = await edit(page, 'cu1');
  await expect(box(form, 'الواتساب (رقم العملاء)')).toHaveAttribute('aria-checked', 'true');
  await expect(box(form, 'الواتساب (رقم العملاء)')).not.toContainText('مفيش رقم');
  await box(form, 'الإيميل').click();
  await expect(sum(form, 'channels')).toContainText('الإيميل (لو عامل حساب على الموقع)');
  // the AI: the instructions popup, then the box filled from the rule — his own variables (the mock's server-side clean)
  await form.locator('[data-nr-ai="customer"]').click();
  await page.locator('.modal[role=dialog]', { hasText: 'رسالة العميل بالذكاء الاصطناعي' }).getByRole('button', { name: 'ابدأ التوليد' }).click();
  await expect(form.locator('#nr-ctpl')).toHaveValue('أهلًا {العميل}\nأوردرك {رقم_الأوردر} بقى «{الحالة}»');
  const call = mock.aiCalls.find((c) => c.action === 'alert');
  expect([call.target, call.element, call.type, call.vars]).toEqual(['customer', 'customers', 'order_status', ['العميل', 'رقم_الأوردر', 'الحالة', 'المنتجات', 'إجمالي_الأوردر', 'المتبقي', 'رقم_التتبع', 'وقت_التوصيل_المتوقع', 'التاريخ', 'رابط_التصميم']]);
  await expect(form.locator('[data-nr-side-cu] .nr-mprev-t')).toHaveText('أهلًا منى\nأوردرك 183870 بقى «قيد الشحن»');
  await form.locator('[data-nr-save]').click(); await expect(form).toHaveCount(0);
  const r = mock.notif.rules.find((x) => x.id === 'cu1');
  expect([r.roles, r.channels.slice().sort(), r.customer_tpl]).toEqual([[], ['email', 'whatsapp'], 'أهلًا {العميل}\nأوردرك {رقم_الأوردر} بقى «{الحالة}»']);
  // another element: the team's parts again, the bell back when no channel is left
  const f2 = await edit(page, 'cu1');
  await box(f2, 'الواتساب (رقم العملاء)').click(); await box(f2, 'الإيميل').click();
  await pick(page, f2, 'nr-el', 'الأوردرات الرئيسية');
  await expect(f2.locator('[data-nr-roles]')).toBeVisible();
  await expect(box(f2, 'الجرس')).toHaveAttribute('aria-checked', 'true');
  await expect(f2.locator('[data-nr-customer-msg]')).toHaveCount(0);
});

// Safwat 15 Dec (0263 — «نوع التنبيه … اوردر رئيسي و الوضع يبقي اوردر جديد … لو قيمة الاوردر اعلي او تساوي 2000 رسالة و اقل من 2000 رسالة
// تانية»): «أوردر جديد» is the first state of «حالة الأوردر الرئيسي»; on it a value limit (2000 to start) and a second message; the side shows both
test('«حالة الأوردر الرئيسي › أوردر جديد»: كارت لكل شريحة قيمة برسالتها، الشرايح متصلة لوحدها، والجنب بيعرض كل واحدة — وبتتحفظ معاها', async ({ page }) => {
  await signIn(page);
  await page.locator('[data-nr-add="' + S1 + '"]').click();
  const form = page.locator('.modal[role=dialog]', { hasText: 'إضافة تنبيه' });
  await form.locator('#nr-name').fill('تأكيد أوردر جديد');
  await pick(page, form, 'nr-el', 'العملاء');
  await pick(page, form, 'nr-type', 'حالة الأوردر الرئيسي');
  await form.locator('#nr-state').click();
  await expect(page.getByRole('option').first()).toHaveText('أوردر جديد');
  await page.getByRole('option', { name: 'أوردر جديد', exact: true }).click();
  // من غير شرايح: رسالة واحدة لكل الأوردرات
  await expect(form.locator('[data-nr-tiers]')).toBeVisible();
  await expect(form.locator('[data-nr-tier]')).toHaveCount(0);
  await expect(sum(form, 'tiers')).toHaveText('رسالة واحدة لكل الأوردرات');
  await form.locator('#nr-ctpl').fill('أهلًا {العميل} — أوردرك {رقم_الأوردر}');
  await expect(form.locator('[data-nr-side-cu] .nr-mprev-t')).toHaveText('أهلًا منى — أوردرك 183870');
  // «قسّم الرسالة حسب قيمة الأوردر» = شريحتين، أولهم بيقف عند 2000
  await form.locator('[data-nr-tier-add]').click();
  await expect(form.locator('[data-nr-tier]')).toHaveCount(2);
  await expect(form.locator('#nr-cto-0')).toHaveValue('2000');
  await expect(sum(form, 'tiers')).toHaveText('2 شرايح');
  // «رسالة العميل» اللي فوق اتشالت (Safwat 21 Dec) — وكلامها اتنقل في الشرايح
  await expect(form.locator('#nr-ctpl')).toHaveCount(0);
  await expect(form.locator('#nr-ctier-0')).toHaveValue('أهلًا {العميل} — أوردرك {رقم_الأوردر}');
  await expect(form.locator('#nr-ctier-1')).toHaveValue('أهلًا {العميل} — أوردرك {رقم_الأوردر}');
  await expect(form.locator('[data-nr-tier-w="0"]')).toHaveText('أقل من 2,000 ج.م');
  await expect(form.locator('[data-nr-tier-w="1"]')).toHaveText('من 2,000 ج.م فيما فوق');
  await form.locator('#nr-ctier-0').fill('أهلًا {العميل} — أوردرك {رقم_الأوردر}');
  await form.locator('#nr-ctier-1').fill('أهلًا {العميل} — أوردرك الكبير {رقم_الأوردر}');
  await expect(form.locator('[data-nr-side-tier="0"] .nr-mprev-t')).toHaveText('أهلًا منى — أوردرك 183870');
  await expect(form.locator('[data-nr-side-tier="1"] .nr-mprev-t')).toHaveText('أهلًا منى — أوردرك الكبير 183870');
  // الرقم بيتغيّر والكلام بيمشي معاه لوحده
  await form.locator('#nr-cto-0').fill('3500');
  await expect(form.locator('[data-nr-tier-w="0"]')).toHaveText('أقل من 3,500 ج.م');
  await expect(form.locator('[data-nr-tier-w="1"]')).toHaveText('من 3,500 ج.م فيما فوق');
  // شريحة تالتة بتتحط في النص، ومن غير «لحد» الحفظ بيترفض
  await form.locator('[data-nr-tier-add]').click();
  await expect(form.locator('[data-nr-tier]')).toHaveCount(3);
  await box(form, 'الواتساب (رقم العملاء)').click();
  await form.locator('[data-nr-save]').click();
  await expect(form.locator('.nr-foot-err')).toContainText('الشريحة رقم 2');
  await form.locator('#nr-cto-1').fill('9000');
  await expect(form.locator('[data-nr-tier-w="1"]')).toHaveText('من 3,500 لحد أقل من 9,000 ج.م');
  // متغير مش بتاع العميل في رسالة شريحة = رفض باسم الشريحة
  await form.locator('#nr-ctier-1').fill('من {المبتكر}');
  await form.locator('[data-nr-save]').click();
  await expect(form.locator('.nr-foot-err')).toContainText('{المبتكر} مش منهم');
  await form.locator('#nr-ctier-1').fill('أهلًا {العميل} — أوردرك المتوسط {رقم_الأوردر}');
  await form.locator('[data-nr-save]').click();
  await expect(form).toHaveCount(0);
  const r = mock.notif.rules.find((x) => x.name === 'تأكيد أوردر جديد');
  expect([r.type, r.state]).toEqual(['order_status', 'new']);
  expect(r.customer_tiers.map((t) => t.to)).toEqual([3500, 9000, null]);
  expect(r.customer_tiers[2].tpl).toBe('أهلًا {العميل} — أوردرك الكبير {رقم_الأوردر}');
  expect(r.customer_min).toBe(null);
  expect(r.customer_tpl || '').toBe(''); // اتشالت مع الشرايح
  // حالة تانية من النوع: مفيش شرايح خالص
  const f2 = await edit(page, 'cu1');
  await expect(f2.locator('[data-nr-tiers]')).toHaveCount(0);
});

// Safwat 26 Dec («على طول دايمًا» — docs/superpowers/plans/2026-12-05-customer-alerts.md decision 9): «أوردر جديد» is the one message that does not
// wait for the end of the quiet time; the form says it for that state alone, and «عام» — where the quiet time is — says it too
test('«أوردر جديد» لحظي: الفورم بيقول إنه بيطلع حتى في وقت الهدوء، وباقي الحالات بتستنى آخره — و«عام» بيقول الاستثناء', async ({ page }) => {
  await signIn(page);
  const form = await edit(page, 'cu1'); // «قيد الشحن», «لحظي»
  const now = form.locator('[data-nr-now]');
  await expect(now).toContainText('والرسالة بتستنى لآخر وقت الهدوء'); await expect(sum(form, 'when')).toHaveText('لحظي');
  await pick(page, form, 'nr-state', 'أوردر جديد');
  await expect(now).toHaveText('بيتبعت في ثانيته أول ما الأوردر يوصل — في أي ساعة، حتى في وقت الهدوء: العميل لسه طالب حالًا.');
  await expect(sum(form, 'when')).toHaveText('لحظي — حتى في وقت الهدوء');
  // a time of its own is not «لحظي»: it waits like the rest, and nothing says otherwise
  await pick(page, form, 'nr-when', 'ميعاد محدد');
  await expect(now).toHaveCount(0); await expect(sum(form, 'when')).toHaveText('9:00 ص · كل يوم');
  await form.getByRole('button', { name: 'إلغاء', exact: true }).click(); await expect(form).toHaveCount(0);
  await page.locator('[data-nf-views] [data-nf-view="general"]').click();
  await expect(page.locator('#pg-settings .nr-quiet-tab .nr-intro')).toContainText('ما عدا رسالة «أوردر جديد» للعميل، بتطلع على طول في أي ساعة');
});

// Safwat 21 Dec («عايز اضيف المتغير {estimated_delivery} للسيستم و التنبيهات … و كمان يضيف الاعدادات بتاعتها … و مكانها يبقي فوق قسم
// رسالة العميل» — docs/superpowers/plans/2026-12-21-estimated-delivery.md)
test('«وقت التوصيل المتوقع»: a section of its own above «رسالة العميل» — the shipping days, the span and the default text, saved on their own; the variable goes in his message', async ({ page }) => {
  await signIn(page);
  const form = await edit(page, 'cu1');
  const eta = form.locator('[data-nr-sec="eta"]');
  await expect(eta).toBeVisible();
  // above «رسالة العميل»
  const order = await form.locator('[data-nr-sec]').evaluateAll((els) => els.map((e) => e.getAttribute('data-nr-sec')));
  expect(order.indexOf('eta')).toBeGreaterThan(-1);
  expect(order.indexOf('eta')).toBeLessThan(order.indexOf('msg'));
  // the default: 7 making days + 3 shipping = «من 10 لـ 15 يوم عمل»
  await expect(eta.locator('[data-nr-eta-sample]')).toContainText('من 10 لـ 15 يوم عمل');
  await eta.locator('#nr-eta-ship').fill('5');
  await expect(eta.locator('[data-nr-eta-sample]')).toContainText('من 12 لـ 17 يوم عمل');
  await eta.locator('#nr-eta-text').fill('من 10 لـ 20 يوم عمل');
  await eta.locator('[data-nr-eta-save]').click();
  await expect(page.locator('.toast, [role=status]').filter({ hasText: 'اتحفظ وقت التوصيل المتوقع' })).toBeVisible();
  const row = (mock.settings || []).find((x) => x.section === 'notif_eta');
  expect([row.data.ship, row.data.span, row.data.text]).toEqual([5, 5, 'من 10 لـ 20 يوم عمل']);
  // the variable itself: a button that writes it in his message
  await eta.locator('[data-nr-eta-var]').click();
  await expect(form.locator('#nr-ctpl')).toHaveValue(/\{وقت_التوصيل_المتوقع\}/);
});

// صفوت 21 ديسمبر («يبقي عندي الخيار اني اختار هحط التاريخ ولا الوقت و التاريخ يتكتب بالطريقة دي (2026/12/30 – 2027/01/04)»)
test('«وقت التوصيل المتوقع»: مفتاح «مدة بالأيام / تاريخين» وأيام مابتتحسبش — والشكل بيتحفظ مع الإعداد', async ({ page }) => {
  await signIn(page);
  const form = await edit(page, 'cu1');
  const eta = form.locator('[data-nr-sec="eta"]');
  await expect(eta.locator('[data-nr-eta-sample]')).toContainText('يوم عمل');
  // الجمعة مستثناة من الأول (زي قاعدة البلجن على الموقع)
  await expect(eta.locator('[data-nr-eta-off="5"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(eta.locator('[data-nr-eta-off="6"]')).toHaveAttribute('aria-pressed', 'false');
  await eta.getByRole('radio', { name: 'تاريخين' }).click();
  await expect(eta.locator('[data-nr-eta-sample]')).toContainText(/\d{4}\/\d{2}\/\d{2} – \d{4}\/\d{2}\/\d{2}/);
  // السبت كمان
  await eta.locator('[data-nr-eta-off="6"]').click();
  await expect(eta.locator('[data-nr-eta-off="6"]')).toHaveAttribute('aria-pressed', 'true');
  await eta.locator('[data-nr-eta-save]').click();
  await expect(page.locator('.toast, [role=status]').filter({ hasText: 'اتحفظ وقت التوصيل المتوقع' })).toBeVisible();
  const row = (mock.settings || []).find((x) => x.section === 'notif_eta');
  expect([row.data.mode, row.data.off]).toEqual(['date', [5, 6]]);
});

// صفوت 21 ديسمبر («Holidays and days off» بتاعة البلجن اللي على الموقع): أجازات بعينها مابتتحسبش زي أيام الأسبوع
test('«وقت التوصيل المتوقع»: أجازات مابتتحسبش — بتتضاف وتتشال وبتتحفظ، واللي عدّى مابيتحفظش', async ({ page }) => {
  await signIn(page);
  const form = await edit(page, 'cu1');
  const eta = form.locator('[data-nr-sec="eta"]');
  const hol = eta.locator('[data-nr-eta-hol]');
  await expect(hol).toContainText('مفيش أجازات مضافة');
  const soon = cairoDay(400); const old = cairoDay(-400); // أجازة جاية وأجازة عدّت (بأيام القاهرة)
  await hol.locator('#nr-eta-hol').fill(old);
  await hol.locator('[data-nr-eta-hol-add]').click();
  await hol.locator('#nr-eta-hol').fill(soon);
  await hol.locator('[data-nr-eta-hol-add]').click();
  await expect(hol.locator('[data-nr-eta-hol-day="' + soon + '"]')).toBeVisible();
  // اليوم المكرر مابيتضافش تاني
  await hol.locator('#nr-eta-hol').fill(soon);
  await hol.locator('[data-nr-eta-hol-add]').click();
  await expect(hol.locator('[data-nr-eta-hol-day="' + soon + '"]')).toHaveCount(1);
  await eta.locator('[data-nr-eta-save]').click();
  await expect(page.locator('.toast, [role=status]').filter({ hasText: 'اتحفظ وقت التوصيل المتوقع' })).toBeVisible();
  const row = () => (mock.settings || []).find((x) => x.section === 'notif_eta');
  expect(row().data.holidays).toEqual([soon]); // اللي عدّى اتشال وقت الحفظ
  // والشيل: ضغطة على الشيب
  await hol.locator('[data-nr-eta-hol-day="' + soon + '"]').click();
  await expect(hol).toContainText('مفيش أجازات مضافة');
  await eta.locator('[data-nr-eta-save]').click();
  await expect(page.locator('.toast, [role=status]').filter({ hasText: 'اتحفظ وقت التوصيل المتوقع' })).toBeVisible();
  await expect.poll(() => row().data.holidays).toEqual([]);
});
