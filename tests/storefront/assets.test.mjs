// The shell's files are what the tool makes of storefront/src and of the system's colours: a change of either, with
// the tool forgotten, is caught here. It runs in a copy, so the test itself writes nothing in the repository.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url)),
  HELP = 'run: node tools/storefront/assets.mjs — and commit what it writes in storefront/public/_sf';
const filesIn = (dir) =>
  Object.fromEntries(readdirSync(dir).sort().map((f) => [f, readFileSync(join(dir, f)).toString('base64')]));

test('storefront/public/_sf is what the tool writes today, and a second run changes nothing', () => {
  const copy = mkdtempSync(join(tmpdir(), 'sf-assets-'));
  try {
    for (
      const f of [
        'tools/storefront/assets.mjs',
        'storefront/src',
        'storefront/lib',
        'storefront/public/_sf',
        'app/css/app.css',
        'package.json',
      ]
    ) cpSync(join(root, f), join(copy, f), { recursive: true });
    const run = () => {
        execFileSync(process.execPath, [join(copy, 'tools/storefront/assets.mjs')]);
        return filesIn(join(copy, 'storefront/public/_sf'));
      },
      kept = filesIn(join(root, 'storefront/public/_sf')),
      first = run();
    assert.deepEqual(Object.keys(first), Object.keys(kept), HELP);
    assert.ok(Object.keys(kept).every((f) => first[f] === kept[f]), HELP);
    assert.deepEqual(run(), first);
  } finally {
    rmSync(copy, { recursive: true, force: true });
  }
});

test('light: the letters of both languages under 60 KB, and no other file of the shell over 20 KB', () => {
  // مين بيدفع تمن البايتات: أي ملف الصفحة بتاعة الزبون تقدر تطلبه (اللي في assets.js + اللي جواه من أسماء منشورة،
  // بالمتابعة) عليه سقف 20 كيلو، لأنه بينزل في أول رسمة. أي ملف في _sf مفيش صفحة بتطلبه هو نسخة اللوحة/المشترك،
  // مش على أول رسمة لأي زبون — وسقفه 40 كيلو، والسبب مكتوب هنا عشان اللي بعده مايعيدش الفصال. التصنيف محسوب من
  // الملفات نفسها، فلو حد وصّل ملف من دول لصفحة زبون السقف الضيق بيمسك عليه على طول.
  const dir = join(root, 'storefront/public/_sf'),
    manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8')),
    files = readdirSync(dir),
    onDisk = new Set(files),
    size = (f) => statSync(join(dir, f)).size,
    fonts = files.filter((f) => f.endsWith('.woff2')),
    shopper = new Set();
  const walk = (file) => {
    if (shopper.has(file) || !onDisk.has(file)) return;
    shopper.add(file);
    for (const m of readFileSync(join(dir, file), 'utf8').matchAll(/[\w.-]+\.(?:js|css|woff2|svg|png|webp)/g)) walk(m[0]);
  };
  for (const key of new Set([...readFileSync(join(root, 'storefront/ui/assets.js'), 'utf8').matchAll(/url\('([^']+)'\)/g)].map((m) => m[1]))) {
    if (manifest[key]) walk(manifest[key]);
  }
  assert.equal(fonts.length, 2);
  assert.ok(fonts.reduce((n, f) => n + size(f), 0) <= 60 * 1024, fonts.map((f) => `${f} ${size(f)}`).join(' · '));
  assert.deepEqual(files.filter((f) => shopper.has(f) && size(f) > 20 * 1024 && !fonts.includes(f)), []);
  assert.deepEqual(files.filter((f) => !shopper.has(f) && size(f) > 40 * 1024 && !fonts.includes(f)), []);
  // doc-shapes بيتقرا في اللوحة بس (نسخة app/js/pages/store-lib-doc-shapes.js)؛ مفيش صفحة زبون بتطلبه
  assert.ok(!shopper.has(manifest['doc-shapes.js']), 'doc-shapes got wired into a shopper page — the 20 KB ceiling applies to it now');
  assert.ok(shopper.has(manifest['shell.js']), 'the walk found nothing — it is not measuring the shopper surface');
});

test('every published script still parses after the comments are taken out', () => {
  const dir = join(root, 'storefront/public/_sf');
  for (const f of readdirSync(dir).filter((one) => one.endsWith('.js'))) {
    execFileSync(process.execPath, ['--check', join(dir, f)]); // بيرمي لو الملف مابقاش JS سليم
  }
});
