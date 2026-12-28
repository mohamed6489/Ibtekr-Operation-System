// content-voice: what the assistant writes FROM (Safwat 27 Dec, by voice: «مش من دماغه — من اللي بيشتغل»). Three things are learned
// once and kept: the patterns in the competitors' copy, the pieces of ours that performed and what they did, and the brand's voice
// stated in one line. A new piece is written from those three and says which patterns it drew on.
//
// The rule that keeps it honest: the library keeps SHAPES, not sentences. A competitor's line is never stored and never reproduced —
// what is kept is its move (a question, a number, a promise with a duration), its length band and how often it appeared. That is what
// a writer can use without copying anybody.
//
//   shapeOf(text)              → one pattern: the opening move, the second move, the length band, the call
//   patternsOf(snippets, o)    → the library from a batch: one row per shape, with counts (never the text)
//   winnerOf(post, stats, o)   → whether a piece of ours performed, and by what measure
//   voiceOf(row)               → the brand's voice, in the one line every piece follows
//   briefOf(o)                 → what the writer is handed: the voice, the patterns that fit the goal, our own winners' shapes
//   provenanceOf(piece, brief) → which proven patterns the piece drew on (the approval row's «على أساس إيه»)
export const MOVES = Object.freeze(['question', 'number', 'promise', 'problem', 'proof', 'offer', 'story', 'list']);

const str = (v) => String(v ?? '');
const clean = (v) => str(v).replace(/[<>]/g, ' ').replace(/\s+/g, ' ').trim();
const words = (t) => clean(t).split(' ').filter(Boolean);

/** The pattern inside a line: how it opens, how it moves, how long it is, and whether it asks for something. No sentence kept. */
export function shapeOf(text) {
  const t = clean(text); if (!t) return null;
  const w = words(t); const n = w.length;
  const first = str(w[0]);
  const has = (re) => re.test(t);
  const move = has(/\?|؟/) ? 'question' : has(/[0-9٠-٩]/) && n <= 14 ? 'number' : has(/خلال|في \d|في يوم|في أسبوع|في \d+ يوم/) ? 'promise'
    : has(/مشكلة|بتتعب|صعب|مش عارف|لسه/) ? 'problem' : has(/تجربة|رأي|عملاء|قالوا|بيقولوا/) ? 'proof'
    : has(/خصم|عرض|هدية|مجان|ببلاش/) ? 'offer' : n > 60 ? 'story' : 'list';
  const second = has(/لأن|علشان|بسبب/) ? 'reason' : has(/جرب|اطلب|احجز|كلمنا|اشتري|دوس|شوف/) ? 'call' : has(/(^|\s)و(\s|$)|ثم|بعد كده/) ? 'sequence' : 'plain';
  const band = n <= 8 ? 'xs' : n <= 16 ? 's' : n <= 30 ? 'm' : n <= 60 ? 'l' : 'xl';
  const cta = has(/اطلب|احجز|كلمنا|اشتري|دوس|شوف|اعرف|سجل/) ? 'ask' : 'none';
  return { move: MOVES.includes(move) ? move : 'list', second, band, cta, opens: first.length <= 3 ? 'short' : 'long' };
}
export const keyOf = (p) => (p ? [p.move, p.second, p.band, p.cta].join('|') : '');

/** The library from a batch of lines. One row per shape; the text itself is dropped here and never stored. */
export function patternsOf(snippets, o = {}) {
  const out = new Map();
  for (const s of (snippets || []).slice(0, Number(o.max) || 400)) {
    const p = shapeOf(typeof s === 'string' ? s : s && (s.text || s.body));
    if (!p) continue;
    const k = keyOf(p);
    const row = out.get(k) || { key: k, ...p, count: 0, source: str(o.source) === 'ours' ? 'ours' : 'competitor', first_seen: '', last_seen: '' };
    row.count += 1; out.set(k, row);
  }
  return [...out.values()].sort((a, b) => b.count - a.count);
}

/** A piece of ours performed when it beat the median of its own kind, or converted at all. Nothing else counts as a winner. */
export function winnerOf(post, stats, o = {}) {
  const s = stats || {}; const clicks = Number(s.clicks) || 0; const views = Number(s.impressions) || 0;
  const median = Number(o.median_clicks) || 0; const conv = Number(s.conversions) || 0;
  const ctr = views > 0 ? clicks / views : 0;
  if (conv > 0) return { score: conv, why: 'باعت ' + conv + ' مرة', ctr };
  if (median > 0 && clicks >= median * 1.5) return { score: clicks, why: 'ضغط أكتر من نص المحتوى التاني بـ ' + Math.round((clicks / median - 1) * 100) + '%', ctr };
  if (views >= 200 && ctr >= 0.04) return { score: Math.round(ctr * 1000), why: 'نسبة ضغط ' + Math.round(ctr * 100) + '% من ' + views + ' ظهور', ctr };
  return null;
}

/** The voice, once. A row that is empty is not a voice: the assistant then writes with the brand's own words from the goals row. */
export function voiceOf(row) {
  const r = row && typeof row === 'object' ? row : {};
  const who = clean(r.who); const we = clean(r.we); const never = clean(r.never);
  const line = clean(r.line) || [who && 'بنكلم ' + who, we && 'بنقول ' + we, never && 'وعمرنا ما ' + never].filter(Boolean).join('، ');
  return { who, we, never, line };
}

/** What the writer is handed. It is a brief, not a text: the voice, the shapes that fit, and our own winners' shapes. */
export function briefOf(o = {}) {
  const voice = voiceOf(o.voice);
  const all = o.patterns || [];
  const fit = (o.goal ? all.filter((p) => (o.goal === 'offer' ? p.cta === 'ask' || p.move === 'offer' : true)) : all);
  const use = fit.length ? fit : all; // a goal with no matching shape still gets the proven ones: an empty brief teaches nothing
  const shapes = use.slice(0, Number(o.patterns_max) || 3).map((p) => ({ key: p.key, move: p.move, second: p.second, band: p.band, cta: p.cta, count: p.count, source: p.source }));
  const ours = (o.winners || []).slice(0, Number(o.winners_max) || 2).map((w) => ({ shape: w.shape || '', why: clean(w.why), score: Number(w.score) || 0 }));
  return { voice, keyword: clean(o.keyword), goal: clean(o.goal), shapes, winners: ours };
}

/** Which patterns a piece drew on: the keys the brief offered that the piece actually follows, said in one line for the row. */
export function provenanceOf(piece, brief) {
  const p = shapeOf(piece); if (!p) return { keys: [], line: '' };
  const keys = ((brief && brief.shapes) || []).filter((s) => s.move === p.move && s.band === p.band).map((s) => s.key);
  const ours = keys.filter((k) => ((brief && brief.shapes) || []).some((s) => s.key === k && s.source === 'ours'));
  const line = keys.length
    ? 'على أساس ' + keys.length + ' شكل مجرّب' + (ours.length ? ' (منها ' + ours.length + ' من اللي نجح عندنا)' : ' (من كلام المنافسين)') + ' — والصوت: ' + clean(brief && brief.voice && brief.voice.line)
    : 'على الصوت بس — مفيش شكل مجرّب ينفع للحتة دي';
  return { keys, line };
}
