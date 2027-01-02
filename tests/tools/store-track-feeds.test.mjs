// الشاشتين: المستند اللي بتفتحه، الحق، وحالة كل منصة/فيد (اللي لازم تبان مختلفة).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import '../../storefront/lib/doc-shapes.js';

const repo = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

function load(file, { can = true, say = null } = {}) {
  const made = [];
  const screens = [];
  const win = {
    IBSITE: 'https://ibtekr.club',
    IBShop: { can: () => ({ view: can, money: false }), say: async (p) => (say ? say(p) : null) },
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
    IBDocShapes: globalThis.IBDocShapes,
    IBUI: { h: (tag, attrs, ...kids) => ({ tag, attrs: attrs || {}, kids }) },
  };
  new Function('window', readFileSync(join(repo, 'app/js/pages', file), 'utf8'))(win);
  return { win, made, screens };
}

test('28.0a · each screen opens its own document, and follows store.view', () => {
  const t = load('store-track.js');
  t.win.IBStoreTrack.view();
  assert.equal(t.made[0].kind, 'tracking'); // ok — the tracking document
  assert.equal(t.screens[0].kind, 'tracking');
  const f = load('store-feeds.js');
  f.win.IBStoreFeeds.view();
  assert.equal(f.made[0].kind, 'feeds'); // ok — the feeds document
  const off = load('store-track.js', { can: false });
  off.win.IBStoreTrack.view();
  assert.equal(off.made[0].can(), false); // ok — no view right, no screen
});

test('28.0b · each platform reads on, broken or off — three states that do not look alike', () => {
  const { win } = load('store-track.js');
  const st = { draft: { both: { meta: '1234567890123456', tiktok: 'GTM-ABC', ga4: '', clarity: 'abcdef1234' } } };
  const s = win.IBStoreTrack.states(st);
  const by = Object.fromEntries(s.map((x) => [x.key, x.state]));
  assert.equal(by.meta, 'on'); // ok — a good number
  assert.equal(by.tiktok, 'bad'); // ok — broken, and it says so
  assert.equal(by.ga4, 'off'); // ok — an empty field is off, not broken
  assert.equal(by.ads, 'off'); // ok — not written at all
  assert.equal(by.clarity, 'on');
});

test('28.0c · the feeds screen counts each feed and says why products stayed out', async () => {
  const { win, screens } = load('store-feeds.js', {
    say: async () => ({ in: 600, out: 2, why: { no_image: 1, hidden: 1 } }),
  });
  const st = {
    draft: {
      both: {
        list: [{ path: '/old.xml', format: 'google', lang: 'ar', on: true }, {
          path: '/off.xml',
          format: 'meta',
          lang: 'en',
          on: false,
        }],
      },
    },
  };
  assert.equal(await win.IBStoreFeeds.counts(st), true); // ok — the first read has something new
  win.IBStoreFeeds.view();
  assert.equal(await win.IBStoreFeeds.counts(st), false); // ok — the second read changes nothing, so no redraw
  const tree = screens[0].preview(st);
  // المعاينة بقت ملفوفة في `div` واحد (شاشة المستندات بتحوّل العقد لنص، فالعقد مش بتترمي لها)
  const inner = tree.kids && tree.kids[0] && tree.kids[0].kids ? tree.kids[0] : tree;
  const items = Array.isArray(inner.kids[0]) ? inner.kids[0] : inner.kids;
  assert.equal(items.length, 2); // ok — a line per feed
  assert.equal(items[0].attrs['data-state'], 'on'); // ok — the live feed says so
  assert.equal(items[1].attrs['data-state'], 'off'); // ok — the closed one reads differently
  assert.ok(String(items[0].kids[0]).includes('داخل 600')); // ok — how many went in
  assert.ok(String(items[0].kids[0]).includes('no_image 1')); // ok — and why the rest did not
});

test('28.0د · the feeds screen says out loud that the rows cannot be edited here — on the EMPTY document too', () => {
  const { win, screens } = load('store-feeds.js', { say: async () => ({ in: 0, out: 0, why: {} }) });
  const empty = { draft: { both: { list: [] } } };
  win.IBStoreFeeds.view();
  // السطر بقى في `lead` بتاع الشاشة (فوق الحقول، وفي كل حالة) مش في المعاينة: الحالة الفاضية هي اللي التاجر بيتلخّم فيها
  const said = JSON.stringify(screens[0].lead(empty));
  assert.ok(said.includes('sff-no-editor')); // ok — the note is drawn on the empty document
  assert.ok(said.includes('محرّر صفوف')); // ok — and it names what is missing
  // والمعاينة الفاضية بقت سطر واحد بس: مفيش فيد لسه
  const preview = JSON.stringify(screens[0].preview(empty));
  assert.ok(preview.includes('مفيش فيد لسه')); // ok — the empty state still says so
  assert.ok(!preview.includes('sff-no-editor')); // ok — the note is not duplicated into the preview
});
