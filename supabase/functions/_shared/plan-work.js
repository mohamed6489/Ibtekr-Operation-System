// plan-work: the manager's plan as a thing the page can act on (Safwat 27 Dec — «عايز كامبين»: the manager splits it,
// the designer does this, the media buyer that, marketing the other, in order, with an owner on each). Pure: no I/O, no
// model call, nothing written. The tool `plan` hands the page this shape; every step ends in a handle the member presses.
//
// A step's owner is one assistant of the registry (ai_agents, 0120) — never a free name. The ticket kind of a step is the
// assistant's own id, except the three marketing desks whose kinds are the older design / dev / media (0082). The plan's
// code rides every ticket's `project` (0082, ticket_request_create), so the plan is followed through the requests themselves.
//
// Verified against main 180e2ca: ai_agents (0120, 0131, 0150), ticket_kind_role / ticket_request_create (0082, 0120),
// ai_agent_kb (0150), _shared/ai-assistant.js (CLIENT_TOOL_DEFS, cleanAction, dataQuery, ticketsData),
// _shared/ai-agents.js (BASES.manager, COMMON), app/js/adapter/tickets.js (createRequest, REQ_KINDS).

export const PLAN_MAX_STEPS = 12;
export const PLAN_MAX_MOVES = 3;
export const PLAN_MAX_NEEDS = 5;
export const PLAN_GOAL_MAX = 200;
export const PLAN_TITLE_MAX = 80;
export const PLAN_BRIEF_MAX = 600;
export const PLAN_DONE_MAX = 120;
export const PLAN_MEMBER_MAX = 80;
export const PLAN_CODE_MAX = 60;
export const PLAN_PRIORITIES = ['urgent', 'high', 'normal', 'low'];
export const PLAN_MOVES = ['cut', 'more', 'order', 'keep']; // what management says: cut this, spend more on that, do it in this order
// the three marketing desks keep the request kinds the marketing page already writes (0082); every other assistant is its own kind
export const LEGACY_KIND = { designer: 'design', buyer: 'media', dev: 'dev' };

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const clip = (v, n) => String(v == null ? '' : v).replace(/[<>\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const dateOk = (v) => typeof v === 'string' && DATE.test(v) && !Number.isNaN(Date.parse(v + 'T00:00:00Z'));

/** The ticket kind a step's owner writes: the marketing trio's old kind, else the assistant's own id. */
export const ticketKindOf = (agent) => LEGACY_KIND[String(agent || '')] || String(agent || '');

/** The plan's code — what every request of the plan carries in `project`: «خطة-271226-2-k7q» (the Cairo day, a count and the
 *  server's one random tail, so two plans of the same day never share a code). Made once, on the server, kept on the action. */
export function planCode(day, n, rand) {
  const d = String(day || '').slice(0, 10);
  if (!dateOk(d)) return '';
  const seq = Number.isInteger(Number(n)) && Number(n) > 0 ? Math.min(Number(n), 99) : 1;
  const tail = String(rand == null ? '' : rand).toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 4);
  return clip('خطة-' + d.slice(8, 10) + d.slice(5, 7) + d.slice(2, 4) + '-' + seq + (tail ? '-' + tail : ''), PLAN_CODE_MAX);
}

/**
 * The model's `plan` input → { plan, dropped } | null. `agentIds` = the assistants this member sees (the same list the
 * ask_agent enum carries): a step whose owner is not among them is dropped, never silently re-homed.
 * plan: { goal, moves: [{ what, line }], steps: [{ n, title, brief, agent, member, after, priority, due, done }], needs }
 */
export function planClean(input, agentIds) {
  if (!isObj(input)) return null;
  const seen = new Set((Array.isArray(agentIds) ? agentIds : []).map((a) => String(a)));
  const goal = clip(input.goal, PLAN_GOAL_MAX);
  const moves = (Array.isArray(input.moves) ? input.moves : []).filter(isObj).map((m) => ({ what: PLAN_MOVES.includes(m.what) ? m.what : 'keep', line: clip(m.line, PLAN_GOAL_MAX) }))
    .filter((m) => m.line).slice(0, PLAN_MAX_MOVES);
  const needs = (Array.isArray(input.needs) ? input.needs : []).map((x) => clip(x, 120)).filter(Boolean).slice(0, PLAN_MAX_NEEDS);
  const raw = (Array.isArray(input.steps) ? input.steps : []).filter(isObj).slice(0, PLAN_MAX_STEPS * 2);
  const steps = []; let dropped = 0;
  for (const s of raw) {
    if (steps.length >= PLAN_MAX_STEPS) break;
    const agent = clip(s.agent, 31); const title = clip(s.title, PLAN_TITLE_MAX); const brief = clip(s.brief, PLAN_BRIEF_MAX);
    if (!title || !brief || !seen.has(agent)) { dropped++; continue; }
    const after = Number.isInteger(Number(s.after)) ? Number(s.after) : 0;
    steps.push({
      n: steps.length + 1, title, brief, agent,
      member: clip(s.member, PLAN_MEMBER_MAX),
      after: after > 0 && after <= steps.length ? after : 0, // only a step already placed: no forward or self reference
      priority: PLAN_PRIORITIES.includes(s.priority) ? s.priority : 'normal',
      due: dateOk(s.due) ? s.due : '',
      done: clip(s.done, PLAN_DONE_MAX),
    });
  }
  if (!steps.length) return null;
  return { plan: { goal, moves, steps, needs }, dropped };
}

/** The step's one line on the card: «٢. تجهيز ٣ فيديوهات — الديزاينر الذكي · بعد ١ · ٢٩ ديسمبر». */
export function planStepLine(step, names) {
  const nm = isObj(names) ? names : {};
  const parts = [String(step.n) + '. ' + clip(step.title, PLAN_TITLE_MAX), clip(nm[step.agent] || step.agent, 40)];
  if (step.after) parts.push('بعد ' + step.after);
  if (step.due) parts.push(step.due);
  if (step.priority === 'urgent') parts.push('عاجل');
  return parts.join(' · ');
}

/** The question handed to the owner assistant when the member presses «افتح المساعد» — the step, its plan, and what done means. */
export function planHandoff(step, plan) {
  const p = isObj(plan) ? plan : {};
  return clip([
    p.goal ? 'الخطة: ' + p.goal : '',
    'خطوة ' + step.n + ' من الخطة' + (p.code ? ' (' + p.code + ')' : '') + ': ' + step.title,
    step.brief,
    step.after ? 'بعد خطوة ' + step.after + '.' : '',
    step.due ? 'الميعاد: ' + step.due + '.' : '',
    step.done ? 'تخلص لما: ' + step.done + '.' : '',
  ].filter(Boolean).join('\n'), 1000);
}

/** The step as a team request: what IBTickets.createRequest(kind, f) takes (title, description, priority, followUp, project). */
export function planTicket(step, code) {
  const kind = ticketKindOf(step.agent);
  return {
    kind,
    request: {
      title: clip(step.title, PLAN_TITLE_MAX),
      description: clip([step.brief, step.member ? 'المسؤول: ' + step.member : '', step.after ? 'بعد خطوة ' + step.after + '.' : '', step.done ? 'تخلص لما: ' + step.done : '', code ? 'الخطة: ' + code : ''].filter(Boolean).join('\n'), 5000),
      priority: PLAN_PRIORITIES.includes(step.priority) ? step.priority : 'normal',
      followUp: dateOk(step.due) ? step.due : null,
      project: clip(code, PLAN_CODE_MAX) || null,
      member: clip(step.member, PLAN_MEMBER_MAX) || '',
    },
  };
}

// The discipline the manager plans by — one system block, added to its turn (not a new assistant, not a new permission).
export const PLAN_RULE = `
- لما يطلب حاجة كبيرة («عايز كامبين»، «نطلق المجموعة الجديدة»، «نظبط المبيعات») متردش بفقرة: اعمل خطة أداة plan.
- الخطة بتبدأ بهدف واحد بسطر: الرقم اللي المفروض يتحرك (من get_data، مش من دماغك).
- بعد الهدف ٣ سطور إدارة كتير: واحد «more» (نزوّد الإنفاق أو الجهد فين وليه)، واحد «cut» (نلغي إيه وليه)، واحد «order» (نبدأ بإيه وليه هو الأول). لو مفيش حاجة تتشال، سيب cut فاضي ومتقولش كلام وهمي.
- كل خطوة ليها مساعد واحد من اللي في ask_agent — صاحب الشغل ده بالظبط، مش أقرب واحد. مفيش خطوة من غير مالك، ومفيش خطوة لمساعد مش في القايمة.
- كل خطوة فيها brief فيه المطلوب بالظبط وdone فيه علامة الخلاص (رقم أو حالة، مش «يبقى كويس»). لو محتاج ميعاد، due.
- رتّب الخطوات بالأرقام، وafter = رقم الخطوة اللي دي مستنياها. مفيش خطوتين في نفس الوقت لو واحدة بتاكل نتيجة التانية.
- اللي محتاج قرار منه (ميزانية، عرض، سعر، اختيار منتج) يتحط في needs — سطر واحد لكل واحد — مش خطوة.
- اللي مفيهوش مساعد (شغل إيد، ورق، تعاقد) اكتبه في needs أو قوله في الرد إنه ليه هو أو لفريق الإدارة، ومتخترعش مساعد.
- بعد الخطة سطر واحد في الشات: «الخطة جاهزة — راجعها وابعت اللي تحبه»، ومتقولش إن حاجة اتبعتت.
- أي رقم في الخطة (ميزانية، عدد، نسبة) لازم يكون من get_data أو من كلامه هو — وإلا سيبه فاضي في needs.
`;
