// The checker of the storefront's code (tools/storefront/check.mjs): every rule is broken once on purpose and has to
// be caught, the clean way of the same thing has to stay quiet, and the storefront itself has nothing beyond what was
// there before the rules.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { COPIES } from '../../tools/storefront/check/files.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const CHECK = join(ROOT, 'tools/storefront/check.mjs');

/** Reads many samples in one go: [path, text] → the rules that were found in each. */
function rulesIn(samples) {
  const dir = mkdtempSync(join(tmpdir(), 'sf-check-'));
  try {
    const input = join(dir, 'in.json');
    const script = join(dir, 'read.mjs');
    writeFileSync(input, JSON.stringify(samples));
    writeFileSync(
      script,
      [
        `import { read } from ${JSON.stringify(join(ROOT, 'tools/storefront/check/run.mjs'))};`,
        "import { readFileSync } from 'node:fs';",
        `const all = JSON.parse(readFileSync(${JSON.stringify(input)}, 'utf8'));`,
        'const rules = ([path, text]) => [...new Set(read(path, text).found.map((one) => one.rule))];',
        'console.log(JSON.stringify(all.map(rules)));',
      ].join('\n'),
    );
    const said = execFileSync(process.execPath, ['--expose-internals', '--no-warnings', script], { encoding: 'utf8' });
    return JSON.parse(said);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const PAGE = 'storefront/pages/sample.js';
const SERVER = 'storefront/server/sample.js';
const LIB = 'storefront/lib/sample.js';
const SRC = 'storefront/src/js/sample.js';
const DOOR = 'supabase/functions/store-checkout/sample.ts';
const CSS = 'storefront/src/css/sample.css';
const SQL = 'supabase/migrations/0384_sample.sql';
const TEST = 'tests/e2e/storefront-sample.spec.mjs';
const SAID = '/** What it gives. */\n';
const lines = (n) => Array.from({ length: n }, (_, i) => `  total += ${i};`).join('\n');
const PANEL = 'app/js/pages/store-sample.js';
const shared = (body) => `(function (root) {\n${body}\n})(globalThis);`;
const part = (_, i) => `  function part${i}(one) {\n    return one + ${i};\n  }`;
const parts = (n) => Array.from({ length: n }, part).join('\n');

/** [the rule, where, the broken way, the clean way] */
const CASES = [
  ['F0', LIB, 'const = 1;', 'const one = 1;'],
  ['F1', LIB, `const long = '${'x'.repeat(130)}';`, `const long = '${'x'.repeat(60)}';`],
  ['F1', SQL, `-- ${'x'.repeat(160)}`, `-- written by tools/storefront/words.mjs\n-- ${'x'.repeat(160)}`],
  ['O2', LIB, '\n'.repeat(320), '\n'.repeat(280)],
  [
    'F2',
    LIB,
    `${SAID}export function sum(total) {\n${lines(50)}\n  return total;\n}`,
    `${SAID}export function sum(total) {\n${lines(20)}\n  return total;\n}`,
  ],
  [
    'F2',
    LIB,
    'const pick = (one, two, three, four, five) => one;',
    'const pick = ({ one, two, three, four, five }) => one;',
  ],
  [
    'F2',
    LIB,
    'function deep(list) {\n  for (const row of list) {\n    if (row) {\n      for (const cell of row) {\n' +
    '        if (cell) return cell;\n      }\n    }\n  }\n  return null;\n}',
    'function flat(list) {\n  for (const row of list) {\n    if (row) return row;\n  }\n  return null;\n}',
  ],
  // a rule shared with the system is one function around the whole file: that one is the file, those inside it are not
  ['F2', LIB, shared(`  function sum(total) {\n${lines(50)}\n    return total;\n  }`), shared(parts(20))],
  ['F2', LIB, `const one = 1;\n${shared(parts(20))}`, shared(parts(20))],
  ['O10', PANEL, 'const KINDS = [];', shared('  const KINDS = [];')],
  ['F3', LIB, 'let one = 1; let two = 2;', 'let one = 1;\nlet two = 2;'],
  [
    'F4',
    LIB,
    "const kind = (n) => (n > 2 ? 'many' : n > 1 ? 'two' : 'one');",
    "const kind = (n) => (n > 1 ? 'many' : 'one');",
  ],
  ['F5', LIB, 'function total(l, f) {\n  return l + f;\n}', 'function total(lines, fees) {\n  return lines + fees;\n}'],
  ['F6', LIB, 'var one = 1;', 'const one = 1;'],
  ['F7', LIB, 'const same = (one, two) => one == two;', 'const none = (one) => one == null;'],
  ['F8', LIB, 'export const one = 1;', `${SAID}export const one = 1;`],
  ['F9', LIB, '// TODO: the other half\nconst one = 1;', '// the other half is in two.js\nconst one = 1;'],
  ['F9', LIB, '// const old = read();\nconst one = 1;', '// what was read is kept\nconst one = 1;'],
  [
    'F10',
    LIB,
    'try {\n  go();\n} catch {}',
    'try {\n  go();\n} catch {\n  // the storage is closed in a private window: the page still works\n}',
  ],
  [
    'F11',
    DOOR,
    "const res = await fetch(url, { method: 'POST' });",
    'const res = await fetch(url, { signal: AbortSignal.timeout(5000) });',
  ],
  [
    'F12',
    LIB,
    'function one(row) {\n  if (row) {\n    return 1;\n  } else {\n    return 2;\n  }\n}',
    'function one(row) {\n  if (row) return 1;\n  return 2;\n}',
  ],
  ['F13', CSS, '.sf-a { margin-left: 4px }', '.sf-a { margin-inline-start: 4px }'],
  ['F13', CSS, '.sf-a { color: #fff }', '.sf-a { color: var(--color-text-primary) }'],
  ['F13', CSS, '.card { padding: 4px }', '.sf-card { padding: 4px }'],
  ['F13', CSS, '.sf-a { transition: height .2s }', '.sf-a { transition: transform .2s }'],
  ['F13', CSS, '.sf-a { color: inherit !important }', '.sf-a { color: inherit }'],
  ['F15', LIB, 'draw(card, true, false);', 'draw(card, { wide: true, sale: false });'],
  ['O3', LIB, "import { card } from '../ui/card.js';", "import { off } from './off.js';"],
  ['O3', SRC, "import { cart } from '../../words/cart.js';", "import { addLine } from '../../lib/cart.js';"],
  ['O5', PAGE, "const title = 'السلة';", 'const title = words.title;'],
  ['O5', PAGE, 'const pageHtml = `<h1>Your cart is empty</h1>`;', 'const pageHtml = `<h1>${esc(words.empty)}</h1>`;'],
  ['O6', PAGE, "const home = 'https://ibtekr.club/';", 'const home = site.url;'],
  ['O6', PAGE, "const chat = 'https://wa.me/201000000000';", 'const chat = `https://wa.me/${digits}`;'],
  ['G1', PAGE, 'const rowHtml = `<b>${row.name}</b>`;', 'const rowHtml = `<b>${esc(row.name)}</b>`;'],
  ['G1', PAGE, 'const rowHtml = `<b>${String(row.name)}</b>`;', 'const rowHtml = `<b>${cardHtml}</b>`;'],
  [
    'G1',
    PAGE,
    'const linkHtml = `<a href="${esc(row.to)}">x</a>`;',
    'const linkHtml = `<a href="${href(row.to)}">x</a>`;',
  ],
  ['G2', SRC, 'box.innerHTML = answer;', 'box.textContent = answer;'],
  ['G2', SRC, "box.insertAdjacentHTML('beforeend', answer);", 'box.append(node);'],
  ['G2', SRC, 'eval(answer);', 'run(answer);'],
  ['G3', PAGE, 'const boxHtml = `<div style="color:red">x</div>`;', 'const boxHtml = `<div class="sf-red">x</div>`;'],
  ['G3', PAGE, 'const boxHtml = `<div onclick="go()">x</div>`;', 'const boxHtml = `<div data-sf-go>x</div>`;'],
  ['G12', DOOR, 'console.log(order);', 'console.error(clean(error));'],
  [
    'G15',
    SQL,
    'create table public.shop_x (id int);',
    [
      'create table public.shop_x (id int);',
      'alter table public.shop_x enable row level security;',
      'revoke all on public.shop_x from anon, authenticated;',
      'grant all on public.shop_x to service_role;',
    ].join('\n'),
  ],
  [
    'G15',
    SQL,
    '-- one\ncreate function public.shop_one() returns int language sql security definer as $$ select 1 $$;',
    [
      '-- one',
      'create function public.shop_one() returns int',
      'language sql security definer set search_path = public as $$ select 1 $$;',
      'revoke execute on function public.shop_one() from public, anon;',
    ].join('\n'),
  ],
  ['G16', LIB, 'const id = Math.random();', 'const id = crypto.randomUUID();'],
  ['G16', LIB, `const key = 'ck_${'0123456789abcdef'.repeat(2)}';`, 'const key = env.WOO_CK;'],
  ['G17', SRC, 'location.href = answer.to;', 'location.href = ownPath(answer.to);'],
  ['G18', PAGE, "import swiper from 'swiper';", "import { card } from '../ui/card.js';"],
  ['G18', SERVER, "import { PGlite } from '@electric-sql/pglite';", "import { readCached } from './door.js';"],
  ['C7', LIB, 'const day = new Date(at).toISOString().slice(0, 10);', 'const day = cairoDay(at);'],
  ['C8', SERVER, "const kept = 'public, s-maxage=60';", "const kept = 'public, max-age=60';"],
  [
    'G22',
    DOOR,
    "const { data } = await db.from('orders').select('id');",
    "const { data } = await db.rpc('shop_facts', ask);",
  ],
  [
    'G22',
    DOOR,
    "const { data } = await deps.db.from('shop_uploads').select('id');",
    "const { data } = await deps.db.storage.from('shop-uploads').download(path);",
  ],
  [
    'Q4',
    TEST,
    "test('one', async ({ page }) => {\n  await page.waitForTimeout(500);\n});",
    "test('one', async ({ page }) => {\n  await page.locator('h1').waitFor();\n});",
  ],
  ['Q4', TEST, "test.skip('one', () => {});", "test('one', () => {});"],
];

test('every rule catches the broken way, and leaves the clean way alone', () => {
  const said = rulesIn(CASES.flatMap(([, path, bad, good]) => [[path, bad], [path, good]]));
  CASES.forEach(([rule, , bad, good], i) => {
    assert.ok(said[i * 2].includes(rule), `${rule} was not caught in: ${bad.slice(0, 90)}`);
    assert.ok(!said[i * 2 + 1].includes(rule), `${rule} was said of the clean way: ${good.slice(0, 90)}`);
  });
});

test('the whole shop on one machine may bring its own Postgres, and no other file may', () => {
  const pglite = "import { PGlite } from '@electric-sql/pglite';";
  const places = ['tools/storefront/whole.mjs', 'tools/storefront/real/database.mjs', 'tools/storefront/serve.mjs'];
  assert.deepEqual(rulesIn(places.map((path) => [path, pglite])), [[], [], ['G18']]);
});

/** The code of a file without the way it is written: its tree, with no places in it, and no braces around one line. */
function codeOf(path) {
  const script = [
    `import { parse } from ${JSON.stringify(join(ROOT, 'tools/storefront/check/parse.mjs'))};`,
    "import { readFileSync } from 'node:fs';",
    `const { tree } = parse(readFileSync(${JSON.stringify(join(ROOT, path))}, 'utf8'), 'js');`,
    "const placed = new Set(['start', 'end', 'loc', 'raw']);",
    "const bare = (one) => (one?.type === 'BlockStatement' && one.body.length === 1 ? one.body[0] : one);",
    'console.log(JSON.stringify(tree, (key, value) => (placed.has(key) ? undefined : bare(value))));',
  ].join('\n');
  const args = ['--expose-internals', '--no-warnings', '--input-type=module', '-e', script];
  return execFileSync(process.execPath, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
}

test('a copy of a live file is not judged by the style of the shop, and it is the same code', () => {
  for (const [copy, live] of COPIES) assert.equal(codeOf(copy), codeOf(live), `${copy} is not the code of ${live}`);
  const bad = 'var a = 1;';
  assert.deepEqual(rulesIn([...COPIES.keys()].map((path) => [path, bad])), [...COPIES.keys()].map(() => []));
});

test('the same lines in two files are one function, and a twin in _shared is not a copy', () => {
  const body = Array.from({ length: 14 }, (_, i) => `  total += rows[${i}].price * rows[${i}].qty;`).join('\n');
  const text = `${SAID}export function sum(rows) {\n  let total = 0;\n${body}\n  return total;\n}\n`;
  const dir = mkdtempSync(join(tmpdir(), 'sf-copy-'));
  try {
    writeFileSync(
      join(dir, 'run.mjs'),
      [
        `import { copiesOf } from ${JSON.stringify(join(ROOT, 'tools/storefront/check/copies.mjs'))};`,
        `import { parse } from ${JSON.stringify(join(ROOT, 'tools/storefront/check/parse.mjs'))};`,
        `const { tokens } = parse(${JSON.stringify(text)}, 'js');`,
        'const count = (one, two) => {',
        '  let found = 0;',
        '  copiesOf([{ path: one, tokens }, { path: two, tokens }], () => { found += 1; });',
        '  return found;',
        '};',
        'console.log(JSON.stringify([',
        "  count('storefront/lib/a.js', 'storefront/lib/b.js'),",
        "  count('storefront/lib/a.js', 'supabase/functions/_shared/a.js'),",
        "  count('storefront/lib/a.js', 'app/js/pages/store-lib-a.js'),",
        ']));',
      ].join('\n'),
    );
    const said = execFileSync(process.execPath, ['--expose-internals', '--no-warnings', join(dir, 'run.mjs')], {
      encoding: 'utf8',
    });
    const [copy, ofServer, ofDashboard] = JSON.parse(said);
    assert.ok(copy > 0, 'a copy was not seen');
    assert.deepEqual([ofServer, ofDashboard], [0, 0], 'a twin was called a copy');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the storefront has nothing beyond what was there before the rules, and the checker keeps its own rules', () => {
  const all = spawnSync(process.execPath, [CHECK, '--all'], { encoding: 'utf8' });
  assert.equal(
    all.status,
    0,
    `run: node tools/storefront/check.mjs --all\n${all.stdout.split('\n').slice(0, 30).join('\n')}`,
  );
  const known = JSON.parse(readFileSync(join(ROOT, 'tools/storefront/check/known.json'), 'utf8'));
  assert.deepEqual(Object.keys(known).filter((path) => path.startsWith('tools/storefront/check')), []);
});
