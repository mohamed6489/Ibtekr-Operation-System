// Deleting a chat message (Safwat 19 Dec — «ضيف مسح الرسايل من الشات اني احدد رسالة و امسحها و لو مسحتها من الموبايل تتمسح من السيستم و
// كمان اقدر امسح رسالة من الجميع لو لسة في الوقت المسموح»; docs/superpowers/plans/2026-12-19-chat-delete.md). Not a block: block 20
// draws the chat and hands its log here (IBCsDelete.dress — the inbox and the chat popup alike), which adds:
//   the marks      for everyone who reads the chat — «‹العميل› مسح الرسالة دي من عنده» (his own delete: the message stays, by
//                  Safwat's answer), «بتتمسح من عند الجميع…» and «ماتمسحتش من عند ‹العميل›» with its reason
//   the ⋮          for the admin and cs.manage = F (his answer: «مديرين الخدمة والأدمن»): «مسح من السيستم» · «مسح لدى الجميع» ·
//                  «تحديد رسايل» — the last one ticks the message and shows a tick on every message, with the kit's own bar
//                  (K.Bulk — «محدد N رسالة» and the two deletes)
//   system         the message is gone from the chat for the whole team (0272 cs_messages_delete «system»); it is not deleted on
//                  the phone
//   everyone       our own message on a WhatsApp number linked by QR, connected, inside WhatsApp's window: the server keeps the
//                  ask, the bridge deletes it on WhatsApp and it goes here too; till then the message says so
// Every write is IBCS.deleteMessages (the adapter — rule 3); the rules below are pure (tests/domain/cs-delete.test.mjs).
(function (root) {
  'use strict';
  const WINDOW_MS = 48 * 60 * 60 * 1000; // WhatsApp's own window — 0272 cs_revoke_hours()
  const WAIT_MS = 20 * 60 * 1000;        // an ask the bridge did not take in that long has failed — cs-wa REVOKE_WAIT_MS
  const MAX = 50;                        // messages a call — 0272
  const KINDS = ['in', 'out', 'auto', 'note'];
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const WHO = { customers: 'العميل', vendors: 'المبتكر', team: 'العضو' };
  const whoOf = (conv) => WHO[conv && conv.seg] || 'العميل';

  // ---------------------------------------------------------------- the rules (pure)
  /** who deletes: the admin and cs.manage = F */
  const may = (can) => !!(can && (can.admin || can.manage));
  /** a row of the chat that can be deleted: a message the server keeps — never an event, a day line, a row still local; never a
   *  comments thread (those have their own delete, on the platform itself) */
  const deletable = (m, conv) => !!(m && conv && conv.seg !== 'comments' && KINDS.includes(m.t) && UUID.test(String(m.id || '')));
  /** where an ask «مسح لدى الجميع» stands: '' | 'pending' | 'failed'. One nobody took in WAIT_MS reads as failed — the server
   *  says the same at its next look */
  function revokeState(m, nowMs) {
    if (!m || !m.revoke) return '';
    if (m.revoke === 'failed') return 'failed';
    const t = Date.parse(m.revokeAt || '');
    return Number.isFinite(t) && nowMs - t > WAIT_MS ? 'failed' : 'pending';
  }
  /** why «مسح لدى الجميع» is not there for this message ('' = it is). channel = the conversation's number as the adapter keeps it */
  function revokeWhy(m, conv, channel, nowMs) {
    if (!deletable(m, conv)) return 'الرسالة دي مابتتمسحش';
    if (m.t === 'note') return 'دي ملاحظة داخلية — ماوصلتش لحد';
    if (m.t !== 'out' && m.t !== 'auto') return 'دي رسالة ' + whoOf(conv) + ' — هو اللي يمسحها من عند الجميع';
    if (!channel || channel.kind !== 'qr') return 'لأرقام واتساب المربوطة بالـ QR بس — امسحها من المنصة نفسها';
    if (!['sent', 'delivered', 'read'].includes(m.delivery)) return 'الرسالة ماتبعتتش';
    const t = Date.parse(m.at || '');
    if (!Number.isFinite(t) || nowMs - t > WINDOW_MS) return 'عدّى يومين على الرسالة — واتساب مابيمسحهاش من عند الجميع';
    if (channel.status !== 'connected') return 'الرقم مش متصل دلوقتي';
    if (revokeState(m, nowMs) === 'pending') return 'بتتمسح دلوقتي';
    return '';
  }
  // the server's «no» for one message (0272 cs_messages_delete)
  const WHY = {
    missing: 'الرسالة مش موجودة أو مش من حقك تمسحها',
    sending: 'الرسالة بتتبعت دلوقتي — جرّب بعد دقيقتين',
    not_ours: 'دي مش رسالة مننا — صاحبها هو اللي يمسحها من عند الجميع',
    channel: 'الرسالة دي مابتتمسحش من عند الجميع من السيستم (مش على رقم QR، أو اتبعتت أيام ربط Meta) — امسحها من الموبايل',
    not_sent: 'الرسالة ماتبعتتش',
    late: 'عدّى يومين على الرسالة — واتساب مابيمسحهاش من عند الجميع',
    offline: 'الرقم مش متصل دلوقتي',
    pending: 'الرسالة بتتمسح دلوقتي',
  };
  const whyWord = (code) => WHY[code] || 'الرسالة ماتمسحتش';
  // why an ask ended «failed» (cs-wa / the bridge)
  const FAIL = {
    timeout: 'جسر الواتساب ماردّش — جرّب تاني',
    late: 'عدّى يومين على الرسالة',
    no_id: 'الرسالة مالهاش رقم على واتساب (اتبعتت أيام ربط Meta) — امسحها من الموبايل',
    no_phone: 'المحادثة مالهاش رقم',
    audience: 'المحادثة مش من نوع الرقم ده',
    send_failed: 'واتساب مانفّذش المسح — جرّب تاني',
    bad_key: 'رقم الرسالة مش سليم',
    failed: 'المسح ماتمّش — جرّب تاني',
  };
  const failWord = (code) => FAIL[code] || FAIL.failed;
  /** what the server refused, in a line: one reason as it is, else a count for each */
  function refusedText(refused) {
    const by = new Map();
    for (const x of Array.isArray(refused) ? refused : []) { const w = whyWord(x && x.why); by.set(w, (by.get(w) || 0) + 1); }
    if (!by.size) return '';
    if (by.size === 1 && [...by.values()][0] === 1) return [...by.keys()][0];
    return [...by].map(([w, n]) => n + ' — ' + w).join(' · ');
  }
  const rules = { WINDOW_MS, WAIT_MS, MAX, may, deletable, revokeState, revokeWhy, whyWord, failWord, refusedText };
  if (typeof module === 'object' && module.exports) { module.exports = rules; return; }

  // ---------------------------------------------------------------- the chat
  const CS = () => root.IBCS || null;
  const toast = (t, kind) => { const K = root.IBKit; if (K && K.toast) K.toast(t, kind); };
  const many = (n, one, more) => (n === 1 ? one : n + ' ' + more);

  async function run(conv, ids, scope, redraw, done) {
    const A = CS(); if (!A || !A.deleteMessages) return;
    const r = await A.deleteMessages(conv.id, ids, scope);
    if (!r || !r.ok) {
      toast(r && r.reason === 'forbidden' ? 'المسح للأدمن ومديرين خدمة العملاء بس' : r && r.reason === 'not_ready' ? 'مسح الرسايل لسه ماتفعّلش على السيرفر' : 'ماقدرتش أمسح — جرّب تاني', 'error');
      return;
    }
    const n = r.gone.length + r.queued.length; const no = refusedText(r.refused);
    const ok = !n ? '' : scope === 'everyone' ? 'بنمسح ' + many(n, 'الرسالة', 'رسالة') + ' من عند الجميع…' : many(n, 'الرسالة اتمسحت', 'رسالة اتمسحوا') + ' من السيستم';
    if (done && n) done(no ? null : ok); // the kit's bar: the ticks go, and its own word when nothing was refused
    if (no) toast((ok ? ok + ' · ' : '') + no, n ? undefined : 'error'); else if (!done && ok) toast(ok, 'success');
    redraw();
  }
  const within = (ids) => { if (ids.length <= MAX) return true; toast('أقصى عدد في المرة ' + MAX + ' رسالة — شيل التحديد من شوية', 'error'); return false; };
  function askSystem(conv, ids, redraw, done) {
    const K = root.IBKit; if (!ids.length || !within(ids)) return;
    const n = ids.length;
    K.confirm({ title: n === 1 ? 'تمسح الرسالة دي من السيستم؟' : 'تمسح ' + n + ' رسالة من السيستم؟',
      text: (n === 1 ? 'الرسالة هتختفي' : 'الرسايل هتختفي') + ' من الشات عند كل الفريق ومش هترجع. ده مسح من السيستم بس — مش هتتمسح من الموبايل ولا من عند ' + whoOf(conv) + '.',
      okLabel: 'مسح من السيستم', okType: 'danger', onOk: () => run(conv, ids, 'system', redraw, done) });
  }
  function askEveryone(conv, channel, ids, redraw, done) {
    const K = root.IBKit; if (!ids.length || !within(ids)) return;
    const now = Date.now(); const byId = new Map((conv.msgs || []).map((m) => [String(m.id), m]));
    const why = ids.map((id) => revokeWhy(byId.get(String(id)), conv, channel, now));
    const can = ids.filter((_, i) => !why[i]); const left = ids.length - can.length;
    if (!can.length) { toast(ids.length === 1 ? why[0] : 'ولا رسالة من المحدد تتمسح من عند الجميع — ' + why[0], 'error'); return; }
    const n = can.length; const who = whoOf(conv);
    K.confirm({ title: n === 1 ? 'تمسح الرسالة من عند الجميع؟' : 'تمسح ' + n + ' رسالة من عند الجميع؟',
      text: (n === 1 ? 'الرسالة هتتمسح' : 'الرسايل هتتمسح') + ' من عند ' + who + ' ومن الموبايل ومن السيستم. لو ' + who + ' شافها قبل كده، المسح مش هيرجّع اللي شافه.'
        + (left ? ' ' + many(left, 'رسالة واحدة', 'رسالة') + ' من المحدد مش هتتمسح من عند الجميع وهتفضل زي ما هي.' : ''),
      okLabel: 'مسح لدى الجميع', okType: 'danger', onOk: () => run(conv, can, 'everyone', redraw, done) });
  }

  /** block 20 hands the chat's log here once it is drawn: the marks, the ⋮ of each message or its tick, and — returned — the bar of
   *  the ticked ones (null when there is none), which block 20 puts over the chat's box */
  function dress(log, conv, redraw) {
    const A = CS(); const K = root.IBKit; const U = root.IBUI;
    if (!A || !K || !U || !log || !conv) return null;
    const h = U.h; const now = Date.now(); const who = whoOf(conv);
    const byId = new Map((conv.msgs || []).map((m) => [String(m.id), m]));
    const rows = [...log.querySelectorAll('.brow[data-mid]')].map((el) => ({ el, m: byId.get(el.getAttribute('data-mid')) })).filter((x) => x.m);
    for (const { el, m } of rows) {
      const bub = el.querySelector('.bub'); if (!bub) continue;
      const meta = bub.querySelector('.meta');
      const put = (node) => { if (meta) bub.insertBefore(node, meta); else bub.append(node); };
      if (m.revoked) put(h('div', { class: 'bub-mark', 'data-msg-revoked': '' }, U.Icon('trash', 'sm'), who + ' مسح الرسالة دي من عنده'));
      const state = revokeState(m, now);
      if (state === 'pending') put(h('div', { class: 'bub-mark', 'data-msg-revoke': 'pending', role: 'status' }, U.Icon('clock', 'sm'), 'بتتمسح من عند الجميع…'));
      if (state === 'failed') put(h('div', { class: 'bub-mark err', 'data-msg-revoke': 'failed' }, U.Icon('alert', 'sm'), 'ماتمسحتش من عند ' + who + ' — ' + failWord(m.revoke === 'failed' ? m.revokeError : 'timeout')));
    }
    if (!may(A.can()) || conv.seg === 'comments') return null;
    const able = rows.filter((x) => deletable(x.m, conv)); if (!able.length) return null;
    const channel = A.data && A.data.channels ? A.data.channels[conv.channel] || null : null;
    const bulk = K.Bulk({ key: 'cs-del:' + conv.id, ids: able.map((x) => x.m.id), noun: 'رسالة', render: redraw, actions: [
      { id: 'del-system', label: 'مسح من السيستم', icon: 'trash', danger: true, run: (sel, done) => askSystem(conv, sel, redraw, done) },
      { id: 'del-everyone', label: 'مسح لدى الجميع', icon: 'trash', run: (sel, done) => askEveryone(conv, channel, sel, redraw, done) }] });
    const picking = bulk.sel.size > 0;
    for (const { el, m } of able) {
      const tools = h('div', { class: 'bub-tools', 'data-msg-tools': String(m.id) });
      if (picking) {
        tools.append(bulk.box(m.id, 'الرسالة')); el.classList.add('pick'); if (bulk.has(m.id)) el.classList.add('picked');
      } else {
        const why = revokeWhy(m, conv, channel, now);
        tools.append(K.RowMenu([
          { label: 'مسح من السيستم', icon: 'trash', danger: true, run: () => askSystem(conv, [m.id], redraw) },
          { label: 'مسح لدى الجميع', icon: 'trash', danger: !why, locked: !!why, hint: why || null, run: () => askEveryone(conv, channel, [m.id], redraw) },
          { label: 'تحديد رسايل', icon: 'check', run: () => { bulk.sel.add(String(m.id)); redraw(); } }], 'إجراءات الرسالة'));
      }
      el.append(tools);
    }
    const bar = bulk.bar();
    if (bar) { bar.classList.add('cs-selbar'); bar.setAttribute('data-msg-bar', ''); }
    return bar;
  }

  root.IBCsDelete = Object.freeze(Object.assign({}, rules, { dress }));
})(typeof window !== 'undefined' ? window : globalThis);
