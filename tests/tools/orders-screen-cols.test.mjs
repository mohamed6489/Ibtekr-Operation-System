// The same guard for orders_screen that orders-view.test.mjs keeps for orders_v (code map §12 — this test would have caught the `store`
// mistake): every column the orders adapter names in COLS.order must be in the latest orders_screen, in all three of its column lists (the
// screen, the archive and a refetch), and every column of COLS.item must be in its lines. A column added to one list and not the others
// fails only in the one case nobody tried.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const dir = 'supabase/migrations';
const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();

function latestDef(re) {
  let def = null;
  for (const f of files) {
    const sql = readFileSync(dir + '/' + f, 'utf8');
    const i = sql.search(re);
    if (i >= 0) def = sql.slice(i, sql.indexOf('$$;', i));
  }
  return def;
}

test('every column the orders adapter names for an order is in orders_screen — all three lists', () => {
  const src = readFileSync('app/js/adapter/orders.js', 'utf8');
  const m = src.match(/order:\s*'([^']+)'/);
  assert.ok(m, 'the adapter names its order columns');
  const wanted = m[1].split(',').map((c) => c.trim()).filter(Boolean);
  const def = latestDef(/create\s+or\s+replace\s+function\s+public\.orders_screen/i);
  assert.ok(def, 'a migration defines orders_screen');
  // the three union branches each open with `select v.<columns>` — every one of them must carry the whole list
  const branches = def.match(/select\s+v\.[^;]+?from\s+public\.orders_v\s+v/gi) || [];
  assert.ok(branches.length >= 3, 'orders_screen has three column lists (screen, archive, refetch) — found ' + branches.length);
  for (const [i, branch] of branches.entries()) {
    const body = branch.toLowerCase();
    const missing = wanted.filter((c) => !new RegExp('(^|[\\s,.])v\\.' + c + '(\\s*,|\\s*$|\\s+as\\b|\\s+from\\b)').test(body));
    assert.deepEqual(missing, [], 'list ' + (i + 1) + ' of orders_screen is missing: ' + missing.join(', '));
  }
});

test('every column the adapter names for a line is in orders_screen', () => {
  const src = readFileSync('app/js/adapter/orders.js', 'utf8');
  const m = src.match(/item:\s*'([^']+)'/);
  assert.ok(m, 'the adapter names its line columns');
  const wanted = m[1].split(',').map((c) => c.trim()).filter(Boolean);
  const def = latestDef(/create\s+or\s+replace\s+function\s+public\.orders_screen/i);
  const lines = def.match(/select\s+i\.id,[^;]+?from\s+public\.order_items\s+i/gi) || [];
  assert.ok(lines.length >= 1, 'orders_screen reads the lines');
  const body = lines[lines.length - 1].toLowerCase();
  const missing = wanted.filter((c) => !new RegExp('(^|[\\s,.])i\\.' + c + '(\\s*,|\\s*$|\\s+as\\b|\\s+from\\b)').test(body));
  assert.deepEqual(missing, [], 'the lines of orders_screen are missing: ' + missing.join(', '));
});

test('sold_on is on orders, in orders_v and in orders_screen — the three places the column must travel', () => {
  const sql = files.map((f) => readFileSync(dir + '/' + f, 'utf8')).join('\n');
  assert.match(sql, /alter table public\.orders add column if not exists sold_on text/i);
  const view = latestDef(/create\s+or\s+replace\s+view\s+public\.orders_v/i) || '';
  assert.match(view, /o\.sold_on/i, 'orders_v carries sold_on');
  const screen = latestDef(/create\s+or\s+replace\s+function\s+public\.orders_screen/i) || '';
  assert.equal((screen.match(/v\.sold_on/gi) || []).length, 3, 'orders_screen names sold_on in its three lists');
});
