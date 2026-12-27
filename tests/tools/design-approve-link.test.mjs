// P7: the team edits a customer's design, and the customer approves that edit from a link.
//
// The link is the third kind in design_links: it opens one design, it lives for the settings' number of days, and it is spent when the
// customer decides. Only the token's hash is stored — the same rule as every other link in that table.
//
// Read, not run: there is no Postgres on this machine, so these assert the migration's own guards. The report says exactly that.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const sql = readFileSync(new URL('../../supabase/migrations/0915_design_approve_link.sql', import.meta.url), 'utf8');
const fn = (name) => {
  const at = sql.indexOf('create or replace function public.' + name);
  assert.ok(at > 0, name + ' is in the migration');
  const end = sql.indexOf('revoke execute on function public.' + name, at);
  return sql.slice(at, end > 0 ? end : undefined);
};

test('the link is a third kind, and the table still refuses anything else', () => {
  assert.match(sql, /drop constraint if exists design_links_kind_check/);
  assert.match(sql, /check \(kind in \('cart', 'edit', 'approve'\)\)/);
});

test('a link is asked for by the team, with the hash of a token the page made', () => {
  const f = fn('design_link_new');
  assert.match(f, /if public\.has_perm\('orders\.edit'\) = 'N' then raise exception 'orders\.edit needed'/);
  assert.match(f, /if p_kind not in \('edit', 'approve'\) then return jsonb_build_object\('ok', false, 'reason', 'kind'\); end if;/);
  // only the hash is stored: a row that leaks does not open a design
  assert.match(f, /if p_hash is null or p_hash !~ '\^\[0-9a-f\]\{64\}\$'/);
  assert.match(f, /insert into public\.design_links \(hash, design_id, kind, expires_at, created_by\)/);
  assert.doesNotMatch(f, /p_token/, 'the plain token never reaches the database');
  // and it lives for the settings' number of days, inside the plan's 1 to 60
  assert.match(f, /days := least\(60, greatest\(1, coalesce\(p_days, 7\)\)\);/);
});

test('the customer’s «موافق، اطبعوه» cannot approve a print that does not exist, or a version that is not on his screen', () => {
  const f = fn('design_link_decide');
  assert.match(f, /if d\.print_path is null or d\.print_path = '' then return jsonb_build_object\('ok', false, 'reason', 'file'\); end if;/);
  assert.match(f, /if coalesce\(d\.confirmed_version, -1\) <> coalesce\(d\.doc_version, 0\) then/);
  assert.match(f, /'reason', 'version', 'version', coalesce\(d\.doc_version, 0\)/);
  // the link is spent either way, and only an unused one that has not expired opens anything
  assert.match(f, /where hash = p_hash and kind = 'approve' and expires_at > now\(\) and used_at is null/);
  assert.match(f, /for update;/);
  assert.match(f, /update public\.design_links set used_at = now\(\) where hash = l\.hash;/);
});

test('«عايز أغيّر حاجة» sends the design back to waiting for the customer, and the approval records who and which version', () => {
  const f = fn('design_link_decide');
  assert.match(f, /if p_decision = 'change' then\n    update public\.designs set status = 'needs_changes' where id = d\.id;/);
  assert.match(f, /set status = 'approved', approved_at = now\(\), approved_version = coalesce\(d\.doc_version, 0\)/);
  // an approval with a decision nobody knows is refused before anything is read
  assert.match(f, /if p_decision not in \('ok', 'change'\) then return jsonb_build_object\('ok', false, 'reason', 'decision'\); end if;/);
});

test('only the server decides, and the migration runs twice', () => {
  assert.match(sql, /revoke execute on function public\.design_link_decide\(text, text\) from public, anon, authenticated;/);
  assert.match(sql, /grant execute on function public\.design_link_decide\(text, text\) to service_role;/);
  assert.match(sql, /grant execute on function public\.design_link_new\(uuid, text, text, integer\) to authenticated, service_role;/);
  for (const line of sql.match(/alter table[^;]+;/g) || []) {
    if (/add constraint/.test(line)) continue;
    assert.match(line, /if not exists|drop constraint if exists|set default/, 'safe to run twice: ' + line.trim().slice(0, 60));
  }
  assert.match(sql, /create or replace function public\.design_link_new/);
  assert.match(sql, /create or replace function public\.design_link_decide/);
});
