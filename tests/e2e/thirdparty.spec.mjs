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

// T2 (0353 — review T2-v1): Jumia's products — the pull is the server's; the page asks, shows the line of what it wrote, lists a row with no
// product of ours by the shop's own name (no link, no «فك»), and «قارن» puts the shop's image beside ours. The screens against the map,
// and the popup on the three sizes against the rules of the UI (ui-audit — the same ruler ui-rhythm.spec holds).
import { auditScreen } from './ui-audit.mjs';
const JUMIA_ON = { thirdparty: { stores: [
  { key: 'amazon', state: 'connected', last_sync_at: null, last_error: null, settings: {} },
  { key: 'noon', state: 'needs_link', last_sync_at: null, last_error: null, settings: {} },
  { key: 'jumia', state: 'connected', last_sync_at: null, last_error: null, settings: {} },
  { key: 'etsy', state: 'needs_link', last_sync_at: null, last_error: null, settings: {} }] } };
async function enterJumia(page) {
  const card = page.locator('.thp-grid .card').filter({ hasText: 'جوميا' }).first();
  await expect(card).toBeVisible();
  await card.getByRole('button', { name: 'ادخل المتجر', exact: true }).click();
  await expect(page.locator('.thp-head')).toContainText('جوميا');
}

test('Jumia (T2): «اسحب منتجات جوميا» asks the server, the line says what it wrote, an unmatched row shows by its own name, «قارن» opens both images', async ({ page }) => {
  test.setTimeout(240000);
  const mock = await setup(page, JUMIA_ON);
  // the shop's image is a made-up https link: answered here, so nothing leaves the machine (a 1×1 PNG)
  await page.route('https://jumia.mock/**', (r) => r.fulfill({ status: 200, contentType: 'image/png',
    body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64') }));
  await signIn(page); await page.setViewportSize({ width: 1440, height: 1000 });
  await openPage(page);
  await enterJumia(page);
  const pull = page.getByRole('button', { name: 'اسحب منتجات جوميا', exact: true });
  await expect(pull).toBeEnabled();
  await expect(page.getByRole('button', { name: 'مزامنة المنتجات', exact: true })).toHaveCount(0); // Jumia's own button, not the soon one
  const res = await report(page, 'thirdparty › جوميا › المنتجات والأقسام');
  await pull.click();
  await expect(page.locator('[data-thp-last-pull]')).toContainText('مش لاقيينه');
  await expect(page.locator('[data-thp-last-pull]')).toContainText('1 صفحة');
  expect(mock.tp.writes.filter((w) => w.fn === 'products_pull').map((w) => w.args)).toEqual([{ action: 'products_pull', store: 'jumia' }]);
  const rows = page.locator('#pg-thirdparty .thp-products tbody tr');
  await expect(rows).toHaveCount(3);
  // the row the pull matched to nothing of ours: the shop's own name, no link to a product, and «قارن» but no «فك»
  const none = rows.filter({ hasText: 'حاجة مش عندنا' });
  await expect(none.locator('button.link-btn')).toHaveCount(0);
  await expect(none.getByRole('button', { name: 'فك', exact: true })).toHaveCount(0);
  await expect(rows.filter({ hasText: 'IBT-9001' }).getByRole('button', { name: 'فك', exact: true })).toHaveCount(1); // the matched row: by the shop's SKU (the name in the table is ours)
  res.push(...await report(page, 'thirdparty › جوميا › after the pull'));
  expect(res, res.join('\n')).toEqual([]);
  // «قارن»: ours beside the shop's — no image of ours for a row with no product, the shop's image by its https link
  await none.getByRole('button', { name: 'قارن', exact: true }).click();
  const pop = page.locator('.modal').filter({ has: page.locator('.thp-compare') });
  await expect(pop).toBeVisible();
  await expect(pop.locator('.thp-compare figure')).toHaveCount(2);
  await expect(pop.locator('.thp-compare img')).toHaveAttribute('src', 'https://jumia.mock/7777.jpg');
  await expect(pop.locator('.thp-none')).toHaveText('مفيش صورة');
  await expect(pop).toContainText('مش لاقيينه');
  await expect(pop).not.toContainText('none'); // the way it matched in words — never the stored key
  await expect(pop.getByRole('button', { name: 'فك الربط', exact: true })).toHaveCount(0);
  const bad = [];
  for (const w of [{ width: 1440, height: 1000 }, { width: 820, height: 1000 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(w); await page.waitForTimeout(300);
    const f = await auditScreen(page, { root: '.scrim .modal' });
    bad.push(...f.map((x) => w.width + ' ' + x.rule + ' ' + x.where + ' — ' + x.what));
  }
  expect(bad, bad.join('\n')).toEqual([]);
  expect(mock.unhandled).toEqual([]);
});

// v2 (review T2-v1): the three decisions the admin makes on a row the pull wrote — «أكّد المطابقة» (a name that agrees), «اربط بمنتج»
// (nothing agreed), «فك» (the link comes off and the pull leaves it). Written, NOT run here (no browser in this environment).
test('Jumia (T2 v2): «أكّد المطابقة» and «اربط بمنتج» and «فك» ask the server by the row’s own ref', async ({ page }) => {
  test.setTimeout(240000);
  const mock = await setup(page, JUMIA_ON);
  await signIn(page); await page.setViewportSize({ width: 1440, height: 1000 });
  await openPage(page);
  await enterJumia(page);
  await page.getByRole('button', { name: 'اسحب منتجات جوميا', exact: true }).click();
  const rows = page.locator('#pg-thirdparty .thp-products tbody tr');
  await expect(rows).toHaveCount(3);
  // a row for review: the popup offers «أكّد المطابقة», and the RPC is called with the row's ref
  const review = rows.filter({ hasText: 'محتاجة مراجعة' }).first();
  await review.getByRole('button', { name: 'قارن', exact: true }).click();
  const pop = page.locator('.modal').filter({ has: page.locator('.thp-compare') });
  await pop.getByRole('button', { name: 'أكّد المطابقة', exact: true }).click();
  await expect(pop).toHaveCount(0);
  expect(mock.tp.writes.filter((w) => w.fn === 'tp_product_confirm').map((w) => [w.args.p_store, typeof w.args.p_ref])).toEqual([['jumia', 'string']]);
  // a row with nothing: the popup offers «اربط بمنتج», the picker finds one of ours, and the RPC is called with the ref and the product
  const none = rows.filter({ hasText: 'مش لاقيينه' }).first();
  await none.getByRole('button', { name: 'قارن', exact: true }).click();
  await pop.getByRole('button', { name: 'اربط بمنتج', exact: true }).click();
  const pick = page.locator('.modal').filter({ has: page.locator('.thp-pick') });
  await expect(pick).toBeVisible();
  // our products are searched (our SKU or name — «IBT-9001» is the shop's own SKU, not ours): «Cushion» is product 9001, a simple one
  await pick.getByRole('searchbox').fill('Cushion');
  await expect(pick.locator('.thp-pick-row').first()).toContainText('Cushion');
  await pick.locator('.thp-pick-row').first().click();
  await pick.getByRole('button', { name: 'اربط', exact: true }).click();
  await expect(pick).toHaveCount(0);
  const link = mock.tp.writes.filter((w) => w.fn === 'tp_product_link_ref').map((w) => w.args);
  expect(link.map((a) => [a.p_store, typeof a.p_ref, a.p_product, a.p_variation])).toEqual([['jumia', 'string', 9001, null]]);
  // «فك» on a pulled row goes by the ref, never by the product (which would delete every row of it) — and the row stays, refused
  const pulled = rows.filter({ hasText: 'IBT-9001' }).first();
  await pulled.getByRole('button', { name: 'فك', exact: true }).click();
  const conf = page.locator('.modal').filter({ hasText: 'تفك ربط الصف ده؟' });
  await conf.getByRole('button', { name: 'فك الربط', exact: true }).click();
  expect(mock.tp.writes.filter((w) => w.fn === 'tp_product_unlink_ref').map((w) => w.args.p_ref)).toEqual(['v-9001']);
  expect(mock.tp.writes.filter((w) => w.fn === 'tp_product_unlink')).toEqual([]); // the product's row was never deleted
  await expect(rows.filter({ hasText: 'الربط مرفوض' }).first()).toBeVisible();
  expect(mock.unhandled).toEqual([]);
});

test('a pull after «أكّد المطابقة» leaves the row the member confirmed (review T2-v2 H1)', async ({ page }) => {
  const mock = await setup(page, JUMIA_ON);
  await signIn(page); await page.setViewportSize({ width: 1440, height: 1000 });
  await openPage(page);
  await enterJumia(page);
  await page.getByRole('button', { name: 'اسحب منتجات جوميا', exact: true }).click();
  const rows = page.locator('#pg-thirdparty .thp-products tbody tr');
  await expect(rows).toHaveCount(3);
  // the row for review is confirmed by hand, then the shop is pulled again
  await rows.filter({ hasText: 'محتاجة مراجعة' }).first().getByRole('button', { name: 'قارن', exact: true }).click();
  const pop = page.locator('.modal').filter({ has: page.locator('.thp-compare') });
  await pop.getByRole('button', { name: 'أكّد المطابقة', exact: true }).click();
  await expect(pop).toHaveCount(0);
  await page.getByRole('button', { name: 'اسحب منتجات جوميا' }).click();
  await expect(rows).toHaveCount(3);
  const row = mock.tp.products.find((p) => p.channel_ref === 'v-9002');
  expect([row.state, row.method]).toEqual(['matched', 'manual']); // the member's decision, not the rule's «review / name»
  expect(row.confirmed_at).toBeTruthy();
  expect(mock.unhandled).toEqual([]);
});

// the «اربط بمنتج» popup on the three sizes (review T2-v2 H7): the register's own search finds a product, and a variable product asks
// which variation — the page never reads `raw` itself, and a row of the shop is never linked to a product that is not ours
for (const S of [{ name: 'desktop 1440', viewport: { width: 1440, height: 1000 } },
  { name: 'tablet 820', viewport: { width: 820, height: 1180 }, touch: true },
  { name: 'phone 390', viewport: { width: 390, height: 844 }, touch: true }]) {
  test.describe('اربط بمنتج · ' + S.name, () => {
    test.use({ viewport: S.viewport, hasTouch: !!S.touch, isMobile: !!S.touch });
    test('the picker finds a product by name and asks for its variation', async ({ page }) => {
      test.setTimeout(180000);
      const mock = await setup(page, JUMIA_ON);
      // a variable product of ours and its variations, as the mirror keeps them (type 'variation', the parent in raw.parent_id): one live,
      // one trashed — the trashed one is never offered (review T2-v3: v3's page compared the type to 'variable', the register says
      // 'Variable', so a variable product was linked with no variation at all)
      const base = mock.products.find((x) => x.id === 9001);
      mock.products.push({ ...base, id: 9301, sku: 'IBT-LAMP-01', name: 'Bamboo Lamp', type: 'variable', translation_ids: { en: 9301 }, raw: { id: 9301 } },
        { ...base, id: 9302, sku: 'IBT-LAMP-01-RED', name: 'Bamboo Lamp - Red', type: 'variation', translation_ids: { en: 9302 }, raw: { id: 9302, parent_id: 9301 } },
        { ...base, id: 9303, sku: 'IBT-LAMP-01-OLD', name: 'Bamboo Lamp - Old', type: 'variation', status: 'trash', translation_ids: { en: 9303 }, raw: { id: 9303, parent_id: 9301 } });
      await signIn(page); await openPage(page); await enterJumia(page);
      await page.getByRole('button', { name: 'اسحب منتجات جوميا', exact: true }).click();
      const rows = page.locator('#pg-thirdparty .thp-products tbody tr');
      await expect(rows).toHaveCount(3);
      await rows.filter({ hasText: 'مش لاقيينه' }).first().getByRole('button', { name: 'قارن', exact: true }).click();
      const pop = page.locator('.modal').filter({ has: page.locator('.thp-compare') });
      await pop.getByRole('button', { name: 'اربط بمنتج', exact: true }).click();
      const pick = page.locator('.modal').filter({ has: page.locator('.thp-pick') });
      await expect(pick).toBeVisible();
      // the words in another order than the name (the register's search, word by word) find it, by its name with its facts under it
      await pick.getByRole('searchbox').fill('lamp bamboo');
      const first = pick.locator('.thp-pick-row').first();
      await expect(first).toContainText('Bamboo Lamp'); await expect(first).toContainText('IBT-LAMP-01');
      await first.click();
      // a variable product: «التركيبة» appears with its live variation only, and «اربط» waits for it
      await expect(pick.getByText('التركيبة')).toBeVisible();
      await expect(pick.locator('.thp-pick-row').filter({ hasText: 'IBT-LAMP-01-OLD' })).toHaveCount(0);
      await pick.getByRole('button', { name: 'اربط', exact: true }).click();
      await expect(page.locator('.toast.show')).toContainText('اختار التركيبة الأول');
      expect(mock.tp.writes.filter((w) => w.fn === 'tp_product_link_ref')).toEqual([]);
      await pick.locator('.thp-pick-row').filter({ hasText: 'IBT-LAMP-01-RED' }).click();
      await pick.getByRole('button', { name: 'اربط', exact: true }).click();
      await expect(pick).toHaveCount(0);
      expect(mock.tp.writes.filter((w) => w.fn === 'tp_product_link_ref').map((w) => [w.args.p_product, w.args.p_variation])).toEqual([[9301, '9302']]);
      expect(mock.unhandled).toEqual([]);
    });
  });
}
