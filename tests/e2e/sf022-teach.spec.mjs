import { expect, test } from '@playwright/test';
import { installSupabaseMock, LIVE } from './supabase-mock.mjs';
import { signIn } from './tour-walk.mjs';

// SF-022 · 22.8: the store page and its tabs are in the teacher's map, and every card it draws is a line in
// app/js/pages/teach-map-data.js. The same comparison teach-map.spec.mjs makes over every page, on this one page.
test.beforeEach(() => {
  test.skip(LIVE, 'the mocked Supabase only');
});

const check = (page, pid) =>
  page.evaluate((pid) => {
    const M = window.IBTeachMap;
    const k = M._key;
    const s = M.screen();
    const E = M.entries();
    const pageE = M.get('p:' + pid);
    const tabE = s.tab ? E.find((e) => e.kind === 'tab' && e.page === pid && k(e.name) === k(s.tab)) : null;
    const owners = [pageE && pageE.id, tabE && tabE.id].filter(Boolean);
    const here = E.filter((e) => e.kind === 'card' && e.page === pid && owners.includes(e.parent));
    const names = new Set(here.map((e) => k(e.on || e.name)));
    const self = new Set([pageE && pageE.name, s.tab].filter(Boolean).map(k));
    const btns = E.filter((e) => e.kind === 'button' && e.page === pid && owners.includes(e.parent));
    const bnames = new Set(btns.flatMap((e) => [e.on || e.name].concat(e.also || []).map(M._bkey)));
    return {
      page: !!pageE,
      tab: s.tab,
      noTab: !!s.tab && !tabE,
      unknown: s.cards.filter((n) => !names.has(k(n)) && !self.has(k(n))),
      notFound: here.filter((e) => !e.cond && !e.part && !M.find(e.id)).map((e) => e.name),
      unknownB: (s.buttons || []).filter((n) => !bnames.has(M._bkey(n))),
      notFoundB: btns.filter((e) => !e.cond && !M.find(e.id)).map((e) => e.name),
    };
  }, pid);

test('22.8 · the store page in the map, tab by tab', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1400 });
  await installSupabaseMock(page);
  await signIn(page);
  for (
    const [hash, tab] of [
      ['#shop', 'نظرة عامة'],
      ['#shop-reach', 'الوصول للعميل'],
      ['#shop-reach-contact', 'الوصول للعميل'],
      ['#shop-look', 'الشكل'],
      ['#shop-text', 'المحتوى'],
      ['#shop-text-menus', 'المحتوى'],
      ['#shop-text-texts', 'المحتوى'],
    ]
  ) {
    await page.evaluate((h) => {
      location.hash = h;
    }, hash);
    await page.waitForTimeout(900);
    const r = await check(page, 'shop');
    expect({ hash, ...r }, hash).toEqual({
      hash,
      page: true,
      tab,
      noTab: false,
      unknown: [],
      notFound: [],
      unknownB: [],
      notFoundB: [],
    });
  }
});
