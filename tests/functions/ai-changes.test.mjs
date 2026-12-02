// Safwat 1 Dec — «كل تنبيهات التحديث تبقى عند المدير العام يعني تيجي من خلاله» (docs/superpowers/plans/2026-12-02-ai-alerts.md): what changed
// in the assistants' own setup between two looks of the engine — a rule (written, or one that runs by itself), a skill or an assistant
// added, edited or deleted — is a note of the general manager each.
import test from 'node:test';
import assert from 'node:assert/strict';
import { GROUP_MAX, MANAGER, SNAP_V, diff, hash, notesOf, snapshotOf } from '../../supabase/functions/_shared/ai-changes.js';
import { shippedRules } from '../../supabase/functions/_shared/agent-rules.js';

const A = (id, o) => ({ id, name: id + ' الذكي', icon: 'sparkle', perm: 'tickets.view', sees: ['orders', 'tickets'], role: 'الإدارة', about: '', intro: 'أهلا', instructions: 'ساعد الفريق', suggestions: ['ملخص اليوم'], access: null, archived_at: null, ...o });
const K = (kind, title, o) => ({ id: 1, kind, section: 'البراند', title, body: 'نص القاعدة السري جدًا', agents: [], def_key: null, sort: 0, ...o });
const SRC = (o) => ({ agents: [A('manager'), A('stock'), A('designer')], kb: [K('rules', 'اللهجة مصري'), K('skills', 'كتابة كابشن')], ai: {}, single: false, ...o });
const names = (L) => L.map((e) => e.what + ':' + e.op + ':' + e.title);

test('the first look keeps the snapshot and says nothing; a table that was not read is not compared', () => {
  const s = snapshotOf(SRC());
  assert.equal(s.v, SNAP_V); assert.deepEqual(diff(null, s), []); assert.deepEqual(diff({}, s), []); assert.deepEqual(diff({ v: 0, agents: {} }, s), []);
  assert.equal(snapshotOf(null), null); assert.equal(snapshotOf({ agents: null, kb: [] }), null); assert.equal(snapshotOf({ agents: [], kb: [] }), null); assert.equal(snapshotOf({ agents: [A('manager')], kb: null }), null);
  assert.deepEqual(diff(s, snapshotOf(SRC())), [], 'the same setup twice = nothing');
});

test('the snapshot holds names and hashes — never a rule\'s text or an assistant\'s instructions', () => {
  const s = JSON.stringify(snapshotOf(SRC()));
  assert.equal(s.includes('نص القاعدة السري'), false); assert.equal(s.includes('ساعد الفريق'), false); assert.equal(s.includes('ملخص اليوم'), false);
  assert.equal(s.includes('اللهجة مصري'), true, 'the title names the change');
  assert.notEqual(hash('a'), hash('b')); assert.equal(hash('قاعدة'), hash('قاعدة'));
});

test('an assistant: added · edited (what changed, by its word) · archived = «حذف» · back from the archive = «إضافة»', () => {
  const s0 = snapshotOf(SRC());
  const add = diff(s0, snapshotOf(SRC({ agents: SRC().agents.concat([A('c_1', { name: 'مساعد المبيعات' })]) })));
  assert.deepEqual(names(add), ['agent:add:مساعد جديد: مساعد المبيعات']);
  const ed = diff(s0, snapshotOf(SRC({ agents: [A('manager'), A('stock', { name: 'التشغيل', instructions: 'تعليمات تانية', sort: 99 }), A('designer')] })));
  assert.equal(ed.length, 1); assert.equal(ed[0].what + ':' + ed[0].op, 'agent:edit'); assert.equal(ed[0].title, 'مساعد اتعدّل: التشغيل');
  assert.match(ed[0].body, /الاسم · التعليمات/); assert.equal(ed[0].body.includes('تعليمات تانية'), false, 'the words of what changed, never its text');
  assert.deepEqual(diff(s0, snapshotOf(SRC({ agents: [A('manager', { sort: 5, updated_at: 'x' }), A('stock'), A('designer')] }))), [], 'the order alone is no edit');
  const arch = snapshotOf(SRC({ agents: [A('manager'), A('stock'), A('designer', { archived_at: '2026-12-01T10:00:00Z' })] }));
  assert.deepEqual(names(diff(s0, arch)), ['agent:delete:مساعد اتأرشف: designer الذكي']);
  assert.deepEqual(names(diff(arch, s0)), ['agent:add:مساعد رجع من الأرشيف: designer الذكي']);
  assert.deepEqual(diff(arch, snapshotOf(SRC({ agents: [A('manager'), A('stock'), A('designer', { archived_at: '2026-12-01T10:00:00Z', name: 'تاني' })] }))), [], 'an archived one says nothing');
  // its own keys in the «ai» settings row (the brain, the sources, the chats' retention)
  const set = diff(s0, snapshotOf(SRC({ ai: { agents: { stock: { brain: 'openai', keep: 72 } } } })));
  assert.equal(set.length, 1); assert.match(set[0].body, /المخ الخارجي · مدة تخزين المحادثات/);
  assert.deepEqual(names(diff(s0, snapshotOf(SRC({ agents: [A('manager'), A('stock')] })))), ['agent:delete:مساعد اتمسح: designer الذكي']);
});

test('the written rules and the skills: added · edited · deleted, by the default\'s key or the title', () => {
  const s0 = snapshotOf(SRC());
  const add = diff(s0, snapshotOf(SRC({ kb: SRC().kb.concat([K('rules', 'مفيش إيموجي', { agents: ['designer'] }), K('skills', 'تحليل حملة', { section: 'الإعلانات' })]) })));
  assert.deepEqual(names(add), ['rule:add:قاعدة جديدة: مفيش إيموجي', 'skill:add:سكيل جديد: تحليل حملة']);
  assert.match(add[0].body, /للمساعد: designer الذكي/); assert.match(add[1].body, /القسم: الإعلانات · لكل المساعدين/);
  const ed = diff(s0, snapshotOf(SRC({ kb: [K('rules', 'اللهجة مصري', { body: 'نص جديد' }), K('skills', 'كتابة كابشن', { agents: ['stock'] })] })));
  assert.deepEqual(names(ed), ['rule:edit:قاعدة اتعدّلت: اللهجة مصري', 'skill:edit:سكيل اتعدّل: كتابة كابشن']); assert.equal(ed[0].body.includes('نص جديد'), false);
  assert.deepEqual(names(diff(s0, snapshotOf(SRC({ kb: [K('skills', 'كتابة كابشن')] })))), ['rule:delete:قاعدة اتمسحت: اللهجة مصري']);
  assert.deepEqual(diff(s0, snapshotOf(SRC({ kb: [K('skills', 'كتابة كابشن', { id: 9, sort: 4 }), K('rules', 'اللهجة مصري', { id: 8, sort: 7 })] }))), [], 'new ids and another order (the list is saved whole) = nothing');
  // a default keeps its key through a new title = an edit; the admin's own item under another title = a delete and an add
  const d0 = snapshotOf(SRC({ kb: [K('rules', 'قاعدة النظام', { def_key: 'brand.tone' }), K('rules', 'بتاعتي')] }));
  assert.deepEqual(names(diff(d0, snapshotOf(SRC({ kb: [K('rules', 'اسم جديد', { def_key: 'brand.tone' }), K('rules', 'بتاعتي')] })))), ['rule:edit:قاعدة اتعدّلت: اسم جديد']);
  assert.deepEqual(names(diff(d0, snapshotOf(SRC({ kb: [K('rules', 'قاعدة النظام', { def_key: 'brand.tone' }), K('rules', 'بتاعتي بعد التعديل')] })))).sort(), ['rule:add:قاعدة جديدة: بتاعتي بعد التعديل', 'rule:delete:قاعدة اتمسحت: بتاعتي']);
  // two items of one title are two keys
  const two = snapshotOf(SRC({ kb: [K('rules', 'مكرر'), K('rules', 'مكرر', { body: 'تاني' })] }));
  assert.equal(Object.keys(two.kb.rules).length, 2);
  assert.deepEqual(names(diff(two, snapshotOf(SRC({ kb: [K('rules', 'مكرر')] })))), ['rule:delete:قاعدة اتمسحت: مكرر']);
});

test('the rules that run by themselves: the admin\'s own list — added · edited · switched · deleted; a shipped list that changed with the code is no one\'s edit', () => {
  const ship = shippedRules('stock', {}); assert.ok(ship.length >= 2, 'the operations assistant ships with rules');
  const own = (L) => SRC({ ai: { agents: { stock: { rules: L } } } });
  const s0 = snapshotOf(SRC()); assert.equal(s0.auto.stock.own, 0); assert.equal(Object.keys(s0.auto.stock.rules).length, ship.length);
  // the first edit of the admin: the list in force before it was the shipped one
  const first = diff(s0, snapshotOf(own(ship.concat([{ id: 'r1', metric: 'returns_waiting', op: 'gte', value: 4, kind: 'alert', on: true }]))));
  assert.equal(first.length, 1); assert.equal(first[0].what + ':' + first[0].op, 'rule:add'); assert.match(first[0].title, /^قاعدة تلقائية جديدة عند «stock الذكي»: /);
  const s1 = snapshotOf(own(ship));
  const ed = diff(s1, snapshotOf(own(ship.map((r, i) => (i === 0 ? { ...r, value: r.value + 5 } : r)))));
  assert.equal(ed.length, 1); assert.equal(ed[0].op, 'edit'); assert.match(ed[0].title, /^قاعدة تلقائية اتعدّلت عند «stock الذكي»/); assert.match(ed[0].body, /كانت «.+» وبقت «.+»/);
  const off = diff(s1, snapshotOf(own(ship.map((r, i) => (i === 0 ? { ...r, on: false } : r)))));
  assert.equal(off.length, 1); assert.equal(off[0].op, 'edit'); assert.match(off[0].title, /^قاعدة تلقائية اتوقفت عند/);
  assert.match(diff(snapshotOf(own(ship.map((r, i) => (i === 0 ? { ...r, on: false } : r)))), s1)[0].title, /^قاعدة تلقائية اشتغلت عند/);
  const del = diff(s1, snapshotOf(own(ship.slice(1))));
  assert.equal(del.length, 1); assert.equal(del[0].what + ':' + del[0].op, 'rule:delete'); assert.match(del[0].title, /^قاعدة تلقائية اتمسحت عند/);
  // «رجّع الافتراضي»: the admin's list gone — told against what was in force
  assert.equal(diff(snapshotOf(own(ship.slice(1))), s0).length, 1);
  // the shipped list in both looks (the code's own change), another kind of store, an assistant archived: nothing of the rules
  const s2 = JSON.parse(JSON.stringify(s0)); delete s2.auto.stock.rules[ship[0].id];
  assert.deepEqual(diff(s2, s0), []);
  assert.deepEqual(diff(s1, snapshotOf({ ...own(ship.slice(1)), single: true })).filter((e) => e.what === 'rule'), []);
  const gone = diff(s1, snapshotOf({ ...own(ship), agents: [A('manager'), A('stock', { archived_at: '2026-12-01T10:00:00Z' }), A('designer')] }));
  assert.deepEqual(names(gone), ['agent:delete:مساعد اتأرشف: stock الذكي']);
});

test('the notes: the general manager\'s, kind «update», a ref of their own each; many of one kind in a look = one note that counts them', () => {
  const s0 = snapshotOf(SRC());
  const ev = diff(s0, snapshotOf(SRC({ agents: SRC().agents.concat([A('c_1', { name: 'مساعد المبيعات' })]), kb: SRC().kb.concat([K('rules', 'مفيش إيموجي')]) })));
  const N = notesOf(ev, '2026-12-02T09:15:00.000Z');
  assert.equal(N.length, 2); assert.ok(N.every((n) => n.agent === MANAGER && n.kind === 'update' && n.link === null));
  assert.match(N.find((n) => /^upd:agent:add:/.test(n.ref)).ref, /^upd:agent:add:[a-z0-9]+:20261202091500$/); assert.match(N.find((n) => /^upd:rule:add:/.test(n.ref)).title, /^قاعدة جديدة: مفيش إيموجي$/);
  assert.ok(N.every((n) => n.ref.length <= 120 && n.title.length >= 2 && n.title.length <= 120 && !/[<>]/.test(n.title + n.body)));
  assert.notEqual(notesOf(ev, '2026-12-02T09:30:00.000Z')[0].ref, N[0].ref, 'another look, another ref');
  // a whole list put back at once
  const many = Array.from({ length: GROUP_MAX + 3 }, (_, i) => K('rules', 'قاعدة ' + (i + 1)));
  const M = notesOf(diff(s0, snapshotOf(SRC({ kb: SRC().kb.concat(many) }))), '2026-12-02T09:15:00.000Z');
  assert.equal(M.length, 1); assert.match(M[0].ref, /^upd:rule:add:many:20261202091500$/); assert.equal(M[0].title, (GROUP_MAX + 3) + ' قواعد اتضافوا'); assert.match(M[0].body, /منهم: قاعدة 1 · قاعدة 2/); assert.match(M[0].body, /و3 غيرهم/);
  assert.deepEqual(notesOf([], 'x'), []); assert.deepEqual(notesOf(null, null), []);
  // a title with markup never reaches a note
  const bad = notesOf(diff(s0, snapshotOf(SRC({ kb: SRC().kb.concat([K('rules', 'عنوان <b>x</b>')]) }))), '2026-12-02T09:15:00.000Z');
  assert.equal(/[<>]/.test(bad[0].title + bad[0].body), false);
});

// Safwat 2 Dec (his second drawing — docs/superpowers/plans/2026-12-02-ai-alerts-2.md): «نشر / تعديل / حذف بوست» through the general manager
const PO = (id, o) => ({ id, name: 'بوست ' + id, caption: 'كابشن سري ' + id, tags: '#إبتكر', images: ['a.jpg'], kind: 'بوست', platform: 'فيسبوك', day: '2026-12-02', time: '10:00', status: 'مجدول', src: 'system', published_at: null, deleted_at: null, ...o });
test('the posts: published (a status change, or a new row published after the last look) · edited (what a member sees) · deleted — never the caption; the first look with posts says nothing', () => {
  const T0 = '2026-12-02T09:00:00.000Z';
  const s0 = snapshotOf(SRC({ posts: [PO(1), PO(2, { status: 'اتنشر', published_at: '2026-12-01T10:00:00Z' }), PO(3, { status: 'اتنشر', published_at: '2026-12-01T11:00:00Z' })], now: T0 }));
  assert.equal(JSON.stringify(s0).includes('كابشن سري'), false, 'the caption is a hash only'); assert.equal(s0.t, T0);
  assert.deepEqual(diff(snapshotOf(SRC()), s0), [], 'the look before had no posts = nothing told');
  const s1 = snapshotOf(SRC({ now: '2026-12-02T09:15:00.000Z', posts: [
    PO(1, { status: 'اتنشر', published_at: '2026-12-02T09:05:00Z' }), // published
    PO(2, { status: 'اتنشر', published_at: '2026-12-01T10:00:00Z', caption: 'كابشن جديد' }), // edited
    PO(3, { status: 'اتحذف', published_at: '2026-12-01T11:00:00Z', deleted_at: '2026-12-02T09:10:00Z' }), // deleted
    PO(4, { status: 'اتنشر', src: 'platform', name: null, kind: 'ريل', platform: 'انستجرام', published_at: '2026-12-02T09:12:00Z' }), // the platform's own, after the last look
    PO(5, { status: 'اتنشر', src: 'platform', published_at: '2026-11-20T09:00:00Z' }), // an old one coming into the window — not «published now»
    PO(6, { status: 'اتنشر', published_at: '2026-12-01T10:00:00Z', views: 999 })] })); // a new row … but its numbers only later
  const ev = diff(s0, s1);
  assert.deepEqual(names(ev), ['post:publish:اتنشر بوست «بوست 1» على فيسبوك', 'post:edit:اتعدّل بوست «بوست 2» على فيسبوك', 'post:delete:اتحذف بوست «بوست 3» على فيسبوك', 'post:publish:اتنشر ريل على انستجرام']);
  assert.match(ev[3].body, /من المنصة مباشرة/); assert.match(ev[2].body, /من على المنصة/);
  const N = notesOf(ev, '2026-12-02T09:15:00.000Z');
  assert.ok(N.every((n) => n.agent === MANAGER && n.kind === 'update' && n.link === 'marketing-publog'));
  assert.deepEqual(N.map((n) => n.ref.split(':').slice(0, 3).join(':')), ['upd:post:publish', 'upd:post:publish', 'upd:post:edit', 'upd:post:delete']);
  assert.equal(JSON.stringify(N).includes('كابشن'), false);
  // the numbers changing is no edit; a post gone from the window is no delete
  assert.deepEqual(diff(s1, snapshotOf(SRC({ now: '2026-12-02T09:30:00.000Z', posts: [PO(1, { status: 'اتنشر', published_at: '2026-12-02T09:05:00Z', views: 50, eng: 3 })] }))), []);
  // many of a kind in one look = one note that counts them
  const many = Array.from({ length: GROUP_MAX + 1 }, (_, i) => PO(100 + i));
  const pubAll = snapshotOf(SRC({ now: '2026-12-02T10:00:00.000Z', posts: many.map((p) => ({ ...p, status: 'اتنشر', published_at: '2026-12-02T09:59:00Z' })) }));
  const M = notesOf(diff(snapshotOf(SRC({ now: T0, posts: many })), pubAll), '2026-12-02T10:00:00.000Z');
  assert.equal(M.length, 1); assert.equal(M[0].title, (GROUP_MAX + 1) + ' بوستات اتنشروا'); assert.equal(M[0].link, 'marketing-publog');
});
