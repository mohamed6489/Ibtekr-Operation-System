// 28.7د على الهارنس — اللي الصفحة بتطلبه لازم يكون هو اللي في المانيفست، بنفس البايتات.
// العيب اللي الحارس ده اتولد منه: الموقع كان بيحمّل نسخ قديمة من `_sf` لأن باكدجات عدّلت المصدر وما شغّلتش الأداة،
// وكل التستات كانت خضرا. هنا الفحص عند اللحظة اللي الهارنس بيخدم فيها الصفحة.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '../../tools/storefront/serve.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const dir = join(root, 'storefront/public/_sf');
const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'));

test('28.7د · كل ملف الصفحة بتطلبه: في المانيفست، ومخدوم بنفس بايتات الملف الملتزم', async () => {
  const site = await serve(0, {});
  try {
    const home = await fetch(`http://localhost:${site.port}/`);
    assert.equal(home.status, 200);
    const html = await home.text();
    const asked = [...new Set([...html.matchAll(/\/_sf\/([\w.-]+\.(?:js|css|woff2|svg|png|webp))/g)].map((m) => m[1]))];
    assert.ok(asked.length >= 8, 'the page asked for ' + asked.length + ' files — the walk is not reading the page');
    const named = new Set(Object.values(manifest));
    for (const file of asked) {
      assert.ok(named.has(file), file + ' is requested by the page and is not in manifest.json'); // ok — the name the page asks for is the one the tool wrote
      const onDisk = join(dir, file);
      assert.ok(existsSync(onDisk), file + ' is in the manifest and not on disk'); // ok — the file is committed
      const served = Buffer.from(await (await fetch(`http://localhost:${site.port}/_sf/${file}`)).arrayBuffer());
      assert.ok(served.equals(readFileSync(onDisk)), file + ' is served with bytes that are not the committed file'); // ok — the served bytes are the committed bytes
    }
  } finally {
    site.close();
  }
});

test('28.7د٢ · المانيفست نفسه مالوش اسم لملف مش موجود', () => {
  for (const [key, file] of Object.entries(manifest)) {
    assert.ok(existsSync(join(dir, file)), key + ' → ' + file + ' is named by the manifest and missing on disk'); // ok — no dead name
  }
});
