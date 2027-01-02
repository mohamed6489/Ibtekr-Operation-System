// The look's own file (brief-SF-038-v1 §2): /_sf/look-<12 of the SHA-256 of the CSS>.css.
// A name is the content, so the answer is simple and safe:
//   · the hash of the look on the site, or of the look it replaced → 200, immutable for a year (a page opened before a
//     publish still asks for the old name, and it must still answer);
//   · any other hash → 404, no-store — asking for the next look before it is published gets nothing, and nothing is kept
//     under that name, which is the whole reason the name is the content and not a counter;
//   · the draft: /_sf/look-draft.css?preview=<key> → 200, no-store, built from the preview's own read.
import '../lib/look-css.js'; // registers globalThis.IBLookCss — the one builder of the look's CSS
import { readCached } from './door.js';
import { previewEnv, tokenOf } from './preview.js';

const CSS = 'text/css; charset=utf-8';
const NAMED = /^\/_sf\/look-([0-9a-f]{12})\.css$/;
const DRAFT = '/_sf/look-draft.css';

/** The CSS of one look, and its name — the same bytes for the same look, whoever asks. */
async function cssOf(look) {
  const L = globalThis.IBLookCss;
  const css = L.cssOf(look || {});
  return { css, hash: await L.hashOf(css) };
}

const answer = (body, status, kept) =>
  new Response(status === 200 ? body : '', {
    status,
    headers: { 'content-type': CSS, 'cache-control': kept, 'x-content-type-options': 'nosniff' },
  });

/** The look's file, or null when this address is not one of them. */
export async function lookAnswer(request, url, env) {
  const named = NAMED.exec(url.pathname);
  if (!named && url.pathname !== DRAFT) return null;
  const site = await readCached(env, 'sf_site', { lang: 'en' }) || {};

  if (url.pathname === DRAFT) {
    // the draft is the preview's: a wrong or missing key is not a draft, it is nothing
    const token = tokenOf(url);
    if (!token) return answer('', 404, 'no-store');
    const draft = await readCached(previewEnv(env, token), 'sf_site', { lang: 'en' });
    if (!draft || !draft.look) return answer('', 404, 'no-store');
    const one = await cssOf(draft.look);
    return answer(one.css, 200, 'no-store');
  }

  const want = named[1];
  const live = await cssOf(site.look);
  if (live.hash === want) return answer(live.css, 200, 'public, max-age=31536000, immutable');
  if (site.look_prev) {
    const before = await cssOf(site.look_prev);
    if (before.hash === want) return answer(before.css, 200, 'public, max-age=31536000, immutable');
  }
  return answer('', 404, 'no-store');
}
