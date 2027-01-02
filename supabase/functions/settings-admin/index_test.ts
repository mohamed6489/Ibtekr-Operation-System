// deno-lint-ignore-file no-explicit-any
// settings-admin handler tests (phase 11, decisions 2 / 9 / 10 / 12): the admin only; a key saved to Vault and probed, its tail
// only in the answer and the field names only in the log; the site's keys tested first and saved only with confirm; a test and an
// unlink; a member suspended through the RPC and banned. The fake database of ../_test/fakes.ts plays Vault with an rpc map; a
// fake fetch answers the probes; no network.
import { assert, assertEquals, assertFalse } from 'jsr:@std/assert@1';
import { handler } from './index.ts';
import { ENV, NOW, fakeDb } from '../_test/fakes.ts';

const ADMIN = '00000000-0000-4000-8000-0000000000a1'; const MEMBER = '00000000-0000-4000-8000-0000000000a2';
type Route = { status?: number; body?: unknown };
function setup(opts: { routes?: Record<string, Route | ((init: RequestInit) => Route)>; vault?: Record<string, string>; rpcFail?: { code: string; message: string } } = {}) {
  const vault: Record<string, string> = { ...(opts.vault ?? {}) };
  const db = fakeDb({ settings: [{ section: 'integrations', data: {} }], profiles: [{ id: ADMIN, name: 'أدمن', email: 'a@x.test', phone: '01000000001', role_id: 'admin', status: 'active' }] }, {
    rpc: {
      app_secret_get: (a: any) => vault[a.p_name] ?? null,
      app_secret_set: (a: any) => { if (a.p_value === null) delete vault[a.p_name]; else vault[a.p_name] = a.p_value; return null; },
    },
  });
  const calls: Array<{ url: string; method: string; headers: Record<string, string> }> = [];
  const fetchFn = async (url: string, init: RequestInit = {}) => {
    const headers = Object.fromEntries(Object.entries((init.headers ?? {}) as Record<string, string>));
    calls.push({ url, method: String(init.method ?? 'GET'), headers });
    const key = Object.keys(opts.routes ?? {}).find((k) => url.startsWith(k));
    const r = key ? (typeof opts.routes![key] === 'function' ? (opts.routes![key] as any)(init) : opts.routes![key]) : { status: 404, body: {} };
    return new Response(JSON.stringify(r.body ?? {}), { status: r.status ?? 200, headers: { 'content-type': 'application/json' } });
  };
  const rpcCalls: any[] = []; const bans: any[] = [];
  const userDb = (jwt: string) => fakeDb({}, { rpc: { is_admin: () => jwt === 'jwt-admin', member_status_set: (a: any) => { rpcCalls.push(a); if (opts.rpcFail) throw Object.assign(new Error(opts.rpcFail.message), { code: opts.rpcFail.code }); return null; } } });
  // the fake rpc throws → mimic PostgREST's { error }
  const userDbSafe = (jwt: string) => { const d = userDb(jwt); const rpc = d.rpc; d.rpc = async (n: string, a: unknown) => { try { return await rpc(n, a); } catch (e: any) { return { data: null, error: { code: e.code, message: e.message } }; } }; return d; };
  const deps = { env: { ...ENV }, db, fetch: fetchFn as unknown as typeof fetch, now: () => NOW, userDb: userDbSafe, userId: async (jwt: string) => (jwt === 'jwt-admin' ? ADMIN : jwt === 'jwt-member' ? MEMBER : null),
    auth: { ban: async (id: string, on: boolean) => { bans.push({ id, on }); return null; } } };
  return { db, deps, vault, calls, rpcCalls, bans };
}
async function call(deps: any, body: any, jwt = 'jwt-admin') {
  const res = await handler(new Request('http://x/settings-admin', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + jwt }, body: JSON.stringify(body) }), deps);
  return { res, body: await res.json() };
}
const OPENAI_KEY = 'sk-test-' + 'a'.repeat(24) + 'z9';

Deno.test('the admin only: no token, a member, an unknown action', async () => {
  const { deps } = setup();
  assertEquals((await call(deps, { action: 'status' }, 'jwt-none')).res.status, 401);
  assertEquals((await call(deps, { action: 'status' }, 'jwt-member')).res.status, 401);
  assertEquals((await call(deps, { action: 'drop' })).res.status, 400);
});

Deno.test('secret_set: the key to Vault, the probe, the tail in the answer, the field names in the log; status lists it; unlink removes it', async () => {
  const { db, deps, vault, calls } = setup({ routes: { 'https://api.openai.com/v1/models': { status: 200, body: { data: [{ id: 'gpt-5.2' }, { id: 'gpt-5.2-mini' }] } } } });
  const { res, body } = await call(deps, { action: 'secret_set', name: 'openai', fields: { key: OPENAI_KEY } });
  assertEquals(res.status, 200, JSON.stringify(body));
  assertEquals(JSON.parse(vault.openai), { key: OPENAI_KEY });
  assertEquals(body.link.fields.key, '••••' + OPENAI_KEY.slice(-4)); assertEquals(body.link.ready, true); assertEquals(body.link.linked_by, ADMIN);
  assertEquals([body.test.ok, body.test.account], [true, '2 موديل متاح']);
  assertEquals(calls.length, 1); assertEquals(calls[0].headers.Authorization, 'Bearer ' + OPENAI_KEY);
  const txt = JSON.stringify(body) + JSON.stringify(db.rows('activity_log')) + JSON.stringify(db.rows('settings'));
  assert(!txt.includes(OPENAI_KEY), 'the key is nowhere but Vault');
  assertEquals(db.rows('activity_log').map((r: any) => [r.action, r.entity_id, r.new_value]), [['settings.integration.set', 'openai', { keys: ['key'], test: 'ok' }]]);
  const st = await call(deps, { action: 'status' });
  assertEquals(Object.keys(st.body.links).filter((k) => k !== 'woo'), ['openai']); assertEquals(st.body.links.openai.test.ok, true); assert(st.body.cards.some((c: any) => c.id === 'openai' && c.used));
  // a bad key shape is refused before Vault; an unknown name too
  assertEquals((await call(deps, { action: 'secret_set', name: 'openai', fields: { key: 'short' } })).body, { error: 'invalid', field: 'key' });
  assertEquals((await call(deps, { action: 'secret_set', name: 'sync_secret', fields: { key: 'x' } })).res.status, 400);
  assertEquals((await call(deps, { action: 'secret_set', name: 'woo', fields: {} })).res.status, 400, 'the site goes through woo_set');
  // unlink
  assertEquals((await call(deps, { action: 'secret_unlink', name: 'openai' })).body, { result: 'unlinked' });
  assertEquals(vault.openai, undefined);
  assertEquals(Object.keys((await call(deps, { action: 'status' })).body.links).filter((k) => k !== 'woo'), []); // woo = the server's secrets (0139)
});

Deno.test('a probe that fails keeps the key and says why; a platform without a probe is saved untested; a stored secret left empty stays', async () => {
  // Resend's probe is one real test email to the admin (a Sending-access key cannot list the domains): POST /emails from the stored sender
  const sent: Array<{ from: string; to: string[] }> = [];
  const { deps, vault } = setup({ routes: { 'https://api.resend.com/emails': (init: RequestInit) => { const b = JSON.parse(String(init.body)); sent.push({ from: b.from, to: b.to }); return { status: 401, body: { message: 'bad key' } }; } } });
  const r1 = await call(deps, { action: 'secret_set', name: 'resend', fields: { key: 're_' + 'k'.repeat(20), from: 'alerts@ibtekr.club' } });
  assertEquals([r1.res.status, r1.body.test.ok, r1.body.test.error, r1.body.test.step], [200, false, 'unauthorized', 'send']); assertEquals(JSON.parse(vault.resend).from, 'alerts@ibtekr.club');
  assertEquals(sent, [{ from: 'نظام إبتكر <alerts@ibtekr.club>', to: ['a@x.test'] }], 'the test email goes to the caller from the stored sender');
  const r2 = await call(deps, { action: 'secret_set', name: 'resend', fields: { key: '', from: 'x@ibtekr.club' } });
  assertEquals(r2.body, { error: 'missing', field: 'key' }, 'emptying the key empties a required field'); assertEquals(JSON.parse(vault.resend).from, 'alerts@ibtekr.club', 'nothing changed');
  const r3 = await call(deps, { action: 'secret_set', name: 'resend', fields: { from: 'x@ibtekr.club' } });
  assertEquals(JSON.parse(vault.resend), { key: 're_' + 'k'.repeat(20), from: 'x@ibtekr.club' }, 'the omitted key stays');
  const h = await call(deps, { action: 'secret_set', name: 'paymob', fields: { key: 'pm-' + 'q'.repeat(20) } });
  assertEquals([h.res.status, h.body.test, h.body.link.ready], [200, null, true], 'a platform without a probe is saved untested');
  const m = await call(deps, { action: 'secret_set', name: 'mcp_higgsfield', fields: { url: 'https://mcp.higgsfield.ai/', name: 'Higgsfield MCP' } });
  assertEquals([m.res.status, m.body.link.fields.url, m.body.link.ready], [200, 'https://mcp.higgsfield.ai', true]);
  assertEquals((await call(deps, { action: 'secret_test', name: 'gemini' })).res.status, 404);
});

Deno.test('an MCP server link (decision 4): saved to Vault, probed with initialize + tools/list, the tools kept in the test; a refused token says unauthorized', async () => {
  const { deps, vault } = setup();
  const mcp: any[] = [];
  (deps as any).mcp = (url: string, token: string | null) => ({ listTools: async () => { mcp.push({ url, token }); if (token && token.startsWith('bad')) { const { McpError } = await import('../_shared/mcp-client.ts'); throw new McpError('not_linked', 401); } return [{ name: 'generate_video', description: '' }, { name: 'jobs_wait', description: '' }]; }, callTool: async () => ({}) });
  const r = await call(deps, { action: 'secret_set', name: 'mcp_higgsfield', fields: { url: 'https://mcp.higgsfield.ai/mcp/', token: 'hf-token-12345', name: 'Higgsfield' } });
  assertEquals([r.res.status, r.body.test.ok, r.body.test.account, r.body.test.tools], [200, true, '2 أدوات', ['generate_video', 'jobs_wait']], JSON.stringify(r.body));
  assertEquals(mcp, [{ url: 'https://mcp.higgsfield.ai/mcp', token: 'hf-token-12345' }]);
  assertEquals(JSON.parse(vault.mcp_higgsfield), { url: 'https://mcp.higgsfield.ai/mcp', token: 'hf-token-12345', name: 'Higgsfield' });
  assertEquals(r.body.link.fields.token, '••••2345');
  const bad = await call(deps, { action: 'secret_set', name: 'mcp_other', fields: { url: 'https://mcp.other.test', token: 'bad-token-0000' } });
  assertEquals([bad.res.status, bad.body.test.ok, bad.body.test.error], [200, false, 'unauthorized']);
  assertEquals((await call(deps, { action: 'status' })).body.links.mcp_higgsfield.test.tools.length, 2);
});

Deno.test('woo_set: the store and the media user probed first; without confirm nothing is saved; a failed probe saves nothing; confirm saves and logs the url only', async () => {
  const CK = 'ck_' + 'a'.repeat(40), CS = 'cs_' + 'b'.repeat(40);
  const routes = {
    'https://ibtekr.club/wp-json/wc/v3/system_status': (init: RequestInit) => ((init.headers as any).Authorization === 'Basic ' + btoa(CK + ':' + CS) ? { status: 200, body: { environment: { site_url: 'https://ibtekr.club', version: '9.4.1' }, settings: { currency: 'EGP' } } } : { status: 401, body: {} }),
    'https://ibtekr.club/wp-json/wp/v2/users/me': { status: 200, body: { name: 'ops', roles: ['administrator'] } },
  };
  const { db, deps, vault, calls } = setup({ routes });
  const fields = { url: 'https://ibtekr.club/', ck: CK, cs: CS, wp_user: 'ops', wp_app_password: 'abcd efgh ijkl mnop qrst', push: true };
  const t = await call(deps, { action: 'woo_set', fields });
  assertEquals(t.res.status, 200, JSON.stringify(t.body));
  assertEquals([t.body.result, t.body.account, t.body.url], ['tested', 'https://ibtekr.club · WooCommerce 9.4.1 · EGP · ops · administrator', 'https://ibtekr.club']);
  assertEquals(vault.woo, undefined, 'nothing saved without confirm'); assertEquals(calls.length, 2);
  const bad = await call(deps, { action: 'woo_set', fields: { ...fields, cs: 'cs_' + 'x'.repeat(40) }, confirm: true });
  assertEquals([bad.res.status, bad.body.error, bad.body.step, bad.body.code], [502, 'test_failed', 'store', 'unauthorized']); assertEquals(vault.woo, undefined);
  const ok = await call(deps, { action: 'woo_set', fields, confirm: true });
  assertEquals([ok.res.status, ok.body.result, ok.body.link.ready, ok.body.link.fields.ck, ok.body.link.fields.push], [200, 'saved', true, '••••aaaa', true]);
  assertEquals(JSON.parse(vault.woo), { url: 'https://ibtekr.club', ck: CK, cs: CS, wp_user: 'ops', wp_app_password: 'abcd efgh ijkl mnop qrst', push: true });
  const logs = db.rows('activity_log').filter((r: any) => r.action === 'settings.integration.woo');
  assertEquals(logs.map((r: any) => r.new_value.result), ['tested', 'test_failed', 'test_ok', 'saved']);
  assertEquals(logs[3].new_value, { result: 'saved', url: 'https://ibtekr.club', keys: ['url', 'ck', 'cs', 'wp_user', 'wp_app_password', 'push'], push: true });
  assert(!JSON.stringify(db.rows('activity_log')).includes(CK) && !JSON.stringify(ok.body).includes(CS), 'no key anywhere');
  assertEquals((await call(deps, { action: 'woo_set', fields: { url: 'http://ibtekr.club', ck: CK, cs: CS } })).body, { error: 'invalid', field: 'url' });
  // a new host with the stored keys only: refused before any probe (the keys never travel to a host the admin did not type them for)
  const n0 = calls.length;
  assertEquals((await call(deps, { action: 'woo_set', fields: { url: 'https://evil.example' } })).body, { error: 'missing', field: 'ck' }); assertEquals(calls.length, n0);
});

// 0111 (the owner 16 Nov): a member who is not an admin reaches member_status — the RPC decides (his direct report yes, others 42501),
// and a refusal bans nobody; every other action stays the admin's
Deno.test('member_status for the direct manager: through the RPC on his own JWT; refused = 403 and no ban; the rest stays admin-only', async () => {
  const ok = setup();
  const r = await call(ok.deps, { action: 'member_status', member_id: ADMIN, status: 'suspended', reason: 'غياب' }, 'jwt-member');
  assertEquals(r.body.ok, true); assertEquals(ok.bans, [{ id: ADMIN, on: true }]);
  const no = setup({ rpcFail: { code: '42501', message: 'not allowed' } });
  const r2 = await call(no.deps, { action: 'member_status', member_id: ADMIN, status: 'suspended', reason: 'x' }, 'jwt-member');
  assertEquals([r2.res.status, r2.body.error], [403, 'unauthorized']); assertEquals(no.bans, []);
  assertEquals((await call(ok.deps, { action: 'status' }, 'jwt-member')).res.status, 401);
  assertEquals((await call(ok.deps, { action: 'member_status', member_id: ADMIN, status: 'active' }, 'jwt-none')).res.status, 401);
});

Deno.test('member_status: the RPC with the caller\'s JWT, then the ban; the RPC\'s refusals come back in words', async () => {
  const { deps, rpcCalls, bans } = setup();
  const r = await call(deps, { action: 'member_status', member_id: MEMBER, status: 'suspended', reason: ' تأخير <متكرر> ' });
  assertEquals(r.body, { ok: true, status: 'suspended', auth: 'applied' });
  assertEquals(rpcCalls, [{ p_member: MEMBER, p_status: 'suspended', p_reason: 'تأخير  متكرر' }]); assertEquals(bans, [{ id: MEMBER, on: true }]);
  const back = await call(deps, { action: 'member_status', member_id: MEMBER, status: 'active' });
  assertEquals(back.body.ok, true); assertEquals(bans[1], { id: MEMBER, on: false });
  assertEquals((await call(deps, { action: 'member_status', member_id: 'nope', status: 'active' })).body, { error: 'invalid', field: 'member_id' });
  const last = setup({ rpcFail: { code: '22023', message: 'last admin' } });
  assertEquals((await call(last.deps, { action: 'member_status', member_id: MEMBER, status: 'suspended', reason: 'x' })).body, { error: 'last_admin', field: null });
  assertEquals(last.bans, [], 'no ban when the RPC refused');
  const self = setup({ rpcFail: { code: '22023', message: 'invalid: self' } });
  assertEquals((await call(self.deps, { action: 'member_status', member_id: ADMIN, status: 'suspended', reason: 'x' })).body, { error: 'invalid', field: 'self' });
});

Deno.test('data-real decision 8 (0139): a site linked by the server secrets shows as linked (source server, tails only); «فصل» turns it off for good; linking again from the page clears it', async () => {
  const CK = 'ck_' + 'c'.repeat(40), CS = 'cs_' + 'd'.repeat(40);
  const { db, deps } = setup({ routes: { 'https://woo.test/wp-json/wc/v3/system_status': { status: 200, body: { environment: { site_url: 'https://woo.test', version: '9.0' }, settings: { currency: 'EGP' } } } } });
  deps.env = { ...deps.env, WOO_CK: CK, WOO_CS: CS };
  const st = await call(deps, { action: 'status' });
  assertEquals(st.body.links.woo.source, 'server'); assertEquals(st.body.links.woo.ready, true);
  assert(!JSON.stringify(st.body).includes(CK) && !JSON.stringify(st.body).includes(CS), 'never the keys');
  const t0 = await call(deps, { action: 'secret_test', name: 'woo' }); assertEquals(t0.body.test?.ok, true, JSON.stringify(t0.body));
  assertEquals((await call(deps, { action: 'secret_unlink', name: 'woo' })).body.result, 'unlinked');
  assertEquals(db.rows('settings').find((r: any) => r.section === 'integrations').data.off, { woo: true });
  assertEquals((await call(deps, { action: 'status' })).body.links.woo, undefined);
  assertEquals((await call(deps, { action: 'secret_test', name: 'woo' })).res.status, 404);
  const relink = await call(deps, { action: 'woo_set', fields: { url: 'https://woo.test', ck: 'ck_' + 'a'.repeat(30), cs: 'cs_' + 'b'.repeat(30) }, confirm: true });
  assertEquals(relink.body.result, 'saved', JSON.stringify(relink.body));
  assertEquals(db.rows('settings').find((r: any) => r.section === 'integrations').data.off, {});
});

// The owner 22 Nov (model-routing decision 12): an AI key that lives in the function secrets is a link the page sees — or the
// company that works would leave the providers' lists
Deno.test('an AI key in the server secrets shows as linked (source server, the tail only) and tests; «فصل» turns it off, linking from the page clears that; Magnific\'s key is shown but its off is the bridge\'s', async () => {
  const ANT = 'sk-ant-' + 'z'.repeat(40);
  const { db, deps } = setup({ routes: { 'https://api.anthropic.com/v1/models?limit=1': { status: 200, body: { data: [{ id: 'claude-opus-5-5' }] } } } });
  deps.env = { ...deps.env, ANTHROPIC_API_KEY: ANT, MAGNIFIC_API_KEY: 'm'.repeat(24), OPENAI_API_KEY: '  ' };
  const st = await call(deps, { action: 'status' });
  assertEquals([st.body.links.anthropic.source, st.body.links.anthropic.ready, st.body.links.magnific_api.source, st.body.links.openai], ['server', true, 'server', undefined]);
  assert(!JSON.stringify(st.body).includes(ANT) && JSON.stringify(st.body.links.anthropic.fields).includes('zzzz'), 'the tail only');
  assertEquals((await call(deps, { action: 'secret_test', name: 'anthropic' })).body.test?.ok, true);
  assertEquals((await call(deps, { action: 'secret_unlink', name: 'anthropic' })).body.result, 'unlinked');
  assertEquals((await call(deps, { action: 'secret_unlink', name: 'magnific_api' })).body.result, 'unlinked');
  assertEquals(db.rows('settings').find((r: any) => r.section === 'integrations').data.off, { anthropic: true }, 'the bridge is not turned off with the API key');
  const after = await call(deps, { action: 'status' });
  assertEquals([after.body.links.anthropic, after.body.links.magnific_api.source], [undefined, 'server']);
  assertEquals((await call(deps, { action: 'secret_test', name: 'anthropic' })).res.status, 404);
  const again = await call(deps, { action: 'secret_set', name: 'anthropic', fields: { key: 'sk-ant-' + 'y'.repeat(40) } });
  assertEquals(again.res.status, 200, JSON.stringify(again.body));
  assertEquals(db.rows('settings').find((r: any) => r.section === 'integrations').data.off, {});
  assertEquals((await call(deps, { action: 'status' })).body.links.anthropic.source, undefined, 'the page\'s own link now');
});

Deno.test('map («العقل الذكي» — Safwat 24 Nov «يظهر لكل الفريق»): any active member reads connected / not connected only — never a key, a tail or who linked it; a suspended member or no token is refused; the pause stays the admin\'s (status still admin-only)', async () => {
  const { db, deps } = setup({ vault: { openai: JSON.stringify({ key: OPENAI_KEY }) } });
  await db.from('profiles').insert({ id: MEMBER, name: 'عضو', email: 'm@x.test', phone: '01000000002', role_id: 'ops', status: 'active' });
  await db.from('activity_log').insert({ at: NOW, actor: ADMIN, action: 'order.status', entity: 'order', entity_id: '42', new_value: { to: 'مكتمل' } });
  await db.from('settings').update({ data: { paused: { resend: '2099-01-01T00:00:00Z' }, meta: { openai: { linked_by: ADMIN, linked_at: NOW } } } }).eq('section', 'integrations');
  await db.from('site_checks').insert({ kind: 'pagespeed', data: { score: 61, pages: [{ url: 'https://shop.test/p/secret-draft' }], opps: ['x'] }, checked_at: NOW });
  await db.from('site_checks').insert({ kind: 'wp_updates', data: { core: { version: '6.9', update: false, path: '/var/www' }, plugins: [{ name: 'Dokan', version: '4.1', update: true, latest: '4.2', file: 'dokan/dokan.php' }] }, checked_at: NOW });
  const { res, body } = await call(deps, { action: 'map', since: new Date(Date.parse(NOW) - 3600000).toISOString() }, 'jwt-member');
  assertEquals(res.status, 200, JSON.stringify(body));
  assertEquals(body.links.openai, { ready: true });
  // the site's checks trimmed to what the map draws
  assertEquals(body.checks.find((c: any) => c.kind === 'pagespeed').data, { score: 61 });
  assertEquals(body.checks.find((c: any) => c.kind === 'wp_updates').data.plugins, [{ name: 'Dokan', version: '4.1', update: true, latest: '4.2' }]);
  assert(!JSON.stringify(body.checks).includes('secret-draft') && !JSON.stringify(body.checks).includes('/var/www'));
  assertEquals(body.paused, { resend: '2099-01-01T00:00:00Z' });
  assertEquals(Object.keys(body.ads).sort(), ['google', 'meta', 'tiktok']); assertEquals(body.bridge, { linked: false });
  assertEquals(body.events.map((e: any) => Object.keys(e).sort()), [['action', 'at', 'id']]);
  // usage plan decision 16: the nightly backup — nothing kept yet = no backup, no request (read, so not null)
  assertEquals(body.backup, { at: null, fail_at: null, start: null });
  await db.from('sync_state').upsert([{ key: 'db_backup', value: { at: '2026-11-07T00:20:00Z', ok: true, kind: 'daily', tag: 'daily-2026-11-07', bytes: 4000000, raw_bytes: 34000000, rows: 54000, sha256: 'abc', script: 'b78b6710d493', fail_at: '2026-11-08T00:21:00Z', fail_step: 'dump' }, updated_at: NOW },
    { key: 'backup_start', value: { day: '2026-11-08', tries: 2, last_at: '2026-11-08T01:15:00.000Z', status: 'bad_key', http: 401 }, updated_at: NOW }], { onConflict: 'key' });
  const withBackup = (await call(deps, { action: 'map' }, 'jwt-member')).body.backup;
  assertEquals(withBackup, { at: '2026-11-07T00:20:00.000Z', fail_at: '2026-11-08T00:21:00.000Z', start: { day: '2026-11-08', status: 'bad_key' } }, 'two times and a word — nothing else of the beat');
  const txt = JSON.stringify(body);
  assert(!txt.includes(OPENAI_KEY.slice(-4)) && !txt.includes(ADMIN) && !txt.includes('مكتمل'), 'no tail, no actor, no value');
  await db.from('profiles').update({ status: 'suspended' }).eq('id', MEMBER);
  assertEquals((await call(deps, { action: 'map' }, 'jwt-member')).res.status, 403);
  assertEquals((await call(deps, { action: 'map' }, 'jwt-nobody')).res.status, 401);
  assertEquals((await call(deps, { action: 'status' }, 'jwt-member')).res.status, 401);
});

// video tools phase F (Safwat 3 Dec — «عايز ابدل mcp ب api»): Higgsfield's API key, one field pasted as-is, checked by Higgsfield's own free
// estimate with «Authorization: Key <the key>» — the key itself never shown back (its last 4 only)
Deno.test('Higgsfield\'s key: one field as pasted («Key » dropped), checked by a free estimate on api.higgsfield.ai', async () => {
  const seen: Array<{ url: string; auth: string | null; body: any }> = [];
  const { deps, vault } = setup({ routes: { 'https://api.higgsfield.ai/estimate/bytedance/seedance-2.5/text-to-video': (init: RequestInit) => { seen.push({ url: 'estimate', auth: new Headers(init.headers).get('authorization'), body: JSON.parse(String(init.body)) }); return { status: 200, body: { usd: '0.42' } }; } } });
  const r = await call(deps, { action: 'secret_set', name: 'higgsfield', fields: { key: '  Key hf_live_0123456789:abcdef  ' } });
  assertEquals([r.res.status, r.body.test.ok, r.body.link.ready], [200, true, true], JSON.stringify(r.body));
  assert(String(r.body.test.account).includes('$0.42'), r.body.test.account);
  assertEquals(JSON.parse(vault.higgsfield), { key: 'hf_live_0123456789:abcdef' });
  assertEquals([seen[0].auth, seen[0].body.duration, seen[0].body.resolution], ['Key hf_live_0123456789:abcdef', 5, '720p']);
  assertFalse(JSON.stringify(r.body).includes('hf_live_0123456789'), 'the key never comes back');
});

// video tools ز2 (decision 47): «اختبار الربط» reads for free — Gemini's names the Veo models on the key (their ids kept with the test, so the
// page can say them); fal.ai's balance is an optional read: a key that cannot read the account passes with the line that says so
Deno.test('ز2: the Gemini test names the Veo models on the key and keeps their ids; fal.ai\'s balance is optional — a refused read is said and the test passes', async () => {
  const GM = 'https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000'; const PRICE = 'https://api.fal.ai/v1/models/pricing?endpoint_id=fal-ai/veo3.1/fast/image-to-video'; const BILL = 'https://api.fal.ai/v1/account/billing?expand=credits';
  const one = setup({ routes: {
    [GM]: { status: 200, body: { models: [{ name: 'models/gemini-3-pro' }, { name: 'models/veo-3.1-generate-preview' }, { name: 'models/veo-3.1-lite-generate-preview' }] } },
    [PRICE]: { status: 200, body: { prices: [{ unit_price: 0.1, unit: 'second' }] } }, [BILL]: { status: 403, body: { detail: 'no' } } } });
  const g = await call(one.deps, { action: 'secret_set', name: 'gemini', fields: { key: 'AIza' + 'g'.repeat(35) } });
  assertEquals([g.res.status, g.body.test.ok, g.body.test.account, g.body.test.models], [200, true, '3 موديل · Veo على المفتاح: Veo 3.1 · Veo 3.1 Lite', ['veo-3.1-generate-preview', 'veo-3.1-lite-generate-preview']], JSON.stringify(g.body));
  assertEquals((await call(one.deps, { action: 'status' })).body.links.gemini.test.models, ['veo-3.1-generate-preview', 'veo-3.1-lite-generate-preview'], 'kept with the link');
  const f = await call(one.deps, { action: 'secret_set', name: 'fal', fields: { key: 'fal-id:fal-secret-0123456789' } });
  assertEquals([f.res.status, f.body.test.ok, f.body.test.account], [200, true, 'Veo 3.1 Fast: $0.1 / second · الرصيد: المفتاح مالوش صلاحية قراية الحساب'], JSON.stringify(f.body));
  // the account readable: its balance said; a Gemini key with no Veo says so (no ids kept)
  const two = setup({ routes: { [GM]: { status: 200, body: { models: [{ name: 'models/gemini-3-flash' }] } }, [PRICE]: { status: 200, body: { prices: [{ unit_price: 0.1, unit: 'second' }] } }, [BILL]: { status: 200, body: { username: 'x', credits: { current_balance: 24.5, currency: 'USD' } } } } });
  const f2 = await call(two.deps, { action: 'secret_set', name: 'fal', fields: { key: 'fal-id:fal-secret-0123456789' } });
  assertEquals(f2.body.test.account, 'Veo 3.1 Fast: $0.1 / second · الرصيد $24.5');
  const g2 = await call(two.deps, { action: 'secret_set', name: 'gemini', fields: { key: 'AIza' + 'h'.repeat(35) } });
  assertEquals([g2.body.test.account, g2.body.test.models], ['1 موديل · مفيش Veo على المفتاح ده', undefined]);
  // the price read refused = the test fails at its step (the balance never decides it)
  const three = setup({ routes: { [PRICE]: { status: 401, body: {} }, [BILL]: { status: 200, body: { credits: { current_balance: 5 } } } } });
  const f3 = await call(three.deps, { action: 'secret_set', name: 'fal', fields: { key: 'fal-id:fal-secret-0123456789' } });
  assertEquals([f3.body.test.ok, f3.body.test.error, f3.body.test.step], [false, 'unauthorized', 'pricing']);
});

// Safwat 27 Dec («اختبار ربط ب magnific بيفشل»): a wrong key is 401, a working key with no tasks on the list is 404
Deno.test('Magnific\'s test: 404 = a working key; 401 = refused; its credits spent (402, or the last image refused for them) said beside it', async () => {
  const url = 'https://api.magnific.com/v1/ai/text-to-image/seedream-v5-pro';
  const run = async (status: number, low?: boolean) => { const s = setup({ routes: { [url]: { status, body: {} } } }); s.deps.env = { ...s.deps.env, MAGNIFIC_API_KEY: 'm'.repeat(24) } as any; if (low !== undefined) await s.db.from('sync_state').insert({ key: 'magnific_api_state', value: { low } }); return (await call(s.deps, { action: 'secret_test', name: 'magnific_api' })).body.test; };
  const ok = await run(404); assertEquals([ok.ok, ok.account], [true, 'المفتاح شغّال']);
  assertEquals((await run(404, true)).account, 'المفتاح شغّال — بس رصيده خلص');
  assertEquals((await run(402)).account, 'المفتاح شغّال — بس رصيده خلص');
  const bad = await run(401); assertEquals([bad.ok, bad.error], [false, 'unauthorized']);
});

Deno.test('Etsy (T1 review): the redirect is the app\'s own page, the state is not a piece of the PKCE verifier, and the tokens stay in Vault', async () => {
  const KS = 'abcdefgh12', SS = 'secret1234', ACCESS = '12345678.accesspart', REFRESH = '12345678.refreshpart';
  const own = 'https://operation-system.ibtekr.club/thirdparty-callback.html';
  const { db, deps, vault } = setup({ vault: { etsy: JSON.stringify({ keystring: KS, shared_secret: SS }) },
    routes: { 'https://api.etsy.com/v3/public/oauth/token': { status: 200, body: { access_token: ACCESS, refresh_token: REFRESH, token_type: 'Bearer' } } } });
  assertEquals((await call(deps, { action: 'etsy_start', redirect: 'https://evil.example/cb' })).res.status, 400);
  const start = await call(deps, { action: 'etsy_start', redirect: own });
  assertEquals(start.res.status, 200, JSON.stringify(start.body));
  const url = new URL(start.body.url);
  const state = url.searchParams.get('state') ?? ''; const row = db.rows('cs_oauth_states')[0] as any;
  assertEquals(url.searchParams.get('redirect_uri'), own); assertEquals(row.state, state);
  assertFalse(String(row.verifier).startsWith(state.slice(0, 8)), 'the state tells nothing of the verifier');
  assertEquals((await call(deps, { action: 'etsy_callback', code: 'c0de', state, redirect: 'https://evil.example/cb' })).res.status, 400);
  const back = await call(deps, { action: 'etsy_callback', code: 'c0de', state, redirect: own });
  assertEquals(back.res.status, 200, JSON.stringify(back.body));
  assertEquals(JSON.parse(vault.etsy).access_token, ACCESS); assertEquals(JSON.parse(vault.etsy).refresh_token, REFRESH);
  const txt = JSON.stringify(back.body) + JSON.stringify(db.rows('settings')) + JSON.stringify(db.rows('activity_log'));
  for (const s of [KS, SS, ACCESS, REFRESH]) assert(!txt.includes(s), 'nothing of the link outside Vault: ' + s);
  assertEquals((await call(deps, { action: 'etsy_callback', code: 'c0de', state, redirect: own })).res.status, 400); // a state is spent once
});

// SF-023 §4: on a `system` site the approved change is written into the page's own document — by its number, through
// `shop_page_put` — and no request leaves the building. On `woo` the same call still stops at the site's own switch.
const SYS_PROPOSAL = { id: '00000000-0000-4000-8000-0000000000b1', kind: 'seo_title', entity_type: 'page', entity_id: '/about-us', change: { value: 'About us — Ibtekr' }, status: 'approved' };
function sysSetup(mode: string | null) {
  const put: any[] = []; const applied: any[] = [];
  const settings = mode ? [{ section: 'site', data: { site_mode: mode } }, { section: 'integrations', data: {} }] : [{ section: 'integrations', data: {} }];
  const db = fakeDb({
    settings,
    profiles: [{ id: ADMIN, name: 'أدمن', email: 'a@x.test', phone: '01000000001', role_id: 'admin', status: 'active' }],
    ai_proposals: [{ ...SYS_PROPOSAL }],
    sf_pages: [{ path: '/about-us', ref: 1002, lang: 'en', kind: 'page' }],
    shop_docs: [{ kind: 'page', key: '1002', live: { both: { path: '/about-us' }, en: { title: 'About us', blocks: [] } }, draft: null, version: 3 }],
  }, { mirror: true, rpc: { shop_page_put: (a: any) => { put.push(a); return null; }, ai_proposal_applied: (a: any) => { applied.push(a); return null; } } });
  const calls: string[] = [];
  const fetchFn = async (url: string) => { calls.push(url); return new Response('{}', { status: 200 }); };
  // SF-025: the page's write goes through the member's own client too (`shop_page_put` asks for `store.edit` on his permission)
  const deps = { env: { ...ENV }, db, fetch: fetchFn as unknown as typeof fetch, now: () => NOW,
    userDb: () => fakeDb({}, { rpc: { is_admin: () => true, shop_page_put: (a: any) => { put.push(a); return null; } } }),
    userId: async () => ADMIN, auth: { ban: async () => null } };
  return { deps, put, applied, calls };
}

Deno.test('proposal_apply on `system`: the page\'s own document, and no request to a site', async () => {
  const { deps, put, applied, calls } = sysSetup('system');
  const { res, body } = await call(deps, { action: 'proposal_apply', id: SYS_PROPOSAL.id });
  assertEquals(res.status, 200, JSON.stringify(body));
  assertEquals(body, { ok: true, status: 200, error: null });
  assertEquals(calls, [], 'no request leaves the building on a system site');
  assertEquals(put.length, 1);
  assertEquals(put[0].p_publish, true);
  assertEquals(put[0].p.no, 1002, 'the document is written by the page number, not the address');
  assertEquals(put[0].p.en.title, 'About us — Ibtekr');
  assertEquals(put[0].p.en.blocks, [], 'the rest of the page is carried over untouched');
  assertEquals(put[0].p.both.path, '/about-us');
  assertEquals(put[0].p_by, 'proposal:' + SYS_PROPOSAL.id);
  assertEquals(applied, [{ p_id: SYS_PROPOSAL.id, p_ok: true, p_note: 'applied' }]);
});

Deno.test('proposal_apply without a mode, and with `woo`: the site\'s switch still stops it, and nothing is written', async () => {
  for (const mode of [null, 'woo']) {
    const { deps, put, calls } = sysSetup(mode);
    const { res, body } = await call(deps, { action: 'proposal_apply', id: SYS_PROPOSAL.id });
    assertEquals(res.status, 409, JSON.stringify(body));
    assertEquals(body, { error: 'push_off' }, 'absent means woo, and woo has no switch on');
    assertEquals(put, []);
    assertEquals(calls, []);
  }
});

// SF-025 §2: on a `system` site an approved SEO change for a *product* is written into the product itself through
// `shop_product_write`, and no request leaves the building.
const SYS_PRODUCT_PROPOSAL = { id: '00000000-0000-4000-8000-0000000000b2', kind: 'seo_title', entity_type: 'product', entity_id: '100000042', change: { value: 'Clutch bag — Ibtekr' }, status: 'approved' };

Deno.test('proposal_apply on `system` for a product: written into the product, not the page, and no request to a site', async () => {
  const writes: any[] = []; const applied: any[] = [];
  const doc = { id: 100000042, modified: '2027-01-01T00:00:00+00:00', vendor_id: null,
    fields: { name: 'Clutch', sku: 'IBT-1', seo_title: '', seo_description: '', regular_price: 500 },
    ar: { id: 100000043, name: 'شنطة', seo_title: '' }, variations: [{ id: 100000050, options: { Size: 'M' }, regular_price: 500 }] };
  const db = fakeDb({
    settings: [{ section: 'site', data: { site_mode: 'system' } }, { section: 'integrations', data: {} }],
    profiles: [{ id: ADMIN, name: 'أدمن', email: 'a@x.test', phone: '01000000001', role_id: 'admin', status: 'active' }],
    ai_proposals: [{ ...SYS_PRODUCT_PROPOSAL }],
  }, { mirror: true, rpc: {
    shop_product_doc: () => doc,
    shop_product_write: (a: any) => { writes.push(a); return { ok: true, id: 100000042, ar_id: 100000043, wrote: true, status: 'publish' }; },
    ai_proposal_applied: (a: any) => { applied.push(a); return null; },
  } });
  const calls: string[] = [];
  const fetchFn = async (url: string) => { calls.push(url); return new Response('{}', { status: 200 }); };
  const deps = { env: { ...ENV }, db, fetch: fetchFn as unknown as typeof fetch, now: () => NOW,
    userDb: () => fakeDb({}, { rpc: {
      is_admin: () => true,
      shop_product_doc: () => doc,
      shop_product_write: (a: any) => { writes.push(a); return { ok: true, id: 100000042, ar_id: 100000043, wrote: true, status: 'publish' }; },
    } }), userId: async () => ADMIN, auth: { ban: async () => null } };
  const { res, body } = await call(deps, { action: 'proposal_apply', id: SYS_PRODUCT_PROPOSAL.id });
  assertEquals(res.status, 200, JSON.stringify(body));
  assertEquals(calls, [], 'no request leaves the building on a system site');
  assertEquals(writes.length, 1);
  assertEquals(writes[0].p.id, 100000042);
  assertEquals(writes[0].p.fields.seo_title, 'Clutch bag — Ibtekr');
  assertEquals(writes[0].p.fields.name, 'Clutch', 'the rest of the product is carried over untouched');
  assertEquals(writes[0].p.variations.length, 1, 'the variations travel with the write');
  assertEquals(writes[0].p_seen, doc.modified, 'the save is measured against the version the proposal read');
  assertEquals(applied, [{ p_id: SYS_PRODUCT_PROPOSAL.id, p_ok: true, p_note: 'applied' }]);
});

Deno.test('proposal_apply on `system` for a product that is not there: refused, and nothing written', async () => {
  const writes: any[] = [];
  const db = fakeDb({
    settings: [{ section: 'site', data: { site_mode: 'system' } }, { section: 'integrations', data: {} }],
    profiles: [{ id: ADMIN, name: 'أدمن', email: 'a@x.test', phone: '01000000001', role_id: 'admin', status: 'active' }],
    ai_proposals: [{ ...SYS_PRODUCT_PROPOSAL }],
  }, { mirror: true, rpc: {
    shop_product_doc: () => null,
    shop_product_write: (a: any) => { writes.push(a); return null; },
    ai_proposal_applied: () => null,
  } });
  const deps = { env: { ...ENV }, db, fetch: (async () => new Response('{}', { status: 200 })) as unknown as typeof fetch,
    now: () => NOW, userDb: () => fakeDb({}, { rpc: { is_admin: () => true, shop_product_doc: () => null, shop_product_write: (a: any) => { writes.push(a); return null; } } }),
    userId: async () => ADMIN, auth: { ban: async () => null } };
  const { res, body } = await call(deps, { action: 'proposal_apply', id: SYS_PRODUCT_PROPOSAL.id });
  assertEquals(res.status, 200);
  assertEquals(body, { ok: false, status: null, error: 'no_product' });
  assertEquals(writes, []);
});

// SF-025 §2 / 25.3: approving a settings proposal is not a licence to change a product. The write goes through the
// member's own client, so the database's `products.edit` check is his — and a member without it writes nothing.
Deno.test('proposal_apply on `system` for a product: a member without the product permission is refused, and nothing is written', async () => {
  const writes: any[] = []; const applied: any[] = [];
  const db = fakeDb({
    settings: [{ section: 'site', data: { site_mode: 'system' } }, { section: 'integrations', data: {} }],
    profiles: [{ id: ADMIN, name: 'أدمن', email: 'a@x.test', phone: '01000000001', role_id: 'admin', status: 'active' }],
    ai_proposals: [{ ...SYS_PRODUCT_PROPOSAL }],
  }, { mirror: true, rpc: { ai_proposal_applied: (a: any) => { applied.push(a); return null; } } });
  const doc = { id: 100000042, modified: '2027-01-01T00:00:00+00:00', fields: { name: 'Clutch' }, ar: {}, variations: [], vendor_id: null };
  const deps = { env: { ...ENV }, db, fetch: (async () => new Response('{}', { status: 200 })) as unknown as typeof fetch,
    now: () => NOW, userId: async () => ADMIN, auth: { ban: async () => null },
    // the member's own client: he reads the product, and the write is refused by the database for want of products.edit
    // the fake plays a database error when the rpc throws with a SQLSTATE, which is what `raise exception … using errcode` does
    userDb: () => fakeDb({}, { rpc: {
      is_admin: () => true, shop_product_doc: () => doc,
      shop_product_write: (a: any) => { writes.push(a); const e = new Error('no permission: products.edit') as Error & { code?: string }; e.code = '42501'; throw e; },
    } }) };
  const { res, body } = await call(deps, { action: 'proposal_apply', id: SYS_PRODUCT_PROPOSAL.id });
  assertEquals(res.status, 200);
  assertEquals(body, { ok: false, status: null, error: '42501' });
  // the call went to the database and was refused there — which is the point: the check is the database's, on the member's own client
  assertEquals(writes.length, 1);
  assertEquals(writes[0].p.id, 100000042);
  assertEquals(applied, [{ p_id: SYS_PRODUCT_PROPOSAL.id, p_ok: false, p_note: '42501' }], 'the proposal is marked as not applied');
});
