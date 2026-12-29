// deno-lint-ignore-file no-explicit-any
// ai-images handler tests (phase 5.4): a fake provider (records every request, answers from a queue) + the in-memory Supabase
// clients of ../_test/fakes.ts (service and per-member, with the storage fakes). No network.
import { assert, assertEquals, assertFalse } from 'jsr:@std/assert@1';
import { FRAME_NOTE } from '../_shared/magnific-bridge.js';
import { MAX_BUNDLE_REFS, parseCreate, shapePrompt } from '../_shared/ai-images.js'; // B2b: the bundle's shape, the same file the server runs
import { handler } from './index.ts';
import { concatMp4, mp4Info, muxMusic } from '../_shared/mp4-concat.js';
// video tools phase ح: Magnific's 5 Dec list as a module (tests/fixtures — no file permission: deno:test grants none)
import MG_TOON from '../../../tests/fixtures/magnific-video-models.mjs';
import { ENV, NOW, fakeDb } from '../_test/fakes.ts';
import { liveOf as hfLiveOf, parseDocs as hfParseDocs } from '../_shared/higgsfield-catalog.js';
import { ProviderError, aspectOf, magnific, shape } from './providers/magnific.ts';
import { BridgeError, magnificMcp, sseMessages } from './providers/magnific-mcp.ts';
import { GEMINI_IMAGE_MODELS, geminiImage } from './providers/gemini-image.ts';
import { CLOUDFLARE_IDS, cloudflareImage, mimeOf, neuronsOf } from './providers/cloudflare.ts';
import { falDownload, falInput, falMediaUrl, falResult, falStatus, falSubmit, queueUrl } from './providers/fal.ts';
import { runwayDownload, runwayInput, runwayMediaUrl, runwaySubmit, runwayTask } from './providers/runway.ts';
import { klingDownload, klingInput, klingMediaUrl, klingSubmit, klingTask } from './providers/kling.ts';
import { hfPrice, higgsfieldCancel, higgsfieldDownload, higgsfieldEstimate, higgsfieldInput, higgsfieldLinked, higgsfieldMediaUrl, higgsfieldPresets, higgsfieldStatus, higgsfieldSubmit, higgsfieldUpload, uploadType, videoHosts } from './providers/higgsfield.ts';

const KEY = 'magnific-test-key-0000';
const U = { admin: '00000000-0000-4000-8000-0000000000b1', add: '00000000-0000-4000-8000-0000000000b2', edit: '00000000-0000-4000-8000-0000000000b3', view: '00000000-0000-4000-8000-0000000000b4', mkt: '00000000-0000-4000-8000-0000000000b5' };
const MEMBERS: Record<string, { uid: string; admin?: unknown; add?: unknown; edit?: unknown; mkt?: unknown; agents?: string[]; imagine?: boolean }> = {
  'jwt-imagine': { uid: '00000000-0000-4000-8000-0000000000b6', imagine: true }, // 0291: an editor of «تخيّل» (roles × levels), nothing else
  'jwt-admin': { uid: U.admin, admin: true }, 'jwt-add': { uid: U.add, add: 'F' }, 'jwt-edit': { uid: U.edit, edit: 'F' }, 'jwt-view': { uid: U.view, add: 'P', edit: 'P' },
  'jwt-mkt': { uid: U.mkt, mkt: 'F' }, // phase 9.5.1: marketing.create F only
  'jwt-mkt-noai': { uid: U.mkt, mkt: 'F', agents: [] }, // 0185: marketing.create F, no assistant opened to him
};
const SB = '0b6f2f5e-1d2c-4a8b-9e3f-1234567890ab';
const BRAND = '22222222-3333-4444-8555-666666666666';
const PNG = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3]);
const WEBP = new Uint8Array([82, 73, 70, 70, 1, 2, 3, 4]);
const item = (extra: any = {}) => ({ nameEn: 'Kilim Pouf', nameAr: 'بوف كليم', material: 'Cotton', style: 'Boho', colors: ['BE', 'BK'], sizes: ['50×50'], main: SB + '/row1-main.webp', refs: [SB + '/row1-ref.webp', 'other/x.webp'], colorImages: { BK: SB + '/black.webp' }, slots: [], ...extra });
const batch = (extra: any = {}) => ({ id: SB, title: 'دفعة', brand_id: BRAND, type: 'Variable', state: { items: [item()] }, step: 6, status: 'draft', ...extra });
const SEED = { brands: [{ id: BRAND, name: 'Art Craft', code: 'AR', aliases: [] }], studio_batches: [batch()], sku_colors: [{ id: 1, name_en: 'Beige', name_ar: 'بيج', code: 'BE', hex: null }, { id: 2, name_en: 'Black', name_ar: 'أسود', code: 'BK', hex: null }],
  products: [{ id: 4001, sku: 'IBTARBE0999', name: 'Boho Cushion', lang: 'en', image_url: 'https://woo.test/wp-content/uploads/c.jpg' }, { id: 4002, sku: 'X', name: 'No photo', lang: 'en', image_url: null }] };
const FILES = { [`studio/${SB}/row1-main.webp`]: WEBP, [`studio/${SB}/row1-ref.webp`]: WEBP, [`studio/${SB}/black.webp`]: WEBP, [`studio/${SB}/gen-0-0-old.png`]: PNG };
const img = (bytes = PNG, mime = 'image/png') => ({ bytes, mime });

type Opts = { seed?: Record<string, any[]>; env?: Record<string, string>; replies?: unknown[]; startDown?: boolean; storage?: Record<string, Uint8Array>; fail?: (c: any) => any; photo?: Uint8Array | null; vault?: Record<string, string | null>; bridge?: any };
function setup({ seed = SEED, env = {}, replies = [], startDown = false, storage = { ...FILES }, fail, photo = PNG, vault, bridge }: Opts = {}) {
  let db: any = null;
  // 0029: the Vault doors of the bridge (service_role) over an in-memory map — the two names only, null removes
  const vaultRpc: Record<string, (args: any) => unknown> = vault ? {
    magnific_secret_get: ({ p_name }: any) => { if (!['magnific_mcp_client', 'magnific_mcp_tokens'].includes(p_name)) throw new Error('unknown secret'); return vault[p_name] ?? null; },
    magnific_secret_set: ({ p_name, p_value }: any) => { if (!['magnific_mcp_client', 'magnific_mcp_tokens'].includes(p_name)) throw new Error('unknown secret'); if (p_value === null) delete vault[p_name]; else vault[p_name] = p_value; return null; },
  } : {};
  // ai_image_run_start as 0025 defines it: the throttle, then this Cairo month's image credits (pending rows included) + the planned
  // credits against the cap → a cap row, else a pending row holding the credits and the estimate
  const cairoMonth = (iso: string) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit' }).format(new Date(iso));
  const start = async ({ p_row, p_cap_credits, p_credits, p_cost, p_throttle, p_window_minutes }: any) => {
    const rows = db.rows('ai_runs'); const since = new Date(Date.parse(NOW) - p_window_minutes * 60_000).toISOString();
    if (rows.filter((r: any) => r.created_by === p_row.created_by && r.created_at >= since).length >= p_throttle) return { result: 'busy' };
    const spent = rows.filter((r: any) => r.action === 'image' && r.source !== 'video' && cairoMonth(r.created_at) === cairoMonth(NOW)).reduce((t: number, r: any) => t + Number(r.credits || 0), 0); // 0187: a video tool's credits are its own cap's
    if (p_cap_credits != null && spent + p_credits > p_cap_credits) {
      const { data } = await db.from('ai_runs').insert({ created_at: NOW, ...p_row, action: 'image', status: 'cap', error: 'ai_cap', credits: 0, cost_usd: 0 }).select('id').single();
      return { result: 'cap', id: data.id };
    }
    const { data } = await db.from('ai_runs').insert({ created_at: NOW, ...p_row, action: 'image', status: 'pending', credits: p_credits, cost_usd: p_cost }).select('id').single();
    return { result: 'ok', id: data.id };
  };
  // ai_video_credits_start / ai_video_credits_used as 0187 defines them: the throttle, then this Cairo month's credits on the tool
  // (the cap rows left out) + the planned credits against the tool's cap → a cap row, else a pending row on the tool
  const vused = (tool: string) => db.rows('ai_runs').filter((r: any) => r.tool === tool && r.status !== 'cap' && cairoMonth(r.created_at) === cairoMonth(NOW)).reduce((t: number, r: any) => t + Number(r.credits || 0), 0);
  const vstart = async ({ p_row, p_tool, p_cap, p_credits, p_throttle, p_window_minutes }: any) => {
    const rows = db.rows('ai_runs'); const since = new Date(Date.parse(NOW) - p_window_minutes * 60_000).toISOString();
    if (rows.filter((r: any) => r.created_by === p_row.created_by && r.created_at >= since).length >= p_throttle) return { result: 'busy' };
    if (p_cap != null && vused(p_tool) + p_credits > p_cap) {
      const { data } = await db.from('ai_runs').insert({ created_at: NOW, created_by: p_row.created_by, label: p_row.label, action: 'image', source: 'video', tool: p_tool, status: 'cap', error: 'ai_cap', credits: 0, cost_usd: 0 }).select('id').single();
      return { result: 'cap', id: data.id, used: vused(p_tool) };
    }
    const { data } = await db.from('ai_runs').insert({ created_at: NOW, created_by: p_row.created_by, label: p_row.label, action: 'image', source: 'video', tool: p_tool, status: 'pending', credits: p_credits, cost_usd: 0 }).select('id').single();
    return { result: 'ok', id: data.id };
  };
  const paused: Record<string, boolean> = (globalThis as any).__pausedKeys ?? {};
  db = fakeDb(seed, { rpc: startDown ? {} : { ai_image_run_start: start, ai_video_credits_start: vstart, ai_video_credits_used: ({ p_tool }: any) => vused(p_tool), integration_paused: ({ p_key }: any) => paused[p_key] === true, ...vaultRpc }, storage, fail });
  const userDb = (jwt: string) => {
    const m = MEMBERS[jwt];
    return fakeDb({}, { rpc: m ? { has_perm: ({ key }: any) => (key === 'products.add' ? m.add ?? 'N' : key === 'products.edit' ? m.edit ?? 'N' : key === 'marketing.create' ? m.mkt ?? 'N' : 'N'), is_admin: () => m.admin ?? false,
      ai_agent_can: ({ p_agent }: any) => (m.agents ? m.agents.includes(p_agent) : true), imagine_can_edit: () => m.imagine === true || m.admin === true } : {} }); // 0185: open by default here
  };
  const asked: any[] = []; const queue = [...replies]; const during: any[] = [];
  const answer = async (kind: string, p: any) => {
    asked.push({ kind, ...structuredClone({ ...p, references: undefined, image: undefined }), refs: (p.references ?? (p.image ? [p.image] : [])).map((r: any) => [r.mime, r.bytes.length]), refUrls: (p.references ?? (p.image ? [p.image] : [])).map((r: any) => r.url ?? null) });
    during.push(db.rows('ai_runs').map((r: any) => [r.status, Number(r.credits), Number(r.cost_usd)]));
    const r = queue.shift(); if (r instanceof Error) throw r; if (r === undefined) throw new Error('no reply queued'); return r as any;
  };
  const provider = { generate: (p: any) => answer('generate', p), edit: (p: any) => answer('edit', p), probe: async () => { const r = queue.shift(); if (r instanceof Error) throw r; return r as any; } };
  const fetched: string[] = []; const fetchInits: any[] = [];
  const fetchFn = (async (url: string, init: any = {}) => { fetched.push(url); fetchInits.push(init); return photo && !/\/gone\b/.test(url) ? new Response(photo as BlobPart, { status: 200, headers: { "content-type": /\.png(\?|$)/.test(url.split('?')[0]) ? "image/png" : "image/jpeg" } }) : new Response("nope", { status: 404 }); }) as any;
  const deps = { env: { ...ENV, MAGNIFIC_API_KEY: KEY, ...env }, db, now: () => NOW, userDb, userId: async (jwt: string) => MEMBERS[jwt]?.uid ?? null, provider, fetch: fetchFn, bridge };
  return { db, asked, during, deps, storage, fetched, fetchInits };
}
// decision 11: a fake of the Magnific MCP layer — records every call; the tools answer from `tools` (a function a name)
function fakeBridge(tools: Record<string, (args: any) => unknown> = {}, extra: Partial<Record<'refresh' | 'exchangeCode', (...a: any[]) => any>> = {}) {
  const calls: any[] = [];
  const TOKENS = { access_token: 'at-1', refresh_token: 'rt-1', expires_at: '2026-11-02T00:00:00.000Z', account: 'owner@ibtekr.club' };
  const bridge = {
    calls,
    pkce: async () => ({ verifier: 'v'.repeat(64), challenge: 'challenge-1' }),
    authUrl: async (clientId: string, redirectUri: string, state: string, challenge: string) => { calls.push({ op: 'authUrl', clientId, redirectUri, state, challenge }); return `https://auth.test/auth?client_id=${clientId}&state=${state}&code_challenge=${challenge}&redirect_uri=${encodeURIComponent(redirectUri)}`; },
    exchangeCode: async (clientId: string, redirectUri: string, code: string, verifier: string) => { calls.push({ op: 'exchangeCode', clientId, redirectUri, code, verifier }); return extra.exchangeCode ? extra.exchangeCode() : { ...TOKENS }; },
    refresh: async (clientId: string, tokens: any) => { calls.push({ op: 'refresh', clientId, had: tokens.refresh_token }); return extra.refresh ? extra.refresh() : { ...TOKENS, access_token: 'at-2', refresh_token: 'rt-2' }; },
    callTool: async (accessToken: string, name: string, args: any) => { calls.push({ op: 'tool', accessToken, name, args: structuredClone(args) }); const fn = tools[name]; if (!fn) throw new BridgeError('mcp_error', null, 'unknown tool ' + name); return fn(args); },
  };
  return bridge;
}
const LINKED = { magnific_mcp_client: JSON.stringify({ client_id: 'client-1' }), magnific_mcp_tokens: JSON.stringify({ access_token: 'at-1', refresh_token: 'rt-1', expires_at: '2026-11-02T00:00:00.000Z', account: 'owner@ibtekr.club' }) };
const PROJECT = 'f3b8e918-1fac-49a7-9196-8d22ca637a8e';
async function call(deps: any, body: unknown, jwt: string | null = 'jwt-add') {
  const res = await handler(new Request('http://x/ai-images', { method: 'POST', headers: { 'content-type': 'application/json', ...(jwt ? { authorization: 'Bearer ' + jwt } : {}) }, body: JSON.stringify(body) }), deps);
  return { res, body: await res.json() };
}
const GEN = { action: 'generate', batch_id: SB, index: 0, slot: 0 };

Deno.test('auth: a member JWT only; generate needs products.add = F (or the admin), create products.add or products.edit, probe the admin', async () => {
  const { deps } = setup({ replies: [{ images: [img()], credits: 75 }] });
  assertEquals((await call(deps, GEN, null)).res.status, 401);
  assertEquals((await call(deps, GEN, 'jwt-nobody')).res.status, 401);
  assertEquals((await call(deps, GEN, 'jwt-view')).res.status, 401);
  assertEquals((await call(deps, GEN, 'jwt-edit')).res.status, 401, 'products.edit alone does not generate studio slots');
  assertEquals((await call(deps, { action: 'create', source: 'text', shape: 'studio', prompt: 'a mug' }, 'jwt-view')).res.status, 401);
  assertEquals((await call(deps, { action: 'probe' }, 'jwt-add')).res.status, 401);
  assertEquals((await call(deps, { action: 'dance' }, 'jwt-add')).body.error, 'unknown_action');
  assertEquals((await call(deps, GEN, 'jwt-add')).res.status, 200);
});

Deno.test('generate: the item\'s reference photos of its batch only, the slot prompt, the product size; the image saved in bucket studio under the batch; one ai_runs row with the provider\'s credits', async () => {
  const { deps, asked, db, storage, during } = setup({ replies: [{ images: [img()], credits: 75 }] });
  const { res, body } = await call(deps, GEN);
  assertEquals(res.status, 200);
  assertEquals([body.result, body.bucket, body.credits, body.model], ['ok', 'studio', 75, 'seedream-5-pro']);
  assert(/^0b6f2f5e-1d2c-4a8b-9e3f-1234567890ab\/gen-0-0-[0-9a-z]+\.png$/.test(body.path), body.path);
  assertEquals(storage[`studio/${body.path}`], PNG, 'the image is in the bucket');
  assertEquals(asked.length, 1);
  assertEquals([asked[0].kind, asked[0].model, asked[0].width, asked[0].height, asked[0].count], ['generate', 'seedream-5-pro', 700, 800, 1]);
  assert(asked[0].refUrls.every((u: string) => /^https:\/\/signed\.test\/studio\//.test(u)), 'the references go with signed links of the bucket');
  assertEquals(asked[0].refs, [['image/webp', 8], ['image/webp', 8]], 'the main photo and the reference of this batch; other/x.webp never read');
  assert(asked[0].prompt.includes('Kilim Pouf, made of Cotton, Boho style by the handmade brand Art Craft') && asked[0].prompt.includes('studio background'), asked[0].prompt);
  assertEquals(during[0], [['pending', 75, 0.15]], 'the planned credits are held while the call runs');
  const run = db.rows('ai_runs')[0];
  assertEquals([run.action, run.source, run.label, run.batch_id, run.item_index, run.model, run.status, run.credits, Number(run.cost_usd), run.output], ['image', 'studio', 'Kilim Pouf', SB, 0, 'seedream-5-pro', 'ok', 75, 0.15, { paths: [body.path], bucket: 'studio', provider: 'magnific' }]);
  assertFalse(JSON.stringify(db.rows('ai_runs')).includes('studio background'), 'no prompt in the row');
  assertEquals(db.rows('studio_batches')[0].state, batch().state, 'the batch is not written');
});

// phase 11 (decisions 14 / 15): the tool's provider from the settings row «ai» — a direct provider (openai / gemini) answers instead
// of Magnific, its cost in USD on the content cap (ai_run_start) at 0 credits; the image style of «ai_rules» rides the prompt
Deno.test('providers: settings pick openai for the studio → deps.providers.openai answers, the run row holds USD at 0 credits (the content cap), the style suffix rides the prompt; gemini for the tool; Magnific stays for the campaign; a direct key missing → 503 with the provider', async () => {
  const seed = { ...SEED, settings: [
    { section: 'ai', data: { providers: { image: { default: 'magnific', tools: { studio: 'openai', tool: 'gemini' }, models: { gemini: 'gemini-2.5-flash-image' } } }, monthly_limit_usd: 0.5 } },
    { section: 'ai_rules', data: { style: 'هاندميد دافي', imgNo: ['نصوص مكتوبة'] } }] };
  const direct: any[] = [];
  const mk = (name: string) => ({ generate: async (p: any) => { direct.push({ name, model: p.model, prompt: p.prompt, refs: p.references.length, w: p.width, h: p.height }); return { images: [img()], credits: null }; }, edit: async (p: any) => { direct.push({ name, edit: p.op }); return { images: [img()], credits: null }; }, probe: async () => ({}) });
  const { deps, asked, db } = setup({ seed, replies: [{ images: [img()], credits: 75 }], env: { OPENAI_API_KEY: 'sk-x', GEMINI_API_KEY: 'g-x' } });
  // ai_run_start of the content cap (0024): the reserve against the month's USD
  let spent = 0;
  (deps.db as any).rpc = ((orig) => async (name: string, args: any) => {
    if (name !== 'ai_run_start') return orig(name, args);
    if (args.p_cap != null && spent + args.p_reserve > args.p_cap) { const { data } = await db.from('ai_runs').insert({ created_at: NOW, ...args.p_row, status: 'cap', error: 'ai_cap', credits: 0, cost_usd: 0 }).select('id').single(); return { data: { result: 'cap', id: data.id }, error: null }; }
    spent += args.p_reserve; const { data } = await db.from('ai_runs').insert({ created_at: NOW, ...args.p_row, status: 'pending', credits: 0, cost_usd: args.p_reserve }).select('id').single(); return { data: { result: 'ok', id: data.id }, error: null };
  })((deps.db as any).rpc.bind(deps.db));
  (deps as any).providers = { openai: mk('openai'), gemini: mk('gemini') };
  const g = await call(deps, GEN);
  assertEquals([g.res.status, g.body.provider, g.body.model, g.body.credits, g.body.cost_usd], [200, 'openai', 'gpt-image-2', 0, 0.17], JSON.stringify(g.body));
  assertEquals(direct.length, 1); assertEquals([direct[0].name, direct[0].model, direct[0].refs, direct[0].w, direct[0].h], ['openai', 'gpt-image-2', 2, 700, 800]);
  assert(direct[0].prompt.endsWith(' Style: هاندميد دافي. Never: نصوص مكتوبة'), direct[0].prompt.slice(-80));
  assertEquals(asked.length, 0, 'Magnific not called');
  const run = db.rows('ai_runs').find((r: any) => r.source === 'studio');
  assertEquals([run.model, run.status, Number(run.credits), Number(run.cost_usd), run.output.provider], ['gpt-image-2', 'ok', 0, 0.17, 'openai']);
  // the tool on gemini with the row's model
  const t = await call(deps, { action: 'create', source: 'text', prompt: 'A kilim pouf', shape: 'studio', count: 1 }, 'jwt-add');
  assertEquals([t.res.status, t.body.provider, t.body.model], [200, 'gemini', 'gemini-2.5-flash-image'], JSON.stringify(t.body));
  assertEquals(direct[1].name, 'gemini');
  // the USD cap of the content settings (0.5): 0.17 + 0.04 held, a third gpt-image call (0.17) still passes, then the cap refuses
  const c3 = await call(deps, GEN); assertEquals(c3.res.status, 200);
  const c4 = await call(deps, GEN); assertEquals([c4.res.status, c4.body], [402, { error: 'ai_cap' }]);
  // a direct provider without its key → 503 with the provider named; Magnific (the campaign default) still answers
  const noKey = setup({ seed, replies: [], env: { GEMINI_API_KEY: 'g-x' } }); (noKey.deps as any).providers = { openai: mk('openai'), gemini: mk('gemini') };
  (noKey.deps.db as any).rpc = ((orig) => async (name: string, args: any) => (name === 'ai_run_start' ? { data: { result: 'ok', id: (await db.from('ai_runs').insert({ created_at: NOW, ...args.p_row, status: 'pending' }).select('id').single()).data.id }, error: null } : orig(name, args)))((noKey.deps.db as any).rpc.bind(noKey.deps.db));
  const nk = await call(noKey.deps, GEN);
  assertEquals([nk.res.status, nk.body], [503, { error: 'not_configured', configured: false, provider: 'openai' }]);
});

Deno.test('generate: a color slot adds the color\'s photo and name; the listed model and a social size; the provider\'s silence on credits = the estimate', async () => {
  const { deps, asked, db } = setup({ replies: [{ images: [img(WEBP, 'image/webp')], credits: null }] });
  const { body } = await call(deps, { ...GEN, slot: 'color:BK', model: 'seedream-5-lite', size: '1080x1080' });
  assertEquals([body.credits, body.model], [50, 'seedream-5-lite']);
  assert(body.path.includes('/gen-0-cBK-') && body.path.endsWith('.webp'));
  assertEquals(asked[0].refs.length, 3); assert(asked[0].prompt.includes('in Black'));
  assertEquals([asked[0].width, asked[0].height], [1080, 1080]);
  assertEquals(db.rows('ai_runs')[0].credits, 50);
});

Deno.test('generate: no item / archived / an item without a readable photo / a bad body → 404 / 400 with no call and no row', async () => {
  const { deps, asked, db } = setup({ seed: { ...SEED, studio_batches: [batch(), { ...batch({ id: '11111111-2222-4333-8444-555555555555', archived_at: NOW }) }] } });
  assertEquals((await call(deps, { ...GEN, index: 3 })).res.status, 404);
  assertEquals((await call(deps, { ...GEN, batch_id: '11111111-2222-4333-8444-555555555555' })).res.status, 404);
  assertEquals((await call(deps, { ...GEN, slot: 9 })).body.field, 'slot');
  const bare = setup({ seed: { ...SEED, studio_batches: [batch({ state: { items: [item({ main: 'other/x.webp', refs: [], colorImages: {} })] } })] } });
  assertEquals((await call(bare.deps, GEN)).body.field, 'reference');
  assertEquals(asked.length + bare.asked.length, 0); assertEquals(db.rows('ai_runs').length + bare.db.rows('ai_runs').length, 0);
});

Deno.test('no MAGNIFIC_API_KEY → 503 not_configured after the reservation, no call, the row says so at 0 credits', async () => {
  const { deps, asked, db } = setup({ env: { MAGNIFIC_API_KEY: '' } });
  const { res, body } = await call(deps, GEN);
  assertEquals([res.status, body.error, asked.length], [503, 'not_configured', 0]);
  assertEquals([db.rows('ai_runs')[0].status, db.rows('ai_runs')[0].error, db.rows('ai_runs')[0].credits, Number(db.rows('ai_runs')[0].cost_usd)], ['error', 'not_configured', 0, 0]);
});

Deno.test('the provider: busy (429 / 5xx / timeout) → 429 busy and the planned credits kept; the key refused → 503; a refusal → 200 refused at 0; no usable image → 502', async () => {
  const run = async (reply: unknown) => { const s = setup({ replies: [reply] }); const r = await call(s.deps, GEN); return { ...r, row: s.db.rows('ai_runs')[0] }; };
  const busy = await run(new ProviderError('busy', 503)); assertEquals([busy.res.status, busy.body.error, busy.row.status, busy.row.credits], [429, 'busy', 'error', 75]);
  const nk = await run(new ProviderError('not_configured', 401)); assertEquals([nk.res.status, nk.row.error, nk.row.credits], [503, 'not_configured', 0]);
  const ref = await run(new ProviderError('refused', 422)); assertEquals([ref.res.status, ref.body.result, ref.row.status, ref.row.credits], [200, 'refused', 'refused', 0]);
  const none = await run({ images: [], credits: 30 }); assertEquals([none.res.status, none.body.error, none.row.status, none.row.credits], [502, 'ai_error', 'error', 30]);
  const boom = await run(new Error('kaput')); assertEquals([boom.res.status, boom.row.error], [502, 'ai_error']);
});

Deno.test('the images\' monthly cap (settings «ai».image_monthly_credits) counts this Cairo month\'s image credits: over it → 402 ai_cap and a cap row, no call; within it → the call', async () => {
  const earlier = { created_at: NOW, created_by: U.add, action: 'image', source: 'tool', model: 'seedream-5-pro', status: 'ok', credits: 150, cost_usd: 0.3 };
  const lastMonth = { ...earlier, created_at: '2026-09-25T10:00:00.000Z', credits: 9000 };
  const writeRun = { ...earlier, action: 'write', source: 'data', credits: 0, cost_usd: 5 };
  const over = setup({ seed: { ...SEED, settings: [{ section: 'ai', data: { image_monthly_credits: 200 } }], ai_runs: [earlier, lastMonth, writeRun] }, replies: [{ images: [img()], credits: 75 }] });
  const r1 = await call(over.deps, GEN);
  assertEquals([r1.res.status, r1.body.error, over.asked.length], [402, 'ai_cap', 0]);
  assertEquals(over.db.rows('ai_runs').at(-1).status, 'cap');
  const within = setup({ seed: { ...SEED, settings: [{ section: 'ai', data: { image_monthly_credits: 300 } }], ai_runs: [earlier, lastMonth, writeRun] }, replies: [{ images: [img()], credits: 75 }] });
  assertEquals((await call(within.deps, GEN)).res.status, 200, 'last month and the content runs do not count');
  const secret = setup({ env: { IMAGE_MONTHLY_CREDITS: '70' }, replies: [{ images: [img()], credits: 75 }] });
  assertEquals((await call(secret.deps, GEN)).res.status, 402, 'the secret is the fallback cap');
});

Deno.test('a member with THROTTLE calls in the last 10 minutes gets 429 busy with no call; no reservation (the RPC missing) → no call', async () => {
  const many = Array.from({ length: 60 }, (_, i) => ({ created_at: new Date(Date.parse(NOW) - i * 1000).toISOString(), created_by: U.add, action: 'image', source: 'tool', status: 'ok', credits: 1, cost_usd: 0 }));
  const t = setup({ seed: { ...SEED, ai_runs: many }, replies: [{ images: [img()], credits: 75 }] });
  assertEquals((await call(t.deps, GEN)).res.status, 429); assertEquals(t.asked.length, 0);
  const down = setup({ startDown: true, replies: [{ images: [img()], credits: 75 }] });
  assertEquals((await call(down.deps, GEN)).res.status, 502); assertEquals(down.asked.length, 0);
});

Deno.test('edit a studio image: products.add; the path of its batch only; the op prompt; the result next to the batch; an instruction needs words', async () => {
  const { deps, asked, storage } = setup({ replies: [{ images: [img()], credits: 40 }] });
  const { res, body } = await call(deps, { action: 'edit', batch_id: SB, index: 0, path: SB + '/gen-0-0-old.png', op: 'instruction', prompt: 'lighter background' });
  assertEquals([res.status, body.result, body.bucket, body.credits], [200, 'ok', 'studio', 40]);
  assert(/\/edit-0-[0-9a-z]+\.png$/.test(body.path)); assertEquals(storage[`studio/${body.path}`], PNG);
  assertEquals([asked[0].kind, asked[0].op, asked[0].refs], ['edit', 'instruction', [['image/png', 11]]]);
  assert(asked[0].prompt.includes('lighter background'));
  assertEquals((await call(deps, { action: 'edit', batch_id: SB, path: 'other/x.webp', op: 'upscale' })).body.field, 'path');
  assertEquals((await call(deps, { action: 'edit', batch_id: SB, path: SB + '/missing.png', op: 'upscale' })).res.status, 404);
  assertEquals((await call(deps, { action: 'edit', batch_id: SB, path: SB + '/gen-0-0-old.png', op: 'instruction' })).body.field, 'prompt');
  assertEquals((await call(deps, { action: 'edit', batch_id: SB, path: SB + '/gen-0-0-old.png', op: 'upscale' }, 'jwt-edit')).res.status, 401);
});

Deno.test('edit a product\'s image: products.edit; the mirror\'s https photo fetched by the server from the site\'s host only (no redirects); the result in bucket ai-images under the member; no photo → 404', async () => {
  const foreign = [{ id: 4003, sku: 'Y', name: 'Elsewhere', lang: 'en', image_url: 'https://evil.test/wp-content/uploads/c.jpg' }, { id: 4004, sku: 'Z', name: 'Plain', lang: 'en', image_url: 'http://woo.test/c.jpg' },
    { id: 4005, sku: 'W', name: 'CDN', lang: 'en', image_url: 'https://cdn.woo.test/c.jpg' }];
  const { deps, asked, storage, fetched, fetchInits, db } = setup({ seed: { ...SEED, products: [...SEED.products, ...foreign] }, env: { IMAGE_HOSTS: 'cdn.woo.test, Other.Test' }, replies: [{ images: [img(WEBP, 'image/webp')], credits: 20 }, { images: [img()], credits: 20 }] });
  const { res, body } = await call(deps, { action: 'edit', product_id: 4001, op: 'remove_bg', options: { bg: 'white' } }, 'jwt-edit');
  assertEquals([res.status, body.bucket], [200, 'ai-images']);
  assert(body.path.startsWith(U.edit + '/') && body.path.endsWith('-1.webp'), body.path);
  assertEquals(storage[`ai-images/${body.path}`], WEBP);
  assertEquals(fetched, ['https://woo.test/wp-content/uploads/c.jpg']);
  assertEquals([fetchInits[0].redirect, fetchInits[0].signal instanceof AbortSignal], ['error', true], 'no redirects, a time limit');
  assertEquals([asked[0].op, asked[0].options], ['remove_bg', { bg: 'white' }]); assert(asked[0].prompt.includes('white'));
  assertEquals((await call(deps, { action: 'edit', product_id: 4003, op: 'upscale' }, 'jwt-edit')).res.status, 404, 'another host is never fetched');
  assertEquals((await call(deps, { action: 'edit', product_id: 4004, op: 'upscale' }, 'jwt-edit')).res.status, 404, 'plain http is never fetched');
  assertEquals(fetched.length, 1);
  assertEquals((await call(deps, { action: 'edit', product_id: 4005, op: 'upscale' }, 'jwt-edit')).res.status, 200, 'a host listed in IMAGE_HOSTS is allowed');
  assertEquals(fetched.at(-1), 'https://cdn.woo.test/c.jpg');
  assertEquals([db.rows('ai_runs')[0].product_id, db.rows('ai_runs')[0].label, db.rows('ai_runs')[0].source], [4001, 'Boho Cushion', 'edit']);
  assertEquals((await call(deps, { action: 'edit', product_id: 4002, op: 'upscale' }, 'jwt-edit')).res.status, 404);
  assertEquals((await call(deps, { action: 'edit', product_id: 4001, op: 'upscale' }, 'jwt-add')).res.status, 401, 'products.add alone does not edit site products');
});

Deno.test('create (the tool): text → the shape prompt, N images at the asked size in bucket ai-images under the member, credits × N held; from a photo (base64) or a product\'s photo as the reference', async () => {
  const { deps, asked, storage, during, db } = setup({ replies: [{ images: [img(), img(WEBP, 'image/webp'), img()], credits: 160 }, { images: [img()], credits: 50 }, { images: [img()], credits: null }] });
  const r = await call(deps, { action: 'create', source: 'text', shape: 'home', prompt: 'a macrame bag', count: 3, size: '1080x1350', model: 'seedream-5-lite' }, 'jwt-edit');
  assertEquals([r.res.status, r.body.result, r.body.bucket, r.body.paths.length, r.body.credits], [200, 'ok', 'ai-images', 3, 160]);
  assert(r.body.paths.every((p: string) => p.startsWith(U.edit + '/')) && r.body.paths[1].endsWith('-2.webp'));
  assertEquals(Object.keys(storage).filter((k) => k.startsWith('ai-images/')).length, 3);
  assertEquals([asked[0].count, asked[0].width, asked[0].height, asked[0].refs], [3, 1080, 1350, []]);
  assert(asked[0].prompt.includes('Egyptian home') && asked[0].prompt.endsWith('a macrame bag'));
  assertEquals(during[0], [['pending', 150, 0.3]], '3 × 50 held');
  const b64 = btoa(String.fromCharCode(...new Uint8Array(120).fill(7))); // valid base64 of 120 bytes (no padding), long enough for the check
  const r2 = await call(deps, { action: 'create', source: 'image', shape: 'studio', image: { media_type: 'image/png', data: b64 } }, 'jwt-add');
  assertEquals([r2.res.status, asked[1].refs.length, asked[1].refs[0][0]], [200, 1, 'image/png']);
  const r3 = await call(deps, { action: 'create', source: 'image', shape: 'detail', product_id: 4001 }, 'jwt-add');
  assertEquals([r3.res.status, asked[2].refs, r3.body.credits], [200, [['image/jpeg', 11]], 75]);
  assert(asked[2].prompt.includes('Boho Cushion'));
  assertEquals(db.rows('ai_runs').map((x: any) => [x.source, x.product_id, x.credits]), [['tool', null, 160], ['tool', null, 50], ['tool', 4001, 75]]);
  assertEquals((await call(deps, { action: 'create', source: 'image', shape: 'studio', product_id: 4002 }, 'jwt-add')).body.field, 'image', 'a product without a photo');
  assertEquals((await call(deps, { action: 'create', source: 'text', shape: 'studio', prompt: 'x', count: 5 }, 'jwt-add')).body.field, 'count');
});

Deno.test('create shape size (decision 15, the images tool): the product\'s photo as the reference, the dimension-drawing words with its numbers (the largest size drawn, the rest in the table), the run labelled «— المقاس»; letters alone → 400 sizes', async () => {
  const { deps, asked, db } = setup({ replies: [{ images: [img()], credits: 75 }] });
  const r = await call(deps, { action: 'create', source: 'image', shape: 'size', product_id: 4001, sizes: ['40×50', '60×90 cm', 'M'], prompt: 'show the strap' }, 'jwt-edit');
  assertEquals([r.res.status, r.body.result, r.body.paths.length, asked[0].refs], [200, 'ok', 1, [['image/jpeg', 11]]]);
  assert(asked[0].prompt.startsWith('A clean technical line-drawing') && asked[0].prompt.includes('"90 CM"') && asked[0].prompt.includes('"60 CM"') && asked[0].prompt.includes('40 × 50 cm') && asked[0].prompt.endsWith('show the strap'), asked[0].prompt);
  assertEquals([db.rows('ai_runs')[0].label, db.rows('ai_runs')[0].product_id], ['Boho Cushion — المقاس', 4001]);
  assertEquals((await call(deps, { action: 'create', source: 'image', shape: 'size', product_id: 4001, sizes: ['M'] }, 'jwt-edit')).body.field, 'sizes');
  assertEquals((await call(deps, { action: 'create', source: 'text', shape: 'size', prompt: 'x', sizes: ['40×50'] }, 'jwt-edit')).body.field, 'source');
});

Deno.test('create shape category (Safwat 22 Dec — 2026-12-22-category-ai.md decision 4): a square image from the description (and a reference photo when given) in the member\'s folder, the run named «صورة قسم · …»; another shape of size refused', async () => {
  const { deps, asked, db } = setup({ replies: [{ images: [img()], credits: 75 }, { images: [img()], credits: 20 }] });
  const r = await call(deps, { action: 'create', source: 'text', shape: 'category', prompt: 'wicker lamps on a wooden table', size: '1080x1080' }, 'jwt-add');
  assertEquals([r.res.status, r.body.result, r.body.bucket, r.body.paths.length], [200, 'ok', 'ai-images', 1]);
  assertEquals([asked[0].width, asked[0].height, asked[0].count, asked[0].refs], [1080, 1080, 1, []]);
  assert(asked[0].prompt.includes('square category image') && asked[0].prompt.endsWith('The image: wicker lamps on a wooden table') && !asked[0].prompt.includes('7:8'), asked[0].prompt);
  assertEquals([db.rows('ai_runs')[0].label, db.rows('ai_runs')[0].source], ['صورة قسم · wicker lamps on a wooden table', 'tool']);
  const b64 = btoa(String.fromCharCode(...new Uint8Array(120).fill(7)));
  const r2 = await call(deps, { action: 'create', source: 'image', shape: 'category', prompt: 'the same lamp, warm light', image: { media_type: 'image/png', data: b64 }, model: 'gemini-2-5-flash' }, 'jwt-add');
  assertEquals([r2.res.status, asked[1].refs.length], [200, 1]);
  assert(asked[1].prompt.includes('Use the product in the reference photo as the subject'));
  assertEquals((await call(deps, { action: 'create', source: 'text', shape: 'category', prompt: 'x', size: '1080x1350' }, 'jwt-add')).body.field, 'size');
  assertEquals((await call(deps, { action: 'create', source: 'text', shape: 'category' }, 'jwt-add')).body.field, 'prompt');
  assertEquals((await call(deps, { action: 'create', source: 'text', shape: 'category', prompt: 'x' }, 'jwt-view')).res.status, 401);
  assertEquals(asked.length, 2, 'nothing asked of the provider for a refused body');
});

Deno.test('webp (decision 7): the browser\'s WebP of a result replaces the original under the same name — a tool path in the member\'s own folder (the admin any), a studio path with products.add and its batch; the run row\'s path renamed; RIFF/WEBP bytes only; no credits', async () => {
  const WEBP_FULL = new Uint8Array([0x52, 0x49, 0x46, 0x46, 20, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20, 1, 2, 3, 4]);
  const b64 = btoa(String.fromCharCode(...WEBP_FULL));
  const { deps, db, storage } = setup({ replies: [{ images: [img()], credits: 75 }, { images: [img()], credits: 50 }] });
  // a tool result (png) of jwt-add, then its WebP
  const made = await call(deps, { action: 'create', source: 'text', shape: 'home', prompt: 'a bag', model: 'seedream-5-lite' });
  const original = made.body.path as string; assert(original.endsWith('-1.png'), original);
  const runs = db.rows('ai_runs').length;
  const r = await call(deps, { action: 'webp', bucket: 'ai-images', path: original, run_id: made.body.run_id, image: { data: b64 } });
  const target = original.replace(/\.png$/, '.webp');
  assertEquals([r.res.status, r.body], [200, { result: 'ok', bucket: 'ai-images', path: target }]);
  assertEquals([storage['ai-images/' + original], Array.from(storage['ai-images/' + target])], [undefined, Array.from(WEBP_FULL)], 'the WebP under the same name, the original gone');
  assertEquals(db.calls.filter((c: any) => c.op === 'upload').at(-1).args, { path: target, contentType: 'image/webp', upsert: true });
  assertEquals([db.row('ai_runs', made.body.run_id).output.paths, db.rows('ai_runs').length], [[target], runs], 'the row renamed, no new row');
  // not the member's folder (jwt-edit on jwt-add's path), nor products.view; a missing original 404; bytes that are not WebP 400
  assertEquals((await call(deps, { action: 'webp', bucket: 'ai-images', path: target, image: { data: b64 } }, 'jwt-edit')).res.status, 401);
  assertEquals((await call(deps, { action: 'webp', bucket: 'ai-images', path: target, image: { data: b64 } }, 'jwt-view')).res.status, 401);
  assertEquals((await call(deps, { action: 'webp', bucket: 'ai-images', path: U.add + '/nothing.png', image: { data: b64 } })).res.status, 404);
  assertEquals((await call(deps, { action: 'webp', bucket: 'ai-images', path: target, image: { data: btoa('not an image at all!') } })).body.field, 'image');
  assertEquals((await call(deps, { action: 'webp', bucket: 'other', path: target, image: { data: b64 } })).body.field, 'bucket');
  assertEquals((await call(deps, { action: 'webp', bucket: 'ai-images', path: '../x.png', image: { data: b64 } })).body.field, 'path');
  // the admin may convert another member's result; a studio path needs products.add and an existing batch; jwt-edit cannot
  const again = await call(deps, { action: 'webp', bucket: 'ai-images', path: target, image: { data: b64 } }, 'jwt-admin');
  assertEquals([again.res.status, again.body.path], [200, target], 'already WebP: rewritten in place (upsert), nothing removed');
  const st = await call(deps, { action: 'webp', bucket: 'studio', path: SB + '/gen-0-0-old.png', image: { data: b64 } });
  assertEquals([st.res.status, st.body.path, storage[`studio/${SB}/gen-0-0-old.png`]], [200, SB + '/gen-0-0-old.webp', undefined]);
  // decision 14: a result the batch points at (a slot) follows the rename in the batch's state
  const slotted = setup({ seed: { studio_batches: [batch({ state: { items: [item({ slots: [SB + '/row1-main.webp', SB + '/gen-0-imp-s-1.png'] })], imgCount: 4 } })] }, storage: { [`studio/${SB}/gen-0-imp-s-1.png`]: new Uint8Array([1, 2, 3]) } });
  const sl = await call(slotted.deps, { action: 'webp', bucket: 'studio', path: SB + '/gen-0-imp-s-1.png', image: { data: b64 } });
  assertEquals(sl.res.status, 200);
  assertEquals(slotted.db.row('studio_batches', SB).state.items[0].slots, [SB + '/row1-main.webp', SB + '/gen-0-imp-s-1.webp'], 'the slot renamed with the object');
  assertEquals(slotted.db.row('studio_batches', SB).state.imgCount, 4, 'the rest of the state as it was');
  assertEquals(slotted.db.writes('studio_batches').length, 1, 'one write for the rename; a path nobody points at writes nothing');
  assertEquals((await call(deps, { action: 'webp', bucket: 'studio', path: SB + '/gen-0-0-old.webp', image: { data: b64 } }, 'jwt-edit')).res.status, 401);
  assertEquals((await call(deps, { action: 'webp', bucket: 'studio', path: 'ffffffff-1d2c-4a8b-9e3f-1234567890ab/gen-0-0-old.png', image: { data: b64 } })).res.status, 404);
  assertFalse(db.rows('ai_runs').some((x: any) => x.action === 'image' && x.credits === 0 && x.status === 'ok'), 'nothing charged for a conversion');
});

Deno.test('import (decision 8): a queued Magnific set — the row\'s owner (or the admin) with the tool permission; links fetched from allowed hosts only, no redirects; stored under the importing member; one ai_runs row (source import, 0 credits); the row ok / partial / error with aligned paths; a partial set is finished next time; ok → 409', async () => {
  const CDN = 'https://pikaso.cdnpk.net/private/production/1/';
  const rows = [
    { id: 1, created_by: U.add, source: 'magnific', folder: 'ابتكر', label: 'Boho Cushion', product_id: 4001, urls: [CDN + 'a.jpg?token=exp=1~hmac=x', CDN + 'b.png?token=t', 'https://evil.test/c.jpg', CDN + 'gone.jpg'], refs: ['A', 'B', 'C', 'D'], status: 'pending', paths: null },
    { id: 2, created_by: U.edit, source: 'magnific', folder: 'ابتكر', label: 'Mug', product_id: null, urls: [CDN + 'm.jpg'], refs: ['M'], status: 'pending', paths: null },
    { id: 3, created_by: U.add, source: 'magnific', folder: null, label: null, product_id: null, urls: [CDN + 'z.jpg'], refs: ['Z'], status: 'ok', paths: [U.add + '/imp-old-1.jpg'] },
  ];
  const { deps, db, storage, fetched, fetchInits } = setup({ seed: { ...SEED, image_imports: rows } });
  assertEquals((await call(deps, { action: 'import', id: 1 }, 'jwt-view')).res.status, 401, 'the tool permission');
  assertEquals((await call(deps, { action: 'import', id: 1 }, 'jwt-edit')).res.status, 401, 'another member\'s row');
  assertEquals((await call(deps, { action: 'import', id: 9 })).res.status, 404);
  assertEquals((await call(deps, { action: 'import', id: 'x' })).body.field, 'id');
  assertEquals((await call(deps, { action: 'import', id: 3 })).res.status, 409, 'already imported');
  const r = await call(deps, { action: 'import', id: 1 });
  assertEquals([r.res.status, r.body.result, r.body.bucket, r.body.imported, r.body.failed, r.body.status, r.body.credits], [200, 'ok', 'ai-images', 2, 2, 'partial', 0]);
  assertEquals(r.body.paths.map((p: string) => p.replace(/imp-[a-z0-9]+-/, 'imp-S-')), [U.add + '/imp-S-1.jpg', U.add + '/imp-S-2.png'], 'the type from the answer, numbered by the link\'s place');
  assertEquals(fetched, [CDN + 'a.jpg?token=exp=1~hmac=x', CDN + 'b.png?token=t', CDN + 'gone.jpg'], 'evil.test never asked; the 404 counted as failed');
  assert(fetchInits.every((i: any) => i.redirect === 'error'));
  assertEquals(Object.keys(storage).filter((k) => k.startsWith('ai-images/')).length, 2);
  const run = db.rows('ai_runs').at(-1);
  assertEquals([run.action, run.source, run.label, run.product_id, run.credits, run.status, run.output.import_id, run.output.failed, run.output.paths.length], ['image', 'import', 'Boho Cushion', 4001, 0, 'ok', 1, 2, 2]);
  const row = db.row('image_imports', 1);
  assertEquals([row.status, row.paths.length, row.paths[2], row.paths[3], row.run_id, row.done_at], ['partial', 4, null, null, run.id, null]);
  // the next call finishes the partial set: the stored links are not fetched again, the bad host stays null, the 404 is retried
  const before = fetched.length;
  const r2 = await call(deps, { action: 'import', id: 1 });
  assertEquals([r2.res.status, r2.body.imported, r2.body.failed, r2.body.status, fetched.slice(before)], [200, 2, 2, 'partial', [CDN + 'gone.jpg']]);
  // the admin may import another member's row — stored under the admin
  const r3 = await call(deps, { action: 'import', id: 2 }, 'jwt-admin');
  assertEquals([r3.res.status, r3.body.status, r3.body.paths[0].startsWith(U.admin + '/imp-')], [200, 'ok', true]);
  assertEquals([db.row('image_imports', 2).status, typeof db.row('image_imports', 2).done_at], ['ok', 'string']);
  // every link failing → 502, the row error, the run row error
  const bad = setup({ seed: { ...SEED, image_imports: [{ id: 5, created_by: U.add, source: 'magnific', urls: ['https://evil.test/a.jpg'], status: 'pending' }] } });
  const r4 = await call(bad.deps, { action: 'import', id: 5 });
  assertEquals([r4.res.status, r4.body.error, bad.db.row('image_imports', 5).status, bad.db.row('image_imports', 5).error, bad.db.rows('ai_runs').at(-1).error], [502, 'ai_error', 'error', 'import_failed', 'import_failed']);
  assertFalse(JSON.stringify(bad.db.rows('ai_runs')).includes('evil.test'), 'no link in a run row');
});

Deno.test('import target studio (decision 9): the queued items become a studio batch of the importing member — the brand and maker named, the type, colors by code (unknown ones kept in unknownColors), Variable → colors × sizes, the photos under the batch in bucket studio (main / ref by their place), step 2; a retry finishes the photos on the same batch; products.add only', async () => {
  const CDN = 'https://pikaso.cdnpk.net/private/production/1/';
  const VENDOR = '33333333-4444-4555-8666-777777777777';
  const items = [
    { nameEn: 'Boho Cushion', nameAr: 'مخدة بوهيمي', vendorPrice: 350, colors: ['Beige', 'Black', 'Teal'], sizes: ['45×45', '50×50'], material: 'Cotton', style: 'Boho', weight: '0.4', stock: 3, images: [0, 1] },
    { nameEn: 'Stripe Pillow', nameAr: 'مخدة مخططة', vendorPrice: '280', colors: ['Beige'], sizes: [], images: [2, 3] },
  ];
  const rows = [{ id: 11, created_by: U.add, source: 'magnific', folder: 'ابتكر', label: 'دفعة Art Craft', urls: [CDN + 'a.jpg', CDN + 'b.png', CDN + 'gone.jpg', CDN + 'd.jpg'], refs: ['A', 'B', 'C', 'D'], status: 'pending', paths: null,
    target: 'studio', items, brand_id: BRAND, vendor_id: VENDOR, batch_type: 'Variable', batch_id: null }];
  const seed = { ...SEED, image_imports: rows, vendors: [{ id: VENDOR, woo_vendor_id: 7, name: 'Art Craft Store', status: 'active' }] };
  const { deps, db, storage, fetched } = setup({ seed });
  assertEquals((await call(deps, { action: 'import', id: 11 }, 'jwt-edit')).res.status, 401, 'products.edit alone makes no studio batch');
  const r = await call(deps, { action: 'import', id: 11 });
  assertEquals([r.res.status, r.body.target, r.body.bucket, r.body.imported, r.body.failed, r.body.status, r.body.items, r.body.credits], [200, 'studio', 'studio', 3, 1, 'partial', 2, 0]);
  const batch = db.rows('studio_batches').find((b: any) => b.id === r.body.batch_id);
  assert(batch, 'a batch was made');
  assertEquals([batch.title, batch.brand_id, batch.vendor_id, batch.type, batch.step, batch.status, batch.created_by], ['دفعة Art Craft — Variable · ' + NOW.slice(0, 10), BRAND, VENDOR, 'Variable', 2, 'draft', U.add]);
  const st = batch.state;
  assertEquals([st.type, st.brandId, st.brandName, st.vendorId, st.vendorName, st.imgCount, st.imported], ['Variable', BRAND, 'Art Craft', VENDOR, 'Art Craft Store', 4, { import_id: 11, source: 'magnific' }]);
  const [a, b] = st.items;
  assertEquals([a.nameEn, a.nameAr, a.vendorPrice, a.colors, a.unknownColors, a.sizes, a.material, a.style, a.weight, a.stock, a.onDemand, a.categories, a.slots, a.colorImages, a.sheetVariations], ['Boho Cushion', 'مخدة بوهيمي', 350, ['BE', 'BK'], ['Teal'], ['45×45', '50×50'], 'Cotton', 'Boho', '0.4', 3, false, [], [], {}, null]);
  assertEquals(a.variations.map((v: any) => [v.color, v.size, v.vendorPrice]), [['BE', '45×45', 350], ['BE', '50×50', 350], ['BK', '45×45', 350], ['BK', '50×50', 350]]);
  assert(a.main.startsWith(batch.id + '/row1-main-') && a.main.endsWith('.jpg') && a.refs.length === 1 && a.refs[0].startsWith(batch.id + '/row2-ref-') && a.refs[0].endsWith('.png'), JSON.stringify([a.main, a.refs]));
  assertEquals([b.nameEn, b.vendorPrice, b.colors, b.sizes, b.main, b.refs.length, b.variations.map((v: any) => [v.color, v.size])], ['Stripe Pillow', 280, ['BE'], [], null, 1, [['BE', null]]], 'the third link (404) was its main: none yet, the fourth is its reference');
  assertEquals(Object.keys(storage).filter((k) => k.startsWith('studio/' + batch.id + '/')).length, 3);
  const row = db.row('image_imports', 11);
  assertEquals([row.status, row.batch_id, row.paths[2], typeof row.run_id], ['partial', batch.id, null, 'number']);
  assertEquals([db.rows('ai_runs').at(-1).source, db.rows('ai_runs').at(-1).batch_id, db.rows('ai_runs').at(-1).credits, db.rows('ai_runs').at(-1).output.items], ['import', batch.id, 0, 2]);
  // the owner edits nothing; the retry fetches the missing link only, keeps the batch and fills the item's main photo
  const before = fetched.length;
  const r2 = await call(deps, { action: 'import', id: 11 });
  assertEquals([r2.res.status, r2.body.batch_id, r2.body.status, fetched.slice(before)], [200, batch.id, 'partial', [CDN + 'gone.jpg']]);
  assertEquals(db.rows('studio_batches').length, SEED.studio_batches.length + 1, 'no second batch');
  // a Simple set keeps the first color and size and makes no variations; no brand / maker → blank names, the title from the folder
  const simple = setup({ seed: { ...SEED, image_imports: [{ id: 12, created_by: U.admin, source: 'magnific', folder: 'ابتكر', label: null, urls: [CDN + 'x.jpg'], status: 'pending', target: 'studio', items: [{ nameEn: 'Mug', nameAr: 'مج', vendorPrice: 120, colors: ['Black', 'Beige'], sizes: ['S', 'M'], images: [0] }], batch_type: 'Simple' }] } });
  const r3 = await call(simple.deps, { action: 'import', id: 12 }, 'jwt-admin');
  const b3 = simple.db.rows('studio_batches').find((x: any) => x.id === r3.body.batch_id);
  assertEquals([r3.body.status, b3.title, b3.type, b3.brand_id, b3.state.brandName, b3.state.items[0].colors, b3.state.items[0].sizes, b3.state.items[0].variations, b3.state.items[0].main !== null], ['ok', 'ابتكر — Simple · ' + NOW.slice(0, 10), 'Simple', null, '', ['BK'], ['S'], [], true]);
  assertEquals(simple.db.row('image_imports', 12).status, 'ok');
});

Deno.test('share (decision 10 b): a batch\'s product photos become image_shares rows — a week\'s signed link, the product\'s name as the file name, pending; a photo already shared is skipped; products.add and the member\'s own batch; the chosen indexes only', async () => {
  const st = { items: [item({ nameEn: 'Kilim Pouf', main: SB + '/row1-main.webp' }), item({ nameEn: '', nameAr: '../مج: "x"/y\\z', main: SB + '/black.webp' }), item({ nameEn: 'No photo', main: null })] };
  const { deps, db } = setup({ seed: { ...SEED, studio_batches: [batch({ state: st, created_by: U.add })] } });
  assertEquals((await call(deps, { action: 'share', batch_id: SB }, 'jwt-edit')).res.status, 401);
  assertEquals((await call(deps, { action: 'share', batch_id: 'nope' })).body.field, 'batch_id');
  assertEquals((await call(deps, { action: 'share', batch_id: 'ffffffff-1d2c-4a8b-9e3f-1234567890ab' })).res.status, 404);
  const r = await call(deps, { action: 'share', batch_id: SB });
  assertEquals([r.res.status, r.body.shared, r.body.skipped], [200, 2, 1], 'the item without a photo is skipped');
  const rows = db.rows('image_shares');
  assertEquals(rows.map((x: any) => [x.created_by, x.batch_id, x.item_index, x.name, x.path, x.status, x.creation_ref]), [[U.add, SB, 0, 'Kilim Pouf.webp', SB + '/row1-main.webp', 'pending', null], [U.add, SB, 1, '. مج x y z.webp', SB + '/black.webp', 'pending', null]], 'the file name is a strict one: no path parts, quotes or colons');
  assert(rows[0].url.startsWith('https://signed.test/studio/') && Date.parse(rows[0].expires_at) - Date.parse(NOW) === 7 * 24 * 3600 * 1000, 'a week');
  assertEquals(db.calls.filter((c: any) => c.op === 'sign').map((c: any) => c.args.seconds), [604800, 604800]);
  // again: nothing new (already shared); the chosen indexes only on a fresh batch
  const r2 = await call(deps, { action: 'share', batch_id: SB });
  assertEquals([r2.body.shared, r2.body.skipped, db.rows('image_shares').length], [0, 3, 2]);
  const fresh = setup({ seed: { ...SEED, studio_batches: [batch({ state: st })] } });
  assertEquals((await call(fresh.deps, { action: 'share', batch_id: SB, indexes: [1] })).body, { result: 'ok', batch_id: SB, shared: 1, skipped: 0 });
});

Deno.test('import target batch (decision 10 c): the site\'s results land in the product\'s empty slots of the batch they were made for (in order, past imgCount kept); a partial set is finished next time without doubling; products.add and the member\'s own batch', async () => {
  const CDN = 'https://pikaso.cdnpk.net/private/production/1/';
  const st = { imgCount: 4, items: [item({ nameEn: 'Kilim Pouf', main: SB + '/row1-main.webp', slots: [SB + '/row1-main.webp'] }), item({ nameEn: 'Mug', main: SB + '/black.webp', slots: [] })] };
  const rows = [{ id: 21, created_by: U.add, source: 'magnific', folder: 'ابتكر', label: 'نتائج Magnific', urls: [CDN + 'a.jpg', CDN + 'b.png', CDN + 'gone.jpg', CDN + 'd.jpg'], refs: ['A', 'B', 'C', 'D'], status: 'pending', paths: null, target: 'batch', items: [{ index: 0, images: [0, 1, 2] }, { index: 1, images: [3] }, { index: 7, images: [0] }], batch_id: SB }];
  const { deps, db, fetched } = setup({ seed: { ...SEED, studio_batches: [batch({ state: st, created_by: U.add })], image_imports: rows } });
  assertEquals((await call(deps, { action: 'import', id: 21 }, 'jwt-edit')).res.status, 401);
  const r = await call(deps, { action: 'import', id: 21 });
  assertEquals([r.res.status, r.body.target, r.body.batch_id, r.body.imported, r.body.failed, r.body.status, r.body.placed], [200, 'batch', SB, 3, 1, 'partial', 3]);
  const items = db.row('studio_batches', SB).state.items;
  assertEquals(items[0].slots.length, 3); assertEquals(items[0].slots[0], SB + '/row1-main.webp', 'the filled slot stays');
  assert(items[0].slots[1].startsWith(SB + '/gen-0-imp-') && items[0].slots[1].endsWith('-1.jpg') && items[0].slots[2].endsWith('-2.png'));
  assert(items[1].slots[0].startsWith(SB + '/gen-1-imp-') && items[1].slots[0].endsWith('-4.jpg'));
  assertEquals(db.row('image_imports', 21).status, 'partial');
  assertEquals([db.rows('ai_runs').at(-1).source, db.rows('ai_runs').at(-1).batch_id, db.rows('ai_runs').at(-1).output.placed], ['import', SB, 3]);
  // the retry: the missing link only, placed once
  const before = fetched.length;
  const r2 = await call(deps, { action: 'import', id: 21 });
  assertEquals([r2.body.status, r2.body.placed, fetched.slice(before)], ['partial', 0, [CDN + 'gone.jpg']]);
  assertEquals(db.row('studio_batches', SB).state.items[0].slots.length, 3, 'nothing doubled');
});

Deno.test('probe: the admin only; the shape of the provider\'s account answer (keys and types, no values); no key → 503', async () => {
  const { deps } = setup({ replies: [{ credits: 756, plan: { name: 'Premium+' }, list: [1, 2] }] });
  const { res, body } = await call(deps, { action: 'probe' }, 'jwt-admin');
  assertEquals([res.status, body.provider, body.shape, body.models[0]], [200, 'magnific', { credits: 'number', plan: { name: 'string' }, list: { array: 'number' } }, 'seedream-5-pro']);
  // the outcome is a row for the diagnosis (T2): configured, the provider's status, the shape — 0 credits
  const row = deps.db.rows('ai_runs').at(-1);
  assertEquals([row.label, row.status, row.credits, row.output], ['probe', 'ok', 0, { probe: true, configured: true, status: 200, shape: body.shape }]);
  const nokey = setup({ env: { MAGNIFIC_API_KEY: '' } });
  assertEquals((await call(nokey.deps, { action: 'probe' }, 'jwt-admin')).res.status, 503);
  assertEquals([nokey.db.rows('ai_runs').at(-1).error, nokey.db.rows('ai_runs').at(-1).output.configured], ['not_configured', false]);
  const refused = setup({ replies: [new ProviderError('not_configured', 401)] });
  const r4 = await call(refused.deps, { action: 'probe' }, 'jwt-admin');
  assertEquals([r4.res.status, r4.body.status, refused.db.rows('ai_runs').at(-1).output], [503, 401, { probe: true, configured: true, status: 401, detail: null }]);
  assertFalse(JSON.stringify(body).includes('756'));
  const nk = setup({ env: { MAGNIFIC_API_KEY: '' } });
  assertEquals((await call(nk.deps, { action: 'probe' }, 'jwt-admin')).res.status, 503);
});

Deno.test('the Magnific layer (pinned T2): x-magnific-api-key, Seedream text route or -edit route with base64 references + aspect_ratio / resolution, one task an image polled at route/{task_id} until COMPLETED, data.generated downloaded; FAILED → ai_error or refused; 401/403 → not_configured, 429/5xx → busy; the cutout is synchronous on image_url; the upscaler route; no key → no request', async () => {
  const calls: { url: string; method: string; body: any; key: string }[] = [];
  const polls: Record<string, number> = {};
  const fetchFn = (async (url: string, init: any = {}) => {
    calls.push({ url, method: init.method ?? 'GET', body: init.body ? JSON.parse(init.body) : null, key: init.headers?.['x-magnific-api-key'] ?? '' });
    const m = /^https:\/\/api\.test\/v1\/ai(\/.+?)(?:\/(t\d))?$/.exec(url);
    if (m && init.method === 'POST' && m[1] === '/beta/remove-background') return Response.json({ original: 'https://cdn.test/o.png', high_resolution: 'https://cdn.test/hr.png', url: 'https://cdn.test/u.png' });
    if (m && init.method === 'POST') return Response.json({ data: { task_id: 't' + calls.filter((c) => c.method === 'POST').length, status: 'CREATED', generated: [] } });
    if (m && m[2]) { polls[m[2]] = (polls[m[2]] ?? 0) + 1; return Response.json({ data: { task_id: m[2], status: polls[m[2]] < 2 ? 'IN_PROGRESS' : 'COMPLETED', generated: polls[m[2]] < 2 ? [] : ['https://cdn.test/' + m[2] + '.png'] } }); }
    if (url.startsWith('https://cdn.test/')) return new Response(PNG as BlobPart, { status: 200, headers: { 'content-type': 'image/png' } });
    return new Response('?', { status: 404 });
  }) as any;
  const slept: number[] = [];
  const p = magnific({ MAGNIFIC_API_KEY: KEY, MAGNIFIC_API_URL: 'https://api.test/v1/ai/' }, fetchFn, async (ms) => { slept.push(ms); });
  // words → the text route, two images = two tasks
  const t2 = await p.generate({ model: 'seedream-5-pro', prompt: 'x', width: 1080, height: 1920, count: 2, references: [] });
  assertEquals([t2.credits, t2.images.length, t2.images[0].mime], [null, 2, 'image/png']);
  const posts = calls.filter((c) => c.method === 'POST');
  assertEquals(posts.map((c) => c.url), ['https://api.test/v1/ai/text-to-image/seedream-v5-pro', 'https://api.test/v1/ai/text-to-image/seedream-v5-pro']);
  assertEquals(posts[0].body, { prompt: 'x', aspect_ratio: 'social_story_9_16', resolution: '2k' }); assertEquals(posts[0].key, KEY);
  assert(calls.some((c) => c.url === 'https://api.test/v1/ai/text-to-image/seedream-v5-pro/t1' && c.method === 'GET'), 'polled at the route');
  assertEquals(slept, [2500, 2500, 2500, 2500]);
  // a reference → the -edit route with raw base64, the product ratio
  calls.length = 0;
  const i2i = await p.generate({ model: 'seedream-5-pro', prompt: 'y', width: 700, height: 800, count: 1, references: [{ bytes: WEBP, mime: 'image/webp' }, { bytes: PNG, mime: 'image/png', url: 'https://signed.test/studio/b.png?token=t' }] });
  assertEquals(i2i.images.length, 1);
  assertEquals(calls[0].url, 'https://api.test/v1/ai/text-to-image/seedream-v5-pro-edit');
  assertEquals(calls[0].body, { prompt: 'y', reference_images: [btoa(String.fromCharCode(...WEBP)), 'https://signed.test/studio/b.png?token=t'], aspect_ratio: 'portrait_2_3', resolution: '1.5k' }, 'a signed link goes as it is, bytes as base64');
  // Gemini: one route for both, no ratio fields
  calls.length = 0;
  await p.generate({ model: 'gemini-2-5-flash', prompt: 'z', width: 1080, height: 1080, count: 1, references: [{ bytes: PNG, mime: 'image/png' }] });
  assertEquals([calls[0].url, Object.keys(calls[0].body)], ['https://api.test/v1/ai/gemini-2-5-flash-image-preview', ['prompt', 'reference_images']]);
  // the edits: a cutout on the signed URL (synchronous, high_resolution first), the upscaler route, an instruction on the edit route
  calls.length = 0;
  const cut = await p.edit({ model: 'seedream-5-pro', op: 'remove_bg', prompt: '', image: { bytes: PNG, mime: 'image/png' }, imageUrl: 'https://signed.test/studio/a.webp?token=t', options: { bg: 'transparent' } });
  assertEquals([calls[0].url, calls[0].body, calls[1].url, cut.images.length], ['https://api.test/v1/ai/beta/remove-background', { image_url: 'https://signed.test/studio/a.webp?token=t' }, 'https://cdn.test/hr.png', 1]);
  calls.length = 0;
  await p.edit({ model: 'seedream-5-pro', op: 'upscale', prompt: '', image: { bytes: PNG, mime: 'image/png' }, options: { scale: 4 } });
  assertEquals([calls[0].url, calls[0].body.scale_factor, typeof calls[0].body.image], ['https://api.test/v1/ai/image-upscaler', '4x', 'string']);
  calls.length = 0;
  await p.edit({ model: 'seedream-5-lite', op: 'instruction', prompt: 'lighter', image: { bytes: PNG, mime: 'image/png' }, options: {} });
  assertEquals(calls[0].url, 'https://api.test/v1/ai/text-to-image/seedream-v5-lite-edit');
  try { await p.edit({ model: 'seedream-5-pro', op: 'remove_bg', prompt: '', image: { bytes: PNG, mime: 'image/png' }, imageUrl: null, options: {} }); assert(false); } catch (e) { assertEquals((e as ProviderError).kind, 'ai_error'); }
  // the statuses
  let lastErr: ProviderError | null = null;
  const status = async (code: number, body: any = {}) => { try { await magnific({ MAGNIFIC_API_KEY: KEY }, (async () => Response.json(body, { status: code })) as any).generate({ model: 'seedream-5-pro', prompt: 'x', width: 1, height: 1, count: 1, references: [] }); return 'ok'; } catch (e) { lastErr = e as ProviderError; return (e as ProviderError).kind; } };
  assertEquals(await status(401), 'not_configured'); assertEquals(await status(403), 'not_configured'); assertEquals(await status(429), 'busy'); assertEquals(await status(500), 'busy');
  assertEquals(await status(422, { message: 'invalid' }), 'refused'); assertEquals(await status(400, { message: 'bad' }), 'ai_error');
  assertEquals(await status(402, { message: 'Insufficient credits' }), 'ai_error'); assertEquals([lastErr!.status, lastErr!.detail], [402, 'message :: Insufficient credits | Insufficient credits'], 'the provider\'s words on a 402 reach the row');
  assertEquals(await status(200, { data: { status: 'FAILED', error: 'content policy violation' } }), 'refused');
  assertEquals(await status(200, { data: { status: 'FAILED', error: 'oops' } }), 'ai_error');
  assertEquals(lastErr!.detail, 'data / data:status,error :: oops | FAILED', 'the failure keeps a safe word for the diagnosis row');
  assertEquals(await status(200, { data: { status: 'COMPLETED', generated: [] } }), 'ai_error');
  assertEquals(lastErr!.detail, 'no image: data / data:status,generated :: COMPLETED');
  assertEquals(await status(400, { message: 'bad: ' + 'A'.repeat(500) }), 'ai_error');
  assertEquals([lastErr!.status, lastErr!.detail], [400, 'message :: bad: <b64> | bad: <b64>'], 'long base64 never lands in the detail');
  let hit = false;
  try { await magnific({}, (async () => { hit = true; return Response.json({}); }) as any).probe(); } catch (e) { assertEquals((e as ProviderError).kind, 'not_configured'); }
  assertFalse(hit);
  assertEquals(aspectOf(1080, 1080), 'square_1_1'); assertEquals(aspectOf(1200, 630), 'widescreen_16_9'); assertEquals(aspectOf(1080, 1350), 'portrait_2_3');
  assertEquals(shape({ a: 1, b: 'x', c: { d: [1], e: { f: 1 } }, g: [] }), { a: 'number', b: 'string', c: { d: 'array', e: 'object' }, g: { array: 'empty' } });
});

// ---------------------------------------------------------------- decision 11: the bridge (the system as the site's MCP client)

Deno.test('bridge_status / bridge_link / bridge_callback / bridge_unlink: the tool\'s members see linked only, the admin the account; the sign-in url carries the client, the redirect, a state kept with its verifier (ten minutes, spent once); the code becomes the tokens in Vault; unlink removes them', async () => {
  const vault: Record<string, string | null> = { magnific_mcp_client: LINKED.magnific_mcp_client };
  const bridge = fakeBridge();
  const { deps, db } = setup({ vault, bridge });
  assertEquals((await call(deps, { action: 'bridge_status' }, 'jwt-view')).res.status, 401);
  assertEquals((await call(deps, { action: 'bridge_status' }, 'jwt-add')).body, { result: 'ok', linked: false, project: PROJECT });
  assertEquals((await call(deps, { action: 'bridge_status' }, 'jwt-admin')).body, { result: 'ok', linked: false, project: PROJECT, account: null, configured: true, redirect: 'https://operation-system.ibtekr.club/magnific-callback.html' });
  assertEquals((await call(deps, { action: 'bridge_link' }, 'jwt-add')).res.status, 401);
  const link = await call(deps, { action: 'bridge_link' }, 'jwt-admin');
  assertEquals(link.res.status, 200);
  const state = db.rows('magnific_oauth_states')[0];
  assertEquals([state.verifier, state.created_by, state.used_at], ['v'.repeat(64), U.admin, null]);
  assert(/^[A-Za-z0-9_-]{43}$/.test(state.state), 'a random url-safe state');
  assertEquals(link.body.url, `https://auth.test/auth?client_id=client-1&state=${state.state}&code_challenge=challenge-1&redirect_uri=${encodeURIComponent('https://operation-system.ibtekr.club/magnific-callback.html')}`);
  // the callback: a wrong state, then the right one (spent), then the same again
  assertEquals((await call(deps, { action: 'bridge_callback', code: 'code-12345678', state: 'x'.repeat(40) }, 'jwt-admin')).body, { error: 'bad_request', field: 'state' });
  assertEquals((await call(deps, { action: 'bridge_callback', code: 'bad code', state: state.state }, 'jwt-admin')).body, { error: 'bad_request', field: 'code' });
  const cb = await call(deps, { action: 'bridge_callback', code: 'code-12345678', state: state.state }, 'jwt-admin');
  assertEquals(cb.body, { result: 'ok', linked: true, account: 'owner@ibtekr.club' });
  assertEquals(bridge.calls.at(-1), { op: 'exchangeCode', clientId: 'client-1', redirectUri: 'https://operation-system.ibtekr.club/magnific-callback.html', code: 'code-12345678', verifier: 'v'.repeat(64) });
  assertEquals(JSON.parse(vault.magnific_mcp_tokens!).access_token, 'at-1');
  assertEquals(db.rows('magnific_oauth_states')[0].used_at, NOW);
  assertEquals((await call(deps, { action: 'bridge_callback', code: 'code-12345678', state: state.state }, 'jwt-admin')).body, { error: 'bad_request', field: 'state' }, 'a state is spent once');
  assertEquals((await call(deps, { action: 'bridge_status' }, 'jwt-admin')).body.account, 'owner@ibtekr.club');
  assertEquals((await call(deps, { action: 'bridge_status' }, 'jwt-add')).body, { result: 'ok', linked: true, project: PROJECT }, 'a member never sees the account');
  // an old state is refused
  await db.from('magnific_oauth_states').insert({ state: 'o'.repeat(43), verifier: 'v'.repeat(64), created_by: U.admin, created_at: '2026-10-25T11:00:00.000Z' });
  assertEquals((await call(deps, { action: 'bridge_callback', code: 'code-12345678', state: 'o'.repeat(43) }, 'jwt-admin')).body, { error: 'bad_request', field: 'state' });
  // a refused code
  const refusing = fakeBridge({}, { exchangeCode: () => { throw new BridgeError('refused', 400, 'invalid_grant'); } });
  const d2 = setup({ vault: { magnific_mcp_client: LINKED.magnific_mcp_client }, bridge: refusing });
  const l2 = await call(d2.deps, { action: 'bridge_link' }, 'jwt-admin');
  assertEquals((await call(d2.deps, { action: 'bridge_callback', code: 'code-12345678', state: new URL(l2.body.url).searchParams.get('state') }, 'jwt-admin')).body, { error: 'refused', status: 400, detail: 'invalid_grant' });
  // unlink; no client registered → not_configured
  assertEquals((await call(deps, { action: 'bridge_unlink' }, 'jwt-add')).res.status, 401);
  assertEquals((await call(deps, { action: 'bridge_unlink' }, 'jwt-admin')).body, { result: 'ok', linked: false });
  assertEquals(vault.magnific_mcp_tokens, undefined);
  const d3 = setup({ vault: {}, bridge: fakeBridge() });
  assertEquals((await call(d3.deps, { action: 'bridge_link' }, 'jwt-admin')).body, { error: 'not_configured', configured: false });
  assertEquals((await call(d3.deps, { action: 'bridge_status' }, 'jwt-admin')).body.configured, false);
});

Deno.test('bridge_upload: not linked → 503 not_linked; linked → each product photo not sent yet goes up now (a ten-minute link, the product\'s name, the project) and gets a sent row with the creation\'s identifier; a failed one an error row; again → skipped; an ending token is refreshed first; the account refusing the refresh unlinks', async () => {
  const vault: Record<string, string | null> = { ...LINKED };
  let n = 0;
  const bridge = fakeBridge({ creations_upload_image: ({ fileName }: any) => { n++; if (/Pouf/.test(fileName) && n === 2) throw new BridgeError('mcp_error', null, 'upload failed'); return { identifier: 'NEW' + n, url: 'https://pikaso.cdnpk.net/p/' + n + '.jpg' }; } });
  const seed = { ...SEED, studio_batches: [batch({ created_by: U.add, state: { items: [item(), item({ nameEn: 'Clay Mug', main: SB + '/row2-main.webp', refs: [] }), item({ nameEn: 'No photo', main: null })] } })] };
  const storage = { ...FILES, [`studio/${SB}/row2-main.webp`]: WEBP };
  const nl = setup({ vault: { magnific_mcp_client: LINKED.magnific_mcp_client }, bridge, seed, storage });
  assertEquals((await call(nl.deps, { action: 'bridge_upload', batch_id: SB })).body, { error: 'not_linked', status: null, detail: null });
  assertEquals(nl.db.rows('image_shares').length, 0);
  const { deps, db } = setup({ vault, bridge, seed, storage });
  assertEquals((await call(deps, { action: 'bridge_upload', batch_id: SB }, 'jwt-edit')).res.status, 401);
  assertEquals((await call(deps, { action: 'bridge_upload', batch_id: SB }, 'jwt-view')).res.status, 401);
  assertEquals((await call(deps, { action: 'bridge_upload', batch_id: 'nope' })).body.field, 'batch_id');
  const r = await call(deps, { action: 'bridge_upload', batch_id: SB });
  assertEquals(r.body, { result: 'ok', batch_id: SB, uploaded: 2, failed: 0, skipped: 1, stopped: null });
  const tools = bridge.calls.filter((c) => c.op === 'tool');
  assertEquals(tools.map((c) => [c.accessToken, c.name, c.args.fileName, c.args.folderReference]), [['at-1', 'creations_upload_image', 'Kilim Pouf.webp', PROJECT], ['at-1', 'creations_upload_image', 'Clay Mug.webp', PROJECT]]);
  assertEquals(tools[0].args.url, `https://signed.test/studio/${SB}/row1-main.webp?token=t`);
  const rows = db.rows('image_shares');
  assertEquals(rows.map((x: any) => [x.item_index, x.name, x.status, x.creation_ref, x.sent_at, x.created_by]), [[0, 'Kilim Pouf.webp', 'sent', 'NEW1', NOW, U.add], [1, 'Clay Mug.webp', 'sent', 'NEW2', NOW, U.add]]);
  assertEquals(Date.parse(rows[0].expires_at) - Date.parse(NOW), 600_000, 'a ten-minute link');
  assertEquals(db.calls.filter((c: any) => c.op === 'sign').map((c: any) => c.args.seconds), [600, 600]);
  // again: nothing new; the chosen index of a fresh batch, whose upload fails → an error row
  assertEquals((await call(deps, { action: 'bridge_upload', batch_id: SB })).body, { result: 'ok', batch_id: SB, uploaded: 0, failed: 0, skipped: 3, stopped: null });
  n = 1;
  const fresh = setup({ vault: { ...LINKED }, bridge, seed, storage });
  assertEquals((await call(fresh.deps, { action: 'bridge_upload', batch_id: SB, indexes: [0] })).body, { result: 'ok', batch_id: SB, uploaded: 0, failed: 1, skipped: 0, stopped: null });
  assertEquals(fresh.db.rows('image_shares').map((x: any) => [x.status, x.error, x.creation_ref]), [['error', 'mcp_error: upload failed', null]]);
  assertEquals((await call(fresh.deps, { action: 'bridge_upload', batch_id: SB, indexes: [0] })).body.uploaded, 1, 'a failed photo is tried again');
  // the token ends within a minute → refreshed first, the new set replaces the secret; a refused refresh → unlinked
  const ending = { ...LINKED, magnific_mcp_tokens: JSON.stringify({ access_token: 'at-old', refresh_token: 'rt-1', expires_at: '2026-10-25T12:00:30.000Z', account: 'owner@ibtekr.club' }) };
  const v2: Record<string, string | null> = { ...ending }; const b2 = fakeBridge({ creations_upload_image: () => ({ identifier: 'X1' }) });
  const e2 = setup({ vault: v2, bridge: b2, seed, storage });
  assertEquals((await call(e2.deps, { action: 'bridge_upload', batch_id: SB, indexes: [1] })).body.uploaded, 1);
  assertEquals(b2.calls.map((c) => c.op), ['refresh', 'tool']);
  assertEquals([b2.calls[0].had, b2.calls[1].accessToken, JSON.parse(v2.magnific_mcp_tokens!).refresh_token, JSON.parse(v2.magnific_mcp_tokens!).account], ['rt-1', 'at-2', 'rt-2', 'owner@ibtekr.club']);
  const v3: Record<string, string | null> = { ...ending }; const b3 = fakeBridge({}, { refresh: () => { throw new BridgeError('refused', 400, 'invalid_grant'); } });
  const e3 = setup({ vault: v3, bridge: b3, seed, storage });
  assertEquals((await call(e3.deps, { action: 'bridge_upload', batch_id: SB })).body.error, 'not_linked');
  assertEquals(v3.magnific_mcp_tokens, undefined, 'a dead refresh token unlinks the account');
  // the server busy mid-way: the rows so far stay, the answer says so
  let k = 0; const b4 = fakeBridge({ creations_upload_image: () => { k++; if (k === 2) throw new BridgeError('busy', 503); return { identifier: 'B' + k }; } });
  const e4 = setup({ vault: { ...LINKED }, bridge: b4, seed, storage });
  assertEquals((await call(e4.deps, { action: 'bridge_upload', batch_id: SB })).body, { result: 'ok', batch_id: SB, uploaded: 1, failed: 0, skipped: 0, stopped: 'busy' });
});

Deno.test('bridge_fetch: no sent photo → nothing; the project\'s new creations (not uploads, not sources, not imported) matched by lineage, then family, then name → one image_imports row of target batch imported into the product slots now; a second call finds nothing new; an unmatched result is counted', async () => {
  const FAM1 = 'fam-0001', FAM2 = 'fam-0002';
  const search = (page: number) => ({ from: 'project-root', items: page === 1 ? [
    { identifier: 'SRC1', name: 'Kilim Pouf', family: FAM1, tool: 'upload', url: 'https://pikaso.cdnpk.net/p/src1.jpg' },
    { identifier: 'SRC2', name: 'Clay Mug', family: FAM2, tool: 'upload', url: 'https://pikaso.cdnpk.net/p/src2.jpg' },
    { identifier: 'R1', name: 'Kilim Pouf', family: 'other', tool: 'imagen-nano-banana-2', url: 'https://pikaso.cdnpk.net/p/r1.png' },
    { identifier: 'R2', name: 'untitled', family: FAM2, tool: 'imagen-nano-banana-2', url: 'https://pikaso.cdnpk.net/p/r2.png' },
  ] : [
    { identifier: 'R3', name: 'Clay Mug on a shelf', family: '', tool: 'seedream-5-pro', url: 'https://pikaso.cdnpk.net/p/r3.png' },
    { identifier: 'R4', name: 'a lamp', family: '', tool: 'seedream-5-pro', url: 'https://pikaso.cdnpk.net/p/r4.png', metadata: { prompt: 'a lamp' } },
    { identifier: 'R5', name: 'elsewhere', family: FAM1, tool: 'seedream-5-pro', url: 'https://elsewhere.test/r5.png' },
  ], pagination: { currentPage: page, lastPage: 2 } });
  const bridge = fakeBridge({
    creations_search: ({ page }: any) => search(page),
    creations_lineage: ({ creationIdentifier }: any) => ({ data: { root: creationIdentifier, nodes: creationIdentifier === 'R1' ? [{ identifier: 'R1' }, { identifier: 'SRC1' }] : [{ identifier: creationIdentifier }], edges: [] } }),
  });
  const items = [item({ slots: [SB + '/gen-0-0-old.png'] }), item({ nameEn: 'Clay Mug', main: SB + '/row2-main.webp', refs: [], slots: [] })];
  const seed = { ...SEED, studio_batches: [batch({ created_by: U.add, state: { items, imgCount: 4 } })],
    image_shares: [{ id: 1, created_by: U.add, batch_id: SB, item_index: 0, name: 'Kilim Pouf.webp', path: SB + '/row1-main.webp', url: 'https://s/1', expires_at: NOW, status: 'sent', creation_ref: 'SRC1', sent_at: NOW },
      { id: 2, created_by: U.add, batch_id: SB, item_index: 1, name: 'Clay Mug.webp', path: SB + '/row2-main.webp', url: 'https://s/2', expires_at: NOW, status: 'sent', creation_ref: 'SRC2', sent_at: NOW },
      { id: 3, created_by: U.add, batch_id: SB, item_index: 1, name: 'x.webp', path: SB + '/x.webp', url: 'https://s/3', expires_at: NOW, status: 'error', creation_ref: null }] };
  const none = setup({ vault: { ...LINKED }, bridge, seed: { ...seed, image_shares: [] } });
  assertEquals((await call(none.deps, { action: 'bridge_fetch', batch_id: SB })).body, { result: 'ok', batch_id: SB, found: 0, placed: 0, unmatched: 0, imported: 0, failed: 0, status: 'ok' });
  assertEquals(bridge.calls.length, 0, 'no call to the site without a sent photo');
  const { deps, db, fetched } = setup({ vault: { ...LINKED }, bridge, seed });
  assertEquals((await call(deps, { action: 'bridge_fetch', batch_id: SB }, 'jwt-edit')).res.status, 401);
  const r = await call(deps, { action: 'bridge_fetch', batch_id: SB });
  assertEquals(r.res.status, 200);
  assertEquals([r.body.result, r.body.target, r.body.found, r.body.unmatched, r.body.placed, r.body.imported, r.body.failed, r.body.status], ['ok', 'batch', 4, 1, 3, 3, 0, 'ok'], 'R5 (a link off the allowed hosts) is neither found nor fetched');
  const names = bridge.calls.filter((c) => c.op === 'tool').map((c) => c.name + (c.args.page ? ' p' + c.args.page : c.args.creationIdentifier ? ' ' + c.args.creationIdentifier : ''));
  assertEquals(names, ['creations_search p1', 'creations_search p2', 'creations_lineage R1', 'creations_lineage R2', 'creations_lineage R3', 'creations_lineage R4'], 'the families came with the search: no creations_get');
  assertEquals(bridge.calls[0].args, { from: 'project-root', reference: PROJECT, fileType: 'image', full: true, perPage: 50, page: 1 });
  const imp = db.rows('image_imports')[0];
  assertEquals([imp.created_by, imp.source, imp.folder, imp.label, imp.target, imp.batch_id, imp.status], [U.add, 'magnific', 'ابتكر', 'نتائج Magnific — دفعة', 'batch', SB, 'ok']);
  assertEquals([imp.urls, imp.refs, imp.items], [['https://pikaso.cdnpk.net/p/r1.png', 'https://pikaso.cdnpk.net/p/r2.png', 'https://pikaso.cdnpk.net/p/r3.png'], ['R1', 'R2', 'R3'], [{ index: 0, images: [0] }, { index: 1, images: [1, 2] }]]);
  const state = db.rows('studio_batches')[0].state;
  assertEquals(state.items[0].slots.length, 2); assertEquals(state.items[1].slots.length, 2);
  assert(state.items[0].slots[0] === SB + '/gen-0-0-old.png' && /gen-0-imp-.*-1\.png$/.test(state.items[0].slots[1]), 'the pouf keeps its old slot, gets R1 next');
  assert(/gen-1-imp-.*-2\.png$/.test(state.items[1].slots[0]) && /gen-1-imp-.*-3\.png$/.test(state.items[1].slots[1]), 'the mug gets R2 and R3');
  assertEquals(fetched.filter((u) => /pikaso/.test(u)).length, 3);
  assertEquals(db.rows('ai_runs').map((x: any) => [x.source, x.credits, x.output.placed]), [['import', 0, 3]]);
  // again: the imported refs are known → nothing new (R4 still unmatched, R5 still off-host)
  bridge.calls.length = 0;
  const r2 = await call(deps, { action: 'bridge_fetch', batch_id: SB });
  assertEquals([r2.body.found, r2.body.placed, r2.body.unmatched, db.rows('image_imports').length], [1, 0, 1, 1]);
  assertEquals(bridge.calls.filter((c) => c.op === 'tool' && c.name === 'creations_lineage').length, 1, 'R4 only');
});

Deno.test('magnificMcp (the real layer against a fake fetch): discovery, PKCE, the sign-in url, the code exchange + userinfo, the refresh, and a tools/call over a JSON or an SSE answer with the session header; the statuses', async () => {
  const calls: any[] = [];
  const answers: Record<string, (init: any) => Response> = {
    'https://auth.test/realms/mcp/.well-known/openid-configuration': () => Response.json({ authorization_endpoint: 'https://auth.test/realms/mcp/auth', token_endpoint: 'https://auth.test/realms/mcp/token', userinfo_endpoint: 'https://auth.test/realms/mcp/userinfo' }),
    'https://auth.test/realms/mcp/token': (init) => { const f = new URLSearchParams(init.body); return f.get('grant_type') === 'refresh_token' ? Response.json({ access_token: 'at-2', expires_in: 300 }) : f.get('code') === 'bad' ? Response.json({ error: 'invalid_grant', error_description: 'Code not valid' }, { status: 400 }) : Response.json({ access_token: 'at-1', refresh_token: 'rt-1', expires_in: 1800 }); },
    'https://auth.test/realms/mcp/userinfo': () => Response.json({ sub: 'u1', email: 'owner@ibtekr.club' }),
  };
  let sse = false; let fail: number | null = null;
  const fetchFn = (async (url: string, init: any = {}) => {
    calls.push({ url, method: init.method ?? 'GET', headers: init.headers ?? {}, body: init.body ? (typeof init.body === 'string' && init.body.startsWith('{') ? JSON.parse(init.body) : init.body) : null });
    if (answers[url]) return answers[url](init);
    if (url === 'https://mcp.test/') {
      if (fail) return new Response('{}', { status: fail });
      const msg = JSON.parse(init.body);
      if (msg.method === 'initialize') return Response.json({ jsonrpc: '2.0', id: msg.id, result: { protocolVersion: '2025-06-18', serverInfo: { name: 'magnific' } } }, { headers: { 'mcp-session-id': 'sess-1' } });
      if (msg.method === 'notifications/initialized') return new Response(null, { status: 202 });
      const result = msg.params.name === 'creations_upload_image' ? { content: [{ type: 'text', text: 'identifier: NEW9\nurl: "https://pikaso.cdnpk.net/x.jpg?token=a~b"' }] } : msg.params.name === 'bad' ? { isError: true, content: [{ type: 'text', text: 'Folder not found' }] } : { structuredContent: { items: [{ identifier: 'A' }] }, content: [] };
      const body = { jsonrpc: '2.0', id: msg.id, result };
      return sse ? new Response(`event: message\ndata: ${JSON.stringify(body)}\n\n`, { headers: { 'content-type': 'text/event-stream' } }) : Response.json(body);
    }
    return new Response('nope', { status: 404 });
  }) as any;
  const m = magnificMcp({ MAGNIFIC_MCP_URL: 'https://mcp.test', MAGNIFIC_AUTH_URL: 'https://auth.test/realms/mcp' }, fetchFn);
  const { verifier, challenge } = await m.pkce();
  assert(verifier.length === 64 && /^[A-Za-z0-9_-]+$/.test(verifier) && /^[A-Za-z0-9_-]{43}$/.test(challenge));
  const url = new URL(await m.authUrl('client-1', 'https://ops.test/cb.html', 'state-1', challenge));
  assertEquals([url.origin + url.pathname, url.searchParams.get('response_type'), url.searchParams.get('client_id'), url.searchParams.get('redirect_uri'), url.searchParams.get('code_challenge_method'), url.searchParams.get('code_challenge'), url.searchParams.get('resource')],
    ['https://auth.test/realms/mcp/auth', 'code', 'client-1', 'https://ops.test/cb.html', 'S256', challenge, 'https://mcp.test']);
  assert(url.searchParams.get('scope')!.includes('offline_access') && url.searchParams.get('scope')!.includes('mcp:custom-audience'));
  const t = await m.exchangeCode('client-1', 'https://ops.test/cb.html', 'code-1', verifier);
  assertEquals([t.access_token, t.refresh_token, t.account, Date.parse(t.expires_at) > Date.now() + 1000 * 1700], ['at-1', 'rt-1', 'owner@ibtekr.club', true]);
  const form = new URLSearchParams(calls.find((c) => c.url.endsWith('/token')).body);
  assertEquals([form.get('grant_type'), form.get('code_verifier'), form.get('client_id'), form.get('redirect_uri')], ['authorization_code', verifier, 'client-1', 'https://ops.test/cb.html']);
  const t2 = await m.refresh('client-1', t);
  assertEquals([t2.access_token, t2.refresh_token, t2.account], ['at-2', 'rt-1', 'owner@ibtekr.club'], 'a refresh without a new refresh token keeps the old one and the account');
  try { await m.exchangeCode('client-1', 'https://ops.test/cb.html', 'bad', verifier); assert(false); } catch (e) { assertEquals([(e as BridgeError).kind, (e as BridgeError).status, (e as BridgeError).detail], ['refused', 400, 'error,error_description :: invalid_grant | Code not valid']); }
  // a tool call: initialize (no session) → initialized (the session header) → tools/call; JSON and SSE answers alike; the text read as data
  calls.length = 0;
  const up = await m.callTool('at-1', 'creations_upload_image', { url: 'https://s/1', fileName: 'a.jpg', folderReference: 'f' });
  assertEquals(up, { identifier: 'NEW9', url: 'https://pikaso.cdnpk.net/x.jpg?token=a~b' });
  assertEquals(calls.map((c) => [c.body?.method, c.headers['Mcp-Session-Id'] ?? null, c.headers.Authorization, c.headers['MCP-Protocol-Version']]), [['initialize', null, 'Bearer at-1', '2025-06-18'], ['notifications/initialized', 'sess-1', 'Bearer at-1', '2025-06-18'], ['tools/call', 'sess-1', 'Bearer at-1', '2025-06-18']]);
  assertEquals(calls[2].body.params, { name: 'creations_upload_image', arguments: { url: 'https://s/1', fileName: 'a.jpg', folderReference: 'f' } });
  sse = true;
  assertEquals(await m.callTool('at-1', 'creations_search', {}), { items: [{ identifier: 'A' }] }, 'structuredContent first, over SSE');
  try { await m.callTool('at-1', 'bad', {}); assert(false); } catch (e) { assertEquals([(e as BridgeError).kind, (e as BridgeError).detail], ['mcp_error', 'Folder not found']); }
  fail = 401; try { await m.callTool('at-1', 'x', {}); assert(false); } catch (e) { assertEquals((e as BridgeError).kind, 'not_linked'); }
  fail = 503; try { await m.callTool('at-1', 'x', {}); assert(false); } catch (e) { assertEquals((e as BridgeError).kind, 'busy'); }
  assertEquals(sseMessages('event: message\ndata: {"id":1}\n\ndata: not json\n\ndata: {"id":2,\ndata: "x":1}\n\n'), [{ id: 1 }, { id: 2, x: 1 }]);
  let touched = false;
  try { await magnificMcp({ MAGNIFIC_AUTH_URL: 'https://auth.test/realms/mcp' }, (async () => { touched = true; throw new Error('down'); }) as any).authUrl('c', 'r', 's', 'ch'); assert(false); } catch (e) { assertEquals((e as BridgeError).kind, 'busy'); }
  assert(touched);
});

// ---------------------------------------------------------------- decision 12: one Space, a flow a batch, the category prompts

const NID = (n: number) => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
const TEMPLATE = 'a24c0027-cdcc-461c-bc94-74a2a275c599';
function flowBridge(extra: Record<string, (args: any) => unknown> = {}, opts: { refs?: boolean } = {}) {
  let nodeSeq = 100; const spaces: any[] = []; const pages: any[] = []; const created: any[] = []; const connections: any[] = [];
  const outputs: Record<string, string[]> = {}; // out node id → the creation ids the site produced
  const tools: Record<string, (args: any) => unknown> = {
    spaces_state: ({ spaceId, pageId }: any) => spaceId === TEMPLATE ? (pageId ? { board: { uuid: TEMPLATE }, nodes: [] } : {
      board: { uuid: TEMPLATE, elementsCount: 5 }, pages: [{ id: '1', name: 'Home' }, { id: 'p2', name: 'Decor' }],
      nodes: [
        { id: NID(1), type: 'image-generator', name: 'كرسي 1 — تركيز على المنتج', x: 0, y: 0, pageId: '1' },
        { id: NID(2), type: 'image-generator', name: 'كرسي 2 — المنتج في بيئة محيطة', x: 0, y: 600, pageId: '1' },
        { id: NID(3), type: 'image-generator', name: 'كرسي 3 — Closeup للتفاصيل #2', x: 0, y: 1200, pageId: '1' },
        { id: NID(4), type: 'image-generator', name: 'مرآة 1 — تركيز على المنتج', x: 0, y: 0, pageId: 'p2' },
        { id: NID(5), type: 'list', name: 'قائمة', x: 0, y: 0, pageId: '1' }],
    }) : { board: { uuid: spaceId }, nodes: [] },
    spaces_get_nodes: ({ nodeIds }: any) => ({ nodes: [], nodeData: nodeIds.flatMap((id: string) => id === NID(1) ? [{ elementId: id, key: 'prompt', value: 'CHAIR FOCUS' }, { elementId: id, key: 'mode', value: 'imagen-nano-banana-2' }, { elementId: id, key: 'aspectRatio', value: '3:4' }, { elementId: id, key: 'resolution', value: '1k' }, { elementId: id, key: 'negativePrompt', value: 'people, text' }]
      : id === NID(2) ? [{ elementId: id, key: 'prompt', value: 'CHAIR ENV' }] : id === NID(3) ? [{ elementId: id, key: 'prompt', value: 'CHAIR DETAIL' }] : id === NID(4) ? [{ elementId: id, key: 'prompt', value: 'MIRROR FOCUS' }]
      : outputs[id] ? [{ elementId: id, key: 'itemType', value: 'image' }, { elementId: id, key: 'items', value: JSON.stringify(outputs[id].map((c) => ({ type: 'image', creationIdentifier: c }))) }] : []) }),
    spaces_create: ({ name, projectReference }: any) => { const id = 'a3000000-0000-4000-8000-' + String(spaces.length + 1).padStart(12, '0'); spaces.push({ id, name, projectReference }); return { space: { id, name, webUrl: 'https://www.magnific.com/app/spaces/' + id + '?utm_source=mcp' } }; },
    spaces_create_page: ({ spaceId, name }: any) => { const id = 'page-' + (pages.length + 1); pages.push({ spaceId, name, id }); return { pageId: id }; },
    // Magnific's answer since 16 Nov: index · ok · nodeId · label — no ref (the bridge maps by index); `opts.refs` = the older answer with ref
    spaces_create_node: ({ spaceId, pageId, nodes }: any) => { const results = nodes.map((n: any, index: number) => { const nodeId = NID(++nodeSeq); created.push({ spaceId, pageId, ...n, nodeId }); return opts.refs ? { ok: true, nodeId, nodeType: n.nodeType, ref: n.ref } : { index, ok: true, nodeId, label: n.nodeType }; }); return { ok: true, results }; },
    spaces_add_connection: ({ spaceId, connections: cs }: any) => { connections.push(...cs.map((c: any) => ({ spaceId, ...c }))); return { ok: true, results: cs.map((_: any, i: number) => ({ index: i, ok: true, connectionId: 'conn-' + i })) }; },
    creations_get: ({ identifiers }: any) => ({ creations: identifiers.map((id: string) => ({ identifier: id, url: id === 'OFF' ? 'https://elsewhere.test/x.png' : 'https://pikaso.cdnpk.net/p/' + id + '.png' })) }),
    spaces_run: ({ startNodeId }: any) => ({ ok: true, runId: 'run-' + startNodeId }),
    spaces_delete_node: ({ nodeIds }: any) => ({ ok: true, nodeIds }),
    ...extra,
  };
  const bridge = fakeBridge(tools);
  return { bridge, spaces, pages, created, connections, outputs };
}

Deno.test('bridge_prompts_sync (the admin): the owner\'s template read, its generators\' prompts fetched in batches, one shot_prompts row a category and shot; again → the same rows updated; settings «magnific» remembers the template', async () => {
  const { bridge } = flowBridge();
  const { deps, db } = setup({ vault: { ...LINKED }, bridge });
  assertEquals((await call(deps, { action: 'bridge_prompts_sync' }, 'jwt-add')).res.status, 401);
  const r = await call(deps, { action: 'bridge_prompts_sync' }, 'jwt-admin');
  assertEquals(r.body, { result: 'ok', template_space: TEMPLATE, categories: 2, rows: 4 });
  const tools = bridge.calls.filter((c) => c.op === 'tool').map((c) => c.name);
  assertEquals(tools, ['spaces_state', 'spaces_get_nodes'], 'the board in one read (its nodes came whole), one batch of generators');
  assertEquals(bridge.calls.find((c) => c.name === 'spaces_get_nodes')!.args.nodeIds, [NID(1), NID(2), NID(3), NID(4)]);
  const rows = db.rows('shot_prompts').map((x: any) => [x.category, x.shot, x.name, x.prompt, x.negative, x.model, x.aspect, x.resolution, x.source_node, x.updated_by]);
  assertEquals(rows, [['كرسي', 1, 'كرسي 1 — تركيز على المنتج', 'CHAIR FOCUS', 'people, text', 'imagen-nano-banana-2', '3:4', '1k', NID(1), U.admin], ['كرسي', 2, 'كرسي 2 — المنتج في بيئة محيطة', 'CHAIR ENV', null, null, null, null, NID(2), U.admin], ['كرسي', 3, 'كرسي 3 — Closeup للتفاصيل', 'CHAIR DETAIL', null, null, null, null, NID(3), U.admin], ['مرآة', 1, 'مرآة 1 — تركيز على المنتج', 'MIRROR FOCUS', null, null, null, null, NID(4), U.admin]]);
  assertEquals(db.rows('settings').find((s: any) => s.section === 'magnific').data.template_space, TEMPLATE);
  await call(deps, { action: 'bridge_prompts_sync' }, 'jwt-admin');
  assertEquals(db.rows('shot_prompts').length, 4, 'a second sync updates, never doubles');
  // another template id → read instead; a board with no generators → nothing written
  const r2 = await call(deps, { action: 'bridge_prompts_sync', template_space: 'b24c0027-cdcc-461c-bc94-74a2a275c599' }, 'jwt-admin');
  assertEquals(r2.body, { result: 'ok', template_space: 'b24c0027-cdcc-461c-bc94-74a2a275c599', categories: 0, rows: 0 });
});

Deno.test('bridge_flow: Magnific\'s answer to spaces_create_node with or without `ref` (16 Nov — index · ok · nodeId only) → the nodes are named by their place in the call and wired', async () => {
  for (const refs of [false, true]) {
    const F = flowBridge({}, { refs });
    const seed = { ...SEED, studio_batches: [batch({ created_by: U.add, state: { items: [item()] } })],
      image_shares: [{ id: 1, created_by: U.add, batch_id: SB, item_index: 0, name: 'a.webp', path: SB + '/row1-main.webp', url: 'https://s/1', expires_at: NOW, status: 'sent', creation_ref: 'UP1', sent_at: NOW }] };
    const { deps } = setup({ vault: { ...LINKED }, bridge: F.bridge, seed });
    const r = await call(deps, { action: 'bridge_flow', batch_id: SB, category: 'كرسي' });
    assertEquals([r.res.status, r.body.result], [200, 'ok'], 'refs: ' + refs);
    const ids = new Set(F.created.map((n: any) => n.nodeId));
    assert(F.connections.length >= 6 && F.connections.every((c: any) => ids.has(c.sourceElementId) && ids.has(c.targetElementId)), 'every link between the nodes made');
    const gen1 = F.created.find((n: any) => n.ref === 'gen1'); const list = F.created.find((n: any) => n.ref === 'list');
    assert(F.connections.some((c: any) => c.sourceElementId === list.nodeId && c.targetElementId === gen1.nodeId), 'the list feeds the first generator');
  }
});

Deno.test('bridge_flow (products.add): the one Space made once and kept in settings, a page a category made once, the batch\'s flow (the sent photos as the list in product order, three generators with the category rows — or the generic words —, three output lists, six connections), the node ids kept on the batch; nothing sent → 409', async () => {
  const F = flowBridge();
  const items = [item(), item({ nameEn: 'Clay Mug', main: SB + '/row2-main.webp', refs: [] }), item({ nameEn: 'No photo', main: null })];
  const seed = { ...SEED, studio_batches: [batch({ created_by: U.add, state: { items } })],
    shot_prompts: [{ id: 1, category: 'كرسي', shot: 1, name: 'كرسي 1 — تركيز على المنتج', prompt: 'CHAIR FOCUS', negative: 'people', model: 'imagen-nano-banana-2', aspect: '3:4', resolution: '2k' }, { id: 2, category: 'كرسي', shot: 2, name: 'كرسي 2 — المنتج في بيئة محيطة', prompt: 'CHAIR ENV', negative: null, model: null, aspect: null, resolution: null }],
    image_shares: [{ id: 1, created_by: U.add, batch_id: SB, item_index: 0, name: 'Kilim Pouf.webp', path: SB + '/row1-main.webp', url: 'https://s/1', expires_at: NOW, status: 'sent', creation_ref: 'UP1', sent_at: NOW },
      { id: 2, created_by: U.add, batch_id: SB, item_index: 1, name: 'Clay Mug.webp', path: SB + '/row2-main.webp', url: 'https://s/2', expires_at: NOW, status: 'sent', creation_ref: 'UP2', sent_at: NOW }] };
  const none = setup({ vault: { ...LINKED }, bridge: F.bridge, seed: { ...seed, image_shares: [] } });
  assertEquals((await call(none.deps, { action: 'bridge_flow', batch_id: SB, category: 'كرسي' })).body, { error: 'nothing_sent' });
  const { deps, db } = setup({ vault: { ...LINKED }, bridge: F.bridge, seed });
  assertEquals((await call(deps, { action: 'bridge_flow', batch_id: SB, category: 'كرسي' }, 'jwt-edit')).res.status, 401);
  assertEquals((await call(deps, { action: 'bridge_flow', batch_id: SB }, 'jwt-add')).body.field, 'category');
  const r = await call(deps, { action: 'bridge_flow', batch_id: SB, category: 'كرسي' });
  assertEquals(r.res.status, 200);
  assertEquals([r.body.result, r.body.photos, r.body.category, r.body.prompts, r.body.page_id, r.body.url], ['ok', 2, 'كرسي', 2, 'page-1', 'https://www.magnific.com/app/spaces/' + F.spaces[0].id]);
  assertEquals(F.spaces.map((s) => [s.name, s.projectReference]), [['استوديو ابتكر', PROJECT]]);
  assertEquals(F.pages.map((p) => [p.spaceId, p.name]), [[F.spaces[0].id, 'كرسي']]);
  // decision 15: each product with a numeric size (both carry 50×50) gets a size generator — its photo as a creation node, its own output list
  assertEquals(F.created.map((n) => [n.pageId, n.nodeType, n.ref]), [['page-1', 'panel', 'panel'], ['page-1', 'list', 'list'], ['page-1', 'image-generator', 'gen1'], ['page-1', 'list', 'out1'], ['page-1', 'image-generator', 'gen2'], ['page-1', 'list', 'out2'], ['page-1', 'image-generator', 'gen3'], ['page-1', 'list', 'out3'],
    ['page-1', 'creation', 'src4_0'], ['page-1', 'image-generator', 'gen4_0'], ['page-1', 'list', 'out4_0'], ['page-1', 'creation', 'src4_1'], ['page-1', 'image-generator', 'gen4_1'], ['page-1', 'list', 'out4_1']]);
  assertEquals(F.created[1].data, { itemType: 'image', mode: 'replace', items: [{ type: 'image', creationIdentifier: 'UP1' }, { type: 'image', creationIdentifier: 'UP2' }] }, 'the photos in product order, the product without a photo left out');
  assertEquals([F.created[2].data.prompt, F.created[2].data.negativePrompt, F.created[2].data.resolution, F.created[4].data.prompt, F.created[6].data.prompt.startsWith('A close-up detail photograph')], ['CHAIR FOCUS ' + FRAME_NOTE, 'people', '2k', 'CHAIR ENV ' + FRAME_NOTE, true]);
  assertEquals([F.created[8].data, F.created[9].data.prompt.includes('"50 CM"'), F.created[9].data.mode], [{ creationIdentifier: 'UP1' }, true, 'imagen-nano-banana-2']);
  assertEquals(F.connections.length, 10);
  assertEquals(F.connections[0], { spaceId: F.spaces[0].id, sourceElementId: F.created[1].nodeId, sourcePort: 'output-images', targetElementId: F.created[2].nodeId, targetPort: 'reference', dataType: 'image', pageId: 'page-1' });
  assertEquals([F.connections[6].sourceElementId, F.connections[6].sourcePort, F.connections[6].targetElementId], [F.created[8].nodeId, 'output', F.created[9].nodeId], 'the creation feeds its generator directly');
  assertEquals(F.created[11].data, { creationIdentifier: 'UP2' });
  assertEquals(r.body.sizes, 2);
  const flow = db.rows('studio_batches')[0].state.flow;
  assertEquals([flow.space_id, flow.page_id, flow.category, flow.order, flow.gens.map((g: any) => [g.shot, g.id, g.out, g.index])], [F.spaces[0].id, 'page-1', 'كرسي', [0, 1], [[1, F.created[2].nodeId, F.created[3].nodeId, undefined], [2, F.created[4].nodeId, F.created[5].nodeId, undefined], [3, F.created[6].nodeId, F.created[7].nodeId, undefined], [4, F.created[9].nodeId, F.created[10].nodeId, 0], [4, F.created[12].nodeId, F.created[13].nodeId, 1]]]);
  const cfg = db.rows('settings').find((s: any) => s.section === 'magnific').data;
  assertEquals([cfg.space_id, cfg.pages], [F.spaces[0].id, { 'كرسي': 'page-1' }]);
  assertEquals(cfg.flows[SB].gens, flow.gens, 'the server keeps its own record of the flow (the fetch trusts this one, not the batch state)');
  // a second batch of another category: the same Space, a new page; the same category again: the same page
  const second = '0b6f2f5e-1d2c-4a8b-9e3f-1234567890ac';
  await db.from('studio_batches').insert({ id: second, title: 'مرايات', type: 'Simple', state: { items: [item()] }, step: 6, status: 'draft', created_by: U.add });
  await db.from('image_shares').insert({ created_by: U.add, batch_id: second, item_index: 0, name: 'M.webp', path: second + '/row1-main.webp', url: 'https://s/3', expires_at: NOW, status: 'sent', creation_ref: 'UP3', sent_at: NOW });
  const r2 = await call(deps, { action: 'bridge_flow', batch_id: second, category: 'مرآة' });
  assertEquals([r2.body.page_id, r2.body.prompts, F.spaces.length, F.pages.length], ['page-2', 0, 1, 2]);
  assert(F.created.at(-9)!.data.prompt.startsWith('A professional product photograph'), 'no rows for the category: the generic words (8 nodes + the one product\'s 3 size nodes)');
  const r3 = await call(deps, { action: 'bridge_flow', batch_id: SB, category: 'كرسي' });
  assertEquals([r3.body.page_id, F.pages.length], ['page-1', 2]);
  // comments decision 49: a batch of the three flows (state.flow = 2 — its own marker) keeps the marker; the Magnific flow's copy is `mflow`
  const third = '0b6f2f5e-1d2c-4a8b-9e3f-1234567890ad';
  await db.from('studio_batches').insert({ id: third, title: 'فلو جديد', type: 'Simple', state: { flow: 2, case: 'sheet', items: [item()] }, step: 5, status: 'draft', created_by: U.add });
  await db.from('image_shares').insert({ created_by: U.add, batch_id: third, item_index: 0, name: 'N.webp', path: third + '/p1-0.webp', url: 'https://s/4', expires_at: NOW, status: 'sent', creation_ref: 'UP4', sent_at: NOW });
  assertEquals((await call(deps, { action: 'bridge_flow', batch_id: third, category: 'كرسي' })).body.result, 'ok');
  const st3 = db.rows('studio_batches').find((b: any) => b.id === third).state;
  assertEquals([st3.flow, st3.case, st3.mflow.category, st3.mflow.order, typeof st3.mflow.space_id], [2, 'sheet', 'كرسي', [0], 'string']);
  assertEquals(db.rows('settings').find((x: any) => x.section === 'magnific').data.flows[third].order, [0]);
});

Deno.test('bridge_fetch on a batch with a flow: the output lists read in order → shot s of photo k lands in slot s−1 of product order[k]; a second call finds nothing new; a link off the allowed hosts fails without stopping the rest', async () => {
  const F = flowBridge();
  // decision 15: a size generator of the second product (index 1) — its results go to that product's slot 3, whatever their place
  const gens = [{ shot: 1, id: NID(201), out: NID(301) }, { shot: 2, id: NID(202), out: NID(302) }, { shot: 3, id: NID(203), out: NID(303) }, { shot: 4, index: 1, id: NID(204), out: NID(304) }];
  F.outputs[NID(301)] = ['R11', 'R12']; F.outputs[NID(302)] = ['R21', 'OFF']; F.outputs[NID(303)] = ['R31']; F.outputs[NID(304)] = ['S41']; // shot 3 of the second photo not made yet
  const items = [item({ slots: [] }), item({ nameEn: 'Clay Mug', main: SB + '/row2-main.webp', refs: [], slots: [SB + '/own.png'] })];
  const flow = { space_id: 'a3000000-0000-4000-8000-000000000001', url: 'https://www.magnific.com/app/spaces/x', page_id: 'page-1', category: 'كرسي', panel: NID(100), list: NID(101), gens, order: [0, 1], made_at: NOW };
  const seed = { ...SEED, studio_batches: [batch({ created_by: U.add, state: { items, imgCount: 4, flow } })], settings: [{ section: 'magnific', data: { space_id: flow.space_id, pages: { 'كرسي': 'page-1' }, flows: { [SB]: flow } } }] };
  // a flow only in the member-writable batch state (another Space's ids) is never read: the lineage path runs instead
  const forged = setup({ vault: { ...LINKED }, bridge: flowBridge().bridge, seed: { ...seed, settings: [{ section: 'magnific', data: { space_id: 'a3000000-0000-4000-8000-000000000009', flows: {} } }] } });
  const rf = await call(forged.deps, { action: 'bridge_fetch', batch_id: SB });
  assertEquals([rf.body.flow, rf.body.found], [undefined, 0], 'the forged flow is ignored');
  const { deps, db } = setup({ vault: { ...LINKED }, bridge: F.bridge, seed });
  const r = await call(deps, { action: 'bridge_fetch', batch_id: SB });
  assertEquals([r.res.status, r.body.result, r.body.flow, r.body.found, r.body.offhost, r.body.placed, r.body.imported, r.body.failed, r.body.status], [200, 'ok', true, 5, 1, 5, 5, 0, 'ok'], 'OFF is dropped before the row (never fetched), counted as offhost');
  assertEquals(F.bridge.calls.filter((c) => c.op === 'tool').map((c) => c.name), ['spaces_get_nodes', 'creations_get']);
  assertEquals(F.bridge.calls[0].args, { spaceId: flow.space_id, nodeIds: [NID(301), NID(302), NID(303), NID(304)] });
  const imp = db.rows('image_imports')[0];
  assertEquals([imp.refs, imp.items], [['R11', 'R12', 'R21', 'R31', 'S41'], [{ index: 0, images: [0, 2, 3], slots: [0, 1, 2] }, { index: 1, images: [1, 4], slots: [0, 3] }]]);
  const st = db.rows('studio_batches')[0].state.items;
  assert(/imp-.*-1\.png$/.test(st[0].slots[0]) && /imp-.*-3\.png$/.test(st[0].slots[1]) && /imp-.*-4\.png$/.test(st[0].slots[2]), 'the pouf: shot 1 → slot 0, shot 2 → slot 1, shot 3 → slot 2');
  assertEquals(st[1].slots[0], SB + '/own.png', 'a filled slot is never overwritten');
  assert(/imp-.*-2\.png$/.test(st[1].slots[1]), 'the mug\'s shot 1 takes the next empty slot');
  assert(/imp-.*-5\.png$/.test(st[1].slots[3]), 'the mug\'s size drawing (decision 15) → slot 3');
  // again: nothing new; then the site finishes the missing shot → one more
  const r2 = await call(deps, { action: 'bridge_fetch', batch_id: SB });
  assertEquals([r2.body.found, r2.body.placed, db.rows('image_imports').length], [0, 0, 1]);
  F.outputs[NID(303)].push('R32');
  const r3 = await call(deps, { action: 'bridge_fetch', batch_id: SB });
  assertEquals([r3.body.found, r3.body.placed, db.rows('image_imports').length], [1, 1, 2]);
  assert(/imp-.*-1\.png$/.test(db.rows('studio_batches')[0].state.items[1].slots[2]), 'the mug\'s shot 3 → slot 2');
});

// ---------------------------------------------------------------- phase 9.5.1 «التسويق»: campaign / campaign_edit (decisions 8–9)

const CMP = 'f0000000-0000-4000-8000-000000000001'; const CMP_OLD = 'f0000000-0000-4000-8000-000000000002'; const TPL = 'f1000000-0000-4000-8000-000000000001';
const cstate = () => ({
  w: { goal: 'منتج جديد', idea: 'كولكشن الشتا', media: { post: { notes: 'ألوان دافية', use: [{ t: 'file', path: CMP + '/up-logo.png' }], ref: [{ t: 'tpl', tpl: TPL }] }, carousel: { use: [], ref: [] } }, extra: {} },
  pieces: [{ id: 'P1', kind: 'بوست', n: 1, size: '1080x1350', idea: 'المخدة على كنبة', title: 'دفا الشتا', use: [{ t: 'product', id: 4001 }], ref: [], img: CMP + '/gen-P1-old.png' },
    { id: 'C1', kind: 'كاروسيل', n: 1, size: '1080x1080', slides: [{ n: 1, idea: 'الغرزة' }], img: null }],
});
const MKT_SEED = { ...SEED, mkt_campaigns: [{ id: CMP, name: 'كولكشن الشتا', state: cstate(), archived_at: null }, { id: CMP_OLD, name: 'قديمة', state: cstate(), archived_at: '2026-11-01T00:00:00Z' }],
  mkt_templates: [{ id: TPL, kind: 'post', image: 'templates/t1.png', descr: 'المنتج في النص', deleted_at: null }] };
const MKT_FILES = { ...FILES, [`marketing/${CMP}/up-logo.png`]: PNG, ['marketing/templates/t1.png']: PNG, [`marketing/${CMP}/gen-P1-old.png`]: PNG };

Deno.test('campaign (9.5.1): marketing.create only; the piece read from the saved state → its prompt with the Arabic text, the refs in order (the product, the upload, the template), the image in bucket marketing under the campaign; ai_runs source campaign', async () => {
  const { deps, asked, storage, db, fetched } = setup({ seed: MKT_SEED, storage: { ...MKT_FILES }, replies: [{ images: [img()], credits: 60 }, { images: [img(new Uint8Array([255, 216, 255, 1]), 'image/jpeg')], credits: null }] });
  assertEquals((await call(deps, { action: 'campaign', campaign_id: CMP, piece: 'P1' }, 'jwt-add')).res.status, 401, 'products.add is not marketing.create');
  const r = await call(deps, { action: 'campaign', campaign_id: CMP, piece: 'P1', model: 'gpt-image-2' }, 'jwt-mkt');
  assertEquals([r.res.status, r.body.result, r.body.bucket, r.body.credits], [200, 'ok', 'marketing', 60]);
  assert(r.body.path.startsWith(CMP + '/gen-P1-') && r.body.path.endsWith('.png'), r.body.path);
  assert(storage['marketing/' + r.body.path], 'stored under the campaign');
  assertEquals([asked[0].width, asked[0].height, asked[0].refs.length, asked[0].model], [1080, 1350, 3, 'gpt-image-2']);
  for (const bit of ['«دفا الشتا»', '«المنتج في النص»', 'The first 2 reference images', '«ألوان دافية»']) assert(asked[0].prompt.includes(bit), bit);
  assert(fetched.some((u) => u.endsWith('/c.jpg')), 'the product photo fetched from the site');
  const run = db.rows('ai_runs').at(-1); assertEquals([run.action, run.source, run.label, run.status, run.credits], ['image', 'campaign', 'بوست 1', 'ok', 60]);
  // a carousel slide at the piece's size; a JPEG stays JPEG (Instagram takes no WebP)
  const sl = await call(deps, { action: 'campaign', campaign_id: CMP, piece: 'C1', slide: 0 }, 'jwt-mkt');
  assertEquals([sl.res.status, asked[1].width, asked[1].height], [200, 1080, 1080]);
  assert(sl.body.path.includes('/gen-C1-s1-') && sl.body.path.endsWith('.jpg'), sl.body.path);
  assertEquals((await call(deps, { action: 'campaign', campaign_id: CMP_OLD, piece: 'P1' }, 'jwt-mkt')).res.status, 404, 'an archived campaign');
  assertEquals((await call(deps, { action: 'campaign', campaign_id: CMP, piece: 'P9' }, 'jwt-mkt')).body.field, 'piece');
  assertEquals((await call(deps, { action: 'campaign', campaign_id: CMP, piece: 'C1', slide: 4 }, 'jwt-mkt')).body.field, 'piece', 'no such slide');
  assertEquals((await call(deps, { action: 'campaign', campaign_id: 'nope', piece: 'P1' }, 'jwt-mkt')).body.field, 'campaign_id');
});

Deno.test('agent_image (0084 decision 6): marketing.create; the member\'s own designer chat only (another\'s, a buyer chat, a deleted one = 404); one image from the prompt into agents/<member>/<chat>/ and the assistant\'s turn with it; ai_runs source agent', async () => {
  const CH = 'c0000000-0000-4000-8000-0000000000aa'; const CB = 'c0000000-0000-4000-8000-0000000000bb'; const CO = 'c0000000-0000-4000-8000-0000000000cc';
  const seed = { ...SEED, mkt_agent_chats: [
    { id: CH, member_id: U.mkt, agent: 'designer', title: 'بوست', created_at: '2026-11-01T00:00:00Z', updated_at: '2026-11-01T00:00:00Z', deleted_at: null },
    { id: CB, member_id: U.mkt, agent: 'buyer', title: 'حملات', created_at: '2026-11-01T00:00:00Z', updated_at: '2026-11-01T00:00:00Z', deleted_at: null },
    { id: CO, member_id: U.admin, agent: 'designer', title: 'الأدمن', created_at: '2026-11-01T00:00:00Z', updated_at: '2026-11-01T00:00:00Z', deleted_at: null }] };
  const { deps, asked, storage, db } = setup({ seed, replies: [{ images: [img()], credits: 40 }] });
  assertEquals((await call(deps, { action: 'agent_image', chat_id: CH, prompt: 'p' }, 'jwt-add')).res.status, 401, 'products.add is not marketing.create');
  assertEquals((await call(deps, { action: 'agent_image', chat_id: CH, prompt: 'p' }, 'jwt-mkt-noai')).res.status, 401, '0185: the designer is not opened to him (his own chat)');
  assertEquals((await call(deps, { action: 'agent_image', chat_id: CH, prompt: '  ' }, 'jwt-mkt')).body.field, 'prompt');
  assertEquals((await call(deps, { action: 'agent_image', chat_id: CO, prompt: 'p' }, 'jwt-mkt')).res.status, 404, 'another member\'s chat');
  assertEquals((await call(deps, { action: 'agent_image', chat_id: CB, prompt: 'p' }, 'jwt-mkt')).res.status, 404, 'not a designer chat');
  assertEquals(asked.length, 0);
  const r = await call(deps, { action: 'agent_image', chat_id: CH, prompt: 'A cozy macrame flat lay' }, 'jwt-mkt');
  assertEquals([r.res.status, r.body.result, r.body.bucket, r.body.credits], [200, 'ok', 'marketing', 40]);
  assert(r.body.path.startsWith('agents/' + U.mkt + '/' + CH + '/') && r.body.path.endsWith('.png'), r.body.path);
  assert(storage['marketing/' + r.body.path], 'stored in the member\'s folder');
  assertEquals([asked[0].width, asked[0].height, asked[0].refs.length], [1080, 1350, 0]);
  assert(asked[0].prompt.startsWith('A cozy macrame flat lay'));
  const turn = db.rows('mkt_agent_messages').at(-1);
  assertEquals([turn.chat_id, turn.role, turn.text, turn.images, r.body.turn.images], [CH, 'assistant', '', [r.body.path], [r.body.path]]);
  const run = db.rows('ai_runs').at(-1); assertEquals([run.action, run.source, run.label, run.status, run.credits], ['image', 'agent', 'A cozy macrame flat lay', 'ok', 40]);
  await db.from('mkt_agent_chats').update({ deleted_at: '2026-11-02T00:00:00Z' }).eq('id', CH);
  assertEquals((await call(deps, { action: 'agent_image', chat_id: CH, prompt: 'p' }, 'jwt-mkt')).res.status, 404, 'a deleted chat');
});

Deno.test('campaign_edit (decision 9): the piece\'s current image edited by the pins and the note → a new edit- path; no image yet → 400 image; nothing asked → 400 note', async () => {
  const { deps, asked, db } = setup({ seed: MKT_SEED, storage: { ...MKT_FILES }, replies: [{ images: [img()], credits: 75 }] });
  const r = await call(deps, { action: 'campaign_edit', campaign_id: CMP, piece: 'P1', note: 'أدفى', pins: [{ x: 10, y: 80, text: 'الخلفية فاتحة' }] }, 'jwt-mkt');
  assertEquals([r.res.status, asked[0].kind, asked[0].op, asked[0].refs.length], [200, 'edit', 'instruction', 1]);
  assert(r.body.path.startsWith(CMP + '/edit-P1-'), r.body.path);
  assert(asked[0].prompt.includes('at about 10% from the left and 80% from the top: الخلفية فاتحة') && asked[0].prompt.includes('General change: أدفى.'));
  assertEquals(db.rows('ai_runs').at(-1).label, 'بوست 1 · تعديل');
  assertEquals((await call(deps, { action: 'campaign_edit', campaign_id: CMP, piece: 'C1', note: 'x' }, 'jwt-mkt')).body.field, 'image');
  assertEquals((await call(deps, { action: 'campaign_edit', campaign_id: CMP, piece: 'P1' }, 'jwt-mkt')).body.field, 'note');
});

// ---------------------------------------------------------------- phase 9.5.5: the video through the bridge (decisions 57–64)
const VID_SEED = { ...SEED, mkt_campaigns: [{ id: CMP, name: 'فيديو الشتا', archived_at: null, state: { w: { goal: 'منتج جديد', idea: 'كولكشن الشتا', media: { video: { notes: 'نور عصاري', use: [], ref: [], voice: 'upload' } } },
  pieces: [{ id: 'V1', kind: 'فيديو', n: 1, size: '9:16', model: 'seedance-2.5', dur: 10, method: 'separate', sceneCount: 2, idea: 'المخدة في القعدة',
    scenes: [{ n: 1, d: 5, idea: 'لقطة قريبة', cam: 'زوم بطيء', img: CMP + '/gen-V1-s1-a.png' }, { n: 2, d: 5, idea: 'القعدة', cam: 'ثابتة', img: CMP + '/gen-V1-s2-a.png' }] }, { id: 'P1', kind: 'بوست', n: 1 }] } }], mkt_video_jobs: [] };
const VID_FILES = { ['marketing/' + CMP + '/gen-V1-s1-a.png']: PNG, ['marketing/' + CMP + '/gen-V1-s2-a.png']: PNG, ['marketing/' + CMP + '/vid-V1-up1-x.mp3']: new Uint8Array([73, 68, 51, 4]) };
function videoBridge(state: { done?: Set<string>; failed?: Set<string> } = {}) {
  const done = state.done ?? new Set<string>(); const failed = state.failed ?? new Set<string>(); let n = 0;
  const tools: Record<string, (a: any) => unknown> = {
    creations_upload_image: (a) => ({ identifier: 'up-' + a.fileName.replace(/\W/g, '') }),
    video_generate: () => ({ creations: [{ identifier: 'clip-' + (++n) }] }),
    audio_tts: () => ({ identifier: 'vo-' + (++n) }),
    audio_music_generate: () => ({ creation: { identifier: 'mu-' + (++n) } }),
    creations_request_upload: () => ({ url: 'https://put.test/tmp/1', path: 'tmp/1' }),
    creations_finalize_upload: () => ({ identifier: 'upl-' + (++n) }),
    video_concatenate: () => ({ identifier: 'cut-' + (++n) }),
    video_audio_mix: () => ({ identifier: 'mix-' + (++n) }),
    // phase ح (decision 57): Magnific's own price — its list credits and what the account pays (400 a second here, apart on purpose)
    simulate_cost: (a) => (a.tool === 'images_generate' ? { credits: 50, payment: { userPayableCredits: 50 } } : { credits: a.arguments.duration * 440, isUnlimited: false, certainty: 'exact', payment: { coverage: 'partial', userPayableCredits: a.arguments.duration * 400, certainty: 'exact' } }), // a video's frame on Magnific's images (Safwat 7 Dec)
    creations_wait: (a) => ({ creations: a.identifiers.map((id: string) => ({ identifier: id, status: done.has(id) ? 'completed' : failed.has(id) ? 'failed' : 'in_progress', url: done.has(id) ? 'https://pikaso.cdnpk.net/v/' + id + (id.startsWith('vo') || id.startsWith('mu') ? '.mp3' : '.mp4') : null })) }),
  };
  const bridge = fakeBridge(tools); return { bridge, done, failed, tools };
}
const vcall = (deps: any, action: string, extra: any = {}) => call(deps, { action, campaign_id: CMP, piece: 'V1', ...extra }, 'jwt-mkt');

// 15 Nov: the writing (ai-content marketing) takes a video piece itself as its target, for its idea and its caption — the images do not
Deno.test('campaign / campaign_edit on a video piece with no scene: refused 400 piece before anything is asked or kept (a video piece has no image of its own — its scenes have)', async () => {
  const { deps, asked, db } = setup({ seed: structuredClone(VID_SEED), storage: { ...VID_FILES } });
  for (const b of [{ action: 'campaign' }, { action: 'campaign', slide: -1 }, { action: 'campaign_edit', note: 'أدفى' }, { action: 'campaign', slide: 5 }]) {
    const r = await vcall(deps, b.action, b); assertEquals([r.res.status, r.body.field], [400, 'piece']);
  }
  assertEquals([asked.length, db.rows('ai_runs').length], [0, 0]);
});

Deno.test('video_clip (marketing.create, the bridge linked): the scene\'s key frame uploaded by a signed link, video_generate with the model\'s slug / ratio / seconds / ambient audio at 720p, a running job — its credits Magnific\'s own price (simulate_cost on the same arguments before anything goes up, phase ح decision 57) kept on Magnific\'s own cap (video tools decision 12); chained = one multi-shot call; the limits; no price = no clip', async () => {
  const F = videoBridge(); const { deps, db, storage } = setup({ vault: { ...LINKED }, bridge: F.bridge, seed: structuredClone(VID_SEED), storage: { ...VID_FILES } });
  assertEquals((await call(deps, { action: 'video_clip', campaign_id: CMP, piece: 'V1', scene: 0 }, 'jwt-add')).res.status, 401);
  const r = await vcall(deps, 'video_clip', { scene: 1 });
  assertEquals([r.res.status, r.body.result, r.body.job.kind, r.body.job.scene, r.body.job.status, r.body.job.ref], [200, 'ok', 'clip', 1, 'running', 'clip-1']);
  const up = F.bridge.calls.find((c: any) => c.name === 'creations_upload_image'); assert(up.args.url.startsWith('https://signed.test/marketing/' + CMP + '/gen-V1-s2-a.png'));
  const g = F.bridge.calls.find((c: any) => c.name === 'video_generate').args;
  // Safwat 14 Dec: a clip of a joined video (two scenes) is asked with no sound — one music track goes under the whole video
  assertEquals([g.slug, g.duration, g.aspectRatio, g.resolution, g.withSoundEffects, g.noMusic, g.keyframes.start.url, g.folderReference], ['bytedance-seedance-pro-2.5', 5, '9:16', '720p', undefined, undefined, 'up-scene2png', PROJECT]);
  assert(!/Audio:/.test(g.prompt), 'no sound asked in its words either');
  assert(g.prompt.includes('«القعدة»') && g.prompt.includes('«نور عصاري»') && g.prompt.includes('static camera'));
  // the price asked first, on the same arguments with the files as placeholders (simulate_cost reads their shape, never charges)
  const names = F.bridge.calls.map((c: any) => c.name).filter((x: string) => x !== 'video_models_list');
  assertEquals(names.slice(0, 3), ['simulate_cost', 'creations_upload_image', 'video_generate'], 'priced before anything goes up');
  const sim = F.bridge.calls.find((c: any) => c.name === 'simulate_cost').args;
  assertEquals([sim.tool, sim.arguments.slug, sim.arguments.duration, sim.arguments.resolution, sim.arguments.aspectRatio], ['video_generate', 'bytedance-seedance-pro-2.5', 5, '720p', '9:16']);
  assertEquals(sim.arguments.keyframes.start.url, 'ibtekrQuoteStart');
  const run = db.rows('ai_runs').at(-1); assertEquals([run.action, run.source, run.label, run.status, Number(run.credits), run.tool], ['image', 'video', 'فيديو 1 · المشهد 2', 'ok', 2000, 'magnific'], 'what Magnific says the account pays (5 s × 400) — not its list number, not a rate of ours');
  assertEquals(db.rows('mkt_video_jobs')[0].data.credits, 2000);
  assertEquals(db.rows('mkt_video_jobs')[0].data.frame, 'up-scene2png');
  assertEquals((await vcall(deps, 'video_clip', { scene: 5 })).body.field, 'scene');
  assertEquals((await vcall(deps, 'video_clip', { scene: 0, piece: 'P1' })).body.field, 'piece');
  // phase ط1 (decision 64): a piece saved «chained» is a clip a scene now — no one multi-shot call, a scene asked
  const seed2: any = structuredClone(VID_SEED); seed2.mkt_campaigns[0].state.pieces[0].method = 'chained';
  const F2 = videoBridge(); const d2 = setup({ vault: { ...LINKED }, bridge: F2.bridge, seed: seed2, storage: { ...VID_FILES } });
  assertEquals((await vcall(d2.deps, 'video_clip')).body.field, 'scene');
  const c = await vcall(d2.deps, 'video_clip', { scene: 0 });
  assertEquals([c.res.status, c.body.job.scene], [200, 0]);
  const g2 = F2.bridge.calls.find((x: any) => x.name === 'video_generate').args;
  assertEquals(g2.multi_prompt, undefined);
  // Magnific not answering the price = no clip: nothing goes up, no job, no run (never a number of ours)
  const F4 = videoBridge(); delete F4.tools.simulate_cost; const d4 = setup({ vault: { ...LINKED }, bridge: F4.bridge, seed: structuredClone(VID_SEED), storage: { ...VID_FILES } });
  assertEquals((await vcall(d4.deps, 'video_clip', { scene: 0 })).res.status, 502);
  assertEquals(F4.bridge.calls.filter((x: any) => ['creations_upload_image', 'video_generate'].includes(x.name)).length, 0);
  assertEquals([d4.db.rows('mkt_video_jobs').length, d4.db.rows('ai_runs').length], [0, 0]);
  // no bridge linked → 503; a scene without an image → 400 image
  const none = setup({ vault: {}, bridge: videoBridge().bridge, seed: structuredClone(VID_SEED), storage: { ...VID_FILES } });
  assertEquals((await vcall(none.deps, 'video_clip', { scene: 0 })).res.status, 503);
  const seed3: any = structuredClone(VID_SEED); delete seed3.mkt_campaigns[0].state.pieces[0].scenes[0].img;
  assertEquals((await vcall(setup({ vault: { ...LINKED }, bridge: videoBridge().bridge, seed: seed3, storage: { ...VID_FILES } }).deps, 'video_clip', { scene: 0 })).body.field, 'image');
  assert(!JSON.stringify(storage).includes('at-1'));
});

Deno.test('video_voice / video_music / video_upload: the catalog voice on ElevenLabs v3, Lyria 3 with the type, a member\'s audio file PUT then finalized as a done upload job; the open-jobs cap', async () => {
  const F = videoBridge(); const { deps, db, fetchInits, fetched } = setup({ vault: { ...LINKED }, bridge: F.bridge, seed: structuredClone(VID_SEED), storage: { ...VID_FILES } });
  const v = await vcall(deps, 'video_voice', { voice: 'm-eg-1', text: 'الدفا الحقيقي من إيد صانعة مصرية' });
  assertEquals([v.res.status, v.body.job.kind, v.body.job.ref, v.body.job.data], [200, 'voice', 'vo-1', { voice: 'm-eg-1', chars: 32 }]);
  const t = F.bridge.calls.find((c: any) => c.name === 'audio_tts').args; assertEquals([t.voiceId, t.model, t.text], [1171, 'eleven_v3', 'الدفا الحقيقي من إيد صانعة مصرية']);
  assertEquals((await vcall(deps, 'video_voice', { voice: 'x', text: 'y' })).body.field, 'voice');
  const m = await vcall(deps, 'video_music', { type: 'شرقي حديث' });
  assertEquals([m.res.status, m.body.job.kind, m.body.job.ref], [200, 'music', 'mu-2']);
  assert(F.bridge.calls.find((c: any) => c.name === 'audio_music_generate').args.prompt.includes('oud'));
  // Safwat 7 Dec: «أخرى» = his own style prompt, wrapped as instrumental background music; empty / too short / «<>» refused before any call
  const nMusic = () => F.bridge.calls.filter((c: any) => c.name === 'audio_music_generate').length; const before = nMusic();
  for (const bad of [{ type: 'أخرى' }, { type: 'أخرى', prompt: 'اه' }, { type: 'أخرى', prompt: 'بيانو <b>' }, { type: 'أخرى', prompt: 'x'.repeat(301) }]) assertEquals((await vcall(deps, 'video_music', bad)).body.field, 'prompt');
  assertEquals(nMusic(), before);
  const own = await vcall(deps, 'video_music', { type: 'أخرى', prompt: '  بيانو هادي   مع وتريات خفيفة ' }); assertEquals([own.res.status, own.body.job.kind, own.body.job.data], [200, 'music', { type: 'أخرى' }]);
  const op = F.bridge.calls.filter((c: any) => c.name === 'audio_music_generate').at(-1).args.prompt;
  assert(op.includes('بيانو هادي مع وتريات خفيفة') && op.includes('instrumental, no vocals') && !op.includes('oud'));
  const u = await vcall(deps, 'video_upload', { path: CMP + '/vid-V1-up1-x.mp3', role: 'music' });
  assertEquals([u.res.status, u.body.job.kind, u.body.job.status, u.body.job.ref, u.body.job.data.role, u.body.job.path], [200, 'upload', 'done', 'upl-4', 'music', CMP + '/vid-V1-up1-x.mp3']);
  assertEquals(fetched.at(-1), 'https://put.test/tmp/1'); assertEquals(fetchInits.at(-1).method, 'PUT'); assertEquals(fetchInits.at(-1).headers['Content-Type'], 'audio/mpeg');
  assertEquals(F.bridge.calls.find((c: any) => c.name === 'creations_finalize_upload').args.path, 'tmp/1');
  assertEquals((await vcall(deps, 'video_upload', { path: CMP + '/gen-V1-s1-a.png', role: 'music' })).body.field, 'path');
  // the cap: six open jobs a piece
  for (let i = 0; i < 3; i++) await vcall(deps, 'video_music', { type: 'مبهجة' });
  assertEquals(db.rows('mkt_video_jobs').filter((j: any) => j.status === 'running').length, 6);
  assertEquals((await vcall(deps, 'video_clip', { scene: 0 })).res.status, 409);
  assertEquals(db.rows('ai_runs').filter((r: any) => r.source === 'video').length, 7);
});

// phase 11 (decision 15): the voice on ElevenLabs direct and the clips on Veo when the settings say so — the files kept in bucket marketing
// and put onto Magnific (when linked) so the assembly still works; the USD cost on the run row; a missing key names the provider
Deno.test('providers: voice on ElevenLabs direct → MP3 kept + uploaded to Magnific as a done voice job at its USD; a Veo clip → an operation on a running job, video_poll finishes it (download, keep, upload) or fails it; missing keys → 503 with the provider', async () => {
  const F = videoBridge();
  const seed: any = structuredClone(VID_SEED); seed.settings = [{ section: 'ai', data: { providers: { voice: { default: 'elevenlabs' }, video: { default: 'veo', models: { veo: 'veo-3.1-fast-generate-preview' } } } } }];
  const { deps, db, storage, fetched } = setup({ vault: { ...LINKED }, bridge: F.bridge, seed, storage: { ...VID_FILES }, env: { ELEVENLABS_API_KEY: 'el-x', GEMINI_API_KEY: 'g-x' } });
  // the direct providers reserve USD on the content cap (ai_run_start of 0024) — the fake answers ok and keeps the reserve on the row
  const reserves: number[] = [];
  const usdStart = (d: any) => ((orig) => async (name: string, args: any) => { if (name !== 'ai_run_start') return orig(name, args); reserves.push(args.p_reserve); const { data } = await d.from('ai_runs').insert({ created_at: NOW, ...args.p_row, status: 'pending', credits: 0, cost_usd: args.p_reserve }).select('id').single(); return { data: { result: 'ok', id: data.id }, error: null }; })(d.rpc.bind(d));
  (deps.db as any).rpc = usdStart(deps.db);
  const tts: any[] = []; (deps as any).tts = async (r: any) => { tts.push(r); return { bytes: new Uint8Array(200).fill(7), mime: 'audio/mpeg' }; };
  const veo: any[] = []; const ops: Record<string, any> = {};
  (deps as any).veo = { start: async (r: any) => { veo.push({ model: r.model, prompt: r.prompt, image: r.image ? r.image.bytes.length : null, aspect: r.aspect, seconds: r.seconds }); const op = 'models/veo/operations/op' + (veo.length); ops[op] = { done: false }; return op; },
    poll: async (op: string) => ops[op] ?? { done: true, error: 'gone' }, download: async (uri: string) => { fetched.push(uri); return { bytes: new Uint8Array(500).fill(1), mime: 'video/mp4' }; } };
  const v = await vcall(deps, 'video_voice', { voice: 'm-eg-1', text: 'الدفا الحقيقي' });
  assertEquals([v.res.status, v.body.job.kind, v.body.job.status, v.body.job.ref, v.body.job.data.provider], [200, 'voice', 'done', 'upl-1', 'elevenlabs'], JSON.stringify(v.body));
  assertEquals(tts, [{ text: 'الدفا الحقيقي', voiceId: null, model: 'eleven_v3' }]);
  assert(/^.*\/vid-V1-vo-[0-9a-z]+\.mp3$/.test(v.body.job.path), v.body.job.path); assertEquals(storage['marketing/' + v.body.job.path].length, 200);
  assertEquals(F.bridge.calls.filter((c: any) => c.name === 'creations_finalize_upload').length, 1, 'onto Magnific for the assembly');
  assertEquals(F.bridge.calls.filter((c: any) => c.name === 'audio_tts').length, 0, 'the bridge\'s TTS not called');
  assertEquals(Number(db.rows('ai_runs').at(-1).cost_usd), 0.0039); // 13 characters × $0.30 / 1000
  assertEquals(reserves, [0.0039], 'reserved on the content cap before the call');
  // a Veo clip: the scene's key frame, the aspect of the piece, the seconds nearest Veo's; a running job with the operation
  const c = await vcall(deps, 'video_clip', { scene: 1 });
  assertEquals([c.res.status, c.body.job.kind, c.body.job.status, c.body.job.ref, c.body.job.data.provider, c.body.job.data.duration], [200, 'clip', 'running', null, 'veo', 4], JSON.stringify(c.body));
  assertEquals([veo[0].model, veo[0].image, veo[0].aspect, veo[0].seconds], ['veo-3.1-fast-generate-preview', PNG.length, '9:16', 4]); assert(veo[0].prompt.includes('القعدة') && veo[0].prompt.includes('Camera: static camera.') && !/on-screen/i.test(veo[0].prompt));
  assertEquals(F.bridge.calls.filter((c: any) => c.name === 'video_generate').length, 0);
  assertEquals((await vcall(deps, 'video_clip', { scene: 0, piece: 'V1' })).res.status, 200);
  let p = await vcall(deps, 'video_poll');
  assertEquals([p.res.status, p.body.open], [200, 2], 'still running');
  ops['models/veo/operations/op1'] = { done: true, uri: 'https://generativelanguage.googleapis.com/v1beta/files/abc:download?alt=media' };
  ops['models/veo/operations/op2'] = { done: true, error: 'filtered' };
  p = await vcall(deps, 'video_poll');
  const J = db.rows('mkt_video_jobs').filter((j: any) => j.kind === 'clip');
  assertEquals(J.map((j: any) => [j.scene, j.status, j.error]), [[1, 'done', null], [0, 'failed', 'filtered']]);
  assert(/\/vid-V1-s2-[0-9a-z]+\.mp4$/.test(J[0].path), J[0].path); assertEquals(J[0].creation_ref, null, 'kept here only — onto Magnific only when it is mixed there (Safwat 7 Dec)'); assertEquals(J[0].bytes, 500);
  assertEquals(p.body.open, 0);
  // no keys → 503 naming the provider, no job
  const nk = setup({ vault: { ...LINKED }, bridge: videoBridge().bridge, seed: structuredClone(seed), storage: { ...VID_FILES } }); (nk.deps as any).tts = async () => { throw new Error('no'); }; (nk.deps as any).veo = (deps as any).veo; (nk.deps.db as any).rpc = usdStart(nk.deps.db);
  assertEquals((await vcall(nk.deps, 'video_voice', { voice: 'm-eg-1', text: 'x' })).body, { error: 'not_configured', configured: false, provider: 'elevenlabs' });
  assertEquals((await vcall(nk.deps, 'video_clip', { scene: 0 })).body, { error: 'not_configured', configured: false, provider: 'veo' });
  assertEquals(nk.db.rows('mkt_video_jobs').length, 0);
});

// ---- video tools phase F (2026-11-30-video-tools.md, phase F — Safwat 3 Dec: «عايز ابدل mcp ب api» · «حطلي موديلات الفيديوهات بس»;
// read 3 Dec on docs.higgsfield.ai): Higgsfield by its API key — no MCP server — every video workflow of the catalog (IBVideoTools)
const HV = (globalThis as any).IBVideoTools;
const hm = (id: string) => HV.model('higgsfield', id);
Deno.test('Higgsfield (providers/higgsfield.ts — phase F): each workflow its own input from the catalog (the frame by its field, a source video, the seconds, the quality, the shape, the sound switch, a style); the key pasted as-is as «Key …» to api.higgsfield.ai only; uploads through its link with no key; a real cancel; the estimate in USD rounded up; the statuses and refusals by their words only; the video from its CDN with no key', async () => {
  const img = 'https://cdn.higgsfield.ai/up/frame.png'; const vid = 'https://cdn.higgsfield.ai/up/src.mp4';
  const r = { prompt: 'لقطة', image: img, video: null, seconds: 5, audio: false, quality: '720p', shape: null, preset: null };
  const SD = 'bytedance/seedance-2.5/image-to-video';
  assertEquals(higgsfieldInput(hm(SD), { ...r, seconds: 40, audio: true }), { prompt: 'لقطة', image_url: img, duration: 30, resolution: '720p', generate_audio: true });
  assertEquals(higgsfieldInput(hm(SD), { ...r, seconds: 2, quality: '1080p' }), { prompt: 'لقطة', image_url: img, duration: 4, resolution: '1080p', generate_audio: false });
  assertEquals(higgsfieldInput(hm(SD), { ...r, quality: '8k' })!.resolution, '720p', 'a quality the model has not = 720p');
  assertEquals(higgsfieldInput(hm('kling-video/v3.0/pro/image-to-video'), { ...r, audio: true }), { prompt: 'لقطة', image_url: img, duration: 5, sound: 'on' }, 'one shot — multi_shots left off, no quality to pick');
  assertEquals(higgsfieldInput(hm('minimax/h3/image-to-video'), { ...r, seconds: 3, audio: true }), { prompt: 'لقطة', image_url: img, duration: 5, resolution: '2K' }, 'silent — no switch, its only quality');
  // phase ح (decision 55): each workflow by the scene's way — «صور + برومت» = the reference images (one at least, up to its page's limit)
  // and never its start frame; «صورة بداية + صورة نهاية» = the end frame by the model's own field; «برومت بس» = neither
  const refs = Array.from({ length: 12 }, (_, i) => 'https://cdn.higgsfield.ai/up/ref' + i + '.png'); const end = 'https://cdn.higgsfield.ai/up/end.png';
  assertEquals(higgsfieldInput(hm('minimax/h3/reference-to-video'), { ...r, way: 'refimg', refs: refs.slice(0, 2), shape: 'auto' }), { prompt: 'لقطة', image_urls: refs.slice(0, 2), duration: 5, resolution: '2K', aspect_ratio: 'auto' }, 'the references go, the frame does not');
  assertEquals(higgsfieldInput(hm('minimax/h3/reference-to-video'), { ...r, way: 'refimg', refs: [...refs, 'http://x/y.png'] })!.image_urls, refs.slice(0, 9), 'https only, up to its page\'s nine');
  assertEquals([higgsfieldInput(hm('minimax/h3/reference-to-video'), { ...r, way: 'refimg', refs: [] }), higgsfieldInput(hm('minimax/h3/reference-to-video'), r)], [null, null], 'no reference = nothing; it takes no start frame');
  assertEquals(higgsfieldInput(hm(SD), { ...r, way: 'firstlast', end }), { prompt: 'لقطة', image_url: img, end_image_url: end, duration: 5, resolution: '720p', generate_audio: false });
  assertEquals(higgsfieldInput(hm('kling-video/v3.0/pro/image-to-video'), { ...r, way: 'firstlast', end })!.last_image_url, end, 'Kling 3.0\'s own field');
  assertEquals(higgsfieldInput(hm('kling-video/o3/first-last-frame'), { ...r, way: 'firstlast', end, shape: '9:16' }), { prompt: 'لقطة', first_frame_url: img, last_frame_url: end, duration: 5, aspect_ratio: '9:16', sound: 'off' });
  assertEquals([higgsfieldInput(hm(SD), { ...r, way: 'firstlast' }), higgsfieldInput(hm(SD), { ...r, way: 'firstlast', end: 'http://x/e.png' }), higgsfieldInput(hm(SD), { ...r, way: 'firstlast', image: null, end }),
    higgsfieldInput(hm('bytedance/seedance-2.5/text-to-video'), { ...r, way: 'firstlast', end })], [null, null, null, null], 'both frames by a field of the model, or nothing');
  assertEquals(higgsfieldInput(hm(SD), { ...r, end })!.end_image_url, undefined, '«صورة بداية بس»: the end frame never goes');
  assertEquals(higgsfieldInput(hm('minimax/hailuo-2.3/standard/image-to-video'), { ...r, seconds: 8 }), { prompt: 'لقطة', image_url: img, duration: 6 }, 'its fixed lengths');
  assertEquals(higgsfieldInput(hm('kling-video/o3/first-last-frame'), { ...r, shape: '9:16' }), { prompt: 'لقطة', first_frame_url: img, duration: 5, aspect_ratio: '9:16', sound: 'off' }, 'its start frame alone');
  assertEquals(higgsfieldInput(hm('bytedance/seedance-2.5/text-to-video'), { ...r, way: 'text', shape: '9:16' }), { prompt: 'لقطة', duration: 5, resolution: '720p', aspect_ratio: '9:16', generate_audio: false }, 'from words: the frame does not go');
  const GROK = 'xai/grok-imagine-video/v1.5/reference-to-video';
  assertEquals(higgsfieldInput(hm(GROK), { ...r, way: 'text', shape: '9:16' }), { prompt: 'لقطة', duration: 5, resolution: '720p', aspect_ratio: '9:16' }, 'from words — its sound its own');
  assertEquals(higgsfieldInput(hm(GROK), { ...r, way: 'refimg', refs })!.image_urls, refs.slice(0, 7), 'its seven references');
  assertEquals(higgsfieldInput(hm(GROK), r)!.image_url, img, 'its start frame for «صورة بداية بس»');
  assertEquals(higgsfieldInput(hm('kling-video/v3/motion-control/pro'), { ...r, way: 'motion', video: vid, audio: true }), { prompt: 'لقطة', image_url: img, video_url: vid, keep_original_sound: 'yes' }, 'the length from the source video');
  assertEquals(higgsfieldInput(hm('bytedance/seedance-2.5/video-edit'), { ...r, way: 'edit', video: vid, refs: [img] }), { prompt: 'لقطة', video_url: vid, image_urls: [img], resolution: '720p', generate_audio: false }, 'the references beside the source');
  assertEquals(higgsfieldInput(hm('bytedance/seedance-2.5/video-edit'), { ...r, way: 'edit', video: vid }), { prompt: 'لقطة', video_url: vid, resolution: '720p', generate_audio: false }, 'its references optional');
  assertEquals(higgsfieldInput(hm('kling-video/o3/video-edit'), { ...r, way: 'edit', video: vid, refs: [img] }), { prompt: 'لقطة', video_urls: [vid], image_urls: [img] });
  assertEquals(higgsfieldInput(hm('bytedance/seedance-2.5/reference-to-video#video'), { ...r, way: 'ref', video: vid, refs: refs.slice(0, 2), shape: '9:16' }),
    { prompt: 'لقطة', video_urls: [vid], image_urls: refs.slice(0, 2), duration: 5, resolution: '720p', aspect_ratio: '9:16', generate_audio: false }, '«مرجع لمقطع جديد»: the video a reference, a clip of its own length');
  const P = 'c2143317-f28d-4c3c-a0b8-39bd547e08a7';
  assertEquals(higgsfieldInput(hm('higgsfield/genjutsu/restyle/v1.0'), { ...r, way: 'edit', video: vid, preset: P }), { prompt: 'لقطة', video_url: vid, resolution: '720p', preset_id: P });
  assertEquals(higgsfieldInput(hm('minimax/h3/image-to-video'), { ...r, prompt: '  ' })!.prompt, 'cinematic product video, gentle natural motion', 'a prompt is never empty');
  // what the model needs and has not got = nothing sent
  assertEquals([higgsfieldInput(null, r), higgsfieldInput(hm(SD), { ...r, image: 'http://x/y.png' }), higgsfieldInput(hm('kling-video/v3/motion-control/pro'), { ...r, way: 'motion' }),
    higgsfieldInput(hm('higgsfield/genjutsu/restyle/v1.0'), { ...r, way: 'edit', video: vid }), higgsfieldInput(hm('higgsfield/genjutsu/restyle/v1.0'), { ...r, way: 'edit', video: vid, preset: 'cel-shaded' }),
    higgsfieldInput(hm('bytedance/seedance-2.5/video-edit'), { ...r, way: 'edit' }), higgsfieldInput(hm('bytedance/seedance-2.5/text-to-video'), r), higgsfieldInput(hm(SD), { ...r, way: 'refimg', refs })],
    [null, null, null, null, null, null, null, null], 'a way the model cannot make = nothing either');
  assertEquals([!!higgsfieldMediaUrl('https://cdn.higgsfield.ai/v/1.mp4'), !!higgsfieldMediaUrl('https://d8j0ntlcm91z4.cloudfront.net/u/v.mp4'), higgsfieldMediaUrl('https://evil.example/v.mp4'),
    !!higgsfieldMediaUrl('https://media.example.net/v.mp4', ['media.example.net']), higgsfieldMediaUrl('http://cdn.higgsfield.ai/v.mp4'), higgsfieldMediaUrl('https://u:p@cdn.higgsfield.ai/v.mp4'), higgsfieldMediaUrl('https://cdn.higgsfield.ai:8443/v.mp4')], [true, true, null, true, null, null, null]);
  assertEquals(videoHosts({ VIDEO_HOSTS: ' Media.Example.net, bad host,x.y ' }), ['media.example.net', 'x.y']);
  // the key: one field pasted as-is (open.higgsfield.ai's, or console's «id:secret»), its «Key » word dropped
  const env = { HIGGSFIELD_API_KEY: 'hf_key_0123456789:secret_abcdef' };
  assert(higgsfieldLinked(env)); assert(higgsfieldLinked({ HIGGSFIELD_API_KEY: '  Key hf_live_0123456789  ' }));
  assertFalse(higgsfieldLinked({ HIGGSFIELD_API_KEY: 'short' })); assertFalse(higgsfieldLinked({ HIGGSFIELD_API_KEY: 'two words here' })); assertFalse(higgsfieldLinked({}));
  const seen: any[] = [];
  const fake = (answers: Record<string, () => Response>) => (async (url: string | URL, init?: RequestInit) => { const u = String(url); seen.push({ url: u, init }); const k = Object.keys(answers).find((x) => u.startsWith(x)); if (!k) throw new Error('unexpected ' + u); return answers[k](); }) as typeof fetch;
  const ok = (b: unknown, status = 200, h: Record<string, string> = {}) => () => new Response(b instanceof Uint8Array ? b as BodyInit : b == null ? null : JSON.stringify(b), { status, headers: { 'content-type': 'application/json', ...h } });
  const input = higgsfieldInput(hm(SD), r)!;
  // its own price, rounded up to the cent (the estimate endpoint — no spend; a string on the page)
  assertEquals(await higgsfieldEstimate(env, SD, input, fake({ ['https://api.higgsfield.ai/estimate/' + SD]: ok({ usd: '0.3125' }) })), 0.32);
  const h0 = new Headers(seen[0].init.headers);
  assertEquals([seen[0].url, seen[0].init.method, h0.get('authorization'), h0.get('content-type'), seen[0].init.redirect, JSON.parse(seen[0].init.body)], ['https://api.higgsfield.ai/estimate/' + SD, 'POST', 'Key hf_key_0123456789:secret_abcdef', 'application/json', 'error', input]);
  seen.length = 0; await higgsfieldEstimate({ HIGGSFIELD_API_KEY: 'Key hf_live_0123456789' }, SD, input, fake({ 'https://api.higgsfield.ai/': ok({ usd: 1 }) }));
  assertEquals(new Headers(seen[0].init.headers).get('authorization'), 'Key hf_live_0123456789', 'the scheme once');
  let noPrice = false; try { await higgsfieldEstimate(env, SD, input, fake({ 'https://api.higgsfield.ai/': ok({ usd: 'x' }) })); } catch (e) { noPrice = e instanceof ProviderError && e.detail === 'price'; }
  assert(noPrice, 'an estimate that is not a number is no price');
  // the submission with its idempotency key → the request id
  const ID = 'd7e6c0f3-6699-4f6c-bb45-2ad7fd9158ff';
  seen.length = 0;
  assertEquals(await higgsfieldSubmit(env, SD, input, 'idem-1', fake({ ['https://api.higgsfield.ai/' + SD]: ok({ status: 'queued', request_id: ID, status_url: 'https://api.higgsfield.ai/requests/' + ID + '/status' }) })), ID);
  const h1 = new Headers(seen[0].init.headers);
  assertEquals([seen[0].url, h1.get('idempotency-key'), h1.get('authorization'), JSON.parse(seen[0].init.body)], ['https://api.higgsfield.ai/' + SD, 'idem-1', 'Key hf_key_0123456789:secret_abcdef', input]);
  let noKey = false; try { await higgsfieldSubmit({}, SD, input, 'k', fake({})); } catch (e) { noKey = e instanceof ProviderError && e.kind === 'not_configured'; }
  assert(noKey, 'no key = not_configured, nothing sent');
  let bad = false; try { await higgsfieldEstimate(env, '../requests/x/cancel', {}, fake({})); } catch (e) { bad = e instanceof ProviderError; }
  assert(bad, 'a path that is not an endpoint id is never sent');
  let noId = false; try { await higgsfieldSubmit(env, SD, input, 'k', fake({ 'https://api.higgsfield.ai/': ok({ status: 'queued', request_id: '../x' }) })); } catch (e) { noId = e instanceof ProviderError && e.detail === 'no request'; }
  assert(noId, 'a request id that is not one is never kept');
  // the refusals by our own word — the API's `detail` never kept; a lost answer = busy (asked again only with the same key)
  const why = async (status: number) => { try { await higgsfieldSubmit(env, SD, input, 'k', fake({ 'https://api.higgsfield.ai/': ok({ detail: 'Account 01012345678 something' }, status) })); return null; } catch (e) { return e instanceof ProviderError ? [e.kind, e.detail] : 'other'; } };
  assertEquals([await why(401), await why(403), await why(404), await why(422), await why(400), await why(423), await why(429), await why(503)],
    [['not_configured', 'auth'], ['ai_error', 'balance'], ['ai_error', 'model'], ['ai_error', 'input'], ['ai_error', 'input'], ['busy', 'blocked'], ['busy', 'queue'], ['busy', null]]);
  let lost: unknown = null; try { await higgsfieldSubmit(env, SD, input, 'k', (async () => { throw new TypeError('connection reset'); }) as typeof fetch); } catch (e) { lost = e instanceof ProviderError ? [e.kind, e.detail] : 'other'; }
  assertEquals(lost, ['busy', 'network']);
  // the status, by its word only — queued said apart (the page's «إلغاء»)
  const S = 'https://api.higgsfield.ai/requests/' + ID + '/status';
  const st = (b: unknown, status = 200) => fake({ [S]: ok(b, status) });
  assertEquals(await higgsfieldStatus(env, ID, [], st({ status: 'queued', request_id: ID })), { done: false, queued: true });
  assertEquals(await higgsfieldStatus(env, ID, [], st({ status: 'in_progress' })), { done: false, queued: false });
  assertEquals(await higgsfieldStatus(env, ID, [], st({ status: 'completed', video: { url: 'https://cdn.higgsfield.ai/v/1.mp4' } })), { done: true, url: 'https://cdn.higgsfield.ai/v/1.mp4' });
  assertEquals(await higgsfieldStatus(env, ID, [], st({ status: 'failed', error: 'Generation failed for 01012345678' })), { done: true, error: 'failed' }, 'its error text is never kept');
  assertEquals(await higgsfieldStatus(env, ID, [], st({ status: 'nsfw' })), { done: true, error: 'nsfw' });
  assertEquals(await higgsfieldStatus(env, ID, [], st({ status: 'canceled' })), { done: true, error: 'canceled' });
  assertEquals(await higgsfieldStatus(env, ID, [], st({ status: 'completed', video: { url: 'https://evil.example/v.mp4?sig=x' } })), { done: true, error: 'host:evil.example' }, 'a foreign host by its name only');
  assertEquals(await higgsfieldStatus(env, ID, ['evil.example'], st({ status: 'completed', video: { url: 'https://evil.example/v.mp4' } })), { done: true, url: 'https://evil.example/v.mp4' }, 'a host the admin added in VIDEO_HOSTS');
  assertEquals(await higgsfieldStatus(env, ID, [], st({ status: 'completed' })), { done: true, error: 'no video' });
  assertEquals(await higgsfieldStatus(env, ID, [], st({ detail: 'Not found' }, 404)), { done: true, error: 'not_found' });
  let badId = false; try { await higgsfieldStatus(env, '../x', [], fake({})); } catch (e) { badId = e instanceof ProviderError; }
  assert(badId, 'a request id that is not one is never asked');
  // a real cancel: 202 canceled · 400 it started · 404 not on the account · 401 the key
  const C = 'https://api.higgsfield.ai/requests/' + ID + '/cancel';
  const cn = async (status: number) => { try { return await higgsfieldCancel(env, ID, fake({ [C]: ok(status === 202 ? null : { detail: 'x' }, status) })); } catch (e) { return e instanceof ProviderError ? e.kind : 'other'; } };
  assertEquals([await cn(202), await cn(400), await cn(404), await cn(401)], ['canceled', 'started', 'not_found', 'not_configured']);
  assertEquals([seen.at(-1).url, seen.at(-1).init.method], [C, 'POST']);
  // the upload: its link asked with the key, the bytes PUT there with every header it gave and no key, its public link once the PUT went
  // through; the type from the bytes (a QuickTime file or a type Higgsfield does not take = nothing sent)
  assertEquals([uploadType(PNG), uploadType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0])), uploadType(new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112, 105, 115, 111, 109])), uploadType(new Uint8Array([0, 0, 0, 20, 102, 116, 121, 112, 113, 116, 32, 32])), uploadType(new Uint8Array([60, 115, 118, 103, 0, 0, 0, 0, 0, 0, 0, 0]))],
    ['image/png', 'image/jpeg', 'video/mp4', null, null]);
  const GEN = 'https://api.higgsfield.ai/files/generate-upload-url'; const PUT = 'https://storage.example-r2.com/up/abc?X-Amz-Signature=s';
  const genOk = { public_url: 'https://cdn.higgsfield.ai/up/abc.png', upload_url: PUT, content_type: 'image/png', upload_headers: { 'Content-Type': 'image/png', 'x-amz-tagging': 'retention=temporary', Authorization: 'never' } };
  seen.length = 0;
  assertEquals(await higgsfieldUpload(env, PNG, fake({ [GEN]: ok(genOk), [PUT]: ok(null, 200) })), 'https://cdn.higgsfield.ai/up/abc.png');
  assertEquals([seen[0].url, JSON.parse(seen[0].init.body), new Headers(seen[0].init.headers).get('authorization')], [GEN, { content_type: 'image/png' }, 'Key hf_key_0123456789:secret_abcdef']);
  const hp = new Headers(seen[1].init.headers);
  assertEquals([seen[1].url, seen[1].init.method, hp.get('authorization'), hp.get('x-amz-tagging'), hp.get('content-type'), seen[1].init.body instanceof Blob, (seen[1].init.body as Blob).size], [PUT, 'PUT', null, 'retention=temporary', 'image/png', true, PNG.length], 'the key never goes to the storage link');
  const upFail = async (gen: unknown, put = 200) => { try { await higgsfieldUpload(env, PNG, fake({ [GEN]: ok(gen), [PUT]: ok(null, put) })); return 'ok'; } catch (e) { return e instanceof ProviderError ? e.detail : 'other'; } };
  assertEquals([await upFail({ ...genOk, upload_url: 'http://plain/x' }), await upFail({ ...genOk, content_type: 'image/webp' }), await upFail(genOk, 403)], ['upload', 'upload', 'upload'], 'a link that is not https, another type, a refused PUT — no public link');
  // the bytes go only to a public https name: an IP literal, an internal name, a port of its own, a public link the same — refused before any PUT
  assertEquals([await upFail({ ...genOk, upload_url: 'https://169.254.169.254/latest' }), await upFail({ ...genOk, upload_url: 'https://storage.internal/x' }), await upFail({ ...genOk, upload_url: 'https://up.example.com:8443/x' }),
    await upFail({ ...genOk, public_url: 'https://10.0.0.5/a.png' }), await upFail({ ...genOk, upload_url: 'https://localhost/x' })], ['upload', 'upload', 'upload', 'upload', 'upload']);
  let noType = false; try { await higgsfieldUpload(env, new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]), fake({})); } catch (e) { noType = e instanceof ProviderError && e.detail === 'input'; }
  assert(noType, 'a file Higgsfield does not take is never sent');
  // Genjutsu Restyle's styles: ids and names only
  assertEquals(await higgsfieldPresets(env, fake({ 'https://api.higgsfield.ai/models/higgsfield/genjutsu/restyle/v1.0/presets': ok({ model: 'x', items: [{ id: P, name: 'Cel-Shaded <CG> Anime', preview_url: 'https://cdn.higgsfield.ai/p.webp' }, { id: 'nope', name: 'bad' }] }) })), [{ id: P, name: 'Cel-Shaded CG Anime' }]);
  // the video with no key, from an allowed host only
  seen.length = 0;
  const media = await higgsfieldDownload('https://cdn.higgsfield.ai/v/1.mp4', [], fake({ 'https://cdn.higgsfield.ai/': ok(new Uint8Array([0, 0, 0, 24, 102, 116]), 200, { 'content-type': 'video/mp4' }) }));
  assertEquals([media.bytes.length, media.mime, new Headers(seen[0].init.headers ?? {}).get('authorization'), seen[0].init.redirect], [6, 'video/mp4', null, 'error']);
  let foreign = false; try { await higgsfieldDownload('https://evil.example/v.mp4', [], fake({})); } catch (e) { foreign = e instanceof ProviderError && e.detail === 'host'; }
  assert(foreign, 'a foreign host is never fetched');
});

Deno.test('Higgsfield in the campaign (video tools F): linked by its key; its own monthly cap in dollars (cents on the run, never the AI budget); the quote = Higgsfield\'s estimate a scene on our signed links; a clip = the frame through Higgsfield\'s upload, priced, reserved, the request kept with its key; a lost answer asked again with the same key by the poll; a real cancel refunds; a source video for the «من فيديو» models; the poll keeps a completed clip and refunds what Higgsfield never charges', async () => {
  const seed = (model: string, o: { voice?: string; cap?: number; media?: any; one?: boolean } = {}) => { const s: any = structuredClone(VID_SEED); const mv = s.mkt_campaigns[0].state.w.media.video; mv.tool = 'higgsfield'; if (o.voice) mv.voice = o.voice; Object.assign(mv, o.media ?? {}); s.mkt_campaigns[0].state.pieces[0].model = model; if (o.one) { s.mkt_campaigns[0].state.pieces[0].scenes.length = 1; s.mkt_campaigns[0].state.pieces[0].sceneCount = 1; } s.settings = [{ section: 'ai', data: o.cap == null ? {} : { video_usd: { higgsfield: o.cap } } }]; return s; };
  type O = { key?: boolean; estimate?: (m: string, i: any) => Promise<number>; submit?: (n: number) => Promise<string>; cancel?: () => Promise<any>; files?: Record<string, Uint8Array> };
  const mount = (sd: any, o: O = {}) => {
    const F = videoBridge(); const x = setup({ vault: { ...LINKED }, bridge: F.bridge, seed: sd, storage: { ...VID_FILES, ...(o.files ?? {}) }, env: o.key === false ? {} : { HIGGSFIELD_API_KEY: 'hf_key_0123456789' } });
    const ests: any[] = []; const subs: any[] = []; const ups: any[] = []; const cancels: string[] = []; const states: Record<string, any> = {};
    (x.deps as any).higgsfield = { estimate: async (model: string, input: any) => { ests.push({ model, input: structuredClone(input) }); return o.estimate ? o.estimate(model, input) : Math.round((input.duration ?? 5) * 0.06 * 100) / 100; },
      submit: async (model: string, input: any, idem: string) => { subs.push({ model, input: structuredClone(input), idem }); if (o.submit) return o.submit(subs.length); return 'd7e6c0f3-6699-4f6c-bb45-2ad7fd9158f' + subs.length; },
      status: async (id: string) => states[id] ?? { done: false, queued: true }, download: async () => ({ bytes: new Uint8Array([0, 0, 0, 24]), mime: 'video/mp4' }),
      upload: async (b: Uint8Array) => { ups.push(b.length); return 'https://cdn.higgsfield.ai/up/' + ups.length; }, cancel: async (id: string) => { cancels.push(id); return o.cancel ? o.cancel() : 'canceled'; },
      presets: async () => [{ id: 'c2143317-f28d-4c3c-a0b8-39bd547e08a7', name: 'Anime' }] };
    return { ...x, F, ests, subs, ups, cancels, states };
  };
  // linked by its key: offered, its month against its own cap in dollars; without the key: not
  const A = mount(seed('bytedance/seedance-2.5/image-to-video', { cap: 25 }));
  const t = await vcall(A.deps, 'video_tools');
  assert(t.body.linked.includes('higgsfield') && t.body.tools.includes('higgsfield'), JSON.stringify(t.body));
  assertEquals(t.body.caps.higgsfield, { cap: 25, used: 0, unit: 'usd' });
  assertFalse((await vcall(mount(seed('x'), { key: false }).deps, 'video_tools')).body.linked.includes('higgsfield'));
  // the quote: Higgsfield's own price for each scene's request on our signed links (nothing uploaded) — the same request asked once
  const q = await vcall(A.deps, 'video_quote');
  assertEquals([q.res.status, q.body.tool, q.body.model, q.body.unit, q.body.amount, q.body.seconds, q.body.cap, q.body.used], [200, 'higgsfield', 'bytedance/seedance-2.5/image-to-video', 'usd', 0.6, [5, 5], 25, 0], JSON.stringify(q.body));
  assertEquals([A.ests.length, A.ups.length], [1, 0], 'one ask for the same request, nothing uploaded for a price');
  assert(/^https:\/\//.test(A.ests[0].input.image_url) && A.ests[0].input.image_url.includes('gen-V1-s1-a.png'), 'a scene\'s frame by a signed link of ours');
  assertEquals([A.ests[0].input.generate_audio, A.ests[0].input.resolution], [false, '720p']);
  // a piece with no frame yet: the price is said at «ولّد»
  const nf = seed('bytedance/seedance-2.5/image-to-video'); nf.mkt_campaigns[0].state.pieces[0].scenes.forEach((x: any) => { delete x.img; });
  const NF = mount(nf); const nq = await vcall(NF.deps, 'video_quote');
  assertEquals([nq.res.status, nq.body.unit, nq.body.amount, NF.ests.length], [200, 'usd', null, 0]);
  // a clip: the frame through Higgsfield's upload, priced as sent, its cents reserved on Higgsfield's own cap (never the AI budget), the
  // request id on the job with its key gone from what the page reads
  const c = await vcall(A.deps, 'video_clip', { scene: 1 });
  assertEquals([c.res.status, c.body.job.kind, c.body.job.status, c.body.job.data.provider, c.body.job.data.model, c.body.job.data.hf_request, c.body.job.data.hf_state, c.body.job.data.usd, c.body.usd],
    [200, 'clip', 'running', 'higgsfield', 'bytedance/seedance-2.5/image-to-video', 'd7e6c0f3-6699-4f6c-bb45-2ad7fd9158f1', 'queued', 0.3, 0.3], JSON.stringify(c.body));
  assertEquals([c.body.job.data.hf_body, c.body.job.data.hf_idem, c.body.job.data.run], [undefined, undefined, undefined], 'the body, its key and the run stay with the server');
  assertEquals([A.ups.length, A.subs[0].input.image_url], [1, 'https://cdn.higgsfield.ai/up/1'], 'the frame through Higgsfield\'s own upload');
  assertEquals(A.subs[0].input, A.ests[1].input, 'the clip is sent as it was priced');
  assert(A.subs[0].input.prompt.includes('القعدة') && A.subs[0].input.prompt.includes('Camera:') && A.subs[0].input.prompt.includes('No text, captions'), A.subs[0].input.prompt);
  assert(/^[0-9a-f-]{36}$/.test(A.subs[0].idem), 'an idempotency key a clip');
  const run = A.db.rows('ai_runs').at(-1);
  assertEquals([run.tool, Number(run.credits), Number(run.cost_usd), run.status], ['higgsfield', 30, 0, 'ok'], 'cents on its own cap, nothing on the AI budget');
  const job0 = A.db.rows('mkt_video_jobs')[0];
  assertEquals([job0.data.run, job0.data.hf_body, job0.data.hf_idem], [run.id, undefined, undefined], 'taken: its body and key dropped');
  assertEquals(A.F.bridge.calls.filter((x: any) => x.name === 'video_generate').length, 0, 'nothing asked of Magnific for the clip');
  // over its own cap: 402 in dollars, nothing uploaded past the price, nothing sent
  const over = mount(seed('bytedance/seedance-2.5/image-to-video', { cap: 0.2 }));
  const o2 = await vcall(over.deps, 'video_clip', { scene: 0 });
  assertEquals([o2.res.status, o2.body.error, o2.body.tool, o2.body.cap, o2.body.need, o2.body.unit, over.subs.length], [402, 'credit_cap', 'higgsfield', 0.2, 0.3, 'usd', 0], JSON.stringify(o2.body));
  // the model's own sound when the campaign wants it on a one-take video — a joined video's clips are asked with none (Safwat 14 Dec:
  // one music track under the whole video); the quality picked; a model id of the MCP era is its API model
  const N = mount(seed('kling-video/v3.0/std/image-to-video', { voice: 'native', one: true }));
  assertEquals((await vcall(N.deps, 'video_clip', { scene: 0 })).res.status, 200);
  assertEquals([N.subs[0].model, N.subs[0].input.sound, N.subs[0].input.duration], ['kling-video/v3.0/std/image-to-video', 'on', 5]);
  assert(/Audio:/.test(N.subs[0].input.prompt), 'the one take asks its sound in its words');
  const N2 = mount(seed('kling-video/v3.0/std/image-to-video', { voice: 'native' }));
  assertEquals((await vcall(N2.deps, 'video_clip', { scene: 0 })).res.status, 200);
  assertEquals(N2.subs[0].input.sound, 'off', 'a joined video\'s clip: no sound'); assert(!/Audio:/.test(N2.subs[0].input.prompt));
  const Q = mount(seed('bytedance/seedance-2.5/image-to-video', { media: { quality: '1080p' } }));
  await vcall(Q.deps, 'video_clip', { scene: 0 }); assertEquals(Q.subs[0].input.resolution, '1080p');
  assertEquals((await vcall(mount(seed('kling3_0')).deps, 'video_quote')).body.model, 'kling-video/v3.0/std/image-to-video');
  assertEquals((await vcall(mount(seed('nope')).deps, 'video_quote')).body.model, 'minimax/h3/image-to-video', 'the default');
  // refusals: no key → 503 naming it, nothing asked; the price refused for the key → 503, for the balance → 502 «quote» with its word;
  // the request refused outright → 502 naming the tool and its word, the job failed and the run's cents back
  const K0 = mount(seed('bytedance/seedance-2.5/image-to-video'), { key: false });
  assertEquals((await vcall(K0.deps, 'video_clip', { scene: 0 })).body, { error: 'not_configured', configured: false, provider: 'higgsfield' });
  assertEquals((await vcall(K0.deps, 'video_quote')).res.status, 503);
  assertEquals(K0.ests.length + K0.subs.length + K0.ups.length, 0);
  const E401 = mount(seed('bytedance/seedance-2.5/image-to-video'), { estimate: () => Promise.reject(new ProviderError('not_configured', 401, 'auth')) });
  assertEquals((await vcall(E401.deps, 'video_clip', { scene: 0 })).body, { error: 'not_configured', configured: false, provider: 'higgsfield' });
  assertEquals([E401.subs.length, E401.db.rows('ai_runs').length], [0, 0], 'nothing reserved before a price');
  const B403 = mount(seed('bytedance/seedance-2.5/image-to-video'), { estimate: () => Promise.reject(new ProviderError('ai_error', 403, 'balance')) });
  assertEquals((await vcall(B403.deps, 'video_quote')).body, { error: 'quote', provider: 'higgsfield', why: 'balance' });
  const S403 = mount(seed('bytedance/seedance-2.5/image-to-video'), { submit: () => Promise.reject(new ProviderError('ai_error', 403, 'balance')) });
  const b = await vcall(S403.deps, 'video_clip', { scene: 0 });
  assertEquals([b.res.status, b.body], [502, { error: 'ai_error', status: 403, provider: 'higgsfield', why: 'balance' }]);
  assertEquals([S403.db.rows('ai_runs').at(-1).status, Number(S403.db.rows('ai_runs').at(-1).credits), S403.db.rows('mkt_video_jobs').map((j: any) => [j.status, j.error])], ['error', 0, [['failed', 'balance']]]);
  // a lost answer (the network): the clip kept open with its key — the poll asks again with the same key and body (never a second clip)
  const L = mount(seed('bytedance/seedance-2.5/image-to-video'), { submit: (n) => (n === 1 ? Promise.reject(new ProviderError('busy', null, 'network')) : Promise.resolve('d7e6c0f3-6699-4f6c-bb45-2ad7fd915aaa')) });
  const lc = await vcall(L.deps, 'video_clip', { scene: 0 });
  assertEquals([lc.res.status, lc.body.unsure, lc.body.job.data.hf_state, lc.body.job.data.hf_request], [200, true, 'sending', undefined], JSON.stringify(lc.body));
  assertEquals([L.db.rows('ai_runs').at(-1).status, Number(L.db.rows('ai_runs').at(-1).credits)], ['ok', 30], 'its cents stay reserved — it may have been taken');
  await vcall(L.deps, 'video_poll');
  assertEquals([L.subs.length, L.subs[1].idem, L.subs[1].input], [2, L.subs[0].idem, L.subs[0].input], 'the same key and body');
  assertEquals([L.db.rows('mkt_video_jobs')[0].data.hf_request, L.db.rows('mkt_video_jobs')[0].data.hf_idem], ['d7e6c0f3-6699-4f6c-bb45-2ad7fd915aaa', undefined]);
  // a real cancel while queued: Higgsfield cancels it, the job fails «canceled» and its cents go back; one that started cannot be
  const X = mount(seed('bytedance/seedance-2.5/image-to-video'));
  await vcall(X.deps, 'video_clip', { scene: 0 }); const xj = X.db.rows('mkt_video_jobs')[0];
  const cx = await vcall(X.deps, 'video_cancel', { job: xj.id });
  assertEquals([cx.res.status, cx.body.job.status, cx.body.job.error, X.cancels, Number(X.db.rows('ai_runs').at(-1).credits)], [200, 'failed', 'canceled', [xj.data.hf_request], 0], JSON.stringify(cx.body));
  assertEquals((await vcall(X.deps, 'video_cancel', { job: xj.id })).res.status, 409, 'a closed clip');
  const Y = mount(seed('bytedance/seedance-2.5/image-to-video'), { cancel: () => Promise.resolve('started') });
  await vcall(Y.deps, 'video_clip', { scene: 0 }); const yj = Y.db.rows('mkt_video_jobs')[0];
  const cy = await vcall(Y.deps, 'video_cancel', { job: yj.id });
  assertEquals([cy.res.status, cy.body.error, Y.db.rows('mkt_video_jobs')[0].status, Number(Y.db.rows('ai_runs').at(-1).credits)], [409, 'started', 'running', 30]);
  assertEquals((await vcall(Y.deps, 'video_cancel', { job: 99999 })).res.status, 404);
  // a «من فيديو» model: each scene's source video (uploaded or a clip of the campaign) through Higgsfield's upload; none = 400 source
  const SRC = CMP + '/src-abcdef123456.mp4'; const MP4 = new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112, 105, 115, 111, 109, 0, 0, 0, 1]);
  const vs = seed('kling-video/v3/motion-control/pro');
  const V0 = mount(vs); const v0 = await vcall(V0.deps, 'video_clip', { scene: 0 });
  assertEquals([v0.res.status, v0.body.field, V0.ups.length], [400, 'source', 0]);
  vs.mkt_campaigns[0].state.pieces[0].scenes[0].src = { path: SRC, name: 'رقصة' };
  const V1 = mount(vs, { files: { ['marketing/' + SRC]: MP4 } }); const v1 = await vcall(V1.deps, 'video_clip', { scene: 0 });
  assertEquals([v1.res.status, V1.ups, V1.subs[0].input.video_url, V1.subs[0].input.image_url, V1.subs[0].input.duration], [200, [PNG.length, MP4.length], 'https://cdn.higgsfield.ai/up/2', 'https://cdn.higgsfield.ai/up/1', undefined], JSON.stringify(v1.body));
  vs.mkt_campaigns[0].state.pieces[0].scenes[0].src = { path: 'other-campaign/src-abcdef123456.mp4' };
  assertEquals((await vcall(mount(vs).deps, 'video_clip', { scene: 0 })).body.field, 'source', 'a file off the campaign\'s folder is never read');
  // Genjutsu Restyle without a style: 400 preset; its styles from Higgsfield
  const rs = seed('higgsfield/genjutsu/restyle/v1.0'); rs.mkt_campaigns[0].state.pieces[0].scenes[0].src = { path: SRC };
  assertEquals((await vcall(mount(rs, { files: { ['marketing/' + SRC]: MP4 } }).deps, 'video_clip', { scene: 0 })).body.field, 'preset');
  assertEquals((await call(A.deps, { action: 'video_presets' }, 'jwt-mkt')).body.presets, [{ id: 'c2143317-f28d-4c3c-a0b8-39bd547e08a7', name: 'Anime' }]);
  // the poll: a completed clip kept here (and onto Magnific for the cut); nsfw refunded; a foreign host failed (it ran — no refund); a
  // queued one stays and says so; a clip of the MCP era (no request, no key) closed
  await vcall(A.deps, 'video_clip', { scene: 0 }); await vcall(A.deps, 'video_clip', { scene: 0 }); await vcall(A.deps, 'video_clip', { scene: 1 });
  const [j1, j2, j3] = A.db.rows('mkt_video_jobs');
  A.states[j1.data.hf_request] = { done: true, url: 'https://cdn.higgsfield.ai/v/1.mp4' };
  A.states[j2.data.hf_request] = { done: true, error: 'nsfw' };
  A.states[j3.data.hf_request] = { done: true, error: 'host:media.example.net' };
  await A.deps.db.from('mkt_video_jobs').insert({ campaign_id: CMP, piece: 'V1', kind: 'clip', scene: 0, status: 'running', created_by: A.db.rows('mkt_video_jobs')[0].created_by, created_at: NOW, updated_at: NOW, data: { provider: 'higgsfield', hf_job: 'hfj-1', model: 'seedance_2_5' } });
  const pl = await vcall(A.deps, 'video_poll');
  assertEquals(pl.res.status, 200, JSON.stringify(pl.body));
  const rows = A.db.rows('mkt_video_jobs');
  assertEquals(rows.map((j: any) => [j.status, j.error ?? null]), [['done', null], ['failed', 'nsfw'], ['failed', 'host:media.example.net'], ['running', null], ['failed', 'mcp']]);
  assert(/\/vid-V1-s2-[0-9a-z]+\.mp4$/.test(rows[0].path), rows[0].path); assertEquals(rows[0].creation_ref, null, 'kept here only — onto Magnific only when it is mixed there (Safwat 7 Dec)');
  const runOf = (j: any) => A.db.rows('ai_runs').find((x: any) => x.id === j.data.run);
  assertEquals([Number(runOf(rows[0]).credits), Number(runOf(rows[1]).credits), Number(runOf(rows[2]).credits)], [30, 0, 30], 'nsfw is never charged — its cents back');
  assertEquals([pl.body.open, rows[3].data.hf_state], [1, 'queued']);
});

// the campaign's video tool (docs/superpowers/plans/2026-11-30-video-tools.md, phase A — Safwat 30 Nov): the tool and model the campaign
// chose (w.media.video.tool) over the settings' provider; the linked tools a campaign can use; the cost before «ولّد»; each credits
// tool on its own monthly cap (decision 12); the Space makes its clips on Magnific itself
Deno.test('video tools (phase A): video_tools lists the linked accounts, their tools and each credits cap\'s month; the campaign\'s tool and model rule; the Space refuses a clip; a paused Higgsfield is refused; video_quote = Magnific\'s estimate · Veo\'s USD · Higgsfield\'s own price (its API since phase F); over a tool\'s cap = 402 and nothing called', async () => {
  const seedWith = (tool: string | null, model: string | null, credits: any = {}, usdCaps: any = undefined) => { const s: any = structuredClone(VID_SEED); if (tool) s.mkt_campaigns[0].state.w.media.video.tool = tool; if (model) s.mkt_campaigns[0].state.pieces[0].model = model; s.settings = [{ section: 'ai', data: { video_credits: credits, ...(usdCaps ? { video_usd: usdCaps } : {}) } }]; return s; };
  // Higgsfield linked by its API key (phase F) — a paused one has no key in the env (app_secret_env's __unset), so o.hf false is both
  const mount = (seed: any, o: { hf?: boolean } = {}) => {
    const F = videoBridge(); const x = setup({ vault: { ...LINKED }, bridge: F.bridge, seed, storage: { ...VID_FILES }, env: { GEMINI_API_KEY: 'g-x', ...(o.hf === false ? {} : { HIGGSFIELD_API_KEY: 'key-id-0123456789:secret-0123456789abcdef' }) } });
    const mcp: any[] = []; // Higgsfield's asks (the name kept from the MCP era)
    (x.deps as any).higgsfield = { estimate: async (model: string, input: any) => { mcp.push({ name: 'estimate', model, input }); return input.duration * 0.05; },
      submit: async (model: string, input: any) => { mcp.push({ name: 'submit', model, input }); return 'd7e6c0f3-6699-4f6c-bb45-2ad7fd9158f' + mcp.filter((c) => c.name === 'submit').length; },
      status: async () => ({ done: false, queued: true }), download: async () => ({ bytes: new Uint8Array(1), mime: 'video/mp4' }),
      upload: async (bytes: Uint8Array) => { mcp.push({ name: 'upload', size: bytes.length }); return 'https://d8j0ntlcm91z4.cloudfront.net/user_x/frame-' + mcp.length + '.png'; },
      cancel: async () => 'canceled', presets: async () => [] };
    const veo: any[] = []; (x.deps as any).veo = { start: async (r: any) => { veo.push(r); return 'models/veo/operations/op' + veo.length; }, poll: async () => ({ done: false }), download: async () => ({ bytes: new Uint8Array(1), mime: 'video/mp4' }) };
    const usd: number[] = []; (x.deps.db as any).rpc = ((orig) => async (name: string, args: any) => { if (name !== 'ai_run_start') return orig(name, args); usd.push(args.p_reserve); const { data } = await x.deps.db.from('ai_runs').insert({ created_at: NOW, ...args.p_row, status: 'pending', credits: 0, cost_usd: args.p_reserve }).select('id').single(); return { data: { result: 'ok', id: data.id }, error: null }; })((x.deps.db as any).rpc);
    return { ...x, F, mcp, veo, usd };
  };
  // the linked accounts and their tools, the credits caps with this month's spend; only who makes campaigns
  const A = mount(seedWith(null, null, { magnific: 3000, higgsfield: 100 }));
  const t = await vcall(A.deps, 'video_tools');
  assertEquals([t.res.status, t.body.linked, t.body.tools, t.body.legacy], [200, ['magnific', 'higgsfield', 'gemini'], ['space', 'magnific', 'higgsfield', 'veo'], 'magnific'], JSON.stringify(t.body));
  assertEquals(t.body.caps, { magnific: { cap: 3000, used: 0 }, runway: { cap: null, used: 0 }, kling: { cap: null, used: 0 }, higgsfield: { cap: null, used: 0, unit: 'usd' } }); // + Runway's (phase D) and Kling's (phase E) — no cap set; Higgsfield's own in dollars since phase F (a credits cap set before is not read)
  assertEquals((await call(A.deps, { action: 'video_tools' }, 'jwt-add')).res.status, 401);
  const P = mount(seedWith(null, null), { hf: false });
  assertEquals((await vcall(P.deps, 'video_tools')).body.linked, ['magnific', 'gemini'], 'a paused Higgsfield is not offered');
  // decision 34: the video platforms paused for a while say until when (names and times only) — an «off» one, a pause gone by and a
  // platform that is not a video one are not; nothing paused = {}
  assertEquals(t.body.paused, {});
  const later = new Date(Date.now() + 3600_000).toISOString(); const gone = new Date(Date.now() - 60_000).toISOString();
  const PS: any = seedWith(null, null); PS.settings = [...(PS.settings || []), { section: 'integrations', data: { paused: { higgsfield: later, kling: gone, fal: later, woo: later }, off: { fal: true } } }];
  assertEquals((await vcall(mount(PS, { hf: false }).deps, 'video_tools')).body.paused, { higgsfield: later });
  // the Magnific API: its own price before «ولّد» (phase ح decision 57 — simulate_cost a scene, a read; the fake's 400 payable a second),
  // over its cap of 3,000 = 402 and nothing called
  const q = await vcall(A.deps, 'video_quote');
  assertEquals([q.res.status, q.body.tool, q.body.model, q.body.unit, q.body.amount, q.body.seconds, q.body.cap, q.body.used], [200, 'magnific', 'bytedance-seedance-pro-2.5', 'credits', 4000, [5, 5], 3000, 0], JSON.stringify(q.body));
  assertEquals(A.F.bridge.calls.filter((c: any) => c.name === 'simulate_cost').length, 2, 'a price a scene');
  assertEquals(A.F.bridge.calls.filter((c: any) => ['creations_upload_image', 'video_generate'].includes(c.name)).length, 0, 'a price uploads and makes nothing');
  assertEquals((await vcall(A.deps, 'video_quote', { scenes: [1] })).body.amount, 2000);
  assertEquals((await vcall(A.deps, 'video_quote', { scenes: [9] })).body.field, 'scenes');
  assertEquals((await vcall(A.deps, 'video_clip', { scene: 0 })).res.status, 200, '2,000 credits within the cap of 3,000');
  const over = await vcall(A.deps, 'video_clip', { scene: 1 });
  assertEquals([over.res.status, over.body], [402, { error: 'credit_cap', tool: 'magnific', cap: 3000, used: 2000, need: 2000 }]);
  assertEquals(A.F.bridge.calls.filter((c: any) => c.name === 'video_generate').length, 1, 'the second clip never asked Magnific');
  assertEquals(A.db.rows('mkt_video_jobs').length, 1);
  // the campaign's own tool and model over the settings (Veo here): its seconds (4) and its USD on the AI budget
  const V = mount(seedWith('veo', 'veo-3.1-generate-preview'));
  const vq = await vcall(V.deps, 'video_quote');
  assertEquals([vq.body.tool, vq.body.model, vq.body.unit, vq.body.amount, vq.body.seconds], ['veo', 'veo-3.1-generate-preview', 'usd', 3.2, [4, 4]]);
  const vc = await vcall(V.deps, 'video_clip', { scene: 0 });
  assertEquals([vc.res.status, vc.body.job.data.provider, vc.body.job.data.model, V.veo[0].model, V.veo[0].seconds], [200, 'veo', 'veo-3.1-generate-preview', 'veo-3.1-generate-preview', 4]);
  assertEquals([V.usd, V.db.rows('ai_runs').at(-1).tool], [[1.6], 'veo'], '4 s × $0.40 reserved, the run marked Veo');
  // Higgsfield (its API since phase F): its own price in USD (one ask a length), a clip priced and reserved in USD; a model id of the
  // MCP era on its API model; a paused Higgsfield refused
  const H = mount(seedWith('higgsfield', 'kling3_0', { higgsfield: 100 }));
  const hq = await vcall(H.deps, 'video_quote');
  assertEquals([hq.body.tool, hq.body.model, hq.body.unit, hq.body.amount, hq.body.seconds, hq.body.cap, hq.body.used], ['higgsfield', 'kling-video/v3.0/std/image-to-video', 'usd', 0.5, [5, 5], null, 0], JSON.stringify(hq.body));
  assertEquals(H.mcp.filter((c) => c.name === 'estimate').length, 1, 'one ask for the one length');
  const hc = await vcall(H.deps, 'video_clip', { scene: 1 });
  assertEquals([hc.res.status, hc.body.job.data.provider, hc.body.job.data.model, hc.body.job.data.usd], [200, 'higgsfield', 'kling-video/v3.0/std/image-to-video', 0.25]);
  assertEquals(H.mcp.find((c) => c.name === 'submit').model, 'kling-video/v3.0/std/image-to-video');
  assertEquals([H.usd, Number(H.db.rows('ai_runs').at(-1).credits), Number(H.db.rows('ai_runs').at(-1).cost_usd)], [[], 25, 0], 'its cents on its own cap — nothing reserved on the AI budget');
  // its own cap in dollars (video_usd — phase F): $0.40 holds one clip of $0.25, the second = 402 in dollars and never asked
  const HC = mount(seedWith('higgsfield', 'kling3_0', {}, { higgsfield: 0.4 }));
  const hcq = await vcall(HC.deps, 'video_quote');
  assertEquals([hcq.body.cap, hcq.body.used], [0.4, 0]);
  assertEquals((await vcall(HC.deps, 'video_clip', { scene: 0 })).res.status, 200);
  const hco = await vcall(HC.deps, 'video_clip', { scene: 1 });
  assertEquals([hco.res.status, hco.body], [402, { error: 'credit_cap', tool: 'higgsfield', cap: 0.4, used: 0.25, need: 0.25, unit: 'usd' }]);
  assertEquals(HC.mcp.filter((c) => c.name === 'submit').length, 1, 'the second clip never sent');
  const HP = mount(seedWith('higgsfield', 'kling3_0'), { hf: false });
  assertEquals((await vcall(HP.deps, 'video_clip', { scene: 0 })).body, { error: 'not_configured', configured: false, provider: 'higgsfield' });
  assertEquals((await vcall(HP.deps, 'video_quote')).res.status, 503);
  assertEquals(HP.mcp.length, 0, 'nothing asked of a paused Higgsfield');
  // the Space: its clips are made on Magnific itself — a clip asked here is refused, its quote is free
  const S = mount(seedWith('space', 'kling-2.5'));
  assertEquals((await vcall(S.deps, 'video_clip', { scene: 0 })).body, { error: 'bad_request', field: 'tool', tool: 'space' });
  assertEquals([(await vcall(S.deps, 'video_quote')).body.unit, (await vcall(S.deps, 'video_quote')).body.amount], ['free', 0]);
  assertEquals(S.F.bridge.calls.filter((c: any) => c.name === 'video_generate').length, 0);
  // an unknown tool name on the campaign = the settings' provider, as an old campaign
  const U0 = mount(seedWith('nope', null));
  assertEquals((await vcall(U0.deps, 'video_quote')).body.tool, 'magnific');  // the voice-over by the tool the member picked (decision 4): ElevenLabs by its key though the settings say Magnific; a bad pick refused
  const E = mount(seedWith('veo', null)); (E.deps as any).env.ELEVENLABS_API_KEY = 'el-x';
  const tts: any[] = []; (E.deps as any).tts = async (r: any) => { tts.push(r); return { bytes: new Uint8Array(10).fill(3), mime: 'audio/mpeg' }; };
  const ev = await vcall(E.deps, 'video_voice', { voice: 'm-eg-1', text: 'الدفا', via: 'eleven' });
  assertEquals([ev.res.status, ev.body.job.data.provider, tts.length, E.F.bridge.calls.filter((c: any) => c.name === 'audio_tts').length], [200, 'elevenlabs', 1, 0]);
  const mv = await vcall(E.deps, 'video_voice', { voice: 'm-eg-1', text: 'الدفا', via: 'magnific' });
  assertEquals([mv.res.status, E.F.bridge.calls.filter((c: any) => c.name === 'audio_tts').length], [200, 1]);
  assertEquals((await vcall(E.deps, 'video_voice', { voice: 'm-eg-1', text: 'x', via: 'sora' })).body.field, 'via');
});

Deno.test('video_poll: the open jobs asked at once; a done one downloaded into bucket marketing (an allowed host, mp4 / mp3 by kind), a failed one marked; then video_assemble: the cut, the voice mix, the music mix one after the other as each finishes; the final', async () => {
  const F = videoBridge(); const { deps, db, storage, fetched } = setup({ vault: { ...LINKED }, bridge: F.bridge, seed: structuredClone(VID_SEED), storage: { ...VID_FILES } });
  await vcall(deps, 'video_clip', { scene: 0 }); await vcall(deps, 'video_clip', { scene: 1 }); await vcall(deps, 'video_voice', { voice: 'f-ar-1', text: 'أهلًا' }); await vcall(deps, 'video_music', { type: 'سينمائي' });
  assertEquals((await vcall(deps, 'video_assemble')).res.status, 409, 'open jobs still running');
  let p = await vcall(deps, 'video_poll');
  assertEquals([p.res.status, p.body.open, p.body.final], [200, 4, null]);
  assertEquals(F.bridge.calls.filter((c: any) => c.name === 'creations_wait').at(-1).args.identifiers, ['clip-1', 'clip-2', 'vo-3', 'mu-4']);
  F.done.add('clip-1'); F.done.add('vo-3'); F.failed.add('mu-4');
  p = await vcall(deps, 'video_poll');
  const J = db.rows('mkt_video_jobs');
  assertEquals(J.map((j: any) => [j.creation_ref, j.status]), [['clip-1', 'done'], ['clip-2', 'running'], ['vo-3', 'done'], ['mu-4', 'failed']]);
  assert(J[0].path.startsWith(CMP + '/vid-V1-s1-') && J[0].path.endsWith('.mp4') && storage['marketing/' + J[0].path], 'the clip stored');
  assert(J[2].path.endsWith('.mp3') && J[0].url === 'https://pikaso.cdnpk.net/v/clip-1.mp4' && J[3].error === 'failed');
  assert(fetched.includes('https://pikaso.cdnpk.net/v/clip-1.mp4'));
  assertEquals(p.body.jobs.map((j: any) => j.url), [undefined, undefined, undefined, undefined], 'the link never reaches the page');
  assertEquals((await vcall(deps, 'video_assemble')).res.status, 409, 'clip-2 still running');
  F.done.add('clip-2'); await vcall(deps, 'video_poll');
  // the assembly: two clips → concatenate first; the chain then voice (music failed → none)
  const a = await vcall(deps, 'video_assemble');
  assertEquals([a.res.status, a.body.job.kind, a.body.job.ref, a.body.job.data.chain, a.body.job.data.step, a.body.job.data.final], [200, 'assemble', 'cut-5', ['concat', 'voice'], 0, false]);
  assertEquals(F.bridge.calls.find((c: any) => c.name === 'video_concatenate').args.creationIdentifiers, ['clip-1', 'clip-2']);
  F.done.add('cut-5'); p = await vcall(deps, 'video_poll');
  const mix = F.bridge.calls.find((c: any) => c.name === 'video_audio_mix').args;
  // video tools decision 8: a campaign that did not pick «صوت الموديل نفسه» = «تعليق مصري» over the clips muted
  assertEquals([mix.creationIdentifier, mix.audioCreationIdentifier, mix.audioVolume, mix.videoVolume], ['cut-5', 'vo-3', 100, 0]);
  assertEquals([p.body.open, p.body.final], [1, null]);
  const last = db.rows('mkt_video_jobs').at(-1); assertEquals([last.kind, last.creation_ref, last.data.role, last.data.final], ['mix', 'mix-6', 'voice', true]);
  F.done.add('mix-6'); p = await vcall(deps, 'video_poll');
  assertEquals([p.body.open, p.body.final.kind, p.body.final.ref, p.body.final.path.startsWith(CMP + '/vid-V1-mix-')], [0, 'mix', 'mix-6', true]);
  // one clip and no audio: the clip is the video at once
  const seed1: any = structuredClone(VID_SEED); seed1.mkt_campaigns[0].state.pieces[0].scenes.pop();
  const G = videoBridge(); const one = setup({ vault: { ...LINKED }, bridge: G.bridge, seed: seed1, storage: { ...VID_FILES } });
  await vcall(one.deps, 'video_clip', { scene: 0 }); G.done.add('clip-1'); await vcall(one.deps, 'video_poll');
  const a1 = await vcall(one.deps, 'video_assemble');
  assertEquals([a1.body.job.kind, a1.body.job.status, a1.body.job.ref, a1.body.job.data.final, !!a1.body.job.path], ['mix', 'done', 'clip-1', true, true]);
  assertEquals((await vcall(one.deps, 'video_poll')).body.final.ref, 'clip-1');
  // «صوت الموديل نفسه» (decision 8) on a model with sound: the done voice-over stays out — the clips' own sound is the video's
  const seedN: any = structuredClone(VID_SEED); seedN.mkt_campaigns[0].state.w.media.video.voice = 'native';
  const N = videoBridge(); const nat = setup({ vault: { ...LINKED }, bridge: N.bridge, seed: seedN, storage: { ...VID_FILES } });
  await vcall(nat.deps, 'video_clip', { scene: 0 }); await vcall(nat.deps, 'video_clip', { scene: 1 }); await vcall(nat.deps, 'video_voice', { voice: 'f-ar-1', text: 'أهلًا' });
  ['clip-1', 'clip-2', 'vo-3'].forEach((x) => N.done.add(x)); await vcall(nat.deps, 'video_poll');
  const an = await vcall(nat.deps, 'video_assemble');
  assertEquals([an.body.job.kind, an.body.job.data.chain, an.body.job.data.final], ['assemble', ['concat'], true]);
});

Deno.test('ref_link (the owner 15 Nov — «السيستم مش قابل اي لينكات»): marketing.create; an image link kept as <campaign>/ref-….<ext>; a page (a Pinterest short link redirecting to the pin) → its og:image; the SSRF rules: https / no IP / no local name / a redirect or a resolved address off them refused; not an image → 422; too big → 413', async () => {
  const JPG = new Uint8Array([255, 216, 255, 224, 0, 16, 74, 70, 73, 70, 0, 1, 1, 1]);
  const PAGE = '<html><head><meta property="og:type" content="pin"><meta content="https://i.pinimg.com/736x/aa/bb.jpg" property="og:image"></head><body>…</body></html>';
  const hits: string[] = []; const inits: any[] = [];
  const web: Record<string, () => Response> = {
    'https://pin.it/4yUtHzQQl': () => new Response(null, { status: 301, headers: { location: 'https://www.pinterest.com/pin/123/' } }),
    'https://www.pinterest.com/pin/123/': () => new Response(PAGE, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } }),
    'https://i.pinimg.com/736x/aa/bb.jpg': () => new Response(JPG as BlobPart, { status: 200, headers: { 'content-type': 'image/jpeg' } }),
    'https://cdn.example.com/a.png': () => new Response(new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13]) as BlobPart, { status: 200, headers: { 'content-type': 'image/png' } }),
    'https://cdn.example.com/to-local': () => new Response(null, { status: 302, headers: { location: 'https://127.0.0.1/admin' } }),
    'https://cdn.example.com/no-image': () => new Response('<html><head><title>x</title></head></html>', { status: 200, headers: { 'content-type': 'text/html' } }),
    'https://cdn.example.com/a.gif': () => new Response(new Uint8Array([71, 73, 70, 56, 57, 97, 1, 0, 1, 0, 0, 0, 0]) as BlobPart, { status: 200, headers: { 'content-type': 'image/gif' } }),
    'https://cdn.example.com/huge.jpg': () => new Response(JPG as BlobPart, { status: 200, headers: { 'content-type': 'image/jpeg', 'content-length': '99999999' } }),
    'https://rebind.example.com/x.jpg': () => new Response(JPG as BlobPart, { status: 200, headers: { 'content-type': 'image/jpeg' } }),
  };
  const { deps, storage } = setup({ seed: MKT_SEED, storage: { ...MKT_FILES } });
  (deps as any).fetch = (async (url: string, init: any = {}) => { hits.push(url); inits.push(init); const f = web[url]; return f ? f() : new Response('nope', { status: 404 }); }) as any;
  (deps as any).resolve = async (host: string) => (host === 'rebind.example.com' ? ['10.0.0.5'] : ['151.101.0.84']);
  const go = (url: string, jwt = 'jwt-mkt', cid = CMP) => call(deps, { action: 'ref_link', campaign_id: cid, url }, jwt);
  assertEquals((await go('https://pin.it/4yUtHzQQl', 'jwt-add')).res.status, 401, 'products.add is not marketing.create');
  // the Pinterest short link: 301 → the pin page → its og:image → kept as a JPEG under the campaign
  const pin = await go('https://pin.it/4yUtHzQQl');
  assertEquals([pin.res.status, pin.body.result, pin.body.name], [200, 'ok', 'لينك — pin.it']);
  assert(/^[0-9a-f-]{36}\/ref-[a-z0-9]+\.jpg$/.test(pin.body.path) && pin.body.path.startsWith(CMP + '/'), pin.body.path);
  assertEquals(storage['marketing/' + pin.body.path], JPG);
  assertEquals(hits, ['https://pin.it/4yUtHzQQl', 'https://www.pinterest.com/pin/123/', 'https://i.pinimg.com/736x/aa/bb.jpg']);
  assert(inits.every((i) => i.redirect === 'manual'), 'redirects followed by hand, each checked');
  // a direct image link (PNG by its bytes)
  const png = await go('https://cdn.example.com/a.png'); assertEquals(png.res.status, 200); assert(png.body.path.endsWith('.png'), png.body.path);
  // the rules
  for (const bad of ['http://cdn.example.com/a.png', 'https://127.0.0.1/a.png', 'https://[::1]/a.png', 'https://localhost/a.png', 'https://printer.local/a.png', 'https://metadata.google.internal/x', 'https://user:pw@cdn.example.com/a.png', 'https://cdn.example.com:8443/a.png', 'نص', 'https://0x7f.1/a.png']) {
    const r = await go(bad); assertEquals([r.res.status, r.body.field], [400, 'url'], bad);
  }
  assertEquals((await go('https://cdn.example.com/to-local')).res.status, 403, 'a redirect to a private address');
  assertEquals((await go('https://rebind.example.com/x.jpg')).body.error, 'blocked', 'a name resolving to a private address');
  assertEquals((await go('https://cdn.example.com/no-image')).res.status, 422, 'a page without a picture');
  assertEquals((await go('https://cdn.example.com/a.gif')).body.error, 'not_image', 'GIF is not taken (PNG / JPEG / WebP only)');
  assertEquals((await go('https://cdn.example.com/huge.jpg')).res.status, 413);
  assertEquals((await go('https://cdn.example.com/missing.jpg')).res.status, 502);
  assertEquals((await go('https://cdn.example.com/a.png', 'jwt-mkt', CMP_OLD)).res.status, 404, 'an archived campaign');
  assertEquals((await go('https://cdn.example.com/a.png', 'jwt-mkt', 'nope')).body.field, 'campaign_id');
});

// ---------------------------------------------------------------- comments decision 52: the campaign's images on Magnific

// The owner 15 Nov on the campaign: «عايز ابعت الصور لmagnific او ابعت الprompt اللي يتعملي بيه صورة … و كمان زرار استلم بيه الصور من magnific»
const cstate52 = () => ({
  // video tools decision 63: every type on the Space («Magnific (الـ Space — من غير كريدت)» — the posts' and the carousels' model, the
  // video's tool), so all of them go
  w: { goal: 'منتج جديد', idea: 'كولكشن الشتا', media: { post: { model: 'space', notes: 'ألوان دافية', use: [{ t: 'file', path: CMP + '/up-logo.png' }], ref: [{ t: 'tpl', tpl: TPL }] }, carousel: { model: 'space', use: [{ t: 'file', path: CMP + '/up-logo.png' }], ref: [] }, video: { tool: 'space', use: [], ref: [] } }, extra: {} },
  pieces: [{ id: 'P1', kind: 'بوست', n: 1, size: '1080x1350', idea: 'المخدة على كنبة', title: 'دفا الشتا', use: [{ t: 'product', id: 4001 }], ref: [] },
    { id: 'C1', kind: 'كاروسيل', n: 1, size: '1080x1080', idea: 'تفاصيل الشغل', slides: [{ n: 1, idea: 'الغرزة' }] },
    { id: 'V1', kind: 'فيديو', n: 1, size: '9:16', idea: 'ريل الكولكشن', scenes: [{ n: 1, d: 5, idea: 'لقطة قريبة' }] },
    { id: 'V2', kind: 'فيديو', n: 2, size: '9:16', idea: 'من غير مشاهد' }],
});
function campaignBridge(F: ReturnType<typeof flowBridge>) {
  const uploads: any[] = [];
  F.bridge.callTool = ((orig) => async (token: string, name: string, args: any) => {
    if (name === 'creations_upload_image') { F.bridge.calls.push({ op: 'tool', accessToken: token, name, args: structuredClone(args) }); if (/gone/.test(args.url)) throw new BridgeError('mcp_error', null, 'unreadable'); uploads.push(args); return { identifier: 'CR' + uploads.length }; }
    if (name === 'creations_request_upload') { F.bridge.calls.push({ op: 'tool', accessToken: token, name, args: structuredClone(args) }); return { url: 'https://uploads.magnific.test/put/1', path: 'tmp/1' }; }
    if (name === 'creations_finalize_upload') { F.bridge.calls.push({ op: 'tool', accessToken: token, name, args: structuredClone(args) }); uploads.push(args); return { creations: [{ identifier: 'CRB' + uploads.length }] }; }
    return orig(token, name, args);
  })(F.bridge.callTool);
  return uploads;
}

Deno.test('bridge_campaign (comments decision 52): marketing.create and a linked account; each image of the campaign (post, carousel cover + slides, a video scene) gets its references as creations (a photo uploaded once, kept for the next send), a generator with the credits path\'s own prompt and the piece\'s ratio, and an output list — in calls of 12 nodes; the record kept in settings «magnific».campaigns; nothing to send → 409', async () => {
  const F = flowBridge(); const ups = campaignBridge(F);
  const seed = { ...MKT_SEED, mkt_campaigns: [{ id: CMP, name: 'كولكشن الشتا', state: cstate52(), archived_at: null }, { id: CMP_OLD, name: 'قديمة', state: cstate52(), archived_at: '2026-11-01T00:00:00Z' }] };
  const { deps, db, fetched } = setup({ seed, storage: { ...MKT_FILES }, vault: { ...LINKED }, bridge: F.bridge });
  assertEquals((await call(deps, { action: 'bridge_campaign', campaign_id: CMP }, 'jwt-add')).res.status, 401, 'products.add is not marketing.create');
  assertEquals((await call(deps, { action: 'bridge_campaign', campaign_id: 'nope' }, 'jwt-mkt')).body.field, 'campaign_id');
  assertEquals((await call(deps, { action: 'bridge_campaign', campaign_id: CMP_OLD }, 'jwt-mkt')).res.status, 404, 'an archived campaign');
  const unlinked = setup({ seed, storage: { ...MKT_FILES }, vault: { magnific_mcp_client: LINKED.magnific_mcp_client }, bridge: flowBridge().bridge });
  assertEquals([(await call(unlinked.deps, { action: 'bridge_campaign', campaign_id: CMP }, 'jwt-mkt')).res.status, (await call(unlinked.deps, { action: 'bridge_campaign', campaign_id: CMP }, 'jwt-mkt')).body.error], [503, 'not_linked']);
  const r = await call(deps, { action: 'bridge_campaign', campaign_id: CMP }, 'jwt-mkt');
  assertEquals(r.res.status, 200);
  assertEquals([r.body.result, r.body.targets, r.body.refs, r.body.uploaded, r.body.left, r.body.page_id], ['ok', 4, 3, 3, 0, 'page-1']);
  // Safwat 24 Nov: the link opens on the campaign's new panel; nothing runs from here (the member presses run on the site)
  assertEquals(r.body.url, 'https://www.magnific.com/app/spaces/' + F.spaces[0].id + '?focusNode=' + F.created[0].nodeId);
  assertEquals([r.body.videos, F.bridge.calls.filter((c: any) => c.name === 'spaces_run').length], [1, 0]);
  // the references: the site's product photo by its own link, the campaign's upload and the template's image by a signed link — each once
  assertEquals(ups.length, 3);
  assert(ups[0].url.endsWith('/c.jpg') && ups[0].folderReference === PROJECT, 'the product photo of the site');
  assert(ups.every((u) => /^https:\/\//.test(u.url) && /^campaign-ref-\d+\.(png|jpg|webp)$/.test(u.fileName)));
  assert(fetched.some((u) => u.endsWith('/c.jpg')));
  assertEquals(F.pages.map((p) => [p.spaceId, p.name]), [[F.spaces[0].id, 'كامبينات التسويق']]);
  // the nodes: the panel, P1 (3 refs + generator + list), the carousel's cover and slide (1 ref each — the same creation), the video
  // scene (no ref): its image generator and list, then its clip — a video generator fed by that image as the first frame — and a video list
  assertEquals(F.created.map((n) => n.nodeType), ['panel', 'creation', 'creation', 'creation', 'image-generator', 'list', 'creation', 'image-generator', 'list', 'creation', 'image-generator', 'list', 'image-generator', 'list', 'video-generator', 'list']);
  const calls = F.bridge.calls.filter((c) => c.op === 'tool' && c.name === 'spaces_create_node');
  assertEquals(calls.map((c) => c.args.nodes.length), [12, 4], 'never more than a call takes');
  const vg = F.created.find((n) => n.nodeType === 'video-generator')!;
  assertEquals([vg.data.model, vg.data.aspectRatio, typeof vg.data.duration, vg.data.withSoundEffects, vg.data.noMusic, F.created.at(-1)!.data.itemType], ['bytedance-seedance-pro-2.5', '9:16', 'number', true, true, 'video']);
  assert(typeof vg.data.prompt === 'string' && vg.data.prompt.length > 0, 'the scene\'s motion prompt from the system');
  assertEquals(calls[1].args.nodes[0].layout.groupId, F.created[0].nodeId, 'the second call names the panel by its id');
  const gens = F.created.filter((n) => n.nodeType === 'image-generator');
  assertEquals(gens.map((g) => [g.name, g.data.aspectRatio, g.data.mode, g.data.numberOfGenerations]), [['بوست 1', '4:5', 'imagen-nano-banana-2', 1], ['كاروسيل 1 · الغلاف', '1:1', 'imagen-nano-banana-2', 1], ['كاروسيل 1 · صورة 1', '1:1', 'imagen-nano-banana-2', 1], ['فيديو 1 · المشهد 1', '9:16', 'imagen-nano-banana-2', 1]]);
  for (const bit of ['«دفا الشتا»', '«المنتج في النص»', 'The first 2 reference images', '«ألوان دافية»', 'The other 1 reference image']) assert(gens[0].data.prompt.includes(bit), bit);
  assert(gens[3].data.prompt.includes('key frame') && gens[3].data.prompt.includes('«لقطة قريبة»'));
  assertEquals(F.created.filter((n) => n.nodeType === 'creation').map((n) => n.data.creationIdentifier), ['CR1', 'CR2', 'CR3', 'CR2', 'CR2']);
  assertEquals(F.connections.length, 3 + 1 + 1 + 1 + 1 + 1 + 1 + 2);
  assertEquals(F.connections.filter((c: any) => c.targetPort === 'first-frame' || c.targetPort === 'videos').map((c: any) => c.targetPort), ['first-frame', 'videos']);
  assertEquals([F.connections[0].sourcePort, F.connections[0].targetPort, F.connections[0].targetElementId, F.connections[3].targetPort], ['output', 'reference', gens[0].nodeId, 'images']);
  const rec = db.rows('settings').find((s: any) => s.section === 'magnific').data.campaigns[CMP];
  assertEquals([rec.space_id, rec.page_id, rec.gens.map((g: any) => g.key), rec.seen, rec.by], [F.spaces[0].id, 'page-1', ['P1', 'C1:-1', 'C1:0', 'V1:0'], [], U.mkt]);
  assertEquals(rec.gens[0].id, gens[0].nodeId);
  assertEquals([typeof rec.gens[3].vout, rec.gens[0].vout], ['string', undefined], 'the video scene keeps its video list');
  assertEquals(Object.keys(rec.sent).sort(), ['f:' + CMP + '/up-logo.png', 'f:templates/t1.png', 'p:4001']);
  assertEquals(db.rows('ai_runs').length, 0, 'sending costs nothing of the images\' credits');
  // again (the texts changed): a new flow on the same page, no photo uploaded twice
  const firstPanel = F.created[0].nodeId;
  const r2 = await call(deps, { action: 'bridge_campaign', campaign_id: CMP }, 'jwt-mkt');
  assertEquals([r2.body.targets, r2.body.uploaded, r2.body.refs, ups.length, F.pages.length, F.spaces.length], [4, 0, 3, 3, 1, 1]);
  // a send again = a new flow beside the earlier one (nothing deleted, nothing run); the link and the record on the new panel
  assertEquals([F.bridge.calls.filter((c: any) => c.name === 'spaces_delete_node').length, F.bridge.calls.filter((c: any) => c.name === 'spaces_run').length], [0, 0]);
  const panels = F.created.filter((n) => n.nodeType === 'panel'); assertEquals(panels.length, 2); assert(panels[1].nodeId !== firstPanel);
  assert(r2.body.url.endsWith('focusNode=' + panels[1].nodeId));
  // a photo the project could not read by its link goes up as bytes (request_upload → PUT → finalize)
  const F2 = flowBridge(); const ups2 = campaignBridge(F2);
  const st = cstate52(); st.pieces = [{ id: 'P1', kind: 'بوست', n: 1, size: '1080x1920', idea: 'x', use: [{ t: 'file', path: CMP + '/gone-1.png' }], ref: [] }] as any; st.w.media.post = { model: 'space', notes: '', use: [], ref: [] } as any;
  const b = setup({ seed: { ...seed, mkt_campaigns: [{ id: CMP, name: 'ك', state: st, archived_at: null }] }, storage: { ...MKT_FILES, [`marketing/${CMP}/gone-1.png`]: PNG }, vault: { ...LINKED }, bridge: F2.bridge });
  const r3 = await call(b.deps, { action: 'bridge_campaign', campaign_id: CMP }, 'jwt-mkt');
  assertEquals([r3.body.result, r3.body.targets, r3.body.uploaded], ['ok', 1, 1]);
  assertEquals(F2.bridge.calls.filter((c: any) => c.op === 'tool' && c.name !== 'video_models_list').map((c: any) => c.name).slice(0, 3), ['creations_upload_image', 'creations_request_upload', 'creations_finalize_upload'], 'the live models list (phase ح) aside');
  assertEquals([ups2[0].fileName, F2.created.find((n) => n.nodeType === 'image-generator')!.data.aspectRatio], ['campaign-ref-1.png', '9:16']);
  // a campaign with no image to make
  const none = setup({ seed: { ...seed, mkt_campaigns: [{ id: CMP, name: 'فاضية', state: { w: {}, pieces: [{ id: 'V2', kind: 'فيديو', n: 1 }] }, archived_at: null }] }, vault: { ...LINKED }, bridge: flowBridge().bridge });
  assertEquals([(await call(none.deps, { action: 'bridge_campaign', campaign_id: CMP }, 'jwt-mkt')).res.status, (await call(none.deps, { action: 'bridge_campaign', campaign_id: CMP }, 'jwt-mkt')).body.error], [409, 'nothing']);
  // bridge_status answers a marketing member too (linked only)
  assertEquals((await call(deps, { action: 'bridge_status' }, 'jwt-mkt')).body, { result: 'ok', linked: true, project: PROJECT });
  // video tools decision 63 (Safwat 6 Dec — «هنظهره ف حالة واحدة بس لو المستخدم اختار ماكنفيج من غير كريديت»): only what is on the
  // Space goes — the campaign's video tool not the Space (Veo) = its scenes stay out, frame and clip (they are made by «ولّد»); the Space
  // = the scene and its clip
  for (const [tool, targets, clips] of [['veo', 3, 0], ['space', 4, 1]] as const) {
    const st2: any = cstate52(); st2.w.media.video = { tool };
    const x = flowBridge(); campaignBridge(x);
    const v = setup({ seed: { ...seed, mkt_campaigns: [{ id: CMP, name: 'ك', state: st2, archived_at: null }] }, storage: { ...MKT_FILES }, vault: { ...LINKED }, bridge: x.bridge });
    const rv = await call(v.deps, { action: 'bridge_campaign', campaign_id: CMP }, 'jwt-mkt');
    assertEquals([rv.res.status, rv.body.targets, rv.body.videos, x.created.filter((n: any) => n.nodeType === 'video-generator').length], [200, targets, clips, clips], tool + ': ' + JSON.stringify(rv.body));
  }
  // a type on «ولّد» (a model of the credits) never goes: the posts on Seedream, the carousel and the video on the Space
  const st4: any = cstate52(); st4.w.media.post.model = 'seedream-5-pro';
  const x4 = flowBridge(); campaignBridge(x4);
  const v4 = setup({ seed: { ...seed, mkt_campaigns: [{ id: CMP, name: 'ك', state: st4, archived_at: null }] }, storage: { ...MKT_FILES }, vault: { ...LINKED }, bridge: x4.bridge });
  const r4 = await call(v4.deps, { action: 'bridge_campaign', campaign_id: CMP }, 'jwt-mkt');
  assertEquals([r4.res.status, r4.body.targets, r4.body.left, v4.db.rows('settings').find((x: any) => x.section === 'magnific').data.campaigns[CMP].gens.map((g: any) => g.key)], [200, 3, 0, ['C1:-1', 'C1:0', 'V1:0']]);
  // nothing on the Space = nothing to send (409) — every type on «ولّد»
  const st5: any = cstate52(); st5.w.media.post.model = 'seedream-5-pro'; st5.w.media.carousel.model = 'seedream-5-pro'; st5.w.media.video = { tool: 'veo' };
  const v5 = setup({ seed: { ...seed, mkt_campaigns: [{ id: CMP, name: 'ك', state: st5, archived_at: null }] }, storage: { ...MKT_FILES }, vault: { ...LINKED }, bridge: flowBridge().bridge });
  assertEquals((await call(v5.deps, { action: 'bridge_campaign', campaign_id: CMP }, 'jwt-mkt')).body.error, 'nothing');
});

Deno.test('bridge_campaign_fetch (comments decision 52): the recorded flow\'s output lists → the newest new result of each generator into the campaign\'s folder, { placed } for the page; a second call finds nothing; a link off the allowed hosts is never fetched; a flow only in another Space / no flow → 409 no_flow; a piece no longer in the campaign is skipped', async () => {
  const F = flowBridge();
  const SPACE = 'a3000000-0000-4000-8000-000000000001';
  const gens = [{ key: 'P1', id: NID(201), out: NID(301) }, { key: 'C1:-1', id: NID(202), out: NID(302) }, { key: 'C1:0', id: NID(203), out: NID(303) }, { key: 'V1:0', id: NID(204), out: NID(304) }, { key: 'P9', id: NID(205), out: NID(305) }];
  F.outputs[NID(301)] = ['A1', 'A2']; F.outputs[NID(302)] = ['OFF']; F.outputs[NID(303)] = []; F.outputs[NID(304)] = ['S1']; F.outputs[NID(305)] = ['Z1'];
  const flow = { space_id: SPACE, url: 'https://www.magnific.com/app/spaces/' + SPACE, page_id: 'page-1', panel: NID(100), gens, sent: {}, seen: [], made_at: NOW, by: U.mkt };
  const seed = { ...MKT_SEED, mkt_campaigns: [{ id: CMP, name: 'كولكشن الشتا', state: cstate52(), archived_at: null }], settings: [{ section: 'magnific', data: { space_id: SPACE, mkt_page: 'page-1', campaigns: { [CMP]: flow } } }] };
  const { deps, db, storage, fetched } = setup({ seed, storage: { ...MKT_FILES }, vault: { ...LINKED }, bridge: F.bridge });
  assertEquals((await call(deps, { action: 'bridge_campaign_fetch', campaign_id: CMP }, 'jwt-add')).res.status, 401);
  // no flow recorded / a record on another Space
  const noflow = setup({ seed: { ...seed, settings: [{ section: 'magnific', data: { space_id: SPACE, campaigns: {} } }] }, vault: { ...LINKED }, bridge: flowBridge().bridge });
  assertEquals((await call(noflow.deps, { action: 'bridge_campaign_fetch', campaign_id: CMP }, 'jwt-mkt')).body, { error: 'no_flow' });
  const other = setup({ seed: { ...seed, settings: [{ section: 'magnific', data: { space_id: 'a3000000-0000-4000-8000-000000000009', campaigns: { [CMP]: flow } } }] }, vault: { ...LINKED }, bridge: flowBridge().bridge });
  assertEquals((await call(other.deps, { action: 'bridge_campaign_fetch', campaign_id: CMP }, 'jwt-mkt')).body, { error: 'no_flow' });
  const r = await call(deps, { action: 'bridge_campaign_fetch', campaign_id: CMP }, 'jwt-mkt');
  assertEquals([r.res.status, r.body.result, r.body.found, r.body.failed, r.body.offhost, r.body.placed.map((p: any) => [p.piece, p.slide])], [200, 'ok', 3, 0, 1, [['P1', null], ['V1', 0]]]);
  assertEquals(F.bridge.calls.filter((c) => c.op === 'tool').map((c) => [c.name, c.name === 'spaces_get_nodes' ? c.args.nodeIds.length : c.args.identifiers]), [['spaces_get_nodes', 4], ['creations_get', ['A2', 'OFF', 'S1']]], 'P9 is no piece of the campaign any more; the newest result of a generator');
  assert(/\/gen-P1-mg[0-9a-z]+\.png$/.test(r.body.placed[0].path) && /\/gen-V1-s1-mg[0-9a-z]+\.png$/.test(r.body.placed[1].path), JSON.stringify(r.body.placed));
  assert(r.body.placed.every((p: any) => p.path.startsWith(CMP + '/') && storage['marketing/' + p.path]), 'kept under the campaign');
  assertFalse(fetched.some((u) => u.includes('elsewhere.test')), 'a link off the allowed hosts is never fetched');
  const run = db.rows('ai_runs').at(-1); assertEquals([run.action, run.source, run.credits, run.status, run.created_by, run.output.paths.length, run.output.campaign_id], ['image', 'import', 0, 'ok', U.mkt, 2, CMP]);
  // the saved campaign carries them too (a member who left before the answer finds them): the post, and the video's key frame with its cut stale
  const savedPieces = db.rows('mkt_campaigns').find((c: any) => c.id === CMP).state.pieces;
  assertEquals([savedPieces[0].img, savedPieces[0].approved, savedPieces[2].scenes[0].img, savedPieces[2].assembled, savedPieces[1].img ?? null], [r.body.placed[0].path, false, r.body.placed[1].path, false, null]);
  assertEquals(db.rows('settings').find((s: any) => s.section === 'magnific').data.campaigns[CMP].seen.sort(), ['A1', 'A2', 'S1'], 'the older result of the same generator is passed over with it; the off-host one stays for a retry');
  // again: only the off-host one is still new (and still refused); then the site makes the cover again on its own host → placed
  const r2 = await call(deps, { action: 'bridge_campaign_fetch', campaign_id: CMP }, 'jwt-mkt');
  assertEquals([r2.body.found, r2.body.placed.length, r2.body.offhost, db.rows('ai_runs').length], [1, 0, 1, 1]);
  F.outputs[NID(302)].push('B2'); F.outputs[NID(303)].push('B3');
  const r3 = await call(deps, { action: 'bridge_campaign_fetch', campaign_id: CMP }, 'jwt-mkt');
  assertEquals(r3.body.placed.map((p: any) => [p.piece, p.slide, /gen-C1-(cv|s1)-mg/.test(p.path)]), [['C1', -1, true], ['C1', 0, true]]);
  // a download that fails is counted and stays new
  const down = setup({ seed, storage: { ...MKT_FILES }, vault: { ...LINKED }, bridge: F.bridge, photo: null });
  const r4 = await call(down.deps, { action: 'bridge_campaign_fetch', campaign_id: CMP }, 'jwt-mkt');
  assertEquals([r4.res.status, r4.body.placed.length, r4.body.failed > 0, down.db.rows('ai_runs').length], [200, 0, true, 0]);
  // Safwat 24 Nov («هات … سواء كانت فيديو»): the video scene's clip list — the newest new clip = a clip job of that scene with its
  // creation (the piece's poll downloads it); taken once
  const VF = flowBridge(); const vgens = [{ key: 'V1:0', id: NID(204), out: NID(304), vgen: NID(404), vout: NID(504) }];
  VF.outputs[NID(304)] = []; VF.outputs[NID(504)] = ['CLIP1', 'CLIP2'];
  const vseed = { ...seed, settings: [{ section: 'magnific', data: { space_id: SPACE, mkt_page: 'page-1', campaigns: { [CMP]: { ...flow, gens: vgens } } } }] };
  const v = setup({ seed: vseed, storage: { ...MKT_FILES }, vault: { ...LINKED }, bridge: VF.bridge });
  const rv = await call(v.deps, { action: 'bridge_campaign_fetch', campaign_id: CMP }, 'jwt-mkt');
  assertEquals([rv.res.status, rv.body.found, rv.body.placed.length, rv.body.clips], [200, 1, 0, [{ piece: 'V1', scene: 0 }]]);
  assertEquals(v.db.rows('mkt_video_jobs').map((j: any) => [j.campaign_id, j.piece, j.kind, j.scene, j.creation_ref, j.status, j.created_by]), [[CMP, 'V1', 'clip', 0, 'CLIP2', 'running', U.mkt]]);
  assertEquals((await call(v.deps, { action: 'bridge_campaign_fetch', campaign_id: CMP }, 'jwt-mkt')).body.clips, [], 'taken once');
  // video tools decision 63: a type moved off the Space (the posts back on «ولّد») — its Space results are not put on it
  const F6 = flowBridge(); F6.outputs[NID(301)] = ['A1', 'A2']; F6.outputs[NID(302)] = []; F6.outputs[NID(303)] = []; F6.outputs[NID(304)] = ['S1']; F6.outputs[NID(305)] = [];
  const st6: any = cstate52(); st6.w.media.post.model = 'seedream-5-pro';
  const v6 = setup({ seed: { ...seed, mkt_campaigns: [{ id: CMP, name: 'ك', state: st6, archived_at: null }] }, storage: { ...MKT_FILES }, vault: { ...LINKED }, bridge: F6.bridge });
  const r6 = await call(v6.deps, { action: 'bridge_campaign_fetch', campaign_id: CMP }, 'jwt-mkt');
  assertEquals(r6.body.placed.map((p: any) => [p.piece, p.slide]), [['V1', 0]], 'the post keeps its own image');
});

Deno.test('bridge_flow with many sized products: more than 20 nodes go up in calls of 12 and are all wired (a call takes 20 at most)', async () => {
  const F = flowBridge();
  const items = Array.from({ length: 6 }, (_, i) => item({ nameEn: 'P' + i, main: SB + '/row' + (i + 1) + '-main.webp', refs: [] }));
  const seed = { ...SEED, studio_batches: [batch({ created_by: U.add, state: { items } })],
    image_shares: items.map((_, i) => ({ id: i + 1, created_by: U.add, batch_id: SB, item_index: i, name: 'P' + i + '.webp', path: SB + '/row' + (i + 1) + '-main.webp', url: 'https://s/' + i, expires_at: NOW, status: 'sent', creation_ref: 'UP' + (i + 1), sent_at: NOW })) };
  const { deps, db } = setup({ vault: { ...LINKED }, bridge: F.bridge, seed });
  const r = await call(deps, { action: 'bridge_flow', batch_id: SB, category: 'كرسي' });
  assertEquals([r.res.status, r.body.photos, r.body.sizes], [200, 6, 6]);
  assertEquals(F.created.length, 8 + 6 * 3);
  assertEquals(F.bridge.calls.filter((c) => c.op === 'tool' && c.name === 'spaces_create_node').map((c) => c.args.nodes.length), [12, 12, 2]);
  assertEquals(F.bridge.calls.filter((c) => c.op === 'tool' && c.name === 'spaces_add_connection').map((c) => c.args.connections.length), [12, 6]);
  assert(F.connections.every((c) => /^00000000-/.test(c.sourceElementId) && /^00000000-/.test(c.targetElementId)), 'every wire names real nodes');
  const later = F.bridge.calls.filter((c) => c.op === 'tool' && c.name === 'spaces_create_node')[1].args.nodes;
  assert(later.every((n: any) => n.layout.groupId === F.created[0].nodeId), 'a later call names the panel by its id');
  assertEquals(db.rows('studio_batches')[0].state.flow.gens.length, 3 + 6);
});

Deno.test('ش39 trend_thumbs: marketing.create; the newest trends without a picture get one — Instagram\'s kept CDN link, TikTok\'s oEmbed thumbnail (and its author), else the page\'s og:image — kept under marketing/trends/<month>/<id>; a miss counts a try and keeps the tile', async () => {
  const JPG = new Uint8Array([255, 216, 255, 224, 0, 16, 74, 70, 73, 70, 0, 1, 1, 1]);
  const B = '00000000-0000-4000-8000-0000000000b1';
  const rows = [
    { id: 11, batch: B, title: 'ريل', source: 'Instagram', url: 'https://www.instagram.com/reel/AbC12345/', kind: 'video', platform: 'instagram', external_id: 'AbC12345', thumb_src: 'https://scontent.cdninstagram.com/v/a.jpg', found_at: '2026-11-17T08:00:00Z' },
    { id: 12, batch: B, title: 'تيك توك', source: 'TikTok', url: 'https://www.tiktok.com/@shop/video/7400000000000000001', kind: 'video', platform: 'tiktok', external_id: '7400000000000000001', found_at: '2026-11-17T08:00:00Z' },
    { id: 13, batch: B, title: 'مقال', source: 'Later', url: 'https://later.com/blog/a/', kind: 'image', platform: 'web', found_at: '2026-11-17T08:00:00Z' },
    { id: 14, batch: B, title: 'من غير صورة', source: 'X', url: 'https://nopic.example.com/p', kind: 'image', platform: 'web', found_at: '2026-11-17T08:00:00Z' },
    { id: 16, batch: B, title: 'تيك توك 2', source: 'TikTok', url: 'https://www.tiktok.com/@shop/video/7400000000000000002', kind: 'video', platform: 'tiktok', external_id: '7400000000000000002', found_at: '2026-11-17T08:00:00Z' },
    { id: 15, batch: B, title: 'خلص', source: 'X', url: 'https://later.com/blog/b/', kind: 'image', platform: 'web', thumb: 'trends/2026-11/15.jpg', found_at: '2026-11-17T08:00:00Z' },
  ];
  const web: Record<string, () => Response> = {
    'https://scontent.cdninstagram.com/v/a.jpg': () => new Response(JPG as BlobPart, { status: 200, headers: { 'content-type': 'image/jpeg' } }),
    ['https://www.tiktok.com/oembed?url=' + encodeURIComponent('https://www.tiktok.com/@shop/video/7400000000000000001')]: () => new Response(JSON.stringify({ thumbnail_url: 'https://p16-sign.tiktokcdn.com/t.jpg', author_name: 'Shop <b>' }), { status: 200, headers: { 'content-type': 'application/json' } }),
    'https://p16-sign.tiktokcdn.com/t.jpg': () => new Response(JPG as BlobPart, { status: 200, headers: { 'content-type': 'image/jpeg' } }),
    // the owner 17 Nov: TikTok's oEmbed without a thumbnail_url — the cover of that id from the video's page (not another video's)
    ['https://www.tiktok.com/oembed?url=' + encodeURIComponent('https://www.tiktok.com/@shop/video/7400000000000000002')]: () => new Response(JSON.stringify({ type: 'video', author_name: 'Shop2' }), { status: 200, headers: { 'content-type': 'application/json' } }),
    'https://www.tiktok.com/@shop/video/7400000000000000002': () => new Response('<html><head><title>TikTok</title></head><body><script>{"x":{"id":"7499","cover":"https:\\u002F\\u002Fp16.tiktokcdn-eu.com\\u002Fother.jpg"},"y":{"id":"7400000000000000002","video":{"cover":"https:\\u002F\\u002Fp16.tiktokcdn-eu.com\\u002Fc2.image?x-expires=1"}}}</script></body></html>', { status: 200, headers: { 'content-type': 'text/html' } }),
    'https://p16.tiktokcdn-eu.com/c2.image?x-expires=1': () => new Response(JPG as BlobPart, { status: 200, headers: { 'content-type': 'image/jpeg' } }),
    'https://later.com/blog/a/': () => new Response('<html><head><meta property="og:image" content="https://later.com/img/a.jpg"></head></html>', { status: 200, headers: { 'content-type': 'text/html' } }),
    'https://later.com/img/a.jpg': () => new Response(JPG as BlobPart, { status: 200, headers: { 'content-type': 'image/jpeg' } }),
    'https://nopic.example.com/p': () => new Response('<html><head></head></html>', { status: 200, headers: { 'content-type': 'text/html' } }),
  };
  const { deps, db, storage } = setup({ seed: { ...SEED, mkt_trends: rows }, storage: { ...FILES } });
  (deps as any).fetch = (async (url: string) => { const f = web[url]; return f ? f() : new Response('nope', { status: 404 }); }) as any;
  (deps as any).resolve = async () => ['151.101.0.84'];
  assertEquals((await call(deps, { action: 'trend_thumbs' }, 'jwt-add')).res.status, 401, 'products.add is not marketing.create');
  const r = await call(deps, { action: 'trend_thumbs' }, 'jwt-mkt');
  assertEquals([r.res.status, r.body.done, r.body.tried], [200, 4, 5]);
  const row = (id: number) => db.rows('mkt_trends').find((x: any) => x.id === id);
  assertEquals([row(11).thumb, row(11).thumb_src, row(11).thumb_tries], ['trends/2026-11/11.jpg', null, 1]);
  assertEquals([row(12).thumb, row(12).author], ['trends/2026-11/12.jpg', 'Shop b']);
  assertEquals(row(13).thumb, 'trends/2026-11/13.jpg');
  assertEquals([row(16).thumb, row(16).author], ['trends/2026-11/16.jpg', 'Shop2']);
  assertEquals([row(14).thumb ?? null, row(14).thumb_tries], [null, 1]);
  assertEquals(storage['marketing/trends/2026-11/11.jpg'], JPG);
  // a second call tries the miss once more, then never again
  await call(deps, { action: 'trend_thumbs' }, 'jwt-mkt');
  assertEquals(row(14).thumb_tries, 2);
  assertEquals((await call(deps, { action: 'trend_thumbs' }, 'jwt-mkt')).body.tried, 0);
});


// ---- video tools phase B (2026-11-30-video-tools.md — fal.ai, read 1 Dec on fal.ai/docs and each model's page)
Deno.test('fal.ai (providers/fal.ts): each family its own input at 720p; the key as «Key …» to queue.fal.run only — a status or result URL elsewhere refused; a failed request = its error type; the video from fal\'s CDN only, with no key', async () => {
  const img = 'https://x.supabase.co/storage/v1/object/sign/marketing/c/gen-V1-s1-a.png?token=t';
  const r = { prompt: 'لقطة', image: img, seconds: 5, audio: false };
  assertEquals(falInput('fal-ai/kling-video/v3/pro/image-to-video', r), { prompt: 'لقطة', start_image_url: img, duration: '5', generate_audio: false });
  assertEquals(falInput('fal-ai/kling-video/v3/standard/image-to-video', { ...r, seconds: 30, audio: true }), { prompt: 'لقطة', start_image_url: img, duration: '15', generate_audio: true });
  assertEquals(falInput('fal-ai/kling-video/v2.5-turbo/pro/image-to-video', { ...r, seconds: 9 }), { prompt: 'لقطة', image_url: img, duration: '10' });
  assertEquals(falInput('bytedance/seedance-2.0/fast/image-to-video', { ...r, seconds: 2 }), { prompt: 'لقطة', image_url: img, duration: '4', resolution: '720p', aspect_ratio: 'auto', generate_audio: false });
  assertEquals(falInput('fal-ai/veo3.1/lite/image-to-video', { ...r, seconds: 7, audio: true }), { prompt: 'لقطة', image_url: img, duration: '6s', resolution: '720p', aspect_ratio: 'auto', generate_audio: true });
  assertEquals(falInput('xai/grok-imagine-video/image-to-video', { ...r, seconds: 12 }), { prompt: 'لقطة', image_url: img, duration: 12, resolution: '720p', aspect_ratio: 'auto' });
  assertEquals([falInput('fal-ai/unknown/model', r), falInput('fal-ai/kling-video/v3/pro/image-to-video', { ...r, image: 'http://x/y.png' }), falInput('../etc', r)], [null, null, null]);
  assertEquals([queueUrl('https://queue.fal.run/fal-ai/kling-video/requests/abc/status'), queueUrl('https://evil.example/fal-ai/x'), queueUrl('http://queue.fal.run/x'), queueUrl('https://u:p@queue.fal.run/x')],
    ['https://queue.fal.run/fal-ai/kling-video/requests/abc/status', null, null, null]);
  assertEquals([!!falMediaUrl('https://v3.fal.media/files/a/b.mp4'), !!falMediaUrl('https://storage.googleapis.com/falserverless/x.mp4'), falMediaUrl('https://storage.googleapis.com/other/x.mp4'), falMediaUrl('https://fal.media.evil.com/x.mp4')], [true, true, null, null]);
  const env = { FAL_KEY: 'key-id:key-secret-0123456789' };
  const seen: any[] = [];
  const fake = (answers: Record<string, () => Response>) => (async (url: string | URL, init?: RequestInit) => { const u = String(url); seen.push({ url: u, init }); const k = Object.keys(answers).find((x) => u.startsWith(x)); if (!k) throw new Error('unexpected ' + u); return answers[k](); }) as typeof fetch;
  const ok = (b: unknown, status = 200, h: Record<string, string> = {}) => () => new Response(typeof b === 'string' || b instanceof Uint8Array ? b as BodyInit : JSON.stringify(b), { status, headers: { 'content-type': 'application/json', ...h } });
  const q = await falSubmit(env, 'fal-ai/kling-video/v3/pro/image-to-video', { prompt: 'x' }, fake({ 'https://queue.fal.run/fal-ai/kling-video/v3/pro/image-to-video': ok({ request_id: 'req-12345678', status_url: 'https://queue.fal.run/fal-ai/kling-video/requests/req-12345678/status', response_url: 'https://queue.fal.run/fal-ai/kling-video/requests/req-12345678' }) }));
  assertEquals(q, { request: 'req-12345678', status: 'https://queue.fal.run/fal-ai/kling-video/requests/req-12345678/status', result: 'https://queue.fal.run/fal-ai/kling-video/requests/req-12345678' });
  const h0 = new Headers(seen[0].init.headers);
  assertEquals([seen[0].init.method, h0.get('authorization'), JSON.parse(h0.get('x-fal-object-lifecycle-preference')!).expiration_duration_seconds, seen[0].init.redirect], ['POST', 'Key key-id:key-secret-0123456789', 604800, 'error']);
  // fal answering with URLs off its queue host: refused (the key would follow them)
  let refused = false;
  try { await falSubmit(env, 'fal-ai/veo3.1/image-to-video', {}, fake({ 'https://queue.fal.run/': ok({ request_id: 'req-12345678', status_url: 'https://evil.example/s', response_url: 'https://queue.fal.run/r' }) })); } catch (e) { refused = e instanceof ProviderError; }
  assert(refused, 'a status URL off queue.fal.run is refused');
  let noKey = false; try { await falSubmit({}, 'fal-ai/veo3.1/image-to-video', {}); } catch (e) { noKey = e instanceof ProviderError && e.kind === 'not_configured'; }
  assert(noKey, 'no key = not_configured, nothing sent');
  let wrong = false; try { await falSubmit(env, 'fal-ai/veo3.1/image-to-video', {}, fake({ 'https://queue.fal.run/': ok({ detail: 'bad key' }, 401) })); } catch (e) { wrong = e instanceof ProviderError && e.kind === 'not_configured'; }
  assert(wrong, 'a refused key = not_configured');
  // the status: queued / running = not done; completed = done; a failed request = its error type only
  const S = 'https://queue.fal.run/fal-ai/kling-video/requests/req-12345678/status';
  assertEquals(await falStatus(env, S, fake({ [S]: ok({ status: 'IN_PROGRESS' }) })), { done: false });
  assertEquals(await falStatus(env, S, fake({ [S]: ok({ status: 'COMPLETED' }) })), { done: true });
  assertEquals(await falStatus(env, S, fake({ [S]: ok({ status: 'COMPLETED', error: 'the prompt was blocked: 01012345678', error_type: 'content_policy_violation' }) })), { done: true, error: 'content_policy_violation' });
  let offHost = false; try { await falStatus(env, 'https://evil.example/s', fake({})); } catch (e) { offHost = e instanceof ProviderError; }
  assert(offHost, 'a status URL off the queue host is never asked');
  // the result: the video link on fal's CDN; a model's own refusal; a link elsewhere = no video
  const R = 'https://queue.fal.run/fal-ai/kling-video/requests/req-12345678';
  assertEquals(await falResult(env, R, fake({ [R]: ok({ video: { url: 'https://v3.fal.media/files/a/clip.mp4' } }) })), { url: 'https://v3.fal.media/files/a/clip.mp4' });
  assertEquals(await falResult(env, R, fake({ [R]: ok({ detail: [{ loc: ['body', 'duration'], msg: 'x', type: 'value_error' }] }, 422) })), { error: 'refused' });
  assertEquals(await falResult(env, R, fake({ [R]: ok({ video: { url: 'https://evil.example/clip.mp4' } }) })), { error: 'no video' });
  // the download: fal's CDN only, no key sent, within the size
  seen.length = 0;
  const media = await falDownload('https://v3.fal.media/files/a/clip.mp4', fake({ 'https://v3.fal.media/': ok(new Uint8Array([0, 0, 0, 24, 102, 116]), 200, { 'content-type': 'video/mp4' }) }));
  assertEquals([media.bytes.length, media.mime, new Headers(seen[0].init.headers ?? {}).get('authorization')], [6, 'video/mp4', null]);
  let badHost = false; try { await falDownload('https://evil.example/clip.mp4', fake({})); } catch (e) { badHost = e instanceof ProviderError; }
  assert(badHost, 'a video off fal\'s hosts is never fetched');
});

Deno.test('fal.ai in the campaign (video tools B): linked by its key and not paused; its quote in USD at the silent rate unless the campaign wants the model\'s own sound; a clip = the key frame by a signed link, the model\'s input, its USD reserved on the AI budget; the poll keeps a finished clip and fails a refused one', async () => {
  const seed = (model: string, voice?: string, one?: boolean) => { const s: any = structuredClone(VID_SEED); s.mkt_campaigns[0].state.w.media.video.tool = 'fal'; if (voice) s.mkt_campaigns[0].state.w.media.video.voice = voice; s.mkt_campaigns[0].state.pieces[0].model = model; if (one) s.mkt_campaigns[0].state.pieces[0].scenes.length = 1; s.settings = [{ section: 'ai', data: {} }]; return s; };
  const mount = (sd: any, o: { key?: boolean; paused?: boolean } = {}) => {
    const F = videoBridge(); const x = setup({ vault: { ...LINKED }, bridge: F.bridge, seed: sd, storage: { ...VID_FILES }, env: o.key === false ? {} : { FAL_KEY: 'key-id:key-secret-0123456789' } });
    (x.deps.db as any).rpc = ((orig) => async (name: string, args: any) => (name === 'integration_paused' ? { data: o.paused === true && args.p_key === 'fal', error: null } : orig(name, args)))((x.deps.db as any).rpc.bind(x.deps.db));
    const subs: any[] = []; const states: Record<string, any> = {}; const results: Record<string, any> = {};
    (x.deps as any).fal = { submit: async (model: string, input: any) => { subs.push({ model, input }); const n = subs.length; return { request: 'req-0000000' + n, status: 'https://queue.fal.run/x/requests/req-0000000' + n + '/status', result: 'https://queue.fal.run/x/requests/req-0000000' + n }; },
      status: async (u: string) => states[u] ?? { done: false }, result: async (u: string) => results[u] ?? { error: 'no video' }, download: async () => ({ bytes: new Uint8Array([0, 0, 0, 24]), mime: 'video/mp4' }) };
    const usd: number[] = []; (x.deps.db as any).rpc = ((orig) => async (name: string, args: any) => { if (name !== 'ai_run_start') return orig(name, args); usd.push(args.p_reserve); const { data } = await x.deps.db.from('ai_runs').insert({ created_at: NOW, ...args.p_row, status: 'pending', credits: 0, cost_usd: args.p_reserve }).select('id').single(); return { data: { result: 'ok', id: data.id }, error: null }; })((x.deps.db as any).rpc.bind(x.deps.db));
    return { ...x, F, subs, states, results, usd };
  };
  // linked by its key: offered with its tool; without it or paused: not
  const A = mount(seed('fal-ai/kling-video/v3/pro/image-to-video'));
  const t = await vcall(A.deps, 'video_tools');
  assert(t.body.linked.includes('fal') && t.body.tools.includes('fal'), JSON.stringify(t.body));
  assertFalse((await vcall(mount(seed('x'), { key: false }).deps, 'video_tools')).body.linked.includes('fal'));
  // the quote: 2 clips × 5 s × $0.112 (silent — «تعليق مصري»), $0.168 with the model's own sound
  const q = await vcall(A.deps, 'video_quote');
  assertEquals([q.body.tool, q.body.model, q.body.unit, q.body.amount, q.body.seconds], ['fal', 'fal-ai/kling-video/v3/pro/image-to-video', 'usd', 1.12, [5, 5]]);
  // Safwat 14 Dec: a joined video's clips are priced (and asked) silent whatever the sound — the model's own sound on a one take only
  assertEquals((await vcall(mount(seed('fal-ai/kling-video/v3/pro/image-to-video', 'native')).deps, 'video_quote')).body.amount, 1.12);
  assertEquals((await vcall(mount(seed('fal-ai/kling-video/v3/pro/image-to-video', 'native', true)).deps, 'video_quote')).body.amount, 0.84, 'one 5 s take with its sound ($0.168 a second)');
  // Safwat 7 Dec: the model's own sound unless a voice-over is uploaded — no choice saved and the old «eleven» are the model's sound
  // (on a one take: a joined video's clips are silent whatever the choice — Safwat 14 Dec)
  const noVoice = seed('fal-ai/kling-video/v3/pro/image-to-video', undefined, true); delete noVoice.mkt_campaigns[0].state.w.media.video.voice;
  assertEquals((await vcall(mount(noVoice).deps, 'video_quote')).body.amount, 0.84);
  assertEquals((await vcall(mount(seed('fal-ai/kling-video/v3/pro/image-to-video', 'eleven', true)).deps, 'video_quote')).body.amount, 0.84);
  assertEquals((await vcall(mount(seed('fal-ai/kling-video/v3/pro/image-to-video', 'upload', true)).deps, 'video_quote')).body.amount, 0.56, 'a voice-over uploaded: silent even on a one take');
  // a clip: the key frame by a signed link, the family's input, $0.56 reserved on the AI budget, the run marked fal.ai
  const c = await vcall(A.deps, 'video_clip', { scene: 1 });
  assertEquals([c.res.status, c.body.job.kind, c.body.job.status, c.body.job.data.provider, c.body.job.data.model, c.body.job.data.audio, c.body.job.data.duration], [200, 'clip', 'running', 'fal', 'fal-ai/kling-video/v3/pro/image-to-video', false, 5], JSON.stringify(c.body));
  assertEquals([A.subs[0].model, A.subs[0].input.duration, A.subs[0].input.generate_audio], ['fal-ai/kling-video/v3/pro/image-to-video', '5', false]);
  assert(/^https:\/\//.test(A.subs[0].input.start_image_url) && A.subs[0].input.start_image_url.includes('gen-V1-s2-a.png'), 'the scene\'s own key frame, by a signed link');
  assert(A.subs[0].input.prompt.includes('القعدة') && A.subs[0].input.prompt.includes('Camera:') && A.subs[0].input.prompt.includes('No text, captions'), A.subs[0].input.prompt);
  assertEquals([A.usd, A.db.rows('ai_runs').at(-1).tool], [[0.56], 'fal']);
  assertEquals(A.F.bridge.calls.filter((x: any) => x.name === 'video_generate').length, 0, 'nothing asked of Magnific for the clip');
  // a key frame outside the campaign's folder refused (nothing sent); a paused or keyless fal.ai refuses
  const out = seed('fal-ai/kling-video/v3/pro/image-to-video'); out.mkt_campaigns[0].state.pieces[0].scenes[0].img = 'other-campaign/gen-V1-s1-a.png';
  const O = mount(out);
  assertEquals((await vcall(O.deps, 'video_clip', { scene: 0 })).body, { error: 'bad_request', field: 'image' });
  assertEquals(O.subs.length, 0);
  const PZ = mount(seed('fal-ai/kling-video/v3/pro/image-to-video'), { paused: true }); (PZ.deps as any).env.FAL_KEY = '';
  assertEquals((await vcall(PZ.deps, 'video_clip', { scene: 0 })).body, { error: 'not_configured', configured: false, provider: 'fal' });
  assertEquals(PZ.subs.length, 0);
  // the poll: a finished request kept here (and onto Magnific for the cut), a refused one failed with its type, a running one left
  const job = A.db.rows('mkt_video_jobs')[0];
  A.states[job.data.fal_status] = { done: true }; A.results[job.data.fal_result] = { url: 'https://v3.fal.media/files/a/clip.mp4' };
  await vcall(A.deps, 'video_clip', { scene: 0 });
  const j2 = A.db.rows('mkt_video_jobs')[1]; A.states[j2.data.fal_status] = { done: true, error: 'content_policy_violation' };
  const pl = await vcall(A.deps, 'video_poll');
  assertEquals(pl.res.status, 200, JSON.stringify(pl.body));
  const rows = A.db.rows('mkt_video_jobs');
  assertEquals([rows[0].status, typeof rows[0].path, rows[1].status, rows[1].error], ['done', 'string', 'failed', 'content_policy_violation']);
});


// ---- video tools phase D (2026-11-30-video-tools.md — Runway, read 1 Dec on docs.dev.runwayml.com)
Deno.test('Runway (providers/runway.ts): each model its own body — the ratio nearest the campaign\'s, the seconds in its range, the sound switch where it has one; the key as «Bearer …» with the version to api.dev.runwayml.com; a failed task by its code only; the video from its ephemeral link with no key', async () => {
  const img = 'https://x.supabase.co/storage/v1/object/sign/marketing/c/gen-V1-s1-a.png?token=t';
  const r = { prompt: 'لقطة', image: img, seconds: 5, audio: false, size: '9:16' };
  assertEquals(runwayInput('gen4.5', r), { model: 'gen4.5', promptImage: img, promptText: 'لقطة', ratio: '720:1280', duration: 5 });
  assertEquals(runwayInput('gen4_turbo', { ...r, size: '4:5', seconds: 30 }), { model: 'gen4_turbo', promptImage: img, promptText: 'لقطة', ratio: '832:1104', duration: 10 });
  assertEquals(runwayInput('kling3.0_pro', { ...r, size: '1:1', audio: true }), { model: 'kling3.0_pro', promptImage: img, promptText: 'لقطة', ratio: '1440:1440', duration: 5, audio: true });
  assertEquals(runwayInput('kling_4', { ...r, seconds: 40 }), { model: 'kling_4', promptImage: img, promptText: 'لقطة', ratio: 'auto_720p', duration: 30 }, 'its sound always on — no switch sent');
  assertEquals(runwayInput('seedance2_5', { ...r, seconds: 2, size: '16:9' }), { model: 'seedance2_5', promptImage: img, promptText: 'لقطة', ratio: '1280:720', duration: 4, audio: false });
  assertEquals(runwayInput('veo3.1_fast', { ...r, seconds: 7 })!.duration, 6);
  assertEquals(runwayInput('wan3', r)!.ratio, 'auto_720p');
  assertEquals(runwayInput('gen4.5', { ...r, prompt: '' })!.promptText, 'cinematic product video, gentle natural motion', 'gen-4.5 needs a prompt');
  assertEquals([runwayInput('nope', r), runwayInput('gen4.5', { ...r, image: 'http://x/y.png' })], [null, null]);
  assertEquals([!!runwayMediaUrl('https://dnznrvs05pmza.cloudfront.net/out.mp4?_jwt=x'), !!runwayMediaUrl('https://assets.runwayml.com/out.mp4'), runwayMediaUrl('https://evil.example/out.mp4'), runwayMediaUrl('http://dnznrvs05pmza.cloudfront.net/x')], [true, true, null, null]);
  const env = { RUNWAYML_API_SECRET: 'key_secret_0123456789abcdef' };
  const seen: any[] = [];
  const fake = (answers: Record<string, () => Response>) => (async (url: string | URL, init?: RequestInit) => { const u = String(url); seen.push({ url: u, init }); const k = Object.keys(answers).find((x) => u.startsWith(x)); if (!k) throw new Error('unexpected ' + u); return answers[k](); }) as typeof fetch;
  const ok = (b: unknown, status = 200, h: Record<string, string> = {}) => () => new Response(b instanceof Uint8Array ? b as BodyInit : JSON.stringify(b), { status, headers: { 'content-type': 'application/json', ...h } });
  const ID = '0f4a8e3c-1b2d-4c5e-8f9a-0b1c2d3e4f5a';
  const id = await runwaySubmit(env, runwayInput('gen4.5', r)!, fake({ 'https://api.dev.runwayml.com/v1/image_to_video': ok({ id: ID }) }));
  const h0 = new Headers(seen[0].init.headers);
  assertEquals([id, seen[0].init.method, h0.get('authorization'), h0.get('x-runway-version'), seen[0].init.redirect, JSON.parse(seen[0].init.body).model], [ID, 'POST', 'Bearer key_secret_0123456789abcdef', '2024-11-06', 'error', 'gen4.5']);
  let noKey = false; try { await runwaySubmit({}, runwayInput('gen4.5', r)!); } catch (e) { noKey = e instanceof ProviderError && e.kind === 'not_configured'; }
  assert(noKey, 'no key = not_configured, nothing sent');
  let bad = false; try { await runwaySubmit(env, { model: 'other' }); } catch (e) { bad = e instanceof ProviderError; }
  assert(bad, 'a model this file does not know is never sent');
  let wrong = false; try { await runwaySubmit(env, runwayInput('gen4.5', r)!, fake({ 'https://api.dev.runwayml.com/': ok({ error: 'bad key' }, 401) })); } catch (e) { wrong = e instanceof ProviderError && e.kind === 'not_configured'; }
  assert(wrong, 'a refused key = not_configured');
  const T = 'https://api.dev.runwayml.com/v1/tasks/' + ID;
  assertEquals(await runwayTask(env, ID, fake({ [T]: ok({ id: ID, status: 'THROTTLED' }) })), { done: false });
  assertEquals(await runwayTask(env, ID, fake({ [T]: ok({ id: ID, status: 'SUCCEEDED', output: ['https://dnznrvs05pmza.cloudfront.net/v.mp4?_jwt=x'] }) })), { done: true, url: 'https://dnznrvs05pmza.cloudfront.net/v.mp4?_jwt=x' });
  assertEquals(await runwayTask(env, ID, fake({ [T]: ok({ id: ID, status: 'FAILED', failure: 'The prompt mentioned 01012345678', failureCode: 'SAFETY.INPUT.TEXT' }) })), { done: true, error: 'SAFETY.INPUT.TEXT' });
  assertEquals(await runwayTask(env, ID, fake({ [T]: ok({ id: ID, status: 'SUCCEEDED', output: ['https://evil.example/v.mp4'] }) })), { done: true, error: 'no video' });
  let badId = false; try { await runwayTask(env, '../organization', fake({})); } catch (e) { badId = e instanceof ProviderError; }
  assert(badId, 'a task id that is not one is never asked');
  seen.length = 0;
  const media = await runwayDownload('https://dnznrvs05pmza.cloudfront.net/v.mp4?_jwt=x', fake({ 'https://dnznrvs05pmza.cloudfront.net/': ok(new Uint8Array([0, 0, 0, 24, 102, 116]), 200, { 'content-type': 'video/mp4' }) }));
  assertEquals([media.bytes.length, media.mime, new Headers(seen[0].init.headers ?? {}).get('authorization')], [6, 'video/mp4', null]);
});

Deno.test('Runway in the campaign (video tools D): linked by its key; its credits month against its cap; the quote at the silent rate unless the model\'s own sound is wanted; a clip within the cap reserved and sent, over it 402 and nothing sent; the poll keeps a succeeded clip and fails a failed one by its code', async () => {
  const seed = (model: string, credits: any = {}, voice?: string, one?: boolean) => { const s: any = structuredClone(VID_SEED); s.mkt_campaigns[0].state.w.media.video.tool = 'runway'; if (voice) s.mkt_campaigns[0].state.w.media.video.voice = voice; s.mkt_campaigns[0].state.pieces[0].model = model; if (one) s.mkt_campaigns[0].state.pieces[0].scenes.length = 1; s.settings = [{ section: 'ai', data: { video_credits: credits } }]; return s; };
  const mount = (sd: any, o: { key?: boolean } = {}) => {
    const F = videoBridge(); const x = setup({ vault: { ...LINKED }, bridge: F.bridge, seed: sd, storage: { ...VID_FILES }, env: o.key === false ? {} : { RUNWAYML_API_SECRET: 'key_secret_0123456789abcdef' } });
    const subs: any[] = []; const tasks: Record<string, any> = {};
    (x.deps as any).runway = { submit: async (b: any) => { subs.push(b); return '0f4a8e3c-1b2d-4c5e-8f9a-0b1c2d3e4f5' + subs.length; }, task: async (id: string) => tasks[id] ?? { done: false }, download: async () => ({ bytes: new Uint8Array([0, 0, 0, 24]), mime: 'video/mp4' }) };
    return { ...x, F, subs, tasks };
  };
  const A = mount(seed('kling3.0_standard', { runway: 100 }));
  const t = await vcall(A.deps, 'video_tools');
  assert(t.body.linked.includes('runway') && t.body.tools.includes('runway'), JSON.stringify(t.body));
  assertEquals(t.body.caps.runway, { cap: 100, used: 0 });
  assertFalse((await vcall(mount(seed('gen4.5'), { key: false }).deps, 'video_tools')).body.linked.includes('runway'));
  // the quote: 2 clips × 5 s × 9 credits silent (13 with the model's own sound), its month against its cap
  const q = await vcall(A.deps, 'video_quote');
  assertEquals([q.body.tool, q.body.model, q.body.unit, q.body.amount, q.body.seconds, q.body.cap, q.body.used], ['runway', 'kling3.0_standard', 'credits', 90, [5, 5], 100, 0]);
  // Safwat 14 Dec: a joined video's clips silent whatever the sound; the model's own sound on a one take only (1 clip × 5 s × 13)
  assertEquals((await vcall(mount(seed('kling3.0_standard', {}, 'native')).deps, 'video_quote')).body.amount, 90);
  assertEquals((await vcall(mount(seed('kling3.0_standard', {}, 'native', true)).deps, 'video_quote')).body.amount, 65);
  // a clip: 45 credits within the cap of 100 — the body as the model takes it, the credits kept on the run
  const c = await vcall(A.deps, 'video_clip', { scene: 0 });
  assertEquals([c.res.status, c.body.job.data.provider, c.body.job.data.model, c.body.job.data.credits, c.body.job.data.ratio], [200, 'runway', 'kling3.0_standard', 45, '720:1280'], JSON.stringify(c.body));
  assertEquals([A.subs[0].model, A.subs[0].duration, A.subs[0].audio], ['kling3.0_standard', 5, false]);
  assert(A.subs[0].promptImage.includes('gen-V1-s1-a.png') && A.subs[0].promptText.includes('Camera:') && A.subs[0].promptText.length <= 1000);
  assertEquals(A.db.rows('ai_runs').at(-1).tool, 'runway');
  await vcall(A.deps, 'video_clip', { scene: 1 }); // 90 of 100
  const over = mount(seed('kling3.0_standard', { runway: 100 })); (over.deps.db as any).rpc = ((orig) => async (name: string, args: any) => (name === 'ai_video_credits_used' ? { data: 90, error: null } : name === 'ai_video_credits_start' ? { data: { result: 'cap', used: 90 }, error: null } : orig(name, args)))((over.deps.db as any).rpc.bind(over.deps.db));
  const o2 = await vcall(over.deps, 'video_clip', { scene: 0 });
  assertEquals([o2.res.status, o2.body.error, o2.body.tool, over.subs.length], [402, 'credit_cap', 'runway', 0], JSON.stringify(o2.body));
  // the poll: a succeeded task kept here, a failed one by its code
  const [j1, j2] = A.db.rows('mkt_video_jobs');
  A.tasks[j1.data.runway_task] = { done: true, url: 'https://dnznrvs05pmza.cloudfront.net/v.mp4?_jwt=x' };
  A.tasks[j2.data.runway_task] = { done: true, error: 'SAFETY.INPUT.TEXT' };
  assertEquals((await vcall(A.deps, 'video_poll')).res.status, 200);
  const rows = A.db.rows('mkt_video_jobs');
  assertEquals([rows[0].status, typeof rows[0].path, rows[1].status, rows[1].error], ['done', 'string', 'failed', 'SAFETY.INPUT.TEXT']);
});

// ---- video tools phase E (2026-11-30-video-tools.md — Kling direct, read 1 Dec on kling.ai/document-api)
Deno.test('Kling (providers/kling.ts): each model its own body — the prompt and the first frame, 720p, the seconds in its range, the sound switch where it has one (Kling 2.6 with it at 1080p), one shot; the key as «Bearer …» to api-singapore.klingai.com; Kling\'s codes; a failed task as «failed» only; the video from its CDN with no key', async () => {
  const img = 'https://x.supabase.co/storage/v1/object/sign/marketing/c/gen-V1-s1-a.png?token=t';
  const r = { prompt: 'لقطة', image: img, seconds: 5, audio: false };
  const body = (settings: Record<string, unknown>, text = 'لقطة') => ({ contents: [{ type: 'prompt', text }, { type: 'first_frame', url: img }], settings, options: { watermark_info: { enabled: false } } });
  assertEquals(klingInput('kling-4.0', { ...r, seconds: 40 }), body({ resolution: '720p', duration: 30 }), 'its sound always — no switch; 720p (its default is 1080p)');
  assertEquals(klingInput('kling-4.0-flash', { ...r, seconds: 25 }), body({ resolution: '720p', duration: 20 }));
  assertEquals(klingInput('kling-3.0-turbo', { ...r, seconds: 2 }), body({ resolution: '720p', duration: 3 }));
  assertEquals(klingInput('kling-3.0', { ...r, audio: true }), body({ resolution: '720p', duration: 5, audio: 'native', multi_shot: false }), 'one shot a scene');
  assertEquals(klingInput('kling-3.0', r)!.settings.audio, 'off');
  assertEquals(klingInput('kling-2.6', { ...r, seconds: 8, audio: true }), body({ resolution: '1080p', duration: 10, audio: 'native' }), 'its sound only at 1080p');
  assertEquals(klingInput('kling-2.6', { ...r, seconds: 7 }), body({ resolution: '720p', duration: 5, audio: 'off' }));
  assertEquals(klingInput('kling-2.5-turbo', { ...r, seconds: 9, audio: true }), body({ resolution: '720p', duration: 10 }), 'silent — no switch');
  assertEquals(klingInput('kling-4.0', { ...r, prompt: '' })!.contents[0].text, 'cinematic product video, gentle natural motion');
  assertEquals([klingInput('nope', r), klingInput('kling-4.0', { ...r, image: 'http://x/y.png' })], [null, null]);
  assertEquals([!!klingMediaUrl('https://v15-kling.klingai.com/bs2/upload-kling-api/out.mp4?x=1'), !!klingMediaUrl('https://cdn.klingai.com/v.mp4'), klingMediaUrl('https://klingai.com.evil.example/v.mp4'), klingMediaUrl('http://v15-kling.klingai.com/v.mp4'), klingMediaUrl('https://user:p@v15-kling.klingai.com/v.mp4')], [true, true, null, null, null]);
  const env = { KLING_API_KEY: 'kling_secret_0123456789abcdef' };
  const seen: any[] = [];
  const fake = (answers: Record<string, () => Response>) => (async (url: string | URL, init?: RequestInit) => { const u = String(url); seen.push({ url: u, init }); const k = Object.keys(answers).find((x) => u.startsWith(x)); if (!k) throw new Error('unexpected ' + u); return answers[k](); }) as typeof fetch;
  const ok = (b: unknown, status = 200, h: Record<string, string> = {}) => () => new Response(b instanceof Uint8Array ? b as BodyInit : JSON.stringify(b), { status, headers: { 'content-type': 'application/json', ...h } });
  const id = await klingSubmit(env, 'kling-3.0', klingInput('kling-3.0', r)!, fake({ 'https://api-singapore.klingai.com/image-to-video/kling-3.0': ok({ code: 0, message: 'SUCCEED', request_id: 'r', data: { id: '893605946402811985', status: 'submitted' } }) }));
  const h0 = new Headers(seen[0].init.headers);
  assertEquals([id, seen[0].url, seen[0].init.method, h0.get('authorization'), seen[0].init.redirect, JSON.parse(seen[0].init.body).settings.multi_shot], ['893605946402811985', 'https://api-singapore.klingai.com/image-to-video/kling-3.0', 'POST', 'Bearer kling_secret_0123456789abcdef', 'error', false]);
  let noKey = false; try { await klingSubmit({}, 'kling-3.0', klingInput('kling-3.0', r)!); } catch (e) { noKey = e instanceof ProviderError && e.kind === 'not_configured'; }
  assert(noKey, 'no key = not_configured, nothing sent');
  let bad = false; try { await klingSubmit(env, '../account/costs', {}); } catch (e) { bad = e instanceof ProviderError; }
  assert(bad, 'a model this file does not know is never sent');
  // Kling's codes: the key (401 1000…, 403 1103 / 1305) · the packs used up (429 1102) · its policy (400 1301) · busy (429 1303, 5xx) —
  // never its message
  const why = async (status: number, code: number) => { try { await klingSubmit(env, 'kling-3.0', klingInput('kling-3.0', r)!, fake({ 'https://api-singapore.klingai.com/': ok({ code, message: 'Account 01012345678 something', request_id: 'r' }, status) })); return null; } catch (e) { return e instanceof ProviderError ? [e.kind, e.detail] : 'other'; } };
  assertEquals(await why(401, 1002), ['not_configured', 'code 1002']);
  assertEquals(await why(403, 1305), ['not_configured', 'code 1305']);
  assertEquals(await why(429, 1102), ['ai_error', 'no_units']);
  assertEquals(await why(400, 1301), ['ai_error', 'policy']);
  assertEquals(await why(429, 1303), ['busy', 'code 1303']);
  assertEquals(await why(500, 5000), ['busy', 'code 5000']);
  assertEquals(await why(200, 1201), ['ai_error', 'code 1201'], 'a 200 with a code ≠ 0 is not a task');
  const T = 'https://api-singapore.klingai.com/tasks?task_ids=893605946402811985';
  const task = (t: unknown) => fake({ [T]: ok({ code: 0, message: 'SUCCEED', data: [t] }) });
  assertEquals(await klingTask(env, '893605946402811985', task({ id: '893605946402811985', status: 'processing' })), { done: false });
  assertEquals(await klingTask(env, '893605946402811985', task({ id: '893605946402811985', status: 'succeeded', outputs: [{ type: 'video', id: 'v', url: 'https://v15-kling.klingai.com/out.mp4?x=1', duration: '5' }] })), { done: true, url: 'https://v15-kling.klingai.com/out.mp4?x=1' });
  assertEquals(await klingTask(env, '893605946402811985', task({ id: '893605946402811985', status: 'failed', message: 'risk control: 01012345678' })), { done: true, error: 'failed' }, 'its message is never kept');
  assertEquals(await klingTask(env, '893605946402811985', task({ id: '893605946402811985', status: 'succeeded', outputs: [{ type: 'video', url: 'https://evil.example/v.mp4' }] })), { done: true, error: 'no video' });
  assertEquals(await klingTask(env, '893605946402811985', fake({ [T]: ok({ code: 0, data: [] }) })), { done: false }, 'not listed yet');
  let badId = false; try { await klingTask(env, '1&task_ids=2', fake({})); } catch (e) { badId = e instanceof ProviderError; }
  assert(badId, 'a task id that is not one is never asked');
  seen.length = 0;
  const media = await klingDownload('https://v15-kling.klingai.com/out.mp4?x=1', fake({ 'https://v15-kling.klingai.com/': ok(new Uint8Array([0, 0, 0, 24, 102, 116]), 200, { 'content-type': 'video/mp4' }) }));
  assertEquals([media.bytes.length, media.mime, new Headers(seen[0].init.headers ?? {}).get('authorization')], [6, 'video/mp4', null]);
});

Deno.test('Kling in the campaign (video tools E): linked by its key; its Units month against its cap; the quote rounded up a clip, silent unless the model\'s own sound is wanted; a clip within the cap reserved and sent, over it 402 and nothing sent; a WebP frame refused before anything; the poll keeps a succeeded clip and fails a failed one', async () => {
  const seed = (model: string, credits: any = {}, voice?: string, one?: boolean) => { const s: any = structuredClone(VID_SEED); s.mkt_campaigns[0].state.w.media.video.tool = 'kling'; if (voice) s.mkt_campaigns[0].state.w.media.video.voice = voice; s.mkt_campaigns[0].state.pieces[0].model = model; if (one) s.mkt_campaigns[0].state.pieces[0].scenes.length = 1; s.settings = [{ section: 'ai', data: { video_credits: credits } }]; return s; };
  const mount = (sd: any, o: { key?: boolean } = {}) => {
    const F = videoBridge(); const x = setup({ vault: { ...LINKED }, bridge: F.bridge, seed: sd, storage: { ...VID_FILES }, env: o.key === false ? {} : { KLING_API_KEY: 'kling_secret_0123456789abcdef' } });
    const subs: any[] = []; const tasks: Record<string, any> = {};
    (x.deps as any).kling = { submit: async (m: string, b: any) => { subs.push({ model: m, body: b }); return '89360594640281198' + subs.length; }, task: async (id: string) => tasks[id] ?? { done: false }, download: async () => ({ bytes: new Uint8Array([0, 0, 0, 24]), mime: 'video/mp4' }) };
    return { ...x, F, subs, tasks };
  };
  const A = mount(seed('kling-2.6', { kling: 10 }));
  const t = await vcall(A.deps, 'video_tools');
  assert(t.body.linked.includes('kling') && t.body.tools.includes('kling'), JSON.stringify(t.body));
  assertEquals(t.body.caps.kling, { cap: 10, used: 0 });
  assertFalse((await vcall(mount(seed('kling-4.0'), { key: false }).deps, 'video_tools')).body.linked.includes('kling'));
  // the quote: 2 clips × 5 s × 0.3 silent = 1.5 → 2 Units a clip (5 with its sound at 1080p), its month against its cap
  const q = await vcall(A.deps, 'video_quote');
  assertEquals([q.body.tool, q.body.model, q.body.unit, q.body.amount, q.body.seconds, q.body.cap, q.body.used], ['kling', 'kling-2.6', 'credits', 4, [5, 5], 10, 0]);
  // Safwat 14 Dec: a joined video's clips silent whatever the sound; the model's own sound on a one take only (5 Units)
  assertEquals((await vcall(mount(seed('kling-2.6', {}, 'native')).deps, 'video_quote')).body.amount, 4);
  assertEquals((await vcall(mount(seed('kling-2.6', {}, 'native', true)).deps, 'video_quote')).body.amount, 5);
  // a clip: 2 Units within the cap — the body as the model takes it, the Units kept on the run
  const c = await vcall(A.deps, 'video_clip', { scene: 0 });
  assertEquals([c.res.status, c.body.job.data.provider, c.body.job.data.model, c.body.job.data.credits, c.body.job.data.resolution, c.body.job.data.duration], [200, 'kling', 'kling-2.6', 2, '720p', 5], JSON.stringify(c.body));
  assertEquals([A.subs[0].model, A.subs[0].body.settings.audio], ['kling-2.6', 'off']);
  assert(A.subs[0].body.contents[1].url.includes('gen-V1-s1-a.png') && A.subs[0].body.contents[0].text.includes('Camera:'));
  assertEquals(A.db.rows('ai_runs').at(-1).tool, 'kling');
  await vcall(A.deps, 'video_clip', { scene: 1 });
  const over = mount(seed('kling-2.6', { kling: 3 })); (over.deps.db as any).rpc = ((orig) => async (name: string, args: any) => (name === 'ai_video_credits_used' ? { data: 2, error: null } : name === 'ai_video_credits_start' ? { data: { result: 'cap', used: 2 }, error: null } : orig(name, args)))((over.deps.db as any).rpc.bind(over.deps.db));
  const o2 = await vcall(over.deps, 'video_clip', { scene: 0 });
  assertEquals([o2.res.status, o2.body.error, o2.body.tool, over.subs.length], [402, 'credit_cap', 'kling', 0], JSON.stringify(o2.body));
  // an uploaded WebP frame: Kling takes JPEG / PNG only — refused before any reservation or call
  const W = seed('kling-4.0'); W.mkt_campaigns[0].state.pieces[0].scenes[0].img = W.mkt_campaigns[0].id + '/up-frame.webp';
  const wm = mount(W); const runs0 = wm.db.rows('ai_runs').length;
  const w1 = await vcall(wm.deps, 'video_clip', { scene: 0 });
  assertEquals([w1.res.status, w1.body.field, wm.subs.length, wm.db.rows('ai_runs').length], [400, 'image_type', 0, runs0]);
  // the poll: a succeeded task kept here, a failed one as «failed»
  const [j1, j2] = A.db.rows('mkt_video_jobs');
  A.tasks[j1.data.kling_task] = { done: true, url: 'https://v15-kling.klingai.com/out.mp4?x=1' };
  A.tasks[j2.data.kling_task] = { done: true, error: 'failed' };
  assertEquals((await vcall(A.deps, 'video_poll')).res.status, 200);
  const rows = A.db.rows('mkt_video_jobs');
  assertEquals([rows[0].status, typeof rows[0].path, rows[1].status, rows[1].error], ['done', 'string', 'failed', 'failed']);
});

// phase ط1 (Safwat 6 Dec — decisions 64, 65 and 67): the video's type, one tool and one model, the connected scenes, the camera
Deno.test('phase ط1: one tool and one model for the whole video — a scene\'s old pick is not read; «مشاهد متصلة» a scene\'s start = the one before\'s end (the page writes both, the server fills a campaign saved before); «اختيار تلقائي» for the camera = the model picks the move', async () => {
  const SRC = CMP + '/src-abcdef123456.mp4'; const MP4 = new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112, 105, 115, 111, 109, 0, 0, 0, 1]);
  const make = (picks: any[], o: { noImg?: number[]; src?: number[] } = {}) => {
    const s: any = structuredClone(VID_SEED); const mv = s.mkt_campaigns[0].state.w.media.video; mv.tool = 'higgsfield'; mv.way = 'image';
    const p = s.mkt_campaigns[0].state.pieces[0]; p.model = 'minimax/h3/image-to-video';
    picks.forEach((x, i) => { if (x) p.scenes[i].pick = x; });
    (o.noImg ?? []).forEach((i) => { delete p.scenes[i].img; }); (o.src ?? []).forEach((i) => { p.scenes[i].src = { path: SRC, name: 'رقصة' }; });
    return s;
  };
  const mount = (sd: any, more: Record<string, Uint8Array> = {}) => {
    const F = videoBridge(); const x = setup({ vault: { ...LINKED }, bridge: F.bridge, seed: sd, storage: { ...VID_FILES, ['marketing/' + SRC]: MP4, ...more }, env: { HIGGSFIELD_API_KEY: 'hf_key_0123456789', GEMINI_API_KEY: 'g-x' } });
    const reserves: number[] = [];
    const usdStart = (d: any) => ((orig) => async (name: string, args: any) => { if (name !== 'ai_run_start') return orig(name, args); reserves.push(args.p_reserve); const { data } = await d.from('ai_runs').insert({ created_at: NOW, ...args.p_row, status: 'pending', credits: 0, cost_usd: args.p_reserve }).select('id').single(); return { data: { result: 'ok', id: data.id }, error: null }; })(d.rpc.bind(d));
    (x.deps.db as any).rpc = usdStart(x.deps.db);
    const veo: any[] = []; const ests: any[] = []; const subs: any[] = []; const ups: number[] = [];
    (x.deps as any).veo = { start: async (r: any) => { veo.push({ model: r.model, image: r.image ? r.image.bytes.length : null, seconds: r.seconds, prompt: r.prompt }); return 'models/veo/operations/op' + veo.length; }, poll: async () => ({ done: false }), download: async () => ({ bytes: new Uint8Array(4), mime: 'video/mp4' }) };
    (x.deps as any).higgsfield = { estimate: async (model: string, input: any) => { ests.push({ model, input: structuredClone(input) }); return Math.round((input.duration ?? 5) * 0.06 * 100) / 100; },
      submit: async (model: string, input: any) => { subs.push({ model, input: structuredClone(input) }); return 'd7e6c0f3-6699-4f6c-bb45-2ad7fd9158f' + subs.length; },
      status: async () => ({ done: false, queued: true }), download: async () => ({ bytes: new Uint8Array(4), mime: 'video/mp4' }),
      upload: async (b: Uint8Array) => { ups.push(b.length); return 'https://cdn.higgsfield.ai/up/' + ups.length; }, cancel: async () => 'canceled', presets: async () => [] };
    return { ...x, F, veo, ests, subs, ups, reserves };
  };
  // a scene's own pick of phase ز (Veo from its words) = the campaign's tool and model, from its frame
  const A = mount(make([{ way: 'text', tool: 'veo', model: 'veo-3.1-lite-generate-preview' }]));
  const q = await vcall(A.deps, 'video_quote');
  assertEquals(q.body.parts.map((x: any) => [x.tool, x.scenes, x.models]), [['higgsfield', [0, 1], ['minimax/h3/image-to-video']]], JSON.stringify(q.body));
  const c0 = await vcall(A.deps, 'video_clip', { scene: 0 });
  assertEquals([c0.res.status, A.veo.length, A.subs[0].model, A.subs[0].input.image_url], [200, 0, 'minimax/h3/image-to-video', 'https://cdn.higgsfield.ai/up/1'], JSON.stringify(c0.body));
  assert(A.subs[0].input.prompt.includes('Camera: slow push-in.'), 'the member\'s camera, in English');
  // Safwat 12 Dec: Magnific's words on the other tools — no words on the screen for the model to write, the product kept as it is
  assert(!/on-screen text/i.test(A.subs[0].input.prompt) && A.subs[0].input.prompt.includes('No text, captions, subtitles') && A.subs[0].input.prompt.includes('must stay exactly as it is'), A.subs[0].input.prompt);
  // «مشاهد متصلة»: the second scene has no start of its own — the first one's end is its start (and «تلقائي» for its camera)
  const sd = make([]); const mv = sd.mkt_campaigns[0].state.w.media.video; mv.type = 'chain'; mv.way = 'firstlast';
  const pc = sd.mkt_campaigns[0].state.pieces[0]; const END1 = CMP + '/end-V1-s1-a.png'; pc.scenes[0].end = END1; delete pc.scenes[1].img; pc.scenes[1].end = CMP + '/end-V1-s2-a.png'; pc.scenes[1].cam = 'تلقائي';
  const C2 = mount(sd, { ['marketing/' + END1]: PNG, ['marketing/' + CMP + '/end-V1-s2-a.png']: PNG });
  const k1 = await vcall(C2.deps, 'video_clip', { scene: 1 });
  assertEquals([k1.res.status, C2.subs[0].model, typeof C2.subs[0].input.image_url, typeof C2.subs[0].input.end_image_url], [200, 'minimax/h3/image-to-video', 'string', 'string'], JSON.stringify(k1.body));
  assert(C2.subs[0].input.prompt.includes('Camera: the move that shows the product best.'), '«تلقائي» = the model picks');
});

// ز2 (decisions 46 and 47): the admin's default for new campaigns — video_tools says it (`def`, read against the catalog, and its tool as
// `legacy`), a campaign with no tool of its own takes its tool (its model then one «من صورة» — such a campaign's scenes have frames), and a
// campaign's own tool stays its own; bridge_balance = the linked account's plan and credits from its MCP (the admin only, a read)
Deno.test('ز2: the default for new campaigns in video_tools and campaignTool; bridge_balance reads the Magnific account\'s plan and credits', async () => {
  const seedDef = (def: any, own?: string) => { const s: any = structuredClone(VID_SEED); s.settings = [{ section: 'ai', data: { video: def } }]; if (own) s.mkt_campaigns[0].state.w.media.video.tool = own; return s; };
  const mount = (sd: any) => { const F = videoBridge(); const x = setup({ vault: { ...LINKED }, bridge: F.bridge, seed: sd, storage: { ...VID_FILES }, env: { GEMINI_API_KEY: 'g-x', HIGGSFIELD_API_KEY: 'hf_key_0123456789' } });
    const veo: any[] = []; (x.deps as any).veo = { start: async (r: any) => { veo.push({ model: r.model, image: !!r.image }); return 'models/veo/operations/op' + veo.length; }, poll: async () => ({ done: false }), download: async () => ({ bytes: new Uint8Array(1), mime: 'video/mp4' }) };
    (x.deps.db as any).rpc = ((orig) => async (name: string, args: any) => { if (name !== 'ai_run_start') return orig(name, args); const { data } = await x.deps.db.from('ai_runs').insert({ created_at: NOW, ...args.p_row, status: 'pending', credits: 0, cost_usd: args.p_reserve }).select('id').single(); return { data: { result: 'ok', id: data.id }, error: null }; })((x.deps.db as any).rpc);
    return { ...x, F, veo }; };
  // a default «من وصف بس» on Veo Lite, 1:1, the model's own sound — read against the catalog and said whole
  const D = mount(seedDef({ way: 'text', tool: 'veo', model: 'veo-3.1-lite-generate-preview', size: '1:1', voice: 'native' }));
  const t = await vcall(D.deps, 'video_tools');
  assertEquals([t.body.legacy, t.body.def], ['veo', { way: 'text', tool: 'veo', model: 'veo-3.1-lite-generate-preview', size: '1:1', voice: 'native' }]);
  // a campaign with no tool of its own (frames on its scenes): Veo — its model one that makes «من صورة» (Lite does), the frame sent
  const c = await vcall(D.deps, 'video_clip', { scene: 0 });
  assertEquals([c.res.status, c.body.job?.data?.provider, c.body.job?.data?.model, D.veo[0]], [200, 'veo', 'veo-3.1-lite-generate-preview', { model: 'veo-3.1-lite-generate-preview', image: true }], JSON.stringify(c.body));
  // a campaign's own tool stays its own (Higgsfield here), whatever the default
  const O = mount(seedDef({ way: 'text', tool: 'veo', model: 'veo-3.1-lite-generate-preview' }, 'higgsfield'));
  (O.deps as any).higgsfield = { estimate: async () => 0.3, submit: async () => 'd7e6c0f3-6699-4f6c-bb45-2ad7fd9158f1', status: async () => ({ done: false, queued: true }), download: async () => ({ bytes: new Uint8Array(1), mime: 'video/mp4' }), upload: async () => 'https://cdn.higgsfield.ai/up/1', cancel: async () => 'canceled', presets: async () => [] };
  assertEquals((await vcall(O.deps, 'video_quote')).body.tool, 'higgsfield');
  // no default, or an unknown tool = as before (the settings provider — Magnific here) and no `def`
  for (const def of [undefined, { tool: 'sora', model: 'x' }]) { const t2 = await vcall(mount(seedDef(def)).deps, 'video_tools'); assertEquals([t2.body.legacy, t2.body.def], ['magnific', null]); }
  // bridge_balance: the admin only; the account's plan and its credits from account_balance (cleaned — names and numbers only)
  const B = mount(seedDef(undefined));
  B.F.tools.account_balance = () => ({ plan: { tier: 'premium_plus', productName: 'Premium+ <b>', isPaidPlan: true, isUnlimitedMode: true, unlimitedAppliesHere: true }, credits: { available: 1200, totalPlan: 45000, spent: 43800, hasExtraCredits: false, scope: 'user' } });
  assertEquals((await call(B.deps, { action: 'bridge_balance' }, 'jwt-mkt')).res.status, 401);
  const b = await call(B.deps, { action: 'bridge_balance' }, 'jwt-admin');
  assertEquals([b.res.status, b.body.plan, b.body.credits], [200, { name: 'Premium+  b', tier: 'premium_plus', paid: true, unlimited: true }, { available: 1200, total: 45000, spent: 43800 }]);
  assertEquals(B.F.bridge.calls.filter((x: any) => x.name === 'account_balance').map((x: any) => x.args), [{}], 'a read with no arguments');
  // no linked account = 503 not_linked, nothing asked
  const N = setup({ bridge: videoBridge().bridge, seed: seedDef(undefined) });
  const nb = await call(N.deps, { action: 'bridge_balance' }, 'jwt-admin');
  assertEquals([nb.res.status, nb.body.error], [503, 'not_linked']);
});

// ---- video tools phase ح (docs/superpowers/plans/2026-11-30-video-tools.md decisions 53–58 — Safwat 5 Dec: «صور + برومت · برومت فقط ·
// صور بداية + صورة نهاية · فيديو مرجعي · صورة بداية فقط — كلهم + برومت» · «متحدثين باستمرار بكل الادوات»)
Deno.test('phase ح — Magnific\'s live models (decision 56): video_models_list through the bridge (its text or its structured answer), normalized and kept a day in sync_state; the Magnific tools on it (video_tools hands it to the page, a live model priced by its own slug); the admin\'s «fresh» reads again; a failed read waits an hour; a member who cannot make campaigns never triggers it', async () => {
  const { parseToon } = await import('../_shared/mcp-text.js');
  const seed: any = structuredClone(VID_SEED); seed.mkt_campaigns[0].state.pieces[0].model = 'wan-3-0';
  const F = videoBridge(); let answer: () => unknown = () => ({ content: [{ type: 'text', text: MG_TOON }] });
  F.tools.video_models_list = () => answer();
  const x = setup({ vault: { ...LINKED }, bridge: F.bridge, seed, storage: { ...VID_FILES } });
  const reads = () => F.bridge.calls.filter((c: any) => c.name === 'video_models_list').length;
  const kept = () => x.db.rows('sync_state').find((r: any) => r.key === 'magnific_video_models')?.value;
  const at = (iso: string) => { (x.deps as any).now = () => iso; };
  try {
    assertEquals([(await call(x.deps, { action: 'video_tools' }, 'jwt-add')).res.status, reads()], [401, 0], 'no read for a member who cannot make campaigns');
    const t = await vcall(x.deps, 'video_tools');
    assertEquals([t.res.status, reads(), t.body.live.magnific.at, t.body.live.magnific.models.length, t.body.live.magnific.models[0].id], [200, 1, NOW, 42, 'bytedance-seedance-pro-2.5']);
    assertEquals([kept().at, kept().models.length, kept().tried], [NOW, 42, undefined]);
    // a model of the live list: its own slug priced by Magnific; the day's next requests read the kept list
    const q = await vcall(x.deps, 'video_quote');
    assertEquals([q.res.status, q.body.model, F.bridge.calls.filter((c: any) => c.name === 'simulate_cost').at(-1).args.arguments.slug, reads()], [200, 'wan-3-0', 'wan-3-0', 1], JSON.stringify(q.body));
    await vcall(x.deps, 'video_tools'); assertEquals(reads(), 1);
    // the admin's «fresh» (the video tab's «حدّث القايمة») reads now — a member's does not
    await vcall(x.deps, 'video_tools', { fresh: true }); assertEquals(reads(), 1);
    await call(x.deps, { action: 'video_tools', fresh: true }, 'jwt-admin'); assertEquals(reads(), 2);
    // a day later: read again, from its structured answer this time
    answer = () => ({ structuredContent: parseToon(MG_TOON) });
    at('2026-10-26T13:00:00.000Z'); await vcall(x.deps, 'video_tools');
    assertEquals([reads(), kept().at, kept().models.length], [3, '2026-10-26T13:00:00.000Z', 42]);
    // a failed read: the kept list stays in use, the try marked — no read again for an hour, then one
    answer = () => { throw new BridgeError('mcp_error', null, 'down'); };
    at('2026-10-27T14:00:00.000Z'); const f = await vcall(x.deps, 'video_tools');
    assertEquals([reads(), f.body.live.magnific.models.length, f.body.live.magnific.at, kept().tried], [4, 42, '2026-10-26T13:00:00.000Z', '2026-10-27T14:00:00.000Z']);
    at('2026-10-27T14:30:00.000Z'); await vcall(x.deps, 'video_quote'); assertEquals(reads(), 4, 'within the hour: none');
    // an answer with nothing usable = the same as a failure
    answer = () => ({ content: [{ type: 'text', text: 'models[0]:' }] });
    at('2026-10-27T15:01:00.000Z'); await vcall(x.deps, 'video_tools'); assertEquals([reads(), kept().models.length, kept().tried], [5, 42, '2026-10-27T15:01:00.000Z']);
    // no list ever read + the bridge not linked = the catalog's own four, nothing asked
    const n = setup({ vault: {}, bridge: videoBridge().bridge, seed: structuredClone(VID_SEED), storage: { ...VID_FILES } });
    const nt = await vcall(n.deps, 'video_tools'); assertEquals([nt.body.live, HV.tool('magnific').models.length], [null, 4]);
  } finally { HV.setLive('magnific', null); }
});

// phase ط1 (decision 64): the ways a campaign takes now are its type's — «صورة بداية + صورة نهاية» («مشاهد متصلة») and «صورة بداية بس»
// («مشاهد منفصلة»); «صور + برومت» comes back with «فيديو كامل» (phase ط2), «برومت بس» and the reference videos are no type's
Deno.test('phase ح / ط1 — a Magnific clip of «مشاهد متصلة» (decisions 54, 57 and 64): both frames (Kling 2.5 at 1080p — its end frame is refused at 720p), the end frame up by its signed link; a scene missing its end refused before any price', async () => {
  const seed: any = structuredClone(VID_SEED); const st = seed.mkt_campaigns[0].state; const p = st.pieces[0]; const sc = p.scenes;
  Object.assign(st.w.media.video, { tool: 'magnific', type: 'chain', way: 'firstlast' }); p.model = 'kling-25';
  sc[0].end = CMP + '/gen-V1-s2-a.png'; sc[1].end = CMP + '/end-V1-s2-a.png';
  sc.push({ n: 3, d: 5, idea: 'من غير نهاية', cam: 'ثابتة', img: CMP + '/gen-V1-s1-a.png' });
  const F = videoBridge(); const { deps } = setup({ vault: { ...LINKED }, bridge: F.bridge, seed, storage: { ...VID_FILES, ['marketing/' + CMP + '/end-V1-s2-a.png']: PNG } });
  const gen = () => F.bridge.calls.filter((c: any) => c.name === 'video_generate').at(-1).args;
  const ups = () => F.bridge.calls.filter((c: any) => c.name === 'creations_upload_image').map((c: any) => c.args.url);
  const f = await vcall(deps, 'video_clip', { scene: 1 });
  assertEquals([f.res.status, f.body.job.data.way, gen().slug, gen().resolution, Object.keys(gen().keyframes)], [200, 'firstlast', 'kling-25', '1080p', ['start', 'end']], JSON.stringify(f.body));
  assert(ups().some((u: string) => u.startsWith('https://signed.test/marketing/' + CMP + '/end-V1-s2-a.png')), 'the end frame up by its signed link');
  const prices = F.bridge.calls.filter((c: any) => c.name === 'simulate_cost').length;
  assertEquals((await vcall(deps, 'video_clip', { scene: 2 })).body, { error: 'bad_request', field: 'end' });
  assertEquals((await vcall(deps, 'video_quote', { scenes: [2] })).body.amount, null, 'its price said at «ولّد»');
  assertEquals(F.bridge.calls.filter((c: any) => c.name === 'simulate_cost').length, prices);
});

Deno.test('phase ح / ط1 — a Higgsfield clip of «مشاهد متصلة» (decisions 55 and 64): both frames up to Higgsfield on the model\'s own fields; a missing end frame refused before any price', async () => {
  const seed: any = structuredClone(VID_SEED); const st = seed.mkt_campaigns[0].state; const sc = st.pieces[0].scenes;
  Object.assign(st.w.media.video, { tool: 'higgsfield', type: 'chain' }); st.pieces[0].model = 'bytedance/seedance-2.5/image-to-video';
  sc[0].end = CMP + '/end-V1-s1-a.png'; delete sc[1].end;
  const { deps } = setup({ vault: { ...LINKED }, bridge: videoBridge().bridge, seed, storage: { ...VID_FILES, ['marketing/' + CMP + '/end-V1-s1-a.png']: PNG }, env: { HIGGSFIELD_API_KEY: 'key-id-0123456789:secret-0123456789abcdef' } });
  const hf: any[] = [];
  (deps as any).higgsfield = { estimate: async (model: string, input: any) => { hf.push({ name: 'estimate', model, input }); return 0.3; },
    submit: async (model: string, input: any) => { hf.push({ name: 'submit', model, input }); return 'd7e6c0f3-6699-4f6c-bb45-2ad7fd9158f' + hf.filter((c) => c.name === 'submit').length; },
    status: async () => ({ done: false, queued: true }), download: async () => ({ bytes: new Uint8Array(1), mime: 'video/mp4' }),
    upload: async (bytes: Uint8Array) => { hf.push({ name: 'upload', size: bytes.length }); return 'https://d8j0ntlcm91z4.cloudfront.net/u/f-' + hf.length + '.png'; }, cancel: async () => 'canceled', presets: async () => [] };
  const sub = () => hf.filter((c) => c.name === 'submit').at(-1);
  const a = await vcall(deps, 'video_clip', { scene: 0 });
  assertEquals([a.res.status, sub().model, Object.keys(sub().input).filter((k) => k.endsWith('_url')).sort()], [200, 'bytedance/seedance-2.5/image-to-video', ['end_image_url', 'image_url']], JSON.stringify(a.body));
  assert(sub().input.image_url !== sub().input.end_image_url && /cloudfront/.test(sub().input.end_image_url), 'both frames up to Higgsfield');
  const n = hf.length;
  assertEquals((await vcall(deps, 'video_clip', { scene: 1 })).body, { error: 'bad_request', field: 'end' });
  assertEquals(hf.length, n, 'nothing asked of Higgsfield');
});

Deno.test('phase ح — a scene\'s end frame (decision 54): the campaign image action with end on a video scene — its start frame the first reference, the closing-frame prompt, its own end- file (the start frame kept); a scene with no start frame, a piece that is no video = refused before anything is asked', async () => {
  const seed: any = structuredClone(VID_SEED); seed.mkt_campaigns[0].state.pieces[0].scenes.push({ n: 3, d: 5, idea: 'من غير صورة' });
  const { deps, asked, storage } = setup({ seed, storage: { ...VID_FILES }, replies: [{ images: [img()], credits: 60 }] });
  const r = await vcall(deps, 'campaign', { slide: 1, end: true });
  assertEquals([r.res.status, r.body.result], [200, 'ok'], JSON.stringify(r.body));
  assert(r.body.path.startsWith(CMP + '/end-V1-s2-') && storage['marketing/' + r.body.path] && storage['marketing/' + CMP + '/gen-V1-s2-a.png'], r.body.path);
  assertEquals(asked[0].refs[0], ['image/png', PNG.length], 'the start frame leads the references');
  assert(asked[0].prompt.includes('The closing frame (last frame) of scene 2'));
  assertEquals([(await vcall(deps, 'campaign', { slide: 2, end: true })).body.field, (await vcall(deps, 'campaign', { piece: 'P1', slide: 0, end: true })).body.field, (await vcall(deps, 'campaign', { piece: 'P1', end: true })).body.field], ['image', 'piece', 'end']);
  assertEquals(asked.length, 1);
});

// phase ط2 (Safwat 6 Dec — decisions 69–71): «فيديو كامل» — the approved storyboard made into one clip on a reference-images model (the
// shots' frames first, then the product photos), its price for that one clip, the reference video read into words (a read, free)
Deno.test('phase ط2: «فيديو كامل» — a storyboard not approved or a shot with no frame refused before anything is asked; approved = one Magnific clip (scene null) from the frames then the product photos; its price the one clip; video_read reads the reference video', async () => {
  const SRC = CMP + '/src-abcdef123456.mp4'; const MP4 = new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112, 105, 115, 111, 109, 0, 0, 0, 1]);
  const make = (o: { ok?: boolean; noImg?: boolean } = {}) => {
    const s: any = structuredClone(VID_SEED); const st = s.mkt_campaigns[0].state; Object.assign(st.w.media.video, { tool: 'magnific', type: 'full', way: 'refimg' });
    const p = st.pieces[0]; Object.assign(p, { method: 'full', model: 'seedance-2.5', dur: 10, refText: 'حركة بطيئة ودافية', src: { path: SRC, name: 'مرجع' }, use: [{ t: 'file', path: CMP + '/prod-a.png' }] });
    if (o.ok !== false) p.board = { ok: true }; if (o.noImg) delete p.scenes[1].img;
    return s;
  };
  const mount = (sd: any) => { const F = videoBridge(); (F.tools as any).video_analyze = () => ({ structuredContent: { answer: 'لقطتين: واحدة قريبة وواحدة من بعيد' } });
    return { F, ...setup({ vault: { ...LINKED }, bridge: F.bridge, seed: sd, storage: { ...VID_FILES, ['marketing/' + CMP + '/prod-a.png']: PNG, ['marketing/' + SRC]: MP4 } }) }; };
  for (const [sd, field] of [[make({ ok: false }), 'board'], [make({ noImg: true }), 'image']] as const) {
    const A = mount(sd); const n = A.F.bridge.calls.length;
    assertEquals([(await vcall(A.deps, 'video_clip')).body.field, (await vcall(A.deps, 'video_quote')).body.field], [field, field]);
    assertEquals(A.F.bridge.calls.slice(n).map((x: any) => x.name).filter((x: string) => x !== 'video_models_list'), [], 'nothing made or priced on Magnific');
  }
  const B = mount(make());
  const q = await vcall(B.deps, 'video_quote');
  assertEquals([q.res.status, q.body.parts.map((x: any) => [x.tool, x.scenes])], [200, [['magnific', [0]]]], JSON.stringify(q.body));
  const c = await vcall(B.deps, 'video_clip');
  assertEquals([c.res.status, c.body.job.scene, c.body.job.data.method], [200, null, 'full'], JSON.stringify(c.body));
  const gen = B.F.bridge.calls.filter((x: any) => x.name === 'video_generate').at(-1).args;
  assertEquals(gen.duration, 10, 'the piece\'s seconds');
  assert(JSON.stringify(gen).includes('ONE continuous video') && JSON.stringify(gen).includes('حركة بطيئة ودافية'), 'the storyboard\'s prompt with the reference video\'s words');
  const ups = B.F.bridge.calls.filter((x: any) => x.name === 'creations_upload_image').map((x: any) => String(x.args.url));
  assert(ups[0].includes('gen-V1-s1-a.png') && ups[1].includes('gen-V1-s2-a.png') && ups[2].includes('prod-a.png'), 'the frames in order, then the product photo: ' + ups.join(' | '));
  // the reference video read by Magnific's video_analyze (a read) after it is up to the project — the words back, never kept by the server
  const r = await vcall(B.deps, 'video_read');
  assertEquals([r.res.status, r.body.text], [200, 'لقطتين: واحدة قريبة وواحدة من بعيد'], JSON.stringify(r.body));
  const an = B.F.bridge.calls.filter((x: any) => x.name === 'video_analyze').at(-1).args;
  assert(Array.isArray(an.creationIdentifiers) && an.creationIdentifiers.length === 1 && /الكاميرا/.test(an.question));
  // no reference video = refused before anything is asked
  const sd = make(); delete sd.mkt_campaigns[0].state.pieces[0].src; const C2 = mount(sd); const n = C2.F.bridge.calls.length;
  assertEquals([(await vcall(C2.deps, 'video_read')).body.field, C2.F.bridge.calls.length], ['source', n]);
});

Deno.test('phase ط2: «فيديو كامل» on Higgsfield — one reference-to-video request with the storyboard\'s frames then the product photo as image_urls (up to the model\'s count), the piece\'s seconds, scene null', async () => {
  const seed: any = structuredClone(VID_SEED); const st = seed.mkt_campaigns[0].state; Object.assign(st.w.media.video, { tool: 'higgsfield', type: 'full', way: 'refimg' });
  Object.assign(st.pieces[0], { method: 'full', model: 'minimax/h3/reference-to-video', dur: 10, board: { ok: true }, use: [{ t: 'file', path: CMP + '/prod-a.png' }] });
  const { deps } = setup({ vault: { ...LINKED }, bridge: videoBridge().bridge, seed, storage: { ...VID_FILES, ['marketing/' + CMP + '/prod-a.png']: PNG }, env: { HIGGSFIELD_API_KEY: 'hf_key_0123456789' } });
  (deps.db as any).rpc = ((orig) => async (name: string, args: any) => { if (name !== 'ai_run_start') return orig(name, args); const { data } = await deps.db.from('ai_runs').insert({ created_at: NOW, ...args.p_row, status: 'pending', credits: 0, cost_usd: args.p_reserve }).select('id').single(); return { data: { result: 'ok', id: data.id }, error: null }; })((deps.db as any).rpc);
  const subs: any[] = []; let up = 0;
  (deps as any).higgsfield = { estimate: async () => 0.6, submit: async (model: string, input: any) => { subs.push({ model, input: structuredClone(input) }); return 'd7e6c0f3-6699-4f6c-bb45-2ad7fd9158f1'; },
    status: async () => ({ done: false, queued: true }), download: async () => ({ bytes: new Uint8Array(4), mime: 'video/mp4' }),
    upload: async () => 'https://d8j0ntlcm91z4.cloudfront.net/u/' + (++up) + '.png', cancel: async () => 'canceled', presets: async () => [] };
  const c = await vcall(deps, 'video_clip');
  assertEquals([c.res.status, c.body.job.scene, subs.length, subs[0].model], [200, null, 1, 'minimax/h3/reference-to-video'], JSON.stringify(c.body));
  assertEquals([subs[0].input.image_urls.length, subs[0].input.duration], [3, 10], JSON.stringify(subs[0].input));
  assert(subs[0].input.prompt.includes('Make ONE continuous video') && subs[0].input.prompt.includes('Shot 2 (camera: static camera)'), subs[0].input.prompt);
});

Deno.test('phase ط2 — «فيديو كامل» on the Space (decision 72): an approved storyboard = one video generator fed by the shots\' frames then the product photo (and a generator a shot, its frame made again there if wanted); not approved = the shots only', async () => {
  const st: any = cstate52(); st.w.media = { video: { tool: 'space', type: 'full', way: 'refimg', use: [], ref: [] } };
  st.pieces = [{ id: 'V1', kind: 'فيديو', n: 1, size: '9:16', method: 'full', model: 'bytedance-seedance-pro-2.5', dur: 10, idea: 'ريل الكنبة', board: { ok: true }, use: [{ t: 'product', id: 4001 }],
    scenes: [{ n: 1, d: 5, idea: 'من بعيد', cam: 'تلقائي', img: CMP + '/gen-V1-s1-a.png' }, { n: 2, d: 5, idea: 'قريب', cam: 'ثابتة', img: CMP + '/gen-V1-s2-a.png' }] }];
  const go = async (state: any) => { const F = flowBridge(); const ups = campaignBridge(F);
    const { deps } = setup({ seed: { ...MKT_SEED, mkt_campaigns: [{ id: CMP, name: 'كنبة', state, archived_at: null }] }, storage: { ...MKT_FILES, ...VID_FILES }, vault: { ...LINKED }, bridge: F.bridge });
    return { F, ups, r: await call(deps, { action: 'bridge_campaign', campaign_id: CMP }, 'jwt-mkt') }; };
  const A = await go(st);
  // Safwat 12 Dec (the type × tool test): the shots have their frames — the send after the approval takes the storyboard's clip alone
  // (the frames the member reviewed stay: they go up as its references, no image generator brings new ones over them)
  assertEquals([A.r.res.status, A.r.body.targets, A.r.body.images, A.r.body.videos], [200, 1, 0, 1], JSON.stringify(A.r.body));
  assertEquals(A.F.created.filter((n) => n.nodeType === 'image-generator').length, 0);
  const vgs = A.F.created.filter((n) => n.nodeType === 'video-generator'); assertEquals(vgs.length, 1, 'one clip — no clip a shot');
  assert(String(vgs[0].data.prompt).includes('ONE continuous video') && vgs[0].name.includes('كامل'), vgs[0].name);
  const urls = A.ups.map((u: any) => String(u.url));
  assert(urls.some((u) => u.includes('gen-V1-s1-a.png')) && urls.some((u) => u.includes('gen-V1-s2-a.png')) && urls.some((u) => u.endsWith('/c.jpg')), 'the frames and the product photo up: ' + urls.join(' | '));
  const st2 = structuredClone(st); st2.pieces[0].board = { ok: false };
  const B = await go(st2);
  // not approved: the shots' frames still go (the storyboard made on the Space — every one has its frame: a new round), its video not
  assertEquals([B.r.res.status, B.r.body.targets, B.r.body.videos, B.F.created.filter((n) => n.nodeType === 'video-generator').length], [200, 2, 0, 0], JSON.stringify(B.r.body));
  // the clip on its way already and every frame there: nothing missing = everything again — the shots' generators and the clip
  const F3 = flowBridge(); campaignBridge(F3);
  const C = setup({ seed: { ...MKT_SEED, mkt_campaigns: [{ id: CMP, name: 'كنبة', state: st, archived_at: null }], mkt_video_jobs: [{ id: 1, campaign_id: CMP, piece: 'V1', kind: 'clip', scene: null, status: 'running', data: { source: 'flow' } }] }, storage: { ...MKT_FILES, ...VID_FILES }, vault: { ...LINKED }, bridge: F3.bridge });
  const rc = await call(C.deps, { action: 'bridge_campaign', campaign_id: CMP }, 'jwt-mkt');
  assertEquals([rc.res.status, rc.body.targets, rc.body.images, rc.body.videos], [200, 3, 2, 1], JSON.stringify(rc.body));
  assertEquals(F3.created.filter((n) => n.nodeType === 'image-generator').map((n) => n.name), ['فيديو 1 · المشهد 1', 'فيديو 1 · المشهد 2']);
});

// phase ط3 (Safwat 6 Dec — decisions 73–74): a test campaign (state.test = true) runs the whole flow on the test tools — the image, the
// price, the clip, the poll to its file, the cut and the final — in the real tools' shapes; nothing asked of the real bridge (its live
// list read aside), no credit and no cap counted, every answer says test: true
// phase ط3: the test runs go through ai_run_start (the throttle kept, nothing reserved) — the fake answers it with a pending row
const runStart = (deps: any) => { (deps.db as any).rpc = ((orig) => async (name: string, args: any) => { if (name !== 'ai_run_start') return orig(name, args); const { data } = await deps.db.from('ai_runs').insert({ created_at: NOW, ...args.p_row, status: 'pending', credits: 0, cost_usd: args.p_reserve }).select('id').single(); return { data: { result: 'ok', id: data.id }, error: null }; })((deps.db as any).rpc); return deps; };
Deno.test('phase ط3: a test campaign — image, price, clip, poll, assembly on the test tools; no real tool asked, no credit, test: true', async () => {
  const seed: any = structuredClone(VID_SEED); seed.mkt_campaigns[0].test_used = false; const st = seed.mkt_campaigns[0].state; st.test = true; Object.assign(st.w.media.video, { frame: { tool: 'magnific', model: 'imagen-nano-banana-2-1' }, tool: 'magnific', type: 'apart', way: 'image' });
  st.pieces[0].music = { src: 'none' }; st.pieces[0].voice = { mode: 'none' };
  const F = videoBridge(); const { deps, db, storage } = setup({ vault: { ...LINKED }, bridge: F.bridge, seed, storage: { ...VID_FILES }, replies: [] });
  runStart(deps);
  const real = () => F.bridge.calls.filter((c: any) => c.name && c.name !== 'video_models_list' && c.name !== 'images_models_list').map((c: any) => c.name); // the live lists read aside
  const img = await vcall(deps, 'campaign', { slide: 0 });
  assertEquals([img.res.status, img.body.test, img.body.credits], [200, true, 0], JSON.stringify(img.body));
  assert(storage['marketing/' + img.body.path], 'the test image kept in the campaign\'s folder');
  const q = await vcall(deps, 'video_quote');
  assertEquals([q.res.status, q.body.test, q.body.parts[0].tool, q.body.amount], [200, true, 'magnific', 4000], JSON.stringify(q.body)); // Safwat 7 Dec: Magnific's real price (2 × 5 s × 400) — simulate_cost is a read
  for (const k of [0, 1]) { const c = await vcall(deps, 'video_clip', { scene: k }); assertEquals([c.res.status, c.body.test], [200, true], JSON.stringify(c.body)); }
  const p1 = await vcall(deps, 'video_poll');
  assertEquals([p1.res.status, p1.body.jobs.filter((j: any) => j.kind === 'clip' && j.status === 'done').length], [200, 2], JSON.stringify(p1.body));
  assert(p1.body.jobs.every((j: any) => !j.path || storage['marketing/' + j.path]), 'each clip\'s test file kept');
  const a = await vcall(deps, 'video_assemble'); assertEquals([a.res.status, a.body.job.kind], [200, 'assemble'], JSON.stringify(a.body));
  const p2 = await vcall(deps, 'video_poll'); assert(p2.body.final && p2.body.final.path, JSON.stringify(p2.body));
  assertEquals([...new Set(real())], ['simulate_cost'], 'only the price asked of the real Magnific — nothing made, nothing spent');
  const runs = db.rows('ai_runs');
  assert(runs.length > 0 && runs.every((r: any) => Number(r.credits) === 0 && Number(r.cost_usd) === 0 && !r.tool && String(r.label).startsWith('اختبار')), JSON.stringify(runs));
  assertEquals(db.rows('mkt_campaigns')[0].test_used, true, 'the campaign marked used — it stays a test one');
  // the account not linked: the test's own price (100 a second), still nothing asked
  const seedN: any = structuredClone(seed); seedN.mkt_campaigns[0].test_used = false; const N = videoBridge(); const SN = setup({ vault: {}, bridge: N.bridge, seed: seedN, storage: { ...VID_FILES }, replies: [] }); runStart(SN.deps);
  const qn = await vcall(SN.deps, 'video_quote'); assertEquals([qn.res.status, qn.body.test, qn.body.amount], [200, true, 1000], JSON.stringify(qn.body));
  // the reference video read in a test campaign = the test words, nothing uploaded anywhere
  // (a campaign not marked test stays on the real tools)
  const seed2: any = structuredClone(VID_SEED); const G = videoBridge(); const S2 = setup({ vault: { ...LINKED }, bridge: G.bridge, seed: seed2, storage: { ...VID_FILES } });
  const q2 = await vcall(S2.deps, 'video_quote'); assertEquals(q2.body.test, undefined);
  assert(G.bridge.calls.some((c: any) => c.name === 'simulate_cost'), 'a real campaign asks the real price');
});

Deno.test('phase ط3: a test campaign on Higgsfield, its reference video read, and its Space — the test tools in their shapes, nothing real asked', async () => {
  const SRC = CMP + '/src-abcdef123456.mp4'; const MP4 = new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112]);
  const seed: any = structuredClone(VID_SEED); seed.mkt_campaigns[0].test_used = false; const st = seed.mkt_campaigns[0].state; st.test = true;
  Object.assign(st.w.media.video, { tool: 'higgsfield', type: 'apart', way: 'image' }); Object.assign(st.pieces[0], { model: 'minimax/h3/image-to-video', src: { path: SRC, name: 'مرجع' } });
  const F = videoBridge(); const { deps, storage } = setup({ vault: { ...LINKED }, bridge: F.bridge, seed, storage: { ...VID_FILES, ['marketing/' + SRC]: MP4 } }); // no Higgsfield key at all
  runStart(deps);
  const q = await vcall(deps, 'video_quote'); assertEquals([q.res.status, q.body.test, q.body.parts[0].tool], [200, true, 'higgsfield'], JSON.stringify(q.body));
  const c = await vcall(deps, 'video_clip', { scene: 0 }); assertEquals([c.res.status, c.body.job.data.provider], [200, 'higgsfield'], JSON.stringify(c.body));
  const p = await vcall(deps, 'video_poll'); const j = p.body.jobs.find((x: any) => x.kind === 'clip');
  assertEquals(j.status, 'done', JSON.stringify(p.body)); assert(storage['marketing/' + j.path]);
  const r = await vcall(deps, 'video_read'); assertEquals([r.res.status, r.body.test], [200, true]); assert(/^اختبار/.test(r.body.text));
  // the Space: the scenes recorded, then a test image on each and a test clip of each — once
  st.w.media.video.tool = 'space'; const S = setup({ vault: { ...LINKED }, bridge: F.bridge, seed, storage: { ...VID_FILES } });
  runStart(S.deps);
  // (Safwat 12 Dec — the type × tool test: the scenes have their frames and no clip, so each goes for its clip with that frame — no
  // image back over it)
  const sent = await call(S.deps, { action: 'bridge_campaign', campaign_id: CMP }, 'jwt-mkt');
  assertEquals([sent.res.status, sent.body.test, sent.body.targets, sent.body.images, sent.body.videos, sent.body.url], [200, true, 2, 0, 2, null], JSON.stringify(sent.body));
  const got = await call(S.deps, { action: 'bridge_campaign_fetch', campaign_id: CMP }, 'jwt-mkt');
  assertEquals([got.res.status, got.body.placed.length, got.body.clips.length], [200, 0, 2], JSON.stringify(got.body));
  assertEquals((await call(S.deps, { action: 'bridge_campaign_fetch', campaign_id: CMP }, 'jwt-mkt')).body.found, 0, 'once');
  assertEquals(F.bridge.calls.filter((x: any) => x.name && x.name !== 'video_models_list').map((x: any) => x.name), [], 'nothing asked of the real Magnific');
});

// ---------------------------------------------------------------- phase ي2 / ي3: the campaign's image tools (posts and carousels)
// (docs/superpowers/plans/2026-12-06-campaign-media-pass.md decisions 12+ — Safwat 6 Dec: «نفس المنطق بتاع الفيديوهات … البوستات و الكاروسيل»)
const imgSeed = (post: any, carousel: any = {}, settings: any[] = []) => { const s: any = structuredClone(MKT_SEED); const w = s.mkt_campaigns[0].state.w; Object.assign(w.media.post, post); Object.assign(w.media.carousel, carousel); s.mkt_campaigns[0].state.pieces[1].slides = [{ n: 1, idea: 'الغرزة' }, { n: 2, idea: 'القماش' }, { n: 3, idea: 'الكنبة' }]; s.settings = settings; return s; };
const imgBridge = (o: { running?: Set<string>; tools?: Record<string, (a: any) => unknown> } = {}) => {
  const running = o.running ?? new Set<string>(); let n = 0;
  const tools: Record<string, (a: any) => unknown> = {
    creations_request_upload: () => ({ url: 'https://put.test/tmp/1', path: 'tmp/1' }),
    creations_finalize_upload: (a) => ({ identifier: 'up-' + a.fileName.replace(/\W/g, '') }),
    simulate_cost: (a) => ({ credits: 60, payment: { userPayableCredits: a.arguments.references ? 55 : 50 } }),
    images_generate: () => ({ creations: [{ identifier: 'im-' + (++n) }] }),
    images_models_list: () => ({ structuredContent: { models: [] } }),
    creations_wait: (a) => ({ creations: a.identifiers.map((id: string) => ({ identifier: id, status: running.has(id) ? 'in_progress' : 'completed', url: running.has(id) ? null : 'https://pikaso.cdnpk.net/i/' + id + '.png' })) }),
    ...(o.tools || {}),
  };
  return { bridge: fakeBridge(tools), running };
};
const imgMount = (seed: any, o: { running?: Set<string>; replies?: unknown[]; env?: Record<string, string>; tools?: Record<string, (a: any) => unknown> } = {}) => {
  const B = imgBridge({ running: o.running, tools: o.tools }); const x = setup({ seed, storage: { ...MKT_FILES }, vault: { ...LINKED }, bridge: B.bridge, replies: o.replies ?? [], env: o.env ?? {} });
  (x.deps as any).providers = { openai: x.deps.provider, gemini: x.deps.provider };
  (x.deps as any).sleep = async () => {};
  (x.deps as any).fetch = (async (url: string) => (/pikaso\.cdnpk\.net/.test(url) || /woo\.test/.test(url) || /put\.test/.test(url) ? new Response(PNG as BlobPart, { status: 200, headers: { 'content-type': 'image/png' } }) : new Response('nope', { status: 404 }))) as any;
  runStart(x.deps);
  return { ...x, B };
};
const icall = (deps: any, action: string, extra: any = {}) => call(deps, { action, campaign_id: CMP, piece: 'P1', ...extra }, 'jwt-mkt');
const NB = 'imagen-nano-banana-2-1';

Deno.test('phase ي2: image_tools — the linked image tools (names only), the admin\'s default read against the catalog, the caps; marketing.create or the products pages (decision 5 of 2026-12-23)', async () => {
  const A = imgMount(imgSeed({}, {}, [{ section: 'ai', data: { image_campaign: { post: { type: 'text', tool: 'openai', model: 'gpt-image-2' }, carousel: { type: 'pano', tool: 'openai' } }, video_credits: { magnific: 3000 }, image_caps: { magnific: 500, higgsfield: 12.5 } } }]), { env: { OPENAI_API_KEY: 'sk-x' } });
  await A.db.from('ai_runs').insert({ created_by: U.mkt, action: 'image', source: 'video', tool: 'magnific', status: 'ok', credits: 1200, cost_usd: 0, created_at: NOW });
  assertEquals((await call(A.deps, { action: 'image_tools' }, 'jwt-view')).res.status, 401, 'view only (P) — no list');
  const im = await call(A.deps, { action: 'image_tools' }, 'jwt-imagine'); // 2026-12-23-imagine.md decision 35: «تخيّل» picks its tool — without the campaigns' spending or defaults
  assertEquals([im.res.status, im.body.linked.includes('openai'), im.body.caps, im.body.def, im.body.pdef], [200, true, null, null, null]);
  assertEquals((await call(A.deps, { action: 'image_tools' }, 'jwt-add')).res.status, 200, '2026-12-23-ai-models-live.md decision 5: the products pages pick their platform and model too');
  const t = await call(A.deps, { action: 'image_tools' }, 'jwt-mkt');
  assertEquals([t.res.status, t.body.linked], [200, ['magnific', 'space', 'magnific_api', 'openai']], 'decision 3 of 2026-12-23: the API key is a platform of its own');
  assertEquals(t.body.def, { post: { type: 'text', tool: 'openai', model: 'gpt-image-2', res: null }, carousel: null }, 'OpenAI makes no panorama — no default');
  assertEquals(t.body.caps.magnific, { cap: 500, used: 0 }, 'the images\' own cap (image_caps) — not the video\'s 3000, and a video clip\'s 1200 credits not counted');
  assertEquals(t.body.caps.higgsfield, { cap: 12.5, used: 0, unit: 'usd' });
  assertFalse(JSON.stringify(t.body).includes('sk-x'), 'never a key');
  assertEquals(t.body.pdef, null, 'no products default saved');
});

Deno.test('2026-12-23-ai-models-live.md decision 8: image_tools tells the products pages the admin\'s products default (settings «ai».image_products) read against the catalog — never the Space, a model the platform no longer has dropped', async () => {
  const cfgOf = (d: unknown) => imgMount(imgSeed({}, {}, [{ section: 'ai', data: { image_products: d } }]), { env: { OPENAI_API_KEY: 'sk-x' } });
  assertEquals((await call(cfgOf({ tool: 'openai', model: 'gpt-image-2' }).deps, { action: 'image_tools' }, 'jwt-add')).body.pdef, { tool: 'openai', model: 'gpt-image-2' }, 'a member who makes products reads it — the settings row is the admin\'s');
  assertEquals((await call(cfgOf({ tool: 'magnific_api', model: 'no-such-model' }).deps, { action: 'image_tools' }, 'jwt-add')).body.pdef, { tool: 'magnific_api', model: null }, 'a model gone: the platform kept, its first model on the page');
  assertEquals((await call(cfgOf({ tool: 'space', model: 'space' }).deps, { action: 'image_tools' }, 'jwt-add')).body.pdef, null, 'the Space is made on Magnific\'s own site — never a products default');
  assertEquals((await call(cfgOf({ tool: 'nope' }).deps, { action: 'image_tools' }, 'jwt-add')).body.pdef, null);
  assertEquals((await call(cfgOf('openai').deps, { action: 'image_tools' }, 'jwt-add')).body.pdef, null, 'not an object');
});

Deno.test('phase ي2: image_quote — the price from the tool before «ولّد»: Magnific\'s simulate_cost on its own arguments (the ratio of the piece, its resolution, the references), OpenAI\'s fixed $, the Space free; an old campaign = no tool', async () => {
  const A = imgMount(imgSeed({ tool: 'magnific', model: NB, res: '2k', type: 'ref' }, { tool: 'magnific', model: NB, type: 'pano' }));
  const q = await icall(A.deps, 'image_quote');
  assertEquals([q.res.status, q.body.tool, q.body.model, q.body.unit, q.body.amount], [200, 'magnific', NB, 'credits', 55], JSON.stringify(q.body));
  const sc = A.B.bridge.calls.find((c: any) => c.name === 'simulate_cost');
  assertEquals([sc.args.tool, sc.args.arguments.mode, sc.args.arguments.aspectRatio, sc.args.arguments.resolution, sc.args.arguments.references.length], ['images_generate', NB, '4:5', '2k', 3], JSON.stringify(sc.args));
  // a carousel's panorama: the cover and its 3 slides → the wide ratio nearest to 4 squares
  await call(A.deps, { action: 'image_quote', campaign_id: CMP, piece: 'C1', slide: -1, pano: true }, 'jwt-mkt');
  assertEquals(A.B.bridge.calls.filter((c: any) => c.name === 'simulate_cost').at(-1).args.arguments.aspectRatio, '4:1');
  const O = imgMount(imgSeed({ tool: 'openai', model: 'gpt-image-2', type: 'text' }), { env: { OPENAI_API_KEY: 'sk-x' } });
  assertEquals((await icall(O.deps, 'image_quote')).body, { result: 'ok', tool: 'openai', model: 'gpt-image-2', unit: 'usd', amount: 0.17 });
  assertEquals((await icall(imgMount(imgSeed({ tool: 'space', model: 'space' })).deps, 'image_quote')).body, { result: 'ok', tool: 'space', unit: 'free', amount: 0 });
  assertEquals((await icall(imgMount(imgSeed({})).deps, 'image_quote')).body, { result: 'ok', tool: null });
});

Deno.test('phase ي2: campaign on a tool — a piece\'s own tool over its media type\'s (its model one that makes the type), its $ on the AI cap, the words note of «تصميم بكلام»; the Space never by «ولّد»', async () => {
  const s = imgSeed({ tool: 'openai', model: 'gpt-image-2', type: 'text' }); s.mkt_campaigns[0].state.pieces[0].tool = 'gemini'; s.mkt_campaigns[0].state.pieces[0].model = 'gemini-2.5-flash-image';
  const A = imgMount(s, { env: { OPENAI_API_KEY: 'sk-x', GEMINI_API_KEY: 'g-x' }, replies: [{ images: [img()], credits: null }] });
  const r = await icall(A.deps, 'campaign');
  assertEquals([r.res.status, r.body.result, r.body.cost_usd], [200, 'ok', 0.13], JSON.stringify(r.body));
  assertEquals(A.asked[0].model, 'gemini-3-pro-image', 'the piece\'s tool; Nano Banana is not good at words — its Pro for «تصميم بكلام»');
  assert(A.asked[0].prompt.includes('written clearly and correctly in the image'), 'the words note');
  const run = A.db.rows('ai_runs').at(-1); assertEquals([run.status, run.model, run.output.provider], ['ok', 'gemini-3-pro-image', 'gemini']);
  assertEquals((await icall(imgMount(imgSeed({ tool: 'space', model: 'space' })).deps, 'campaign')).res.status, 409);
});

Deno.test('phase ي2 / ي3: Magnific on the account — its credits on its cap, a linked slide with the one before as its first reference; an image still running = pending, campaign_fetch brings it once (the member\'s own run)', async () => {
  const running = new Set<string>(['im-1']);
  const s = imgSeed({}, { tool: 'magnific', model: NB, type: 'chain' }); s.mkt_campaigns[0].state.pieces[1].img = CMP + '/gen-P1-old.png';
  const A = imgMount(s, { running });
  const r = await call(A.deps, { action: 'campaign', campaign_id: CMP, piece: 'C1', slide: 0 }, 'jwt-mkt');
  assertEquals([r.res.status, r.body.result, r.body.provider], [200, 'pending', 'magnific'], JSON.stringify(r.body));
  const gen = A.B.bridge.calls.find((c: any) => c.name === 'images_generate');
  assertEquals(gen.args.references[0].identifier, 'up-campaignref1png', 'the cover first — the chain');
  assertEquals(A.B.bridge.calls.filter((c: any) => c.name === 'creations_finalize_upload').length, 1, 'the cover only (the carousel has no files of its own)');
  assert(gen.args.prompt.includes('previous slide of this carousel'), 'the chain note');
  const run = A.db.rows('ai_runs').at(-1); assertEquals([run.status, run.tool, run.credits, run.output.ref], ['pending', 'magnific_img', 55, 'im-1'], 'on the images\' own key (never the video\'s magnific)'); // Magnific's own price with the reference
  assertEquals((await call(A.deps, { action: 'campaign_fetch', run_id: run.id }, 'jwt-admin')).res.status, 404, 'another member\'s run');
  assertEquals((await call(A.deps, { action: 'campaign_fetch', run_id: run.id }, 'jwt-mkt')).body.result, 'pending');
  running.delete('im-1');
  const f = await call(A.deps, { action: 'campaign_fetch', run_id: run.id }, 'jwt-mkt');
  assertEquals([f.res.status, f.body.result], [200, 'ok'], JSON.stringify(f.body));
  assert(f.body.path.startsWith(CMP + '/gen-C1-s1-') && A.storage['marketing/' + f.body.path], f.body.path);
  const kept = A.db.rows('ai_runs').find((x: any) => x.id === run.id); assertEquals([kept.tool, kept.output.provider], ['magnific_img', 'magnific']);
  const q2 = await call(A.deps, { action: 'image_quote', campaign_id: CMP, piece: 'C1', slide: 0 }, 'jwt-mkt'); assertEquals(q2.body.used, 55, 'this month\'s images');
  assertEquals((await call(A.deps, { action: 'campaign_fetch', run_id: run.id }, 'jwt-mkt')).res.status, 409, 'closed once kept');
});

// Safwat 12 Dec (the flows' test on the live site): «سلايدات منفصلة» — each slide alone: the cover is not its first reference (the
// server gave every slide the one before, whatever the type), no chain note, and Magnific's price counts no reference for it
Deno.test('Safwat 12 Dec: «سلايدات منفصلة» — a slide made alone (no previous slide as its reference, no chain note), priced without it', async () => {
  const s = imgSeed({}, { tool: 'magnific', model: NB, type: 'apart' }); s.mkt_campaigns[0].state.pieces[1].img = CMP + '/gen-P1-old.png';
  const A = imgMount(s);
  const q = await call(A.deps, { action: 'image_quote', campaign_id: CMP, piece: 'C1', slide: 0 }, 'jwt-mkt');
  assertEquals([q.res.status, q.body.amount], [200, 50], 'no reference counted in the price — ' + JSON.stringify(q.body));
  const r = await call(A.deps, { action: 'campaign', campaign_id: CMP, piece: 'C1', slide: 0 }, 'jwt-mkt');
  assertEquals([r.res.status, r.body.result], [200, 'ok'], JSON.stringify(r.body));
  const gen = A.B.bridge.calls.find((c: any) => c.name === 'images_generate');
  assertFalse(!!gen.args.references, 'no previous slide sent — ' + JSON.stringify(gen.args.references));
  assertFalse(gen.args.prompt.includes('previous slide of this carousel'), 'no chain note');
  assertEquals(A.B.bridge.calls.filter((c: any) => c.name === 'creations_finalize_upload').length, 0, 'the cover never uploaded');
});

Deno.test('phase ي3: a carousel\'s panorama — one wide image on the cover (gen-…-pano…), its ratio for the cover and the slides; refused on a carousel not of that type', async () => {
  const A = imgMount(imgSeed({}, { tool: 'magnific', model: NB, type: 'pano' }));
  const r = await call(A.deps, { action: 'campaign', campaign_id: CMP, piece: 'C1', slide: -1, pano: true }, 'jwt-mkt');
  assertEquals([r.res.status, r.body.result], [200, 'ok'], JSON.stringify(r.body));
  assert(/\/gen-C1-pano/.test(r.body.path), r.body.path);
  const gen = A.B.bridge.calls.find((c: any) => c.name === 'images_generate');
  assertEquals(gen.args.aspectRatio, '4:1'); assert(gen.args.prompt.includes('cut into 4 equal side-by-side slides'), gen.args.prompt.slice(-300));
  // Safwat 14 Dec (the real run): where the cuts fall, and the words and the product whole inside the cover's slide (the leftmost 25%)
  assert(gen.args.prompt.includes('the cuts at exactly 25%, 50%, 75% of the width') && gen.args.prompt.includes('the leftmost 25% of the width (the carousel\'s cover)'), gen.args.prompt.slice(-700));
  assert(/every word \(the headline, the subheadline, the badge\) sits fully inside it/.test(gen.args.prompt) && /the product is shown whole inside it/.test(gen.args.prompt) && /never a word, a letter or the product split/.test(gen.args.prompt));
  const B = imgMount(imgSeed({}, { tool: 'magnific', model: NB, type: 'apart' }));
  await call(B.deps, { action: 'campaign', campaign_id: CMP, piece: 'C1', slide: -1, pano: true }, 'jwt-mkt');
  const g2 = B.B.bridge.calls.find((c: any) => c.name === 'images_generate'); assertEquals(g2.args.aspectRatio, '1:1', 'not a panorama type: the cover alone');
});

Deno.test('phase ي2: a test campaign — the image on the test tools in their shapes, nothing real asked, no credit, test: true', async () => {
  const s = imgSeed({ tool: 'magnific', model: NB, type: 'ref' }); s.mkt_campaigns[0].test_used = false; s.mkt_campaigns[0].state.test = true;
  const A = imgMount(s);
  // Safwat 7 Dec: the price is Magnific's own (simulate_cost — a read, never a charge), the image made by the test tools
  const q = await icall(A.deps, 'image_quote'); assertEquals([q.res.status, q.body.test, q.body.amount], [200, true, 55], JSON.stringify(q.body));
  const r = await icall(A.deps, 'campaign'); assertEquals([r.res.status, r.body.test, r.body.credits], [200, true, 0], JSON.stringify(r.body));
  assertEquals([...new Set(A.B.bridge.calls.filter((c: any) => c.name && c.name !== 'images_models_list').map((c: any) => c.name))], ['simulate_cost'], 'only the price asked of the real Magnific');
  assert(A.db.rows('ai_runs').every((x: any) => Number(x.credits) === 0 && !x.tool));
});

Deno.test('phase ي2 (security review): Higgsfield with no price holds its reserve on its cap (never 0); campaign_fetch decides test mode by the run, not by a campaign id', async () => {
  const s = imgSeed({ tool: 'higgsfield', model: 'higgsfield-ai/soul/v2/standard', type: 'text' }, {}, [{ section: 'ai', data: { image_caps: { higgsfield: 0.2 }, video_usd: { higgsfield: 100 } } }]);
  const A = imgMount(s, { env: { HIGGSFIELD_API_KEY: 'hf_key_0123456789' } });
  (A.deps as any).higgsfield = { estimate: async () => { throw new Error('no estimate for images'); }, submit: async () => 'req-1', status: async () => ({ done: false }), download: async () => ({ bytes: PNG, mime: 'image/png' }), upload: async () => 'https://d8j0ntlcm91z4.cloudfront.net/x.png' };
  const q = await icall(A.deps, 'image_quote'); assertEquals([q.body.amount, q.body.upto], [0.3, true]);
  const r = await icall(A.deps, 'campaign'); assertEquals([r.res.status, r.body.error, r.body.provider], [402, 'credit_cap', 'higgsfield'], 'the images\' cap ($0.20) stops a run its reserve ($0.30) would pass — the video\'s $100 is not the images\'');
  // a real (not test) pending run fetched while naming a test campaign: still on the real tools
  const running = new Set<string>(['im-1']); const s2 = imgSeed({ tool: 'magnific', model: NB, type: 'ref' }); const B = imgMount(s2, { running });
  const p = await icall(B.deps, 'campaign'); assertEquals(p.body.result, 'pending');
  const run = B.db.rows('ai_runs').at(-1); assertEquals(run.output.test, undefined);
  await B.db.from('mkt_campaigns').update({ state: { ...s2.mkt_campaigns[0].state, test: true } }).eq('id', CMP);
  running.delete('im-1');
  const f = await call(B.deps, { action: 'campaign_fetch', run_id: run.id, campaign_id: CMP }, 'jwt-mkt');
  assertEquals([f.body.result, f.body.test], ['ok', undefined]);
  assert(B.B.bridge.calls.some((c: any) => c.name === 'creations_wait' && c.accessToken === 'at-1'), 'the real bridge asked');
});

Deno.test('Safwat 7 Dec: «تعديل» on a piece of a campaign tool = that tool — the image its one reference, the edit note, a refs model of the tool, priced with edit: true, on the images\' own cap; the Space and an old campaign on the image API', async () => {
  const s = imgSeed({ tool: 'magnific', model: NB, type: 'ref' }); s.mkt_campaigns[0].state.pieces[0].img = CMP + '/gen-P1-old.png';
  const A = imgMount(s);
  const q = await icall(A.deps, 'image_quote', { edit: true });
  assertEquals([q.res.status, q.body.tool, q.body.amount], [200, 'magnific', 55], JSON.stringify(q.body));
  assertEquals(A.B.bridge.calls.filter((c: any) => c.name === 'simulate_cost').at(-1).args.arguments.references.length, 1, 'the image being edited — its one reference');
  const r = await icall(A.deps, 'campaign_edit', { note: 'خلي المخدة بيج', pins: [{ x: 40, y: 40, text: 'الزرار هنا' }] });
  assertEquals([r.res.status, r.body.result], [200, 'ok'], JSON.stringify(r.body));
  assert(/\/edit-P1-/.test(r.body.path), r.body.path);
  const gen = A.B.bridge.calls.find((c: any) => c.name === 'images_generate');
  assertEquals(gen.args.references.length, 1); assert(gen.args.prompt.includes('the image being edited'), 'the edit note');
  assertFalse(A.asked.length > 0, 'the image API never asked');
  const run = A.db.rows('ai_runs').at(-1); assertEquals([run.tool, run.label], ['magnific_img', 'بوست 1 · تعديل']);
  // an old campaign (no tool): the image API's edit as before
  const O = setup({ seed: (() => { const x: any = structuredClone(MKT_SEED); x.mkt_campaigns[0].state.pieces[0].img = CMP + '/gen-P1-old.png'; return x; })(), storage: { ...MKT_FILES }, replies: [{ images: [img()], credits: 60 }] });
  const o = await call(O.deps, { action: 'campaign_edit', campaign_id: CMP, piece: 'P1', note: 'بيج' }, 'jwt-mkt');
  assertEquals([o.res.status, O.asked.length], [200, 1], JSON.stringify(o.body));
});

// Safwat 12 Dec (the flows' test on the live site — «جرّب الأنواع كلها»): a carousel cover's «تعديل» from «المراجعة» went out on the seed's
// first model (imagen-nano-banana-2-1) while the campaign's was the account's live «Nano Banana 3» — campaign_edit read no live list.
// The live list stays the seed's models and one more (the catalog is one module: later tests still find the seed's)
Deno.test('Safwat 12 Dec: «تعديل» reads Magnific\'s live list too — the piece\'s own live model, never the list\'s first; a model the list does not hold = 409 model_gone, nothing priced or made', async () => {
  const IT = (globalThis as any).IBImageTools; const seedModels = IT.TOOLS.find((t: any) => t.id === 'magnific').models;
  const NB3 = { ...seedModels[0], id: 'imagen-nano-banana-3', name: 'Google Nano Banana 3' };
  const live = (s: any) => { s.sync_state = [...(s.sync_state || []), { key: 'magnific_image_models', value: { at: NOW, models: [...seedModels, NB3] }, updated_at: NOW }]; s.mkt_campaigns[0].state.pieces[0].img = CMP + '/gen-P1-old.png'; return s; };
  const A = imgMount(live(imgSeed({ tool: 'magnific', model: NB3.id, type: 'ref' })));
  const r = await icall(A.deps, 'campaign_edit', { note: 'خلي الإضاءة أدفى' });
  assertEquals([r.res.status, r.body.result], [200, 'ok'], JSON.stringify(r.body));
  assertEquals(A.B.bridge.calls.find((c: any) => c.name === 'images_generate').args.mode, NB3.id, 'the piece\'s own model, not the list\'s first');
  assertEquals(A.db.rows('ai_runs').at(-1).model, NB3.id);
  // a model the tool's list does not hold now: said, never another model made in its place
  const G = imgMount(live(imgSeed({ tool: 'magnific', model: 'imagen-gone-9', type: 'ref' })));
  for (const a of ['image_quote', 'campaign', 'campaign_edit']) {
    const x = await icall(G.deps, a, a === 'campaign_edit' ? { note: 'بيج' } : {});
    assertEquals([x.res.status, x.body.error, x.body.tool], [409, 'model_gone', 'magnific'], a + ' ' + JSON.stringify(x.body));
  }
  assertEquals(G.B.bridge.calls.filter((c: any) => c.name === 'images_generate' || c.name === 'simulate_cost').length, 0, 'nothing priced or made');
  assertFalse(G.asked.length > 0, 'the image API never asked in its place');
});

Deno.test('Safwat 7 Dec («انا مختار هيكسفيلد ليه بتولد من ماجنفيك»): a video\'s scene frame on the image side of its video tool — Higgsfield\'s video = a Higgsfield image at the video\'s ratio, Magnific\'s = the linked account\'s images; the Space = the old path', async () => {
  // Safwat 27 Dec: the frames' model is the one picked (w.media.video.frame) — none picked = 409 frame_model, never the list's first
  const FRAME: Record<string, any> = { higgsfield: { tool: 'higgsfield', model: 'marketing-studio/image' }, magnific: { tool: 'magnific', model: 'imagen-nano-banana-2-1' } };
  const none = structuredClone(VID_SEED) as any; Object.assign(none.mkt_campaigns[0].state.w.media, { video: { ...none.mkt_campaigns[0].state.w.media.video, tool: 'higgsfield' }, post: {} });
  const N = imgMount(none, { env: { HIGGSFIELD_API_KEY: 'hf_key_0123456789' } });
  for (const action of ['image_quote', 'campaign']) { const r = await call(N.deps, { action, campaign_id: CMP, piece: 'V1', slide: 0, size: '1080x1920t' }, 'jwt-mkt'); assertEquals([r.res.status, r.body.error], [409, 'frame_model'], action + ' ' + JSON.stringify(r.body)); }
  assertEquals([N.asked.length, N.db.rows('ai_runs').length], [0, 0], 'nothing asked, nothing reserved');
  // a frame model not in the tool's catalog (the page's state) = 409 model_gone, nothing estimated or submitted (security review 27 Dec)
  const gone = structuredClone(none) as any; gone.mkt_campaigns[0].state.w.media.video.frame = { tool: 'higgsfield', model: 'gone/model' };
  const G = imgMount(gone, { env: { HIGGSFIELD_API_KEY: 'hf_key_0123456789' } }); let est = 0;
  (G.deps as any).higgsfield = { estimate: async () => { est++; return 0.04; }, submit: async () => { est++; return 'x'; }, status: async () => ({ done: false }) };
  for (const action of ['image_quote', 'campaign']) { const r = await call(G.deps, { action, campaign_id: CMP, piece: 'V1', slide: 0, size: '1080x1920t' }, 'jwt-mkt'); assertEquals([r.res.status, r.body.error], [409, 'model_gone'], action + ' ' + JSON.stringify(r.body)); }
  assertEquals([est, G.db.rows('ai_runs').length], [0, 0], 'nothing estimated, submitted or reserved');
  const vidImg = (tool: string) => { const s: any = structuredClone(VID_SEED); Object.assign(s.mkt_campaigns[0].state.w.media, { video: { ...s.mkt_campaigns[0].state.w.media.video, tool, frame: FRAME[tool] }, post: {} }); s.settings = [{ section: 'ai', data: { image_caps: { higgsfield: 50 } } }]; return s; };
  const H = imgMount(vidImg('higgsfield'), { env: { HIGGSFIELD_API_KEY: 'hf_key_0123456789' } });
  const sent: any[] = [];
  (H.deps as any).higgsfield = { estimate: async () => 0.04, submit: async (m: string, b: any) => { sent.push({ m, b }); return 'req-1'; }, status: async () => ({ done: true, url: 'https://d8j0ntlcm91z4.cloudfront.net/out.png' }), download: async () => ({ bytes: PNG, mime: 'image/png' }), upload: async () => 'https://d8j0ntlcm91z4.cloudfront.net/x.png' };
  const q = await call(H.deps, { action: 'image_quote', campaign_id: CMP, piece: 'V1', slide: 0 }, 'jwt-mkt');
  assertEquals([q.res.status, q.body.tool, q.body.unit], [200, 'higgsfield', 'usd'], JSON.stringify(q.body));
  const r = await call(H.deps, { action: 'campaign', campaign_id: CMP, piece: 'V1', slide: 0, size: '1080x1920t' }, 'jwt-mkt');
  assert(r.res.status === 200 && sent.length === 1, JSON.stringify(r.body));
  assertEquals(sent[0].b.aspect_ratio, '9:16', 'the video\'s ratio');
  assertEquals(H.asked.length, 0, 'never the old image API');
  assertEquals(H.B.bridge.calls.filter((c: any) => c.name === 'images_generate').length, 0, 'never Magnific');
  // Magnific's video: the frame on the linked account's images
  const M = imgMount(vidImg('magnific'));
  const mq = await call(M.deps, { action: 'image_quote', campaign_id: CMP, piece: 'V1', slide: 0 }, 'jwt-mkt'); assertEquals(mq.body.tool, 'magnific');
  const mr = await call(M.deps, { action: 'campaign', campaign_id: CMP, piece: 'V1', slide: 1, size: '1080x1920t' }, 'jwt-mkt');
  assertEquals([mr.res.status, mr.body.result], [200, 'ok'], JSON.stringify(mr.body));
  assertEquals(M.B.bridge.calls.find((c: any) => c.name === 'images_generate').args.aspectRatio, '9:16');
  // the Space: no image tool of its own — the old path, as before
  assertEquals((await call(imgMount(vidImg('space')).deps, { action: 'image_quote', campaign_id: CMP, piece: 'V1', slide: 0 }, 'jwt-mkt')).body, { result: 'ok', tool: null });
});

// Safwat 12 Dec (the type × tool test on the live site — the plan's decision 50): a video on the Space has its frames made there with
// it — the image API refuses them (409 space: «ولّد» had made them on its credits, then the Space made them again); a send takes what is
// still missing — a scene with its frame and no clip goes with that frame (a creation on the clip's first frame, no image back over it) —,
// everything again when nothing is; «مشاهد متصلة» end on the next scene's start made in the same flow
Deno.test('Safwat 12 Dec — a Space video: its frames refused on the image API; a send takes what is missing (a kept frame is the clip\'s start); linked scenes chained in the flow', async () => {
  const vidSpace = (type: string) => { const s: any = structuredClone(VID_SEED); Object.assign(s.mkt_campaigns[0].state.w.media.video, { tool: 'space', type }); s.mkt_campaigns[0].state.w.media.post = {}; return s; };
  // 1) a scene's frame and its end frame: 409 space — the image API never asked, nothing reserved
  const A = imgMount(vidSpace('chain'));
  for (const extra of [{}, { end: true }]) {
    const r = await call(A.deps, { action: 'campaign', campaign_id: CMP, piece: 'V1', slide: 0, size: '1080x1920t', ...extra }, 'jwt-mkt');
    assertEquals([r.res.status, r.body.error], [409, 'space'], JSON.stringify(r.body));
  }
  assertEquals([A.asked.length, A.db.rows('ai_runs').length], [0, 0], 'nothing asked, nothing reserved');
  // 2) a test campaign (what goes is recorded): both scenes have their frames and no clip → each goes for its clip alone, its frame
  // kept (no image back over it); the clips on their way and every frame there = nothing missing = a new round, frames and clips
  const s2 = vidSpace('apart'); s2.mkt_campaigns[0].state.test = true;
  const S = setup({ seed: s2, storage: { ...VID_FILES }, vault: { ...LINKED }, bridge: videoBridge().bridge }); runStart(S.deps);
  const rec = () => S.db.rows('settings').find((x: any) => x.section === 'magnific').data.campaigns[CMP];
  const a1 = await call(S.deps, { action: 'bridge_campaign', campaign_id: CMP }, 'jwt-mkt');
  assertEquals([a1.res.status, a1.body.targets, a1.body.images, a1.body.videos], [200, 2, 0, 2], JSON.stringify(a1.body));
  assertEquals(rec().wanted.map((w: any) => [w.slide, w.keep === true]), [[0, true], [1, true]]);
  const f1 = await call(S.deps, { action: 'bridge_campaign_fetch', campaign_id: CMP }, 'jwt-mkt');
  assertEquals([f1.body.placed.length, f1.body.clips.length], [0, 2], 'the frames kept, a clip each: ' + JSON.stringify(f1.body));
  const a2 = await call(S.deps, { action: 'bridge_campaign', campaign_id: CMP }, 'jwt-mkt');
  assertEquals([a2.body.targets, a2.body.images, a2.body.videos], [2, 2, 2], 'a new round: ' + JSON.stringify(a2.body));
  assertEquals(rec().wanted.map((w: any) => w.keep === true), [false, false]);
  // 3) a post on the Space with no image beside a video whose clips are there: the post alone; then the post made and one clip failed:
  // that scene alone, for its clip with its frame
  const s3 = vidSpace('apart'); s3.mkt_campaigns[0].state.test = true; s3.mkt_campaigns[0].state.w.media.post = { model: 'space' }; s3.mkt_campaigns[0].state.pieces[1].idea = 'المخدة على الكنبة';
  s3.mkt_video_jobs = [{ id: 1, campaign_id: CMP, piece: 'V1', kind: 'clip', scene: 0, status: 'done' }, { id: 2, campaign_id: CMP, piece: 'V1', kind: 'clip', scene: 1, status: 'done' }];
  const T = setup({ seed: s3, storage: { ...VID_FILES }, vault: { ...LINKED }, bridge: videoBridge().bridge }); runStart(T.deps);
  const b1 = await call(T.deps, { action: 'bridge_campaign', campaign_id: CMP }, 'jwt-mkt');
  assertEquals([b1.body.targets, b1.body.images, b1.body.videos], [1, 1, 0], JSON.stringify(b1.body));
  const s4 = structuredClone(s3); s4.mkt_video_jobs[1].status = 'failed'; s4.mkt_campaigns[0].state.pieces[1].img = CMP + '/gen-V1-s1-a.png';
  const T4 = setup({ seed: s4, storage: { ...VID_FILES }, vault: { ...LINKED }, bridge: videoBridge().bridge }); runStart(T4.deps);
  const b2 = await call(T4.deps, { action: 'bridge_campaign', campaign_id: CMP }, 'jwt-mkt');
  assertEquals([b2.body.targets, b2.body.images, b2.body.videos], [1, 0, 1], JSON.stringify(b2.body));
  // 4) the real flow, «مشاهد متصلة» with no frame yet: a generator a scene, and each clip ends on the next scene's generator (the last on
  // its start alone); a scene with its frame and no clip: that frame up to the project as the clip's start — no generator for it
  const lst: any = cstate52(); lst.w.media = { video: { tool: 'space', type: 'chain', use: [], ref: [] } };
  lst.pieces = [{ id: 'V1', kind: 'فيديو', n: 1, size: '9:16', model: 'bytedance-seedance-pro-2.5', dur: 15, idea: 'ريل الكنبة', scenes: [{ n: 1, d: 5, idea: 'من بعيد' }, { n: 2, d: 5, idea: 'قريب' }, { n: 3, d: 5, idea: 'التفصيلة' }] }];
  const flowOf = async (state: any, jobs: any[] = []) => { const F = flowBridge(); const ups = campaignBridge(F);
    const L = setup({ seed: { ...MKT_SEED, mkt_campaigns: [{ id: CMP, name: 'متصلة', state, archived_at: null }], mkt_video_jobs: jobs }, storage: { ...MKT_FILES, ...VID_FILES }, vault: { ...LINKED }, bridge: F.bridge });
    return { F, ups, L, r: await call(L.deps, { action: 'bridge_campaign', campaign_id: CMP }, 'jwt-mkt') }; };
  const C = await flowOf(lst);
  assertEquals([C.r.res.status, C.r.body.targets, C.r.body.images, C.r.body.videos], [200, 3, 3, 3], JSON.stringify(C.r.body));
  const igs = C.F.created.filter((n) => n.nodeType === 'image-generator'); const vgs = C.F.created.filter((n) => n.nodeType === 'video-generator');
  const ends = (F: any, from: any[]) => F.connections.filter((c: any) => c.targetPort === 'last-frame').map((c: any) => [from.findIndex((g: any) => g.nodeId === c.sourceElementId), vgs2(F).findIndex((v: any) => v.nodeId === c.targetElementId)]);
  const vgs2 = (F: any) => F.created.filter((n: any) => n.nodeType === 'video-generator');
  assertEquals([igs.length, vgs.length], [3, 3]);
  assertEquals(ends(C.F, igs), [[1, 0], [2, 1]], 'scene 1 ends on scene 2\'s start, scene 2 on scene 3\'s, the last on its start alone');
  // scene 1 made with its clip there, scenes 2 and 3 with their frames and no clip: 2 and 3 go with their frames kept, 2 ends on 3's frame
  const kst = structuredClone(lst); kst.pieces[0].scenes.forEach((x: any, k: number) => { x.img = CMP + '/gen-V1-s' + Math.min(k + 1, 2) + '-a.png'; });
  const K2 = await flowOf(kst, [{ id: 1, campaign_id: CMP, piece: 'V1', kind: 'clip', scene: 0, status: 'done' }]);
  assertEquals([K2.r.body.targets, K2.r.body.images, K2.r.body.videos], [2, 0, 2], JSON.stringify(K2.r.body));
  assertEquals(K2.F.created.filter((n) => n.nodeType === 'image-generator').length, 0, 'no new image over the frames');
  const kept = K2.F.created.filter((n) => n.nodeType === 'creation' && String(n.name).endsWith('— الصورة'));
  assertEquals(kept.length, 2);
  assertEquals(K2.F.connections.filter((c: any) => c.targetPort === 'first-frame').map((c: any) => kept.findIndex((n: any) => n.nodeId === c.sourceElementId)), [0, 1], 'each clip starts on its own frame');
  assertEquals(ends(K2.F, kept), [[1, 0]], 'scene 2 ends on scene 3\'s frame');
  const krec = K2.L.db.rows('settings').find((x: any) => x.section === 'magnific').data.campaigns[CMP];
  assertEquals(krec.gens.map((g: any) => [g.key, typeof g.out, typeof g.vout]), [['V1:1', 'undefined', 'string'], ['V1:2', 'undefined', 'string']], 'nothing to fetch but the clips');
  // scene 2's clip alone again (1 and 3 have theirs), no end frame on file: it ends on scene 3's own frame (the same picture by the rule)
  const k3 = structuredClone(lst); k3.pieces[0].scenes.forEach((x: any, k: number) => { x.img = CMP + '/gen-V1-s' + (k === 2 ? 2 : 1) + '-a.png'; });
  const K3 = await flowOf(k3, [{ id: 1, campaign_id: CMP, piece: 'V1', kind: 'clip', scene: 0, status: 'done' }, { id: 2, campaign_id: CMP, piece: 'V1', kind: 'clip', scene: 2, status: 'done' }]);
  assertEquals([K3.r.body.targets, K3.r.body.images, K3.r.body.videos], [1, 0, 1], JSON.stringify(K3.r.body));
  const cr = (F: any, ref: string) => F.created.find((n: any) => n.nodeType === 'creation' && n.data.creationIdentifier === ref);
  const endOf = K3.F.connections.find((c: any) => c.targetPort === 'last-frame');
  assertEquals([cr(K3.F, 'CR1').name.endsWith('— الصورة'), endOf && endOf.sourceElementId === cr(K3.F, 'CR2').nodeId], [true, true], 'its frame on first-frame, scene 3\'s frame on last-frame');
  assert(K3.ups.map((u: any) => String(u.url)).some((u: string) => u.includes('gen-V1-s2-a.png')), 'scene 3\'s frame went up');
});

// Safwat 7 Dec («عايز اكلم الفلو من غير مشاكل» · «متسخدمش ماجنفيك»): Higgsfield's /estimate answered with its published rates for
// Seedance (a description, not a number) and the clip's price failed; and a Higgsfield video was put together on Magnific
Deno.test('Safwat 7 Dec: Higgsfield\'s price from both of its answers (the price itself · the rates a second by resolution, sound, or a table); a token-metered model or a rate that does not match = no price (nothing made)', async () => {
  const SD = 'Standard self-serve rates in USD per video second: 480p: $0.1177; 720p: $0.2647; 1080p: $0.6518. Total price = selected rate × output duration in seconds.';
  const K3 = 'Standard self-serve rates in USD per second of output video at 1080p: audio off (sound=off): $0.0962; audio on (sound=on): $0.1443. Total price = selected rate × output duration in seconds.';
  const K25 = 'Standard self-serve rates in USD per video second: 1080p: $0.0525. Total price = selected rate × output duration in seconds.';
  const PX = 'Standard self-serve rates in USD per second of output video, before applicable customer discounts:\n\n| Resolution | Audio off | Audio on |\n| --- | --- | --- |\n| 360p | $0.025 | $0.035 |\n| 720p | $0.045 | $0.060 |\n| 1080p | $0.090 | $0.115 |\n\nAudio is selected with generate_audio.';
  const TOK = 'Token-metered pricing. Billable video tokens = ceil(...). At 480p or 720p, each 1,000 video tokens cost $0.0214. Prices per output second in the pricing API are estimates.';
  const d = (t: string) => ({ type: 'description', pricing_description: t });
  const near = (x: number | null, y: number) => assert(x != null && Math.abs(x - y) < 1e-9, String(x) + ' ≠ ' + y);
  assertEquals(hfPrice({ type: 'estimate', credits: '10.400', usd: '0.650', discount: null }, { duration: 5 }), 0.65);
  assertEquals(hfPrice({ usd: '0.094' }, {}), 0.094, 'the shape of the docs');
  near(hfPrice(d(SD), { duration: 5, resolution: '720p', generate_audio: true }), 0.2647 * 5);
  near(hfPrice(d(SD), { duration: 10, resolution: '480p' }), 0.1177 * 10);
  near(hfPrice(d(K3), { duration: 5, sound: 'on' }), 0.1443 * 5); near(hfPrice(d(K3), { duration: 5, sound: 'off' }), 0.0962 * 5);
  near(hfPrice(d(K25), { duration: 10 }), 0.0525 * 10);
  // Seedance 2.5's reference model (read 12 Dec): a rate line without a video sent and a higher one with — the request's own kind
  const SR = 'Standard self-serve rates in USD per second of generated video.\n\n- Without video input: 480p: $0.1177; 720p: $0.2647; 1080p: $0.6518.\n- With video input: 480p: $0.1387; 720p: $0.3264; 1080p: $0.7858.\n\nTotal price = selected rate × output duration in seconds.';
  near(hfPrice(d(SR), { duration: 10, resolution: '720p', image_urls: ['https://x/a.jpg'] }), 0.2647 * 10);
  near(hfPrice(d(SR), { duration: 10, resolution: '1080p', video_urls: ['https://x/v.mp4'] }), 0.7858 * 10);
  near(hfPrice(d(SR), { duration: 5, resolution: '720p', video_url: 'https://x/v.mp4' }), 0.3264 * 5);
  near(hfPrice(d(PX), { duration: 5, resolution: '720p', generate_audio: true }), 0.06 * 5); near(hfPrice(d(PX), { duration: 4, resolution: '1080p', generate_audio: false }), 0.09 * 4);
  // Safwat 14 Dec (a real «فيديو كامل» refused «no price»): MiniMax H3's reference model, read on the live key — «per generated
  // second», a rate with no colon, and the reference images over the five included
  const MR = '2K output costs $0.13 per generated second. The first five reference images are included; each additional reference image costs $0.08. Rates shown are before any applicable customer discount.';
  near(hfPrice(d(MR), { duration: 15, resolution: '2K', image_urls: ['a', 'b', 'c'] }), 0.13 * 15);
  near(hfPrice(d(MR), { duration: 10, resolution: '2K', image_urls: Array(7).fill('https://x/r.png') }), 0.13 * 10 + 2 * 0.08);
  assertEquals(hfPrice(d('2K output costs $0.13 per generated second. Each additional reference image costs $0.08.'), { duration: 5, resolution: '2K', image_urls: ['a'] }), null, 'an extra charge it cannot read whole = no price');
  for (const [j, i] of [[d(TOK), { duration: 5, resolution: '720p' }], [d(SD), { resolution: '720p' }], [d(SD), { duration: 5, resolution: '4k' }], [d('a nice video'), { duration: 5 }], [{ type: 'estimate', usd: 'x' }, {}], [null, {}]] as [any, any][]) assertEquals(hfPrice(j, i), null, JSON.stringify(j));
  // the provider: the price a second × the seconds, rounded up to the cent; no price = ProviderError «price»
  const fetchOf = (body: unknown) => (async () => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } })) as typeof fetch;
  const env = { HIGGSFIELD_API_KEY: 'hf_key_0123456789:secret' };
  assertEquals(await higgsfieldEstimate(env, 'bytedance/seedance-2.5/image-to-video', { duration: 5, resolution: '720p' }, fetchOf(d(SD))), 1.33);
  assertEquals(await higgsfieldEstimate(env, 'minimax/h3/reference-to-video', { duration: 15, resolution: '2K', image_urls: ['a', 'b', 'c'] }, fetchOf(d(MR))), 1.95);
  let why = ''; try { await higgsfieldEstimate(env, 'higgsfield/cinema-studio/4.0', { duration: 5, resolution: '720p' }, fetchOf(d(TOK))); } catch (e) { why = e instanceof ProviderError ? String(e.detail) : 'other'; }
  assertEquals(why, 'price');
});

Deno.test('Safwat 12 Dec: a «فيديو كامل» clip of 13 MB (over the image reader\'s 12) — «خلّص الفيديو» = the clip is the video (its file not read), the poll then has it; two clips over 12 MB each are cut by the video reader', async () => {
  const sd: any = structuredClone(VID_SEED); const st = sd.mkt_campaigns[0].state; const mv = st.w.media.video;
  Object.assign(mv, { tool: 'higgsfield', voice: 'native', type: 'full', way: 'refimg', model: 'bytedance/seedance-2.5/reference-to-video' });
  Object.assign(st.pieces[0], { method: 'full', model: 'bytedance/seedance-2.5/reference-to-video', board: { ok: true }, music: { src: 'library', type: 'شرقي حديث' } });
  const BIG = CMP + '/vid-V1-all-big.mp4'; const fat = new Uint8Array(13_000_000);
  const x = setup({ vault: { ...LINKED }, bridge: videoBridge().bridge, seed: sd, storage: { ...VID_FILES, ['marketing/' + BIG]: fat }, env: { HIGGSFIELD_API_KEY: 'hf_key_0123456789' } });
  await x.deps.db.from('mkt_video_jobs').insert({ campaign_id: CMP, piece: 'V1', kind: 'clip', scene: null, status: 'done', path: BIG, bytes: fat.length, created_by: U.mkt, created_at: NOW, updated_at: NOW, done_at: NOW, data: { provider: 'higgsfield' } });
  const pl0 = await vcall(x.deps, 'video_poll'); assertEquals([pl0.body.jobs.length, pl0.body.final], [1, null], 'made, not finished yet');
  const asm = await vcall(x.deps, 'video_assemble'); assertEquals(asm.res.status, 200, JSON.stringify(asm.body));
  assertEquals([asm.res.status, asm.body.job.kind, asm.body.job.status, asm.body.job.path, asm.body.job.bytes, asm.body.job.data.local, asm.body.job.data.chain], [200, 'assemble', 'done', BIG, 13_000_000, true, []], JSON.stringify(asm.body));
  assertEquals((await vcall(x.deps, 'video_poll')).body.final.path, BIG);
  // two scenes of 12.5 MB each (a valid MP4 with a free box after it): read by the video reader, cut on our server
  const pad = (b: Uint8Array) => { const n = 12_500_000; const box = new Uint8Array(n); new DataView(box.buffer).setUint32(0, n); box.set([102, 114, 101, 101], 4); const o = new Uint8Array(b.length + n); o.set(b); o.set(box, b.length); return o; };
  const A = pad(await Deno.readFile(new URL('../../../tests/fixtures/mp4/a.mp4', import.meta.url))); const B = pad(await Deno.readFile(new URL('../../../tests/fixtures/mp4/b.mp4', import.meta.url)));
  const s2: any = structuredClone(VID_SEED); Object.assign(s2.mkt_campaigns[0].state.w.media.video, { tool: 'higgsfield', voice: 'native' }); s2.mkt_campaigns[0].state.pieces[0].model = 'bytedance/seedance-2.5/image-to-video';
  const S1 = CMP + '/vid-V1-s1-big.mp4'; const S2 = CMP + '/vid-V1-s2-big.mp4';
  const y = setup({ vault: { ...LINKED }, bridge: videoBridge().bridge, seed: s2, storage: { ...VID_FILES, ['marketing/' + S1]: A, ['marketing/' + S2]: B }, env: { HIGGSFIELD_API_KEY: 'hf_key_0123456789' } });
  for (const [k, path, f] of [[0, S1, A], [1, S2, B]] as const) await y.deps.db.from('mkt_video_jobs').insert({ campaign_id: CMP, piece: 'V1', kind: 'clip', scene: k, status: 'done', path, bytes: f.length, created_by: U.mkt, created_at: NOW, updated_at: NOW, done_at: NOW, data: { provider: 'higgsfield' } });
  const cut = await vcall(y.deps, 'video_assemble');
  assertEquals([cut.res.status, cut.body.job.status, cut.body.job.data.chain, cut.body.job.bytes], [200, 'done', ['concat'], concatMp4([A, B], { sound: false }).length], JSON.stringify(cut.body)); // Safwat 14 Dec: no clip's own sound
});
Deno.test('Safwat 7 Dec: a Higgsfield video put together on our own server — the clips kept here only (no Magnific), the cut a remux of their files as the final video; music over it = the clips go up to Magnific then; a clip that is no MP4 = 502 why concat; a model Higgsfield gives no price for = 502 why price', async () => {
  const A_MP4 = await Deno.readFile(new URL('../../../tests/fixtures/mp4/a.mp4', import.meta.url));
  const B_MP4 = await Deno.readFile(new URL('../../../tests/fixtures/mp4/b.mp4', import.meta.url));
  const mk = (files: Uint8Array[], estimate: () => Promise<number> = async () => 0.5) => {
    const sd: any = structuredClone(VID_SEED); const mv = sd.mkt_campaigns[0].state.w.media.video; mv.tool = 'higgsfield'; mv.voice = 'native'; sd.mkt_campaigns[0].state.pieces[0].model = 'bytedance/seedance-2.5/image-to-video';
    const F = videoBridge(); const x = setup({ vault: { ...LINKED }, bridge: F.bridge, seed: sd, storage: { ...VID_FILES }, env: { HIGGSFIELD_API_KEY: 'hf_key_0123456789' } });
    const states: Record<string, any> = {}; let n = 0; let dl = 0;
    (x.deps as any).higgsfield = { estimate, submit: async () => 'd7e6c0f3-6699-4f6c-bb45-2ad7fd9158f' + (++n), status: async (id: string) => states[id] ?? { done: false, queued: true },
      download: async () => ({ bytes: files[dl++ % files.length], mime: 'video/mp4' }), upload: async () => 'https://cdn.higgsfield.ai/up/1', cancel: async () => 'canceled', presets: async () => [] };
    return { ...x, F, states };
  };
  const clips = async (M: any) => {
    for (const k of [0, 1]) assertEquals((await vcall(M.deps, 'video_clip', { scene: k })).res.status, 200);
    M.db.rows('mkt_video_jobs').forEach((j: any, i: number) => { M.states[j.data.hf_request] = { done: true, url: 'https://cdn.higgsfield.ai/v/' + i + '.mp4' }; });
    assertEquals((await vcall(M.deps, 'video_poll')).body.open, 0);
  };
  // Magnific's models list (phase ح — a free read kept a day, for the tool menu) aside: nothing of the video goes near Magnific
  const tools = (M: any) => M.F.bridge.calls.filter((c: any) => c.op === 'tool' && c.name !== 'video_models_list').map((c: any) => c.name);
  const M = mk([A_MP4, B_MP4]); await clips(M);
  const J = M.db.rows('mkt_video_jobs');
  assertEquals(J.map((j: any) => [j.kind, j.status, j.creation_ref ?? null, /\/vid-V1-s[12]-[0-9a-z]+\.mp4$/.test(j.path)]), [['clip', 'done', null, true], ['clip', 'done', null, true]]);
  const asm = await vcall(M.deps, 'video_assemble');
  assertEquals([asm.res.status, asm.body.job.kind, asm.body.job.status, asm.body.job.data.final, asm.body.job.data.local], [200, 'assemble', 'done', true, true], JSON.stringify(asm.body));
  assert(/\/vid-V1-cut-[0-9a-z]+\.mp4$/.test(asm.body.job.path), asm.body.job.path);
  // Safwat 14 Dec: the clips' pictures only — no clip's own sound in a joined video (its music would stop at every cut)
  const want = concatMp4([A_MP4, B_MP4], { sound: false }); const kept = M.storage['marketing/' + asm.body.job.path];
  assertEquals([asm.body.job.bytes, kept.length], [want.length, want.length]); assert(kept.every((v: number, i: number) => v === want[i]), 'the cut kept as made');
  assertEquals(asm.body.job.data.plan.mute, true);
  assertEquals(tools(M), [], 'no Magnific call from the clip to the final video');
  const pl = await vcall(M.deps, 'video_poll'); assertEquals(pl.body.final.path, asm.body.job.path);
  // Safwat 12 Dec: the piece switched to «فيديو كامل» — the cut of the scenes is not its video (the poll had it shown as ready and
  // «خلّص الفيديو» never came back); switched back = the cut again
  const st0: any = structuredClone(M.db.rows('mkt_campaigns')[0].state);
  const withMethod = (method: string) => M.db.from('mkt_campaigns').update({ state: { ...st0, pieces: st0.pieces.map((x: any, i: number) => (i ? x : { ...x, method })) } }).eq('id', CMP);
  await withMethod('full'); assertEquals((await vcall(M.deps, 'video_poll')).body.final, null);
  await withMethod('separate'); assertEquals((await vcall(M.deps, 'video_poll')).body.final.path, asm.body.job.path);
  // a music made on Magnific that never came down to our bucket (its creation only): mixed on Magnific — the clips go up there then
  // (kept on their jobs), the cut and the mix there as before (Safwat 14 Dec: a music file kept here is laid on our own server — below)
  const MU = mk([A_MP4, B_MP4]); await clips(MU);
  await MU.deps.db.from('mkt_video_jobs').insert({ campaign_id: CMP, piece: 'V1', kind: 'music', status: 'done', creation_ref: 'mu-9', created_by: MU.db.rows('mkt_video_jobs')[0].created_by, created_at: NOW, updated_at: NOW, data: {} });
  const am = await vcall(MU.deps, 'video_assemble');
  assertEquals([am.res.status, am.body.job.kind, am.body.job.status], [200, 'assemble', 'running'], JSON.stringify(am.body));
  assertEquals(tools(MU).filter((t: string) => t === 'creations_request_upload').length, 2); assert(tools(MU).includes('video_concatenate'));
  assertEquals(MU.F.bridge.calls.filter((c: any) => c.name === 'creations_request_upload').map((c: any) => c.args.mimeType), ['video/mp4', 'video/mp4'], 'a clip goes up as a video (it went as image/jpeg)');
  assert(MU.db.rows('mkt_video_jobs').filter((j: any) => j.kind === 'clip').every((j: any) => /^upl-/.test(j.creation_ref)), 'the clips kept on Magnific for the next time');
  // a clip that is no MP4: nothing half-made — 502 why concat, no final video
  const BAD = mk([new Uint8Array([0, 0, 0, 24, 1, 2])]); await clips(BAD);
  const ab = await vcall(BAD.deps, 'video_assemble');
  assertEquals([ab.res.status, ab.body.why], [502, 'concat'], JSON.stringify(ab.body));
  assertEquals((await vcall(BAD.deps, 'video_poll')).body.final, null);
  // a model Higgsfield gives no price for: the clip refused before anything is sent (why price — the page says pick another model)
  const NP = mk([A_MP4], async () => { throw new ProviderError('ai_error', null, 'price'); });
  const np = await vcall(NP.deps, 'video_clip', { scene: 0 });
  assertEquals([np.res.status, np.body.error, np.body.why], [502, 'quote', 'price'], JSON.stringify(np.body));
  assertEquals(NP.db.rows('mkt_video_jobs').length, 0);
});

Deno.test('Safwat 14 Dec («عايز المزيكا تبقي واحدة ف الفيديو كامل ف كل الحالات»): one music file under the whole video on our own server — a joined video\'s clips asked silent, its cut with no clip\'s sound and the music under it all (muxMusic), no Magnific; a one take with music = the music instead of its own sound; a WAV = 400 why music; Magnific\'s cut of a joined video with nothing over it kept muted', async () => {
  const A_MP4 = await Deno.readFile(new URL('../../../tests/fixtures/mp4/a.mp4', import.meta.url));
  const B_MP4 = await Deno.readFile(new URL('../../../tests/fixtures/mp4/b.mp4', import.meta.url));
  const MP3 = await Deno.readFile(new URL('../../../tests/fixtures/audio/m1.mp3', import.meta.url));
  const MU = CMP + '/vid-V1-up12-song.mp3'; const WAVP = CMP + '/vid-V1-up13-song.wav';
  const WAV = new Uint8Array(64); WAV.set(new TextEncoder().encode('RIFF'), 0); WAV.set(new TextEncoder().encode('WAVEfmt '), 8);
  const mk = (one = false) => {
    const sd: any = structuredClone(VID_SEED); const mv = sd.mkt_campaigns[0].state.w.media.video; mv.tool = 'higgsfield'; mv.voice = 'native';
    sd.mkt_campaigns[0].state.pieces[0].model = 'bytedance/seedance-2.5/image-to-video'; if (one) sd.mkt_campaigns[0].state.pieces[0].scenes.length = 1;
    // no Magnific account at all: the music of a Higgsfield video never needs it
    const x = setup({ seed: sd, storage: { ...VID_FILES, ['marketing/' + MU]: MP3, ['marketing/' + WAVP]: WAV }, env: { HIGGSFIELD_API_KEY: 'hf_key_0123456789' } });
    const subs: any[] = []; const states: Record<string, any> = {}; let dl = 0;
    (x.deps as any).higgsfield = { estimate: async () => 0.5, submit: async (_m: string, input: any) => { subs.push(input); return 'd7e6c0f3-6699-4f6c-bb45-2ad7fd9158f' + subs.length; }, status: async (id: string) => states[id] ?? { done: false, queued: true },
      download: async () => ({ bytes: [A_MP4, B_MP4][dl++ % 2], mime: 'video/mp4' }), upload: async () => 'https://cdn.higgsfield.ai/up/1', cancel: async () => 'canceled', presets: async () => [] };
    return { ...x, subs, states };
  };
  const make = async (M: any, scenes: number[]) => {
    for (const k of scenes) assertEquals((await vcall(M.deps, 'video_clip', { scene: k })).res.status, 200);
    M.db.rows('mkt_video_jobs').forEach((j: any, i: number) => { M.states[j.data.hf_request] = { done: true, url: 'https://cdn.higgsfield.ai/v/' + i + '.mp4' }; });
    assertEquals((await vcall(M.deps, 'video_poll')).body.open, 0);
  };
  // a joined video: each clip asked with no sound (its music would stop at its cut), whatever the campaign's sound
  const J = mk(); await make(J, [0, 1]);
  assertEquals(J.subs.map((x: any) => x.generate_audio), [false, false]);
  // its music: a WAV cannot go in the video — refused before anything is kept; an MP3 kept here (no Magnific)
  const bad = await vcall(J.deps, 'video_upload', { path: WAVP, role: 'music' });
  assertEquals([bad.res.status, bad.body.field, bad.body.why], [400, 'path', 'music'], JSON.stringify(bad.body));
  const up = await vcall(J.deps, 'video_upload', { path: MU, role: 'music' });
  assertEquals([up.res.status, up.body.job.kind, up.body.job.status, up.body.job.ref, up.body.job.path, up.body.job.data.role], [200, 'upload', 'done', null, MU, 'music'], JSON.stringify(up.body));
  // the cut: the clips' pictures one after the other, and the one music under the whole of it — no clip's own sound, no Magnific
  const asm = await vcall(J.deps, 'video_assemble');
  assertEquals([asm.res.status, asm.body.job.kind, asm.body.job.status, asm.body.job.data.chain, asm.body.job.data.local, asm.body.job.data.final], [200, 'assemble', 'done', ['concat', 'music'], true, true], JSON.stringify(asm.body));
  assert(/\/vid-V1-mix-[0-9a-z]+\.mp4$/.test(asm.body.job.path), asm.body.job.path);
  const want = muxMusic(concatMp4([A_MP4, B_MP4], { sound: false }), MP3); const kept = J.storage['marketing/' + asm.body.job.path];
  assertEquals(kept.length, want.length); assert(kept.every((v: number, i: number) => v === want[i]), 'the video kept as made');
  const info = mp4Info(kept); assertEquals(info.tracks.map((t: any) => t.handler), ['vide', 'soun']);
  const sum = (t: any) => t.elst.reduce((x: number, e: any) => x + e.seg, 0); assertEquals(sum(info.tracks[1]), sum(info.tracks[0]), 'the music as long as the pictures');
  assertEquals((await vcall(J.deps, 'video_poll')).body.final.path, asm.body.job.path);
  // a one-take video: its clip asked with its own sound; music uploaded = that music instead of its own sound (one track either way)
  const O = mk(true); await make(O, [0]);
  assertEquals(O.subs[0].generate_audio, true);
  assertEquals((await vcall(O.deps, 'video_upload', { path: MU, role: 'music' })).res.status, 200);
  const ao = await vcall(O.deps, 'video_assemble');
  assertEquals([ao.res.status, ao.body.job.status, ao.body.job.data.chain], [200, 'done', ['music']], JSON.stringify(ao.body));
  const wo = muxMusic(A_MP4, MP3); const ko = O.storage['marketing/' + ao.body.job.path]; assert(ko.length === wo.length && ko.every((v: number, i: number) => v === wo[i]));
  // a voice-over on a Magnific tool's piece still needs the account (the music upload does not)
  // Magnific's own video: its cut of a joined video with no voice-over nor music over it — its clips' sounds — is kept muted
  const seedN: any = structuredClone(VID_SEED); seedN.mkt_campaigns[0].state.w.media.video.voice = 'native';
  const N = videoBridge(); const nat = setup({ vault: { ...LINKED }, bridge: N.bridge, seed: seedN, storage: { ...VID_FILES }, photo: A_MP4 });
  await vcall(nat.deps, 'video_clip', { scene: 0 }); await vcall(nat.deps, 'video_clip', { scene: 1 }); ['clip-1', 'clip-2'].forEach((x) => N.done.add(x)); await vcall(nat.deps, 'video_poll');
  const an = await vcall(nat.deps, 'video_assemble');
  assertEquals([an.body.job.kind, an.body.job.data.chain, an.body.job.data.final, an.body.job.data.plan.mute], ['assemble', ['concat'], true, true], JSON.stringify(an.body));
  N.done.add(an.body.job.ref); const pn = await vcall(nat.deps, 'video_poll');
  const fin = pn.body.final; assert(fin && fin.path, JSON.stringify(pn.body));
  assertEquals(mp4Info(nat.storage['marketing/' + fin.path]).tracks.map((t: any) => t.handler), ['vide'], 'the cut kept with no clip\'s sound');
  // the clips of the same video stored as they came (their own sound is theirs — only the joined video goes without it)
  const clip = nat.db.rows('mkt_video_jobs').find((j: any) => j.kind === 'clip'); assertEquals(mp4Info(nat.storage['marketing/' + clip.path]).tracks.map((t: any) => t.handler), ['vide', 'soun']);
});

// ---------------------------------------------------------------- «تخيّل»: the room image (docs/superpowers/plans/2026-12-23-imagine.md decision 12)
const ROOM_CFG = (ai: any) => ({ on: true, rooms: [{ v: 'living', ar: 'ليفينج', en: 'Living room' }, { v: 'bed', ar: 'نوم', en: 'Bedroom' }], styles: [{ v: 'boho', ar: 'بوهو', en: 'Boho' }],
  colors: [{ v: 'warm', ar: 'دافي', en: 'Warm & earthy', sw: ['#D7A574', '#A86B43'] }], budgets: [], ai });
const LOOK_PIC = 'looks/11111111-2222-4333-8444-555555555555.webp';
const roomMount = (ai: any, o: { running?: Set<string>; replies?: unknown[]; env?: Record<string, string> } = {}, seed: any = imgSeed({})) => {
  const x = imgMount(seed, o);
  x.storage['imagine/' + LOOK_PIC] = WEBP;
  (x.deps.db as any).rpc = ((orig) => async (name: string, args: any) => (name === 'imagine_cfg' ? { data: ROOM_CFG(ai), error: null } : orig(name, args)))((x.deps.db as any).rpc);
  return x;
};
const rcall = (deps: any, action: string, extra: any = {}, jwt = 'jwt-imagine') => call(deps, { action, room: 'living', styles: ['boho'], colors: ['warm'], ...extra }, jwt);

Deno.test('«تخيّل» decision 12: who may ask — the editors of «تخيّل» (imagine_can_edit) and the admin; the request checked against the lists', async () => {
  const A = roomMount({ tool: 'openai', model: 'gpt-image-2' }, { env: { OPENAI_API_KEY: 'sk-x' } });
  assertEquals((await rcall(A.deps, 'imagine_quote', {}, 'jwt-mkt')).res.status, 401, 'marketing.create is not an editor of «تخيّل»');
  assertEquals((await rcall(A.deps, 'imagine_room', {}, 'jwt-add')).res.status, 401);
  assertEquals((await rcall(A.deps, 'imagine_fetch', { run_id: 1 }, 'jwt-view')).res.status, 401);
  assertEquals((await rcall(A.deps, 'imagine_quote', {}, 'jwt-admin')).res.status, 200);
  for (const [extra, field] of [[{ room: 'kitchen' }, 'room'], [{ styles: ['nope'] }, 'styles'], [{ colors: 'warm' }, 'colors'], [{ notes: 'x<b>' }, 'notes'], [{ notes: 'x'.repeat(501) }, 'notes'],
    [{ items: [1, 2, 3, 4, 5, 6] }, 'items'], [{ items: ['4001'] }, 'items'], [{ ref: 'other/x.webp' }, 'ref'], [{ ref: '../looks/x.webp' }, 'ref']] as [any, string][]) {
    const r = await rcall(A.deps, 'imagine_room', extra); assertEquals([r.res.status, r.body.field], [400, field], JSON.stringify(extra));
  }
  assertEquals(A.asked.length, 0, 'nothing asked of a tool for a refused request');
});

Deno.test('«تخيّل» decision 12: no tool chosen / the Space / a model the tool lost = refused before any call', async () => {
  assertEquals((await rcall(roomMount({ tool: null, model: null }).deps, 'imagine_quote')).body.error, 'no_tool');
  assertEquals((await rcall(roomMount({ tool: 'space', model: 'space' }).deps, 'imagine_room')).body.error, 'space');
  const g = await rcall(roomMount({ tool: 'openai', model: 'gpt-image-0' }).deps, 'imagine_room'); assertEquals([g.res.status, g.body.error, g.body.tool], [409, 'model_gone', 'openai']);
});

Deno.test('«تخيّل» decision 35: a Higgsfield model that came with the catalogue of the day and was picked in «الصور والتكلفة» is known when its design is priced — not «gone»', async () => {
  const IT = (globalThis as any).IBImageTools; const HV = (globalThis as any).IBVideoTools; const NEW = 'meta/muse-image-2.0/text-to-image';
  const DOCS = await Deno.readTextFile(new URL('../../../tests/fixtures/higgsfield-docs-sample.txt', import.meta.url));
  const A = roomMount({ tool: 'higgsfield', model: NEW }, { env: { HIGGSFIELD_API_KEY: 'hf_key_0123456789' } }); const asked: string[] = [];
  (A.deps as any).docs = async () => DOCS; (A.deps as any).higgsfield = { estimate: async (m: string) => { asked.push(m); return 0.05; } };
  try {
    IT.setLive('higgsfield', null); const r = await rcall(A.deps, 'imagine_quote'); // the first thing this server is asked
    assertEquals([r.res.status, r.body.model, r.body.amount, asked], [200, NEW, 0.05, [NEW]], JSON.stringify(r.body));
  } finally { IT.setLive('higgsfield', null); HV.setLive('higgsfield', null); }
});

Deno.test('«تخيّل» decision 12: OpenAI — the price before «ولّد», then the room at 1600×1200 in bucket imagine (looks/<uuid>.png), the pieces\' photos and the base as references, the prompt in English, its $ on the AI cap', async () => {
  const A = roomMount({ tool: 'openai', model: 'gpt-image-2' }, { env: { OPENAI_API_KEY: 'sk-x' }, replies: [{ images: [img()], credits: null }] });
  assertEquals((await rcall(A.deps, 'imagine_quote')).body, { result: 'ok', tool: 'openai', model: 'gpt-image-2', unit: 'usd', amount: 0.17 });
  const r = await rcall(A.deps, 'imagine_room', { items: [4001, 4002], ref: LOOK_PIC, notes: 'كنبة قدام الشباك' });
  assertEquals([r.res.status, r.body.result, r.body.bucket, r.body.cost_usd], [200, 'ok', 'imagine', 0.17], JSON.stringify(r.body));
  assert(/^looks\/[0-9a-f-]{36}\.png$/.test(r.body.path), r.body.path);
  assertEquals(A.storage['imagine/' + r.body.path], PNG, 'the room in the private bucket');
  const q = A.asked[0];
  assertEquals([q.kind, q.model, q.width, q.height], ['generate', 'gpt-image-2', 1600, 1200]);
  assertEquals(q.refs.length, 2, 'the base picture and the one piece with a photo (4002 has none)');
  assert(q.prompt.includes('interior photograph of a Living room in a Boho style') && q.prompt.includes('#D7A574') && q.prompt.includes('furniture piece') && q.prompt.includes('room itself') && q.prompt.includes('كنبة قدام الشباك') && q.prompt.includes('No people, no words'), q.prompt);
  const run = A.db.rows('ai_runs').at(-1);
  assertEquals([run.status, run.source, run.label, run.output.bucket, run.output.paths[0]], ['ok', 'tool', 'تخيّل · ليفينج', 'imagine', r.body.path]);
  assertFalse(JSON.stringify(run).includes('Boho style'), 'no prompt in the row');
});

Deno.test('«تخيّل» plan 2026-12-26: each piece\'s size, count and colour in the prompt — never a refusal for what is missing; the price and the AI\'s $ as before; an old page (items only) as before', async () => {
  const mk = () => {
    const seed = imgSeed({}); const [a, b] = seed.products;
    Object.assign(a, { name: 'Rattan Armchair', category_ids: [], attrs: { size: ['70*80*90 cm'], colors: ['Beige'] } }); Object.assign(b, { name: 'Linen Sofa', category_ids: [], attrs: { colors: ['Grey', 'Blue'] } });
    return roomMount({ tool: 'openai', model: 'gpt-image-2' }, { env: { OPENAI_API_KEY: 'sk-x' }, replies: [{ images: [img()], credits: null }] }, seed);
  };
  const A = mk();
  assertEquals((await rcall(A.deps, 'imagine_quote', { items: [4001, 4002], pieces: [{ id: 4001, qty: 2 }] })).body, { result: 'ok', tool: 'openai', model: 'gpt-image-2', unit: 'usd', amount: 0.17 }, 'the price untouched');
  const r = await rcall(A.deps, 'imagine_room', { items: [4001, 4002], pieces: [{ id: 4001, qty: 2 }, { id: 4002, qty: 1 }] });
  assertEquals([r.res.status, r.body.result, r.body.cost_usd], [200, 'ok', 0.17], JSON.stringify(r.body));
  const p = A.asked[0].prompt;
  assert(p.includes('image 1: two identical Rattan Armchair, beige, 70 × 80 × 90 cm (width × depth × height) each, on the floor'), p);
  assert(p.includes('no reference image — follow the words: one Linen Sofa, on the floor'), 'no photo = words, many colours = none said, no size = no size: ' + p);
  assertFalse(/not an? (sofa|armchair)/i.test(p), 'no excluded words between the pieces');
  assertEquals(A.db.rows('ai_runs').at(-1).cost_usd, 0.17, 'its $ on the AI cap as before');
  const B = mk(); // the page from before (items only): a count of one each, the same request shape
  const o = await rcall(B.deps, 'imagine_room', { items: [4001] }); assertEquals(o.res.status, 200);
  assert(B.asked[0].prompt.includes('image 1: one Rattan Armchair'), B.asked[0].prompt);
  for (const bad of [{ pieces: 'x' }, { pieces: [{ id: 4001, qty: 0 }] }, { pieces: [{ id: 4001, qty: 10 }] }, { pieces: [{ id: '4001', qty: 1 }] }]) {
    assertEquals((await rcall(mk().deps, 'imagine_room', { items: [4001], ...bad })).body, { error: 'bad_request', field: 'pieces' }, JSON.stringify(bad));
  }
});

Deno.test('«تخيّل» decision 12: Magnific — its own price (simulate_cost, the references counted, 4:3), its credits on the images\' cap; still running = pending, imagine_fetch brings it once into bucket imagine (the member\'s own run)', async () => {
  const running = new Set<string>(['im-1']);
  const A = roomMount({ tool: 'magnific', model: NB }, { running });
  const q = await rcall(A.deps, 'imagine_quote', { items: [4001] });
  assertEquals([q.res.status, q.body.tool, q.body.unit, q.body.amount], [200, 'magnific', 'credits', 55], JSON.stringify(q.body));
  const sc = A.B.bridge.calls.find((c: any) => c.name === 'simulate_cost'); assertEquals([sc.args.arguments.aspectRatio, sc.args.arguments.references.length], ['4:3', 1], JSON.stringify(sc.args.arguments));
  const r = await rcall(A.deps, 'imagine_room', { items: [4001] });
  assertEquals([r.res.status, r.body.result, r.body.provider], [200, 'pending', 'magnific'], JSON.stringify(r.body));
  const run = A.db.rows('ai_runs').at(-1); assertEquals([run.status, run.tool, run.credits], ['pending', 'magnific_img', 55]);
  assert(/^looks\/[0-9a-f-]{36}\.png$/.test(run.output.path), run.output.path);
  assertEquals((await call(A.deps, { action: 'imagine_fetch', run_id: run.id }, 'jwt-admin')).res.status, 404, 'another member\'s run');
  assertEquals((await call(A.deps, { action: 'campaign_fetch', run_id: run.id }, 'jwt-mkt')).res.status, 404, 'never through the campaign\'s fetch');
  assertEquals((await call(A.deps, { action: 'imagine_fetch', run_id: run.id }, 'jwt-imagine')).body.result, 'pending');
  running.delete('im-1');
  const f = await call(A.deps, { action: 'imagine_fetch', run_id: run.id }, 'jwt-imagine');
  assertEquals([f.res.status, f.body.result, f.body.bucket], [200, 'ok', 'imagine'], JSON.stringify(f.body));
  assert(A.storage['imagine/' + f.body.path], f.body.path);
  assertEquals((await call(A.deps, { action: 'imagine_fetch', run_id: run.id }, 'jwt-imagine')).res.status, 409, 'closed once kept');
});

Deno.test('«تخيّل» decision 24: a finished, paid picture our storage did not take is never lost — the run stays open with the tool\'s own number, and «هات الصورة» brings the same picture with nothing asked or paid again', async () => {
  const running = new Set<string>();
  const A = roomMount({ tool: 'magnific', model: NB }, { running });
  const from = A.deps.db.storage.from.bind(A.deps.db.storage); let refuse = true;
  A.deps.db.storage.from = (b: string) => { const x = from(b); return b === 'imagine' && refuse ? { ...x, upload: async () => ({ data: null, error: { statusCode: '413', message: 'The object exceeded the maximum allowed size' } }) } : x; };
  const r = await rcall(A.deps, 'imagine_room', { items: [4001] });
  assertEquals([r.res.status, r.body.result, r.body.provider], [200, 'pending', 'magnific'], JSON.stringify(r.body));
  const run = A.db.rows('ai_runs').at(-1);
  assertEquals([run.status, run.output.ref, run.output.bucket], ['pending', 'im-1', 'imagine'], 'open, with the tool\'s number');
  const made = () => A.B.bridge.calls.filter((c: any) => c.name === 'images_generate').length; assertEquals(made(), 1);
  refuse = false;
  const f = await call(A.deps, { action: 'imagine_fetch', run_id: run.id }, 'jwt-imagine');
  assertEquals([f.res.status, f.body.result], [200, 'ok'], JSON.stringify(f.body));
  assert(A.storage['imagine/' + f.body.path], f.body.path);
  assertEquals(made(), 1, 'the same picture — never a second generation');
  assertEquals(A.db.rows('ai_runs').at(-1).status, 'ok');
  // the page's light copy of a picture is a base to draw over, like the picture itself
  A.storage['imagine/looks/11111111-2222-4333-8444-555555555555-l.webp'] = WEBP;
  assertEquals((await rcall(A.deps, 'imagine_quote', { ref: 'looks/11111111-2222-4333-8444-555555555555-l.webp' })).res.status, 200);
});

Deno.test('«تخيّل» decision 24: the page\'s own number for a picture — asked for again by it (a lost answer, a page closed half way) and never a second paid one', async () => {
  const running = new Set<string>(); const KEY = '0f0f0f0f-1111-4222-8333-444444444444';
  const A = roomMount({ tool: 'magnific', model: NB }, { running });
  const made = () => A.B.bridge.calls.filter((c: any) => c.name === 'images_generate').length;
  assertEquals((await rcall(A.deps, 'imagine_room', { items: [4001], key: 'x/../y' })).body, { error: 'bad_request', field: 'key' });
  assertEquals((await rcall(A.deps, 'imagine_fetch', { key: KEY })).res.status, 404, 'nothing asked with it yet');
  assertEquals(made(), 0);
  running.add('im-1');
  const r = await rcall(A.deps, 'imagine_room', { items: [4001], key: KEY });
  assertEquals([r.res.status, r.body.result, made()], [200, 'pending', 1], JSON.stringify(r.body));
  assertEquals(A.db.rows('ai_runs').at(-1).output.path, 'looks/' + KEY + '.png', 'the file is the number');
  // the tool's own number is on the run before the wait begins (a request cut in the middle keeps it)
  assert(A.db.calls.filter((c: any) => c.table === 'ai_runs' && c.op === 'update' && c.patch?.output?.ref === 'im-1').length >= 2, 'held at the accept and at the end of the wait');
  // the same ask again while the tool works, and once it is done: that picture
  assertEquals([(await rcall(A.deps, 'imagine_room', { items: [4001], key: KEY })).body.result, made()], ['pending', 1]);
  assertEquals((await rcall(A.deps, 'imagine_fetch', { key: KEY }, 'jwt-admin')).res.status, 404, 'another member\'s number');
  running.clear();
  const f = await rcall(A.deps, 'imagine_fetch', { key: KEY });
  assertEquals([f.res.status, f.body.result, f.body.path.startsWith('looks/' + KEY + '.'), made()], [200, 'ok', true, 1], JSON.stringify(f.body));
  const again = await rcall(A.deps, 'imagine_room', { items: [4001], key: KEY });
  assertEquals([again.body.result, again.body.path, made(), A.db.rows('ai_runs').length], ['ok', f.body.path, 1, 1]);
  assertEquals((await rcall(A.deps, 'imagine_fetch', { key: KEY })).body.path, f.body.path, 'answered again from the bucket');
});

Deno.test('2026-12-23-ai-models-live.md decisions 1 and 6: Higgsfield\'s catalog of today — its documentation read a day for image_tools / video_tools, our rows on today\'s endpoints and the new ones; «جديد» a week from the day a model was first seen (none on a first reading); a failed read waits an hour; no reading = our own rows', async () => {
  const IT = (globalThis as any).IBImageTools;
  const DOCS = await Deno.readTextFile(new URL('../../../tests/fixtures/higgsfield-docs-sample.txt', import.meta.url));
  const A = imgMount(imgSeed({}, {}));
  let reads = 0; let text: string | null = DOCS;
  (A.deps as any).docs = async () => { reads++; return text; };
  const at = (iso: string) => { (A.deps as any).now = () => iso; };
  const kept = () => A.db.rows('sync_state').find((r: any) => r.key === 'higgsfield_models')?.value;
  try {
    const t = await call(A.deps, { action: 'image_tools' }, 'jwt-mkt');
    assertEquals([t.res.status, reads, t.body.live.higgsfield.ids.length, t.body.live.higgsfield.add.map((m: any) => m.id)], [200, 1, 102, ['meta/muse-image-2.0/edit', 'meta/muse-image-2.0/text-to-image']]);
    assertEquals(t.body.news.higgsfield, [], 'the first reading marks nothing new');
    assert(IT.modelsOf('higgsfield').some((m: any) => m.id === 'meta/muse-image-2.0/edit'), 'the server\'s own catalog takes it too');
    const v = await call(A.deps, { action: 'video_tools' }, 'jwt-mkt');
    assertEquals([reads, v.body.live.higgsfield.add.length, v.body.news.higgsfield], [1, 8, []], 'the day\'s reading kept for the video too');
    assert(HV.tool('higgsfield').models.some((m: any) => m.id === 'alibaba/happy-wan/image-to-video'));
    // a day later a model the pages did not have: «جديد» for a week from that day
    text = DOCS + '\n# Acme One — Text to image API\nSource: https://docs.higgsfield.ai/docs/models/acme\n\n**Endpoint ID:** `acme/one/text-to-image`\n';
    at('2026-10-26T13:00:00.000Z');
    const t2 = await call(A.deps, { action: 'image_tools' }, 'jwt-mkt');
    assertEquals([reads, t2.body.news.higgsfield, kept().first['acme/one/text-to-image'], kept().first['minimax/h3/image-to-video']], [2, ['acme/one/text-to-image'], '2026-10-26T13:00:00.000Z', '2000-01-01T00:00:00.000Z']);
    at('2026-11-03T13:00:00.000Z');
    assertEquals((await call(A.deps, { action: 'image_tools' }, 'jwt-mkt')).body.news.higgsfield, [], 'a week later: not new');
    // a failed read: the kept catalog stays in use, the try marked — no read again within the hour
    text = null; at('2026-11-04T14:00:00.000Z');
    const f = await call(A.deps, { action: 'image_tools' }, 'jwt-mkt');
    assertEquals([reads, f.body.live.higgsfield.ids.length, kept().tried], [4, 103, '2026-11-04T14:00:00.000Z']);
    at('2026-11-04T14:30:00.000Z'); await call(A.deps, { action: 'image_tools' }, 'jwt-mkt'); assertEquals(reads, 4, 'within the hour: none');
    // a reading with too few endpoints (the pages changed shape) = the same as a failure
    text = '**Endpoint ID:** `acme/one/text-to-image`'; at('2026-11-04T15:01:00.000Z');
    assertEquals((await call(A.deps, { action: 'image_tools' }, 'jwt-mkt')).body.live.higgsfield.ids.length, 103);
    // no catalog ever read (no docs at all) = our own rows, none sent
    const N = imgMount(imgSeed({}, {}));
    IT.setLive('higgsfield', null); HV.setLive('higgsfield', null);
    const nt = await call(N.deps, { action: 'image_tools' }, 'jwt-mkt');
    assertEquals([(nt.body.live || {}).higgsfield, IT.live('higgsfield'), HV.live('higgsfield')], [undefined, false, false]);
  } finally { IT.setLive('higgsfield', null); HV.setLive('higgsfield', null); }
});

Deno.test('2026-12-23-ai-models-live.md decisions 2, 3 and 5: image_price on any page (the catalog\'s pick, the platform\'s own price); Magnific API a platform with its «رصيده خلص»; a products page\'s create / generate on its picked platform; image_fetch of a late image', async () => {
  const A = imgMount(imgSeed({}, {}), { env: { OPENAI_API_KEY: 'sk-x' }, replies: [{ images: [img()], credits: 50 }, { images: [img()], credits: 50 }] });
  // the price of one image before «ولّد» — a products member too; view only = none; a pick the catalog does not hold = said
  assertEquals((await call(A.deps, { action: 'image_price', tool: 'magnific_api', model: 'seedream-5-lite' }, 'jwt-view')).res.status, 401);
  assertEquals((await call(A.deps, { action: 'image_price' }, 'jwt-add')).body.field, 'tool');
  assertEquals((await call(A.deps, { action: 'image_price', tool: 'space', model: 'space' }, 'jwt-add')).body.field, 'tool', 'the Space is made on Magnific\'s own site — never from a products page');
  const gone = await call(A.deps, { action: 'image_price', tool: 'magnific', model: 'imagen-gone-9' }, 'jwt-add');
  assertEquals([gone.res.status, gone.body.error, gone.body.tool], [409, 'model_gone', 'magnific'], 'never another model priced in its place');
  assertEquals((await call(A.deps, { action: 'image_price', tool: 'magnific_api', model: 'seedream-5-lite' }, 'jwt-add')).body, { result: 'ok', tool: 'magnific_api', model: 'seedream-5-lite', unit: 'credits', amount: 50, est: true });
  const mg = await call(A.deps, { action: 'image_price', tool: 'magnific', model: NB, size: '1080x1350', refs: 2 }, 'jwt-edit');
  assertEquals([mg.res.status, mg.body.unit, mg.body.amount], [200, 'credits', 55], JSON.stringify(mg.body));
  const sc = A.B.bridge.calls.filter((c: any) => c.name === 'simulate_cost').at(-1).args.arguments;
  assertEquals([sc.mode, sc.aspectRatio, sc.references.length], [NB, '4:5', 2], 'Magnific\'s own price for the page\'s size and its reference count');
  assertEquals((await call(A.deps, { action: 'image_price', tool: 'openai', model: 'gpt-image-2' }, 'jwt-add')).body.amount, 0.17);
  // a products page's image on its picked platform — one image a request; the API key's credits estimated on the images' monthly credits
  const two = await call(A.deps, { action: 'create', source: 'text', shape: 'home', prompt: 'a macrame bag', count: 2, tool: 'magnific_api', model: 'seedream-5-lite' }, 'jwt-edit');
  assertEquals([two.res.status, two.body.field], [400, 'count']);
  assertEquals((await call(A.deps, { action: 'create', source: 'text', shape: 'home', prompt: 'a bag', tool: 'magnific', model: 'imagen-gone-9' }, 'jwt-edit')).res.status, 409);
  const c = await call(A.deps, { action: 'create', source: 'text', shape: 'home', prompt: 'a macrame bag', tool: 'magnific_api', model: 'seedream-5-lite' }, 'jwt-edit');
  assertEquals([c.res.status, c.body.result, c.body.credits, c.body.bucket], [200, 'ok', 50, 'ai-images'], JSON.stringify(c.body));
  assert(c.body.path.startsWith(U.edit + '/'), 'the member\'s own folder of the images tool');
  assertEquals(A.asked.at(-1).model, 'seedream-5-lite', 'the picked model — a model name the old four would not know passes on a pick');
  const run = A.db.rows('ai_runs').at(-1);
  assertEquals([run.status, run.model, run.tool, Number(run.credits), run.output.provider], ['ok', 'seedream-5-lite', 'magnific_api', 50, 'magnific_api']);
  // the studio's slot on its picked platform: the batch's own folder
  const g = await call(A.deps, { ...GEN, slot: 1, tool: 'magnific_api', model: 'seedream-5-lite' }, 'jwt-add');
  assertEquals([g.res.status, g.body.result, g.body.bucket], [200, 'ok', 'studio'], JSON.stringify(g.body));
  assert(g.body.path.startsWith(SB + '/gen-0-1-'), g.body.path);
  // its credits ran out (402): «رصيده خلص» on the platform — in the list and in the price — until its next image goes through
  const B = imgMount(imgSeed({}, {}), { replies: [new ProviderError('ai_error', 402, 'no credits'), { images: [img()], credits: 20 }] });
  const f = await call(B.deps, { action: 'create', source: 'text', shape: 'home', prompt: 'a bag' }, 'jwt-add'); // the old path (no pick) says it too
  assertEquals([f.res.status, f.body.status], [502, 402], JSON.stringify(f.body));
  assertEquals((await call(B.deps, { action: 'image_tools' }, 'jwt-add')).body.low, ['magnific_api']);
  assertEquals((await call(B.deps, { action: 'image_price', tool: 'magnific_api', model: 'gemini-2-5-flash' }, 'jwt-add')).body.low, true);
  const ok = await call(B.deps, { action: 'create', source: 'text', shape: 'home', prompt: 'a bag', tool: 'magnific_api', model: 'gemini-2-5-flash' }, 'jwt-add');
  assertEquals([ok.res.status, ok.body.credits], [200, 20], JSON.stringify(ok.body));
  assertEquals((await call(B.deps, { action: 'image_tools' }, 'jwt-add')).body.low, [], 'charged again — the state goes');
  // a platform that had not finished within the request: pending, its file brought once by the member who asked (image_fetch)
  const running = new Set<string>(['im-1']); const P = imgMount(imgSeed({}, {}), { running });
  const p = await call(P.deps, { action: 'create', source: 'text', shape: 'home', prompt: 'a bag', tool: 'magnific', model: NB }, 'jwt-add');
  assertEquals([p.res.status, p.body.result], [200, 'pending'], JSON.stringify(p.body));
  const pr = P.db.rows('ai_runs').at(-1); assertEquals([pr.source, pr.output.bucket, pr.tool], ['video', 'ai-images', 'magnific_img'], 'on the account\'s images cap (its row\'s source is its cap\'s — 0187)');
  assertEquals((await call(P.deps, { action: 'image_fetch', run_id: pr.id }, 'jwt-edit')).res.status, 404, 'another member\'s run');
  assertEquals((await call(P.deps, { action: 'image_fetch', run_id: pr.id }, 'jwt-mkt')).res.status, 404, 'a marketing member (the designer\'s pictures — batch 3): not his run');
  assertEquals((await call(P.deps, { action: 'image_fetch', run_id: 'x' }, 'jwt-add')).res.status, 400);
  running.delete('im-1');
  const fx = await call(P.deps, { action: 'image_fetch', run_id: pr.id }, 'jwt-add');
  assertEquals([fx.res.status, fx.body.result, fx.body.bucket], [200, 'ok', 'ai-images'], JSON.stringify(fx.body));
  assert(fx.body.path.startsWith(U.add + '/') && P.storage['ai-images/' + fx.body.path], 'kept in the member\'s folder');
  const again = await call(P.deps, { action: 'image_fetch', run_id: pr.id }, 'jwt-add');
  assertEquals([again.res.status, again.body.path], [409, fx.body.path], 'once — the second answer says where it went');
  // a campaign's run is never a products page's to fetch (its file is a campaign's)
  const cr = imgMount(imgSeed({ tool: 'magnific', model: NB, type: 'ref' }), { running: new Set(['im-1']) });
  await icall(cr.deps, 'campaign'); const crun = cr.db.rows('ai_runs').at(-1);
  await cr.db.from('ai_runs').update({ created_by: U.add }).eq('id', crun.id);
  assertEquals((await call(cr.deps, { action: 'image_fetch', run_id: crun.id }, 'jwt-add')).res.status, 404);
});

Deno.test('2026-12-23-ai-models-live.md decision 5 (batch 3): the designer\'s picture on the platform and model the member picked — the catalog\'s path (its price, its cap); a platform still making it = pending and nothing in his chat yet; «هات الصورة» (image_fetch) brings it into his chat once; another member, a products page and a member the designer does not work with get nothing; a deleted chat = 404', async () => {
  const CH = 'c0000000-0000-4000-8000-0000000000aa';
  const seed = imgSeed({}, {}); seed.mkt_agent_chats = [{ id: CH, member_id: U.mkt, agent: 'designer', title: 'بوست', created_at: '2026-11-01T00:00:00Z', updated_at: '2026-11-01T00:00:00Z', deleted_at: null }];
  const running = new Set<string>(['im-1', 'im-2']); const A = imgMount(seed, { running });
  const gone = await call(A.deps, { action: 'agent_image', chat_id: CH, prompt: 'p', tool: 'magnific', model: 'imagen-gone-9' }, 'jwt-mkt');
  assertEquals([gone.res.status, gone.body.error], [409, 'model_gone'], 'never another model made in its place');
  assertEquals((await call(A.deps, { action: 'agent_image', chat_id: CH, prompt: 'p', tool: 'space', model: 'space' }, 'jwt-mkt')).body.field, 'tool', 'the Space is made on Magnific\'s own site');
  const p = await call(A.deps, { action: 'agent_image', chat_id: CH, prompt: 'A cozy macrame flat lay', tool: 'magnific', model: NB }, 'jwt-mkt');
  assertEquals([p.res.status, p.body.result, p.body.provider], [200, 'pending', 'magnific'], JSON.stringify(p.body));
  const gen = A.B.bridge.calls.find((c: any) => c.name === 'images_generate');
  assertEquals([gen.args.mode, gen.args.aspectRatio], [NB, '4:5'], 'the picked model at the designer\'s size (1080×1350)');
  assert(gen.args.prompt.startsWith('A cozy macrame flat lay'), gen.args.prompt);
  assertEquals(A.db.rows('mkt_agent_messages').length, 0, 'nothing in his chat yet');
  const run = A.db.rows('ai_runs').at(-1);
  assertEquals([run.id, run.status, run.tool, run.output.bucket, run.label, Number(run.credits)], [p.body.run_id, 'pending', 'magnific_img', 'marketing', 'A cozy macrame flat lay', 50], 'on the account\'s images cap at Magnific\'s own price');
  assert(run.output.path.startsWith('agents/' + U.mkt + '/' + CH + '/'), run.output.path);
  assertEquals((await call(A.deps, { action: 'image_fetch', run_id: run.id }, 'jwt-admin')).res.status, 404, 'another member\'s run');
  assertEquals((await call(A.deps, { action: 'image_fetch', run_id: run.id }, 'jwt-add')).res.status, 404, 'a products page — not its run, not its folder');
  assertEquals((await call(A.deps, { action: 'image_fetch', run_id: run.id }, 'jwt-mkt-noai')).res.status, 401, '0185: the designer no longer works with him');
  assertEquals((await call(A.deps, { action: 'image_fetch', run_id: run.id }, 'jwt-mkt')).body.result, 'pending', 'still running');
  assertEquals(A.db.rows('mkt_agent_messages').length, 0);
  running.delete('im-1');
  const f = await call(A.deps, { action: 'image_fetch', run_id: run.id }, 'jwt-mkt');
  assertEquals([f.res.status, f.body.result, f.body.bucket], [200, 'ok', 'marketing'], JSON.stringify(f.body));
  assert(f.body.path.startsWith('agents/' + U.mkt + '/' + CH + '/') && A.storage['marketing/' + f.body.path], 'kept in his chat\'s folder');
  const turns = A.db.rows('mkt_agent_messages');
  assertEquals([turns.length, turns[0].chat_id, turns[0].role, turns[0].images, turns[0].run_id, f.body.turn.images], [1, CH, 'assistant', [f.body.path], run.id, [f.body.path]], 'the picture in his chat');
  const again = await call(A.deps, { action: 'image_fetch', run_id: run.id }, 'jwt-mkt');
  assertEquals([again.res.status, again.body.path], [409, f.body.path], 'once — the second answer says where it went');
  assertEquals(A.db.rows('mkt_agent_messages').length, 1, 'never a second turn');
  // a picture still running in a chat deleted since: nothing brought
  const p2 = await call(A.deps, { action: 'agent_image', chat_id: CH, prompt: 'Another one', tool: 'magnific', model: NB }, 'jwt-mkt');
  assertEquals(p2.body.result, 'pending', JSON.stringify(p2.body));
  await A.db.from('mkt_agent_chats').update({ deleted_at: '2026-11-02T00:00:00Z' }).eq('id', CH);
  running.delete('im-2');
  assertEquals((await call(A.deps, { action: 'image_fetch', run_id: p2.body.run_id }, 'jwt-mkt')).res.status, 404, 'his chat is gone');
  assertEquals(A.db.rows('mkt_agent_messages').length, 1);
  // no pick: the old path as before (the API key, the old models)
  const B = imgMount((() => { const s = imgSeed({}, {}); s.mkt_agent_chats = [{ id: CH, member_id: U.mkt, agent: 'designer', title: 'بوست', created_at: '2026-11-01T00:00:00Z', updated_at: '2026-11-01T00:00:00Z', deleted_at: null }]; return s; })(), { replies: [{ images: [img()], credits: 40 }] });
  const old = await call(B.deps, { action: 'agent_image', chat_id: CH, prompt: 'A flat lay' }, 'jwt-mkt');
  assertEquals([old.res.status, old.body.result, old.body.credits, old.body.turn.images], [200, 'ok', 40, [old.body.path]], JSON.stringify(old.body));
  assertEquals(B.B.bridge.calls.filter((c: any) => c.name === 'images_generate').length, 0, 'never the account without a pick');
});

Deno.test('2026-12-23-ai-models-live.md (security review): a Higgsfield image model added from the catalog of the day is priced by Higgsfield or not made — never held at our reserve; our own rows keep their reserve', async () => {
  const IT = (globalThis as any).IBImageTools;
  const DOCS = await Deno.readTextFile(new URL('../../../tests/fixtures/higgsfield-docs-sample.txt', import.meta.url));
  const A = imgMount(imgSeed({}, {}, [{ section: 'ai', data: { image_caps: { higgsfield: 50 } } }]), { env: { HIGGSFIELD_API_KEY: 'hf_key_0123456789' } });
  (A.deps as any).docs = async () => DOCS;
  const subs: any[] = [];
  (A.deps as any).higgsfield = { estimate: async () => { throw new Error('no estimate for images'); }, submit: async (m: string) => { subs.push(m); return 'req-1'; }, status: async () => ({ done: true, url: 'https://d8j0ntlcm91z4.cloudfront.net/out.png' }), download: async () => ({ bytes: PNG, mime: 'image/png' }), upload: async () => 'https://d8j0ntlcm91z4.cloudfront.net/x.png' };
  try {
    await call(A.deps, { action: 'image_tools' }, 'jwt-add'); // the day's catalog read: Muse Image 2.0 added
    assert(IT.modelsOf('higgsfield').some((m: any) => m.id === 'meta/muse-image-2.0/text-to-image'));
    const q = await call(A.deps, { action: 'image_price', tool: 'higgsfield', model: 'meta/muse-image-2.0/text-to-image' }, 'jwt-add');
    assertEquals([q.res.status, q.body.error, q.body.why], [502, 'quote', 'price'], JSON.stringify(q.body));
    const c = await call(A.deps, { action: 'create', source: 'text', shape: 'home', prompt: 'a bag', tool: 'higgsfield', model: 'meta/muse-image-2.0/text-to-image' }, 'jwt-add');
    assertEquals([c.res.status, c.body.why, subs.length], [502, 'price', 0], 'nothing sent');
    // one of our own (its page read by hand): the reserve, said so
    const own = await call(A.deps, { action: 'image_price', tool: 'higgsfield', model: 'higgsfield-ai/soul/v2/standard' }, 'jwt-add');
    assertEquals([own.res.status, own.body.amount, own.body.upto], [200, 0.3, true], JSON.stringify(own.body));
  } finally { IT.setLive('higgsfield', null); HV.setLive('higgsfield', null); }
});

Deno.test('2026-12-23-ai-models-live.md decisions 2 and 7: model_prices — every model\'s price from the platform itself (Magnific simulate_cost, Higgsfield estimate): an image at 1080×1080, a second of video at 720p silent; kept a day for everyone, a few a call while `more`', async () => {
  const IT = (globalThis as any).IBImageTools;
  const F = videoBridge();
  const { deps, db } = setup({ vault: { ...LINKED }, bridge: F.bridge, seed: structuredClone(VID_SEED), storage: { ...VID_FILES }, env: { HIGGSFIELD_API_KEY: 'hf_key_0123456789' } });
  const ests: any[] = [];
  (deps as any).higgsfield = { estimate: async (model: string, input: any) => { ests.push({ model, input: structuredClone(input) }); if (/soul/.test(model)) throw new ProviderError('ai_error', 422, 'input'); return Math.round((input.duration ?? 1) * 0.06 * 100) / 100; } };
  const ask = (kind: string, tool: string, jwt = 'jwt-mkt') => call(deps, { action: 'model_prices', kind, tool }, jwt);
  const all = async (kind: string, tool: string, jwt = 'jwt-mkt') => { let r: any; for (let i = 0; i < 12; i++) { r = await ask(kind, tool, jwt); if (!r.body.more) break; } return r; };
  // who: the images for the products and the campaigns, the video for the campaigns; a fixed price is the catalog's
  assertEquals((await ask('video', 'magnific', 'jwt-add')).res.status, 401);
  assertEquals((await ask('image', 'magnific', 'jwt-view')).res.status, 401);
  assertEquals([(await ask('image', 'openai', 'jwt-imagine')).body.field, (await ask('video', 'magnific', 'jwt-imagine')).res.status], ['tool', 401], '«تخيّل»: the images\' prices, never a video\'s');
  assertEquals((await ask('image', 'openai', 'jwt-add')).body.field, 'tool');
  assertEquals((await ask('sound', 'magnific')).body.field, 'kind');
  // Magnific's images: ten a call, asked again while `more`, then all from the day's keep
  const ids: string[] = IT.modelsOf('magnific').map((m: any) => m.id);
  const first = await ask('image', 'magnific', 'jwt-add');
  assertEquals([first.res.status, first.body.unit, first.body.per, Object.keys(first.body.prices).length, first.body.more], [200, 'credits', 'image', Math.min(10, ids.length), ids.length > 10], JSON.stringify(first.body));
  const done = await all('image', 'magnific', 'jwt-add');
  assertEquals([Object.keys(done.body.prices).length, done.body.more, Object.values(done.body.prices).every((v) => v === 50)], [ids.length, false, true]);
  const sims = () => F.bridge.calls.filter((c: any) => c.name === 'simulate_cost' && c.args.tool === 'images_generate');
  assertEquals([sims().length, sims()[0].args.arguments.aspectRatio, sims()[0].args.arguments.mode], [ids.length, '1:1', ids[0]], 'one image, square — the default size');
  await ask('image', 'magnific', 'jwt-edit'); assertEquals(sims().length, ids.length, 'kept for everyone a day');
  (deps as any).now = () => '2026-11-02T13:00:00.000Z'; await ask('image', 'magnific', 'jwt-add'); assert(sims().length > ids.length, 'a day later asked again');
  (deps as any).now = () => NOW;
  // Magnific's video: a second at 720p, silent, in the model's first way
  const mv = await all('video', 'magnific');
  const vsim = F.bridge.calls.find((c: any) => c.name === 'simulate_cost' && c.args.tool === 'video_generate');
  assertEquals([mv.body.per, mv.body.unit, vsim.args.arguments.resolution, vsim.args.arguments.withSoundEffects], ['second', 'credits', '720p', undefined], JSON.stringify(vsim.args.arguments));
  assert(Object.values(mv.body.prices).length > 0 && Object.values(mv.body.prices).every((v) => v === 400), JSON.stringify(mv.body.prices)); // 400 a second here
  // Higgsfield: a second of video in dollars; a source-video model (its length the video's) and a preset one have none
  const hv = await all('video', 'higgsfield');
  assertEquals([hv.body.unit, hv.body.more], ['usd', false]);
  assert(Object.values(hv.body.prices).every((v) => v === 0.06), JSON.stringify(hv.body.prices));
  const HVT = (globalThis as any).IBVideoTools; const src = HVT.tool('higgsfield').models.find((m: any) => m.clip && m.clip.source);
  if (src) assert(hv.body.none.includes(src.id), 'a source-video model: none');
  assert(ests.some((e) => e.input.resolution === '720p') && ests.every((e) => e.input.generate_audio !== true && e.input.sound !== 'on'), '720p where the model makes it, and silent');
  // Higgsfield's images: its estimate, or a row of ours it will not price = the reserve said «لحد» (upto)
  const hi = await all('image', 'higgsfield', 'jwt-add');
  const soul = IT.modelsOf('higgsfield').find((m: any) => /soul/.test(m.id));
  assertEquals([hi.body.prices[soul.id], hi.body.upto.includes(soul.id)], [0.3, true]);
  // the platform down before any price: said, nothing kept
  const D = setup({ vault: { ...LINKED }, bridge: fakeBridge({ simulate_cost: () => { throw new BridgeError('busy', 429); } }), seed: structuredClone(VID_SEED) });
  const busy = await call(D.deps, { action: 'model_prices', kind: 'image', tool: 'magnific' }, 'jwt-add');
  assertEquals([busy.res.status, D.db.rows('sync_state').some((r: any) => r.key === 'model_prices')], [429, false]);
  // not linked: no price asked
  const N = setup({ seed: structuredClone(VID_SEED), bridge: F.bridge });
  assertEquals((await call(N.deps, { action: 'model_prices', kind: 'image', tool: 'magnific' }, 'jwt-add')).res.status, 503);
  assertFalse(JSON.stringify(db.rows('sync_state').find((r: any) => r.key === 'model_prices')).includes('hf_key'), 'figures only');
});

// 2026-12-23-ai-models-live.md decision 6 / task 3: a Higgsfield model of the catalog of the day is made by the same input builder as the
// rows we wrote — every way it says it makes builds a body its own page's schema takes (its required fields filled, no field it does not
// know, an enum's value one of its own). On 23 Dec the whole documentation (102 endpoints) gave 133 bodies, none refused.
Deno.test('2026-12-23-ai-models-live.md task 3: every Higgsfield row of the day\'s catalog builds a body its page\'s schema takes', async () => {
  const IT = (globalThis as any).IBImageTools;
  const DOCS = await Deno.readTextFile(new URL('../../../tests/fixtures/higgsfield-docs-sample.txt', import.meta.url));
  const L = hfParseDocs(DOCS); const byId = new Map(L.map((e: any) => [e.id, e]));
  const known = { image: IT.tool('higgsfield').models.map((m: any) => m.id), video: [...new Set(HV.tool('higgsfield').models.map((m: any) => m.ep))] };
  const r = hfLiveOf(L, known)!;
  try {
    HV.setLive('higgsfield', r.video); IT.setLive('higgsfield', r.image);
    const PH = 'https://d8j0ntlcm91z4.cloudfront.net/x.png'; const PV = 'https://d8j0ntlcm91z4.cloudfront.net/x.mp4';
    const bad: string[] = []; let n = 0;
    const check = (label: string, ep: string, body: any) => {
      const e: any = byId.get(ep); if (!e || !e.schema) return; // a page of the sample without its schema
      const props = e.schema.properties || {}; const reqd: string[] = Array.isArray(e.schema.required) ? e.schema.required : []; n++;
      const miss = reqd.filter((k) => !(k in body)); const extra = Object.keys(body).filter((k) => !(k in props));
      const enumBad = Object.entries(body).filter(([k, v]) => props[k] && Array.isArray(props[k].enum) && !props[k].enum.includes(v));
      if (miss.length || extra.length || enumBad.length) bad.push(label + ' ' + JSON.stringify({ miss, extra, enumBad }));
    };
    for (const m of HV.tool('higgsfield').models) for (const way of (m.ways || ['image'])) {
      const body = higgsfieldInput(m, { way, prompt: 'p', image: PH, end: PH, refs: [PH, PH], video: PV, seconds: 5, quality: '720p', shape: '9:16', audio: true, preset: '00000000-0000-4000-8000-000000000000' } as any);
      if (!body) { bad.push('no body ' + m.id + ' ' + way); continue; }
      check('video ' + m.id + ' ' + way, HV.endpoint(m), body);
    }
    for (const m of IT.modelsOf('higgsfield')) {
      const S = m.hf || {}; const out: any = { prompt: 'p' };
      const ratio = IT.ratioOf('higgsfield', m.id, '1080x1080'); if (ratio) out.aspect_ratio = ratio;
      const res = IT.resOf('higgsfield', m.id, '2k'); if (res && (m.res || []).includes(res)) out.resolution = res;
      if (S.q && (m.quality || []).length) out.quality = m.quality.includes('high') ? 'high' : m.quality[m.quality.length - 1];
      const refs = [PH, PH].slice(0, Math.max(0, m.refs)); if (S.img && refs.length) out[S.img] = S.list ? refs : refs[0];
      check('image ' + m.id, m.id, out);
    }
    assertEquals(bad, []); assert(n >= 10, 'the sample\'s pages checked: ' + n);
  } finally { IT.setLive('higgsfield', null); HV.setLive('higgsfield', null); }
});

// the API's own schema (its discovery document, revision 20261223): generateContent, imageConfig.aspectRatio, inlineData, the finish reasons
Deno.test('Gemini (providers/gemini-image.ts): the photo and the pieces then the words, the nearest ratio, the key in its header only; the picture is the part that is not a thought; what it will not draw = refused, no picture for another reason = an error; every model of its list by its own name', async () => {
  const seen: any[] = []; let next: any = {}; let status = 200;
  const G = geminiImage({ GEMINI_API_KEY: 'g-key' }, ((url: string, init: any) => { seen.push({ url, headers: init.headers, body: JSON.parse(init.body) }); return Promise.resolve(new Response(JSON.stringify(next), { status })); }) as any);
  const ask = (model: string, w = 1200, h = 900) => G.generate({ model, prompt: 'put the sofa', width: w, height: h, count: 1, references: [{ bytes: new Uint8Array([1, 2, 3]), mime: 'image/jpeg' }, { bytes: new Uint8Array([4]), mime: 'image/webp' }] } as any);
  const pic = (b: number[], more = {}) => ({ inlineData: { mimeType: 'image/png', data: btoa(String.fromCharCode(...b)) }, ...more });
  // a model that thinks: a draft of its thinking first, then the picture
  next = { candidates: [{ finishReason: 'STOP', content: { parts: [{ text: 'let me see', thought: true }, pic([9, 9], { thought: true }), { text: 'Here it is' }, pic([7, 8, 9])] } }] };
  const out = await ask('gemini-nano-banana-3'); assertEquals([out.images.length, [...out.images[0].bytes], out.images[0].mime, out.credits], [1, [7, 8, 9], 'image/png', null]);
  assertEquals(seen[0].url, 'https://generativelanguage.googleapis.com/v1beta/models/gemini-nano-banana-3:generateContent'); assertEquals(seen[0].headers['x-goog-api-key'], 'g-key'); assertFalse(JSON.stringify([seen[0].url, seen[0].body]).includes('g-key'));
  assertEquals(seen[0].body, { contents: [{ role: 'user', parts: [{ inlineData: { mimeType: 'image/jpeg', data: 'AQID' } }, { inlineData: { mimeType: 'image/webp', data: 'BA==' } }, { text: 'put the sofa' }] }], generationConfig: { responseModalities: ['IMAGE'], imageConfig: { aspectRatio: '4:3' } } });
  await ask('gemini-2.5-flash-image', 900, 1200); assertEquals(seen[1].body.generationConfig.imageConfig.aspectRatio, '3:4');
  for (const m of GEMINI_IMAGE_MODELS) { await ask(m); assert(seen.at(-1).url.includes('/models/' + m + ':generateContent'), m); }
  const kind = async (answer: any, st = 200) => { next = answer; status = st; try { await ask('gemini-nano-banana-3'); return 'ok'; } catch (e) { return (e as ProviderError).kind; } finally { status = 200; } };
  for (const r of ['SAFETY', 'PROHIBITED_CONTENT', 'IMAGE_SAFETY', 'IMAGE_PROHIBITED_CONTENT', 'IMAGE_RECITATION', 'RECITATION']) assertEquals(await kind({ candidates: [{ finishReason: r }] }), 'refused', r);
  assertEquals(await kind({ promptFeedback: { blockReason: 'PROHIBITED_CONTENT' } }), 'refused');
  for (const r of ['NO_IMAGE', 'IMAGE_OTHER', 'STOP']) assertEquals(await kind({ candidates: [{ finishReason: r, content: { parts: [{ text: 'sorry' }] } }] }), 'ai_error', r);
  assertEquals([await kind({}, 429), await kind({}, 503), await kind({}, 403), await kind({ error: { status: 'NOT_FOUND', message: 'models/x is not found' } }, 404)], ['busy', 'busy', 'not_configured', 'ai_error']);
});

// ---------------------------------------------------------------- «تخيّل»: the shopper's own picture (part two — decisions 15 and 33)
const GPT = { tool: 'openai', model: 'gpt-image-2' }; const NANO = { tool: 'gemini', model: 'gemini-2.5-flash-image' };
const shopMount = (shop_ai: any, o: { replies?: unknown[]; env?: Record<string, string>; week?: number; on?: boolean; rate?: boolean; cap?: boolean; each?: number; ai?: any; hours?: any[] } = {}) => {
  const seed = imgSeed({}); seed.products = seed.products.map((p: any) => ({ ...p, status: 'publish' })).concat([{ id: 4003, sku: 'D', name: 'Draft', lang: 'en', status: 'draft', image_url: null }]);
  Object.assign(seed.products.find((p: any) => p.id === 4001), { name: 'Rattan Sofa', category_ids: [4482], attrs: { size: ['200*90*80 cm'] } });
  seed.woo_categories = [{ id: 241, name: 'Furniture', parent_id: 0 }, { id: 4482, name: 'Sofas', parent_id: 241 }]; seed.imagine_rate = o.hours ?? [];
  const x = imgMount(seed, o) as any; x.took = 0; x.back = 0; x.rate = []; x.deps.providers.cloudflare = x.deps.provider;
  let left = o.week ?? 2;
  x.deps.db.rpc = ((orig: any) => async (name: string, args: any) => {
    if (name === 'imagine_cfg') return { data: { ...ROOM_CFG(o.ai ?? { tool: 'magnific', model: NB }), on: o.on ?? true, room_week: o.week ?? 2, shop_ai, ...(o.each ? { shop_each: o.each } : {}) }, error: null };
    if (name === 'imagine_rate_take') { x.rate.push(args); return { data: o.rate ?? true, error: null }; }
    if (name === 'ai_run_start' && o.cap) { await x.deps.db.from('ai_runs').insert({ created_by: null, action: 'image', source: 'tool', label: args.p_row.label, status: 'cap', error: 'ai_cap' }); return { data: { result: 'cap' }, error: null }; }
    if (name === 'imagine_room_take') { if (args.p_back) { x.back++; left++; return { data: true, error: null }; } if (left <= 0) return { data: false, error: null }; left--; x.took++; return { data: true, error: null }; }
    return orig(name, args);
  })(x.deps.db.rpc);
  return x;
};
const KEYS = { OPENAI_API_KEY: 'sk-x', GEMINI_API_KEY: 'g-x' };
const KLEIN = { tool: 'cloudflare', model: 'flux-2-klein-4b' }; const CF_KEYS = { ...KEYS, CLOUDFLARE_ACCOUNT_ID: 'a'.repeat(32), CLOUDFLARE_API_TOKEN: 'cf-token-0123456789abcdef' };
const PHOTO = 'data:image/jpeg;base64,' + btoa(String.fromCharCode(0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1, 1, 0, 0, 1));
const scall = (deps: any, extra: any = {}) => call(deps, { action: 'imagine_shop', room: 'living', style: 'boho', items: [4001], ...extra }, null);

Deno.test('«تخيّل» phase 8: the shopper\'s room — no sign-in; the page on and the week\'s limit; the request checked; nothing asked of a tool for a refused one', async () => {
  const A = shopMount(GPT, { env: KEYS });
  for (const [extra, field] of [[{ room: 'kitchen' }, 'room'], [{ style: 'nope' }, 'style'], [{ items: [] }, 'items'], [{ items: [1, 2, 3, 4, 5, 6] }, 'items'], [{ palette: ['red'] }, 'palette'],
    [{ size: { L: 1, W: 4 } }, 'size'], [{ spot: { x: 120, y: 3 } }, 'spot'], [{ spot: { x: 20, y: 3, w: 2 } }, 'spot'], [{ photo: PHOTO, shape: 'round' }, 'shape'], [{ photo: 'data:image/jpeg;base64,AAAA' }, 'photo'],
    [{ photo: 'https://x.test/a.jpg' }, 'photo'], [{ items: [4003] }, 'items'], [{ room: null }, 'room'], [{ room: null, photo: PHOTO, items: [4001, 4002] }, 'room']] as [any, string][]) {
    const r = await scall(A.deps, extra); assertEquals([r.res.status, r.body.field], [400, field], JSON.stringify(extra));
  }
  assertEquals([A.asked.length, A.took], [0, 0]);
  assertEquals((await scall(shopMount(GPT, { on: false }).deps)).body.error, 'off');
  assertEquals((await scall(shopMount(GPT, { week: 0 }).deps)).body.error, 'closed');
  assertEquals((await scall(shopMount(GPT, { rate: false }).deps)).res.status, 429);
});

Deno.test('«تخيّل» decision 33: a visitor\'s picture is made by the shoppers\' own tool only — none chosen, a tool that keeps the photo, a model of words only, or a model that is gone = closed; the team\'s tool is never asked', async () => {
  for (const shop of [undefined, null, { tool: 'magnific', model: NB }, { tool: 'higgsfield', model: 'marketing-studio/image/sunburst' }, { tool: 'gemini', model: 'no-such-model' }, { tool: 'cloudflare', model: 'flux-1-schnell' }]) {
    const x = shopMount(shop, { env: CF_KEYS, ai: GPT }); const r = await scall(x.deps);
    assertEquals([r.res.status, r.body.error, x.took, x.asked.length, x.rate.length], [403, 'closed', 0, 0, 0], JSON.stringify(shop));
    assertEquals(x.B.bridge.calls.length, 0);
  }
  const each = shopMount(NANO, { env: KEYS, each: 7, replies: [{ images: [img()], credits: null }] }); await scall(each.deps); assertEquals(each.rate[0].p_max, 7, 'the admin\'s number for one visitor');
});

Deno.test('«تخيّل» the security review: one visitor has three hours\' worth in a day — then no tool is asked and the week\'s number is untouched; this ask is counted before the day is read, and a count that cannot be read lets nothing through; another visitor is not held by it', async () => {
  const tagOf = async () => { const x = shopMount(NANO, { env: KEYS, replies: [{ images: [img()], credits: null }] }); await scall(x.deps); return x.rate[0].p_tag; }; const tag = await tagOf(); // whose count it is
  const ask = async (hours: number[], o: { other?: boolean; broken?: boolean } = {}) => { // hours = his counts with this ask already in them (imagine_rate_take adds it)
    const y = shopMount(NANO, { env: KEYS, replies: [{ images: [img()], credits: null }], hours: hours.map((n, i) => ({ tag: o.other ? 'f'.repeat(64) : tag, hour: '2026-12-24T0' + i + ':00:00Z', n })) }); const order: string[] = [];
    const rpc = y.deps.db.rpc, from = y.deps.db.from.bind(y.deps.db); y.deps.db.rpc = (n: string, a: any) => { if (n === 'imagine_rate_take') order.push('take'); return rpc(n, a); };
    y.deps.db.from = (t: string) => { if (t !== 'imagine_rate') return from(t); order.push('read'); return o.broken ? { select: () => ({ eq: async () => ({ data: null, error: { message: 'down' } }) }) } : from(t); };
    const r = await scall(y.deps); assertEquals(order, ['take', 'read']); return [r.res.status, r.body.error ?? r.body.result, y.took, y.asked.length];
  };
  assertEquals(await ask([4, 4, 4, 1]), [429, 'day', 0, 0]);
  assertEquals(await ask([4, 4, 4]), [200, 'ok', 1, 1], 'the twelfth is made');
  assertEquals(await ask([90, 3]), [200, 'ok', 1, 1], 'the asks refused inside an hour are not pictures');
  assertEquals(await ask([4, 4, 4, 1], { other: true }), [200, 'ok', 1, 1]);
  assertEquals(await ask([1], { broken: true }), [429, 'busy', 0, 0]);
});

Deno.test('«تخيّل» phase 8: OpenAI — the room made with the shopper\'s photo as the base, answered as bytes and gone from the bucket; the week\'s place taken; no member on the run; no photo in the row', async () => {
  const A = shopMount(GPT, { env: KEYS, replies: [{ images: [img()], credits: null }] });
  const r = await scall(A.deps, { photo: PHOTO, palette: ['#D7A574'], size: { L: 4, W: 5 }, items: [4001, 4002] });
  assertEquals([r.res.status, r.body.result], [200, 'ok'], JSON.stringify(r.body).slice(0, 200));
  assert(r.body.image.startsWith('data:image/png;base64,'));
  assertEquals(Object.keys(A.storage).filter((k) => k.startsWith('imagine/shop/')), [], 'nothing kept in the bucket');
  const q = A.asked[0]; assertEquals(q.refs.length, 2, 'the photo and the piece with a photo'); assertEquals(q.refs[0][0], 'image/jpeg');
  assert(q.prompt.includes('Edit the first image') && !q.prompt.includes('4 by 5') && !q.prompt.includes('#D7A574'), q.prompt); // the size and the walls are the photo's own when there is one
  assertEquals([A.took, A.rate[0].p_max], [1, 4]);
  const run = A.db.rows('ai_runs').at(-1); assertEquals(run.created_by ?? null, null); assert(/^تخيّل · عميل · ليفينج · [0-9a-f]{8}$/.test(run.label), run.label);
  assertFalse(JSON.stringify(run).includes('base64'), 'no photo in the run');
  // the week used up
  const B = shopMount(GPT, { env: KEYS, week: 1, replies: [{ images: [img()], credits: null }, { images: [img()], credits: null }] });
  assertEquals((await scall(B.deps)).body.result, 'ok');
  assertEquals((await scall(B.deps)).body.error, 'week');
});

Deno.test('«تخيّل» decision 32: one piece in the shopper\'s own photo — no room asked, the photo\'s shape kept, the tool told the piece, where it stands, its real size and its spot', async () => {
  const A = shopMount(NANO, { env: KEYS, replies: [{ images: [img()], credits: null }] });
  const r = await scall(A.deps, { room: null, style: null, photo: PHOTO, shape: 'tall', spot: { x: 40.4, y: 68, w: 38 } });
  assertEquals([r.res.status, r.body.result], [200, 'ok'], JSON.stringify(r.body).slice(0, 200));
  const q = A.asked[0]; assertEquals([q.model, q.width, q.height, q.refs.length], ['gemini-2.5-flash-image', 1200, 1600, 2]);
  for (const w of ['(Rattan Sofa)', 'standing on the floor', '40% from the left edge and 68% from the top edge', '38% of the picture\'s width', '200 × 90 × 80 cm', 'Keep the rest of the first image exactly as it is']) assert(q.prompt.includes(w), w + ' | ' + q.prompt);
  assert(/^تخيّل · عميل · قطعة في أوضته · /.test(A.db.rows('ai_runs').at(-1).label));
  // a piece whose own photo cannot be read: nothing is asked and the week's place comes back
  const N = shopMount(NANO, { env: KEYS }); N.deps.fetch = async () => new Response('gone', { status: 404 });
  const n = await scall(N.deps, { room: null, photo: PHOTO }); assertEquals([n.res.status, N.asked.length, N.took, N.back], [503, 0, 1, 1], JSON.stringify(n.body));
});

Deno.test('«تخيّل» phase 8: the week\'s place comes back only when nothing was spent', async () => {
  const F = shopMount(GPT, { env: {} }); // no key = not_configured
  const f = await scall(F.deps); assertEquals([f.res.status, f.body.error, F.took, F.back], [503, 'unavailable', 1, 1]);
  // a failure after the tool may have charged (502) keeps the week's place
  const E = shopMount(GPT, { env: KEYS, replies: [new Error('boom')] as any });
  const e = await scall(E.deps); assertEquals([e.res.status, e.body.error, E.took, E.back], [503, 'unavailable', 1, 0], JSON.stringify(e.body));
  // the tool busy after it was asked (429 from the tool) keeps it too; the tool's own refusal gives it back
  const Bz = shopMount(GPT, { env: KEYS, replies: [new ProviderError('busy')] as any });
  const bz = await scall(Bz.deps); assertEquals([bz.res.status, Bz.took, Bz.back], [429, 1, 0], JSON.stringify(bz.body));
  const Rf = shopMount(GPT, { env: KEYS, replies: [new ProviderError('refused')] as any });
  const rf = await scall(Rf.deps); assertEquals([rf.body.result, Rf.took, Rf.back], ['refused', 1, 1], JSON.stringify(rf.body));
  // the AI's monthly cap reached: the reservation's «cap» row, nothing spent — the place back
  const Cp = shopMount(GPT, { env: KEYS, cap: true });
  const cp = await scall(Cp.deps); assertEquals([cp.res.status, Cp.took, Cp.back, Cp.db.rows('ai_runs').at(-1).status], [503, 1, 1, 'cap'], JSON.stringify(cp.body));
  // the answer-later action is gone with the tools that needed it
  const g = await call(Cp.deps, { action: 'imagine_shop_fetch', run_id: 1, key: '00000000-0000-4000-8000-000000000000' }, null); assert(g.res.status === 400 || g.res.status === 401, String(g.res.status));
});

// Safwat 29 Dec («ضيف Cloudflare المجانية»): the free tool, and what is its own — four photos at most, one megapixel, and a share of each day
Deno.test('«تخيّل» decision 37: Cloudflare makes a visitor\'s picture for free — never held by the AI\'s month cap; one megapixel in the photo\'s own shape; four photos at most, the shopper\'s own first; and the answer says how many pieces are in it', async () => {
  const five = [4001, 4101, 4102, 4103, 4104];
  const ask = async (shop: any, extra: any) => {
    const x = shopMount(shop, { env: CF_KEYS, replies: [{ images: [img()], credits: null }] }); const caps: any[] = [];
    await x.db.from('products').insert(five.slice(1).map((id) => ({ id, sku: 'S' + id, name: 'Vase ' + id, lang: 'en', status: 'publish', trashed_at: null, image_url: 'https://woo.test/wp-content/uploads/' + id + '.jpg' })));
    const rpc = x.deps.db.rpc; x.deps.db.rpc = (n: string, a: any) => { if (n === 'ai_run_start') caps.push([a.p_cap, a.p_reserve]); return rpc(n, a); };
    const r = await scall(x.deps, extra); assertEquals([r.res.status, r.body.result], [200, 'ok'], JSON.stringify(r.body).slice(0, 200)); return { q: x.asked[0], body: r.body, caps, run: x.db.rows('ai_runs').at(-1) };
  };
  const one = await ask(KLEIN, { room: null, style: null, photo: PHOTO, shape: 'tall', spot: { x: 40, y: 68, w: 38 } });
  assertEquals([one.q.model, one.q.width, one.q.height, one.q.refs.length, one.body.pieces], ['flux-2-klein-4b', 864, 1152, 2, 1]);
  assertEquals(one.caps, [[null, 0]], 'no dollar held and no cap asked'); assertEquals([one.run.status, one.run.tool, Number(one.run.cost_usd)], ['ok', 'cloudflare', 0]);
  const mine = await ask(KLEIN, { items: five, photo: PHOTO }); assertEquals([mine.q.width, mine.q.height, mine.q.refs.length, mine.q.refs[0][0], mine.body.pieces], [1152, 864, 4, 'image/jpeg', 3]);
  assert(mine.q.prompt.includes('the fourth image: Vase 4102') && !mine.q.prompt.includes('Vase 4103'), mine.q.prompt); // the tool is told of the pieces it was given photos of, no others
  assertEquals((await ask(KLEIN, { items: five })).body.pieces, 4, 'no photo of the room: one piece more');
  const nano = await ask(NANO, { items: five, photo: PHOTO }); assertEquals([nano.q.width, nano.q.refs.length, nano.body.pieces], [1600, 6, 5], 'the others as before');
});

Deno.test('«تخيّل» decision 37: Cloudflare\'s free share of the day used up = «today»: nothing spent and the week\'s place back; the visitors after it are answered at once, with nothing asked, counted or written; it is over with the UTC day, or with the next picture the tool makes; another tool is not held by it', async () => {
  const used = () => new ProviderError('credits_low', 429); const made = () => ({ images: [img()], credits: null }); const mark = (x: any) => x.db.rows('sync_state').find((r: any) => r.key === 'cloudflare_state');
  const A = shopMount(KLEIN, { env: CF_KEYS, week: 5, replies: [used(), made(), used(), made(), made()] as any });
  const a = await scall(A.deps); assertEquals([a.res.status, a.body, A.took, A.back, A.asked.length], [429, { error: 'today' }, 1, 1, 1]);
  const run = A.db.rows('ai_runs').at(-1); assertEquals([run.status, run.error, Number(run.cost_usd), run.output.provider], ['error', 'credits_low', 0, 'cloudflare']);
  assertEquals([mark(A).value, mark(A).updated_at], [{ low: true, at: NOW }, NOW], 'imagine_public reads its time (0432)');
  const b = await scall(A.deps); assertEquals([b.res.status, b.body, A.took, A.rate.length, A.asked.length, A.db.rows('ai_runs').length], [429, { error: 'today' }, 1, 1, 1, 1], 'no count, no run, no call: a run failed for each of them would be a fault to the developer');
  // the day turns at 00:00 UTC
  A.deps.now = () => new Date(Date.parse(NOW.slice(0, 10) + 'T00:00:00Z') + 24 * 3600_000).toISOString();
  assertEquals((await scall(A.deps)).body.result, 'ok');
  // used up again, and the team makes one after it (the account went to a paid plan): the visitors are let in at once
  assertEquals((await scall(A.deps)).body.error, 'today'); assertEquals((await scall(A.deps)).body.error, 'today'); assertEquals(A.asked.length, 3);
  const t = await call(A.deps, { action: 'create', source: 'text', shape: 'home', prompt: 'a bag', ...KLEIN }, 'jwt-edit'); assertEquals([t.res.status, t.body.result], [200, 'ok'], JSON.stringify(t.body)); assertEquals(mark(A).value.low, false);
  assertEquals((await scall(A.deps)).body.result, 'ok');
  // the mark is Cloudflare's alone
  const G = shopMount(NANO, { env: CF_KEYS, replies: [made()] as any }); await G.deps.db.from('sync_state').upsert({ key: 'cloudflare_state', value: { low: true, at: NOW }, updated_at: NOW }, { onConflict: 'key' }); assertEquals((await scall(G.deps)).body.result, 'ok');
});

Deno.test('decision 37: Cloudflare\'s day used up on the team\'s own pictures = 402 credits_low by its name (the catalog\'s way and the providers\' one), «رصيده خلص» in image_tools and beside its price that UTC day only; a minute\'s «busy» is not it', async () => {
  const set = [{ section: 'ai', data: { providers: { image: { default: 'cloudflare', tools: {}, models: { cloudflare: 'flux-2-klein-4b' } } } } }];
  const mount = (settings: any[], replies: unknown[]) => { const x = imgMount(imgSeed({}, {}, settings), { env: CF_KEYS, replies }) as any; x.deps.providers.cloudflare = x.deps.provider; return x; };
  const lowOf = async (x: any) => [(await call(x.deps, { action: 'image_tools' }, 'jwt-add')).body.low, (await call(x.deps, { action: 'image_price', ...KLEIN }, 'jwt-add')).body.low ?? false];
  const make = (x: any, extra: any = {}) => call(x.deps, { action: 'create', source: 'text', shape: 'home', prompt: 'a bag', ...extra }, 'jwt-edit');
  for (const [settings, extra] of [[[], KLEIN], [set, {}]] as [any[], any][]) {
    const x = mount(settings, [new ProviderError('busy', 429), new ProviderError('credits_low', 429), { images: [img()], credits: null }]);
    const busy = await make(x, extra); assertEquals([busy.res.status, busy.body.error, busy.body.provider], [429, 'busy', 'cloudflare'], JSON.stringify(busy.body)); assertEquals(await lowOf(x), [[], false]);
    const r = await make(x, extra); assertEquals([r.res.status, r.body.error, r.body.provider], [402, 'credits_low', 'cloudflare'], JSON.stringify(r.body)); assertEquals(await lowOf(x), [['cloudflare'], true]);
    const run = x.db.rows('ai_runs').at(-1); assertEquals([run.status, run.error, Number(run.cost_usd)], ['error', 'credits_low', 0]);
    const now = x.deps.now; x.deps.now = () => new Date(Date.parse(NOW) + 24 * 3600_000).toISOString(); assertEquals(await lowOf(x), [[], false], 'yesterday\'s share'); x.deps.now = now;
    assertEquals((await make(x, extra)).body.result, 'ok'); assertEquals(await lowOf(x), [[], false], 'a picture made: there is some of it again');
  }
});

Deno.test('2026-12-23-ai-models-live.md decision 12 (the live test of 23 Dec — the account\'s credits all spent): Magnific refusing images_generate while the account\'s balance is under the price = 402 credits_low, nothing spent, the run says so with its model, and «رصيده خلص» on the account in image_tools, its price and video_tools; a refusal with credits enough stays Magnific\'s own; its next accepted image, the day\'s read of its lists and the admin\'s «اختبار الربط» finding credits take the state away', async () => {
  let balance: unknown = { plan: { productName: 'Plus', tier: 'magnific', isPaidPlan: true }, credits: { available: 0, totalPlan: 630000, spent: 630000 } }; let refuse = true;
  const A = imgMount(imgSeed({}, {}), { tools: {
    images_generate: () => { if (refuse) throw new BridgeError('mcp_error', null, 'Insufficient credits'); return { creations: [{ identifier: 'im-9' }] }; },
    account_balance: () => balance,
  } });
  const ask = () => call(A.deps, { action: 'create', source: 'text', shape: 'home', prompt: 'a bag', tool: 'magnific', model: NB }, 'jwt-add');
  const lowOf = async () => (await call(A.deps, { action: 'image_tools' }, 'jwt-add')).body.low;
  const f = await ask();
  assertEquals([f.res.status, f.body.error, f.body.provider], [402, 'credits_low', 'magnific'], JSON.stringify(f.body));
  const run = A.db.rows('ai_runs').at(-1);
  assertEquals([run.status, run.error, Number(run.credits), run.model, run.tool], ['error', 'credits_low', 0, NB, 'magnific_img'], 'nothing spent — the run says why, with its model');
  assertFalse(JSON.stringify(f.body).includes('630000'), 'no figure of the account in the answer');
  assertEquals(await lowOf(), ['magnific']);
  assertEquals((await call(A.deps, { action: 'image_price', tool: 'magnific', model: NB }, 'jwt-add')).body.low, true, 'the exact price says it too');
  assertEquals((await call(A.deps, { action: 'video_tools' }, 'jwt-mkt')).body.low, ['magnific'], 'the same credits make its clips');
  // a refusal while the account has credits enough: Magnific's own words (502), the state gone — the balance said there are credits
  balance = { credits: { available: 500 } };
  const o = await ask();
  assertEquals([o.res.status, o.body.error], [502, 'mcp_error'], JSON.stringify(o.body));
  assertEquals(await lowOf(), []);
  // no balance read (the call failing) = the refusal as before and the state as it was
  balance = null; A.B.bridge.calls.length = 0;
  const n = await ask(); assertEquals([n.res.status, n.body.error], [502, 'mcp_error']);
  assert(A.B.bridge.calls.some((c: any) => c.name === 'account_balance'), 'the balance asked only after a refusal');
  // the admin's «اختبار الربط» finding no credits sets it; an accepted image takes it away
  balance = { plan: { productName: 'Plus' }, credits: { available: 0 } };
  assertEquals((await call(A.deps, { action: 'bridge_balance' }, 'jwt-admin')).body.credits.available, 0);
  assertEquals(await lowOf(), ['magnific']);
  refuse = false;
  const ok = await ask();
  assertEquals([ok.res.status, ok.body.result], [200, 'ok'], JSON.stringify(ok.body));
  assertEquals(await lowOf(), [], 'a generation accepted — the account has credits again');
  // an accepted image asks no balance
  A.B.bridge.calls.length = 0; await ask();
  assertFalse(A.B.bridge.calls.some((c: any) => c.name === 'account_balance'), 'never a read on the happy path');
  // the admin's read with credits takes a state away
  balance = { credits: { available: 0 } }; await call(A.deps, { action: 'bridge_balance' }, 'jwt-admin'); assertEquals(await lowOf(), ['magnific']);
  balance = { credits: { available: 120 } }; await call(A.deps, { action: 'bridge_balance' }, 'jwt-admin'); assertEquals(await lowOf(), []);
});

// ---------------- Safwat 27 Dec (docs/superpowers/plans/2026-12-27-products-fixes.md decision 4): the images tool's flow on Magnific
Deno.test('bridge_tool: one product, the shots picked → its photos up once, a generator a shot with its copies and the asked ratio on the tool\'s page; the member\'s last flow; its results into his folder, each once', async () => {
  const F = flowBridge(); const ups = campaignBridge(F);
  const seed = { ...MKT_SEED, shot_prompts: [{ id: 1, category: 'كرسي', shot: 1, name: 'كرسي 1', prompt: 'CHAIR FOCUS', negative: 'people' }, { id: 2, category: 'كرسي', shot: 2, name: 'كرسي 2', prompt: 'CHAIR ENV', negative: null }] };
  const { deps, db } = setup({ seed, storage: { ...MKT_FILES }, vault: { ...LINKED }, bridge: F.bridge });
  const ask = (extra: any, jwt = 'jwt-add') => call(deps, { action: 'bridge_tool', source: 'image', product_id: 4001, size: '1080x1080', count: 2, shots: { category: 'كرسي' }, ...extra }, jwt);
  assertEquals((await ask({}, 'jwt-mkt')).res.status, 401);
  for (const [x, field] of [[{ shots: {} }, 'shots'], [{ shots: { category: 'مش موجودة' } }, 'category'], [{ count: 9 }, 'count'], [{ size: 'x' }, 'size'], [{ photos: ['https://evil.test/wp-content/uploads/a.jpg'] }, 'photos'], [{ product_id: null }, 'image']] as any[]) assertEquals((await ask(x)).body.field, field, field);
  assertEquals(ups.length, 0, 'a refused ask sends nothing');
  const r = await ask({ shots: { category: 'كرسي', sizes: ['40×50'], shape: 'home', prompt: 'on a wooden table' } });
  assertEquals([r.res.status, r.body.shots, r.body.images], [200, 5, 10]);
  const gens = F.created.filter((n) => n.nodeType === 'image-generator');
  assertEquals(gens.map((g) => [g.data.numberOfGenerations, g.data.aspectRatio]), Array(5).fill([2, '1:1']));
  assert(gens[0].data.prompt.startsWith('CHAIR FOCUS')); assertEquals([gens[0].data.negativePrompt, gens[1].data.negativePrompt], ['people', undefined]); assert(gens[4].data.prompt.includes('on a wooden table'));
  assertEquals([ups.length, F.pages.map((p) => p.name), F.bridge.calls.filter((c: any) => c.name === 'spaces_run').length], [1, ['أداة الصور'], 0]);
  const last = await call(deps, { action: 'bridge_tool_last' }, 'jwt-add'); assertEquals([last.body.flow.shots, last.body.flow.product_id, last.body.flow.url], [5, 4001, r.body.url]);
  assertEquals((await call(deps, { action: 'bridge_tool_fetch' }, 'jwt-add')).body.found, 0, 'not run yet');
  const outs = F.created.filter((n) => n.nodeType === 'list').map((n) => n.nodeId); F.outputs[outs[0]] = ['RES1', 'RES2']; F.outputs[outs[2]] = ['OFF'];
  const got = await call(deps, { action: 'bridge_tool_fetch' }, 'jwt-add');
  assertEquals([got.body.paths.length, got.body.failed, got.body.product_id, got.body.size.w, got.body.bucket], [2, 1, 4001, 1080, 'ai-images']);
  assertEquals(db.rows('ai_runs').at(-1).credits, 0);
  assertEquals((await call(deps, { action: 'bridge_tool_fetch' }, 'jwt-add')).body.paths, [], 'each result once');
  const words = await ask({ source: 'text', product_id: null, shots: { prompt: 'a macrame bag' } }); assertEquals([words.body.shots, ups.length], [1, 1], 'words alone: no photo');
});

// images-01 (Safwat 27 Dec): Cloudflare Workers AI — the card's two env vars, klein multipart for text and for an edit, schnell
// JSON, the picture's type from its own bytes, the neuron arithmetic of the free daily pool, and the probe that is the account's
// image catalogue. The shape is Cloudflare's own: POST /accounts/{id}/ai/run/@cf/… → { success, result: { image: "<base64>" } }.
// Safwat 29 Dec («في بيانات مش مقبولة في ال tool»): the catalog listed Cloudflare and the picker offered it, but the price and the
// generation had no branch for it — every pick came back 400 { field: 'tool' }
Deno.test('Cloudflare picked on a products page: a free price, an image made with its model and kept, never held by the AI cap; no key = said', async () => {
  const CF = { CLOUDFLARE_ACCOUNT_ID: 'a'.repeat(32), CLOUDFLARE_API_TOKEN: 'cf-token-0123456789abcdef' };
  const IT = (globalThis as any).IBImageTools;
  const caps: unknown[] = []; const spent = [{ section: 'ai', data: { monthly_limit_usd: 1 } }];
  const mount = (o: any = {}) => { const x = imgMount(imgSeed({}, {}, spent), { env: CF, ...o }); (x.deps as any).providers.cloudflare = x.deps.provider; const orig = (x.deps.db as any).rpc; (x.deps.db as any).rpc = (n: string, a: any) => { if (n === 'ai_run_start') caps.push([a.p_cap, a.p_reserve]); return orig(n, a); }; return x; };
  const A = mount({ replies: [{ images: [img()], credits: null }, { images: [img()], credits: null }] });
  const q = await call(A.deps, { action: 'image_price', ...KLEIN, size: '700x800', refs: 1 }, 'jwt-add');
  assertEquals([q.res.status, q.body], [200, { result: 'ok', tool: 'cloudflare', model: 'flux-2-klein-4b', unit: 'free', amount: 0 }]);
  const c = await call(A.deps, { action: 'create', source: 'text', shape: 'home', prompt: 'a macrame bag', ...KLEIN }, 'jwt-edit');
  assertEquals([c.res.status, c.body.result, c.body.credits, c.body.cost_usd, c.body.bucket], [200, 'ok', 0, 0, 'ai-images'], JSON.stringify(c.body));
  assertEquals(caps, [[null, 0]], 'nothing reserved and no dollar cap asked: a month past its AI cap still makes a free image');
  assertEquals([A.asked.at(-1).model, A.asked.at(-1).count], ['flux-2-klein-4b', 1]);
  const run = A.db.rows('ai_runs').at(-1); assertEquals([run.status, run.model, run.tool, Number(run.cost_usd), run.output.provider], ['ok', 'flux-2-klein-4b', 'cloudflare', 0, 'cloudflare']);
  const g = await call(A.deps, { ...GEN, slot: 1, ...KLEIN }, 'jwt-add'); // the studio's slot, the same way
  assertEquals([g.res.status, g.body.result, g.body.bucket], [200, 'ok', 'studio'], JSON.stringify(g.body));
  const none = await call(mount({ env: {} }).deps, { action: 'create', source: 'text', shape: 'home', prompt: 'a bag', ...KLEIN }, 'jwt-edit');
  assertEquals([none.res.status, none.body.error, none.body.provider], [503, 'not_configured', 'cloudflare']);
  // every platform of the catalog has a way to be made: a new one with no branch is caught here, not by a member
  for (const t of IT.TOOLS.filter((x: any) => x.id !== 'space')) {
    const r = await call(mount({ replies: [{ images: [img()], credits: null }] }).deps, { action: 'create', source: 'text', shape: 'home', prompt: 'a bag', tool: t.id, model: IT.modelsOf(t.id)[0].id }, 'jwt-edit');
    assert(!(r.res.status === 400 && r.body.field === 'tool'), t.id + ' is listed but toolImage has no branch for it');
  }
});

Deno.test('Cloudflare (providers/cloudflare.ts): klein takes multipart for text and for an edit, schnell takes JSON, the type comes from the bytes, and the probe lists the account catalogue', async () => {
  const seen: any[] = []; let next: any = { success: true, result: { image: btoa('\x89PNG\r\n\x1a\n') } }; let status = 200;
  const f = ((url: string, init: any) => { seen.push({ url, headers: init.headers, body: init.body }); return Promise.resolve(new Response(JSON.stringify(next), { status })); }) as any;
  const ACCOUNT = 'a'.repeat(32), TOKEN = 'cfut_' + 't'.repeat(40);
  const C = cloudflareImage({ CLOUDFLARE_ACCOUNT_ID: ACCOUNT, CLOUDFLARE_API_TOKEN: TOKEN }, f);
  const out = await C.generate({ model: 'flux-2-klein-4b', prompt: 'a copper lamp on a white table', width: 1024, height: 1024, count: 1, references: [] } as any);
  assertEquals([out.images.length, out.images[0].mime, out.credits], [1, 'image/png', null]);
  assertEquals(seen[0].url, 'https://api.cloudflare.com/client/v4/accounts/' + ACCOUNT + '/ai/run/' + CLOUDFLARE_IDS['flux-2-klein-4b']);
  assertEquals(seen[0].headers.Authorization, 'Bearer ' + TOKEN);
  assert(seen[0].body instanceof FormData, 'klein is multipart even for a prompt alone');
  assertEquals([seen[0].body.get('prompt'), seen[0].body.get('width'), seen[0].body.get('height')], ['a copper lamp on a white table', '1024', '1024']);
  // an edit: the same route with one input image, each under 512×512 as Cloudflare asks
  await C.edit({ model: 'flux-2-klein-4b', op: 'instruction', prompt: 'put it on a wooden shelf', image: { bytes: new Uint8Array([1, 2, 3]), mime: 'image/jpeg' }, options: {} } as any);
  assert(seen[1].body instanceof FormData); assertEquals(seen[1].body.get('input_image_0').size, 3); assertEquals(seen[1].body.get('prompt'), 'put it on a wooden shelf');
  // schnell: text only, JSON, its own frame
  await C.generate({ model: 'flux-1-schnell', prompt: 'a shelf', width: 512, height: 512, count: 1, references: [] } as any);
  assertEquals(seen[2].url, 'https://api.cloudflare.com/client/v4/accounts/' + ACCOUNT + '/ai/run/' + CLOUDFLARE_IDS['flux-1-schnell']);
  assertEquals(seen[2].headers['Content-Type'], 'application/json'); assertEquals(JSON.parse(seen[2].body), { prompt: 'a shelf', steps: 4 });
  // the answer's type from its own bytes, and what a call costs the day's pool
  assertEquals([mimeOf('iVBORw0KGgo'), mimeOf('/9j/4AAQ'), mimeOf('UklGRiQAAABXRUJQ')], ['image/png', 'image/jpeg', 'image/webp']);
  assertEquals([neuronsOf('flux-2-klein-4b', 1024, 1024), neuronsOf('flux-2-klein-4b', 1024, 1024, 1), neuronsOf('flux-1-schnell')], [104.2, 109.57, 172.8]);
  // the probe: the account's image catalogue, the same read the card's «اختبار الاتصال» makes
  next = { success: true, result: [{ name: '@cf/black-forest-labs/flux-2-klein-4b' }] };
  const pr = await C.probe();
  assertEquals(seen.at(-1).url, 'https://api.cloudflare.com/client/v4/accounts/' + ACCOUNT + '/ai/models/search?task=Text-to-Image&per_page=50');
  assertEquals(pr.result[0].name, '@cf/black-forest-labs/flux-2-klein-4b');
  // no card, no call; and what Cloudflare's statuses mean to the handler
  const none = cloudflareImage({}, f);
  const kind = async (fn: () => Promise<any>) => { try { await fn(); return 'ok'; } catch (e) { return (e as ProviderError).kind; } };
  assertEquals(await kind(() => none.generate({ model: 'flux-2-klein-4b', prompt: 'x', width: 512, height: 512, count: 1, references: [] } as any)), 'not_configured');
  assertEquals(await kind(() => cloudflareImage({ CLOUDFLARE_ACCOUNT_ID: ACCOUNT, CLOUDFLARE_API_TOKEN: TOKEN }, ((_u: string, _i: any) => Promise.resolve(new Response('{}', { status: 403 }))) as any).probe()), 'not_configured');
  next = { success: false, errors: [{ message: 'Account is out of neurons for today' }] }; status = 429;
  assertEquals(await kind(() => C.generate({ model: 'flux-2-klein-4b', prompt: 'x', width: 512, height: 512, count: 1, references: [] } as any)), 'busy');
  // decision 37 (2026-12-23-imagine.md): two 429s that are not the same — the day's free share used up (its code, or its words with no code) comes back
  // tomorrow, «out of capacity» in a minute (developers.cloudflare.com/workers-ai/platform/errors, read 29 Dec)
  for (const [error, is] of [[{ code: 3036, message: 'Account limited' }, 'credits_low'], [{ message: 'you have used up your daily free allocation of 10,000 neurons, please upgrade to Cloudflare\'s Workers Paid plan' }, 'credits_low'], [{ code: 3040, message: 'Capacity temporarily exceeded, please try again.' }, 'busy']] as [any, string][]) {
    next = { success: false, errors: [error], result: {} }; assertEquals(await kind(() => C.generate({ model: 'flux-2-klein-4b', prompt: 'x', width: 512, height: 512, count: 1, references: [] } as any)), is, JSON.stringify(error));
  }
  next = { success: false, errors: [{ message: 'prompt blocked by safety policy' }] }; status = 400;
  assertEquals(await kind(() => C.generate({ model: 'flux-2-klein-4b', prompt: 'x', width: 512, height: 512, count: 1, references: [] } as any)), 'refused');
  next = { success: true, result: {} }; status = 200;
  assertEquals(await kind(() => C.generate({ model: 'flux-2-klein-4b', prompt: 'x', width: 512, height: 512, count: 1, references: [] } as any)), 'ai_error');
});

Deno.test('B2b (29 Dec): create shape bundle — the pieces\' photos are the references, in the order the page sent; a piece with no readable photo = 400 reference with its ids and no call; a model that takes fewer photos is refused; products.add only', async () => {
  const runner = { id: 4003, sku: 'Y', name: 'Linen Runner', lang: 'en', image_url: 'https://woo.test/wp-content/uploads/r.jpg' };
  const { deps, asked, db, fetched } = setup({ seed: { ...SEED, products: [...SEED.products, runner] }, replies: [{ images: [img()], credits: 75 }, { images: [img()], credits: 75 }] });
  // one piece, its own photo as the reference, the run named after the bundle
  const r = await call(deps, { action: 'create', source: 'image', shape: 'bundle', product_ids: [4001], bundle_name: 'طقم البامبو', prompt: 'a beige bedroom, warm light' }, 'jwt-add');
  assertEquals([r.res.status, r.body.result, r.body.paths.length, asked[0].refs], [200, 'ok', 1, [['image/jpeg', 11]]]);
  assert(asked[0].prompt.includes('One photograph of these pieces together') && /in the order of the reference photos: 1\) /.test(asked[0].prompt), 'the pieces are named one by one');
  assertFalse(asked[0].prompt.includes('طقم البامبو'), 'the selling name is for the history: a model that reads a name writes it on the picture');
  assert(asked[0].prompt.endsWith('a beige bedroom, warm light'), 'the member\'s place comes last');
  assertEquals([db.rows('ai_runs')[0].label, db.rows('ai_runs')[0].source], ['صورة طقم · طقم البامبو', 'tool']);
  // a piece whose photo cannot be read: no image at all, and the server says which piece
  const bad = await call(deps, { action: 'create', source: 'image', shape: 'bundle', product_ids: [4001, 4002], bundle_name: 'طقم' }, 'jwt-add');
  assertEquals([bad.res.status, bad.body.field, bad.body.product_ids], [400, 'reference', [4002]]);
  assertEquals(asked.length, 1, 'no call was made for the refused one');
  // two pieces: two photos, named in the order the page sent
  await call(deps, { action: 'create', source: 'image', shape: 'bundle', product_ids: [4003, 4001], bundle_name: 'طقم' }, 'jwt-add');
  assertEquals([asked[1].refs.length, asked[1].prompt.includes('1) Linen Runner; 2) Boho Cushion.')], [2, true]);
  assertEquals(fetched.slice(-2).map((u) => u.split('/').pop()).sort(), ['c.jpg', 'r.jpg']);
  // a draft's picture: products.add — a member who only edits products, or sees them, gets 401
  assertEquals((await call(deps, { action: 'create', source: 'image', shape: 'bundle', product_ids: [4001] }, 'jwt-view')).res.status, 401);
  assertEquals((await call(deps, { action: 'create', source: 'image', shape: 'bundle', product_ids: [4001] }, 'jwt-edit')).res.status, 401);
  // a picked model that takes fewer photos than the pieces would leave one out in silence: refused before any photo is read
  const few = await call(deps, { action: 'create', source: 'image', shape: 'bundle', product_ids: [4001, 4002], tool: 'higgsfield', model: 'ideogram/v4.0' }, 'jwt-add');
  assertEquals([few.res.status, few.body.field], [400, 'model']);
  // the body: image only, one to four different pieces, nothing else with them
  assertEquals((await call(deps, { action: 'create', source: 'text', shape: 'bundle', product_ids: [4001] }, 'jwt-add')).body.field, 'source');
  assertEquals((await call(deps, { action: 'create', source: 'image', shape: 'bundle', product_ids: [4001, 4001] }, 'jwt-add')).body.field, 'product_ids');
  assertEquals((await call(deps, { action: 'create', source: 'image', shape: 'bundle', product_ids: [1, 2, 3, 4, 5] }, 'jwt-add')).body.field, 'product_ids');
});

Deno.test('B2b: parseCreate and shapePrompt of the bundle — the ids keep their order, and the words carry the name and the framing', () => {
  type Req = { req: { bundleIds: number[]; bundleName: string | null } }; type Bad = { field: string };
  const ok = parseCreate({ source: 'image', shape: 'bundle', product_ids: [3, 1, 2], bundle_name: 'Bamboo Set' }) as Req;
  assertEquals(ok.req.bundleIds, [3, 1, 2]);
  assertEquals(ok.req.bundleName, 'Bamboo Set');
  assertEquals((parseCreate({ source: 'image', shape: 'bundle', product_ids: [1, 1] }) as Bad).field, 'product_ids');
  assertEquals((parseCreate({ source: 'image', shape: 'bundle', product_ids: [] }) as Bad).field, 'product_ids');
  assertEquals((parseCreate({ source: 'image', shape: 'bundle', product_ids: [1], product_id: 1 }) as Bad).field, 'image');
  assertEquals(MAX_BUNDLE_REFS, 4);
  const p = shapePrompt('bundle', 'طقم البامبو', 'a beige bedroom', { pieces: ['Bamboo Mirror', ''] }) ?? '';
  assert(p.includes('1) Bamboo Mirror; 2) a handmade piece.') && p.includes('No piece that is not in the references') && p.includes(FRAME_NOTE) && p.endsWith('The place and the style: a beige bedroom'));
});
