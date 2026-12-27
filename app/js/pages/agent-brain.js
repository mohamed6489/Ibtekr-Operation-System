/* An assistant's own chat answers from the system first (the owner 22 Nov — «يبقوا اذكية كفاية من غير مخ خارجي بناء علي … المعلومات
   اللي داخلالهم يوميا … و يديوني معلومات حقيقة ١٠٠٪ و لو احتاجوا مخ خارجي يسالوني و كل واحد متخصص في الحتة بتاعتوا» · «المدير
   العام … يرتب الشغل … و يوجهة المستخدم للموظف الصح»). Not a block. Pure (UMD), no model behind it.
     IBAgentBrain.answer(agent, text, ctx) → null (not the system's: the page asks before any outside model), or
       { type: 'status', text, keys }      the numbers the assistant watches now (the general manager: every assistant's that holds)
                                           — keys [{ key, label }] for their «تفاصيل» links (agent-details.js)
       { type: 'metric', text, key, label, next? } one number of its speciality, whether its rule holds, what to do — and `next`, the
                                           assistant that owns the same number, when the general manager says it or two desks share it
       { type: 'handoff', text, agent, question }   another assistant's speciality: «روح لـ…» with the question
     IBAgentBrain.isCount(text, norm) → a question about how many (never an action, even when it names what an action would open)
     ctx: { facts: { at, agents: { <id>: { name, metrics: [{ key, label, now, nowText, kw, tip, rule }] } } } (ai_agent_facts —
            the assistants this member sees), norm(text), thinks(text) (a model's work: a why, an opinion, writing), when, en }
   Every number is the one the server counted; the engine adds none. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory;
  else root.IBAgentBrain = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const STATUS = /(^|\s)(اخبار|الاخبار|الوضع|وضع|ملخص|النهارده|انهارده|الجديد|الحاله|حاله|status|summary|overview|news|update me|whats new)(\s|$)/;
  const ASK = /(^|\s)(كام|كم|عدد|ايه|ايش|فيه|في|هل|عندي|عندنا|عندك|مين|انهي|how many|how much|any|what|which|who|is there|are there)(\s|$)/;
  const DEFINE = /(^|\s)(الفرق بين|الفرق ما بين|يعني ايه|ايه معني|معني|ايه هو|ايه هي|بتعني ايه|اشرحلي|اشرح|وضحلي|difference between|what does|what is)(\s|$)/;
  const hits = (t, m) => (m.kw || []).reduce((n, k) => n + (t.includes(k) ? 1 + k.split(' ').length : 0), 0);
  const best = (t, list) => list.map((m) => ({ m, n: hits(t, m) })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n)[0] || null;

  function answer(agent, text, ctx) {
    const c = ctx || {}; const F = c.facts && c.facts.agents ? c.facts.agents : null; if (!F || !F[agent]) return null;
    const en = !!c.en; const tx = (ar, e) => (en ? e : ar); const raw = String(text == null ? '' : text).trim(); const t = (c.norm ? c.norm(raw) : raw.toLowerCase()).replace(/[؟?!.,،]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!t || (c.thinks && c.thinks(raw))) return null;
    // a question about what a word means is not a question about a number (the live test 26 Dec, question 10 — «إيه الفرق بين قابل للتأخير
    // ومتأخر؟»): the system's map or the outside AI answers it; the engine does not turn it into a count.
    if (DEFINE.test(' ' + t + ' ')) return null;
    const asks = /[؟?]/.test(raw) || ASK.test(' ' + t + ' '); const status = STATUS.test(' ' + t + ' ');
    if (!asks && !status) return null; // an order, a wish, a text to write: not a question about a number
    const tail = c.when ? '\n' + tx('آخر تحديث: ', 'Last updated: ') + c.when : '';
    const line = (m) => (m.rule ? '⚠ ' : '• ') + m.label + ': ' + m.nowText;
    const one = (m) => ({ type: 'metric', key: m.key, label: m.label, text: m.label + ': ' + m.nowText + '.' + (m.rule ? '\n' + tx('القاعدة متحققة: ', 'The rule holds: ') + m.rule + '.' : '') + (m.rule && m.tip ? '\n' + m.tip : '') + tail });
    const own = F[agent].metrics || []; const mine = best(t, own);
    if (mine) return one(mine.m);
    // another assistant's number: the question goes to it (its numbers are its own to say)
    const others = Object.keys(F).filter((id) => id !== agent); let far = null;
    // a number two desks share goes to the desk that owns it (`shared` = another desk's number this one also says — the owner 26 Dec)
    for (const id of others) { const b = best(t, F[id].metrics || []); if (b && (!far || b.n > far.n || (b.n === far.n && far.m.shared && !b.m.shared))) far = { id, n: b.n, m: b.m }; }
    if (far) {
      // the owner 26 Dec (the live test of the 70 questions, cause 2 — «المدير العام بيحوّل الأرقام»): the general manager sees every desk,
      // so it says the number itself and keeps the way to its owner under it («كمّل مع…»). A specialist still hands over what is not its
      // own — and a number two desks both watch is said by whichever is asked (its own list answers it first, with no «next»).
      if (agent === 'manager') return { ...one(far.m), next: far.id };
      return { type: 'handoff', agent: far.id, question: raw.slice(0, 1000), text: tx('ده تخصص «', 'This is the speciality of “') + F[far.id].name + tx('» — الأرقام دي عنده. اضغط وطلبك هيوصله ويبدأ معاك على طول.', '” — these numbers are its own. Press, and your request goes to it and it starts right away.') };
    }
    if (!status) return null;
    if (agent === 'manager') { // every assistant's desk in a line: what holds, by name
      const rows = [agent].concat(others).filter((id) => (F[id].metrics || []).length).map((id) => { const hold = F[id].metrics.filter((m) => m.rule);
        return (hold.length ? '⚠ ' : '• ') + F[id].name + ': ' + (hold.length ? hold.map((m) => m.label + ' (' + m.nowText + ')').join(tx('، ', ', ')) : tx('تمام', 'fine')); });
      const keys = [agent].concat(others).flatMap((id) => (F[id].metrics || []).filter((m) => m.rule).map((m) => ({ key: m.key, label: m.label })));
      return rows.length ? { type: 'status', keys, text: tx('الوضع دلوقتي عند كل مساعد:', 'Where every assistant stands now:') + '\n' + rows.join('\n') + tail } : null;
    }
    return own.length ? { type: 'status', keys: own.map((m) => ({ key: m.key, label: m.label })), text: tx('الأرقام اللي براقبها دلوقتي:', 'The numbers I watch now:') + '\n' + own.map(line).join('\n') + tail } : null;
  }
  // the owner 26 Dec (the live test, cause 5 — «كام عميل جديد» opened «إضافة عميل»): «كام / عدد / قد إيه» is a question about a number,
  // never an action, even when it names the thing an action would open. The page asks this before it offers an entry or a flow.
  const COUNT = /(^|\s)(كام|كم|عدد|قد ايه|how many|how much)(\s|$)/;
  const ACTION = /(^|\s)(ضيف|اضيف|اضف|زود|اعمل|اعملي|سجل|سجلّ|غير|غيرّ|عدل|عدلّ|امسح|احذف|الغي|add|create|make|log|change|edit|delete|remove)(\s|$)/;
  function isCount(text, norm) {
    const raw = String(text == null ? '' : text).trim(); if (!raw) return false;
    const t = (norm ? norm(raw) : raw.toLowerCase()).replace(/[؟?!.,،]/g, ' ').replace(/\s+/g, ' ').trim();
    return COUNT.test(' ' + t + ' ') && !ACTION.test(' ' + t + ' ');
  }
  // ---- the period a question carries, and the money it asks for (the live test 26 Dec, causes 3 and 4 — «صرف امبارح»، «مبيعات الشهر ده»)
  // A filtered or money number cannot come from the tick's «now» count: the page reads it with the member's own client, one call, only
  // when the question asks for it. These two say which period and which figure — nothing here reads anything.
  const D = 86400000;
  const shift = (day, n) => new Date(Date.parse(day + 'T00:00:00Z') + n * D).toISOString().slice(0, 10);
  /** The period a question names: «امبارح» · «النهارده» · «الشهر ده» · «الشهر اللي فات» · «الأسبوع ده» · «آخر ٧ أيام» — else null. */
  function periodOf(text, norm, today) {
    const raw = String(text == null ? '' : text).trim(); if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(String(today || ''))) return null;
    const t = ' ' + (norm ? norm(raw) : raw.toLowerCase()).replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x660)).replace(/[؟?!.,،]/g, ' ').replace(/\s+/g, ' ').trim() + ' ';
    const monthStart = today.slice(0, 8) + '01';
    if (/(^|\s)(امبارح|امس|yesterday)(\s|$)/.test(t)) return { from: shift(today, -1), to: shift(today, -1), label: 'امبارح' };
    if (/(^|\s)(النهارده|انهارده|today)(\s|$)/.test(t)) return { from: today, to: today, label: 'النهارده' };
    if (/(^|\s)(الشهر اللي فات|الشهر الماضي|last month)(\s|$)/.test(t)) { const prev = shift(monthStart, -1); return { from: prev.slice(0, 8) + '01', to: prev, label: 'الشهر اللي فات' }; }
    if (/(^|\s)(الشهر ده|الشهر دا|this month)(\s|$)/.test(t)) return { from: monthStart, to: today, label: 'الشهر ده' };
    if (/(^|\s)(الاسبوع ده|this week)(\s|$)/.test(t)) return { from: shift(today, -6), to: today, label: 'الأسبوع ده' };
    const n = /(?:اخر|last)\s+(\d{1,2})\s*(?:يوم|يومين|ايام|days?)/.exec(t);
    if (n && Number(n[1]) >= 1 && Number(n[1]) <= 90) return { from: shift(today, -(Number(n[1]) - 1)), to: today, label: 'آخر ' + Number(n[1]) + ' يوم' };
    return null;
  }
  /** The money a question names — the key the server counts it by (ai_agent_number) — else ''. */
  function moneyAsk(text, norm) {
    const raw = String(text == null ? '' : text).trim(); if (!raw) return '';
    const t = ' ' + (norm ? norm(raw) : raw.toLowerCase()).replace(/[؟?!.,،]/g, ' ').replace(/\s+/g, ' ').trim() + ' ';
    // the narrowest first: the money standing in an account, then a share, then the ads' own spend, then the month's net, expenses and sales
    // (المحاسب 3 — «رصيد حساب البنك كام؟»): a balance is not a period's total, so its own branch, up to the day the question names
    // the account has to be said: «رصيد Art Craft كام؟» is a maker's Dokan balance, not an account of ours
    if (/(^|\s)(رصيد|الرصيد|balance)(\s|$)/.test(t) && /(بنك|bank|بوسطة|بوسطه|bosta|باي\s*موب|paymob|محفظة|محفظه|wallet|اوبريشن|operation)/.test(t)) return 'bank_balance';
    if (/(^|\s)(حصة|حصه|نصيب|عمولة|عموله|share|commission)(\s|$)/.test(t)) return 'share';
    if (/(اعلان|اعلانات|ads?|advertising)/.test(t) && /(صرف|spend|spent|مصروفات|مصاريف|expenses?)/.test(t)) return 'ads_spend';
    if (/(^|\s)(صافي|net)(\s|$)/.test(t)) return 'net';
    if (/(^|\s)(مصروفات|مصاريف|expenses?)(\s|$)/.test(t)) return 'expenses';
    if (/(^|\s)(مبيعات|sales)(\s|$)/.test(t)) return 'sales';
    // a count that a period changes, not money: the orders cancelled inside it (ai_agent_number's own branch)
    if (/(^|\s)(اتلغى|اتلغي|اتلغت|ملغي|ملغيه|ملغية|cancelled|canceled)(\s|$)/.test(t) && /(اوردر|اوردرات|طلب|طلبات|orders?)/.test(t)) return 'orders_cancelled';
    return '';
  }
  // ---- who is late (the live test 26 Dec, questions المدير 6 · التشغيل 7 · المبتكرين 4): the question either names a maker or asks which
  // one — and the answer comes from the orders page's own late list (IBAgentDetails.lateVendorsOf), which the chat already holds.
  const LATE = /(متاخر|تاخير|اتاخر|late|delayed)/;
  const WHO = /(^|\s)(مين|انهي|اكتر|who|which)(\s|$)/;
  /** { list: true } — «مين المبتكرين اللي عندهم تأخير؟»; { name } — «المتأخرة عند Art Craft كام؟»; null — not this question. */
  function lateMakerAsk(text, norm, names) {
    const raw = String(text == null ? '' : text).trim(); if (!raw) return null;
    const t = (norm ? norm(raw) : raw.toLowerCase()).replace(/[؟?!.,،]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!LATE.test(t)) return null;
    const said = (Array.isArray(names) ? names : []).map((n) => String(n || '').trim()).filter(Boolean)
      .map((n) => ({ n, k: (norm ? norm(n) : n.toLowerCase()).replace(/\s+/g, ' ').trim() }))
      .filter((x) => x.k && (' ' + t + ' ').includes(' ' + x.k + ' '))
      .sort((a, b) => b.k.length - a.k.length)[0];
    if (said) return { name: said.n };
    return WHO.test(' ' + t + ' ') ? { list: true } : null;
  }
  // which account a balance question means (0313 — the accounts page's five); nothing when the question names no account of ours
  const ACCOUNTS = [[/(بوسطة|بوسطه|bosta)/, 'حساب بوسطة'], [/(باي\s*موب|paymob)/, 'حساب باي موب'], [/(محفظة|محفظه|wallet)/, 'محفظة إلكترونية'], [/(بنك|bank)/, 'حساب البنك'], [/(اوبريشن|operation)/, 'أوبريشن']]; // the fifth account (0141)
  function balanceAccount(text, norm) {
    const raw = String(text == null ? '' : text).trim(); if (!raw) return null;
    const t = (norm ? norm(raw) : raw.toLowerCase()).replace(/[؟?!.,،]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!/(^|\s)(رصيد|الرصيد|balance)(\s|$)/.test(t)) return null;
    const hit = ACCOUNTS.find(([re]) => re.test(t)); return hit ? hit[1] : null; // no account said = no account to read (a maker's balance is not ours)
  }
  // the six HR questions (the live test 26 Dec, الموارد 1 · 3 · 4 · 6 · 7 · 9): each one names a read of 0314's own, and the read is the
  // HR page's own rows — nothing is counted in the tick. The narrowest first: the day's attendance before the general «المرتبات».
  const HR_ASKS = [
    [/(^|\s)(في الدوام|علي الشيفت|على الشيفت|مين موجود|مين حاضر|who is in|on duty|checked in)(\s|$)/, 'on_duty'],
    [/(انصراف|مش خارج|مش سجل خروج|missing (clock )?out|no clock out)/, 'missing_out'],
    [/(ساعات الاضافي|ساعات الإضافي|الاضافي|الإضافي|اوفر تايم|overtime|ot hours)/, 'ot_hours'],
    [/(كشف المرتبات|كشف الرواتب|المرتبات|الرواتب|payroll|salaries|salary sheet)/, 'payroll'],
    [/(اعلي تقييم|أعلى تقييم|التقييم|top score|highest rating|best rating)/, 'top_score'],
    [/(رصيد اجازاتي|رصيد إجازاتي|رصيد الاجازات|رصيد الإجازات|اجازاتي|إجازاتي|leave balance|vacation balance)/, 'leave_left'],
  ];
  /** { metric } — which HR number the question asks for; null — not an HR question. */
  function hrAsk(text, norm) {
    const raw = String(text == null ? '' : text).trim(); if (!raw) return null;
    const t = (norm ? norm(raw) : raw.toLowerCase()).replace(/[؟?!.,،]/g, ' ').replace(/\s+/g, ' ').trim();
    // an action on the same words («عدّل التقييم»، «اعمل كشف المرتبات») is the system's popup, not a number
    if (/(^|\s)(عدل|اعدل|غير|اغير|ضيف|اضيف|امسح|احذف|سجل|اعمل|افتح|حول|اقفل|edit|change|add|delete|open|make)(\s|$)/.test(t)) return null;
    const hit = HR_ASKS.find(([re]) => re.test(t));
    return hit ? { metric: hit[1] } : null;
  }
  // the makers' ledger (the live test 26 Dec, المبتكرين 2 «رصيد Art Craft كام؟» · المبتكرين 9 and المحاسب 7 «المستحق للمبتكرين كام؟»): the
  // maker is named, or the makers are asked for as a whole. Nothing is read here — the accounts page's own ledger answers it.
  const MB = /(^|\s)(رصيد|الرصيد|مستحق|المستحق|مستحقات|المستحقات|owed|owes|balance)(\s|$)/;
  const MB_ALL = /(كل المبتكرين|المبتكرين كلهم|للمبتكرين|المبتكرين|all makers|every maker|makers as a whole)/;
  /** { name } — one maker's ledger; { all: true } — every maker's; null — not this question. */
  function makerBalanceAsk(text, norm, names) {
    const raw = String(text == null ? '' : text).trim(); if (!raw) return null;
    const t = (norm ? norm(raw) : raw.toLowerCase()).replace(/[؟?!.,،]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!MB.test(t)) return null;
    const said = (Array.isArray(names) ? names : []).map((n) => String(n || '').trim()).filter(Boolean);
    const pad = ' ' + t + ' ';
    const name = said.filter((n) => n.length >= 3).find((n) => { const k = (norm ? norm(n) : n.toLowerCase()).trim(); return k && pad.includes(' ' + k + ' '); });
    if (name) return { name };
    if (MB_ALL.test(t)) return { all: true };
    return null;
  }
  // one order by its number (the live test 26 Dec, المدير 5 «أوردر 184458 حالته إيه؟» and التشغيل 5 «أوردر 184458 اتشحن ولا لأ؟»): the number
  // has to be there, and the question has to ask about the order itself — its state or its shipment — not about a count.
  const ORD_WORD = /(^|\s)(اوردر|أوردر|اوردارت|طلبية|طلب|order|ib)(\s|$|#|-|\d)/;
  const ORD_SHIP = /(اتشحن|اتشحنت|شحن|شحنت|شحنة|تتبع|توصيل|وصل|shipped|shipment|tracking|delivered)/;
  const ORD_STATE = /(حالته|حالتها|حالته ايه|فيه ايه|ايه وضعه|وضعه|اخباره|status|state)/;
  /** { id, what: 'ship' | 'state' } — the order a question names and what it asks about it; null — not this question. */
  function orderAsk(text, norm) {
    const raw = String(text == null ? '' : text).trim(); if (!raw) return null;
    const t = (norm ? norm(raw) : raw.toLowerCase()).replace(/[؟?!.,،]/g, ' ').replace(/\s+/g, ' ').trim();
    const m = t.match(/(?:^|\s|#|ib-)(\d{4,12})(?=\s|$)/); if (!m) return null;
    const near = t.slice(Math.max(0, m.index - 24), m.index + m[0].length + 24);
    if (!ORD_WORD.test(near)) return null;
    if (ORD_SHIP.test(t)) return { id: m[1], what: 'ship' };
    if (ORD_STATE.test(t)) return { id: m[1], what: 'state' };
    return null;
  }
  return Object.freeze({ answer, isCount, periodOf, moneyAsk, balanceAccount, hrAsk, makerBalanceAsk, orderAsk, lateMakerAsk });
});
