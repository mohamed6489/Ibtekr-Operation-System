// «تخيّل مع ابتكر» inside a page of the store (decisions 25–26 in docs/superpowers/plans/2026-12-23-imagine.md): makes app/imagine-embed.js,
// one file from the customer page's own files, so there is one page to keep and nothing to build at deploy time.
//   node tools/imagine/embed.mjs          writes it        (after any change in app/js/pages/imagine/* or app/css/imagine.css)
//   node tools/imagine/embed.mjs --check  says if it is old (tests/tools/imagine-embed.test.mjs asks the same)
// The team's WordPress page holds two lines — <div id="ibtekr-imagine"></div> and the <script> of this file; WordPress itself is never
// written to from here. The panel's own rules are left out of the styles: a visitor of the store does not download them.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = new URL('../../app/', import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), 'utf8');
export const OUT = 'imagine-embed.js';
// the page's files in its own order (app/imagine.html), the store's cart in place of buy.js
export const FILES = ['frame', 'api', 'boot', 'discount', 'home', 'app', 'studio', 'site-cart'].map((f) => `js/pages/imagine/${f}.js`);

// the public settings only (app/config.js: the project's address and its publishable key)
const config = () => { const w = {}; new Function('window', read('config.js'))(w); return { supabaseUrl: w.IB_CONFIG.supabaseUrl, supabaseAnonKey: w.IB_CONFIG.supabaseAnonKey }; };
const noHead = (js) => js.replace(/^\s*\/\*[\s\S]*?\*\/\s*/, ''); // a file's opening comment stays in the file

// the rules whose classes the page never writes (the panel's) go; a class made in the code (ban-${tone}) keeps its family
export function cssFor(css, code) {
  const made = [...new Set([...code.matchAll(/([a-z][\w-]*-)\$\{/g)].map((m) => m[1]))];
  const seen = new Map(); const used = (c) => { if (!seen.has(c)) seen.set(c, made.some((p) => c.startsWith(p)) || new RegExp('(^|[^\\w-])' + c + '(?![\\w-])').test(code)); return seen.get(c); };
  const keep = (sel) => (sel.replace(/:(?:not|is|has|where)\([^)]*\)/g, '').match(/\.[a-zA-Z][\w-]*/g) || []).every((c) => used(c.slice(1)));
  const split = (s) => { const out = []; let d = 0, at = 0; for (let i = 0; i < s.length; i++) { if (s[i] === '(') d++; else if (s[i] === ')') d--; else if (s[i] === ',' && !d) { out.push(s.slice(at, i)); at = i + 1; } } return [...out, s.slice(at)].map((x) => x.trim()); };
  const walk = (text) => {
    let out = '', i = 0;
    while (i < text.length) {
      const open = text.indexOf('{', i); if (open < 0) { out += text.slice(i).trim(); break; }
      const semi = text.indexOf(';', i); if (semi >= 0 && semi < open) { out += text.slice(i, semi + 1).trim(); i = semi + 1; continue; } // @import, @charset
      let d = 1, j = open + 1; while (j < text.length && d) { if (text[j] === '{') d++; else if (text[j] === '}') d--; j++; }
      const head = text.slice(i, open).trim(), body = text.slice(open + 1, j - 1); i = j;
      if (/^@(media|supports|container|layer)/.test(head)) { const inner = walk(body); if (inner) out += head + '{' + inner + '}\n'; continue; }
      if (head.startsWith('@')) { out += head + '{' + body.trim() + '}\n'; continue; } // @keyframes, @font-face
      const sels = split(head).filter(keep); if (sels.length) out += sels.join(',') + '{' + body.trim() + '}\n';
    }
    return out;
  };
  return walk(css.replace(/\/\*[\s\S]*?\*\//g, '')).replace(/\n\s+/g, '\n').replace(/\n+/g, '\n');
}

export function build() {
  const code = FILES.map(read);
  const css = cssFor(read('css/imagine.css'), code.join('\n'));
  return `/* «تخيّل مع ابتكر» — MADE BY tools/imagine/embed.mjs from app/js/pages/imagine/*.js and app/css/imagine.css. Do not edit it here:
   change those and run  node tools/imagine/embed.mjs  (decisions 25-26 in docs/superpowers/plans/2026-12-23-imagine.md). */
(function () {
  var me = document.currentScript;
  function start() {
    var el = document.getElementById('ibtekr-imagine');
    if (!el) { el = document.createElement('div'); el.id = 'ibtekr-imagine'; if (me && me.parentNode && me.parentNode !== document.head) me.parentNode.insertBefore(el, me); else document.body.appendChild(el); }
    if (!el.shadowRoot && el.attachShadow) run(el); // the lines pasted twice = one page
  }
  if (document.getElementById('ibtekr-imagine') || document.readyState !== 'loading') start(); else document.addEventListener('DOMContentLoaded', start);
  function run(el) {
window.IB_CONFIG = window.IB_CONFIG || ${JSON.stringify(config())};
window.IBImagineHost = { el: el, css: ${JSON.stringify(css).replace(/\\n/g, '\\n')} };
${code.map(noHead).join('\n')}
  }
})();
`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const made = build(); let old = ''; try { old = read(OUT); } catch { old = ''; }
  if (process.argv.includes('--check')) { if (made !== old) { console.error('app/' + OUT + ' is old: node tools/imagine/embed.mjs'); process.exit(1); } console.log('app/' + OUT + ' is up to date'); }
  else { writeFileSync(new URL(OUT, ROOT), made); console.log('app/' + OUT, (made.length / 1024).toFixed(0) + ' KB'); }
}
