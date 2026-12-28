import { test, expect } from '@playwright/test';
import { LIVE, signIn, walk, setup } from './tour-walk.mjs';

// Safwat 1 Dec — phase 5 (docs/requests/2026-12-01/prompt-2026-12-01.md «المعلم الذكي يشرح الإعدادات»;
// docs/superpowers/plans/2026-12-01-dec1-requests.md phase 5): the teacher explains every section of the settings page. His settings
// suggestions are split as the page is (its tabs, its cards — the same names, the same order); each one opens, its steps are the
// screen's (every thing it rings is there, every name it quotes is on the screen), its «افتح المكان في الإعدادات» lands on the place
// and marks it — nothing pressed, nothing saved; a member with no right to the settings is told he needs the admin. Mock only.
const OPS = 'ops.dev@ibtekr.local';
test.beforeEach(() => { test.skip(LIVE, 'the mocked Supabase only'); });
const writesOf = (mock) => JSON.stringify([mock.st && mock.st.writes, mock.hr && mock.hr.writes, mock.mkt && mock.mkt.writes].map((x) => (x || []).length));
const settingsIds = (page) => page.evaluate(() => window.IBTourSteps.settingsMap().flatMap((g) => g.sections.flatMap((s) => s.tours)));

test('the teacher\'s settings suggestions = the settings page\'s own split: its four tabs, each tab\'s cards, the same names in the same order', async ({ page }) => {
  await setup(page); await signIn(page);
  // the page: each tab of the hub and the cards under it
  await page.evaluate(() => { location.hash = 'settings'; }); await expect(page.locator('[data-set-jump]')).toBeVisible();
  const tabs = await page.locator('[data-set-jump-to]').evaluateAll((L) => L.map((t) => t.getAttribute('data-set-jump-to')));
  const hub = [];
  for (const g of tabs) { await page.locator('[data-set-jump-to="' + g + '"]').click(); await expect(page.locator('[data-set-group="' + g + '"]')).toBeVisible();
    hub.push({ group: g, sections: await page.locator('[data-set-card]').evaluateAll((L) => L.map((c) => ({ id: c.getAttribute('data-set-card'), name: c.querySelector('h3').textContent.trim() }))) }); }
  expect(tabs.length).toBe(4);
  // the teacher: his list in the chat
  await page.evaluate(() => { location.hash = 'ai-teacher'; });
  await page.locator('#pg-ai #mk-ask').fill('إزاي أظبط السيستم'); await page.locator('#pg-ai [data-mk-ask]').click();
  const menu = page.locator('#pg-ai [data-tch-menu]'); await expect(menu).toBeVisible();
  const shown = await menu.locator('[data-tch-set-grp]').evaluateAll((L) => L.map((g) => ({ group: g.getAttribute('data-tch-set-grp'), head: g.querySelector('small').textContent.trim(),
    sections: [...g.querySelectorAll('[data-tch-set-sec]')].map((s) => ({ id: s.getAttribute('data-tch-set-sec'), name: s.querySelector('.tch-set-name').textContent.trim(), chips: s.querySelectorAll('[data-tch-pick]').length })) })));
  expect(shown.map((g) => ({ group: g.group, sections: g.sections.map((s) => ({ id: s.id, name: s.name })) }))).toEqual(hub);
  for (const g of shown) { expect(g.head).toBe('الإعدادات › ' + g.group); for (const s of g.sections) expect(s.chips, s.name).toBeGreaterThan(0); } // every section is explained
  await expect(menu.locator('[data-tch-set-rest]')).toHaveCount(0); // the admin: nothing held back
  // the old one group of 21 chips and its three general ones are gone; a new assistant is the AI page's (not a setting)
  for (const id of ['add.setting', 'edit.setting', 'delete.setting']) await expect(menu.locator('[data-tch-pick="' + id + '"]')).toHaveCount(0);
  await expect(menu.locator('[data-tch-set] [data-tch-pick="add.ai"]')).toHaveCount(0);
  await expect(menu.locator('.tch-grp', { hasText: 'الذكاء الاصطناعي' }).locator('[data-tch-pick="add.ai"]')).toHaveCount(1);
});

test('every settings suggestion: its steps are the screen\'s — each thing it rings is there and each name it quotes is on the screen, to its end', async ({ page }) => {
  test.setTimeout(480000);
  const mock = await setup(page); await signIn(page);
  const only = process.env.TOUR_IDS ? process.env.TOUR_IDS.split(',') : null;
  const ids = (await settingsIds(page)).filter((id) => !only || only.includes(id));
  if (!only) expect(ids.length).toBe(51); // 51: content.gsc · report.build · report.who · report.off · report.whatsapp (0320 / 0324 — 27 Dec) · 46: «إزاي أجهّز صور المنتجات عشان نعرف المنتج من صورته» (23 Dec) · 45: «إزاي أحدد رقم التنبيه الافتراضي» (Safwat 22 Dec) · 44: «إزاي أظبط أدوات صور الكامبين» (phase ي2) · 39: «إزاي أرتّب أقسام الجرس» (Safwat 3 Dec) · 40: «إزاي أظبط الفيديو» (video tools ز2 decision 49) · 41: «إزاي أظبط الرد الآلي» (autoreply live phase 2) · 42: «إزاي أضيف رد سريع» (2026-12-06-teacher-everything.md phase 2) · 43: «إزاي أضيف رقم واتساب» (phase 2b)
  const res = {};
  for (const id of ids) res[id] = await walk(page, id, { names: true });
  expect(Object.entries(res).filter(([, v]) => v !== 'ok'), JSON.stringify(res, null, 1)).toEqual([]);
  expect(mock.unhandled).toEqual([]);
});

test('every settings suggestion: it opens in the chat, and «افتح المكان في الإعدادات» lands on its section (and its own tab) with the mark on a thing there — nothing pressed, nothing saved', async ({ page }) => {
  test.setTimeout(300000);
  const mock = await setup(page); await signIn(page);
  await page.evaluate(() => { location.hash = 'ai-teacher'; }); await expect(page.locator('#pg-ai #mk-ask')).toBeVisible();
  const map = await page.evaluate(() => window.IBTourSteps.settingsMap());
  const TAB_OF = { roles: 'الأدوار والصلاحيات', members: 'الأعضاء', prov: 'مصادر الذكاء', img: 'الصور', vid: 'الفيديو', agents: 'المساعدين', export: 'تصدير', danger: 'منطقة الخطر', social: 'وسائل السوشيال ميديا', wa: 'واتساب' };
  const before = writesOf(mock); const bad = [];
  for (const g of map) for (const s of g.sections) for (const id of s.tours) {
    const P = await page.evaluate((x) => { const p = window.IBTourSteps.placeOf(x); return p ? { sec: p.sec, sub: p.sub, label: p.label } : null; }, id);
    if (!P || P.sec !== s.id) { bad.push(id + ': no place in «' + s.name + '»'); continue; }
    expect(P.label).toBe('الإعدادات › ' + s.name);
    // the card in the chat (it opens): its title, its steps, its buttons
    const html = await page.evaluate((x) => { const c = window.IBTeacher.card(x); return c ? { steps: c.querySelectorAll('.tch-steps li').length, open: !!c.querySelector('[data-tch-open="' + x + '"]'), start: !!c.querySelector('[data-tch-start="' + x + '"]'), label: (c.querySelector('[data-tch-open]') || {}).textContent } : null; }, id);
    if (!html || html.steps < 2 || !html.open || !html.start || html.label !== 'افتح المكان في الإعدادات') { bad.push(id + ': card ' + JSON.stringify(html)); continue; }
    await page.evaluate(() => { location.hash = 'dashboard'; }); await page.waitForFunction(() => window.IBPages.current === 'dashboard');
    await page.evaluate((x) => window.IBTeacher.openPlace(x), id);
    try { await page.waitForFunction((x) => !!document.querySelector('[data-set-wrap="' + x.sec + '"]') && !!document.querySelector('[data-tch-spot="' + x.id + '"]'), { sec: s.id, id }, { timeout: 9000 }); }
    catch (e) { bad.push(id + ': the place did not open or nothing was marked (' + (await page.evaluate(() => location.hash)) + ')'); continue; }
    // its section — and its own tab where the page puts the tab in the address («الرد الآلي»'s: #settings-autoreply-quick)
    expect(await page.evaluate(() => location.hash)).toMatch(new RegExp('^#settings-' + s.id + '(-[a-z]+)?$'));
    // the mark sits on a thing of that page (the spot's box is the thing's, padded)
    // … and the member sees it: the thing is brought into the screen (the page may draw itself again under the scroll — looked at once more)
    try { await page.waitForFunction(() => { const sp = document.querySelector('[data-tch-spot]'); if (!sp) return false; const r = sp.getBoundingClientRect(); return r.width > 10 && r.bottom > 60 && r.top < window.innerHeight - 40; }, null, { timeout: 4000 }); }
    catch (e) { bad.push(id + ': the marked thing is not in the screen'); continue; }
    const on = await page.evaluate(() => { const sp = document.querySelector('[data-tch-spot]').getBoundingClientRect(); const y = Math.min(window.innerHeight - 4, Math.max(64, sp.top + Math.min(sp.height / 2, 24))); const el = document.elementFromPoint(sp.left + sp.width / 2, y);
      return { in: !!(el && el.closest('#pg-settings')), w: sp.width, h: sp.height, top: sp.top, popup: !!document.querySelector('.scrim'), tour: window.IBTour.running() }; });
    if (!on.in || on.w < 10 || on.h < 10) bad.push(id + ': the mark is not on the page ' + JSON.stringify(on));
    if (on.popup || on.tour) bad.push(id + ': something opened by itself ' + JSON.stringify(on));
    if (P.sub && TAB_OF[P.sub]) { const sel = await page.evaluate((label) => { const t = [...document.querySelectorAll('#pg-settings [role="tab"]')].find((x) => x.textContent.includes(label)); return t ? t.getAttribute('aria-selected') : null; }, TAB_OF[P.sub]);
      if (sel !== 'true') bad.push(id + ': the tab «' + TAB_OF[P.sub] + '» is not the open one'); }
    await page.evaluate(() => window.IBTeacher.unmark());
  }
  expect(bad, bad.join('\n')).toEqual([]);
  expect(writesOf(mock)).toBe(before); // the teacher wrote nothing
  expect(mock.unhandled).toEqual([]);
});

test('in the chat: «إزاي أضيف عطلة» starts its tour and its card has the place button — the press opens «الموارد البشرية» and marks «+ عطلة»; the member\'s own press dismisses the mark', async ({ page }) => {
  const mock = await setup(page); await signIn(page);
  await page.evaluate(() => { location.hash = 'ai-teacher'; });
  await page.locator('#pg-ai #mk-ask').fill('إزاي أضيف عطلة'); await page.locator('#pg-ai [data-mk-ask]').click();
  const card = page.locator('#pg-ai [data-tch-card="add.holiday"]'); await expect(card).toBeVisible();
  await expect(card).toContainText('شرح لايف: إزاي أضيف عطلة رسمية');
  await expect(card.locator('.tch-steps li').last()).toContainText('حفظ');
  await expect(page.locator('[data-tour-tip]')).toContainText('افتح «الإعدادات» من القايمة.'); // the live tour, as before
  await card.locator('[data-tch-open="add.holiday"]').click(); // the tour steps aside, the place opens
  await expect(page.locator('[data-tour-tip]')).toHaveCount(0);
  await expect(page.locator('[data-set-wrap="hr"]')).toBeVisible(); await expect(page).toHaveURL(/#settings-hr$/);
  const spot = page.locator('[data-tch-spot="add.holiday"]'); await expect(spot).toBeVisible(); await expect(spot).toContainText('هنا');
  // the mark sits on the button — looked at until the page has come to rest: the button is brought into the screen by a smooth scroll
  // and the mark follows it with a 150ms ease (.tch-spot), so two boxes read one after the other while the page was still moving
  // were 5–68px apart (the full run of 2 Dec; 8 of 120 on a busy machine)
  await expect(async () => {
    const [dx, dy] = await page.evaluate(() => { const mid = (q) => { const r = document.querySelector(q).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
      const a = mid('[data-tch-spot="add.holiday"]'); const b = mid('[data-hs-holiday]'); return [Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])]; });
    expect(dx).toBeLessThan(4); expect(dy).toBeLessThan(4);
  }).toPass({ timeout: 5000 });
  await expect(page.locator('.scrim')).toHaveCount(0); // nothing pressed: no popup
  await expect(page.locator('[data-hs-holiday]')).toBeInViewport(); // far down the page: brought into the screen
  await page.waitForTimeout(450); await page.locator('[data-hs-holiday]').click(); // his own press
  await expect(spot).toHaveCount(0); await expect(page.locator('.scrim .modal')).toBeVisible();
  expect((mock.hr.writes || []).length).toBe(0);
});

test('a member who is not the admin: his list holds the quick actions only and says the rest is the admin\'s; «إزاي أضيف تنبيه» = «محتاج الأدمن» — no tour, no place button; the header assistant keeps its panel', async ({ page }) => {
  await setup(page); await signIn(page, OPS);
  await page.evaluate(() => { location.hash = 'ai-teacher'; });
  await page.locator('#pg-ai #mk-ask').fill('عايز أتعلم'); await page.locator('#pg-ai [data-mk-ask]').click();
  const menu = page.locator('#pg-ai [data-tch-menu]'); await expect(menu).toBeVisible();
  expect(await menu.locator('[data-tch-set-sec]').evaluateAll((L) => L.map((s) => s.getAttribute('data-tch-set-sec')))).toEqual(['quick']);
  await expect(menu.locator('[data-tch-set-grp]')).toHaveAttribute('data-tch-set-grp', 'الربط والأدوات');
  await expect(menu.locator('[data-tch-set-rest]')).toContainText('باقي الإعدادات بيعدّلها الأدمن بس');
  await expect(menu.locator('[data-tch-pick="add.product"]')).toHaveCount(1); // the rest of the system as before
  // a settings thing asked by name
  await page.locator('#pg-ai #mk-ask').fill('إزاي أضيف تنبيه'); await page.locator('#pg-ai [data-mk-ask]').click();
  const need = page.locator('#pg-ai [data-tch-card="add.alert"]'); await expect(need).toBeVisible();
  await expect(need).toHaveAttribute('data-tch-need', 'admin');
  await expect(need).toContainText('ده بيتعمل من «الإعدادات › التنبيهات» — والإعدادات بيعدّلها الأدمن بس. محتاج الأدمن');
  await expect(need.locator('[data-tch-start], [data-tch-open]')).toHaveCount(0);
  await expect(page.locator('#pg-ai .mk-msg', { hasText: 'ده من الإعدادات — والإعدادات بيعدّلها الأدمن بس:' }).last()).toBeVisible();
  expect(await page.evaluate(() => window.IBTour.running())).toBe(null); await expect(page.locator('[data-tour-tip]')).toHaveCount(0);
  expect(await page.evaluate(() => window.IBTour.start('add.alert'))).toBe(false); // the engine itself refuses
  // his own: a quick action — the tour runs, the place is the header's button
  await page.locator('#pg-ai #mk-ask').fill('إزاي أضيف إجراء سريع'); await page.locator('#pg-ai [data-mk-ask]').click();
  const mine = page.locator('#pg-ai [data-tch-card="add.quick"]'); await expect(mine).toBeVisible();
  await expect(page.locator('[data-tour-tip]')).toContainText('إجراءات سريعة'); await page.keyboard.press('Escape');
  await expect(mine.locator('[data-tch-open="add.quick"]')).toHaveText('علّملي على المكان');
  await mine.locator('[data-tch-open="add.quick"]').click();
  await expect(page.locator('[data-tch-spot="add.quick"]')).toBeVisible(); await expect(page).toHaveURL(/#ai-teacher/); // no settings page for him
  await page.evaluate(() => window.IBTeacher.unmark());
  // the header's «المدير العام»
  await page.evaluate(() => { location.hash = 'dashboard'; }); await page.locator('.ai-btn').click(); const panel = page.locator('.ai-panel'); await expect(panel).toBeVisible();
  // the popup opens on the last assistant talked to — the teacher here (2026-12-02-ai-tabs.md decision 3): the manager's own tab
  await panel.locator('[data-ai-tabs] [data-ai-tab="manager"]').click(); await expect(panel).toHaveAttribute('data-ai-tab', 'manager');
  await panel.locator('textarea, input[type="text"]').first().fill('إزاي أعدّل دور'); await panel.locator('textarea, input[type="text"]').first().press('Enter'); await expect(panel.locator('[data-tch-card="edit.role"][data-tch-need="admin"]')).toBeVisible();
  await expect(panel).toBeVisible(); await expect(panel).toContainText('ده من الإعدادات — والإعدادات بيعدّلها الأدمن بس:');
  expect(await page.evaluate(() => window.IBTour.running())).toBe(null);
});

test('a look step: the ring on the card the screen names, «التالي» moves on, a press inside it does not; «حفظ» is asked for only when something changed', async ({ page }) => {
  await setup(page); await signIn(page);
  await page.evaluate(() => window.IBTour.start('set.inventory'));
  const tip = page.locator('[data-tour-tip]');
  for (const t of ['افتح «الإعدادات» من القايمة.', 'افتح تاب «التشغيل».', 'اضغط «تفاصيل» على «المخزن».']) { await expect(tip).toContainText(t); await page.evaluate(() => window.IBTour._test.el().click()); }
  await expect(tip).toContainText('كارت «الأماكن»'); await expect(tip.locator('[data-tour-next]')).toBeVisible();
  await tip.locator('[data-tour-next]').click();
  await expect(tip).toContainText('كارت «السحب من المخزن»: مفتاح «السحب التلقائي»');
  const ring = await page.locator('[data-tour-hole]').boundingBox(); const cardBox = await page.locator('#pg-settings .card', { hasText: 'السحب من المخزن' }).first().boundingBox();
  expect(Math.abs(ring.x - (cardBox.x - 6))).toBeLessThan(3); expect(Math.abs(ring.width - (cardBox.width + 12))).toBeLessThan(3);
  await page.locator('[data-inv-settings] [role="switch"]').first().click(); // his own change, inside the ring: the step stays
  await expect(tip).toContainText('كارت «السحب من المخزن»'); await expect(page.locator('[data-set-dirty]')).toBeVisible();
  await tip.locator('[data-tour-next]').click(); await tip.locator('[data-tour-next]').click(); await expect(tip).toContainText('كارت «المرتجع»');
  await tip.locator('[data-tour-next]').click();
  await expect(tip).toContainText('اضغط «حفظ» فوق'); // something changed: the save is the last step — his own press
  expect(await page.evaluate(() => window.IBTour._test.el().hasAttribute('data-set-save'))).toBe(true);
  await page.evaluate(() => window.IBTour.stop());
});

test('a phone (390): the settings suggestions stack under their section names inside the screen; the place button opens the section and the mark shows', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); await setup(page); await signIn(page);
  await page.evaluate(() => { location.hash = 'ai-teacher'; });
  await page.locator('#pg-ai #mk-ask').fill('عايز أتعلم'); await page.locator('#pg-ai [data-mk-ask]').click();
  const menu = page.locator('#pg-ai [data-tch-menu]'); await expect(menu).toBeVisible();
  const fit = await menu.evaluate((m) => { const r = m.getBoundingClientRect(); const wide = [...m.querySelectorAll('.tch-set-sec, .tch-chip')].filter((x) => { const b = x.getBoundingClientRect(); return b.right > window.innerWidth + 1 || b.left < -1; }).length;
    const spill = [...m.querySelectorAll('.tch-chip')].filter((c) => c.scrollHeight > c.clientHeight + 2 || c.scrollWidth > c.clientWidth + 2).length; // a long suggestion wraps inside its own pill
    const s = m.querySelector('.tch-set-sec'); return { w: r.width, wide, spill, cols: getComputedStyle(s).gridTemplateColumns.split(' ').length, scroll: document.documentElement.scrollWidth - window.innerWidth }; });
  expect(fit.wide).toBe(0); expect(fit.spill).toBe(0); expect(fit.cols).toBe(1); expect(fit.scroll).toBeLessThanOrEqual(1);
  await menu.locator('[data-tch-pick="set.security"]').click();
  const card = page.locator('#pg-ai [data-tch-card="set.security"]'); await expect(card).toBeVisible(); await page.keyboard.press('Escape'); await page.evaluate(() => window.IBTour.stop());
  await card.locator('[data-tch-open="set.security"]').click();
  await expect(page.locator('[data-set-wrap="security"]')).toBeVisible();
  const spot = page.locator('[data-tch-spot="set.security"]'); await expect(spot).toBeVisible();
  const b = await spot.boundingBox(); expect(b.x).toBeGreaterThanOrEqual(-8); expect(b.x + b.width).toBeLessThanOrEqual(398);
});
