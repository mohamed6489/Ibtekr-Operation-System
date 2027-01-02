import { test, expect } from '@playwright/test';
import { LIVE, signIn, walk, setup } from './tour-walk.mjs';
import { seedDesign } from './design-site.mjs';

// «المعلم الذكي» بيعرف السيستم كله (Safwat 6 Dec — docs/superpowers/plans/2026-12-06-teacher-everything.md decision 5): the admin opens
// every page of the side menu (and «ملفي») and every tab and sub-tab in it, as a member would; on every screen
//   · every card's title (IBTeachMap.screen() — the kit's titles, never a popup's / a table's / an empty state's) is in the map, and
//   · every card of the map there (without `cond`) is found on the screen (IBTeachMap.find),
//   · and the same for the action buttons (phase 3 — IBTeachMap.screen().buttons, the kit's shared ones apart),
// so a new card, a renamed one or a new tab turns this red until its line is in app/js/pages/teach-map-data.js. Mock only.
test.beforeEach(() => { test.skip(LIVE, 'the mocked Supabase only'); });

// the screen settles (two equal reads in a row) — the pages draw their data a moment after the tab opens
async function settled(page) {
  let last = ''; let s = null;
  for (let i = 0; i < 24; i += 1) {
    s = await page.evaluate(() => window.IBTeachMap.screen());
    const k = JSON.stringify(s); if (k === last && s.cards.length) return s; last = k; await page.waitForTimeout(300);
  }
  return s;
}
// the screen against the map: the tab / sub-tab known, every title known, every card of the map here found
const compare = (page, pid) => page.evaluate((pid) => {
  const M = window.IBTeachMap; const k = M._key; const s = M.screen(); const E = M.entries();
  const pageE = M.get('p:' + pid);
  const tabE = s.tab ? E.find((e) => e.kind === 'tab' && e.page === pid && k(e.name) === k(s.tab)) : null;
  const subE = s.sub && tabE ? E.find((e) => e.kind === 'sub' && e.parent === tabE.id && k(e.name) === k(s.sub)) : null;
  const owners = [pageE && pageE.id, tabE && tabE.id, subE && subE.id].filter(Boolean);
  const here = E.filter((e) => e.kind === 'card' && e.page === pid && (owners.includes(e.parent) || (e.part && owners.includes((M.get(e.parent) || {}).parent))));
  const names = new Set(here.map((e) => k(e.on || e.name)));
  const self = new Set([pageE && pageE.name, s.tab, s.sub].filter(Boolean).map(k)); // a title repeating the tab's own name is the tab
  // phase 3 (decision 7): the page's action buttons — the page's own (on every tab), the tab's and the sub-tab's; the kit's shared ones apart
  const bk = M._bkey; const btns = E.filter((e) => e.kind === 'button' && e.page === pid && owners.includes(e.parent));
  // a card the map finds by a selector (the orders page's toolbar, the AI page's head) names a control of the page — on any of its tabs
  const bnames = new Set(btns.concat(E.filter((e) => e.kind === 'card' && e.sel && e.page === pid)).flatMap((e) => [e.on || e.name].concat(e.also || []).map(bk)));
  return { tab: s.tab, sub: s.sub,
    unknownB: (s.buttons || []).filter((n) => !bnames.has(bk(n))), notFoundB: btns.filter((e) => !e.cond && !M.find(e.id)).map((e) => e.name),
    noTab: !!s.tab && !tabE, noSub: !!(s.sub && tabE && !tabE.anySub && !subE),
    unknown: s.cards.filter((n) => !names.has(k(n)) && !self.has(k(n))),
    notFound: here.filter((e) => !e.cond && !e.part && !M.find(e.id)).map((e) => e.name) };
}, pid);
// the page's tab lists now (the first = its tabs, the second = the open tab's sub-tabs)
const lists = (page) => page.evaluate(() => {
  const vis = (e) => { if (!e || !e.isConnected) return false; const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 && getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden'; };
  const main = [...document.querySelectorAll('main.content')].find(vis); const o = document.getElementById('orders');
  const roots = (main ? [main] : []).concat(o && o.shadowRoot && vis(o) ? [o.shadowRoot] : []);
  const SKIP = '.drawer, .scrim, .modal, .menu, .ai-panel, [role=dialog], .sidebar, .topbar, .empty, [data-teach-skip], .ibt-tip, .tch-card';
  return roots.flatMap((r) => [...r.querySelectorAll('[role=tablist]')]).filter(vis).filter((l) => !l.closest(SKIP))
    .map((l) => [...l.querySelectorAll('[role=tab]')].filter(vis).map((t) => window.IBTeachMap._shape([...t.childNodes].map((n) => (n.nodeType === 3 ? n.textContent : n.nodeType === 1 && !n.matches('.cnt, .badge, small, svg, .ic') ? n.textContent : '')).join(' ').replace(/\s+/g, ' ').trim()).replace(/\s*#$/, '').trim()));
});
const clickTab = (page, i, name) => page.evaluate(([i, name]) => {
  const vis = (e) => { if (!e || !e.isConnected) return false; const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1; };
  const main = [...document.querySelectorAll('main.content')].find(vis); const o = document.getElementById('orders');
  const roots = (main ? [main] : []).concat(o && o.shadowRoot && vis(o) ? [o.shadowRoot] : []);
  const SKIP = '.drawer, .scrim, .modal, .menu, .ai-panel, [role=dialog], .sidebar, .topbar, .empty, [data-teach-skip], .ibt-tip, .tch-card';
  const L = roots.flatMap((r) => [...r.querySelectorAll('[role=tablist]')]).filter(vis).filter((l) => !l.closest(SKIP))[i];
  const k = window.IBTeachMap._key;
  const b = L && [...L.querySelectorAll('[role=tab]')].filter(vis).find((t) => k(t.textContent).replace(/\s*#$/, '').replace(/\s*\d+$/, '').trim() === k(name) || k(window.IBTeachMap._shape(t.textContent)).replace(/\s*#$/, '').trim() === k(name));
  if (b) b.click(); return !!b;
}, [i, name]);
async function open(page, pid) {
  if (pid === 'profile') { await page.evaluate(() => { location.hash = 'profile'; }); await expect(page.locator('#pg-profile')).toBeVisible(); return; }
  await page.locator('.sidebar .nav-item[data-page="' + pid + '"]').click();
  await expect(page.locator('.sidebar .nav-item[data-page="' + pid + '"]')).toHaveAttribute('aria-current', 'page');
}
// one page: every tab, every sub-tab — what doesn't match the map, by place
async function pageReport(page, pid) {
  await open(page, pid); await page.waitForTimeout(600);
  const out = [];
  const check = async (where) => { await settled(page); const r = await compare(page, pid);
    if (r.noTab) out.push(where + ': the tab «' + r.tab + '» is not in the map');
    if (r.noSub) out.push(where + ': the sub-tab «' + r.sub + '» is not in the map');
    if (r.unknown.length) out.push(where + ': on the screen, not in the map — ' + r.unknown.map((x) => '«' + x + '»').join(' '));
    if (r.notFound.length) out.push(where + ': in the map, not on the screen — ' + r.notFound.map((x) => '«' + x + '»').join(' '));
    if (r.unknownB.length) out.push(where + ': a button on the screen, not in the map — ' + r.unknownB.map((x) => '«' + x + '»').join(' '));
    if (r.notFoundB.length) out.push(where + ': a button in the map, not on the screen — ' + r.notFoundB.map((x) => '«' + x + '»').join(' '));
    return r; };
  const L0 = (await lists(page))[0];
  if (!L0) { await check(pid); return out; }
  const added = pid !== 'ai' ? [] : await page.evaluate(() => { const A = window.IBMarketing && window.IBMarketing.agentsNow ? window.IBMarketing.agentsNow() || [] : []; return A.filter((a) => !a.builtin).map((a) => a.name); });
  for (const t of L0.filter((x) => !added.includes(x))) {
    if (!(await clickTab(page, 0, t))) { out.push(pid + ' › ' + t + ': the tab could not be opened'); continue; }
    await page.waitForTimeout(500);
    const r = await check(pid + ' › ' + t);
    const L1 = (await lists(page))[1];
    const tabE = await page.evaluate(([pid, t]) => { const M = window.IBTeachMap; const e = M.entries().find((x) => x.kind === 'tab' && x.page === pid && M._key(x.name) === M._key(t)); return e ? { anySub: e.anySub } : null; }, [pid, r.tab || t]);
    if (L1 && !(tabE && tabE.anySub)) {
      for (const s of L1) { if (!(await clickTab(page, 1, s))) continue; await page.waitForTimeout(400); await check(pid + ' › ' + t + ' › ' + s); }
      await clickTab(page, 1, L1[0]);
    }
  }
  return out;
}
const GROUPS = [['dashboard', 'orders', 'vendors'], ['portal', 'accounts', 'inventory', 'thirdparty'], ['products', 'bundles', 'design', 'cs', 'autoreply'], ['tickets', 'reports', 'seller'], ['marketing', 'shop', 'imagine', 'ai', 'hr'], ['settings', 'profile']];
test('every page of the menu is in the map — the pages themselves', async ({ page }) => {
  await setup(page); await signIn(page); await page.setViewportSize({ width: 1440, height: 1000 });
  const menu = await page.evaluate(() => [...document.querySelectorAll('.sidebar .nav-item[data-page]')].map((b) => b.dataset.page));
  const mapped = await page.evaluate(() => window.IBTeachMap.entries().filter((e) => e.kind === 'page').map((e) => e.page));
  expect(menu.filter((p) => !mapped.includes(p))).toEqual([]);
  expect(GROUPS.flat().slice().sort()).toEqual(menu.concat(['profile']).sort()); // a new page joins a group below
});
for (const G of GROUPS) {
  test('every tab and card on the screen is in the map, every card of the map is on the screen — ' + G.join(' · '), async ({ page }) => {
    test.setTimeout(360000);
    const mock = await setup(page); if (G.includes('design')) await seedDesign(page, mock); await signIn(page); await page.setViewportSize({ width: 1440, height: 1000 });
    const res = []; for (const pid of G) res.push(...(await pageReport(page, pid)));
    expect(res, res.join('\n')).toEqual([]);
    expect(mock.unhandled).toEqual([]);
  });
}

// the bar on top: its things are found; «وريني على الشاشة» walks to a sample of places (the page, its tab, its sub-tab, the card) to the end
test('the bar on top is in the map; «وريني على الشاشة» walks to a card, a tab, a sub-tab, «ملفي», the bar and a settings section', async ({ page }) => {
  test.setTimeout(300000);
  const mock = await setup(page); await signIn(page); await page.setViewportSize({ width: 1440, height: 1000 });
  const bar = await page.evaluate(() => { const M = window.IBTeachMap; return M.entries().filter((e) => e.page === 'header' && e.kind === 'card' && !e.cond && !M.find(e.id)).map((e) => e.name); });
  expect(bar).toEqual([]);
  const ids = await page.evaluate(() => { const M = window.IBTeachMap; const one = (name, page) => { const e = M.named(name).find((x) => !page || x.page === page); return e ? e.id : null; };
    return [one('الحساب الفعلي', 'dashboard'), one('تقارير الطلبات', 'reports'), one('التقييم الربع سنوي', 'hr'), one('التحقق بخطوتين', 'profile'), one('الجرس', 'header'),
      one('العائد الحقيقي (MER)', 'marketing'), one('مستني موافقة', 'autoreply'), one('المخزن', 'settings'),
      one('تحويل المرتبات', 'hr'), one('مزامنة مع الموقع', 'orders')]; }); // phase 3: a page's button (the orders page's in its own root)
  expect(ids.every(Boolean), JSON.stringify(ids)).toBe(true);
  const res = {}; for (const id of ids) res[id] = await walk(page, 'place:' + id);
  res['all:' + ids[1]] = await walk(page, 'place:' + ids[1] + '/all'); // «اشرحلي التاب كله» — card by card
  expect(Object.entries(res).filter(([, v]) => v !== 'ok'), JSON.stringify(res, null, 1)).toEqual([]);
  expect(mock.unhandled).toEqual([]);
});

// the answer: «يعني إيه / فين / بيعمل إيه» + a name = a card in the chat (the place, the words, «وريني على الشاشة»); a numbers question stays the engine's
test('the answer in the header\'s «المدير العام» and in the teacher\'s chat — the place, the words, the live walk; «كام …» is not the teacher\'s', async ({ page }) => {
  test.setTimeout(120000);
  const mock = await setup(page); await signIn(page); await page.setViewportSize({ width: 1440, height: 1000 });
  await page.locator('.ai-btn').click(); await expect(page.locator('.ai-panel')).toBeVisible();
  // «يعني إيه» = the system's word: its meaning and the places that show it
  await page.locator('.ai-panel textarea, .ai-panel input[type=text]').first().fill('يعني إيه قابل للتأخير؟'); await page.keyboard.press('Enter');
  const word = page.locator('.ai-panel [data-tch-place]').last();
  await expect(word).toBeVisible(); await expect(word).toContainText('بتلاقيه في'); await expect(word.locator('[data-tch-go]').first()).toBeVisible();
  // «فين» = the place: on the page the member is on first (the dashboard's card), the others under «كمان موجود في»; the words, «وريني على الشاشة»
  await page.locator('.ai-panel textarea, .ai-panel input[type=text]').first().fill('فين الحساب الفعلي؟'); await page.keyboard.press('Enter');
  const card = page.locator('.ai-panel [data-tch-place]').last();
  await expect(card).toBeVisible(); await expect(card.locator('[data-tch-path]')).toContainText('لوحة التحكم');
  await expect(card).toContainText('كمان موجود في'); await expect(card.locator('[data-tch-go]', { hasText: 'الحسابات' }).first()).toBeVisible();
  await expect(card.locator('[data-tch-txt]')).not.toBeEmpty();
  await card.locator('[data-tch-show]').click(); // «وريني على الشاشة» — the live walk, the member presses
  await expect(page.locator('.ibt-tip')).toBeVisible(); await page.keyboard.press('Escape');
  // phase 3: «الزرار … بيعمل إيه» = the button's card (its place, its words); a kit button = its words and the other places of its name
  if (!(await page.locator('.ai-panel').isVisible())) await page.locator('.ai-btn').click();
  await page.locator('.ai-panel textarea, .ai-panel input[type=text]').first().fill('زرار تحويل المرتبات بيعمل إيه؟'); await page.keyboard.press('Enter');
  const bcard = page.locator('.ai-panel [data-tch-place]').last(); await expect(bcard.locator('[data-tch-path]')).toContainText('المرتبات');
  await expect(bcard.locator('[data-tch-txt]')).toContainText('مصروف «المرتبات»'); await expect(bcard.locator('[data-tch-show]')).toBeVisible();
  await page.locator('.ai-panel textarea, .ai-panel input[type=text]').first().fill('زرار الملفات بيعمل إيه؟'); await page.keyboard.press('Enter');
  const kcard = page.locator('.ai-panel [data-tch-place]').last(); await expect(kcard.locator('[data-tch-txt]')).toContainText('تصدير'); await expect(kcard.locator('[data-tch-show]')).toHaveCount(0);
  if (!(await page.locator('.ai-panel').isVisible())) await page.locator('.ai-btn').click();
  await page.locator('.ai-panel textarea, .ai-panel input[type=text]').first().fill('فين الحساب الفعلي؟'); await page.keyboard.press('Enter');
  await page.locator('.ai-panel [data-tch-place]').last().locator('[data-tch-show]').click();
  await expect(page.locator('.ibt-tip')).toBeVisible(); await page.keyboard.press('Escape');
  // a numbers question goes on to the engine as before — no place card
  if (!(await page.locator('.ai-panel').isVisible())) await page.locator('.ai-btn').click();
  const before = await page.locator('.ai-panel [data-tch-place]').count();
  await page.locator('.ai-panel textarea, .ai-panel input[type=text]').first().fill('كام أوردر متأخر؟'); await page.keyboard.press('Enter');
  await page.waitForTimeout(800); expect(await page.locator('.ai-panel [data-tch-place]').count()).toBe(before);
  await page.keyboard.press('Escape');
  // the teacher's own chat
  await page.evaluate(() => { location.hash = 'ai-teacher'; }); await expect(page.locator('#pg-ai #mk-ask')).toBeVisible();
  await page.locator('#pg-ai #mk-ask').fill('فين كشف المرتبات؟'); await page.locator('#pg-ai [data-mk-ask]').click();
  const c2 = page.locator('#pg-ai [data-tch-place]').last(); await expect(c2).toBeVisible();
  await expect(c2.locator('[data-tch-path]')).toContainText('الموارد البشرية'); await expect(c2.locator('[data-tch-path]')).toContainText('المرتبات');
  // «اشرحلي السيستم» = the pages, each with its tabs
  await page.locator('#pg-ai #mk-ask').fill('اشرحلي السيستم'); await page.locator('#pg-ai [data-mk-ask]').click();
  await expect(page.locator('#pg-ai [data-tch-map]').last()).toBeVisible();
  // another assistant hands a place question to the teacher
  await page.evaluate(() => { location.hash = 'ai-stock'; }); await expect(page.locator('#pg-ai #mk-ask')).toBeVisible();
  await page.locator('#pg-ai #mk-ask').fill('يعني إيه طلب السحب؟'); await page.locator('#pg-ai [data-mk-ask]').click();
  const go = page.locator('#pg-ai [data-mk-handoff="teacher"] [data-mk-handoff-go]'); await expect(go).toBeVisible(); await go.click();
  await expect(page).toHaveURL(/#ai-teacher/); await expect(page.locator('#pg-ai [data-tch-place]').last()).toBeVisible();
  const calls = (mock.mkt && mock.mkt.calls ? mock.mkt.calls : []).filter((c) => c.fn === 'ai-content'); expect(calls.length).toBe(0);
  expect(mock.unhandled).toEqual([]);
});
