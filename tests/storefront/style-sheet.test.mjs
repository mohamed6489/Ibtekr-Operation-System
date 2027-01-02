import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../storefront/lib/style-sheet.js';
// المكتبة زي باقي مكتبات المتجر: IIFE بتحط نفسها على `globalThis` (نفس ملف الشاشة بالبايت)، فالتست بيقراها من هناك
const { parseSheet, families, byConfidence, planOf, auditOf, batchesOf, stylesIn, familyOf, confidenceAr } =
  globalThis.IBStyleSheet;
// SF-031 §2 و§4 — شيت الستايلات: القراية والعيلة والعدد اللي بيتقال قبل التنفيذ. الحارس ده بيفشل لو خلية فيها فاصلة
// اتقسمت غلط، أو العيلة اتفرّقت، أو العدد اللي بيتقال مش عدد اللي هيتغيّر.
const CSV = [
  'sku,name,current,proposed,confidence,reason',
  'IBT-LMP-BLK-L,Lamp black,"Rustic","Rustic, Modern",high,"الاسم والصورة: خشب"',
  'IBT-LMP-RED-M,Lamp red,"","Modern, Simple",high,نفس العيلة',
  'IBT-CHR-01,Chair,,Vintage,low,مش متأكد',
  'IBT-NS-01,No style,,Rustic,medium,',
].join('\n');

test('31.9أ · الشيت بيتقري: خلية فيها فاصلة جوه quotes مابتتقسمش، وصف من غير SKU بيتشال', () => {
  const rows = parseSheet(CSV);
  assert.equal(rows.length, 4);
  assert.equal(rows[0].reason, 'الاسم والصورة: خشب');
  assert.deepEqual(rows[0].proposed, ['Rustic', 'Modern']);
  assert.deepEqual(rows[2].proposed, ['Vintage']);
  assert.equal(rows[3].confidence, 'medium');
  assert.deepEqual(parseSheet('sku\n\n'), []);
});

test('31.9ب · الستايلات: الفاصلتين، والمكرر مرة، وتلاتة بالكتير', () => {
  assert.deepEqual(stylesIn('Rustic، Modern, Rustic'), ['Rustic', 'Modern']);
  assert.equal(stylesIn('a, b, c, d').length, 3);
  assert.deepEqual(stylesIn(''), []);
});

test('31.6أ · العيلة صف واحد: المنتج بألوانه ومقاساته بيتجمّع، والتغيير بيتحسب على الأعضاء', () => {
  const list = families(parseSheet(CSV));
  assert.equal(list.length, 3);
  const lamp = list.find((one) => one.family === 'IBT-LMP');
  assert.equal(lamp.rows.length, 2);
  assert.equal(lamp.changed, true);
  assert.equal(familyOf('IBT-LMP-BLK-L'), 'IBT-LMP');
});

test('31.5و · العدد اللي بيتقال قبل التنفيذ = عدد اللي هيتغيّر بالظبط', () => {
  const list = families(parseSheet(CSV));
  const plan = planOf(list);
  assert.equal(plan.products, 4);
  assert.deepEqual(plan.skus, ['IBT-LMP-BLK-L', 'IBT-LMP-RED-M', 'IBT-CHR-01', 'IBT-NS-01']);
  // واللي مقترحه = حالته مش داخل
  const same = planOf(families(parseSheet('sku,current,proposed,confidence\nIBT-X-1,"Modern","Modern",high')));
  assert.equal(same.products, 0);
});

test('31.5ز · الدفعات: عشرة عشرة، والأخيرة بالباقي', () => {
  const rows = Array.from({ length: 23 }, (_, i) => ({ sku: 'S' + i }));
  assert.deepEqual(batchesOf(rows).map((b) => b.length), [10, 10, 3]);
});

test('31.4أ · الفلتر بالثقة', () => {
  const list = families(parseSheet(CSV));
  assert.equal(byConfidence(list, 'high').length, 1);
  assert.equal(byConfidence(list, 'low').length, 1);
  assert.equal(confidenceAr('high'), 'عالية');
});

// ---------------------------------------------------------------- الحساب قبل التنفيذ (SF-031 §4)

test('31.5ح · SKU مش على الموقع: بيتقال في «مش موجود» ومابيتعدّش في العدد ومابيتنفّذش', () => {
  const rows = parseSheet(CSV);
  const audit = auditOf(rows, new Set(['IBT-LMP-BLK-L', 'IBT-LMP-RED-M', 'IBT-CHR-01']));
  assert.deepEqual(audit.missing, ['IBT-NS-01']);
  assert.deepEqual(audit.change, ['IBT-LMP-BLK-L', 'IBT-LMP-RED-M', 'IBT-CHR-01']);
  assert.deepEqual(audit.duplicate, []);
});

test('31.5ط · SKU مكرر في الشيت: بيتقال في «مكرر» ومابيتنفّذش — العدد مايكذبش', () => {
  const twice = parseSheet(
    'sku,current,proposed,confidence\nIBT-A-1,"Rustic","Modern",high\nIBT-A-1,"Rustic","Simple",high\nIBT-B-1,"","Modern",high',
  );
  const audit = auditOf(twice, new Set(['IBT-A-1', 'IBT-B-1']));
  assert.deepEqual(audit.duplicate, ['IBT-A-1']);
  assert.deepEqual(audit.change, ['IBT-B-1']);
});

test('31.5ي · العدد اللي بيتقال = عدد اللي هيتغيّر فعلًا، مش عدد أسطر الشيت', () => {
  const rows = parseSheet(CSV);
  const known = new Set(['IBT-LMP-BLK-L', 'IBT-LMP-RED-M', 'IBT-CHR-01', 'IBT-NS-01']);
  assert.equal(rows.length, 4);
  assert.equal(auditOf(rows, known).change.length, 4);
  // واحد منهم مقترحه = حالته ⇒ مابيتعدّش
  const same = parseSheet('sku,current,proposed,confidence\nIBT-X-1,"Modern","Modern",high\nIBT-Y-1,"","Rustic",high');
  assert.deepEqual(auditOf(same, new Set(['IBT-X-1', 'IBT-Y-1'])).change, ['IBT-Y-1']);
});
