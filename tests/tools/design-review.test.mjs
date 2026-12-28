// P7: «تصميمات العملاء» — the four lists of the review, and the rules the plan fixes for them (PLAN section 5).
//
// A row is in exactly one list, the oldest is first, and «متأخر» starts at 24 hours — the settings' own default — in words as well as in
// colour. «ابدأ المراجعة» walks the waiting designs one after another, and there is no approving several at once.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const src = readFileSync(new URL('../../app/js/pages/design-review.js', import.meta.url), 'utf8');
const win = {};
vm.runInNewContext(src, { window: win, document: { createElement: () => ({}) } });
const R = win.IBDesignReview;
// the module runs in its own realm: its arrays are plain JSON, so they are compared as JSON
const j = (v) => JSON.parse(JSON.stringify(v));
const NOW = '2026-12-28T12:00:00.000Z';
const at = (h) => new Date(Date.parse(NOW) - h * 3600_000).toISOString();

const row = (o) => ({ id: o.id || 'd' + (o.no || 1), no: o.no || 1, status: o.status || 'pending_review', status_at: o.status_at || at(1), ...o });

test('a design is in exactly one of the four lists, and a draft is in none of them', () => {
  const rows = [
    row({ id: 'a', status: 'pending_review' }), row({ id: 'b', status: 'needs_changes' }), row({ id: 'c', status: 'approved' }),
    row({ id: 'd', status: 'printed' }), row({ id: 'e', status: 'draft' }), row({ id: 'f', status: 'in_cart' }),
  ];
  const g = R.groups(rows, NOW);
  const all = [...g.review, ...g.customer, ...g.ready, ...g.printed].map((r) => r.id).sort();
  assert.deepEqual(j(all), ['a', 'b', 'c', 'd'], 'the four that are in a list, and only them');
  assert.equal(new Set(all).size, all.length, 'nothing is in two lists');
  for (const key of ['review', 'customer', 'ready', 'printed']) for (const r of g[key]) assert.equal(r.list, key);
});

test('the oldest is first in every list', () => {
  const rows = [
    row({ id: 'new', no: 3, status_at: at(1) }), row({ id: 'old', no: 1, status_at: at(30) }), row({ id: 'mid', no: 2, status_at: at(5) }),
  ];
  assert.deepEqual(j(R.groups(rows, NOW).review.map((r) => r.id)), ['old', 'mid', 'new']);
});

test('«متأخر» starts at 24 hours, and it is a word and not only a colour', () => {
  const rows = [row({ id: 'late', status_at: at(25) }), row({ id: 'fine', status_at: at(23) })];
  const g = R.groups(rows, NOW);
  assert.deepEqual(j(g.review.map((r) => [r.id, r.late])), [['late', true], ['fine', false]]);
  const html = R.html(g, { lang: 'ar' });
  assert.match(html, /data-design="late" data-late="1"/);
  assert.match(html, /class="late"[^>]*>متأخر</, 'the word is there, not just the class');
  assert.doesNotMatch(html, /data-design="fine" data-late="1"/);
  // and the wait is said in the customer's own units
  assert.match(html, /25 س/, 'twenty-five hours reads «25 س»');
});

test('«ابدأ المراجعة» is the waiting designs, oldest first, one after another', () => {
  const rows = [
    row({ id: 'r2', status: 'pending_review', status_at: at(2) }),
    row({ id: 'r1', status: 'pending_review', status_at: at(9) }),
    row({ id: 'c1', status: 'needs_changes', status_at: at(30) }),
  ];
  assert.deepEqual(j(R.queue(rows, NOW).map((r) => r.id)), ['r1', 'r2'], 'the customer list is not in the review queue');
});

test('the search runs over the four lists at once: order, design, customer, product', () => {
  const rows = [
    row({ id: 'a', no: 1052, status: 'pending_review', order_no: 185231, customer: 'سارة', product: 'المج السحري' }),
    row({ id: 'b', no: 1053, status: 'approved', order_no: 185999, customer: 'منى', product: 'التيشيرت' }),
    row({ id: 'c', no: 1054, status: 'printed', order_no: 186000, customer: 'سارة', product: 'الكوبايات' }),
  ];
  const g = R.groups(rows, NOW);
  assert.deepEqual(j(R.search(g, '185999').ready.map((r) => r.id)), ['b'], 'by order number');
  assert.deepEqual(j(R.search(g, 'D-1052').review.map((r) => r.id)), ['a'], 'by design number');
  assert.deepEqual(j(R.search(g, 'سارة').printed.map((r) => r.id)), ['c'], 'by customer');
  assert.deepEqual(j([...R.search(g, 'سارة').review, ...R.search(g, 'سارة').printed].map((r) => r.id).sort()), ['a', 'c'], 'across the lists');
  assert.deepEqual(j(R.search(g, 'التيشيرت').ready.map((r) => r.id)), ['b'], 'by product');
  assert.deepEqual(j(R.search(g, '').review), [], 'an empty search is not everything');
});

test('each list carries the one action the plan gives it', () => {
  const html = R.html(R.groups([row({ status: 'pending_review' }), row({ id: 'x', status: 'needs_changes' }), row({ id: 'y', status: 'approved' }), row({ id: 'z', status: 'printed' })], NOW), { lang: 'ar' });
  for (const act of ['data-act="review"', 'data-act="resend"', 'data-act="file"', 'data-act="order"']) assert.match(html, new RegExp(act));
  assert.match(html, /مستني المراجعة/);
  assert.match(html, /جاهز للطباعة/);
  // an empty list says so instead of showing a bare table
  const empty = R.html(R.groups([], NOW), { lang: 'ar' });
  assert.match(empty, /مفيش حاجة هنا/);
});

// «ابدأ المراجعة» is a session, not a button that approves: one decision, then the next design, and it says when it is done.
test('«ابدأ المراجعة» walks the waiting designs one at a time, and never approves two at once', () => {
  const rows = [
    row({ id: 'r3', status: 'pending_review', status_at: at(1) }),
    row({ id: 'r1', status: 'pending_review', status_at: at(9) }),
    row({ id: 'r2', status: 'pending_review', status_at: at(4) }),
    row({ id: 'c1', status: 'needs_changes', status_at: at(30) }),
  ];
  const s0 = R.startReview(rows, NOW);
  assert.deepEqual(j(s0), { ids: ['r1', 'r2', 'r3'], at: 0, done: false, decided: [] });
  assert.equal(R.current(s0, rows).id, 'r1', 'the oldest first');
  const s1 = R.decide(s0, 'r1');
  assert.equal(R.current(s1, rows).id, 'r2', 'one decision, and the next design is the one in front');
  const s2 = R.decide(s1, 'r2');
  const s3 = R.decide(s2, 'r3');
  assert.deepEqual(j(s3), { ids: ['r1', 'r2', 'r3'], at: -1, done: true, decided: ['r1', 'r2', 'r3'] }, 'and it ends');
  assert.equal(R.current(s3, rows), null);
  // going back to an older one and deciding it still walks forward, and nothing is looked at twice
  const back = R.decide(s2, 'r1');
  assert.deepEqual(j(back.ids), ['r1', 'r2', 'r3']);
  assert.equal(R.current(back, rows).id, 'r3', 'the first design nobody has decided yet, not one that was already decided');
  assert.equal(back.done, false);
});

test('a session with nothing waiting says it is done instead of opening an empty design', () => {
  const s = R.startReview([row({ status: 'draft' })], NOW);
  assert.deepEqual(j(s), { ids: [], at: -1, done: true, decided: [] });
  assert.equal(R.current(s, []), null);
  assert.deepEqual(j(R.decide(s, 'anything')), { ids: [], at: -1, done: true, decided: [] });
});

// The popup's six actions: which of them a design offers is its status, and what each one must ask first.
test('the six actions are offered by status, in the plan’s order', () => {
  const keys = (d, o) => j(R.actionsFor(d, o).map((a) => a.key));
  assert.deepEqual(keys({ status: 'pending_review', notes: [] }), ['approve', 'askEdit', 'editMyself', 'printAsIs']);
  assert.deepEqual(keys({ status: 'needs_changes', notes: [] }), ['approve', 'editMyself', 'resend', 'printAsIs']);
  assert.deepEqual(keys({ status: 'approved' }), ['backToReview'], 'an approved design can only go back for another look');
  assert.deepEqual(keys({ status: 'printed' }), [], 'a printed design has nothing left to do from here');
  assert.deepEqual(keys({ status: 'draft' }), [], 'a design still with the customer is not in the review at all');
});

test('a note on the design makes «وافق عليه» ask first', () => {
  const withNote = R.actionsFor({ status: 'pending_review', notes: [{ text: 'صورة مش واضحة' }] }, {});
  assert.deepEqual(j(withNote.find((a) => a.key === 'approve').ask), ['file', 'confirm']);
  const clean = R.actionsFor({ status: 'pending_review', notes: [] }, {});
  assert.deepEqual(j(clean.find((a) => a.key === 'approve').ask), ['file'], 'and with no note it does not');
  assert.match(R.actionsHtml({ id: 'd1', status: 'pending_review', notes: [{ text: 'x' }] }, {}), /على التصميم ملاحظة/);
});

test('a channel the settings closed cannot be chosen, and it says why', () => {
  const noMail = R.actionsFor({ status: 'pending_review', notes: [] }, { emailChannel: false, email: 'a@b.c' });
  const edit = noMail.find((a) => a.key === 'editMyself');
  assert.deepEqual(j(edit.channels.map((c) => [c.key, c.on])), [['whatsapp', true], ['email', false], ['both', false]]);
  assert.equal(edit.chosen, 'whatsapp', 'an order with no way to email starts on WhatsApp');
  const noWa = R.actionsFor({ status: 'pending_review', notes: [] }, { whatsapp: false, email: 'a@b.c' });
  assert.equal(noWa.find((a) => a.key === 'editMyself').chosen, 'email');
  const html = R.actionsHtml({ id: 'd1', status: 'pending_review', notes: [] }, { emailChannel: false });
  assert.match(html, /الإيميل مقفول من الإعدادات/);
  assert.match(html, /لازم القناتين مفتوحين/);
});

test('§5’s popup names the order, the customer and the maker, and «—» where the row has none', () => {
  const f = j(R.factsOf({ order_no: 181668, customer: 'سلوى زيتوني', maker: 'Art Craft' }));
  assert.deepEqual(f.map((x) => [x.label, x.value]), [['الأوردر', '#181668'], ['العميل', 'سلوى زيتوني'], ['المبتكر', 'Art Craft']]);
  // a design whose line has no vendor: the maker is not guessed, it is a dash — the popup never invents whose product it is
  const none = j(R.factsOf({ order_no: 180686, customer: 'هدير عميل', maker: '' }));
  assert.deepEqual(none.map((x) => x.value), ['#180686', 'هدير عميل', '—']);
  assert.deepEqual(j(R.factsOf({})).map((x) => x.value), ['—', '—', '—']);
  // and the two makers of one order stay apart: each row carries its own line's vendor
  const two = j([R.factsOf({ order_no: 181668, maker: 'Art Craft' }), R.factsOf({ order_no: 181668, maker: 'Antikiano' })].map((x) => x[2].value));
  assert.deepEqual(two, ['Art Craft', 'Antikiano']);
});
