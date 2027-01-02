// SF-036 · the account's screens as pages: the addresses they answer (36.9), and the pages themselves asking for
// nothing from another site (36.8, the page's half; the keyboard's half is in the browser, in sf036-account.spec.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { draw as drawAccount } from '../../storefront/pages/account.js';
import { draw as drawTrack } from '../../storefront/pages/track.js';
import { accountWords } from '../../storefront/words/account.js';
import { trackWords } from '../../storefront/words/track.js';

const routeBox = {};
routeBox.globalThis = routeBox;
runInNewContext(readFileSync(new URL('../../storefront/lib/route.js', import.meta.url), 'utf8'), routeBox);
const { route, tablesOf } = routeBox.IBRoute;
const tables = tablesOf([{ path: '/', kind: 'home' }, { path: '/ar/', kind: 'home', lang: 'ar' }], []);
const go = (path) => route(path, tables);

test("36.9 · the account's addresses, in both languages, open the screen they name", () => {
  const cases = [
    ['/my-account/', 'account', null],
    ['/ar/my-account/', 'account', null],
    ['/my-account/orders/', 'account', null],
    ['/ar/my-account/orders/', 'account', null],
    ['/orders/900002/', 'order', '900002'],
    ['/ar/orders/900002/', 'order', '900002'],
    ['/orders/IB-900002/', 'order', '900002'],
    ['/ar/orders/IB-900002/', 'order', '900002'],
    ['/edit-address/', 'edit-address', null],
    ['/ar/edit-address/', 'edit-address', null],
    ['/order-tracking/', 'track', null],
    ['/ar/order-tracking/', 'track', null],
  ];
  for (const [path, kind, id] of cases) {
    const found = go(path);
    assert.deepEqual([found.kind, found.lang, found.id], [kind, path.startsWith('/ar/') ? 'ar' : 'en', id], path);
    assert.equal(found.redirect, undefined, path + ' opens as it is typed');
  }
});

test('36.9 · one address each: no last slash is one redirect, and what is not an order number is not an order', () => {
  assert.equal(go('/my-account').redirect, '/my-account/');
  assert.equal(go('/ar/order-tracking').redirect, '/ar/order-tracking/');
  assert.equal(go('/orders/nine/').kind, 'missing');
  assert.equal(go('/orders/').kind, 'missing');
  // the old site's other account links still open as they were typed; its orders list is ours now, so it is one hop
  assert.equal(go('/My-Account/orders/').redirect, '/my-account/orders/');
  assert.deepEqual(go('/My-Account/view-order/9/').kind, 'missing');
});

test('36.8 · the account and the tracking pages ask for nothing from another site, in both languages', () => {
  for (const lang of ['en', 'ar']) {
    for (const [name, html] of [['account', drawAccount({ lang })], ['track', drawTrack({ lang })]]) {
      const where = name + ' ' + lang;
      assert.equal(/https?:\/\//.test(html), false, where + ': no outside address is written into the page');
      assert.equal(/<script/.test(html), false, where + ': no script of its own');
      assert.equal(/style=/.test(html), false, where + ': no style of its own');
    }
  }
});

test('36.1 · the two screens are drawn in their own words, and each carries its own heading', () => {
  for (const lang of ['en', 'ar']) {
    const account = drawAccount({ lang });
    assert.ok(account.includes(accountWords(lang).title), "the account's own title: " + lang);
    assert.ok(account.includes(accountWords(lang).outAll), 'the way out of every device: ' + lang);
    const track = drawTrack({ lang });
    assert.ok(track.includes(trackWords(lang).title), "the tracking screen's own title: " + lang);
    assert.ok(track.includes(trackWords(lang).number), 'the number it asks for: ' + lang);
  }
});
