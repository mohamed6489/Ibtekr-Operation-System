import { test, expect } from '@playwright/test';
import { LIVE, signIn, walk, setup, MORE_2B, seed2b, seedReport } from './tour-walk.mjs';

// «المعلم الذكي» (docs/superpowers/plans/2026-11-28-teacher.md, and to the very end — 2026-11-30-teacher-to-the-end.md): every tour walks
// from the dashboard to its real end on the admin's system — each step's thing is on the screen and doing it brings the next (the test
// does what the member would: presses, types in a field the tour rings, ticks rows). A form is walked field by field to its own button;
// the test stops there (the save itself is each page's own tested behavior — teacher.spec walks a few to «خلصنا ✓»). Mock only.
test.beforeEach(() => { test.skip(LIVE, 'the mocked Supabase only'); });
// the tours in groups (each a sign-in of its own — one long walk took too long for one test)
const GROUPS = [['the products, their bulk bar and the categories (28 Dec: «الطقم (عرض مجمّع)» — B2)', /^(add|edit|delete)\.(product|category|bundle)$|^bulk\./],
  ['the makers, their brands, their accounts and the money', /^(add|edit|delete)\.(maker|brand|money)$|^(settle\.maker|approve\.withdraw|reject\.withdraw)$/],
  ['the team, the orders and the sub-orders', /^(add|edit|delete)\.(member|order|sub)$/],
  ['the campaigns, the customers, the requests, the hub, the reports, a chat message deleted (19 Dec — 2026-12-19-chat-delete.md) and a product by its photo (23 Dec — 2026-12-23-product-photo-search.md)', /^(add|edit|delete)\.(design|customer|hr|lot)$|^report(\.|$)|^cs\.msg\.delete$|^photo\.|^legal\.|^plans\./, seedReport],
  ['the hub\'s count (22 Dec — 2026-12-22-count-add-piece.md: a piece found in a count, «إلغاء الجرد»)', /^count\./],
  ['«تخيّل» (2026-12-23-imagine.md decisions 35–36: a new design in its four steps, the buttons, the shoppers\' pictures, the page on / off)', /^imagine\./],
  // «البائع الذكي» (seller-words-0326-review §4-1/4-2 — 28 Dec): the words in one tab, an occasion that opens its own row, an offer's two dates
  ['«البائع الذكي» (0326: the words, an occasion, an offer)', /^seller\./],
  // the maker portal v2 phase 3: a maker's portal request decided, and who decides (the mock with one pending request)
  ['«بوابة المبتكرين» (2026-12-23-maker-portal-v2.md phase 3: a request decided, who decides)', /^portal\./, (mock) => { mock.portalRequests = [{ id: 21, vendor_id: mock.vendors[1].id, kind: 'lead', status: 'pending', summary: 'مدة التصنيع 12 يوم بدل 7', reply: null, created_at: '2026-12-22T10:00:00Z', decided_at: null, details: { from: 7, to: 12 } }]; return mock; }],
  // the tours' own examples («قسم السجاد» → «قسم المفروشات») have to exist in the mock, with products in them — the assistant reads its
  // names and its rows from the products store, so the mock's own products are moved into the two sections (no new rows: the store's
  // page is what the assistant reads, and a row added after the seed never reaches it)
  ['the products by words (26–27 Dec — «منتجات بالكلام»: a move, a draft, an add — the plan card and its two ways)', /^ai\.products\.(move|draft|add)$/, (mock) => {
    const T = '2026-12-01T00:00:00Z';
    mock.wooCategories = (mock.wooCategories || []).concat([
      { id: 31, name: 'السجاد', slug: 'carpets', parent_id: null, updated_at: T },
      { id: 32, name: 'المفروشات', slug: 'furnishings', parent_id: null, updated_at: T }]);
    const rows = mock.products || [];
    const put = (n, cat) => { if (rows[n]) rows[n] = { ...rows[n], category_ids: [cat] }; };
    put(0, 31); put(1, 32); put(2, 31); // two carpets to move, one furnishing to receive them
    return mock;
  }],
  // 0325 review #10: the blog's two tours (write and publish an article · add a category) join a group of their own
  ['the blog (27 Dec — 2026-12-27-blog.md: an article in two versions, its SEO review and publishing, and the categories)', /^blog\.(write|cats|bridge)$/],
  ['the customers\' segments and the WhatsApp campaigns (22 Dec — 2026-12-22-campaign-safety.md: a segment, a campaign to its confirmation, its stop, the sending\'s switch, its number, «إعدادات منع الحظر»)', /^(seg|camp)\./],
  ['the settings (1 Dec phase 5: a tour for every section — set.*, the holiday, the deposit rule, the paper … — and phase 2b\'s WhatsApp number)', /^(add|edit|delete)\.(integration|role|alert|list|ai|quick|teammate|holiday|leave|schedule|doc|deposit|kb|wa)$|^(set|wipe)\.|^content\.gsc$/],
  ['«الرد الآلي» (2026-12-06-teacher-everything.md phase 2: add a reply / an inquiry / a request, edit, delete, move, a sub-section, on / off, the bulk bar, «جرّب المحادثة», what it learned, a quick reply)', /^ar\./],
  // SF-022: the store panel's own tour — a draft of «التواصل», seeing it, then publishing it
  ['the store panel (SF-022: the shop itself — a draft, a preview, a publish)', /^shop\./],
  ['what came after the first tours (phase 2b: the orders\' quick filters and archive, a follow-up status, the subscriptions, a member\'s day by day, a salary\'s numbers, the bell, a custom report)', /^(ord|sub|bell)\.|^(maker\.label|hr\.log|hr\.payedit|report\.custom)$/, true]];
test('every tour belongs to one of the walks below', async ({ page }) => {
  await setup(page); await signIn(page);
  const ids = await page.evaluate(() => window.IBTourSteps.ids());
  expect(ids.filter((id) => !GROUPS.some(([, re]) => re.test(id)))).toEqual([]);
  expect(ids.length).toBeGreaterThanOrEqual(133); // 101 + phase 2b's 18 + the campaigns' 6 + the count's 2 (22 Dec) + the portal's 2 + the photo search's 2 + «تخيّل»'s 2 (23 Dec)
});
for (const [name, re, b2] of GROUPS) {
  test('every tour reaches its real end, step by step — ' + name, async ({ page }) => {
    test.setTimeout(300000);
    const mock = typeof b2 === 'function' ? b2(await setup(page)) : b2 ? seed2b(await setup(page, MORE_2B)) : await setup(page); await signIn(page); // phase 2b's own data (its walk alone)
    const only = process.env.TOUR_IDS ? process.env.TOUR_IDS.split(',') : null; // a debugging run: TOUR_IDS=bulk.brand,bulk.maker
    const ids = (await page.evaluate(() => window.IBTourSteps.ids())).filter((id) => re.test(id) && (!only || only.includes(id)));
    const res = {};
    for (const id of ids) res[id] = await walk(page, id);
    const bad = Object.entries(res).filter(([, v]) => v !== 'ok');
    expect(bad, JSON.stringify(res, null, 1)).toEqual([]);
    expect(mock.unhandled).toEqual([]);
  });
}
// The walk's own move between two tours (CI 1 Dec — «the makers…» timed out waiting for the dashboard): what the last tour left open
// is closed before the move. Here every hashchange reaches the page 300 ms late — the order a busy machine gives, the Escape (input)
// handled ahead of it: closed after the move, the maker's file wrote «#makers» back and the router never read «#dashboard».
test('between two tours: what the last one left open is closed before the move to the dashboard — a hashchange handled late still lands on it', async ({ page }) => {
  test.setTimeout(120000);
  await page.addInitScript(() => {
    window.addEventListener('hashchange', (e) => { if (!e.isTrusted) return; e.stopImmediatePropagation(); setTimeout(() => window.dispatchEvent(new HashChangeEvent('hashchange', { oldURL: e.oldURL, newURL: e.newURL })), 300); }, true);
  });
  const mock = await setup(page); await signIn(page);
  expect(await walk(page, 'edit.maker')).toBe('ok');
  // «تعديل مبتكر» ends in the maker's file: still open, the address the file's
  await expect(page.locator('.drawer')).toBeVisible(); expect(await page.evaluate(() => location.hash)).toMatch(/^#makers\/./);
  expect(await walk(page, 'delete.maker')).toBe('ok');
  expect(mock.unhandled).toEqual([]);
});
