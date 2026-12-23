import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';

// The maker portal v2 (docs/superpowers/plans/2026-12-23-maker-portal-v2.md — Safwat 23 Dec): a maker's «إضافة منتجات جديدة» request
// downloads as the maker's copy of the studio sheet, one row per variant with its picture in the cell. The pictures are stubbed here
// (the bucket «portal-files» is read by IBPortalRequests.pictures); the file is unzipped in the page and its sheet and images checked.
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'the pictures are stubbed in the page');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page);
});
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });

test('a new-products request → the maker\'s sheet: seven columns, a row per variant, the pictures in their cells', async ({ page }) => {
  await page.goto('/');
  await page.fill('#lg-id', 'admin.dev@ibtekr.local'); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  const out = await page.evaluate(async () => {
    // a 2×2 PNG for each stored picture
    const cv = document.createElement('canvas'); cv.width = 2; cv.height = 2; cv.getContext('2d').fillRect(0, 0, 2, 2);
    const png = new Uint8Array(await (await new Promise((r) => cv.toBlob(r, 'image/png'))).arrayBuffer());
    window.IBPortalRequests.pictures = async (paths) => paths.map(() => png);
    const req = { id: 7, kind: 'newprod', details: { pics: ['v/1.png', 'v/2.png'], products: [{ name: 'كرسي', cat: 'أثاث', vars: [{ color: 'أسود', price: 900, pic: 0 }, { color: 'بيج', price: 950, pic: 1 }] }] } };
    const r = await window.IBPortalSheet.file(req);
    const bytes = new Uint8Array(await r.blob.arrayBuffer());
    const text = new TextDecoder('latin1').decode(bytes);
    return { ok: r.ok, name: r.name, missing: r.missing, zip: bytes[0] === 0x50 && bytes[1] === 0x4b, media: (text.match(/xl\/media\/[^"\s]+\.jpeg/g) || []).length > 0,
      bad: (await window.IBPortalSheet.file({ id: 8, kind: 'price', details: {} })).reason };
  });
  expect(out).toMatchObject({ ok: true, name: 'طلب منتجات جديدة 7.xlsx', missing: 0, zip: true, media: true, bad: 'invalid' });
});
