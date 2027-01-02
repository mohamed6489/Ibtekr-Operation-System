// 28.0و — نسخة الشاشة من `storefront/lib/*.js` فيها كل سطر في ملف المكتبة.
// العيب اللي الحارس ده اتولد منه: `doc-shapes.js` اتصلّح في `storefront/lib` وماوصلش للشاشة، لأن التطبيق بيقرا
// `app/js/pages/store-lib-doc-shapes.js` — اتشاف بالعين على شاشة، مش بتست. وأي تغيير شكل جاي بيسيب الشاشة على القديم.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const APP = new URL('../../app/js/pages/', import.meta.url);
const LIB = new URL('../../storefront/lib/', import.meta.url);

// السطور اللي الغلاف بيغيّرها فعلًا: `export` بيتشال، وآخر سطرين بيحطّوا الملف على `window` بدل `globalThis`
const IGNORE = /^(export\s|if \(typeof globalThis|globalThis\.|window\.[A-Za-z]+ = )/;
const lines = (text) => text.split('\n').map((l) => l.trim()).filter((l) => l && !IGNORE.test(l));

const pairs = readdirSync(APP).filter((f) => /^store-lib-.*\.js$/.test(f)).map((f) => ({
  app: f,
  lib: f.replace(/^store-lib-/, ''),
}));

test('28.0و · كل سطر في ملف المكتبة موجود في نسخة الشاشة', () => {
  assert.ok(pairs.length >= 7, 'النسخ اتلاقت: ' + pairs.length);
  const bad = [];
  for (const { app, lib } of pairs) {
    const have = new Set(lines(readFileSync(new URL(app, APP), 'utf8')));
    const want = lines(readFileSync(new URL(lib, LIB), 'utf8'));
    const missing = want.filter((l) => !have.has(l));
    if (missing.length) bad.push(app + ' ناقصه ' + missing.length + ' سطر، أولهم: ' + missing[0].slice(0, 70));
  }
  assert.deepEqual(bad, []); // ok — the screen copy carries every line of the library file
});
