// seller-voice: who may call it, and what it refuses before Azure is ever called (the generation's pure rules are in
// tests/functions/seller-voice.test.mjs). Azure and Supabase are fakes — no key, no network.
import { assertEquals } from 'jsr:@std/assert@1';
import { handler, type Deps } from './index.ts';

// deno-lint-ignore no-explicit-any
type Json = Record<string, any>;
function fakeDb(seller: Json, ai: Json = {}, calls: string[] = []) {
  const q = (rows: Json[]) => ({ select: () => q(rows), in: () => Promise.resolve({ data: rows, error: null }) });
  return {
    calls,
    from: (t: string) => { calls.push('from:' + t); return q(t === 'settings' ? [{ section: 'seller', data: seller }, { section: 'ai', data: ai }] : []); },
    rpc: (name: string) => { calls.push('rpc:' + name); return Promise.resolve({ data: name === 'seller_voice_stats' ? { done: 3, chars_used: 10, cap: 200000 } : null, error: null }); },
  };
}
const req = (body: unknown, auth = 'Bearer member') => new Request('http://x/seller-voice', { method: 'POST', headers: { authorization: auth, 'content-type': 'application/json' }, body: JSON.stringify(body) });
function deps(db: Json, editor: boolean, env: Json = {}, fetched: string[] = []): Deps {
  return {
    env, db, now: () => '2026-12-27T10:00:00Z',
    fetch: ((u: string) => { fetched.push(String(u)); return Promise.resolve(new Response('', { status: 500 })); }) as unknown as typeof fetch,
    userDb: () => ({ rpc: (name: string) => Promise.resolve({ data: name === 'seller_settings' ? (editor ? {} : null) : editor, error: null }) }),
    userId: () => Promise.resolve(editor ? 'u-1' : null),
  };
}
const ON = { azure: true, azureVoice: 'ar-EG-SalmaNeural' };

Deno.test('seller-voice: not an editor of «تخيّل» → 403, nothing read; no token → 403', async () => {
  const db = fakeDb(ON);
  assertEquals((await handler(req({ action: 'gen' }), deps(db, false))).status, 403);
  assertEquals((await handler(req({ action: 'gen' }, ''), deps(db, true))).status, 403);
  assertEquals(db.calls.length, 0);
});

Deno.test('seller-voice: GET 405, a bad body 400, an unknown action 400', async () => {
  const d = deps(fakeDb(ON), true);
  assertEquals((await handler(new Request('http://x', { method: 'GET' }), d)).status, 405);
  assertEquals((await handler(new Request('http://x', { method: 'POST', body: 'x' }), d)).status, 400);
  assertEquals((await handler(req({ action: 'drop' }), d)).status, 400);
});

Deno.test('seller-voice gen: the paid voice off → 409 voice_off; no key → 409 not_linked; cap 0 → 409 cap — Azure never called', async () => {
  const fetched: string[] = [];
  let r = await handler(req({ action: 'gen' }), deps(fakeDb({ azure: false }), true, { AZURE_SPEECH_KEY: 'k'.repeat(32), AZURE_SPEECH_REGION: 'westeurope' }, fetched));
  assertEquals([r.status, (await r.json()).error], [409, 'voice_off']);
  r = await handler(req({ action: 'gen' }), deps(fakeDb(ON), true, {}, fetched));
  assertEquals([r.status, (await r.json()).error], [409, 'not_linked']);
  r = await handler(req({ action: 'gen' }), deps(fakeDb(ON, { voice_chars: 0 }), true, { AZURE_SPEECH_KEY: 'k'.repeat(32), AZURE_SPEECH_REGION: 'westeurope' }, fetched));
  assertEquals([r.status, (await r.json()).error], [409, 'cap']);
  assertEquals(fetched, []);
});

Deno.test('seller-voice stats: the counts with the cap and whether the voice is on — never the key', async () => {
  const env = { AZURE_SPEECH_KEY: 'secretkey'.repeat(4), AZURE_SPEECH_REGION: 'westeurope' };
  const r = await handler(req({ action: 'stats' }), deps(fakeDb(ON), true, env));
  const body = await r.json();
  assertEquals([r.status, body.done, body.voice], [200, 3, true]);
  assertEquals(JSON.stringify(body).includes('secretkey'), false);
});
