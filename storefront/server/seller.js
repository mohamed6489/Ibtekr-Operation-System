// SF-021 · «البائع الذكي»'s one question, asked through the shop's own door: `GET /api?seller=<number>&lang=<ar|en>`.
// The answer is the imagine function's (`?seller=`, the same for every visitor and kept an hour there), asked with the
// visitor's address so the function counts whoever is looking — never the Worker's own. Nothing of the visitor is in
// the question, and nothing of it comes back.
const MOST_WAIT = 6;
const isObj = (v) => Boolean(v) && typeof v === 'object';

/** A JSON answer, kept an hour: the seller's words for one piece are the same for everyone. */
const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=3600' },
  });

/** The address the platform saw, or none: the function's own caller reader takes it from here. */
const addressOf = (request) => request.headers.get('cf-connecting-ip') || '';

/** Where the question goes, and how it is signed: null when there is nothing to ask or nowhere to ask it. */
function asked(request, url, env) {
  const id = Number(url.searchParams.get('seller'));
  const base = String(env.SUPABASE_URL || '');
  if (!Number.isInteger(id) || id <= 0 || !base) return null;
  const target = new URL(base + '/functions/v1/imagine');
  target.searchParams.set('seller', String(id));
  target.searchParams.set('lang', url.searchParams.get('lang') === 'ar' ? 'ar' : 'en');
  // the function's own door: the shop's public key, the same pair the pages read with
  const key = String(env.SUPABASE_ANON_KEY || '');
  const headers = { accept: 'application/json', apikey: key, authorization: `Bearer ${key}` };
  const address = addressOf(request);
  if (address) headers['x-forwarded-for'] = address;
  return { target, headers };
}

/** The function's answer, or null when it never answered: a timeout, a dead door and a refusal read the same. */
async function answerOf(ask, send) {
  try {
    const answer = await send(ask.target, { headers: ask.headers, signal: AbortSignal.timeout(MOST_WAIT * 1000) });
    return answer.ok ? await answer.json() : null;
  } catch (error) {
    return null;
  }
}

/** The seller's question, answered by the function, or `{on: false}` when it cannot be asked. */
export async function sellerAnswer(request, url, env) {
  const ask = asked(request, url, env);
  if (!ask) return json({ on: false, error: 'seller' }, 400);
  const body = await answerOf(ask, env.fetch || fetch);
  return json(isObj(body) ? body : { on: false });
}
