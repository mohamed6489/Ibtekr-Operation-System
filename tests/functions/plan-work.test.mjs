import { test } from 'node:test'; import assert from 'node:assert/strict';
import {
  planClean, planCode, planStepLine, planHandoff, planTicket, ticketKindOf, PLAN_RULE,
  PLAN_MAX_STEPS, PLAN_MAX_MOVES, PLAN_MAX_NEEDS, PLAN_TITLE_MAX, PLAN_BRIEF_MAX,
} from '../../supabase/functions/_shared/plan-work.js';

const TEAM = ['buyer', 'designer', 'dev', 'stock', 'cs', 'makers', 'accountant', 'hr', 'content', 'manager'];
const step = (o) => ({ title: 'خطوة', brief: 'المطلوب بالظبط', agent: 'designer', ...o });

test('a plan comes back ordered, numbered from 1, with the goal and the moves', () => {
  const { plan, dropped } = planClean({
    goal: 'نبيع ٢٠٠ قطعة من مجموعة الشتاء في ٣ أسابيع',
    moves: [{ what: 'more', line: 'نزوّد الإنفاق على المجموعة الجديدة' }, { what: 'cut', line: 'نوقف إعلانات السجاد' }, { what: 'order', line: 'نبدأ بالتصوير' }, { what: 'keep', line: 'الرابع' }],
    steps: [step({ n: 1 }), step({ n: 2, agent: 'buyer' })],
    needs: ['ميزانية الإعلان', 'مين الموديل'],
  }, TEAM);
  assert.equal(dropped, 0);
  assert.equal(plan.steps.length, 2);
  assert.deepEqual(plan.steps.map((s) => s.n), [1, 2]);
  assert.equal(plan.moves.length, PLAN_MAX_MOVES); // the fourth move is cut, not kept
  assert.equal(plan.needs.length, 2);
  assert.equal(plan.goal.startsWith('نبيع'), true);
});

test('a step whose owner is not one of the member\'s assistants is dropped, never re-homed', () => {
  const { plan, dropped } = planClean({ goal: 'g', steps: [step({ agent: 'seo' }), step({ agent: 'designer' })] }, TEAM);
  assert.equal(dropped, 1);
  assert.equal(plan.steps.length, 1);
  assert.equal(plan.steps[0].agent, 'designer');
});

test('the same when the owner is missing or not a slug at all', () => {
  const { plan, dropped } = planClean({ steps: [step({ agent: '' }), step({ agent: 'المدير' }), step({ agent: 'manager' })] }, TEAM);
  assert.equal(dropped, 2);
  assert.equal(plan.steps[0].agent, 'manager');
});

test('a step with no title or no brief is dropped — a step is not a heading', () => {
  const { plan, dropped } = planClean({ steps: [step({ title: '' }), step({ brief: '   ' }), step({})] }, TEAM);
  assert.equal(dropped, 2);
  assert.equal(plan.steps.length, 1);
});

test('after only points backwards; a forward or self reference is dropped, the step stays', () => {
  const { plan } = planClean({ steps: [step({ after: 1 }), step({ after: 2 }), step({ after: 1 }), step({ after: 9 })] }, TEAM);
  assert.deepEqual(plan.steps.map((s) => s.after), [0, 0, 1, 0]); // 2 waits on itself, 4 on a step not placed yet
});

test('at most 12 steps', () => {
  const many = Array.from({ length: 20 }, (_, i) => step({ title: 'خطوة ' + (i + 1) }));
  const { plan } = planClean({ steps: many }, TEAM);
  assert.equal(plan.steps.length, PLAN_MAX_STEPS);
});

test('lengths are cut, the priority falls back to normal, a bad date is dropped', () => {
  const { plan } = planClean({ steps: [step({ title: 'x'.repeat(200), brief: 'y'.repeat(2000), priority: 'asap', due: '2026-13-01' })] }, TEAM);
  const s = plan.steps[0];
  assert.equal(s.title.length, PLAN_TITLE_MAX);
  assert.equal(s.brief.length, PLAN_BRIEF_MAX);
  assert.equal(s.priority, 'normal');
  assert.equal(s.due, '');
});

test('a real due date and priority stay', () => {
  const { plan } = planClean({ steps: [step({ due: '2026-12-29', priority: 'urgent', done: 'الفيديوهات مرفوعة' })] }, TEAM);
  assert.equal(plan.steps[0].due, '2026-12-29');
  assert.equal(plan.steps[0].priority, 'urgent');
  assert.equal(plan.steps[0].done, 'الفيديوهات مرفوعة');
});

test('no usable step = no plan (the model then answers in words)', () => {
  assert.equal(planClean({ goal: 'x', steps: [] }, TEAM), null);
  assert.equal(planClean({ goal: 'x' }, TEAM), null);
  assert.equal(planClean(null, TEAM), null);
  assert.equal(planClean({ steps: [step({ agent: 'nobody' })] }, TEAM), null);
});

test('the code is the day and the day\'s count, inside 60 characters', () => {
  assert.equal(planCode('2026-12-27', 2), 'خطة-271226-2');
  assert.equal(planCode('2026-12-27', 0), 'خطة-271226-1');
  assert.equal(planCode('bad', 1), '');
  assert.equal(planCode('2026-12-27', 500).length <= 60, true);
});

test('the ticket kind: the marketing trio keep their old kinds, everyone else is its own id', () => {
  assert.equal(ticketKindOf('designer'), 'design');
  assert.equal(ticketKindOf('buyer'), 'media');
  assert.equal(ticketKindOf('dev'), 'dev');
  assert.equal(ticketKindOf('stock'), 'stock');
  assert.equal(ticketKindOf('content'), 'content');
  assert.equal(ticketKindOf('manager'), 'manager');
});

test('a team step becomes a request carrying the plan\'s code and the due date', () => {
  const { plan } = planClean({ goal: 'g', steps: [step({ agent: 'stock', due: '2026-12-30', done: 'الأوردرات اتشحنت' })] }, TEAM);
  const { kind, request } = planTicket(plan.steps[0], 'خطة-271226-1');
  assert.equal(kind, 'stock');
  assert.equal(request.project, 'خطة-271226-1');
  assert.equal(request.followUp, '2026-12-30');
  assert.equal(request.priority, 'normal');
  assert.equal(request.description.includes('تخلص لما: الأوردرات اتشحنت'), true);
  assert.equal(request.description.includes('الخطة: خطة-271226-1'), true);
  assert.equal(request.title.length <= PLAN_TITLE_MAX, true);
});

test('the handoff carries the goal, the step, the order and what done means — inside 1000 characters', () => {
  const { plan } = planClean({ goal: 'هدف الخطة', steps: [step({}), step({ agent: 'buyer', after: 1, done: 'الحملة شغالة' })] }, TEAM);
  const t = planHandoff(plan.steps[1], { ...plan, code: 'خطة-271226-1' });
  assert.equal(t.includes('هدف الخطة'), true);
  assert.equal(t.includes('خطوة 2'), true);
  assert.equal(t.includes('بعد خطوة 1'), true);
  assert.equal(t.includes('الحملة شغالة'), true);
  assert.equal(t.length <= 1000, true);
});

test('the line the card shows names the step, its owner, the order and the date', () => {
  const { plan } = planClean({ steps: [step({ title: 'تجهيز ٣ فيديوهات', agent: 'designer', due: '2026-12-29' }), step({ after: 1 })] }, TEAM);
  const line = planStepLine(plan.steps[1], { designer: 'الديزاينر الذكي' });
  assert.equal(line.startsWith('2. '), true);
  assert.equal(line.includes('الديزاينر الذكي'), true);
  assert.equal(line.includes('بعد 1'), true);
});

test('the rule names the tool, the owner, the order, the moves and the honesty lines', () => {
  assert.equal(PLAN_RULE.includes('plan'), true);
  assert.equal(PLAN_RULE.includes('ask_agent'), true);
  assert.equal(PLAN_RULE.includes('get_data'), true);
  assert.equal(PLAN_RULE.includes('needs'), true);
  assert.equal(PLAN_RULE.includes('مفيش خطوة من غير مالك'), true);
  assert.equal(PLAN_MAX_NEEDS >= 1, true);
});

// ── the review of 27 Dec: one code per plan (Cairo day + a random tail), and the step's member on the request
test('the plan code carries the server\'s random tail, so two plans of one day never share it', () => {
  assert.equal(planCode('2026-12-27', 1, 'K7Q'), 'خطة-271226-1-k7q');
  assert.notEqual(planCode('2026-12-27', 1, 'aaa'), planCode('2026-12-27', 1, 'bbb'));
  assert.equal(planCode('2026-12-27', 1).length > 0, true, 'no tail: the shape the page falls back to');
  assert.equal(planCode('2026-12-27', 1, 'x<y>').includes('<'), false);
});

test('the request of a step whose member is named carries him, in the field and in the description', () => {
  const { plan } = planClean({ steps: [step({ agent: 'stock', member: 'سارة' })] }, TEAM);
  const { request } = planTicket(plan.steps[0], 'خطة-271226-1-k7q');
  assert.equal(request.member, 'سارة');
  assert.equal(request.description.includes('المسؤول: سارة'), true);
  assert.equal(planTicket(planClean({ steps: [step({ agent: 'stock' })] }, TEAM).plan.steps[0], 'c').request.member, '');
});
