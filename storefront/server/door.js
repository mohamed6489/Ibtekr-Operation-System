// The one door to the data, and what it keeps: env.read when the host gives it, else Supabase's rpc by the same
// three names. Built once for the whole file — a door made per visit would forget what it keeps between one visit and
// the next.
const MINUTE = 60 * 1000;

// what was read, per env, for a minute: a refusal is never kept
const kept = new WeakMap();
let one = null;
const shared = () => (one || (one = new Map()));
const MOST = 400; // pages and menus kept at a time: what a visitor types does not fill the memory
const cacheOf = (env) => {
  let cache = kept.get(env);
  if (!cache) {
    cache = new Map();
    kept.set(env, cache);
  }
  return cache;
};

/** One read of the data, kept for a minute per env; a refusal is never kept, and an old answer is better than none. */
export async function readCached(env, name, args) {
  // a preview is never kept and never read live: the key asks sf_preview, which answers the same read with the
  // panel's drafts on top (SF-022 §4). A wrong or expired key answers null, and the caller serves the ordinary page.
  if (env.previewToken) {
    return read(env, 'sf_preview', { token: env.previewToken, ask: { read: name, args: args || {} } });
  }
  // with no env.read the door is one for the whole file, so what it keeps is one too (a visit may bring an env of its
  // own)
  const cache = env.read ? cacheOf(env) : shared(), key = name + JSON.stringify(args || {});
  const at = cache.get(key);
  if (at && Date.now() - at.t < MINUTE) return at.v;
  try {
    const value = await read(env, name, args);
    // SF-038 §4: the owner's words come with the site's own read — the changed keys, for the language that was read
    if (name === 'sf_site' && value && value.texts) {
      const lang = args && args.lang === 'ar' ? 'ar' : 'en';
      globalThis.IBWordOver = Object.assign({ en: {}, ar: {} }, globalThis.IBWordOver || {}, { [lang]: value.texts });
    }
    cache.delete(key);
    if (cache.size >= MOST) cache.delete(cache.keys().next().value); // the oldest goes
    cache.set(key, { t: Date.now(), v: value });
    return value;
  } catch (e) {
    // the minute is over and the data does not answer: what we have is better than a closed shop
    if (at) return at.v;
    throw e;
  }
}

const doors = new Map();
// the two reads every page stands on: a null from one of them is the door refusing, not an empty shop
const LOCKED = ['sf_links', 'sf_site'];

/** The door of one env: env.read when the host gives it, else Supabase's rpc by the same three names. */
export function doorOf(env) {
  if (env.read) return env.read;
  const url = String(env.SUPABASE_URL || ''), key = String(env.SUPABASE_ANON_KEY || '');
  const pair = url + '\u0000' + key;
  if (!doors.has(pair)) {
    doors.set(pair, async (name, args = {}) => {
      const headers = { apikey: key, authorization: `Bearer ${key}`, 'content-type': 'application/json' };
      // the key the database's own door checks (SF-014 §2): without it every read answers null
      const readKey = String(env.STORE_READ_KEY || '');
      if (readKey) headers['x-store-read'] = readKey;
      const res = await fetch(`${url}/rest/v1/rpc/${name}`, {
        method: 'POST',
        headers,
        body: JSON.stringify(args),
        signal: AbortSignal.timeout(8000), // the page waits for a shop, not for a database that is gone
      });
      if (!res.ok) throw new Error('the data did not answer');
      const answer = await res.json();
      // a wrong key closes the shop's door and never a page: the last copy is served, else a 503 — never a 404
      if (answer === null && LOCKED.includes(name)) throw new Error('the door is closed');
      return answer;
    });
  }
  return doors.get(pair);
}

/** The one door to the data: env.read when the host gives it, else Supabase's rpc by the same three names. */
export const read = (env, name, args) => doorOf(env)(name, args);
