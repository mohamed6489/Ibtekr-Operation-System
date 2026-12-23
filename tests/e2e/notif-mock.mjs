// The notifications' new structure (Safwat 24 Nov — 0157), emulated for the stand-in (not a test file itself): the tables notif_sections /
// notif_rules (every active member reads; the admin writes through notif_section_save / _delete / _order and notif_rule_save / _delete),
// and the alerts with their rule / sub-section / hide_at (the bell reads the ones still showing). On only when the install asks for it
// (opts.notifTree), so every other spec keeps the old bell and the old settings tabs.
export function notifState(opts) {
  if (!opts.notifTree) return null;
  const t = opts.notifTree === true ? {} : opts.notifTree;
  return { sections: (t.sections || []).map((x) => ({ icon: null, ...x })), rules: (t.rules || []).map((x) => ({ sub: null, param: null, days: [], channels: ['bell'], template: null, active: true, sort: 0, instant: false, audience: 'all', makers: false, maker_tpl: null, customer_tpl: null, customer_min: null, customer_tpl_low: null, customer_tiers: null, ...x })), alerts: t.alerts || [], seq: 1 };
}
const COLS = ['id', 'at', 'kind', 'title', 'body', 'role_id', 'user_id', 'entity', 'entity_id', 'read_at', 'rule_id', 'section_id', 'hide_at', 'meta']; // 0161 meta (the bell's redesign)
// 0212 (Safwat 3 Dec — the recipients' level): notif_rule_reaches / IBNotifCatalog.reaches — «الكل» every member of the roles, «مدير» the
// main role's managers, «موظف» its employees and the role as an extra one; «الإدارة» always when it is among the roles
const reaches = (r, m) => { const want = r.roles || []; const main = want.includes(m.role_id); const asExtra = (m.extra_roles || []).some((x) => want.includes(x));
  if (m.role_id === 'admin' && main) return true; const lv = m.level === 'manager' || m.level === 'viewer' ? m.level : 'employee';
  if (r.audience === 'manager') return main && lv === 'manager'; if (r.audience === 'employee') return (main && lv === 'employee') || asExtra; return main || asExtra; };
export function notifRoute(c) {
  const { method, path, url, u, isAdmin, json, mock } = c; const N = mock.notif;
  // without the opt-in the tables are missing, as on a project before 0157 (the old bell and settings tabs then)
  if (!N) return /^\/rest\/v1\/(notif_sections|notif_rules)$/.test(path) || /^\/rest\/v1\/rpc\/notif_/.test(path) ? json(404, { code: 'PGRST205', details: null, hint: null, message: 'Could not find the table in the schema cache' }) : null;
  const rpc = /^\/rest\/v1\/rpc\/(notif_section_save|notif_section_delete|notif_section_order|notif_rule_save|notif_rule_delete)$/.exec(path);
  const tbl = method === 'GET' && /^\/rest\/v1\/(notif_sections|notif_rules|alerts)$/.exec(path);
  if (!rpc && !tbl) return null;
  const refuse = (status, code, message) => json(status, { code, details: null, hint: null, message });
  if (!u || u.status !== 'active') return refuse(401, '42501', 'permission denied');
  if (tbl) {
    const t = tbl[1]; const sel = (url.searchParams.get('select') || '*').split(',').map((s) => s.trim());
    const pick = (r) => (sel[0] === '*' ? r : Object.fromEntries(sel.map((k) => [k, r[k] === undefined ? null : r[k]])));
    const lim = Number(url.searchParams.get('limit')) || Infinity;
    if (t === 'alerts') {
      if (sel.some((k) => k !== '*' && !COLS.includes(k))) return refuse(400, '42703', 'column does not exist');
      const or = url.searchParams.get('or'); const at = or ? /hide_at\.gt\.([^,)]+)/.exec(or) : null; const now = at ? at[1] : null;
      const rows = mock.alerts.filter((a) => (a.user_id === u.id || a.role_id === u.role_id) && (!now || !a.hide_at || a.hide_at > now)).sort((a, b) => (a.at < b.at ? 1 : -1));
      return json(200, rows.slice(0, lim).map(pick));
    }
    const rows = (t === 'notif_sections' ? N.sections : N.rules).slice().sort((a, b) => (a.sort || 0) - (b.sort || 0));
    return json(200, rows.slice(0, lim).map(pick));
  }
  if (!isAdmin(u)) return refuse(403, '42501', 'forbidden');
  const name = rpc[1]; const b = c.body() || {}; const p = b.p || {};
  const id = () => '00000000-0000-4000-8000-' + String(900000000000 + N.seq++);
  // 0164 (the bell follows a saved change at once): the rule's alerts that no longer fit it leave the bell — switched off, its own
  // element changed (part 0; the extra parts as the server does), a member none of whose roles it goes to
  const hideOf = (test) => { const at = new Date().toISOString(); (mock.alerts || []).forEach((a) => { if ((!a.hide_at || a.hide_at > at) && test(a)) a.hide_at = at; }); };
  const tidy = (r) => {
    const kinds = ['rule:' + r.element + '.' + r.type].concat((Array.isArray(r.conds) ? r.conds : []).map((x) => 'rule:' + x.element + '.' + x.type));
    const who = (uid) => (mock.profiles || []).find((x) => x.id === uid) || null;
    hideOf((a) => a.rule_id === r.id && (r.active === false || (a.kind !== 'rule:report' && a.kind !== kinds[(/^x(\d)\|/.exec(String(a.entity_id)) || [0, 0])[1] * 1])
      || (a.user_id && who(a.user_id) && !reaches(r, who(a.user_id)))));
  };
  if (name === 'notif_section_save') {
    const nm = String(p.name || '').trim(); if (!nm || nm.length > 40 || /[<>]/.test(nm)) return refuse(400, '22023', 'invalid: name');
    if (p.id) { const s = N.sections.find((x) => x.id === p.id); if (!s) return refuse(404, 'P0002', 'not found'); s.name = nm; return json(200, s.id); }
    const sib = N.sections.filter((x) => (x.parent_id || null) === (p.parent_id || null)); const s = { id: id(), parent_id: p.parent_id || null, name: nm, icon: null, sort: sib.length };
    N.sections.push(s); return json(200, s.id);
  }
  if (name === 'notif_section_delete') { const gone = new Set([b.p_id].concat(N.sections.filter((x) => x.parent_id === b.p_id).map((x) => x.id))); N.sections = N.sections.filter((x) => !gone.has(x.id)); N.rules = N.rules.filter((r) => !gone.has(r.section_id)); return json(200, null); }
  if (name === 'notif_section_order') { (b.p_ids || []).forEach((x, i) => { const s = N.sections.find((y) => y.id === x); if (s) s.sort = i; }); return json(200, null); }
  if (name === 'notif_rule_save') {
    if (!N.sections.some((s) => s.id === p.section_id && s.parent_id)) return refuse(400, '22023', 'invalid: section');
    // 0213 («المبتكرين» في المستلم): a role at least, or the alert's own maker; his message ≤ 600 with no < > ('' = the default)
    // 0217 («العملاء»): a rule of the element «العملاء» has no role — the order's own customer; his message ≤ 600 with no < > ('' = the default)
    const mkOn = p.makers === true || (p.makers === undefined && p.id && (N.rules.find((x) => x.id === p.id) || {}).makers === true);
    if (!p.name || !Array.isArray(p.roles) || (!p.roles.length && !mkOn && p.element !== 'customers')) return refuse(400, '22023', 'invalid: rule');
    if (p.maker_tpl != null && (String(p.maker_tpl).length > 600 || /[<>]/.test(String(p.maker_tpl)))) return refuse(400, '22023', 'invalid: rule');
    if (p.maker_tpl === '') p.maker_tpl = null;
    if (p.customer_tpl != null && (String(p.customer_tpl).length > 600 || /[<>]/.test(String(p.customer_tpl)))) return refuse(400, '22023', 'invalid: rule');
    if (p.customer_tpl === '') p.customer_tpl = null;
    // 0263 («أوردر جديد»): the value limit 1 … 10,000,000 and the message under it ≤ 600 with no < > ('' = none)
    if (p.customer_min != null && p.customer_min !== '' && !(Number(p.customer_min) >= 1 && Number(p.customer_min) <= 10000000)) return refuse(400, '22023', 'invalid: rule');
    if (p.customer_min === '') p.customer_min = null;
    if (p.customer_tpl_low != null && (String(p.customer_tpl_low).length > 600 || /[<>]/.test(String(p.customer_tpl_low)))) return refuse(400, '22023', 'invalid: rule');
    if (p.customer_tpl_low === '') p.customer_tpl_low = null;
    // 0277 (شرايح قيمة الأوردر): من 2 لـ 10 شرايح متصلة — الأخيرة من غير حد أعلى، والأرقام تصاعدية، وكل رسالة ≤ 600 من غير < >
    if (p.customer_tiers != null) {
      const t = p.customer_tiers;
      if (!Array.isArray(t) || t.length < 2 || t.length > 10) return refuse(400, '22023', 'invalid: rule');
      let prev = 0;
      for (let i = 0; i < t.length; i++) {
        const x = t[i] || {}; const last = i === t.length - 1; const to = x.to == null || x.to === '' ? null : Number(x.to);
        if (last ? to != null : !(Number.isFinite(to) && to >= 1 && to <= 10000000 && to > prev)) return refuse(400, '22023', 'invalid: rule');
        if (x.tpl != null && (String(x.tpl).length > 600 || /[<>]/.test(String(x.tpl)))) return refuse(400, '22023', 'invalid: rule');
        if (to != null) prev = to;
      }
    }
    // 0283 (Safwat 22 Dec): the number the alert goes out from — wa1 … wa99 ('' = «تلقائي»)
    if (p.wa_number != null && p.wa_number !== '' && !/^wa[1-9][0-9]?$/.test(String(p.wa_number))) return refuse(400, '22023', 'invalid: rule');
    if (p.wa_number === '') p.wa_number = null;
    // 0186: the uploaded icon — a data: URI of a PNG / WebP / JPEG, 20 000 characters at most ('' = none)
    if (p.icon_img != null && p.icon_img !== '' && !(String(p.icon_img).length <= 20000 && /^data:image\/(png|webp|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(String(p.icon_img)))) return refuse(400, '22023', 'invalid: rule');
    if (p.icon_img === '') p.icon_img = null;
    // 0194 (Safwat 1 Dec [#13, #14]): the time 'HH:MM'; the repeat from the list or «كل N دقيقة» from 15 minutes; a fixed-time report
    // («تقرير», a summary of the day) is never «لحظي»
    if (p.at != null && !/^([01]\d|2[0-3]):[0-5]\d$/.test(String(p.at))) return refuse(400, '22023', 'invalid: rule');
    const rm = /^([1-9]\d{0,4})m$/.exec(String(p.repeat == null ? '24h' : p.repeat));
    if (p.repeat != null && !['once', '24h', '48h', 'weekly', 'monthly', 'days'].includes(p.repeat) && !(rm && Number(rm[1]) >= 15 && Number(rm[1]) <= 43200)) return refuse(400, '22023', 'invalid: rule');
    const timed = (x) => !!x && ((x.element === 'daily' && x.type === 'summary' && x.state === 'day') || (x.element === 'accounts' && x.type === 'summary' && x.state === 'day') || (x.element === 'ai' && x.state === 'summary'));
    // 0212: the level — 'all' · 'manager' · 'employee' ('' = 'all'); the days of the month 1–29; «لحظي» has no days
    if (p.audience === '') p.audience = 'all';
    if (p.audience != null && !['all', 'manager', 'employee'].includes(p.audience)) return refuse(400, '22023', 'invalid: rule');
    const old = p.id ? N.rules.find((x) => x.id === p.id) : null; const next = { audience: 'all', ...(old || {}), ...p };
    if (next.repeat === 'days' && !(Array.isArray(next.days) && next.days.every((d) => Number.isInteger(d) && d >= 1 && d <= 29))) return refuse(400, '22023', 'invalid: rule');
    if (next.instant === true && next.repeat === 'days') return refuse(400, '22023', 'invalid: rule');
    if (next.instant === true && (next.mode === 'report' || timed(next) || (Array.isArray(next.conds) ? next.conds : []).some(timed))) return refuse(400, '22023', 'invalid: rule');
    if (p.id) { const r = N.rules.find((x) => x.id === p.id); if (!r) return refuse(404, 'P0002', 'not found'); Object.assign(r, p); tidy(r); return json(200, r.id); }
    const r = { audience: 'all', ...p, id: id(), sort: N.rules.filter((x) => x.section_id === p.section_id).length }; N.rules.push(r); return json(200, r.id);
  }
  if (name === 'notif_rule_delete') { hideOf((a) => a.rule_id === b.p_id); N.rules = N.rules.filter((r) => r.id !== b.p_id); return json(200, null); }
  return null;
}
