// feeds.js — الفيدز (brief-SF-028 §4 · العقد §8). الرد **stream**: الصفحات بتتقرا 500 في المرة وبتتكتب وهي رايحة،
// فمفيش ملف كامل في الذاكرة. والكاش: المتصفح 5 دقايق، والحافة 6 ساعات (والقديم لو الداتا وقعت يوم).
import { item, row } from '../lib/feed-row.js';

/** نفس هيدرز العقد §8 للفيدز. */
export const FEED_HEADERS = {
  'content-type': 'application/xml; charset=utf-8',
  'cache-control': 'public, max-age=300',
  'cloudflare-cdn-cache-control': 'public, max-age=21600, stale-if-error=86400',
};

const PROLOGUE =
  '<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0"><channel>';

/**
 * فيد واحد كـstream.
 * @param {string} name المسار المطلوب (زي ما هو في مستند `feeds`).
 * @param {object} deps `{ read, site, lang }` — `read(page)` بترجّع صفحة منتجات (500).
 * @returns {Promise<Response>} الرد، أو null لو المسار مش في المستند.
 */
export async function feedAnswer(name, deps) {
  const read = deps && deps.read;
  if (!read) return null;
  const first = await read(1);
  if (!first || !Array.isArray(first)) return null;
  const site = String((deps && deps.site) || '');
  const lang = (deps && deps.lang) === 'en' ? 'en' : 'ar';
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      controller.enqueue(encoder.encode(PROLOGUE));
      let page = 1;
      let rows = first;
      while (rows && rows.length) {
        for (const p of rows) {
          const r = row(p, { site, lang });
          if (r) controller.enqueue(encoder.encode(item(r)));
        }
        page += 1;
        rows = page > 1 ? await read(page) : [];
      }
      controller.enqueue(encoder.encode('</channel></rss>'));
      controller.close();
    },
  });
  return new Response(stream, { status: 200, headers: FEED_HEADERS });
}
