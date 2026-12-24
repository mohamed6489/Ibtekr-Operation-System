import { test } from 'node:test'; import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
// Safwat 6 Dec — «الرد الآلي» in the notifications (docs/superpowers/plans/2026-12-06-autoreply-alerts.md): 0224's default rules are the
// catalogue's element `autoreply` state for state — its sub-sections = the types' names, a rule's name = its state's label, its minutes
// = the state's number, its visibility = what its importance asks for (showOf), never on a timed state as «لحظي», and the bell only.
const SQL = readFileSync(new URL('../../supabase/migrations/0224_autoreply_alerts.sql', import.meta.url), 'utf8');
// 0301 names one of them again (24 Dec — «Claude رد على محادثة»): the rule as it stands after it
const RENAME = /update public\.notif_rules set name = '([^']+)' where element = 'autoreply' and type = '(\w+)' and state = '(\w+)' and name = '([^']+)';/.exec(readFileSync(new URL('../../supabase/migrations/0301_ar_brain.sql', import.meta.url), 'utf8'));
const nameNow = (r) => (RENAME && r.type === RENAME[2] && r.state === RENAME[3] && r.name === RENAME[4] ? RENAME[1] : r.name);
const RULE = /perform pg_temp\.ar_rule\('(\w+)',\s*'([^']+)',\s*'(\w+)',\s*'([^']+)',\s*'(\w+)',\s*(\d+),\s*(true|false),\s*'(\d\d:\d\d)',\s*(null|\d+),\s*(ap|cs)\);/g;
const rows = [...SQL.matchAll(RULE)].map((m) => ({ type: m[1], sub: m[2], state: m[3], name: m[4], show: m[5], hours: Number(m[6]), instant: m[7] === 'true', at: m[8],
  param: m[9] === 'null' ? null : Number(m[9]), roles: m[10] }));

test('0224: one default rule for every state of «الرد الآلي», each on its type\'s sub-section with the state\'s own name and number', async () => {
  await import('../../app/js/pages/notif-catalog.js'); const C = globalThis.IBNotifCatalog;
  const el = C.el('autoreply'); assert.ok(el, 'the element');
  const want = el.types.flatMap((t) => t.states.map((s) => t.id + '.' + s.id)).sort();
  assert.deepEqual(rows.map((r) => r.type + '.' + r.state).sort(), want);
  assert.equal(rows.length, 19);
  assert.ok(RENAME && rows.some((r) => nameNow(r) !== r.name), '0301 renames the rule 0224 wrote');
  for (const r of rows) {
    const t = C.typeOf('autoreply', r.type); const s = C.stateOf('autoreply', r.type, r.state);
    assert.equal(r.sub, t.label, r.state + ': its sub-section is its type'); assert.equal(nameNow(r), s.label, r.state + ': its name is its state');
    assert.equal(r.param, s.param ? s.param.def : null, r.state + ': its number');
    const rule = { element: 'autoreply', type: r.type, state: r.state };
    assert.deepEqual({ show: r.show, hours: r.hours }, C.showOf(C.levelOf(rule), C.kindOf(rule)), r.state + ': the visibility from its importance');
    assert.equal(r.roles, r.type === 'approvals' ? 'ap' : 'cs', r.state + ': its recipients');
    assert.equal(r.instant, r.state !== 'pending', r.state + ': «لحظي»');
    if (!r.instant) assert.equal(r.at, '10:00');
  }
  // the bell only — no e-mail, no WhatsApp (Safwat 3 Dec); the four roles of «مستني موافقة», two for the rest
  assert.match(SQL, /'\{bell\}', true,/); assert.doesNotMatch(SQL, /'email'|'whatsapp'/);
  assert.match(SQL, /ap constant text\[\] := array\['admin', 'cs', 'ops', 'vendors_followup'\]/); assert.match(SQL, /cs constant text\[\] := array\['admin', 'cs'\]/);
});
