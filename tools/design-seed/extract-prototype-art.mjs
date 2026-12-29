// Build-time extraction of the prototype's own template artwork (data, not code): the closed prototype draws each ready design in code
// and hands back SVG strings. This reads them once and writes tools/design-seed/templates.raw.json. Not shipped with the page.
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, extname, resolve, sep } from 'node:path';
import { chromium } from 'playwright';

// the closed prototype's built folder: `cd prototype && node build.mjs --only` first (its own README). Pass its path as the 1st argument.
const OUT = resolve(process.argv[2] || 'prototype/out');
const TYPE = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.json': 'application/json' };
const srv = createServer((q, r) => {
  let p; try { p = resolve(OUT, '.' + decodeURIComponent(q.url.split(/[?#]/)[0])); } catch { r.writeHead(400).end(); return; }
  if (p !== OUT && !p.startsWith(OUT + sep)) { r.writeHead(403).end(); return; }
  if (existsSync(p) && statSync(p).isDirectory()) p = join(p, 'index.html');
  if (!existsSync(p)) { r.writeHead(404).end(); return; }
  r.writeHead(200, { 'content-type': TYPE[extname(p)] || 'application/octet-stream' }); r.end(readFileSync(p));
});
await new Promise((ok) => srv.listen(8099, '127.0.0.1', ok));
const b = await chromium.launch();
const p = await b.newPage();
p.on('console', (m) => { if (m.type() === 'error') console.error('console:', m.text().slice(0, 200)); });
await p.goto('http://127.0.0.1:8099/customer/index.html', { waitUntil: 'load' });
await p.waitForFunction(() => window.LIB && window.LIB.all && window.LIB.all.size > 0, null, { timeout: 30000 });
const data = await p.evaluate(() => {
  const out = [];
  for (const [id, x] of window.LIB.all.entries()) {
    try {
      const t = window.LIB.get(id, { own: x.home });
      if (!t) continue;
      const made = t.make({ w: x.w, h: x.h });
      out.push({ id, home: x.home, w: x.w, h: x.h, ar: t.ar, en: t.en, occs: t.occs || null, bg: made.bg || null, art: made.art || '', over: made.over || '', objs: made.objs || [] });
    } catch (e) { out.push({ id, error: String(e).slice(0, 120) }); }
  }
  return out;
});
await b.close(); srv.close();
mkdirSync(new URL('.', import.meta.url).pathname, { recursive: true });
writeFileSync(new URL('./templates.raw.json', import.meta.url).pathname, JSON.stringify(data, null, 1));
console.log('templates:', data.length, 'with art:', data.filter((d) => d.art).length, 'errors:', data.filter((d) => d.error).length);
console.log(JSON.stringify(data.slice(0, 2).map((d) => ({ id: d.id, home: d.home, ar: d.ar, bg: d.bg, artLen: (d.art || '').length, objs: (d.objs || []).length }))));
