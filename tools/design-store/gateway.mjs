// One https front for the three addresses of the trial: the store (ibtekr.test), the design page (design.ibtekr.test) and the system's
// server (localtest.supabase.co: /rest/v1 → PostgREST, /functions/v1/<name> → its own Deno process), like Supabase's own gateway.
import https from 'node:https'; import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const CERT = process.env.CERT_DIR, DESIGN = process.env.DESIGN_DIR;
const FN = { 'woo-webhook': 9101, 'woo-sync': 9102, design: 9103 }; const down = new Set(); const log = [];
const pass = (q, r, port, url, extra = {}) => { const p = http.request({ host: '127.0.0.1', port, path: url, method: q.method, headers: { ...q.headers, ...extra } }, (a) => { r.writeHead(a.statusCode, a.headers); a.pipe(r); }); p.on('error', (e) => { r.writeHead(502); r.end(String(e.message)); }); q.pipe(p); };
const TYPE = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', woff2: 'font/woff2', svg: 'image/svg+xml', webp: 'image/webp', png: 'image/png' };
https.createServer({ key: fs.readFileSync(CERT + '/srv.key'), cert: fs.readFileSync(CERT + '/srv.pem') }, (q, r) => {
  const host = (q.headers.host || '').split(':')[0];
  if (host === 'ibtekr.test') return pass(q, r, 8080, q.url, { 'x-forwarded-proto': 'https' });
  if (host === 'design.ibtekr.test') { const f = path.normalize(q.url.split('?')[0]).replace(/\/$/, '/index.html'), p = path.join(DESIGN, f); if (f === '/js/config.js') { r.writeHead(200, { 'content-type': TYPE.js }); return r.end("export const API = 'https://localtest.supabase.co/functions/v1/design';\nexport const PARENTS = ['https://ibtekr.test'];\n"); } if (!p.startsWith(DESIGN) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); return r.end('404'); } r.writeHead(200, { 'content-type': TYPE[p.split('.').pop()] || 'application/octet-stream' }); return fs.createReadStream(p).pipe(r); }
  if (host === 'localtest.supabase.co') {
    if (q.url.startsWith('/_down/')) { const n = q.url.split('/')[2]; down.has(n) ? down.delete(n) : down.add(n); return r.end(JSON.stringify([...down])); } // plays an outage of one function
    if (q.url === '/_log') return r.end(JSON.stringify(log));
    if (q.url.startsWith('/rest/v1/')) return pass(q, r, 9100, q.url.slice(8));
    const m = /^\/functions\/v1\/([a-z-]+)/.exec(q.url); if (m) { log.push([m[1], q.headers['x-wc-webhook-topic'] || q.headers['x-ibtekr-time'] ? 'server' : 'page']); if (down.has(m[1])) { r.writeHead(503); return r.end('down'); } if (FN[m[1]]) return pass(q, r, FN[m[1]], '/' + m[1]); }
  }
  r.writeHead(404); r.end('no such address');
}).listen(443, '127.0.0.1', () => console.log('gateway up'));
