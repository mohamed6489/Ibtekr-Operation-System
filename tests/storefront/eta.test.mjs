// SF-014 · the delivery day on a page and the delivery day in the notification: the same arithmetic, 300 cases of it,
// and the two files that hold it the same to the byte.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadUmd } from '../helpers/load-umd.mjs';
import { dayText, etaAdd, etaOf } from '../../storefront/lib/eta.js';

const catalog = loadUmd(new URL('../../supabase/functions/_shared/notif-catalog.js', import.meta.url));
const inRepository = (path) => new URL('../../' + path, import.meta.url);

/** The catalogue's own sentence for the same case, in its «تاريخين» mode. */
const saidByCatalog = (days, cfg, today) => catalog.etaOf(days, { ...cfg, mode: 'date' }, today);

/** The catalogue writes a day as «YYYY/MM/DD»; the pages write it «YYYY-MM-DD». */
const slash = (day) => (day ? day.replace(/-/g, '/') : '');

const DAYS = [1, 2, 3, 5, 8, 14, 30];
const OFFS = [[], [5], [5, 6], [6], [1, 2, 3, 4, 5]];
const SPANS = [0, 1, 3, 5, 9];
const HOLIDAYS = [[], ['2027-01-07'], ['2027-01-01', '2027-01-07', '2027-04-25']];

/** The day `away` days after 29 December 2026, written the way both sides read it. */
const dayAfter = (away) => dayText(etaAdd('2026-12-29', away, { off: [], holidays: [] }));

test('14.1 the delivery day on a page is the delivery day in the notification, 300 times over', () => {
  let cases = 0;
  for (let i = 0; i < 300; i += 1) {
    const days = DAYS[i % DAYS.length];
    const cfg = {
      ship: i % 7,
      span: SPANS[i % SPANS.length],
      off: OFFS[i % OFFS.length],
      holidays: HOLIDAYS[i % HOLIDAYS.length],
    };
    const today = dayAfter(i % 40);
    const mine = etaOf(days, cfg, today);
    const theirs = saidByCatalog(days, cfg, today);
    assert.ok(mine, `no date for ${JSON.stringify({ days, cfg, today })}`);
    const asSentence = slash(mine.from) + (cfg.span > 0 ? ' – ' + slash(mine.to) : '');
    assert.equal(asSentence, theirs, JSON.stringify({ days, cfg, today }));
    cases += 1;
  }
  assert.equal(cases, 300);
});

test('14.1 a thing that takes no days has no date on either side, and a day off is not counted', () => {
  for (const days of [0, null, undefined, -3, 'x']) {
    assert.equal(etaOf(days, { ship: 3, span: 5 }, '2026-12-29'), null, String(days));
    const same = catalog.etaOf(days, { ship: 3, span: 5 }, '2026-12-29');
    assert.equal(saidByCatalog(days, { ship: 3, span: 5 }, '2026-12-29'), same);
  }
  // the shop shuts on Friday and on Monday the 4th: three working days after Thursday the 31st is Tuesday the 5th
  const shut = { ship: 0, span: 0, off: [5], holidays: ['2027-01-04'] };
  assert.equal(etaOf(3, shut, '2026-12-31').from, '2027-01-05');
  assert.equal(saidByCatalog(3, shut, '2026-12-31'), slash(etaOf(3, shut, '2026-12-31').from));
});

test('14.1 the two copies of the file are the same file, to the byte', () => {
  const page = readFileSync(inRepository('storefront/lib/eta.js'), 'utf8');
  const shared = readFileSync(inRepository('supabase/functions/_shared/eta.js'), 'utf8');
  assert.equal(page, shared, 'storefront/lib/eta.js and _shared/eta.js drifted apart');
});
