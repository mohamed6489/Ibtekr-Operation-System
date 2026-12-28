// P8: the design's files go through `notify`, not through SQL — the plan is read here, the deleting is the function's.
//
// Supabase will not let SQL delete a Storage object, so the migration only decides what is spent and the engine deletes the files through
// the Storage API and then calls the second function, which re-checks every row. No database is reachable from this machine: this test
// reads the migration as text, and the report says so. What would prove it on a real one: insert a photo in the `designs` bucket that no
// design names, run `select public.design_files_plan()`, and the name comes back in `buckets.designs`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const sql = readFileSync(new URL('../../supabase/migrations/0917_design_files_cleanup.sql', import.meta.url), 'utf8');
const plan = sql.slice(sql.indexOf('create or replace function public.design_files_plan'), sql.indexOf('revoke execute on function public.design_files_plan'));
const done = sql.slice(sql.indexOf('create or replace function public.design_files_done'));

test('a customer photo is spent only when its own design no longer names it, and only after 30 days', () => {
  assert.match(plan, /o\.bucket_id = 'designs'/);
  assert.match(plan, /o\.created_at < now\(\) - interval '30 days'/);
  assert.match(plan, /not exists \(select 1 from public\.designs d\s*\n\s*where position\(o\.name in coalesce\(d\.doc::text, ''\)\) > 0\)/);
});

test('a print file is spent only when its design row is gone — and a design on an order is never deleted (0916)', () => {
  assert.match(plan, /o\.bucket_id = 'design-print'/);
  assert.match(plan, /not exists \(select 1 from public\.designs d where d\.id::text = split_part\(o\.name, '\/', 1\)\)/);
  assert.match(done, /and order_id is null and order_item_id is null/);
  assert.match(done, /status in \('draft', 'in_cart'\)/);
  assert.match(done, /interval '90 days'/);
});

test('the rows are re-checked at the delete, and only the service role may call either function', () => {
  assert.match(done, /where id = any\(coalesce\(p_designs, '\{\}'::uuid\[\]\)\)/);
  assert.match(sql, /revoke execute on function public\.design_files_plan\(int\) from public, anon, authenticated;/);
  assert.match(sql, /revoke execute on function public\.design_files_done\(uuid\[\]\) from public, anon, authenticated;/);
  assert.doesNotMatch(sql, /customer_name|customer_phone/);
});
