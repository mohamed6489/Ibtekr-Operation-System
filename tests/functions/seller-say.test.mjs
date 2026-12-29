// «البائع الذكي» task 2 — the seller's rules: the settings with their defaults, the one thing said in a visit in decision 4's order, the
// pauses, the 90-day silence, the name never guessed, the birthday's week, the occasions, the offer's last day; and the two copies match.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import '../../supabase/functions/_shared/seller-say.js';
const S = globalThis.IBSellerSay;

const NOW = Date.parse('2026-12-26T10:00:00Z'), H = 3600e3, D = 24 * H;
const cfg = (x = {}) => S.clean({ on: true, ...x });
const run = (ctx, c, mem, sess = {}) => S.choose({ lang: 'ar', ...ctx }, c, mem, sess, NOW);
const fresh = () => { const m = S.memOf(null); S.visit(m, NOW); return m; };
// the visitor already heard every greeting of the code's default (one): the states after it are what these tests are about
const greeted = (m) => { m.greeted = 1; m.welcomed = NOW - 10 * D; return m; };

test('seller-say: the two copies are the same letter for letter', () => {
  assert.equal(readFileSync('app/js/pages/seller-say.js', 'utf8'), readFileSync('supabase/functions/_shared/seller-say.js', 'utf8'));
});

test('seller-say: off says nothing; the first visit = the welcome once, then nothing more in that visit', () => {
  assert.equal(S.choose({}, S.clean({}), fresh(), {}, NOW), null); // off by default
  const m = fresh(), sess = {};
  const p = run({}, cfg(), m, sess);
  assert.equal(p.state, 'first'); assert.match(p.line, /بضمان ضد عيوب التصنيع/);
  S.said(m, sess, p, NOW);
  assert.equal(run({}, cfg(), m, sess), null); // one thing a visit
  assert.equal(run({}, cfg(), m, {}), null); // welcomed: never again (no other state fits)
});

test('seller-say: the order of decision 4 — after an order beats a cart beats a returning visitor', () => {
  const m = greeted(fresh()); m.visits = 3;
  assert.equal(run({}, cfg(), m).state, 'returning');
  assert.equal(run({ cart: { count: 2, total: 900 } }, cfg(), m).state, 'cart');
  m.order = NOW - D; assert.equal(run({ cart: { count: 2, total: 900 } }, cfg(), m).state, 'order');
  m.order = NOW - 20 * D; assert.equal(run({ cart: { count: 2, total: 900 } }, cfg(), m).state, 'cart'); // the order's days passed
});

test('seller-say: a checkout left — only when no order came after it', () => {
  const m = greeted(fresh()); m.checkout = NOW - H;
  assert.equal(run({}, cfg(), m).state, 'checkout');
  m.order = NOW - 30 * 60e3; assert.equal(run({}, cfg(), m).state, 'order');
});

test('seller-say: the free shipping gap in Arabic digits; the name never guessed', () => {
  const m = greeted(fresh());
  const p = run({ cart: { count: 1, total: 1500 } }, cfg({ freeShip: 2000, states: { cart: { on: false } } }), m);
  assert.equal(p.state, 'ship'); assert.equal(p.line, 'فاضلك ٥٠٠ جنيه وشحنك يبقى ببلاش.');
  m.visits = 2;
  assert.equal(run({}, cfg(), m).line, 'نوّرت تاني! مبسوطين إنك رجعت.');
  assert.equal(run({ name: 'منى' }, cfg(), m).line, 'نوّرت تاني يا منى! مبسوطين إنك رجعت.');
  assert.equal(run({ lang: 'en' }, cfg(), m).line, 'Good to see you again!');
});

test('seller-say: the price dropped, back in stock, back to the same piece on another visit', () => {
  const m = greeted(fresh());
  const was = { p: 3000, s: 'out', v: NOW - 2 * D };
  assert.equal(run({ price: 2500, stock: 'out', was }, cfg(), m).state, 'drop');
  assert.equal(run({ price: 3000, stock: 'in', was }, cfg(), m).state, 'back');
  assert.equal(run({ price: 3000, stock: 'out', was }, cfg(), m).state, 'again');
  assert.equal(run({ price: 3000, stock: 'out', was: { ...was, v: m.visitAt } }, cfg(), m), null); // seen earlier in this same visit
});

test('seller-say: every state waits its pause; the × silences everything for 90 days', () => {
  const m = greeted(fresh()); m.visits = 2;
  m.said.returning = NOW - 10 * H; assert.equal(run({}, cfg(), m), null); // 168 hours
  m.said.returning = NOW - 200 * H; assert.equal(run({}, cfg(), m).state, 'returning');
  S.silence(m, NOW); assert.equal(run({}, cfg(), m), null); assert.equal(S.silenced(m, NOW + 89 * D), true); assert.equal(S.silenced(m, NOW + 91 * D), false);
});

test('seller-say: the birthday\'s week (over the year\'s turn), occasions yearly and dated', () => {
  assert.equal(S.nearBirthday('12-28', '2026-12-26', 3), true);
  assert.equal(S.nearBirthday('01-01', '2026-12-30', 3), true);
  assert.equal(S.nearBirthday('06-01', '2026-12-26', 3), false);
  const occ = [{ name: 'رأس السنة', from: '12-30', to: '01-02', ar: 'سنة سعيدة' }, { name: 'رمضان', from: '2027-02-08', to: '2027-03-09', ar: 'رمضان كريم' }];
  assert.equal(S.occasionOf(S.clean({ occasions: occ }).occasions, '2027-01-01').ar, 'سنة سعيدة');
  assert.equal(S.occasionOf(S.clean({ occasions: occ }).occasions, '2027-02-20').ar, 'رمضان كريم');
  assert.equal(S.occasionOf(S.clean({ occasions: occ }).occasions, '2027-04-01'), null);
  const m = greeted(fresh()); m.bday = '12-27';
  assert.equal(run({}, cfg(), m).state, 'birthday');
});

test('seller-say: the offer goes with the welcome, its last day says so, an ended one is not said', () => {
  const m = fresh();
  assert.equal(run({}, cfg({ offer: { ar: 'خصم ١٠٪', until: '2026-12-26' } }), m).offer, 'آخر يوم: خصم ١٠٪');
  assert.equal(run({}, cfg({ offer: { ar: 'خصم ١٠٪', until: '2026-12-31' } }), m).offer, 'خصم ١٠٪');
  assert.equal(run({}, cfg({ offer: { ar: 'خصم ١٠٪', until: '2026-12-20' } }), m).offer, undefined);
});

test('seller-say: many pieces → «تخيّل» only when its link is set; clean drops the unsafe', () => {
  const m = greeted(fresh());
  assert.equal(run({ views: 6 }, cfg(), m), null);
  assert.equal(run({ views: 6 }, cfg({ imagine: 'https://ibtekr.club/imagine/' }), m).state, 'many');
  const c = S.clean({ on: true, imagine: 'javascript:alert(1)', welcome: { ar: '<b>هاي</b>' }, freeShip: -5, rate: 9 });
  assert.equal(c.imagine, ''); assert.equal(c.greetings[0].ar, 'bهاي/b'); assert.equal(c.freeShip, 0); assert.equal(c.rate, 1.5);
});

test('seller-say: the memory — a visit after half an hour, the pieces kept to 60, the made/ready line', () => {
  const m = S.memOf({ visits: 2, last: NOW - 10 * 60e3 }); assert.equal(S.visit(m, NOW), false); assert.equal(m.visits, 2);
  assert.equal(S.visit(m, NOW + 40 * 60e3), true); assert.equal(m.visits, 3);
  for (let i = 0; i < 70; i++) S.see(m, i, 100, 'in', NOW + i);
  assert.equal(Object.keys(m.seen).length, 60); assert.equal(m.seen['0'], undefined);
  assert.equal(S.modeLine({ ready: true }, 'ar'), 'جاهزة وبتشحن على طول');
  assert.equal(S.modeLine({ ready: false, eta: { ar: 'من 13 لـ 18 يوم عمل' } }, 'ar'), 'بتتصنع مخصوص لك — من 13 لـ 18 يوم عمل');
});

test('seller-say: the paid voice is off until it is turned on, and only a known Arabic voice is kept', () => {
  assert.equal(S.clean({}).azure, false);
  assert.equal(S.clean({}).azureVoice, 'ar-EG-SalmaNeural');
  assert.equal(S.clean({ azure: 'true' }).azure, false, 'a word is not a yes');
  assert.equal(S.clean({ azure: true, azureVoice: 'ar-EG-ShakirNeural' }).azure, true);
  assert.equal(S.clean({ azure: true, azureVoice: 'ar-EG-ShakirNeural' }).azureVoice, 'ar-EG-ShakirNeural');
  assert.equal(S.clean({ azureVoice: 'xx-XX-NopeNeural' }).azureVoice, 'ar-EG-SalmaNeural');
  assert.equal(S.clean({ azureVoice: '<b>ar-EG-SalmaNeural</b>' }).azureVoice, 'ar-EG-SalmaNeural', 'markup never matches a voice');
  assert.equal(S.AZURE_VOICES.length, 8);
  assert.equal(S.AZURE_VOICE_DEFAULT, 'ar-EG-SalmaNeural');
});
