/* IBCampaigns — اللي الحملات محتاجاه من السيرفر (صفوت 22 ديسمبر — docs/superpowers/plans/2026-12-22-campaign-safety.md): الحملات نفسها
   والشرايح والعملاء في IBCS (app/js/adapter/cs.js)، وهنا:
     load(force) / ensure()   cs_campaign_info (0285) → state(): { ready, missing, live — الإرسال شغّال؟, safety — المحفوظ زي ما هو, pace — سرعة
                              كل رقم حملات دلوقتي, open — Set بعملاء عندهم أوردر ما استلموش, recent — { عميل: آخر حملة }, wrote — Set اللي
                              كلّمونا على واتساب, orders — { حملة: [عدد, إيراد] } أو null من غير صلاحية الأوردرات }. الحدث ib:campaigns
     safety() / saveSafety(v) إعدادات منع الحظر جوه حدودها (IBCampSafety.clean) — الحفظ للأدمن، صف settings «campaign_safety» لوحده
     numbers()                أرقام واتساب العملاء، وكل رقم عليه «الحملات» ولا لأ · setJobs(channel, uses, campaigns) للأدمن
     setLive(on)              مفتاح الإرسال (الأدمن) · recipients(id, { status, from }) المستلمين صفحة صفحة بالسبب — من غير تليفون
     testText(channel, phone, text)  رسالة تجربة من رقم QR بنفس نص الحملة (محادثة على الرقم في الصندوق) */
(function () {
  'use strict';
  const PAGE = 100; const FRESH_MS = 60 * 1000;
  const c = () => (window.IBSupabase && window.IBSupabase.client) || null;
  const CS = () => window.IBCS || null;
  const may = () => (CS() && CS().can ? CS().can() : { view: 'N', manage: false, admin: false });
  const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  const list = (v) => (Array.isArray(v) ? v : []);
  const emit = (detail) => { try { document.dispatchEvent(new CustomEvent('ib:campaigns', { detail: detail || {} })); } catch (e) { /* no DOM */ } };
  const log = (action, detail, entity, id) => { try { const A = window.IBActivity; if (A && A.log) A.log(action, detail, { entity, entity_id: id }); } catch (e) { /* the save itself stands */ } };
  const noFn = (e) => !!e && (e.code === 'PGRST202' || e.code === '42883');
  const no = (reason, message) => ({ ok: false, reason, message });
  const failOf = (e) => no(e && (e.code === '42501' || e.code === 'PGRST301') ? 'forbidden' : e && e.code === '22023' ? 'invalid' : 'network');
  const uid = () => { const D = window.IBDirectory; const me = D && D.me ? D.me() : null; return (me && me.id) || ''; };
  const blank = () => ({ who: uid(), ready: false, missing: false, live: false, safety: null, pace: {}, open: new Set(), recent: {}, wrote: new Set(), orders: null, at: 0 });
  let info = blank(); let busy = null; let tried = 0;

  function take(d) {
    const x = isObj(d) ? d : {};
    info = { who: uid(), ready: true, missing: false, live: x.live === true, safety: isObj(x.safety) ? x.safety : null, pace: isObj(x.pace) ? x.pace : {}, open: new Set(list(x.open)), recent: isObj(x.recent) ? x.recent : {}, wrote: new Set(list(x.wrote)), orders: isObj(x.orders) ? x.orders : null, at: Date.now() };
  }
  function load(force) {
    const cl = c(); if (!cl || may().view === 'N') return Promise.resolve(info);
    if (busy) return force ? busy.then(() => load()) : busy;
    tried = Date.now();
    // the figures of the ones that run (or are about to) move on the server: read again with it
    const A = CS(); const moving = A && A.refreshCampaigns && A.data && list(A.data.campaigns).some((k) => k.status === 'شغالة' || k.status === 'مجدولة') ? A.refreshCampaigns() : null;
    busy = Promise.all([cl.rpc('cs_campaign_info'), moving]).then((r) => r[0]).then(({ data, error }) => {
      // before 0285 the function is not there: the page says so; a read that failed keeps what was known
      if (error) { if (noFn(error)) info = Object.assign(blank(), { ready: true, missing: true, at: Date.now() }); return; }
      take(data);
    }, () => { /* the network: what was known stays */ }).then(() => { busy = null; emit({ info: true }); return info; });
    return busy;
  }
  /** the page asks on each draw: read once, and again when what is kept is over a minute old (never a timer of its own) */
  const ensure = () => { const x = state(); if (!busy && Date.now() - Math.max(x.at, tried) > FRESH_MS) load(); return x; };
  const state = () => { if (info.who !== uid()) { info = blank(); tried = 0; } return info; }; // another member signed in: nothing of the last one's stays

  // ---- the safety settings
  const rules = () => window.IBCampSafety;
  const safety = () => rules().clean(info.safety);
  async function saveSafety(v) {
    const cl = c(); if (!cl) return no('network'); if (!may().admin) return no('forbidden');
    const errors = rules().errors(v); if (Object.keys(errors).length) return { ok: false, reason: 'invalid', errors };
    const next = rules().clean(v);
    try {
      const { error } = await cl.from('settings').upsert({ section: 'campaign_safety', data: next }, { onConflict: 'section' });
      if (error) return failOf(error);
      info.safety = next; log('cs.campaign.safety', next.on ? next.gapMin + '-' + next.gapMax + ' · ' + next.perHour + '/h · ' + next.perDay + '/d' : 'off', 'settings', 'campaign_safety'); emit({ safety: true });
      return { ok: true, safety: next };
    } catch (e) { return no('network'); }
  }
  async function setLive(on) {
    const A = CS(); if (!A) return no('network');
    const r = await A.setLive({ campaigns: on === true }); if (r.ok) { info.live = on === true; emit({ live: true }); }
    return r;
  }

  // ---- the numbers
  const isWa = (id) => /^wa[1-9]\d?$/.test(String(id));
  /** the customers' WhatsApp numbers, the ones that do the campaigns first */
  function numbers() {
    const ch = (CS() && CS().data && CS().data.channels) || {};
    return Object.values(ch).filter((x) => isWa(x.id) && (x.aud || 'customers') === 'customers' && x.kind !== 'none')
      .sort((a, b) => (b.campaigns === true) - (a.campaigns === true) || Number(String(a.id).slice(2)) - Number(String(b.id).slice(2)));
  }
  const JOB_WHY = { 'invalid: campaigns': 'الحملات بتطلع من رقم عملاء بس', 'invalid: uses': 'اختار شغلانة واحدة للرقم على الأقل' };
  async function setJobs(channel, uses, campaigns) {
    const cl = c(); if (!cl) return no('network'); if (!may().admin) return no('forbidden');
    if (!isWa(channel) || !['alerts', 'auto', 'both', 'none'].includes(uses) || (uses === 'none' && campaigns !== true)) return no('invalid', JOB_WHY['invalid: uses']);
    try {
      const { error } = await cl.rpc('cs_wa_number_jobs_set', { p_channel: channel, p_uses: uses, p_campaigns: campaigns === true });
      if (error) { if (noFn(error)) return no('invalid', 'محتاجة تحديث قاعدة البيانات (0285) — كلّم المبرمج'); const why = JOB_WHY[String(error.message || '').trim()]; return why ? no('invalid', why) : failOf(error); }
      const x = CS() && CS().data.channels[channel]; if (x) { x.uses = uses; x.campaigns = campaigns === true; }
      emit({ numbers: true }); return { ok: true };
    } catch (e) { return no('network'); }
  }

  // ---- who got it and who did not: a page of rows, the ones that went first; the name comes from the customers the page holds
  const SENT = ['sent', 'delivered', 'read', 'replied', 'ordered'];
  async function recipients(id, opt) {
    const cl = c(); if (!cl) return no('network'); const o = opt || {}; const from = Math.max(0, Number(o.from) || 0);
    try {
      let q = cl.from('cs_campaign_recipients').select('id, customer_id, status, at, reply, error', { count: 'exact' }).eq('campaign_id', id);
      if (o.status === 'went') q = q.in('status', SENT); else if (o.status) q = q.eq('status', o.status);
      const { data, error, count } = await q.order('at', { ascending: false, nullsFirst: false }).order('id').range(from, from + PAGE - 1);
      if (error) return failOf(error);
      return { ok: true, total: count == null ? list(data).length : count, from, rows: list(data).map((r) => ({ id: r.id, who: r.customer_id, status: r.status, at: r.at || null, reply: r.reply || '', why: r.error || '' })) };
    } catch (e) { return no('network'); }
  }

  /** a campaign's words to a number typed, from a number by QR: the thread of that phone (cs_conv_open_number), then the message in it */
  async function testText(channel, phone, text) {
    const A = CS(); if (!A || !may().manage) return no('forbidden');
    const body = String(text == null ? '' : text).trim(); if (!body) return no('invalid', 'اكتب نص الرسالة الأول');
    const o = await A.openNumber(channel, phone); if (!o.ok) return o;
    const r = await A.send(o.conv.id, body); return r.ok ? { ok: true, conv: o.conv.id } : r;
  }

  window.IBCampaigns = { PAGE, load, ensure, state, safety, saveSafety, setLive, numbers, setJobs, recipients, testText };
})();
