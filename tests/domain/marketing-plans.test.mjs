import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

// AM-001 — «الخطط والأفكار» (brief-AM-v3.md / answer-AM-v1.md، 0400): the page's pure part — the kinds and the five statuses,
// what the form sends, the list's filter, the share table, and which status moves are allowed from where («اعتمد» needs
// marketing.publish). The plan's code is the server's (mkt_plan_code — supabase/tests/rls_mkt_plans.sql).
const page = new URL('../../app/js/pages/marketing-plans.js', import.meta.url);
const G = {}; G.globalThis = G; runInNewContext(readFileSync(page, 'utf8'), G); const P = G.IBMktPlans;
const J = (x) => JSON.parse(JSON.stringify(x)); // the page's file runs in its own realm: its arrays are not this one's

test('the kinds and the statuses are the five and the five of the answer', () => {
  assert.deepEqual(J(P.KINDS.map((k) => k[0])), ['campaign', 'blog', 'vlog', 'event', 'print']);
  assert.deepEqual(J(P.STATUS_ORDER), ['idea', 'draft', 'approved', 'done', 'dropped']);
  for (const s of P.STATUS_ORDER) assert.ok(P.STATUS[s] && P.tone(s));
  assert.deepEqual(J(P.GOALS), ['منتج جديد', 'مجموعة جديدة', 'وعي بخدمة', 'عرض / خصم']);
});

test('the form → the server: empty stays null, the sources trimmed to six, a bad kind falls back to a campaign', () => {
  const out = P.inputOf({ name: '  كامبين المكرمية  ', kind: 'nope', idea: '', why: 'ترند', budget: '3000', fromDay: '2026-12-30', toDay: '2027-01-10',
    regions: ['EG-01', ''], sources: Array.from({ length: 8 }, (_, i) => ({ title: 'مصدر ' + i, url: 'https://example.com/' + i })) }, { id: 'x' });
  assert.equal(out.name, 'كامبين المكرمية');
  assert.equal(out.kind, 'campaign');
  assert.equal(out.idea, null);
  assert.equal(out.why, 'ترند');
  assert.equal(out.budget, 3000);
  assert.deepEqual(J(out.regions), ['EG-01']);
  assert.equal(out.sources.length, 6);
  assert.equal(out.id, 'x');
  assert.equal(P.inputOf({}).budget, null);
  assert.equal(P.inputOf({ budget: 'كثير' }).budget, null);
  assert.equal(P.inputOf({ budget: '٣٬٥٠٠' }).budget, 3500, 'Arabic digits are the same number');
  assert.equal(P.inputOf({ status: 'draft' }).status, 'draft');
  assert.equal(P.inputOf({ status: 'approved' }).status, 'idea', 'the form never sends an approval');
  assert.equal('agent' in P.inputOf({}), false, 'a member\'s own write is never signed by an assistant');
});

test('the form\'s check: a name, a kind, the money, the two days, and https sources', () => {
  assert.deepEqual(J(P.validate({ name: 'خطة', kind: 'campaign' })), {});
  assert.ok(P.validate({ name: '', kind: 'campaign' }).name);
  assert.ok(P.validate({ name: 'x'.repeat(121), kind: 'campaign' }).name);
  assert.ok(P.validate({ name: 'خطة', kind: 'other' }).kind);
  assert.ok(P.validate({ name: 'خطة', kind: 'campaign', budget: -1 }).budget);
  assert.ok(P.validate({ name: 'خطة', kind: 'campaign', budget: 1000001 }).budget);
  assert.ok(P.validate({ name: 'خطة', kind: 'campaign', fromDay: '2027-01-10', toDay: '2027-01-01' }).toDay);
  assert.ok(P.validate({ name: 'خطة', kind: 'campaign', budget: 'كثير' }).budget);
  assert.deepEqual(J(P.validate({ name: 'خطة', kind: 'campaign', budget: '٣٠٠٠' })), {});
  assert.ok(P.validate({ name: 'خطة', kind: 'campaign', sources: [{ title: '', url: 'https://example.com' }] }).sources, 'a source needs its title: the server refuses it');
  assert.ok(P.validate({ name: 'خطة', kind: 'campaign', sources: [{ title: 'x', url: 'http://example.com' }] }).sources);
  assert.deepEqual(J(P.validate({ name: 'خطة', kind: 'campaign', sources: [{ title: 'x', url: 'https://example.com' }] })), {});
  assert.ok(P.validate({ name: 'خطة', kind: 'campaign', sources: Array.from({ length: 7 }, () => ({ title: 'x', url: 'https://e.com' })) }).sources);
});

test('the list: a word in the name / the idea / the code, and the status — a dropped plan only under «اتشالت»', () => {
  const rows = [
    { name: 'كامبين المكرمية', idea: 'لوحة على الحيطة', code: 'خطة-291226-1-aaaa', status: 'draft', kind: 'campaign', agentId: 'buyer' },
    { name: 'فكرة معرض تراثنا', idea: '', code: 'خطة-291226-2-bbbb', status: 'idea', kind: 'event', agentId: 'marketer' },
    { name: 'مقال الشتاء', idea: 'ديكور دافي', code: 'خطة-281226-1-cccc', status: 'approved', kind: 'blog', agentId: 'content' },
    { name: 'خطة اتشالت', idea: '', code: 'خطة-281226-2-dddd', status: 'dropped', kind: 'blog', agentId: null },
  ];
  assert.equal(P.filterOf(rows, {}).length, 3);
  assert.deepEqual(J(P.filterOf(rows, { q: 'مكرمية' }).map((x) => x.name)), ['كامبين المكرمية']);
  assert.deepEqual(J(P.filterOf(rows, { q: 'دافي' }).map((x) => x.name)), ['مقال الشتاء']);
  assert.deepEqual(J(P.filterOf(rows, { q: 'bbbb' }).map((x) => x.name)), ['فكرة معرض تراثنا']);
  assert.deepEqual(J(P.filterOf(rows, { status: 'idea' }).map((x) => x.name)), ['فكرة معرض تراثنا']);
  assert.deepEqual(J(P.filterOf(rows, { status: 'dropped' }).map((x) => x.name)), ['خطة اتشالت']);
  assert.equal(P.filterOf(rows, { q: 'اتشالت' }).length, 0);
  assert.equal(P.filterOf(rows, { q: 'مفيش' }).length, 0);
});

test('the share file: the same table — the names of its makers, and an empty one «—»', () => {
  const sh = P.shareOf([{ name: 'كامبين', code: 'خطة-291226-1-aaaa', kind: 'campaign', status: 'draft', goal: 'عرض / خصم', budget: 3000, fromDay: '2026-12-30', toDay: '2027-01-10', audience: 'ستات 25–45', agentId: 'buyer', updatedAt: '2026-12-29T13:00:00Z' },
    { name: 'فكرة', kind: 'event', status: 'idea', updatedAt: '2026-12-29T10:00:00Z' }], (x) => (x.agentId === 'buyer' ? 'الميديا باير الذكي' : ''));
  assert.equal(sh.headers.length, 11);
  assert.equal(sh.rows[0][5], '3,000');
  assert.equal(sh.rows[0][9], 'الميديا باير الذكي');
  assert.equal(sh.rows[1][9], '—');
  assert.equal(sh.rows[1][5], '—');
  assert.equal(sh.rows[1][3], 'فكرة');
  assert.equal(sh.rows[1][2], 'معرض');
  assert.equal(sh.rows[0][6], '2026-12-30');
});

test('the status moves: the member\'s own, and «اعتمد» only with marketing.publish', () => {
  assert.equal(P.statusCan('idea', 'draft', false), true);
  assert.equal(P.statusCan('draft', 'approved', false), false);
  assert.equal(P.statusCan('draft', 'approved', true), true);
  assert.equal(P.statusCan('approved', 'done', true), true);
  assert.equal(P.statusCan('approved', 'draft', true), true);
  assert.equal(P.statusCan('done', 'approved', true), false);
  assert.equal(P.statusCan('done', 'draft', false), true, '«خلصت» pressed by mistake has a way back');
  assert.equal(P.statusCan('dropped', 'draft', false), true);
  assert.equal(P.statusCan('idea', 'done', true), false);
  assert.equal(P.statusCan('idea', 'idea', true), false);
  assert.equal(P.statusCan('idea', 'nope', true), false);
});

test('the pieces in words: only the ones that are planned', () => {
  assert.equal(P.piecesOf({ post: 2, carousel: 0, video: 1, blog: null }), '2 بوست · 1 فيديو');
  assert.equal(P.piecesOf(null), '');
});

test('the labels: the shipped names stand when the settings have no «plan» list', () => {
  assert.equal(P.statusName('idea'), 'فكرة');
  assert.equal(P.statusName('dropped'), 'اتشالت');
  assert.equal(P.kindName('print'), 'مطبوعات');
  assert.equal(P.statusName('whatever'), 'whatever');
});
