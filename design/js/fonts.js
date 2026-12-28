// The fonts the team added after the page was made («خطوط جديدة» in the system): they are files in our own bucket, not in this page's
// folder, so their bytes are read and handed to the browser as fonts. The ones the page came with are in css/tokens.css.
const got = new Map(); // address → the job, once
const one = (f) => {
  if (!f || !f.url || !f.family) return null;
  if (!got.has(f.url)) {
    got.set(f.url, (async () => {
      const res = await fetch(f.url, { credentials: 'omit', referrerPolicy: 'no-referrer' });
      if (!res.ok) throw new Error('font');
      const face = new FontFace(f.family, await res.arrayBuffer(), { weight: String(f.weight || 400) });
      document.fonts.add(await face.load());
    })().catch(() => { got.delete(f.url); })); // a font that did not arrive: the page's own draws the words, and the next visit asks again
  }
  return got.get(f.url);
};
export const loadFonts = (list) => Promise.race([Promise.all((list || []).map(one)), new Promise((ok) => setTimeout(ok, 6000))]);
