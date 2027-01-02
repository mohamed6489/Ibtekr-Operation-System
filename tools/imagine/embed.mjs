// «تخيّل مع ابتكر» inside a page of the store (decisions 25–26 in docs/superpowers/plans/2026-12-23-imagine.md): makes app/imagine-embed.js,
// one file from the customer page's own files, so there is one page to keep and nothing to build at deploy time.
//   node tools/imagine/embed.mjs          writes it        (after any change in app/js/pages/imagine/* or app/css/imagine.css)
//   node tools/imagine/embed.mjs --check  says if it is old (tests/tools/imagine-embed.test.mjs asks the same)
// The team's WordPress page holds two lines — <div id="ibtekr-imagine"></div> and the <script> of this file; WordPress itself is never
// written to from here. The panel's own rules are left out of the styles: a visitor of the store does not download them.
// And app/imagine-buttons.js (decision 34): the one line the store carries on every page — the buttons of the product pages and the links
// to the popup; small, and it brings the file above when somebody reaches for a button (window.IBImaginePop = «the popup alone»).
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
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

// «البائع الذكي» on the new site (SF-021 §3): the same rules file and the same page file, with the four things the old
// store's page gave it replaced by the new page's own: the product's number, price and stock off `data-sf-product` on
// `<main>`, the cart off `sf:cart`, the thank-you and the checkout off the new addresses, and the answer asked through
// the shop's own door (`/api?seller`) instead of the function's address. The rules, the bubble and the voice are the
// same code; the old site keeps its bytes (21.1). The rules come as a file, because the CSP has no inline `<style>`,
// and there are two of them: the sheet is written in the page's language.
const SELLER_SWAPS = [
  ['  const id = Number((/(?:^|\\s)postid-(\\d+)(?=\\s|$)/.exec(body) || [])[1]);',
    '  const main = document.querySelector(\'main[data-sf-product]\');\n  const id = Number(main && main.dataset.sfProduct);'],
  ["  if (!id || !has('single-product') || S.silenced(mem, now)) return;",
    '  if (!id || S.silenced(mem, now)) return;'],
  ["  if (has('woocommerce-order-received') || /\\/order-received\\//.test(location.pathname)) mem.order = now; // the thank-you page",
    "  if (/\\/(ar\\/)?thanks\\//.test(location.pathname)) mem.order = now; // the thank-you page"],
  ["  else if (has('woocommerce-checkout')) mem.checkout = now; // the payment page opened — the thank-you page would come after it",
    "  else if (/\\/(ar\\/)?checkout\\//.test(location.pathname)) mem.checkout = now; // the payment page opened"],
];

/** The seller's four reads, and the door it asks, as the new site gives them. */
function sellerSwaps(code) {
  let out = code;
  for (const [old, now] of SELLER_SWAPS) {
    if (!out.includes(old)) throw new Error('a seller line moved: ' + old.slice(0, 46));
    out = out.replace(old, now);
  }
  return out;
}

/** The seller's build for the new site: the code, and the two sheets it asks for by the page's language. */
export function buildSellerStore() {
  const say = read('js/pages/seller-say.js');
  let page = read('js/pages/seller/site-seller.js');
  const cssAt = page.indexOf('  const CSS = `');
  const cssEnd = page.indexOf('`;', cssAt);
  if (cssAt < 0 || cssEnd < 0) throw new Error('the seller’s sheet moved');
  const cssSource = page.slice(cssAt + '  const CSS = `'.length, cssEnd);
  const sheetOf = (en) => new Function('EN', 'return `' + cssSource + '`')(en);
  page = sellerSwaps(page);
  const price = /  function priceNow\(\) \{\n[\s\S]*?\n  \}\n/.exec(page);
  const stock = /  const stockNow = \(\) => \([\s\S]*?\);\n/.exec(page);
  const cart = /  function cartNow\(\) \{\n[\s\S]*?\n  \}\n/.exec(page);
  if (!price || !stock || !cart) throw new Error('a seller read moved');
  page = page.replace(price[0], "  const priceNow = () => Number(main && main.dataset.sfPriceNow) || 0;\n")
    .replace(stock[0], "  const stockNow = () => (main && main.dataset.sfStock === 'out' ? 'out' : 'in');\n")
    .replace(cart[0], `  function cartNow() {
    try {
      const held = JSON.parse(localStorage.getItem('sf:cart') || '[]'); if (!Array.isArray(held)) return null;
      const n = held.reduce((sum, one) => sum + (Number(one.qty) || 1), 0);
      const total = held.reduce((sum, one) => sum + (Number(one.qty) || 1) * (Number(one.price) || 0), 0);
      return { count: n, total };
    } catch (e) { return null; }
  }
`)
    .replace("String(KIT.api || '') + '/functions/v1/imagine?seller=' + id + '&lang=' + LANG",
      "'/api?seller=' + id + '&lang=' + LANG")
    .replace('root.innerHTML = `<style>${CSS}</style>', 'root.innerHTML = `')
    .replace(/style="/g, 'data-sf-css="');
  // the sheet comes as a file, once, and every data-sf-css is applied after the draw (the CSP allows the second, not the first)
  const before = '  function draw() {';
  if (!page.includes(before)) throw new Error('the seller’s draw moved');
  page = page.replace(before, `  function styles() {
    if (root.querySelector('link[data-sf-seller]')) return;
    const link = document.createElement('link'); link.rel = 'stylesheet';
    link.href = '/imagine/seller-' + LANG + '.css'; link.setAttribute('data-sf-seller', ''); root.appendChild(link);
  }
  function applyCss() {
    if (!root.adoptedStyleSheets.length) {
      const made = new CSSStyleSheet();
      root.adoptedStyleSheets = [made];
    }
    const made = root.adoptedStyleSheets[0];
    root.querySelectorAll('[data-sf-css]').forEach((one) => {
      if (one.dataset.sfCssDone === '1') return;
      one.dataset.sfCssDone = '1';
      const key = 'c' + made.cssRules.length + '-' + Math.random().toString(16).slice(2, 6);
      one.setAttribute('data-sf-css-key', key);
      try { made.insertRule('[data-sf-css-key="' + key + '"]{' + one.dataset.sfCss + '}', made.cssRules.length); } catch (e) { }
    });
  }
${before}`);
  const drawn = /    document\.body\.append\(host\); draw\(\);/;
  if (!drawn.test(page)) throw new Error('the seller’s mount moved');
  page = page.replace('    document.body.append(host); draw();', '    document.body.append(host); styles(); draw();');
  const endOfDraw = /root\.innerHTML = `([\s\S]*?)`;\n  \}/;
  if (!endOfDraw.test(page)) throw new Error('the seller’s markup moved');
  // the draw replaces everything in the shadow root, so the sheet goes back after every draw, not once before the first
  page = page.replace(endOfDraw, (whole, markup) => 'root.innerHTML = `' + markup + '`;\n    styles(); applyCss();\n  }');
  return { code: `/* «البائع الذكي» on the new site — MADE BY tools/imagine/embed.mjs (store build). Do not edit it here. */
(function () {
  if (window.IBSellerKit) return; // the line pasted twice = once
  window.IBSellerKit = { api: '' };
${say}
${page}
})();
`, css: { ar: sheetOf(false), en: sheetOf(true) } };
}

/**
 * The store's own build (SF-021): the same page files, and three differences the new site needs and the old one must not
 * have — the shop's cart in place of WooCommerce's, `style="` turned into `data-sf-css="` with a small observer that
 * applies it (the CSP has no `unsafe-inline`), and the rules as a file of their own for a `<link>` instead of a `<style>`.
 * It is written into `storefront/src` so `tools/storefront/assets.mjs` gives it a hashed name like every other file.
 */
// the shopper's photo, read without a blob: the new site's CSP has no blob: for pictures, so the file becomes an
// ImageBitmap and the canvas draws that. The old site keeps `createObjectURL` — its bytes must not change (21.1).
const PHOTO_OLD = [
  "  const u = URL.createObjectURL(file), im = new Image(); im.onerror = () => { URL.revokeObjectURL(u); toast(L10().badPhoto); };",
  '    const W = im.naturalWidth, H = im.naturalHeight,',
  'c.getContext(\'2d\').drawImage(im, (W - cw) / 2',
  'c.width, c.height); URL.revokeObjectURL(u); done(',
  '  im.src = u;',
];
const PHOTO_NEW = [
  '  const im = {}, bit = createImageBitmap(file); bit.catch(() => toast(L10().badPhoto));',
  '    const W = im.naturalWidth, H = im.naturalHeight,',
  'c.getContext(\'2d\').drawImage(im.bit, (W - cw) / 2',
  'c.width, c.height); done(',
  '  bit.then((b) => { im.bit = b; im.naturalWidth = b.width; im.naturalHeight = b.height; im.onload(); });',
];

/** The shopper's photo without a blob, and every other line of the old page as it was. */
function noBlob(code) {
  let out = code;
  PHOTO_OLD.forEach((one, i) => {
    if (!out.includes(one)) throw new Error('the photo line moved: ' + one.slice(0, 40));
    out = out.replace(one, PHOTO_NEW[i]);
  });
  return out;
}

export function buildStore(cssHref = '') {
  const files = ['frame', 'api', 'boot', 'discount', 'home', 'app', 'studio'].map((f) => read(`js/pages/imagine/${f}.js`));
  const cart = readFileSync(new URL('../../storefront/src/js/imagine-cart.js', import.meta.url), 'utf8');
  // `style.cssText` is an inline style too, and the CSP refuses it: the two places that use it set the properties one
  // by one instead (CSSOM, which the policy allows)
  const code = noBlob([...files, cart].map(noHead).join('\n').replace(/style="/g, 'data-sf-css="'))
    // what the design hands the cart says whether a piece is sold in choices, so the cart can wait for a choice
    .replace("map(it=>({id:it.id,qty:sel[it.id].qty}))", "map(it=>({id:it.id,qty:sel[it.id].qty,opts:!!P(it.id).opts}))")
    .replace(/over\.style\.cssText = '([^']*)'/, (whole, text) => `css(over, '${text}')`)
    .replace(/t\.style\.cssText = '([^']*)'/, (whole, text) => `css(t, '${text}')`)
    // the frame makes a <style> for the rules the host gives it; on this site the rules are a file, so an empty one is
    // never appended — a <style> element at all is an inline style to the CSP
    .replace("const st = document.createElement('style'); st.textContent = kit.css;",
      "const st = document.createElement('style'); st.textContent = kit.css || '';")
    .replace('root.append(st, w); return [root, w];',
      "if (kit.css) root.append(st); root.append(w); return [root, w];");
  const css = cssFor(read('css/imagine.css'), files.join('\n'));
  return { code: `/* «تخيّل مع ابتكر» on the new site — MADE BY tools/imagine/embed.mjs (store build). Do not edit it here. */
(function () {
  var me = document.currentScript;
  function start() {
    var el = document.getElementById('ibtekr-imagine');
    if (!el && window.IBImaginePop) { run(null); return; }
    if (!el) { el = document.createElement('div'); el.id = 'ibtekr-imagine'; if (me && me.parentNode && me.parentNode !== document.head) me.parentNode.insertBefore(el, me); else document.body.appendChild(el); }
    if (!el.shadowRoot && el.attachShadow) run(el);
  }
  if (document.getElementById('ibtekr-imagine') || window.IBImaginePop || document.readyState !== 'loading') start(); else document.addEventListener('DOMContentLoaded', start);
  function run(el) {
// a style written as text, set property by property: the CSP has no inline styles, and cssText is one of them
function css(node, text) { String(text).split(';').forEach(function (one) { var at = one.indexOf(':'); if (at > 0) node.style.setProperty(one.slice(0, at).trim(), one.slice(at + 1).trim()); }); }
window.IB_CONFIG = window.IB_CONFIG || ${JSON.stringify(config())};
window.IBImagineHost = { el: el, css: '' };
${code}
// the CSP has no inline styles: the rules arrive as a file, and every data-sf-css becomes a rule of its own in a sheet
// built here (insertRule is CSSOM, which the CSP allows; a style attribute is what it refuses)
if (el) { var link = document.createElement('link'); link.rel = 'stylesheet'; link.href = ${JSON.stringify(cssHref)}; el.shadowRoot.appendChild(link);
  var made = new CSSStyleSheet(); el.shadowRoot.adoptedStyleSheets = (el.shadowRoot.adoptedStyleSheets || []).concat([made]);
  var seen = 0;
  function applyCss() {
    el.shadowRoot.querySelectorAll('[data-sf-css]').forEach(function (one) {
      if (one.dataset.sfCssDone === '1') return;
      one.dataset.sfCssDone = '1'; var key = 'c' + (++seen); one.setAttribute('data-sf-css-key', key);
      try { made.insertRule('[data-sf-css-key="' + key + '"]{' + one.dataset.sfCss + '}', made.cssRules.length); } catch (e) { }
    });
  }
  new MutationObserver(applyCss).observe(el.shadowRoot, { childList: true, subtree: true }); applyCss(); }
  }
})();
`, css };
}

// the seller's build, its two sheets, and the page's loader: written beside the store's build, same rules
if (process.argv[1] === fileURLToPath(import.meta.url) && process.argv.includes('--seller')) {
  const made = buildSellerStore();
  const dir = new URL('../../storefront/public/imagine/', import.meta.url);
  mkdirSync(dir, { recursive: true });
  const digest = (text) => createHash('sha256').update(text).digest('hex').slice(0, 10);
  const files = { 'seller.js': made.code, 'seller-ar.css': made.css.ar, 'seller-en.css': made.css.en };
  const same = (file, text) => { try { return readFileSync(file, 'utf8') === text; } catch { return false; } };
  let old = false;
  for (const [name, text] of Object.entries(files)) {
    if (process.argv.includes('--check')) {
      if (!same(new URL(name, dir), `/* ${digest(text)} */\n` + text)) { console.error(name + ' is old'); old = true; }
    } else writeFileSync(new URL(name, dir), `/* ${digest(text)} */\n` + text);
  }
  if (process.argv.includes('--check')) {
    if (old) process.exitCode = 1;
    else console.log('the seller build is up to date');
  } else console.log('storefront/public/imagine/seller.js', (made.code.length / 1024).toFixed(0) + ' KB, and its two sheets');
}

// the store's two files, written where the site's asset build picks them up
if (process.argv[1] === fileURLToPath(import.meta.url) && process.argv.includes('--store')) {
  const made = buildStore('/imagine/imagine.css');
  // the store's own files live beside the site's, under their content: «تخيّل» is fetched when a button is pressed
  const digest = (text) => createHash('sha256').update(text).digest('hex').slice(0, 10);
  // one stable name each, so the loader knows what to ask for; the hash rides in the first line, so a stale build is seen
  const js = new URL('../../storefront/public/imagine/imagine.js', import.meta.url);
  const cssOut = new URL('../../storefront/public/imagine/imagine.css', import.meta.url);
  const same = (file, text) => {
    try {
      return readFileSync(file, 'utf8') === `/* ${digest(text)} */\n` + text;
    } catch (e) {
      return false;
    }
  };
  if (process.argv.includes('--check')) {
    if (!same(js, made.code) || !same(cssOut, made.css)) {
      console.error('the store build is old: node tools/imagine/embed.mjs --store');
      process.exitCode = 1;
    } else console.log('the store build is up to date');
  } else {
    const dir = new URL('../../storefront/public/imagine/', import.meta.url);
    mkdirSync(dir, { recursive: true });
    // only the pair that is current stays: a hashed name nothing points at is a file nobody reads
    for (const name of readdirSync(dir)) if (/^imagine\.[0-9a-f]{10}\.(js|css)$/.test(name)) rmSync(new URL(name, dir));
    writeFileSync(js, `/* ${digest(made.code)} */\n` + made.code);
    writeFileSync(cssOut, `/* ${digest(made.css)} */\n` + made.css);
    console.log('storefront/public/imagine/' + js.pathname.split('/').pop(), (made.code.length / 1024).toFixed(0) + ' KB');
    console.log('storefront/public/imagine/' + cssOut.pathname.split('/').pop(), (made.css.length / 1024).toFixed(0) + ' KB');
  }
}
if (process.argv[1] === fileURLToPath(import.meta.url) && !process.argv.includes('--store')) for (const [out, made] of [[OUT, build()], [BUTTONS, buildButtons()], [SELLER, buildSeller()]]) {
  let old = ''; try { old = read(out); } catch { old = ''; }
  if (process.argv.includes('--check')) { if (made !== old) { console.error('app/' + out + ' is old: node tools/imagine/embed.mjs'); process.exitCode = 1; } else console.log('app/' + out + ' is up to date'); }
  else { writeFileSync(new URL(out, ROOT), made); console.log('app/' + out, (made.length / 1024).toFixed(0) + ' KB'); }
}
