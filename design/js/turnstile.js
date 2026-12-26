// Turnstile, only when the function asks for it: the page never talks to Cloudflare before that, and a page that cannot reach it
// still lets the customer try — the function decides. The site key comes in the function's own answer (403 'turnstile'), so no key
// is written into this page.
const SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
let loading = null;

const load = () => (loading ??= new Promise((ok, no) => {
  const s = document.createElement('script');
  s.src = SRC; s.async = true; s.defer = true;
  s.onload = () => ok(window.turnstile);
  s.onerror = () => no(new Error('turnstile'));
  document.head.append(s);
}));

/** One token from an invisible widget, or null when the check cannot run here. */
export async function getToken(siteKey) {
  try {
    const ts = await load();
    if (!ts || !siteKey) return null;
    const box = document.createElement('div');
    box.hidden = true;
    document.body.append(box);
    return await new Promise((ok) => {
      const timer = setTimeout(() => ok(null), 15_000);
      ts.render(box, { sitekey: siteKey, size: 'invisible', callback: (token) => { clearTimeout(timer); ok(token); }, 'error-callback': () => { clearTimeout(timer); ok(null); } });
      try { ts.execute(box); } catch { clearTimeout(timer); ok(null); }
    });
  } catch {
    return null;
  }
}
