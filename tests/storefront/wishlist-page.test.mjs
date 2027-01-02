// SF-010 · the wishlist on the server: the page's own words, the cards the device kept, numbers only and forty at
// most, and an answer that is never cached (brief §3, 10.9, 10.10).
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import worker from '../../storefront/worker.js';
import { idsOf } from '../../storefront/pages/wishlist.js';

const at = (path) => new URL('../../' + path, import.meta.url);
const shell = JSON.parse(readFileSync(at('tests/fixtures/shell-2026-12.json'), 'utf8'));
const SITE = shell.site;
const rows = readFileSync(at('tests/fixtures/urls-2026-12.txt'), 'utf8').split('\n')
  .filter((line) => line.trim() && !line.startsWith('#'))
  .map((line) => {
    const [status, kind, lang, id, , path] = line.split('\t');
    return { status, kind, lang, id: Number(id) || null, path };
  });
const ASSETS = {
  async fetch(request) {
    const file = 'storefront/public' + new URL(request.url).pathname;
    return existsSync(at(file)) ? new Response(readFileSync(at(file))) : new Response('', { status: 404 });
  },
};
const CARD = {
  id: 3,
  asked: 3,
  path: '/product/a/',
  name: 'A lamp',
  image: 'https://ibtekr.club/wp-content/uploads/a.webp',
  set: '1050x1200 190x217',
  price: 2650,
  choose: false,
  custom: false,
  stock: true,
};

/** The Worker asked for one address, with the catalogue answering as the test says. */
async function ask(path, cards = [CARD]) {
  const asked = [];
  const read = async (name, args = {}) => {
    asked.push([name, args]);
    if (name === 'sf_links') return { rows, redirects: [] };
    if (name === 'sf_site') return { ...shell.menus[args.lang], icon: shell.icon };
    if (name === 'sf_cards') return cards;
    if (name === 'sf_page') {
      return {
        title: 'Wishlist',
        description: '',
        heading: 'Wishlist',
        html: '',
        image: null,
        other: null,
        index: false,
      };
    }
    return null;
  };
  const response = await worker.fetch(new Request(SITE + path), { SITE, ASSETS, read });
  return { status: response.status, html: await response.text(), asked, headers: response.headers };
}

test('10.10 the numbers are numbers only: 1,abc,-3,1e9 and a repeat give one product', () => {
  assert.deepEqual(idsOf('?ids=1,abc,-3,1e9,1'), [1]);
  assert.deepEqual(idsOf('?ids='), []);
  assert.deepEqual(idsOf(''), []);
  assert.deepEqual(idsOf('?ids=0'), []);
  assert.deepEqual(idsOf('?ids=2,1,2'), [2, 1]);
  const many = Array.from({ length: 41 }, (_, i) => i + 1);
  assert.equal(idsOf('?ids=' + many.join(',')).length, 40);
});

test('10.9 the wishlist page says what it holds, and the answer is never cached', async () => {
  const page = await ask('/wishlist/?ids=3');
  assert.equal(page.status, 200);
  assert.equal(page.headers.get('cache-control'), 'no-store');
  assert.equal(page.asked.find(([name]) => name === 'sf_cards')[1].ids.length, 1);
  assert.match(page.html, /data-sf-cards/);
  assert.match(page.html, /href="\/product\/a\/"/);
  assert.match(page.html, /noindex/, 'a wishlist is not for Google');
});

test('10.9 a wishlist with nothing in it says so, and asks for no cards', async () => {
  const page = await ask('/wishlist/');
  assert.equal(page.status, 200);
  assert.equal(page.asked.some(([name]) => name === 'sf_cards'), false);
  assert.match(page.html, /Nothing saved yet/);
  assert.match(page.html, /needs JavaScript/);
});

test('10.9 the Arabic wishlist speaks Arabic', async () => {
  const page = await ask('/ar/wishlist/');
  assert.match(page.html, /مفيش حاجة محفوظة لسه/);
});

test('10.9 the address the script asks for holds the numbers the device kept', async () => {
  const { wishAddress } = await import('../../storefront/src/js/wishlist.js');
  assert.equal(wishAddress('/wishlist/', [3, 5]), '/wishlist/?ids=3,5');
  assert.equal(wishAddress('/wishlist/', []), '/wishlist/', 'nothing kept is the page itself');
  assert.equal(wishAddress('/ar/wishlist/', ['7']), '/ar/wishlist/?ids=7');
});
