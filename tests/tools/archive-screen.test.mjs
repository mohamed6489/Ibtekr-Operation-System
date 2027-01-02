import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
// 32.9 · الأرشيف: أدمن بيقرا، وغيره لأ، ومحدش بيعدّل.
// الشاشة نفسها بتتحرس ثابتًا: **مفيش ولا نداء كتابة** فيها (insert/update/delete/upsert/rpc)، والقراية بتمرّ على RLS
// (الجداول بتسمح لـ`is_admin()` بس — والتستات في `shop-move.test.mjs` بتتأكد من ده على قاعدة حقيقية).
const R = (p) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const SCREEN = R('app/js/pages/store-archive.js');

test('32.9أ · الشاشة قراية بس: مفيش insert ولا update ولا delete ولا upsert ولا rpc', () => {
  for (const bad of ['.insert(', '.update(', '.delete(', '.upsert(', '.rpc(']) {
    assert.ok(!SCREEN.includes(bad), 'الشاشة بتنادي ' + bad);
  }
  assert.ok(SCREEN.includes('.select('), 'مفيش قراية أصلًا');
});

test('32.9ب · الأربعة اللي بيتقروا، وأسماؤهم في الشاشة', () => {
  for (const t of ['old_order_notes', 'old_statements', 'dokan_withdrawals', 'shop_twin_orders']) {
    assert.ok(SCREEN.includes("'" + t + "'"), 'الجدول ' + t + ' مش في الشاشة');
  }
});

test('32.9ج · مسجّلة: صفحة + سكربت + قايمة + صلاحية', () => {
  assert.ok(SCREEN.includes("P2.register('archive'"), 'الصفحة مش مسجّلة');
  assert.ok(R('app/index.html').includes('js/pages/store-archive.js'), 'السكربت مش محمّل');
  const app = R('app/js/blocks/28-app.js');
  assert.ok(app.includes("['archive', 'الأرشيف', 'archive']"), 'الشاشة مش في القايمة');
  assert.ok(app.includes("archive: 'orders.view'"), 'الصلاحية مش مربوطة');
});
