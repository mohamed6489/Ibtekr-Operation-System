// What every member downloads at every sign-in, though few of them will open the shop (rule L1): the page of the shop
// brings one small file with it, and loads the rest of itself when somebody opens it.
import { gzipSync } from 'node:zlib';

const SHELL = 'app/index.html';
const ENTRY = 'js/pages/store-main.js'; // it registers the page, and asks for the others
const MOST_KB = 6; // what that one file may weigh, compressed as it travels
const OF_THE_SHOP = /^(js\/(pages\/(store-|product-(terms|problems|choices))|adapter\/storefront)|css\/store-)/;
const LOADED = /<(?:script|link)\b[^>]*?\b(?:src|href)="([^"?]+)"/g;

/** The files of the shop that are loaded with the system itself, and an entry that has grown too heavy. */
export function light(tree, report) {
  const shell = tree.now(SHELL) ?? '';
  for (const [index, line] of shell.split('\n').entries()) {
    for (const [, path] of line.matchAll(LOADED)) {
      if (!OF_THE_SHOP.test(path) || path === ENTRY) continue;
      report(SHELL, index + 1, `${path} is loaded at every sign-in: the page of the shop loads it when it is opened`);
    }
  }
  const kb = gzipSync(tree.now(`app/${ENTRY}`) ?? '').length / 1024;
  if (kb > MOST_KB) report(`app/${ENTRY}`, 1, `${kb.toFixed(1)} KB at every sign-in, and ${MOST_KB} is the most`);
}
