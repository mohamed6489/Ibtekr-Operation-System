import { test, expect } from '@playwright/test';
import { LIVE, setup, signIn, MORE_2B, seed2b } from './tour-walk.mjs';
import { openPage, lists, clickTab } from './ui-audit.mjs';

// A finger's 44 on every control (Safwat 26 Dec — docs/superpowers/plans/2026-12-26-touch-44.md; css/mobile.css §26 and ORDERS_CSS in
// js/pages/mobile.js): on a phone and an upright tablet every control that was short answers a tap 44px tall and wide around its middle —
// its own box, or its invisible ::after — while what you see keeps its size. Each page of the side menu and each of its tabs is opened, and
// every control of the list below that shows is measured, the orders page's shadow root too. Mock only.
test.beforeEach(() => { test.skip(LIVE, 'the mocked Supabase only'); });
test.describe.configure({ mode: 'parallel' });

const PAGES = ['dashboard', 'orders', 'vendors', 'accounts', 'products', 'cs', 'autoreply', 'tickets', 'reports', 'ai', 'hr', 'profile'];
const KIT = ['.chan-btn', '.st-btn', '.st-opt', '.tk-st-btn', '.cat-grip', '.cat-tog', '.vlo-link', '.vname-link', '.mlink', '#pg-products .prod.link',
  '.dash-barbtn', '.task.auto a', '.set-row .btn', '.row-acts .btn', '.pop-anchor>.select.sm', '.btn.sm', '.mk-ask .mk-ask-ic', '.dash-task-auto',
  '.cb', '.sw', '.kpi-more', '.link-btn', '.dash-link'];
const ORD = ['.otab', '.sc', '.pgb', '.ibtn', '.ocb'];
const reach = ([KIT, ORD]) => {
  const out = [];
  const size = (e) => {
    const r = e.getBoundingClientRect(); const a = getComputedStyle(e, '::after');
    let h = r.height; let w = r.width;
    if (a.content !== 'none' && a.position === 'absolute') {
      const n = (v) => (v.endsWith('px') ? parseFloat(v) : 0);
      const ah = a.height.endsWith('px') ? parseFloat(a.height) : r.height - n(a.top) - n(a.bottom);
      const aw = a.width.endsWith('px') ? parseFloat(a.width) : r.width - n(a.left) - n(a.right);
      h = Math.max(h, ah); w = Math.max(w, aw);
    }
    return { r, h, w };
  };
  const check = (root, sels, where) => { for (const s of sels) for (const e of root.querySelectorAll(s)) {
    if (e.closest('.sidebar,[aria-hidden=true],.drawer,.scrim,.modal,.menu')) continue;
    const { r, h, w } = size(e); if (r.width < 2 || r.height < 2 || getComputedStyle(e).visibility === 'hidden') continue;
    if (h < 43.5 || w < 43.5) out.push(where + s + ' — ' + Math.round(w) + '×' + Math.round(h) + ' «' + (e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 30) + '»');
  } };
  check(document, KIT, '');
  const o = document.getElementById('orders'); if (o && o.shadowRoot) check(o.shadowRoot, ORD, 'orders › ');
  return [...new Set(out)];
};
for (const S of [{ w: 390, h: 844 }, { w: 820, h: 1180 }]) {
  test.describe(S.w + 'px', () => {
    test.use({ viewport: { width: S.w, height: S.h }, hasTouch: true, isMobile: true });
    test('every short control answers a 44px tap around its middle — ' + S.w, async ({ page }) => {
      test.setTimeout(480000);
      const mock = await setup(page, MORE_2B); seed2b(mock); await signIn(page);
      const bad = [];
      const take = async (where) => { await page.waitForTimeout(400); (await page.evaluate(reach, [KIT, ORD])).forEach((x) => bad.push(where + ': ' + x)); };
      for (const pid of PAGES) {
        await openPage(page, pid); await page.waitForTimeout(600);
        const L0 = (await lists(page))[0];
        if (!L0) { await take(pid); continue; }
        for (const t of L0) { if (await clickTab(page, 0, t)) await take(pid + ' › ' + t); }
      }
      expect([...new Set(bad)], [...new Set(bad)].join('\n')).toEqual([]);
      expect(mock.unhandled).toEqual([]);
    });
  });
}
