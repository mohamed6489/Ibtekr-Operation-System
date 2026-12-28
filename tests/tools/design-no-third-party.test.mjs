// P9 · PLAN §14, the last line: «المكتبات — نسخ ثابتة جوه المشروع. Fabric.js 7.4.0 … Three.js 0.188.0 … مش من CDN».
//
// The page was built without either of them: the drawing is the project's own (design/js/render.js, raster.js, pdf.js), so the risk the
// plan's line was written about — a library's own hole in an SVG export — is not in the page at all. This test holds that: the design page
// asks for its own files and nothing else, and nothing in it names a CDN. A library added later turns it red, which is the point.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const html = readFileSync(new URL('../../design/index.html', import.meta.url), 'utf8');
const dir = new URL('../../design/js/', import.meta.url);

test('the design page loads its own files only — no CDN, no third-party bundle', () => {
  const src = [...html.matchAll(/<script[^>]*src="([^"]+)"/g)].map((m) => m[1]);
  const links = [...html.matchAll(/<link[^>]*href="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(src, ['js/main.js']);
  for (const u of [...src, ...links]) assert.ok(!/^(https?:)?\/\//.test(u), u + ' is not ours');
  assert.ok(!/cdn|jsdelivr|unpkg|cdnjs/i.test(html), 'no CDN anywhere in the page');
});

test('no file of the page is a bundled library: the drawing is the project’s own', () => {
  const files = readdirSync(dir).filter((f) => f.endsWith('.js'));
  assert.ok(files.includes('render.js') && files.includes('raster.js') && files.includes('pdf.js'));
  for (const f of files) {
    const s = readFileSync(new URL(f, dir), 'utf8');
    assert.ok(!/fabric\.js|Fabric\.js|THREE\.WebGLRenderer/.test(s), f + ' is a library bundle');
  }
});
