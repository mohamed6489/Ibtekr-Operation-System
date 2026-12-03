import { test } from 'node:test'; import assert from 'node:assert/strict';
import { normPhone, phoneOfJid, jidOfPhone, parseInbound, parseState, isOptOut, campaignText, cairoDayStart, paceOk, shouldStop, sameSecret, OPT_OUT, CHANNELS, SEG_OF, PACED, STALE_AUTO_MS, outboxPlan, downSince } from '../../supabase/functions/_shared/cs-wa.js';
// WhatsApp by QR (phase 6.4) and the campaigns' sending (6.3): the pure part of cs-wa.

test('the phone of a WhatsApp id and back (Egypt local ↔ international); groups / broadcasts are not people', () => {
  assert.equal(phoneOfJid('201012345678@s.whatsapp.net'), '01012345678');
  assert.equal(phoneOfJid('201012345678:12@s.whatsapp.net'), '01012345678', 'a device suffix');
  assert.equal(phoneOfJid('120363012345@g.us'), null);
  assert.equal(phoneOfJid('status@broadcast'), null);
  assert.equal(jidOfPhone('01012345678'), '201012345678@s.whatsapp.net');
  assert.equal(jidOfPhone('٠١٠١٢٣٤٥٦٧٨'), '201012345678@s.whatsapp.net', 'Arabic-Indic digits');
  assert.equal(jidOfPhone('+966501234567'), '966501234567@s.whatsapp.net');
  assert.equal(jidOfPhone('12'), null);
  assert.equal(normPhone('0020 101 234 5678'), '01012345678');
});

test('the bridge bodies are checked: an inbound message (text or media label), a state with a clean SVG only', () => {
  const ev = parseInbound({ channel: 'wa1', jid: '201012345678@s.whatsapp.net', id: '3EB0ABC123', fromMe: false, name: 'نهى', text: '  بكام؟ ', at: 1762000000 });
  assert.deepEqual([ev.phone, ev.text, ev.at, ev.fromMe, ev.name], ['01012345678', 'بكام؟', 1762000000000, false, 'نهى']);
  assert.equal(parseInbound({ channel: 'wa1', jid: '201012345678@s.whatsapp.net', id: '3EB0ABC124', kind: 'image', text: '' }).text, '[صورة]');
  assert.equal(parseInbound({ channel: 'wa9', jid: '201012345678@s.whatsapp.net', id: '3EB0ABC125' }), null, 'an unknown channel (wa3 is the orders\' number since 0180)');
  assert.equal(parseInbound({ channel: 'wa1', jid: '120363@g.us', id: '3EB0ABC126' }), null);
  assert.equal(parseInbound({ channel: 'wa1', jid: '201012345678@s.whatsapp.net', id: 'x y' }), null);
  const s = parseState({ channel: 'wa2', status: 'qr', qr_svg: '<svg viewBox="0 0 10 10"><path d="M0 0h1v1H0z"/></svg>' });
  assert.ok(s.qr_svg.startsWith('<svg'));
  assert.equal(parseState({ channel: 'wa2', status: 'qr', qr_svg: '<svg onload="alert(1)"></svg>' }).qr_svg, null, 'an SVG with a handler is dropped');
  assert.equal(parseState({ channel: 'wa2', status: 'qr', qr_svg: '<svg><script>x</script></svg>' }).qr_svg, null);
  assert.equal(parseState({ channel: 'wa1', status: 'connected', phone: '201012345678', qr_svg: '<svg/>' }).qr_svg, null, 'no QR once connected');
  assert.equal(parseState({ channel: 'wa1', status: 'connected', phone: '201012345678' }).phone, '01012345678');
  assert.equal(parseState({ channel: 'wa1', status: 'hacked' }), null);
});

test('the campaign text: the first name, the code, the opt-out line once; «إيقاف» is an opt-out', () => {
  assert.equal(campaignText('أهلا {اسم_العميل}! كود {كود_الخصم}', { name: 'نهى حسن', code: 'IB10' }), 'أهلا نهى! كود IB10\n\n' + OPT_OUT);
  assert.equal(campaignText('عرض — اكتب إيقاف للإلغاء', {}), 'عرض — اكتب إيقاف للإلغاء');
  assert.ok(isOptOut(' إيقاف ')); assert.ok(isOptOut('STOP')); assert.ok(!isOptOut('مش عايز أوقف الأوردر'));
});

test('the pacing: the day starts at Cairo midnight (summer and winter), the cap and the pause; the auto stop', () => {
  assert.equal(cairoDayStart('2026-11-04T05:00:00Z'), '2026-11-03T22:00:00.000Z', 'winter: +2');
  assert.equal(cairoDayStart('2026-07-04T05:00:00Z'), '2026-07-03T21:00:00.000Z', 'summer: +3');
  assert.deepEqual(paceOk({ sentToday: 300, cap: 300, lastAt: null, minDelayS: 20, nowMs: 0 }), { ok: false, reason: 'cap' });
  assert.equal(paceOk({ sentToday: 1, cap: 300, lastAt: 1000, minDelayS: 20, nowMs: 11000 }).reason, 'delay');
  assert.deepEqual(paceOk({ sentToday: 1, cap: 300, lastAt: 1000, minDelayS: 20, nowMs: 21000 }), { ok: true });
  assert.ok(!shouldStop({ sent: 10, failed: 5 }), 'not before 20 sends');
  assert.ok(shouldStop({ sent: 95, failed: 5 }));
  assert.ok(!shouldStop({ sent: 99, failed: 1 }));
});

test('the bridge secret: constant-time, never a short one', () => {
  const s = 'x'.repeat(40);
  assert.ok(sameSecret(s, s)); assert.ok(!sameSecret(s + 'y', s)); assert.ok(!sameSecret('', s)); assert.ok(!sameSecret('short', 'short'));
});

// 2026-11-30-wa-orders.md decisions 1, 3 and 5: the orders' number (wa3) on the bridge — a customers' channel, one automatic message a
// call, none older than 12 hours; down_since = when a linked number left «connected»
test('the orders\' number: a customers\' channel the bridge may report on', () => {
  assert.deepEqual(CHANNELS, ['wa1', 'wa2', 'wa3']); assert.equal(SEG_OF.wa3, 'customers'); assert.equal(SEG_OF.wa2, 'vendors'); assert.deepEqual(PACED, ['wa2', 'wa3']);
  assert.equal(parseInbound({ channel: 'wa3', jid: '201012345678@s.whatsapp.net', id: 'ABCD1234', text: 'تمام' }).phone, '01012345678');
  assert.equal(parseState({ channel: 'wa3', status: 'connected', phone: '201012345678' }).phone, '01012345678');
  assert.equal(parseInbound({ channel: 'wa9', jid: '201012345678@s.whatsapp.net', id: 'ABCD1234', text: 'x' }), null);
});

test('the outbox: on the orders\' number one automatic message a call, the team\'s replies all, none older than 12 hours; a claimed one waits', () => {
  const now = Date.parse('2026-11-30T12:00:00Z'); const at = (minAgo) => new Date(now - minAgo * 60000).toISOString();
  const rows = [
    { id: 'a1', kind: 'auto', created_at: at(13 * 60), claimed_at: null }, // the bridge was down 13 hours: never sent
    { id: 'a2', kind: 'auto', created_at: at(30), claimed_at: null },
    { id: 'o1', kind: 'out', created_at: at(20), claimed_at: null },
    { id: 'a3', kind: 'auto', created_at: at(10), claimed_at: null },
    { id: 'a4', kind: 'auto', created_at: at(5), claimed_at: at(1) }, // handed out a minute ago
  ];
  const p = outboxPlan(rows, { channel: 'wa3', nowMs: now });
  assert.deepEqual(p.take.map((m) => m.id), ['a2', 'o1']); assert.deepEqual(p.stale.map((m) => m.id), ['a1']);
  // WhatsApp 2 (0213 — the makers get their alerts on it): paced the same — one automatic message a call, none older than 12 hours
  const q = outboxPlan(rows, { channel: 'wa2', nowMs: now });
  assert.deepEqual(q.take.map((m) => m.id), ['a2', 'o1'], 'WhatsApp 2: one automatic message a call, the team\'s replies all'); assert.deepEqual(q.stale.map((m) => m.id), ['a1']);
  assert.deepEqual(outboxPlan(rows, { channel: 'wa1', nowMs: now }).take.map((m) => m.id), ['a1', 'a2', 'o1', 'a3'], 'a number not paced: everything queued, no age limit');
  assert.equal(STALE_AUTO_MS, 12 * 3600 * 1000);
  assert.deepEqual(outboxPlan(null, { channel: 'wa3', nowMs: now }), { take: [], stale: [] });
  // held all night for the hours (or a day for the cap), let go this morning: fresh from the moment it was queued
  const held = [{ id: 'h1', kind: 'auto', created_at: at(20 * 60), claimed_at: null, meta: { auto: true, queued_at: at(2) } }];
  assert.deepEqual(outboxPlan(held, { channel: 'wa3', nowMs: now }).take.map((m) => m.id), ['h1']);
});

test('down_since: set when a linked number leaves «connected», kept while down, cleared when it is back', () => {
  const t = '2026-11-30T12:00:00.000Z'; const t0 = '2026-11-30T11:00:00.000Z';
  assert.equal(downSince({ was: 'connected', before: null, status: 'offline', nowIso: t }), t);
  assert.equal(downSince({ was: 'connected', before: null, status: 'logged_out', nowIso: t }), t);
  assert.equal(downSince({ was: 'offline', before: t0, status: 'qr', nowIso: t }), t0, 'the outage keeps its start');
  assert.equal(downSince({ was: 'offline', before: t0, status: 'connected', nowIso: t }), null);
  assert.equal(downSince({ was: 'offline', before: null, status: 'qr', nowIso: t }), null, 'never linked: no outage');
});
