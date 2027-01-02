// The door of the shop: what comes in, and which of the two Workers answers it. A file of the shell is answered here;
// a page is answered by Pages (ctx.exports.Pages on the host, the module itself in Node). Only GET and HEAD come in.
import { Pages } from './pages.js';
import { adsOf, cleanRequest, withAds } from './clean.js';
import { busy, sec } from './respond.js';
import { quoteAnswer } from './quote.js';
import { sellerAnswer } from './seller.js';
import { signedAnswer } from './store-call.js';
import { lookAnswer } from './look.js';
import { mediaAnswer } from './media.js';

const langOfPath = (p) => (/^\/ar(\/|$)/.test(p) ? 'ar' : 'en');
const FILES = /^\/(_sf\/|imagine\/[^/]+$)/; // a file, not the page «تخيّل» itself

/** How long a file of the shop is kept: a shell file forever, «تخيّل»'s build an hour, and a missing one not at all. */
const keptOf = (pathname, status) => {
  if (status !== 200) return 'no-store';
  return pathname.startsWith('/_sf/') ? 'public, max-age=31536000, immutable' : 'public, max-age=3600';
};

/** A file of the shop, as the host gives it, with the one header the shop decides. */
async function fileOf(request, url, env) {
  // SF-038: the look's file is made here, not kept in the bucket — its name is its content
  const look = await lookAnswer(request, url, env);
  if (look) return look;
  const hit = await env.ASSETS.fetch(request);
  const out = new Response(hit.body, hit);
  out.headers.set('cache-control', keptOf(url.pathname, hit.status));
  out.headers.set('x-content-type-options', 'nosniff');
  return out;
}

/** The shop's answers under /api, or null when this is not one of them. */
function apiAnswer(request, url, env) {
  if (url.pathname === '/api/quote' && request.method === 'POST') return quoteAnswer(request);
  // SF-037 §2: the way back from the design page, signed with the store door's line and forwarded to the checkout function
  const signed = /^\/api\/(design_take)$/.exec(url.pathname);
  if (signed && request.method === 'POST') return signedAnswer(request, signed[1], env, url);
  if (url.pathname === '/api' && request.method === 'GET' && url.searchParams.has('seller')) {
    return sellerAnswer(request, url, env);
  }
  return null;
}

/** The door of the shop: a file of the shell answered here, a page answered by Pages. */
export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const lang = langOfPath(url.pathname);
    // the shop's two answers under /api: the cart's sum (a POST of lines and codes, answered by money-rules) and
    // SF-021's smart seller (one question for one piece, answered by the function)
    const api = url.pathname.startsWith('/api') ? apiAnswer(request, url, env) : null;
    if (api) return api;
    // SF-026: the pictures — served under the old site's own addresses and ours, and the one PUT the store takes
    // (rules G4's single exception). It answers before the method check below, which is what lets a PUT in at all.
    const media = await mediaAnswer(request, url, env);
    if (media) return media;
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response(null, { status: 405, headers: sec({ allow: 'GET, HEAD' }) });
    }
    // a file of the shell, and SF-021's «تخيّل» beside it: a shell file carries its content in its name and is kept
    // forever; the store's build is named once, so it is kept an hour and asked for again
    if (FILES.test(url.pathname)) return fileOf(request, url, env);
    try {
      const pages = ctx?.exports?.Pages ?? Pages;
      // the page is asked with the clean address: two visits that differ only in where they came from are one page
      const answer = await pages.fetch(cleanRequest(request, url), env);
      return withAds(answer, adsOf(url));
    } catch (e) {
      return busy({ env, lang, path: url.pathname, head: request.method === 'HEAD' });
    }
  },
};
