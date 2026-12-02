// ai-changes — what changed in the assistants' own setup since the engine last looked (Safwat 1 Dec: «كل تنبيهات التحديث تبقى عند المدير
// العام يعني تيجي من خلاله» — docs/superpowers/plans/2026-12-02-ai-alerts.md). Pure: notify reads the assistants (ai_agents), the written
// rules and skills (ai_agent_kb) and the «ai» settings row (each assistant's rules that run by themselves, its brain, its sources and
// its chats' retention); this module keeps a small snapshot of them — names and short hashes, never a rule's or an instruction's text —
// and says what differs from the last one: a rule / a skill / an assistant added, edited or deleted. Each difference is a note of
// «المدير العام» (kind «update», ref «upd:<rule|skill|agent>:<add|delete|edit>:…»), and the rules «الذكاء الاصطناعي › تحديث» read them
// (notify/rules.ts). The first look keeps the snapshot and says nothing. Everything here is read by the engine with the service key
// from tables only the admin's own functions write — never from the activity log (a member writes there).
// Safwat 2 Dec (his second drawing — 2026-12-02-ai-alerts-2.md): the page's posts too (mkt_posts — written by the publisher, the stats
// sync and the members' own RPCs): a post published, edited or deleted is the general manager's note «upd:post:<publish|edit|delete>:…».
// A post is kept as its name, kind, platform, status and a hash of what a member sees of it — never its caption.
import { rulesOf, sentence } from './agent-rules.js';

export const SNAP_KEY = 'ai_snapshot';
export const SNAP_V = 1;
export const MANAGER = 'manager';
export const GROUP_MAX = 5; // more changes of one kind in a look than this = one note that counts them

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const arr = (v) => (Array.isArray(v) ? v : []);
// cyrb53 — a 53-bit hash of a string (a change of the text changes it; nothing reads the text back from it)
export function hash(str) {
  let h1 = 0xdeadbeef; let h2 = 0x41c6ce57; const s = String(str == null ? '' : str);
  for (let i = 0; i < s.length; i++) { const ch = s.charCodeAt(i); h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}
const stable = (v) => (Array.isArray(v) ? '[' + v.map(stable).join(',') + ']' : isObj(v) ? '{' + Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + stable(v[k])).join(',') + '}' : JSON.stringify(v === undefined ? null : v));
const clip = (s, n) => String(s == null ? '' : s).replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, n);

// an assistant's own fields (ai_agents) and its keys in the «ai» settings row — the word each is called on the screen
export const AGENT_FIELDS = [['name', 'الاسم'], ['icon', 'الأيقونة'], ['perm', 'الصفحة اللي بتفتحه'], ['sees', 'البيانات اللي بيقراها'], ['role', 'الفريق'], ['about', 'النبذة'], ['intro', 'رسالة التعريف'],
  ['instructions', 'التعليمات'], ['suggestions', 'الاقتراحات'], ['access', 'صلاحية الطلبات الذكية']];
export const SET_FIELDS = { brain: 'المخ الخارجي', sources: 'المصادر', keep: 'مدة تخزين المحادثات' };
const KB_KINDS = [['rules', 'rule'], ['skills', 'skill']];
// a post's state words (mkt_posts.status) and what a member edits on it (the stats are not an edit)
export const POST_LIVE = 'اتنشر'; export const POST_GONE = 'اتحذف';
export const POST_FIELDS = ['name', 'caption', 'tags', 'images', 'kind', 'platform', 'day', 'time'];
export const POST_LINK = 'marketing-publog';

/** The snapshot of now. src = { agents: ai_agents rows, kb: ai_agent_kb rows, ai: the «ai» settings row's data, single: a seller without
 *  makers, posts: mkt_posts rows of the recent weeks (null = not read — the posts are left out), now: the look's time (ISO) };
 *  null when the assistants or the rules could not be read (nothing is compared then — a table not read is not «deleted»). */
export function snapshotOf(src) {
  if (!src || !Array.isArray(src.agents) || !src.agents.length || !Array.isArray(src.kb)) return null;
  const ai = isObj(src.ai) ? src.ai : {}; const set = isObj(ai.agents) ? ai.agents : {};
  const agents = {}; const auto = {};
  for (const a of src.agents) {
    const id = String(a.id || ''); if (!id) continue;
    const f = {}; for (const [k] of AGENT_FIELDS) f[k] = hash(stable(k === 'sees' ? arr(a.sees).map(String).sort() : a[k] == null ? null : a[k]));
    const own = isObj(set[id]) ? set[id] : {}; const o = {};
    for (const k of Object.keys(own)) if (k !== 'rules') o[k] = hash(stable(own[k]));
    agents[id] = { n: clip(a.name, 60), x: a.archived_at ? 1 : 0, f, o };
    if (!a.archived_at) {
      const r = rulesOf(ai, a, { single: !!src.single }); const rules = {};
      for (const x of r.rules) rules[x.id] = { h: hash(stable([x.metric, x.op, x.value, x.kind])), on: x.on === false ? 0 : 1, t: clip(sentence(x, false), 110) };
      auto[id] = { own: r.own ? 1 : 0, rules };
    }
  }
  const kb = { rules: {}, skills: {} };
  for (const [kind] of KB_KINDS) {
    const seen = new Map();
    for (const k of src.kb.filter((x) => x && x.kind === kind)) {
      const base = k.def_key ? 'k:' + String(k.def_key) : 't:' + clip(k.title, 80); const n = (seen.get(base) || 0) + 1; seen.set(base, n);
      kb[kind][n > 1 ? base + '#' + n : base] = { t: clip(k.title, 80), s: clip(k.section, 60), a: arr(k.agents).map(String).sort(), h: hash(stable([k.section, k.title, k.body, arr(k.agents).map(String).sort()])) };
    }
  }
  const snap = { v: SNAP_V, m: src.single ? 1 : 0, agents, kb, auto };
  if (Array.isArray(src.posts)) {
    const posts = {};
    for (const x of src.posts) {
      const id = String((x && x.id) || ''); if (!id) continue;
      posts[id] = { n: clip(x.name, 60), k: clip(x.kind, 20), p: clip(x.platform, 20), s: x.deleted_at ? POST_GONE : clip(x.status, 20), o: x.src === 'platform' ? 1 : 0,
        pa: x.published_at ? String(x.published_at) : null, h: hash(stable(POST_FIELDS.map((k) => (x[k] === undefined ? null : x[k])))) };
    }
    snap.posts = posts; snap.t = src.now ? String(src.now) : null;
  }
  return snap;
}
// a post's words in a note: «بوست «اسم القطعة»» on its platform — the piece's name (never the caption), else its kind
const postName = (x) => (x.n ? (x.k || 'بوست') + ' «' + x.n + '»' : (x.k || 'بوست')) + (x.p ? ' على ' + x.p : '');
const postFrom = (x) => (x.o ? ' — من المنصة مباشرة' : '');

const nameOf = (snap, id) => (snap && snap.agents && snap.agents[id] ? snap.agents[id].n : '') || id;
const forWho = (snap, ids) => (ids && ids.length ? (ids.length === 1 ? 'للمساعد: ' : 'للمساعدين: ') + ids.map((id) => nameOf(snap, id)).join('، ') : 'لكل المساعدين');

/** What differs between two snapshots → [{ what: 'rule' | 'skill' | 'agent' | 'post', op: 'add' | 'delete' | 'edit' | 'publish', key, title,
 *  body, link? }].
 *  Nothing when either is missing or of another version (the first look, a new shape). */
export function diff(prev, cur) {
  if (!prev || !cur || prev.v !== SNAP_V || cur.v !== SNAP_V) return [];
  const out = []; const push = (what, op, key, title, body, link) => out.push({ what, op, key: String(key), title: clip(title, 118), body: clip(body, 600), ...(link ? { link } : {}) });
  // ---- the assistants
  const pa = isObj(prev.agents) ? prev.agents : {}; const ca = isObj(cur.agents) ? cur.agents : {};
  for (const id of Object.keys(ca)) {
    const c = ca[id]; const p = pa[id];
    if (!p) { if (!c.x) push('agent', 'add', id, 'مساعد جديد: ' + c.n, 'اتضاف مساعد جديد «' + c.n + '» في «الذكاء الاصطناعي».'); continue; }
    if (!p.x && c.x) { push('agent', 'delete', id, 'مساعد اتأرشف: ' + c.n, 'المساعد «' + c.n + '» اتأرشف — محادثاته فضلت عند أصحابها مقفولة.'); continue; }
    if (p.x && !c.x) { push('agent', 'add', id, 'مساعد رجع من الأرشيف: ' + c.n, 'المساعد «' + c.n + '» رجع من الأرشيف وبقى شغّال تاني.'); continue; }
    if (c.x) continue; // an archived one: nothing to tell
    const ch = AGENT_FIELDS.filter(([k]) => (p.f || {})[k] !== (c.f || {})[k]).map(([, w]) => w);
    const keys = new Set(Object.keys(p.o || {}).concat(Object.keys(c.o || {})));
    for (const k of keys) if ((p.o || {})[k] !== (c.o || {})[k]) ch.push(SET_FIELDS[k] || 'إعداداته');
    const what = [...new Set(ch)];
    if (what.length) push('agent', 'edit', id, 'مساعد اتعدّل: ' + c.n, 'اللي اتغيّر في «' + c.n + '»: ' + what.join(' · ') + '.');
  }
  for (const id of Object.keys(pa)) if (!ca[id] && !pa[id].x) push('agent', 'delete', id, 'مساعد اتمسح: ' + pa[id].n, 'المساعد «' + pa[id].n + '» مابقاش موجود.');
  // ---- the written rules and the skills
  for (const [kind, what] of KB_KINDS) {
    const w = what === 'rule' ? 'قاعدة' : 'سكيل'; const pk = (isObj(prev.kb) && isObj(prev.kb[kind])) ? prev.kb[kind] : {}; const ck = (isObj(cur.kb) && isObj(cur.kb[kind])) ? cur.kb[kind] : {};
    for (const k of Object.keys(ck)) {
      const c = ck[k]; const p = pk[k]; const where = (c.s ? 'القسم: ' + c.s + ' · ' : '') + forWho(cur, c.a) + '.';
      if (!p) push(what, 'add', kind + '/' + k, w + (what === 'rule' ? ' جديدة: ' : ' جديد: ') + c.t, (what === 'rule' ? 'اتضافت قاعدة «' : 'اتضاف سكيل «') + c.t + '» — ' + where);
      else if (p.h !== c.h) push(what, 'edit', kind + '/' + k, w + (what === 'rule' ? ' اتعدّلت: ' : ' اتعدّل: ') + c.t, (what === 'rule' ? 'اتعدّلت قاعدة «' : 'اتعدّل سكيل «') + c.t + '» — ' + where);
    }
    for (const k of Object.keys(pk)) if (!ck[k]) push(what, 'delete', kind + '/' + k, w + (what === 'rule' ? ' اتمسحت: ' : ' اتمسح: ') + pk[k].t, (what === 'rule' ? 'اتمسحت قاعدة «' : 'اتمسح سكيل «') + pk[k].t + '»' + (pk[k].s ? ' من قسم «' + pk[k].s + '»' : '') + '.');
  }
  // ---- the rules that run by themselves: an assistant live in both looks, its list the admin's own in one of them at least (a
  // shipped list that changed with the code is no one's edit), the same kind of store in both
  const pr = isObj(prev.auto) ? prev.auto : {}; const cr = isObj(cur.auto) ? cur.auto : {};
  if ((prev.m ? 1 : 0) === (cur.m ? 1 : 0)) for (const id of Object.keys(cr)) {
    const p = pr[id]; const c = cr[id]; if (!p || !(p.own || c.own)) continue;
    const who = 'عند «' + nameOf(cur, id) + '»'; const P = isObj(p.rules) ? p.rules : {}; const R = isObj(c.rules) ? c.rules : {};
    for (const k of Object.keys(R)) {
      const x = R[k]; const y = P[k];
      if (!y) push('rule', 'add', 'auto/' + id + '/' + k, 'قاعدة تلقائية جديدة ' + who + ': ' + x.t, 'اتضافت قاعدة بتشتغل لوحدها ' + who + ': ' + x.t + '.');
      else if (y.h !== x.h) push('rule', 'edit', 'auto/' + id + '/' + k, 'قاعدة تلقائية اتعدّلت ' + who + ': ' + x.t, 'القاعدة كانت «' + y.t + '» وبقت «' + x.t + '».');
      else if (y.on !== x.on) push('rule', 'edit', 'auto/' + id + '/' + k, 'قاعدة تلقائية ' + (x.on ? 'اشتغلت ' : 'اتوقفت ') + who + ': ' + x.t, 'القاعدة «' + x.t + '» ' + (x.on ? 'اشتغلت تاني' : 'اتوقفت') + ' ' + who + '.');
    }
    for (const k of Object.keys(P)) if (!R[k]) push('rule', 'delete', 'auto/' + id + '/' + k, 'قاعدة تلقائية اتمسحت ' + who + ': ' + P[k].t, 'اتمسحت القاعدة «' + P[k].t + '» ' + who + '.');
  }
  // ---- the posts: both looks read them (the first look with posts says nothing). A post that left the window is not «deleted»; a new
  // row counts as published only when it was published after the last look (the platform's own posts come in with their old date)
  if (isObj(prev.posts) && isObj(cur.posts)) {
    const pp = prev.posts; const cp = cur.posts; const since = prev.t ? Date.parse(prev.t) : NaN;
    for (const id of Object.keys(cp)) {
      const c = cp[id]; const p = pp[id]; const live = c.s === POST_LIVE;
      if (!p) { if (live && c.pa && Number.isFinite(since) && Date.parse(c.pa) > since) push('post', 'publish', id, 'اتنشر ' + postName(c), 'اتنشر ' + postName(c) + postFrom(c) + '.', POST_LINK); continue; }
      if (p.s !== POST_LIVE && live) push('post', 'publish', id, 'اتنشر ' + postName(c), 'اتنشر ' + postName(c) + postFrom(c) + '.', POST_LINK);
      else if (p.s !== POST_GONE && c.s === POST_GONE) push('post', 'delete', id, 'اتحذف ' + postName(p), 'اتحذف ' + postName(p) + (p.s === POST_LIVE ? ' من على المنصة' : ' من الجدول') + '.', POST_LINK);
      else if (c.s !== POST_GONE && p.h !== c.h) push('post', 'edit', id, 'اتعدّل ' + postName(c), 'اتعدّل ' + postName(c) + (live ? ' (منشور)' : ' (لسه مااتنشرش)') + postFrom(c) + '.', POST_LINK);
    }
  }
  return out;
}

/** The general manager's notes of a look's changes: one a change, or — more than GROUP_MAX of one kind (a whole list put back) — one
 *  that counts them and names the first. stamp = the look's time (ISO); the ref is the note's own (never written twice). */
export function notesOf(events, stamp) {
  const at = String(stamp || '').replace(/[^0-9]/g, '').slice(0, 14) || '0'; const groups = new Map();
  for (const e of arr(events)) { const k = e.what + ':' + e.op; const l = groups.get(k) || []; l.push(e); groups.set(k, l); }
  const WORD = { rule: ['قاعدة', 'قواعد'], skill: ['سكيل', 'سكيلز'], agent: ['مساعد', 'مساعدين'], post: ['بوست', 'بوستات'] }; const DID = { add: 'اتضافوا', edit: 'اتعدّلوا', delete: 'اتمسحوا', publish: 'اتنشروا' };
  const notes = [];
  for (const [k, l] of groups) {
    const [what, op] = k.split(':'); const head = 'upd:' + what + ':' + op + ':';
    if (l.length <= GROUP_MAX) { for (const e of l) notes.push({ agent: MANAGER, kind: 'update', ref: (head + hash(e.key) + ':' + at).slice(0, 120), link: e.link || null, title: e.title, body: e.body }); continue; }
    const names = l.slice(0, GROUP_MAX).map((e) => e.title.replace(/^[^:]*:\s*/, '')).filter(Boolean);
    notes.push({ agent: MANAGER, kind: 'update', ref: (head + 'many:' + at).slice(0, 120), link: l[0].link || null, title: clip(l.length + ' ' + WORD[what][1] + ' ' + DID[op], 118),
      body: clip(l.length + ' ' + WORD[what][1] + ' ' + DID[op] + ' مرة واحدة — منهم: ' + names.join(' · ') + (l.length > names.length ? ' و' + (l.length - names.length) + ' غيرهم' : '') + '.', 600) });
  }
  return notes;
}
