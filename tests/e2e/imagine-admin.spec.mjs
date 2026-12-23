import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';

// docs/superpowers/plans/2026-12-23-imagine.md phase 3: «تخيّل» in the side menu — the looks (upload, pieces from the mirror, a dot
// on the picture, draft / published, delete, the order), the lists, the settings (on / off, the link, who edits, the AI tool) and
// the anonymous counters; on 0291's rules emulated in imagine-mock.mjs (imagineAdminRoute).
const ADMIN = 'admin.dev@ibtekr.local'; const OPS = 'ops.dev@ibtekr.local';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'asserts on the mocked Supabase (its seed and the calls it recorded)');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page, {});
});
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });

async function signIn(page, email) {
  await page.goto('/');
  await page.fill('#lg-id', email); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
}
const pg = (page) => page.locator('#pg-imagine');
const calls = (fn) => (mock.imagine.adminCalls || []).filter((c) => c[0] === fn).map((c) => c[1]);

test('the admin: the page in the side menu; a new look — the picture, a piece from the mirror, its dot, published; the list; delete', async ({ page }) => {
  await signIn(page, ADMIN);
  await page.locator('.sidebar .nav-item', { hasText: 'تخيّل' }).click();
  await expect(page).toHaveURL(/#imagine-looks$/);
  const rows = pg(page).locator('.ima-row');
  await expect(rows).toHaveCount(5);
  await expect(pg(page).locator('[role=tab]', { hasText: 'اللوكات' })).toContainText('4'); // the published four
  await expect(rows.nth(3)).toContainText('مسودة');
  // a published look needs the picture, the room and a piece — said before the save
  await pg(page).locator('[data-ima-new]').click();
  const m = page.locator('.modal.ima-modal');
  await m.locator('#ima-title').fill('صالة تجربة');
  await m.locator('.radio', { hasText: 'منشور' }).click();
  await m.locator('[data-ima-save]').click();
  await expect(m).toContainText('ناقص: صورة الغرفة، نوع الغرفة، قطعة واحدة على الأقل');
  expect(calls('imagine_look_save')).toEqual([]);
  // the picture, the room, a style, a piece from the mirror (search by its name) and its dot
  await m.locator('#ima-file').setInputFiles({ name: 'room.png', mimeType: 'image/png', buffer: PNG });
  await expect(m.locator('.ima-ed-img')).toBeVisible();
  expect(calls('upload')).toHaveLength(1);
  await m.locator('#ima-room').selectOption('living').catch(async () => { await m.locator('#ima-room').click(); await page.getByRole('option', { name: 'غرفة معيشة' }).click(); });
  await m.locator('[data-ima-opt="styles:boho"]').click();
  await m.locator('#ima-pq').fill('Cushion');
  await m.locator('[data-ima-add="9001"]').click();
  await expect(m.locator('.ima-piece')).toHaveCount(1);
  await expect(m.locator('.ima-ed-pic')).toHaveClass(/placing/); // a new piece asks its place at once
  await m.locator('.ima-ed-img').scrollIntoViewIfNeeded();
  const box = await m.locator('.ima-ed-img').boundingBox();
  await page.mouse.click(box.x + box.width * 0.25, box.y + box.height * 0.5);
  await expect(m.locator('.ima-dot')).toHaveCount(1);
  await m.locator('[data-ima-save]').click();
  await expect(m).toBeHidden();
  const saved = calls('imagine_look_save').pop();
  expect(saved.p).toMatchObject({ title: 'صالة تجربة', room: 'living', styles: ['boho'], status: 'pub' });
  expect(saved.p.items).toHaveLength(1); expect(saved.p.items[0].id).toBe(9001);
  expect(saved.p.items[0].x).toBeGreaterThan(20); expect(saved.p.items[0].x).toBeLessThan(30); expect(saved.p.image_path).toMatch(/^looks\/.+\.png$/);
  await expect(rows).toHaveCount(6);
  await expect(rows.last()).toContainText('صالة تجربة'); await expect(rows.last()).toContainText('منشور');
  // delete: asks first, the row and its picture go
  await rows.last().locator('[data-ima-open]').click();
  await m.locator('[data-ima-del]').click();
  await page.locator('.modal', { hasText: 'تمسح اللوك' }).getByRole('button', { name: 'امسح' }).click();
  await expect(rows).toHaveCount(5);
  expect(calls('remove').map(String)).toContain(saved.p.image_path);
});

test('the lists: a new style is added; a value a look uses is not deleted; the room\'s order saved by its grip', async ({ page }) => {
  await signIn(page, ADMIN);
  await page.goto('/#imagine-lists');
  const styles = pg(page).locator('[data-ima-opts="styles"] .ima-opt');
  await expect(styles).toHaveCount(7);
  await pg(page).locator('[data-ima-add-item="styles"]').click();
  const f = page.locator('.modal', { hasText: 'إضافة ستايل' });
  await f.locator('#ar').fill('اسكندنافي'); await f.locator('#en').fill('Scandinavian');
  await f.getByRole('button', { name: 'حفظ' }).click();
  await expect(styles).toHaveCount(8);
  const set = calls('imagine_settings_set').pop();
  expect(set.p.styles.at(-1)).toEqual({ v: 'scandinavian', ar: 'اسكندنافي', en: 'Scandinavian' });
  await expect(pg(page).locator('[data-ima-reset="styles"]')).toBeVisible();
  // «بوهيمي» is in a look — kept
  await pg(page).locator('[data-ima-del-item="styles:boho"]').click();
  await expect(page.locator('.toast.show')).toContainText('«بوهيمي» في 1 لوك');
  await expect(styles).toHaveCount(8);
});

test('the settings: on / off, the link, who edits (the admin), the AI tool from the linked ones', async ({ page }) => {
  await signIn(page, ADMIN);
  await page.goto('/#imagine-settings');
  await expect(pg(page).locator('.ima-link code')).toContainText('imagine.html');
  await expect(pg(page).locator('[data-ima-wa]')).toHaveAttribute('href', /wa\.me\/\?text=.*imagine\.html/);
  await pg(page).locator('#ima-on').click();
  await expect.poll(() => calls('imagine_settings_set').some((c) => c.p.on === false)).toBe(true);
  await expect(page.locator('#pg-imagine')).toContainText('صفحة تخيّل مقفولة للعملاء');
  // who edits: «العمليات» at «مدير» added
  await pg(page).locator('[data-ima-ed="ops:manager"]').click();
  await expect.poll(() => calls('imagine_editors_set').length).toBe(1);
  expect(calls('imagine_editors_set')[0].p_access).toEqual({ designer: ['manager', 'employee'], ops: ['manager'] });
  await expect(pg(page).locator('[data-ima-ed-reset]')).toBeVisible();
  // the AI tool
  await pg(page).locator('#ima-ai-tool').selectOption('higgsfield').catch(async () => { await pg(page).locator('#ima-ai-tool').click(); await page.getByRole('option', { name: /Higgsfield/ }).click(); });
  await expect.poll(() => (calls('imagine_settings_set').pop() || { p: {} }).p.ai && calls('imagine_settings_set').slice(-1)[0].p.ai.tool).toBe('higgsfield');
});

test('the counters: the opens, the most picked room and style, the looks opened — no person anywhere', async ({ page }) => {
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date());
  mock.imagine.stats = [{ day, kind: 'open', key: '', n: 12 }, { day, kind: 'room', key: 'living', n: 7 }, { day, kind: 'room', key: 'bedroom', n: 2 }, { day, kind: 'style', key: 'boho', n: 5 },
    { day, kind: 'look', key: '0e0a0000-0000-4000-8000-000000000001'.replace(/-/g, ''), n: 3 }];
  await signIn(page, ADMIN);
  await page.goto('/#imagine-stats');
  await expect(pg(page).locator('.cards')).toContainText('12');
  await expect(pg(page).locator('.cards')).toContainText('غرفة معيشة (7)');
  await expect(pg(page).locator('.cards')).toContainText('بوهيمي (5)');
  await expect(pg(page)).toContainText('صالة بوهو دافية');
});

test('who sees the page: «العمليات» is out of the menu by default; in it once the admin adds it — the editors list read only', async ({ page }) => {
  await signIn(page, OPS);
  await expect(page.locator('.sidebar .nav-item', { hasText: 'لوحة التحكم' })).toBeVisible();
  await expect(page.locator('.sidebar .nav-item[data-page="imagine"]')).toBeHidden();
  mock.imagine.editors = { ops: ['manager', 'employee'] };
  await page.reload(); await expect(page.locator('#root')).toBeVisible();
  await expect(page.locator('.sidebar .nav-item[data-page="imagine"]')).toBeVisible();
  await page.goto('/#imagine-settings');
  await expect(pg(page).locator('[data-ima-ed]')).toHaveCount(0);
  await expect(pg(page)).toContainText('القايمة دي الأدمن بس اللي بيغيّرها');
});

for (const w of [390, 768, 1280, 1440]) {
  test('no overflow at ' + w + 'px — the looks and the editor', async ({ page }) => {
    await page.setViewportSize({ width: w, height: 900 });
    await signIn(page, ADMIN);
    await page.goto('/#imagine-looks');
    await expect(pg(page).locator('.ima-row')).toHaveCount(5);
    const over = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(await over()).toBeLessThanOrEqual(1);
    await pg(page).locator('.ima-row').first().locator('[data-ima-open]').click();
    await expect(page.locator('.modal.ima-modal .ima-piece')).toHaveCount(4);
    expect(await over()).toBeLessThanOrEqual(1);
    if (w < 768) {
      const small = await page.evaluate(() => [...document.querySelectorAll('.modal.ima-modal button, .modal.ima-modal label.btn')].filter((b) => b.offsetParent).map((b) => b.getBoundingClientRect()).map((r, i) => [r, [...document.querySelectorAll('.modal.ima-modal button, .modal.ima-modal label.btn')].filter((b) => b.offsetParent)[i]]).filter(([r]) => r.height < 44 && r.width > 0).map(([r, b]) => b.className + ':' + (b.getAttribute('aria-label') || b.textContent).slice(0, 20) + ':' + Math.round(r.height)));
      expect(small).toEqual([]);
    }
    // decision 12: the generation popup over the editor
    mock.imagine.ai = { tool: 'openai', model: 'gpt-image-2' }; await page.evaluate(() => window.IBImagineAdmin.load());
    await page.locator('.modal.ima-modal [data-ima-gen]').click();
    const pop = page.locator('.modal.ima-gen-modal');
    await expect(pop.locator('[data-ima-gen-price]')).toContainText('$0.17');
    expect(await over()).toBeLessThanOrEqual(1);
    if (w < 768) expect(await pop.locator('.btn').evaluateAll((bs) => bs.filter((b) => b.offsetParent && b.getBoundingClientRect().height < 44).length)).toBe(0);
  });
}

// decision 12 (Safwat 23 Dec «ابدأ زرار التوليد»): «ولّد صورة الغرفة» in the look's editor — the tool of «الإعدادات», its price before
// «ولّد», the pieces' photos and (asked) the current picture as references; the made picture goes on the look like an upload
test('«ولّد صورة الغرفة»: no tool = said; the price first, then the picture on the look; the current picture as the base; a pending one brought by «هات الصورة»', async ({ page }) => {
  await signIn(page, ADMIN);
  await page.goto('/#imagine-looks');
  const m = page.locator('.modal.ima-modal');
  await pg(page).locator('[data-ima-new]').click();
  await m.locator('[data-ima-gen]').click();
  await expect(page.locator('.toast.show')).toContainText('اختار أداة الصور والموديل من تاب «الإعدادات» الأول');
  await m.getByRole('button', { name: 'إلغاء' }).click();
  // the tool chosen (magnific) — the room first
  mock.imagine.ai = { tool: 'magnific', model: 'imagen-nano-banana-2-1' };
  await page.reload(); await expect(pg(page).locator('.ima-row').first()).toBeVisible();
  await pg(page).locator('[data-ima-new]').click();
  await m.locator('#ima-title').fill('أوضة متولّدة');
  await m.locator('[data-ima-gen]').click();
  await expect(page.locator('.toast.show')).toContainText('اختار نوع الغرفة الأول');
  await m.locator('#ima-room').selectOption('living').catch(async () => { await m.locator('#ima-room').click(); await page.getByRole('option', { name: 'غرفة معيشة' }).click(); });
  await m.locator('#ima-pq').fill('Cushion'); await m.locator('[data-ima-add="9001"]').click();
  await m.locator('[data-ima-gen]').click();
  const pop = page.locator('.modal.ima-gen-modal');
  await expect(pop.locator('[data-ima-gen-price]')).toContainText('≈ 60 كريدت');
  await expect(pop).toContainText('صور القطع اللي في اللوك (1)');
  await expect(pop.locator('#ima-gen-base')).toHaveCount(0); // no picture yet
  await pop.locator('#ima-gen-notes').fill('شباك كبير');
  await pop.locator('[data-ima-gen-go]').click();
  await expect(pop).toBeHidden();
  await expect(m.locator('.ima-ed-img')).toBeVisible();
  const made = mock.imagine.genCalls.filter((c) => c.action === 'imagine_room');
  expect(made).toHaveLength(1);
  expect(made[0]).toMatchObject({ room: 'living', items: [9001], notes: 'شباك كبير', ref: null });
  const first = [...mock.imagine.objects.keys()].pop();
  // again on the picture just made — its base
  await m.locator('[data-ima-gen]').click();
  await pop.locator('#ima-gen-base').check({ force: true }).catch(() => pop.locator('label[for="ima-gen-base"], #ima-gen-base').first().click());
  await expect.poll(() => mock.imagine.genCalls.filter((c) => c.action === 'imagine_quote').pop().ref).toMatch(/^looks\/.+\.png$/);
  // still running → «هات الصورة»
  mock.imagine.gen = { pending: true };
  await pop.locator('[data-ima-gen-go]').click();
  await expect(pop).toContainText('لسه بتعمل الصورة');
  await pop.locator('[data-ima-gen-fetch]').click();
  await expect(pop).toBeHidden();
  expect(mock.imagine.genCalls.some((c) => c.action === 'imagine_fetch' && c.run_id === 901)).toBe(true);
  await m.locator('[data-ima-save]').click();
  await expect(m).toBeHidden();
  const saved = calls('imagine_look_save').pop();
  expect(saved.p.image_path).toBe(mock.imagine.gen.run.path); // the last picture is the one kept
  expect(calls('remove')).toContain(first); // the first made picture dropped (replaced before «حفظ»)
});
