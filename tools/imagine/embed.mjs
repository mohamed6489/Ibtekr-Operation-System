// «تخيّل مع ابتكر» inside a page of the store (decisions 25–26 in docs/superpowers/plans/2026-12-23-imagine.md): makes app/imagine-embed.js,
// one file from the customer page's own files, so there is one page to keep and nothing to build at deploy time.
//   node tools/imagine/embed.mjs          writes it        (after any change in app/js/pages/imagine/* or app/css/imagine.css)
//   node tools/imagine/embed.mjs --check  says if it is old (tests/tools/imagine-embed.test.mjs asks the same)
// The team's WordPress page holds two lines — <div id="ibtekr-imagine"></div> and the <script> of this file; WordPress itself is never
// written to from here. The panel's own rules are left out of the styles: a visitor of the store does not download them.
// And app/imagine-buttons.js (decision 34): the one line the store carries on every page — the buttons of the product pages and the links
// to the popup; small, and it brings the file above when somebody reaches for a button (window.IBImaginePop = «the popup alone»).
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = new URL('../../app/', import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), 'utf8');
export const OUT = 'imagine-embed.js', BUTTONS = 'imagine-buttons.js', SELLER = 'smart-seller.js';
// the page's files in its own order (app/imagine.html), the store's cart in place of buy.js
export const FILES = ['frame', 'api', 'boot', 'discount', 'home', 'app', 'studio', 'site-cart'].map((f) => `js/pages/imagine/${f}.js`);

// the public settings only (app/config.js: the project's address and its publishable key)
const config = () => { const w = {}; new Function('window', read('config.js'))(w); return { supabaseUrl: w.IB_CONFIG.supabaseUrl, supabaseAnonKey: w.IB_CONFIG.supabaseAnonKey }; };
const noHead = (js) => js.replace(/^\s*\/\*[\s\S]*?\*\/\s*/, ''); // a file's opening comment stays in the file
const lean = (js) => noHead(js).replace(/^\s*(?:\/\/.*|\/\*.*\*\/)\n/gm, ''); // every page of the store downloads it: no lines of words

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
    if (!el && window.IBImaginePop) { run(null); return; } // over any other page of the store: the popup alone (imagine-buttons.js brought us)
    if (!el) { el = document.createElement('div'); el.id = 'ibtekr-imagine'; if (me && me.parentNode && me.parentNode !== document.head) me.parentNode.insertBefore(el, me); else document.body.appendChild(el); }
    if (!el.shadowRoot && el.attachShadow) run(el); // the lines pasted twice = one page
  }
  if (document.getElementById('ibtekr-imagine') || window.IBImaginePop || document.readyState !== 'loading') start(); else document.addEventListener('DOMContentLoaded', start);
  function run(el) {
window.IB_CONFIG = window.IB_CONFIG || ${JSON.stringify(config())};
window.IBImagineHost = { el: el, css: ${JSON.stringify(css).replace(/\\n/g, '\\n')} };
${code.map(noHead).join('\n')}
  }
})();
`;
}

export function buildButtons() {
  return `/* «تخيّل مع ابتكر» — MADE BY tools/imagine/embed.mjs from app/js/pages/imagine/buttons.js and site-buttons.js. Do not edit it here:
   change those and run  node tools/imagine/embed.mjs  (decision 34 in docs/superpowers/plans/2026-12-23-imagine.md). */
(function () {
  if (window.IBImagineLoader) return; // the line pasted twice = once
  window.IBImagineLoader = { src: (document.currentScript || {}).src || '', api: ${JSON.stringify(config().supabaseUrl)} };
${lean(read('js/pages/imagine/buttons.js'))}
${lean(read('js/pages/imagine/site-buttons.js'))}
})();
`;
}

// «البائع الذكي» (docs/superpowers/plans/2026-12-26-smart-seller.md task 2): app/smart-seller.js — the one line the store carries on every
// page for the seller; its rules (seller-say.js, the same file as the server's) and the store's side (seller/site-seller.js)
export function buildSeller() {
  return `/* «البائع الذكي» — MADE BY tools/imagine/embed.mjs from app/js/pages/seller-say.js and seller/site-seller.js. Do not edit it here:
   change those and run  node tools/imagine/embed.mjs  (task 2 in docs/superpowers/plans/2026-12-26-smart-seller.md). */
(function () {
  if (window.IBSellerKit) return; // the line pasted twice = once
  window.IBSellerKit = { api: ${JSON.stringify(config().supabaseUrl)} };
${lean(read('js/pages/seller-say.js'))}
${lean(read('js/pages/seller/site-seller.js'))}
})();
`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) for (const [out, made] of [[OUT, build()], [BUTTONS, buildButtons()], [SELLER, buildSeller()]]) {
  let old = ''; try { old = read(out); } catch { old = ''; }
  if (process.argv.includes('--check')) { if (made !== old) { console.error('app/' + out + ' is old: node tools/imagine/embed.mjs'); process.exitCode = 1; } else console.log('app/' + out + ' is up to date'); }
  else { writeFileSync(new URL(out, ROOT), made); console.log('app/' + out, (made.length / 1024).toFixed(0) + ' KB'); }
}
