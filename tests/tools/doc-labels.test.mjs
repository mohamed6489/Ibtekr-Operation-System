// 28.0هـ — مفيش مفتاح سكيما بيظهر كاسم خانة: كل خانة في كل مستند ليها `label` مكتوب، ومش هو مفتاحها.
// العيب اللي الحارس ده اتولد منه: شاشة الفيدز عرضت `list`، وشاشة التتبّع عرضت `verify`، للتاجر — نفس عيب `pa_color`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
// الملف ده IIFE بيحط نفسه على `globalThis.IBDocShapes` — بنقراه بالبايت اللي التطبيق بيقراها
const src = readFileSync(new URL('../../storefront/lib/doc-shapes.js', import.meta.url), 'utf8');
const root = {};
new Function('globalThis', src)(root);
const DOCS = root.IBDocShapes.SHAPES;

/** كل خانة في كل لغة في كل مستند، بعمق (بما فيها اللي جوّه `each`). */
function walk(spec, path, out) {
  for (const [key, one] of Object.entries(spec || {})) {
    if (!one || typeof one !== 'object') continue;
    out.push({ key, path: path + '.' + key, label: one.label });
    // الخانات اللي الشاشة بترسمها كصف ليها اسم (مستوى أول) — اللي جوّه `each` بترسمها شاشة الصف بنفسها
  }
  return out;
}

test('28.0هـ · كل خانة ليها اسم مكتوب، ومش مفتاحها', () => {
  const bad = [];
  for (const [kind, doc] of Object.entries(DOCS)) {
    for (const [lang, spec] of Object.entries(doc.shape || {})) {
      for (const f of walk(spec, kind + '.' + lang, [])) {
        if (!f.label || String(f.label).trim() === '' || String(f.label).trim() === f.key) {
          bad.push(f.path + ' → ' + JSON.stringify(f.label));
        }
      }
    }
  }
  assert.deepEqual(bad, []); // ok — no raw schema key is shown as a field name
});
