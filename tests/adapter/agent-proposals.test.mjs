// The assistant's proposals (Safwat 26 Dec — «أنا أوافق عليها عشان ياخدوا»): read through ai_proposals_list, decided through
// ai_proposal_decide, and nothing thrown — the same { ok, reason } shape the tickets adapter uses.
import test from 'node:test';
import assert from 'node:assert/strict';

// the adapter is a browser module (no export): it hangs itself on the root, and the root is what the page reads
const load = async (client) => {
  globalThis.IBSupabase = { client };
  await import('../../app/js/adapter/agent-proposals.js');
  return globalThis.IBAgentProposals;
};

test('the list is read through the RPC, and a refusal is a word not a throw', async () => {
  const rows = [{ id: 'a', status: 'pending', level: 'digest', created_at: '2026-12-27T10:00:00Z' }];
  let called = '';
  const A = await load({ rpc: async (fn) => { called = fn; return { data: rows, error: null }; } });
  assert.deepEqual(await A.list(), { ok: true, rows });
  assert.equal(called, 'ai_proposals_list');
  const B = await load({ rpc: async () => ({ data: null, error: { code: '42501' } }) });
  assert.deepEqual(await B.list(), { ok: false, reason: 'forbidden', rows: [] });
  const C = await load({ rpc: async () => { throw new Error('down'); } });
  assert.deepEqual(await C.list(), { ok: false, reason: 'network', rows: [] });
});

test('a decision is one RPC with his answer, and pressing twice is the same answer', async () => {
  const seen = [];
  const A = await load({ rpc: async (fn, args) => { seen.push([fn, args]); return { data: 'approved', error: null }; } });
  assert.deepEqual(await A.decide('p1', true), { ok: true, status: 'approved' });
  assert.deepEqual(seen[0], ['ai_proposal_decide', { p_id: 'p1', p_yes: true, p_note: null }]);
  const B = await load({ rpc: async () => ({ data: 'same', error: null }) });
  assert.deepEqual(await B.decide('p1', false), { ok: true, status: 'same', same: true });
  const C = await load({ rpc: async () => ({ data: null, error: { code: 'P0002' } }) });
  assert.deepEqual(await C.decide('nope', true), { ok: false, reason: 'notfound' });
  assert.deepEqual(await C.decide('', true), { ok: false, reason: 'notfound' }, 'no id, no call');
});

test('what waits is what is shown: pending and approved, the urgent first, the newest first', async () => {
  const A = await load({ rpc: async () => ({ data: [], error: null }) });
  const rows = [{ id: 1, status: 'pending', level: 'digest', created_at: '2026-12-27T09:00:00Z' },
    { id: 2, status: 'pending', level: 'hot', created_at: '2026-12-27T08:00:00Z' },
    { id: 3, status: 'done', level: 'hot', created_at: '2026-12-27T10:00:00Z' },
    { id: 4, status: 'rejected', level: 'digest', created_at: '2026-12-27T11:00:00Z' },
    { id: 5, status: 'pending', level: 'digest', created_at: '2026-12-27T12:00:00Z' }];
  assert.deepEqual(A.pendingOf(rows).map((r) => r.id), [2, 5, 1]);
  assert.deepEqual(A.pendingOf(null), []);
  assert.deepEqual([A.statusWord('pending'), A.statusWord('done'), A.statusWord('failed'), A.statusWord('expired')],
    ['مستني موافقتك', 'اتنفذ', 'مش قادر ينفذ', 'انتهى']);
  assert.deepEqual([A.levelWord('hot'), A.levelWord('digest')], ['مستعجل', 'في التجميعة']);
});

test('«موافق» opens the popup filled and writes nothing; «طبّق» is the one press that writes', async () => {
  let rpc = ''; let invoked = null;
  const client = {
    rpc: async (fn) => { rpc = fn; return { data: 'approved', error: null }; },
    functions: { invoke: async (name, opts) => { invoked = { name, opts }; return { data: { ok: true, status: 200 }, error: null }; } },
  };
  const A = await load(client);
  // approving is the row's decision only — the function is not touched
  assert.deepEqual(await A.decide('p1', true), { ok: true, status: 'approved' });
  assert.equal(rpc, 'ai_proposal_decide');
  assert.equal(invoked, null);
  // the popup's words come from the row itself
  const pv = A.previewOf({ title: 'عنوان صفحة «كراسي»', entity_type: 'page', entity_id: 'https://x/y', why: 'العنوان طويل',
    change: { title: 'كراسي خشب مصري', description: 'وصف', links: ['a', 'b'] } });
  assert.deepEqual(pv.lines.map((l) => l.field), ['title', 'description', 'links']);
  assert.equal(pv.lines[0].value, 'كراسي خشب مصري');
  assert.match(pv.where, /page/);
  // and the write is its own press, through settings-admin
  assert.deepEqual(await A.apply('p1'), { ok: true, status: 200, error: '' });
  assert.equal(invoked.name, 'settings-admin');
  assert.deepEqual(invoked.opts.body, { action: 'proposal_apply', id: 'p1' });
  // a refusal is the server's own word, not a throw
  const B = await load({ functions: { invoke: async () => ({ data: { error: 'push_off' }, error: null }) } });
  assert.deepEqual(await B.apply('p1'), { ok: false, reason: 'push_off' });
});
