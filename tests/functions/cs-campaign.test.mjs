import { test } from 'node:test'; import assert from 'node:assert/strict';
import { MAX_PER_TICK, SAMPLE_VARS, campaignParams, campaignPreview, perTick, recipientAfter, templateOk } from '../../supabase/functions/_shared/cs-campaign.js';
// campaigns on a number linked through Meta (phase 13 T1): the pure part of cs-whatsapp's campaign_tick. The figures and the automatic stop are
// campaign-safety.js's and the database's since 22 Dec (tests/functions/campaign-safety.test.mjs, supabase/tests/rls_campaign_safety.sql)

const TPL = { name: 'عرض الجمعة', body: 'أهلاً {اسم_العميل} 👋 خصم بكود {كود_الخصم} لحد الخميس.', wa_template: 'ibtekr_offer_v1', wa_vars: ['اسم_العميل', 'كود_الخصم'], active: true };

test('perTick: one a minute at least, three at most, by the campaign\'s pause', () => {
  assert.equal(perTick(20), 3); assert.equal(perTick(30), 2); assert.equal(perTick(45), 1); assert.equal(perTick(120), 1); assert.equal(perTick(0), MAX_PER_TICK);
});

test('campaignParams: wa_vars in order — the first name (or «عميلنا»), the code; an unknown variable is missing', () => {
  assert.deepEqual(campaignParams(TPL, { name: 'نهى عبد الرحمن', code: 'EID20' }), { params: ['نهى', 'EID20'], missing: [] });
  assert.deepEqual(campaignParams(TPL, { name: '', code: 'EID20' }), { params: ['عميلنا', 'EID20'], missing: [] });
  assert.deepEqual(campaignParams(TPL, { name: 'عميل واتساب', code: 'EID20' }).params, ['عميلنا', 'EID20'], '22 Dec: a name the chat made up is not a name');
  assert.deepEqual(campaignParams(TPL, { name: 'نهى' }), { params: ['نهى', ''], missing: ['كود_الخصم'] }, 'no code on the campaign');
  assert.deepEqual(campaignParams({ wa_vars: ['رقم_الأوردر'] }, { name: 'نهى' }), { params: [''], missing: ['رقم_الأوردر'] });
  assert.deepEqual(campaignParams({ wa_vars: [] }, {}), { params: [], missing: [] }); assert.deepEqual(campaignParams(null, {}), { params: [], missing: [] });
  assert.equal(Object.keys(SAMPLE_VARS).length, 2);
});

test('campaignPreview: the template body with the values (the message row\'s text); a bodyless template falls back to its name', () => {
  assert.equal(campaignPreview(TPL, { name: 'نهى عبد الرحمن', code: 'EID20' }), 'أهلاً نهى 👋 خصم بكود EID20 لحد الخميس.');
  assert.equal(campaignPreview(TPL, { name: '', code: 'EID20' }), 'أهلاً عميلنا 👋 خصم بكود EID20 لحد الخميس.');
  assert.equal(campaignPreview({ name: 'x', body: '' }, {}), 'x');
});

test('recipientAfter: forward only; a failure before read', () => {
  assert.equal(recipientAfter('sent', 'delivered'), 'delivered'); assert.equal(recipientAfter('delivered', 'read'), 'read'); assert.equal(recipientAfter('read', 'delivered'), null);
  assert.equal(recipientAfter('replied', 'read'), null, 'a reply already counted stays'); assert.equal(recipientAfter('sent', 'failed'), 'failed'); assert.equal(recipientAfter('read', 'failed'), null);
  assert.equal(recipientAfter('queued', 'bogus'), null);
});

test('templateOk: an active template with a Meta template name', () => {
  assert.equal(templateOk(TPL), true); assert.equal(templateOk({ ...TPL, active: false }), false); assert.equal(templateOk({ ...TPL, wa_template: null }), false); assert.equal(templateOk({ ...TPL, wa_template: 'Bad Name' }), false); assert.equal(templateOk(null), false);
});
