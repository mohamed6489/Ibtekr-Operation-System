import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import seed from '../../tools/autoreply-proto/seed.mjs';

// «الرد الآلي» — a closed chat starts over (Safwat 19 Dec — docs/superpowers/plans/2026-12-19-autoreply-close.md). The rule is the
// engine's (`open === false`); on the live road a new message opens the chat before the engine reads it, so 0264's trigger applies
// it at the closing itself: it takes the flags out of the chat's ar_states row (supabase/tests/rls_ar_close.sql runs the trigger).
// The two name one list of flags, and a flag that is not there is the engine's start.
await import(new URL('../../supabase/functions/_shared/ar-match.js', import.meta.url).href);
await import(new URL('../../supabase/functions/_shared/ar-engine.js', import.meta.url).href);
const E = globalThis.IBArEngine;
const read = (p) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const itemOf = (row) => { const s = row.spec || {}; return Object.assign({}, s, { id: row.id, to: row.aud, kind: row.kind, name: row.name, on: row.active !== false }); };
const ITEMS = seed.items.map(itemOf); const S = seed.settings;
const DAY = { ms: Date.parse('2026-12-19T10:00:00Z'), day: '2026-12-19', min: 12 * 60 }; // noon in Cairo — inside the hours
const run = (text, o) => E.decide(Object.assign({ aud: 'makers', text, items: ITEMS, settings: S, now: DAY, level: 'employee', role: 'cs', open: true }, o || {}));

// the engine's two lines as JSON: what a closed chat starts over, and the start of every flag
const objectOf = (src) => JSON.parse(src.replace(/''/g, '""').replace(/(\w+):/g, '"$1":'));
const engine = read('supabase/functions/_shared/ar-engine.js');
const engineReset = () => { const m = /if \(x\.open === false\) st = Object\.assign\(st, (\{[^}]*\})\);/.exec(engine); assert.ok(m, 'the engine keeps its closed-chat line'); return objectOf(m[1]); };
const engineStart = () => { const m = /let st = Object\.assign\((\{.*?\}), x\.state \|\| \{\}\);/.exec(engine); assert.ok(m, 'the engine keeps its line of starts'); return objectOf(m[1]); };
const without = (o, keys) => Object.fromEntries(Object.entries(o).filter(([k]) => !keys.includes(k)));

test('the flags a closing starts over: 0264 (the trigger and the one-off) and the engine name the same four, and gone = the start', () => {
  const sql = read('supabase/migrations/0264_ar_close_resets.sql');
  const lists = [...sql.matchAll(/set flags = s\.flags - '\{([^}']*)\}'::text\[\]/g)].map((m) => m[1].split(',').map((k) => k.trim()).sort());
  assert.equal(lists.length, 2, 'the trigger and the one-off');
  const reset = engineReset(); const start = engineStart();
  const keys = Object.keys(reset).sort();
  assert.deepEqual(keys, ['choices', 'handed', 'handedAt', 'menu']);
  for (const got of lists) assert.deepEqual(got, keys);
  // the trigger takes the flags out; the engine reads a flag that is not there as its start — the value its own rule sets
  for (const k of keys) assert.deepEqual(start[k], reset[k], k);
  // only the step into «اتحلت», whoever makes it
  assert.match(sql, /after update on public\.cs_conversations\s+for each row when \(new\.status = 'اتحلت' and old\.status is distinct from 'اتحلت'\)/);
});

test('a chat handed to the team: quiet while it is open; once closed (the four gone) the next message is answered', () => {
  const handed = { seen: true, menu: true, handed: true, handedAt: DAY.ms - 12 * 86400000, choices: [{ label: 'أسأل عن حاجة', to: 'menu:ask' }], upTo: { at: '2026-12-19T09:00:00Z', id: 'm1' } };
  // nobody of the team answered in it: quiet, however long ago the handoff was
  assert.deepEqual([run('السلام عليكم', { state: handed }).what, run('السلام عليكم', { state: handed }).code], ['hold', 'handed']);
  // what the trigger leaves in ar_states at the closing — the chat is open again by the time the engine reads it
  const closed = without(handed, Object.keys(engineReset()));
  assert.deepEqual(Object.keys(closed).sort(), ['seen', 'upTo']);
  const r = run('السلام عليكم', { state: closed });
  assert.equal(r.what, 'reply'); assert.equal(r.item.name, 'رد ترحيبي'); assert.equal(r.state.handed, false);
  assert.deepEqual(r.state.upTo, handed.upTo); // the rest of the state is kept
  // the same answer as the engine's own rule on a chat it is given closed
  const own = run('السلام عليكم', { state: handed, open: false });
  assert.equal(own.what, r.what); assert.equal(own.item.name, r.item.name); assert.deepEqual(own.state, r.state);
});
