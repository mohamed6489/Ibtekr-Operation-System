// شاشة «إيميلات الأوردر»: المستند اللي بتفتحه، والستة اللي بتعرضهم.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as mail from '../../storefront/lib/store-mail.js';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const src = readFileSync(join(repo, 'app/js/pages/store-mails.js'), 'utf8');

function load({ can = true } = {}) {
  const made = [];
  const screens = [];
  const win = {
    IBSITE: 'https://ibtekr.club',
    IBShop: { can: () => ({ view: can, money: false }) },
    IBStoreMail: mail,
    IBStoreDoc: {
      make: (o) => {
        made.push(o);
        return { st: { loaded: true }, save() {}, publish() {}, look: {}, draw() {} };
      },
      screen: (o, st, draw) => {
        screens.push(o);
        return { el: null };
      },
    },
  };
  const fn = new Function('window', src);
  fn(win);
  return { win, made, screens };
}

test('27.0a · the screen opens the mails document, not another one', () => {
  const { win, made, screens } = load();
  assert.equal(typeof win.IBStoreMails.view, 'function');
  win.IBStoreMails.view();
  assert.equal(made[0].kind, 'mails'); // ok — the screen is the mails document
  assert.equal(screens[0].kind, 'mails');
  assert.equal(screens[0].title, 'إيميلات الأوردر');
});

test('27.0b · the six kinds are written down on the screen', () => {
  const { win } = load();
  assert.deepEqual(win.IBStoreMails.KINDS, ['placed', 'confirmed', 'shipped', 'done', 'cancelled', 'refunded']); // ok — the six, no more
});

test('27.0c · the screen follows store.view, and never asks for money rights', () => {
  const m = load({ can: false });
  m.win.IBStoreMails.view();
  assert.equal(m.made[0].can(), false); // ok — no view right, no screen
});

test('27.0d · the screen is wired into the shop page: the tab opens it, and the list names it', () => {
  const main = readFileSync(join(repo, 'app/js/pages/store-main.js'), 'utf8');
  assert.ok(/st\.screen === 'mails'[^\n]*IBStoreMails\.view\(\)/.test(main)); // ok — the reach tab opens the mails screen
  assert.ok(main.includes("'#shop-reach-mails'")); // ok — and the list has its own line
  const html = readFileSync(join(repo, 'app/index.html'), 'utf8');
  assert.ok(html.includes('js/pages/store-mails.js')); // ok — the page is loaded at all
  assert.ok(html.includes('js/pages/store-lib-store-mail.js'));
});

test('27.1f · the preview frame is inert, and its body is the sender\u2019s own build', () => {
  globalThis.h = (tag, attrs, ...kids) => ({ tag, attrs: attrs || {}, kids });
  const { win } = load();
  const st = {
    draft: { ar: { placed_subject: 'طلبك {رقم_الأوردر}', placed_lead: 'أهلاً {الاسم}', placed_cta: 'تابع طلبك' } },
    live: {},
  };
  const tree = win.IBStoreMails.preview(st, () => {});
  const frames = [];
  const walk = (n) => {
    if (!n || typeof n !== 'object') return;
    if (n.tag === 'iframe') frames.push(n);
    (n.kids || []).forEach(walk);
  };
  walk(tree);
  assert.equal(frames.length, 1); // ok — one frame, the email
  const frame = frames[0];
  assert.equal(frame.attrs.sandbox, ''); // ok — inert: no scripts, no same-origin
  const words = mail.wordsFor(st.draft, 'placed', 'ar');
  const sent = mail.build({
    kind: 'placed',
    order: mail.PREVIEW_ORDER,
    words: { ar: words },
    site: 'https://ibtekr.club',
    lang: 'ar',
  });
  assert.equal(frame.attrs.srcdoc, sent.html); // ok — the frame shows exactly what the sender builds
  assert.ok(frame.attrs.srcdoc.includes('طلبك 231045')); // ok — the draft's words are what is previewed
});
