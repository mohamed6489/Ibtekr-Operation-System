// شاشة الستايلات (SF-031 §4) — حراس ثابتة على الملف اللي هيترفع، مش على مِثاله.
// اللي بيتقاس: كل دالة بتنادي عليها الشاشة موجودة فعلًا · التلات خانات بتتحسب من الشيت قبل الزر · الصفحة بتتقفل
// أثناء الدفعة · الدفعات 10 · الصفحة مسجّلة في القايمة والصلاحيات و index.html · ونسخة الشاشة من المكتبة نفس البايتات.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const R = (p) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const SCREEN = R('app/js/pages/store-styles.js');
const LIB = R('storefront/lib/style-sheet.js');
const TWIN = R('app/js/pages/store-lib-style-sheet.js');

const called = (src, head) =>
  [...src.matchAll(new RegExp(head.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\.(\\w+)\\(', 'g'))].map((m) => m[1]);

test('31.6أ · كل دالة الشاشة بتنادي عليها موجودة في مكتبة الستايلات أو في الأدابتر', () => {
  const libNames = new Set(
    [...LIB.matchAll(/root\.IBStyleSheet = \{([^}]+)\}/g)].flatMap((m) => m[1].split(',').map((x) => x.trim())),
  );
  const prod = new Set(['list', 'batch']);
  const shop = new Set(['styleRunOpen', 'styleRunDone', 'styleRunOf']);
  const missing = [
    ...called(SCREEN, 'L()').filter((n) => !libNames.has(n)).map((n) => 'IBStyleSheet.' + n),
    ...called(SCREEN, 'P()').filter((n) => !prod.has(n)).map((n) => 'IBProducts.' + n),
    ...called(SCREEN, 'S()').filter((n) => !shop.has(n)).map((n) => 'IBShop.' + n),
  ];
  assert.deepEqual(missing, [], 'الشاشة بتنادي على حاجة مش موجودة: ' + missing.join(' · '));
});

test('31.6ب · التلات خانات (هيتغيّر · مش موجود · مكرر) بتتحسب من auditOf قبل زر التنفيذ', () => {
  const iCounts = SCREEN.indexOf('data-styles-counts') >= 0
    ? SCREEN.indexOf('data-styles-counts')
    : SCREEN.indexOf('styles-counts');
  const iRun = SCREEN.indexOf('data-styles-run');
  assert.ok(iCounts > 0 && iRun > iCounts, 'الخانات لازم تترسم قبل زر التنفيذ');
  // السطر اللي بيتقال فيه التلاتة — مش أي حتة في الصفحة (تحذير «مكرر» تحت الصفوف مش خانة)
  const said = SCREEN.split('\n').filter((l) => l.includes('هيتغيّر') && l.includes('innerHTML'));
  assert.ok(said.length, 'مفيش سطر بيقول التلات خانات');
  for (const k of ['audit.change', 'audit.missing', 'audit.duplicate']) {
    assert.ok(said.every((l) => l.includes(k)), 'الخانة ' + k + ' مش في السطر اللي بيتقال');
  }
  assert.ok(SCREEN.includes('auditOf(st.fams)'), 'الخانات مش جاية من auditOf');
});

test('31.6ج · الصفحة بتتقفل أثناء الدفعة — والتنفيذ والرجوع مش بيمشوا وهما مشغولين', () => {
  const run = SCREEN.slice(SCREEN.indexOf('async function run()'));
  assert.ok(/if \(st\.busy\) return;/.test(run), 'التنفيذ مش بيتقفل');
  assert.ok(/if \(st\.busy \|\| !st\.run\) return;/.test(SCREEN), 'الرجوع مش بيتقفل');
  assert.ok(SCREEN.includes("box.setAttribute('aria-busy', 'true')"), 'الصفحة مش بتتعلم إنها مشغولة');
  assert.ok(/go\.disabled = st\.busy/.test(SCREEN), 'الزر مش بيتقفل');
});

test('31.6د · الدفعات 10 منتجات — في الكتابة وفي الرجوع', () => {
  const tens = [...SCREEN.matchAll(/batchesOf\(([^;]*?),\s*10\)/g)];
  assert.equal(tens.length, 2, 'لازم دفعتين: كتابة ورجوع');
});

test('31.6هـ · الصفحة مسجّلة: القايمة · الصلاحية · index.html · ونسخة المكتبة نفس البايتات', () => {
  assert.ok(SCREEN.includes("P2.register('styles'"), 'الصفحة مش مسجّلة');
  assert.ok(SCREEN.includes('hash: (hs) => /^styles(\\/|$)/.test(hs)'), 'مسار الصفحة مش محدّد');
  const app = R('app/js/blocks/28-app.js');
  assert.ok(/const PAGE_PERM = \{ styles: 'products\.view'/.test(app), 'الصلاحية مش مربوطة');
  assert.ok(app.includes("'الستايلات', 'styles'"), 'الشاشة مش في القايمة');
  assert.ok(R('app/index.html').includes('js/pages/store-styles.js'), 'الملف مش محمّل');
  assert.equal(TWIN, LIB, 'نسخة الشاشة من المكتبة لازم تكون نفس البايتات');
});
