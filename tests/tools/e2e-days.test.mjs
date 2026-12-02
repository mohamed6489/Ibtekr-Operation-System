import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

// The e2e suite passes at any hour (30 Nov: the CI run that crossed 22:00Z — midnight in Cairo — failed in thirty tests that had
// nothing to do with its change). The mock and the specs count days on Cairo's calendar, with tests/e2e/cairo.mjs; what broke was
// the day taken from UTC (new Date().toISOString().slice(0, 10) is Cairo's yesterday for two hours a night, three in summer), an
// instant built from UTC's hours or a fixed +2, and the machine's own zone (the page's is Cairo by the config; the worker's is
// whatever the machine has). None of those may come back into tests/e2e — only the lines listed below, each with its reason.
const dir = new URL('../e2e/', import.meta.url);
const files = readdirSync(dir).filter((f) => f.endsWith('.mjs') && f !== 'cairo.mjs').sort(); // cairo.mjs is where the arithmetic lives
const RULES = [
  [/toISOString\(\)\s*\.\s*(?:slice|substring|substr)\(\s*0\s*,\s*(?:10|7)\s*\)|toISOString\(\)\s*\.\s*split\(\s*['"]T['"]\s*\)/, 'the UTC day of an instant — cairoDayOf(at), cairoDay(n), addDays(day, n), addMonths(month, n)'],
  [/\b(?:get|set)UTC(?:FullYear|Month|Date|Day|Hours|Minutes)\(/, 'UTC\'s calendar or clock — weekday(day), monthEnd(month), cairoAt(day, time), cairoStamp(n, time)'],
  [/\.(?:get(?:FullYear|Month|Date|Day|Hours|Minutes)|set(?:FullYear|Month|Date|Hours|Minutes))\(/, 'the machine\'s own zone — cairoClock(at), cairoAt(day, time)'],
  [/new Date\(\s*\d{4}\s*,/, 'a date in the machine\'s own zone — cairoAt(day, time)'],
  [/[+-]0[23]:00['"`]/, 'a fixed offset for Cairo (it is +03:00 in summer) — cairoAt(day, time)'],
];
// file → the lines that may: [a piece of the line, why]
const ALLOWED = {
  'supabase-mock.mjs': [["' · ' + new Date().toISOString().slice(0, 10), brand_id", 'a studio batch\'s title carries the server\'s own day (ai-images: deps.now().slice(0, 10)), like the page\'s own titles — a name, not a day the rows are counted on']],
};

test('no day from UTC, no instant from UTC\'s hours or a fixed +2, nothing from the machine\'s zone in tests/e2e', () => {
  const found = []; const used = new Set();
  for (const f of files) {
    readFileSync(new URL(f, dir), 'utf8').split('\n').forEach((line, i) => {
      for (const [re, why] of RULES) {
        if (!re.test(line)) continue;
        const ok = (ALLOWED[f] || []).find(([piece]) => line.includes(piece));
        if (ok) { used.add(f + '|' + ok[0]); continue; }
        found.push(f + ':' + (i + 1) + ' — ' + why + ' — ' + line.trim().slice(0, 110));
      }
    });
  }
  assert.deepEqual(found, []);
  for (const [f, list] of Object.entries(ALLOWED)) for (const [piece] of list) assert.ok(used.has(f + '|' + piece), f + ': the allowed line «' + piece + '» is gone — drop it from the list');
});

test('the suite is wired to Cairo\'s calendar: the page\'s zone in the config, the mocks\' days from cairo.mjs', () => {
  const config = readFileSync(new URL('../playwright.config.mjs', import.meta.url), 'utf8');
  assert.match(config, /timezoneId:\s*'Africa\/Cairo'/); // IBOrders.today() and every local date of the page
  assert.match(config, /^import '\.\/e2e\/clock\.mjs';/); // the moved clock before any spec
  for (const f of ['supabase-mock.mjs', 'hr-mock.mjs', 'mkt-mock.mjs']) assert.match(readFileSync(new URL(f, dir), 'utf8'), /from '\.\/cairo\.mjs'/, f);
  for (const f of files) assert.doesNotMatch(readFileSync(new URL(f, dir), 'utf8'), /\btimezoneId\s*:/, f + ' moves the page to another zone');
});
