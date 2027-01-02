// «البائع الذكي» v2 — the second version (seller-words-0326-review.md §1 and §5a): every line the screen promises is measured by what
// `choose()` actually says, on a given day, to a visitor whose memory is what the browser would have. Each test names the review's number.
import test from 'node:test';
import assert from 'node:assert/strict';
import '../../supabase/functions/_shared/seller-say.js';
const S = globalThis.IBSellerSay;

const NOW = Date.parse('2026-12-26T10:00:00Z'), H = 3600e3, D = 24 * H;
const cfg = (x = {}) => S.clean({ on: true, ...x });
const run = (ctx, c, mem, sess = {}, now = NOW) => S.choose({ lang: 'ar', ...ctx }, c, mem, sess, now);
const fresh = () => { const m = S.memOf(null); S.visit(m, NOW); return m; };
const two = () => cfg({ greetings: [{ ar: 'أهلاً بيك' }, { ar: 'نورت ابتكر' }] });

test('§5a — two greetings, a visitor who comes back four times: the first, the second, «زائر راجع», then silence', () => {
  const c = two(); const m = S.memOf(null); const said = [];
  let t = NOW;
  for (let v = 0; v < 4; v++) {
    S.visit(m, t); const sess = {}; const p = S.choose({ lang: 'ar' }, c, m, sess, t);
    said.push(p ? p.line : null); S.said(m, sess, p, t);
    t += 2 * D; // two days between visits: past `first`'s nothing, inside `returning`'s 168 hours on the fourth
  }
  assert.deepEqual(said, ['أهلاً بيك', 'نورت ابتكر', 'نوّرت تاني! مبسوطين إنك رجعت.', null]);
  assert.equal(m.greeted, 2);
});

test('§1-2 — every greeting switched off: nothing said (the code\'s default is only for a row that has no greetings at all)', () => {
  const off = cfg({ greetings: [{ ar: 'أهلاً بيك', on: false }, { ar: 'نورت', on: false }] });
  const m = fresh();
  assert.equal(run({}, off, m), null, 'no greeting is left to say — and the default must not come back');
  assert.equal(off.greetings.length, 0);
  assert.equal(cfg({}).greetings[0].ar, S.WELCOME.ar, 'a row with no greetings key keeps the default');
});

test('§1-3 — a type switched off leaves nothing: no greetings, no occasions, no offers, no states', () => {
  const c = cfg({ sections: { greetings: { on: false }, occasions: { on: false }, offers: { on: false }, states: { on: false } },
    greetings: [{ ar: 'أهلاً' }], occasions: [{ name: 'رمضان', from: '12-26', ar: 'رمضان كريم' }], offers: [{ ar: 'خصم', to: '12-31' }] });
  assert.deepEqual(c.greetings, []); assert.deepEqual(c.occasions, []); assert.deepEqual(c.offers, []);
  assert.ok(Object.values(c.states).every((s) => s.on === false));
  const m = fresh(); m.bday = '12-26'; m.checkout = NOW - H;
  assert.equal(run({ cart: { count: 1, total: 10 } }, c, m), null);
});

test('§1-4 — two offers: the one whose day is today is the one said, whatever the order of the list', () => {
  const c = cfg({ offers: [{ name: 'يناير', ar: 'خصم يناير', from: '2027-01-01', to: '2027-01-10' }, { name: 'ديسمبر', ar: 'خصم ديسمبر', from: '2026-12-20', to: '2026-12-31' }] });
  const p = run({}, c, fresh());
  assert.equal(p.state, 'first'); assert.equal(p.offer, 'خصم ديسمبر');
  const jan = run({}, c, fresh(), {}, Date.parse('2027-01-05T10:00:00Z'));
  assert.equal(jan.offer, 'خصم يناير', 'the second offer is said on its own day — the save day decides nothing');
  const none = run({}, c, fresh(), {}, Date.parse('2027-02-05T10:00:00Z'));
  assert.equal(none.offer, undefined);
});

test('S2 — an offer\'s blanks are filled like any line\'s: the name when it is known, gone with its «يا» when it is not', () => {
  const c = cfg({ offers: [{ ar: 'خصم ١٠٪ ليك يا [الاسم]!', en: '10% off for you, [name]!' }] });
  assert.equal(run({ name: 'منى' }, c, fresh()).offer, 'خصم ١٠٪ ليك يا منى!');
  assert.equal(run({}, c, fresh()).offer, 'خصم ١٠٪ ليك!');
  assert.equal(run({ lang: 'en' }, c, fresh()).offer, '10% off for you!');
  assert.equal(run({ name: 'A$&B' }, c, fresh()).offer, 'خصم ١٠٪ ليك يا A$&B!'); // as he wrote it
});

test('S2 — a state with words of its own and no English yet says its Arabic: the code\'s English goes with the code\'s Arabic only', () => {
  const c = cfg({ states: { cart: { ar: 'سلتك لسه هنا.', en: '' } } });
  assert.deepEqual([c.states.cart.ar, c.states.cart.en], ['سلتك لسه هنا.', '']);
  assert.equal(run({ lang: 'en', cart: { count: 1, total: 100 } }, c, fresh()).line, 'سلتك لسه هنا.');
  assert.equal(cfg({}).states.cart.en, S.STATES.cart.en);
  assert.equal(cfg({ states: { cart: { ar: S.STATES.cart.ar } } }).states.cart.en, S.STATES.cart.en); // the code's own Arabic, saved word for word
});

test('§1-4 — the old single offer (with `until`) still reads as one offer, and its last day says so', () => {
  const c = cfg({ offer: { ar: 'خصم ١٠٪', until: '2026-12-26' } });
  assert.equal(c.offers.length, 1); assert.equal(c.offers[0].to, '2026-12-26');
  assert.equal(run({}, c, fresh()).offer, 'آخر يوم: خصم ١٠٪');
});

test('§1-5 — a switched-off occasion is not said, and the date is `from`/`to` (a lone `day` reads as the first)', () => {
  const c = cfg({ occasions: [{ name: 'رمضان', from: '12-26', ar: 'رمضان كريم', on: false }, { name: 'عيد', day: '12-26', ar: 'كل سنة وانت طيب' }] });
  assert.equal(c.occasions.length, 1); assert.equal(c.occasions[0].from, '12-26');
  const m = fresh(); m.greeted = 1;
  assert.equal(run({}, c, m).line, 'كل سنة وانت طيب');
  const only = cfg({ occasions: [{ name: 'رمضان', from: '12-26', ar: 'رمضان كريم', on: false }] });
  assert.equal(run({}, only, m), null);
});

test('§5a — an older memory with only `welcomed` heard one greeting, not zero', () => {
  assert.equal(S.memOf({ welcomed: NOW - D }).greeted, 1);
  assert.equal(S.memOf({ greeted: 2 }).greeted, 2);
  assert.equal(S.memOf({}).greeted, 0);
  assert.equal(S.memOf({ greeted: 99 }).greeted, S.GREETINGS_MAX, 'never past the list');
  const c = two(); const m = S.memOf({ welcomed: NOW - D, visits: 2 }); S.visit(m, NOW + D);
  assert.equal(run({}, c, m).line, 'نورت ابتكر', 'the second greeting is next, not «زائر راجع»');
});

test('§5a — a stronger state says its line and the greeting waits for the next visit', () => {
  const c = two(); const m = S.memOf(null); S.visit(m, NOW);
  const p = S.choose({ lang: 'ar', cart: { count: 1, total: 500 } }, c, m, {}, NOW);
  assert.equal(p.state, 'cart'); S.said(m, {}, p, NOW);
  assert.equal(m.greeted, 0, 'the greeting was not spent');
  S.visit(m, NOW + 2 * D);
  assert.equal(S.choose({ lang: 'ar' }, c, m, {}, NOW + 2 * D).line, 'أهلاً بيك');
});

test('§1-7 — the amount is filled for the free-shipping line only, and the name is never guessed', () => {
  const c = cfg({ freeShip: 2000, states: { cart: { on: false } } });
  const m = fresh(); m.greeted = 1;
  const p = run({ cart: { count: 1, total: 1500 }, name: 'منى' }, c, m);
  assert.equal(p.state, 'ship'); assert.equal(p.line, 'فاضلك ٥٠٠ جنيه وشحنك يبقى ببلاش.');
  const en = run({ cart: { count: 1, total: 1500 }, lang: 'en' }, c, m);
  assert.equal(en.line, '500 EGP more and your shipping is free.');
});

test('a reply in the old shape (the browser keeps the server\'s answer an hour) is read through clean(), never a TypeError', () => {
  // what the server answered before 0326: one `welcome`, one `offer`, no `greetings` / `offers` — the store's script may be newer
  const old = { on: true, welcome: { ar: 'أهلاً', en: 'Hi' }, offer: null, states: S.clean({ on: true }).states, occasions: [] };
  const m = fresh();
  const p = run({}, old, m);
  assert.ok(p && p.state === 'first' && p.line === 'أهلاً', JSON.stringify(p));
  assert.equal(run({}, { on: true }, fresh()) && run({}, { on: true }, fresh()).state, 'first', 'a bare { on: true } says the default welcome');
});
