// SF-021 21.8: the store's build is fetched when a button is pressed, not with the page, and only once.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const head = {
  kids: [],
  append(el) {
    this.kids.push(el);
  },
};
let pageMine = false;
const idle = [];
const listeners = {};
const document = {
  readyState: 'complete',
  head,
  addEventListener(kind, fn) {
    (listeners[kind] ||= []).push(fn);
  },
  querySelector(sel) {
    if (sel === '[data-sf-imagine-page]') return pageMine ? {} : null;
    const of = (el) => sel.includes('link') ? el.tag === 'link' : el.tag === 'script';
    return head.kids.find(of) || null;
  },
  createElement(tag) {
    return {
      tag,
      attrs: {},
      setAttribute(k, v) {
        this.attrs[k] = v;
      },
    };
  },
};
globalThis.document = document;
globalThis.window = { requestIdleCallback: (fn) => idle.push(fn) };

const press = (target) => {
  for (const fn of listeners.click || []) fn({ target, preventDefault() {} });
};
const marked = { closest: (sel) => (sel === '[data-sf-imagine]' ? marked : null) };

test('nothing is fetched until a button is pressed', async () => {
  await import('../../storefront/src/js/imagine-loader.js');
  assert.equal(head.kids.length, 0, 'the page loaded the store by itself');
  press({ closest: () => null });
  assert.equal(head.kids.length, 0, 'a click somewhere else fetched the store');
  press(marked);
  assert.deepEqual(head.kids.map((k) => k.tag), ['script'], 'one script, and the build brings its own styles');
  assert.equal(head.kids[0].src, '/imagine/imagine.js');
});

test('on «تخيّل»’s own page the script comes after the page settles, with no press', async () => {
  pageMine = true;
  const fresh = await import('../../storefront/src/js/imagine-loader.js?page=1');
  assert.equal(fresh.start(), true);
  assert.equal(idle.length, 1, 'it waits for the idle moment');
  idle[0]();
  assert.equal(head.kids.filter((k) => k.tag === 'script').length, 1);
});

test('a second press adds nothing: one script', () => {
  press(marked);
  press(marked);
  assert.equal(head.kids.filter((k) => k.tag === 'link').length, 0);
  assert.equal(head.kids.filter((k) => k.tag === 'script').length, 1);
});

test('the two files it asks for are the build, and the shell does not carry them', () => {
  const js = readFileSync('storefront/public/imagine/imagine.js', 'utf8');
  const css = readFileSync('storefront/public/imagine/imagine.css', 'utf8');
  assert.match(js, /^\/\* [0-9a-f]{10} \*\//, 'the build names its content');
  assert.match(css, /^\/\* [0-9a-f]{10} \*\//);
  assert.ok(js.includes('sf:cart'), 'the store bundle does not speak the cart event');
  assert.ok(!js.includes('wc/store/v1'), 'the store bundle still calls WooCommerce');
  assert.ok(!js.includes('style="'), 'the store bundle carries inline style');
  for (const name of ['imagine.js', 'imagine.css']) {
    assert.ok(!existsSync('storefront/src/' + name), name + ' sits where the checker reads');
  }
  const shell = readFileSync('storefront/public/_sf/manifest.json', 'utf8');
  assert.ok(!shell.includes('imagine.js'), 'the shell manifest carries the store build');
  // the build puts its own style sheet inside the shadow root it draws in, at the address the loader's page serves
  assert.ok(js.includes('"/imagine/imagine.css"'), 'the build does not carry its own style sheet');
  assert.ok(js.includes('MutationObserver'), 'nothing applies the data-sf-css rules');
});
