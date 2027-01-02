import { test, expect } from '@playwright/test';
import { LIVE, signIn, setup, MORE_2B, seed2b } from './tour-walk.mjs';
import { auditPage, auditHash, auditScreen } from './ui-audit.mjs';
import { seedDesign } from './design-site.mjs';
import { bundleSetup, openBundle, addPiece, seedPhotos, PIECES } from './bundle-walk.mjs'; // B2 (28 Dec): «الطقم (عرض مجمّع)»

// The system's layout rules on every page and tab (Safwat 23 Dec — docs/superpowers/plans/2026-12-23-ui-rhythm.md; the rules R1–R6 in
// tests/e2e/ui-audit.mjs): the admin opens every page of the side menu (and «ملفي»), every tab and sub-tab, and nothing on the screen breaks
// them — controls on one line one height and one middle, a table head's controls in the kit's order, boxes never touching, one column one
// edge, nothing out of the page. A new page, tab or card that breaks one turns this red with its place. Mock only.
test.beforeEach(() => { test.skip(LIVE, 'the mocked Supabase only'); });
test.describe.configure({ mode: 'parallel' }); // the groups are apart: each walks its own pages

// the tabs drawn with rows (the shipments' tab has none in the default mock)
const day = (n) => new Date(Date.now() - n * 86400000).toISOString();
const MORE = { ...MORE_2B, tracking: [
  { order_id: 181668, company: 'bosta', tracking: '70123456', stage: 'waiting', carrier_state: 'Pickup requested', stage_at: day(5), started_at: day(5) },
  { order_id: 180686, company: 'bosta', tracking: '70123457', stage: 'out', carrier_state: 'Out for delivery', stage_at: day(0), started_at: day(2) },
  { order_id: 180656, company: 'bosta', tracking: '70123458', stage: 'delivered', carrier_state: 'Delivered', stage_at: day(0), started_at: day(1), finished_at: day(0) }] };
// the side menu's pages and «ملفي», and every section of «الإعدادات» (each its own address, its own tabs)
const SETTINGS = ['general', 'team', 'integrations', 'ai', 'hr', 'makers', 'inventory', 'notifications', 'lists', 'payments', 'activity', 'security', 'docs', 'brand', 'data', 'quick'].map((x) => 'settings-' + x);
// an address with a «-» is a screen of its own inside a page (a settings section, «الطرف التالت»'s shop with its three tabs — 0329)
const GROUPS = [['dashboard', 'orders', 'vendors'], ['portal', 'accounts', 'inventory', 'thirdparty', 'thirdparty-amazon-products'], ['products', 'bundles', 'bundles-cats', 'design', 'cs', 'autoreply', 'shop'], ['tickets', 'reports', 'seller'], ['marketing', 'imagine', 'ai', 'hr'], ['settings', 'profile'],
  SETTINGS.slice(0, 8), SETTINGS.slice(8)];
const fmt = (f) => f.rule + ' · ' + f.at + ' · ' + f.where + ' — ' + f.what + (process.env.UI_AUDIT_DBG && f.dbg ? '\n      ' + f.dbg : '');
// a desktop with a mouse, a tablet and a phone with a finger (their touch rules — mobile.css — only answer a coarse pointer);
// UI_W picks one of them (e.g. UI_W=390), UI_W + UI_H any other size with a mouse
const SIZES = [{ name: 'desktop 1440', viewport: { width: 1440, height: 1000 } },
  { name: 'tablet 820', viewport: { width: 820, height: 1180 }, touch: true },
  { name: 'phone 390', viewport: { width: 390, height: 844 }, touch: true }];
const W = Number(process.env.UI_W || 0);
const RUN = !W ? SIZES : SIZES.filter((x) => x.viewport.width === W).concat(SIZES.some((x) => x.viewport.width === W) ? [] : [{ name: W + 'px', viewport: { width: W, height: Number(process.env.UI_H || 1000) } }]);
for (const S of RUN) {
  test.describe(S.name, () => {
    test.use({ viewport: S.viewport, hasTouch: !!S.touch, isMobile: !!S.touch });
    for (const G of GROUPS) {
      test('the layout rules hold on every tab — ' + G.join(' · '), async ({ page }) => {
        test.setTimeout(480000);
        const mock = await setup(page, MORE); seed2b(mock); if (G.includes('design')) await seedDesign(page, mock); // «اعمل تصميمك» with something in every tab
        // the movement logs drawn with rows (an empty log has no table, so no «بحث» and no head order to check — the live check 24 Dec
        // found «تحديث» after «فلتر» there; decision 6)
        const at = new Date().toISOString();
        mock.activityRows.push({ id: 99001, at, actor: null, action: 'vendor.create', entity: 'vendor', entity_id: 'a0000000-0000-4000-8000-000000000001', old_value: null, new_value: null },
          { id: 99002, at, actor: null, action: 'product.save', entity: 'product', entity_id: '101', old_value: null, new_value: 'regular_price' });
        await signIn(page);
        const res = []; for (const pid of G) res.push(...(pid.includes('-') ? await auditHash(page, pid, pid) : await auditPage(page, pid)));
        if (process.env.UI_AUDIT_PRINT) { console.log('\n' + res.map(fmt).join('\n') + '\n'); return; }
        expect(res.map(fmt), res.map(fmt).join('\n')).toEqual([]);
        expect(mock.unhandled).toEqual([]);
      });
    }
  });
}

// «الطقم (عرض مجمّع)» (B2, 28 Dec): the bundle's five screens are a page of their own («دفعة منتجات جديدة» → «طقم»), so the walk above
// never opens them — each step is measured here like any page, on the three sizes.
for (const S of SIZES) {
  test.describe(S.name + ' · «الطقم»', () => {
    test.use({ viewport: S.viewport, hasTouch: !!S.touch, isMobile: !!S.touch });
    test('the bundle\'s five screens keep the layout rules', async ({ page }) => {
      test.setTimeout(300000);
      const mock = await bundleSetup(page, { photos: true }); await openBundle(page);
      const res = [];
      const take = async (where, opt) => { (await auditScreen(page, opt)).forEach((f) => res.push({ ...f, at: where })); };
      for (const p of PIECES) await addPiece(page, p);
      await take('الطقم › القطع');
      await page.getByRole('button', { name: 'التالي: البيانات' }).click(); await page.waitForURL(/-2$/); await take('الطقم › البيانات');
      await page.fill('#bndl-f-nameAr', 'طقم البامبو'); await page.fill('#bndl-f-nameEn', 'Bamboo Set');
      await page.getByRole('button', { name: 'التالي: السعر' }).click(); await page.waitForURL(/-3$/);
      await page.fill('#bndl-pct', '12'); await page.waitForTimeout(200); await take('الطقم › السعر');
      await page.getByRole('button', { name: 'التالي: الصور' }).click(); await page.waitForURL(/-4$/); await take('الطقم › الصور');
      await page.locator('[data-bndl-ai-open]').click(); await page.locator('[data-bndl-ai] #bndl-ai-model').waitFor(); await take('الطقم › ولّد من صور القطع', { root: '[data-bndl-ai]' });
      await page.keyboard.press('Escape'); await expect(page.locator('[data-bndl-ai]')).toHaveCount(0);
      await page.getByRole('button', { name: 'التالي: الحفظ' }).click(); await page.waitForURL(/-5$/); await take('الطقم › الحفظ');
      if (process.env.UI_AUDIT_PRINT) { console.log('\n' + res.map(fmt).join('\n') + '\n'); return; }
      expect(res.map(fmt), res.map(fmt).join('\n')).toEqual([]);
      expect(mock.unhandled).toEqual([]);
    });
  });
}
