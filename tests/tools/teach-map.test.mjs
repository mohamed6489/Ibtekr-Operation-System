import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadUmd } from '../helpers/load-umd.mjs';

// «المعلم الذكي» بيعرف السيستم كله (Safwat 6 Dec — docs/superpowers/plans/2026-12-06-teacher-everything.md decision 5): the map's own
// rules — every entry has its words, every «إزاي…» it names is a real tour, every word of the system points at real places, the settings
// come from the settings' own tours, and the question is a place / meaning question (a numbers question stays the engine's).
// tests/e2e/teach-map.spec.mjs compares it with the screen.
globalThis.IBHowTo = loadUmd(new URL('../../app/js/pages/how-to.js', import.meta.url));
const TS = loadUmd(new URL('../../app/js/pages/tour-steps.js', import.meta.url)); globalThis.IBTourSteps = TS;
const D = loadUmd(new URL('../../app/js/pages/teach-map-data.js', import.meta.url)); globalThis.IBTeachData = D;
const M = loadUmd(new URL('../../app/js/pages/teach-map.js', import.meta.url)); globalThis.IBTeachMap = M;
const MENU = ['dashboard', 'orders', 'vendors', 'portal', 'accounts', 'inventory', 'products', 'design', 'cs', 'autoreply', 'tickets', 'reports', 'marketing', 'imagine', 'ai', 'hr', 'settings'];

test('every page of the side menu, «ملفي» and the bar on top are in the map; every entry has its words', () => {
  const pages = M.entries().filter((e) => e.kind === 'page').map((e) => e.page);
  for (const p of MENU.concat(['profile', 'header'])) assert.ok(pages.includes(p), p);
  const E = M.entries();
  assert.ok(E.length > 600, 'the whole system: ' + E.length);
  assert.deepEqual(E.filter((e) => !String(e.text || '').trim()).map((e) => e.id), []);
  // a card's words are written, not a placeholder; no number that changes with the data («197 رد»)
  assert.deepEqual(E.filter((e) => /(^|[^\d])(?!100(?!\d))\d{3,}/.test(e.text)).map((e) => e.id + ': ' + e.text), []);
});

test('no card twice in one place; every «إزاي…» named is a real tour; every word of the system points at real places', () => {
  const dups = [];
  D.PAGES.forEach((p) => p.tabs.forEach((t) => { const seen = {};
    [].concat((t.cards || []).map((c) => ['', c]), ...(t.subs || []).map((s) => (s.cards || []).map((c) => [s.name, c]))).forEach(([s, c]) => {
      const k = s + '|' + M._key(c.on || c.name); if (seen[k]) dups.push(p.id + ' › ' + t.name + ' › ' + c.name); seen[k] = 1; }); }));
  assert.deepEqual(dups, []);
  const tours = new Set(TS.ids());
  assert.deepEqual(M.entries().flatMap((e) => (e.tours || []).filter((t) => !tours.has(t)).map((t) => e.id + ' → ' + t)), []);
  const terms = M.entries().filter((e) => e.kind === 'term');
  assert.ok(terms.length >= 15);
  assert.deepEqual(terms.flatMap((e) => (e.where || []).filter((w) => !M.get(w)).map((w) => e.name + ' → ' + w)), []);
  assert.ok(terms.every((e) => e.where.length), 'every word shows somewhere');
  assert.deepEqual(terms.flatMap((e) => e.where.filter((w) => !/^[ptc]:/.test(w)).map((w) => e.name + ' → ' + w)), [], 'a place, never another word');
});

test('the settings come from the settings\' own tours — their tabs, sections and cards by the same names', () => {
  const map = TS.settingsMap();
  const tabs = M.entries().filter((e) => e.kind === 'tab' && e.page === 'settings').map((e) => e.name);
  assert.deepEqual(tabs, map.map((g) => g.group));
  const secs = M.entries().filter((e) => e.kind === 'card' && e.page === 'settings' && !e.part);
  assert.equal(secs.length, map.reduce((n, g) => n + g.sections.length, 0));
  assert.ok(secs.every((e) => e.settings && e.tours.length), 'each section opens with «تفاصيل» and has its tour');
  const parts = M.entries().filter((e) => e.page === 'settings' && e.part);
  assert.ok(parts.length > 60, 'the sections\' cards: ' + parts.length);
  const q = M.entries().find((e) => e.page === 'settings' && e.part && e.name === 'الإجراءات السريعة');
  assert.ok(!q || q.path[0] === 'الإعدادات');
});

test('the question: a place or a meaning with a name from the map; «الصفحة دي» = here; «السيستم» = the list; numbers stay the engine\'s', () => {
  const at = (q) => { const r = M.detect(q); return r && r.id; };
  const path = (q) => (M.get(at(q)) || {}).path || [];
  assert.deepEqual(path('فين كشف المرتبات؟'), ['الموارد البشرية', 'المرتبات', 'مرتبات الشهر']);
  assert.deepEqual(path('يعني إيه العائد الحقيقي'), ['التسويق', 'نظرة عامة', 'العائد الحقيقي (MER)']); // the page's own first, the reports page's copy after
  assert.deepEqual(path('الجرس بيعمل إيه'), ['الشريط اللي فوق', 'الجرس']);
  assert.deepEqual(path('فين التحقق بخطوتين'), ['ملفي', 'بيانات العضو', 'التحقق بخطوتين']);
  assert.deepEqual(path('اشرحلي تقارير الطلبات'), ['التقارير', 'تقارير الطلبات']);
  assert.equal(at('يعني ايه قابل للتأخير'), 'g:' + M._key('قابل للتأخير'));
  assert.equal(at('what is MER'), at('إيه هو MER'));
  assert.equal(at('اشرحلي الصفحة دي'), 'here');
  assert.deepEqual(path('فين ' + 'التذا' + 'كر'), ['طلبات الفريق']); // the old word, read (never written on the screen)
  assert.equal(at('اشرحلي السيستم'), 'menu');
  // the page the member is on wins a tie («مواصلات المبتكرين» is in the makers' and the accounts' pages)
  const ids = M.named('مواصلات المبتكرين').map((e) => e.page); assert.ok(ids.includes('vendors') && ids.includes('accounts'));
  assert.equal(M.get(M.detect('فين مواصلات المبتكرين', 'accounts').id).page, 'accounts');
  assert.equal(M.get(M.detect('فين مواصلات المبتكرين', 'vendors').id).page, 'vendors');
  // not the teacher's: numbers, an order's number, no name, no question word
  for (const q of ['كام أوردر متأخر؟', 'قد إيه المبيعات النهارده', 'فين أوردر 183754', 'الجو حلو النهارده', 'العائد الحقيقي', 'how many orders']) assert.equal(M.detect(q), null, q);
  // the question is about the name and nothing else — a question about the data now stays the engine's and the assistants'
  for (const q of ['فين الحملات اللي شغالة', 'فين الأوردرات المتأخرة النهارده', 'فين طلبات السحب بتاعة فاطمة وأحمد']) assert.equal(M.detect(q), null, q);
  assert.deepEqual(path('ممكن تقولي فين التحقق بخطوتين بتاعي؟'), ['ملفي', 'بيانات العضو', 'التحقق بخطوتين']);
  assert.deepEqual(path('where is the bell'), ['الشريط اللي فوق', 'الجرس']);
});

test('«وريني على الشاشة»: the page from the menu (or «ملفي» from the account menu, the settings by its section), its tab, its sub-tab, then the card', () => {
  const steps = (id) => TS.textsOf('place:' + id);
  const one = (name, page) => M.named(name).find((e) => e.page === page).id;
  const q = steps(one('التقييم الربع سنوي', 'hr'));
  assert.equal(q[0], 'افتح «الموارد البشرية» من القايمة.'); assert.equal(q[1], 'افتح تاب «التقييمات».'); assert.equal(q[2], 'افتح «التقييم الربع سنوي».');
  assert.match(q[3], /^«التقييم الربع سنوي»: /);
  const p = steps(one('التحقق بخطوتين', 'profile'));
  assert.equal(p[0], 'افتح قايمة حسابك من فوق.'); assert.equal(p[1], 'اختار «ملفي».'); assert.equal(p[2], 'افتح تاب «بيانات العضو».');
  const b = steps(one('الجرس', 'header')); assert.equal(b.length, 1); assert.match(b[0], /^«الجرس»: /); // the bar is on every page
  const r = steps(M.named('تقارير الطلبات').find((e) => e.kind === 'tab').id + '/all'); // «اشرحلي التاب كله» — card by card
  assert.equal(r[0], 'افتح «التقارير» من القايمة.'); assert.ok(r.length > 10);
  assert.equal(TS.titleOf('place:' + one('الجرس', 'header')), 'فين «الجرس»');
  // a settings section: the admin's (needOf), and its tour opens the section by its own «تفاصيل»
  const sec = M.entries().find((e) => e.page === 'settings' && e.kind === 'card' && !e.part);
  assert.equal(TS.needOf('place:' + sec.id), 'admin');
  assert.ok(TS.get('place:' + sec.id).steps.length >= 2);
});

// phase 3 (decision 7): «الزرار ده بيعمل إيه» — every page's action buttons by their words and the kit's shared ones once
test('the buttons: each in a real place with its words; the kit\'s shared ones by their marker or shape; «زرار …» asks the button, a bare name keeps the page', () => {
  const E = M.entries(); const B = E.filter((e) => e.kind === 'button'); const K = E.filter((e) => e.kind === 'kit');
  assert.ok(B.length >= 80, 'page buttons: ' + B.length); assert.ok(K.length >= 15, 'kit buttons: ' + K.length);
  assert.deepEqual(E.lost, [], 'every BUTTONS place is a page / tab / sub-tab of the map');
  assert.deepEqual(B.concat(K).filter((e) => !String(e.text || '').trim()).map((e) => e.id), []);
  assert.deepEqual(K.filter((e) => !e.sel && !e.pat).map((e) => e.name), [], 'a kit button is found by its marker or its shape');
  K.filter((e) => e.pat).forEach((e) => assert.doesNotThrow(() => new RegExp(e.pat), e.name));
  // no page button is also a kit family (it would never be on the screen's list)
  const fam = K.filter((e) => e.pat).map((e) => new RegExp(e.pat));
  assert.deepEqual(B.filter((e) => fam.some((re) => re.test(M._bshape(e.on || e.name)))).map((e) => e.id), []);
  // the names as the screen writes them
  assert.equal(M._bshape('+ دفعة منتجات جديدة'), 'دفعة منتجات جديدة'); assert.equal(M._bshape('1 بيستخدمه دلوقتي'), 'بيستخدمه دلوقتي');
  assert.equal(M._bshape('كل الاقتراحات (0) والقواعد'), 'كل الاقتراحات والقواعد'); assert.equal(M._bshape('ربط soon'), 'ربط'); assert.equal(M._bshape('التالي ›'), 'التالي');
  // the question
  const at = (q, here) => { const r = M.detect(q, here); return r && M.get(r.id); };
  assert.equal(at('زرار جرد جديد بيعمل ايه').kind, 'button'); assert.deepEqual(at('زرار جرد جديد بيعمل ايه').path, ['المخزون', 'جرد جديد']);
  assert.equal(at('تحويل المرتبات بيعمل إيه').path.join(' › '), 'الموارد البشرية › المرتبات › تحويل المرتبات'); // the only thing by that name
  assert.equal(at('زرار الإعدادات بيعمل ايه', 'ai').page, 'ai'); assert.equal(at('فين الإعدادات', 'ai').kind, 'page'); // «زرار» = the button, else the page
  assert.equal(at('زرار فلتر بيعمل ايه', 'vendors').kind, 'kit'); assert.equal(at('زرار فلتر بيعمل ايه', 'orders').page, 'orders'); // the orders page's own builder there
  assert.equal(at('يعني ايه زرار الملفات').kind, 'kit');
  // «وريني على الشاشة» walks to a page button like a card; a kit button has no one place
  const one = B.find((e) => e.page === 'hr' && e.name === 'تحويل المرتبات');
  const steps = TS.textsOf('place:' + one.id); assert.equal(steps[0], 'افتح «الموارد البشرية» من القايمة.'); assert.equal(steps[1], 'افتح تاب «المرتبات».'); assert.match(steps[2], /^«تحويل المرتبات»: /);
  assert.equal(M.spec(K[0].id), null);
});
