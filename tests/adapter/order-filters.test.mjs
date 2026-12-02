import { test } from 'node:test'; import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs'; import { runInNewContext } from 'node:vm';
// order-filters.js (Safwat 2 Dec — «اقدر اضيف فلتر سريع و اعدل اللي موجودين او امسحهم … لو من الادارة اقدر اضيفه ليا لوحدي او لدور معين
// او كل الاعضاء» — docs/superpowers/plans/2026-12-02-order-quick-filters.md): the four defaults built from the filter's own conditions,
// who sees what, who may change what, and where each one is written (the admin's shared list in the public settings row «quick»,
// a member's own in user_prefs «orders.filters»).
const src = readFileSync(new URL('../../app/js/adapter/order-filters.js', import.meta.url), 'utf8');
const page = readFileSync(new URL('../../app/js/blocks/29-orders-app.js', import.meta.url), 'utf8');
const plain = (v) => JSON.parse(JSON.stringify(v));

// a member, the public settings row, his own copy of it (the admin) and his preferences — as the adapters hold them
function load({ role = 'ops', extra = [], shared, prefs, saveAnswer, prefAnswer } = {}) {
  const events = []; const saves = []; const sets = [];
  const row = { quick: shared === undefined ? {} : { orderFilters: shared } }; const own = { quick: plain(row.quick) }; const cache = new Map();
  if (prefs !== undefined) cache.set('orders.filters', prefs);
  const admin = role === 'admin';
  const window = {
    IBDirectory: { me: () => ({ id: 'u1', role_id: role, extra_roles: extra, status: 'active' }),
      roles: () => [{ id: 'admin', name: 'الإدارة' }, { id: 'ops', name: 'العمليات والشحن' }, { id: 'cs', name: 'خدمة العملاء' }, { id: 'old', name: 'قديم', hidden: true }] },
    IBSettings: { data: { loaded: admin }, section: (n) => own[n] || {}, public: () => row, ensure: async () => ({ ok: true }), loadPublic: async () => { row.quick = plain(own.quick); return row; },
      save: async (name, patch) => { saves.push({ name, patch: plain(patch) }); if (saveAnswer) return saveAnswer; own[name] = Object.assign({}, own[name], plain(patch)); return { ok: true }; } },
    IBPrefs: { get: (k) => (cache.has(k) ? cache.get(k) : null), set: async (k, v) => { sets.push({ k, v: plain(v) }); if (prefAnswer) return prefAnswer; cache.set(k, plain(v)); return { ok: true }; } },
  };
  const document = { dispatchEvent: (e) => { events.push(e.type); } };
  class CustomEvent { constructor(type) { this.type = type; } }
  runInNewContext(src, { window, document, CustomEvent, Date, Math, JSON, Object, Array, String, Promise, Number });
  return { F: window.IBOrderFilters, saves, sets, events, row, cache };
}
const cond = (f, v, op = 'eq') => ({ f, op, v });
const names = (L) => Array.from(L, (x) => x.name); // (an array of this realm — the adapter's own come from the sandbox's)

test('the four defaults: his names, in his order, for every member — each built from the conditions the filter itself offers', () => {
  const { F } = load();
  assert.deepEqual(names(F.DEFAULTS), ['أوردرات فردية متأخرة', 'أوردرات جماعية متأخرة', 'أوردرات فردية', 'أوردرات غير مؤكدة']);
  assert.ok(F.DEFAULTS.every((d) => d.scope === 'all'));
  const late = { op: 'or', items: [cond('deliv', 'متأخر'), cond('deliv', 'قابل للتأخير')] };
  assert.deepEqual(plain(F.DEFAULTS[0].fb), { op: 'and', items: [cond('mk', 'فردي (مبتكر واحد)'), late] }); // one maker, late or about to be
  assert.deepEqual(plain(F.DEFAULTS[1].fb), { op: 'and', items: [cond('mk', 'جماعي (أكتر من مبتكر)'), late] });
  assert.deepEqual(plain(F.DEFAULTS[2].fb), { op: 'and', items: [cond('mk', 'فردي (مبتكر واحد)'), { op: 'or', items: [cond('cf', 'مؤكد بعربون'), cond('cf', 'مؤكد بدون عربون')] }] }); // one maker, confirmed
  assert.deepEqual(plain(F.DEFAULTS[3].fb), { op: 'and', items: [cond('cf', 'غير مؤكد'), { op: 'or', items: [cond('mk', 'فردي (مبتكر واحد)'), cond('mk', 'جماعي (أكتر من مبتكر)')] }] });
  // every field and value is one the page's builder shows and tests by the same words
  const hidden = /var FB_HIDE=\{([^}]*)\}/.exec(page)[1];
  for (const d of F.DEFAULTS) for (const f of F.fields(d.fb)) { assert.ok(page.includes("['" + f + "','"), 'the builder has the field ' + f); assert.ok(!new RegExp('\\b' + f + ':1').test(hidden), f + ' is a field the builder shows'); }
  assert.ok(page.includes("var MKV=['" + F.MK_ONE + "','" + F.MK_MANY + "']"), 'the makers\' count values are the builder\'s');
  assert.ok(page.includes("var DLAB={ok:'غير متأخر',risk:'قابل للتأخير',late:'متأخر'}"), 'the delivery states are the builder\'s');
  for (const v of ['مؤكد بعربون', 'مؤكد بدون عربون', 'غير مؤكد']) assert.ok(readFileSync(new URL('../../supabase/migrations/0007_orders.sql', import.meta.url), 'utf8').includes("'" + v + "'"), v + ' is a confirmation status');
});

test('who sees what: everyone the shared ones for all, a role\'s to its members (primary or extra) and the admin, a member\'s own to him alone', () => {
  const shared = [{ id: 's-all', name: 'للكل', scope: 'all', fb: { op: 'and', items: [cond('st', 'جاري التنفيذ')] } },
    { id: 's-cs', name: 'لخدمة العملاء', scope: 'role', role: 'cs', fb: { op: 'and', items: [cond('cf', 'غير مؤكد')] } }];
  const mine = [{ id: 'm-1', name: 'بتاعي', fb: { op: 'and', items: [cond('tot', '', 'pos')] } }];
  const ops = load({ role: 'ops', shared, prefs: mine }).F;
  assert.deepEqual(names(ops.list()), ['للكل', 'بتاعي']);
  assert.deepEqual(Array.from(ops.list(), (x) => x.edit), [false, true]); // the shared one is the admin's to change
  assert.deepEqual(names(load({ role: 'cs', shared }).F.list()), ['للكل', 'لخدمة العملاء']);
  assert.deepEqual(names(load({ role: 'ops', extra: ['cs'], shared }).F.list()), ['للكل', 'لخدمة العملاء']);
  const adm = load({ role: 'admin', shared, prefs: mine }).F;
  assert.deepEqual(names(adm.list()), ['للكل', 'لخدمة العملاء', 'بتاعي']);
  assert.ok(adm.list().every((x) => x.edit));
  assert.equal(adm.scopeText(adm.get('s-cs')), 'لدور «خدمة العملاء»'); assert.equal(adm.scopeText(adm.get('s-all')), 'لكل الأعضاء'); assert.equal(adm.scopeText(adm.get('m-1')), 'ليك انت بس');
  // the scopes a member may pick, and the roles the admin picks from (no hidden role)
  assert.deepEqual(plain(ops.scopes()), [['me', 'ليا لوحدي']]);
  assert.deepEqual(plain(adm.scopes()), [['me', 'ليا لوحدي'], ['role', 'دور معين'], ['all', 'كل الأعضاء']]);
  assert.deepEqual(Array.from(adm.roles(), (r) => r.id), ['admin', 'ops', 'cs']);
});

test('nothing written yet = the four defaults; an empty list the admin left is an empty list; a filter «فلاتري المحفوظة» held is the member\'s quick filter', () => {
  assert.deepEqual(names(load().F.list()), ['أوردرات فردية متأخرة', 'أوردرات جماعية متأخرة', 'أوردرات فردية', 'أوردرات غير مؤكدة']);
  assert.equal(load().F.written(), false);
  const none = load({ shared: [] }).F; assert.equal(none.list().length, 0); assert.equal(none.written(), true);
  const old = load({ shared: [], prefs: [{ name: 'أوردرات بأكتر من مبتكر', fb: { op: 'and', items: [{ f: 'makers', op: 'gt', v: '1', q: 'multi' }] } }, { name: '', fb: { op: 'and', items: [] } }, null] }).F;
  const L = old.list(); assert.equal(L.length, 1); assert.equal(L[0].name, 'أوردرات بأكتر من مبتكر'); assert.equal(L[0].scope, 'me'); assert.match(L[0].id, /^m-[a-z0-9]+$/);
  assert.deepEqual(plain(L[0].fb), { op: 'and', items: [{ f: 'makers', op: 'gt', v: '1' }] }); // the mark of a filter in use is never part of a saved one
});

test('clean: a tree\'s shape and size only — no field or condition word that is not one, three levels, twenty a group, forty in all', () => {
  const { F } = load();
  assert.equal(F.clean(null), null); assert.equal(F.clean({ op: 'and', items: [] }), null); assert.equal(F.clean({ items: [{ f: 'DROP TABLE', op: 'eq', v: 'x' }] }), null);
  assert.deepEqual(plain(F.clean({ op: 'nope', items: [{ f: 'st', op: 'eq', v: 5, extra: 1 }, { f: 'x y', op: 'eq' }, { op: 'or', items: [] }] })), { op: 'and', items: [{ f: 'st', op: 'eq', v: '5' }] });
  const deep = { op: 'and', items: [{ op: 'or', items: [{ op: 'and', items: [{ op: 'or', items: [cond('st', 'a')] }, cond('st', 'b')] }] }] };
  assert.deepEqual(plain(F.clean(deep)), { op: 'and', items: [{ op: 'or', items: [{ op: 'and', items: [cond('st', 'b')] }] }] }); // the fourth level is dropped
  assert.equal(F.clean({ op: 'and', items: Array.from({ length: 30 }, () => cond('st', 'x')) }).items.length, 20);
  const wide = { op: 'and', items: Array.from({ length: 5 }, () => ({ op: 'or', items: Array.from({ length: 20 }, () => cond('st', 'x')) })) };
  let n = 0; (function walk(g) { g.items.forEach((it) => (it.items ? walk(it) : (n += 1))); })(F.clean(wide)); assert.equal(n, 40);
  assert.equal(F.clean({ op: 'and', items: [cond('note', 'x'.repeat(500))] }).items[0].v.length, 120);
  assert.equal(F.cleanName('  <b>اسم</b>\n  طويل ' + 'ا'.repeat(60)).length, 30); assert.equal(F.cleanName(' <i> '), 'i');
});

test('a member who is not the admin saves for himself, whatever he asks — in his preferences, never the settings row', async () => {
  const { F, saves, sets, events } = load({ role: 'ops' });
  const r = await F.save({ name: 'معلّقة', scope: 'all', role: 'cs', fb: { op: 'and', items: [cond('st', 'معلّق')] } });
  assert.equal(r.ok, true); assert.match(r.id, /^m-/); assert.equal(saves.length, 0);
  assert.deepEqual(sets.map((x) => x.k), ['orders.filters']); assert.deepEqual(sets[0].v, [{ id: r.id, name: 'معلّقة', fb: { op: 'and', items: [cond('st', 'معلّق')] } }]);
  assert.deepEqual(names(F.list()), ['أوردرات فردية متأخرة', 'أوردرات جماعية متأخرة', 'أوردرات فردية', 'أوردرات غير مؤكدة', 'معلّقة']);
  assert.deepEqual(Array.from(events), ['ib:order-filters']);
  // he cannot change or delete a shared one
  assert.equal((await F.save({ id: 'd-single', name: 'غيّرتها', fb: { op: 'and', items: [cond('st', 'x')] } })).reason, 'forbidden');
  assert.equal((await F.remove('d-single')).reason, 'forbidden'); assert.equal(saves.length, 0);
  // his own: renamed, its conditions changed, deleted
  assert.equal((await F.save({ id: r.id, name: 'معلّقة ومتأخرة', fb: { op: 'or', items: [cond('st', 'معلّق'), cond('deliv', 'متأخر')] } })).ok, true);
  assert.deepEqual(plain(F.get(r.id).fb), { op: 'or', items: [cond('st', 'معلّق'), cond('deliv', 'متأخر')] });
  assert.equal((await F.remove(r.id)).ok, true); assert.equal(F.get(r.id), null); assert.deepEqual(sets[sets.length - 1].v, []);
});

test('the admin: for himself, a role or everyone; his first change writes the whole shared list — a default he edits or deletes stays so', async () => {
  const { F, saves, sets } = load({ role: 'admin' });
  const cs = await F.save({ name: 'مستنيين الرد', scope: 'role', role: 'cs', fb: { op: 'and', items: [cond('cf', 'في انتظار الرد')] } });
  assert.equal(cs.ok, true); assert.match(cs.id, /^s-/); assert.equal(sets.length, 0);
  assert.equal(saves.length, 1); assert.equal(saves[0].name, 'quick');
  assert.deepEqual(saves[0].patch.orderFilters.map((x) => [x.id, x.scope, x.role]), [['d-single-late', 'all', undefined], ['d-multi-late', 'all', undefined], ['d-single', 'all', undefined], ['d-unconfirmed', 'all', undefined], [cs.id, 'role', 'cs']]);
  assert.equal(F.written(), true);
  // a default renamed and its conditions changed
  assert.equal((await F.save({ id: 'd-single', name: 'الفردية المؤكدة', scope: 'all', fb: { op: 'and', items: [cond('mk', F.MK_ONE), cond('cf', 'مؤكد بعربون')] } })).ok, true);
  assert.equal(F.get('d-single').name, 'الفردية المؤكدة');
  // a default deleted: gone for good (the list is the admin's own now)
  assert.equal((await F.remove('d-multi-late')).ok, true);
  assert.deepEqual(names(F.list()), ['أوردرات فردية متأخرة', 'الفردية المؤكدة', 'أوردرات غير مؤكدة', 'مستنيين الرد']);
  // for himself: his preferences; then moved to everyone: out of his own, into the shared list — one copy
  const me = await F.save({ name: 'ليا', scope: 'me', fb: { op: 'and', items: [cond('tot', '', 'pos')] } });
  assert.match(me.id, /^m-/); assert.equal(sets.length, 1); assert.equal(F.get(me.id).scope, 'me');
  assert.equal((await F.save({ id: me.id, name: 'ليا', scope: 'all', fb: F.get(me.id).fb })).ok, true);
  assert.equal(F.get(me.id).scope, 'all'); assert.equal(F.mine().length, 0); assert.equal(F.list().filter((x) => x.name === 'ليا').length, 1);
  // … and a shared one made his own
  assert.equal((await F.save({ id: cs.id, name: 'مستنيين الرد', scope: 'me', fb: F.get(cs.id).fb })).ok, true);
  assert.equal(F.get(cs.id).scope, 'me'); assert.ok(!F.shared().some((x) => x.id === cs.id));
});

test('what is refused: no name, no condition, a role\'s filter with no role, a name already there, one that is gone, a full list, a row that changed', async () => {
  const fb = { op: 'and', items: [cond('st', 'معلّق')] };
  const { F } = load({ role: 'admin' });
  assert.equal((await F.save({ name: '  ', fb })).reason, 'name');
  assert.equal((await F.save({ name: 'x', fb: { op: 'and', items: [] } })).reason, 'empty');
  assert.equal((await F.save({ name: 'x', scope: 'role', role: '', fb })).reason, 'role');
  assert.equal((await F.save({ name: 'أوردرات فردية', scope: 'me', fb })).reason, 'exists'); // among all he sees
  assert.equal((await F.save({ id: 's-gone', name: 'x', fb })).reason, 'missing'); assert.equal((await F.remove('s-gone')).reason, 'missing');
  const full = load({ role: 'ops', prefs: Array.from({ length: 20 }, (_, i) => ({ id: 'm-' + i, name: 'ف' + i, fb })) }).F;
  const r = await full.save({ name: 'واحد كمان', fb }); assert.equal(r.reason, 'full'); assert.match(r.message, /امسح واحد الأول/);
  const stale = load({ role: 'admin', saveAnswer: { ok: false, reason: 'stale' } }).F;
  const s = await stale.save({ name: 'جديد', scope: 'all', fb }); assert.equal(s.ok, false); assert.equal(s.reason, 'stale'); assert.match(s.message, /اتغيّرت من شوية/);
  const off = load({ role: 'ops', prefAnswer: { ok: false } }).F;
  assert.equal((await off.save({ name: 'جديد', fb })).reason, 'network');
});
