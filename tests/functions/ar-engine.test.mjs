import { test } from 'node:test';
import assert from 'node:assert/strict';
import seed from '../../tools/autoreply-proto/seed.mjs';

// «الرد الآلي»'s engine (docs/superpowers/plans/2026-12-06-autoreply-live.md phase 3 — decisions 14–17): one message in, what the system
// does out — on the 197 starters of v35 (0223's rows) and its settings. Pure: no database, no sending.
await import(new URL('../../supabase/functions/_shared/ar-match.js', import.meta.url).href);
await import(new URL('../../supabase/functions/_shared/ar-engine.js', import.meta.url).href);
const E = globalThis.IBArEngine;
const itemOf = (row) => { const s = row.spec || {}; return Object.assign({}, s, { id: row.id, to: row.aud, kind: row.kind, name: row.name, on: row.active !== false }); };
const ITEMS = seed.items.map(itemOf); const S = seed.settings;
const DAY = { ms: Date.parse('2026-12-06T10:00:00Z'), day: '2026-12-06', min: 12 * 60 }; // noon in Cairo — inside 09:00–22:00
const run = (aud, text, o) => E.decide(Object.assign({ aud, text, items: ITEMS, settings: S, now: DAY, level: 'employee', role: 'cs', open: true }, o || {}));

test('a hello on the first message → the welcome reply with its choices; the conversation is seen', () => {
  const r = run('customers', 'صباح الخير');
  assert.equal(r.what, 'reply'); assert.equal(r.item.name, 'رد ترحيبي'); assert.equal(r.say.length, 1);
  assert.ok(r.say[0].choices.length >= 2); assert.equal(r.state.seen, true); assert.equal(r.handoff, null);
  // English → its English text
  const en = run('customers', 'hello'); assert.equal(en.say[0].en, true); assert.match(en.say[0].tpl, /Welcome/);
});

test('an inquiry or a request is found and logged, then handed to the team (`later`) until phases 4 and 5', () => {
  const a = run('customers', 'بكام الكرسي ده؟');
  assert.equal(a.what, 'ask'); assert.equal(a.code, 'later'); assert.equal(a.item.name, 'سعر المنتج');
  assert.deepEqual(a.handoff, { role: 'cs', level: 'all' }); assert.equal(a.state.handed, true); assert.equal(a.say[0].tpl, S.unk.text);
  const q = run('customers', 'عايز الغي الاوردر'); assert.equal(q.what, 'req'); assert.equal(q.code, 'later');
  // a member's goes to his role's manager, with the line that names him
  const m = run('team', 'عايز اضيف منتج', { level: 'employee' }); assert.equal(m.what, 'req'); assert.deepEqual(m.handoff, { mgr: true }); assert.match(m.say[0].tpl, /\{المدير\}/);
  const b = run('team', 'عايز اضيف منتج', { level: 'manager' }); assert.deepEqual(b.handoff, { role: 'admin', level: 'manager' });
});

test('nobody understood it: the general choices once, then the team — and «السيستم اتعلّم» keeps it masked', () => {
  const one = run('makers', 'الموضوع ده غريب شوية ومش عارف اقول ايه', { state: { seen: true } });
  assert.equal(one.what, 'menu'); assert.equal(one.code, 'not_understood'); assert.deepEqual(one.say[0].choices.map((c) => c.to), ['menu:ask', 'menu:req', 'menu:human']);
  assert.equal(one.learn.how, 'menu'); assert.equal(one.state.menu, true);
  const two = run('makers', 'برضه مش عارف اقول ايه خالص', { state: one.state });
  assert.equal(two.what, 'handoff'); assert.equal(two.code, 'not_understood'); assert.equal(two.learn.how, 'human'); assert.equal(two.state.handed, true);
  // a member: the third choice is his manager, and the second time his manager
  const t1 = run('team', 'الحاجة دي مش واضحة خالص عندي', { state: { seen: true } }); assert.equal(t1.say[0].choices[2].to, 'menu:mgr');
  const t2 = run('team', 'لسه مش واضحة', { state: t1.state }); assert.deepEqual(t2.handoff, { mgr: true }); assert.equal(t2.learn.how, 'mgr');
  // the menu's choice typed back: «أكلّم حد» → the team; «أسأل» → the general inquiry, handed (`later`)
  assert.equal(run('makers', 'أكلّم حد من الفريق', { state: one.state }).code, 'asked');
  const ask = run('makers', 'أسأل عن حاجة', { state: one.state }); assert.equal(ask.what, 'ask'); assert.equal(ask.code, 'later');
  // a customer isn't told «مش فاهمك» (2026-12-23-autoreply-customers.md decision 16): one polite line, the team is told, and the door stays open
  const c = run('customers', 'الموضوع ده غريب شوية ومش عارف اقول ايه', { state: { seen: true } });
  assert.deepEqual([c.what, c.code, c.learn.how, c.state.handed, c.say[0].choices.length], ['handoff', 'not_understood', 'human', false, 0]); assert.match(c.say[0].tpl, /^وصلتنا رسالتك/); assert.ok(c.handoff);
});

test('the masked message: no digits, e-mails or links ever reach «السيستم اتعلّم»', () => {
  assert.equal(E.mask('رقمي 01012345678 والإيميل a.b@x.com وده https://x.com/y'), 'رقمي ••• والإيميل ••• وده •••');
  assert.equal(E.mask('اوردر ١٢٣٤'), 'اوردر •••');
  const r = run('makers', 'كلمني على 01012345678 لو سمحت', { state: { seen: true, menu: true } }); assert.doesNotMatch(r.learn.message, /\d/);
  const c = run('customers', 'هو الموضوع ده بتاع 01012345678 ليه غريب كده', { state: { seen: true } }); assert.match(c.learn.message, /•••/); assert.doesNotMatch(c.learn.message, /\d/);
});

test('«عايز أكلّم حد» → the team at once', () => {
  const r = run('customers', 'عايز اكلم حد'); assert.equal(r.what, 'handoff'); assert.equal(r.code, 'asked'); assert.equal(r.learn, null);
});

test('quiet: with the team after the handoff, and for the silence after a member answers; a resolved conversation starts again', () => {
  const handed = { seen: true, handed: true, handedAt: DAY.ms - 60000 };
  assert.deepEqual([run('customers', 'بكام ده', { state: handed }).what, run('customers', 'بكام ده', { state: handed }).code], ['hold', 'handed']);
  // a member answered 30 minutes ago → quiet (2 hours); 3 hours ago → the engine answers again
  assert.equal(run('customers', 'بكام ده', { state: handed, lastHuman: DAY.ms - 30 * 60000 }).code, 'member');
  const back = run('customers', 'بكام الكرسي ده؟', { state: Object.assign({}, handed, { handedAt: DAY.ms - 4 * 3600000 }), lastHuman: DAY.ms - 3 * 3600000 }); assert.equal(back.what, 'ask');
  assert.equal(run('customers', 'بكام الكرسي ده؟', { state: handed, open: false }).what, 'ask');
});

test('outside the hours: the «we answer in the morning» line once a night, then quiet; «normal» answers', () => {
  const night = { ms: DAY.ms, day: '2026-12-06', min: 23 * 60 };
  const a = run('customers', 'صباح الخير', { now: night }); assert.equal(a.what, 'outside'); assert.equal(a.code, 'hours'); assert.equal(a.say[0].tpl, S.outsideText);
  const b = run('customers', 'صباح الخير', { now: { ms: DAY.ms, day: '2026-12-07', min: 120 }, state: a.state }); assert.equal(b.say.length, 0); // same night, after midnight
  assert.equal(E.nightOf(S, { day: '2026-12-07', min: 120 }), '2026-12-06');
  assert.equal(run('customers', 'صباح الخير', { now: night, settings: Object.assign({}, S, { outside: 'off' }) }).say.length, 0);
  assert.equal(run('customers', 'صباح الخير', { now: night, settings: Object.assign({}, S, { outside: 'normal' }) }).what, 'reply');
  assert.equal(E.inHours({ from: '22:00', to: '06:00' }, 23 * 60), true); assert.equal(E.inHours({ from: '22:00', to: '06:00' }, 12 * 60), false);
});

test('a reply\'s choice typed back goes where the choice points; a reply that hands over hands over', () => {
  const w = run('customers', 'صباح الخير'); const c = w.say[0].choices[0];
  const r = run('customers', c.label, { state: w.state }); assert.equal(r.code, 'later'); assert.equal(r.what, c.to.slice(0, 3));
  const human = ITEMS.find((x) => x.to === 'customers' && x.kind === 'reply' && x.after && x.after.act === 'human' && x.on);
  if (human) { const h = E.decide({ aud: 'customers', text: human.keys[0], items: ITEMS, settings: S, now: DAY, open: true, state: { seen: true } });
    assert.equal(h.after, 'human'); assert.equal(h.state.handed, true); assert.ok(h.handoff); }
});

test('a member asking for a reply of other roles: «ده مش من شغل دورك»', () => {
  const r0 = ITEMS.find((x) => x.to === 'team' && x.kind === 'reply' && !x.gen && x.on && !x.first);
  const items = ITEMS.map((x) => (x === r0 ? Object.assign({}, x, { forRoles: ['accounts'] }) : x));
  const r = E.decide({ aud: 'team', text: r0.keys[0], items, settings: S, now: DAY, open: true, role: 'cs', state: { seen: true } });
  assert.equal(r.what, 'scope'); assert.equal(r.code, 'out_of_role'); assert.match(r.say[0].tpl, /مش من شغل دورك/);
  assert.equal(E.decide({ aud: 'team', text: r0.keys[0], items, settings: S, now: DAY, open: true, role: 'admin', state: { seen: true } }).what, 'reply');
});

// ---------------------------------------------------------------- phase 4 (decisions 19–22): the inquiries the system answers itself
const A4 = (aud, text, o) => run(aud, text, Object.assign({ answer: ['customers'] }, o || {}));
test('4a: a customer\'s inquiry → `ask` with what to read and its fallback (the team); another audience\'s still waits (`later`)', () => {
  const a = A4('customers', 'بكام الكرسي ده؟');
  assert.equal(a.what, 'ask'); assert.equal(a.code, null); assert.deepEqual(a.ask, { el: 'products', d: 'details', mode: 'price', retry: false });
  assert.equal(a.fallback.what, 'ask'); assert.equal(a.fallback.code, 'later'); assert.deepEqual(a.fallback.handoff, { role: 'cs', level: 'all' });
  assert.equal(a.state.pending, a.item.id); assert.equal(a.state.handed, false); assert.ok(a.say[0].choices.length);
  const m = A4('makers', 'رصيدي كام'); assert.equal(m.code, 'later', 'the makers are 4b');
});
test('4a: a follow-up choice asks about the same thing; «pick:order» keeps the order; the product asked for once, then what nobody understood', () => {
  const a = A4('customers', 'بكام الكرسي ده؟');
  const f = A4('customers', '1', { state: a.state }); assert.equal(f.what, 'ask'); assert.equal(f.ask.mode, a.say[0].choices[0].to.split(':')[3]);
  const st = Object.assign({}, a.state, { pending: a.item.id, choices: [{ label: '#183870', to: 'pick:order:183870' }] });
  const p = A4('customers', '1', { state: st }); assert.equal(p.what, 'ask'); assert.equal(p.state.ctx.order, '183870');
  const need = Object.assign({}, a.state, { need: 'product', choices: [] });
  const r = A4('customers', 'كرسي خيزران', { state: need }); assert.equal(r.what, 'ask'); assert.equal(r.ask.retry, true); assert.deepEqual([r.fallback.what, r.fallback.code], ['handoff', 'not_understood']);
  // a message the system knows otherwise is that, not the product
  const w = A4('customers', 'عايز اكلم حد', { state: need }); assert.equal(w.what, 'handoff');
});

// ---------------------------------------------------------------- 4b (decisions 25–28): the makers' own
test('4b: a maker\'s inquiry → `ask` (the maker\'s fallback is «متابعة المبتكرين»); «period:<key>» answers the inquiry that asked for that period', () => {
  const B = (text, o) => run('makers', text, Object.assign({ answer: ['customers', 'makers'] }, o || {}));
  const b = B('رصيدي كام'); assert.equal(b.what, 'ask'); assert.deepEqual(b.ask, { el: 'accounts', d: 'balance', mode: '', retry: false });
  assert.deepEqual(b.fallback.handoff, { role: 'vendors_followup', level: 'all' });
  const m = B('حركات حسابي'); assert.deepEqual([m.ask.el, m.ask.d], ['accounts', 'moves']);
  const st = Object.assign({}, m.state, { choices: [{ label: 'الشهر ده', to: 'period:month' }] });
  const p = B('1', { state: st }); assert.equal(p.what, 'ask'); assert.equal(p.item.id, m.item.id); assert.equal(p.ask.period, 'month');
  const t = B('الشهر ده', { state: st }); assert.equal(t.ask.period, 'month', 'the choice typed by its name');
  // a follow-up of «الأوردرات الجديدة» → the late ones
  const n = B('عندي اوردرات جديدة؟'); const late = n.say[0].choices.find((c) => c.to === 'ask:subs:delay'); assert.ok(late);
  const l = B('1', { state: n.state }); assert.deepEqual([l.what, l.ask.el, l.ask.d], ['ask', 'subs', 'delay']);
});

// phase 5 (decision 41): a request — its text asks for the details, the next message is them (a phone masked), then «تأكيد» / «إلغاء»
// (typed or picked), then `what = 'req'` with `request` for the runner: the approval when the item asks for one, else the team
test('phase 5: a request — the details, «تأكيد», then the approval or the team; «إلغاء» drops it; anything else drops the confirm', () => {
  const R = ['customers', 'makers', 'team'];
  const a = run('customers', 'عايز الغي الاوردر', { requests: R });
  assert.equal(a.what, 'req'); assert.equal(a.code, 'asked'); assert.equal(a.item.name, 'إلغاء الأوردر'); assert.equal(a.state.req, 'details'); assert.equal(a.handoff, null);
  const b = run('customers', 'غيرت رأيي ومش محتاجه، رقمي 01012345678', { requests: R, state: a.state });
  assert.equal(b.code, 'confirm'); assert.equal(b.state.req, 'confirm'); assert.doesNotMatch(b.state.reqText, /01012345678/); assert.match(b.state.reqText, /غيرت رأيي/);
  assert.match(b.say[0].tpl, /«إلغاء الأوردر»/); assert.deepEqual(b.say[0].choices.map((c) => c.to), ['req:yes', 'req:no']);
  const c = run('customers', '1', { requests: R, state: b.state });
  assert.equal(c.what, 'req'); assert.equal(c.code, 'approval'); assert.equal(c.request.approval, true); assert.match(c.request.details, /غيرت رأيي/);
  assert.equal(c.state.req, ''); assert.equal(c.state.pending, ''); assert.match(c.say[0].tpl, /اتبعت/);
  const typed = run('customers', 'تأكيد', { requests: R, state: b.state }); assert.equal(typed.code, 'approval');
  const no = run('customers', 'الغاء', { requests: R, state: b.state }); assert.equal(no.code, 'dropped'); assert.equal(no.request, undefined);
  // an item with no approval → the team (`ticket`)
  const t0 = run('makers', 'عايز احذف منتجي', { requests: R, state: { seen: true } });
  assert.equal(t0.code, 'asked'); assert.equal(t0.item.name, 'حذف منتج');
  const t1 = run('makers', 'المنتج اللي اسمه كرسي خشب', { requests: R, state: t0.state });
  const t2 = run('makers', 'تأكيد', { requests: R, state: t1.state }); assert.equal(t2.code, 'ticket'); assert.equal(t2.request.approval, false);
  // without phase 5 on for the audience: the team as before (`later`)
  assert.equal(run('customers', 'عايز الغي الاوردر').code, 'later');
  // the handoff word while the details are asked: the team, not the details
  assert.equal(run('customers', 'عايز اكلم حد', { requests: R, state: a.state }).what, 'handoff');
});

test('0260 (decision 5): nothing matched — «قصدك:» from this audience\'s replies by shared words, once; the pick routes and is learnt; «لأ» = the team', () => {
  const m = run('customers', 'الاوردر فين', { state: { seen: true } });
  assert.equal(m.what, 'menu'); assert.equal(m.code, 'meaning'); assert.match(m.say[0].tpl, /^قصدك/);
  const tos = m.say[0].choices.map((c) => c.to); assert.ok(tos.length >= 2 && tos.length <= 4, tos.join()); assert.equal(tos[tos.length - 1], 'mean:no');
  const names = m.say[0].choices.slice(0, -1).map((c) => c.label); assert.ok(names.includes('حالة الأوردر'), names.join(' · '));
  assert.ok(m.say[0].choices.every((c) => c.to === 'mean:no' || ITEMS.find((r) => 'mean:' + r.id === c.to && r.to === 'customers' && !r.gen && !r.first)), 'its own audience only, no general / welcome');
  assert.equal(m.learn, null, 'an offer is not learnt'); assert.equal(m.state.meant, true);
  // the pick by its number: that reply, and learnt with what he said
  const i = names.indexOf('حالة الأوردر') + 1;
  const p = run('customers', String(i), { state: m.state });
  assert.equal(p.item.name, 'حالة الأوردر'); assert.equal(p.learn.how, 'pick'); assert.equal(p.learn.message, 'الاوردر فين'); assert.equal(p.learn.item, p.item.id);
  // «لأ، حاجة تانية» → the team, learnt as before (a maker: the general menu)
  const no = run('customers', String(m.say[0].choices.length), { state: m.state });
  assert.equal(no.code, 'not_understood'); assert.equal(no.learn.how, 'human'); assert.equal(no.learn.message, 'الاوردر فين');
  // something else typed after it → no second offer: the menu
  const again = run('customers', 'الاوردر فين برضه', { state: m.state }); assert.equal(again.code, 'not_understood');
  // never in English, never twice in a row
  assert.notEqual(run('customers', 'where is my order man', { state: { seen: true } }).code, 'meaning');
});

test('0260: a phrase learnt for this audience routes to its reply when nothing else matched; another audience\'s or a gone reply\'s does not', () => {
  const mat = ITEMS.find((r) => r.to === 'customers' && r.name === 'حالة الأوردر');
  const r = run('customers', 'هو الاوردر فين يا فندم', { state: { seen: true }, learned: [{ phrase: 'الاوردر فين', item: mat.id }] });
  assert.equal(r.item && r.item.id, mat.id); assert.notEqual(r.code, 'meaning');
  const other = run('makers', 'الاوردر فين', { state: { seen: true }, learned: [{ phrase: 'الاوردر فين', item: mat.id }] });
  assert.ok(!other.item || other.item.id !== mat.id);
  const gone = run('customers', 'الاوردر فين', { state: { seen: true }, learned: [{ phrase: 'الاوردر فين', item: 'nope' }] }); assert.equal(gone.code, 'meaning');
});

// Safwat 15 Dec (docs/superpowers/plans/2026-12-15-autoreply-burst.md decision 3): a run of messages is read as one text — and one of
// them on its own may be the pick of the choices he was sent («3», then what he means in the next message)
test('a run of messages (`parts`): a number or a choice typed on its own among them is the pick; without one, the joined text decides', () => {
  const w = run('customers', 'صباح الخير'); const choices = w.say[0].choices; assert.ok(choices.length >= 2);
  const alone = run('customers', '2', { state: w.state });
  // «2», then a line that is nothing the system knows: joined they are no pick — each read alone, «2» is
  const joined = run('customers', '2\nيعني محتاجه افهم الموضوع', { state: w.state });
  assert.notEqual(joined.what + ':' + joined.code, alone.what + ':' + alone.code, 'the joined text alone is not the pick');
  const both = run('customers', '2\nيعني محتاجه افهم الموضوع', { state: w.state, parts: ['2', 'يعني محتاجه افهم الموضوع'] });
  assert.equal(both.what, alone.what); assert.equal(both.code, alone.code); assert.deepEqual(both.item && both.item.id, alone.item && alone.item.id);
  // the pick may be the later message too — the first of them that picks wins
  const after = run('customers', 'طيب\n1', { state: w.state, parts: ['طيب', '1'] }); const one = run('customers', '1', { state: w.state });
  assert.equal(after.what, one.what); assert.equal(after.code, one.code);
  // a request waiting for «تأكيد»: «تأكيد» as its own message among others confirms it
  const R = ['customers', 'makers', 'team'];
  const a = run('customers', 'عايز الغي الاوردر', { requests: R }); const b = run('customers', 'غيرت رأيي ومش محتاجه', { requests: R, state: a.state });
  const c = run('customers', 'تأكيد\nشكرا جدا', { requests: R, state: b.state, parts: ['تأكيد', 'شكرا جدا'] });
  assert.equal(c.what, 'req'); assert.equal(c.code, 'approval');
  // no choices waiting: the parts change nothing — the joined text is matched as one message
  const p = run('customers', 'السلام عليكم\nبكام الكرسي ده', { state: { seen: true }, parts: ['السلام عليكم', 'بكام الكرسي ده'] });
  const q = run('customers', 'السلام عليكم بكام الكرسي ده', { state: { seen: true } });
  assert.equal(p.what, q.what); assert.equal(p.item.name, 'سعر المنتج'); assert.equal(q.item.name, 'سعر المنتج');
  // one message (no parts, or one part): exactly as before
  assert.deepEqual(run('customers', '2', { state: w.state, parts: ['2'] }).item, alone.item);
});

test('2026-12-23 customers: a message without its links and files\' marks; wordless; the site\'s button — the makers and the team read as before', () => {
  const M = globalThis.IBArMatch;
  assert.equal(M.plain('بكام دي https://ibtekr.club/product/border/ [صورة]'), 'بكام دي');
  assert.deepEqual(['[صورة]', '[صورة]\n[فويس]', '؟؟', 'https://x.com/a', '👍', '[ستيكر]', '…', '3', 'تمام', '[صورة] بكام'].map(M.wordless), ['file', 'file', 'file', 'file', 'mark', 'mark', 'mark', '', '', '']);
  const all = { id: 'x', to: 'customers', on: true, kind: 'ask', el: 'products', d: 'details', modes: [] }; const gen = { r: { gen: true, kind: 'ask' }, nk: 'استفسار' }; const price = { r: { kind: 'ask' }, nk: 'بكام' };
  const L = 'استفسار https://ibtekr.club/product/a/';
  assert.equal(M.site([all], 'customers', L, gen).r.id, 'x'); assert.equal(M.site([all], 'customers', L, price), price); assert.equal(M.site([], 'customers', L, gen), gen);
  assert.equal(M.site([all], 'customers', 'https://ibtekr.club/shop/', gen), gen);
  const d = globalThis.IBArEngine.decide({ aud: 'makers', text: '[صورة]', items: [], settings: {}, now: { ms: 1e12, day: '2026-12-06', min: 720 } }); assert.notEqual(d.code, 'file');
});
