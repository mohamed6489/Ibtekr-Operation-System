// notif-engine — the pure part of the notifications' new structure (Safwat 24 Nov — docs/superpowers/plans/2026-11-24-notifications.md,
// 0157). notify/rules.ts reads the rules, the entities each rule's element › type › state names now (or since its last run) and the
// alerts it wrote before; this module decides what to write: who receives (the rule's roles — primary or extra — whose members can
// see the element), which alerts are new (a state rule renews its alert per entity on each run; an event / a due date is written once
// per entity), and when an alert leaves the bell («تفاصيل الظهور»: a fixed time from its writing · the entity left the state + its
// hours · read + its hours). Nothing here reads a table or knows a phone number, an address or a message's text beyond its line.
import './notif-catalog.js';
import { reportText } from './report-text.js';

// deno-lint-ignore no-explicit-any
const C = /** @type {any} */ (globalThis).IBNotifCatalog;
export const catalogue = C;
const H = 3600_000;
const RANK = { N: 0, P: 1, F: 2 };

// a member's permission: the admin F; the member's own setting first; else the best of the primary role (at the member's level —
// 0096) and the extra roles (their «employee» set — 0081)
export function permOf(member, roles, key) {
  if (!key) return 'F';
  if (!member) return 'N';
  if (member.role_id === 'admin') return 'F';
  const own = member.custom_perms && typeof member.custom_perms === 'object' ? member.custom_perms[key] : null;
  if (own === 'F' || own === 'P' || own === 'N') return own;
  const byId = new Map((roles || []).map((r) => [r.id, r]));
  const setOf = (role, level) => {
    if (!role) return null;
    const lv = level && level !== 'employee' && role.level_perms && typeof role.level_perms[level] === 'object' ? role.level_perms[level] : null;
    return lv || (role.permissions && typeof role.permissions === 'object' ? role.permissions : null);
  };
  let best = 'N';
  const take = (set) => { const v = set ? set[key] : null; if ((v === 'F' || v === 'P') && RANK[v] > RANK[best]) best = v; };
  take(setOf(byId.get(member.role_id), member.level));
  for (const r of Array.isArray(member.extra_roles) ? member.extra_roles : []) take(setOf(byId.get(r), 'employee'));
  return best;
}
export const rolesOf = (member) => [member.role_id].concat(Array.isArray(member.extra_roles) ? member.extra_roles : []).filter(Boolean);

// the members a rule writes to: active, in one of its roles at the level it asks for (Safwat 3 Dec — «مدير او موظف او الكل»:
// IBNotifCatalog.reaches, «الإدارة» always), and the element's page not closed to them.
// «لكل عضو» (27 Dec 2026 — package report-01): a rule that names members in `users` writes to exactly those (and «الإدارة»),
// whatever their roles and whatever level the rule asks for — naming a person is the choice, and the page's permission still
// decides whether the element reaches him at all.
export function recipients(rule, members, roles) {
  const el = C.el(rule.element); const perm = el ? el.perm : null;
  const named = Array.isArray(rule && rule.users) ? rule.users.map((x) => String(x || '')).filter(Boolean) : [];
  return (members || []).filter((m) => m && m.status === 'active'
    && (named.length ? named.includes(String(m.id)) || m.role_id === 'admin' : C.reaches(rule, m))
    && permOf(m, roles, perm) !== 'N');
}

// the rows to write for a rule that runs now. ents: [{ id, name, ref, state, line, entity, users?, perm? }] — `users` narrows the
// receivers to those ids (a request's team, a conversation's assignee …), `perm` [key, 'F'|'P'] asks one more permission of them.
// existing: the rule's alerts [{ id, entity_id, user_id, hide_at }]. A «state» rule renews its alert per (entity, member) — the old
// one leaves the bell (`retire` — hidden now, never deleted) and a new one comes with the green dot: the renewal is the repeat; an
// «event» / a «due» one never writes the same (entity, member) twice. The admin sees every entity of his rules (`users` narrows the rest).
// «لحظي» (Safwat 1 Dec [#13] — `rule.instant`, the rule then runs every tick): a «state» rule writes a thing's alert the tick it enters
// the state and renews it only when the repeat's gap has passed since that thing's last alert (`existing` rows carry `at`; `clock` =
// the tick's Cairo { day, min, ms }) — a thing that left the state and is back (its alert hidden by «حتى تغيير الوضع») is told at once.
export function writePlan({ rule, ents, existing, members, roles, now, lineFor, clock, whole: forceWhole = false }) {
  const kind = C.kindOf(rule); const to = recipients(rule, members, roles); const elPerm = (C.el(rule.element) || {}).perm || null;
  const inst = kind === 'state' && C.isInstant(rule); const nowMs = Date.parse(now);
  const tick = clock && clock.ms != null ? clock : { day: String(now).slice(0, 10), min: 0, ms: nowMs };
  const had = new Map(); for (const a of existing || []) { const k = a.entity_id + '|' + a.user_id; const l = had.get(k) || []; l.push(a); had.set(k, l); }
  const inserts = []; const retire = [];
  const hide = rule.show === 'fixed' ? new Date(Date.parse(now) + Number(rule.hours) * H).toISOString() : null;
  for (const e of ents || []) {
    for (const m of to) {
      // a member with the element's page partly (P — his own / his team's only) gets an entity only when it names him (`users`:
      // the member it concerns and his manager, the request's team, the conversation's assignee …); the page whole (F) gets all
      // an element with no page of its own (the daily report, the assistants) is «whole» for the admin only — its entities name their
      // members (`users`), or say nothing of anyone's records (the daily report's line is per member)
      // `forceWhole` (a «تقرير» rule with scope 'role' — package report-01): the role's whole scope for every one of its members,
      // the same items for all of them — «الفريق كله يشوف نفس الصورة»
      // Safwat 27 Dec (his voice — «خلاص خليه ياخد اللي يخصه بس»): a «تقرير دور» (scope 'role') gives the whole role's scope to the
      // members who see that page in full (F) only; a member whose permission is partial (P) still gets what names him, never the role's all
      // security review 27 Dec: a role scope never widens an item that names its own people (`e.users`) — only the admin, or a
      // page permission F on the element, reads past that list; `forceWhole` (kept in the signature) widens nothing by itself
      const whole = elPerm ? permOf(m, roles, elPerm) === 'F' : (m.role_id === 'admin' || !Array.isArray(e.users));
      // `only`: the named members (and the admin) and no one else — a request reaches the team it is for and its opener, not every
      // member who may read all the requests
      if (e.only ? !(m.role_id === 'admin' || (e.users || []).includes(m.id)) : Array.isArray(e.users) ? !(whole || e.users.includes(m.id)) : !whole) continue;
      if (e.perm && RANK[permOf(m, roles, e.perm[0])] < RANK[e.perm[1] || 'P']) continue;
      const k = e.id + '|' + m.id; const prev = had.get(k);
      if (prev && kind !== 'state') continue;
      if (prev && inst) {
        const last = prev.reduce((a, b) => (String(a.at || '') >= String(b.at || '') ? a : b));
        const gone = !!last.hide_at && Date.parse(last.hide_at) <= nowMs; // its alert left the bell
        const back = gone && rule.show === 'until_state' && C.levelOf(rule) !== 'info'; // hidden because the thing left the state — it is back
        if (!back && !C.gapPassed(rule, last.at, tick)) continue;
      }
      if (prev) retire.push(...prev.filter((a) => !a.hide_at).map((a) => a.id));
      const line = typeof lineFor === 'function' ? lineFor(e, m) : e.line;
      if (line === null) continue; // nothing for this member (a daily summary with nothing he can see)
      // the system's variables (2026-12-05-alert-vars.md): the day's, and an order's when the entity is one (custOf — e.o.x)
      const x = Object.assign(dayExtras(clock && clock.day ? clock.day : dayOf(now)), e.o && e.o.x && typeof e.o.x === 'object' ? e.o.x : null, e.x && typeof e.x === 'object' ? e.x : null);
      // a variable with its own permission (the maker's balance and withdrawal — money) leaves the member who lacks it (phase 6)
      for (const v of C.EXTRA_VARS) if (v.perm && x[v.key] != null && RANK[permOf(m, roles, v.perm[0])] < RANK[v.perm[1] || 'P']) delete x[v.key];
      const msg = C.render(rule, { ...e, line, x });
      inserts.push({ at: now, kind: 'rule:' + rule.element + '.' + rule.type, title: msg.title, body: msg.body || null, user_id: m.id,
        entity: e.entity || null, entity_id: e.id, rule_id: rule.id, section_id: rule.section_id, hide_at: hide, meta: metaOf(rule, { ...e, x }) });
    }
  }
  return { inserts, retire };
}

// «تقرير» (Safwat 24 Nov — the bell's redesign decision 8, 0162): a rule with several elements in report mode writes one alert per member
// and run, holding everything each of its parts would have written to him (the same receivers and permissions as «فردي» — writePlan
// per part with nothing «existing»), as `meta.items` [{ p: the part's «العنصر › الوضع», t: the line's title, b: its body, e: its page
// link, g: its owner's name }] (REPORT_MAX at most — `n` counts them all). parts: [{ rule: the part (partsOf), ents, lineFor }].
export const REPORT_MAX = 300;
// the role a report is for, by its name (a «لكل دور» report's title) — the rule's roles are ids, the rows carry the names
const roleWord = (rule, roles) => (Array.isArray(rule.roles) ? rule.roles : []).map((id) => { const r = (roles || []).find((x) => String(x.id) === String(id)); return r ? String(r.name || r.id) : String(id); }).filter(Boolean).join('، ').slice(0, 60);
/**
 * A «تقرير» rule's rows. `scope` (0320 — package report-01): 'own' = each recipient his own things (the default, unchanged);
 * 'role' = the role's whole scope for every member of it, the same items under the title «تقرير دور ‹اسم الدور›».
 * `from`/`to` are the window's days (the run's `since` and Cairo's day) — the message's header, and the bell's own line.
 * `previous` = Map<user_id, { last: Set<entity id>, older: Set<entity id> }> (the last two reports) — the message marks what
 * was here last week and what came back; nothing is stored for it beyond the ids in `meta`.
 * A week with nothing (`empty = 'line'`): one row per recipient, written hidden (`hide_at = now`) so the bell stays clean —
 * the message says «مفيش جديد», and the row is what carries it out.
 */
export function reportPlan({ rule, parts, members, roles, now, lists, scope, from, to, previous }) {
  const by = new Map(); const per = new Map();
  const whole = scope === 'role';
  for (const x of parts || []) {
    const label = C.partLabel(x.rule, lists || {});
    const plan = writePlan({ rule: x.rule, ents: x.ents, existing: [], members, roles, now, lineFor: x.lineFor, whole });
    for (const a of plan.inserts) {
      const l = by.get(a.user_id) || []; l.push({ p: label, t: a.title, b: a.body || '', e: a.entity || null, id: a.entity_id || null, g: a.meta && a.meta.gname ? a.meta.gname : null }); by.set(a.user_id, l); // `id`: the entity itself (the week-over-week marks compare it, not the page link)
      const c = per.get(a.user_id) || new Map(); c.set(label, (c.get(label) || 0) + 1); per.set(a.user_id, c);
    }
  }
  const hide = rule.show === 'fixed' ? new Date(Date.parse(now) + Number(rule.hours) * H).toISOString() : null;
  const name = String(rule.name || '').slice(0, 100);
  const rw = whole ? roleWord(rule, roles) : '';
  const head = (rw ? 'تقرير دور ' + rw : name) + ' — ';
  const win = Object.assign({}, from ? { from: String(from).slice(0, 10) } : {}, to ? { to: String(to).slice(0, 10) } : {});
  if (!by.size) {
    if (rule.empty !== 'line') return [];
    return recipients(rule, members, roles).map((m) => ({ at: now, kind: 'rule:report', title: head + '0', user_id: String(m.id), body: '',
      entity: null, entity_id: 'report', rule_id: rule.id, section_id: rule.section_id, hide_at: now,
      meta: Object.assign({ lv: C.levelOfAll(rule), report: true, n: 0, items: [], empty: true }, win) }));
  }
  return [...by.entries()].map(([uid, items]) => {
    const pv = previous && previous.get(String(uid)) || null;
    return { at: now, kind: 'rule:report', title: head + items.length, user_id: uid,
      body: [...per.get(uid).entries()].map(([k, n]) => n + ' ' + k).join(' · ').slice(0, 300), entity: null, entity_id: 'report',
      rule_id: rule.id, section_id: rule.section_id, hide_at: hide,
      meta: Object.assign({ lv: C.levelOfAll(rule), report: true, n: items.length, items: items.slice(0, REPORT_MAX) }, win,
        pv && pv.last && pv.last.size ? { prev_last: [...pv.last].slice(0, REPORT_MAX) } : {},
        pv && pv.older && pv.older.size ? { prev_older: [...pv.older].slice(0, REPORT_MAX) } : {}) };
  });
}

/**
 * A rule's window: from its last run to now — and, for a «تقرير» rule that has not run yet, the repeat's own length (a weekly
 * report's first week is a week, not the engine's twenty minutes). A rule saved a moment ago reports from its save, never a week
 * it did not exist for. (The old `last_run ?? max(updated_at, now − 20 min)` stays for every alert.)
 */
export function windowSince(rule, nowMs, updatedAt) {
  const span = C.repeatMinutes(rule && rule.repeat);
  const back = rule && rule.mode === 'report' && Number.isFinite(span) && span > 0 ? span : 20;
  const floor = Date.parse(String(updatedAt == null ? '' : updatedAt));
  return new Date(Math.max(Number.isFinite(floor) ? floor : nowMs, nowMs - back * 60_000)).toISOString();
}
// a «فردي» rule's extra part keeps its alerts apart from the rule's own: its entity ids carry «x<part>|» (part 0 — the rule's own
// element — as before)
export const partKey = (part, id) => (part ? 'x' + part + '|' + id : String(id));
export const partOfKey = (id) => { const m = /^x(\d)\|/.exec(String(id)); return m ? Number(m[1]) : 0; };

// ---------------------------------------------------------------- the system's variables (Safwat 3 Dec — 2026-12-05-alert-vars.md)
// the catalogue's EXTRA_VARS the engine fills: the day's for every alert, an order's for an order's alert (custOf). Never a phone, an
// address or a payment's details — the governorate by its name, the payment by its kind's word
const CAIRO_DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' });
const dmy = (day) => (/^\d{4}-\d{2}-\d{2}$/.test(String(day || '')) ? String(day).slice(8, 10) + '/' + String(day).slice(5, 7) + '/' + String(day).slice(0, 4) : '');
const dayOf = (ts) => { const t = Date.parse(String(ts || '')); return Number.isFinite(t) ? CAIRO_DAY.format(new Date(t)) : ''; };
/** «1,250 ج.م» — a sum in pounds (its piasters when it has them). */
export const money = (n) => { const v = Number(n); if (!Number.isFinite(v)) return '';
  const s = Number.isInteger(v) ? String(v) : v.toFixed(2); const [a, b] = s.split('.'); return a.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (b ? '.' + b : '') + ' ج.م'; };
// the payment method's kind = order_pay_kind (0199), the source's = order_source_kind (0199) — their words are the customers' element's own
export const payKind = (m) => { const x = String(m || '').toLowerCase().trim(); if (!x) return null; if (x === 'cod') return 'cod'; if (x.includes('souhoola')) return 'souhoola';
  if (x.includes('installment')) return 'installments'; if (x.includes('-uig-') || x.includes('wallet')) return 'wallet'; if (x.startsWith('paymob') || x.includes('card') || x.includes('migs')) return 'card'; return 'other'; };
export function sourceKind(type, source, platform) {
  const s = String(source || '').replace(/\+/g, ' ').toLowerCase(); const t = String(type || '').toLowerCase(); const pf = String(platform || '').toLowerCase();
  if (t === 'organic') return 'organic'; if (s.includes('tiktok') || pf === 'tiktok') return 'tiktok'; if (s.includes('snap')) return 'snapchat';
  if (['x', 'twitter', 't.co', 'x.com'].includes(s) || s.includes('twitter')) return 'x'; if (s.includes('whatsapp') || s.startsWith('wa.me')) return 'whatsapp';
  if ((s === 'ig' || s.includes('instagram')) && !s.includes('facebook')) return 'instagram';
  if (s.includes('facebook') || /^(fb|meta)([^a-z]|$)/.test(s) || pf === 'meta') return 'facebook'; if (s.includes('google') || pf === 'google') return 'google'; return 'site';
}
const wordOf = (type, id) => { const t = C.typeOf('customers', type); const s = t && id ? t.states.find((x) => x.id === id) : null; return s ? s.label : ''; };
/** The day's variables: { التاريخ } — the alert's day (Cairo, DD/MM/YYYY). */
export const dayExtras = (day) => { const d = dmy(day); return d ? { 'التاريخ': d } : {}; };
/**
 * An order's variables. o = its row (total · deposit · payment_method · payment_title · placed_at · confirm_at · bosta_tracking ·
 * attr_type · utm_source · ad_platform · customer_state), lines = its live lines ({ name, qty }), states = the governorates' names by code,
 * eta = «وقت التوصيل المتوقع» ready (C.etaOf — Safwat 21 Dec; left out when the caller has no making days to count on).
 */
// a run of digits like a phone never passes («ومفيش تليفون» — Latin or Arabic-Indic digits, spaces or dashes between): a product's name
// or a gateway's title on the site («فودافون كاش 010…»); a size like «40×180» stays
const noPhone = (s) => String(s).replace(/\+?[\d\u0660-\u0669\u06F0-\u06F9][\d\u0660-\u0669\u06F0-\u06F9\s-]{7,}[\d\u0660-\u0669\u06F0-\u06F9]/g, '');
export function orderExtras(o, lines, states, eta) {
  if (!o || typeof o !== 'object') return {};
  const x = {}; const put = (k, v) => { const s = String(v == null ? '' : v).trim(); if (s) x[k] = s; };
  const total = Number(o.total); const dep = Number(o.deposit);
  if (Number.isFinite(total) && total > 0) { put('إجمالي_الأوردر', money(total)); put('المتبقي', money(Math.max(0, total - (Number.isFinite(dep) && dep > 0 ? dep : 0)))); }
  if (Number.isFinite(dep) && dep > 0) put('العربون', money(dep));
  const pk = payKind(o.payment_method);
  put('طريقة_الدفع', pk && pk !== 'other' ? wordOf('pay', pk) : noPhone(String(o.payment_title || '').replace(/[<>]/g, '')).replace(/\s+/g, ' ').trim().slice(0, 40));
  put('تاريخ_الأوردر', dmy(dayOf(o.placed_at))); put('تاريخ_التأكيد', dmy(dayOf(o.confirm_at)));
  const L = (Array.isArray(lines) ? lines : []).filter((it) => it && it.name);
  const qtyOf = (it) => (Number(it.qty) > 0 ? Math.round(Number(it.qty)) : 1);
  if (L.length) {
    put('عدد_القطع', C.pcsWord(L.reduce((s, it) => s + qtyOf(it), 0)));
    // a product's name as the site has it — without a phone (`noPhone`)
    const names = L.slice(0, 6).map((it) => {
      const n = noPhone(String(it.name).replace(/[<>]/g, '')).replace(/\s+/g, ' ').trim().slice(0, 40);
      return n ? n + (qtyOf(it) > 1 ? ' × ' + qtyOf(it) : '') : '';
    }).filter(Boolean);
    put('المنتجات', (names.join('، ') + (L.length > 6 ? ' و' + (L.length - 6) + ' تانيين' : '')).slice(0, 160));
  }
  put('رقم_التتبع', String(o.bosta_tracking || '').replace(/[^\w-]/g, '').slice(0, 30));
  put('وقت_التوصيل_المتوقع', String(eta == null ? '' : eta).replace(/[<>]/g, '').slice(0, 120));
  put('مصدر_الأوردر', wordOf('chans', sourceKind(o.attr_type, o.utm_source, o.ad_platform)));
  const st = String(o.customer_state || '').trim(); if (st && states && typeof states.get === 'function') put('المحافظة', states.get(st) || '');
  return x;
}

// the bell's redesign (Safwat 24 Nov — docs/superpowers/plans/2026-11-24-bell-redesign.md decisions 1–3): what the bell needs to draw
// and group an alert — its level, who it is about (`group`: { g: vendor | member | agent | customer, id, name }) and the counts the
// entity carries (orders `n`, pieces `pcs`, the delay `st`). Names and numbers only — never a phone or a message's text.
const G_KINDS = ['vendor', 'member', 'agent', 'customer'];
export function metaOf(rule, e) {
  const m = { lv: C.levelOf(rule) };
  // the template's own variables (Safwat 25 Nov — the card in the bell is drawn from the rule's template): the entity's name · ref ·
  // state · line — the texts the engine already writes in the title and the body, never a phone
  if (e && (e.name || e.ref || e.state || e.line)) m.v = { n: String(e.name || '').slice(0, 80), r: String(e.ref || '').slice(0, 40), s: String(e.state || '').slice(0, 60), d: String(e.line || '').slice(0, 300) };
  const g = e && e.group;
  if (g && G_KINDS.includes(g.g) && g.id != null) { m.g = g.g; m.gid = String(g.id).slice(0, 64); m.gname = String(g.name || '').slice(0, 80); }
  if (e && Number.isFinite(Number(e.n)) && e.n != null) m.n = Number(e.n);
  if (e && Number.isFinite(Number(e.pcs)) && e.pcs != null) m.pcs = Number(e.pcs);
  if (e && (e.st === 'late' || e.st === 'risk')) m.st = e.st;
  // a maker's card (Safwat 25 Nov — «الكارت ثابت و الحالات بس اللي تتغير»): the rule's state (its tone on the card), his sub-orders'
  // numbers (digits only — to copy) and a short line of the state (an amount, a wait, who changed what) — never a phone
  if (rule && rule.element === 'makers' && typeof rule.state === 'string' && rule.state) m.sk = rule.state.slice(0, 40);
  if (e && Array.isArray(e.nums)) { const L = C.numsOf ? C.numsOf(e.nums) : []; if (L.length) m.nums = L; }
  if (e && typeof e.sm === 'string' && e.sm.trim()) m.sm = e.sm.replace(/[<>]/g, '').replace(/\+?\d[\d\s-]{7,}\d/g, '').trim().slice(0, 80);
  // an order's facts (customer service — Safwat 25 Nov): its status, delay, sub-orders and late makers' names — never a phone
  const o = e && e.o;
  if (o && typeof o === 'object') {
    const nm = (L) => (Array.isArray(L) ? L.slice(0, 5).map((x) => String(x || '').slice(0, 40)).filter(Boolean) : []);
    m.ost = String(o.status || '').slice(0, 40); m.dl = o.dl === 'late' || o.dl === 'risk' ? o.dl : 'ok';
    if (Number.isFinite(Number(o.subs))) m.subs = Number(o.subs);
    m.lm = nm(o.late); m.rm = nm(o.risk);
    // a row per maker in the order (Safwat 25 Nov): his name, pieces, his products' status and delay — names and counts only
    const mk = C.makersOf ? C.makersOf(o.mk) : []; if (mk.length) m.mk = mk;
  }
  // the system's variables the rule's template names (2026-12-05-alert-vars.md) — only those, so an alert carries no more than its card
  // draws; the bell reads them back (catalogue.alertVars). Never a phone: none of them is one, and each is the catalogue's cleanExtras
  const used = C.tplExtras ? C.tplExtras(C.templateOf(rule)) : [];
  if (used.length && e && e.x) { const xs = C.cleanExtras(e.x); const keep = {}; for (const k of used) if (xs[k]) keep[k] = xs[k]; if (Object.keys(keep).length) m.x = keep; }
  return m;
}

// «المبتكرين» في المستلم (Safwat 3 Dec — docs/superpowers/plans/2026-12-03-maker-recipients.md): a rule with `makers` sends the alert's own
// maker (the entity's group — g 'vendor') his own message (catalogue.makerText — his variables only, never a customer's) on each of the
// rule's outbound channels that is open now (`channels` — WhatsApp = WhatsApp 2, the makers' number; e-mail = his e-mail); the bell is
// the team's. As the bell: an event / a due date once per thing (and channel), a state each time the rule runs — and «لحظي» when the
// repeat's gap passed since his last message about it. Called for a part that runs now. sent: the rule's messages to makers before
// [{ entity_id, vendor_id, ch, at }] (notif_ext_out). → [{ rule_id, entity_id, vendor_id, ch, title, body, at }] — no phone, no address
export const MAKER_CHANNELS = ['whatsapp', 'email'];
export function makerPlan({ rule, ents, sent, now, clock, channels }) {
  if (!rule || rule.makers !== true || (rule.mode || 'single') === 'report' || !C.makerOwned(rule.element, rule.type, rule.state)) return [];
  const chs = (channels || []).filter((ch) => MAKER_CHANNELS.includes(ch) && (rule.channels || []).includes(ch)); if (!chs.length) return [];
  const kind = C.kindOf(rule); const inst = kind === 'state' && C.isInstant(rule); const nowMs = Date.parse(now);
  const tick = clock && clock.ms != null ? clock : { day: String(now).slice(0, 10), min: 0, ms: nowMs };
  const last = new Map();
  for (const x of sent || []) { const k = x.entity_id + '|' + x.vendor_id + '|' + x.ch; const p = last.get(k); if (!p || String(x.at) > String(p)) last.set(k, String(x.at)); }
  const out = [];
  for (const e of ents || []) {
    const g = e && e.group; if (!g || g.g !== 'vendor' || g.id == null || g.id === '') continue;
    const msg = C.makerText(rule, e); if (!msg.body) continue;
    for (const ch of chs) {
      const prev = last.get(e.id + '|' + g.id + '|' + ch);
      if (prev && kind !== 'state') continue;
      if (prev && inst && !C.gapPassed(rule, prev, tick)) continue;
      out.push({ rule_id: rule.id, entity_id: String(e.id), vendor_id: String(g.id), ch, title: msg.title, body: msg.body, at: now });
    }
  }
  return out;
}

// «العملاء» (0217 — Safwat 3 Dec, docs/superpowers/plans/2026-12-05-customer-alerts.md): a rule on the element's alert types sends the order's
// own customer (the entity's group — g 'customer', its id the order's) his own message (catalogue.customerText — his variables only) on each of
// the rule's channels open to customers now (`channels` — WhatsApp = a customers' number linked; e-mail = its switch): once per thing and
// channel (an event — the order × the status it moved into). Never the bell. sent: the rule's messages before [{ entity_id, order_id, ch }]
// (notif_ext_out). → [{ rule_id, entity_id, order_id, ch, title, body, at }] — no phone, no address, no e-mail (read when it goes out)
// `atOnce` on a message = it goes out now even in the quiet hours (Safwat 26 Dec — «على طول دايمًا»; the plan's decision 9): «أوردر جديد»
// (catalogue.anyHour) of an order placed in the last NEW_FRESH_H — the customer has just ordered. One a few hours old (the site or the
// system was down) waits for their end like every other message: nobody is woken up for it
export const NEW_FRESH_H = 1;
// …and an order that came into the system more than a day after it was placed (a webhook the site never sent, an order brought in by
// hand — 26 Dec: two of 14 Dec) is no news to its customer: «أوردر جديد» says nothing about it, at any hour
export const NEW_LATE_H = 24;
export const lateOrder = (o) => !!o && Date.parse(String(o.created_at)) - Date.parse(String(o.placed_at)) > NEW_LATE_H * H;
export function customerPlan({ rule, ents, sent, now, channels }) {
  if (!rule || !C.customerRule(rule) || (rule.mode || 'single') === 'report') return [];
  const chs = (channels || []).filter((ch) => MAKER_CHANNELS.includes(ch) && (rule.channels || []).includes(ch)); if (!chs.length) return [];
  const had = new Set((sent || []).map((x) => x.entity_id + '|' + x.order_id + '|' + x.ch));
  const out = [];
  for (const e of ents || []) {
    const g = e && e.group; if (!g || g.g !== 'customer' || g.id == null || !/^\d+$/.test(String(g.id))) continue;
    const msg = C.customerText(rule, e); if (!msg.body) continue;
    const atOnce = C.anyHour(rule) && Date.parse(now) - Date.parse(String(e.placed)) <= NEW_FRESH_H * H; // the order's own time not read = it waits
    for (const ch of chs) if (!had.has(e.id + '|' + g.id + '|' + ch)) out.push({ rule_id: rule.id, entity_id: String(e.id), order_id: Number(g.id), ch, title: msg.title, body: msg.body, at: now, ...(atOnce ? { atOnce: true } : {}) });
  }
  return out;
}

// when the rule's alerts leave the bell: alerts [{ id, entity_id, user_id, at, hide_at }] still showing (hide_at null); inState =
// the entity ids in the state now (a «state» rule — null when not read this tick: nothing hides by it); reads: alert id → read_at.
// «حتى تغيير الوضع» on an event / a due date = «حتى التحوّل لمقروء». An inactive rule hides all its alerts now.
export function hidePlan({ rule, alerts, inState, reads, now }) {
  const out = []; const nowMs = Date.parse(now); const kind = C.kindOf(rule);
  const mode = rule.show === 'until_state' && kind !== 'state' ? 'until_read' : rule.show;
  const at = (ms) => new Date(ms).toISOString();
  for (const a of alerts || []) {
    if (a.hide_at) continue;
    if (rule.active === false) { out.push({ id: a.id, hide_at: at(nowMs) }); continue; }
    if (mode === 'until_state' && inState && !inState.has(String(a.entity_id))) out.push({ id: a.id, hide_at: at(nowMs + Number(rule.hours) * H) });
    else if (mode === 'until_read') { const r = reads && reads.get(String(a.id)); if (r) out.push({ id: a.id, hide_at: at(Date.parse(r) + Number(rule.hours) * H) }); }
    else if (mode === 'fixed') out.push({ id: a.id, hide_at: at(Date.parse(a.at) + Number(rule.hours) * H) });
    // an «info» alert never outstays INFO_MAX_H, read or not (the bell's redesign decision 1)
    if (C.levelOf(rule) === 'info' && !out.some((x) => x.id === a.id)) { const cap = Date.parse(a.at) + C.INFO_MAX_H * H; if (cap <= nowMs) out.push({ id: a.id, hide_at: at(cap) }); }
  }
  return out;
}

// Cairo's day and minute of the day from { day, time: 'HH:MM' } (+ the tick's own instant `ms` — the gaps counted in minutes)
export const nowOf = (cairo, nowMs) => ({ day: cairo.day, min: Number(String(cairo.time).slice(0, 2)) * 60 + Number(String(cairo.time).slice(3, 5)), ...(nowMs == null ? {} : { ms: Number(nowMs) }) });
// does the rule run on this tick (its time or «لحظي», its repeat — catalogue.runs) and is it on
export const runsNow = (rule, cairo, nowMs) => rule && rule.active !== false && C.runs(rule, nowOf(cairo, nowMs), rule.last_run || null);

// the quiet hours (Safwat 1 Dec [#13] — «الواتساب والإيميل يستنوا لآخر ساعات الهدوء»; the bell's rows are written all the same; one message
// does not wait: the customer's «أوردر جديد» — customerPlan's `atOnce`, Safwat 26 Dec):
// settings «notif».quiet = { days: 'الجمعة' | 'الجمعة والسبت' | 'لا يوجد', hours: 'من 11:00 م إلى 9:00 ص' } — the rest days whole, and
// the hours each day, to the minute. cairo = { day: 'YYYY-MM-DD', time: 'HH:MM' }
const AR_TIME = /(\d{1,2}):(\d{2})\s*(ص|م)/g;
/** the quiet hours' own switch (settings «notif».quiet.on — Safwat 21 Dec): on unless the admin turned it off */
export const quietOn = (quiet) => !(quiet && typeof quiet === 'object' && quiet.on === false);
export function quietSpan(quiet) {
  const q = quiet && typeof quiet === 'object' ? quiet : {};
  const days = q.days === 'الجمعة والسبت' ? [5, 6] : q.days === 'لا يوجد' ? [] : [5];
  const t = [...String(q.hours == null ? '' : q.hours).matchAll(AR_TIME)].map((m) => { const h = Number(m[1]) % 12 + (m[3] === 'م' ? 12 : 0); return Number(m[1]) >= 1 && Number(m[1]) <= 12 && Number(m[2]) <= 59 ? h * 60 + Number(m[2]) : null; });
  const ok = t.length >= 2 && t[0] != null && t[1] != null;
  return { days, from: ok ? t[0] : 23 * 60, to: ok ? t[1] : 9 * 60 };
}
export function quietNow(quiet, cairo) {
  if (!quietOn(quiet)) return false; // the admin turned it off (Safwat 21 Dec): the e-mail and the WhatsApp go out at once, any hour
  const s = quietSpan(quiet); const dow = new Date(Date.parse(String(cairo.day) + 'T00:00:00Z')).getUTCDay();
  if (s.days.includes(dow)) return true;
  const min = Number(String(cairo.time).slice(0, 2)) * 60 + Number(String(cairo.time).slice(3, 5));
  return s.from === s.to ? false : s.from > s.to ? (min >= s.from || min < s.to) : (min >= s.from && min < s.to);
}

// the outbound channels (Safwat 24 Nov: «الايميل ممكن تشغلوا و الواتساب … يبقا واقف علي تشغيل ال API»): a rule that names e-mail or
// WhatsApp sends — besides its bell rows — one message per member and rule this tick (its new rows in it), and only while the admin's
// switch of that channel is on (settings «notif».channels — e-mail on, WhatsApp off until its API is turned on). → [{ ch, member, rule,
// title, body, count }] (at most OUT_MAX a tick; a member is named by id — the sender reads the address).
export const OUT_MAX = 80; const OUT_LINES = 8;
export function outboundPlan({ rules, inserts, gates }) {
  const rmap = new Map((rules || []).map((r) => [String(r.id), r])); const by = new Map();
  for (const a of inserts || []) {
    const r = rmap.get(String(a.rule_id)); if (!r || r.active === false || !a.user_id) continue;
    const chs = Array.isArray(r.channels) ? r.channels : [];
    for (const ch of ['email', 'whatsapp']) {
      if (!chs.includes(ch) || !(gates && gates[ch] === true)) continue;
      const k = ch + '|' + a.user_id + '|' + r.id;
      const g = by.get(k) || { ch, member: String(a.user_id), rule: String(r.id), name: String(r.name || ''), wa: typeof r.wa_number === 'string' && r.wa_number ? r.wa_number : null, wa_tpl: typeof r.wa_tpl === 'string' && r.wa_tpl ? r.wa_tpl : null, items: [] }; // wa_tpl: «قالب واتساب للتقرير»
      g.items.push({ title: String(a.title || ''), body: a.body ? String(a.body) : '', rep: a.meta && a.meta.report === true ? a.meta : null }); by.set(k, g);
    }
  }
  return [...by.values()].slice(0, OUT_MAX).map((g) => {
    // «تقرير» (package report-01): a report's message is the report itself — the long shape for e-mail and for a free text, the
    // short one for an approved template — never the row's one-line summary. A silent quiet week returns no message at all.
    const rep = g.items.length === 1 && g.items[0].rep ? g.items[0].rep : null;
    if (rep) {
      const t = reportText({ rule: { name: g.name, empty: 'line' }, items: rep.items || [], n: rep.n,
        from: rep.from, to: rep.to, previous: { last: new Set(rep.prev_last || []), older: new Set(rep.prev_older || []) } });
      if (!t.long) return null;
      return { ch: g.ch, member: g.member, rule: g.rule, wa: g.wa, tpl: g.wa_tpl, title: t.long.split('\n')[0].slice(0, 150), body: t.long.slice(0, 4000),
        short: t.short.slice(0, 900), count: Number(rep.n) || 0, report: true };
    }
    const one = g.items.length === 1;
    const title = one ? g.items[0].title : g.name + ' (' + g.items.length + ')';
    const lines = one ? (g.items[0].body ? [g.items[0].body] : []) : g.items.slice(0, OUT_LINES).map((x) => x.title).concat(g.items.length > OUT_LINES ? ['وكمان ' + (g.items.length - OUT_LINES)] : []);
    return { ch: g.ch, member: g.member, rule: g.rule, wa: g.wa, title: title.slice(0, 150), body: lines.join(' · ').slice(0, 900), count: g.items.length };
  }).filter(Boolean);
}

// «التنبيه يتبعت لحظة الحدث» (Safwat 20 Dec — docs/superpowers/plans/2026-12-20-instant-alerts.md): the database pokes the engine the
// moment the thing happens, and that run works on the event's own instant rules alone — the rest of the round is not touched, so
// nothing is counted twice and no extra round is paid for. The ids here are the catalogue's of today (notify/rules.ts runs each rule
// through `movedRule` first, so a rule saved on the old «أوردر جديد» — customers › order_new — counts as its moved one).
// A state of `null` is «any state of that type» — «المبتكرين › الأوردرات الفرعية» is one state per product status, and a status the
// admin adds is a state of its own (0278), so the list cannot name them.
export const FAST_EVENTS = {
  orders: [['customers', 'order_status', 'new']], // an order came in: the customer's «أوردر جديد»
  approvals: [['autoreply', 'approvals', 'new']], // an auto-reply request waiting for approval
  // Safwat 21 Dec («خلي النغزة اللحظية علي تنبيهات المبتكرين كمان»): the maker's own sub-orders — the product's status moved, or the
  // order was confirmed — from the orders' status log (order_events), so the maker hears of «مؤكد جديد» in a minute, not a round
  makers: [['makers', 'subs', null]],
};
export function fastRules(rules, what) {
  const want = FAST_EVENTS[what]; if (!want) return [];
  return (rules || []).filter((r) => C.isInstant(r) && r.active !== false
    && C.partsOf(r).some((p) => want.some(([e, t, s]) => p.element === e && p.type === t && (s === null || p.state === s))));
}
