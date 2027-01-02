// 28.0ح — كل شاشة في تاب «المتجر» ليها مدخل، وكل مدخل ليه فرع بيرسمه.
// العيب اللي الحارس ده اتولد منه: SF-029 سلّمت شاشتين ومحدش ضافهم للتاب، فالتاجر مايقدرش يوصلهم أبدًا.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const main = readFileSync(join(repo, 'app/js/pages/store-main.js'), 'utf8');

test('28.0ح · كل `data-shop-open` ليه فرع `st.screen`، والعكس', () => {
  const entries = new Set([...main.matchAll(/data-shop-open': '([a-z-]+)'/g)].map((m) => m[1]));
  const branches = new Set([...main.matchAll(/st\.screen === '([a-z-]+)'/g)].map((m) => m[1]));
  const noBranch = [...entries].filter((e) => !branches.has(e));
  // `page` هو المركّب: بيتفتح من صف صفحة، مش من القايمة — الاستثناء الوحيد، ومكتوب
  const FROM_A_ROW = new Set(['page']);
  const noEntry = [...branches].filter((b) => !entries.has(b) && !FROM_A_ROW.has(b));
  assert.deepEqual(noBranch, []); // ok — every entry renders something
  assert.deepEqual(noEntry, []); // ok — every branch is reachable from the list
  for (const name of ['moves', 'google']) assert.ok(entries.has(name), name + ' has no entry in the tab'); // ok — SF-029's screens are reachable
});

test('28.0ح · كل شاشة في التاب سكربتها محمّل في index.html', () => {
  const html = readFileSync(join(repo, 'app/index.html'), 'utf8');
  // الشاشات نفسها هي المصدر: كل `window.IBStoreX` في store-main بيتحوّل لاسم ملفه `store-x.js`،
  // فشاشة جديدة بتتحرس من غير ما حد يضيف اسمها هنا.
  const names = [...main.matchAll(/window\.IBStore([A-Z][A-Za-z]*)/g)].map((m) => m[1]);
  const files = [
    ...new Set(names.map((n) => 'store-' + n.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase() + '.js')),
  ];
  assert.ok(files.length >= 10, 'the screens were not found in store-main (' + files.length + ')');
  for (const f of files) {
    assert.ok(
      html.includes('js/pages/' + f),
      f + ' is not loaded by index.html — the screen has an entry and no script',
    ); // ok — every screen ships
  }
  // والاتنين بتوع SF-029 لازم يكونوا في القايمة (الحارس بيمسك اللي بيتنسى)
  for (const f of ['store-moves.js', 'store-google.js']) assert.ok(files.includes(f), f + ' left the tab'); // ok — the tab still carries them
});
