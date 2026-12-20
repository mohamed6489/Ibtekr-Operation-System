import { test } from 'node:test'; import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadUmd } from '../helpers/load-umd.mjs';
import { REVOKE_WINDOW_MS, REVOKE_WAIT_MS, DELETED_MAX } from '../../supabase/functions/_shared/cs-wa.js';
// Deleting a chat message (Safwat 19 Dec — docs/superpowers/plans/2026-12-19-chat-delete.md): the page's rules (app/js/pages/cs-delete.js)
const D = loadUmd(new URL('../../app/js/pages/cs-delete.js', import.meta.url));
const NOW = Date.parse('2026-12-19T12:00:00Z'); const ago = (ms) => new Date(NOW - ms).toISOString();
const ID = (n) => '00000000-0000-4000-8000-0000000000' + String(n).padStart(2, '0');
const conv = { id: 'c1', seg: 'customers', channel: 'wa1' };
const QR = { id: 'wa1', kind: 'qr', status: 'connected' };
const out = (extra = {}) => ({ id: ID(1), t: 'out', delivery: 'delivered', at: ago(3600e3), ...extra });

test('who deletes: the admin and cs.manage — nobody else (Safwat: «مديرين الخدمة والأدمن»)', () => {
  assert.equal(D.may({ admin: true, manage: false }), true);
  assert.equal(D.may({ admin: false, manage: true }), true);
  assert.equal(D.may({ admin: false, manage: false, reply: true }), false);
  assert.equal(D.may(null), false);
});

test('what can be deleted: a message the server keeps — never an event, a day line, a row still local, a comment', () => {
  for (const t of ['in', 'out', 'auto', 'note']) assert.equal(D.deletable({ id: ID(1), t }, conv), true, t);
  assert.equal(D.deletable({ id: ID(1), t: 'event' }, conv), false);
  assert.equal(D.deletable({ t: 'day', text: 'النهارده' }, conv), false);
  assert.equal(D.deletable({ id: 'tmp-1', t: 'out' }, conv), false, 'a reply still on its way to the server');
  assert.equal(D.deletable({ id: ID(1), t: 'in' }, { ...conv, seg: 'comments' }), false, 'the comments have their own delete');
  assert.equal(D.deletable(null, conv), false); assert.equal(D.deletable({ id: ID(1), t: 'in' }, null), false);
});

test('«مسح لدى الجميع»: ours, sent, on a connected QR number, inside two days — every other case says why', () => {
  assert.equal(D.revokeWhy(out(), conv, QR, NOW), '');
  assert.equal(D.revokeWhy(out({ t: 'auto', delivery: 'sent' }), conv, QR, NOW), '', 'an automatic message is ours too');
  assert.match(D.revokeWhy({ id: ID(2), t: 'in', at: ago(60e3) }, conv, QR, NOW), /رسالة العميل/);
  assert.match(D.revokeWhy({ id: ID(2), t: 'in', at: ago(60e3) }, { ...conv, seg: 'vendors' }, QR, NOW), /رسالة المبتكر/);
  assert.match(D.revokeWhy({ id: ID(3), t: 'note', at: ago(60e3) }, conv, QR, NOW), /ملاحظة داخلية/);
  assert.match(D.revokeWhy(out(), conv, { ...QR, kind: 'meta' }, NOW), /QR/);
  assert.match(D.revokeWhy(out(), { ...conv, channel: 'messenger' }, null, NOW), /QR/);
  assert.match(D.revokeWhy(out({ delivery: 'failed' }), conv, QR, NOW), /ماتبعتتش/);
  assert.match(D.revokeWhy(out({ delivery: 'queued' }), conv, QR, NOW), /ماتبعتتش/);
  assert.match(D.revokeWhy(out({ at: ago(D.WINDOW_MS + 60e3) }), conv, QR, NOW), /يومين/);
  assert.equal(D.revokeWhy(out({ at: ago(D.WINDOW_MS - 60e3) }), conv, QR, NOW), '');
  assert.match(D.revokeWhy(out(), conv, { ...QR, status: 'error' }, NOW), /مش متصل/);
  assert.match(D.revokeWhy(out({ revoke: 'queued', revokeAt: ago(30e3) }), conv, QR, NOW), /بتتمسح/);
  assert.equal(D.revokeWhy(out({ revoke: 'failed', revokeAt: ago(30e3) }), conv, QR, NOW), '', 'a failed ask may be asked again');
  assert.equal(D.revokeWhy(out({ revoke: 'queued', revokeAt: ago(D.WAIT_MS + 60e3) }), conv, QR, NOW), '', 'an ask nobody took has failed: again');
});

test('where an ask stands: waiting, or failed — by the server\'s word, or by the wait', () => {
  assert.equal(D.revokeState(out(), NOW), '');
  assert.equal(D.revokeState(out({ revoke: 'queued', revokeAt: ago(60e3) }), NOW), 'pending');
  assert.equal(D.revokeState(out({ revoke: 'queued', revokeAt: ago(D.WAIT_MS + 1000) }), NOW), 'failed');
  assert.equal(D.revokeState(out({ revoke: 'failed', revokeAt: ago(60e3) }), NOW), 'failed');
  assert.equal(D.revokeState(out({ revoke: 'queued', revokeAt: '' }), NOW), 'pending', 'asked this second: its time comes with the next read');
  assert.equal(D.revokeState(null, NOW), '');
});

test('the server\'s «no» in words — every code 0272 and cs-wa can say, and a code nobody knows', () => {
  for (const code of ['missing', 'sending', 'not_ours', 'channel', 'not_sent', 'late', 'offline', 'pending']) assert.ok(D.whyWord(code).length > 8, code);
  for (const code of ['timeout', 'late', 'no_id', 'no_phone', 'audience', 'send_failed', 'bad_key', 'failed']) assert.ok(D.failWord(code).length > 8, code);
  assert.equal(D.whyWord('zzz'), D.whyWord(''));
  assert.equal(D.failWord('zzz'), D.failWord(''));
  // the words a refusal sums up in: one reason, or a count per reason
  assert.equal(D.refusedText([]), '');
  assert.equal(D.refusedText([{ id: ID(1), why: 'late' }]), D.whyWord('late'));
  assert.match(D.refusedText([{ id: ID(1), why: 'late' }, { id: ID(2), why: 'late' }, { id: ID(3), why: 'sending' }]), /2 .*1 /s);
});

test('the same numbers as the server\'s: two days, twenty minutes, fifty a call', () => {
  assert.equal(D.WINDOW_MS, REVOKE_WINDOW_MS);
  assert.equal(D.WAIT_MS, REVOKE_WAIT_MS);
  assert.equal(D.MAX, DELETED_MAX);
  const sql = readFileSync(new URL('../../supabase/migrations/0272_cs_message_delete.sql', import.meta.url), 'utf8');
  assert.match(sql, /function public\.cs_revoke_hours\(\)[^$]*\$\$ select 48 \$\$/, '0272: the window');
  assert.equal(D.WINDOW_MS, 48 * 3600e3);
  assert.match(sql, /r\.revoke_at > now\(\) - interval '20 minutes' then 'pending'/, '0272: the wait');
  assert.equal(D.WAIT_MS, 20 * 60e3);
  assert.match(sql, /cardinality\(v_ids\) > 50/, '0272: fifty a call');
  assert.equal(D.MAX, 50);
});
