// agent-notify: the class of an assistant's note, and the one digest it waits for (Safwat 26 Dec — «يبعثوا لي تنبيهات وأنا
// أوافق عليها … اللي بيبعث لي مرة في اليوم طلب على حاجة كلها على بعض في ما عدا اللي يبقى أول بأول ومتابع معايا أول بأول»).
// Pure: no database, no network, no clock of its own — the tick reads the rows and hands them here, the tests hand their own.
//
//   levelOf(note, live) → { level: 'hot' | 'digest' | 'fyi', why, downgraded? }
//     The rubric decides, never the model: a note is hot only for the five things that cannot wait for tomorrow, and a model
//     may LOWER a note (hot → digest) with its reason, never raise one. An idea below its limit is not a note at all (fyi).
//   showAtOf(level, nowIso) → the moment the bell may show it: now for hot, HELD for a digest note (the digest releases it).
//   digestBody(notes, proposals, o) → the one digest's text: «محتاج موافقتك (N)» and what is only for information; '' = no digest.
//   DIGEST_MAX / HELD / HOT_RUBRIC are exported so the page and the tests read the same numbers.

export const HELD = '9999-01-01T00:00:00Z';
export const DIGEST_MAX = 7;
export const LEVELS = Object.freeze(['hot', 'digest', 'fyi']);

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const yes = (v) => v === true || v === 'true' || v === 1 || v === '1';
const line = (v, n) => String(v ?? '').replace(/[<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);

/** The five that do not wait — each a fact about the live thing, never a feeling about it. */
export const HOT_RUBRIC = Object.freeze([
  ['page_down', (L) => L.status !== undefined && L.status !== null && (num(L.status) === 0 || num(L.status) >= 400)],
  ['index_broken', (L) => yes(L.published) && (yes(L.noindex) || yes(L.canonical_off)) && num(L.orders) > 0],
  ['money_wrong', (L) => yes(L.over_stop) && num(L.orders) === 0],
  ['security', (L) => yes(L.security)],
  ['approval_dying', (L) => num(L.expires_in_hours) > 0 && num(L.expires_in_hours) <= 6],
]);

/** Which of the five holds ('' = none). A throw inside a check reads as "does not hold" — a broken input is not an emergency. */
export function hotReason(note, live) {
  const L = live && typeof live === 'object' ? live : {};
  for (const [why, holds] of HOT_RUBRIC) { try { if (holds(L)) return why; } catch (_e) { /* not this one */ } }
  return '';
}

const RANK = Object.freeze({ fyi: 0, digest: 1, hot: 2 });

/** The level a note takes. `note.level` is the proposer's wish: it may lower the rubric's answer, never raise it. */
export function levelOf(note, live) {
  const n = note && typeof note === 'object' ? note : {};
  const why = hotReason(n, live);
  const base = why ? 'hot' : (n.kind === 'idea' ? 'fyi' : 'digest');
  const asked = LEVELS.includes(n.level) ? n.level : '';
  if (!asked) return { level: base, why };
  if (RANK[asked] < RANK[base]) return { level: asked, why, downgraded: true };
  return { level: base, why };
}

/** When the bell may show it: a hot note now, a digest note at the next digest (HELD until the digest releases it), an fyi note
 *  never as a row of its own — the assistant's page holds it. */
export const showAtOf = (level, nowIso) => (level === 'hot' ? String(nowIso || '') : HELD);

/** The digest's own line for one item: what the assistant wants, and the change in one line. */
export const digestLine = (x) => {
  const it = x && typeof x === 'object' ? x : {};
  const who = line(it.agentName || it.agent || '', 40); const what = line(it.title || '', 80);
  const how = line(it.change || it.impact || it.why || '', 80);
  return (who ? who + ': ' : '') + what + (how ? ' — ' + how : '');
};

/** The one digest's body. Nothing that needs him and nothing for information = '' (and then no digest row is written at all). */
export function digestBody(notes, proposals, o = {}) {
  const max = Number.isInteger(o.max) && o.max > 0 ? o.max : DIGEST_MAX;
  const P = (Array.isArray(proposals) ? proposals : []).filter((p) => p && p.status === 'pending');
  const N = (Array.isArray(notes) ? notes : []).filter((n) => n && (n.level === undefined || n.level === 'digest'));
  if (!P.length && !N.length) return '';
  const out = [];
  if (P.length) {
    out.push('محتاج موافقتك (' + P.length + ')');
    P.slice(0, max).forEach((p, i) => out.push((i + 1) + '. ' + digestLine(p)));
    if (P.length > max) out.push('و' + (P.length - max) + ' كمان في «محتاج موافقتك»');
  }
  if (N.length) {
    out.push((P.length ? 'وللعلم (' + N.length + ')' : 'للعلم (' + N.length + ')'));
    N.slice(0, max).forEach((n) => out.push('· ' + digestLine(n)));
    if (N.length > max) out.push('و' + (N.length - max) + ' كمان عند المساعدين');
  }
  return out.join('\n').slice(0, 4000);
}

/** The digest's title — one per day, per member, so the bell keeps one row and not a pile. */
export const digestTitle = (n, day) => 'تجميعة ' + (String(day || '').slice(0, 10) === '' ? 'النهارده' : 'النهارده') + ' — ' + (Number(n) || 0) + ' محتاجين موافقتك';
