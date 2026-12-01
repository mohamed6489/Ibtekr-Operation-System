// «ده مش اختصاصي» (app/js/pages/agent-scope.js — docs/superpowers/plans/2026-11-28-agent-specialties.md, Safwat 28 Nov: «ممكن تقسم
// الطلبات بحسب اختصاص كل مساعد يعني لو طلبت تصميم من المبرمج … يقولي ده مش اختصصي ويسالني افتح تيكت للديزاينر البشري او روح للديزانر
// الذكي»): every add / edit / delete a chat runs is an element's work and has its assistants; asked of another one, it goes to them.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { loadUmd } from '../helpers/load-umd.mjs';
const w = globalThis;
w.IBNotifCatalog = loadUmd(new URL('../../app/js/pages/notif-catalog.js', import.meta.url));
w.IBAgentReady = loadUmd(new URL('../../app/js/pages/agent-ready.js', import.meta.url));
w.IBRequestAsk = loadUmd(new URL('../../app/js/pages/request-ask.js', import.meta.url));
w.IBSmartActions = loadUmd(new URL('../../app/js/pages/smart-actions.js', import.meta.url));
w.IBChatFlow = loadUmd(new URL('../../app/js/pages/chat-flow.js', import.meta.url));
const S = loadUmd(new URL('../../app/js/pages/agent-scope.js', import.meta.url));
const RQ = w.IBRequestAsk; const SA = w.IBSmartActions; const CF = w.IBChatFlow;
const rq = (verb, element, sub) => ({ kind: 'request', verb, element, sub: sub || '' });

test('his example: a design asked of the developer is the designer\'s — the designer first, then the media buyer and the content', () => {
  assert.equal(S.mine('dev', rq('add', 'design')), false);
  assert.deepEqual(S.ownersOf(rq('add', 'design')), ['designer', 'buyer', 'content']);
  assert.equal(S.mine('designer', rq('add', 'design')), true);
  assert.equal(S.pick(S.ownersOf(rq('add', 'design')), ['dev', 'designer', 'buyer']), 'designer');
  // the designer is not his to open: the next owner he can
  assert.equal(S.pick(S.ownersOf(rq('add', 'design')), ['dev', 'buyer']), 'buyer');
  assert.equal(S.pick(S.ownersOf(rq('add', 'design')), ['dev']), '');
});

test('every element a request can be has its assistants — but the member\'s own HR request, which anyone files', () => {
  for (const [e] of RQ.ELEMENTS) {
    for (const [v] of RQ.VERBS) {
      const subs = v === 'add' && RQ.SUBS && RQ.SUBS[e] ? RQ.SUBS[e].map(([x]) => x) : [''];
      for (const sub of subs) {
        const o = S.ownersOf(rq(v, e, sub));
        if (e === 'hr') { assert.deepEqual(o, [], 'hr is everyone\'s'); continue; }
        assert.ok(o.length >= 1, v + '.' + e + (sub ? '.' + sub : ''));
        for (const a of o) assert.ok(S.GATED.includes(a), a);
      }
    }
  }
  // the most specific key first: a new order from the customer's chat, a maker's money for the makers' service too
  assert.deepEqual(S.ownersOf(rq('add', 'order')), ['cs', 'stock']);
  assert.deepEqual(S.ownersOf(rq('edit', 'order')), ['stock', 'cs']);
  assert.deepEqual(S.ownersOf(rq('add', 'money', 'makerMove')), ['accountant', 'makers']);
  assert.deepEqual(S.ownersOf(rq('add', 'money', 'expense')), ['accountant']);
  assert.deepEqual(S.ownersOf(rq('edit', 'money')), ['accountant']);
  // a report is never gated
  assert.deepEqual(S.ownersOf({ kind: 'report', parts: [] }), []);
});

test('each assistant\'s own five in «إجراءات ذكية» are its work — the menu and the specialties never say two things', () => {
  for (const [agent, list] of Object.entries(SA.DEFAULTS)) {
    for (const it of list) if (it.kind === 'request') assert.ok(S.mine(agent, it), agent + ' ' + SA.keyOf(it));
  }
  // each gated assistant has a team and a work (the developer\'s comes with the settings — #56)
  for (const a of S.GATED) assert.ok(S.TEAM_OF[a], a);
});

test('not gated: «المدير العام», «المعلم الذكي», an assistant the admin added, a team request and one\'s own HR request', () => {
  for (const a of ['manager', 'teacher', 'c_0000000001']) assert.equal(S.mine(a, rq('add', 'design')), true, a);
  assert.equal(S.ofFlow('request'), null); // a team request: anyone's
  assert.equal(S.mine('designer', rq('add', 'hr', 'leave')), true);
});

test('the chat flows and the popups the engine fills are their requests', () => {
  for (const id of Object.keys(CF.FLOWS)) {
    const it = S.ofFlow(id);
    if (id === 'request') { assert.equal(it, null); continue; }
    if (CF.FLOWS[id].read) { assert.equal(it, null, id + ' is a read, not a request (its own gate: the ops assistant\'s — 2026-12-01-price-scan.md)'); continue; }
    assert.ok(it && S.ownersOf(it).length, id);
  }
  assert.deepEqual(S.ownersOf(S.ofFlow('post')), ['designer', 'buyer', 'content']);
  assert.deepEqual(S.ownersOf(S.ofFlow('expense')), ['accountant']);
  assert.deepEqual(S.ownersOf(S.ofFlow('makerMove')), ['accountant', 'makers']);
  assert.deepEqual(S.ownersOf(S.ofForm('vendor_add')), ['makers', 'stock']);
  assert.deepEqual(S.ownersOf(S.ofForm('expense_add')), ['accountant']);
  assert.equal(S.ofForm('ticket_new'), null); assert.equal(S.ofForm('hr_leave'), null);
  // «اعمل بوست» in the developer's chat is the designer's; «ضيف مصروف» in the designer's is the accountant's
  assert.equal(S.mine('dev', S.ofFlow(CF.detect('اعمل بوست').id)), false);
  assert.equal(S.mine('designer', S.ofFlow(CF.detect('ضيف مصروف').id)), false);
  assert.equal(S.mine('accountant', S.ofFlow(CF.detect('ضيف مصروف').id)), true);
});

test('the settings are the developer\'s work (2026-11-29-settings-chat.md) — a platform\'s link, a role, an alert; their human team is the admin\'s', () => {
  for (const e of ['integration', 'role', 'alert']) for (const v of ['add', 'edit', 'delete']) {
    assert.deepEqual(S.ownersOf(rq(v, e)), ['dev'], v + '.' + e);
    assert.equal(S.mine('dev', rq(v, e)), true); assert.equal(S.mine('accountant', rq(v, e)), false); assert.equal(S.mine('manager', rq(v, e)), true);
    assert.equal(S.teamFor(rq(v, e)), 'admin'); // the settings are the admin's — not the developers' team
  }
  assert.equal(S.teamFor(rq('add', 'design')), ''); // the rest: the owner's own team
  assert.equal(S.teamFor({ kind: 'report', parts: [] }), '');
  // the chat's steps for them are his too
  for (const id of ['integrationAdd', 'integration', 'integrationOff', 'roleAdd', 'access', 'roleDelete', 'alertAdd', 'alertEdit', 'alertDelete']) assert.deepEqual(S.ownersOf(S.ofFlow(id)), ['dev'], id);
  assert.equal(S.mine('accountant', S.ofFlow(CF.detect('ضيف تنبيه').id)), false);
  assert.equal(S.mine('dev', S.ofFlow(CF.detect('اربط يوتيوب').id)), true);
});

test('phase 2 (2026-11-29-settings-chat.md decisions 7–10): the lists, the AI\'s settings and the quick actions are the developer\'s work; their human team is the admin\'s', () => {
  for (const e of ['list', 'ai', 'quick']) for (const v of ['add', 'edit', 'delete']) {
    assert.deepEqual(S.ownersOf(rq(v, e)), ['dev'], v + '.' + e); assert.equal(S.mine('accountant', rq(v, e)), false); assert.equal(S.teamFor(rq(v, e)), 'admin');
  }
  for (const id of ['listAdd', 'list', 'listDelete', 'aiAdd', 'ai', 'aiDelete', 'quickAdd', 'quick', 'quickDelete']) assert.deepEqual(S.ownersOf(S.ofFlow(id)), ['dev'], id);
  assert.equal(S.mine('cs', S.ofFlow(CF.detect('ضيف سبب إلغاء').id)), false);
});

test('phase 3 (2026-11-29-settings-chat.md decision 13): «إعداد» is the developer\'s work; its human team is the admin\'s', () => {
  for (const v of ['add', 'edit', 'delete']) { assert.deepEqual(S.ownersOf(rq(v, 'setting')), ['dev'], v); assert.equal(S.mine('accountant', rq(v, 'setting')), false); assert.equal(S.teamFor(rq(v, 'setting')), 'admin'); }
  for (const id of ['settingAdd', 'setting', 'settingDelete']) assert.deepEqual(S.ownersOf(S.ofFlow(id)), ['dev'], id);
  assert.equal(S.mine('hr', S.ofFlow(CF.detect('خلي يوم الصرف 25').id)), false); // the HR assistant offers it to the developer
  assert.equal(S.mine('dev', S.ofFlow(CF.detect('ضيف عطلة شم النسيم').id)), true);
});
