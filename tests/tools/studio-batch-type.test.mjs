// 0352 (B2, 28 Dec): the studio's batch takes a fourth type, «Bundle», and both checks that carry it say so — studio_batches.type
// (0023) and image_imports.batch_type (0027). Rule D12: the list is read off the live constraints and written whole, so this test
// holds the two files to it — the new value in, the two old ones still there, and no later migration quietly putting the old list back.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const DIR = new URL('../../supabase/migrations/', import.meta.url);
const files = readdirSync(DIR).filter((f) => f.endsWith('.sql')).sort();
const read = (f) => readFileSync(new URL(f, DIR), 'utf8');
const LIST = "('Simple', 'Variable', 'Bundle')";

test('0352 replaces both checks with the whole list, the new value in it', () => {
  const s = read('0352_studio_bundle.sql');
  assert.ok(s.includes('alter table public.studio_batches drop constraint if exists studio_batches_type_check;'));
  assert.ok(s.includes('add constraint studio_batches_type_check check (type in ' + LIST + ')'));
  assert.ok(s.includes('alter table public.image_imports drop constraint if exists image_imports_batch_type_check;'));
  assert.ok(s.includes('add constraint image_imports_batch_type_check check (batch_type in ' + LIST + ')'));
  assert.match(s, /Re-runnable/, 'it is written to run again');
});

test('the two old values are still accepted, and nothing after 0352 puts the old list back', () => {
  for (const v of ['Simple', 'Variable']) assert.ok(LIST.includes("'" + v + "'"));
  const after = files.filter((f) => f > '0352');
  const back = after.filter((f) => /studio_batches_type_check|image_imports_batch_type_check/.test(read(f)) && !/Bundle/.test(read(f)));
  assert.deepEqual(back, [], 'a later migration drops «Bundle» again');
});

test('0023 and 0027 are the two places the type lives, and 0352 touches nothing else', () => {
  assert.match(read('0023_studio.sql'), /type text not null default 'Simple' check \(type in \('Simple', 'Variable'\)\)/);
  assert.match(read('0027_image_imports_studio.sql'), /batch_type text not null default 'Simple' check \(batch_type in \('Simple', 'Variable'\)\)/);
  const s = read('0352_studio_bundle.sql');
  const statements = s.split('\n').filter((l) => /^\s*(alter|create|grant|revoke|insert|update|delete|drop)\b/i.test(l));
  assert.ok(statements.every((l) => /studio_batches_type_check|image_imports_batch_type_check/.test(l)), 'only the two constraints change: ' + statements.join(' | '));
});
