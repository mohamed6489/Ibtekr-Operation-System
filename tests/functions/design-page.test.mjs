// «اعمل تصميمك» — the static page in design/ (docs/superpowers/plans/2026-12-23-design-editor.md): the system's tokens, both languages,
// and one door out. What the page does is tests/e2e/design-page.spec.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { API } from '../../design/js/config.js';
import { TEXT } from '../../design/js/text.js';

const read = (p) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const files = readdirSync(new URL('../../design/', import.meta.url), { recursive: true }).map(String);
const csp = (() => { const m = /Content-Security-Policy "([^"]+)"/.exec(read('design/.htaccess')); return Object.fromEntries(m[1].split(';').map((d) => { const [k, ...v] = d.trim().split(/\s+/); return [k, v]; })); })();

test('the colours, sizes and font are the system’s own', () => {
  const vars = (css) => Object.fromEntries([...css.matchAll(/(--[a-z0-9-]+):\s*([^;}]+)/g)].map((m) => [m[1], m[2].trim().toLowerCase()]));
  const ours = vars(read('design/css/tokens.css')), app = vars(read('app/css/app.css'));
  assert.ok(Object.keys(ours).length > 20);
  for (const [k, v] of Object.entries(ours)) assert.equal(v, app[k], k);
  const used = [...read('design/css/page.css').matchAll(/var\((--[a-z0-9-]+)\)/g)].map((m) => m[1]);
  for (const k of used) assert.ok(k in ours, k + ' is a token');
  assert.doesNotMatch(read('design/css/page.css'), /#[0-9a-f]{3,8}\b|rgba?\(/i, 'no colour of its own');
});

test('both languages say the same things', () => {
  assert.deepEqual(Object.keys(TEXT.en).sort(), Object.keys(TEXT.ar).sort());
  const filled = (v) => (typeof v === 'function' ? v(250).includes('250') : typeof v === 'string' ? !!v.trim() : Array.isArray(v) ? v.length > 0 && v.every((x) => typeof x === 'string' && x.trim()) : Object.keys(v).length > 0 && Object.values(v).every((x) => typeof x === 'string' && x.trim()));
  for (const l of ['ar', 'en']) for (const [k, v] of Object.entries(TEXT[l])) assert.ok(filled(v), l + '.' + k);
  // Arabic in Arabic and English in English, for every single word; a list (the steps) one by one
  const strings = (l) => Object.entries(TEXT[l]).flatMap(([k, v]) => (typeof v === 'string' ? [[k, v]] : Array.isArray(v) ? v.map((x, i) => [k + '[' + i + ']', x]) : Object.entries(v).map(([k2, x]) => [k + '.' + k2, x])));
  const ar = Object.fromEntries(strings('ar')), en = Object.fromEntries(strings('en'));
  assert.deepEqual(Object.keys(en).sort(), Object.keys(ar).sort(), 'the same words in both');
  for (const [k, v] of Object.entries(ar)) { assert.match(v, /[؀-ۿ]/, k); assert.doesNotMatch(en[k], /[؀-ۿ]/, k); }
  // every word lives in text.js and is said by one of the page's modules (phase 2 split the screen into editor.js and doc.js)
  const modules = readdirSync(new URL('../../design/js/', import.meta.url)).map(String).filter((f) => f.endsWith('.js')).map((f) => read('design/js/' + f)).join('\n');
  for (const k of Object.keys(TEXT.ar)) {
    const used = new RegExp(`\\bT?\\.?\\b${k}\\b`).test(modules) || modules.includes(`'${k}'`) || modules.includes(`t.${k}`);
    assert.ok(used, k + ' is used');
  }
  for (const [, k] of modules.matchAll(/\bT\('([a-zA-Z]+)'/g)) assert.ok(k in TEXT.ar, 'T(\'' + k + '\') exists');
});

test('one door out: the function’s address, and the same host in the page’s policy', () => {
  const u = new URL(API);
  assert.equal(u.protocol, 'https:');
  assert.equal(u.pathname, '/functions/v1/design');
  assert.deepEqual(csp['connect-src'], [u.origin]);
  assert.ok(csp['img-src'].includes(u.origin), 'a design’s photos come from the same project, by a signed link');
  assert.deepEqual(csp['default-src'], ["'none'"]);
  // the page's own scripts, and Cloudflare's Turnstile — asked for only when the function asks for it (P2, PLAN section 14)
  assert.deepEqual(csp['script-src'], ["'self'", 'https://challenges.cloudflare.com'], 'no inline script, and no other outside one');
  // the store's own pages put this page in their popup (P1); nobody else frames it
  assert.deepEqual(csp['frame-ancestors'], ['https://ibtekr.club', 'https://*.ibtekr.club']);
  assert.ok(!csp['frame-ancestors'].includes("'none'") && !csp['frame-ancestors'].includes('*'));
  assert.doesNotMatch(read('design/.htaccess'), /Header\s+always\s+set\s+X-Frame-Options/, 'a header that cannot name our subdomains would fight the list');
  for (const f of files.filter((x) => /\.(html|css|js)$/.test(x))) {
    const out = [...read('design/' + f).matchAll(/https?:\/\/([a-z0-9.-]+)/gi)].map((m) => m[1]).filter((h) => !(h === 'ibtekr.club' || h.endsWith('.ibtekr.club') || h === u.host || h === 'www.w3.org' || h === 'challenges.cloudflare.com')); // w3.org is the SVG namespace, not a request
    assert.deepEqual(out, [], f + ' names no other site');
  }
  assert.doesNotMatch(read('design/index.html'), /<style|\sstyle=|\son[a-z]+=|<script(?![^>]*\ssrc=)/i, 'nothing inline');
});

// a working branch may point the page at the trial copy (a temporary Supabase branch); main is what customers open
const toMain = [process.env.GITHUB_REF_NAME, process.env.GITHUB_BASE_REF].includes('main');
test('what goes to main talks to the live project', { skip: !toMain && 'only on main, or a pull request into it' }, () => {
  assert.equal(new URL(API).origin, /supabaseUrl: '([^']+)'/.exec(read('app/config.js'))[1]);
});

test('the visit back to the store carries no address of ours (the order keeps its ad), and a token never goes in one', () => {
  assert.match(read('design/.htaccess'), /Referrer-Policy "no-referrer"/);
  assert.match(read('design/index.html'), /<meta name="referrer" content="no-referrer">/);
  for (const f of ['main.js', 'api.js', 'keep.js']) assert.doesNotMatch(read('design/js/' + f), /searchParams\.set|location\.hash|history\.(push|replace)State/, f);
});

test('every file the page asks for is there, and the fonts come with their licence', () => {
  const html = read('design/index.html');
  for (const [, p] of html.matchAll(/(?:href|src)="(?!https?:)([^"]+)"/g)) assert.ok(existsSync(new URL('../../design/' + p, import.meta.url)), p);
  for (const [, p] of read('design/css/tokens.css').matchAll(/url\(\.\.\/([^)]+)\)/g)) assert.ok(existsSync(new URL('../../design/' + p, import.meta.url)), p);
  assert.match(read('design/fonts/cairo-OFL.txt'), /SIL OPEN FONT LICENSE Version 1\.1/i);
});
