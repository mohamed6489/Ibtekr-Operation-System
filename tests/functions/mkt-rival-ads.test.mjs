// «آخر إعلانات المنافسين» (docs/superpowers/plans/2026-12-01-rival-ads.md — Safwat 28 Nov): the pure part of mkt-publish rival_ads —
// the request, the competitors it is about, the library's address through SerpApi, an answer's ads as rows, SerpApi's own refusals
// and the answer's text. No key is in a row; an ad's link in the library is built from its number, its picture is Meta's CDN only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ADS_CACHE_HOURS, ADS_DAYS, ADS_DAY_MAX, HINT_PAGE, META_CDN, STATE_WORD, adLine, adRows, adsUrl, answerText, fold, pageIdOf, parseAds, pickRivals, platformsText, serpState, sinceDay } from '../../supabase/functions/_shared/mkt-rival-ads.js';

const RIVALS = [
  { id: 1, name: 'Homzmart', page_id: '104212345678901', keyword: null },
  { id: 2, name: 'إفرشلي', page_id: null, keyword: 'efreshli' },
  { id: 3, name: 'Decobate', page_id: null, keyword: null },
];
const ad = (o = {}) => ({ position: 1, ad_archive_id: '1702938977100376', details_link: 'https://evil.example/ads?id=1', is_active: true, start_date: '2026-11-29',
  publisher_platforms: ['facebook', 'instagram', 'facebook', 'myspace'], page_id: '104212345678901', page_name: 'Homzmart', display_format: 'image',
  title: 'كنبة  مودرن', body: 'خصم 20% <b>النهارده</b>\nعلى الكنب', caption: 'homzmart.com', link: 'http://homzmart.com/sofa?x=1', call_to_action: 'Shop now',
  images: [{ original_image: 'https://scontent-lga3-2.xx.fbcdn.net/v/t39/a.jpg?oe=1', resized_image: 'https://scontent-lga3-2.xx.fbcdn.net/v/t39/a_600.jpg?oe=1' }], ...o });

test('the request: a competitor\'s words without < or >, a window of 1–30 days (3 by default), an id', () => {
  assert.deepEqual(parseAds({}), { req: { q: '', days: ADS_DAYS, id: null } });
  assert.deepEqual(parseAds({ q: '  Homzmart  ', days: 7, id: 2 }), { req: { q: 'Homzmart', days: 7, id: 2 } });
  for (const [b, f] of [[{ q: '<b>' }, 'q'], [{ q: 5 }, 'q'], [{ days: 0 }, 'days'], [{ days: 31 }, 'days'], [{ days: 1.5 }, 'days'], [{ id: 0 }, 'id'], [{ id: 'x' }, 'id'], [null, 'body']]) assert.equal(parseAds(b).field, f);
});

test('the competitors a request is about: by id, by the member\'s words (the name or the search word, Arabic letters folded), else all', () => {
  assert.deepEqual(pickRivals(RIVALS, { q: '', id: null }).map((c) => c.id), [1, 2, 3]);
  assert.deepEqual(pickRivals(RIVALS, { q: '', id: 2 }).map((c) => c.id), [2]);
  assert.deepEqual(pickRivals(RIVALS, { q: 'homz mart', id: null }).map((c) => c.id), [1]);
  assert.deepEqual(pickRivals(RIVALS, { q: 'افرشلى', id: null }).map((c) => c.id), [2], 'أ / إ and ى / ي are one');
  assert.deepEqual(pickRivals(RIVALS, { q: 'Efreshli Egypt', id: null }).map((c) => c.id), [2], 'his search word inside the member\'s words');
  assert.deepEqual(pickRivals(RIVALS, { q: 'ikea', id: null }), []);
  assert.deepEqual(pickRivals([{ id: 'x', name: 'a' }, { id: 4, name: ' ' }, null], { q: '', id: null }), [], 'a row without an id or a name is no competitor');
  assert.equal(fold('Zara  Home!'), 'zarahome');
});

test('the library\'s address: Egypt, the running ads, the newest first — by the page\'s number, else the word or the name; the key in the query only', () => {
  const byPage = new URL(adsUrl(RIVALS[0], 'KEY123'));
  assert.equal(byPage.origin + byPage.pathname, 'https://serpapi.com/search.json');
  assert.deepEqual(Object.fromEntries(byPage.searchParams), { engine: 'meta_ad_library', country: 'EG', active_status: 'active', sort_by: 'most_recent', page_id: '104212345678901', api_key: 'KEY123' });
  assert.equal(new URL(adsUrl(RIVALS[1], 'K')).searchParams.get('q'), 'efreshli'); assert.equal(new URL(adsUrl(RIVALS[1], 'K')).searchParams.get('page_id'), null);
  assert.equal(new URL(adsUrl(RIVALS[2], 'K')).searchParams.get('q'), 'Decobate');
  // a page's number an earlier read learned is used; the team's own number wins; a bad one is nothing
  assert.equal(new URL(adsUrl(RIVALS[2], 'K', '998877665544')).searchParams.get('page_id'), '998877665544');
  assert.equal(pageIdOf(RIVALS[0], '111111'), '104212345678901'); assert.equal(pageIdOf(RIVALS[2], '12'), null); assert.equal(pageIdOf(RIVALS[2], '1 or 1=1'), null);
});

test('an answer\'s ads as rows: the number checked, the texts cleaned, the links https, the picture Meta\'s CDN only, the library link built here', () => {
  const body = { search_information: { total_results: 17 }, ads: [ad(),
    ad({ ad_archive_id: '2002', display_format: 'VIDEO', images: [], videos: [{ video_sd: 'https://video.xx.fbcdn.net/v.mp4', video_preview_image: 'https://scontent.xx.fbcdn.net/p.jpg' }], link: 'javascript:alert(1)', start_date: '2026-13-45' }),
    ad({ ad_archive_id: '300300', display_format: 'dpa', title: '', body: '', images: [], call_to_action: '', link: 'ftp://x', cards: [{ title: 'كرسي', body: 'خشب زان', link: 'https://homzmart.com/chair', call_to_action: 'Shop Now', original_image: 'https://evil.example/x.jpg', resized_image: 'https://scontent.xx.fbcdn.net/c.jpg' }] }),
    ad({ ad_archive_id: '1702938977100376' }), ad({ ad_archive_id: 'abc' }), ad({ ad_archive_id: '400400', page_name: '' }), 'x', null] };
  const { rows, pageId, total } = adRows(body, RIVALS[0], true);
  assert.deepEqual(rows.map((r) => r.ad_id), ['1702938977100376', '300300'], 'a bad number, a repeat, an ad with no page name and a 4-digit id are left out');
  assert.equal(pageId, '104212345678901'); assert.equal(total, 17);
  const r = rows[0];
  assert.deepEqual(r, { ad_id: '1702938977100376', competitor_id: 1, page_id: '104212345678901', page_name: 'Homzmart', started_on: '2026-11-29', platforms: ['facebook', 'instagram'], format: 'image', video: false,
    title: 'كنبة مودرن', body: 'خصم 20% b النهارده /b على الكنب', cta: 'Shop now', link: 'https://homzmart.com/sofa?x=1', url: 'https://www.facebook.com/ads/library/?id=1702938977100376', thumb: 'https://scontent-lga3-2.xx.fbcdn.net/v/t39/a_600.jpg?oe=1' });
  assert.ok(!/[<>]/.test(JSON.stringify(rows)), 'no < or > in a row');
  // a catalogue ad: its first card's words, link and picture (the card's picture off Meta's CDN is not taken)
  assert.deepEqual([rows[1].title, rows[1].body, rows[1].cta, rows[1].link, rows[1].thumb, rows[1].format], ['كرسي', 'خشب زان', 'Shop Now', 'https://homzmart.com/chair', 'https://scontent.xx.fbcdn.net/c.jpg', 'dpa']);
  // a video: its preview picture, a bad link and a bad date are nothing
  const v = adRows({ ads: [ad({ ad_archive_id: '2002200', display_format: 'VIDEO', images: [], videos: [{ video_preview_image: 'https://scontent.xx.fbcdn.net/p.jpg' }], link: 'javascript:alert(1)', start_date: '2026-13-45' })] }, RIVALS[0], true).rows[0];
  assert.deepEqual([v.video, v.format, v.thumb, v.link, v.started_on], [true, 'video', 'https://scontent.xx.fbcdn.net/p.jpg', null, null]);
  assert.deepEqual(adRows(null, RIVALS[0], true), { rows: [], pageId: null, total: null });
  assert.equal(adRows({ ads: [], search_information: { total_results: 'x' } }, RIVALS[0], true).total, null);
});

test('a row is one the table takes (0191\'s checks): no half emoji after a cut, a real day only, the picture\'s host as the check spells it', () => {
  // the title is cut at 200: the emoji across the cut goes whole (a lone half is no text Postgres takes — it would refuse the batch)
  const long = adRows({ ads: [ad({ title: 'ك'.repeat(199) + '😀' + 'x', body: 'نص \ud83d مكسور' })] }, RIVALS[0], true).rows[0];
  assert.equal(long.title, 'ك'.repeat(199)); assert.equal(long.body, 'نص مكسور');
  assert.ok(!/[\ud800-\udfff]/.test(adRows({ ads: [ad({ title: '😀'.repeat(150) })] }, RIVALS[0], true).rows[0].title.replace(/[\ud800-\udbff][\udc00-\udfff]/g, '')), 'whole pairs only');
  assert.equal(adRows({ ads: [ad({ title: 'عرض 🎁 جديد' })] }, RIVALS[0], true).rows[0].title, 'عرض 🎁 جديد', 'a whole emoji stays');
  for (const d of ['2026-02-31', '2026-13-01', '2026-00-10', '26-11-29', '2026-11-29T00:00:00Z', '']) assert.equal(adRows({ ads: [ad({ start_date: d })] }, RIVALS[0], true).rows[0].started_on, null, d);
  assert.equal(adRows({ ads: [ad({ start_date: '2028-02-29' })] }, RIVALS[0], true).rows[0].started_on, '2028-02-29');
  // the table's check is case-sensitive: an upper-case host is no picture (the row stays, without it)
  assert.equal(adRows({ ads: [ad({ images: [{ resized_image: 'https://SCONTENT.xx.fbcdn.net/a.jpg' }] })] }, RIVALS[0], true).rows[0].thumb, null);
  for (const u of ['https://fbcdn.net.evil.example/a.jpg', 'https://evilfbcdn.net/a.jpg', 'http://scontent.xx.fbcdn.net/a.jpg', 'https://scontent.xx.fbcdn.net/a b.jpg', 'https://scontent.xx.fbcdn.net/"x']) assert.equal(META_CDN.test(u), false, u);
  assert.ok(META_CDN.test('https://scontent-lga3-2.xx.fbcdn.net/v/t39.35426-6/a.jpg?_nc_cat=1&oe=6789')); assert.ok(META_CDN.test('https://scontent.cdninstagram.com/v/a.jpg'));
  // the lengths the table holds
  const big = adRows({ ads: [ad({ title: 'ع'.repeat(500), body: 'ب'.repeat(5000), call_to_action: 'c'.repeat(200), page_name: 'ص'.repeat(300), link: 'https://x.example/' + 'a'.repeat(700) })] }, RIVALS[0], true).rows[0];
  assert.deepEqual([big.title.length, big.body.length, big.cta.length, big.page_name.length, big.link], [200, 1200, 60, 120, null]);
});

test('a search by a word keeps the ads of a page named like the competitor only; by the page\'s number every ad is his', () => {
  const body = { ads: [ad({ ad_archive_id: '500500', page_name: 'Decobate - ديكوبيت', page_id: '555666777' }), ad({ ad_archive_id: '600600', page_name: 'Some Reseller', page_id: '111222333' }), ad({ ad_archive_id: '700700', page_name: 'DECOBATE' })] };
  const got = adRows(body, RIVALS[2], false);
  assert.deepEqual(got.rows.map((r) => r.ad_id), ['500500', '700700']); assert.equal(got.pageId, '555666777', 'the page\'s number is learned from his own ad');
  assert.equal(got.rows[0].competitor_id, 3);
  assert.equal(adRows(body, RIVALS[2], true).rows.length, 3);
  // the library's count for a word is every advertiser's — said for a page's own search only
  const counted = { ...body, search_information: { total_results: 4200 } };
  assert.equal(adRows(counted, RIVALS[2], false).total, null); assert.equal(adRows(counted, RIVALS[2], true).total, 4200);
});

test('SerpApi\'s own word: read, nothing found (no failure), the key, the plan\'s searches, down', () => {
  assert.equal(serpState(200, { ads: [] }), null);
  assert.equal(serpState(200, { error: "Meta Ad Library hasn't returned any results for this query." }), 'empty');
  assert.equal(serpState(401, { error: 'Invalid API key. Your API key should be here: https://serpapi.com/manage-api-key' }), 'unauthorized');
  assert.equal(serpState(200, { error: 'Invalid API key.' }), 'unauthorized');
  assert.equal(serpState(429, { error: 'Your account has run out of searches.' }), 'quota'); assert.equal(serpState(200, { error: 'Your account has run out of searches.' }), 'quota');
  assert.equal(serpState(503, null), 'provider'); assert.equal(serpState(0, null), 'failed'); assert.equal(serpState(200, null), 'failed'); assert.equal(serpState(400, { error: 'Unsupported `country` parameter.' }), 'failed');
});

test('the answer\'s text: the new ads of the window by competitor with his running ads, each ad a line with its library link; what was not read says why', () => {
  const rows = adRows({ ads: [ad(), ad({ ad_archive_id: '900900', title: '', body: '', display_format: 'video', videos: [{}] })] }, RIVALS[0], true).rows;
  const t = answerText(rows, [{ name: 'Homzmart', fresh: 2, total: 17, state: 'ok' }, { name: 'إفرشلي', fresh: 0, total: null, state: 'cached' }, { name: 'Decobate', fresh: 0, total: null, state: 'waiting' }], 'ok', 3);
  assert.match(t, /^لقيت 2 إعلان جديد للمنافسين آخر 3 أيام/);
  assert.match(t, /• Homzmart: 2 جديد · 17 شغّال دلوقتي/); assert.match(t, /• إفرشلي: مفيش جديد/);
  assert.match(t, /• Homzmart — بدأ 2026-11-29: كنبة مودرن\n {2}https:\/\/www\.facebook\.com\/ads\/library\/\?id=1702938977100376/);
  assert.match(t, /: فيديو\n/); assert.match(t, /منافسين ماقريتهمش المرة دي:\n• Decobate: الباقة خلصت النهارده/);
  assert.equal(adLine(rows[0]).split('\n').length, 2);
  assert.match(answerText([], [{ name: 'Homzmart', fresh: 0, total: 4, state: 'ok' }], 'ok', 1), /^مفيش إعلانات جديدة للمنافسين آخر يوم/);
  // read by his word and no page of his name ever found: the page's number is what makes it exact
  const hinted = answerText([], [{ name: 'Decobate', fresh: 0, total: null, state: 'ok', hint: 'page' }, { name: 'Homzmart', fresh: 0, total: 4, state: 'cached' }], 'ok', 3);
  assert.ok(hinted.includes('• Decobate: ' + HINT_PAGE)); assert.match(hinted, /• Homzmart: مفيش جديد · 4 شغّال دلوقتي/);
  // nothing read at all: the reason, and where to fix it
  assert.match(answerText([], [], 'not_linked', 3), /SerpApi مش مربوط لسه — المفتاح المجاني بيتحط من «الإعدادات › الربط بالمنصات › SerpApi»/);
  assert.match(answerText([], [], 'none', 3), /لسه مفيش منافسين/); assert.equal(answerText([], [], 'no_match', 3), STATE_WORD.no_match + '.');
  assert.match(answerText([], [{ name: 'Homzmart', fresh: 0, total: null, state: 'unauthorized' }], 'unauthorized', 3), /مفتاح SerpApi مرفوض/);
  assert.ok(answerText(Array.from({ length: 60 }, (_, i) => ({ ...rows[0], ad_id: String(100000 + i), body: 'x'.repeat(300) })), [], 'ok', 3).length <= 3900);
  assert.equal(platformsText(['facebook', 'instagram', 'threads']), 'فيسبوك · إنستجرام · ثريدز');
});

test('the window and the caps', () => {
  assert.equal(sinceDay(Date.parse('2026-12-01T10:00:00Z'), 3), '2026-11-28');
  assert.ok(ADS_DAY_MAX * 31 <= 250, 'a month of full days stays inside SerpApi\'s free plan'); assert.ok(ADS_CACHE_HOURS >= 6);
});
