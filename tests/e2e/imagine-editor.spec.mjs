import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';

// docs/superpowers/plans/2026-12-23-imagine.md decision 35: «تصميم جديد» in the panel (app/js/pages/imagine/library.js) — four steps with the
// design beside them: الأوضة · القطع · الصورة · النشر. A draft is saved by itself; a published design only when the member says so.
const ADMIN = 'admin.dev@ibtekr.local';
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'asserts on the mocked Supabase (its seed and the calls it recorded)');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page, {});
});
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });

async function open(page, hash) {
  await page.goto('/');
  await page.fill('#lg-id', ADMIN); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  await page.goto('/imagine-admin.html#' + hash);
  await expect(page.locator('#ed')).toBeVisible();
}
const saves = () => (mock.imagine.adminCalls || []).filter((c) => c[0] === 'imagine_look_save').map((c) => c[1].p);
const row = (id) => mock.imagine.looks.find((l) => l.id === id);
const BOHO = '0e0a0000-0000-4000-8000-000000000001', DRAFT = '0e0a0000-0000-4000-8000-000000000004';
const SOFA = 173671, TABLE = 170494, LAMP = 133025;
// a real picture (4:3), as a team member brings one
const picture = async (page) => Buffer.from(await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 800; c.height = 600; const g = c.getContext('2d'); g.fillStyle = '#d9c7a4'; g.fillRect(0, 0, 800, 600); g.fillStyle = '#7a5b3a'; g.fillRect(250, 330, 300, 140); return c.toDataURL('image/jpeg').split(',')[1]; }), 'base64');
const at = async (page, x, y) => { const b = await page.locator('#edScene').boundingBox(); return [b.x + b.width * x, b.y + b.height * y]; };
const over = (page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

test('a new design in its four steps: the room by its picture, the pieces, the picture with a dot on each, then published with its link', async ({ page }) => {
  await open(page, 'admin-new-room');
  await expect(page.locator('.ed-st button')).toHaveText([/الأوضة/, /القطع/, /الصورة/, /النشر/]);
  // 1: nothing is written until something is chosen
  expect(saves()).toHaveLength(0);
  await page.locator('[data-ed-room="living"]').click(); await expect(page.locator('[data-ed-room="living"]')).toHaveAttribute('aria-checked', 'true');
  await page.locator('[data-ed-style="boho"]').click(); await page.locator('[data-ed-color="warm"]').click(); await page.locator('[data-ed-light="macrame"]').click();
  await page.locator('#edFoot [data-ed-step="2"]').click();
  // 2: found by words; the strip under the page holds what is chosen, its total, and the first one is the main piece
  await expect(page.locator('.tray')).toContainText('القطع اللي هتختارها هتبان هنا');
  await page.fill('#pkQ', 'خيزران'); await expect(page.locator('#pkGrid [data-pk]')).toHaveCount(2); await page.locator(`[data-pk="${TABLE}"]`).click();
  await page.fill('#pkQ', ''); await page.locator(`[data-pk="${SOFA}"]`).click(); await expect(page.locator(`[data-pk="${SOFA}"]`)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.tray-s')).toContainText('٢٢٬٧٠٠'); await expect(page.locator('.tray-s')).toContainText('٢ من ١٠ قطع');
  await expect(page.locator('.tray [data-tr]').first()).toHaveAttribute('data-tr', String(TABLE));
  await page.locator(`.tray [data-tr="${SOFA}"]`).click(); await page.getByRole('button', { name: 'خليها الأساسية' }).click();
  await expect(page.locator('.tray [data-tr]').first()).toHaveAttribute('data-tr', String(SOFA));
  await page.locator('.tr-pop [data-tr-q="1"]').click(); await expect(page.locator('.tray-s')).toContainText('٤١٬٢٠٠'); await page.locator('.tr-pop [data-tr-q="-1"]').click(); // two sofas, then one again
  // 3: the team's own picture; from here the draft is on the server — by itself
  await page.locator('#edFoot [data-ed-step="3"]').click();
  await expect.poll(() => saves().length).toBeGreaterThan(0); expect(saves()[0]).toMatchObject({ id: null, status: 'draft', room: 'living', styles: ['boho'], colors: ['warm'], light: 'macrame', hero: SOFA });
  await expect(page).toHaveURL(/#admin-edit-[0-9a-f-]{36}$/);
  await page.locator('#upImg').setInputFiles({ name: 'room.jpg', mimeType: 'image/jpeg', buffer: await picture(page) });
  await expect(page.locator('#scImg')).toBeVisible(); await expect(page.locator('#scSay')).toContainText('كنبة بامبو عسلي'); // the first piece without a dot is asked for
  await page.mouse.click(...(await at(page, 0.5, 0.65))); await expect(page.locator('#scSay')).toContainText('طاولة قهوة خيزران'); await expect(page.locator('#scN')).toHaveText('١ من ٢');
  await page.mouse.click(...(await at(page, 0.3, 0.8))); await expect(page.locator('#scN')).toHaveText('٢ من ٢'); await expect(page.locator('#scSay')).toContainText('كل قطعة عليها نقطتها');
  // a dot carried to its place
  const dot = await page.locator(`#spot-${SOFA}`).boundingBox(); const to = await at(page, 0.6, 0.6);
  await page.mouse.move(dot.x + dot.width / 2, dot.y + dot.height / 2); await page.mouse.down(); await page.mouse.move(to[0], to[1], { steps: 6 }); await page.mouse.up();
  expect(Math.abs(parseFloat(await page.locator(`#spot-${SOFA}`).evaluate((e) => e.style.left)) - 60)).toBeLessThan(2);
  // 4: a name by itself, written over; the customer's own page beside it, on a phone and a computer
  await page.locator('#edFoot [data-ed-step="4"]').click();
  await expect(page.locator('#dtAr')).toHaveValue(/بوهيمي/); await expect(page.locator('#edAuto')).toContainText('اسم تلقائي');
  await page.fill('#dtAr', 'صالة العيلة'); await page.fill('#ddAr', 'كنبة بامبو وطاولة خيزران.');
  await expect(page.locator('#edOkT')).toHaveText('جاهز للنشر');
  await expect(page.frameLocator('#edFrame').getByText('صالة العيلة').first()).toBeVisible();
  await page.locator('[data-pv="desktop"]').click(); await expect(page.locator('#edPv')).toHaveClass(/big/); await page.locator('.hs-back').click(); await expect(page.locator('#edPv')).not.toHaveClass(/big/);
  await page.locator('[data-ed-pub]').click();
  await expect(page.locator('.sheet')).toContainText('التصميم بقى على الصفحة'); await expect(page.locator('.sheet code')).toContainText(/#look-[0-9a-f-]{36}$/);
  const L = mock.imagine.looks.find((l) => l.title === 'صالة العيلة'); expect(L).toMatchObject({ status: 'pub', room: 'living', hero: SOFA }); expect(L.items.map((x) => x.id)).toEqual([SOFA, TABLE]);
  expect(Math.abs(L.items[0].x - 60)).toBeLessThan(2); expect(Math.abs(L.items[1].y - 80)).toBeLessThan(2); expect(L.image_path).toMatch(/^looks\/[0-9a-f-]{36}-l\.(webp|jpg)$/);
  expect(mock.imagine.looks.filter((l) => l.title === 'صالة العيلة')).toHaveLength(1); // saved many times on the way — one design
  await page.locator('.sheet [data-close]', { hasText: 'خلصت' }).click(); await expect(page).toHaveURL(/#admin-library$/); await expect(page.locator('.lbc', { hasText: 'صالة العيلة' })).toContainText('منشور');
});

test('the pieces: by place, price, style and colour; «اقترحلي قطع» from the room\'s own rules and «تراجع»; the strip put in order by the mouse', async ({ page }) => {
  await open(page, 'admin-new-room');
  await page.locator('[data-ed-room="living"]').click(); await page.locator('#edSteps [data-ed-step="2"]').click();
  const tiles = page.locator('#pkGrid [data-pk]'); const all = await tiles.count(); expect(all).toBeGreaterThan(5);
  await page.locator('[data-pk-cat="241"]').click(); await expect(page.locator('#pkCats .pk-r')).toHaveCount(2); await page.locator('[data-pk-cat="4482"]').click(); // furniture, then its sofas
  expect((await tiles.evaluateAll((e) => e.map((x) => Number(x.dataset.pk)))).sort()).toEqual([173669, 173671]);
  await page.locator('[data-pk-cat="0"]').click(); await expect(tiles).toHaveCount(all);
  await page.locator('#pkF').click(); await page.fill('#pfMax', '5000'); await page.locator('.sheet [data-pf="style"][data-v="boho"]').click();
  const say = await page.locator('#pfGo').innerText(); await page.locator('#pfGo').click(); const n = await tiles.count(); expect(n).toBeLessThan(all); expect(say).toMatch(/اعرض/);
  await expect(page.locator('#pkOn .chip')).toHaveText([/لحد ٥٬٠٠٠/, /بوهيمي/]); await page.locator('[data-pf-clear]').click(); await expect(tiles).toHaveCount(all);
  await page.selectOption('#pkSort', 'high'); await expect(tiles.first()).toHaveAttribute('data-pk', '170390'); await page.selectOption('#pkSort', 'fit');
  // a whole room suggested, then taken back
  await page.locator('[data-pk-suggest]').click(); await expect.poll(() => page.locator('.tray [data-tr]').count()).toBeGreaterThan(2); await expect(page.locator('[data-pk-suggest]')).toHaveText('اقتراح تاني');
  await page.locator('[data-tr-undo]').click(); await expect(page.locator('.tray [data-tr]')).toHaveCount(0);
  // three pieces: the last carried to the front (right to left: the front is the right end)
  for (const id of [SOFA, TABLE, LAMP]) await page.locator(`[data-pk="${id}"]`).click();
  const a = await page.locator(`.tray [data-tr="${LAMP}"]`).boundingBox(), b = await page.locator(`.tray [data-tr="${SOFA}"]`).boundingBox();
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await page.mouse.down(); await page.mouse.move(b.x + b.width + 6, a.y + a.height / 2, { steps: 10 }); await page.mouse.up();
  await expect.poll(() => page.locator('.tray [data-tr]').evaluateAll((e) => e.map((x) => Number(x.dataset.tr)))).toEqual([LAMP, SOFA, TABLE]);
});

test('a published design: a change waits for its save, leaving asks, and someone else\'s save is never written over without a word', async ({ page }) => {
  await open(page, 'admin-edit-' + BOHO);
  await expect(page.locator('#edSteps [aria-current="step"]')).toContainText('النشر'); // complete: opens on its last step
  await page.fill('#dtAr', 'صالة بوهو جديدة'); await expect(page.locator('#edFoot')).toContainText('تغييرات العميل لسه مش شايفها'); expect(saves()).toHaveLength(0);
  await page.locator('.ptabs a', { hasText: 'التصميمات' }).click(); await expect(page.locator('.sheet.ask')).toContainText('العميل لسه شايف القديم');
  await page.locator('[data-lv="save"]').click(); await expect(page).toHaveURL(/#admin-library$/);
  expect(saves()[0]).toMatchObject({ id: BOHO, title: 'صالة بوهو جديدة', status: 'pub' }); expect(saves()[0].items.find((x) => x.id === SOFA)).toMatchObject({ x: 48, y: 62, qty: 1 });
  await expect(page.locator('.lbc', { hasText: 'صالة بوهو جديدة' })).toHaveCount(1);
  // saved by another member meanwhile: the two ways out
  await page.goto('/imagine-admin.html#admin-edit-' + BOHO); await expect(page.locator('#dtAr')).toHaveValue('صالة بوهو جديدة');
  Object.assign(row(BOHO), { title: 'اسم من حد تاني', updated_at: new Date(Date.now() + 60000).toISOString() });
  await page.fill('#dtAr', 'اسمي أنا'); await page.locator('#edFoot [data-ed-save]').click();
  await expect(page.locator('.sheet.ask')).toContainText('حد تاني حفظ التصميم ده من شوية'); expect(row(BOHO).title).toBe('اسم من حد تاني');
  await page.keyboard.press('Escape'); await expect(page.locator('.sheet.ask')).toHaveCount(0); await expect(page.locator('#dtAr')).toHaveValue('اسمي أنا'); expect(row(BOHO).title).toBe('اسم من حد تاني'); // closed: neither of the two
  await page.locator('#edFoot [data-ed-save]').click(); await expect(page.locator('.sheet.ask')).toBeVisible();
  await page.locator('[data-ask="1"]').click(); await expect.poll(() => row(BOHO).title).toBe('اسمي أنا');
});

test('the picture by the team\'s tool: its price on the button before it is pressed; made once, while the member goes on with the words', async ({ page }) => {
  await page.addInitScript(() => { window.IB_IMAGINE_WAIT_MS = 60; });
  const L = row(DRAFT); Object.assign(L, { image: null, image_path: null, title: 'مسودة', title_en: 'Draft', items: [{ id: SOFA, qty: 1, x: null, y: null }, { id: TABLE, qty: 1, x: null, y: null }] });
  mock.imagine.ai = { tool: 'higgsfield', model: null }; mock.imagine.gen = { pending: 12 };
  await open(page, 'admin-edit-' + DRAFT);
  await expect(page.locator('#edSteps [aria-current="step"]')).toContainText('الصورة'); // what is missing is what opens
  await expect(page.locator('#genGo')).toContainText('$0.17'); await expect(page.locator('#genGo')).toBeEnabled();
  await page.fill('#genNotes', 'ضوء الصبح'); await page.locator('#genGo').click(); await expect(page.locator('#genGo')).toContainText('بنولّد…');
  await page.locator('#edSteps [data-ed-step="4"]').click(); await page.locator('#dtAr').fill('صالة اتكتب اسمها والصورة بتتعمل'); // while the tool is still working
  await expect.poll(() => row(DRAFT).image_path, { timeout: 20000 }).toMatch(/^looks\/[0-9a-f-]{36}-l\.(webp|jpg)$/);
  await expect(page.locator('#dtAr')).toHaveValue('صالة اتكتب اسمها والصورة بتتعمل'); await expect.poll(() => row(DRAFT).title).toBe('صالة اتكتب اسمها والصورة بتتعمل');
  expect(mock.imagine.runs.size).toBe(1); expect((mock.imagine.genCalls || []).find((g) => g.action === 'imagine_room')).toMatchObject({ room: 'living', items: [SOFA, TABLE] });
  expect((mock.imagine.genCalls || []).find((g) => g.action === 'imagine_room').notes).toContain('ضوء الصبح');
  // the tool's heavy file is gone: two light copies stay, the small one in the library
  await expect.poll(() => [...mock.imagine.objects.keys()].filter((k) => !/-[ls]\.(webp|jpg)$/.test(k))).toEqual([]); // the save does not wait for its removal
  await page.locator('.ed-h a[href="#admin-library"]').click(); await expect(page.locator('.lbc', { hasText: 'صالة اتكتب' }).locator('.lbc-p img')).toHaveAttribute('src', /-s\.(webp|jpg)\?/);
});

test('a draft left in the middle is kept; a draft without a tool says where the tool is chosen', async ({ page }) => {
  const L = row(DRAFT); Object.assign(L, { image: null, image_path: null });
  await open(page, 'admin-edit-' + DRAFT);
  await expect(page.locator('.gen')).toHaveCount(2); await expect(page.locator('.gen').first()).toContainText('لسه مفيش أداة صور مختارة'); await expect(page.locator('.gen a[href="#admin-ai"]')).toBeVisible();
  await page.locator('#edSteps [data-ed-step="1"]').click(); await page.locator('[data-ed-style="modern"]').click();
  await page.locator('.ptabs a', { hasText: 'نظرة عامة' }).click(); await expect(page.locator('.page-h h1')).toHaveText('نظرة عامة'); // a draft: no question
  await expect.poll(() => row(DRAFT).styles).toEqual(['modern']);
});

for (const w of [390, 820]) test.describe(`${w}px under a finger`, () => {
  test.use({ viewport: { width: w, height: 844 }, hasTouch: true, isMobile: true });
  test(`the four steps on ${w}px: nothing wider than the screen, the strip at hand, and every press 44px`, async ({ page }) => {
    await open(page, 'admin-new-room'); expect(await over(page)).toBeLessThanOrEqual(1);
    await page.locator('[data-ed-room="living"]').tap(); await page.locator('#edFoot [data-ed-step="2"]').tap(); expect(await over(page)).toBeLessThanOrEqual(1);
    for (const id of [SOFA, TABLE]) await page.locator(`[data-pk="${id}"]`).tap();
    const foot = await page.locator('#edFoot').boundingBox(); expect(foot.y + foot.height).toBeLessThanOrEqual(845); expect(foot.x).toBeGreaterThanOrEqual(-1); expect(foot.width).toBeLessThanOrEqual(w + 1);
    await page.locator(`.tray [data-tr="${TABLE}"]`).tap(); for (const sel of ['.tr-pop [data-tr-close]', '.tr-pop [data-tr-rm]', '#edFoot [data-ed-step="3"]']) { const b = await page.locator(sel).boundingBox(); expect(b.height, sel).toBeGreaterThanOrEqual(43.5); }
    await page.locator('#edFoot [data-ed-step="3"]').tap(); await page.locator('#upImg').setInputFiles({ name: 'room.jpg', mimeType: 'image/jpeg', buffer: await picture(page) }); await expect(page.locator('#scImg')).toBeVisible(); expect(await over(page)).toBeLessThanOrEqual(1);
    const p = await at(page, 0.5, 0.6); await page.touchscreen.tap(p[0], p[1]); await expect(page.locator('#scN')).toHaveText('١ من ٢');
    await page.locator('#edFoot [data-ed-step="4"]').tap(); await expect(page.locator('#edFrame')).toBeVisible(); expect(await over(page)).toBeLessThanOrEqual(1);
  });
});
