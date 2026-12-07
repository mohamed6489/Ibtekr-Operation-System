import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../../supabase/functions/_shared/ar-sheet.js';

// «الرد الآلي»'s sheets (docs/superpowers/plans/2026-12-06-autoreply-live.md phase 4c2 — decision 29): the file's bytes and the rows.
const text = (b) => new TextDecoder().decode(b);

test('xlsxBytes: a stored zip of the five parts, the sheet right-to-left, numbers as numbers and text inline — never a formula', () => {
  const b = S.xlsxBytes([['البند', 'القيمة'], ['المبيعات', 1250.5], ['=HYPERLINK("x")', '<b>&']], 'المبيعات — ديسمبر', new Date('2026-12-07T10:00:00Z'));
  assert.deepEqual([...b.slice(0, 4)], [0x50, 0x4b, 3, 4]);
  const t = text(b);
  for (const part of ['[Content_Types].xml', 'xl/workbook.xml', 'xl/worksheets/sheet1.xml', '_rels/.rels']) assert.ok(t.includes(part), part);
  assert.match(t, /rightToLeft="1"/);
  assert.match(t, /<v>1250\.5<\/v>/);
  assert.ok(!/<f>/.test(t), 'no formula cell');
  assert.match(t, /=HYPERLINK\(&quot;x&quot;\)/);
  assert.match(t, /&lt;b&gt;&amp;/);
  assert.match(t, /sheet name="المبيعات ديسمبر"/);
});

test('varsRows: the answer\'s own variables as rows, the person\'s names out; sheetName keeps letters and digits', () => {
  assert.deepEqual(S.varsRows({ 'المبيعات_المكتملة': '1,000 ج.م', 'العضو': 'منى', 'الفترة': 'الشهر ده', 'فاضي': '' }, false),
    [['البند', 'القيمة'], ['المبيعات المكتملة', '1,000 ج.م'], ['الفترة', 'الشهر ده']]);
  assert.equal(S.varsRows({}, true)[0][0], 'Item');
  assert.equal(S.sheetName('a/b:c*?'), 'a b c');
  assert.equal(S.sheetName(''), 'Sheet1');
  assert.ok(S.SHEET_SENT[0].includes('{الملف}') && S.SHEET_SENT[1].includes('{الملف}'));
  assert.deepEqual(S.SHEET_CHOICES.map((c) => c.to), ['sheet:yes', 'sheet:no']);
});
