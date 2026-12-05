import { test } from 'node:test'; import assert from 'node:assert/strict';
import { contentOf, inboundOf, receiptOf, phoneOfUser, api, nextCampaignDelay, channelsOf, numbersOf, plan, sweep, MAX_NUMBERS, typingMs, autoGapMs } from '../services/wa-bridge/src/logic.js';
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
