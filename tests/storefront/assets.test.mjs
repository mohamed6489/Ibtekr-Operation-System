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
  const dir = join(root, 'storefront/public/_sf'),
    size = (f) => statSync(join(dir, f)).size,
    all = readdirSync(dir),
    fonts = all.filter((f) => f.endsWith('.woff2'));
  assert.equal(fonts.length, 2);
  assert.ok(fonts.reduce((n, f) => n + size(f), 0) <= 60 * 1024, fonts.map((f) => `${f} ${size(f)}`).join(' · '));
  assert.deepEqual(all.filter((f) => size(f) > 20 * 1024 && !fonts.includes(f)), []);
});
