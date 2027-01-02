// 32.9ب · `data_wipe_map()` بعد 0476: نفس 0452 سطر بسطر، وزوّدت `archive` بس.
// السبب: الدالة دي حرجة — لو اتنسخ تعريفها ناقص، قسم كامل يخرج من «منطقة الخطر» بصمت.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const R = (p) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');

function pairs(file) {
  const src = R(file);
  const i = src.indexOf('create or replace function public.data_wipe_map');
  assert.ok(i > 0, 'مفيش تعريف للدالة في ' + file);
  const j = src.indexOf('$$;', i);
  const body = src.slice(i, j);
  return [...body.matchAll(/\('([a-z_]+)',\s*'([a-z_]+)'\)/g)].map((m) => m[1] + '.' + m[2]);
}

test('32.9ب · كل زوج في 0452 موجود في 0476، والزيادة هي الاتنين بتوع archive', () => {
  const old = pairs('supabase/migrations/0452_maker_book.sql');
  const now = pairs('supabase/migrations/0476_shop_move.sql');
  assert.ok(old.length > 100, 'القراية طلعت ' + old.length + ' زوج — مش معقول');
  const missing = old.filter((x) => !now.includes(x));
  assert.deepEqual(missing, [], 'أسطر ضاعت من data_wipe_map: ' + missing.join(' · '));
  const added = now.filter((x) => !old.includes(x));
  assert.deepEqual(added.sort(), ['archive.old_order_notes', 'archive.old_statements']);
  assert.equal(now.length, old.length + 2);
});

test('32.9ج · الاتنين اللي في archive موجودين كجداول في نفس الترحيل', () => {
  const sql = R('supabase/migrations/0476_shop_move.sql');
  for (const t of ['old_order_notes', 'old_statements']) {
    assert.ok(new RegExp('create table if not exists public\\.' + t + '\\b').test(sql), 'الجدول ' + t + ' مش متعرّف');
    assert.ok(new RegExp('grant select on public\\.' + t + ' to authenticated').test(sql), 'القراية مش ممنوحة لـ' + t);
  }
});
