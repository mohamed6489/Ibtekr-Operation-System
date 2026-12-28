// The assistants' notifications layer (Safwat 26 Dec): a class decided by a rubric, never by a model — hot only for the five things
// that cannot wait, a digest for the rest, nothing at all for an idea below its limit — and one digest a day that carries what he
// has to decide. Pure: the tick hands the rows in, these functions say what the bell does with them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DIGEST_MAX, HELD, HOT_RUBRIC, digestBody, digestLine, hotReason, levelOf, showAtOf } from '../../supabase/functions/_shared/agent-notify.js';

test('the five that cannot wait: a page down, an index broken on a page that earns orders, money moving wrongly, security, an approval dying', () => {
  assert.deepEqual(HOT_RUBRIC.map(([k]) => k), ['page_down', 'index_broken', 'money_wrong', 'security', 'approval_dying']);
  assert.equal(hotReason({ kind: 'problem' }, { status: 500 }), 'page_down');
  assert.equal(hotReason({ kind: 'problem' }, { status: 0 }), 'page_down', 'no answer at all is down, not "fine"');
  assert.equal(hotReason({ kind: 'problem' }, { status: 404 }), 'page_down');
  assert.equal(hotReason({ kind: 'problem' }, { status: 200 }), '');
  assert.equal(hotReason({ kind: 'problem' }, { published: true, noindex: true, orders: 12 }), 'index_broken');
  assert.equal(hotReason({ kind: 'problem' }, { published: true, noindex: true, orders: 0 }), '', 'a page nobody reaches can wait for the digest');
  assert.equal(hotReason({ kind: 'problem' }, { published: true, canonical_off: true, orders: 3 }), 'index_broken');
  assert.equal(hotReason({ kind: 'problem' }, { over_stop: true, orders: 0 }), 'money_wrong');
  assert.equal(hotReason({ kind: 'problem' }, { over_stop: true, orders: 4 }), '');
  assert.equal(hotReason({ kind: 'problem' }, { security: true }), 'security');
  assert.equal(hotReason({ kind: 'problem' }, { expires_in_hours: 6 }), 'approval_dying');
  assert.equal(hotReason({ kind: 'problem' }, { expires_in_hours: 7 }), '');
  assert.equal(hotReason({ kind: 'problem' }, null), '', 'nothing read = nothing hot');
});

test('a broken check never becomes an emergency: a check that throws is a check that does not hold', () => {
  const boom = { get status() { throw new Error('nope'); } };
  assert.equal(hotReason({ kind: 'problem' }, boom), '');
  assert.deepEqual(levelOf({ kind: 'problem' }, boom), { level: 'digest', why: '' });
});

test('the rubric decides the class; a proposer may lower it, never raise it', () => {
  assert.deepEqual(levelOf({ kind: 'problem' }, {}), { level: 'digest', why: '' });
  assert.deepEqual(levelOf({ kind: 'idea' }, {}), { level: 'fyi', why: '' }, 'an idea below its limit is not a bell row');
  assert.deepEqual(levelOf({ kind: 'alert' }, { status: 503 }), { level: 'hot', why: 'page_down' });
  assert.deepEqual(levelOf({ kind: 'alert', level: 'digest' }, { status: 503 }), { level: 'digest', why: 'page_down', downgraded: true },
    'a model may say "this can wait" about a hot one');
  assert.deepEqual(levelOf({ kind: 'alert', level: 'hot' }, {}), { level: 'digest', why: '' }, 'and may never say "urgent" about a digest one');
  assert.deepEqual(levelOf({ kind: 'alert', level: 'fyi' }, {}), { level: 'fyi', why: '', downgraded: true });
});

test('when the bell may show it: hot now, a digest note held until the digest releases it', () => {
  const now = '2026-12-27T16:00:00Z';
  assert.equal(showAtOf('hot', now), now);
  assert.equal(showAtOf('digest', now), HELD);
  assert.equal(showAtOf('fyi', now), HELD, 'an fyi is never a row of its own — it stays on the assistant\'s page');
  assert.equal(showAtOf('hot'), '', 'no clock given = no claim about "now"');
});

test('one digest: what needs his approval first, what is only for information under it, and nothing at all when there is nothing', () => {
  const notes = [{ agent: 'content', agentName: 'مساعد المحتوى والـSEO', level: 'digest', title: '12 منتج من غير وصف', why: 'ابدأ باللي بيجيب أوردرات' }];
  const props = [{ status: 'pending', agentName: 'مساعد المحتوى والـSEO', title: 'عنوان SEO لمنتج «مفرش كتان»', change: 'من فاضي إلى «مفرش كتان مصري»' }];
  const body = digestBody(notes, props);
  const lines = body.split('\n');
  assert.equal(lines[0], 'محتاج موافقتك (1)');
  assert.equal(lines[1], '1. مساعد المحتوى والـSEO: عنوان SEO لمنتج «مفرش كتان» — من فاضي إلى «مفرش كتان مصري»');
  assert.equal(lines[2], 'وللعلم (1)');
  assert.match(lines[3], /^· مساعد المحتوى والـSEO: 12 منتج من غير وصف/);
  assert.equal(digestBody([], []), '', 'a quiet day writes no digest at all');
  assert.equal(digestBody([{ level: 'hot', title: 'صفحة واقعة' }], []), '', 'a hot note never rides the digest — it already showed');
  assert.equal(digestBody([{ level: 'hot', title: 'x' }], [{ status: 'done', title: 'y' }]), '', 'nothing pending, nothing hot = no digest');
});

test('the digest caps its lines and says how many are behind the cap', () => {
  const props = Array.from({ length: DIGEST_MAX + 3 }, (_, i) => ({ status: 'pending', agentName: 'مساعد المحتوى والـSEO', title: 'اقتراح ' + (i + 1) }));
  const body = digestBody([], props);
  const lines = body.split('\n');
  assert.equal(lines[0], 'محتاج موافقتك (10)');
  assert.equal(lines.length, 1 + DIGEST_MAX + 1);
  assert.equal(lines[lines.length - 1], 'و3 كمان في «محتاج موافقتك»');
  assert.equal(digestBody([], props, { max: 2 }).split('\n').length, 1 + 2 + 1);
});

test('a line is one line: no tag, no break, and a field longer than its room is cut', () => {
  const l = digestLine({ agentName: 'a<b>', title: 'x\ny', change: 'z'.repeat(200) });
  assert.ok(!/[<>\n]/.test(l));
  assert.ok(l.length <= 40 + 80 + 80 + 10);
  assert.equal(digestLine(null), '');
});
