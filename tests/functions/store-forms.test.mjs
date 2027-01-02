// 29.8 — الباب بتاع `count`: التوقيع هو اللي واقف عليه (`verify_jwt = false`).
// أربع حالات، والتالتة فيهم هي اللي بتفشل في الحراسة العادية: **نفس التوقيع على جسم تاني**.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handle } from '../../supabase/functions/store-forms/handle.js';

const SECRET = 'test-secret';
const NOW = 1_800_000_000;
const WINDOW = 120;

/** طلب موقّع: الهيدرز الستة + الجسم. */
async function request(body, { time = NOW, signWith = SECRET, skipSign = false } = {}) {
  const parts = {
    time,
    id: 'req-1',
    action: 'count',
    ip: 'ip-hash',
    session: '',
    device: '',
    body: JSON.stringify(body),
  };
  const sig = await globalThis.IBStoreSign.signOf(signWith, parts);
  const headers = new Headers({
    'x-store-time': String(time),
    'x-store-id': 'req-1',
    'x-store-action': 'count',
    'x-store-ip': 'ip-hash',
    'x-store-session': '',
    'x-store-device': '',
    ...(skipSign ? {} : { 'x-store-sign': sig }),
  });
  return { headers, body };
}

const deps = () => {
  const written = [];
  return {
    secret: SECRET,
    now: NOW,
    add: async (rows) => {
      written.push(rows);
      return rows.length;
    },
    written,
  };
};

test('29.8 · من غير توقيع = 401، ومفيش كتابة', async () => {
  const d = deps();
  const out = await handle(d, await request({ rows: [{ path: '/ar/x/', n: 1 }] }, { skipSign: true }));
  assert.equal(out.status, 401);
  assert.deepEqual(d.written, []); // ok — nothing reached the database
});

test('29.8 · توقيع غلط = 401، ومفيش كتابة', async () => {
  const d = deps();
  const out = await handle(d, await request({ rows: [{ path: '/ar/x/', n: 1 }] }, { signWith: 'another-secret' }));
  assert.equal(out.status, 401);
  assert.deepEqual(d.written, []);
});

test('29.8 · نفس التوقيع على جسم تاني = 401 (التوقيع على الـbody، مش على المسار)', async () => {
  const d = deps();
  const good = await request({ rows: [{ path: '/ar/x/', n: 1 }] });
  // الأول: نفس الطلب من غير تحريف بيفتح — وإلا الـ401 اللي بعده مالوش معنى
  const first = await handle(d, good);
  assert.equal(first.status, 200); // ok — the signature is genuinely valid before we tamper
  const tampered = { headers: good.headers, body: { rows: [{ path: '/ar/x/', n: 99999 }] } };
  const out = await handle(d, tampered);
  assert.equal(out.status, 401); // ok — one valid signature cannot inflate a count
  assert.equal(d.written.length, 1); // ok — only the honest call reached the writer
});

test('29.8 · توقيع قديم (برّه النافذة) = 401، ومفيش كتابة', async () => {
  const d = deps();
  const out = await handle(d, await request({ rows: [{ path: '/ar/x/', n: 1 }] }, { time: NOW - WINDOW - 60 }));
  assert.equal(out.status, 401); // ok — a signature that never expires is a password
  assert.deepEqual(d.written, []);
});

test('29.8 · توقيع صح = 200، والعدّ اتكتب بعد التنضيف', async () => {
  const d = deps();
  const out = await handle(
    d,
    await request({
      rows: [
        { path: '/ar/x/?utm=fb', n: 2 },
        { path: '/ar/x/', n: 3 },
        { path: '/ar/mail/salma@example.com/', n: 1 },
        { path: '/en/checkout/', n: 5 },
      ],
    }),
  );
  assert.equal(out.status, 200);
  assert.equal(out.body.wrote, 1); // ok — the email and the checkout path never reach the writer
  assert.deepEqual(d.written[0], [{ path: '/ar/x/', n: 5 }]); // ok — the query stripped and the two visits added up
});
