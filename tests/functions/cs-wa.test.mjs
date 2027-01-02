import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { normPhone, phoneOfJid, jidOfPhone, parseInbound, parseState, isOptOut, campaignText, firstNameOf, cairoDayStart, sameSecret, OPT_OUT, isBridgeId, SEG_OF, STALE_AUTO_MS, STALE_OUT_MS, outboxPlan, downSince, isHiddenExt, hiddenOfJid, jidOfExternal, HISTORY_DAYS, HISTORY_MAX, HISTORY_ASK_MS, HISTORY_QUIET_MS, historyState, parseHistory , MEDIA_MAX, MEDIA_EXT, mediaTypeOf, parseMedia, kindMeta, REVOKE_WINDOW_MS, REVOKE_WAIT_MS, DELETED_MAX, parseDeleted, deletedPlan, revokePlan, isCodeEcho } from '../../supabase/functions/_shared/cs-wa.js';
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
  assert.equal(parseInbound({ channel: 'messenger', jid: '201012345678@s.whatsapp.net', id: '3EB0ABC125' }), null, 'not a WhatsApp number (any number by its shape since 0216 — the row is cs-wa\'s)');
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
  // 22 Dec: as people write it — a customer still written to after asking is one who reports the number
  for (const t of ['ايقاف الرسايل', 'إيقاف العروض.', 'وقف الرسائل', 'اوقفوا الإعلانات', 'الغاء الاشتراك', 'stop']) assert.ok(isOptOut(t), t);
  for (const t of ['وقف', 'إلغاء', 'الغاء الأوردر', 'وقف الأوردر', 'إيقاف الأوردر لو سمحت', 'عايز العروض']) assert.ok(!isOptOut(t), t);
});

test('the name a campaign calls a customer by: the first name, or «عميلنا» for a name that is none (22 Dec)', () => {
  assert.equal(firstNameOf('نهى عبد الرحمن'), 'نهى'); assert.equal(firstNameOf("D'Arcy X"), "D'Arcy");
  for (const n of ['', null, 'عميل', 'عميل واتساب', 'عميل إنستجرام', '01012345678', 'https://x.y', '🌸', 'م']) assert.equal(firstNameOf(n), 'عميلنا', String(n));
  assert.equal(campaignText('أهلا {اسم_العميل}', { name: 'عميل واتساب' }), 'أهلا عميلنا\n\n' + OPT_OUT);
});

test('the day of the caps starts at Cairo midnight (summer and winter)', () => {
  assert.equal(cairoDayStart('2026-11-04T05:00:00Z'), '2026-11-03T22:00:00.000Z', 'winter: +2');
  assert.equal(cairoDayStart('2026-07-04T05:00:00Z'), '2026-07-03T21:00:00.000Z', 'summer: +3');
});

test('the bridge secret: constant-time, never a short one', () => {
  const s = 'x'.repeat(40);
  assert.ok(sameSecret(s, s)); assert.ok(!sameSecret(s + 'y', s)); assert.ok(!sameSecret('', s)); assert.ok(!sameSecret('short', 'short'));
});

// 0216 (Safwat 5 Dec «Meta أو QR — يسأل وقت الربط»): any WhatsApp number may sit on the bridge — the shape here, the row (kind «qr»)
// in cs-wa; every number on it paced (one automatic message a call, none older than 12 hours); down_since = when a linked number left
// «connected»
test('the bridge\'s numbers: any WhatsApp number by its shape (wa1 … wa99), the row checked by cs-wa', () => {
  assert.ok(isBridgeId('wa1') && isBridgeId('wa2') && isBridgeId('wa5') && isBridgeId('wa99'));
  assert.ok(!isBridgeId('wa0') && !isBridgeId('wa100') && !isBridgeId('messenger') && !isBridgeId('') && !isBridgeId(null));
  assert.equal(SEG_OF.wa2, 'vendors'); assert.equal(SEG_OF.wa1, 'customers');
  assert.equal(parseInbound({ channel: 'wa7', jid: '201012345678@s.whatsapp.net', id: 'ABCD1234', text: 'تمام' }).channel, 'wa7');
  assert.equal(parseInbound({ channel: 'tiktok', jid: '201012345678@s.whatsapp.net', id: 'ABCD1234', text: 'تمام' }), null);
  assert.equal(parseState({ channel: 'wa100', status: 'connected', phone: '201012345678' }), null);
  assert.equal(parseState({ channel: 'wa2', status: 'connected', phone: '201012345678' }).phone, '01012345678');
});

test('the outbox: on any number of the bridge one automatic message a call, the team\'s replies all, none older than 12 hours; a claimed one waits', () => {
  const now = Date.parse('2026-11-30T12:00:00Z'); const at = (minAgo) => new Date(now - minAgo * 60000).toISOString();
  const rows = [
    { id: 'a1', kind: 'auto', created_at: at(13 * 60), claimed_at: null }, // the bridge was down 13 hours: never sent
    { id: 'a2', kind: 'auto', created_at: at(30), claimed_at: null },
    { id: 'o1', kind: 'out', created_at: at(20), claimed_at: null },
    { id: 'a3', kind: 'auto', created_at: at(10), claimed_at: null },
    { id: 'a4', kind: 'auto', created_at: at(5), claimed_at: at(1) }, // handed out a minute ago
  ];
  // any number on the bridge (0216 — the makers' alerts (0213), the team's (0215), the auto-reply's): one automatic message a call
  const q = outboxPlan(rows, { nowMs: now });
  assert.deepEqual(q.take.map((m) => m.id), ['a2', 'o1'], 'one automatic message a call, the team\'s replies all'); assert.deepEqual(q.stale.map((m) => m.id), ['a1']);
  assert.equal(STALE_AUTO_MS, 12 * 3600 * 1000);
  assert.deepEqual(outboxPlan(null, { nowMs: now }), { take: [], stale: [] });
  // held all night for the hours (or a day for the cap), let go this morning: fresh from the moment it was queued
  const held = [{ id: 'h1', kind: 'auto', created_at: at(20 * 60), claimed_at: null, meta: { auto: true, queued_at: at(2) } }];
  assert.deepEqual(outboxPlan(held, { nowMs: now }).take.map((m) => m.id), ['h1']);
  // Safwat 19 Dec (the customers' number moved from Meta to the QR — 2026-12-19-wa1-qr.md decision 11): a member's reply that sat
  // queued more than 12 hours (its send on Meta never ran, or the bridge was down for a day) never goes out by itself — the age
  // from when it was written, whatever its meta says; a reply of the last hours still goes, before and after the automatic ones
  const ids = (L) => L.map((m) => m.id);
  const late = [
    { id: 'o17', kind: 'out', created_at: at(17 * 24 * 60), claimed_at: null },
    { id: 'o13', kind: 'out', created_at: at(13 * 60), claimed_at: null, meta: { queued_at: at(1) } },
    { id: 'o11', kind: 'out', created_at: at(11 * 60), claimed_at: null },
    { id: 'a5', kind: 'auto', created_at: at(3), claimed_at: null },
    { id: 'o2', kind: 'out', created_at: at(2), claimed_at: null },
  ];
  const lp = outboxPlan(late, { nowMs: now });
  assert.deepEqual([ids(lp.take), ids(lp.stale)], [['o11', 'a5', 'o2'], ['o17', 'o13']]);
  assert.equal(STALE_OUT_MS, 12 * 3600 * 1000);
  // an old reply the bridge holds right now (claimed a minute ago) is its own for the two minutes, as any claimed row
  assert.deepEqual(outboxPlan([{ id: 'o14', kind: 'out', created_at: at(14 * 60), claimed_at: at(1) }], { nowMs: now }), { take: [], stale: [] });
});

test('down_since: set when a linked number leaves «connected», kept while down, cleared when it is back', () => {
  const t = '2026-11-30T12:00:00.000Z'; const t0 = '2026-11-30T11:00:00.000Z';
  assert.equal(downSince({ was: 'connected', before: null, status: 'offline', nowIso: t }), t);
  assert.equal(downSince({ was: 'connected', before: null, status: 'logged_out', nowIso: t }), t);
  assert.equal(downSince({ was: 'offline', before: t0, status: 'qr', nowIso: t }), t0, 'the outage keeps its start');
  assert.equal(downSince({ was: 'offline', before: t0, status: 'connected', nowIso: t }), null);
  assert.equal(downSince({ was: 'offline', before: null, status: 'qr', nowIso: t }), null, 'never linked: no outage');
});

// Safwat 5 Dec «عايزه يستقبل جميع الرسائل من جميع البشر»: a chat WhatsApp gives by a hidden id only is that id's own thread
test('a hidden WhatsApp id: its thread is «lid:<digits>», a reply goes back to the id, and no phone is made up from it', () => {
  assert.equal(hiddenOfJid('99887766554433@lid'), 'lid:99887766554433');
  assert.equal(hiddenOfJid('99887766554433:7@lid'), 'lid:99887766554433', 'a device suffix');
  for (const bad of ['201012345678@s.whatsapp.net', '1203@g.us', 'abc@lid', '12@lid', '', null, undefined, '99887766554433@lid.evil']) assert.equal(hiddenOfJid(bad), null, String(bad));
  assert.equal(isHiddenExt('lid:99887766554433'), true);
  for (const bad of ['01012345678', 'lid:', 'lid:12ab', 'LID:99887766554433', ' lid:99887766554433', null, 5]) assert.equal(isHiddenExt(bad), false, String(bad));
  assert.equal(jidOfExternal('lid:99887766554433'), '99887766554433@lid');
  assert.equal(jidOfExternal('01012345678'), '201012345678@s.whatsapp.net', 'a phone as before');
  assert.equal(jidOfExternal('lid:12'), null); assert.equal(jidOfExternal(''), null);
  const ev = parseInbound({ channel: 'wa2', jid: '99887766554433@lid', id: '3EB0ABC124', fromMe: false, name: 'نهى', text: 'أهلا', at: 1762000000 });
  assert.deepEqual([ev.phone, ev.hidden, ev.ext, ev.name, ev.text], [null, 'lid:99887766554433', 'lid:99887766554433', 'نهى', 'أهلا']);
  const pn = parseInbound({ channel: 'wa2', jid: '201012345678@s.whatsapp.net', id: '3EB0ABC125', text: 'x' });
  assert.deepEqual([pn.phone, pn.hidden, pn.ext], ['01012345678', null, '01012345678']);
  assert.equal(parseInbound({ channel: 'wa2', jid: '1203@g.us', id: '3EB0ABC126', text: 'x' }), null, 'a group is still nobody');
});

// the old conversations of a QR number (0219 — Safwat 5 Dec «عايز زرار لتحميل المحادثات القديمة»)
test('history: an ask stands two hours until the QR is scanned, then while batches keep coming; done and expired want nothing', () => {
  const now = Date.parse('2026-12-05T18:00:00Z'); const ago = (ms) => new Date(now - ms).toISOString();
  assert.deepEqual(HISTORY_DAYS, [7, 30, 90]);
  assert.deepEqual(historyState(null, now), { wanted: null, state: null });
  assert.deepEqual(historyState({ days: 45, state: 'asked', asked_at: ago(1000) }, now), { wanted: null, state: null }, 'days nobody offers');
  assert.deepEqual(historyState({ days: 30, state: 'asked', asked_at: ago(60000) }, now), { wanted: 30, state: 'asked' });
  assert.deepEqual(historyState({ days: 30, state: 'asked', asked_at: ago(HISTORY_ASK_MS + 1000) }, now), { wanted: null, state: 'expired' });
  assert.deepEqual(historyState({ days: 90, state: 'loading', asked_at: ago(3 * 3600e3), linked_at: ago(600000), at: ago(60000) }, now), { wanted: 90, state: 'loading' }, 'a long ask still loading while batches come');
  assert.deepEqual(historyState({ days: 90, state: 'loading', asked_at: ago(3600e3), at: ago(HISTORY_QUIET_MS + 1000) }, now), { wanted: null, state: 'done' }, 'quiet for long: over');
  assert.deepEqual(historyState({ days: 7, state: 'done', asked_at: ago(1000) }, now), { wanted: null, state: 'done' });
});
test('history: a batch is checked item by item as inbound ones (with a time), and capped', () => {
  const it = (o) => ({ jid: '201012345678@s.whatsapp.net', id: '3EB0AAAA', fromMe: false, name: 'منى', kind: 'text', text: 'أهلًا', at: 1765000000, ...o });
  const p = parseHistory({ channel: 'wa2', items: [it({}), it({ id: '3EB0BBBB', at: null }), it({ id: 'x' }), it({ id: '3EB0CCCC', jid: '120363012345@g.us' }), it({ id: '3EB0DDDD', jid: '99887766554433@lid', fromMe: true }), 'junk'] });
  assert.equal(p.channel, 'wa2'); assert.equal(p.done, false);
  assert.deepEqual(p.items.map((x) => [x.id, x.ext, x.fromMe, x.at]), [['3EB0AAAA', '01012345678', false, 1765000000000], ['3EB0DDDD', 'lid:99887766554433', true, 1765000000000]]);
  assert.equal(parseHistory({ channel: 'wa2', items: [], done: true }).done, true);
  assert.equal(parseHistory({ channel: 'messenger', items: [] }), null);
  assert.equal(parseHistory({ channel: 'wa2' }), null);
  assert.equal(parseHistory({ channel: 'wa2', items: Array.from({ length: HISTORY_MAX + 1 }, () => it({})) }), null, 'more than a call takes');
});

// Safwat 6 Dec «الصور و ال voices مبتشتغلش لو حد بعتها» — the file a QR number's bridge hands over («media»)
test('a file\'s type is what its bytes say — never the declared one alone; anything else is not kept', () => {
  const B = (head, n = 16) => { const b = new Uint8Array(Math.max(n, head.length)); b.set(head); return b; };
  const A = (t) => [...t].map((c) => c.charCodeAt(0));
  assert.equal(mediaTypeOf(B([0xff, 0xd8, 0xff, 0xe0]), 'image/jpeg'), 'image/jpeg');
  assert.equal(mediaTypeOf(B([0x89, ...A('PNG'), 0x0d, 0x0a, 0x1a, 0x0a]), ''), 'image/png');
  assert.equal(mediaTypeOf(B(A('GIF89a')), ''), 'image/gif');
  assert.equal(mediaTypeOf(B([...A('RIFF'), 1, 2, 3, 4, ...A('WEBP')]), 'image/webp'), 'image/webp');
  assert.equal(mediaTypeOf(B(A('%PDF-1.7')), ''), 'application/pdf');
  assert.equal(mediaTypeOf(B(A('OggS')), 'audio/ogg; codecs=opus'), 'audio/ogg', 'a voice note');
  assert.equal(mediaTypeOf(B(A('ID3')), ''), 'audio/mpeg');
  assert.equal(mediaTypeOf(B([0xff, 0xfb, 0x90, 0x00]), ''), 'audio/mpeg', 'an MP3 frame');
  assert.equal(mediaTypeOf(B([0xff, 0xf1, 0x50, 0x80]), ''), 'audio/aac', 'ADTS');
  assert.equal(mediaTypeOf(B([0, 0, 0, 0x18, ...A('ftypM4A ')]), 'audio/mp4'), 'audio/mp4');
  assert.equal(mediaTypeOf(B([0, 0, 0, 0x18, ...A('ftypisom')]), 'video/mp4'), 'video/mp4');
  assert.equal(mediaTypeOf(B([0, 0, 0, 0x18, ...A('ftypisom')]), 'image/jpeg'), 'video/mp4', 'the bytes, not the claim');
  // a page, a script, a program: declared as a picture or not, never kept
  assert.equal(mediaTypeOf(B(A('<!doctype html>')), 'image/jpeg'), null);
  assert.equal(mediaTypeOf(B(A('<svg xmlns=')), 'image/png'), null);
  assert.equal(mediaTypeOf(B([0x4d, 0x5a, 0x90]), 'audio/ogg'), null);
  assert.equal(mediaTypeOf(B(A('PK'), 16), 'application/pdf'), null);
  assert.equal(mediaTypeOf(new Uint8Array(4), 'image/png'), null, 'too short to say');
  assert.equal(mediaTypeOf(null, 'image/png'), null);
  for (const t of ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'audio/ogg', 'audio/mpeg', 'audio/mp4', 'audio/aac', 'video/mp4', 'application/pdf']) assert.match(MEDIA_EXT[t], /^[a-z0-9]{2,4}$/);
});
test('the bridge\'s «media» body: a WhatsApp number, the message\'s id, clean base64 within the limit', () => {
  const data = Buffer.from(new Uint8Array(64)).toString('base64');
  assert.deepEqual(parseMedia({ channel: 'wa2', id: '3EB0AA11', mime: 'Audio/OGG; codecs=opus', data }), { channel: 'wa2', id: '3EB0AA11', mime: 'audio/ogg', data, replace: false });
  assert.equal(parseMedia({ channel: 'messenger', id: '3EB0AA11', data }), null);
  assert.equal(parseMedia({ channel: 'wa2', id: 'x y', data }), null);
  assert.equal(parseMedia({ channel: 'wa2', id: '3EB0AA11', data: 'not base64 !!' + data }), null);
  assert.equal(parseMedia({ channel: 'wa2', id: '3EB0AA11', data: '' }), null);
  assert.equal(parseMedia({ channel: 'wa2', id: '3EB0AA11', data: 'A'.repeat(Math.ceil(MEDIA_MAX / 3) * 4 + 8) }), null, 'refused by its length, before any decoding');
  assert.equal(parseMedia(null), null);
});

test('a kind the bridge does not know keeps the names of its parts — field names only, and only beside «other» (bridge 1.2.2)', () => {
  const base = { channel: 'wa2', jid: '201012345678@s.whatsapp.net', id: '3EB0ABC777' };
  const odd = parseInbound({ ...base, kind: 'other', text: '', node: 'eventMessage,pollCreationMessageV3' });
  assert.equal(odd.text, '[رسالة]'); assert.equal(odd.node, 'eventMessage,pollCreationMessageV3');
  assert.deepEqual(kindMeta(odd), { kind: 'other', node: 'eventMessage,pollCreationMessageV3' });
  assert.deepEqual(kindMeta(parseInbound({ ...base, kind: 'other', text: '' })), { kind: 'other' }, 'an older bridge: no names');
  assert.deepEqual(kindMeta(parseInbound({ ...base, kind: 'image', text: '', node: 'imageMessage' })), { kind: 'image' }, 'a known kind keeps no names');
  for (const bad of ['a b', 'a,b,c,d', '<x>', 'نص', 'a'.repeat(41), '', 5, { a: 1 }, 'a,,b']) assert.equal(parseInbound({ ...base, kind: 'other', node: bad }).node, null, String(bad));
});

test('another copy of a message (the HD one — bridge 1.2.3): «of» is a clean id that is not the message itself; «replace» on a file is a true flag only', () => {
  const base = { channel: 'wa2', jid: '201012345678@s.whatsapp.net', id: 'AC3DHDCOPY', kind: 'image', text: '' };
  assert.equal(parseInbound({ ...base, of: 'AC0DLIGHT1' }).of, 'AC0DLIGHT1');
  for (const bad of ['AC3DHDCOPY', 'a b', '<x>', '', 5, null, { id: 'x' }, 'abc']) assert.equal(parseInbound({ ...base, of: bad }).of, null, String(bad));
  assert.equal(parseInbound(base).of, null);
  const data = 'A'.repeat(32);
  assert.equal(parseMedia({ channel: 'wa2', id: 'AC0DLIGHT1', mime: 'image/jpeg', data, replace: true }).replace, true);
  for (const v of [undefined, 'true', 1, {}]) assert.equal(parseMedia({ channel: 'wa2', id: 'AC0DLIGHT1', mime: 'image/jpeg', data, replace: v }).replace, false);
});

// Deleting a message (Safwat 19 Dec «ضيف مسح الرسايل من الشات … و لو مسحتها من الموبايل تتمسح من السيستم و كمان اقدر امسح رسالة من
// الجميع لو لسة في الوقت المسموح» — 0272, docs/superpowers/plans/2026-12-19-chat-delete.md)
test('19 Dec: the phone\'s deletions the bridge reports — checked, at most DELETED_MAX, each once', () => {
  assert.equal(parseDeleted(null), null);
  assert.equal(parseDeleted({ channel: 'messenger', items: [{ id: 'ABCD1234', scope: 'me' }] }), null, 'a number on the bridge only');
  assert.equal(parseDeleted({ channel: 'wa1', items: 'ABCD1234' }), null);
  assert.equal(parseDeleted({ channel: 'wa1', items: [] }), null, 'nothing to say');
  assert.equal(parseDeleted({ channel: 'wa1', items: [{ id: 'x y', scope: 'me' }, { id: 'ABCD1234', scope: 'all' }, { id: 'ABCD1234', scope: 'everyone' }, null, 'ABCD1234'] }), null,
    'an id that is none, a scope that is none, «everyone» with nobody named: nothing is left');
  const p = parseDeleted({ channel: 'wa2', items: [
    { id: 'ABCD1234', scope: 'everyone', by: 'them', text: 'never read' }, { id: 'ABCD1234', scope: 'everyone', by: 'them' },
    { id: 'EFGH5678', scope: 'everyone', by: 'us' }, { id: 'IJKL9012', scope: 'me', by: 'them' }] });
  assert.deepEqual(p, { channel: 'wa2', items: [{ id: 'ABCD1234', scope: 'everyone', by: 'them' }, { id: 'EFGH5678', scope: 'everyone', by: 'us' }, { id: 'IJKL9012', scope: 'me', by: null }] });
  const many = parseDeleted({ channel: 'wa1', items: Array.from({ length: 80 }, (_, i) => ({ id: 'MSG' + String(i).padStart(5, '0'), scope: 'me' })) });
  assert.equal(many.items.length, DELETED_MAX);
  assert.equal(DELETED_MAX, 50);
});
test('19 Dec: what a deletion on the phone does here — the person\'s own delete is a mark, ours and «for me» are gone', () => {
  const rows = [
    { id: 'r-in', kind: 'in', external_id: 'IN000001', meta: {} },
    { id: 'r-in2', kind: 'in', external_id: 'IN000002', meta: { revoked: 'them' } },
    { id: 'r-out', kind: 'out', external_id: 'OUT00001', meta: {} },
    { id: 'r-auto', kind: 'auto', external_id: 'AUTO0001', meta: {} },
    { id: 'r-gone', kind: 'gone', external_id: 'GONE0001', meta: {} },
    { id: 'r-event', kind: 'event', external_id: 'EVNT0001', meta: {} },
  ];
  const plan = (items) => deletedPlan(rows, items);
  // the person deleted his own message for everyone: it stays, marked — once
  assert.deepEqual(plan([{ id: 'IN000001', scope: 'everyone', by: 'them' }]), { gone: [], marked: ['r-in'] });
  assert.deepEqual(plan([{ id: 'IN000002', scope: 'everyone', by: 'them' }]), { gone: [], marked: [] }, 'marked already');
  // «by them» never touches a row of ours, «by us» never a row of theirs
  assert.deepEqual(plan([{ id: 'OUT00001', scope: 'everyone', by: 'them' }, { id: 'IN000001', scope: 'everyone', by: 'us' }]), { gone: [], marked: [] });
  // we deleted our own message for everyone from the phone: gone here too (a reply, an automatic message)
  assert.deepEqual(plan([{ id: 'OUT00001', scope: 'everyone', by: 'us' }, { id: 'AUTO0001', scope: 'everyone', by: 'us' }]), { gone: ['r-out', 'r-auto'], marked: [] });
  // deleted on the phone for us only: gone, whoever wrote it
  assert.deepEqual(plan([{ id: 'IN000001', scope: 'me', by: null }, { id: 'OUT00001', scope: 'me', by: null }]), { gone: ['r-in', 'r-out'], marked: [] });
  // a message that is not here, a trace, an event: nothing
  assert.deepEqual(plan([{ id: 'NOPE0001', scope: 'me', by: null }, { id: 'GONE0001', scope: 'me', by: null }, { id: 'EVNT0001', scope: 'me', by: null }]), { gone: [], marked: [] });
  // marked by him and deleted by us in one report: gone wins
  assert.deepEqual(plan([{ id: 'IN000001', scope: 'everyone', by: 'them' }, { id: 'IN000001', scope: 'me', by: null }]), { gone: ['r-in'], marked: [] });
  assert.deepEqual(deletedPlan(null, null), { gone: [], marked: [] });
});
test('19 Dec: the revokes a member asked — handed to the bridge inside the wait and WhatsApp\'s window, failed with a code otherwise', () => {
  const now = Date.parse('2026-12-19T12:00:00Z'); const ago = (ms) => new Date(now - ms).toISOString();
  assert.equal(REVOKE_WINDOW_MS, 48 * 3600e3, 'two days — 0272 cs_revoke_hours()');
  assert.equal(REVOKE_WAIT_MS, 20 * 60e3, 'twenty minutes — 0272 «pending»');
  const rows = [
    { id: 'ok', kind: 'out', external_id: '3EB0AAAA1111', created_at: ago(3600e3), revoke_at: ago(5e3) },
    { id: 'auto', kind: 'auto', external_id: '3EB0AAAA2222', created_at: ago(47 * 3600e3), revoke_at: ago(19 * 60e3) },
    { id: 'slow', kind: 'out', external_id: '3EB0AAAA3333', created_at: ago(3600e3), revoke_at: ago(21 * 60e3) },
    { id: 'late', kind: 'out', external_id: '3EB0AAAA4444', created_at: ago(49 * 3600e3), revoke_at: ago(5e3) },
    { id: 'meta', kind: 'out', external_id: 'wamid.HBgMMjAxMDAwMDAwMDAw', created_at: ago(3600e3), revoke_at: ago(5e3) },
    { id: 'none', kind: 'out', external_id: null, created_at: ago(3600e3), revoke_at: ago(5e3) },
    { id: 'when', kind: 'out', external_id: '3EB0AAAA5555', created_at: ago(3600e3), revoke_at: null },
    null,
  ];
  const p = revokePlan(rows, { nowMs: now });
  assert.deepEqual(p.take.map((m) => m.id), ['ok', 'auto']);
  assert.deepEqual(p.failed, [{ id: 'slow', code: 'timeout' }, { id: 'late', code: 'late' }, { id: 'meta', code: 'no_id' }, { id: 'none', code: 'no_id' }, { id: 'when', code: 'timeout' }]);
  assert.deepEqual(revokePlan(null, { nowMs: now }), { take: [], failed: [] });
});

// the usage plan's decision 30 (0305): cs_wa_outbox_read picks the number's kind of threads in SQL — the same default as cs-wa's
// audienceOf (SEG_OF) when a row ever says none; cs-wa uses its answer only when the two agree, and this keeps them agreeing
test('0305: the outbox read\'s default kind of threads is SEG_OF\'s', () => {
  const sql = readFileSync(new URL('../../supabase/migrations/0305_wa_bridge_reads.sql', import.meta.url), 'utf8');
  const m = sql.match(/v_aud := case when [\s\S]+?end;/);
  assert.ok(m, 'the default is in the migration');
  for (const [id, seg] of Object.entries(SEG_OF)) {
    if (seg === 'vendors') assert.match(m[0], new RegExp(`p_channel = '${id}' then 'vendors'`), id);
    else assert.equal(seg, 'customers', id + ': a default the SQL has no word for');
  }
  assert.match(m[0], /else 'customers' end;$/);
});

test('19.6 · our own sign-in code coming back is not a reply: its first line says it, in both languages', () => {
  assert.equal(isCodeEcho('كود الدخول لابتكر: 482913 · بيخلص بعد 10 دقايق.'), true);
  assert.equal(isCodeEcho('Your ibtekr sign-in code: 482913 · it ends in 10 minutes.'), true);
  assert.equal(isCodeEcho('  كود الدخول لابتكر: 482913'), true, 'a leading space does not hide it');
  assert.equal(isCodeEcho('بكام الشحن؟'), false);
  assert.equal(isCodeEcho(''), false);
  assert.equal(isCodeEcho(null), false);
  // a message that merely mentions it later is a person talking, not the echo
  assert.equal(isCodeEcho('وصلني كود الدخول لابتكر: 482913'), false);
});
