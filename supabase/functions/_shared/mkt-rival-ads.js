// «آخر إعلانات المنافسين» (Safwat 28 Nov — «عايز الميدي باير يبقا هو نفسو ذكي … لما اقولو اخر اعلانات المنافسين … هو لوحدوا يستخدم
// المصادر اللي عندوا و يجيبلي نتيجة اخر ٣ ايام»; the plan docs/superpowers/plans/2026-12-01-rival-ads.md). The pure part of
// mkt-publish `rival_ads`: the competitors' ads as Meta's Ad Library shows them in Egypt, read through SerpApi (engine
// meta_ad_library — Meta's own API gives commercial ads for the EU / UK only) with the SerpApi key of «الربط بالمنصات».
//   · one search a competitor: his page's ads by its number (page_id), else a search by his word / name kept to his page's name;
//     the running ads, the newest first, the library's first page (30);
//   · a row an ad in mkt_rival_ads' shape (0191): its number checked, its texts cleaned, its links https, its picture Meta's own
//     CDN link only, and its link in the library built from its number (never the provider's word);
//   · the free plan's 250 searches a month are shared with Google Trends and Lens: a competitor read lately is answered from what is
//     stored, and a day has a cap whatever the members ask.
// Nothing here talks to a provider or a database, and the key is in no row and no log.

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
// half an emoji (a cut in the middle of a pair, or a broken one in the text) is no text the database takes: it goes
const LONE = /[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g;
const line = (v, n) => String(v ?? '').replace(LONE, '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n).replace(/[\ud800-\udbff]$/, '').trim();
export const ADS_DAYS = 3; // «نتيجة اخر ٣ ايام» — the default window (by the ad's start)
export const ADS_DAYS_MAX = 30;
export const Q_MAX = 80;
export const ADS_DAY_MAX = 6; // SerpApi searches a day (Cairo's day) for the library — the free plan is 250 a month for everything
export const ADS_CACHE_HOURS = 12; // a competitor read lately is answered from what is stored (no second search)
export const ADS_SHOW_MAX = 24; // the ads a chat answer shows
export const PLATFORMS = Object.freeze(['facebook', 'instagram', 'audience_network', 'messenger', 'whatsapp', 'threads']);
export const META_CDN = /^https:\/\/([a-z0-9-]+\.)*(fbcdn\.net|cdninstagram\.com)\/[^\s<>"]+$/; // as the table's own check (0191): lower case
const SERP = 'https://serpapi.com/search.json';
const PAGE_ID = /^\d{5,20}$/;
const AD_ID = /^\d{5,30}$/;

/** rival_ads { q?, days?, id? } → { req: { q, days, id } } | { error, field }: a competitor's words or id (optional) and the window. */
export function parseAds(b) {
  if (!isObj(b)) return { error: 'bad_request', field: 'body' };
  if (b.q != null && typeof b.q !== 'string') return { error: 'bad_request', field: 'q' };
  if (/[<>]/.test(b.q ?? '')) return { error: 'bad_request', field: 'q' };
  const d = b.days == null ? ADS_DAYS : Number(b.days);
  if (!Number.isInteger(d) || d < 1 || d > ADS_DAYS_MAX) return { error: 'bad_request', field: 'days' };
  let id = null;
  if (b.id != null) { id = Number(b.id); if (!Number.isInteger(id) || id < 1) return { error: 'bad_request', field: 'id' }; }
  return { req: { q: line(b.q ?? '', Q_MAX), days: d, id } };
}

/** A name as it is compared: lower case, the Arabic letters people spell two ways made one, letters and digits only. */
export const fold = (s) => String(s ?? '').toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[^a-z0-9ء-ي]+/g, '');
const same = (a, b) => !!a && !!b && (a === b || a.includes(b) || (a.length >= 3 && b.includes(a)));

/**
 * The competitors a request is about, from the team's list (mkt_competitors, not archived): the one by its id, else the ones the
 * member's words name (his name or his search word), else all of them — in the list's order.
 */
export function pickRivals(list, req) {
  const rows = (Array.isArray(list) ? list : []).filter((c) => isObj(c) && Number.isInteger(Number(c.id)) && line(c.name, 80));
  if (req && req.id != null) return rows.filter((c) => Number(c.id) === req.id);
  const q = fold(req && req.q); if (!q) return rows;
  return rows.filter((c) => same(fold(c.name), q) || same(fold(c.keyword), q));
}

/** The page's number the library is asked by: the team's own (mkt_competitors.page_id), else the one an earlier read learned. */
export function pageIdOf(c, learned) {
  const own = String((c && c.page_id) ?? '').trim(); if (PAGE_ID.test(own)) return own;
  const l = String(learned ?? '').trim(); return PAGE_ID.test(l) ? l : null;
}

/**
 * The search's address for one competitor: his page's running ads in Egypt, the newest first — by the page's number, else by his
 * word / name. SerpApi takes its key in the query only: this URL is never logged and never leaves the server.
 */
export function adsUrl(c, key, learned) {
  const pid = pageIdOf(c, learned);
  return SERP + '?' + new URLSearchParams({ engine: 'meta_ad_library', country: 'EG', active_status: 'active', sort_by: 'most_recent',
    ...(pid ? { page_id: pid } : { q: line((c && (c.keyword || c.name)) ?? '', Q_MAX) }), api_key: key }).toString();
}

const cdn = (u) => (typeof u === 'string' && u.length <= 2000 && META_CDN.test(u) ? u : null);
// a landing link: https only (the library still shows a few http ones — the same address by https), nothing a page could not hold
const landing = (u) => {
  if (typeof u !== 'string') return null;
  const s = /^http:\/\//i.test(u) ? 'https://' + u.slice(7) : u;
  return s.length <= 600 && /^https:\/\/[^\s<>"]+$/.test(s) ? s : null;
};
// a real day only (31 Feb is no date the table takes)
const dayOf = (v) => { const s = String(v ?? ''); if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null; const t = Date.parse(s + 'T00:00:00Z'); return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === s ? s : null; };
// the ad's picture: its image, its video's preview, its first card's — Meta's own CDN only
function thumbOf(ad) {
  const of = (x) => (isObj(x) ? cdn(x.resized_image) || cdn(x.original_image) || cdn(x.video_preview_image) : null);
  for (const k of ['images', 'videos', 'cards', 'extra_images']) for (const x of Array.isArray(ad[k]) ? ad[k] : []) { const u = of(x); if (u) return u; }
  return null;
}

/**
 * SerpApi's answer → { rows, pageId, total }: the ads as mkt_rival_ads rows (without the server's found_at / seen_at), the page's
 * number they carry (remembered for the next read) and how many running ads the library has for his page (null when it says
 * nothing, and for a search by a word — that count is every advertiser's). `byPage` = the search was by the page's number; by a
 * word, only the ads of a page named like the competitor stay.
 */
export function adRows(body, c, byPage) {
  const ads = isObj(body) && Array.isArray(body.ads) ? body.ads : []; const want = fold(c && c.name); const rows = []; const seen = new Set(); let pageId = null;
  for (const a of ads) {
    if (!isObj(a)) continue;
    const id = String(a.ad_archive_id ?? ''); if (!AD_ID.test(id) || seen.has(id)) continue;
    const name = line(a.page_name, 120); if (!name) continue;
    if (!byPage && !same(fold(name), want)) continue;
    seen.add(id);
    const pid = PAGE_ID.test(String(a.page_id ?? '')) ? String(a.page_id) : null; if (pid && !pageId) pageId = pid;
    const card = Array.isArray(a.cards) && isObj(a.cards[0]) ? a.cards[0] : {};
    const fmt = String(a.display_format ?? '').toLowerCase();
    rows.push({ ad_id: id, competitor_id: Number(c.id), page_id: pid, page_name: name, started_on: dayOf(a.start_date),
      platforms: (Array.isArray(a.publisher_platforms) ? a.publisher_platforms : []).map((p) => String(p).toLowerCase()).filter((p, i, l) => PLATFORMS.includes(p) && l.indexOf(p) === i),
      format: /^[a-z_]{1,24}$/.test(fmt) ? fmt : null, video: fmt === 'video' || (Array.isArray(a.videos) && a.videos.length > 0),
      title: line(a.title || card.title, 200) || null, body: line(a.body || card.body, 1200) || null, cta: line(a.call_to_action || card.call_to_action, 60) || null,
      link: landing(a.link) || landing(card.link), url: 'https://www.facebook.com/ads/library/?id=' + id, thumb: thumbOf(a) });
  }
  const t = isObj(body) && isObj(body.search_information) ? Number(body.search_information.total_results) : NaN;
  return { rows, pageId, total: byPage && Number.isFinite(t) && t >= 0 ? Math.floor(t) : null };
}

/**
 * What an answer of SerpApi's means: null = read; 'empty' = the library has nothing for it (no failure — no rows); else why not
 * ('unauthorized' the key, 'quota' the plan's searches, 'provider' / 'failed').
 */
export function serpState(status, body) {
  if (status === 401 || status === 403) return 'unauthorized';
  if (status === 429) return 'quota';
  const e = isObj(body) && typeof body.error === 'string' ? body.error : '';
  if (status === 200 && isObj(body) && !e) return null;
  if (/hasn.?t returned any results|no results/i.test(e)) return 'empty';
  if (/invalid api key|api[_ ]key/i.test(e)) return 'unauthorized';
  if (/run out of searches|searches? (left|per)|your plan|quota/i.test(e)) return 'quota';
  return status >= 500 ? 'provider' : 'failed';
}

/** The start of the window as a day (UTC — an ad's start is a date): `days` days back from now. */
export const sinceDay = (nowMs, days) => new Date(nowMs - days * 86400_000).toISOString().slice(0, 10);

const n0 = (v) => Math.round(Number(v) || 0).toLocaleString('en-US');
const PF = { facebook: 'فيسبوك', instagram: 'إنستجرام', audience_network: 'Audience Network', messenger: 'ماسنجر', whatsapp: 'واتساب', threads: 'ثريدز' };
export const platformsText = (l) => (Array.isArray(l) ? l : []).map((p) => PF[p] || p).join(' · ');
export const STATE_WORD = Object.freeze({ not_linked: 'SerpApi مش مربوط لسه', unauthorized: 'مفتاح SerpApi مرفوض', quota: 'الباقة خلصت النهارده — جرّب بكرة',
  provider: 'SerpApi ماردّش', failed: 'SerpApi ماردّش', none: 'لسه مفيش منافسين في قايمة «إعلانات المنافسين»', no_match: 'مفيش منافس بالاسم ده في قايمة «إعلانات المنافسين»' });
const daysWord = (d) => (d === 1 ? 'يوم' : n0(d) + ' أيام');
export const HINT_PAGE = 'مالقيتش إعلانات باسم صفحته — حط رقم صفحته في كارت «إعلانات المنافسين» عشان القراية تبقى أدق';
/** One ad as a line of text (the chat keeps the text; the cards are drawn from the rows). */
export function adLine(r) {
  const what = line(r.title || r.body || '', 120) || (r.video ? 'فيديو' : 'إعلان');
  return '• ' + r.page_name + (r.started_on ? ' — بدأ ' + r.started_on : '') + ': ' + what + '\n  ' + r.url;
}
/**
 * The answer's text. `groups` = [{ name, fresh: ads started in the window, total: his running ads (null unknown), state: 'ok' |
 * 'cached' | 'waiting' (the day's cap came before him) | a failure's word, hint: 'page' = read by his word and no page of his name
 * was ever found — its number makes the read exact }], `state` = the whole read's ('ok' or why nothing was read).
 */
export function answerText(rows, groups, state, days) {
  const L = Array.isArray(rows) ? rows : []; const G = Array.isArray(groups) ? groups : [];
  if (state !== 'ok' && STATE_WORD[state] && !G.some((g) => g.state === 'ok' || g.state === 'cached')) {
    return STATE_WORD[state] + (state === 'not_linked' ? ' — المفتاح المجاني بيتحط من «الإعدادات › الربط بالمنصات › SerpApi».' : state === 'none' ? ' — ضيف المنافسين من كارت «إعلانات المنافسين».' : '.');
  }
  const read = G.filter((g) => g.state === 'ok' || g.state === 'cached');
  const head = L.length ? 'لقيت ' + n0(L.length) + ' إعلان جديد للمنافسين آخر ' + daysWord(days) + ' (مكتبة إعلانات ميتا — مصر):'
    : 'مفيش إعلانات جديدة للمنافسين آخر ' + daysWord(days) + ' (مكتبة إعلانات ميتا — مصر).';
  const per = read.map((g) => '• ' + g.name + ': ' + (g.fresh ? n0(g.fresh) + ' جديد' : g.hint === 'page' ? HINT_PAGE : 'مفيش جديد') + (g.total != null ? ' · ' + n0(g.total) + ' شغّال دلوقتي' : ''));
  const off = G.filter((g) => g.state !== 'ok' && g.state !== 'cached').map((g) => '• ' + g.name + ': ' + (g.state === 'waiting' ? STATE_WORD.quota : STATE_WORD[g.state] || STATE_WORD.failed));
  return [head, ...per, L.length ? '\nالإعلانات:' : '', ...L.slice(0, ADS_SHOW_MAX).map(adLine), off.length ? '\nمنافسين ماقريتهمش المرة دي:\n' + off.join('\n') : ''].filter(Boolean).join('\n').slice(0, 3900);
}
