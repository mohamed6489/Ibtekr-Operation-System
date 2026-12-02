import { test } from 'node:test'; import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs'; import vm from 'node:vm';
// «دخلنا يوم جديد» (the owner 2 Dec — docs/superpowers/plans/2026-12-02-day-turn.md): the page keeps the day it opened on in places
// (block 28's TODAY), so when Cairo's day turns under an open page a card offers «اعمل رفريش». Here: its rule on a page with a clock
// of its own — which day a moment is in Cairo (winter and summer), when the card is drawn and when it is put away. The card in a
// real browser (under the top bar, on a phone, the reload itself) is tests/e2e/day-turn.spec.mjs.
const src = readFileSync(new URL('../../app/js/pages/day-turn.js', import.meta.url), 'utf8');
const MIN = 60000;
// screen: the screen's width, the top bar's box ({ left, right, bottom } — none: a page without one), how wide the card comes out,
// and whether the first-paint cover is still in the page when the script loads (cover: true — as index.html has it)
function page(start, screen) {
  let now = Date.parse(start); const timers = []; const onBody = []; const heard = { window: {}, document: {} };
  const sc = Object.assign({ width: 1280, bar: null, card: 600, cover: false }, screen);
  const root = { hidden: false }; let boot = sc.cover ? { isConnected: true } : null; let reloads = 0; const watchers = [];
  const node = (tag) => ({ tag, attrs: {}, kids: [], text: '', isConnected: false, on: {}, style: { setProperty(k, v) { this[k] = v; } }, get offsetWidth() { return sc.card; },
    setAttribute(k, v) { this.attrs[k] = v; }, append(...k) { this.kids.push(...k); }, addEventListener(t, f) { this.on[t] = f; },
    remove() { this.isConnected = false; const i = onBody.indexOf(this); if (i >= 0) onBody.splice(i, 1); },
    set textContent(v) { this.text = v; }, get textContent() { return this.text + this.kids.map((k) => k.textContent).join(' '); },
    find(attr) { if (attr in this.attrs) return this; for (const k of this.kids) { const f = k.find(attr); if (f) return f; } return null; } });
  class Clock extends Date { constructor(...a) { super(...(a.length ? a : [now])); } static now() { return now; } }
  const document = { hidden: false, getElementById: (id) => (id === 'root' ? root : id === 'ib-boot' ? boot : null), createElement: node,
    querySelector: (q) => (q === '.topbar' && sc.bar ? { getBoundingClientRect: () => ({ left: sc.bar.left, right: sc.bar.right, bottom: sc.bar.bottom, width: sc.bar.right - sc.bar.left }) } : null),
    addEventListener(t, f) { heard.document[t] = f; }, body: { appendChild(n) { n.isConnected = true; onBody.push(n); } } };
  const window = { get innerWidth() { return sc.width; }, addEventListener(t, f) { heard.window[t] = f; }, location: { reload() { reloads += 1; } },
    MutationObserver: class { constructor(f) { this.f = f; } observe(el, o) { watchers.push({ on: this, el, o }); } disconnect() { for (let i = watchers.length - 1; i >= 0; i--) if (watchers[i].on === this) watchers.splice(i, 1); } } };
  const tell = (el) => watchers.filter((x) => x.el === el).forEach((x) => x.on.f()); // what changed on a watched thing reaches its watchers
  const ctx = vm.createContext({ window, document, Date: Clock, Intl, setInterval: (f, ms) => { timers.push({ f, ms }); return timers.length; } });
  vm.runInContext(src, ctx);
  return { T: window.IBDayTurn, root, onBody, timers, heard, screen: sc, pass: (ms) => { now += ms; },
    // the cover put on the page / taken off it (loader.js removes it from <body>); watch(): #root's `hidden` changed
    cover: (on) => { if (on) boot = { isConnected: true }; else { if (boot) boot.isConnected = false; boot = null; tell(document.body); } }, bodyChanged: () => tell(document.body),
    watching: (what) => watchers.filter((x) => x.el === (what === 'body' ? document.body : root)).length, reloads: () => reloads, watch: () => tell(root), card: () => onBody[0] || null };
}

test('Cairo\'s day of a moment: midnight there is 22:00Z in winter and 21:00Z in summer', () => {
  const { T } = page('2026-12-15T12:00:00Z');
  assert.equal(T.dayOf(Date.parse('2026-12-15T21:59:59.999Z')), '2026-12-15'); assert.equal(T.dayOf(Date.parse('2026-12-15T22:00:00Z')), '2026-12-16');
  assert.equal(T.dayOf(Date.parse('2027-07-31T20:59:59.999Z')), '2027-07-31'); assert.equal(T.dayOf(Date.parse('2027-07-31T21:00:00Z')), '2027-08-01');
  assert.equal(T.dayOf(Date.parse('2026-12-31T22:00:00Z')), '2027-01-01'); // the year's turn
});

test('the rule: the card is wanted when the day turned, the app is on the screen and «بعدين» has run out', () => {
  const { T } = page('2026-12-15T12:00:00Z'); const after = Date.parse('2026-12-15T22:00:05Z'); const before = Date.parse('2026-12-15T21:59:55Z');
  assert.equal(T.want({ opened: '2026-12-15', now: before, later: 0, onScreen: true }), 'hide');
  assert.equal(T.want({ opened: '2026-12-15', now: after, later: 0, onScreen: true }), 'show');
  assert.equal(T.want({ opened: '2026-12-15', now: after, later: 0, onScreen: false }), 'hide'); // the sign-in screen
  assert.equal(T.want({ opened: '2026-12-15', now: after, later: after + 1, onScreen: true }), 'hide'); // «بعدين»
  assert.equal(T.want({ opened: '2026-12-15', now: after, later: after, onScreen: true }), 'show');
  assert.equal(T.want({ opened: '2026-12-16', now: after, later: 0, onScreen: true }), 'hide'); // a page opened today
});

test('a page open past midnight: nothing before it, the card after it — its words, «اعمل رفريش» and «بعدين»', () => {
  const p = page('2026-12-15T21:58:30Z'); // 23:58:30 in Cairo
  assert.equal(p.T.opened(), '2026-12-15'); assert.deepEqual(p.timers.map((t) => t.ms), [30000]); // one look every 30 s
  p.pass(MIN); p.timers[0].f(); assert.equal(p.T.shown(), false); assert.equal(p.onBody.length, 0);
  p.pass(MIN); p.timers[0].f(); assert.equal(p.T.shown(), true); assert.equal(p.onBody.length, 1);
  const card = p.card(); assert.equal(card.attrs.class, 'ib-day'); assert.equal(card.attrs.role, 'status'); assert.ok('data-day-turn' in card.attrs);
  assert.match(card.textContent, /دخلنا يوم جديد/); assert.match(card.textContent, /اعمل رفريش عشان التواريخ والسجلات تبقى على النهارده/);
  assert.equal(card.find('data-day-refresh').text, 'اعمل رفريش'); assert.equal(card.find('data-day-later').text, 'بعدين');
  p.timers[0].f(); p.heard.window.focus(); p.heard.window.pageshow(); p.heard.document.visibilitychange(); assert.equal(p.onBody.length, 1, 'one card, however often it is looked at');
  card.find('data-day-refresh').on.click(); assert.equal(p.reloads(), 1); // the page itself reloads — on the same address
});

test('«بعدين» puts the card away for 30 minutes, then it is back; a second midnight changes nothing', () => {
  const p = page('2026-12-15T21:59:30Z'); p.pass(MIN); assert.equal(p.T.check(), 'show');
  p.card().find('data-day-later').on.click(); assert.equal(p.T.shown(), false); assert.equal(p.onBody.length, 0);
  p.pass(29 * MIN); assert.equal(p.T.check(), 'hide'); p.pass(MIN); assert.equal(p.T.check(), 'show'); assert.equal(p.onBody.length, 1);
  p.card().find('data-day-later').on.click(); p.pass(24 * 60 * MIN); assert.equal(p.T.check(), 'show'); // a day later: still to refresh
});

test('only over the signed-in app: not on the sign-in screen, not under the first-paint cover — and it follows the app at once', () => {
  const p = page('2026-12-15T21:59:30Z'); p.root.hidden = true; p.pass(MIN);
  assert.equal(p.T.check(), 'hide'); assert.equal(p.onBody.length, 0); // midnight passed on the sign-in screen
  p.root.hidden = false; p.watch(); assert.equal(p.T.shown(), true, 'the member signs in: the app\'s day is yesterday\'s, the card comes with it');
  p.root.hidden = true; p.watch(); assert.equal(p.T.shown(), false, 'signed out: the card goes with the app');
  p.root.hidden = false; p.cover(true); assert.equal(p.T.check(), 'hide'); p.cover(false); assert.equal(p.T.check(), 'show');
});

test('the first-paint cover still in the page when the look comes (a sign-in quicker than its 400 ms): no card under it — the card comes as the cover goes, not a look later', () => {
  const p = page('2026-12-15T21:59:45Z', { cover: true }); assert.equal(p.watching('body'), 1); // 23:59:45 in Cairo, the cover on
  p.pass(30000); p.timers[0].f(); assert.equal(p.T.shown(), false, 'the look found the app still covered');
  p.bodyChanged(); assert.equal(p.T.shown(), false, 'something else was added to the page: the cover is still there');
  p.cover(false); assert.equal(p.T.shown(), true, 'the cover is taken off: the card is there at once'); assert.equal(p.onBody.length, 1);
  assert.equal(p.watching('body'), 0, 'and the page is not watched for it any more'); assert.equal(p.watching('root'), 1);
  // a page that loads without the cover watches nothing of the sort; and the cover going before midnight draws nothing
  assert.equal(page('2026-12-15T12:00:00Z').watching('body'), 0);
  const early = page('2026-12-15T12:00:00Z', { cover: true }); early.cover(false); assert.equal(early.T.shown(), false); assert.equal(early.watching('body'), 0);
});

test('the tab comes back after a night (the lid closed): the first look shows the card; a hidden tab is looked at when it shows', () => {
  const p = page('2026-12-15T15:00:00Z'); p.pass(14 * 60 * MIN); // the next morning
  p.heard.document.visibilitychange(); assert.equal(p.T.shown(), true);
  const q = page('2026-12-15T15:00:00Z'); q.pass(14 * 60 * MIN); q.heard.window.focus(); assert.equal(q.T.shown(), true);
});

test('its place: under the top bar, in the screen\'s middle — moved over only to stay clear of the side menu; without a top bar the stylesheet\'s own', () => {
  const at = (p) => [p.card().style.top, p.card().style.left, p.card().style['--day-w']];
  // a desktop: the side menu takes 208px, the top bar the rest — the screen's middle is inside it
  const wide = page('2026-12-15T21:59:30Z', { width: 1280, bar: { left: 0, right: 1072, bottom: 48 }, card: 670 }); wide.pass(MIN); wide.T.check();
  assert.deepEqual(at(wide), ['56px', '640px', '1072px']);
  // a tablet: the rail takes 92px — the screen's middle (410) would put the card's edge over it
  const tab = page('2026-12-15T21:59:30Z', { width: 820, bar: { left: 0, right: 728, bottom: 56 }, card: 680 }); tab.pass(MIN); tab.T.check();
  assert.deepEqual(at(tab), ['64px', '376px', '728px']); // 728 − 12 − 340
  // a phone: no side menu, the card as wide as the screen less its margins
  const phone = page('2026-12-15T21:59:30Z', { width: 390, bar: { left: 0, right: 390, bottom: 56 }, card: 366 }); phone.pass(MIN); phone.T.check();
  assert.deepEqual(at(phone), ['64px', '195px', '390px']);
  // the screen changes under the card (a window resized, a tablet turned): placed again — and at every look
  tab.screen.width = 1280; tab.screen.bar = { left: 0, right: 1072, bottom: 48 }; tab.heard.window.resize(); assert.deepEqual(at(tab), ['56px', '640px', '1072px']);
  tab.screen.bar = { left: 0, right: 1072, bottom: 56 }; tab.timers[0].f(); assert.equal(at(tab)[0], '64px');
  // a page without a top bar: nothing is set
  const bare = page('2026-12-15T21:59:30Z'); bare.pass(MIN); bare.T.check(); assert.deepEqual(at(bare), [undefined, undefined, undefined]);
  bare.heard.window.resize(); // and a resize with no card on the page is nothing
  const none = page('2026-12-15T12:00:00Z', { bar: { left: 0, right: 1072, bottom: 48 } }); none.heard.window.resize(); assert.equal(none.onBody.length, 0);
});

test('the clock set back to the opened day takes the card away', () => {
  const p = page('2026-12-15T21:59:30Z'); p.pass(MIN); assert.equal(p.T.check(), 'show'); p.pass(-2 * MIN); assert.equal(p.T.check(), 'hide'); assert.equal(p.onBody.length, 0);
});
