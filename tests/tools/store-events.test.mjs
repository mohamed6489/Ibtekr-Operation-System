// store-events: الباب والطابور — السر قبل أي قراية، والصف بيتقفل بسبب مفهوم، والتجربة مابتنداش.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handle } from '../../supabase/functions/store-events/handle.js';
import { mailAct } from '../../supabase/functions/store-events/acts/mail.js';

const SECRET = 's3cret';

function deps(
  rows,
  {
    order = {
      number: '231045',
      first: 'سلمى',
      email: 'salma@example.com',
      mail_kind: 'placed',
      key: 'k-1',
      lang: 'ar',
      order: {
        number: '231045',
        first: 'سلمى',
        lines: [{ name: 'كرسي', qty: 1, sum: 100 }],
        sums: { total: 100 },
        to: { state: 'القاهرة', city: 'المعادي' },
      },
    },
    answer = { ok: true, id: 'em_1' },
  } = {},
) {
  const calls = { take: [], order: [], done: [], send: [] };
  const db = {
    take: async (what, most) => {
      calls.take.push([what, most]);
      return rows;
    },
    order: async (id) => {
      calls.order.push(id);
      return order;
    },
    done: async (id, state, why) => {
      calls.done.push([id, state, why]);
      return 1;
    },
  };
  const send = async (m) => {
    calls.send.push(m);
    return answer;
  };
  const build = (o) => ({ subject: 'موضوع ' + o.kind, html: '<p>x</p>', text: 'x' });
  const wordsFor = (
    kind,
  ) => ({
    placed: { subject: 'طلبك', lead: 'أهلاً', cta: 'تابع', on: true },
    done: { subject: 'تم', lead: 'شكراً', cta: 'شوف', on: true },
    cancelled: { subject: 'ملغي', lead: 'آسفين', cta: 'شوف', on: false },
  }[kind] || null);
  return {
    calls,
    mail: (o) =>
      mailAct({
        db,
        send,
        build,
        site: 'https://ibtekr.club',
        words: {},
        wordsFor,
        lang: 'ar',
        resendKey: 're',
        from: 'no-reply@ibtekr.club',
      }, o),
  };
}

test('27.6 · no secret, or the wrong one, is 401 and the database is never asked', async () => {
  const d = deps([]);
  const none = await handle({ secret: SECRET, db: {}, mail: d.mail }, { headers: {}, body: { action: 'mail' } });
  assert.equal(none.status, 401); // ok — no secret, no read
  const wrong = await handle({ secret: SECRET, db: {}, mail: d.mail }, {
    headers: { 'x-sync-secret': 'nope' },
    body: { action: 'mail' },
  });
  assert.equal(wrong.status, 401); // ok — a wrong secret is refused before the first read
  assert.equal(d.calls.take.length, 0);
});

test('27.2 · a row is sent once with the row id as the idempotency key', async () => {
  const d = deps([{ id: 12, order_id: 5001, kind: 'placed', state: 'sending' }]);
  const r = await handle({ secret: SECRET, db: {}, mail: d.mail }, {
    headers: { 'x-sync-secret': SECRET },
    body: { action: 'mail', what: 'placed' },
  });
  assert.equal(r.status, 200);
  assert.equal(r.body.sent, 1); // ok — sent once
  assert.equal(d.calls.send.length, 1);
  assert.equal(d.calls.send[0].idempotencyKey, 'shop-mail-12'); // ok — the key is the row's own id
  assert.deepEqual(d.calls.done[0], [12, 'sent', null]);
});

test('27.8b · a status that changed after the row was written is dropped, not sent', async () => {
  const d = deps([{ id: 13, order_id: 5002, kind: 'done', state: 'sending' }], {
    order: { number: '1', email: 'a@b.c', mail_kind: 'cancelled' },
  });
  const r = await d.mail({ what: 'later' });
  assert.equal(r.dropped, 1); // ok — the five minutes exist for this
  assert.equal(d.calls.send.length, 0);
});

test('27.9b · a trial row never calls the sender', async () => {
  const d = deps([{ id: 14, order_id: 5003, kind: 'placed', state: 'trial' }]);
  const r = await d.mail({ what: 'placed' });
  assert.equal(r.trial, 1); // ok — trial means no call at all
  assert.equal(d.calls.send.length, 0);
});

test('27.3b · an order with no email is dropped with its own reason', async () => {
  const d = deps([{ id: 15, order_id: 5004, kind: 'placed', state: 'sending' }], {
    order: { number: '1', email: null, mail_kind: 'placed', order: {} },
  });
  const r = await d.mail({ what: 'placed' });
  assert.equal(r.dropped, 1);
  assert.deepEqual(d.calls.done[0], [15, 'dropped', 'no_email']); // ok — no address, no mail
});

test('27.2c · a kind switched off in the document is dropped, never sent', async () => {
  const d = deps([{ id: 16, order_id: 5005, kind: 'cancelled', state: 'sending' }], {
    order: { number: '1', email: 'a@b.c', mail_kind: 'cancelled' },
  });
  const r = await d.mail({ what: 'later' });
  assert.equal(r.dropped, 1); // ok — on:false means no mail
  assert.deepEqual(d.calls.done[0], [16, 'dropped', 'off']);
  assert.equal(d.calls.send.length, 0);
});

test('27.1c · the act hands build the order it read, in that order own language', async () => {
  const seen = [];
  const sent = [];
  const book = {
    number: '231045',
    first: 'سلمى',
    email: 'salma@example.com',
    mail_kind: 'placed',
    key: 'k-9',
    lang: 'en',
    order: {
      number: '231045',
      first: 'سلمى',
      eta: 'Thu 8 Jan',
      lines: [{ name: 'Linen chair', qty: 1, sum: 100 }],
      sums: { total: 100 },
      to: { state: 'Cairo', city: 'Maadi' },
    },
  };
  const db = {
    take: async () => [{ id: 21, order_id: 5009, kind: 'placed', state: 'sending' }],
    order: async () => book,
    done: async () => 1,
  };
  const out = await mailAct({
    db,
    send: async (m) => {
      sent.push(m);
      return { ok: true };
    },
    build: (o) => {
      seen.push(o);
      return { subject: 's', html: '<p>x</p>', text: 'x' };
    },
    site: 'https://ibtekr.club',
    words: {},
    wordsFor: () => ({ subject: 's', lead: '', cta: '', on: true }),
    lang: 'ar',
    resendKey: 're',
    from: 'f',
    replyTo: 'r',
  }, { what: 'placed' });
  assert.equal(out.sent, 1);
  assert.equal(sent[0].to, 'salma@example.com'); // ok — the address is the book's
  assert.equal(seen[0].lang, 'en'); // ok — the language is the book's, not the caller's default
  assert.equal(seen[0].order.lines[0].name, 'Linen chair'); // ok — the lines are the book's own order
  assert.equal(seen[0].order.key, 'k-9'); // ok — the button key came through
  assert.equal(seen[0].order.number, '231045');
});
