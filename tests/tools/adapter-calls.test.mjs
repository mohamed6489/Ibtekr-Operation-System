// 28.0ز — كل `IBShop.<اسم>` الشاشات بتنادي عليه لازم يكون معرّف في المهايئ.
// العيب اللي الحارس ده اتولد منه (تلات مرات في ليلة واحدة): `IBShop.say` مش موجود، فشاشة الفيدز نادت عليه،
// الاستثناء اتبلع في `.catch`، والعدّ ماوصلش للشاشة أبدًا — وكل التستات خضرا. الاسم على الورق مش الاسم في الكود.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const adapter = readFileSync(join(repo, 'app/js/adapter/storefront.js'), 'utf8');

/** الأسماء اللي المهايئ بيعرّفها فعلًا (من كائن `window.IBShop`). */
function definedNames(text) {
  const at = text.indexOf('window.IBShop = {');
  assert.ok(at >= 0, 'the adapter does not define window.IBShop');
  const body = text.slice(at + 'window.IBShop = {'.length, text.indexOf('};', at));
  return new Set(body.split(',').map((one) => one.trim().split(':')[0].trim()).filter(Boolean));
}

/** كل اسم بيتنادى عليه من الشاشات. */
function calledNames(dir) {
  const out = new Map();
  for (const file of readdirSync(dir)) {
    if (!file.endsWith('.js')) continue;
    const text = readFileSync(join(dir, file), 'utf8');
    for (const m of text.matchAll(/IBShop\.([A-Za-z_$][\w$]*)/g)) {
      if (!out.has(m[1])) out.set(m[1], file);
    }
  }
  return out;
}

test('28.0ز · مفيش شاشة بتنادي على ميثود مش موجودة في المهايئ', () => {
  const defined = definedNames(adapter);
  assert.ok(defined.size >= 20, 'the adapter defines ' + defined.size + ' names');
  const called = calledNames(join(repo, 'app/js/pages'));
  const missing = [...called.entries()].filter(([name]) => !defined.has(name)).map(([name, file]) =>
    `${name} (${file})`
  );
  assert.deepEqual(missing, []); // ok — every called name exists on the adapter
});
