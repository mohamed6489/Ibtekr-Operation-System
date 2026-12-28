// settings-link: the platform keys the admin writes from «الإعدادات › الربط بالمنصات» (phase 11, decisions 9 / 10 / 13) — pure,
// no I/O, shared by settings-admin (the server) and mirrored by the page (SETTINGS_LINK_FIELDS in the settings block: labels and
// placeholders there, the rule here). Every secret lives in Vault as app_<name>; a secret field's value never leaves the server
// except as its last 4 characters (tailOf). parseSecret merges a save over what is stored: a given value replaces, an empty one
// removes, an omitted one stays (the way 9.5.6 saves an ads link). probeOf names the one cheap read that proves a key works.
import { START_WORKFLOW, linkOf } from './backup-start.js';

export const SECRET_NAMES = Object.freeze(['woo', 'anthropic', 'openai', 'gemini', 'elevenlabs', 'higgsfield', 'magnific_api', 'resend',
  'airtable', 'sheets', 'paymob', 'bosta', 'n8n', 'github', 'figma', 'shopify', 'youtube', 'serpapi', 'fal', 'runway', 'kling', 'azure', 'cloudflare', 'gsc',
  // the four shops beside the site (Safwat 28 Dec — brief-bundles-thirdparty-seller-28-dec.md §2.2): amazon (LWA), jumia (Vendor Center),
  // noon (a service account key file) and etsy (OAuth 2.0 + PKCE)
  'amazon', 'noon', 'jumia', 'etsy']);
export const DYNAMIC_NAME = /^(mcp|custom)_[a-z0-9][a-z0-9_]{0,39}$/;
export const nameOk = (n) => SECRET_NAMES.includes(n) || DYNAMIC_NAME.test(String(n ?? ''));

const HTTPS = /^https:\/\/[^\s/$.?#].[^\s]*$/i;
const EMAIL = /^[^\s@<>"']{1,64}@[^\s@<>"']{1,180}\.[a-z]{2,24}$/i;
// a field: { secret?: true (never shown back), optional?: true, re?: RegExp, kind: 'secret' | 'id' | 'url' | 'email' | 'bool' | 'text' }
const KEY = { secret: true };
export const SECRET_FIELDS = Object.freeze({
  woo: { url: { kind: 'url' }, ck: { ...KEY, re: /^ck_[A-Za-z0-9]{20,64}$/ }, cs: { ...KEY, re: /^cs_[A-Za-z0-9]{20,64}$/ }, wp_user: { kind: 'id', optional: true, re: /^[A-Za-z0-9._@-]{1,60}$/ }, wp_app_password: { ...KEY, optional: true, re: /^[A-Za-z0-9 ]{16,64}$/ }, push: { kind: 'bool', optional: true } },
  anthropic: { key: { ...KEY, re: /^sk-ant-[A-Za-z0-9_-]{20,200}$/ } },
  openai: { key: { ...KEY, re: /^sk-[A-Za-z0-9_-]{20,200}$/ } },
  // Google AI Studio's keys: «AIza…» until May 2026, «AQ.…» (with a dot) since — both are sent in the same header
  gemini: { key: { ...KEY, re: /^[A-Za-z0-9._-]{20,200}$/ } },
  elevenlabs: { key: { ...KEY, re: /^[A-Za-z0-9_-]{20,120}$/ } },
  // Higgsfield (video tools phase F — Safwat 3 Dec: «عايز ابدل mcp ب api»): its API key in one field, pasted as-is from
  // open.higgsfield.ai (console.higgsfield.ai's «<id>:<secret>» is the same field) — sent as «Authorization: Key <the key>»; the
  // scheme word pasted along with it is dropped (drop), no space inside
  higgsfield: { key: { ...KEY, re: /^[!-~]{8,400}$/, drop: /^Key\s+/i } },
  magnific_api: { key: { ...KEY, re: /^[A-Za-z0-9_-]{16,200}$/ } },
  resend: { key: { ...KEY, re: /^re_[A-Za-z0-9_-]{10,120}$/ }, from: { kind: 'email', optional: true } },
  airtable: { key: { ...KEY, re: /^pat[A-Za-z0-9._-]{10,200}$/ }, base: { kind: 'id', optional: true, re: /^app[A-Za-z0-9]{10,20}$/ } },
  sheets: { key: { ...KEY, re: /^[A-Za-z0-9_-]{20,200}$/ }, sheet: { kind: 'id', optional: true, re: /^[A-Za-z0-9_-]{20,120}$/ } },
  paymob: { key: { ...KEY, re: /^[A-Za-z0-9._-]{20,400}$/ }, merchant: { kind: 'id', optional: true, re: /^[A-Za-z0-9_-]{1,60}$/ } },
  bosta: { key: { ...KEY, re: /^[A-Za-z0-9._-]{20,400}$/ } },
  n8n: { url: { kind: 'url' }, key: { ...KEY, optional: true, re: /^[A-Za-z0-9._-]{8,400}$/ } },
  // usage plan decision 16 (15 Dec 2026): the key that starts the nightly backup — a fine-grained token only («github_pat_…»: it can be
  // held to the one backups repository and the one permission; a classic «ghp_…» token cannot, so it is refused), and that repository
  github: { key: { ...KEY, re: /^github_pat_[A-Za-z0-9_]{20,255}$/ }, repo: { kind: 'id', optional: true, re: /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/ } },
  figma: { key: { ...KEY, re: /^fig[a-z]{0,3}_[A-Za-z0-9_-]{20,120}$/ }, file: { kind: 'id', optional: true, re: /^[A-Za-z0-9]{10,60}$/ } },
  // the owner 17 Nov — «تحط في الربط بالمنصات امكانية الربط بشوبيفاي»: the store's myshopify domain and an Admin API access token
  shopify: { shop: { kind: 'id', re: /^[a-z0-9][a-z0-9-]{0,60}\.myshopify\.com$/ }, key: { ...KEY, re: /^shp(at|ca|pa)_[A-Za-z0-9]{20,80}$/ } },
  // the trends from free sources (Safwat 28 Nov — 2026-11-28-trends-free.md, 0175): a Google Cloud API key for the YouTube Data API,
  // and SerpApi's private key (its free plan — Google Trends now, the competitors' ads and Google Lens next)
  youtube: { key: { ...KEY, re: /^AIza[0-9A-Za-z_-]{35}$/ } },
  serpapi: { key: { ...KEY, re: /^[A-Za-z0-9]{32,128}$/ } },
  // fal.ai (video tools phase B — 2026-11-30-video-tools.md): its API key (fal.ai/dashboard/keys, the API preset) — the campaigns'
  // video clips on its models; its shape is not pinned by fal's docs, so any key without spaces passes and its probe proves it
  fal: { key: { ...KEY, re: /^[A-Za-z0-9:_.-]{20,300}$/ } },
  // Runway (video tools phase D): its API secret from the developer portal (dev.runway.com) — the same lenient shape, its probe proves it
  runway: { key: { ...KEY, re: /^[A-Za-z0-9:_.-]{20,300}$/ } },
  // Kling direct (video tools phase E): its API key from kling.ai/dev/api-key (the new design — Bearer, no AK/SK) — the same lenient shape
  kling: { key: { ...KEY, re: /^[A-Za-z0-9:_.-]{20,300}$/ } },
  // Azure Speech (Safwat 27 Dec — «البائع الذكي»'s voice, brief-azure-voice.md): the key of a Speech resource in Azure Portal, and the
  // region it lives in (a region identifier such as westeurope or uaenorth — the endpoint is <region>.tts.speech.microsoft.com)
  azure: { key: { ...KEY, re: /^[A-Za-z0-9]{32,100}$/ }, region: { kind: 'id', re: /^[a-z0-9]{3,30}$/ } },
  // Cloudflare Workers AI (Safwat 27 Dec — «Cloudflare يبقى كارت في ربط المنصات زي Search Console، والتوكن يتلزق هناك مرة
  // واحدة»): the account id — 32 hex characters, an identifier and not a secret, so it is shown back — and an API token made
  // with one permission, Workers AI · Read. Since 2026 Cloudflare prefixes tokens cfut_/cfat_/cfk_ + 40 characters + a checksum;
  // older 40-character tokens still work, so both shapes pass. No spaces in either.
  cloudflare: { account_id: { kind: 'id', re: /^[a-f0-9]{32}$/i }, token: { ...KEY, re: /^(cf(ut|at|k)_)?[A-Za-z0-9_-]{38,80}$/ } },
  // Google Search Console (Safwat 27 Dec — «نوصل Search Console، ويكون لها مكان في شاشة الربط»): a service account's JSON key, pasted
  // whole, and the property it may read. Read-only by the scope the token is minted with (_shared/gsc.js), never a write.
  gsc: { sa_json: { ...KEY, kind: 'text', re: /^\{[\s\S]{200,12000}\}$/ }, site: { kind: 'id', optional: true, re: /^(sc-domain:)?[a-z0-9.-]{4,120}\/?$/i } },
  // the four shops (28 Dec). Amazon: the LWA app of our own seller account — its client id and secret, and the refresh token that
  // survives the hour-long access token. Jumia: the Vendor Center app's client id and its refresh token. Noon: the service account key
  // file, pasted whole (key_id · private_key · project_code — noon's own shape). Etsy: the app's keystring and shared secret, and the
  // access + refresh tokens the OAuth link writes (they are what «متصلة» waits for).
  amazon: { lwa_id: { kind: 'id', re: /^amzn1\.application\.oa2-client\.[A-Za-z0-9]{10,60}$/ }, lwa_secret: { ...KEY, re: /^[A-Za-z0-9/+=]{20,120}$/ }, refresh_token: { ...KEY, re: /^Atzr\|[A-Za-z0-9|._-]{20,400}$/ } },
  jumia: { client_id: { kind: 'id', re: /^[A-Za-z0-9._-]{6,120}$/ }, refresh_token: { ...KEY, re: /^[A-Za-z0-9._-]{8,400}$/ } },
  noon: { sa_json: { ...KEY, kind: 'text', re: /^\{[\s\S]{100,16000}\}$/ } },
  etsy: { keystring: { kind: 'id', re: /^[A-Za-z0-9]{8,60}$/ }, shared_secret: { ...KEY, re: /^[A-Za-z0-9]{6,60}$/ },
    access_token: { ...KEY, optional: true, re: /^[A-Za-z0-9._-]{10,400}$/ }, refresh_token: { ...KEY, optional: true, re: /^[A-Za-z0-9._-]{10,400}$/ },
    user_id: { kind: 'id', optional: true, re: /^[0-9]{3,20}$/ } },
  // an MCP server the system connects to (decision 4): the URL and an optional token; a custom tool (decision 13): the name,
  // how it connects and a key or URL
  mcp: { url: { kind: 'url' }, token: { ...KEY, optional: true, re: /^[^\s]{8,400}$/ }, name: { kind: 'text', optional: true, re: /^[^<>\u0000-\u001f]{1,60}$/ } },
  custom: { name: { kind: 'text', re: /^[^<>\u0000-\u001f]{1,60}$/ }, conn: { kind: 'id', re: /^(API|MCP|OAuth)$/ }, key: { ...KEY, optional: true, re: /^[^\s]{4,400}$/ }, url: { kind: 'url', optional: true }, desc: { kind: 'text', optional: true, re: /^[^<>\u0000-\u001f]{0,200}$/ } },
});
export const fieldsOf = (name) => SECRET_FIELDS[name] ?? (String(name).startsWith('mcp_') ? SECRET_FIELDS.mcp : String(name).startsWith('custom_') ? SECRET_FIELDS.custom : null);
// what a saved link needs to count as linked (every non-optional field)
export const linkReady = (name, stored) => { const F = fieldsOf(name); return !!F && !!stored && Object.entries(F).every(([k, f]) => f.optional || fieldOk(f, stored[k])); };

function fieldOk(f, v) {
  if (f.kind === 'bool') return typeof v === 'boolean';
  if (typeof v !== 'string' || !v) return false;
  if (f.kind === 'url') return HTTPS.test(v) && v.length <= 300;
  if (f.kind === 'email') return EMAIL.test(v);
  return f.re ? f.re.test(v) : v.length <= 400;
}
const asBool = (v) => (v === true || v === 'true' || v === '1' || v === 1 ? true : v === false || v === 'false' || v === '0' || v === 0 ? false : null);

// { link } or { error, field }: body = the admin's fields, current = what Vault holds (object or null)
export function parseSecret(name, body, current) {
  const F = fieldsOf(name);
  if (!nameOk(name) || !F) return { error: 'unknown_secret' };
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { error: 'invalid', field: 'fields' };
  for (const k of Object.keys(body)) if (!F[k]) return { error: 'invalid', field: k };
  const cur = current && typeof current === 'object' ? current : {};
  // every value is a string (a bool field takes a bool or its words) — no arrays or objects coerced into text (security review)
  const norm = {};
  for (const [k, f] of Object.entries(F)) {
    if (!(k in body)) continue;
    let v = body[k];
    if (f.kind === 'bool') { if (v !== '' && v !== null && typeof v !== 'boolean' && typeof v !== 'string' && typeof v !== 'number') return { error: 'invalid', field: k }; norm[k] = v; continue; }
    if (v === null) v = '';
    if (typeof v !== 'string') return { error: 'invalid', field: k };
    v = v.trim();
    if (f.drop) v = v.replace(f.drop, '').trim(); // a word the field's owner adds itself (Higgsfield's «Key »)
    if (f.kind === 'url') v = v.replace(/\/+$/, '');
    norm[k] = v;
  }
  // a new host never receives the stored secrets (security review, 7 Nov): when the url's origin changes (or is emptied), every
  // secret field must come with it in the same save — the stored ones are dropped, not merged
  const urlField = Object.keys(F).find((k) => F[k].kind === 'url');
  const originOf = (u) => { try { return new URL(String(u)).origin; } catch { return null; } };
  const newHost = !!urlField && (urlField in norm) && originOf(norm[urlField]) !== originOf(cur[urlField]);
  const out = {};
  for (const [k, v] of Object.entries(cur)) if (F[k] && !(newHost && F[k].secret)) out[k] = v;
  for (const [k, f] of Object.entries(F)) {
    if (!(k in norm)) continue; // omitted → stays
    const v = norm[k];
    if (f.kind === 'bool') { const b = asBool(v); if (b === null && v !== '' && v !== null) return { error: 'invalid', field: k }; if (b === null) delete out[k]; else out[k] = b; continue; }
    if (v === '') { delete out[k]; continue; } // emptied → removed
    if (!fieldOk(f, v)) return { error: 'invalid', field: k };
    out[k] = v;
  }
  for (const [k, f] of Object.entries(F)) if (!f.optional && !fieldOk(f, out[k])) return { error: 'missing', field: k };
  // data-real decision 11 (the switch to ibtekr.club): the WordPress user and its Application Password go together — one alone would
  // pair with the other site's Supabase secret of the same name (the staging's user) and Dokan answers 401
  if (name === 'woo' && !!out.wp_user !== !!out.wp_app_password) return { error: 'missing', field: out.wp_user ? 'wp_app_password' : 'wp_user' };
  return { link: out };
}

export const tailOf = (v) => { const s = String(v ?? ''); return s.length >= 8 ? '••••' + s.slice(-4) : s ? '••••' : ''; };
// the shape the page may see: a secret field as its tail, a plain field as is, plus the meta (when linked, by whom, the last test)
export function secretPublic(name, stored, meta) {
  const F = fieldsOf(name); if (!F) return null;
  const fields = {};
  if (stored && typeof stored === 'object') for (const [k, f] of Object.entries(F)) if (k in stored) fields[k] = f.secret ? tailOf(stored[k]) : stored[k];
  return { name, fields, ready: linkReady(name, stored), linked_at: meta?.linked_at ?? null, linked_by: meta?.linked_by ?? null, test: meta?.test ?? null };
}

// The one read that proves a key works, as { method, url, headers, ok(status, body) → { account } | null } — or null for a platform
// with no safe probe (it is saved untested). Never a write. WooCommerce has two: the store (WC keys) and the media user (the app
// password) when it is set.
// ctx.email: the caller's address — Resend's probe sends one test email there (a Sending-access key cannot read the domains)
export function probesOf(name, link, ctx) {
  const L = link ?? {}; const C = ctx ?? {};
  const bearer = (k) => ({ Authorization: 'Bearer ' + L[k] });
  const basic = (u, p) => ({ Authorization: 'Basic ' + btoa(u + ':' + p) });
  const acct = (f) => (status, body) => (status >= 200 && status < 300 ? { account: safeText(f(body)) } : null);
  switch (name) {
    case 'woo': {
      const base = String(L.url ?? '').replace(/\/+$/, '');
      const out = [{ id: 'store', method: 'GET', url: base + '/wp-json/wc/v3/system_status?_fields=environment.site_url,environment.version,settings.currency', headers: basic(L.ck, L.cs),
        ok: acct((b) => [b?.environment?.site_url, b?.environment?.version ? 'WooCommerce ' + b.environment.version : '', b?.settings?.currency].filter(Boolean).join(' · ')) }];
      if (L.wp_user && L.wp_app_password) out.push({ id: 'media', method: 'GET', url: base + '/wp-json/wp/v2/users/me?context=edit&_fields=id,name,roles', headers: basic(L.wp_user, L.wp_app_password), ok: acct((b) => [b?.name, Array.isArray(b?.roles) ? b.roles.join(',') : ''].filter(Boolean).join(' · ')) });
      return out;
    }
    case 'anthropic': return [{ id: 'models', method: 'GET', url: 'https://api.anthropic.com/v1/models?limit=1', headers: { 'x-api-key': L.key, 'anthropic-version': '2023-06-01' }, ok: acct((b) => (Array.isArray(b?.data) ? b.data.length + ' موديل متاح' : 'ok')) }];
    case 'openai': return [{ id: 'models', method: 'GET', url: 'https://api.openai.com/v1/models', headers: bearer('key'), ok: acct((b) => (Array.isArray(b?.data) ? b.data.length + ' موديل متاح' : 'ok')) }];
    // Gemini: its models list (no spend) — the key works, and the Veo models on it by name (video tools ز2 decision 47: the campaign's Veo
    // menu is the catalog's, the test says which of them the key really has); their ids kept with the test (`models`)
    case 'gemini': return [{ id: 'models', method: 'GET', url: 'https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000', headers: { 'x-goog-api-key': L.key },
      ok: (status, b) => {
        if (status < 200 || status >= 300) return null;
        if (!Array.isArray(b?.models)) return { account: 'ok' };
        const veo = b.models.map((m) => String(m?.name ?? '').replace(/^models\//, '')).filter((id) => /^veo-[a-z0-9.-]{1,60}$/.test(id)).slice(0, 20);
        return { account: safeText(b.models.length + ' موديل · ' + (veo.length ? 'Veo على المفتاح: ' + veo.map(veoName).join(' · ') : 'مفيش Veo على المفتاح ده')), models: veo };
      } }];
    case 'elevenlabs': return [{ id: 'user', method: 'GET', url: 'https://api.elevenlabs.io/v1/user/subscription', headers: { 'xi-api-key': L.key }, ok: acct((b) => [b?.tier, b?.character_limit != null ? b.character_limit + ' حرف' : ''].filter(Boolean).join(' · ')) }];
    case 'magnific_api': return [{ id: 'tasks', method: 'GET', url: 'https://api.magnific.com/v1/ai/text-to-image/seedream-v5-pro', headers: { 'x-magnific-api-key': L.key },
      // Safwat 27 Dec («اختبار ربط ب magnific بيفشل»): Magnific checks the key first (a wrong one = 401) and answers 404 when the key has
      // no tasks on the list — so 404 is a working key; 402 = working with its credits spent
      ok: (status) => (status === 402 ? { account: MG_LOW } : (status >= 200 && status < 300) || status === 404 ? { account: 'المفتاح شغّال' } : null) }];
    case 'resend': {
      const from = typeof L.from === 'string' && L.from ? L.from : RESEND_FROM_DEFAULT;
      if (typeof C.email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(C.email)) {
        // a real send to the admin: proves the key, the verified domain and the sender in one go (and works with a Sending-access key)
        return [{ id: 'send', method: 'POST', url: 'https://api.resend.com/emails', headers: { ...bearer('key'), 'Content-Type': 'application/json' },
          body: { from: 'نظام إبتكر <' + from + '>', to: [C.email], subject: 'اختبار ربط Resend — نظام إبتكر', text: 'الربط شغال: الإيميل ده اتبعت من صفحة الإعدادات عشان يتأكد إن مفتاح Resend والدومين والمرسل ' + from + ' تمام.' },
          ok: acct(() => 'اتبعت رسالة اختبار لـ ' + C.email) }];
      }
      return [{ id: 'domains', method: 'GET', url: 'https://api.resend.com/domains', headers: bearer('key'), ok: acct((b) => (Array.isArray(b?.data) ? b.data.map((d) => d?.name + (d?.status === 'verified' ? ' ✓' : ' (' + d?.status + ')')).join(' · ') : 'ok')) }];
    }
    case 'airtable': return [{ id: 'whoami', method: 'GET', url: 'https://api.airtable.com/v0/meta/whoami', headers: bearer('key'), ok: acct((b) => b?.email ?? b?.id) }];
    // GitHub: whose key it is; and — usage plan decision 16 (15 Dec 2026): the system starts the nightly backup with this key — when
    // the backups repository is saved beside it, that the key sees the backup's workflow there (a read: nothing is started). Optional:
    // a key that does not see it is said, the test passes — the night's own request says what GitHub answered
    case 'github': {
      const out = [{ id: 'user', method: 'GET', url: 'https://api.github.com/user', headers: { ...bearer('key'), 'User-Agent': 'ibtekr-ops' }, ok: acct((b) => b?.login) }];
      const g = linkOf(L);
      if (!g.error) out.push({ id: 'backup', opt: true, fail: 'النسخة الاحتياطية: المفتاح مش شايف ملف النسخة في المخزن ده — راجع اسم المخزن وصلاحية Actions', method: 'GET',
        url: 'https://api.github.com/repos/' + g.repo + '/actions/workflows/' + START_WORKFLOW, headers: { ...bearer('key'), Accept: 'application/vnd.github+json', 'User-Agent': 'ibtekr-ops' },
        ok: acct((b) => (b?.state === 'active' ? 'النسخة الاحتياطية: المفتاح شايف ملف النسخة، والسيستم هيشغّلها كل ليلة' : 'النسخة الاحتياطية: ملف النسخة موقوف على GitHub (Actions › Backup › Enable workflow)')) });
      return out;
    }
    case 'shopify': return [{ id: 'shop', method: 'GET', url: 'https://' + L.shop + '/admin/api/2025-07/shop.json', headers: { 'X-Shopify-Access-Token': L.key }, ok: acct((b) => [b?.shop?.name, b?.shop?.domain, b?.shop?.currency].filter(Boolean).join(' · ')) }];
    case 'figma': return [{ id: 'me', method: 'GET', url: 'https://api.figma.com/v1/me', headers: { 'X-Figma-Token': L.key }, ok: acct((b) => b?.email ?? b?.handle) }];
    // the owner 19 Nov: the same check the site's Bosta plugin makes (checkValidApiKey) — the business the key belongs to
    case 'bosta': return [{ id: 'business', method: 'GET', url: 'https://app.bosta.co/api/v0/businesses/' + encodeURIComponent(L.key) + '/info', headers: { 'Content-Type': 'application/json', 'X-Requested-By': 'WooCommerce' }, ok: acct((b) => b?.name ?? b?.businessName ?? 'ok') }];
    // YouTube: the cheapest read (1 unit of the day's 10,000), the key in a header; SerpApi: its own account read (free — it counts no
    // search) — the key in the query, as SerpApi takes it (the probe's address is never logged)
    case 'youtube': return [{ id: 'regions', method: 'GET', url: 'https://www.googleapis.com/youtube/v3/i18nRegions?part=snippet&hl=ar', headers: { 'x-goog-api-key': L.key }, ok: acct((b) => (Array.isArray(b?.items) ? 'YouTube Data API شغّال' : 'ok')) }];
    // Search Console: the credential is a signed assertion, so the token is minted by the caller (settings-admin) and handed in as
    // ctx.gscToken — no token, no header, and Google answers 401, which the card shows as «مفتاح مش مقبول» rather than a false pass
    // ---------------------------------------------------------------- the four shops (28 Dec): the token is minted by the caller (tp-auth)
    // and arrives in ctx; each probe is the one cheap read that proves the account — never a write, never an order
    case 'amazon': {
      const tok = String(C.amazonToken ?? '');
      if (!tok) return [{ id: 'sellers', method: 'GET', url: 'https://sellingpartnerapi-eu.amazon.com/sellers/v1/marketplaceParticipations',
        headers: { 'x-amz-access-token': '', 'User-Agent': 'IbtekrOperationSystem/1.0' }, ok: () => null }];
      return [{ id: 'sellers', method: 'GET', url: 'https://sellingpartnerapi-eu.amazon.com/sellers/v1/marketplaceParticipations',
        headers: { 'x-amz-access-token': tok, 'User-Agent': 'IbtekrOperationSystem/1.0' },
        ok: (status, b) => {
          if (status < 200 || status >= 300) return null;
          const list = Array.isArray(b?.payload) ? b.payload : [];
          const ids = list.map((p) => p?.marketplace?.id).filter(Boolean).slice(0, 5);
          return { account: list.length ? 'حساب البائع · ' + list.length + ' سوق' + (ids.length ? ' (' + ids.join(' · ') + ')' : '') : 'حساب البائع' };
        } }];
    }
    case 'jumia': {
      const tok = String(C.jumiaToken ?? '');
      if (!tok) return [{ id: 'shops', method: 'GET', url: 'https://vendor-api.jumia.com/shops', headers: { Accept: 'application/json' }, ok: () => null }];
      return [{ id: 'shops', method: 'GET', url: 'https://vendor-api.jumia.com/shops', headers: { Accept: 'application/json', Authorization: 'Bearer ' + tok },
        ok: (status, b) => {
          if (status < 200 || status >= 300) return null;
          const list = Array.isArray(b) ? b : Array.isArray(b?.shops) ? b.shops : [];
          return { account: list.length ? list.length + ' متجر على الحساب' + (list[0]?.name || list[0]?.shop_name ? ': ' + (list[0].name || list[0].shop_name) : '') : 'الحساب شغّال' };
        } }];
    }
    case 'noon': {
      const ck = String(C.noonCookie ?? '');
      if (!ck) return [{ id: 'whoami', method: 'GET', url: 'https://noon-api-gateway.noon.partners/identity/v1/whoami', headers: { 'User-Agent': 'IbtekrOperationSystem/1.0' }, ok: () => null }];
      return [{ id: 'whoami', method: 'GET', url: 'https://noon-api-gateway.noon.partners/identity/v1/whoami',
        headers: { 'User-Agent': 'IbtekrOperationSystem/1.0', Cookie: ck },
        ok: (status, b) => (status >= 200 && status < 300 ? { account: 'تسجيل الدخول شغّال' + (b && (b.email || b.name || b.project_code) ? ' · ' + (b.email || b.name || b.project_code) : '') } : null) }];
    }
    case 'etsy': {
      const tok = String(C.etsyToken ?? ''), user = String(C.etsyUser ?? L.user_id ?? ''), key = String(L.keystring ?? '') + ':' + String(L.shared_secret ?? '');
      if (!tok || !user) return [{ id: 'me', method: 'GET', url: 'https://openapi.etsy.com/v3/application/users/me', headers: { 'x-api-key': key }, ok: () => null }];
      return [{ id: 'me', method: 'GET', url: 'https://openapi.etsy.com/v3/application/users/me',
        headers: { 'x-api-key': key, Authorization: 'Bearer ' + tok }, // the token is already «user_id.token» (Etsy's own shape)
        ok: (status, b) => (status >= 200 && status < 300 ? { account: 'المحل: ' + (b?.shop?.shop_name || b?.login_name || ('#' + user)) } : null) }];
    }
    case 'gsc': return [{ id: 'sites', method: 'GET', url: 'https://searchconsole.googleapis.com/webmasters/v3/sites',
      headers: typeof C.gscToken === 'string' && C.gscToken ? { Authorization: 'Bearer ' + C.gscToken } : {},
      ok: (status, b) => {
        if (status < 200 || status >= 300) return null;
        const n = b && Array.isArray(b.siteEntry) ? b.siteEntry.length : 0;
        return { account: n ? 'متصل · ' + n + ' خاصية' : 'متصل — بس مفيش خاصية، ضيف إيميل الخدمة في Search Console' };
      } }];
    case 'serpapi': return [{ id: 'account', method: 'GET', url: 'https://serpapi.com/account.json?api_key=' + encodeURIComponent(L.key), headers: {},
      ok: acct((b) => [b?.plan_name, b?.plan_searches_left != null ? b.plan_searches_left + ' بحث فاضل الشهر ده' : ''].filter(Boolean).join(' · ')) }];
    // Higgsfield (phase F): its own estimate of the setup's example clip (Seedance 2.5, 5 s, 720p, 16:9 — no spend): the key works, the
    // model is on the account and its price is there
    case 'higgsfield': return [{ id: 'estimate', method: 'POST', url: 'https://api.higgsfield.ai/estimate/bytedance/seedance-2.5/text-to-video', headers: { Authorization: 'Key ' + L.key, 'Content-Type': 'application/json' },
      body: { prompt: 'A cinematic scene at sunset', duration: 5, resolution: '720p', aspect_ratio: '16:9' },
      ok: acct((b) => (Number.isFinite(Number(b?.usd)) ? 'Seedance 2.5 · مقطع 5 ث 720p: $' + Number(b.usd) : 'Higgsfield شغّال') + ' · الرصيد على console.higgsfield.ai') }]; // its API has no balance read (ز2 decision 47)
    // fal.ai: its pricing read (Platform APIs — any key, no spend) for one of the clips' models: the key works and the price is there
    case 'fal': return [{ id: 'pricing', method: 'GET', url: 'https://api.fal.ai/v1/models/pricing?endpoint_id=fal-ai/veo3.1/fast/image-to-video', headers: { Authorization: 'Key ' + L.key },
      ok: acct((b) => { const p = Array.isArray(b?.prices) ? b.prices[0] : null; return p && typeof p.unit_price === 'number' ? 'Veo 3.1 Fast: $' + p.unit_price + ' / ' + String(p.unit ?? '') : 'fal.ai شغّال'; }) },
      // ز2 decision 47: the account's balance (Platform API, no spend) — optional: a key without the account's permission is said, the test passes
      { id: 'billing', opt: true, fail: 'الرصيد: المفتاح مالوش صلاحية قراية الحساب', method: 'GET', url: 'https://api.fal.ai/v1/account/billing?expand=credits', headers: { Authorization: 'Key ' + L.key },
        ok: acct((b) => { const c = b?.credits; const n = Number(c?.current_balance); if (!c || !Number.isFinite(n)) return 'الرصيد مش ظاهر في رد fal.ai';
          const v = Math.round(n * 100) / 100; const cur = String(c.currency ?? 'USD').toUpperCase(); return 'الرصيد ' + (cur === 'USD' ? '$' + v : v + ' ' + cur.replace(/[^A-Z]/g, '').slice(0, 5)); }) }];
    // Runway: its organization read (no spend) — the key works and the credits left on the account
    case 'runway': return [{ id: 'organization', method: 'GET', url: 'https://api.dev.runwayml.com/v1/organization', headers: { ...bearer('key'), 'X-Runway-Version': '2024-11-06' },
      ok: acct((b) => (Number.isFinite(Number(b?.creditBalance)) ? 'رصيد ' + Number(b.creditBalance) + ' كريدت على Runway' : 'Runway شغّال')) }];
    // Kling: its resource packs (free to call, QPS ≤ 1 — no spend) over the last year: the key works and the Units left in the packs in
    // effect (Kling counts them with a 12 h delay); Kling's own code 0 = done
    case 'kling': {
      const now = Number.isFinite(C.now) ? C.now : Date.now();
      return [{ id: 'costs', method: 'GET', url: 'https://api-singapore.klingai.com/account/costs?start_time=' + (now - 365 * 86400000) + '&end_time=' + now, headers: { ...bearer('key'), 'Content-Type': 'application/json' },
        ok: (status, b) => {
          if (status < 200 || status >= 300 || (b?.code != null && b.code !== 0)) return null;
          const packs = Array.isArray(b?.data?.resource_pack_subscribe_infos) ? b.data.resource_pack_subscribe_infos.filter((x) => x && x.status === 'online') : [];
          const left = Math.round(packs.reduce((t, x) => t + (Number(x.remaining_quantity) || 0), 0) * 10) / 10;
          return { account: safeText(packs.length ? 'باقي ' + left + ' Unit في ' + packs.length + ' باقة شغّالة على Kling' : 'Kling شغّال — مفيش باقة Units شغّالة دلوقتي') };
        } }];
    }
    // Azure Speech: its voices list for the region (a read — nothing is generated, nothing is billed): the key works, the region matches it,
    // and the Arabic voices it has are counted (the page's list comes from here). A wrong key or a key of another region answers 401.
    case 'azure': return [{ id: 'voices', method: 'GET', url: 'https://' + String(L.region ?? '') + '.tts.speech.microsoft.com/cognitiveservices/voices/list', headers: { 'Ocp-Apim-Subscription-Key': L.key },
      ok: (status, b) => {
        if (status < 200 || status >= 300) return null;
        const all = Array.isArray(b) ? b : Array.isArray(b && b.voices) ? b.voices : null;
        if (!all) return { account: 'مربوط' };
        const ar = all.filter((v) => /^ar-[A-Z]{2}-/i.test(String((v && v.ShortName) || ''))).length;
        return { account: safeText('مربوط · ' + all.length + ' صوت' + (ar ? ' منهم ' + ar + ' عربي' : ' — مفيش صوت عربي في المنطقة دي')) };
      } }];
    // Cloudflare (images-01, Safwat 27 Dec): two reads and no neuron spent. The first proves the token itself; the second proves
    // the account id beside it, proves the token carries Workers AI · Read, and lists the image models the account can call.
    case 'cloudflare': {
      const account = String(L.account_id ?? '');
      const OURS = ['@cf/black-forest-labs/flux-1-schnell', '@cf/black-forest-labs/flux-2-klein-4b'];
      return [
        { id: 'token', method: 'GET', url: 'https://api.cloudflare.com/client/v4/user/tokens/verify', headers: bearer('token'),
          ok: (status, b) => (status >= 200 && status < 300 && b?.result?.status === 'active' ? { account: 'التوكن شغّال' } : null) },
        { id: 'models', method: 'GET', url: 'https://api.cloudflare.com/client/v4/accounts/' + encodeURIComponent(account) + '/ai/models/search?task=Text-to-Image&per_page=50', headers: bearer('token'),
          fail: 'التوكن شغّال بس مش شايف الحساب ده — راجع Account ID، أو ضيف صلاحية Workers AI · Read على الحساب في التوكن',
          ok: (status, b) => {
            if (status < 200 || status >= 300) return null;
            const ids = Array.isArray(b?.result) ? b.result.map((m) => String(m?.name ?? '')).filter(Boolean) : [];
            const mine = OURS.filter((n) => ids.includes(n));
            const say = mine.length === OURS.length ? 'flux-1-schnell ✓ · flux-2-klein-4b ✓' : mine.length ? mine.join(' ✓ ') : 'مفيش FLUX على الحساب';
            return { account: safeText((ids.length ? ids.length + ' موديل صور على الحساب · ' : '') + say), models: mine };
          } },
      ];
    }
    default: return null; // sheets / paymob / n8n / mcp_* / custom_*: saved untested
  }
}
export const MG_LOW = 'المفتاح شغّال — بس رصيده خلص';
export const RESEND_FROM_DEFAULT = 'alerts@ibtekr.club';
const safeText = (v) => String(v ?? '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) || 'ok';
// a Veo model's id as people say it: veo-3.1-fast-generate-preview → «Veo 3.1 Fast» (ز2 decision 47)
export const veoName = (id) => String(id).replace(/^veo-/, 'Veo ').replace(/-generate(-preview|-\d+)?$/, '').replace(/-([a-z])/g, (m, c) => ' ' + c.toUpperCase());

// a probe's HTTP status → our code
export const probeCode = (status) => (status === 401 || status === 403 ? 'unauthorized' : status === 404 ? 'not_found' : status === 429 ? 'rate' : status >= 500 ? 'provider' : status >= 400 ? 'refused' : 'ok');

// the display cards' catalogue (decision 5): every v6 card, which secret it uses and whether the system uses it yet
export const CARDS = Object.freeze([
  { id: 'woo', kind: 'site', name: 'WooCommerce', secret: 'woo', used: true },
  { id: 'airtable', kind: 'site', name: 'Airtable', secret: 'airtable', used: false },
  { id: 'wa', kind: 'social', name: 'WhatsApp Business', secret: null, used: true },
  { id: 'messenger', kind: 'social', name: 'Meta (فيسبوك + ماسنجر)', secret: null, used: true },
  { id: 'instagram', kind: 'social', name: 'Instagram', secret: null, used: true },
  { id: 'tiktok', kind: 'social', name: 'TikTok', secret: null, used: false },
  // Safwat 15 Dec («حطلي باقي منصات السوشيال ميديا و انا لما اعمل اكونتات عليها هوصلها»): cards only — no link yet, wired when the account exists
  { id: 'ytchannel', kind: 'social', name: 'YouTube (القناة)', secret: null, used: false },
  { id: 'snapchat', kind: 'social', name: 'Snapchat', secret: null, used: false },
  { id: 'x', kind: 'social', name: 'X (تويتر)', secret: null, used: false },
  { id: 'threads', kind: 'social', name: 'Threads', secret: null, used: false },
  { id: 'linkedin', kind: 'social', name: 'LinkedIn', secret: null, used: false },
  { id: 'pinterest', kind: 'social', name: 'Pinterest', secret: null, used: false },
  { id: 'telegram', kind: 'social', name: 'Telegram', secret: null, used: false },
  { id: 'sheets', kind: 'site', name: 'Google Sheets', secret: 'sheets', used: false },
  { id: 'paymob', kind: 'site', name: 'Paymob', secret: 'paymob', used: false },
  { id: 'bosta', kind: 'site', name: 'بوسطة', secret: 'bosta', used: true }, // the owner 19 Nov: «ابعت لبوسطة» in the orders
  { id: 'n8n', kind: 'site', name: 'n8n', secret: 'n8n', used: false },
  { id: 'metaads', kind: 'ads', name: 'Meta Ads (إعلانات)', secret: null, used: true },
  { id: 'googleads', kind: 'ads', name: 'Google Ads', secret: null, used: true },
  { id: 'tiktokads', kind: 'ads', name: 'TikTok Ads', secret: null, used: true },
  { id: 'magnific', kind: 'ai', name: 'Magnific', secret: 'magnific_api', used: true },
  { id: 'github', kind: 'site', name: 'GitHub (النسخة الاحتياطية)', secret: 'github', used: true }, // usage plan decision 16: the system starts the nightly backup with this key
  { id: 'claude', kind: 'ai', name: 'Claude (Anthropic)', secret: 'anthropic', used: true },
  { id: 'openai', kind: 'ai', name: 'ChatGPT (OpenAI)', secret: 'openai', used: true },
  { id: 'gemini', kind: 'ai', name: 'Gemini (Google)', secret: 'gemini', used: true },
  // Safwat 7 Dec: ElevenLabs is out of the system — no card (a key saved before stays in the vault, unused)
  { id: 'higgsfield', kind: 'ai', name: 'Higgsfield', secret: 'higgsfield', used: true },
  { id: 'resend', kind: 'site', name: 'Resend (إيميل)', secret: 'resend', used: true },
  { id: 'figma', kind: 'ai', name: 'Figma', secret: 'figma', used: false },
  // the four shops beside the site (Safwat 28 Dec): their keys are saved here, and the page «الطرف التالت» only reads the state
  { id: 'amazon', kind: 'site', name: 'أمازون (amazon.eg)', secret: 'amazon', used: true },
  { id: 'jumia', kind: 'site', name: 'جوميا', secret: 'jumia', used: true },
  { id: 'noon', kind: 'site', name: 'نون', secret: 'noon', used: true },
  { id: 'etsy', kind: 'site', name: 'Etsy', secret: 'etsy', used: true },
  { id: 'shopify', kind: 'site', name: 'Shopify', secret: 'shopify', used: false },
  { id: 'youtube', kind: 'site', name: 'YouTube (التريندات)', secret: 'youtube', used: true }, // 0175 — the trends from free sources
  { id: 'serpapi', kind: 'site', name: 'SerpApi (جوجل)', secret: 'serpapi', used: true },
  { id: 'fal', kind: 'ai', name: 'fal.ai (فيديو)', secret: 'fal', used: true }, // video tools phase B
  { id: 'runway', kind: 'ai', name: 'Runway (فيديو)', secret: 'runway', used: true }, // video tools phase D
  { id: 'kling', kind: 'ai', name: 'Kling (فيديو)', secret: 'kling', used: true }, // video tools phase E
  // Safwat 27 Dec (brief-azure-voice.md): the «البائع الذكي»'s voice — linked, tested and paused like the rest; the system starts using it
  // with the line-audio generation (the next package), and `used` flips to true there
  { id: 'azure', kind: 'ai', name: 'Azure (صوت)', secret: 'azure', used: true },
  // Safwat 27 Dec: the image engine — the free Workers AI account (10,000 neurons a day), linked and tested from here like the
  // rest; ai-images reads it as CLOUDFLARE_ACCOUNT_ID / CLOUDFLARE_API_TOKEN (0321), never from a setting
  { id: 'cloudflare', kind: 'ai', name: 'Cloudflare (توليد الصور)', secret: 'cloudflare', used: true },
  // Safwat 27 Dec: the content-and-SEO assistant's own read of what Google showed — a card like the rest, linked once
  { id: 'gsc', kind: 'site', name: 'Google Search Console', secret: 'gsc', used: true }]);
