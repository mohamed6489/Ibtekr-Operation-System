// The request a page is asked with: the address without the words an advertisement leaves behind, the rest in one
// order (by name, then by value), and nothing of the visitor — no cookie, no header of theirs. Two visits that differ
// only in where they came from are one page to the cache, and one page cannot be handed to the wrong visitor.
const AD = /^(utm_|fbclid$|gclid$|msclkid$|yclid$|ttclid$|twclid$|igshid$|mc_cid$|mc_eid$|_gl$|_ga$)/i;

/** Whether a word of the address is one an advertisement put there. */
export const isAd = (name) => AD.test(name);

/** The words an advertisement left in the address, as they came. */
export const adsOf = (url) => [...url.searchParams].filter(([name]) => isAd(name));

/** The address a page is asked with: the advertisement's words out, and what is left in one order. */
export function cleanUrl(url) {
  const kept = [...url.searchParams]
    .filter(([name]) => !isAd(name))
    .sort(([a, av], [b, bv]) => (a === b ? String(av).localeCompare(String(bv)) : a.localeCompare(b)));
  const search = kept.length ? `?${new URLSearchParams(kept).toString()}` : '';
  return new URL(url.pathname + search, url.origin);
}

/** The same request, asked again with the clean address and none of the visitor's own headers. */
export const cleanRequest = (request, url) => new Request(cleanUrl(url), { method: request.method, headers: {} });

/** A move that keeps what the visitor came with: the advertisement's words ride on to the new address. */
export function withAds(answer, ads) {
  if (answer.status !== 301 || !ads.length) return answer;
  const at = answer.headers.get('location');
  if (!at) return answer;
  const to = new URL(at, 'https://shop.invalid');
  for (const [name, value] of ads) if (!to.searchParams.has(name)) to.searchParams.append(name, value);
  const headers = new Headers(answer.headers);
  headers.set('location', at.startsWith('http') ? to.toString() : to.pathname + to.search + to.hash);
  return new Response(answer.body, { status: answer.status, headers });
}
