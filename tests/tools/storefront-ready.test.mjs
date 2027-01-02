// The gate of a package (tools/storefront/ready.mjs): a small repository is made, a package breaks each of its rules
// once, and every break has to be named; the same package written properly has to pass without a word.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));

const MAP = (tables) =>
  `create or replace function public.wipe_map() returns table (tbl text)
language sql as $$ values ${tables.map((one) => `('${one}')`).join(', ')} $$;`;

const BASE = {
  'supabase/migrations/0001_first.sql': `create table public.orders (id bigint, number text);\n${
    MAP(['orders', 'moves'])
  }`,
  'supabase/migrations/0002_secret.sql':
    "create function public.names_ok() returns text language sql as $$ select 'fal' $$;",
  'supabase/migrations/0003_patch.sql':
    "do $$ begin perform pg_get_functiondef('public.names_ok()'::regprocedure); end $$;",
  'supabase/functions/_shared/human.js': 'export const TEST_KEY = 1;\nexport const ok = () => true;\n',
  'supabase/functions/sync/index.ts': "const { data } = await db.from('orders').select('id, number');\n",
  'tests/old.test.mjs': 'line one\nline two\n',
  'tools/storefront/check/known.json': '{"storefront/a.js":{"F1":2}}\n',
  'app/index.html': '<script src="js/blocks/28-app.js"></script>\n',
  'app/js/pages/old.js': "h('select', {});\n",
  'app/css/old.css': '.a { color: #fff; }\n',
  'app/css/app.css': ':root { --color-text-primary: #222; }\n',
  'storefront/src/css/old.css': '.sf-old { padding: 0; }\n',
};

const BROKEN = {
  'supabase/migrations/0004_mine.sql': `${MAP(['orders', 'mine'])}
create or replace function public.names_ok() returns text language sql as $$ select 'fal' $$;`,
  'supabase/functions/_shared/human.js': 'export const ok = () => true;\n',
  'supabase/functions/sync/index.ts':
    "const { data } = await db.from('orders').select('id, number, origin');\nawait db.rpc('mine_now');\n",
  'tests/old.test.mjs': 'line one\n',
  'tests/mine.test.mjs': "await page.screenshot({ path: '/downloads/a.png' });\n",
  'tools/storefront/check/known.json': '{"storefront/a.js":{"F1":2},"storefront/mine.js":{"F2":1}}\n',
  'app/index.html':
    '<script src="js/blocks/28-app.js"></script>\n<script type="module" src="js/pages/mine.js"></script>\n' +
    '<script src="js/pages/store-main.js"></script><script src="js/pages/store-look.js"></script>\n',
  'app/js/pages/store-main.js': `const words = '${
    Array.from({ length: 4000 }, (_, i) => i * 7919 % 9973).join(' ')
  }';\n`,
  'app/js/pages/mine.js':
    "h('select', {}); h('button', {}); h('div', { style: 'color:red' }); h('input', {}); h('textarea', {});\n",
  'app/css/mine.css': '.b { color: #123456; font-size: 11px; }\n',
  'shots.mjs': '\n',
  'storefront/src/css/mine.css': '.sf-old { margin: 0; }\n.sf-mine { color: var(--color-nobody); }\n',
  'supabase/migrations/0005_ask.sql':
    "create function public.sf_list(ask jsonb, lang text default 'en') returns jsonb language sql as $$ select ask $$;",
  'supabase/migrations/0006_shop_more.sql':
    `create function public.shop_sum() returns int language sql as $$ select 1 $$;`,
  'supabase/migrations/0007_shop_again.sql':
    `create or replace function public.shop_sum() returns int language sql as $$ select 1 + 1 $$;`,
  'storefront/server/list.js': `export const a = (env, q) => readCached(env, 'sf_list', { kind: 'shop' });
export const b = (env, q) => readCached(env, 'sf_list', q);
export const c = (read) => read('sf_lost', {});\n`,
  'storefront/pages/list.js':
    `export const load = (visit) => ({ list: ['sf_list', { shelf: visit.id }], all: ['sf_gone'] });
`,
};

const CLEAN = {
  'supabase/migrations/0004_mine.sql': `${MAP(['orders', 'moves', 'mine'])}
create function public.mine_now() returns text language sql as $$ select 'now' $$;`,
  'supabase/functions/_shared/human.js':
    'export const TEST_KEY = 1;\nexport const ok = () => true;\nexport const more = 2;\n',
  'supabase/functions/sync/index.ts': `const { data } = await db.from('orders').select('id, number');
// before the migration: the call is refused and the old way goes on
await db.rpc('mine_now');\n`,
  'tests/old.test.mjs': 'line one\nline two\nline three\n',
  'tools/storefront/check/known.json': '{"storefront/a.js":{"F1":1}}\n',
  'app/index.html': '<script src="js/pages/mine.js"></script>\n<script src="js/pages/store-main.js"></script>\n' +
    '<script src="js/blocks/28-app.js"></script>\n',
  'app/js/pages/store-main.js': "window.IBPages.register('shop', {});\n",
  'app/js/pages/mine.js': "Button({ label: 'x' }); h('div', { class: 'mine-row' }); h('input', { type: 'file' });\n",
  'app/css/mine.css': '.mine-row { color: var(--color-text-primary); }\n',
  'storefront/src/css/mine.css': '.sf-mine { color: var(--color-text-primary); inset: var(--sf-gap, 0); }\n',
  'supabase/migrations/0005_ask.sql':
    "create function public.sf_list(ask jsonb, lang text default 'en') returns jsonb language sql as $$ select ask $$;",
  'storefront/server/list.js':
    `/** A list. */\nexport const list = (env, kind) => readCached(env, 'sf_list', { ask: { kind, ids: [1, 2] } });\n`,
  'storefront/pages/list.js': `const KEPT = ['sf_list', 'sf_links'];\n/** What a list reads. */
export const load = ({ ask }) => ({ list: ['sf_list', { ask }], kept: KEPT });\n`,
};

/** Puts files into a folder. */
function put(dir, files) {
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    if (text === null) rmSync(join(dir, path));
    else writeFileSync(join(dir, path), text);
  }
}

// the shop's own first version, on top of what runs today: a package of the next round may change all of it
const SHOP = {
  'supabase/functions/_shared/store-sign.js': 'export const askOf = () => 1;\nexport const sign = () => 2;\n',
  'supabase/functions/_shared/human.js': `${BASE['supabase/functions/_shared/human.js']}export const answerOk = 3;\n`,
  'supabase/functions/store-cart/index.ts': "await db.rpc('sf_cart');\n",
  'tools/storefront/whole.mjs': 'export const whole = 1;\n',
  'tests/storefront/whole.test.mjs': 'the stand-in\n',
  'tests/storefront/cart.test.mjs': "const wrong = 'line';\n",
  'tests/old.test.mjs': 'line one\nthe line the shop wrote\n',
  'tests/real/buys.real.mjs': 'the order is written\n',
  'app/index.html': `<script src="js/pages/store-look.js"></script>\n${BASE['app/index.html']}`,
};
const NEXT = {
  'supabase/migrations/0004_cart.sql':
    "create function public.cart_sum() returns text language sql as $$ select 'sum' $$;",
  'supabase/functions/_shared/store-sign.js': '/** The name of a caller. */\nexport const sign = () => 2;\n',
  'supabase/functions/_shared/human.js': BASE['supabase/functions/_shared/human.js'],
  'supabase/functions/store-cart/index.ts': "await db.rpc('cart_sum');\n",
  'tools/storefront/whole.mjs': null,
  'tests/storefront/whole.test.mjs': null,
  'tests/storefront/cart.test.mjs': "const right = 'line';\n",
  'tests/old.test.mjs': 'line one\nthe line a package wrote\n',
};

/** What the gate says of a package put over the base, and over the shop's first version when it is given. */
function gateOver(files, shop = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'sf-ready-'));
  const git = (...args) =>
    execFileSync('git', ['-C', dir, '-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { encoding: 'utf8' });
  try {
    put(dir, BASE);
    cpSync(join(ROOT, 'tools/storefront/check.mjs'), join(dir, 'tools/storefront/check.mjs'));
    cpSync(join(ROOT, 'tools/storefront/check'), join(dir, 'tools/storefront/check'), { recursive: true });
    writeFileSync(join(dir, 'tools/storefront/check/known.json'), BASE['tools/storefront/check/known.json']);
    git('init', '-q');
    git('add', '-A');
    git('commit', '-q', '-m', 'base');
    const live = git('rev-parse', 'HEAD').trim();
    put(dir, shop);
    git('add', '-A');
    git('commit', '-q', '--allow-empty', '-m', 'the shop, and not live');
    const base = git('rev-parse', 'HEAD').trim();
    put(dir, files);
    const said = spawnSync(
      process.execPath,
      [join(ROOT, 'tools/storefront/ready.mjs'), '--root', dir, '--base', base, '--live', live],
      { encoding: 'utf8' },
    );
    return { code: said.status, text: said.stdout };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('a package that breaks every rule is sent back with each one named', () => {
  const { code, text } = gateOver(BROKEN);
  assert.equal(code, 1);
  for (
    const words of [
      'wipe_map() lost 1 words of its last text (0001)',
      'names_ok() was changed in place 1 times since its last text (0003)',
      'no longer gives TEST_KEY',
      'asks the live database for orders origin',
      'asks the live database for mine_now()',
      'js/pages/mine.js is a module',
      'js/pages/mine.js stands after 28-app.js',
      '1 lines of an old test are gone: line two',
      'a place on one machine only: /downloads/a.png',
      'storefront/mine.js F2: 0 became 1',
      'shots.mjs:1 left at the root of the repository',
      'a select drawn by hand',
      'a button drawn by hand',
      'a style written by hand',
      'a text field drawn by hand: IBUI.TextInput',
      'a textarea drawn by hand: IBUI.Textarea',
      'a colour of its own',
      'font-size of its own',
      'asks sf_list(kind); it takes (ask, lang?)',
      'js/pages/store-look.js is loaded at every sign-in',
      'KB at every sign-in, and 6 is the most',
      'asks sf_list() with names nobody can read here',
      'asks sf_lost(), and no migration makes it',
      'asks sf_list(shelf); it takes (ask, lang?)',
      'asks sf_gone(), and no migration makes it',
      'shop_sum() has its text in 0006, and no one applied it: change it there',
      '--color-nobody is written nowhere: the browser drops the whole line',
      '.sf-old has a rule of its own in old.css too',
    ]
  ) assert.ok(text.includes(words), `the gate did not say: ${words}\n${text}`);
});

test('the same package written properly passes', () => {
  const { code, text } = gateOver(CLEAN);
  assert.equal(code, 0, text);
  assert.match(text, /READY: now the browser tests/);
});

test('the first version of the shop is not live: its names, its stand-in and its wrong tests may go', () => {
  const { code, text } = gateOver(NEXT, SHOP);
  assert.equal(code, 0, text);
});

test('what runs today is still guarded when the shop stands on it, and so are the tests the shop is judged by', () => {
  const { code, text } = gateOver({
    'supabase/functions/_shared/human.js': 'export const TEST_KEY = 1;\n',
    'supabase/functions/sync/index.ts': `${BASE['supabase/functions/sync/index.ts']}await db.rpc('sf_cart');\n`,
    'tests/old.test.mjs': 'the line the shop wrote\n',
    'tests/real/buys.real.mjs': null,
    'app/index.html': `<script src="js/pages/store-more.js"></script>\n${SHOP['app/index.html']}`,
    'app/js/pages/store-main.js': "window.IBPages.register('shop', {});\n",
  }, SHOP);
  assert.equal(code, 1);
  for (
    const words of [
      'no longer gives ok: other functions import them',
      'asks the live database for sf_cart(), and no migration on main makes it',
      '1 lines of an old test are gone: line one',
      'tests/real/buys.real.mjs:1 a test of the system was taken out',
      'js/pages/store-more.js is loaded at every sign-in',
      'js/pages/store-look.js is loaded at every sign-in',
    ]
  ) assert.ok(text.includes(words), `the gate did not say: ${words}\n${text}`);
});

test('a repository without the live branch is told how to get it', () => {
  const args = [join(ROOT, 'tools/storefront/ready.mjs'), '--base', 'HEAD', '--live', 'nobody/main'];
  const said = spawnSync(process.execPath, args, { encoding: 'utf8' });
  assert.equal(said.status, 2);
  assert.match(said.stdout, /nobody\/main is not in this repository: git fetch origin main/);
});
