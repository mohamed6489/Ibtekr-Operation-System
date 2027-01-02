import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import seed from '../../tools/autoreply-proto/seed.mjs';
await import(new URL('../../supabase/functions/_shared/ar-match.js', import.meta.url).href);
const M = globalThis.IBArMatch;

// «الرد الآلي» — the intents of the keyword file that had no row (0433, Safwat 30 Dec 2026: «الـ19 صف اللي من غير رد تتكتب كلها»).
// The rows are written from `Ibtekr-WhatsApp-keywords-FINAL-v2-2026-12-27.csv`, and these tests hold them to the matcher itself:
// each new row is reached by its own words, and it takes nothing from a row that was already there.

const itemOf = (row) => Object.assign({}, row.spec || {}, { id: row.id, to: row.aud, kind: row.kind, name: row.name, on: row.active !== false });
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
const BASE = seed.items.map(itemOf);
const GAP = rowsOfMigration('0433_ar_gap_intents.sql');
const ITEMS = BASE.concat(GAP, rowsOfMigration('0308_ar_instinct_rows.sql'));
// the engine reads a customer's words with `words` and everyone else's with `norm` (ar-engine.js:86) — the tests read them the same way
const hitOf = (aud, text, items) => M.smart(items || ITEMS, aud, aud === 'customers' ? M.words(text) : M.norm(text));

test('the migration writes 19 rows, each with its own words in both languages and a text', () => {
  assert.equal(GAP.length, 19);
  for (const r of GAP) {
    assert.ok((r.keys || []).length >= 5, r.name + ' has Arabic words');
    assert.ok((r.keysEn || []).length >= 5, r.name + ' has English words');
    assert.ok(String(r.text || '').length > 40, r.name + ' has an Arabic text');
    assert.ok(String(r.textEn || '').length > 40, r.name + ' has an English text');
    assert.ok(String(r.name).length <= 80);
  }
});

test('every new row is reached by at least half of its own words', () => {
  const weak = [];
  for (const r of GAP) {
    const words = (r.keys || []).slice(0, 40);
    const own = words.filter((w) => { const h = hitOf(r.to, w); return h && h.r.name === r.name; }).length;
    if (own * 2 < words.length) weak.push(r.name + ' ' + own + '/' + words.length);
  }
  assert.deepEqual(weak, [], 'rows whose own words do not reach them');
});

test('a new row takes no word from a row that was already there', () => {
  const stolen = [];
  for (const r of BASE) {
    for (const w of (r.keys || []).slice(0, 12)) {
      const before = hitOf(r.to, w, BASE);
      const after = hitOf(r.to, w);
      if (before && after && before.r.name !== after.r.name) stolen.push(r.to + ' «' + w + '» ' + before.r.name + ' → ' + after.r.name);
    }
  }
  assert.deepEqual(stolen, [], 'words that changed which reply they open');
});

test('the handover flag of the file is kept: the money and complaint intents are a person’s', () => {
  const out = ['العمولة والرسوم', 'السجل التجاري والبطاقة الضريبية', 'شكوى على منتج المبتكر', 'المنتج مرفوض أو مش ظاهر', 'تصعيد عميل', 'مستعجل', 'مشكلة شركة شحن'];
  for (const name of out) {
    const r = GAP.find((x) => x.name === name);
    assert.ok(r, name + ' is in 0433');
    assert.equal((r.after || {}).act, 'human', name + ' hands to a person');
    assert.ok(String(r.team || '').trim(), name + ' names the team');
  }
  // …and the ones the file answers itself stay answered
  for (const name of ['المطلوب للتسجيل', 'تصوير المنتجات', 'التغليف والبيانات', 'المنتجات منين']) {
    const r = GAP.find((x) => x.name === name);
    assert.ok(r, name + ' is in 0433');
    assert.equal((r.after || {}).act, 'none', name + ' answers without a handover');
    assert.equal(String(r.team || ''), '', name + ' has no team');
  }
});
