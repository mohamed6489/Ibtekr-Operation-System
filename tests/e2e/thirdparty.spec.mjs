import { test, expect } from '@playwright/test';
import { LIVE, signIn, setup } from './tour-walk.mjs';

// «الطرف التالت» (0329 — brief-bundles-thirdparty-seller-28-dec.md §2.2, review T1-v1 §3 H2 / H3): the page's list of the four shops
// and the three tabs of one shop, each screen against the map (IBTeachMap: every card on the screen is in app/js/pages/teach-map-data.js
// and every card of the map is on the screen, the same for the action buttons) — plus the commission: the admin sees «العمولة» and
// «السعر», an ops member without sensitive.commission sees neither (review H1-8), and the mock answers every request (no unhandled).
// The shop's cards are data (data-teach-skip), so the map's one «كارت المتجر» line is not looked for by name. Mock only.
test.beforeEach(() => { test.skip(LIVE, 'the mocked Supabase only'); });

const TABS = ['المنتجات والأقسام', 'الأوردرات', 'التقرير'];

// the screen settles (two equal reads in a row): the tabs draw their rows a moment after they open
async function settled(page) {
  let last = ''; let s = null;
  for (let i = 0; i < 24; i += 1) {
    s = await page.evaluate(() => window.IBTeachMap.screen());
    const k = JSON.stringify(s); if (k === last && s.cards.length) return s; last = k; await page.waitForTimeout(300);
  }
  return s;
}
// the screen against the map, for the open tab of this page (the same comparison teach-map.spec makes, one page at a time)
const compare = (page) => page.evaluate(() => {
  const M = window.IBTeachMap; const k = M._key; const s = M.screen(); const E = M.entries(); const pid = 'thirdparty';
  const pageE = M.get('p:' + pid);
  const tabE = s.tab ? E.find((e) => e.kind === 'tab' && e.page === pid && k(e.name) === k(s.tab)) : null;
  const owners = [pageE && pageE.id, tabE && tabE.id].filter(Boolean);
  const here = E.filter((e) => e.kind === 'card' && e.page === pid && owners.includes(e.parent));
  const names = new Set(here.map((e) => k(e.on || e.name)));
  const self = new Set([pageE && pageE.name, s.tab].filter(Boolean).map(k)); // a title repeating the tab's own name is the tab
  const bk = M._bkey; const btns = E.filter((e) => e.kind === 'button' && e.page === pid && owners.includes(e.parent));
  const bnames = new Set(btns.concat(E.filter((e) => e.kind === 'card' && e.sel && e.page === pid)).flatMap((e) => [e.on || e.name].concat(e.also || []).map(bk)));
  return { tab: s.tab, noTab: !!s.tab && !tabE,
    unknown: s.cards.filter((n) => !names.has(k(n)) && !self.has(k(n))),
    notFound: here.filter((e) => !e.cond && !M.find(e.id)).map((e) => e.name),
    unknownB: (s.buttons || []).filter((n) => !bnames.has(bk(n))),
    notFoundB: btns.filter((e) => !e.cond && !M.find(e.id)).map((e) => e.name) };
});
// one screen's report: what does not match the map, by place
async function report(page, where) {
  await settled(page); const r = await compare(page); const out = [];
  const q = (l) => l.map((x) => '«' + x + '»').join(' ');
  if (r.noTab) out.push(where + ': the tab «' + r.tab + '» is not in the map');
  if (r.unknown.length) out.push(where + ': on the screen, not in the map — ' + q(r.unknown));
  if (r.notFound.length) out.push(where + ': in the map, not on the screen — ' + q(r.notFound));
  if (r.unknownB.length) out.push(where + ': a button on the screen, not in the map — ' + q(r.unknownB));
  if (r.notFoundB.length) out.push(where + ': a button in the map, not on the screen — ' + q(r.notFoundB));
  return out;
}
// the side menu at 1440; under 1024 the menu is a sheet, so the page opens by its address (the same route the menu takes)
async function openPage(page) {
  const side = page.locator('.sidebar .nav-item[data-page="thirdparty"]');
  if (await side.isVisible()) await side.click(); else await page.evaluate(() => { location.hash = 'thirdparty'; });
  await expect(page.locator('#pg-thirdparty .thp-grid')).toBeVisible();
  await expect(page.locator('#pg-thirdparty .cards').first()).toContainText('متاجر متصلة'); // the other pages' rows stay in the DOM
}
async function enterAmazon(page) {
  const card = page.locator('.thp-grid .card').filter({ hasText: 'أمازون' }).first();
  await expect(card).toBeVisible();
  await card.getByRole('button', { name: 'ادخل المتجر', exact: true }).click();
  await expect(page.locator('.thp-head')).toContainText('أمازون');
}
const tab = (page, name) => page.getByRole('tab', { name, exact: true });

test('the four shops and the three tabs of Amazon are in the map, and the mock answers every request', async ({ page }) => {
  test.setTimeout(180000);
  const mock = await setup(page); await signIn(page); await page.setViewportSize({ width: 1440, height: 1000 });
  await openPage(page);
  const res = await report(page, 'thirdparty');
  await enterAmazon(page);
  res.push(...await report(page, 'thirdparty › أمازون'));
  for (const t of TABS) {
    await tab(page, t).click(); await page.waitForTimeout(500);
    res.push(...await report(page, 'thirdparty › أمازون › ' + t));
  }
  expect(res, res.join('\n')).toEqual([]);
  expect(mock.unhandled).toEqual([]);
});

test('the commission and the price are the admin\'s — an ops member without sensitive.commission sees neither', async ({ page }) => {
  test.setTimeout(120000);
  const mock = await setup(page); await signIn(page); await page.setViewportSize({ width: 1440, height: 1000 });
  await openPage(page);
  // the admin: «العمولة» on the shop card, and the shop's own rate card
  await expect(page.locator('.thp-fact', { hasText: 'العمولة' }).first()).toBeVisible();
  await enterAmazon(page);
  await expect(page.locator('h2', { hasText: 'العمولة' })).toBeVisible();
  await expect(page.locator('h2', { hasText: 'حالة الربط' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'السعر', exact: true }).first()).toBeVisible();
  await expect(page.locator('#pg-thirdparty .thp-products')).toContainText('20.02'); // the margin column (the rates' table is a .dt too)
  // the ops member: thirdparty.view, no sensitive.commission — the number is not on the screen at all (not even «مش مسجلة»)
  // the admin signs out first (the sign-out reloads the page: wait for that load — hr-request-state.spec's switchTo)
  await Promise.all([page.waitForEvent('load'), page.evaluate(() => { window.IBAuth.signOut('local'); })]);
  await signIn(page, 'ops.dev@ibtekr.local');
  await openPage(page);
  await expect(page.locator('.thp-fact', { hasText: 'العمولة' })).toHaveCount(0);
  await enterAmazon(page);
  await expect(page.locator('h2', { hasText: 'حالة الربط' })).toBeVisible();
  // the commission's card stays and says why its numbers are not there (review H1-8) — no number and no «مش مسجلة» anywhere
  await expect(page.locator('#pg-thirdparty .thp-fact', { hasText: 'العمولة' })).toHaveCount(0);
  await expect(page.locator('#pg-thirdparty h2', { hasText: 'العمولة' })).toBeVisible();
  await expect(page.locator('#pg-thirdparty')).not.toContainText('مش مسجلة');
  await expect(page.locator('#pg-thirdparty')).not.toContainText('15%');
  await expect(page.getByRole('button', { name: 'السعر', exact: true })).toHaveCount(0);
  await expect(page.locator('#pg-thirdparty .thp-products')).not.toContainText('20.02');
  await expect(page.locator('text=نسب العمولة بتظهر وتتعدل')).toBeVisible();
  expect(mock.unhandled).toEqual([]);
});

for (const w of [{ width: 820, height: 1000 }, { width: 390, height: 844 }]) {
  test('the shop holds together on ' + w.width + ': the three tabs open, nothing runs off the screen', async ({ page }) => {
    test.setTimeout(120000);
    const mock = await setup(page); await signIn(page); await page.setViewportSize(w);
    await openPage(page);
    await enterAmazon(page);
    const wide = [];
    for (const t of TABS) {
      await tab(page, t).click(); await page.waitForTimeout(500);
      await expect(page.locator('.thp-head')).toBeVisible();
      const over = await page.evaluate(() => { const m = document.querySelector('main.content'); return m ? Math.max(0, m.scrollWidth - m.clientWidth) : 0; });
      if (over > 1) wide.push(t + ': the page runs ' + over + 'px off the side');
    }
    expect(wide, wide.join('\n')).toEqual([]);
    expect(mock.unhandled).toEqual([]);
  });
}
