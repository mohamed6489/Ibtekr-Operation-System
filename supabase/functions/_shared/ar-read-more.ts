// deno-lint-ignore-file no-explicit-any
// «الرد الآلي»'s reads for the team's last inquiries (docs/superpowers/plans/2026-12-06-autoreply-live.md phase 4c2b2 — decision 40):
// the messages (customers · makers · comments), the assistants' info and updates, the platforms' links and the team's own updates.
// Each one as the member would see it on its page: the conversations through 0247's ar_member_convs (cs_conv_visible as him — P = the
// ones assigned to him), an assistant's notes only when he may see that assistant (0247's ar_member_agent_can), the links on the
// settings' page (settings.view, asked by teamAnswer), the team by HR's rule (hr.view F = all, P = him and the ones he manages).
// Never a customer's name, a handle, a phone or a message's words — a conversation's platform, status and times; an assistant's note by
// its title only (the engines write them without a phone — dev-check, mkt-ads, notify); the team by their names.
// The pure part (the modes, the words) is _shared/ar-team.js.
import type { Deps } from './cs-auto-run.ts';
import { TEAM_LOG, eventsOf as teamEventsOf } from './team-changes.js';
import { INFO_AGENT, TEAM_EMPTY, UPDATE_AGENT, agoWords, convInMode, inDays, noteInMode, platformsOf, storageWords, topNames } from './ar-team.js';

type Json = Record<string, any>;
const isObj = (v: unknown): v is Json => v !== null && typeof v === 'object' && !Array.isArray(v);
const rows = (r: { data?: unknown }) => (Array.isArray(r?.data) ? r.data as Json[] : []);
const DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' });
const cairoDay = (iso: unknown) => { const t = Date.parse(String(iso ?? '')); return Number.isFinite(t) ? DAY.format(new Date(t)) : ''; };
const dm = (iso: unknown) => { const d = cairoDay(iso); return d ? d.slice(8, 10) + '/' + d.slice(5, 7) : ''; };
const noPhone = (s: unknown) => String(s ?? '').replace(/\+?[\d٠-٩][\d٠-٩\s-]{7,}[\d٠-٩]/g, '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim();

export const MORE_KEYS = ['messages.customers', 'messages.vendors', 'messages.comments', 'ai.info', 'ai.update', 'system.links', 'team.update'];
// the integrations' pause keys (0099) in words — the settings' cards
const LINK_NAME: Record<string, [string, string]> = { woo: ['الموقع', 'the site'], anthropic: ['Claude', 'Claude'], openai: ['OpenAI', 'OpenAI'], gemini: ['Gemini', 'Gemini'],
  higgsfield: ['Higgsfield', 'Higgsfield'], magnific: ['Magnific', 'Magnific'], resend: ['الإيميل (Resend)', 'e-mail (Resend)'], meta: ['صفحة فيسبوك وإنستجرام', 'the Facebook / Instagram page'],
  wa1: ['واتساب 1', 'WhatsApp 1'], ads_meta: ['إعلانات ميتا', 'Meta ads'], ads_tiktok: ['إعلانات تيك توك', 'TikTok ads'], ads_google: ['إعلانات جوجل', 'Google ads'] };
const linkName = (k: string, en: boolean) => (LINK_NAME[k] ?? [k, k])[en ? 1 : 0];

export type MoreCtx = { key: string; mode: string; range: { from: string; to: string } | null; perm: string; member: string; en: boolean;
  ok: (v: Json, rows?: unknown[][], title?: string) => any; empty: (k: string, v?: Json) => any; base: Json; ctx: Json; nowIso: string };

export async function moreAnswer(deps: Deps, c: MoreCtx): Promise<any> {
  const db = deps.db; const { key, mode, en, member } = c; const L = en ? 1 : 0;
  const H = (...cols: [string, string][]) => cols.map((x) => x[L]);
  const inP = (iso: unknown) => !c.range || inDays(cairoDay(iso), c.range);
  const now = Date.parse(c.nowIso) || Date.now();

  // ---- the messages: the open conversations of the segment he may see
  if (key.startsWith('messages.')) {
    const seg = key.slice('messages.'.length);
    const { data, error } = await db.rpc('ar_member_convs', { p_member: member, p_seg: seg });
    if (error || !Array.isArray(data)) return null; // before 0247, or a read that failed: the manager answers
    const { data: cs } = await db.from('settings').select('data').eq('section', 'cs').maybeSingle();
    const sla = Number(isObj(cs?.data) ? cs.data.sla_late_min : 0) || 60;
    const C = (data as Json[]).filter((x) => convInMode(mode, x, now, sla));
    if (!C.length) return c.empty('convs');
    const at = (x: Json) => Date.parse(String((mode === 'new' ? x.last_in_at : x.waiting_since) ?? x.last_in_at ?? '')) || now;
    const oldest = Math.min(...C.map(at));
    const where = platformsOf(C.map((x) => x.platform), en) || (en ? 'the channels' : 'القنوات');
    const v: Json = { 'العدد': String(C.length), 'أقدم_رسالة': agoWords((now - oldest) / 60000, en) };
    v[seg === 'comments' ? 'المنصات' : 'القنوات'] = where;
    return c.ok(v, [H(['المنصة', 'Platform'], ['الحالة', 'Status'], ['غير مقروء', 'Unread'], ['مستنية من', 'Waiting since']),
      ...C.map((x) => [platformsOf([x.platform], en), String(x.status ?? ''), Number(x.unread) || 0, x.waiting_since ? agoWords((now - (Date.parse(String(x.waiting_since)) || now)) / 60000, en) : '—'])],
      en ? 'Conversations' : 'المحادثات');
  }

  // ---- the assistants: the notes of the assistant the mode belongs to — only when he may see it
  if (key === 'ai.info' || key === 'ai.update') {
    const agent = key === 'ai.update' ? UPDATE_AGENT : (INFO_AGENT as Record<string, string>)[mode]; if (!agent) return null;
    const { data: can, error } = await db.rpc('ar_member_agent_can', { p_member: member, p_agent: agent });
    if (error) return null; // before 0247: the manager answers
    if (can !== true) return { deny: true };
    const { data: a } = await db.from('ai_agents').select('name').eq('id', agent).maybeSingle();
    const who = String(a?.name ?? '').trim() || (agent === 'manager' ? (en ? 'the general manager' : 'المدير العام') : agent);
    const since = c.range ? new Date(Date.parse(c.range.from + 'T00:00:00Z') - 86400000).toISOString() : new Date(now - 30 * 86400000).toISOString();
    const v: Json = { 'المساعد_المختص': who };
    const d = key === 'ai.update' ? 'update' : 'info';
    // the ones with their own table: the trends, the competitors' ads, the posts published, the storage
    if (d === 'info' && mode === 'trends') {
      const T = rows(await db.from('mkt_trends').select('title, platform, found_at').gte('found_at', since).order('found_at', { ascending: false }).limit(500)).filter((t) => inP(t.found_at));
      if (!T.length) return c.empty('notes', v);
      return c.ok({ ...v, 'العدد': String(T.length), 'الملخص': (en ? T.length + ' trends — ' : T.length + ' تريند — ') + topNames(T.map((t) => noPhone(t.title).slice(0, 60)), en, 3) },
        [H(['التريند', 'Trend'], ['المنصة', 'Platform'], ['اتلقى يوم', 'Found']), ...T.map((t) => [noPhone(t.title).slice(0, 120), String(t.platform ?? ''), cairoDay(t.found_at)])]);
    }
    if (d === 'info' && mode === 'rival_ads') {
      const R = rows(await db.from('mkt_rival_ads').select('page_name, title, found_at').gte('found_at', since).order('found_at', { ascending: false }).limit(500)).filter((t) => inP(t.found_at));
      if (!R.length) return c.empty('notes', v);
      return c.ok({ ...v, 'العدد': String(R.length), 'الملخص': (en ? R.length + ' ads from ' : R.length + ' إعلان من ') + topNames(R.map((x) => noPhone(x.page_name)), en, 3) },
        [H(['المنافس', 'Competitor'], ['الإعلان', 'Ad'], ['اتلقى يوم', 'Found']), ...R.map((x) => [noPhone(x.page_name).slice(0, 80), noPhone(x.title).slice(0, 120) || '—', cairoDay(x.found_at)])]);
    }
    if (d === 'info' && mode === 'posts') {
      const P = rows(await db.from('mkt_posts').select('platform, kind, views, reach, published_at').eq('status', 'اتنشر').gte('published_at', since).limit(500)).filter((p) => inP(p.published_at));
      if (!P.length) return c.empty('notes', v);
      const views = P.reduce((s, p) => s + (Number(p.views) || 0), 0);
      return c.ok({ ...v, 'العدد': String(P.length), 'الملخص': en ? P.length + ' posts · ' + views.toLocaleString('en-US') + ' views' : P.length + ' منشور · ' + views.toLocaleString('en-US') + ' مشاهدة' },
        [H(['المنصة', 'Platform'], ['النوع', 'Kind'], ['المشاهدات', 'Views'], ['الوصول', 'Reach'], ['اتنشر يوم', 'Published']), ...P.map((p) => [String(p.platform ?? ''), String(p.kind ?? ''), Number(p.views) || 0, Number(p.reach) || 0, cairoDay(p.published_at)])]);
    }
    if (d === 'info' && mode === 'storage') {
      const { data: u, error: e2 } = await db.rpc('storage_usage'); if (e2 || !isObj(u)) return null;
      const { data: sys } = await db.from('settings').select('data').eq('section', 'system').maybeSingle();
      const w = storageWords(u, isObj(sys?.data) ? sys.data.storage : null, en); if (!w) return null;
      return c.ok({ ...v, 'الملخص': w });
    }
    // the rest: the assistant's own notes (the bell's «المساعدين»), their titles only
    const N = rows(await db.from('ai_agent_notes').select('title, ref, created_at').eq('agent', agent).gte('created_at', since).order('created_at', { ascending: false }).limit(500))
      .filter((n) => inP(n.created_at) && noteInMode(d, mode, n.ref));
    if (!N.length) return c.empty('notes', v);
    const last = noPhone(N[0].title).slice(0, 90);
    return c.ok({ ...v, 'العدد': String(N.length), 'الملخص': (en ? N.length + ' notes — the last: ' : N.length + ' تنبيه — آخرها: ') + last },
      [H(['التنبيه', 'Note'], ['اليوم', 'Day']), ...N.map((n) => [noPhone(n.title).slice(0, 120), cairoDay(n.created_at)])], who);
  }

  // ---- the platforms' links (the settings' «الربط بالمنصات»): what stopped (notify's case 'system.links') and what the admin paused
  if (key === 'system.links') {
    const { data: s } = await db.from('settings').select('data').eq('section', 'integrations').maybeSingle();
    const paused = isObj(s?.data) && isObj(s.data.paused) ? s.data.paused as Json : {};
    if (mode === 'paused') {
      const P = Object.entries(paused).filter(([, until]) => (Date.parse(String(until ?? '')) || 0) > now);
      if (!P.length) return c.empty('paused');
      const first = P.map(([, u]) => String(u)).sort()[0];
      return { ...c.empty('pausedList'), vars: { ...c.base, 'المنصات_الواقفة': P.map(([k]) => linkName(k, en)).join(en ? ', ' : ' · '), 'من_إمتى': dm(first) } };
    }
    const out: { name: string; at: string }[] = [];
    const dayAgo = new Date(now - 86400000).toISOString();
    const dead = rows(await db.from('cs_messages').select('meta, created_at').eq('delivery', 'failed').gte('created_at', dayAgo).order('created_at', { ascending: true }).limit(500))
      .filter((m) => isObj(m.meta) && /^graph_190(:|$)/.test(String(m.meta.error ?? '')));
    if (dead.length) out.push({ name: en ? 'Meta (the page / WhatsApp)' : 'Meta (الصفحة أو واتساب)', at: String(dead[0].created_at) });
    for (const a of rows(await db.from('mkt_ad_objects').select('platform, meta, updated_at').eq('kind', 'account').limit(20)))
      if (isObj(a.meta) && a.meta.error) out.push({ name: linkName('ads_' + String(a.platform), en), at: String(a.updated_at ?? '') });
    const last = rows(await db.from('woo_sync_log').select('result, at').eq('direction', 'in').gte('at', new Date(now - 3600_000).toISOString()).order('at', { ascending: false }).limit(3));
    if (last.length === 3 && last.every((x) => String(x.result) === 'error')) out.push({ name: linkName('woo', en), at: String(last[2].at) });
    if (!out.length) return c.empty('links');
    const first = out.map((x) => x.at).filter(Boolean).sort()[0];
    return c.ok({ 'المنصات_الواقفة': out.map((x) => x.name).join(en ? ', ' : ' · '), 'من_إمتى': first ? dm(first) : (en ? 'today' : 'النهارده') });
  }

  // ---- the team's updates: the attendance (on shift now · clocked in / out) and the members' own changes (notify's team log)
  if (key === 'team.update') {
    // who he sees (HR's rule): F = everyone, P = him and the ones he manages
    const mine = c.perm === 'F' ? null : new Set([member, ...rows(await db.from('profiles').select('id').eq('manager_id', member).limit(500)).map((x) => String(x.id))]);
    const P = rows(await db.from('profiles').select('id, name, status').limit(1000));
    const nameOf = new Map(P.map((p) => [String(p.id), noPhone(p.name).slice(0, 40) || (en ? 'a member' : 'عضو')]));
    const see = (id: unknown) => !mine || mine.has(String(id));
    let L: { id: string; at: string }[] = [];
    if (mode === 'on_shift') {
      const today = cairoDay(c.nowIso);
      L = rows(await db.from('hr_attendance').select('member_id, in_at, out_at').eq('day', today).is('out_at', null).not('in_at', 'is', null).limit(500))
        .filter((a) => see(a.member_id)).map((a) => ({ id: String(a.member_id), at: String(a.in_at) }));
      if (!L.length) return c.empty('shift');
    } else if (mode === 'clock_in' || mode === 'clock_out') {
      const col = mode === 'clock_in' ? 'in_at' : 'out_at';
      L = rows(await db.from('hr_attendance').select('member_id, ' + col).gte('day', c.range!.from).lte('day', c.range!.to).not(col, 'is', null).limit(3000))
        .filter((a) => see(a.member_id)).map((a) => ({ id: String(a.member_id), at: String(a[col]) }));
    } else {
      const { data: lg } = await db.from('sync_state').select('value').eq('key', TEAM_LOG).maybeSingle();
      const sinceIso = new Date(Date.parse(c.range!.from + 'T00:00:00Z') - 86400000).toISOString();
      L = (teamEventsOf(lg?.value ?? null, mode, sinceIso) as Json[]).filter((e) => inP(e.at) && see(e.id)).map((e) => ({ id: String(e.id), at: String(e.at), name: String(e.name ?? '') } as any));
    }
    if (!L.length) return c.empty('none');
    const names = L.map((x: any) => x.name || nameOf.get(x.id) || (en ? 'a member' : 'عضو'));
    const people = new Set(L.map((x) => x.id)).size;
    return c.ok({ 'العدد': String(people), 'الأعضاء': topNames(names, en, 8) },
      [H(['العضو', 'Member'], ['إمتى', 'When']), ...L.map((x: any, i) => [names[i], cairoDay(x.at)])], en ? 'Team' : 'الفريق');
  }
  return null;
}
