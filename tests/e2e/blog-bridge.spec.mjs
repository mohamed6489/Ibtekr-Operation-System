import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';
import { MKT_ID } from './mkt-mock.mjs';

// OA-002 (28–29 Dec — brief-OA-v1 §3.4): the blog bridge's state on the screen. blog-publish has always carried a read-only 'ping' (is the
// bridge on the site · its version and languages · is writing on the site open, is the link paused) and nothing on the page asked it — the
// blog tab says it, «اختبر» asks again, and «انشر النسختين على الموقع» is shut by its reason. The mock's answer is mock.blog
// ({ bridge, ver, push, paused } — mkt-mock's blogPublish). Mock only.
const ADMIN = 'admin.dev@ibtekr.local'; const MEMBER = 'ops.dev@ibtekr.local';
const C1 = MKT_ID(1);
const VER = '1.1.0';
const M = (n, cat) => ({ count: n, cat, model: 'seedream-5-pro', notes: '', use: [], ref: [] });
const MEDIA = { video: { count: 0, size: '9:16', dur: 15, model: 'seedance-2.5', notes: '', use: [], ref: [] },
  post: { count: 0, size: '1080x1350', model: 'seedream-5-pro', notes: '', use: [], ref: [] },
  carousel: { count: 0, slides: 4, size: '1080x1350', model: 'seedream-5-pro', notes: '', use: [], ref: [] }, blog: M(1, 'ديكور') };
// one article, both versions written (the review is the page's own — this spec is about the bridge, not the SEO)
const PIECE = { id: 'B1', kind: 'مقال', n: 1, cat: 'ديكور', active: 'ar',
  langs: { ar: { title: 'المكرمية في الشتا', slug: 'makramia-sheta', meta: 'وصف قصير للمقال عن المكرمية في الشتا', kw: 'مكرمية', body: 'المكرمية بتدفّي الأوضة…' },
    en: { title: 'Macrame in winter', slug: 'macrame-winter', meta: 'A short description of the macrame article', kw: 'macrame', body: 'Macrame warms the room…' } } };
const STATE = { w: { goal: 'منتج جديد', idea: 'كولكشن الشتا', mediaTab: 'blog', media: MEDIA, extra: { count: 0, model: 'seedream-5-pro', notes: '', use: [], ref: [] } }, pieces: [PIECE] };
const seed = (extra = {}) => ({ mktCampaigns: [{ id: C1, name: 'كولكشن الشتا', goal: 'منتج جديد', step: 1, state: STATE }], ...extra });
let mock = null; let pageErrors = [];
async function start(page, extra) {
  test.skip(LIVE, 'asserts on the mocked Supabase (its seed and the bridge the mock answers with)');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page, seed(extra));
}
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });
async function login(page, who = ADMIN) {
  await page.goto('/');
  await page.fill('#lg-id', who); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  await page.locator('.sidebar .nav-item[data-page="marketing"]').click();
  await page.locator('#pg-marketing [role=tab]', { hasText: 'إنشاء' }).click();
}
async function openBlog(page) {
  await login(page);
  await page.locator('#pg-marketing [data-mk-open="' + C1 + '"]').click();
  await expect(page.locator('[data-cw-media]')).toBeVisible();
  await page.getByRole('tab', { name: /^بلوج/ }).click();
  await expect(page.locator('[data-blog-bridge]')).toBeVisible();
}
const strip = (page) => page.locator('[data-blog-bridge]');
const test_ = (page) => page.locator('[data-blog-bridge-test]');

test('the bridge is on: the blog tab says «الجسر شغّال» with its version, and «انشر» is not shut', async ({ page }) => {
  await start(page); await openBlog(page);
  await expect(strip(page)).toHaveAttribute('data-blog-bridge', 'ok');
  await expect(strip(page)).toContainText('الجسر شغّال');
  await expect(strip(page)).toContainText('نسخة ' + VER + ' · عربي وإنجليزي');
  // the fourth step: the article's publish card — nothing of the bridge's shuts it
  await page.evaluate(() => { location.hash = 'marketing-campaign-4'; });
  const pub = page.locator('[data-blog-publish="B1"]'); await expect(pub).toBeVisible();
  await expect(pub).toBeEnabled();
  await expect(page.locator('[data-blog-pub="B1"]')).not.toContainText('النشر مقفول');
});

test('the bridge is missing: the tab says «الجسر مش مركّب» with its reason, «انشر» is shut by it, and «اختبر» asks again — the fixed site turns it green', async ({ page }) => {
  await start(page); mock.blog = { bridge: false, push: true }; // the site without the file
  await openBlog(page);
  await expect(strip(page)).toHaveAttribute('data-blog-bridge', 'missing');
  await expect(strip(page)).toContainText('الجسر مش مركّب');
  await expect(strip(page)).toContainText('ركّب إضافة «Ibtekr — Blog bridge» من لوحة ووردبريس');
  // the publish card: shut, and it says why
  await page.evaluate(() => { location.hash = 'marketing-campaign-4'; });
  const pub = page.locator('[data-blog-publish="B1"]'); await expect(pub).toBeVisible();
  await expect(pub).toBeDisabled();
  await expect(page.locator('[data-blog-pub="B1"]')).toContainText('النشر مقفول');
  // «اختبر» pressed: still missing — the answer came from the site again
  const calls = () => (mock.blogCalls || []).filter((a) => a === 'ping').length;
  const before = calls();
  await page.evaluate(() => { location.hash = 'marketing-campaign-1'; });
  await test_(page).click();
  await expect.poll(calls).toBeGreaterThan(before);
  await expect(strip(page)).toHaveAttribute('data-blog-bridge', 'missing');
  // the plugin is on now: «اختبر» beside the reason at the publish step opens «انشر», and the tab says it too
  await page.evaluate(() => { location.hash = 'marketing-campaign-4'; });
  await expect(pub).toBeDisabled();
  mock.blog = { bridge: true, ver: VER, push: true };
  await page.locator('[data-blog-pub="B1"]').locator('[data-blog-bridge-test]').click();
  await expect(pub).toBeEnabled();
  await expect(page.locator('[data-blog-pub="B1"]')).not.toContainText('النشر مقفول');
  await page.evaluate(() => { location.hash = 'marketing-campaign-1'; });
  await expect(strip(page)).toHaveAttribute('data-blog-bridge', 'ok');
});

test('a site fixed between the first step and the last opens «انشر» with no press', async ({ page }) => {
  await start(page); mock.blog = { bridge: false, push: true };
  await openBlog(page);
  await expect(strip(page)).toHaveAttribute('data-blog-bridge', 'missing');
  mock.blog = { bridge: true, ver: VER, push: true };
  await page.evaluate(() => { location.hash = 'marketing-campaign-4'; });
  await expect(page.locator('[data-blog-publish="B1"]')).toBeEnabled();
  // it works: nothing asks the site again
  const pings = () => mock.blogCalls.filter((a) => a === 'ping').length; const n = pings();
  await page.evaluate(() => { location.hash = 'marketing-campaign-1'; });
  await expect(strip(page)).toHaveAttribute('data-blog-bridge', 'ok');
  expect(pings()).toBe(n);
});

test('a new campaign — not saved yet — says the state too, and the answer does not take the words being typed', async ({ page }) => {
  await start(page); await login(page);
  await page.locator('#pg-marketing [data-mk-start]').click();
  await expect(page.locator('[data-cw-media]')).toBeVisible();
  await page.route('**/functions/v1/blog-publish', async (route) => { await new Promise((ok) => setTimeout(ok, 700)); await route.fallback(); });
  await page.getByRole('tab', { name: /^بلوج/ }).click();
  await expect(strip(page)).toHaveAttribute('data-blog-bridge', 'loading');
  await page.locator('#cw-idea').click(); await page.keyboard.type('كولكشن الشتا للبيت', { delay: 70 });
  await expect(strip(page)).toHaveAttribute('data-blog-bridge', 'ok');
  await expect(page.locator('#cw-idea')).toHaveValue('كولكشن الشتا للبيت');
  expect(mock.blogCalls.filter((a) => a === 'ping').length).toBe(1);
});

test('a member who may not publish: no strip and nothing asked of the site', async ({ page }) => {
  await start(page); mock.profiles.find((p) => p.email === MEMBER).role_id = 'designer'; // makes the pieces, does not publish
  await login(page, MEMBER);
  await page.locator('#pg-marketing [data-mk-open="' + C1 + '"]').click();
  await expect(page.locator('[data-cw-media]')).toBeVisible();
  await page.getByRole('tab', { name: /^بلوج/ }).click();
  await expect(page.locator('#cw-blog-cat')).toBeVisible();
  await expect(strip(page)).toHaveCount(0);
  expect((mock.blogCalls || []).includes('ping')).toBe(false);
});

test('writing on the site is off: the bridge is there but «انشر» is shut by the settings switch, and the reason is on the card', async ({ page }) => {
  await start(page); mock.blog = { bridge: true, ver: VER, push: false };
  await openBlog(page);
  await expect(strip(page)).toHaveAttribute('data-blog-bridge', 'ok');
  await expect(strip(page)).toContainText('الكتابة على الموقع مقفولة');
  await page.evaluate(() => { location.hash = 'marketing-campaign-4'; });
  const pub = page.locator('[data-blog-publish="B1"]'); await expect(pub).toBeDisabled();
  await expect(page.locator('[data-blog-pub="B1"]')).toContainText('الكتابة على الموقع مقفولة');
});

test('the link to the site is paused: the bridge is there, and «انشر» says why it is shut', async ({ page }) => {
  await start(page); mock.blog = { bridge: true, ver: VER, push: true, paused: true };
  await openBlog(page);
  await expect(strip(page)).toContainText('الربط بالموقع متوقف مؤقتًا');
  await page.evaluate(() => { location.hash = 'marketing-campaign-4'; });
  await expect(page.locator('[data-blog-publish="B1"]')).toBeDisabled();
  await expect(page.locator('[data-blog-pub="B1"]')).toContainText('الربط بالموقع متوقف مؤقتًا');
});
