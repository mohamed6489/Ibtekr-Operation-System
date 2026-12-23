import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';
import { addDays, cairoDay } from './cairo.mjs';

// «شرايح العملاء» and «الحملات» (Safwat 22 Dec — docs/superpowers/plans/2026-12-22-campaign-safety.md): one picker of customers — for a
// campaign, for the ones it leaves out and for a segment with its name on top; «ماتبعتش للي عنده أوردر لسه ما استلموش»; «إعدادات منع
// الحظر» with the fields of his picture; which number the campaigns go out on; what the campaign's page says of each receiver.
// Mock only. The seed: سلوى · هدير · the script-name customer wait for an order, «أوردر قديم» finished his, يوسف never ordered.
const ADMIN = 'admin.dev@ibtekr.local'; const OPS = 'ops.dev@ibtekr.local';
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => { test.skip(LIVE, 'asserts on the mocked Supabase'); pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message)); mock = await installSupabaseMock(page); });
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });

const cust = (name) => mock.cs.customers.find((c) => c.name === name); const ids = (...names) => names.map((n) => cust(n).id).sort();
const seg = (name, names) => { const g = { id: 'e1000000-0000-4000-8000-0000000000' + String(mock.cs.segments.length + 10), name, min_total: null, min_orders: null, moods: [], last_kind: null, last_from: null, last_to: null, ranges: {}, include_unrated: false, add_ids: ids(...names), remove_ids: [], filters: {}, created_by: null, created_at: new Date().toISOString(), updated_at: null }; mock.cs.segments.push(g); return g; };
/** the campaigns' own number (wa6, by QR) and the sending on, unless a test says otherwise */
function shop({ live = true, number = {} } = {}) {
  mock.settings.push({ section: 'cs', data: { live: { wa: true, campaigns: live } } });
  if (number) mock.cs.channels.push({ ...mock.cs.channels[0], id: 'wa6', name: 'رقم الحملات', audience: 'customers', kind: 'qr', status: 'connected', number: '201000000006', uses: 'none', campaigns: true, ...number });
}
async function signIn(page, id = ADMIN, tab = 'campaigns') {
  await page.goto('/'); await expect(page.locator('#login')).toBeVisible(); await page.fill('#lg-id', id); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click(); await expect(page.locator('#root')).toBeVisible();
  await page.waitForFunction(() => window.IBCS && window.IBCS.state() === 'ready'); await page.evaluate((t) => { location.hash = '#cs-' + t; }, tab);
  const P = page.locator('#pg-cs'); await expect(P.locator('.cs-tab-' + tab)).toBeVisible(); return P;
}
const modal = (page) => page.locator('.modal').last();
const row = (m, name) => m.locator('[data-cpk-row]').filter({ hasText: name });
async function start(page, P, name, segName) {
  await P.locator('[data-camp-new]').first().click(); await P.locator('#wz-name').fill(name);
  if (segName) { await P.locator('#wz-seg').click(); await page.getByRole('option', { name: new RegExp(segName) }).click(); }
}
const next = (P) => P.locator('[data-wz-next]').click();
const count = (P) => P.locator('[data-recipients]');

test('a segment is the customers\' own popup with its name on top: search, filter, tick, save — a fixed list; editing opens it on its people; a taken name and a close with unsaved ticks are asked about', async ({ page }) => {
  shop(); const P = await signIn(page, ADMIN, 'segments');
  await P.locator('[data-seg-new]').click(); const m = modal(page);
  await expect(m.locator('[data-camp-picker="segment"]')).toBeVisible(); await expect(m.locator('#cpk-name')).toBeFocused(); await expect(m.locator('[data-fm-btn="cust-camp"]')).toBeVisible();
  await expect(m.locator('[data-cpk-count]')).toHaveAttribute('data-cpk-count', '5'); await expect(m.locator('[data-cpk-ok]')).toBeDisabled(); // nobody ticked yet
  await m.locator('#cpk-q').fill('يوسف'); await expect(m.locator('[data-cpk-row]')).toHaveCount(1); await row(m, 'يوسف حامد').click();
  await m.locator('#cpk-q').fill(''); await expect(m.locator('[data-cpk-row]')).toHaveCount(5); await row(m, 'هدير عميل').click();
  await expect(m.locator('[data-cpk-picked]')).toHaveAttribute('data-cpk-picked', '2'); await m.locator('[data-cpk-only]').click(); await expect(m.locator('[data-cpk-row]')).toHaveCount(2);
  await m.locator('[data-cpk-ok]').click(); await expect(m).toContainText('اكتب اسم الشريحة'); // the name is asked for, the ticks stay
  await m.locator('#cpk-name').fill('VIP راضيين'); await m.locator('[data-cpk-ok]').click(); await expect(m).toContainText('فيه شريحة بنفس الاسم');
  await m.locator('#cpk-name').fill('عملاء الإضاءة'); await expect(m.locator('[data-cpk-ok]')).toHaveText('اعمل الشريحة (عميلين)'); await m.locator('[data-cpk-ok]').click();
  await expect(page.locator('.modal')).toHaveCount(0); await expect(P.locator('[data-seg-back]')).toBeVisible(); await expect(P.locator('table tbody tr')).toHaveCount(2); // opened on it
  const g = mock.cs.segments.find((x) => x.name === 'عملاء الإضاءة'); expect([...g.add_ids].sort()).toEqual(ids('يوسف حامد', 'هدير عميل')); expect(g).toMatchObject({ filters: {}, min_total: null, min_orders: null, remove_ids: [] });
  // editing: the same popup on its people; closing it with a change asks first
  await P.locator('[data-seg-edit]').click(); const e = modal(page); await expect(e.locator('#cpk-name')).toHaveValue('عملاء الإضاءة'); await expect(e.locator('[data-cpk-picked]')).toHaveAttribute('data-cpk-picked', '2');
  await row(e, 'أوردر قديم').click(); await page.keyboard.press('Escape'); const ask = modal(page); await expect(ask).toContainText('تقفل من غير حفظ؟'); await ask.getByRole('button', { name: 'رجوع' }).click();
  await e.locator('[data-cpk-ok]').click(); await expect(P.locator('table tbody tr')).toHaveCount(3); expect(g.add_ids.length === 3 || mock.cs.segments.find((x) => x.id === g.id).add_ids.length === 3).toBe(true);
  // a segment that was made of conditions says that saving pins it to the people ticked
  await P.locator('[data-seg-back]').click(); await P.locator('[data-seg-open]').filter({ hasText: 'VIP راضيين' }).click(); await P.locator('[data-seg-edit]').click(); await expect(modal(page)).toContainText('كانت بشروط');
});

test('a campaign: who gets it, who is left out by name in the same popup, the open orders\' switch, the message, Cairo\'s time, the review — then its page', async ({ page }) => {
  shop(); seg('عملاء المعرض', ['سلوى زيتوني', 'هدير عميل', 'أوردر قديم', 'يوسف حامد']); const P = await signIn(page);
  await start(page, P, 'عرض العيد', 'عملاء المعرض');
  await expect(P.locator('#wz-chan')).toContainText('رقم الحملات'); await expect(count(P)).toHaveAttribute('data-recipients', '2'); // two of the four wait for an order
  await expect(P.locator('[data-out-why="open_order"]')).toContainText('2'); await expect(P.locator('[data-camp-who-not]')).toContainText('اللي استلموا حملة في آخر 7 أيام');
  await P.locator('#wz-open').click(); await expect(count(P)).toHaveAttribute('data-recipients', '3'); await expect(P.locator('[data-out-why="complaint"]')).toContainText('1'); await P.locator('#wz-open').click(); // سلوى has a complaint open: the settings keep her out await expect(count(P)).toHaveAttribute('data-recipients', '2');
  // the ones left out: the campaign's own customers only, and why one would not get it anyway
  await P.locator('[data-exclude-open]').click(); const m = modal(page); await expect(m.locator('[data-camp-picker="exclude"]')).toBeVisible(); await expect(m.locator('[data-cpk-row]')).toHaveCount(4); await expect(row(m, 'سلوى زيتوني')).toContainText('مش هيستلم: عنده أوردر');
  await row(m, 'يوسف حامد').click(); await expect(m.locator('[data-cpk-ok]')).toHaveText('استبعد عميل واحد');
  // the row just ticked is still under the pointer: it looks ticked, like one the pointer is not on (Safwat's pictures, 22 Dec)
  const bg = () => row(m, 'يوسف حامد').evaluate((e) => getComputedStyle(e).backgroundColor); const under = await bg(); await m.locator('#cpk-q').hover(); expect(await bg()).toBe(under); await m.locator('[data-cpk-ok]').click();
  await expect(P.locator('[data-excluded-count]')).toHaveAttribute('data-excluded-count', '1'); await expect(count(P)).toHaveAttribute('data-recipients', '1'); await expect(P.locator('[data-out-why="excluded"]')).toContainText('1');
  await P.locator('[data-wz-list]').click(); const l = modal(page); await expect(l.locator('[data-cal-row]')).toHaveCount(1); await expect(l.locator('[data-cal-row]')).toContainText('أوردر قديم'); await l.getByRole('tab', { name: /مش هيستلموا/ }).click(); await expect(l.locator('[data-cal-row]').filter({ hasText: 'يوسف حامد' })).toContainText('مستبعد بالاسم'); await l.getByRole('button', { name: 'إغلاق' }).last().click();
  // the message: only what the sender fills, the discount code asked for once it is in the words
  await next(P); await expect(P.locator('[data-wz-preview]')).toBeHidden(); await next(P); await expect(P).toContainText('نص الرسالة مطلوب');
  await P.locator('#wz-text').fill('أوردر {رقم_الأوردر}'); await next(P); await expect(P).toContainText('شيل {رقم_الأوردر}');
  await P.locator('#wz-text').fill('أهلاً '); await P.locator('[data-wz-var="اسم_العميل"]').click(); await expect(P.locator('#wz-text')).toHaveValue('أهلاً {اسم_العميل}'); await expect(P.locator('[data-wz-preview]')).toContainText('أهلاً نهى'); await expect(P.locator('[data-wz-preview]')).toContainText('اكتب «إيقاف»');
  await P.locator('[data-wz-var="كود_الخصم"]').click(); await next(P); await expect(P).toContainText('حدد قيمة الكود'); await P.locator('#wz-code').fill('NOOR15'); await expect(P.locator('[data-wz-preview]')).toContainText('NOOR15'); await next(P);
  // when: tomorrow at 11 by Cairo, another hour, the settings in words with how long it takes
  const day = addDays(cairoDay(), 1); await expect(P.locator('#wz-at-h')).toHaveValue('11'); await P.locator('#wz-at-h').fill('4'); await P.getByRole('radio', { name: 'م', exact: true }).click();
  await expect(P.locator('[data-wz-start]')).toContainText('4:00 م'); await expect(P.locator('[data-camp-safety-card]')).toContainText('من 25 لـ 60 ثانية'); await expect(P.locator('[data-camp-estimate]')).toContainText('هتاخد'); await next(P);
  // the review: nothing goes before it is ticked and confirmed
  await expect(P.locator('[data-camp-wizard="3"]')).toContainText('عميل واحد من شريحة «عملاء المعرض»'); await next(P); await expect(P).toContainText('علّم إنك راجعت'); expect(mock.cs.campaigns.some((k) => k.name === 'عرض العيد')).toBe(false);
  await P.getByRole('checkbox', { name: /راجعت العملاء/ }).click(); await next(P); await modal(page).getByRole('button', { name: 'جدول الحملة' }).click();
  await expect(P.locator('[data-camp-detail="مجدولة"]')).toBeVisible(); const k = mock.cs.campaigns.find((x) => x.name === 'عرض العيد');
  expect(k).toMatchObject({ status: 'مجدولة', channel: 'wa6', size: 1, exclude_ids: ids('يوسف حامد'), skip_open_orders: true, discount_code: 'NOOR15', template_id: null }); expect(k.body).toContain('{اسم_العميل}{كود_الخصم}');
  const off = new Intl.DateTimeFormat('en-US', { timeZone: 'Africa/Cairo', timeZoneName: 'longOffset' }).formatToParts(new Date(day + 'T14:00:00Z')).find((x) => x.type === 'timeZoneName').value.replace('GMT', ''); expect(new Date(k.scheduled_at).getTime()).toBe(Date.parse(day + 'T16:00:00' + off));
  expect(mock.cs.recipients.filter((r) => r.campaign_id === k.id).map((r) => r.customer_id)).toEqual(ids('أوردر قديم')); await expect(P.locator('[data-camp-wait]')).toContainText('هتبدأ بكرة 4:00 م');
});

test('a draft keeps everything — the ones left out, the hour chosen, the picked customers as a segment — and opens as it was; its copy starts on its own day', async ({ page }) => {
  shop(); const P = await signIn(page); await start(page, P, 'مسودة رمضان');
  await P.locator('[data-wz-src="filters"]').click(); await P.locator('[data-pick-open]').click(); const m = modal(page); await row(m, 'أوردر قديم').click(); await row(m, 'يوسف حامد').click(); await m.locator('[data-cpk-ok]').click(); await expect(P.locator('[data-picked-count]')).toHaveAttribute('data-picked-count', '2');
  await P.locator('[data-exclude-open]').click(); await row(modal(page), 'يوسف حامد').click(); await modal(page).locator('[data-cpk-ok]').click(); await P.locator('#wz-open').click();
  await next(P); await P.locator('#wz-text').fill('رمضان كريم'); await next(P); await P.locator('#wz-at-h').fill('2'); await P.getByRole('radio', { name: 'م', exact: true }).click(); await P.locator('#wz-cap').fill('50');
  await page.locator('[data-wz-draft]').click(); await expect(P.locator('[data-camp-wizard]')).toHaveCount(0); const k = mock.cs.campaigns.find((x) => x.name === 'مسودة رمضان'); const g = mock.cs.segments.find((x) => x.id === k.segment_id);
  expect([k.status, k.cap_per_day, k.skip_open_orders, k.exclude_ids, g.name, [...g.add_ids].sort()]).toEqual(['مسودة', 50, false, ids('يوسف حامد'), 'مسودة رمضان', ids('أوردر قديم', 'يوسف حامد')]);
  await P.locator('[data-camp-open]').filter({ hasText: 'مسودة رمضان' }).click(); await P.getByRole('button', { name: 'تكملة التعديل' }).click();
  await expect(P.locator('#wz-seg')).toContainText('مسودة رمضان'); await expect(P.locator('[data-excluded-count]')).toHaveAttribute('data-excluded-count', '1'); await expect(count(P)).toHaveAttribute('data-recipients', '1');
  await next(P); await expect(P.locator('#wz-text')).toHaveValue('رمضان كريم'); await next(P); await expect(P.locator('#wz-at-h')).toHaveValue('2'); await expect(P.locator('#wz-cap')).toHaveValue('50'); await expect(P.locator('[data-wz-start]')).toContainText('2:00 م');
  await page.locator('[data-wz-draft]').click(); await expect(P.locator('[data-camp-wizard]')).toHaveCount(0); expect(mock.cs.campaigns.filter((x) => x.name === 'مسودة رمضان').length).toBe(1);
});

test('the sending is one switch on this page: off, the review says so and the admin opens it from there; a member of the team is told who does; before 0285 a draft still saves', async ({ page }) => {
  shop({ live: false }); seg('عملاء المعرض', ['أوردر قديم', 'يوسف حامد']); const P = await signIn(page); await expect(P.locator('[data-camp-state="off"]')).toContainText('مقفول');
  await start(page, P, 'حملة مقفولة', 'عملاء المعرض'); await next(P); await P.locator('#wz-text').fill('أهلاً'); await next(P); await P.locator('[data-wz-when="now"]').click(); await next(P);
  await expect(P.locator('[data-wz-next][data-wz-why="off"]')).toBeDisabled(); await P.locator('[data-wz-live]').click(); await modal(page).getByRole('button', { name: 'شغّل الإرسال' }).click();
  await expect(P.locator('[data-wz-why]')).toHaveCount(0); expect(mock.settings.find((s) => s.section === 'cs').data.live).toEqual({ wa: true, campaigns: true });
  await P.getByRole('checkbox', { name: /راجعت العملاء/ }).click(); await next(P); await modal(page).getByRole('button', { name: 'ابدأ الإرسال' }).click(); await expect(P.locator('[data-camp-detail]')).toBeVisible(); expect(mock.cs.campaigns.find((x) => x.name === 'حملة مقفولة').size).toBe(2);
  await P.locator('[data-camp-back]').click(); await P.locator('#camp-live').click(); await modal(page).getByRole('button', { name: 'اقفل الإرسال' }).click(); await expect(P.locator('[data-camp-state="off"]')).toBeVisible();
  await expect(P.locator('[data-camp-open]').filter({ hasText: 'حملة مقفولة' })).toContainText('مستنية: إرسال الحملات مقفول');
});

test('a member who manages the campaigns: the settings to read, no switch and no numbers; before 0285 the page says what is missing', async ({ page }) => {
  shop({ live: false }); mock.campOff = true; mock.profiles.find((p) => p.email === OPS).custom_perms = { 'cs.manage': 'F' }; const P = await signIn(page, OPS);
  await expect(P.locator('[data-camp-state]')).toContainText('محتاجة تحديث قاعدة البيانات'); mock.campOff = false; await page.evaluate(() => window.IBCampaigns.load(true));
  await expect(P.locator('[data-camp-state="off"]')).toContainText('الأدمن بيشغّله'); await expect(P.locator('#camp-live')).toHaveCount(0); await expect(P.locator('[data-camp-jobs-open]')).toHaveCount(0);
  await P.locator('[data-safe-open]').click(); const m = modal(page); await expect(m.locator('[data-camp-safety="view"]')).toBeVisible(); await expect(m.locator('#csf-gapMin')).toBeDisabled(); await expect(m.locator('[data-safe-save]')).toHaveCount(0); await expect(m).toContainText('الأدمن بس بيعدّل');
});

test('«إعدادات منع الحظر»: the fields of the picture with their words, the floor and the order checked, saved for every campaign; the wizard and the page follow', async ({ page }) => {
  shop(); seg('عملاء المعرض', ['أوردر قديم', 'يوسف حامد']); const P = await signIn(page); await P.locator('[data-safe-open]').click(); const m = modal(page);
  for (const t of ['تفعيل حماية منع الحظر', 'الحد الأدنى للتأخير بين الرسايل (بالثواني)', 'الحد الأقصى للتأخير بين الرسايل (بالثواني)', 'التأخير عند حدوث خطأ (بالثواني)', 'حجم الدفعة (عدد الرسايل)', 'التأخير بعد كل دفعة (بالثواني)', 'التأخير بعد 50 رسالة (بالثواني)', 'التأخير بعد 100 رسالة (بالثواني)', 'الحد الأقصى للرسايل في الساعة', 'مواعيد الإرسال', 'اللي عنده شكوى مفتوحة', 'مفيش إعداد بيمنع الحظر 100%']) await expect(m).toContainText(t);
  await expect(m.locator('[data-safe-human="batchRest"]')).toHaveText('= 5 دقايق'); await m.locator('#csf-gapMin').fill('2'); await m.locator('#csf-gapMax').fill('5'); await m.locator('[data-safe-save]').click();
  await expect(m).toContainText('من 20 لـ 600'); expect(mock.settings.some((s) => s.section === 'campaign_safety')).toBe(false); await expect(m.locator('#csf-gapMin')).toBeFocused();
  await m.locator('#csf-gapMin').fill('40'); await m.locator('#csf-gapMax').fill('30'); await expect(m).toContainText('لازم يبقى قد الحد الأدنى أو أكتر'); await m.locator('#csf-gapMax').fill('90'); await m.locator('#csf-perHour').fill('30'); await expect(m.locator('[data-safe-summary]')).toContainText('من 40 لـ 90 ثانية'); await m.locator('#csf-complaint').click();
  await m.locator('[data-safe-save]').click(); await expect(page.locator('.modal')).toHaveCount(0); expect(mock.settings.find((s) => s.section === 'campaign_safety').data).toMatchObject({ on: true, gapMin: 40, gapMax: 90, perHour: 30, complaint: false, batch: 20 });
  await expect(P.locator('[data-camp-state]')).toContainText('من 40 لـ 90 ثانية'); await start(page, P, 'x', 'عملاء المعرض'); await expect(P.locator('[data-camp-who-not]')).not.toContainText('شكوى مفتوحة');
  // the calm numbers come back, and the protection off closes the speed's fields alone
  await P.locator('[data-camp-who-not] [data-safe-open]').click(); const w = modal(page); await w.locator('[data-safe-reset]').click(); await expect(w.locator('#csf-gapMin')).toHaveValue('25'); await w.locator('#csf-on').click(); await expect(w.locator('#csf-gapMin')).toBeDisabled(); await expect(w.locator('#csf-againDays')).toBeEnabled();
});

// Safwat 23 Dec — «الغي زرار اختار الرقم و خليها اني اختار من ال dropdown علطول» (decision 18)
const jobs = () => mock.csWrites.filter((w) => w.op === 'number_jobs').map((w) => [w.id, w.uses, w.campaigns]);
const own = () => Object.assign(mock.cs.channels.find((c) => c.id === 'wa1'), { kind: 'qr', status: 'connected', number: '201000000001', uses: 'alerts' });
test('which number: the admin picks any customers\' number from the list itself, no button beside it; it takes the campaigns when the campaign is confirmed — beside the jobs it has —, not by the picking and not by a draft', async ({ page }) => {
  shop({ number: null }); own(); mock.cs.channels.push({ ...mock.cs.channels[0], id: 'wa6', name: 'رقم تاني', kind: 'qr', status: 'disconnected', number: null, uses: 'both' }); seg('عملاء المعرض', ['أوردر قديم', 'يوسف حامد']); const P = await signIn(page);
  await expect(P.locator('[data-camp-state]')).toContainText('الرقم بتختاره وإنت بتعمل الحملة'); await expect(P.getByRole('button', { name: 'اختار الرقم' })).toHaveCount(0); await expect(P.locator('[data-camp-jobs-open]')).toHaveText('أرقام الحملات');
  await start(page, P, 'حملة ديسمبر', 'عملاء المعرض'); const chan = P.locator('#wz-chan'); await expect(P.locator('[data-camp-chan] button')).toHaveCount(1); await expect(chan).toContainText('اختار الرقم'); // the list and nothing else
  await next(P); await expect(P.locator('[data-camp-wizard="0"]')).toBeVisible(); await expect(chan).toBeFocused(); await expect(P.locator('[data-camp-chan]')).toContainText('اختار الرقم اللي الحملة تطلع منه');
  await chan.click(); await expect(page.getByRole('option')).toHaveCount(2); await expect(page.getByRole('option', { disabled: true })).toHaveCount(0); const second = page.getByRole('option', { name: /رقم تاني/ }); await expect(second).toContainText('تنبيهات ورد آلي'); await second.click(); // the makers' number is not there
  await expect(P.locator('[data-camp-chan="wa6"]')).toContainText('لسه مااتربطش'); await chan.click(); await page.getByRole('option', { name: /واتساب 1/ }).click(); await expect(P.locator('[data-camp-chan-line]')).toHaveText('عليه شات العملاء والتنبيهات كمان — لو واتساب حظره هيقفوا معاه.'); expect(jobs()).toEqual([]);
  // a draft keeps the pick and gives the number nothing
  await page.getByRole('button', { name: 'حفظ كمسودة' }).first().click(); await expect(P.locator('[data-camp-open]').filter({ hasText: 'حملة ديسمبر' })).toBeVisible(); expect(mock.cs.campaigns.find((k) => k.name === 'حملة ديسمبر')).toMatchObject({ channel: 'wa1', status: 'مسودة' }); expect(jobs()).toEqual([]);
  await P.locator('[data-camp-open]').filter({ hasText: 'حملة ديسمبر' }).click(); await P.getByRole('button', { name: 'تكملة التعديل' }).click(); await expect(P.locator('[data-camp-chan="wa1"]')).toBeVisible();
  // the review: the number is not given the campaigns before the confirm; a refusal leaves the draft and says so
  await next(P); await P.locator('#wz-text').fill('أهلاً {اسم_العميل}'); await next(P); await P.locator('[data-wz-when="now"]').click(); await next(P); await expect(P.locator('[data-camp-wizard="3"]')).toContainText('واتساب 1'); await P.getByRole('checkbox', { name: /راجعت العملاء/ }).click(); expect(jobs()).toEqual([]);
  await page.route('**/rest/v1/rpc/cs_wa_number_jobs_set', (r) => r.abort()); await next(P); await modal(page).getByRole('button', { name: 'ابدأ الإرسال' }).click(); await expect(page.locator('.toast', { hasText: 'محفوظة مسودة' })).toContainText('واتساب 1'); expect(mock.cs.campaigns.find((k) => k.name === 'حملة ديسمبر').status).toBe('مسودة');
  await page.unroute('**/rest/v1/rpc/cs_wa_number_jobs_set'); await next(P); await modal(page).getByRole('button', { name: 'ابدأ الإرسال' }).click(); await expect(P.locator('[data-camp-detail]')).toBeVisible();
  expect(jobs()).toEqual([['wa1', 'alerts', true]]); const at = (op) => mock.csWrites.findIndex((w) => w.op === op); expect(at('number_jobs')).toBeLessThan(at('schedule')); expect(mock.cs.campaigns.find((k) => k.name === 'حملة ديسمبر')).toMatchObject({ channel: 'wa1', size: 2 });
  await P.locator('[data-camp-back]').click(); await expect(P.locator('[data-camp-number="wa1"]')).toBeVisible(); // it is a campaigns' number now
});

test('«أرقام الحملات»: the admin puts the campaigns on a number or takes them off; a campaigns-only number keeps its job', async ({ page }) => {
  shop(); own(); const P = await signIn(page); await P.locator('[data-camp-jobs-open]').click(); const m = modal(page); await expect(m.locator('[data-camp-job]')).toHaveCount(2); // the makers' number is not here
  await expect(m.locator('[data-camp-job="wa6"]')).toContainText('حملات بس'); await m.locator('#csj-wa6').click(); await expect(page.locator('.toast.show')).toContainText('للحملات بس'); expect(jobs()).toEqual([]);
  await m.locator('#csj-wa1').click(); await expect.poll(jobs).toEqual([['wa1', 'alerts', true]]); await expect(P.locator('[data-camp-number]')).toHaveCount(2); await m.locator('#csj-wa1').click(); await expect.poll(jobs).toEqual([['wa1', 'alerts', true], ['wa1', 'alerts', false]]); await m.getByRole('button', { name: 'تمام' }).click();
  await start(page, P, 'x'); await expect(P.locator('[data-camp-chan="wa6"]')).toBeVisible(); await expect(P.locator('[data-camp-chan-line]')).toHaveCount(0); // a number of its own: nothing stops with it
});

test('a member who manages the campaigns picks from the numbers that carry them — another is closed, with why; with none the campaign goes on as a draft', async ({ page }) => {
  shop(); own(); seg('عملاء المعرض', ['أوردر قديم']); mock.profiles.find((p) => p.email === OPS).custom_perms = { 'cs.manage': 'F' }; const P = await signIn(page, OPS); await start(page, P, 'بتاعتي', 'عملاء المعرض'); await expect(P.locator('[data-camp-chan="wa6"]')).toBeVisible();
  await P.locator('#wz-chan').click(); const closed = page.getByRole('option', { name: /واتساب 1/ }); await expect(closed).toHaveAttribute('aria-disabled', 'true'); await expect(closed).toContainText('مش عليه «الحملات»'); await closed.focus(); await page.keyboard.press('Enter'); await expect(closed).toBeVisible(); await page.keyboard.press('Escape'); await expect(P.locator('[data-camp-chan="wa6"]')).toBeVisible(); // pressed: nothing
  // the admin took them off it meanwhile: said under the list, the rest goes on as a draft, the last button closed with why
  mock.cs.channels.find((c) => c.id === 'wa6').campaigns = false; await page.evaluate(() => window.IBCS.load()); await expect(P.locator('[data-camp-chan-line]')).toContainText('الأدمن بيختار رقم الحملات'); await expect(P.locator('[data-camp-chan=""]')).toBeVisible();
  await next(P); await P.locator('#wz-text').fill('أهلاً'); await next(P); await next(P); await expect(P.locator('[data-camp-wizard="3"]')).toContainText('الأدمن بيختاره؛ احفظها كمسودة'); await expect(P.locator('[data-wz-next]')).toBeDisabled(); expect(jobs()).toEqual([]);
});

test('the wizard\'s title is the campaign itself: «حملة ‹الاسم›» as the name is typed, the caret where it was and no small name under it; «حملة» never twice; a long one on one line, the form still; a draft opened again says it too', async ({ page }) => {
  shop(); seg('عملاء المعرض', ['أوردر قديم']); const P = await signIn(page); await page.setViewportSize({ width: 1366, height: 900 }); await P.locator('[data-camp-new]').first().click();
  const h1 = P.locator('.page-head h1'); const small = P.locator('.page-head p'); const name = P.locator('#wz-name');
  await expect(h1).toHaveText('حملة جديدة'); await expect(small).toHaveCount(0); await name.click(); await name.pressSequentially('بسيبسب'); await expect(h1).toHaveText('حملة بسيبسب');
  await name.press('Home'); await name.pressSequentially('قط '); await expect(h1).toHaveText('حملة قط بسيبسب'); expect(await name.evaluate((i) => [document.activeElement === i, i.selectionStart])).toEqual([true, 3]); await expect(small).toHaveCount(0);
  for (const [typed, shown] of [['حملة العيد', 'حملة العيد'], ['الحملة الصيفية', 'الحملة الصيفية'], ['حملات العيد', 'حملة حملات العيد'], [' عرض السنة ', 'حملة عرض السنة'], ['<b>x</b>', 'حملة <b>x</b>'], ['   ', 'حملة جديدة']]) { await name.fill(typed); await expect(h1).toHaveText(shown); }
  // a long name ends in «…» on its one line — the name's own field stays where it is, on a computer and on a phone; the mouse over it says all of it
  const LONG = 'عرض نهاية السنة على كل منتجات الإضاءة والمخدات والسجاد والمعلقات لحد آخر يوم في الشهر أو لحد ما الكمية تخلص خالص'; const said = P.locator('[data-wz-title]');
  const at = () => page.evaluate(() => { const t = document.querySelector('#pg-cs [data-wz-title]'); return [document.querySelector('#wz-name').getBoundingClientRect().top, t.offsetHeight, document.body.scrollWidth - document.body.clientWidth]; });
  for (const size of [{ width: 390, height: 844 }, { width: 1366, height: 900 }]) { await page.setViewportSize(size); await name.fill('عرض'); const was = await at(); await name.fill(LONG); expect(await at()).toEqual(was); expect(was[2]).toBe(0); await expect(h1).toHaveText('حملة ' + LONG); }
  await said.hover(); await expect(said).toHaveAttribute('title', 'حملة ' + LONG); await P.locator('.csw-steps').hover(); await name.fill('بسيبسب'); await said.hover(); await expect(said).toHaveAttribute('title', '');
  // the page drawn again, the next step, the draft opened again: the same title — and the page's own back when the wizard is left
  await P.locator('#wz-seg').click(); await page.getByRole('option', { name: /عملاء المعرض/ }).click(); await expect(h1).toHaveText('حملة بسيبسب'); await expect(small).toHaveCount(0); await next(P); await expect(P.locator('[data-camp-wizard="1"]')).toBeVisible(); await expect(h1).toHaveText('حملة بسيبسب');
  await page.locator('[data-wz-draft]').click(); await expect(P.locator('[data-camp-wizard]')).toHaveCount(0); await expect(h1).toHaveText('خدمة العملاء'); await expect(small).toHaveCount(1);
  await P.locator('[data-camp-open]').filter({ hasText: 'بسيبسب' }).click(); await P.getByRole('button', { name: 'تكملة التعديل' }).click(); await expect(h1).toHaveText('حملة بسيبسب'); await expect(small).toHaveCount(0); await name.fill(''); await expect(h1).toHaveText('تعديل الحملة');
});

test('«المعلم الذكي»: a campaign\'s tour with no number chosen stops at «تطلع من رقم» and goes on with the pick; with the campaigns\' own number there it passes it by itself', async ({ page }) => {
  shop({ number: null }); own(); seg('عملاء المعرض', ['أوردر قديم']); const P = await signIn(page); const tip = page.locator('.ibt-tip');
  await page.evaluate(() => window.IBTour.start('camp.add')); await expect(tip).toContainText('اضغط «+ حملة جديدة»'); await P.locator('[data-camp-new]').first().click(); await expect(tip).toContainText('اكتب «اسم الحملة»'); await P.locator('#wz-name').fill('عرض ديسمبر'); await P.locator('#wz-name').press('Tab');
  await expect(tip).toContainText('اضغط «تطلع من رقم»'); await P.locator('#wz-chan').click(); await expect(tip).toContainText('اختار الرقم اللي الحملة تطلع منه'); await page.getByRole('option', { name: /واتساب 1/ }).click(); await expect(tip).toContainText('اختار هتروح لمين'); await expect(P.locator('[data-camp-chan="wa1"]')).toBeVisible();
  // the number's own tour, the wizard open on it: the list, the pick, done
  await page.evaluate(() => window.IBTour.start('camp.number')); await expect(tip).toContainText('اضغط «تطلع من رقم»'); await P.locator('#wz-chan').click(); await page.getByRole('option', { name: /واتساب 1/ }).click(); await expect(tip).toContainText('الحملة هتطلع من الرقم ده'); await tip.getByRole('button', { name: 'تمام' }).click();
  // a number that carries the campaigns is chosen by itself: straight to the customers
  mock.cs.channels.find((c) => c.id === 'wa1').campaigns = true; await page.evaluate(() => window.IBCS.load()); await page.locator('[data-wz-cancel]').click(); await modal(page).getByRole('button', { name: 'سيبها' }).click();
  // the name typed once the tour is on its step, as a member sees it: a TYPE step passes on a value new since it began, so a name typed
  // in the frame before it begins (CI's machine, 23 Dec) is its starting value and the step waits for another one
  await page.evaluate(() => window.IBTour.start('camp.add')); await expect(tip).toContainText('اضغط «+ حملة جديدة»'); await P.locator('[data-camp-new]').first().click();
  await expect(tip).toContainText('اكتب «اسم الحملة»'); await P.locator('#wz-name').fill('عرض تاني'); await P.locator('#wz-name').press('Tab'); await expect(tip).toContainText('اختار هتروح لمين');
});

test('a sheet: our customers by phone, the new numbers left out until they are said to have agreed — then they are customers and in the campaign', async ({ page }) => {
  shop(); const P = await signIn(page); await start(page, P, 'شيت المعرض'); await P.locator('[data-wz-src="file"]').click();
  await page.setInputFiles('#wz-file', { name: 'معرض.csv', mimeType: 'text/csv', buffer: Buffer.from('﻿الاسم,الموبايل\nأوردر قديم,01000000000\nحد جديد,01099999999\nغلط,12\n', 'utf8') });
  await expect(P.locator('[data-sheet-review]')).toContainText('أرقام جديدة'); await expect(count(P)).toHaveAttribute('data-recipients', '1'); await P.getByText('ضيفهم للعملاء وابعتلهم').click(); await expect(count(P)).toHaveAttribute('data-recipients', '2');
  await next(P); await expect(P).toContainText('أكّد إن الأرقام الجديدة وافقوا'); await P.getByRole('checkbox', { name: /وافقوا بنفسهم/ }).click(); await next(P); await P.locator('#wz-text').fill('أهلاً'); await next(P); await next(P);
  await P.getByRole('checkbox', { name: /راجعت العملاء/ }).click(); await next(P); await modal(page).getByRole('button', { name: 'جدول الحملة' }).click(); await expect(P.locator('[data-camp-detail]')).toBeVisible();
  const made = cust('حد جديد'); expect(made).toMatchObject({ created_from: 'import', source: 'شيت حملة «شيت المعرض»' }); const k = mock.cs.campaigns.find((x) => x.name === 'شيت المعرض'); expect(k.size).toBe(2);
  expect(mock.cs.recipients.filter((r) => r.campaign_id === k.id).map((r) => r.customer_id).sort()).toEqual(ids('أوردر قديم', 'حد جديد'));
});

test('a campaign\'s page: what became of each one and why, a page at a time; the one that stopped by itself says why and goes on for the rest', async ({ page }) => {
  shop(); const g = seg('عملاء المعرض', ['أوردر قديم', 'يوسف حامد']); const now = Date.now(); const at = (min) => new Date(now - min * 60000).toISOString(); const id = 'f1000000-0000-4000-8000-000000000001';
  mock.cs.campaigns.push({ ...mock.cs.campaigns[0], id, name: 'رجوع العملاء', segment_id: g.id, channel: 'wa6', status: 'متوقفة', size: 130, scheduled_at: at(300), stats: { sent: 6, delivered: 4, read: 2, replies: 1, failed: 3, skipped: 1, stops: 1, queued: 120, stopped: 'streak' } });
  const put = (i, name, status, x) => ({ id: i, campaign_id: id, customer_id: name ? cust(name).id : null, phone: '010', status, at: at(i), reply: null, error: null, ...(x || {}) });
  mock.cs.recipients = [put(1, 'سلوى زيتوني', 'skipped', { error: 'open_order' }), put(2, 'هدير عميل', 'failed', { error: 'not_on_whatsapp' }), put(3, 'أوردر قديم', 'replied', { reply: 'إيقاف', error: 'stop' }), put(4, 'يوسف حامد', 'replied', { reply: 'بكام؟' }), put(5, null, 'read')].concat(Array.from({ length: 120 }, (x, i) => put(10 + i, null, 'queued', { at: null })));
  mock.campOrders = { [id]: [2, 1500] }; const P = await signIn(page); const r0 = P.locator('[data-camp-open]').filter({ hasText: 'رجوع العملاء' }); await expect(r0).toContainText('وقفت لوحدها: 3 رسايل ورا بعض'); await r0.click();
  await expect(P.locator('[data-camp-stopped="streak"]')).toBeVisible(); await expect(P.locator('[data-camp-counts]')).toContainText('120'); await expect(P).toContainText('1,500');
  await expect(P.locator('[data-rec]')).toHaveCount(100); const T = P.locator('table').last(); for (const w of ['عنده أوردر لسه ما استلموش', 'الرقم مش على واتساب', 'كتب «إيقاف»', '«بكام؟»']) await expect(T).toContainText(w); await P.locator('[data-rec-more]').click(); await expect(P.locator('[data-rec]')).toHaveCount(125); await expect(P.locator('[data-rec-more]')).toHaveCount(0);
  await P.locator('[data-camp-recf]').getByRole('tab', { name: 'ما اتبعتتش' }).click(); await expect(P.locator('[data-rec]')).toHaveCount(1); await expect(P.locator('[data-rec="failed"]')).toBeVisible();
  await P.locator('[data-camp-resume]').click(); await expect(P.locator('[data-camp-detail="مجدولة"]')).toBeVisible(); await expect(P.locator('[data-camp-stopped]')).toHaveCount(0); expect(mock.cs.campaigns.find((k) => k.id === id).stats.stopped).toBeUndefined();
  await P.locator('[data-camp-pause]').click(); await expect(P.locator('[data-camp-detail="متوقفة"]')).toBeVisible();
});

test('a number on Meta: the campaign is an approved template — the words locked, the trial through that number, the template kept on the campaign', async ({ page }) => {
  shop({ number: { kind: 'meta', name: 'الحملات الرسمي' } }); mock.waCloud = { configured: true, configId: true, linked: true, number: '+20 100 000 0001', calls: [] }; seg('عملاء المعرض', ['أوردر قديم']); const P = await signIn(page);
  await start(page, P, 'حملة بقالب', 'عملاء المعرض'); await next(P); await expect(P.locator('[data-wz-template]')).toContainText('الرقم على Meta'); await expect(P.locator('#wz-text')).toHaveCount(0); await next(P); await expect(P.locator('[data-wz-template] .err-msg')).toContainText('قالب Meta معتمد');
  await P.locator('[data-wz-pick-template]').click(); await page.locator('.modal [data-tpl-pick] [data-tpl]').first().click(); await expect(P.locator('[data-wz-template]')).toContainText('order_confirmed_v1'); await expect(P.locator('#wz-text')).toBeDisabled(); await expect(P.locator('#wz-text')).toHaveValue(/أوردرك/);
  await P.locator('[data-wz-test]').click(); await page.locator('.modal #phone').fill('01011112222'); await modal(page).getByRole('button', { name: 'ابعت التجربة' }).click(); await expect(page.locator('.modal')).toHaveCount(0); expect(mock.waCloud.last.test).toMatchObject({ template: 'order_confirmed_v1', phone_len: 11 });
  await next(P); await expect(P.locator('[data-camp-safety-card]')).toContainText('Meta بتحدد سرعة'); await next(P); await P.getByRole('checkbox', { name: /راجعت العملاء/ }).click(); await next(P); await modal(page).getByRole('button', { name: 'جدول الحملة' }).click(); await expect(P.locator('[data-camp-detail]')).toBeVisible();
  expect(mock.cs.campaigns.find((x) => x.name === 'حملة بقالب')).toMatchObject({ status: 'مجدولة', channel: 'wa6', template_id: mock.cs.templates[0].id });
});

test('a trial from a number by QR: the campaign\'s own words to a number typed, in its thread', async ({ page }) => {
  shop(); seg('عملاء المعرض', ['أوردر قديم']); const P = await signIn(page); await start(page, P, 'x', 'عملاء المعرض'); await next(P); await P.locator('#wz-text').fill('أهلاً {اسم_العميل}'); await P.locator('[data-wz-test]').click();
  await page.locator('.modal #phone').fill('01011112222'); await modal(page).getByRole('button', { name: 'ابعت التجربة' }).click(); await expect(page.locator('.modal')).toHaveCount(0);
  await expect.poll(() => mock.cs.messages.filter((x) => x.kind === 'out').slice(-1).map((x) => x.text)).toEqual(['أهلاً نهى\n\nاكتب «إيقاف» لو مش عايز رسايل عروض.']); expect(mock.cs.conversations.at(-1)).toMatchObject({ channel: 'wa6', seg: 'customers' });
});

test('the picker of a campaign\'s customers: the ones who cannot get one are shown and locked with why; «كلّمونا على واتساب» narrows it; the customers page\'s filter works inside it', async ({ page }) => {
  shop(); cust('هدير عميل').consent = false; cust('يوسف حامد').blocked_at = new Date().toISOString(); const P = await signIn(page); await start(page, P, 'x'); await P.locator('[data-wz-src="filters"]').click(); await P.locator('[data-pick-open]').click(); const m = modal(page);
  await expect(row(m, 'هدير عميل')).toContainText('مش موافق على رسايل العروض'); await expect(row(m, 'هدير عميل').getByRole('checkbox')).toBeDisabled(); await expect(row(m, 'يوسف حامد')).toContainText('محظور');
  await m.locator('[data-cpk-all]').click(); await expect(m.locator('[data-cpk-picked]')).toHaveAttribute('data-cpk-picked', '3'); await m.locator('[data-cpk-none]').click(); await m.locator('[data-cpk-wrote]').click(); await expect(m.locator('[data-cpk-row]')).toHaveCount(1); await expect(m.locator('[data-cpk-row]')).toContainText('سلوى زيتوني'); await m.locator('[data-cpk-wrote]').click();
  await m.locator('[data-fm-btn="cust-camp"]').click(); const menu = page.locator('[data-fm-menu="cust-camp"]'); await expect(menu.locator('[data-fm-tab] .fm-tl')).toHaveText(['القنوات', 'تقييم العميل', 'الحالة', 'عدد الأوردرات', 'إجمالي الشراء', 'آخر أوردر', 'التقييم', 'تقييم الفريق', 'آخر نشاط', 'طريقة الدفع', 'حالة التأكيد']);
  await menu.locator('[data-fm-tab]').filter({ hasText: 'تقييم العميل' }).click(); await menu.locator('[data-fm^="moods:"]').filter({ hasText: 'متوسط' }).first().click(); await menu.locator('[data-fm-apply]').click(); await expect(m.locator('[data-af-chip]')).toHaveCount(1);
  await row(m, 'أوردر قديم').click(); await m.locator('[data-cpk-ok]').click(); await expect(P.locator('[data-picked-count]')).toHaveText('عميل واحد مختار'); await expect(P.locator('[data-pick-edit]')).toBeFocused();
});

// Safwat 23 Dec («في الفلتر … عايز يظهر عدد العملاء جنب كل اختيار» — 2026-12-02-customers-element.md decision 17)
test('«فلتر» tells how many customers each choice gives: the number is what «اعرض» says when it is the only one picked in its tab; the other tabs, the search and the list itself narrow it', async ({ page }) => {
  shop(); cust('هدير عميل').mood = 'سعيد'; seg('اتنين', ['هدير عميل', 'يوسف حامد']); const P = await signIn(page, ADMIN, 'segments'); await P.locator('[data-seg-new]').click(); let m = modal(page);
  const menu = page.locator('[data-fm-menu="cust-camp"]'); const say = menu.locator('[data-fm-apply]'); const open = async () => { await m.locator('[data-fm-btn="cust-camp"]').click(); await expect(menu).toBeVisible(); };
  const tab = (k) => menu.locator('[data-fm-tab="' + k + '"]').click(); const nums = async (k) => Object.fromEntries((await menu.locator('[data-fm^="' + k + ':"]').evaluateAll((l) => l.map((b) => [b.getAttribute('data-fm').split(':')[1], b.querySelector('[data-fm-c]').textContent]))).filter(([, n]) => n !== '0'));
  await open(); expect(await nums('stages')).toEqual({ 'استفسار': '1', 'عميل': '4' }); await expect(say).toHaveText('اعرض 5 عميل');
  for (const k of ['chans', 'moods', 'stages', 'stars', 'team', 'pay', 'confirm']) { await tab(k);
    for (const o of await menu.locator('[data-fm^="' + k + ':"]').all()) { const n = await o.locator('[data-fm-c]').innerText(); await o.click(); await expect(say, k).toHaveText('اعرض ' + n + ' عميل'); await o.click(); } }
  // another tab's pick narrows the numbers at once, its own tab keeps its own; «مسح» brings them back
  const chans = await nums('chans'); expect(chans).toEqual({ facebook: '1', whatsapp: '1', site: '4' }); await tab('moods'); await menu.locator('[data-fm="moods:سعيد"]').click(); expect(await nums('moods')).toEqual({ 'سعيد': '1', 'متوسط': '4' }); expect(await nums('chans')).toEqual({ facebook: '1', site: '1' }); expect(await nums('stages')).toEqual({ 'عميل': '1' });
  await menu.locator('[data-fm-clear]').click(); expect(await nums('chans')).toEqual(chans);
  // the search inside a tab reads the names, never the numbers beside them
  await tab('chans'); await menu.locator('[data-fm-q="chans"]').fill('0'); await expect(menu.locator('[data-fm-key="chans"] .fm-none')).toBeVisible(); await menu.locator('[data-fm-q="chans"]').fill('واتس'); await expect(menu.locator('[data-fm^="chans:"]:visible .mp-l')).toHaveText(['واتساب']);
  await page.keyboard.press('Escape'); await expect(menu).toHaveCount(0);
  // the popup's own search, «كلّمونا على واتساب», and a campaign's customers: the numbers are of who is on the list
  await m.locator('#cpk-q').fill('يوسف'); await expect(m.locator('[data-cpk-row]')).toHaveCount(1); await open(); expect(await nums('stages')).toEqual({ 'استفسار': '1' }); await page.keyboard.press('Escape'); await m.locator('#cpk-q').fill(''); await expect(m.locator('[data-cpk-row]')).toHaveCount(5);
  await m.locator('[data-cpk-wrote]').click(); await expect(m.locator('[data-cpk-row]')).toHaveCount(1); await open(); expect(await nums('stages')).toEqual({ 'عميل': '1' }); await page.keyboard.press('Escape'); await m.getByRole('button', { name: 'إلغاء' }).click();
  await page.evaluate(() => { location.hash = '#cs-campaigns'; }); await start(page, P, 'x', 'اتنين'); await P.locator('[data-exclude-open]').click(); m = modal(page); await expect(m.locator('[data-cpk-row]')).toHaveCount(2); await open(); expect(await nums('stages')).toEqual({ 'استفسار': '1', 'عميل': '1' }); await expect(say).toHaveText('اعرض 2 عميل');
});

for (const [w, hh] of [[390, 844], [820, 1180]]) {
  test('on ' + w + 'px: the page, the wizard, the picker and the settings stay inside the screen, the buttons in sight', async ({ page }) => {
    await page.setViewportSize({ width: w, height: hh }); shop(); seg('عملاء المعرض', ['سلوى زيتوني', 'هدير عميل', 'أوردر قديم', 'يوسف حامد']); const P = await signIn(page);
    const fits = async (what) => { const o = await page.evaluate(() => ({ page: document.documentElement.scrollWidth - document.documentElement.clientWidth, body: document.body.scrollWidth - document.body.clientWidth, out: [...document.querySelectorAll('.modal :is(.input,.btn,.tg,.cpk-row,.csf-sec), .csw :is(.input,.btn,.csw-box,.csw-src,.opt-card), .csc-state :is(.btn,li), .csw-steps li')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.left < -1 || r.right > innerWidth + 1); }).length })); expect(o, what).toEqual({ page: 0, body: 0, out: 0 }); };
    await fits('the list'); const fab = page.locator('[data-m-fab]').filter({ hasText: 'حملة جديدة' }); if (await fab.count() && await fab.first().isVisible()) await fab.first().click(); else await P.locator('[data-camp-new]').first().click();
    await P.locator('#wz-name').fill('عرض العيد'); await P.locator('#wz-seg').click(); await page.getByRole('option', { name: /عملاء المعرض/ }).click(); await fits('the wizard');
    // the current step's name is inside its box, no line over it
    const step = await P.locator('.csw-steps li.cur').evaluate((li) => { const t = li.querySelector('span:last-child').getBoundingClientRect(); const b = li.getBoundingClientRect(); return t.left >= b.left - 0.5 && t.right <= b.right + 0.5; }); expect(step).toBe(true);
    await P.locator('[data-exclude-open]').click(); const m = modal(page); await expect(m.locator('[data-cpk-row]')).toHaveCount(4); await fits('the picker'); const box = await m.boundingBox(); expect(box.y).toBeGreaterThanOrEqual(0); expect(box.y + box.height).toBeLessThanOrEqual(hh); await expect(m.locator('[data-cpk-ok]')).toBeInViewport(); await m.getByRole('button', { name: 'إلغاء' }).click();
    await P.locator('[data-camp-who-not] [data-safe-open]').click(); await fits('the settings'); await expect(modal(page).locator('[data-safe-save]')).toBeInViewport();
  });
}
