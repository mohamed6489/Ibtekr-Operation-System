// The word map (rule S10): one word has one page in each language, every address in it is an address of the shop, and
// what it says for the day of the move is what Google reads today — but for the written list of corrections.
// Map: tests/fixtures/word-map.json · corrections: tools/storefront/corrections.json (brief-SF-044-v1.md §3).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const LANGS = ['en', 'ar'];
const WAVES = ['move', 'first-ten', 'twins', 'materials', 'later'];
const LONGEST = 70; // letters of a title (S2); 60 is what is aimed at, and a soft note in the panel
const APPROVED = [
  'هاند ميد مصر',
  'منتجات هاند ميد',
  'ديكورات منزلية',
  'ديكور بيت',
  'أثاث خشب مصري',
  'كراسي خشب',
  'مكرمية حائط',
  'سجاد يدوي',
  'أدوات مطبخ خشب',
  'إضاءة ديكور',
  'شنط هاند ميد',
  'هدايا هاند ميد',
  'handmade egypt',
  'home decor egypt',
  'macrame wall hanging egypt',
]; // the fifteen of content_keywords (file content_seo), in its order

const textOf = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
/** The rows of an inventory file, without its comments. */
const rowsOf = (name) =>
  textOf(`../fixtures/${name}`).split('\n').filter((line) => line && !line.startsWith('#')).map((line) =>
    line.split('\t')
  );

const map = JSON.parse(textOf('../fixtures/word-map.json'));
const corrections = JSON.parse(textOf('../../tools/storefront/corrections.json'));
const names = new Map(rowsOf('urls-2026-12.txt').map((row) => [row[5], row[7]]));
const today = new Map(
  rowsOf('titles-2026-12.txt').map(([path, , count, title, description]) => [path, { count, title, description }]),
);
const moved = new Set(rowsOf('redirects-2026-12.txt').map(([from]) => from));
const nowOf = (path, what) => corrections.find((one) => one.path === path && one.what === what)?.now;

const langOf = (path) => (path.startsWith('/ar/') ? 'ar' : 'en');
/** A word as people mean it: without its marks, and with the letters Arabic writes in two ways written in one. */
const plain = (word) =>
  word.toLowerCase().normalize('NFKC').replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/\s+/g, ' ').trim();

/** What is said twice, out of rows of [what is said, who says it]. */
function twice(said) {
  const owners = new Map();
  for (const [what, who] of said) owners.set(what, [...(owners.get(what) ?? []), who]);
  return [...owners].filter(([, all]) => all.length > 1).map(([what, all]) => `«${what}»: ${all.join(' · ')}`);
}

const addressesOf = (row) => [...Object.values(row.pages), ...row.twins, ...(row.merge ?? [])];

test('W1 · every address of the map is an address of the shop, in the language it stands under', () => {
  const wrong = [];
  for (const row of map) {
    const known = row.new ? [...row.twins, ...(row.merge ?? [])] : addressesOf(row);
    wrong.push(...known.filter((path) => !names.has(path)).map((path) => `${row.key}: ${path} is not in the list`));
    wrong.push(...addressesOf(row).filter((path) => moved.has(path)).map((path) => `${row.key}: ${path} has moved`));
    if (row.new) wrong.push(...addressesOf(row).filter((path) => names.has(path)).map((path) => `${path} is not new`));
    wrong.push(...LANGS.filter((lang) => langOf(row.pages[lang]) !== lang).map((lang) => `${row.key}: ${lang}`));
  }
  assert.deepEqual(wrong, []);
});

/** What a row lacks in one language. */
const lacksIn = ({ word, title, h1 }, lang) => [
  !word[lang].length && `no word in ${lang}`,
  (!title[lang] || title[lang].length > LONGEST) && `its title in ${lang}`,
  (!h1[lang] || h1[lang].includes('|')) && `its heading in ${lang}`,
];

/** Whether what opens later says its titles, and what has to be true before it does. */
const isSaid = ({ title, confirm }) => {
  const opens = Object.values(title ?? {});
  return confirm && opens.length && opens.every((one) => one.length <= LONGEST);
};

test('W2 · a row is whole: its words, its title and its heading in both languages, its step, and why', () => {
  const wrong = map.flatMap((row) =>
    [
      ...LANGS.flatMap((lang) => lacksIn(row, lang)),
      (!WAVES.includes(row.wave) || !row.why) && 'its step',
      row.later && !isSaid(row.later) && 'what opens later, and when',
    ].filter(Boolean).map((words) => `${row.key}: ${words}`)
  );
  assert.deepEqual(wrong, []);
  assert.equal(map.filter(({ wave }) => wave === 'first-ten').length, 10);
});

test('W3 · a word belongs to one page in a language, however it is spelled', () => {
  for (const lang of LANGS) {
    assert.deepEqual(twice(map.flatMap(({ key, word }) => word[lang].map((one) => [plain(one), key]))), [], lang);
  }
});

test('W4 · no two pages have one title, of the map or of the shop', () => {
  for (const lang of LANGS) {
    const own = map.flatMap(({ pages, title, later }) =>
      [title[lang], later?.title[lang]].filter(Boolean).map((one) => [plain(one), pages[lang]])
    );
    const held = new Set(map.map(({ pages }) => pages[lang]));
    const gone = new Set(map.flatMap(({ merge = [] }) => merge));
    const others = [...today].filter(([path]) => langOf(path) === lang && !held.has(path) && !gone.has(path));
    const taken = new Map(others.map(([path, { title }]) => [plain(nowOf(path, 'title') ?? title), path]));
    const clashes = own.filter(([title]) => taken.has(title)).map(([title, path]) => `${path}: ${taken.get(title)}`);
    assert.deepEqual([...twice(own), ...clashes], [], lang);
  }
});

test('W5 · a page is in one place: the main one of a row, a twin, or merged into another', () => {
  assert.deepEqual(twice(map.flatMap((row) => addressesOf(row).map((path) => [path, row.key]))), []);
});

test('W6 · what waits for the move keeps the title and the heading of today, or the corrected one', () => {
  const wrong = [];
  for (const { key, pages, title, h1 } of map.filter(({ wave }) => wave === 'move')) {
    for (const lang of LANGS) {
      const path = pages[lang];
      if (title[lang] !== (nowOf(path, 'title') ?? today.get(path).title)) wrong.push(`${key}: title ${lang}`);
      if (h1[lang] !== (nowOf(path, 'h1') ?? names.get(path))) wrong.push(`${key}: h1 ${lang}`);
    }
  }
  assert.deepEqual(wrong, []);
});

test('W7 · a twin shows as many products as its main page; the command measures the products themselves', () => {
  const wrong = map.flatMap(({ key, pages, twins }) =>
    twins.filter((path) => today.get(path).count !== today.get(pages[langOf(path)]).count).map((path) =>
      `${key}: ${path}`
    )
  );
  assert.deepEqual(wrong, []);
});

test('W8 · the fifteen approved words have a page each', () => {
  const carried = map.flatMap(({ approved, approvedWords = [], word }) =>
    approvedWords.filter((one) => approved && [...word.en, ...word.ar].includes(one))
  );
  assert.deepEqual([...carried].sort(), [...APPROVED].sort());
});

test('C1 · a correction names what is there today, letter for letter, and says something else', () => {
  const wasOf = {
    title: (path) => today.get(path)?.title,
    description: (path) => today.get(path)?.description,
    h1: (path) => names.get(path),
  };
  const wrong = corrections.filter(({ path, what, was, now, why }) =>
    wasOf[what]?.(path) !== was || moved.has(path) || !now || now === was || !why
  );
  assert.deepEqual(wrong, []);
  assert.deepEqual(twice(corrections.map(({ path, what }) => [`${path} ${what}`, what])), []);
});

test('C2 · after the corrections no page says what was wrong', () => {
  const WRONG = /Ebtekar|\[html_block|SEO Title options|20[12]\d/;
  const isForeign = (path, text) => langOf(path) === 'en' && /[\u0600-\u06FF]/.test(text);
  const wrong = [...today].flatMap(([path, page]) =>
    ['title', 'description'].map((what) => [path, nowOf(path, what) ?? page[what]])
      // an empty list is closed, so what it says is read by nobody
      .filter(([, text]) => page.count !== '0' && (WRONG.test(text) || isForeign(path, text)))
      .map(([, text]) => `${path}: ${text}`)
  );
  assert.deepEqual(wrong, []);
});
