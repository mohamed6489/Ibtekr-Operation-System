import { test, expect } from '@playwright/test';
import { LIVE, signIn, setup, MORE_2B, seed2b } from './tour-walk.mjs';
import { openPage, lists, clickTab } from './ui-audit.mjs';
import { seedDesign } from './design-site.mjs';
import { bundleSetup, openBundle, addPiece, PIECES } from './bundle-walk.mjs'; // B2 (28 Dec): «الطقم (عرض مجمّع)»

// A 44px touch target for everything you press on a touch screen under 1024 (Safwat 26 Dec — docs/superpowers/plans/2026-12-26-touch-targets.md,
// css/mobile.css §51): on a phone (390) and an upright tablet (820) the admin opens every page of the side menu and «ملفي» and every tab,
// and each thing you press on the page answers a finger 44px tall and 44px wide round its middle — measured as a finger would: the point
// pressed lands on the thing (elementFromPoint), not by its box. A thing at the edge of a sliding line, under the bottom bar or the page's
// floating button, or past the screen is not counted: the swipe brings it. Mock only.
test.beforeEach(() => { test.skip(LIVE, 'the mocked Supabase only'); });
test.describe.configure({ mode: 'parallel' });

function probe(root) {
  const vis = (e) => { if (!e || !e.isConnected) return false; const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return false;
    for (let x = e; x && x.nodeType === 1; x = x.parentElement || (x.getRootNode && x.getRootNode().host)) { const cs = getComputedStyle(x); if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) < 0.05 || x.hidden) return false; } return true; };
  const main = root ? document.querySelector(root) : [...document.querySelectorAll('main.content')].find(vis); const host = document.getElementById('orders'); // root: one popup
  const roots = []; if (main) roots.push(main); if (host && host.shadowRoot && vis(host)) { roots.push(host.shadowRoot); if (!(main && main.contains(host))) roots.push(host); }
  const SKIP = '.drawer, .scrim, .modal, .menu, [role=dialog], .sidebar, .ai-panel, .dp, #dpop, .toast, .busy';
  const SEL = 'button, a[href], [role=tab], [role=button], [role=switch], [role=checkbox], input[type=checkbox], input[type=radio], select, summary';
  // a field's tick inside its label: the label is what is pressed
  const els = roots.flatMap((r) => [...r.querySelectorAll(SEL)]).filter((e) => vis(e) && (root || !e.closest(SKIP)) && !(e.tagName === 'INPUT' && e.closest('label')));
  const at = (x, y) => { let h = document.elementFromPoint(x, y); while (h && h.shadowRoot) { const d = h.shadowRoot.elementFromPoint(x, y); if (!d || d === h) break; h = d; } return h; };
  const up = (x) => x.parentElement || (x.getRootNode && x.getRootNode().host) || null;
  const holds = (a, b) => { for (let x = b; x; x = up(x)) if (x === a) return true; return false; };
  // what does not count against the thing: its own box or a box round it (the edge of a sliding line, a card's edge), a bar or a button
  // fixed or stuck on the screen, nothing (past the screen); what does: another thing you press taking the finger, or a thing smaller than 44
  const fixedish = (x) => { for (let y = x; y && y.nodeType === 1; y = up(y)) { const p = getComputedStyle(y).position; if (p === 'fixed' || p === 'sticky') return true; } return false; };
  const cls = (e) => e.tagName.toLowerCase() + (typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\s+/).slice(0, 3).join('.') : '');
  const out = [];
  for (const e of els) {
    const r = e.getBoundingClientRect(); const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    if (cy < 80 || cy > innerHeight - 90 || cx < 24 || cx > innerWidth - 24) continue;
    const c0 = at(cx, cy); if (!c0 || (c0 !== e && !holds(e, c0))) continue; // covered at its middle: not on screen to press
    const own = (x, y) => { const h = at(x, y); return h && (h === e || holds(e, h)); };
    // 1px steps out from the middle; a 44 area reaches 21 each side (+ the middle pixel, ± rounding)
    let bad = null;
    for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
      let k = 1; while (k <= 21 && own(cx + dx * k, cy + dy * k)) k++;
      if (k > 20) continue;
      const h = at(cx + dx * k, cy + dy * k);
      if (!h || holds(h, e) || fixedish(h)) continue;
      // a box laid over a thing that is 44 itself (a stuck head over a sliding list) is its page's layering, not a small target
      if ((dy ? r.height : r.width) >= 43 && !(h.closest && h.closest(SEL))) continue;
      bad = (dy ? (dy < 0 ? 'فوق' : 'تحت') : (dx < 0 ? 'شمال' : 'يمين')) + ' ' + k + 'px ← ' + cls(h); break;
    }
    if (bad) out.push(cls(e) + ' «' + ((e.getAttribute('aria-label') || e.textContent || '').replace(/\s+/g, ' ').trim()).slice(0, 30) + '» ' + Math.round(r.width) + '×' + Math.round(r.height) + ' — ' + bad);
  }
  return out;
}

const PAGES = [['dashboard', 'orders', 'vendors', 'accounts'], ['inventory', 'products', 'bundles', 'design', 'cs', 'autoreply', 'shop'], ['tickets', 'reports', 'marketing', 'ai'], ['hr', 'settings', 'profile'], ['seller', 'thirdparty', 'thirdparty-amazon-products']]; // «-» = a shop of «الطرف التالت» by its address (0329)
for (const S of [{ name: 'phone 390', viewport: { width: 390, height: 844 } }, { name: 'tablet 820', viewport: { width: 820, height: 1180 } }]) {
  test.describe(S.name, () => {
    test.use({ viewport: S.viewport, hasTouch: true, isMobile: true });
    for (const G of PAGES) {
      test('everything pressed answers a 44px finger — ' + G.join(' · '), async ({ page }) => {
        test.setTimeout(300000);
        const mock = await setup(page, MORE_2B); seed2b(mock); if (G.includes('design')) await seedDesign(page, mock); await signIn(page);
        const res = [];
        const take = async (where) => { await page.waitForTimeout(400); (await page.evaluate(probe)).forEach((f) => res.push(where + ' · ' + f)); };
        for (const pid of G) {
          if (pid.includes('-')) await page.evaluate((h) => { location.hash = h; }, pid); else await openPage(page, pid);
          await page.waitForTimeout(700);
          const L0 = (await lists(page))[0];
          if (!L0) { await take(pid); continue; }
          for (const t of L0) { if (await clickTab(page, 0, t)) await take(pid + ' › ' + t); }
        }
        const uniq = [...new Set(res)];
        expect(uniq, uniq.join('\n')).toEqual([]);
        expect(mock.unhandled).toEqual([]);
      });
    }
  });
}

// «الطقم (عرض مجمّع)» (B2, 28 Dec): the bundle's own five screens — every «ضيف» / «شيل» / «التالي» / «حفظ كمسودة» answers a finger too
for (const S of [{ name: 'phone 390', viewport: { width: 390, height: 844 } }, { name: 'tablet 820', viewport: { width: 820, height: 1180 } }]) {
  test.describe(S.name + ' · «الطقم»', () => {
    test.use({ viewport: S.viewport, hasTouch: true, isMobile: true });
    test('the bundle\'s buttons answer a 44px finger', async ({ page }) => {
      test.setTimeout(300000);
      const mock = await bundleSetup(page, { photos: true }); await openBundle(page);
      const res = [];
      const take = async (where, root) => { await page.waitForTimeout(400); (await page.evaluate(probe, root)).forEach((f) => res.push(where + ' · ' + f)); };
      await page.locator('[data-bundle-q]').fill(PIECES[0].name);
      await page.locator('[data-bundle-found] li', { hasText: PIECES[0].sku }).waitFor();
      await take('الطقم › القطع › نتيجة البحث');
      for (const p of PIECES) await addPiece(page, p);
      await take('الطقم › القطع');
      await page.getByRole('button', { name: 'التالي: البيانات' }).click(); await page.waitForURL(/-2$/); await take('الطقم › البيانات');
      await page.getByRole('button', { name: 'التالي: السعر' }).click(); await page.waitForURL(/-3$/); await take('الطقم › السعر');
      await page.getByRole('button', { name: 'التالي: الصور' }).click(); await page.waitForURL(/-4$/); await take('الطقم › الصور');
      await page.locator('[data-bndl-ai-open]').click(); await page.locator('[data-bndl-ai] #bndl-ai-model').waitFor(); await take('الطقم › ولّد من صور القطع', '[data-bndl-ai]');
      await page.locator('[data-bndl-ai] #bndl-ai-model').scrollIntoViewIfNeeded(); await take('الطقم › ولّد من صور القطع › المنصة', '[data-bndl-ai]');
      await page.keyboard.press('Escape'); await expect(page.locator('[data-bndl-ai]')).toHaveCount(0);
      await page.getByRole('button', { name: 'التالي: الحفظ' }).click(); await page.waitForURL(/-5$/); await take('الطقم › الحفظ');
      const uniq = [...new Set(res)];
      expect(uniq, uniq.join('\n')).toEqual([]);
      expect(mock.unhandled).toEqual([]);
    });
  });
}
