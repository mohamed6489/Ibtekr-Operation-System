// AM-002 (answer-AM-v1 §5, brief-AM-v3.md): the campaign plan the media buyer hands the page — cleaned by the server before it is
// drawn, so nothing the model says becomes a budget, a region, a product id or a date the system would not keep. And the answer carries
// no action at all: the plan is paper until the member presses «احفظ الخطة».
import test from 'node:test';
import assert from 'node:assert/strict';
import { PLAN_KINDS, PLAN_SCHEMA, PLAN_RULE, cleanPlan } from '../../supabase/functions/_shared/plan-draft.js';
import { PLAN_AGENTS, agentRequest, cleanAgent } from '../../supabase/functions/_shared/marketing.js';

test('a plan that names nothing is null — no name and no idea is not a plan', () => {
  assert.equal(cleanPlan(null), null);
  assert.equal(cleanPlan({}), null);
  assert.equal(cleanPlan({ budget: 3000 }), null);
  assert.equal(cleanPlan({ idea: '   ' }), null);
});

test('the fields kept: the kind from the five, the money in range, the regions of the site, the products as ids, the days in order', () => {
  const p = cleanPlan({ kind: 'vlog', name: 'كامبين المكرمية', idea: 'لوحة على الحيطة', why: 'ترند', goal: 'منتج جديد', budget: '3000',
    audience: 'ستات 25–45', regions: ['EG-01', 'XX-9', 'EG-01', 'EG-02'], products: [7, '9', 0, -3, 'x'], from_day: '2026-12-30', to_day: '2027-01-10',
    pieces: { post: 2, carousel: 1, video: 0, blog: 1, print: 0 }, sources: [{ title: 'ترند', url: 'https://example.com/t' }, { title: 'بلا لينك', url: 'http://x' }],
    steps: [{ n: 1, title: 'الفكرة', agent: 'buyer' }, { n: 2, title: '', agent: 'designer' }] });
  assert.equal(p.kind, 'vlog');
  assert.equal(p.name, 'كامبين المكرمية');
  assert.equal(p.budget, 3000);
  assert.deepEqual(p.regions, ['EG-01', 'EG-02']);
  assert.deepEqual(p.products, [7, 9]);
  assert.equal(p.from_day, '2026-12-30');
  assert.equal(p.to_day, '2027-01-10');
  assert.deepEqual(p.pieces, { post: 2, carousel: 1, blog: 1 });
  assert.deepEqual(p.sources, [{ title: 'ترند', url: 'https://example.com/t' }]);
  assert.deepEqual(p.steps, [{ n: 1, title: 'الفكرة', agent: 'buyer' }]);
});

test('what the model gets wrong does not pass: a made-up kind, a budget out of range, a bad day, a number that is not a product', () => {
  const p = cleanPlan({ kind: 'nope', idea: 'فكرة', budget: -5, from_day: '30/12/2026', to_day: '2027-01-10', products: ['abc'], regions: 'EG-01' });
  assert.equal(p.kind, 'campaign');
  assert.equal(p.name, 'فكرة');
  assert.equal(p.budget, undefined); assert.equal(cleanPlan({ idea: 'x', budget: 0 }).budget, undefined, 'no number given is «—», never 0');
  assert.deepEqual(cleanPlan({ idea: 'x', regions: ['EG-27', 'EG-28', 'EG-C'] }).regions, ['EG-28'], 'a code the site does not have never refuses the save');
  assert.match(PLAN_RULE, /EG-25 Giza/); assert.match(PLAN_RULE, /"عرض \/ خصم"/);
  assert.equal(p.from_day, null);
  assert.equal(p.to_day, '2027-01-10');
  assert.deepEqual(p.products, []);
  assert.deepEqual(p.regions, []);
  // the last day before the first is pulled to the first, never kept out of order
  assert.equal(cleanPlan({ idea: 'x', from_day: '2027-01-10', to_day: '2027-01-01' }).to_day, '2027-01-10');
  // an over-budget number is dropped, not clamped to the ceiling (Claude 2 Jan — «تتساب فاضية»)
  assert.equal(cleanPlan({ idea: 'x', budget: 2000000 }).budget, undefined);
  // a price, a discount or an expected number the model wrote on its own is not a field of the plan at all
  assert.equal(cleanPlan({ idea: 'x', expected_orders: 40, price: 500 }).expected_orders, undefined);
});

test('the schema asks for the plan only — no action, no spend, no Meta id, and the kinds are the table\'s', () => {
  const s = PLAN_SCHEMA();
  assert.deepEqual(Object.keys(s.properties).sort(), ['audience', 'budget', 'from_day', 'goal', 'idea', 'kind', 'name', 'pieces', 'products', 'regions', 'sources', 'steps', 'to_day', 'why']);
  assert.equal(s.additionalProperties, false);
  assert.equal(JSON.stringify(s).includes('campaign_id'), false);
  assert.deepEqual(PLAN_KINDS, ['campaign', 'blog', 'vlog', 'event', 'print']);
  // the rule says the expected orders are the system's, never the model's, and names the field it fills
  assert.match(PLAN_RULE, /expected orders are NOT yours/);
  assert.match(PLAN_RULE, /Never write\s+an expected number/);
  assert.match(PLAN_RULE, /fill campaignPlan/);
});

test('the plan is for the two assistants that plan, and nobody else (Safwat 29 Dec — «الميديا باير والتسويق الاتنين»)', () => {
  assert.deepEqual(PLAN_AGENTS, ['buyer', 'marketer']);
  const ask = (agent) => agentRequest({ agent, question: 'جهزلي خطة كامبين' }, { model: 'm', effort: 'low', history: [], cfg: {}, data: {} });
  assert.ok(ask('buyer').output_config.format.schema.properties.campaignPlan);
  assert.ok(ask('marketer').output_config.format.schema.properties.campaignPlan);
  assert.equal(ask('designer').output_config.format.schema.properties.campaignPlan, undefined);
  assert.equal(ask('dev').output_config.format.schema.properties.campaignPlan, undefined);
  // a plain answer carries no plan: the field is never required (the schema asks for every field by name)
  assert.equal(ask('buyer').output_config.format.schema.required.includes('campaignPlan'), false);
  assert.equal(ask('marketer').output_config.format.schema.required.includes('campaignPlan'), false);
  // and the answer keeps it for those two only
  const raw = { text: 'خطة', campaignPlan: { kind: 'campaign', name: 'كامبين', idea: 'فكرة' } };
  assert.equal(cleanAgent(raw, 'marketer', []).campaignPlan.name, 'كامبين');
  assert.equal(cleanAgent(raw, 'buyer', []).campaignPlan.kind, 'campaign');
  assert.equal(cleanAgent(raw, 'dev', []).campaignPlan, undefined);
  assert.equal(cleanAgent({ text: 'تمام' }, 'buyer', []).campaignPlan, null);
});
