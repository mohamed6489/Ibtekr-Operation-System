// Turnstile, only when the function asks for it: the page never talks to Cloudflare before that, and a page that cannot reach it
// still lets the customer try — the function decides. The site key comes in the function's own answer (403 'turnstile'), so no key
// is written into this page.
// One widget for the whole page, put in and taken out again for each token: the page asks for a token on every save, and a fresh
// hidden box for each of them stayed in the document for good — a hundred saves left a hundred widgets behind (REVIEW item 19).
const SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
let loading = null;
let box = null; // the one widget the page keeps: emptied and removed after every token

const load = () => (loading ??= new Promise((ok, no) => {
  const s = document.createElement('script');
  s.src = SRC; s.async = true; s.defer = true;
  s.onload = () => ok(window.turnstile);
  s.onerror = () => no(new Error('turnstile'));
  document.head.append(s);
}));

const drop = (id) => {
  try { if (id !== null && window.turnstile) window.turnstile.remove(id); } catch { /* the widget is already gone */ }
  if (box && box.parentNode) box.parentNode.removeChild(box);
  box = null;
};

// one request at a time: the page has a single box, so a token asked for while another was being made took the other's box away,
// and the first waited its fifteen seconds and came back empty (REVIEW item 5). Each request waits for the one before it.
let queue = Promise.resolve();

/** One token from an invisible widget, or null when the check cannot run here. */
export function getToken(siteKey) {
  const run = queue.then(() => one(siteKey), () => one(siteKey));
  queue = run.then(() => null, () => null);
  return run;
}

async function one(siteKey) {
  let id = null;
  try {
    const ts = await load();
    if (!ts || !siteKey) return null;
    drop(id);
    box = document.createElement('div');
    box.hidden = true;
    document.body.append(box);
    return await new Promise((ok) => {
      let done = false;
      const finish = (token) => { if (done) return; done = true; clearTimeout(timer); drop(id); ok(token); };
      const timer = setTimeout(() => finish(null), 15_000);
      id = ts.render(box, { sitekey: siteKey, size: 'invisible', callback: finish, 'error-callback': () => finish(null) });
      try { ts.execute(id); } catch { finish(null); }
    });
  } catch {
    drop(id);
    return null;
  }
}
