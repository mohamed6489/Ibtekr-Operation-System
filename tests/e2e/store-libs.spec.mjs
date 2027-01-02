import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// كل ملفات `*-lib-*.js` اللي `index.html` بيحمّلها — لازم كل واحد يعرّف الـglobal بتاعه وهو بيتحمّل
// كسكربت عادي، ولازم مايتعارضوش مع بعض. الغلطة اللي بتمسكها: ملف مكتوب ES module (export/const)
// بيتحمّل كسكربت → «Identifier … has already been declared» → الـglobal عمره ما بيتعرّف، والملف ميت.
const repo = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SRV = process.env.SRV || 'http://localhost:4175';
const html = readFileSync(join(repo, 'app/index.html'), 'utf8');
const scripts = [...html.matchAll(/src="(js\/pages\/[a-z0-9-]+\.js)"/g)].map((m) => m[1]);
const libs = scripts.filter((s) => /-lib-/.test(s));

test('the lib files define their globals when loaded the way index.html loads them', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));

  // 1) كل ملف لوحده: يشتغل، ويعرّف global واحد على الأقل بيبدأ بـIB
  const defined = {};
  for (const f of libs) {
    await page.goto('about:blank');
    await page.setContent('<html><body></body></html>');
    await page.addScriptTag({ content: readFileSync(join(repo, 'app', f), 'utf8') });
    const keys = await page.evaluate(() => Object.keys(window).filter((k) => /^IB/.test(k)));
    expect(errors, `${f} threw when loaded as a plain script`).toEqual([]);
    expect(keys.length, `${f} defines no IB* global`).toBeGreaterThan(0);
    defined[f] = keys;
  }

  // 2) كلهم مع بعض بنفس ترتيب index.html: مفيش تعارض أسماء
  errors.length = 0;
  await page.goto('about:blank');
  await page.setContent('<html><body></body></html>');
  for (const f of libs) await page.addScriptTag({ content: readFileSync(join(repo, 'app', f), 'utf8') });
  expect(errors, 'the lib files collide when loaded together').toEqual([]);
  for (const [f, keys] of Object.entries(defined)) {
    for (const k of keys) {
      const there = await page.evaluate((key) => typeof window[key] !== 'undefined', k);
      expect(there, `${f} left ${k} undefined once the whole page loaded`).toBe(true);
    }
  }
});
