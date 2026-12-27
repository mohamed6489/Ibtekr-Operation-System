// P7: approving a design — the three things that must be true before a print file goes to a maker, and the moment each is refused.
//
// These are the guards that protect a real print: a design approved with no file, with a file drawn from an older version, or with a file
// of the wrong pixel size is a mug printed wrong and a customer who has to be told. Each refuses with its own reason, so the page can say
// which one happened. The migration is read here rather than run: no database is reachable from this machine, and the report says so.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const sql = readFileSync(new URL('../../supabase/migrations/0914_design_approve.sql', import.meta.url), 'utf8');
const fn = sql.slice(sql.indexOf('create or replace function public.design_approve'), sql.indexOf('revoke execute on function public.design_approve'));

test('no file, no approval — and the file has to be this design’s own', () => {
  assert.match(fn, /if p_path is null or p_path = '' then return jsonb_build_object\('ok', false, 'reason', 'file'\); end if;/);
  // a path from another design is not this design's print: it must start with this design's own id
  assert.match(fn, /if p_path !~ \('\^' \|\| d\.id::text \|\| '\/\[A-Za-z0-9\._-\]\{1,120\}\$'\) then/);
  assert.match(fn, /return jsonb_build_object\('ok', false, 'reason', 'file'\);/);
});

test('a stale version is refused: the customer edited the design after the file was drawn', () => {
  assert.match(fn, /if p_version is null or p_version <> coalesce\(d\.doc_version, 0\) or coalesce\(d\.confirmed_version, -1\) <> coalesce\(d\.doc_version, 0\) then/);
  assert.match(fn, /'reason', 'version', 'version', coalesce\(d\.doc_version, 0\)/, 'the answer says which version is the current one');
});

test('the pixel size is the product’s own, compared exactly: 15 × 20 cm at 300 is 1772 × 2362', () => {
  // the size is worked out here, from the area's millimetres and the product's dpi — never taken from the page
  assert.match(fn, /want_w := greatest\(1, round\(a\.w_mm \/ 25\.4 \* dpi\)\)::integer;/);
  assert.match(fn, /want_h := greatest\(1, round\(a\.h_mm \/ 25\.4 \* dpi\)\)::integer;/);
  assert.match(fn, /dpi := greatest\(1, coalesce\(dp\.dpi, 300\)\);/);
  // and it is an exact comparison, not a tolerance: a file two pixels off is the wrong file
  assert.match(fn, /if p_w is null or p_h is null or p_w <> want_w or p_h <> want_h then/);
  assert.match(fn, /'reason', 'size', 'w', want_w, 'h', want_h/, 'and the answer says the size it wanted');
});

test('the approval writes who and when, the file, and the version it accepted', () => {
  assert.match(fn, /set status = 'approved', print_path = p_path, print_w = p_w, print_h = p_h,/);
  assert.match(fn, /approved_by = auth\.uid\(\), approved_at = now\(\), approved_version = p_version/);
  // it takes the row before it looks at it, so two approvals at once cannot both pass the version guard
  assert.match(fn, /select \* into d from public\.designs where id = p_id for update;/);
  // and only a team member with the order permission reaches it
  assert.match(fn, /if public\.has_perm\('orders\.edit'\) = 'N' then/);
  assert.match(sql, /grant execute on function public\.design_approve\(uuid, text, integer, integer, integer\) to authenticated, service_role;/);
  assert.match(sql, /revoke execute on function public\.design_approve\(uuid, text, integer, integer, integer\) from public, anon;/);
});

test('a design that moves list starts its wait again, and the migration runs twice', () => {
  // the four lists measure «متأخر» from status_at, so the trigger is what keeps it honest
  assert.match(sql, /if tg_op = 'UPDATE' and new\.status is distinct from old\.status then new\.status_at := now\(\); end if;/);
  for (const line of sql.match(/alter table[^;]+;/g) || []) {
    // a constraint is dropped just above it, so the pair is safe; a column and a default carry it in the statement itself
    if (/add constraint/.test(line)) continue;
    assert.match(line, /if not exists|set default|drop constraint if exists/, 'every change is safe to run twice: ' + line.trim().slice(0, 60));
  }
  assert.match(sql, /drop constraint if exists designs_print_path_check;\s*alter table public\.designs add constraint designs_print_path_check/, 'the constraint is dropped before it is added');
  assert.match(sql, /create or replace function public\.design_approve/);
  assert.match(sql, /drop trigger if exists designs_status_at on public\.designs;/);
});
