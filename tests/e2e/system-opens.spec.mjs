// The system opens, page by page, the way a member finds it in the morning: signed in, every page of the menu, and
// every page a package has added. No page breaks another, nothing of the machine is read on the screen, and every button
// and list is the system's own. The mock of the tests answers; with OLD_SYSTEM=<commit> it is the mock of that commit,
// which refuses a column or a function the live database does not have yet — the day between a merge and its migrations.
import { execFileSync } from 'node:child_process';
import { rmSync, writeFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { enter, quietOf, roomsOf } from './system-rooms.mjs';
import { LIVE, signIn } from './tour-walk.mjs';

const OLD = process.env.OLD_SYSTEM ?? '';
const ROOMS = ['dashboard', 'orders', 'vendors', 'accounts', 'tickets', 'reports']; // the pages the shell draws itself
const DEEP = ['shop']; // the pages whose screens are opened from links inside them
const OWN_LISTS = ['orders']; // the one page that has lists of its own, from before the kit
const OF_THE_MACHINE = /\[object |\bundefined\b|\bNaN\b/;
const GREY = 'rgb(239, 239, 239)'; // what a browser paints a button nobody dressed

test.beforeEach(() => test.skip(LIVE, 'the mocked Supabase only'));

/** The mock the pages are answered by: today's, or the one of an older commit. */
async function mockOf() {
  if (!OLD) return import('./supabase-mock.mjs');
  const file = new URL(`./supabase-mock-${process.pid}.old.mjs`, import.meta.url);
  const read = { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 };
  writeFileSync(file, execFileSync('git', ['show', `${OLD}:tests/e2e/supabase-mock.mjs`], read));
  try {
    return await import(file.href);
  } finally {
    rmSync(file);
  }
}

/**
 * What the page asked the database for and was refused to the end: a table that says no and is then asked again for
 * less is a page that knows the live database may be a day behind.
 */
function refusals(page) {
  const open = new Map();
  page.on('response', (answer) => {
    const ask = new URL(answer.url());
    const table = ask.pathname.match(/\/rest\/v1\/(.+)$/)?.[1];
    if (!table) return;
    if (answer.status() === 403) return; // not allowed is an answer: the page of a member who may not
    if (answer.status() < 400) open.delete(table);
    else open.set(table, `${answer.status()} ${table} ${(ask.searchParams.get('select') ?? '').slice(0, 300)}`);
  });
  return () => {
    const left = [...open.values()];
    open.clear();
    return left;
  };
}

/** The pages that were there at the older commit: what those ask for has to be answered by its database. */
const oldPages = () =>
  new Set(
    execFileSync('git', ['grep', '-ohE', "IBPages\\.register\\('[a-z]+'", OLD, '--', 'app/js'], { encoding: 'utf8' })
      .match(/'[a-z]+'/g).map((one) => one.slice(1, -1)).concat(ROOMS),
  );

/** What a member would call broken on the page that is open. */
const seen = (page) =>
  page.evaluate((grey) => {
    const inView = (el) => el.checkVisibility() && el.getBoundingClientRect().width > 0;
    // the orders page lives in a shadow of its own: its words and pieces are read from inside it
    const insideOf = (el) => (el.shadowRoot ? [...el.shadowRoot.children] : [el]);
    const hosts = [...document.querySelectorAll('main, #orders')].filter(inView).flatMap(insideOf);
    const said = hosts.map((el) => el.innerText ?? '').join('\n');
    const all = (what) => hosts.flatMap((el) => [...el.querySelectorAll(what)]).filter(inView);
    const words = (el) => (el.innerText || el.getAttribute('aria-label') || el.id || el.className).trim().slice(0, 40);
    return {
      drawn: Boolean(said.trim()),
      text: said,
      grey: all('button').filter((el) => getComputedStyle(el).backgroundColor === grey).map(words),
      lists: all('select').map((el) => el.id || el.name || words(el)),
    };
  }, GREY);

test('every page of the system opens, and nothing on it is broken', async ({ page }) => {
  test.setTimeout(180_000);
  const broken = [];
  page.on('pageerror', (error) => broken.push(`${new URL(page.url()).hash} ${error.message.slice(0, 160)}`));
  const refused = refusals(page);
  const quiet = quietOf(page);
  const { installSupabaseMock } = await mockOf();
  await installSupabaseMock(page);
  await signIn(page);
  await quiet();
  const own = await page.evaluate(() => Object.keys(window.IBPages.all()));
  const inside = [];
  for (const name of own.filter((one) => DEEP.includes(one))) {
    await enter(page, name, quiet);
    inside.push(...await roomsOf(page, name, quiet));
  }
  refused();
  const answered = OLD ? oldPages() : null;
  for (const name of [...ROOMS, ...own, ...inside]) {
    const endless = await enter(page, name, quiet);
    if (endless) broken.push(`${name}: ${endless}`);
    const { drawn, text, grey, lists } = await seen(page);
    for (const one of refused()) {
      if (!answered || answered.has(name)) broken.push(`${name}: the database refused ${one}`);
    }
    if (!drawn) broken.push(`${name}: nothing is drawn`);
    if (OF_THE_MACHINE.test(text)) {
      broken.push(`${name}: reads «${text.match(OF_THE_MACHINE)[0].trim()}» on the screen`);
    }
    if (grey.length) broken.push(`${name}: a button with no clothes: ${grey.slice(0, 3).join(' · ')}`);
    if (lists.length && !OWN_LISTS.includes(name)) {
      broken.push(`${name}: a list of the browser, not of the system: ${lists.slice(0, 3).join(' · ')}`);
    }
  }
  expect(broken).toEqual([]);
});
