// seller-voice: who may call it, what it refuses before Azure is ever called, and a whole generation on the full fake database — the
// catalogue in batches, one line by its button, the page's states with a link to hear, the counts (the pure rules are in
// tests/functions/seller-voice.test.mjs). Azure and Supabase are fakes — no key, no network.
import { assert, assertEquals } from 'jsr:@std/assert@1';
import { handler, type Deps } from './index.ts';
import { ENV, NOW, fakeDb } from '../_test/fakes.ts';
import '../_shared/seller-voice.js';

// deno-lint-ignore no-explicit-any
type Json = Record<string, any>;
// deno-lint-ignore no-explicit-any
const V = (globalThis as any).IBSellerVoice;
const ON = { azure: true, azureVoice: 'ar-EG-SalmaNeural' };
const KEY = 'azurekey'.repeat(4);
const LINKED = { AZURE_SPEECH_KEY: KEY, AZURE_SPEECH_REGION: 'westeurope' };
const EDITOR = '00000000-0000-4000-8000-0000000000e1';
const LINES = [
  { product_id: 101, ar: 'كنبة بامبو مقاسها ٢٠٠ في ٩٠ سم.', en: 'A bamboo sofa, 200 by 90 cm.' },
  { product_id: 102, ar: 'ترابيزة خشب زان متينة.', en: null }, // no English line: nothing to say in English
  { product_id: 103, ar: 'أباجورة سقف يدوي.', en: 'A handmade ceiling lamp.' },
];
const chars = (...l: string[]) => l.reduce((n, t) => n + V.charsOf(t), 0);

type Opts = { seller?: Json; ai?: Json; env?: Json; lines?: Json[]; rows?: Record<string, Json[]>; who?: 'editor' | 'viewer' | 'nobody'; azure?: () => Response; fail?: (c: Json) => { code: string; message: string } | null };
/** The function on a whole database: ai_voice_take answers as 0316 writes it, its window the voice's own (0431) — the reservation is a row of ai_runs, so a run the table would refuse fails here too. */
function setup(o: Opts = {}) {
  const said: { url: string; key: string | null; type: string | null; body: string }[] = [];
  const storage: Record<string, Uint8Array> = {};
  const used = () => db.rows('ai_runs').filter((r) => r.tool === 'seller_voice' && r.status !== 'cap').reduce((n, r) => n + (Number(r.credits) || 0), 0);
  // deno-lint-ignore no-explicit-any
  const take = async ({ p_row, p_chars, p_cap, p_throttle }: any) => {
    if (db.rows('ai_runs').filter((r) => r.created_by === p_row.created_by && r.action === 'voice').length >= p_throttle) return { result: 'busy' };
    const full = used() + p_chars > p_cap;
    const { data, error } = await db.from('ai_runs').insert({ created_by: p_row.created_by, action: 'voice', source: 'voice', label: 'seller-voice', tool: 'seller_voice', model: String(p_row.voice).toLowerCase(),
      status: full ? 'cap' : 'pending', error: full ? 'ai_cap' : null, credits: full ? 0 : p_chars, cost_usd: 0 }).select('id').single();
    if (error) throw Object.assign(new Error(error.message), { code: error.code });
    return full ? { result: 'cap', id: data.id, used: used() } : { result: 'ok', id: data.id };
  };
  const db = fakeDb({ settings: [{ section: 'seller', data: o.seller ?? ON }, { section: 'ai', data: o.ai ?? {} }], product_seller_lines: o.lines ?? LINES, ...(o.rows ?? {}) },
    { storage, fail: o.fail as never, rpc: { ai_voice_take: take, ai_voice_chars_used: used, seller_voice_stats: () => null } }); // the counts answer a member's own session only (0316): the service client gets null
  const who = o.who ?? 'editor';
  // the caller's own session: what the database's functions answer for them
  const mine: Record<string, (a: Json) => unknown> = {
    imagine_can_edit: () => who === 'editor',
    seller_settings: () => (who === 'nobody' ? null : { data: {}, can_edit: who === 'editor' }),
    seller_voice_stats: (a) => (who === 'nobody' ? null : { done: db.rows('seller_voice').length, chars_used: used(), cap: a.p_cap, last_at: null }),
  };
  const deps: Deps = {
    env: { ...ENV, ...(o.env ?? LINKED) }, db, now: () => NOW,
    fetch: (async (u: string, init: RequestInit) => {
      const h = new Headers(init.headers); said.push({ url: String(u), key: h.get('Ocp-Apim-Subscription-Key'), type: h.get('X-Microsoft-OutputFormat'), body: String(init.body) });
      return await Promise.resolve(o.azure ? o.azure() : new Response(new Uint8Array(2000).fill(7), { status: 200 }));
    }) as unknown as typeof fetch,
    userDb: (jwt) => ({ rpc: (name: string, a: Json = {}) => Promise.resolve({ data: jwt === 'member' && mine[name] ? mine[name](a) : null, error: null }) }),
    userId: (jwt) => Promise.resolve(jwt === 'member' && who !== 'nobody' ? EDITOR : null),
  };
  const call = async (body: unknown, auth = 'Bearer member') => {
    const res = await handler(new Request('http://x/seller-voice', { method: 'POST', headers: { authorization: auth, 'content-type': 'application/json' }, body: typeof body === 'string' ? body : JSON.stringify(body) }), deps);
    const text = await res.text(); assertEquals(text.includes(KEY), false); // the key is in no answer, ever
    return { status: res.status, body: JSON.parse(text) as Json };
  };
  return { call, db, deps, said, storage };
}

Deno.test('seller-voice: not an editor of «تخيّل» → 403, nothing read; no token → 403', async () => {
  const v = setup({ who: 'viewer' });
  assertEquals((await v.call({ action: 'gen' })).status, 403);
  assertEquals((await setup().call({ action: 'gen' }, '')).status, 403);
  assertEquals((await setup({ who: 'nobody' }).call({ action: 'stats' })).status, 403);
  assertEquals([v.db.calls.length, v.said.length], [0, 0]);
});

Deno.test('seller-voice: GET 405, a bad body 400, an unknown action 400', async () => {
  const s = setup();
  assertEquals((await handler(new Request('http://x', { method: 'GET' }), s.deps)).status, 405);
  assertEquals((await s.call('x')).status, 400);
  assertEquals((await s.call({ action: 'drop' })).status, 400);
});

Deno.test('seller-voice gen: the paid voice off → 409 voice_off; no key → 409 not_linked; cap 0 → 409 cap — Azure never called', async () => {
  for (const [o, error] of [[{ seller: { azure: false } }, 'voice_off'], [{ env: {} }, 'not_linked'], [{ ai: { voice_chars: 0 } }, 'cap']] as [Opts, string][]) {
    const s = setup(o); const r = await s.call({ action: 'gen' });
    assertEquals([r.status, r.body.error, s.said.length, s.db.rows('ai_runs').length], [409, error, 0, 0]);
  }
});

Deno.test('seller-voice gen: every line of the catalogue gets its file, once — the words to Azure, the characters to the month, no words in a log', async () => {
  const s = setup();
  const r = await s.call({ action: 'gen', limit: 10 });
  const n = chars(LINES[0].ar!, LINES[0].en!, LINES[1].ar!, LINES[2].ar!, LINES[2].en!);
  assertEquals(r, { status: 200, body: { generated: 5, skipped: 1, failed: 0, chars: n, used: n, cap: V.CAP_DEFAULT, after: 103, more: false } });
  // Azure: the card's own region, the key in its header, the line as it is in its own voice
  assertEquals([...new Set(s.said.map((x) => x.url))], ['https://westeurope.tts.speech.microsoft.com/cognitiveservices/v1']);
  assertEquals([...new Set(s.said.map((x) => x.key + ' ' + x.type))], [KEY + ' audio-24khz-48kbitrate-mono-mp3']);
  assert(s.said[0].body.includes('name="ar-EG-SalmaNeural"') && s.said[0].body.includes(LINES[0].ar!));
  assert(s.said[1].body.includes('name="en-US-AriaNeural"') && s.said[1].body.includes(LINES[0].en!));
  // a file and a row a line, on the fingerprint of the words and the voice
  const row = s.db.rows('seller_voice').find((x) => x.product_id === 101 && x.lang === 'ar');
  assertEquals([row.text_hash, row.voice, row.chars, row.at], [V.textHash('ar', LINES[0].ar, 'ar-EG-SalmaNeural'), 'ar-EG-SalmaNeural', V.charsOf(LINES[0].ar), NOW]);
  assertEquals(s.storage['seller-voice/' + row.path].length, 2000);
  assertEquals([s.db.rows('seller_voice').length, Object.keys(s.storage).length], [5, 5]);
  // one run a line, on the month's counter; the activity log says how many — a line's words are in neither
  assertEquals(s.db.rows('ai_runs').map((x) => [x.action, x.source, x.tool, x.status, x.created_by].join(' ')), Array(5).fill(`voice voice seller_voice ok ${EDITOR}`));
  assertEquals(s.db.rows('activity_log').map((x) => [x.action, x.new_value]), [['imagine.seller.voice', { generated: 5, skipped: 1, failed: 0, chars: n, one: false }]]);
  assertEquals(/كنبة|bamboo/.test(JSON.stringify([s.db.rows('ai_runs'), s.db.rows('activity_log')])), false);
});

Deno.test('seller-voice gen: a second press makes nothing and costs nothing; an edited line or another voice is made again, those only', async () => {
  const s = setup(); await s.call({ action: 'gen' }); const first = s.said.length;
  const again = await s.call({ action: 'gen' });
  assertEquals([again.body.generated, again.body.skipped, s.said.length, s.db.rows('ai_runs').length], [0, 6, first, 5]);
  s.db.patch('product_seller_lines', 102, { ar: 'ترابيزة خشب زان متينة، وتقدر تعاينها.' }, 'product_id');
  assertEquals([(await s.call({ action: 'gen' })).body.generated, s.said.length], [1, first + 1]);
  s.db.patch('settings', 'seller', { data: { azure: true, azureVoice: 'ar-EG-ShakirNeural' } }, 'section');
  assertEquals((await s.call({ action: 'gen' })).body.generated, 3); // the Arabic ones; the English voice is its own
  assertEquals(new Set(s.db.rows('seller_voice').filter((x) => x.lang === 'ar').map((x) => x.voice)), new Set(['ar-EG-ShakirNeural']));
});

Deno.test('seller-voice gen: in batches — each call says where it stopped, nothing is skipped and nothing is made twice', async () => {
  const s = setup(); let after = 0, made = 0, more = true, calls = 0;
  while (more && calls < 10) { const r = await s.call({ action: 'gen', limit: 2, after }); assertEquals(r.status, 200); made += r.body.generated; after = r.body.after; more = r.body.more; calls += 1; }
  assertEquals([made, calls, s.said.length, s.db.rows('seller_voice').length], [5, 3, 5, 5]);
  const ar = setup(); await ar.call({ action: 'gen', lang: 'ar' });
  assertEquals(ar.db.rows('seller_voice').map((x) => x.lang), ['ar', 'ar', 'ar']);
});

Deno.test('seller-voice gen: «ولّد الصوت» beside a line makes that one; a line that is not there makes nothing', async () => {
  const s = setup();
  const r = await s.call({ action: 'gen', only: [{ id: 103, lang: 'ar' }] });
  assertEquals([r.status, r.body.generated, r.body.used], [200, 1, chars(LINES[2].ar!)]);
  assertEquals(s.db.rows('seller_voice').map((x) => [x.product_id, x.lang]), [[103, 'ar']]);
  const none = await s.call({ action: 'gen', only: [{ id: 102, lang: 'en' }, { id: 999, lang: 'ar' }] });
  assertEquals([none.body.generated, none.body.skipped, s.said.length], [0, 2, 1]);
});

Deno.test('seller-voice gen: Azure refuses → 409 with its reason, the run says why and its characters go back to the month', async () => {
  for (const [status, code] of [[401, 'unauthorized'], [429, 'rate'], [500, 'provider']] as [number, string][]) {
    const s = setup({ azure: () => new Response('', { status }) });
    const r = await s.call({ action: 'gen' });
    assertEquals([r.status, r.body.error, r.body.code, r.body.generated, r.body.used], [409, 'azure', code, 0, 0]);
    assertEquals(s.db.rows('ai_runs').map((x) => [x.status, x.error, x.credits]), [['error', code, 0]]);
    assertEquals([s.said.length, s.db.rows('seller_voice').length, Object.keys(s.storage).length], [1, 0, 0]);
  }
  const empty = await setup({ azure: () => new Response(new Uint8Array(10), { status: 200 }) }).call({ action: 'gen' });
  assertEquals([empty.status, empty.body.code], [409, 'refused']); // an empty answer is not a file
});

Deno.test('seller-voice gen: the month is full, or the member made too many → what was made stays, and the next line is not asked for', async () => {
  const first = V.charsOf(LINES[0].ar);
  const s = setup({ ai: { voice_chars: first + 5 } });
  const r = await s.call({ action: 'gen' });
  assertEquals([r.status, r.body.error, r.body.generated, r.body.used, r.body.cap], [409, 'cap', 1, first, first + 5]);
  assertEquals([s.said.length, s.db.rows('seller_voice').length], [1, 1]);
  const many = (n: number, more = {}) => Array.from({ length: n }, () => ({ created_by: EDITOR, action: 'voice', source: 'voice', status: 'ok', credits: 0, tool: 'seller_voice', ...more }));
  const b = setup({ rows: { ai_runs: many(600) } });
  const busy = await b.call({ action: 'gen' });
  assertEquals([busy.status, busy.body.error, b.said.length], [409, 'busy', 0]);
  // 599 leave room for one more; and what the member wrote with the assistants never holds the voices back
  const c = setup({ rows: { ai_runs: [...many(599), ...many(300, { action: 'write', source: 'data', tool: null })] } });
  const last = await c.call({ action: 'gen' });
  assertEquals([last.status, last.body.error, last.body.generated], [409, 'busy', 1]);
});

Deno.test('seller-voice gen: a read that fell is a fault, not «no files yet» — nothing is asked of Azure twice', async () => {
  let down = '';
  const s = setup({ fail: (c) => (c.op === 'select' && c.table === down ? { code: '57014', message: 'canceling statement' } : null) });
  await s.call({ action: 'gen' }); const made = s.said.length;
  for (const t of ['seller_voice', 'product_seller_lines', 'settings']) {
    down = t;
    assertEquals(await s.call({ action: 'gen' }), { status: 500, body: { error: 'failed' } });
    assertEquals((await s.call({ action: 'gen', only: [{ id: 101, lang: 'ar' }] })).status, 500);
  }
  assertEquals(s.said.length, made);
});

Deno.test('seller-voice state: the page\'s lines — a file with a link to hear it, an old one, none; the voice off = off', async () => {
  const s = setup(); await s.call({ action: 'gen', only: [{ id: 101, lang: 'ar' }, { id: 103, lang: 'ar' }] });
  const rows = [{ id: 101, lang: 'ar', text: LINES[0].ar }, { id: 103, lang: 'ar', text: 'أباجورة سقف جديدة.' }, { id: 102, lang: 'ar', text: LINES[1].ar }];
  const r = await s.call({ action: 'state', rows });
  assertEquals([r.status, r.body.voice, r.body.rows.map((x: Json) => x.state)], [200, true, ['ok', 'stale', 'none']]);
  const path = s.db.rows('seller_voice').find((x) => x.product_id === 101).path;
  assertEquals(r.body.rows.map((x: Json) => x.url ?? null), [`https://signed.test/seller-voice/${path}?token=t`, null, null]);
  delete s.storage['seller-voice/' + path]; // a row whose file is gone is no file
  assertEquals((await s.call({ action: 'state', rows: rows.slice(0, 1) })).body.rows, [{ id: 101, lang: 'ar', state: 'none' }]);
  assertEquals((await setup({ seller: { azure: false } }).call({ action: 'state', rows: rows.slice(0, 1) })).body, { rows: [{ id: 101, lang: 'ar', state: 'off' }], voice: false });
});

Deno.test('seller-voice stats: the counts as the caller\'s own session reads them (the database answers a member, not the server\'s key), with the cap', async () => {
  const s = setup({ ai: { voice_chars: 5000 } }); await s.call({ action: 'gen', only: [{ id: 101, lang: 'ar' }] });
  assertEquals(await s.call({ action: 'stats' }), { status: 200, body: { done: 1, chars_used: V.charsOf(LINES[0].ar), cap: 5000, last_at: null, voice: true } });
  const v = await setup({ who: 'viewer' }).call({ action: 'stats' }); // a member who sees the products reads them too
  assertEquals([v.status, v.body.done, v.body.cap], [200, 0, V.CAP_DEFAULT]);
});
