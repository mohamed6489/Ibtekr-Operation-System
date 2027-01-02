import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import seed from '../../tools/autoreply-proto/seed.mjs';
import { scopeOf, ACK, MONEY_D, COMPLAINT_D } from '../../supabase/functions/_shared/ar-live-scope.js';

// «الرد الآلي» — نطاق التشغيل (Safwat 30 Dec 2026): the switch answers a welcome or an inquiry only; a complaint, a money question,
// a late order, a request, or anything the row hands to a team is a person's. The rule is `scopeOf` and `ar-run.ts` applies it
// before anything is sent (one acknowledgement, the chat handed over). These tests read the same rows the page and the runner read.

const itemOf = (row) => Object.assign({}, row.spec || {}, { id: row.id, to: row.aud, kind: row.kind, name: row.name, on: row.active !== false });
// the rows the seed holds, plus the ones a migration inserts (0308: the complaint and the refund; 0433: the intents that had no row) —
// read from the migration's own text, the way the page and the runner read them from the table
function rowsOfMigration(file) {
  const s = readFileSync(new URL('../../supabase/migrations/' + file, import.meta.url), 'utf8'); const out = []; let i = 0;
  while (true) {
    const j = s.indexOf('{"el"', i); if (j < 0) break;
    let k = j; let depth = 0;
    for (; k < s.length; k++) { const c = s[k]; if (c === '{') depth++; else if (c === '}') { depth--; if (!depth) break; } }
    const raw = s.slice(j, k + 1).replace(/''/g, "'");
    let spec = null; try { spec = JSON.parse(raw); } catch { i = j + 1; continue; }
    const head = s.slice(Math.max(0, j - 220), j);
    // two shapes in the repo: `(n, 'id', 'aud', 'kind', 'name', 'spec')` (0308) and `(n, 'id', 'aud', 'name', 'spec')` (0433)
    const a = [...head.matchAll(/'(customers|makers|team)',\s*'(reply|ask|req)',\s*'([^']*)'/g)];
    const b = [...head.matchAll(/'(customers|makers|team)',\s*'([^']*)'/g)];
    const L = a.length ? a[a.length - 1] : null; const N = !a.length && b.length ? b[b.length - 1] : null;
    out.push(itemOf({ id: 'm' + out.length, aud: L ? L[1] : N ? N[1] : 'customers', kind: L ? L[2] : 'reply', name: L ? L[3] : N ? N[2] : '', spec, active: true }));
    i = k + 1;
  }
  return out;
}
const ITEMS = seed.items.map(itemOf).concat(rowsOfMigration('0308_ar_instinct_rows.sql'), rowsOfMigration('0433_ar_gap_intents.sql'));
const byName = (n, aud) => ITEMS.find((x) => x.name === n && (!aud || x.to === aud));

test('a welcome and an inquiry answer by themselves', () => {
  const hello = ITEMS.find((x) => x.to === 'customers' && x.kind === 'reply' && x.first === true);
  assert.ok(hello, 'the customers’ first reply is in the seed');
  assert.deepEqual(scopeOf(hello), { ok: true, why: 'ok' });
  // an inquiry the system answers from its own data (a product's details and price)
  const ask = ITEMS.find((x) => x.kind === 'ask' && x.el === 'products' && x.d === 'details');
  assert.ok(ask, 'the product inquiry is in the seed');
  assert.deepEqual(scopeOf(ask), { ok: true, why: 'ok' });
});

test('a complaint, a refund and a money question are a person’s', () => {
  const complaint = byName('شكوى أو زعلان');
  assert.ok(complaint, 'the complaint row is in the seed');
  assert.equal(scopeOf(complaint).ok, false);
  const refund = byName('استرجاع فلوس');
  assert.ok(refund, 'the refund row is in the seed');
  assert.equal(scopeOf(refund).ok, false);
  // every row the file marks «بعد الرد: بشري» is out of the switch's scope, whatever its kind
  for (const it of ITEMS) {
    const after = it.after && typeof it.after === 'object' ? it.after : {};
    if (String(after.act) === 'human') assert.equal(scopeOf(it).ok, false, it.name + ' hands to a person');
    if (String(it.team || '').trim()) assert.equal(scopeOf(it).ok, false, it.name + ' goes to a team');
  }
});

test('a request is never a reply', () => {
  const req = ITEMS.find((x) => x.kind === 'req');
  assert.ok(req);
  assert.deepEqual(scopeOf(req), { ok: false, why: 'request' });
});

test('a money field or a money element is out, a late order is out', () => {
  for (const d of MONEY_D) assert.equal(scopeOf({ kind: 'ask', el: 'orders', d }).ok, false, d);
  for (const d of COMPLAINT_D) assert.equal(scopeOf({ kind: 'reply', el: '', d }).ok, false, d);
  assert.deepEqual(scopeOf({ kind: 'ask', el: 'accounts', d: 'status' }), { ok: false, why: 'money' });
  const order = { kind: 'ask', el: 'orders', d: 'status' };
  assert.deepEqual(scopeOf(order, { ctx: { delay: 'ok' } }), { ok: true, why: 'ok' });
  assert.deepEqual(scopeOf(order, { ctx: { delay: 'late' } }), { ok: false, why: 'late' });
  assert.deepEqual(scopeOf(null), { ok: false, why: 'no_item' });
});

test('a product price from the catalogue answers, and money talk never does', () => {
  const price = { kind: 'ask', el: 'products', d: 'details' };
  assert.deepEqual(scopeOf(price, {}, 'المنتج ده بكام؟'), { ok: true, why: 'ok' });
  for (const t of ['فيه خصم؟', 'خصملي شوية', 'الشحن مجاني؟', 'الإجمالي كام؟', 'ينفع أرخص؟', 'discount?']) {
    assert.deepEqual(scopeOf(price, {}, t), { ok: false, why: 'money' }, t);
  }
  // «عرض» مش كلام فلوس (صفوت 30 Dec): سؤال عن عرض عادي، والترحيب والاستفسار بيغطوه
  for (const t of ['عندكم عرض؟', 'فيه عروض؟', 'do you have an offer?']) {
    assert.deepEqual(scopeOf(price, {}, t), { ok: true, why: 'ok' }, t);
  }
});

test('the acknowledgement is one line, in both languages, with no figure and no promise', () => {
  assert.equal(ACK.length, 2);
  for (const line of ACK) {
    assert.ok(line.trim().length > 0);
    assert.ok(!/[0-9٠-٩]/.test(line), 'no number in the acknowledgement');
    assert.ok(!/https?:\/\//.test(line), 'no link in the acknowledgement');
  }
});

test('the runner applies the rule before it sends (the code path is wired)', () => {
  const src = readFileSync(new URL('../../supabase/functions/_shared/ar-run.ts', import.meta.url), 'utf8');
  assert.match(src, /scopeOf\(d\.item, d\.state, said\)/);
  assert.match(src, /code: 'human_only'/);
  assert.match(src, /handed: true/);
  // the new reason is readable in the two places the engine's codes are named
  assert.match(readFileSync(new URL('../../app/js/pages/agent-ready.js', import.meta.url), 'utf8'), /human_only:/);
  assert.match(readFileSync(new URL('../../supabase/functions/notify/rules.ts', import.meta.url), 'utf8'), /human_only:/);
});
