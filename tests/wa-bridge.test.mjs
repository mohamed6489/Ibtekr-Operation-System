import { test } from 'node:test'; import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { revokedOf, deletedOf, revokeKey, replayedAtLink, FRESH_LINK_MS, contentOf, inboundOf, receiptOf, phoneOfUser, api, nextCampaignDelay, channelsOf, numbersOf, plan, sweep, MAX_NUMBERS, typingMs, autoGapMs, inOrder, beatOf, retryMs, peerOf, learnLid, hiddenOf, isHiddenJid, LID_MAX, namesOf, historyOf, historyDone, HISTORY_BATCH, liveOf, pokeOf, waker, proof, outboxWaitMs, missedPoke, beatWaitMs, numbersWaitMs, IDLE_MS, mediaOf, MEDIA_MAX, deliver, againAfter, DELIVER_WAITS, LINE_MAX, plainOf, nodesOf, copyOf, lookupOf, codeIdsOf, codeSentOf, codeTurnOf, codeWaitMs, CODE_GAP_MS } from '../services/wa-bridge/src/logic.js';
import { liveLine } from '../services/wa-bridge/src/live.js';
// The wa-bridge service's pure part (phase 6.4): Baileys messages → cs-wa bodies, receipts, the API client, the campaign pacing.

test('a WhatsApp message → its text and kind (wrapped ones unwrapped; protocol messages dropped)', () => {
  assert.deepEqual(contentOf({ conversation: 'بكام؟' }), { kind: 'text', text: 'بكام؟' });
  assert.deepEqual(contentOf({ extendedTextMessage: { text: 'رد' } }), { kind: 'text', text: 'رد' });
  assert.deepEqual(contentOf({ imageMessage: { caption: 'ده' } }), { kind: 'image', text: 'ده' });
  assert.deepEqual(contentOf({ ephemeralMessage: { message: { conversation: 'مؤقتة' } } }), { kind: 'text', text: 'مؤقتة' });
  assert.deepEqual(contentOf({ audioMessage: {} }), { kind: 'audio', text: '' });
  assert.equal(contentOf({ protocolMessage: { type: 0 } }), null);
  assert.equal(contentOf({ reactionMessage: { text: '👍' } }), null);
});

test('inbound bodies: a person only (no groups / status), the push name on incoming only, the timestamp', () => {
  const b = inboundOf('wa1', { key: { remoteJid: '201012345678@s.whatsapp.net', id: '3EB0A1', fromMe: false }, pushName: 'نهى', messageTimestamp: 1762000000, message: { conversation: 'أهلا' } });
  assert.deepEqual(b, { action: 'inbound', channel: 'wa1', jid: '201012345678@s.whatsapp.net', id: '3EB0A1', fromMe: false, name: 'نهى', kind: 'text', text: 'أهلا', at: 1762000000 });
  assert.equal(inboundOf('wa1', { key: { remoteJid: '1203630@g.us', id: 'x' }, message: { conversation: 'x' } }), null);
  assert.equal(inboundOf('wa1', { key: { remoteJid: 'status@broadcast', id: 'x' }, message: { conversation: 'x' } }), null);
  assert.equal(inboundOf('wa2', { key: { remoteJid: '201012345678@s.whatsapp.net', id: 'x', fromMe: true }, pushName: 'me', message: { conversation: 'x' } }).name, null);
  assert.equal(inboundOf('wa2', { key: { remoteJid: '201012345678@s.whatsapp.net', id: 'x' }, messageTimestamp: { low: 1762000001, high: 0 }, message: { conversation: 'x' } }).at, 1762000001);
});

test('receipts and the linked number', () => {
  assert.equal(receiptOf(2), null); assert.equal(receiptOf(3), 'delivered'); assert.equal(receiptOf(4), 'read'); assert.equal(receiptOf(5), 'read');
  assert.equal(phoneOfUser('201012345678:12@s.whatsapp.net'), '201012345678');
});

test('the API client: https only, a 32+ secret, the secret in the header (never the body), errors carry the status', async () => {
  assert.throws(() => api({ url: 'http://evil.example', secret: 'x'.repeat(40) }));
  assert.throws(() => api({ url: 'https://p.supabase.co/functions/v1/cs-wa', secret: 'short' }));
  const calls = [];
  const call = api({ url: 'https://p.supabase.co/functions/v1/cs-wa', secret: 's'.repeat(40), fetch: async (u, o) => { calls.push(o); return { ok: o.body.includes('outbox'), status: o.body.includes('outbox') ? 200 : 401, json: async () => ({ items: [], error: 'unauthorized' }) }; } });
  assert.deepEqual(await call('outbox', { channel: 'wa1' }), { items: [], error: 'unauthorized' });
  assert.equal(calls[0].headers['x-bridge-secret'], 's'.repeat(40));
  assert.ok(!calls[0].body.includes('s'.repeat(40)));
  await assert.rejects(call('state', { channel: 'wa1' }), (e) => e.status === 401);
});

test('the campaign loop pause follows cs-wa (bounded)', () => {
  assert.equal(nextCampaignDelay({ items: [{}] }), 5000);
  assert.equal(nextCampaignDelay({ items: [], wait_ms: 500 }), 2000);
  assert.equal(nextCampaignDelay({ items: [], wait_ms: 999999 }), 60000);
  assert.equal(nextCampaignDelay({ items: [], wait_ms: 12000 }), 12000);
  assert.equal(nextCampaignDelay({ items: [] }), 15000);
  // 1.5.0 (22 Dec): a rest of five minutes on a proven line is slept through — the settings and the campaigns poke the number
  assert.equal(nextCampaignDelay({ items: [], wait_ms: 300000 }, true), 300000);
  assert.equal(nextCampaignDelay({ items: [], wait_ms: 300000 }), 60000, 'without the line it asks once a minute');
  assert.equal(nextCampaignDelay({ items: [], wait_ms: 9e9 }, true), IDLE_MS);
});

test('a number\'s look-up: on WhatsApp, not on it, or not answered (1.5.0 — silence is not «not on WhatsApp»)', () => {
  assert.deepEqual([lookupOf([{ jid: 'x', exists: true }]), lookupOf([]), lookupOf([{ exists: false }]), lookupOf(null), lookupOf(undefined)], ['yes', 'no', 'no', 'failed', 'failed']);
});

// the numbers a bridge runs (0216): the server's list (every number whose kind is «qr»), asked every minute — a number joins, a number
// leaves; WA_CHANNELS only with a cs-wa older than 0216. An automatic message «types» 2–4 s and the next waits 20–45 s
test('the numbers a bridge runs (the server\'s list), and the pacing of the automatic messages', () => {
  assert.deepEqual(numbersOf({ result: 'ok', channels: ['wa2', 'wa4', 'wa12', 'wa4', 'messenger', 'wa100', 7] }), ['wa2', 'wa4', 'wa12']);
  assert.deepEqual(numbersOf({ result: 'ok', channels: [] }), [], 'no QR number: nothing runs');
  assert.equal(numbersOf({ error: 'unknown_action' }), null); assert.equal(numbersOf(null), null);
  assert.equal(numbersOf({ channels: Array.from({ length: 40 }, (_, i) => 'wa' + (i + 1)) }).length, MAX_NUMBERS);
  assert.deepEqual(plan(['wa2', 'wa4'], ['wa2', 'wa5']), { start: ['wa5'], stop: ['wa4'] });
  assert.deepEqual(plan([], ['wa2']), { start: ['wa2'], stop: [] }); assert.deepEqual(plan(['wa2'], []), { start: [], stop: ['wa2'] });
  // a number that left the list (the security review of phase B): never linked → its folder goes at once; linked → only when the
  // next read misses it too (a list the server got wrong once never wipes a phone's session); back on the list → its folder stays
  const s1 = sweep(new Map(), ['wa2'], [{ channel: 'wa4', linked: false }, { channel: 'wa5', linked: true }]);
  assert.deepEqual([s1.remove, [...s1.misses]], [['wa4'], [['wa5', 2]]]);
  const s2 = sweep(s1.misses, ['wa2'], []);
  assert.deepEqual([s2.remove, s2.misses.size], [['wa5'], 0], 'two reads in a row miss it: its folder goes');
  const s3 = sweep(s1.misses, ['wa2', 'wa5'], []);
  assert.deepEqual([s3.remove, s3.misses.size], [[], 0], 'back on the list: its folder is kept');
  assert.deepEqual(sweep(new Map(), [], []).remove, []);
  // the fallback for an older cs-wa: WA_CHANNELS by the numbers' shape
  assert.deepEqual(channelsOf('wa2'), ['wa2']); assert.deepEqual(channelsOf(undefined), ['wa1', 'wa2']); assert.deepEqual(channelsOf(' wa2 , wa9,wa2, sms'), ['wa2', 'wa9']);
  assert.equal(typingMs(0), 2000); assert.equal(typingMs(1), 4000); assert.equal(typingMs(9), 4000); assert.equal(typingMs(-1), 2000);
  assert.equal(autoGapMs(0), 20000); assert.equal(autoGapMs(1), 45000); assert.equal(autoGapMs(0.5), 32500);
  for (let i = 0; i < 50; i++) { const g = autoGapMs(); assert.ok(g >= 20000 && g <= 45000); }
});

// 5 Dec — the QR kept vanishing from «ربط»: the heartbeat said «offline» every minute over a QR that waited to be scanned, a slow
// «connecting» could land after the QR that followed it, and a QR nobody scanned was followed by a minute of nothing
test('a number waiting for its scan keeps its QR: the heartbeat says again what was said last, the reports go in order', async () => {
  const qr = { status: 'qr', extra: { qr_svg: '<svg/>' } };
  assert.deepEqual(beatOf(false, qr, null), qr, 'the QR again — never «offline» over it');
  assert.deepEqual(beatOf(false, { status: 'connecting', extra: {} }, null), { status: 'connecting', extra: {} });
  assert.deepEqual(beatOf(false, { status: 'logged_out', extra: {} }, null), { status: 'logged_out', extra: {} });
  assert.deepEqual(beatOf(false, null, null), { status: 'offline', extra: {} }, 'nothing said yet');
  assert.deepEqual(beatOf(false, { status: 'connected', extra: { phone: '201000000001' } }, null), { status: 'offline', extra: {} }, 'a socket that is not open is never «connected»');
  assert.deepEqual(beatOf(true, qr, '201000000001'), { status: 'connected', extra: { phone: '201000000001' } }, 'a linked number: connected, with its phone');
  assert.deepEqual(beatOf(true, null, null), { status: 'connected', extra: { phone: null } });

  // the reports of one number reach the server in the order they were made, however long each takes — and one that fails
  // does not stop the next
  const queue = inOrder(); const seen = [];
  const slow = (name, ms, fail) => () => new Promise((res, rej) => setTimeout(() => { seen.push(name); fail ? rej(new Error(name)) : res(name); }, ms));
  const a = queue(slow('connecting', 30)); const b = queue(slow('qr', 1)); const c = queue(slow('lost', 1, true)); const d = queue(slow('offline', 1));
  assert.equal(await a, 'connecting'); assert.equal(await b, 'qr'); await assert.rejects(c, /lost/); assert.equal(await d, 'offline');
  assert.deepEqual(seen, ['connecting', 'qr', 'lost', 'offline']);

  // 3 s → 60 s while WhatsApp cannot be reached; after a QR (fails back to 0, then 1 at its end) the next one comes after 3 s
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 20].map(retryMs), [3000, 6000, 12000, 24000, 48000, 60000, 60000, 60000]);
  assert.equal(retryMs(0), 3000); assert.equal(retryMs(undefined), 3000);

  // the service itself: every report of a number goes through its queue, the heartbeat asks beatOf, a QR clears the count
  const main = readFileSync(new URL('../services/wa-bridge/src/main.js', import.meta.url), 'utf8');
  const inChannel = main.slice(main.indexOf('function startChannel'), main.indexOf('async function endChannel'));
  assert.equal((inChannel.match(/report\(channel/g) || []).length, 1, 'only «say» calls report inside a number');
  assert.match(inChannel, /beatOf\(st\.open, st\.last/); assert.match(inChannel, /if \(u\.qr\) \{ st\.fails = 0;/); assert.match(inChannel, /sleep\(retryMs\(st\.fails\)\)/);
});

// 5 Dec — the first linked number: what the other phone wrote never reached the inbox. WhatsApp addresses many chats by a hidden id
// («…@lid»); the bridge kept phone ids only and dropped the rest
test('a chat by a hidden id finds its phone: from the message itself, then from what was learned', () => {
  const lids = new Map();
  const inn = { key: { remoteJid: '99887766554433@lid', senderPn: '201012345678@s.whatsapp.net', id: '3EB0B2', fromMe: false }, pushName: 'نهى', messageTimestamp: 1762000000, message: { conversation: 'أهلا' } };
  assert.deepEqual(inboundOf('wa2', inn, lids), { action: 'inbound', channel: 'wa2', jid: '201012345678@s.whatsapp.net', id: '3EB0B2', fromMe: false, name: 'نهى', kind: 'text', text: 'أهلا', at: 1762000000 });
  assert.equal(lids.get('99887766554433@lid'), '201012345678@s.whatsapp.net', 'learned');
  // what our own phone writes in that chat afterwards: the phone that was learned — never our own number
  const mine = { key: { remoteJid: '99887766554433@lid', senderPn: '201099999999@s.whatsapp.net', id: '3EB0B3', fromMe: true }, message: { conversation: 'رد' } };
  assert.equal(inboundOf('wa2', mine, lids).jid, '201012345678@s.whatsapp.net');
  assert.equal(inboundOf('wa2', mine, new Map()), null, 'no phone known yet: skipped, not guessed');
  // a device suffix on either id is the same person
  assert.equal(peerOf({ remoteJid: '99887766554433:7@lid', senderPn: '201012345678:3@s.whatsapp.net' }, new Map()), '201012345678@s.whatsapp.net');
  assert.equal(peerOf({ remoteJid: '99887766554433:7@lid', fromMe: true }, lids), '201012345678@s.whatsapp.net');
  // a hidden id with no phone beside it, a phone that is no phone, a group: nothing
  assert.equal(peerOf({ remoteJid: '11223344@lid' }, lids), null);
  assert.equal(peerOf({ remoteJid: '11223344@lid', senderPn: 'evil@g.us' }, lids), null);
  assert.equal(peerOf({ remoteJid: '1203630@g.us' }, lids), null); assert.equal(peerOf(null, lids), null);
  assert.equal(peerOf({ remoteJid: '201012345678@s.whatsapp.net' }, null), '201012345678@s.whatsapp.net', 'a phone id is taken as it is');
  // WhatsApp's own «this id is this phone» notice is learned too; rubbish is not; the map never grows past its cap
  assert.equal(learnLid(lids, '555666777@lid', '201055555555@s.whatsapp.net'), true);
  assert.equal(peerOf({ remoteJid: '555666777@lid', fromMe: true }, lids), '201055555555@s.whatsapp.net');
  assert.equal(learnLid(lids, 'x@lid', '201055555555@s.whatsapp.net'), false); assert.equal(learnLid(lids, '555@lid', 'nope'), false); assert.equal(learnLid(null, '55566@lid', '201055555555@s.whatsapp.net'), false);
  const full = new Map(); for (let i = 0; i < LID_MAX + 5; i++) learnLid(full, String(1000000 + i) + '@lid', '201012345678@s.whatsapp.net');
  assert.equal(full.size, LID_MAX); assert.equal(full.has('1000000@lid'), false, 'the oldest went');
  const main = readFileSync(new URL('../services/wa-bridge/src/main.js', import.meta.url), 'utf8');
  assert.match(main, /inboundOf\(channel, wm, lids, me\)/); assert.match(main, /lid-mapping\.update/);
});

// Baileys 7 (5 Dec — a message from an outside number still did not arrive on Baileys 6): the other side's phone sits beside the
// hidden id as «remoteJidAlt», on what our own phone wrote too; our own number is never taken for the chat's
test('Baileys 7: the phone beside a hidden id is remoteJidAlt — incoming and from our own phone, never our own number', () => {
  const me = '201099999999:4@s.whatsapp.net';
  const lids = new Map();
  const inn = { key: { remoteJid: '99887766554433@lid', remoteJidAlt: '201012345678@s.whatsapp.net', id: '3EB0C1', fromMe: false, addressingMode: 'lid' }, pushName: 'نهى', messageTimestamp: 1762000000, message: { conversation: 'أهلا' } };
  assert.equal(inboundOf('wa2', inn, lids, me).jid, '201012345678@s.whatsapp.net');
  const mine = { key: { remoteJid: '5550001112223@lid', remoteJidAlt: '201055555555@s.whatsapp.net', id: '3EB0C2', fromMe: true }, message: { conversation: 'رد من الموبايل' } };
  assert.deepEqual([inboundOf('wa2', mine, lids, me).jid, inboundOf('wa2', mine, lids, me).fromMe], ['201055555555@s.whatsapp.net', true], 'what our own phone wrote: the other side by remoteJidAlt');
  assert.equal(lids.get('5550001112223@lid'), '201055555555@s.whatsapp.net');
  // our own number beside the hidden id is not the chat's phone: what was learned, else nothing
  assert.equal(peerOf({ remoteJid: '7770001@lid', remoteJidAlt: '201099999999@s.whatsapp.net', fromMe: true }, new Map(), me), null);
  assert.equal(peerOf({ remoteJid: '99887766554433@lid', remoteJidAlt: '201099999999@s.whatsapp.net', fromMe: true }, lids, me), '201012345678@s.whatsapp.net');
  // the hidden id itself, for asking WhatsApp's own map: only of a hidden-id chat
  assert.equal(hiddenOf({ remoteJid: '7770001:3@lid' }), '7770001@lid'); assert.equal(hiddenOf({ remoteJid: '201012345678@s.whatsapp.net' }), null); assert.equal(hiddenOf({ remoteJid: '1203@g.us' }), null); assert.equal(hiddenOf(null), null);
  const main = readFileSync(new URL('../services/wa-bridge/src/main.js', import.meta.url), 'utf8');
  assert.match(main, /lidMapping\.getPNForLID\(lid\)/, 'a hidden id with no phone beside it asks the session\'s own map');
  assert.doesNotMatch(main, /printQRInTerminal/);
  assert.match(readFileSync(new URL('../services/wa-bridge/package.json', import.meta.url), 'utf8'), /"@whiskeysockets\/baileys": "7\./);
});

// Safwat 5 Dec «عايزه يستقبل جميع الرسائل من جميع البشر» — the bridge's log said «hidden: 3»: three messages skipped
test('a hidden id whose phone nobody knows is not skipped: it goes as the id itself, and its reply needs no phone check', () => {
  const wm = { key: { remoteJid: '99887766554433:2@lid', id: '3EB0D1', fromMe: false }, pushName: 'عميل', messageTimestamp: 1762000000, message: { conversation: 'السعر كام؟' } };
  assert.equal(inboundOf('wa2', wm, new Map(), '201099999999@s.whatsapp.net'), null, 'by default: only a phone');
  assert.deepEqual(inboundOf('wa2', wm, new Map(), '201099999999@s.whatsapp.net', { hidden: true }), { action: 'inbound', channel: 'wa2', jid: '99887766554433@lid', id: '3EB0D1', fromMe: false, name: 'عميل', kind: 'text', text: 'السعر كام؟', at: 1762000000 });
  // a phone that is known always wins over the id
  const known = new Map([['99887766554433@lid', '201012345678@s.whatsapp.net']]);
  assert.equal(inboundOf('wa2', wm, known, null, { hidden: true }).jid, '201012345678@s.whatsapp.net');
  // a group is nobody either way
  assert.equal(inboundOf('wa2', { key: { remoteJid: '1203@g.us', id: 'x1234' }, message: { conversation: 'x' } }, new Map(), null, { hidden: true }), null);
  assert.equal(isHiddenJid('99887766554433@lid'), true); assert.equal(isHiddenJid('201012345678@s.whatsapp.net'), false); assert.equal(isHiddenJid(null), false);
  const main = readFileSync(new URL('../services/wa-bridge/src/main.js', import.meta.url), 'utf8');
  assert.match(main, /inboundOf\(channel, wm, lids, me, \{ hidden: true \}\)/); assert.match(main, /isHiddenJid\(m\.jid\) \? \[\{ exists: true \}\]/);
});

// the old conversations (Safwat 5 Dec «عايز زرار لتحميل المحادثات القديمة»): what WhatsApp hands a newly linked device → cs-wa «history»
test('history: a chat\'s message goes at its own time by the chat\'s name; groups, protocol messages, a message with no time and one older than the days are left', () => {
  const T = 1765000000; const lids = new Map(); const me = '201000000002:3@s.whatsapp.net';
  const names = namesOf([{ id: '201012345678@s.whatsapp.net', name: '  ورشة النور ' }, { id: '99887766554433@lid', phoneNumber: '201155555555@s.whatsapp.net', name: 'سلمى' }, { id: '120363012345@g.us', name: 'جروب' }, { id: '201099999999@s.whatsapp.net' }, null]);
  assert.equal(names.get('201012345678@s.whatsapp.net'), 'ورشة النور');
  assert.equal(names.get('99887766554433@lid'), 'سلمى'); assert.equal(names.get('201155555555@s.whatsapp.net'), 'سلمى');
  assert.equal(names.size, 3, 'a group and a nameless chat name nobody');
  const wm = (jid, id, ts, extra = {}) => ({ key: { remoteJid: jid, id, fromMe: false, ...extra.key }, message: extra.message === undefined ? { conversation: 'نص' } : extra.message, messageTimestamp: ts });
  assert.deepEqual(historyOf('wa2', wm('201012345678@s.whatsapp.net', 'A1', T), lids, me, { names, since: T - 86400 }),
    { jid: '201012345678@s.whatsapp.net', id: 'A1', fromMe: false, name: 'ورشة النور', kind: 'text', text: 'نص', at: T });
  // what our own phone wrote in that chat carries the chat's name too (the thread is the person's)
  assert.equal(historyOf('wa2', wm('201012345678@s.whatsapp.net', 'A2', T, { key: { fromMe: true } }), lids, me, { names, since: 0 }).fromMe, true);
  assert.equal(historyOf('wa2', wm('201012345678@s.whatsapp.net', 'A2', T, { key: { fromMe: true } }), lids, me, { names, since: 0 }).name, 'ورشة النور');
  // a time as Baileys' Long
  assert.equal(historyOf('wa2', wm('201012345678@s.whatsapp.net', 'A3', { low: T, high: 0 }), lids, me, { names }).at, T);
  // left out
  assert.equal(historyOf('wa2', wm('201012345678@s.whatsapp.net', 'A4', T - 90000), lids, me, { names, since: T - 86400 }), null, 'older than the days');
  assert.equal(historyOf('wa2', wm('201012345678@s.whatsapp.net', 'A5', 0), lids, me, { names }), null, 'no time');
  assert.equal(historyOf('wa2', wm('120363012345@g.us', 'A6', T), lids, me, { names }), null, 'a group');
  assert.equal(historyOf('wa2', wm('201012345678@s.whatsapp.net', 'A7', T, { message: { protocolMessage: { type: 0 } } }), lids, me, { names }), null);
  // a hidden id: its phone from the chat's own row when known, else skipped — or kept as the id's own thread by its name
  assert.equal(historyOf('wa2', wm('99887766554433@lid', 'A8', T), lids, me, { names }), null);
  const hid = historyOf('wa2', wm('99887766554433@lid', 'A8', T), lids, me, { names, hidden: true });
  assert.deepEqual([hid.jid, hid.name], ['99887766554433@lid', 'سلمى']);
  learnLid(lids, '99887766554433@lid', '201155555555@s.whatsapp.net');
  assert.deepEqual([historyOf('wa2', wm('99887766554433@lid', 'A9', T), lids, me, { names }).jid, historyOf('wa2', wm('99887766554433@lid', 'A9', T), lids, me, { names }).name], ['201155555555@s.whatsapp.net', 'سلمى']);
  assert.ok(HISTORY_BATCH > 0 && HISTORY_BATCH <= 200, 'a batch fits one call of cs-wa');
});
test('history: it is over when the device was linked for it and nothing came for a while — never before the scan, never mid-delivery', () => {
  const now = 10_000_000;
  const base = { wanted: 30, armed: true, busy: 0, linkedAt: now - 60000, lastAt: now - 200000, now };
  assert.equal(historyDone(base), true, 'three quiet minutes after the last delivery');
  assert.equal(historyDone({ ...base, lastAt: now - 60000 }), false, 'a delivery a minute ago');
  assert.equal(historyDone({ ...base, busy: 1 }), false, 'a delivery in hand');
  assert.equal(historyDone({ ...base, armed: false }), false, 'not scanned again yet');
  assert.equal(historyDone({ ...base, wanted: null }), false, 'nothing wanted');
  assert.equal(historyDone({ ...base, linkedAt: 0 }), false, 'not linked');
  assert.equal(historyDone({ ...base, lastAt: 0, linkedAt: now - 300000 }), false, 'nothing came yet: ten minutes');
  assert.equal(historyDone({ ...base, lastAt: 0, linkedAt: now - 660000 }), true, 'nothing came at all');
});
test('history in main.js: the days come with every «state» answer, the messages go only while wanted, and the end is said once', () => {
  const src = readFileSync(new URL('../services/wa-bridge/src/main.js', import.meta.url), 'utf8');
  assert.match(src, /sock\.ev\.on\('messaging-history\.set'/);
  assert.match(src, /if \(!hist\.days\) return;/, 'nothing is sent unless the admin asked');
  assert.match(src, /call\('history', \{ channel, items: batch \}\)/);
  assert.match(src, /call\('history', \{ channel, items: \[\], done: true \}\)/);
  assert.match(src, /if \(e\.status === 409\) hist\.days = null/, 'the server no longer wants it: stop');
  assert.match(src, /u\.isNewLogin && hist\.days/, 'armed by the scan, not by an old session');
});

// ---------------------------------------------------------------- the instant line (0225 — Safwat 6 Dec «ما نخليه لحظي»)

test('the instant line: where to listen comes with the list — an https address, a key and the 64-hex secret topic, or no line', () => {
  const topic = 'wa-' + 'a1'.repeat(32);
  assert.deepEqual(liveOf({ channels: ['wa2'], live: { url: 'https://p.supabase.co/', key: 'k'.repeat(40), topic } }), { url: 'https://p.supabase.co', key: 'k'.repeat(40), topic });
  assert.equal(liveOf({ channels: ['wa2'] }), null, 'an older cs-wa');
  assert.equal(liveOf({ live: { url: 'http://p.supabase.co', key: 'k'.repeat(40), topic } }), null, 'https only');
  assert.equal(liveOf({ live: { url: 'https://p.supabase.co/x?y', key: 'k'.repeat(40), topic } }), null, 'a host, no path');
  assert.equal(liveOf({ live: { url: 'https://p.supabase.co', key: 'short', topic } }), null);
  assert.equal(liveOf({ live: { url: 'https://p.supabase.co', key: 'k'.repeat(40), topic: 'cs-inbox' } }), null, 'only the secret topic');
  assert.equal(liveOf(null), null);
});

test('a poke names a number or brings the test back — anything else is nothing', () => {
  assert.deepEqual(pokeOf({ ch: 'wa2' }), { channel: 'wa2' });
  assert.deepEqual(pokeOf({ ch: 't:abcd1234efgh5678', id: 'x' }), { test: 'abcd1234efgh5678' });
  for (const bad of [null, {}, { ch: 'messenger' }, { ch: 'wa0' }, { ch: 't:short' }, { ch: 't:HAS-UPPER-123' }, { ch: 5 }, { channel: 'wa2' }, { ch: 'c:wa0' }, { ch: 'x:wa2' }, { ch: 's:' }, { ch: 's' }]) assert.equal(pokeOf(bad), null);
  // 0242: a campaign, the admin's ask and the numbers' list
  assert.deepEqual(pokeOf({ ch: 'c:wa2' }), { campaign: 'wa2' }); assert.deepEqual(pokeOf({ ch: 'c' }), { campaign: null });
  assert.deepEqual(pokeOf({ ch: 's:wa12' }), { state: 'wa12' }); assert.deepEqual(pokeOf({ ch: 'n' }), { numbers: true });
});

test('the outbox waits 15 minutes on a proven line and wakes at a poke; a poke that came while it was busy ends the next wait at once', async () => {
  assert.equal(outboxWaitMs(true, false), 15 * 60000, '0242: a proven line is asked every 15 minutes by itself'); assert.equal(outboxWaitMs(true, true), 3000, 'right after a send: the next one soon');
  assert.equal(outboxWaitMs(false, false), 3000, 'no proven line = every 3 s, as before'); assert.equal(outboxWaitMs(false, true), 3000);
  const w = waker();
  assert.equal(await w.wait(5), 'time');
  const p = w.wait(60000); w.poke(); assert.equal(await p, 'poke');
  w.poke(); w.poke(); assert.equal(await w.wait(60000), 'poke', 'kept for the next wait');
  assert.equal(await w.wait(5), 'time', 'once');
  const q = w.wait(5); assert.equal(await q, 'time'); w.poke(); assert.equal(await w.wait(60000), 'poke', 'a wait that ran out leaves nothing behind');
});

test('the line is trusted only while its own test came back lately; a reply no poke announced takes the trust away', () => {
  let r = 0.123456; const pr = proof({ ttlMs: 1000, random: () => (r = (r * 7.31) % 1) });
  assert.equal(pr.ok(0), false, 'never proven');
  const n = pr.ask(); assert.match(n, /^[a-z0-9]{16}$/);
  assert.equal(pr.got('zzzzzzzzzzzzzzzz', 10), false, 'somebody else\'s nonce proves nothing'); assert.equal(pr.ok(10), false);
  assert.equal(pr.got(n, 10), true); assert.equal(pr.ok(500), true);
  assert.equal(pr.got(n, 20), false, 'a nonce counts once');
  assert.equal(pr.ok(1011), false, 'the proof runs out');
  pr.got(pr.ask(), 2000); assert.equal(pr.ok(2001), true); pr.drop(); assert.equal(pr.ok(2001), false);
  // a test that does not come back in lateMs: the line went silent — not trusted any more, even inside the ttl
  const lp = proof({ ttlMs: 11 * 60000, lateMs: 60000 }); lp.got(lp.ask(0), 10); assert.equal(lp.ok(100), true);
  lp.ask(300000); assert.equal(lp.ok(330000), true, 'a test on its way'); assert.equal(lp.ok(360000), false, 'no answer in a minute');
  lp.ask(400000); assert.equal(lp.ok(361000), false, 'a second test keeps the first one\'s time');
  const reply = [{ id: 'm1', jid: 'x', text: 'رد' }]; const auto = [{ id: 'm2', jid: 'x', text: 'تلقائي', auto: true }];
  assert.equal(missedPoke({ why: 'time', instant: true, got: false, items: reply }), true);
  assert.equal(missedPoke({ why: 'poke', instant: true, got: false, items: reply }), false, 'it was announced');
  assert.equal(missedPoke({ why: 'time', instant: false, got: false, items: reply }), false, 'no line was trusted');
  assert.equal(missedPoke({ why: 'time', instant: true, got: true, items: reply }), false, 'right after a send the bridge asks by itself');
  assert.equal(missedPoke({ why: 'time', instant: true, got: false, items: auto }), false, 'a paced automatic one comes on a later ask');
  assert.equal(missedPoke({ why: 'time', instant: true, got: false, items: [] }), false);
});

test('a number where no campaign can run asks once a minute, not every 15 s', () => {
  assert.equal(nextCampaignDelay({ items: [], reason: 'audience' }), 60000);
  assert.equal(nextCampaignDelay({ items: [], reason: 'not_live' }), 60000);
  assert.equal(nextCampaignDelay({ items: [], reason: 'idle' }), 60000, 'no proven line: once a minute');
  for (const reason of ['idle', 'not_live', 'audience']) assert.equal(nextCampaignDelay({ items: [], reason }, true), IDLE_MS, '0242: a proven line waits for the poke');
  assert.equal(nextCampaignDelay({ items: [], wait_ms: 12000 }, true), 12000, 'a running campaign keeps its pace');
  assert.equal(beatWaitMs(true), 5 * 60000); assert.equal(beatWaitMs(false), 60000);
  assert.equal(numbersWaitMs(true), 15 * 60000); assert.equal(numbersWaitMs(false), 60000);
  assert.equal(nextCampaignDelay({ items: [] }), 15000);
});

// a Realtime client that keeps what it was asked and lets the test play the server
function fakeRealtime() {
  const made = [];
  class Client {
    constructor(url, opts) { this.url = url; this.opts = opts; this.connected = true; this.closed = false; made.push(this); }
    isConnected() { return this.connected; }
    disconnect() { this.closed = true; this.connected = false; }
    channel(topic, params) {
      const ch = { topic, params, state: 'joining', handlers: [], status: null,
        on(type, filter, cb) { this.handlers.push({ type, filter, cb }); return this; },
        subscribe(cb) { this.status = cb; return this; } };
      this.ch = ch; return ch;
    }
    join() { this.ch.state = 'joined'; this.ch.status('SUBSCRIBED'); }
    drop() { this.ch.state = 'errored'; this.ch.status('CHANNEL_ERROR'); }
    say(payload, event = 'poke') { for (const h of this.ch.handlers) if (h.type === 'broadcast' && h.filter.event === event) h.cb({ type: 'broadcast', event, payload }); }
  }
  return { Client, made };
}
const LINE = { url: 'https://p.supabase.co', key: 'k'.repeat(40), topic: 'wa-' + 'b2'.repeat(32) };
function lineSetup() {
  const rt = fakeRealtime(); const calls = []; const pokes = []; const signals = []; const said = []; let t = 1000; let tick = null;
  const line = liveLine({ Client: rt.Client, call: async (a, b) => { calls.push([a, b]); return {}; }, onPoke: (c) => pokes.push(c), onSignal: (p) => signals.push(p), now: () => t,
    log: { info: (m) => said.push('on'), warn: (m) => said.push(typeof m === 'string' ? 'off' : 'warn') }, testEveryMs: 300000,
    timers: { set: (fn) => { tick = fn; return 1; }, clear: () => { tick = null; } } });
  return { rt, calls, pokes, signals, said, line, at: (v) => { t = v; }, tick: () => tick && tick() };
}

test('the line: a public channel on the secret topic with the public key; joined is not enough — it is instant only once its test came back', async () => {
  const x = lineSetup();
  assert.equal(x.line.instant(), false);
  x.line.set(LINE);
  const c = x.rt.made[0];
  assert.equal(c.url, 'wss://p.supabase.co/realtime/v1'); assert.deepEqual(c.opts, { params: { apikey: LINE.key } });
  assert.equal(c.ch.topic, LINE.topic); assert.equal(c.ch.params.config.private, false); assert.equal(c.ch.params.config.broadcast.self, false);
  assert.equal(x.line.instant(), false, 'not joined');
  c.join(); await Promise.resolve();
  assert.equal(x.calls.length, 1); assert.equal(x.calls[0][0], 'poke'); assert.match(x.calls[0][1].nonce, /^[a-z0-9]{16}$/);
  assert.equal(x.line.instant(), false, 'joined, not proven');
  c.say({ ch: 't:' + 'z'.repeat(16) }); assert.equal(x.line.instant(), false, 'a stranger\'s test proves nothing');
  c.say({ ch: 't:' + x.calls[0][1].nonce }); assert.equal(x.line.instant(), true);
  x.line.set({ ...LINE }); assert.equal(x.rt.made.length, 1, 'the same line is kept');
});

test('the line: a poke wakes its number; junk wakes nobody; a drop, a silent line or a missed reply send every number back to 3 s', async () => {
  const x = lineSetup(); x.line.set(LINE); const c = x.rt.made[0]; c.join(); await Promise.resolve();
  c.say({ ch: 't:' + x.calls[0][1].nonce }); x.pokes.length = 0;
  c.say({ ch: 'wa2' }); c.say({ ch: 'messenger' }); c.say({}); c.say({ ch: 'wa2' }, 'changed');
  assert.deepEqual(x.pokes, ['wa2']);
  c.say({ ch: 'c:wa2' }); c.say({ ch: 's:wa3' }); c.say({ ch: 'n' }); c.say({ ch: 'c' });
  assert.deepEqual(x.signals, [{ campaign: 'wa2' }, { state: 'wa3' }, { numbers: true }, { campaign: null }], '0242: the other pokes go to their loops');
  assert.deepEqual(x.pokes, ['wa2'], 'and wake no outbox');
  // the proof runs out when the tests stop coming back (the server broadcasts nothing)
  x.at(1000 + 5 * 60000); x.tick(); await Promise.resolve(); assert.equal(x.line.instant(), true, 'one test late: still inside the proof');
  x.at(1000 + 11 * 60000 + 1); assert.equal(x.line.instant(), false, 'two tests late: asked every 3 s again');
  c.say({ ch: 't:' + x.calls.at(-1)[1].nonce }); assert.equal(x.line.instant(), true, 'its test came back');
  // a silent line (0242 — the loops now sleep 15 minutes): a test that did not come back in a minute turns it off and wakes every loop
  x.pokes.length = 0; x.at(1000 + 20 * 60000); x.tick(); await Promise.resolve(); assert.equal(x.line.instant(), true, 'the test is on its way');
  x.at(1000 + 21 * 60000 + 1); assert.equal(x.line.instant(), false, 'no answer in a minute');
  x.tick(); await Promise.resolve(); assert.deepEqual(x.pokes, [null], 'every loop wakes and picks its pace again');
  c.say({ ch: 't:' + x.calls.at(-1)[1].nonce }); assert.equal(x.line.instant(), true, 'proven again');
  // a reply no poke announced
  x.pokes.length = 0; const before = x.calls.length; x.line.doubt(); await Promise.resolve();
  assert.equal(x.line.instant(), false); assert.deepEqual(x.pokes, [null], 'every number picks its pace again'); assert.equal(x.calls.length, before + 1, 'and the line is tested now');
  c.say({ ch: 't:' + x.calls.at(-1)[1].nonce }); assert.equal(x.line.instant(), true);
  // the socket drops
  x.pokes.length = 0; c.drop(); assert.equal(x.line.instant(), false); assert.deepEqual(x.pokes, [null]);
  c.join(); await Promise.resolve(); assert.equal(x.line.instant(), false, 'joined again: not trusted before its test');
  c.say({ ch: 't:' + x.calls.at(-1)[1].nonce }); assert.equal(x.line.instant(), true);
  c.connected = false; assert.equal(x.line.instant(), false, 'a socket that is not connected is no line');
});

// usage plan decision 31 (26 Dec — on live the socket closed at 06:09 UTC and the Realtime client never opened it again: both numbers
// asked every 3 s for hours): a line still off one whole test period after a tick found it off is opened anew
test('the line (1.5.1): closed and not coming back, or joined and silent, it is opened anew one test period on — once; one that came back is left', async () => {
  const P = 300000;
  // closed and not coming back (the live case): the next tick notes it, the one after opens a new socket on the same line
  let x = lineSetup(); x.line.set(LINE); let c = x.rt.made[0]; c.join(); await Promise.resolve(); c.say({ ch: 't:' + x.calls[0][1].nonce });
  assert.equal(x.line.instant(), true);
  x.at(1000 + P); x.tick(); await Promise.resolve(); c.say({ ch: 't:' + x.calls.at(-1)[1].nonce }); assert.equal(x.rt.made.length, 1, 'a healthy line is never touched');
  c.drop(); c.connected = false; assert.equal(x.line.instant(), false);
  x.at(1000 + 2 * P); x.tick(); await Promise.resolve(); assert.equal(x.rt.made.length, 1, 'off at one tick: noted, not yet opened again');
  x.pokes.length = 0; const warned = x.said.length;
  x.at(1000 + 3 * P - 1000); x.tick(); await Promise.resolve();
  assert.equal(x.rt.made.length, 2, 'still off a period on (a timer a moment early counts): a new socket'); assert.equal(c.closed, true, 'the old one closed');
  const n = x.rt.made[1]; assert.equal(n.url, c.url); assert.deepEqual(n.opts, c.opts); assert.equal(n.ch.topic, LINE.topic, 'the same line');
  assert.deepEqual(x.pokes, [null], 'every loop picks its pace again'); assert.ok(x.said.length > warned, 'the bridge log says it');
  n.join(); await Promise.resolve(); n.say({ ch: 't:' + x.calls.at(-1)[1].nonce }); assert.equal(x.line.instant(), true, 'the new socket proves itself');
  c.say({ ch: 'wa2' }); x.pokes.length = 0; c.say({ ch: 'wa2' }); assert.deepEqual(x.pokes, [], 'the thrown-away socket is never heard again');
  // an off line is opened anew at most once a period
  n.drop(); n.connected = false;
  x.at(1000 + 4 * P); x.tick(); x.at(1000 + 4 * P + 60000); x.tick(); await Promise.resolve(); assert.equal(x.rt.made.length, 2, 'noted, and a tick soon after waits its period');
  x.at(1000 + 5 * P); x.tick(); await Promise.resolve(); assert.equal(x.rt.made.length, 3);
  // off at a tick but back by the next one by itself: left alone
  x = lineSetup(); x.line.set(LINE); c = x.rt.made[0]; c.join(); await Promise.resolve(); c.say({ ch: 't:' + x.calls[0][1].nonce });
  c.drop(); x.at(1000 + P); x.tick(); await Promise.resolve();
  c.join(); await Promise.resolve(); c.say({ ch: 't:' + x.calls.at(-1)[1].nonce }); assert.equal(x.line.instant(), true);
  x.at(1000 + 2 * P); x.tick(); await Promise.resolve(); assert.equal(x.rt.made.length, 1, 'it came back: no new socket');
  // joined and silent: its tests never come back — opened anew too
  x = lineSetup(); x.line.set(LINE); c = x.rt.made[0]; c.join(); await Promise.resolve(); c.say({ ch: 't:' + x.calls[0][1].nonce });
  x.at(1000 + P); x.tick(); await Promise.resolve(); // this test never comes back
  x.at(1000 + 2 * P); x.tick(); await Promise.resolve(); assert.equal(x.line.instant(), false); assert.equal(x.rt.made.length, 1, 'silent at one tick: noted');
  x.at(1000 + 3 * P); x.tick(); await Promise.resolve(); assert.equal(x.rt.made.length, 2, 'silent a period on: a new socket');
  // no line given: nothing to watch
  x.line.set(null); x.at(1000 + 4 * P); x.tick(); x.at(1000 + 5 * P); x.tick(); await Promise.resolve(); assert.equal(x.rt.made.length, 2);
  x.line.stop();
});

test('the line: another topic replaces it (the old socket is closed and never heard again); none closes it; nothing of a message is logged', async () => {
  const x = lineSetup(); x.line.set(LINE); const old = x.rt.made[0]; old.join(); await Promise.resolve(); old.say({ ch: 't:' + x.calls[0][1].nonce });
  x.line.set({ ...LINE, topic: 'wa-' + 'c3'.repeat(32) });
  assert.equal(old.closed, true); assert.equal(x.rt.made.length, 2); assert.equal(x.line.instant(), false);
  x.pokes.length = 0; old.ch.state = 'joined'; old.connected = true; old.say({ ch: 'wa2' }); old.ch.status('SUBSCRIBED');
  assert.deepEqual(x.pokes, [], 'the old line says nothing'); 
  x.line.set(null); assert.equal(x.rt.made[1].closed, true); assert.equal(x.line.instant(), false);
  x.line.set(null); assert.equal(x.rt.made.length, 2);
  x.line.stop();
  const src = readFileSync(new URL('../services/wa-bridge/src/live.js', import.meta.url), 'utf8');
  assert.ok(!/log\.(info|warn|error)\([^)]*(payload|nonce|topic|key)/.test(src), 'the line logs no topic, key or payload');
});


// Safwat 6 Dec «الصور و ال voices مبتشتغلش لو حد بعتها»: the bridge took a picture or a voice note as its kind only — no file
test('the media of a message: the kinds the inbox shows, by WhatsApp\'s own type and size — never a view-once one, never one too big', () => {
  assert.deepEqual(mediaOf({ imageMessage: { mimetype: 'image/jpeg', fileLength: 120000, caption: 'ده' } }), { mime: 'image/jpeg', size: 120000 });
  assert.deepEqual(mediaOf({ audioMessage: { mimetype: 'audio/ogg; codecs=opus', fileLength: { low: 9000, high: 0 }, ptt: true } }), { mime: 'audio/ogg', size: 9000 }, 'a voice note; the size as a Long');
  assert.deepEqual(mediaOf({ stickerMessage: { mimetype: 'image/webp', fileLength: '4000' } }), { mime: 'image/webp', size: 4000 });
  assert.deepEqual(mediaOf({ ephemeralMessage: { message: { videoMessage: { mimetype: 'video/mp4', fileLength: 500000 } } } }), { mime: 'video/mp4', size: 500000 }, 'a disappearing chat');
  assert.deepEqual(mediaOf({ documentWithCaptionMessage: { message: { documentMessage: { mimetype: 'application/pdf' } } } }), { mime: 'application/pdf', size: null }, 'no size said: the download is checked');
  assert.equal(mediaOf({ conversation: 'نص' }), null);
  assert.equal(mediaOf({ documentMessage: { mimetype: 'application/zip', fileLength: 100 } }), null, 'a type the inbox does not show');
  assert.equal(mediaOf({ imageMessage: { mimetype: 'image/jpeg', fileLength: MEDIA_MAX + 1 } }), null, 'bigger than the limit: not downloaded at all');
  assert.equal(mediaOf({ viewOnceMessageV2: { message: { imageMessage: { mimetype: 'image/jpeg', fileLength: 1000 } } } }), null, 'view once stays on the phone');
  assert.equal(mediaOf({ ephemeralMessage: { message: { viewOnceMessage: { message: { imageMessage: { mimetype: 'image/jpeg' } } } } } }), null);
  assert.equal(mediaOf({ audioMessage: { mimetype: 'audio/ogg', viewOnce: true } }), null);
  assert.equal(mediaOf(null), null);
  const main = readFileSync(new URL('../services/wa-bridge/src/main.js', import.meta.url), 'utf8');
  assert.match(main, /downloadMediaMessage\(\{ \.\.\.wm, message: plainOf\(wm\.message\) \}, 'buffer', \{\}, \{ logger: quiet, reuploadRequest: sock\.updateMediaMessage \}\)/, 'Baileys\' own download, its debug lines silent');
  assert.match(main, /!sent\.fromMe && took && \(took\.kind !== 'duplicate' \|\| again > 0\) && mediaOf\(wm\.message\)/, 'only an incoming message the server just took — or one whose first answer was lost');
  assert.match(main, /callBig\('media', \{ channel, id, mime: md\.mime, data: /);
  assert.doesNotMatch(main, /log\.(info|warn|error)\([^)]*\b(buf|data|caption|text)\b/, 'nothing of a message or a file is logged');
});

// Safwat 6 Dec «جربت و مفيش رد وصل»: the server was slow for seven minutes and the bridge's one try (20 s) dropped his message
test('a message the server did not take is tried again — a lost answer, a 5xx, a 429; a 4xx is final; the waits end', async () => {
  const E = (status) => Object.assign(new Error('x'), status === undefined ? {} : { status });
  assert.equal(againAfter(E()), true, 'no answer at all (a timeout, the network)'); assert.equal(againAfter(E(500)), true); assert.equal(againAfter(E(503)), true);
  assert.equal(againAfter(E(546)), true); assert.equal(againAfter(E(429)), true); assert.equal(againAfter(E(408)), true);
  assert.equal(againAfter(E(400)), false); assert.equal(againAfter(E(401)), false); assert.equal(againAfter(E(403)), false); assert.equal(againAfter(E(404)), false);
  assert.deepEqual(DELIVER_WAITS, [3000, 10000, 30000, 60000, 120000, 300000]); assert.ok(LINE_MAX >= 100);
  // slow twice, then taken: three sends, two waits, the answer of the third
  let n = 0; const slept = []; const tries = [];
  const out = await deliver(async () => { n += 1; if (n < 3) throw E(n === 1 ? undefined : 503); return { result: 'ok', kind: 'in' }; }, { sleep: async (ms) => { slept.push(ms); }, onRetry: (i, e) => tries.push([i, e.status ?? null]) });
  assert.deepEqual(out, { result: 'ok', kind: 'in' }); assert.equal(n, 3); assert.deepEqual(slept, [3000, 10000]); assert.deepEqual(tries, [[1, null], [2, 503]]);
  // the server's «no» is not asked twice
  n = 0; await assert.rejects(deliver(async () => { n += 1; throw E(400); }, { sleep: async () => {} }), (e) => e.status === 400); assert.equal(n, 1);
  // every try failed: one send and one more per wait, then the last error
  n = 0; const all = []; await assert.rejects(deliver(async () => { n += 1; throw E(504); }, { sleep: async (ms) => { all.push(ms); } }), (e) => e.status === 504);
  assert.equal(n, DELIVER_WAITS.length + 1); assert.deepEqual(all, DELIVER_WAITS);
  // a number that was ended (unlinked, removed from the list) stops trying
  n = 0; let alive = true; await assert.rejects(deliver(async () => { n += 1; throw E(); }, { sleep: async () => { alive = false; }, alive: () => alive })); assert.equal(n, 1);
  const main = readFileSync(new URL('../services/wa-bridge/src/main.js', import.meta.url), 'utf8');
  assert.match(main, /inLine\(async \(\) => \{[\s\S]{0,200}deliver\(\(\) => call\('inbound', sent\), \{ alive: \(\) => !st\.stopped/, 'the incoming messages of a number go one after the other, each tried again');
  assert.match(main, /if \(inWaiting >= LINE_MAX\) \{ seen\.refused \+= 1; continue; \}/, 'the line is bounded');
  assert.doesNotMatch(main, /'inbound not taken[^']*'[^\n]*\b(text|jid|name|sent\.id)\b/, 'the log says a status and a try only');
});

test('a picture inside a wrapper the bridge did not open is a picture, and a shape it does not know says its parts\' names (Safwat 6 Dec — «[رسالة]» with no file)', () => {
  const img = { imageMessage: { mimetype: 'image/jpeg', fileLength: 5000, caption: 'ده' } };
  // the wrappers Baileys' own normalizeMessageContent opens: an album's picture / the HD copy, a view-once extension, a status
  for (const w of ['associatedChildMessage', 'groupStatusMessage', 'groupStatusMessageV2']) {
    assert.deepEqual(contentOf({ [w]: { message: img } }), { kind: 'image', text: 'ده' }, w);
    assert.deepEqual(mediaOf({ [w]: { message: img } }), { mime: 'image/jpeg', size: 5000 }, w);
    assert.deepEqual(plainOf({ [w]: { message: img } }), img, w);
  }
  assert.deepEqual(contentOf({ ephemeralMessage: { message: { associatedChildMessage: { message: img } } } }), { kind: 'image', text: 'ده' }, 'one inside the other');
  assert.deepEqual(contentOf({ viewOnceMessageV2Extension: { message: { audioMessage: { mimetype: 'audio/ogg' } } } }), { kind: 'audio', text: '' });
  assert.equal(mediaOf({ viewOnceMessageV2Extension: { message: { audioMessage: { mimetype: 'audio/ogg', fileLength: 100 } } } }), null, 'a view-once voice note stays on the phone');
  assert.equal(mediaOf({ associatedChildMessage: { message: { viewOnceMessageV2: { message: img } } } }), null, 'view once at any depth');
  // a video note, an animated sticker
  assert.deepEqual(contentOf({ ptvMessage: { mimetype: 'video/mp4' } }), { kind: 'video', text: '' });
  assert.deepEqual(mediaOf({ ptvMessage: { mimetype: 'video/mp4', fileLength: 9000 } }), { mime: 'video/mp4', size: 9000 });
  assert.deepEqual(contentOf({ lottieStickerMessage: { message: { stickerMessage: { mimetype: 'application/was' } } } }), { kind: 'sticker', text: '' });
  assert.equal(mediaOf({ lottieStickerMessage: { message: { stickerMessage: { mimetype: 'application/was' } } } }), null, 'not a type the inbox shows');
  // an album's header, a pin, a poll's vote: nothing a person reads — the album's pictures follow as their own messages
  for (const k of ['albumMessage', 'pinInChatMessage', 'keepInChatMessage', 'pollUpdateMessage', 'encReactionMessage']) assert.equal(contentOf({ [k]: { x: 1 }, messageContextInfo: {} }), null, k);
  // a shape nobody knows: «other», with the names of its parts — WhatsApp's field names, never a value
  const odd = { key: { remoteJid: '201012345678@s.whatsapp.net', id: '3EB0F1' }, messageTimestamp: 1762000000, message: { messageContextInfo: { a: 1 }, eventMessage: { name: 'سر' }, 'bad key!': 1, empty: null } };
  const b = inboundOf('wa2', odd, new Map());
  assert.equal(b.kind, 'other'); assert.equal(b.node, 'eventMessage');
  assert.ok(!JSON.stringify(b).includes('سر'), 'no value of the message goes with the names');
  assert.equal(nodesOf({ a1: {}, b2: {}, c3: {}, d4: {} }), 'a1,b2,c3', 'three names at most');
  assert.equal(nodesOf({ ephemeralMessage: { message: { pollCreationMessageV3: {} } } }), 'pollCreationMessageV3', 'out of its wrappers');
  assert.equal('node' in inboundOf('wa2', { key: odd.key, message: { conversation: 'نص' } }, new Map()), false, 'a known kind carries no names');
  assert.equal('node' in inboundOf('wa2', { key: odd.key, message: { messageContextInfo: {} } }, new Map()), false, 'nothing to name');
  // the download takes the message out of its wrappers
  const main = readFileSync(new URL('../services/wa-bridge/src/main.js', import.meta.url), 'utf8');
  assert.match(main, /downloadMediaMessage\(\{ \.\.\.wm, message: plainOf\(wm\.message\) \}/);
});

test('the HD copy of a picture names the first message, so the server keeps one (Safwat 7 Dec — «الصورة اتكررت مرتين و انا بعتها مرة واحدة»)', () => {
  const img = { imageMessage: { mimetype: 'image/jpeg', fileLength: 577000 } };
  const parent = { remoteJid: '201012345678@s.whatsapp.net', fromMe: false, id: 'AC0DLIGHT1' };
  const hd = { messageContextInfo: { messageAssociation: { associationType: 10, parentMessageKey: parent } }, associatedChildMessage: { message: img } };
  assert.equal(copyOf(hd), 'AC0DLIGHT1');
  assert.equal(copyOf({ associatedChildMessage: { message: { ...img, messageContextInfo: { messageAssociation: { associationType: 'HD_IMAGE_DUAL_UPLOAD', parentMessageKey: parent } } } } }), 'AC0DLIGHT1', 'the association inside the wrapper, its type by name');
  assert.equal(copyOf({ ephemeralMessage: { message: hd } }), 'AC0DLIGHT1', 'in a disappearing chat');
  // not a copy: a plain picture, a wrapped one that names nobody, an album's picture, a bad id
  assert.equal(copyOf(img), null);
  assert.equal(copyOf({ associatedChildMessage: { message: img } }), null);
  assert.equal(copyOf({ ...img, messageContextInfo: { messageAssociation: { associationType: 10, parentMessageKey: parent } } }), null, 'not wrapped');
  for (const t of [1, 'MEDIA_ALBUM']) assert.equal(copyOf({ messageContextInfo: { messageAssociation: { associationType: t, parentMessageKey: parent } }, associatedChildMessage: { message: img } }), null, 'an album');
  assert.equal(copyOf({ messageContextInfo: { messageAssociation: { associationType: 10, parentMessageKey: { id: 'a b' } } }, associatedChildMessage: { message: img } }), null);
  // the body says it; the first message says nothing; a copy is no part of the old conversations
  const key = { remoteJid: '201012345678@s.whatsapp.net', id: 'AC3DHDCOPY' };
  const b = inboundOf('wa2', { key, messageTimestamp: 1762000002, message: hd }, new Map());
  assert.deepEqual([b.kind, b.of], ['image', 'AC0DLIGHT1']);
  assert.equal('of' in inboundOf('wa2', { key: { ...key, id: 'AC0DLIGHT1' }, messageTimestamp: 1762000000, message: img }, new Map()), false);
  assert.equal('of' in inboundOf('wa2', { key: { ...key, id: 'AC0DLIGHT1' }, messageTimestamp: 1762000000, message: hd }, new Map()), false, 'never a copy of itself');
  assert.equal(historyOf('wa2', { key, messageTimestamp: 1762000002, message: hd }, new Map(), null), null);
  assert.notEqual(historyOf('wa2', { key, messageTimestamp: 1762000002, message: img }, new Map(), null), null);
  // the bridge: a «copy» hands its file for the first message, kept beside the light one
  const main = readFileSync(new URL('../services/wa-bridge/src/main.js', import.meta.url), 'utf8');
  assert.match(main, /took\.kind === 'copy'[\s\S]{0,160}sendMedia\(sock, wm, took\.id, true\)/);
  assert.match(main, /replace \? \{ replace: true \} : \{\}/);
});

// Deleting a message (Safwat 19 Dec «لو مسحتها من الموبايل تتمسح من السيستم و كمان اقدر امسح رسالة من الجميع» — bridge 1.4.0,
// docs/superpowers/plans/2026-12-19-chat-delete.md). Baileys 7.0.2 (process-message.ts): «delete for everyone» is a messages.update
// whose update is { message: null, messageStubType: REVOKE } on the deleted message's id, the key's fromMe = who deleted;
// «delete for me» on the phone is messages.delete { keys } (chat-utils.ts — an app-state action); a cleared chat is { jid, all }.
test('19 Dec: a message deleted for everyone (messages.update) → whose it was; a receipt, an edit, a group\'s are none', () => {
  const JID = '201012345678@s.whatsapp.net';
  const revoke = (key) => ({ key, update: { message: null, messageStubType: 1, key: { ...key, id: 'REVOKEMSG0001' } } });
  assert.deepEqual(revokedOf([revoke({ remoteJid: JID, fromMe: false, id: 'IN0000000001' })]), [{ id: 'IN0000000001', scope: 'everyone', by: 'them' }]);
  assert.deepEqual(revokedOf([revoke({ remoteJid: JID, fromMe: true, id: 'OUT000000002' })]), [{ id: 'OUT000000002', scope: 'everyone', by: 'us' }]);
  assert.deepEqual(revokedOf([revoke({ remoteJid: '123456789012@lid', fromMe: false, id: 'IN0000000003' })]), [{ id: 'IN0000000003', scope: 'everyone', by: 'them' }], 'a hidden id\'s chat');
  assert.deepEqual(revokedOf([{ key: { remoteJid: JID, fromMe: false, id: 'IN0000000004' }, update: { message: null, messageStubType: 'REVOKE' } }]), [{ id: 'IN0000000004', scope: 'everyone', by: 'them' }], 'the stub type by its name');
  // not a revoke: a receipt, an edit (a message came with it), another stub, a group, a broadcast, no id
  assert.deepEqual(revokedOf([
    { key: { remoteJid: JID, fromMe: true, id: 'OUT000000005' }, update: { status: 3 } },
    { key: { remoteJid: JID, fromMe: false, id: 'IN0000000006' }, update: { message: { conversation: 'اتعدلت' }, messageStubType: 1 } },
    { key: { remoteJid: JID, fromMe: false, id: 'IN0000000007' }, update: { message: null, messageStubType: 2 } },
    revoke({ remoteJid: '120363012345@g.us', fromMe: false, id: 'IN0000000008' }),
    revoke({ remoteJid: 'status@broadcast', fromMe: false, id: 'IN0000000009' }),
    revoke({ remoteJid: JID, fromMe: false, id: 'x y' }), revoke({ remoteJid: JID, fromMe: false }), null, 'x',
  ]), []);
  assert.deepEqual(revokedOf(null), []);
});
test('19 Dec: messages deleted on the phone «for me» (messages.delete) → their ids; a whole chat cleared is no message\'s delete', () => {
  const JID = '201012345678@s.whatsapp.net';
  assert.deepEqual(deletedOf({ keys: [{ remoteJid: JID, id: 'IN0000000001', fromMe: false }, { remoteJid: JID, id: 'OUT000000002', fromMe: true }, { remoteJid: '123456789012@lid', id: 'IN0000000003', fromMe: false }] }),
    [{ id: 'IN0000000001', scope: 'me' }, { id: 'OUT000000002', scope: 'me' }, { id: 'IN0000000003', scope: 'me' }]);
  assert.deepEqual(deletedOf({ jid: JID, all: true }), [], 'a cleared chat: the conversation here is not wiped');
  assert.deepEqual(deletedOf({ keys: [{ remoteJid: '120363012345@g.us', id: 'IN0000000004' }, { remoteJid: JID, id: 'no id!' }, { remoteJid: JID }, null] }), []);
  assert.deepEqual(deletedOf(null), []); assert.deepEqual(deletedOf({ keys: 'x' }), []);
});
test('19 Dec: the key of a message of ours to delete for everyone — the chat, the id, ours; nothing for a bad id or chat', () => {
  assert.deepEqual(revokeKey({ jid: '201012345678@s.whatsapp.net', wa_id: '3EB0D0000001' }), { remoteJid: '201012345678@s.whatsapp.net', fromMe: true, id: '3EB0D0000001' });
  assert.deepEqual(revokeKey({ jid: '123456789012@lid', wa_id: '3EB0D0000002' }), { remoteJid: '123456789012@lid', fromMe: true, id: '3EB0D0000002' });
  assert.equal(revokeKey({ jid: '120363012345@g.us', wa_id: '3EB0D0000003' }), null, 'never a group');
  assert.equal(revokeKey({ jid: '201012345678@s.whatsapp.net', wa_id: 'wamid.HBgM' + 'x'.repeat(250) }), null);
  assert.equal(revokeKey({ jid: '201012345678@s.whatsapp.net' }), null); assert.equal(revokeKey(null), null);
});
test('19 Dec: a revoke that came with no poke is a missed poke too (the database pokes for it as for a reply)', () => {
  const revokes = [{ id: 'a', jid: '201012345678@s.whatsapp.net', wa_id: '3EB0D0000001' }];
  assert.equal(missedPoke({ why: 'time', instant: true, got: false, items: revokes }), true);
  assert.equal(missedPoke({ why: 'poke', instant: true, got: false, items: revokes }), false);
});
test('the bridge says its version (1.5.1), and main.js listens for both deletions and answers every revoke', () => {
  const pkg = JSON.parse(readFileSync(new URL('../services/wa-bridge/package.json', import.meta.url), 'utf8'));
  assert.equal(pkg.version, '1.5.1');
  const lock = JSON.parse(readFileSync(new URL('../services/wa-bridge/package-lock.json', import.meta.url), 'utf8')); assert.deepEqual([lock.version, lock.packages[''].version], ['1.5.1', '1.5.1']);
  const main = readFileSync(new URL('../services/wa-bridge/src/main.js', import.meta.url), 'utf8');
  assert.match(main, /sock\.ev\.on\('messages\.delete'/);
  assert.match(main, /revokedOf\(updates\)/);
  assert.match(main, /call\('revoked', \{ id: r\.id, ok: true \}\)/);
  assert.match(main, /call\('revoked', \{ id: r\.id, ok: false/);
  assert.match(main, /delete: key/, 'Baileys\' own «delete for everyone»');
  // 1.5.0: a campaign's message is typed first, and its result told again when cs-wa did not answer
  assert.match(main, /await typing\(it\.jid\)/); assert.match(main, /deliver\(\(\) => call\('campaign_result', body\)/);
});
// WhatsApp's first sync after a new link replays every «delete for me» the phone ever made (Baileys' processSyncAction emits
// messages.delete for each, with no date): told to cs-wa, messages deleted on the phone long before this would vanish from the
// system at the next re-link. They are not told for the first minutes after the QR was scanned.
test('19 Dec: «delete for me» right after a new link is the phone\'s old ones replayed — not told for the first ten minutes; later ones, and a session that only reconnected, are', () => {
  const t0 = Date.parse('2026-12-19T10:00:00Z');
  assert.equal(FRESH_LINK_MS, 10 * 60 * 1000);
  assert.equal(replayedAtLink(t0, t0 + 1000), true);
  assert.equal(replayedAtLink(t0, t0 + FRESH_LINK_MS - 1), true);
  assert.equal(replayedAtLink(t0, t0 + FRESH_LINK_MS), false);
  assert.equal(replayedAtLink(0, t0), false, 'an old session that reconnected: what was deleted while it was away is told');
  assert.equal(replayedAtLink(null, t0), false); assert.equal(replayedAtLink(undefined, t0), false);
  assert.equal(replayedAtLink(t0, t0 - 5000), true, 'a clock that stepped back is still «just linked»');
  const main = readFileSync(new URL('../services/wa-bridge/src/main.js', import.meta.url), 'utf8');
  assert.match(main, /if \(u\.isNewLogin\) st\.linkedNew = Date\.now\(\)/, 'the scan itself marks the link — not a reconnect');
  assert.match(main, /replayedAtLink\(st\.linkedNew, Date\.now\(\)\)/, 'asked before a «for me» deletion is told');
  // a «delete for everyone» is a message of its own, never replayed by the first sync: told at once, new link or not
  assert.doesNotMatch(main.split("sock.ev.on('messages.update'")[1].split("sock.ev.on('messages.delete'")[0], /replayedAtLink/);
});

// ---------------------------------------------------------------- the sign-in codes (SF-019)
test('19.3 · a code has its own line: the k: poke wakes it, and two codes are 3 s apart at most', () => {
  assert.deepEqual(pokeOf({ ch: 'k:wa1' }), { codes: 'wa1' });
  assert.equal(pokeOf({ ch: 'k:not-a-number' }), null);
  assert.deepEqual(pokeOf({ ch: 'c:wa1' }), { campaign: 'wa1' }, 'the campaign poke still reads as one');
  assert.deepEqual(pokeOf({ ch: 's:wa2' }), { state: 'wa2' });
  assert.ok(CODE_GAP_MS <= 3000, 'the gap between two codes is 3 s at most');
  assert.ok(codeWaitMs(true) < codeWaitMs(false), 'with something in hand the loop comes back sooner');
  assert.equal(codeWaitMs(false), 15000, 'a poke that never came leaves the code at most 15 s waiting');
});

test('19.6 · the echo of a code is remembered by its message id, and the memory is capped', () => {
  const ids = codeIdsOf(3);
  for (const one of ['A', 'B', 'C']) ids.add(one);
  assert.equal(ids.has('B'), true);
  ids.add('D');
  assert.equal(ids.size, 3);
  assert.equal(ids.has('A'), false, 'the oldest went, so the memory cannot grow without end');
  assert.equal(ids.has(null), false);
  assert.equal(codeIdsOf().has('x'), false);
});

test('19.6 · how a code ended, as cs-wa takes it', () => {
  assert.deepEqual(codeSentOf({ id: 'c1' }, true, '3EB0'), { action: 'code_sent', id: 'c1', ok: true, wa_id: '3EB0' });
  assert.deepEqual(codeSentOf({ id: 'c1' }, false), { action: 'code_sent', id: 'c1', ok: false, error: 'send_failed' });
  assert.deepEqual(codeSentOf({ id: 'c1' }, false, null, 'no_phone'),
    { action: 'code_sent', id: 'c1', ok: false, error: 'no_phone' });
});

test('19.3 · a code goes out while five automatic messages wait, and two codes are 3 s apart', async () => {
  const asked = [];
  const gaps = [];
  const remembered = [];
  const items = [{ id: 'c1', jid: '201012345678@s.whatsapp.net', text: 'code one' },
    { id: 'c2', jid: '201012345679@s.whatsapp.net', text: 'code two' }];
  const turn = await codeTurnOf({
    channel: 'wa1',
    // the inbox has five automatic messages waiting: the codes' line never asks for them
    call: async (action, body) => {
      asked.push([action, body]);
      if (action === 'codes') return { items };
      return { result: 'ok' };
    },
    send: async () => ({ key: { id: '3EB0' + remembered.length } }),
    sleep: async (ms) => gaps.push(ms),
    remember: (id) => remembered.push(id),
  });
  assert.deepEqual(turn, { sent: 2, failed: 0 });
  assert.deepEqual(asked.map((one) => one[0]), ['codes', 'code_sent', 'code_sent'],
    'it asks for the codes and nothing of the inbox');
  assert.deepEqual(remembered, ['3EB00', '3EB01'], 'both ids are remembered for the echo guard');
  assert.deepEqual(gaps, [CODE_GAP_MS, CODE_GAP_MS], 'a pause after each code, and 3 s at most');
  assert.ok(gaps.every((ms) => ms <= 3000));
});

test('19.3 · a code with no phone is told failed, and never sent', async () => {
  const told = [];
  let sent = 0;
  const turn = await codeTurnOf({
    channel: 'wa1',
    call: async (action, body) => {
      if (action === 'codes') return { items: [{ id: 'c9', jid: null, text: 'x' }] };
      told.push(body);
      return {};
    },
    send: async () => {
      sent += 1;
      return { key: { id: 'x' } };
    },
  });
  assert.deepEqual(turn, { sent: 0, failed: 1 });
  assert.equal(sent, 0, 'nothing was sent');
  assert.deepEqual(told, [{ action: 'code_sent', id: 'c9', ok: false, error: 'no_phone' }]);
});
