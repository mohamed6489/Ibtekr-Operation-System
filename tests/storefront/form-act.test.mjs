// 30.3ج — الفعل `form`: التوقيع والفخ والعمر بيتقرروا في الدالة، والبصمة بتتولد عندنا.
// الحراس هنا نداءات حقيقية للفعل، مش قيمة بترجع من دالة مساعدة.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const { formAct, markOf } = await import(join(root, 'supabase/functions/store-forms/acts/form.js'));
const { handle } = await import(join(root, 'supabase/functions/store-forms/handle.js'));
const g = {};
new Function('globalThis', readFileSync(join(root, 'storefront/lib/form-token.js'), 'utf8'))(g);
const T = g.IBFormToken;
const SECRET = 'test-secret', PATH = '/ar/contact/', NOW = 1_800_000_000;
const spy = () => {
  const calls = [];
  const take = async (...a) => {
    calls.push(a);
    return 77;
  };
  return { calls, take };
};
const GOOD = { first: 'أحمد', last: 'محمود', email: 'a@b.co', phone: '+201234567890', message: 'رسالة الزبون' };
const body = async (over = {}) => ({
  name: 'contact',
  lang: 'ar',
  fields: { ...GOOD },
  trap: '',
  path: PATH,
  token: await T.mint(SECRET, { path: PATH, now: NOW }),
  ...over,
});

test('30.3ج١ · توقيع مش من عندنا = 403 token، ومفيش كتابة', async () => {
  const s = spy();
  const out = await formAct({ secret: SECRET, now: NOW + 10, take: s.take }, {
    ...(await body()),
    token: { t: NOW, nonce: 'x1', sig: 'a'.repeat(64) },
  });
  assert.equal(out.status, 403); // ok — a token the page never issued
  assert.equal(out.body.error, 'sig');
  assert.equal(s.calls.length, 0); // ok — nothing reached the writer
});

test('30.3ج٢ · وقت متقدّم أو مرسوم قبل ثانية = مرفوض، والفخ مليان = human', async () => {
  const s = spy();
  const fresh = await body();
  const moved = { ...fresh, token: { ...fresh.token, t: NOW + 600 } };
  assert.equal((await formAct({ secret: SECRET, now: NOW + 610, take: s.take }, moved)).body.error, 'sig'); // ok — moving the clock forward breaks the signature
  assert.equal((await formAct({ secret: SECRET, now: NOW + 1, take: s.take }, fresh)).body.error, 'fast'); // ok — under three seconds
  assert.equal(
    (await formAct({ secret: SECRET, now: NOW + 10, take: s.take }, await body({ trap: 'bot filled this' }))).body
      .error,
    'human',
  ); // ok — the honeypot is read here
  assert.equal(s.calls.length, 0); // ok — none of the three wrote anything
});

test('30.3ج٣ · الرسالة السليمة بتتكتب مرة، ببصمة من عندنا مش من المتصفح', async () => {
  const s = spy();
  const out = await formAct({ secret: SECRET, now: NOW + 10, take: s.take }, await body());
  assert.equal(out.status, 200);
  assert.equal(out.body.ticket, 77);
  assert.equal(s.calls.length, 1);
  const [, , fields, mark] = s.calls[0];
  assert.ok(fields.text.includes('رسالة الزبون')); // ok — the text is built from the fields on the server
  assert.ok(fields.text.includes('الإيميل: a@b.co')); // ok — every field is in it, with its label
  assert.match(mark, /^[0-9a-f]{64}$/); // ok — the mark is a keyed digest, not the text
  assert.ok(!mark.includes('رسالة')); // ok — the text is not inside the mark
  // نفس النص في نفس اليوم = نفس البصمة، ونص تاني = بصمة تانية
  assert.equal(await markOf(SECRET, 'contact', 'ar', fields.text, NOW + 10), mark); // ok — deterministic per day
  assert.notEqual(await markOf(SECRET, 'contact', 'ar', 'رسالة تانية', NOW + 10), mark); // ok — different words, different mark
  assert.notEqual(await markOf('other-secret', 'contact', 'ar', fields.text, NOW + 10), mark); // ok — the key changes the mark
});

test('30.3ج٣ب · خانة غلط بترجع باسمها وكودها، ومفيش كتابة', async () => {
  const s = spy();
  const out = await formAct(
    { secret: SECRET, now: NOW + 10, take: s.take },
    await body({ fields: { ...GOOD, email: 'nope' } }),
  );
  assert.equal(out.status, 400); // ok — refused by the same rules the page uses
  assert.equal(out.body.field, 'email');
  assert.equal(out.body.why, 'email');
  assert.equal(s.calls.length, 0);
  const extra = await formAct(
    { secret: SECRET, now: NOW + 10, take: s.take },
    await body({ fields: { ...GOOD, zzz: 'x' } }),
  );
  assert.equal(extra.body.why, 'extra'); // ok — a key outside the form is refused
});

test('30.3ج٤ · الباب: فعل مش معروف = 400، والفعل form بيوصل للفعل', async () => {
  const s = spy();
  const signed = async (payload, action) => {
    const { doorOf } = await import(join(root, 'supabase/functions/_shared/store-door.js'));
    const raw = JSON.stringify(payload);
    const t = NOW + 10, id = '11111111-1111-1111-1111-111111111111', ip = 'test', session = '';
    const sign = await (await import(join(root, 'supabase/functions/_shared/store-sign.js')), globalThis.IBStoreSign)
      .signOf(SECRET, { time: t, id, action, ip, session, device: '', body: raw });
    const headers = new Headers({
      'x-store-action': action,
      'x-store-time': String(t),
      'x-store-id': id,
      'x-store-ip': ip,
      'x-store-session': session,
      'x-store-sign': sign,
    });
    return { headers, body: payload };
  };
  const payload = { action: 'form', ...(await body()) };
  const ok = await handle({ secret: SECRET, now: NOW + 10, take: s.take }, await signed(payload, 'form'));
  assert.equal(ok.status, 200); // ok — the form action passes the door and reaches the act
  assert.equal(s.calls.length, 1);
  const bad = await handle({ secret: SECRET, now: NOW + 10, take: s.take }, await signed({ action: 'nope' }, 'nope'));
  assert.equal(bad.status, 400); // ok — an action outside the table
  assert.equal(s.calls.length, 1); // ok — and it wrote nothing
});
