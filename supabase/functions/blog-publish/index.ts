// blog-publish: the blog content type's server side (Safwat 27 Dec — docs/superpowers/plans/2026-12-27-blog.md). Deployed with
// verify_jwt true (the caller is a member): Authorization: Bearer <jwt> → has_perm('marketing.publish') = 'F' (or is_admin).
// Body { action, ...args }:
//   'cats'   the blog's categories as the site holds them, both languages → [{ key, name_ar, name_en, count, ids }]
//   'term'   { op: 'save' | 'delete', key?, name_ar?, name_en? } → the categories again (delete refuses a category with posts)
//   'ping'   the bridge and the site's credentials, read-only — what the settings card and the article's card say
//   'post'   { campaign_id, piece_id } — publishes one article's two versions to the site and links them (WPML)
//            The article lives in the campaign's own state (mkt_campaigns.state.pieces, the composer's snapshot); the server
//            re-runs the same review the page ran (IBBlog.pairCheck, _shared/blog.js byte for byte with the page's file) and
//            refuses when either version is blocked — a blocked article cannot slip through by calling the function directly.
//            The site's URL and the WordPress user / application password are the ones the settings card already keeps
//            (WOO_URL, WOO_WP_USER, WOO_WP_APP_PASSWORD via app_secret_env, 0315) and WOO_PUSH_ENABLED must be 1 — the same
//            gate woo-sync's pushes use; nothing is written on the site when it is off.
//            WordPress itself does the WordPress part through the bridge (mu-plugin tools/wordpress/ibtekr-blog-bridge.php):
//            WPML does not link post translations over REST, and Rank Math's meta is not exposed there either.
//            mkt_blog_posts keeps what came back: each version's post id, link, status, and the cover's media id.
import { createClient } from 'npm:@supabase/supabase-js@2.118.0';
import { modeOf, isSystem, pageDocOf } from '../_shared/blog-mode.js';
import { withVault } from '../_shared/secrets.js';
import '../_shared/blog.js';

type Json = Record<string, unknown>;
type Db = any;

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (status: number, body: Json) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'content-type': 'application/json' } });
const isObj = (x: unknown): x is Json => !!x && typeof x === 'object' && !Array.isArray(x);
const str = (x: unknown, max = 400) => (typeof x === 'string' ? x.slice(0, max) : '');

export type Deps = {
  env: Record<string, string>;
  db: Db;
  now: () => string;
  userDb: (jwt: string) => Db;
  userId: (jwt: string) => Promise<string | null>;
  fetch: typeof fetch;
};

const ACTIONS = ['post', 'cats', 'term', 'index', 'ping'];
const BUCKET = 'marketing';

// ---------------------------------------------------------------- who

type Who = { uid: string; admin: boolean; publish: boolean };
async function whoIs(req: Request, deps: Deps): Promise<Who | null> {
  const jwt = /^Bearer\s+(\S+)$/i.exec(req.headers.get('authorization') ?? '')?.[1];
  if (!jwt) return null;
  const uid = await deps.userId(jwt);
  if (!uid) return null;
  const member = deps.userDb(jwt);
  const { data: adminData, error: adminErr } = await member.rpc('is_admin');
  const admin = !adminErr && adminData === true;
  const { data, error } = await member.rpc('has_perm', { key: 'marketing.publish' });
  const publish = admin || (!error && String(data ?? 'N') === 'F');
  return { uid, admin, publish };
}

// ---------------------------------------------------------------- the site (the settings card's own values)

type Site = { url: string; user: string; pass: string; push: boolean };
function siteOf(deps: Deps): Site | null {
  const url = str(deps.env.WOO_URL, 300).replace(/\/+$/, '');
  const user = str(deps.env.WOO_WP_USER, 120);
  const pass = str(deps.env.WOO_WP_APP_PASSWORD, 200);
  if (!url || !user || !pass) return null;
  return { url, user, pass, push: str(deps.env.WOO_PUSH_ENABLED, 8) === '1' };
}
const basic = (s: Site) => 'Basic ' + btoa(`${s.user}:${s.pass}`);

async function wp(deps: Deps, site: Site, path: string, init: RequestInit = {}) {
  const res = await deps.fetch(site.url + '/wp-json' + path, { ...init, headers: { authorization: basic(site), ...(init.headers ?? {}) } });
  const text = await res.text();
  let body: unknown = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = { raw: text.slice(0, 300) }; }
  return { status: res.status, ok: res.ok, body };
}
const NO_BRIDGE = 'الجسر مش مركّب على الموقع — محتاج إضافة «Ibtekr — Blog bridge» على ووردبريس';
const bridge = (deps: Deps, site: Site, path: string, init: RequestInit = {}) => wp(deps, site, '/ibtekr/v1' + path, init);
const why = (r: { status: number; body: unknown }) => str(isObj(r.body) ? (r.body.message ?? r.body.code) : '', 200) || `(${r.status})`;

// ---------------------------------------------------------------- the cover (storage → the site's media library)

async function coverOf(deps: Deps, site: Site, path: string, cache: Map<string, number>, campaignId: string): Promise<{ id?: number; error?: string }> {
  const key = str(path, 400);
  if (!key) return {};
  // 0325 review #5: a cover lives under its own campaign's folder — a path from anywhere else is refused, not uploaded
  // security review 28 Dec: every segment checked — no dot segments, encoded characters, backslashes or URL delimiters
  const parts = key.split('/');
  const safe = parts.length >= 2 && parts[0] === campaignId && parts.every((p) => p !== '' && p !== '.' && p !== '..' && !/[\\%?#\x00-\x1f]/.test(p));
  if (!campaignId || !safe) return { error: 'مسار صورة الغلاف مش جوه مجلد الكامبين' };
  const had = cache.get(key);
  if (had) return { id: had };
  const { data: blob, error } = await deps.db.storage.from(BUCKET).download(key);
  if (error || !blob) return { error: 'مش قادر أقرا صورة الغلاف من التخزين' };
  // security review 28 Dec: the type comes from the bytes (PNG · JPEG · WebP), and the name sent to WordPress is built from it —
  // the stored file name never reaches the site
  const bytes = new Uint8Array(await (blob as Blob).arrayBuffer());
  const at = (i: number, ...v: number[]) => v.every((b, k) => bytes[i + k] === b);
  const kind = at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a) ? { ext: 'png', mime: 'image/png' }
    : at(0, 0xff, 0xd8, 0xff) ? { ext: 'jpg', mime: 'image/jpeg' }
    : at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50) ? { ext: 'webp', mime: 'image/webp' } : null;
  if (!kind || !/\.(png|jpe?g|webp)$/i.test(key)) return { error: 'صورة الغلاف لازم تكون PNG أو JPEG أو WebP' };
  const name = 'cover-' + campaignId.replace(/[^a-z0-9-]/gi, '').slice(0, 40) + '.' + kind.ext;
  const up = await wp(deps, site, '/wp/v2/media', {
    method: 'POST',
    headers: { 'content-type': kind.mime, 'content-disposition': `attachment; filename="${name}"` },
    body: bytes,
  });
  if (!up.ok || !isObj(up.body) || !Number(up.body.id)) return { error: 'الموقع رفض صورة الغلاف: ' + why(up) };
  const id = Number((up.body as Json).id);
  cache.set(key, id);
  return { id };
}

// ---------------------------------------------------------------- the actions

// the site's own posts, per language: what the review checks a slug and a title against (the page reads the same two lists through
// this action, so a duplicate slug is caught before the press, not by WordPress)
type Index = { ids: number[]; slugs: string[]; titles: string[] };
// WordPress answers an Arabic link percent-encoded and the article carries it as it is read: compared raw, no Arabic link was ever a duplicate
const plainSlug = (x: unknown) => { const s = str(x, 1200); try { return decodeURIComponent(s).slice(0, 200); } catch { return s.slice(0, 200); } };
async function indexOf(deps: Deps, site: Site): Promise<Record<string, Index>> {
  const out: Record<string, Index> = { ar: { ids: [], slugs: [], titles: [] }, en: { ids: [], slugs: [], titles: [] } };
  for (const lang of ['ar', 'en']) {
    for (let page = 1; page <= 10; page++) {
      const r = await wp(deps, site, `/wp/v2/posts?per_page=100&page=${page}&orderby=id&order=asc&_fields=id,slug,title&lang=${lang}`, { method: 'GET' });
      if (!r.ok || !Array.isArray(r.body)) break;
      (r.body as Json[]).forEach((x) => {
        out[lang].ids.push(Number(x.id) || 0); // the three lists run side by side
        out[lang].slugs.push(plainSlug(x.slug));
        out[lang].titles.push(str(isObj(x.title) ? x.title.rendered : '', 200));
      });
      if (r.body.length < 100) break;
    }
  }
  return out;
}

async function catsOf(deps: Deps, site: Site) {
  const r = await bridge(deps, site, '/cats', { method: 'GET' });
  if (!r.ok || !Array.isArray(r.body)) return { ok: false as const, message: 'مش قادر أقرا أقسام المدونة ' + why(r) };
  return { ok: true as const, cats: r.body };
}

const VERSION: Record<string, string> = { ar: 'النسخة العربي', en: 'النسخة الإنجليزي' };

/**
 * SF-023 §4 · the blog on a `system` site: no WordPress to link, so the article becomes a page document of ours
 * (`shop_page_put_job` — the unattended door, SF-025) and the push/link checks below never run. The mode is one setting, `site_mode`, and **absent means
 * `woo`** — so a site that has not been switched over behaves exactly as it did before this package.
 */
async function modeIn(deps: Deps): Promise<string> {
  try {
    const { data } = await deps.db.from('settings').select('data').eq('section', 'site').maybeSingle();
    return modeOf(data);
  } catch (e) {
    return 'woo'; // a settings read that fails is not a reason to change where an article goes
  }
}

/** One article, written into our own pages. The same guards the WordPress path runs: a real campaign, a real piece, approved. */
async function systemArticle(deps: Deps, who: Who, args: Json) {
  const campaignId = str(args.campaign_id, 60);
  const pieceId = str(args.piece_id, 20);
  if (!campaignId || !pieceId) return json(400, { result: 'error', reason: 'invalid', message: 'مفيش كامبين أو قطعة' });
  const { data: camp, error } = await deps.db.from('mkt_campaigns').select('id, state, archived_at, test_used').eq('id', campaignId).maybeSingle();
  if (error || !camp) return json(404, { result: 'error', reason: 'missing', message: 'الكامبين دي مش موجودة' });
  if (camp.archived_at) return json(409, { result: 'error', reason: 'missing', message: 'الكامبين دي في الأرشيف' });
  if (camp.test_used === true || (isObj(camp.state) && camp.state.test === true)) {
    return json(409, { result: 'error', reason: 'test', message: 'دي كامبين تجربة — التجربة مابتنشرش على الموقع' });
  }
  const pieces = isObj(camp.state) && Array.isArray(camp.state.pieces) ? camp.state.pieces : [];
  const piece = pieces.find((p: unknown) => isObj(p) && p.id === pieceId);
  if (!isObj(piece) || piece.kind !== 'مقال') return json(400, { result: 'error', reason: 'invalid', message: 'القطعة دي مش مقال في الكامبين' });
  if (piece.approved !== true) return json(409, { result: 'error', reason: 'not_approved', message: 'المقال لازم يكون متوافق عليه قبل النشر' });
  const day = str((piece as Json).day, 10), topic = str((piece as Json).topic, 40);
  const doc = pageDocOf(piece, { no: null, day, topic }) as Record<string, any>;
  if (!doc.en?.title && !doc.ar?.title) return json(400, { result: 'error', reason: 'invalid', message: 'المقال مفيش فيه عنوان' });
  const { data, error: putError } = await deps.db.rpc('shop_page_put_job', {
    p: doc, p_by: who.uid || 'assistant', p_publish: args.publish !== false,
  });
  if (putError) return json(500, { result: 'error', reason: 'failed', message: 'مقدرناش نكتب الصفحة' });
  return json(200, { result: args.publish === false ? 'draft' : 'published', mode: 'system', page: data, path: doc.both.path });
}

async function postArticle(deps: Deps, who: Who, args: Json) {
  // SF-023 §4: the system branch runs before the site's own settings and before the push/link checks — there is no
  // WordPress on a system site to link to, and an unlinked one must not stop an article from landing on /blog/.
  if (isSystem(await modeIn(deps))) return systemArticle(deps, who, args);
  const site = siteOf(deps);
  if (!site) return json(503, { result: 'error', reason: 'not_configured', message: 'الموقع ومستخدم ووردبريس وباسورد التطبيق مش مظبوطين — الإعدادات › الربط بالمنصات' });
  if (!site.push) return json(200, { result: 'skipped', reason: 'push_disabled' });

  const campaignId = str(args.campaign_id, 60);
  const pieceId = str(args.piece_id, 20);
  if (!campaignId || !pieceId) return json(400, { result: 'error', reason: 'invalid', message: 'مفيش كامبين أو قطعة' });

  const { data: camp, error } = await deps.db.from('mkt_campaigns').select('id, state, archived_at, test_used').eq('id', campaignId).maybeSingle();
  if (error || !camp) return json(404, { result: 'error', reason: 'missing', message: 'الكامبين دي مش موجودة' });
  if (camp.archived_at) return json(409, { result: 'error', reason: 'missing', message: 'الكامبين دي في الأرشيف' });
  // 0325 review #2: a test campaign never reaches the site, and neither does a piece nobody approved
  if (camp.test_used === true || (isObj(camp.state) && camp.state.test === true)) {
    return json(409, { result: 'error', reason: 'test', message: 'دي كامبين تجربة — التجربة مابتنشرش على الموقع' });
  }
  const pieces = isObj(camp.state) && Array.isArray(camp.state.pieces) ? camp.state.pieces : [];
  const piece = pieces.find((p: unknown) => isObj(p) && p.id === pieceId);
  if (!isObj(piece) || piece.kind !== 'مقال') return json(400, { result: 'error', reason: 'invalid', message: 'القطعة دي مش مقال في الكامبين' });
  if (piece.approved !== true) return json(409, { result: 'error', reason: 'not_approved', message: 'المقال لازم يكون متوافق عليه قبل النشر' });

  const I = (globalThis as any).IBBlog;
  if (!I) return json(500, { result: 'error', reason: 'failed', message: 'ملف المراجعة مش متحمّل' });

  // what was published before (a second press updates the same two posts)
  const { data: rows } = await deps.db.from('mkt_blog_posts').select('*').eq('campaign_id', campaignId).eq('piece_id', pieceId);
  const was: Record<string, Json> = {};
  (rows ?? []).forEach((r: Json) => { was[String(r.lang)] = r; });
  const wpOf = (l: string) => Number((was[l] ?? {}).wp_id ?? 0);

  // the same review the page ran — the server does not take the page's word for it, and it brings the site's own slugs and titles
  // (the article's own two posts are not duplicates of themselves)
  const index = await indexOf(deps, site);
  const review = I.pairCheck(piece, { ar: { ...index.ar, own: wpOf('ar') }, en: { ...index.en, own: wpOf('en') } });
  if (review.blocks > 0) {
    const which = ['ar', 'en'].filter((l) => review[l].blocks > 0).map((l) => (l === 'ar' ? 'العربية' : 'الإنجليزية'));
    return json(200, { result: 'error', reason: 'seo_blocked', message: 'مساعد SEO لاقي حاجات لازم تتظبط في النسخة ' + which.join(' و '), review: { ar: review.ar.blocks, en: review.en.blocks } });
  }
  if (!review.ready) {
    const which = review.missing.map((l: string) => (l === 'ar' ? 'العربية' : 'الإنجليزية'));
    return json(200, { result: 'error', reason: 'pair_incomplete', message: 'النسخة ' + which.join(' و ') + ' لسه ناقصة — المقال بينشر بالنسختين مع بعض' });
  }

  const chk = await bridge(deps, site, '/check', { method: 'GET' });
  // no bridge on the site (its own route answers 404): said now, before a cover is uploaded for a post that has nowhere to go
  if (chk.status === 404) return json(200, { result: 'error', reason: 'bridge_missing', message: NO_BRIDGE });
  const defaultLang = chk.ok && isObj(chk.body) && str(chk.body.default, 4) === 'ar' ? 'ar' : 'en';
  const order = [defaultLang, defaultLang === 'ar' ? 'en' : 'ar'];
  const cache = new Map<string, number>();
  let anchor = order.map(wpOf).find((n) => n > 0) ?? 0;
  let shared = order.map((l) => Number((was[l] ?? {}).cover_media ?? 0)).find((n) => n > 0) ?? 0;

  const published: Record<string, Json> = {};
  const failed: Record<string, string> = {};

  for (const lang of order) {
    const a = isObj(piece.langs) && isObj(piece.langs[lang]) ? piece.langs[lang] : {};
    const coverPath = str(a.cover && isObj(a.cover) ? a.cover.path : '', 400);
    const before = order.map((l) => was[l] ?? {}).find((r) => str(r.cover_path, 400) === coverPath && Number(r.cover_media ?? 0) > 0);
    const cover = before ? { id: Number(before.cover_media) } : await coverOf(deps, site, coverPath, cache, campaignId);
    if (cover.error) { failed[lang] = cover.error; continue; }
    const media = cover.id ?? shared;
    if (media && !shared) shared = media;

    // the other version is always named: an article deleted on the site and made again is linked again (one already linked is left as it is)
    const own = wpOf(lang);
    const payload = I.wp(Object.assign({}, a, { lang, cat: piece.cat }), {
      featured: media || 0,
      translation_of: anchor && anchor !== own ? anchor : 0,
    });
    if (own) payload.id = own;
    // the same press twice — the first answer was lost — is the same article, not a second one (bridge 1.1.0)
    payload.ref = [campaignId, pieceId, lang].join(':');

    const r = await bridge(deps, site, '/post', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) });
    if (!r.ok || !isObj(r.body) || !Number(r.body.id)) { failed[lang] = 'الموقع رفض المقال: ' + why(r); continue; }
    const id = Number(r.body.id);
    const link = str(r.body.link, 400);
    const status = str(r.body.status, 20) || str(payload.status, 20);
    if (!anchor) anchor = id;
    published[lang] = { id, link, status };

    const { error: rowErr } = await deps.db.from('mkt_blog_posts').upsert({
      campaign_id: campaignId, piece_id: pieceId, lang,
      wp_id: id, wp_link: link, wp_status: status,
      cover_path: str(a.cover && isObj(a.cover) ? a.cover.path : '', 400) || null,
      cover_media: media || null,
      seo_score: Number(review[lang].score) || 0, seo_at: deps.now(),
      error: null, published_at: status === 'publish' ? deps.now() : (was[lang] ?? {}).published_at ?? null,
      updated_at: deps.now(),
    }, { onConflict: 'campaign_id,piece_id,lang' });
    if (rowErr) {
      // the post is on the site but its row is not: say it, so the next press updates the same post instead of making another
      failed[lang] = 'اتنشر على الموقع (#' + id + ') بس السطر ماحفظش — جرّب «حدّث النسختين» تاني';
      continue;
    }
    // «عربي وإنجليزي مترابطين» is what the button promises: a version WPML did not link is said, never counted as done
    if (r.body.linked === false) failed[lang] = 'اتنشر على الموقع (#' + id + ') بس ماترابطش بالنسخة التانية في WPML — جرّب «حدّث النسختين» تاني';
  }

  for (const [lang, message] of Object.entries(failed)) {
    await deps.db.from('mkt_blog_posts').upsert({
      campaign_id: campaignId, piece_id: pieceId, lang, error: message, updated_at: deps.now(),
    }, { onConflict: 'campaign_id,piece_id,lang' });
  }

  const okLangs = Object.keys(published);
  if (!okLangs.length) return json(200, { result: 'error', reason: 'wp', message: Object.values(failed)[0] ?? 'النشر مش راضي يشتغل' });
  const bad = Object.keys(failed);
  if (bad.length) {
    const done = okLangs.filter((l) => !failed[l]);
    return json(200, { result: 'partial', published, failed,
      message: (done.length ? 'اتنشرت ' + done.map((l) => VERSION[l]).join(' و') + '، بس ' : '') + bad.map((l) => VERSION[l] + ': ' + failed[l]).join(' · ') });
  }
  const anyPublished = Object.values(published).some((p) => p.status === 'publish');
  const link = str((published[defaultLang] ?? Object.values(published)[0]).link, 400);
  return json(200, { result: 'ok', published, link, publishedAny: anyPublished, by: who.uid });
}

// ---------------------------------------------------------------- the handler

export async function handler(req: Request, deps: Deps): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json(405, { error: 'method_not_allowed' });
  let parsed: unknown;
  try { parsed = await req.json(); } catch { return json(400, { error: 'bad_json' }); }
  const args: Json = isObj(parsed) ? parsed : {};
  const action = str(args.action, 20);

  const who = await whoIs(req, deps);
  if (!who) return json(401, { error: 'unauthorized' });
  if (!ACTIONS.includes(action)) return json(400, { error: 'unknown_action' });
  if (!who.publish) return json(403, { error: 'forbidden' });

  const site = siteOf(deps);
  let paused = false;
  try { const { data: pz } = await deps.db.rpc('integration_paused', { p_key: 'woo' }); paused = pz === true; } catch { paused = false; }
  try {
    if (paused && action !== 'ping') return json(200, { result: 'skipped', reason: 'paused', message: 'الربط بالموقع متوقف مؤقتًا — الإعدادات › الربط بالمنصات' });
    if (action === 'ping') {
      if (!site) return json(200, { result: 'error', reason: 'not_configured', message: 'إعدادات الموقع ناقصة' });
      const r = await bridge(deps, site, '/check', { method: 'GET' });
      if (r.ok && isObj(r.body) && r.body.ok === true) return json(200, { result: 'ok', bridge: true, ver: str(r.body.ver, 20), langs: r.body.langs, default: r.body.default, push: site.push, paused });
      const plain = await wp(deps, site, '/wp/v2/posts?per_page=1&_fields=id', { method: 'GET' });
      return json(200, {
        result: 'error',
        reason: plain.ok ? 'bridge_missing' : plain.status === 401 || plain.status === 403 ? 'auth' : 'wp',
        message: plain.ok ? NO_BRIDGE : 'الموقع رفض القراية بالبيانات دي ' + why(plain),
        push: site.push, paused,
      });
    }
    if (!site) return json(503, { result: 'error', reason: 'not_configured', message: 'إعدادات الموقع ناقصة' });
    if (!site.push) return json(200, { result: 'skipped', reason: 'push_disabled' });

    if (action === 'index') return json(200, { result: 'ok', index: await indexOf(deps, site) });
    if (action === 'cats') {
      const r = await catsOf(deps, site);
      return r.ok ? json(200, { result: 'ok', cats: r.cats }) : json(200, { result: 'error', reason: 'wp', message: r.message });
    }
    if (action === 'term') {
      const term = isObj(args.term) ? args.term : {};
      const op = str(args.op, 10) === 'delete' ? 'delete' : 'save';
      // an Arabic slug is percent-encoded (six characters a letter): cut at 80 it named no category — WordPress keeps up to 200
      const body = { key: str(term.key, 200), name_ar: str(term.name_ar, 80), name_en: str(term.name_en, 80) };
      const r = await bridge(deps, site, '/term', { method: op === 'delete' ? 'DELETE' : 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      if (!r.ok) return json(200, { result: 'error', reason: r.status === 409 ? 'in_use' : 'wp', message: why(r) });
      return json(200, { result: 'ok', cats: r.body });
    }
    return await postArticle(deps, who, args);
  } catch (e) {
    console.error('blog-publish ' + action + ': ' + (e instanceof Error ? e.message : String(e)));
    return json(500, { result: 'error', reason: 'failed', message: 'حصل خطأ — جرّب تاني' });
  }
}

const NO_SESSION = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
let service: Db = null;
export function realDeps(): Deps {
  const env = Deno.env.toObject();
  service ??= createClient(env.SUPABASE_URL ?? '', env.SUPABASE_SERVICE_ROLE_KEY ?? '', NO_SESSION);
  return {
    env, db: service, now: () => new Date().toISOString(), fetch,
    userDb: (jwt) => createClient(env.SUPABASE_URL ?? '', env.SUPABASE_ANON_KEY ?? '', { ...NO_SESSION, global: { headers: { Authorization: `Bearer ${jwt}` } } }),
    userId: async (jwt) => { const { data, error } = await service.auth.getUser(jwt); return error ? null : data?.user?.id ?? null; },
  };
}

if (import.meta.main || 'EdgeRuntime' in globalThis) Deno.serve(async (req) => handler(req, await withVault(realDeps()))); // the site's keys are the Vault's (app_woo), never a settings row
