// ai-content: the AI content of phase 5.3 (docs/superpowers/plans/2026-10-29-phase-5-3-ai-content.md), deployed with
// verify_jwt false; it authenticates here — a member's Authorization: Bearer <jwt> only, never a sync secret: the AI runs at a
// person's request (decision 3). Body { action, ...args }:
//   'write'  (the content tool; the admin or products.add = F or products.edit = F) { source: data | image | product, outputs,
//            langs, tone?, data?, current?, image?, product_id? } → { result: 'ok', out: { ar?, en? }, missing, model, cost_usd,
//            run_id }. For a product, its row, Arabic name, category paths, brands and main image come from the mirror (never
//            from the body); the page sends the product's current texts as `current`.
//   'studio' (the studio; the admin or products.add = F) { batch_id, index, want } → { result: 'ok', fields, missing, model,
//            cost_usd, run_id }: the item, its brand and photo (bucket studio), the site's categories and sku_colors read here.
//   'marketing' (phase 9.5.1 «التسويق», decision 10; the admin or marketing.create = F) { task: fill | rewrite | describe, campaign_id?,
//            piece?, slide?, kind?, text?, image? } → fill: { result: 'ok', fields } (a campaign piece's fields — and a carousel's
//            slides — from its campaign read here, never from the body); rewrite: { result: 'ok', text } (one field again: the
//            general idea, an image's idea, a caption, a headline, a subheadline, a badge, the media's notes); describe: { text } (a
//            design template's description from its image). Egyptian Arabic; ai_runs action 'marketing' (source campaign /
//            post / template) on the same monthly cap — no Magnific credits.
//   'assistant' (phase 12 T1, decision 8; any signed-in member) { mode: chat | filter, turns, context } → { result: 'ok', text,
//            actions, tools, model, cost_usd, run_id }: the header's assistant. Claude runs a tool loop on the server: `get_data`
//            reads our tables with the member's own JWT client (RLS and has_perm decide what they see — never the service role),
//            the client tools (navigate / filter_orders / set_period / sort_vendors / propose_entry, set_filter in the filter
//            mode) come back as `actions` for the page to execute with its own functions (a money entry is only a confirm card
//            there). At most MAX_TOOL_CALLS data reads a turn; the turn's calls are summed into one ai_runs row (action
//            'assistant', source chat / filter, label = the question). Claude only (tool use), the «buyer» text tool's model.
//   'agent' (0084, the owner 12 Nov; the admin or marketing.view F / P) { agent: buyer | designer | dev, chat_id?, question } →
//            { result: 'ok', text, imagePrompt? (the designer), chat, turns, model, cost_usd, run_id }: a member's chat with one
//            marketing assistant like Claude's — the chat is the member's own (another's / a deleted one = 404), its last turns
//            read from mkt_agent_messages, the admin's instructions from settings.marketing.agents, the buyer's ads numbers read
//            here; after the answer the server writes the question and the answer (and makes the chat on its first message,
//            named by it). Text only — nothing runs from a chat; ai_runs action 'marketing', source 'agent'.
//   'design_words' (design_can of the field's part — 2026-12-23-design-editor.md decision 50) { field, lang, context, avoid } → { text }
//   'category_name' (Safwat 22 Dec — 2026-12-22-category-ai.md; the admin or products.add = F) { name, from: en | ar, parent? } →
//            { result: 'ok', name, model, cost_usd, run_id }: a new category's name in the other language («قسم جديد»), the light model;
//            '' when the answer is not in that language (the page leaves the box). ai_runs studio / studio.
//   'trends' (comments decision 69; the admin or marketing.create) { focus? } → { result: 'ok', count, model, cost_usd, run_id }:
//            «آخر التريندات» of the designer — Claude with the web search server tool (the admin's preferred sites from
//            settings.marketing.trends.sources, if any) answers a JSON list; the rows whose link the search returned are written
//            to mkt_trends (0109) as one batch (the page shows the last ones; nothing is deleted). 503 not_ready before 0109, 502 no_search
//            when the search answered nothing. ai_runs action 'marketing', source 'trends' (the tokens and the searches).
// All only suggest: nothing is written to the site, the batch or the campaign (the page saves through product_save / IBStudio.save /
// IBMarketing.save).
// A request declined by the model's safety classifiers runs again on Anthropic's recommended model in the same call
// (fallbacks: "default"); still declined → 200 { result: 'refused' }. Every call is reserved first (ai_run_start: the member's
// throttle and the monthly cap in one locked step, a pending ai_runs row) and that row then holds its outcome (service role:
// the cleaned output and an error code only — never a prompt, an image or the key). Errors: 400 bad_request { field },
// 401 unauthorized, 404 not_found, 402 ai_cap (AI_MONTHLY_LIMIT_USD would be passed this Cairo month), 429 busy (Anthropic's
// rate limit or overload, a timeout, or THROTTLE calls of the member in 10 minutes),
// 503 not_configured (no ANTHROPIC_API_KEY — the owner sets it in the Edge Functions' secrets — or the key refused),
// 502 ai_error (no usable answer). One quick retry for a 429 / 5xx; a product photo Claude could not fetch is dropped once.
// The model, the effort and the monthly cap (decision 8): the settings row «ai» (the admin changes it from the content tool) wins,
// the secrets AI_CONTENT_MODEL / AI_CONTENT_EFFORT / AI_MONTHLY_LIMIT_USD are the fallback, then the defaults — read before every call.
import Anthropic from 'npm:@anthropic-ai/sdk@1.3.0';
import { bestName, nameMatches } from '../_shared/names.js';
import { filesLine } from '../_shared/agent-files.js';
import { planProducts, resolvePlan } from '../_shared/product-plan.js';
import '../_shared/ads-insight.js';
import { competitorQueries, dataReadBlock, liveAdsBlock, liveAdsRows, liveAdsUrl, researchBlock, researchOut, researchRequest } from '../_shared/agent-need.js';
import { createClient } from 'npm:@supabase/supabase-js@2.118.0';
import { DESIGN_FIELDS, cleanDesignWords, designWordsRequest, parseDesignWords } from '../_shared/design-words.js';
import { aiSettings, bundleRequest, categoryLines, categoryNameRequest, cleanBundle, cleanCategoryName, cleanExtract, cleanPrompts, cleanSellerLine, cleanSellerWords, cleanStudio, cleanWrite, costOf, extractRequest, line, parseBundle, parseCategoryName, parseExtract, parsePrompts, parseSellerLine, parseSellerWords, parseStudio, parseWrite, promptsRequest, readAnswer, sellerLineRequest, sellerWordsRequest, shotPromptRows, studioRequest, usageOf, writeRequest } from '../_shared/ai-content.js';
import { vaultEnv } from '../_shared/secrets.js';
import { AGENT_NAME } from '../_shared/campaign-draft.js';
import { LEGACY_AGENTS, agentBase, dataBlock, kbFor, seesOf } from '../_shared/ai-agents.js';
import { sourcesBlock, sourcesOf } from '../_shared/agent-sources.js';
import { figureRefusal, figureUnbacked, LINES, libraryBlock, needsDraft, needsHandoff, route as legalRoute } from '../_shared/legal.js';
import { OPEN as TEAM_OPEN, teamBlock, teamSummary } from '../_shared/agent-team.js';
import { cleanKbRewrite, kbRewriteRequest, parseKbRewrite } from '../_shared/agent-kb.js';
import { alertWriteRequest, cleanAlertWrite, parseAlertWrite } from '../_shared/alert-write.js';
import { AGENT_HISTORY, REQ_RULE, agentHistory, agentRequest, agentTitle, buyerRequest, campaignTarget, cleanAgent, cleanBuyer, cleanMarketing, marketingRequest, parseAgent, parseBuyer, parseMarketing, STOPS_KEY, stoppedIn, templateNotes, writeRefs, writeProducts } from '../_shared/marketing.js';
import { brandLine } from '../_shared/campaign-see.js';
import { SUGGEST_DAYS, buyerRules, windowOf } from '../_shared/mkt-ads.js';
import { cleanScenes, scenesRequest } from '../_shared/mkt-video.js';
import { SEARCH_USD, TREND_CONTINUES, cleanTrends, parseTrends, readTrends, searchCount, searchError, searchResults, trendRowV1, trendSources, trendTags, trendsRequest, trendsText } from '../_shared/mkt-trends.js';
import { TEXT_PROVIDERS, TEXT_TOOL_OF, houseStyle, providersOf, textPick } from '../_shared/ai-providers.js';
import { noteAssistantGap } from '../_shared/ar-learn-run.ts'; // 0318: an assistant's unsure answer, counted (never the member's words)
import { SHARE_MORE, shareKinds, MAX_TOOL_CALLS, amountsIn, unbackedFigures, aboutCounts, aboutReturns, askKinds, reportOf, assistantMessage, assistantRequest, buyersAsk, buyersData, buyersModel, cleanAction, cleanAnswer, customersData, dataQuery, expensesData, filesData, hrData, inventoryData, orderPnlData, ordersData, ON_DEMAND, parseAssistant, planData, pnlData, readTurn, returnsData, reviewData, salesData, summaryData, tasksData, pickVendor, ticketsData, toolResults, vendorData, vendorsData, messagesData, aboutMessages } from '../_shared/ai-assistant.js';
import { completeText } from './providers/text.ts';
import { claudeParams, readSize, routeOf, sizeRequest, sizes, tiersOf } from '../_shared/ai-routing.js';
import { cairoParts } from '../_shared/mkt-publish.js';
import { planCode } from '../_shared/plan-work.js';
import { testScenes, testWriting } from '../_shared/test-mode.js'; // phase ط3: a test campaign's writing

// deno-lint-ignore no-explicit-any
type Db = any;
// deno-lint-ignore no-explicit-any
type Json = Record<string, any>;
export type Deps = {
  env: Record<string, string | undefined>; db: Db; now: () => string;
  userDb?: (jwt: string) => Db; userId?: (jwt: string) => Promise<string | null>;
  claude: (params: Json) => Promise<Json>; sleep?: (ms: number) => Promise<void>;
  text?: (provider: string, params: Json) => Promise<Json>; // phase 11: OpenAI / Gemini (the Claude dep stays the Claude path)
};

const ACTIONS = ['write', 'studio', 'prompts', 'marketing', 'buyer', 'assistant', 'agent', 'extract', 'trends', 'kb', 'alert', 'brains', 'competitor_brief', 'category_name', 'seller_line', 'seller_words', 'design_words', 'bundle'];
const STUDIO_BUCKET = 'studio';
const THROTTLE = 60; // calls of one member in THROTTLE_MINUTES (the studio fills a batch one item at a time)
const THROTTLE_MINUTES = 10;
// the most one call can cost (16k output tokens and the prompt on the dearest fallback model): held while the call runs
const RESERVE_USD = 0.5;
const RETRY_WITHIN_MS = 20_000;
const MAX_PHOTO_BYTES = 3_750_000; // a base64 image stays under Claude's 5 MB
const PRODUCT_COLS = 'id, sku, name, lang, translation_ids, image_url, category_ids, brand_ids';
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const isObj = (v: unknown): v is Json => v !== null && typeof v === 'object' && !Array.isArray(v);
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
type Cfg = { model: string; effort: string; cap: number | null; provider: string; style: string; rules?: Json | null;
  usual?: string; // the text company of the section when nothing else chose one (what an unmarked old turn was answered by)
  sources?: string; // an assistant's own references (the row «ai» agents.<id>.sources, else the shipped ones) as a system block
  // the owner 22 Nov (model-routing decision 9): a free chat's level is read from the message — the company's light model reads it,
  // `size(tier)` is the model and effort of that level; both absent where the level is not read (one model, a fixed command)
  light?: string; size?: (tier: string) => { model: string; effort: string } };
// the settings row «ai» over the secrets (decision 8); a row that cannot be read = the secrets alone. Phase 11 (decisions 14 / 15):
// the provider and model of the action's tool from the row's `providers`, and the house style of the row «ai_rules» as one more
// system block (the products section, or the marketing «post» section for the marketing calls).
// The owner 22 Nov (model routing — _shared/ai-routing.js): on Claude each command runs on the model of its level (the light
// one for a filter or a rewording, the heavy one for the tool loop, the screenshots and the ads' numbers) unless the admin
// went back to one model; `command` names it where one action holds several (the default = the action).
async function configOf(deps: Deps, action = 'write', command = action, company = '', agentId = ''): Promise<Cfg> {
  const { data, error } = await deps.db.from('settings').select('section, data').in('section', ['ai', 'ai_rules']);
  const rows: Json[] = !error && Array.isArray(data) ? data : [];
  const ai = rows.find((r) => r.section === 'ai')?.data; const rules = rows.find((r) => r.section === 'ai_rules')?.data;
  const one = aiSettings(isObj(ai) ? ai : null, deps.env);
  const row = isObj(ai) ? ai : null;
  const pick = textPick(row, (TEXT_TOOL_OF as Record<string, string>)[action] ?? 'products');
  const style = action === 'buyer' || action === 'prompts' || action === 'assistant' ? '' : houseStyle(isObj(rules) ? rules : null, action === 'marketing' || action === 'scenes' ? 'post' : 'products');
  // the tool loop, the screenshots (the studio's WhatsApp flow) and the web search (comments decision 69) are Claude's whatever
  // the company of the section is — the other text companies answer text only
  // the owner 22 Nov: an assistant's chat runs on the company the member agreed to for this message (a linked one — agent() checks)
  // the admin's own choice for one assistant (the row «ai» agents.<id>.brain { provider, model } — «اختار الموديل لكل مساعد او اعمل اختيار
  // تلقائي»): a text company and one of its models. It rules when the member named that company for this message, or none.
  const ag = agentId && isObj(row) && isObj(row.agents) && isObj(row.agents[agentId]) && isObj(row.agents[agentId].brain) ? row.agents[agentId].brain as Json : null;
  const own = ag && typeof ag.provider === 'string' && ag.provider in TEXT_PROVIDERS && typeof ag.model === 'string'
    && (TEXT_PROVIDERS as Record<string, { models: string[]; env: string }>)[ag.provider].models.includes(ag.model) && (!company || company === ag.provider)
    && String(deps.env[(TEXT_PROVIDERS as Record<string, { env: string }>)[ag.provider].env] ?? '').trim() ? { provider: ag.provider as string, model: ag.model as string } : null; // a company no longer linked rules nothing
  const provider = action === 'assistant' || action === 'extract' || action === 'trends' ? 'claude' : own ? own.provider : company && company in TEXT_PROVIDERS ? company : pick.provider;
  // the admin's one model of that company (Claude's = the row's `model`), then the command's level on it (decision 8)
  const mine = { model: provider === 'claude' ? one.model : provider === pick.provider ? pick.model : String((providersOf(row).text.models as Record<string, string>)[provider] ?? ''), effort: one.effort };
  const route = routeOf(row, command, mine, provider);
  const sized = sizes(row, command) ? { light: tiersOf(provider).light, size: (tier: string) => { const r = routeOf(row, command, mine, provider, tier); return { model: r.model, effort: r.effort }; } } : {};
  // the assistant's own model is the admin's word: it answers as it is, with no level picked over it
  const base = own ? { ...one, model: own.model, effort: route.effort, provider, usual: pick.provider } : { ...one, model: route.model, effort: route.effort, provider, usual: pick.provider, ...sized };
  if (action === 'assistant') return { ...base, style };
  if (action === 'extract' || action === 'trends') return { ...base, style: '' };
  return { ...base, style, rules: isObj(rules) ? rules : null, ...(agentId ? { sources: sourcesBlock(sourcesOf(row, agentId)) as string } : {}) };
}
const modelId = (v: unknown) => (typeof v === 'string' ? v.toLowerCase().replace(/[^a-z0-9.-]/g, '').slice(0, 60) : '') || null;

// ---------------------------------------------------------------- auth

const jwtOf = (req: Request) => /^Bearer\s+(\S+)$/i.exec(req.headers.get('authorization') ?? '')?.[1] ?? '';
async function authorize(req: Request, deps: Deps, action: string): Promise<string | null> {
  const jwt = jwtOf(req);
  if (!jwt || !deps.userDb || !deps.userId) return null;
  const member = deps.userDb(jwt);
  const perm = async (key: string, any = false) => { const { data, error } = await member.rpc('has_perm', { key }); return !error && (data === 'F' || (any && data === 'P')); };
  const admin = async () => { const { data, error } = await member.rpc('is_admin'); return !error && data === true; };
  // 0185 («صلاحية الطلبات الذكية» — Safwat 30 Nov): an assistant's own tools work with who works with the assistant (ai_agent_can — the
  // admin, or its page's permission and its roles × levels): the designer's trends, the buyer's competitor research and his old chat
  const agentCan = async (id: string) => { const { data, error } = await member.rpc('ai_agent_can', { p_agent: id }); return !error && data === true; };
  // Safwat 27 Dec: the «البائع الذكي»'s lines are «تخيّل»'s own (0310 / 0311 — imagine_can_edit), so its page asks for a line with the same door
  const sellerCan = async () => { const { data, error } = await member.rpc('imagine_can_edit'); return !error && data === true; };
  const ok = action === 'write' ? (await admin()) || (await perm('products.add')) || (await perm('products.edit'))
    : action === 'studio' || action === 'prompts' || action === 'extract' || action === 'category_name' || action === 'bundle' ? (await admin()) || (await perm('products.add'))
    : action === 'marketing' ? (await admin()) || (await perm('marketing.create'))
    : action === 'trends' || action === 'competitor_brief' ? ((await admin()) || (await perm('marketing.create'))) && (await agentCan(action === 'trends' ? 'designer' : 'buyer'))
    : action === 'buyer' ? ((await admin()) || (await perm('marketing.view', true))) && (await agentCan('buyer'))
    : action === 'agent' ? true // 0120: any active member — agent() checks the assistant is theirs (ai_agent_can, the member's own client)
    : action === 'brains' ? true // ids of the linked text companies — brains() checks the member is active
    : action === 'assistant' ? true // any signed-in member: the data they read is theirs by RLS, the actions run on their screen
    : action === 'seller_line' || action === 'seller_words' ? (await admin()) || (await sellerCan())
    : action === 'design_words' ? true // any signed-in member: designWords() asks design_can for the field's own part of the page
    : await admin();
  return ok ? await deps.userId(jwt) : null;
}

// ---------------------------------------------------------------- Claude

type Asked = { msg: Json } | { error: 'busy' | 'not_configured' | 'ai_error'; status: number | null };
const urlImage = (p: Json) => (p.messages?.[0]?.content ?? []).some((b: Json) => b?.type === 'image' && b.source?.type === 'url');
const withoutUrlImage = (p: Json) => ({ ...p, messages: [{ ...p.messages[0], content: p.messages[0].content.filter((b: Json) => !(b?.type === 'image' && b.source?.type === 'url')) }] });

async function ask(deps: Deps, params: Json, provider = 'claude'): Promise<Asked> {
  const started = Date.now();
  let p = params; let retried = false; let dropped = false;
  for (;;) {
    try {
      if (provider !== 'claude') { if (!deps.text) return { error: 'not_configured', status: null }; return { msg: await deps.text(provider, p) }; }
      return { msg: await deps.claude(claudeParams(p)) };
    } catch (e) {
      const status = typeof (e as Json)?.status === 'number' ? (e as Json).status as number : null;
      if (status === 401 || status === 403) return { error: 'not_configured', status };
      // the product photo is fetched by Anthropic from the site; one it cannot read is a 400 — the text alone goes once more
      if (status === 400 && !dropped && urlImage(p)) { p = withoutUrlImage(p); dropped = true; continue; }
      const transient = status === 429 || (status !== null && status >= 500);
      if (transient && !retried && Date.now() - started < RETRY_WITHIN_MS) { retried = true; await (deps.sleep ?? wait)(2000); continue; }
      return { error: transient || status === null ? 'busy' : 'ai_error', status };
    }
  }
}

// ---------------------------------------------------------------- the run (ai_runs)

// The reservation (decision 3, security review 29 Oct): ai_run_start throttles the member and checks the monthly cap in one
// locked step on the server, and leaves a pending row at RESERVE_USD that the call's outcome then replaces. Parallel calls
// cannot pass the cap or the throttle together; a reservation that cannot be made means no call (fail closed); a call whose
// outcome is unknown (a timeout, the network) keeps its reserve, so the cap still counts it.
async function startRun(deps: Deps, row: Json, cap: number | null, reserve = RESERVE_USD) {
  const { data, error } = await deps.db.rpc('ai_run_start', { p_row: row, p_cap: cap, p_reserve: reserve, p_throttle: THROTTLE, p_window_minutes: THROTTLE_MINUTES });
  if (error || !isObj(data)) return { result: 'error' as const };
  const id = Number(data.id);
  if (data.result === 'ok' && Number.isInteger(id)) return { result: 'ok' as const, id };
  return { result: data.result === 'busy' ? 'busy' as const : data.result === 'cap' ? 'cap' as const : 'error' as const };
}
async function finishRun(deps: Deps, id: number, row: Json) {
  const { error } = await deps.db.from('ai_runs').update(row).eq('id', id);
  if (error) console.error('ai_runs update failed', error.code ?? ''); // the row keeps its reserve: the cap still counts it
}

// The common path of the actions: the reservation, the key, the call, the answer, the row; `save` (the prompts) writes the
// cleaned answer where it lives and may refuse (false → 500 failed; the run row keeps the answer and its cost).
async function runAi(deps: Deps, base: Json, cfg: Cfg, params: Json, clean: (answer: Json) => Json, save?: (out: Json) => Promise<boolean>): Promise<Response> {
  const c = await aiCall(deps, base, cfg, params, clean);
  if ('res' in c) return c.res;
  if (save && !(await save(c.out))) return json(500, { error: 'failed' });
  return json(200, { result: 'ok', ...c.out, model: c.model, cost_usd: c.cost, run_id: c.runId });
}
// The level of a free-chat message (model-routing decision 9): the company's light model reads the conversation's last turns and
// the new message and names light / mid / heavy; the answer then runs on that level's model. Called after the reservation only
// (the throttle and the cap stand before it). Anything but a clean answer = null: the command runs on its own level.
type Sized = { tier: string | null; input: number; output: number; cacheRead: number; cacheWrite: number; cost: number };
async function sizeStep(deps: Deps, cfg: Cfg, turns: Json[], question: string): Promise<Sized> {
  const none: Sized = { tier: null, input: 0, output: 0, cacheRead: 0, cacheWrite: 0, cost: 0 };
  if (!cfg.light || !cfg.size) return none;
  let asked: Asked;
  try { asked = await ask(deps, sizeRequest(turns, question, cfg.light), cfg.provider); } catch { return none; }
  if ('error' in asked) return none;
  const u = usageOf(asked.msg.usage); const answer = readAnswer(asked.msg);
  return { tier: answer.status === 'ok' ? readSize(answer.json) : null, input: u.input, output: u.output, cacheRead: u.cacheRead, cacheWrite: u.cacheWrite, cost: costOf(modelId(asked.msg.model) ?? cfg.light, asked.msg.usage) };
}
// one Claude call on its ai_runs row → the cleaned answer, or the Response of the failure (runAi without the saving).
// `size` (a free chat): the message's level is read first and `build` makes the request again for that level's model; the
// answer carries the config it ran on (`cfg`) so a second call of the same turn stays on it.
type SizeOf = { turns: Json[]; question: string; build: (cfg: Cfg) => Json };
async function aiCall(deps: Deps, base: Json, cfg: Cfg, params: Json, clean: (answer: Json) => Json, size?: SizeOf): Promise<{ res: Response } | { out: Json; model: string; cost: number; runId: number; cfg: Cfg }> {
  const fail = (r: Response) => ({ res: r });
  const run = await startRun(deps, { ...base, model: cfg.model }, cfg.cap); // the model id names the provider
  if (run.result === 'busy') return fail(json(429, { error: 'busy' }));
  if (run.result === 'cap') return fail(json(402, { error: 'ai_cap' }));
  if (run.result !== 'ok') return fail(json(502, { error: 'ai_error' }));
  const envKey = TEXT_PROVIDERS[cfg.provider as keyof typeof TEXT_PROVIDERS]?.env ?? 'ANTHROPIC_API_KEY';
  if (!deps.env[envKey]?.trim()) { await finishRun(deps, run.id, { status: 'error', error: 'not_configured', cost_usd: 0 }); return fail(json(503, { error: 'not_configured', provider: cfg.provider })); }
  let pre: Sized | null = null;
  if (size && cfg.size) {
    pre = await sizeStep(deps, cfg, size.turns, size.question);
    if (pre.tier) { cfg = { ...cfg, ...cfg.size(pre.tier) }; params = size.build(cfg); }
  }
  const before = pre ? pre.cost : 0;
  if (cfg.style) params = { ...params, model: cfg.model, system: [...(Array.isArray(params.system) ? params.system : []), { type: 'text', text: cfg.style }] };
  else if (params.model !== cfg.model) params = { ...params, model: cfg.model };
  const asked = await ask(deps, params, cfg.provider);
  if ('error' in asked) {
    await finishRun(deps, run.id, { status: 'error', error: asked.error, cost_usd: before + (asked.status === null ? RESERVE_USD : 0) });
    return fail(json(asked.error === 'not_configured' ? 503 : asked.error === 'busy' ? 429 : 502, { error: asked.error }));
  }
  const msg = asked.msg;
  const model = modelId(msg.model) ?? cfg.model;
  const u = usageOf(msg.usage); const cost = Math.round((costOf(model, msg.usage) + before) * 1e6) / 1e6; // the sizing call counts on the same row
  const spent = { model, input_tokens: u.input + (pre?.input ?? 0), output_tokens: u.output + (pre?.output ?? 0), cache_read_tokens: u.cacheRead + (pre?.cacheRead ?? 0), cache_write_tokens: u.cacheWrite + (pre?.cacheWrite ?? 0), cost_usd: cost };
  const answer = readAnswer(msg);
  if (answer.status === 'refused') { await finishRun(deps, run.id, { ...spent, status: 'refused', error: 'refused' }); return fail(json(200, { result: 'refused', model, cost_usd: cost })); }
  if (answer.status !== 'ok') { await finishRun(deps, run.id, { ...spent, status: 'error', error: 'ai_error' }); return fail(json(502, { error: 'ai_error' })); }
  const out = clean(answer.json);
  await finishRun(deps, run.id, { ...spent, status: 'ok', output: out });
  return { out, model, cost, runId: run.id, cfg };
}

// ---------------------------------------------------------------- write (the content tool)

// The mirror's product (the English row, whichever id came) with its Arabic name, category paths, brands and main image.
async function readProduct(db: Db, id: number) {
  const one = async (pid: number) => (await db.from('products').select(PRODUCT_COLS).eq('id', pid).maybeSingle()).data as Json | null;
  const row = await one(id);
  if (!row) return null;
  const t = isObj(row.translation_ids) ? row.translation_ids : {};
  const other = (k: string) => { const n = Number(t[k]); return Number.isInteger(n) && n > 0 && n !== Number(row.id) ? n : null; };
  let en: Json = row; let nameAr = '';
  if (row.lang === 'ar') { nameAr = row.name ?? ''; const e = other('en'); if (e) en = (await one(e)) ?? row; }
  else { const a = other('ar'); if (a) nameAr = (await one(a))?.name ?? ''; }
  const catIds = (Array.isArray(en.category_ids) ? en.category_ids : []).map(Number);
  const brandIds = (Array.isArray(en.brand_ids) ? en.brand_ids : []).map(Number);
  let categories: string[] = [];
  if (catIds.length) {
    const { data } = await db.from('woo_categories').select('id, name, parent_id').range(0, 4999);
    const paths = new Map(categoryLines(data ?? []).map((l: string) => { const i = l.indexOf(': '); return [Number(l.slice(0, i)), l.slice(i + 2)]; }));
    categories = catIds.map((c: number) => paths.get(c)).filter((x: unknown): x is string => typeof x === 'string');
  }
  let brands: string[] = [];
  if (brandIds.length) brands = ((await db.from('woo_brands').select('id, name').in('id', brandIds)).data ?? []).map((b: Json) => b.name).filter(Boolean);
  return { name: en.name ?? '', nameAr, categories, brands, imageUrl: en.image_url ?? null };
}

async function write(deps: Deps, uid: string, args: Json) {
  const parsed = parseWrite(args);
  if ('error' in parsed) return json(400, parsed);
  const req = parsed.req;
  const product = req.source === 'product' ? await readProduct(deps.db, req.productId) : null;
  if (req.source === 'product' && !product) return json(404, { error: 'not_found' });
  const label = line(product?.name || req.data.name || req.current.nameEn || req.current.nameAr || (req.source === 'image' ? 'صورة' : ''), 200) || null;
  const cfg = await configOf(deps, 'write');
  const base = { created_by: uid, action: 'write', source: req.source, label, product_id: req.productId };
  return await runAi(deps, base, cfg, writeRequest(req, { model: cfg.model, effort: cfg.effort, product }),
    (answer) => cleanWrite(answer, req.outputs, req.langs));
}

// ---------------------------------------------------------------- studio

function base64(bytes: Uint8Array) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
// The item's photo for Claude: the first image slot, else the photo it came in with, else its first reference; a path of
// this batch only (the bucket's own layout), at most MAX_PHOTO_BYTES. None readable → no photo.
async function itemPhoto(db: Db, batchId: string, item: Json) {
  const pathRe = new RegExp('^' + batchId + '/[A-Za-z0-9._-]{1,120}\\.(webp|png|jpe?g)$', 'i');
  const path = [Array.isArray(item.slots) ? item.slots[0] : null, item.main, Array.isArray(item.refs) ? item.refs[0] : null]
    .find((p) => typeof p === 'string' && pathRe.test(p)) as string | undefined;
  if (!path) return null;
  const { data, error } = await db.storage.from(STUDIO_BUCKET).download(path);
  if (error || !data) return null;
  const bytes = new Uint8Array(await data.arrayBuffer());
  if (!bytes.length || bytes.length > MAX_PHOTO_BYTES) return null;
  const ext = path.split('.').pop()!.toLowerCase();
  return { media_type: ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg', data: base64(bytes) };
}

async function studio(deps: Deps, uid: string, args: Json) {
  const parsed = parseStudio(args);
  if ('error' in parsed) return json(400, parsed);
  const { batchId, index, want, notes, styles } = parsed.req;
  const { data: batch } = await deps.db.from('studio_batches').select('id, brand_id, state, archived_at').eq('id', batchId).maybeSingle();
  const items = isObj(batch?.state) && Array.isArray(batch.state.items) ? batch.state.items : [];
  const item = batch && !batch.archived_at ? items[index] : null;
  if (!isObj(item)) return json(404, { error: 'not_found' });
  const brand = batch.brand_id ? ((await deps.db.from('brands').select('name').eq('id', batch.brand_id).maybeSingle()).data?.name ?? '') : '';
  const cats = (await deps.db.from('woo_categories').select('id, name, parent_id').range(0, 4999)).data ?? [];
  const colors = (await deps.db.from('sku_colors').select('code, name_en, name_ar').range(0, 999)).data ?? [];
  const image = await itemPhoto(deps.db, batchId, item);
  const only = (list: string[]) => want.length > 0 && want.every((w: string) => list.includes(w));
  const cfg = await configOf(deps, 'studio', only(['translate']) ? 'translate' : only(['rewriteName', 'rewriteDesc']) ? 'rewrite' : 'studio');
  const label = line(item.nameEn || item.nameAr || '', 200) || '#' + (index + 1);
  const base = { created_by: uid, action: 'studio', source: 'studio', label, batch_id: batchId, item_index: index };
  const sets = { categoryIds: new Set(cats.map((c: Json) => Number(c.id))), colorCodes: new Set(colors.map((c: Json) => c.code)), styles };
  return await runAi(deps, base, cfg, studioRequest(item, { model: cfg.model, effort: cfg.effort, want, brand, cats, colors, image, notes, styles }),
    (answer) => cleanStudio(answer, want, sets));
}

// ---------------------------------------------------------------- extract (the studio's WhatsApp flow, 14 Nov)

// the maker's chat screenshots (the page's, never stored) → the template's rows in the chat's order; text only, nothing written here
async function extract(deps: Deps, uid: string, args: Json) {
  const parsed = parseExtract(args);
  if ('error' in parsed) return json(400, parsed);
  const cfg = await configOf(deps, 'extract');
  const base = { created_by: uid, action: 'studio', source: 'studio', label: line('واتساب · ' + parsed.req.images.length + ' سكرين', 200) };
  return await runAi(deps, base, cfg, extractRequest(parsed.req, { model: cfg.model, effort: cfg.effort }), (answer) => cleanExtract(answer));
}

// ---------------------------------------------------------------- prompts (decision 13: a category typed in the studio)

// The three shot prompts of a category that has none in the owner's template, written by Claude and kept in shot_prompts
// (upsert on category + shot) so the flow and every later batch of the category use them. The template's own rows
// (source_node set — bridge_prompts_sync) are never overwritten: 409 exists. An AI-written category can be written again.
async function prompts(deps: Deps, uid: string, args: Json) {
  const parsed = parsePrompts(args);
  if ('error' in parsed) return json(400, parsed);
  const { category } = parsed.req;
  const { data: rows } = await deps.db.from('shot_prompts').select('shot, source_node').eq('category', category);
  if ((Array.isArray(rows) ? rows : []).some((r: Json) => typeof r.source_node === 'string' && r.source_node)) return json(409, { error: 'exists', category });
  const cfg = await configOf(deps, 'prompts');
  const base = { created_by: uid, action: 'studio', source: 'studio', label: category };
  return await runAi(deps, base, cfg, promptsRequest(category, { model: cfg.model, effort: cfg.effort }), (answer) => cleanPrompts(answer), async (out) => {
    const list = Array.isArray(out.prompts) ? out.prompts : [];
    if (list.length < 3) return true; // a missing shot: nothing written — the page says what is missing
    const { error } = await deps.db.from('shot_prompts').upsert(shotPromptRows(category, list, uid, deps.now()), { onConflict: 'category,shot' });
    if (error) { console.error('shot_prompts upsert failed', error.code ?? ''); return false; }
    out.category = category; out.rows = list.length;
    return true;
  });
}

// ---------------------------------------------------------------- category_name (Safwat 22 Dec — 2026-12-22-category-ai.md decision 3)

// «لما اكتب الاسم بالانجليزي او بالعربي اللغة التانية تترجم»: a new category's name in the other language while the member types it in
// «قسم جديد» (the admin or products.add = F — who makes a category); the light model (the `translate` command), the house style of
// the products like the studio's translation. ai_runs studio / studio, label «قسم · <name>»; nothing written here (the page's box).
// the «البائع الذكي»'s line, written again by the model (Safwat 27 Dec — the same page that makes its voice): the team reads it, edits it
// if it wants, and saves it — this action writes nothing (seller_lines_put is the only door to a line). Reserved, throttled and capped by
// ai_run_start like every other text call, and logged in ai_runs with the product's label (no line text beyond what the run keeps).
async function sellerLine(deps: Deps, uid: string, args: Json) {
  const parsed = parseSellerLine(args);
  if ('error' in parsed) return json(400, parsed);
  const { req } = parsed;
  const cfg = await configOf(deps, 'write');
  const base = { created_by: uid, action: 'write', source: 'product', label: line('سطر البائع · ' + req.name, 200) || null };
  return await runAi(deps, base, cfg, sellerLineRequest(req, { model: cfg.model, effort: cfg.effort }), (answer) => cleanSellerLine(answer));
}
// «الإنجليزي بيتترجم لوحده وقت الحفظ» (Safwat 28 Dec — seller-words-0326-review §5b): the Arabic lines the page changed, translated in
// one call with the light model (the `translate` command). Nothing is written here: the page saves the Arabic and the English together
// through seller_settings_set. A line whose English lost its blank is not answered for — the page saves the Arabic alone.
async function sellerWords(deps: Deps, uid: string, args: Json) {
  const parsed = parseSellerWords(args);
  if ('error' in parsed) return json(400, parsed);
  const { req } = parsed;
  const cfg = await configOf(deps, 'studio', 'translate');
  const base = { created_by: uid, action: 'studio', source: 'product', label: line('كلمات البائع · ' + req.items.length, 200) || null };
  return await runAi(deps, base, cfg, sellerWordsRequest(req, { model: cfg.model, effort: cfg.effort }), (answer) => cleanSellerWords(answer, req));
}
// «اكتب بالذكاء الاصطناعي» in «اعمل تصميمك» (2026-12-23-design-editor.md decision 50): one short suggestion for one field; the member's own
// client answers whether that part of the page is his (design_can; the page's own settings are the admin's). Nothing is written.
async function designWords(deps: Deps, uid: string, args: Json, jwt: string) {
  const parsed = parseDesignWords(args);
  if ('error' in parsed) return json(400, parsed);
  const { req } = parsed; const part = (DESIGN_FIELDS as Record<string, { can: string }>)[req.field].can; const member = deps.userDb!(jwt);
  const { data: may, error } = part === 'admin' ? await member.rpc('is_admin') : await member.rpc('design_can', { p_what: part });
  if (error || may !== true) return json(401, { error: 'unauthorized' });
  const cfg = await configOf(deps, 'studio', 'design');
  const base = { created_by: uid, action: 'assistant', source: 'template', label: 'design · ' + req.field };
  return await runAi(deps, base, cfg, designWordsRequest(req, { model: cfg.model, effort: cfg.effort }), (answer) => cleanDesignWords(answer, req));
}
async function categoryName(deps: Deps, uid: string, args: Json) {
  const parsed = parseCategoryName(args);
  if ('error' in parsed) return json(400, parsed);
  const { req } = parsed;
  const cfg = await configOf(deps, 'studio', 'translate');
  const base = { created_by: uid, action: 'studio', source: 'studio', label: line('قسم · ' + req.name, 200) || null };
  return await runAi(deps, base, cfg, categoryNameRequest(req, { model: cfg.model, effort: cfg.effort }), (answer) => cleanCategoryName(answer, req.from === 'en' ? 'ar' : 'en'));
}

// ---------------------------------------------------------------- «الطقم» (B2, 28 Dec): the copy of a bundle — its name and description in
// both languages from the pieces it holds. The price is IBundleRules' work, never the model's (the prompt says no price and no promise);
// the answer fills the form's boxes and nothing is saved here. ai_runs studio / studio, label «طقم · <first piece>».
async function bundleCopy(deps: Deps, uid: string, args: Json, jwt: string | null) {
  const parsed = parseBundle(args);
  if ('error' in parsed) return json(400, parsed);
  const { req } = parsed;
  // the pieces' names are the site's own: every one read by its id with the member's client (RLS decides what he sees) — the body carries
  // ids only (parseBundle), and a product he cannot see, or that is not there, refuses the ask
  const member = deps.userDb && jwt ? deps.userDb(jwt) : null;
  if (!member) return json(401, { error: 'unauthorized' });
  const { data, error } = await member.from('products').select('id, name').in('id', req.pieces.map((p) => p.id));
  if (error) return json(400, { error: 'bad_request', field: 'pieces' });
  const byId = new Map((Array.isArray(data) ? data : []).map((r: Json) => [Number(r.id), String(r.name || '')]));
  for (const p of req.pieces) p.name = line(byId.get(Number(p.id)), 200, true) || '';
  if (req.pieces.some((p) => !p.name)) return json(400, { error: 'bad_request', field: 'pieces' });
  const cfg = await configOf(deps, 'studio', 'bundle');
  // ai_runs: the studio's bundle, said as the tool it is («طقم») — not the studio's own item
  const base = { created_by: uid, action: 'studio', source: 'studio', tool: 'bundle', label: line('طقم · ' + req.pieces[0].name, 200) || null };
  return await runAi(deps, base, cfg, bundleRequest(req, { model: cfg.model, effort: cfg.effort }), (answer) => cleanBundle(answer));
}

// ---------------------------------------------------------------- «أعد الكتابة بالـ AI» for a rule / skill (the owner 17 Nov — the admin only;
// the answer fills the settings' form, nothing is written here). ai_runs marketing / agent, label «kb»; the text never goes to a log.
async function kbRewrite(deps: Deps, uid: string, args: Json) {
  const parsed = parseKbRewrite(args);
  if ('error' in parsed) return json(400, parsed);
  const cfg = await configOf(deps, 'assistant', 'kb');
  return await runAi(deps, { created_by: uid, action: 'marketing', source: 'agent', label: 'kb · ' + parsed.req.kind }, cfg, kbRewriteRequest(parsed.req, { model: cfg.model, effort: cfg.effort }),
    (answer) => cleanKbRewrite(answer) ?? { title: '', text: '' });
}

// ---------------------------------------------------------------- «اكتب بالذكاء الاصطناعي» for an alert's text (Safwat 3 Dec — «حطلي امكانية
// كتابة نص التنبيه بالذكاء الاصطناعي»; the admin only — the default of authorize): the team's card, the maker's own message (0213) or the
// customer's own message (0217 — a rule of «العملاء») in the rule's own variables; the answer fills the form's box, nothing is saved here.
// ai_runs assistant / template, label «alert · <target>»;
// the draft and the answer never go to a log.
async function alertWrite(deps: Deps, uid: string, args: Json) {
  // the system's variables the admin added (settings «notif_vars» — 2026-12-05-alert-vars.md): read here, never taken from the page;
  // none read = none added (the model may still propose them — the page asks the admin)
  const { data: nv } = await deps.db.from('settings').select('data').eq('section', 'notif_vars').maybeSingle();
  const on = isObj(nv) && isObj(nv.data) && Array.isArray(nv.data.vars) ? nv.data.vars : [];
  const parsed = parseAlertWrite(args, on);
  if ('error' in parsed) return json(400, parsed);
  const cfg = await configOf(deps, 'assistant', 'alert');
  return await runAi(deps, { created_by: uid, action: 'assistant', source: 'template', label: 'alert · ' + parsed.req.target }, cfg,
    alertWriteRequest(parsed.req, { model: cfg.model, effort: cfg.effort }), (answer) => cleanAlertWrite(answer, parsed.req) ?? { text: '' });
}

// ---------------------------------------------------------------- marketing (phase 9.5.1, decision 10)

// Safwat 13 Dec: the piece's examples to match and its product photo for the writing (writeRefs) — files of bucket «marketing» only
// (the campaign's folder, the templates'), each at most MAX_PHOTO_BYTES, its type from its first bytes. One unreadable = left out.
const sniff = (b: Uint8Array) => (b[0] === 0x89 && b[1] === 0x50 ? 'image/png' : b[0] === 0xff && b[1] === 0xd8 ? 'image/jpeg'
  : b[0] === 0x52 && b[1] === 0x49 && b[8] === 0x57 && b[9] === 0x45 ? 'image/webp' : null);
async function mktImage(db: Db, path: string) {
  try {
    const { data, error } = await db.storage.from('marketing').download(path);
    if (error || !data) return null;
    const bytes = new Uint8Array(await data.arrayBuffer()); const type = bytes.length > 12 ? sniff(bytes) : null;
    if (!type || bytes.length > MAX_PHOTO_BYTES) return null;
    return { media_type: type, data: base64(bytes) };
  } catch { return null; }
}
async function campaignImages(db: Db, campaignId: string, target: Json) {
  const r = writeRefs(target, campaignId); const images: Json[] = []; const tplDescr: string[] = [];
  for (const x of r.style) {
    let path: string | null = x.path ?? null;
    if (x.tpl) {
      const { data: tp } = await db.from('mkt_templates').select('image, descr, deleted_at').eq('id', x.tpl).maybeSingle();
      if (!isObj(tp) || tp.deleted_at) continue;
      if (typeof tp.descr === 'string' && tp.descr.trim()) tplDescr.push(tp.descr);
      path = typeof tp.image === 'string' && /^templates\/[A-Za-z0-9._-]{1,120}$/.test(tp.image) ? tp.image : null;
    }
    const img = path ? await mktImage(db, path) : null; if (img) images.push({ ...img, role: 'style' });
  }
  // the items to use: the campaign's files, and a site product by its main photo's link (the model reads it; a refused link is
  // dropped with the other links by ask() — the product's name stays in the words)
  for (const x of r.use) {
    if (x.path) { const img = await mktImage(db, x.path); if (img) images.push({ ...img, role: 'use' }); continue; }
    try { const { data: pr } = await db.from('products').select('image_url').eq('id', x.product).maybeSingle(); const u = isObj(pr) && typeof pr.image_url === 'string' && /^https:\/\/\S{1,1900}$/.test(pr.image_url) ? pr.image_url : null; if (u) images.push({ url: u, role: 'use' }); } catch { /* the mirror said no */ }
  }
  // decision 52: Ibtekr's palette from «الهوية البصرية» (settings «brand»)
  let brand = ''; try { const { data } = await db.from('settings').select('data').eq('section', 'brand').maybeSingle(); brand = brandLine(isObj(data) ? data.data : null); } catch { brand = brandLine(null); }
  return { images, tplDescr, brand };
}

async function marketing(deps: Deps, uid: string, args: Json) {
  const parsed = parseMarketing(args);
  if ('error' in parsed) return json(400, parsed);
  const req = parsed.req;
  let target: Json | null = null;
  if (req.campaignId) {
    const { data: c } = await deps.db.from('mkt_campaigns').select('id, state, archived_at').eq('id', req.campaignId).maybeSingle();
    if (!isObj(c) || c.archived_at) return json(404, { error: 'not_found' });
    // phase ط3 (decision 74): a test campaign's writing — plain test words in the answer's own shape, no model asked, nothing spent
    const test = isObj(c.state) && c.state.test === true;
    if (test) { try { await deps.db.from('mkt_campaigns').update({ test_used: true }).eq('id', req.campaignId).eq('test_used', false); } catch { /* before 0229 */ } }
    if (req.task === 'scenes') { // 9.5.5 decision 59: the video piece's scenes and voice-over, the durations fitted to its model
      const st = isObj(c.state) ? c.state : {}; const p = (Array.isArray(st.pieces) ? st.pieces : []).find((x: Json) => isObj(x) && x.id === req.piece && x.kind === 'فيديو');
      if (!p) return json(400, { error: 'bad_request', field: 'piece' });
      const w = isObj(st.w) ? st.w : {}; const media = isObj(w.media) && isObj(w.media.video) ? w.media.video : {};
      const n = Number.isInteger(p.sceneCount) ? p.sceneCount : 3; const dur = Number(p.dur) || Number(media.dur) || 15; const model = typeof p.model === 'string' ? p.model : 'seedance-2.5';
      const cfg = await configOf(deps, 'scenes');
      const base = { created_by: uid, action: 'marketing', source: 'campaign', label: line('فيديو ' + (p.n ?? '') + ' · المشاهد', 200) };
      const notes = [typeof media.notes === 'string' ? media.notes : '', templateNotes(cfg.rules, media, true)].filter(Boolean).join(' · '); // the member's words first (≤ 400), then the picked templates
      // phase ط2 (decision 70): a «فيديو كامل» piece's storyboard — the shots of one clip, the reference video's words beside
      const full = media.type === 'full' && p.method === 'full'; const refText = full && typeof p.refText === 'string' ? p.refText : '';
      if (test) return json(200, { result: 'ok', ...cleanScenes(testScenes(n, req.voice), { n, dur, model, full }), model: 'test', cost_usd: 0, test: true });
      const vt = campaignTarget(c.state, req.piece, null, { text: true }); const seen = vt ? await campaignImages(deps.db, req.campaignId, vt) : { images: [], tplDescr: [], brand: '' }; // decisions 51–52: the video's files
      return await runAi(deps, base, cfg, scenesRequest({ model: cfg.model, effort: cfg.effort, w, piece: p, n, dur, notes, voice: req.voice, memberNotes: req.notes, full, refText, ...seen, productNames: vt ? writeProducts(vt) : [] }), (answer) => cleanScenes(answer, { n, dur, model, full }));
    }
    // the writing's target ({ text: true }): a video piece with no scene is itself — its own idea and caption (the images of ai-images get null there)
    if (req.piece) { target = campaignTarget(c.state, req.piece, req.slide, { text: true }); if (!target) return json(400, { error: 'bad_request', field: 'piece' }); }
    else target = campaignTarget({ ...(isObj(c.state) ? c.state : {}), pieces: [{ id: 'P0', kind: 'بوست', n: 0 }] }, 'P0', null);
    if (test) return json(200, { result: 'ok', ...cleanMarketing(testWriting(req.task, req.kind, target), req, target), model: 'test', cost_usd: 0, test: true });
  }
  const cfg = await configOf(deps, 'marketing', req.task === 'rewrite' ? 'rewrite' : 'marketing');
  const base = { created_by: uid, action: 'marketing', source: req.task === 'describe' ? 'template' : req.campaignId ? 'campaign' : 'post', label: line(target && req.piece ? target.label : req.task, 200) };
  const tplNotes = target ? templateNotes(cfg.rules, target.media, target.kind === 'فيديو') : ''; // owner batch 2 decision 14
  const seen = target && req.piece && req.campaignId ? await campaignImages(deps.db, req.campaignId, target) : { images: [], tplDescr: [], brand: '' };
  return await runAi(deps, base, cfg, marketingRequest(req, { model: cfg.model, effort: cfg.effort, target, tplNotes, ...seen }), (answer) => cleanMarketing(answer, req, target));
}

// ---------------------------------------------------------------- the media buyer's chat (phase 9.5.4, decision 53)

// the row «marketing» of the settings (the assistants' instructions, rules and skills; the trends' tags and sites) — {} when none
async function marketingSettings(deps: Deps): Promise<Json> {
  const { data: set } = await deps.db.from('settings').select('data').eq('section', 'marketing').maybeSingle();
  return isObj(set) && isObj(set.data) ? set.data : {};
}

// the last 7 days per campaign (Meta's numbers beside the orders that carry the campaign's UTM), the open suggestions and the rules —
// read here, never from the body; the answer is text only: nothing is executed from the chat
async function adsData(deps: Deps) {
  const at = deps.now(); const today = cairoParts(Date.parse(at)).day; const since = windowOf(Date.parse(at), SUGGEST_DAYS).since;
  const [{ data: objects }, { data: stats }, { data: orders }, { data: sugg }, { data: set }] = await Promise.all([
    deps.db.from('mkt_ad_objects').select('id, name, status, meta').eq('platform', 'meta').eq('kind', 'campaign').limit(2000),
    deps.db.from('mkt_ad_stats').select('object_id, spend, purchases').eq('platform', 'meta').eq('level', 'campaign').gte('day', since).limit(20000),
    deps.db.from('orders').select('utm_campaign, status, total, deleted_at').eq('ad_platform', 'meta').gte('placed_at', since + 'T00:00:00+02:00').limit(5000),
    deps.db.from('mkt_suggestions').select('id, kind, title, sub').eq('status', 'pending').limit(50),
    deps.db.from('settings').select('data').eq('section', 'marketing').maybeSingle(),
  ]);
  const { data: pixel } = await deps.db.from('site_checks').select('data, checked_at').eq('kind', 'pixel').maybeSingle(); // the owner 17 Nov (0126; before it: none)
  // agents-brain T5: «هات 5 فيديوهات» picks from the team's last trends and the competitors it follows (titles, names and links only)
  const compsOf = (cols: string) => deps.db.from('mkt_competitors').select(cols).is('archived_at', null).order('created_at', { ascending: false }).limit(20);
  const [{ data: trends }, c0] = await Promise.all([
    deps.db.from('mkt_trends').select('title, summary, source, url, kind, platform').order('found_at', { ascending: false }).limit(20),
    compsOf('name, keyword, note, brief, brief_at'), // 0160 (buyer-brain decision 5): the research brief; before it the three columns
  ]);
  const comps = c0.error ? (await compsOf('name, keyword, note')).data : c0.data;
  const camps: Record<string, Json> = {};
  for (const o of Array.isArray(objects) ? objects : []) camps[o.id] = { id: String(o.id), name: o.name || '#' + o.id, status: o.status, spend: 0, purchases: 0, orders: 0, sales: 0, daily_budget: isObj(o.meta) ? o.meta.daily_budget ?? null : null };
  for (const s of Array.isArray(stats) ? stats : []) { const c = camps[s.object_id]; if (c) { c.spend += Number(s.spend) || 0; c.purchases += Number(s.purchases) || 0; } }
  for (const o of Array.isArray(orders) ? orders : []) {
    const c = camps[o.utm_campaign]; if (!c || o.deleted_at || ['ملغي', 'استرجاع', 'فشل'].includes(String(o.status))) continue;
    c.orders += 1; c.sales += Number(o.total) || 0;
  }
  const campaigns = Object.values(camps).filter((c) => c.spend > 0 || c.orders > 0 || c.status === 'ACTIVE' || c.status === 'PAUSED').sort((a, b) => b.spend - a.spend); // ش45: a paused one too (to resume)
  const rules = buyerRules(isObj(set) && isObj(set.data) ? set.data.buyer : null);
  return { today, rules, campaigns, suggestions: Array.isArray(sugg) ? sugg : [], pixel: isObj(pixel) ? pixel : null, ideas: { trends: Array.isArray(trends) ? trends : [], competitors: Array.isArray(comps) ? comps : [] },
    insight: await adsInsight(deps, today) };
}
// an assistant's references for its research (buyer-brain decision 4): the admin's list in the row «ai», else the shipped one — the
// research itself stays on Claude whatever the assistant's own outside AI is
async function refsOf(deps: Deps, agentId: string) {
  const { data } = await deps.db.from('settings').select('data').eq('section', 'ai').maybeSingle();
  return sourcesBlock(sourcesOf(isObj(data) && isObj(data.data) ? data.data : null, agentId)) as string;
}
async function adsAlways(deps: Deps) {
  const { data } = await deps.db.from('settings').select('data').eq('section', 'ai').maybeSingle();
  const d = isObj(data) && isObj(data.data) ? data.data : null;
  return !!(d && isObj(d.agents) && isObj(d.agents.buyer) && d.agents.buyer.adsAlways === true);
}
// Safwat 24 Nov (docs/superpowers/plans/2026-11-24-buyer-brain.md decision 3): the media buyer reads every campaign and every ad
// (creative) of the last 7 and 30 days with their verdicts — the same engine as the page's (_shared/ads-insight.js); the shop's orders
// per ad when the ad carries utm_content={{ad.id}}. Read only; null when the read fails (the rest of <ads_data> stands).
const INSIGHT_DAYS = 30;
async function adsInsight(deps: Deps, today: string) {
  try {
    // deno-lint-ignore no-explicit-any
    const I = (globalThis as any).IBAdsInsight; if (!I) return null;
    const addD = (d: string, n: number) => new Date(Date.parse(d + 'T00:00:00Z') + n * 86_400_000).toISOString().slice(0, 10);
    const from30 = addD(today, -(INSIGHT_DAYS - 1)); const from7 = addD(today, -6);
    const [{ data: objects, error: e1 }, { data: stats, error: e2 }, { data: orders, error: e3 }] = await Promise.all([
      deps.db.from('mkt_ad_objects').select('platform, kind, id, parent_id, name, status').eq('platform', 'meta').in('kind', ['campaign', 'ad']).limit(5000),
      deps.db.from('mkt_ad_stats').select('platform, level, object_id, campaign_id, day, spend, impressions, clicks, link_clicks, frequency, purchases, purchase_value').eq('platform', 'meta').gte('day', from30).lte('day', today).limit(50000),
      deps.db.from('orders').select('utm_campaign, utm_content, status, total, deleted_at, placed_at').eq('ad_platform', 'meta').gte('placed_at', from30 + 'T00:00:00+02:00').limit(10000),
    ]);
    if (e1 || e2 || e3) return null;
    const ordersOf = (from: string) => (Array.isArray(orders) ? orders : []).filter((o: Json) => !o.deleted_at && !['ملغي', 'استرجاع', 'فشل'].includes(String(o.status)) && cairoParts(Date.parse(String(o.placed_at))).day >= from)
      .map((o: Json) => ({ campaign: String(o.utm_campaign ?? ''), ad: String(o.utm_content ?? ''), orders: 1, sales: Number(o.total) || 0 }));
    const run = (from: string) => I.block(I.build({ objects: objects ?? [], stats: stats ?? [], orders: ordersOf(from), from, to: today }));
    return { week: run(from7), month: run(from30) };
  } catch { return null; }
}
async function buyer(deps: Deps, uid: string, args: Json) {
  const parsed = parseBuyer(args);
  if ('error' in parsed) return json(400, parsed);
  const data = await adsData(deps);
  const cfg = await configOf(deps, 'buyer');
  const base = { created_by: uid, action: 'marketing', source: 'buyer', label: line(parsed.req.question, 200) };
  const agents = (await marketingSettings(deps)).agents;
  return await runAi(deps, base, cfg, buyerRequest(parsed.req, { model: cfg.model, effort: cfg.effort, data, cfg: isObj(agents) ? agents.buyer : null }), cleanBuyer);
}

// ---------------------------------------------------------------- «آخر التريندات» (comments decision 69)

// The designer's trends: Claude with the web search tool (its own server tool — no page is fetched from here) finds this
// month's trends and answers a JSON list; a row is stored only when its link is a page the search returned. A turn the server
// paused (pause_turn) is sent back as it is and resumed, at most TREND_CONTINUES times; the calls of one refresh are one ai_runs
// row (the tokens of every call and the searches). No call is made when the table is not there yet (0109 not applied).
async function trends(deps: Deps, uid: string, args: Json) {
  const parsed = parseTrends(args);
  if ('error' in parsed) return json(400, parsed);
  const probe = await deps.db.from('mkt_trends').select('id').limit(1);
  if (probe.error) return json(503, { error: 'not_ready' });
  const mset = await marketingSettings(deps); const tset = isObj(mset.trends) ? mset.trends : {};
  const sources = trendSources(tset.sources); const tags = trendTags(tset.tags);
  const designer = isObj(mset.agents) && isObj(mset.agents.designer) ? mset.agents.designer : null; // its rules and skills (ش40)
  // 0118 added the post's platform, tag and id (one row per post): before it is applied the rows are stored as they were
  const posts = !(await deps.db.from('mkt_trends').select('id, platform').limit(1)).error;
  const cfg = await configOf(deps, 'trends', 'research');
  const run = await startRun(deps, { created_by: uid, action: 'marketing', source: 'trends', label: line(parsed.req.focus, 200) || 'trends', model: cfg.model }, cfg.cap);
  if (run.result === 'busy') return json(429, { error: 'busy' });
  if (run.result === 'cap') return json(402, { error: 'ai_cap' });
  if (run.result !== 'ok') return json(502, { error: 'ai_error' });
  if (!deps.env.ANTHROPIC_API_KEY?.trim()) { await finishRun(deps, run.id, { status: 'error', error: 'not_configured', cost_usd: 0 }); return json(503, { error: 'not_configured', provider: 'claude' }); }
  const params: Json = trendsRequest(parsed.req, { model: cfg.model, effort: cfg.effort, sources, tags, cfg: designer, today: deps.now() });
  const spent = { model: cfg.model, input_tokens: 0, output_tokens: 0, cache_read_tokens: 0, cache_write_tokens: 0, cost_usd: 0 };
  const seen: Json[] = []; let msg: Json | null = null;
  for (let turn = 0; turn <= TREND_CONTINUES; turn++) {
    const asked = await ask(deps, params);
    if ('error' in asked) {
      await finishRun(deps, run.id, { ...spent, status: 'error', error: asked.error, cost_usd: spent.cost_usd + (asked.status === null ? RESERVE_USD : 0) });
      return json(asked.error === 'not_configured' ? 503 : asked.error === 'busy' ? 429 : 502, { error: asked.error });
    }
    msg = asked.msg;
    const model = modelId(msg.model) ?? cfg.model; const u = usageOf(msg.usage);
    spent.model = model; spent.input_tokens += u.input; spent.output_tokens += u.output; spent.cache_read_tokens += u.cacheRead; spent.cache_write_tokens += u.cacheWrite;
    spent.cost_usd = Math.round((spent.cost_usd + costOf(model, msg.usage) + searchCount(msg.usage) * SEARCH_USD) * 1e6) / 1e6;
    const content: Json[] = Array.isArray(msg.content) ? msg.content : [];
    seen.push(...content);
    if (msg.stop_reason !== 'pause_turn') break;
    params.messages = [params.messages[0], { role: 'assistant', content }]; // the server resumes from its own trailing block
  }
  if (!msg || msg.stop_reason === 'pause_turn') { await finishRun(deps, run.id, { ...spent, status: 'error', error: 'ai_error' }); return json(502, { error: 'ai_error' }); }
  if (msg.stop_reason === 'refusal') { await finishRun(deps, run.id, { ...spent, status: 'refused', error: 'refused' }); return json(200, { result: 'refused', model: spent.model, cost_usd: spent.cost_usd }); }
  const results = searchResults(seen);
  if (!results.length) { // the search never answered (off for this key, refused, over its limit): nothing to stand a row on
    await finishRun(deps, run.id, { ...spent, status: 'error', error: 'no_search' });
    return json(502, { error: 'no_search', code: searchError(seen) });
  }
  const rows = cleanTrends(readTrends(trendsText(Array.isArray(msg.content) ? msg.content : [])), results, tags);
  if (!rows.length) { await finishRun(deps, run.id, { ...spent, status: 'error', error: 'ai_error' }); return json(502, { error: 'ai_error' }); }
  const batch = crypto.randomUUID(); const now = deps.now();
  const stored = rows.map((r) => (posts ? { ...r, batch, found_at: now, created_by: uid } : { ...trendRowV1(r), batch, found_at: now, created_by: uid }));
  // a post met again (the same platform and id) is skipped, not doubled
  const { error } = posts ? await deps.db.from('mkt_trends').upsert(stored, { onConflict: 'platform,external_id', ignoreDuplicates: true }) : await deps.db.from('mkt_trends').insert(stored);
  if (error) { await finishRun(deps, run.id, { ...spent, status: 'error', error: 'failed' }); return json(500, { error: 'failed' }); }
  await finishRun(deps, run.id, { ...spent, status: 'ok', output: { count: rows.length, searches: results.length } });
  return json(200, { result: 'ok', count: rows.length, batch, tags: tags.length, model: spent.model, cost_usd: spent.cost_usd, run_id: run.id });
}

// ---------------------------------------------------------------- the assistants' chats (0084 — decision 5)

// the member's own chat (or a new one on the first message): the history from the table, the instructions from the settings; the
// question and the answer are written by the server after the model answered (a failed call leaves nothing) — text only
// the owner 22 Nov («لو مركب اكتر من مخ ممكن يخيرني»): the text companies with a working key and the default one — ids only, for any member
async function brains(deps: Deps, uid: string, jwt: string) {
  const member = deps.userDb && jwt ? deps.userDb(jwt) : null; if (!member) return json(401, { error: 'unauthorized' });
  const { data: me } = await member.from('profiles').select('status').eq('id', uid).maybeSingle();
  if (!isObj(me) || me.status !== 'active') return json(401, { error: 'unauthorized' });
  const linked = Object.entries(TEXT_PROVIDERS as Record<string, { env: string }>).filter(([, p]) => String(deps.env[p.env] ?? '').trim()).map(([id]) => id);
  const cfg = await configOf(deps, 'buyer', 'agent');
  return json(200, { result: 'ok', text: { linked, default: cfg.provider, assistant: linked.includes('claude') ? ['claude'] : [] } });
}
/** The line that tells an assistant it holds the message alone, and how to ask for the system's data (the member approves each kind). */
/** A read that came back as data — not `{ failed }`, `{ forbidden }` or `{ error }`. */
const META_KEYS = new Set(['period', 'vendor', 'status', 'q', 'from', 'to', 'note', 'didYouMean', 'found']);
export const gotData = (r: Json): boolean => {
  if (!r || typeof r !== 'object' || r.failed || r.forbidden || r.error || r.found === false) return false;
  // a composite read (the summary, a maker) is data only when one of its parts came back — not when every part was refused
  const parts = Object.entries(r).filter(([k]) => !META_KEYS.has(k)).map(([, v]) => v);
  const objs = parts.filter((v) => v && typeof v === 'object' && !Array.isArray(v));
  return !(parts.length && objs.length === parts.length && objs.every((v: Json) => v.forbidden || v.failed));
};
const shareRule = (agentId: string, share: string[]) => `
Privacy (the admin's rule): this message carries the member's words and only the blocks of the system's data you can see in it${share.length ? ' (approved for this message: ' + share.join(', ') + ')' : ' — none this time'}. Never guess a number of the system or say you have data you do not see.
Every figure in your answer must be one the message already carries — the member's own words or a block of the system's data. If you do not have it, say no number at all: ask for its kind in need.data and say in one line what you want to read (the answer is refused and the member is asked, so a number you did not read never reaches them). A number the member typed is theirs only as a name — «أوردر 184458», «رقم التتبع …» — never as a price, an amount or a date.
When the answer needs data of the system that is not in the message, ask for it in need.data (its kinds)${agentId === 'buyer' ? ' — the ads\' numbers (<ads_data>) with need.ads (level campaign, days 7)' : ''}${agentId === 'dev' ? ' — the site\'s checks (<site_status>) with a need.data read of kind "site"' : ''} and say in text, in one line, what you want to check; the member is asked to approve each kind first. When the answer needs no data of the system (writing, an idea, a how-to), just answer.`;
async function agent(deps: Deps, uid: string, args: Json, jwt = '', signal?: AbortSignal) {
  const parsed = parseAgent(args);
  if ('error' in parsed) return json(400, parsed);
  const req = parsed.req;
  // Safwat 25 Nov («زرار ستوب اوقف الطلب مانيوال»): the member's «إيقاف» — the page drops the request and marks its id in the member's
  // own prefs; a stopped request makes no (second) call and writes no turn, so the chat stays as the member saw it
  const stopped = async () => {
    if (signal?.aborted) return true;
    if (!req.nonce) return false;
    const { data } = await deps.db.from('user_prefs').select('data').eq('user_id', uid).eq('key', STOPS_KEY).maybeSingle();
    return stoppedIn(isObj(data) ? data.data : null, req.nonce);
  };
  const halt = () => json(499, { error: 'stopped' });
  const member = deps.userDb && jwt ? deps.userDb(jwt) : null;
  if (!member) return json(401, { error: 'unauthorized' });
  // the owner 22 Nov — the company the member agreed to for this message (a linked text company), and with `share` the message alone:
  // each kind of the system's data is read for the answer only when the member approved it for THIS request
  const company = args.provider == null ? '' : typeof args.provider === 'string' && args.provider in TEXT_PROVIDERS ? args.provider : null;
  if (company === null) return json(400, { error: 'bad_request', field: 'provider' });
  if (company && !String(deps.env[(TEXT_PROVIDERS as Record<string, { env: string }>)[company].env] ?? '').trim()) return json(503, { error: 'not_configured', provider: company });
  const sharing = Array.isArray(args.share); const share = sharing ? shareKinds(args.share, SHARE_MORE) : []; const may = (k: string) => !sharing || share.includes(k);
  const given: string[] = []; const give = (k: string) => { if (!given.includes(k)) given.push(k); };
  // Safwat 24 Nov (buyer-brain decision 3 — «موافقة دايمة لأرقام الإعلانات بس»): the admin's switch in the media buyer's tab (row «ai»
  // agents.buyer.adsAlways) — the ads' numbers go with every message to the buyer's outside AI without asking; the server decides it,
  // never the page, and every other kind is still asked about
  if (sharing && req.agent === 'buyer' && !share.includes('ads') && await adsAlways(deps)) share.push('ads');
  // 0120: the assistant from the registry, and whether the member sees it (its page's permission — the member's own client); before
  // 0120 is applied the three of marketing stand as they were (marketing.view, settings.marketing.agents)
  const reg = await deps.db.from('ai_agents').select('id, name, about, perm, sees, role, instructions, archived_at').eq('id', req.agent).maybeSingle();
  const legacy = LEGACY_AGENTS.includes(req.agent) && (!!reg.error || !isObj(reg.data)); // the three of marketing before 0120 (no table / no row)
  if (!legacy && (reg.error || !isObj(reg.data) || reg.data.archived_at)) return json(404, { error: 'not_found' });
  const allowed = legacy ? ((await member.rpc('has_perm', { key: 'marketing.view' })).data ?? 'N') !== 'N' || (await member.rpc('is_admin')).data === true
    : (await member.rpc('ai_agent_can', { p_agent: req.agent })).data === true;
  if (!allowed) return json(401, { error: 'unauthorized' });
  const row: Json = legacy ? { id: req.agent } : reg.data;
  let chat: Json | null = null;
  if (req.chatId) {
    const { data } = await deps.db.from('mkt_agent_chats').select('id, member_id, agent, title, deleted_at').eq('id', req.chatId).maybeSingle();
    if (!isObj(data) || data.member_id !== uid || data.deleted_at || data.agent !== req.agent) return json(404, { error: 'not_found' });
    chat = data;
  }
  const rows0 = chat ? ((await deps.db.from('mkt_agent_messages').select('role, text, images, source').eq('chat_id', chat.id).order('id', { ascending: false }).limit(AGENT_HISTORY)).data ?? []) : [];
  // the instructions (the registry's) and this assistant's rules and skills out of the one list (0120 ai_agent_kb); before 0120 the old row
  let agentCfg: Json = {};
  if (legacy) {
    const { data: set } = await deps.db.from('settings').select('data').eq('section', 'marketing').maybeSingle();
    const agents = isObj(set) && isObj(set.data) && isObj(set.data.agents) ? set.data.agents : {};
    agentCfg = isObj(agents[req.agent]) ? agents[req.agent] : {};
  } else {
    const kb = (await deps.db.from('ai_agent_kb').select('kind, section, title, body, agents, sort').order('kind').order('sort').limit(400)).data ?? [];
    agentCfg = { instructions: row.instructions || '', ...kbFor(kb, req.agent) };
  }
  const data = req.agent === 'buyer' && may('ads') ? await adsData(deps) : null; if (data && sharing) give('ads');
  // ش45 decision 2: the developer reads the site's last checks (PageSpeed, the WordPress updates) — numbers and versions only
  const site = req.agent === 'dev' && may('site') ? ((await deps.db.from('site_checks').select('kind, data, checked_at').in('kind', ['pagespeed', 'wp_updates'])).data ?? []) : null; if (site && sharing) give('site');
  // 0120: any other assistant reads its kinds of data with the member's own client (their RLS), the last 30 days
  let dataText = ''; let readOk = false; // readOk: at least one kind came back as data (not failed / forbidden / an error)
  const parts: Json = {}; // every kind this turn read — the model gets it (the buyers' sheet without the contact) and the page gets it as a report
  if (!LEGACY_AGENTS.includes(req.agent)) {
    const today = cairoParts(Date.parse(deps.now())).day;
    const from = new Date(Date.parse(today + 'T00:00:00Z') - 29 * 86_400_000).toISOString().slice(0, 10);
    // AM-012: the buyers' sheet is the one heavy read (a pass over the orders to know who bought before), so it is read only when the
    // message is about the customers — every other message of this assistant stays as light as it was
    const aboutBuyers = /عملاء|عميل|مشتر|شيت|عربون|customers?|buyers?|deposits?/i.test(req.question);
    for (const kind of seesOf(row).filter((k: string) => may(k) && !ON_DEMAND.includes(k))) { // v3 #4: the review / one order / the plan are read on request, not on every message
      if (kind === 'buyers' && !aboutBuyers) continue;
      if (sharing) give(kind);
      const dq = dataQuery({ kind, from: kind === 'buyers' ? '2000-01-01' : from, to: today, limit: 20, ...(kind === 'buyers' ? buyersAsk(req.question) : {}) }, { today });
      if (!('error' in dq)) { try { parts[kind] = await readData(member, uid, dq as DQ, today, req.question, true); } catch { parts[kind] = { failed: true }; } }
    }
    dataText = dataBlock(Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, forModel(k, v)]))); readOk = Object.values(parts).some(gotData);
  }
  const cfg = await configOf(deps, req.agent === 'designer' ? 'marketing' : 'buyer', req.agent === 'buyer' ? 'buyer' : 'agent', company, req.agent); // the designer writes with the house style
  // the company is given what it already has of this chat — never the system's own answers nor another company's (turns from
  // before the mark count as the default company's)
  const defaultCo = cfg.usual ?? cfg.provider;
  const rows = (Array.isArray(rows0) ? rows0 : []).filter((r: Json) => (r.source ?? defaultCo) === cfg.provider);
  const run0 = { created_by: uid, action: 'marketing', source: 'agent', label: line(req.question, 200) };
  const base = LEGACY_AGENTS.includes(req.agent) ? '' : agentBase(row) + REQ_RULE;
  // «الشؤون القانونية» (Safwat 27 Dec: «المساعد مش بيحفظ القانون — بنعمله مكتبة مصادر ثابتة… ويرد منها ويقولك مصدره»): its knowledge is
  // the fixed library, read only for the question asked — no table, no crawl, no tick. The block is the only law it is given, so an
  // answer that names a figure outside it is refused below instead of reaching the member (figureUnbacked). Nothing else is read for it.
  const legalDay = cairoParts(Date.parse(deps.now())).day;
  // 0322 review: a follow-up («طب ونسبتها كام؟») names no family of its own — the member's last turns go with the question to the route
  const legalCtx = req.agent === 'legal' ? (Array.isArray(rows0) ? rows0 : []).filter((t: Json) => t.role === 'user').slice(0, 3).reverse().map((t: Json) => String(t.text ?? '')).join(' ') : '';
  const legalText = req.agent === 'legal' ? libraryBlock(req.question, legalDay, legalCtx) : '';
  // 0322 review: the two refusals the library already words were never said. A request to write legal paper is refused before any
  // model call — the assistant never drafts — and a question that needs a person carries the handoff line after its answer.
  if (req.agent === 'legal' && needsDraft(req.question)) return json(200, { result: 'ok', text: LINES.draft + '\n\n' + LINES.notSub, actions: [], tools: [], report: [], model: cfg.model, cost_usd: 0 });
  const team = await teamOf(member, legacy, req.agent); const teamIds = team.map((a) => a.id);
  // the owner 17 Nov: the warehouse assistant knows the makers' and categories' exact names (the member's reads) to plan product work
  let plan: { vendors: Json[]; products: Json[]; categories: Json[] } | null = null; let catalog = '';
  if (req.agent === 'stock' && member && may('vendors')) { if (sharing) give('vendors');
    const [v, pr, ct] = await Promise.all([member.from('vendors').select('id, name').limit(3000), member.from('products').select('id, name, sku, vendor_id, category_ids, status, lang, translation_ids').neq('status', 'trash').limit(8000), member.from('woo_categories').select('id, name, parent_id').limit(3000)]);
    plan = { vendors: Array.isArray(v.data) ? v.data : [], products: planProducts(pr.data), categories: (Array.isArray(ct.data) ? ct.data : []).map((c: Json) => ({ id: c.id, name: c.name, nameAr: '', parentId: c.parent_id })) };
    const path = (c: Json): string => { const p = plan!.categories.find((x) => Number(x.id) === Number(c.parentId)); return p ? path(p) + ' › ' + c.name : c.name; };
    catalog = '<catalog>\nMakers: ' + plan.vendors.slice(0, 400).map((x) => x.name).join(' · ') + '\nCategories: ' + plan.categories.slice(0, 400).map(path).join(' · ') + '\n</catalog>';
  }
  // decision 10: the assistant of a team reads that team's open requests (the member's own client — their RLS) and who is in it
  let teamText = '';
  if (!legacy && typeof row.role === 'string' && row.role && may('tickets')) {
    if (sharing) give('tickets');
    try {
      const today = cairoParts(Date.parse(deps.now())).day;
      const [tk, roles, ppl] = await Promise.all([
        member.from('tickets').select('id, title, priority, status, follow_up, created_at, last_update, assignee_member, assignee_member_name').eq('assignee_role', row.role).in('status', TEAM_OPEN).limit(300),
        member.rpc('ticket_roles'), member.rpc('ticket_people'),
      ]);
      const rid = (Array.isArray(roles.data) ? roles.data : []).find((r: Json) => r && r.label === row.role)?.role_id;
      const people = (Array.isArray(ppl.data) ? ppl.data : []).filter((p: Json) => rid && p.role_id === rid);
      if (!tk.error) teamText = teamBlock(row.role, teamSummary(Array.isArray(tk.data) ? tk.data : [], people, today));
    } catch { teamText = ''; }
  }
  // the owner 26 Dec (the live test of the 70 questions, cause 1): did this message travel with any block of the system's data? The
  // three of marketing read their own (the ads' numbers, the site's checks); every other assistant reads `dataText` with the member's
  // own client. An answer that names a figure while nothing was given is refused below, before it is shown or kept.
  // (security review 26 Dec: the buyer's ads numbers and the developer's site checks count for every agent row, not only before 0120;
  // a read that failed or was refused is no data; the team's requests block carries counts)
  let hadData = !!data || (Array.isArray(site) && site.length > 0) || readOk || !!teamText || !!legalText; // the legal library is its data
  const past = (Array.isArray(rows) ? rows : []).slice().reverse();
  const ctx0: Json = { model: cfg.model, effort: cfg.effort, history: agentHistory(past), cfg: agentCfg, data, site, base, dataText, teamText, team, catalog, shareRule: sharing ? shareRule(req.agent, share) : '', sources: cfg.sources ?? '', legalText };
  const clean = (answer: Json) => cleanAgent(answer, req.agent, teamIds);
  // decision 9: the message's level first (a message with files keeps the assistant's own level — the light model does not see them)
  const size = (req.files ?? []).length ? undefined : { turns: past.map((r: Json) => ({ role: r.role, text: r.text })), question: req.question, build: (k: Cfg) => agentRequest(req, { ...ctx0, model: k.model, effort: k.effort }) };
  if (await stopped()) return halt();
  let c = await aiCall(deps, run0, cfg, agentRequest(req, ctx0), clean, size);
  if ('res' in c) return c.res;
  const ran = c.cfg; // the level the first answer ran on — the second one of this turn stays on it
  // the owner 17 Nov: the first answer may ask to read first — the web (any assistant) or Meta's live numbers (the buyer); read only,
  // then the assistant answers again with them as data; only the second answer is kept
  let cost = c.cost; let sources: Json[] = [];
  const need = c.out.need;
  // what the answer asks to read that the member did not approve: nothing is read or kept — the page asks about these kinds
  if (need && sharing) {
    const want = shareKinds((Array.isArray(need.data) ? need.data : []).map((d: Json) => d.kind).concat(need.ads ? ['ads'] : []), SHARE_MORE).filter((k) => !share.includes(k));
    if (want.length) return json(200, { result: 'ok', need_data: want, shared: [], model: c.model, cost_usd: Math.round(c.cost * 1e6) / 1e6, run_id: c.runId });
  }
  if (need) {
    const extra: string[] = [];
    if (need.research.length) { const r = await research(deps, uid, { ...await configOf(deps, 'buyer', 'research'), sources: await refsOf(deps, req.agent) }, need.research, req.question); cost += r.cost; sources = r.sources; extra.push(researchBlock(r)); if (r.sources.length) hadData = true; }
    // the owner 17 Nov: each member reads by his role and level — Meta's live numbers only for whoever sees marketing (his own has_perm)
    // the owner 18 Nov: the system's own data (a maker's account, orders …) read with the member's own client — answered in the chat
    if (Array.isArray(need.data) && need.data.length) {
      const today = cairoParts(Date.parse(deps.now())).day; const reads: Json[] = [];
      for (const d of need.data) {
        if (d.kind === 'site') continue; // the developer's site checks come with the message once approved
        if (sharing) give(d.kind);
        const dq = dataQuery({ kind: d.kind, q: d.q, from: d.from || undefined, to: d.to || undefined, limit: 20 }, { today });
        let result: Json;
        if ('error' in dq) result = { error: dq.error };
        else if (!member) result = { forbidden: true };
        else { try { result = await readData(member, uid, dq as DQ, today, req.question); } catch { result = { failed: true }; } }
        reads.push({ kind: d.kind, q: d.q, result: forModel(d.kind, result) }); if (gotData(result)) { hadData = true; parts[d.kind] = result; } // the member's sheet gets this read too
      }
      extra.push(dataReadBlock(reads));
    }
    if (need.ads) { if (sharing) give('ads'); const { data: mv } = member ? await member.rpc('has_perm', { key: 'marketing.view' }) : { data: 'N' }; const seesAds = String(mv ?? 'N') !== 'N'; if (seesAds) hadData = true; extra.push(seesAds ? liveAdsBlock(await liveAds(deps, need.ads), need.ads) : '<ads_live>\nThis member does not see the ads — say it is outside his permissions.\n</ads_live>'); }
    if (await stopped()) return halt();
    const c2 = await aiCall(deps, { ...run0, label: line('↻ ' + req.question, 200) }, ran, agentRequest(req, { ...ctx0, model: ran.model, effort: ran.effort, extra: extra.join('\n\n') }), clean);
    if ('res' in c2) return c2.res;
    c = c2; cost += c2.cost;
  }
  const out = c.out; out.need = null; out.sources = sources;
  // the legal guard, in the same spirit as the figure guard below: a number the library never gave is not shown, and no turn is kept
  if (req.agent === 'legal' && out.text && figureUnbacked(out.text, legalText).length) out.text = figureRefusal(legalRoute(req.question, legalDay, legalCtx).entries);
  if (req.agent === 'legal' && out.text && needsHandoff(req.question)) out.text = out.text.trimEnd() + '\n\n' + LINES.handoff; // «دي حاجة محتاجة محامي أو محاسب»
  if (Array.isArray(out.plan) && out.plan.length && plan) out.plan = resolvePlan(out.plan, plan); else out.plan = [];
  if (await stopped()) return halt(); // the answer came after the member stopped it: nothing is kept
  // the owner 26 Dec (the live test of the 70 questions, cause 1 — «أي رقم يطلع من غير بيانات يترفض»): an answer that names a figure
  // while the message carried no block of the system's data is not shown. The member is asked to approve a kind — the same `need` path
  // the page already asks on — and when there is nothing left to ask for the answer is replaced by one line saying what has to be read.
  // A figure the system did not give never reaches the member, and no turn is written for it. A number the member typed is his only as a
  // name (an order or a tracking number), never as a price, an amount or a date — unbackedFigures decides that.
  const readable = shareKinds(seesOf(row).concat(req.agent === 'buyer' ? ['ads'] : req.agent === 'dev' ? ['site'] : []), SHARE_MORE);
  if (!hadData && readable.length && unbackedFigures(out.text, req.question).length) {
    const want = askKinds(readable, share, SHARE_MORE);
    if (want.length) return json(200, { result: 'ok', need_data: want, shared: [], model: c.model, cost_usd: Math.round(cost * 1e6) / 1e6, run_id: c.runId });
    out.text = 'محتاج أقرا البيانات الأول قبل ما أقول رقم — قوللي أفتح إيه وأنا أجاوب.';
    // Safwat 27 Dec (0318): the one case an assistant is unsure of is counted for the week's review file — which assistant and which
    // kinds it would have needed. Never the member's question, never his name (a count and a date only); a failure here never stops
    // the answer (the member's line is already decided above)
    try { await noteAssistantGap(deps, req.agent, readable, deps.now()); } catch { /* the file's own line is the next week's */ }
  }
  const now = deps.now();
  if (!chat) {
    const { data: made, error } = await deps.db.from('mkt_agent_chats').insert({ member_id: uid, agent: req.agent, title: agentTitle(req.question), created_at: now, updated_at: now }).select('id, agent, title, created_at, updated_at').single();
    if (error || !isObj(made)) return json(500, { error: 'failed' });
    chat = made;
  } else {
    await deps.db.from('mkt_agent_chats').update({ updated_at: now }).eq('id', chat.id);
  }
  // 0150: each turn says which company answered it and the kinds of data that company was given
  const mark: Json = { source: cfg.provider, shared: given };
  // the sources the research stood on go under the answer in the chat too (the links only)
  const kept = sources.length ? out.text + '\n\nالمصادر:\n' + sources.slice(0, 8).map((x) => '- ' + x.title + ' — ' + x.url).join('\n') : out.text;
  const { data: turns, error } = await deps.db.from('mkt_agent_messages').insert([
    { chat_id: chat.id, role: 'user', text: [req.question, filesLine(req.files)].filter(Boolean).join('\n'), created_at: now, ...mark }, // the files' names only
    { chat_id: chat.id, role: 'assistant', text: kept, created_at: now, ...mark },
  ]).select('id, role, text, images, created_at, source, shared');
  if (error || !Array.isArray(turns)) return json(500, { error: 'failed' });
  // AM-012: the data this answer read goes back to the page too, in the shape the header assistant's report has — so every
  // assistant's answer can hand a sheet («تفاصيل» + «تنزيل Excel») من غير ما الصفحة تقرا حاجة لوحدها
  const report = reportOf(Object.entries(parts).map(([kind, data]) => ({ kind, data })));
  if (report.length) out.report = report;
  out.chat = { id: chat.id, agent: req.agent, title: chat.title, updated_at: now };
  out.turns = turns;
  if (sharing) out.shared = given;
  return json(200, { result: 'ok', ...out, model: c.model, cost_usd: Math.round(cost * 1e6) / 1e6, run_id: c.runId });
}
// the web research of an assistant's answer (Claude's web search, several strong sources): its own ai_runs row on the content cap;
// nothing found / a failure = an empty brief (the assistant says so), never the answer's failure
async function research(deps: Deps, uid: string, cfg: Cfg, queries: string[], q: string): Promise<{ text: string; sources: Json[]; cost: number }> {
  const none = { text: '', sources: [] as Json[], cost: 0 };
  if (cfg.provider && cfg.provider !== 'claude') return none;
  const run = await startRun(deps, { created_by: uid, action: 'marketing', source: 'research', label: line(q, 200), model: cfg.model }, cfg.cap);
  if (run.result !== 'ok') return none;
  if (!deps.env.ANTHROPIC_API_KEY?.trim()) { await finishRun(deps, run.id, { status: 'error', error: 'not_configured', cost_usd: 0 }); return none; }
  const params: Json = researchRequest(queries, { model: cfg.model, effort: cfg.effort, today: deps.now(), refs: cfg.sources ?? '' });
  const spent = { model: cfg.model, input_tokens: 0, output_tokens: 0, cache_read_tokens: 0, cache_write_tokens: 0, cost_usd: 0 };
  const seen: Json[] = []; let msg: Json | null = null;
  for (let turn = 0; turn <= TREND_CONTINUES; turn++) {
    const asked = await ask(deps, params);
    if ('error' in asked) { await finishRun(deps, run.id, { ...spent, status: 'error', error: asked.error, cost_usd: spent.cost_usd + (asked.status === null ? RESERVE_USD : 0) }); return { ...none, cost: spent.cost_usd }; }
    msg = asked.msg;
    const model = modelId(msg.model) ?? cfg.model; const u = usageOf(msg.usage);
    spent.model = model; spent.input_tokens += u.input; spent.output_tokens += u.output; spent.cache_read_tokens += u.cacheRead; spent.cache_write_tokens += u.cacheWrite;
    spent.cost_usd = Math.round((spent.cost_usd + costOf(model, msg.usage) + searchCount(msg.usage) * SEARCH_USD) * 1e6) / 1e6;
    const content: Json[] = Array.isArray(msg.content) ? msg.content : [];
    seen.push(...content);
    if (msg.stop_reason !== 'pause_turn') break;
    params.messages = [params.messages[0], { role: 'assistant', content }];
  }
  const r = researchOut(seen);
  await finishRun(deps, run.id, { ...spent, status: r.text ? 'ok' : 'error', error: r.text ? null : 'no_search' });
  return { ...r, cost: spent.cost_usd };
}
// Safwat 24 Nov (buyer-brain decision 5): «حلّل المنافس» — a research brief on one competitor the team keeps (what it sells and at what
// prices, its offers, the angles and formats of its ads and posts, what looks long-running), with the sources the search returned;
// written on the row with the server's key (0160 — a member reads it, never writes it). Meta's Ad Library is not read: its API gives
// Egypt's commercial ads to no one and its page is drawn by script — the card keeps the library's link and the team's own note.
async function competitorBrief(deps: Deps, uid: string, args: Json) {
  const id = Number(args.id);
  if (!Number.isSafeInteger(id) || id <= 0) return json(400, { error: 'bad_request', field: 'id' });
  const { data: c, error } = await deps.db.from('mkt_competitors').select('id, name, keyword, page_url, note, archived_at').eq('id', id).maybeSingle();
  if (error) return json(503, { error: 'not_ready' });
  if (!isObj(c) || c.archived_at) return json(404, { error: 'not_found' });
  const cfg = { ...await configOf(deps, 'buyer', 'research'), sources: await refsOf(deps, 'buyer') };
  const queries = competitorQueries(c);
  const r = await research(deps, uid, cfg, queries, 'منافس: ' + line(c.name, 80));
  if (!r.text) return json(502, { error: 'no_search' });
  const brief = { text: r.text.slice(0, 5000), sources: r.sources.slice(0, 12) };
  const at = deps.now();
  const { error: e2 } = await deps.db.from('mkt_competitors').update({ brief, brief_at: at }).eq('id', id);
  if (e2) return json(503, { error: 'not_ready' });
  return json(200, { result: 'ok', id, brief, brief_at: at, cost_usd: Math.round(r.cost * 1e6) / 1e6 });
}
// the buyer's live read of Meta (the owner 17 Nov — «دايما ليه اكسيس عندي علي الاعلانات»): the ads link the page saved in Vault (9.5.6)
// or the owner's secrets; GET insights only — null when not linked or Meta refused
async function liveAds(deps: Deps, ads: Json): Promise<Json[] | null> {
  let token = ''; let account = '';
  try {
    const { data } = await deps.db.rpc('mkt_secret_get', { p_name: 'ads_meta' });
    const v = typeof data === 'string' && data ? JSON.parse(data) : null;
    if (isObj(v)) { token = String(v.access_token || ''); account = String(v.account_id || ''); }
  } catch { /* none */ }
  if (!token || !account) { token = String(deps.env.META_ADS_TOKEN || '').trim(); account = String(deps.env.META_AD_ACCOUNT_ID || '').replace(/^act_/, '').trim(); }
  if (token.length < 20 || !/^[0-9]{1,30}$/.test(account)) return null;
  const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), 25_000);
  try {
    const res = await fetch(liveAdsUrl(account, ads, cairoParts(Date.parse(deps.now())).day), { headers: { authorization: 'Bearer ' + token, accept: 'application/json' }, signal: ctl.signal, redirect: 'manual' });
    if (!res.ok) return null;
    return liveAdsRows(await res.json(), ads);
  } catch { return null; } finally { clearTimeout(timer); }
}

// the owner 17 Nov — the team of assistants the member sees (0120 ai_agents_list with the member's own client: their permissions decide);
// before 0120 the three of marketing for whoever sees marketing; `but` leaves one out (the assistant answering)
async function teamOf(member: Db, mktView: boolean, but = ''): Promise<Json[]> {
  try {
    const { data, error } = await member.rpc('ai_agents_list');
    if (!error && Array.isArray(data)) return data.filter((a: Json) => isObj(a) && !a.archived_at && a.id !== but).map((a: Json) => ({ id: String(a.id), name: String(a.name ?? ''), about: String(a.about ?? '') }));
  } catch { /* before 0120 */ }
  return mktView ? LEGACY_AGENTS.filter((a) => a !== but).map((a) => ({ id: a, name: (AGENT_NAME as Json)[a] || a, about: '' })) : [];
}

// ---------------------------------------------------------------- the header's assistant (phase 12 T1, decision 8)

type DQ = ReturnType<typeof dataQuery> & { kind: string; q: string; status: string; from: string; to: string; limit: number; all: boolean };
const ORDER_COLS = 'id, number, customer_name, customer_city, status, confirm, confirm_at, deposit, total, placed_at';
const FORBIDDEN = { forbidden: true };
// One get_data read with the member's client: a refused table or RPC (RLS, has_perm) is { forbidden: true } for the model, never a throw.
// AM-012: what an outside model may see of a read — the buyers' sheet loses its contact column (buyersModel). The member's own
// screen keeps the phone (full or masked by his own permission); the model never gets one.
// Every read that goes to a model passes here — the message's own block, the second read, and the header's get_data.
const forModel = (kind: string, v: Json): Json => (kind === 'buyers' ? buyersModel(v) : v);

async function readData(member: Db, uid: string, dq: DQ, today: string, question = '', auto = false): Promise<Json> { // auto: read by the chat itself before the answer, not asked for by the assistant
  const rows = async (q: Promise<{ data: unknown; error: unknown }>) => { const { data, error } = await q; return error ? null : (Array.isArray(data) ? data : []); };
  // owner batch 2 decision 17: the delay rules every member gets (settings_public().makers.delay)
  const delay = async () => { try { const { data } = await member.rpc('settings_public'); return (data as Json)?.makers?.delay ?? null; } catch { return null; } };
  const obj = async (q: Promise<{ data: unknown; error: unknown }>) => { const { data, error } = await q; return error ? null : data; };
  // AM-010 (0439): the live count of every order by its status and by the company carrying it rides with the orders read — and only
  // when the question asks for a count or a state of the orders (Claude 2 Jan, comment 5): a warehouse question reads no counts.
  const orders = async () => {
    const [r, dl, live] = await Promise.all([rows(member.from('orders_v').select(ORDER_COLS).gte('placed_at', dq.from + 'T00:00:00+02:00').order('placed_at', { ascending: false }).limit(2000)), delay(), aboutCounts(question) ? obj(member.rpc('orders_counts')) : Promise.resolve(null)]);
    return r ? ordersData(r, dq, today, dl, isObj(live) ? live : null) : FORBIDDEN;
  };
  // AM-010 (0439): the return and cancellation reasons the system recorded — the period's counts by kind and by reason, or one
  // order's own (its number in q, the way order_pnl takes it). One call with the member's client (orders.view decides), and when the chat
  // reads by itself only for a question about a return or a cancellation; a read the assistant asked for is always done («ليه بيكنسلوا؟»).
  const returns = async () => {
    if (auto && !aboutReturns(question)) return { skipped: 'the question is not about a return or a cancellation — nothing was read' };
    const q = String(dq.q || '').trim(); const id = Number(q.replace(/[^0-9]/g, ''));
    const order = /[0-9]/.test(q) && Number.isSafeInteger(id) && id > 0 ? id : null;
    const d = await obj(member.rpc('returns_reasons', { p_from: dq.from, p_to: dq.to, p_order: order }));
    return isObj(d) ? returnsData(d, dq) : FORBIDDEN;
  };
  const tickets = async () => { const r = await rows(member.from('tickets').select('id, type, title, priority, assignee_role, status, order_number, vendor, customer, reason, follow_up, project, created_at, last_update').order('last_update', { ascending: false }).limit(500)); return r ? ticketsData(r, dq) : FORBIDDEN; };
  const tasks = async () => { const r = await rows(member.from('hr_tasks').select('id, member_id, title, status, day, until, deleted_at').is('deleted_at', null).limit(500)); return r ? tasksData(r, dq, uid) : FORBIDDEN; };
  // 0250: a maker's expense that came back («مصاريف مستردة») is no expense — before 0250 the read goes on without the column
  const expQ = (rec: boolean) => { const q = member.from('acc_expenses').select('id, on_date, direction, category, beneficiary, amount, sub_name, voided_at').is('voided_at', null); return (rec ? q.is('recovered_at', null) : q).gte('on_date', dq.from).limit(2000); };
  const expenses = async () => { let r = await rows(expQ(true)); if (!r) r = await rows(expQ(false)); return r ? expensesData(r, dq) : FORBIDDEN; };
  const sales = async () => {
    const r = await rows(member.rpc('accounts_sales', { p_from: dq.from, p_to: dq.to })); if (!r) return FORBIDDEN;
    const ids = [...new Set(r.map((x: Json) => x.vendor_id).filter(Boolean))].slice(0, 200);
    const vs = ids.length ? await rows(member.from('vendors').select('id, name').in('id', ids)) : [];
    return salesData(r, Object.fromEntries((vs ?? []).map((v: Json) => [v.id, v.name])), dq);
  };
  // AM-004 (0436): the accountant's statement, one order's own money, and the review — each one call, nothing stored. The
  // salaries never go to the model (the share card's «ممنوع يخرج أبدًا»): the net it reads is before them, and `missing` says so
  const one = async (q: Promise<{ data: unknown; error: unknown }>) => { const { data, error } = await q; return error ? null : data; };
  const pnl = async () => { const d = await one(member.rpc('accounts_pnl', { p_from: dq.from, p_to: dq.to, p_salaries: false })); return isObj(d) ? pnlData(d) : FORBIDDEN; };
  const review = async () => { const d = await one(member.rpc('accounts_review', { p_from: dq.from, p_to: dq.to })); return isObj(d) ? reviewData(d, dq) : FORBIDDEN; };
  // AM-004 v2 (0438): the spending plan — on request only (four statements: the period + three complete months), so the ordinary
  // chat does not pay for it. The horizon is the next 30 days; the asked period is the evidence the plan is built on.
  const plan = async () => { const d = await one(member.rpc('accounts_spend_plan', { p_from: dq.from, p_to: dq.to, p_days: 30, p_salaries: false })); return isObj(d) ? planData(d) : FORBIDDEN; };
  const orderPnl = async () => { // q = the order's number (its id in the system: IB-<id>)
    const id = Number(String(dq.q || '').replace(/[^0-9]/g, ''));
    if (!Number.isSafeInteger(id) || id <= 0) return { note: 'اكتب رقم الأوردر (الرقم اللي في IB-)' };
    const d = await one(member.rpc('accounts_order_pnl', { p_order: id }));
    return isObj(d) ? orderPnlData(d) : { found: false, order: id, note: 'مفيش أوردر بالرقم ده أو مش مسموح تشوفه' };
  };
  // decision 42: one maker's account — every part with the member's own client (a refused part is { forbidden } in the answer)
  const vendor = async () => {
    const vs = await rows(member.from('vendors').select('id, name, status').ilike('name', '%' + dq.q.replace(/[%_\\,()]/g, ' ') + '%').limit(20));
    if (!vs) return FORBIDDEN;
    // the owner 17 Nov: a name in Arabic letters for a Latin one (or misspelt) — by its sound among every maker the member sees
    let v = pickVendor(vs, dq.q);
    if (!v) {
      const all = await rows(member.from('vendors').select('id, name, status').limit(3000));
      v = all ? bestName(dq.q, all, (x: Json) => x.name) : null;
      if (!v) { const near = all ? nameMatches(dq.q, all, (x: Json) => x.name, 6).map((m) => m.item.name) : []; return { found: false, q: dq.q, note: near.length ? 'مفيش مبتكر بالاسم ده بالظبط — الأقرب ليه' : 'مفيش مبتكر بالاسم ده', didYouMean: near }; }
    }
    const id = v.id;
    const [items, ords, sales, bal, moves, wd, sets] = await Promise.all([
      rows(member.from('order_items').select('order_id, status, total, removed').eq('vendor_id', id).limit(5000)),
      rows(member.from('orders_v').select(ORDER_COLS).gte('placed_at', dq.from + 'T00:00:00+02:00').order('placed_at', { ascending: false }).limit(2000)),
      rows(member.rpc('accounts_sales', { p_from: dq.from, p_to: dq.to })),
      rows(member.from('dokan_balances').select('vendor_id, balance, synced_at').eq('vendor_id', id).limit(1)),
      rows(member.from('acc_vendor_moves').select('on_date, direction, kind, amount, voided_at, settled_by').eq('vendor_id', id).is('voided_at', null).limit(5000)),
      rows(member.from('dokan_withdrawals').select('amount, status, requested_at').eq('vendor_id', id).order('requested_at', { ascending: false }).limit(1)),
      rows(member.from('acc_vendor_settlements').select('id, carry_out').eq('vendor_id', id).order('id', { ascending: false }).limit(1)), // 0078: the last carry
    ]);
    return vendorData({ vendors: vs, items, orders: ords, sales, balance: bal ? bal[0] ?? null : null, balanceForbidden: bal == null, moves, carry: sets && sets[0] ? sets[0].carry_out : 0, withdrawal: wd ? wd[0] ?? null : null }, dq, today, await delay());
  };
  // decision 42: the uploaded files the member can open — company papers (RLS: admin), makers' contracts (only with the key that opens
  // them), HR documents (hr_can_see), ticket attachments (the tickets I see); paths only, signed by the page's own adapter on a click
  const files = async () => {
    const key = (await member.rpc('has_perm', { key: 'sensitive.vendor_bank' })).data;
    const [company, contracts, hr, tks, evs] = await Promise.all([
      rows(member.from('company_docs').select('id, name, type, created_at').order('created_at', { ascending: false }).limit(200)),
      key === 'F' ? rows(member.from('vendors').select('id, name, contract').not('contract', 'is', null).limit(1000)) : Promise.resolve([]),
      rows(member.from('hr_documents').select('member_id, kind, path, name, created_at, voided_at').is('voided_at', null).limit(500)),
      rows(member.from('tickets').select('id, title, attachments, created_at').order('last_update', { ascending: false }).limit(300)),
      rows(member.from('ticket_events').select('ticket_id, attachments, at').neq('attachments', '[]').order('at', { ascending: false }).limit(500)),
    ]);
    const ids = [...new Set((hr ?? []).map((d: Json) => d.member_id))].slice(0, 200);
    const ppl = ids.length ? await rows(member.from('profiles').select('id, name').in('id', ids)) : [];
    return filesData({ company: company ?? [], contracts: contracts ?? [], hr: hr ?? [], tickets: tks ?? [], events: evs ?? [], names: Object.fromEntries((ppl ?? []).map((x: Json) => [x.id, x.name])) }, dq);
  };
  switch (dq.kind) {
    case 'vendor': return await vendor();
    case 'files': return await files();
    case 'orders': return await orders();
    case 'vendors': { const r = await rows(member.from('vendors').select('id, name, status, category, lead_days, joined_at').limit(1000)); return r ? vendorsData(r, dq) : FORBIDDEN; }
    case 'balances': {
      const r = await rows(member.from('vendors').select('id, name, status, category, lead_days, joined_at').limit(1000)); if (!r) return FORBIDDEN;
      // Safwat 15 Dec: each maker's net and pending withdrawal for whoever reads the makers' accounts (their RLS), 1000 rows a page —
      // a sensitive kind: an outside AI gets it only after the member's «وافق» (IBBrainShare.SENSITIVE)
      const paged = async (q: () => Json) => { const all: Json[] = []; for (let i = 0; i < 20_000; i += 1000) { const p = await rows(q().range(i, i + 999)); if (!p) return null; all.push(...p); if (p.length < 1000) break; } return all; };
      const [bal, mv, sets, wds] = await Promise.all([
        paged(() => member.from('dokan_balances').select('vendor_id, balance').order('vendor_id')),
        paged(() => member.from('acc_vendor_moves').select('vendor_id, direction, amount, voided_at, settled_by').is('voided_at', null).is('settled_by', null).order('id')),
        paged(() => member.from('acc_vendor_settlements').select('id, vendor_id, carry_out').order('id', { ascending: false })),
        paged(() => member.from('dokan_withdrawals').select('id, vendor_id, amount, status').eq('status', 'pending').order('id')),
      ]);
      let acc: Json | false = false;
      if (bal && mv) {
        const carries: Json = {}; for (const x of sets ?? []) if (!(String(x.vendor_id) in carries)) carries[String(x.vendor_id)] = x.carry_out;
        const pending: Json = {}; for (const w of wds ?? []) pending[String(w.vendor_id)] = Number(pending[String(w.vendor_id)] || 0) + Number(w.amount || 0);
        acc = { balances: bal, moves: mv, carries, pending };
      }
      return vendorsData(r, dq, acc);
    }
    case 'customers': { const r = await rows(member.rpc('cs_customers_list')); return r ? customersData(r, dq) : FORBIDDEN; }
    // «خدمة العملاء تقرا نص المحادثة» (AM-006 — Safwat 30 Dec): the conversations the member's own permission already shows them, the
    // last six messages of each — `text` and `kind` only, never a phone, an address or an attachment, and nothing leaves the system.
    case 'messages': {
      // Claude 2 Jan: the conversations are read when the question itself is about them (like `aboutBuyers` in the customers' sheet) —
      // «كام عميل جديد؟» never reads a message. Nothing is read for another question, and the model is told why.
      if (!aboutMessages(question)) return { skipped: 'the question is not about the conversations — nothing was read' };
      const conv = await rows(member.from('cs_conversations').select('id, seg, status, last_in_at').neq('seg', 'team').order('last_in_at', { ascending: false }).limit(40));
      if (!conv) return FORBIDDEN;
      const ids = conv.map((x: Json) => String(x.id));
      const msgs = ids.length ? await rows(member.from('cs_messages').select('conversation_id, kind, text, created_at').in('conversation_id', ids).in('kind', ['in', 'out', 'auto']).order('created_at', { ascending: false }).limit(400)) : [];
      return messagesData(conv, msgs ?? []);
    }
    // AM-012 (0441): the buyers' sheet — one row per order with the customer, what he paid and when, and whether he bought before.
    // cs.view + orders.view are the function's own guard (the customers' screen and the orders'), and the phone comes masked unless
    // the member holds sensitive.customer_phone = F. The model is given it without the contact at all (buyersModel).
    case 'buyers': {
      const d = await obj(member.rpc('customers_buyers', { p_from: dq.from, p_to: dq.to, p_confirm: dq.confirm, p_customer: dq.customer, p_q: dq.q || null, p_limit: 500 }));
      return isObj(d) ? buyersData(d, dq) : FORBIDDEN;
    }
    case 'tickets': return await tickets();
    case 'tasks': return await tasks();
    case 'expenses': return await expenses();
    case 'sales': return await sales();
    case 'returns': return await returns();
    case 'pnl': return await pnl();
    case 'order_pnl': return await orderPnl();
    case 'review': return await review();
    case 'plan': return await plan();
    // 0120 «المخزن الذكي» / «الموارد البشرية الذكية» (and the header's get_data): the member's own rows only, no cost / amount / note
    case 'inventory': {
      const [lots, cons] = await Promise.all([
        rows(member.from('inv_lots').select('name, sku, reason, status, loc, mode, condition, since, closed_at').is('closed_at', null).limit(2000)),
        rows(member.from('inv_consolidations').select('id, closed_at').is('closed_at', null).limit(500)),
      ]);
      return lots ? inventoryData(lots, cons ?? [], dq, today) : FORBIDDEN;
    }
    case 'hr': {
      const [att, reqs, ppl] = await Promise.all([
        rows(member.from('hr_attendance').select('member_id, day, in_at, out_at, remote').gte('day', dq.from).lte('day', dq.to).limit(3000)),
        rows(member.from('hr_requests_v').select('member_id, type, from_day, to_day, status').order('from_day', { ascending: false }).limit(500)),
        rows(member.rpc('hr_task_people')),
      ]);
      if (!att && !reqs) return FORBIDDEN;
      const names = Object.fromEntries((ppl ?? []).map((x: Json) => [x.id, x.name]));
      return hrData(att ?? [], reqs ?? [], names, dq);
    }
    default: {
      // the team's threads (0215 — the admin's only) are no customer service conversations
      const conv = await rows(member.from('cs_conversations').select('id, status').neq('status', 'اتحلت').neq('seg', 'team').limit(2000));
      const [o, t, k, e, s] = await Promise.all([orders(), tickets(), tasks(), expenses(), sales()]);
      return summaryData({ orders: o, tickets: t, tasks: k, expenses: e, sales: s, conversations: conv ? { open: conv.length } : FORBIDDEN }, dq);
    }
  }
}

async function assistant(deps: Deps, uid: string, args: Json, jwt: string) {
  const parsed = parseAssistant(args);
  if ('error' in parsed) return json(400, parsed);
  const req = parsed.req;
  if (!deps.userDb) return json(401, { error: 'unauthorized' });
  // the owner 22 Nov: the tool loop is Claude's — a request that names another company is refused, not answered by a different one
  if (args.provider != null && args.provider !== 'claude') return json(400, { error: 'bad_request', field: 'provider' });
  // …and with `share` the model gets the member's message alone: a kind of data is read only when it is listed (approved for this
  // request); a read of another kind stops the answer and is asked about (`need`) — nothing of it is read
  const sharing = req.mode !== 'filter' && Array.isArray(args.share); const share = sharing ? shareKinds(args.share) : [];
  const member = deps.userDb(jwt);
  const today = cairoParts(Date.parse(deps.now())).day;
  const { data: me } = await member.from('profiles').select('name, role_id, status').eq('id', uid).maybeSingle();
  if (!isObj(me) || me.status !== 'active') return json(401, { error: 'unauthorized' }); // a stopped member (or one 2FA still gates) sees no profile
  const actor = sharing ? '' : String(me.name ?? ''); /* the member's name is not the message */ const roleRow = me.role_id ? (await member.from('roles').select('name').eq('id', me.role_id).maybeSingle()).data : null;
  const role = isObj(roleRow) ? String(roleRow.name ?? '') : '';
  let cfg = await configOf(deps, 'assistant', req.mode === 'filter' ? 'filter' : 'assistant');
  const base = { created_by: uid, action: 'assistant', source: req.mode, label: line(req.question, 200) };
  // the reservation covers the whole loop (security review: one turn is up to MAX_TOOL_CALLS + 2 Claude calls), and the loop stops
  // on the cap once the calls made have spent it
  const reserve = req.mode === 'filter' ? RESERVE_USD : RESERVE_USD * (MAX_TOOL_CALLS + 2);
  const run = await startRun(deps, { ...base, model: cfg.model }, cfg.cap, reserve);
  if (run.result === 'busy') return json(429, { error: 'busy' });
  if (run.result === 'cap') return json(402, { error: 'ai_cap' });
  if (run.result !== 'ok') return json(502, { error: 'ai_error' });
  if (!deps.env.ANTHROPIC_API_KEY?.trim()) { await finishRun(deps, run.id, { status: 'error', error: 'not_configured', cost_usd: 0 }); return json(503, { error: 'not_configured', provider: 'claude' }); }
  // ش45 decisions 3 and 4: the marketing assistants and the filled campaign — only for whoever may open them
  const pv = async (key: string) => { try { const { data, error } = await member.rpc('has_perm', { key }); return error ? 'N' : String(data ?? 'N'); } catch { return 'N'; } };
  const mkt = { view: (await pv('marketing.view')) !== 'N', create: (await pv('marketing.create')) === 'F' };
  const team = req.mode === 'filter' ? [] : await teamOf(member, mkt.view); const teamIds = team.map((a) => a.id);
  // the owner 17 Nov — «المدير … يوزعهم و يقسمهم صح علي الفريق»: the roles a request may go to and the people of each (names only — the
  // member's own reads: ticket_people() is empty for whoever cannot open requests), for plan_requests
  let people = '';
  if (req.mode !== 'filter' && (!sharing || share.includes('tickets') || share.includes('hr'))) { // the team's names are the system's data too
    try {
      const [rl, pp] = await Promise.all([member.rpc('ticket_roles'), member.rpc('ticket_people')]);
      const roles = Array.isArray(rl.data) ? rl.data.filter(isObj) : []; const ppl = Array.isArray(pp.data) ? pp.data.filter(isObj) : [];
      if (roles.length && ppl.length) people = '<team>\n' + roles.slice(0, 30).map((r: Json) => line(r.label, 60) + ': ' + (ppl.filter((x: Json) => x.role_id === r.role_id).map((x: Json) => line(x.name, 60)).join('، ') || '—')).join('\n') + '\n</team>';
    } catch { /* before 0113 */ }
  }
  const spent = { model: cfg.model, input_tokens: 0, output_tokens: 0, cache_read_tokens: 0, cache_write_tokens: 0, cost_usd: 0 };
  // decision 9: the chat's level from the message itself («افتحلي الأوردرات» is not the month's analysis) — on the same row's cost
  if (req.mode !== 'filter' && cfg.size) {
    const s = await sizeStep(deps, cfg, req.turns.slice(0, -1), req.question);
    spent.input_tokens += s.input; spent.output_tokens += s.output; spent.cache_read_tokens += s.cacheRead; spent.cache_write_tokens += s.cacheWrite; spent.cost_usd = s.cost;
    if (s.tier) { cfg = { ...cfg, ...cfg.size(s.tier) }; spent.model = cfg.model; }
  }
  const params = assistantRequest(req, { model: cfg.model, effort: cfg.effort, today, actor, role, mkt, team, people });
  const actions: Json[] = []; const tools: string[] = []; let text = ''; let reads = 0; const got: Json[] = []; // got: the reads for the «تفاصيل» report (decision 23)
  const typedAmounts = amountsIn(req.question); // propose_entry only for an amount the member typed (never one read from data)
  // decision 36: an advance's amount in a popup only when the member typed it in one of their turns (the popup asks otherwise)
  const typedAll = amountsIn(req.turns.filter((t: Json) => t.role === 'user').map((t: Json) => String(t.text)).join(' '));
  for (let step = 0; step <= MAX_TOOL_CALLS + 1; step++) {
    if (step > 0 && spent.cost_usd >= reserve) { await finishRun(deps, run.id, { ...spent, status: 'cap', error: 'ai_cap' }); return json(402, { error: 'ai_cap' }); }
    const asked = await ask(deps, params, 'claude');
    if ('error' in asked) {
      await finishRun(deps, run.id, { ...spent, status: 'error', error: asked.error, cost_usd: spent.cost_usd + (asked.status === null ? RESERVE_USD : 0) });
      return json(asked.error === 'not_configured' ? 503 : asked.error === 'busy' ? 429 : 502, { error: asked.error });
    }
    const msg = asked.msg; const u = usageOf(msg.usage);
    spent.model = modelId(msg.model) ?? cfg.model; spent.input_tokens += u.input; spent.output_tokens += u.output; spent.cache_read_tokens += u.cacheRead; spent.cache_write_tokens += u.cacheWrite;
    spent.cost_usd = Math.round((spent.cost_usd + costOf(spent.model, msg.usage)) * 1e6) / 1e6;
    const turn = readTurn(msg);
    if (turn.stop === 'refused') { await finishRun(deps, run.id, { ...spent, status: 'refused', error: 'refused' }); return json(200, { result: 'refused', model: spent.model, cost_usd: spent.cost_usd }); }
    if (turn.stop === 'error') { await finishRun(deps, run.id, { ...spent, status: 'error', error: 'ai_error' }); return json(502, { error: 'ai_error' }); }
    if (turn.text) text = turn.text;
    if (turn.stop === 'end') break;
    const results: Json[] = [];
    // the kinds this turn wants that the member did not approve: the answer stops here and the page asks — none of this turn is read
    if (sharing) {
      const want = shareKinds(turn.uses.filter((u: Json) => u.name === 'get_data').map((u: Json) => (isObj(u.input) ? u.input.kind : ''))).filter((k: string) => !share.includes(k));
      if (want.length) {
        await finishRun(deps, run.id, { ...spent, status: 'ok', output: { need: want } });
        return json(200, { result: 'ok', text: '', actions: [], tools: [], need: want, shared: shareKinds(tools), report: [], model: spent.model, cost_usd: spent.cost_usd, run_id: run.id });
      }
    }
    for (const use of turn.uses) {
      if (use.name === 'get_data') {
        if (reads >= MAX_TOOL_CALLS) { results.push({ id: use.id, content: 'limit: no more data reads this turn — answer with what you have', error: true }); continue; }
        const dq = dataQuery(use.input, { today, period: req.context.period });
        if ('error' in dq) { results.push({ id: use.id, content: dq.error, error: true }); continue; }
        if (sharing && !share.includes(String(dq.kind))) { results.push({ id: use.id, content: 'refused: this kind of data was not approved for this request', error: true }); continue; } // (the turn stops above; never read past it)
        reads++; tools.push(dq.kind);
        const data = await readData(member, uid, dq as DQ, today, req.question); got.push({ kind: dq.kind, data });
        results.push({ id: use.id, content: forModel(dq.kind, data) }); // the member's sheet keeps the phone, the model never gets it
      } else {
        const act = cleanAction(use.name, use.input, teamIds);
        // 0319: one code per plan, made here once (the Cairo day + a random tail) and kept on the action — the card reuses it,
        // so re-opening the card neither makes a new code nor sends a step twice, and two plans of one day never share a code
        if (act && use.name === 'plan') (act.input as Json).code = planCode(today, 1, Math.random().toString(36).slice(2, 5));
        if (act && use.name === 'propose_entry' && !typedAmounts.includes(Number((act.input as Json).amount))) { results.push({ id: use.id, content: 'refused: the amount is not in the user\'s own message — ask them for it', error: true }); continue; }
        if (act && ((use.name === 'ask_agent' && !teamIds.includes(String((act.input as Json).agent))) || (use.name === 'open_campaign' && !mkt.create))) { results.push({ id: use.id, content: 'refused: not allowed for this member', error: true }); continue; }
        if (act && use.name === 'open_form') { const vals = (act.input as Json).values as Json; if (vals.amount != null && !typedAll.includes(Number(vals.amount))) delete vals.amount; }
        if (act) { actions.push(act); results.push({ id: use.id, content: use.name === 'propose_entry' ? 'the confirm card will be shown to the user after your answer — not recorded yet' : use.name === 'open_form' ? 'a link «افتح البوب أب» is shown under your answer; the popup opens when the user clicks it, filled with these values — nothing is saved until they press its button' : use.name === 'offer_file' ? 'a download link is shown under your answer' : use.name === 'plan_categories' ? 'a link «راجع الأقسام» is shown under your answer; the user reviews and edits the tree and presses «نشر» himself — nothing is created yet' : use.name === 'ask_choice' ? 'the options show as buttons (or the fields as a popup link) under your answer — end your answer now and wait for the user\'s pick' : use.name === 'plan' ? 'a «راجع الخطة» card is shown under your answer: the member reads the goal, the moves and the ordered steps and sends each one himself — nothing is sent, nothing runs' : 'will run on the user\'s screen after your answer' }); }
        else results.push({ id: use.id, content: 'invalid input for ' + line(use.name, 40), error: true });
      }
    }
    params.messages = [...params.messages, assistantMessage(msg), toolResults(results)];
    if (req.mode === 'filter') break; // one tool call is the whole answer
    if (step === MAX_TOOL_CALLS + 1 && !text) text = 'وصلت لحد القراءات في الرد ده — اسألني تاني بسؤال أضيق.';
  }
  const out = cleanAnswer(text, actions, tools);
  await finishRun(deps, run.id, { ...spent, status: 'ok', output: out }); // the report is not stored — the page only
  return json(200, { result: 'ok', ...out, ...(sharing ? { need: [], shared: shareKinds(tools) } : {}), report: reportOf(got), model: spent.model, cost_usd: spent.cost_usd, run_id: run.id });
}

// ---------------------------------------------------------------- handler

export async function handler(req: Request, deps: Deps): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json(405, { error: 'method_not_allowed' });
  let body: unknown;
  try { body = await req.json(); } catch { return json(400, { error: 'bad_json' }); }
  const args: Json = isObj(body) ? body : {};
  const action = typeof args.action === 'string' ? args.action : '';
  const uid = await authorize(req, deps, action);
  if (!uid) return json(401, { error: 'unauthorized' });
  if (!ACTIONS.includes(action)) return json(400, { error: 'unknown_action' });
  try {
    return action === 'write' ? await write(deps, uid, args) : action === 'prompts' ? await prompts(deps, uid, args) : action === 'marketing' ? await marketing(deps, uid, args) : action === 'buyer' ? await buyer(deps, uid, args) : action === 'agent' ? await agent(deps, uid, args, jwtOf(req), req.signal)
      : action === 'brains' ? await brains(deps, uid, jwtOf(req)) : action === 'assistant' ? await assistant(deps, uid, args, jwtOf(req)) : action === 'extract' ? await extract(deps, uid, args) : action === 'trends' ? await trends(deps, uid, args) : action === 'competitor_brief' ? await competitorBrief(deps, uid, args) : action === 'kb' ? await kbRewrite(deps, uid, args) : action === 'alert' ? await alertWrite(deps, uid, args) : action === 'category_name' ? await categoryName(deps, uid, args) : action === 'seller_line' ? await sellerLine(deps, uid, args) : action === 'seller_words' ? await sellerWords(deps, uid, args) : action === 'design_words' ? await designWords(deps, uid, args, jwtOf(req)) : action === 'bundle' ? await bundleCopy(deps, uid, args, jwtOf(req)) : await studio(deps, uid, args);
  } catch (e) {
    console.error('ai-content failed', e instanceof Error ? e.name : typeof e);
    return json(500, { error: 'failed' });
  }
}

// ---------------------------------------------------------------- runtime wiring

const NO_SESSION = { auth: { persistSession: false, autoRefreshToken: false } };
let service: Db = null;
let anthropic: Anthropic | null = null;
let anthropicKey = '';
async function realDeps(): Promise<Deps> {
  const raw = Deno.env.toObject();
  service ??= createClient(raw.SUPABASE_URL ?? '', raw.SUPABASE_SERVICE_ROLE_KEY ?? '', NO_SESSION);
  const env = await vaultEnv(service, raw); // the keys written from the settings page win over the Supabase secrets (0056)
  return {
    env, db: service, now: () => new Date().toISOString(),
    userDb: (jwt) => createClient(env.SUPABASE_URL ?? '', env.SUPABASE_ANON_KEY ?? '', { ...NO_SESSION, global: { headers: { Authorization: `Bearer ${jwt}` } } }),
    userId: async (jwt) => { const { data, error } = await service.auth.getUser(jwt); return error ? null : data?.user?.id ?? null; },
    text: (provider, params) => completeText(provider, env, params, globalThis.fetch),
    claude: async (params) => {
      const key = (env.ANTHROPIC_API_KEY ?? '').trim();
      if (!anthropic || anthropicKey !== key) { anthropic = new Anthropic({ apiKey: key, timeout: 120_000, maxRetries: 0 }); anthropicKey = key; }
      // deno-lint-ignore no-explicit-any
      return await anthropic.beta.messages.create(params as any) as unknown as Json;
    },
  };
}

// Serve only as the entry point (the Supabase Edge Runtime defines EdgeRuntime); importing the module (tests) does not.
if (import.meta.main || 'EdgeRuntime' in globalThis) Deno.serve(async (req) => handler(req, await realDeps()));
