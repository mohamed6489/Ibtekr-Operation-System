// v35: the new starters in «جرّب المحادثة» — by role, out of role, links, tickets, steps; and the boxes
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const errs = []; const bad = [];
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  p.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
  const ok = (cond, label, got) => { console.log((cond ? 'OK   ' : 'FAIL ') + label + (got != null ? ' → ' + JSON.stringify(got).slice(0, 300) : '')); if (!cond) bad.push(label); };
  await p.goto('http://127.0.0.1:4391/full.html');
  await p.waitForFunction(() => window.IBPages && window.IBPages.current === 'autoreply' && document.querySelector('#pg-autoreply .ar-body'), null, { timeout: 30000 });
  await p.waitForFunction(() => /^#autoreply-/.test(location.hash), null, { timeout: 10000 });
  const say = async (t) => { await p.fill('#ar-sim-text', t); await p.keyboard.press('Enter'); await p.waitForTimeout(700); };
  const click = async (t) => { await p.locator('[data-ar-sim-msgs] button', { hasText: t }).last().click(); await p.waitForTimeout(500); };
  const lastBtns = () => p.evaluate(() => { const m = [...document.querySelectorAll('[data-ar-sim-msgs] > *')].pop(); return m ? [...m.querySelectorAll('button')].map((x) => x.innerText.trim()) : []; });
  const all = () => p.evaluate(() => document.querySelector('[data-ar-sim-msgs]').innerText);
  const sim = async (to) => { await p.keyboard.press('Escape'); await p.waitForTimeout(200); await p.evaluate((to) => IBPages.all().autoreply.api.openSim(to), to); await p.waitForTimeout(500); };
  const role = async (r) => { await p.locator('[data-ar-sim-role] button, [data-ar-sim-role] [role=tab]', { hasText: r }).first().click(); await p.waitForTimeout(300); };
  // 1. a member of «العمليات والشحن» asks about salaries → not his role's work, a request for «الحسابات»
  await sim('team'); await say('المرتبات اتحولت؟');
  let t = await all(); let bt = await lastBtns();
  ok(/مش من شغل دورك/.test(t) && bt.some((x) => /الحسابات/.test(x)), '1 salaries out of role → «الحسابات»', bt);
  // 2. «الحسابات» gets the payroll line (no amounts) and the sheet question
  await sim('team'); await role('الحسابات'); await say('المرتبات اتحولت؟');
  t = await all(); bt = await lastBtns();
  ok(/كشف مرتبات ديسمبر/.test(t) && !/ج\.م/.test(t.split('كشف مرتبات')[1] || '') && bt.some((x) => /أيوه/.test(x)), '2 «الحسابات»: payroll without amounts + sheet', t.slice(-220));
  // 3. who is in today — «الموارد البشرية»'s only
  await sim('team'); await say('مين حاضر النهارده');
  t = await all(); bt = await lastBtns();
  ok(/مش من شغل دورك/.test(t) && bt.some((x) => /الموارد البشرية/.test(x)), '3 team changes out of role → «الموارد البشرية»', bt);
  await sim('team'); await role('الموارد البشرية'); await say('مين حاضر النهارده');
  t = await all(); ok(/تسجيل الحضور/.test(t) && /أحمد · سارة/.test(t), '3 «الموارد البشرية» gets it', t.slice(-160));
  // 4. deleting a member: out of role for operations; the admin gets a link to the system (no approval on WhatsApp)
  await sim('team'); await say('امسح الموظف ده');
  bt = await lastBtns(); ok(bt.some((x) => /الموارد البشرية/.test(x)), '4 delete member out of role → «الموارد البشرية»', bt);
  await sim('team'); await role('الإدارة'); await say('امسح الموظف ده');
  t = await all(); bt = await lastBtns();
  ok(/من السيستم بس/.test(t) && bt.some((x) => /افتح في السيستم/.test(x)) && !/مستني موافقة/.test(t), '4 admin: link only, no approval', bt);
  // 5. a quick action is anyone's own
  await sim('team'); await say('ضيف اجراء سريع'); t = await all();
  ok(/الإجراء السريع يفتح إيه/.test(t) && !/مش من شغل دورك/.test(t), '5 quick action for any role', t.slice(-160));
  // 6. a maker: late → a request for «متابعة المبتكرين»; a problem → steps
  await sim('makers'); await say('هتأخر يومين'); t = await all();
  ok(/متابعة المبتكرين/.test(t) && /اتفتح طلب/.test(t), '6 maker «هتأخر» → a request', t.slice(-200));
  await sim('makers'); await say('المندوب مجاش'); t = await all();
  ok(/احكيلي المشكلة/.test(t) && /الخطوات/.test(t), '6 maker problem → steps', t.slice(-200));
  await sim('makers'); await say('اتخصم مني كام'); t = await all(); bt = await lastBtns();
  ok(/عرابين 1,500 ج\.م/.test(t), '6 maker account moves', t.slice(-200));
  // 7. a customer: «اتأكد؟» → which order → the confirmation line
  await sim('customers'); await say('الأوردر بتاعي اتأكد؟'); bt = await lastBtns();
  ok(bt.includes('IB-183870'), '7 which order?', bt); await click('IB-183870'); t = await all();
  ok(/IB-183870 حالة تأكيده دلوقتي «مؤكد بعربون»/.test(t), '7 the confirmation answer', t.slice(-220));
  // 8. the dictionary and «ال»: «عايز إحصائية» (team) → the reports; «التمن» (customer) → the price
  await sim('team'); await role('الإدارة'); await say('عايز احصائية'); t = await all();
  ok(/تقرير عن إيه/.test(t), '8 «احصائية» → «تقرير»', t.slice(-160));
  // 9. every team inquiry element has its box
  await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  await p.evaluate(() => { const api = IBPages.all().autoreply.api; api.state.tab = 'team'; api.state.kind.team = 'ask'; location.hash = '#autoreply-team'; window.dispatchEvent(new HashChangeEvent('hashchange')); }); await p.waitForTimeout(700);
  const boxes = await p.evaluate(() => [...document.querySelectorAll('[data-ar-main="team-ask"] [data-ar-el]')].map((n) => n.dataset.arEl));
  ok(boxes.length === 16 && ['custody', 'messages', 'mine', 'ai', 'system'].every((x) => boxes.includes(x)), '9 team inquiries: 15 elements + «عام»', boxes);
  ok(!errs.length, 'no page errors', errs);
  console.log(bad.length ? 'FAILED: ' + bad.length : 'ALL OK'); await b.close();
})();
