// Customer service (phase 6, 0034): the CRM (cs_customers through the rpc cs_customers_list — the base table never hands a
// member the phone), the conversations and their messages (cs_conversations / cs_messages, the open ones and the last 90 days),
// the segments, the campaigns (drafts / schedules in 6.1), the channels (Messenger / Instagram through the Edge Function cs-channel
// from 6.2 — the link by the admin, the sending of an `out` row, the comment actions; WhatsApp in 6.4) and the settings row «cs». Everything is handed to block 20 in the v2 prototype's shapes, on IBCS.data (one object, same arrays — the page holds it):
//   customers  { id, name, phone (masked without sensitive.customer_phone), ig, city, province, provinceName (its name in woo_states), address, address2, mood, tags,
//                consent, autoConsent, source, createdFrom, blocked, since (ISO), orders, total, lastOrderAt, lastOrderDays, refused,
//                returned, openComplaints, lateOpen, conversations, lastActive (ISO), ratingSat, ratingManners, ratingCount,
//                manualRating, ratingReason, orderList [[id, 'Processing'|'Completed'|'Cancelled', text, 'Late'|'AtRisk'|'OnTime'|null]],
//                channels [platforms of their conversations], notes [{ author, time, text }], ratings [{ chat, at, by, sat, manners, note }] }
//   convs      { id, seg, platform, channel, who (customer / maker uuid), handle, status, assigneeUid, assignee (a name or «غير معيّنة»),
//                outcome, tags, lastIn (ms), lastOut (ms), waiting (minutes since waiting_since), unread, snoozedUntil, closedAt,
//                createdAt, updatedAt, lastAt (a comments thread: its last comment's own time — 29 Nov), time (a clock / day label), msgs [{ id, t: kind, text, time, at, author (a name), delivery, tpl }],
//                postId + post { id, platform, caption, permalink, thumb, kind, postedAt } on a comments conversation (decision 19) }
//   segments   { id, name, minTotal, minOrders, moods, last, lastFrom, lastTo, ranges, includeUnrated, add, remove }  (the rules' shape)
//   campaigns  { id, name, segId, seg (the segment's name), channel, from (the channel's name), body, imagePath, discountCode,
//                scheduledAt, capPerDay, minDelayS, status, size, stats, sent, delivered, read, replies, orders, revenue, sub }
//   channels   { wa1: { id, name, aud, kind, status, number, cap, since, last }, … }   settings { routing, slaWarn, slaLate, hours, autoCloseDays }
//   templates  { id, lib, name, cat, tone, body, trigger (text), used, channels, key ('/…' or ''), trigKind, trigOn, trigWhen, waTemplate, waVars, active, draft }
//   quick      { id, key, label, text }   rules { id, name, group, event, to, conds [[field, op, value]], action, tpl, roleId, tag, delayMin, once, ticket, on, runs, lastRunAt, logic, stats }
//   auto       the sending settings of the auto-reply engine (rpc cs_auto_settings — phase 6.5, 0058): { live, hours, delayMin, delayMax, daily, afterHoursText, cart }
// load() runs with the sign-in (IBDirectory.load) and after a Realtime change; state() 'idle' | 'loading' | 'ready' | 'error'; every
// change dispatches ib:cs. Writes return a Promise of { ok, reason?, … } and never throw: reason 'forbidden' (42501), 'invalid'
// (22xxx / 23xxx), 'notfound', 'network'. Each write the server took is logged through IBActivity.log as cs.<x> with ids, names and
// statuses only — never a message's text, a note or a phone. can(): { view, reply, manage, phone, orders, admin }.
(function () {
  'use strict';
  const CONV_COLS_0 = 'id, seg, platform, channel, customer_id, vendor_id, handle, external_id, status, assignee, outcome, tags, last_in_at, last_out_at, waiting_since, unread, snoozed_until, closed_at, closed_by, created_by, created_at, updated_at';
  // 0215 (Safwat 5 Dec — the team's numbers): a team's thread names its member (member_id); before the migration the column is not
  // there — the reads fall back to the columns above (memberCols)
  const CONV_COLS = CONV_COLS_0 + ', member_id';
  const MSG_COLS = 'id, conversation_id, kind, text, author, delivery, meta, created_at';
  const SEG_COLS = 'id, name, min_total, min_orders, moods, last_kind, last_from, last_to, ranges, include_unrated, add_ids, remove_ids, created_by, created_at, updated_at';
  // 0195 (Safwat 1 Dec [#5]): a segment's conditions = the customers' shared filters (cs_segments.filters); before the migration the
  // column is not there — the read and the write fall back to the columns above
  const SEG_COLS_F = SEG_COLS + ', filters';
  const segFilters = (v) => { const F = window.IBCustomerFilters; return F && F.compact ? F.compact(v) : {}; }; // the filters in force only ({} = none)
  const CAMP_COLS = 'id, name, segment_id, channel, body, image_path, discount_code, scheduled_at, cap_per_day, min_delay_s, status, size, stats, created_by, created_at, updated_at, template_id'; // template_id: 0063 (phase 13 T1 — the Meta template a wa1 campaign sends)
  // 0285 (Safwat 22 Dec — 2026-12-22-campaign-safety.md): the customers left out by name, «عنده أوردر لسه ما استلموش» and when it last
  // started; before the migration the columns are not there — the read and the write fall back to the ones above
  const CAMP_COLS_S = CAMP_COLS + ', exclude_ids, skip_open_orders, run_from';
  const CHAN_COLS = 'id, name, audience, kind, status, number, cap_per_day, since, last_message_at, updated_at';
  // 0283 (Safwat 22 Dec): what a number does — «تنبيهات» / «رد آلي» / «الاتنين», and 0285 the campaigns; before each the same read without it
  const chanRead = (cl) => { const get = (more) => cl.from('cs_channels').select(CHAN_COLS + more); return get(', uses, campaigns').then((r) => (r.error ? get(', uses').then((r2) => (r2.error ? get('') : r2)) : r)); };
  const NOTE_COLS = 'id, customer_id, text, author, at';
  const RATING_COLS = 'id, customer_id, conversation_id, sat, manners, note, by_user, at';
  const POST_COLS = 'id, platform, caption, permalink, thumb, kind, posted_at'; // decision 19: the post a comment is on
  const CUSTOMER_EDIT = ['name', 'ig', 'city', 'province', 'address', 'address2', 'consent', 'auto_consent', 'source']; // cs.manage
  const CUSTOMER_LIGHT = ['mood', 'tags']; // cs.reply
  const STATUSES = ['جديدة', 'مستنية ردنا', 'مستنية العميل', 'مؤجلة', 'اتحلت'];
  const MOODS = ['سعيد', 'متوسط', 'متضايق'];
  // Safwat 1 Dec [#4] (dec1-requests 1.3): the shown name of «تقييم العميل» (جيد / متوسط / غير جيد) — the saved value stays; a
  // closing line written before the rename («حالة العميل: متضايق») reads with the new words
  const moodLabel = (v) => { const S0 = window.IBSettings; return S0 && S0.statusLabel ? S0.statusLabel('mood', v) : v; };
  const moodWords = (t) => String(t || '').replace(/حالة العميل: (سعيد|متوسط|متضايق)/g, (_, v) => 'تقييم العميل: ' + moodLabel(v));
  const DONE = ['مكتمل']; const DEAD = ['ملغي', 'استرجاع', 'فشل'];
  const DEFAULT_SETTINGS = { routing: 'auto', slaWarn: 10, slaLate: 15, hours: 'السبت – الخميس، 10 ص – 10 م · الجمعة 2 م – 10 م', autoCloseDays: 3, live: { wa: false, campaigns: false } };
  const UNASSIGNED = 'غير معيّنة';
  const DAYS_BACK = 90; const PAGE = 1000; const CHUNK = 200;
  const c = () => (window.IBSupabase && window.IBSupabase.client) || null;
  const quiet = (fn) => { try { return fn(); } catch (e) { return undefined; } };
  const num = (v) => (v == null || v === '' || !Number.isFinite(Number(v)) ? 0 : Number(v));
  const ms = (v) => { const t = v ? Date.parse(v) : NaN; return Number.isFinite(t) ? t : null; };
  const perm = (key) => (window.IBDirectory && window.IBDirectory.perm ? window.IBDirectory.perm(key) : 'N');
  const me = () => (window.IBDirectory && window.IBDirectory.me ? window.IBDirectory.me() : null);
  const myUid = () => { const s = window.IBAuth && window.IBAuth.session && window.IBAuth.session(); return (s && s.user && s.user.id) || null; };
  const can = () => ({ view: perm('cs.view'), reply: perm('cs.reply') === 'F', manage: perm('cs.manage') === 'F', phone: perm('sensitive.customer_phone') === 'F', orders: perm('orders.view') !== 'N', admin: !!(me() && me().role_id === 'admin') });
  const reasonOf = (err) => { const code = String((err && err.code) || ''); return code === '42501' ? 'forbidden' : code === 'P0002' ? 'notfound' : /^2[23]/.test(code) ? 'invalid' : 'network'; };
  const fail = (err) => ({ ok: false, reason: reasonOf(err) });
  // 0215: the threads are read with member_id until the server says the column is missing (the migration not applied yet) — then
  // with the columns before it, for the rest of the session
  let noMember = false;
  const convCols = () => (noMember ? CONV_COLS_0 : CONV_COLS);
  const memberMissing = (e) => !!e && (e.code === '42703' || e.code === 'PGRST204') && /member_id/.test(String(e.message || '') + ' ' + String(e.details || ''));
  // run(cols) → { data, error }, once more with the old columns when member_id is missing (Postgres refuses the whole statement, so
  // nothing was written by the first try)
  async function withCols(run) { const r = await run(convCols()); if (r && r.error && !noMember && memberMissing(r.error)) { noMember = true; return run(convCols()); } return r; }

  let st = 'idle'; let gen = 0; let channel = null; let live = null; let timer = null; let poll = null;
  const DEFAULT_AUTO = { live: false, hours: { from: 9, to: 22 }, delayMin: 20, delayMax: 60, daily: { wa1: 250, wa2: 150 }, afterHoursText: 'شكرًا لرسالتك 🙏 مواعيد الرد من 9 ص لـ 10 م — هنرد عليك أول ما نفتح.', cart: { afterMin: 60 } };
  const data = { customers: [], convs: [], segments: [], campaigns: [], channels: {}, settings: Object.assign({}, DEFAULT_SETTINGS), templates: [], quick: [], rules: [], auto: Object.assign({}, DEFAULT_AUTO) };
  let rawCs = {}; // the settings row «cs» as read — the two forms that write it keep each other's keys
  const emit = (detail) => quiet(() => document.dispatchEvent(new CustomEvent('ib:cs', { detail: detail || {} })));

  // ---------- names ----------
  const members = () => (window.IBDirectory && window.IBDirectory.members ? window.IBDirectory.members() : []) || [];
  const nameOf = (uid) => { if (!uid) return ''; const m = members().find((x) => x.uid === uid); return m ? m.name : '—'; };
  const memberName = (uid) => { const m = uid ? members().find((x) => x.uid === uid) : null; return m ? m.name : ''; }; // 0215: a team's thread by its member
  const vendorName = (id) => { const V = window.IBVendors; const v = V && V.store && V.store.get ? quiet(() => V.store.get(id)) : null; return v ? v.name : ''; };
  // the agents of the inbox: the active members of the customer-service roles; online = the member has the system open now (phase 12 T5:
  // IBPresence, the Realtime presence channel) — before the channel is live, or without a socket, every active member counts
  const AGENT_ROLES = ['أدمن', 'خدمة العملاء', 'عمليات', 'متابعة المبتكرين', 'متابعة الموردين']; // the role's seeded name is still «الموردين» (0003)
  // 2026-12-26-dashboard-roles-tiles.md decision 2: the agents by their role's id — the teams carry new names on the live system (0128:
  // «الإدارة», «العمليات والشحن» …); a member read without an id (an old copy) falls back to the names above
  const AGENT_IDS = ['admin', 'cs', 'ops', 'vendors_followup'];
  const isAgent = (m) => (m.roleId ? AGENT_IDS.includes(m.roleId) : AGENT_ROLES.includes(m.role));
  const onlineOf = (uid) => { const P = window.IBPresence; return !(P && P.ready && P.ready()) || P.isOnline(uid); };
  const agents = () => members().filter((m) => m.status === 'active' && isAgent(m)).map((m) => ({ id: m.uid, code: m.id, name: m.name, role: m.role, online: onlineOf(m.uid) }));

  // ---------- labels (the page shows them as the prototype did) ----------
  const pad = (n) => String(n).padStart(2, '0');
  const dayKey = (t) => { const d = new Date(t); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  const AR_MON = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  function clock(t) { const d = new Date(t); const h = d.getHours(); const h12 = h % 12 || 12; return h12 + ':' + pad(d.getMinutes()) + (h < 12 ? ' ص' : ' م'); }
  // «10:42 ص» today, «أمس», else «18 أكتوبر»
  function timeLabel(t, now) {
    if (t == null) return '';
    const N = now == null ? Date.now() : now; const k = dayKey(t);
    if (k === dayKey(N)) return clock(t);
    if (k === dayKey(N - 864e5)) return 'أمس';
    const d = new Date(t); return d.getDate() + ' ' + AR_MON[d.getMonth()];
  }
  const dayLabel = (t, now) => { const N = now == null ? Date.now() : now; const k = dayKey(t); return k === dayKey(N) ? 'اليوم' : k === dayKey(N - 864e5) ? 'أمس' : new Date(t).getDate() + ' ' + AR_MON[new Date(t).getMonth()]; };
  // the messages with a { t: 'day' } row before each new day (pure; the page renders it like the prototype's separators)
  function withDays(msgs, now) {
    const out = []; let last = null;
    (msgs || []).forEach((m) => { const k = m.at ? dayKey(m.at) : null; if (k && k !== last) { out.push({ t: 'day', text: dayLabel(m.at, now) }); last = k; } out.push(m); });
    return out;
  }
  const daysSince = (iso, now) => { const t = ms(iso); return t == null ? null : Math.max(0, Math.floor(((now == null ? Date.now() : now) - t) / 864e5)); };

  // ---------- rows → the prototype's shapes (pure but for the name lookups) ----------
  function orderTuple(o, now) {
    const st = String(o.status || ''); const kind = DONE.includes(st) ? 'Completed' : DEAD.includes(st) ? 'Cancelled' : 'Processing';
    const d = daysSince(o.placed_at, now); const flag = kind !== 'Processing' ? null : d != null && d >= 11 ? 'Late' : d != null && d >= 9 ? 'AtRisk' : 'OnTime';
    const when = o.placed_at ? new Date(o.placed_at) : null;
    return [String(o.id), kind, num(o.total).toLocaleString('en-US') + ' ج.م' + (when ? ' · ' + when.getDate() + ' ' + AR_MON[when.getMonth()] : ''), flag];
  }
  function toCustomer(r, now) {
    return { id: r.id, name: r.name || '', phone: r.phone || '', ig: r.ig || '', city: r.city || '', province: r.province || '', provinceName: provinceName(r.province), address: r.address || '', address2: r.address2 || '',
      mood: r.mood || null, tags: Array.isArray(r.tags) ? r.tags.slice() : [], consent: r.consent !== false, autoConsent: r.auto_consent !== false, source: r.source || '', createdFrom: r.created_from || 'manual',
      blocked: !!r.blocked_at, since: r.created_at || '', orders: num(r.orders), total: num(r.total), lastOrderAt: r.last_order_at || null, lastOrderDays: daysSince(r.last_order_at, now),
      refused: num(r.refused), returned: num(r.returned), openComplaints: num(r.open_complaints), lateOpen: num(r.late_open), conversations: num(r.conversations), lastActive: r.last_active_at || r.created_at || '',
      ratingSat: r.rating_sat == null ? null : Number(r.rating_sat), ratingManners: r.rating_manners == null ? null : Number(r.rating_manners), ratingCount: num(r.rating_count),
      manualRating: r.override_stars == null ? null : Number(r.override_stars), ratingReason: r.override_reason || '',
      orderList: (Array.isArray(r.order_list) ? r.order_list : []).map((o) => orderTuple(o, now)), channels: [], notes: [], ratings: [] };
  }
  // 0199 (Safwat 2 Dec — his drawing of the customers' element): what a customer's orders say of him — how he paid, how they were
  // confirmed and where they came from — by cs_customers_more() (it needs orders.view). Before the migration (or when the read fails)
  // the three stay unknown (undefined): the columns show «—» and «الموقع» is «he came from an order», as it was
  const strs = (v) => (Array.isArray(v) ? v.map(String) : []);
  const moreOf = (res) => { if (!res || res.error || !Array.isArray(res.data)) return null; const m = new Map(); res.data.forEach((r) => { if (r && r.id) m.set(r.id, r); }); return m; };
  const withMore = (cu, m) => { if (!m) return cu; const r = m.get(cu.id) || {}; cu.payments = strs(r.payments); cu.confirms = strs(r.confirms); cu.sources = strs(r.sources); return cu; };
  const readMore = (cl) => rpcPages(cl, 'cs_customers_more').catch(() => null);
  // 0284 (Safwat 22 Dec — «نسبة نجاح استلام العميل من بوسطة … تحت التقييم»; docs/superpowers/plans/2026-12-22-bosta-rate.md): the customers'
  // latest Bosta success rate (cs_customers_bosta() — cs.view; the rate, never the phone). cu.brate: { rate, state, trend, at } = read, null =
  // never asked (the panel asks once — bostaRate), undefined = unknown (the read failed or the migration is not there): nothing shown or asked
  const readBosta = (cl) => rpcPages(cl, 'cs_customers_bosta').catch(() => null);
  const bostaOf = (res) => { if (!res || res.error || !Array.isArray(res.data)) return null; const m = new Map(); res.data.forEach((r) => { if (r && r.id) m.set(r.id, { rate: r.rate == null ? null : Number(r.rate), state: r.state || null, trend: r.trend || null, at: r.at || null }); }); return m; };
  // the answers this visit got (bostaRate): a light reload builds the customers again from the list read up to SIDE_MS ago (side), which
  // has not got them yet — the server's own read wins when it has the customer, else the visit's answer (CI 22 Dec: the cell went back to
  // «بنسأل بوسطة…» 10 seconds after the answer, and stayed — the ask is once a visit)
  const rateGot = new Map();
  const withBosta = (cu, m) => { const got = rateGot.get(cu.id); if (m) cu.brate = m.get(cu.id) || got || null; else if (got) cu.brate = got; return cu; };
  // Safwat 2 Dec (the customer's address in the register): cs_customers.province is the governorate as the website kept it — its
  // code (EG-01) on most rows — so its name is read from woo_states (0010: any signed-in member reads it; the names the orders page
  // shows). A code the list has no name for, a name typed by hand and an unreadable list all show as they are
  let states = new Map();
  const statesOf = (res) => { if (!res || res.error || !Array.isArray(res.data)) return null; const m = new Map(); res.data.forEach((r) => { const k = String((r && r.code) || '').trim(); const n = String((r && r.name) || '').trim(); if (k && n) m.set(k, n); }); return m; };
  const readStates = (cl) => Promise.resolve(cl.from('woo_states').select('code, name')).catch(() => null);
  const provinceName = (p) => { const k = String(p || '').trim(); return states.get(k) || k; };
  const toNote = (r) => ({ id: r.id, customerId: r.customer_id, author: nameOf(r.author), time: timeLabel(ms(r.at)), at: r.at || '', text: r.text || '' });
  const toRating = (r) => ({ id: r.id, customerId: r.customer_id, chat: r.conversation_id || null, order: '', at: (r.at || '').slice(0, 10), by: nameOf(r.by_user), sat: num(r.sat), manners: num(r.manners), note: r.note || '' });
  const MEDIA_DAYS = 3; // = cs_media_keep_days() (0234)
  function toMessage(r) {
    const meta = r.meta && typeof r.meta === 'object' ? r.meta : {}; const t = ms(r.created_at);
    // an incoming file past its days (0234 — Safwat 7 Dec «3 ايام»): the server removed it and marked the message; its «[صورة]» reads
    // as what happened, not as a file still on its way
    const gone = r.kind === 'in' && meta.media_gone === true && typeof meta.hd_path !== 'string' ? /^\s*\[([^\]\n]{1,30})\]\s*$/.exec(r.text || '') : null;
    const out = { id: r.id, convId: r.conversation_id, t: r.kind, text: r.kind === 'event' ? moodWords(r.text) : gone ? gone[1] + ' — الملف اتمسح (ملفات الشات بتتحفظ ' + MEDIA_DAYS + ' أيام)' : r.text || '', time: clock(t == null ? Date.now() : t), at: r.created_at || '', author: r.kind === 'in' ? '' : nameOf(r.author), delivery: r.delivery || null, tpl: meta.tpl || null, campaign: typeof meta.campaign_id === 'string' ? meta.campaign_id : null, // 0285: «رسالة حملة» on its bubble
      // phase 13 T3: our attachment (meta.media), a customer's media on WhatsApp (meta.media_id → media_url), Messenger / Instagram attachments (meta.attachments)
      media: meta.media && typeof meta.media === 'object' && typeof meta.media.path === 'string' ? { path: meta.media.path, type: String(meta.media.type || ''), name: String(meta.media.name || ''), size: num(meta.media.size) } : null,
      // an incoming file kept on the server (a QR number's from the bridge, a Meta number's after its first fetch): inbound/<this message>.<ext>
      // — its HD copy when WhatsApp sent one after it (inbound/<this message>.hd.<ext>, 7 Dec: the light file stays beside it)
      inMedia: r.kind !== 'in' ? null
        : typeof meta.hd_path === 'string' && meta.hd_path.indexOf('inbound/' + r.id + '.hd.') === 0 && /^inbound\/[0-9a-f-]{36}\.hd\.[a-z0-9]{1,5}$/.test(meta.hd_path) ? { path: meta.hd_path, type: String(meta.hd_mime || meta.mime || '') }
        : typeof meta.media_path === 'string' && meta.media_path.indexOf('inbound/' + r.id + '.') === 0 && /^inbound\/[0-9a-f-]{36}\.[a-z0-9]{1,5}$/.test(meta.media_path) ? { path: meta.media_path, type: String(meta.mime || '') } : null,
      mime: typeof meta.mime === 'string' ? meta.mime.split(';')[0].trim().toLowerCase() : '',
      // an incoming message that is a file (a QR number's: its row lands first, its file seconds later — the page holds it back
      // until the file is there, Safwat 7 Dec); never a row of the old chats
      fileKind: r.kind === 'in' && meta.history !== true && meta.media_gone !== true && typeof meta.media_path !== 'string' && ['image', 'audio', 'video', 'sticker', 'document'].indexOf(meta.kind) >= 0 ? meta.kind : null,
      mediaId: typeof meta.media_id === 'string' ? meta.media_id : null, attachments: Array.isArray(meta.attachments) ? meta.attachments.filter((a) => a && typeof a === 'object').map((a) => ({ type: String(a.type || 'file'), url: typeof a.url === 'string' && /^https:\/\//.test(a.url) ? a.url : null })) : [] };
    // deleting a message (0272 — Safwat 19 Dec, docs/superpowers/plans/2026-12-19-chat-delete.md): an ask «مسح لدى الجميع» as the
    // server keeps it on the row's meta («queued» till the bridge answers, «failed» with its code), and the mark of a message the
    // person deleted himself — it stays in the chat, by Safwat's answer
    out.revoke = (r.kind === 'out' || r.kind === 'auto') && (meta.revoke === 'queued' || meta.revoke === 'failed') ? meta.revoke : null;
    out.revokeAt = out.revoke && typeof meta.revoke_at === 'string' ? meta.revoke_at : '';
    out.revokeError = out.revoke === 'failed' ? String(meta.revoke_error || '').replace(/[^\w:.-]/g, '').slice(0, 60) : '';
    out.revoked = r.kind === 'in' && meta.revoked === 'them';
    return out;
  }
  // decision 19: the posts of the comments conversations (cs_posts), kept across reloads; a comments conversation's external_id is
  // «<post id>:<commenter>», so its post is the prefix
  const posts = new Map();
  const toPost = (r) => ({ id: r.id, platform: r.platform, caption: r.caption || '', permalink: /^https:\/\//.test(r.permalink || '') ? r.permalink : null, thumb: /^https:\/\//.test(r.thumb || '') ? r.thumb : null, kind: r.kind || '', postedAt: r.posted_at || null });
  const postIdOf = (r) => (r.seg === 'comments' && typeof r.external_id === 'string' && r.external_id.includes(':') ? r.external_id.split(':')[0] : null);
  async function fetchPosts(ids, g) {
    const want = [...new Set(ids.filter(Boolean))]; if (!want.length) return;
    try { (await inChunks('cs_posts', POST_COLS, 'id', want, g)).forEach((r) => posts.set(r.id, toPost(r))); } catch (e) { if (e && e.message === 'stale') throw e; /* no card: the conversation still shows */ }
  }
  // 29 Nov (Safwat — the comments of the last 30 days): a comments thread's times are its comments' own (Meta's) — a comment the deep
  // read brings in days after it was written is not «now»: the last comment / reply → the list's time and lastAt (the «newest» sort),
  // the customer's first comment after our last reply that went → how long it waits. A thread with no comment of its customer among
  // the messages at hand (a row read alone — patchConv — or its messages not loaded) waits from the server's waiting_since, as before.
  // The messages are the table's rows or the page's (toMessage: t / at)
  function commentTimes(msgs, status, N, ws) {
    const list = msgs || []; let last = null; let lastOut = -1; let hasIn = false;
    const kindOf = (m) => m.kind || m.t; const atOf = (m) => ms(m.created_at || m.at);
    list.forEach((m, i) => { const k = kindOf(m); if (k !== 'in' && k !== 'out' && k !== 'auto') return; if (k === 'in') hasIn = true; const t = atOf(m); if (t != null && (last == null || t > last)) last = t; if (k !== 'in' && m.delivery !== 'failed') lastOut = i; });
    const first = list.find((m, i) => i > lastOut && kindOf(m) === 'in'); const since = first ? atOf(first) : hasIn ? null : ws;
    return { last, waiting: status !== 'اتحلت' && since != null ? Math.max(0, Math.floor((N - since) / 60000)) : 0 };
  }
  // shown: the page's messages of the thread when the row comes alone (patchConv) — its times stay its comments'
  // a WhatsApp chat by a hidden id (cs-wa keeps it as «lid:<digits>» — the person's phone never reaches a linked device): the page
  // shows «رقم مخفي» beside his WhatsApp name, never the id
  const HIDDEN_LABEL = 'رقم مخفي';
  const hiddenExt = (v) => typeof v === 'string' && /^lid:\d{5,20}$/.test(v);
  function toConv(r, msgs, now, shown) {
    const N = now == null ? Date.now() : now; const ws = ms(r.waiting_since); const postId = postIdOf(r);
    const ct = r.seg === 'comments' ? commentTimes(msgs && msgs.length ? msgs : shown || [], r.status, N, ws) : null;
    const last = (ct && ct.last) || ms(r.updated_at) || ms(r.created_at);
    return { id: r.id, seg: r.seg, platform: r.platform, channel: r.channel, who: r.seg === 'vendors' ? r.vendor_id : r.seg === 'team' ? null : r.customer_id, member: r.seg === 'team' ? r.member_id || null : null, handle: r.handle || null, externalId: hiddenExt(r.external_id) ? HIDDEN_LABEL : r.external_id || null, hiddenId: hiddenExt(r.external_id), postId, post: postId ? posts.get(postId) || null : null,
      status: r.status, assigneeUid: r.assignee || null, assignee: r.assignee ? nameOf(r.assignee) : UNASSIGNED, outcome: r.outcome || null, tags: Array.isArray(r.tags) ? r.tags.slice() : [],
      lastIn: ms(r.last_in_at), lastOut: ms(r.last_out_at), waiting: ct ? ct.waiting : ws == null || r.status === 'اتحلت' ? 0 : Math.max(0, Math.floor((N - ws) / 60000)), unread: num(r.unread),
      snoozedUntil: r.snoozed_until || null, closedAt: r.closed_at || null, closedBy: r.closed_by || null, createdAt: r.created_at || '', updatedAt: r.updated_at || r.created_at || '',
      lastAt: ct && ct.last ? new Date(ct.last).toISOString() : r.updated_at || r.created_at || '', time: timeLabel(last, N), msgs: (msgs || []).map(toMessage) };
  }
  const toSegment = (r) => ({ id: r.id, name: r.name || '', minTotal: r.min_total == null ? '' : Number(r.min_total), minOrders: r.min_orders == null ? '' : Number(r.min_orders), moods: Array.isArray(r.moods) ? r.moods.slice() : [],
    last: r.last_kind || '', lastFrom: r.last_from || '', lastTo: r.last_to || '', ranges: r.ranges && typeof r.ranges === 'object' ? r.ranges : {}, includeUnrated: !!r.include_unrated,
    add: Array.isArray(r.add_ids) ? r.add_ids.slice() : [], remove: Array.isArray(r.remove_ids) ? r.remove_ids.slice() : [], filters: segFilters(r.filters) });
  const numOrNull = (v) => (v === '' || v == null || !Number.isFinite(Number(v)) ? null : Number(v));
  const segColumns = (s) => ({ name: String(s.name || '').trim(), min_total: numOrNull(s.minTotal), min_orders: numOrNull(s.minOrders), moods: Array.isArray(s.moods) ? s.moods.filter((m) => MOODS.includes(m)) : [],
    last_kind: s.last || null, last_from: s.last === 'range' && s.lastFrom ? s.lastFrom : null, last_to: s.last === 'range' && s.lastTo ? s.lastTo : null, ranges: s.ranges && typeof s.ranges === 'object' ? s.ranges : {},
    include_unrated: !!s.includeUnrated, add_ids: Array.isArray(s.add) ? s.add : [], remove_ids: Array.isArray(s.remove) ? s.remove : [] });
  // the shared filters as the column keeps them: the filters in force only (an empty one is not written)
  const segFilterCols = (s) => { const f = segFilters(s && s.filters); const out = {}; Object.keys(f).forEach((k) => { if (Array.isArray(f[k]) && f[k].length) out[k] = f[k]; }); return out; };
  const noColumn = (e) => !!e && (e.code === '42703' || e.code === 'PGRST204' || /filters/.test(String(e.message || '')));
  // before 0199 the column's check knows only the shapes kept before the drawing of 2 Dec. The same conditions are written in those
  // shapes when they say the same thing — «تقييم العميل», «الحالة», the stars one by one, the channels it knew (ماسنجر for فيسبوك),
  // «عدد الأوردرات» (more than 1 = from 2, less than 6 = to 5) and «إجمالي الشراء أكبر من» — and read back as the new ones
  // (IBCustomerFilters.clean); a condition they cannot say (the payment, the confirmation, the days, «أصغر من» on the money …) → null
  function legacyFilters(fl) {
    const OLD_CHAN = { facebook: 'messenger', whatsapp: 'whatsapp', instagram: 'instagram', tiktok: 'tiktok', site: 'site' }; const out = {};
    const op = (l, o) => { const x = l.find((v) => String(v).indexOf(o + ':') === 0); return x == null ? '' : String(x).slice(o.length + 1); };
    for (const k of Object.keys(fl || {})) { const v = Array.isArray(fl[k]) ? fl[k] : [];
      if (k === 'moods' || k === 'stages') out[k] = v;
      else if (k === 'stars') { if (v.some((x) => !/^[1-5]$/.test(String(x)))) return null; out[k] = v; }
      else if (k === 'chans') { if (v.some((x) => !OLD_CHAN[x])) return null; out[k] = v.map((x) => OLD_CHAN[x]); }
      else if (k === 'orders') { const gt = op(v, 'gt'); const lt = op(v, 'lt'); if (lt !== '' && Number(lt) < 1) return null; out[k] = [gt === '' ? '' : String(Number(gt) + 1), lt === '' ? '' : String(Number(lt) - 1)]; }
      else if (k === 'total') { const gt = op(v, 'gt'); if (op(v, 'lt') !== '' || gt === '') return null; out[k] = [gt]; }
      else return null; }
    return out;
  }
  const campRead = async (cl) => { const get = (cols) => cl.from('cs_campaigns').select(cols).order('created_at', { ascending: false }); const r = await get(CAMP_COLS_S); return r.error && noColumn(r.error) ? get(CAMP_COLS) : r; };
  const readSegments = async (cl) => { const r = await cl.from('cs_segments').select(SEG_COLS_F).order('name'); return r.error && noColumn(r.error) ? cl.from('cs_segments').select(SEG_COLS).order('name') : r; };
  function toCampaign(r, segs, chans, now) {
    const stats = r.stats && typeof r.stats === 'object' ? r.stats : {}; const seg = (segs || []).find((s) => s.id === r.segment_id); const ch = chans && chans[r.channel];
    const when = ms(r.scheduled_at);
    const sub = r.status === 'مسودة' ? 'مسودة' + (r.updated_at ? ' — آخر تعديل ' + timeLabel(ms(r.updated_at), now) : '') : r.status === 'مجدولة' && when != null ? 'مجدولة ' + new Date(when).getDate() + ' ' + AR_MON[new Date(when).getMonth()] + ' ' + clock(when) : r.status;
    return { id: r.id, name: r.name || '', segId: r.segment_id || null, seg: seg ? seg.name : '', channel: r.channel, from: ch ? ch.name : r.channel, body: r.body || '', imagePath: r.image_path || null, discountCode: r.discount_code || '', templateId: r.template_id || null,
      scheduledAt: r.scheduled_at || null, capPerDay: num(r.cap_per_day) || 300, minDelayS: num(r.min_delay_s) || 20, status: r.status, size: num(r.size), stats,
      sent: num(stats.sent), delivered: num(stats.delivered), read: num(stats.read), replies: num(stats.replies), orders: num(stats.orders), revenue: num(stats.revenue), sub, createdAt: r.created_at || '', updatedAt: r.updated_at || '',
      // 0285: who it leaves out, and what its figures say besides (passed over, refused, said no, still waiting, why it stopped by itself)
      exclude: Array.isArray(r.exclude_ids) ? r.exclude_ids.slice() : [], skipOpen: r.skip_open_orders !== false, failed: num(stats.failed), optedOut: num(stats.opted_out), skipped: num(stats.skipped), stops: num(stats.stops), queued: num(stats.queued), stopped: typeof stats.stopped === 'string' ? stats.stopped : '' };
  }
  const campColumns = (k) => ({ name: String(k.name || '').trim(), segment_id: k.segId || null, channel: k.channel || 'wa1', body: k.body ? String(k.body) : null, image_path: k.imagePath || null, discount_code: k.discountCode ? String(k.discountCode).trim() : null,
    scheduled_at: k.scheduledAt || null, cap_per_day: num(k.capPerDay) || 300, min_delay_s: num(k.minDelayS) || 20, status: k.status === 'مجدولة' ? 'مجدولة' : k.status === 'متوقفة' ? 'متوقفة' : 'مسودة', size: num(k.size), template_id: k.templateId && /^[0-9a-f-]{36}$/i.test(String(k.templateId)) ? k.templateId : null });
  const campSafe = (k) => ({ exclude_ids: [...new Set((Array.isArray(k.exclude) ? k.exclude : []).filter((x) => /^[0-9a-f-]{36}$/i.test(String(x))))], skip_open_orders: k.skipOpen !== false }); // 0285
  const toChannel = (r, now) => ({ id: r.id, name: r.name || r.id, aud: r.audience || 'customers', kind: r.kind || 'none', status: r.status || 'disconnected', number: r.number || '', cap: num(r.cap_per_day), uses: r.uses === 'alerts' || r.uses === 'auto' || r.uses === 'none' ? r.uses : 'both', campaigns: r.campaigns === true, since: r.since || null,
    last: r.last_message_at ? 'آخر رسالة: ' + timeLabel(ms(r.last_message_at), now) : r.status === 'connected' ? '' : 'مش مربوط', updatedAt: r.updated_at || null });
  function toSettings(d) {
    const x = d && typeof d === 'object' ? d : {};
    const n = (v, def) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : def);
    const l = x.live && typeof x.live === 'object' ? x.live : {}; // decision 24: WhatsApp / the campaigns' sending stay «soon» until the owner opens them
    return { routing: x.routing === 'manual' ? 'manual' : 'auto', slaWarn: n(x.sla_warn, DEFAULT_SETTINGS.slaWarn), slaLate: n(x.sla_late, DEFAULT_SETTINGS.slaLate), hours: typeof x.hours === 'string' && x.hours ? x.hours : DEFAULT_SETTINGS.hours, autoCloseDays: n(x.auto_close_days, DEFAULT_SETTINGS.autoCloseDays), live: { wa: l.wa === true, campaigns: l.campaigns === true } };
  }

  // ---------- load ----------
  const stale = (g) => { if (g !== gen) throw new Error('stale'); };
  async function pages(build, g) {
    const rows = [];
    for (let from = 0; ; from += PAGE) {
      if (from) stale(g);
      const { data: d, error } = await build().range(from, from + PAGE - 1);
      if (error) throw error;
      rows.push(...(d || []));
      if (!d || d.length < PAGE) break;
    }
    return rows;
  }
  // the threads of the last DAYS_BACK days and every open one (member_id when the server has it — 0215)
  async function convsRead(cl, sinceIso, g) {
    const read = () => pages(() => cl.from('cs_conversations').select(convCols()).or('status.neq.اتحلت,updated_at.gte.' + sinceIso).order('updated_at', { ascending: false }), g);
    try { return await read(); } catch (e) { if (!noMember && memberMissing(e)) { noMember = true; return read(); } throw e; }
  }
  // the customers' two lists (cs_customers_list / cs_customers_more) a page at a time: the API stops a function's answer at 1000
  // rows (Safwat 2 Dec — 1716 customers: the ones past the first 1000, the newest WhatsApp ones among them, showed as «عميل»)
  async function rpcPages(cl, fn) {
    const rows = [];
    for (let from = 0; ; from += PAGE) {
      const res = await cl.rpc(fn).order('id').range(from, from + PAGE - 1);
      if (!res || res.error) return { data: null, error: res ? res.error : { message: 'no answer' } };
      const d = Array.isArray(res.data) ? res.data : []; rows.push(...d);
      if (d.length < PAGE) break;
    }
    return { data: rows, error: null };
  }
  // a page at a time inside each chunk too (Safwat 19 Dec — «الشات مبيظهرش فيه الكلام المكتوب قبل كده»): the API stops at 1000
  // rows, and 200 threads hold more messages than that — the newest ones were cut and a thread opened empty. The order gets `id`
  // after it so the pages never skip or repeat a row
  async function inChunks(table, cols, col, ids, g, order) {
    const out = [];
    for (let i = 0; i < ids.length; i += CHUNK) {
      stale(g);
      const part = ids.slice(i, i + CHUNK);
      out.push(...await pages(() => { const q = c().from(table).select(cols).in(col, part); return order ? q.order(order).order('id') : q.order('id'); }, g));
    }
    return out;
  }
  // the customers' extra rows (notes / team ratings) and the platforms of their conversations are hung on them here
  function attach(customers, notes, ratings, convs) {
    const byId = new Map(customers.map((cu) => [cu.id, cu]));
    customers.forEach((cu) => { cu.notes = []; cu.ratings = []; cu.channels = []; });
    (notes || []).forEach((r) => { const cu = byId.get(r.customer_id); if (cu) cu.notes.push(toNote(r)); });
    (ratings || []).forEach((r) => { const cu = byId.get(r.customer_id); if (cu) cu.ratings.push(toRating(r)); });
    (convs || []).forEach((v) => { if (v.seg === 'vendors' || v.seg === 'team' || !v.who) return; const cu = byId.get(v.who); if (cu && !cu.channels.includes(v.platform)) cu.channels.push(v.platform); });
    customers.forEach((cu) => { cu.notes.sort((a, b) => (a.at < b.at ? 1 : -1)); cu.ratings.sort((a, b) => (a.at < b.at ? 1 : -1)); });
  }
  // The light reload (6 Dec — the evening the database choked: every message and every «delivered / read» receipt made every open
  // page read EVERY customer (two functions a page at a time), every note, rating, segment, campaign, template … and the messages
  // of every thread of 90 days again; a few pages doing that a few times a minute were more than the small database has). A live
  // signal is about the conversations and their messages, so `load({ light: true })` — the live line, the 10-second check — reads
  // the conversations, the numbers, and the messages of the threads that moved only:
  //   · the customers' side (the lists, notes, ratings, segments, campaigns, templates, replies, rules, the settings) stays as the
  //     last full load read it, for SIDE_MS; a customer no list has yet (a new chat), or a write of this page itself (log() — its
  //     own change must show), ends that and the next reload is a full one;
  //   · a thread's messages are read again when the thread changed (updated_at), was active lately (a picture's bytes, a hidden
  //     comment — changes that do not stamp the thread), or has a message of ours still waiting for its receipt; the others keep
  //     the rows of the last read. A full load (the sign-in, every SIDE_MS at the next signal) reads everything as before.
  // usage plan decision 27 (24 Dec): the side is nearly still — 9 days of the live project wrote no note, no rating, no campaign,
  // template, reply or rule and 3 segments; the customers ≈ 50 writes a day, a new one coming by «a customer no list has» above.
  // Read again every 5 minutes at the next signal it was ≈ 1.3K requests and ≈ 4 minutes of the database a day: 30 minutes now
  const SIDE_MS = 30 * 60000; const FRESH_MS = 30 * 60000; const RECEIPT_MS = 48 * 3600e3;
  let side = null; let kept = null; let lastLoadMs = 0;
  const WAITING = ['queued', 'sent', 'delivered'];
  const readAgain = (r, now) => {
    if (!kept || kept.stamp.get(r.id) !== r.updated_at || !kept.msgs.has(r.id)) return true;
    if (now - (Date.parse(r.updated_at || '') || 0) < FRESH_MS) return true;
    return kept.msgs.get(r.id).some((m) => (m.kind === 'out' || m.kind === 'auto') && WAITING.includes(m.delivery) && now - (Date.parse(m.created_at || '') || 0) < RECEIPT_MS);
  };
  const SIDE_CS = 5; const SIDE_AUTO = 9; // where the row «cs» and cs_auto_settings sit in readSide's answer (the hook below puts them back)
  const readSide = (cl, g) => Promise.all([
    rpcPages(cl, 'cs_customers_list'),
    readSegments(cl),
    campRead(cl),
    pages(() => cl.from('cs_customer_notes').select(NOTE_COLS).order('at', { ascending: false }), g),
    pages(() => cl.from('cs_team_ratings').select(RATING_COLS).order('at', { ascending: false }), g),
    cl.from('settings').select('data').eq('section', 'cs').maybeSingle(),
    cl.from('cs_templates').select(TPL_COLS).order('name'), cl.from('cs_quick_replies').select(QUICK_COLS).order('key'), cl.from('cs_auto_rules').select(RULE_COLS).order('created_at'), cl.rpc('cs_auto_settings'),
    readMore(cl), readStates(cl), readBosta(cl),
  ]);
  async function load(opt) {
    const cl = c(); if (!cl) return;
    const g = ++gen; const began = Date.now(); const w = waWrites;
    if (can().view === 'N') { data.customers = []; data.convs = []; data.segments = []; data.campaigns = []; data.channels = {}; side = null; kept = null; st = 'ready'; emit(); return; }
    // a light reload (a live signal, the 10 s check) says nothing when it starts: the page already shows its data, and a redraw
    // here made every signal two redraws of the whole chat (Safwat 7 Dec — «رعشة في الشات»)
    st = 'loading'; if (!(opt && opt.light)) emit();
    try {
      const sinceIso = new Date(Date.now() - DAYS_BACK * 864e5).toISOString();
      let light = !!(opt && opt.light && side && kept && Date.now() - side.at < SIDE_MS);
      const [convRows, chanRows, fresh] = await Promise.all([convsRead(cl, sinceIso, g), chanRead(cl), light ? null : readSide(cl, g)]);
      stale(g);
      let rows = fresh;
      if (light) { // a customer the kept list has not: a new chat — the lists are read again
        const known = new Set(((side.rows[0] && side.rows[0].data) || []).map((r) => r.id));
        if (convRows.some((r) => r.customer_id && !known.has(r.customer_id))) { light = false; rows = await readSide(cl, g); stale(g); } else rows = side.rows;
      }
      const [cu, segRows, campRows, notes, ratings, settingsRow, tplRows, quickRows, ruleRows, autoRow, moreRows, stateRows, bostaRows] = rows;
      const bad = [cu, segRows, campRows, chanRows].find((r) => r.error); if (bad) throw bad.error;
      if (!light) side = { at: Date.now(), rows };
      const now = Date.now(); const byConv = new Map();
      const want = light ? convRows.filter((r) => readAgain(r, now)) : convRows;
      const msgRows = want.length ? await inChunks('cs_messages', MSG_COLS, 'conversation_id', want.map((r) => r.id), g, 'created_at') : [];
      stale(g);
      await fetchPosts(convRows.map(postIdOf), g); stale(g);
      msgRows.forEach((m) => { if (!byConv.has(m.conversation_id)) byConv.set(m.conversation_id, []); byConv.get(m.conversation_id).push(m); });
      if (light) { const read = new Set(want.map((r) => r.id)); convRows.forEach((r) => { if (!read.has(r.id)) byConv.set(r.id, kept.msgs.get(r.id) || []); }); }
      kept = { stamp: new Map(convRows.map((r) => [r.id, r.updated_at])), msgs: new Map(convRows.map((r) => [r.id, byConv.get(r.id) || []])) };
      const more = moreOf(moreRows); const named = statesOf(stateRows); if (named) states = named; // unreadable: the last list stays
      const rates = bostaOf(bostaRows);
      const customers = (cu.data || []).filter((r) => !r.merged_into).map((r) => withBosta(withMore(toCustomer(r, now), more), rates));
      const convs = convRows.map((r) => toConv(r, byConv.get(r.id) || [], now));
      attach(customers, notes, ratings, convs);
      const segments = (segRows.data || []).map(toSegment);
      let channels = {}; (chanRows.data || []).forEach((r) => { channels[r.id] = toChannel(r, now); });
      if (w !== waWrites) channels = data.channels; // a number changed while this was reading: the rows read after the change stay
      data.customers = customers; data.convs = convs; data.segments = segments; data.channels = channels;
      data.campaigns = (campRows.data || []).map((r) => toCampaign(r, segments, channels, now));
      applySettings(settingsRow, autoRow);
      // the auto-reply tables (0058) — an error (not applied yet) leaves them empty, the page keeps working
      data.templates = (tplRows && !tplRows.error && tplRows.data ? tplRows.data : []).map(toTemplate);
      data.quick = (quickRows && !quickRows.error && quickRows.data ? quickRows.data : []).map(toQuick);
      data.rules = (ruleRows && !ruleRows.error && ruleRows.data ? ruleRows.data : []).map((r) => toRule(r, data.templates));
      st = 'ready'; lastLoadMs = Date.now() - began;
    } catch (e) { if (e && e.message === 'stale') return; st = 'error'; side = null; kept = null; }
    emit();
  }
  function clear() { gen += 1; side = null; kept = null; Object.keys(waOut).forEach((k) => delete waOut[k]); Object.assign(waHeld, { states: null, statesAsk: waAsks, cloud: null, cloudAsk: waAsks, at: 0 }); waMark = ''; unsubscribe(); posts.clear(); data.customers = []; data.convs = []; data.segments = []; data.campaigns = []; data.channels = {}; data.settings = Object.assign({}, DEFAULT_SETTINGS); data.templates = []; data.quick = []; data.rules = []; data.auto = Object.assign({}, DEFAULT_AUTO); rawCs = {}; states = new Map(); st = 'idle'; }

  // ---------- lookups ----------
  const customer = (id) => data.customers.find((x) => x.id === id) || null;
  // the name a customer shows by (Safwat 2 Dec — «لو مش متسجل يظهر رقمه بدل كلمة عميل»): the one made for a chat customer whose
  // profile gave no name («عميل واتساب» / «عميل ماسنجر» / «عميل إنستجرام» — cs-whatsapp / cs-channel DEFAULT_NAME) shows his phone
  // (masked as the list hands it without sensitive.customer_phone), else his Instagram, else the word; the stored name stays as it is
  const PLACEHOLDER_NAMES = ['عميل', 'عميل واتساب', 'عميل ماسنجر', 'عميل إنستجرام'];
  const shownName = (cu) => { if (!cu) return 'عميل'; const n = String(cu.name || '').trim(); if (n && !PLACEHOLDER_NAMES.includes(n)) return n; return cu.phone || (cu.ig ? '@' + String(cu.ig).replace(/^@/, '') : '') || n || 'عميل'; };
  const conv = (id) => data.convs.find((x) => x.id === id) || null;
  // (a write of this page itself: the kept lists of the light reload end — its own change must show at the next reload. Not for a
  // write on a thread only — a reply, a note, its status / assignee / tags: every reload reads the conversations and their messages
  // anyway, and dropping the lists made each reply a read of every customer and everything beside — Safwat 7 Dec, decision 5 of
  // docs/superpowers/plans/2026-12-07-cs-chat-steady.md)
  const THREAD_WRITES = ['cs.send', 'cs.note', 'cs.status', 'cs.assign', 'cs.tags', 'cs.share.file'];
  const log = (action, detail, entity, id) => { if (THREAD_WRITES.indexOf(action) < 0) side = null; const L = window.IBActivity; if (L && L.log) quiet(() => L.log(action, detail, { entity, entity_id: id })); };

  // ---------- conversations ----------
  async function refreshConv(id) {
    const cl = c(); const { data: rows, error } = await withCols((cols) => cl.from('cs_conversations').select(cols).eq('id', id));
    if (error || !rows || !rows.length) return null;
    const { data: msgs } = await cl.from('cs_messages').select(MSG_COLS).eq('conversation_id', id).order('created_at');
    const pid = postIdOf(rows[0]); if (pid && !posts.has(pid)) await fetchPosts([pid], gen);
    const v = toConv(rows[0], msgs || [], Date.now());
    const i = data.convs.findIndex((x) => x.id === id); if (i >= 0) data.convs[i] = v; else data.convs.unshift(v);
    return v;
  }
  // a note («note»), an event («event») or an outgoing message («out» — queued; the channel sends it from 6.2) on a conversation
  // tmp: the reply's local row (send) — the server's row takes its place, and a refused row takes it away
  const drop = (convId, tmp) => { if (!tmp) return; const v = conv(convId); const i = v ? v.msgs.indexOf(tmp) : -1; if (i >= 0) { v.msgs.splice(i, 1); emit({ conv: convId }); } };
  async function addMessage(convId, kind, text, meta, tmp) {
    const cl = c(); if (!cl) { drop(convId, tmp); return { ok: false, reason: 'network' }; }
    if (!['out', 'note', 'event'].includes(kind)) { drop(convId, tmp); return { ok: false, reason: 'invalid' }; }
    const t = String(text == null ? '' : text).trim(); if (!t || t.length > 4000) { drop(convId, tmp); return { ok: false, reason: 'invalid' }; }
    try {
      const { data: rows, error } = await cl.from('cs_messages').insert({ conversation_id: convId, kind, text: t, meta: meta && typeof meta === 'object' ? meta : {} }).select(MSG_COLS);
      if (error) { drop(convId, tmp); return fail(error); }
      const m = toMessage((rows || [])[0] || {}); const v = conv(convId);
      if (v) {
        const i = tmp ? v.msgs.indexOf(tmp) : -1;
        if (i >= 0) v.msgs[i] = m; else if (!v.msgs.some((x) => x.id === m.id)) v.msgs.push(m);
        v.updatedAt = m.at; v.time = timeLabel(ms(m.at)); if (kind !== 'note') v.lastAt = m.at; if (kind === 'out') { v.lastOut = ms(m.at); v.waiting = 0; }
      }
      if (kind !== 'event') log(kind === 'out' ? 'cs.send' : 'cs.note', (v ? v.seg + ' · ' + v.platform : '') + (meta && meta.tpl ? ' · ' + meta.tpl : ''), 'cs_conversation', convId);
      emit({ conv: convId }); return { ok: true, msg: m };
    } catch (e) { drop(convId, tmp); return { ok: false, reason: 'network' }; }
  }
  // Deleting messages (Safwat 19 Dec — 0272): scope «system» = gone from the chat for the whole team; «everyone» = an ask the bridge
  // carries out on WhatsApp (our own message on a number linked by QR, inside WhatsApp's window). The server decides each message —
  // cs_messages_delete, the admin's and cs.manage's — and answers { gone, queued, refused: [{ id, why }] }; the thread here follows
  // at once, and the kept rows of the light reload let go of it (the next reload reads it again). The server writes the log's line.
  const MSG_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  async function deleteMessages(convId, ids, scope) {
    const cl = c(); if (!cl) return { ok: false, reason: 'network' };
    const p = can(); if (!(p.manage || p.admin)) return { ok: false, reason: 'forbidden' };
    const list = [...new Set((Array.isArray(ids) ? ids : []).map(String))].filter((x) => MSG_ID.test(x));
    if (!list.length || list.length > 50) return { ok: false, reason: 'invalid' };
    try {
      const { data: out, error } = await cl.rpc('cs_messages_delete', { p_ids: list, p_scope: scope === 'everyone' ? 'everyone' : 'system' });
      if (error) return error.code === 'PGRST202' || error.code === '42883' ? { ok: false, reason: 'not_ready' } : fail(error); // before 0272
      const arr = (v) => (Array.isArray(v) ? v : []);
      const gone = new Set(arr(out && out.gone).map(String)); const queued = new Set(arr(out && out.queued).map(String));
      const v = conv(convId);
      if (v) {
        v.msgs = v.msgs.filter((m) => !gone.has(String(m.id)));
        v.msgs.forEach((m) => { if (queued.has(String(m.id))) { m.revoke = 'queued'; m.revokeAt = new Date().toISOString(); m.revokeError = ''; } });
      }
      if (kept) kept.stamp.delete(convId);
      emit({ conv: convId });
      return { ok: true, gone: [...gone], queued: [...queued], refused: arr(out && out.refused).filter((x) => x && typeof x === 'object').map((x) => ({ id: String(x.id || ''), why: String(x.why || '') })) };
    } catch (e) { return { ok: false, reason: 'network' }; }
  }
  // an outgoing message: the queued row, then — on a connected Meta channel (6.2) — cs-channel sends it and the row's delivery follows.
  // The owner 29 Nov («مجرد ما ادوس ارسال او enter الرسالة تظهر في الشات و التحميل يبقي في الخلفية مشفهوش» —
  // docs/superpowers/plans/2026-11-29-cs-send.md decision 2): the reply shows in the chat the moment it is sent — a local row until the
  // server's takes its place — and one conversation's replies go out one after the other, in the order sent (sendQ)
  const sendQ = {}; let tmpSeq = 0;
  function send(convId, text, opts) {
    const t = String(text == null ? '' : text).trim(); const v0 = conv(convId); const at = Date.now();
    const tmp = v0 && t && t.length <= 4000 ? { id: 'tmp-' + (tmpSeq += 1), convId, t: 'out', text: t, time: clock(at), at: new Date(at).toISOString(), author: nameOf(myUid()), delivery: 'queued', tpl: (opts && opts.tpl) || null, media: null, mediaId: null, attachments: [], pending: true } : null;
    if (tmp) { v0.msgs.push(tmp); emit({ conv: convId }); }
    const go = async () => {
      try {
        const r = await addMessage(convId, 'out', t, opts && opts.tpl ? { tpl: opts.tpl } : {}, tmp);
        if (!r.ok) return r;
        const v = conv(convId);
        if (!v || !metaChannel(v) || !metaConnected(v)) return r;
        return await deliverMeta(r.msg, 'send');
      } catch (e) { drop(convId, tmp); return { ok: false, reason: 'network' }; }
    };
    // one line per conversation; a bulk reply (29 Nov) shares one line (opts.queue) so its replies leave one after the other
    const key = opts && typeof opts.queue === 'string' && opts.queue ? 'q:' + opts.queue : convId;
    const p = (sendQ[key] || Promise.resolve()).then(go, go);
    sendQ[key] = p;
    return p;
  }
  const note = (convId, text) => addMessage(convId, 'note', text);
  const event = (convId, text) => addMessage(convId, 'event', text);
  async function patchConv(convId, patch, action, detail) {
    const cl = c(); if (!cl) return { ok: false, reason: 'network' };
    try {
      const { data: rows, error } = await withCols((cols) => cl.from('cs_conversations').update(patch).eq('id', convId).select(cols));
      if (error) return fail(error);
      if (!rows || !rows.length) return { ok: false, reason: 'forbidden' };
      const old = conv(convId); const v = toConv(rows[0], [], Date.now(), old ? old.msgs : null); v.msgs = old ? old.msgs : []; // the loaded messages stay
      const i = data.convs.findIndex((x) => x.id === convId); if (i >= 0) data.convs[i] = v; else data.convs.unshift(v);
      if (action) log(action, detail, 'cs_conversation', convId);
      emit({ conv: convId }); return { ok: true, conv: v };
    } catch (e) { return { ok: false, reason: 'network' }; }
  }
  const setStatus = (convId, status) => (STATUSES.includes(status) ? patchConv(convId, { status }, 'cs.status', status) : Promise.resolve({ ok: false, reason: 'invalid' }));
  const assign = (convId, uid) => patchConv(convId, { assignee: uid || null }, 'cs.assign', uid ? nameOf(uid) : UNASSIGNED);
  const setConvTags = (convId, tags) => patchConv(convId, { tags: Array.isArray(tags) ? tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 20) : [] }, 'cs.tags', String((tags || []).length));
  const snooze = (convId, untilIso) => patchConv(convId, { status: 'مؤجلة', snoozed_until: untilIso || null }, 'cs.status', 'مؤجلة');
  const setUnread = (convId, n) => patchConv(convId, { unread: Math.max(0, num(n)) }, null);
  // «رسالة جديدة» to any WhatsApp number (0220 — Safwat 5 Dec «ابعت لاي رقم مش شرط اللي مسجله بس زي الواتساب العادي»;
  // docs/superpowers/plans/2026-12-05-wa-any-number.md): the thread of a phone the member types, on a number linked by QR — the
  // server finds whose number it is (the maker / the customer / the member, else the number's own thread — no customer is made
  // here) and gives the thread the person's own reply lands in. Nothing is sent here.
  const typedPhone = (v) => { const d = String(v == null ? '' : v).replace(/[٠-٩]/g, (ch) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(ch))).replace(/[۰-۹]/g, (ch) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(ch))); const CS = window.IbtekrCS; return CS && CS.normPhone ? CS.normPhone(d) : d.replace(/\D/g, ''); };
  const phoneOk = (v) => /^(01[0125]\d{8}|[1-9]\d{7,14})$/.test(typedPhone(v));
  const OPEN_NUMBER_WHY = { 'invalid: phone': 'اكتب الرقم صح — موبايل مصري 01xxxxxxxxx أو رقم دولي بكود البلد', 'invalid: channel': 'الإرسال لرقم جديد من الأرقام المربوطة بالـ QR بس', 'invalid: assigned': 'الرقم ده له محادثة مع عضو تاني في الفريق', 'invalid: limit': 'وصلت لحد 50 رقم جديد في اليوم — ده لحماية الرقم من الحظر. كمّل بكرة' };
  async function openNumber(channelId, phone) {
    const cl = c(); if (!cl) return { ok: false, reason: 'network' };
    if (!can().reply) return { ok: false, reason: 'forbidden' };
    const ch = data.channels[channelId];
    if (!ch || ch.kind !== 'qr') return { ok: false, reason: 'invalid', field: 'channel', message: OPEN_NUMBER_WHY['invalid: channel'] };
    if (ch.aud === 'team' && !can().admin) return { ok: false, reason: 'forbidden' };
    if (!phoneOk(phone)) return { ok: false, reason: 'invalid', field: 'phone', message: OPEN_NUMBER_WHY['invalid: phone'] };
    try {
      const { data: id, error } = await cl.rpc('cs_conv_open_number', { p_channel: channelId, p_phone: typedPhone(phone) });
      if (error) { const why = OPEN_NUMBER_WHY[String(error.message || '').trim()]; return why ? { ok: false, reason: 'invalid', message: why } : fail(error); }
      const v = id ? await refreshConv(String(id)) : null; if (!v) return { ok: false, reason: 'forbidden' };
      log('cs.open', v.seg + ' · ' + v.platform + ' · number', 'cs_conversation', v.id); emit({ conv: v.id });
      return { ok: true, conv: conv(v.id) || v };
    } catch (e) { return { ok: false, reason: 'network' }; }
  }
  // 0261 (Safwat 15 Dec — the chat popup, 2026-12-15-chat-popup.md decision 2): the order's customer / the maker on WhatsApp from the
  // system — his thread on a number of his kind, else a new one on its home number; the server reads the phone (the page never holds
  // it). Nothing is sent. kind: 'order' (the order's id) · 'vendor' (the maker's uuid)
  const OPEN_FOR_WHY = { 'invalid: phone': 'مفيش رقم موبايل صالح عشان نفتح محادثة واتساب.', 'invalid: channel': 'مفيش رقم واتساب مربوط للنوع ده — الأدمن بيربطه من «الإعدادات › الربط بالمنصات».',
    'invalid: assigned': 'المحادثة دي مع زميل تاني — صلاحيتك «محادثاتي» بس.', 'not found': 'مش لاقي الأوردر / المبتكر ده.' };
  async function openFor(kind, ref) {
    const cl = c(); if (!cl) return { ok: false, reason: 'network' };
    if (!can().reply || can().view === 'N') return { ok: false, reason: 'forbidden' };
    if ((kind !== 'order' && kind !== 'vendor') || !ref) return { ok: false, reason: 'invalid' };
    try {
      const { data: id, error } = await cl.rpc('cs_conv_open_for', { p_kind: kind, p_ref: String(ref) });
      if (error) { const why = OPEN_FOR_WHY[String(error.message || '').trim()]; return why ? { ok: false, reason: 'invalid', message: why } : fail(error); }
      const v = id ? (conv(String(id)) || await refreshConv(String(id))) : null; if (!v) return { ok: false, reason: 'forbidden' };
      emit({ conv: v.id });
      return { ok: true, conv: conv(v.id) || v };
    } catch (e) { return { ok: false, reason: 'network' }; }
  }
  // close with an outcome; the customer's mood and the team's rating of the customer (cs_team_ratings) ride along
  async function close(convId, { outcome, mood, rating, note: text } = {}) {
    const v = conv(convId); if (!v) return { ok: false, reason: 'notfound' };
    const o = String(outcome || '').trim(); if (!o || o.length > 60) return { ok: false, reason: 'invalid', field: 'outcome' };
    const r = await patchConv(convId, { status: 'اتحلت', outcome: o }, 'cs.close', v.seg + ' · ' + o);
    if (!r.ok) return r;
    const extra = { mood: null, rating: null };
    if ((v.seg === 'customers' || v.seg === 'comments') && v.who) {
      if (mood && MOODS.includes(mood)) { const m = await setMood(v.who, mood); if (m.ok) extra.mood = mood; }
      if (rating && rating.sat && rating.manners) { const t = await rateCustomer(v.who, convId, rating); if (t.ok) extra.rating = t.rating; }
    }
    const ev = await event(convId, 'المحادثة اتنهت بواسطة ' + nameOf(myUid()) + ' — النتيجة: «' + o + '»' + (extra.mood ? ' · تقييم العميل: ' + moodLabel(extra.mood) : '') + (extra.rating ? ' · تقييم الفريق: رضا ' + extra.rating.sat + ' · أخلاق ' + extra.rating.manners : '') + (text ? ' · ' + String(text).trim() : ''));
    return { ok: true, conv: conv(convId), mood: extra.mood, rating: extra.rating, event: ev.ok };
  }
  // a conversation opened by hand (no channel thread yet): seg customers (customerId), vendors (vendorId) or — the admin's, on a team's
  // number (0215) — team (memberId)
  async function open({ seg, platform, channel: ch, customerId, vendorId, memberId, handle, assignee }) {
    const cl = c(); if (!cl) return { ok: false, reason: 'network' };
    if (!['customers', 'vendors', 'team'].includes(seg)) return { ok: false, reason: 'invalid', field: 'seg' };
    if (seg === 'team' && !can().admin) return { ok: false, reason: 'forbidden' };
    if (seg === 'team' && (!ch || !memberId)) return { ok: false, reason: 'invalid', field: ch ? 'member' : 'channel' };
    const row = { seg, platform: platform || 'whatsapp', channel: ch || (seg === 'vendors' ? 'wa2' : 'wa1'), customer_id: seg === 'customers' ? customerId || null : null, vendor_id: seg === 'vendors' ? vendorId || null : null,
      ...(seg === 'team' ? { member_id: memberId } : {}), handle: handle || null, status: 'مستنية العميل', assignee: assignee === undefined ? myUid() : assignee || null };
    try {
      const { data: rows, error } = await withCols((cols) => cl.from('cs_conversations').insert(row).select(cols));
      if (error) return fail(error);
      const v = toConv((rows || [])[0] || {}, [], Date.now()); data.convs.unshift(v);
      if (v.who && v.seg === 'customers') { const cu = customer(v.who); if (cu) { cu.conversations += 1; if (!cu.channels.includes(v.platform)) cu.channels.push(v.platform); } }
      log('cs.open', seg + ' · ' + v.platform, 'cs_conversation', v.id); emit({ conv: v.id });
      return { ok: true, conv: v };
    } catch (e) { return { ok: false, reason: 'network' }; }
  }

  // ---------- customers ----------
  async function reloadCustomers() {
    const cl = c(); const [{ data: rows, error }, moreRows, bostaRows] = await Promise.all([rpcPages(cl, 'cs_customers_list'), readMore(cl), readBosta(cl)]);
    if (error) throw error;
    const now = Date.now(); const old = new Map(data.customers.map((x) => [x.id, x])); const more = moreOf(moreRows); const rates = bostaOf(bostaRows);
    const list = (rows || []).filter((r) => !r.merged_into).map((r) => { const cu = withBosta(withMore(toCustomer(r, now), more), rates); const o = old.get(cu.id); if (o) { cu.notes = o.notes; cu.ratings = o.ratings; cu.channels = o.channels; if (!more) { cu.payments = o.payments; cu.confirms = o.confirms; cu.sources = o.sources; } if (!rates) cu.brate = o.brate; } return cu; });
    data.customers = list;
  }
  // a lead by hand ({ name, phone?, city?, ig?, source?, … }) → the row (created_from manual) then the list again (the phone comes back as the rule shows it)
  async function addCustomer(v, from, batch) { // batch: one row of a sheet — the list is read once, after the last of them (importCustomers)
    const cl = c(); if (!cl) return { ok: false, reason: 'network' };
    const name = String((v && v.name) || '').trim(); if (!name || name.length > 120) return { ok: false, reason: 'invalid', field: 'name' };
    const CS = window.IbtekrCS; const phone = v.phone ? (CS && CS.normPhone ? CS.normPhone(v.phone) : String(v.phone).replace(/\D/g, '')) : '';
    if (v.phone && !/^\d{6,15}$/.test(phone)) return { ok: false, reason: 'invalid', field: 'phone' };
    const row = { name, phone: phone || null, ig: v.ig ? String(v.ig).trim() : null, city: v.city ? String(v.city).trim() : null, province: v.province ? String(v.province).trim() : null, address: v.address ? String(v.address).trim() : null,
      address2: v.address2 ? String(v.address2).trim() : null, mood: MOODS.includes(v.mood) ? v.mood : null, tags: Array.isArray(v.tags) ? v.tags : [], consent: v.consent !== false, auto_consent: v.autoConsent !== false, source: v.source ? String(v.source).trim() : null, created_from: from === 'import' ? 'import' : 'manual' };
    try {
      const { data: rows, error } = await cl.from('cs_customers').insert(row).select('id, name');
      if (error) return Object.assign(fail(error), error.code === '23505' ? { duplicate: true } : {});
      const id = (rows || [])[0] && rows[0].id;
      if (!batch) await reloadCustomers();
      log(from === 'import' ? 'cs.customer.import' : 'cs.customer.add', name, 'cs_customer', id); if (!batch) emit({ customer: id });
      return { ok: true, id, customer: customer(id) };
    } catch (e) { return { ok: false, reason: 'network' }; }
  }
  // a sheet's rows ({ phone, name?, city? }) one by one: a taken phone counts as existing, a bad one as invalid. `ids` = the customers those
  // phones are now (a campaign's sheet sends to them); the whole list — two pages of it — is read once at the end, not after every row
  async function importCustomers(rows) {
    const out = { ok: true, added: 0, existing: 0, invalid: 0, ids: [] }; const taken = [];
    for (const r of rows || []) {
      const res = await addCustomer(Object.assign({ source: 'استيراد شيت' }, r, { name: r.name || 'عميل' }), 'import', true);
      if (res.ok) { out.added += 1; if (res.id) out.ids.push(res.id); } else if (res.duplicate) { out.existing += 1; taken.push(r.phone); } else if (res.reason === 'invalid') out.invalid += 1; else { out.ok = false; out.reason = res.reason; break; }
    }
    if (out.added || out.existing) { try { await reloadCustomers(); } catch (e) { /* they are in: the next read shows them */ } const N = window.IbtekrCS && window.IbtekrCS.normPhone ? window.IbtekrCS.normPhone : (x) => String(x || '').replace(/\D/g, '');
      taken.forEach((ph) => { const cu = data.customers.find((x) => x.phone && N(x.phone) === N(ph)); if (cu && !out.ids.includes(cu.id)) out.ids.push(cu.id); }); emit({ customers: true }); }
    return out;
  }
  async function patchCustomer(id, patch, action, detail) {
    const cl = c(); if (!cl) return { ok: false, reason: 'network' };
    try {
      const { data: rows, error } = await cl.from('cs_customers').update(patch).eq('id', id).select('id');
      if (error) return fail(error);
      if (!rows || !rows.length) return { ok: false, reason: 'forbidden' };
      const cu = customer(id);
      if (cu) Object.keys(patch).forEach((k) => { const key = k === 'auto_consent' ? 'autoConsent' : k === 'blocked_at' ? 'blocked' : k; cu[key] = k === 'blocked_at' ? !!patch[k] : patch[k]; });
      if (action) log(action, detail, 'cs_customer', id);
      emit({ customer: id }); return { ok: true, customer: cu };
    } catch (e) { return { ok: false, reason: 'network' }; }
  }
  const setMood = (id, mood) => (MOODS.includes(mood) ? patchCustomer(id, { mood }, 'cs.customer.mood', mood) : Promise.resolve({ ok: false, reason: 'invalid' }));
  const setTags = (id, tags) => patchCustomer(id, { tags: Array.isArray(tags) ? [...new Set(tags.map((t) => String(t).trim()).filter(Boolean))].slice(0, 30) : [] }, 'cs.customer.tags', String((tags || []).length));
  // the profile's fields (cs.manage): name / ig / city / province / address / address2 / consent / autoConsent / source
  function updateCustomer(id, v) {
    const patch = {};
    CUSTOMER_EDIT.forEach((col) => { const key = col === 'auto_consent' ? 'autoConsent' : col; if (v && Object.prototype.hasOwnProperty.call(v, key)) patch[col] = col === 'consent' || col === 'auto_consent' ? !!v[key] : v[key] == null || v[key] === '' ? null : String(v[key]).trim(); });
    CUSTOMER_LIGHT.forEach((col) => { if (v && Object.prototype.hasOwnProperty.call(v, col)) patch[col] = v[col]; });
    if (patch.name !== undefined && !patch.name) return Promise.resolve({ ok: false, reason: 'invalid', field: 'name' });
    if (!Object.keys(patch).length) return Promise.resolve({ ok: true, customer: customer(id) });
    return patchCustomer(id, patch, 'cs.customer.edit', Object.keys(patch).join(', '));
  }
  const block = (id, on) => patchCustomer(id, { blocked_at: on === false ? null : new Date().toISOString() }, on === false ? 'cs.unblock' : 'cs.block', customer(id) ? customer(id).name : '');
  async function addNote(id, text) {
    const cl = c(); if (!cl) return { ok: false, reason: 'network' };
    const t = String(text == null ? '' : text).trim(); if (!t || t.length > 1000) return { ok: false, reason: 'invalid' };
    try {
      const { data: rows, error } = await cl.from('cs_customer_notes').insert({ customer_id: id, text: t }).select(NOTE_COLS);
      if (error) return fail(error);
      const n = toNote((rows || [])[0] || {}); const cu = customer(id); if (cu) cu.notes.unshift(n);
      log('cs.customer.note', cu ? cu.name : '', 'cs_customer', id); emit({ customer: id }); return { ok: true, note: n };
    } catch (e) { return { ok: false, reason: 'network' }; }
  }
  async function setOverride(id, stars, reason) {
    const cl = c(); if (!cl) return { ok: false, reason: 'network' };
    const CS = window.IbtekrCS; const bad = CS && CS.validateRatingOverride ? CS.validateRatingOverride(Number(stars), reason) : (!(stars >= 1 && stars <= 5) || !String(reason || '').trim() ? 'invalid' : null);
    if (bad) return { ok: false, reason: 'invalid', message: bad };
    try {
      const { error } = await cl.from('cs_rating_overrides').insert({ customer_id: id, stars: Number(stars), reason: String(reason).trim() });
      if (error) return fail(error);
      const cu = customer(id); if (cu) { cu.manualRating = Number(stars); cu.ratingReason = String(reason).trim(); }
      log('cs.customer.rating', String(stars), 'cs_customer', id); emit({ customer: id }); return { ok: true };
    } catch (e) { return { ok: false, reason: 'network' }; }
  }
  // the team's rating of the customer at the end of a chat (sat / manners 1–5, a note) — averaged with the orders' ratings by the server
  async function rateCustomer(id, convId, r) {
    const cl = c(); if (!cl) return { ok: false, reason: 'network' };
    const CS = window.IbtekrCS; const errs = CS && CS.validateTeamRating ? CS.validateTeamRating(r) : {};
    if (Object.keys(errs).length) return { ok: false, reason: 'invalid', errors: errs };
    try {
      const { data: rows, error } = await cl.from('cs_team_ratings').insert({ customer_id: id, conversation_id: convId || null, sat: r.sat, manners: r.manners, note: r.note ? String(r.note).trim().slice(0, 500) : null }).select(RATING_COLS);
      if (error) return fail(error);
      const t = toRating((rows || [])[0] || {}); const cu = customer(id);
      if (cu) { cu.ratings.unshift(t); const n = cu.ratingCount; cu.ratingSat = Math.round(((cu.ratingSat || 0) * n + t.sat) / (n + 1) * 10) / 10; cu.ratingManners = Math.round(((cu.ratingManners || 0) * n + t.manners) / (n + 1) * 10) / 10; cu.ratingCount = n + 1; }
      log('cs.rating', t.sat + ' · ' + t.manners, 'cs_customer', id); emit({ customer: id }); return { ok: true, rating: t };
    } catch (e) { return { ok: false, reason: 'network' }; }
  }
  async function merge(keepId, otherId) {
    const cl = c(); if (!cl) return { ok: false, reason: 'network' };
    try {
      const { error } = await cl.rpc('cs_merge_customers', { p_keep: keepId, p_other: otherId });
      if (error) return fail(error);
      data.convs.forEach((v) => { if (v.seg !== 'vendors' && v.who === otherId) v.who = keepId; });
      await reloadCustomers();
      const notes = await cl.from('cs_customer_notes').select(NOTE_COLS).eq('customer_id', keepId).order('at', { ascending: false });
      const ratings = await cl.from('cs_team_ratings').select(RATING_COLS).eq('customer_id', keepId).order('at', { ascending: false });
      const cu = customer(keepId); if (cu) { cu.notes = (notes.data || []).map(toNote); cu.ratings = (ratings.data || []).map(toRating); cu.channels = [...new Set(data.convs.filter((v) => v.seg !== 'vendors' && v.who === keepId).map((v) => v.platform))]; }
      log('cs.merge', otherId + ' → ' + keepId, 'cs_customer', keepId); emit({ customer: keepId }); return { ok: true, customer: cu };
    } catch (e) { return { ok: false, reason: 'network' }; }
  }

  // ---------- segments ----------
  async function saveSegment(seg) {
    const cl = c(); if (!cl) return { ok: false, reason: 'network' };
    const CS = window.IbtekrCS; const names = data.segments.filter((s) => s.id !== seg.id).map((s) => s.name);
    const errs = CS && CS.validateSegment ? CS.validateSegment(seg, names) : (!String(seg.name || '').trim() ? { name: 'اكتب اسم الشريحة' } : {});
    if (Object.keys(errs).length) return { ok: false, reason: 'invalid', errors: errs };
    const cols = segColumns(seg); const fl = segFilterCols(seg);
    try {
      const write = (c2, sel) => (seg.id ? cl.from('cs_segments').update(c2).eq('id', seg.id) : cl.from('cs_segments').insert(c2)).select(sel);
      let res = await write(Object.assign({}, cols, { filters: fl }), SEG_COLS_F);
      // before 0195 the column is not there: a segment with none of the shared filters is saved as before, one with them says so
      // … and before 0199 the column's check refuses the shapes of the drawing of 2 Dec: the conditions it knew are written as it knew
      // them (legacyFilters), the new ones (the payment, the confirmation, the days …) say so
      if (res.error && res.error.code === '23514') { const old = legacyFilters(fl);
        if (!old) return { ok: false, reason: 'invalid', message: 'شروط العملاء الجديدة (طريقة الدفع، حالة التأكيد، آخر أوردر / نشاط، «أصغر من» …) محتاجة تحديث قاعدة البيانات (0199) — كلّم المبرمج' };
        res = await write(Object.assign({}, cols, { filters: old }), SEG_COLS_F); }
      if (res.error && noColumn(res.error)) { if (Object.keys(fl).length) return { ok: false, reason: 'invalid', message: 'الفلاتر الجديدة محتاجة تحديث قاعدة البيانات (0195) — كلّم المبرمج' }; res = await write(cols, SEG_COLS); }
      const { data: rows, error } = res;
      if (error) return fail(error);
      if (!rows || !rows.length) return { ok: false, reason: 'forbidden' };
      const s = toSegment(rows[0]); const i = data.segments.findIndex((x) => x.id === s.id); if (i >= 0) data.segments[i] = s; else data.segments.push(s);
      data.segments.sort((a, b) => a.name.localeCompare(b.name, 'ar'));
      data.campaigns.forEach((k) => { if (k.segId === s.id) k.seg = s.name; });
      log(seg.id ? 'cs.segment.edit' : 'cs.segment.add', s.name, 'cs_segment', s.id); emit({ segment: s.id }); return { ok: true, segment: s };
    } catch (e) { return { ok: false, reason: 'network' }; }
  }
  async function deleteSegment(id) {
    const cl = c(); if (!cl) return { ok: false, reason: 'network' };
    const s = data.segments.find((x) => x.id === id);
    try {
      const { data: rows, error } = await cl.from('cs_segments').delete().eq('id', id).select('id');
      if (error) return fail(error);
      if (!rows || !rows.length) return { ok: false, reason: 'forbidden' };
      data.segments = data.segments.filter((x) => x.id !== id); data.campaigns.forEach((k) => { if (k.segId === id) { k.segId = null; k.seg = ''; } });
      log('cs.segment.delete', s ? s.name : '', 'cs_segment', id); emit({ segment: id }); return { ok: true };
    } catch (e) { return { ok: false, reason: 'network' }; }
  }

  // ---------- campaigns (6.1: drafts and schedules; the sending is 6.3) ----------
  async function saveCampaign(k) {
    const cl = c(); if (!cl) return { ok: false, reason: 'network' };
    const cols = campColumns(k); if (!cols.name || cols.name.length > 120) return { ok: false, reason: 'invalid', field: 'name' };
    if (!isCampChan(cols.channel)) return { ok: false, reason: 'invalid', field: 'channel' };
    if (cols.status === 'مجدولة' && !cols.scheduled_at) return { ok: false, reason: 'invalid', field: 'scheduledAt' };
    try {
      const write = (c2, sel) => (k.id ? cl.from('cs_campaigns').update(c2).eq('id', k.id) : cl.from('cs_campaigns').insert(c2)).select(sel);
      let res = await write(Object.assign({}, cols, campSafe(k)), CAMP_COLS_S);
      // before 0285: a campaign that leaves nobody out by name is saved as before, one that does says what is missing
      if (res.error && noColumn(res.error)) { if (campSafe(k).exclude_ids.length) return { ok: false, reason: 'invalid', message: 'استبعاد العملاء بالاسم محتاج تحديث قاعدة البيانات (0285) — كلّم المبرمج' }; res = await write(cols, CAMP_COLS); }
      const { data: rows, error } = res;
      if (error) return fail(error);
      if (!rows || !rows.length) return { ok: false, reason: 'forbidden' };
      const r = toCampaign(rows[0], data.segments, data.channels, Date.now()); const i = data.campaigns.findIndex((x) => x.id === r.id); if (i >= 0) data.campaigns[i] = r; else data.campaigns.unshift(r);
      log(k.id ? 'cs.campaign.edit' : 'cs.campaign.add', r.name + ' · ' + r.status + ' · ' + r.size, 'cs_campaign', r.id); emit({ campaign: r.id }); return { ok: true, campaign: r };
    } catch (e) { return { ok: false, reason: 'network' }; }
  }
  const setCampaignStatus = (id, status) => { const k = data.campaigns.find((x) => x.id === id); return k ? saveCampaign(Object.assign({}, k, { status })) : Promise.resolve({ ok: false, reason: 'notfound' }); };
  /** the campaigns alone, read again: their figures move on the server while they run, and the kept lists (`side`) are five minutes' */
  async function refreshCampaigns() {
    const cl = c(); if (!cl) return { ok: false, reason: 'network' };
    try {
      const r = await campRead(cl); if (r.error) return fail(r.error);
      if (side) side.rows[2] = r;
      data.campaigns = (r.data || []).map((x) => toCampaign(x, data.segments, data.channels, Date.now())); emit({ campaigns: true }); return { ok: true };
    } catch (e) { return { ok: false, reason: 'network' }; }
  }
  async function deleteCampaign(id) {
    const cl = c(); if (!cl) return { ok: false, reason: 'network' };
    const k = data.campaigns.find((x) => x.id === id);
    try {
      const { data: rows, error } = await cl.from('cs_campaigns').delete().eq('id', id).select('id');
      if (error) return fail(error);
      if (!rows || !rows.length) return { ok: false, reason: 'forbidden' };
      data.campaigns = data.campaigns.filter((x) => x.id !== id);
      log('cs.campaign.delete', k ? k.name : '', 'cs_campaign', id); emit({ campaign: id }); return { ok: true };
    } catch (e) { return { ok: false, reason: 'network' }; }
  }

  // ---------- settings (the row «cs» — the admin writes it) ----------
  // The side keeps the row up to SIDE_MS (usage plan decision 27), so no write takes the screen's copy (its security review: another
  // admin's switch — live.wa / live.campaigns / auto.live, the sending's kill switches — turned a minute ago was written back by a
  // save of another key): each write reads the row now, changes its own keys only, and writes while the row still carries the stamp
  // it read (IBLive.guarded on updated_at — moved in between: read and change again, once). The screen then shows the row written.
  function applySettings(settingsRow, autoRow) {
    rawCs = (settingsRow && !settingsRow.error && settingsRow.data && settingsRow.data.data && typeof settingsRow.data.data === 'object') ? settingsRow.data.data : {};
    data.settings = toSettings(rawCs);
    data.auto = toAuto(autoRow && !autoRow.error ? autoRow.data : null);
  }
  async function writeCs(cl, change) {
    for (let round = 0; round < 2; round += 1) {
      const { data: cur, error } = await cl.from('settings').select('data, updated_at').eq('section', 'cs').maybeSingle();
      if (error) return fail(error);
      const has = !!(cur && !Array.isArray(cur) && typeof cur === 'object' && cur.updated_at);
      const row = cur && cur.data && typeof cur.data === 'object' && !Array.isArray(cur.data) ? cur.data : {};
      const next = change(row);
      const L = window.IBLive;
      if (has && L && typeof L.guarded === 'function') {
        const r = await L.guarded(cl, 'settings', { section: 'cs' }, { data: next }, { updated_at: cur.updated_at });
        if (r.ok) return { ok: true, row: next };
        if (r.reason === 'stale' && round === 0) continue;
        return r.reason === 'stale' || r.reason === 'missing' ? Object.assign({}, MOVED) : { ok: false, reason: r.reason };
      }
      const { error: e2 } = await cl.from('settings').upsert({ section: 'cs', data: next }, { onConflict: 'section' });
      return e2 ? fail(e2) : { ok: true, row: next };
    }
    return Object.assign({}, MOVED);
  }
  // the pages show an «invalid» write's message (block 20's done(), the campaigns tab)
  const MOVED = { ok: false, reason: 'invalid', stale: true, message: 'حد تاني غيّر إعدادات خدمة العملاء في نفس اللحظة — جرّب تاني' };
  const wrote = (row) => { rawCs = row; data.settings = toSettings(row); data.auto = toAuto(row.auto); };
  // any settings row changed (IBLive's «settings» signal — another admin's switch): the two reads of the row read again at once,
  // in the kept side too (a light reload would bring the old copy back), and the page redraws once
  let settingsHook = null;
  async function settingsAgain() {
    const cl = c(); if (!cl || st !== 'ready' || !side || can().view === 'N') return;
    const at = side;
    const [settingsRow, autoRow] = await behind(Promise.all([cl.from('settings').select('data').eq('section', 'cs').maybeSingle(), cl.rpc('cs_auto_settings')]));
    if (side !== at || (settingsRow && settingsRow.error)) return; // a full read took over, or the row could not be read: what is there stays
    side.rows[SIDE_CS] = settingsRow; side.rows[SIDE_AUTO] = autoRow;
    applySettings(settingsRow, autoRow); emit({ settings: true });
  }
  async function saveSettings(v) {
    const cl = c(); if (!cl) return { ok: false, reason: 'network' };
    if (!can().admin) return { ok: false, reason: 'forbidden' };
    const s = toSettings({ routing: v.routing, sla_warn: v.slaWarn, sla_late: v.slaLate, hours: v.hours, auto_close_days: v.autoCloseDays });
    if (s.slaWarn >= s.slaLate) return { ok: false, reason: 'invalid', field: 'slaLate' };
    try {
      // its own keys only: the switches (live) and the auto-reply's keys (auto) stay what the row holds now
      const w = await writeCs(cl, (row) => Object.assign({}, row, { routing: s.routing, sla_warn: s.slaWarn, sla_late: s.slaLate, hours: s.hours, auto_close_days: s.autoCloseDays }));
      if (!w.ok) return w;
      wrote(w.row); log('cs.settings', [s.routing, s.slaWarn + '/' + s.slaLate, s.autoCloseDays].join(' · '), 'settings', 'cs'); emit({ settings: true }); return { ok: true, settings: data.settings };
    } catch (e) { return { ok: false, reason: 'network' }; }
  }

  // ---------- the Meta channel (phase 6.2): Edge Function cs-channel — the link (the admin), the sending, the comment actions ----------
  const FN = 'cs-channel';
  const META = ['messenger', 'instagram'];
  // decision 26 (0043): WhatsApp 1 on Meta's Cloud API — its own Edge Function, cs-whatsapp; 0214 (Safwat 3 Dec — any count, each for the
  // customers or the makers — docs/superpowers/plans/2026-12-03-wa-numbers.md): any WhatsApp number on Meta (wa1 … wa99), by its channel
  const WA_FN = 'cs-whatsapp';
  const isWaId = (id) => /^wa[1-9][0-9]?$/.test(String(id || ''));
  const waCloud = (id) => { const ch = data.channels[id || 'wa1']; return !!ch && ch.kind === 'meta'; };
  const metaChannel = (v) => !!v && (META.includes(v.channel) || (isWaId(v.channel) && waCloud(v.channel)));
  const fnOf = (channel) => (isWaId(channel) ? WA_FN : FN);
  const metaConnected = (v) => { const ch = data.channels[v.channel]; return !!ch && ch.status === 'connected'; };
  async function invoke(body, fn) {
    const cl = c(); if (!cl) return { ok: false, reason: 'network' };
    try {
      const { data: out, error } = await cl.functions.invoke(fn || FN, { body });
      if (error || !out) {
        const s = error && error.context && error.context.status;
        let b = null; try { b = error && error.context && typeof error.context.json === 'function' ? await error.context.json() : null; } catch (e) { b = null; }
        const code = b && typeof b.error === 'string' ? b.error : '';
        const reason = code === 'not_linked' || code === 'not_configured' || code === 'wrong_number' ? code : code === 'not_queued' || code === 'no_comment' || code === 'no_thread' ? 'not_queued' : /^graph_/.test(code) ? 'refused'
          : s === 401 || s === 403 ? 'forbidden' : s === 400 ? 'invalid' : s === 404 ? 'notfound' : 'network';
        return { ok: false, reason, code: code || null, field: b && b.field ? String(b.field) : null, delivery: b && b.delivery ? String(b.delivery) : null };
      }
      return { ok: true, body: out };
    } catch (e) { return { ok: false, reason: 'network' }; }
  }
  const refusalText = (r) => (r.reason === 'not_linked' ? 'القناة مش مربوطة بالسيستم — الأدمن بيربطها من تاب «القنوات».' : r.reason === 'not_configured' ? 'تطبيق Meta لسه مش متظبط على السيرفر (الأسرار ناقصة).'
    : r.reason === 'wrong_number' ? 'الرقم ده بقى لنوع تاني (عملاء / مبتكرين / فريق) — المحادثة دي مابتتبعتش منه.'
    : r.reason === 'refused' ? 'الرسالة اتحفظت بس Meta رفضتها (' + (r.code || 'graph') + ') — غالبًا عدّى 24 ساعة من آخر رسالة للعميل.' : r.reason === 'forbidden' ? 'مش مسموح — الصلاحية دي مش عندك' : 'حصلت مشكلة في الاتصال — جرّب تاني');
  // the queued row → the server sends it (a DM / a public reply on a comment / a private reply) and the local row follows its delivery
  async function deliverMeta(m, action) {
    const cv = conv(m.convId);
    const r = await invoke({ action, message_id: m.id }, fnOf(cv && cv.channel));
    const v = cv; const row = v && v.msgs.find((x) => x.id === m.id);
    if (r.ok) { if (row) row.delivery = 'sent'; emit({ conv: m.convId }); return { ok: true, msg: row || m, delivery: 'sent' }; }
    if (row) row.delivery = 'failed'; // refused, or never reached the channel: the chat says it did not go (decision 2 — no label while it goes)
    emit({ conv: m.convId });
    return { ok: false, reason: r.reason === 'refused' || r.reason === 'not_linked' || r.reason === 'not_configured' ? 'invalid' : r.reason, code: r.code, message: refusalText(r), msg: row || m };
  }
  const toMetaChannel = (r) => { const ch = data.channels[r.id]; if (!ch) return; ch.status = r.status || ch.status; ch.number = r.number || ''; ch.since = r.since || null; ch.last = r.last_message_at ? 'آخر رسالة: ' + timeLabel(ms(r.last_message_at)) : ch.status === 'connected' ? '' : 'مش مربوط'; };
  // ---------- WhatsApp by QR + the campaigns' sending (6.3 / 6.4, decisions 21–24) ----------
  // the bridge's numbers: any WhatsApp number whose kind is «qr» (0216 — Safwat 5 Dec «Meta أو QR — يسأل وقت الربط»); the orders' wa3 is gone
  // the admin: the bridge's state per channel (+ the QR while it waits to be scanned) through cs-wa
  async function waStatus() {
    const n = ++waAsks; const r = await invoke({ action: 'wa_status' }, 'cs-wa'); if (!r.ok) return r;
    const b = r.body; const states = {};
    (Array.isArray(b.states) ? b.states : []).forEach((x) => { if (x && isWaId(x.channel)) states[x.channel] = { status: String(x.status || 'offline'), qr: typeof x.qr_svg === 'string' && /^<svg[\s>]/.test(x.qr_svg) ? x.qr_svg : null, phone: x.phone || null, updatedAt: x.updated_at || null, history: historyOf(x.history) }; });
    if (n > waHeld.statesAsk) { waHeld.statesAsk = n; waHeld.states = states; waHeld.at = Date.now(); waTell(); }
    return { ok: true, live: { wa: !!(b.live && b.live.wa), campaigns: !!(b.live && b.live.campaigns) }, states };
  }
  // ---------- the WhatsApp numbers as they are now (Safwat 22 Dec — «ببقي مضطر اعمل Refresh عشان اشوف التغيير اللي عملته»;
  // docs/superpowers/plans/2026-12-03-wa-numbers.md decision 9) ----------
  // The last answer of the two servers — the bridge's states (cs-wa) and the numbers on Meta (cs-whatsapp) — whoever asked: the settings'
  // cards, the QR popup and «القنوات» read the same one (waNow), and «ib:wa» says it changed. The answer asked for last is the one kept
  // (waAsks), and a read of the numbers' rows that began before a write of this page (waWrites) never goes over what the write brought
  const waHeld = { states: null, statesAsk: 0, cloud: null, cloudAsk: 0, at: 0 }; const waOut = {}; let waAsks = 0; let waWrites = 0; let waMark = '';
  const waNow = () => ({ states: waHeld.states, cloud: waHeld.cloud, at: waHeld.at, leaving: Object.keys(waOut) });
  function waTell() {
    const st0 = waHeld.states ? Object.keys(waHeld.states).map((k) => { const x = waHeld.states[k]; return [k, x.status, x.phone, x.history]; }) : null;
    const m = JSON.stringify([st0, waHeld.cloud ? waHeld.cloud.numbers.map((n) => [n.id, n.linked, n.status, n.number, n.meta]) : null, Object.keys(waOut)]);
    if (m === waMark) return; waMark = m; quiet(() => document.dispatchEvent(new CustomEvent('ib:wa')));
  }
  // the numbers alone (their rows, the bridge, Meta — three small reads); one asked for while another runs, after a change, runs again after it
  let waReading = null; let waMore = false;
  function waRefresh(force) {
    if (waReading) { if (force) waMore = true; return waReading; }
    waReading = (async () => { do { waMore = false; await Promise.all([reloadChannels(), waStatus(), waCloudStatus()]); } while (waMore); waReading = null; })();
    return waReading;
  }
  // «إلغاء الربط» of a number by QR is an ask: the bridge carries it out in seconds — a minute at most — so the number's state is read until it
  // left (every 3 s, then every 6), and after two minutes the page says it did not. waLeft(ch) → true / false when that is known (null: signed out before it was)
  const WA_OUT_MS = 120000;
  const waLeft = (channel) => (waOut[channel] ? waOut[channel].left : Promise.resolve(true));
  function waFollow(channel) {
    if (waOut[channel]) return;
    const at = Date.now(); const limit = Number(window.IB_WA_OUT_MS) || WA_OUT_MS; let end; const o = { left: new Promise((r) => { end = r; }) }; waOut[channel] = o; waTell();
    const look = async () => {
      const gone = () => waOut[channel] !== o; if (gone()) { end(null); return; } // signed out meanwhile
      const r = await waStatus(); if (gone()) { end(null); return; }
      const q = r.ok ? r.states[channel] : null; const left = r.ok && (!q || q.status !== 'connected');
      if (!left && Date.now() - at < limit) { setTimeout(look, Date.now() - at < 30000 ? 3000 : 6000); return; }
      delete waOut[channel]; if (left) { waWrites += 1; await reloadChannels(); }
      waTell(); end(left);
    };
    setTimeout(look, 1500);
  }
  // 0219 (Safwat 5 Dec «عايز زرار لتحميل المحادثات القديمة»): the admin's ask for a QR number's old conversations — the last 7 / 30 /
  // 90 days; the number is unlinked and scanned again, and what WhatsApp hands the device is kept (cs-wa wa_history). The state of
  // an ask (asked · loading · done · expired) and its counts ride with waStatus
  const HISTORY_DAYS = [7, 30, 90];
  const historyOf = (h) => (h && typeof h === 'object' && HISTORY_DAYS.includes(Number(h.days)) && ['asked', 'loading', 'done', 'expired'].includes(h.state) ? { days: Number(h.days), state: h.state, count: num(h.count), chats: num(h.chats) } : null);
  const HISTORY_WHY = { busy: 'فيه تحميل شغّال للرقم ده دلوقتي — استناه يخلص', no_bridge: 'خدمة واتساب لسه ماوصلتش للرقم ده — اربطه بالـ QR الأول', not_qr: 'التحميل ده للأرقام المربوطة بالـ QR بس' };
  async function waHistory(channel, days) {
    if (!isWaId(channel)) return { ok: false, reason: 'invalid' };
    if (!can().admin) return { ok: false, reason: 'forbidden' };
    if (!HISTORY_DAYS.includes(Number(days))) return { ok: false, reason: 'invalid', field: 'days' };
    const r = await invoke({ action: 'wa_history', channel, days: Number(days) }, 'cs-wa');
    if (!r.ok) { const why = HISTORY_WHY[r.code]; return why ? { ok: false, reason: 'invalid', message: why } : r; }
    waFollow(channel); log('cs.wa.history', channel + ' · ' + Number(days), 'cs_channel', channel); return { ok: true, days: Number(days) };
  }
  async function waLogout(channel) {
    if (!isWaId(channel)) return { ok: false, reason: 'invalid' };
    const r = await invoke({ action: 'wa_logout', channel }, 'cs-wa'); if (!r.ok) return r;
    waFollow(channel); log('cs.wa.logout', channel, 'cs_channel', channel); return { ok: true };
  }
  // phase 13 T1: the approved Meta template to one number with sample values (cs-whatsapp campaign_test — cs.manage; the channel linked)
  async function campaignTest({ templateId, phone, code, channel } = {}) { // channel: the campaign's own number (22 Dec; WhatsApp 1 without it)
    if (!can().manage) return { ok: false, reason: 'forbidden' };
    if (!templateId || !/^[0-9a-f-]{36}$/i.test(String(templateId))) return { ok: false, reason: 'invalid', field: 'templateId' };
    const digits = String(phone || '').replace(/[^\d+]/g, ''); if (digits.replace(/\D/g, '').length < 10) return { ok: false, reason: 'invalid', field: 'phone' };
    const r = await invoke({ action: 'campaign_test', template_id: templateId, phone: digits, code: code ? String(code).trim().slice(0, 40) : undefined, channel: isWaId(channel) ? channel : undefined }, 'cs-whatsapp'); if (!r.ok) return r;
    log('cs.campaign.test', String((r.body && r.body.template) || ''), 'cs_template', String(templateId)); return { ok: true, template: (r.body && r.body.template) || '' };
  }
  // phase 13 decision 3: the live switches (WhatsApp by QR / the campaigns' sending) — the admin, from the channels tab; the other keys of the row stay
  async function setLive(patch) {
    const cl = c(); if (!cl) return { ok: false, reason: 'network' };
    if (!can().admin) return { ok: false, reason: 'forbidden' };
    const p = patch && typeof patch === 'object' ? patch : {};
    try {
      // the switch it was given only — the other one stays what the row holds now (not what this screen read)
      const w = await writeCs(cl, (row) => { const cur = toSettings(row).live; return Object.assign({}, row, { live: { wa: 'wa' in p ? p.wa === true : cur.wa, campaigns: 'campaigns' in p ? p.campaigns === true : cur.campaigns } }); });
      if (!w.ok) return w;
      wrote(w.row); const live = data.settings.live;
      log('cs.settings.live', Object.keys(p).map((k) => k + '=' + (live[k] ? 'on' : 'off')).join(' · '), 'settings', 'cs'); emit({ settings: true }); return { ok: true, live };
    } catch (e) { return { ok: false, reason: 'network' }; }
  }
  // ---------- phase 13 T3 (decisions 6–8): attachments, a customer's media, «ربط بعميل موجود», an order and its pay link from the chat ----------
  const MEDIA_BUCKET = 'cs-media'; const MEDIA_MIME = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'application/pdf']; const MEDIA_MAX = 10 * 1024 * 1024;
  const safeName = (n) => { const base = String(n || 'file').replace(/^.*[\\/]/, ''); const ext = (/\.([A-Za-z0-9]{1,5})$/.exec(base) || [])[1] || '';
    const stem = base.replace(/\.[^.]*$/, '').replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^[-.]+|[-.]+$/g, '').slice(0, 60) || 'file'; return ext ? stem + '.' + ext.toLowerCase() : stem; };
  const rand = () => (window.crypto && window.crypto.randomUUID ? window.crypto.randomUUID().slice(0, 8) : Math.random().toString(16).slice(2, 10));
  // the member's file → the private bucket (their own folder) → an out row with meta.media → the channel sends it by a signed link
  // why a file cannot go out on this conversation ('' = it can). A number linked by QR sends text only (the bridge —
  // services/wa-bridge): the file would stay here while the person got «📎 name» alone, so the chat says so instead (Safwat 19 Dec,
  // the customers' number by QR — docs/superpowers/plans/2026-12-19-wa1-qr.md decision 9)
  const mediaWhy = (convId) => { const v = conv(convId); const ch = v ? data.channels[v.channel] : null;
    return ch && isWaId(v.channel) && ch.kind === 'qr' ? 'الرقم ده مربوط بالـ QR — الصور والملفات لسه مابتتبعتش منه من السيستم. ابعتها من واتساب على الموبايل، والكلام من هنا عادي.' : ''; };
  async function sendMedia(convId, file, caption) {
    const cl = c(); const uid = me() && me().id; if (!cl || !uid) return { ok: false, reason: 'network' };
    if (!can().reply) return { ok: false, reason: 'forbidden' };
    if (!file || typeof file.size !== 'number' || !MEDIA_MIME.includes(file.type)) return { ok: false, reason: 'invalid', field: 'type', message: 'المرفقات صور (PNG / JPG / WebP / GIF) أو PDF بس' };
    if (file.size > MEDIA_MAX) return { ok: false, reason: 'invalid', field: 'size', message: 'الملف أكبر من 10 ميجا' };
    const why = mediaWhy(convId); if (why) return { ok: false, reason: 'invalid', field: 'channel', message: why }; // before anything is uploaded or queued
    const path = uid + '/' + rand() + '-' + safeName(file.name);
    try { const { error } = await cl.storage.from(MEDIA_BUCKET).upload(path, file, { contentType: file.type, upsert: false }); if (error) return { ok: false, reason: 'network', message: 'تعذّر رفع الملف — جرّب تاني' }; }
    catch (e) { return { ok: false, reason: 'network', message: 'تعذّر رفع الملف — جرّب تاني' }; }
    const media = { path, type: file.type, name: String(file.name || path.replace(/^.*\//, '')).slice(0, 120), size: file.size };
    const text = String(caption == null ? '' : caption).trim() || ('📎 ' + media.name);
    const r = await addMessage(convId, 'out', text, { media }); if (!r.ok) return r;
    const v = conv(convId); if (!v || !metaChannel(v) || !metaConnected(v)) return r;
    return deliverMeta(r.msg, 'send');
  }
  // a report shared into a chat (Safwat 19 Dec — docs/superpowers/plans/2026-12-19-share-chat.md): the member's PDF / Excel file into
  // their own folder of cs-media («<uid>/share/…» — 0064's policies, cs.reply; Excel from 0270) and a link to it signed for SHARE_DAYS,
  // the one that goes in the chat's box — a number by QR sends text only, so the link is the file there (the maker has no account:
  // whoever holds the link opens it until it runs out). Nothing is sent from here.
  const SHARE_DAYS = 7; const SHARE_MIME = ['application/pdf', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'];
  async function shareFile(blob, name) {
    const cl = c(); const uid = me() && me().id; if (!cl || !uid) return { ok: false, reason: 'network' };
    if (!can().reply) return { ok: false, reason: 'forbidden' };
    if (!blob || typeof blob.size !== 'number' || !SHARE_MIME.includes(blob.type)) return { ok: false, reason: 'invalid', field: 'type', message: 'الملف لازم يبقى PDF أو Excel' };
    if (blob.size > MEDIA_MAX) return { ok: false, reason: 'invalid', field: 'size', message: 'الملف أكبر من 10 ميجا — نزّله وابعته بنفسك' };
    const path = uid + '/share/' + rand() + '-' + safeName(name);
    try {
      const { error } = await cl.storage.from(MEDIA_BUCKET).upload(path, blob, { contentType: blob.type, upsert: false });
      if (error) return { ok: false, reason: 'network', message: 'تعذّر رفع الملف — جرّب تاني' };
      const { data: d, error: e2 } = await cl.storage.from(MEDIA_BUCKET).createSignedUrl(path, SHARE_DAYS * 86400);
      if (e2 || !d || !d.signedUrl) return { ok: false, reason: 'network', message: 'الملف اترفع بس اللينك ما اتعملش — جرّب تاني' };
      log('cs.share.file', blob.type === 'application/pdf' ? 'pdf' : 'xlsx', 'cs_media', null);
      return { ok: true, path, url: d.signedUrl, days: SHARE_DAYS };
    } catch (e) { return { ok: false, reason: 'network', message: 'تعذّر رفع الملف — جرّب تاني' }; }
  }
  const mediaUrls = new Map(); // path → { url, until } (signed for ten minutes with the member's own session)
  async function mediaUrl(path) {
    const cl = c(); if (!cl || typeof path !== 'string' || !path) return null;
    const hit = mediaUrls.get(path); if (hit && hit.until > Date.now()) return hit.url;
    try { const { data: d, error } = await cl.storage.from(MEDIA_BUCKET).createSignedUrl(path, 600); if (error || !d || !d.signedUrl) return null; mediaUrls.set(path, { url: d.signedUrl, until: Date.now() + 540000 }); return d.signedUrl; } catch (e) { return null; }
  }
  // a customer's WhatsApp media: the server fetches it from Meta once and signs it (cs-whatsapp media_url)
  async function inboundMediaUrl(messageId) {
    const B = window.IBBusy; const p = invoke({ action: 'media_url', message_id: messageId }, WA_FN); // behind the chat as it draws: no «بنحمّل…»
    const r = await (B && B.hush ? B.hush(p) : p); if (!r.ok) return r;
    return { ok: true, url: r.body.url, type: r.body.type || null };
  }
  // a channel thread without a customer (or on the wrong one) tied to an existing customer — RPC cs_link_contact (0064)
  async function linkContact(convId, customerId) {
    const cl = c(); if (!cl) return { ok: false, reason: 'network' };
    if (!can().reply) return { ok: false, reason: 'forbidden' };
    try {
      const { error } = await cl.rpc('cs_link_contact', { p_conversation: convId, p_customer: customerId });
      if (error) return fail(error);
      const v = conv(convId); if (v) { v.who = customerId; v.seg = v.seg === 'comments' ? v.seg : 'customers'; }
      log('cs.conv.link', String(customerId), 'cs_conversation', convId); emit({ conv: convId }); await refreshConv(convId); return { ok: true };
    } catch (e) { return { ok: false, reason: 'network' }; }
  }
  // the products a member may read from the mirror (products.view), cached briefly; the chat's order picker searches them by name / SKU
  let prodCache = null;
  async function productSearch(q) {
    const cl = c(); if (!cl) return { ok: false, reason: 'network', items: [] };
    try {
      if (!prodCache || prodCache.until < Date.now()) {
        const { data, error } = await cl.from('products').select('id, name, sku, price, sale_price, regular_price, type, lang, trashed_at').or('lang.is.null,lang.neq.ar').limit(500);
        if (error) return fail(error);
        prodCache = { until: Date.now() + 300000, items: (data || []).filter((r) => r.type !== 'variation' && r.trashed_at == null).map((r) => ({ id: r.id, name: r.name || '', sku: r.sku || '', price: numOrNull(r.sale_price) != null ? numOrNull(r.sale_price) : numOrNull(r.price), type: r.type || 'simple' })) };
      }
      const t = String(q || '').trim().toLowerCase();
      const items = t ? prodCache.items.filter((p) => p.name.toLowerCase().includes(t) || p.sku.toLowerCase().includes(t)) : prodCache.items;
      return { ok: true, items: items.slice(0, 20), total: prodCache.items.length };
    } catch (e) { return { ok: false, reason: 'network', items: [] }; }
  }
  // an order made on WooCommerce from the chat (woo-sync order_create — orders.status = F; pending, unpaid) → { id, number, url }
  async function createOrder({ customerId, items, note, conversationId } = {}) {
    const list = Array.isArray(items) ? items.filter((x) => x && Number(x.productId) > 0).map((x) => ({ product_id: Number(x.productId), variation_id: Number(x.variationId) > 0 ? Number(x.variationId) : null, qty: Math.max(1, Math.min(50, Number(x.qty) || 1)) })) : [];
    if (!customerId || !list.length) return { ok: false, reason: 'invalid', field: 'items' };
    const r = await invoke({ action: 'order_create', customer_id: customerId, items: list, note: note ? String(note).slice(0, 500) : undefined, conversation_id: conversationId || undefined }, 'woo-sync'); if (!r.ok) return r;
    if (r.body.result === 'skipped') return { ok: false, reason: 'invalid', message: 'الكتابة على الموقع متوقفة (WOO_PUSH_ENABLED) — الأوردر ماتعملش' };
    log('cs.order.create', String(r.body.number || r.body.id) + ' · ' + list.length, 'order', String(r.body.id)); return { ok: true, id: r.body.id, number: String(r.body.number || r.body.id), url: r.body.payment_url || null };
  }
  // 0284 (decision 4 — «يسأل مرة لما ملفه يتفتح»): a customer the panel opens with no Bosta rate yet (cu.brate === null) → woo-sync
  // bosta_rate asks Bosta once for his phone (the server stores it on him — the next opens read it with no call). Once a session for a
  // customer even when Bosta does not answer (the next session asks again); quiet — no «ثواني…» for a read the member did not ask for.
  // The answer fills its own cell (ib:cs-brate — block 20), never a redraw of the page: a whole redraw a second after the panel opened
  // closed a menu the member had just opened there (decision 7)
  const rateAsked = new Set();
  const FAILED_RATE = { rate: null, state: 'failed', trend: null, at: null };
  const rateTold = (id) => quiet(() => document.dispatchEvent(new CustomEvent('ib:cs-brate', { detail: { id } })));
  // Bosta said «too many» (decision 8 — the server answers «busy» and calls no more for a while): the cell stays «بنسأل بوسطة…» and the
  // ask goes again after a minute, twice at most in a visit (IB_RATE_RETRY_MS — the tests)
  const RATE_RETRIES = 2; const rateWait = () => (Number(window.IB_RATE_RETRY_MS) > 0 ? Number(window.IB_RATE_RETRY_MS) : 65000);
  async function bostaRate(id, retry) {
    const cu = customer(id);
    if (!cu || cu.brate !== null || (rateAsked.has(id) && !retry) || can().view === 'N') return { ok: false, reason: 'skip' };
    rateAsked.add(id);
    const B = window.IBBusy; const p = invoke({ action: 'bosta_rate', customer_id: id }, 'woo-sync');
    const r = await (B && typeof B.hush === 'function' ? B.hush(p) : p);
    if (!r.ok && r.code === 'busy' && (retry || 0) < RATE_RETRIES) { setTimeout(() => { bostaRate(id, (retry || 0) + 1); }, rateWait()); return { ok: false, reason: 'busy' }; }
    const now = customer(id) || cu;
    // Bosta did not answer (or the answer has no state): a dash that says so, kept for this visit (nothing stored — the next session asks again)
    const b = r.ok && r.body && r.body.state ? r.body : null;
    const brate = b ? { rate: b.rate == null ? null : Number(b.rate), state: b.state, trend: b.trend || null, at: b.at || null } : FAILED_RATE;
    rateGot.set(id, brate);
    if (now.brate === null || b) now.brate = brate;
    rateTold(id);
    return b ? { ok: true, brate } : (r.ok ? { ok: false, reason: 'invalid' } : r);
  }
  // the pay link of a pending order of this customer (woo-sync order_pay_link — read live from WooCommerce)
  async function payLink(orderId, customerId) {
    const r = await invoke({ action: 'order_pay_link', order_id: Number(orderId), customer_id: customerId || undefined }, 'woo-sync');
    if (!r.ok) return r.code === 'not_payable' ? { ok: false, reason: 'invalid', code: 'not_payable', message: 'الأوردر ده مش مستني دفع' } : r;
    log('cs.order.paylink', String(r.body.number || orderId), 'order', String(orderId)); return { ok: true, url: r.body.url, number: String(r.body.number || orderId) };
  }
  // a campaign's audience frozen and the campaign scheduled (cs_campaign_schedule — the phones and the consent are read on the server)
  async function scheduleCampaign(id, customerIds, atIso) {
    const cl = c(); if (!cl) return { ok: false, reason: 'network' };
    if (!can().manage) return { ok: false, reason: 'forbidden' };
    const ids = [...new Set((customerIds || []).filter((x) => /^[0-9a-f-]{36}$/i.test(String(x))))];
    if (!ids.length) return { ok: false, reason: 'invalid', field: 'audience' };
    try {
      const { data: n, error } = await cl.rpc('cs_campaign_schedule', { p_id: id, p_customers: ids, p_at: atIso || new Date().toISOString() });
      if (error) return fail(error);
      const k = (data.campaigns || []).find((x) => x.id === id); if (k) { k.status = 'مجدولة'; k.size = Number(n) || 0; k.scheduledAt = atIso || k.scheduledAt; }
      log('cs.campaign.schedule', String(n), 'cs_campaign', id); emit({ campaigns: true }); return { ok: true, size: Number(n) || 0 };
    } catch (e) { return { ok: false, reason: 'network' }; }
  }
  // the channels' state from the server (+ the configuration for the admin: the app secrets set?, the redirect, the webhook url, the page)
  async function channelStatus() {
    const r = await invoke({ action: 'status' });
    if (!r.ok) return r;
    const b = r.body; (Array.isArray(b.channels) ? b.channels : []).forEach(toMetaChannel);
    const out = { ok: true, linked: !!b.linked, configured: b.configured !== false, verifyConfigured: b.verify_configured !== false, loginConfig: b.login_config === true, subscribedFields: Array.isArray(b.subscribed_fields) ? b.subscribed_fields : null, missingPermissions: Array.isArray(b.missing_permissions) ? b.missing_permissions : null, resubscribed: b.resubscribed === true, redirect: typeof b.redirect === 'string' ? b.redirect : null, webhookUrl: typeof b.webhook_url === 'string' ? b.webhook_url : null, page: b.page && typeof b.page === 'object' ? b.page : null,
      igProbe: b.ig_probe && typeof b.ig_probe === 'object' ? b.ig_probe : null }; // 2026-11-29-cs-phase-2.md decision 6: the Instagram DMs check (the admin)
    emit({ channels: true }); return out;
  }
  // the admin: the Facebook dialog's url (the page sends the browser there; Meta comes back to app/meta-callback.html)
  async function connectStart(id) {
    if (!can().admin) return { ok: false, reason: 'forbidden' };
    const r = isWaId(id) ? await invoke({ action: 'connect_start', channel: id }, WA_FN) : await invoke({ action: 'connect_start', channel: META.includes(id) ? id : 'messenger' });
    if (!r.ok) return r;
    const url = typeof r.body.url === 'string' && /^https:\/\/www\.facebook\.com\//.test(r.body.url) ? r.body.url : null;
    if (!url) return { ok: false, reason: 'network' };
    log('cs.channel.link', 'start · ' + id, 'cs_channel', id);
    return { ok: true, url };
  }
  const linkOut = (b) => ({ ok: true, result: b.result === 'choose' ? 'choose' : 'ok', linked: !!b.linked, instagram: !!b.instagram, page: b.page && typeof b.page === 'object' ? b.page : null, pages: Array.isArray(b.pages) ? b.pages.map((p) => ({ id: String(p.id), name: String(p.name || p.id), ig: p.ig && typeof p.ig === 'object' ? p.ig : null })) : [] });
  // the callback page: the code + state → the page linked (or a list to pick from)
  async function connectCallback(code, state) {
    if (/^wa_/.test(String(state || ''))) { // decision 26: the WhatsApp sign-in
      const w = await invoke({ action: 'connect_callback', code: String(code || ''), state: String(state) }, WA_FN); if (!w.ok) return w;
      if (w.body.channel) toMetaChannel(w.body.channel); const chId = isWaId(w.body.channel_id) ? w.body.channel_id : 'wa1';
      log('cs.channel.link', 'linked · whatsapp', 'cs_channel', chId); emit({ channels: true });
      return { ok: true, result: 'ok', linked: !!w.body.linked, whatsapp: true, channel: chId, number: w.body.number || null, sync: w.body.sync || null };
    }
    const r = await invoke({ action: 'connect_callback', code: String(code || ''), state: String(state || '') });
    if (!r.ok) return r;
    const out = linkOut(r.body); (Array.isArray(r.body.channels) ? r.body.channels : []).forEach(toMetaChannel);
    if (out.result === 'ok') log('cs.channel.link', 'linked' + (out.page ? ' · ' + out.page.name : ''), 'cs_channel', 'messenger');
    emit({ channels: true }); return out;
  }
  // WhatsApp 1 on the Cloud API: its state (+ the configuration, the number on the Business app and the history's progress for the admin)
  const toHistory = (x) => (x && typeof x === 'object' ? { requestedAt: x.requested_at || null, progress: Number.isFinite(Number(x.progress)) ? Number(x.progress) : null, phase: Number.isFinite(Number(x.phase)) ? Number(x.phase) : null, done: x.done === true, error: typeof x.error === 'string' ? x.error : null } : null);
  const toNumber = (n) => { const m = n.meta_number && typeof n.meta_number === 'object' ? n.meta_number : null;
    return { id: String(n.id), name: String(n.name || n.id), aud: n.audience === 'vendors' || n.audience === 'team' ? n.audience : 'customers', kind: n.kind || 'none', status: n.status || 'disconnected', number: n.number || '', linked: n.linked === true,
      meta: m ? { display: m.display || null, name: m.name || null, bizApp: m.biz_app === true ? true : m.biz_app === false ? false : null } : null, error: n.number_error || null, history: toHistory(n.history), contacts: toHistory(n.contacts) }; };
  async function waCloudStatus() {
    const w = waWrites; const ask = ++waAsks; const r = await invoke({ action: 'status' }, WA_FN); if (!r.ok) return r;
    const b = r.body; const fresh = w === waWrites && ask > waHeld.cloudAsk; if (b.channel && fresh) toMetaChannel(b.channel); // (decision 9 above: an answer older than a write of this page changes nothing here)
    const n = b.number && typeof b.number === 'object' ? b.number : null;
    const numbers = (Array.isArray(b.numbers) ? b.numbers : []).filter((x) => x && isWaId(x.id)).map(toNumber); // 0214: every WhatsApp number
    if (fresh) numbers.forEach((x) => { const ch = data.channels[x.id]; if (!ch) return; const was = ch.status; ch.status = x.status || ch.status; if (x.number) ch.number = x.number; if (was !== ch.status) ch.last = ch.status === 'connected' ? '' : 'مش مربوط'; }); // its state and number — «since» stays
    const out = { ok: true, linked: !!b.linked, configured: b.configured !== false, configId: b.config_id === true, verifyConfigured: b.verify_configured !== false, webhookUrl: typeof b.webhook_url === 'string' ? b.webhook_url : null,
      number: n ? { display: n.display || null, name: n.name || null, bizApp: n.biz_app === true ? true : n.biz_app === false ? false : null } : null, history: toHistory(b.channel && b.channel.history), contacts: toHistory(b.channel && b.channel.contacts), numbers };
    if (fresh) { waHeld.cloud = out; waHeld.cloudAsk = ask; waHeld.at = Date.now();
      // a number another admin added, renamed or removed meanwhile: the page's own rows are read again
      const own = Object.keys(data.channels).filter(isWaId); const same = own.length === numbers.length && numbers.every((x) => { const ch = data.channels[x.id]; return ch && ch.name === x.name && ch.aud === x.aud && ch.kind === x.kind; });
      if (st === 'ready' && numbers.length && !same) await reloadChannels(); }
    emit({ channels: true }); waTell(); return out;
  }
  async function waSync(type, channel) {
    if (!can().admin) return { ok: false, reason: 'forbidden' };
    if (type !== 'history' && type !== 'contacts') return { ok: false, reason: 'invalid' };
    const ch = isWaId(channel) ? channel : 'wa1';
    const r = await invoke({ action: 'sync', type, channel: ch }, WA_FN); if (!r.ok) return r;
    log('cs.channel.sync', type, 'cs_channel', ch); return { ok: true };
  }
  // 0214 — the admin's numbers (cs_wa_number_add / _set / _remove): a number on Meta added with its kind and name; its kind and name
  // changed (the old conversations move with the kind — moved / kept back); an extra number never linked and with no conversation
  // removed. The kinds since 0215: the customers' · the makers' · the team's
  const AUDS = ['customers', 'vendors', 'team']; const AUD_MSG = 'اختار العملاء أو المبتكرين أو الفريق';
  // 0283 — what the number does: the alerts only · the auto-reply only · both (the default). A number that does the alerts only never
  // answers by itself, and one that does the auto-reply only never carries an alert (the engine reads the same column)
  const USES = ['alerts', 'auto', 'both']; const USES_MSG = 'اختار التنبيهات أو الرد الآلي أو الاتنين';
  const NUM_ERR = { 'invalid: audience': 'audience', 'invalid: name': 'name', 'invalid: fixed': 'channel', 'invalid: linked': 'linked', 'invalid: channel': 'channel', 'invalid: too many': 'full', 'invalid: kind': 'kind', 'invalid: uses': 'uses' }; // the SQL's words (0214 / 0215 / 0216)
  const numFail = (error) => { const m = String((error && error.message) || ''); const k = Object.keys(NUM_ERR).find((x) => m.includes(x));
    const field = k ? NUM_ERR[k] : null; const code = error && error.code;
    return { ok: false, reason: code === '42501' ? 'forbidden' : code === '23503' ? 'has_conversations' : field ? 'invalid' : 'network', field,
      message: code === '42501' ? 'الأدمن بس' : code === '23503' ? 'الرقم ده عليه محادثات — مايتمسحش (غيّر دوره أو سيبه)' : field === 'linked' ? 'الرقم مربوط — الغي ربطه الأول' : field === 'audience' ? AUD_MSG : field === 'name' ? 'الاسم من 2 لـ 60 حرف من غير < >' : field === 'full' ? 'وصلت لآخر رقم (99)' : field === 'uses' ? USES_MSG : field === 'channel' ? 'الرقم ده مايتعدّلش من هنا' : 'حصلت مشكلة — جرّب تاني' }; };
  async function reloadChannels() {
    const cl = c(); if (!cl) return; const w = waWrites;
    try {
      const { data: rowsC, error } = await chanRead(cl); if (error || !Array.isArray(rowsC) || w !== waWrites) return; // unreadable, or older than a write that reads them itself
      const now = Date.now(); const next = {}; rowsC.forEach((r) => { next[r.id] = toChannel(r, now); });
      Object.keys(data.channels).forEach((k) => delete data.channels[k]); Object.assign(data.channels, next); emit({ channels: true });
    } catch (e) { /* the cards keep their last state */ }
  }
  const waWrote = () => { waWrites += 1; return reloadChannels(); }; // a write of this page on a number: its rows are read again at once
  async function waNumberAdd({ audience, name, uses } = {}) {
    const cl = c(); if (!cl) return { ok: false, reason: 'network' }; if (!can().admin) return { ok: false, reason: 'forbidden' };
    if (!AUDS.includes(audience)) return { ok: false, reason: 'invalid', field: 'audience', message: AUD_MSG };
    if (uses !== undefined && !USES.includes(uses)) return { ok: false, reason: 'invalid', field: 'uses', message: USES_MSG };
    const nm = String(name || '').trim(); if (nm && (nm.length < 2 || nm.length > 60 || /[<>]/.test(nm))) return { ok: false, reason: 'invalid', field: 'name', message: 'الاسم من 2 لـ 60 حرف من غير < >' };
    try { const args = { p_audience: audience, p_name: nm || null }; let r = await cl.rpc('cs_wa_number_add', Object.assign({ p_uses: uses || 'both' }, args));
      if (r.error && String(r.error.code || '') === 'PGRST202') r = await cl.rpc('cs_wa_number_add', args); // before 0283
      if (r.error) return numFail(r.error); await waWrote(); return { ok: true, id: String(r.data) }; }
    catch (e) { return { ok: false, reason: 'network' }; }
  }
  async function waNumberSet(channel, { audience, name } = {}) {
    const cl = c(); if (!cl) return { ok: false, reason: 'network' }; if (!can().admin) return { ok: false, reason: 'forbidden' };
    if (!isWaId(channel)) return { ok: false, reason: 'invalid', field: 'channel' };
    if (!AUDS.includes(audience)) return { ok: false, reason: 'invalid', field: 'audience', message: AUD_MSG };
    const nm = String(name || '').trim(); if (nm && (nm.length < 2 || nm.length > 60 || /[<>]/.test(nm))) return { ok: false, reason: 'invalid', field: 'name', message: 'الاسم من 2 لـ 60 حرف من غير < >' };
    try { const { data: out, error } = await cl.rpc('cs_wa_number_set', { p_channel: channel, p_audience: audience, p_name: nm || null }); if (error) return numFail(error);
      await waWrote(); if (out && Number(out.moved) > 0) await load(); // the conversations that moved show on their new side
      return { ok: true, moved: Number(out && out.moved) || 0, kept: Number(out && out.kept) || 0, matched: Number(out && out.matched) || 0 }; }
    catch (e) { return { ok: false, reason: 'network' }; }
  }
  // 0283 — the number's job on its own (the kind and the name keep 0215's road): the engine reads the column at once
  async function waNumberUses(channel, uses) {
    const cl = c(); if (!cl) return { ok: false, reason: 'network' }; if (!can().admin) return { ok: false, reason: 'forbidden' };
    if (!isWaId(channel)) return { ok: false, reason: 'invalid', field: 'channel' };
    if (!USES.includes(uses)) return { ok: false, reason: 'invalid', field: 'uses', message: USES_MSG };
    try { const { error } = await cl.rpc('cs_wa_number_uses_set', { p_channel: channel, p_uses: uses });
      if (error) return String(error.code || '') === 'PGRST202' ? { ok: false, reason: 'invalid', field: 'uses', message: 'لسه مش متاح — محتاج آخر تحديث للسيستم' } : numFail(error);
      await waWrote(); return { ok: true, uses }; }
    catch (e) { return { ok: false, reason: 'network' }; }
  }
  // 0216 — «ربط» asks Meta or QR: a number that is not linked turns to the QR bridge (or back to Meta) before it is linked; one linked
  // (on Meta, or by QR even while offline) never turns — «الغي الربط» first
  async function waNumberKind(channel, kind) {
    const cl = c(); if (!cl) return { ok: false, reason: 'network' }; if (!can().admin) return { ok: false, reason: 'forbidden' };
    if (!isWaId(channel)) return { ok: false, reason: 'invalid', field: 'channel' };
    if (kind !== 'meta' && kind !== 'qr') return { ok: false, reason: 'invalid', field: 'kind' };
    try { const { error } = await cl.rpc('cs_wa_number_kind', { p_channel: channel, p_kind: kind }); if (error) return numFail(error); await waWrote(); return { ok: true, kind }; }
    catch (e) { return { ok: false, reason: 'network' }; }
  }
  async function waNumberRemove(channel) {
    const cl = c(); if (!cl) return { ok: false, reason: 'network' }; if (!can().admin) return { ok: false, reason: 'forbidden' };
    if (!isWaId(channel)) return { ok: false, reason: 'invalid', field: 'channel' };
    try { const { error } = await cl.rpc('cs_wa_number_remove', { p_channel: channel }); if (error) return numFail(error); delete data.channels[channel]; emit({ channels: true }); await waWrote(); return { ok: true }; }
    catch (e) { return { ok: false, reason: 'network' }; }
  }
  // a campaign's channel: a WhatsApp number of the customers' (which of them may, the admin says on the number — 0285), and the two of
  // Meta an old draft may still name (nothing was ever sent on them)
  const isCampChan = (id) => isWaId(id) || id === 'messenger' || id === 'instagram';
  async function connectPick(pageId) {
    const r = await invoke({ action: 'connect_pick', page_id: String(pageId || '') });
    if (!r.ok) return r;
    const out = linkOut(r.body); (Array.isArray(r.body.channels) ? r.body.channels : []).forEach(toMetaChannel);
    log('cs.channel.link', 'linked' + (out.page ? ' · ' + out.page.name : ''), 'cs_channel', 'messenger'); emit({ channels: true }); return out;
  }
  async function disconnect(id) {
    if (!can().admin) return { ok: false, reason: 'forbidden' };
    if (isWaId(id)) { // any WhatsApp number on Meta (0214); the makers' number goes back to QR so its next link chooses again
      const w = await invoke({ action: 'disconnect', channel: id }, WA_FN); if (!w.ok) return w;
      if (w.body.channel) toMetaChannel(w.body.channel); await waWrote();
      log('cs.channel.link', 'unlinked', 'cs_channel', id); emit({ channels: true }); return { ok: true, linked: false };
    }
    const r = await invoke({ action: 'disconnect' });
    if (!r.ok) return r;
    (Array.isArray(r.body.channels) ? r.body.channels : []).forEach(toMetaChannel);
    log('cs.channel.link', 'unlinked', 'cs_channel', 'messenger'); emit({ channels: true }); return { ok: true, linked: false };
  }
  // a comments conversation: a private reply (a DM to the commenter) and hiding the last comment
  async function commentPrivate(convId, text) {
    const v = conv(convId); if (!v || v.seg !== 'comments') return { ok: false, reason: 'invalid' };
    const r = await addMessage(convId, 'out', text, { private: true });
    if (!r.ok) return r;
    return deliverMeta(r.msg, 'comment_private');
  }
  // 29 Nov (Safwat — «امسح مجموعة كومنتات» → «من الفيسبوك والسيستم»): the selected comments threads leave the list at once, then
  // cs-channel comments_delete deletes their comments on Facebook / Instagram and off the inbox (25 a call); a reload after brings back
  // any Meta refused. cs.manage F.
  async function commentsDelete(ids) {
    if (!can().manage && !can().admin) return { ok: false, reason: 'forbidden' };
    const list = [...new Set((Array.isArray(ids) ? ids : []).map(String))].filter((id) => { const v = conv(id); return v && v.seg === 'comments'; });
    if (!list.length) return { ok: false, reason: 'invalid' };
    const gone = new Set(list); data.convs = data.convs.filter((v) => !gone.has(v.id)); emit({ comments: true });
    const out = { ok: true, deleted: 0, comments: 0, failed: [] };
    for (let i = 0; i < list.length; i += 25) {
      const part = list.slice(i, i + 25);
      const r = await invoke({ action: 'comments_delete', conversation_ids: part });
      const b = r.body && typeof r.body === 'object' ? r.body : {};
      if (Array.isArray(b.deleted)) out.deleted += b.deleted.length;
      out.comments += Number(b.comments) || 0;
      if (Array.isArray(b.failed)) b.failed.forEach((f) => out.failed.push({ id: String(f.id || ''), error: String(f.error || '') }));
      else if (!r.ok) part.forEach((id) => out.failed.push({ id, error: r.reason || 'network' }));
    }
    log('cs.comment.delete', out.deleted + ' · ' + out.comments, 'cs_conversation', 'comments');
    if (out.failed.length) { await load(); out.ok = out.deleted > 0; out.reason = out.deleted ? null : 'invalid'; out.message = out.deleted ? null : 'Meta رفضت المسح — جرّب تاني بعد شوية'; }
    return out;
  }
  async function commentHide(convId) {
    const v = conv(convId); if (!v || v.seg !== 'comments') return { ok: false, reason: 'invalid' };
    const r = await invoke({ action: 'comment_hide', conversation_id: convId });
    if (!r.ok) return { ok: false, reason: r.reason === 'refused' || r.reason === 'not_linked' ? 'invalid' : r.reason, message: refusalText(r) };
    log('cs.channel.hide', v.platform, 'cs_conversation', convId);
    await refreshConv(convId); emit({ conv: convId }); return { ok: true, hidden: r.body.hidden || null };
  }

  // ---------- Realtime: a change on the conversations or the messages → one load() a moment later ----------
  function subscribe() {
    const cl = c(); const cfg = window.IB_CONFIG || {};
    if (!settingsHook && window.IBLive && typeof window.IBLive.on === 'function') settingsHook = window.IBLive.on('settings', () => settingsAgain());
    if (!cl || (channel && live) || !myUid() || cfg.realtime === false) return; // IB_CONFIG.realtime === false: no socket (the mock)
    if (!channel) try {
      let ch = cl.channel('cs');
      const onChange = () => { onLive(); };
      ['cs_conversations', 'cs_messages'].forEach((table) => ['INSERT', 'UPDATE'].forEach((ev) => { ch = ch.on('postgres_changes', { event: ev, schema: 'public', table }, onChange); }));
      // a channel that errors or times out is dropped, so the next check (below) opens a fresh one
      channel = ch.subscribe((status) => { if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') { const dead = channel; channel = null; if (dead) quiet(() => Promise.resolve(cl.removeChannel(dead)).catch(() => {})); } });
    } catch (e) { channel = null; }
    // the live line (0038, 4 Nov — «لحظية كأنه شات»): the database broadcasts «changed» on «cs-inbox» after every write on the
    // conversations / messages (no content in it); the page reloads through its own RLS a moment later
    if (!live) {
      try {
        live = cl.channel('cs-inbox', { config: { private: true } }).on('broadcast', { event: 'changed' }, onLive) // 0039: members with cs.view only, nobody sends
          .subscribe((status) => { if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') { const dead = live; live = null; if (dead) quiet(() => Promise.resolve(cl.removeChannel(dead)).catch(() => {})); } });
      } catch (e) { live = null; }
    }
    // the safety net (3 Nov — a live Instagram message saved at 03:39 never reached the open page): every 10 s while the page is
    // shown, one tiny read of the newest conversation; newer than what is loaded → one load() (no redraw when nothing changed)
    if (!poll && typeof setInterval === 'function') poll = setInterval(() => { check(); }, POLL_MS);
    watchShown();
  }
  const POLL_MS = 10000;
  // usage plan decision 25: while the «cs-inbox» line is joined it brings every change, and the check only catches one it dropped —
  // so it reads once a minute then (every 10 s it was ≈ 2K requests a day); with the line down or still joining, every 10 s as before
  const CALM_MS = 60000; let checkedAt = 0;
  const calm = () => !!(live && live.state === 'joined') && Date.now() - checkedAt < CALM_MS;
  // one reload per burst, and at most one every 1.5 s however many pings arrive — a light one (above). A slow database is given
  // room: the next reload waits twice what the last one took (up to 20 s). A page nobody looks at does not reload at all: the
  // signal is remembered and one reload runs when it is shown again
  let lastLive = 0; let missed = false; let watching = false;
  const hidden = () => typeof document !== 'undefined' && document.visibilityState === 'hidden';
  const liveGap = () => Math.min(20000, Math.max(1500, 2 * lastLoadMs));
  // a reload behind the member's back raises no «ثواني…» pill: the signal that follows his own reply made it look like his reply
  // was still loading for as long as the reload took (Safwat 7 Dec — decision 5 of 2026-12-07-cs-chat-steady.md)
  const behind = (p) => { const B = typeof window !== 'undefined' ? window.IBBusy : null; return B && typeof B.hush === 'function' ? B.hush(p) : p; };
  // the 10 s check's own read too (Safwat 23 Dec — it landed right after a click on another page and «بنحمّل…» showed as if the
  // click were loading). A query builder sends its request again at every then(): it goes in as one promise, read once
  const quietRead = (fn) => behind(Promise.resolve().then(fn));
  function onLive() {
    if (hidden()) { missed = true; return; }
    if (timer) clearTimeout(timer); const wait = Math.max(250, lastLive + liveGap() - Date.now());
    timer = setTimeout(() => { timer = null; if (hidden()) { missed = true; return; } if (st === 'ready') { lastLive = Date.now(); behind(load({ light: true })); } }, wait);
  }
  function watchShown() {
    if (watching || typeof document === 'undefined' || !document.addEventListener) return; watching = true;
    document.addEventListener('visibilitychange', () => { if (!hidden() && missed) { missed = false; onLive(); } });
  }
  async function check() {
    if (st !== 'ready' || (typeof document !== 'undefined' && document.visibilityState === 'hidden')) return false;
    const cl = c(); if (!cl) return false;
    if (!channel || !live) subscribe();
    if (calm()) return false;
    checkedAt = Date.now();
    try {
      const { data: rows, error } = await quietRead(() => cl.from('cs_conversations').select('updated_at').order('updated_at', { ascending: false }).limit(1));
      if (error || !rows || !rows.length || !rows[0].updated_at) return false;
      const latest = Date.parse(rows[0].updated_at); const mine = data.convs.reduce((m, v) => Math.max(m, Date.parse(v.updatedAt || '') || 0), 0);
      if (!(latest > mine)) return false;
      await behind(load({ light: true })); return true;
    } catch (e) { return false; }
  }
  function unsubscribe() {
    const ch = channel; channel = null; const lv = live; live = null; if (timer) { clearTimeout(timer); timer = null; } if (poll) { clearInterval(poll); poll = null; }
    [ch, lv].forEach((x) => { if (x && c()) { try { Promise.resolve(c().removeChannel(x)).catch(() => {}); } catch (e) { /* already closed */ } } });
  }


  // ---------- the auto-reply page (phase 6.5, 0058): templates · quick replies · rules · the sending settings ----------
  const TPL_COLS = 'id, lib, name, cat, tone, body, trig_kind, trig_on, trig_when, channels, quick_key, wa_template, wa_vars, used, active, created_at, updated_at';
  const QUICK_COLS = 'id, key, label, text, created_at, updated_at';
  const RULE_COLS = 'id, name, grp, event, event_to, conds, action, template_id, role_id, tag, delay_min, once, ticket_if_silent, enabled, runs, last_run_at, created_at, updated_at';
  const RUN_COLS = 'id, rule_id, entity, result, code, due_at, at';
  const TONE_OF = { 'حالة الأوردر': 'brand', 'متابعة': 'orange', 'شكاوى': 'error', 'تسويق': 'gold', 'أوردرات فرعية': 'brand', 'تأخير': 'error', 'تحويلات': 'success', 'جودة': 'info' };
  const LIBS = ['customers', 'vendors']; const TRIG_KINDS = ['auto', 'manual', 'campaign'];
  const EVENTS = ['status', 'sub', 'first', 'afterhours', 'cart', 'transfer']; const ACTIONS = ['send', 'ticket', 'assign', 'tag'];
  const EVENT_LABEL = { status: 'حالة الأوردر اتغيرت', sub: 'أوردر فرعي اتعمل', first: 'أول رسالة من رقم جديد', afterhours: 'رسالة خارج مواعيد العمل', cart: 'سلة متروكة', transfer: 'تحويل اتسجل' };
  const ACTION_LABEL = { send: 'ابعت قالب', ticket: 'افتح طلب', assign: 'عيّن لدور', tag: 'ضيف تاج' };
  const DELAYS = [[0, 'فوراً (في مواعيد الإرسال)'], [5, 'بعد 5 دقايق'], [60, 'بعد ساعة'], [1440, 'بعد يوم']];
  const delayLabel = (m) => { const d = DELAYS.find((x) => x[0] === Number(m)); return d ? d[1] : 'بعد ' + Number(m) + ' دقيقة'; };
  const QUICK_KEY = /^\/\S{1,39}$/; const WA_TPL = /^[a-z0-9_]{1,120}$/;
  const D = () => window.IbtekrCS || {};
  const roleName = (id) => { const R = window.IBDirectory && window.IBDirectory.roles ? quiet(() => window.IBDirectory.roles()) : null; const r = Array.isArray(R) ? R.find((x) => x.id === id) : null; return r ? r.name : id || ''; };
  function toTemplate(r) {
    const trig = { cat: r.cat, trigKind: r.trig_kind || 'manual', trigOn: Array.isArray(r.trig_on) ? r.trig_on : [], trigWhen: r.trig_when || 'فورًا' };
    return { id: r.id, lib: r.lib || 'customers', name: r.name || '', cat: r.cat || 'متابعة', tone: r.tone || TONE_OF[r.cat] || 'brand', body: r.body || '', trigger: D().triggerText ? D().triggerText(trig) : '', used: num(r.used), channels: r.channels || 'كل القنوات',
      key: r.quick_key || '', trigKind: trig.trigKind, trigOn: trig.trigOn.slice(), trigWhen: trig.trigWhen, waTemplate: r.wa_template || '', waVars: Array.isArray(r.wa_vars) ? r.wa_vars.slice() : [], active: r.active !== false, draft: r.active === false, createdAt: r.created_at || '', updatedAt: r.updated_at || '' };
  }
  function tplColumns(t) {
    return { lib: t.lib, name: String(t.name || '').trim(), cat: t.cat, tone: t.tone || TONE_OF[t.cat] || 'brand', body: String(t.body || '').trim(), trig_kind: t.trigKind || 'manual', trig_on: t.trigKind === 'auto' && Array.isArray(t.trigOn) ? t.trigOn.slice(0, 10) : [], trig_when: t.trigWhen || 'فورًا',
      channels: t.channels || (t.lib === 'vendors' ? 'واتساب 2' : 'كل القنوات'), quick_key: t.key ? String(t.key).trim() : null, wa_template: t.waTemplate ? String(t.waTemplate).trim() : null, wa_vars: Array.isArray(t.waVars) ? t.waVars.slice(0, 10) : [], active: t.active !== false };
  }
  function validateTemplate(t) {
    const e = {}; const name = String(t.name || '').trim(); const body = String(t.body || '').trim();
    if (!name) e.name = 'اكتب اسم القالب'; else if (name.length > 120) e.name = 'الاسم طويل (120 حرف)';
    if (!body) e.body = 'اكتب نص الرسالة'; else if (body.length > 1024) e.body = 'النص طويل (1024 حرف)';
    if (!LIBS.includes(t.lib)) e.lib = 'اختار المكتبة';
    if (!TRIG_KINDS.includes(t.trigKind || 'manual')) e.trigKind = 'اختار نوع الإرسال';
    if ((t.trigKind || 'manual') === 'auto' && !(Array.isArray(t.trigOn) && t.trigOn.length)) e.trigOn = 'اختار مشغّل واحد على الأقل';
    else if (D().validateTrigger) Object.assign(e, D().validateTrigger({ cat: t.cat, trigKind: t.trigKind || 'manual', trigOn: t.trigOn || [] }));
    if (t.key && !QUICK_KEY.test(String(t.key).trim())) e.key = 'الاختصار لازم يبدأ بـ / وبعده كلمة من غير مسافات';
    if (t.waTemplate && !WA_TPL.test(String(t.waTemplate).trim())) e.waTemplate = 'اسم قالب Meta: حروف إنجليزي صغيرة وأرقام و_ بس';
    if (t.waTemplate && Array.isArray(t.waVars)) { const vars = []; body.replace(/\{([^{}]+)\}/g, (m, k) => { if (!vars.includes(k)) vars.push(k); return m; }); const bad = t.waVars.find((k) => !vars.includes(k)); if (bad) e.waVars = 'المتغير {' + bad + '} مش في النص'; }
    return e;
  }
  const toQuick = (r) => ({ id: r.id, key: r.key || '', label: r.label || '', text: r.text || '' });
  function validateQuick(q) { const e = {}; if (!QUICK_KEY.test(String(q.key || '').trim())) e.key = 'الاختصار لازم يبدأ بـ / وبعده كلمة'; if (!String(q.label || '').trim()) e.label = 'اكتب الوصف'; if (!String(q.text || '').trim()) e.text = 'اكتب النص'; else if (String(q.text).trim().length > 1024) e.text = 'النص طويل (1024 حرف)'; return e; }
  function ruleLogic(r, tplName) {
    const when = r.event === 'status' ? 'الأوردر بقى «' + (r.to || '') + '»' : EVENT_LABEL[r.event] || r.event;
    const conds = (r.conds || []).length ? ' و' + r.conds.map((c) => c.join(' ')).join(' و') : '';
    const target = r.action === 'send' ? (tplName ? ' «' + tplName + '»' : r.event === 'afterhours' ? ' «نص خارج المواعيد»' : '') : r.action === 'assign' ? ' «' + roleName(r.roleId) + '»' : r.action === 'tag' ? ' «' + (r.tag || '') + '»' : '';
    return 'لما: ' + when + conds + ' ← ' + (ACTION_LABEL[r.action] || r.action) + target + ' · ' + delayLabel(r.delayMin) + (r.once ? ' · مرة واحدة' : '') + (r.ticket ? ' · مردّش 24 ساعة → طلب' : '');
  }
  const ruleStats = (r) => (!r.on ? (r.runs ? 'متوقفة · اتنفذت ' + r.runs + ' مرة' : 'متوقفة') : r.runs ? 'اتنفذت ' + r.runs + ' مرة' + (r.lastRunAt ? ' · آخر مرة ' + timeLabel(ms(r.lastRunAt), Date.now()) : '') : 'شغالة — لسه ما اتنفذتش');
  function toRule(r, templates) {
    const tpl = (templates || []).find((t) => t.id === r.template_id);
    const v = { id: r.id, name: r.name || '', group: r.grp || '', event: r.event, to: r.event_to || '', conds: Array.isArray(r.conds) ? r.conds.map((c) => (Array.isArray(c) ? c.slice(0, 3).map(String) : [])).filter((c) => c.length === 3) : [], action: r.action || 'send', tpl: r.template_id || '', tplName: tpl ? tpl.name : '',
      roleId: r.role_id || '', tag: r.tag || '', delayMin: num(r.delay_min), once: r.once !== false, ticket: !!r.ticket_if_silent, on: !!r.enabled, runs: num(r.runs), lastRunAt: r.last_run_at || null, createdAt: r.created_at || '' };
    v.logic = ruleLogic(v, v.tplName); v.stats = ruleStats(v); return v;
  }
  function ruleColumns(v) {
    return { name: String(v.name || '').trim(), grp: v.group ? String(v.group).trim().slice(0, 80) : null, event: v.event, event_to: v.event === 'status' ? String(v.to || '').trim() || null : null, conds: (v.conds || []).map((c) => c.slice(0, 3).map((x) => String(x))), action: v.action,
      template_id: v.action === 'send' && v.tpl ? v.tpl : null, role_id: v.action === 'assign' ? v.roleId || null : null, tag: v.action === 'tag' ? String(v.tag || '').trim() || null : null, delay_min: Math.max(0, Math.min(10080, num(v.delayMin))), once: v.once !== false, ticket_if_silent: !!v.ticket, enabled: !!v.on };
  }
  function validateRule(v) {
    const e = {}; if (!String(v.name || '').trim()) e.name = 'اكتب اسم القاعدة'; else if (String(v.name).trim().length > 120) e.name = 'الاسم طويل (120 حرف)';
    if (!EVENTS.includes(v.event)) e.event = 'اختار الحدث'; if (v.event === 'status' && !String(v.to || '').trim()) e.to = 'اختار الحالة';
    if (!ACTIONS.includes(v.action)) e.action = 'اختار الإجراء';
    if (v.action === 'send' && !v.tpl && v.event !== 'afterhours') e.tpl = 'اختار القالب';
    if (v.action === 'assign' && !v.roleId) e.roleId = 'اختار الدور'; if (v.action === 'tag' && !String(v.tag || '').trim()) e.tag = 'اكتب التاج';
    if ((v.conds || []).some((c) => !Array.isArray(c) || c.length !== 3 || c.some((x) => !String(x || '').trim()))) e.conds = 'كل شرط لازم يبقى حقل وعلاقة وقيمة';
    if ((v.conds || []).length > 20) e.conds = 'لحد 20 شرط';
    return e;
  }
  function toAuto(j) {
    const x = j && typeof j === 'object' ? j : {}; const n = (v, def, lo, hi) => (Number.isFinite(Number(v)) && Number(v) >= lo && Number(v) <= hi ? Math.round(Number(v)) : def);
    const h = x.hours && typeof x.hours === 'object' ? x.hours : {}; const d = x.daily && typeof x.daily === 'object' ? x.daily : {}; const cart = x.cart && typeof x.cart === 'object' ? x.cart : {};
    const delayMin = n(x.delayMin, 20, 20, 600);
    return { live: x.live === true, hours: { from: n(h.from, 9, 0, 23), to: n(h.to, 22, 0, 24) }, delayMin, delayMax: Math.max(delayMin, n(x.delayMax, 60, 20, 3600)), daily: { wa1: n(d.wa1, 250, 1, 100000), wa2: n(d.wa2, 150, 1, 100000) },
      afterHoursText: typeof x.afterHoursText === 'string' && x.afterHoursText.trim() ? x.afterHoursText.trim().slice(0, 1024) : DEFAULT_AUTO.afterHoursText, cart: { afterMin: n(cart.afterMin, 60, 5, 10080) } };
  }
  async function saveTemplate(t) {
    const cl = c(); if (!cl) return { ok: false, reason: 'network' };
    if (!can().manage) return { ok: false, reason: 'forbidden' };
    const errs = validateTemplate(t); if (Object.keys(errs).length) return { ok: false, reason: 'invalid', errors: errs };
    const cols = tplColumns(t);
    try {
      const q = t.id ? cl.from('cs_templates').update(cols).eq('id', t.id) : cl.from('cs_templates').insert(cols);
      const { data: rows, error } = await q.select(TPL_COLS);
      if (error) return error.code === '23505' ? { ok: false, reason: 'invalid', errors: { key: 'الاختصار ده مستخدم في قالب تاني' } } : fail(error);
      if (!rows || !rows.length) return { ok: false, reason: 'forbidden' };
      const x = toTemplate(rows[0]); const i = data.templates.findIndex((y) => y.id === x.id); if (i >= 0) data.templates[i] = x; else data.templates.push(x);
      data.templates.sort((a, b) => a.name.localeCompare(b.name, 'ar'));
      data.rules.forEach((r) => { if (r.tpl === x.id) { r.tplName = x.name; r.logic = ruleLogic(r, x.name); } });
      log(t.id ? 'cs.template.edit' : 'cs.template.add', x.lib + ' · ' + x.name, 'cs_template', x.id); emit({ template: x.id }); return { ok: true, template: x };
    } catch (e) { return { ok: false, reason: 'network' }; }
  }
  async function deleteTemplate(id) {
    const cl = c(); if (!cl) return { ok: false, reason: 'network' };
    const t = data.templates.find((x) => x.id === id);
    if (data.rules.some((r) => r.tpl === id)) return { ok: false, reason: 'in_use' };
    try {
      const { data: rows, error } = await cl.from('cs_templates').delete().eq('id', id).select('id');
      if (error) return error.code === '23503' ? { ok: false, reason: 'in_use' } : fail(error);
      if (!rows || !rows.length) return { ok: false, reason: 'forbidden' };
      data.templates = data.templates.filter((x) => x.id !== id); log('cs.template.delete', t ? t.name : '', 'cs_template', id); emit({ template: id }); return { ok: true };
    } catch (e) { return { ok: false, reason: 'network' }; }
  }
  async function saveQuick(q) {
    const cl = c(); if (!cl) return { ok: false, reason: 'network' };
    if (!can().manage) return { ok: false, reason: 'forbidden' };
    const errs = validateQuick(q); if (Object.keys(errs).length) return { ok: false, reason: 'invalid', errors: errs };
    const cols = { key: String(q.key).trim(), label: String(q.label).trim(), text: String(q.text).trim() };
    try {
      const qq = q.id ? cl.from('cs_quick_replies').update(cols).eq('id', q.id) : cl.from('cs_quick_replies').insert(cols);
      const { data: rows, error } = await qq.select(QUICK_COLS);
      if (error) return error.code === '23505' ? { ok: false, reason: 'invalid', errors: { key: 'الاختصار ده موجود' } } : fail(error);
      if (!rows || !rows.length) return { ok: false, reason: 'forbidden' };
      const x = toQuick(rows[0]); const i = data.quick.findIndex((y) => y.id === x.id); if (i >= 0) data.quick[i] = x; else data.quick.push(x);
      data.quick.sort((a, b) => a.key.localeCompare(b.key, 'ar'));
      log(q.id ? 'cs.quick.edit' : 'cs.quick.add', x.key, 'cs_quick_reply', x.id); emit({ quick: x.id }); return { ok: true, quick: x };
    } catch (e) { return { ok: false, reason: 'network' }; }
  }
  async function deleteQuick(id) {
    const cl = c(); if (!cl) return { ok: false, reason: 'network' };
    const q = data.quick.find((x) => x.id === id);
    try {
      const { data: rows, error } = await cl.from('cs_quick_replies').delete().eq('id', id).select('id');
      if (error) return fail(error);
      if (!rows || !rows.length) return { ok: false, reason: 'forbidden' };
      data.quick = data.quick.filter((x) => x.id !== id); log('cs.quick.delete', q ? q.key : '', 'cs_quick_reply', id); emit({ quick: id }); return { ok: true };
    } catch (e) { return { ok: false, reason: 'network' }; }
  }
  async function saveRule(v) {
    const cl = c(); if (!cl) return { ok: false, reason: 'network' };
    if (!can().manage) return { ok: false, reason: 'forbidden' };
    const errs = validateRule(v); if (Object.keys(errs).length) return { ok: false, reason: 'invalid', errors: errs };
    const cols = ruleColumns(v);
    try {
      const q = v.id ? cl.from('cs_auto_rules').update(cols).eq('id', v.id) : cl.from('cs_auto_rules').insert(cols);
      const { data: rows, error } = await q.select(RULE_COLS);
      if (error) return fail(error);
      if (!rows || !rows.length) return { ok: false, reason: 'forbidden' };
      const x = toRule(rows[0], data.templates); const i = data.rules.findIndex((y) => y.id === x.id); if (i >= 0) data.rules[i] = x; else data.rules.push(x);
      log(v.id ? 'cs.rule.edit' : 'cs.rule.add', x.event + ' → ' + x.action + ' · ' + x.name + (x.on ? ' · شغالة' : ' · متوقفة'), 'cs_auto_rule', x.id); emit({ rule: x.id }); return { ok: true, rule: x };
    } catch (e) { return { ok: false, reason: 'network' }; }
  }
  async function setRuleOn(id, on) {
    const cl = c(); if (!cl) return { ok: false, reason: 'network' };
    if (!can().manage) return { ok: false, reason: 'forbidden' };
    const r = data.rules.find((x) => x.id === id); if (!r) return { ok: false, reason: 'notfound' };
    try {
      const { data: rows, error } = await cl.from('cs_auto_rules').update({ enabled: !!on }).eq('id', id).select(RULE_COLS);
      if (error) return fail(error);
      if (!rows || !rows.length) return { ok: false, reason: 'forbidden' };
      const x = toRule(rows[0], data.templates); const i = data.rules.findIndex((y) => y.id === x.id); if (i >= 0) data.rules[i] = x;
      log('cs.rule.toggle', x.name + (x.on ? ' · شغالة' : ' · وقفت'), 'cs_auto_rule', x.id); emit({ rule: x.id }); return { ok: true, rule: x };
    } catch (e) { return { ok: false, reason: 'network' }; }
  }
  async function deleteRule(id) {
    const cl = c(); if (!cl) return { ok: false, reason: 'network' };
    const r = data.rules.find((x) => x.id === id);
    try {
      const { data: rows, error } = await cl.from('cs_auto_rules').delete().eq('id', id).select('id');
      if (error) return fail(error);
      if (!rows || !rows.length) return { ok: false, reason: 'forbidden' };
      data.rules = data.rules.filter((x) => x.id !== id); log('cs.rule.delete', r ? r.name : '', 'cs_auto_rule', id); emit({ rule: id }); return { ok: true };
    } catch (e) { return { ok: false, reason: 'network' }; }
  }
  // the engine's log of a rule (cs.view): [{ at, entity, result, code, dueAt }] — ids and codes, never a text
  async function ruleRuns(id, limit) {
    const cl = c(); if (!cl) return [];
    try { const { data: rows, error } = await cl.from('cs_auto_runs').select(RUN_COLS).eq('rule_id', id).order('at', { ascending: false }).limit(limit || 30); if (error) return []; return (rows || []).map((r) => ({ id: r.id, at: r.at, entity: r.entity, result: r.result, code: r.code || '', dueAt: r.due_at || null })); } catch (e) { return []; }
  }
  // the sending settings (settings «cs».auto — the admin): the other keys of the row stay; live is a separate switch (setAutoLive)
  async function saveAutoSettings(v) {
    const cl = c(); if (!cl) return { ok: false, reason: 'network' };
    if (!can().admin) return { ok: false, reason: 'forbidden' };
    const cur = data.auto || DEFAULT_AUTO; const pre = toAuto(Object.assign({}, cur, v, { live: cur.live }));
    if (pre.hours.from === pre.hours.to) return { ok: false, reason: 'invalid', field: 'hours' };
    if (Number(v.delayMin) < 20) return { ok: false, reason: 'invalid', field: 'delayMin' };
    try {
      // the form's keys on the auto-reply's keys the row holds now; its switch (live) stays — setAutoLive's
      const w = await writeCs(cl, (row) => { const now = toAuto(row.auto); return Object.assign({}, row, { auto: Object.assign({}, row.auto && typeof row.auto === 'object' ? row.auto : {}, toAuto(Object.assign({}, now, v, { live: now.live }))) }); });
      if (!w.ok) return w;
      wrote(w.row); log('cs.auto.settings', ['hours', 'delay', 'daily', 'afterHoursText', 'cart'].filter((k) => k in v).join(', '), 'settings', 'cs'); emit({ auto: true }); return { ok: true, auto: data.auto };
    } catch (e) { return { ok: false, reason: 'network' }; }
  }
  async function setAutoLive(on) {
    const cl = c(); if (!cl) return { ok: false, reason: 'network' };
    if (!can().admin) return { ok: false, reason: 'forbidden' };
    try {
      // the switch only: the auto-reply's other keys stay what the row holds now
      const w = await writeCs(cl, (row) => Object.assign({}, row, { auto: Object.assign({}, toAuto(row.auto), row.auto && typeof row.auto === 'object' ? row.auto : {}, { live: !!on }) }));
      if (!w.ok) return w;
      wrote(w.row); log('cs.auto.live', on ? 'on' : 'off', 'settings', 'cs'); emit({ auto: true }); return { ok: true, live: !!on };
    } catch (e) { return { ok: false, reason: 'network' }; }
  }
  // the engine's function: status (cs.view) and a run by hand (the admin; dry = a preview)
  async function autoStatus() { const cl = c(); if (!cl) return { ok: false, reason: 'network' }; try { const { data: d, error } = await cl.functions.invoke('cs-auto', { body: { action: 'status' } }); if (error) return { ok: false, reason: 'network' }; return Object.assign({ ok: d && d.result === 'ok' }, d || {}); } catch (e) { return { ok: false, reason: 'network' }; } }
  async function autoTick(dry) { const cl = c(); if (!cl) return { ok: false, reason: 'network' }; if (!can().admin) return { ok: false, reason: 'forbidden' }; try { const { data: d, error } = await cl.functions.invoke('cs-auto', { body: { action: 'tick', dry: !!dry } }); if (error) return { ok: false, reason: 'network' }; log('cs.auto.tick', dry ? 'dry' : 'run', 'settings', 'cs'); return Object.assign({ ok: !!(d && (d.result === 'ok' || d.result === 'dry')) }, d || {}); } catch (e) { return { ok: false, reason: 'network' }; } }
  // the composer's «/» answers: the quick replies + the templates with a key (block 19's quickReplies over them)
  const quickList = () => data.quick.map((q) => ({ key: q.key, label: q.label, text: q.text, kind: 'quick' })).concat(data.templates.filter((t) => t.key).map((t) => ({ key: t.key, label: t.name, text: t.body, kind: 'template', id: t.id })));

  window.IBCS = { load, clear, subscribe, unsubscribe, check, state: () => st, data, can, agents, customer, shownName, PLACEHOLDER_NAMES, conv, withDays, timeLabel, clock,
    send, note, event, deleteMessages, setStatus, assign, setConvTags, snooze, setUnread, close, open, openNumber, openFor, phoneOk, waHistory, HISTORY_DAYS, refreshConv, sendMedia, mediaWhy, mediaUrl, shareFile, SHARE_DAYS, inboundMediaUrl, linkContact, productSearch, createOrder, payLink,
    addCustomer, importCustomers, updateCustomer, setMood, setTags, block, addNote, setOverride, rateCustomer, merge, bostaRate,
    saveSegment, deleteSegment, saveCampaign, setCampaignStatus, deleteCampaign, saveSettings, campaignTest, setLive,
    saveTemplate, deleteTemplate, saveQuick, deleteQuick, saveRule, setRuleOn, deleteRule, ruleRuns, saveAutoSettings, setAutoLive, autoStatus, autoTick, quickList,
    toTemplate, toQuick, toRule, toAuto, tplColumns, ruleColumns, validateTemplate, validateQuick, validateRule, ruleLogic, EVENTS, ACTIONS, EVENT_LABEL, ACTION_LABEL, DELAYS, DEFAULT_AUTO,
    channelStatus, connectStart, connectCallback, connectPick, disconnect, waCloudStatus, waSync, waNumberAdd, waNumberSet, waNumberUses, waNumberKind, waNumberRemove, isWaId, memberName, refreshCampaigns, commentPrivate, commentHide, commentsDelete, metaChannel, metaConnected, waStatus, waLogout, waNow, waRefresh, waLeft, scheduleCampaign,
    toCustomer, toConv, toMessage, toSegment, toCampaign, toChannel, toSettings, segColumns, campColumns, legacyFilters, provinceName, STATUSES, MOODS, UNASSIGNED, DEFAULT_SETTINGS };
})();
