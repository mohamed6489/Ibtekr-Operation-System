// SF-009 · test v1 · on 75107317 · 2026-12-29 · its place in the repository: tests/storefront/home-page.test.mjs
// The home page, the acceptance test on the server: the page asked of storefront/worker.js whole, with the blocks of
// tests/fixtures/home-2026-12.json as `sf_page` gives them. What a finger does to it is the browser's test: tests/e2e/storefront-home.spec.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { brotliCompressSync, constants } from 'node:zlib';
import { existsSync, readFileSync } from 'node:fs';
import worker from '../../storefront/worker.js';

const at = (f) => new URL('../../' + f, import.meta.url), text = (f) => readFileSync(at(f), 'utf8'), json = (f) => JSON.parse(text(f));
const old = json('tests/fixtures/shell-2026-12.json'), SITE = old.site, HOME = { en: '/', ar: '/ar/' };
const table = (f) => text(f).split('\n').filter((l) => l.trim() && !l.startsWith('#')).map((l) => l.split('\t'));
const rows = table('tests/fixtures/urls-2026-12.txt').map(([status, kind, lang, id, , path, to, name]) => ({ kind, lang, id: Number(id) || null, path, guest: status === '302' ? to : null, name: name || null })), opens = new Set(rows.map((r) => r.path));
/** The blocks as the data gives them: nothing of how they were asked for, and nothing of what the old site said. */
const clean = (v) => (Array.isArray(v) ? v.map(clean) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([k]) => k !== 'was' || typeof v[k] === 'number').filter(([k]) => k !== 'ask').map(([k, x]) => [k, clean(x)])) : v);
const HOMES = Object.fromEntries(Object.entries(json('tests/fixtures/home-2026-12.json').blocks).map(([l, b]) => [l, clean(b)]));
const ask = async (lang, blocks, page = {}) => {
  const h = old.heads.find((x) => x.kind === 'home' && x.lang === lang), env = { SITE, ASSETS: { async fetch(req) { const f = 'storefront/public' + new URL(req.url).pathname; return existsSync(at(f)) ? new Response(readFileSync(at(f))) : new Response('', { status: 404 }); } },
    async read(name, args = {}) { if (name === 'sf_links') return { rows, redirects: [] }; if (name === 'sf_site') return { ...old.menus[args.lang], icon: old.icon }; return { title: h.title, description: h.description, heading: 'Ibtekr, the handmade shop', html: '', image: null, other: null, index: true, blocks, ...page }; } };
  const r = await worker.fetch(new Request(SITE + HOME[lang]), env), html = await r.text(); return { status: r.status, html, main: html.match(/<main\b[\s\S]*<\/main>/i)?.[0] ?? '' };
};
const CODES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', '#39': "'" };
const plain = (s) => String(s ?? '').replace(/<(svg|style)\b[\s\S]*?<\/\1>/gi, '').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]*>/g, ' ').replace(/&(#39|amp|lt|gt|quot|apos|nbsp);/g, (_, e) => CODES[e]).replace(/[ \t\u00a0]+/g, ' ').replace(/ ?\n ?/g, '\n').trim();
const attrs = (s) => Object.fromEntries([...s.matchAll(/([a-z][\w:-]*)(?:\s*=\s*"([^"]*)")?/gi)].map((m) => [m[1].toLowerCase(), (m[2] ?? '').replace(/&(#39|amp|lt|gt|quot|apos|nbsp);/g, (_, e) => CODES[e])]));
const tags = (html, name) => [...html.matchAll(new RegExp(`<${name}\\b([^>]*)>(?:([\\s\\S]*?)</${name}>)?`, 'gi'))].map((m) => ({ a: attrs(m[1]), text: plain(m[2] ?? ''), raw: m[2] ?? '' })), one = (html, name) => [...html.matchAll(new RegExp(`<${name}\\b([^>]*)>`, 'gi'))].map((m) => attrs(m[1]));
/** The blocks of a page: what is written between one `data-sf-block` and the next. */
const parts = (main) => main.split(/(?=<(?:section|div)\b[^>]*\bdata-sf-block=)/i).slice(1).map((html) => ({ kind: html.match(/data-sf-block="([^"]*)"/)[1], html }));
const flat = (s) => String(s).replace(/\s+/g, ' ').trim(), seen = (html, s) => flat(plain(html)).includes(flat(s)) || one(html, 'img').some((i) => flat(i.alt) === flat(s)) || [...html.matchAll(/aria-label="([^"]*)"/g)].some((m) => flat(plain(m[1])).includes(flat(s)));
const CARD = { id: 5, path: '/product/a/', name: 'A lamp', image: 'https://ibtekr.club/wp-content/uploads/2026/01/a.webp', set: '1050x1200 190x217 400x457 700x800', price: 2650, choose: false, custom: false, stock: true };
const cards = (...list) => [{ kind: 'products', title: 'Some', lists: [{ to: '/shop/', items: list.map((c, i) => ({ ...CARD, id: i + 1, ...c })) }] }], cardIn = (main, id) => main.split(/(?=<[a-z]+\b[^>]*\bdata-sf-card=)/i).find((x) => x.includes(`data-sf-card="${id}"`)) ?? '';

test('every block, in its order, with its own words, its links and its pictures', async () => {
  for (const lang of ['en', 'ar']) {
    const { status, main } = await ask(lang, HOMES[lang]), got = parts(main); assert.equal(status, 200); assert.deepEqual(got.map((x) => x.kind), HOMES[lang].map((b) => b.kind), lang);
    for (const [i, b] of HOMES[lang].entries()) {
      const { html } = got[i], links = tags(html, 'a').map((a) => a.a.href), said = [], to = [], pics = [];
      const walk = (v, k) => { if (Array.isArray(v)) v.forEach((x) => walk(x, k)); else if (v && typeof v === 'object') { if (v.src) pics.push(v.src); for (const [key, x] of Object.entries(v)) walk(x, key); } else if (['title', 'kicker', 'label', 'words', 'button', 'heading', 'quote', 'name', 'role', 'text'].includes(k) && v) said.push(v); else if (['to', 'path'].includes(k) && typeof v === 'string') to.push(v); };
      walk(b.kind === 'products' ? { ...b, lists: b.lists.map((l) => ({ label: l.label, to: b.lists.length > 1 ? l.to : b.to, items: l.items.map((c) => ({ name: c.name, path: c.path })) })) } : b, '');
      for (const s of said) assert.ok(seen(html, s), `${lang} ${b.kind}: ${s}`); for (const t of new Set(to)) assert.ok(links.includes(t), `${lang} ${b.kind}: a link to ${t}`);
      for (const p of pics) assert.ok(html.includes(encodeURI(decodeURI(p)).replace(/\.\w+$/, '')) || html.includes(p.replace(/\.\w+$/, '')), `${lang} ${b.kind}: ${p}`);
    }
    for (const a of tags(main, 'a')) assert.ok(/^https:\/\/www\.instagram\.com\//.test(a.a.href) || opens.has(a.a.href.split(/[?#]/)[0]), `${lang}: ${a.a.href} opens nothing`);
  }
});

test('the headings: the page\'s own name once, a title for a block, a name for a product or an article under it', async () => {
  for (const lang of ['en', 'ar']) {
    const { main } = await ask(lang, HOMES[lang]), h = [...main.matchAll(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi)].map((m) => [Number(m[1]), flat(plain(m[2]))]); assert.deepEqual(h.filter(([l]) => l === 1), [[1, 'Ibtekr, the handmade shop']]); assert.equal(h[0][0], 1, 'the first of them');
    for (const [i, [level]] of h.entries()) assert.ok(i === 0 || level <= h[i - 1][0] + 1, `a level is skipped before «${h[i][1]}»`); const two = h.filter(([l]) => l === 2).map(([, t]) => t);
    assert.deepEqual(two.filter((t) => HOMES[lang].some((b) => flat(b.title ?? '') === t)), HOMES[lang].filter((b) => b.title).map((b) => flat(b.title)), lang); for (const b of HOMES[lang].filter((x) => x.lists)) for (const c of b.lists[0].items) assert.ok(h.some(([l, t]) => l === 3 && t === flat(c.name)), c.name);
  }
});

test('a picture is asked for at the size it is shown: its room is kept, the smaller files are offered, the first one is not made to wait', async () => {
  for (const lang of ['en', 'ar']) {
    const { main } = await ask(lang, HOMES[lang]), all = one(main, 'img'), src = one(main, 'source'), first = all[0], hero = HOMES[lang][0].slides[0]; assert.ok(all.length > 60);
    for (const i of all) { assert.ok(Number(i.width) > 0 && Number(i.height) > 0, `no room kept for ${i.src}`); assert.ok('alt' in i, `no alt: ${i.src}`); assert.match(i.src, /^(https:\/\/ibtekr\.club\/wp-content\/uploads\/|\/_sf\/)/); }
    assert.equal(first.fetchpriority, 'high'); assert.notEqual(first.loading, 'lazy'); assert.equal(first.alt, hero.label); assert.deepEqual(all.slice(1).filter((i) => i.loading !== 'lazy' || i.fetchpriority === 'high').map((i) => i.src), [], 'the others wait their turn');
    const phone = src.find((s) => (s.srcset ?? '').includes(hero.phone.src)); assert.match(phone?.media ?? '', /max-width:\s*1023(\.\d+)?px|width\s*<\s*1024px/, 'the phone has a picture of its own'); assert.ok(first.srcset.includes(hero.wide.src));
    const sizes = new Map(); const walk = (v) => { if (v && typeof v === 'object') { if (v.set) sizes.set(encodeURI(decodeURI(v.src ?? v.image)), v.set.split(' ')); Object.values(v).forEach(walk); } }; walk(HOMES[lang]); let asked = 0;
    for (const s of [...all, ...src]) for (const [url, w] of (s.srcset ?? '').split(/,\s+/).filter(Boolean).map((x) => x.trim().split(/\s+/))) { const m = url.match(/^(.*?)(?:-(\d+x\d+))?(\.\w+)$/), own = sizes.get(encodeURI(decodeURI(url))), of = sizes.get(encodeURI(decodeURI(m[1] + m[3]))); asked += 1; assert.ok(own || of?.includes(m[2]), `${url}: no such file`); assert.equal(Number((own ? own[0] : m[2]).split('x')[0]), parseInt(w, 10), url); assert.match(s.sizes ?? '', /px|vw/, 'a list of widths says nothing without the room'); }
    assert.ok(asked > 200, `${asked} sizes offered`); assert.deepEqual(all.filter((i) => { const own = sizes.get(encodeURI(decodeURI(i.src))); return own && own.length > 2 && Number(own[0].split('x')[0]) > 1000; }).map((i) => i.src), [], 'the original, a megabyte sometimes, is never the plain `src`');
  }
});

test('a product\'s card: every shape it comes in, in both languages', async () => {
  const list = [{}, { was: 3690, off: 28 }, { price: 1350, to: 1880, choose: true }, { custom: true }, { stock: false }, { price: null }, { image: null, set: null }, { price: 1234567.5 }, { set: undefined }];
  for (const lang of ['en', 'ar']) {
    const { main } = await ask(lang, cards(...list)), ar = lang === 'ar', c = (n) => cardIn(main, n), words = (n) => flat(plain(c(n))), add = (n) => tags(c(n), 'button').find((b) => b.a['data-sf-add'] === String(n)), wish = (n) => tags(c(n), 'button').find((b) => b.a['data-sf-wish'] === String(n));
    for (let n = 1; n <= list.length; n += 1) { assert.ok(tags(c(n), 'a').some((a) => a.a.href === '/product/a/' && a.text === 'A lamp'), `${n}: its name leads to it`); assert.equal(wish(n)?.a['aria-pressed'], 'false'); assert.match(wish(n).a['aria-label'], /A lamp/, 'whose heart it is'); }
    assert.match(words(1), /2,650 EGP/); assert.match(add(1).a['aria-label'] ?? add(1).text, ar ? /أضف إلى السلة/ : /Add to cart/i); assert.doesNotMatch(c(1), /<del\b/); assert.match(plain(c(2).match(/<del\b[\s\S]*?<\/del>/)[0]), /3,690 EGP/); assert.match(words(2), /-28%/);
    assert.match(words(3), ar ? /من 1,350 EGP/ : /From 1,350 EGP/i); for (const n of [3, 4, 5]) { assert.equal(add(n), undefined, `${n}: it cannot go to the cart from here`); assert.ok(tags(c(n), 'a').filter((a) => a.a.href === '/product/a/').length >= 2, `${n}: its button leads to it`); }
    assert.match(words(3), ar ? /حدد الاختيارات/ : /Select options/i); assert.match(words(4), ar ? /خصّصها/ : /Customize/i); assert.match(words(5), ar ? /خلص/ : /Out of stock/i); assert.doesNotMatch(words(6), /EGP|null|NaN|undefined/); assert.equal(add(6), undefined, 'no price, no cart'); assert.equal(one(c(7), 'img').length, 0); assert.match(words(8), /1,234,567\.5 EGP/); assert.equal(one(c(9), 'img')[0].src, CARD.image);
  }
});

test('words are words and an address is an address, whatever was typed in the dashboard', async () => {
  const evil = '"><script>alert(1)</script><img src=x onerror=alert(2)>\'&', bad = { to: 'javascript:alert(1)', path: 'javascript:alert(1)', src: 'javascript:alert(1)', image: '"onerror=alert(1) x="' }, poison = (v, k) => (Array.isArray(v) ? v.map((x) => poison(x, k)) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([key, x]) => [key, poison(x, key)])) : typeof v !== 'string' || ['kind', 'on'].includes(k) ? v : bad[k] ?? evil);
  const { status, main } = await ask('en', poison(HOMES.en)); assert.equal(status, 200); assert.doesNotMatch(main, /<script|onerror=alert\(\d\)>|<img src=x/i); assert.deepEqual(parts(main).map((x) => x.kind).filter((k) => k !== 'photos').length > 3, true);
  for (const t of [...tags(main, 'a'), ...one(main, 'img').map((a) => ({ a })), ...one(main, 'source').map((a) => ({ a }))]) { assert.doesNotMatch([t.a.href, t.a.src, t.a.srcset].join(' '), /javascript:/i); assert.ok(!Object.keys(t.a).some((k) => k.startsWith('on')), JSON.stringify(t.a).slice(0, 200)); }
});

test('a block that has nothing, or that nobody knows, is not drawn and does not break the page', async () => {
  const nothing = [{ kind: 'banner', slides: [] }, { kind: 'tiles', title: 'No tiles', tiles: [] }, { kind: 'make', cards: [] }, { kind: 'products', title: 'Sold out', lists: [{ label: 'x', to: '/shop/', items: [] }] }, { kind: 'brands', title: 'No brands', logos: [] }, { kind: 'posts', title: 'No posts', items: [] }, { kind: 'photos', title: 'No photos', pics: [] }, { kind: 'constructor' }, { kind: 'a-new-one', title: 'From tomorrow' }, null, {}];
  const { status, main } = await ask('en', [...nothing, HOMES.en[1]]); assert.equal(status, 200); assert.deepEqual(parts(main).map((x) => x.kind), ['tiles']); assert.doesNotMatch(plain(main), /No tiles|Sold out|No brands|No posts|No photos|From tomorrow|undefined|null/);
  const some = await ask('en', [{ kind: 'products', title: 'Best', lists: [{ label: 'Empty one', to: '/shop/', items: [] }, { label: 'Full one', to: '/new-in/', items: [CARD] }] }]); assert.doesNotMatch(plain(some.main), /Empty one/); assert.ok(cardIn(some.main, 5));
  const words = await ask('en', [], { html: '<p>only words</p>' }); assert.match(words.main, /<p>only words<\/p>/, 'a page with no blocks is the page it was'); for (const b of HOMES.en) { const bare = Object.fromEntries(Object.entries(b).filter(([k]) => !['title', 'kicker', 'button', 'to', 'pic', 'face'].includes(k))); assert.equal((await ask('en', [bare])).status, 200, `${b.kind} with no title, no button and no picture`); }
});

test('an article\'s day is a date, in the words of the page\'s language', async () => {
  for (const [lang, month] of [['en', /Apr/], ['ar', /أبريل/]]) { const { main } = await ask(lang, HOMES[lang]), t = tags(main, 'time'), items = HOMES[lang].find((b) => b.kind === 'posts').items; assert.deepEqual(t.map((x) => x.a.datetime), items.map((x) => x.date)); for (const [i, x] of t.entries()) { assert.match(x.text, month); assert.match(x.text, new RegExp(`\\b${Number(items[i].date.slice(8))}\\b`)); } }
});

test('a page speaks one language: nothing of the interface in the other', async () => {
  const en = plain((await ask('en', cards({}, { choose: true, to: 9 }, { custom: true }, { stock: false }, { was: 3000, off: 12 }))).html.replace(/hreflang="ar"[^>]*>[^<]*/g, '')), ar = plain((await ask('ar', cards({}, { choose: true, to: 9 }, { custom: true }, { stock: false }, { was: 3000, off: 12 }))).html);
  assert.doesNotMatch(en.replace(/العربية/g, ''), /[\u0600-\u06ff]/); assert.doesNotMatch(ar, /Add to|Select|Customize|Out of|From|Discount|Show|Next|Back/i);
});

test('light: the whole page under 20 KB on the wire, its styles under 14 and its scripts under 10; no style or script written in it', async () => {
  const br = (b) => brotliCompressSync(b, { params: { [constants.BROTLI_PARAM_QUALITY]: 5 } }).length / 1024, own = (html, re) => [...new Set([...html.matchAll(re)].map((m) => m[1]))].reduce((n, f) => n + br(readFileSync(at('storefront/public' + f))), 0);
  for (const lang of ['en', 'ar']) { const { html } = await ask(lang, HOMES[lang]); assert.ok(br(Buffer.from(html)) < 20, `${br(Buffer.from(html)).toFixed(1)} KB`); assert.ok(own(html, /href="(\/_sf\/[^"]+\.css)"/g) < 14); assert.ok(own(html, /src="(\/_sf\/[^"]+\.js)"/g) < 10); assert.doesNotMatch(html, /\sstyle=|\son\w+=|<style/i); }
});
