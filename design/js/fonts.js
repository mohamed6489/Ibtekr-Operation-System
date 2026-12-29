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
/** The fonts a question's own page is written in: its lines are measured, so these have to be here before the page is laid. A subset is
 *  asked for by a letter of its own, and a font's box is read from the one that has the space. */
const written = (list, areas) => {
  const pages = (areas || []).map((a) => a && a.question && a.question.page).filter(Boolean); if (!pages.length || !document.fonts) return [];
  const ids = new Set(pages.flatMap((p) => [...(p.words || []).flatMap((b) => b.parts.map((x) => x.f)), p.cells && p.cells.f]));
  return (list || []).filter((f) => !f.url && f.family && (f.def || ids.has(f.id))).map((f) => document.fonts.load(`${f.weight || 400} 20px "${f.family}"`, 'ا A').catch(() => []));
};
export const loadFonts = (list, areas) => Promise.race([Promise.all([...(list || []).map(one), ...written(list, areas)]), new Promise((ok) => setTimeout(ok, 6000))]);
