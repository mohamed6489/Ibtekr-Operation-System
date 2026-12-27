/* plan-card: the manager's plan on the screen (Safwat 27 Dec — «المدير العام ينفع يبقى planner. تقوله «عايز كامبين» فيقسمها … والخطوات
   بترتيبها وبمين مسؤول عن كل خطوة»). The chat's `plan` action (ai-assistant.js) hands this card the plan the server already cleaned:
   { plan: { goal, moves, steps: [{ n, title, brief, agent, member, after, priority, due, done }], needs }, dropped }.
   Nothing here sends or writes by itself: each step has one owner and one button, and every button is the member's press —
   «افتح المساعد» opens that assistant's chat with the step in its box (the same path ask_agent runs), «ابعت» makes it a team
   request of the owner's kind carrying the plan's code (tickets.project), so the plan is followed in «طلبات الفريق».
   The text of the handoff and of the request matches plan-work.js (planHandoff / planTicket) — the server's copy is the one
   that was cleaned; this is the same shape written on the page. */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.IBPlanCard = api;
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';
  const w = root || {};
  const U = () => w.IBUI || {};
  const T = () => w.IBTickets || null;
  const PRI = { urgent: 'عاجل', high: 'عالي', normal: 'عادي', low: 'منخفض' };
  const MOVE = { more: 'نزوّد', cut: 'نشيل', order: 'الترتيب', keep: 'نكمّل' };
  const LEGACY_KIND = { designer: 'design', buyer: 'media', dev: 'dev' }; // 0082's kinds for the marketing three
  const ticketKindOf = (agent) => LEGACY_KIND[String(agent || '')] || String(agent || '');
  const clean = (v, n) => String(v == null ? '' : v).replace(/[<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
  const H = (tag, attrs, ...kids) => { const el = document.createElement(tag); Object.entries(attrs || {}).forEach(([k, v]) => { if (v == null || v === false) return; if (k === 'onClick') el.addEventListener('click', v); else if (k === 'class') el.className = v; else el.setAttribute(k, v === true ? '' : String(v)); }); kids.flat().forEach((k) => { if (k != null && k !== false) el.append(k.nodeType ? k : document.createTextNode(String(k))); }); return el; };

  /** The code every request of this plan carries in `project` (plan-work.js planCode, same shape: «خطة-271226-1-k7q»).
      The server makes it once and hands it on the action (`input.code`); this is only the fallback — the Cairo day, never the
      device's, and a random tail so two plans of one day never share a code (a counter restarted with every load did). */
  const cairoDay = () => { try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date()); } catch (e) { return new Date().toISOString().slice(0, 10); } };
  function code() { const d = cairoDay();
    return 'خطة-' + d.slice(8, 10) + d.slice(5, 7) + d.slice(2, 4) + '-1-' + Math.random().toString(36).slice(2, 5); }
  /** The code → what was already sent: re-opening the card of the same plan shows the sent steps and sends nothing again. */
  const SENT = Object.create(null);
  /** The step handed to its assistant — the same lines plan-work.js planHandoff builds. */
  function handoff(step, plan, myCode) {
    return clean([plan.goal ? 'الخطة: ' + plan.goal : '', 'خطوة ' + step.n + ' من الخطة' + (myCode ? ' (' + myCode + ')' : '') + ': ' + step.title,
      step.brief, step.after ? 'بعد خطوة ' + step.after + '.' : '', step.due ? 'الميعاد: ' + step.due + '.' : '', step.done ? 'تخلص لما: ' + step.done + '.' : ''].filter(Boolean).join('\n'), 1000);
  }
  /** The step as a team request — what IBTickets.createRequest(kind, f) takes (plan-work.js planTicket). */
  function request(step, myCode) {
    return { title: clean(step.title, 80), priority: PRI[step.priority] ? step.priority : 'normal', followUp: step.due || null, project: myCode, member: clean(step.member, 80),
      description: clean([step.brief, step.member ? 'المسؤول: ' + clean(step.member, 80) : '', step.after ? 'بعد خطوة ' + step.after + '.' : '', step.done ? 'تخلص لما: ' + step.done : '', myCode ? 'الخطة: ' + myCode : ''].filter(Boolean).join('\n'), 5000) };
  }

  /** { plan, dropped } → the card. Returns false when there is no usable plan. */
  function open(input) {
    const plan = input && input.plan; if (!plan || !Array.isArray(plan.steps) || !plan.steps.length) return false;
    const myCode = clean(input.code || plan.code || '', 60) || code(); const done = SENT[myCode] || (SENT[myCode] = {}); let m = null; const tickets = T();
    const NM = {}; ((w.IBMarketing && w.IBMarketing.agentsNow && w.IBMarketing.agentsNow()) || []).forEach((a) => { NM[a.id] = a.name; });
    if (tickets && tickets.setRequestKinds) tickets.setRequestKinds(plan.steps.map((s) => s.agent));
    const send = async (s) => {
      done[s.n] = { running: true }; draw();
      if (!tickets || !tickets.createRequest) { done[s.n] = { ok: false, message: 'طلبات الفريق مش متاحة.' }; draw(); return; }
      const r = await tickets.createRequest(ticketKindOf(s.agent), request(s, myCode));
      done[s.n] = r && r.ok ? { ok: true, message: 'اتبعت' + (r.id ? ' — ' + r.id : '') } : { ok: false, message: (r && r.message) || 'ماتبعتش' };
      draw();
    };
    const hand = (s) => {
      const api = w.IBPages && w.IBPages.all && w.IBPages.all().marketing && w.IBPages.all().marketing.api;
      if (!api || !api.askAgent || !api.askAgent(s.agent, handoff(s, plan, myCode), { pop: true, from: 'المدير العام' })) { done[s.n] = { ok: false, message: 'المساعد مش متاح ليك' }; draw(); return; }
      if (m && m.close) m.close();
    };
    const btn = (o, fallback) => (U().Button ? U().Button(o) : H('button', { 'data-plan-send': o.attrs && o.attrs['data-plan-send'], onClick: o.onClick }, o.label || fallback));
    const row = (s) => { const d = done[s.n];
      return H('div', { class: 'mk-plan-step' + (d && d.ok ? ' done' : ''), 'data-plan-step': String(s.n) },
        H('div', { class: 'mk-txt' }, H('b', null, s.n + '. ' + s.title),
          H('small', null, (NM[s.agent] || s.agent) + (s.member ? ' · ' + s.member : '') + (s.after ? ' · بعد ' + s.after : '') + (s.due ? ' · ' + s.due : '') + (s.priority !== 'normal' ? ' · ' + (PRI[s.priority] || s.priority) : '')),
          H('small', { class: 'help' }, s.brief),
          s.done ? H('small', { class: 'help' }, 'تخلص لما: ' + s.done) : null,
          d && !d.running ? H('small', { class: d.ok ? 'help' : 'err-msg', 'data-plan-result': d.ok ? 'ok' : 'fail' }, d.message) : null),
        d && d.ok ? H('span', { class: 'tg tg-success' }, 'اتبعت')
          : btn({ size: 'sm', type: 'primary', label: d && d.running ? 'بيتبعت…' : (s.after ? 'ابعت (بعد ' + s.after + ')' : 'ابعت'), disabled: !!(d && d.running), attrs: { 'data-plan-send': String(s.n) }, onClick: () => send(s) }, 'ابعت'),
        btn({ size: 'sm', label: 'افتح المساعد', attrs: { 'data-plan-hand': String(s.n) }, onClick: () => hand(s) }, 'افتح المساعد')); };
    const body = () => [
      plan.goal ? H('p', { 'data-plan-goal': '' }, H('b', null, 'الهدف: '), plan.goal) : null,
      (plan.moves || []).length ? H('ul', { class: 't-small', 'data-plan-moves': '' }, (plan.moves || []).map((x) => H('li', null, (MOVE[x.what] || x.what) + ': ' + x.line))) : null,
      (plan.needs || []).length ? H('div', { class: 't-small', 'data-plan-needs': '' }, H('b', null, 'محتاج منك: '), (plan.needs || []).join(' · ')) : null,
      input.dropped ? H('p', { class: 't-small help' }, 'شيلت ' + input.dropped + ' خطوة لأن صاحبها مش مساعد متاح ليك.') : null,
      H('p', { class: 't-small help', style: 'margin:0' }, 'كل خطوة لصاحبها: «افتح المساعد» بيفتح شات المساعد بالخطوة، و«ابعت» بيعملها طلب لفريقه. مفيش حاجة بتتبعت لوحدها.'),
      H('div', { class: 'mk-list' }, plan.steps.map(row)),
      H('p', { class: 't-small help', 'data-plan-code': myCode }, 'كود الخطة: ' + myCode + ' — بيتكتب على كل طلب، فتقدر تتابعها من «طلبات الفريق».'),
    ];
    const draw = () => { if (m && m.setBody) m.setBody(...body()); };
    if (U().Modal) m = U().Modal({ title: 'الخطة (' + plan.steps.length + ' خطوات)', body: body(), footer: [U().Button ? U().Button({ label: 'اقفل', onClick: () => m.close() }) : null] });
    return true;
  }
  return Object.freeze({ open, handoff, request, ticketKindOf });
});
