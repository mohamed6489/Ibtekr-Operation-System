// ai-images: product images with the AI (phase 5.4, docs/superpowers/plans/2026-10-31-phase-5-4-images.md), deployed with
// verify_jwt false; it authenticates here — a member's Authorization: Bearer <jwt> only, never a sync secret. The provider is
// Magnific's API (providers/magnific.ts, the only file with its HTTP shape; secret MAGNIFIC_API_KEY — without it 503
// not_configured, no call). Body { action, ...args }:
//   'generate' (the studio; the admin or products.add = F) { batch_id, index, slot: 0..5 | 'color:XX', model?, size? } → the slot
//              image made from the item's reference photos (main + refs, bucket studio) and the slot's prompt (slotPrompt), saved in
//              bucket studio under the batch → { result: 'ok', path, credits, model, run_id }. The batch itself is not written (the
//              page puts the path in the slot and saves, like 5.3's suggestions).
//   'edit'     (a studio image: products.add = F; a site product's image: products.edit = F; the admin both) { batch_id?, index?,
//              path | product_id, op: instruction | remove_bg | upscale | relight, prompt?, model?, options? } → a new image: a studio
//              path goes next to its batch, a product's image to bucket ai-images under the member → { result: 'ok', bucket, path, … }.
//   'create'   (the images tool; the admin or products.add / products.edit = F) { source: text | image, prompt?, shape, size, count,
//              model?, image? | product_id? } → 1–4 images in bucket ai-images under the member → { result: 'ok', bucket, paths, … }.
//              shape 'category' (Safwat 22 Dec — 2026-12-22-category-ai.md): a shop category's square image from «قسم جديد» / «تعديل» —
//              the description required, a reference photo optional, square sizes only (1080×1080 by default).
//   'campaign' (phase 9.5.1 «التسويق», decision 8; the admin or marketing.create = F) { campaign_id, piece, slide: null | -1 (a
//              carousel's cover) | 0..9, model?, size? } → one image of a campaign's piece, its prompt built here from the piece's
//              fields in mkt_campaigns.state (the goal, the idea, the scene, the Arabic text written into the image, the media's
//              notes, the templates' descriptions — _shared/marketing.js), its references the campaign's uploads, the site's product
//              photos and the templates' images (bucket marketing, 4 at most) → saved in bucket marketing under the campaign as
//              the provider made it (PNG / JPEG — Instagram takes no WebP) → { result: 'ok', bucket, path, credits, model, run_id }.
//              The campaign itself is not written (the page puts the path in the piece and saves). ai_runs source 'campaign'.
//   'campaign_edit' (decision 9; the same) { campaign_id, piece, slide, model?, note?, pins: [{ x, y, text }] } → the target's
//              current image edited by the instruction (the pins at their places, the general change) → a new path, same way.
//   'trend_thumbs' (ش39; the admin or marketing.create = F) {} → the newest trends without a picture (12 a call, 2 tries each) get one:
//            Instagram's CDN link mkt-publish kept, TikTok's oEmbed thumbnail, or the post page's og:image — under ref_link's rules —
//            kept as marketing/trends/<month>/<id>.<ext> → { done, tried }. 503 not_ready before 0118.
//   'ref_link' (the owner 15 Nov — «السيستم مش قابل اي لينكات»; the admin or marketing.create = F) { campaign_id, url } → any public
//              link's image (an image link, or the page's og:image — Pinterest …) fetched under the SSRF rules of _shared/ref-link.js
//              and kept as <campaign>/ref-<stamp>.<ext> in bucket marketing → { path, name }. Errors: 400 url · 404 the campaign ·
//              403 blocked (a private address / a redirect off the rules) · 422 not_image · 413 too_big · 502 unreachable.
//   'agent_image' (0084 — the owner 12 Nov, decision 6; the admin or marketing.create = F) { chat_id, prompt, size?, model? } → the
//              designer assistant's picture: the member's own designer chat (another's / a deleted one = 404), one image from the
//              prompt on the images' credit cap, stored under agents/<member>/<chat>/ in the bucket marketing (read by its member
//              only — 0084) and written into the chat as the assistant's turn → { result: 'ok', path, turn, credits, run_id }.
//   'probe'    (the admin) → the shape (keys only) of the provider's account answer, for T2.
//   'webp'     (decision 7: every result ends as WebP — the browser re-encodes it, this function's CPU budget being too small for
//              a 2K image) { bucket: studio | ai-images, path, run_id?, image: { data: base64 WebP } } → the WebP stored under the
//              same name with .webp (upsert), the original removed, the run row's path renamed → { result: 'ok', bucket, path }.
//              A studio path needs products.add and its batch; a tool path the member's own folder (the admin any). No credits.
//   'import'   (decision 8: a set made on the Magnific site, queued in image_imports by a Claude session through the Magnific MCP)
//              { id } → the row's links (https on IMPORT_HOSTS — pikaso.cdnpk.net by default — no redirects, a size and time
//              limit) fetched and stored under the importing member in bucket ai-images, one ai_runs row (source 'import', 0
//              credits), the queue row ok / partial / error with the paths → { result: 'ok', bucket, paths, imported, failed }.
//              The row's owner or the admin; a partial set is finished on the next call, an ok one answers 409 done.
//              target 'studio' (decision 9) makes a studio batch of the queued items; target 'batch' (decision 10 c) puts the
//              images into the product slots of an existing batch (items: [{ index, images }]).
//   'share'    (decision 10 b: «ابعت الصور لـ Magnific», products.add) { batch_id, indexes? } → one image_shares row per product
//              photo not shared yet (a signed link of a week, the product's name as the file name) for the bridge to upload to the
//              site's project → { result: 'ok', shared, skipped }.
//   'bridge_*' (decision 11: the system itself as the Magnific site's MCP client — providers/magnific-mcp.ts; the OAuth client and
//              the linked account's tokens in Vault through 0029's magnific_secret_get / set): bridge_status (the tool's members:
//              linked?; the admin also the account, configured, redirect), bridge_balance (the admin — the account's plan and credits from
//              its MCP's account_balance, a read: ز2 decision 47), bridge_link (the admin → the sign-in url; the PKCE state
//              kept ten minutes in magnific_oauth_states), bridge_callback { code, state } (the admin, from app/magnific-callback.html
//              → the tokens into Vault), bridge_unlink (the admin), bridge_upload { batch_id, indexes? } (products.add: the batch's
//              product photos up to the project now — creations_upload_image with the product's name — image_shares rows sent /
//              error → { uploaded, failed, skipped }; 503 not_linked when no account is linked), bridge_fetch { batch_id }
//              (products.add: the project's new results matched to the sent photos by lineage / family / name → one image_imports
//              row of target batch → importBatch in the same call → its answer + found, unmatched, import_id).
// Every call is reserved first, in one locked step in the database (ai_image_run_start, 0025: the member's throttle; the images'
// monthly cap in credits — settings «ai».image_monthly_credits against this Cairo month's image rows, pending ones at their planned
// credits — over it → 402 ai_cap and a cap row; else a pending row holding the planned credits), and the row then holds the
// outcome: action 'image', the model, the credits the provider said (else the listed estimate), cost_usd = the estimate, an error
// code only — never a prompt, an image or the key. A product's photo is fetched from the site's host only (WOO_URL, plus the
// hosts in IMAGE_HOSTS), without following redirects, within a size and a time limit. Errors: 400 bad_request
// { field }, 401 unauthorized, 404 not_found, 402 ai_cap, 429 busy (the provider's limit or a timeout, or THROTTLE calls of the member
// in 10 minutes), 503 not_configured, 502 ai_error (no usable image), 200 { result: 'refused' } when the provider refused the content.
import { createClient } from 'npm:@supabase/supabase-js@2.118.0';
import {
  MODEL_IDS, PROVIDER, creditsFor, editPrompt, extOf, imageSettings, line, noteText, parseCreate, parseEdit, parseGenerate, shapePrompt, sizeOf, slotPrompt, flowShotPrompt, studioEditPath,
  renameInState, studioGenPath, studioPathOk, toolPath, usdOf,
} from '../_shared/ai-images.js';
import { magnific, ProviderError, shape, type Provider, type Ref } from './providers/magnific.ts';
import { openaiImage } from './providers/openai-image.ts';
import { geminiImage } from './providers/gemini-image.ts';
import { cloudflareImage } from './providers/cloudflare.ts';
import { IMAGE_PROVIDERS, IMAGE_USD, VEO_USD_PER_SECOND, VOICE_USD_PER_1K, imagePick, imageStyle, providersOf, videoPick, voicePick } from '../_shared/ai-providers.js';
import { elevenTts } from './providers/elevenlabs.ts';
import { veoAspect, veoDownload, veoPoll, veoSeconds, veoStart } from './providers/veo.ts';
import { falDownload, falInput, falResult, falStatus, falSubmit } from './providers/fal.ts';
import { runwayDownload, runwayInput, runwaySubmit, runwayTask } from './providers/runway.ts';
import { klingDownload, klingInput, klingSubmit, klingTask } from './providers/kling.ts';
import { higgsfieldCancel, higgsfieldDownload, higgsfieldEstimate, higgsfieldInput, higgsfieldLinked, higgsfieldPresets, higgsfieldStatus, higgsfieldSubmit, higgsfieldUpload, videoHosts } from './providers/higgsfield.ts';
import { aiSettings } from '../_shared/ai-content.js';
import { vaultEnv } from '../_shared/secrets.js';
import { BridgeError, magnificMcp, randomText, type Bridge, type Tokens } from './providers/magnific-mcp.ts';
import { FRAME_NOTE, REF, campaignFlowNodes, creationsOf, familyOf, flowNodes, importShape, lastPageOf, lineageIds, listIdsOf, matchResults, nodeChunks, nodeDataOf, nodesOf, resolveChunk, templatePrompts, uploadedId, urlsById } from '../_shared/magnific-bridge.js';
import { brandLine } from '../_shared/campaign-see.js';
import { DEFAULT_SIZE, agentImagePath, agentImagePathOk, aspectOf, campaignGenPath, campaignPathOk, campaignPrompt, campaignRefs, campaignTarget, campaignTargets, flowKey, mediaModelOf, SPACE_IMG, parseAgentImage, placeImage, sceneRefs, templateNotes, parseCampaign, parseCampaignEdit, pinsPrompt } from '../_shared/marketing.js';
import { REF_HOPS, REF_PAGE_MAX, imageKind, pageImage, privateIp, refName, refUrl, tiktokCover } from '../_shared/ref-link.js';
import '../_shared/video-tools.js';
import '../_shared/image-tools.js'; // IBImageTools: the campaign's image tools (phase ي2 — 2026-12-06-campaign-media-pass.md) — the page runs the same file // IBVideoTools: the campaign's video tools (2026-11-30-video-tools.md) — the page runs the same file
import { MAX_OPEN_JOBS, MAX_VIDEO_BYTES, MEDIA_EXT, READ_QUESTION, boardScene, chainedArgs, currentFinal, readText, jobView, mgArgs, mixPlan, musicArgs, musicStyle, nextMix, parseVideo, queuedIds, toolPrompt, ttsArgs, videoPath, videoPathOk, waitOf } from '../_shared/mkt-video.js';
import { parseToon } from '../_shared/mcp-text.js';
import { testBridge, testFetch, testHiggsfield, testProvider, testTts } from '../_shared/test-mode.js';
import { testPng } from '../_shared/test-media.js'; // phase ط3: a test campaign's tools
import { normalize as mgNormalize } from '../_shared/magnific-models.js';
import { DOCS_MAX as HF_DOCS_MAX, DOCS_URL as HF_DOCS_URL, liveOf as hfLiveOf, parseDocs as hfParseDocs } from '../_shared/higgsfield-catalog.js'; // 2026-12-23-ai-models-live.md decision 6
import { newsOf, seenWith } from '../_shared/model-news.js'; // decision 1: «جديد» a week
import { MAX_PIECES, ROOM_H, ROOM_SIZE, ROOM_W, SHOP_DAY, parseRoomGen, parseShopGen, pieceOf, roomKeyOk, roomPath, roomPathOk, roomPick, roomPieces, roomPrompt, shopEach, shopPath, shopPathOk, shopPick, shopPrompt, shopSize, shopToday } from '../_shared/imagine-room.js';
import { rateTag } from '../_shared/imagine.js';
import { callerOf } from '../_shared/caller.ts'; // «تخيّل»: the room image (decision 12)
import { concatMp4, musicInfo, muteMp4, muxMusic } from '../_shared/mp4-concat.js'; // Safwat 7 Dec: a non-Magnific video's clips put together here (no Magnific); 14 Dec: one music under it all

// deno-lint-ignore no-explicit-any
type Db = any;
// deno-lint-ignore no-explicit-any
type Json = Record<string, any>;
export type Deps = {
  env: Record<string, string | undefined>; db: Db; now: () => string;
  userDb?: (jwt: string) => Db; userId?: (jwt: string) => Promise<string | null>;
  provider: Provider; fetch?: typeof fetch;
  bridge?: Bridge; // decision 11: the Magnific site's MCP (OAuth + tools) — the system's own client
  providers?: Record<string, Provider>; // phase 11: the direct image providers (openai / gemini) beside Magnific
  tts?: (req: { text: string; voiceId: string | null; model: string | null }) => Promise<{ bytes: Uint8Array; mime: string }>; // phase 11: ElevenLabs direct
  resolve?: (host: string) => Promise<string[] | null>; // ref_link: the host's addresses (null = the runtime cannot resolve) — tests stub it
  veo?: { start: (req: { model: string; prompt: string; image: { bytes: Uint8Array; mime: string } | null; aspect: string; seconds: number }) => Promise<string>; poll: (op: string) => Promise<{ done: boolean; uri?: string; error?: string }>; download: (uri: string) => Promise<{ bytes: Uint8Array; mime: string }> }; // phase 11: Veo direct
  fal?: { submit: (model: string, input: Json) => Promise<{ request: string; status: string; result: string }>; status: (url: string) => Promise<{ done: boolean; error?: string }>; result: (url: string) => Promise<{ url?: string; error?: string }>; download: (url: string) => Promise<{ bytes: Uint8Array; mime: string }> }; // video tools phase B: fal.ai with its key
  runway?: { submit: (body: Json) => Promise<string>; task: (id: string) => Promise<{ done: boolean; url?: string; error?: string }>; download: (url: string) => Promise<{ bytes: Uint8Array; mime: string }> }; // video tools phase D: Runway with its key
  kling?: { submit: (model: string, body: Json) => Promise<string>; task: (id: string) => Promise<{ done: boolean; url?: string; error?: string }>; download: (url: string) => Promise<{ bytes: Uint8Array; mime: string }> }; // video tools phase E: Kling direct with its key
  // video tools phase F: Higgsfield with its API key (no MCP) — the frame and a source video through its own upload link, a queued clip cancelled for real, Genjutsu Restyle's styles
  higgsfield?: { estimate: (model: string, input: Json) => Promise<number>; submit: (model: string, input: Json, idem: string) => Promise<string>; status: (id: string) => Promise<{ done: boolean; url?: string; error?: string; queued?: boolean }>; download: (url: string) => Promise<{ bytes: Uint8Array; mime: string }>;
    upload: (bytes: Uint8Array) => Promise<string>; cancel: (id: string) => Promise<'canceled' | 'started' | 'not_found'>; presets: () => Promise<{ id: string; name: string }[]> };
  sleep?: (ms: number) => Promise<void>; // phase ي2: the wait between Higgsfield image polls (tests make it instant)
  test?: boolean; // phase ط3: a test campaign's request — its tools are test-mode.js's, nothing is spent or counted on a cap
  docs?: () => Promise<string | null>; // 2026-12-23-ai-models-live.md decision 6: Higgsfield's catalog text (docs.higgsfield.ai) — none in tests = our own rows
};

const ACTIONS = ['imagine_quote', 'imagine_room', 'imagine_fetch', 'generate', 'edit', 'create', 'probe', 'webp', 'import', 'share', 'bridge_status', 'bridge_balance', 'bridge_link', 'bridge_callback', 'bridge_unlink', 'bridge_upload', 'bridge_fetch', 'bridge_prompts_sync', 'bridge_flow', 'bridge_campaign', 'bridge_campaign_fetch', 'bridge_tool', 'bridge_tool_last', 'bridge_tool_fetch', 'campaign', 'campaign_edit', 'agent_image', 'ref_link', 'trend_thumbs',
  'video_clip', 'video_voice', 'video_music', 'video_upload', 'video_assemble', 'video_poll', // 9.5.5 (decisions 57–64)
  'video_tools', 'video_quote', // the campaign's video tool (2026-11-30-video-tools.md, phase A)
  'image_tools', 'image_quote', 'campaign_fetch', // the campaign's image tools (phase ي2)
  'image_price', 'image_fetch', 'model_prices', // 2026-12-23-ai-models-live.md: any page's price before «ولّد», its pending image, the menus' prices (decisions 2, 5, 7)
  'video_read', // phase ط2 (decision 71): a «فيديو كامل»'s reference video read into words
  'video_cancel', 'video_presets']; // phase F: a queued Higgsfield clip cancelled for real · Genjutsu Restyle's styles
const SHARE_SECONDS = 7 * 24 * 3600; // a shared photo's link lives a week (the bridge uploads it to the site within that)
const MAX_WEBP_B64 = 14_000_000; // ≈ 10 MB of WebP
const STUDIO_BUCKET = 'studio';
const TOOL_BUCKET = 'ai-images';
const MKT_BUCKET = 'marketing'; // phase 9.5.1: the campaigns' images (0049)
const THROTTLE = 60;
const THROTTLE_MINUTES = 10;
const MAX_REFS = 4;
const MAX_REF_BYTES = 12_000_000;
const FETCH_MS = 20_000;
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const isObj = (v: unknown): v is Json => v !== null && typeof v === 'object' && !Array.isArray(v);
const stamp = (deps: Deps) => deps.now().replace(/[^0-9]/g, '').slice(2, 14) + Math.random().toString(36).slice(2, 6);

// ---------------------------------------------------------------- auth

type Who = { uid: string; admin: boolean; add: boolean; edit: boolean; mkt: boolean; agent: (id: string) => Promise<boolean>; imagine: () => Promise<boolean> };
async function whoIs(req: Request, deps: Deps): Promise<Who | null> {
  const jwt = /^Bearer\s+(\S+)$/i.exec(req.headers.get('authorization') ?? '')?.[1];
  if (!jwt || !deps.userDb || !deps.userId) return null;
  const member = deps.userDb(jwt);
  const perm = async (key: string) => { const { data, error } = await member.rpc('has_perm', { key }); return !error && data === 'F'; };
  const { data: adminData, error: adminErr } = await member.rpc('is_admin');
  const admin = !adminErr && adminData === true;
  const uid = await deps.userId(jwt);
  if (!uid) return null;
  // 0185 («صلاحية الطلبات الذكية»): whether the member works with an assistant — the admin, or its page's permission and its roles × levels
  const agent = async (id: string) => { const { data, error } = await member.rpc('ai_agent_can', { p_agent: id }); return !error && data === true; };
  // 0291 («تخيّل»): the editors of the looks — the admin, or the roles × levels of settings «imagine».editors
  const imagine = async () => { const { data, error } = await member.rpc('imagine_can_edit'); return !error && data === true; };
  return { uid, admin, add: admin || (await perm('products.add')), edit: admin || (await perm('products.edit')), mkt: admin || (await perm('marketing.create')), agent, imagine };
}

// ---------------------------------------------------------------- settings, the cap, the run

// the settings row «ai» (the image model and the credit cap of 5.4; the providers of phase 11) and «ai_rules» (the image style)
type ImgCfg = { model: string; monthlyCredits: number | null; ai: Json | null; rules: Json | null; usdCap: number | null };
async function settingsOf(deps: Deps): Promise<ImgCfg> {
  const { data, error } = await deps.db.from('settings').select('section, data').in('section', ['ai', 'ai_rules']);
  const rows: Json[] = !error && Array.isArray(data) ? data : [];
  const ai = rows.find((r) => r.section === 'ai')?.data; const rules = rows.find((r) => r.section === 'ai_rules')?.data;
  const aiRow = isObj(ai) ? ai : null;
  return { ...imageSettings(aiRow, deps.env), ai: aiRow, rules: isObj(rules) ? rules : null, usdCap: aiSettings(aiRow, deps.env).cap };
}
// ai_runs.model is ^[a-z0-9.-]{1,60}$ (0024): a tool's model id with slashes (Higgsfield's «bytedance/seedance-2.5/…») is kept in that
// form — the whole row was refused before (23514) and a Higgsfield image's run stayed «pending» with its reserve (Safwat 7 Dec)
const runModel = (m: unknown): string | null => { const t = String(m ?? '').toLowerCase().replace(/[^a-z0-9.-]+/g, '-').replace(/^[-.]+|[-.]+$/g, '').slice(0, 60); return t || null; };
const withModel = (row: Json): Json => (row && 'model' in row ? { ...row, model: runModel(row.model) } : row);
// a direct provider's run (USD on the content cap, 0025's ai_run_start): the same locked reservation as ai-content
async function startRunUsd(deps: Deps, row: Json, usd: number, cap: number | null) {
  if (deps.test) return await testRun(deps, row);
  const { data, error } = await deps.db.rpc('ai_run_start', { p_row: withModel(row), p_cap: cap, p_reserve: usd, p_throttle: THROTTLE, p_window_minutes: THROTTLE_MINUTES });
  if (error || !isObj(data)) return { result: 'error' as const };
  const id = Number(data.id);
  if (data.result === 'ok' && Number.isInteger(id)) return { result: 'ok' as const, id };
  return { result: data.result === 'busy' ? 'busy' as const : data.result === 'cap' ? 'cap' as const : 'error' as const };
}
// a campaign image (section «post») carries its own words: its style drops the «never» items about text (TEXT_BAN — Safwat 24 Nov)
const styleOf = (rules: Json | null, section: string, shot: number | null = null) => { const t = imageStyle(rules, section, shot, { words: section === 'post' }); return t ? ' ' + t : ''; };
// the reservation (0025 ai_image_run_start): the throttle, the credit cap and the pending row in one locked step — the cap is never
// checked here and reserved there, so two parallel calls cannot both pass it
// phase ط3 (decision 74): a test campaign's run — its row kept (the label says «اختبار»), no throttle, no cap, nothing reserved
// — the member's throttle kept (ai_run_start with nothing reserved and no cap), so a test campaign is no way around it
async function testRun(deps: Deps, row: Json) {
  const { data, error } = await deps.db.rpc('ai_run_start', { p_row: withModel({ ...row, label: line('اختبار · ' + String(row.label ?? ''), 200) }), p_cap: null, p_reserve: 0, p_throttle: THROTTLE, p_window_minutes: THROTTLE_MINUTES });
  if (error || !isObj(data)) return { result: 'error' as const };
  const id = Number(data.id);
  if (data.result === 'ok' && Number.isInteger(id)) return { result: 'ok' as const, id };
  return { result: data.result === 'busy' ? 'busy' as const : 'error' as const };
}
async function startRun(deps: Deps, row: Json, credits: number, capCredits: number | null) {
  if (deps.test) return await testRun(deps, row);
  const { data, error } = await deps.db.rpc('ai_image_run_start', { p_row: withModel(row), p_cap_credits: capCredits, p_credits: credits, p_cost: usdOf(credits), p_throttle: THROTTLE, p_window_minutes: THROTTLE_MINUTES });
  if (error || !isObj(data)) return { result: 'error' as const };
  const id = Number(data.id);
  if (data.result === 'ok' && Number.isInteger(id)) return { result: 'ok' as const, id };
  return { result: data.result === 'busy' ? 'busy' as const : data.result === 'cap' ? 'cap' as const : 'error' as const };
}
async function finishRun(deps: Deps, id: number, row: Json) {
  if (deps.test) { row = { ...row, credits: 0, cost_usd: 0 }; delete row.tool; } // a test run counts on no cap (ai_video_credits_used reads the tool)
  const { error } = await deps.db.from('ai_runs').update(withModel(row)).eq('id', id);
  if (error) console.error('ai_runs update failed', error.code ?? '');
}

// 2026-12-23-ai-models-live.md decision 3 (Safwat: «يفضل منصة بحالته»): Magnific's API key «رصيده خلص» while its last answer was 402
// (its credits ran out), back with its next image — sync_state «magnific_api_state» { low, at }, no figure and no key.
// Decision 12 (the live test of 23 Dec — the account's credits all spent, its refusal said «الـ AI مارجّعش صورة سليمة»): the linked
// account the same — «magnific_state», set when Magnific refuses a generation and the account's own balance (account_balance — a read)
// is under its price, or the day's read of its lists finds no credits; gone with its next accepted generation or a read that finds some
const MG_API_STATE = 'magnific_api_state'; const MG_ACC_STATE = 'magnific_state';
async function lowSet(deps: Deps, key: string, low: boolean) {
  if (deps.test) return;
  const now = deps.now();
  try { await deps.db.from('sync_state').upsert({ key, value: { low, at: now }, updated_at: now }, { onConflict: 'key' }); } catch { /* the next image says it again */ }
}
async function lowOf(deps: Deps, key: string, today = false): Promise<boolean> {
  try { const { data } = await deps.db.from('sync_state').select('value').eq('key', key).maybeSingle(); return isObj(data) && isObj(data.value) && data.value.low === true && (!today || utcDay(data.value.at) === utcDay(deps.now())); } catch { return false; }
}
const apiLow = (deps: Deps, low: boolean) => lowSet(deps, MG_API_STATE, low);
const apiIsLow = (deps: Deps) => lowOf(deps, MG_API_STATE);
const accLow = (deps: Deps, low: boolean) => lowSet(deps, MG_ACC_STATE, low);
const accIsLow = (deps: Deps) => lowOf(deps, MG_ACC_STATE);
// Cloudflare's free share of the day (2026-12-23-imagine.md decision 37): used up = «cloudflare_state», true for its own UTC day only — the share
// comes back at 00:00 UTC by itself — and gone sooner with a picture it makes. imagine_public (0431) reads the same row by its updated_at
const CF_STATE = 'cloudflare_state'; const utcDay = (at: unknown) => String(at).slice(0, 10);
const cfLow = (deps: Deps, low: boolean) => lowSet(deps, CF_STATE, low);
const cfIsLow = (deps: Deps) => lowOf(deps, CF_STATE, true);
// the linked account's credits left as Magnific says them (account_balance — a read, never a charge); null = not read
async function accountCredits(deps: Deps, token: string): Promise<number | null> {
  try {
    const d = await deps.bridge!.callTool(token, 'account_balance', {}) as Json;
    const n = isObj(d) && isObj(d.credits) && d.credits.available != null && d.credits.available !== '' ? Number(d.credits.available) : NaN;
    return Number.isFinite(n) && n >= 0 ? n : null;
  } catch { return null; }
}
// a refused generation on the account: its credits under the price = «رصيده خلص» (true — the state set); enough credits = the refusal
// is Magnific's own (false — the state gone); no balance read = false and the state as it was
async function accountOut(deps: Deps, token: string, price: number): Promise<boolean> {
  const n = await accountCredits(deps, token); if (n == null) return false;
  const out = n < Math.max(1, price);
  if (out !== (await accIsLow(deps))) await accLow(deps, out);
  return out;
}
// a read of the account's credits (the day's lists, the admin's «اختبار الربط»): none left = «رصيده خلص», some = the state gone
async function accountState(deps: Deps, left: number | null) { if (left == null || deps.test) return; const low = left <= 0; if (low !== (await accIsLow(deps))) await accLow(deps, low); }
// the image platforms «رصيده خلص» now (image_tools): the API key's last 402, the account's credits, Cloudflare's day
async function lowList(deps: Deps): Promise<string[]> { const out: string[] = []; if (await apiIsLow(deps)) out.push('magnific_api'); if (await accIsLow(deps)) out.push('magnific'); if (await cfIsLow(deps)) out.push('cloudflare'); return out; }
type Stored = { bucket: string; path: string }[];
// The common path of the three actions: the cap, the reservation, the key, the provider, the files, the row.
type Work = (prov: Provider, model: string, style: string) => Promise<{ images: { bytes: Uint8Array; mime: string }[]; credits: number | null }>;
// The common path of the image actions: the cap, the reservation, the key, the provider, the files, the row. Phase 11 (decision 15):
// the tool's provider from the settings — Magnific as before (credits), or a direct provider (openai / gemini) whose cost is USD on the
// content cap; the image style of the settings (decision 14) is handed to the caller's prompt.
async function runImages(deps: Deps, base: Json, model: string, count: number, work: Work, store: (img: { bytes: Uint8Array; mime: string }, n: number) => Promise<{ bucket: string; path: string } | null>, tool = 'studio', section = 'products', shot: number | null = null): Promise<Response> {
  const cfg = await settingsOf(deps);
  const pick = imagePick(cfg.ai, tool);
  const direct = pick.provider !== 'magnific';
  const prov = direct ? deps.providers?.[pick.provider] : deps.provider;
  if (direct) model = pick.model;
  const style = styleOf(cfg.rules, section, shot);
  const planned = direct || deps.test ? 0 : creditsFor(model, count);
  const usd = direct && !deps.test ? Math.round(((IMAGE_USD as Record<string, number>)[model] ?? 0.2) * Math.max(1, count) * 1e6) / 1e6 : 0;
  // the planned credits (or USD) are held on the pending row (the cap counts them while the call runs)
  const run = direct ? await startRunUsd(deps, { ...base, model }, usd, cfg.usdCap) : await startRun(deps, { ...base, model }, planned, cfg.monthlyCredits);
  if (run.result === 'cap') return json(402, { error: 'ai_cap' });
  if (run.result === 'busy') return json(429, { error: 'busy' });
  if (run.result !== 'ok') return json(502, { error: 'ai_error' });
  // the two faces of not_configured, told apart for the admin: the secret is not set (configured false) / the provider refused the key (status)
  const envKey = (IMAGE_PROVIDERS as Record<string, { env: string }>)[pick.provider]?.env ?? 'MAGNIFIC_API_KEY';
  if (!prov || !deps.env[envKey]?.trim()) { await finishRun(deps, run.id, { status: 'error', error: 'not_configured', credits: 0, cost_usd: 0, output: { configured: false, provider: pick.provider } }); return json(503, { error: 'not_configured', configured: false, provider: pick.provider }); }
  let out: { images: { bytes: Uint8Array; mime: string }[]; credits: number | null };
  try { out = await work(prov, model, style); } catch (e) {
    const kind = e instanceof ProviderError ? e.kind : 'ai_error';
    // a lost answer (busy after a timeout) keeps its planned credits; a refusal or a clear error costs nothing here
    const credits = kind === 'busy' ? planned : 0; const cost = kind === 'busy' && direct ? usd : usdOf(credits);
    const status = e instanceof ProviderError ? e.status : null;
    const detail = e instanceof ProviderError ? e.detail : e instanceof Error ? line(e.name + ': ' + e.message, 200) : null;
    await finishRun(deps, run.id, { status: kind === 'refused' ? 'refused' : 'error', error: kind, credits, cost_usd: cost, output: { configured: true, status, detail, provider: pick.provider } });
    if (pick.provider === 'magnific' && status === 402) await apiLow(deps, true); // decision 3: «رصيده خلص»
    if (pick.provider === 'cloudflare' && kind === 'credits_low') await cfLow(deps, true); // its day's share
    if (kind === 'refused') return json(200, { result: 'refused', model, credits: 0, run_id: run.id, provider: pick.provider });
    return json(kind === 'not_configured' ? 503 : kind === 'busy' ? 429 : kind === 'credits_low' ? 402 : 502, { error: kind, configured: true, status, provider: pick.provider });
  }
  const stored: Stored = [];
  for (let n = 0; n < out.images.length && n < count; n++) { const s = await store(out.images[n], n + 1); if (s) stored.push(s); }
  const credits = direct ? 0 : (out.credits ?? planned); const cost = direct ? usd : usdOf(credits);
  if (!stored.length) { await finishRun(deps, run.id, { status: 'error', error: 'ai_error', credits, cost_usd: cost }); return json(502, { error: 'ai_error', provider: pick.provider }); }
  await finishRun(deps, run.id, { status: 'ok', credits, cost_usd: cost, output: { paths: stored.map((s) => s.path), bucket: stored[0].bucket, provider: pick.provider } });
  if (pick.provider === 'magnific' && await apiIsLow(deps)) await apiLow(deps, false); // decision 3: charged again — the state goes
  if (pick.provider === 'cloudflare' && await cfIsLow(deps)) await cfLow(deps, false);
  return json(200, { result: 'ok', bucket: stored[0].bucket, path: stored[0].path, paths: stored.map((s) => s.path), credits, cost_usd: cost, model, provider: pick.provider, run_id: run.id });
}

// ---------------------------------------------------------------- files

const SIGN_SECONDS = 600;
// an image of a bucket as the provider's reference: its bytes and a signed https link good for ten minutes (the provider fetches
// the original by the link; the bytes stay the fallback)
async function download(db: Db, bucket: string, path: string): Promise<Ref | null> {
  const { data, error } = await db.storage.from(bucket).download(path);
  if (error || !data) return null;
  const bytes = new Uint8Array(await data.arrayBuffer());
  if (!bytes.length || bytes.length > MAX_REF_BYTES) return null;
  const ext = path.split('.').pop()!.toLowerCase();
  const { data: sg } = await db.storage.from(bucket).createSignedUrl(path, SIGN_SECONDS);
  const url = typeof sg?.signedUrl === 'string' && /^https:\/\//.test(sg.signedUrl) ? sg.signedUrl : null;
  return { bytes, mime: ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg', url };
}
// a campaign's stored video or audio file (a clip, a cut, a voice-over): up to MAX_VIDEO_BYTES, its type from its name — download() is
// the image one (12 MB, an image type): a 10 s Higgsfield clip of 14 MB was taken as missing («ولّد كل المشاهد الأول» — Safwat 12
// Dec), and a clip put on Magnific for a mix went up as «image/jpeg»
async function downloadVideo(db: Db, bucket: string, path: string): Promise<{ bytes: Uint8Array; mime: string } | null> {
  const { data, error } = await db.storage.from(bucket).download(path);
  if (error || !data || (typeof data.size === 'number' && data.size > MAX_VIDEO_BYTES)) return null;
  const bytes = new Uint8Array(await data.arrayBuffer()); if (!bytes.length || bytes.length > MAX_VIDEO_BYTES) return null;
  const ext = path.split('.').pop()!.toLowerCase();
  return { bytes, mime: (Object.entries(MEDIA_EXT as Record<string, string>).find(([, e]) => e === ext) ?? ['video/mp4'])[0] };
}
async function upload(db: Db, bucket: string, path: string, img: { bytes: Uint8Array; mime: string }) {
  const { error } = await db.storage.from(bucket).upload(path, img.bytes, { contentType: img.mime, upsert: false });
  if (error) console.error('ai-images store ' + bucket + ' ' + img.bytes.length + ': ' + String(error.message ?? '').replace(/[^\w: .-]/g, '').slice(0, 120)); // why (no path, no name)
  return error ? null : { bucket, path };
}
// the hosts a product photo may be fetched from: the site's (WOO_URL) and the ones listed in IMAGE_HOSTS (a CDN), exact names
function photoHosts(env: Deps['env']) {
  const hosts = new Set<string>();
  try { if (env.WOO_URL) hosts.add(new URL(env.WOO_URL).hostname.toLowerCase()); } catch { /* no site host */ }
  for (const h of (env.IMAGE_HOSTS ?? '').split(',')) { const x = h.trim().toLowerCase(); if (/^[a-z0-9.-]+$/.test(x)) hosts.add(x); }
  return hosts;
}
// a product's main image from the mirror, fetched by the server: https on an allowed host only, no redirects, a size and a time limit
async function productPhoto(deps: Deps, productId: number): Promise<Ref | null> {
  const { data } = await deps.db.from('products').select('id, image_url').eq('id', productId).maybeSingle();
  let url: URL | null = null;
  try { url = isObj(data) && typeof data.image_url === 'string' ? new URL(data.image_url) : null; } catch { url = null; }
  if (!url || url.protocol !== 'https:' || url.username || url.password || !photoHosts(deps.env).has(url.hostname.toLowerCase())) return null;
  try {
    const r = await (deps.fetch ?? fetch)(url.href, { redirect: 'error', signal: AbortSignal.timeout(FETCH_MS) });
    if (!r.ok) return null;
    const declared = Number(r.headers.get('content-length'));
    if (Number.isFinite(declared) && declared > MAX_REF_BYTES) return null;
    const bytes = new Uint8Array(await r.arrayBuffer());
    if (!bytes.length || bytes.length > MAX_REF_BYTES) return null;
    const ct = (r.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
    return { bytes, mime: ct === 'image/png' || ct === 'image/webp' ? ct : 'image/jpeg', url: url.href };
  } catch { return null; }
}
// the tool's photo (base64 from the browser): kept in the member's folder as the source and signed, so the provider gets a link
async function storedPhoto(deps: Deps, uid: string, image: { media_type: string; data: string }, st: string): Promise<Ref> {
  const bytes = Uint8Array.from(atob(image.data), (c) => c.charCodeAt(0));
  const path = `${uid}/src-${st}.${extOf(image.media_type)}`;
  const up = await upload(deps.db, TOOL_BUCKET, path, { bytes, mime: image.media_type });
  const { data: sg } = up ? await deps.db.storage.from(TOOL_BUCKET).createSignedUrl(path, SIGN_SECONDS) : { data: null };
  return { bytes, mime: image.media_type, url: typeof sg?.signedUrl === 'string' && /^https:\/\//.test(sg.signedUrl) ? sg.signedUrl : null };
}

// ---------------------------------------------------------------- generate (a studio slot)

async function readBatchItem(deps: Deps, batchId: string, index: number) {
  const { data: batch } = await deps.db.from('studio_batches').select('id, brand_id, state, archived_at').eq('id', batchId).maybeSingle();
  const items = isObj(batch?.state) && Array.isArray(batch.state.items) ? batch.state.items : [];
  const item = batch && !batch.archived_at ? items[index] : null;
  if (!isObj(item)) return null;
  const brand = batch.brand_id ? ((await deps.db.from('brands').select('name').eq('id', batch.brand_id).maybeSingle()).data?.name ?? '') : '';
  return { item, brand };
}
// the item's reference photos: its main photo first, then its references and the color's photo — this batch's paths only
async function itemRefs(deps: Deps, batchId: string, item: Json, slot: number | { color: string; shot?: number }) {
  // the three flows: a color's own reference photo first (the maker's row of that color), then the product's
  const own = isObj(slot) && isObj(item.colorRefs) ? item.colorRefs[slot.color] : null;
  const paths = [own, item.main, ...(Array.isArray(item.refs) ? item.refs : []), isObj(slot) && isObj(item.colorImages) ? item.colorImages[slot.color] : null]
    .filter((p): p is string => typeof p === 'string' && studioPathOk(batchId, p));
  const refs: Ref[] = [];
  for (const p of [...new Set(paths)].slice(0, MAX_REFS)) { const r = await download(deps.db, STUDIO_BUCKET, p); if (r) refs.push(r); }
  return refs;
}

async function generate(deps: Deps, who: Who, args: Json) {
  if (!who.add) return json(401, { error: 'unauthorized' });
  // 2026-12-23-ai-models-live.md decision 5: a picked platform's model is the catalog's to check (catalogPickOf), not the old four's
  const parsed = parseGenerate(args.tool != null ? { ...args, model: null } : args);
  if ('error' in parsed) return json(400, parsed);
  const { batchId, index, slot, model, size, note } = parsed.req;
  const read = await readBatchItem(deps, batchId, index);
  if (!read) return json(404, { error: 'not_found' });
  const refs = await itemRefs(deps, batchId, read.item, slot);
  if (!refs.length) return json(400, { error: 'bad_request', field: 'reference' });
  let colorName = '';
  if (isObj(slot)) colorName = ((await deps.db.from('sku_colors').select('name_en').eq('code', slot.color).maybeSingle()).data?.name_en ?? '') as string;
  // the three flows (docs/superpowers/plans/2026-11-14-studio-flows.md): the five shots of the owner's rules, by product or by color
  const flow = read.item.flow === 2;
  const shot = isObj(slot) ? (Number.isInteger(slot.shot) ? slot.shot : 0) : slot;
  const prompt = flow ? flowShotPrompt(read.item, shot, { brand: read.brand, colorName }) : slotPrompt(read.item, slot, { brand: read.brand, colorName });
  if (!prompt) return json(400, { error: 'bad_request', field: 'sizes' }); // a size drawing needs a numeric size
  const label = line(read.item.nameEn || read.item.nameAr || '', 200) || '#' + (index + 1);
  const base = { created_by: who.uid, action: 'image', source: 'studio', label, batch_id: batchId, item_index: index };
  const st = stamp(deps);
  // decision 5: the platform and model the member picked (one picker), on the catalog's own path; none = as before
  const cp = catalogPickOf(args); if (cp && 'error' in cp) return cp.error;
  if (cp) {
    const cfg = await settingsOf(deps);
    return await toolImage(deps, cfg, cp.pick, prompt + noteText(note) + styleOf(cfg.rules, 'products', flow ? shot : null), size.w + 'x' + size.h, size, refs, base, (ext) => studioGenPath(batchId, index, slot, st, ext), null, STUDIO_BUCKET);
  }
  return await runImages(deps, base, model, 1,
    (prov, m, style) => prov.generate({ model: m, prompt: prompt + noteText(note) + style, width: size.w, height: size.h, count: 1, references: refs }),
    (img) => upload(deps.db, STUDIO_BUCKET, studioGenPath(batchId, index, slot, st, extOf(img.mime)), img), 'studio', 'products', flow ? shot : null);
}

// ---------------------------------------------------------------- edit (a studio image or a product's image)

async function edit(deps: Deps, who: Who, args: Json) {
  const parsed = parseEdit(args);
  if ('error' in parsed) return json(400, parsed);
  const { batchId, path, productId, op, prompt, model, options, pins } = parsed.req;
  let image: Ref | null = null; let imageUrl: string | null = null; let base: Json; let where: (img: { bytes: Uint8Array; mime: string }, n: number) => Promise<{ bucket: string; path: string } | null>;
  if (path) {
    if (!who.add) return json(401, { error: 'unauthorized' });
    if (!batchId || !studioPathOk(batchId, path)) return json(400, { error: 'bad_request', field: 'path' });
    const index = Number.isInteger(args.index) && args.index >= 0 && args.index <= 999 ? args.index : 0;
    const read = await readBatchItem(deps, batchId, index);
    if (!read) return json(404, { error: 'not_found' });
    image = await download(deps.db, STUDIO_BUCKET, path);
    // the background cutout takes a URL: a signed one of the bucket, good for ten minutes
    if (op === 'remove_bg') { const { data: sg } = await deps.db.storage.from(STUDIO_BUCKET).createSignedUrl(path, 600); imageUrl = typeof sg?.signedUrl === 'string' ? sg.signedUrl : null; }
    const label = line(read.item.nameEn || read.item.nameAr || '', 200) || '#' + (index + 1);
    base = { created_by: who.uid, action: 'image', source: 'edit', label, batch_id: batchId, item_index: index };
    const st = stamp(deps);
    where = (img) => upload(deps.db, STUDIO_BUCKET, studioEditPath(batchId, index, st, extOf(img.mime)), img);
  } else {
    if (!who.edit) return json(401, { error: 'unauthorized' });
    image = await productPhoto(deps, productId as number);
    const { data: p } = await deps.db.from('products').select('id, name, image_url').eq('id', productId).maybeSingle();
    if (!p) return json(404, { error: 'not_found' });
    imageUrl = image && typeof p.image_url === 'string' ? p.image_url : null; // the mirror's https photo (productPhoto checked its host)
    base = { created_by: who.uid, action: 'image', source: 'edit', label: line(p.name ?? '', 200) || '#' + productId, product_id: productId };
    const st = stamp(deps);
    where = (img, n) => upload(deps.db, TOOL_BUCKET, toolPath(who.uid, st, n, extOf(img.mime)), img);
  }
  if (!image) return json(404, { error: 'not_found' });
  const ref = image;
  return await runImages(deps, base, model, 1,
    (prov, m) => prov.edit({ model: m, op, prompt: editPrompt(op, prompt, options, pins), image: ref, imageUrl, options }),
    (img, n) => where(img, n));
}

// ---------------------------------------------------------------- create (the images tool)

async function create(deps: Deps, who: Who, args: Json) {
  if (!who.add && !who.edit) return json(401, { error: 'unauthorized' });
  const parsed = parseCreate(args.tool != null ? { ...args, model: null } : args); // decision 5: the catalog checks a picked model
  if ('error' in parsed) return json(400, parsed);
  const { source, prompt, shape, size, count, model, image, productId, sizes, bundleIds, bundleName } = parsed.req;
  const refs: Ref[] = [];
  let subject = '';
  const st = stamp(deps);
  let pieces: string[] = [];
  // the platform and model the member picked — asked before any photo is read
  const cp = catalogPickOf(args); if (cp && 'error' in cp) return cp.error;
  if (shape === 'bundle') {
    // B2b (29 Dec): a bundle's image is made from its pieces' own photos, in the order the page sent. Every piece is in it, or there is
    // no image: a photo that cannot be read = the ids of its pieces (the page names them), and a model that takes fewer photos than the
    // pieces is refused — it would be handed the first ones and leave a piece out in silence. A draft's picture: products.add, as the draft
    if (!who.add) return json(401, { error: 'unauthorized' });
    const ids = bundleIds as number[];
    if (cp && ids.length > (Number(IT.model(cp.pick.tool, cp.pick.model)?.refs) || 0)) return json(400, { error: 'bad_request', field: 'model' });
    const { data: rows } = await deps.db.from('products').select('id, name').in('id', ids);
    const byId = new Map<number, string>(((rows as Json[] | null) ?? []).map((r) => [Number(r.id), String(r.name ?? '')]));
    const photos = await Promise.all(ids.map((id) => productPhoto(deps, id)));
    const missing = ids.filter((_, i) => !photos[i]);
    if (missing.length) return json(400, { error: 'bad_request', field: 'reference', product_ids: missing });
    refs.push(...(photos as Ref[])); pieces = ids.map((id) => byId.get(id) ?? '');
    subject = bundleName || pieces.filter(Boolean).join(' + ');
  } else if (source === 'image') {
    if (image) refs.push(await storedPhoto(deps, who.uid, image, st));
    else if (productId) {
      const { data: p } = await deps.db.from('products').select('id, name').eq('id', productId).maybeSingle();
      if (!p) return json(404, { error: 'not_found' });
      subject = p.name ?? '';
      const ref = await productPhoto(deps, productId); if (ref) refs.push(ref);
    }
    if (!refs.length) return json(400, { error: 'bad_request', field: 'image' });
  }
  const full = shapePrompt(shape, subject, prompt, { sizes, ref: refs.length > 0, pieces });
  if (!full) return json(400, { error: 'bad_request', field: 'sizes' });
  // Safwat 22 Dec (2026-12-22-category-ai.md decision 4): a category's image from «قسم جديد» / «تعديل» — named so in «سجل الصور»
  // B2b: a bundle's image is named in «سجل الصور» by the bundle, not by its pieces («صورة طقم · طقم البامبو»)
  const label = line((shape === 'category' ? 'صورة قسم · ' : shape === 'bundle' ? 'صورة طقم · ' : '') + (subject || prompt) + (shape === 'size' ? ' — المقاس' : ''), 200) || 'صورة';
  const base = { created_by: who.uid, action: 'image', source: 'tool', label, product_id: productId };
  // 2026-12-23-ai-models-live.md decision 5: the platform and model the member picked (the one picker) — one image a request on the
  // catalog's own path (its price asked again, its cap, a pending one fetched by image_fetch); none = the settings' provider as before
  if (cp) {
    if (count !== 1) return json(400, { error: 'bad_request', field: 'count' });
    const cfg = await settingsOf(deps);
    return await toolImage(deps, cfg, cp.pick, full + styleOf(cfg.rules, 'products', null), size.w + 'x' + size.h, size, refs, base, (ext) => toolPath(who.uid, st, 1, ext), null, TOOL_BUCKET);
  }
  return await runImages(deps, base, model, count,
    (prov, m, style) => prov.generate({ model: m, prompt: full + style, width: size.w, height: size.h, count, references: refs }),
    (img, n) => upload(deps.db, TOOL_BUCKET, toolPath(who.uid, st, n, extOf(img.mime)), img), 'tool', 'products');
}

// ---------------------------------------------------------------- campaign / campaign_edit (phase 9.5.1, decisions 8–9)

// Safwat 13 Dec (decision 52): Ibtekr's palette from «الهوية البصرية» (settings «brand») in every campaign image prompt
async function brandOf(deps: Deps) { try { const { data } = await deps.db.from('settings').select('data').eq('section', 'brand').maybeSingle(); return brandLine(isObj(data) ? data.data : null); } catch { return brandLine(null); } }
// the campaign (open, not archived) whose piece is asked — its state as the page saved it (the page flushes its edits first)
async function readCampaign(deps: Deps, id: string) {
  const { data } = await deps.db.from('mkt_campaigns').select('id, name, state, archived_at').eq('id', id).maybeSingle();
  return isObj(data) && !data.archived_at ? data : null;
}
// the references the server can load, in their order: the photos to feature first (the campaign's uploads, the site's product
// photos), then the examples (uploaded examples, the templates' images — and the templates' descriptions for the prompt)
async function campaignInputs(deps: Deps, campaignId: string, t: Json) {
  const r = campaignRefs(t, campaignId); const refs: Ref[] = []; const templates: Json[] = [];
  let useCount = 0; let styleCount = 0;
  for (const x of r.use) {
    const ref = x.path ? await download(deps.db, MKT_BUCKET, x.path) : x.product ? await productPhoto(deps, x.product) : null;
    if (ref && refs.length < MAX_REFS) { refs.push(ref); useCount += 1; }
  }
  for (const x of r.style) {
    let ref: Ref | null = null;
    if (x.path) ref = await download(deps.db, MKT_BUCKET, x.path);
    else if (x.tpl) {
      const { data: tp } = await deps.db.from('mkt_templates').select('id, kind, image, descr, deleted_at').eq('id', x.tpl).maybeSingle();
      if (isObj(tp) && !tp.deleted_at) {
        if (typeof tp.descr === 'string' && tp.descr.trim()) templates.push({ kind: tp.kind, descr: tp.descr });
        if (typeof tp.image === 'string' && /^templates\/[A-Za-z0-9._-]{1,120}$/.test(tp.image)) ref = await download(deps.db, MKT_BUCKET, tp.image);
      }
    }
    if (ref && refs.length < MAX_REFS) { refs.push(ref); styleCount += 1; }
  }
  return { refs, useCount, styleCount, templates };
}
async function campaignTargetOf(deps: Deps, req: Json): Promise<{ error: Response } | { t: Json }> {
  const c = await readCampaign(deps, req.campaignId); if (!c) return { error: json(404, { error: 'not_found' }) };
  const t = campaignTarget(c.state, req.piece, req.slide); if (!t) return { error: json(400, { error: 'bad_request', field: 'piece' }) };
  return { t };
}
async function campaign(deps: Deps, who: Who, args: Json) {
  if (!who.mkt) return json(401, { error: 'unauthorized' });
  const parsed = parseCampaign(args);
  if ('error' in parsed) return json(400, parsed);
  const req = parsed.req; const got = await campaignTargetOf(deps, req); if ('error' in got) return got.error;
  const t = got.t as Json;
  // Safwat 12 Dec (the type × tool test): a video on the Space has its frames made on the Space with it («ابعت لـ Magnific»), never on
  // the image API's credits — imagePickOf's null for the Space fell to runImages and its old model, then the Space made them again
  if (t.kind === 'فيديو' && isObj(t.w) && campaignTool(await settingsOf(deps), t.w, t.piece).tool === 'space') return json(409, { error: 'space' }); // its own tool or the settings' default (spaceWanted's rule)
  const size = req.size ?? sizeOf(t.size ?? '') ?? sizeOf(DEFAULT_SIZE)!;
  const inp = await campaignInputs(deps, req.campaignId, t);
  // phase ح (decision 54): a scene's end frame — a video's scene with its start frame, which leads the references (the same product,
  // place and light), its own file name (end-…) so the start frame stays
  if (req.end) {
    const sc: Json = t.target; const start = t.kind === 'فيديو' && typeof sc.img === 'string' && campaignPathOk(req.campaignId, sc.img) ? sc.img : null;
    if (t.kind !== 'فيديو') return json(400, { error: 'bad_request', field: 'end' });
    if (!start) return json(400, { error: 'bad_request', field: 'image' });
    const f = await download(deps.db, MKT_BUCKET, start); if (!f) return json(400, { error: 'bad_request', field: 'image' });
    inp.refs = [f, ...inp.refs].slice(0, MAX_REFS); inp.useCount = Math.min(MAX_REFS, (inp.useCount || 0) + 1);
  }
  // owner batch 2 decision 14: the picked instruction templates' text from the admin's settings (never from the page)
  const tplNotes = templateNotes((await settingsOf(deps)).rules, t.media, t.kind === 'فيديو');
  const prompt = campaignPrompt(t, { ...inp, tplNotes, end: !!req.end, brand: await brandOf(deps) });
  const base = { created_by: who.uid, action: 'image', source: 'campaign', label: t.label + (req.end ? ' · صورة النهاية' : '') };
  const st = stamp(deps);
  const pathOf = (ext: string) => { const g = campaignGenPath(req.campaignId, req.piece, req.slide, st, ext, false); return req.end ? g.replace('/gen-', '/end-') : g; };
  // phase ي2 / ي3: a post / carousel piece that names its tool — made with it (and a carousel's panorama: one wide image on its cover)
  const gone = pickGone(t); if (gone) return goneRes(gone);
  const pick = imagePickOf(t, await settingsOf(deps)); const need0 = frameNeed(pick); if (need0) return need0;
  if (pick) {
    const pano = args.pano === true && t.kind === 'كاروسيل' && req.slide === -1 && pick.type === 'pano' ? 1 + (Array.isArray(t.piece.slides) ? t.piece.slides.length : 1) : null; // the cover and every slide
    const pathPano = pano ? (ext: string) => campaignGenPath(req.campaignId, req.piece, null, 'pano' + st, ext, false) : pathOf;
    return await campaignImage(deps, who, req, t, pick, prompt, inp, size, pathPano, base, pano);
  }
  return await runImages(deps, base, req.model, 1,
    (prov, m, style) => prov.generate({ model: m, prompt: prompt + style, width: size.w, height: size.h, count: 1, references: inp.refs }),
    (img) => upload(deps.db, MKT_BUCKET, pathOf(extOf(img.mime)), img), 'campaign', 'post');
}
// ---------------------------------------------------------------- ref_link (the owner 15 Nov: any link as an example / a photo)

const REF_UA = 'Mozilla/5.0 (compatible; LinkPreview/1.0)';
const UUID_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// the host's addresses must all be public; a runtime without a resolver (null) is let through — the name rules already held
async function hostPublic(deps: Deps, host: string): Promise<boolean> {
  let addrs: string[] | null = null;
  try {
    if (deps.resolve) addrs = await deps.resolve(host);
    else {
      const D = (globalThis as unknown as { Deno?: { resolveDns?: (h: string, t: string) => Promise<string[]> } }).Deno;
      if (D && typeof D.resolveDns === 'function') {
        const a = await D.resolveDns(host, 'A').catch(() => [] as string[]); const b = await D.resolveDns(host, 'AAAA').catch(() => [] as string[]);
        addrs = [...a, ...b];
      }
    }
  } catch { addrs = null; }
  return !addrs || addrs.every((ip) => !privateIp(ip));
}
// up to max bytes of the body; over it: null (an image) or the head (a page — its <head> is what counts)
async function readCapped(res: Response, max: number, keepHead: boolean): Promise<Uint8Array | null> {
  const declared = Number(res.headers.get('content-length'));
  if (!keepHead && Number.isFinite(declared) && declared > max) { try { await res.body?.cancel(); } catch { /* gone */ } return null; }
  const reader = res.body?.getReader(); if (!reader) return new Uint8Array();
  const parts: Uint8Array[] = []; let size = 0;
  for (;;) {
    const { done, value } = await reader.read(); if (done) break;
    size += value.length; parts.push(value);
    if (size > max) { try { await reader.cancel(); } catch { /* enough */ } if (!keepHead) return null; break; }
  }
  const out = new Uint8Array(Math.min(size, max)); let at = 0;
  for (const p of parts) { const take = Math.min(p.length, out.length - at); if (take <= 0) break; out.set(p.subarray(0, take), at); at += take; }
  return out;
}
// a GET under the rules: each hop's host public, redirects followed by hand (REF_HOPS at most), each new link checked again
async function refGet(deps: Deps, start: URL, accept: string): Promise<{ res: Response; url: URL } | { error: string }> {
  let u = start;
  for (let hop = 0; hop <= REF_HOPS; hop += 1) {
    if (!(await hostPublic(deps, u.hostname))) return { error: 'blocked' };
    let r: Response;
    try { r = await (deps.fetch ?? fetch)(u.href, { redirect: 'manual', headers: { accept, 'user-agent': REF_UA }, signal: AbortSignal.timeout(FETCH_MS) }); }
    catch { return { error: 'unreachable' }; }
    if (r.status >= 300 && r.status < 400) {
      const loc = r.headers.get('location'); try { await r.body?.cancel(); } catch { /* the headers are enough */ }
      let next: URL | null = null; try { next = loc ? refUrl(new URL(loc, u).href) : null; } catch { next = null; }
      if (!next) return { error: 'blocked' };
      u = next; continue;
    }
    if (!r.ok) { try { await r.body?.cancel(); } catch { /* nothing to read */ } return { error: 'unreachable' }; }
    return { res: r, url: u };
  }
  return { error: 'unreachable' };
}
const isHtml = (ct: string) => ct === 'text/html' || ct === 'application/xhtml+xml';
// the image behind a link: the link itself when it is an image, else the picture its page names (one level — a page's image is an image)
async function refImage(deps: Deps, start: URL): Promise<{ bytes: Uint8Array; mime: string } | { error: string }> {
  const got = await refGet(deps, start, 'image/png,image/jpeg,image/webp,text/html;q=0.9,*/*;q=0.5'); if ('error' in got) return got;
  const ct = (got.res.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
  let img = got;
  if (isHtml(ct)) {
    const head = await readCapped(got.res, REF_PAGE_MAX, true);
    const src = head ? refUrl(pageImage(new TextDecoder().decode(head), got.url.href) ?? '') : null;
    if (!src) return { error: 'not_image' };
    const g2 = await refGet(deps, src, 'image/png,image/jpeg,image/webp'); if ('error' in g2) return g2;
    img = g2;
  } else if (!ct.startsWith('image/') && ct !== 'application/octet-stream' && ct !== '') { try { await got.res.body?.cancel(); } catch { /* not ours */ } return { error: 'not_image' }; }
  const bytes = await readCapped(img.res, MAX_REF_BYTES, false);
  if (!bytes) return { error: 'too_big' };
  const mime = imageKind(bytes); if (!mime) return { error: 'not_image' };
  return { bytes, mime };
}
async function refLink(deps: Deps, who: Who, args: Json) {
  if (!who.mkt) return json(401, { error: 'unauthorized' });
  const cid = typeof args.campaign_id === 'string' && UUID_ID.test(args.campaign_id) ? args.campaign_id.toLowerCase() : null;
  if (!cid) return json(400, { error: 'bad_request', field: 'campaign_id' });
  const u = refUrl(args.url); if (!u) return json(400, { error: 'bad_request', field: 'url' });
  if (!(await readCampaign(deps, cid))) return json(404, { error: 'not_found' });
  const got = await refImage(deps, u);
  if ('error' in got) return json(got.error === 'blocked' ? 403 : got.error === 'not_image' ? 422 : got.error === 'too_big' ? 413 : 502, { error: got.error });
  const path = `${cid}/ref-${stamp(deps)}.${extOf(got.mime)}`;
  if (!campaignPathOk(cid, path) || !(await upload(deps.db, MKT_BUCKET, path, got))) return json(500, { error: 'storage' });
  return json(200, { result: 'ok', path, name: refName(u) });
}
// ---------------------------------------------------------------- trend_thumbs (ش39 — the trends' grid)

// The newest trends without a picture (up to TREND_THUMBS a call, two tries each): Instagram's own CDN link mkt-publish kept
// (thumb_src — the server's only), else TikTok's official oEmbed (its thumbnail_url, and the author when the row has none), else the
// picture the post's page names (og:image) — each fetched under ref_link's rules, PNG / JPEG / WebP only, kept in the bucket
// «marketing» as trends/<month>/<id>.<ext> (marketing.view reads it). A row whose picture cannot be had keeps its tile.
const TREND_THUMBS = 12;
const TIKTOK_OEMBED = 'https://www.tiktok.com/oembed?url=';
async function trendPicture(deps: Deps, row: Json): Promise<{ img: { bytes: Uint8Array; mime: string } | null; author: string | null }> {
  let author: string | null = null;
  const tries: URL[] = [];
  const src = typeof row.thumb_src === 'string' ? refUrl(row.thumb_src) : null; if (src) tries.push(src);
  if (row.platform === 'tiktok') {
    const o = refUrl(TIKTOK_OEMBED + encodeURIComponent(String(row.url)));
    const got = o ? await refGet(deps, o, 'application/json') : { error: 'blocked' };
    if (!('error' in got)) {
      const raw = await readCapped(got.res, 200_000, false);
      try {
        const j = raw ? JSON.parse(new TextDecoder().decode(raw)) : null;
        const t = isObj(j) && typeof j.thumbnail_url === 'string' ? refUrl(j.thumbnail_url) : null; if (t) tries.push(t);
        if (isObj(j) && typeof j.author_name === 'string') author = line(j.author_name.replace(/[<>]/g, ''), 80) || null;
      } catch { /* no oEmbed answer */ }
    }
    // TikTok's oEmbed stopped naming a thumbnail (17 Nov): the cover from the video's own page (its data names the item and its cover)
    const id = /\/video\/(\d{6,30})/.exec(String(row.url))?.[1]; const pg = id ? refUrl(String(row.url)) : null;
    const page = pg ? await refGet(deps, pg, 'text/html') : { error: 'blocked' };
    if (!('error' in page)) {
      const raw = await readCapped(page.res, REF_PAGE_MAX, true);
      const cover = raw ? refUrl(tiktokCover(new TextDecoder().decode(raw), id) ?? '') : null; if (cover) tries.push(cover);
    }
    for (const u of tries) { const got = await refImage(deps, u); if (!('error' in got)) return { img: got, author }; }
    return { img: null, author };
  }
  const page = refUrl(String(row.url)); if (page) tries.push(page);
  for (const u of tries) { const got = await refImage(deps, u); if (!('error' in got)) return { img: got, author }; }
  return { img: null, author };
}
async function trendThumbs(deps: Deps, who: Who) {
  if (!who.mkt) return json(401, { error: 'unauthorized' });
  const { data: rows, error } = await deps.db.from('mkt_trends').select('id, url, platform, thumb_src, thumb_tries, author, found_at')
    .is('thumb', null).lte('thumb_tries', 1).order('found_at', { ascending: false }).limit(TREND_THUMBS);
  if (error) return json(503, { error: 'not_ready' }); // 0118 not applied
  let done = 0;
  await Promise.all((Array.isArray(rows) ? rows : []).map(async (r: Json) => {
    const { img, author } = await trendPicture(deps, r);
    const patch: Json = { thumb_tries: (Number(r.thumb_tries) || 0) + 1 };
    if (author && !r.author) patch.author = author;
    if (img) {
      const path = `trends/${String(r.found_at || deps.now()).slice(0, 7)}/${r.id}.${extOf(img.mime)}`;
      const { error: upErr } = await deps.db.storage.from(MKT_BUCKET).upload(path, img.bytes, { contentType: img.mime, upsert: true }); // the row's own path
      if (!upErr) { patch.thumb = path; patch.thumb_src = null; done += 1; }
    }
    await deps.db.from('mkt_trends').update(patch).eq('id', r.id);
  }));
  return json(200, { result: 'ok', done, tried: Array.isArray(rows) ? rows.length : 0 });
}
async function campaignEdit(deps: Deps, who: Who, args: Json) {
  if (!who.mkt) return json(401, { error: 'unauthorized' });
  const parsed = parseCampaignEdit(args);
  if ('error' in parsed) return json(400, parsed);
  const req = parsed.req; const got = await campaignTargetOf(deps, req); if ('error' in got) return got.error;
  const t = got.t as Json;
  const path = campaignPathOk(req.campaignId, t.target.img) ? t.target.img as string : null;
  if (!path) return json(400, { error: 'bad_request', field: 'image' });
  const image = await download(deps.db, MKT_BUCKET, path);
  if (!image) return json(404, { error: 'not_found' });
  const prompt = pinsPrompt(req.note, req.pins);
  const base = { created_by: who.uid, action: 'image', source: 'campaign', label: line(t.label + ' · تعديل', 200) };
  const st = stamp(deps);
  // Safwat 7 Dec («حل المشاكل اللي انت قولت عليها»): a piece on a campaign tool is edited with that tool — the image itself its one
  // reference (a model of the tool that takes references), priced and capped like its «ولّد»; the Space (made there) and an old
  // campaign keep the image API's edit as before
  const gone = pickGone(t); if (gone) return goneRes(gone);
  const pick = imagePickOf(t, await settingsOf(deps)); const need1 = frameNeed(pick); if (need1) return need1; const editPick = pick && pick.tool !== 'space' ? editPickOf(pick) : null;
  if (editPick) {
    const size = req.size ?? sizeOf(frameSizeOf(t)) ?? sizeOf(DEFAULT_SIZE)!;
    return await campaignImage(deps, who, req, t, editPick, prompt, { refs: [] }, size, (ext: string) => campaignGenPath(req.campaignId, req.piece, req.slide, st, ext, true), base, null, image);
  }
  return await runImages(deps, base, req.model, 1,
    (prov, m) => prov.edit({ model: m, op: 'instruction', prompt, image, imageUrl: null, options: {} }),
    (img) => upload(deps.db, MKT_BUCKET, campaignGenPath(req.campaignId, req.piece, req.slide, st, extOf(img.mime), true), img), 'campaign', 'post');
}

// ---------------------------------------------------------------- agent_image (0084 — the designer assistant's picture, decision 6)

// 2026-12-23-ai-models-live.md decision 5: the designer's picture on the platform and model the member picked (tool + model — the catalog's
// path: its price and its cap), else the old path; one the platform had not finished = pending, and «هات الصورة» (image_fetch) brings it
async function agentImage(deps: Deps, who: Who, args: Json) {
  if (!who.mkt || !(await who.agent('designer'))) return json(401, { error: 'unauthorized' }); // 0185: the designer works with this member
  const cp = catalogPickOf(args); if (cp && 'error' in cp) return cp.error;
  const parsed = parseAgentImage(cp ? { ...args, model: null } : args);
  if ('error' in parsed) return json(400, parsed);
  const req = parsed.req;
  if (!(await designerChat(deps, who, req.chatId))) return json(404, { error: 'not_found' });
  const base = { created_by: who.uid, action: 'image', source: 'agent', label: line(req.prompt, 200) };
  const st = stamp(deps);
  let res: Response;
  if (cp) { const cfg = await settingsOf(deps); res = await toolImage(deps, cfg, cp.pick, req.prompt + styleOf(cfg.rules, 'post'), req.size.w + 'x' + req.size.h, req.size, [], base, (ext) => agentImagePath(who.uid, req.chatId, st, ext), null, MKT_BUCKET); }
  else res = await runImages(deps, base, req.model, 1,
    (prov, m, style) => prov.generate({ model: m, prompt: req.prompt + style, width: req.size.w, height: req.size.h, count: 1, references: [] }),
    (img) => upload(deps.db, MKT_BUCKET, agentImagePath(who.uid, req.chatId, st, extOf(img.mime)), img), 'campaign', 'post');
  if (res.status !== 200) return res;
  const body = await res.json();
  if (body.result === 'pending') return json(200, { result: 'pending', run_id: body.run_id, provider: body.provider ?? null });
  if (body.result !== 'ok') return json(200, body);
  return await agentTurn(deps, req.chatId, body);
}
// a designer chat of this member, not deleted
async function designerChat(deps: Deps, who: Who, chatId: string): Promise<boolean> {
  const { data: chat } = await deps.db.from('mkt_agent_chats').select('id, member_id, agent, deleted_at').eq('id', chatId).maybeSingle();
  return isObj(chat) && chat.member_id === who.uid && chat.agent === 'designer' && !chat.deleted_at;
}
// the designer's picture made: its turn in his chat (the image, its run) — on the call, or on «هات الصورة» for a late one
async function agentTurn(deps: Deps, chatId: string, body: Json): Promise<Response> {
  const path = typeof body.path === 'string' ? body.path : Array.isArray(body.paths) ? body.paths[0] : null;
  const now = deps.now();
  const { data: turn, error } = await deps.db.from('mkt_agent_messages').insert({ chat_id: chatId, role: 'assistant', text: '', images: [path], run_id: body.run_id, created_at: now })
    .select('id, role, text, images, created_at').single();
  if (error || !isObj(turn)) return json(500, { error: 'failed' });
  await deps.db.from('mkt_agent_chats').update({ updated_at: now }).eq('id', chatId);
  return json(200, { ...body, turn });
}

// ---------------------------------------------------------------- webp (the browser's re-encoding of a result)

const isWebp = (b: Uint8Array) => b.length > 12 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50;
async function webp(deps: Deps, who: Who, args: Json) {
  const bucket = args.bucket === STUDIO_BUCKET ? STUDIO_BUCKET : args.bucket === TOOL_BUCKET ? TOOL_BUCKET : null;
  if (!bucket) return json(400, { error: 'bad_request', field: 'bucket' });
  const path = typeof args.path === 'string' && /^[A-Za-z0-9_-]{1,64}\/[A-Za-z0-9._-]{1,120}\.(webp|png|jpe?g)$/i.test(args.path) ? args.path : null;
  if (!path) return json(400, { error: 'bad_request', field: 'path' });
  const data = isObj(args.image) && typeof args.image.data === 'string' && args.image.data.length && args.image.data.length <= MAX_WEBP_B64 && /^[A-Za-z0-9+/]+=*$/.test(args.image.data) ? args.image.data : null;
  if (!data) return json(400, { error: 'bad_request', field: 'image' });
  let bytes: Uint8Array;
  try { bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0)); } catch { return json(400, { error: 'bad_request', field: 'image' }); }
  if (!isWebp(bytes)) return json(400, { error: 'bad_request', field: 'image' });
  // whose: a studio path → products.add and an open batch of that id; a tool path → the member's own folder (the admin any)
  if (bucket === STUDIO_BUCKET) {
    if (!who.add) return json(401, { error: 'unauthorized' });
    const batchId = path.split('/')[0];
    if (!studioPathOk(batchId, path)) return json(400, { error: 'bad_request', field: 'path' });
    const { data: batch } = await deps.db.from('studio_batches').select('id, archived_at').eq('id', batchId).maybeSingle();
    if (!batch || batch.archived_at) return json(404, { error: 'not_found' });
  } else {
    if (!who.add && !who.edit) return json(401, { error: 'unauthorized' });
    if (!who.admin && !path.startsWith(who.uid + '/')) return json(401, { error: 'unauthorized' });
  }
  const { data: original, error: dlErr } = await deps.db.storage.from(bucket).download(path);
  if (dlErr || !original) return json(404, { error: 'not_found' });
  const target = path.replace(/\.[a-z]+$/i, '.webp');
  const { error: upErr } = await deps.db.storage.from(bucket).upload(target, bytes, { contentType: 'image/webp', upsert: true });
  if (upErr) return json(502, { error: 'failed' });
  if (target !== path) await deps.db.storage.from(bucket).remove([path]);
  // decision 14: a studio result renamed → the batch's state points at the new name (slots / main / refs / color images)
  if (bucket === STUDIO_BUCKET && target !== path) {
    const batchId = path.split('/')[0];
    const { data: b } = await deps.db.from('studio_batches').select('id, state').eq('id', batchId).maybeSingle();
    const r = renameInState(isObj(b) ? b.state : null, path, target);
    if (r.changed) await deps.db.from('studio_batches').update({ state: r.state }).eq('id', batchId);
  }
  // the run row (the member's own, or any for the admin) keeps the new name in its paths
  const runId = Number(args.run_id);
  if (Number.isInteger(runId) && runId > 0) {
    const { data: row } = await deps.db.from('ai_runs').select('id, created_by, output').eq('id', runId).maybeSingle();
    if (isObj(row) && (who.admin || row.created_by === who.uid) && isObj(row.output) && Array.isArray(row.output.paths) && row.output.paths.includes(path)) {
      await deps.db.from('ai_runs').update({ output: { ...row.output, paths: row.output.paths.map((p: unknown) => (p === path ? target : p)) } }).eq('id', runId);
    }
  }
  return json(200, { result: 'ok', bucket, path: target });
}

// ---------------------------------------------------------------- import (decision 8: a queued set from the Magnific site)

const IMPORT_HOSTS_DEFAULT = ['pikaso.cdnpk.net']; // where the Magnific site's library links live (the MCP's creations_get urls)
const MAX_IMPORT = 50;
function importHosts(env: Deps['env']) {
  const hosts = new Set<string>(IMPORT_HOSTS_DEFAULT);
  for (const h of (env.IMPORT_HOSTS ?? '').split(',')) { const x = h.trim().toLowerCase(); if (/^[a-z0-9.-]+$/.test(x)) hosts.add(x); }
  return hosts;
}
// one link of the set: https on an allowed host, no credentials, no redirects, a size and a time limit, an image type → bytes + mime
async function importOne(deps: Deps, raw: unknown): Promise<{ bytes: Uint8Array; mime: string } | null> {
  let url: URL | null = null;
  try { url = typeof raw === 'string' ? new URL(raw) : null; } catch { url = null; }
  if (!url || url.protocol !== 'https:' || url.username || url.password || !importHosts(deps.env).has(url.hostname.toLowerCase())) return null;
  try {
    const r = await (deps.fetch ?? fetch)(url.href, { redirect: 'error', signal: AbortSignal.timeout(FETCH_MS) });
    if (!r.ok) return null;
    const declared = Number(r.headers.get('content-length'));
    if (Number.isFinite(declared) && declared > MAX_REF_BYTES) return null;
    const bytes = new Uint8Array(await r.arrayBuffer());
    if (!bytes.length || bytes.length > MAX_REF_BYTES) return null;
    const ct = (r.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
    const mime = ct === 'image/png' || ct === 'image/webp' || ct === 'image/jpeg' ? ct : /\.png(\?|$)/i.test(url.pathname) ? 'image/png' : /\.webp(\?|$)/i.test(url.pathname) ? 'image/webp' : 'image/jpeg';
    return { bytes, mime };
  } catch { return null; }
}
// decision 9: the queued items (what the bridge read from the creations' names) as studio items — the shape the studio page
// keeps in studio_batches.state.items (applySheet / syncVariations in products-studio.js): colors by code from sku_colors
// (unknown names wait in unknownColors for «+ لون جديد»), Variable → colors × sizes, the images by their place in urls
type ColorRow = { code: string; name_en: string; name_ar: string | null };
function studioItems(items: unknown[], paths: (string | null)[], type: string, colorRows: ColorRow[], old: Json[]) {
  const byName = (n: string) => { const k = n.trim().toLowerCase(); return colorRows.find((c) => c.name_en.toLowerCase() === k || String(c.name_ar ?? '').trim() === n.trim()) ?? null; };
  const text = (v: unknown, max: number) => (typeof v === 'string' ? line(v, max) : '');
  const list = (v: unknown, max: number) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && !!x.trim()).map((x) => line(x, max)).slice(0, 30) : []);
  return items.slice(0, 100).map((raw, i) => {
    const it: Json = isObj(raw) ? raw : {};
    const prev: Json = isObj(old[i]) ? old[i] : {};
    const names = list(it.colors, 60); const found = names.map((n) => byName(n));
    let colors = found.filter((c): c is ColorRow => !!c).map((c) => c.code); const unknownColors = names.filter((_, k) => !found[k]);
    let sizes = list(it.sizes, 30);
    if (type !== 'Variable') { colors = colors.slice(0, 1); sizes = sizes.slice(0, 1); }
    const price = Number(it.vendorPrice); const vendorPrice = Number.isFinite(price) && price > 0 ? price : null;
    const stockN = Number(it.stock); const stock = Number.isInteger(stockN) && stockN >= 0 ? stockN : null;
    const idx = Array.isArray(it.images) ? it.images.filter((n): n is number => Number.isInteger(n) && n >= 0 && n < paths.length) : [];
    const mainPath = idx.length ? paths[idx[0]] : null; const refPaths = idx.slice(1).map((n) => paths[n]).filter((p): p is string => !!p); // by their place: a failed main stays empty for the retry
    const variations: Json[] = [];
    if (type === 'Variable') { for (const c of colors.length ? colors : [null]) for (const s of sizes.length ? sizes : [null]) { if (c === null && s === null) continue; variations.push({ color: c, size: s, vendorPrice, stock: null, onDemand: false }); } }
    return {
      key: typeof prev.key === 'string' ? prev.key : 'imp' + i + '-' + Math.random().toString(36).slice(2, 8), row: null, nameEn: text(it.nameEn, 200), nameAr: text(it.nameAr, 200), vendorPrice, colors, unknownColors, sizes,
      material: text(it.material, 80), style: text(it.style, 80), weight: text(it.weight, 20), stock, onDemand: false, shortDesc: text(it.shortDesc, 500), shortDescAr: text(it.shortDescAr, 500),
      categories: Array.isArray(prev.categories) ? prev.categories : [], main: typeof prev.main === 'string' ? prev.main : mainPath, refs: Array.isArray(prev.refs) && prev.refs.length ? prev.refs : refPaths,
      slots: Array.isArray(prev.slots) ? prev.slots : [], colorImages: isObj(prev.colorImages) ? prev.colorImages : {}, variations: Array.isArray(prev.variations) && prev.variations.length ? prev.variations : variations, sheetVariations: null,
    };
  });
}
async function importSet(deps: Deps, who: Who, args: Json) {
  if (!who.add && !who.edit) return json(401, { error: 'unauthorized' });
  const id = Number(args.id);
  if (!Number.isInteger(id) || id <= 0) return json(400, { error: 'bad_request', field: 'id' });
  const { data: row } = await deps.db.from('image_imports').select('id, created_by, source, folder, label, product_id, urls, status, paths, target, items, brand_id, vendor_id, batch_type, batch_id').eq('id', id).maybeSingle();
  if (!isObj(row)) return json(404, { error: 'not_found' });
  if (!who.admin && row.created_by !== who.uid) return json(401, { error: 'unauthorized' });
  if (row.status === 'ok') return json(409, { error: 'done' });
  if (row.target === 'studio') return await importStudio(deps, who, row);
  if (row.target === 'batch') return await importBatch(deps, who, row);
  const urls: unknown[] = Array.isArray(row.urls) ? row.urls.slice(0, MAX_IMPORT) : [];
  const paths: (string | null)[] = Array.isArray(row.paths) ? row.paths.map((p: unknown) => (typeof p === 'string' ? p : null)) : [];
  const st = stamp(deps);
  let stored = 0;
  // the links without a stored path yet (a partial set is finished, not redone), each under the importing member
  for (let i = 0; i < urls.length; i++) {
    if (paths[i]) { stored++; continue; }
    const img = await importOne(deps, urls[i]);
    const up = img ? await upload(deps.db, TOOL_BUCKET, toolPath(who.uid, 'imp-' + st, i + 1, extOf(img.mime)), img) : null;
    paths[i] = up ? up.path : null;
    if (up) stored++;
  }
  const status = stored === urls.length ? 'ok' : stored ? 'partial' : 'error';
  const label = line(typeof row.label === 'string' ? row.label : '', 200) || (typeof row.folder === 'string' ? line(row.folder, 200) : '') || 'وارد';
  const done = paths.filter((p): p is string => !!p);
  const { data: run } = await deps.db.from('ai_runs').insert({ created_by: who.uid, action: 'image', source: 'import', label, product_id: row.product_id ?? null, model: null, status: stored ? 'ok' : 'error', error: stored ? null : 'import_failed', credits: 0, cost_usd: 0, output: { paths: done, bucket: TOOL_BUCKET, import_id: id, failed: urls.length - stored } }).select('id').single();
  const runId = isObj(run) && Number.isInteger(Number(run.id)) ? Number(run.id) : null;
  await deps.db.from('image_imports').update({ status, paths, error: stored ? null : 'import_failed', run_id: runId, done_at: status === 'ok' ? deps.now() : null }).eq('id', id);
  if (!stored) return json(502, { error: 'ai_error' });
  return json(200, { result: 'ok', target: 'tool', bucket: TOOL_BUCKET, path: done[0], paths: done, credits: 0, model: '', run_id: runId, imported: stored, failed: urls.length - stored, status });
}
// decision 9: the set becomes a studio batch (products.add): the brand / maker / type as queued, the images as the items' photos
// in bucket studio under the batch, step 2 («الاستلام») for the owner to review; a retry finishes the missing photos on the same batch
async function importStudio(deps: Deps, who: Who, row: Json) {
  if (!who.add) return json(401, { error: 'unauthorized' });
  const urls: unknown[] = Array.isArray(row.urls) ? row.urls.slice(0, MAX_IMPORT) : [];
  const paths: (string | null)[] = Array.isArray(row.paths) ? row.paths.map((p: unknown) => (typeof p === 'string' ? p : null)) : [];
  const type = row.batch_type === 'Variable' ? 'Variable' : 'Simple';
  const brand = typeof row.brand_id === 'string' ? (await deps.db.from('brands').select('id, name').eq('id', row.brand_id).maybeSingle()).data : null;
  const vendor = typeof row.vendor_id === 'string' ? (await deps.db.from('vendors').select('id, name').eq('id', row.vendor_id).maybeSingle()).data : null;
  const brandName = isObj(brand) && typeof brand.name === 'string' ? brand.name : '';
  const vendorName = isObj(vendor) && typeof vendor.name === 'string' ? vendor.name : '';
  // the batch: the one of an earlier (partial) run, else a new one of the importing member
  let batchId = typeof row.batch_id === 'string' ? row.batch_id : null; let oldItems: Json[] = [];
  if (batchId) {
    const { data: b } = await deps.db.from('studio_batches').select('id, state, archived_at').eq('id', batchId).maybeSingle();
    if (isObj(b) && !b.archived_at) oldItems = isObj(b.state) && Array.isArray(b.state.items) ? b.state.items : []; else batchId = null;
  }
  if (!batchId) {
    const title = line((typeof row.label === 'string' && row.label.trim()) || (typeof row.folder === 'string' && row.folder.trim()) || brandName || 'Magnific', 80) + ' — ' + type + ' · ' + deps.now().slice(0, 10);
    const fresh = crypto.randomUUID();
    const { error: mkErr } = await deps.db.from('studio_batches').insert({ id: fresh, title, brand_id: isObj(brand) ? brand.id : null, vendor_id: isObj(vendor) ? vendor.id : null, type, state: {}, step: 2, status: 'draft', created_by: who.uid });
    if (mkErr) return json(502, { error: 'failed' });
    batchId = fresh;
  }
  const st = stamp(deps);
  let stored = 0;
  const items: unknown[] = Array.isArray(row.items) ? row.items : [];
  const firstOf = new Set(items.map((it) => (isObj(it) && Array.isArray(it.images) ? it.images[0] : null)));
  for (let i = 0; i < urls.length; i++) {
    if (paths[i]) { stored++; continue; }
    const img = await importOne(deps, urls[i]);
    const up = img ? await upload(deps.db, STUDIO_BUCKET, `${batchId}/row${i + 1}-${firstOf.has(i) ? 'main' : 'ref'}-${st}.${extOf(img.mime)}`, img) : null;
    paths[i] = up ? up.path : null;
    if (up) stored++;
  }
  const { data: colorRows } = await deps.db.from('sku_colors').select('code, name_en, name_ar');
  const state = { v: 1, type, vary: ['color'], brandId: isObj(brand) ? brand.id : null, brandName, vendorId: isObj(vendor) ? vendor.id : null, vendorName, rate: null, fee: null, sheet: null, imgCount: 4,
    items: studioItems(items, paths, type, Array.isArray(colorRows) ? colorRows : [], oldItems), imported: { import_id: row.id, source: row.source ?? 'magnific' } };
  await deps.db.from('studio_batches').update({ state, type, brand_id: state.brandId, vendor_id: state.vendorId }).eq('id', batchId);
  const status = stored === urls.length ? 'ok' : stored ? 'partial' : 'error';
  const label = line(typeof row.label === 'string' ? row.label : '', 200) || (typeof row.folder === 'string' ? line(row.folder, 200) : '') || 'وارد';
  const done = paths.filter((p): p is string => !!p);
  const { data: run } = await deps.db.from('ai_runs').insert({ created_by: who.uid, action: 'image', source: 'import', label, batch_id: batchId, model: null, status: stored ? 'ok' : 'error', error: stored ? null : 'import_failed', credits: 0, cost_usd: 0, output: { paths: done, bucket: STUDIO_BUCKET, import_id: row.id, failed: urls.length - stored, items: items.length } }).select('id').single();
  const runId = isObj(run) && Number.isInteger(Number(run.id)) ? Number(run.id) : null;
  await deps.db.from('image_imports').update({ status, paths, batch_id: batchId, error: stored ? null : 'import_failed', run_id: runId, done_at: status === 'ok' ? deps.now() : null }).eq('id', row.id);
  if (!stored) return json(502, { error: 'ai_error' });
  return json(200, { result: 'ok', target: 'studio', bucket: STUDIO_BUCKET, batch_id: batchId, path: done[0], paths: done, credits: 0, model: '', run_id: runId, imported: stored, failed: urls.length - stored, status, items: items.length });
}

// decision 10 (c): the site's results back into the batch they were made for — each queued item names the product (index) and
// its images (places in urls); the images land in the product's empty slots in order (past imgCount they stay saved for a bigger
// count), never over a slot already filled; the batch must be open and the member's own (the admin any)
async function importBatch(deps: Deps, who: Who, row: Json) {
  if (!who.add) return json(401, { error: 'unauthorized' });
  const batchId = typeof row.batch_id === 'string' ? row.batch_id : null;
  if (!batchId) return json(400, { error: 'bad_request', field: 'batch_id' });
  const { data: batch } = await deps.db.from('studio_batches').select('id, state, archived_at, created_by').eq('id', batchId).maybeSingle();
  if (!isObj(batch) || batch.archived_at) return json(404, { error: 'not_found' });
  if (!who.admin && batch.created_by && batch.created_by !== who.uid) return json(401, { error: 'unauthorized' });
  const state: Json = isObj(batch.state) ? batch.state : {};
  const items: Json[] = Array.isArray(state.items) ? state.items : [];
  const urls: unknown[] = Array.isArray(row.urls) ? row.urls.slice(0, MAX_IMPORT) : [];
  const paths: (string | null)[] = Array.isArray(row.paths) ? row.paths.map((p: unknown) => (typeof p === 'string' ? p : null)) : [];
  const queued: Json[] = Array.isArray(row.items) ? row.items.filter(isObj) : [];
  const st = stamp(deps);
  let stored = 0; let placed = 0;
  for (const q of queued) {
    const index = Number(q.index); const it = Number.isInteger(index) ? items[index] : null;
    if (!isObj(it)) continue;
    const idx = Array.isArray(q.images) ? q.images.filter((n): n is number => Number.isInteger(n) && n >= 0 && n < urls.length) : [];
    // decision 12: a flow's results name their slot (shot 1 → slot 0 …); an image without one takes the first empty slot
    const wanted: (number | null)[] = Array.isArray(q.slots) ? q.slots.map((s: unknown) => (Number.isInteger(s) && (s as number) >= 0 && (s as number) < 6 ? s as number : null)) : [];
    if (!Array.isArray(it.slots)) it.slots = [];
    for (let j = 0; j < idx.length; j++) {
      const n = idx[j];
      if (!paths[n]) {
        const img = await importOne(deps, urls[n]);
        const up = img ? await upload(deps.db, STUDIO_BUCKET, `${batchId}/gen-${index}-imp-${st}-${n + 1}.${extOf(img.mime)}`, img) : null;
        paths[n] = up ? up.path : null;
        if (!up) continue;
        stored++;
      } else stored++;
      if (it.slots.includes(paths[n])) continue; // placed on an earlier (partial) run
      const want = wanted[j];
      let k = want !== null && want !== undefined && !it.slots[want] ? want : 0;
      if (k === 0 && !(want !== null && want !== undefined && !it.slots[want])) { while (k < it.slots.length && it.slots[k]) k++; }
      it.slots[k] = paths[n]; placed++;
    }
  }
  await deps.db.from('studio_batches').update({ state: { ...state, items } }).eq('id', batchId);
  const status = stored === urls.length ? 'ok' : stored ? 'partial' : 'error';
  const label = line(typeof row.label === 'string' ? row.label : '', 200) || 'وارد';
  const done = paths.filter((p): p is string => !!p);
  const { data: run } = await deps.db.from('ai_runs').insert({ created_by: who.uid, action: 'image', source: 'import', label, batch_id: batchId, model: null, status: stored ? 'ok' : 'error', error: stored ? null : 'import_failed', credits: 0, cost_usd: 0, output: { paths: done, bucket: STUDIO_BUCKET, import_id: row.id, failed: urls.length - stored, placed } }).select('id').single();
  const runId = isObj(run) && Number.isInteger(Number(run.id)) ? Number(run.id) : null;
  await deps.db.from('image_imports').update({ status, paths, error: stored ? null : 'import_failed', run_id: runId, done_at: status === 'ok' ? deps.now() : null }).eq('id', row.id);
  if (!stored) return json(502, { error: 'ai_error' });
  return json(200, { result: 'ok', target: 'batch', bucket: STUDIO_BUCKET, batch_id: batchId, path: done[0], paths: done, credits: 0, model: '', run_id: runId, imported: stored, failed: urls.length - stored, status, placed });
}

// ---------------------------------------------------------------- share (decision 10 b: the batch's product photos to the Magnific site)

async function share(deps: Deps, who: Who, args: Json) {
  if (!who.add) return json(401, { error: 'unauthorized' });
  const batchId = typeof args.batch_id === 'string' && /^[0-9a-f-]{36}$/i.test(args.batch_id) ? args.batch_id : null;
  if (!batchId) return json(400, { error: 'bad_request', field: 'batch_id' });
  const { data: batch } = await deps.db.from('studio_batches').select('id, state, archived_at, created_by').eq('id', batchId).maybeSingle();
  if (!isObj(batch) || batch.archived_at) return json(404, { error: 'not_found' });
  if (!who.admin && batch.created_by && batch.created_by !== who.uid) return json(401, { error: 'unauthorized' });
  const items: Json[] = isObj(batch.state) && Array.isArray(batch.state.items) ? batch.state.items : [];
  const only = Array.isArray(args.indexes) ? new Set(args.indexes.filter((n: unknown) => Number.isInteger(n))) : null;
  const { data: had } = await deps.db.from('image_shares').select('path, status').eq('batch_id', batchId);
  const shared = new Set((Array.isArray(had) ? had : []).filter((r: Json) => r.status !== 'error').map((r: Json) => r.path));
  let made = 0, skipped = 0;
  for (let i = 0; i < items.length; i++) {
    const it = items[i]; if (!isObj(it) || (only && !only.has(i))) continue;
    const path = typeof it.main === 'string' && studioPathOk(batchId, it.main) ? it.main : null;
    if (!path || shared.has(path)) { skipped++; continue; }
    const { data: sg } = await deps.db.storage.from(STUDIO_BUCKET).createSignedUrl(path, SHARE_SECONDS);
    const url = typeof sg?.signedUrl === 'string' && /^https:\/\//.test(sg.signedUrl) ? sg.signedUrl : null;
    if (!url) { skipped++; continue; }
    // the file name the bridge gives the site: the product's name as a strict file name (letters, digits, space . _ -; no path parts)
    const stem = String(it.nameEn || it.nameAr || '').replace(/[^\p{L}\p{N} ._-]/gu, ' ').replace(/\.{2,}/g, '.').replace(/\s+/g, ' ').trim().slice(0, 100).replace(/[. ]+$/, '');
    const name = (stem || 'product-' + (i + 1)) + '.' + (/^(jpe?g|png|webp)$/i.test(path.split('.').pop() ?? '') ? path.split('.').pop() : 'jpg');
    const { error } = await deps.db.from('image_shares').insert({ created_by: who.uid, batch_id: batchId, item_index: i, item_key: typeof it.key === 'string' ? it.key.slice(0, 60) : null, name, path, url, expires_at: new Date(Date.parse(deps.now()) + SHARE_SECONDS * 1000).toISOString(), status: 'pending' });
    if (error) { skipped++; continue; }
    made++;
  }
  return json(200, { result: 'ok', batch_id: batchId, shared: made, skipped });
}

// ---------------------------------------------------------------- the bridge (decision 11: the system as the Magnific site's MCP client)
// The two secrets live in Vault behind magnific_secret_get / magnific_secret_set (0029, service_role only): magnific_mcp_client
// ({ client_id, … } — the OAuth client the system registered at auth.magnific.com) and magnific_mcp_tokens (the linked account's
// access + refresh tokens, their expiry and the account's email). They are read into memory here and go nowhere else.

const PROJECT_REF_DEFAULT = 'f3b8e918-1fac-49a7-9196-8d22ca637a8e'; // the Magnific project «ابتكر» (MAGNIFIC_PROJECT_REF moves it)
const REDIRECT_DEFAULT = 'https://operation-system.ibtekr.club/magnific-callback.html'; // the redirect URI the client registered
const STATE_MINUTES = 10;
const UPLOAD_LINK_SECONDS = 600;
const FAL_IMAGE_SECONDS = 6 * 3600; // video tools phase B: fal fetches a scene's key frame when its request runs — after its queue wait
const SEARCH_PAGE = 50;
const MAX_LINEAGE = 40; // lineage calls a fetch at most (the rest match by family / name)
const projectRef = (env: Deps['env']) => { const v = (env.MAGNIFIC_PROJECT_REF ?? '').trim(); return /^[0-9a-f-]{36}$/i.test(v) ? v : PROJECT_REF_DEFAULT; };
const redirectUri = (env: Deps['env']) => { const v = (env.MAGNIFIC_REDIRECT_URI ?? '').trim(); return /^https:\/\/[^\s]+$/.test(v) ? v : REDIRECT_DEFAULT; };

async function secretGet(deps: Deps, name: string): Promise<Json | null> {
  const { data, error } = await deps.db.rpc('magnific_secret_get', { p_name: name });
  if (error || typeof data !== 'string' || !data) return null;
  try { const j = JSON.parse(data); return isObj(j) ? j : null; } catch { return null; }
}
async function secretSet(deps: Deps, name: string, value: Json | null) {
  const { error } = await deps.db.rpc('magnific_secret_set', { p_name: name, p_value: value === null ? null : JSON.stringify(value) });
  if (error) throw new BridgeError('mcp_error', null, 'vault');
}
const clientOf = async (deps: Deps) => { const c = await secretGet(deps, 'magnific_mcp_client'); return c && typeof c.client_id === 'string' && c.client_id ? { clientId: c.client_id } : null; };
const tokensOf = async (deps: Deps): Promise<Tokens | null> => {
  const t = await secretGet(deps, 'magnific_mcp_tokens');
  return t && typeof t.access_token === 'string' && typeof t.expires_at === 'string' ? { access_token: t.access_token, refresh_token: typeof t.refresh_token === 'string' ? t.refresh_token : null, expires_at: t.expires_at, account: typeof t.account === 'string' ? t.account : null } : null;
};
// the access token of the linked account, refreshed first when it ends within a minute (the refreshed set replaces the secret)
async function accessToken(deps: Deps): Promise<string> {
  const bridge = deps.bridge; if (!bridge) throw new BridgeError('mcp_error', null, 'no bridge');
  if (deps.test) return 'test'; // phase ط3: the test bridge needs no account
  const tokens = await tokensOf(deps);
  if (!tokens) throw new BridgeError('not_linked');
  if (Date.parse(tokens.expires_at) - Date.parse(deps.now()) > 60_000) return tokens.access_token;
  const client = await clientOf(deps); if (!client) throw new BridgeError('not_linked');
  let fresh: Tokens;
  try { fresh = await bridge.refresh(client.clientId, tokens); }
  catch (e) { if (e instanceof BridgeError && e.kind === 'refused') { await secretSet(deps, 'magnific_mcp_tokens', null); throw new BridgeError('not_linked', e.status, e.detail); } throw e; }
  await secretSet(deps, 'magnific_mcp_tokens', fresh);
  return fresh.access_token;
}
const bridgeFail = (e: unknown) => {
  if (e instanceof BridgeError) return json(e.kind === 'not_linked' ? 503 : e.kind === 'busy' ? 429 : e.kind === 'refused' ? 400 : 502, { error: e.kind, status: e.status, detail: e.detail });
  throw e;
};

async function bridgeStatus(deps: Deps, who: Who) {
  if (!who.add && !who.edit && !who.mkt) return json(401, { error: 'unauthorized' }); // the campaign's Magnific bar asks too (comments decision 52)
  const tokens = await tokensOf(deps);
  const out: Json = { result: 'ok', linked: !!tokens, project: projectRef(deps.env) };
  if (who.admin) { out.account = tokens?.account ?? null; out.configured = !!(await clientOf(deps)); out.redirect = redirectUri(deps.env); }
  return json(200, out);
}
// ز2 (decision 47 — the admin's «اختبار الربط» for the Space and Magnific's credits): the linked account's plan and credits as Magnific says
// them (its MCP's account_balance — a read, no spend): the plan's name and tier, whether Unlimited is on, the plan's credits available
async function bridgeBalance(deps: Deps, who: Who) {
  if (!who.admin) return json(401, { error: 'unauthorized' });
  if (!deps.bridge) return json(503, { error: 'not_configured', configured: false });
  try {
    const token = await accessToken(deps);
    const d = await deps.bridge.callTool(token, 'account_balance', {}) as Json;
    const plan: Json = isObj(d) && isObj(d.plan) ? d.plan : {}; const cr: Json = isObj(d) && isObj(d.credits) ? d.credits : {};
    const num = (v: unknown) => (v != null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : null);
    await accountState(deps, num(cr.available)); // decision 12: the admin's read sets the account's «رصيده خلص» too
    const txt = (v: unknown) => (typeof v === 'string' && v.trim() ? v.replace(/[\u0000-\u001f<>]/g, ' ').trim().slice(0, 60) : null);
    return json(200, { result: 'ok', at: deps.now(), plan: { name: txt(plan.productName), tier: txt(plan.tier), paid: plan.isPaidPlan === true, unlimited: plan.isUnlimitedMode === true },
      credits: { available: num(cr.available), total: num(cr.totalPlan), spent: num(cr.spent) } });
  } catch (e) { return bridgeFail(e); }
}
// the sign-in link for the admin: a state + PKCE verifier kept ten minutes (service_role's table), the provider's authorization URL
async function bridgeLink(deps: Deps, who: Who) {
  if (!who.admin) return json(401, { error: 'unauthorized' });
  const bridge = deps.bridge; if (!bridge) return json(503, { error: 'not_configured', configured: false });
  const client = await clientOf(deps); if (!client) return json(503, { error: 'not_configured', configured: false });
  const { verifier, challenge } = await bridge.pkce();
  const state = randomText();
  const { error } = await deps.db.from('magnific_oauth_states').insert({ state, verifier, created_by: who.uid, created_at: deps.now() });
  if (error) return json(500, { error: 'failed' });
  try { return json(200, { result: 'ok', url: await bridge.authUrl(client.clientId, redirectUri(deps.env), state, challenge) }); } catch (e) { return bridgeFail(e); }
}
// the callback page's code + state → the tokens into Vault (the state row is spent either way)
async function bridgeCallback(deps: Deps, who: Who, args: Json) {
  if (!who.admin) return json(401, { error: 'unauthorized' });
  const bridge = deps.bridge; if (!bridge) return json(503, { error: 'not_configured', configured: false });
  const code = typeof args.code === 'string' && /^[A-Za-z0-9._~-]{8,2048}$/.test(args.code) ? args.code : null;
  const state = typeof args.state === 'string' && /^[A-Za-z0-9_-]{32,128}$/.test(args.state) ? args.state : null;
  if (!code) return json(400, { error: 'bad_request', field: 'code' });
  if (!state) return json(400, { error: 'bad_request', field: 'state' });
  const { data: found } = await deps.db.from('magnific_oauth_states').select('state, verifier, created_by, created_at, used_at').eq('state', state).maybeSingle();
  const row = isObj(found) ? { verifier: String(found.verifier ?? ''), createdAt: String(found.created_at ?? ''), used: !!found.used_at } : null;
  if (row && !row.used) await deps.db.from('magnific_oauth_states').update({ used_at: deps.now() }).eq('state', state); // spent, whatever follows
  if (!row || row.used || Date.parse(deps.now()) - Date.parse(row.createdAt) > STATE_MINUTES * 60_000) return json(400, { error: 'bad_request', field: 'state' });
  const client = await clientOf(deps); if (!client) return json(503, { error: 'not_configured', configured: false });
  try {
    const tokens = await bridge.exchangeCode(client.clientId, redirectUri(deps.env), code, row.verifier);
    await secretSet(deps, 'magnific_mcp_tokens', tokens);
    return json(200, { result: 'ok', linked: true, account: tokens.account });
  } catch (e) { return bridgeFail(e); }
}
async function bridgeUnlink(deps: Deps, who: Who) {
  if (!who.admin) return json(401, { error: 'unauthorized' });
  try { await secretSet(deps, 'magnific_mcp_tokens', null); } catch (e) { return bridgeFail(e); }
  return json(200, { result: 'ok', linked: false });
}
// the batch's product photos (main, not sent yet) up to the project now: a short signed link each → creations_upload_image with
// the product's name as the file name → an image_shares row sent (with the creation's identifier) or error
async function bridgeUpload(deps: Deps, who: Who, args: Json) {
  if (!who.add) return json(401, { error: 'unauthorized' });
  const bridge = deps.bridge; if (!bridge) return json(503, { error: 'not_configured', configured: false });
  const batchId = typeof args.batch_id === 'string' && /^[0-9a-f-]{36}$/i.test(args.batch_id) ? args.batch_id : null;
  if (!batchId) return json(400, { error: 'bad_request', field: 'batch_id' });
  const { data: batch } = await deps.db.from('studio_batches').select('id, state, archived_at, created_by').eq('id', batchId).maybeSingle();
  if (!isObj(batch) || batch.archived_at) return json(404, { error: 'not_found' });
  if (!who.admin && batch.created_by && batch.created_by !== who.uid) return json(401, { error: 'unauthorized' });
  let token: string;
  try { token = await accessToken(deps); } catch (e) { return bridgeFail(e); }
  const items: Json[] = isObj(batch.state) && Array.isArray(batch.state.items) ? batch.state.items : [];
  const only = Array.isArray(args.indexes) ? new Set(args.indexes.filter((n: unknown) => Number.isInteger(n))) : null;
  const { data: had } = await deps.db.from('image_shares').select('path, status').eq('batch_id', batchId);
  const sent = new Set((Array.isArray(had) ? had : []).filter((r: Json) => r.status === 'sent').map((r: Json) => r.path));
  let uploaded = 0, failed = 0, skipped = 0; let stop: Response | null = null;
  for (let i = 0; i < items.length && !stop; i++) {
    const it = items[i]; if (!isObj(it) || (only && !only.has(i))) continue;
    const path = typeof it.main === 'string' && studioPathOk(batchId, it.main) ? it.main : null;
    if (!path || sent.has(path)) { skipped++; continue; }
    const { data: sg } = await deps.db.storage.from(STUDIO_BUCKET).createSignedUrl(path, UPLOAD_LINK_SECONDS);
    const url = typeof sg?.signedUrl === 'string' && /^https:\/\//.test(sg.signedUrl) ? sg.signedUrl : null;
    if (!url) { skipped++; continue; }
    const stem = String(it.nameEn || it.nameAr || '').replace(/[^\p{L}\p{N} ._-]/gu, ' ').replace(/\.{2,}/g, '.').replace(/\s+/g, ' ').trim().slice(0, 100).replace(/[. ]+$/, '');
    const name = (stem || 'product-' + (i + 1)) + '.' + (/^(jpe?g|png|webp)$/i.test(path.split('.').pop() ?? '') ? path.split('.').pop() : 'jpg');
    const row: Json = { created_by: who.uid, batch_id: batchId, item_index: i, item_key: typeof it.key === 'string' ? it.key.slice(0, 60) : null, name, path, url, expires_at: new Date(Date.parse(deps.now()) + UPLOAD_LINK_SECONDS * 1000).toISOString() };
    try {
      const id = uploadedId(await bridge.callTool(token, 'creations_upload_image', { url, fileName: name, folderReference: projectRef(deps.env) }));
      if (!id) throw new BridgeError('mcp_error', null, 'no identifier');
      await deps.db.from('image_shares').insert({ ...row, status: 'sent', creation_ref: id, sent_at: deps.now() });
      uploaded++;
    } catch (e) {
      if (!(e instanceof BridgeError)) throw e;
      if (e.kind === 'not_linked' || e.kind === 'busy') { stop = bridgeFail(e); break; } // the account or the server: nothing more this call
      await deps.db.from('image_shares').insert({ ...row, status: 'error', error: (e.kind + (e.detail ? ': ' + e.detail : '')).slice(0, 200) });
      failed++;
    }
  }
  if (stop && !uploaded && !failed) return stop;
  return json(200, { result: 'ok', batch_id: batchId, uploaded, failed, skipped, stopped: stop ? (await stop.json()).error : null });
}
// ---- decision 12: one Space «استوديو ابتكر», a flow a batch; the prompts a category from the owner's template Space

const TEMPLATE_SPACE_DEFAULT = 'a24c0027-cdcc-461c-bc94-74a2a275c599'; // the owner's «product excution template» (MAGNIFIC_TEMPLATE_SPACE moves it)
const STUDIO_SPACE_NAME = 'استوديو ابتكر';
const templateSpace = (env: Deps['env'], row: Json) => { const v = String(row.template_space ?? env.MAGNIFIC_TEMPLATE_SPACE ?? '').trim(); return /^[0-9a-f-]{36}$/i.test(v) ? v : TEMPLATE_SPACE_DEFAULT; };
async function magnificSettings(deps: Deps): Promise<Json> {
  const { data } = await deps.db.from('settings').select('data').eq('section', 'magnific').maybeSingle();
  return isObj(data) && isObj(data.data) ? data.data : {};
}
async function saveMagnificSettings(deps: Deps, patch: Json) {
  const cur = await magnificSettings(deps);
  const { error } = await deps.db.from('settings').upsert({ section: 'magnific', data: { ...cur, ...patch } }, { onConflict: 'section' });
  if (error) throw new BridgeError('mcp_error', null, 'settings');
}
// spaces_create_node / spaces_add_connection take 20 items a call: a plan goes up in calls of 12, a later call naming the nodes of
// an earlier one by their ids → alias → node id of every node (a node the server did not make = mcp_error, nothing is wired)
type PlanNode = { ref: string; [k: string]: unknown };
type PlanLink = { from: string; fromPort: string; to: string; toPort: string };
async function createNodes(deps: Deps, token: string, spaceId: string, pageId: string, nodes: PlanNode[]): Promise<Record<string, string>> {
  const bridge = deps.bridge!; const idOf: Record<string, string> = {};
  for (const chunk of nodeChunks(nodes) as PlanNode[][]) {
    const created = await bridge.callTool(token, 'spaces_create_node', { spaceId, pageId, nodes: resolveChunk(chunk, idOf) }) as Json;
    const results: Json[] = Array.isArray(created?.results) ? created.results : [];
    // each result names its node by `ref` (before 16 Nov) or only by its `index` in the call (Magnific's answer since 16 Nov:
    // index · ok · nodeId · label …) — by position as the last resort
    results.forEach((r, k) => {
      if (!isObj(r) || r.ok === false || typeof r.nodeId !== 'string') return;
      const at = Number.isInteger(r.index) ? Number(r.index) : k;
      const ref = typeof r.ref === 'string' && r.ref ? r.ref : chunk[at]?.ref;
      if (ref) idOf[ref] = r.nodeId;
    });
    const missing = chunk.map((n) => n.ref).filter((ref) => !idOf[ref]);
    if (missing.length) throw new BridgeError('mcp_error', null, 'nodes not created: ' + missing.join(','));
  }
  return idOf;
}
async function connectNodes(deps: Deps, token: string, spaceId: string, pageId: string, links: PlanLink[], idOf: Record<string, string>) {
  const all = links.map((c) => ({ sourceElementId: idOf[c.from], sourcePort: c.fromPort, targetElementId: idOf[c.to], targetPort: c.toPort, dataType: 'image', pageId }));
  for (const chunk of nodeChunks(all)) await deps.bridge!.callTool(token, 'spaces_add_connection', { spaceId, connections: chunk });
}
// the one Space of the system on the linked account (made on the first flow, kept in settings «magnific»)
async function ensureSpace(deps: Deps, token: string, cfg: Json): Promise<{ spaceId: string; spaceUrl: string | null }> {
  const spaceId = typeof cfg.space_id === 'string' && /^[0-9a-f-]{36}$/i.test(cfg.space_id) ? cfg.space_id : null;
  const spaceUrl = typeof cfg.space_url === 'string' && /^https:\/\//.test(cfg.space_url) ? cfg.space_url : null;
  if (spaceId) return { spaceId, spaceUrl };
  const made = await deps.bridge!.callTool(token, 'spaces_create', { name: STUDIO_SPACE_NAME, description: 'فلو لكل دفعة من استوديو المنتجات — بيتعمل من نظام ابتكر', projectReference: projectRef(deps.env) }) as Json;
  const sp = isObj(made?.space) ? made.space : made;
  const id = typeof sp?.id === 'string' && /^[0-9a-f-]{36}$/i.test(sp.id) ? sp.id : null;
  const url = typeof sp?.webUrl === 'string' && /^https:\/\//.test(sp.webUrl) ? sp.webUrl.split('?')[0] : null;
  if (!id) throw new BridgeError('mcp_error', null, 'no space id');
  await saveMagnificSettings(deps, { space_id: id, space_url: url, pages: {} });
  return { spaceId: id, spaceUrl: url };
}
async function makePage(deps: Deps, token: string, spaceId: string, name: string): Promise<string> {
  const made = await deps.bridge!.callTool(token, 'spaces_create_page', { spaceId, name }) as Json;
  const pid = made?.pageId ?? made?.page?.id ?? made?.id;
  const pageId = typeof pid === 'string' && pid ? pid : typeof pid === 'number' ? String(pid) : null;
  if (!pageId) throw new BridgeError('mcp_error', null, 'no page id');
  return pageId;
}
// the admin: the owner's template Space read page by page (spaces_state is one answer a page), its generators' prompts fetched in
// batches of 50 (spaces_get_nodes) → shot_prompts upserted (category + shot) → { categories, rows }
async function bridgePromptsSync(deps: Deps, who: Who, args: Json) {
  if (!who.admin) return json(401, { error: 'unauthorized' });
  const bridge = deps.bridge; if (!bridge) return json(503, { error: 'not_configured', configured: false });
  let token: string;
  try { token = await accessToken(deps); } catch (e) { return bridgeFail(e); }
  const cfg = await magnificSettings(deps);
  const spaceId = typeof args.template_space === 'string' && /^[0-9a-f-]{36}$/i.test(args.template_space) ? args.template_space : templateSpace(deps.env, cfg);
  try {
    const board = await bridge.callTool(token, 'spaces_state', { spaceId });
    const pages = (Array.isArray((board as Json)?.pages) ? (board as Json).pages : []).map((p: Json) => String(p?.id ?? '')).filter(Boolean);
    let nodes = nodesOf(board);
    if (!nodes.length && pages.length) for (const pageId of pages) nodes.push(...nodesOf(await bridge.callTool(token, 'spaces_state', { spaceId, pageId })));
    nodes = nodes.filter((n, i, a) => a.findIndex((x) => x.id === n.id) === i);
    const gens = nodes.filter((n) => n.type === 'image-generator').map((n) => n.id);
    const nodeData: Json = {};
    for (let i = 0; i < gens.length; i += 50) Object.assign(nodeData, nodeDataOf(await bridge.callTool(token, 'spaces_get_nodes', { spaceId, nodeIds: gens.slice(i, i + 50) })));
    const rows = templatePrompts(nodes, nodeData);
    if (!rows.length) return json(200, { result: 'ok', template_space: spaceId, categories: 0, rows: 0 });
    const { error } = await deps.db.from('shot_prompts').upsert(rows.map((r) => ({ category: r.category, shot: r.shot, name: r.name, prompt: r.prompt, negative: r.negative, model: r.model, aspect: r.aspect, resolution: r.resolution, source_node: r.node, updated_by: who.uid, updated_at: deps.now() })), { onConflict: 'category,shot' });
    if (error) return json(500, { error: 'failed' });
    await saveMagnificSettings(deps, { template_space: spaceId, prompts_synced_at: deps.now() });
    return json(200, { result: 'ok', template_space: spaceId, categories: new Set(rows.map((r) => r.category)).size, rows: rows.length });
  } catch (e) { return bridgeFail(e); }
}
// the batch's flow inside the one Space (made on the first call, kept in settings «magnific»; a page a category): the sent photos as
// the input list, three generators with the category's prompts, three output lists; the node ids kept on the batch for the fetch
async function bridgeFlow(deps: Deps, who: Who, args: Json) {
  if (!who.add) return json(401, { error: 'unauthorized' });
  const bridge = deps.bridge; if (!bridge) return json(503, { error: 'not_configured', configured: false });
  const batchId = typeof args.batch_id === 'string' && /^[0-9a-f-]{36}$/i.test(args.batch_id) ? args.batch_id : null;
  if (!batchId) return json(400, { error: 'bad_request', field: 'batch_id' });
  const category = line(typeof args.category === 'string' ? args.category : '', 80);
  if (!category) return json(400, { error: 'bad_request', field: 'category' });
  const { data: batch } = await deps.db.from('studio_batches').select('id, title, state, archived_at, created_by').eq('id', batchId).maybeSingle();
  if (!isObj(batch) || batch.archived_at) return json(404, { error: 'not_found' });
  if (!who.admin && batch.created_by && batch.created_by !== who.uid) return json(401, { error: 'unauthorized' });
  const state: Json = isObj(batch.state) ? batch.state : {};
  const items: Json[] = Array.isArray(state.items) ? state.items : [];
  const { data: shares } = await deps.db.from('image_shares').select('item_index, creation_ref, status, path').eq('batch_id', batchId);
  // one photo a product: the latest sent share of each item (the product's main photo)
  const byIndex = new Map<number, string>();
  for (const s of Array.isArray(shares) ? shares : []) if (s.status === 'sent' && typeof s.creation_ref === 'string' && REF.test(s.creation_ref)) byIndex.set(Number(s.item_index), s.creation_ref);
  const order = items.map((_, i) => i).filter((i) => byIndex.has(i));
  if (!order.length) return json(409, { error: 'nothing_sent' });
  const { data: promptRows } = await deps.db.from('shot_prompts').select('category, shot, name, prompt, negative, model, aspect, resolution').eq('category', category);
  let token: string;
  try { token = await accessToken(deps); } catch (e) { return bridgeFail(e); }
  try {
    const cfg = await magnificSettings(deps);
    const { spaceId, spaceUrl } = await ensureSpace(deps, token, cfg);
    const pages: Json = isObj(cfg.pages) ? { ...cfg.pages } : {};
    let pageId = typeof pages[category] === 'string' ? pages[category] : null;
    if (!pageId) {
      pageId = await makePage(deps, token, spaceId, category);
      pages[category] = pageId;
      await saveMagnificSettings(deps, { pages });
    }
    const title = line(String(batch.title ?? ''), 80) + ' · ' + deps.now().slice(0, 10);
    // decision 15: the size drawing a product (its own numbers) — the item's sizes as the studio keeps them (strings)
    const sizes = order.map((i) => (Array.isArray(items[i]?.sizes) ? items[i].sizes.filter((s: unknown) => typeof s === 'string') : []));
    const plan = flowNodes({ title, category, photos: order.map((i) => byIndex.get(i) as string), prompts: Array.isArray(promptRows) ? promptRows : [], sizes });
    // a batch of many sized products is more than one call's 20 nodes: the plan goes up in chunks (createNodes / connectNodes)
    const idOf = await createNodes(deps, token, spaceId, pageId, plan.nodes as PlanNode[]);
    await connectNodes(deps, token, spaceId, pageId, plan.connections as PlanLink[], idOf);
    // the three shots read the list (shot s, item k → product order[k]); a size generator carries its product (index) — its output goes to slot 3
    const gens: Json[] = [1, 2, 3].map((s) => ({ shot: s, id: idOf['gen' + s], out: idOf['out' + s] }));
    for (const g of plan.sizeGens) gens.push({ shot: 4, index: order[g.k], id: idOf[g.gen], out: idOf[g.out] });
    const flow = { space_id: spaceId, url: spaceUrl, page_id: pageId, category, panel: idOf.panel, list: idOf.list, gens, order, made_at: deps.now() };
    // the record the fetch trusts lives with the server (settings «magnific».flows — members cannot write it); the batch keeps a copy for the page
    const latest = await magnificSettings(deps);
    await saveMagnificSettings(deps, { flows: { ...(isObj(latest.flows) ? latest.flows : {}), [batchId]: flow } });
    // a batch of the studio's three flows keeps state.flow = 2 as its own marker (products-flow.js opens it by that): its copy of the
    // Magnific flow goes under `mflow` (comments decision 49); the old wizard's batch keeps it under `flow` as before
    await deps.db.from('studio_batches').update({ state: state.flow === 2 ? { ...state, mflow: flow } : { ...state, flow } }).eq('id', batchId);
    return json(200, { result: 'ok', batch_id: batchId, url: spaceUrl, space_id: spaceId, page_id: pageId, photos: order.length, sizes: plan.sizeGens.length, category, prompts: Array.isArray(promptRows) ? promptRows.length : 0 });
  } catch (e) { return bridgeFail(e); }
}
// the flow's output lists read in order (shot s, item k → product order[k], slot s−1) → one image_imports row → importBatch
async function fetchFromFlow(deps: Deps, who: Who, batch: Json, flow: Json, known: Set<string>, token: string) {
  const bridge = deps.bridge!;
  const gens: Json[] = Array.isArray(flow.gens) ? flow.gens.filter(isObj) : [];
  const order: number[] = Array.isArray(flow.order) ? flow.order.filter((n: unknown): n is number => Number.isInteger(n)) : [];
  const outIds = gens.map((g) => g.out).filter((x): x is string => typeof x === 'string' && /^[0-9a-f-]{36}$/i.test(x));
  if (!outIds.length || !order.length) return json(200, { result: 'ok', batch_id: batch.id, found: 0, placed: 0, unmatched: 0, imported: 0, failed: 0, status: 'ok', flow: true });
  const nodeData = nodeDataOf(await bridge.callTool(token, 'spaces_get_nodes', { spaceId: flow.space_id, nodeIds: outIds }));
  const picks: { id: string; index: number; slot: number }[] = [];
  for (const g of gens) {
    const ids = listIdsOf(nodeData, String(g.out)); const shot = Number(g.shot);
    // a size generator (decision 15) is one product's: every new result of it → that product, slot 3
    if (Number.isInteger(g.index)) { ids.forEach((id) => { if (!known.has(id)) picks.push({ id, index: Number(g.index), slot: 3 }); }); continue; }
    ids.forEach((id, k) => { if (k < order.length && !known.has(id)) picks.push({ id, index: order[k], slot: shot - 1 }); });
  }
  const fresh = picks.filter((p, i, a) => a.findIndex((x) => x.id === p.id) === i).slice(0, 50);
  if (!fresh.length) return json(200, { result: 'ok', batch_id: batch.id, found: 0, placed: 0, unmatched: 0, imported: 0, failed: 0, status: 'ok', flow: true });
  const urls: Record<string, string> = urlsById(await bridge.callTool(token, 'creations_get', { identifiers: fresh.map((p) => p.id) })) as Record<string, string>;
  const hosts = importHosts(deps.env);
  const onHost = (u: string | undefined) => { try { return !!u && hosts.has(new URL(u).hostname.toLowerCase()); } catch { return false; } };
  const ready = fresh.filter((p) => onHost(urls[p.id]));
  if (!ready.length) return json(200, { result: 'ok', batch_id: batch.id, found: 0, placed: 0, unmatched: 0, imported: 0, failed: 0, offhost: fresh.length, status: 'ok', flow: true });
  const byIndex = new Map<number, { images: number[]; slots: number[] }>();
  ready.forEach((p, n) => { if (!byIndex.has(p.index)) byIndex.set(p.index, { images: [], slots: [] }); byIndex.get(p.index)!.images.push(n); byIndex.get(p.index)!.slots.push(p.slot); });
  const label = line('نتائج Magnific — ' + String(batch.title ?? ''), 200);
  const { data: row, error } = await deps.db.from('image_imports').insert({ created_at: deps.now(), created_by: who.uid, source: 'magnific', folder: 'ابتكر', label, urls: ready.map((p) => urls[p.id]), refs: ready.map((p) => p.id), status: 'pending', target: 'batch', batch_id: batch.id, items: [...byIndex.entries()].map(([index, v]) => ({ index, images: v.images, slots: v.slots })) }).select('id, created_by, source, folder, label, product_id, urls, status, paths, target, items, brand_id, vendor_id, batch_type, batch_id').single();
  if (error || !isObj(row)) return json(500, { error: 'failed' });
  const res = await importBatch(deps, who, row);
  const body = await res.json();
  return json(res.status, { ...body, found: ready.length, unmatched: 0, offhost: fresh.length - ready.length, import_id: row.id, flow: true });
}

// the project's results back into the batch: a batch with a flow (decision 12) reads its output lists in order; else every creation
// of the project that is not an upload, not a source and not imported yet, matched to the photo it came from (lineage → family →
// name) → one image_imports row (target batch) → importBatch now
async function bridgeFetch(deps: Deps, who: Who, args: Json) {
  if (!who.add) return json(401, { error: 'unauthorized' });
  const bridge = deps.bridge; if (!bridge) return json(503, { error: 'not_configured', configured: false });
  const batchId = typeof args.batch_id === 'string' && /^[0-9a-f-]{36}$/i.test(args.batch_id) ? args.batch_id : null;
  if (!batchId) return json(400, { error: 'bad_request', field: 'batch_id' });
  const { data: batch } = await deps.db.from('studio_batches').select('id, title, state, archived_at, created_by').eq('id', batchId).maybeSingle();
  if (!isObj(batch) || batch.archived_at) return json(404, { error: 'not_found' });
  if (!who.admin && batch.created_by && batch.created_by !== who.uid) return json(401, { error: 'unauthorized' });
  // the flow of this batch as the server recorded it (never the member-writable batch.state): its Space must be ours
  const cfg = await magnificSettings(deps);
  const recorded = isObj(cfg.flows) && isObj(cfg.flows[batchId]) ? cfg.flows[batchId] : null;
  const flow = recorded && typeof recorded.space_id === 'string' && recorded.space_id === cfg.space_id ? recorded : null;
  if (flow) {
    const { data: past } = await deps.db.from('image_imports').select('refs').eq('batch_id', batchId);
    const known = new Set<string>();
    for (const r of Array.isArray(past) ? past : []) if (Array.isArray(r.refs)) for (const x of r.refs) if (typeof x === 'string') known.add(x);
    let token: string;
    try { token = await accessToken(deps); } catch (e) { return bridgeFail(e); }
    try { return await fetchFromFlow(deps, who, batch, flow, known, token); } catch (e) { return bridgeFail(e); }
  }
  const { data: shares } = await deps.db.from('image_shares').select('item_index, creation_ref, name, status').eq('batch_id', batchId);
  const sources = (Array.isArray(shares) ? shares : []).filter((s: Json) => s.status === 'sent' && typeof s.creation_ref === 'string' && REF.test(s.creation_ref)).map((s: Json) => ({ ref: s.creation_ref as string, index: Number(s.item_index), name: String(s.name ?? ''), family: '' }));
  if (!sources.length) return json(200, { result: 'ok', batch_id: batchId, found: 0, placed: 0, unmatched: 0, imported: 0, failed: 0, status: 'ok' });
  const { data: past } = await deps.db.from('image_imports').select('refs').eq('batch_id', batchId);
  const known = new Set<string>(sources.map((s) => s.ref));
  for (const r of Array.isArray(past) ? past : []) if (Array.isArray(r.refs)) for (const x of r.refs) if (typeof x === 'string') known.add(x);
  let token: string;
  try { token = await accessToken(deps); } catch (e) { return bridgeFail(e); }
  try {
    const project = projectRef(deps.env);
    type Creation = { id: string; name: string; family: string; tool: string; url: string | null; prompt: string };
    const results: Creation[] = [];
    for (let page = 1, last = 1; page <= last && page <= 20; page++) {
      const data = await bridge.callTool(token, 'creations_search', { from: 'project-root', reference: project, fileType: 'image', full: true, perPage: SEARCH_PAGE, page });
      results.push(...(creationsOf(data) as Creation[]));
      last = lastPageOf(data);
      if (results.length >= 400) break;
    }
    const hosts = importHosts(deps.env);
    const onHost = (u: string | null) => { try { return !!u && hosts.has(new URL(u).hostname.toLowerCase()); } catch { return false; } };
    const fresh = results.filter((r) => !known.has(r.id) && r.tool !== 'upload' && onHost(r.url)); // a link off the allowed hosts is never fetched
    // the sources' families (for results whose lineage the server does not tell), then each result's lineage
    for (const s of sources) { const hit = results.find((r) => r.id === s.ref); if (hit) s.family = hit.family; }
    for (const s of sources) if (!s.family) { try { s.family = familyOf(await bridge.callTool(token, 'creations_get', { creationIdentifier: s.ref })); } catch (e) { if (!(e instanceof BridgeError) || e.kind !== 'mcp_error') throw e; } }
    const lineages: Record<string, string[]> = {};
    for (const r of fresh.slice(0, MAX_LINEAGE)) { try { lineages[r.id] = lineageIds(await bridge.callTool(token, 'creations_lineage', { creationIdentifier: r.id })); } catch (e) { if (!(e instanceof BridgeError) || e.kind !== 'mcp_error') throw e; } }
    const { matched, unmatched } = matchResults(sources, fresh, lineages);
    if (!matched.length) return json(200, { result: 'ok', batch_id: batchId, found: fresh.length, placed: 0, unmatched: unmatched.length, imported: 0, failed: 0, status: 'ok' });
    const shapeOf = importShape(matched);
    const label = line('نتائج Magnific — ' + String(batch.title ?? ''), 200);
    const { data: row, error } = await deps.db.from('image_imports').insert({ created_at: deps.now(), created_by: who.uid, source: 'magnific', folder: 'ابتكر', label, urls: shapeOf.urls, refs: shapeOf.refs, status: 'pending', target: 'batch', batch_id: batchId, items: shapeOf.items }).select('id, created_by, source, folder, label, product_id, urls, status, paths, target, items, brand_id, vendor_id, batch_type, batch_id').single();
    if (error || !isObj(row)) return json(500, { error: 'failed' });
    const res = await importBatch(deps, who, row);
    const body = await res.json();
    return json(res.status, { ...body, found: fresh.length, unmatched: unmatched.length, import_id: row.id });
  } catch (e) { return bridgeFail(e); }
}

// ---------------------------------------------------------------- the campaign's images on Magnific (comments decision 52)

// The owner 15 Nov on the campaign: «عايز ابعت الصور لmagnific او ابعت الprompt اللي يتعملي بيه صورة زي اللي كنت عامله في صفحة المنتجات …
// و كمان زرار استلم بيه الصور من magnific». One flow a campaign on the system's Space (the page «كامبينات التسويق»): for each image the
// campaign needs (a post, an extra file, a carousel's cover and slides, a video scene's key frame) its reference photos as
// creations, one generator with the very prompt the credits path would send (campaignPrompt + the house style) and its output
// list. The record the fetch trusts lives in settings «magnific».campaigns (the members cannot write it); the page only gets the
// Space's link and the counts. Generating there is the account's own (Unlimited) — nothing of the images' monthly credits.
const MKT_PAGE_NAME = 'كامبينات التسويق';
const MAX_FLOW_UPLOADS = 24; // new reference photos one send puts on the project (the rest of the pieces go without them)
const MAX_FLOW_SEEN = 600;
const NODE_ID = /^[0-9a-f-]{36}$/i;
const campaignIdOf = (args: Json) => (typeof args.campaign_id === 'string' && UUID_ID.test(args.campaign_id) ? args.campaign_id.toLowerCase() : null);

// video tools decision 63 (Safwat 6 Dec — «هنظهره ف حالة واحدة بس لو المستخدم اختار ماكنفيج من غير كريديت» · «اختيار Space للصور
// كمان»): what goes to the Space — an image piece whose type's model is the Space (the posts / the carousels / the extra files: the
// campaign's media model now, not the piece's), a video scene made on the Space (its own pick, else the campaign's tool)
function onSpace(cfg: ImgCfg, state: Json) {
  const w: Json = isObj(state) && isObj(state.w) ? state.w : {};
  return (t: { piece: string; slide: number | null }, p: Json | undefined) => {
    if (!isObj(p)) return false;
    if (p.kind === 'فيديو') return typeof t.slide === 'number' && scenePick(cfg, w, p, t.slide).tool === 'space';
    const md = isObj(w.media) ? (p.kind === 'بوست' ? w.media.post : p.kind === 'كاروسيل' ? w.media.carousel : null) : null;
    const pk = md ? IT.pickOf(p, md) : null; if (pk) return pk.tool === 'space'; // phase ي2: the Space a tool of the catalog
    return mediaModelOf(state, String(p.kind ?? '')) === SPACE_IMG;
  };
}
// phase ط2 (decision 72): what goes to the Space — onSpace's targets (a «فيديو كامل»'s shots: their frames only), and each «فيديو كامل» on
// the Space whose storyboard is approved as one more target (slide null: its one clip from the shots' frames and the product photos)
function spaceWanted(icfg: ImgCfg, state: Json, all?: boolean): { piece: string; slide: number | null; full?: boolean }[] {
  const out = campaignTargets(state, onSpace(icfg, state), all) as { piece: string; slide: number | null; full?: boolean }[];
  const w: Json = isObj(state) && isObj(state.w) ? state.w : {};
  for (const p of (isObj(state) && Array.isArray(state.pieces) ? state.pieces : []) as Json[]) {
    if (!isObj(p) || p.kind !== 'فيديو' || typeof p.id !== 'string') continue;
    const fp = fullPiece(w, p); if (!fp || 'error' in fp) continue;
    if (campaignTool(icfg, w, p).tool === 'space') out.push({ piece: p.id, slide: null, full: true });
  }
  return out;
}
type SpaceTarget = { piece: string; slide: number | null; full?: boolean; keep?: boolean }; // keep: the scene's frame on file is its clip's start
// Safwat 12 Dec (the type × tool test): a send takes what is still missing — an image place with no image, a scene with no frame or (its
// clip made on the Space) no clip on its way, a «فيديو كامل» with no clip on its way — so the storyboard's clip, sent after its approval,
// does not make every image again (the fetch then put new ones over what the member had reviewed). A scene with its frame and no clip
// goes with that frame (`keep` — a creation on the clip's `first-frame`, no new image). Nothing missing = everything again, a new round as
// before («ابعت تاني لـ Magnific»)
async function spaceTodo(deps: Deps, cid: string, state: Json, wanted: SpaceTarget[], icfg: ImgCfg): Promise<SpaceTarget[]> {
  if (!wanted.length) return wanted;
  const pieces: Json[] = isObj(state) && Array.isArray(state.pieces) ? state.pieces : [];
  const w: Json = isObj(state) && isObj(state.w) ? state.w : {}; const vmedia: Json = isObj(w.media) && isObj(w.media.video) ? w.media.video : {};
  const { data } = await deps.db.from('mkt_video_jobs').select('piece, scene, status').eq('campaign_id', cid).eq('kind', 'clip').limit(1000);
  const clips = new Set((Array.isArray(data) ? data : []).filter((j: Json) => isObj(j) && j.status !== 'failed').map((j: Json) => String(j.piece) + ':' + (j.scene == null ? '' : String(j.scene))));
  const missing: SpaceTarget[] = [];
  for (const x of wanted) {
    const p = pieces.find((y) => isObj(y) && y.id === x.piece); if (!isObj(p)) continue;
    if (x.full) { if (!clips.has(x.piece + ':')) missing.push(x); continue; }
    if (p.kind === 'فيديو') {
      const sc = Array.isArray(p.scenes) ? p.scenes[x.slide as number] : null; if (!isObj(sc) || !sc.img) { missing.push(x); continue; }
      if (campaignTool(icfg, w, p).tool === 'space' && VT.typeOf(vmedia) !== 'full' && !clips.has(x.piece + ':' + x.slide)) missing.push({ ...x, keep: true });
      continue;
    }
    if (x.slide != null && x.slide >= 0) { const s = Array.isArray(p.slides) ? p.slides[x.slide] : null; if (!isObj(s) || !s.img) missing.push(x); continue; }
    if (!p.img) missing.push(x);
  }
  return missing.length ? missing : wanted;
}
async function bridgeCampaign(deps: Deps, who: Who, args: Json) {
  if (!who.mkt) return json(401, { error: 'unauthorized' });
  const bridge = deps.bridge; if (!bridge) return json(503, { error: 'not_configured', configured: false });
  const cid = campaignIdOf(args); if (!cid) return json(400, { error: 'bad_request', field: 'campaign_id' });
  const camp = await readCampaign(deps, cid); if (!camp) return json(404, { error: 'not_found' });
  const icfg = await settingsOf(deps);
  { const st: Json = isObj(camp.state) ? camp.state : {}; const w0: Json = isObj(st.w) ? st.w : {}; (Array.isArray(st.pieces) ? st.pieces : []).forEach((x: Json) => { if (isObj(x) && x.kind === 'فيديو') chainFill(w0, x); }); }
  const wanted = await spaceTodo(deps, cid, camp.state, spaceWanted(icfg, camp.state), icfg);
  if (!wanted.length) return json(409, { error: 'nothing' });
  if (deps.test) return await testSpaceSend(deps, who, cid, wanted); // phase ط3: nothing goes to Magnific
  let token: string;
  try { token = await accessToken(deps); } catch (e) { return bridgeFail(e); }
  try {
    const cfg = await magnificSettings(deps);
    const hadSpace = typeof cfg.space_id === 'string' && NODE_ID.test(cfg.space_id);
    const past: Json = isObj(cfg.campaigns) && isObj(cfg.campaigns[cid]) ? cfg.campaigns[cid] : {};
    // a reference photo already on the project (an earlier send of this campaign) is not uploaded again
    const sent: Record<string, string> = {};
    if (isObj(past.sent)) for (const [k, v] of Object.entries(past.sent)) if (typeof v === 'string' && REF.test(v)) sent[k] = v;
    const rules = icfg.rules; const brand = await brandOf(deps); // decision 52
    const style = styleOf(rules, 'post'); // without the «never» items about text — the campaign's image carries its headline
    let uploads = 0; const missed = new Set<string>();
    const refId = async (key: string, load: () => Promise<Ref | null>): Promise<string | null> => {
      if (sent[key]) return sent[key];
      if (missed.has(key) || uploads >= MAX_FLOW_UPLOADS) return null;
      const ref = await load(); if (!ref) { missed.add(key); return null; }
      const name = 'campaign-ref-' + (Object.keys(sent).length + 1) + '.' + extOf(ref.mime);
      let id: string | null = null;
      // by its link first (a signed link of the bucket, the site's own photo); the bytes when the project could not read the link
      if (ref.url) { try { id = uploadedId(await bridge.callTool(token, 'creations_upload_image', { url: ref.url, fileName: name, folderReference: projectRef(deps.env) })); } catch (e) { if (!(e instanceof BridgeError) || e.kind !== 'mcp_error') throw e; } }
      if (!id) id = await bridgeUploadBytes(deps, token, ref.bytes, ref.mime, name);
      if (!REF.test(id)) { missed.add(key); return null; }
      sent[key] = id; uploads += 1; return id;
    };
    const tplRows = new Map<string, Json | null>();
    const tplOf = async (id: string) => {
      if (!tplRows.has(id)) { const { data: tp } = await deps.db.from('mkt_templates').select('id, kind, image, descr, deleted_at').eq('id', id).maybeSingle(); tplRows.set(id, isObj(tp) && !tp.deleted_at ? tp : null); }
      return tplRows.get(id) ?? null;
    };
    const targets: { key: string; name: string; prompt: string; aspect: string; refs: string[]; video?: Json; frame?: string }[] = [];
    for (const w of wanted) {
      if (w.full) { // phase ط2 (decision 72): the one clip of an approved storyboard — no image generator, its references the shots' frames and the product photos
        const vw: Json = isObj(camp.state.w) ? camp.state.w : {}; const vmedia: Json = isObj(vw.media) && isObj(vw.media.video) ? vw.media.video : {};
        const fp = fullPiece(vw, (camp.state.pieces as Json[]).find((x: Json) => isObj(x) && x.id === w.piece) as Json); if (!fp || 'error' in fp) continue;
        const vs: Json = fp.p.scenes[0]; const pick = scenePick(icfg, vw, fp.p, 0); const spec = VT.model('space', pick.model);
        if (!VT.supports('space', spec.id, 'refimg')) continue;
        const a: Json | null = mgArgs({ spec, way: 'refimg', size: fp.p.size, quality: VT.quality('space', spec.id, vmedia.quality), piece: fp.p, w: vw, notes: vmedia.notes, scene: vs,
          keys: { start: null, end: null, video: null, refs: [{ type: 'image', url: MG_PH.start }] }, folder: null });
        const vrefs: string[] = [];
        for (const x of sceneRefs(fp.p, vs, vmedia, cid, VT.refsMax('space', spec.id)) as Json[]) {
          const id = x.path ? await refId('f:' + x.path, () => download(deps.db, MKT_BUCKET, x.path)) : x.product ? await refId('p:' + x.product, () => productPhoto(deps, x.product)) : null;
          if (id) vrefs.push(id);
        }
        if (a && a.slug && vrefs.length) targets.push({ key: flowKey(w.piece, null), name: 'فيديو ' + (fp.p.n ?? '') + ' — كامل', prompt: String(a.prompt), aspect: String(a.aspectRatio), refs: [],
          video: { slug: a.slug, prompt: a.prompt, aspect: a.aspectRatio, duration: a.duration, resolution: a.resolution, sound: a.withSoundEffects === true, noMusic: a.noMusic === true, way: 'refimg', end: null, refs: vrefs } });
        continue;
      }
      const t = campaignTarget(camp.state, w.piece, w.slide) as Json | null; if (!t) continue;
      const r = campaignRefs(t, cid); const refs: string[] = []; const templates: Json[] = []; let useCount = 0; let styleCount = 0;
      for (const x of r.use as Json[]) {
        const id = x.path ? await refId('f:' + x.path, () => download(deps.db, MKT_BUCKET, x.path)) : x.product ? await refId('p:' + x.product, () => productPhoto(deps, x.product)) : null;
        if (id && refs.length < MAX_REFS) { refs.push(id); useCount += 1; }
      }
      for (const x of r.style as Json[]) {
        let id: string | null = null;
        if (x.path) id = await refId('f:' + x.path, () => download(deps.db, MKT_BUCKET, x.path));
        else if (x.tpl) {
          const tp = await tplOf(x.tpl);
          if (tp) {
            if (typeof tp.descr === 'string' && tp.descr.trim()) templates.push({ kind: tp.kind, descr: tp.descr });
            if (typeof tp.image === 'string' && /^templates\/[A-Za-z0-9._-]{1,120}$/.test(tp.image)) id = await refId('f:' + tp.image, () => download(deps.db, MKT_BUCKET, tp.image));
          }
        }
        if (id && refs.length < MAX_REFS) { refs.push(id); styleCount += 1; }
      }
      const tplNotes = templateNotes(rules, t.media, t.kind === 'فيديو');
      const prompt = campaignPrompt(t, { useCount, styleCount, templates, tplNotes, brand }) + style;
      // a video piece keeps its ratio itself («9:16»); an image piece a size id
      const aspect = typeof t.size === 'string' && /^\d{1,2}:\d{1,2}$/.test(t.size) ? t.size : aspectOf(sizeOf(t.size ?? '') ?? sizeOf(DEFAULT_SIZE));
      // a video scene: its clip after its image on the same flow, with the system's own clip settings (the piece's model, ratio, the scene's
      // seconds and its motion prompt) — Safwat 24 Nov «هات من ماجنيفيك يجيبهم سواء كانت فيديو صور او كاروسيل»
      let video: Json | null = null; let frame: string | null = null;
      const vp = t.kind === 'فيديو' && typeof w.slide === 'number' ? (Array.isArray(camp.state?.pieces) ? camp.state.pieces : []).find((x: Json) => isObj(x) && x.id === w.piece) : null;
      const vw = isObj(camp.state.w) ? camp.state.w : {}; const vmedia: Json = isObj(vw.media) && isObj(vw.media.video) ? vw.media.video : {};
      // video tools decision 13: another tool makes the clips itself — a scene of its own (phase ز) on the Space has its own model;
      // phase ح (decision 58): its way too — the end frame («صورة بداية + صورة نهاية») and the reference images («صور + برومت») go up
      // to the project like the photos above and sit on the video generator's own inputs
      if (isObj(vp) && Array.isArray(vp.scenes) && isObj(vp.scenes[w.slide as number])) {
        const k = w.slide as number; const sc: Json = vp.scenes[k]; const pick = scenePick(icfg, vw, vp, k);
        const spaceClips = pick.tool === 'space' && VT.typeOf(vmedia) !== 'full'; // decision 63: only a scene made on the Space is here (onSpace); a «فيديو كامل»'s shots are frames only (phase ط2)
        if (spaceClips) {
          const mdl: string = pick.tool === 'space' ? pick.model : (VT.modelFor('space', pick.way, pick.model) ?? VT.model('space', pick.model).id);
          const way: string = VT.supports('space', mdl, pick.way) ? pick.way : VT.wayOf('space', mdl, pick.way);
          const spec = VT.model('space', mdl);
          const a: Json | null = mgArgs({ spec, way, size: vp.size, quality: VT.quality('space', spec.id, vmedia.quality), piece: vp, w: vw, notes: vmedia.notes, scene: sc,
            keys: { start: MG_PH.start, end: MG_PH.end, video: MG_PH.video, refs: [{ type: 'image', url: MG_PH.start }] }, folder: null, sound: clipSound(vmedia, vp) });
          let end: string | null = null; const vrefs: string[] = [];
          // a scene sent for its clip alone (spaceTodo's keep): the frame the member has is the clip's start — up to the project like the
          // photos, no image generator (the fetch has nothing to put over it)
          if (w.keep === true && way !== 'text' && way !== 'refimg' && typeof sc.img === 'string' && campaignPathOk(cid, sc.img)) frame = await refId('f:' + sc.img, () => download(deps.db, MKT_BUCKET, sc.img));
          // Safwat 12 Dec (the type × tool test): a linked scene ends on the next scene's start made in this same flow (its generator on
          // this clip's `last-frame` — campaignFlowNodes) when that scene goes now; when it does not, on the end frame on file, else on that
          // next scene's own frame (the same picture by the type's rule — a fetch made with another campaign open wrote no end); the last
          // scene has its start alone
          const chain = way === 'firstlast' && wanted.some((x) => x.piece === w.piece && x.slide === k + 1 && !x.full) ? flowKey(w.piece, k + 1) : null;
          const nx: Json | null = way === 'firstlast' && !chain && isObj(vp.scenes[k + 1]) ? vp.scenes[k + 1] : null;
          const endPath: string | null = way !== 'firstlast' || chain ? null : typeof sc.end === 'string' && campaignPathOk(cid, sc.end) ? sc.end : nx && typeof nx.img === 'string' && campaignPathOk(cid, nx.img) ? nx.img : null;
          if (endPath) end = await refId('f:' + endPath, () => download(deps.db, MKT_BUCKET, endPath));
          if (way === 'refimg') for (const x of sceneRefs(vp, sc, vmedia, cid, VT.refsMax('space', spec.id)) as Json[]) {
            const id = x.path ? await refId('f:' + x.path, () => download(deps.db, MKT_BUCKET, x.path)) : x.product ? await refId('p:' + x.product, () => productPhoto(deps, x.product)) : null;
            if (id) vrefs.push(id);
          }
          if (a && a.slug) video = { slug: a.slug, prompt: a.prompt, aspect: a.aspectRatio, duration: a.duration, resolution: a.resolution, sound: a.withSoundEffects === true, noMusic: a.noMusic === true, way, end, refs: vrefs, ...(chain ? { chain } : {}) };
        }
      }
      targets.push({ key: flowKey(w.piece, w.slide), name: String(t.label ?? ''), prompt, aspect, refs, ...(video ? { video } : {}), ...(video && frame ? { frame } : {}) });
    }
    if (!targets.length) return json(409, { error: 'nothing' });
    // the photos that went up are kept even if the flow's own calls fail below (the next send starts from them)
    if (uploads) { const now = await magnificSettings(deps); await saveMagnificSettings(deps, { campaigns: { ...(isObj(now.campaigns) ? now.campaigns : {}), [cid]: { ...past, sent } } }); }
    const { spaceId, spaceUrl } = await ensureSpace(deps, token, cfg);
    let pageId = hadSpace && typeof cfg.mkt_page === 'string' && cfg.mkt_page ? cfg.mkt_page : null;
    if (!pageId) { pageId = await makePage(deps, token, spaceId, MKT_PAGE_NAME); await saveMagnificSettings(deps, { mkt_page: pageId }); }
    const title = (line(String(camp.name ?? ''), 80) || 'كامبين') + ' · ' + deps.now().slice(0, 10);
    // a new flow each send (Safwat 24 Nov — «لما ادوس علي ابعت لماجنيفك يفتح فلو جديد … و يبقا واقف علي اني ادوس تشغيل»): the earlier
    // panels stay on the page, nothing runs from here — «هات» reads the newest flow
    const plan = campaignFlowNodes({ title, targets });
    const idOf = await createNodes(deps, token, spaceId, pageId, plan.nodes as PlanNode[]);
    await connectNodes(deps, token, spaceId, pageId, plan.connections as PlanLink[], idOf);
    // a scene with no frame on the flow (phase ح — «برومت بس» · «صور + برومت») has its video's nodes only
    const gens = plan.gens.map((g: Json) => ({ key: g.key, ...(g.gen ? { id: idOf[g.gen], out: idOf[g.out] } : {}), ...(g.vout ? { vgen: idOf[g.vgen], vout: idOf[g.vout] } : {}) }));
    // the link opens the Space on the campaign's own panel (not the page that was open last)
    const base0 = String(spaceUrl ?? ''); const url = base0 ? base0 + (base0.includes('?') ? '&' : '?') + 'focusNode=' + encodeURIComponent(String(idOf.panel)) : null;
    const record = { space_id: spaceId, url, page_id: pageId, panel: idOf.panel, gens, sent, seen: [], made_at: deps.now(), by: who.uid };
    const latest = await magnificSettings(deps);
    await saveMagnificSettings(deps, { campaigns: { ...(isObj(latest.campaigns) ? latest.campaigns : {}), [cid]: record } });
    return json(200, { result: 'ok', campaign_id: cid, url, space_id: spaceId, page_id: pageId, targets: gens.length, images: gens.filter((g: Json) => g.out).length, videos: gens.filter((g: Json) => g.vout).length, refs: new Set(targets.flatMap((x) => x.refs)).size, uploaded: uploads, left: Math.max(0, spaceWanted(icfg, camp.state, true).length - wanted.length) });
  } catch (e) { return bridgeFail(e); }
}
// the flow's output lists read back: the newest result of each generator not taken before → the campaign's folder (an allowed
// host only, no redirects, the size limit) → { placed: [{ piece, slide, path }] } for the page to put on its pieces
// phase ط3 (decision 74): a test campaign's Space — «ابعت لـ Magnific» records what would go (no Space, no flow, nothing uploaded),
// «هات النتائج» places a test image on each image of it and queues a test clip for each video it made there (the piece's poll finishes
// it like a real one) — once
async function testSpaceSend(deps: Deps, who: Who, cid: string, wanted: SpaceTarget[]) {
  const cur = await magnificSettings(deps);
  await saveMagnificSettings(deps, { campaigns: { ...(isObj(cur.campaigns) ? cur.campaigns : {}), [cid]: { test: true, wanted, at: deps.now(), by: who.uid } } });
  // the counts as the real send says them: images = the places with an image generator (not a «فيديو كامل»'s clip), videos = the clips
  const icfg = await settingsOf(deps); const camp = await readCampaign(deps, cid); const st: Json = camp && isObj(camp.state) ? camp.state : {}; const w: Json = isObj(st.w) ? st.w : {};
  const pieces: Json[] = Array.isArray(st.pieces) ? st.pieces : [];
  const sceneClip = (x: { piece: string; slide: number | null }) => { const p = pieces.find((y) => isObj(y) && y.id === x.piece); return isObj(p) && p.kind === 'فيديو' && typeof x.slide === 'number' && campaignTool(icfg, w, p).tool === 'space' && VT.typeOf(isObj(w.media) && isObj(w.media.video) ? w.media.video : {}) !== 'full'; };
  const videos = wanted.filter((x) => x.full || sceneClip(x)).length; const images = wanted.filter((x) => !x.full && !x.keep).length;
  return json(200, { result: 'ok', campaign_id: cid, url: null, space_id: null, page_id: null, targets: wanted.length, images, videos, refs: 0, uploaded: 0, left: 0 });
}
const testDims = (size: unknown): { w: number; h: number } => {
  const m = String(size ?? '').match(/^(\d{1,4})\s*[x:×]\s*(\d{1,4})$/); const a = m ? Number(m[1]) : 4; const b = m ? Number(m[2]) : 5;
  return { w: 540, h: Math.max(160, Math.min(1080, Math.round((540 * b) / Math.max(1, a)))) };
};
const testRef = () => 'clip-test' + crypto.randomUUID().replace(/-/g, '').slice(0, 20);
async function testSpaceFetch(deps: Deps, who: Who, cid: string, camp: Json, rec: Json | null) {
  if (!rec || rec.test !== true || !Array.isArray(rec.wanted)) return json(409, { error: 'no_flow' });
  const empty = { result: 'ok', campaign_id: cid, found: 0, placed: [], clips: [], failed: 0, offhost: 0 };
  if (rec.done === true) return json(200, empty);
  const icfg = await settingsOf(deps); const w: Json = isObj(camp.state) && isObj(camp.state.w) ? camp.state.w : {};
  const pieces: Json[] = isObj(camp.state) && Array.isArray(camp.state.pieces) ? camp.state.pieces : [];
  const placed: { piece: string; slide: number | null; path: string }[] = []; const clips: { piece: string; scene: number | null }[] = [];
  const st = stamp(deps);
  for (const x of rec.wanted as Json[]) {
    if (!isObj(x) || typeof x.piece !== 'string') continue; const p = pieces.find((y) => isObj(y) && y.id === x.piece); if (!p) continue;
    const slide = typeof x.slide === 'number' ? x.slide : null;
    if (x.full === true) { const j = await newJob(deps, who, { campaignId: cid, piece: x.piece }, { kind: 'clip', scene: null, creation_ref: testRef(), data: { source: 'flow', method: 'full', test: true } }); if (j) clips.push({ piece: x.piece, scene: null }); continue; }
    const d = testDims(p.size); const path = campaignGenPath(cid, x.piece, slide, 'mg' + st, 'png', false);
    // a scene sent for its clip alone keeps its frame (spaceTodo's keep — no image generator on the real flow)
    const up = x.keep !== true && campaignPathOk(cid, path) ? await upload(deps.db, MKT_BUCKET, path, { bytes: await testPng(d.w, d.h), mime: 'image/png' }) : null;
    if (up) placed.push({ piece: x.piece, slide, path });
    // the scene's clip made on the Space too — a «فيديو كامل»'s shots are frames only, as in the real flow (Safwat 12 Dec, the type × tool test)
    if (p.kind === 'فيديو' && slide != null && campaignTool(icfg, w, p).tool === 'space' && VT.typeOf(isObj(w.media) && isObj(w.media.video) ? w.media.video : {}) !== 'full') {
      const j = await newJob(deps, who, { campaignId: cid, piece: x.piece }, { kind: 'clip', scene: slide, creation_ref: testRef(), data: { source: 'flow', method: 'separate', test: true } });
      if (j) clips.push({ piece: x.piece, scene: slide });
    }
  }
  if (placed.length) {
    const fresh = await readCampaign(deps, cid);
    if (fresh) { let state: Json = fresh.state; for (const x of placed) state = placeImage(state, x.piece, x.slide, x.path) ?? state; await deps.db.from('mkt_campaigns').update({ state }).eq('id', cid); }
  }
  const cur = await magnificSettings(deps);
  await saveMagnificSettings(deps, { campaigns: { ...(isObj(cur.campaigns) ? cur.campaigns : {}), [cid]: { ...rec, done: true } } });
  return json(200, { result: 'ok', campaign_id: cid, found: placed.length + clips.length, placed, clips, failed: 0, offhost: 0 });
}
async function bridgeCampaignFetch(deps: Deps, who: Who, args: Json) {
  if (!who.mkt) return json(401, { error: 'unauthorized' });
  const bridge = deps.bridge; if (!bridge) return json(503, { error: 'not_configured', configured: false });
  const cid = campaignIdOf(args); if (!cid) return json(400, { error: 'bad_request', field: 'campaign_id' });
  const camp = await readCampaign(deps, cid); if (!camp) return json(404, { error: 'not_found' });
  const cfg = await magnificSettings(deps);
  const rec: Json | null = isObj(cfg.campaigns) && isObj(cfg.campaigns[cid]) ? cfg.campaigns[cid] : null;
  if (deps.test) return await testSpaceFetch(deps, who, cid, camp, rec); // phase ط3: the test results, nothing read from Magnific
  // the flow as the server recorded it, on the system's own Space
  const flow = rec && typeof rec.space_id === 'string' && rec.space_id === cfg.space_id && Array.isArray(rec.gens) ? rec : null;
  if (!flow) return json(409, { error: 'no_flow' });
  // decision 63: the results land only on what is on the Space now (a type moved to «ولّد» keeps its own images)
  const want = new Map<string, { piece: string; slide: number | null; full?: boolean }>(spaceWanted(await settingsOf(deps), camp.state).map((w) => [flowKey(w.piece, w.slide), w]));
  // a scene's image and / or its video (phase ح — a scene with no frame on the flow has its video only)
  const gens: Json[] = flow.gens.filter((g: unknown): g is Json => isObj(g) && typeof g.key === 'string' && want.has(g.key) && ((typeof g.out === 'string' && NODE_ID.test(g.out)) || (typeof g.vout === 'string' && NODE_ID.test(g.vout))));
  const empty = { result: 'ok', campaign_id: cid, found: 0, placed: [], clips: [], failed: 0, offhost: 0 };
  if (!gens.length) return json(200, empty);
  let token: string;
  try { token = await accessToken(deps); } catch (e) { return bridgeFail(e); }
  try {
    const vouts = gens.filter((g) => typeof g.vout === 'string' && NODE_ID.test(g.vout));
    const outs = gens.filter((g) => typeof g.out === 'string' && NODE_ID.test(g.out));
    const nodeData = nodeDataOf(await bridge.callTool(token, 'spaces_get_nodes', { spaceId: flow.space_id, nodeIds: [...outs.map((g) => g.out), ...vouts.map((g) => g.vout)] }));
    const seen = new Set<string>(Array.isArray(flow.seen) ? flow.seen.filter((x: unknown): x is string => typeof x === 'string') : []);
    // a scene's clip that came out: the newest new one = a clip job of that scene with its creation — the piece's own poll
    // (video_poll) downloads it into the campaign like a clip made from here
    const clips: { piece: string; scene: number }[] = [];
    for (const g of vouts) {
      const fresh = listIdsOf(nodeData, String(g.vout)).filter((id: string) => !seen.has(id)); const w = want.get(g.key)!;
      if (!fresh.length || (typeof w.slide !== 'number' && !w.full)) continue;
      const job = await newJob(deps, who, { campaignId: cid, piece: w.piece }, { kind: 'clip', scene: w.full ? null : w.slide, creation_ref: fresh[fresh.length - 1], data: { source: 'flow', method: w.full ? 'full' : 'separate' } });
      if (job) { clips.push({ piece: w.piece, scene: w.full ? null as unknown as number : w.slide as number }); fresh.forEach((id: string) => seen.add(id)); }
    }
    const keepSeen = async () => { const latest = await magnificSettings(deps); const cur: Json = isObj(latest.campaigns) && isObj(latest.campaigns[cid]) ? latest.campaigns[cid] : flow; await saveMagnificSettings(deps, { campaigns: { ...(isObj(latest.campaigns) ? latest.campaigns : {}), [cid]: { ...cur, seen: [...seen].slice(-MAX_FLOW_SEEN) } } }); };
    // a generator run more than once: its newest result is the piece's image, the older new ones are passed over with it
    const picks: { id: string; fresh: string[]; piece: string; slide: number | null }[] = [];
    for (const g of outs) { const fresh = listIdsOf(nodeData, String(g.out)).filter((id: string) => !seen.has(id)); if (fresh.length) picks.push({ id: fresh[fresh.length - 1], fresh, ...want.get(g.key)! }); }
    if (!picks.length) { if (clips.length) await keepSeen(); return json(200, { ...empty, found: clips.length, clips }); }
    const urls = urlsById(await bridge.callTool(token, 'creations_get', { identifiers: picks.map((p) => p.id) })) as Record<string, string>;
    const hosts = importHosts(deps.env);
    const onHost = (u: string | undefined) => { try { return !!u && hosts.has(new URL(u).hostname.toLowerCase()); } catch { return false; } };
    const st = stamp(deps); const placed: { piece: string; slide: number | null; path: string }[] = []; let failed = 0; let offhost = 0;
    for (const p of picks) {
      if (!onHost(urls[p.id])) { offhost += 1; continue; } // a link off the allowed hosts is never fetched
      const img = await importOne(deps, urls[p.id]);
      const path = campaignGenPath(cid, p.piece, p.slide, 'mg' + st, img ? extOf(img.mime) : 'png', false);
      const up = img && campaignPathOk(cid, path) ? await upload(deps.db, MKT_BUCKET, path, img) : null;
      if (!up) { failed += 1; continue; }
      placed.push({ piece: p.piece, slide: p.slide, path }); p.fresh.forEach((id) => seen.add(id));
    }
    if (placed.length) {
      // the images onto their pieces in the saved campaign too (the page does the same on its own copy): a member who left the
      // campaign before the answer finds them there — the results are marked taken below and would not come a second time
      const fresh = await readCampaign(deps, cid);
      if (fresh) { let state: Json = fresh.state; for (const x of placed) state = placeImage(state, x.piece, x.slide, x.path) ?? state; await deps.db.from('mkt_campaigns').update({ state }).eq('id', cid); }
      await deps.db.from('ai_runs').insert({ created_by: who.uid, action: 'image', source: 'import', label: line('نتائج Magnific — ' + String(camp.name ?? ''), 200), model: null, status: 'ok', error: null, credits: 0, cost_usd: 0, output: { paths: placed.map((x) => x.path), bucket: MKT_BUCKET, campaign_id: cid, failed: failed + offhost } });
    }
    if (placed.length || clips.length) await keepSeen();
    return json(200, { result: 'ok', campaign_id: cid, found: picks.length + clips.length, placed, clips, failed, offhost });
  } catch (e) { return bridgeFail(e); }
}

// ---- the images tool's flow (Safwat 27 Dec — docs/superpowers/plans/2026-12-27-products-fixes.md decision 4: «فلو ابعت لماجنيفيك … عايزه
// يبقي موجود هنا كمان»): one product (its photos on the site the member ticked, or his own photo; none in «نص لصورة») → one flow on the
// system's Space, page «أداة الصور», with the shots he picked, each a generator: the category's (shot_prompts), the size drawing, the
// tool's shape, his own words, an edit by words. Nothing runs and nothing is charged from here — he runs it on Magnific. The member's
// last flow alone is kept (settings «magnific».tool[uid]); bridge_tool_fetch brings its new results into his folder, bridge_tool_last
// says where it is. products.add or products.edit = F
const TOOL_PAGE_NAME = 'أداة الصور';
const TOOL_SHAPES = ['studio', 'home', 'detail', 'hand'];
const MAX_TOOL_RESULTS = 24;
// one of the product's photos on the site: the site's own hosts and its uploads folder only (the link comes from the page)
async function sitePhoto(deps: Deps, raw: unknown): Promise<Ref | null> {
  let url: URL | null = null; try { url = typeof raw === 'string' && raw.length <= 1000 ? new URL(raw) : null; } catch { url = null; }
  if (!url || url.protocol !== 'https:' || url.username || url.password || url.port || !photoHosts(deps.env).has(url.hostname.toLowerCase()) || !url.pathname.startsWith('/wp-content/uploads/')) return null;
  try {
    const r = await (deps.fetch ?? fetch)(url.href, { redirect: 'error', signal: AbortSignal.timeout(FETCH_MS) });
    if (!r.ok || Number(r.headers.get('content-length') ?? 0) > MAX_REF_BYTES) return null;
    const bytes = new Uint8Array(await r.arrayBuffer()); const mime = imageKind(bytes);
    return mime && bytes.length <= MAX_REF_BYTES ? { bytes, mime, url: url.href } : null;
  } catch { return null; }
}
const toolFlows = (cfg: Json): Json => (isObj(cfg.tool) ? cfg.tool : {});
async function bridgeTool(deps: Deps, who: Who, args: Json) {
  if (!who.add && !who.edit) return json(401, { error: 'unauthorized' });
  const bridge = deps.bridge; if (!bridge) return json(503, { error: 'not_configured', configured: false });
  const bad = (field: string) => json(400, { error: 'bad_request', field });
  const want: Json = isObj(args.shots) ? args.shots : {};
  const size = sizeOf(args.size == null ? '700x800' : args.size, args.width, args.height); if (!size) return bad('size');
  const count = args.count == null ? 1 : args.count; if (!Number.isInteger(count) || count < 1 || count > 4) return bad('count');
  const productId = args.product_id == null ? null : Number(args.product_id); if (productId !== null && !(Number.isInteger(productId) && productId > 0)) return bad('product_id');
  const words = line(typeof want.prompt === 'string' ? want.prompt : '', 500); const editWords = line(typeof want.edit === 'string' ? want.edit : '', 500);
  const notes = line(typeof want.notes === 'string' ? want.notes : '', 500);
  const category = line(typeof want.category === 'string' ? want.category : '', 80);
  const shape = typeof want.shape === 'string' && want.shape ? want.shape : null; if (shape && !TOOL_SHAPES.includes(shape)) return bad('shape');
  const sizes = (Array.isArray(want.sizes) ? want.sizes : []).filter((s: unknown): s is string => typeof s === 'string').slice(0, 10).map((s) => line(s, 40));
  const links = Array.isArray(args.photos) ? args.photos.slice(0, MAX_REFS) : [];
  let subject = '';
  if (productId !== null) { const { data: p } = await deps.db.from('products').select('id, name').eq('id', productId).maybeSingle(); if (!isObj(p)) return json(404, { error: 'not_found' }); subject = String(p.name ?? ''); }
  // the photos: the member's own, the ticked ones of the site, else the product's main one
  const refs: Ref[] = []; const st = stamp(deps);
  if (args.image != null) {
    const im = args.image; if (!isObj(im) || !['image/jpeg', 'image/png', 'image/webp'].includes(im.media_type) || typeof im.data !== 'string' || im.data.length > 2_000_000 || !/^[A-Za-z0-9+/]+=*$/.test(im.data)) return bad('image');
    refs.push(await storedPhoto(deps, who.uid, { media_type: im.media_type, data: im.data }, st));
  } else if (links.length) { for (const l of links) { const r = await sitePhoto(deps, l); if (!r) return bad('photos'); refs.push(r); } }
  else if (productId !== null && args.source !== 'text') { const r = await productPhoto(deps, productId); if (r) refs.push(r); }
  if (!refs.length && (category || sizes.length || editWords || args.source === 'image')) return bad('image');
  const style = styleOf((await settingsOf(deps)).rules, 'products', null); const aspect = aspectOf(size);
  const shots: { key: string; name: string; prompt: string; aspect: string; count: number; negative?: string }[] = [];
  if (category) {
    const { data: rows } = await deps.db.from('shot_prompts').select('category, shot, name, prompt, negative').eq('category', category).order('shot');
    const list = (Array.isArray(rows) ? rows : []).filter((r: Json) => Number(r.shot) >= 1 && Number(r.shot) <= 3); if (!list.length) return bad('category');
    for (const r of list) shots.push({ key: 'cat' + r.shot, name: line(String(r.name ?? ''), 120), prompt: String(r.prompt) + ' ' + FRAME_NOTE, aspect, count, ...(r.negative ? { negative: String(r.negative) } : {}) });
  }
  if (sizes.length) { const p = shapePrompt('size', subject, notes, { sizes }); if (!p) return bad('sizes'); shots.push({ key: 'size', name: 'صورة المقاس', prompt: p, aspect, count }); }
  if (shape) shots.push({ key: 'shape', name: ({ studio: 'استوديو', home: 'في البيت', detail: 'تفاصيل', hand: 'إيد الصانع' } as Record<string, string>)[shape], prompt: shapePrompt(shape, subject, notes) + style, aspect, count });
  if (words) shots.push({ key: 'words', name: 'برومبت مكتوب', prompt: shapePrompt('custom', subject, words) + style, aspect, count });
  if (editWords) shots.push({ key: 'edit', name: 'تعديل', prompt: editPrompt('instruction', editWords), aspect, count });
  if (!shots.length) return bad('shots');
  let token: string; try { token = await accessToken(deps); } catch (e) { return bridgeFail(e); }
  try {
    const ids: string[] = [];
    for (const [i, ref] of refs.entries()) {
      const name = 'tool-ref-' + (i + 1) + '.' + extOf(ref.mime); let id: string | null = null;
      if (ref.url) { try { id = uploadedId(await bridge.callTool(token, 'creations_upload_image', { url: ref.url, fileName: name, folderReference: projectRef(deps.env) })); } catch (e) { if (!(e instanceof BridgeError) || e.kind !== 'mcp_error') throw e; } }
      if (!id) id = await bridgeUploadBytes(deps, token, ref.bytes, ref.mime, name);
      if (!REF.test(id)) throw new BridgeError('mcp_error', null, 'no identifier');
      ids.push(id);
    }
    const cfg = await magnificSettings(deps); const hadSpace = typeof cfg.space_id === 'string' && NODE_ID.test(cfg.space_id);
    const { spaceId, spaceUrl } = await ensureSpace(deps, token, cfg);
    let pageId = hadSpace && typeof cfg.tool_page === 'string' && cfg.tool_page ? cfg.tool_page : null;
    if (!pageId) { pageId = await makePage(deps, token, spaceId, TOOL_PAGE_NAME); await saveMagnificSettings(deps, { tool_page: pageId }); }
    const label = line(subject || words || 'صورة', 80);
    const plan = campaignFlowNodes({ title: label + ' · ' + deps.now().slice(0, 10), targets: shots.map((x) => ({ ...x, refs: ids })) });
    const idOf = await createNodes(deps, token, spaceId, pageId, plan.nodes as PlanNode[]);
    await connectNodes(deps, token, spaceId, pageId, plan.connections as PlanLink[], idOf);
    const base = String(spaceUrl ?? ''); const url = base ? base + (base.includes('?') ? '&' : '?') + 'focusNode=' + encodeURIComponent(String(idOf.panel)) : null;
    const rec = { space_id: spaceId, url, page_id: pageId, label, product_id: productId, size, outs: plan.gens.map((g: Json) => idOf[g.out]), seen: [], made_at: deps.now() };
    const latest = await magnificSettings(deps);
    await saveMagnificSettings(deps, { tool: { ...toolFlows(latest), [who.uid]: rec } });
    return json(200, { result: 'ok', url, label, product_id: productId, size, shots: shots.length, images: shots.length * count, made_at: rec.made_at });
  } catch (e) { return bridgeFail(e); }
}
async function bridgeToolLast(deps: Deps, who: Who) {
  if (!who.add && !who.edit) return json(401, { error: 'unauthorized' });
  const rec = toolFlows(await magnificSettings(deps))[who.uid];
  return json(200, { result: 'ok', flow: isObj(rec) ? { url: rec.url ?? null, label: rec.label ?? '', product_id: rec.product_id ?? null, size: rec.size ?? null, shots: Array.isArray(rec.outs) ? rec.outs.length : 0, made_at: rec.made_at ?? null } : null });
}
async function bridgeToolFetch(deps: Deps, who: Who) {
  if (!who.add && !who.edit) return json(401, { error: 'unauthorized' });
  const bridge = deps.bridge; if (!bridge) return json(503, { error: 'not_configured', configured: false });
  const cfg = await magnificSettings(deps); const rec = toolFlows(cfg)[who.uid];
  const outs: string[] = isObj(rec) && rec.space_id === cfg.space_id && Array.isArray(rec.outs) ? rec.outs.filter((x: unknown): x is string => typeof x === 'string' && NODE_ID.test(x)) : [];
  if (!outs.length) return json(409, { error: 'no_flow' });
  let token: string; try { token = await accessToken(deps); } catch (e) { return bridgeFail(e); }
  try {
    const nodeData = nodeDataOf(await bridge.callTool(token, 'spaces_get_nodes', { spaceId: rec.space_id, nodeIds: outs }));
    const seen = new Set<string>(Array.isArray(rec.seen) ? rec.seen : []);
    const all = [...new Set(outs.flatMap((o) => listIdsOf(nodeData, o)))].filter((id) => !seen.has(id)); const fresh = all.slice(0, MAX_TOOL_RESULTS);
    const same = { product_id: rec.product_id ?? null, label: rec.label ?? '', size: rec.size ?? null, bucket: TOOL_BUCKET };
    if (!fresh.length) return json(200, { result: 'ok', ...same, found: 0, paths: [], failed: 0, left: 0 });
    const urls = urlsById(await bridge.callTool(token, 'creations_get', { identifiers: fresh })) as Record<string, string>;
    const st = stamp(deps); const paths: string[] = []; let failed = 0;
    for (const [i, id] of fresh.entries()) {
      const img = await importOne(deps, urls[id]); const up = img ? await upload(deps.db, TOOL_BUCKET, toolPath(who.uid, st, i + 1, extOf(img.mime)), img) : null;
      if (up) { paths.push(up.path); seen.add(id); } else failed += 1; // a result that did not come down is asked again next time
    }
    if (paths.length) {
      await deps.db.from('ai_runs').insert({ created_by: who.uid, action: 'image', source: 'import', label: line('نتائج Magnific — ' + String(rec.label ?? ''), 200), product_id: rec.product_id ?? null, model: null, status: 'ok', error: null, credits: 0, cost_usd: 0, output: { paths, bucket: TOOL_BUCKET, failed } });
      const now = await magnificSettings(deps); const cur = toolFlows(now)[who.uid];
      if (isObj(cur) && cur.made_at === rec.made_at) await saveMagnificSettings(deps, { tool: { ...toolFlows(now), [who.uid]: { ...cur, seen: [...seen].slice(-MAX_FLOW_SEEN) } } });
    }
    return json(200, { result: 'ok', ...same, found: fresh.length, paths, failed, left: all.length - fresh.length });
  } catch (e) { return bridgeFail(e); }
}

// ---------------------------------------------------------------- phase ي2 / ي3: the campaign's image tools (posts and carousels)
// (Safwat 6 Dec — «نفس المنطق بتاع الفيديوهات يتطبق علي فلو توليد البوستات و توليد الكاروسيل — ك فلو و ك ادوات … و تجيب كل الموديلز
// المتاحة فعلاً»; docs/superpowers/plans/2026-12-06-campaign-media-pass.md). A post / carousel piece (or its media type) names its tool
// and model (IBImageTools.pickOf — the shared catalog): Magnific's linked account (its live images_models_list — images_generate on the
// bridge, priced by simulate_cost, on its own monthly cap — image_caps.magnific), the Space (made there — never «ولّد»),
// Higgsfield's API (its image workflows by endpoint id — USD on its own cap, image_caps.higgsfield), OpenAI / Gemini directly (USD on
// the AI budget). An old campaign (no tool) = its settings provider as before. A generation the tool has not finished within the
// request's time stays its run's (ai_runs pending, the tool's reference in output) and campaign_fetch takes it on.
const IT = (globalThis as any).IBImageTools;
const IMG_LIVE_KEY = 'magnific_image_models';
const IMG_WAIT_ROUNDS = 4; // creations_wait 20 s a round / Higgsfield polled every 5 s for 80 s — under the function's 150 s
const HF_IMG_POLL_MS = 5000;
// security review (ي2): Higgsfield says no price for an image before it is made (its /estimate is not documented for images) — the
// run holds this much on its monthly cap instead of nothing, so the cap still stops the spend (the highest list price among its image
// workflows on its pricing page is under it)
const HF_IMG_RESERVE_USD = 0.3;
// the campaign images' own monthly caps (Safwat 7 Dec — «حل المشاكل اللي انت قولت عليها»: an image month never stops a video and the
// other way round): settings «ai».image_caps { magnific: credits, higgsfield: dollars } — the runs reserved on ai_video_credits_start
// (0187) under their own keys, so ai_video_credits_used('magnific') (the video's) never counts an image
const IMG_CAP_KEY: Record<string, string> = { magnific: 'magnific_img', higgsfield: 'higgsfield_img' };
const imgCapOf = (cfg: ImgCfg, tool: string): number | null => {
  const c = isObj(cfg.ai) && isObj(cfg.ai.image_caps) ? Number(cfg.ai.image_caps[tool]) : NaN; if (!Number.isFinite(c) || c < 0) return null;
  return tool === 'higgsfield' ? Math.round(c * 100) : Number.isInteger(c) ? c : null;
};
async function imgCapLine(deps: Deps, cfg: ImgCfg, tool: string): Promise<Json> {
  const { data } = await deps.db.rpc('ai_video_credits_used', { p_tool: IMG_CAP_KEY[tool] }); const cap = imgCapOf(cfg, tool); const used = Number(data) || 0;
  return tool === 'higgsfield' ? { cap: cap == null ? null : cap / 100, used: used / 100, unit: 'usd' } : { cap, used };
}
async function magnificImageLive(deps: Deps, fresh = false): Promise<Json[]> {
  let kept: Json | null = null;
  try { const { data } = await deps.db.from('sync_state').select('value').eq('key', IMG_LIVE_KEY).maybeSingle(); kept = isObj(data) && isObj(data.value) ? data.value : null; } catch { kept = null; }
  const keptModels: Json[] = kept && Array.isArray(kept.models) ? kept.models : [];
  const at = kept && typeof kept.at === 'string' ? kept.at : null; const nowMs = Date.parse(deps.now());
  const age = at ? nowMs - Date.parse(at) : Infinity; const tried = kept && typeof kept.tried === 'string' ? nowMs - Date.parse(kept.tried) : Infinity;
  if (!fresh && keptModels.length && age < MG_LIVE_MS) return keptModels;
  if (!fresh && tried < MG_RETRY_MS) return keptModels;
  if (!deps.bridge) return keptModels;
  let tokens: Tokens | null = null; try { tokens = await tokensOf(deps); } catch { tokens = null; }
  if (!tokens) return keptModels;
  const missed = async () => { const now = deps.now(); try { await deps.db.from('sync_state').upsert({ key: IMG_LIVE_KEY, value: { at, models: keptModels, tried: now, ...(kept && isObj(kept.first) ? { first: kept.first } : {}) }, updated_at: now }, { onConflict: 'key' }); } catch { /* the next request */ } return keptModels; };
  try {
    const token = await accessToken(deps);
    const raw = await deps.bridge.callTool(token, 'images_models_list', {}, { raw: true }) as Json;
    const data = isObj(raw) && isObj(raw.structuredContent) ? raw.structuredContent
      : (() => { const t = (isObj(raw) && Array.isArray(raw.content) ? raw.content : []).filter((c: Json) => isObj(c) && c.type === 'text' && typeof c.text === 'string').map((c: Json) => c.text).join('\n'); try { return JSON.parse(t); } catch { return parseToon(t); } })();
    const list = (isObj(data) && Array.isArray(data.models) ? data.models : Array.isArray(data) ? data : []).map((x: Json) => IT.imageModelOf(x)).filter(Boolean);
    if (!list.length) return await missed();
    const now = deps.now();
    await deps.db.from('sync_state').upsert({ key: IMG_LIVE_KEY, value: { at: now, models: list, first: seenWith(kept ? kept.first : null, list.map((m: Json) => m.id), now) }, updated_at: now }, { onConflict: 'key' }); // decision 1: the day each model was first seen
    await accountState(deps, await accountCredits(deps, token)); // decision 12: the day's read says the account's credits too
    return list;
  } catch (e) { console.error('magnific images_models_list', e instanceof BridgeError ? e.kind : 'failed'); return await missed(); }
}
let imgLiveModels: Json[] = [];
async function imageLiveCatalog(deps: Deps, fresh = false) { const L = await magnificImageLive(deps, fresh); imgLiveModels = IT.setLive('magnific', L) ? L : []; }
// ---- 2026-12-23-ai-models-live.md decision 6 (Safwat 23 Dec — «لو موديل جديد نزل مبيظهرش عندي»): Higgsfield's catalog of today — its
// documentation (docs.higgsfield.ai/llms-full.txt, every model's page with its JSON schema) read a day like Magnific's lists (sync_state
// «higgsfield_models», an hour's wait after a failed read), our rows on today's endpoints and the new ones built from their schema, set on
// both shared catalogs (IBImageTools / IBVideoTools .setLive('higgsfield', …)). The rows we wrote by hand are the catalogs' own — taken
// once, before any reading is set on them (hfKnown)
const HF_LIVE_KEY = 'higgsfield_models';
let hfKnown: Json | null = null;
let hfLive: Json | null = null;
async function higgsfieldLive(deps: Deps, fresh = false): Promise<Json | null> {
  let kept: Json | null = null;
  try { const { data } = await deps.db.from('sync_state').select('value').eq('key', HF_LIVE_KEY).maybeSingle(); kept = isObj(data) && isObj(data.value) ? data.value : null; } catch { kept = null; }
  const ok = kept && isObj(kept.image) && isObj(kept.video) ? kept : null;
  const at = ok && typeof ok.at === 'string' ? ok.at : null; const nowMs = Date.parse(deps.now());
  const age = at ? nowMs - Date.parse(at) : Infinity; const tried = kept && typeof kept.tried === 'string' ? nowMs - Date.parse(kept.tried) : Infinity;
  if (!fresh && ok && age < MG_LIVE_MS) return ok;
  if (!fresh && tried < MG_RETRY_MS) return ok;
  if (!deps.docs) return ok;
  const missed = async () => { const now = deps.now(); try { await deps.db.from('sync_state').upsert({ key: HF_LIVE_KEY, value: { ...(ok ?? {}), tried: now }, updated_at: now }, { onConflict: 'key' }); } catch { /* the next request */ } return ok; };
  let text: string | null = null; try { text = await deps.docs(); } catch { text = null; }
  const L = text ? hfLiveOf(hfParseDocs(text), hfKnown) : null;
  if (!L) { console.error('higgsfield catalog', text ? 'shape' : 'read'); return await missed(); }
  const now = deps.now();
  const value = { at: now, image: L.image, video: L.video, first: seenWith(ok ? ok.first : null, L.video.ids, now) };
  try { await deps.db.from('sync_state').upsert({ key: HF_LIVE_KEY, value, updated_at: now }, { onConflict: 'key' }); } catch { /* used for this request all the same */ }
  return value;
}
async function hfLiveCatalog(deps: Deps, fresh = false) {
  hfKnown ??= { image: IT.tool('higgsfield').models.map((m: Json) => m.id), video: [...new Set(VT.tool('higgsfield').models.map((m: Json) => m.ep))] };
  const r = await higgsfieldLive(deps, fresh);
  const okI = IT.setLive('higgsfield', r ? r.image : null); const okV = VT.setLive('higgsfield', r ? r.video : null);
  hfLive = r && (okI || okV) ? r : null;
}
/** security review (2026-12-23): a Higgsfield image model whose page we read by hand (its price under the reserve) — not one added from
 *  the catalog of the day. Before any reading every model is one of ours. */
const hfImgKnown = (id: string) => !hfKnown || (hfKnown.image as string[]).includes(id);
/** decision 1: the models first seen this week, by platform (their endpoint / slug — the page marks «جديد»). */
async function newsFor(deps: Deps, keys: Record<string, string>): Promise<Json> {
  const out: Json = {}; const now = deps.now();
  try {
    const { data } = await deps.db.from('sync_state').select('key, value').in('key', Object.values(keys));
    for (const [tool, key] of Object.entries(keys)) { const row = (Array.isArray(data) ? data : []).find((r: Json) => r.key === key); out[tool] = newsOf(isObj(row) && isObj(row.value) ? row.value.first : null, now); }
  } catch { /* none */ }
  return out;
}
/** Higgsfield's catalog as the page sets it on its own copy (IBImageTools / IBVideoTools .setLive('higgsfield', …)). */
const hfLiveOut = (kind: 'image' | 'video') => (hfLive && isObj(hfLive[kind]) ? { at: hfLive.at, ids: hfLive[kind].ids, add: hfLive[kind].add } : null);
// the admin's default for new campaigns (settings «ai».image_campaign — the settings' «الصور» tab)
const imageDefault = (cfg: ImgCfg) => ({ post: IT.defaultOf(isObj(cfg.ai) ? cfg.ai.image_campaign : null, 'post'), carousel: IT.defaultOf(isObj(cfg.ai) ? cfg.ai.image_campaign : null, 'carousel') });
// 2026-12-23-ai-models-live.md decision 8: the products pages' default platform and model (settings «ai».image_products — the admin's, from
// the settings' «الصور» tab) read against the catalog: a platform it knows (never the Space), its model only while the platform has it
const productsDefault = (cfg: ImgCfg): Json | null => {
  const d = isObj(cfg.ai) && isObj(cfg.ai.image_products) ? cfg.ai.image_products : null;
  if (!d || typeof d.tool !== 'string' || d.tool === 'space' || !IT.tool(d.tool)) return null;
  return { tool: d.tool, model: typeof d.model === 'string' && IT.modelsOf(d.tool).some((m: Json) => m.id === d.model) ? d.model : null };
};
async function imageLinked(deps: Deps): Promise<string[]> {
  const linked: string[] = []; let tokens: Tokens | null = null; try { tokens = await tokensOf(deps); } catch { tokens = null; }
  if (tokens) linked.push('magnific', 'space');
  if (hfOn(deps)) linked.push('higgsfield');
  if (deps.env.MAGNIFIC_API_KEY?.trim()) linked.push('magnific_api'); // decision 3: the API key (gone while paused — app_secret_env)
  if (deps.env.OPENAI_API_KEY?.trim()) linked.push('openai');
  if (deps.env.GEMINI_API_KEY?.trim()) linked.push('gemini');
  if (deps.env.CLOUDFLARE_API_TOKEN?.trim()) linked.push('cloudflare'); // images-01: the free image engine, from its card
  return linked;
}
// the tools a campaign can make its images with — linked and not paused (names, never a key), the default, the caps, Magnific's live list
// — and an editor of «تخيّل» (its «الصور والتكلفة» — 2026-12-23-imagine.md decision 35): the tools and their lists only, no month's spending and no default
async function imageTools(deps: Deps, who: Who) {
  const team = who.mkt || who.add || who.edit; // decision 5: the products pages pick too
  if (!team && !(await who.imagine())) return json(401, { error: 'unauthorized' });
  const cfg = await settingsOf(deps); const linked = await imageLinked(deps);
  const caps: Json | null = team ? { magnific: await imgCapLine(deps, cfg, 'magnific'), higgsfield: await imgCapLine(deps, cfg, 'higgsfield') } : null;
  const hf = hfLiveOut('image');
  return json(200, { result: 'ok', linked, def: team ? imageDefault(cfg) : null, caps, paused: await pausedLinks(deps), live: imgLiveModels.length || hf ? { ...(imgLiveModels.length ? { magnific: imgLiveModels } : {}), ...(hf ? { higgsfield: hf } : {}) } : null,
    news: await newsFor(deps, { magnific: IMG_LIVE_KEY, higgsfield: HF_LIVE_KEY }), low: await lowList(deps), pdef: team ? productsDefault(cfg) : null });
}
// a campaign image's pick and what it is made from — the piece (or the media type) names a tool of the catalog; null = an old campaign
type IPick = { tool: string; model: string; res: string | null; type: string };
// 2026-12-23-ai-models-live.md decision 5 (the one picker — «خليني اختار الموقع و الاداة»): the platform and model a products page (or
// any page outside a campaign) sends — a tool of the catalog (never the Space — made on Magnific's site) and one of its models as the
// catalog holds it now (a model gone from it = 409 model_gone, never another in its place); null = no pick (the old path)
function catalogPickOf(args: Json): { pick: IPick } | { error: Response } | null {
  if (args.tool == null) return null;
  const tool = typeof args.tool === 'string' && IT.tool(args.tool) && args.tool !== 'space' ? args.tool : null;
  if (!tool) return { error: json(400, { error: 'bad_request', field: 'tool' }) };
  const mid = typeof args.model === 'string' ? args.model : '';
  if (!IT.modelsOf(tool).some((x: Json) => x.id === mid)) return { error: goneRes(tool) };
  return { pick: { tool, model: mid, res: IT.resOf(tool, mid, typeof args.res === 'string' ? args.res : '2k'), type: 'ref' } };
}
// decision 2: the price of one image on the picked platform and model before «ولّد» — any page (the size and how many reference images
// it sends: the price counts them); the platform's own number (Magnific's simulate_cost, Higgsfield's estimate), the API key's our
// estimate (`est`), OpenAI / Gemini their fixed $
const SIZE_RE = /^(\d{2,5})x(\d{2,5})$/;
async function imagePrice(deps: Deps, who: Who, args: Json) {
  if (!who.add && !who.edit && !who.mkt) return json(401, { error: 'unauthorized' });
  const cp = catalogPickOf(args); if (!cp) return json(400, { error: 'bad_request', field: 'tool' }); if ('error' in cp) return cp.error;
  const size = typeof args.size === 'string' && SIZE_RE.test(args.size) ? args.size : '1080x1080';
  const n = Number.isInteger(args.refs) && args.refs >= 0 && args.refs <= 16 ? args.refs : 0;
  return await pickQuote(deps, await settingsOf(deps), cp.pick, size, async () => n, null, n);
}
// decision 5: an image a page's platform had not finished within its request (pending) — its run asked again; the member's own run of a
// products page: its file goes where the server put it when it went pending — the member's own folder of the images tool, or a studio
// batch's made slot. A run held on a platform's credits cap is written with source «video» (ai_video_credits_start — 0187), so the run
// is told by the bucket and path the server wrote (members never write ai_runs), never by its source
const FETCH_PATH: Record<string, (uid: string, p: string) => boolean> = {
  [TOOL_BUCKET]: (uid, p) => p.startsWith(uid + '/') && /^[0-9a-f-]{36}\/[A-Za-z0-9._-]+$/.test(p),
  [STUDIO_BUCKET]: (_uid, p) => /^[0-9a-f-]{36}\/gen-[A-Za-z0-9._-]+$/.test(p),
  [MKT_BUCKET]: (uid, p) => agentImagePathOk(uid, p), // the designer's picture (decision 5) — its own chat's folder
};
async function imageFetch(deps0: Deps, who: Who, args: Json) {
  let deps = deps0;
  if (!who.add && !who.edit && !who.mkt) return json(401, { error: 'unauthorized' });
  const id = Number(args.run_id); if (!Number.isInteger(id) || id <= 0) return json(400, { error: 'bad_request', field: 'run_id' });
  const { data: r } = await deps.db.from('ai_runs').select('id, created_by, status, output, credits, cost_usd, model, tool').eq('id', id).maybeSingle();
  const o: Json | null = isObj(r) && isObj(r.output) ? r.output : null;
  const kept = o ? (typeof o.path === 'string' ? o.path : Array.isArray(o.paths) && typeof o.paths[0] === 'string' ? o.paths[0] : null) : null;
  const bucket = o && typeof o.bucket === 'string' ? o.bucket : null;
  if (!isObj(r) || !o || r.created_by !== who.uid || !kept || !bucket || !FETCH_PATH[bucket] || !FETCH_PATH[bucket](who.uid, kept)) return json(404, { error: 'not_found' });
  // the designer's picture: a member the designer works with, his chat still there; the products' images: the products pages
  const agent = bucket === MKT_BUCKET; const chatId = agent ? kept.split('/')[2] : null;
  if (agent ? !(who.mkt && await who.agent('designer')) : !who.add && !who.edit) return json(401, { error: 'unauthorized' });
  if (agent && !(await designerChat(deps, who, chatId!))) return json(404, { error: 'not_found' });
  const path = typeof o.path === 'string' ? o.path : null; const ref = typeof o.ref === 'string' ? o.ref : null;
  if (r.status !== 'pending' || !path || !ref) return json(409, { error: 'closed', status: r.status, path: Array.isArray(o.paths) ? o.paths[0] : null });
  const row = { credits: r.credits, cost_usd: r.cost_usd, model: r.model, tool: r.tool };
  if (o.test === true) deps = testDeps(deps0);
  let res: Response;
  if (o.provider === 'magnific') { if (!deps.bridge) return json(503, { error: 'not_configured' }); let token: string; try { token = await accessToken(deps); } catch (e) { return bridgeFail(e); } try { res = await mgImageWait(deps, token, id, ref, path, row, bucket); } catch (e) { return bridgeFail(e); } }
  else if (o.provider === 'higgsfield') { if (!hfOn(deps)) return json(503, { error: 'not_configured', provider: 'higgsfield' }); try { res = await hfImageWait(deps, id, ref, path, row, bucket); } catch (e) { return hfQuoteFail(e); } }
  else return json(409, { error: 'closed' });
  if (!agent || res.status !== 200) return res;
  const body = await res.json(); if (body.result !== 'ok') return json(200, body);
  return await agentTurn(deps, chatId!, body); // the late picture in his chat once — the run is closed now (a second fetch = 409 closed)
}
// ---- 2026-12-23-ai-models-live.md decisions 2 and 7 (Safwat — «الكريديت اللي هياخدها الموديل فعلا مش مكتوب»): the price next to every model
// of the menus, asked of the platform itself — Magnific's simulate_cost, Higgsfield's estimate (reads, never a charge): one image at the
// default size (1080×1080, the quality nearest 2k), or a second of video (a 5 s clip — the model's nearest length — at 720p, silent: the
// least the model takes, «من»). Kept a day for everyone (sync_state «model_prices» — figures only); a few each call within a time
// budget, the page asking again while `more`. A model the platform will not price = none for the day; the link or the platform down =
// the call stops there (nothing kept for it)
const PRICE_KEY = 'model_prices'; const PRICE_BATCH = 10; const PRICE_BUDGET_MS = 8000; const PRICE_SECS = 5; const PRICE_SIZE = '1080x1080';
const HF_PH = { img: 'https://d8j0ntlcm91z4.cloudfront.net/edit.png', vid: 'https://d8j0ntlcm91z4.cloudfront.net/ref.mp4' }; // placeholders (only their count reaches a price)
const PRICE_WAYS = ['image', 'text', 'refimg', 'firstlast', 'ref', 'motion', 'edit']; // a video model priced in the first of its ways it can be
type PriceRow = { v: number | null; at: string; u?: boolean };
class PriceStop extends Error {}
// one model's price: { v } (null = the platform gives none), u = Higgsfield's reserve for a row of ours it would not price
async function priceOne(deps: Deps, token: string, kind: string, tool: string, m: Json): Promise<{ v: number | null; u?: boolean }> {
  const stop = (e: unknown) => { if ((e instanceof BridgeError && (e.kind === 'not_linked' || e.kind === 'busy')) || (e instanceof ProviderError && (e.kind === 'busy' || e.kind === 'not_configured' || e.detail === 'balance'))) throw new PriceStop(); return null; };
  if (kind === 'image') {
    const pick: IPick = { tool, model: m.id, res: IT.resOf(tool, m.id, '2k'), type: 'ref' };
    if (tool === 'magnific') {
      try {
        const d = await deps.bridge!.callTool(token, 'simulate_cost', { tool: 'images_generate', arguments: mgImageArgs(pick, 'quote', PRICE_SIZE, [], null, null) }) as Json;
        const pay = isObj(d) && isObj(d.payment) ? Number(d.payment.userPayableCredits) : NaN; const c = Number.isFinite(pay) ? pay : isObj(d) ? Number(d.credits) : NaN;
        return { v: Number.isFinite(c) && c >= 0 ? Math.ceil(c) : null };
      } catch (e) { return { v: stop(e) }; }
    }
    const need = Number(isObj(m.hf) ? m.hf.need : 0) || 0;
    const body = hfImageInput(pick, 'quote', PRICE_SIZE, Array.from({ length: need }, () => HF_PH.img), null);
    let usd: number | null = null; if (body) { try { usd = await deps.higgsfield!.estimate(m.id, body); } catch (e) { usd = stop(e); } }
    if (usd == null) return hfImgKnown(m.id) ? { v: HF_IMG_RESERVE_USD, u: true } : { v: null }; // the hand-read rows' reserve (said «لحد»)
    return { v: Math.round(usd * 1000) / 1000 };
  }
  if (isObj(m.clip) && m.clip.source) return { v: null }; // a source-video model's price is its video's length
  const d = VT.clipSeconds(tool, m.id, PRICE_SECS);
  for (const way of PRICE_WAYS.filter((w) => VT.supports(tool, m.id, w))) {
    if (tool === 'magnific') {
      const a = mgArgs({ spec: m, way, size: '9:16', quality: '720p', scene: { d }, piece: {}, w: {}, notes: '', keys: { start: MG_PH.start, end: MG_PH.end, video: MG_PH.video, refs: [{ type: 'image', url: 'ibtekrQuoteRef0' }] }, folder: null, sound: false });
      if (!a) continue;
      try { return { v: Math.round((await mgPrice(deps, token, a)) / (Number(a.duration) || d) * 10) / 10 }; } catch (e) { return { v: stop(e) }; }
    }
    const body = higgsfieldInput(m, { way, prompt: 'price', image: HF_PH.img, end: HF_PH.img, refs: [HF_PH.img], video: HF_PH.vid, seconds: d, quality: '720p', shape: '9:16', audio: false } as never);
    if (!body) continue;
    try { const usd = await deps.higgsfield!.estimate(VT.endpoint(m), body); return { v: Number.isFinite(usd) && usd >= 0 ? Math.round(usd / (Number(body.duration) || d) * 1000) / 1000 : null }; } catch (e) { return { v: stop(e) }; }
  }
  return { v: null };
}
async function modelPrices(deps: Deps, who: Who, args: Json) {
  const kind = args.kind === 'image' || args.kind === 'video' ? args.kind : null; if (!kind) return json(400, { error: 'bad_request', field: 'kind' });
  if (kind === 'video' ? !who.mkt : !(who.add || who.edit || who.mkt || await who.imagine())) return json(401, { error: 'unauthorized' });
  const tool = args.tool === 'magnific' || args.tool === 'higgsfield' ? args.tool : null; if (!tool) return json(400, { error: 'bad_request', field: 'tool' });
  const models: Json[] = kind === 'image' ? IT.modelsOf(tool) : (VT.tool(tool)?.models ?? []);
  let token = '';
  if (tool === 'magnific') { if (!deps.bridge) return json(503, { error: 'not_configured', configured: false }); try { token = await accessToken(deps); } catch (e) { return bridgeFail(e); } }
  else if (!hfOn(deps)) return json(503, { error: 'not_configured', configured: false, provider: 'higgsfield' });
  const slot = kind + ':' + tool; const nowMs = Date.parse(deps.now());
  const read = async (): Promise<Json> => { try { const { data } = await deps.db.from('sync_state').select('value').eq('key', PRICE_KEY).maybeSingle(); return isObj(data) && isObj(data.value) ? data.value : {}; } catch { return {}; } };
  const all = await read(); const out: Record<string, PriceRow> = { ...(isObj(all[slot]) ? all[slot] : {}) };
  const fresh = (id: string) => { const r = out[id]; return isObj(r) && typeof r.at === 'string' && nowMs - Date.parse(r.at) < MG_LIVE_MS; };
  const started = Date.now(); const got: Record<string, PriceRow> = {}; let stopped = false;
  for (const m of models.filter((x) => !fresh(x.id)).slice(0, PRICE_BATCH)) {
    if (Date.now() - started > PRICE_BUDGET_MS) break;
    try { got[m.id] = { ...(await priceOne(deps, token, kind, tool, m)), at: deps.now() }; out[m.id] = got[m.id]; }
    catch (e) { if (e instanceof PriceStop) { stopped = true; break; } throw e; }
  }
  if (Object.keys(got).length) {
    const latest = await read(); const now = deps.now();
    try { await deps.db.from('sync_state').upsert({ key: PRICE_KEY, value: { ...latest, [slot]: { ...(isObj(latest[slot]) ? latest[slot] : {}), ...got } }, updated_at: now }, { onConflict: 'key' }); } catch { /* asked again next time */ }
  } else if (stopped) return json(429, { error: 'busy', provider: tool }); // the platform down before any price: nothing to say yet
  const prices: Json = {}; const upto: string[] = []; const none: string[] = [];
  for (const m of models) { if (!fresh(m.id)) continue; const r = out[m.id]; if (r.v == null) none.push(m.id); else { prices[m.id] = r.v; if (r.u) upto.push(m.id); } }
  return json(200, { result: 'ok', kind, tool, unit: tool === 'magnific' ? 'credits' : 'usd', per: kind === 'image' ? 'image' : 'second', prices, upto, none, more: !stopped && models.some((m) => !fresh(m.id)) });
}
// a piece's image size — a video's is its ratio, its frames are drawn at the page's W.videoImgSize
const VIDEO_FRAME: Record<string, string> = { '9:16': '1080x1920', '1:1': '1080x1080', '4:5': '1080x1350', '16:9': '1600x900' };
const frameSizeOf = (t: Json): string => (t.kind === 'فيديو' ? VIDEO_FRAME[String(t.size)] ?? VIDEO_FRAME['9:16'] : String(t.size || DEFAULT_SIZE));
// Safwat 12 Dec (the flows' test on the live site): a post / carousel piece whose model the tool's list does not hold now (Magnific's live
// list not read, a model gone) is refused — 409 model_gone — never made on another model of the tool in its place (a cover's «تعديل»
// went out on the list's first model that way). A video's frames keep their own rule (framePickOf — a model of the tool that takes references).
function pickGone(t: Json): string | null {
  if (t.kind === 'فيديو') return null;
  const p: Json = isObj(t.piece) ? t.piece : {}; const md: Json = isObj(t.media) ? t.media : {};
  const tid = IT.tool(p.tool) ? p.tool : IT.tool(md.tool) ? md.tool : null; if (!tid) return null;
  const mid = IT.tool(p.tool) ? p.model : md.model;
  return typeof mid === 'string' && mid !== '' && !IT.modelsOf(tid).some((x: Json) => x.id === mid) ? tid : null;
}
const goneRes = (tool: string) => json(409, { error: 'model_gone', tool });
// Safwat 27 Dec («الموديل ده انا مخترتوش»): a video's frames with no model picked for them are refused — the page asks first
// and a picked one the tool's list does not hold now (or that takes no reference) = 409 model_gone — the page's state never names a
// model sent to a tool outside its catalog (security review 27 Dec)
const frameNeed = (pick: IPick | null) => {
  if (!pick) return null; if ((pick as Json).need) return json(409, { error: 'frame_model', tool: pick.tool });
  if (pick.type === 'ref' && pick.tool !== 'space' && (!IT.modelsOf(pick.tool).some((x: Json) => x.id === pick.model) || !IT.supports(pick.tool, pick.model, 'ref'))) return goneRes(pick.tool);
  return null;
};
function imagePickOf(t: Json, cfg?: ImgCfg): IPick | null {
  // Safwat 7 Dec: a video's frames on the image side of its own video tool (IBImageTools.framePickOf) — the Space / an old tool = null
  if (t.kind === 'فيديو') { if (!cfg || !isObj(t.w)) return null; const vt = campaignTool(cfg, t.w, t.piece); const wm: Json = isObj(t.w.media) ? t.w.media : {}; return vt.own ? IT.framePickOf(vt.tool, wm.post ?? null, isObj(wm.video) ? wm.video.frame ?? null : null) : null; } // the campaign's own tool only (an old one keeps its path)
  const pk = IT.pickOf(t.piece, t.media); if (!pk || !pk.model) return null;
  const kind = t.kind === 'كاروسيل' ? 'carousel' : 'post';
  const type = IT.typeOf(kind, isObj(t.media) ? t.media.type : null);
  const mo = IT.modelFor(pk.tool, type, pk.model) ?? IT.model(pk.tool, pk.model);
  return { tool: pk.tool, model: mo.id, res: IT.resOf(pk.tool, mo.id, pk.res), type };
}
// phase ي3: a linked slide (carousel «سلايدات متصلة») takes the one before as its first reference — the cover for the first slide
function chainRef(t: Json): string | null {
  if (t.kind !== 'كاروسيل' || t.slideIndex == null) return null;
  const p: Json = t.piece; const prev = t.slideIndex === 0 ? p.img : Array.isArray(p.slides) && isObj(p.slides[t.slideIndex - 1]) ? p.slides[t.slideIndex - 1].img : null;
  return typeof prev === 'string' ? prev : null;
}
// Safwat 14 Dec (the real run: the headline cut mid-word between two slides, the product split in half): the model is told where the
// cuts fall, and the words and the product are kept whole inside the cover's slide — the leftmost part (the page cuts left to right,
// the first part the cover) — so no word reads broken whichever way a carousel is swiped
const PANO_NOTE = (n: number) => {
  const pct = (x: number) => Math.round(x * 10) / 10 + '%'; const cuts = Array.from({ length: n - 1 }, (_, i) => pct((i + 1) * 100 / n)).join(', ');
  return ` One wide seamless panorama made to be cut into ${n} equal side-by-side slides — the cuts at exactly ${cuts} of the width: the scene flows across the cuts with no frame, border or gap, and each part is still a good picture alone.`
    + ` The first slide is the leftmost ${pct(100 / n)} of the width (the carousel's cover): every word (the headline, the subheadline, the badge) sits fully inside it with a clear margin from its cut, and the product is shown whole inside it too.`
    + ' Nothing lies on a cut line — never a word, a letter or the product split between two slides; the other slides continue the place and the light around it, with no words.';
};
const CHAIN_NOTE = ' The first reference image is the previous slide of this carousel: keep its place, light, palette and product exactly and continue its story.';
const EDIT_NOTE = ' The reference image is the image being edited: change only what is asked above and keep everything else of it exactly the same — the product, the words, the layout, the colors and the framing.';
// an edit needs a model of the piece's tool that takes a reference: its own when it does, else the tool's first that does (null = none)
function editPickOf(pick: IPick): IPick | null {
  const own = IT.model(pick.tool, pick.model); if (own && own.refs > 0) return pick;
  const alt = IT.modelsFor(pick.tool, 'ref')[0]; if (!alt) return null;
  return { ...pick, model: alt.id, res: IT.resOf(pick.tool, alt.id, pick.res) };
}
const TEXT_NOTE = ' A designed social post: the Arabic words given above are written clearly and correctly in the image as the main element.';
// Magnific's arguments for images_generate (the account's model, its ratio and resolution, the references as creations)
function mgImageArgs(pick: IPick, prompt: string, size: string, refIds: string[], pano: number | null, folder: string | null): Json {
  const m = IT.model('magnific', pick.model);
  const ratio = pano ? IT.panoRatio('magnific', pick.model, size, pano) : IT.ratioOf('magnific', pick.model, size);
  const a: Json = { prompt: prompt.slice(0, 9500), mode: m.id, count: 1 };
  if (ratio) a.aspectRatio = ratio;
  if (pick.res && (m.res || []).includes(pick.res)) a.resolution = pick.res;
  if (refIds.length && m.refs > 0) a.references = refIds.slice(0, Math.min(12, m.refs)).map((id) => ({ type: 'image', identifier: id }));
  if (folder) a.folderReference = folder;
  return a;
}
// Higgsfield's input for an image workflow (its page's fields only — docs/superpowers/reference/higgsfield-image-models.json)
function hfImageInput(pick: IPick, prompt: string, size: string, urls: string[], pano: number | null): Json | null {
  const m = IT.model('higgsfield', pick.model); const S: Json = m.hf || {};
  const out: Json = { prompt: prompt.slice(0, 2500) };
  const ratio = pano ? IT.panoRatio('higgsfield', pick.model, size, pano) : IT.ratioOf('higgsfield', pick.model, size);
  if (ratio) out.aspect_ratio = ratio;
  if (pick.res && (m.res || []).includes(pick.res)) out.resolution = pick.res;
  if (S.q && (m.quality || []).length) out.quality = (m.quality as string[]).includes('high') ? 'high' : m.quality[m.quality.length - 1];
  const refs = urls.slice(0, Math.max(0, m.refs));
  if (S.img && refs.length) out[S.img] = S.list ? refs : refs[0];
  if (S.need && refs.length < S.need) return null;
  return out;
}
// the reference images of a campaign image as the tool takes them: Magnific creations / Higgsfield's own links (uploaded) — the chained
// slide's previous image first
// Safwat 12 Dec (the flows' test on the live site): the previous slide leads the references of «سلايدات متصلة» only — «منفصلة» took it
// too (each slide looked like the one before, and Magnific's price counted one reference more), with no word of it in the prompt
async function imageRefFiles(deps: Deps, cid: string, t: Json, inp: { refs: Ref[] }, type: string | null): Promise<Ref[]> {
  const chain = type === 'chain' ? chainRef(t) : null; const out: Ref[] = [];
  if (chain && campaignPathOk(cid, chain)) { const f = await download(deps.db, MKT_BUCKET, chain); if (f) out.push(f); }
  return out.concat(inp.refs).slice(0, 12);
}
async function imageQuote(deps: Deps, who: Who, args: Json) {
  if (!who.mkt) return json(401, { error: 'unauthorized' });
  const parsed = parseCampaign(args); if ('error' in parsed) return json(400, parsed);
  const req = parsed.req; const got = await campaignTargetOf(deps, req); if ('error' in got) return got.error;
  const t = got.t as Json; const cfg = await settingsOf(deps); const edit = args.edit === true;
  const gone = pickGone(t); if (gone) return goneRes(gone);
  const pick0 = imagePickOf(t, cfg); const need2 = frameNeed(pick0); if (need2) return need2; const pick = pick0 && edit && pick0.tool !== 'space' ? editPickOf(pick0) : pick0; // «تعديل»: the image its one reference
  if (!pick) return json(200, { result: 'ok', tool: null });
  const pano = !edit && args.pano === true && t.kind === 'كاروسيل' && pick.type === 'pano' ? 1 + (Array.isArray(t.piece.slides) ? t.piece.slides.length : 1) : null;
  const size = frameSizeOf(t);
  return await pickQuote(deps, cfg, pick, size, async () => (edit ? 1 : (await imageRefFiles(deps, req.campaignId, t, await campaignInputs(deps, req.campaignId, t), pick.type)).length), pano, edit ? 1 : 0);
}
// a tool's own price of one image before «ولّد» (never a number of ours for Magnific — simulate_cost; Higgsfield's estimate or its reserve)
async function pickQuote(deps: Deps, cfg: ImgCfg, pick: IPick, size: string, nOf: () => Promise<number>, pano: number | null, hfRefs: number): Promise<Response> {
  if (pick.tool === 'space') return json(200, { result: 'ok', tool: 'space', unit: 'free', amount: 0 });
  if (pick.tool === 'cloudflare') return json(200, { result: 'ok', tool: 'cloudflare', model: pick.model, unit: 'free', amount: 0, ...((await cfIsLow(deps)) ? { low: true } : {}) }); // the account's free neurons a day
  if (pick.tool === 'openai' || pick.tool === 'gemini') return json(200, { result: 'ok', tool: pick.tool, model: pick.model, unit: 'usd', amount: IT.model(pick.tool, pick.model).usd ?? null });
  // decision 3: the API key's four — our estimate of one image (the API answers no figure), on the images' monthly credits
  if (pick.tool === 'magnific_api') return json(200, { result: 'ok', tool: pick.tool, model: pick.model, unit: 'credits', amount: Number(IT.model(pick.tool, pick.model).credits) || null, est: true, ...((await apiIsLow(deps)) ? { low: true } : {}) });
  if (pick.tool === 'magnific') {
    if (!deps.bridge) return json(503, { error: 'not_configured', configured: false });
    let token: string; try { token = await accessToken(deps); } catch (e) { return bridgeFail(e); }
    const n = await nOf();
    const a = mgImageArgs(pick, 'quote', size, Array.from({ length: n }, (_, i) => MG_PH.start + i), pano, null);
    try {
      const d = await deps.bridge.callTool(token, 'simulate_cost', { tool: 'images_generate', arguments: a }) as Json;
      const pay = isObj(d) && isObj(d.payment) ? Number(d.payment.userPayableCredits) : NaN; const c = Number.isFinite(pay) ? pay : isObj(d) ? Number(d.credits) : NaN;
      if (!Number.isFinite(c) || c < 0) return json(502, { error: 'quote', provider: 'magnific' });
      return json(200, { result: 'ok', tool: 'magnific', model: pick.model, unit: 'credits', amount: Math.ceil(c), ...(await imgCapLine(deps, cfg, 'magnific')), ...((await accIsLow(deps)) ? { low: true } : {}) });
    } catch (e) { return bridgeFail(e); }
  }
  if (pick.tool === 'higgsfield') {
    if (!hfOn(deps)) return json(503, { error: 'not_configured', configured: false, provider: 'higgsfield' });
    const body = hfImageInput(pick, 'quote', size, Array.from({ length: hfRefs }, () => 'https://d8j0ntlcm91z4.cloudfront.net/edit.png'), pano); // the edit's one reference (only its count reaches the price)
    let amount: number | null = null;
    if (body) { try { amount = await deps.higgsfield!.estimate(pick.model, body); } catch { amount = null; } } // not documented for images: no price = the reserve, said so
    // security review (2026-12-23): the reserve is the hand-read rows' (their pages' prices under it) — a model added from the catalog that
    // Higgsfield gives no price for is never made, never held at a guess
    if (amount == null && !hfImgKnown(pick.model)) return json(502, { error: 'quote', provider: 'higgsfield', why: 'price' });
    const upto = amount == null;
    return json(200, { result: 'ok', tool: 'higgsfield', model: pick.model, unit: 'usd', amount: upto ? HF_IMG_RESERVE_USD : amount, ...(upto ? { upto: true } : {}), ...(await imgCapLine(deps, cfg, 'higgsfield')) });
  }
  return json(400, { error: 'bad_request', field: 'tool' });
}
// a finished image onto bucket marketing at the piece's path (gen-…) and the run closed
// (2026-12-23-imagine.md decision 24) `ref` = the tool's own number of a finished, paid image: when our storage does not take the file the
// run stays open with it — «هات الصورة» brings the same image again, nothing paid twice (three were lost on 24 Dec)
async function keepImage(deps: Deps, runId: number, img: { bytes: Uint8Array; mime: string }, path: string, row: Json, bucket = MKT_BUCKET, ref: { provider: string; ref: string } | null = null) {
  const s = await upload(deps.db, bucket, path, img);
  if (!s && ref) return await holdImage(deps, runId, ref, path, bucket);
  if (!s) { await finishRun(deps, runId, { ...row, status: 'error', error: 'ai_error' }); return json(502, { error: 'ai_error' }); }
  await finishRun(deps, runId, { ...row, status: 'ok', output: { paths: [s.path], bucket: s.bucket, provider: typeof row.tool === 'string' ? row.tool.replace(/_img$/, '') : null } });
  return json(200, { result: 'ok', bucket: s.bucket, path: s.path, paths: [s.path], credits: row.credits ?? 0, cost_usd: row.cost_usd ?? 0, run_id: runId });
}
// the run left open with the tool's reference: its image asked for again by the page (campaign_fetch / image_fetch / imagine_fetch)
const holdRef = (deps: Deps, runId: number, ref: { provider: string; ref: string }, path: string, bucket: string) =>
  deps.db.from('ai_runs').update({ output: { provider: ref.provider, ref: ref.ref, path, bucket, ...(deps.test ? { test: true } : {}) } }).eq('id', runId);
async function holdImage(deps: Deps, runId: number, ref: { provider: string; ref: string }, path: string, bucket: string) {
  await holdRef(deps, runId, ref, path, bucket);
  return json(200, { result: 'pending', run_id: runId, provider: ref.provider });
}
// Magnific: the creation awaited a few rounds; still running = pending (the run keeps its reference)
async function mgImageWait(deps: Deps, token: string, runId: number, id: string, path: string, row: Json, bucket = MKT_BUCKET): Promise<Response> {
  for (let i = 0; i < IMG_WAIT_ROUNDS; i++) {
    const st = waitOf((await deps.bridge!.callTool(token, 'creations_wait', { identifiers: [id], timeoutSeconds: VIDEO_WAIT_SECONDS })) as Json).find((x) => x.id === id);
    if (!st || st.status === 'running') continue;
    if (st.status === 'failed') { await finishRun(deps, runId, { ...row, status: 'error', error: 'failed', output: { provider: 'magnific' } }); return json(502, { error: 'ai_error', provider: 'magnific' }); }
    let url = st.url; if (!url) { try { const g = (await deps.bridge!.callTool(token, 'creations_get', { creationIdentifier: id })) as Json; url = isObj(g) && typeof g.url === 'string' ? g.url : null; } catch { url = null; } }
    const img = url ? await importOne(deps, url) : null;
    if (!img) { await finishRun(deps, runId, { ...row, status: 'error', error: 'host', output: { provider: 'magnific' } }); return json(502, { error: 'ai_error', provider: 'magnific' }); }
    return await keepImage(deps, runId, img, path.replace(/\.(png|jpg|webp)$/, '.' + extOf(img.mime)), row, bucket, { provider: 'magnific', ref: id });
  }
  return await holdImage(deps, runId, { provider: 'magnific', ref: id }, path, bucket);
}
async function hfImageWait(deps: Deps, runId: number, reqId: string, path: string, row: Json, bucket = MKT_BUCKET): Promise<Response> {
  const wait = deps.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));
  for (let i = 0; i < 16; i++) {
    const st = await deps.higgsfield!.status(reqId);
    if (st.done && st.url) { let img; try { img = await deps.higgsfield!.download(st.url); } catch { break; } return await keepImage(deps, runId, { bytes: img.bytes, mime: img.mime.startsWith('image/') ? img.mime : 'image/png' }, path.replace(/\.(png|jpg|webp)$/, '.' + extOf(img.mime.startsWith('image/') ? img.mime : 'image/png')), row, bucket, { provider: 'higgsfield', ref: reqId }); }
    if (st.done) { const charged = !['failed', 'nsfw', 'canceled', 'not_found'].includes(String(st.error)); await finishRun(deps, runId, { ...row, status: st.error === 'nsfw' ? 'refused' : 'error', error: String(st.error).slice(0, 40), credits: charged ? row.credits : 0, output: { provider: 'higgsfield' } }); return json(st.error === 'nsfw' ? 200 : 502, st.error === 'nsfw' ? { result: 'refused', provider: 'higgsfield' } : { error: 'ai_error', provider: 'higgsfield' }); }
    await wait(HF_IMG_POLL_MS);
  }
  return await holdImage(deps, runId, { provider: 'higgsfield', ref: reqId }, path, bucket);
}
// the image of a post / carousel made with its campaign tool (phase ي2) — called by campaign() when the piece names one
async function campaignImage(deps: Deps, who: Who, req: Json, t: Json, pick: IPick, prompt: string, inp: { refs: Ref[] }, size: { w: number; h: number }, pathOf: (ext: string) => string, base: Json, pano: number | null, edit: Ref | null = null): Promise<Response> {
  const cfg = await settingsOf(deps); const sz = t.kind === 'فيديو' ? size.w + 'x' + size.h : String(t.size || DEFAULT_SIZE); // a video's size is its ratio — its frame's pixels here (the page's W.videoImgSize)
  const note = edit ? EDIT_NOTE : (pick.type === 'chain' && chainRef(t) ? CHAIN_NOTE : '') + (pick.type === 'text' ? TEXT_NOTE : '') + (pano ? PANO_NOTE(pano) : '');
  const full = prompt + note + (edit ? '' : styleOf(cfg.rules, 'post'));
  const refs = edit ? [edit] : await imageRefFiles(deps, req.campaignId, t, inp, pick.type);
  if (pick.tool === 'space') return json(409, { error: 'space' });
  return await toolImage(deps, cfg, pick, full, sz, size, refs, base, pathOf, pano, MKT_BUCKET);
}
// an image made with a catalog tool's model (IBImageTools) — the campaign's pieces and «تخيّل»'s rooms (decision 12): the price, the cap,
// the run, the tool and the file onto `bucket` at pathOf(ext); a generation not finished within the request = pending (its run asked again)
const KEY_TOOLS: Record<string, string> = { openai: 'OPENAI_API_KEY', gemini: 'GEMINI_API_KEY', cloudflare: 'CLOUDFLARE_API_TOKEN' };
async function toolImage(deps: Deps, cfg: ImgCfg, pick: IPick, full: string, sz: string, size: { w: number; h: number }, refs: Ref[], base: Json, pathOf: (ext: string) => string, pano: number | null, bucket: string): Promise<Response> {
  // the platforms asked by their own key: OpenAI and Gemini on the AI cap's dollars, Cloudflare free (nothing reserved, never held by that cap)
  if (Object.hasOwn(KEY_TOOLS, pick.tool)) {
    const mo = IT.model(pick.tool, pick.model); const prov = deps.providers?.[pick.tool]; const free = IT.tool(pick.tool).unit === 'free';
    if (!prov || !deps.env[KEY_TOOLS[pick.tool]]?.trim()) return json(503, { error: 'not_configured', configured: false, provider: pick.tool });
    const usd = deps.test || free ? 0 : Number(mo.usd ?? 0.2);
    const run = await startRunUsd(deps, { ...base, model: mo.id }, usd, free ? null : cfg.usdCap);
    if (run.result === 'cap') return json(402, { error: 'ai_cap', provider: pick.tool }); if (run.result === 'busy') return json(429, { error: 'busy' }); if (run.result !== 'ok') return json(502, { error: 'ai_error' });
    const w = pano ? size.w * pano : size.w;
    try {
      const out = await prov.generate({ model: mo.id, prompt: full, width: w, height: size.h, count: 1, references: refs.slice(0, mo.refs) });
      const img = out.images[0]; if (!img) throw new ProviderError('ai_error');
      if (pick.tool === 'cloudflare' && await cfIsLow(deps)) await cfLow(deps, false);
      return await keepImage(deps, run.id, img, pathOf(extOf(img.mime)), { credits: 0, cost_usd: usd, model: mo.id, tool: pick.tool }, bucket);
    } catch (e) {
      const kind = e instanceof ProviderError ? e.kind : 'ai_error';
      await finishRun(deps, run.id, { status: kind === 'refused' ? 'refused' : 'error', error: kind, credits: 0, cost_usd: kind === 'busy' ? usd : 0, output: { provider: pick.tool } });
      if (pick.tool === 'cloudflare' && kind === 'credits_low') await cfLow(deps, true); // its day's share
      if (kind === 'refused') return json(200, { result: 'refused', provider: pick.tool });
      return json(kind === 'not_configured' ? 503 : kind === 'busy' ? 429 : kind === 'credits_low' ? 402 : 502, { error: kind, provider: pick.tool });
    }
  }
  // decision 3: the API key's Magnific — its four models, our estimate of one image held on the images' monthly credits (the old path's
  // cap), its 402 = «رصيده خلص»
  if (pick.tool === 'magnific_api') {
    const mo = IT.model('magnific_api', pick.model); const prov = deps.provider;
    if (!prov || !deps.env.MAGNIFIC_API_KEY?.trim()) return json(503, { error: 'not_configured', configured: false, provider: 'magnific_api' });
    const credits = deps.test ? 0 : Number(mo.credits) || 0;
    const run = await startRun(deps, { ...base, model: mo.id }, credits, cfg.monthlyCredits);
    if (run.result === 'cap') return json(402, { error: 'ai_cap', provider: 'magnific_api' }); if (run.result === 'busy') return json(429, { error: 'busy' }); if (run.result !== 'ok') return json(502, { error: 'ai_error' });
    try {
      const out = await prov.generate({ model: mo.id, prompt: full, width: size.w, height: size.h, count: 1, references: refs.slice(0, mo.refs) });
      const img = out.images[0]; if (!img) throw new ProviderError('ai_error');
      if (await apiIsLow(deps)) await apiLow(deps, false);
      // decision 7: what was charged — the API's own credits when it says them (the old path's rule), our estimate only when it does not
      const charged = deps.test ? 0 : (typeof out.credits === 'number' && Number.isFinite(out.credits) && out.credits >= 0 ? out.credits : credits);
      return await keepImage(deps, run.id, img, pathOf(extOf(img.mime)), { credits: charged, cost_usd: usdOf(charged), model: mo.id, tool: 'magnific_api' }, bucket); // its name in the history (no cap key: ai_month_credits counts every image run)
    } catch (e) {
      const kind = e instanceof ProviderError ? e.kind : 'ai_error'; const status = e instanceof ProviderError ? e.status : null;
      await finishRun(deps, run.id, { status: kind === 'refused' ? 'refused' : 'error', error: kind, credits: kind === 'busy' ? credits : 0, cost_usd: kind === 'busy' ? usdOf(credits) : 0, output: { provider: 'magnific_api', status } });
      if (status === 402) await apiLow(deps, true);
      if (kind === 'refused') return json(200, { result: 'refused', provider: 'magnific_api' });
      return json(kind === 'not_configured' ? 503 : kind === 'busy' ? 429 : 502, { error: kind, provider: 'magnific_api', status });
    }
  }
  if (pick.tool === 'magnific') {
    if (!deps.bridge) return json(503, { error: 'not_configured', configured: false, provider: 'magnific' });
    let token: string; try { token = await accessToken(deps); } catch (e) { return bridgeFail(e); }
    try {
      const ids: string[] = [];
      for (let i = 0; i < refs.length && ids.length < Math.min(12, IT.model('magnific', pick.model).refs); i++) ids.push(await bridgeUploadBytes(deps, token, refs[i].bytes, refs[i].mime, 'campaign-ref-' + (i + 1) + '.' + extOf(refs[i].mime)));
      const a = mgImageArgs(pick, full, sz, ids, pano, projectRef(deps.env));
      const d = await deps.bridge.callTool(token, 'simulate_cost', { tool: 'images_generate', arguments: a }) as Json;
      const pay = isObj(d) && isObj(d.payment) ? Number(d.payment.userPayableCredits) : NaN; const credits = Math.ceil(Number.isFinite(pay) ? pay : isObj(d) ? Number(d.credits) : NaN);
      if (!Number.isFinite(credits) || credits < 0) return json(502, { error: 'quote', provider: 'magnific' });
      const row = { model: pick.model, tool: IMG_CAP_KEY.magnific, credits: deps.test ? 0 : credits };
      const run = await startRunCredits(deps, { ...base, model: pick.model }, IMG_CAP_KEY.magnific, imgCapOf(cfg, 'magnific'), deps.test ? 0 : credits);
      if (run.result === 'cap') return json(402, { error: 'credit_cap', provider: 'magnific', used: (run as Json).used ?? 0 }); if (run.result === 'busy') return json(429, { error: 'busy' }); if (run.result !== 'ok') return json(502, { error: 'ai_error' });
      let id: string;
      try { id = firstId((await deps.bridge.callTool(token, 'images_generate', a)) as Json, 'images_generate'); }
      catch (e) {
        // decision 12: a refusal for the account's credits (its balance under the price) said as one — «رصيده خلص», nothing spent
        const out = !deps.test && e instanceof BridgeError && e.kind === 'mcp_error' && await accountOut(deps, token, credits);
        await finishRun(deps, run.id, { status: 'error', error: out ? 'credits_low' : e instanceof BridgeError ? e.kind : 'ai_error', credits: 0, model: pick.model, output: { provider: 'magnific' } });
        return out ? json(402, { error: 'credits_low', provider: 'magnific' }) : bridgeFail(e);
      }
      if (await accIsLow(deps)) await accLow(deps, false); // decision 12: a generation accepted — the account has credits again
      if (bucket === 'imagine') await holdRef(deps, run.id, { provider: 'magnific', ref: id }, pathOf('png'), bucket); // «تخيّل»: paid — its number is ours before the wait
      try { return await mgImageWait(deps, token, run.id, id, pathOf('png'), row, bucket); } catch { return await holdImage(deps, run.id, { provider: 'magnific', ref: id }, pathOf('png'), bucket); } // accepted and paid: a blip never loses it
    } catch (e) { return bridgeFail(e); }
  }
  if (pick.tool === 'higgsfield') {
    if (!hfOn(deps)) return json(503, { error: 'not_configured', configured: false, provider: 'higgsfield' });
    try {
      const urls: string[] = []; const mo = IT.model('higgsfield', pick.model);
      for (let i = 0; i < refs.length && urls.length < mo.refs; i++) urls.push(await deps.higgsfield!.upload(refs[i].bytes));
      const body = hfImageInput(pick, full, sz, urls, pano); if (!body) return json(400, { error: 'bad_request', field: 'refs' });
      let usd: number | null = null; try { usd = await deps.higgsfield!.estimate(pick.model, body); } catch { usd = null; }
      if (usd == null && !hfImgKnown(pick.model)) return json(502, { error: 'quote', provider: 'higgsfield', why: 'price' }); // security review: no guess for a model added from the catalog
      const cents = Math.ceil((usd == null ? HF_IMG_RESERVE_USD : usd) * 100); // no price from Higgsfield = the reserve held on its cap
      const row = { model: pick.model, tool: IMG_CAP_KEY.higgsfield, credits: deps.test ? 0 : cents, cost_usd: 0 };
      const run = await startRunCredits(deps, { ...base, model: pick.model }, IMG_CAP_KEY.higgsfield, imgCapOf(cfg, 'higgsfield'), deps.test ? 0 : cents);
      if (run.result === 'cap') return json(402, { error: 'credit_cap', provider: 'higgsfield' }); if (run.result === 'busy') return json(429, { error: 'busy' }); if (run.result !== 'ok') return json(502, { error: 'ai_error' });
      let reqId: string;
      try { reqId = await deps.higgsfield!.submit(pick.model, body, 'img-' + run.id); }
      catch (e) { await finishRun(deps, run.id, { status: 'error', error: e instanceof ProviderError ? e.kind : 'ai_error', credits: 0, model: pick.model, output: { provider: 'higgsfield' } }); return hfQuoteFail(e); }
      if (bucket === 'imagine') await holdRef(deps, run.id, { provider: 'higgsfield', ref: reqId }, pathOf('png'), bucket);
      try { return await hfImageWait(deps, run.id, reqId, pathOf('png'), row, bucket); } catch { return await holdImage(deps, run.id, { provider: 'higgsfield', ref: reqId }, pathOf('png'), bucket); }
    } catch (e) { return hfQuoteFail(e); }
  }
  return json(400, { error: 'bad_request', field: 'tool' });
}
// a generation the tool had not finished within its request (pending): its run asked again — the member's own run only
async function campaignFetch(deps0: Deps, who: Who, args: Json) {
  let deps = deps0;
  if (!who.mkt) return json(401, { error: 'unauthorized' });
  const id = Number(args.run_id); if (!Number.isInteger(id) || id <= 0) return json(400, { error: 'bad_request', field: 'run_id' });
  const { data: r } = await deps.db.from('ai_runs').select('id, created_by, status, output, credits, cost_usd, model, tool, source').eq('id', id).maybeSingle();
  // a run held on a tool's credits cap is written by ai_video_credits_start with source «video» (its cap's own — 0187), so the run is the
  // member's and its kept path one of a campaign's made images (gen- / end- / edit-), whatever its source says
  const kept = isObj(r) && isObj(r.output) ? (typeof r.output.path === 'string' ? r.output.path : Array.isArray(r.output.paths) ? r.output.paths[0] : null) : null;
  const madePath = typeof kept === 'string' && /^[0-9a-f-]{36}\/(gen|end|edit)-[A-Za-z0-9._-]+$/.test(kept);
  if (!isObj(r) || r.created_by !== who.uid || !(r.source === 'campaign' || (r.source === 'video' && madePath))) return json(404, { error: 'not_found' });
  if (r.status !== 'pending' || !isObj(r.output)) return json(409, { error: 'closed', status: r.status, path: isObj(r.output) && Array.isArray(r.output.paths) ? r.output.paths[0] : null });
  const o: Json = r.output; const path = typeof o.path === 'string' ? o.path : null; const ref = typeof o.ref === 'string' ? o.ref : null;
  if (!path || !ref) return json(409, { error: 'closed' });
  const row = { credits: r.credits, cost_usd: r.cost_usd, model: r.model, tool: r.tool };
  // security review (ي2): a test run is asked again on the test tools — decided by the run itself (marked when it went pending), never by
  // a campaign id the request names
  if (o.test === true) deps = testDeps(deps0);
  if (o.provider === 'magnific') { if (!deps.bridge) return json(503, { error: 'not_configured' }); let token: string; try { token = await accessToken(deps); } catch (e) { return bridgeFail(e); } try { return await mgImageWait(deps, token, id, ref, path, row); } catch (e) { return bridgeFail(e); } }
  if (o.provider === 'higgsfield') { if (!hfOn(deps)) return json(503, { error: 'not_configured', provider: 'higgsfield' }); try { return await hfImageWait(deps, id, ref, path, row); } catch (e) { return hfQuoteFail(e); } }
  return json(409, { error: 'closed' });
}

// ---- «تخيّل» (docs/superpowers/plans/2026-12-23-imagine.md decision 12 — Safwat 23 Dec «ابدأ زرار التوليد»): the look's room picture
// made by the tool the editors chose (settings «imagine».ai — decision 8), on the campaign images' own paths (toolImage / pickQuote): its
// price before «ولّد», its tool's cap (Magnific / Higgsfield — the images' caps, OpenAI / Gemini — the AI's dollars), its run. The file
// goes to the private bucket «imagine» at looks/<uuid>.<ext> — the editor puts it on the look and «حفظ» keeps it (an unsaved one is dropped
// by the page like an upload). The references: the base picture (a look's own, of the bucket) then the pieces' photos from the site.
type RoomCfg = { cfg: Json; ai: Json };
async function imagineCfg(deps: Deps): Promise<RoomCfg | null> {
  const { data, error } = await deps.db.rpc('imagine_cfg');
  if (error || !isObj(data)) return null;
  return { cfg: data, ai: isObj(data.ai) ? data.ai : {} };
}
async function roomStart(deps: Deps, who: Who, args: Json): Promise<Response | { pick: IPick; q: Json; c: RoomCfg }> {
  if (!(who.admin || await who.imagine())) return json(401, { error: 'unauthorized' });
  const c = await imagineCfg(deps); if (!c) return json(503, { error: 'not_ready' });
  const parsed = parseRoomGen(args, c.cfg); if ('error' in parsed) return json(400, parsed);
  if (c.ai.tool === 'magnific') await imageLiveCatalog(deps); // Magnific's models are its live list (the campaign's rule)
  if (c.ai.tool === 'higgsfield') await hfLiveCatalog(deps); // and Higgsfield's the catalog of today: a new one picked in «الصور والتكلفة» is known here too
  const r = roomPick(c.ai, IT);
  if ('error' in r) return r.error === 'model_gone' ? goneRes(String(r.tool)) : json(409, { error: r.error });
  return { pick: r.pick as IPick, q: parsed.req, c };
}
// the references a room is made from: the base picture of the bucket, then the pieces' main photos (the site's hosts only)
async function roomRefs(deps: Deps, q: Json, max: number): Promise<{ refs: Ref[]; base: boolean; pieces: number; withPhoto: Set<number> }> {
  const refs: Ref[] = []; let base = false; let pieces = 0; const withPhoto = new Set<number>();
  if (q.ref && refs.length < max) { const f = await download(deps.db, 'imagine', q.ref); if (f) { refs.push(f); base = true; } }
  for (const id of (q.items as number[]).slice(0, MAX_PIECES)) { if (refs.length >= max) break; const f = await productPhoto(deps, id); if (f) { refs.push(f); pieces++; withPhoto.add(id); } }
  return { refs, base, pieces, withPhoto };
}
// what the prompt says of each piece (plan 2026-12-26): the store's own rows — name, categories, size and colour; a row that cannot be read
// leaves its piece out of the lines (its photo still goes), never refuses the picture
async function roomList(deps: Deps, q: Json, withPhoto: Set<number>): Promise<Json[]> {
  const ids = (q.items as number[]).slice(0, MAX_PIECES); if (!ids.length) return [];
  try {
    const [{ data: prods }, { data: tree }] = await Promise.all([
      deps.db.from('products').select('id, name, category_ids, attrs').in('id', ids),
      deps.db.from('woo_categories').select('id, name, parent_id').limit(3000),
    ]);
    const cats = new Map<number, Json>((Array.isArray(tree) ? tree : []).map((x: Json) => [Number(x.id), x]));
    return roomPieces(ids, prods, cats, q.qty, withPhoto);
  } catch { return []; }
}
const roomRefMax = (pick: IPick): number => { const mo = IT.model(pick.tool, pick.model); return Math.max(0, Math.min(12, Number(mo && mo.refs) || 0)); };
async function imagineQuote(deps: Deps, who: Who, args: Json) {
  const st = await roomStart(deps, who, args); if (st instanceof Response) return st;
  const { pick, q } = st; const max = roomRefMax(pick);
  const n = Math.min(max, (q.ref ? 1 : 0) + (q.items as number[]).length);
  return await pickQuote(deps, await settingsOf(deps), pick, ROOM_SIZE, async () => n, null, n);
}
async function imagineRoom(deps: Deps, who: Who, args: Json) {
  const st = await roomStart(deps, who, args); if (st instanceof Response) return st;
  const { pick, q, c } = st;
  if (q.key) { const had = await roomRunOf(deps, who, q.key); if (had && (had.status === 'pending' || had.status === 'ok')) return await roomRunAgain(deps, had); } // asked before: that picture, never a second one
  const cfg = await settingsOf(deps);
  const { refs, base, pieces, withPhoto } = await roomRefs(deps, q, roomRefMax(pick));
  const prompt = roomPrompt(q, c.cfg, pieces, base, await roomList(deps, q, withPhoto));
  const room = Array.isArray(c.cfg.rooms) ? c.cfg.rooms.find((x: Json) => isObj(x) && x.v === q.room) : null;
  const runBase = { created_by: who.uid, action: 'image', source: 'tool', label: line('تخيّل · ' + String(isObj(room) && room.ar ? room.ar : q.room), 200) };
  const id = q.key || crypto.randomUUID();
  return await toolImage(deps, cfg, pick, prompt, ROOM_SIZE, { w: ROOM_W, h: ROOM_H }, refs, runBase, (ext) => roomPath(id, ext)!, null, 'imagine');
}
// the member's own run of a picture by the page's number (its kept path is looks/<key>.…): pending with the tool's reference, or in the bucket
const RUN_COLS = 'id, created_by, status, output, credits, cost_usd, model, tool';
async function roomRunOf(deps: Deps, who: Who, key: string): Promise<Json | null> {
  for (const col of ['output->>path', 'output->paths->>0']) {
    const { data } = await deps.db.from('ai_runs').select(RUN_COLS).eq('created_by', who.uid).like(col, 'looks/' + key + '.%').order('id', { ascending: false }).limit(1).maybeSingle();
    if (isObj(data)) return data;
  }
  return null;
}
const roomRunPath = (r: Json): string | null => { const o: Json = isObj(r.output) ? r.output : {}; const p = typeof o.path === 'string' ? o.path : Array.isArray(o.paths) ? o.paths[0] : null; return roomPathOk(p) ? p : null; }; // pending: path · kept: paths
// that run answered again: in the bucket = its path, still at the tool = asked for by its reference, anything else is closed
async function roomRunAgain(deps: Deps, r: Json): Promise<Response> {
  const path = roomRunPath(r); const id = Number(r.id);
  if (r.status === 'ok' && path) return json(200, { result: 'ok', bucket: 'imagine', path, paths: [path], credits: r.credits ?? 0, cost_usd: r.cost_usd ?? 0, run_id: id });
  const o: Json = isObj(r.output) ? r.output : {}; const ref = typeof o.ref === 'string' ? o.ref : null;
  if (r.status !== 'pending' || !path || !ref) return json(409, { error: 'closed', status: r.status });
  const row = { credits: r.credits, cost_usd: r.cost_usd, model: r.model, tool: r.tool };
  if (o.provider === 'magnific') { if (!deps.bridge) return json(503, { error: 'not_configured' }); let token: string; try { token = await accessToken(deps); } catch (e) { return bridgeFail(e); } try { return await mgImageWait(deps, token, id, ref, path, row, 'imagine'); } catch (e) { return bridgeFail(e); } }
  if (o.provider === 'higgsfield') { if (!hfOn(deps)) return json(503, { error: 'not_configured', provider: 'higgsfield' }); try { return await hfImageWait(deps, id, ref, path, row, 'imagine'); } catch (e) { return hfQuoteFail(e); } }
  return json(409, { error: 'closed' });
}
// a room the tool had not finished within its request, or whose answer never reached the page: its run asked again — by its number or by the
// page's own key; the member's own, its kept path a look picture of the bucket
async function imagineFetch(deps: Deps, who: Who, args: Json) {
  if (!(who.admin || await who.imagine())) return json(401, { error: 'unauthorized' });
  if (roomKeyOk(args.key)) { const had = await roomRunOf(deps, who, args.key); return had ? await roomRunAgain(deps, had) : json(404, { error: 'not_found' }); }
  const id = Number(args.run_id); if (!Number.isInteger(id) || id <= 0) return json(400, { error: 'bad_request', field: 'run_id' });
  const { data: r } = await deps.db.from('ai_runs').select(RUN_COLS).eq('id', id).maybeSingle();
  if (!isObj(r) || r.created_by !== who.uid || !roomRunPath(r)) return json(404, { error: 'not_found' });
  if (r.status !== 'pending') return json(409, { error: 'closed', status: r.status, path: roomRunPath(r) });
  return await roomRunAgain(deps, r);
}

// ---- «تخيّل» the shopper's own room (part two — decision 15, phase 8): no sign-in, like the public page. Only when the page is on, the
// admin chose a tool for shoppers (settings «imagine».shop_ai — decision 33: one of SHOP_TOOLS, which take the photo inside the request and
// answer in it; the team's own tool is never a visitor's) and the weekly limit (room_week — imagine_room_take) has room; a few a caller in an
// hour (shop_each — imagine_rate_take on a salted hash) and SHOP_DAY hours' worth in a day. Its price is held on the AI's monthly dollars (toolImage — the run has no member:
// created_by null). The shopper's photo is a reference for this request only — never stored or logged here; the picture made passes through
// the bucket (shop/<uuid>) and is answered as bytes and removed in the same call. A refusal or a failure gives the week's place back.
const SHOP_ALL = 20000; // the page's own backstop row (imagine_rate_take's shared total — the same as the public page's; the week's limit is the real one)
// the week's place comes back only when nothing can have been spent: no run was started for this call (refused before the tool — its cap,
// busy, not linked, a bad request — or its run is the reservation's own «cap» row), or the tool itself refused it (the picture, or its free day used up). Read from the call's own run (its label carries the call's key), never
// from the HTTP status: any failure after the tool was asked keeps the place (security review)
const shopDay = () => new Date(Date.now() + 2 * 3600_000).toISOString().slice(0, 10);
async function shopGate(deps: Deps, req: Request): Promise<Response | RoomCfg> {
  const c = await imagineCfg(deps); if (!c) return json(503, { error: 'unavailable' });
  if (c.cfg.on !== true) return json(403, { error: 'off' });
  const own = shopPick(c.cfg, IT); if (!(Number(c.cfg.room_week) > 0) || 'error' in own) return json(403, { error: 'closed' });
  // the free tool's day is used up (decision 37): said before anything is counted or asked — each ask would be a run that failed
  if ((own.pick as IPick).tool === 'cloudflare' && await cfIsLow(deps)) return json(429, { error: 'today' });
  const tag = await rateTag('shop|' + callerOf(req), deps.env.IMAGINE_SALT || deps.env.SUPABASE_SERVICE_ROLE_KEY || '', shopDay());
  const each = shopEach(c.cfg);
  const { data: ok, error } = await deps.db.rpc('imagine_rate_take', { p_tag: tag, p_max: each, p_all: SHOP_ALL });
  if (error || ok !== true) return json(429, { error: 'busy' });
  // the tag is of one day: his hours of it, this ask among them — counted first, so asks sent together cannot pass the day's number between
  // them; a count that cannot be read lets nothing through (security review)
  const { data: hours, error: unread } = await deps.db.from('imagine_rate').select('n').eq('tag', tag);
  if (unread || !Array.isArray(hours)) return json(429, { error: 'busy' });
  if (shopToday(hours, each) > each * SHOP_DAY) return json(429, { error: 'day' });
  return c;
}
// the picture made, read back from the bucket and removed: { result: 'ok', image: data URL, pieces: how many of the asked ones are in it }
async function shopDeliver(deps: Deps, path: string, pieces: number): Promise<Response> {
  const f = shopPathOk(path) ? await download(deps.db, 'imagine', path) : null;
  try { await deps.db.storage.from('imagine').remove([path]); } catch { /* the cleanup's */ }
  if (!f) return json(502, { error: 'unavailable' });
  let bin = ''; for (let i = 0; i < f.bytes.length; i += 0x8000) bin += String.fromCharCode(...f.bytes.subarray(i, i + 0x8000));
  return json(200, { result: 'ok', image: 'data:' + f.mime + ';base64,' + btoa(bin), pieces });
}
async function shopAnswer(deps: Deps, res: Response, label: string, pieces: number): Promise<Response> {
  let b: Json = {}; try { b = await res.clone().json(); } catch { b = {}; }
  if (res.status === 200 && b.result === 'ok' && typeof b.path === 'string') return await shopDeliver(deps, b.path, pieces);
  // not made: the week's place back, only when nothing was spent
  const { data: runs, error } = await deps.db.from('ai_runs').select('id, status, error').eq('label', label).limit(2);
  const list = !error && Array.isArray(runs) ? runs : null;
  if (list && (list.length === 0 || (list.length === 1 && (['refused', 'cap'].includes(list[0].status) || list[0].error === 'credits_low')))) await deps.db.rpc('imagine_room_take', { p_back: true }); // 'cap': written by the reservation before the tool is asked · credits_low: the free share gone, nothing made
  if (res.status === 200 && b.result === 'refused') return json(200, { result: 'refused' });
  if (b.error === 'credits_low') return json(429, { error: 'today' });
  return json(res.status === 429 ? 429 : 503, { error: res.status === 429 ? 'busy' : 'unavailable' });
}
async function imagineShop(deps: Deps, req: Request, args: Json): Promise<Response> {
  const c = await shopGate(deps, req); if (c instanceof Response) return c;
  const parsed = parseShopGen(args, c.cfg); if ('error' in parsed) return json(400, parsed);
  const q = parsed.req;
  // the pieces: products on sale on the site only — what the tool is told of them (name, place, real size) is the store's own row
  const [{ data: prods }, { data: tree }] = await Promise.all([
    deps.db.from('products').select('id, name, category_ids, attrs').in('id', q.items).eq('status', 'publish').is('trashed_at', null),
    deps.db.from('woo_categories').select('id, name, parent_id').limit(3000),
  ]);
  const sale = new Map<number, Json>((Array.isArray(prods) ? prods : []).map((p: Json) => [Number(p.id), p]));
  if (q.items.some((id: number) => !sale.has(id))) return json(400, { error: 'bad_request', field: 'items' });
  const cats = new Map<number, Json>((Array.isArray(tree) ? tree : []).map((x: Json) => [Number(x.id), x]));
  const r = shopPick(c.cfg, IT); if ('error' in r) return json(503, { error: 'unavailable' });
  const pick = r.pick as IPick;
  const { data: took, error: te } = await deps.db.rpc('imagine_room_take', { p_back: false });
  if (te || took !== true) return json(429, { error: 'week' });
  const max = roomRefMax(pick); const refs: Ref[] = []; const list: Json[] = [];
  const usePhoto = !!parsed.photo && max > 0;
  if (usePhoto) refs.push({ bytes: parsed.photo!.bytes, mime: parsed.photo!.mime } as Ref);
  const photos = await Promise.all((q.items as number[]).slice(0, Math.max(0, max - refs.length)).map((id) => productPhoto(deps, id)));
  photos.forEach((f, i) => { if (f) { refs.push(f); list.push(pieceOf(sale.get(q.items[i])!, cats)); } });
  const room = (Array.isArray(c.cfg.rooms) ? c.cfg.rooms : []).find((x: Json) => isObj(x) && x.v === q.room); const size = shopSize(pick.tool, q.shape);
  const key = crypto.randomUUID(); const what = q.items.length === 1 && usePhoto ? 'قطعة في أوضته' : String(isObj(room) && room.ar ? room.ar : q.room);
  const label = line('تخيّل · عميل · ' + what + ' · ' + key.slice(0, 8), 200); const runBase = { created_by: null, action: 'image', source: 'tool', label };
  let res: Response;
  // a piece whose own photo could not be read is nothing the tool can place: no picture is asked for (and the week's place comes back)
  try { res = list.length ? await toolImage(deps, await settingsOf(deps), pick, shopPrompt(q, c.cfg, list, usePhoto), size.w + 'x' + size.h, size, refs, runBase, (ext) => shopPath(key, ext)!, null, 'imagine') : json(502, { error: 'unavailable' }); }
  catch { res = json(502, { error: 'unavailable' }); }
  return await shopAnswer(deps, res, label, list.length);
}

// ---------------------------------------------------------------- handler

// ---- video tools phase ح (docs/superpowers/plans/2026-11-30-video-tools.md decision 56 — Safwat 5 Dec: «متحدثين باستمرار بكل
// الادوات»): Magnific's live video catalog — video_models_list through the bridge (the account's own list), normalized
// (_shared/magnific-models.js) and kept in sync_state «magnific_video_models» a day; read again when older (or asked fresh by the admin's
// video tab), the kept one meanwhile, the catalog's own four with neither. Set on the shared catalog (IBVideoTools.setLive) per request,
// only for the actions that read the Magnific models and a member who may use them (marketing.create); a read that failed or gave
// nothing usable waits an hour before the next (MG_RETRY_MS — not a call a request while Magnific is down)
const LIVE_ACTIONS = ['video_tools', 'video_quote', 'video_clip', 'bridge_campaign'];
const IMG_LIVE_ACTIONS = ['image_tools', 'image_quote', 'campaign', 'campaign_edit']; // Safwat 12 Dec: «تعديل» on the account's live models too
const MG_LIVE_KEY = 'magnific_video_models';
const MG_LIVE_MS = 24 * 3600 * 1000;
const MG_RETRY_MS = 3600 * 1000;
async function magnificLive(deps: Deps, fresh = false): Promise<{ models: Json[]; at: string | null }> {
  let kept: Json | null = null;
  try { const { data } = await deps.db.from('sync_state').select('value').eq('key', MG_LIVE_KEY).maybeSingle(); kept = isObj(data) && isObj(data.value) ? data.value : null; } catch { kept = null; }
  const keptModels: Json[] = kept && Array.isArray(kept.models) ? kept.models : [];
  const at = kept && typeof kept.at === 'string' ? kept.at : null;
  const nowMs = Date.parse(deps.now());
  const age = at ? nowMs - Date.parse(at) : Infinity;
  const tried = kept && typeof kept.tried === 'string' ? nowMs - Date.parse(kept.tried) : Infinity;
  if (!fresh && keptModels.length && age < MG_LIVE_MS) return { models: keptModels, at };
  if (!fresh && tried < MG_RETRY_MS) return { models: keptModels, at };
  if (!deps.bridge) return { models: keptModels, at };
  // a read that did not give a list: the kept one stays, the try is marked so the next waits
  const missed = async () => {
    const now = deps.now();
    try { await deps.db.from('sync_state').upsert({ key: MG_LIVE_KEY, value: { at, models: keptModels, tried: now, ...(kept && isObj(kept.first) ? { first: kept.first } : {}) }, updated_at: now }, { onConflict: 'key' }); } catch { /* the next request tries again */ }
    return { models: keptModels, at };
  };
  let tokens: Tokens | null = null;
  try { tokens = await tokensOf(deps); } catch { tokens = null; }
  if (!tokens) return { models: keptModels, at };
  try {
    const token = await accessToken(deps);
    const raw = await deps.bridge.callTool(token, 'video_models_list', {}, { raw: true }) as Json;
    const data = isObj(raw) && isObj(raw.structuredContent) ? raw.structuredContent
      : parseToon((isObj(raw) && Array.isArray(raw.content) ? raw.content : []).filter((c: Json) => isObj(c) && c.type === 'text' && typeof c.text === 'string').map((c: Json) => c.text).join('\n'));
    const models = mgNormalize(data);
    if (!models.length) return await missed();
    const now = deps.now();
    await deps.db.from('sync_state').upsert({ key: MG_LIVE_KEY, value: { at: now, models, first: seenWith(kept ? kept.first : null, models.map((m: Json) => m.id), now) }, updated_at: now }, { onConflict: 'key' }); // decision 1
    return { models, at: now };
  } catch (e) {
    console.error('magnific video_models_list', e instanceof BridgeError ? e.kind : 'failed');
    return await missed();
  }
}
let liveAt: string | null = null; let liveModels: Json[] = [];
async function liveCatalog(deps: Deps, fresh = false) {
  const r = await magnificLive(deps, fresh);
  liveModels = VT.setLive('magnific', r.models) ? r.models : []; liveAt = liveModels.length ? r.at : null;
}
// phase ح (decision 57): Magnific's own price of a clip before «ولّد» — simulate_cost on the very arguments (a read, never a charge);
// the credits it would take = its payable credits. Magnific not answering = no clip (never a number of ours)
async function mgPrice(deps: Deps, token: string, a: Json): Promise<number> {
  const d = await deps.bridge!.callTool(token, 'simulate_cost', { tool: 'video_generate', arguments: a }) as Json;
  const pay = isObj(d) && isObj(d.payment) ? Number(d.payment.userPayableCredits) : NaN;
  const n = Number.isFinite(pay) ? pay : isObj(d) ? Number(d.credits) : NaN;
  if (!Number.isFinite(n) || n < 0) throw new BridgeError('mcp_error', null, 'simulate_cost');
  return Math.ceil(n);
}
// the placeholders a price is asked with (simulate_cost reads the arguments' shape, not the files)
const MG_PH = { start: 'ibtekrQuoteStart', end: 'ibtekrQuoteEnd', video: 'ibtekrQuoteVideo' };
// ---- phase ط3 (Safwat 6 Dec — «اختبار»; decisions 73–74): a test campaign (its state.test = true — the page's switch, the server
// never turns one back) runs its whole flow on test-mode.js's tools in the shapes of the real ones: Magnific's MCP and API, Higgsfield,
// OpenAI / Gemini images, ElevenLabs, their files — nothing asked of a tool, nothing spent, no cap counted (testRun / finishRun); the
// campaign is marked used once (mkt_campaigns.test_used — it stays a test one for good, 0229) and every answer says test: true
const TEST_ACTIONS = ['campaign', 'image_quote', 'campaign_edit', 'bridge_campaign', 'bridge_campaign_fetch', 'video_clip', 'video_voice', 'video_music', 'video_upload', 'video_assemble', 'video_poll', 'video_quote', 'video_read', 'video_cancel'];
async function testCampaign(deps: Deps, args: Json): Promise<boolean> {
  const cid = campaignIdOf(args); if (!cid) return false;
  const { data, error } = await deps.db.from('mkt_campaigns').select('state').eq('id', cid).maybeSingle();
  if (error || !isObj(data) || !isObj(data.state) || data.state.test !== true) return false;
  try { await deps.db.from('mkt_campaigns').update({ test_used: true }).eq('id', cid).eq('test_used', false); } catch { /* before 0229 */ }
  return true;
}
function testDeps(deps: Deps): Deps {
  const prov = testProvider() as unknown as Provider;
  // the keys a tool checks for are there (a test one never reaches a tool); the Higgsfield key keeps its shape
  const env = { ...deps.env, MAGNIFIC_API_KEY: 'test', OPENAI_API_KEY: 'test', GEMINI_API_KEY: 'test', CLOUDFLARE_API_TOKEN: 'test', ELEVENLABS_API_KEY: 'test', HIGGSFIELD_API_KEY: 'test_key_0123456789' };
  return { ...deps, env, test: true, provider: prov, providers: { openai: prov, gemini: prov, cloudflare: prov }, bridge: testBridge(deps.bridge ?? null, deps.bridge ? () => accessToken(deps) : null) as unknown as Bridge,
    higgsfield: testHiggsfield(deps.env.HIGGSFIELD_API_KEY ? deps.higgsfield ?? null : null) as unknown as Deps['higgsfield'], tts: testTts(), fetch: testFetch(deps.fetch ?? fetch) as typeof fetch, veo: undefined, fal: undefined, runway: undefined, kling: undefined };
}
async function withTest(res: Response): Promise<Response> {
  let body: unknown; try { body = await res.clone().json(); } catch { return res; }
  return isObj(body) ? json(res.status, { ...body, test: true }) : res;
}
export async function handler(req: Request, deps: Deps): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json(405, { error: 'method_not_allowed' });
  let body: unknown;
  try { body = await req.json(); } catch { return json(400, { error: 'bad_json' }); }
  const args: Json = isObj(body) ? body : {};
  const action = typeof args.action === 'string' ? args.action : '';
  // «تخيّل»: the shopper's room picture — no sign-in (imagineShop's own gate)
  if (action === 'imagine_shop') {
    try { return await imagineShop(deps, req, args); }
    catch { return json(503, { error: 'unavailable' }); }
  }
  const who = await whoIs(req, deps);
  if (!who) return json(401, { error: 'unauthorized' });
  if (!ACTIONS.includes(action)) return json(400, { error: 'unknown_action' });
  try {
    // the catalogs' live lists, set before any action that reads them: Magnific's video (phase ح decision 56) and image lists (phase ي2),
    // Higgsfield's catalog of today (2026-12-23-ai-models-live.md decision 6); a products page's menus, price and image on its picked
    // platform (decision 5) and the menus' prices (decision 7) too
    const prodPick = (action === 'image_tools' || action === 'image_price' || action === 'create' || action === 'generate' || action === 'model_prices') && (action === 'image_tools' || args.tool != null) && (who.add || who.edit || who.mkt);
    const vidLive = who.mkt && (LIVE_ACTIONS.includes(action) || (action === 'model_prices' && args.kind === 'video'));
    const lookPick = !prodPick && (action === 'image_tools' || (action === 'model_prices' && args.kind === 'image')) && await who.imagine(); // «تخيّل»: its page's lists
    const imgLive = (IMG_LIVE_ACTIONS.includes(action) && who.mkt) || lookPick || (prodPick && !(action === 'model_prices' && args.kind === 'video'));
    const fresh = args.fresh === true && who.admin;
    if (vidLive) await liveCatalog(deps, fresh && action === 'video_tools');
    if (imgLive) await imageLiveCatalog(deps, fresh && action === 'image_tools');
    if (vidLive || imgLive) await hfLiveCatalog(deps, fresh && (action === 'video_tools' || action === 'image_tools'));
    // phase ط3 (decisions 73–74): a test campaign's actions run on test-mode.js's tools — the same flow, nothing asked of a tool or spent
    if (TEST_ACTIONS.includes(action) && who.mkt && await testCampaign(deps, args)) return withTest(await route(testDeps(deps), who, action, args));
    return await route(deps, who, action, args);
  } catch (e) {
    console.error('ai-images failed', e instanceof Error ? e.name : typeof e);
    return json(500, { error: 'failed' });
  }
}
async function route(deps: Deps, who: Who, action: string, args: Json): Promise<Response> {
  try {
    if (action === 'generate') return await generate(deps, who, args);
    if (action === 'edit') return await edit(deps, who, args);
    if (action === 'create') return await create(deps, who, args);
    if (action === 'webp') return await webp(deps, who, args);
    if (action === 'import') return await importSet(deps, who, args);
    if (action === 'share') return await share(deps, who, args);
    if (action === 'bridge_status') return await bridgeStatus(deps, who);
    if (action === 'bridge_balance') return await bridgeBalance(deps, who);
    if (action === 'bridge_link') return await bridgeLink(deps, who);
    if (action === 'bridge_callback') return await bridgeCallback(deps, who, args);
    if (action === 'bridge_unlink') return await bridgeUnlink(deps, who);
    if (action === 'bridge_upload') return await bridgeUpload(deps, who, args);
    if (action === 'bridge_fetch') return await bridgeFetch(deps, who, args);
    if (action === 'bridge_prompts_sync') return await bridgePromptsSync(deps, who, args);
    if (action === 'bridge_flow') return await bridgeFlow(deps, who, args);
    if (action === 'bridge_campaign') return await bridgeCampaign(deps, who, args);
    if (action === 'bridge_campaign_fetch') return await bridgeCampaignFetch(deps, who, args);
    if (action === 'bridge_tool') return await bridgeTool(deps, who, args);
    if (action === 'bridge_tool_last') return await bridgeToolLast(deps, who);
    if (action === 'bridge_tool_fetch') return await bridgeToolFetch(deps, who);
    if (action === 'campaign') return await campaign(deps, who, args);
    if (action === 'image_tools') return await imageTools(deps, who);
    if (action === 'image_price') return await imagePrice(deps, who, args); // 2026-12-23-ai-models-live.md decision 2
    if (action === 'image_fetch') return await imageFetch(deps, who, args); // decision 5
    if (action === 'model_prices') return await modelPrices(deps, who, args); // decisions 2 and 7
    if (action === 'image_quote') return await imageQuote(deps, who, args);
    if (action === 'imagine_quote') return await imagineQuote(deps, who, args);
    if (action === 'imagine_room') return await imagineRoom(deps, who, args);
    if (action === 'imagine_fetch') return await imagineFetch(deps, who, args);
    if (action === 'campaign_fetch') return await campaignFetch(deps, who, args);
    if (action === 'campaign_edit') return await campaignEdit(deps, who, args);
    if (action === 'agent_image') return await agentImage(deps, who, args);
    if (action === 'ref_link') return await refLink(deps, who, args);
    if (action === 'trend_thumbs') return await trendThumbs(deps, who);
    if (action === 'video_clip') return await videoClip(deps, who, args);
    if (action === 'video_voice') return await videoVoice(deps, who, args);
    if (action === 'video_music') return await videoMusic(deps, who, args);
    if (action === 'video_upload') return await videoUpload(deps, who, args);
    if (action === 'video_assemble') return await videoAssemble(deps, who, args);
    if (action === 'video_poll') return await videoPoll(deps, who, args);
    if (action === 'video_tools') return await videoTools(deps, who);
    if (action === 'video_quote') return await videoQuote(deps, who, args);
    if (action === 'video_read') return await videoRead(deps, who, args);
    if (action === 'video_cancel') return await videoCancel(deps, who, args);
    if (action === 'video_presets') return await videoPresets(deps, who);
    if (!who.admin) return json(401, { error: 'unauthorized' });
    // the probe's outcome is kept as an ai_runs row (label 'probe', 0 credits: configured = the key is set, status = the
    // provider's HTTP status, shape = keys and types only) so the T2 diagnosis can be read from the database — never the key
    const configured = !!deps.env.MAGNIFIC_API_KEY?.trim();
    const record = (status: 'ok' | 'error', error: string | null, output: Json) =>
      deps.db.from('ai_runs').insert({ created_by: who.uid, action: 'image', source: 'tool', label: 'probe', status, error, credits: 0, cost_usd: 0, output: { probe: true, configured, ...output } });
    if (!configured) { await record('error', 'not_configured', { status: null }); return json(503, { error: 'not_configured', configured: false }); }
    // the shape only (keys and types, no values) of the provider's account answer — enough to pin the layer in T2, nothing to leak
    try { const sh = shape(await deps.provider.probe()); await record('ok', null, { status: 200, shape: sh }); return json(200, { result: 'ok', provider: PROVIDER, shape: sh, models: MODEL_IDS }); }
    catch (e) { const kind = e instanceof ProviderError ? e.kind : 'ai_error'; const status = e instanceof ProviderError ? e.status : null; await record('error', kind, { status, detail: e instanceof ProviderError ? e.detail : null }); return json(kind === 'not_configured' ? 503 : kind === 'busy' ? 429 : 502, { error: kind, configured: true, status }); }
  } catch (e) {
    console.error('ai-images failed', e instanceof Error ? e.name : typeof e);
    return json(500, { error: 'failed' });
  }
}

// ---------------------------------------------------------------- the video (phase 9.5.5, decisions 57–64) — through the bridge, asynchronous
// jobs in mkt_video_jobs: a clip a scene (or one multi-shot call), the voice-over, the music, an upload, the cut and the mixes; the
// page polls (video_poll) and the finished results land in bucket marketing. The bridge account pays — credits 0 here.

const VIDEO_WAIT_SECONDS = 20;
const JOB_COLS = 'id, campaign_id, piece, kind, scene, creation_ref, status, url, path, bytes, duration, error, data, created_by, created_at, updated_at, done_at';
const videoLabel = (p: Json, what: string) => line('فيديو ' + (p.n ?? '') + ' · ' + what, 200);
async function videoPiece(deps: Deps, who: Who, action: string, args: Json): Promise<{ error: Response } | { req: Json; c: Json; p: Json; w: Json }> {
  if (!who.mkt) return { error: json(401, { error: 'unauthorized' }) };
  const parsed = parseVideo(action, args); if ('error' in parsed) return { error: json(400, parsed) };
  const c = await readCampaign(deps, parsed.req.campaignId); if (!c) return { error: json(404, { error: 'not_found' }) };
  const st = isObj(c.state) ? c.state : {}; const p = (Array.isArray(st.pieces) ? st.pieces : []).find((x: Json) => isObj(x) && x.id === parsed.req.piece && x.kind === 'فيديو');
  if (!p) return { error: json(400, { error: 'bad_request', field: 'piece' }) };
  const w: Json = isObj(st.w) ? st.w : {}; chainFill(w, p);
  return { req: parsed.req, c, p, w };
}
async function videoJobs(deps: Deps, campaignId: string, piece: string): Promise<Json[]> {
  const { data } = await deps.db.from('mkt_video_jobs').select(JOB_COLS).eq('campaign_id', campaignId).eq('piece', piece).order('created_at', { ascending: true }).limit(200);
  return Array.isArray(data) ? data.filter(isObj) : [];
}
const openJobs = (jobs: Json[]) => jobs.filter((j) => j.status === 'queued' || j.status === 'running');
async function newJob(deps: Deps, who: Who, req: Json, row: Json): Promise<Json | null> {
  const { data, error } = await deps.db.from('mkt_video_jobs').insert({ campaign_id: req.campaignId, piece: req.piece, status: 'running', created_by: who.uid, created_at: deps.now(), updated_at: deps.now(), ...row }).select(JOB_COLS).single();
  return error || !isObj(data) ? null : data;
}
// a run row a generation call (decision 64): the throttle applies, no credits
// a direct provider's run (usd > 0) is reserved in USD against the content cap first (security review: no paid call outside the cap)
// a tool that bills in credits (Magnific's API, Runway, Kling — decision 12): its credits reserved on its own monthly cap (0187), the
// run row marked with the tool either way; a refusal names its tool and, when the tool says why in our own words (Higgsfield — phase F:
// the key · the balance · the model · the input · blocked · its queue), that word — never the tool's own text
const WHY = /^(auth|balance|model|input|blocked|queue|upload|price|concat|clips|music)$/; // price: Higgsfield gives no price for the model · concat / clips: the system's own cut (7 Dec) · music: the music it lays under the video (14 Dec)
// vo.cents: the tool's «credits» are US cents (Higgsfield — phase F: its own monthly cap in USD) — its cap said back in dollars
type VOpts = { tool?: string; credits?: number; cap?: number | null; cents?: boolean };
async function videoRun(deps: Deps, who: Who, label: string, work: (run: number) => Promise<Json>, usd = 0, usdCap: number | null = null, vo: VOpts = {}): Promise<Response> {
  const row = { created_by: who.uid, action: 'image', source: 'video', label };
  const credited = typeof vo.credits === 'number' && vo.credits > 0 && !!vo.tool;
  const run = credited ? await startRunCredits(deps, row, vo.tool as string, vo.cap ?? null, vo.credits as number) : usd > 0 ? await startRunUsd(deps, row, usd, usdCap) : await startRun(deps, row, 0, null);
  const $ = (n: number | null) => (n == null ? null : vo.cents ? Math.round(n) / 100 : n);
  if (run.result === 'cap') return credited ? json(402, { error: 'credit_cap', tool: vo.tool, cap: $(vo.cap ?? null), used: 'used' in run ? $(Number(run.used) || 0) : null, need: $(vo.credits as number), ...(vo.cents ? { unit: 'usd' } : {}) }) : json(402, { error: 'ai_cap' });
  if (run.result === 'busy') return json(429, { error: 'busy' });
  if (run.result !== 'ok') return json(502, { error: 'ai_error' });
  try {
    const out = await work(run.id);
    await finishRun(deps, run.id, { status: 'ok', credits: credited ? vo.credits : 0, cost_usd: usd, output: out, ...(vo.tool ? { tool: vo.tool } : {}) });
    return json(200, { result: 'ok', ...out });
  } catch (e) {
    if (e instanceof BridgeError) { await finishRun(deps, run.id, { status: 'error', error: e.kind, credits: 0, cost_usd: 0 }); return bridgeFail(e); }
    if (e instanceof ProviderError) {
      await finishRun(deps, run.id, { status: 'error', error: e.kind, credits: 0, cost_usd: 0, output: { status: e.status, detail: e.detail } });
      return json(e.kind === 'not_configured' ? 503 : e.kind === 'busy' ? 429 : e.kind === 'refused' ? 200 : 502, e.kind === 'refused' ? { result: 'refused' }
        : { error: e.kind, status: e.status, ...(vo.tool ? { provider: vo.tool } : {}), ...(typeof e.detail === 'string' && WHY.test(e.detail) ? { why: e.detail } : {}) });
    }
    await finishRun(deps, run.id, { status: 'error', error: 'failed', credits: 0, cost_usd: 0 }); throw e;
  }
}
// a campaign image (a scene's key frame) onto Magnific by a signed link → its creation identifier
async function keyframeRef(deps: Deps, token: string, campaignId: string, path: string, name: string): Promise<string | null> {
  if (!campaignPathOk(campaignId, path)) return null;
  const { data: sg } = await deps.db.storage.from(MKT_BUCKET).createSignedUrl(path, UPLOAD_LINK_SECONDS);
  const url = typeof sg?.signedUrl === 'string' && /^https:\/\//.test(sg.signedUrl) ? sg.signedUrl : null; if (!url) return null;
  return uploadedId(await deps.bridge!.callTool(token, 'creations_upload_image', { url, fileName: name, folderReference: projectRef(deps.env) }));
}
const firstId = (data: Json, what: string) => { const ids = queuedIds(data); if (!ids.length) throw new BridgeError('mcp_error', null, what + ': no identifier'); return ids[0]; };

// ---- the campaign's video tool (docs/superpowers/plans/2026-11-30-video-tools.md, phase A — Safwat 30 Nov): the tool and model the
// campaign chose (w.media.video.tool — decision 1), else an old campaign's settings provider (videoPick, as before); a tool not linked
// or paused answers 503 not_configured, the Space's clips are made on Magnific itself («هات النتائج»)
const VT = (globalThis as any).IBVideoTools;
type VPick = { tool: string; model: string; own: boolean };
// ز2 (decision 46): a campaign with no tool of its own takes the admin's default tool (settings «ai».video — IBVideoTools.defaultOf)
// before the old settings provider; its model then one that makes «من صورة» when the tool does (such a campaign's scenes have frames)
const videoDefault = (cfg: ImgCfg): Json | null => VT.defaultOf(isObj(cfg.ai) ? (cfg.ai as Json).video : null);
function campaignTool(cfg: ImgCfg, w: Json, p: Json): VPick {
  const vt: Json = isObj(w.media) && isObj(w.media.video) ? w.media.video : {};
  const own = typeof vt.tool === 'string' && VT.tool(vt.tool) ? vt.tool as string : null;
  const def = own ? null : videoDefault(cfg);
  const vd = videoPick(cfg.ai); const tool: string = own ?? (def ? String(def.tool) : VT.fromProvider(vd.provider));
  const pm = typeof p.model === 'string' ? p.model : '';
  const known: string | null = VT.canon(tool, pm); // its own id, or one from before phase F read as its API model (Higgsfield's old map)
  if (known) return { tool, model: known, own: !!own };
  if (def) return { tool, model: VT.toolWays(tool).includes('image') ? (VT.modelFor(tool, 'image', String(def.model)) ?? String(def.model)) : String(def.model), own: false };
  if (!own && tool === 'veo' && VT.has('veo', String(vd.model))) return { tool, model: String(vd.model), own: false };
  return { tool, model: VT.model(tool, '').id, own: !!own };
}
// phase ز (Safwat 5 Dec — the way first, then the tool, then its model; each scene its own: decisions 37 and 38): a scene's way, tool and
// model — its own pick (s.pick = { way, tool, model }, the member's for this scene) when the tool and the model are the catalog's and
// the model makes the way, else the campaign's (its tool and model, and its way — an old campaign's = «من صورة» when its model makes
// it: its clips were all from the scene's frame)
type SPick = VPick & { way: string; scene: boolean };
function scenePick(cfg: ImgCfg, w: Json, p: Json, k: number): SPick {
  const base = campaignTool(cfg, w, p);
  const media: Json = isObj(w.media) && isObj(w.media.video) ? w.media.video : {};
  const sc: Json = Array.isArray(p.scenes) && isObj(p.scenes[k]) ? p.scenes[k] : {};
  void sc; // phase ط1 (Safwat 6 Dec — «واحد للفيديو كله»; decision 65): a scene's own pick of phase ز is no more read
  // phase ط1 (decision 64): the way is the video's type's (IBVideoTools.typeOf — an old campaign's chained / start + end = «مشاهد متصلة»)
  const way: string = VT.typeWay(VT.typeOf(media));
  return { ...base, way: VT.supports(base.tool, base.model, way) ? way : VT.wayOf(base.tool, base.model, way), scene: false };
}
// «مشاهد متصلة» (decision 64 — «صورة النهاية = بداية اللي بعده»): a scene after the first with no start frame of its own starts from the
// one before's end (the page writes both sides; this keeps a campaign saved before that whole)
function chainFill(w: Json, p: Json) {
  const media: Json = isObj(w.media) && isObj(w.media.video) ? w.media.video : {};
  if (VT.typeOf(media) !== 'chain' || !Array.isArray(p.scenes)) return;
  for (let k = 1; k < p.scenes.length; k++) { const a = p.scenes[k - 1]; const b = p.scenes[k]; if (isObj(a) && isObj(b) && !b.img && typeof a.end === 'string') b.img = a.end; }
}
// phase ط2 (decisions 69–70): «فيديو كامل» — a piece of the type whose storyboard is approved is made as one scene (boardScene: its shots'
// frames first, then the product photos, as the references; the shots in order and the reference video's words as its prompt) → the
// piece to make it from; a storyboard not approved or a shot with no frame refused before anything is asked; another type = null
function fullPiece(w: Json, p: Json): { p: Json } | { error: Response } | null {
  const media: Json = isObj(w.media) && isObj(w.media.video) ? w.media.video : {};
  if (VT.typeOf(media) !== 'full') return null;
  if (!(isObj(p.board) && p.board.ok === true)) return { error: json(400, { error: 'bad_request', field: 'board' }) };
  const vs = boardScene(p, media); if (!vs) return { error: json(400, { error: 'bad_request', field: 'image' }) };
  return { p: { ...p, method: 'full', scenes: [vs] } };
}
// Safwat 12 Dec («الفيديو مش جاهز للنشر خالص»): a clip's words on a tool other than Magnific — Magnific's own (toolPrompt: the brand,
// the way's rule, no words on the screen, the camera, the notes), never the scene's on-screen words for the model to write (it wrote
// the Arabic wrong); the piece's music the model's own on a one-take video (its only sound there — no mix: musicStyle)
const oneTake = (p: Json) => p.method === 'full' || (Array.isArray(p.scenes) && p.scenes.length === 1);
// Safwat 14 Dec («عايز المزيكا تبقي واحدة ف الفيديو كامل ف كل الحالات»): a clip of a joined video (several clips) is asked with no sound —
// its music would stop at its cut; the piece's one music track goes under the whole video (the assembly mutes what a model sends anyway)
// the video's instructions for Magnific's own clip words: the picked templates (tplText, videoClip) then the member's own
const notesOf = (media: Json) => [typeof media.tplText === 'string' ? media.tplText : '', typeof media.notes === 'string' ? media.notes : ''].filter(Boolean).join(' — ');
const clipSound = (media: Json, p: Json) => media.voice !== 'upload' && oneTake(p);
const clipWords = (sc: Json, p: Json, w: Json, media: Json, way: string, audio: boolean, max: number) =>
  toolPrompt(sc, p, w, { way, audio, notes: media.notes, tpl: typeof media.tplText === 'string' ? media.tplText : '', music: audio && oneTake(p) ? musicStyle(p.music) : null }, max);
// Magnific's one call with every scene (its multi-shot — the piece's «طريقة التوليد»): only when every scene is made by the account's
// credits from its frame with the piece's model (a scene of its own on another tool or way = each scene alone)
function chainedOk(cfg: ImgCfg, w: Json, p: Json): boolean {
  const m: Json = VT.model('magnific', typeof p.model === 'string' ? p.model : '') ?? {}; // the catalog's (the live list, phase ح)
  const scenes: Json[] = Array.isArray(p.scenes) ? p.scenes : [];
  // phase ط1 (decision 64): «مشاهد متصلة» is made by the scenes' frames, a clip each — Magnific's one call no more (the page writes
  // «separate»; a piece saved before with «chained» is a clip a scene too)
  return false && p.method === 'chained' && isObj(m.mg) && m.mg.multishot === true && scenes.length > 0
    && scenes.every((_: Json, i: number) => { const s = scenePick(cfg, w, p, i); return s.tool === 'magnific' && s.way === 'image' && s.model === m.id; });
}
// phase ح (decisions 54 and 56–57): a scene's video_generate arguments on Magnific for its way — what the way and the model need checked
// first; with no token (a price) its files are placeholders, with one (a clip) each goes up to the project: the start and end frames by
// a signed link, the reference images (a product photo by its site link, its bytes when the link is refused), the video by its bytes
async function mgScene(deps: Deps, cid: string, p: Json, w: Json, k: number, pick: SPick, token: string | null): Promise<{ args: Json; start: string | null } | { error: Response }> {
  const media: Json = isObj(w.media) && isObj(w.media.video) ? w.media.video : {};
  const scenes: Json[] = Array.isArray(p.scenes) ? p.scenes : []; const sc: Json = isObj(scenes[k]) ? scenes[k] : null as unknown as Json;
  if (!sc) return { error: json(400, { error: 'bad_request', field: 'scene' }) };
  const spec = VT.model('magnific', pick.model); const way = pick.way; const need: Json = VT.needsOf('magnific', spec.id, way);
  const img = (way === 'image' || way === 'firstlast') && typeof sc.img === 'string' && campaignPathOk(cid, sc.img) ? sc.img : null;
  const end = way === 'firstlast' && typeof sc.end === 'string' && campaignPathOk(cid, sc.end) ? sc.end : null;
  const src = way === 'ref' && isObj(sc.src) && hfSourceOk(cid, sc.src.path) ? String(sc.src.path) : null;
  const refList: Json[] = VT.takesRefs('magnific', spec.id, way) ? sceneRefs(p, sc, media, cid, VT.refsMax('magnific', spec.id)) : [];
  if (need.img && !img) return { error: json(400, { error: 'bad_request', field: 'image' }) };
  if (need.end && !end) return { error: json(400, { error: 'bad_request', field: 'end' }) };
  if (need.src && !src) return { error: json(400, { error: 'bad_request', field: 'source' }) };
  if (need.refs && !refList.length) return { error: json(400, { error: 'bad_request', field: 'refs' }) };
  const keys: Json = { start: null, end: null, video: null, refs: [] };
  if (!token) {
    keys.start = img ? MG_PH.start : null; keys.end = end ? MG_PH.end : null; keys.video = src ? MG_PH.video : null;
    keys.refs = refList.map((x, i) => ({ type: x.product ? 'product' : 'image', url: 'ibtekrQuoteRef' + i }));
  } else {
    const ext = (path: string) => path.split('.').pop();
    if (img) { keys.start = await keyframeRef(deps, token, cid, img, 'scene-' + (k + 1) + '.' + ext(img)); if (!keys.start) throw new BridgeError('mcp_error', null, 'start frame upload'); }
    if (end) { keys.end = await keyframeRef(deps, token, cid, end, 'scene-' + (k + 1) + '-end.' + ext(end)); if (!keys.end) throw new BridgeError('mcp_error', null, 'end frame upload'); }
    let n = 0;
    for (const x of refList) {
      n += 1; let id: string | null = null; const name = 'scene-' + (k + 1) + '-ref-' + n;
      if (x.path) id = await keyframeRef(deps, token, cid, String(x.path), name + '.' + ext(String(x.path)));
      else if (x.product) {
        const url = await productUrl(deps, Number(x.product));
        if (url) { try { id = uploadedId(await deps.bridge!.callTool(token, 'creations_upload_image', { url, fileName: name + '.jpg', folderReference: projectRef(deps.env) })); } catch (e) { if (!(e instanceof BridgeError) || e.kind !== 'mcp_error') throw e; } }
        if (!id) { const ph = await productPhoto(deps, Number(x.product)); if (ph) id = await bridgeUploadBytes(deps, token, ph.bytes, ph.mime, name + '.' + extOf(ph.mime)); }
      }
      if (id && REF.test(id)) (keys.refs as Json[]).push({ type: x.product ? 'product' : 'image', url: id });
    }
    if (need.refs && !(keys.refs as Json[]).length) throw new BridgeError('mcp_error', null, 'references upload');
    if (src) { const b = await hfVideoBytes(deps, src); if (!b) return { error: json(400, { error: 'bad_request', field: 'source' }) }; keys.video = await bridgeUploadBytes(deps, token, b, 'video/mp4', 'scene-' + (k + 1) + '-ref.mp4'); }
  }
  const args = mgArgs({ spec, way, size: p.size, quality: VT.quality('magnific', spec.id, media.quality), scene: sc, piece: p, w, notes: notesOf(media), keys, folder: token ? projectRef(deps.env) : null, sound: clipSound(media, p) });
  if (!args) return { error: json(400, { error: 'bad_request', field: 'way', way }) };
  return { args, start: keys.start as string | null };
}
// a credits tool's monthly cap (settings «ai» video_credits.<tool>, decision 12) — null = none
const creditCap = (cfg: ImgCfg, tool: string): number | null => { const c = isObj(cfg.ai) && isObj(cfg.ai.video_credits) ? cfg.ai.video_credits[tool] : null; return Number.isInteger(c) && c >= 0 ? c : null; };
async function startRunCredits(deps: Deps, row: Json, tool: string, cap: number | null, credits: number) {
  if (deps.test) return await testRun(deps, row);
  const { data, error } = await deps.db.rpc('ai_video_credits_start', { p_row: withModel(row), p_tool: tool, p_cap: cap, p_credits: credits, p_throttle: THROTTLE, p_window_minutes: THROTTLE_MINUTES });
  if (error || !isObj(data)) return { result: 'error' as const };
  const id = Number(data.id);
  if (data.result === 'ok' && Number.isInteger(id)) return { result: 'ok' as const, id };
  return { result: data.result === 'busy' ? 'busy' as const : data.result === 'cap' ? 'cap' as const : 'error' as const, used: Number(data.used) || 0 };
}
// video tools phase F (Safwat 3 Dec — «عايز ابدل mcp ب api» · «حطلي موديلات الفيديوهات بس»): Higgsfield with its API key — one
// field pasted as-is from «الربط بالمنصات» (Vault app_higgsfield → HIGGSFIELD_API_KEY; a paused Higgsfield has none — app_secret_env)
const hfOn = (deps: Deps) => !!deps.higgsfield && higgsfieldLinked(deps.env);
// its own monthly cap in USD (Safwat: «حد لوحده لـ Higgsfield» — the settings row «ai» video_usd.higgsfield, dollars; IBVideoCaps):
// reserved in cents on ai_video_credits_start (0187) — not on the AI budget, so a Higgsfield month never stops the assistants
const usdCapCents = (cfg: ImgCfg, tool: string): number | null => { const c = isObj(cfg.ai) && isObj(cfg.ai.video_usd) ? Number(cfg.ai.video_usd[tool]) : NaN; return Number.isFinite(c) && c >= 0 ? Math.round(c * 100) : null; };
const HF_SOURCE_MAX = 50 * 1024 * 1024; // a source video (the upload's own limit — the function's memory)
const HF_RESEND_MS = 24 * 3600 * 1000; // a clip sent with no answer is asked again with its key for a day at most
// a scene's source video: one the member uploaded (<campaign>/src-<random>.mp4) or a clip made before in the campaign (vid-…mp4)
const hfSourceOk = (cid: string, path: unknown) => typeof path === 'string' && (new RegExp('^' + cid + '/src-[a-z0-9]{8,24}\\.mp4$').test(path) || (videoPathOk(cid, path) && /\.mp4$/i.test(path)));
async function hfVideoBytes(deps: Deps, path: string): Promise<Uint8Array | null> {
  const { data, error } = await deps.db.storage.from(MKT_BUCKET).download(path);
  if (error || !data || data.size > HF_SOURCE_MAX) return null;
  const bytes = new Uint8Array(await data.arrayBuffer()); return bytes.length && bytes.length <= HF_SOURCE_MAX ? bytes : null;
}
async function signedOf(deps: Deps, path: string): Promise<string | null> {
  const { data: sg } = await deps.db.storage.from(MKT_BUCKET).createSignedUrl(path, FAL_IMAGE_SECONDS);
  return typeof sg?.signedUrl === 'string' && /^https:\/\//.test(sg.signedUrl) ? sg.signedUrl : null;
}
// a scene's request to Higgsfield from the campaign and the catalog (IBVideoTools — `hf`): its files by Higgsfield's own upload ('upload'
// — for a clip) or our signed links ('sign' — for a price, nothing uploaded); the sound, the quality (720p unless the campaign picked
// another), the shape (the campaign's size) and a style as the campaign has them. → { body, audio } | { error } — something the way or
// the model needs and the scene / campaign has not got (nothing sent, nothing uploaded). Phase ح (decision 55): the scene's way says what
// goes — its start frame (where the model takes one), its end frame («صورة بداية + صورة نهاية»), its reference images («صور + برومت» and
// beside a video — its own, else the video's «صور أو لينكات للاستخدام», else its frame: sceneRefs), its video («فيديو مرجعي»)
async function hfPrepare(deps: Deps, cid: string, p: Json, w: Json, k: number, m: Json, mode: 'upload' | 'sign', way = 'image'): Promise<{ body: Json; audio: boolean } | { error: Response }> {
  const media: Json = isObj(w.media) && isObj(w.media.video) ? w.media.video : {};
  const scenes: Json[] = Array.isArray(p.scenes) ? p.scenes.filter(isObj) : []; const sc = scenes[k];
  if (!sc) return { error: json(400, { error: 'bad_request', field: 'scene' }) };
  const S: Json = m.hf; const need: Json = VT.needsOf('higgsfield', m.id, way);
  const img = typeof sc.img === 'string' && campaignPathOk(cid, sc.img) ? sc.img : null;
  const end = typeof sc.end === 'string' && campaignPathOk(cid, sc.end) ? sc.end : null;
  const src = isObj(sc.src) && hfSourceOk(cid, sc.src.path) ? String(sc.src.path) : null;
  const refList: Json[] = VT.takesRefs('higgsfield', m.id, way) ? sceneRefs(p, sc, media, cid, VT.refsMax('higgsfield', m.id)) : [];
  if (need.img && !img) return { error: json(400, { error: 'bad_request', field: 'image' }) };
  if (need.end && !end) return { error: json(400, { error: 'bad_request', field: 'end' }) };
  if (need.src && !src) return { error: json(400, { error: 'bad_request', field: 'source' }) };
  if (need.refs && !refList.length) return { error: json(400, { error: 'bad_request', field: 'refs' }) };
  const preset = typeof media.preset === 'string' ? media.preset : null;
  if (S.preset && !preset) return { error: json(400, { error: 'bad_request', field: 'preset' }) };
  const wantImg = !!img && !!S.img && way !== 'text' && way !== 'refimg';
  const wantEnd = way === 'firstlast' && !!end; const wantVid = !!src && !!S.vid;
  let image: string | null = null; let endUrl: string | null = null; let video: string | null = null; const refs: string[] = [];
  if (mode === 'sign') {
    image = wantImg ? await signedOf(deps, img as string) : null; endUrl = wantEnd ? await signedOf(deps, end as string) : null; video = wantVid ? await signedOf(deps, src as string) : null;
    for (const x of refList) { const u = x.path ? await signedOf(deps, String(x.path)) : x.product ? await productUrl(deps, Number(x.product)) : null; if (u) refs.push(u); }
  } else {
    const up = async (path: string) => { const f = await download(deps.db, MKT_BUCKET, path); return f ? await deps.higgsfield!.upload(f.bytes) : null; };
    if (wantImg) { image = await up(img as string); if (!image) return { error: json(400, { error: 'bad_request', field: 'image' }) }; }
    if (wantEnd) { endUrl = await up(end as string); if (!endUrl) return { error: json(400, { error: 'bad_request', field: 'end' }) }; }
    for (const x of refList) { const f = x.path ? await download(deps.db, MKT_BUCKET, String(x.path)) : x.product ? await productPhoto(deps, Number(x.product)) : null; if (f) refs.push(await deps.higgsfield!.upload(f.bytes)); }
    if (wantVid) { const b = await hfVideoBytes(deps, src as string); if (!b) return { error: json(400, { error: 'bad_request', field: 'source' }) }; video = await deps.higgsfield!.upload(b); }
  }
  if (need.refs && !refs.length) return { error: json(400, { error: 'bad_request', field: 'refs' }) };
  const audio = clipSound(media, p) && !!m.audio; // the model's own sound only when the campaign wants it (decision 8), and a one-take video
  const prompt = clipWords(sc, p, w, media, way, audio, 2500); // the model's own limit (higgsfieldInput — pmax)
  const body = higgsfieldInput(m, { prompt, image, end: endUrl, refs, video, way, seconds: Number(sc.d) || 5, audio,
    quality: VT.quality('higgsfield', m.id, media.quality), shape: VT.shape('higgsfield', m.id, String(p.size ?? '9:16'), !!image), preset });
  if (!body) return { error: json(400, { error: 'bad_request', field: need.img && !image ? 'image' : need.src && !video ? 'source' : 'model' }) };
  return { body, audio };
}
// a product's photo link for a price (the mirror's https image on an allowed host — productPhoto's rule, nothing fetched)
async function productUrl(deps: Deps, productId: number): Promise<string | null> {
  const { data } = await deps.db.from('products').select('id, image_url').eq('id', productId).maybeSingle();
  let url: URL | null = null;
  try { url = isObj(data) && typeof data.image_url === 'string' ? new URL(data.image_url) : null; } catch { url = null; }
  return url && url.protocol === 'https:' && !url.username && !url.password && photoHosts(deps.env).has(url.hostname.toLowerCase()) ? url.href : null;
}
// Higgsfield's own price refused before any spend: the key (401) = not linked, its queue or a blocked model = busy, the rest = no quote
const hfQuoteFail = (e: unknown) => (e instanceof ProviderError && e.kind === 'not_configured' ? json(503, { error: 'not_configured', configured: false, provider: 'higgsfield' })
  : e instanceof ProviderError && e.kind === 'busy' ? json(429, { error: 'busy', provider: 'higgsfield', ...(typeof e.detail === 'string' && WHY.test(e.detail) ? { why: e.detail } : {}) })
  : json(502, { error: 'quote', provider: 'higgsfield', ...(e instanceof ProviderError && typeof e.detail === 'string' && WHY.test(e.detail) ? { why: e.detail } : {}) }));
// a submission whose answer was lost (a timeout, the network, Higgsfield's 5xx): it may have been taken — asked again only with the
// same key and body (Idempotent requests: the first request comes back, never a second clip); its queue full (429) or a refusal = not taken
const hfUnsure = (e: unknown) => e instanceof ProviderError && e.kind === 'busy' && (e.detail === 'timeout' || e.detail === 'network' || (typeof e.status === 'number' && e.status >= 500));
// a clip Higgsfield never charges (failed · nsfw · canceled · not on the account): its reserved cents back on the cap
async function hfRefund(deps: Deps, run: unknown) {
  const id = Number(run); if (!Number.isInteger(id) || id <= 0) return;
  const { error } = await deps.db.from('ai_runs').update({ credits: 0 }).eq('id', id).eq('tool', 'higgsfield');
  if (error) console.error('ai_runs refund failed', error.code ?? '');
}
// a job's data once Higgsfield took the request: its body and key are no longer needed (the request id is the job's thread)
const hfQuiet = (d: Json) => { const o = { ...d }; delete o.hf_body; delete o.hf_idem; return o; };

async function videoClip(deps: Deps, who: Who, args: Json) {
  const got = await videoPiece(deps, who, 'clip', args); if ('error' in got) return got.error;
  const { req, w } = got; const bridge = deps.bridge;
  // phase ط2 (decision 70): «فيديو كامل» — the approved storyboard made into one clip (its frames and the product photos the references)
  const fp = fullPiece(w, got.p); if (fp && 'error' in fp) return fp.error;
  const full = !!fp; const p: Json = fp ? fp.p : got.p; if (full) req.scene = 0;
  const scenes: Json[] = Array.isArray(p.scenes) ? p.scenes : []; if (!scenes.length || !scenes.every(isObj)) return json(400, { error: 'bad_request', field: 'scenes' });
  const cfg = await settingsOf(deps); const chained = chainedOk(cfg, w, p);
  if (!chained && (req.scene == null || !scenes[req.scene])) return json(400, { error: 'bad_request', field: 'scene' });
  const jobs = await videoJobs(deps, req.campaignId, req.piece); if (openJobs(jobs).length >= MAX_OPEN_JOBS) return json(409, { error: 'busy_piece', open: openJobs(jobs).length });
  const media0: Json = isObj(w.media) && isObj(w.media.video) ? w.media.video : {};
  // Safwat 27 Dec («التعليمات … يلتزم بيها»): the video's picked instruction templates go with every clip's words (clipWords — `tplText`),
  // read on the server from the admin's settings like the images'
  const media: Json = { ...media0, tplText: templateNotes(cfg.rules, media0, true) };
  if (isObj(w.media)) w.media = { ...w.media, video: media };
  // phase ز (decisions 37, 38 and 42): the scene's own way, tool and model — what the way takes from the scene is there before anything
  // is asked: its frame for «من صورة» and «حركته على صورة المنتج», its video for the three «من فيديو مرجعي»; «من وصف بس» sends no frame
  const pick = scenePick(cfg, w, p, chained ? 0 : req.scene); const way = pick.way; const need = VT.needsOf(pick.tool, pick.model, way);
  if (!VT.supports(pick.tool, pick.model, way)) return json(400, { error: 'bad_request', field: 'way', way });
  const frame = chained ? scenes[0] : scenes[req.scene];
  const img = way !== 'text' && typeof frame.img === 'string' ? frame.img : null;
  if (need.img && !img) return json(400, { error: 'bad_request', field: 'image' });
  if (need.src && !(isObj(frame.src) && hfSourceOk(req.campaignId, frame.src.path))) return json(400, { error: 'bad_request', field: 'source' });
  if (pick.tool === 'space') return json(400, { error: 'bad_request', field: 'tool', tool: 'space' }); // the Space's clips are made on Magnific itself
  if (full && pick.tool !== 'magnific' && pick.tool !== 'higgsfield') return json(400, { error: 'bad_request', field: 'tool', tool: pick.tool }); // phase ط1: the three tools
  if (pick.tool === 'veo') { // phase 11 (decision 15): Google Veo with the Gemini key — a scene at a time (no multi-shot), the operation kept on the job and finished by video_poll
    if (!deps.veo || !deps.env.GEMINI_API_KEY?.trim()) return json(503, { error: 'not_configured', configured: false, provider: 'veo' });
    if (chained) return json(400, { error: 'bad_request', field: 'method' });
    const sc = scenes[req.scene]; const seconds = veoSeconds(VT.clipSeconds('veo', pick.model, Number(sc.d) || 5));
    const usd = Math.round(((VEO_USD_PER_SECOND as Record<string, number>)[pick.model] ?? 0.4) * seconds * 1e6) / 1e6;
    // from the scene's frame («من صورة») or its words alone («من وصف بس» — no image sent, decision 39)
    if (img && !campaignPathOk(req.campaignId, img)) return json(400, { error: 'bad_request', field: 'image' });
    const key = img ? await download(deps.db, MKT_BUCKET, img) : null;
    if (img && !key) return json(400, { error: 'bad_request', field: 'image' });
    const prompt = clipWords(sc, p, w, media, img ? 'image' : 'text', clipSound(media, p), 1500);
    return await videoRun(deps, who, videoLabel(p, full ? 'الفيديو كامل' : 'المشهد ' + (req.scene + 1)), async () => {
      const op = await deps.veo!.start({ model: pick.model, prompt, image: key ? { bytes: key.bytes, mime: key.mime } : null, aspect: String(p.size ?? '9:16'), seconds });
      const job = await newJob(deps, who, req, { kind: 'clip', scene: req.scene, creation_ref: null, data: { model: pick.model, provider: 'veo', veo_op: op, duration: seconds, ratio: veoAspect(String(p.size ?? '9:16')) } });
      if (!job) throw new Error('db mkt_video_jobs');
      return { job: jobView(job) };
    }, usd, cfg.usdCap, { tool: 'veo' });
  }
  if (pick.tool === 'fal') { // video tools phase B: fal.ai with its key — a scene at a time (no multi-shot), the key frame by a signed link (fal fetches it when the request runs), the request's URLs kept on the job and finished by video_poll
    if (!deps.fal || !deps.env.FAL_KEY?.trim()) return json(503, { error: 'not_configured', configured: false, provider: 'fal' });
    if (chained) return json(400, { error: 'bad_request', field: 'method' });
    if (!img || !campaignPathOk(req.campaignId, img)) return json(400, { error: 'bad_request', field: 'image' }); // from the scene's frame only
    const sc = scenes[req.scene]; const seconds = VT.clipSeconds('fal', pick.model, Number(sc.d) || 5);
    // the model's own sound only when the campaign wants it (video tools decision 8) — silent clips cost less on fal
    const audio = clipSound(media, p) && VT.audio('fal', pick.model);
    const usd = Number(VT.estimate('fal', pick.model, [seconds], { audio }).amount) || 0;
    const { data: sg } = await deps.db.storage.from(MKT_BUCKET).createSignedUrl(img, FAL_IMAGE_SECONDS);
    const image = typeof sg?.signedUrl === 'string' && /^https:\/\//.test(sg.signedUrl) ? sg.signedUrl : null;
    if (!image) return json(400, { error: 'bad_request', field: 'image' });
    const prompt = clipWords(sc, p, w, media, 'image', audio, 1500);
    const input = falInput(pick.model, { prompt, image, seconds, audio });
    if (!input) return json(400, { error: 'bad_request', field: 'model' });
    return await videoRun(deps, who, videoLabel(p, full ? 'الفيديو كامل' : 'المشهد ' + (req.scene + 1)), async () => {
      const q = await deps.fal!.submit(pick.model, input);
      const job = await newJob(deps, who, req, { kind: 'clip', scene: req.scene, creation_ref: null, data: { model: pick.model, provider: 'fal', fal_request: q.request, fal_status: q.status, fal_result: q.result, duration: seconds, ratio: String(p.size ?? '9:16'), audio } });
      if (!job) throw new Error('db mkt_video_jobs');
      return { job: jobView(job) };
    }, usd, cfg.usdCap, { tool: 'fal' });
  }
  if (pick.tool === 'runway') { // video tools phase D: Runway with its key — a scene at a time (no multi-shot), the key frame by a signed link, the task id kept on the job and finished by video_poll; its credits reserved on Runway's monthly cap (decision 12)
    if (!deps.runway || !deps.env.RUNWAYML_API_SECRET?.trim()) return json(503, { error: 'not_configured', configured: false, provider: 'runway' });
    if (chained) return json(400, { error: 'bad_request', field: 'method' });
    if (!img || !campaignPathOk(req.campaignId, img)) return json(400, { error: 'bad_request', field: 'image' }); // from the scene's frame only
    const sc = scenes[req.scene]; const seconds = VT.clipSeconds('runway', pick.model, Number(sc.d) || 5);
    const audio = clipSound(media, p) && VT.audio('runway', pick.model); // the model's own sound only when the campaign wants it (a one-take video)
    const credits = Number(VT.estimate('runway', pick.model, [seconds], { audio }).amount) || 0;
    const { data: sg } = await deps.db.storage.from(MKT_BUCKET).createSignedUrl(img, FAL_IMAGE_SECONDS);
    const image = typeof sg?.signedUrl === 'string' && /^https:\/\//.test(sg.signedUrl) ? sg.signedUrl : null;
    if (!image) return json(400, { error: 'bad_request', field: 'image' });
    const prompt = clipWords(sc, p, w, media, 'image', audio, 1000); // Runway's promptText: 1000 characters
    const body = runwayInput(pick.model, { prompt, image, seconds, audio, size: String(p.size ?? '9:16') });
    if (!body) return json(400, { error: 'bad_request', field: 'model' });
    return await videoRun(deps, who, videoLabel(p, full ? 'الفيديو كامل' : 'المشهد ' + (req.scene + 1)), async () => {
      const task = await deps.runway!.submit(body);
      const job = await newJob(deps, who, req, { kind: 'clip', scene: req.scene, creation_ref: null, data: { model: pick.model, provider: 'runway', runway_task: task, duration: body.duration, ratio: body.ratio, audio, credits } });
      if (!job) throw new Error('db mkt_video_jobs');
      return { job: jobView(job) };
    }, 0, null, { tool: 'runway', credits, cap: creditCap(cfg, 'runway') });
  }
  if (pick.tool === 'kling') { // video tools phase E: Kling direct with its key — a scene at a time, the key frame by a signed link (JPEG / PNG — Kling takes no WebP), the task id kept on the job and finished by video_poll; its Units reserved on Kling's monthly cap (decision 12)
    if (!deps.kling || !deps.env.KLING_API_KEY?.trim()) return json(503, { error: 'not_configured', configured: false, provider: 'kling' });
    if (chained) return json(400, { error: 'bad_request', field: 'method' });
    if (!img || !campaignPathOk(req.campaignId, img)) return json(400, { error: 'bad_request', field: 'image' }); // from the scene's frame only
    if (!/\.(png|jpe?g)$/i.test(img)) return json(400, { error: 'bad_request', field: 'image_type' }); // an uploaded WebP frame: Kling takes JPEG / PNG only
    const sc = scenes[req.scene]; const seconds = VT.clipSeconds('kling', pick.model, Number(sc.d) || 5);
    const audio = clipSound(media, p) && VT.audio('kling', pick.model); // the model's own sound only when the campaign wants it (a one-take video)
    const credits = Number(VT.estimate('kling', pick.model, [seconds], { audio }).amount) || 0;
    const { data: sg } = await deps.db.storage.from(MKT_BUCKET).createSignedUrl(img, FAL_IMAGE_SECONDS);
    const image = typeof sg?.signedUrl === 'string' && /^https:\/\//.test(sg.signedUrl) ? sg.signedUrl : null;
    if (!image) return json(400, { error: 'bad_request', field: 'image' });
    const prompt = clipWords(sc, p, w, media, 'image', audio, 2500); // Kling's prompt: 2500 characters
    const body = klingInput(pick.model, { prompt, image, seconds, audio });
    if (!body) return json(400, { error: 'bad_request', field: 'model' });
    return await videoRun(deps, who, videoLabel(p, full ? 'الفيديو كامل' : 'المشهد ' + (req.scene + 1)), async () => {
      const task = await deps.kling!.submit(pick.model, body);
      const job = await newJob(deps, who, req, { kind: 'clip', scene: req.scene, creation_ref: null, data: { model: pick.model, provider: 'kling', kling_task: task, duration: body.settings.duration, resolution: body.settings.resolution, audio, credits } });
      if (!job) throw new Error('db mkt_video_jobs');
      return { job: jobView(job) };
    }, 0, null, { tool: 'kling', credits, cap: creditCap(cfg, 'kling') });
  }
  if (pick.tool === 'higgsfield') { // video tools phase F: Higgsfield with its API key — a scene at a time: its frame and source video through Higgsfield's upload, its own price, the cents reserved on its own cap, the request kept on the job with its key and finished by video_poll
    if (!hfOn(deps)) return json(503, { error: 'not_configured', configured: false, provider: 'higgsfield' }); // not linked or paused = refused (decision 6)
    if (chained) return json(400, { error: 'bad_request', field: 'method' });
    const m = VT.model('higgsfield', pick.model);
    let prep: { body: Json; audio: boolean } | { error: Response };
    try { prep = await hfPrepare(deps, req.campaignId, p, w, req.scene, m, 'upload', way); } catch (e) { return hfQuoteFail(e); }
    if ('error' in prep) return prep.error;
    const body = prep.body; const audio = prep.audio;
    // Higgsfield's own price of this very request (its estimate — no spend), then its cents reserved on Higgsfield's monthly cap
    let usd: number; try { usd = await deps.higgsfield!.estimate(VT.endpoint(m), body); } catch (e) { return hfQuoteFail(e); }
    const cents = Math.max(1, Math.ceil(usd * 100 - 1e-9));
    return await videoRun(deps, who, videoLabel(p, full ? 'الفيديو كامل' : 'المشهد ' + (req.scene + 1)), async (run) => {
      // the key made before the request and kept with it on the job (Idempotent requests): a lost answer is asked again with it
      const idem = crypto.randomUUID();
      const job = await newJob(deps, who, req, { kind: 'clip', scene: full ? null : req.scene, creation_ref: null, data: { model: m.id, provider: 'higgsfield', hf_state: 'sending', hf_idem: idem, hf_body: body, run, usd, duration: body.duration ?? null, quality: body.resolution ?? null, audio } });
      if (!job) throw new Error('db mkt_video_jobs');
      try {
        const id = await deps.higgsfield!.submit(VT.endpoint(m), body, idem);
        const data = { ...hfQuiet(job.data), hf_request: id, hf_state: 'queued' };
        await deps.db.from('mkt_video_jobs').update({ data, updated_at: deps.now() }).eq('id', job.id);
        return { job: jobView({ ...job, data }), usd };
      } catch (e) {
        if (hfUnsure(e)) return { job: jobView({ ...job, data: hfQuiet(job.data) }), usd, unsure: true }; // kept open: video_poll asks again with the same key
        await deps.db.from('mkt_video_jobs').update({ status: 'failed', error: e instanceof ProviderError ? (typeof e.detail === 'string' && WHY.test(e.detail) ? e.detail : e.kind) : 'failed', data: hfQuiet(job.data), updated_at: deps.now() }).eq('id', job.id);
        throw e; // refused outright: never taken — the run's cents back (videoRun)
      }
    }, 0, null, { tool: 'higgsfield', credits: cents, cap: usdCapCents(cfg, 'higgsfield'), cents: true });
  }
  // Magnific's account credits through the bridge (its MCP — never its API key): phase ح (decisions 56–57) — the scene's way on the
  // catalog's model (Magnific's live list), its price from Magnific itself (simulate_cost on the same arguments, a read) reserved on
  // the cap first, then its files go up to the project and the clip is asked; Magnific's one multi-shot call for every scene from its frame
  if (!bridge) return json(503, { error: 'not_configured', configured: false });
  let token: string; try { token = await accessToken(deps); } catch (e) { return bridgeFail(e); }
  const spec = VT.model('magnific', pick.model); const quality = VT.quality('magnific', spec.id, media.quality);
  let credits: number;
  if (chained) {
    const img0 = typeof scenes[0].img === 'string' ? scenes[0].img : null; if (!img0) return json(400, { error: 'bad_request', field: 'image' });
    const qa = chainedArgs({ spec, size: p.size, quality, piece: p, w, notes: notesOf(media), scenes, imageRef: MG_PH.start, folder: null }); if (!qa) return json(400, { error: 'bad_request', field: 'method' });
    try { credits = await mgPrice(deps, token, qa); } catch (e) { return bridgeFail(e); }
  } else {
    const q = await mgScene(deps, req.campaignId, p, w, req.scene, pick, null); if ('error' in q) return q.error;
    try { credits = await mgPrice(deps, token, q.args); } catch (e) { return bridgeFail(e); }
  }
  return await videoRun(deps, who, videoLabel(p, chained ? 'المشاهد' : full ? 'الفيديو كامل' : 'المشهد ' + (req.scene + 1)), async () => {
    let a: Json; let frame: string | null;
    if (chained) {
      const img0 = String(scenes[0].img); frame = await keyframeRef(deps, token, req.campaignId, img0, 'scene-1.' + img0.split('.').pop());
      if (!frame) throw new BridgeError('mcp_error', null, 'key frame upload');
      const ca = chainedArgs({ spec, size: p.size, quality, piece: p, w, notes: notesOf(media), scenes, imageRef: frame, folder: projectRef(deps.env) });
      if (!ca) throw new BridgeError('mcp_error', null, 'no shots'); a = ca;
    } else {
      const r = await mgScene(deps, req.campaignId, p, w, req.scene, pick, token);
      if ('error' in r) throw new BridgeError('mcp_error', null, 'scene files'); a = r.args; frame = r.start;
    }
    const id = firstId((await bridge.callTool(token, 'video_generate', a)) as Json, 'video_generate');
    const job = await newJob(deps, who, req, { kind: 'clip', scene: chained || full ? null : req.scene, creation_ref: frame === id ? null : id, data: { model: spec.id, duration: a.duration, ratio: a.aspectRatio, resolution: a.resolution ?? null, method: chained ? 'chained' : full ? 'full' : 'separate', way: chained ? 'image' : pick.way, frame, credits } });
    if (!job) throw new Error('db mkt_video_jobs');
    return { job: jobView(job), credits };
  }, 0, null, { tool: 'magnific', credits, cap: creditCap(cfg, 'magnific') });
}
// phase ط2 (decision 71 — Safwat: «الفيديو يتقري بالـ AI ويتحوّل لكلام»): a «فيديو كامل»'s reference video (p.src — an MP4 of the campaign's
// own, uploaded or made) up to the linked Magnific project and read by video_analyze (a read — nothing created or charged) → its words
// for the storyboard and the clip's prompt (the page keeps them on p.refText); the words are never logged
async function videoRead(deps: Deps, who: Who, args: Json) {
  const got = await videoPiece(deps, who, 'read', args); if ('error' in got) return got.error;
  const { req, p } = got; const bridge = deps.bridge; if (!bridge) return json(503, { error: 'not_configured', configured: false });
  const src = isObj(p.src) && hfSourceOk(req.campaignId, p.src.path) ? String(p.src.path) : null;
  if (!src) return json(400, { error: 'bad_request', field: 'source' });
  let token: string; try { token = await accessToken(deps); } catch (e) { return bridgeFail(e); }
  try {
    const b = await hfVideoBytes(deps, src); if (!b) return json(400, { error: 'bad_request', field: 'source' });
    const id = await bridgeUploadBytes(deps, token, b, 'video/mp4', 'ref-' + req.piece + '.mp4');
    const r = await bridge.callTool(token, 'video_analyze', { creationIdentifiers: [id], question: READ_QUESTION }, { raw: true });
    const text = readText(r); if (!text) return json(502, { error: 'ai_error' });
    return json(200, { result: 'ok', text });
  } catch (e) { return bridgeFail(e); }
}
// the linked accounts a campaign can make video with (decision 6 — linked and not paused; names, never a key), the tools they open,
// and each credits tool's month against its cap (decision 12)
async function videoTools(deps: Deps, who: Who) {
  if (!who.mkt) return json(401, { error: 'unauthorized' });
  const cfg = await settingsOf(deps);
  const tokens = await tokensOf(deps);
  const linked: string[] = [];
  if (tokens) linked.push('magnific');
  if (hfOn(deps)) linked.push('higgsfield'); // phase F: its API key from «الربط بالمنصات» (gone while paused — app_secret_env)
  if (deps.env.GEMINI_API_KEY?.trim()) linked.push('gemini');
  if (deps.env.FAL_KEY?.trim()) linked.push('fal'); // images-01's cloudflare is an IMAGE engine: it belongs in the image tools' list, never here // phase B: its key from «الربط بالمنصات» (gone while paused — app_secret_env)
  if (deps.env.RUNWAYML_API_SECRET?.trim()) linked.push('runway'); // phase D: the same
  if (deps.env.KLING_API_KEY?.trim()) linked.push('kling'); // phase E: the same
  if (deps.env.ELEVENLABS_API_KEY?.trim()) linked.push('elevenlabs');
  const caps: Json = {};
  for (const t of ['magnific', 'runway', 'kling']) { const { data } = await deps.db.rpc('ai_video_credits_used', { p_tool: t }); caps[t] = { cap: creditCap(cfg, t), used: Number(data) || 0 }; }
  // phase F: Higgsfield's month against its own cap, in dollars (its runs hold cents)
  { const { data } = await deps.db.rpc('ai_video_credits_used', { p_tool: 'higgsfield' }); const cap = usdCapCents(cfg, 'higgsfield'); caps.higgsfield = { cap: cap == null ? null : cap / 100, used: (Number(data) || 0) / 100, unit: 'usd' }; }
  // ز2 (decision 46): the admin's default for new campaigns — the tool a campaign with no tool of its own takes (`legacy`), and the whole
  // default (`def`: the way, the tool, the model, the size, the sound) a new campaign starts with
  const def = videoDefault(cfg);
  // phase ح (decision 56): Magnific's live list as the catalog took it — the page sets it on its own copy (IBVideoTools.setLive)
  const hf = hfLiveOut('video'); const mg = liveAt && tokens ? { at: liveAt, models: liveModels } : null;
  return json(200, { result: 'ok', linked, tools: VT.linkedTools(linked).map((t: Json) => t.id), caps, legacy: def ? def.tool : VT.fromProvider(videoPick(cfg.ai).provider), def, paused: await pausedLinks(deps),
    live: mg || hf ? { ...(mg ? { magnific: mg } : {}), ...(hf ? { higgsfield: hf } : {}) } : null,
    news: await newsFor(deps, { magnific: MG_LIVE_KEY, higgsfield: HF_LIVE_KEY }), low: (await accIsLow(deps)) ? ['magnific'] : [] }); // decision 12: the account's credits make its clips too
}
// decision 34 (Safwat 5 Dec — «تبقي ظاهرة كل الادوات … مربوط او مش مربوط»): the video platforms the admin paused for a while, each with
// the moment it comes back (settings «integrations».paused — names and times only); a paused one is not linked meanwhile (app_secret_env)
const PAUSABLE = ['magnific', 'higgsfield', 'gemini', 'fal', 'runway', 'kling', 'elevenlabs'];
async function pausedLinks(deps: Deps): Promise<Json> {
  try {
    const { data } = await deps.db.from('settings').select('data').eq('section', 'integrations').maybeSingle();
    const s: Json = isObj(data) && isObj(data.data) ? data.data : {}; const p: Json = isObj(s.paused) ? s.paused : {}; const off: Json = isObj(s.off) ? s.off : {};
    const out: Json = {};
    for (const k of PAUSABLE) {
      const v = p[k]; if (off[k] === true || typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}/.test(v)) continue;
      const t = Date.parse(v); if (Number.isFinite(t) && t > Date.now()) out[k] = new Date(t).toISOString();
    }
    return out;
  } catch { return {}; }
}
// the cost of a piece's clips before «ولّد» (decision 5): each scene on its own tool and model (phase ز — decision 38), the seconds each
// clip will take — Higgsfield's own price in USD (its estimate, one ask a request's shape — phase F), Magnific's estimate, Veo's / fal.ai's
// USD; a part a tool (`parts` — its unit, amount, seconds, scenes and, for a capped tool, its month against its cap). The first part's
// fields stay at the top (a page from before phase ز reads them — one tool for the whole piece)
async function videoQuote(deps: Deps, who: Who, args: Json) {
  const got = await videoPiece(deps, who, 'quote', args); if ('error' in got) return got.error;
  const { req, w } = got; const cfg = await settingsOf(deps);
  // phase ط2 (decision 70): «فيديو كامل» = the one clip of its approved storyboard
  const fp = fullPiece(w, got.p); if (fp && 'error' in fp) return fp.error;
  const p: Json = fp ? fp.p : got.p; if (fp) req.scenes = [0];
  const scenes: Json[] = Array.isArray(p.scenes) ? p.scenes : []; if (!scenes.length || !scenes.every(isObj)) return json(400, { error: 'bad_request', field: 'scenes' });
  const idx: number[] = (req.scenes ?? scenes.map((_: Json, k: number) => k)).filter((k: number) => k < scenes.length);
  const chained = chainedOk(cfg, w, p);
  const audioOf = (tool: string, model: string) => isObj(w.media) && isObj(w.media.video) && clipSound(w.media.video, p) && VT.audio(tool, model);
  // the scenes by tool, in the order they come
  const groups = new Map<string, { k: number; pick: SPick; secs: number }[]>();
  for (const k of idx) {
    const pick = scenePick(cfg, w, p, k);
    const g = groups.get(pick.tool) ?? []; g.push({ k, pick, secs: VT.clipSeconds(pick.tool, pick.model, Number(scenes[k].d) || 5) }); groups.set(pick.tool, g);
  }
  const parts: Json[] = [];
  for (const [toolId, list] of groups) {
    const tool = VT.tool(toolId); let amount: number | null = null;
    if (toolId === 'higgsfield') {
      if (!hfOn(deps)) return json(503, { error: 'not_configured', configured: false, provider: 'higgsfield' });
      // each scene's own request priced by Higgsfield (its estimate — no spend, nothing uploaded: our signed links for its frame and
      // source); the same request is asked once (the price is the model's, the seconds', the quality's and the sound's — not the words'
      // nor the frame's). A scene not ready yet (no frame / source / style the model needs) = the price is said at «ولّد» (amount null)
      const per = new Map<string, number>(); let total = 0; let all = true;
      try {
        for (const x of list) {
          const m = VT.model('higgsfield', x.pick.model);
          const prep = await hfPrepare(deps, req.campaignId, p, w, x.k, m, 'sign', x.pick.way);
          if ('error' in prep) { all = false; continue; }
          const key = VT.endpoint(m) + ' ' + JSON.stringify(Object.entries(prep.body).filter(([f]) => !['prompt', 'image_url', 'image_urls', 'first_frame_url', 'video_url', 'video_urls'].includes(f)).sort());
          if (!per.has(key)) per.set(key, await deps.higgsfield!.estimate(VT.endpoint(m), prep.body));
          total += per.get(key) as number;
        }
      } catch (e) { return hfQuoteFail(e); }
      amount = all && list.length ? Math.round(total * 100) / 100 : null;
    } else if (toolId === 'magnific') {
      // phase ح (decision 57): Magnific's own price — simulate_cost on each scene's arguments (or the one multi-shot call), a read
      // that never charges; a scene not ready yet = the price is said at «ولّد» (amount null)
      if (!deps.bridge) return json(503, { error: 'not_configured', configured: false });
      let token: string; try { token = await accessToken(deps); } catch (e) { return bridgeFail(e); }
      const media: Json = isObj(w.media) && isObj(w.media.video) ? w.media.video : {};
      let total = 0; let all = true;
      try {
        if (chained) {
          const spec = VT.model('magnific', list[0].pick.model);
          const qa = chainedArgs({ spec, size: p.size, quality: VT.quality('magnific', spec.id, media.quality), piece: p, w, notes: notesOf(media), scenes, imageRef: MG_PH.start, folder: null });
          if (qa) total = await mgPrice(deps, token, qa); else all = false;
        } else for (const x of list) {
          const q = await mgScene(deps, req.campaignId, p, w, x.k, x.pick, null);
          if ('error' in q) { all = false; continue; }
          total += await mgPrice(deps, token, q.args);
        }
      } catch (e) { return bridgeFail(e); }
      amount = all && list.length ? total : null;
    } else {
      // a scene at a time on its own model; fal.ai prices a silent clip lower: the model's own sound only when the campaign wants it (decision 8)
      let sum = 0; let known = true;
      for (const x of list) { const e = VT.estimate(toolId, x.pick.model, [x.secs], { audio: audioOf(toolId, x.pick.model) }); if (e.amount == null) known = false; else sum += e.amount; }
      amount = !known ? null : tool.unit === 'usd' ? Math.round(sum * 100) / 100 : Math.round(sum);
    }
    const part: Json = { tool: toolId, model: list[0].pick.model, models: [...new Set(list.map((x) => x.pick.model))], unit: tool.unit, amount, seconds: list.map((x) => x.secs), scenes: list.map((x) => x.k) };
    if (tool.unit === 'credits') { const { data } = await deps.db.rpc('ai_video_credits_used', { p_tool: toolId }); part.cap = creditCap(cfg, toolId); part.used = Number(data) || 0; }
    if (toolId === 'higgsfield') { const { data } = await deps.db.rpc('ai_video_credits_used', { p_tool: 'higgsfield' }); const cap = usdCapCents(cfg, 'higgsfield'); part.cap = cap == null ? null : cap / 100; part.used = (Number(data) || 0) / 100; }
    parts.push(part);
  }
  if (!parts.length) return json(400, { error: 'bad_request', field: 'scenes' });
  const first = parts[0];
  const out: Json = { result: 'ok', tool: first.tool, model: first.model, unit: first.unit, amount: first.amount, seconds: first.seconds, parts };
  if ('cap' in first) { out.cap = first.cap; out.used = first.used; }
  return json(200, out);
}
async function videoVoice(deps: Deps, who: Who, args: Json) {
  const got = await videoPiece(deps, who, 'voice', args); if ('error' in got) return got.error;
  const { req, p } = got;
  const jobs = await videoJobs(deps, req.campaignId, req.piece); if (openJobs(jobs).length >= MAX_OPEN_JOBS) return json(409, { error: 'busy_piece', open: openJobs(jobs).length });
  const cfg = await settingsOf(deps); const vp = voicePick(cfg.ai);
  // the tool the member picked for the voice-over (video tools decision 4: «‹الأداة› مابتعملش التعليق الصوتي — أعمله بـ …؟»), else the settings'
  const via = req.via ?? (vp.provider === 'elevenlabs' ? 'eleven' : 'magnific');
  if (via === 'eleven') { // phase 11 (decision 15): the admin's own ElevenLabs key — the MP3 kept here and, when the bridge is linked, on Magnific for the assembly
    if (!deps.tts || !deps.env.ELEVENLABS_API_KEY?.trim()) return json(503, { error: 'not_configured', configured: false, provider: 'elevenlabs' });
    const P = providersOf(cfg.ai); const map = isObj(P.voice) && isObj((cfg.ai as Json)?.providers?.voice?.elevenVoices) ? (cfg.ai as Json).providers.voice.elevenVoices : {};
    const voiceId = typeof map[req.voice] === 'string' ? map[req.voice] : null;
    const usd = Math.round(req.text.length / 1000 * VOICE_USD_PER_1K * 1e6) / 1e6;
    return await videoRun(deps, who, videoLabel(p, 'الفويس أوفر'), async () => {
      const audio = await deps.tts!({ text: req.text, voiceId, model: vp.model });
      const kept = await keepDirectMedia(deps, req.campaignId, req.piece, 'vo', audio, 'mp3');
      const job = await newJob(deps, who, req, { kind: 'voice', creation_ref: kept.creation_ref, status: 'done', path: kept.path, bytes: kept.bytes, done_at: deps.now(), data: { voice: req.voice, chars: req.text.length, provider: 'elevenlabs' } });
      if (!job) throw new Error('db mkt_video_jobs');
      return { job: jobView(job) };
    }, usd, cfg.usdCap);
  }
  const bridge = deps.bridge; if (!bridge) return json(503, { error: 'not_configured', configured: false });
  let token: string; try { token = await accessToken(deps); } catch (e) { return bridgeFail(e); }
  return await videoRun(deps, who, videoLabel(p, 'الفويس أوفر'), async () => {
    const id = firstId((await bridge.callTool(token, 'audio_tts', ttsArgs({ text: req.text, voice: req.voice, folder: projectRef(deps.env) }) as Json)) as Json, 'audio_tts');
    const job = await newJob(deps, who, req, { kind: 'voice', creation_ref: id, data: { voice: req.voice, chars: req.text.length } });
    if (!job) throw new Error('db mkt_video_jobs');
    return { job: jobView(job) };
  });
}
async function videoMusic(deps: Deps, who: Who, args: Json) {
  const got = await videoPiece(deps, who, 'music', args); if ('error' in got) return got.error;
  const { req, p } = got; const bridge = deps.bridge; if (!bridge) return json(503, { error: 'not_configured', configured: false });
  const jobs = await videoJobs(deps, req.campaignId, req.piece); if (openJobs(jobs).length >= MAX_OPEN_JOBS) return json(409, { error: 'busy_piece', open: openJobs(jobs).length });
  let token: string; try { token = await accessToken(deps); } catch (e) { return bridgeFail(e); }
  return await videoRun(deps, who, videoLabel(p, 'الموسيقى'), async () => {
    const id = firstId((await bridge.callTool(token, 'audio_music_generate', musicArgs({ type: req.type, prompt: req.prompt, folder: projectRef(deps.env) }))) as Json, 'audio_music_generate');
    const job = await newJob(deps, who, req, { kind: 'music', creation_ref: id, data: { type: req.type } });
    if (!job) throw new Error('db mkt_video_jobs');
    return { job: jobView(job) };
  });
}
// a member's own audio file (bucket marketing) onto Magnific: request_upload → PUT the bytes → finalize → a done job of kind upload.
// Safwat 14 Dec: the music of a piece on a tool other than Magnific stays here — laid under the whole video on our own server at the cut
// (muxMusic) — so it is read first (an MP3, or AAC in an M4A / MP4: what a video plays everywhere — a WAV = 400 why music)
async function videoUpload(deps: Deps, who: Who, args: Json) {
  const got = await videoPiece(deps, who, 'upload', args); if ('error' in got) return got.error;
  const { req, p, w } = got;
  const { pick } = await pieceSound(deps, w, p); const here = req.role === 'music' && pick.tool !== 'magnific' && pick.tool !== 'space';
  const bridge = deps.bridge; if (!bridge && !here) return json(503, { error: 'not_configured', configured: false });
  const { data: file, error } = await deps.db.storage.from(MKT_BUCKET).download(req.path);
  if (error || !file) return json(400, { error: 'bad_request', field: 'path' });
  const bytes = new Uint8Array(await file.arrayBuffer());
  const ext = req.path.split('.').pop()!.toLowerCase(); const mime = ext === 'mp3' ? 'audio/mpeg' : ext === 'wav' ? 'audio/wav' : ext === 'm4a' ? 'audio/mp4' : 'video/mp4';
  if (!bytes.length || bytes.length > 50_000_000) return json(400, { error: 'bad_request', field: 'path' });
  if (here) {
    let info: { seconds: number } | null = null; try { info = musicInfo(bytes); } catch { info = null; }
    if (!info || !(info.seconds > 0)) return json(400, { error: 'bad_request', field: 'path', why: 'music' });
    const job = await newJob(deps, who, req, { kind: 'upload', creation_ref: null, status: 'done', path: req.path, bytes: bytes.length, done_at: deps.now(), data: { role: 'music', here: true } });
    if (!job) return json(500, { error: 'server_error' });
    return json(200, { result: 'ok', job: jobView(job) });
  }
  if (!bridge) return json(503, { error: 'not_configured', configured: false });
  let token: string; try { token = await accessToken(deps); } catch (e) { return bridgeFail(e); }
  return await videoRun(deps, who, videoLabel(p, req.role === 'voice' ? 'ملف الصوت' : 'ملف الموسيقى'), async () => {
    const id = await bridgeUploadBytes(deps, token, bytes, mime, (req.role === 'voice' ? 'voice' : 'music') + '-' + req.piece + '.' + ext);
    const job = await newJob(deps, who, req, { kind: 'upload', creation_ref: id, status: 'done', path: req.path, bytes: bytes.length, done_at: deps.now(), data: { role: req.role } });
    if (!job) throw new Error('db mkt_video_jobs');
    return { job: jobView(job) };
  });
}
// bytes onto Magnific as a creation (request_upload → PUT → finalize) → its identifier; the assembly (concatenate / mix) works on creations
async function bridgeUploadBytes(deps: Deps, token: string, bytes: Uint8Array, mime: string, fileName: string): Promise<string> {
  const bridge = deps.bridge!;
  const up = (await bridge.callTool(token, 'creations_request_upload', { mimeType: mime })) as Json;
  const putUrl = isObj(up) ? (typeof up.url === 'string' ? up.url : typeof up.uploadUrl === 'string' ? up.uploadUrl : Array.isArray(up.uploads) && isObj(up.uploads[0]) ? up.uploads[0].url : null) : null;
  const tmp = isObj(up) ? (typeof up.path === 'string' ? up.path : Array.isArray(up.uploads) && isObj(up.uploads[0]) ? up.uploads[0].path : null) : null;
  if (typeof putUrl !== 'string' || !/^https:\/\//.test(putUrl) || typeof tmp !== 'string') throw new BridgeError('mcp_error', null, 'request_upload');
  const r = await (deps.fetch ?? fetch)(putUrl, { method: 'PUT', headers: { 'Content-Type': mime }, body: bytes as BodyInit, signal: AbortSignal.timeout(60_000) });
  if (!r.ok) throw new BridgeError('mcp_error', r.status, 'upload put');
  return firstId((await bridge.callTool(token, 'creations_finalize_upload', { path: tmp, fileName, folderReference: projectRef(deps.env), visible: false })) as Json, 'finalize_upload');
}
// a direct provider's result into bucket marketing, and onto Magnific too when the account is linked (so the assembly can use it)
// video tools phase F (the prompt of Safwat 3 Dec — «Cancel must reach the API»): a Higgsfield clip still in its queue cancelled on
// Higgsfield itself (POST /requests/<id>/cancel — refunded there, its cents back on the cap here); one that started already cannot be
// (409 started); a request whose answer was lost is asked again with its key first (so the one Higgsfield has is the one cancelled)
async function videoCancel(deps: Deps, who: Who, args: Json) {
  const got = await videoPiece(deps, who, 'cancel', args); if ('error' in got) return got.error;
  const { req } = got;
  const { data: j } = await deps.db.from('mkt_video_jobs').select(JOB_COLS).eq('id', req.job).eq('campaign_id', req.campaignId).eq('piece', req.piece).maybeSingle();
  if (!isObj(j) || !isObj(j.data) || j.data.provider !== 'higgsfield') return json(404, { error: 'not_found' });
  if (j.status !== 'queued' && j.status !== 'running') return json(409, { error: 'closed' });
  if (!hfOn(deps)) return json(503, { error: 'not_configured', configured: false, provider: 'higgsfield' });
  const d: Json = j.data; let id: string | null = typeof d.hf_request === 'string' ? d.hf_request : null;
  try {
    if (!id) {
      if (typeof d.hf_idem !== 'string' || !isObj(d.hf_body)) return json(409, { error: 'closed' });
      id = await deps.higgsfield!.submit(String(d.model), d.hf_body, d.hf_idem);
    }
    const r = await deps.higgsfield!.cancel(id);
    const data = { ...hfQuiet(d), hf_request: id, hf_state: r === 'started' ? 'running' : 'canceled' };
    if (r === 'started') { await deps.db.from('mkt_video_jobs').update({ data, updated_at: deps.now() }).eq('id', j.id); return json(409, { error: 'started' }); }
    const { data: row } = await deps.db.from('mkt_video_jobs').update({ status: 'failed', error: r === 'canceled' ? 'canceled' : 'not_found', data, updated_at: deps.now() }).eq('id', j.id).select(JOB_COLS).single();
    await hfRefund(deps, d.run);
    return json(200, { result: 'ok', job: jobView(isObj(row) ? row : { ...j, status: 'failed', error: 'canceled', data }) });
  } catch (e) {
    if (e instanceof ProviderError) return json(e.kind === 'not_configured' ? 503 : e.kind === 'busy' ? 429 : 502, { error: e.kind, provider: 'higgsfield', ...(typeof e.detail === 'string' && WHY.test(e.detail) ? { why: e.detail } : {}) });
    throw e;
  }
}
// Genjutsu Restyle's styles from Higgsfield (its own list — names and ids, no previews): the campaign picks one for its clips
async function videoPresets(deps: Deps, who: Who) {
  if (!who.mkt) return json(401, { error: 'unauthorized' });
  if (!hfOn(deps)) return json(503, { error: 'not_configured', configured: false, provider: 'higgsfield' });
  try { return json(200, { result: 'ok', presets: await deps.higgsfield!.presets() }); }
  catch (e) { if (e instanceof ProviderError) return json(e.kind === 'not_configured' ? 503 : e.kind === 'busy' ? 429 : 502, { error: e.kind, provider: 'higgsfield' }); throw e; }
}
// Safwat 7 Dec («متسخدمش ماجنفيك»): a clip of another tool is kept here only — it goes up to Magnific later, at the assembly, and
// only when a voice-over or music is mixed over it there (videoAssemble); its cut alone is made on our own server. A voice-over or a
// music track (vo / mu) is only ever mixed on Magnific, so it goes up as before
async function keepDirectMedia(deps: Deps, campaignId: string, piece: string, part: string, media: { bytes: Uint8Array; mime: string }, ext: string): Promise<{ path: string | null; bytes: number; creation_ref: string | null }> {
  const path = videoPath(campaignId, piece, part, stamp(deps), ext);
  const { error } = await deps.db.storage.from(MKT_BUCKET).upload(path, media.bytes, { contentType: media.mime, upsert: false });
  let creation: string | null = null;
  if (deps.bridge && (part === 'vo' || part === 'mu')) { try { const token = await accessToken(deps); creation = await bridgeUploadBytes(deps, token, media.bytes, media.mime, part + '-' + piece + '.' + ext); } catch { creation = null; } }
  return { path: error ? null : path, bytes: media.bytes.length, creation_ref: creation };
}
// the cut (several clips) then the mixes one after the other, each started when the one before is done (video_poll)
// the campaign's sound (video tools decision 8): «صوت الموديل نفسه» (picked, on a model that has sound) = no voice-over mixed in;
// else «تعليق مصري» = the voice-over over the clips muted — the assembly's and the poll's (its finished video: currentFinal) the same
async function pieceSound(deps: Deps, w: Json, p: Json) {
  const pick = campaignTool(await settingsOf(deps), w, p);
  const native = isObj(w.media) && isObj(w.media.video) && w.media.video.voice !== 'upload' && VT.audio(pick.tool, pick.model);
  return { pick, sound: native ? { native: true } : { silent: true } };
}
async function videoAssemble(deps: Deps, who: Who, args: Json) {
  const got = await videoPiece(deps, who, 'assemble', args); if ('error' in got) return got.error;
  const { req, p, w } = got;
  let jobs = await videoJobs(deps, req.campaignId, req.piece);
  if (openJobs(jobs).length) return json(409, { error: 'busy_piece', open: openJobs(jobs).length });
  const { pick, sound } = await pieceSound(deps, w, p); const scenes = Array.isArray(p.scenes) ? p.scenes : [];
  // Safwat 7 Dec («متسخدمش ماجنفيك»): a video made on another tool than Magnific is put together on our own server — its clips one
  // after the other (concatMp4, a remux); 14 Dec («المزيكا تبقي واحدة ف الفيديو كامل»): with no sound of their own when they are
  // several, and the piece's one music file laid under the whole of it there too (muxMusic) — Magnific only for a voice-over (mixed over
  // the muted clips there), or a music made there that never came down to our bucket (a WAV kept as it was)
  const onMagnific = pick.tool === 'magnific' || pick.tool === 'space';
  if (!onMagnific) {
    const local = mixPlan(jobs, scenes, p.method, { ...sound, local: true });
    if ('error' in local) return json(409, { error: 'clips' });
    const musicHere = !local.music || (videoPathOk(req.campaignId, local.music) && !/\.wav$/i.test(local.music));
    if (!local.steps.includes('voice') && musicHere) return await localCut(deps, who, req, p, local, jobs);
  }
  const bridge = deps.bridge; if (!bridge) return json(503, { error: 'not_configured', configured: false });
  let token: string; try { token = await accessToken(deps); } catch (e) { return bridgeFail(e); }
  if (!onMagnific) { // the clips (and a music file kept here) go up to Magnific now (the mix is made there) — each kept on its job for the next time
    try {
      for (const j of jobs.filter((x) => (x.kind === 'clip' || x.kind === 'upload') && x.status === 'done' && !x.creation_ref && typeof x.path === 'string')) {
        const f = await downloadVideo(deps.db, MKT_BUCKET, j.path); if (!f) continue;
        const ref = await bridgeUploadBytes(deps, token, f.bytes, f.mime, (j.kind === 'clip' ? partOf(j) : 'music') + '-' + req.piece + '.' + String(j.path).split('.').pop());
        await deps.db.from('mkt_video_jobs').update({ creation_ref: ref, updated_at: deps.now() }).eq('id', j.id);
      }
    } catch (e) { return bridgeFail(e); }
    jobs = await videoJobs(deps, req.campaignId, req.piece);
  }
  const plan = mixPlan(jobs, scenes, p.method, sound);
  if ('error' in plan) return json(409, { error: 'clips' });
  return await videoRun(deps, who, videoLabel(p, 'التجميع'), async () => {
    const chain = plan.steps; const first = chain[0];
    let job: Json | null;
    if (first === 'concat') {
      const id = firstId((await bridge.callTool(token, 'video_concatenate', { creationIdentifiers: plan.clips, name: 'ibtekr-' + req.piece, folderReference: projectRef(deps.env) })) as Json, 'video_concatenate');
      job = await newJob(deps, who, req, { kind: 'assemble', creation_ref: id, data: { chain, step: 0, plan, final: chain.length === 1 } });
    } else if (first) {
      const nx = nextMix(['cut', ...chain], 0, plan)!;
      const id = firstId((await bridge.callTool(token, 'video_audio_mix', { creationIdentifier: plan.clips[0], audioCreationIdentifier: nx.audio, audioVolume: nx.audioVolume, videoVolume: nx.videoVolume, folderReference: projectRef(deps.env) })) as Json, 'video_audio_mix');
      job = await newJob(deps, who, req, { kind: 'mix', creation_ref: id, data: { chain: ['cut', ...chain], step: 1, plan, role: nx.role, final: chain.length === 1 } });
    } else { // one clip, no audio: it is the video
      const src = jobs.find((j) => j.creation_ref === plan.clips[0] && j.status === 'done');
      job = await newJob(deps, who, req, { kind: 'mix', creation_ref: plan.clips[0], status: 'done', path: src?.path ?? null, bytes: src?.bytes ?? null, done_at: deps.now(), data: { chain: [], step: 0, plan, final: true } });
    }
    if (!job) throw new Error('db mkt_video_jobs');
    return { job: jobView(job) };
  });
}
// the cut on our own server (Safwat 7 Dec): the clips' files from bucket marketing in scene order, one after the other (concatMp4 — a
// remux, nothing re-encoded), the video kept as the piece's final one; one clip with nothing to lay over it (a «فيديو كامل») = that
// clip is the video — its file not even read. Safwat 14 Dec: several clips = their pictures only (no clip's own sound), and the piece's
// music file (plan.music — an upload, or a music made on Magnific and kept here) laid under the whole video, looped to its length when
// shorter and stopped with its last picture (muxMusic — a remux too); a one-take video with music = that music instead of its own sound
async function localCut(deps: Deps, who: Who, req: Json, p: Json, plan: Json, jobs: Json[] = []) {
  return await videoRun(deps, who, videoLabel(p, 'التجميع'), async () => {
    const clips = plan.clips as string[]; const music = typeof plan.music === 'string' && plan.music ? plan.music : null;
    let path: string = clips[0]; let size: number | null;
    if (clips.length === 1 && !music) {
      const src = jobs.find((j) => j.kind === 'clip' && j.status === 'done' && j.path === path); if (!src) throw new ProviderError('ai_error', null, 'clips');
      size = src.bytes == null ? null : Number(src.bytes);
    } else {
      const files: Uint8Array[] = [];
      for (const c of clips) { const f = await downloadVideo(deps.db, MKT_BUCKET, c); if (!f) throw new ProviderError('ai_error', null, 'clips'); files.push(f.bytes); }
      let bytes: Uint8Array;
      try { bytes = files.length > 1 ? concatMp4(files, { sound: false }) : files[0]; } catch { throw new ProviderError('ai_error', null, 'concat'); }
      if (music) {
        const m = await downloadVideo(deps.db, MKT_BUCKET, music); if (!m) throw new ProviderError('ai_error', null, 'music');
        try { bytes = muxMusic(bytes, m.bytes); } catch { throw new ProviderError('ai_error', null, 'music'); }
      }
      if (bytes.length > MAX_VIDEO_BYTES) throw new ProviderError('ai_error', null, 'concat');
      path = videoPath(req.campaignId, req.piece, music ? 'mix' : 'cut', stamp(deps), 'mp4');
      const { error } = await deps.db.storage.from(MKT_BUCKET).upload(path, bytes, { contentType: 'video/mp4', upsert: false });
      if (error) throw new Error('storage');
      size = bytes.length;
    }
    const chain = [...(clips.length > 1 ? ['concat'] : []), ...(music ? ['music'] : [])];
    const job = await newJob(deps, who, req, { kind: 'assemble', status: 'done', path, bytes: size, done_at: deps.now(), data: { chain, step: 0, plan, final: true, local: true } });
    if (!job) throw new Error('db mkt_video_jobs');
    return { job: jobView(job) };
  });
}
// a finished creation's media into bucket marketing (an allowed host, a size cap, mp4 / audio) → { path, bytes } | null (kept by its link)
async function storeMedia(deps: Deps, url: string, path: string, change: ((b: Uint8Array) => Uint8Array) | null = null): Promise<{ path: string; bytes: number } | null> {
  let u: URL | null = null; try { u = new URL(url); } catch { u = null; }
  if (!u || u.protocol !== 'https:' || u.username || u.password || !importHosts(deps.env).has(u.hostname.toLowerCase())) return null;
  try {
    const r = await (deps.fetch ?? fetch)(u.href, { redirect: 'error', signal: AbortSignal.timeout(120_000) });
    if (!r.ok) return null;
    const declared = Number(r.headers.get('content-length')); if (Number.isFinite(declared) && declared > MAX_VIDEO_BYTES) return null;
    let bytes: Uint8Array = new Uint8Array(await r.arrayBuffer()); if (!bytes.length || bytes.length > MAX_VIDEO_BYTES) return null;
    if (change) { try { bytes = change(bytes); } catch { /* kept as it came */ } }
    const ct = (r.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
    const ext = path.split('.').pop()!; const mime = (MEDIA_EXT as Record<string, string>)[ct] ? ct : ext === 'mp4' ? 'video/mp4' : 'audio/mpeg';
    const { error } = await deps.db.storage.from(MKT_BUCKET).upload(path, bytes, { contentType: mime, upsert: false });
    return error ? null : { path, bytes: bytes.length };
  } catch { return null; }
}
const partOf = (j: Json) => (j.kind === 'clip' ? (j.scene == null ? 'all' : 's' + (Number(j.scene) + 1)) : j.kind === 'voice' ? 'vo' : j.kind === 'music' ? 'mu' : j.kind === 'assemble' ? 'cut' : 'mix');
async function videoPoll(deps: Deps, who: Who, args: Json) {
  const got = await videoPiece(deps, who, 'poll', args); if ('error' in got) return got.error;
  const { req } = got; const bridge = deps.bridge; // Safwat 7 Dec: only Magnific's own jobs need it — a Higgsfield video never does
  let jobs = await videoJobs(deps, req.campaignId, req.piece);
  // phase 11: the Veo clips (no creation yet) — the operation polled, the finished video kept here and put onto Magnific for the assembly
  for (const j of openJobs(jobs).filter((x) => isObj(x.data) && typeof x.data.veo_op === 'string').slice(0, 4)) {
    if (!deps.veo) break;
    try {
      const st = await deps.veo.poll(j.data.veo_op);
      if (!st.done) continue;
      if (st.error || !st.uri) { await deps.db.from('mkt_video_jobs').update({ status: 'failed', error: st.error ?? 'failed', updated_at: deps.now() }).eq('id', j.id); continue; }
      const media = await deps.veo.download(st.uri);
      const kept = await keepDirectMedia(deps, req.campaignId, req.piece, partOf(j), media, 'mp4');
      await deps.db.from('mkt_video_jobs').update({ status: 'done', creation_ref: kept.creation_ref, path: kept.path, bytes: kept.bytes, done_at: deps.now(), updated_at: deps.now() }).eq('id', j.id);
    } catch (e) {
      if (e instanceof ProviderError && e.kind !== 'busy') await deps.db.from('mkt_video_jobs').update({ status: 'failed', error: e.kind, updated_at: deps.now() }).eq('id', j.id);
    }
  }
  // video tools phase B: the fal.ai clips — the request's status, a completed one's video downloaded from fal's CDN, kept here and put
  // onto Magnific for the assembly; a failed one says its error type (the page's «جرّب تاني» / «أداة تانية»). A key gone for a while
  // (paused / unlinked) leaves the job open: fal keeps the result, the next poll after it is back finishes it
  let falDl = 0; // two videos downloaded a poll at most (the function's time) — the rest the next poll
  for (const j of openJobs(jobs).filter((x) => isObj(x.data) && x.data.provider === 'fal' && typeof x.data.fal_status === 'string').slice(0, 6)) {
    if (!deps.fal) break;
    const fail = (error: string) => deps.db.from('mkt_video_jobs').update({ status: 'failed', error, updated_at: deps.now() }).eq('id', j.id);
    try {
      const st = await deps.fal.status(j.data.fal_status);
      if (!st.done) continue;
      if (st.error) { await fail(st.error); continue; }
      if (falDl >= 2) continue; falDl += 1;
      const out = await deps.fal.result(String(j.data.fal_result ?? ''));
      if (!out.url) { await fail(out.error ?? 'no video'); continue; }
      const media = await deps.fal.download(out.url);
      const kept = await keepDirectMedia(deps, req.campaignId, req.piece, partOf(j), media, 'mp4');
      await deps.db.from('mkt_video_jobs').update({ status: 'done', creation_ref: kept.creation_ref, path: kept.path, bytes: kept.bytes, done_at: deps.now(), updated_at: deps.now() }).eq('id', j.id);
    } catch (e) {
      if (e instanceof ProviderError && e.kind !== 'busy' && e.kind !== 'not_configured') await fail(e.kind);
    }
  }
  // video tools phase D: the Runway clips — the task's state, a succeeded one's video from its ephemeral link (no key), kept here and
  // put onto Magnific for the assembly; a failed or cancelled one by its failure code only; a key gone for a while leaves it open
  let rwDl = 0; // two videos downloaded a poll at most — the rest the next poll
  for (const j of openJobs(jobs).filter((x) => isObj(x.data) && x.data.provider === 'runway' && typeof x.data.runway_task === 'string').slice(0, 6)) {
    if (!deps.runway) break;
    const fail = (error: string) => deps.db.from('mkt_video_jobs').update({ status: 'failed', error, updated_at: deps.now() }).eq('id', j.id);
    try {
      const st = await deps.runway.task(j.data.runway_task);
      if (!st.done) continue;
      if (st.error || !st.url) { await fail(st.error ?? 'no video'); continue; }
      if (rwDl >= 2) continue; rwDl += 1;
      const media = await deps.runway.download(st.url);
      const kept = await keepDirectMedia(deps, req.campaignId, req.piece, partOf(j), media, 'mp4');
      await deps.db.from('mkt_video_jobs').update({ status: 'done', creation_ref: kept.creation_ref, path: kept.path, bytes: kept.bytes, done_at: deps.now(), updated_at: deps.now() }).eq('id', j.id);
    } catch (e) {
      if (e instanceof ProviderError && e.kind !== 'busy' && e.kind !== 'not_configured') await fail(e.kind);
    }
  }
  // video tools phase E: the Kling clips — the task's state, a succeeded one's video from Kling's CDN (no key), kept here and put
  // onto Magnific for the assembly; a failed one as «failed» only; a key gone for a while leaves it open
  let klDl = 0; // two videos downloaded a poll at most — the rest the next poll
  for (const j of openJobs(jobs).filter((x) => isObj(x.data) && x.data.provider === 'kling' && typeof x.data.kling_task === 'string').slice(0, 6)) {
    if (!deps.kling) break;
    const fail = (error: string) => deps.db.from('mkt_video_jobs').update({ status: 'failed', error, updated_at: deps.now() }).eq('id', j.id);
    try {
      const st = await deps.kling.task(j.data.kling_task);
      if (!st.done) continue;
      if (st.error || !st.url) { await fail(st.error ?? 'no video'); continue; }
      if (klDl >= 2) continue; klDl += 1;
      const media = await deps.kling.download(st.url);
      const kept = await keepDirectMedia(deps, req.campaignId, req.piece, partOf(j), media, 'mp4');
      await deps.db.from('mkt_video_jobs').update({ status: 'done', creation_ref: kept.creation_ref, path: kept.path, bytes: kept.bytes, done_at: deps.now(), updated_at: deps.now() }).eq('id', j.id);
    } catch (e) {
      if (e instanceof ProviderError && e.kind !== 'busy' && e.kind !== 'not_configured') await fail(e.kind);
    }
  }
  // video tools phase F: the Higgsfield clips — a request whose answer was lost asked again with its own key and body (Higgsfield
  // gives back the first one — never a second clip; a day on it stops), then the request's status: queued / in progress kept on the job
  // (the page's «إلغاء» while queued), a completed one's video downloaded from Higgsfield's CDN (no key), kept here and put onto
  // Magnific for the assembly; failed · nsfw · canceled · not found by that word only — never charged, so its cents go back on the
  // cap; a finished video on a host not allowed = «host:<name>»; a key gone for a while (paused / unlinked) leaves the job open —
  // Higgsfield keeps the result a week
  let hfDl = 0; let hfSent = 0; // two videos downloaded and two requests asked again a poll at most — the rest the next poll
  for (const j of openJobs(jobs).filter((x) => isObj(x.data) && x.data.provider === 'higgsfield').slice(0, 6)) {
    const d: Json = j.data;
    const fail = async (error: string, refund: boolean) => {
      await deps.db.from('mkt_video_jobs').update({ status: 'failed', error: error.slice(0, 200), data: hfQuiet(d), updated_at: deps.now() }).eq('id', j.id);
      if (refund) await hfRefund(deps, d.run);
    };
    if (typeof d.hf_request !== 'string' && (typeof d.hf_idem !== 'string' || !isObj(d.hf_body))) { await fail('mcp', false); continue; } // a clip of the MCP era (before phase F): nothing left to ask
    if (!hfOn(deps)) break;
    try {
      if (typeof d.hf_request !== 'string') {
        if (Date.parse(deps.now()) - Date.parse(String(j.created_at)) > HF_RESEND_MS) { await fail('unsure', false); continue; } // it may have run: its cents stay counted
        if (hfSent >= 2) continue; hfSent += 1;
        const id = await deps.higgsfield!.submit(String(d.model), d.hf_body, d.hf_idem);
        await deps.db.from('mkt_video_jobs').update({ data: { ...hfQuiet(d), hf_request: id, hf_state: 'queued' }, updated_at: deps.now() }).eq('id', j.id);
        continue;
      }
      const st = await deps.higgsfield!.status(d.hf_request);
      if (!st.done) { const now = st.queued ? 'queued' : 'running'; if (d.hf_state !== now) await deps.db.from('mkt_video_jobs').update({ data: { ...d, hf_state: now }, updated_at: deps.now() }).eq('id', j.id); continue; }
      if (st.error || !st.url) { const e = st.error ?? 'no video'; await fail(e, /^(failed|nsfw|canceled|not_found)$/.test(e)); continue; }
      if (hfDl >= 2) continue; hfDl += 1;
      const media = await deps.higgsfield!.download(st.url);
      const kept = await keepDirectMedia(deps, req.campaignId, req.piece, partOf(j), media, 'mp4');
      await deps.db.from('mkt_video_jobs').update({ status: 'done', creation_ref: kept.creation_ref, path: kept.path, bytes: kept.bytes, data: { ...d, hf_state: 'done' }, done_at: deps.now(), updated_at: deps.now() }).eq('id', j.id);
    } catch (e) {
      if (!(e instanceof ProviderError) || e.kind === 'busy' || e.kind === 'not_configured') continue; // the next poll
      // asked again and refused outright = never taken (its cents back); a finished one that could not be fetched = it ran (charged)
      if (typeof d.hf_request !== 'string') await fail(typeof e.detail === 'string' && WHY.test(e.detail) ? e.detail : e.kind, true);
      else await fail(e.detail === 'host' ? 'host' : e.kind, false);
    }
  }
  jobs = await videoJobs(deps, req.campaignId, req.piece);
  const open = openJobs(jobs).filter((j) => typeof j.creation_ref === 'string').slice(0, 8);
  if (open.length) {
    if (!bridge) return json(503, { error: 'not_configured', configured: false });
    let token: string; try { token = await accessToken(deps); } catch (e) { return bridgeFail(e); }
    let states: Json[] = [];
    try { states = waitOf((await bridge.callTool(token, 'creations_wait', { identifiers: open.map((j) => j.creation_ref), timeoutSeconds: VIDEO_WAIT_SECONDS })) as Json); } catch (e) { return bridgeFail(e); }
    const byId = new Map(states.map((s) => [s.id, s]));
    for (const j of open) {
      const s = byId.get(j.creation_ref); if (!s || s.status === 'running') continue;
      if (s.status === 'failed') { await deps.db.from('mkt_video_jobs').update({ status: 'failed', error: s.error ?? 'failed', updated_at: deps.now() }).eq('id', j.id); continue; }
      let url = s.url;
      if (!url) { try { const got2 = (await bridge.callTool(token, 'creations_get', { creationIdentifier: j.creation_ref })) as Json; url = isObj(got2) ? (typeof got2.url === 'string' ? got2.url : null) : null; } catch { url = null; } }
      const ext = j.kind === 'voice' || j.kind === 'music' ? 'mp3' : 'mp4';
      // Safwat 14 Dec: Magnific's cut of a joined video with no voice-over nor music over it — its clips' own sounds — is kept muted
      const jd: Json = isObj(j.data) ? j.data : {}; const muteIt = j.kind === 'assemble' && jd.final === true && isObj(jd.plan) && jd.plan.mute === true && !jd.plan.voice && !jd.plan.music;
      const stored = url ? await storeMedia(deps, url, videoPath(req.campaignId, req.piece, partOf(j), stamp(deps), ext), muteIt ? muteMp4 : null) : null;
      await deps.db.from('mkt_video_jobs').update({ status: 'done', url: url ?? null, path: stored?.path ?? null, bytes: stored?.bytes ?? null, done_at: deps.now(), updated_at: deps.now() }).eq('id', j.id);
      // the assembly chain goes on: the next mix over this result
      const d = isObj(j.data) ? j.data : {};
      if ((j.kind === 'assemble' || j.kind === 'mix') && Array.isArray(d.chain) && isObj(d.plan)) {
        const nx = nextMix(d.chain, Number(d.step) || 0, d.plan);
        if (nx) {
          try {
            const id = firstId((await bridge.callTool(token, 'video_audio_mix', { creationIdentifier: j.creation_ref, audioCreationIdentifier: nx.audio, audioVolume: nx.audioVolume, videoVolume: nx.videoVolume, folderReference: projectRef(deps.env) })) as Json, 'video_audio_mix');
            await newJob(deps, who, req, { kind: 'mix', creation_ref: id, data: { chain: d.chain, step: nx.step, plan: d.plan, role: nx.role, final: nx.step === d.chain.length - 1 } });
          } catch (e) {
            if (!(e instanceof BridgeError)) throw e;
            await newJob(deps, who, req, { kind: 'mix', status: 'failed', error: e.kind, data: { chain: d.chain, step: nx.step, plan: d.plan, role: nx.role } });
          }
        }
      }
    }
    jobs = await videoJobs(deps, req.campaignId, req.piece);
  }
  // Safwat 12 Dec: the finished video only while it is still the piece's (its clips, voice-over and music) — a piece switched to «فيديو
  // كامل», made again or with a new music had the old one shown as ready, and «خلّص الفيديو» never came back
  const { p, w } = got; const { sound } = await pieceSound(deps, w, p);
  const final = currentFinal(jobs, Array.isArray(p.scenes) ? p.scenes : [], p.method, sound);
  return json(200, { result: 'ok', jobs: jobs.map(jobView), open: openJobs(jobs).length, final: final ? jobView(final) : null });
}

// ---------------------------------------------------------------- runtime wiring

const NO_SESSION = { auth: { persistSession: false, autoRefreshToken: false } };
let service: Db = null;
// decision 6: Higgsfield's documentation as one text — its own address only, 20 s, no bigger than the catalog's guard
async function readHfDocs(): Promise<string | null> {
  const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 20_000);
  try { const r = await fetch(HF_DOCS_URL, { signal: ctl.signal }); if (!r.ok) return null; const t = await r.text(); return t.length > HF_DOCS_MAX ? null : t; }
  catch { return null; } finally { clearTimeout(tm); }
}
async function realDeps(): Promise<Deps> {
  const raw = Deno.env.toObject();
  service ??= createClient(raw.SUPABASE_URL ?? '', raw.SUPABASE_SERVICE_ROLE_KEY ?? '', NO_SESSION);
  const env = await vaultEnv(service, raw); // the keys written from the settings page win over the Supabase secrets (0056)
  return {
    env, db: service, now: () => new Date().toISOString(),
    userDb: (jwt) => createClient(env.SUPABASE_URL ?? '', env.SUPABASE_ANON_KEY ?? '', { ...NO_SESSION, global: { headers: { Authorization: `Bearer ${jwt}` } } }),
    userId: async (jwt) => { const { data, error } = await service.auth.getUser(jwt); return error ? null : data?.user?.id ?? null; },
    provider: magnific(env),
    providers: { openai: openaiImage(env), gemini: geminiImage(env), cloudflare: cloudflareImage(env) },
    tts: (r) => elevenTts(env, r),
    veo: { start: (r) => veoStart(env, r), poll: (op) => veoPoll(env, op), download: (uri) => veoDownload(env, uri) },
    fal: { submit: (m, i) => falSubmit(env, m, i), status: (u) => falStatus(env, u), result: (u) => falResult(env, u), download: (u) => falDownload(u) },
    runway: { submit: (b) => runwaySubmit(env, b), task: (id) => runwayTask(env, id), download: (u) => runwayDownload(u) },
    kling: { submit: (m, b) => klingSubmit(env, m, b), task: (id) => klingTask(env, id), download: (u) => klingDownload(u) },
    higgsfield: { estimate: (m, i) => higgsfieldEstimate(env, m, i), submit: (m, i, k) => higgsfieldSubmit(env, m, i, k), status: (id) => higgsfieldStatus(env, id, videoHosts(env)), download: (u) => higgsfieldDownload(u, videoHosts(env)),
      upload: (b) => higgsfieldUpload(env, b), cancel: (id) => higgsfieldCancel(env, id), presets: () => higgsfieldPresets(env) },
    bridge: magnificMcp(env),
    docs: readHfDocs,
  };
}

if (import.meta.main || 'EdgeRuntime' in globalThis) Deno.serve(async (req) => handler(req, await realDeps()));
