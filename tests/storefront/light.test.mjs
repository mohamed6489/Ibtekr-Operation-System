// The shop is light (rule L2): what the styles and the scripts of each kind of page weigh, compressed as they travel.
// Every script is counted with what it imports, once. The pictures and the letters have their own tests.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

import { assets } from '../../storefront/ui/assets.js';

const PUBLIC = new URL('../../storefront/public', import.meta.url);
const STYLES = 14; // KB
const SCRIPTS = { looking: 30, doing: 45 }; // KB: a page to look at, and a page a customer does something on
const LOOKING = [
  'home',
  'shop',
  'category',
  'brand',
  'attribute',
  'store',
  'collection',
  'search',
  'wishlist',
  'posts',
];
const DOING = ['product', 'page', 'cart', 'checkout', 'thanks', 'login', 'account', 'track'];
const IMPORTED = /\b(?:from|import)\s*\(?\s*['"]\.\/([\w.-]+\.js)['"]/g;

const bytesOf = (address) => readFileSync(new URL(PUBLIC.href + address));
const ours = (address) => address.startsWith('/_sf/');

/** These files and everything they import, each once. */
function withImports(addresses) {
  const all = new Set();
  const waiting = [...addresses];
  while (waiting.length) {
    const address = waiting.pop();
    if (all.has(address)) continue;
    all.add(address);
    for (const [, name] of String(bytesOf(address)).matchAll(IMPORTED)) waiting.push(`/_sf/${name}`);
  }
  return [...all];
}

/** What these files weigh as they travel, in KB. */
const weight = (addresses) => addresses.reduce((sum, one) => sum + gzipSync(bytesOf(one)).length, 0) / 1024;

for (const kind of [...LOOKING, ...DOING]) {
  const most = LOOKING.includes(kind) ? SCRIPTS.looking : SCRIPTS.doing;
  test(`light: ${kind} has styles under ${STYLES} KB and scripts under ${most} KB`, () => {
    const styles = weight(assets.css(kind).filter(ours));
    const scripts = weight(withImports([...assets.js(kind), ...assets.preload(kind)].filter(ours)));
    assert.ok(styles <= STYLES, `the styles of ${kind} weigh ${styles.toFixed(1)} KB`);
    assert.ok(scripts <= most, `the scripts of ${kind} weigh ${scripts.toFixed(1)} KB`);
  });
}
