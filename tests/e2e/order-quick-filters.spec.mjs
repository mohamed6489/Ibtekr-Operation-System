import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';
// The orders' quick filters (Safwat 2 Dec — «اقدر اضيف فلتر سريع و اعدل اللي موجودين او امسحهم … هنبني كل الفلاتر السريعة بنفس الشروط
// الموجودة في الفلتر … لو من الادارة اقدر اضيفه ليا لوحدي او لدور معين او كل الاعضاء» — docs/superpowers/plans/2026-12-02-order-quick-filters.md):
// his four for every member, «+ فلتر سريع» beside the builder's two buttons once there is a condition, a filter's popup (its name, who
// sees it, its conditions, delete), and no «فلاتري المحفوظة». Mock only: the mock's three orders — 181668 (two makers, غير مؤكد), 180686
// (one maker, مؤكد بدون عربون five days ago), 180656 (one maker, معلّق / في انتظار الرد) — and the rows it recorded (settings «quick»,
// user_prefs «orders.filters»).
const ADMIN = 'admin.dev@ibtekr.local'; const OPS = 'ops.dev@ibtekr.local'; const OPS_ID = '00000000-0000-4000-8000-000000000002';
const FOUR = ['أوردرات فردية متأخرة', 'أوردرات جماعية متأخرة', 'أوردرات فردية', 'أوردرات غير مؤكدة'];
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'asserts on the mocked Supabase (its seed and the writes it recorded)');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page);
});
test.afterEach(() => {
  if (LIVE) return;
  expect(pageErrors).toEqual([]);
  expect(mock.unhandled).toEqual([]);
});

async function openOrders(page, email = ADMIN) {
  await page.goto('/');
  await page.fill('#lg-id', email); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  await page.evaluate(() => { location.hash = 'orders'; });
  await expect(cards(page)).toHaveCount(3);
}
const cards = (page) => page.locator('#orders #list .card');
const ids = (page) => cards(page).evaluateAll((L) => L.map((e) => e.dataset.o).sort());
const toast = (page) => page.locator('#orders #toast');
const pop = (page) => page.locator('#orders #fbpop'); const fbtn = (page) => page.locator('#orders #fbtn');
const dlg = (page) => page.locator('#orders #cdlg[data-qf-dialog]');
const chips = (page) => pop(page).locator('[data-qf-row] .qc');
const open = async (page) => { if (!(await pop(page).count())) await fbtn(page).click(); await expect(pop(page)).toBeVisible(); };
// one press on a quick filter: the popup closes and the list follows
const quick = async (page, name) => { await open(page); await pop(page).locator('[data-qf-row] .qb', { hasText: new RegExp('^' + name + '$') }).click(); await expect(pop(page)).toHaveCount(0); };
const prefs = () => (mock.prefs.find((r) => r.key === 'orders.filters') || {}).data;
const shared = () => ((mock.settings.find((x) => x.section === 'quick') || {}).data || {}).orderFilters;
const fb1 = (f, v) => ({ op: 'and', items: [{ f, op: 'eq', v }] });

test('his four for every member, built from the filter\'s own conditions — a press applies, another adds, the same again takes it off; the nine fixed ones and «فلاتري المحفوظة» are gone', async ({ page }) => {
  await openOrders(page, OPS);
  await open(page);
  await expect(chips(page)).toHaveText(FOUR);
  await expect(pop(page).locator('[data-qfe]')).toHaveCount(0); // the shared ones are the admin's to change
  await expect(pop(page).locator('[data-sv-row], [data-svnew]')).toHaveCount(0); await expect(pop(page)).not.toContainText('فلاتري المحفوظة');
  await expect(pop(page).locator('[data-qfnew]')).toHaveCount(0); // no condition yet
  for (const gone of ['ديبوزيت غير مدفوع', 'أوردرات 1-9 أيام', 'مبتكر واحد', 'لسه ماتأكدتش']) await expect(pop(page)).not.toContainText(gone);
  await pop(page).locator('[data-fbcancel]').click();
  // «أوردرات غير مؤكدة» = حالة التأكيد «غير مؤكد» و (فردي أو جماعي)
  await quick(page, 'أوردرات غير مؤكدة');
  await expect(toast(page)).toHaveText('اتطبق «أوردرات غير مؤكدة»'); await expect(fbtn(page)).toContainText('فلتر (3)');
  expect(await ids(page)).toEqual(['181668']);
  await open(page);
  await expect(pop(page).locator('[data-qf="d-unconfirmed"]')).toHaveAttribute('aria-pressed', 'true');
  expect(await pop(page).locator('select.fld').evaluateAll((L) => L.map((e) => e.value))).toEqual(['cf', 'mk', 'mk']); // the builder shows what it is made of
  expect(await pop(page).locator('select.val').evaluateAll((L) => L.map((e) => e.value))).toEqual(['غير مؤكد', 'فردي (مبتكر واحد)', 'جماعي (أكتر من مبتكر)']);
  await pop(page).locator('[data-fbcancel]').click();
  // «أوردرات فردية» = مبتكر واحد ومؤكدة — on top of the first one nothing is both
  await quick(page, 'أوردرات فردية'); await expect(fbtn(page)).toContainText('فلتر (6)'); await expect(cards(page)).toHaveCount(0);
  await quick(page, 'أوردرات غير مؤكدة'); await expect(toast(page)).toHaveText('اتشال «أوردرات غير مؤكدة»');
  expect(await ids(page)).toEqual(['180686']);
  await quick(page, 'أوردرات فردية'); await expect(cards(page)).toHaveCount(3);
  // the late ones: one maker and «قابل للتأخير» (confirmed five days ago, seven to make) — and no order of several makers is late
  await quick(page, 'أوردرات فردية متأخرة'); expect(await ids(page)).toEqual(['180686']);
  await quick(page, 'أوردرات فردية متأخرة');
  await quick(page, 'أوردرات جماعية متأخرة'); await expect(cards(page)).toHaveCount(0);
  await quick(page, 'أوردرات جماعية متأخرة'); await expect(cards(page)).toHaveCount(3);
});

test('«+ فلتر سريع» shows once there is a condition: a member names it and it is his alone; its pen opens the popup that renames it, changes its conditions and deletes it', async ({ page }) => {
  await openOrders(page, OPS);
  await open(page);
  await pop(page).locator('[data-fbadd="r"]').click();
  await pop(page).locator('select.val').last().selectOption('معلّق');
  const add = pop(page).locator('.acts [data-qfnew]'); await expect(add).toHaveText('+ فلتر سريع'); // the third button, beside the two
  expect(await pop(page).locator('.acts .lnk').evaluateAll((L) => L.map((e) => e.textContent))).toEqual(['+ إضافة شرط', '+ إضافة مجموعة شروط', '+ فلتر سريع', 'مسح كل الشروط']);
  await add.click();
  await expect(dlg(page)).toBeVisible(); await expect(pop(page)).toHaveCount(0);
  await expect(dlg(page).locator('#cdt')).toHaveText('فلتر سريع جديد'); await expect(dlg(page).locator('#qfname')).toBeFocused();
  await expect(dlg(page).locator('#qfscope')).toHaveCount(0); // not the admin: his own
  await expect(dlg(page).locator('[data-qe-builder] select.fld')).toHaveValue('st'); await expect(dlg(page).locator('[data-qe-builder] select.val')).toHaveValue('معلّق');
  await dlg(page).locator('[data-qesave]').click();
  await expect(dlg(page).locator('[data-qe-msg]')).toHaveText('اكتب اسم للفلتر السريع الأول.');
  await dlg(page).locator('#qfname').fill('معلّقة'); await dlg(page).locator('#qfname').press('Enter');
  await expect(dlg(page)).toHaveCount(0); await expect(toast(page)).toHaveText('اتضاف الفلتر السريع «معلّقة»');
  // the filter popup is back, the new chip on, the builder holding it
  await expect(pop(page)).toBeVisible(); await expect(chips(page)).toHaveText(FOUR.concat(['معلّقة']));
  await expect(chips(page).last().locator('.qb')).toHaveAttribute('aria-pressed', 'true'); await expect(pop(page).locator('[data-qfe]')).toHaveCount(1);
  await expect.poll(() => (prefs() || []).map((x) => [x.name, JSON.stringify(x.fb)])).toEqual([['معلّقة', JSON.stringify(fb1('st', 'معلّق'))]]);
  expect(shared()).toBeUndefined(); // nothing of the team's was written
  await pop(page).locator('[data-fbapply]').click(); expect(await ids(page)).toEqual(['180656']);
  // its popup: the name and its conditions
  await open(page); await pop(page).locator('[data-qfe]').click();
  await expect(dlg(page).locator('#cdt')).toHaveText('تعديل الفلتر السريع'); await expect(dlg(page).locator('#qfname')).toHaveValue('معلّقة');
  await dlg(page).locator('#qfname').fill('معلّقة أو غير مؤكدة');
  await dlg(page).locator('[data-qe-builder] [data-fbadd="r"]').click();
  await dlg(page).locator('[data-qe-builder] select.fld').last().selectOption('cf'); await dlg(page).locator('[data-qe-builder] select.val').last().selectOption('غير مؤكد');
  await dlg(page).locator('[data-qe-builder] select.conj').selectOption('or');
  await dlg(page).locator('[data-qesave]').click();
  await expect(dlg(page)).toHaveCount(0); await expect(toast(page)).toHaveText('اتحفظ تعديل «معلّقة أو غير مؤكدة»');
  await expect.poll(() => (prefs() || []).map((x) => [x.name, x.fb.op, x.fb.items.length])).toEqual([['معلّقة أو غير مؤكدة', 'or', 2]]);
  await expect.poll(() => ids(page)).toEqual(['180656', '181668']); // the filter in use follows what was saved
  // … and delete, after one more «are you sure»
  await open(page); await pop(page).locator('[data-qfe]').click();
  await dlg(page).locator('[data-qedel]').click();
  await expect(dlg(page).locator('.qask')).toHaveText('تحذف «معلّقة أو غير مؤكدة»؟');
  await dlg(page).locator('[data-qedel-no]').click(); await expect(dlg(page).locator('[data-qesave]')).toBeVisible();
  await dlg(page).locator('[data-qedel]').click(); await dlg(page).locator('[data-qedel-ok]').click();
  await expect(dlg(page)).toHaveCount(0); await expect(toast(page)).toHaveText('اتحذف الفلتر السريع «معلّقة أو غير مؤكدة»');
  await expect(chips(page)).toHaveText(FOUR); await expect.poll(() => prefs()).toEqual([]);
  await expect(cards(page)).toHaveCount(3); // its conditions left the filter in use
});

test('the admin picks who sees it — himself, a role, everyone; his first change writes the whole shared list, and a default he renames or deletes stays so', async ({ page }) => {
  await openOrders(page, ADMIN);
  await open(page);
  await expect(chips(page)).toHaveText(FOUR); await expect(pop(page).locator('[data-qfe]')).toHaveCount(4);
  await pop(page).locator('[data-fbadd="r"]').click(); await pop(page).locator('select.val').last().selectOption('جاري التنفيذ');
  await pop(page).locator('[data-qfnew]').click();
  await expect(dlg(page).locator('#qfscope option')).toHaveText(['ليا لوحدي', 'دور معين', 'كل الأعضاء']); await expect(dlg(page).locator('#qfscope')).toHaveValue('me');
  await expect(dlg(page).locator('#qfrole')).toHaveCount(0);
  await dlg(page).locator('#qfname').fill('شغّالة للعمليات'); await dlg(page).locator('#qfscope').selectOption('role');
  await expect(dlg(page).locator('#qfrole')).toBeVisible(); await expect(dlg(page).locator('#qfname')).toHaveValue('شغّالة للعمليات'); // what was typed stays
  await dlg(page).locator('[data-qesave]').click(); await expect(dlg(page).locator('[data-qe-msg]')).toHaveText('اختار الدور اللي هيظهرله الفلتر.');
  await dlg(page).locator('#qfrole').selectOption('ops'); await dlg(page).locator('[data-qesave]').click();
  await expect(dlg(page)).toHaveCount(0); await expect(toast(page)).toHaveText('اتضاف الفلتر السريع «شغّالة للعمليات»');
  await expect.poll(() => (shared() || []).map((x) => [x.name, x.scope, x.role || ''])).toEqual(FOUR.map((n) => [n, 'all', '']).concat([['شغّالة للعمليات', 'role', 'ops']]));
  expect(prefs()).toBeUndefined();
  await expect(chips(page)).toHaveText(FOUR.concat(['شغّالة للعمليات']));
  await expect(chips(page).last().locator('.qb')).toHaveAttribute('title', /^لدور «/);
  // a name that is there already
  await pop(page).locator('[data-qfnew]').click(); await dlg(page).locator('#qfname').fill('أوردرات غير مؤكدة'); await dlg(page).locator('#qfscope').selectOption('all'); await dlg(page).locator('[data-qesave]').click();
  await expect(dlg(page).locator('[data-qe-msg]')).toHaveText('فيه فلتر سريع بالاسم ده — اختار اسم تاني.');
  await dlg(page).locator('[data-cc]').last().click(); await expect(dlg(page)).toHaveCount(0); await expect(pop(page)).toBeVisible();
  // a default renamed
  await pop(page).locator('[data-qfe="d-single"]').click();
  await expect(dlg(page).locator('#qfscope')).toHaveValue('all');
  await dlg(page).locator('#qfname').fill('الفردية المؤكدة'); await dlg(page).locator('[data-qesave]').click();
  await expect(dlg(page)).toHaveCount(0);
  await expect.poll(() => (shared() || []).find((x) => x.id === 'd-single').name).toBe('الفردية المؤكدة');
  // … and one deleted — for everyone
  await pop(page).locator('[data-qfe="d-multi-late"]').click(); await dlg(page).locator('[data-qedel]').click();
  await expect(dlg(page).locator('.qask')).toHaveText('تحذف «أوردرات جماعية متأخرة»؟ هيتشال من عند كل الأعضاء.');
  await dlg(page).locator('[data-qedel-ok]').click(); await expect(dlg(page)).toHaveCount(0);
  await expect.poll(() => (shared() || []).map((x) => x.name)).toEqual(['أوردرات فردية متأخرة', 'الفردية المؤكدة', 'أوردرات غير مؤكدة', 'شغّالة للعمليات']);
  await expect(chips(page)).toHaveText(['أوردرات فردية متأخرة', 'الفردية المؤكدة', 'أوردرات غير مؤكدة', 'شغّالة للعمليات']);
  // Escape closes the popup and the filter's own comes back
  await pop(page).locator('[data-qfe="d-single"]').click(); await expect(dlg(page)).toBeVisible();
  await page.keyboard.press('Escape'); await expect(dlg(page)).toHaveCount(0); await expect(pop(page)).toBeVisible();
});

test('who sees what: a role\'s filter to its members only; a filter «فلاتري المحفوظة» held is the member\'s own quick filter; an open popup\'s chips follow the admin\'s change', async ({ page }) => {
  mock.settings.push({ section: 'quick', data: { orderFilters: [{ id: 's-all', name: 'للكل', scope: 'all', fb: fb1('cf', 'غير مؤكد') },
    { id: 's-ops', name: 'للعمليات', scope: 'role', role: 'ops', fb: fb1('st', 'معلّق') }, { id: 's-acc', name: 'للحسابات', scope: 'role', role: 'accounts', fb: fb1('st', 'مكتمل') }] } });
  mock.prefs.push({ user_id: OPS_ID, key: 'orders.filters', data: [{ name: 'شغّالة (محفوظ قديم)', fb: { op: 'and', items: [{ f: 'live', op: 'eq', v: 'أيوه', q: 'one' }] } }] });
  await openOrders(page, OPS);
  await open(page);
  await expect(chips(page)).toHaveText(['للكل', 'للعمليات', 'شغّالة (محفوظ قديم)']); // not the accounts' one, and none of the four (the admin's list is his own now)
  await expect(pop(page).locator('[data-qfe]')).toHaveCount(1); await expect(chips(page).last().locator('[data-qfe]')).toHaveCount(1);
  await quick(page, 'للعمليات'); expect(await ids(page)).toEqual(['180656']);
  await quick(page, 'للعمليات');
  // the saved one works on its inner field, and the builder shows that field for it (the meeting of 23 Nov [#1])
  await quick(page, 'شغّالة \\(محفوظ قديم\\)'); await expect(fbtn(page)).toContainText('فلتر (1)');
  await open(page); await expect(pop(page).locator('select.fld option[value="live"]')).toHaveCount(1);
  // the admin adds one for everyone while this popup is open: the chips follow, nothing else moves
  mock.settings.find((x) => x.section === 'quick').data.orderFilters.push({ id: 's-new', name: 'جديد من الإدارة', scope: 'all', fb: fb1('st', 'جاهز للشحن') });
  await page.evaluate(() => window.IBSettings.loadPublic());
  await expect(chips(page)).toHaveText(['للكل', 'للعمليات', 'جديد من الإدارة', 'شغّالة (محفوظ قديم)']);
  await expect(pop(page)).toBeVisible(); await expect(pop(page).locator('select.fld')).toHaveCount(1);
});

for (const [w, h] of [[390, 844], [820, 1180]]) {
  test('at ' + w + 'px: the third button is a full target and the quick filter\'s popup fits the screen — its conditions wrap inside it', async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await openOrders(page, ADMIN);
    await open(page);
    await pop(page).locator('[data-qf-row] .qb').first().click(); await expect(pop(page)).toHaveCount(0);
    await open(page);
    const add = pop(page).locator('[data-qfnew]'); await add.scrollIntoViewIfNeeded(); await expect(add).toBeVisible();
    // a box's height is a difference of two float32 edges: a 40px button at a fractional offset reads 39.99998 (CI, 5 Dec) — the
    // rule stays «40 or more», measured to a hundredth of a pixel
    const tall = async (el) => Math.round((await el.boundingBox()).height * 100) / 100;
    expect(await tall(add)).toBeGreaterThanOrEqual(w < 768 ? 44 : 20);
    for (const b of await pop(page).locator('[data-qf-row] .qc button').all()) expect(await tall(b)).toBeGreaterThanOrEqual(w < 768 ? 40 : 30);
    await pop(page).locator('[data-qfe]').first().click();
    await expect(dlg(page)).toBeVisible();
    const box = await dlg(page).boundingBox(); expect(box.x).toBeGreaterThanOrEqual(0); expect(box.x + box.width).toBeLessThanOrEqual(w + 0.5); expect(box.y + box.height).toBeLessThanOrEqual(h + 0.5);
    expect(await dlg(page).locator('.cb').evaluate((e) => e.scrollWidth <= e.clientWidth + 1)).toBe(true); // nothing runs out sideways
    for (const s of await dlg(page).locator('[data-qe-builder] select').all()) { const r = await s.boundingBox(); expect(r.x).toBeGreaterThanOrEqual(box.x); expect(r.x + r.width).toBeLessThanOrEqual(box.x + box.width + 0.5); }
    await expect(dlg(page).locator('[data-qesave]')).toBeVisible(); await expect(dlg(page).locator('[data-qedel]')).toBeVisible();
  });
}
