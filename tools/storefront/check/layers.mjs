// Where things live: who takes from whom (O3), the words that show (O5), what belongs to the settings (O6), and
// libraries (G18).
import { LAYERS } from './files.mjs';
import { calledName } from './names.mjs';
import { isFunction, lineOf, walk } from './parse.mjs';

const SECRETS = /\b[srp]k_(live|test)_\w{8,}|\bc[ks]_[0-9a-f]{20,}|\beyJ[\w-]{20,}\.|-{5}BEGIN [A-Z ]*PRIVATE KEY/;
// wa.me alone is WhatsApp's address, like facebook.com: with digits after it, it is the shop's number
const OF_THE_SHOP = /ibtekr\.club|supabase\.co\b|wa\.me\/\+?\d|\b01[0125]\d{8}\b/;
const FROM_HERE = /^(\.{1,2}\/|node:)/;
const KNOWN = new Set(['npm:@supabase/supabase-js@2.118.0', 'jsr:@std/assert@1', '@playwright/test']);
/** The Postgres of the whole shop on one machine: allowed where that shop is built, and nowhere else (contract §13). */
const WHOLE = /^tools\/storefront\/(whole|real\/database)\.mjs$/;
const isOfWhole = (path, source) => WHOLE.test(path) && /^@electric-sql\/pglite(\/|$)/.test(source);
const ARABIC = /[\u0621-\u064a]/;
const NEVER_OLD = /\bs-maxage=/;
const SPOKEN = /(?:>|\b(?:aria-label|placeholder|title|alt)=")\s*[A-Z][a-z]+(?: [a-z]+)+/;

const layerOf = (from, path) => {
  const full = new URL(from, `file:///${path}`).pathname;
  return full.match(/^\/storefront\/([a-z]+)\//)?.[1];
};

/** Imports: a rule never knows a drawing, a drawing never knows a page, and nothing new comes from outside. */
export function importsOf({ file, tree, report }) {
  const may = file.layer ? LAYERS[file.layer] : null;
  for (const node of tree.body.filter((one) => one.source)) {
    const source = String(node.source.value);
    const isNew = !FROM_HERE.test(source) && !KNOWN.has(source) && !isOfWhole(file.path, source);
    if (isNew) report('G18', lineOf(node), `"${source}": a new library needs a decision`);
    const layer = layerOf(source, file.path);
    if (may && layer && !may.includes(layer)) {
      const from = may.join(', ') || 'nothing';
      report('O3', lineOf(node), `${file.layer}/ takes from ${layer}/ (it may take from: ${from})`);
    }
  }
}

function textOf(node) {
  if (node.type === 'TemplateElement') return node.value.raw;
  return node.type === 'Literal' && typeof node.value === 'string' ? node.value : null;
}

/** The words of the file: keys never, the shop's own names from the settings, and what shows from storefront/words/. */
export function textsOf({ file, tree, report }) {
  const shows = file.layer && !['words', 'lib'].includes(file.layer);
  const ofCode = !file.test && !file.path.startsWith('tools/');
  walk(tree, (node) => {
    const text = textOf(node);
    if (text === null) return;
    if (SECRETS.test(text)) report('G16', lineOf(node), 'this looks like a key');
    if (ofCode && NEVER_OLD.test(text)) {
      report('C8', lineOf(node), 's-maxage: the edge then never gives an old page while it reads the new one');
    }
    if (ofCode && OF_THE_SHOP.test(text)) {
      report('O6', lineOf(node), 'an address or a number of the shop: from the settings');
    }
    if (shows && (ARABIC.test(text) || SPOKEN.test(text))) {
      report('O5', lineOf(node), 'words that show, outside storefront/words/');
    }
  });
}

/** The tests hold still, and none of them is asleep (Q4). */
export function testsOf({ file, tree, report }) {
  if (!file.test) return;
  walk(tree, (node, above) => {
    const name = calledName(node);
    if (name === 'waitForTimeout') report('Q4', lineOf(node), 'waits by the clock: wait for what you look at');
    const asleep = /^(skip|only|fixme|todo)$/.test(name) && node.callee.type === 'MemberExpression';
    if (asleep && !above.some(isFunction)) report('Q4', lineOf(node), `a test marked .${name}`);
  });
}
