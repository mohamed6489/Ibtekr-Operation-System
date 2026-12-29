// «اعمل تصميمك» — the page's one Turnstile box (design/js/turnstile.js): two tokens asked for at the same time must not take each
// other's widget away (REVIEW item 5). A page and a widget stand in for Cloudflare here: a widget answers its challenge after a
// moment, and a widget whose box leaves the page answers with its error callback — which is what the page saw before the queue.
// One page stands for the whole run: the module keeps the script it loaded, the way a real page does.
import test from 'node:test';
import assert from 'node:assert/strict';
import { getToken } from '../../design/js/turnstile.js';

const widgets = new Map(); // id → { box, finish, fail }
const live = new Set();
let peak = 0, seq = 0, failing = 0;
const body = {
  append(node) { node.parentNode = body; },
  removeChild(node) { node.parentNode = null; for (const w of [...widgets.values()]) if (w.box === node) w.fail(); },
};
const turnstile = {
  render(box, opts) {
    const id = ++seq;
    const w = {
      box,
      finish: (token) => { if (!widgets.has(id)) return; widgets.delete(id); live.delete(id); opts.callback(token); },
      fail: () => { if (!widgets.has(id)) return; widgets.delete(id); live.delete(id); opts['error-callback'](); },
    };
    widgets.set(id, w);
    live.add(id);
    peak = Math.max(peak, live.size);
    const fail = failing > 0;
    if (fail) failing -= 1;
    setTimeout(() => (fail ? w.fail() : w.finish('tok-' + id)), 25);
    return id;
  },
  execute() { /* the widget the page just rendered runs on its own */ },
  remove(id) { const w = widgets.get(id); if (w) w.fail(); },
};
globalThis.window = { turnstile };
globalThis.document = {
  head: { append(s) { setTimeout(() => s.onload && s.onload(), 0); } },
  body,
  createElement: (tag) => (tag === 'script' ? { src: '', async: false, defer: false, onload: null, onerror: null } : { hidden: false, parentNode: null }),
};

test('the page asks for one token at a time: a save and an upload together do not take each other’s widget', async () => {
  const [a, b] = await Promise.all([getToken('key'), getToken('key')]);
  assert.match(String(a), /^tok-\d+$/, 'the first request got its token');
  assert.match(String(b), /^tok-\d+$/, 'and so did the one behind it');
  assert.notEqual(a, b, 'two tokens, not one twice');
  assert.equal(peak, 1, 'never more than one widget on the page');
});

test('a token that comes back empty does not hold up the request behind it', async () => {
  // the next widget fails (that is its null): the request behind it still renders its own widget and gets a token
  failing = 1;
  const before = seq;
  const [a, b] = await Promise.all([getToken('key'), getToken('key')]);
  assert.equal(a, null, 'the widget that failed answered null');
  assert.equal(b, 'tok-' + (before + 2), 'the request behind it got a token of its own');
  assert.equal(peak, 1, 'one widget at a time');
});
