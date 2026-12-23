// WhatsApp numbers, any count, each for the customers, the makers or the team (Safwat 3 Dec — docs/superpowers/plans/2026-12-03-wa-numbers.md;
// the team's 5 Dec — 2026-12-05-wa-three-kinds.md): the pure rules every sender shares — the channel shape, each number's Vault secret, the
// default name, the next id, the number the system writes from (decision 6), the 24-hour window and each number's daily cap (decision 7).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  WA_RE, isWa, ORDERS, QR_OK, AUDIENCES, AUD_WORD, secretName, numberOf, defaultName, nextId, waRows, isMetaWa, isQrWa, audienceOf, numberFor, conversationFor, USES, useOf, doesUse, doesCampaigns, defaultsOf, askedOf, WINDOW_MS, windowOpen, capOf,
} from '../../supabase/functions/_shared/wa-numbers.js';
import { channelLabel } from '../../supabase/functions/_shared/cs-auto.js';

const SQL = readFileSync(new URL('../../supabase/migrations/0214_wa_numbers.sql', import.meta.url), 'utf8');
const SQL15 = readFileSync(new URL('../../supabase/migrations/0215_wa_team.sql', import.meta.url), 'utf8');

test('the channel shape: wa1 … wa99 (the migration\'s checks say the same)', () => {
  for (const ok of ['wa1', 'wa2', 'wa3', 'wa4', 'wa10', 'wa99']) assert.ok(isWa(ok), ok);
  for (const no of ['wa0', 'wa100', 'wa01', 'whatsapp', 'messenger', '', null, 4]) assert.equal(isWa(no), false, String(no));
  assert.equal(WA_RE.source, '^wa[1-9][0-9]?$');
  assert.ok(SQL.includes("'^wa[1-9][0-9]?$'"), 'the SQL checks use the same shape');
  assert.equal(ORDERS, 'wa3'); assert.deepEqual(QR_OK, ['wa1', 'wa2'], 'the orders\' number is off the bridge (0215)');
  assert.equal(numberOf('wa12'), 12); assert.ok(Number.isNaN(numberOf('x')));
});

test('each Meta number its own Vault secret: WhatsApp 1 keeps «meta_wa», another «meta_wa_<channel>» — the names cs_secret_name_ok takes', () => {
  assert.equal(secretName('wa1'), 'meta_wa');
  assert.equal(secretName('wa2'), 'meta_wa_wa2'); assert.equal(secretName('wa17'), 'meta_wa_wa17');
  assert.equal(secretName('messenger'), null); assert.equal(secretName('wa100'), null);
  const re = /p_name ~ '(\^meta_wa_wa[^']+)'/.exec(SQL); assert.ok(re, 'the SQL name rule');
  const sqlRe = new RegExp(re[1]);
  for (const id of ['wa2', 'wa9', 'wa10', 'wa99']) assert.ok(sqlRe.test(secretName(id)), id);
  assert.equal(sqlRe.test('meta_wa_wa1'), false, 'WhatsApp 1 is «meta_wa» only');
});

test('the default name and the next id follow the SQL (cs_wa_default_name / cs_wa_number_add) — the three kinds (0215)', () => {
  assert.equal(defaultName('wa4', 'customers'), 'واتساب 4 · العملاء');
  assert.equal(defaultName('wa5', 'vendors'), 'واتساب 5 · المبتكرين');
  assert.equal(defaultName('wa6', 'team'), 'واتساب 6 · الفريق');
  assert.deepEqual(AUDIENCES, ['customers', 'vendors', 'team']);
  assert.ok(SQL15.includes("'واتساب ' || substr(p_id, 3) || ' · '"), 'the SQL builds the same words');
  for (const k of AUDIENCES) assert.ok(SQL15.includes("'" + AUD_WORD[k] + "'"), k);
  assert.ok(SQL15.includes("p_audience not in ('customers', 'vendors', 'team')"), 'the SQL takes the same three kinds');
  assert.equal(nextId(['wa1', 'wa2', 'wa3']), 'wa4');
  assert.equal(nextId(['wa1', 'wa2', 'wa3', 'wa7', 'messenger']), 'wa8');
  assert.equal(nextId([]), 'wa4', 'from wa4 always');
  assert.equal(nextId(['wa99']), null, 'no room past wa99');
});

test('the WhatsApp rows in their number\'s order; Meta / QR; the role (Messenger / Instagram are the customers\')', () => {
  const rows = [{ id: 'messenger', kind: 'meta' }, { id: 'wa10', kind: 'meta', audience: 'vendors' }, { id: 'wa2', kind: 'qr', audience: 'vendors' }, { id: 'wa1', kind: 'meta', audience: 'customers' }, null];
  assert.deepEqual(waRows(rows).map((r) => r.id), ['wa1', 'wa2', 'wa10']);
  assert.equal(isMetaWa(rows[1]), true); assert.equal(isMetaWa(rows[0]), false, 'Messenger is not a WhatsApp number');
  assert.equal(isQrWa(rows[2]), true); assert.equal(isQrWa(rows[1]), false);
  assert.equal(audienceOf({ audience: 'vendors' }), 'vendors'); assert.equal(audienceOf({ audience: 'team' }), 'team'); assert.equal(audienceOf({}), 'customers'); assert.equal(audienceOf(null), 'customers');
  assert.equal(channelLabel('wa1'), 'واتساب 1'); assert.equal(channelLabel('wa3'), 'واتساب الأوردرات'); assert.equal(channelLabel('wa12'), 'واتساب 12');
});

test('decision 6 — the number the system writes from: the kind\'s home number (wa1 / wa2) when linked, else the first linked of the kind, else the home one; the team\'s has no home (0215)', () => {
  const R = (id, audience, status = 'disconnected', kind = 'meta') => ({ id, audience, status, kind });
  assert.equal(numberFor([R('wa1', 'customers', 'connected'), R('wa4', 'customers', 'connected')], 'customers'), 'wa1');
  assert.equal(numberFor([R('wa1', 'customers'), R('wa4', 'customers', 'connected')], 'customers'), 'wa4', 'WhatsApp 1 off → the linked one');
  assert.equal(numberFor([R('wa1', 'customers'), R('wa4', 'customers')], 'customers'), 'wa1', 'none linked → the home number (a row waits there)');
  assert.equal(numberFor([R('wa3', 'customers', 'connected', 'qr')], 'customers'), 'wa3', 'a wa3 left with its threads is a plain customers\' number (0215)');
  assert.equal(numberFor([R('wa1', 'customers', 'connected'), R('wa6', 'team'), R('wa7', 'team', 'connected')], 'team'), 'wa7', 'the team: its first linked number');
  assert.equal(numberFor([R('wa6', 'team'), R('wa7', 'team')], 'team'), 'wa6', 'none linked: its first number (a row waits there)');
  assert.equal(numberFor([R('wa1', 'customers', 'connected'), R('wa2', 'vendors', 'connected')], 'team'), null, 'no team\'s number: none — never a customers\' or a makers\' one');
  assert.equal(numberFor([R('wa1', 'customers', 'connected'), R('wa6', 'team', 'connected')], 'customers'), 'wa1', 'a team\'s number is never the customers\'');
  assert.equal(numberFor([R('wa1', 'vendors', 'connected'), R('wa2', 'customers', 'connected')], 'vendors'), 'wa1', 'by the number\'s own role (the admin changed it)');
  assert.equal(numberFor([R('wa2', 'vendors', 'connected', 'qr'), R('wa5', 'vendors', 'connected')], 'vendors'), 'wa2');
  assert.equal(numberFor([], 'vendors'), null);
});

test('decision 6 — a person\'s conversation: on a linked number of the role (the latest); none there while the role has a linked number → a new one there; nothing linked → his latest', () => {
  const rows = [{ id: 'wa1', audience: 'customers', status: 'disconnected' }, { id: 'wa4', audience: 'customers', status: 'connected' }, { id: 'wa2', audience: 'vendors', status: 'connected' }, { id: 'wa6', audience: 'team', status: 'connected' }];
  const c = (id, channel, at) => ({ id, channel, updated_at: at });
  assert.equal(conversationFor([c('a', 'wa1', '2026-12-02'), c('b', 'wa4', '2026-12-01')], rows, 'customers').id, 'b', 'the linked number first, even older');
  assert.equal(conversationFor([c('a', 'wa1', '2026-12-02')], rows, 'customers'), null, 'his only one is on a number that is off while wa4 is on → a new one on wa4');
  assert.equal(conversationFor([c('a', 'wa6', '2026-12-02'), c('m', 'messenger', '2026-12-03')], rows, 'customers'), null, 'a team\'s number and the page are not the customers\' numbers');
  assert.equal(conversationFor([c('t', 'wa6', '2026-12-02'), c('x', 'wa4', '2026-12-03')], rows, 'team').id, 't', 'a member\'s thread on the team\'s number only');
  assert.equal(conversationFor([c('v', 'wa2', '2026-12-02'), c('w', 'wa4', '2026-12-03')], rows, 'vendors').id, 'v', 'a makers\' conversation on the makers\' number only');
  const off = rows.map((r) => ({ ...r, status: 'disconnected' }));
  assert.equal(conversationFor([c('a', 'wa1', '2026-12-01'), c('b', 'wa4', '2026-12-02')], off, 'customers').id, 'b', 'nothing linked: his latest (it waits there, like before)');
  assert.equal(conversationFor([], rows, 'customers'), null);
});

test('decision 7 — the 24-hour window and each number\'s daily cap (the auto-reply settings for wa1 / wa2, the row\'s own after)', () => {
  const now = Date.parse('2026-12-03T12:00:00Z');
  assert.equal(windowOpen('2026-12-03T00:00:01Z', now), true);
  assert.equal(windowOpen(new Date(now - WINDOW_MS).toISOString(), now), false);
  assert.equal(windowOpen(null, now), false); assert.equal(windowOpen('x', now), false);
  const daily = { wa1: 250, wa2: 150, wa3: 120 };
  assert.equal(capOf(daily, { id: 'wa2', cap_per_day: 999 }), 150, 'the settings win for the three old numbers');
  assert.equal(capOf(daily, { id: 'wa4', cap_per_day: 80 }), 80, 'a number added later: its own row');
  assert.equal(capOf(daily, 'wa5'), 250, 'no row → 250 (Meta\'s first tier)');
  assert.equal(capOf(null, { id: 'wa1' }), 250);
});

// 0283 (Safwat 22 Dec): the number the alert names wins — and each number does the job it was set to
test('0283 — the rule\'s own number, and the job a number does', () => {
  const r = (id, audience, status, uses) => ({ id, audience, status, ...(uses ? { uses } : {}) });
  const rows = [r('wa1', 'customers', 'connected'), r('wa4', 'customers', 'connected'), r('wa5', 'customers', 'disconnected'),
    r('wa6', 'customers', 'connected', 'auto'), r('wa7', 'team', 'connected')];
  assert.deepEqual(USES, ['alerts', 'auto', 'both', 'none']);
  assert.equal(useOf({ id: 'wa1' }), 'both', 'no column (before 0283) = both');
  assert.equal(useOf({ uses: 'x' }), 'both'); assert.equal(useOf('alerts'), 'alerts');
  assert.equal(doesUse({ uses: 'alerts' }, 'auto'), false); assert.equal(doesUse({ uses: 'alerts' }, 'alerts'), true);
  // 0285 (22 Dec): a number for the campaigns alone does neither — no alert goes out of it and the auto-reply never answers on it
  assert.deepEqual([useOf('none'), doesUse({ uses: 'none' }, 'auto'), doesUse({ uses: 'none' }, 'alerts'), doesUse({ uses: 'none' }, null)], ['none', false, false, true]);
  assert.deepEqual([doesCampaigns({ id: 'wa6', audience: 'customers', campaigns: true }), doesCampaigns({ id: 'wa6', audience: 'vendors', campaigns: true }), doesCampaigns({ id: 'wa6', audience: 'customers' }), doesCampaigns({ id: 'messenger', campaigns: true })], [true, false, false, false]);
  assert.equal(doesUse({ uses: 'both' }, 'auto'), true); assert.equal(doesUse({ uses: 'auto' }, null), true, 'no job asked: every number');
  // the chosen number wins over the home one
  assert.equal(numberFor(rows, 'customers'), 'wa1');
  assert.equal(numberFor(rows, 'customers', { prefer: 'wa4', use: 'alerts' }), 'wa4');
  // it is not linked while another of the kind is → the system picks as before (decision 3); nothing linked → it waits there
  assert.equal(numberFor(rows, 'customers', { prefer: 'wa5', use: 'alerts' }), 'wa1');
  assert.equal(numberFor(rows.map((x) => ({ ...x, status: 'disconnected' })), 'customers', { prefer: 'wa5', use: 'alerts' }), 'wa5');
  // never another kind's, and never a number of the other job
  assert.equal(numberFor(rows, 'customers', { prefer: 'wa7', use: 'alerts' }), 'wa1');
  assert.equal(numberFor(rows, 'customers', { prefer: 'wa6', use: 'alerts' }), 'wa1');
  assert.equal(numberFor(rows, 'customers', { prefer: 'wa6', use: 'auto' }), 'wa6', 'the auto-reply may use its own number');
  assert.equal(numberFor([r('wa1', 'customers', 'connected', 'auto')], 'customers', { use: 'alerts' }), null, 'no number does the alerts');
  // the thread: the chosen number's only (decision 2 — a thread on another number of the kind does not win)
  const c = (id, channel, at) => ({ id, channel, updated_at: at });
  const mine = [c('a', 'wa1', '2026-12-20'), c('b', 'wa4', '2026-12-19')];
  assert.equal(conversationFor(mine, rows, 'customers').id, 'a');
  assert.equal(conversationFor(mine, rows, 'customers', { prefer: 'wa4', use: 'alerts' }).id, 'b');
  assert.equal(conversationFor([c('a', 'wa1', '2026-12-20')], rows, 'customers', { prefer: 'wa4', use: 'alerts' }), null, 'none on the chosen number: a new one is opened there');
});

// Safwat 22 Dec («رقم التنبيه الافتراضي واحد للعملاء … و هكذا في المبتكرين» — 2026-12-22-alert-wa-number.md decisions 13–15): settings
// «notif_wa» names a default number for a kind; it is asked after the alert's own number, before the system's own pick
test('the default number of a kind: the alert\'s own first, then the default, then the system\'s pick — the first linked one counts', () => {
  assert.deepEqual(defaultsOf({ customers: 'wa6', vendors: 'whatsapp' }), { customers: 'wa6', vendors: null, team: null }, 'a thing that is no number = none');
  assert.deepEqual(defaultsOf(undefined), { customers: null, vendors: null, team: null }, 'no row saved yet = none');
  assert.deepEqual(askedOf([null, 'wa4', '']), ['wa4']); assert.deepEqual(askedOf('wa4'), ['wa4']); assert.deepEqual(askedOf(undefined), []);
  const r = (id, audience, status, uses) => ({ id, audience, status, uses: uses || 'both' });
  const rows = [r('wa1', 'customers', 'connected'), r('wa4', 'customers', 'connected'), r('wa5', 'customers', 'disconnected'), r('wa6', 'customers', 'connected', 'auto'), r('wa7', 'team', 'connected')];
  const pick = (own, def, list = rows) => numberFor(list, 'customers', { prefer: [own, def], use: 'alerts' });
  assert.equal(pick(null, null), 'wa1', 'no default: as before');
  assert.equal(pick(null, 'wa4'), 'wa4', 'the default over the home number');
  assert.equal(pick('wa1', 'wa4'), 'wa1', 'the alert\'s own number over the default');
  assert.equal(pick('wa5', 'wa4'), 'wa4', 'the alert\'s own is not linked → the default, not the home number');
  assert.equal(pick(null, 'wa5'), 'wa1', 'the default is not linked → another number of the kind');
  assert.equal(pick(null, 'wa7'), 'wa1', 'never another kind\'s number');
  assert.equal(pick(null, 'wa6'), 'wa1', 'never a number set to «رد آلي بس»');
  const off = rows.map((x) => ({ ...x, status: 'disconnected' }));
  assert.equal(pick('wa5', 'wa4', off), 'wa5', 'none of the kind linked: the first asked'); assert.equal(pick(null, 'wa4', off), 'wa4');
  const c = (id, channel, at) => ({ id, channel, updated_at: at });
  const mine = [c('a', 'wa1', '2026-12-20'), c('b', 'wa4', '2026-12-19')];
  assert.equal(conversationFor(mine, rows, 'customers', { prefer: [null, 'wa4'], use: 'alerts' }).id, 'b', 'his thread on the default number, not the newer one on another');
  assert.equal(conversationFor([mine[0]], rows, 'customers', { prefer: [null, 'wa4'], use: 'alerts' }), null, 'none on it: a new one is opened there');
});
