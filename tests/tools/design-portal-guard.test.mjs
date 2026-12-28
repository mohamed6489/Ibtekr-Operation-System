// P8: the design in the maker's portal — what the server promises about it, read where it is written.
//
// Two of P8's promises are not in a pure helper: a design that became an order's line is never deleted (a trigger), and the portal reads a
// maker's designs by his own lines' ids (an index for that read). Both are SQL. No database is reachable from this machine, so this test
// reads the migration as text — the report says so, and names the statement that would prove it on a real one:
// `delete from public.designs where id = '<a design with an order_item_id>'` must fail with «is an order's line».
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const sql = readFileSync(new URL('../../supabase/migrations/0916_design_portal_guard.sql', import.meta.url), 'utf8');
const fn = sql.slice(sql.indexOf('create or replace function public.designs_keep_order'), sql.indexOf('comment on function'));

test('a design on an order line is never deleted; a draft still is', () => {
  assert.match(fn, /if old\.order_id is not null or old\.order_item_id is not null then/);
  assert.match(fn, /raise exception .* using errcode = 'check_violation'/);
  assert.match(fn, /return old;/);
  assert.doesNotMatch(fn, /old\.status/, 'the guard is the line, not the status: an approved design with no order yet is still a draft');
});

test('the trigger is on delete, per row, and applying the migration twice is the same database', () => {
  assert.match(sql, /drop trigger if exists designs_keep_order on public\.designs;/);
  assert.match(sql, /create trigger designs_keep_order before delete on public\.designs\s*\n\s*for each row execute function public\.designs_keep_order\(\);/);
  assert.match(sql, /create or replace function public\.designs_keep_order\(\)/, 'a second run replaces the function instead of failing');
});

test('the portal\'s read has its own index, and the migration carries no customer column', () => {
  assert.match(sql, /create index if not exists designs_item_idx on public\.designs \(order_item_id\) where order_item_id is not null;/);
  assert.doesNotMatch(sql, /customer_name|customer_phone|phone/i);
});
